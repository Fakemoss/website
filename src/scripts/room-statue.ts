// La sculpture de « Buried in a Coffin the Size of a Grain of Rice » : un mannequin verni de noir, des membres de corde et de fibre,
// trois chaînes jusqu'au plafond, de l'eau qui goutte. Origine : la surface de l'eau, au milieu ; x vers les jambes, z vers le fond.
import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, CylinderGeometry, DoubleSide, Group, InstancedMesh, Matrix4, Mesh, Quaternion, ShaderMaterial, TorusGeometry, Vector2, Vector3 } from 'three';

export type V = [number, number, number];
type Form = (x: number, y: number, z: number) => number;
const { hypot, max, min, abs, sin, cos, exp, PI } = Math;

// --- Formes pleines, fondues les unes dans les autres ---
export const blend = (a: number, b: number, k: number) => { const h = max(0, k - abs(a - b)) / k; return min(a, b) - h * h * k * 0.25; };
const carve = (a: number, b: number, k: number) => -blend(-a, b, k);
export const egg = (x: number, y: number, z: number, rx: number, ry: number, rz: number) => { const k = hypot(x / rx, y / ry, z / rz), g = hypot(x / rx / rx, y / ry / ry, z / rz / rz); return g < 1e-6 ? -min(rx, ry, rz) : (k * (k - 1)) / g; };
export const bone = (p: V, a: V, b: V, ra: number, rb: number) => { const d: V = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], t = max(0, min(1, ((p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1] + (p[2] - a[2]) * d[2]) / (d[0] ** 2 + d[1] ** 2 + d[2] ** 2))); return hypot(p[0] - a[0] - d[0] * t, p[1] - a[1] - d[1] * t, p[2] - a[2] - d[2] * t) - (ra + (rb - ra) * t); };

const S = Math.SQRT1_2;
/** Le buste, renversé : `h` le long du corps depuis la taille, `f` vers la poitrine. */
const torso: Form = (x, y, z) => {
  const [dx, dy] = [x + 0.25, y - 1.53], h = (-dx + dy) * S, f = (dx + dy) * S, s = abs(z);
  let d = blend(egg(h - 0.24, f + 0.01, z, 0.2, 0.092, 0.142), egg(h - 0.05, f, z, 0.16, 0.076, 0.108), 0.07);
  d = blend(d, egg(h - 0.37, f + 0.005, s - 0.125, 0.06, 0.055, 0.065), 0.06);
  d = blend(d, egg(h - 0.41, f - 0.005, z, 0.06, 0.055, 0.07), 0.05);
  d = blend(d, egg(h - 0.265, f - 0.062, s - 0.068, 0.056, 0.042, 0.053), 0.03);
  if (f > 0) d += 0.007 * exp(-((z / 0.012) ** 2)) * (h < 0.3 ? 1 : 0) + 0.006 * exp(-(((h - 0.19 + s * 0.5) / 0.012) ** 2)); // le sillon, le bas des côtes
  return max(d, -h - 0.03);
};
/** Le bassin et les cuisses, argentés, jusqu'aux fibres des genoux. */
const pelvis: Form = (x, y, z) => {
  const s = abs(z), p: V = [x, y, z];
  let d = egg(x + 0.13, y - 1.45, z, 0.13, 0.082, 0.142);
  d = blend(d, egg(x + 0.09, y - 1.405, s - 0.068, 0.11, 0.075, 0.074), 0.03);
  d = blend(d, blend(bone(p, [-0.05, 1.435, -0.08], [0.26, 1.31, -0.145], 0.083, 0.054), bone(p, [-0.05, 1.445, 0.08], [0.27, 1.43, 0.17], 0.083, 0.054), 0.012), 0.025);
  return max(d, -(x * 0.8 - (y - 1.47) * 0.6) - 0.19);
};
const HEAD: V = [-0.655, 2.4, -0.01];
/** La tête : crâne chauve, visage fermé, oreilles, et la coulure du menton. Elle regarde la salle, un peu vers les jambes. */
const head: Form = (x, y, z) => {
  const [a, c] = [cos(0.22), sin(0.22)], [px, pz] = [x - HEAD[0], z - HEAD[2]], r = px * a + pz * c, u = y - HEAD[1], d0 = px * c - pz * a, s = abs(r), p: V = [s, u, d0];
  let d = blend(egg(r, u - 0.03, d0 + 0.015, 0.1, 0.108, 0.12), egg(r, u + 0.045, d0 - 0.03, 0.07, 0.092, 0.074), 0.05);
  d = blend(d, bone(p, [0, -0.115, 0.07], [0.02, -0.112, 0.066], 0.026, 0.02), 0.03);
  d = blend(d, bone(p, [0.012, 0.012, 0.102], [0.056, 0.012, 0.082], 0.012, 0.012), 0.022);
  d = carve(d, bone(p, [0.03, -0.014, 0.122], [0.044, -0.014, 0.114], 0.018, 0.016), 0.018);
  d = blend(d, egg(s - 0.036, u + 0.016, d0 - 0.082, 0.02, 0.011, 0.018), 0.008);
  d = blend(d, bone(p, [0, 0.004, 0.106], [0, -0.042, 0.128], 0.009, 0.013), 0.014);
  d = blend(d, egg(s - 0.013, u + 0.046, d0 - 0.112, 0.01, 0.009, 0.012), 0.008);
  d = blend(d, bone(p, [0, -0.071, 0.107], [0.024, -0.074, 0.094], 0.0085, 0.005), 0.008);
  d = blend(d, bone(p, [0, -0.086, 0.104], [0.02, -0.083, 0.093], 0.01, 0.005), 0.008);
  d = blend(d, egg(s - 0.1, u + 0.02, d0 + 0.008, 0.012, 0.036, 0.022), 0.01);
  d = blend(d, bone([px, u, pz], [0, -0.08, 0.012], [0.015, -0.24, 0.02], 0.058, 0.05), 0.03);
  d = blend(d, bone([px, u, pz], [-0.05, -0.17, -0.035], [0.075, -0.165, -0.04], 0.012, 0.014), 0.02); // coulure, sous le menton
  return blend(d, egg(r + 0.01, u - 0.14, d0 + 0.03, 0.03, 0.012, 0.03), 0.015);
};

