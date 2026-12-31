// La clé USB oubliée, sur un porte-clés en peluche : pendue à un crochet derrière une porte, « Take ». Elle ne se branche qu'à l'enceinte 1 (« Plug in ») : `room.drive` y remplace la piste 1 jusqu'à la fin (room.ts).
import { AdditiveBlending, BoxGeometry, BufferAttribute, BufferGeometry, CanvasTexture, Color, ConeGeometry, CylinderGeometry, DoubleSide, Group, Matrix4, Mesh, MeshBasicMaterial, NearestFilter, PlaneGeometry, Quaternion, SphereGeometry, Sprite, SpriteMaterial, SRGBColorSpace, TorusGeometry, Vector3 } from 'three';
import type { Door } from './room-build';
import type { Body, Noise, Spot } from './room-tasks';
import { SPEAKERS } from './room-map';

type V = [number, number, number];
interface Kit { group: Group; light: (at: V, normal: V) => V; door: Door }
const soft = (u: number) => { const k = Math.min(1, Math.max(0, u)); return k * k * (3 - 2 * k); };

/** Comme la caisse des enceintes (room-build.ts) : penchée de `LEAN`. La prise est en haut de la façade, l'anneau à `STEM` d'elle. */
const LEAN = 0.42, PORT: V = [0.09, 0.17, 0.16], STEM = 0.092, BIG = 1.22;
/** Le geste vers l'enceinte : la main monte, puis pousse. `STOW` : de la porte à la poche. */
const REACH = 0.55, CLICK = 0.75, STOW = 0.5;
/** Il faut lever un peu les yeux pour brancher. */
const UP = 0.12;
const TALL = 0.19;

