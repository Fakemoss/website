// Les deux distributeurs gratuits, sur le mur nu entre la porte du club et le texte de l'œuvre, d'après deux vieux appareils en tôle émaillée blanche, rouillés : préservatifs (deux molettes, deux fentes) et protections périodiques (un tiroir). « Take » : un article sort et finit dans la poche. Les trois premiers ; les suivants tombent par terre et s'entassent juste dessous, jusqu'à ce que l'appareil soit vide. Les marques et les textes sont inventés.
import { BoxGeometry, BufferAttribute, BufferGeometry, CanvasTexture, CircleGeometry, Color, CylinderGeometry, DoubleSide, Group, Matrix4, Mesh, MeshBasicMaterial, PlaneGeometry, SRGBColorSpace, Shape, ShapeGeometry, TorusGeometry, Vector3 } from 'three';
import { EYE, ROOM } from './room-map';
import type { Body, Noise, Spot } from './room-tasks';
import { foil } from './room-traces';

type V = [number, number, number];
/** Combien on en garde, et combien il y en a en tout. */
const KEEP = 3, STOCK = 27;
/** Un article par terre : le combientième c'était, où, et comment il est tourné. Au-delà de `PILE` par tas, recommencer enlève les plus anciens. */
export interface Dropped { n: number; x: number; z: number; spin: number; lean: [number, number] }
const PILE = 48;
/** Le premier est un tampon, le seul qu'on puisse avoir ; puis des serviettes. Ceux qui tombent par terre alternent. */
const isTampon = (n: number) => !n || (n >= KEEP && n % 2 === 0);
/** Où ils sont le long du mur, leur bas, leur hauteur, leur largeur, leur profondeur, l'arrondi des arêtes. */
const CASES = { condoms: { mid: 1.23, low: 0.98, tall: 0.86, wide: 0.35, deep: 0.13, round: 0.008 }, period: { mid: 0.73, low: 0.93, tall: 0.94, wide: 0.33, deep: 0.13, round: 0.045 } };
/** On tourne ou on tire, l'article sort, puis quitte l'appareil : dans la poche, ou par terre, au même rythme. On peut alors en reprendre un. */
const TURN = 0.3, FALL = 0.53, NEXT = 0.73, POCKET = 0.5;
const soft = (x: number) => { const u = Math.max(0, Math.min(1, x)); return u * u * (3 - 2 * u); };

/** Les lettres, au trait, dans une case de 1 de haut. */
const STROKES: Record<string, [number, string]> = {
  A: [0.64, 'M0 1L.32 0L.64 1M.12 .66H.52'], C: [0.6, 'M.6 .2A.32 .36 0 0 0 0 .36V.64A.32 .36 0 0 0 .6 .8'], D: [0.62, 'M0 0H.26A.36 .36 0 0 1 .62 .36V.64A.36 .36 0 0 1 .26 1H0Z'], E: [0.56, 'M.56 0H0V1H.56M0 .48H.46'], F: [0.56, 'M.56 0H0V1M0 .48H.46'],
  G: [0.62, 'M.6 .2A.32 .36 0 0 0 0 .36V.64A.32 .36 0 0 0 .62 .72V.54H.34'], H: [0.6, 'M0 0V1M.6 0V1M0 .48H.6'], I: [0.02, 'M.01 0V1'], K: [0.6, 'M0 0V1M.58 0L0 .6M.2 .42L.6 1'], M: [0.72, 'M0 1V0L.36 .6L.72 0V1'], N: [0.6, 'M0 1V0L.6 1V0'], O: [0.62, 'M0 .3A.31 .3 0 0 1 .62 .3V.7A.31 .3 0 0 1 0 .7Z'],
  P: [0.58, 'M0 1V0H.32A.27 .27 0 0 1 .32 .54H0'], R: [0.6, 'M0 1V0H.32A.26 .26 0 0 1 .32 .52H0M.3 .52L.6 1'], S: [0.58, 'M.56 .17A.29 .22 0 0 0 .29 0A.27 .24 0 0 0 .29 .49A.28 .255 0 0 1 .29 1A.29 .22 0 0 1 0 .83'], T: [0.62, 'M0 0H.62M.31 0V1'], U: [0.6, 'M0 0V.7A.3 .3 0 0 0 .6 .7V0'], W: [0.84, 'M0 0L.21 1L.42 .25L.63 1L.84 0'], Y: [0.6, 'M0 0L.3 .5L.6 0M.3 .5V1'],
  '0': [0.62, 'M0 .3A.31 .3 0 0 1 .62 .3V.7A.31 .3 0 0 1 0 .7Z'], '¢': [0.5, 'M.48 .42A.24 .24 0 1 0 .48 .74M.26 .14V1']
};
/** Écrit au centre de (`x`, `y`), en mètres ; `high` : hauteur, `heavy` : graisse, `lean` : penché. */
const write = (pen: CanvasRenderingContext2D, text: string, x: number, y: number, high: number, ink: string, heavy = 0.16, lean = 0, gap = 0.3) => {
  const wide = [...text].reduce((sum, c) => sum + (c === ' ' ? 0.35 : STROKES[c][0]) + gap, -gap);
  pen.save(); pen.translate(x, y - high / 2); pen.scale(high, high); pen.transform(1, 0, -lean, 1, lean / 2 - wide / 2, 0); pen.strokeStyle = ink; pen.lineWidth = heavy; pen.lineCap = pen.lineJoin = 'round';
  for (const c of text) { if (c !== ' ') pen.stroke(new Path2D(STROKES[c][1])); pen.translate((c === ' ' ? 0.35 : STROKES[c][0]) + gap, 0); }
  pen.restore();
};

