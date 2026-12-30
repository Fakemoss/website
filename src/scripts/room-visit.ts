// Le mot sous la porte aux chaussures. On toque trois fois : quelqu'un s'approche et glisse un papier, « Not here. Three doors down. »
// La cabine d'à côté s'ouvre alors : une cigarette fume encore, un autre papier dit de fermer la porte. Des pas viennent, les chaussures s'arrêtent sous notre porte, on toque. Dehors, il n'y a personne.
// Une seule fois par visite. Le regard est guidé vers le bas de la porte quand il s'y passe quelque chose, puis rendu.
import { AdditiveBlending, BoxGeometry, BufferAttribute, BufferGeometry, CanvasTexture, Color, CylinderGeometry, DoubleSide, Group, Matrix4, Mesh, MeshBasicMaterial, PlaneGeometry, SphereGeometry, Sprite, SpriteMaterial, SRGBColorSpace, TextureLoader } from 'three';
import letter from '../assets/room/letter.png?url';
import type { Door } from './room-build';
import type { Body, Noise, Place, Spot } from './room-tasks';
import { EYE } from './room-map';
import { CASE, buildCase } from './room-case';
import { type Ring, grit, rod } from './room-smoke';

type V = [number, number, number];
/** Un mégot par terre. */
export interface Ash { x: number; z: number; turn: number }
const REPLY = 0.95; // le silence avant qu'on réponde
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

  // --- Les deux papiers à lettres, pliés en deux, le bas du dessin dessus : l'un glisse par terre, l'autre attend sur l'étagère ---
  const print = new TextureLoader().load(letter); print.colorSpace = SRGBColorSpace;
  const slip = (x: number, y: number, z: number, turn: number, way: number, size = 1, over = 0) => { // `over` : l'épaisseur de ce qu'il cache // `way` : vers où regarde celui qui lit
    const p: number[] = [], uv: number[] = [], c: number[] = [], index: number[] = [], N = 8, l = light([x, y + 0.02, z], [0, 1, 0]);
    for (const top of [0, 1]) for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
      const u = i / N, v = j / N, from = 1 - v, rise = top * (0.002 + 0.011 * from ** 2.2 + 0.004 * from * Math.sin(u * 5 + 0.6)); // la feuille du dessus bâille
      const drop = over * (1 - soft((Math.max(Math.abs(v - 0.5) * 0.128 * size - CASE.d / 2 - 0.003, Math.abs(u - 0.5) * 0.17 * size - CASE.w / 2 - 0.003) / 0.022) * (top ? 0.75 : 1)));
      p.push(way * (v - 0.5) * 0.128 * size, 0.002 + rise + drop, -way * ((u - 0.5) * 0.17 + (1 - top) * 0.004) * size); uv.push(u, v / 2);
      const shade = (top ? 0.92 + 0.1 * from : 0.7) * (v > 0.97 ? 0.8 : 1); c.push(...l.map((k) => Math.min(1.04, 0.5 + k * 0.6) * shade));
    }
    for (const top of [0, 1]) for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = (top * (N + 1) + j) * (N + 1) + i, b = a + N + 1; index.push(a, a + 1, b, b, a + 1, b + 1); }
    const g = new BufferGeometry(); g.setIndex(index); g.setAttribute('position', new BufferAttribute(new Float32Array(p), 3)); g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2)); g.setAttribute('color', new BufferAttribute(new Float32Array(c), 3));
    const mesh = new Mesh(g, new MeshBasicMaterial({ map: print, vertexColors: true, side: DoubleSide, alphaTest: 0.5 })), under = new Mesh(new PlaneGeometry(0.2 * size, 0.24 * size).rotateX(-Math.PI / 2), shadow); under.position.y = 0.001; mesh.add(under);
    mesh.position.set(x, y, z); mesh.rotation.y = turn; group.add(mesh); return mesh;
  };
  const lying = feet.x + feet.out * 0.4, first = slip(lying, 0.008, feet.z + 0.03, 0.5, -feet.out); first.visible = false;
  const shelf = back + out * 0.12, second = slip(shelf, 1.052, mid - 0.09, 0.1, -out, 1.16, CASE.h + 0.003); second.visible = false;

  // --- La lampe au mur ; sa lumière sur les murs est calculée avec celle de la salle (`own`, dans room-build.ts) ---
  {
    const lamp = new Mesh(new BoxGeometry(0.05, 0.09, 0.34), new MeshBasicMaterial({ color: new Color(1.5, 1.42, 1.18) })), base = new Mesh(new BoxGeometry(0.03, 0.13, 0.4), new MeshBasicMaterial({ color: '#6f7d74' }));
    lamp.position.set(back + out * 0.065, 1.95, mid); base.position.set(back + out * 0.03, 1.95, mid);
    const halo = new Sprite(new SpriteMaterial({ map: puff, color: '#ffe9b0', transparent: true, opacity: 0.28, blending: AdditiveBlending, depthWrite: false })); halo.position.set(back + out * 0.12, 1.95, mid); halo.scale.setScalar(0.9);
    group.add(lamp, base, halo);
  }

  // --- La cigarette, oubliée sur l'étagère : le filtre, le papier, le bord roussi, la braise, et une longue cendre qui n'est pas encore tombée ---
  const cigarette = new Group(); cigarette.position.set(back + out * 0.15, 1.0605, mid + 0.1); cigarette.rotation.y = out * 0.3; cigarette.visible = false; cigarette.scale.setScalar(0.88); group.add(cigarette);
  const kit = buildCase(group, light, shadow, [shelf, 1.0525, mid - 0.09], -out, EYE);
  const crumbs = new Group(), lain = new Mesh(new PlaneGeometry(0.19, 0.045).rotateX(-Math.PI / 2), shadow); // la cendre tombée reste sur l'étagère
  const R = 0.0085, FILTER: Ring[] = [[-0.074, R * 0.86, '#cbb694'], [-0.0735, R, '#c98a4a'], [-0.067, R, '#bd7a3b'], [-0.061, R, '#cd8f4f'], [-0.054, R, '#bd7a3b'], [-0.0482, R, '#c98a4a'], [-0.048, R * 1.02, '#d9b45a'], [-0.0445, R * 1.02, '#d9b45a'], [-0.0443, R, '#f1efe6']].map(([at, r, tint]) => ({ at, r, tint }) as Ring);
  {
    const stick = rod([...FILTER, { at: -0.012, r: R, tint: '#ebe9df' }, { at: 0.006, r: R, tint: '#f3f1e8' }, { at: 0.022, r: R, tint: '#e9e4d6' }, { at: 0.026, r: R * 0.98, tint: '#8d6a48' }, { at: 0.0285, r: R * 0.95, tint: '#2b1d18' }, { at: 0.0305, r: R * 0.93, tint: '#ff7a2e', hot: true }, { at: 0.034, r: R * 0.9, tint: '#e2461a', hot: true }, { at: 0.0365, r: R * 0.92, tint: '#6d625c', rough: true },
      { at: 0.044, r: R * 0.88, tint: '#a7a7a1', rough: true, fall: 0.0006 }, { at: 0.052, r: R * 0.84, tint: '#8b8b86', rough: true, fall: 0.0016 }, { at: 0.06, r: R * 0.7, tint: '#b4b4ad', rough: true, fall: 0.003 }, { at: 0.064, r: R * 0.3, tint: '#93938d', rough: true, fall: 0.004 }], light([back + out * 0.15, 1.08, mid + 0.1], [0, 1, 0]));
    lain.position.y = -0.0078; stick.rotation.y = -Math.PI / 2; stick.add(lain); crumbs.position.copy(cigarette.position); crumbs.rotation.copy(cigarette.rotation); crumbs.scale.copy(cigarette.scale); crumbs.visible = false; group.add(crumbs); cigarette.add(stick); // couchée en travers, la braise à gauche
    for (let i = 0; i < 6; i++) { const m = new Mesh(new BoxGeometry(0.003, 0.0015, 0.004), new MeshBasicMaterial({ color: i % 2 ? '#8f8f89' : '#6d6d68' })); m.position.set((grit(i) - 0.5) * 0.04, -0.0075, 0.045 + grit(i + 9) * 0.035); m.rotation.y = i; crumbs.add(m); }
  }
  const rest = cigarette.position.clone(), TIP = 0.033, ember = new Sprite(new SpriteMaterial({ map: puff, color: '#ff6a24', transparent: true, blending: AdditiveBlending, depthWrite: false }));
  ember.scale.setScalar(0.055); ember.position.set(out * 0.004, 0.002, TIP); cigarette.add(ember);
  // la fumée : deux filets qui montent droit, puis s'enroulent et se défont
  const LONG = 40, smoke = [0, 1].map((k) => {
    const g = new BufferGeometry(), index: number[] = [];
    g.setAttribute('position', new BufferAttribute(new Float32Array(LONG * 9), 3)); g.setAttribute('color', new BufferAttribute(new Float32Array(LONG * 12), 4));
    for (let i = 0; i + 1 < LONG; i++) for (const e of [0, 1]) { const a = i * 3 + e; index.push(a, a + 1, a + 3, a + 1, a + 4, a + 3); }
    g.setIndex(index); const m = new Mesh(g, new MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: DoubleSide })); m.frustumCulled = false; cigarette.add(m); return { m, k };
  });
  const drift = (time: number, strength: number) => smoke.forEach(({ m, k }) => {
    const at = m.geometry.attributes.position, c = m.geometry.attributes.color;
    for (let i = 0; i < LONG; i++) {
      const u = i / (LONG - 1), s = time * 0.9 - u * 5.2, bend = u ** 1.5, z = TIP + bend * (0.05 * Math.sin(s + k * 1.9) + 0.03 * Math.sin(s * 1.9 + k * 4)) + (k ? 0.012 : -0.006) * bend, x = out * bend * 0.03 * Math.cos(s * 0.8 + k);
      const wide = 0.0035 + 0.03 * u ** 1.3 * (0.55 + 0.45 * Math.sin(s * 1.4 + k * 2.4)), a = strength * (k ? 0.34 : 0.55) * Math.min(1, u * 14) * (1 - u) ** 1.2 * (0.8 + 0.2 * Math.sin(s * 2.3 + k));
      for (const e of [-1, 0, 1]) { const n = i * 3 + e + 1; at.setXYZ(n, x, 0.006 + u * 0.62, z + e * wide); c.setXYZW(n, 0.72, 0.82, 0.76, e ? 0 : a); }
    }
    at.needsUpdate = c.needsUpdate = true;
  });

  // --- Le mégot : il tombe là où l'on est, rebondit, s'éteint, et reste par terre ---
  const drop = () => {
  const stub = new Group(), dying = new Sprite(ember.material.clone()), dim = new Mesh(new PlaneGeometry(0.17, 0.09).rotateX(-Math.PI / 2), shadow); stub.visible = false; stub.scale.setScalar(1.7); group.add(stub);
  const butt = rod([...FILTER, { at: -0.034, r: R, tint: '#e6e1d3' }, { at: -0.028, r: R * 1.02, tint: '#8d6a48', rough: true }, { at: -0.024, r: R * 0.95, tint: '#2b1d18', rough: true }, { at: -0.021, r: R * 0.6, tint: '#6d625c', rough: true }, { at: -0.02, r: 0, tint: '#3a322e' }], [0.75, 0.8, 0.72]);
  butt.position.x = 0.05; dying.position.set(0.027, 0.002, 0); dying.scale.setScalar(0.05); stub.add(butt, dying); dim.visible = false; group.add(dim);
  return { stub, dying, dim, butt, landing: 0, x: 0, z: 0, fromX: 0, fromZ: 0, turn: 0 };
  };
  const butts: ReturnType<typeof drop>[] = [];
  const settle = (one: ReturnType<typeof drop>) => { const l = light([one.x, 0.05, one.z], [0, 1, 0]); one.butt.material.color.setRGB(...(l.map((k) => Math.min(1.1, 0.35 + k * 0.8)) as V)); one.stub.visible = true; one.dim.position.set(one.x, 0.003, one.z); one.dim.rotation.y = one.turn; };

  // --- Où l'on en est ---
  let taps = 0, t = -1, v = -1, near = false, away = false, walk = 9, picked = false, told = false, told0 = false, over = false, dip = 0, lit = 1, lips = -1, ashore = 0, gone = -1;
  let view: { from: Body; low: number; tight: number; to: Body & { low: number; tight: number }; t: number; long: number } | undefined, hold: Body | undefined, low = 0, tight = 0;
  /** Quand on a toqué ; `reply` : le temps écoulé depuis qu'on nous répond, et l'écart entre deux coups. */
  let struck: number[] = [], answer = -1, gap = 0.45, now = 0, silence = () => {};
  const done = new Set<string>(), once = (name: string, act: () => void) => { if (!done.has(name)) { done.add(name); act(); } };
  /** Le regard va doucement vers `goal`, par le plus court. */
  const lead = (me: Body, goal: Partial<Body> & { low: number; tight?: number }, long: number) => {
    const turn = goal.turn ?? me.turn; view = { from: { x: me.x, z: me.z, turn: me.turn, tilt: me.tilt }, low, tight, t: 0, long, to: { x: goal.x ?? me.x, z: goal.z ?? me.z, tilt: goal.tilt ?? 0, low: goal.low, tight: goal.tight ?? 0, turn: me.turn + Math.atan2(Math.sin(turn - me.turn), Math.cos(turn - me.turn)) } };
  };
  const inside = (me: Body) => (me.x - to.x) * out < -0.1 && me.z > place.z0 && me.z < place.z1;

  const self = {
    /** `loud` : 1 tout près, 0 au loin. `side` : de -1 à 1, d'où vient le bruit. */
    noise: (() => {}) as (what: Noise, loud?: number, side?: number) => void,
    knock: (() => () => {}) as (door: Door, hits?: [number, number][]) => () => void,
    read: (() => {}) as (sheet: string) => void,
    /** Peut-on poser quelque chose par terre ici ? */
    clear: (() => true) as (x: number, z: number) => boolean,
    /** La cigarette, finie, tombe des lèvres. */
    fallen: (me: Body) => {
      const far = [0.6, 0.42, 0.25, 0].find((d) => self.clear(me.x + Math.sin(me.turn) * d, me.z + Math.cos(me.turn) * d)) ?? 0;
      const one = drop(); butts.push(one); Object.assign(one, { fromX: me.x + Math.sin(me.turn) * Math.min(0.12, far), fromZ: me.z + Math.cos(me.turn) * Math.min(0.12, far), x: me.x + Math.sin(me.turn) * far, z: me.z + Math.cos(me.turn) * far, turn: me.turn + 0.9 + butts.length * 1.3 }); settle(one);
    },
    /** Ceux d'avant : recommencer la visite ne balaie pas le sol. */
    get ash(): Ash[] { return butts.map(({ x, z, turn }) => ({ x, z, turn })); },
    litter: (old: Ash[]) => { for (const { x, z, turn } of old) { const one = drop(); butts.push(one); Object.assign(one, { x, z, turn, fromX: x, fromZ: z, landing: 19.9 }); settle(one); } },
    /** Où sont les mégots, une fois par terre. */
    get butts() { return butts.filter((b) => b.landing > 1.4).map(({ stub: { position: p } }) => ({ x: p.x, y: p.y, z: p.z })); },
    /** On prend une cigarette dans l'étui. */
    get busy() { return kit.busy; },
    /** Est-ce qu'on en a déjà une aux lèvres ? */
    lit: (() => false) as () => boolean,
    /** La cigarette est aux lèvres : la suite est dans room-smoke.ts. */
    smoke: (() => {}) as (me: Body, unlit?: boolean) => void,
    /** On ne marche plus, le regard est guidé. */
    get still() { return !!view || (t >= 0 && t < TAKE) || (v >= 0 && v < FREE); },
    /** Quelqu'un vient toquer : il ne doit y avoir personne d'autre. */
    get alone() { return v >= 0 && !over; },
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
      taps++; struck.push(now); answer = -1; from.turn?.(0); silence();
      if (taps === 2) { near = true; walk = 0; }
      if (taps === 3) { near = true; t = 0; lead(me, { x: feet.x + feet.out * 1.2, z: feet.z, turn: Math.atan2(-feet.out, 0), tilt: -0.5, low: 0.9, tight: 14 }, 1.5); }
    },
    /** Un papier vient d'être reposé. */
    closed: (me: Body, sheet: string) => {
      if (sheet === 'slip') { told0 = true; lead(me, { tilt: 0, low: 0 }, 0.9); if (to.hush) { to.hush = false; self.noise('lock', 0.8, 0.5); second.visible = cigarette.visible = crumbs.visible = true; } }
      if (sheet === 'second') told = true;
    },
    spots: (me: Body): Spot[] => {
      if (self.still) return [];
      if (t >= TAKE && !picked) return Math.hypot(me.x - lying, me.z - feet.z) < 1.3 ? [{ word: 'pick', x: lying, z: feet.z, act: () => { picked = true; first.visible = false; from.taken = false; from.mute = from.hush = true; near = false; walk = 0; self.noise('paper'); self.read('slip'); } }] : [];
      if (!inside(me) || (v >= 0 && !over)) return [];
      const found: Spot[] = [];
      if (second.visible && !told) found.push({ word: 'read', x: shelf, z: mid - 0.05, act: () => { self.noise('paper'); second.visible = false; kit.show(); self.read('second'); } });
      if (cigarette.visible && lips < 0) found.push({ word: 'smoke', x: shelf, z: mid + 0.12, act: () => { lips = 0; } });
      if (kit.shut && told) found.push({ word: 'open', x: shelf, z: mid - 0.09, act: () => { kit.noise = self.noise; kit.spring(); } });
      if (kit.ready && !cigarette.visible && !self.lit()) found.push({ word: 'smoke', x: shelf, z: mid - 0.05, act: () => { kit.lips = (me) => self.smoke(me, true); kit.take(me); } });
      return found;
    },
    /** `free` : on ne lit rien. */
    live: (time: number, dt: number, me: Body, free: boolean, calm: boolean) => {
      // --- Sous l'autre porte : elles reculent quand on approche, un pas après l'autre, et reviennent quand on est loin, ou quand on toque ---
      const far = Math.hypot(me.x - feet.x, me.z - feet.z);
      if (!near && !picked) { if (!away && far < 2.2) { away = true; walk = 0; } else if (away && far > 3.8) { away = false; walk = 0; } } else if (away === near) { away = !near; walk = 0; }
      if (picked && !away) { away = true; walk = 0; }
      walk += dt; now += dt;
      // --- On a toqué une ou deux fois, puis plus rien : trois coups répondent de l'intérieur, au même rythme ---
      if (taps > 0 && taps < 3 && far < 3) {
        const quiet = now - struck[struck.length - 1];
        if (answer < 0 && quiet > REPLY && struck.length) { gap = struck.length > 1 ? Math.max(0.25, Math.min(0.7, struck[struck.length - 1] - struck[struck.length - 2])) : 0.45; answer = 0; silence = self.knock(from, [0, 1, 2].map((i) => [i * gap, 0.72 + i * 0.08])); struck = [struck[struck.length - 1]]; }
      }
      if (answer >= 0) {
        answer += dt; const i = Math.min(2, Math.floor(answer / gap)), u = answer - i * gap;
        if (!calm) from.turn?.(0.011 * Math.exp(-u * 16) * Math.abs(Math.sin(u * 48))); // le battant tremble à peine
        if (answer > gap * 2 + 0.4) { answer = -1; from.turn?.(0); struck = []; }
      }
      shoes.forEach((shoe, i) => {
        // chaque pied attend son tour ; deux pas pour disparaître
        const steps = [0, 1].map((k) => { const u = calm ? 1 : Math.max(0, Math.min(1, (walk - 0.12 - (k * 2 + i) * 0.34) / 0.3)); if (near && u >= 1 && taps > 1) once(`near${k}${i}`, () => self.noise('step', 0.35)); return { u, e: soft(u) }; });
        const all = (steps[0].e + steps[1].e) / 2, behind = (away ? all : 1 - all) * 0.62;
        shoe.position.x = feet.x - feet.out * behind; shoe.position.y = Math.max(...steps.map((s) => Math.sin(Math.PI * s.u))) * 0.018;
        if (picked && all >= 1) shoe.visible = false; // il n'y a plus personne
      });
      if (picked && from.hush && told0 && !shoes.some((s) => s.visible)) { from.hush = from.mute = false; self.noise('lock', 0.5); } // la cabine est libre (room-laser.ts)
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
        if (lips >= 0) { // elle monte à la bouche, et sort de la vue par le bas
          lips = Math.min(1, lips + dt / (calm ? 0.05 : 1.15)); const k = soft(lips), to = { x: me.x + Math.sin(me.turn) * 0.16, y: EYE - low - 0.2, z: me.z + Math.cos(me.turn) * 0.16 };
          cigarette.position.set(rest.x + (to.x - rest.x) * k, rest.y + (to.y - rest.y) * k + Math.sin(Math.PI * k) * 0.02, rest.z + (to.z - rest.z) * k); cigarette.rotation.y = out * 0.3 + Math.atan2(Math.sin(me.turn - out * 0.3), Math.cos(me.turn - out * 0.3)) * soft(lips * 1.5); lain.visible = false; // le filtre vers la bouche, la braise devant
          if (lips >= 1) { cigarette.visible = false; self.smoke(me); }
        }
        const burn = lips < 0 ? 1 : 1 - soft(lips * 2);
        ember.material.opacity = burn * (0.75 + (calm ? 0 : 0.25 * Math.sin(time * 1.7)));
drift(calm ? 2 : time, burn);
      }
      // --- Le mégot tombe ---
      kit.live(dt, me, calm);
      for (const one of butts) if (one.landing < 20) {
        const { stub, dying, dim } = one;
        const before = one.landing, landing = one.landing += dt, hit = 0.5, u = landing / hit, hop = u < 1 ? 1.4 * (1 - u * u) : u < 1.5 ? 0.075 * Math.sin((u - 1) * 2 * Math.PI) : u < 1.8 ? 0.02 * Math.sin(((u - 1.5) / 0.3) * Math.PI) : 0, k = calm ? 1 : 1 - (1 - Math.min(1, landing / 1.3)) ** 2;
        stub.position.set(one.fromX + (one.x - one.fromX) * k, 0.016 + (calm ? 0 : hop), one.fromZ + (one.z - one.fromZ) * k); stub.rotation.set(0, one.turn - (1 - k) * 2.5, calm || u >= 1.8 ? 0 : hop * 7); dim.visible = calm || u >= 1;
        if (before < hit && landing >= hit) self.noise('tap', 0.12);
        dying.material.opacity = Math.max(0, 1 - landing / 14) * 0.8;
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
