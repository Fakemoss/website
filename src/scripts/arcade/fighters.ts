// Une fiche par combattant : ce qu'il sait faire, en soixantièmes de seconde et en mètres. Les coups communs, puis les siens.
import type { Name, Pose } from './poses';

export interface Shot { speed: number; high: number; size: number; life: number; damage: number; stun: number; block: number }
export interface Move {
  /** Avant de toucher, pendant, après. */
  start: number; active: number; end: number; damage: number;
  /** Combien de temps l'autre reste sonné, ou occupé à se protéger ; de combien il recule. */
  stun: number; block: number; push: number;
  /** Où ça touche : de, à, bas, haut. */
  reach: [number, number, number, number];
  /** `low` se pare accroupi, `high` debout. */
  kind?: 'mid' | 'low' | 'high';
  /** Envoie en l'air, ou fait tomber. */
  launch?: [number, number]; down?: boolean;
  /** Ce qui peut suivre quand ça a touché. */
  chain?: string[];
  /** Avancer pendant le coup : de, à, vitesse. */
  step?: [number, number, number]; /** Sauter avec. */ rise?: [number, number, number];
  shot?: Shot; /** Encaisse un coup sans s'arrêter : de, à. */ armor?: [number, number]; /** Intouchable : de, à. */ safe?: [number, number];
  /** Touche plusieurs fois, tous les tant. */ hits?: number; every?: number;
  air?: boolean; big?: boolean; /** Compte comme une technique pour charger le coup final. */ skill?: boolean;
  /** Les poses : armer, toucher, et une de plus pour les coups répétés. */
  poses: [Name | Pose, Name | Pose, (Name | Pose)?];
}
export interface Fighter {
  id: string; life: number; /** Attente entre deux techniques, en pas. */ cool: number; walk: number; back: number; dash: number; leap: [number, number]; weight: number; width: number; tall: number;
  body: 'one' | 'two'; colors: [string, string, string]; ink: string; moves: Record<string, Move>; poses?: Partial<Record<Name, Pose>>;
}
const SPECIALS = ['s', 'sf', 'sd', 'super'];
const COMMON: Record<string, Move> = {
  l1: { start: 5, active: 3, end: 8, damage: 32, stun: 15, block: 11, push: 1.5, reach: [0.2, 1.02, 1.1, 1.6], chain: ['l2', 'h', 'cl', 'ch', ...SPECIALS], poses: ['jab0', 'jab1'] },
  l2: { start: 6, active: 3, end: 11, damage: 40, stun: 18, block: 13, push: 2, reach: [0.2, 1.12, 1.05, 1.6], chain: ['h', 'ch', ...SPECIALS], step: [2, 7, 1.6], poses: ['cross0', 'cross1'] },
  h: { start: 12, active: 4, end: 19, damage: 84, stun: 23, block: 16, push: 4, reach: [0.2, 1.42, 0.95, 1.6], chain: SPECIALS, step: [5, 13, 2.6], big: true, poses: ['heavy0', 'heavy1'] },
  cl: { start: 5, active: 3, end: 9, damage: 26, stun: 14, block: 10, push: 1.5, reach: [0.2, 1.0, 0.5, 1.1], kind: 'low', chain: ['ch', 'l2', ...SPECIALS], poses: ['lowJab0', 'lowJab1'] },
  ch: { start: 9, active: 4, end: 21, damage: 66, stun: 20, block: 14, push: 2.5, reach: [0.2, 1.3, 0, 0.5], kind: 'low', down: true, chain: SPECIALS, big: true, poses: ['sweep0', 'sweep1'] },
  al: { start: 5, active: 9, end: 6, damage: 40, stun: 17, block: 12, push: 2, reach: [0.1, 0.95, 0.5, 1.4], kind: 'high', air: true, chain: ['ah'], poses: ['jump', 'airJab1'] },
  ah: { start: 8, active: 7, end: 10, damage: 74, stun: 22, block: 15, push: 3, reach: [0.1, 1.15, 0.1, 1.1], kind: 'high', air: true, big: true, poses: ['airKick0', 'airKick1'] },
  throw: { start: 5, active: 2, end: 24, damage: 120, stun: 0, block: 0, push: 0, reach: [0, 0.98, 0.3, 1.8], poses: ['grab0', 'grab0'] }
};

