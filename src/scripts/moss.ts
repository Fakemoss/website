// La mousse qui gagne lentement les chaînes puis tombe en sable avec la pierre, et le courant qui les fait bouger comme sous l'eau (Chain.astro et BrandChain.astro).
import { rot as site } from './level';
const DURATION = 120000; // temps pour que la mousse couvre la chaîne, en ms
const ROT = { from: 90000, lasts: 120000 }; // puis elle pâlit, et la chaîne devient du sable qui garde sa forme : début et durée, en ms
const SAND = { loose: 0.16, drop: 26 }; // part des grains qui s'écartent, et chute de ceux qui tombent, en px
const RUSH = { on: 6000, off: 3000 }; // sous la souris ou le doigt, du marbre propre au sable, puis le retour à l'état d'avant, en ms
const SOFT = 0.32; // part de ce temps que met chaque brin à apparaître
const SMALL = 0.4; // ampleur du mouvement de la petite chaîne sous « Fake Moss », 1 pour les autres
// La chaîne qui mène à la page cachée et celle de l'écran d'entrée sont des mirages : hauteur en px, ondulations d'un bout à l'autre, temps d'une ondulation en ms…
const LINK = { height: 5, turns: 1.3, period: 6500 };
const HAZE = 0.5; // … tremblement de l'air, en px…
const GLITCH = { every: [2200, 6500], shift: 9 }; // … et l'image qui décroche un instant : entre deux fois, en ms, et de combien, en px.
// Où les maillons de chaque chaîne s'articulent, en px dans l'image d'origine (à mesurer pour une nouvelle chaîne).
export const JOINTS: Record<string, number[]> = {
  1: [110, 160, 207, 264, 340],
  2: [100, 167, 229, 285, 330, 385, 457, 533, 590, 642, 700, 767, 832, 895, 965],
  3: [125, 202, 252, 300, 370, 430, 497, 577, 630, 690],
  4: [110, 195, 240, 300, 385, 460, 527, 607, 660, 715, 770, 830, 880],
  5: [102, 165, 215, 262, 345, 395, 445, 520, 590, 645, 738, 800, 872, 945, 980],
  6: [110, 190, 245, 328, 380, 465, 540, 580],
  7: [100, 185, 240, 310, 395, 425, 510, 585, 645, 732, 795, 865, 915, 950]
};
const EASE = 3000; // le mouvement commence en douceur

/** Bruit doux entre -1 et 1, qui varie selon la position et le temps. */
const drift = () => {
  const seed = Math.random() * 1000;
  const smooth = (t: number) => t * t * (3 - 2 * t);
  const dot = (i: number, j: number) => { const s = Math.sin(i * 127.1 + j * 311.7 + seed) * 43758.5453; return (s - Math.floor(s)) * 2 - 1; };
  return (u: number, v: number) => {
    const [i, j] = [Math.floor(u), Math.floor(v)];
    const [a, b] = [smooth(u - i), smooth(v - j)];
    return (dot(i, j) * (1 - a) + dot(i + 1, j) * a) * (1 - b) + (dot(i, j + 1) * (1 - a) + dot(i + 1, j + 1) * a) * b;
  };
};

type Sway = (x: number, now: number) => number;

/** Comme sous l'eau : chaque articulation monte et descend à son propre rythme. */
const water = (size: number): Sway => {
  const [rise, detail] = [drift(), drift()];
  return (x, now) => size * (2 * rise(x / size / 120, now / 3600) + 0.8 * detail(x / size / 55, now / 2500));
};

/** La même chose en plus ample, avec autant d'ondulations et d'énergie sur une chaîne courte que sur une longue. */
const swim = (width: number): Sway => {
  const [a, b, c, d] = Array.from({ length: 4 }, () => Math.random() * 6.28);
  const way = Math.random() < 0.5 ? 1 : -1;
  const height = LINK.height * Math.min(1, Math.sqrt(width / 330)); // un peu moins sur les plus courtes, sinon les maillons se tordent
  return (x, now) => {
    const u = x / width, t = now / LINK.period;
    // Le rythme et la forme changent sans cesse, pour que rien ne se répète.
    const turn = a + 6.283 * (way * LINK.turns * u + t) + 0.8 * Math.sin(2.3 * u + 2.7 * t + b) + 0.5 * Math.sin(4.1 * u - 1.7 * t + c);
    return height * (0.86 + 0.14 * Math.sin(3 * u + 1.1 * t + d)) * Math.sin(turn);
  };
};

