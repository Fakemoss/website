// Le décor : un quai de métro orange, la nuit. Des anneaux de lumière au plafond, un mur cannelé à chevrons, des sièges en plastique, et un train qui passe de temps en temps.
// Tout est dessiné à l'encre sur des toiles, posées derrière les combattants.
import { CanvasTexture, Color, DoubleSide, Group, Mesh, MeshBasicMaterial, PlaneGeometry, RepeatWrapping, SRGBColorSpace } from 'three';

const paper = (w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d')!); const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.anisotropy = 8; return t; };
const dice = (s: number) => () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
type Pen = CanvasRenderingContext2D;
const INK = '#130e12', ORANGE = '#e8571f', HOT = '#ff8a35', LIGHT = '#fff3da';
const hatch = (g: Pen, x: number, y: number, w: number, h: number, gap: number, a = 0.5) => { g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.globalAlpha = a; g.strokeStyle = INK; g.lineWidth = 2; for (let k = -h; k < w; k += gap) { g.beginPath(); g.moveTo(x + k, y + h); g.lineTo(x + k + h, y); g.stroke(); } g.restore(); };
const shape = (g: Pen, points: number[][], fill: string, line = 0) => { g.beginPath(); points.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x, y)); g.closePath(); g.fillStyle = fill; g.fill(); if (line) { g.lineWidth = line; g.strokeStyle = INK; g.stroke(); } };

