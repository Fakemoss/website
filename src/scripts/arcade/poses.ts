// Les poses. x : devant, y : en haut, z : vers nous. Les mains se comptent depuis l'épaule, en longueurs de bras ; les pieds et le bassin, en longueurs de jambe.
// Angles en degrés. Le buste à 0 nous fait face, à 90 il fait face à l'adversaire. Le bras gauche est devant, au fond ; le droit est derrière, près de nous.
export type Flat = Float32Array;
/** Où commence chaque morceau dans la liste à plat. */
export const at = { hip: 0, root: 3, chest: 6, head: 9, left: 12, right: 19, footL: 26, footR: 31, wings: 36, tail: 42, face: 50, size: 52 };
type Three = [number, number, number];
/** x, y, z, coude écarté, doigts fermés (0 à 1), poignet tourné, poignet plié. */
type Hand = [number, number, number, number?, number?, number?, number?];
/** x, hauteur, z, direction, talon levé. */
type Foot = [number, number, number, number?, number?];
export interface Pose { hip?: Three; root?: Three; chest?: Three; head?: Three; left?: Hand; right?: Hand; footL?: Foot; footR?: Foot;
  /** Les ailes : ouverte (0 à 1), levée, tirée en arrière ; puis l'autre, pareille si on ne dit rien. */ wings?: Three | [...Three, ...Three];
  /** La queue, du bassin au bout : quatre directions (180 derrière, 90 vers nous, 0 devant), puis quatre pentes. */ tail?: [number, number, number, number, number, number, number, number];
  /** La gueule ouverte, les oreilles couchées. */ face?: [number, number?] }

const BASE: Required<Pose> = {
  hip: [0, 0.9, 0], root: [42, 4, 0], chest: [34, 10, 0], head: [72, 4, 0],
  left: [0.55, -0.12, 0.16, 25, 1, 0, 0], right: [0.5, -0.08, -0.1, 30, 1, 0, 0],
  footL: [0.3, 0, -0.12, 72, 0], footR: [-0.34, 0, 0.14, 28, 12],
  wings: [0.15, 0, 50, 0.15, 0, 50], tail: [180, 176, 160, 140, -58, -46, -6, 52], face: [0, 0]
};
const OWN = ['wings', 'tail', 'face'] as const;
export const flat = (pose: Pose = {}, base: Pose = {}): Flat => {
  const out = new Float32Array(at.size);
  for (const k of ['hip', 'root', 'chest', 'head', 'left', 'right', 'footL', 'footR'] as const) {
    const all = BASE[k] as number[], mid = (base[k] ?? []) as number[], own = (pose[k] ?? []) as number[];
    all.forEach((v, i) => { out[at[k] + i] = own[i] ?? mid[i] ?? v; });
  }
  for (const k of OWN) { const v = (pose[k] ?? base[k] ?? BASE[k]) as number[]; BASE[k]!.forEach((d, i) => { out[at[k] + i] = v[i] ?? (k === 'wings' ? v[i - 3] : undefined) ?? d!; }); }
  return out;
};

