// La cabine aux chaussures, une fois vide : une clé pend au milieu, gardée par des faisceaux qu'on ne voit pas. Seule la fumée de la cigarette (room-smoke.ts) les montre.
// Ils ne bougent pas : deux barrent le passage et se contournent, les autres trompent l'œil. Un plan parmi quatre à chaque visite. Frôlés, ils grésillent et nous ralentissent ; coupés : une alarme, on est repoussé dehors, les portes claquent, et l'on peut recommencer.
// La clé ouvre la porte au portrait, au bout des urinoirs : derrière, la chambre froide et le majordome (room-butler.ts).
import { AdditiveBlending, BackSide, BoxGeometry, BufferAttribute, BufferGeometry, CanvasTexture, Color, CylinderGeometry, DoubleSide, ExtrudeGeometry, Group, Matrix4, Mesh, MeshBasicMaterial, PlaneGeometry, Shape, Path, ShaderMaterial, Sprite, SpriteMaterial, type Texture } from 'three';
import type { Door } from './room-build';
import type { Body, Noise, Place, Spot } from './room-tasks';
import { AISLE } from './room-map';

type V = [number, number, number];
interface Kit { group: Group; light: (at: V, normal: V) => V; place: Place; door: Door; doors: Door[]; portrait: Texture }
const soft = (u: number) => { const k = Math.min(1, Math.max(0, u)); return k * k * (3 - 2 * k); };

/** La barre où pend la clé, en mètres. */
const HUB = 2.1;
/** À cette distance de la clé, on la prend. */
const GRAB = 0.3;
/** À moins de `NEAR` d'un faisceau, il prévient : au milieu d'un passage, tout se tait. À moins de `CUT`, on a `MERCY` secondes pour reculer ; le temps que l'alarme parte. Un faisceau plus haut que `TALL` ne touche personne. */
const CUT = 0.045, NEAR = 0.125, MERCY = 0.4, TALL = 1.66;
/** Un faisceau : ses deux bouts, en mètres depuis la porte, d'une cloison (-1) à l'autre (1), et en hauteur. */
type Beam = [V, V];
/** Un barrage : du sol, au milieu, jusqu'à la cloison `side`. */
const low = (deep: number, side: number, top: number): Beam => [[deep, side, top], [deep, -0.02 * side, 0.012]];
/** L'autre barrage : du haut, il descend vers la cloison `side` et passe à hauteur de tête au milieu. */
const high = (deep: number, side: number, foot: number): Beam => { const slope = TALL - foot; return [[deep, -0.3 * side, TALL + slope * 0.28], [deep, side, foot]]; };
const FIRST = 0.18, NEXT = 0.52;
/** Les quatre plans : les deux premiers faisceaux barrent, les autres passent au-dessus, derrière la clé ou le long des cloisons. */
const PLANS: Beam[][] = [
  [low(FIRST, -1, 1.5), high(NEXT, 1, 0.42), [[0.1, 1, 2.1], [1.25, -1, 1.8]], [[1.12, -1, 1.7], [1.06, 1, 0.35]], [[0.3, 0.98, 0.25], [1.2, 0.98, 1.6]]],
  [high(FIRST, 1, 0.5), low(NEXT, -1, 1.35), [[0.08, -1, 1.9], [1.3, 1, 2.12]], [[1.1, 1, 1.5], [1.14, -1, 0.2]], [[0.25, -0.98, 1.75], [1.2, -0.98, 0.3]]],
  [low(FIRST, 1, 1.2), low(NEXT, -1, 1.6), [[0.7, -1, 2.14], [0.35, 1, 1.86]], [[1.05, -1, 0.3], [1.16, 1, 1.9]], [[0.08, -0.98, 0.3], [0.95, -0.98, 1.9]]],
  [high(FIRST, -1, 0.35), high(NEXT, 1, 0.75), [[0.3, -1, 1.84], [1.2, 1, 2.1]], [[1.08, 1, 0.25], [1.12, -1, 1.45]], [[0.2, 0.98, 1.9], [1.1, 0.98, 0.7]]]
];
/** L'alarme : combien de temps on est repoussé, puis combien de temps tout reste rouge. */
const SHOVE = 0.75, RED = 3.4;
/** La serrure : la clé arrive, entre, tourne, puis la porte bâille. */
const COME = 0.9, IN = 1.35, TWIST = 2.05, GAPE = 4.2, AJAR = 0.13;
/** La porte au portrait : milieu, largeur, hauteur, et sa serrure. */
export const PORTRAIT = { x: 1, width: 0.95, height: 2.12, lock: 0.862, level: 1.025 };

