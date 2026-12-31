// Le téléphone qu'on ramasse une fois la ligne prise : écran verrouillé, code, puis une courte vidéo. Tout est dessiné sur son écran, en gros pixels, avec les couleurs du jeu.
// Les boutons de la page, transparents, sont posés sur les touches dessinées : doigt, souris, clavier et lecteur d'écran.
import { CanvasTexture, Mesh, MeshBasicMaterial, NearestFilter, OrthographicCamera, PlaneGeometry, SRGBColorSpace, Scene, type WebGLRenderer } from 'three';

export interface PhoneWords { code: string; hint: string; unlock: string; play: string; down: string; erase: string; by: string; next?: string; title?: string; last?: string }
type State = 'lock' | 'code' | 'ready' | 'play';
type Rect = [number, number, number, number];
interface Key { label: string; name: string; at: Rect; act: () => void }
interface Kit { words: PhoneWords; video: string; next?: string; last?: string; keys: HTMLElement; calm: boolean; sound: () => AudioContext | undefined; out: () => AudioNode | undefined; done: () => void; /** Il échappe des mains : on a voulu faire défiler après la dernière vidéo. */ slipped: () => void }

const INK = '#e8f2ea', DIM = '#7f9a8c', GLASS = '#0a100e';

// La vidéo, comme sur une vieille console : seize couleurs (bougies, rouges, peau, bleu du projecteur), une trame de points, douze images par seconde.
const COLORS = ['050203', '1c0504', '340803', '4a1004', '701a08', '9c2a0a', 'cc4420', '5a2c0c', '8a4f20', 'b87436', 'e0a05a', 'ffdf8e', 'fff6d0', '1a2236', '4a6488', 'a8bcd0'].map((c) => [0, 2, 4].map((i) => parseInt(c.slice(i, i + 2), 16)));
/** Ses couleurs à elle, pour la deuxième vidéo : sable, mer, peau. */
const BEACH = ['171317', '2f2f38', '4f2b23', '182565', '424a5e', '69504c', '8e625c', '7b7679', 'b37f7b', '989192', 'b5a8a5', 'a0adbf', 'dfa19e', 'c2c1c7', 'f0c4bf', 'e4e6ed'].map((c) => [0, 2, 4].map((i) => parseInt(c.slice(i, i + 2), 16)));
/** Et pour la troisième : noir, jaune acide, rouge, cheveux blonds. */
const ACID = ['070205', '1a1114', '34150d', '2e2a26', '4a2410', '642314', '5a5a34', '8d531f', 'd8301a', 'e87a1c', '79785d', '9a9c2c', 'e6ea22', 'b2b38b', 'd9d49a', 'f2f3e6'].map((c) => [0, 2, 4].map((i) => parseInt(c.slice(i, i + 2), 16)));
/** Combien de temps le titre de la deuxième vidéo reste affiché, en secondes. */
const TITLE = 4.5;
/** Le geste de trop, en secondes ; combien de temps l'écran reste mouillé ; ses gouttes : où, de quelle taille, et quand elles glissent. */
const NUDGE = 0.2, WET = 7, DROPS = [[0.12, 0.1, 3, 2.2], [0.3, 0.32, 2, 3.4], [0.52, 0.07, 4, 1.2], [0.7, 0.24, 2, 2.9], [0.84, 0.13, 3, 1.8], [0.2, 0.56, 4, 3.1], [0.45, 0.45, 3, 2.4], [0.64, 0.62, 2, 4], [0.36, 0.78, 3, 3.7]];
const DOTS = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v / 15 - 0.5) * 34), RATE = 12;
// L'habillage d'un reel : cœur déjà aimé, commentaire, partage, signet.
const ICONS: [string, string][] = [
  ['#ff3040', '.##...##.|####.####|#########|#########|.#######.|..#####..|...###...|....#....'],
  ['#ffffff', '..#####..|.#.....#.|#.......#|#.......#|#.......#|.#.....#.|..#####..|......##.'],
  ['#ffffff', '#########|#.....##.|.#...#.#.|..###..#.|...#..#..|...#..#..|....##...|....#....'],
  ['#ffffff', '.#######.|.#.....#.|.#.....#.|.#.....#.|.#.....#.|.#..#..#.|.#.#.#.#.|.##...##.']
];
/** La couleur la plus proche, calculée une fois pour toutes. */
const nearest = (colors: number[][]) => {
  const table = new Uint8Array(32768);
  for (let n = 0; n < 32768; n++) {
    const [r, g, b] = [n >> 10, (n >> 5) & 31, n & 31].map((v) => v * 8 + 4);
    let best = Infinity;
    colors.forEach((c, i) => { const far = 3 * (r - c[0]) ** 2 + 5 * (g - c[1]) ** 2 + 2 * (b - c[2]) ** 2; if (far < best) { best = far; table[n] = i; } });
  }
  return table;
};

