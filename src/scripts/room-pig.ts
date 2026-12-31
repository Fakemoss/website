// Le cochon de la dernière cabine : une fois la chasse tirée et la porte déverrouillée, sa tête sort de la cuvette et n'en bouge plus. Il souffle, cligne des yeux, suit du regard. Avant lui, « Use me » au feutre sur le mur.
import { BufferAttribute, type BufferGeometry, CanvasTexture, Color, DoubleSide, Group, LinearFilter, Mesh, MeshBasicMaterial, PlaneGeometry, RingGeometry, SRGBColorSpace, SphereGeometry, SplineCurve, Vector2 } from 'three';
import { blend, bone, egg, skin, type V } from './room-statue';

interface Kit { group: Group; light: (at: V, normal: V) => V; back: number; out: number; mid: number; x: number }
const { hypot, abs, max, sin, cos, exp } = Math;
const soft = (u: number) => { const k = Math.min(1, max(0, u)); return k * k * (3 - 2 * k); };
const carve = (a: number, b: number, k: number) => -blend(-a, b, k);

/** Une oreille, en lame : de `a` vers `b`, large de `w` puis de `v`, mince. */
const flap = (p: V, a: V, b: V, side: V, w: number, v: number, thick: number) => {
  const d: V = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], q: V = [p[0] - a[0], p[1] - a[1], p[2] - a[2]], t = max(0, Math.min(1, (q[0] * d[0] + q[1] * d[1] + q[2] * d[2]) / (d[0] ** 2 + d[1] ** 2 + d[2] ** 2)));
  const r: V = [q[0] - d[0] * t, q[1] - d[1] * t, q[2] - d[2] * t], across = r[0] * side[0] + r[1] * side[1] + r[2] * side[2], k = thick / (w + (v - w) * t);
  return hypot(across * k, r[0] - across * side[0], r[1] - across * side[1], r[2] - across * side[2]) - thick;
};
const SIZE = 0.76, PITCH = 0.3, neck: V = [0, -0.02 - 0.2 * cos(PITCH), -0.03 - 0.2 * sin(PITCH)]; // la tête est levée, le cou descend droit dans l'eau
/** La tête : `s` sur le côté, `u` vers le haut, `d` vers le groin. */
const head = (x: number, u: number, d: number) => {
  const s = abs(x), p: V = [s, u, d];
  let k = egg(x, u, d, 0.088, 0.084, 0.096);
  k = blend(k, egg(s - 0.052, u + 0.04, d - 0.018, 0.046, 0.052, 0.062), 0.04); // les bajoues
  k = blend(k, bone(p, [0, -0.02, -0.03], neck, 0.082, 0.09), 0.05);
  k = blend(k, bone(p, [0, -0.012, 0.05], [0, -0.02, 0.152], 0.052, 0.036), 0.03); // le groin
  k = blend(k, egg(x, u + 0.016, d - 0.163, 0.045, 0.038, 0.014), 0.007);
  k = blend(k, bone(p, [0.016, 0.044, 0.082], [0.076, 0.072, 0.042], 0.012, 0.016), 0.016); // l'arcade froncée
  for (const [at, deep] of [[0.092, 0.046], [0.112, 0.038], [0.131, 0.032]]) k = blend(k, bone(p, [0, deep - 0.006, at], [0.032, deep - 0.022, at + 0.004], 0.0055, 0.004), 0.007); // les plis du groin
  k = carve(k, egg(s - 0.05, u - 0.036, d - 0.088, 0.021, 0.016, 0.02), 0.008); // l'orbite
  k = blend(k, bone(p, [0.034, 0.012, 0.088], [0.07, 0.016, 0.066], 0.006, 0.007), 0.01); // la poche sous l'œil
  k = carve(k, egg(s - 0.0165, u + 0.014, d - 0.18, 0.01, 0.0145, 0.018), 0.004); // les narines
  k = blend(k, bone(p, [0, -0.078, 0.02], [0, -0.084, 0.118], 0.042, 0.025), 0.02); // la mâchoire
  k = carve(k, egg(x, u + 0.063 + s * 0.12, d - 0.128, 0.036, 0.0085, 0.05), 0.005); // la gueule entrouverte
  k = blend(k, flap(p, [0.056, 0.07, -0.02], [0.108, 0.1, 0.004], [-0.45, 0.1, 0.88], 0.034, 0.042, 0.0085), 0.016);
  return blend(k, flap(p, [0.108, 0.1, 0.004], [0.142, 0.018, 0.058], [0.84, 0.5, 0.22], 0.046, 0.009, 0.0085), 0.016); // l'oreille retombe
};

