// Relief caché dans le fond : de la mousse, placée au hasard à chaque page, que la souris ou le doigt fait sortir lentement.
// Images en gris (src/assets/relief) : le gris moyen ne change rien, plus sombre = ombre, plus clair = lumière.
const files = Object.values(import.meta.glob<string>('../assets/relief/*.webp', { eager: true, query: '?url', import: 'default' }));

const SIZE = 290; // largeur d'une touffe, en px, à 25 % près
const EVERY = 1.4; // une seule touffe par tranche de page, en hauteurs d'écran
const REACH = 78; // largeur du passage, en px
const RISE = 0.45; // le relief monte, en secondes
const FADE = 4.2; // puis se referme
const CELL = 8; // la trace de la souris est gardée sur une petite grille

const still = matchMedia('(prefers-reduced-motion: reduce)');
const canvas = Object.assign(document.createElement('canvas'), { className: 'relief', ariaHidden: 'true' });
const ctx = canvas.getContext('2d')!;
const mask = document.createElement('canvas');
const mctx = mask.getContext('2d')!;
const images = new Map<string, HTMLCanvasElement>();
/** Position du centre (x de 0 à 1, y en px dans la page) et largeur en px. */
let pieces: { image: HTMLCanvasElement; x: number; y: number; size: number }[] = [];
let heat = new Float32Array(), lift = new Float32Array();
let cols = 0, rows = 0, scale = 1, frame = 0, before = 0, placed = 0;
let pointer: { x: number; y: number } | null = null; // dans l'écran
let last: { x: number; y: number } | null = null; // dans la page
let shelf: string[] = [];

/** Le gris devient du noir ou du blanc plus ou moins transparent : là où il n'y a rien, le fond reste intact. */
const load = (src: string) => {
  const known = images.get(src);
  if (known) return known;
  const layer = Object.assign(document.createElement('canvas'), { width: 0 });
  const image = Object.assign(new Image(), { src });
  image.decode().then(() => {
    Object.assign(layer, { width: image.naturalWidth, height: image.naturalHeight });
    const c = layer.getContext('2d')!;
    c.drawImage(image, 0, 0);
    const pixels = c.getImageData(0, 0, layer.width, layer.height), d = pixels.data;
    for (let i = 0; i < d.length; i += 4) {
      const light = d[i] - 128;
      d[i + 3] = Math.max(0, Math.abs(light) - 2) * 2;
      d[i] = d[i + 1] = d[i + 2] = light > 0 ? 255 : 0;
    }
    c.putImageData(pixels, 0, 0);
    wake();
  }).catch(() => images.delete(src));
  images.set(src, layer);
  return layer;
};
const next = () => { shelf.push(shelf.shift()!); return load(shelf.at(-1)!); };
const between = (a: number, b: number) => a + Math.random() * (b - a);

/** Un tirage par tranche, jusqu'en bas de la page. */
const place = (height: number) => {
  const [vw, vh] = [innerWidth, innerHeight];
  // À côté d'une photo, on reste du côté du texte.
  const [left, right] = vw < 780 ? [0.35, 0.75] : document.querySelector('.columns figure') ? [0.15, 0.42] : [0.35, 0.88];
  for (; placed * EVERY * vh < height; placed++) {
    const size = Math.min(SIZE, vw * 0.6) * between(0.75, 1.25);
    pieces.push({ image: next(), x: between(left, right), y: (placed * EVERY + between(0.25, 0.8)) * vh, size });
  }
};

const measure = () => {
  const [vw, vh] = [innerWidth, innerHeight];
  const height = Math.max(vh, document.body.offsetHeight);
  scale = Math.min(devicePixelRatio, 1.5);
  const [w, h] = [Math.round(vw * scale), Math.round(vh * scale)];
  if (canvas.width !== w || canvas.height !== h) Object.assign(canvas, { width: w, height: h });
  const [c, r] = [Math.ceil(vw / CELL), Math.ceil(height / CELL)];
  if (c !== cols || r !== rows) {
    const keep = c === cols ? Math.min(heat.length, c * r) : 0;
    const grow = (from: Float32Array) => { const to = new Float32Array(c * r); to.set(from.subarray(0, keep)); return to; };
    [heat, lift, cols, rows] = [grow(heat), grow(lift), c, r];
    Object.assign(mask, { width: c, height: Math.ceil(vh / CELL) + 2 });
  }
  if (placed) place(height);
  wake();
};