const between = (a: number, b: number) => a + Math.random() * (b - a);

type Slip = { top: number; bottom: number; by: number };
/** Le décrochage : quelques bandes de l'image sautent de côté, deux à cinq fois de suite, puis tout revient. */
const glitch = () => {
  let [next, until, left] = [0, 0, 0];
  let slips: Slip[] = [];
  return (now: number, height: number) => {
    next ||= now + between(1500, 3500);
    if (now > next && !left) left = Math.round(between(2, 5));
    if (left && now > until) {
      until = now + between(50, 130);
      slips = --left ? Array.from({ length: Math.round(between(1, 3)) }, () => {
        const top = between(0.1, 0.8) * height;
        return { top, bottom: top + between(0.08, 0.3) * height, by: (Math.random() < 0.5 ? -1 : 1) * between(0.35, 1) * GLITCH.shift };
      }) : [];
      if (!left) next = now + between(GLITCH.every[0], GLITCH.every[1]);
    }
    return slips;
  };
};

const load = async (src: string) => {
  const image = Object.assign(new Image(), { src });
  await image.decode();
  return image;
};

/** La mousse malade (pâle et duveteuse), puis la chaîne en sable, grain par grain, et l'ordre dans lequel elle s'effrite. */
const decay = (from: Uint8ClampedArray, to: Uint8ClampedArray, order: Uint8ClampedArray, w: number, ratio: number): [Uint8ClampedArray, Uint8ClampedArray, Float32Array] => {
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
      [1, 0.98, 0.9].forEach((tint, c) => { pale[p + c] = to[p + c] * (1 - moss) + (92 + light * 0.85) * tint * moss; });
      pale[p + 3] = to[p + 3];
    }
    // Les grains libres viennent d'un peu plus haut ou d'à côté ; les autres bougent à peine.
    const far = dice[d + 2] < SAND.loose ? 5 : 1.1;
    const sx = Math.round(px - (dice[d] - 0.5) * far * ratio);
    const sy = Math.round(py - (dice[d + 1] * 0.8 - 0.25) * far * ratio);
    const q = sx < 0 || sx >= w || sy < 0 || sy >= h ? -1 : (sy * w + sx) * 4;
    const solid = q < 0 ? 0 : from[q + 3] / 255;
    const dust = q < 0 ? 0 : (to[q + 3] / 255) * (1 - solid) * 0.45; // la mousse qui dépassait : une poussière éparse
    const there = dice[d + 3] < Math.max(solid * (0.8 - 0.55 * Math.max(0, wide)), dust) ? 1 : 0;
    const under = from[p + 3] / 255 * (0.34 - 0.3 * Math.max(0, wide)); // ce qu'il reste de la pierre sous les grains
    const stone = solid > 0.3 ? (from[q] + from[q + 1] + from[q + 2]) / 3 : 190;
    const shade = (28 + stone * 0.9) * (0.86 + 0.28 * dice[d + 4]);
    [1.03, 0.98, 0.87].forEach((tint, c) => { sand[p + c] = shade * tint; });
    sand[p + 3] = 255 * Math.max(there * Math.max(0.35, solid), under);
    late[p / 4] = Math.min(1, Math.max(0, 0.3 * (q < 0 ? 1 : order[q] / 255) + 0.24 + 0.36 * wide + 0.32 * dice[d + 4]));
  }
  return [pale, sand, late];
};

// La chaîne (ou le nom posé dessus) sous la souris, ou sous le doigt tant qu'il appuie.
let hand: { host: Element; x: number } | null = null;
const reach = (e: PointerEvent) => {
  const host = (e.target as Element).closest?.('.chain, .brand');
  hand = host ? { host, x: e.clientX } : null;
};
for (const type of ['pointermove', 'pointerover'] as const) document.addEventListener(type, (e) => { if (e.pointerType !== 'touch') reach(e); }, { passive: true });
document.addEventListener('pointerdown', reach, { passive: true });
for (const type of ['pointerup', 'pointercancel'] as const) document.addEventListener(type, (e) => { if (e.pointerType === 'touch') hand = null; });
document.documentElement.addEventListener('pointerleave', () => { hand = null; });