const SKIN = new Color('#c3b4bd'), PALE = new Color('#dccfd4'), FOLD = new Color('#4a3b47'), DARK = new Color('#2a1416'), FLESH = new Color('#c25c62'), NOSE = new Color('#b09ca8');

/** « Use me », au feutre noir : chaque lettre en traits, largeur puis points (y vers le haut). */
type P = [number, number];
const HAND: [number, P[][]][] = [
  [1.05, [[[0.05, 1.75], [0.02, 0.6], [0.35, 0], [0.8, 0.25], [0.92, 1.1], [0.95, 1.8]]]],
  [0.72, [[[0.62, 0.95], [0.3, 1.08], [0.12, 0.82], [0.45, 0.5], [0.5, 0.15], [0.08, 0.02]]]],
  [0.85, [[[0.08, 0.5], [0.65, 0.62], [0.55, 1.02], [0.18, 0.9], [0.08, 0.35], [0.4, -0.02], [0.78, 0.16]]]],
  [0.5, []],
  [1.3, [[[0.08, 1.02], [0.1, 0.5], [0.06, 0]], [[0.1, 0.6], [0.35, 1.06], [0.52, 0.7], [0.52, 0.02]], [[0.53, 0.6], [0.8, 1.05], [1.02, 0.7], [1.06, 0]]]],
  [0.85, [[[0.06, 0.48], [0.64, 0.6], [0.52, 1.03], [0.16, 0.88], [0.08, 0.32], [0.42, -0.04], [0.8, 0.2]]]]
];
const write = () => {
  const board = Object.assign(document.createElement('canvas'), { width: 260, height: 120 }), pen = board.getContext('2d')!, size = 46;
  let x = 10; pen.fillStyle = '#0a0d0b';
  HAND.forEach(([wide, lines], i) => {
    for (const line of lines) new SplineCurve(line.map(([a, b]) => new Vector2(a, b))).getPoints(60).forEach((q, n) => {
      const y = 98 + sin(i * 2.3) * 3 - q.y * size - (x + q.x * size) * 0.045; // la ligne monte un peu
      pen.globalAlpha = 0.75 + 0.25 * sin(n * 0.4 + i); pen.beginPath(); pen.ellipse(x + (q.x + q.y * 0.08) * size, y, 4.4, 3.4, -0.6, 0, 7); pen.fill();
    });
    x += (wide + 0.06) * size;
  });
  return Object.assign(new CanvasTexture(board), { colorSpace: SRGBColorSpace, minFilter: LinearFilter, generateMipmaps: false });
};