const draw = () => {
  const [vw, vh] = [innerWidth, innerHeight];
  const first = Math.max(0, Math.floor(scrollY / CELL));
  const grid = mctx.createImageData(mask.width, mask.height);
  for (let i = 0, n = first * cols; i < mask.width * mask.height && n < lift.length; i++, n++) grid.data[i * 4 + 3] = (still.matches ? 0.3 : lift[n] * lift[n] * (3 - 2 * lift[n])) * 255;
  mctx.putImageData(grid, 0, 0);
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.globalCompositeOperation = 'source-over';
  ctx.clearRect(0, 0, vw, vh);
  ctx.imageSmoothingQuality = 'high';
  for (const { image, x, y, size } of pieces) {
    if (!image.width) continue; // pas encore chargée
    const tall = (size * image.height) / image.width;
    const top = y - tall / 2 - scrollY;
    if (top < vh && top + tall > 0) ctx.drawImage(image, x * vw - size / 2, top, size, tall);
  }
  ctx.globalCompositeOperation = 'destination-in';
  ctx.drawImage(mask, 0, first * CELL - scrollY, mask.width * CELL, mask.height * CELL);
};

const tick = (now: number) => {
  frame = 0;
  const dt = Math.max(0, Math.min(0.05, (now - before) / 1000));
  before = now;
  const to = pointer && { x: pointer.x + scrollX, y: pointer.y + scrollY };
  const from = last ?? to;
  let alive = false;
  if (to && from && (to.x !== last?.x || to.y !== last.y)) {
    // On chauffe les cases autour du trajet depuis la dernière image. Une souris immobile laisse le relief se refermer.
    const steps = Math.max(1, Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) / 15));
    const far = REACH * 2.4;
    for (let k = 1; k <= steps; k++) {
      const [px, py] = [from.x + ((to.x - from.x) * k) / steps, from.y + ((to.y - from.y) * k) / steps];
      for (let j = Math.max(0, Math.floor((py - far) / CELL)); j <= Math.min(rows - 1, (py + far) / CELL); j++) {
        for (let i = Math.max(0, Math.floor((px - far) / CELL)); i <= Math.min(cols - 1, (px + far) / CELL); i++) {
          const d = Math.hypot((i + 0.5) * CELL - px, (j + 0.5) * CELL - py) / REACH;
          heat[j * cols + i] = Math.max(heat[j * cols + i], 1.35 * Math.exp(-d * d));
        }
      }
    }
    last = to;
  }
  const [cool, rise] = [dt / FADE, 1 - Math.exp(-dt / RISE)];
  for (let n = 0; n < heat.length; n++) {
    if (heat[n] === 0 && lift[n] === 0) continue;
    heat[n] = Math.max(0, heat[n] - cool);
    lift[n] += (Math.min(1, heat[n]) - lift[n]) * rise;
    if (heat[n] === 0 && lift[n] < 0.004) lift[n] = 0; else alive = true;
  }
  draw();
  if (alive && !still.matches) wake();
};
function wake() {
  if (frame || document.hidden || !canvas.isConnected) return;
  if (performance.now() - before > 100) before = performance.now();
  frame = requestAnimationFrame(tick);
}

const follow = (x: number, y: number, fresh = false) => {
  if (!canvas.isConnected) return;
  if (!placed) place(document.body.offsetHeight); // rien n'est chargé avant le premier geste
  if (fresh) last = null;
  pointer = { x, y };
  wake();
};
addEventListener('pointermove', (e) => { if (e.pointerType !== 'touch') follow(e.clientX, e.clientY); }, { passive: true });
addEventListener('touchstart', ({ touches: [t] }) => follow(t.clientX, t.clientY, true), { passive: true });
addEventListener('touchmove', ({ touches: [t] }) => follow(t.clientX, t.clientY), { passive: true });
// À l'image suivante, pour qu'un toucher très bref compte aussi.
for (const type of ['touchend', 'touchcancel']) addEventListener(type, () => requestAnimationFrame(() => (pointer = last = null)), { passive: true });
document.documentElement.addEventListener('pointerleave', (e) => { if (e.pointerType !== 'touch') pointer = last = null; });
addEventListener('scroll', wake, { passive: true });
document.addEventListener('visibilitychange', wake);
still.addEventListener('change', wake);
new ResizeObserver(measure).observe(document.body);
addEventListener('resize', measure);

document.addEventListener('astro:page-load', () => {
  // Nouvelle page, nouveau tirage. Pas sur la page cachée, qui a sa propre mousse.
  [pieces, placed, last] = [[], 0, null];
  shelf = [...files].sort(() => Math.random() - 0.5);
  heat.fill(0);
  lift.fill(0);
  if (document.querySelector('[data-rest]')) canvas.remove(); else document.body.append(canvas);
  measure();
  if (still.matches && canvas.isConnected) place(document.body.offsetHeight);
});