/** Deux corps gris, en attendant les vrais : le premier vif, à distance ; le second lourd, qui encaisse. */
export const FIGHTERS: Fighter[] = [
  {
    id: 'one', life: 960, cool: 200, walk: 2.5, back: 2, dash: 6.4, leap: [2.9, 7.6], weight: 21, width: 0.34, tall: 1.75, body: 'one', colors: ['#c9ccd6', '#8a86b4', '#ffe9b0'], ink: '#120d14',
    moves: {
      ...COMMON,
      s: { start: 13, active: 2, end: 22, damage: 0, stun: 0, block: 0, push: 0, reach: [0, 0, 0, 0], shot: { speed: 6.6, high: 1.15, size: 0.3, life: 90, damage: 62, stun: 20, block: 14 }, poses: [{ hip: [-0.06, 0.8, 0], root: [30, 4, 0], chest: [10, 6, 0], left: [-0.1, -0.35, 0.3, 30, 0.2], right: [-0.3, -0.4, 0.3, 30, 0.2] }, { hip: [0.12, 0.78, 0], root: [66, 12, 0], chest: [80, 16, 0], head: [82, 8, 0], left: [0.9, 0.02, 0.14, 30, 0, 0, -60], right: [0.9, -0.06, -0.1, 30, 0, 0, -60], footL: [0.44, 0, -0.12, 78, 0] }] },
      sf: { start: 11, active: 16, end: 17, damage: 30, stun: 22, block: 17, push: 1.2, reach: [0.2, 1.2, 0.8, 1.6], step: [4, 26, 4.2], hits: 3, every: 6, chain: ['super'], big: true, poses: ['cross0', 'cross1', 'jab1'] },
      sd: { start: 5, active: 10, end: 30, damage: 92, stun: 30, block: 16, push: 2, reach: [0, 0.95, 0.7, 2.2], launch: [1.8, 6.4], rise: [5, 1.2, 6.6], safe: [0, 7], chain: ['super'], big: true, poses: [{ hip: [0, 0.56, 0], chest: [10, 24, 0], right: [0.1, -0.8, 0.2, 10] }, { hip: [0, 1.02, 0], root: [70, -8, 0], chest: [90, -12, 0], head: [70, -20, 0], left: [-0.2, -0.8, 0.1, 10], right: [0.3, 0.94, 0, 20], footL: [0.1, 0.44, -0.1, 80, 30], footR: [-0.1, 0.06, 0.1, 70, 60] }] },
      super: { start: 9, active: 46, end: 30, damage: 32, stun: 26, block: 20, push: 0.5, reach: [0.1, 1.7, 0.4, 1.9], step: [2, 20, 6], safe: [0, 14], hits: 9, every: 5, launch: [4.2, 6.2], big: true, poses: ['heavy0', 'cross1', 'jab1'] }
    }
  },
  {
    id: 'two', life: 960, cool: 250, walk: 1.8, back: 1.5, dash: 5, leap: [2.4, 7.3], weight: 22, width: 0.42, tall: 1.95, body: 'two', colors: ['#9fa6a0', '#5d6b86', '#ffd9c0'], ink: '#120d14',
    poses: {
      idle: { hip: [0, 0.84, 0], root: [36, 8, 0], chest: [26, 18, 0], head: [70, 8, 0], left: [0.52, -0.42, 0.24, 46, 0.3], right: [0.32, -0.5, 0.2, 52, 0.3], footL: [0.36, 0, -0.14, 66, 0], footR: [-0.38, 0, 0.16, 20, 6] },
      breath: { hip: [0, 0.82, 0], root: [36, 8, 0], chest: [25, 21, 0], head: [70, 9, 0], left: [0.5, -0.47, 0.25, 48, 0.3], right: [0.3, -0.55, 0.22, 54, 0.3], footL: [0.36, 0, -0.14, 66, 0], footR: [-0.38, 0, 0.16, 20, 6] },
      win: { hip: [0, 0.97, 0], root: [10, -4, 0], chest: [0, -10, 0], head: [20, -10, 0], left: [0.55, -0.1, 0.45, 60, 1], right: [-0.55, -0.1, 0.45, 60, 1], footL: [0.24, 0, -0.06, 44, 0], footR: [-0.26, 0, 0.06, -20, 0] }
    },
    moves: {
      ...COMMON,
      l1: { ...COMMON.l1, start: 7, end: 9, damage: 36, reach: [0.2, 1.08, 1.1, 1.7] },
      l2: { ...COMMON.l2, start: 8, end: 12, damage: 44, stun: 19, reach: [0.2, 1.18, 1.05, 1.7] },
      h: { ...COMMON.h, start: 16, end: 22, damage: 92, reach: [0.2, 1.5, 0.9, 1.7], armor: [6, 16] },
      ch: { ...COMMON.ch, start: 11, damage: 70, reach: [0.2, 1.36, 0, 0.55] },
      throw: { ...COMMON.throw, damage: 145, reach: [0, 1.06, 0.3, 1.9] },
      s: { start: 18, active: 5, end: 24, damage: 110, stun: 26, block: 20, push: 5, reach: [0.1, 1.6, 0, 2.1], kind: 'high', armor: [3, 18], step: [6, 18, 3], big: true, chain: ['super'], poses: [{ hip: [-0.06, 0.95, 0], root: [40, -10, 0], chest: [34, -20, 0], left: [0.1, 0.94, 0.16, 20], right: [0, 0.94, -0.1, 20] }, { hip: [0.16, 0.62, 0], root: [66, 30, 0], chest: [72, 50, 0], head: [80, 20, 0], left: [0.9, -0.34, 0.1, 20], right: [0.9, -0.38, -0.08, 20], footL: [0.5, 0, -0.14, 78, 0], footR: [-0.46, 0, 0.16, 50, 46] }] },
      sf: { start: 14, active: 14, end: 20, damage: 82, stun: 26, block: 16, push: 6, reach: [0, 0.95, 0.5, 1.7], step: [8, 28, 6.4], armor: [4, 24], launch: [4.4, 3.4], big: true, chain: ['super'], poses: [{ hip: [-0.14, 0.74, 0], root: [60, 20, 0], chest: [60, 28, 0], left: [0.3, 0, 0.2, 60], right: [0.3, -0.2, 0, 50] }, { hip: [0.16, 0.7, 0], root: [20, 34, 0], chest: [-10, 36, 0], head: [70, 20, 0], left: [0.34, -0.3, 0.44, 30], right: [-0.3, -0.6, 0.3, 20], footL: [0.5, 0.04, -0.12, 76, 10], footR: [-0.56, 0, 0.14, 60, 58] }] },
      sd: { start: 9, active: 6, end: 30, damage: 100, stun: 30, block: 18, push: 2, reach: [0, 1.2, 0.5, 2.3], launch: [1.4, 7], armor: [2, 9], big: true, chain: ['super'], poses: [{ hip: [0, 0.54, 0], root: [40, 20, 0], chest: [20, 36, 0], left: [0.2, -0.9, 0.2, 10], right: [0, -0.92, 0.2, 10] }, { hip: [0.06, 1, 0], root: [60, -10, 0], chest: [56, -22, 0], head: [64, -24, 0], left: [0.4, 0.88, 0.1, 20], right: [0.3, 0.9, -0.1, 20], footL: [0.28, 0, -0.1, 76, 10], footR: [-0.3, 0, 0.14, 40, 40] }] },
      super: { start: 12, active: 40, end: 34, damage: 56, stun: 30, block: 22, push: 0.5, reach: [0.1, 1.8, 0.2, 2.1], step: [3, 22, 5.4], safe: [0, 16], hits: 5, every: 9, launch: [5, 5.6], big: true, poses: ['heavy0', 'heavy1', 'cross0'] }
    }
  }
];
