// La mousse qui gagne lentement les chaînes, et le courant qui les fait bouger comme sous l'eau (Chain.astro et BrandChain.astro).
const DURATION = 120000; // temps pour que la mousse couvre la chaîne, en ms
const SOFT = 0.32; // part de ce temps que met chaque brin à apparaître
const SMALL = 0.4; // ampleur du mouvement de la petite chaîne sous « Fake Moss », 1 pour les autres
const LINK = { force: 5.2, speed: 2.1 }; // la chaîne qui mène à la page cachée bouge plus, et plus vite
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
  const size = img.closest('.brand-chain') ? SMALL : 1;
  const { force, speed } = img.closest('.chain a') ? LINK : { force: size, speed: 1 };
  const pad = Math.ceil(3 * force);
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

  const [rise, detail, side] = [drift(), drift(), drift()];
  /** Recopie la chaîne par fines colonnes, chacune un peu déplacée. Les deux bouts ne bougent pas de côté. */
  const ripple = (now: number, strength: number) => {
    // Chaque partie dérive à son propre rythme, de côté et en hauteur.
    const move = (x: number) => {
      const [at, reach, t] = [x / ratio / size, strength * force * ratio, now * speed];
      return [
        reach * 1.8 * side(at / 150, t / 5200) * Math.min(1, x / w * 8, (1 - x / w) * 8),
        reach * (2 * rise(at / 120, t / 3600) + 0.6 * detail(at / 55, t / 2500))
      ];
    };
    view.clearRect(0, 0, canvas.width, canvas.height);
    let [shift, lift] = move(0);
    for (let x = 0; x < w; x += 4) {
      const [after, up] = move(Math.min(w, x + 4));
      view.drawImage(chain, x - shift, 0, 4 + shift - after, h, x, pad * ratio + lift, 4, h);
      [shift, lift] = [after, up];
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
