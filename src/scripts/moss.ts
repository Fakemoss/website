// La mousse qui gagne lentement les chaînes, et la vague qui les parcourt (Chain.astro et BrandChain.astro).
const DURATION = 120000; // temps pour que la mousse couvre la chaîne, en ms
const SOFT = 0.32; // part de ce temps que met chaque brin à apparaître
const WAVE = { height: 1.5, length: 260 }; // de part et d'autre de la position de repos, et d'une crête à l'autre, en px
const SMALL = { height: 0.6, length: 90 }; // la petite chaîne sous « Fake Moss »
const PERIOD = 7000; // temps d'une vague, en ms
const EASE = 3000; // le mouvement commence en douceur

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
  // La chaîne et sa mousse sont peintes à part ; le canvas visible la recopie avec la vague, et un peu de marge en haut et en bas.
  const chain = Object.assign(document.createElement('canvas'), { width: w, height: h });
  const ctx = chain.getContext('2d')!;
  const wave = img.closest('.brand-chain') ? SMALL : WAVE;
  const pad = Math.ceil(wave.height) + 1;
  const canvas = Object.assign(document.createElement('canvas'), { width: w, height: h + 2 * pad * ratio });
  Object.assign(canvas.style, { width: `${img.getAttribute('width')}px`, position: 'relative', top: `${-pad}px`, marginBottom: `${-2 * pad}px` });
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

  const phase = Math.random() * 6.28;
  /** Recopie la chaîne par fines colonnes, chacune à la hauteur de la vague. */
  const ripple = (now: number, strength: number) => {
    const at = (x: number, length: number, period: number) => Math.sin(6.283 * (x / ratio / length - now / period) + phase);
    view.clearRect(0, 0, canvas.width, canvas.height);
    for (let x = 0; x < w; x += 4) {
      const lift = strength * wave.height * (0.7 * at(x, wave.length, PERIOD) + 0.3 * at(x, wave.length * 0.58, PERIOD * 1.6));
      view.drawImage(chain, x, 0, 4, h, x, (pad + lift) * ratio, 4, h);
    }
  };

  // Moins d'animations demandé : la chaîne est tout de suite couverte, et immobile.
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  // La petite chaîne sous « Fake Moss » donne son heure de départ ; les autres partent de zéro à chaque page.
  const start = Number(img.dataset.start) || Date.now();
  const progress = () => Math.min(1, Math.max(0, (Date.now() - start) / DURATION));
  let time = still ? 1 : progress();
  paint(time);
  ripple(0, 0);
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
    if (now - drawn > 30) {
      drawn = now;
      const k = Math.min(1, (now - begin) / EASE);
      ripple(now, k * k * (3 - 2 * k));
    }
    frame = requestAnimationFrame(step);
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