/** La tôle dépliée, côtés compris : l'émail, la rouille, puis ce qui est imprimé dessus. L'origine est en haut, au milieu de la face. */
const PX = 400;
const enamel = (across: number, tall: number, rust: number, print: (pen: CanvasRenderingContext2D) => void) => {
  const board = Object.assign(document.createElement('canvas'), { width: Math.round(across * PX), height: Math.round(tall * PX) }), pen = board.getContext('2d')!;
  let seed = 7 + rust * 100; const some = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  pen.scale(PX, PX); pen.translate(across / 2, 0); pen.fillStyle = '#d6d5c9'; pen.fillRect(-across / 2, 0, across, tall);
  const smear = (x: number, y: number, w: number, h: number, ink: string, force: number) => { pen.save(); pen.translate(x, y); pen.scale(w, h); const g = pen.createRadialGradient(0, 0, 0, 0, 0, 1); g.addColorStop(0, `rgba(${ink},${force})`); g.addColorStop(0.6, `rgba(${ink},${force * 0.55})`); g.addColorStop(1, `rgba(${ink},0)`); pen.fillStyle = g; pen.fillRect(-1, -1, 2, 2); pen.restore(); };
  for (let i = 0; i < 26 * rust; i++) smear((some() - 0.5) * across, some() * tall, 0.02 + some() * 0.05, 0.05 + some() * 0.16, '150,120,72', 0.1 + some() * 0.16); // jauni
  for (let i = 0; i < 44 * rust; i++) { // les coulures
    const x = (some() - 0.5) * across, y = some() < 0.6 ? 0 : some() * tall * 0.7, long = 0.05 + some() * 0.3; const g = pen.createLinearGradient(0, y, 0, y + long); g.addColorStop(0, `rgba(122,74,34,${0.16 + some() * 0.3})`); g.addColorStop(1, 'rgba(122,74,34,0)'); pen.fillStyle = g; pen.fillRect(x, y, 0.003 + some() * 0.007, long);
  }
  print(pen);
  for (let i = 0; i < 260 * rust; i++) { const y = tall * (1 - some() ** 1.8), r = 0.0012 + some() ** 4 * 0.007; pen.fillStyle = some() < 0.5 ? '#5a2f17' : '#7c4a25'; pen.globalAlpha = 0.5 + some() * 0.5; pen.beginPath(); pen.ellipse((some() - 0.5) * across, y, r, r * (1 + some()), 0, 0, 7); pen.fill(); }
  pen.globalAlpha = 1;
  for (const [y, side] of [[0, 1], [tall, -1]]) for (let i = 0; i < 46; i++) { const x = (i / 45 - 0.5) * across, h = (0.003 + some() ** 3 * 0.035) * (0.5 + rust); smear(x, y + side * h * 0.3, 0.012, h, '104,56,26', 0.85); } // les bords mangés
  return Object.assign(new CanvasTexture(board), { colorSpace: SRGBColorSpace, anisotropy: 4 });
};
const box = (pen: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number, fill?: string, line?: string, thick = 0.003) => { pen.beginPath(); pen.roundRect(x - w / 2, y - h / 2, w, h, r); if (fill) { pen.fillStyle = fill; pen.fill(); } if (line) { pen.strokeStyle = line; pen.lineWidth = thick; pen.stroke(); } };
/** Du texte trop petit pour être lu. */
const fine = (pen: CanvasRenderingContext2D, x: number, y: number, w: number, rows: number, ink: string) => { pen.fillStyle = ink; for (let i = 0; i < rows; i++) pen.fillRect(x - (w * (0.94 - ((i * 3) % 4) * 0.09)) / 2, y + i * 0.0085, w * (0.94 - ((i * 3) % 4) * 0.09), 0.003); };
const NAVY = '#232c72', CREAM = '#ece2bd';
const PRINT = {
  condoms: (pen: CanvasRenderingContext2D) => {
    pen.fillStyle = 'rgba(70,72,62,.55)'; pen.fillRect(-0.175, 0.562, 0.35, 0.004); // le pli de la porte
    box(pen, 0, 0.19, 0.3, 0.128, 0.064, CREAM, NAVY, 0.004); box(pen, 0, 0.19, 0.282, 0.11, 0.055, undefined, NAVY, 0.0022);
    write(pen, 'FREE', 0, 0.165, 0.032, NAVY, 0.17); write(pen, 'CONDOMS', 0, 0.215, 0.038, NAVY, 0.25, 0.18, 0.32);
    // deux petites affiches
    box(pen, -0.078, 0.385, 0.138, 0.2, 0.004, '#17171a', '#c9c3a8'); write(pen, 'ONE', -0.078, 0.318, 0.028, '#e2c32c', 0.22); write(pen, 'NIGHT', -0.078, 0.358, 0.028, '#e2c32c', 0.22, 0, 0.26);
    for (const [r, a] of [[0.036, 0.9], [0.026, 0.6], [0.014, 1]]) { pen.strokeStyle = `rgba(226,195,44,${a})`; pen.lineWidth = 0.004; pen.beginPath(); pen.arc(-0.078, 0.428, r, 0, 7); pen.stroke(); }
    box(pen, 0.078, 0.385, 0.138, 0.2, 0.004, '#a3182a', '#c9c3a8'); write(pen, 'STAY', 0.078, 0.318, 0.026, '#f4ead2', 0.2); write(pen, 'SAFE', 0.078, 0.45, 0.03, '#17171a', 0.24);
    pen.fillStyle = '#17171a'; pen.beginPath(); pen.arc(0.078, 0.385, 0.034, 0, 7); pen.fill(); pen.fillStyle = '#a3182a'; pen.beginPath(); pen.arc(0.093, 0.377, 0.03, 0, 7); pen.fill(); // un croissant de lune
    box(pen, 0, 0.745, 0.16, 0.066, 0.004, CREAM, '#8b7f58', 0.002); write(pen, '0¢', 0, 0.732, 0.026, NAVY, 0.2); fine(pen, 0, 0.754, 0.13, 3, 'rgba(60,58,48,.6)');
    for (const s of [-1, 1]) { box(pen, s * 0.082, 0.812, 0.108, 0.03, 0.015, '#0b0c0b', '#8d9089'); box(pen, s * 0.082, 0.642, 0.088, 0.092, 0.04, '#5b5f58'); }
  },
  period: (pen: CanvasRenderingContext2D) => {
    pen.fillStyle = 'rgba(48,40,30,.8)'; pen.fillRect(-0.3, 0.062, 0.6, 0.003); // le couvercle
    // embouti : l'ombre, le reflet, puis le bleu
    write(pen, 'FREE', 0.002, 0.224, 0.07, 'rgba(70,64,50,.75)', 0.3, 0, 0.42); write(pen, 'FREE', -0.0015, 0.2185, 0.07, '#f3f2e8', 0.29, 0, 0.42); write(pen, 'FREE', 0, 0.221, 0.07, NAVY, 0.2, 0, 0.42);
    write(pen, 'PERIOD', 0, 0.296, 0.03, '#4a3a2a', 0.17, 0, 0.42); write(pen, 'PRODUCTS', 0, 0.341, 0.03, '#4a3a2a', 0.17, 0, 0.36);
    write(pen, '0¢', 0.065, 0.478, 0.042, NAVY, 0.22, 0.15); box(pen, 0.118, 0.478, 0.007, 0.05, 0.003, '#12110e', '#a09c8c', 0.002);
    box(pen, 0, 0.6, 0.262, 0.09, 0.002, NAVY); write(pen, 'TAKE WHAT', 0, 0.582, 0.024, '#ece9da', 0.19, 0, 0.34); write(pen, 'YOU NEED', 0, 0.62, 0.024, '#ece9da', 0.19, 0, 0.34);
    box(pen, 0, 0.71, 0.27, 0.075, 0.002, '#5c6468', '#3c2718', 0.004); pen.fillStyle = 'rgba(20,24,26,.35)'; pen.fillRect(-0.133, 0.674, 0.266, 0.02); // la vitre grise
    box(pen, 0, 0.81, 0.276, 0.112, 0.002, '#0c0d0c'); // derrière le tiroir
  }
};

