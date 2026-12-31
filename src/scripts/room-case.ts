// L'étui à cigarettes en métal, sur l'étagère de la cabine qu'on nous ouvre (room-favour.ts). On l'ouvre (« Open ») et il reste ouvert sur l'étagère : six cigarettes en vrac sous une languette.
// On en prend une : il monte devant les yeux, elle glisse dehors et va aux lèvres, et il se repose.
import { BoxGeometry, type BufferGeometry, BufferAttribute, CanvasTexture, CatmullRomCurve3, Color, CylinderGeometry, DoubleSide, ExtrudeGeometry, Group, type Material, Matrix4, Mesh, MeshBasicMaterial, PlaneGeometry, SRGBColorSpace, Shape, ShapeGeometry, TubeGeometry, Vector3 } from 'three';
import { type Ring, grit, rod } from './room-smoke';
import type { Body, Noise } from './room-tasks';

type V = [number, number, number];
/** Largeur, profondeur, arrondi, et la hauteur du fond et du couvercle, en mètres. */
const W = 0.118, D = 0.09, ROUND = 0.009, BASE = 0.0115, LID = 0.0055, WIDE = 2.27;
export const CASE = { w: W, d: D, h: BASE + LID };
/** Les temps, en secondes : il arrive devant les yeux, la cigarette glisse, va à la bouche, et il se repose. */
const LIFT = 0.95, OUT = 1.75, LIPS = 2.5, DOWN = 3.4;
/** Les cigarettes, dans l'ordre où on les prend : où, de quel angle ; la première est posée par-dessus la languette. */
const LOOSE: { x: number; y: number; turn: number; over?: boolean }[] = [{ x: 0.004, y: -0.0205, turn: -0.33, over: true }, { x: 0.005, y: -0.0335, turn: 0 }, { x: 0.007, y: 0.0245, turn: -0.2 }, { x: -0.003, y: -0.0185, turn: -0.03 }, { x: 0.001, y: 0.0115, turn: -0.13 }, { x: 0.006, y: -0.0065, turn: 0.015 }];
const soft = (a: number, b: number, t: number) => { const k = Math.min(1, Math.max(0, (t - a) / (b - a))); return k * k * (3 - 2 * k); };

