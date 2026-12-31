// La clé de la porte au portrait : posée sur l'étagère de la cabine que quelqu'un nous ouvre (room-favour.ts), « Take ». Elle ouvre, au bout des urinoirs, la chambre froide et le majordome (room-butler.ts).
import { AdditiveBlending, BackSide, BoxGeometry, BufferAttribute, BufferGeometry, CanvasTexture, Color, CylinderGeometry, DoubleSide, ExtrudeGeometry, Group, Matrix4, Mesh, MeshBasicMaterial, PlaneGeometry, Shape, Path, Sprite, SpriteMaterial, type Texture } from 'three';
import type { Door } from './room-build';
import type { Body, Noise, Place, Spot } from './room-tasks';
import { AISLE } from './room-map';

type V = [number, number, number];
interface Kit { group: Group; light: (at: V, normal: V) => V; place: Place; doors: Door[]; portrait: Texture }
const soft = (u: number) => { const k = Math.min(1, Math.max(0, u)); return k * k * (3 - 2 * k); };

/** La serrure : la clé arrive, entre, tourne, puis la porte bâille. */
const COME = 0.9, IN = 1.35, TWIST = 2.05, GAPE = 4.2, AJAR = 0.13;
/** La porte au portrait : milieu, largeur, hauteur, et sa serrure. */
export const PORTRAIT = { x: 1, width: 0.95, height: 2.12, lock: 0.862, level: 1.025 };

/** La clé : un anneau en losange, une longue tige, un panneton entaillé. L'anneau en haut, l'origine au milieu. */
const forge = (l: V) => {
  const p: number[] = [], c: number[] = [], brass = new Color('#c9a45c'), dark = new Color('#7a5a2a'), pale = new Color('#f4dfa4');
  const add = (g: BufferGeometry, m = new Matrix4()) => {
    const flat = (g.index ? g.toNonIndexed() : g).applyMatrix4(m); flat.computeVertexNormals(); const at = flat.attributes.position.array, n = flat.attributes.normal.array;
    for (let i = 0; i < at.length; i += 3) {
      const worn = Math.sin(at[i] * 310 + at[i + 1] * 190) * Math.sin(at[i + 1] * 420 - at[i] * 150), up = n[i + 1] * 0.45 + n[i] * -0.3 + Math.abs(n[i + 2]) * 0.35, tint = brass.clone().lerp(up > 0 ? pale : dark, Math.min(1, Math.abs(up) * 0.85)).lerp(dark, Math.max(0, worn) * 0.35);
      p.push(at[i], at[i + 1], at[i + 2]); c.push(...[tint.r, tint.g, tint.b].map((v, k) => v * Math.min(1.5, 0.5 + l[k] * 0.46)));
    }
  };
  const cut = (points: [number, number][], hole?: [number, number][]) => {
    const s = new Shape(); points.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y))); s.closePath();
    if (hole) { const h = new Path(); hole.forEach(([x, y], i) => (i ? h.lineTo(x, y) : h.moveTo(x, y))); h.closePath(); s.holes.push(h); }
    return new ExtrudeGeometry(s, { depth: 0.007, bevelEnabled: true, bevelSize: 0.0022, bevelThickness: 0.0022, bevelSegments: 1 }).translate(0, 0, -0.0035);
  };
  add(cut([[0, 0.106], [0.052, 0.066], [0.03, 0.04], [-0.03, 0.04], [-0.052, 0.066]], [[0, 0.088], [-0.031, 0.065], [-0.022, 0.054], [0.022, 0.054], [0.031, 0.065]]));
  add(new CylinderGeometry(0.0062, 0.0068, 0.148, 8), new Matrix4().makeTranslation(0, -0.031, 0));
  add(new CylinderGeometry(0.0095, 0.0095, 0.012, 8), new Matrix4().makeTranslation(0, 0.034, 0)); add(new CylinderGeometry(0.0088, 0.0088, 0.006, 8), new Matrix4().makeTranslation(0, 0.02, 0));
  add(cut([[0.003, -0.104], [0.042, -0.104], [0.042, -0.092], [0.026, -0.092], [0.026, -0.085], [0.036, -0.085], [0.036, -0.077], [0.026, -0.077], [0.026, -0.07], [0.042, -0.07], [0.042, -0.06], [0.003, -0.06]]));
  const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(p), 3)); g.setAttribute('color', new BufferAttribute(new Float32Array(c), 3));
  return new Mesh(g, new MeshBasicMaterial({ vertexColors: true, side: DoubleSide }));
};