// ESSAI, à enlever : ?enter=a ou ?enter=c
const TRIAL = new URLSearchParams(location.search).get('enter');
/** La pierre nue de l'écran d'entrée, pour retrouver les lettres même en sable (fall.ts). */
export const shapes = new WeakMap<HTMLCanvasElement, { from: Uint8ClampedArray; pad: number; w: number; h: number; ratio: number; sandy: () => number }>();

const grow = async (img: HTMLImageElement) => {
  const [bare, moss, growth] = await Promise.all([img.src, img.dataset.moss!, img.dataset.growth!].map(load));
  if (!img.isConnected) return;
  const ratio = Math.min(Math.max(devicePixelRatio || 1, 2), 3);
  const [w, h] = [Math.round(img.width * ratio), Math.round(img.height * ratio)];
  // La chaîne et sa mousse sont peintes à part ; le canvas visible la recopie en mouvement, avec un peu de marge en haut et en bas.
  const chain = Object.assign(document.createElement('canvas'), { width: w, height: h });
  const ctx = chain.getContext('2d')!;
  const fixed = 'fixed' in img.dataset; // le nom de l'écran d'entrée : de la pierre, il ne bouge pas
  const link = !fixed && !!img.closest('.chain a, .enter');
  const brand = !!img.closest('.brand-chain');
  const size = brand ? SMALL : 1;
  const sway: Sway = fixed ? () => 0 : link ? swim(img.width) : water(size);
  const pad = link ? LINK.height + 4 : Math.ceil(3 * size);
  const edge = link ? GLITCH.shift + 4 : 0; // de la place à droite pour ce qui dépasse
  // La chaîne vers Mors, et tout chez Mors, gardent leur vraie mousse. L'écran d'entrée ne dure pas assez longtemps.
  const entry = TRIAL === 'a' && !!img.closest('.enter');
  const rots = brand || entry || (!fixed && !link && !img.dataset.duration && !document.querySelector('.rest'));
  const drop = rots ? Math.round(SAND.drop * size) : 0; // et en bas pour le sable qui tombe
  const canvas = Object.assign(document.createElement('canvas'), { width: w + edge * ratio, height: h + (2 * pad + drop) * ratio });
  Object.assign(canvas.style, { width: `${Number(img.getAttribute('width')) + edge}px`, position: 'relative', top: `${-pad}px`, marginBottom: `${-2 * pad - drop}px` });
  if (drop) canvas.style.pointerEvents = 'none'; // le sable passe devant les liens du dessous, sans gêner le clic
  canvas.dataset.width = String(img.width); // sans la place à droite (fall.ts)
  const view = canvas.getContext('2d')!;
  const pixels = (image: HTMLImageElement) => {
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(image, 0, 0, w, h);
    return ctx.getImageData(0, 0, w, h).data;
  };
  const [from, to, order] = [bare, moss, growth].map(pixels);
  const out = ctx.createImageData(w, h);

  const [pale, sand, late] = rots ? decay(from, to, order, w, ratio) : [];

  const paint = (time: number, rot: number) => {
    const front = time * (1 + SOFT);
    for (let p = 0; p < out.data.length; p += 4) {
      const k = Math.min(1, Math.max(0, (front - order[p] / 255) / SOFT));
      const mix = k * k * (3 - 2 * k);
      const [a, b] = [from[p + 3] * (1 - mix), to[p + 3] * mix];
      const alpha = a + b;
      for (let c = 0; c < 3; c++) out.data[p + c] = alpha ? (from[p + c] * a + to[p + c] * b) / alpha : 0;
      out.data[p + 3] = alpha;
      if (!rot) continue;
      const age = rot * 1.7 - late![p / 4];
      if (age <= 0) continue;
      const [one, two] = [Math.min(1, age / 0.22), Math.min(1, Math.max(0, (age - 0.2) / 0.42))];
      // Pondéré par l'opacité : un grain qui arrive ou s'en va ne noircit pas.
      const old = out.data[p + 3] + (pale![p + 3] - out.data[p + 3]) * one;
      const [stay, come] = [old * (1 - two), sand![p + 3] * two];
      const sum = stay + come;
      for (let c = 0; c < 3; c++) {
        const sick = out.data[p + c] + (pale![p + c] - out.data[p + c]) * one;
        out.data[p + c] = sum ? (sick * stay + sand![p + c] * come) / sum : 0;
      }
      out.data[p + 3] = sum;
    }
    ctx.putImageData(out, 0, 0);
  };

  // Les endroits où les maillons s'articulent, d'un bout à l'autre de l'image.
  const joints = [0, ...(fixed ? [] : JOINTS[/chain-(\d)-bare/.exec(img.src)?.[1] ?? ''] ?? []).map((x) => Math.round(x / bare.width * w)), w];

  /** Recopie la chaîne maillon par maillon : chacun pivote d'un bloc sur ses voisins, sans se déformer. */
  const ripple = (c: CanvasRenderingContext2D, now: number, strength: number) => {
    c.clearRect(0, 0, canvas.width, canvas.height);
    const lifts = joints.map((x) => sway(x / ratio, now) * strength * ratio);
    for (let i = 1; i < joints.length; i++) {
      const [left, right] = [joints[i - 1], joints[i]];
      const slope = (lifts[i] - lifts[i - 1]) / (right - left);
      c.setTransform(1, slope, 0, 1, 0, pad * ratio + lifts[i - 1] - slope * left);
      c.drawImage(chain, left, 0, right - left, h, left, 0, right - left, h);
    }
    c.setTransform(1, 0, 0, 1, 0, 0);
  };

  // Quelques grains se détachent du bas des maillons et tombent doucement.
  const falling = rots ? Array.from({ length: Math.round(img.width / 3.5) }, () => ({ turn: -1, x: 0, y: 0, tone: '', offset: Math.random(), period: between(5000, 11000) })) : [];
  const trickle = (now: number, much: number) => {
    const side = Math.max(1, Math.round(ratio * 0.6));
    falling.forEach((g, i) => {
      if (i / falling.length >= much) return;
      const t = now / g.period + g.offset;
      if (Math.floor(t) !== g.turn) { // il repart d'un autre endroit de la pierre
        g.turn = Math.floor(t);
        g.x = Math.floor(Math.random() * w);
        g.y = h - 1;
        while (g.y > 0 && from[(g.y * w + g.x) * 4 + 3] < 200) g.y--;
        const p = (g.y * w + g.x) * 4;
        g.tone = [0, 1, 2].map((c) => Math.round(sand![p + c] * 0.78)).join(', '); // un peu plus foncé, pour le voir sur le fond
      }
      if (!g.y) return;
      const k = t % 1;
      const alpha = Math.min(1, k * 6) * (1 - k) ** 0.8;
      view.fillStyle = `rgba(${g.tone}, ${alpha.toFixed(2)})`;
      view.fillRect(Math.round(g.x + Math.sin(k * 5 + g.offset * 9) * 1.5 * ratio), Math.round(g.y + pad * ratio + k ** 1.7 * drop * ratio), side, side);
    });
  };

  // Le mirage : la chaîne en mouvement est peinte à part, puis recopiée ligne par ligne à travers l'air qui tremble.
  const air = link ? Object.assign(document.createElement('canvas'), { width: canvas.width, height: canvas.height }).getContext('2d')! : null;
  const slip = glitch();
  const show = (now: number, strength: number) => {
    if (!air) return ripple(view, now, strength);
    ripple(air, now, strength);
    view.clearRect(0, 0, canvas.width, canvas.height);
    const t = now / 1000;
    const slips = strength < 1 ? [] : slip(now, canvas.height / ratio);
    for (let row = 0; row < canvas.height; row += 2) {
      const y = row / ratio;
      const gust = strength * HAZE * (0.6 + 0.4 * Math.sin(0.05 * y + 0.7 * t));
      let dx = gust * (Math.sin(0.21 * y + 3.1 * t) + 0.3 * Math.sin(0.46 * y + 4.7 * t + 1));
      for (const { top, bottom, by } of slips) if (y > top && y < bottom) dx += by;
      const dy = gust * 0.7 * Math.sin(0.3 * y + 2.3 * t);
      view.drawImage(air.canvas, 0, Math.max(0, row + dy * ratio), canvas.width, 2, dx * ratio, row, canvas.width, 2);
    }
    // Pendant le décrochage, une image fantôme se détache à peine.
    if (slips.length) {
      view.globalAlpha = 0.3;
      view.drawImage(air.canvas, slips[0].by * ratio * 0.9, -ratio);
      view.globalAlpha = 1;
    }
  };

  // Moins d'animations demandé : la chaîne est tout de suite couverte, et immobile.
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const start = Date.now(); // les chaînes partent de zéro à chaque page
  const duration = Number(img.dataset.duration) || DURATION; // plus court sur l'écran d'entrée
  const ends = entry ? { from: 9000, lasts: 14000 } : ROT;
  const part = (x: number) => Math.min(1, Math.max(0, x));
  let rush = 0; // de l'état normal (0) au sable (1), sous la souris : l'horloge, elle, ne change pas
  // La petite chaîne sous « Fake Moss » n'a pas d'heure : elle montre l'état du site, d'abord la mousse, puis la pourriture (jamais chez Mors).
  const follows = brand && site.alive && !still;
  let level = site.level;
  /** L'âge de la chaîne, de 0 à 1 (tout en sable), sans la souris. */
  const life = () => follows ? level : part((Date.now() - start) / (ends.from + ends.lasts));
  const state = (): [number, number] => {
    if (still) return [1, 0];
    const safe = !rots || (brand && !!document.querySelector('.rest'));
    if (!rots) return [part((Date.now() - start) / duration), 0];
    const age = life() + rush * (1 - life());
    if (follows) return [part(age / 0.5), safe ? 0 : part((age - 0.4) / 0.6)];
    const spent = age * (ends.from + ends.lasts);
    return [part(spent / duration), safe ? 0 : part((spent - ends.from) / ends.lasts)];
  };
  const touched = () => {
    if (!rots || entry || !hand || hand.host !== canvas.closest('.chain, .brand') || document.querySelector('.rest')) return false;
    const { left } = canvas.getBoundingClientRect();
    return hand.x > left && hand.x < left + img.width;
  };
  let [time, rot] = state();
  paint(time, rot);
  show(0, 0);
  if (entry) shapes.set(canvas, { from, pad, w, h, ratio, sandy: () => rot });
  img.replaceWith(canvas);
  if (still) return;

  const begin = performance.now();
  let [painted, drawn, frame] = [begin, begin, 0];
  const step = (now: number) => {
    frame = 0;
    if (!canvas.isConnected) return seen.disconnect();
    const over = touched();
    const hurry = over ? rush < 1 : rush > 0;
    if ((follows || hurry || time < 1 || (rots && rot < 1)) && now - painted > (hurry ? 60 : duration < DURATION ? 150 : 300)) {
      // Plus la chaîne est déjà avancée, moins il reste à parcourir.
      if (hurry) rush = part(rush + Math.min(120, now - painted) / Math.max(0.15, 1 - life()) * (over ? 1 / RUSH.on : -1 / RUSH.off));
      painted = now;
      const was = [time, rot];
      if (follows) level += Math.abs(site.level - level) < 0.004 ? 0 : Math.max(-0.035, Math.min(0.035, (site.level - level) * 0.2));
      [time, rot] = state();
      if (!follows || time !== was[0] || rot !== was[1]) paint(time, rot);
    }
    if (fixed && !entry ? now === painted : now - drawn > 30) {
      drawn = now;
      const k = Math.min(1, (now - begin) / EASE);
      show(now, k * k * (3 - 2 * k));
      if (rot > 0.35) trickle(now, (rot - 0.35) / 0.65);
    }
    if (!fixed || time < 1 || entry) frame = requestAnimationFrame(step);
  };
  // Rien ne tourne quand la chaîne n'est pas à l'écran.
  const seen = new IntersectionObserver((entries) => {
    cancelAnimationFrame(frame);
    if (entries.at(-1)!.isIntersecting) frame = requestAnimationFrame(step);
  });
  seen.observe(canvas);
};

document.addEventListener('astro:page-load', () => {
  // Si une image manque, la chaîne reste simplement nue.
  document.querySelectorAll<HTMLImageElement>('img[data-moss]').forEach((img) => grow(img).catch(() => (img.style.visibility = '')));
});
