// La pierre et sa mousse qui s'effritent en sable gris clair : pour les chaînes (moss.ts) et les textes en marbre (stone.ts).
/** loose : part des grains qui s'écartent ; far : de combien, en px ; fill : densité ; worn : usure par endroits ; under : ce qu'il reste de pierre dessous ; drop : chute de ceux qui tombent, en px. */
export const SAND = { loose: 0.16, far: 5, fill: 0.8, worn: 0.55, under: 0.34, drop: 26 };
const TINT = [0.985, 0.972, 0.94]; // gris clair, à peine chaud

/** Bruit doux entre -1 et 1, qui varie selon la position et le temps. */
export const drift = () => {
  const seed = Math.random() * 1000;
  const smooth = (t: number) => t * t * (3 - 2 * t);
  const dot = (i: number, j: number) => { const s = Math.sin(i * 127.1 + j * 311.7 + seed) * 43758.5453; return (s - Math.floor(s)) * 2 - 1; };
  return (u: number, v: number) => {
    const [i, j] = [Math.floor(u), Math.floor(v)];
    const [a, b] = [smooth(u - i), smooth(v - j)];
    return (dot(i, j) * (1 - a) + dot(i + 1, j) * a) * (1 - b) + (dot(i, j + 1) * (1 - a) + dot(i + 1, j + 1) * a) * b;
  };
};

/** La mousse malade (pâle et duveteuse), puis la chaîne en sable, grain par grain, et l'ordre dans lequel elle s'effrite. */
export const decay = (from: Uint8ClampedArray, to: Uint8ClampedArray, order: Uint8ClampedArray, w: number, ratio: number, look = SAND): [Uint8ClampedArray, Uint8ClampedArray, Float32Array] => {
  const [pale, sand, late] = [new Uint8ClampedArray(to.length), new Uint8ClampedArray(to.length), new Float32Array(to.length / 4)];
  const [patch, grain] = [drift(), drift()];
  const h = to.length / 4 / w;
  const size = Math.max(1, Math.round(ratio * 0.6)); // un grain, en pixels de l'image
  const cols = Math.ceil(w / size);
  // Chaque grain : d'où il vient, s'il est là, sa teinte et son moment.
  const dice = Float32Array.from({ length: cols * Math.ceil(h / size) * 5 }, Math.random);
  for (let p = 0; p < to.length; p += 4) {
    const [px, py] = [(p / 4) % w, Math.floor(p / 4 / w)];
    const [x, y] = [px / ratio, py / ratio];
    const d = (Math.floor(py / size) * cols + Math.floor(px / size)) * 5;
    const wide = patch(x / 13, y / 13);
    if (to[p + 3] || from[p + 3]) {
      const fluff = 0.9 + 0.25 * grain(x / 2.2, y / 2.2);
      const light = (0.3 * to[p] + 0.55 * to[p + 1] + 0.15 * to[p + 2]) * fluff;
      // Ce qui est vert, ou dépasse de la pierre, est de la mousse.
      const moss = Math.min(1, Math.max(1 - from[p + 3] / 255, (Math.max(to[p], to[p + 1]) - to[p + 2] - 14) / 30, 0));
      [0.99, 0.98, 0.94].forEach((tint, c) => { pale[p + c] = to[p + c] * (1 - moss) + (92 + light * 0.85) * tint * moss; });
      pale[p + 3] = to[p + 3];
    }
    // Les grains libres viennent d'un peu plus haut ou d'à côté ; les autres bougent à peine.
    const far = dice[d + 2] < look.loose ? look.far : 1.1;
    const sx = Math.round(px - (dice[d] - 0.5) * far * ratio);
    const sy = Math.round(py - (dice[d + 1] * 0.8 - 0.25) * far * ratio);
    const q = sx < 0 || sx >= w || sy < 0 || sy >= h ? -1 : (sy * w + sx) * 4;
    const solid = q < 0 ? 0 : from[q + 3] / 255;
    const dust = q < 0 ? 0 : (to[q + 3] / 255) * (1 - solid) * 0.45; // la mousse qui dépassait : une poussière éparse
    const there = dice[d + 3] < Math.max(solid * (look.fill - look.worn * Math.max(0, wide)), dust) ? 1 : 0;
    const under = from[p + 3] / 255 * (look.under - 0.3 * Math.max(0, wide)); // ce qu'il reste de la pierre sous les grains
    const stone = solid > 0.3 ? (from[q] + from[q + 1] + from[q + 2]) / 3 : 190;
    const shade = (28 + stone * 0.9) * (0.86 + 0.28 * dice[d + 4]);
    TINT.forEach((tint, c) => { sand[p + c] = shade * tint; });
    sand[p + 3] = 255 * Math.max(there * Math.max(0.35, solid), under);
    late[p / 4] = Math.min(1, Math.max(0, 0.3 * (q < 0 ? 1 : order[q] / 255) + 0.24 + 0.36 * wide + 0.32 * dice[d + 4]));
  }
  return [pale, sand, late];
};