/** La peau d'une forme pleine, sur une grille au pas `step` (« surface nets »). */
export const skin = (form: Form, from: V, to: V, step: number) => {
  const n = from.map((v, i) => Math.ceil((to[i] - v) / step) + 1), at = (i: number, j: number, k: number) => i + n[0] * (j + n[1] * k), field = new Float32Array(n[0] * n[1] * n[2]);
  for (let k = 0; k < n[2]; k++) for (let j = 0; j < n[1]; j++) for (let i = 0; i < n[0]; i++) field[at(i, j, k)] = form(from[0] + i * step, from[1] + j * step, from[2] + k * step);
  const p: number[] = [], normal: number[] = [], index: number[] = [], id = new Int32Array(field.length).fill(-1);
  for (let k = 0; k < n[2] - 1; k++) for (let j = 0; j < n[1] - 1; j++) for (let i = 0; i < n[0] - 1; i++) {
    let [sx, sy, sz, count] = [0, 0, 0, 0];
    for (let a = 0; a < 8; a++) for (let axis = 0; axis < 3; axis++) {
      const b = a | (1 << axis); if (b === a) continue;
      const va = field[at(i + (a & 1), j + ((a >> 1) & 1), k + (a >> 2))], vb = field[at(i + (b & 1), j + ((b >> 1) & 1), k + (b >> 2))];
      if (va < 0 === vb < 0) continue;
      const t = va / (va - vb); sx += (a & 1) + (axis === 0 ? t : 0); sy += ((a >> 1) & 1) + (axis === 1 ? t : 0); sz += (a >> 2) + (axis === 2 ? t : 0); count++;
    }
    if (!count) continue;
    const [x, y, z] = [from[0] + (i + sx / count) * step, from[1] + (j + sy / count) * step, from[2] + (k + sz / count) * step], e = step * 0.6;
    id[at(i, j, k)] = p.length / 3; p.push(x, y, z);
    normal.push(form(x + e, y, z) - form(x - e, y, z), form(x, y + e, z) - form(x, y - e, z), form(x, y, z + e) - form(x, y, z - e));
  }
  for (let k = 1; k < n[2] - 1; k++) for (let j = 1; j < n[1] - 1; j++) for (let i = 1; i < n[0] - 1; i++) {
    const here = field[at(i, j, k)] < 0;
    if (here !== field[at(i + 1, j, k)] < 0) { const [a, b, c, d] = [id[at(i, j - 1, k - 1)], id[at(i, j, k - 1)], id[at(i, j, k)], id[at(i, j - 1, k)]]; index.push(a, b, c, a, c, d); }
    if (here !== field[at(i, j + 1, k)] < 0) { const [a, b, c, d] = [id[at(i - 1, j, k - 1)], id[at(i, j, k - 1)], id[at(i, j, k)], id[at(i - 1, j, k)]]; index.push(a, b, c, a, c, d); }
    if (here !== field[at(i, j, k + 1)] < 0) { const [a, b, c, d] = [id[at(i - 1, j - 1, k)], id[at(i, j - 1, k)], id[at(i, j, k)], id[at(i - 1, j, k)]]; index.push(a, b, c, a, c, d); }
  }
  return shape(p, normal, index);
};
const shape = (p: number[], normal: number[], index: number[]) => { const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(p), 3)); g.setAttribute('normal', new BufferAttribute(new Float32Array(normal), 3)); g.setIndex(index); return g; };

