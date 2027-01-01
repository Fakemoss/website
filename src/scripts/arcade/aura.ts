// L'aura : des fumerolles d'encre qui montent derrière lui, jamais devant. Plus son coup final est chargé, plus elles sont épaisses.
import { CanvasTexture, Color, Group, Mesh, MeshBasicMaterial, PlaneGeometry } from 'three';

const COUNT = 16;
/** Une fumerolle au pinceau : large en bas, qui se tord et finit en pointe. */
const wisp = (bend: number) => {
  const c = document.createElement('canvas'); c.width = 128; c.height = 256; const g = c.getContext('2d')!;
  for (const [fat, color] of [[1.16, '#7d64a8'], [1, '#120d18']] as const) {
    g.fillStyle = color; g.beginPath(); const left: [number, number][] = [], right: [number, number][] = [];
    for (let i = 0; i <= 22; i++) { const k = i / 22, x = 64 + Math.sin(k * 4.4 + bend) * 24 * k + Math.sin(k * 9 + bend * 2) * 5, half = (34 * Math.sin(Math.PI * Math.min(1, k * 0.86 + 0.16)) ** 0.9 * (1 - k * 0.72) + 3 * Math.sin(k * 21 + bend)) * fat * (1 - k ** 5); left.push([x - half, 244 - k * 232]); right.push([x + half, 244 - k * 232]); }
    [...left, ...right.reverse()].forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x, y)); g.closePath(); g.fill();
  }
  return new CanvasTexture(c);
};
export const buildAura = () => {
  const group = new Group(), maps = [0, 2.1, 4.2].map(wisp), sheet = new PlaneGeometry(0.5, 1), off = COUNT + 99;
  const all = Array.from({ length: COUNT }, (_, i) => { const m = new Mesh(sheet, new MeshBasicMaterial({ map: maps[i % 3], transparent: true, depthWrite: false, opacity: 0, color: new Color('#ffffff') })); m.visible = false; m.renderOrder = -1; group.add(m); return { m, t: off, long: 50, size: 1, drift: 0, flip: 1 }; });
  /** Un pas. `thick` : 0 à 1. */
  const live = (x: number, y: number, face: number, thick: number) => {
    for (const w of all) {
      w.t++;
      if (w.t > w.long) { w.m.visible = false; if (Math.random() > thick * 0.16) continue; w.t = 0; w.long = 44 + Math.random() * 26; w.size = (0.55 + Math.random() * 0.5) * (0.75 + thick * 0.55); w.drift = (Math.random() - 0.5) * 0.004; w.flip = Math.random() < 0.5 ? -1 : 1; w.m.position.set(x + (Math.random() * 1.15 - 0.72) * face, y + 0.1 + Math.random() * 1.2, -0.42 - Math.random() * 0.2); w.m.visible = true; }
      const k = w.t / w.long; w.m.position.y += 0.011; w.m.position.x += w.drift; w.m.scale.set(w.size * w.flip * (1 - k * 0.45), w.size * (0.7 + k * 0.7), 1); w.m.material.opacity = Math.min(1, k * 6) * (1 - k ** 2) * 0.86;
    }
  };
  return { group, live, clear: () => { for (const w of all) { w.t = off; w.m.visible = false; } }, dispose: () => { sheet.dispose(); for (const m of maps) m.dispose(); for (const w of all) w.m.material.dispose(); } };
};
