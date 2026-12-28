// Le texte taillé dans le marbre, avec la mousse qui pousse sous la souris (en-tête, accueil, titres et liens de Contact : attribut `data-stone`).
// La pierre est calculée à partir du vrai texte, qui reste en place, transparent : un nouveau titre est en marbre tout seul.
const GROW = 700; // la mousse gagne les lettres, en ms…
const FADE = 1500; // … et se retire quand la souris s'en va
const SLOW = 0.1; // la même chose pour la mousse qui suit la musique, de gauche à droite
const SOFT = 0.3; // part de ce temps que met chaque brin à apparaître
const PAD = 14; // place autour du texte pour l'ombre et les brins, en px
const STONE = [236, 232, 222];
const CREVICE = [128, 116, 96];
const SHADOW = [58, 54, 42];
const MOSS = [[85, 88, 45], [120, 123, 79], [132, 134, 90], [142, 143, 99], [149, 152, 107], [182, 184, 139]]; // du creux à la pointe, relevé sur la mousse des chaînes

type Field = Float32Array;
const clamp = (x: number, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
const smooth = (x: number) => { const t = clamp(x); return t * t * (3 - 2 * t); };

/** Laisse la page répondre entre deux étapes du calcul. */
const breathe = () => new Promise((next) => setTimeout(next));

/** Tirage au sort qui donne toujours la même pierre pour le même texte. */
const dice = (text: string) => {
  let seed = [...text].reduce((n, c) => (n * 31 + c.charCodeAt(0)) | 0, 7) >>> 0;
  return () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
};

/** Flou doux : trois moyennes glissantes de suite. */
const soften = (source: Field, w: number, h: number, sigma: number) => {
  const size = Math.max(0, Math.round((Math.sqrt(4 * sigma * sigma + 1) - 1) / 2));
  let a = source.slice();
  if (!size) return a;
  let b = new Float32Array(a.length);
  const inner = 1 / (2 * size + 1);
  const pass = (from: Field, to: Field, count: number, length: number, step: number, next: number) => {
    for (let line = 0; line < count; line++) {
      const start = line * next;
      let sum = 0;
      for (let i = -size; i <= size; i++) sum += from[start + clamp(i, 0, length - 1) * step];
      for (let i = 0; i < length; i++) {
        to[start + i * step] = sum * inner;
        sum += from[start + (i + size + 1 < length ? i + size + 1 : length - 1) * step] - from[start + (i > size ? i - size : 0) * step];
      }
    }
  };
  for (let round = 0; round < 3; round++) { pass(a, b, h, w, 1, w); pass(b, a, w, h, w, 1); }
  return a;
};

/** Distance de chaque point de la lettre à son bord. */
const depth = (alpha: Field, w: number, h: number) => {
  const d = new Float32Array(w * h);
  for (let i = 0; i < d.length; i++) d[i] = alpha[i] > 0.5 ? 1e4 : 0;
  const near = (p: number, q: number, by: number) => { if (d[q] + by < d[p]) d[p] = d[q] + by; };
  for (let y = 1; y < h; y++) for (let x = 1; x < w - 1; x++) { const p = y * w + x; if (d[p]) { near(p, p - 1, 1); near(p, p - w, 1); near(p, p - w - 1, 1.414); near(p, p - w + 1, 1.414); } }
  for (let y = h - 2; y >= 0; y--) for (let x = w - 2; x > 0; x--) { const p = y * w + x; if (d[p]) { near(p, p + 1, 1); near(p, p + w, 1); near(p, p + w + 1, 1.414); near(p, p + w - 1, 1.414); } }
  return d;
};

/** Les lettres, dessinées une par une là où le navigateur les a placées : les retours à la ligne et l'espacement sont exacts. */
const letters = (el: HTMLElement, box: DOMRect, w: number, h: number, ratio: number) => {
  const ctx = Object.assign(document.createElement('canvas'), { width: w, height: h }).getContext('2d', { willReadFrequently: true })!;
  const style = getComputedStyle(el);
  ctx.scale(ratio, ratio);
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  while (walker.nextNode()) {
    const node = walker.currentNode as Text;
    const { fontStyle, fontWeight, fontSize, fontFamily } = getComputedStyle(node.parentElement!); // gras et maigre dans le même lien
    ctx.font = `${fontStyle} ${fontWeight} ${fontSize} ${fontFamily}`;
    const { fontBoundingBoxAscent: up, fontBoundingBoxDescent: down } = ctx.measureText('M');
    let at = 0;
    for (const char of node.data) {
      range.setStart(node, at);
      range.setEnd(node, at += char.length);
      const rect = range.getClientRects()[0];
      if (char.trim() && rect) ctx.fillText(char, rect.left - box.left + PAD, rect.top - box.top + PAD + (rect.height - up - down) / 2 + up);
    }
  }
  // Le triangle « lecture » et les deux barres « pause ».
  for (const icon of el.querySelectorAll<HTMLElement>('[data-shape]')) {
    const { left, top, width, height } = icon.getBoundingClientRect();
    const [x, y] = [left - box.left + PAD, top - box.top + PAD];
    ctx.beginPath();
    if (icon.dataset.shape === 'pause') { ctx.rect(x, y, width * 0.4, height); ctx.rect(x + width * 0.6, y, width * 0.4, height); }
    else if (icon.dataset.shape === 'line') {
      // Une bande de mousse aux bords irréguliers, plus fine aux deux bouts.
      const edge = (px: number, k: number) => {
        const lumps = Math.sin(px * 0.21 * k) * 0.5 + Math.sin(px * 0.083 * k + 2) * 0.7 + Math.sin(px * 0.47 * k + 1) * 0.3;
        return height * (0.34 + lumps * 0.1) * Math.sqrt(clamp(Math.min(px, width - px) / 9));
      };
      ctx.moveTo(x, y + height / 2);
      for (let px = 0; px <= width; px++) ctx.lineTo(x + px, y + height / 2 - edge(px, 1));
      for (let px = width; px >= 0; px--) ctx.lineTo(x + px, y + height / 2 + edge(px, 1.3));
    } else { ctx.moveTo(x, y); ctx.lineTo(x + width, y + height / 2); ctx.lineTo(x, y + height); }
    ctx.fill();
  }
  const { data } = ctx.getImageData(0, 0, w, h);
  const alpha = new Float32Array(w * h);
  for (let i = 0; i < alpha.length; i++) alpha[i] = data[i * 4 + 3] / 255;
  return { alpha, size: parseFloat(style.fontSize) };
};

/** Calcule la pierre nue, la mousse, et l'ordre dans lequel elle pousse. */
const carve = async (el: HTMLElement, box: DOMRect, w: number, h: number, ratio: number, full: boolean) => {
  // Lettres et relief sont mesurés deux fois plus fin, puis réduits : pas d'escaliers sur les traits penchés.
  const { alpha: fine, size } = letters(el, box, w * 2, h * 2, ratio * 2);
  const half = (f: Field, by: number) => { const out = new Float32Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const p = y * 4 * w + x * 2; out[y * w + x] = (f[p] + f[p + 1] + f[p + 2 * w] + f[p + 2 * w + 1]) * by; } return out; };
  const a = half(fine, 0.25);
  const u = size * ratio / 408; // les réglages ont été faits sur des lettres de 408 px
  const random = dice(el.textContent!);
  const noise = (sigma: number): Field => {
    const cell = Math.max(1, sigma * u * 2.2);
    const [cols, rows] = [Math.ceil(w / cell) + 2, Math.ceil(h / cell) + 2];
    const grid = Float32Array.from({ length: cols * rows }, () => (random() + random() + random() - 1.5) * 2.6);
    const out = new Float32Array(w * h);
    const column = Int32Array.from({ length: w }, (_, x) => x / cell);
    const mix = Float32Array.from({ length: w }, (_, x) => smooth((x / cell) % 1));
    for (let y = 0; y < h; y++) {
      const row = Math.floor(y / cell) * cols;
      const v = smooth((y / cell) % 1);
      for (let x = 0; x < w; x++) {
        const p = row + column[x];
        const s = mix[x];
        const top = grid[p] + (grid[p + 1] - grid[p]) * s;
        out[y * w + x] = top + (grid[p + cols] + (grid[p + cols + 1] - grid[p + cols]) * s - top) * v;
      }
    }
    return out;
  };
  const shift = (f: Field, dx: number, dy: number) => {
    const [i, j] = [Math.round(dx), Math.round(dy)];
    const out = new Float32Array(w * h);
    for (let y = Math.max(0, j); y < h; y++) for (let x = Math.max(0, i); x < w; x++) out[y * w + x] = f[(y - j) * w + x - i];
    return out;
  };
  const n = w * h;
  const d = half(depth(fine, w * 2, h * 2), 0.125);
  await breathe();
  const inside = d.filter((x) => x > 0).sort();
  const R = Math.max(2, inside[Math.floor(inside.length * 0.97)] ?? 2); // demi-épaisseur des lettres

  // Le relief : des lettres arrondies, un peu usées, éclairées d'en haut à gauche.
  let z: Field = new Float32Array(n);
  for (let i = 0; i < n; i++) { const t = Math.min(1, d[i] / R); z[i] = Math.sqrt(1 - (1 - t) ** 2) * R * 1.25; }
  z = soften(z, w, h, Math.max(1.15, 3 * u));
  const [worn, wavy, wide, pore, pores] = [noise(5), noise(16), noise(48), noise(4), noise(10)];
  for (let i = 0; i < n; i++) z[i] += (worn[i] * 0.16 + wavy[i] * 0.55 + wide[i] * 1.3) * u;
  await breathe();
  const slope = (f: Field, p: number) => (f[p + 1] - f[p - 1]) * 0.31 + (f[p + w] - f[p - w]) * 0.39;

  // Le dessus des lettres, là où la mousse s'installe.
  const above = soften(shift(a, 0, R * 0.62), w, h, R * 0.36);
  await breathe();
  const tufts = Math.max(1, 28 / size); // des touffes assez grandes pour se voir sur les petits textes
  const [patch, tuft, frond, speck] = [noise(66 * tufts), noise(28 * tufts), noise(15 * tufts), noise(9 * tufts)];
  const bare = 0.04 + 0.34 * clamp((40 - size) / 12, 0, 1.35); // moins de mousse sur les petits textes, qui restent lisibles
  const [cover, order]: [Field, Field] = [new Float32Array(n), new Float32Array(n)];
  for (let i = 0; i < n; i++) {
    const f = (1 - above[i] - 0.6) * 2.6 + patch[i] * 0.55 + tuft[i] * 0.34 + frond[i] * 0.16 + speck[i] * 0.1 - bare;
    cover[i] = full ? a[i] : smooth(f / 0.34 + 0.5) * a[i];
    order[i] = clamp(0.5 - clamp(f, -1, 1.4) * 0.3 + frond[i] * 0.05);
  }
  await breathe();
  const puff = soften(shift(cover, 0, -7 * u), w, h, 4 * u);
  const soft = soften(cover, w, h, Math.max(0.7, 7 * u));
  await breathe();
  // Des brins fins, avec leurs capsules.
  const pen = Object.assign(document.createElement('canvas'), { width: w, height: h }).getContext('2d', { willReadFrequently: true })!;
  const edges: number[] = [];
  for (let i = w; i < n; i++) if (a[i] > 0.5 && a[i - w] <= 0.5 && soft[i] > 0.35) edges.push(i);
  pen.lineWidth = Math.max(0.8, u * 3);
  for (let k = Math.min(260, Math.round(edges.length / 7)); k > 0; k--) {
    const p = edges[Math.floor(random() * edges.length)];
    const [x, y, tall, lean] = [p % w, Math.floor(p / w), (10 + random() * 26) * u, (random() - 0.5) * 16 * u];
    pen.strokeStyle = pen.fillStyle = `rgb(0 0 0 / ${0.5 + random() * 0.35})`;
    pen.beginPath(); pen.moveTo(x, y + 2); pen.quadraticCurveTo(x + lean * 0.3, y - tall * 0.5, x + lean, y - tall); pen.stroke();
    if (random() < 0.5) { pen.beginPath(); pen.ellipse(x + lean, y - tall, Math.max(0.7, u * 3), Math.max(0.9, u * 4.5), 0, 0, 7); pen.fill(); }
  }
  const blades = pen.getImageData(0, 0, w, h).data;
  const mossy = new Float32Array(n);
  for (let i = 0; i < n; i++) mossy[i] = clamp(cover[i] + smooth((puff[i] * 1.7 - 0.45 + speck[i] * 0.12) * 1.4) * (1 - a[i]));
  await breathe();
  const [grain, lump, bump] = [noise(2.6), noise(5), noise(11)];
  const m = new Float32Array(n);
  for (let i = 0; i < n; i++) m[i] = (grain[i] * 1.2 + lump[i] * 2.6 + bump[i] * 4.2 + soft[i] * 20) * Math.max(u, 0.24);
  const cast = soften(shift(mossy, 6 * u, 5 * u), w, h, 5 * u);

  await breathe();
  // L'ombre portée : un trait serré contre la lettre, qui la détache du vert, et une ombre plus large.
  const close = soften(shift(a, 0.5 * ratio, 0.5 * ratio), w, h, 0.8 * ratio);
  const far = soften(shift(a, 1.5 * ratio, 2 * ratio), w, h, 2.2 * ratio);

  await breathe();
  const [stone, moss] = [new Float32Array(n * 4), new Float32Array(n * 4)]; // couleurs multipliées par l'opacité
  for (let y = 1; y < h - 1; y++) { if (y % 60 === 0) await breathe(); for (let x = 1; x < w - 1; x++) {
    const i = y * w + x;
    const shade = clamp(close[i] * (size < 24 ? 0.86 : 0.72) + far[i] * 0.34) * (1 - a[i]);
    if (shade < 0.004 && a[i] < 0.004 && mossy[i] < 0.004 && !blades[i * 4 + 3]) continue;
    const l = slope(z, i) * 1.15;
    const light = 1 + l / (1 + Math.abs(l) * 0.75) * 0.46;
    const dark = clamp(1 - light);
    const edge = 1 - 0.3 * (1 - smooth(d[i] / (R * 0.55))) * (l < 0 ? 1 : 0.35); // l'arête, côté ombre
    const hole = 1 - 0.28 * clamp(pore[i] * 0.8 + pores[i] * 0.6 - 1.75);
    const alpha = a[i] + shade;
    const under = 1 - smooth(cast[i] * 1.2) * 0.4;
    const s = Math.tanh(slope(m, i) * 0.6) * 0.4 + 0.5 + grain[i] * 0.09;
    const tone = clamp(s) * (MOSS.length - 1);
    const low = MOSS[Math.floor(tone)];
    const high = MOSS[Math.min(MOSS.length - 1, Math.floor(tone) + 1)];
    const mix = tone % 1;
    const lit = (0.82 + 0.6 * clamp(s)) * (0.78 + 0.22 * smooth(soft[i] * 1.3));
    const wisp = blades[i * 4 + 3] / 255 * (1 - mossy[i]);
    for (let c = 0; c < 3; c++) {
      const rock = Math.min(255, STONE[c] * Math.min(light, 1.07)) * (1 - dark * 0.55) + CREVICE[c] * dark * 0.55;
      stone[i * 4 + c] = rock * edge * hole * a[i] + SHADOW[c] * shade;
      const green = (low[c] * (1 - mix) + high[c] * mix) * lit;
      moss[i * 4 + c] = green * mossy[i] + MOSS[1][c] * 0.9 * wisp + stone[i * 4 + c] * under * (1 - mossy[i]) * (1 - wisp);
    }
    stone[i * 4 + 3] = alpha * 255;
    moss[i * 4 + 3] = (mossy[i] + wisp + alpha * (1 - mossy[i]) * (1 - wisp)) * 255;
  } }
  await breathe();
  // Hors de la lettre, les brins suivent la mousse d'où ils partent.
  const [weight, spread] = [soften(a, w, h, 7 * u), soften(order.map((o, i) => o * a[i]), w, h, 7 * u)];
  for (let i = 0; i < n; i++) order[i] = order[i] * a[i] + (weight[i] > 0.02 ? spread[i] / weight[i] + 0.1 : 0.7) * (1 - a[i]);
  return { stone, moss, order };
};

