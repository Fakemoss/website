// Ce qui reste de la nuit, par terre dans une cabine (`traces` dans room-map.ts) : quelques préservatifs et leurs emballages déchirés. Rien à y faire, on les trouve.
import { BufferAttribute, BufferGeometry, CanvasTexture, Color, DoubleSide, Euler, Group, Matrix4, Mesh, MeshBasicMaterial, NearestFilter, PlaneGeometry, Quaternion, RingGeometry, SRGBColorSpace, SplineCurve, TorusGeometry, Vector2, Vector3 } from 'three';

type V = [number, number, number];
interface Kit { group: Group; light: (at: V, normal: V) => V; front: number; back: number; out: number; mid: number }

const LATEX = new Color('#dcb972'), MILK = new Color('#eee6cf');

export const buildTraces = ({ group, light, front, back, out, mid }: Kit) => {
  /** Éclaire une forme comme le reste de la pièce, et la teinte point par point. */
  const lay = (g: BufferGeometry, tint: (i: number) => Color, lift = 0.25) => {
    const { position: p, normal: n } = g.attributes, c: number[] = [];
    for (let i = 0; i < p.count; i++) { const l = light([p.getX(i), Math.max(0.01, p.getY(i)), p.getZ(i)], [n.getX(i), Math.abs(n.getY(i)), n.getZ(i)]), t = tint(i); c.push(t.r * (lift + l[0]), t.g * (lift + l[1]), t.b * (lift + l[2])); }
    g.setAttribute('color', new BufferAttribute(new Float32Array(c), 3));
    return g;
  };
  /** `ahead` : mètres depuis la porte vers le fond ; `side` : depuis le milieu. */
  const at = (ahead: number, side: number) => ({ x: front - out * ahead, z: mid + side });
  const latex = new MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.86, side: DoubleSide }), film = new MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.55, side: DoubleSide });

  // --- Déroulés : un tube mou et aplati, un anneau au bout ouvert, le réservoir à l'autre ---
  const STEPS = 16, AROUND = 8;
  const limp = (spine: Vector3[], up: (u: number) => Vector3, wide = 0.029) => {
    const p: number[] = [], index: number[] = [], shade: number[] = [];
    spine.forEach((s, i) => {
      const u = i / (spine.length - 1), next = spine[Math.min(i + 1, spine.length - 1)], prev = spine[Math.max(i - 1, 0)], over = up(u), side = next.clone().sub(prev).normalize().cross(over).normalize();
      const ring = u < 0.05, w = ring ? wide * 1.22 : u > 0.97 ? wide * 0.16 : u > 0.86 ? wide * 0.42 : wide * (0.82 + 0.2 * Math.sin(u * 11) + 0.12 * Math.sin(u * 23)), h = ring ? 0.009 : u > 0.86 ? 0.006 : 0.005 + 0.004 * Math.abs(Math.sin(u * 9));
      for (let k = 0; k < AROUND; k++) { const a = (k / AROUND) * Math.PI * 2, q = s.clone().addScaledVector(side, Math.cos(a) * w).addScaledVector(over, h + Math.sin(a) * h); p.push(q.x, q.y, q.z); shade.push(ring ? -1 : u); }
      if (i) for (let k = 0; k < AROUND; k++) { const [a, b, c, d] = [(i - 1) * AROUND + k, (i - 1) * AROUND + ((k + 1) % AROUND), i * AROUND + k, i * AROUND + ((k + 1) % AROUND)]; index.push(a, b, c, b, d, c); }
    });
    const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(p), 3)); g.setIndex(index); g.computeVertexNormals();
    group.add(new Mesh(lay(g, (i) => shade[i] < 0 ? LATEX.clone().multiplyScalar(0.72) : LATEX.clone().lerp(MILK, Math.max(0, shade[i] - 0.45) * 1.3)), latex));
  };
  const dropped = (points: [number, number][]) => {
    const path = new SplineCurve(points.map(([a, s]) => { const { x, z } = at(a, s); return new Vector2(x, z); })).getSpacedPoints(STEPS);
    limp(path.map((q) => new Vector3(q.x, 0.004, q.y)), () => new Vector3(0, 1, 0));
  };
  dropped([[0.74, -0.34], [0.82, -0.28], [0.79, -0.19], [0.87, -0.11]]);
  dropped([[1.02, 0.25], [0.92, 0.26], [0.87, 0.34], [0.74, 0.33]]);
  dropped([[0.3, 0.3], [0.38, 0.33], [0.45, 0.29], [0.56, 0.35]]);
  // un dernier, resté pendu au bord de l'étagère
  {
    const edge = back + out * 0.2, z = mid - 0.18, line = [new Vector3(edge - out * 0.045, 1.052, z), new Vector3(edge - out * 0.02, 1.054, z)];
    for (let i = 0; i <= 13; i++) line.push(new Vector3(edge + out * (0.004 + 0.004 * Math.sin(i / 3)), 1.05 - (i / 13) * 0.17, z + Math.sin(i / 4) * 0.006));
    limp(line, (u) => u < 0.1 ? new Vector3(0, 1, 0) : new Vector3(out, 0, 0), 0.024);
  }

  // --- Encore roulés : un petit anneau, la pointe au milieu ---
  for (const [ahead, side, lean] of [[0.62, -0.05, 0.1], [0.7, 0.13, -0.16], [0.52, -0.27, 0.05], [0.3, 0.06, 0.12], [0.94, -0.31, -0.1]]) {
    const { x, z } = at(ahead, side), place = new Matrix4().compose(new Vector3(x, 0.009, z), new Quaternion().setFromEuler(new Euler(-Math.PI / 2 + lean, 0, side * 9)), new Vector3(1, 1, 1));
    group.add(new Mesh(lay(new TorusGeometry(0.0275, 0.0068, 6, 14).applyMatrix4(place), () => LATEX), latex));
    group.add(new Mesh(lay(new RingGeometry(0, 0.024, 12).applyMatrix4(place), () => LATEX.clone().multiplyScalar(0.4), 0.1), film));
  }

  // --- Les emballages : noirs, un filet doré, déchirés chacun autrement ---
  const foil = (tear: number) => {
    const board = Object.assign(document.createElement('canvas'), { width: 20, height: 20 }), pen = board.getContext('2d')!;
    pen.fillStyle = '#101114'; pen.fillRect(0, 0, 20, 20);
    pen.fillStyle = '#7d662c'; for (const [x, y, w, h] of [[2, 17, 16, 1], [2, 4, 1, 13]]) pen.fillRect(x, y, w, h);
    pen.fillStyle = '#b8933a'; for (const [x, y, w, h] of [[8, 8, 5, 2], [7, 12, 7, 1]]) pen.fillRect(x, y, w, h);
    pen.fillStyle = '#b9c0bd'; // l'intérieur argenté, au bord de la déchirure
    for (let i = 0; i < 20; i++) { const cut = tear === 0 ? 7 - i + (i % 3) : tear === 1 ? 3 + ((i * 7) % 4) - (i >> 3) : 5 + ((i * 5) % 3) - i * 0.4, deep = Math.max(0, Math.round(cut)); if (!deep) continue; pen.fillRect(i, 0, 1, deep + 1); pen.clearRect(i, 0, 1, deep); }
    return new MeshBasicMaterial({ map: Object.assign(new CanvasTexture(board), { magFilter: NearestFilter, colorSpace: SRGBColorSpace }), vertexColors: true, alphaTest: 0.5, side: DoubleSide });
  };
  const foils = [0, 1, 2].map(foil), scrap = new MeshBasicMaterial({ vertexColors: true, side: DoubleSide });
  [[0.68, -0.21, 0.5], [0.79, 0.19, 2.1], [0.44, -0.12, 3.7], [0.47, 0.22, 5.2], [0.2, -0.24, 1.2], [-0.2, 0.16, 4.3]].forEach(([ahead, side, turn], i) => {
    const { x, z } = at(ahead, side), lie = (size: number, dx: number, dz: number, spin: number) => new PlaneGeometry(size, size * (size < 0.05 ? 0.35 : 1)).applyMatrix4(new Matrix4().makeRotationY(spin).multiply(new Matrix4().makeRotationX(-Math.PI / 2 + (i % 2 ? 0.07 : -0.05)))).translate(x + dx, 0.009 + (i % 3) * 0.002, z + dz);
    group.add(new Mesh(lay(lie(0.09, 0, 0, turn), () => new Color('#ffffff'), 0.35), foils[i % 3]));
    if (i % 2 === 0) group.add(new Mesh(lay(lie(0.049, Math.cos(turn) * 0.074, Math.sin(turn) * 0.074, turn + 1), () => new Color('#22242a')), scrap)); // le coin arraché
  });
};
