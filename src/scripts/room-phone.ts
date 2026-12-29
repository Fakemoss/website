// Le téléphone qu'on ramasse une fois la ligne prise : écran verrouillé, code, puis une courte vidéo. Tout est dessiné sur son écran, en gros pixels, avec les couleurs du jeu.
// Les boutons de la page, transparents, sont posés sur les touches dessinées : doigt, souris, clavier et lecteur d'écran.
import { CanvasTexture, Mesh, MeshBasicMaterial, NearestFilter, OrthographicCamera, PlaneGeometry, SRGBColorSpace, Scene, type WebGLRenderer } from 'three';

export interface PhoneWords { code: string; hint: string; unlock: string; play: string; down: string; erase: string; by: string }
type State = 'lock' | 'code' | 'ready' | 'play';
type Rect = [number, number, number, number];
interface Key { label: string; name: string; at: Rect; act: () => void }
interface Kit { words: PhoneWords; video: string; keys: HTMLElement; calm: boolean; sound: () => AudioContext | undefined; out: () => AudioNode | undefined; done: () => void }

const INK = '#e8f2ea', DIM = '#7f9a8c', GLASS = '#0a100e';

// La vidéo, comme sur une vieille console : seize couleurs (bougies, rouges, peau, bleu du projecteur), une trame de points, douze images par seconde.
const COLORS = ['050203', '1c0504', '340803', '4a1004', '701a08', '9c2a0a', 'cc4420', '5a2c0c', '8a4f20', 'b87436', 'e0a05a', 'ffdf8e', 'fff6d0', '1a2236', '4a6488', 'a8bcd0'].map((c) => [0, 2, 4].map((i) => parseInt(c.slice(i, i + 2), 16)));
const DOTS = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v / 15 - 0.5) * 34), RATE = 12;
// L'habillage d'un reel : cœur déjà aimé, commentaire, partage, signet.
const ICONS: [string, string][] = [
  ['#ff3040', '.##...##.|####.####|#########|#########|.#######.|..#####..|...###...|....#....'],
  ['#ffffff', '..#####..|.#.....#.|#.......#|#.......#|#.......#|.#.....#.|..#####..|......##.'],
  ['#ffffff', '#########|#.....##.|.#...#.#.|..###..#.|...#..#..|...#..#..|....##...|....#....'],
  ['#ffffff', '.#######.|.#.....#.|.#.....#.|.#.....#.|.#.....#.|.#..#..#.|.#.#.#.#.|.##...##.']
];
/** La couleur la plus proche, calculée une fois pour toutes. */
const nearest = () => {
  const table = new Uint8Array(32768);
  for (let n = 0; n < 32768; n++) {
    const [r, g, b] = [n >> 10, (n >> 5) & 31, n & 31].map((v) => v * 8 + 4);
    let best = Infinity;
    COLORS.forEach((c, i) => { const far = 3 * (r - c[0]) ** 2 + 5 * (g - c[1]) ** 2 + 2 * (b - c[2]) ** 2; if (far < best) { best = far; table[n] = i; } });
  }
  return table;
};

