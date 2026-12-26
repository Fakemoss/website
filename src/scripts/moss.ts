// La mousse qui gagne lentement les chaînes (Chain.astro et BrandChain.astro).
const DURATION = 120000; // temps pour que la mousse couvre la chaîne, en ms
const SOFT = 0.32; // part de ce temps que met chaque brin à apparaître

const load = async (src: string) => {
  const image = Object.assign(new Image(), { src });
  await image.decode();
  return image;
};

const grow = async (img: HTMLImageElement) => {
  const [bare, moss, growth] = await Promise.all([img.src, img.dataset.moss!, img.dataset.growth!].map(load));
  if (!img.isConnected) return;
  const ratio = Math.min(devicePixelRatio || 1, 3);
  const [w, h] = [Math.round(img.width * ratio), Math.round(img.height * ratio)];
  const canvas = Object.assign(document.createElement('canvas'), { width: w, height: h });
  canvas.style.width = `${img.getAttribute('width')}px`;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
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

  // Moins d'animations demandé : la chaîne est tout de suite couverte.
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  // La petite chaîne sous « Fake Moss » donne son heure de départ ; les autres partent de zéro à chaque page.
  const start = Number(img.dataset.start) || Date.now();
  const progress = () => Math.min(1, Math.max(0, (Date.now() - start) / DURATION));
  let last = performance.now();
  let time = still ? 1 : progress();
  paint(time);
  img.replaceWith(canvas);
  if (time === 1) return;
  const step = (now: number) => {
    if (!canvas.isConnected) return;
    time = progress();
    if (now - last > 150 || time === 1) {
      last = now;
      paint(time);
    }
    if (time < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
};

document.addEventListener('astro:page-load', () => {
  // Si une image manque, la chaîne reste simplement nue.
  document.querySelectorAll<HTMLImageElement>('img[data-moss]').forEach((img) => grow(img).catch(() => (img.style.visibility = '')));
});