/** Un petit objet peint, éclairé d'en haut. */
const plain = new MeshBasicMaterial({ vertexColors: true, side: DoubleSide });
const solid = (into: Group, geometry: BufferGeometry, tint: string) => { const { position: p, normal: k } = geometry.attributes, t = new Color(tint), c: number[] = []; for (let i = 0; i < p.count; i++) { const l = 0.62 + 0.3 * k.getY(i) + 0.25 * k.getZ(i); c.push(t.r * l, t.g * l * 1.03, t.b * l); } geometry.setAttribute('color', new BufferAttribute(new Float32Array(c), 3)); into.add(new Mesh(geometry, plain)); };
/** Un tampon dans son papier, couché le long de x. */
export const tampon = () => {
  const g = new Group(); solid(g, new CylinderGeometry(0.0125, 0.0125, 0.1, 10).rotateZ(Math.PI / 2), '#f6f2e8'); solid(g, new CylinderGeometry(0.0129, 0.0129, 0.022, 10).rotateZ(Math.PI / 2).translate(0.012, 0, 0), '#4f8fb5');
  for (const s of [-1, 1]) solid(g, new CylinderGeometry(0.0135, 0.008, 0.012, 10).rotateZ(s * Math.PI / 2).translate(s * 0.054, 0, 0), '#e4ddcd'); return g;
};

