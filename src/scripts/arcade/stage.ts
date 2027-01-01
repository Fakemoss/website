// Le décor d'essai : un sous-sol carrelé, des piliers, une lumière derrière. Dessiné à l'encre sur des toiles, posé loin derrière les combattants.
import { CanvasTexture, Color, Group, Mesh, MeshBasicMaterial, PlaneGeometry, RepeatWrapping, SRGBColorSpace } from 'three';

const paper = (w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d')!); const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.anisotropy = 8; return t; };
const dice = (s: number) => () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
export const buildStage = () => {
  const group = new Group(), r = dice(41), INK = '#130e16', mats: MeshBasicMaterial[] = [];
  const hatch = (g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, gap: number, a = 0.5) => { g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.globalAlpha = a; g.strokeStyle = INK; g.lineWidth = 2; for (let k = -h; k < w; k += gap) { g.beginPath(); g.moveTo(x + k, y + h); g.lineTo(x + k + h, y); g.stroke(); } g.restore(); };
  const put = (w: number, h: number, map: CanvasTexture, clear = false) => { const m = new MeshBasicMaterial({ map, transparent: clear }); mats.push(m); const mesh = new Mesh(new PlaneGeometry(w, h), m); group.add(mesh); return mesh; };
  const floor = put(30, 18, paper(1024, 1024, (g) => {
    g.fillStyle = '#6d7f74'; g.fillRect(0, 0, 1024, 1024);
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { const v = r(); g.fillStyle = v < 0.24 ? '#596a63' : v > 0.84 ? '#84947f' : '#6d7f74'; g.fillRect(x * 128, y * 128, 128, 128); if (v < 0.2) hatch(g, x * 128, y * 128, 128, 128, 13, 0.4); g.strokeStyle = INK; g.lineWidth = 3 + r() * 2.5; g.strokeRect(x * 128, y * 128, 128, 128); if (r() < 0.24) { g.lineWidth = 2; g.beginPath(); let [a, b] = [x * 128 + r() * 128, y * 128]; g.moveTo(a, b); for (let i = 0; i < 4; i++) { a += (r() - 0.5) * 50; b += 32; g.lineTo(a, b); } g.stroke(); } }
  }));
  floor.rotation.x = -Math.PI / 2; floor.position.z = 0.6; const map = (floor.material as MeshBasicMaterial).map!; map.wrapS = map.wrapT = RepeatWrapping; map.repeat.set(5, 3);
  const wall = put(34, 8.5, paper(2048, 512, (g) => {
    const sky = g.createLinearGradient(0, 0, 0, 512); sky.addColorStop(0, '#191428'); sky.addColorStop(0.55, '#4b2f57'); sky.addColorStop(1, '#c4684a'); g.fillStyle = sky; g.fillRect(0, 0, 2048, 512);
    g.fillStyle = '#f0b25e'; g.beginPath(); g.arc(1024, 400, 150, 0, 7); g.fill();
    for (let i = 0; i < 15; i++) { const x = i * 146 - 20; g.fillStyle = '#241b30'; g.fillRect(x, 60, 62, 452); g.fillStyle = '#3a2b45'; g.fillRect(x + 6, 60, 18, 452); hatch(g, x + 24, 60, 38, 452, 9, 0.9); g.strokeStyle = INK; g.lineWidth = 5; g.strokeRect(x, 60, 62, 452); g.fillStyle = '#2d2138'; g.fillRect(x - 12, 40, 86, 26); g.strokeRect(x - 12, 40, 86, 26); }
    g.fillStyle = '#1a1324'; g.fillRect(0, 0, 2048, 44); hatch(g, 0, 0, 2048, 44, 12, 0.8);
  })); wall.position.set(0, 4.1, -8.4);
  const front = paper(1024, 512, (g) => { // des lavabos en rang, plus près
    for (let i = 0; i < 4; i++) { const x = i * 256 + 48; g.fillStyle = '#9fb0a2'; g.strokeStyle = INK; g.lineWidth = 6; g.beginPath(); g.moveTo(x, 290); g.lineTo(x + 160, 290); g.lineTo(x + 130, 360); g.lineTo(x + 30, 360); g.closePath(); g.fill(); g.save(); g.clip(); hatch(g, x, 320, 160, 50, 9, 0.8); g.restore(); g.stroke(); g.fillStyle = '#6e7f78'; g.fillRect(x + 62, 360, 36, 152); g.strokeRect(x + 62, 360, 36, 152); g.fillStyle = '#35474a'; g.fillRect(x + 20, 90, 120, 150); g.fillStyle = '#7f9c9b'; g.beginPath(); g.moveTo(x + 30, 200); g.lineTo(x + 90, 96); g.lineTo(x + 116, 96); g.lineTo(x + 40, 232); g.fill(); g.strokeRect(x + 20, 90, 120, 150); }
  }); front.wrapS = RepeatWrapping; front.repeat.set(2, 1);
  const row = put(20, 3, front, true); row.position.set(0, 1.5, -5.6);
  const tint = new Color();
  return { group, /** 0 : plein jour ; 1 : tout s'éteint derrière celui qui lance son coup final. */ dim: (k: number) => { tint.setRGB(1 - 0.86 * k, 1 - 0.9 * k, 1 - 0.74 * k); for (const m of mats) m.color.copy(tint); }, dispose: () => group.traverse((o) => { if (o instanceof Mesh) { o.geometry.dispose(); (o.material as MeshBasicMaterial).map?.dispose(); (o.material as MeshBasicMaterial).dispose(); } }) };
};
