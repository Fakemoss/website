// Le banc, à côté du lavabo rond : « Sit », et on écoute. Au bout de dix secondes sans bouger, la lumière baisse et les autres bruits s'effacent ; de temps en temps les yeux se ferment, la vue se brouille, on s'endort presque.
// Assis, et là seulement, les pistes 2, 3 et 4 sonnent comme au milieu de la salle (`mix`, lu par `hear` dans room.ts). Bouger réveille ; marcher, ou « Get up », relève.
import type { Body, Spot } from './room-tasks';

/** Où l'on s'assoit et vers où l'on regarde, puis où l'on se retrouve debout. */
const SEAT = { x: 0.36, z: 0.76, turn: 1.2, tilt: -0.02 }, FOOT = { x: 0.88, z: 0.8 };
/** Assis, les yeux descendent de tant ; le temps de s'asseoir. */
const LOW = 0.44, DOWN = 1.3, UP = 0.95;
/** Sans bouger, en secondes : la lumière baisse, puis les yeux se ferment une première fois. */
const DIM = 10, NOD = 16;
/** Ce qui reste de lumière et des autres bruits, au plus bas. */
const DUSK = 0.66, HUSH = 0.1;
/** Le temps que le son prend pour passer de la place au milieu de la salle, et retour. */
const SLIDE = 4;
const soft = (x: number) => { const u = Math.max(0, Math.min(1, x)); return u * u * (3 - 2 * u); };

export const buildBench = () => {
  let on = false, glide: { from: Body; to: Body; low: [number, number]; t: number; long: number } | undefined, low = 0, quiet = 0, dim = 0, mix = 0, awake = 0;
  /** Une paupière lourde : `deep`, jusqu'où elle descend ; `down`, `hold`, `up`, en combien de temps. */
  let nod: { t: number; deep: number; down: number; hold: number; up: number } | undefined, wait = 0, count = 0, lid = 0, blur = 0, was = 0;
  let seed = Math.random() * 99; const some = () => { const v = Math.sin(++seed * 78.233) * 43758.5453; return v - Math.floor(v); };
  const go = (me: Body, to: Body, down: number, long: number) => { const turn = me.turn + Math.atan2(Math.sin(to.turn - me.turn), Math.cos(to.turn - me.turn)); glide = { from: { x: me.x, z: me.z, turn: me.turn, tilt: me.tilt }, to: { ...to, turn }, low: [low, down], t: 0, long }; };
  const rise = (me: Body) => { if (!on || glide) return; on = false; go(me, { ...FOOT, turn: me.turn, tilt: Math.max(-0.2, Math.min(0.2, me.tilt)) }, 0, UP); };
  const self = {
    /** Assis, ou en train de s'asseoir ou de se relever : on ne marche pas. */
    get still() { return on || !!glide; },
    get on() { return on; }, get low() { return low; },
    /** De 0, le son de la place, à 1, celui du milieu de la salle. */
    get mix() { return soft(mix); },
    get light() { return 1 - (1 - DUSK) * soft(dim); },
    get hush() { return 1 - (1 - HUSH) * soft(dim); },
    /** Les paupières, de 0 (ouvertes) à 1 ; la vue qui se brouille ; la tête qui penche. */
    get lid() { return lid; }, get blur() { return blur; }, get nod() { return soft(lid) * 0.13; },
    get state() { return { on, quiet, dim, mix, lid, blur, count, low }; },
    /** Pour les essais : aller droit au sommeil. */
    doze: (s: number) => { quiet = s; dim = Math.max(dim, Math.min(1, (s - DIM) / 10)); wait = 0; },
    rise,
    spots: (me: Body): Spot[] => {
      if (glide) return [];
      if (on) return awake > 0 ? [{ word: 'up', x: me.x + Math.sin(me.turn) * 0.5, z: me.z + Math.cos(me.turn) * 0.5, act: () => rise(me) }] : [];
      return me.x < 1.5 && me.z < 1.95 ? [{ word: 'sit', x: 0.36, z: Math.max(0.66, Math.min(1.6, me.z)), act: () => { on = true; quiet = dim = count = 0; awake = 4; wait = NOD; go(me, SEAT, LOW, DOWN); } }] : [];
    },
    /** `stir` : on a bougé ou tourné la tête ; `walking` : on veut partir. */
    live: (dt: number, me: Body, stir: boolean, walking: boolean, calm: boolean) => {
      if (glide) {
        glide.t = Math.min(1, glide.t + dt / (calm ? 0.01 : glide.long)); const { from, to } = glide, k = soft(glide.t);
        for (const key of ['x', 'z', 'turn', 'tilt'] as const) me[key] = from[key] + (to[key] - from[key]) * k;
        low = glide.low[0] + (glide.low[1] - glide.low[0]) * k; if (glide.t >= 1) glide = undefined;
      } else if (on) { me.x = SEAT.x; me.z = SEAT.z; if (walking) rise(me); }
      mix = Math.max(0, Math.min(1, mix + (on ? dt : -dt) / SLIDE));
      if (stir || !on) { quiet = 0; if (nod) { nod = undefined; count = Math.max(0, count - 1); } wait = NOD; if (stir) awake = 4; } else if (!glide) { quiet += dt; awake -= dt; }
      dim = quiet > DIM ? Math.min(1, dim + dt / 11) : dim * Math.exp(-dt * 1.6);
      // --- S'endormir : chaque fois un peu plus lourd, jamais au même moment ---
      if (quiet > wait && !nod) {
        const deep = [0.5, 0.78, 1][count] ?? (some() < 0.3 ? 0.55 + 0.25 * some() : 1), full = deep === 1;
        nod = { t: 0, deep, down: 1.5 + 0.9 * some() + Math.min(1.2, count * 0.2), hold: full ? Math.min(6.5, 1.4 + count * 0.7) * (0.7 + 0.6 * some()) : 0.25, up: 1.6 + 1.3 * some() + (full ? 0.8 : 0) }; count++;
      }
      if (nod) {
        nod.t += dt; const { t, deep, down, hold, up } = nod, u = t / down, v = (t - down - hold) / up;
        lid = u < 1 ? deep * (soft(u) + 0.14 * Math.sin(Math.PI * 3 * u) * (1 - u)) : v < 0 ? deep : deep * Math.max(0, 1 - soft(v) - 0.16 * Math.sin(Math.PI * 2 * Math.max(0, v - 0.25)) * (v > 0.25 && v < 0.75 ? 1 : 0)); // elles luttent un peu, à l'aller comme au retour
        lid = Math.max(0, lid); if (v >= 1) { nod = undefined; wait = quiet + 3.5 + 6 * some() - Math.min(1.5, count * 0.2); }
      } else lid *= Math.exp(-dt * 7);
      const goal = soft(lid * 1.5); blur += (goal - blur) * (1 - Math.exp(-dt * (goal > was ? 3 : on ? 0.9 : 3))); was = goal; if (blur < 0.004 && !goal) blur = 0; if (lid < 0.003 && !nod) lid = 0;
    }
  };
  return self;
};
export type Bench = ReturnType<typeof buildBench>;