export const buildPhone = ({ words, video: src, keys: board, calm, sound, out, done }: Kit) => {
  const scene = new Scene(), camera = new OrthographicCamera(0, 1, 1, 0, -1, 1), canvas = document.createElement('canvas'), pen = canvas.getContext('2d')!;
  const face = new Mesh(new PlaneGeometry(1, 1), new MeshBasicMaterial({ transparent: true, depthTest: false })), veil = new Mesh(new PlaneGeometry(1, 1), new MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0, depthTest: false }));
  veil.renderOrder = 0; face.renderOrder = 1; scene.add(veil, face);
  let [W, H, bw, bh] = [0, 0, 0, 0], state: State = 'lock', held = false, near = false, rise = 0, dusk = 0, typed = '', shake = 0, open = false, stale = true, clock = '';
  let speaker: GainNode | undefined, film: HTMLVideoElement | undefined, coming: Promise<void> | undefined, local = '', gone = false, table: Uint8Array | undefined;

  /** L'intérieur de l'écran, dans le téléphone. */
  const pane = (): Rect => wide() ? [9, 4, bw - 18, bh - 8] : [4, 9, bw - 8, bh - 18];
  /** Une vidéo plus large que haute se regarde le téléphone couché. */
  const wide = () => state !== 'lock' && state !== 'code' && !!film && film.videoWidth > film.videoHeight;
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
  const fetchFilm = () => (coming ??= fetch(src).then(async (r) => { if (!r.ok) throw new Error(String(r.status)); const blob = await r.blob(); if (gone) return; local = URL.createObjectURL(blob); film!.src = local; }).catch(() => { coming = undefined; }));
  const load = () => {
    void fetchFilm(); table ??= nearest();
    if (film) return;
    film = Object.assign(document.createElement('video'), { playsInline: true, preload: 'auto' });
    film.addEventListener('ended', () => { if (held && state === 'play') done(); }); // finie, le téléphone se repose tout seul
    film.addEventListener('error', () => { if (held && state === 'play') go('ready'); }); film.addEventListener('loadedmetadata', () => { if (held) refresh(); });
    const ctx = sound(), to = out();
    if (ctx && to) ctx.createMediaElementSource(film).connect(new BiquadFilterNode(ctx, { type: 'highpass', frequency: 420 })).connect(new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 4200 })).connect(speaker = new GainNode(ctx, { gain: near ? 0.3 : 0 })).connect(to);
  };
  const play = () => {
    load(); go('play');
    const start = () => { if (!held || state !== 'play') return; if (!local) { go('ready'); return; } film!.currentTime = 0; film!.play().catch(() => { if (held && state === 'play') go('ready'); }); };
    if (local) start(); else void coming!.then(start); // déjà là : on lance dans le geste même, comme l'exige iOS
  };

  // --- Le dessin ---
  /** Par-dessus la vidéo : les icônes à droite, le nom et l'avancement en bas. */
  const reel = (film: HTMLVideoElement, x: number, y: number, w: number, h: number) => {
    const step = Math.round(h * 0.085), right = x + w - 9 - Math.round(w * 0.05), top = Math.round(y + h * 0.5);
    const icon = (rows: string, ox: number, oy: number, color: string) => { pen.fillStyle = color; rows.split('|').forEach((row, j) => [...row].forEach((c, i) => { if (c === '#') pen.fillRect(ox + i, oy + j, 1, 1); })); };
    ICONS.forEach(([color, rows], i) => { icon(rows, right + 1, top + i * step + 1, 'rgba(0,0,0,.6)'); icon(rows, right, top + i * step, color); });
    const size = Math.max(12, Math.round(w * 0.105)), left = x + Math.round(w * 0.05), low = Math.round(y + h - 7 - size / 2);
    block(left, low - 4, 9, 9, '#e0a05a'); block(left + 3, low - 2, 3, 3, '#4a1004', 0); block(left + 2, low + 2, 5, 3, '#4a1004', 0);
    pen.font = `${size}px "Jersey 10", monospace`; pen.textAlign = 'left'; pen.textBaseline = 'middle';
    for (const [color, by] of [['rgba(0,0,0,.7)', 1], ['#ffffff', 0]] as const) { pen.fillStyle = color; pen.fillText(words.by, left + 13 + by, low + 1 + by); }
    pen.fillStyle = 'rgba(255,255,255,.3)'; pen.fillRect(x + 2, y + h - 2, w - 4, 1); pen.fillStyle = '#ffffff'; pen.fillRect(x + 2, y + h - 2, Math.round((w - 4) * Math.min(1, film.currentTime / (film.duration || 1))), 1);
  };
  const sprite = document.createElement('canvas'), brush = sprite.getContext('2d', { willReadFrequently: true })!;
  let beat = -1;
  /** L'image de la vidéo en pixels deux fois plus gros que ceux du jeu. */
  const pixels = (film: HTMLVideoElement, w: number, h: number) => {
    const [a, b] = [Math.round(w / 2), Math.round(h / 2)], now = Math.floor(film.currentTime * RATE);
    if (sprite.width === a && sprite.height === b && now === beat) return sprite;
    if (sprite.width !== a || sprite.height !== b) { sprite.width = a; sprite.height = b; }
    beat = now; table ??= nearest();
    const k = Math.max(a / film.videoWidth, b / film.videoHeight), [vw, vh] = [a / k, b / k];
    brush.drawImage(film, (film.videoWidth - vw) / 2, (film.videoHeight - vh) / 2, vw, vh, 0, 0, a, b);
    const image = brush.getImageData(0, 0, a, b), d = image.data, level = (v: number) => (v < 0 ? 0 : v > 255 ? 31 : v >> 3);
    for (let i = 0, y = 0; y < b; y++) for (let x = 0; x < a; x++, i += 4) {
      const dot = DOTS[(y & 3) * 4 + (x & 3)], c = COLORS[table[(level(d[i] * 1.12 + dot) << 10) | (level(d[i + 1] * 1.08 + dot) << 5) | level(d[i + 2] * 1.08 + dot)]];
      d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2];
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
    } else if (state === 'play' && film && film.readyState > 1) {
      pen.imageSmoothingEnabled = false; pen.drawImage(pixels(film, w, h), x, y, w, h);
      if (!wide()) reel(film, x, y, w, h);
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
    get film() { return film; },
    lift: () => { held = true; void document.fonts.load('20px "Jersey 10"').then(() => { stale = true; }); load(); near = calm; rise = dusk = calm ? 1 : 0; if (!open) go('lock'); else if (calm) go('ready'); else play(); },
    drop: () => { held = near = false; if (speaker) speaker.gain.value = 0; film?.pause(); board.replaceChildren(); },
    /** Les chiffres du clavier. */
    key: (e: KeyboardEvent) => { if (state === 'code' && /^\d$/.test(e.key)) press(e.key); else if (state === 'code' && e.key === 'Backspace') press('<'); else return false; return true; },
    /** Taille et décalage du téléphone dessiné, en parts de la hauteur de l'image : celui de la pièce vient s'y placer. */
    frame: (w: number, h: number) => ({ tall: Math.min(h * (w > h ? 0.8 : 0.84), w * 0.74 * 1.86) / h, low: w > h ? 0.05 : 0.015 }),
    get cover() { return rise; },
    /** `here` : le téléphone de la pièce est arrivé devant les yeux ; l'écran dessiné prend sa place. */
    live: (dt: number, here: boolean) => {
      if (held && here && !near) { near = true; if (speaker) speaker.gain.value = 0.3; if (state === 'play' && film && local) film.currentTime = 0; } // elle attendait en silence
      rise = Math.max(0, Math.min(1, rise + (held ? (near ? dt / 0.16 : 0) : -dt / 0.12)));
      dusk = Math.max(0, Math.min(1, dusk + (held ? (near ? dt / 0.45 : 0) : -dt / 0.35)));
      if (shake > 0) { shake -= dt; stale = true; if (shake <= 0) typed = ''; }
    },
    render: (renderer: WebGLRenderer, w: number, h: number) => {
      if (!rise && !dusk) return;
      if (w !== W || h !== H) { [W, H] = [w, h]; Object.assign(camera, { right: W, top: H }); camera.updateProjectionMatrix(); veil.scale.set(W, H, 1); veil.position.set(W / 2, H / 2, 0); refresh(); }
      const now = new Date().toTimeString().slice(0, 5);
      if (now !== clock) { clock = now; stale = true; }
      if (stale || state === 'play') { stale = false; paint(); }
      const [x, y] = corner();
      veil.material.opacity = 0.62 * dusk; face.material.opacity = rise;
      face.position.set(x + bw / 2, H - y - bh / 2, 0);
      renderer.autoClear = false; renderer.render(scene, camera); renderer.autoClear = true;
    },
    close: () => { gone = true; if (film) { film.pause(); film.removeAttribute('src'); film.load(); } if (local) URL.revokeObjectURL(local); }
  };
};
export type HeldPhone = ReturnType<typeof buildPhone>;