/** « ブヒーッ », le cri du cochon dans les mangas : chaque signe en aplats anguleux, rouges, cernés de noir. */
const CRY: P[][][] = [
  [[[0, 0.98], [0.88, 0.9], [0.76, 0.52], [0.5, 0.2], [0.14, -0.02], [0.4, 0.36], [0.56, 0.7], [0.03, 0.76]], [[0.86, 1.2], [0.96, 1.23], [1.05, 0.97], [0.98, 0.95]], [[1.04, 1.25], [1.14, 1.27], [1.22, 1.02], [1.15, 1]]],
  [[[0.06, 1.04], [0.27, 1.08], [0.26, 0.7], [0.82, 0.92], [0.92, 0.72], [0.26, 0.46], [0.27, 0.24], [0.42, 0.18], [1, 0.26], [0.92, 0.02], [0.32, -0.04], [0.1, 0.1]]],
  [[[0, 0.42], [0.14, 0.7], [0.24, 0.6], [1.2, 0.72], [1.06, 0.36], [0.2, 0.36]]],
  [[[0.02, 0.72], [0.18, 0.78], [0.3, 0.42], [0.2, 0.4]], [[0.38, 0.8], [0.54, 0.86], [0.62, 0.48], [0.52, 0.46]], [[0.86, 0.94], [1.08, 0.9], [0.84, 0.36], [0.3, -0.06], [0.64, 0.42]]]
];
const shout = (shapes: P[][]) => {
  const board = Object.assign(document.createElement('canvas'), { width: 160, height: 160 }), pen = board.getContext('2d')!;
  const path = (shape: P[], by = 0) => { pen.beginPath(); shape.forEach(([a, b]) => pen.lineTo(18 + a * 98 + b * 9 + by, 142 - b * 98 + by)); pen.closePath(); };
  pen.lineJoin = 'miter'; pen.miterLimit = 3; pen.strokeStyle = '#0b0506'; pen.lineWidth = 15;
  for (const shape of shapes) { path(shape); pen.stroke(); }
  for (const shape of shapes) { path(shape); pen.fillStyle = '#a81524'; pen.fill(); pen.save(); pen.clip(); path(shape, -5); pen.fillStyle = '#e8323c'; pen.fill(); pen.restore(); }
  return Object.assign(new CanvasTexture(board), { colorSpace: SRGBColorSpace, minFilter: LinearFilter, generateMipmaps: false });
};

