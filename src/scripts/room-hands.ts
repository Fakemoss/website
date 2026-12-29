// Les mains de la fin (room-finale.ts) : elles sortent sous les portes et par-dessus, puis tiennent le visiteur.
// Un seul bras, `hands.bin` (compressé), fait par tools/hands/exporter.py à partir de MakeHuman (CC0), en trois poses : griffes, grande ouverte, serrée.
import { BufferAttribute, BufferGeometry, DoubleSide, Group, HemisphereLight, Matrix4, Mesh, MeshPhongMaterial, type PerspectiveCamera, PointLight, Scene, Vector3 } from 'three';
import data from '../assets/room/hands.bin?url';
import type { Door } from './room-build';

type V = [number, number, number];
/** Un bras : son coude, vers où il va, le dos de la main ; `far` : la course ; `late` : son retard. */
interface Arm { mesh: Mesh; from: Vector3; way: Vector3; back: Vector3; left: boolean; size: number; far: number; late: number; beat: number }
const frame = new Matrix4(), side = new Vector3(), up = new Vector3();
/** Pose le bras : `x` vers la main, `y` vers le dos de la main. */
const place = ({ mesh, from, way, back, left, size }: Arm, slide: number, sway = 0) => {
  side.crossVectors(way, back).normalize(); const x = up.copy(way).addScaledVector(side, sway).normalize().clone(), z = side.crossVectors(x, back).normalize().clone(), y = up.crossVectors(z, x).clone();
  frame.makeBasis(x, y, left ? z.negate() : z).scale(side.setScalar(size)).setPosition(from.x + x.x * slide, from.y + x.y * slide, from.z + x.z * slide); mesh.matrix.copy(frame);
};

