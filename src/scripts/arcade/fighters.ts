// Une fiche par combattant : ce qu'il sait faire, en soixantièmes de seconde et en mètres. Les coups communs, puis les siens.
import type { Name, Pose } from './poses';

export interface Shot { speed: number; high: number; size: number; life: number; damage: number; stun: number; block: number; /** Rase le sol : ça se pare accroupi, ça se saute. */ floor?: boolean }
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
  /** Le bond vise l'autre, et finit à plat sur lui. */ dive?: boolean; /** D'où ça peut partir pour porter, quand il avance avec. */ range?: number;
  /** S'envoler hors de l'image, suivre l'autre d'en haut, retomber : départ, chute ; `down` : combien de pas pour tomber. */ fly?: { up: number; fall: number; down: number; speed: number; high: number };
  air?: boolean; big?: boolean; /** Compte comme une technique pour charger le coup final. */ skill?: boolean;
  /** Les poses : armer, toucher, et une de plus pour les coups répétés. */
  poses: [Name | Pose, Name | Pose, (Name | Pose)?, Pose?];
}
export interface Fighter {
  id: string; life: number; /** Attente entre deux techniques, en pas. */ cool: number; walk: number; back: number; dash: number; leap: [number, number]; weight: number; /** Ses ailes le retiennent : vitesse de chute la plus grande, touche saut tenue. */ glide?: number; width: number; tall: number;
  /** Soulève à bout de bras ce qu'il attrape. */ lift?: boolean; body: 'alzar' | 'papi'; colors: [string, string, string]; ink: string; aura?: boolean; moves: Record<string, Move>; poses?: Partial<Record<Name, Pose>>;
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

const CROUCHED = { footL: [0.3, 0, -0.16, 78, 0], footR: [-0.3, 0, 0.18, 34, 42] } satisfies Pose;
/** Alzar tient à distance : la queue, la fumée, le vol. Papi, lui, entre dedans. */
export const FIGHTERS: Fighter[] = [
  {
    id: 'alzar', life: 900, cool: 210, walk: 2.3, back: 2.2, dash: 6, leap: [2.9, 7.9], weight: 20, glide: 1.5, width: 0.34, tall: 1.98, body: 'alzar', colors: ['#ffffff', '#6a6394', '#ffe9b0'], ink: '#120d14', aura: true,
    poses: {
      idle: { hip: [0, 0.95, 0], root: [44, 2, 0], chest: [36, 2, 2], head: [70, 12, 0], left: [0.5, -0.5, 0.26, 44, 0.3, 0, -10], right: [0.12, -0.72, 0.34, 52, 0.28, 0, -10], footL: [0.28, 0, -0.12, 74, 0], footR: [-0.3, 0, 0.12, 26, 6], wings: [0.2, -4, 52], tail: [180, 176, 158, 128, -58, -44, -2, 56] },
      breath: { hip: [0, 0.935, 0], root: [44, 2, 0], chest: [35, 5, 2], head: [70, 14, 0], left: [0.49, -0.54, 0.27, 46, 0.3, 0, -10], right: [0.11, -0.76, 0.35, 54, 0.28, 0, -10], footL: [0.28, 0, -0.12, 74, 0], footR: [-0.3, 0, 0.12, 26, 6], wings: [0.25, 1, 49], tail: [180, 178, 166, 140, -58, -42, 4, 62] },
      dash: { hip: [0.14, 0.82, 0], root: [60, 24, 0], chest: [52, 34, 0], head: [80, 8, 0], left: [-0.3, -0.6, -0.1, 10, 0.2], right: [-0.5, -0.5, 0.25, 0, 0.2], footL: [0.5, 0.08, -0.1, 84, -6], footR: [-0.6, 0.04, 0.1, 70, 66], wings: [0.34, -34, 72], tail: [180, 180, 178, 180, -14, -4, 6, 10] },
      retreat: { hip: [-0.1, 0.9, 0], root: [42, -12, 0], chest: [32, -10, 0], head: [70, 6, 0], left: [0.6, -0.1, 0.2, 30, 0.1], right: [0.3, -0.5, 0.3, 40, 0.1], footL: [0.3, 0.2, -0.1, 74, 20], footR: [-0.2, 0.1, 0.12, 40, 40], wings: [0.9, -24, 30], tail: [180, 170, 140, 120, -60, -40, 0, 30] },
      jump: { hip: [0, 0.98, 0], root: [46, 2, 0], chest: [36, 4, 0], left: [0.3, -0.5, 0.2, 40, 0.2], right: [-0.1, -0.7, 0.3, 40, 0.2], footL: [0.16, 0.3, -0.1, 80, 40], footR: [-0.16, 0.06, 0.12, 60, 60], wings: [0.95, -26, 34], tail: [180, 180, 180, 180, -70, -70, -50, -10] },
      fall: { hip: [0, 1, 0], root: [46, 6, 0], chest: [34, 10, 0], left: [0.5, 0.1, 0.2, 50, 0.1], right: [-0.1, -0.1, 0.6, 50, 0.1], footL: [0.2, 0.18, -0.1, 80, 40], footR: [-0.2, 0.1, 0.12, 50, 56], wings: [1, 30, 30], tail: [180, 176, 170, 160, -30, 10, 30, 40] },
      guard: { hip: [-0.05, 0.9, 0], root: [52, -4, 0], chest: [50, 0, 0], head: [78, 14, 0], left: [0.38, 0.14, 0.2, -10, 0.5], right: [0.42, 0.16, -0.18, -6, 0.5], wings: [0.3, -18, -58, 0.16, 0, 52] },
      guardLow: { hip: [-0.08, 0.47, 0], root: [54, 6, 0], chest: [50, 14, 0], head: [78, 14, 0], left: [0.42, 0.06, 0.18, -10, 0.5], right: [0.44, 0.02, -0.2, -6, 0.5], ...CROUCHED, wings: [0.3, -18, -58, 0.16, 0, 52] },
      hurtHigh: { hip: [-0.1, 0.9, 0], root: [36, -10, 0], chest: [14, -24, 0], head: [20, -34, 8], left: [0.55, -0.35, 0.3, 30, 0.2], right: [-0.2, -0.45, 0.5, 40, 0.2], footL: [0.3, 0, -0.12, 72, -8], footR: [-0.4, 0, 0.14, 28, 8], wings: [0.6, -10, 20] },
      flung: { hip: [0, 0.8, 0], root: [40, -66, 0], chest: [26, -84, 0], head: [40, -104, 0], left: [0.5, 0.5, 0.3, 30, 0.1], right: [-0.1, 0.66, 0.5, 40, 0.1], footL: [0.72, 0.72, -0.1, 80, -30], footR: [0.62, 0.36, 0.14, 50, -20], wings: [0.8, 20, 10], tail: [180, 170, 120, 60, -20, 20, 40, 40] },
      lying: { hip: [0, 0.15, 0], root: [14, -88, 0], chest: [8, -90, 0], head: [-16, -88, 0], left: [-0.36, -0.06, -0.72, 0, 0.2], right: [0.3, -0.1, 0.7, 0, 0.2], footL: [0.9, 0.02, -0.14, 60, -60], footR: [0.6, 0, 0.16, 50, 0], wings: [0.5, -10, 4], tail: [30, 20, 40, 60, -5, 0, 0, 4] },
      win: { hip: [0, 0.99, 0], root: [14, -4, 0], chest: [4, -12, 0], head: [18, 10, 0], left: [0.42, -0.5, 0.3, 30, 0.1, 0, -20], right: [-0.42, -0.5, 0.3, 30, 0.1, 0, -20], footL: [0.16, 0, -0.04, 40, 0], footR: [-0.18, 0, 0.06, 0, 0], wings: [1, 16, 8], tail: [180, 150, 90, 30, -60, -40, 10, 50] },
      sulk: { hip: [-0.04, 0.46, 0], root: [30, 18, 0], chest: [24, 44, 0], head: [34, 62, 0], left: [0.3, -0.8, 0.1, 10, 0.5], right: [0.3, -0.78, 0.1, 10, 0.5], footL: [0.3, 0, -0.14, 60, 0], footR: [-0.4, 0, 0.16, 40, 64], wings: [0.1, -24, 20], tail: [180, 170, 120, 70, -60, -10, 0, 0] }
    },
    moves: {
      ...COMMON,
      l1: { ...COMMON.l1, damage: 30, reach: [0.2, 1.14, 1.1, 1.75], poses: [{ chest: [18, 2, 0], root: [36, 2, 0], left: [0.3, 0.5, 0.3, 50, 0.1, 0, -30], right: [0.1, -0.6, 0.3, 40, 0.3] }, { hip: [0.1, 0.92, 0], root: [58, 12, 0], chest: [66, 18, 0], head: [80, 10, 0], left: [0.92, -0.14, 0.04, 30, 0.12, 50, 24], right: [-0.1, -0.6, 0.3, 40, 0.3], wings: [0.3, -10, 60] }] },
      l2: { ...COMMON.l2, start: 7, damage: 42, reach: [0.2, 1.3, 0.8, 1.9], poses: [{ root: [30, 0, 0], chest: [4, 0, 0], head: [70, 8, 0], left: [0.2, -0.6, 0.2, 40, 0.2], right: [-0.3, -0.4, 0.5, 40, 0.1], wings: [0.5, 10, 70, 0.2, 0, 50] }, { hip: [0.14, 0.9, 0], root: [64, 10, 0], chest: [82, 14, 0], head: [82, 10, 0], left: [-0.2, -0.6, -0.3, 30, 0.2], right: [0.2, -0.6, 0.4, 50, 0.2], footR: [-0.4, 0, 0.14, 62, 44], wings: [0.2, 0, 30, 0.62, -38, -62] }] },
      h: { ...COMMON.h, start: 13, damage: 84, reach: [0.2, 1.52, 1.0, 1.9], poses: [{ hip: [0, 0.94, 0], root: [50, -8, 0], chest: [34, 4, 0], left: [0.4, 0, 0.2, 40, 0.3], right: [0, -0.5, 0.4, 40, 0.3], footL: [0.1, 0, -0.1, 84, 10], footR: [0.06, 0.5, 0.14, 70, 40], wings: [0.5, 10, 40] }, { hip: [0.06, 0.98, 0], root: [88, -34, 0], chest: [60, -22, 0], head: [80, 6, 0], left: [0.2, -0.3, -0.5, 40, 0.3], right: [-0.7, -0.1, 0.3, 30, 0.2], footL: [0.02, 0.02, -0.1, 130, 26], footR: [0.84, 1.2, 0.02, 84, 30], wings: [0.8, -6, 40] }] },
      throw: { ...COMMON.throw, damage: 115 },
      // la queue fend l'air, droit devant : le coup le plus long du jeu
      s: { start: 13, active: 4, end: 22, damage: 74, stun: 22, block: 15, push: 4.4, reach: [0.3, 2.3, 0.75, 1.5], chain: ['super'], big: true, poses: [{ hip: [-0.04, 0.86, 0], root: [70, 8, 0], chest: [74, 10, 0], head: [82, 8, 0], left: [0.5, -0.3, 0.2, 40, 0.2], right: [0.3, -0.5, -0.1, 40, 0.2], wings: [0.3, 0, 60], tail: [180, 190, 200, 210, -6, 26, 40, 30] }, { hip: [0.04, 0.84, 0], root: [212, 14, 0], chest: [188, -14, 0], head: [118, 6, 0], left: [-0.5, -0.3, -0.2, 40, 0.1], right: [0.2, -0.5, -0.5, 40, 0.1], footL: [-0.34, 0, -0.06, 170, 20], footR: [0.3, 0, 0.1, 200, 0], wings: [0.34, 10, 40], tail: [30, 6, -2, -2, 8, 6, 3, 2] }] },
      // une vague de fumée qui rase le sol
      sf: { start: 17, active: 2, end: 24, damage: 0, stun: 0, block: 0, push: 0, reach: [0, 0, 0, 0], shot: { speed: 4.9, high: 0.3, size: 0.32, life: 74, damage: 60, stun: 22, block: 15, floor: true }, poses: [{ hip: [-0.06, 0.95, 0], root: [40, -8, 0], chest: [30, -14, 0], head: [70, 0, 0], left: [0.1, 0.86, 0.2, 30, 0.1], right: [-0.1, 0.84, 0.3, 30, 0.1], wings: [0.8, 24, 36] }, { hip: [0.06, 0.6, 0], root: [60, 24, 0], chest: [64, 40, 0], head: [80, 4, 0], left: [0.7, -0.62, 0.1, 20, 0, 0, -40], right: [0.62, -0.66, -0.1, 20, 0, 0, -40], footL: [0.44, 0, -0.14, 78, 0], footR: [-0.42, 0, 0.16, 50, 46], wings: [0.7, -40, 44] }] },
      // elle crochète les jambes et soulève
      sd: { start: 11, active: 5, end: 26, damage: 78, stun: 30, block: 15, push: 2, reach: [0.2, 1.7, 0, 0.6], kind: 'low', launch: [0.5, 7], chain: ['super'], big: true, poses: [{ hip: [-0.06, 0.5, 0], root: [70, 16, 0], chest: [66, 26, 0], head: [80, 4, 0], left: [0.4, -0.4, 0.2, 30, 0.2], right: [0.2, -0.7, 0, 30, 0.2], ...CROUCHED, tail: [180, 160, 130, 110, -40, 0, 0, 0] }, { hip: [0, 0.56, 0], root: [212, 10, 0], chest: [186, -24, 0], head: [118, 2, 0], left: [-0.5, -0.6, -0.1, 30, 0.1], right: [0.2, -0.6, -0.5, 30, 0.1], footL: [-0.34, 0, -0.06, 170, 42], footR: [0.28, 0, 0.12, 200, 0], tail: [34, 12, 0, -20, -46, -12, 10, 70], wings: [0.34, 10, 40] }] },
      // il quitte l'image, son ombre cherche l'autre, et il retombe
      super: { start: 72, active: 4, end: 34, damage: 265, stun: 40, block: 26, push: 6, reach: [-1.4, 1.4, 0, 1.15], launch: [3.6, 7], safe: [0, 74], fly: { up: 14, fall: 62, down: 10, speed: 4.4, high: 6.5 }, big: true, poses: [
        { hip: [0, 0.84, 0], root: [40, 2, 0], chest: [30, -8, 0], head: [66, 2, 0], left: [0.5, -0.5, 0.4, 40, 0.1, 0, -20], right: [-0.3, -0.5, 0.5, 40, 0.1, 0, -20], wings: [1, 22, 14], tail: [180, 190, 170, 120, -50, 0, 40, 60] },
        { hip: [0.02, 0.44, 0], root: [56, 26, 0], chest: [70, 46, 0], head: [80, 14, 0], left: [-0.2, -0.3, -0.7, 30, 0.2], right: [0.34, -0.9, -0.05, 10, 1], footL: [0.36, 0, -0.18, 76, 0], footR: [-0.34, 0, 0.2, 46, 62], wings: [1, 20, 24], tail: [180, 170, 150, 120, 20, 40, 30, 20] },
        { hip: [0, 1, 0], root: [50, 20, 0], chest: [34, 26, 0], head: [80, 30, 0], left: [0.4, -0.3, 0.3, 40, 0.3], right: [-0.2, 0.86, 0.3, 30, 1], footL: [0.16, 0.44, -0.12, 80, 30], footR: [-0.2, 0.4, 0.14, 60, 60], wings: [0.5, 40, 40], tail: [180, 180, 180, 180, 60, 80, 84, 84] }] }
    }
  },
  {
    id: 'papi', life: 1020, cool: 190, walk: 2.8, back: 1.8, dash: 7.2, leap: [3.2, 7.5], weight: 23, lift: true, width: 0.4, tall: 1.84, body: 'papi', colors: ['#ffffff', '#7b5c78', '#ffe0b0'], ink: '#120d14',
    poses: {
      idle: { hip: [0, 0.83, 0], root: [44, 12, 0], chest: [36, 24, 0], head: [72, 6, 0], left: [0.6, -0.36, 0.26, 46, 0.45, 0, 0], right: [0.34, -0.4, 0.14, 54, 0.5, 0, 0], footL: [0.36, 0, -0.14, 70, 0], footR: [-0.4, 0, 0.16, 28, 14] },
      breath: { hip: [0.02, 0.8, 0], root: [44, 13, 0], chest: [35, 27, 0], head: [72, 7, 0], left: [0.58, -0.42, 0.27, 48, 0.45, 0, 0], right: [0.32, -0.46, 0.15, 56, 0.5, 0, 0], footL: [0.36, 0, -0.14, 70, 0], footR: [-0.4, 0, 0.16, 28, 14], face: [0.12, 0] },
      dash: { hip: [0.16, 0.66, 0], root: [70, 44, 0], chest: [66, 58, 0], head: [82, 10, 0], left: [0.5, -0.5, 0.1, 20, 0.5], right: [-0.3, -0.7, 0.2, 10, 0.5], footL: [0.56, 0.04, -0.1, 84, -6], footR: [-0.66, 0.04, 0.1, 74, 66], face: [0.5] },
      guard: { hip: [-0.06, 0.8, 0], root: [56, 0, 0], chest: [58, 8, 0], head: [80, 20, 0], left: [0.38, 0.12, 0.14, -14], right: [0.42, 0.16, -0.22, -10] },
      hurtHigh: { hip: [-0.1, 0.84, 0], root: [36, -8, 0], chest: [14, -20, 0], head: [30, -30, 8], left: [0.55, -0.35, 0.3, 30, 0.4], right: [-0.2, -0.45, 0.5, 40, 0.4], footL: [0.3, 0, -0.12, 72, -8], footR: [-0.4, 0, 0.14, 28, 8], face: [0.8] },
      win: { hip: [0, 0.94, 0], root: [20, -6, 0], chest: [10, -16, 0], head: [56, -30, 0], left: [0.5, -0.44, 0.34, 60, 1], right: [-0.5, -0.44, 0.34, 60, 1], footL: [0.26, 0, -0.06, 44, 0], footR: [-0.28, 0, 0.06, -14, 0], face: [1] },
      grab1: { hip: [0.02, 0.88, 0], root: [50, -6, 0], chest: [50, -12, 0], head: [66, -14, 0], left: [0.2, 0.92, 0.1, 30, 0.3], right: [-0.1, 0.92, 0.06, 30, 0.3], footL: [0.3, 0, -0.14, 74, 0], footR: [-0.32, 0, 0.14, 24, 0], face: [0.8] }
    },
    moves: {
      ...COMMON,
      l1: { ...COMMON.l1, start: 4, damage: 32, reach: [0.2, 1.08, 1, 1.65] },
      l2: { ...COMMON.l2, start: 6, damage: 40, reach: [0.2, 1.16, 1, 1.65], step: [1, 7, 2.6] },
      h: { ...COMMON.h, start: 11, end: 20, damage: 82, reach: [0.1, 1.2, 0.9, 1.7], step: [3, 13, 4], poses: [{ hip: [-0.06, 0.82, 0], root: [30, 4, 0], chest: [10, 10, 0], head: [70, 6, 0], left: [0.6, 0, 0.1, 30, 0.6], right: [-0.1, 0.1, 0.5, 70, 1] }, { hip: [0.26, 0.74, 0], root: [84, 14, 0], chest: [118, 20, 0], head: [86, 6, 0], left: [-0.1, -0.5, -0.4, 20], right: [0.42, 0.18, -0.34, 86, 1, 0, 0], footL: [0.54, 0, -0.14, 84, 0], footR: [-0.5, 0, 0.14, 66, 56], face: [0.5] }] },
      throw: { ...COMMON.throw, damage: 150, reach: [0, 1.06, 0.3, 1.9] },
      // il bondit, et mord
      s: { start: 13, active: 13, end: 20, damage: 78, stun: 26, block: 15, push: 2.4, reach: [0.1, 0.95, 0.5, 1.7], rise: [7, 4.6, 3.5], range: 2.3, big: true, chain: ['super'], poses: [{ hip: [-0.1, 0.56, 0], root: [60, 30, 0], chest: [60, 44, 0], head: [80, 4, 0], left: [0.5, -0.6, 0.2, 20, 0.2], right: [0.2, -0.8, 0.1, 20, 0.2], footL: [0.26, 0, -0.14, 78, 0], footR: [-0.34, 0, 0.16, 50, 40], face: [0.5] }, { hip: [0, 0.96, 0], root: [72, 48, 0], chest: [76, 54, 0], head: [88, 24, 0], left: [0.86, 0.1, 0.24, 40, 0.1, 0, -20], right: [0.84, 0.04, -0.2, 40, 0.1, 0, -20], footL: [-0.2, 0.34, -0.1, 84, 50], footR: [-0.66, 0.3, 0.12, 74, 66], face: [1] }] },
      // l'épaule en avant, sans s'arrêter au premier coup
      sf: { start: 12, active: 14, end: 20, damage: 74, stun: 26, block: 16, push: 5, reach: [0, 0.95, 0.3, 1.5], step: [6, 26, 7.2], range: 2.4, armor: [3, 24], launch: [4, 3.4], big: true, chain: ['super'], poses: [{ hip: [-0.14, 0.64, 0], root: [70, 30, 0], chest: [70, 42, 0], head: [82, 8, 0], left: [0.3, -0.3, 0.2, 60], right: [0.2, -0.5, 0, 50], face: [0.3] }, { hip: [0.16, 0.56, 0], root: [30, 50, 0], chest: [4, 54, 0], head: [72, 20, 0], left: [0.34, -0.4, 0.44, 30], right: [-0.3, -0.6, 0.3, 20], footL: [0.52, 0.04, -0.12, 76, 10], footR: [-0.66, 0, 0.14, 60, 60], face: [0.6] }] },
      // il cueille en l'air et écrase au sol
      sd: { start: 6, active: 9, end: 28, damage: 96, stun: 30, block: 16, push: 2, reach: [0, 1.15, 0.9, 2.7], launch: [1.4, -7], rise: [5, 1.4, 4.4], safe: [0, 7], big: true, chain: ['super'], poses: [{ hip: [0, 0.54, 0], root: [50, 16, 0], chest: [44, 30, 0], head: [74, -20, 0], left: [0.3, -0.7, 0.2, 20, 0.1], right: [0.1, -0.8, 0.1, 20, 0.1], face: [0.3] }, { hip: [0, 1, 0], root: [66, 0, 0], chest: [66, -6, 0], head: [76, -16, 0], left: [0.7, 0.66, 0.16, 30, 0.1], right: [0.66, 0.66, -0.16, 30, 0.1], footL: [0.14, 0.3, -0.1, 80, 30], footR: [-0.26, 0.1, 0.12, 60, 60], face: [1] }] },
      // ventre à terre, un bond, et il s'écrase dessus de tout son poids
      super: { start: 50, active: 18, end: 30, damage: 262, stun: 40, block: 24, push: 5, reach: [-0.5, 0.95, 0, 1.3], step: [5, 33, 9], rise: [34, 4, 7.2], dive: true, range: 4.5, launch: [2.6, 3], safe: [0, 54], big: true, poses: [
        { hip: [-0.06, 0.6, 0], root: [64, 52, 0], chest: [64, 72, 0], head: [84, 4, 0], left: [0.62, -0.72, 0.12, 20, 0.2], right: [0.3, -0.92, 0, 20, 0.2], footL: [0.04, 0, -0.16, 80, 40], footR: [-0.56, 0, 0.16, 66, 56], face: [0.9] },
        { hip: [0, 0.94, 0], root: [88, 92, 0], chest: [88, 98, 0], head: [90, 64, 0], left: [0.7, -0.3, 0.55, 20, 0.1, 0, -20], right: [0.7, -0.3, -0.55, 20, 0.1, 0, -20], footL: [-0.86, 1.02, -0.2, 88, 80], footR: [-0.9, 0.86, 0.2, 86, 80], face: [1] },
        { hip: [0.1, 0.56, 0], root: [84, 66, 0], chest: [84, 78, 0], head: [88, 2, 0], left: [0.84, -0.4, 0.06, 10, 0.2], right: [0.84, -0.46, 0, 10, 0.2], footL: [-0.5, 0.1, -0.12, 84, 60], footR: [-0.66, 0.06, 0.12, 84, 70], face: [0.7] },
        { hip: [-0.1, 0.5, 0], root: [84, 76, 0], chest: [84, 68, 0], head: [88, 10, 0], left: [0.1, -0.94, 0.06, 10, 0.3], right: [0, -0.96, 0, 10, 0.3], footL: [0.34, 0.06, -0.12, 84, 0], footR: [0.2, 0.02, 0.12, 84, 10], face: [0.9] }] }
    }
  }
];
