// Deux personnes qui s'embrassent, debout dans une cabine (`kiss` dans room-map.ts) : une blouse grise et des lunettes, un uniforme sombre et un béret bordeaux. Elles ne voient rien d'autre ; on peut refermer la porte.
// Tout est en volumes simples, comme sur une vieille console. Chaque corps se dessine dans son repère : `x` vers l'autre, `y` vers le haut, `z` vers la porte.
import { BoxGeometry, BufferAttribute, type BufferGeometry, Color, CylinderGeometry, DoubleSide, Group, LatheGeometry, Matrix4, Mesh, MeshBasicMaterial, Quaternion, SphereGeometry, TorusGeometry, Vector2, Vector3 } from 'three';

type V = [number, number, number];
interface Kit { group: Group; light: (at: V, normal: V) => V; x: number; z: number; out: number }

const HALF = 0.182; // du milieu à chaque corps
const NECK = 1.475;

export const buildKiss = ({ group, light, x, z, out }: Kit) => {
  const material = new MeshBasicMaterial({ vertexColors: true, side: DoubleSide });
  const figure = (side: 1 | -1, tall: number) => {
    const body = new Group(), head = new Group(), place = new Matrix4().makeBasis(new Vector3(0, 0, -side), new Vector3(0, 1, 0), new Vector3(out, 0, 0)).scale(new Vector3(1, tall, 1)).setPosition(x, 0, z + side * HALF);
    const holder = new Group(); holder.matrixAutoUpdate = false; holder.matrix.copy(place); holder.add(body); body.add(head); group.add(holder);
    head.position.set(0.071, NECK, 0);
    const add = (g: BufferGeometry, tint: string | ((p: Vector3) => string), into: Group = body) => {
      const { position: p, normal: n } = g.attributes, c: number[] = [], at = new Vector3(), up = new Vector3(), own = new Vector3(), shades = new Map<string, Color>();
      for (let i = 0; i < p.count; i++) {
        own.fromBufferAttribute(p, i); at.copy(own); if (into === head) at.add(head.position); at.applyMatrix4(place); up.fromBufferAttribute(n, i).transformDirection(place);
        const name = typeof tint === 'string' ? tint : tint(own), color = shades.get(name) ?? new Color(name), l = light([at.x, Math.max(0.02, at.y), at.z], [up.x, up.y, up.z]); shades.set(name, color);
        const form = 0.86 + 0.2 * up.y + 0.16 * up.x * out; // le modelé : plus clair vers le haut et vers la porte
        c.push(color.r * (0.12 + l[0]) * form, color.g * (0.12 + l[1]) * form, color.b * (0.12 + l[2]) * form);
      }
      g.setAttribute('color', new BufferAttribute(new Float32Array(c), 3));
      const mesh = new Mesh(g, material); into.add(mesh); return mesh;
    };
    /** Un volume tourné, aplati d'avant en arrière et penché vers l'autre. */
    const turned = (line: [number, number][], flat = 0.62, lean = 0.06) => {
      const g = new LatheGeometry(line.map(([w, y]) => new Vector2(w, y)), 12).scale(flat, 1, 1), p = g.attributes.position;
      for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) + lean * Math.max(0, (p.getY(i) - 0.95) / 0.5));
      g.computeVertexNormals(); return g;
    };
    const limb = (points: V[], widths: number[], tint: string, into: Group = body) => points.slice(1).forEach((to, i) => {
      const [a, b] = [new Vector3(...points[i]), new Vector3(...to)], d = b.clone().sub(a), turn = new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), d.clone().normalize());
      add(new CylinderGeometry(widths[i + 1], widths[i], d.length(), 8, 2).applyQuaternion(turn).translate(...a.add(b).multiplyScalar(0.5).toArray()), tint, into);
      if (i < points.length - 2) add(new SphereGeometry(widths[i + 1] * 1.02, 8, 6).translate(...to), tint, into);
    });
    const ball = (at: V, size: V, tint: string, into = body, turn = 0) => add(new SphereGeometry(1, 10, 8).scale(...size).rotateZ(turn).translate(...at), tint, into);
    const slab = (at: V, size: V, tint: string, into = body, turn: V = [0, 0, 0]) => add(new BoxGeometry(...size).rotateX(turn[0]).rotateY(turn[1]).rotateZ(turn[2]).translate(...at), tint, into);

    /** Le crâne : la mâchoire se resserre, le menton avance. Le même moule, un peu plus grand, sert à la barbe et aux cheveux. */
    const skull = (grow: number, from = 0, to = Math.PI, tip = 0, shift: V = [0, 0, 0]) => {
      const g = new SphereGeometry(1, 14, 12, 0, Math.PI * 2, from, to - from).rotateZ(tip), p = g.attributes.position;
      for (let i = 0; i < p.count; i++) { const [a, b, c] = [p.getX(i), p.getY(i), p.getZ(i)], low = Math.max(0, -b); p.setXYZ(i, (a * (a < 0 ? 0.1 : 0.088) * (1 - low * (a < 0 ? 0.38 : 0.1)) + low * 0.012) * grow + shift[0], b * 0.122 * grow + 0.125 + shift[1], c * 0.078 * (1 - low * 0.3) * grow + shift[2]); }
      g.computeVertexNormals(); return g;
    };
    const face = (skin: string, blush: string, brow: string) => {
      add(new CylinderGeometry(0.047, 0.055, 0.15, 8, 1).rotateZ(-0.16).translate(-0.03, 0.0, 0), skin, head);
      add(skull(1), (p) => p.x > 0.03 && Math.abs(p.z) > 0.03 && p.y < 0.125 && p.y > 0.075 ? blush : skin, head); // un peu de rouge aux joues
      add(new CylinderGeometry(0.004, 0.0155, 0.05, 5, 1).rotateZ(-0.38).translate(0.089, 0.128, 0), skin, head);
      for (const s of [-1, 1]) {
        ball([-0.012, 0.122, s * 0.077], [0.017, 0.028, 0.009], skin, head, 0.15);
        slab([0.066, 0.143, s * 0.0485], [0.03, 0.0065, 0.014], '#3a2119', head, [0, s * 0.62, -0.1]); // les yeux fermés
        slab([0.069, 0.166, s * 0.047], [0.036, 0.0085, 0.013], brow, head, [0, s * 0.62, 0.12]);
      }
    };
    return { body, head, add, turned, limb, ball, slab, skull, face };
  };

  // --- La blouse : cheveux bruns en désordre, barbe courte, lunettes rouges, col roulé ---
  const a = figure(1, 1);
  {
    const { add, turned, limb, ball, slab, skull, face, head } = a, COAT = '#a9aaa3', FOLD = '#8d8f88', PANTS = '#4d3c2e', SKIN = '#d39a74', HAIR = '#46301f', WOOL = '#2b2d2c', GLOVE = '#8b8d88';
    for (const s of [-1, 1]) { limb([[-0.01, 0.75, s * 0.09], [0.0, 0.42, s * 0.1], [-0.02, 0.08, s * 0.105]], [0.085, 0.068, 0.055], PANTS); ball([0.005, 0.045, s * 0.105 - 0.02], [0.135, 0.052, 0.05], '#1b1712'); }
    add(turned([[0.262, 0.56], [0.235, 0.78], [0.2, 0.98], [0.188, 1.08], [0.208, 1.22], [0.222, 1.34], [0.19, 1.42], [0.085, 1.475]]), (p) => Math.abs(Math.sin(Math.atan2(p.z, p.x) * 6)) > 0.8 && p.y < 0.95 ? FOLD : COAT);
    add(turned([[0.253, 0.565], [0.0, 0.58]]), '#6f716a');
    slab([0.075, 0.86, 0.215], [0.12, 0.012, 0.012], FOLD, a.body, [0, 0.25, 0]); slab([0.075, 0.79, 0.222], [0.12, 0.14, 0.012], '#9c9d96', a.body, [0, 0.25, 0]); // la poche
    for (const i of [0, 1, 2, 3]) add(new TorusGeometry(0.056, 0.0125, 5, 12).rotateX(Math.PI / 2).rotateZ(-0.2).translate(0.044 + i * 0.004, 1.462 + i * 0.017, 0), i % 2 ? '#3a3d3b' : WOOL); // le col roulé, à côtes
    add(new CylinderGeometry(0.068, 0.096, 0.06, 12, 1, true).scale(0.86, 1, 1.05).rotateZ(-0.3).translate(0.046, 1.45, 0), '#b7b8b1'); // le col de la blouse
    limb([[0.045, 1.375, 0.2], [0.06, 1.13, 0.275], [0.29, 1.055, 0.245]], [0.072, 0.06, 0.046], COAT); ball([0.045, 1.378, 0.195], [0.078, 0.07, 0.07], COAT);
    add(new CylinderGeometry(0.0745, 0.0735, 0.014, 8, 1, true).rotateX(-0.28).translate(0.05, 1.27, 0.232), '#b4493a'); // un liseré rouge
    ball([0.345, 1.05, 0.226], [0.056, 0.032, 0.036], GLOVE, a.body, -0.1); for (const i of [0, 1, 2]) limb([[0.38, 1.066 - i * 0.02, 0.222], [0.425, 1.062 - i * 0.021, 0.2]], [0.0125, 0.0105], GLOVE);
    limb([[0.045, 1.375, -0.2], [0.17, 1.24, -0.27], [0.36, 1.27, -0.2]], [0.072, 0.06, 0.046], COAT);
    face(SKIN, '#c98768', HAIR);
    add(skull(1.045, Math.PI * 0.6, Math.PI, 0.1), HAIR, head);
    add(skull(1.12, 0, Math.PI * 0.52, 0.52, [-0.012, 0.003, 0]), (p) => Math.sin(Math.atan2(p.z, p.x + 0.02) * 13 + p.y * 40) > 0.3 ? '#573620' : HAIR, head);
    for (const [px, py, pz, big, turn] of [[-0.085, 0.2, 0.045, 1, 0.9], [-0.105, 0.155, 0.02, 1.1, 1.2], [-0.04, 0.245, 0.04, 1, 0.3], [0.02, 0.252, 0.02, 1, -0.2], [0.066, 0.226, 0.035, 0.8, -0.8], [-0.075, 0.12, 0.062, 1, 1.3], [-0.095, 0.07, 0.04, 1.1, 1.5], [-0.06, 0.05, 0.062, 0.9, 1.4], [-0.02, 0.22, 0.072, 0.9, 0.6], [0.035, 0.215, 0.066, 0.8, -0.4]]) ball([px, py, pz], [0.036 * big, 0.019 * big, 0.022], py * 100 % 2 > 1 ? '#573620' : HAIR, head, turn); // des mèches en désordre
    for (const s of [-1, 1]) ball([-0.002, 0.1, s * 0.074], [0.02, 0.045, 0.01], HAIR, head); // les favoris
    ball([-0.085, 0.07, 0], [0.04, 0.065, 0.062], HAIR, head, 0.2);
    for (const [px, py, pz, turn] of [[0.082, 0.196, 0.026, -1.15], [0.086, 0.19, -0.012, -1.25], [0.07, 0.186, 0.056, -1.0], [-0.105, 0.03, 0.03, 1.5]]) ball([px, py, pz], [0.032, 0.013, 0.017], HAIR, head, turn); // la frange
    for (const s of [-1, 1]) { // les lunettes
      add(new TorusGeometry(0.021, 0.0032, 4, 10).scale(1, 0.72, 1).rotateY(s * 0.95).translate(0.076, 0.141, s * 0.043), '#8e2a22', head);
      limb([[0.064, 0.147, s * 0.061], [-0.012, 0.145, s * 0.0835]], [0.0036, 0.0036], '#8e2a22', head);
    }
  }

  // --- L'uniforme : béret, foulard et gants bordeaux, cheveux courts cendrés, cartouchière ---
  const b = figure(-1, 1.01);
  {
    const { add, turned, limb, ball, slab, skull, face, head } = b, GREEN = '#4e5046', DARK = '#3c3d36', SKIN = '#e3b99c', ASH = '#84795f', BLACK = '#1b1a19', RED = '#681b24', GOLD = '#c29b48', LEATHER = '#2c2622';
    for (const s of [-1, 1]) { limb([[0, 0.8, s * 0.09], [0.005, 0.58, s * 0.104], [-0.012, 0.42, s * 0.1]], [0.092, 0.1, 0.068], DARK); limb([[-0.012, 0.45, s * 0.1], [-0.02, 0.08, s * 0.103]], [0.074, 0.055], BLACK); ball([0.005, 0.045, s * 0.103 + 0.02], [0.135, 0.052, 0.048], BLACK); add(new TorusGeometry(0.06, 0.01, 4, 10).rotateX(Math.PI / 2).translate(-0.02, 0.11, s * 0.103), LEATHER); }
    add(turned([[0.238, 0.74], [0.215, 0.9], [0.182, 1.04], [0.2, 1.18], [0.224, 1.34], [0.192, 1.42], [0.08, 1.47]]), GREEN);
    add(turned([[0.23, 0.745], [0, 0.76]]), DARK);
    add(turned([[0.194, 1.0], [0.197, 1.06]], 0.66), LEATHER); slab([0.112, 1.03, 0.128], [0.05, 0.045, 0.012], GOLD, b.body, [0, 0.75, 0]);
    slab([0.035, 0.895, 0.222], [0.085, 0.17, 0.03], LEATHER, b.body, [0, 0.1, 0.06]); slab([0.034, 0.955, 0.226], [0.098, 0.05, 0.034], '#3a322c', b.body, [0, 0.1, 0.06]); // l'étui, vide
    slab([-0.086, 0.87, 0.17], [0.085, 0.12, 0.012], '#565849', b.body, [0, -0.96, 0]);
    { // la cartouchière, en travers du buste
      const belt: V[] = [[0.13, 1.39, -0.07], [0.158, 1.28, 0.04], [0.142, 1.18, 0.12], [0.072, 1.1, 0.182], [-0.03, 1.07, 0.198]];
      limb(belt, [0.019, 0.019, 0.019, 0.019, 0.019], LEATHER);
      for (let i = 0; i < 14; i++) { const u = (i / 14) * (belt.length - 1), k = Math.floor(u), [m, n] = [belt[k], belt[k + 1]], q = m.map((v, j) => v + (n[j] - v) * (u - k)); limb([[q[0] + 0.012, q[1] - 0.016, q[2] + 0.012], [q[0] + 0.014, q[1] + 0.02, q[2] + 0.014]], [0.0062, 0.005], GOLD); }
    }
    slab([0.075, 1.24, 0.175], [0.085, 0.012, 0.012], DARK, b.body, [0, 0.4, 0]); for (const i of [0, 1, 2]) slab([0.115 - i * 0.024, 1.275, 0.168 + i * 0.012], [0.018, 0.014, 0.01], [RED, GOLD, '#4b6d8a'][i], b.body, [0, 0.5, 0]);
    for (const [wide, thick, up, tip] of [[0.074, 0.027, 1.462, -0.3], [0.066, 0.024, 1.492, -0.08], [0.061, 0.018, 1.522, -0.26]]) add(new TorusGeometry(wide, thick, 6, 12).rotateX(Math.PI / 2).rotateZ(tip).translate(0.05, up, 0), up === 1.492 ? '#7a2630' : RED); // le foulard
    add(new CylinderGeometry(0.086, 0.108, 0.045, 12, 1, true).scale(0.82, 1, 1.08).rotateZ(-0.3).translate(0.046, 1.436, 0), GREEN);
    for (const s of [-1, 1]) slab([0.045, 1.437, s * 0.165], [0.075, 0.014, 0.12], RED, b.body, [s * 0.32, 0, 0]);
    limb([[0.045, 1.37, 0.2], [0.13, 1.225, 0.292], [0.262, 1.41, 0.2]], [0.07, 0.057, 0.045], GREEN); ball([0.045, 1.372, 0.195], [0.076, 0.07, 0.068], GREEN);
    limb([[0.243, 1.385, 0.212], [0.282, 1.44, 0.186]], [0.052, 0.045], RED); ball([0.297, 1.478, 0.146], [0.036, 0.05, 0.024], RED, b.body, -0.35); // la main sur la nuque et la joue
    for (const i of [0, 1, 2, 3]) limb([[0.283 + i * 0.017, 1.505 - i * 0.008, 0.136], [0.302 + i * 0.022, 1.56 - i * 0.017, 0.106]], [0.0115, 0.0095], RED);
    limb([[0.045, 1.37, -0.2], [0.18, 1.22, -0.27], [0.4, 1.3, -0.18]], [0.07, 0.057, 0.045], GREEN);
    face(SKIN, '#d89c84', '#6f634c');
    add(skull(1.06, 0, Math.PI * 0.56, 0.62, [-0.008, 0, 0]), (p) => Math.sin(Math.atan2(p.z, p.x + 0.02) * 19) > 0.25 ? '#978b6f' : ASH, head);
    for (const s of [-1, 1]) slab([0.012, 0.128, s * 0.076], [0.022, 0.05, 0.008], ASH, head, [0, 0, 0.1]);
    // le béret : un bord noir, la toile bombée qui retombe vers l'arrière
    add(new CylinderGeometry(0.1, 0.103, 0.018, 16, 1, true).scale(1.02, 1, 0.86).rotateZ(0.2).translate(-0.012, 0.193, 0), BLACK, head);
    const felt = new SphereGeometry(1, 16, 10).scale(0.132, 0.045, 0.112), q = felt.attributes.position;
    for (let i = 0; i < q.count; i++) q.setY(i, q.getY(i) + (q.getX(i) > 0 ? q.getX(i) * 0.12 : q.getX(i) * -0.1) + (q.getX(i) < -0.06 ? (q.getX(i) + 0.06) * 0.75 : 0));
    felt.computeVertexNormals(); add(felt.rotateZ(0.2).translate(-0.028, 0.226, 0), (p) => p.y < 0.205 ? '#4f131b' : RED, head);
  }

  // Les visages se croisent, chacun penché d'un côté.
  const pose = (time: number) => {
    const slow = Math.sin(time * 0.9), turn = Math.sin(time * 0.53 + 1), press = Math.sin(time * 1.7) * 0.5 + 0.5;
    a.head.rotation.set(0.24 + slow * 0.06, 0.1 + turn * 0.05, -0.05 - press * 0.035); b.head.rotation.set(-0.1 - slow * 0.06, -0.34 + turn * 0.04, 0.02 + press * 0.025);
    a.body.rotation.z = -0.008 - 0.007 * Math.sin(time * 0.6); b.body.rotation.z = -0.008 + 0.007 * Math.sin(time * 0.6);
    a.body.scale.y = 1 + 0.003 * Math.sin(time * 1.5); b.body.scale.y = 1 + 0.003 * Math.sin(time * 1.3 + 2);
  };
  pose(0);
  return { live: (time: number, calm: boolean) => { if (!calm) pose(time); } };
};
