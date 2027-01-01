// Ce qui se dessine par-dessus : les barres, le chrono, les suites de coups, et tout ce qu'un dessinateur ajouterait à la main (éclats, traits de vitesse, mots de bruit).
import { GAUGE, WINS, type Fight } from './fight';

const FACE = '"Libre Franklin Variable", sans-serif', INK = '#120d14';
const NOISES = { heavy: ['KRAK', 'DOKT', 'WHAM', 'THRAK'], ko: ['DOOOM'], super: ['RRRAAH'], fall: ['THUD'] };
export interface Words { round: string; last: string; fight: string; ko: string; time: string; draw: string; hits: string; just: string }
interface Mark { kind: 'slash' | 'burst' | 'ring' | 'word' | 'dust' | 'guard'; x: number; y: number; t: number; size: number; spin: number; turn?: number; text?: string; hue: string }
type Spot = (x: number, y: number) => [number, number];

export const buildHud = (canvas: HTMLCanvasElement, calm: boolean, words: Words) => {
  const g = canvas.getContext('2d')!; let W = 1, H = 1, u = 1, marks: Mark[] = [], beat = 0, last = -9; let side = 0; const ghost = [1, 1], shown = [1, 1], stamp = { text: '', t: 99, long: 60 };
  const size = (w: number, h: number, dpr: number) => { W = w; H = h; u = Math.max(0.56, Math.min(1.25, Math.min(w / 860, h / 470))); canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.lineJoin = 'round'; };
  /** Un texte d'encre : penché, gras, cerné. */
  const text = (s: string, x: number, y: number, px: number, fill: string | CanvasGradient, align: CanvasTextAlign = 'left', edge = 0.2, slant = true) => { g.font = `${slant ? 'italic ' : ''}900 ${px}px ${FACE}`; g.textAlign = align; g.textBaseline = 'alphabetic'; if (edge) { g.lineWidth = px * edge; g.strokeStyle = INK; g.strokeText(s, x, y); } g.fillStyle = fill; g.fillText(s, x, y); };
  const say = (s: string, long = 60) => { stamp.text = s; stamp.t = 0; stamp.long = long; };
  const mark = (kind: Mark['kind'], x: number, y: number, size = 1, hue = '#ffd93b') => marks.push({ kind, x, y, t: 0, size, spin: Math.random() * 6.3, hue });
  const noise = (what: keyof typeof NOISES, x: number, y: number, size = 1) => { if (beat - last < 26 && what === 'heavy') return; last = beat; const list = NOISES[what]; marks.push({ kind: 'word', x, y, t: 0, size, spin: (Math.random() - 0.5) * 0.4, text: list[Math.floor(Math.random() * list.length)], hue: what === 'super' ? '#ff4d8d' : '#ffe03a' }); };
  const star = (x: number, y: number, r: number, spikes: number, spin: number, deep: number, fill: string) => { g.beginPath(); for (let i = 0; i < spikes * 2; i++) { const a = spin + (i * Math.PI) / spikes, k = i % 2 ? deep : 0.72 + 0.28 * Math.sin(i * 7.3 + spin * 5); g[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * r * k, y + Math.sin(a) * r * k); } g.closePath(); g.fillStyle = fill; g.fill(); };
  /** Des traits qui filent vers un point, ou à l'horizontale. */
  const rush = (x: number, y: number, k: number, flat: boolean, color = INK) => {
    if (calm || k <= 0) return; g.save(); g.globalAlpha = Math.min(1, k); g.fillStyle = color;
    for (let i = 0; i < (flat ? 34 : 54); i++) { const s = Math.sin(i * 91.7 + Math.floor(beat / 3) * 13.1), q = Math.abs(s * 43758.5) % 1; if (flat) { const yy = q * H, w = W * (0.3 + 0.7 * ((q * 17) % 1)), xx = ((q * 977 + beat * 0.09) % 1.4) * W - w; g.fillRect(xx, yy, w, 1 + 4 * u * ((q * 31) % 1)); } else { const a = (i / 54) * 6.283 + q * 0.1, r0 = Math.hypot(W, H) * (0.3 + 0.22 * q), r1 = Math.hypot(W, H) * 1.1, half = 0.006 + 0.018 * ((q * 13) % 1); g.beginPath(); g.moveTo(x + Math.cos(a) * r0, y + Math.sin(a) * r0); g.lineTo(x + Math.cos(a - half) * r1, y + Math.sin(a - half) * r1); g.lineTo(x + Math.cos(a + half) * r1, y + Math.sin(a + half) * r1); g.fill(); } }
    g.restore();
  };
  const bar = (i: 0 | 1, f: Fight, names: [string, string]) => {
    const p = f.men[i], mid = W / 2, gap = 40 * u, edge = Math.max(12, 20 * u), low = Math.max(edge, side), long = mid - gap - edge, high = 15 * u, top = 30 * u, skew = high * 0.9, k = p.life / p.who.life, s = i ? 1 : -1;
    shown[i] += (k - shown[i]) * 0.5; if (!p.combo) ghost[i] += (k - ghost[i]) * 0.09; ghost[i] = Math.max(ghost[i], shown[i]);
    const shape = (a: number, b: number, y: number, h: number) => { const x0 = mid + s * (gap + a * long), x1 = mid + s * (gap + b * long), t = s * skew * (h / high); g.beginPath(); g.moveTo(x0, y); g.lineTo(x1 + t, y); g.lineTo(x1, y + h); g.lineTo(x0 - t, y + h); g.closePath(); };
    shape(0, 1, top, high); g.fillStyle = '#241c2b'; g.fill(); g.lineWidth = 5 * u; g.strokeStyle = INK; g.stroke(); g.lineWidth = 2 * u; g.strokeStyle = '#f5efe0'; g.stroke();
    if (ghost[i] > 0.004) { shape(0, ghost[i], top, high); g.fillStyle = '#f5efe0'; g.fill(); }
    if (shown[i] > 0.004) { shape(0, shown[i], top, high); const c = g.createLinearGradient(0, top, 0, top + high); c.addColorStop(0, k < 0.25 ? '#ff8a5c' : '#ffd84d'); c.addColorStop(0.5, k < 0.25 ? '#f0442e' : '#ff8f1f'); c.addColorStop(1, '#b8321f'); g.fillStyle = c; g.fill(); }
    text(names[i], mid + s * (gap + long), top + high + 21 * u, 19 * u, '#f8f3e6', i ? 'right' : 'left', 0.26);
    for (let n = 0; n < WINS; n++) star(mid + s * (gap + 12 * u + n * 20 * u), top + high + 13 * u, 8.5 * u, 5, -Math.PI / 2, 0.45, INK), star(mid + s * (gap + 12 * u + n * 20 * u), top + high + 13 * u, 6 * u, 5, -Math.PI / 2, 0.45, n < p.wins ? '#ffd84d' : '#5c5064');
    // la jauge du coup final, en bas
    const y = H - 24 * u, w = Math.min(long * 0.72, mid - low - 12 * u), x = i ? W - low - w : low, full = p.gauge >= GAUGE, pulse = full ? 0.5 + 0.5 * Math.sin(beat * 0.16) : 0;
    g.lineWidth = 5 * u; g.strokeStyle = INK; g.strokeRect(x, y, w, 8 * u); g.fillStyle = '#241c2b'; g.fillRect(x, y, w, 8 * u); g.fillStyle = full ? `hsl(${325 + 20 * pulse} 100% ${62 + 14 * pulse}%)` : '#c14bd8'; const q = (w * p.gauge) / GAUGE; g.fillRect(i ? x + w - q : x, y, q, 8 * u); g.lineWidth = 1.5 * u; g.strokeStyle = '#f5efe0'; g.strokeRect(x, y, w, 8 * u);
  };
  const draw = (f: Fight, names: [string, string], spot: Spot, scale: number, moving: boolean) => {
    if (moving) beat++; g.clearRect(0, 0, W, H); const { now } = f;
    for (const b of now.balls) { if (b.shot.floor) { wave(b.x, b.vx, b.left, spot, scale); continue; } const [x, y] = spot(b.x, b.y), r = b.shot.size * scale, s = Math.sign(b.vx); for (let i = 3; i >= 0; i--) { g.globalAlpha = i ? 0.28 : 1; star(x - s * i * r * 0.55, y, r * (1.25 - i * 0.16), 9, beat * 0.3 + i, 0.6, INK); star(x - s * i * r * 0.55, y, r * (1.02 - i * 0.16), 9, beat * 0.3 + i, 0.6, i ? '#ff4d8d' : '#ffe98a'); } g.globalAlpha = 1; star(x, y, r * 0.5, 7, -beat * 0.4, 0.6, '#fff'); }
    for (const m of marks) {
      if (moving) m.t++; const [x, y] = spot(m.x, m.y), r = scale * m.size, k = m.t / (m.kind === 'word' ? 34 : m.kind === 'dust' ? 22 : 13);
      if (k >= 1) continue;
      if (m.kind === 'burst') { const q = (0.34 + 0.5 * Math.sqrt(k)) * r; g.globalAlpha = k > 0.6 ? 1 - (k - 0.6) / 0.4 : 1; star(x, y, q * 1.14, 11, m.spin, 0.42, INK); star(x, y, q, 11, m.spin, 0.4, m.hue); if (k < 0.6) star(x, y, q * 0.6, 9, m.spin + 1, 0.45, '#fff'); }
      else if (m.kind === 'slash') { const s = m.turn ?? 1, l = r, tail = l * (1 - k) * 0.94, h = l * 0.07 * (1 - k); g.globalAlpha = 1 - k * k; g.beginPath(); g.moveTo(x - s * tail, y + h * 1.4); g.quadraticCurveTo(x - s * tail * 0.4, y - h * 2.4, x, y); g.quadraticCurveTo(x - s * tail * 0.4, y + h * 0.4, x - s * tail, y + h * 1.4); g.lineWidth = 4 * u; g.strokeStyle = INK; g.stroke(); g.fillStyle = m.hue; g.fill(); }
      else if (m.kind === 'ring' || m.kind === 'guard') { const q = (0.16 + 0.6 * Math.sqrt(k)) * r; g.globalAlpha = 1 - k; g.lineWidth = (1 - k) * 0.16 * r; g.strokeStyle = m.hue; g.beginPath(); g.ellipse(x, y, q * (m.kind === 'guard' ? 0.42 : 1), q, 0, 0, 7); g.stroke(); g.lineWidth = 2 * u; g.strokeStyle = INK; g.stroke(); }
      else if (m.kind === 'dust') { g.globalAlpha = (1 - k) * 0.7; g.fillStyle = '#d9cfbd'; for (let i = -2; i <= 2; i++) { g.beginPath(); g.arc(x + i * r * (0.1 + 0.28 * k), y - Math.abs(Math.cos(i)) * r * 0.1 * k, r * 0.08 * (1 + k), 0, 7); g.fill(); } }
      else { const pop = Math.min(1, m.t / 4), q = (1.5 - 0.5 * pop) * 46 * u * m.size; g.save(); g.globalAlpha = k > 0.72 ? 1 - (k - 0.72) / 0.28 : 1; g.translate(Math.max(q * 1.7, Math.min(W - q * 1.7, x)), Math.max(q + 64 * u, y)); g.rotate(m.spin - 0.12); g.transform(1, 0, -0.16, 1.12, 0, 0); text(m.text!, 0, 0, q, m.hue, 'center', 0.24); g.restore(); }
      g.globalAlpha = 1;
    }
    marks = marks.filter((m) => m.t < 40);
    bar(0, f, names); bar(1, f, names);
    text(String(Math.max(0, Math.ceil(now.clock / 60))).padStart(2, '0'), W / 2, 52 * u, 36 * u, now.clock < 600 ? '#ff6a4d' : '#f8f3e6', 'center', 0.2, false);
    for (const i of [0, 1] as const) { const o = f.men[1 - i]; if (o.combo > 1 && now.combo[0] === i) { const x = i ? W - 22 * u : 22 * u, pop = Math.max(0, 1 - (now.tick - o.hurt) / 8); text(String(o.combo), x + (i ? -64 * u : 0), 134 * u, (48 + 16 * pop) * u, '#ffd84d', i ? 'right' : 'left'); text(words.hits, x + (i ? 0 : (o.combo > 9 ? 70 : 42) * u), 132 * u, 20 * u, '#ff4d8d', i ? 'right' : 'left', 0.26); } }
    if (stamp.t < stamp.long) { if (moving) stamp.t++; const k = Math.min(1, stamp.t / 7), out = Math.max(0, (stamp.t - stamp.long + 10) / 10), q = (2.2 - 1.2 * k) * 84 * u; g.save(); g.globalAlpha = (1 - out) * k; g.translate(W / 2, H * 0.52); g.transform(1, -0.05, -0.12, 1, 0, 0); let px = q; g.font = `italic 900 ${px}px ${FACE}`; const w = g.measureText(stamp.text).width; if (w > W * 0.86) px *= (W * 0.86) / w; text(stamp.text, 0, 0, px, '#fff6dc', 'center', 0.16); g.restore(); }
  };
  /** La vague de fumée : des rouleaux d'encre qui courent au sol. */
  const wave = (bx: number, vx: number, left: number, spot: Spot, scale: number) => {
    const s = Math.sign(vx), fade = Math.min(1, left / 14);
    for (const edge of [1, 0]) for (let i = 11; i >= 0; i--) { // une crête qui roule, puis une traîne qui s'étire
      const k = i / 11, roll = beat * 0.3 - i * 0.7, tall = Math.max(0, 1 - k * 1.5) * 0.3, [x, y] = spot(bx + 0.1 * s - s * i * 0.13, 0.1 + tall * (0.75 + 0.25 * Math.sin(roll)) + 0.025 * Math.sin(roll * 1.7)), r = scale * (0.2 - k * 0.15) * (0.5 + 0.5 * fade);
      g.globalAlpha = (1 - k * 0.55) * fade; g.fillStyle = edge ? '#8f76bd' : '#120d18'; g.beginPath(); g.ellipse(x, y, r * 1.25 + (edge ? 2.6 * u : 0), r + (edge ? 2.6 * u : 0), 0, 0, 7); g.fill();
      if (i < 6) for (let n = 0; n < 3; n++) { const a = -0.5 - n * 0.9 + Math.sin(roll + n) * 0.3, q = r * 0.5; g.beginPath(); g.arc(x + Math.cos(a) * r * s * 1.1, y + Math.sin(a) * r, q + (edge ? 2.6 * u : 0), 0, 7); g.fill(); }
    }
    g.globalAlpha = 0.9 * fade; g.strokeStyle = '#8f76bd'; g.lineWidth = 2 * u; g.lineCap = 'round'; for (let i = 0; i < 2; i++) { const [x, y] = spot(bx + s * (0.12 - i * 0.3), 0.3 - i * 0.1), a = beat * 0.16 * s + i * 2; for (let n = 0; n < 2; n++) { g.beginPath(); g.arc(x, y, scale * (0.12 - i * 0.035 - n * 0.05), a + n, a + n + 3.4); g.stroke(); } }
    g.globalAlpha = 1;
  };
  const slash = (x: number, y: number, long: number, turn: number) => marks.push({ kind: 'slash', x, y, t: 0, size: long, spin: 0, turn, hue: '#fdf9ee' });
  const word = (s: string, x: number, y: number) => marks.push({ kind: 'word', x, y, t: 0, size: 0.6, spin: 0.12, text: s, hue: '#8fffe0' });
  return { size, /** La place que prennent les pouces en bas, de chaque côté. */ inset: (v: number) => { side = v; }, draw, mark, slash, noise, word, say, rush, text, star, reset: () => { marks = []; ghost[0] = ghost[1] = shown[0] = shown[1] = 1; stamp.t = 99; }, get u() { return u; }, clear: () => g.clearRect(0, 0, W, H) };
};