/** Le niveau de l'eau quand la salle se remplit, en mètres : le reflet s'arrête à la surface. */
export const SEA = { value: 0.2 };
/** Le regard de la tête : de combien elle tourne et se penche, en radians, autour du cou. Partagé avec son reflet dans l'eau. */
const gaze = { value: new Vector2() };
/** De combien le cou tourne au plus, sa vitesse au plus (par seconde) ; au-delà de `BEHIND`, on est derrière elle : elle attend là où elle en est. */
const NECK = 1.31, SLOW = 0.44, BEHIND = 2.3, NOD = 0.42;
/** Vernis noir : il ne vit que de ce qu'il reflète, le puits bleu en haut, les néons en bas. Calculé dans le repère de la sculpture, donc juste aussi dans l'eau. */
/** La brume de la salle, partagée par la sculpture et l'eau : sa densité et sa couleur changent avec la fumée. */
export const HAZE = { thick: { value: 0.062 }, tone: { value: new Color(0.035, 0.056, 0.083) } };
const varnish = (color: string, gloss: number, grain: number, silver = 0, turns = false) => new ShaderMaterial({
  defines: turns ? { GAZE: '' } : {},
  side: DoubleSide, uniforms: { base: { value: new Color(color) }, gloss: { value: gloss }, grain: { value: grain }, silver: { value: silver }, gaze, sea: SEA, ...HAZE },
  vertexShader: `varying vec3 at, n, look; varying float far, dry; uniform vec2 gaze; uniform float sea;
    vec3 nod(vec3 v, float t) { const vec2 f = vec2(sin(.22), -cos(.22)); float d = dot(v.xz, f); return vec3(v.xz + f * (d * (cos(t) - 1.) + v.y * sin(t)), v.y * cos(t) - d * sin(t)).xzy; }
    vec3 veer(vec3 v, float t) { return vec3(v.x * cos(t) - v.z * sin(t), v.y, v.z * cos(t) + v.x * sin(t)); }
    void main() {
      mat4 m = modelMatrix; vec4 p = vec4(position, 1.); vec3 q = normal;
      #ifdef USE_INSTANCING
        p = instanceMatrix * p; q = mat3(instanceMatrix) * q;
      #endif
      at = p.xyz;
      #ifdef GAZE
        float k = smoothstep(${(HEAD[1] - 0.25).toFixed(3)}, ${(HEAD[1] - 0.09).toFixed(3)}, p.y); vec3 neck = vec3(${HEAD[0].toFixed(3)}, ${(HEAD[1] - 0.11).toFixed(3)}, ${HEAD[2].toFixed(3)});
        p.xyz = neck + veer(nod(p.xyz - neck, gaze.y * k), gaze.x * k); q = veer(nod(q, gaze.y * k), gaze.x * k);
      #endif
      n = q; look = transpose(mat3(m)) * (cameraPosition - m[3].xyz) - p.xyz; far = length(look); dry = m[1].y < 0. ? sea + .01 - (m * p).y : 1.; gl_Position = projectionMatrix * viewMatrix * m * p;
    }`,
  fragmentShader: `varying vec3 at, n, look; varying float far, dry; uniform vec3 base, tone; uniform float thick, gloss, grain, silver, sea;
    float hash(vec3 p) { return fract(sin(dot(p, vec3(41.3, 289.1, 97.7))) * 43758.5); }
    float noise(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x), mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x), mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
    vec3 room(vec3 r) {
      vec3 c = vec3(.02, .026, .034) + vec3(.07, .095, .125) * smoothstep(-.2, .7, r.y);
      c += vec3(.75, 1., 1.25) * smoothstep(.8, .94, dot(r, normalize(vec3(.22, .95, -.2)))) * 1.5;
      c += vec3(.6, .78, .95) * smoothstep(.86, .97, dot(r, normalize(vec3(.05, .5, -.86)))) * .5;
      c += vec3(.8, .85, 1.) * exp(-pow((r.y + .3) / .07, 2.)) * .28;
      return c;
    }
    void main() {
      if (dry < 0.) discard;
      float lump = noise(at * 46.), fine = noise(at * 150.);
      vec3 rough = vec3(noise(at * 70.), noise(at * 70. + 9.), noise(at * 70. + 21.)) - .5, N = normalize(normalize(n) + rough * grain), look1 = normalize(look);
      if (dot(N, look1) < 0.) N = reflect(N, look1);
      float edge = pow(1. - max(dot(N, look1), 0.), 4.);
      float up = N.y * .5 + .5;
      vec3 c = base * (vec3(.35, .42, .5) + vec3(.9, 1.15, 1.35) * up * up + vec3(.5, .52, .6) * (1. - up) * exp(-at.y * 1.6));
      c += room(reflect(-look1, N)) * gloss * (.42 + edge) * mix(1., smoothstep(.3, .55, lump * .6 + fine * .4), .55);
      c += silver * (vec3(.5, .62, .6) * step(.7, fine) * (.15 + up * .35) - base * .5 * smoothstep(.6, .75, lump));
      c = mix(c, vec3(.17, .23, .3), .5 * smoothstep(1.9, 3.9, at.y) * (1. - .85 * smoothstep(2.1, 2.3, sea)));
      gl_FragColor = vec4(mix(c, tone, 1. - exp(-pow(far * thick, 2.))), 1.);
    }`
});

