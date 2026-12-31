// « QUEER », au doigt et au sang, sur le grand miroir en face du lavabo. Il n'apparaît qu'avec l'Enfer, quand celui-ci atteint le miroir (`blood` dans room-hell.ts) ; avant, le miroir est propre. Les guides n'en parlent pas.
import { CanvasTexture, DoubleSide, type Group, LinearFilter, Mesh, MeshBasicMaterial, PlaneGeometry, SRGBColorSpace, SplineCurve, Vector2 } from 'three';
import { BLOCK } from './room-map';

type P = [number, number];
/** Chaque lettre en traits de doigt : largeur, puis points (y vers le haut, 1 pour une capitale). */
const LETTERS: Record<string, [number, P[][]]> = {
  Q: [0.84, [[[0.5, 1.02], [0.16, 0.86], [0.04, 0.46], [0.2, 0.06], [0.5, 0.02], [0.75, 0.3], [0.76, 0.72], [0.56, 0.99], [0.36, 1.03]], [[0.42, 0.36], [0.62, 0.14], [0.88, -0.17]]]],
  U: [0.76, [[[0.06, 1.03], [0.04, 0.5], [0.14, 0.1], [0.38, -0.01], [0.6, 0.16], [0.68, 0.55], [0.67, 1]]]],
  E: [0.62, [[[0.1, 1], [0.07, 0.5], [0.09, 0]], [[0.04, 0.99], [0.3, 1], [0.56, 1.05]], [[0.08, 0.53], [0.28, 0.54], [0.47, 0.58]], [[0.05, 0.02], [0.32, -0.01], [0.6, 0.04]]]],
  F: [0.64, [[[0.12, 1.04], [0.07, 0.52], [0.06, -0.03]], [[0.05, 1.01], [0.33, 0.98], [0.6, 0.99]], [[0.07, 0.5], [0.27, 0.49], [0.5, 0.52]], [[0.05, 0], [0.3, 0.03], [0.62, -0.03]]]],
  R: [0.78, [[[0.1, 1.02], [0.08, 0.5], [0.06, -0.06]], [[0.06, 0.98], [0.42, 1.04], [0.66, 0.82], [0.52, 0.56], [0.1, 0.48]], [[0.26, 0.48], [0.48, 0.24], [0.76, -0.1]]]]
};
const W = 800, H = 720, grit = (n: number) => { const v = Math.sin(n * 91.7 + 4.1) * 43758.5; return v - Math.floor(v); };

export const buildBlood = (group: Group) => {
  const board = Object.assign(document.createElement('canvas'), { width: W, height: H }), pen = board.getContext('2d')!, tall = 300, low = 372, word = ['Q', 'U', 'E', 'F', 'R'], gap = 0.1; // le deuxième E n'est pas le premier : c'est une main
  const unit = (W - 60) / word.reduce((sum, c) => sum + LETTERS[c][0] + gap, -gap); let x = 30, n = 0; const runs: { x: number; y: number; long: number; r: number }[] = [];
  pen.lineCap = 'round';
  const N = 170;
  word.forEach((c, i) => {
    const [wide, strokes] = LETTERS[c], drop = [6, -12, 9, -4, 13][i], size = tall * [1.03, 0.97, 1, 0.96, 1.04][i];
    for (const s of strokes) {
      const points = new SplineCurve(s.map(([a, b]) => new Vector2(a, b))).getPoints(N).map((p) => new Vector2(x + p.x * unit, low + drop - p.y * size)), seed = ++n * 7.3; // le doigt chargé au départ, presque sec à la fin
      points.forEach((p, k) => {
        const u = k / N, q = points[Math.min(N, k + 1)].clone().sub(points[Math.max(0, k - 1)]).normalize(), wet = 1 - 0.62 * u ** 1.6, half = 15.5 * (0.92 + 0.16 * Math.sin(k * 0.095 + seed)) * (1 - 0.22 * u);
        for (let f = -5; f <= 5; f++) { // les stries du doigt
          const at = f / 5, dry = grit(f * 3.1 + seed) * (0.4 + 0.75 * u); if (dry > 0.78 && Math.sin(k * 0.11 + f * 2.7 + seed) < dry - 0.55) continue;
          const edge = Math.abs(at) > 0.75; pen.fillStyle = `rgba(${edge ? '92,4,8' : f % 2 ? '176,10,16' : '146,6,12'},${(0.62 + 0.38 * wet) * (edge ? 0.8 : 1)})`; pen.beginPath(); pen.arc(p.x - q.y * at * half, p.y + q.x * at * half, 3.4 + 1.2 * wet, 0, 7); pen.fill();
        }
        if (k % 22 === 9 && grit(k + seed) > 0.42) runs.push({ x: p.x + (grit(k * 2 + seed) - 0.5) * 12, y: p.y + 9, long: (24 + 240 * grit(k * 5 + seed) ** 2.6) * (0.5 + 0.7 * wet), r: 2.3 + 2.4 * grit(k * 3 + seed) });
      });
      runs.push({ x: points[0].x, y: points[0].y + 8, long: 60 + 170 * grit(seed), r: 4.6 });
    }
    x += (wide + gap) * unit;
  });
  for (const { x: at, y, long, r } of runs) { // les coulures : elles hésitent, s'amincissent, et finissent en goutte
    const end = Math.min(H - 14, y + long); let a = at;
    for (let b = y; b < end; b += 1.5) { const u = (b - y) / (end - y); a += (grit(Math.floor(b / 9) + at) - 0.5) * 0.36; pen.fillStyle = `rgba(${u < 0.5 ? '150,7,13' : '124,5,10'},0.9)`; pen.beginPath(); pen.arc(a, b, r * (1 - 0.45 * u), 0, 7); pen.fill(); }
    pen.fillStyle = '#98070e'; pen.beginPath(); pen.ellipse(a, end, r * 1.05, r * 1.6, 0, 0, 7); pen.fill(); pen.fillStyle = 'rgba(214,60,56,0.55)'; pen.beginPath(); pen.arc(a - r * 0.3, end, r * 0.35, 0, 7); pen.fill();
  }
  for (let i = 0; i < 46; i++) { const r = 1 + 4.4 * grit(i + 9) ** 3; pen.fillStyle = `rgba(140,6,12,${0.55 + 0.4 * grit(i)})`; pen.beginPath(); pen.ellipse(W * grit(i * 3.7), 40 + 430 * grit(i * 5.3), r, r * (1 + grit(i * 2)), 0, 0, 7); pen.fill(); }
  const wide = BLOCK.right - BLOCK.left - 0.24, g = new PlaneGeometry(wide, (wide * H) / W);
  const m = new Mesh(g, new MeshBasicMaterial({ map: Object.assign(new CanvasTexture(board), { colorSpace: SRGBColorSpace, minFilter: LinearFilter, generateMipmaps: false }), transparent: true, depthWrite: false, side: DoubleSide }));
  m.name = 'blood'; m.position.set((BLOCK.left + BLOCK.right) / 2, 1.52, BLOCK.from - 0.0415); m.renderOrder = 1; group.add(m);
};