/** `full` : la mousse couvre tout et suit la musique. `was` : où elle en était avant de retailler le texte. */
const dress = async (el: HTMLElement, full: boolean, was: { time: number; goal: number }, valid: () => boolean) => {
  const box = el.getBoundingClientRect();
  if (!box.width) { el.querySelector(':scope > canvas')?.remove(); el.classList.remove('stone'); return null; } // caché : taillé quand il apparaît
  const ratio = 2;
  const [w, h] = [Math.ceil(box.width + 2 * PAD) * ratio, Math.ceil(box.height + 2 * PAD) * ratio];
  const { stone, moss, order } = await carve(el, box, w, h, ratio, full);
  if (el.matches('.moss-line')) stone.fill(0); // pas de pierre dessous : rien avant que la mousse pousse
  if (!el.isConnected || !valid()) return null;
  const canvas = Object.assign(document.createElement('canvas'), { width: w, height: h, ariaHidden: 'true' });
  Object.assign(canvas.style, { left: `${-PAD}px`, top: `${-PAD}px`, width: `${w / ratio}px`, height: `${h / ratio}px` });
  const ctx = canvas.getContext('2d')!;
  const image = ctx.createImageData(w, h);
  const start = order.slice();
  /** La mousse part de l'endroit touché et gagne le reste des lettres. */
  const from = (x: number) => { for (let i = 0; i < order.length; i++) start[i] = clamp(order[i] * 0.62 + 0.38 * Math.abs((i % w) / ratio - PAD - x) / box.width); };
  if (full) for (let i = 0; i < order.length; i++) start[i] = clamp(order[i] * 0.12 + 0.88 * ((i % w) / ratio - PAD) / box.width);
  const soft = full ? SLOW : SOFT;
  const paint = (time: number) => {
    const front = time * (1 + soft);
    const { data } = image;
    for (let i = 0, p = 0; i < start.length; i++, p += 4) {
      const k = time ? smooth((front - start[i]) / soft) : 0;
      const alpha = stone[p + 3] * (1 - k) + moss[p + 3] * k;
      if (!alpha) { data[p + 3] = 0; continue; }
      for (let c = 0; c < 3; c++) data[p + c] = (stone[p + c] * (1 - k) + moss[p + c] * k) / alpha * 255;
      data[p + 3] = alpha;
    }
    ctx.putImageData(image, 0, 0);
  };
  let [time, goal, last, frame] = [was.time, was.goal, 0, 0];
  paint(time);
  const old = el.querySelector(':scope > canvas');
  if (old) old.replaceWith(canvas); else el.append(canvas);
  // La pierre se pose en fondu sur le texte clair, qui s'efface ensuite.
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const settle = () => { if (canvas.isConnected) el.classList.add('stone'); };
  if (old || calm.matches) settle(); else canvas.animate([{ opacity: 0 }, { opacity: 1 }], 220).finished.then(settle, settle);

  const step = (now: number) => {
    const dt = Math.min(50, now - (last || now));
    last = now;
    time = calm.matches ? goal : time + clamp(goal - time, -dt / (full ? GROW : FADE), dt / GROW);
    paint(time);
    frame = time !== goal && canvas.isConnected ? requestAnimationFrame(step) : 0;
  };
  const go = (to: number) => { goal = to; if (!frame && time !== goal) { last = 0; frame = requestAnimationFrame(step); } };
  go(goal);
  return {
    full,
    go,
    now: () => ({ time, goal }),
    set: (on: boolean, x = 0) => {
      if (full) return;
      if (on && !time) from(x);
      go(on ? 1 : 0);
    }
  };
};

