// Trois mouvements à l'essai pour les chaînes. `size` : 1 pour les grandes, moins pour la petite ; `width` en px.
// Chacun donne, pour un instant, le déplacement [de côté, en hauteur] de chaque point de la chaîne, en px.
type Sway = (size: number, width: number) => (now: number) => (x: number) => [number, number];

const between = (a: number, b: number) => a + Math.random() * (b - a);
const smooth = (k: number) => { const t = Math.min(1, Math.max(0, k)); return t * t * (3 - 2 * t); };

/** Bruit doux entre -1 et 1, qui varie selon la position et le temps. */
const drift = () => {
  const seed = Math.random() * 1000;
  const dot = (i: number, j: number) => { const s = Math.sin(i * 127.1 + j * 311.7 + seed) * 43758.5453; return (s - Math.floor(s)) * 2 - 1; };
  return (u: number, v: number) => {
    const [i, j] = [Math.floor(u), Math.floor(v)];
    const [a, b] = [smooth(u - i), smooth(v - j)];
    return (dot(i, j) * (1 - a) + dot(i + 1, j) * a) * (1 - b) + (dot(i, j + 1) * (1 - a) + dot(i + 1, j + 1) * a) * b;
  };
};

/** Sous l'eau : chaque partie dérive à son propre rythme. */
const water: Sway = (size) => {
  const [rise, detail, side] = [drift(), drift(), drift()];
  return (now) => (x) => [
    size * 1.8 * side(x / 150 / size, now / 5200),
    size * (2 * rise(x / 120 / size, now / 3600) + 0.6 * detail(x / 55 / size, now / 2500))
  ];
};

/** Respiration : un souffle part d'un endroit et gagne les maillons voisins. */
const breath: Sway = (size, width) => {
  const slow = drift();
  let breaths: { at: number; from: number; lasts: number; force: number }[] = [];
  return (now) => {
    let last = breaths.at(-1);
    while (!last || now > last.at + last.lasts) {
      last = { at: last && now - last.at < 20000 ? last.at + last.lasts : now, from: last ? Math.min(width * 0.9, Math.max(width * 0.1, last.from + between(-0.25, 0.25) * width)) : between(0.2, 0.8) * width, lasts: between(5200, 7400), force: between(0.75, 1.1) };
      breaths = [...breaths, last].slice(-2);
    }
    return (x) => {
      let [side, up] = [0, 0];
      for (const { at, from, lasts, force } of breaths) {
        const away = Math.abs(x - from) / width;
        const p = (now - at - away * 1300) / lasts;
        const air = force * (p < 0.36 ? smooth(p / 0.36) : 1 - smooth((p - 0.36) / 0.52));
        up = Math.max(up, air * (1 - 0.55 * away));
        side += air * ((x - from) / width) * 1.6;
      }
      return [size * side, size * (1.4 - 3 * up + 0.5 * slow(x / 90 / size, now / 6000))];
    };
  };
};

/** Frisson : immobile, puis un léger mouvement la traverse et s'éteint en route. */
const shiver: Sway = (size, width) => {
  let run = { at: -1e9, from: 0, way: 1, force: 0, speed: 60, length: 80 };
  let next = 0;
  return (now) => {
    next ||= now + between(1500, 4500);
    if (now > next) {
      const way = Math.random() < 0.5 ? 1 : -1;
      run = { at: now, from: width * (way > 0 ? between(0, 0.4) : between(0.6, 1)), way, force: between(0.65, 1), speed: between(45, 75), length: between(70, 105) };
      next = now + between(6000, 14000);
    }
    const age = (now - run.at) / 1000;
    const level = run.force * smooth(age / 1.1) * (1 - smooth((age - 1.8) / 3.4));
    if (!level) return () => [0, 0];
    const head = run.from + run.way * run.speed * size * age;
    return (x) => {
      const u = (x - head) / (run.length * size);
      const env = level * Math.exp(-(u * u) / 0.55);
      return [size * 1.3 * env * Math.cos(u * 5.2), size * 2.6 * env * Math.sin(u * 5.2 + age * 0.8)];
    };
  };
};

export const sways = { a: water, b: breath, c: shiver };