/** Les dalles du quai. */
const tiles = (g: Pen) => { const r = dice(41); for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { const v = r(); g.fillStyle = v < 0.25 ? '#474349' : v > 0.85 ? '#5f5a5e' : '#524d53'; g.fillRect(x * 128, y * 128, 128, 128); if (v < 0.14) hatch(g, x * 128, y * 128, 128, 128, 13, 0.35); g.strokeStyle = INK; g.lineWidth = 3 + r() * 1.5; g.strokeRect(x * 128, y * 128, 128, 128); } };
/** Le bord du quai : les pastilles qu'on sent sous le pied, et la ligne jaune. */
const edge = (g: Pen) => { g.fillStyle = '#3c383e'; g.fillRect(0, 0, 512, 256); g.fillStyle = '#f2b52c'; g.fillRect(0, 6, 512, 40); g.strokeStyle = INK; g.lineWidth = 5; g.strokeRect(-9, 6, 530, 40); for (let y = 0; y < 3; y++) for (let x = 0; x < 8; x++) { const cx = 32 + x * 64, cy = 96 + y * 58; g.fillStyle = INK; g.beginPath(); g.ellipse(cx + 3, cy + 5, 23, 21, 0, 0, 7); g.fill(); g.fillStyle = '#b9b2ac'; g.beginPath(); g.ellipse(cx, cy, 21, 19, 0, 0, 7); g.fill(); g.fillStyle = '#eee7dc'; g.beginPath(); g.ellipse(cx - 5, cy - 5, 9, 7, 0, 0, 7); g.fill(); } };
/** Le mur d'en face : des lattes, et des chevrons qui filent. */
const ribs = (g: Pen) => {
  const sky = g.createLinearGradient(0, 0, 0, 512); sky.addColorStop(0, '#2b1216'); sky.addColorStop(0.34, '#853019'); sky.addColorStop(0.66, '#762a18'); sky.addColorStop(1, '#260f13'); g.fillStyle = sky; g.fillRect(0, 0, 1024, 512);
  for (let x = 0; x < 1024; x += 16) { g.fillStyle = '#2c100ea8'; g.fillRect(x, 0, 5, 512); g.fillStyle = '#ff9a5222'; g.fillRect(x + 7, 0, 3, 512); }
  const top = 176, high = 130; g.fillStyle = '#8a3219'; g.fillRect(0, top, 1024, high);
  for (let i = -1; i < 9; i++) { const x = i * 128; for (const [off, fill] of [[0, '#4c1814'], [34, '#c9581f'], [64, '#651f14']] as const) shape(g, [[x + off, top], [x + off + 26, top], [x + off + 72, top + high / 2], [x + off + 26, top + high], [x + off, top + high], [x + off + 46, top + high / 2]], fill, 3); }
  g.strokeStyle = INK; g.lineWidth = 6; g.strokeRect(-9, top, 1042, high); g.fillStyle = '#1c0e10'; g.fillRect(0, 440, 1024, 72); hatch(g, 0, 380, 1024, 64, 12, 0.7); hatch(g, 0, 0, 1024, 50, 11, 0.8);
};
/** Le plafond noir et ses anneaux de lumière. */
const rings = (g: Pen) => {
  g.fillStyle = '#17131a'; g.fillRect(0, 0, 512, 512); hatch(g, 0, 0, 512, 512, 22, 0.5);
  const disc = (r: number, fill: string, line = 0, dy = 0) => { g.beginPath(); g.arc(256, 256 + dy, r * 0.78, 0, 7); g.fillStyle = fill; g.fill(); if (line) { g.lineWidth = line; g.strokeStyle = INK; g.stroke(); } };
  disc(236, '#8f2a18', 8); disc(224, '#c94a1c'); disc(188, '#2a1a1e', 6); disc(176, LIGHT); disc(148, '#4d1c16', 6); disc(140, '#c9441b', 0); disc(120, '#dd5620', 0, 14);
  g.save(); g.beginPath(); g.arc(256, 256, 109, 0, 7); g.clip(); g.fillStyle = '#8e2b16'; g.beginPath(); g.arc(256, 205, 117, Math.PI, 0); g.arc(256, 233, 123, 0, Math.PI, true); g.fill(); hatch(g, 116, 116, 280, 80, 13, 0.6); g.restore();
};
/** Quatre sièges en plastique sur leur tube. */
const seats = (g: Pen) => {
  const tube = (...p: number[][]) => { for (const [fat, color] of [[17, INK], [10, '#9c98a0'], [3, '#f3f0ea']] as const) { g.lineWidth = fat; g.strokeStyle = color; g.lineCap = g.lineJoin = 'round'; g.beginPath(); p.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x, y)); g.stroke(); } };
  tube([40, 196], [728, 196]); for (const x of [110, 658]) tube([x, 196], [x, 240], [x - 46, 246], [x + 46, 246]);
  for (let i = 0; i < 4; i++) { const x = 30 + i * 182, w = 160; g.lineJoin = 'round';
    g.beginPath(); g.moveTo(x + 22, 168); g.quadraticCurveTo(x + 2, 60, x + 24, 26); g.quadraticCurveTo(x + w / 2, 4, x + w - 24, 26); g.quadraticCurveTo(x + w - 2, 60, x + w - 22, 168); g.closePath(); g.fillStyle = ORANGE; g.fill(); g.save(); g.clip(); g.fillStyle = '#a83414'; g.fillRect(x + w * 0.68, 0, w, 200); hatch(g, x + w * 0.52, 0, w * 0.3, 200, 10, 0.6); g.fillStyle = '#ffb276'; g.beginPath(); g.ellipse(x + 46, 60, 9, 34, 0.15, 0, 7); g.fill(); g.restore(); g.lineWidth = 7; g.strokeStyle = INK; g.stroke();
    g.beginPath(); g.moveTo(x + 10, 150); g.quadraticCurveTo(x + w / 2, 132, x + w - 10, 150); g.quadraticCurveTo(x + w + 4, 190, x + w - 22, 198); g.quadraticCurveTo(x + w / 2, 208, x + 22, 198); g.quadraticCurveTo(x - 4, 190, x + 10, 150); g.fillStyle = HOT; g.fill(); g.lineWidth = 7; g.stroke(); g.fillStyle = '#ffd9a8'; g.beginPath(); g.ellipse(x + w * 0.4, 160, 42, 6, -0.04, 0, 7); g.fill(); g.fillStyle = '#a83414'; g.fillRect(x + 28, 186, w - 56, 8); }
};
/** Un poteau d'acier brossé, avec son manchon. */
const post = (g: Pen) => { const bar = (x: number, w: number, y: number, h: number) => { const s = g.createLinearGradient(x, 0, x + w, 0); s.addColorStop(0, '#4b464f'); s.addColorStop(0.2, '#d9d4d2'); s.addColorStop(0.34, '#f7f3ec'); s.addColorStop(0.5, '#8d878d'); s.addColorStop(0.85, '#39343d'); s.addColorStop(1, '#a04a2a'); g.fillStyle = s; g.fillRect(x, y, w, h); g.lineWidth = 6; g.strokeStyle = INK; g.strokeRect(x, y, w, h); }; bar(44, 40, -10, 1050); bar(14, 100, 250, 150); hatch(g, 62, 400, 22, 40, 7, 0.9); g.strokeRect(14, 282, 100, 1); g.strokeRect(14, 366, 100, 1); bar(30, 68, 990, 40); };
/** Une rame : le nez à droite, orange, puis la tôle et les fenêtres éclairées. */
const train = (g: Pen, nose: boolean) => {
  g.fillStyle = '#a7a2a3'; g.fillRect(0, 40, 1024, 400); for (let y = 268; y < 400; y += 14) { g.fillStyle = '#6e696e'; g.fillRect(0, y, 1024, 5); } g.fillStyle = '#d4cfca'; g.fillRect(0, 40, 1024, 26); g.fillStyle = ORANGE; g.fillRect(0, 232, 1024, 26); g.fillStyle = '#1b161b'; g.fillRect(0, 440, 1024, 72);
  for (let i = 0; i < 4; i++) { const x = 46 + i * 244; for (const [dx, w, door] of [[0, 128, 0], [146, 74, 1]] as const) { if (door) { g.fillStyle = '#8b8589'; g.fillRect(x + dx, 78, w, 362); g.lineWidth = 6; g.strokeStyle = INK; g.strokeRect(x + dx, 78, w, 362); g.strokeRect(x + dx + w / 2, 78, 0.5, 362); } g.fillStyle = '#ffdf9a'; g.fillRect(x + dx + (door ? 9 : 0), 96, w - (door ? 18 : 0), 118); g.fillStyle = '#fff3cf'; shape(g, [[x + dx + 24, 96], [x + dx + 52, 96], [x + dx + 24, 214], [x + dx + 9, 214]], '#fff6dc'); g.fillStyle = '#b5622a'; g.fillRect(x + dx + (door ? 9 : 0), 190, w - (door ? 18 : 0), 24); g.lineWidth = 7; g.strokeStyle = INK; g.strokeRect(x + dx + (door ? 9 : 0), 96, w - (door ? 18 : 0), 118); } }
  g.lineWidth = 8; g.strokeStyle = INK; g.strokeRect(-9, 40, 1042, 400); hatch(g, 0, 400, 1024, 40, 10, 0.8);
  if (nose) { g.clearRect(840, 0, 184, 512); shape(g, [[820, 40], [930, 40], [984, 130], [1000, 300], [1000, 440], [820, 440]], ORANGE, 8); shape(g, [[850, 84], [920, 84], [964, 150], [970, 226], [850, 226]], '#1d1a22', 7); shape(g, [[866, 96], [892, 96], [872, 214], [862, 214]], '#5d6672'); g.fillStyle = LIGHT; g.beginPath(); g.ellipse(968, 326, 16, 20, 0, 0, 7); g.fill(); g.lineWidth = 6; g.stroke(); hatch(g, 824, 340, 110, 98, 11, 0.7); g.fillStyle = '#1b161b'; g.fillRect(820, 440, 180, 72); }
};
/** Ce que le sol ciré renvoie des anneaux. */
const shine = (g: Pen) => { for (const [r, a] of [[240, 0.1], [180, 0.16], [110, 0.2]]) { g.fillStyle = `rgb(255 150 80 / ${a})`; g.beginPath(); g.ellipse(256, 128, r, r * 0.42, 0, 0, 7); g.fill(); } g.fillStyle = '#fff3da40'; for (let i = 0; i < 9; i++) g.fillRect(96 + i * 36, 84 + (i % 3) * 22, 52, 5); };

