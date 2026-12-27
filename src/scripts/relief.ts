// Mousse en relief dans le fond : de petites pousses, placées au hasard à chaque page. Chaque passage de la souris ou du doigt
// les étend un peu ; laissées tranquilles, elles attendent, puis rétrécissent jusqu'à leur début.
// Images en gris (src/assets/relief) : STEPS étapes de la pousse côte à côte. Le gris moyen ne change rien, plus sombre = ombre, plus clair = lumière.
import type { ImageMetadata } from 'astro';

const files = Object.values(import.meta.glob<ImageMetadata>('../assets/relief/*.webp', { eager: true, import: 'default' }));

const STEPS = 10;
const ZOOM = 0.66; // taille d'affichage des images
const COUNT = 5; // pousses par hauteur d'écran
const TRAVEL = 1500; // chemin à parcourir sur une pousse pour qu'elle soit entière, en px
const TOUCH = 0.12; // ce qu'ajoute un simple toucher du doigt
const EASE = 0.9; // elle rattrape doucement ce qui lui est donné, en secondes
const WAIT = 5; // sans passage, elle ne bouge pas pendant ce temps
const SHRINK = 45; // puis il faut ce temps à une pousse entière pour rétrécir

type Tuft = { canvas: HTMLCanvasElement; src: string; x: number; y: number; size: number; seed: number; food: number; grown: number; fed: number };

const still = matchMedia('(prefers-reduced-motion: reduce)');
const layer = Object.assign(document.createElement('div'), { className: 'relief', ariaHidden: 'true' });
const images = new Map<string, HTMLCanvasElement>();
let tufts: Tuft[] = [];
let shelf: ImageMetadata[] = [];
let placed = 0, frame = 0, timer = 0, before = 0;
let last: { x: number; y: number } | null = null;

const between = (a: number, b: number) => a + Math.random() * (b - a);

const paint = ({ canvas, src, grown }: Tuft) => {
  const image = images.get(src);
  if (!image?.width) return; // pas encore chargée
  const side = image.height;
  if (canvas.width !== side) Object.assign(canvas, { width: side, height: side });
  const c = canvas.getContext('2d')!;
  // Fondu entre les deux étapes les plus proches.
  const at = grown * (STEPS - 1), step = Math.min(STEPS - 2, Math.floor(at));
  c.globalCompositeOperation = 'copy';
  c.globalAlpha = 1 - (at - step);
  c.drawImage(image, step * side, 0, side, side, 0, 0, side, side);
  c.globalCompositeOperation = 'lighter';
  c.globalAlpha = at - step;
  c.drawImage(image, (step + 1) * side, 0, side, side, 0, 0, side, side);
};

/** Le gris devient du noir ou du blanc plus ou moins transparent : là où il n'y a rien, le fond reste intact. */
const load = (src: string) => {
  if (images.has(src)) return;
  const sheet = Object.assign(document.createElement('canvas'), { width: 0 });
  images.set(src, sheet);
  const image = Object.assign(new Image(), { src });
  image.decode().then(() => {
    Object.assign(sheet, { width: image.naturalWidth, height: image.naturalHeight });
    const c = sheet.getContext('2d', { willReadFrequently: true })!;
    c.drawImage(image, 0, 0);
    const pixels = c.getImageData(0, 0, sheet.width, sheet.height), d = pixels.data;
    for (let i = 0; i < d.length; i += 4) {
      const light = d[i] - 128;
      d[i + 3] = Math.max(0, Math.abs(light) - 2) * 2;
      d[i] = d[i + 1] = d[i + 2] = light > 0 ? 255 : 0;
    }
    c.putImageData(pixels, 0, 0);
    for (const tuft of tufts) if (tuft.src === src) paint(tuft);
  }).catch(() => images.delete(src));
};