export const buildDispensers = (group: Group, light: (at: V, normal: V) => V) => {
  const self = {
    noise: (() => {}) as (what: Noise, loud?: number) => void,
    spots: (me: Body): Spot[] => me.z > 1.96 ? [] : all.flatMap((one) => one.spots()),
    live: (dt: number, me: Body, calm: boolean) => { for (const one of all) one.live(dt, me, calm); },
    /** Ce qu'on a en poche. */
    pocket: { condom: 0, tampon: 0, pad: 0 },
    get taken() { return all.map((one) => one.taken); },
    /** Ce qui traîne sous chaque appareil, et le remettre quand on recommence. */
    get dropped() { return all.map((one) => one.dropped); },
    litter: (before: Dropped[][]) => before.forEach((heap, i) => all[i].litter(heap)),
    get heaps() { return all.map((one) => one.heap); }
  };

  const build = (kind: keyof typeof CASES) => {
    const { mid, low, tall, wide, deep, round } = CASES[kind], rubber = kind === 'condoms', top = low + tall, face = deep;
    // x : vers la droite quand on lui fait face ; y : la hauteur ; z : vers la pièce
    const holder = new Group(), basis = new Matrix4().makeBasis(new Vector3(0, 0, -1), new Vector3(0, 1, 0), new Vector3(-1, 0, 0)).setPosition(ROOM.width, 0, mid);
    holder.matrixAutoUpdate = false; holder.matrix.copy(basis); group.add(holder);
    /** Éclaire une forme comme la salle ; `off` : là où elle sera posée. */
    const lay = (g: BufferGeometry, tint: string, lift = 0.1, off: V = [0, 0, 0]) => {
      const { position: p, normal: n } = g.attributes, c: number[] = [], t = new Color(tint);
      for (let i = 0; i < p.count; i++) { const l = light([ROOM.width - p.getZ(i) - off[2], p.getY(i) + off[1], mid - p.getX(i) - off[0]], [-n.getZ(i), n.getY(i), -n.getX(i)]); c.push(t.r * (lift + l[0]), t.g * (lift + l[1]), t.b * (lift + l[2])); }
      g.setAttribute('color', new BufferAttribute(new Float32Array(c), 3)); return g;
    };
    const add = (g: BufferGeometry, tint: string, lift?: number, into: Group = holder, off?: V) => { const m = new Mesh(lay(g, tint, lift, off), plain); into.add(m); return m; };

    // --- Le coffre : le tour d'un seul tenant, aux arêtes arrondies, et le dessus ---
    const half = wide / 2, turn: [number, number, number, number][] = [[-half, 0, -1, 0], [-half, face - round, -1, 0]];
    for (let i = 1; i < 6; i++) { const a = (i / 6) * Math.PI / 2; turn.push([-half + round - Math.cos(a) * round, face - round + Math.sin(a) * round, -Math.cos(a), Math.sin(a)]); }
    for (const x of [-1, -0.5, 0, 0.5, 1]) turn.push([x * (half - round), face, 0, 1]);
    for (let i = 5; i > 0; i--) { const a = (i / 6) * Math.PI / 2; turn.push([half - round + Math.cos(a) * round, face - round + Math.sin(a) * round, Math.cos(a), Math.sin(a)]); }
    turn.push([half, face - round, 1, 0], [half, 0, 1, 0]);
    const along = [0]; for (let i = 1; i < turn.length; i++) along.push(along[i - 1] + Math.hypot(turn[i][0] - turn[i - 1][0], turn[i][1] - turn[i - 1][1]));
    const across = along[along.length - 1], ROWS = 8, shell = new BufferGeometry();
    { const p: number[] = [], n: number[] = [], uv: number[] = [], index: number[] = [], w = turn.length;
      for (let j = 0; j <= ROWS; j++) turn.forEach(([x, z, nx, nz], i) => { p.push(x, low + (tall * j) / ROWS, z); n.push(nx, 0, nz); uv.push(along[i] / across, j / ROWS); if (j && i) { const a = (j - 1) * w + i; index.push(a - 1, a, a + w - 1, a, a + w, a + w - 1); } });
      shell.setAttribute('position', new BufferAttribute(new Float32Array(p), 3)); shell.setAttribute('normal', new BufferAttribute(new Float32Array(n), 3)); shell.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2)); shell.setIndex(index); }
    holder.add(new Mesh(lay(shell, '#ffffff', 0.05), new MeshBasicMaterial({ map: enamel(across, tall, rubber ? 0.4 : 1, PRINT[kind]), vertexColors: true, side: DoubleSide })));
    const lid = new Shape(); turn.forEach(([x, z], i) => { if (i) lid.lineTo(x, -z); else lid.moveTo(x, -z); });
    for (const y of [top, low]) add(new ShapeGeometry(lid).rotateX(-Math.PI / 2).translate(0, y, 0), y === top ? '#b9ab8c' : '#4a3a28');

    // --- La serrure ---
    const lock = rubber ? top - 0.075 : top - 0.13, big = rubber ? 0.012 : 0.021;
    add(new CylinderGeometry(big * 1.35, big * 1.35, 0.005, 16).rotateX(Math.PI / 2).translate(0, lock, face + 0.0025), '#9aa09a'); add(new CylinderGeometry(big, big, 0.014, 14).rotateX(Math.PI / 2).translate(0, lock, face + 0.007), rubber ? '#6b716c' : '#1b1c1b'); add(new PlaneGeometry(0.003, big * 1.1).translate(0, lock, face + 0.0145), '#060606', 0.02);

    // --- Ce qu'on tourne : deux molettes ; ou ce qu'on tire : un tiroir ---
    const dials: Group[] = [], drawer = new Group(), tray = top - 0.81;
    if (rubber) {
      for (const s of [-1, 1]) { // les deux attaches, et une molette au-dessus de chaque fente
        add(new BoxGeometry(0.01, 0.055, 0.016).translate(s * 0.163, top - 0.56, face + 0.006), '#8b8d83');
        const at: V = [s * 0.082, top - 0.645, face], dial = new Group(); dial.position.set(...at); holder.add(dial); dials.push(dial);
        add(new CylinderGeometry(0.031, 0.034, 0.01, 18).rotateX(Math.PI / 2).translate(0, 0, 0.005), '#7f8681', 0.1, dial, at); add(new BoxGeometry(0.017, 0.066, 0.02).translate(0, 0, 0.018), '#c3c9c4', 0.1, dial, at);
      }
      add(new BoxGeometry(wide - 0.03, 0.009, 0.006).translate(0, top - 0.56, face + 0.003), '#c9c7ba');
    } else {
      const at: V = [0, tray, face]; drawer.position.set(...at); holder.add(drawer);
      add(new BoxGeometry(0.262, 0.1, 0.006).translate(0, 0, 0.004), '#cbc8b8', 0.05, drawer, at); add(new CircleGeometry(0.0105, 14).translate(0, 0.004, 0.0075), '#050505', 0.02, drawer, at);
      for (const [x, y, r] of [[-0.11, -0.03, 0.007], [0.1, 0.02, 0.006], [0.115, -0.036, 0.009], [-0.05, -0.041, 0.005], [0.03, 0.036, 0.004], [-0.118, 0.034, 0.005]]) add(new CircleGeometry(r, 7).translate(x, y, 0.0073), '#6b3a1c', 0.1, drawer, at); // piqué de rouille
      add(new PlaneGeometry(0.25, 0.11).rotateX(-Math.PI / 2).translate(0, -0.005, -0.055), '#55595a', 0.1, drawer, at); for (const s of [-1, 1]) add(new PlaneGeometry(0.11, 0.075).rotateY(Math.PI / 2).translate(s * 0.125, -0.006, -0.055), '#6f7472', 0.1, drawer, at);
    }

    // --- L'article : un étui carré avec le rond en relief, ou un tampon dans son papier et une serviette pliée ---
    const wrapper = foil(-1);
    const article = (n: number) => {
      const g = !rubber && isTampon(n) ? tampon() : new Group();
      if (rubber) { // les mêmes que ceux qui traînent dans la cabine, encore fermés
        solid(g, new BoxGeometry(0.076, 0.076, 0.004), '#191a1e'); solid(g, new TorusGeometry(0.023, 0.0035, 6, 18).translate(0, 0, 0.001), '#2b2d33');
        for (const z of [0.0048, -0.0048]) { const g2 = new PlaneGeometry(0.078, 0.078), c = new Float32Array(12).fill(1.15); g2.setAttribute('color', new BufferAttribute(c, 3)); if (z < 0) g2.rotateY(Math.PI); g.add(new Mesh(g2.translate(0, 0, z), wrapper)); }
      }
      else if (!isTampon(n)) { solid(g, new BoxGeometry(0.095, 0.075, 0.014), '#b9a2d8'); solid(g, new BoxGeometry(0.096, 0.004, 0.0145).translate(0, 0.008, 0), '#8f74b8'); solid(g, new BoxGeometry(0.02, 0.03, 0.0155).translate(0, 0.008, 0), '#f6f2e8'); }
      g.visible = false; g.scale.setScalar(1.15); g.rotation.order = 'YXZ'; holder.add(g); return g;
    };
    // --- Le tas : chacun se pose sur ceux d'avant, là où il tombe ---
    const heap: { x: number; y: number; z: number; thick: number }[] = [], falling: { item: Group; t: number; from: V; to: V; spin: number; lean: [number, number]; long: number; hop: number; landed: boolean; n: number }[] = [];
    let seed = rubber ? 0 : 500; const some = () => { const v = Math.sin(++seed * 12.9898) * 43758.5453; return v - Math.floor(v); };
    const under = lay(new CircleGeometry(1, 20).rotateX(-Math.PI / 2), '#000000'), dark: number[] = []; for (let i = 0; i < under.attributes.position.count; i++) dark.push(0, 0, 0, i ? 0 : 0.55);
    under.setAttribute('color', new BufferAttribute(new Float32Array(dark), 4)); // l'ombre du tas, qui grandit avec lui
    const shadow = new Mesh(under, new MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false })); shadow.position.set(0, 0.004, face + 0.14); shadow.visible = false; holder.add(shadow);
    const drop = (item: Group, n: number) => {
      const thick = thickness(n);
      // plusieurs endroits possibles : il glisse vers le plus bas
      const spot = Array.from({ length: 4 }, () => { const a = some() * 7, r = (rubber ? 0.12 : 0.15) * some() ** 0.7, x = Math.cos(a) * r * 1.2, z = face + 0.14 + Math.sin(a) * r * 0.85; return { x, z, y: rest(x, z) }; }).sort((a, b) => a.y - b.y)[0], { x, y, z } = spot;
      heap.push({ x, y, z, thick });
      const hop = rubber ? 0 : 0.9, from: V = [item.position.x, item.position.y, item.position.z], fall = from[1] - y, long = (hop + Math.sqrt(hop * hop + 19.6 * fall)) / 9.8, tip = y ? 0.35 : 0;
      falling.push({ item, t: 0, from, to: [x, y + thick / 2 + 0.002, z], spin: (some() - 0.5) * 5, lean: [(some() - 0.5) * tip, (some() - 0.5) * tip], long, hop, landed: false, n });
    };
    const thickness = (n: number) => rubber ? 0.0075 : isTampon(n) ? 0.03 : 0.018, rest = (x: number, z: number) => Math.max(0, ...heap.filter((h) => Math.hypot(h.x - x, h.z - z) < 0.065).map((h) => h.y + h.thick)), shade = () => { shadow.visible = true; shadow.scale.setScalar(0.1 + 0.13 * Math.min(1, heap.length / 8)); };

    let taken = 0, t = -1, no = -1, dropped = false, item: Group | undefined;
    const going: { item: Group; t: number; from: Vector3; lean: number }[] = [], pocket = new Vector3(), inverse = basis.clone().invert();
    return {
      get taken() { return taken; },
      get heap() { return heap; },
      get dropped(): Dropped[] { return falling.map(({ n, to: [x, , z], spin, lean }) => ({ n, x, z, spin, lean })).slice(-PILE); },
      /** Le tas d'avant, reposé dans l'ordre : ceux du dessus descendent si les plus anciens sont partis. */
      litter: (before: Dropped[]) => {
        for (const { n, x, z, spin, lean } of before) {
          const item = article(n), thick = thickness(n), y = rest(x, z), to: V = [x, y + thick / 2 + 0.002, z]; heap.push({ x, y, z, thick }); item.visible = true; item.position.set(...to); item.rotation.set(-Math.PI / 2 + lean[0], spin, lean[1]);
          falling.push({ item, n, t: 99, from: to, to, spin, lean, long: 0, hop: 0, landed: true });
        }
        seed += before.length * 9; if (before.length) shade(); // les suivants ne retombent pas aux mêmes endroits
      },
      spots: (): Spot[] => [{ word: 'take', x: ROOM.width - 0.1, z: mid, act: () => {
        if (no >= 0 || t >= 0) return;
        if (taken >= STOCK) { no = 0; self.noise('rattle', 0.14); return; }
        item = article(taken); t = 0; taken++; dropped = false; self.noise('lock', 0.3);
      } }],
      live: (dt: number, me: Body, calm: boolean) => {
        for (const g of going) { // dans la poche, sous le regard
          if (g.t > POCKET) continue;
          g.t += dt; const k = calm ? 1 : soft(g.t / POCKET);
          pocket.set(me.x + Math.sin(me.turn) * 0.2, EYE - 0.42, me.z + Math.cos(me.turn) * 0.2).applyMatrix4(inverse); g.item.position.lerpVectors(g.from, pocket, k); g.item.position.y += Math.sin(Math.PI * k) * 0.13; g.item.rotation.x = g.lean * (1 - k);
          if (g.t > POCKET || calm) { g.t = 9; holder.remove(g.item); }
        }
        for (const f of falling) {
          if (f.t > f.long + 0.35) continue;
          f.t += dt; const u = calm ? 1 : Math.min(1, f.t / f.long), v = f.t - f.long, e = 1 - (1 - u) ** 2;
          if (calm) f.t = 99;
          f.item.position.set(f.from[0] + (f.to[0] - f.from[0]) * e, u < 1 ? f.from[1] + f.hop * f.t - 4.9 * f.t * f.t : f.to[1] + (calm || v > 0.2 ? 0 : 0.028 * Math.sin((v / 0.2) * Math.PI)), f.from[2] + (f.to[2] - f.from[2]) * e);
          f.item.rotation.set(-Math.PI / 2 + f.lean[0] - (1 - u) * u * 7, f.spin * e, f.lean[1]);
          if (u >= 1 && !f.landed) { f.landed = true; shade(); f.item.position.y = calm ? f.to[1] : f.item.position.y; self.noise('tap', 0.14); }
          if (v > 0.35) f.item.position.set(...f.to);
        }
        if (no >= 0) { // il est vide
          no += dt; const shake = calm || no > 0.7 ? 0 : Math.sin(no * 34) * Math.exp(-no * 7);
          if (rubber) dials[STOCK % 2].rotation.z = -0.16 * shake; else drawer.position.z = face + 0.006 * Math.abs(shake);
          if (no > 0.7) no = -1;
        }
        if (t < 0 || !item) return;
        const before = t, s = (taken - 1) % 2; t += dt;
        const u = calm ? 1 : soft((t - TURN) / (FALL - TURN));
        if (t > TURN && !dropped) { dropped = true; self.noise('tap', 0.35); }
        if (rubber) { // un demi-tour, et l'étui glisse hors de la fente
          dials[s].rotation.z = calm ? 0 : -Math.PI * soft(t / TURN);
          if (before < FALL) { item.visible = t > TURN; item.position.set((s * 2 - 1) * 0.082, top - 0.812 - 0.012 * u, face - 0.05 + 0.078 * u); item.rotation.set(-1.5 + 0.4 * u, 0, 0); }
        } else { // le tiroir s'ouvre, puis se referme
          drawer.position.z = face + 0.12 * (calm ? (t < FALL + 0.1 ? 1 : 0) : soft(t / TURN) * (1 - soft((t - FALL) / (NEXT - FALL))));
          if (before < FALL) { item.visible = true; item.position.set(0, tray + 0.024, face + 0.055 - (t < TURN && !calm ? 0.12 * (1 - soft(t / TURN)) : 0)); item.rotation.set(-1.5, 0, 0.12 * ((taken % 3) - 1)); }
        }
        if (before < FALL && t >= FALL) { if (taken > KEEP) drop(item, taken - 1); else { self.pocket[rubber ? 'condom' : isTampon(taken - 1) ? 'tampon' : 'pad']++; going.push({ item, t: 0, from: item.position.clone(), lean: item.rotation.x }); self.noise('paper', 0.15); } }
        if (t > NEXT) { t = -1; drawer.position.z = face; }
      }
    };
  };
  const all = [build('condoms'), build('period')];
  return self;
};
export type Dispensers = ReturnType<typeof buildDispensers>;
