// Ce qui change d'une partie à l'autre : où sont les neuf autocollants, les bières et les verres aux mégots, quelles cabines sont ouvertes, les rouleaux et trois mégots par terre, un urinoir déjà jaune, un néon fatigué et quelques bruits derrière les portes.
// Tout est tiré ici, à l'entrée et à chaque « Restart » (room.ts) ; rien d'autre n'est construit que ce qui est tiré. La quête, elle, ne bouge pas.
import { AISLE, BLOCK, ROW, STUB } from './room-map';

type V = [number, number, number];
const cabin = ({ from, to, cabins }: { from: number; to: number; cabins: number }, i: number) => from + ((to - from) / cabins) * i;
const row = (i: number) => cabin(ROW, i), block = (i: number) => cabin({ ...BLOCK, from: BLOCK.from + 0.05 }, i), urinal = (i: number) => AISLE.from + 0.55 + i * 0.82;
/** Du bord d'une cloison à l'autocollant collé dessus. */
const SKIN = 0.031;

/** Toutes les places possibles des autocollants, par série ; on en colle trois de chaque. Celle de la porte condamnée est recalculée avec elle (room-papers.ts). */
export const STUCK = {
  kiosk: { dryer: [3.25, 1.325, 0.1715], tag: [ROW.left + 0.4, 1.44, row(ROW.acab + 1) - SKIN], right2: [AISLE.right - 0.0735, 1.035, urinal(2) - 0.05], phone: [BLOCK.right - 0.45, 1.42, block(3) - SKIN], corner: [7.61, 1.45, ROW.from - SKIN] },
  suso: { left3: [AISLE.left + 0.0785, 1.005, urinal(3) + 0.02], bench: [0.33, 0.4712, 2.12], shut: [ROW.left, 1.52, ROW.from + 0.53], pillar: [0.306, 1.62, STUB.z - 0.31], under2: [BLOCK.right - 0.27, 1.5, block(1) - SKIN] },
  star: { mirror: [2.34, 1.08, BLOCK.from - 0.016], left0: [AISLE.left + 0.0785, 1, urinal(0) - 0.03], stall: [ROW.left + 0.62, 1.24, row(ROW.sit + 1) - SKIN], curtain: [4, 1.36, 9.594], right4: [AISLE.right - 0.0735, 1.02, urinal(4) + 0.03] }
} satisfies Record<string, Record<string, V>>;
/** Deux autocollants ne sont jamais plus proches que ça, en mètres. */
export const APART = 1.5;
export const BEERS = ['dryer', 'bench', 'shelf2', 'mirror', 'back'] as const, DREGS = ['shelf', 'urinal', 'bench', 'post'] as const;
/** Les cabines dont la porte change : 0, sous l'enceinte 2 ; les autres, dans la rangée de droite. */
const DOORS = ['b0', 'r1', 'r2', 'r4'] as const;
/** Où un mégot peut traîner. */
const ASH: [number, number][] = [[4.35, 2.2], [5.55, 3.55], [4.1, 5.2], [5.75, 6.6], [4.5, 7.3], [1.25, 5.6], [0.95, 7.1], [2.7, 2.6], [2.9, 1.15], [6.9, 1.5]];

export interface Luck {
  stuck: string[]; beers: string[]; dregs: string[]; open: string[];
  /** Le rouleau de papier des cabines 0 (bloc), 1, 2 et 7 (rangée) : 0 tombé, 2 deux empilés, 3 couché sur l'étagère, 4 debout par terre. */
  rolls: number[];
  ash: [number, number, number][];
  /** L'urinoir jaune, de 0 à 9 ; le néon fatigué, de 0 à 7. */
  yellow: number; neon: number;
  /** À quelle seconde, quoi, et derrière quelle porte : 0 à 2, celles qui ne s'ouvrent pas ; 3, le couple. */
  sounds: { at: number; what: 'flush' | 'lock' | 'cough'; door: number }[];
}

const pick = <T>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)];
const some = <T>(list: readonly T[], n: number) => { const left = list.map((v, i) => [Math.random(), i, v] as const).sort((a, b) => a[0] - b[0]).slice(0, n); return left.sort((a, b) => a[1] - b[1]).map(([, , v]) => v); };
/** On retire tant que c'est pareil que la dernière fois. */
const other = <T>(draw: () => T, before?: T) => { let next = draw(); while (before !== undefined && JSON.stringify(next) === JSON.stringify(before)) next = draw(); return next; };

const triples = <T>(l: T[]) => l.flatMap((a, i) => l.slice(i + 1).flatMap((b, j) => l.slice(i + j + 2).map((c) => [a, b, c])));
const spots = Object.entries(STUCK).map(([name, set]) => triples(Object.entries(set).map(([key, at]) => ({ key: `${name}.${key}`, at: at as V }))));
const apart = (list: { at: V }[]) => list.every((a, i) => list.slice(i + 1).every((b) => Math.hypot(a.at[0] - b.at[0], a.at[1] - b.at[1], a.at[2] - b.at[2]) >= APART));
/** Toutes les dispositions permises. */
const LAYOUTS = spots[0].flatMap((a) => spots[1].flatMap((b) => spots[2].map((c) => [...a, ...b, ...c]))).filter(apart).map((l) => l.map((p) => p.key));

let last: Luck | undefined;
/** Une nouvelle partie. Chaque série, les bières, les portes… sont différentes de la fois d'avant. */
export const deal = (): Luck => {
  const stuck = pick(LAYOUTS.filter((l) => !last || [0, 3, 6].every((i) => l.slice(i, i + 3).join() !== last!.stuck.slice(i, i + 3).join()))), first = 35 + Math.random() * 60;
  const sound = (at: number) => { const what = pick(['flush', 'lock', 'cough'] as const); return { at, what, door: Math.floor(Math.random() * (what === 'flush' ? 3 : 4)) }; };
  return last = {
    stuck, beers: other(() => some(BEERS, 3) as string[], last?.beers), dregs: other(() => some(DREGS, 2) as string[], last?.dregs),
    open: other(() => some(DOORS, 1 + Math.floor(Math.random() * 3)) as string[], last?.open), rolls: other(() => some([0, 2, 3, 4], 4).sort(() => Math.random() - 0.5), last?.rolls),
    ash: some(ASH, 3).map(([x, z]) => [x + (Math.random() - 0.5) * 0.3, z + (Math.random() - 0.5) * 0.3, Math.random() * 6.28]),
    yellow: other(() => Math.floor(Math.random() * AISLE.urinals * 2), last?.yellow), neon: other(() => Math.floor(Math.random() * 8), last?.neon),
    sounds: [sound(first), ...(Math.random() < 0.6 ? [sound(first + 70 + Math.random() * 60)] : [])]
  };
};