/** `at` : où il est posé ; `way` : vers où regarde celui qui le prend. */
export const buildCase = (group: Group, light: (at: V, normal: V) => V, shadow: Material, at: V, way: number, eye: number) => {
  // dans ce repère : x à droite, y vers le fond de l'étagère, z vers le haut
  const holder = new Group(), box = new Group(), lid = new Group(), l = light([at[0], at[1] + 0.03, at[2]], [0, 1, 0]).map((k) => Math.min(1.08, 0.42 + k * 0.62)); holder.matrixAutoUpdate = false; holder.visible = false; group.add(holder); holder.add(box, lid);
  const lay = new Matrix4().makeBasis(new Vector3(0, 0, -way), new Vector3(way, 0, 0), new Vector3(0, 1, 0)).setPosition(...at);
  /** Du métal : clair vers la lumière, sombre sur les côtés ; `shine` : un reflet. */
  const metal = (into: Group, g: BufferGeometry, tint: string, shine = 0, map?: CanvasTexture) => {
    const n = g.attributes.normal, p = g.attributes.position, c: number[] = [], base = new Color(tint).toArray();
    for (let i = 0; i < n.count; i++) { const up = Math.abs(n.getZ(i)), k = 0.5 + 0.42 * up - 0.12 * n.getY(i) + shine * Math.max(0, n.getZ(i) * 0.8 - n.getY(i) * 0.55) ** 6 + 0.05 * Math.sin(p.getX(i) * 160 + p.getY(i) * 90); c.push(...base.map((v, j) => v * l[j] * k)); }
    g.setAttribute('color', new BufferAttribute(new Float32Array(c), 3)); const m = new Mesh(g, new MeshBasicMaterial({ vertexColors: true, side: DoubleSide, map: map ?? null })); into.add(m); return m;
  };
  const outline = (inset: number) => { const s = new Shape(), w = W / 2 - inset, d = D / 2 - inset, r = Math.max(0.001, ROUND - inset); s.moveTo(-w + r, -d); s.lineTo(w - r, -d); s.absarc(w - r, -d + r, r, -Math.PI / 2, 0, false); s.lineTo(w, d - r); s.absarc(w - r, d - r, r, 0, Math.PI / 2, false); s.lineTo(-w + r, d); s.absarc(-w + r, d - r, r, Math.PI / 2, Math.PI, false); s.lineTo(-w, -d + r); s.absarc(-w + r, -d + r, r, Math.PI, Math.PI * 1.5, false); return s; };
  // le métal usé : des taches, des rayures, un bord noirci
  const worn = (seed: number, pale: number, rough = 0.75) => {
    const [w, h] = [96, 74], board = Object.assign(document.createElement('canvas'), { width: w, height: h }), pen = board.getContext('2d')!, image = pen.createImageData(w, h);
    const noise = (x: number, y: number) => { const i = Math.floor(x), j = Math.floor(y), u = soft(0, 1, x - i), v = soft(0, 1, y - j), q = (a: number, b: number) => grit(a * 7.13 + b * 31.7 + seed); return (q(i, j) * (1 - u) + q(i + 1, j) * u) * (1 - v) + (q(i, j + 1) * (1 - u) + q(i + 1, j + 1) * u) * v; };
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const edge = Math.min(x, y, w - 1 - x, h - 1 - y), blot = noise(x / 17, y / 17) * 0.55 + noise(x / 7, y / 7) * 0.28 + noise(x / 2.4, y / 2.4) * 0.17, k = (pale + (blot - 0.5) * rough) * (0.5 + 0.5 * soft(0, 9, edge + 5 * noise(x / 5, y / 5))) + (grit(x * 3.1 + y * 17.9 + seed) > 0.985 ? 0.16 : 0), rust = Math.max(0, noise(x / 9 + 40, y / 9) - 0.68) * 0.7;
      image.data.set([k + rust * 0.4, k * 0.975 + rust * 0.12, k * 0.91 - rust * 0.1, 1].map((v) => Math.max(0, Math.min(255, v * 255))), (y * w + x) * 4);
    }
    pen.putImageData(image, 0, 0); const t = new CanvasTexture(board); t.colorSpace = SRGBColorSpace; return t;
  };
  const sheet = (inset: number) => { const g = new ShapeGeometry(outline(inset), 5), p = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / W + 0.5, p.getY(i) / D + 0.5); return g; };
  const skirt = (h: number) => new ExtrudeGeometry(outline(0), { depth: h, bevelEnabled: false, curveSegments: 5 });
  const rim = (z: number) => new TubeGeometry(new CatmullRomCurve3(outline(0.0004).getSpacedPoints(60).slice(0, -1).map((p) => new Vector3(p.x, p.y, z)), true), 90, 0.0017, 6, true);
  const walls = (into: Group, h: number, from: number) => { const g = skirt(h).toNonIndexed(), p = g.attributes.position, n = g.attributes.normal, keep: number[] = [], turned: number[] = []; for (let i = 0; i < p.count; i += 3) if (Math.abs(n.getZ(i)) < 0.5) for (let k = 0; k < 3; k++) { keep.push(p.getX(i + k), p.getY(i + k), p.getZ(i + k) + from); turned.push(n.getX(i + k), n.getY(i + k), n.getZ(i + k)); } g.deleteAttribute('uv'); g.clearGroups(); g.setAttribute('position', new BufferAttribute(new Float32Array(keep), 3)); g.setAttribute('normal', new BufferAttribute(new Float32Array(turned), 3)); metal(into, g, '#8b8d90', 0.2); };

  // --- Le fond ---
  metal(box, sheet(0), '#6d6e70'); metal(box, sheet(0.001).translate(0, 0, 0.0012), '#7d7a74', 0, worn(3, 0.62)); walls(box, BASE, 0); metal(box, rim(BASE), '#c3c7cb', 0.55); metal(box, rim(0.001), '#8f9295', 0.2);
  // --- Le couvercle, articulé au fond ; dans son repère, le métal va vers -y quand il est fermé ---
  lid.position.set(0, D / 2 + 0.0012, BASE + 0.0006); const inside = new Group(); inside.position.set(0, -D / 2 - 0.0012, 0); lid.add(inside);
  metal(inside, sheet(0).translate(0, 0, LID), '#a3a3a0', 0.1, worn(11, 0.84, 0.45)); metal(inside, sheet(0.001).translate(0, 0, LID - 0.0009), '#b9b7b0', 0, worn(29, 0.84, 0.42)); walls(inside, LID, 0); metal(inside, rim(0.0004), '#c3c7cb', 0.55); metal(inside, rim(LID), '#a9adb0', 0.3);
  metal(inside, new BoxGeometry(0.018, 0.0022, 0.0034).translate(0, -D / 2 - 0.0012, 0.0012), '#c9cdd0', 0.4); // le fermoir
  for (let i = 0; i < 9; i++) metal(box, new CylinderGeometry(0.0015, 0.0015, 0.0078, 7).rotateZ(Math.PI / 2).translate((i - 4) * 0.0084, D / 2 + 0.0014, BASE + 0.0004), i % 2 ? '#8b8e91' : '#c6cacd', 0.4); // la charnière
  // --- La languette sombre, en pointe, avec ses deux nervures ---
  const strap = new Shape(), half = 0.0082, tail = -0.034; strap.moveTo(-half, D / 2); strap.lineTo(half, D / 2); strap.lineTo(half, tail + 0.0035); strap.lineTo(0, tail - 0.0025); strap.lineTo(-half, tail + 0.0035); strap.closePath();
  metal(box, new ExtrudeGeometry(strap, { depth: 0.0008, bevelEnabled: false }).translate(0, 0, BASE - 0.0002), '#4a4748', 0.25);
  for (const s of [-1, 1]) metal(box, new CylinderGeometry(0.0011, 0.0011, 0.068, 6).translate(s * 0.0052, 0.0045, BASE + 0.0007), '#8d8a8b', 0.6);
  // --- Les cigarettes, leurs ombres, et des brins de tabac ---
  const L = 0.098, R = 0.0043, seam = (x: number, tint: string, r = R): Ring => ({ at: x, r, tint }), dusk = (into: Group, w: number, h: number, x: number, y: number, z: number, turn: number) => { const m = new Mesh(new PlaneGeometry(w, h), shadow); m.position.set(x, y, z); m.rotation.z = turn; into.add(m); return m; };
  const loose = LOOSE.map(({ x, y, turn, over }, n) => {
    const filter = Array.from({ length: 7 }, (_, i) => seam(-L / 2 + 0.0003 + i * 0.0036, ['#c98a4a', '#bd7a3b', '#cf9355'][(i + n) % 3]));
    const one = rod([seam(-L / 2, '#dcc7a2', 0), seam(-L / 2, '#dcc7a2', R * 0.93), ...filter, seam(-L / 2 + 0.0222, '#8a5a24'), seam(-L / 2 + 0.0228, '#e3bd66'), seam(-L / 2 + 0.0238, '#e3bd66'), seam(-L / 2 + 0.024, '#fbfaf5'), seam(-L / 2 + 0.031, '#fbfaf5'), seam(-L / 2 + 0.0312, '#efeadb'), ...[0.4, 0.55, 0.7, 0.85].map((u, i) => seam((u - 0.5) * L, i % 2 ? '#efeadb' : '#e4decd')), seam(L / 2, '#efeadb'), seam(L / 2, '#8a4a2a', R * 0.94), seam(L / 2 - 0.0004, '#a9683a', 0)], l, 10);
    one.rotation.x = Math.PI / 2; const body = new Group(), z = over ? BASE + 0.0062 : 0.0012 + R + 0.0003; body.add(one); body.position.set(x, y, z); body.rotation.z = turn; box.add(body);
    const under = [dusk(box, L * 1.12, R * 4.6, x + 0.001, y - 0.002, over ? BASE + 0.0016 : 0.0018, turn)]; under[0].renderOrder = over ? 2 : 1;
    return { body, under, x, y, z, turn, over };
  });
  for (let i = 0; i < 22; i++) { const m = new Mesh(new PlaneGeometry(0.0012 + grit(i) * 0.0016, 0.0006), new MeshBasicMaterial({ color: ['#a5562a', '#c47a3e', '#7c3f20'][i % 3], side: DoubleSide })); m.position.set(0.026 + grit(i + 20) * 0.029, (grit(i + 40) - 0.42) * D * 0.8, 0.0021); m.rotation.z = grit(i + 60) * 6; box.add(m); }
  const under = new Mesh(new PlaneGeometry(D * 1.55, W * 1.5).rotateX(-Math.PI / 2), shadow); under.position.set(at[0], at[1] + 0.0006, at[2]); under.visible = false; group.add(under);

  let t = -1, count = 0, wide = 0, sprung = false; const goal = new Vector3(), held = new Matrix4();
  const self = {
    noise: (() => {}) as (what: Noise, loud?: number) => void,
    /** La cigarette est aux lèvres, à allumer. */
    lips: (() => {}) as (me: Body) => void,
    show: () => { holder.visible = under.visible = true; holder.matrix.copy(lay); },
    /** Le ressort lâche : il s'ouvre. */
    spring: () => { if (!sprung) { sprung = true; self.noise('lock', 0.35); } },
    /** Encore fermé. */
    get shut() { return holder.visible && !sprung; },
    get ready() { return wide >= 1 && t < 0 && count < loose.length; },
    get busy() { return t >= 0 && t < DOWN; },
    get count() { return count; },
    take: (me: Body, low = 0) => {
      t = 0; self.noise('tap', 0.14);
      const [a, b] = [Math.sin(me.turn), Math.cos(me.turn)]; goal.set(me.x + a * 0.25, eye - low - 0.065 + 0.25 * Math.tan(Math.max(-0.7, Math.min(0.3, me.tilt))), me.z + b * 0.25);
      held.makeBasis(new Vector3(b, 0, -a), new Vector3(a * 0.62, 0.785, b * 0.62), new Vector3(-a * 0.785, 0.62, -b * 0.785)); // penché vers les yeux
    },
    live: (dt: number, me: Body, calm: boolean) => {
      if (sprung && wide < 1) wide = Math.min(1, wide + dt / (calm ? 0.01 : 0.55));
      { const u = wide, k = 1 - (1 - u) ** 3 + 0.09 * Math.sin(Math.PI * Math.min(1, u * 1.6)) * u * (1 - u) * 4; lid.rotation.x = -WIDE * k; if (u < 1 || !count) loose[0].body.position.z = BASE + 0.0004 + (loose[0].z - BASE - 0.0004) * soft(0.1, 0.5, u); } // fermé, le couvercle la tient à plat
      if (t < 0) return;
      const was = t, passed = (s: number) => was < s && t >= s; t += dt;
      const up = calm ? (t > 0.15 && t < LIPS + 0.2 ? 1 : 0) : soft(0, LIFT, t) * (1 - soft(LIPS, DOWN, t));
      // entre l'étagère et les yeux : on mêle les deux poses
      const m = holder.matrix.elements, a = lay.elements, b = held.elements; for (let i = 0; i < 12; i++) m[i] = a[i] + (b[i] - a[i]) * up;
      for (const i of [0, 4, 8]) { const n = Math.hypot(m[i], m[i + 1], m[i + 2]) || 1; m[i] /= n; m[i + 1] /= n; m[i + 2] /= n; }
      m[12] = at[0] + (goal.x - at[0]) * up; m[13] = at[1] + (goal.y - at[1]) * up + Math.sin(Math.PI * up) * 0.03; m[14] = at[2] + (goal.z - at[2]) * up; holder.matrixWorldNeedsUpdate = true; under.visible = up < 0.04;
      const one = loose[count]; if (passed(LIFT)) self.noise('paper', 0.22);
      if (one && t < LIPS) { // elle glisse dans sa longueur, se dégage, puis tourne et vient aux lèvres
        const u = calm ? 0 : soft(LIFT, OUT, t), k = calm ? 0 : soft(OUT - 0.2, LIPS, t), slide = (one.over ? 0.012 : 0.07) * u, rise = (one.over ? 0.03 : 0.022) * soft(LIFT + 0.35, OUT, t) * (calm ? 0 : 1);
        const x = one.x - Math.cos(one.turn) * slide, y = one.y - Math.sin(one.turn) * slide, z = one.z + rise;
        one.body.position.set(x + (0.012 - x) * k, y + (-0.19 - y) * k, z + (0.115 - z) * k + Math.sin(Math.PI * k) * 0.02); one.body.rotation.set(-0.45 * k, 0, one.turn + (Math.PI / 2 - one.turn) * k);
        for (const s of one.under) s.visible = u < 0.3;
      }
      if (one && passed(LIPS)) { one.body.visible = false; for (const s of one.under) s.visible = false; count++; self.lips(me); }
      if (t >= DOWN) { t = -1; holder.matrix.copy(lay); holder.matrixWorldNeedsUpdate = true; under.visible = true; self.noise('tap', 0.14); }
    }
  };
  return self;
};