const made = new WeakMap<Element, (on: boolean) => void>(); // le nom en haut de page reste d'une page à l'autre

const make = async (el: HTMLElement) => {
  made.set(el, () => {});
  const music = () => Number(el.dataset.mossTime) || 0;
  let state: Awaited<ReturnType<typeof dress>> = null;
  let turn = 0;
  let size = 0;
  const cut = async (full: boolean, was = { time: 0, goal: 0 }) => {
    const mine = ++turn;
    size = el.getBoundingClientRect().width;
    const next = await dress(el, full, was, () => mine === turn);
    if (mine === turn) state = next;
  };
  // Le mot change (« Listen », « Pause ») : il est retaillé, avec sa mousse.
  el.addEventListener('stone:text', () => void cut(false, state?.now()));
  // La musique avance : la mousse gagne le titre. À la fin, elle se retire et la pierre redevient comme avant.
  const line = el.matches('.moss-line');
  let wanted = line; // la bande sous le titre suit toujours la musique
  let back = 0;
  el.addEventListener('stone:time', () => {
    const time = music();
    if (time) {
      clearTimeout(back);
      if (!wanted) { wanted = true; void cut(true).then(() => state?.go(music())); } else if (state?.full) state.go(time);
    } else if (line) state?.go(0);
    else if (wanted) {
      wanted = false;
      state?.go(0);
      back = window.setTimeout(() => void cut(false), FADE + 100);
    }
  });
  wanted = line || music() > 0;
  await cut(wanted, { time: music(), goal: music() });
  let rest = 0;
  const off = () => state?.set(false);
  // Au doigt, elle reste tant qu'on appuie, et finit de pousser même si le toucher est bref.
  const on = (e: PointerEvent) => {
    clearTimeout(rest);
    state?.set(true, e.clientX - el.getBoundingClientRect().left);
  };
  const lift = (e: PointerEvent) => {
    if (e.pointerType !== 'touch') return;
    clearTimeout(rest);
    rest = window.setTimeout(off, GROW + 500);
  };
  const leave = (e: PointerEvent) => { if (e.pointerType !== 'touch') off(); };
  el.addEventListener('pointerenter', on);
  el.addEventListener('pointerdown', on);
  el.addEventListener('pointerleave', leave);
  for (const type of ['pointerup', 'pointercancel'] as const) el.addEventListener(type, lift);
  made.set(el, (on) => state?.set(on));
  // Les lettres se replacent quand la page change de largeur.
  let wait = 0;
  new ResizeObserver(() => {
    if (Math.abs(el.getBoundingClientRect().width - size) < 1) return;
    clearTimeout(wait);
    wait = window.setTimeout(() => { if (el.isConnected) void cut(wanted, wanted ? { time: music(), goal: music() } : state?.now()); }, size ? 120 : 0);
  }).observe(el);
};