export const buildKey = ({ group, light, place, doors, portrait }: Kit) => {
  const { front, back, out, mid, z0, z1 } = place, rest = { x: back + out * 0.125, y: 1.0575, z: mid - 0.285 };
  const dull = (hex: string, k = 1) => new MeshBasicMaterial({ color: new Color(hex).multiplyScalar(k) });
  const board = Object.assign(document.createElement('canvas'), { width: 32, height: 32 }), pen = board.getContext('2d')!, round = pen.createRadialGradient(16, 16, 0, 16, 16, 16);
  round.addColorStop(0, 'rgba(255,255,255,1)'); round.addColorStop(0.4, 'rgba(255,255,255,.3)'); round.addColorStop(1, 'rgba(255,255,255,0)'); pen.fillStyle = round; pen.fillRect(0, 0, 32, 32);
  const blur = new CanvasTexture(board), halo = (color: string, size: number, opacity: number) => { const s = new Sprite(new SpriteMaterial({ map: blur, color, transparent: true, opacity, blending: AdditiveBlending, depthWrite: false })); s.scale.setScalar(size); return s; };

  // --- La clé, posée sur l'étagère ---
  const l = light([rest.x, 1.08, rest.z], [0, 1, 0]), key = forge(l), lain = new Group(), glow = halo('#ffdf9a', 0.34, 0.16), under = new Mesh(new PlaneGeometry(0.12, 0.29).rotateX(-Math.PI / 2), new MeshBasicMaterial({ map: blur, color: '#04110a', transparent: true, opacity: 0.8, depthWrite: false }));
  key.scale.setScalar(1.15); key.rotation.x = -Math.PI / 2; glow.position.y = 0.03; under.position.y = -0.0065; lain.add(key, glow, under); lain.position.set(rest.x, rest.y, rest.z); lain.rotation.y = 0.42; group.add(lain);

  // --- La porte au portrait : elle a maintenant un battant, et du noir derrière ---
  const { x: px, width, height, lock, level } = PORTRAIT, hinge = px - width / 2, face = AISLE.to - 0.02;
  const panel = new PlaneGeometry(width, height, 3, 6).translate(width / 2, height / 2, 0), shade: number[] = [];
  for (let i = 0; i < panel.attributes.position.count; i++) shade.push(...light([hinge + panel.attributes.position.getX(i), panel.attributes.position.getY(i), face], [0, 0, -1]));
  panel.setAttribute('color', new BufferAttribute(new Float32Array(shade), 3));
  const leaf = new Group(), skin = new Mesh(panel, new MeshBasicMaterial({ map: portrait, vertexColors: true, side: BackSide })), edge = new Mesh(new PlaneGeometry(0.055, height).rotateY(Math.PI / 2).translate(width, height / 2, 0.0275), dull('#143d28')); leaf.add(skin, edge); leaf.position.set(hinge, 0, face); group.add(leaf);
  // côté froid : une plaque d'acier et son levier (room-butler.ts dessine ce qu'il y a derrière)
  const steel = new Mesh(new PlaneGeometry(width, height, 4, 8).translate(width / 2, height / 2, 0.055), new MeshBasicMaterial({ color: '#9fb0b3', side: DoubleSide })); leaf.add(steel);
  for (const [w, h, d, x, y, z, c] of [[width - 0.1, 0.03, 0.01, width / 2, 0.12, 0.06, '#7f9093'], [width - 0.1, 0.03, 0.01, width / 2, height - 0.12, 0.06, '#c4d2d4'], [0.05, 0.2, 0.05, lock, level + 0.05, 0.08, '#6c7a7d'], [0.2, 0.035, 0.03, lock - 0.07, level + 0.12, 0.11, '#d5dfe0']] as const) { const m = new Mesh(new BoxGeometry(w, h, d), dull(c)); m.position.set(x, y, z); leaf.add(m); }
  // elle devient une porte comme les autres une fois déverrouillée : fermée le long de x, ouverte vers la chambre froide
  const gateway: Door = { x: hinge, z: face, width: width - 0.01, out: 1, along: 1, mid: AISLE.to, z0: AISLE.to, z1: AISLE.to, open: 0, goal: 0, flat: true }; doors.push(gateway);
  const swing = (open: number) => { gateway.open = open; leaf.rotation.y = (-open * Math.PI) / 2; };

  // --- Où l'on en est ---
  let taken = false, u = -1, grab = 0, from: Body = { x: 0, z: 0, turn: 0, tilt: 0 };
  const inside = (me: Body) => (me.x - front) * out < 0 && me.z > z0 && me.z < z1;

  const self = {
    noise: (() => {}) as (what: Noise, loud?: number, side?: number) => void,
    /** La porte au portrait vient de céder. */
    opened: () => {}, gateway,
    /** On a essayé la porte sans la clé. */
    tried: () => {},
    /** On ne marche plus : la main est sur la serrure. */
    get busy() { return u >= 0 && u < GAPE; },
    get taken() { return taken; },
    get carried() { return taken && u < 0; },
    get state() { return { taken, u, ajar: leaf.rotation.y }; },
    spots: (me: Body): Spot[] => {
      if (self.busy) return [];
      if (!taken && inside(me)) return [{ word: 'take', x: rest.x, z: rest.z, act: () => { taken = true; under.visible = false; self.noise('clink', 1.2); } }];
      if (self.carried && me.x < AISLE.right && me.z > AISLE.to - 1.4) return [{ word: 'unlock', x: px + 0.15, z: AISLE.to, act: () => { u = 0; from = { ...me }; } }];
      if (!taken && me.x < AISLE.right && me.z > AISLE.to - 1.4) return [{ word: 'open', x: px + 0.15, z: AISLE.to, act: () => { self.noise('rattle'); self.tried(); } }];
      return [];
    },
    live: (dt: number, me: Body, eye: number, calm: boolean) => {
      // --- Prise, elle va dans la poche, au même rythme que ce qui sort des distributeurs ---
      if (taken && lain.visible) {
        grab = Math.min(1, grab + dt / (calm ? 0.05 : 0.5)); const k = soft(grab), to = { x: me.x + Math.sin(me.turn) * 0.2, y: eye - 0.42, z: me.z + Math.cos(me.turn) * 0.2 };
        lain.position.set(rest.x + (to.x - rest.x) * k, rest.y + (to.y - rest.y) * k + Math.sin(Math.PI * k) * 0.13, rest.z + (to.z - rest.z) * k); lain.rotation.x = 0.8 * k; glow.material.opacity = 0.16 * (1 - k); if (grab >= 1) lain.visible = false;
      }
      // --- La serrure ---
      if (u >= 0 && u < GAPE) {
        const was = u; u = Math.min(GAPE, u + dt * (calm ? 1.6 : 1)); const at = (s: number) => was < s && u >= s;
        const go = soft(u / 0.9); me.x = from.x + (px + 0.1 - from.x) * go; me.z = from.z + (AISLE.to - 0.82 - from.z) * go; me.turn = from.turn + Math.atan2(Math.sin(-from.turn), Math.cos(-from.turn)) * go; me.tilt = from.tilt + (-0.32 * (1 - soft((u - TWIST - 0.5) / 1)) - from.tilt) * go;
        if (key.parent !== leaf) { leaf.add(key); key.rotation.set(-Math.PI / 2, 0, 0, 'ZXY'); }
        const c = calm ? (u > COME ? 1 : 0) : soft(u / COME), i = calm ? (u > IN ? 1 : 0) : soft((u - COME) / (IN - COME)), tw = calm ? (u > TWIST ? 1 : 0) : soft((u - IN - 0.1) / (TWIST - IN - 0.1));
        key.visible = u > 0.05; key.position.set(lock + 0.05 * (1 - c), level - 0.32 * (1 - c), -0.13 - 0.2 * (1 - c) + 0.075 * i); key.rotation.z = -tw * Math.PI / 2;
        if (at(IN)) self.noise('tap', 0.7); if (at(TWIST - 0.08)) self.noise('lock', 1.2, 0.2); if (at(TWIST + 0.45)) self.noise('creak');
        const g = calm ? (u > TWIST + 0.6 ? 1 : 0) : soft((u - TWIST - 0.5) / (GAPE - TWIST - 0.6)); swing(AJAR * g); gateway.goal = gateway.open; if (at(TWIST)) { gateway.turn = swing; self.opened(); }
      }
    }
  };
  return self;
};
export type Key = ReturnType<typeof buildKey>;
