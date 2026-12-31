// Derrière la porte au portrait : une chambre froide carrelée, des jambons, et un vieux majordome qui attend, de dos. La porte ouverte, il se retourne et suit le visiteur partout, son plateau à la main, à petits pas.
// Sur le plateau, des lignes comme celle du téléphone : « Take » en prend une, et la vue se trouble. On peut le semer, ou l'enfermer dans sa chambre froide en refermant la porte.
// Il marche là où le visiteur est passé (`trail`), en coupant quand la voie est libre ; il ne bloque jamais le passage.
import { AdditiveBlending, BoxGeometry, BufferAttribute, BufferGeometry, CanvasTexture, Color, CylinderGeometry, DoubleSide, Group, Matrix4, Mesh, MeshBasicMaterial, NearestFilter, PlaneGeometry, RepeatWrapping, SphereGeometry, Sprite, SpriteMaterial, SRGBColorSpace, type Texture, Vector3 } from 'three';
import type { Door } from './room-build';
import type { Body, Noise, Spot } from './room-tasks';
import { AISLE, COLD } from './room-map';

type V = [number, number, number];
interface Kit { group: Group; light: (at: V, normal: V) => V; line: Texture; door: Door }
const grit = (n: number) => { const v = Math.sin(n * 91.7) * 4375.5; return v - Math.floor(v); };
const bend = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** Le pas du majordome, en mètres par seconde (le visiteur : 1,55), un peu plus vite quand il est loin ; à quelle distance il s'arrête ; de combien il tourne, en radians par seconde. */
const PACE = 0.95, HURRY = 1.3, STOP = 1.3, SPIN = 2.4;
/** Une fois la porte ouverte : le temps qu'il met à se retourner. */
const NOTICE = 0.9, FACE = 2.4;
/** Une bombe à eau sur lui, en secondes : il reste figé, baisse les yeux, vide son plateau, nous regarde, secoue la tête et soupire. Puis combien de temps il goutte. */
const SOAK = { still: 1.5, look: 1.7, tip: 3, up: 4.6, shake: 5.4, end: 7.6 }, DRIP = 34;
/** Il repart regarnir son plateau au froid : son pas, puis le temps d'une ligne. */
const SULK = 1.2, REFILL = 0.75;
/** Où il attend, et combien de lignes il porte. */
const HOME = { x: 1.02, z: COLD.to - 0.55, turn: 0 }, LINES = 5;

