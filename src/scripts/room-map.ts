// Le plan des toilettes, en mètres, d'après le dessin et les photos. x : de gauche à droite, z : de l'entrée vers le fond.
export const ROOM = { width: 7.8, depth: 9.6, height: 4 };
/** Hauteur des cabines et des murets, plus bas que le plafond. */
export const LOW = 2.25;
export const EYE = 1.62;
export const START = { x: 4.9, z: 0.9, turn: 0 };

/** Allée des urinoirs : cinq de chaque côté, la porte au portrait au bout. */
export const AISLE = { left: 0, right: 2, from: 3.6, to: 8.4, urinals: 5 };
/** Bloc du milieu : cinq cabines côté couloir, et le miroir face au lavabo.
 *  `free` : les portes qu'on peut ouvrir et fermer, les autres sont verrouillées. `open` : celles déjà ouvertes en entrant. `flush` : la cabine où on peut tirer la chasse (-1 : aucune). */
export const BLOCK = { left: 2, right: 3.7, from: 3.6, to: 8.4, cabins: 5, free: [0, 2], open: [0], flush: 0 };
/** Longue rangée de droite, mêmes réglages. */
export const ROW = { left: 6.2, right: 7.8, from: 2, to: 9.6, cabins: 8, free: [1, 4, 7], open: [1, 7], flush: -1 };
export const BASIN = { x: 1.55, z: 1.75, radius: 0.62 };
/** Les deux passages vers l'extérieur : la porte du club et le rideau violet. Les franchir ramène à la page précédente. */
export const EXITS = [{ x: 5.1, width: 1.05, out: -1 }, { x: 4.85, width: 1.15, out: 1 }];
/** Muret et pilier entre le lavabo et les urinoirs. */
export const STUB = { left: 0, right: 0.55, z: 3.45, thick: 0.18 };

/** Les quatre enceintes, numérotées comme sur le dessin ; `y` est leur hauteur. `reach` : la zone en couleur du dessin, une ovale (centre, puis demi-largeur et demi-longueur). `close` : la piste 1 est dense, elle ne monte que tout près. */
export const SPEAKERS = [
  { x: 0.45, y: 2.5, z: 3.45, reach: { x: 0, z: 4.3, w: 3.75, l: 3.6 }, close: true },
  { x: 2.4, y: 2.5, z: 4.4, reach: { x: 3.3, z: 4.1, w: 3.8, l: 3.1 }, close: false },
  { x: 2.3, y: 2.5, z: 8.2, reach: { x: 2.7, z: 7.3, w: 3.5, l: 3.4 }, close: false },
  { x: 7.4, y: 2.5, z: 9.2, reach: { x: 5, z: 7.1, w: 3.7, l: 3.2 }, close: false }
];
/** Volume sur le trait, puis à quelle vitesse il monte en s'approchant : plus c'est grand, plus il faut être près. */
const EDGE = [0.28, 0.07], RISE = [1.3, 2.8];
const TAIL = 0.6; // au-delà du trait, la piste s'éteint sur cette part de la distance

/** Volume des quatre pistes à un endroit : 1 sous l'enceinte, puis moins jusqu'au trait de sa zone. */
export const levels = (x: number, z: number) => {
  const all = SPEAKERS.map((s) => {
    // part du chemin parcourue entre l'enceinte et le bord de l'ovale, dans cette direction
    const [px, pz] = [(s.x - s.reach.x) / s.reach.w, (s.z - s.reach.z) / s.reach.l], [dx, dz] = [(x - s.x) / s.reach.w, (z - s.z) / s.reach.l];
    const [a, b, c] = [dx * dx + dz * dz, px * dx + pz * dz, px * px + pz * pz - 1];
    const t = a < 1e-9 ? 0 : a / (-b + Math.sqrt(b * b - a * c));
    const [edge, rise] = [EDGE[+s.close], RISE[+s.close]];
    return t < 1 ? edge + (1 - edge) * (1 - t) ** rise : edge * Math.max(0, 1 - (t - 1) / TAIL) ** 1.5;
  });
  const loud = Math.max(1, Math.hypot(...all));
  return all.map((v) => v / loud);
};