/** Des pousses éparpillées sur chaque hauteur d'écran, jusqu'en bas de la page, sans se chevaucher. */
const place = () => {
  if (!layer.isConnected) return;
  const [vw, vh] = [innerWidth, innerHeight];
  const small = Math.min(1, vw / 550);
  for (; placed * vh < document.body.offsetHeight; placed++) {
    for (let n = 0; n < COUNT; n++) {
      const file = shelf.shift()!;
      shelf.push(file);
      const size = file.height * ZOOM * small * between(0.85, 1.15);
      for (let tries = 0; tries < 12; tries++) {
        const [x, y] = [between(0.05, 0.95), (placed + Math.random()) * vh];
        if (tufts.some((t) => Math.hypot((t.x - x) * vw, t.y - y) < (t.size + size) * 0.5)) continue;
        const canvas = Object.assign(document.createElement('canvas'), { width: 0 });
        Object.assign(canvas.style, { left: `${x * 100}%`, top: `${y}px`, width: `${size}px` });
        layer.append(canvas);
        const seed = still.matches ? 0.4 : between(0, 0.12);
        const tuft = { canvas, src: file.src, x, y, size, seed, food: seed, grown: seed, fed: 0 };
        tufts.push(tuft);
        load(file.src);
        paint(tuft);
        break;
      }
    }
  }
};

const tick = (now: number) => {
  frame = 0;
  const dt = Math.max(0, Math.min(0.05, (now - before) / 1000));
  before = now;
  let next = Infinity; // dans combien de temps quelque chose bougera
  for (const tuft of tufts) {
    const rest = tuft.fed + WAIT * 1000 - now;
    if (rest <= 0) tuft.food = Math.max(tuft.seed, tuft.food - dt / SHRINK);
    else if (tuft.food > tuft.seed) next = Math.min(next, rest);
    const gap = tuft.food - tuft.grown;
    if (Math.abs(gap) < 0.0005 && (tuft.food === tuft.seed || rest > 0)) { tuft.grown = tuft.food; continue; }
    tuft.grown += gap * (1 - Math.exp(-dt / EASE));
    paint(tuft);
    next = 0;
  }
  clearTimeout(timer);
  if (next === 0) wake(); else if (next < Infinity) timer = window.setTimeout(wake, next + 20);
};
function wake() {
  if (frame || document.hidden || still.matches) return;
  if (performance.now() - before > 100) before = performance.now();
  frame = requestAnimationFrame(tick);
}

/** Nourrit la pousse sous (x, y), dans l'écran. */
const feed = (x: number, y: number, amount: number) => {
  let hit = false;
  for (const tuft of tufts) {
    const reach = 26 + tuft.size * (0.12 + 0.33 * tuft.grown);
    if (Math.hypot(tuft.x * innerWidth - x - scrollX, tuft.y - y - scrollY) > reach) continue;
    tuft.food = Math.min(1, tuft.food + amount);
    tuft.fed = performance.now();
    hit = true;
  }
  if (hit) wake();
};
const move = (x: number, y: number) => {
  if (last) {
    const length = Math.hypot(x - last.x, y - last.y);
    const parts = Math.max(1, Math.ceil(length / 12)); // un geste rapide compte aussi
    for (let k = 1; k <= parts; k++) feed(last.x + ((x - last.x) * k) / parts, last.y + ((y - last.y) * k) / parts, length / parts / TRAVEL);
  }
  last = { x, y };
};
addEventListener('pointermove', (e) => { if (e.pointerType !== 'touch') move(e.clientX, e.clientY); }, { passive: true });
addEventListener('touchstart', ({ touches: [t] }) => { last = { x: t.clientX, y: t.clientY }; feed(t.clientX, t.clientY, TOUCH); }, { passive: true });
addEventListener('touchmove', ({ touches: [t] }) => move(t.clientX, t.clientY), { passive: true });
for (const type of ['touchend', 'touchcancel']) addEventListener(type, () => (last = null), { passive: true });
document.documentElement.addEventListener('pointerleave', (e) => { if (e.pointerType !== 'touch') last = null; });
document.addEventListener('visibilitychange', wake);
new ResizeObserver(place).observe(document.body); // un onglet ouvert allonge la page

document.addEventListener('astro:page-load', () => {
  // Nouvelle page, nouveau tirage. Pas sur la page cachée, qui a sa propre mousse.
  [tufts, placed, last] = [[], 0, null];
  layer.replaceChildren();
  shelf = [...files].sort(() => Math.random() - 0.5);
  if (document.querySelector('[data-rest]')) layer.remove(); else document.body.append(layer);
  place();
  wake();
});