export const buildButler = ({ group, light, line, door }: Kit) => {
  const { left, right, from, to, high } = COLD, lamp: V = [(left + right) / 2, high - 0.08, (from + to) / 2 - 0.1];
  /** La lumière du néon froid, dans la chambre. */
  const frost = (p: V, n: V): V => {
    const d = lamp.map((v, i) => v - p[i]), far = Math.hypot(...d), facing = Math.max(0, (d[0] * n[0] + d[1] * n[1] + d[2] * n[2]) / far), k = 0.3 + (1.5 * (0.25 + 0.75 * facing)) / (1 + far * far * 0.42);
    return [0.86 * k, 1.0 * k, 1.06 * k];
  };
  const cold = new Group(); group.add(cold);
  const pixels = (w: number, h: number, paint: (x: number, y: number) => V) => {
    const board = Object.assign(document.createElement('canvas'), { width: w, height: h }), pen = board.getContext('2d')!, image = pen.createImageData(w, h);
    for (let i = 0; i < w * h; i++) image.data.set([...paint(i % w, Math.floor(i / w)), 255], i * 4);
    pen.putImageData(image, 0, 0); return Object.assign(new CanvasTexture(board), { magFilter: NearestFilter, wrapS: RepeatWrapping, wrapT: RepeatWrapping, colorSpace: SRGBColorSpace });
  };
  const mixed = (a: V, b: V, k: number) => a.map((v, i) => v + (b[i] - v) * k) as V;
  // --- Les murs : un petit carreau bleu-vert, chacun d'un ton différent, un joint sable ; le sol en damier, usé ---
  const tiles = pixels(96, 96, (x, y) => {
    const [a, b, i, j] = [x % 16, y % 16, Math.floor(x / 16), Math.floor(y / 16)], n = grit(i * 7 + j * 31), speck = grit(x * 3 + y * 101) - 0.5;
    if (!a || !b) return mixed([176, 168, 128], [128, 126, 98], grit(x + y * 13));
    const lit = a === 1 || b === 1 ? 20 : a === 15 || b === 15 ? -20 : 0, k = 0.8 + n * 0.32; return [78 * k + lit + speck * 14, 132 * k + lit + speck * 16, 142 * k + lit + speck * 16];
  });
  const checks = pixels(64, 64, (x, y) => { const white = (x < 32) === (y < 32), n = grit(x * 5 + y * 77), wear = grit(Math.floor(x / 5) * 3 + Math.floor(y / 5) * 19) > 0.8 ? 0.84 : 1; return x % 32 === 0 || y % 32 === 0 ? [70, 74, 70] : (white ? [206, 208, 196] : [38, 42, 42]).map((v) => (v + n * 12) * wear) as V; });
  const face = (map: Texture | null, w: number, h: number, scale: number, place: (g: PlaneGeometry) => void, n: V, tint = '#ffffff') => {
    const g = new PlaneGeometry(w, h, Math.ceil(w / 0.3), Math.ceil(h / 0.3)), uv = g.attributes.uv, c: number[] = [], t = new Color(tint); for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * w) / scale, (uv.getY(i) * h) / scale);
    place(g); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const l = frost([p.getX(i), p.getY(i), p.getZ(i)], n), dim = 0.7 + 0.3 * Math.min(1, p.getY(i) / 0.5 + (n[1] ? 1 : 0)); c.push(t.r * l[0] * dim, t.g * l[1] * dim, t.b * l[2] * dim); }
    g.setAttribute('color', new BufferAttribute(new Float32Array(c), 3)); cold.add(new Mesh(g, new MeshBasicMaterial({ map, vertexColors: true, side: DoubleSide })));
  };
  const deep = to - from, wide = right - left, [cx, cz] = [(left + right) / 2, (from + to) / 2];
  face(tiles, deep, high, 0.9, (g) => g.rotateY(Math.PI / 2).translate(left, high / 2, cz), [1, 0, 0]); face(tiles, deep, high, 0.9, (g) => g.rotateY(-Math.PI / 2).translate(right, high / 2, cz), [-1, 0, 0]);
  face(tiles, wide, high, 0.9, (g) => g.translate(cx, high / 2, to), [0, 0, -1]); face(null, wide, deep, 1, (g) => g.rotateX(Math.PI / 2).translate(cx, high, cz), [0, -1, 0], '#8fa3a3');
  face(checks, wide, deep + 0.14, 0.72, (g) => g.rotateX(-Math.PI / 2).translate(cx, 0.006, cz - 0.07), [0, 1, 0]);
  const [d0, d1] = [door.x, door.x + door.width]; // le mur de la porte, vu de dedans
  for (const [a, b, y0, y1] of [[left, d0, 0, high], [d1, right, 0, high], [d0, d1, 2.12, high]]) face(tiles, b - a, y1 - y0, 0.9, (g) => g.translate((a + b) / 2, (y0 + y1) / 2, from + 0.004), [0, 0, 1]);

  /** Assemble des volumes en une seule forme : la teinte de chaque point, puis son modelé. */
  const forge = (shade: (p: V, n: V) => V) => {
    const p: number[] = [], c: number[] = [];
    const add = (g: BufferGeometry, m: Matrix4 | undefined, tint: string | ((p: V, n: V) => string)) => {
      const flat = g.index ? g.toNonIndexed() : g; if (m) flat.applyMatrix4(m); const at = flat.attributes.position.array, n = flat.attributes.normal.array;
      for (let i = 0; i < at.length; i += 3) { const q: V = [at[i], at[i + 1], at[i + 2]], up: V = [n[i], n[i + 1], n[i + 2]], l = shade(q, up); p.push(...q); c.push(...new Color(typeof tint === 'string' ? tint : tint(q, up)).toArray().map((v, k) => v * l[k])); }
    };
    const mesh = (material = new MeshBasicMaterial({ vertexColors: true, side: DoubleSide })) => { const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(p), 3)); g.setAttribute('color', new BufferAttribute(new Float32Array(c), 3)); return new Mesh(g, material); };
    return { add, mesh };
  };
  /** Un volume en tranches le long de y : hauteur, centre x et z, demi-largeur, demi-profondeur. */
  const loft = (rings: [number, number, number, number, number][], sides = 10) => {
    const g = new BufferGeometry(), p: number[] = [], index: number[] = [];
    for (const [y, x, z, a, b] of rings) for (let k = 0; k <= sides; k++) { const t = (k / sides) * Math.PI * 2; p.push(x + Math.sin(t) * a, y, z + Math.cos(t) * b); }
    for (let i = 0; i + 1 < rings.length; i++) for (let k = 0; k < sides; k++) { const a = i * (sides + 1) + k, b = a + sides + 1; index.push(a, a + 1, b, a + 1, b + 1, b); }
    g.setAttribute('position', new BufferAttribute(new Float32Array(p), 3)); g.setIndex(index); g.computeVertexNormals();
    if (rings[0][0] > rings[rings.length - 1][0]) { const n = g.attributes.normal; for (let i = 0; i < n.count; i++) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i)); }
    return g;
  };
  const move = (x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) => new Matrix4().makeTranslation(x, y, z).multiply(new Matrix4().makeRotationY(ry)).multiply(new Matrix4().makeRotationX(rx)).multiply(new Matrix4().makeRotationZ(rz));
  /** Un tube d'un point à l'autre. */
  const tube = (a: V, b: V, r0: number, r1: number, sides = 8) => { const [p, q] = [new Vector3(...a), new Vector3(...b)], d = q.clone().sub(p); return new CylinderGeometry(r1, r0, d.length(), sides).applyMatrix4(new Matrix4().makeRotationFromQuaternion(new Mesh().quaternion.setFromUnitVectors(new Vector3(0, 1, 0), d.clone().normalize())).setPosition(p.add(q).multiplyScalar(0.5))); };

  // --- Ce qu'il y a dedans : un rail et quatre jambons, une étagère en inox, le néon ---
  {
    const { add, mesh } = forge((p, n) => frost(p, n).map((v) => v * 1.05) as V), rail = right - 0.27;
    add(tube([rail, high - 0.13, from + 0.75], [rail, high - 0.13, to - 0.1], 0.014, 0.014, 6), undefined, '#aab4b4');
    [0.95, 1.38, 1.8, 2.24].forEach((at, i) => {
      const z = from + at, y = high - 0.62 - grit(i) * 0.08, turn = i * 1.7, s = 0.92 + grit(i + 5) * 0.2, m = move(rail, y, z, 0.07 * (i % 2 ? 1 : -1), turn);
      add(tube([rail, high - 0.13, z], [rail, y + 0.33 * s, z], 0.004, 0.004, 4), undefined, '#8c9696');
      const skin = (p: V) => { const v = grit(Math.round(p[1] * 26) + Math.round(p[0] * 40) * 7); return v > 0.72 ? '#e7b27a' : v > 0.35 ? '#c96a38' : '#a94c2a'; };
      add(loft([[0.33 * s, 0, 0, 0.02, 0.02], [0.3 * s, 0, 0, 0.032, 0.03], [0.24 * s, 0, 0, 0.026, 0.026], [0.14 * s, 0.004, 0, 0.045, 0.04], [0.04 * s, 0.01, 0, 0.088, 0.07], [-0.07 * s, 0.014, 0, 0.114, 0.086], [-0.16 * s, 0.012, 0, 0.1, 0.078], [-0.22 * s, 0.01, 0, 0.055, 0.045], [-0.235 * s, 0.01, 0, 0.002, 0.002]], 9), m, skin);
      add(new CylinderGeometry(0.05, 0.05, 0.006, 9), m.clone().multiply(move(0.075, -0.1 * s, 0.045, Math.PI / 2, 0.9)), '#f0d3b4'); add(new CylinderGeometry(0.017, 0.017, 0.009, 7), m.clone().multiply(move(0.077, -0.1 * s, 0.047, Math.PI / 2, 0.9)), '#fff4df'); // la coupe et l'os
    });
    const [s0, s1] = [from + 1.25, to - 0.12], long = s1 - s0;
    for (const y of [0.42, 0.95, 1.48]) add(new BoxGeometry(0.3, 0.018, long), move(left + 0.17, y, (s0 + s1) / 2), '#b9c4c4');
    for (const x of [0.03, 0.31]) for (const z of [s0 + 0.01, s1 - 0.01]) add(new BoxGeometry(0.022, 1.62, 0.022), move(left + x, 0.81, z), '#8f9a9a');
    [[0.18, 0.1], [0.12, 0.26], [0.2, 0.4], [0.14, 0.95], [0.2, 1.08]].forEach(([x, z], i) => add(loft([[0, 0, 0, 0.034, 0.034], [0.15, 0, 0, 0.034, 0.034], [0.19, 0, 0, 0.014, 0.014], [0.27, 0, 0, 0.012, 0.012], [0.275, 0, 0, 0.001, 0.001]], 8), move(left + x, i < 3 ? 0.959 : 1.489, s0 + z), i % 2 ? '#2d5a36' : '#6b3f1f'));
    add(new CylinderGeometry(0.115, 0.115, 0.08, 14), move(left + 0.17, 1.0, s0 + 0.85), (_, n) => (n[1] > 0.5 ? '#f3dc8a' : '#d9a83e')); add(new CylinderGeometry(0.09, 0.09, 0.07, 14), move(left + 0.16, 1.075, s0 + 0.84), (_, n) => (n[1] > 0.5 ? '#f6eccb' : '#dcc99a'));
    for (const [z, w, h, y] of [[0.3, 0.26, 0.16, 1.489], [0.62, 0.2, 0.22, 1.489], [0.4, 0.3, 0.2, 0.429], [0.95, 0.24, 0.26, 0.429]]) add(new BoxGeometry(0.22, h, w), move(left + 0.17, y + h / 2, s0 + z), '#d6d8cc');
    cold.add(mesh());
    const tubeLamp = new Mesh(new CylinderGeometry(0.03, 0.03, 1.2, 6).rotateX(Math.PI / 2), new MeshBasicMaterial({ color: new Color(1.4, 1.62, 1.7) })); tubeLamp.position.set(...lamp); cold.add(tubeLamp);
  }
  // --- Le froid : une brume basse, qui coule dehors quand on ouvre ---
  const board = Object.assign(document.createElement('canvas'), { width: 32, height: 32 }), pen = board.getContext('2d')!, round = pen.createRadialGradient(16, 16, 0, 16, 16, 16);
  round.addColorStop(0, 'rgba(255,255,255,.5)'); round.addColorStop(0.5, 'rgba(255,255,255,.17)'); round.addColorStop(1, 'rgba(255,255,255,0)'); pen.fillStyle = round; pen.fillRect(0, 0, 32, 32);
  const blur = new CanvasTexture(board), mist = [...Array(16)].map((_, i) => { const s = new Sprite(new SpriteMaterial({ map: blur, color: '#dcedf0', transparent: true, opacity: 0, depthWrite: false })); s.renderOrder = 5; group.add(s); return { s, i, out: i < 8 }; });
  // la lumière froide qui s'étale sur le sol, devant la porte
  const spill = new Mesh(new PlaneGeometry(1.3, 1.5, 6, 6).rotateX(-Math.PI / 2), new MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false, side: DoubleSide })), pool: number[] = [];
  { const at = spill.geometry.attributes.position; for (let i = 0; i < at.count; i++) { const k = Math.max(0, 1 - Math.hypot(at.getX(i) / 0.62, (0.75 - at.getZ(i)) / 1.4)) ** 1.3; pool.push(0.42 * k, 0.55 * k, 0.6 * k); } spill.geometry.setAttribute('color', new BufferAttribute(new Float32Array(pool), 3)); spill.position.set(1, 0.011, AISLE.to - 0.76); group.add(spill); }

  // --- Le majordome : il regarde vers +z. Un queue-de-pie, un gilet gris, des gants blancs, le dos un peu voûté ---
  const man = new Group(), trunk = new Group(), top = new Group(), legs = [new Group(), new Group()], paint = new MeshBasicMaterial({ vertexColors: true, side: DoubleSide }), model = (_: V, n: V): V => { const k = 0.62 + 0.3 * n[1] + 0.2 * n[2] - 0.08 * n[0]; return [k, k, k]; };
  man.add(trunk, ...legs); trunk.add(top); group.add(man);
  legs.forEach((leg, i) => {
    const side = i ? 1 : -1, { add, mesh } = forge(model); leg.position.set(side * 0.085, 0.86, -0.02);
    add(loft([[0.06, 0, 0, 0.088, 0.098], [-0.2, 0, 0.004, 0.082, 0.09], [-0.42, 0.004 * side, 0.012, 0.064, 0.07], [-0.62, 0.006 * side, 0, 0.056, 0.064], [-0.79, 0.008 * side, 0.004, 0.066, 0.076]], 8), undefined, (p) => (Math.abs(Math.sin(p[0] * 70)) > 0.82 ? '#4c4c50' : '#2c2c30'));
    add(loft([[-0.855, 0.01 * side, 0.045, 0.048, 0.125], [-0.825, 0.01 * side, 0.045, 0.052, 0.13], [-0.8, 0.01 * side, 0.02, 0.045, 0.095], [-0.77, 0.008 * side, 0, 0.04, 0.05]], 9), undefined, (_, n) => (n[1] > 0.6 ? '#565459' : '#17161a'));
    leg.add(mesh(paint));
  });
  trunk.position.y = 0.84;
  {
    const { add, mesh } = forge(model), COAT = '#232329', GLOVE = '#eceae2';
    // le gilet et le plastron se dessinent devant, entre les deux pans de la veste
    const rings: [number, number, number, number, number][] = [[0, 0, 0, 0.158, 0.118], [0.1, 0, 0.012, 0.164, 0.132], [0.22, 0, 0.018, 0.17, 0.14], [0.36, 0, 0.01, 0.192, 0.138], [0.48, 0, -0.004, 0.198, 0.118], [0.545, 0, -0.012, 0.155, 0.092], [0.585, 0, -0.008, 0.07, 0.066]];
    add(loft(rings, 18), undefined, COAT);
    /** Un pan de tissu plaqué devant le buste, entre deux hauteurs ; `wide` : sa demi-largeur à chaque hauteur. */
    const front = (y0: number, y1: number, wide: (y: number) => number, off: number, tint: string) => {
      const p: number[] = [], index: number[] = [], [U, N] = [6, 9];
      for (let j = 0; j <= N; j++) for (let i = 0; i <= U; i++) {
        const y = y0 + ((y1 - y0) * j) / N, x = wide(y) * ((i / U) * 2 - 1), k = Math.min(rings.length - 2, rings.findIndex((_, n) => n + 1 < rings.length && y <= rings[n + 1][0])), [a, b] = [rings[k], rings[k + 1]], u = (y - a[0]) / (b[0] - a[0]), at = (n: number) => a[n] + (b[n] - a[n]) * u;
        p.push(x, y, at(2) + at(4) * Math.sqrt(Math.max(0, 1 - (x / at(3)) ** 2)) + off);
      }
      for (let j = 0; j < N; j++) for (let i = 0; i < U; i++) { const a = j * (U + 1) + i, b = a + U + 1; index.push(a, a + 1, b, a + 1, b + 1, b); }
      const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(p), 3)); g.setIndex(index); g.computeVertexNormals(); add(g, undefined, tint);
    };
    front(0.04, 0.55, (y) => 0.045 + y * 0.1 + 0.028 * Math.sin(Math.min(1, y / 0.5) * Math.PI), 0.005, '#3b3b46'); // les revers
    front(0.06, 0.5, (y) => 0.05 + (y - 0.06) * 0.075, 0.009, '#777b83'); front(0.29, 0.552, (y) => 0.004 + (y - 0.29) * 0.21, 0.013, '#f4f2ea'); // le gilet, le plastron
    for (const s of [-1, 1]) {
      add(loft([[0.08, s * 0.075, -0.115, 0.07, 0.018], [-0.12, s * 0.072, -0.135, 0.062, 0.014], [-0.34, s * 0.06, -0.128, 0.044, 0.01], [-0.44, s * 0.05, -0.12, 0.02, 0.008]], 8), undefined, COAT); // les basques
      add(new SphereGeometry(0.068, 8, 6), move(s * 0.185, 0.475, -0.008), COAT);
      add(tube([s * 0.19, 0.48, -0.005], [s * 0.232, 0.235, 0.05], 0.058, 0.05), undefined, COAT); add(new SphereGeometry(0.051, 8, 6), move(s * 0.232, 0.235, 0.05), COAT);
      add(tube([s * 0.232, 0.235, 0.05], [s * 0.208, 0.268, 0.245], 0.05, 0.04), undefined, COAT); add(tube([s * 0.209, 0.267, 0.238], [s * 0.206, 0.27, 0.266], 0.038, 0.038), undefined, '#f4f2ea');
      add(new SphereGeometry(0.04, 8, 6), move(s * 0.2, 0.268, 0.3).multiply(new Matrix4().makeScale(0.9, 0.75, 1.25)), GLOVE); add(tube([s * 0.195, 0.29, 0.29], [s * 0.168, 0.304, 0.325], 0.014, 0.012, 6), undefined, GLOVE); // le pouce sur le bord
      add(new BoxGeometry(0.05, 0.034, 0.02), move(s * 0.026, 0.542, 0.076, 0, 0, s * 0.18), '#15151a'); // le nœud papillon
    }
    add(new BoxGeometry(0.016, 0.024, 0.026), move(0, 0.542, 0.08), '#34343c'); for (const y of [0.15, 0.21, 0.27]) add(new SphereGeometry(0.0075, 5, 4), move(0, y, 0.16), '#d8c070');
    trunk.add(mesh(paint));
  }
  // la tête : long visage, paupières lourdes, moustache blanche, une couronne de cheveux gris
  top.position.set(0, 0.57, 0.012);
  {
    const { add, mesh } = forge(model), SKIN = '#d6a58c', HAIR = '#c9c9c4';
    add(tube([0, -0.03, -0.005], [0, 0.06, 0.012], 0.05, 0.046), undefined, SKIN);
    add(loft([[0.03, 0, 0.048, 0.03, 0.036], [0.045, 0, 0.04, 0.05, 0.062], [0.085, 0, 0.028, 0.066, 0.08], [0.13, 0, 0.022, 0.074, 0.09], [0.175, 0, 0.014, 0.079, 0.098], [0.22, 0, 0.006, 0.079, 0.1], [0.262, 0, 0, 0.066, 0.084], [0.288, 0, -0.004, 0.038, 0.05], [0.296, 0, -0.005, 0.002, 0.002]], 14), undefined, ([x, y, z]) => (z < 0.03 && y < 0.215 && y > 0.07 && Math.abs(x) > 0.03 || z < -0.045 && y < 0.225 && y > 0.05 ? HAIR : y < 0.115 && y > 0.07 && z > 0.03 && Math.abs(x) > 0.035 ? '#b9836e' : y > 0.24 ? '#e2b8a0' : SKIN));
    add(loft([[0.165, 0, 0.112, 0.011, 0.012], [0.14, 0, 0.127, 0.015, 0.02], [0.115, 0, 0.135, 0.021, 0.024], [0.103, 0, 0.122, 0.012, 0.012]], 7), undefined, (p) => (p[1] < 0.125 ? '#c98672' : SKIN)); // le nez
    for (const s of [-1, 1]) {
      add(new SphereGeometry(0.018, 7, 5), move(s * 0.031, 0.158, 0.094).multiply(new Matrix4().makeScale(1.05, 0.78, 0.6)), '#c08d78'); add(new BoxGeometry(0.026, 0.0045, 0.006), move(s * 0.031, 0.1535, 0.107, 0, s * 0.18), '#2a1c18'); add(new BoxGeometry(0.026, 0.006, 0.006), move(s * 0.031, 0.143, 0.103, 0, s * 0.18), '#a77461'); // l'œil mi-clos, la poche
      add(new BoxGeometry(0.036, 0.009, 0.014), move(s * 0.033, 0.181, 0.101, 0, s * 0.2, s * -0.16), '#dedcd4'); // le sourcil
      add(loft([[0.012, 0, 0, 0.001, 0.001], [0.006, 0, 0, 0.012, 0.009], [-0.026, 0, 0, 0.008, 0.007], [-0.032, 0, 0, 0.001, 0.001]], 6), move(s * 0.021, 0.095, 0.115, 0, 0, s * 1.05), '#e6e4dc'); // la moustache
      add(new SphereGeometry(0.02, 7, 5), move(s * 0.081, 0.145, 0.008).multiply(new Matrix4().makeScale(0.42, 1.25, 0.85)), '#c88f79'); add(new SphereGeometry(0.03, 7, 5), move(s * 0.07, 0.17, -0.018).multiply(new Matrix4().makeScale(0.6, 1.3, 1)), HAIR);
    }
    add(new BoxGeometry(0.03, 0.004, 0.006), move(0, 0.073, 0.109), '#7d4a40'); top.add(mesh(paint));
  }
  // --- Le plateau d'argent, et les lignes ---
  const tray = new Group(), rows: Mesh[] = []; trunk.add(tray); tray.position.set(0, 0.302, 0.4);
  {
    const { add, mesh } = forge(([x, , z], n) => { const k = 0.6 + 0.42 * Math.max(0, n[1]) + 0.12 * Math.sin((x + z) * 13); return [k, k, k * 1.03]; });
    add(new BoxGeometry(0.4, 0.007, 0.27, 6, 1, 4), undefined, '#6f7b80');
    for (const s of [-1, 1]) { add(tube([-0.2, 0.01, s * 0.135], [0.2, 0.01, s * 0.135], 0.0085, 0.0085, 6), undefined, '#e4eaea'); add(tube([s * 0.2, 0.01, -0.135], [s * 0.2, 0.01, 0.135], 0.0085, 0.0085, 6), undefined, '#e4eaea'); }
    add(tube([0.15, 0.013, -0.1], [0.172, 0.013, 0.02], 0.0085, 0.0085, 7), undefined, '#e9e4c9'); tray.add(mesh(paint)); // le ticket roulé
    for (let i = 0; i < LINES; i++) { const m = new Mesh(new PlaneGeometry(0.2, 0.056).translate(0.095, 0, 0).rotateX(-Math.PI / 2).rotateY(Math.PI / 2), new MeshBasicMaterial({ map: line, transparent: true, alphaTest: 0.25, side: DoubleSide })); m.position.set(-0.145 + i * 0.062, 0.0055, 0.095); m.rotation.y = (grit(i + 3) - 0.5) * 0.14; m.renderOrder = 1; tray.add(m); rows.push(m); }
  }
  const under = new Mesh(new PlaneGeometry(0.85, 0.7).rotateX(-Math.PI / 2), new MeshBasicMaterial({ map: blur, color: '#04110a', transparent: true, depthWrite: false, side: DoubleSide })); under.position.set(0, 0.014, 0.05); man.add(under);

  // --- Trempé : ce qui goutte de lui, la flaque, les traces de pas ---
  const water = new MeshBasicMaterial({ color: '#d3f1ea', transparent: true, opacity: 0.9 }), FROM: V[] = [[0, 1.5, 0.27], [0.2, 1.13, 0.55], [-0.2, 1.13, 0.55], [0.23, 1.02, 0.16], [-0.23, 1.02, 0.16], [0.03, 1.46, 0.24], [0.06, 0.42, -0.14], [-0.06, 0.42, -0.14]];
  const beads = [...Array(44)].map((_, i) => { const m = new Mesh(new SphereGeometry(0.0055 + (i % 3) * 0.0015, 4, 3).scale(1, 1.7, 1), water); m.visible = false; man.add(m); return m; });
  // une vraie flaque : un bord net et irrégulier, comme la tache des bombes à eau
  const spot = pixels(48, 48, () => [255, 255, 255]); { const b = spot.image as HTMLCanvasElement, c = b.getContext('2d')!; c.clearRect(0, 0, 48, 48); c.fillStyle = '#fff'; c.beginPath(); for (let i = 0; i <= 40; i++) { const a = (i / 40) * Math.PI * 2, q = 19 + 2.6 * Math.sin(a * 3 + 1) + 1.7 * Math.sin(a * 7); c.lineTo(24 + Math.cos(a) * q, 24 + Math.sin(a) * q); } c.fill(); }
  const wetMark = () => new MeshBasicMaterial({ map: spot, color: '#06180f', transparent: true, opacity: 0, depthWrite: false, side: DoubleSide }), flat = (w: number, h: number) => new PlaneGeometry(w, h).rotateX(-Math.PI / 2);
  const puddles = [0, 1, 2].map(() => { const m = new Mesh(flat(0.95, 0.85), wetMark()); m.visible = false; group.add(m); return { m, t: 99 }; }), prints = [...Array(22)].map(() => { const m = new Mesh(flat(0.12, 0.3), wetMark()); m.visible = false; group.add(m); return { m, t: 99 }; });
  let hit = -1, wet = 0, pools = 0, trod = 0;
  const mop = () => { hit = -1; wet = 0; for (const p of [...puddles, ...prints]) { p.t = 99; p.m.visible = false; } for (const b of beads) b.visible = false; };

  // --- Où il en est ---
  let state: 'wait' | 'turn' | 'follow' | 'back' | 'load' = 'wait', since = 0, speed = 0, gait = 0, heard = 0, next = 0, look = 0, stuck = 0, sniff = -1, clock = 0, hum = 0, was = 0, kept = 0, used = 0, busy = false, shine: V = [1, 1, 1];
  const him = { ...HOME }; let trail: { x: number; z: number }[] = [];
  /** Son chemin depuis la chambre froide, sans les détours : il le reprend à l'envers pour rentrer, et à l'endroit pour nous retrouver. */
  let crumbs: { x: number; z: number }[] = [{ x: HOME.x, z: HOME.z }], route: { x: number; z: number }[] = [], blocked = 0;
  const fill = () => { if (busy) return; used = 0; for (const r of rows) { r.visible = true; r.scale.z = 1; (r.material as MeshBasicMaterial).opacity = 1; } };
  /** Le plateau est plein : il repart nous chercher. */
  const ready = () => { fill(); wet = 0; state = 'follow'; trail = [...crumbs, ...trail]; crumbs = [{ x: him.x, z: him.z }]; look = 0; };
  const reset = () => { state = 'wait'; busy = false; sniff = -1; fill(); mop(); since = speed = gait = 0; trail = []; route = []; crumbs = [{ x: HOME.x, z: HOME.z }]; blocked = 0; Object.assign(him, HOME); };
  const far = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);

  const self = {
    noise: (() => {}) as (what: Noise, loud?: number, side?: number) => void,
    /** La voie est-elle libre, d'un point à l'autre ? `pad` : la place qu'il faut. */
    clear: (() => true) as (a: { x: number; z: number }, b: { x: number; z: number }, pad: number) => boolean,
    /** Repousse un corps hors des murs et des portes. */
    fit: (() => {}) as (body: { x: number; z: number }, radius: number, through?: Door) => void,
    /** Une ligne vient d'être prise. */
    taken: () => {},
    /** Le visiteur est dans la chambre froide. */
    inside: (me: Body) => me.x < right && me.z > AISLE.to,
    get busy() { return busy; },
    touches: (p: { x: number; y: number; z: number }, wide: number) => man.visible && p.y < 1.78 && Math.hypot(p.x - him.x, p.z - him.z) < wide,
    /** Une bombe à eau l'atteint : les lignes sont perdues, il ira regarnir son plateau. */
    soak: () => { hit = 0; wet = 1; busy = false; sniff = -1; used = LINES; const p = puddles[pools++ % 3]; p.t = 0; p.m.position.set(him.x, 0.0125 + pools * 0.0002, him.z); p.m.rotation.y = grit(pools) * 6; self.noise('tray', 1.2); },
    get state() { return { state, x: him.x, z: him.z, turn: him.turn, lines: rows.filter((r) => r.visible).length, trail: trail.length, crumbs: crumbs.length, route: route.length, shown: man.visible, hit, wet, prints: prints.filter((p) => p.m.visible).length }; },
    spots: (me: Body): Spot[] => {
      const at = { x: him.x + Math.sin(him.turn) * 0.42, z: him.z + Math.cos(him.turn) * 0.42 };
      if (him.z > AISLE.to && me.z < AISLE.to) return []; // du dehors, on peut refermer la porte sur lui
      if (state !== 'follow' || busy || hit >= 0 || used >= LINES || !man.visible || !self.clear(me, him, 0) || Math.cos(Math.atan2(me.x - him.x, me.z - him.z) - him.turn) < 0.5) return [];
      return [{ word: 'take', ...at, act: () => { busy = true; sniff = 0; self.noise('tray', 0.6); } }];
    },
    /** `aside` : il doit ne pas être là (on toque à notre porte, ou c'est la fin) ; il retourne attendre au froid. */
    live: (dt: number, me: Body, aside: boolean, calm: boolean) => {
      clock += dt; const open = door.turn ? door.open : 0, near = far(me, him), pan = Math.sin(Math.atan2(him.x - me.x, him.z - me.z) - me.turn) * 0.7, loud = Math.min(1, 1.5 / (0.6 + near * near * 0.35)) * (self.clear(me, him, 0) ? 1 : 0.35);
      cold.visible = open > 0 || self.inside(me); if (aside) reset(); man.visible = !aside && (cold.visible || him.z < AISLE.to);
      if (door.goal > 0.5 && !was) self.noise('creak', 0.8); was = door.goal > 0.5 ? 1 : 0;
      // le froid et la lumière
      const flow = open < 0.05 ? 0 : 0.35 + 0.65 * open; (spill.material as MeshBasicMaterial).opacity = Math.min(1, open * 1.3) * 0.9;
      for (const { s, i, out } of mist) { const u = ((calm ? 3 : clock) / 7 + grit(i)) % 1; s.visible = cold.visible; s.scale.set(0.7 + u * 0.7, 0.3 + u * 0.16, 1); s.position.set(out ? 0.7 + grit(i + 30) * 0.65 + (u - 0.5) * 0.4 : left + 0.3 + grit(i + 9) * (wide - 0.6), 0.13 + u * 0.05, out ? AISLE.to + 0.35 - u * 1.5 : from + 0.3 + grit(i + 50) * (deep - 0.5) + u * 0.2); s.material.opacity = Math.min(1, u * 5) * (1 - u) * (out ? flow : 0.8) * 0.6; }
      if (self.inside(me)) { hum -= dt; if (hum <= 0) { hum = 1.95; self.noise('hum', 1.5); } } else hum = 0;
      for (const [list, last, much] of [[puddles, 45, 0.55], [prints, 16, 0.5]] as const) for (const p of list) { if (p.t >= last) { p.m.visible = false; continue; } p.t += dt; p.m.visible = true; (p.m.material as MeshBasicMaterial).opacity = much * Math.min(1, 0.25 + p.t) * (1 - p.t / last); if (list === puddles) p.m.scale.setScalar(calm ? 1 : 0.35 + 0.65 * (1 - Math.exp(-p.t * 0.9))); }
      if (!man.visible) { // enfermé, hors de vue : il regarnit quand même son plateau
        if (aside || him.z < AISLE.to) return; if (state !== 'wait' && state !== 'turn' && far(me, trail[trail.length - 1] ?? him) > 0.14) trail.push({ x: me.x, z: me.z });
        kept += dt; if (kept > 3 && state !== 'wait' && used >= LINES) { hit = -1; for (const b of beads) b.visible = false; if (state === 'follow') { fill(); wet = 0; } else { Object.assign(him, { x: HOME.x, z: HOME.z }); ready(); } } return;
      }
      // --- Il attend, se retourne, puis suit ---
      const seen = self.clear(me, him, 0.02), before = { x: him.x, z: him.z }; let goal: { x: number; z: number } | undefined, turn = him.turn;
      if (hit >= 0) { // trempé : il ne marche plus, le temps de s'en remettre
        const past = hit; hit += dt; const on = (at: number) => past < at && hit >= at; if (hit > SOAK.still && seen) turn = Math.atan2(me.x - him.x, me.z - him.z);
        if (state !== 'wait' && state !== 'turn' && far(me, trail[trail.length - 1] ?? him) > 0.14) trail.push({ x: me.x, z: me.z });
        if (on(SOAK.tip + 0.35)) self.noise('splash', 0.35 * loud, pan); if (on(SOAK.up)) self.noise('tray', 0.8 * loud, pan); if (on(SOAK.shake + 0.9)) self.noise('sigh', loud, pan);
        if (hit > SOAK.end) { hit = -1; state = 'back'; route = [...crumbs].reverse(); blocked = look = 0; }
      } else if (state === 'wait') { since = open > 0.55 && seen ? since + dt : 0; if (since > NOTICE) { state = 'turn'; since = 0; self.noise('tray', loud, pan); } }
      else if (state === 'turn') { since += dt; turn = Math.atan2(me.x - him.x, me.z - him.z); if (since > FACE) { state = 'follow'; self.noise('tray', loud, pan); } }
      else if (state === 'back') { // il rentre par où il est venu ; la porte refermée, il la rouvre
        if (far(me, trail[trail.length - 1] ?? him) > 0.14) trail.push({ x: me.x, z: me.z });
        look -= dt; if (look <= 0) { look = 0.2; for (let i = route.length - 1; i > 0; i--) if (self.clear(him, route[i], 0.19)) { route.splice(0, i); break; } }
        while (route.length && far(him, route[0]) < 0.12) route.shift();
        if (him.z < AISLE.to && him.z > AISLE.to - 1.5 && him.x < right && door.goal < 0.5) door.goal = 1;
        if (!route.length) { state = 'load'; since = 0; }
        else if (self.clear(him, route[0], 0.03)) { goal = route[0]; blocked = 0; } else { blocked += dt; if (blocked > 5 && !seen) { him.x = route[0].x; him.z = route[0].z; blocked = 0; } }
        if (goal) turn = Math.atan2(goal.x - him.x, goal.z - him.z);
      } else if (state === 'load') { // de profil, tourné vers l'étagère, ligne après ligne
        if (far(me, trail[trail.length - 1] ?? him) > 0.14) trail.push({ x: me.x, z: me.z });
        const before = since; since += dt; wet = Math.min(wet, Math.max(0, 1 - since / (0.8 + LINES * REFILL))); turn = -Math.PI / 2; const at = (i: number) => 1.1 + i * REFILL;
        rows.forEach((r, i) => { const m = r.material as MeshBasicMaterial; if (since > at(i)) { r.visible = true; m.opacity = 1; r.scale.z = Math.min(1, (since - at(i)) / 0.5); if (before <= at(i)) self.noise('tray', 0.45 * loud, pan); } });
        if (since > at(LINES) + 0.7) { ready(); }
      }
      else {
        const last = trail[trail.length - 1] ?? him; if (far(me, last) > 0.14) trail.push({ x: me.x, z: me.z });
        look -= dt; if (look <= 0) { look = 0.2; for (let i = trail.length - 1; i > 0; i--) if (self.clear(him, trail[i], 0.19)) { trail.splice(0, i); break; } }
        while (trail.length && far(him, trail[0]) < 0.12) { trail.shift(); stuck = 0; }
        let left = trail.length ? far(him, trail[0]) : 0; for (let i = 1; i < trail.length; i++) left += far(trail[i], trail[i - 1]);
        const wait = busy || (seen && near < STOP + (speed ? 0 : 0.18)) || (!seen && left < STOP);
        if (!wait && trail.length && self.clear(him, trail[0], 0.03)) { goal = trail[0]; stuck += dt; if (stuck > 3) { trail.shift(); stuck = 0; } }
        turn = goal ? Math.atan2(goal.x - him.x, goal.z - him.z) : seen ? Math.atan2(me.x - him.x, me.z - him.z) : him.turn;
      }
      const off = bend(turn - him.turn); him.turn += Math.sign(off) * Math.min(Math.abs(off), SPIN * (state === 'turn' ? 0.62 : 1) * Math.min(1, 0.25 + Math.abs(off)) * dt);
      speed += ((goal ? (state === 'back' ? SULK : near > 3.2 ? HURRY : PACE) * Math.max(0, Math.cos(off)) ** 2 : 0) - speed) * (1 - Math.exp(-dt * 6)); if (!goal && speed < 0.02) speed = 0;
      if (goal) { const k = Math.min(1, (speed * dt) / Math.max(1e-3, far(him, goal))); him.x += (goal.x - him.x) * k; him.z += (goal.z - him.z) * k; }
      if (state === 'follow') { const last = crumbs[crumbs.length - 1]; if (far(him, last) > 0.2) { const again = crumbs.findIndex((c, i) => i < crumbs.length - 4 && far(c, him) < 0.2); if (again >= 0) crumbs.length = again + 1; else crumbs.push({ x: him.x, z: him.z }); } }
      if (near < (state === 'back' ? 0.4 : 0.6) && !busy) { const a = Math.atan2(him.x - me.x, him.z - me.z) + 0.5, k = Math.max(0.05, (state === 'back' ? 0.4 : 0.6) - near) * Math.min(1, dt * 9); him.x += Math.sin(a) * k; him.z += Math.cos(a) * k; } // on le bouscule : il s'écarte
      const caught = !!door.turn && door.goal < 0.5 && open > 0 && him.z > AISLE.to - 0.05; if (caught && him.z < AISLE.to + 0.85) him.z = Math.min(AISLE.to + 0.85, him.z + dt * 1.8); // on referme sur lui : il recule d'un pas
      self.fit(him, 0.2, caught ? door : undefined);
      if (!open && !self.inside(me) && him.z > AISLE.to) { kept += dt; if (kept > 3 && state !== 'back' && state !== 'load') fill(); } else kept = 0; // enfermé, il regarnit son plateau
      // --- Le corps : des petits pas traînants, le plateau qui tremble ---
      const went = far(him, before), spun = Math.abs(off) > 0.05 && !goal ? 0.35 * dt : 0; gait += went + spun; const go = Math.min(1, (went + spun) / Math.max(dt, 1e-3) / 0.7), stride = Math.sin(gait * 9.5), k = calm ? 0 : 1;
      legs.forEach((leg, i) => { const s = i ? stride : -stride; leg.rotation.x = -s * 0.3 * go; leg.position.y = 0.86 + Math.max(0, Math.cos(gait * 9.5) * (i ? 1 : -1)) * 0.016 * go; });
      trunk.position.y = 0.84 + k * (Math.abs(stride) * -0.008 * go + Math.sin(clock * 1.5) * 0.002); trunk.rotation.set(0.14 + 0.03 * go, 0, k * stride * 0.022 * go);
      top.rotation.set(-0.06 + k * 0.02 * Math.sin(clock * 0.9) + (busy ? 0.2 : state === 'load' ? 0.3 : 0), k * 0.05 * Math.sin(clock * 0.37), -k * stride * 0.02 * go);
      tray.rotation.set(-0.14 - 0.02 * go + k * 0.007 * Math.sin(clock * 31) * (0.35 + go), 0, k * (0.008 * Math.sin(clock * 27) * (0.35 + go) - stride * 0.02 * go));
      if (wet > 0) {
        wet = Math.max(0, wet - dt / DRIP); const h = hit < 0 ? 99 : hit, ease = (a: number, b: number) => { const u = Math.max(0, Math.min(1, (h - a) / (b - a))); return u * u * (3 - 2 * u); }, jolt = k * Math.exp(-h * 5), tip = ease(SOAK.tip, SOAK.tip + 0.6) * (1 - ease(SOAK.up - 0.6, SOAK.up)), down = ease(SOAK.look, SOAK.look + 0.7) * (1 - ease(SOAK.up, SOAK.up + 0.7)), no = ease(SOAK.shake, SOAK.shake + 0.3) * (1 - ease(SOAK.end - 0.7, SOAK.end));
        trunk.rotation.x -= 0.16 * jolt; top.rotation.x += 0.42 * down - 0.22 * jolt + 0.1 * no; top.rotation.y += k * 0.3 * no * Math.sin((h - SOAK.shake) * 4.4); // un non très lent
        tray.rotation.x += 0.62 * tip; tray.rotation.z += jolt * 0.35 * Math.sin(h * 34); tray.position.y = 0.302 + 0.03 * jolt * Math.abs(Math.sin(h * 21));
        beads.forEach((b, i) => { // d'abord partout, puis du nez, des coudes et des basques ; et tout le plateau quand il le vide
          const pour = tip > 0.5 && i % 2 === 0, w = clock * (pour ? 2.6 : 1.25 + (i % 5) * 0.13) + i * 0.618, u = w % 1, turnOf = Math.floor(w), [x, y, z] = pour ? [((i / 43) - 0.5) * 0.4, 1.05, 0.62] as V : FROM[(i + turnOf) % FROM.length], fall = y - 3.4 * u * u;
          b.visible = k > 0 && fall > 0.02 && (pour || grit(i * 3 + turnOf) < (h < 2.5 ? 1 : wet * 0.75 - 0.05)); b.position.set(x + (grit(turnOf + i * 5) - 0.5) * 0.05, fall, z);
        });
      } else { tray.position.y = 0.302; for (const b of beads) b.visible = false; }
      if (used >= LINES && hit >= 0) for (const r of rows) if (r.visible) { const m = r.material as MeshBasicMaterial; m.opacity = Math.max(0, 1 - hit / 1.1); if (hit > 1.1) r.visible = false; } // l'eau emporte les lignes
      man.position.set(him.x, 0, him.z); man.rotation.y = him.turn;
      if (Math.floor((gait * 9.5) / Math.PI) !== heard) { heard = Math.floor((gait * 9.5) / Math.PI); self.noise('step', 0.2 * loud, pan); if (wet > 0.12) { // il laisse des traces
        self.noise('squelch', (0.35 + 0.65 * wet) * loud, pan); const p = prints[trod++ % prints.length], side = heard % 2 ? 0.09 : -0.09; p.t = 0; p.m.position.set(him.x + Math.cos(him.turn) * side, 0.0118, him.z - Math.sin(him.turn) * side); p.m.rotation.y = him.turn; p.m.scale.setScalar(0.6 + 0.4 * wet); } }
      next -= dt * (0.25 + go); if (next <= 0 && state !== 'wait') { next = 0.7 + grit(clock) * 0.9; self.noise('tray', (0.25 + 0.75 * go) * loud, pan); }
      // la lumière du lieu où il se trouve
      const x = Math.round(him.x * 4) / 4, z = Math.round(him.z * 4) / 4, l = him.z > AISLE.to ? frost([him.x, 1.2, him.z], [0, 0.7, -0.7]) : light([x, 1.3, z], [0, 1, 0]); shine = shine.map((v, i) => v + (Math.min(1.35, 0.4 + l[i] * 0.72) - v) * (1 - Math.exp(-dt * 4))) as V;
      paint.color.setRGB(...(shine.map((v) => v * (1 - 0.38 * Math.min(1, wet * 1.6))) as V)); for (const r of rows) (r.material as MeshBasicMaterial).color.setRGB(...(shine.map((v) => Math.min(1.3, 0.35 + v)) as V));
      // --- Une ligne qui disparaît ---
      if (sniff >= 0) { sniff += dt; const row = rows[used]; row.scale.z = calm ? 0.01 : Math.max(0.01, 1 - sniff / 1.1); if (sniff > 1.15) { row.visible = false; used++; sniff = -1; busy = false; self.taken(); } }
    }
  };
  reset();
  return self;
};
export type Butler = ReturnType<typeof buildButler>;
