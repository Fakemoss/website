// La page cachée /rest/ : le minotaure, son dialogue, la musique et la mousse qui pousse pendant qu'elle joue.
import { navigate } from 'astro:transitions/client';

interface Rest { audio?: string; fast: Record<number, string | undefined>; title: string; intro: string[]; question: string; accepted: string; angry: Record<number, string[]>; refused: string; end: string[]; error: string; images: string[] }

const MOSS = ['#7d8c50', '#8d9b5c', '#a0ac6e', '#b0ba81', '#bfc896']; // sur la page
const BODY = ['#2f3a1d', '#435127', '#5b6c36', '#7a8a47', '#9dab61']; // sur le minotaure et la chaîne
const WAIST = 88; // la respiration bouge les lignes au-dessus
const CLIMB = 0.42; // part du morceau où la mousse arrive aux pieds de Mors
const LETTER = 38; // temps entre deux lettres, en ms

const load = async (src: string) => {
  const image = Object.assign(new Image(), { src });
  await image.decode();
  return image;
};
const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const [mossRgb, bodyRgb] = [MOSS, BODY].map((ramp) => ramp.map(rgb));

/** Hasard toujours identique, pour que la mousse repousse au même endroit après un redimensionnement. */
const hash = (x: number, y: number, seed: number) => {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(seed, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
const noise = (x: number, y: number, size: number, seed: number) => {
  const [a, b] = [x / size, y / size], [i, j] = [Math.floor(a), Math.floor(b)];
  const s = (t: number) => t * t * (3 - 2 * t), [u, v] = [s(a - i), s(b - j)];
  const mix = (p: number, q: number, t: number) => p + (q - p) * t;
  return mix(mix(hash(i, j, seed), hash(i + 1, j, seed), u), mix(hash(i, j + 1, seed), hash(i + 1, j + 1, seed), u), v);
};
/** Relief en petits coussins : distance au centre le plus proche, sur une grille irrégulière. */
const mound = (x: number, y: number, size: number, seed: number) => {
  const [i, j] = [Math.floor(x / size), Math.floor(y / size)];
  let near = 9;
  for (let a = i - 1; a <= i + 1; a++) for (let b = j - 1; b <= j + 1; b++) near = Math.min(near, Math.hypot(x / size - a - hash(a, b, seed), (y / size - b - hash(a, b, seed + 20)) * 1.2));
  return Math.sqrt(Math.max(0, 1 - near * near));
};
const cushion = (x: number, y: number) => mound(x + noise(x, y, 5, 12) * 5, y + noise(x, y, 5, 13) * 5, 11, 1) * 0.62 + noise(x, y, 4, 2) * 0.2 + hash(x, y, 3) * 0.18;

/** Une image dont les pixels sont recouverts un à un, dans l'ordre de pousse. */
class Layer {
  canvas = document.createElement('canvas');
  ctx: CanvasRenderingContext2D;
  data: ImageData;
  private steps: { at: number; i: number; color: number[] }[] = [];
  private done = 0;
  constructor(width: number, height: number, draw?: (ctx: CanvasRenderingContext2D) => void) {
    Object.assign(this.canvas, { width, height });
    this.ctx = this.canvas.getContext('2d', { willReadFrequently: true })!;
    this.ctx.imageSmoothingEnabled = false;
    draw?.(this.ctx);
    this.data = this.ctx.getImageData(0, 0, width, height);
  }
  filled(x: number, y: number) { return this.data.data[(y * this.canvas.width + x) * 4 + 3] > 0; }
  light(x: number, y: number) { const i = (y * this.canvas.width + x) * 4, d = this.data.data; return (d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11) / 255; }
  plan(x: number, y: number, at: number, color: number[]) { this.steps.push({ at, i: (y * this.canvas.width + x) * 4, color }); }
  sort() { this.steps.sort((a, b) => a.at - b.at); }
  grow(progress: number) {
    const from = this.done;
    while (this.done < this.steps.length && this.steps[this.done].at <= progress) {
      const { i, color } = this.steps[this.done++];
      this.data.data.set([color[0], color[1], color[2], 255], i);
    }
    if (this.done === from) return false;
    this.ctx.putImageData(this.data, 0, 0);
    return true;
  }
}

const start = async (root: HTMLElement) => {
  const rest: Rest = JSON.parse(root.dataset.rest!);
  const $ = <T extends HTMLElement>(selector: string) => root.querySelector<T>(selector)!;
  const [talk, full, typed, choice, hint, pause] = ['.talk', '[data-full]', '[data-typed]', '[data-choice]', '[data-hint]', '[data-pause]'].map((s) => $(s)) as HTMLElement[];
  const canvas = $<HTMLCanvasElement>('canvas');
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const life = new AbortController();
  const { signal } = life;
  const timers = new Set<number>();
  const audio = new Audio();
  audio.preload = 'none';
  // Les versions ×2, ×3 et ×6 sont des fichiers à part : changer la vitesse d'un son en cours le coupe sur téléphone.
  const tracks: Record<number, HTMLAudioElement> = { 1: audio };
  for (const n of [2, 3, 6]) if (rest.fast[n]) { tracks[n] = new Audio(); tracks[n].preload = 'none'; }
  const players = Object.values(tracks);

  document.addEventListener('astro:before-swap', () => {
    life.abort();
    timers.forEach(clearInterval);
    for (const player of players) {
      player.pause();
      player.removeAttribute('src');
      player.load();
    }
    if ('mediaSession' in navigator) navigator.mediaSession.metadata = null;
  }, { once: true });

  // Une musique lancée ailleurs sur le site s'arrête en entrant.
  document.querySelector<HTMLElement>('[data-player-close]')?.click();

  /* ---- Dialogue ---- */
  let after: (() => void) | null = null;
  let typing = 0;
  let text = '';
  let pass = 0;
  const finish = () => {
    clearInterval(typing);
    timers.delete(typing);
    typing = 0;
    typed.textContent = text;
    choice.hidden = !!after; // les réponses ne viennent qu'après une question
    if (!after) return;
    talk.classList.add('ready');
    if (pass) timers.add(window.setTimeout(after, pass));
  };
  /** `then` : ce qui suit au clic, ou tout seul après `wait` ms. Sans lui, la phrase est une question. */
  const say = (line: string, then: (() => void) | null, wait = 0) => {
    clearInterval(typing);
    [text, after, pass] = [line, then, wait];
    talk.hidden = false;
    talk.classList.remove('ready');
    choice.hidden = true;
    full.textContent = line;
    typed.textContent = '';
    if (still) { finish(); return; }
    let n = 0;
    typing = window.setInterval(() => {
      typed.textContent = line.slice(0, ++n);
      if (n >= line.length) finish();
    }, LETTER);
    timers.add(typing);
  };
  const advance = () => { if (typing) finish(); else after?.(); };
  /** Plusieurs phrases à la suite, puis `then`. */
  const tell = (lines: string[], then: () => void): void => (lines.length ? say(lines[0], () => tell(lines.slice(1), then)) : then());
  const ask = () => say(rest.question, null);

  talk.addEventListener('click', (e) => { if (!(e.target as Element).closest('[data-choice] button')) advance(); }, { signal });
  document.addEventListener('keydown', (e) => {
    if (talk.hidden || e.metaKey || e.ctrlKey || e.altKey) return;
    if (!choice.hidden && ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) {
      e.preventDefault();
      $(document.activeElement === $('[data-no]') || !choice.contains(document.activeElement) && e.key === 'ArrowLeft' ? '[data-yes]' : '[data-no]').focus();
    } else if ((e.key === 'Enter' || e.key === ' ') && !(e.target as Element).closest('a, button')) {
      e.preventDefault();
      if (choice.hidden) advance(); else if (!e.repeat) $('[data-yes]').click();
    }
  }, { signal });

  /* ---- Musique ---- */
  let resting = false;
  const failed = () => {
    if (!resting) return;
    resting = false;
    pause.hidden = hint.hidden = true;
    holds.forEach((hold) => (hold.hidden = true));
    say(rest.error, ask);
  };
  $('[data-yes]').addEventListener('click', () => {
    resting = true;
    if (rest.audio && !audio.src) audio.src = rest.audio;
    if (audio.error) audio.load();
    audio.play().catch((e: Error) => { if (e.name !== 'AbortError') failed(); });
    for (const n of [2, 3, 6]) {
      const player = tracks[n];
      if (!player || player.src) continue;
      // Lancées un instant sans le son pendant ce clic : les téléphones acceptent ensuite de les jouer.
      Object.assign(player, { src: rest.fast[n], muted: true });
      player.play().then(() => { if (player !== live && player !== next) player.pause(); }).catch(() => player.pause());
    }
    if ('mediaSession' in navigator) navigator.mediaSession.metadata = new MediaMetadata({ title: rest.title, artist: 'Fake Moss' });
    const leave = () => { if (resting) { talk.hidden = hint.hidden = true; pause.hidden = false; holds.forEach((hold) => (hold.hidden = false)); } };
    say(rest.accepted, leave);
    hint.hidden = false; // la musique commence : « (Volume up) »
    timers.add(window.setTimeout(() => { if (after === leave) leave(); }, 8000));
  }, { signal });
  $('[data-no]').addEventListener('click', () => {
    // Il raccompagne le visiteur : au clic, ou tout seul dès que sa phrase est lue.
    say(rest.refused, () => void navigate('/biography/'), 2000);
  }, { signal });
  /* Un seul lecteur s'entend à la fois : `live`, qui avance de `pace` secondes du morceau par seconde de fichier. */
  let live = audio;
  let next: HTMLAudioElement | null = null; // celui qui prend le relais
  let pace = 1;
  let wanted = 1;
  let over = false;
  const where = () => live.currentTime * pace;
  let back = 0; // de retour à la vitesse normale : « ×1 » pendant 2 secondes, puis « Pause »
  const label = () => (pause.textContent = live.paused ? 'Play' : wanted > 1 || back ? `×${wanted}` : 'Pause');
  const failing = () => { if (live.paused || live.error) failed(); };
  pause.addEventListener('click', () => {
    if (live.paused) void live.play().catch(failed);
    else if (locked > 1) lock(1); // le bouton montre « ×2 » : il ramène à la vitesse normale
    else if (!back) live.pause();
  }, { signal });
  audio.addEventListener('error', () => { if (live === audio) failing(); }, { signal });
  for (const player of players) {
    for (const type of ['play', 'pause']) player.addEventListener(type, () => {
      if (player !== live || player.ended) return; // à la fin du morceau, « pause » arrive juste avant « ended »
      if (player.paused) release();
      label();
    }, { signal });
    player.addEventListener('ended', () => {
      if (player !== live || over) return;
      over = true;
      hush();
      pause.hidden = true;
      holds.forEach((hold) => (hold.hidden = true));
      tell(rest.end, () => navigate('/'));
    }, { signal });
  }

  const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms));
  const lag: Record<number, number> = { 1: 0.3, 2: 0.3, 3: 0.3, 6: 0.3 }; // le temps que chaque lecteur met à partir, mesuré à chaque fois
  /** Place un lecteur là où en sera le morceau quand il partira. */
  const place = (n: number) => {
    const at = where() + (live.paused ? 0 : lag[n] * pace);
    tracks[n].currentTime = Math.max(0, Math.min(at, audio.duration - 0.3)) / n;
  };
  /** Le nouveau lecteur part sans le son, puis les deux se croisent en fondu : le son ne s'arrête jamais. */
  const swap = async (n: number) => {
    const [from, to] = [live, tracks[n]];
    const since = performance.now();
    next = to;
    to.muted = true;
    to.playbackRate = 1;
    place(n);
    if (from.paused) { [live, pace, next] = [to, n, null]; to.muted = false; return; }
    let refused = false;
    to.play().catch(() => (refused = true));
    const begin = to.currentTime;
    while (to.seeking || to.paused || to.readyState < 3 || to.currentTime <= begin + 0.02) {
      const stuck = refused || !!to.error || performance.now() - since > 8000;
      if (signal.aborted || over || from.paused || wanted !== n || (stuck && n > 1)) { to.pause(); next = null; return stuck ? 'stuck' : undefined; }
      if (stuck) break; // retour à la vitesse normale : on y va quand même
      await sleep(15);
    }
    lag[n] = Math.min(2, (performance.now() - since) / 1000);
    to.volume = 0;
    const fades = to.volume === 0; // sur iPhone, le volume ne se règle pas : les deux se chevauchent un instant
    [live, pace, next] = [to, n, null];
    to.muted = false;
    if (fades) {
      const start = performance.now();
      for (let k = 0; k < 1;) {
        await sleep(12);
        k = Math.min(1, (performance.now() - start) / 260);
        to.volume = Math.sin((k * Math.PI) / 2);
        from.volume = Math.cos((k * Math.PI) / 2);
      }
    } else await sleep(70);
    from.muted = true;
    from.pause();
    from.volume = 1;
    if (to.paused && !signal.aborted && !over && refused) void to.play().catch(failed);
    return;
  };
  let busy = false;
  const follow = async () => {
    if (busy) return;
    busy = true;
    while (!signal.aborted && !over && pace !== wanted) {
      if (await swap(wanted) === 'stuck') locked = wanted = pace; // cette version ne part pas : on reste à la vitesse actuelle
    }
    busy = false;
    label();
  };

  /* ---- Mors : ×2, la chaîne : ×3 (la mousse suit). Un appui long le temps qu'on appuie, un double clic pour que ça reste.
     Les deux ensemble se multiplient : ×6.      Au clavier, la flèche droite fait comme Mors. ---- */
  const holds = [...root.querySelectorAll<HTMLElement>('[data-hold]')];
  let locked = 1; // la vitesse gardée par un double clic
  let pressing = 0;
  let held = false; // l'appui est devenu long
  let twice = false; // un deuxième appui juste après un clic au même endroit : un double clic, même si le doigt s'attarde
  let tapped = { rate: 0, at: 0 };
  /* Quand on accélère, Mors s'énerve : ses phrases (`angry`, dans site.json) montent d'un ton à chaque vitesse, et partent toutes seules.
     Leur ordre est tiré au sort à chaque visite. Chacune n'est dite qu'une fois, et recliquer pendant qu'il parle ne relance rien ; une autre vitesse, elle, le fait réagir aussitôt. */
  const [angry, said, unsaid, aloud] = ['[data-angry]', '[data-said]', '[data-unsaid]', '[data-angry-full]'].map((s) => $(s)) as HTMLElement[];
  const left: Record<number, string[]> = {}; // ce qu'il n'a pas encore dit
  for (const rate in rest.angry) left[rate] = [...rest.angry[rate]];
  let scolding = 0; // la vitesse dont il se plaint en ce moment
  let horns = 0; // le haut de Mors à l'écran, en pixels
  let saying = 0;
  const hush = () => { clearInterval(saying); angry.hidden = true; scolding = 0; };
  /** Juste au-dessus de ses cornes, sans toucher « Fake Moss ». */
  const above = () => {
    const box = angry.getBoundingClientRect();
    const name = document.querySelector('.top .brand')?.getBoundingClientRect();
    const lowest = name && box.left < name.right + 12 ? name.bottom + 24 : 18;
    angry.style.top = `${Math.max(lowest, horns - box.height - 12)}px`;
  };
  const scold = (rate: number) => {
    if (!left[rate]?.length || rate === scolding) return;
    const [line] = left[rate].splice(Math.floor(Math.random() * left[rate].length), 1);
    scolding = rate;
    clearInterval(saying);
    let n = still ? line.length : 0;
    const show = () => { [said.textContent, unsaid.textContent] = [line.slice(0, n), line.slice(n)]; };
    show();
    aloud.textContent = line;
    angry.classList.remove('furious');
    angry.hidden = false;
    above();
    if (rate === 6) angry.classList.add('furious');
    const letter = rate === 6 ? LETTER / 2 : LETTER; // en ×6, il crie : les mots sortent deux fois plus vite
    const stay = line.length + Math.round(3500 / letter); // la phrase entière reste 3,5 secondes
    saying = window.setInterval(() => {
      if (++n <= line.length) show();
      else if (n > stay + (still ? line.length : 0)) hush();
    }, letter);
    timers.add(saying);
  };
  const speed = (rate: number) => {
    if (!tracks[rate]) return;
    if (rate > wanted) scold(rate);
    if (rate > 1 || wanted > 1) {
      clearTimeout(back);
      back = rate > 1 || live.paused ? 0 : window.setTimeout(() => { back = 0; label(); }, 2000);
      timers.add(back);
    }
    wanted = rate;
    label();
    void follow();
  };
  const lock = (rate: number) => speed((locked = tracks[rate] ? rate : 1));
  const on = (rate: number) => locked % rate === 0; // Mors (2) ou la chaîne (3) est-il déjà enclenché ?
  const plus = (rate: number) => (on(rate) ? locked : locked * rate);
  const press = (rate: number) => {
    if (pressing || !resting) return;
    held = false;
    twice = tapped.rate === rate && performance.now() - tapped.at < 500;
    const n = plus(rate);
    if (tracks[n] && tracks[n] !== live && !busy && !live.paused) place(n); // il se charge déjà pendant l'appui
    pressing = window.setTimeout(() => {
      held = true;
      if (!live.paused && talk.hidden) speed(plus(rate));
    }, 250);
    timers.add(pressing);
  };
  const release = () => {
    if (!pressing) return;
    clearTimeout(pressing);
    pressing = 0;
    if (held) speed(locked);
  };
  /** Fin d'un appui : un double clic garde ou enlève la vitesse. */
  const lift = (rate: number) => {
    if (!pressing) return;
    const able = !live.paused && talk.hidden;
    tapped = { rate: able && !held && !twice ? rate : 0, at: performance.now() };
    if (!able || !twice) return release();
    clearTimeout(pressing);
    pressing = 0;
    lock(on(rate) ? locked / rate : locked * rate);
  };
  for (const hold of holds) {
    const rate = hold.dataset.hold === 'chain' ? 3 : 2;
    hold.addEventListener('pointerdown', (e) => { if (e.button) return; hold.setPointerCapture(e.pointerId); press(rate); }, { signal });
    hold.addEventListener('pointerup', () => lift(rate), { signal });
    for (const type of ['pointercancel', 'lostpointercapture']) hold.addEventListener(type, release, { signal });
    hold.addEventListener('contextmenu', (e) => e.preventDefault(), { signal });
  }
  document.addEventListener('keydown', (e) => { if (e.key === 'ArrowRight' && !e.repeat && talk.hidden) press(2); }, { signal });
  document.addEventListener('keyup', (e) => { if (e.key === 'ArrowRight') lift(2); }, { signal });
  addEventListener('blur', release, { signal });

  const progress = () => (over ? 1 : audio.duration ? Math.min(1, where() / audio.duration) : 0);

  tell(rest.intro, ask);

  /* ---- Scène : dessinée en petit, agrandie sans lissage ---- */
  const [open, closed, chain] = await Promise.all(rest.images.map(load));
  if (signal.aborted) return;
  const ctx = canvas.getContext('2d')!;
  const [mw, mh] = [open.width, open.height];
  /** Ce que la brise fait bouger : les tiges brunes (`tall` pixels de haut) et des brins qui s'éclairent au passage (`tall` = 0). */
  interface Blade { x: number; y: number; tall: number; at: number }
  let scene: { page: Layer; body: Layer; blades: Blade[]; x: number; y: number } | null = null;
  /** Force du vent, de 0 à 1 : de lentes rafales qui traversent l'écran. */
  const wind = (px: number, py: number, t: number) => Math.max(0, Math.min(1, (noise(px - t * 24 + 90000, py + t * 3, 52, 21) * 0.75 + noise(px - t * 34 + 90000, py, 19, 22) * 0.25 - 0.45) * 3.4));

  const build = () => {
    const [vw, vh] = [document.documentElement.clientWidth, innerHeight];
    const style = getComputedStyle(talk);
    const box = parseFloat(style.minHeight) + parseFloat(style.bottom);
    const floor = vh - box - 26;
    const scale = Math.max(1, Math.min(6, Math.floor((floor - 58) / mh), Math.floor(vw / (mw + 6))));
    const [w, h] = [Math.ceil(vw / scale), Math.ceil(vh / scale)];
    Object.assign(canvas, { width: w, height: h });
    Object.assign(canvas.style, { width: `${w * scale}px`, height: `${h * scale}px` });
    const [x, y] = [Math.round(w / 2 - mw / 2), Math.floor(floor / scale) - mh];
    const feet = y + mh;
    horns = y * scale;
    if (!angry.hidden) above();
    const area = (hold: HTMLElement, left: number, top: number, wide: number, high: number) => Object.assign(hold.style, { left: `${left * scale}px`, top: `${top * scale}px`, width: `${wide * scale}px`, height: `${high * scale}px` });
    area(holds[0], x, y, mw, mh);
    area(holds[1], 0, feet - chain.height - 7, x + 56, chain.height + 12);

    const right = x + 56; // le bout de la chaîne, entre ses pieds
    const page = new Layer(w, h, (c) => {
      // La chaîne arrive du bord gauche de l'écran et s'arrête entre ses pieds.
      const top = feet - chain.height - 1;
      const link = 118; // partie de la chaîne sans maillon cassé
      c.drawImage(chain, right - chain.width, top);
      for (let left = right - chain.width; left > 0; left -= link - 7) c.drawImage(chain, 0, 0, link, chain.height, left - link + 7, top, link, chain.height);
    });
    const body = new Layer(mw, mh, (c) => c.drawImage(open, 0, 0));

    // La mousse est la jauge du morceau : elle arrive du bord de l'écran, suit la chaîne jusqu'à Mors, puis grimpe sur lui. À ses cornes, c'est la fin.
    const gauge = (px: number, py: number) => Math.max(0, Math.min(1, px / right) * CLIMB + (noise(px, py, 3, 15) - 0.5) * 0.015);
    const links = new Set<number>();
    for (let py = 0; py < h; py++) for (let px = 0; px < w; px++) if (page.filled(px, py)) links.add(py * w + px);
    const tuft = (px: number, py: number) => { // quelques touffes débordent autour des maillons
      const reach = noise(px, py, 5, 16) * 3.4 - 0.6;
      for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) if (Math.hypot(a, b) <= reach && px + a >= 0 && px + a < w && links.has((py + b) * w + px + a)) return true;
      return false;
    };

    const blades: Blade[] = [];
    const header = Math.ceil(64 / scale);
    const far = Math.hypot(w - right, feet - header);
    for (let py = 0; py < h; py++) {
      for (let px = 0; px < w; px++) {
        const c = cushion(px, py);
        const away = Math.hypot(Math.max(0, px - right), py > feet ? (py - feet) * 1.4 : feet - py) / far; // autour, elle s'étend depuis la chaîne
        const at = Math.min(0.98, gauge(px, py) + 0.01 + away * 0.42 + noise(px, py, 17, 4) * 0.1 + noise(px, py, 4, 5) * 0.03);
        if (links.has(py * w + px)) { page.plan(px, py, gauge(px, py), bodyRgb[Math.min(4, Math.floor(page.light(px, py) * 4.2 + c * 1.2))]); continue; }
        if (py < header + noise(px, 0, 7, 6) * 5) continue; // « Fake Moss » reste lisible
        const lit = c - cushion(px + 1, py + 2);
        page.plan(px, py, tuft(px, py) ? Math.min(at, gauge(px, py)) : at, mossRgb[Math.max(0, Math.min(4, Math.round(1.9 + lit * 4.5 + (c - 0.62) * 3.4)))]);
        // Quelques tiges brunes, comme sur la vraie mousse.
        if (hash(px, py, 7) < 0.0035 && py > header + 12) {
          const tall = 3 + Math.floor(hash(px, py, 8) * 4);
          if (!links.has((py - tall + 1) * w + px)) blades.push({ x: px, y: py, tall, at: Math.min(0.97, at + 0.05) });
        } else if (lit > 0.04 && hash(px, py, 9) < 0.16) blades.push({ x: px, y: py, tall: 0, at });
      }
    }
    for (let py = 0; py < mh; py++) {
      for (let px = 0; px < mw; px++) {
        if (!body.filled(px, py)) continue;
        const face = Math.hypot((px - 30.5) / 7.5, (py - 28) / 6.5) + (noise(px, py, 3, 14) - 0.5) * 0.35 < 1;
        if (face) continue; // son visage reste visible
        const at = Math.min(0.995, CLIMB + ((mh - py) / mh) * (0.95 - CLIMB) + noise(px, py, 9, 10) * 0.045 + noise(px, py, 3, 11) * 0.02);
        body.plan(px, py, at, bodyRgb[Math.min(4, Math.floor(body.light(px, py) * 3.6 + cushion(px, py) * 1.3))]);
      }
    }
    page.sort();
    body.sort();
    scene = { page, body, blades, x, y };
  };

  let shown = '';
  let [air, last] = [0, performance.now()]; // l'horloge du vent, qui accélère avec le morceau
  const draw = (force = false) => {
    if (!scene) return;
    const { page, body, blades, x, y } = scene;
    const now = performance.now();
    const p = progress();
    air += Math.min(500, now - last) * pace;
    last = now;
    const grown = [page.grow(p), body.grow(p)].some(Boolean);
    const breath = still ? 0 : Number(now % 5200 > 2600);
    const blink = !still && now % 6100 < 220;
    const look = `${breath}${blink}`;
    if (!force && !grown && look === shown && (still || !p)) return;
    shown = look;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(page.canvas, 0, 0);
    for (const blade of blades) {
      if (blade.at > p) continue;
      const force = still ? 0 : wind(blade.x, blade.y, air / 1000);
      if (!blade.tall) {
        if (force < 0.4) continue;
        ctx.fillStyle = MOSS[4];
        ctx.fillRect(blade.x + Math.round(force), blade.y, 1, 1);
        continue;
      }
      const lean = still ? 0 : force * 2.6 + (0.25 + force) * 0.7 * Math.sin(air / 310 + blade.x * 1.7 + blade.y); // elle frémit, même sans rafale
      const grownUp = Math.min(blade.tall, 1 + Math.floor((p - blade.at) / 0.004));
      for (let k = 0; k < grownUp; k++) {
        ctx.fillStyle = k === blade.tall - 1 ? '#8a5a2c' : '#a88a54';
        ctx.fillRect(blade.x + Math.round(lean * (k / (blade.tall - 1)) ** 1.5), blade.y - k, 1, 1);
      }
    }
    ctx.fillStyle = 'rgb(0 0 0 / 0.16)';
    ctx.fillRect(x + 6, y + mh - 2, mw - 12, 2);
    ctx.fillRect(x + 14, y + mh, mw - 28, 1);
    ctx.drawImage(body.canvas, 0, WAIST, mw, mh - WAIST, x, y + WAIST, mw, mh - WAIST);
    ctx.drawImage(body.canvas, 0, 0, mw, WAIST, x, y + breath, mw, WAIST);
    if (blink) ctx.drawImage(closed, 24, 23, 14, 4, x + 24, y + 23 + breath, 14, 4);
  };

  build();
  draw(true);
  timers.add(window.setInterval(draw, 120));
  let wait = 0;
  addEventListener('resize', () => { clearTimeout(wait); wait = window.setTimeout(() => { if (!signal.aborted) { build(); draw(true); } }, 150); }, { signal });
};

const init = () => {
  const root = document.querySelector<HTMLElement>('[data-rest]:not([data-started])');
  if (!root) return;
  root.dataset.started = '';
  start(root).catch(console.error); // sans les images, le dialogue et la musique marchent quand même
};
document.addEventListener('astro:page-load', init);
init(); // en venant d'une autre page, ce script peut arriver après « page-load »
