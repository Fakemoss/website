// Le paquet de cigarettes, sous le deuxième papier (room-visit.ts) : posé à plat sur l'étagère. On le prend, le couvercle s'ouvre, une cigarette en sort et va aux lèvres, et il se repose.
import { BoxGeometry, type BufferGeometry, CylinderGeometry, DoubleSide, Group, type Material, Matrix4, Mesh, MeshBasicMaterial, PlaneGeometry, SRGBColorSpace, TextureLoader, Vector3 } from 'three';
import picture from '../assets/room/pack.png?url';
import { type Ring, rod } from './room-smoke';
import type { Body, Noise } from './room-tasks';

type V = [number, number, number];
/** Largeur, hauteur, épaisseur, et la part du couvercle. */
const W = 0.075, H = 0.12, T = 0.03, LID = 0.31, PAPER = 0.0006;
export const THICK = T;
/** Les temps, en secondes : il arrive devant les yeux, s'ouvre, la cigarette sort, va à la bouche, et il se repose. */
const LIFT = 0.9, OPEN = 1.35, OUT = 1.95, LIPS = 2.6, DOWN = 3.5;
const soft = (a: number, b: number, t: number) => { const k = Math.min(1, Math.max(0, (t - a) / (b - a))); return k * k * (3 - 2 * k); };