/** Ce que tout le monde sait faire. Chaque combattant peut changer les siennes. */
export const COMMON = {
  idle: {},
  breath: { hip: [0, 0.875, 0], chest: [33, 12, 0], left: [0.54, -0.16, 0.16], right: [0.49, -0.12, -0.1] },
  walk1: { hip: [0.03, 0.92, 0], footL: [0.42, 0.05, -0.12, 76, -12], footR: [-0.3, 0, 0.14, 40, 30] },
  walk2: { hip: [0, 0.88, 0], footL: [0.14, 0, -0.12, 74, 0], footR: [-0.16, 0.05, 0.14, 44, 24] },
  back1: { hip: [-0.04, 0.91, 0], chest: [30, 2, 0], footL: [0.16, 0.05, -0.12, 74, 8], footR: [-0.42, 0, 0.14, 30, 8] },
  back2: { hip: [-0.02, 0.88, 0], chest: [32, 5, 0], footL: [0.34, 0, -0.12, 74, 0], footR: [-0.24, 0.04, 0.14, 30, 20] },
  dash: { hip: [0.14, 0.78, 0], root: [58, 26, 0], chest: [50, 38, 0], head: [80, 8, 0], left: [0.2, -0.6, 0, 10], right: [-0.45, -0.5, 0.25, 0], footL: [0.52, 0.06, -0.1, 84, -10], footR: [-0.62, 0.02, 0.1, 70, 62] },
  retreat: { hip: [-0.12, 0.84, 0], root: [40, -14, 0], chest: [30, -12, 0], head: [70, 2, 0], footL: [0.3, 0.14, -0.1, 74, -14], footR: [-0.34, 0.03, 0.12, 40, 30] },
  crouch: { hip: [-0.05, 0.5, 0], root: [46, 14, 0], chest: [38, 24, 0], head: [74, 6, 0], left: [0.5, -0.02, 0.16, 20], right: [0.46, 0, -0.1, 24], footL: [0.3, 0, -0.16, 78, 0], footR: [-0.3, 0, 0.18, 34, 42] },
  jump: { hip: [0, 0.98, 0], root: [46, 2, 0], chest: [36, 6, 0], left: [0.4, 0.3, 0.2, 40], right: [0.1, -0.5, 0.3, 40], footL: [0.2, 0.34, -0.1, 80, 30], footR: [-0.14, 0.08, 0.12, 60, 58] },
  fall: { hip: [0, 1, 0], root: [46, 8, 0], chest: [34, 14, 0], left: [0.5, 0.4, 0.1, 50], right: [0, 0.35, 0.55, 50], footL: [0.22, 0.2, -0.1, 80, 20], footR: [-0.24, 0.16, 0.12, 50, 50] },
  guard: { hip: [-0.05, 0.84, 0], root: [52, -4, 0], chest: [50, 2, 0], head: [78, 14, 0], left: [0.4, 0.2, 0.18, -10], right: [0.44, 0.22, -0.2, -6] },
  guardLow: { hip: [-0.08, 0.47, 0], root: [54, 6, 0], chest: [50, 14, 0], head: [78, 14, 0], left: [0.42, 0.06, 0.18, -10], right: [0.44, 0.02, -0.2, -6], footL: [0.28, 0, -0.16, 78, 0], footR: [-0.3, 0, 0.18, 34, 42] },
  hurtHigh: { hip: [-0.1, 0.88, 0], root: [36, -10, 0], chest: [14, -24, 0], head: [20, -34, 8], left: [0.55, -0.35, 0.3, 30, 0.4], right: [-0.2, -0.45, 0.5, 40, 0.4], footL: [0.3, 0, -0.12, 72, -8], footR: [-0.4, 0, 0.14, 28, 8] },
  hurtLow: { hip: [-0.16, 0.8, 0], root: [48, 18, 0], chest: [46, 46, 0], head: [70, 44, 0], left: [0.3, -0.72, 0.2, 30, 0.6], right: [0.42, -0.5, -0.2, 40, 0.6], footL: [0.26, 0, -0.12, 72, 0], footR: [-0.42, 0, 0.14, 28, 10] },
  flung: { hip: [0, 0.8, 0], root: [40, -66, 0], chest: [26, -84, 0], head: [40, -104, 0], left: [0.5, 0.5, 0.3, 30, 0.2], right: [-0.1, 0.66, 0.5, 40, 0.2], footL: [0.72, 0.72, -0.1, 80, -30], footR: [0.62, 0.36, 0.14, 50, -20] },
  lying: { hip: [0, 0.14, 0], root: [14, -88, 0], chest: [8, -90, 0], head: [-16, -88, 0], left: [-0.36, -0.06, -0.72, 0, 0.25], right: [0.3, -0.1, 0.7, 0, 0.25], footL: [0.9, 0.02, -0.14, 60, -60], footR: [0.6, 0.0, 0.16, 50, 0] },
  rise: { hip: [-0.1, 0.44, 0], root: [56, 30, 0], chest: [50, 50, 0], head: [74, 14, 0], left: [0.3, -0.86, 0.1, 10, 0.3], right: [0.42, -0.62, -0.1, 30, 0.8], footL: [0.26, 0, -0.14, 76, 0], footR: [-0.42, 0, 0.16, 50, 58] },
  win: { hip: [0, 0.97, 0], root: [18, -4, 0], chest: [6, -10, 4], head: [34, -12, 6], left: [-0.1, 0.94, 0.2, 40, 1], right: [0.05, -0.55, 0.3, 70, 1, 0, 0], footL: [0.18, 0, -0.06, 44, 0], footR: [-0.2, 0, 0.06, 2, 0] },
  sulk: { hip: [-0.04, 0.46, 0], root: [30, 18, 0], chest: [24, 44, 0], head: [34, 62, 0], left: [0.3, -0.8, 0.1, 10, 0.5], right: [0.3, -0.78, 0.1, 10, 0.5], footL: [0.3, 0, -0.14, 60, 0], footR: [-0.4, 0, 0.16, 40, 64] },

  // --- Les coups : armer, toucher, revenir ---
  jab0: { chest: [28, 6, 0], left: [0.3, -0.1, 0.1, 20], right: [0.5, 0, -0.1] },
  jab1: { hip: [0.08, 0.88, 0], root: [50, 8, 0], chest: [56, 14, 0], head: [80, 10, 0], left: [0.97, 0.06, 0.06, 40, 1, 60], right: [0.42, 0.02, -0.12] },
  cross0: { root: [34, 2, 0], chest: [14, 4, 0], left: [0.5, 0, 0.1], right: [0.02, -0.1, 0.34, 60] },
  cross1: { hip: [0.14, 0.84, 0], root: [70, 12, 0], chest: [96, 20, 0], head: [84, 10, 0], left: [0.3, -0.14, 0.14, 20], right: [0.98, 0.04, -0.02, 50, 1, 70], footR: [-0.4, 0, 0.14, 62, 44] },
  heavy0: { hip: [-0.1, 0.86, 0], root: [20, -8, 0], chest: [-8, -8, 0], head: [66, 2, 0], left: [0.66, 0.1, 0.1, 30, 0.2], right: [-0.62, -0.1, 0.44, 40], footL: [0.3, 0.04, -0.12, 72, -8] },
  heavy1: { hip: [0.26, 0.74, 0], root: [78, 22, 0], chest: [110, 30, 0], head: [84, 8, 0], left: [-0.4, -0.5, -0.3, 20], right: [0.99, 0.06, -0.05, 60, 1, 80], footL: [0.56, 0, -0.14, 82, 0], footR: [-0.52, 0, 0.14, 66, 56] },
  lowJab0: { hip: [-0.06, 0.5, 0], root: [46, 14, 0], chest: [30, 22, 0], head: [74, 6, 0], left: [0.2, -0.1, 0.1, 20], right: [0.46, 0, -0.1], footL: [0.3, 0, -0.16, 78, 0], footR: [-0.3, 0, 0.18, 34, 42] },
  lowJab1: { hip: [0.02, 0.48, 0], root: [56, 20, 0], chest: [62, 32, 0], head: [78, 6, 0], left: [0.96, -0.16, 0.05, 40, 1, 60], right: [0.4, 0, -0.1], footL: [0.34, 0, -0.16, 78, 0], footR: [-0.36, 0, 0.18, 44, 50] },
  sweep0: { hip: [-0.12, 0.44, 0], root: [20, 12, 0], chest: [10, 24, 0], head: [70, 8, 0], left: [0.4, -0.3, 0.1, 20], right: [0.1, -0.7, 0.3, 20, 0.2], footL: [0.1, 0, -0.14, 70, 30], footR: [-0.3, 0.02, 0.2, 40, 20] },
  sweep1: { hip: [-0.1, 0.36, 0], root: [84, -6, 0], chest: [72, 4, 0], head: [80, 6, 0], left: [-0.3, -0.6, -0.3, 20, 0.2], right: [0, -0.84, 0.2, 10, 0], footL: [0.02, 0, -0.16, 70, 34], footR: [0.94, 0.02, 0.1, 40, -50] },
  airJab1: { hip: [0, 1, 0], root: [56, 18, 0], chest: [60, 28, 0], head: [80, 16, 0], left: [0.9, -0.36, 0.05, 40, 1, 60], right: [0.2, 0, 0.1, 40], footL: [0.1, 0.42, -0.1, 80, 30], footR: [-0.3, 0.3, 0.12, 60, 60] },
  airKick0: { hip: [0, 1, 0], root: [40, 0, 0], chest: [30, 10, 0], head: [78, 16, 0], left: [0.3, 0.3, 0.1, 40], right: [-0.3, 0.1, 0.4, 40], footL: [0.1, 0.5, -0.1, 80, 30], footR: [0.02, 0.5, 0.14, 60, 40] },
  airKick1: { hip: [-0.06, 1, 0], root: [74, -18, 0], chest: [50, 0, 0], head: [78, 18, 0], left: [0.3, 0.2, -0.2, 40], right: [-0.6, 0.1, 0.4, 40], footL: [0.02, 0.5, -0.1, 84, 40], footR: [0.82, 0.3, 0.06, 78, 30] },
  grab0: { hip: [0.1, 0.84, 0], root: [56, 12, 0], chest: [64, 18, 0], head: [80, 6, 0], left: [0.7, 0.1, 0.3, 50, 0], right: [0.66, 0.1, -0.24, 50, 0], footL: [0.42, 0, -0.12, 78, 0] },
  grab1: { hip: [0.06, 0.82, 0], root: [56, -4, 0], chest: [70, -6, 0], head: [80, 0, 0], left: [0.62, 0.3, 0.2, 40, 0.8], right: [0.6, 0.3, -0.16, 40, 0.8], footL: [0.36, 0, -0.12, 78, 0] },
  toss: { hip: [0.16, 0.74, 0], root: [70, 22, 0], chest: [110, 40, 0], head: [90, 20, 0], left: [0.5, -0.4, -0.3, 30, 0.1], right: [0.9, -0.3, -0.1, 30, 0.1], footL: [0.5, 0, -0.12, 80, 0], footR: [-0.44, 0, 0.14, 60, 48] }
} satisfies Record<string, Pose>;
export type Name = keyof typeof COMMON;
