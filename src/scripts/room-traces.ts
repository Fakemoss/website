// Ce qui reste de la nuit, par terre dans une cabine (`traces` dans room-map.ts) : quelques préservatifs et leurs emballages déchirés, un espresso martini oublié sur l'étagère. On les trouve ; seul le verre se boit (« Drink »).
import { BufferAttribute, BufferGeometry, CanvasTexture, CircleGeometry, Color, DoubleSide, Euler, Group, LatheGeometry, Matrix4, Mesh, MeshBasicMaterial, NearestFilter, PlaneGeometry, Quaternion, RingGeometry, SRGBColorSpace, SplineCurve, TorusGeometry, Vector2, Vector3 } from 'three';
import { EYE } from './room-map';
import type { Body, Noise, Spot } from './room-tasks';

type V = [number, number, number];
interface Kit { group: Group; light: (at: V, normal: V) => V; front: number; back: number; out: number; mid: number }

const LATEX = new Color('#dcb972'), MILK = new Color('#eee6cf');

/** Un emballage noir au filet doré ; `tear` : la déchirure, ou -1 s'il est encore fermé. */
export const foil = (tear: number) => {
  const board = Object.assign(document.createElement('canvas'), { width: 20, height: 20 }), pen = board.getContext('2d')!;
  pen.fillStyle = '#101114'; pen.fillRect(0, 0, 20, 20);
  pen.fillStyle = '#7d662c'; for (const [x, y, w, h] of [[2, 17, 16, 1], [2, 4, 1, 13]]) pen.fillRect(x, y, w, h);
  pen.fillStyle = '#b8933a'; for (const [x, y, w, h] of [[8, 8, 5, 2], [7, 12, 7, 1]]) pen.fillRect(x, y, w, h);
  pen.fillStyle = '#b9c0bd'; // l'intérieur argenté, au bord de la déchirure
  if (tear >= 0) for (let i = 0; i < 20; i++) { const cut = tear === 0 ? 7 - i + (i % 3) : tear === 1 ? 3 + ((i * 7) % 4) - (i >> 3) : 5 + ((i * 5) % 3) - i * 0.4, deep = Math.max(0, Math.round(cut)); if (!deep) continue; pen.fillRect(i, 0, 1, deep + 1); pen.clearRect(i, 0, 1, deep); }
  return new MeshBasicMaterial({ map: Object.assign(new CanvasTexture(board), { magFilter: NearestFilter, colorSpace: SRGBColorSpace }), vertexColors: true, alphaTest: 0.5, side: DoubleSide });
};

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
  // un dernier, resté pendu au bord de l'étagère
  {
    const edge = back + out * 0.2, z = mid - 0.18, line = [new Vector3(edge - out * 0.045, 1.052, z), new Vector3(edge - out * 0.02, 1.054, z)];
    for (let i = 0; i <= 13; i++) line.push(new Vector3(edge + out * (0.004 + 0.004 * Math.sin(i / 3)), 1.05 - (i / 13) * 0.17, z + Math.sin(i / 4) * 0.006));
    limp(line, (u) => u < 0.1 ? new Vector3(0, 1, 0) : new Vector3(out, 0, 0), 0.024);
  }

  // --- Encore roulés : un petit anneau, la pointe au milieu ---
  for (const [ahead, side, lean] of [[0.64, 0.06, 0.1], [0.5, -0.27, 0.05], [0.96, -0.3, -0.1]]) {
    const { x, z } = at(ahead, side), place = new Matrix4().compose(new Vector3(x, 0.009, z), new Quaternion().setFromEuler(new Euler(-Math.PI / 2 + lean, 0, side * 9)), new Vector3(1, 1, 1));
    group.add(new Mesh(lay(new TorusGeometry(0.0275, 0.0068, 6, 14).applyMatrix4(place), () => LATEX), latex));
    group.add(new Mesh(lay(new RingGeometry(0, 0.024, 12).applyMatrix4(place), () => LATEX.clone().multiplyScalar(0.4), 0.1), film));
  }

  // --- Les emballages : noirs, un filet doré, déchirés chacun autrement ---
  const foils = [0, 1, 2].map(foil), scrap = new MeshBasicMaterial({ vertexColors: true, side: DoubleSide });
  [[0.7, -0.17, 0.5], [0.46, 0.24, 5.2], [-0.2, 0.16, 4.3]].forEach(([ahead, side, turn], i) => {
    const { x, z } = at(ahead, side), lie = (size: number, dx: number, dz: number, spin: number) => new PlaneGeometry(size, size * (size < 0.05 ? 0.35 : 1)).applyMatrix4(new Matrix4().makeRotationY(spin).multiply(new Matrix4().makeRotationX(-Math.PI / 2 + (i % 2 ? 0.07 : -0.05)))).translate(x + dx, 0.009 + (i % 3) * 0.002, z + dz);
    group.add(new Mesh(lay(lie(0.09, 0, 0, turn), () => new Color('#ffffff'), 0.35), foils[i % 3]));
    if (i % 2 === 0) group.add(new Mesh(lay(lie(0.049, Math.cos(turn) * 0.074, Math.sin(turn) * 0.074, turn + 1), () => new Color('#22242a')), scrap)); // le coin arraché
  });

  // --- L'espresso martini : un verre en V, le café noir, la mousse et ses trois grains. Trois gorgées et il est vide ---
  const x = back + out * 0.105, z = mid - 0.27, y = 1.051, FOOT = 0.076, GULPS = [1, 0.78, 0.5, 0], LIFT = 0.6, SIP = 0.95;
  const glass = new Group(), drink = new Group(); glass.position.set(x, y, z); drink.position.y = FOOT; glass.add(drink); group.add(glass);
  /** Éclairé là où il est posé, puis ramené à son pied pour pouvoir le prendre en main. */
  const put = (g: BufferGeometry, tint: Color, lift: number, m: MeshBasicMaterial, into: Group = glass) => {
    lay(g.translate(x, y, z), () => tint, lift).translate(-x, into === drink ? -y - FOOT : -y, -z);
    const mesh = new Mesh(g, m); into.add(mesh); return mesh;
  };
  const turned = (line: [number, number][]) => new LatheGeometry(line.map(([wide, up]) => new Vector2(wide, up)), 14), ring = (wide: number, thin: number, up: number) => new TorusGeometry(wide, thin, 4, 20).rotateX(Math.PI / 2).translate(0, up, 0);
  const solid = new MeshBasicMaterial({ vertexColors: true, side: DoubleSide }), pane = (opacity: number, depthWrite: boolean) => new MeshBasicMaterial({ vertexColors: true, transparent: true, opacity, side: DoubleSide, depthWrite });
  const GLASS = new Color('#dcebe4'), clear = pane(0.34, false), shine = pane(0.75, true);
  put(turned([[0.0035, 0.004], [0.003, 0.045], [0.0045, 0.074]]), GLASS, 0.2, shine); // la tige
  put(turned([[0.036, 0.002], [0.012, 0.004], [0.003, 0.008]]), GLASS, 0.1, clear);
  put(ring(0.036, 0.0016, 0.002), GLASS, 0.2, shine);
  put(turned([[0.0525, 0.148], [0.0615, 0.162]]), GLASS, 0.2, clear).renderOrder = 2;
  put(ring(0.0615, 0.0014, 0.162), GLASS, 0.35, shine);
  const stained = put(turned([[0.005, 0.075], [0.0535, 0.1485]]), new Color('#e2d2b4'), 0.2, pane(0.13, false)); stained.renderOrder = 2; stained.visible = false; // la trace de mousse, dès la première gorgée
  put(turned([[0.006, FOOT], [0.031, 0.114], [0.0475, 0.139]]), new Color('#2a1208'), 0.3, solid, drink);
  put(turned([[0.0475, 0.139], [0.0535, 0.148]]), new Color('#c08a4c'), 0.3, solid, drink);
  const board = Object.assign(document.createElement('canvas'), { width: 64, height: 64 }), pen = board.getContext('2d')!; pen.scale(2, 2);
  const dabs = (color: string, list: number[][]) => { pen.fillStyle = color; for (const [a, b, w, h] of list) pen.fillRect(a, b, w, h); };
  dabs('#ecd9b4', [[0, 0, 32, 32]]);
  dabs('#f7ebd0', [[6, 5, 9, 3], [18, 9, 8, 2], [5, 17, 5, 4], [19, 22, 7, 2]]);
  dabs('#cfae7a', [[9, 11, 1, 1], [23, 14, 1, 1], [7, 23, 2, 1], [14, 27, 1, 1], [22, 26, 1, 1], [26, 18, 1, 1], [12, 5, 1, 1], [20, 4, 1, 1], [4, 13, 1, 1]]);
  for (const [a, b, turn] of [[16, 10.5, -0.2], [10.5, 18.5, 0.35], [20.5, 19.5, -0.6]]) { // un grain : ovale, bombé, fendu au milieu
    const bean = (color: string, w: number, h: number, dy = 0) => { pen.fillStyle = color; pen.beginPath(); pen.ellipse(0, dy, w, h, 0, 0, Math.PI * 2); pen.fill(); };
    pen.save(); pen.translate(a, b); pen.rotate(turn); bean('#b98f58', 4.1, 3.1, 0.6); bean('#2b130a', 3.9, 2.8); bean('#4a2413', 2.7, 1, -1.3); bean('#8f5b34', 3.3, 0.35, 0.1); pen.restore();
  }
  put(new CircleGeometry(0.0535, 18).rotateX(-Math.PI / 2).rotateY((-out * Math.PI) / 2).translate(0, 0.1485, 0), new Color('#ffffff'), 0.4, new MeshBasicMaterial({ map: Object.assign(new CanvasTexture(board), { magFilter: NearestFilter, colorSpace: SRGBColorSpace }), vertexColors: true }), drink);
  // les grains, restés au fond du verre vide
  const dregs = put(turned([[0, 0.079], [0.009, 0.081], [0.011, 0.086]]), new Color('#2b130a'), 0.3, solid); dregs.visible = false;

  let gulps = 0, t = -1, heard = false;
  const home = new Vector3(x, y, z), up = new Vector3(0, 1, 0), mouth = new Vector3(), lean = new Vector3(), ease = (k: number) => k * k * (3 - 2 * k);
  const self = {
    noise: ((_: Noise) => {}) as (what: Noise) => void,
    get gulps() { return gulps; },
    /** Le verre est vide et reposé. */
    get finished() { return t < 0 && gulps >= GULPS.length - 1; },
    /** Une gorgée : on ne marche pas, et aucun mot ne s'affiche. */
    get busy() { return t >= 0; },
    spots: (me: Body): Spot[] => t >= 0 || gulps >= GULPS.length - 1 || (me.x - front) * out > 0 || Math.abs(me.z - mid) > 0.45 ? [] : [{ word: 'drink', x, z, act: () => { t = 0; heard = false; } }],
    live: (dt: number, me: Body, calm: boolean) => {
      if (t < 0) return;
      t += dt;
      const sip = Math.max(0, Math.min(1, (t - LIFT) / SIP)), near = ease(Math.max(0, Math.min(1, t < LIFT + SIP ? t / LIFT : 1 - (t - LIFT - SIP) / LIFT)));
      if (t >= LIFT && !heard) { heard = true; self.noise('sip'); }
      if (sip > 0) stained.visible = true;
      const level = GULPS[gulps] + (GULPS[gulps + 1] - GULPS[gulps]) * sip;
      drink.scale.setScalar(Math.max(0.001, level)); drink.visible = level > 0.02; dregs.visible = !drink.visible;
      if (!calm) { // du bord de l'étagère à la bouche, et retour
        const [ahead, side] = [Math.sin(me.turn), Math.cos(me.turn)];
        mouth.set(me.x + ahead * 0.21, EYE - 0.24 + Math.max(-0.12, me.tilt * 0.16), me.z + side * 0.21);
        glass.position.lerpVectors(home, mouth, near); glass.position.y += Math.sin(near * Math.PI) * 0.05;
        const tip = near * (0.12 + 0.75 * Math.sin(Math.PI * Math.min(1, sip * 1.02)) * (0.75 + gulps * 0.2));
        glass.quaternion.setFromUnitVectors(up, lean.set(-ahead * Math.sin(tip), Math.cos(tip), -side * Math.sin(tip)));
      }
      if (t < LIFT * 2 + SIP) return;
      t = -1; gulps++; glass.position.copy(home); glass.quaternion.identity(); self.noise('clink');
    }
  };
  return self;
};
export type Drink = ReturnType<typeof buildTraces>;