/** Le petit monstre : une combinaison de mousse, un visage lisse et endormi, des oreilles qui tombent, deux petites cornes. Les pieds en bas, haut de 1. */
const sew = () => {
  const p: number[] = [], c: number[] = [], seed = { at: 7 }, chance = () => { seed.at = (seed.at * 16807) % 2147483647; return seed.at / 2147483647; };
  const lamp = new Vector3(-0.35, 0.75, 0.55).normalize();
  const add = (g: BufferGeometry, m: Matrix4, tint: string, lit?: Vector3, k = 1) => {
    const flat = (g.index ? g.toNonIndexed() : g).applyMatrix4(m); if (!flat.attributes.normal) flat.computeVertexNormals();
    const at = flat.attributes.position.array, n = flat.attributes.normal, color = new Color(tint), way = new Vector3();
    for (let i = 0; i < n.count; i++) { way.copy(lit ?? way.fromBufferAttribute(n, i).normalize()); const s = k * (0.72 + 0.42 * way.dot(lamp)); p.push(at[i * 3], at[i * 3 + 1], at[i * 3 + 2]); c.push(color.r * s, color.g * s, color.b * s); }
  };
  const FUR = ['#5f8a4a', '#6f9c55', '#4f7a43', '#86ad62'], up = new Vector3(0, 1, 0), q = new Quaternion();
  /** Une boule de fourrure : le tissu sombre dessous, des mèches qui retombent dessus. `bare` : pas de mèches là. */
  const fluff = (at: V, r: V, many: number, long: number, turn = 0, bare?: (d: Vector3) => boolean) => {
    const place = new Matrix4().makeTranslation(...at).multiply(new Matrix4().makeRotationZ(turn));
    add(new SphereGeometry(1, 12, 9), place.clone().multiply(new Matrix4().makeScale(...r)), '#456b3b');
    for (let i = 0; i < many; i++) {
      const y = 1 - (2 * (i + 0.5)) / many, a = i * 2.39996, s = Math.sqrt(1 - y * y), d = new Vector3(Math.cos(a) * s, y, Math.sin(a) * s); if (bare?.(d)) continue;
      const root = new Vector3(d.x * r[0], d.y * r[1], d.z * r[2]).applyMatrix4(place), out = new Vector3(d.x / r[0], d.y / r[1], d.z / r[2]).applyAxisAngle(new Vector3(0, 0, 1), turn).normalize();
      const way = out.clone().add(new Vector3((chance() - 0.5) * 0.7, -0.55 - chance() * 0.4, (chance() - 0.5) * 0.7)).normalize(), size = long * (0.75 + chance() * 0.6);
      add(new ConeGeometry(long * 0.36, size, 3, 1, true), new Matrix4().compose(root.addScaledVector(way, size * 0.3), q.setFromUnitVectors(up, way), new Vector3(1, 1, 1)), FUR[Math.floor(chance() * 4)], out);
    }
  };
  const ball = (at: V, r: V, tint: string, turn = 0) => add(new SphereGeometry(1, 9, 7), new Matrix4().makeTranslation(...at).multiply(new Matrix4().makeRotationZ(turn)).multiply(new Matrix4().makeScale(...r)), tint);
  const SKIN = '#e6c3a4', HORN = '#efe3c4';
  fluff([0, 0.3, 0], [0.2, 0.2, 0.165], 190, 0.06);
  fluff([0, 0.665, 0], [0.285, 0.245, 0.235], 260, 0.065, 0, (d) => d.z > 0.45 && Math.hypot(d.x * 0.95, (d.y + 0.1) * 1.12) < 0.76);
  for (const s of [-1, 1]) {
    fluff([s * 0.105, 0.115, 0.015], [0.088, 0.1, 0.092], 46, 0.05); ball([s * 0.11, 0.035, 0.055], [0.072, 0.036, 0.098], SKIN);
    for (const i of [-1, 0, 1]) ball([s * 0.11 + i * 0.04, 0.036, 0.14], [0.022, 0.026, 0.024], SKIN);
    fluff([s * 0.225, 0.33, 0.035], [0.062, 0.115, 0.066], 46, 0.05, s * 0.55); ball([s * 0.292, 0.222, 0.055], [0.036, 0.04, 0.034], SKIN);
    // l'oreille tombe : une attache, puis un long pan, le dedans rose vers l'avant
    fluff([s * 0.255, 0.855, 0], [0.095, 0.062, 0.06], 34, 0.05, s * -0.35); fluff([s * 0.365, 0.69, 0.01], [0.078, 0.185, 0.052], 80, 0.055, s * 0.2);
    ball([s * 0.366, 0.68, 0.045], [0.042, 0.13, 0.026], '#b98aa6', s * 0.2);
    add(new ConeGeometry(0.036, 0.13, 7), new Matrix4().makeTranslation(s * 0.095, 0.945, 0.03).multiply(new Matrix4().makeRotationZ(s * -0.3)), HORN);
  }
  const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(p), 3)); g.setAttribute('color', new BufferAttribute(new Float32Array(c), 3));

  // le visage : dessiné, puis posé sur un galbe
  const board = Object.assign(document.createElement('canvas'), { width: 72, height: 60 }), pen = board.getContext('2d')!;
  const oval = (x: number, y: number, a: number, b: number, tint: string, turn = 0) => { pen.fillStyle = tint; pen.beginPath(); pen.ellipse(x, y, a, b, turn, 0, 7); pen.fill(); };
  pen.fillStyle = SKIN; pen.fillRect(0, 0, 72, 60);
  oval(36, 60, 34, 11, '#d6ad90'); oval(12, 38, 8, 5, '#dc9d97'); oval(60, 38, 8, 5, '#dc9d97');
  for (const s of [-1, 1]) { // de grands yeux, la paupière à mi-chemin
    const x = 36 + s * 16; oval(x, 27, 8.5, 9.5, '#241a1c'); oval(x, 30, 6, 5.5, '#5d4a2c'); oval(x, 29.5, 3.6, 4.4, '#100b0c');
    pen.save(); pen.beginPath(); pen.rect(x - 11, 14, 22, 12); pen.clip(); oval(x, 27, 9.5, 10.5, '#cfa588'); pen.restore();
    pen.fillStyle = '#3a2826'; pen.fillRect(x - 9, 25, 18, 2); pen.fillStyle = '#fff8ea'; pen.fillRect(x - 4, 28, 3, 3);
  }
  oval(36, 35, 3, 2, '#8a5a62');
  pen.strokeStyle = '#5a3634'; pen.lineWidth = 2; pen.beginPath(); pen.moveTo(27, 44); pen.quadraticCurveTo(36, 48, 46, 43); pen.stroke();
  pen.fillStyle = '#fffaf0'; pen.beginPath(); pen.moveTo(38, 45); pen.lineTo(45, 44); pen.lineTo(42.6, 53); pen.closePath(); pen.fill(); // une seule dent, de travers
  const map = Object.assign(new CanvasTexture(board), { magFilter: NearestFilter, colorSpace: SRGBColorSpace }), mask = new SphereGeometry(1, 16, 12, 0, Math.PI, 0.12 * Math.PI, 0.76 * Math.PI), at = mask.attributes.position, uv = mask.attributes.uv;
  for (let i = 0; i < at.count; i++) uv.setXY(i, 0.5 - at.getX(i) * -0.5, 0.5 + at.getY(i) * 0.53);
  mask.scale(0.218, 0.185, 0.115).translate(0, 0.638, 0.165);
  return { fur: g, mask, map };
};

