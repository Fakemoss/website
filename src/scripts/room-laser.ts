// La cabine aux chaussures, une fois vide : une clé pend au milieu, gardée par des faisceaux qu'on ne voit pas. Seule la fumée de la cigarette (room-smoke.ts) les montre.
// Deux rayons tournent autour de la clé, un troisième monte et descend derrière la porte. Touchés : une alarme, on est repoussé dehors, les portes claquent, et l'on peut recommencer.
// La clé ouvre la porte au portrait, au bout des urinoirs. Elle ne fait que s'entrebâiller : la suite reste à inventer.
import { AdditiveBlending, BoxGeometry, BufferAttribute, BufferGeometry, CanvasTexture, Color, CylinderGeometry, DoubleSide, ExtrudeGeometry, Group, Matrix4, Mesh, MeshBasicMaterial, PlaneGeometry, Shape, Path, ShaderMaterial, Sprite, SpriteMaterial, type Texture } from 'three';
import type { Door } from './room-build';
import type { Body, Noise, Place, Spot } from './room-tasks';
import { AISLE } from './room-map';

type V = [number, number, number];
interface Kit { group: Group; light: (at: V, normal: V) => V; place: Place; door: Door; doors: Door[]; portrait: Texture }
const soft = (u: number) => { const k = Math.min(1, Math.max(0, u)); return k * k * (3 - 2 * k); };

