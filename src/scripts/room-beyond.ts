// L'autre pièce, derrière la porte secrète : la salle de « Buried in a Coffin the Size of a Grain of Rice », vide.
// On marche sur la passerelle noire et autour du bassin. Mêmes repères que le plan : x vers la droite, z devant soi, en mètres.
import {
  AdditiveBlending, BoxGeometry, BufferAttribute, type BufferGeometry, CanvasTexture, Color, CylinderGeometry, DoubleSide, FogExp2, Group, Matrix4, Mesh, MeshBasicMaterial,
  MirroredRepeatWrapping, NearestFilter, Path, PlaneGeometry, SRGBColorSpace, Scene, ShaderMaterial, Shape, ShapeGeometry, Sprite, SpriteMaterial, TorusGeometry, Vector2, Vector3
} from 'three';
import { buildGlass } from './room-glass';
import { buildFlood } from './room-flood';
import { HAZE, SEA, buildStatue } from './room-statue';

type V = [number, number, number];
type P = [number, number];
const [WIDE, DEEP, HIGH, TOP, WATER] = [5.2, 17, 4.3, 0.3, 0.2]; // demi-largeur, longueur, hauteur ; dessus de la passerelle ; eau du bassin
/** Contour de la plate-forme et bassin, dans le même sens. */
const OUTER: P[] = [[1.1, 9.3], [4.6, 11.4], [4.6, 13], [1.9, 15.2], [-1.9, 15.2], [-4.6, 13], [-4.6, 11.4], [-1.1, 9.3]];
const BASIN: P[] = [[0.8, 10.35], [3.6, 12], [3.6, 12.6], [1.5, 14.2], [-1.5, 14.2], [-3.6, 12.6], [-3.6, 12], [-0.8, 10.35]];
const STATUE = { x: 0, z: 12.25 }, GLASS = { x: -0.55, z: 3.5 };
/** On arrive dos à la porte, sur la passerelle. */
export const ARRIVAL = { x: 0, z: 1.1, turn: 0 };
/** Hauteur du sol sous les pieds. */
export const STEP = TOP;

/** Distance à chaque bord d'un polygone convexe : positive dehors. */
const beyondEdge = (poly: P[], [x, z]: P) => {
  let far = -Infinity, nx = 0, nz = 0;
  for (let i = 0; i < poly.length; i++) {
    const [a, b] = [poly[i], poly[(i + 1) % poly.length]], [dx, dz] = [b[0] - a[0], b[1] - a[1]], long = Math.hypot(dx, dz), [ux, uz] = [dz / long, -dx / long], d = (x - a[0]) * ux + (z - a[1]) * uz;
    if (d > far) [far, nx, nz] = [d, ux, uz];
  }
  return { far, nx, nz };
};
/** On reste sur le noir : la passerelle, ou l'anneau autour du bassin. On glisse le long des bords. */
export const keep = (me: { x: number; z: number }, margin = 0.24) => {
  const off = Math.hypot(me.x - GLASS.x, me.z - GLASS.z);
  if (off < 0.5 && off > 1e-4) { me.x = GLASS.x + ((me.x - GLASS.x) / off) * 0.5; me.z = GLASS.z + ((me.z - GLASS.z) / off) * 0.5; }
  const way: P = [Math.max(margin - 1.1, Math.min(1.1 - margin, me.x)), Math.max(margin + 0.06, Math.min(10, me.z))];
  let ring: P = [me.x, me.z];
  for (let i = 0; i < 4; i++) {
    const out = beyondEdge(OUTER, ring);
    if (out.far > -margin) ring = [ring[0] - out.nx * (out.far + margin), ring[1] - out.nz * (out.far + margin)];
    const into = beyondEdge(BASIN, ring);
    if (into.far < margin) ring = [ring[0] + into.nx * (margin - into.far), ring[1] + into.nz * (margin - into.far)];
  }
  const near = (p: P) => Math.hypot(p[0] - me.x, p[1] - me.z);
  [me.x, me.z] = near(way) <= near(ring) ? way : ring;
};

const CELLS = { ceil: [0, 0, 192, 192], ground: [192, 0, 192, 192], curtain: [480, 0, 192, 192], wall: [0, 192, 192, 160], back: [192, 192, 128, 128], window: [320, 192, 64, 128], panel: [384, 192, 48, 52], front: [384, 244, 96, 108] } as const;

