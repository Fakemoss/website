// La fin de la pièce, une seule fois, quand la dernière bougie s'éteint. On ne marche plus : c'est la salle qui nous emporte.
// Tiré en arrière hors de la cabine, puis tout le long du couloir, pendant que la lumière saute et que les portes claquent sans arrêt ; le noir avance depuis le fond ; le silence ; les mains (room-hands.ts) ; puis les néons reviennent un par un.
import { type Body as Shape, WHEN } from './room-dog';
import type { Mesh, MeshBasicMaterial, BufferGeometry } from 'three';
import type { Door } from './room-build';
import type { Noise } from './room-tasks';

interface Body { x: number; z: number; turn: number; tilt: number }
interface Kit { neons: Mesh<BufferGeometry, MeshBasicMaterial>[]; doors: Door[] }
const soft = (u: number) => { const k = Math.min(1, Math.max(0, u)); return k * k * (3 - 2 * k); };

/** On est arraché de la cabine, puis traîné jusqu'au bout. */
const PULL = 0.75, DRAG = 1.3, FAR = 5.5;
/** Le noir qui avance : quand, et jusqu'où. Après le dernier, plus rien, jusqu'à `BACK`. */
const DARK: [number, number][] = [[4.95, 6.3], [5.45, 3.4], [5.9, 0]];
/** Ce qui nous saute dessus : le chien en pleine lumière, son ombre puis les mains, ses yeux puis les mains, ou les mains seules. */
export const ENDING: 'dog' | 'shadow' | 'eyes' | 'hands' = 'dog' as 'dog' | 'shadow' | 'eyes' | 'hands';
export const SHAPE: Shape = ENDING === 'dog' ? 'full' : ENDING === 'shadow' ? 'shadow' : 'none';
const { out: OUT, run: RUN } = WHEN[SHAPE], CURTAINS = ENDING !== 'hands', HOLD = ENDING !== 'dog';
/** Le faux calme : quand il commence, quand le rideau crève, quand on nous attrape. */
const HUSH = 8.6, BURST = HUSH + 0.72, CATCH = CURTAINS ? BURST + RUN : HUSH + 1.55;
/** Dans le silence, un peu de lumière : quand, combien de temps, combien. Les mains partout ; plus rien, tout est calme ; puis elles nous tiennent. */
const LOOK: [number, number, number][] = [[6.9, 0.8, 0.2], [HUSH, CURTAINS ? 0.72 + OUT : 1.3, 0.32], [CATCH - 0.02, HOLD ? 1.25 : 0, 0.32]];
const BACK = CATCH + (HOLD ? 2.7 : 1.7), EACH = 0.17, END = BACK + 2.2;
/** D'où l'on voit ça : au milieu des portes, à hauteur d'homme. */
export const SPOT = { z: 2.75, tilt: -0.2, close: 4.3 };
/** Les sauts de lumière : quand, ce qui reste, combien de temps. Jamais plus de trois par seconde (épilepsie) : garder cet écart. */
const DIPS: [number, number, number][] = [[0.28, 0.5, 0.1], [0.75, 0.05, 0.16], [1.4, 0.2, 0.12], [1.76, 0.06, 0.1], [2.12, 0.3, 0.16], [2.62, 0.04, 0.13], [2.97, 0.25, 0.09], [3.33, 0.05, 0.18], [3.82, 0.15, 0.1], [4.17, 0.03, 0.14], [4.52, 0.2, 0.1]];
/** Le battement des portes, en secondes. */
const BEAT = 0.92;
/** Où l'on est tiré : à l'entrée du couloir, au-dessus des cabines, d'où l'on voit tout. */
const VIEW = { x: 4.95, z: 1.35, lift: 1.05, tilt: -0.17 };