/** `at` : où il est posé ; `way` : vers où regarde celui qui le prend. */
export const buildPack = (group: Group, light: (at: V, normal: V) => V, shadow: Material, at: V, way: number, eye: number) => {
  const art = new TextureLoader().load(picture); art.colorSpace = SRGBColorSpace; art.anisotropy = 4;
  // dans ce repère : x à droite, y vers le haut du paquet, z vers celui qui le regarde
  const holder = new Group(), pack = new Group(), lid = new Group(), l = light([at[0], at[1] + 0.03, at[2]], [0, 1, 0]); holder.matrixAutoUpdate = false; holder.visible = false; group.add(holder); holder.add(pack); pack.add(lid);
  const lay = new Matrix4().makeBasis(new Vector3(0, 0, -way), new Vector3(way, 0, 0), new Vector3(0, 1, 0)).setPosition(...at);
  const shades = l.map((k) => Math.min(1.06, 0.42 + k * 0.62)), tinted = (color: string, k = 1) => { const m = new MeshBasicMaterial({ color, side: DoubleSide }); m.color.r *= shades[0] * k; m.color.g *= shades[1] * k; m.color.b *= shades[2] * k; return m; };
  const card = '#4a4836', sides = tinted(card, 0.62), ends = tinted(card, 0.8), front = tinted('#ffffff'), foil = tinted('#c9cbc6', 0.82), dark = tinted('#23241c'); front.map = art;
  const part = (into: Group, g: BufferGeometry, m: Material | Material[], x = 0, y = 0, z = 0) => { const mesh = new Mesh(g, m); mesh.position.set(x, y, z); into.add(mesh); return mesh; };
  const cut = H * (0.5 - LID), low = H * (1 - LID), high = H * LID;
  const face = (h: number, from: number, to: number) => { const g = new PlaneGeometry(W, h), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, from + (to - from) * uv.getY(i)); return g; };
  // le bas : quatre côtés et le fond, ouvert en haut
  part(pack, face(low, 0, 1 - LID), front, 0, cut - low / 2, T / 2); part(pack, new PlaneGeometry(W, low), sides, 0, cut - low / 2, -T / 2); part(pack, new PlaneGeometry(W, T).rotateX(Math.PI / 2), ends, 0, -H / 2, 0);
  for (const s of [-1, 1]) part(pack, new PlaneGeometry(T, low).rotateY(Math.PI / 2), sides, (s * W) / 2, cut - low / 2, 0);
  // l'intérieur : la collerette blanche, le papier d'argent, et les filtres
  part(pack, new BoxGeometry(W - 0.004, 0.05, T - 0.003), [foil, foil, dark, foil, foil, foil], 0, cut - 0.012, 0);
  const ends3 = tinted('#d0935a'), deep = tinted('#9c6530'), cork = tinted('#e0c49a'), R = 0.0048, filters: Mesh[] = [];
  for (const [row, n, z] of [[0, 7, 0.0075], [1, 6, 0], [2, 7, -0.0075]]) for (let i = 0; i < n; i++) filters.push(part(pack, new CylinderGeometry(R, R, 0.02, 8), [(i + row) % 2 ? ends3 : deep, cork, cork], (i - (n - 1) / 2) * 0.01, cut + 0.0195 + (row === 1 ? 0.001 : 0), z));
  // le couvercle, articulé derrière
  lid.position.set(0, cut, -T / 2);
  part(lid, face(high, 1 - LID, 1), front, 0, high / 2, T + PAPER); part(lid, new PlaneGeometry(W, high), sides, 0, high / 2, -PAPER); part(lid, new PlaneGeometry(W, T).rotateX(Math.PI / 2), ends, 0, high, T / 2);
  for (const s of [-1, 1]) part(lid, new PlaneGeometry(T, high).rotateY(Math.PI / 2), sides, s * (W / 2 + PAPER), high / 2, T / 2);
  part(lid, new PlaneGeometry(W - 0.002, high - 0.002), foil, 0, high / 2, PAPER); part(lid, new PlaneGeometry(W - 0.002, high - 0.002), foil, 0, high / 2, T - PAPER);
  const under = new Mesh(new PlaneGeometry(H * 1.5, W * 1.7).rotateX(-Math.PI / 2), shadow); under.position.set(at[0], at[1] - T / 2 + 0.001, at[2]); under.visible = false; group.add(under);
  // celle qui sort
  const L = 0.105, seam = (y: number, tint: string, r = R): Ring => ({ at: y, r, tint }), fresh = rod([seam(-L / 2, '#a98f62', 0), seam(-L / 2 + 0.0002, '#a98f62'), seam(-L / 2 + 0.0004, '#efece2'), seam(0, '#f3f1e8'), seam(L / 2 - 0.031, '#efece2'), seam(L / 2 - 0.0308, '#d9b45a'), seam(L / 2 - 0.029, '#d9b45a'), seam(L / 2 - 0.0288, '#c98a4a'), seam(L / 2 - 0.014, '#bd7a3b'), seam(L / 2 - 0.0002, '#c98a4a'), seam(L / 2, '#e0c49a', R * 0.9), seam(L / 2, '#e0c49a', 0)], l, 10);
  fresh.rotation.z = Math.PI / 2; const taken = new Group(); taken.add(fresh); taken.visible = false; holder.add(taken);

  let t = -1, count = 0; const goal = new Vector3(), lit = new Matrix4();
  const self = {
    noise: (() => {}) as (what: Noise, loud?: number) => void,
    /** La cigarette est aux lèvres, à allumer. */
    lips: (() => {}) as (me: Body) => void,
    show: () => { holder.visible = under.visible = true; holder.matrix.copy(lay); },
    get shown() { return holder.visible; },
    get busy() { return t >= 0 && t < DOWN; },
    get count() { return count; },
    take: (me: Body, low = 0) => {
      t = 0; self.noise('paper', 0.35);
      const a = me.turn; goal.set(me.x + Math.sin(a) * 0.29, eye - low - 0.09, me.z + Math.cos(a) * 0.29);
      lit.makeBasis(new Vector3(Math.cos(a), 0, -Math.sin(a)), new Vector3(Math.sin(a) * 0.2, 0.98, Math.cos(a) * 0.2), new Vector3(-Math.sin(a) * 0.98, 0.2, -Math.cos(a) * 0.98)); // debout devant les yeux, à peine renversé
    },
    live: (dt: number, me: Body, calm: boolean) => {
      if (t < 0) return;
      const was = t, passed = (s: number) => was < s && t >= s; t += dt;
      const up = calm ? (t > 0.15 && t < LIPS + 0.2 ? 1 : 0) : soft(0, LIFT, t) * (1 - soft(LIPS - 0.05, DOWN, t)), open = calm ? (t > LIFT && t < LIPS ? 1 : 0) : soft(LIFT, OPEN, t) * (1 - soft(OUT + 0.15, LIPS + 0.1, t));
      // entre l'étagère et les yeux : on mêle les deux poses
      const m = holder.matrix.elements, a = lay.elements, b = lit.elements; for (let i = 0; i < 12; i++) m[i] = a[i] + (b[i] - a[i]) * up;
      for (const i of [0, 4, 8]) { const n = Math.hypot(m[i], m[i + 1], m[i + 2]) || 1; m[i] /= n; m[i + 1] /= n; m[i + 2] /= n; }
      m[12] = at[0] + (goal.x - at[0]) * up; m[13] = at[1] + (goal.y - at[1]) * up + Math.sin(Math.PI * up) * 0.03; m[14] = at[2] + (goal.z - at[2]) * up; holder.matrixWorldNeedsUpdate = true; under.visible = up < 0.04;
      lid.rotation.x = -open * 1.9;
      if (passed(LIFT + 0.08)) self.noise('tap', 0.16);
      if (passed(OPEN)) { taken.visible = true; const one = filters[(3 + count * 5) % filters.length]; one.visible = false; taken.position.x = one.position.x; count++; self.noise('paper', 0.2); }
      if (taken.visible) { const u = calm ? (t > OUT ? 1 : 0) : soft(OPEN, OUT, t), k = calm ? 0 : soft(OUT - 0.08, LIPS, t); taken.position.set(taken.position.x * (1 - k * 0.1), cut - L / 2 + 0.03 + u * 0.075 - k * 0.2, 0.0075 + k * 0.3); taken.rotation.x = k * 1.25; }
      if (passed(LIPS)) { taken.visible = false; self.lips(me); }
      if (passed(LIPS + 0.1)) self.noise('tap', 0.12);
      if (t >= DOWN) { t = -1; holder.matrix.copy(lay); holder.matrixWorldNeedsUpdate = true; under.visible = true; lid.rotation.x = 0; }
    }
  };
  return self;
};
