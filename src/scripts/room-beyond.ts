// L'autre pièce, derrière la porte secrète. Pour l'instant une salle vide et noire, en attendant la vraie.
import { BoxGeometry, BackSide, BufferAttribute, Color, Mesh, MeshBasicMaterial, PlaneGeometry, Scene } from 'three';

const SIZE = { width: 4, depth: 5.5, height: 2.8 };
/** On arrive dos à la porte, au milieu du mur du fond (z = 0). Mêmes repères que le plan : x vers la droite, z devant soi. */
export const ARRIVAL = { x: 0, z: 0.5, turn: 0 };

export function buildBeyond() {
  const scene = new Scene(), { width: W, depth: D, height: H } = SIZE;
  scene.background = new Color('#000000');
  const g = new BoxGeometry(W, H, D, 24, 18, 32).translate(0, H / 2, -D / 2), p = g.attributes.position, tint: number[] = [];
  for (let i = 0; i < p.count; i++) {
    const far = Math.hypot(p.getX(i), p.getY(i) * 0.9, p.getZ(i)), k = 0.012 + 0.13 / (0.7 + far * far * 1.1); // la lumière passe sous la porte
    tint.push(k * 1.0, k * 0.78, k * 0.5);
  }
  g.setAttribute('color', new BufferAttribute(new Float32Array(tint), 3));
  const flat = (w: number, h: number, y: number, z: number, color: string) => { const m = new Mesh(new PlaneGeometry(w, h).rotateY(Math.PI), new MeshBasicMaterial({ color })); m.position.set(0, y, -z); scene.add(m); };
  scene.add(new Mesh(g, new MeshBasicMaterial({ vertexColors: true, side: BackSide })));
  flat(0.8, 2.06, 1.07, 0.02, '#071009'); flat(0.8, 0.035, 0.0175, 0.022, '#ffd9a0');
  const wall = (x0: number, x1: number, z0: number, z1: number) => ({ x0, x1, z0, z1 });
  return { scene, walls: [wall(-W, W, -1, 0), wall(-W, W, D, D + 1), wall(-W, -W / 2, -1, D + 1), wall(W / 2, W, -1, D + 1)] };
}