export const buildFinale = ({ neons, doors }: Kit) => {
  const tubes = neons.map((m) => m.material.color.clone());
  const moving = doors.filter((d) => (d.turn || d.ajar) && !d.taken && !d.slam), from = new Map<Door, number>(), slams = new Map<Door, number>(), done = new Set<string>();
  const set = (d: Door, open: number) => { if (d.open === open) return; d.open = d.goal = open; (d.turn ?? d.ajar)!(open); };
  /** La dernière fois qu'une porte claque : quand le noir arrive sur elle. */
  const last = (d: Door, i: number) => DARK.find(([, z]) => d.mid > z)![0] - 0.02 + (i % 4) * 0.05;
  let t = -1, heard = -1, start: Body = { x: 0, z: 0, turn: 0, tilt: 0 };
  /** La lumière d'un de ces instants. */
  const look = (i: number) => { const [at, long, much] = LOOK[i], u = t - at; return u < 0 || u > long ? 0 : much * Math.min(1, u / 0.03) * (i === 1 && u > 0.12 && u < 0.2 ? 0.45 : 1); };
  const once = (key: string, at: number, act: () => void) => { if (t >= at && !done.has(key)) { done.add(key); act(); } };

  const self = {
    noise: (_: Noise): void => {}, flush: () => {},
    /** `dim` fait sauter la lumière, `dark` met le noir, `near` dit jusqu'où l'on voit encore dans le couloir ; `lift`, `roll` et `wide` : le regard monte, penche et s'élargit. */
    ready: false, seen: -1, run: -1, held: -1, lit: 0,
    dim: 1, dark: 0, near: 100, lift: 0, roll: 0, wide: 0,
    get time() { return t; },
    get busy() { return t >= 0 && t < END; },
    get over() { return t >= END; },
    /** L'installation se tait : 1 pour rien, 0 pour le silence. */
    get voices() { return !self.busy ? 1 : t < DARK[2][0] ? 0.3 : t < BACK + 0.6 ? 0 : soft((t - BACK - 0.6) / 1.4); },
    get water() { return !self.busy || t < DARK[2][0] ? 1 : 0; },
    begin: (me: Body) => { if (t >= 0) return; t = 0; start = { ...me }; start.turn = Math.atan2(Math.sin(me.turn), Math.cos(me.turn)); for (const d of moving) from.set(d, d.open); },
    live: (dt: number, me: Body, calm: boolean) => {
      if (!self.busy) return;
      t = Math.min(END, t + dt);
      if (calm) { // animations réduites : un fondu au noir, un fondu de retour
        if (t > 9.8) t = END;
        const k = self.ready ? soft((t - 2.6) / 1.2) * (1 - soft((t - 4.4) / 1.2)) : 0; self.lit = 0.16 * k; self.seen = k > 0 ? 1 : -1; // les mains, une fois, sans bouger
        self.dark = t >= END ? 0 : soft(t / 1.6) * (1 - soft((t - 6) / 3)) - self.lit;
        if (t > 1.8 && !done.has('calm')) { done.add('calm'); for (const d of moving) set(d, 0); Object.assign(me, { x: VIEW.x, z: 2, turn: 0, tilt: 0 }); }
        return;
      }
      // --- Le corps : arraché, traîné en arrière de plus en plus vite, puis reposé à l'entrée ---
      if (!self.ready && t > 6.6 && t < BACK) t = BACK; // les mains n'ont pas pu se charger
      const pull = soft((t - PULL) / (DRAG - PULL)), u = Math.min(1, Math.max(0, (t - DRAG + 0.15) / (FAR - DRAG))), drag = u < 0.8 ? u ** 1.5 * 1.118 : 1 - (1 - u) ** 2 * 5 * (1 - 0.8 ** 1.5 * 1.118), rest = soft((t - BACK - 0.1) / (END - BACK - 0.3));
      me.x = start.x + (VIEW.x - start.x) * pull; me.z = start.z + (VIEW.z - start.z) * drag + 0;
      me.turn = start.turn * (1 - pull); me.tilt = (start.tilt * (1 - pull) + VIEW.tilt * drag) * (1 - rest); self.lift = VIEW.lift * drag * (1 - rest);
      if (t > 6.3) { // dans le noir, on nous a reposé au milieu des portes
        const h = Math.max(0, t - CATCH), down = HOLD && t < BACK - 0.3 && self.ready ? soft((h - 0.35) / 0.7) : 0;
        me.z = t > HUSH - 0.4 && t < BACK - 0.3 && self.ready ? SPOT.close : SPOT.z; me.tilt = SPOT.tilt * (1 - rest) - 0.3 * down + (t > HUSH - 0.4 && t < BACK ? 0.06 + 0.12 * soft((t - CATCH + 0.4) / 0.4) : 0); self.lift = -0.6 * down;
      }
      self.wide = 16 * soft((t - PULL) / 0.6) * (1 - soft((t - DRAG) / (FAR - DRAG))) + (t > 6.3 ? 0 : 10 * drag); // le couloir s'étire
      let jolt = 0; for (const at of [PULL, ...DARK.map(([a]) => a)]) if (t >= at) jolt = Math.max(jolt, Math.exp(-(t - at) * 7));
      const tremble = t > DRAG && t < DARK[2][0] ? 0.25 : 0;
      const fight = look(2) ? 1 : 0, rush = CURTAINS && t > BURST && t < CATCH ? 0.12 + 0.6 * soft((t - CATCH + 1) / 1) : 0;
      self.roll = Math.max(jolt, tremble, rush * 0.6, fight * 0.7) * 0.045 * Math.sin(t * 41) + fight * 0.42 * soft((t - CATCH - 0.35) / 0.8); me.tilt += Math.max(jolt, tremble, rush, fight * 0.8) * 0.03 * Math.sin(t * 53);
      // --- Les portes : elles s'ouvrent et claquent, encore et encore, jusqu'à ce que le noir les atteigne ---
      moving.forEach((d, i) => {
        const was = from.get(d)!, end = last(d, i), own = !!d.turn && Math.abs(d.mid - start.z) < 0.5 && Math.abs(d.x - start.x) < 1, first = own ? 1.55 : 0.85 + Math.abs(d.mid - start.z) * 0.07 + (i % 3) * 0.13;
        const beats = (t - first) / BEAT, k = beats - Math.floor(beats), swung = 0.85 * soft(k / 0.62) * (1 - Math.min(1, Math.max(0, (k - 0.84) / 0.1)) ** 2);
        // au départ elle est ouverte ou fermée : la première fois, elle part de là ; la sienne s'ouvre d'abord pour laisser passer
        const open = t < first ? (own ? Math.max(was, soft((t - 0.4) / 0.3)) : was) : beats < 1 ? Math.max(swung, (own ? 1 : was) * (k < 0.84 ? 1 : 1 - Math.min(1, (k - 0.84) / 0.1) ** 2)) : swung;
        set(d, open * (1 - Math.min(1, Math.max(0, (t - end) / 0.08)) ** 2));
        const count = t >= end + 0.08 ? 99 : beats < 0 ? 0 : Math.floor(beats + 0.06);
        if (count > (slams.get(d) ?? 0)) { slams.set(d, count); if (t - heard > 0.085) { heard = t; self.noise('slam'); } }
      });
      // --- La lumière ---
      once('pull', PULL, () => { self.flush(); self.noise('boom'); });
      DARK.forEach(([at], i) => once(`dark${i}`, at, () => self.noise('boom')));
      for (const i of [3, 5, 7, 9]) once(`buzz${i}`, DIPS[i][0], () => self.noise('buzz'));
      let near = 100; for (const [at, z] of DARK) if (t >= at) near = z - me.z; self.near = t >= BACK || look(0) + look(1) + look(2) > 0 ? 100 : Math.max(0.1, near);
      self.dim = 1; for (const [at, left, long] of DIPS) { const v = t - at; if (v >= 0) self.dim = Math.min(self.dim, v < long ? left : left + (1 - left) * Math.min(1, (v - long) / 0.07)); }
      const power = (i: number) => (t < DARK[2][0] ? 1 : soft((t - BACK - i * EACH) / 0.12)); // ils reviennent un par un
      neons.forEach((m, i) => m.material.color.copy(tubes[i]).multiplyScalar(0.04 + 0.96 * power(i)));
      self.lit = look(0) + look(1) + look(2);
      if (self.lit) neons[1].material.color.copy(tubes[1]);
      self.dark = 1 - neons.reduce((sum, _, i) => sum + power(i), 0) / neons.length - self.lit;
      const on = (i: number) => (self.ready && look(i) ? t - LOOK[i][0] : -1);
      self.held = on(2); self.seen = self.held >= 0 ? 1 + self.held : on(0); self.run = CURTAINS && self.ready && t > BURST && t < CATCH + 1.3 ? t - BURST : -1;
      if (self.ready) {
        once('crowd', LOOK[0][0], () => { self.noise('buzz'); self.noise('crawl'); }); once('hold', CATCH - 0.02, () => { if (HOLD) { self.noise('grab'); self.noise('crawl'); } self.noise('boom'); }); once('hush', HUSH, () => self.noise('buzz'));
        if (CURTAINS) { once('burst', BURST, () => { self.noise('rip'); }); if (HOLD) once('dark', BURST + OUT, () => self.noise('buzz')); once('chase', CATCH - 0.98, () => { self.noise('gallop'); self.noise('bark'); }); }
      }
    }
  };
  return self;
};
export type Finale = ReturnType<typeof buildFinale>;
