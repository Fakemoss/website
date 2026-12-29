// Le mot sous la porte aux chaussures. On toque trois fois : quelqu'un s'approche et glisse un papier, « Not here. Three doors down. »
// La cabine d'à côté s'ouvre alors : une cigarette fume encore, un autre papier dit de fermer la porte. Des pas viennent, les chaussures s'arrêtent sous notre porte, on toque. Dehors, il n'y a personne.
// Une seule fois par visite. Le regard est guidé vers le bas de la porte quand il s'y passe quelque chose, puis rendu.
import { AdditiveBlending, BoxGeometry, BufferAttribute, BufferGeometry, CanvasTexture, Color, CylinderGeometry, DoubleSide, Group, Matrix4, Mesh, MeshBasicMaterial, PlaneGeometry, SphereGeometry, Sprite, SpriteMaterial } from 'three';
import type { Door } from './room-build';
import type { Body, Noise, Place, Spot } from './room-tasks';

type V = [number, number, number];
interface Kit { group: Group; light: (at: V, normal: V) => V; feet: { x: number; z: number; out: number }; from: Door; place: Place; to: Door }
const soft = (u: number) => { const k = Math.min(1, Math.max(0, u)); return k * k * (3 - 2 * k); };

/** Devant la porte aux chaussures, depuis le troisième coup, en secondes : le papier glisse, puis on peut le prendre. */
const SLIDE = 2.3, TAKE = 3.5;
/** Dans l'autre cabine, porte fermée : les pas dans le couloir (les deux derniers posent les chaussures), les trois coups, le regard rendu, et le départ si on n'ouvre pas. */
const STEPS = [0.9, 1.55, 2.2, 2.85, 3.5, 4.15], LOOK = 1.2, KNOCK = 6, RISE = 7.7, FREE = 8.8, LEAVE = 19;
/** Ce qui reste de lumière pendant ce temps. */
const DIM = 0.88;