export const buildPig = ({ group, light, back, out, mid, x }: Kit) => {
  // --- Le mot, au-dessus de la cuvette ---
  const words = Object.assign(new Mesh(new PlaneGeometry(0.72, 0.332), new MeshBasicMaterial({ map: write(), transparent: true, depthWrite: false, side: DoubleSide })), { name: 'tag' }), uv = words.geometry.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setX(i, 1 - uv.getX(i)); // le plan est en miroir, pas l'écriture
  words.position.set(back + out * 0.032, 1.56, mid - 0.01); words.rotation.y = (out * Math.PI) / 2; words.renderOrder = 1; group.add(words);

  // --- La tête. Son repère : x sur le côté, y vers le haut, z vers la porte ---
  const pig = new Group(), nod = new Group(), material = new MeshBasicMaterial({ vertexColors: true, side: DoubleSide }), at: V = [x + out * 0.035, 0.535, mid];
  const world = (n: V): V => [out * n[2], n[1], n[0]], [a, b] = [cos(PITCH), sin(PITCH)];
  /** Couleur et ombre, point par point ; la lumière de la pièce, arrondie, est calculée une fois par direction. */
  const known = new Map<string, V>();
  const lay = (g: BufferGeometry, tint: (p: V, n: V) => Color, shine = 1) => {
    const p = g.attributes.position, n = g.attributes.normal, c = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      const q: V = [p.getX(i), p.getY(i), p.getZ(i)], r: V = [n.getX(i), n.getY(i), n.getZ(i)], long = hypot(...r) || 1, m = r.map((v) => v / long) as V;
      const turned = world([m[0], m[1] * a + m[2] * b, m[2] * a - m[1] * b]), key = turned.map((v) => v.toFixed(1)).join(), l = known.get(key) ?? known.set(key, light([x + out * 0.1, 0.75, mid], turned)).get(key)!;
      const form = (0.72 + 0.34 * turned[1] + 0.2 * turned[0] * out) * shine, t = tint(q, m);
      c.set([t.r * (0.16 + l[0] * 1.15) * form, t.g * (0.16 + l[1] * 1.0) * form, t.b * (0.16 + l[2] * 1.0) * form], i * 3);
    }
    g.setAttribute('color', new BufferAttribute(c, 3));
    return new Mesh(g, material);
  };
  const paint = new Color(), near = (v: number, to: number, w: number) => exp(-(((v - to) / w) ** 2));
  const flesh = lay(skin(head, [-0.18, -0.23, -0.14], [0.18, 0.13, 0.19], 0.0078), ([r, u, d]) => {
    const s = abs(r);
    paint.copy(SKIN).lerp(PALE, soft((d - 0.02) / 0.09) * 0.7);
    if (s > 0.1 && u > 0.02) paint.lerp(NOSE, 0.45); // les oreilles, un peu plus sombres
    if (d > 0.157 && u > -0.056) paint.copy(NOSE);
    let fold = 0.75 * near(hypot((s - 0.05) / 1.25, u - 0.034), 0.019, 0.006) * (d > 0.04 ? 1 : 0); // le tour de l'œil
    if (u > 0 && s < 0.04) for (const line of [0.082, 0.102, 0.122, 0.141]) fold = max(fold, 0.8 * near(d + s * 0.2, line, 0.0045));
    if (d > 0.03 && d < 0.1 && u > 0.05 && s < 0.02) fold = max(fold, 0.8 * near(s, 0.009, 0.004)); // la ride du lion
    if (u < 0.01 && s > 0.04) fold = max(fold, 0.55 * near(u + d * 0.8, 0.035, 0.006), 0.5 * near(u + d * 0.8, -0.005, 0.006)); // les plis des joues
    paint.lerp(FOLD, fold);
    if (d > 0.155 && hypot((s - 0.0165) / 0.72, u + 0.014) < 0.0155) paint.copy(DARK);
    if (d > 0.08 && abs(u + 0.063 + s * 0.12) < 0.0095 && s < 0.042 && d < 0.165) paint.copy(DARK).lerp(FLESH, 0.35);
    return paint;
  });
  nod.add(flesh);
  const tongue = lay(new SphereGeometry(1, 10, 6).scale(0.018, 0.005, 0.04).translate(0, -0.066, 0.1), () => FLESH, 1.25); nod.add(tongue);
  const white = new Color('#e8e2c8'), black = new Color('#120c0c'), balls: Group[] = [], lids: Mesh[] = [];
  for (const s of [-1, 1]) {
    const eye = new Group(), ball = lay(new SphereGeometry(0.0165, 10, 8), () => white, 1.15), pupil = lay(new SphereGeometry(0.0092, 8, 6).translate(0, 0, 0.0098), () => black);
    eye.add(ball, pupil); eye.position.set(s * 0.049, 0.035, 0.078); balls.push(eye); nod.add(eye);
    const lid = lay(new SphereGeometry(0.0195, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), () => NOSE, 0.9); lid.position.copy(eye.position); lid.rotation.order = 'ZXY'; lid.rotation.z = s * 0.38; lids.push(lid); nod.add(lid); // tombante vers le groin : l'air de mauvaise humeur
    // une défense, de chaque côté
    const tusk = lay(new SphereGeometry(1, 6, 6).scale(0.005, 0.0135, 0.005).translate(s * 0.03, -0.056, 0.128), () => white, 1.2); nod.add(tusk);
  }
  nod.rotation.x = -PITCH;
  pig.add(nod); pig.position.set(...at); pig.rotation.y = (out * Math.PI) / 2; pig.visible = false; group.add(pig);

  // --- L'eau dérangée ---
  const water = light([x, 0.5, mid], [0, 1, 0]), wet = (o: number) => new MeshBasicMaterial({ color: new Color(0.8 * water[0], water[1], water[2]), transparent: true, opacity: o, side: DoubleSide, depthWrite: false });
  const rings = [0, 1].map(() => new Mesh(new RingGeometry(0.88, 1, 20).rotateX(-Math.PI / 2), wet(0.6))), drops = [...Array(9)].map(() => new Mesh(new SphereGeometry(0.008, 5, 4), wet(0.9)));
  for (const m of [...rings, ...drops]) { m.visible = false; group.add(m); }

  // --- Son cri, écrit dans l'air entre lui et le mur ---
  const air = new Group(), signs = CRY.map((shapes, i) => {
    const sign = new Mesh(new PlaneGeometry(1, 1), new MeshBasicMaterial({ map: shout(shapes), transparent: true, alphaTest: 0.3, side: DoubleSide })), flip = sign.geometry.attributes.uv;
    for (let k = 0; k < flip.count; k++) flip.setX(k, 1 - flip.getX(k));
    sign.renderOrder = 3; air.add(sign);
    return { sign, x: [0.215, 0.075, -0.075, -0.21][i], y: [0.01, 0.055, 0.05, 0][i], z: [0.05, 0, 0.02, 0.06][i], lean: [0.2, 0.06, -0.05, -0.2][i], size: [0.2, 0.185, 0.165, 0.165][i] };
  });
  air.position.set(x - out * 0.12, 0.845, mid); air.visible = false; group.add(air);

  let [t, look, lift] = [-1, 0, 0];
  return {
    /** Depuis combien de temps il est là ; -1 : pas encore venu. */
    get since() { return t; },
    come: () => { if (t < 0) t = 0; },
    live: (dt: number, me: { x: number; z: number }, calm: boolean) => {
      if (t < 0) return;
      t += dt;
      const up = calm ? 1 : 0.62 * soft(t / 0.9) + 0.38 * soft((t - 1.3) / 0.7), still = calm ? 0 : 1; // d'abord les yeux, un arrêt, puis tout le groin
      pig.visible = true; pig.position.y = at[1] - (1 - up) * 0.3 + still * sin(t * 1.5) * 0.004; pig.scale.set(0.6 + 0.4 * up, 1, 0.8 + 0.2 * up).multiplyScalar(SIZE);
      const [dx, dz] = [(me.x - at[0]) * out, me.z - at[2]], far = hypot(dx, dz), aim = dx > 0 ? Math.max(-0.5, Math.min(0.5, Math.atan2(dz * out, dx))) : 0, ease = calm ? 1 : 1 - exp(-dt * 2.2);
      look += (aim - look) * ease; lift += (Math.max(-0.12, Math.min(0.24, 0.42 - far * 0.2)) - lift) * ease;
      pig.rotation.y = (out * Math.PI) / 2 - look; nod.rotation.x = -PITCH - lift + still * sin(t * 1.5 + 0.6) * 0.012;
      const blink = calm ? 0 : max(near(t % 4.7, 3.1, 0.09), near(t % 7.9, 5.6, 0.09), 1 - soft((t - 0.9) / 0.5));
      balls.forEach((eye) => { eye.rotation.set(-0.34, (aim - look) * -0.8, 0); });
      lids.forEach((lid) => { lid.rotation.x = -0.84 + blink * 2.1; });
      air.visible = t > 1.2 || calm; air.rotation.y = pig.rotation.y; // les signes claquent l'un après l'autre, puis tremblent à peine
      signs.forEach(({ sign, x: a, y, z, lean, size }, i) => {
        const u = calm ? 1 : (t - 1.3 - i * 0.11) / 0.2, beat = Math.floor(t * 7) + i * 5, shake = calm ? 0 : 0.0022 + 0.007 * exp(-max(0, t - 1.6) * 1.6);
        sign.visible = u > 0; sign.scale.setScalar(size * (u < 1 ? 0.5 + 0.75 * soft(u) : 1 + (calm ? 0 : 0.25 * exp(-(u - 1) * 2.4))));
        sign.position.set(a + sin(beat * 12.9) * shake, y + sin(beat * 7.7) * shake, z); sign.rotation.z = lean + sin(beat * 5.3) * shake * 4;
      });
      rings.forEach((ring, i) => { const u = (t - i * 0.35) / 1.5; ring.visible = !calm && u > 0 && u < 1; ring.position.set(x, 0.39, mid); ring.scale.setScalar(0.09 + 0.08 * u); ring.material.opacity = 0.6 * (1 - u); });
      drops.forEach((drop, i) => { const u = (t - 0.15 - (i % 3) * 0.09) / 0.6, way = i * 0.7 * 3.1; drop.visible = !calm && u > 0 && u < 1; drop.position.set(x + cos(way) * (0.08 + u * 0.1), 0.42 + u * (0.62 + (i % 4) * 0.09) - u * u * 0.8, mid + sin(way) * (0.08 + u * 0.08)); });
    }
  };
};