export const buildPhone = ({ words, video: first, next: second, last: third, keys: board, calm, sound, out, done, slipped }: Kit) => {
  const scene = new Scene(), camera = new OrthographicCamera(0, 1, 1, 0, -1, 1), canvas = document.createElement('canvas'), pen = canvas.getContext('2d')!;
  const face = new Mesh(new PlaneGeometry(1, 1), new MeshBasicMaterial({ transparent: true, depthTest: false })), veil = new Mesh(new PlaneGeometry(1, 1), new MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0, depthTest: false }));
  veil.renderOrder = 0; face.renderOrder = 1; scene.add(veil, face);
  let [W, H, bw, bh] = [0, 0, 0, 0], state: State = 'lock', held = false, near = false, rise = 0, dusk = 0, typed = '', shake = 0, open = false, stale = true, clock = '';
  let gone = false;
  /** Les vidéos du fil : on passe à la suivante en faisant glisser vers le haut. */
  interface Clip { src: string; by: string; title?: string; colors: number[][]; film?: HTMLVideoElement; speaker?: GainNode; muffle?: BiquadFilterNode; coming?: Promise<void>; local: string; table?: Uint8Array; sprite: HTMLCanvasElement; beat: number }
  const clip = (src: string, by: string, colors: number[][]): Clip => ({ src, by, colors, local: '', sprite: document.createElement('canvas'), beat: -1 });
  const feed = [clip(first, words.by, COLORS), ...(second ? [{ ...clip(second, words.next ?? words.by, BEACH), title: words.title }] : []), ...(second && third ? [clip(third, words.last ?? words.by, ACID)] : [])];
  /** Celle qu'on regarde, celle d'où l'on vient, et ce qu'il reste à glisser, de 1 ou -1 à 0. */
  let now = 0, past = 0, slide = 0;
  /** Le défilement de trop : depuis combien de temps l'image se soulève, sinon -1 ; et combien de secondes l'écran est encore mouillé. */
  let nudge = -1, wet = 0, sink = 0;

  /** L'intérieur de l'écran, dans le téléphone. */
  const pane = (): Rect => wide() ? [9, 4, bw - 18, bh - 8] : [4, 9, bw - 8, bh - 18];
  /** Une vidéo plus large que haute se regarde le téléphone couché. */
  const wide = () => state !== 'lock' && state !== 'code' && !!feed[now].film && feed[now].film!.videoWidth > feed[now].film!.videoHeight;
  const measure = () => {
    const long = wide() ? Math.min(W * 0.95, H * 0.72 * 1.86) : Math.min(H * (W > H ? 0.8 : 0.84), W * 0.74 * 1.86);
    [bw, bh] = wide() ? [Math.round(long), Math.round(long / 1.86)] : [Math.round(long / 1.86), Math.round(long)];
    if (canvas.width === bw && canvas.height === bh) return;
    canvas.width = bw; canvas.height = bh;
    face.material.map?.dispose();
    face.material.map = Object.assign(new CanvasTexture(canvas), { magFilter: NearestFilter, minFilter: NearestFilter, generateMipmaps: false, colorSpace: SRGBColorSpace }); face.material.needsUpdate = true;
    face.scale.set(bw, bh, 1);
  };
  const corner = () => [Math.round((W - bw) / 2), Math.round((H - bh) / 2 + (wide() ? 0 : H * (W > H ? 0.05 : 0.015)))];

  // --- Les touches ---
  const layout = (): Key[] => {
    const [x, y, w, h] = pane();
    if (state === 'lock') return [{ label: words.unlock, name: words.unlock, at: [x + w * 0.14, y + h * 0.74, w * 0.72, h * 0.15], act: () => go('code') }];
    if (state === 'code') {
      const top = y + h * 0.32, [cw, ch] = [w / 3, (h * 0.66) / 4];
      return ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', '<'].flatMap((k, i) => k ? [{ label: k, name: k === '<' ? words.erase : k, at: [x + (i % 3) * cw, top + Math.floor(i / 3) * ch, cw, ch] as Rect, act: () => press(k) }] : []);
    }
    if (state === 'ready') { return [{ label: words.play, name: words.play, at: [x + w * 0.25, y + h * 0.38, w * 0.5, h * 0.24], act: play }]; }
    return [];
  };
  let shown: Key[] = [];
  const place = () => {
    const [ox, oy] = corner(), k = innerWidth / W;
    [...board.children].forEach((b, i) => { const [x, y, w, h] = shown[i].at; Object.assign((b as HTMLElement).style, { left: `${(ox + x) * k}px`, top: `${(oy + y) * k}px`, width: `${w * k}px`, height: `${h * k}px` }); });
  };
  const refresh = () => {
    measure(); shown = layout(); stale = true;
    board.replaceChildren(...shown.map((key) => { const b = Object.assign(document.createElement('button'), { type: 'button', textContent: key.name }); b.addEventListener('click', key.act); return b; }));
    place();
    if (held) ((state !== 'code' && board.firstElementChild as HTMLElement | null) || board).focus({ preventScroll: true });
  };
  const go = (next: State) => { state = next; typed = ''; refresh(); };
  const press = (k: string) => {
    if (shake > 0) return;
    typed = k === '<' ? typed.slice(0, -1) : typed + k; stale = true;
    if (typed.length < words.code.length) return;
    if (typed !== words.code) { shake = 0.5; return; }
    open = true;
    if (calm) go('ready'); else play();
  };

  // --- La vidéo : son étroit et lointain, comme d'un petit haut-parleur ---
  // Prise en entier puis lue depuis la mémoire : l'hébergeur ne sert pas les vidéos par morceaux, et Safari l'exige.
  const fetchFilm = (c: Clip) => (c.coming ??= fetch(c.src).then(async (r) => { if (!r.ok) throw new Error(String(r.status)); const blob = await r.blob(); if (gone) return; c.local = URL.createObjectURL(blob); c.film!.src = c.local; }).catch(() => { c.coming = undefined; }));
  const load = (c: Clip) => {
    c.table ??= nearest(c.colors);
    if (c.film) return void fetchFilm(c);
    const film = c.film = Object.assign(document.createElement('video'), { playsInline: true, preload: 'auto' }), here = () => held && state === 'play' && feed[now] === c;
    film.addEventListener('ended', () => { if (here()) done(); }); // finie, le téléphone se repose tout seul
    film.addEventListener('error', () => { if (!here()) return; if (now) { slide = 0; turn(-1); } else go('ready'); }); film.addEventListener('loadedmetadata', () => { if (held && feed[now] === c) refresh(); });
    film.addEventListener('playing', () => { const after = feed[feed.indexOf(c) + 1]; if (after) load(after); }); // la suivante se prépare pendant celle-ci
    const ctx = sound(), to = out();
    if (ctx && to) ctx.createMediaElementSource(film).connect(new BiquadFilterNode(ctx, { type: 'highpass', frequency: 420 })).connect(c.muffle = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: CLEAR })).connect(c.speaker = new GainNode(ctx, { gain: near && feed[now] === c ? LOUD : 0 })).connect(to);
    void fetchFilm(c);
  };
  const LOUD = 0.3, CLEAR = 4200, hush = () => { for (const c of feed) if (c.speaker) { c.speaker.gain.cancelScheduledValues(0); c.muffle!.frequency.cancelScheduledValues(0); c.muffle!.frequency.value = CLEAR; c.speaker.gain.value = c === feed[now] && near ? LOUD : 0; } };
  /** Il tombe : le son s'éloigne, puis l'eau l'étouffe. */
  const drown = (c: Clip) => {
    const t = sound()?.currentTime; if (!c.speaker || t === undefined) return;
    c.speaker.gain.setValueAtTime(LOUD, t); c.speaker.gain.linearRampToValueAtTime(LOUD * 0.6, t + 0.8); c.muffle!.frequency.setValueAtTime(CLEAR, t + 0.75); c.muffle!.frequency.exponentialRampToValueAtTime(260, t + 0.9); c.speaker.gain.linearRampToValueAtTime(0, t + 1.7);
  };
  const play = () => {
    const c = feed[now = past = 0]; slide = 0; load(c); hush(); go('play');
    const start = () => { if (!held || state !== 'play' || now) return; if (!c.local) { go('ready'); return; } c.film!.currentTime = 0; c.film!.play().catch(() => { if (held && state === 'play' && !now) go('ready'); }); };
    if (c.local) start(); else void c.coming!.then(start); // déjà là : on lance dans le geste même, comme l'exige iOS
  };
  /** Glisser vers la suivante (1) ou la précédente (-1). Rien ne l'annonce ; tant qu'elle n'est pas arrivée, il ne se passe rien. */
  const turn = (by: number) => {
    const to = now + by; if (state !== 'play' || !held || !near || slide || nudge >= 0) return;
    if (to === feed.length) { nudge = 0; return; } // il n'y a plus rien après : il glisse des mains
    if (!feed[to]?.local) return;
    feed[now].film!.pause(); past = now; now = to; slide = calm ? 0 : by; hush(); stale = true;
    const { film } = feed[now]; if (by > 0) film!.currentTime = 0; // la première reprend où elle en était
    film!.play().catch(() => {});
  };
  let touch = { id: -1, x: 0, y: 0 }, rolled = 0;
  board.addEventListener('pointerdown', (e) => { if (touch.id < 0 || e.isPrimary) touch = { id: e.pointerId, x: e.clientX, y: e.clientY }; });
  board.addEventListener('pointerup', (e) => { if (e.pointerId !== touch.id) return; touch.id = -1; const [dx, dy] = [e.clientX - touch.x, e.clientY - touch.y]; if (Math.abs(dy) > 36 && Math.abs(dy) > Math.abs(dx) * 1.2) turn(dy < 0 ? 1 : -1); });
  board.addEventListener('wheel', (e) => { e.preventDefault(); const t = performance.now(); if (Math.abs(e.deltaY) > 12 && t - rolled > 600) { rolled = t; turn(e.deltaY > 0 ? 1 : -1); } }, { passive: false });

  // --- Le dessin ---
  /** Par-dessus la vidéo : les icônes à droite, le nom et l'avancement en bas. */
  const reel = ({ film: shown, by: name, title }: Clip, x: number, y: number, w: number, h: number) => {
    const film = shown!, step = Math.round(h * 0.085), right = x + w - 9 - Math.round(w * 0.05), top = Math.round(y + h * 0.5);
    const icon = (rows: string, ox: number, oy: number, color: string) => { pen.fillStyle = color; rows.split('|').forEach((row, j) => [...row].forEach((c, i) => { if (c === '#') pen.fillRect(ox + i, oy + j, 1, 1); })); };
    ICONS.forEach(([color, rows], i) => { icon(rows, right + 1, top + i * step + 1, 'rgba(0,0,0,.6)'); icon(rows, right, top + i * step, color); });
    const size = Math.max(12, Math.round(w * 0.105)), left = x + Math.round(w * 0.05), low = Math.round(y + h - 7 - size / 2);
    block(left, low - 4, 9, 9, '#e0a05a'); block(left + 3, low - 2, 3, 3, '#4a1004', 0); block(left + 2, low + 2, 5, 3, '#4a1004', 0);
    pen.font = `${size}px "Jersey 10", monospace`; pen.textAlign = 'left'; pen.textBaseline = 'middle';
    for (const [color, by] of [['rgba(0,0,0,.7)', 1], ['#ffffff', 0]] as const) { pen.fillStyle = color; pen.fillText(name, left + 13 + by, low + 1 + by); }
    if (title && film.currentTime < TITLE) { // son titre, illisible en gros pixels : redessiné net, par-dessus celui de l'image, sur deux lignes
      const words = title.split(' '), cut = words.reduce((best, _, i) => { const off = Math.abs(words.slice(0, i).join(' ').length * 2 - title.length); return i && off < best[1] ? [i, off] : best; }, [1, 99])[0], lines = [words.slice(0, cut).join(' '), words.slice(cut).join(' ')];
      pen.font = '20px "Jersey 10", monospace'; const big = Math.floor((20 * w * 0.8) / Math.max(...lines.map((l) => pen.measureText(l).width))), row = Math.round(big * 0.86), high = Math.max(Math.ceil(h * 0.1) + 2, row * 2 + 6), from = Math.round(y + h * 0.239 - high / 2);
      block(x + Math.floor(w * 0.03), from, Math.ceil(w * 0.94), high, '#f4f4f0', 2);
      pen.font = `${big}px "Jersey 10", monospace`; pen.textAlign = 'center'; pen.fillStyle = '#141414'; lines.forEach((l, i) => pen.fillText(l, Math.round(x + w / 2), Math.round(from + high / 2 + (i - 0.5) * row) + 1));
    }
    pen.fillStyle = 'rgba(255,255,255,.3)'; pen.fillRect(x + 2, y + h - 2, w - 4, 1); pen.fillStyle = '#ffffff'; pen.fillRect(x + 2, y + h - 2, Math.round((w - 4) * Math.min(1, film.currentTime / (film.duration || 1))), 1);
  };
  /** Repêché : des gouttes restent sur l'écran, puis glissent et s'en vont. */
  const drops = (x: number, y: number, w: number, h: number) => DROPS.forEach(([a, b, big, late], i) => {
    const run = Math.max(0, WET - wet - late), ox = Math.round(x + a * w + Math.sin(run * 5 + i) * Math.min(1, run)), oy = Math.round(y + b * h + run * run * h * 0.16); if (oy > y + h) return;
    pen.fillStyle = 'rgba(200,235,240,.38)'; pen.fillRect(ox + 1, oy, big, big + 2); pen.fillRect(ox, oy + 1, big + 2, big); if (run) pen.fillRect(ox + 1, oy - Math.min(16, Math.round(run * 14)), Math.max(1, big - 1), Math.min(16, Math.round(run * 14)));
    pen.fillStyle = 'rgba(5,14,16,.45)'; pen.fillRect(ox + 1, oy + big + 1, big, 1); pen.fillStyle = '#ffffff'; pen.fillRect(ox + 1, oy + 1, 1, 1);
  });
  /** L'image de la vidéo en pixels deux fois plus gros que ceux du jeu. */
  const pixels = (c: Clip, w: number, h: number) => {
    const film = c.film!, { sprite } = c, brush = sprite.getContext('2d', { willReadFrequently: true })!;
    const [a, b] = [Math.round(w / 2), Math.round(h / 2)], frame = Math.floor(film.currentTime * RATE);
    if (sprite.width === a && sprite.height === b && frame === c.beat) return sprite;
    if (sprite.width !== a || sprite.height !== b) { sprite.width = a; sprite.height = b; }
    c.beat = frame; const table = c.table ??= nearest(c.colors);
    const k = Math.max(a / film.videoWidth, b / film.videoHeight), [vw, vh] = [a / k, b / k];
    brush.drawImage(film, (film.videoWidth - vw) / 2, (film.videoHeight - vh) / 2, vw, vh, 0, 0, a, b);
    const image = brush.getImageData(0, 0, a, b), d = image.data, level = (v: number) => (v < 0 ? 0 : v > 255 ? 31 : v >> 3);
    for (let i = 0, y = 0; y < b; y++) for (let x = 0; x < a; x++, i += 4) {
      const dot = DOTS[(y & 3) * 4 + (x & 3)], ink = c.colors[table[(level(d[i] * 1.12 + dot) << 10) | (level(d[i + 1] * 1.08 + dot) << 5) | level(d[i + 2] * 1.08 + dot)]];
      d[i] = ink[0]; d[i + 1] = ink[1]; d[i + 2] = ink[2];
    }
    brush.putImageData(image, 0, 0);
    return sprite;
  };
  const type = (text: string, x: number, y: number, size: number, color: string) => { pen.font = `${size}px "Jersey 10", monospace`; pen.textAlign = 'center'; pen.textBaseline = 'middle'; pen.fillStyle = color; pen.fillText(text, Math.round(x), Math.round(y)); };
  const block = (x: number, y: number, w: number, h: number, color: string, cut = 2) => { [x, y, w, h] = [x, y, w, h].map(Math.round); pen.fillStyle = color; pen.fillRect(x + cut, y, w - cut * 2, h); pen.fillRect(x, y + cut, w, h - cut * 2); if (cut > 2) pen.fillRect(x + 1, y + 1, w - 2, h - 2); };
  const paint = () => {
    const [x, y, w, h] = pane(), mid = x + w / 2, small = Math.max(13, Math.round(w * 0.135)), jolt = shake > 0 ? Math.round(Math.sin(shake * 45) * 3) : 0;
    pen.clearRect(0, 0, bw, bh);
    block(0, 0, bw, bh, '#1f93ab', 4); block(1, 1, bw - 2, bh - 2, '#4fc6dc', 4); block(3, 3, bw - 6, bh - 6, '#0b1012', 3); block(x, y, w, h, GLASS);
    if (state === 'lock') {
      type(clock, mid, y + h * 0.24, Math.round(w * 0.42), INK);
      const [kx, ky, kw, kh] = shown[0].at; block(kx, ky, kw, kh, '#1d3a2c'); type(words.unlock, kx + kw / 2, ky + kh / 2, Math.round(small * 1.2), INK);
    } else if (state === 'code') {
      type(words.hint, mid, y + h * 0.085, small, DIM);
      const n = words.code.length, gap = Math.round(w * 0.13);
      for (let i = 0; i < n; i++) { const dx = Math.round(mid + (i - (n - 1) / 2) * gap) + jolt, dy = Math.round(y + h * 0.215); block(dx - 4, dy - 4, 8, 8, shake > 0 ? '#c4312a' : i < typed.length ? INK : '#33483d'); if (i >= typed.length) block(dx - 2, dy - 2, 4, 4, GLASS, 0); }
      for (const { label, at: [kx, ky, kw, kh] } of shown) { block(kx + 2, ky + 2, kw - 4, kh - 4, '#15241c'); type(label, kx + kw / 2, ky + kh / 2, Math.round(Math.min(kh * 0.8, w * 0.2)), INK); }
    } else if (state === 'play' && (feed[now].film?.readyState ?? 0) > 1) {
      pen.imageSmoothingEnabled = false; pen.save(); pen.beginPath(); pen.rect(x, y, w, h); pen.clip();
      const one = (c: Clip, top: number) => { if ((c.film?.readyState ?? 0) < 2) return; pen.drawImage(pixels(c, w, h), x, top, w, h); if (!wide()) reel(c, x, top, w, h); };
      const off = Math.round(h * Math.sign(slide) * Math.abs(slide) ** 2.2); if (slide) one(feed[past], y + off - Math.round(h * Math.sign(slide))); one(feed[now], y + off - (nudge > 0 ? Math.round(h * 0.16 * Math.sin((Math.min(1, nudge / NUDGE) * Math.PI) / 2)) : 0)); if (wet > 0) drops(x, y, w, h);
      pen.restore();
    } else if (shown[0]) { const [kx, ky, kw, kh] = shown[0].at; type(shown[0].label, kx + kw / 2, ky + kh / 2, Math.round(Math.min(w, h) * 0.24), INK); }
    if (face.material.map) face.material.map.needsUpdate = true;
  };

  return {
    get held() { return held; },
    get state() { return state; },
    /** Le bon code a été tapé. */
    get open() { return open; },
    /** La vidéo joue : l'installation baisse un peu. */
    get loud() { return held && state === 'play'; },
    get film() { return feed[now].film; },
    /** Laquelle joue : 0, la première. */
    get clip() { return now; },
    feed,
    /** `soaked` : on le sort de l'eau. */
    lift: (soaked = false) => { held = true; clearTimeout(sink); nudge = -1; wet = soaked ? WET : 0; for (const c of feed) c.film?.pause(); void document.fonts.load('20px "Jersey 10"').then(() => { stale = true; }); now = past = slide = 0; load(feed[0]); near = calm; rise = dusk = calm ? 1 : 0; if (!open) go('lock'); else if (calm) go('ready'); else play(); },
    /** `slip` : il tombe, la vidéo se noie avec lui. */
    drop: (slip = false) => {
      held = near = false; nudge = -1; hush(); board.replaceChildren(); clearTimeout(sink); const stop = () => { for (const c of feed) c.film?.pause(); };
      if (slip) { drown(feed[now]); sink = window.setTimeout(stop, 1750); } else stop();
    },
    /** Les chiffres du clavier. */
    key: (e: KeyboardEvent) => { if (state === 'code' && /^\d$/.test(e.key)) press(e.key); else if (state === 'code' && e.key === 'Backspace') press('<'); else if (state === 'play' && ['ArrowDown', 'ArrowUp'].includes(e.key)) turn(e.key === 'ArrowDown' ? 1 : -1); else return false; return true; },
    /** Taille et décalage du téléphone dessiné, en parts de la hauteur de l'image : celui de la pièce vient s'y placer. */
    frame: (w: number, h: number) => ({ tall: Math.min(h * (w > h ? 0.8 : 0.84), w * 0.74 * 1.86) / h, low: w > h ? 0.05 : 0.015 }),
    get cover() { return rise; },
    /** `here` : le téléphone de la pièce est arrivé devant les yeux ; l'écran dessiné prend sa place. */
    live: (dt: number, here: boolean) => {
      if (held && here && !near) { near = true; hush(); if (state === 'play' && feed[0].film && feed[0].local) feed[0].film.currentTime = 0; } // elle attendait en silence
      rise = Math.max(0, Math.min(1, rise + (held ? (near ? dt / 0.16 : 0) : -dt / 0.12)));
      dusk = Math.max(0, Math.min(1, dusk + (held ? (near ? dt / 0.45 : 0) : -dt / 0.35)));
      if (slide) { slide = Math.sign(slide) * Math.max(0, Math.abs(slide) - dt / 0.32); stale = true; }
      if (nudge >= 0 && held) { nudge += dt; if (nudge > (calm ? 0 : NUDGE)) { nudge = -1; slipped(); } }
      if (wet > 0 && held) wet -= dt;
      if (shake > 0) { shake -= dt; stale = true; if (shake <= 0) typed = ''; }
    },
    render: (renderer: WebGLRenderer, w: number, h: number) => {
      if (!rise && !dusk) return;
      if (w !== W || h !== H) { [W, H] = [w, h]; Object.assign(camera, { right: W, top: H }); camera.updateProjectionMatrix(); veil.scale.set(W, H, 1); veil.position.set(W / 2, H / 2, 0); refresh(); }
      const hour = new Date().toTimeString().slice(0, 5);
      if (hour !== clock) { clock = hour; stale = true; }
      if (stale || state === 'play') { stale = false; paint(); }
      const [x, y] = corner();
      veil.material.opacity = 0.62 * dusk; face.material.opacity = rise;
      face.position.set(x + bw / 2, H - y - bh / 2, 0);
      renderer.autoClear = false; renderer.render(scene, camera); renderer.autoClear = true;
    },
    close: () => { gone = true; clearTimeout(sink); for (const { film, local } of feed) { if (film) { film.pause(); film.removeAttribute('src'); film.load(); } if (local) URL.revokeObjectURL(local); } }
  };
};
export type HeldPhone = ReturnType<typeof buildPhone>;