/** Un tour des deux rayons, et un aller-retour de celui de la porte, en secondes : le même temps, pour qu'on puisse apprendre le passage. */
const TURN = 5;
/** Le moyeu, au-dessus de la clé, et jusqu'où les rayons s'écartent au sol, en mètres. */
const HUB = 2.1, WIDE = 0.75;
/** Où est le corps : plus mince qu'en vrai, on pardonne un peu. */
const SLIM = 0.17, TALL = 1.72;
/** L'alarme : combien de temps on est repoussé, puis combien de temps tout reste rouge. */
const SHOVE = 0.75, RED = 3.4;
/** La serrure : la clé arrive, entre, tourne, puis la porte bâille. */
const COME = 0.9, IN = 1.35, TWIST = 2.05, GAPE = 4.2, AJAR = 0.2;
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
  const { front, back, out, mid, z0, z1 } = place, hub = { x: front - out * 0.78, z: mid }, gate = front - out * 0.12;
  const dull = (hex: string, k = 1) => new MeshBasicMaterial({ color: new Color(hex).multiplyScalar(k) });
  const board = Object.assign(document.createElement('canvas'), { width: 32, height: 32 }), pen = board.getContext('2d')!, round = pen.createRadialGradient(16, 16, 0, 16, 16, 16);
  round.addColorStop(0, 'rgba(255,255,255,1)'); round.addColorStop(0.4, 'rgba(255,255,255,.3)'); round.addColorStop(1, 'rgba(255,255,255,0)'); pen.fillStyle = round; pen.fillRect(0, 0, 32, 32);
  const blur = new CanvasTexture(board), halo = (color: string, size: number, opacity: number) => { const s = new Sprite(new SpriteMaterial({ map: blur, color, transparent: true, opacity, blending: AdditiveBlending, depthWrite: false })); s.scale.setScalar(size); return s; };

  // --- Le montage : une barre d'une cloison à l'autre, un moyeu qui tourne, deux chariots sur leurs rails ---
  const bar = new Mesh(new BoxGeometry(0.028, 0.028, z1 - z0 - 0.05), dull('#202522')), head = new Group(); bar.position.set(hub.x, HUB + 0.07, mid);
  head.add(new Mesh(new CylinderGeometry(0.045, 0.055, 0.075, 10), dull('#151917'))); head.position.set(hub.x, HUB + 0.02, mid); group.add(bar, head);
  const dot = (into: Group, x: number, y: number, z: number) => { const led = new Mesh(new BoxGeometry(0.011, 0.011, 0.011), new MeshBasicMaterial({ color: new Color(2, 0.16, 0.1) })), shine = halo('#ff2a18', 0.075, 0.55); led.position.set(x, y, z); shine.position.copy(led.position); into.add(led, shine); return [led, shine]; };
  const eyes = [...dot(head, 0.055, -0.02, 0), ...dot(head, -0.055, -0.02, 0)];
  const carts = [z0 + 0.045, z1 - 0.045].map((z, i) => {
    const rail = new Mesh(new BoxGeometry(0.012, 2.05, 0.008), dull('#39423c')), cart = new Group(); rail.position.set(gate, 1.12, z + (i ? 0.012 : -0.012));
    cart.add(new Mesh(new BoxGeometry(0.05, 0.07, 0.034), dull('#171b19'))); cart.position.set(gate, 1, z); eyes.push(...dot(cart, 0, 0, i ? -0.02 : 0.02)); group.add(rail, cart); return cart;
  });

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
  const ribbons = [0, 1, 2].map(() => {
    const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(12), 3)); g.setAttribute('way', new BufferAttribute(new Float32Array(8), 2)); g.setIndex([0, 1, 2, 1, 3, 2]);
    const m = new Mesh(g, ink), end = halo('#ff3020', 0.1, 0); m.frustumCulled = false; m.renderOrder = 4; group.add(m, end); return { m, end };
  });
  const stretch = ({ m, end }: (typeof ribbons)[number], a: V, b: V, me: Body, eye: number, seen: number) => {
    m.visible = end.visible = seen > 0.01; if (!m.visible) return;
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
  const leaf = new Group(), skin = new Mesh(panel, new MeshBasicMaterial({ map: portrait, vertexColors: true, side: DoubleSide })), edge = new Mesh(new PlaneGeometry(0.03, height).rotateY(Math.PI / 2).translate(width, height / 2, 0.015), dull('#143d28')); leaf.add(skin, edge); leaf.position.set(hinge, 0, face); group.add(leaf);
  // derrière : du noir, et une lueur rouge sur le montant, du côté qui s'ouvre
  const wall = (w: number, h: number, x: number, y: number, z: number, turn: number, tilt = 0) => { const m = new Mesh(new PlaneGeometry(w, h), dull('#020403')); m.position.set(x, y, z); m.rotation.set(tilt, turn, 0); group.add(m); m.material.side = DoubleSide; return m; };
  const back0 = AISLE.to + 0.75, middle = (AISLE.to + back0) / 2; wall(1.6, 2.3, px, 1.1, back0, 0); wall(0.8, 2.3, px - 0.6, 1.1, middle, Math.PI / 2); wall(1.6, 0.8, px, height + 0.001, middle, 0, Math.PI / 2); wall(1.6, 0.8, px, 0.006, middle, 0, Math.PI / 2);
  const thread = new PlaneGeometry(back0 - AISLE.to + 0.02, height, 20, 1).rotateY(-Math.PI / 2).translate(px + width / 2 - 0.001, height / 2, middle), warm: number[] = [];
  for (let i = 0; i < thread.attributes.position.count; i++) { const k = 0.04 + 0.96 * Math.min(1, Math.max(0, thread.attributes.position.getZ(i) - AISLE.to) / 0.26) ** 1.4; warm.push(1.25 * k, 0.07 * k, 0.08 * k); }
  thread.setAttribute('color', new BufferAttribute(new Float32Array(warm), 3));
  const slit = new Mesh(thread, new MeshBasicMaterial({ vertexColors: true, side: DoubleSide })); slit.material.color.setScalar(0);
  const spill = new Mesh(new PlaneGeometry(0.5, 0.7, 5, 5).rotateX(-Math.PI / 2), new MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false, side: DoubleSide })), pool: number[] = [];
  { const at = spill.geometry.attributes.position; for (let i = 0; i < at.count; i++) { const k = Math.max(0, 1 - Math.hypot(at.getX(i) / 0.24, (0.35 - at.getZ(i)) / 0.68)) ** 1.3; pool.push(0.8 * k, 0.07 * k, 0.09 * k); } spill.geometry.setAttribute('color', new BufferAttribute(new Float32Array(pool), 3)); }
  spill.position.set(px + width / 2 - 0.04, 0.012, face - 0.36); group.add(slit, spill);

  // --- Où l'on en est ---
  let clock = 0, seen = 0, a = -1, taken = false, u = -1, hum = 0, dark = 0, from: Body = { x: 0, z: 0, turn: 0, tilt: 0 };
  const slams: { d: Door; at: number }[] = [];
  const armed = () => !taken && a < 0;
  /** Où finit un rayon parti du moyeu : le sol, une cloison, le mur ou la façade. */
  const ray = (turn: number): { way: [number, number]; far: number; end: V } => {
    const way: [number, number] = [Math.cos(turn), Math.sin(turn)], [x0, x1] = [Math.min(front, back), Math.max(front, back)];
    const far = Math.min(WIDE, ...([[way[0], x0 + 0.03 - hub.x, x1 - 0.03 - hub.x], [way[1], z0 + 0.03 - hub.z, z1 - 0.03 - hub.z]].map(([w, lo, hi]) => (Math.abs(w) < 1e-4 ? 9 : (w > 0 ? hi : lo) / w))));
    return { way, far, end: [hub.x + way[0] * far, Math.max(0.012, HUB * (1 - far / WIDE)), hub.z + way[1] * far] };
  };
  const angle = () => (clock / TURN) * Math.PI * 2 + (out < 0 ? Math.PI : 0), rise = () => 1.1 + Math.sin((clock / TURN) * Math.PI * 2);
  const inside = (me: Body) => (me.x - front) * out < 0 && me.z > z0 && me.z < z1;
  const hit = (me: Body) => {
    if (me.z < z0 || me.z > z1) return '';
    const y = rise(); if (Math.abs(me.x - gate) < 0.15 && y > 0.14 && y < TALL) return 'gate';
    if (!inside(me)) return '';
    for (const add of [0, Math.PI]) { const { way, far } = ray(angle() + add), [dx, dz] = [me.x - hub.x, me.z - hub.z], along = dx * way[0] + dz * way[1]; if (along > 0 && along < far && Math.abs(dx * way[1] - dz * way[0]) < SLIM && HUB * (1 - along / WIDE) < TALL) return 'ray'; }
    return '';
  };

  const self = {
    noise: (() => {}) as (what: Noise, loud?: number, side?: number) => void,
    /** On ne marche plus : repoussé, ou la main sur la serrure. */
    get busy() { return (a >= 0 && a < SHOVE) || (u >= 0 && u < GAPE); },
    /** Dans la cabine, tant qu'elle est gardée, la porte ne se referme pas sur nous. */
    holds: (d: Door, me: Body) => d === door && !taken && inside(me),
    get carried() { return taken && u < 0; },
    /** De combien l'image est rouge, et ce qui reste de lumière. */
    red: 0, get light() { return 1 - dark; },
    get state() { return { clock, seen, a, taken, u, angle: angle() % (Math.PI * 2), rise: rise(), ajar: leaf.rotation.y }; },
    /** Pour les essais. */
    hit, set clock(v: number) { clock = v; },
    /** La porte qu'on referme d'un coup : vrai tant qu'elle n'a pas claqué. */
    hurried: (d: Door) => slams.some((s) => s.d === d && a >= s.at),
    banged: (d: Door) => { const i = slams.findIndex((s) => s.d === d); if (i >= 0) { slams.splice(i, 1); self.noise('slam', d === door ? 1 : 0.7); } },
    spots: (me: Body): Spot[] => {
      if (self.busy) return [];
      if (armed() && inside(me) && Math.abs(me.x - gate) > 0.12) return [{ word: 'take', x: hub.x, z: hub.z, act: () => { taken = true; self.noise('clink', 1.4); self.noise('lock', 0.4); } }];
      if (self.carried && me.x < AISLE.right && me.z > AISLE.to - 1.4) return [{ word: 'unlock', x: px + 0.15, z: AISLE.to, act: () => { u = 0; from = { ...me }; } }];
      return [];
    },
    live: (dt: number, me: Body, eye: number, haze: number, calm: boolean) => {
      clock += dt; const near = Math.hypot(me.x - hub.x, me.z - hub.z), open = door.open > 0;
      seen += ((taken ? 0 : Math.max(haze, a >= 0 && a < RED ? 0.9 : 0)) - seen) * (1 - Math.exp(-dt * (taken ? 7 : haze > seen ? 5 : 0.9)));
      // --- Les faisceaux ---
      const turn = angle(), y = rise(); if (!taken) head.rotation.y = -turn; for (const c of carts) if (!taken) c.position.y = y;
      for (const e of eyes) e.visible = !taken;
      ink.uniforms.time.value = calm ? 3 : clock; ink.uniforms.seen.value = seen;
      const shown = near < 6 && open ? seen : 0;
      [0, Math.PI].forEach((add, i) => { const { way, end } = ray(turn + add); stretch(ribbons[i], [hub.x + way[0] * 0.055, HUB, hub.z + way[1] * 0.055], end, me, eye, shown); });
      stretch(ribbons[2], [gate, y, z0 + 0.06], [gate, y, z1 - 0.06], me, eye, shown); ribbons[2].end.visible = false;
      if (!taken && near < 1.6 && open) { hum -= dt; if (hum <= 0) { hum = 1.9; self.noise('hum', Math.min(1, 1.5 - near * 0.7)); } } else hum = 0;
      // --- Touché ---
      if (armed() && open && hit(me)) {
        a = 0; from = { ...me }; self.noise('alarm'); if (door.open < 1) { door.goal = 1; door.turn!(1); }
        slams.length = 0; doors.filter((d) => d.turn && d.open && !d.slam && !d.taken).sort((p, q) => Math.abs(p.mid - mid) - Math.abs(q.mid - mid)).forEach((d, i) => slams.push({ d, at: SHOVE + 0.05 + i * 0.16 }));
      }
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
        const g = calm ? (u > TWIST + 0.6 ? 1 : 0) : soft((u - TWIST - 0.5) / (GAPE - TWIST - 0.6)); leaf.rotation.y = -AJAR * g; slit.material.color.setScalar(Math.min(1, g * 1.4)); spill.material.opacity = g * 0.8;
      } else if (u >= GAPE) { const breath = calm ? 0.8 : 0.8 + 0.16 * Math.sin(clock * 1.1); slit.material.color.setScalar(breath); spill.material.opacity = breath * 0.8; }
    }
  };
  let grab = 0;
  return self;
};
export type Laser = ReturnType<typeof buildLaser>;