/** La clé : un anneau en losange, une longue tige, un panneton entaillé. L'anneau en haut, l'origine au milieu. */
const forge = (l: V) => {
  const p: number[] = [], c: number[] = [], brass = new Color('#c9a45c'), dark = new Color('#7a5a2a'), pale = new Color('#f4dfa4');
  const add = (g: BufferGeometry, m = new Matrix4()) => {
    const flat = (g.index ? g.toNonIndexed() : g).applyMatrix4(m); flat.computeVertexNormals(); const at = flat.attributes.position.array, n = flat.attributes.normal.array;
    for (let i = 0; i < at.length; i += 3) {
      const worn = Math.sin(at[i] * 310 + at[i + 1] * 190) * Math.sin(at[i + 1] * 420 - at[i] * 150), up = n[i + 1] * 0.45 + n[i] * -0.3 + Math.abs(n[i + 2]) * 0.35, tint = brass.clone().lerp(up > 0 ? pale : dark, Math.min(1, Math.abs(up) * 0.85)).lerp(dark, Math.max(0, worn) * 0.35);
      p.push(at[i], at[i + 1], at[i + 2]); c.push(...[tint.r, tint.g, tint.b].map((v, k) => v * Math.min(1.5, 0.5 + l[k] * 0.46)));
    }
  };
  const cut = (points: [number, number][], hole?: [number, number][]) => {
    const s = new Shape(); points.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y))); s.closePath();
    if (hole) { const h = new Path(); hole.forEach(([x, y], i) => (i ? h.lineTo(x, y) : h.moveTo(x, y))); h.closePath(); s.holes.push(h); }
    return new ExtrudeGeometry(s, { depth: 0.007, bevelEnabled: true, bevelSize: 0.0022, bevelThickness: 0.0022, bevelSegments: 1 }).translate(0, 0, -0.0035);
  };
  add(cut([[0, 0.106], [0.052, 0.066], [0.03, 0.04], [-0.03, 0.04], [-0.052, 0.066]], [[0, 0.088], [-0.031, 0.065], [-0.022, 0.054], [0.022, 0.054], [0.031, 0.065]]));
  add(new CylinderGeometry(0.0062, 0.0068, 0.148, 8), new Matrix4().makeTranslation(0, -0.031, 0));
  add(new CylinderGeometry(0.0095, 0.0095, 0.012, 8), new Matrix4().makeTranslation(0, 0.034, 0)); add(new CylinderGeometry(0.0088, 0.0088, 0.006, 8), new Matrix4().makeTranslation(0, 0.02, 0));
  add(cut([[0.003, -0.104], [0.042, -0.104], [0.042, -0.092], [0.026, -0.092], [0.026, -0.085], [0.036, -0.085], [0.036, -0.077], [0.026, -0.077], [0.026, -0.07], [0.042, -0.07], [0.042, -0.06], [0.003, -0.06]]));
  const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(p), 3)); g.setAttribute('color', new BufferAttribute(new Float32Array(c), 3));
  return new Mesh(g, new MeshBasicMaterial({ vertexColors: true, side: DoubleSide }));
};

