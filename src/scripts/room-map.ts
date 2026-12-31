// Le plan des toilettes, en mètres, d'après le dessin et les photos. x : de gauche à droite, z : de l'entrée vers le fond.
export const ROOM = { width: 7.8, depth: 9.6, height: 4 };
/** Hauteur des cabines et des murets, plus bas que le plafond. */
export const LOW = 2.25;
/** Jour sous les portes des cabines. */
export const GAP = 0.15;
export const EYE = 1.62;
/** La porte secrète : à côté du rideau. Il faut la forcer, par à-coups, pour passer de l'autre côté. */
export const SECRET = { x: 3.71, z: 9, width: 0.8 };
export const START = { x: 4.9, z: 0.9, turn: 0 };

/** Allée des urinoirs : cinq de chaque côté, la porte au portrait au bout. */
export const AISLE = { left: 0, right: 2, from: 3.6, to: 8.4, urinals: 5 };
/** Bloc du milieu : cinq cabines côté couloir, et le miroir face au lavabo.
 *  `free` : les portes qu'on peut ouvrir et fermer, les autres sont verrouillées. `open` : celles déjà ouvertes en entrant. `flush` : la cabine où on peut tirer la chasse, `guest` : celle où quelqu'un est déjà là, de dos, `feet` : la porte verrouillée sous laquelle on voit deux chaussures, `acab` : celle au graffiti rouge, qu'on peut nettoyer ou taguer encore, `sit` : celle où l'on s'assoit une fois enfermé, `traces` : celle où il reste des préservatifs par terre, `plain` : une cabine ordinaire, avec un rouleau tombé, `kiss` : celle où deux personnes s'embrassent, `visit` : celle que le mot sous la porte débloque (-1 : aucune). */
export const BLOCK = { left: 2, right: 3.7, from: 3.6, to: 8.4, cabins: 5, free: [0, 2, 4], open: [0], flush: 0, guest: 4, feet: -1, acab: -1, sit: -1 };
/** Longue rangée de droite, mêmes réglages. */
export const ROW = { left: 6.2, right: 7.8, from: 2, to: 9.6, cabins: 8, free: [1, 2, 3, 4, 5, 6, 7], open: [2, 7], flush: -1, guest: -1, feet: 3, acab: 4, sit: 7, traces: 1, plain: 2, kiss: 5, visit: 6 };
/** La chambre froide, derrière la porte au portrait. */
export const COLD = { left: 0.06, right: 2, from: 8.52, to: 11.4, high: 2.38 };
export const BASIN = { x: 1.55, z: 1.75, radius: 0.62 };
/** Vers où pointent ses trois robinets. */
export const TAPS = [1.1, 3.1, 5.2];
/** La porte du club : la franchir ramène à la page précédente. */
export const CLUB = { x: 5.1, width: 1.05 };
/** Le rideau violet, au fond : on ne le traverse pas. */
export const CURTAIN = { x: 4.85, width: 1.15 };
/** L'affiche à lire, face à l'entrée, au bout de la rangée de droite : milieu, largeur, bas et haut. */
export const NOTICE = { x: 6.66, z: ROW.from - 0.04, width: 0.66, low: 1.12, high: 1.96 };
/** Le flyer, à gauche de la porte de sortie quand on lui fait face : milieu, largeur, bas et haut (le format de flyer.webp). */
export const FLYER = { x: CLUB.x + CLUB.width / 2 + 0.5, z: 0.012, width: 0.5, low: 1.25, high: 1.88 };
/** Le papier plié qui pend au bout de la chaîne, à droite de la porte au portrait : milieu, bas, haut. */
export const NOTE = { x: 1.78, z: AISLE.to - 0.075, width: 0.19, low: 1.13, high: 1.375 };
/** Muret et pilier entre le lavabo et les urinoirs. */
export const STUB = { left: 0, right: 0.55, z: 3.45, thick: 0.18 };

/** Les quatre enceintes, numérotées comme sur le dessin ; `y` est leur hauteur, `loud` le volume de leur piste. */
export const SPEAKERS = [
  { x: 0.45, y: 2.5, z: 3.45, loud: 1 },
  { x: 2.4, y: 2.5, z: 4.4, loud: 1 },
  { x: 2.3, y: 2.5, z: 8.2, loud: 0.95 },
  { x: 7.4, y: 2.5, z: 9.2, loud: 1 }
];
/** Zone de la piste 1 sur le dessin, une ovale : centre, demi-largeur, demi-longueur. */
const ZONE = { x: 0, z: 4.3, w: 3.75, l: 3.6 };
/** Les pistes 2, 3 et 4 ne descendent jamais sous cette part : elles restent toujours superposées. */
const ALWAYS = 0.2;
/** Le coin de l'enceinte 4 (la cabine à la cigarette) : sa piste est très basse par moments, alors les autres y restent plus présentes. Le moins qu'on y entend des pistes 1, 2 et 3 ; jusqu'à `near` mètres d'elle, puis cela s'efface jusqu'à `far`. */
const CORNER = { least: [0.15, 0.65, 0.65, 0], near: 3, far: 5.5 };

/** Piste 1 : dense, elle ne monte que tout près de son enceinte et s'éteint au bord de sa zone. */
const first = (x: number, z: number) => {
  const [s] = SPEAKERS;
  // part du chemin parcourue entre l'enceinte et le bord de l'ovale, dans cette direction
  const [px, pz] = [(s.x - ZONE.x) / ZONE.w, (s.z - ZONE.z) / ZONE.l], [dx, dz] = [(x - s.x) / ZONE.w, (z - s.z) / ZONE.l];
  const [a, b, c] = [dx * dx + dz * dz, px * dx + pz * dz, px * px + pz * pz - 1];
  const t = a < 1e-9 ? 0 : a / (-b + Math.sqrt(b * b - a * c));
  return t < 1 ? 0.07 + 0.93 * (1 - t) ** 2.8 : 0.07 * Math.max(0, 1 - (t - 1) / 0.6) ** 1.5;
};

/** Volume des quatre pistes à un endroit. 2, 3 et 4 : au même niveau au milieu des trois enceintes, puis la plus proche passe devant. */
export const levels = (x: number, z: number) => {
  const one = first(x, z), far = SPEAKERS.slice(1).map((s) => Math.hypot(x - s.x, z - s.z));
  const near = far.map((d) => 1 / (d * d + 0.5)), sum = Math.hypot(...near);
  const away = Math.max(0, Math.min(1, (Math.min(...far) - 3.6) / 1.8)); // loin des trois, vers l'entrée, tout est un peu plus bas
  const trio = near.map((n) => ALWAYS + (1 - ALWAYS) * (n / sum)), full = Math.hypot(...trio);
  const all = [one, ...trio.map((v) => (v / full) * (1 - 0.45 * away) * (1 - 0.7 * one))];
  const loud = Math.max(1, Math.hypot(...all));
  const u = Math.max(0, Math.min(1, (CORNER.far - far[2]) / (CORNER.far - CORNER.near))), corner = u * u * (3 - 2 * u);
  return all.map((v, i) => Math.max(v / loud, CORNER.least[i] * corner));
};

/** L'étoile violette, dans un carré de 100 ; le bord blanc fait 6. */
export const STAR = '50,6 60.8,39 95,39 67.4,59.6 77.9,92.4 50,72.4 22.1,92.4 32.6,59.6 5,39 39.2,39';