export const buildVisit = ({ group, light, feet, from, place, to }: Kit) => {
  const { front, back, out, mid } = place;
  const board = Object.assign(document.createElement('canvas'), { width: 32, height: 32 }), pen = board.getContext('2d')!, round = pen.createRadialGradient(16, 16, 0, 16, 16, 16);
  round.addColorStop(0, 'rgba(255,255,255,.8)'); round.addColorStop(0.5, 'rgba(255,255,255,.25)'); round.addColorStop(1, 'rgba(255,255,255,0)'); pen.fillStyle = round; pen.fillRect(0, 0, 32, 32);
  const puff = new CanvasTexture(board), shadow = new MeshBasicMaterial({ map: puff, color: '#04110a', transparent: true, depthWrite: false, side: DoubleSide });
  /** Une paire de chaussures, la pointe vers `way`. */
  const pair = (x: number, z: number, way: number) => [-1, 1].map((side) => {
    const p: number[] = [], c: number[] = [], add = (g: BufferGeometry, m: Matrix4, tint: string) => {
      const flat = (g.index ? g.toNonIndexed() : g).applyMatrix4(m), at = flat.attributes.position.array, n = flat.attributes.normal.array, color = new Color(tint).toArray();
      for (let i = 0; i < at.length; i += 3) { const l = light([x - way * 0.2, 0.3, z], [n[i] * 0.8, n[i + 1], n[i + 2]]); p.push(at[i], at[i + 1], at[i + 2]); c.push(...color.map((v, k) => v * (l[k] * 0.8 + 0.4))); }
    };
    const bump = (r: number, sx: number, sy: number, sz: number, at: V, tint: string) => add(new SphereGeometry(r, 9, 6), new Matrix4().makeTranslation(...at).multiply(new Matrix4().makeScale(sx, sy, sz)), tint);
    bump(0.05, 2.7, 0.42, 1.05, [-way * 0.03, 0.021, 0], '#d8d6c8'); bump(0.05, 1.35, 0.95, 0.95, [way * 0.045, 0.048, 0], '#34312a'); bump(0.05, 1.7, 1.25, 0.9, [-way * 0.05, 0.062, 0], '#34312a');
    for (const [at, y] of [[0.035, 0.091], [0.012, 0.1], [-0.011, 0.109]]) add(new BoxGeometry(0.009, 0.007, 0.05), new Matrix4().makeTranslation(way * at, y, 0), '#e4e1d2'); // les lacets
    add(new CylinderGeometry(0.062, 0.055, 0.34, 9, 1), new Matrix4().makeTranslation(-way * 0.09, 0.25, 0), '#3d4a5c');
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(p), 3)); g.setAttribute('color', new BufferAttribute(new Float32Array(c), 3));
    const mesh = new Mesh(g, new MeshBasicMaterial({ vertexColors: true, side: DoubleSide })), under = new Mesh(new PlaneGeometry(0.44, 0.2).rotateX(-Math.PI / 2), shadow); under.position.set(-way * 0.03, 0.004, 0); mesh.add(under);
    mesh.position.set(x, 0, z + side * 0.095); mesh.rotation.y = side * way * 0.14; group.add(mesh);
    return mesh;
  });
  const shoes = pair(feet.x, feet.z, feet.out), mine = pair(front + out * 0.09, mid, -out); // celles d'en face, puis celles qui viendront sous notre porte
  for (const m of mine) m.visible = false;

  // --- Les deux papiers, pliés en deux : l'un glisse par terre, l'autre attend sur l'étagère ---
  const slip = (x: number, y: number, z: number, turn: number) => {
    const g = new BoxGeometry(0.15, 0.006, 0.105, 2, 1, 1).toNonIndexed(), at = g.attributes.position, n = g.attributes.normal, c: number[] = [];
    for (let i = 0; i < at.count; i++) { if (at.getY(i) > 0 && at.getX(i) > 0.01) at.setY(i, 0.014); const l = light([x, y + 0.02, z], [0, 1, 0]), fold = n.getY(i) > 0.5 && Math.abs(at.getX(i)) < 0.01 ? 0.72 : 1; c.push(...[0.95, 0.93, 0.84].map((v, k) => v * (0.45 + l[k] * 0.8) * fold)); }
    g.setAttribute('color', new BufferAttribute(new Float32Array(c), 3));
    const mesh = new Mesh(g, new MeshBasicMaterial({ vertexColors: true, side: DoubleSide })); mesh.position.set(x, y, z); mesh.rotation.y = turn; group.add(mesh); return mesh;
  };
  const lying = feet.x + feet.out * 0.4, first = slip(lying, 0.008, feet.z + 0.03, 0.5); first.visible = false;
  const shelf = back + out * 0.12, second = slip(shelf, 1.055, mid - 0.03, 1.25); second.visible = false;

  // --- La lampe au mur ; sa lumière sur les murs est calculée avec celle de la salle (`own`, dans room-build.ts) ---
  {
    const lamp = new Mesh(new BoxGeometry(0.05, 0.09, 0.34), new MeshBasicMaterial({ color: new Color(1.5, 1.42, 1.18) })), base = new Mesh(new BoxGeometry(0.03, 0.13, 0.4), new MeshBasicMaterial({ color: '#6f7d74' }));
    lamp.position.set(back + out * 0.065, 1.95, mid); base.position.set(back + out * 0.03, 1.95, mid);
    const halo = new Sprite(new SpriteMaterial({ map: puff, color: '#ffe9b0', transparent: true, opacity: 0.28, blending: AdditiveBlending, depthWrite: false })); halo.position.set(back + out * 0.12, 1.95, mid); halo.scale.setScalar(0.9);
    group.add(lamp, base, halo);
  }

  // --- La cigarette, posée au bord de l'étagère, qui fume encore ---
  const cigarette = new Group(); cigarette.position.set(back + out * 0.17, 1.062, mid + 0.17); cigarette.visible = false; group.add(cigarette);
  const stick = (long: number, x: number, tint: string) => { const m = new Mesh(new CylinderGeometry(0.0075, 0.0075, long, 7).rotateZ(Math.PI / 2).translate(x, 0, 0), new MeshBasicMaterial({ color: tint })); cigarette.add(m); };
  stick(0.05, 0, '#d9dcd2'); stick(0.026, -out * 0.038, '#b9793c'); stick(0.01, out * 0.029, '#ff6a2a'); cigarette.rotation.y = 0.35;
  const ember = new Sprite(new SpriteMaterial({ map: puff, color: '#ff6a24', transparent: true, blending: AdditiveBlending, depthWrite: false }));
  ember.scale.setScalar(0.07); ember.position.x = out * 0.03; cigarette.add(ember);
  const smoke = Array.from({ length: 9 }, () => { const s = new Sprite(new SpriteMaterial({ map: puff, color: '#c9d8cf', transparent: true, opacity: 0, depthWrite: false })); cigarette.add(s); return s; });

  // --- Où l'on en est ---
  let taps = 0, t = -1, v = -1, near = false, away = false, walk = 9, picked = false, told = false, over = false, dip = 0, lit = 1, burn = 1, ashore = 0, gone = -1;
  let view: { from: Body; low: number; tight: number; to: Body & { low: number; tight: number }; t: number; long: number } | undefined, hold: Body | undefined, low = 0, tight = 0;
  const done = new Set<string>(), once = (name: string, act: () => void) => { if (!done.has(name)) { done.add(name); act(); } };
  /** Le regard va doucement vers `goal`, par le plus court. */
  const lead = (me: Body, goal: Partial<Body> & { low: number; tight?: number }, long: number) => {
    const turn = goal.turn ?? me.turn; view = { from: { x: me.x, z: me.z, turn: me.turn, tilt: me.tilt }, low, tight, t: 0, long, to: { x: goal.x ?? me.x, z: goal.z ?? me.z, tilt: goal.tilt ?? 0, low: goal.low, tight: goal.tight ?? 0, turn: me.turn + Math.atan2(Math.sin(turn - me.turn), Math.cos(turn - me.turn)) } };
  };
  const inside = (me: Body) => (me.x - to.x) * out < -0.1 && me.z > place.z0 && me.z < place.z1;

  const self = {
    /** `loud` : 1 tout près, 0 au loin. `side` : de -1 à 1, d'où vient le bruit. */
    noise: (() => {}) as (what: Noise, loud?: number, side?: number) => void,
    knock: (() => {}) as (door: Door) => void,
    read: (() => {}) as (sheet: string) => void,
    /** On ne marche plus, le regard est guidé. */
    get still() { return !!view || (t >= 0 && t < TAKE) || (v >= 0 && v < FREE); },
    /** De combien on se penche. */
    get low() { return low; },
    /** De combien l'image se resserre, en degrés. */
    get tight() { return tight; },
    get light() { return lit; },
    /** L'installation passe derrière, le temps d'écouter les pas. */
    get voices() { return 1 - 0.7 * ashore; },
    get state() { return { taps, t, v, picked, told, over, shoes: shoes[0].visible, mine: mine.map((m) => m.visible && +m.position.x.toFixed(2)) }; },
    /** On a toqué à la porte aux chaussures. */
    knocked: (me: Body) => {
      taps++;
      if (taps === 2) { near = true; walk = 0; }
      if (taps === 3) { near = true; t = 0; lead(me, { x: feet.x + feet.out * 1.2, z: feet.z, turn: Math.atan2(-feet.out, 0), tilt: -0.5, low: 0.9, tight: 14 }, 1.5); }
    },
    /** Un papier vient d'être reposé. */
    closed: (me: Body, sheet: string) => {
      if (sheet === 'slip') { lead(me, { tilt: 0, low: 0 }, 0.9); if (to.hush) { to.hush = false; self.noise('lock', 0.8, 0.5); second.visible = cigarette.visible = true; } }
      if (sheet === 'second') told = true;
    },
    spots: (me: Body): Spot[] => {
      if (self.still) return [];
      if (t >= TAKE && !picked) return Math.hypot(me.x - lying, me.z - feet.z) < 1.3 ? [{ word: 'pick', x: lying, z: feet.z, act: () => { picked = true; first.visible = false; from.taken = false; from.mute = true; near = false; walk = 0; self.noise('paper'); self.read('slip'); } }] : [];
      if (second.visible && !over && v < 0 && inside(me) && !told) return [{ word: 'read', x: shelf, z: mid, act: () => { self.noise('paper'); self.read('second'); } }];
      return [];
    },
    /** `free` : on ne lit rien. */
    live: (time: number, dt: number, me: Body, free: boolean, calm: boolean) => {
      // --- Sous l'autre porte : elles reculent quand on approche, un pas après l'autre, et reviennent quand on est loin, ou quand on toque ---
      const far = Math.hypot(me.x - feet.x, me.z - feet.z);
      if (!near && !picked) { if (!away && far < 2.2) { away = true; walk = 0; } else if (away && far > 3.8) { away = false; walk = 0; } } else if (away === near) { away = !near; walk = 0; }
      if (picked && !away) { away = true; walk = 0; }
      walk += dt;
      shoes.forEach((shoe, i) => {
        // chaque pied attend son tour ; deux pas pour disparaître
        const steps = [0, 1].map((k) => { const u = calm ? 1 : Math.max(0, Math.min(1, (walk - 0.12 - (k * 2 + i) * 0.34) / 0.3)); if (near && u >= 1 && taps > 1) once(`near${k}${i}`, () => self.noise('step', 0.35)); return { u, e: soft(u) }; });
        const all = (steps[0].e + steps[1].e) / 2, behind = (away ? all : 1 - all) * 0.62;
        shoe.position.x = feet.x - feet.out * behind; shoe.position.y = Math.max(...steps.map((s) => Math.sin(Math.PI * s.u))) * 0.018;
        if (picked && all >= 1) shoe.visible = false; // il n'y a plus personne
      });
      // --- Le regard guidé ---
      if (view) {
        view.t = Math.min(1, view.t + dt / view.long); const k = calm ? (view.t < 0.5 ? 0 : 1) : soft(view.t);
        for (const key of ['x', 'z', 'turn', 'tilt'] as const) me[key] = view.from[key] + (view.to[key] - view.from[key]) * k;
        low = view.low + (view.to.low - view.low) * k; tight = view.tight + (view.to.tight - view.tight) * k;
        dip = calm ? Math.max(0, 1 - Math.abs(view.t - 0.5) / 0.3) : 0; // animations réduites : la vue change dans le noir
        if (view.t >= 1) { const { to } = view; view = undefined; if (self.still) hold = to; }
      } else if (self.still && hold) Object.assign(me, { x: hold.x, z: hold.z, turn: hold.turn, tilt: hold.tilt });
      if (!self.still) hold = undefined;
      // --- Le papier ---
      if (t >= 0 && t < TAKE + 1) {
        t += dt; const k = calm ? (t > SLIDE ? 1 : 0) : 1 - (1 - Math.min(1, Math.max(0, (t - SLIDE) / 0.8))) ** 3;
        if (t > SLIDE) once('slide', () => { first.visible = true; self.noise('paper'); });
        first.position.x = feet.x - feet.out * 0.12 + (lying - feet.x + feet.out * 0.12) * k; first.rotation.y = 0.05 + 0.45 * k;
      }
      // --- La cigarette ---
      if (cigarette.visible) {
        if (over) burn = Math.max(0, burn - dt / 12);
        ember.material.opacity = burn * (0.75 + (calm ? 0 : 0.25 * Math.sin(time * 1.7)));
        smoke.forEach((s, i) => { const u = calm ? (i + 0.5) / smoke.length : (time * 0.16 + i / smoke.length) % 1; s.position.set(out * 0.03 + Math.sin(u * 7 + (calm ? 0 : time * 0.6)) * 0.035 * u, 0.02 + u * 0.75, Math.cos(u * 5 + (calm ? 0 : time * 0.4)) * 0.03 * u); s.scale.setScalar(0.025 + u * 0.13); s.material.opacity = burn * 0.5 * Math.min(1, u * 8) * (1 - u) ** 1.3; });
      }
      // --- La porte fermée : quelqu'un vient ---
      if (told && !over && v < 0 && free && inside(me) && !to.open && !to.goal) v = 0;
      if (v >= 0) {
        v += dt;
        STEPS.forEach((at, i) => { if (v >= at) once(`step${i}`, () => self.noise('step', 0.3 + 0.7 * ((i + 1) / STEPS.length) ** 1.5, -0.8 * (1 - i / (STEPS.length - 1)))); });
        if (v > LOOK) once('look', () => lead(me, { x: front - out * 0.84, z: mid, turn: Math.atan2(out, 0), tilt: -0.27, low: 1.24, tight: 34 }, 1.9));
        mine.forEach((shoe, i) => { // l'une après l'autre, elles se posent sur les deux derniers pas
          const u = gone >= 0 && gone < 9 ? 1 - Math.min(1, Math.max(0, (gone - i * 0.5) / 0.45)) : Math.min(1, Math.max(0, (v - STEPS[STEPS.length - 2 + i] + 0.42) / 0.42)), k = calm ? (u < 1 ? 0 : 1) : soft(u);
          shoe.visible = u > 0 && !over && k > 0; shoe.position.set(front + out * (0.09 + 0.22 * (1 - k)), calm ? 0 : Math.sin(Math.PI * u) * 0.035, mid + (i ? 0.095 : -0.095) - 0.5 * (1 - k));
        });
        if (v > KNOCK) once('knock', () => self.knock(to));
        if (v > RISE) once('rise', () => lead(me, { x: front - out * 0.7, z: mid, turn: Math.atan2(out, 0), tilt: 0, low: 0 }, FREE - RISE));
        if (v > FREE && !over && gone < 0) {
          if (to.goal) { over = true; dip = 1.6; for (const m of mine) m.visible = false; } // on ouvre : la lumière manque un instant, et il n'y a personne
          else if (v > LEAVE) gone = 0;
        }
        if (gone >= 0 && !over) { // on n'a pas ouvert : les pas repartent
          gone += dt; [0.45, 0.95, 1.6, 2.25, 2.9].forEach((at, i) => { if (gone >= at) once(`leave${i}`, () => self.noise('step', 0.8 * 0.68 ** i, 0.18 * i)); });
          if (gone > 3 || to.goal) { over = true; if (to.goal) dip = 1.6; for (const m of mine) m.visible = false; }
        }
      }
      const watched = v >= 0 && !over; ashore += ((watched ? 1 : 0) - ashore) * (1 - Math.exp(-dt * 1.4));
      if (over && dip > 0) dip = Math.max(0, dip - dt * 1.9);
      lit = (1 - (1 - DIM) * ashore) * (1 - Math.min(calm ? 1 : 0.8, dip));
    }
  };
  return self;
};
export type Visit = ReturnType<typeof buildVisit>;