export function buildStatue(roof: number) {
  const group = new Group(), hold = new Vector3();
  let seed = 5;
  const chance = (a = 0, b = 1) => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return a + (((t ^ (t >>> 14)) >>> 0) / 4294967296) * (b - a); };
  const add = (g: BufferGeometry, m: ShaderMaterial) => group.add(new Mesh(g, m));
  add(skin(torso, [-0.72, 1.44, -0.24], [-0.1, 1.98, 0.24], 0.015), varnish('#040506', 0.75, 0.1));
  add(skin(pelvis, [-0.32, 1.22, -0.24], [0.36, 1.58, 0.26], 0.015), varnish('#3c474a', 0.95, 0.4, 1));
  add(skin(head, [-0.82, 2.11, -0.2], [-0.49, 2.57, 0.18], 0.0075), varnish('#030405', 0.62, 0.05, 0, true));

  // --- Corde, fibre et goudron : un tube cabossé, et des brins qui s'en échappent ---
  const p: number[] = [], n: number[] = [], index: number[] = [];
  const tube = (points: V[], radii: number[], rough: number, hair = 0, sides = 9, pitch = 0.035) => {
    const path: { at: Vector3; r: number }[] = [];
    for (let i = 1; i < points.length; i++) { const [a, b] = [new Vector3(...points[i - 1]), new Vector3(...points[i])], m = max(2, Math.round(a.distanceTo(b) / pitch)); for (let k = i === 1 ? 0 : 1; k <= m; k++) { const t = k / m; path.push({ at: a.clone().lerp(b, t), r: radii[i - 1] + (radii[i] - radii[i - 1]) * t * t * (3 - 2 * t) }); } }
    if (hair && sides === 9) for (const q of path) q.r *= 0.84;
    let last = 0;
    path.forEach(({ at, r }, i) => {
      const go = path[min(path.length - 1, i + 1)].at.clone().sub(path[max(0, i - 1)].at).normalize(), u = new Vector3(0, 0.3, 1).cross(go).normalize(), v = go.clone().cross(u), ring = p.length / 3;
      for (let s = 0; s < sides; s++) {
        const a = (s / sides) * PI * 2, d = u.clone().multiplyScalar(cos(a)).addScaledVector(v, sin(a)), k = r * (1 + rough * chance(-0.5, 0.6));
        p.push(at.x + d.x * k, at.y + d.y * k, at.z + d.z * k); hold.copy(d).addScaledVector(go, rough * chance(-1, 1)).normalize(); n.push(hold.x, hold.y, hold.z);
        if (i) { const [w, x, y, z] = [last + s, last + ((s + 1) % sides), ring + s, ring + ((s + 1) % sides)]; index.push(w, x, y, x, z, y); }
      }
      last = ring;
      for (let h = 0; h < hair; h++) {
        const a = chance(0, PI * 2), d = u.clone().multiplyScalar(cos(a)).addScaledVector(v, sin(a)), long = chance(0.3, 1.1) * (0.02 + r * 0.7), side = go.clone().multiplyScalar(chance(-1, 1)), root = at.clone().addScaledVector(d, r * 0.85);
        const middle = root.clone().addScaledVector(d, long * 0.6).addScaledVector(side, long * 0.5), tip = middle.clone().addScaledVector(side, long * 0.7).addScaledVector(d, long * 0.1); tip.y -= long * 0.5;
        const wide = go.clone().cross(d).multiplyScalar(chance(0.002, 0.005)).addScaledVector(go, chance(-0.004, 0.004)), k = p.length / 3;
        for (const [q, w] of [[root, 1], [root, -1], [middle, 0.8], [middle, -0.8], [tip, 0]] as [Vector3, number][]) { p.push(q.x + wide.x * w, q.y + wide.y * w, q.z + wide.z * w); n.push(d.x, d.y, d.z); }
        index.push(k, k + 1, k + 2, k + 1, k + 3, k + 2, k + 2, k + 3, k + 4);
      }
    });
  };
  tube([[-0.55, 1.84, -0.13], [-0.6, 1.72, -0.2], [-0.68, 1.2, -0.37], [-0.8, 0.62, -0.55], [-0.9, 0.24, -0.68], [-1.0, 0.0, -0.8]], [0.06, 0.066, 0.058, 0.055, 0.042, 0.034], 0.45, 5);
  tube([[-0.5, 1.84, 0.13], [-0.45, 1.62, 0.2], [-0.42, 1.22, 0.3], [-0.5, 0.7, 0.44], [-0.53, 0.42, 0.52], [-0.64, 0.0, 0.62]], [0.052, 0.05, 0.042, 0.042, 0.05, 0.032], 0.45, 4);
  tube([[0.22, 1.33, -0.14], [0.36, 1.27, -0.2], [0.6, 1.23, -0.42], [0.9, 1.17, -0.72], [0.99, 1.08, -0.78], [0.98, 0.5, -0.8], [1.0, 0.0, -0.82]], [0.062, 0.054, 0.058, 0.066, 0.07, 0.068, 0.062], 0.42, 5);
  tube([[0.23, 1.44, 0.165], [0.38, 1.43, 0.2], [0.58, 1.38, 0.28], [0.68, 1.26, 0.32], [0.58, 0.85, 0.42], [0.44, 0.42, 0.55], [0.24, 0.0, 0.66]], [0.06, 0.054, 0.058, 0.068, 0.064, 0.055, 0.034], 0.42, 5);
  tube([[-0.64, 2.23, 0.01], [-0.625, 2.02, 0.01], [-0.58, 1.84, 0]], [0.047, 0.052, 0.08], 0.28, 4); // cou
  for (let i = 0; i <= 14; i++) { const a = (i / 14) * PI * 2, b = ((i + 1) / 14) * PI * 2, seam = (t: number): V => [-0.235 + cos(t) * 0.052, 1.51 + cos(t) * 0.055, sin(t) * 0.104]; tube([seam(a), seam(b)], [0.022, 0.022], 0.6, 5, 5); } // la couture de fibre à la taille
  // les brins de corde qui pendent sous le corps
  for (let i = 0; i < 30; i++) { const t = chance(), x = -0.33 + t * 0.26, y = 1.45 - t * 0.04, z = chance(-0.09, 0.09), fall = chance(0.2, 0.62), out = chance(-0.02, 0.2) * t; tube([[x, y, z], [x + out * 0.5, y - fall * 0.5, z * 1.1], [x + out, y - fall, z * 1.3]], [0.009, 0.007, 0.003], 0.35, 0, 4, 0.06); }
  tube([[-0.16, 1.4, -0.05], [-0.06, 1.05, -0.09], [0.02, 0.82, -0.1], [0.12, 0.5, -0.12]], [0.009, 0.008, 0.006, 0.003], 0.3, 0, 4, 0.06);

  // --- Les trois chaînes, de vrais maillons ; la fibre remonte sur les premiers ---
  const links: Matrix4[] = [], turn = new Quaternion(), roll = new Quaternion(), up = new Vector3(0, 1, 0), one = new Vector3(1, 1, 1);
  const chain = (from: V, to: V, fur: number, r: number) => {
    const [a, b] = [new Vector3(...from), new Vector3(...to)], go = b.clone().sub(a), long = go.length(); go.normalize(); turn.setFromUnitVectors(up, go);
    for (let k = 0, i = 0; k < long; k += 0.047, i++) links.push(new Matrix4().compose(a.clone().addScaledVector(go, k), turn.clone().multiply(roll.setFromAxisAngle(up, (i % 2) * PI * 0.5 + 0.4)), one));
    const point = (k: number): V => { hold.copy(a).addScaledVector(go, k); return [hold.x + chance(-0.008, 0.008), hold.y, hold.z + chance(-0.008, 0.008)]; };
    tube([point(0), point(fur * 0.35), point(fur * 0.7), point(fur)], [r, r * 0.75, r * 0.5, 0.008], 0.75, 5, 7);
  };
  chain([-0.6, 1.88, 0.05], [-1.95, roof, 0.12], 0.95, 0.034);
  chain([0.25, 1.35, -0.15], [1.45, roof, -1.0], 0.7, 0.036);
  chain([0.27, 1.46, 0.17], [1.75, roof, 0.95], 0.7, 0.036);
  add(shape(p, n, index), varnish('#07090b', 0.42, 0.7));
  const ring = new InstancedMesh(new TorusGeometry(0.02, 0.0065, 5, 10).scale(0.95, 1.6, 1), varnish('#2a3238', 0.6, 0.1), links.length);
  links.forEach((m, i) => ring.setMatrixAt(i, m)); ring.frustumCulled = false; group.add(ring);

  // --- L'eau qui tombe, en filets ---
  const fall = new ShaderMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: { time: { value: 0 } },
    vertexShader: 'varying vec3 at; void main() { at = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: 'varying vec3 at; uniform float time; void main() { float k = at.y * (5. + at.x * 3.) + time * 9. + at.x * 60.; gl_FragColor = vec4(.6, .75, .9, (.16 + .5 * smoothstep(.2, 1., sin(k) * .5 + sin(k * 2.7) * .5)) * (1. - at.y * .35)); }'
  });
  for (const [x, z, top, r] of [[-0.33, -0.03, 1.44, 0.007], [-0.28, 0.05, 1.42, 0.004], [-0.23, -0.07, 1.4, 0.0035], [-0.1, 0.02, 1.34, 0.004], [0.1, -0.12, 1.3, 0.0035], [0.27, -0.15, 1.28, 0.006]]) add(new CylinderGeometry(r, r * 0.8, top, 4, 1).translate(x, top / 2, z), fall);
  let before = 0, want = 0;
  /** `me` : le visiteur, dans le repère de la sculpture. Le visage le suit, lentement ; `still` : la tête reste comme sculptée. */
  const live = (time: number, me: { x: number; y: number; z: number }, still: boolean) => {
    fall.uniforms.time.value = time % 1000;
    const dt = max(0, min(0.1, time - before)), now = gaze.value; before = time;
    if (still) { want = 0; now.set(0, 0); return; }
    const [x, z] = [me.x - HEAD[0], me.z - HEAD[2]], side = Math.atan2(x, -z) - 0.22, turn = Math.atan2(sin(side), cos(side)), ease = 1 - exp(-1.4 * dt), step = (d: number) => max(-SLOW * dt, min(SLOW * dt, d * ease));
    if (abs(turn) < BEHIND) want = max(-NECK, min(NECK, turn));
    now.x += step(want - now.x); now.y += step(max(-0.1, min(NOD, Math.atan2(HEAD[1] - me.y, hypot(x, z)))) - now.y);
  };
  return { group, live, gaze: gaze.value };
}
