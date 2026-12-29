// Le téléphone qu'on ramasse une fois la ligne prise : écran verrouillé, code, puis une courte vidéo. Tout est dessiné sur son écran, en gros pixels, avec les couleurs du jeu.
// Les boutons de la page, transparents, sont posés sur les touches dessinées : doigt, souris, clavier et lecteur d'écran.
import { CanvasTexture, Mesh, MeshBasicMaterial, NearestFilter, OrthographicCamera, PlaneGeometry, SRGBColorSpace, Scene, type WebGLRenderer } from 'three';

export interface PhoneWords { code: string; hint: string; unlock: string; play: string; again: string; down: string; erase: string }
type State = 'lock' | 'code' | 'ready' | 'play' | 'end';
type Rect = [number, number, number, number];
interface Key { label: string; name: string; at: Rect; act: () => void }
interface Kit { words: PhoneWords; video: string; keys: HTMLElement; calm: boolean; sound: () => AudioContext | undefined; out: () => AudioNode | undefined }

const INK = '#e8f2ea', DIM = '#7f9a8c', GLASS = '#0a100e';

export const buildPhone = ({ words, video: src, keys: board, calm, sound, out }: Kit) => {
  const scene = new Scene(), camera = new OrthographicCamera(0, 1, 1, 0, -1, 1), canvas = document.createElement('canvas'), pen = canvas.getContext('2d')!;
  const face = new Mesh(new PlaneGeometry(1, 1), new MeshBasicMaterial({ transparent: true, depthTest: false })), veil = new Mesh(new PlaneGeometry(1, 1), new MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0, depthTest: false }));
  veil.renderOrder = 0; face.renderOrder = 1; scene.add(veil, face);
  let [W, H, bw, bh] = [0, 0, 0, 0], state: State = 'lock', held = false, rise = 0, typed = '', shake = 0, open = false, stale = true, clock = '';
  let film: HTMLVideoElement | undefined, coming: Promise<void> | undefined, local = '', gone = false;

  /** L'intérieur de l'écran, dans le téléphone. */
  const pane = (): Rect => wide() ? [9, 4, bw - 18, bh - 8] : [4, 9, bw - 8, bh - 18];
  /** Une vidéo plus large que haute se regarde le téléphone couché. */
  const wide = () => ['ready', 'play', 'end'].includes(state) && !!film && film.videoWidth > film.videoHeight;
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
    if (state === 'ready' || state === 'end') { const label = state === 'ready' ? words.play : words.again; return [{ label, name: label, at: [x + w * 0.25, y + h * 0.38, w * 0.5, h * 0.24], act: play }]; }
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
    void fetchFilm();
    if (film) return;
    film = Object.assign(document.createElement('video'), { playsInline: true, preload: 'auto' });
    film.addEventListener('ended', () => { if (state === 'play') go('end'); }); film.addEventListener('error', () => { if (state === 'play') go('end'); }); film.addEventListener('loadedmetadata', () => { if (held) refresh(); });
    const ctx = sound(), to = out();
    if (ctx && to) ctx.createMediaElementSource(film).connect(new BiquadFilterNode(ctx, { type: 'highpass', frequency: 420 })).connect(new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 4200 })).connect(new GainNode(ctx, { gain: 0.5 })).connect(to);
  };
  const play = () => {
    load(); go('play');
    const start = () => { if (!held || state !== 'play') return; if (!local) { go('ready'); return; } film!.currentTime = 0; film!.play().catch(() => { if (held && state === 'play') go('ready'); }); };
    if (local) start(); else void coming!.then(start); // déjà là : on lance dans le geste même, comme l'exige iOS
  };

  // --- Le dessin ---
  const type = (text: string, x: number, y: number, size: number, color: string) => { pen.font = `${size}px "Jersey 10", monospace`; pen.textAlign = 'center'; pen.textBaseline = 'middle'; pen.fillStyle = color; pen.fillText(text, Math.round(x), Math.round(y)); };
  const block = (x: number, y: number, w: number, h: number, color: string, cut = 2) => { [x, y, w, h] = [x, y, w, h].map(Math.round); pen.fillStyle = color; pen.fillRect(x + cut, y, w - cut * 2, h); pen.fillRect(x, y + cut, w, h - cut * 2); if (cut > 2) pen.fillRect(x + 1, y + 1, w - 2, h - 2); };
  const paint = () => {
    const [x, y, w, h] = pane(), mid = x + w / 2, small = Math.max(13, Math.round(w * 0.135)), jolt = shake > 0 ? Math.round(Math.sin(shake * 45) * 3) : 0;
    pen.clearRect(0, 0, bw, bh);
    block(0, 0, bw, bh, '#1b8fa6', 3); block(1, 1, bw - 2, bh - 2, '#11181b', 3); block(x, y, w, h, GLASS);
    if (state === 'lock') {
      type(clock, mid, y + h * 0.24, Math.round(w * 0.42), INK);
      const [kx, ky, kw, kh] = shown[0].at; block(kx, ky, kw, kh, '#1d3a2c'); type(words.unlock, kx + kw / 2, ky + kh / 2, Math.round(small * 1.2), INK);
    } else if (state === 'code') {
      type(words.hint, mid, y + h * 0.085, small, DIM);
      const n = words.code.length, gap = Math.round(w * 0.13);
      for (let i = 0; i < n; i++) { const dx = Math.round(mid + (i - (n - 1) / 2) * gap) + jolt, dy = Math.round(y + h * 0.215); block(dx - 4, dy - 4, 8, 8, shake > 0 ? '#c4312a' : i < typed.length ? INK : '#33483d'); if (i >= typed.length) block(dx - 2, dy - 2, 4, 4, GLASS, 0); }
      for (const { label, at: [kx, ky, kw, kh] } of shown) { block(kx + 2, ky + 2, kw - 4, kh - 4, '#15241c'); type(label, kx + kw / 2, ky + kh / 2, Math.round(Math.min(kh * 0.8, w * 0.2)), INK); }
    } else if (state === 'play' && film && film.readyState > 1) {
      const k = Math.max(w / film.videoWidth, h / film.videoHeight), [vw, vh] = [w / k, h / k];
      pen.drawImage(film, (film.videoWidth - vw) / 2, (film.videoHeight - vh) / 2, vw, vh, x, y, w, h);
    } else if (shown[0]) { const [kx, ky, kw, kh] = shown[0].at; type(shown[0].label, kx + kw / 2, ky + kh / 2, Math.round(Math.min(w, h) * 0.24), INK); }
    if (face.material.map) face.material.map.needsUpdate = true;
  };

  return {
    get held() { return held; },
    get state() { return state; },
    /** La vidéo joue : l'installation baisse un peu. */
    get loud() { return held && state === 'play'; },
    get film() { return film; },
    lift: () => { held = true; void document.fonts.load('20px "Jersey 10"').then(() => { stale = true; }); load(); rise = calm ? 1 : 0; go(open ? 'end' : 'lock'); },
    drop: () => { held = false; film?.pause(); board.replaceChildren(); },
    /** Les chiffres du clavier. */
    key: (e: KeyboardEvent) => { if (state === 'code' && /^\d$/.test(e.key)) press(e.key); else if (state === 'code' && e.key === 'Backspace') press('<'); else return false; return true; },
    live: (dt: number) => {
      rise = Math.max(0, Math.min(1, rise + (held ? dt / 0.55 : -dt / 0.35)));
      if (shake > 0) { shake -= dt; stale = true; if (shake <= 0) typed = ''; }
    },
    render: (renderer: WebGLRenderer, w: number, h: number) => {
      if (!rise) return;
      if (w !== W || h !== H) { [W, H] = [w, h]; Object.assign(camera, { right: W, top: H }); camera.updateProjectionMatrix(); veil.scale.set(W, H, 1); veil.position.set(W / 2, H / 2, 0); refresh(); }
      const now = new Date().toTimeString().slice(0, 5);
      if (now !== clock) { clock = now; stale = true; }
      if (stale || state === 'play') { stale = false; paint(); }
      const [x, y] = corner(), k = 1 - (1 - rise) ** 3;
      veil.material.opacity = 0.62 * k;
      face.position.set(x + bw / 2, H - (y + Math.round((1 - k) * (H - y))) - bh / 2, 0);
      renderer.autoClear = false; renderer.render(scene, camera); renderer.autoClear = true;
    },
    close: () => { gone = true; if (film) { film.pause(); film.removeAttribute('src'); film.load(); } if (local) URL.revokeObjectURL(local); }
  };
};
export type HeldPhone = ReturnType<typeof buildPhone>;