export const buildLaser = ({ group, light, place, door, doors, portrait }: Kit) => {
  const { front, out, mid, z0, z1 } = place, hub = { x: front - out * 0.92, z: mid };
  const dull = (hex: string, k = 1) => new MeshBasicMaterial({ color: new Color(hex).multiplyScalar(k) });
  const board = Object.assign(document.createElement('canvas'), { width: 32, height: 32 }), pen = board.getContext('2d')!, round = pen.createRadialGradient(16, 16, 0, 16, 16, 16);
  round.addColorStop(0, 'rgba(255,255,255,1)'); round.addColorStop(0.4, 'rgba(255,255,255,.3)'); round.addColorStop(1, 'rgba(255,255,255,0)'); pen.fillStyle = round; pen.fillRect(0, 0, 32, 32);
  const blur = new CanvasTexture(board), halo = (color: string, size: number, opacity: number) => { const s = new Sprite(new SpriteMaterial({ map: blur, color, transparent: true, opacity, blending: AdditiveBlending, depthWrite: false })); s.scale.setScalar(size); return s; };

  // --- Le montage : la barre où pend la clé, puis un petit boîtier noir à chaque bout de faisceau, et une barre pour ceux qui viennent d'en haut ---
  const bar = new Mesh(new BoxGeometry(0.028, 0.028, z1 - z0 - 0.05), dull('#202522')); bar.position.set(hub.x, HUB + 0.015, mid); group.add(bar);
  const plan = Math.floor(Math.random() * PLANS.length), half = (z1 - z0) / 2 - 0.045, real = ([deep, side, y]: V): V => [front - out * deep, y, mid + side * half], beams = PLANS[plan].map(([a, b]) => [real(a), real(b)] as Beam);
  const eyes: (Mesh | Sprite)[] = [];
  PLANS[plan].forEach(([a, b], n) => [a, b].forEach((end, i) => {
    const [x, y, z] = beams[n][i], wall = Math.abs(end[1]) > 0.9;
    if (y < 0.05) return; // il finit au sol
    if (!wall) { const rail = new Mesh(new BoxGeometry(0.022, 0.022, z1 - z0 - 0.05), dull('#39423c')); rail.position.set(x, y + 0.04, mid); group.add(rail); }
    const shell = new Mesh(new BoxGeometry(0.05, 0.05, 0.034), dull('#171b19')), led = new Mesh(new BoxGeometry(0.011, 0.011, 0.011), new MeshBasicMaterial({ color: new Color(2, 0.16, 0.1) })), shine = halo('#ff2a18', 0.075, 0.55), way = wall ? -Math.sign(end[1]) : 0;
    shell.position.set(x, y + (wall ? 0 : 0.012), z - way * 0.012); led.position.set(x, y - (wall ? 0 : 0.016), z + way * 0.008); shine.position.copy(led.position); group.add(shell, led, shine); eyes.push(led, shine);
  }));
  /** Ce qui barre vraiment, vu d'en haut : la part du faisceau plus basse que nous. */
  const bars = beams.map(([a, b]) => {
    const at = (k: number) => [a[0] + (b[0] - a[0]) * k, a[2] + (b[2] - a[2]) * k], k = (TALL - a[1]) / (b[1] - a[1] || 1e-6), [from, to] = a[1] < TALL ? (b[1] < TALL ? [0, 1] : [0, k]) : b[1] < TALL ? [k, 1] : [0, 0];
    return from === to ? undefined : [at(from), at(to)];
  });
  /** À quelle distance passe le faisceau `n`, et de quel côté. */
  const gapTo = (me: { x: number; z: number }, n: number) => {
    const line = bars[n]; if (!line) return { far: 9, dz: 0 };
    const [[x0, y0], [x1, y1]] = line, [dx, dz] = [x1 - x0, y1 - y0], k = Math.max(0, Math.min(1, ((me.x - x0) * dx + (me.z - y0) * dz) / (dx * dx + dz * dz || 1)));
    return { far: Math.hypot(me.x - x0 - dx * k, me.z - y0 - dz * k), dz: y0 + dz * k - me.z };
  };

  // --- Les faisceaux : un ruban tourné vers l'œil, déchiré comme la fumée qui le montre ---
  const ink = new ShaderMaterial({
    transparent: true, depthWrite: false, side: DoubleSide, uniforms: { time: { value: 0 }, seen: { value: 0 } },
    vertexShader: 'attribute vec2 way; varying vec2 at; void main() { at = way; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec2 at; uniform float time, seen;
      float grit(float n) { return fract(sin(n * 91.7) * 4375.5); }
      float noise(float n) { float i = floor(n), f = fract(n); f = f * f * (3.0 - 2.0 * f); return mix(grit(i), grit(i + 1.0), f); }
      void main() {
        float d = abs(at.x), torn = 0.55 * noise(at.y * 7.0 - time * 0.8) + 0.45 * noise(at.y * 19.0 + time * 1.1);
        float smoke = smoothstep(0.62 - seen * 0.55, 0.95 - seen * 0.5, torn), core = exp(-d * d * 60.0), wide = exp(-d * d * 7.0) * 0.32;
        gl_FragColor = vec4(mix(vec3(0.75, 0.02, 0.03), vec3(1.6, 0.34, 0.26), core * smoke), min(1.0, (core + wide) * (0.25 + 0.75 * smoke) * min(1.0, seen * 1.25)));
      }`
  });
  const ribbons = beams.map(() => {
    const own = ink.clone();
    const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(12), 3)); g.setAttribute('way', new BufferAttribute(new Float32Array(8), 2)); g.setIndex([0, 1, 2, 1, 3, 2]);
    const m = new Mesh(g, own), end = halo('#ff3020', 0.1, 0); m.frustumCulled = false; m.renderOrder = 4; group.add(m, end); return { m, end, own };
  });
  const stretch = ({ m, end, own }: (typeof ribbons)[number], a: V, b: V, me: Body, eye: number, seen: number) => {
    m.visible = end.visible = seen > 0.01; if (!m.visible) return; own.uniforms.seen.value = Math.min(1, seen);
    const d = b.map((v, i) => v - a[i]), long = Math.hypot(...d), { position, way } = m.geometry.attributes;
    [a, b].forEach((q, i) => { // perpendiculaire au faisceau et au regard
      const e = [me.x - q[0], eye - q[1], me.z - q[2]], s = [d[1] * e[2] - d[2] * e[1], d[2] * e[0] - d[0] * e[2], d[0] * e[1] - d[1] * e[0]], n = Math.hypot(...s) || 1, w = 0.02 + 0.006 * Math.hypot(...e);
      for (const k of [0, 1]) { const sign = k ? 1 : -1; position.setXYZ(i * 2 + k, q[0] + (s[0] / n) * w * sign, q[1] + (s[1] / n) * w * sign, q[2] + (s[2] / n) * w * sign); way.setXY(i * 2 + k, sign, i * long + a[2]); }
    });
    position.needsUpdate = way.needsUpdate = true; end.position.set(...b); end.material.opacity = Math.min(1, seen * 1.2) * 0.8;
  };

  // --- La clé, au bout de son fil ---
  const l = light([hub.x + out * 0.1, 1.4, mid], [out, 0, 0]), key = forge(l), hang = new Group(), LOW = 1.4;
  const string = new Mesh(new CylinderGeometry(0.0036, 0.0036, HUB - LOW - 0.1, 5).translate(0, -(HUB - LOW - 0.1) / 2, 0), dull('#d9d2b8', 0.85)), glow = halo('#ffdf9a', 0.5, 0.2);
  key.position.y = LOW - HUB; glow.position.y = LOW - HUB; hang.add(string, key, glow); hang.position.set(hub.x, HUB, mid); key.scale.setScalar(1.15); group.add(hang);

  // --- La porte au portrait : elle a maintenant un battant, et du noir derrière ---
  const { x: px, width, height, lock, level } = PORTRAIT, hinge = px - width / 2, face = AISLE.to - 0.02;
  const panel = new PlaneGeometry(width, height, 3, 6).translate(width / 2, height / 2, 0), shade: number[] = [];
  for (let i = 0; i < panel.attributes.position.count; i++) shade.push(...light([hinge + panel.attributes.position.getX(i), panel.attributes.position.getY(i), face], [0, 0, -1]));
  panel.setAttribute('color', new BufferAttribute(new Float32Array(shade), 3));
  const leaf = new Group(), skin = new Mesh(panel, new MeshBasicMaterial({ map: portrait, vertexColors: true, side: BackSide })), edge = new Mesh(new PlaneGeometry(0.055, height).rotateY(Math.PI / 2).translate(width, height / 2, 0.0275), dull('#143d28')); leaf.add(skin, edge); leaf.position.set(hinge, 0, face); group.add(leaf);
  // côté froid : une plaque d'acier et son levier (room-butler.ts dessine ce qu'il y a derrière)
  const steel = new Mesh(new PlaneGeometry(width, height, 4, 8).translate(width / 2, height / 2, 0.055), new MeshBasicMaterial({ color: '#9fb0b3', side: DoubleSide })); leaf.add(steel);
  for (const [w, h, d, x, y, z, c] of [[width - 0.1, 0.03, 0.01, width / 2, 0.12, 0.06, '#7f9093'], [width - 0.1, 0.03, 0.01, width / 2, height - 0.12, 0.06, '#c4d2d4'], [0.05, 0.2, 0.05, lock, level + 0.05, 0.08, '#6c7a7d'], [0.2, 0.035, 0.03, lock - 0.07, level + 0.12, 0.11, '#d5dfe0']] as const) { const m = new Mesh(new BoxGeometry(w, h, d), dull(c)); m.position.set(x, y, z); leaf.add(m); }
  // elle devient une porte comme les autres une fois déverrouillée : fermée le long de x, ouverte vers la chambre froide
  const gateway: Door = { x: hinge, z: face, width: width - 0.01, out: 1, along: 1, mid: AISLE.to, z0: AISLE.to, z1: AISLE.to, open: 0, goal: 0, flat: true }; doors.push(gateway);
  const swing = (open: number) => { gateway.open = open; leaf.rotation.y = (-open * Math.PI) / 2; };

  // --- Où l'on en est ---
  let clock = 0, seen = 0, a = -1, taken = false, u = -1, hum = 0, dark = 0, from: Body = { x: 0, z: 0, turn: 0, tilt: 0 };
  const slams: { d: Door; at: number }[] = [];
  const armed = () => !taken && a < 0;
  const inside = (me: Body) => (me.x - front) * out < 0 && me.z > z0 && me.z < z1;
  const flare = beams.map(() => 0);
  let last: { x: number; z: number } | undefined, close = 9, side = 0, warned = 0, over = 0, held = false;
  /** Coupé : trop près, ou passé au travers depuis l'image d'avant. */
  const hit = (me: { x: number; z: number }, was = me, reach = CUT) => { for (let i = 0; i <= 6; i++) { const at = { x: was.x + ((me.x - was.x) * i) / 6, z: was.z + ((me.z - was.z) * i) / 6 }; if (bars.some((_, n) => gapTo(at, n).far < reach)) return true; } return false; };

  const self = {
    noise: (() => {}) as (what: Noise, loud?: number, side?: number) => void,
    /** La porte au portrait vient de céder. */
    opened: () => {}, gateway,
    /** On a essayé la porte sans la clé. */
    tried: () => {},
    /** On ne marche plus : repoussé, ou la main sur la serrure. */
    get busy() { return (a >= 0 && a < SHOVE) || (u >= 0 && u < GAPE); },
    /** Dans la cabine, tant qu'elle est gardée, la porte ne se referme pas sur nous. */
    holds: (d: Door, me: Body) => d === door && !taken && inside(me),
    /** La clé n'est pas encore prise : les faisceaux gardent la cabine. */
    get armed() { return !taken; },
    /** L'alarme vient de sonner, et on est repoussé dehors. */
    get rung() { return a >= 0 && a < SHOVE; },
    get carried() { return taken && u < 0; },
    /** De combien l'image est rouge, et ce qui reste de lumière. */
    red: 0, get light() { return 1 - dark; },
    get state() { return { clock, seen, a, taken, u, plan, close, ajar: leaf.rotation.y }; },
    /** Arrêté net contre un faisceau. */
    get held() { return held; },
    /** Plus un faisceau est près, plus on avance à petits pas. */
    get pace() { return armed() && door.open > 0 ? Math.min(1, Math.max(0.2, close / 0.3)) : 1; },
    /** Pour les essais. */
    hit, bars, hub,
    /** La porte qu'on referme d'un coup : vrai tant qu'elle n'a pas claqué. */
    hurried: (d: Door) => slams.some((s) => s.d === d && a >= s.at),
    banged: (d: Door) => { const i = slams.findIndex((s) => s.d === d); if (i >= 0) { slams.splice(i, 1); self.noise('slam', d === door ? 1 : 0.7); } },
    spots: (me: Body): Spot[] => {
      if (self.busy) return [];
      if (self.carried && me.x < AISLE.right && me.z > AISLE.to - 1.4) return [{ word: 'unlock', x: px + 0.15, z: AISLE.to, act: () => { u = 0; from = { ...me }; } }];
      if (!taken && me.x < AISLE.right && me.z > AISLE.to - 1.4) return [{ word: 'open', x: px + 0.15, z: AISLE.to, act: () => { self.noise('rattle'); self.tried(); } }];
      return [];
    },
    live: (dt: number, me: Body, eye: number, haze: number, calm: boolean) => {
      clock += dt; const near = Math.hypot(me.x - hub.x, me.z - hub.z), open = door.open > 0;
      seen += ((taken ? 0 : Math.max(haze, a >= 0 && a < RED ? 0.9 : 0)) - seen) * (1 - Math.exp(-dt * (taken ? 7 : haze > seen ? 5 : 0.9)));
      // --- Les faisceaux ---
      for (const e of eyes) e.visible = !taken;
      const shown = near < 6 && open ? seen : 0;
      const was = close; close = 9; if (armed() && open && Math.abs(me.x - front) < 1.3) bars.forEach((_, n) => { const { far, dz } = gapTo(me, n); if (far < close) { close = far; side = Math.max(-0.8, Math.min(0.8, Math.cos(me.turn) * (bars[n]![0][0] - me.x) - Math.sin(me.turn) * dz)); } flare[n] = far < NEAR ? 1 : flare[n] * Math.exp(-dt * 5); });
      beams.forEach(([from, to], n) => { ribbons[n].own.uniforms.time.value = calm ? 3 : clock; stretch(ribbons[n], from, to, me, eye, taken ? 0 : Math.max(shown, open ? flare[n] * (calm ? 0.8 : 0.75 + 0.25 * Math.sin(clock * 19)) : 0)); if (to[1] > 0.05) ribbons[n].end.visible = false; });
      // on les entend : plus fort de près, du côté où ils sont
      if (!taken && near < 1.6 && open) { hum -= dt; if (hum <= 0) { hum = close < 0.35 ? 0.75 : 1.5; self.noise('hum', 0.35 + 1.5 * Math.exp(-close * 4.5), side); } } else hum = 0;
      warned -= dt; if (armed() && close < NEAR && warned <= 0) { warned = 0.34; self.noise('zap', 1, side); }
      // --- Touché ---
      const cross = armed() && open && !!last && Math.hypot(last.x - me.x, last.z - me.z) < 0.5 && hit(me, last, 0.008);
      over = armed() && open && (cross || (close < CUT && close < was + 0.001)) ? over + dt : 0; held = cross && over <= MERCY; // reculer suffit
      if (held) { me.x = last!.x; me.z = last!.z; } // il nous retient le temps du sursis, quelle que soit la cadence de l'écran
      if (over > MERCY) {
        over = 0;
        a = 0; from = { ...me }; self.noise('alarm'); if (door.open < 1) { door.goal = 1; door.turn!(1); }
        slams.length = 0; doors.filter((d) => d.turn && d.open && !d.slam && !d.taken).sort((p, q) => Math.abs(p.mid - mid) - Math.abs(q.mid - mid)).forEach((d, i) => slams.push({ d, at: SHOVE + 0.05 + i * 0.16 }));
      }
      // --- Arrivé à portée de main, on prend la clé sans rien toucher ---
      if (armed() && open && inside(me) && near < GRAB) { taken = true; self.noise('clink', 1.4); self.noise('lock', 0.4); }
      last = { x: me.x, z: me.z };
      if (a >= 0) {
        a += dt; const k = calm ? (a > SHOVE * 0.5 ? 1 : 0) : 1 - (1 - Math.min(1, a / SHOVE)) ** 3, away = front + out * 1.05;
        if (a < SHOVE + dt) { me.x = from.x + (away - from.x) * k; me.z = from.z + (mid - from.z) * Math.min(1, k * 1.6); }
        dark = calm ? Math.max(0, 1 - Math.abs(a - SHOVE * 0.5) / (SHOVE * 0.45)) : 0;
        for (const s of slams) if (a >= s.at) s.d.goal = 0;
        self.red = Math.min(1, a / 0.12) * (1 - soft((a - RED + 0.9) / 0.9)) * (calm ? 0.65 : 0.8 + 0.17 * Math.cos(a * Math.PI * 2 * 0.9)); // moins d'un battement par seconde
        if (a > RED) { a = -1; self.red = dark = 0; slams.length = 0; }
      }
      // --- La clé : elle tourne au bout du fil ; prise, elle vient dans la main ---
      if (!taken) { hang.rotation.y = calm ? 0.7 : Math.sin(clock * 0.5) * 1.5 + 0.4; hang.rotation.x = calm ? 0 : Math.sin(clock * 1.1) * 0.02; }
      else if (hang.visible && u < 0) { const k = grab = Math.min(1, grab + dt / (calm ? 0.05 : 0.6)); hang.position.set(hub.x + (me.x - hub.x) * soft(k) * 0.8, HUB + (eye - 0.55 - LOW) * soft(k) , hub.z + (me.z - hub.z) * soft(k) * 0.8); string.visible = false; glow.material.opacity = 0.2 * (1 - k); if (k >= 1) hang.visible = false; }
      // --- La serrure ---
      if (u >= 0 && u < GAPE) {
        const was = u; u = Math.min(GAPE, u + dt * (calm ? 1.6 : 1)); const at = (s: number) => was < s && u >= s;
        const go = soft(u / 0.9); me.x = from.x + (px + 0.1 - from.x) * go; me.z = from.z + (AISLE.to - 0.82 - from.z) * go; me.turn = from.turn + Math.atan2(Math.sin(-from.turn), Math.cos(-from.turn)) * go; me.tilt = from.tilt + (-0.32 * (1 - soft((u - TWIST - 0.5) / 1)) - from.tilt) * go;
        if (key.parent !== leaf) { leaf.add(key); key.rotation.set(-Math.PI / 2, 0, 0, 'ZXY'); }
        const c = calm ? (u > COME ? 1 : 0) : soft(u / COME), i = calm ? (u > IN ? 1 : 0) : soft((u - COME) / (IN - COME)), tw = calm ? (u > TWIST ? 1 : 0) : soft((u - IN - 0.1) / (TWIST - IN - 0.1));
        key.visible = u > 0.05; key.position.set(lock + 0.05 * (1 - c), level - 0.32 * (1 - c), -0.13 - 0.2 * (1 - c) + 0.075 * i); key.rotation.z = -tw * Math.PI / 2;
        if (at(IN)) self.noise('tap', 0.7); if (at(TWIST - 0.08)) self.noise('lock', 1.2, 0.2); if (at(TWIST + 0.45)) self.noise('creak');
        const g = calm ? (u > TWIST + 0.6 ? 1 : 0) : soft((u - TWIST - 0.5) / (GAPE - TWIST - 0.6)); swing(AJAR * g); gateway.goal = gateway.open; if (at(TWIST)) { gateway.turn = swing; self.opened(); }
      }
    }
  };
  let grab = 0;
  return self;
};
export type Laser = ReturnType<typeof buildLaser>;