export function buildBeyond(image: CanvasImageSource) {
  const scene = new Scene(), solid = new Group(), wet = new Group(), jewel = new Group(), moves: ((time: number, calm: boolean) => void)[] = [];
  scene.background = new Color('#0f161f'); scene.fog = new FogExp2('#35424f', 0.062);
  let seed = 7;
  const chance = (a = 0, b = 1) => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return a + (((t ^ (t >>> 14)) >>> 0) / 4294967296) * (b - a); };
  const sheet = (w: number, h: number, paint: (c: CanvasRenderingContext2D) => void) => {
    const canvas = Object.assign(document.createElement('canvas'), { width: w, height: h });
    paint(canvas.getContext('2d', { willReadFrequently: true })!);
    return Object.assign(new CanvasTexture(canvas), { magFilter: NearestFilter, wrapS: MirroredRepeatWrapping, wrapT: MirroredRepeatWrapping, colorSpace: SRGBColorSpace });
  };
  const cell = (name: keyof typeof CELLS) => { const [x, y, w, h] = CELLS[name]; return sheet(w, h, (c) => c.drawImage(image, x, y, w, h, 0, 0, w, h)); };

  // --- La lumière : des lignes de néon au ras de l'eau, le puits bleu au-dessus de la sculpture, deux lucarnes chaudes ---
  const lines: { a: V; b: V; force: number }[] = [];
  BASIN.forEach((a, i) => { const b = BASIN[(i + 1) % BASIN.length]; lines.push({ a: [a[0], 0.27, a[1]], b: [b[0], 0.27, b[1]], force: 1 }); });
  for (const s of [-1, 1]) { lines.push({ a: [s * 1.14, 0.05, 2], b: [s * 1.14, 0.05, 9.2], force: 0.62 }, { a: [s * 1.2, 0.05, 9.3], b: [s * 4.6, 0.05, 11.3], force: 0.8 }); }
  const lamps: { at: V; color: V; force: number }[] = [{ at: [0, 3.9, 12.3], color: [0.55, 0.8, 1.2], force: 2.2 }, { at: [-1.2, 4, 5.4], color: [1.2, 0.8, 0.4], force: 0.7 }, { at: [-0.7, 4, 8.6], color: [1.2, 0.8, 0.4], force: 0.6 }, { at: [1.8, 4, 14.6], color: [1.2, 0.72, 0.4], force: 0.4 }];
  for (const { a, b, force } of lines) { const long = Math.hypot(b[0] - a[0], b[2] - a[2]), n = Math.max(1, Math.round(long / 0.7)); for (let i = 0; i < n; i++) { const k = (i + 0.5) / n; lamps.push({ at: [a[0] + (b[0] - a[0]) * k, a[1] + 0.1, a[2] + (b[2] - a[2]) * k], color: [0.72, 0.85, 1.16], force: (force * long) / n * 0.62 }); } }
  const light = (p: V, n: V): V => {
    const sum: V = [0.012, 0.014, 0.018];
    for (const { at, color, force } of lamps) {
      const d: V = [at[0] - p[0], at[1] - p[1], at[2] - p[2]], far = Math.hypot(...d) + 1e-3, k = (force * (0.18 + 0.82 * Math.max(0, (d[0] * n[0] + d[1] * n[1] + d[2] * n[2]) / far))) / (0.9 + far * far * 1.45);
      sum[0] += color[0] * k; sum[1] += color[1] * k; sum[2] += color[2] * k;
    }
    return sum;
  };
  /** Pose la lumière sur une forme, une fois pour toutes. */
  const bake = (g: BufferGeometry, tint = '#ffffff', shine?: (n: V, p: V) => number) => {
    g.computeVertexNormals();
    const [p, n, t, c] = [g.attributes.position, g.attributes.normal, new Color(tint), [] as number[]];
    for (let i = 0; i < p.count; i++) {
      const [at, dir]: [V, V] = [[p.getX(i), p.getY(i), p.getZ(i)], [n.getX(i), n.getY(i), n.getZ(i)]], [r, v, b] = light(at, dir), k = shine ? shine(dir, at) : 1;
      c.push(t.r * r * k, t.g * v * k, t.b * b * k);
    }
    g.setAttribute('color', new BufferAttribute(new Float32Array(c), 3));
    return g;
  };
  const add = (g: BufferGeometry, options: ConstructorParameters<typeof MeshBasicMaterial>[0] = {}, to = solid) => { const m = new Mesh(g, new MeshBasicMaterial({ vertexColors: true, side: DoubleSide, ...options })); to.add(m); return m; };
  /** Un pan plat, découpé finement pour que la lumière s'y pose. `size` : combien de mètres fait l'image. */
  const plane = (name: keyof typeof CELLS | undefined, from: V, u: V, v: V, size: P = [2, 2], tint = '#ffffff', options = {}) => {
    const [lu, lv] = [Math.hypot(...u), Math.hypot(...v)], g = new PlaneGeometry(1, 1, Math.max(1, Math.ceil(lu / 0.45)), Math.max(1, Math.ceil(lv / 0.45))).translate(0.5, 0.5, 0), [p, uv] = [g.attributes.position, g.attributes.uv];
    const n = new Vector3(...u).cross(new Vector3(...v)).normalize(), middle: V = [0 - from[0] - (u[0] + v[0]) / 2, 1.7 - from[1] - (u[1] + v[1]) / 2, 9 - from[2] - (u[2] + v[2]) / 2], flip = n.dot(new Vector3(...middle)) < 0 ? -1 : 1;
    for (let i = 0; i < p.count; i++) { const [a, b] = [p.getX(i), p.getY(i)]; p.setXYZ(i, from[0] + u[0] * a + v[0] * b, from[1] + u[1] * a + v[1] * b, from[2] + u[2] * a + v[2] * b); uv.setXY(i, (a * lu) / size[0], (b * lv) / size[1]); }
    const t = new Color(tint), c: number[] = [];
    for (let i = 0; i < p.count; i++) { const [r, k, b] = light([p.getX(i), p.getY(i), p.getZ(i)], [n.x * flip, n.y * flip, n.z * flip]); c.push(t.r * r, t.g * k, t.b * b); }
    g.setAttribute('color', new BufferAttribute(new Float32Array(c), 3));
    const back = name === 'wall' || name === 'front' || name === 'back' || name === 'ceil'; // ce qui est posé sur les murs passe toujours devant
    return add(g, { ...(name ? { map: cell(name) } : {}), ...(back ? { polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 40 } : {}), ...options });
  };
  const box = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, tint: string) => add(bake(new BoxGeometry(x1 - x0, y1 - y0, z1 - z0, 1, Math.ceil((y1 - y0) / 0.6), Math.ceil((z1 - z0) / 0.6)).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2).toNonIndexed(), tint));
  const along = (from: V, to: V) => { const [a, b] = [new Vector3(...from), new Vector3(...to)], d = b.clone().sub(a), up = new Vector3(0, 1, 0), axis = up.clone().cross(d.clone().normalize()), m = new Matrix4(); if (axis.length() > 1e-5) m.makeRotationAxis(axis.clone().normalize(), up.angleTo(d)); return { long: d.length(), m: new Matrix4().makeTranslation(...a.add(b).multiplyScalar(0.5).toArray()).multiply(m) }; };
  const pipe = (from: V, to: V, r: number, tint: string) => { const { long, m } = along(from, to); add(bake(new CylinderGeometry(r, r, long, 6, Math.ceil(long / 0.7), true).applyMatrix4(m), tint)); };

  // --- Murs, plafond, piliers ---
  plane('ceil', [-WIDE, HIGH, 0], [WIDE * 2, 0, 0], [0, 0, DEEP], [4.6, 4.6], '#b9b5a4');
  plane('back', [-WIDE, 0, DEEP], [WIDE * 2, 0, 0], [0, HIGH, 0], [3.4, 3.4], '#eef0f4');
  plane('wall', [-WIDE, 0, 0], [0, 0, DEEP], [0, HIGH, 0], [4.2, 3.5]); plane('wall', [WIDE, 0, 0], [0, 0, DEEP], [0, HIGH, 0], [4.2, 3.5]);
  // le côté de l'entrée : béton taché de coulures, une barre à mi-hauteur, les tuyaux qui tournent dans l'angle
  plane('front', [-WIDE, 0, 0], [WIDE * 2, 0, 0], [0, HIGH, 0], [3.1, HIGH], '#ffffff', { color: new Color(2.6, 2.6, 2.6) });
  box(-WIDE, 3.4, 2.92, 2.99, 0, 0.07, '#5d6266'); pipe([-WIDE, 3.9, 0.1], [4.3, 3.9, 0.1], 0.06, '#a9a493'); pipe([-WIDE, 3.74, 0.1], [4.3, 3.74, 0.1], 0.045, '#8c887a');
  for (const [x, y] of [[-3.1, 0.2], [-2.95, 0.9], [2.6, 0.3]]) pipe([x, y, 0.05], [x, 3.74, 0.05], 0.02, '#8f8c80');
  box(-WIDE + 0.02, -WIDE + 0.4, 3.02, 3.62, 1.1, 1.75, '#59646a'); box(-3.7, -3.62, 0, HIGH, 0.02, 0.5, '#34373a');
  for (const z of [4.6, 9.4, 14.2]) box(-WIDE, -WIDE + 0.16, 0, HIGH, z, z + 0.42, '#5f6466');
  for (const z of [2.6, 5.4, 8.2, 11, 13.8, 16.4]) box(-WIDE, WIDE, HIGH - 0.03, HIGH, z, z + 0.05, '#17191a');
  for (const x of [-2.4, 2.2]) box(x, x + 0.05, HIGH - 0.03, HIGH, 0, DEEP, '#17191a');
  // tuyaux du mur de gauche, rail d'acier, conduites
  for (const [y, r] of [[3.95, 0.06], [3.8, 0.045], [3.66, 0.075]]) pipe([-WIDE + 0.14, y, 0], [-WIDE + 0.14, y, DEEP], r, '#a9a493');
  box(-WIDE, -WIDE + 0.12, 2.86, 2.94, 0, DEEP, '#6a7076'); pipe([-WIDE + 0.08, 0.55, 3], [-WIDE + 0.08, 0.55, 12], 0.02, '#8d8a80');
  for (const z of [3.2, 8.1, 13.1]) for (const d of [0, 0.12]) pipe([-WIDE + 0.05, 1.2, z + d], [-WIDE + 0.05, 3.7, z + d], 0.018, '#9a978c');
  box(-WIDE, -WIDE + 0.5, 2.9, 3.6, 15.4, 16.3, '#4b5054');
  pipe([WIDE - 0.12, 4.12, 0], [WIDE - 0.12, 4.12, DEEP], 0.045, '#7a1d16'); // le tuyau rouge
  for (const z of [3.9, 6.9]) { box(-1.4, 3.6, 4, 4.08, z, z + 0.08, '#5a6166'); for (const x of [-0.6, 2.8]) box(x, x + 0.06, 4.06, HIGH, z, z + 0.06, '#5a6166'); } // poutrelles suspendues
  pipe([-WIDE, HIGH - 0.04, 9], [WIDE, HIGH - 0.04, 9], 0.02, '#a39a5c');
  // mur du fond : câbles, conduites, armoire électrique
  for (let i = 0; i < 10; i++) pipe([-4.6 + i * 0.94, 3 + 0.03 * Math.sin(i * 2.1), DEEP - 0.04], [-3.66 + i * 0.94, 3 + 0.03 * Math.sin((i + 1) * 2.1), DEEP - 0.04], 0.022, '#101113');
  pipe([-4.7, 3.7, DEEP - 0.04], [4.9, 3.7, DEEP - 0.04], 0.025, '#2a2c2e'); pipe([0.05, 1.6, DEEP - 0.04], [0.05, 3.7, DEEP - 0.04], 0.022, '#26282a'); pipe([-4.7, 0.4, DEEP - 0.04], [-4.7, 3.7, DEEP - 0.04], 0.03, '#26282a');
  // le tuyau vert sous le plafond, le câble jaune, et le coin gauche plein de conduites
  pipe([-4.5, 4.02, DEEP - 0.06], [5, 4.02, DEEP - 0.06], 0.032, '#1f6b45'); pipe([-4.5, 4.02, DEEP - 0.06], [-4.5, 3.05, DEEP - 0.06], 0.032, '#1f6b45'); pipe([-4.6, 3.06, DEEP - 0.07], [4.9, 3.1, DEEP - 0.07], 0.012, '#b8a24a');
  for (const [z, y] of [[14.9, 0.5], [16.45, 0.2], [16.6, 0.9], [16.75, 0.35]]) pipe([-WIDE + 0.07, y, z], [-WIDE + 0.07, 3.6, z], 0.022, '#8f8c80');
  pipe([-WIDE + 0.07, 1.1, 14.9], [-WIDE + 0.07, 1.1, 16.6], 0.022, '#8f8c80'); pipe([-WIDE + 0.07, 1.22, 15.1], [-WIDE + 0.07, 1.22, 16.4], 0.022, '#8f8c80');
  plane('panel', [3.3, 1.35, DEEP - 0.12], [0.62, 0, 0], [0, 0.68, 0], [0.62, 0.68], '#ffffff', { color: new Color(3.5, 3.5, 3.5) }); pipe([3.9, 0.5, DEEP - 0.05], [4.05, 3, DEEP - 0.05], 0.014, '#0c0d0e');
  // enceintes et fenêtres noires
  for (const [x, y, z] of [[-WIDE + 0.24, 2.62, 6.9], [-WIDE + 0.24, 2.62, 11.8], [WIDE - 0.3, 3.2, 9.1], [WIDE - 0.3, 3.1, 12.6]]) box(x - 0.16, x + 0.16, y - 0.15, y + 0.17, z - 0.24, z + 0.24, '#0d0d0f');
  for (const z of [6.7, 8.4, 11, 12.7]) { plane('window', [WIDE - 0.03, 1, z], [0, 0, 1.4], [0, 2.3, 0], [1.4, 2.3], '#ffffff', { color: new Color(1.8, 1.8, 2) }); box(WIDE - 0.12, WIDE, 0.92, 1, z - 0.1, z + 1.5, '#8b8f92'); }

  // --- Le rideau de plastique noir, plissé : la lumière des néons y court en bas ---
  {
    const long = 6.2, g = new PlaneGeometry(long, 4.1, 124, 5), [p, uv] = [g.attributes.position, g.attributes.uv];
    for (let i = 0; i < p.count; i++) { const z = p.getX(i) + long / 2, y = p.getY(i) + 2.05, fold = Math.sin(z * 17 + Math.sin(z * 3.1) * 1.6); p.setXYZ(i, 4.42 + fold * 0.05, y, z); uv.setXY(i, z / 3.1, y / 4.1); }
    const c: number[] = []; for (let i = 0; i < p.count; i++) { const k = 1.5 + 0.35 * Math.sin(p.getZ(i) * 17 + 1); c.push(k, k, k * 1.06); }
    g.setAttribute('color', new BufferAttribute(new Float32Array(c), 3)); add(g, { map: cell('curtain') }); box(4.32, 4.38, 0, 0.07, 0, long, '#c4cbd4');
  }
  // --- À droite : le béton encore sec, le caillebotis, les tabourets, l'enceinte ---
  {
    const dry = sheet(192, 192, (c) => {
      c.drawImage(image, 192, 0, 192, 192, 0, 0, 192, 192);
      const d = c.getImageData(0, 0, 192, 192);
      for (let i = 0; i < 192 * 192; i++) { const [x, y] = [(i % 192) / 96 - 1, Math.floor(i / 192) / 96 - 1], a = Math.atan2(y, x), shore = 0.82 + 0.08 * Math.sin(a * 3 + 1) + 0.05 * Math.sin(a * 7) + 0.03 * Math.sin(a * 17), r = Math.pow(Math.abs(x) ** 3 + Math.abs(y) ** 3, 1 / 3); d.data[i * 4 + 3] = Math.max(0, Math.min(1, (shore - r) * 9)) * 255; }
      c.putImageData(d, 0, 0);
    });
    plane(undefined, [1.2, 0.006, 1], [3.3, 0, 0], [0, 0, 5], [3.3, 5], '#ffffff', { map: dry, transparent: true, depthWrite: false, color: new Color(2.6, 2.6, 2.6) });
    const grid = sheet(64, 64, (c) => { c.fillStyle = '#6f757a'; for (let i = 0; i < 64; i += 4) { c.fillRect(i, 0, 1, 64); c.fillRect(0, i, 64, 1); } });
    plane(undefined, [2.75, 0.07, 7], [2.35, 0, 0], [0, 0, 2.6], [1.2, 1.2], '#ffffff', { map: grid, alphaTest: 0.5 });
    for (const [a, b] of [[[2.75, 7], [5.1, 7]], [[2.75, 7], [2.75, 9.6]], [[2.75, 9.6], [5.1, 9.6]]] as [P, P][]) pipe([a[0], 0.07, a[1]], [b[0], 0.07, b[1]], 0.025, '#8b9196');
    const curl = new Mesh(new TorusGeometry(0.42, 0.03, 5, 20, Math.PI * 1.45).rotateX(Math.PI / 2).translate(3.4, 0.03, 8.1), new MeshBasicMaterial({ color: '#f4f8ff' })); solid.add(curl);
    const stool = (x: number, y: number, z: number) => { box(x, x + 0.46, y + 0.38, y + 0.45, z, z + 0.4, '#c9ccc9'); box(x, x + 0.07, y, y + 0.38, z, z + 0.4, '#b9bdba'); box(x + 0.39, x + 0.46, y, y + 0.38, z, z + 0.4, '#b9bdba'); };
    stool(3.75, 0.08, 8.9); stool(4.23, 0.08, 8.9); stool(4, 0.53, 8.9); stool(4.55, 0.08, 7.9);
    box(4.5, 4.95, 0.08, 0.85, 7.15, 7.55, '#0e0e10');
  }
  // --- Les lucarnes et leur lumière ---
  const lit = (x: number, z: number, w: number, d: number, tint: string, k: number, drop = 0.03) => { const m = new Mesh(new PlaneGeometry(w, d).rotateX(Math.PI / 2).translate(x, HIGH - drop, z), new MeshBasicMaterial({ color: new Color(tint).multiplyScalar(k), side: DoubleSide })); solid.add(m); return m; };
  lit(-1.2, 5.4, 1.1, 0.95, '#b98545', 0.5); lit(-1.2, 5.2, 0.9, 0.4, '#c99a58', 1, 0.06); lit(-0.7, 8.6, 0.95, 0.55, '#c08d4e', 0.5); lit(0, 12.3, 1.25, 0.95, '#7fb4ff', 1); lit(0, 12.3, 0.6, 0.7, '#f3fbff', 1.2, 0.06);
  // les deux hublots du fond, l'un éclairé d'orange
  for (const [x, z, color] of [[-1.4, 15.6, '#0a0b0c'], [1.8, 14.6, '#b06a38']] as [number, number, string][]) { solid.add(new Mesh(new CylinderGeometry(0.36, 0.36, 0.03, 16).translate(x, HIGH - 0.05, z), new MeshBasicMaterial({ color })), new Mesh(new TorusGeometry(0.38, 0.035, 5, 18).rotateX(Math.PI / 2).translate(x, HIGH - 0.05, z), new MeshBasicMaterial({ color: x > 0 ? '#5b3a26' : '#25282a' }))); }

  // --- Le sol : eau noire, passerelle et plate-forme. Elles laissent voir la salle à l'envers. ---
  const shape = (points: P[], hole?: P[]) => { const s = new Shape(points.map(([x, z]) => new Vector2(x, z))); if (hole) s.holes.push(new Path(hole.map(([x, z]) => new Vector2(x, z)))); return new ShapeGeometry(s).rotateX(Math.PI / 2); };
  const whole: P[] = [[1.1, 0], ...OUTER, [-1.1, 0]], dark = (deep: number, bright: number) => new ShaderMaterial({ // noir vu d'en haut, miroir au loin
    transparent: true, side: DoubleSide, uniforms: { deep: { value: deep }, bright: { value: bright } },
    vertexShader: 'varying vec3 at; void main() { vec4 p = modelViewMatrix * vec4(position, 1.); at = (modelMatrix * vec4(position, 1.)).xyz - cameraPosition; gl_Position = projectionMatrix * p; }',
    fragmentShader: 'varying vec3 at; uniform float deep, bright; void main() { float k = pow(1. - clamp(-normalize(at).y, 0., 1.), 3.); gl_FragColor = vec4(.004, .0045, .0058, mix(deep, bright, k)); }'
  });
  const lake = new Mesh(shape([[-WIDE, 0], [WIDE, 0], [WIDE, DEEP], [-WIDE, DEEP]], whole.map(([x, z]) => [x, Math.max(0.001, z)])), dark(0.93, 0.45)), deck = new Mesh(shape(whole, BASIN).translate(0, TOP, 0), dark(0.985, 0.62));
  lake.renderOrder = 1; deck.renderOrder = 2; wet.add(lake, deck);
  const side = (a: P, b: P, y0: number, y1: number, tint: string) => { const g = new PlaneGeometry(1, 1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.4), 1).translate(0.5, 0.5, 0), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const [u, v] = [p.getX(i), p.getY(i)]; p.setXYZ(i, a[0] + (b[0] - a[0]) * u, y0 + (y1 - y0) * v, a[1] + (b[1] - a[1]) * u); } const m = add(bake(g, tint), {}, wet); m.renderOrder = 3; };
  whole.forEach((a, i) => { if (i < whole.length - 1) side(a, whole[i + 1], 0, TOP - 0.01, '#4a4e52'); });
  BASIN.forEach((a, i) => side(a, BASIN[(i + 1) % BASIN.length], WATER, TOP, '#8a9096'));
  // les néons, et leur halo sur l'eau
  const halo = sheet(4, 32, (c) => { const g = c.createLinearGradient(0, 0, 0, 32); for (const [k, a] of [[0, 0], [0.3, 0.12], [0.5, 1], [0.7, 0.12], [1, 0]]) g.addColorStop(k, `rgba(214,230,255,${a})`); c.fillStyle = g; c.fillRect(0, 0, 4, 32); });
  for (const { a, b, force } of lines) {
    const long = Math.hypot(b[0] - a[0], b[2] - a[2]), turn = -Math.atan2(b[2] - a[2], b[0] - a[0]), place = new Matrix4().makeRotationY(turn).setPosition((a[0] + b[0]) / 2, a[1], (a[2] + b[2]) / 2);
    wet.add(new Mesh(new BoxGeometry(long, 0.025, 0.025).applyMatrix4(place), new MeshBasicMaterial({ color: '#f6faff', fog: false })));
    const glow = new Mesh(new PlaneGeometry(long, force === 1 ? 0.9 : 1.5).rotateX(-Math.PI / 2).applyMatrix4(place), new MeshBasicMaterial({ map: halo, transparent: true, opacity: 0.42 * force, blending: AdditiveBlending, depthWrite: false, side: DoubleSide }));
    glow.renderOrder = 6; wet.add(glow);
  }
  // l'eau du bassin : ronds autour du filet d'eau, mousse qui dérive, reflet du puits bleu, tache jaune
  const tide = new ShaderMaterial({
    transparent: true, side: DoubleSide, uniforms: { ...HAZE, time: { value: 0 }, drop: { value: new Vector2(STATUE.x - 0.36, STATUE.z) } },
    vertexShader: 'varying vec2 at; void main() { at = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec2 at; uniform float time, thick; uniform vec3 tone; uniform vec2 drop;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
      float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
      float cloud(vec2 p) { return noise(p) * .55 + noise(p * 2.1 + 7.) * .3 + noise(p * 4.3 + 3.) * .15; }
      void main() {
        vec2 q = at - drop; float r = length(q) + (noise(at * 3. + time * .25) - .5) * .35;
        vec2 e = vec2(abs(at.x) / 3.6, (at.y - 12.27) / 1.93);
        float rim = smoothstep(.35, 1.05, max(e.x * .72 + abs(e.y) * .62, max(e.x, abs(e.y))));
        float ring = (sin(r * 19. - time * 5.) * exp(-r * 1.3) + .6 * sin(r * 34. - time * 8.) * exp(-r * 1.7)) * (.35 + .9 * noise(at * 5. + time * .4));
        vec2 slide = at * vec2(1.1, 1.7) + vec2(time * .035, time * .02) + ring * .05;
        float foam = smoothstep(.55, .6, cloud(slide + cloud(slide * .7) * 1.6)) * smoothstep(.5, 1.5, r);
        float speck = step(.985, hash(floor((at + vec2(time * .02, 0.)) * 34.)));
        vec3 c = mix(vec3(.012, .016, .017), vec3(.075, .09, .12), rim * rim);
        c += vec3(.42, .5, .66) * foam * (.16 + .6 * rim) + vec3(.4, .5, .6) * speck * .25;
        c += vec3(.5, .62, .8) * max(0., ring) * (.2 + .35 * exp(-r));
        c += vec3(.3, .5, .68) * exp(-dot(at - vec2(.1, 12.), at - vec2(.1, 12.)) * 2.6) * (.55 + .45 * noise(at * 9. + time));
        c += vec3(.2, .18, .008) * smoothstep(.5, .62, cloud(at * 3.1 + 4.)) * exp(-dot(at - vec2(-.45, 11.35), at - vec2(-.45, 11.35)) * 3.);
        float veil = 1. - exp(-pow(distance(vec2(at.x, -at.y), cameraPosition.xz) * max(0., thick - .062), 2.)); // la fumée, en plus de la brume déjà peinte
        gl_FragColor = vec4(mix(c, tone, veil), mix(.8 + .2 * foam, 1., veil));
      }`
  });
  const pool = new Mesh(shape(BASIN).translate(0, WATER, 0), tide); pool.renderOrder = 4; wet.add(pool);
  moves.push((time, calm) => { tide.uniforms.time.value = calm ? 4 : time % 1000; });

  // --- La sculpture, dans son bassin ---
  const { group: statue, live: weep, gaze } = buildStatue(HIGH - WATER);
  statue.position.set(STATUE.x, WATER, STATUE.z);

  // --- Les verres soufflés : l'un sur la passerelle, l'autre dans l'eau noire, près du rideau ---
  const horn = buildGlass(), second = horn.clone();
  horn.position.set(GLASS.x, TOP + 0.09, GLASS.z); horn.rotation.y = Math.PI + 0.12; second.position.set(2.5, 0.09, 6.35); second.rotation.y = -Math.PI / 2 - 0.2; jewel.add(horn, second);
  const drowned = [horn, second].map((g) => { const twin = g.clone(); twin.position.y -= 0.18; twin.scale.y = -1; twin.traverse((m) => { m.renderOrder = 0; }); return twin; }); // leur reflet, sous la surface
  jewel.traverse((m) => { m.renderOrder = 5; });

  // --- L'entrée : deux pans de plastique noir ; l'un tombe droit, l'autre est noué par une chaîne. Derrière, la lumière verte des toilettes. ---
  {
    const g = new PlaneGeometry(1.5, 2.6, 1, 14).translate(0, TOP + 1.3, 0.05), p = g.attributes.position, c: number[] = [];
    for (let i = 0; i < p.count; i++) { const k = 0.012 + 0.2 * Math.exp(-(p.getY(i) - TOP) * 3.4); c.push(k * 0.16, k * 0.8, k * 0.4); }
    g.setAttribute('color', new BufferAttribute(new Float32Array(c), 3)); add(g);
    const tie = TOP + 1.05;
    for (const s of [-1, 1]) {
      const drape = new PlaneGeometry(1, 1, 56, 16), [q, shade] = [drape.attributes.position, [] as number[]], knot = s > 0, hold = 0.5;
      for (let i = 0; i < q.count; i++) {
        const [u, y] = [q.getX(i) + 0.5, TOP + (q.getY(i) + 0.5) * (HIGH - TOP)], near = !knot ? 0.3 + 0.03 * (HIGH - y) + 0.02 * Math.sin(y * 3) : y > tie ? 0.03 + hold * Math.pow(1 - (y - tie) / (HIGH - tie), 1.6) : hold + 0.05 * Math.sin((tie - y) * 2), far = !knot ? 2.3 : y > tie ? 1.75 - 0.75 * Math.pow(1 - (y - tie) / (HIGH - tie), 2.2) : 1 + 0.16 * (tie - y);
        const wave = knot ? u * 34 + Math.sin(u * 9) * 1.3 : u * 41 + Math.sin(u * 13) * 1.8, glint = Math.pow(0.5 + 0.5 * Math.sin(wave + 0.9), 26) * (0.25 + 0.75 * Math.abs(Math.sin(Math.floor(wave / 6.283 + 0.3) * 2.3 + s))) * (0.35 + 0.65 * Math.exp(-(((y - 1.5) / 0.9) ** 2)));
        q.setXYZ(i, s * (near + (far - near) * u), y, 0.2 + Math.sin(wave) * 0.05); shade.push(0.002 + glint * 0.2, 0.003 + glint * 0.22, 0.004 + glint * 0.28);
      }
      drape.setAttribute('color', new BufferAttribute(new Float32Array(shade), 3)); add(drape, { fog: false }); if (!knot) continue;
      // la chaîne qui le serre, et le bout qui pend
      const link = (x: number, y: number, z: number, turn: number, lean: number) => add(bake(new TorusGeometry(0.02, 0.007, 4, 8).scale(0.95, 1.7, 1).rotateY(turn).rotateZ(lean).translate(x, y, z).toNonIndexed(), '#dfe6ee'), { color: new Color(2.4, 2.4, 2.4) });
      for (let i = 0; i < 9; i++) link(s * (hold - 0.02 + i * 0.05), tie + 0.05 * Math.sin((i / 8) * Math.PI) * -1, 0.29, (i % 2) * 1.57, 1.57);
      for (let i = 0; i < 11; i++) link(s * (hold + 0.03), tie - 0.05 - i * 0.05, 0.3, (i % 2) * 1.57, 0);
    }
  }
  // l'enceinte noire posée au sol, contre le mur de gauche
  add(bake(new CylinderGeometry(0.3, 0.3, 0.34, 6).rotateX(Math.PI / 2).rotateY(1.2).translate(-4.55, 0.27, 7.4).toNonIndexed(), '#1a1c20'));

  // --- La salle à l'envers, sous l'eau ; et la sculpture dans son bassin ---
  const under = solid.clone(), twin = statue.clone();
  under.scale.y = -1; twin.scale.y = -1; 
  const plan = new Group(); plan.add(solid, wet, statue, jewel, under, twin, ...drowned); plan.scale.z = -1; scene.add(plan); // le plan regarde vers le fond, la caméra aussi
  // --- La vanne, derrière la sculpture, et l'eau qui monte ---
  const sky = new Group(); scene.add(sky);
  const flood = buildFlood({ scene: sky, plan, size: { wide: WIDE, deep: DEEP, high: HIGH }, well: { x: 0, z: 12.3 }, haze: HAZE, rust: (g, tint) => { const m = add(bake(g.toNonIndexed(), tint)); m.material.color.setScalar(2.2); return m; }, pipe, face: { x: STATUE.x - 0.5, z: STATUE.z - 1.05 } }), abyss = new Color('#0b3440');

  // --- Le puits de lumière et la brume, qui dérive ---
  const beam = sheet(32, 64, (c) => { const d = c.createImageData(32, 64); for (let i = 0; i < 2048; i++) { const [x, y] = [((i % 32) - 15.5) / 16, Math.floor(i / 32) / 64], k = (0.65 * Math.exp(-x * x * 26) + 0.45 * Math.exp(-x * x * 5)) * Math.pow(1 - y, 1.1) * Math.min(1, (1 - Math.abs(x)) * 4); d.data.set([150, 200, 255, k * 255], i * 4); } c.putImageData(d, 0, 0); });
  const ray = new MeshBasicMaterial({ map: beam, transparent: true, opacity: 0.5, blending: AdditiveBlending, depthWrite: false, side: DoubleSide, fog: false });
  for (const a of [0, Math.PI / 3, -Math.PI / 3]) { const m = new Mesh(new PlaneGeometry(2.4, 2.9).rotateY(a), ray); m.position.set(0, HIGH - 1.45, -12.3); m.renderOrder = 8; scene.add(m); }
  const mist = sheet(64, 64, (c) => { for (let i = 0; i < 46; i++) { const [x, y, r] = [chance(16, 48), chance(20, 44), chance(6, 16)], g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, 'rgba(138,166,226,0.11)'); g.addColorStop(1, 'rgba(190,208,232,0)'); c.fillStyle = g; c.fillRect(0, 0, 64, 64); } });
  const veils = [...Array(19)].map((_, i) => {
    const low = i < 10, s = new Sprite(new SpriteMaterial({ map: mist, transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false, fog: false }));
    s.scale.set(low ? chance(4, 6.5) : 5, low ? chance(1.1, 1.9) : 3, 1); s.renderOrder = 9; scene.add(s);
    return { s, x: chance(-4, 4), y: low ? chance(0.45, 1) : chance(2.4, 3.4), z: low ? chance(3, 15.5) : chance(9.5, 15), pace: chance(0.05, 0.13), at: chance(0, 9), thick: low ? 0.3 : 0.3 };
  });
  // --- La fumée, qui monte du sol avec le temps : des nappes autour de soi, qu'on traverse en marchant ---
  const cloud = sheet(64, 64, (c) => { for (let i = 0; i < 90; i++) { const k = i / 90, r = 4 + 7 * Math.sin(k * 3.1) + chance(0, 3), a = k * 7 + (i % 3) * 2.1 + chance(-0.3, 0.3), d = Math.min(30 - r, k * 21 + chance(0, 3)), [x, y] = [32 + Math.cos(a) * d, 32 + Math.sin(a) * d * 0.8], g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, 'rgba(255,255,255,0.15)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, 64, 64); } });
  const SPAN = 7, smoke = [...Array(30)].map((_, i) => {
    const s = new Sprite(new SpriteMaterial({ map: cloud, color: ['#8496a8', '#4a5866', '#64768a'][i % 3], transparent: true, opacity: 0, depthWrite: false, depthTest: false, fog: false })), size = chance(1.5, 3);
    s.scale.set(size * 1.35, size, 1); s.material.rotation = chance(0, 6.3); s.renderOrder = 10; s.visible = false; scene.add(s);
    return { s, spin: chance(-0.05, 0.05), roll: s.material.rotation, x: ((i % 6) + chance(0.2, 0.8)) * SPAN / 6, z: (Math.floor(i / 6) + chance(0.2, 0.8)) * SPAN / 5, y: chance(0.1, 2.5), at: ((i * 11) % 30) / 30, way: chance(0, 6.3) };
  });
  const haze = scene.fog as FogExp2, [blue, night, grey] = [haze.color.clone(), (scene.background as Color).clone(), new Color('#5d6e7e')];
  const soft = (from: number, to: number, x: number) => { const u = Math.min(1, Math.max(0, (x - from) / (to - from))); return u * u * (3 - 2 * u); };
  /** `age` : secondes passées dans la salle, sur 59. Discrète jusqu'à 29, elle épaissit de 30 à 50 ; ensuite l'image va au noir (`dusk`). */
  const live = (time: number, calm: boolean, me: { x: number; z: number; turn: number }, age: number, dt: number, eye: number) => {
    flood.live(time, dt, me, eye, calm); if (flood.time >= 0) age += (8 - age) * soft(0, 7, flood.time); // l'eau qui monte chasse la fumée
    const { under, level } = flood; SEA.value = Math.max(WATER, level); twin.position.y = 2 * SEA.value - WATER; twin.visible = !under; ray.color.setScalar(1 - 0.5 * under);
    const t = calm ? 3 : time, thick = 0.16 * soft(2, 29, age) + 0.84 * soft(28, 51, age);
    haze.density = 0.062 + 0.02 * soft(2, 29, age) + 0.23 * soft(28, 51, age);
    haze.color.copy(blue).lerp(grey, thick * 0.5); (scene.background as Color).copy(night).lerp(haze.color, thick);
    haze.density += (0.17 - haze.density) * under; haze.color.lerp(abyss, under); (scene.background as Color).lerp(abyss, under);
    HAZE.thick.value = haze.density; HAZE.tone.value.setRGB(0.035, 0.056, 0.083).lerp(haze.color, Math.max(thick, under));
    for (const p of smoke) {
      const wrap = (v: number, center: number) => ((((v - center) % SPAN) + SPAN * 1.5) % SPAN) - SPAN / 2, dx = wrap(p.x + t * 0.13 + Math.sin(t * 0.11 + p.way) * 0.5, me.x), dz = wrap(p.z + t * 0.07 + Math.cos(t * 0.09 + p.way) * 0.5, me.z), far = Math.hypot(dx, dz);
      const here = Math.min(1, Math.max(0, (thick * 1.5 - p.at * 0.5) * 1.1)) * Math.min(1, Math.max(0, (far - 0.35) / 0.9)) * Math.min(1, Math.max(0, (SPAN / 2 - Math.max(Math.abs(dx), Math.abs(dz))) / 0.8));
      p.s.visible = here > 0.01; p.s.material.opacity = here * 0.85 * (1 - under); p.s.material.rotation = p.roll + t * p.spin;
      p.s.position.set(me.x + dx, 0.3 + p.y * (0.25 + 0.75 * thick) + Math.sin(t * 0.25 + p.way) * 0.1, -(me.z + dz));
    }
    for (const move of moves) move(time, calm);
    weep(t, { x: me.x - STATUE.x, y: TOP + 1.6 - WATER, z: me.z - STATUE.z }, calm || age < 2); // le visage suit le visiteur, deux secondes après son arrivée
    ray.opacity = 0.46 + 0.05 * Math.sin(t * 0.7) + 0.03 * Math.sin(t * 1.9);
    for (const v of veils) { const x = v.x + Math.sin(t * v.pace + v.at) * 2.2, z = v.z + Math.cos(t * v.pace * 0.7 + v.at) * 1.2, far = Math.hypot(x - me.x, z - me.z); v.s.position.set(x, v.y + Math.sin(t * 0.2 + v.at) * 0.12, -z); v.s.material.opacity = v.thick * (flood.time < 0 ? 1 : (1 - under) * soft(0, 0.5, v.y - level)) * Math.min(1, Math.max(0, (far - 1.2) / 2.5)); }
  };
  return { scene, live, gaze, flood, head: { x: STATUE.x - 0.655, y: WATER + 2.4, z: STATUE.z }, dusk: (age: number) => { const dim = 1 - soft(50, 59, age) ** 1.5; return flood.time < 0 ? dim : (dim + (1 - dim) * soft(0, 3, flood.time)) * flood.light; } };
}