export const buildDrive = ({ group, light, door }: Kit) => {
  const mats: MeshBasicMaterial[] = [], paint = (set: ConstructorParameters<typeof MeshBasicMaterial>[0]) => { const m = new MeshBasicMaterial({ side: DoubleSide, ...set }); mats.push(m); return m; };
  const plain = (hex: string) => { const m = paint({ color: hex }); m.userData.own = new Color(hex); return m; };
  const board = Object.assign(document.createElement('canvas'), { width: 32, height: 32 }), pen = board.getContext('2d')!, round = pen.createRadialGradient(16, 16, 0, 16, 16, 16);
  round.addColorStop(0, 'rgba(255,255,255,1)'); round.addColorStop(0.35, 'rgba(255,255,255,.35)'); round.addColorStop(1, 'rgba(255,255,255,0)'); pen.fillStyle = round; pen.fillRect(0, 0, 32, 32);
  const blur = new CanvasTexture(board), spark = (size: number) => { const s = new Sprite(new SpriteMaterial({ map: blur, color: '#7fc4ff', transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false })); s.scale.setScalar(size); return s; };

  // --- Le trousseau : l'anneau est l'origine, tout y pend ---
  const bunch = new Group(), plush = new Group(), stick = new Group(), steel = plain('#c3cbcd'), black = plain('#26282c');
  const ring = new Mesh(new TorusGeometry(0.014, 0.0022, 5, 14), steel); ring.position.y = -0.012;
  const { fur, mask, map } = sew(), toy = new Group(), chain = new Mesh(new CylinderGeometry(0.0028, 0.0028, 0.066, 5), steel); chain.position.y = -0.055;
  toy.add(new Mesh(fur, paint({ vertexColors: true })), new Mesh(mask, paint({ map }))); toy.scale.setScalar(TALL); toy.position.y = -0.084 - TALL * 0.915; plush.add(chain, toy);
  // la clé USB : une sangle, un corps noir, le bout en métal et sa langue bleue
  const bit = (w: number, h: number, d: number, y: number, m: MeshBasicMaterial, z = 0) => { const b = new Mesh(new BoxGeometry(w, h, d), m); b.position.set(0, y, z); stick.add(b); };
  bit(0.007, 0.016, 0.0025, -0.024, plain('#956c88')); bit(0.021, 0.042, 0.0095, -0.051, black); bit(0.0212, 0.004, 0.0097, -0.036, steel); bit(0.0135, 0.0145, 0.0055, -0.079, steel); bit(0.0105, 0.0035, 0.0058, -0.0853, plain('#2f6fd0'));
  const led = spark(0.055); led.position.set(0, -0.042, 0.008); stick.add(led);
  stick.scale.setScalar(BIG); bunch.add(ring, plush, stick);
  const tint = ([r, g, b]: V) => { const l = [r, g, b].map((v) => Math.min(1.12, 0.36 + v * 0.62)); for (const m of mats) { const own = m.userData.own as Color | undefined; m.color.setRGB((own?.r ?? 1) * l[0], (own?.g ?? 1) * l[1], (own?.b ?? 1) * l[2]); } };

  // --- Sur la porte : un crochet, du côté de la cabine ---
  const leaf = door.leaf!, inner = door.along * door.out, hook = new Group(), hx = door.width * 0.36, hy = 1.86; leaf.add(hook); hook.position.set(hx, hy, inner * 0.018); if (inner < 0) hook.rotation.y = Math.PI;
  { const plate = new Mesh(new CylinderGeometry(0.015, 0.015, 0.006, 8).rotateX(Math.PI / 2), steel), arm = new Mesh(new CylinderGeometry(0.004, 0.004, 0.04, 6).rotateX(Math.PI / 2), steel), tip = new Mesh(new CylinderGeometry(0.004, 0.004, 0.018, 6), steel); arm.position.z = 0.02; tip.position.set(0, 0.007, 0.04); hook.add(plate, arm, tip); }
  bunch.position.set(0, 0.002, 0.052); hook.add(bunch);
  /** Où est le crochet dans la pièce, et vers où la porte regarde de ce côté-là. */
  const hung = () => { const a = (door.open * Math.PI) / 2, s = Math.sin(a), k = Math.cos(a); return { x: door.x + door.out * s * hx, z: door.z + door.along * k * hx, nx: -door.out * k, nz: door.along * s }; };
  const glow = ([0, 1] as const).map((open) => { const was = door.open; door.open = open; const { x, z, nx, nz } = hung(); door.open = was; return light([x + nx * 0.06, hy - 0.12, z + nz * 0.06], [nx, 0, nz]); });

  // --- La prise, sur l'enceinte 1 ---
  const port = (({ x, y, z }) => {
    const aim = Math.atan2(4.2 - x, (z < 6 ? 6 : 4) - z), m = new Matrix4().makeTranslation(x, y + 0.02, z).multiply(new Matrix4().makeRotationY(aim)).multiply(new Matrix4().makeRotationX(LEAN));
    const at = new Vector3(...PORT).applyMatrix4(m), out = new Vector3(0, 0, 1).transformDirection(m), l = light([at.x + out.x * 0.1, at.y - 0.1, at.z + out.z * 0.1], [Math.sin(aim), 0, Math.cos(aim)]);
    const slot = new Mesh(new PlaneGeometry(0.024, 0.013), new MeshBasicMaterial({ color: '#9aa1a5', side: DoubleSide })), hole = new Mesh(new PlaneGeometry(0.017, 0.007), new MeshBasicMaterial({ color: '#07090a', side: DoubleSide })), call = spark(0.09);
    for (const [o, k] of [[slot, 0.003], [hole, 0.005], [call, 0.012]] as const) { o.position.copy(at).addScaledVector(out, k); if (o !== call) { o.rotation.order = 'YXZ'; o.rotation.set(LEAN, aim, 0); } group.add(o); }
    return { x, z, aim, at, out, l, call };
  })(SPEAKERS[0]);

  let where: 'door' | 'floor' | 'pocket' | 'speaker' | 'out' = 'door', u = -1, from = new Vector3(), turned = 0, sway = 0, drift = 0, side = 0, slip = 0, was = door.open, spin = 0, time = 0, fall = 0; const lying = { x: door.x - door.out * 0.12, z: door.mid + 0.1 };
  const HANG = 0.05, INTO = Math.PI / 2 + LEAN;
  const pose = (k: number) => { stick.rotation.set(INTO * k, 0, -0.62 * (1 - k)); stick.position.set(0, -0.012 * k, 0); plush.rotation.set(sway, 0, HANG * (1 - k) + side); };
  const self = {
    noise: (() => {}) as (what: Noise, loud?: number, side?: number) => void,
    /** Prise : room.ts charge le son. `start` : dans le geste du visiteur, l'iPhone ne l'accepte qu'à ce moment ; `plugged` : elle est entrée, le son commence. */
    ready: () => {}, start: () => {}, plugged: () => {},
    /** Retirée (« Unplug ») : elle revient en poche, et on peut la remettre. */
    unplugged: () => {},
    /** Le son joue en ce moment (room.ts le dit) : la petite lumière clignote. */
    sounding: false,
    get carried() { return where === 'pocket' && u < 0; },
    get state() { return { where, u, sway, side, shown: bunch.visible, hook: hung() }; },
    spots: (me: Body): Spot[] => {
      if (u >= 0) return [];
      if (where === 'door') {
        const { x, z, nx, nz } = hung(), dx = x - me.x, dz = z - me.z, far = Math.hypot(dx, dz), off = Math.atan2(dx, dz) - me.turn;
        if (dx * nx + dz * nz > -0.08 || Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) > Math.max(0.2, Math.atan2(0.14, far)) || me.tilt < -0.55) return []; // à côté, c'est la porte
        return [{ word: 'take', x, z, act: () => { group.attach(bunch); from.copy(bunch.position); turned = bunch.rotation.y; where = 'pocket'; u = 0; self.noise('clink', 0.9); self.noise('tap', 0.35); self.ready(); } }];
      }
      if (where === 'floor') return [{ word: 'take', x: lying.x, z: lying.z, act: () => { from.copy(bunch.position); turned = bunch.rotation.y; where = 'pocket'; u = 0; self.noise('clink', 0.9); self.ready(); } }];
      if (me.tilt < UP) return [];
      if (where === 'speaker') return [{ word: 'unplug', x: port.x, z: port.z, act: () => { where = 'out'; u = 0; from.set(me.x + Math.sin(me.turn) * 0.2, 1.2, me.z + Math.cos(me.turn) * 0.2); sway = side = drift = slip = 0; self.noise('tap', 0.8); self.noise('clink', 0.5); self.unplugged(); } }];
      if (where !== 'pocket') return [];
      return [{ word: 'plug', x: port.x, z: port.z, act: () => { where = 'speaker'; u = 0; from.set(me.x + Math.sin(me.turn) * 0.2, 1.2, me.z + Math.cos(me.turn) * 0.2); bunch.visible = true; tint(port.l); sway = side = drift = slip = 0; self.start(); } }];
    },
    live: (dt: number, me: Body, eye: number, calm: boolean) => {
      time += dt; const h = Math.min(dt, 0.05);
      if (where === 'door' && !door.turn && u < 0) { where = 'floor'; fall = 0; group.attach(bunch); from.copy(bunch.position); turned = bunch.rotation.y; sway = side = drift = slip = 0; } // MAXHETE a brûlé la porte : elle tombe par terre
      if (where === 'floor' && fall < 1) {
        fall = calm ? 1 : Math.min(1, fall + dt / 0.55); const k = fall * fall; bunch.position.set(from.x + (lying.x - from.x) * fall, from.y + (0.035 - from.y) * k, from.z + (lying.z - from.z) * fall); bunch.rotation.order = 'YXZ'; bunch.rotation.set((-Math.PI / 2) * k, turned + 0.7 * fall, 0); if (fall >= 1) { self.noise('clink', 0.8); self.noise('tap', 0.5); }
      }
      if (u >= 0) {
        const last = u; u += calm ? dt * 4 : dt;
        if (where === 'pocket') { // de la porte à la poche
          const k = soft(u / STOW), to = { x: me.x + Math.sin(me.turn) * 0.2, y: eye - 0.42, z: me.z + Math.cos(me.turn) * 0.2 };
          bunch.position.set(from.x + (to.x - from.x) * k, from.y + (to.y - from.y) * k + Math.sin(Math.PI * k) * 0.05, from.z + (to.z - from.z) * k); bunch.rotation.set(0, turned, 0); pose(0);
          if (u >= STOW) { u = -1; bunch.visible = false; }
        } else if (where === 'speaker' || where === 'out') { // elle monte devant la prise, puis entre ; retirée, le même chemin à l'envers
          const at = where === 'out' ? Math.max(0, CLICK - u) : u, p = port, k = soft(at / REACH), gap = STEM + 0.05 * (1 - soft((at - REACH) / (CLICK - REACH)));
          const x = p.at.x + p.out.x * gap, y = p.at.y + p.out.y * gap + 0.012, z = p.at.z + p.out.z * gap;
          bunch.position.set(from.x + (x - from.x) * k, from.y + (y - from.y) * k, from.z + (z - from.z) * k); bunch.rotation.set(0, p.aim, 0); pose(k);
          if (where === 'out') { if (u >= CLICK) { where = 'pocket'; u = -1; bunch.visible = false; } }
          else if (last < CLICK && u >= CLICK) { u = -1; self.noise('tap', 0.9); self.noise('clink', 0.4); if (!calm) { drift = -1.5; slip = 1.3; } self.plugged(); }
        }
      }
      // --- Le balancement : la porte l'emporte, l'enceinte le laisse retomber ---
      if (where === 'door') {
        const v = (door.open - was) / Math.max(dt, 0.001), push = v - spin; was = door.open; spin = v; tint([0, 1, 2].map((i) => glow[0][i] + (glow[1][i] - glow[0][i]) * door.open) as V);
        if (!calm) { drift -= Math.min(2.2, Math.abs(push) * 1.1); slip += push * 0.55; }
      }
      if (u < 0 && where !== 'pocket' && where !== 'floor') {
        drift += (-95 * sway - 2.1 * drift) * h; sway += drift * h; slip += (-80 * side - 1.5 * slip) * h; side += slip * h; sway = Math.max(-0.7, sway); side = Math.max(-0.6, Math.min(0.6, side));
        if (where === 'door' && sway > 0) { sway = 0; if (drift > 0.5) self.noise('tap', Math.min(0.25, drift * 0.08)); drift *= -0.3; } // elle retombe contre la porte
        pose(where === 'door' ? 0 : 1); if (where === 'door') { stick.rotation.x = sway * 1.15; stick.rotation.z += side * 1.4; }
      }
      led.material.opacity = where === 'speaker' && u < 0 && self.sounding ? (calm ? 0.7 : 0.25 + 0.65 * soft(0.5 + 0.9 * Math.sin(time * 5))) : 0;
      port.call.material.opacity += ((self.carried ? (calm ? 0.45 : 0.2 + 0.5 * soft(0.5 + 0.8 * Math.sin(time * 2.6))) : 0) - port.call.material.opacity) * Math.min(1, dt * 5); // en poche : la prise appelle, à peine
    }
  };
  pose(0);
  return self;
};
export type Drive = ReturnType<typeof buildDrive>;
