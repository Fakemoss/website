// La console jetée : une poubelle en métal dans le coin de l'entrée, du papier froissé, et un petit écran resté allumé dessous. « Look », puis « Pick up ».
// Le jeu lui-même est dans `arcade/` ; il ne se charge qu'à ce moment-là (room.ts).
import { AdditiveBlending, BoxGeometry, BufferAttribute, type BufferGeometry, CanvasTexture, CylinderGeometry, DoubleSide, Group, IcosahedronGeometry, Mesh, MeshBasicMaterial, NearestFilter, PlaneGeometry, Sprite, SpriteMaterial, SRGBColorSpace } from 'three';
import type { Body, Noise, Spot } from './room-tasks';

type V = [number, number, number];
interface Kit { group: Group; light: (at: V, normal: V) => V }
export const BIN = { x: 7.42, z: 0.36, high: 0.66, wide: 0.21 };

export const buildConsole = ({ group, light }: Kit) => {
  const place = new Group(); place.position.set(BIN.x, 0, BIN.z); group.add(place);
  const seed = { at: 23 }, chance = () => { seed.at = (seed.at * 16807) % 2147483647; return seed.at / 2147483647; };
  /** La lumière de la salle, posée une fois pour toutes sur chaque facette. */
  const paint = (raw: BufferGeometry, tint: V, at: V = [0, 0, 0], inside = false, turn = 0) => {
    const g = (raw.index ? raw.toNonIndexed() : raw).rotateY(turn).translate(...at); g.computeVertexNormals(); const p = g.attributes.position, n = g.attributes.normal, c = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) { const s = inside ? -1 : 1, l = light([BIN.x + p.getX(i), p.getY(i), BIN.z + p.getZ(i)], [s * n.getX(i), s * n.getY(i), s * n.getZ(i)]), deep = inside ? 0.25 + 0.5 * Math.max(0, p.getY(i) / BIN.high) : 1; for (let k = 0; k < 3; k++) c[i * 3 + k] = l[k] * tint[k] * deep; }
    g.setAttribute('color', new BufferAttribute(c, 3)); return new Mesh(g, new MeshBasicMaterial({ vertexColors: true, side: DoubleSide }));
  };
  const { high, wide } = BIN, metal: V = [0.66, 0.7, 0.72];
  place.add(paint(new CylinderGeometry(wide, wide * 0.82, high, 14, 3, true), metal, [0, high / 2, 0]), paint(new CylinderGeometry(wide * 0.96, wide * 0.8, high - 0.02, 14, 2, true), metal, [0, high / 2, 0], true));
  for (const [y, r] of [[high - 0.012, wide * 1.06], [high * 0.62, wide * 0.97], [0.02, wide * 0.87]]) place.add(paint(new CylinderGeometry(r, r, 0.026, 14, 1, true), [0.84, 0.88, 0.9], [0, y, 0]));
  const ball = (x: number, y: number, z: number, r: number, tint: V) => { const g = new IcosahedronGeometry(r, 1), p = g.attributes.position, moved = new Map<string, number>(); for (let i = 0; i < p.count; i++) { const k = [p.getX(i), p.getY(i), p.getZ(i)].map((v) => v.toFixed(3)).join(), s = moved.get(k) ?? 0.66 + chance() * 0.5; moved.set(k, s); p.setXYZ(i, p.getX(i) * s, p.getY(i) * s, p.getZ(i) * s); } return paint(g, tint, [x, y, z]); };
  for (let i = 0; i < 13; i++) { const a = i * 2.4, r = wide * 0.72 * Math.sqrt(chance()); place.add(ball(Math.cos(a) * r, high - 0.17 + chance() * 0.07, Math.sin(a) * r, 0.06 + chance() * 0.022, i % 4 ? [0.95, 0.94, 0.88] : [0.72, 0.62, 0.48])); }
  place.add(ball(-0.3, 0.05, 0.16, 0.05, [0.95, 0.94, 0.88]), ball(0.1, 0.045, 0.33, 0.045, [0.9, 0.88, 0.8]));
  const cup = paint(new CylinderGeometry(0.04, 0.03, 0.11, 9, 1, true), [0.86, 0.3, 0.26]); cup.rotation.set(0.9, 0, 0.7); cup.position.set(-0.1, high - 0.05, -0.1); place.add(cup);

  // --- La console : une dalle, deux poignées, un écran ---
  const pad = new Group(); place.add(pad);
  const solid = (w: number, h: number, d: number, x: number, y: number, z: number, color: string) => { const m = new Mesh(new BoxGeometry(w, h, d), new MeshBasicMaterial({ color })); m.position.set(x, y, z); pad.add(m); return m; };
  solid(0.2, 0.115, 0.016, 0, 0, 0, '#17151c'); for (const s of [-1, 1]) { solid(0.045, 0.118, 0.02, s * 0.12, 0, 0, '#3f6a55'); solid(0.022, 0.022, 0.014, s * 0.12, s * -0.026, 0.014, '#17151c'); solid(0.02, 0.02, 0.008, s * 0.12, s * 0.026, 0.012, '#d9c98f'); }
  const c = Object.assign(document.createElement('canvas'), { width: 32, height: 18 }), g = c.getContext('2d')!; g.fillStyle = '#8d2648'; g.fillRect(0, 0, 32, 18); g.fillStyle = '#28406b'; g.beginPath(); g.moveTo(19, 0); g.lineTo(32, 0); g.lineTo(32, 18); g.lineTo(13, 18); g.fill(); g.fillStyle = '#ffd84d'; g.fillRect(3, 3, 11, 2); g.fillRect(18, 3, 11, 2); g.fillStyle = '#f5ead0'; g.fillRect(8, 7, 3, 8); g.fillRect(21, 7, 3, 8); g.fillRect(11, 9, 4, 1); g.fillRect(17, 9, 4, 1);
  const map = new CanvasTexture(c); map.magFilter = NearestFilter; map.colorSpace = SRGBColorSpace; const face = new MeshBasicMaterial({ map, side: DoubleSide }), glass = new Mesh(new PlaneGeometry(0.184, 0.1), face); glass.position.z = 0.0095; glass.scale.x = -1; // la salle est en miroir
  pad.add(glass);
  const h = Object.assign(document.createElement('canvas'), { width: 64, height: 64 }), q = h.getContext('2d')!, halo = q.createRadialGradient(32, 32, 2, 32, 32, 32); halo.addColorStop(0, '#ff9fc4'); halo.addColorStop(0.4, '#7a2c5a55'); halo.addColorStop(1, '#0000'); q.fillStyle = halo; q.fillRect(0, 0, 64, 64);
  const glow = new Sprite(new SpriteMaterial({ map: new CanvasTexture(h), blending: AdditiveBlending, transparent: true, depthWrite: false })); glow.scale.set(0.75, 0.6, 1); glow.position.set(0, high - 0.02, 0); place.add(glow);

  let up = 0, t = 0; const state = { found: false, held: false };
  const settle = () => { pad.position.set(-0.02, high - 0.09 + 0.1 * up, 0.02 + 0.02 * up); pad.rotation.set(-1.25 + 0.6 * up, -0.5 - 0.25 * up, 0.6 - 0.48 * up, 'YXZ'); };
  settle();
  const kit = {
    state, noise: undefined as ((what: Noise, much?: number) => void) | undefined, play: () => {},
    wall: { x0: BIN.x - 0.2, x1: BIN.x + 0.2, z0: BIN.z - 0.2, z1: BIN.z + 0.2 },
    spots: (me: Body): Spot[] => state.held || me.z > 1.95 ? [] : [{ word: state.found ? 'pick' : 'look', x: BIN.x, z: BIN.z, act: () => { if (!state.found) { state.found = true; kit.noise?.('paper'); } else if (up > 0.6) { state.held = true; pad.visible = glow.visible = false; kit.play(); } } } as Spot],
    /** Reposée : elle retourne sur le papier. */
    back: () => { state.held = false; pad.visible = glow.visible = true; },
    live: (dt: number, calm: boolean) => { t += dt; if (state.found && up < 1) { up = calm ? 1 : Math.min(1, up + dt * 1.6); settle(); } const k = calm ? 0.8 : 0.72 + 0.2 * Math.sin(t * 1.9) + (Math.sin(t * 7.1) > 0.96 ? -0.3 : 0); face.color.setScalar(0.55 + 0.45 * k); (glow.material as SpriteMaterial).opacity = k * 0.8; }
  };
  return kit;
};
export type Found = ReturnType<typeof buildConsole>;