export const buildHands = async (doors: Door[], ahead: number) => {
  const r = await fetch(data); if (!r.ok || !r.body) throw new Error(String(r.status));
  const bytes = await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(), [n, faces] = new Uint32Array(bytes, 0, 2); let at = 8;
  const take = (Kind: Int16ArrayConstructor | Uint16ArrayConstructor | Int8ArrayConstructor | Uint8ArrayConstructor, size: number, count: number, by: number) => {
    const a = new Kind(bytes, at, size * count), b = new Float32Array(size * count); at += a.byteLength; for (let i = 0; i < count; i++) for (let k = 0; k < size; k++) b[i * size + k] = a[k * count + i] * by; return b;
  };
  const p = [0, 1, 2].map(() => take(Int16Array, 3, n, 1 / 20000)), index = Uint16Array.from(take(Uint16Array, 3, faces, 1)), up3 = [0, 1, 2].map(() => take(Int8Array, 3, n, 1 / 127)), paint = take(Uint8Array, 4, n, 1 / 255);
  const color = new Float32Array(n * 3); for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) color[i * 3 + k] = paint[i * 4 + k] * (0.18 + 0.82 * paint[i * 4 + 3]);
  const less = (a: Float32Array, b: Float32Array) => new BufferAttribute(a.map((v, i) => v - b[i]), 3), g = new BufferGeometry();
  g.setIndex(new BufferAttribute(index, 1)); g.setAttribute('position', new BufferAttribute(p[0], 3)); g.setAttribute('normal', new BufferAttribute(up3[0], 3)); g.setAttribute('color', new BufferAttribute(color, 3));
  g.morphAttributes = { position: [less(p[1], p[0]), less(p[2], p[0])], normal: [less(up3[1], up3[0]), less(up3[2], up3[0])] }; g.morphTargetsRelative = true;
  const skin = new MeshPhongMaterial({ vertexColors: true, side: DoubleSide, shininess: 90, specular: '#2f3734' });

  const night = new Scene(), room = new Group(), grip = new Group(); room.scale.z = -1; night.add(room, grip);
  const lamp = new PointLight('#d8fff0', 0, 0, 1.1), low = new HemisphereLight('#9fd8c0', '#0c1a14', 0), front = new PointLight('#e6fff6', 0, 0, 1.2); lamp.position.set(4.9, 3.3, ahead + 1.7); front.position.set(0.12, 0.42, 0.1); room.add(lamp); night.add(low); grip.add(front);
  const arm = (home: Group, from: V, way: V, back: V, left: boolean, far: number, late: number): Arm => {
    const mesh = new Mesh(g, skin); mesh.matrixAutoUpdate = false; mesh.frustumCulled = false; home.add(mesh);
    return { mesh, from: new Vector3(...from), way: new Vector3(...way).normalize(), back: new Vector3(...back), left, far, late, size: home === grip ? 1 : 1.35, beat: (home.children.length * 2.399) % 6.28 };
  };
  let seed = 7; const any = (a: number, b: number) => { seed = (seed * 16807) % 2147483647; return a + ((b - a) * seed) / 2147483647; };
  // --- Sous chaque porte, et par-dessus ---
  const crowd: Arm[] = [];
  for (const d of doors) if (d.mid > ahead - 0.2) {
    for (const [i, off] of [-0.27, -0.02, 0.25].entries()) crowd.push(arm(room, [d.x - d.out * 0.46, 0.1, d.mid + off + any(-0.05, 0.05)], [d.out, -0.02, any(-0.45, 0.45)], [0, 1, any(-0.3, 0.3)], i % 2 === 0, any(0.2, 0.62), any(0, 0.3)));
    for (const off of [any(-0.3, -0.08), any(0.08, 0.3)]) crowd.push(arm(room, [d.x - d.out * 0.4, 2.36, d.mid + off], [d.out, any(-0.24, -0.06), any(-0.4, 0.4)], [0, 1, 0], off > 0, any(0.1, 0.42), any(0.08, 0.4)));
  }
  // --- Devant les yeux : d'où elles viennent, et où se pose la paume. Le repère de l'œil : x à droite, y en haut, -z devant ---
  const HOLD: [V, V, number][] = [[[0.34, -0.7, -0.5], [0.1, -0.13, -0.4], 0], [[-0.36, -0.66, -0.5], [-0.12, -0.05, -0.37], 0.05], [[-0.95, 0.12, -0.55], [-0.15, 0.14, -0.41], 0.12], [[0.95, 0.2, -0.52], [0.14, 0.12, -0.36], 0.17], [[0.06, 0.95, -0.5], [0.0, 0.2, -0.38], 0.26], [[0.8, -0.5, -0.42], [0.06, 0.0, -0.31], 0.36], [[-0.75, -0.42, -0.4], [-0.03, -0.09, -0.29], 0.45]];
  const near = HOLD.map(([a, b, late], i) => { const w = new Vector3(...b).sub(new Vector3(...a)).normalize(); return arm(grip, [b[0] - w.x * 0.4, b[1] - w.y * 0.4, b[2] - w.z * 0.4], [w.x, w.y, w.z], [0, 0.12, -1], i % 2 === 1, 0.85, late); });
  const bend = (a: Arm, open: number, shut: number) => { a.mesh.morphTargetInfluences![0] = open; a.mesh.morphTargetInfluences![1] = shut; };

  return {
    night,
    /** `seen` et `held` : le temps depuis qu'elles sont sorties, ou -1 ; `lit` : la lumière qu'elles reçoivent. */
    live: (eye: PerspectiveCamera, seen: number, held: number, lit: number, calm: boolean) => {
      room.visible = seen >= 0; grip.visible = held >= 0; lamp.intensity = seen >= 0 ? 34 * lit : 0; low.intensity = 3.4 * lit; front.intensity = held >= 0 ? 2 * lit : 0;
      if (seen >= 0) for (const a of crowd) {
        const t = calm ? 1 : seen, u = Math.min(1, Math.max(0, (t - a.late) / 0.16)), claw = Math.sin(t * 13 + a.beat);
        place(a, a.far * (1 - (1 - u) ** 3) - 0.6 * (1 - u) + (calm ? 0 : 0.045 * Math.sin(t * 9 + a.beat * 2)), calm ? 0 : 0.13 * Math.sin(t * 7 + a.beat)); bend(a, Math.max(0, claw) * 0.9, Math.max(0, -claw) * 0.35);
      }
      if (held >= 0) {
        grip.position.copy(eye.position); grip.quaternion.copy(eye.quaternion);
        for (const a of near) {
          const u = Math.min(1, Math.max(0, (held - a.late) / 0.09)), hug = Math.min(1, Math.max(0, (held - a.late - 0.12) / 0.3)), shut = Math.min(1, Math.max(0, (held - 0.75) / 0.25));
          place(a, -a.far * (1 - u) ** 2 + 0.05 * shut + 0.012 * Math.sin(held * 34 + a.beat), 0.05 * Math.sin(held * 23 + a.beat)); bend(a, (1 - hug) * 1.05, hug * 0.32 + 0.1 * Math.sin(held * 17 + a.beat) * hug);
          a.mesh.matrix.elements[14] += 0.1 * shut; // elles se referment sur les yeux
        }
      }
    }
  };
};
export type Hands = Awaited<ReturnType<typeof buildHands>>;
