// La mousse qui gagne lentement les chaînes, et le courant qui les fait bouger comme sous l'eau (Chain.astro et BrandChain.astro).
const DURATION = 120000; // temps pour que la mousse couvre la chaîne, en ms
const SOFT = 0.32; // part de ce temps que met chaque brin à apparaître
const SMALL = 0.4; // ampleur du mouvement de la petite chaîne sous « Fake Moss », 1 pour les autres
// La chaîne qui mène à la page cachée et celle de l'écran d'entrée sont des mirages : hauteur en px, ondulations d'un bout à l'autre, temps d'une ondulation en ms…
const LINK = { height: 5, turns: 1.3, period: 6500 };
const HAZE = 2.3; // … tremblement de l'air, en px…
const GLITCH = { every: [2200, 6500], shift: 9 }; // … et l'image qui décroche un instant : entre deux fois, en ms, et de combien, en px.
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

type Sway = (x: number, now: number) => [number, number];

/** Comme sous l'eau : chaque partie dérive à son propre rythme, de côté et en hauteur. */
const water = (size: number): Sway => {
  const [rise, detail, side] = [drift(), drift(), drift()];
  return (x, now) => [
    size * 1.8 * side(x / size / 150, now / 5200),
    size * (2 * rise(x / size / 120, now / 3600) + 0.6 * detail(x / size / 55, now / 2500))
  ];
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
    const lift = height * (0.86 + 0.14 * Math.sin(3 * u + 1.1 * t + d));
    return [0.45 * lift * Math.cos(turn), lift * Math.sin(turn)];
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
  const size = img.closest('.brand-chain') ? SMALL : 1;
  const sway: Sway = fixed ? () => [0, 0] : link ? swim(img.width) : water(size);
  const pad = link ? LINK.height + 4 : Math.ceil(3 * size);
  const edge = link ? GLITCH.shift + 4 : 0; // de la place à droite pour ce qui dépasse
  const canvas = Object.assign(document.createElement('canvas'), { width: w + edge * ratio, height: h + 2 * pad * ratio });
  Object.assign(canvas.style, { width: `${Number(img.getAttribute('width')) + edge}px`, position: 'relative', top: `${-pad}px`, marginBottom: `${-2 * pad}px` });
  const view = canvas.getContext('2d')!;
  const pixels = (image: HTMLImageElement) => {
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(image, 0, 0, w, h);
    return ctx.getImageData(0, 0, w, h).data;
  };
  const [from, to, order] = [bare, moss, growth].map(pixels);
  const out = ctx.createImageData(w, h);

  const paint = (time: number) => {
    const front = time * (1 + SOFT);
    for (let p = 0; p < out.data.length; p += 4) {
      const k = Math.min(1, Math.max(0, (front - order[p] / 255) / SOFT));
      const mix = k * k * (3 - 2 * k);
      const [a, b] = [from[p + 3] * (1 - mix), to[p + 3] * mix];
      const alpha = a + b;
      for (let c = 0; c < 3; c++) out.data[p + c] = alpha ? (from[p + c] * a + to[p + c] * b) / alpha : 0;
      out.data[p + 3] = alpha;
    }
    ctx.putImageData(out, 0, 0);
  };

  /** Recopie la chaîne par fines colonnes, chacune un peu déplacée. Les deux bouts ne bougent pas de côté. */
  const ripple = (c: CanvasRenderingContext2D, now: number, strength: number) => {
    const move = (x: number) => {
      const [side, lift] = sway(x / ratio, now);
      return [side * strength * ratio * Math.min(1, x / w * 8, (1 - x / w) * 8), lift * strength * ratio];
    };
    c.clearRect(0, 0, canvas.width, canvas.height);
    let [shift, lift] = move(0);
    for (let x = 0; x < w; x += 4) {
      const [after, up] = move(Math.min(w, x + 4));
      c.drawImage(chain, x - shift, 0, 4 + shift - after, h, x, pad * ratio + lift, 4, h);
      [shift, lift] = [after, up];
    }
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
  // La petite chaîne sous « Fake Moss » donne son heure de départ ; les autres partent de zéro à chaque page.
  const start = Number(img.dataset.start) || Date.now();
  const duration = Number(img.dataset.duration) || DURATION; // plus court sur l'écran d'entrée
  const progress = () => Math.min(1, Math.max(0, (Date.now() - start) / duration));
  let time = still ? 1 : progress();
  paint(time);
  show(0, 0);
  img.replaceWith(canvas);
  if (still) return;

  const begin = performance.now();
  let [painted, drawn, frame] = [begin, begin, 0];
  const step = (now: number) => {
    frame = 0;
    if (!canvas.isConnected) return seen.disconnect();
    if (time < 1 && now - painted > 150) {
      painted = now;
      time = progress();
      paint(time);
    }
    if (fixed ? now === painted : now - drawn > 30) {
      drawn = now;
      const k = Math.min(1, (now - begin) / EASE);
      show(now, k * k * (3 - 2 * k));
    }
    if (!fixed || time < 1) frame = requestAnimationFrame(step);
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
