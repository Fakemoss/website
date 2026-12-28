// La personne de dos dans la dernière cabine du bloc : des volumes simples, avec la photo projetée dessus.
// Chaque tranche : hauteur, bord gauche, bord droit (en pixels de la photo, 400 × 1030), puis avancée et épaisseur en mètres.
type Slice = [number, number, number, number, number];
export const PHOTO = { width: 400, height: 1030, middle: 205, floor: 1019, metre: 1003 / 1.76 };
const body: Slice[][] = [
  // buste et hanches
  [[106, 160, 236, 0.03, 0.05], [115, 148, 258, 0.03, 0.08], [130, 116, 294, 0.02, 0.1], [150, 102, 324, 0.01, 0.12], [200, 105, 325, 0, 0.13], [250, 113, 318, 0, 0.13], [300, 119, 311, 0, 0.12], [350, 118, 302, 0, 0.12], [400, 118, 307, 0, 0.12], [440, 100, 312, 0, 0.13], [480, 95, 316, 0, 0.13], [515, 90, 324, -0.01, 0.13], [550, 82, 323, -0.01, 0.12], [580, 120, 290, 0, 0.08]],
  // jambes
  [[540, 84, 206, 0, 0.11], [560, 78, 214, 0, 0.11], [600, 73, 196, 0, 0.1], [650, 72, 181, 0.01, 0.095], [700, 70, 169, 0.01, 0.09], [750, 65, 156, 0.01, 0.085], [800, 58, 144, 0, 0.08], [850, 53, 129, 0, 0.08], [900, 46, 121, 0, 0.08], [940, 44, 119, 0, 0.08], [970, 51, 119, 0, 0.08], [986, 62, 118, 0, 0.07]],
  [[540, 200, 322, 0, 0.11], [560, 206, 323, 0, 0.11], [600, 211, 325, 0, 0.1], [650, 226, 327, 0.01, 0.095], [700, 241, 328, 0.01, 0.09], [750, 247, 329, 0.01, 0.085], [800, 255, 331, 0, 0.08], [850, 259, 335, 0, 0.08], [900, 266, 343, 0, 0.08], [930, 269, 344, 0, 0.08], [946, 276, 334, 0, 0.07]],
  // bras, les mains devant
  [[150, 92, 120, 0, 0.05], [180, 73, 122, 0, 0.065], [200, 63, 122, 0, 0.07], [245, 56, 122, 0.01, 0.07], [252, 66, 119, 0.01, 0.055], [300, 61, 117, 0.03, 0.05], [350, 60, 107, 0.07, 0.045], [400, 65, 112, 0.12, 0.045], [430, 80, 107, 0.16, 0.035], [448, 92, 104, 0.18, 0.02]],
  [[150, 298, 324, 0, 0.05], [180, 298, 344, 0, 0.065], [205, 300, 357, 0, 0.07], [237, 300, 361, 0.01, 0.07], [250, 310, 354, 0.01, 0.055], [300, 306, 353, 0.03, 0.05], [340, 302, 349, 0.07, 0.045], [370, 300, 337, 0.11, 0.045], [400, 298, 317, 0.16, 0.03]],
  // chaussures
  [[918, 20, 48, 0.08, 0.03], [950, 19, 62, 0.07, 0.06], [975, 23, 116, 0.04, 0.12], [1000, 56, 119, 0.03, 0.13], [1018, 82, 118, 0.03, 0.12]],
  [[944, 276, 333, 0.03, 0.08], [975, 279, 334, 0.04, 0.12], [1000, 282, 334, 0.05, 0.14], [1018, 286, 328, 0.05, 0.13]]
];
const head: Slice[][] = [
  [[14, 134, 162, 0.03, 0.03], [22, 117, 183, 0.03, 0.07], [40, 104, 195, 0.03, 0.1], [60, 97, 201, 0.04, 0.11], [80, 97, 202, 0.05, 0.11], [100, 100, 186, 0.07, 0.09], [115, 108, 163, 0.09, 0.06], [124, 120, 142, 0.1, 0.03]],
  [[62, 142, 201, 0.01, 0.05], [85, 148, 214, 0.01, 0.06], [104, 156, 232, 0.01, 0.06], [116, 160, 240, 0.01, 0.06]]
];

/** Triangles d'un groupe de volumes : x vers la droite, y vers le haut, z vers la cuvette ; l'image est projetée depuis le dos. */
const loft = (parts: Slice[][]) => {
  const SIDES = 12, p: number[] = [], uv: number[] = [], n: [number, number, number][] = [];
  for (const slices of parts) for (let i = 0; i < slices.length - 1; i++) for (let k = 0; k < SIDES; k++) {
    const point = (j: number, side: number) => {
      const [y, a, b, forward, deep] = slices[j], angle = (side / SIDES) * Math.PI * 2, x = (a + b) / 2 + ((b - a) / 2) * Math.cos(angle);
      return { p: [(x - PHOTO.middle) / PHOTO.metre, (PHOTO.floor - y) / PHOTO.metre, forward + deep * Math.sin(angle)], uv: [x / PHOTO.width, 1 - y / PHOTO.height], n: [Math.cos(angle), 0, Math.sin(angle)] as [number, number, number] };
    };
    const [a, b, c, d] = [point(i, k), point(i, k + 1), point(i + 1, k + 1), point(i + 1, k)];
    for (const v of [a, b, c, a, c, d]) { p.push(...v.p); uv.push(...v.uv); n.push(v.n); }
  }
  return { p, uv, n };
};
export const GUEST = { body: loft(body), head: loft(head), neck: (PHOTO.floor - 112) / PHOTO.metre };