// Au clavier, la mousse pousse sur le lien choisi.
for (const type of ['focusin', 'focusout']) document.addEventListener(type, (e) => {
  const link = e.target as Element;
  const el = link.matches('[data-stone]') ? link : link.querySelector(':scope > [data-stone]:not(h1)');
  if (el && (type === 'focusout' || link.matches(':focus-visible'))) made.get(el)?.(type === 'focusin');
});

const start = async () => {
  const all = [...document.querySelectorAll<HTMLElement>('[data-stone]')];
  if (!all.length || matchMedia('(forced-colors: active)').matches) return;
  await Promise.all(['italic 700', '400'].map((style) => document.fonts.load(`${style} 18px "Libre Franklin Variable"`)));
  // Un texte après l'autre : la page répond entre deux.
  for (const el of all) {
    if (el.isConnected && !made.has(el)) await make(el);
    await breathe();
  }
};
// Un appui long fait pousser la mousse, il n'ouvre pas le menu du téléphone (pour l'iPhone : -webkit-touch-callout, dans global.css).
document.addEventListener('contextmenu', (e) => {
  if ((e as PointerEvent).pointerType === 'touch' && (e.target as Element).closest?.('[data-stone], .top a, .chain, .listen, .rest, .enter')) e.preventDefault();
});
// Tout de suite, sans attendre les photos, puis à chaque changement de page.
void start();
document.addEventListener('astro:after-swap', () => void start());

export {};