export const buildStage = () => {
  const group = new Group(), mats: MeshBasicMaterial[] = [];
  const put = (w: number, h: number, map: CanvasTexture, [x, y, z]: [number, number, number], clear = false, times?: [number, number]) => { if (times) { map.wrapS = map.wrapT = RepeatWrapping; map.repeat.set(...times); } const m = new MeshBasicMaterial({ map, transparent: clear }); mats.push(m); const mesh = new Mesh(new PlaneGeometry(w, h), m); mesh.position.set(x, y, z); group.add(mesh); return mesh; };
  const lie = (m: Mesh) => { m.rotation.x = -Math.PI / 2; return m; };
  const EDGE = -3.3, WALL = -6.4, WIDE = 32;
  lie(put(WIDE, 12, paper(1024, 1024, tiles), [0, 0, EDGE + 6], false, [6.4, 2.4]));
  lie(put(WIDE, 0.9, paper(512, 256, edge), [0, 0.001, EDGE + 0.45], false, [16, 1]));
  put(WIDE + 8, 4.6, paper(1024, 512, ribs), [0, 1.1, WALL], false, [5, 1]);
  const roof = put(WIDE + 8, 4, paper(512, 512, rings), [0, 2.72 + Math.sin(0.42) * 2, WALL + Math.cos(0.42) * 2], false, [10, 1]); roof.rotation.x = Math.PI / 2 - 0.42; (roof.material as MeshBasicMaterial).side = DoubleSide;
  const glow = paper(512, 256, shine), bench = paper(768, 256, seats), steel = paper(128, 1024, post);
  for (let i = -3; i <= 3; i++) { lie(put(3.4, 1.5, glow, [i * 4, 0.002, -1.9], true)).renderOrder = -3; }
  for (const x of [-9.6, -2.6, 4.4, 11.4]) put(2.7, 0.9, bench, [x, 0.44, -2.15], true).renderOrder = -2;
  for (const x of [-6.1, 0.9, 7.9]) put(0.5, 4, steel, [x, 1.98, -2.2], true).renderOrder = -2;
  // le train : il arrive, attend, repart
  const metro = new Group(), car = paper(1024, 512, (g) => train(g, false)), head = paper(1024, 512, (g) => train(g, true));
  for (let i = 0; i < 4; i++) { const m = put(7.2, 3.1, i ? car : head, [-i * 7.1, 0.98, -4.5], true); m.renderOrder = -4; metro.add(m); } group.add(metro); metro.position.x = -40;
  let clock = 0; const soft = (k: number) => { k = Math.max(0, Math.min(1, k)); return k; };
  /** Un pas. Le premier train entre pendant la première manche ; ensuite, un toutes les quarante secondes. */
  const live = () => { clock = (clock + 1 / 60) % 40; const come = soft((clock - 7) / 5), go = soft((clock - 22) / 6); metro.position.x = -24 + 32 * (1 - (1 - come) ** 3) + 44 * go ** 3; metro.visible = clock > 7 && clock < 28; };
  live();
  const tint = new Color();
  return { group, live, reset: () => { clock = 0; live(); }, /** 0 : plein jour ; 1 : tout s'éteint derrière celui qui lance son coup final. */ dim: (k: number) => { tint.setRGB(1 - 0.84 * k, 1 - 0.88 * k, 1 - 0.8 * k); for (const m of mats) m.color.copy(tint); }, dispose: () => group.traverse((o) => { if (o instanceof Mesh) { o.geometry.dispose(); (o.material as MeshBasicMaterial).map?.dispose(); (o.material as MeshBasicMaterial).dispose(); } }) };
};
