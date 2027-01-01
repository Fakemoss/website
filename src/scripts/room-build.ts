// Construit les toilettes à partir du plan (room-map.ts) : murs, cabines, urinoirs, tuyaux, et leur lumière calculée une fois.
import { AdditiveBlending, BufferAttribute, BufferGeometry, CanvasTexture, CircleGeometry, Color, CylinderGeometry, DoubleSide, Group, LatheGeometry, Matrix4, Mesh, MeshBasicMaterial, NearestFilter, PlaneGeometry, Quaternion, RepeatWrapping, SRGBColorSpace, SphereGeometry, Sprite, SpriteMaterial, TorusGeometry, Vector2, Vector3, BoxGeometry } from 'three';
import { type Altar, buildAltar } from './room-altar';
import { GUEST } from './room-guest';
import { type Place, buildTasks } from './room-tasks';
import { buildKiss } from './room-kiss';
import { buildFavour } from './room-favour';
import { buildSick, type Dregs } from './room-sick';
import { buildBalloon } from './room-balloon';
import { type Glass, buildClub } from './room-club';
import { buildBlood } from './room-blood';
import { buildFinale } from './room-finale';
import { buildHell, infect } from './room-hell';
import { buildTraces } from './room-traces';
import { type Butler, buildButler } from './room-butler';
import { buildPapers } from './room-papers';
import { buildDrive } from './room-drive';
import { type Key, PORTRAIT, buildKey } from './room-key';
import { buildDispensers } from './room-dispenser';
import { buildMaxhete } from './room-maxhete';
import { buildConsole } from './room-console';
import { AISLE, BASIN, BLOCK, CLUB, COLD, CURTAIN, EYE, GAP, LOW, NOTE, NOTICE, ROOM, ROW, SECRET, SPEAKERS, START, STUB, TAPS } from './room-map';
import type { Luck } from './room-luck';

export interface Wall { x0: number; x1: number; z0: number; z1: number }
type V = [number, number, number];
/** Une porte de cabine. Libre : elle tourne autour de (x, z), de 0 (fermée) à 1 (ouverte). Sans `turn`, elle est verrouillée ; `ajar` l'entrouvre à la fin des tâches, sauf si elle est occupée (`taken`). `bolt` : le verrou qu'on a mis. `later` : elle ne s'ouvre plus tant que le reste n'est pas fait. `hush` : verrouillée jusqu'à ce qu'on la débloque ; elle dit « Locked » (celle des cigarettes), ou rien si elle est occupée ou brûlée. `mute` : plus personne derrière ; devant elle, on ne propose rien, pas même la porte d'à côté. `flat` : celle du fond des urinoirs, fermée le long de x, elle s'ouvre vers +z. */
export interface Door { x: number; z: number; width: number; out: number; along: number; mid: number; z0: number; z1: number; open: number; goal: number; turn?: (open: number) => void; ajar?: (open: number) => void; taken?: boolean; bolt?: boolean; wait?: boolean; later?: boolean; slam?: boolean; hush?: boolean; mute?: boolean; flat?: boolean; leaf?: Mesh }
/** Le téléphone posé près du papier : `gone` passe à vrai quand on a pris la ligne. `held` : on le prend en main ; `grip` : 0 sur l'étagère, 1 devant les yeux ; `hidden` : l'écran dessiné l'a remplacé.
 *  `view` : la hauteur des yeux, le champ, puis la taille et le décalage de l'écran dessiné, en parts de l'image. `landed` : il vient de se reposer. */
export interface Phone { grip: number; hidden?: boolean; view?: { eye: number; fov: number; tall: number; low: number }; landed?: () => void; /** Il est tombé dans la cuvette, ou il y tombe ; `plunged` : il touche l'eau. */ sunk?: boolean; plunged?: () => void; x: number; z: number; z0: number; z1: number; out: number; front: number; gone: boolean; free?: boolean; held?: boolean }
/** Une cuvette ou un urinoir dont la chasse marche. `brief` : elle ne coule que quelques secondes. `shy` : elle ne dit pas encore qu'on peut la tirer. `stain` : teinte l'eau, de 0 à 1. `taken` : quelqu'un y est, elle ne coule plus. */
export interface Bowl { /** Derrière une porte : on l'entend à peine. */ faint?: boolean; taken?: boolean; brief?: boolean; shy?: boolean; x: number; z: number; z0: number; z1: number; out: number; front: number; stain?: (much: number) => void; swirl: (progress: number, time: number) => void }
interface Solid extends Wall { y0: number; y1: number }

/** Morceaux de l'image des textures : x, y, largeur, hauteur, puis taille en mètres quand le motif se répète. */
const TEXTURES = {
  brick: [0, 0, 128, 128, 1.7], door: [128, 0, 64, 128], portrait: [192, 0, 64, 128], curtain: [256, 0, 64, 128], club: [320, 0, 64, 128], care: [384, 0, 64, 96], poster: [448, 0, 64, 86],
  ceiling: [0, 128, 128, 128, 2.4], duct: [128, 128, 64, 32, 0.6], mesh: [192, 128, 32, 32, 0.12], steel: [224, 128, 32, 32, 0.8], plain: [256, 128, 32, 32, 1], glass: [288, 128, 32, 32], plan: [320, 128, 32, 32], drain: [352, 128, 32, 32], floor: [0, 256, 256, 256, 4.6], guest: [256, 224, 104, 268], tag: [0, 512, 300, 172], horned: [360, 160, 112, 214], notice: [0, 688, 132, 168], note: [140, 688, 76, 98], phone: [224, 688, 128, 64], line: [224, 760, 112, 28], beer: [360, 688, 128, 96]
} as const;
type Texture = keyof typeof TEXTURES;

const GREEN = '#2f8458', DARK = '#1d5b3b', WHITE = '#e9ece4', BLACK = '#1c1d1f', BLUE = '#27598f', CREAM = '#cfd0be';
/** Lumières : position, couleur, force. Vert-jaune côté urinoirs, plus froid dans le couloir, rouge venant du CLUB. */
const LIGHTS: { at: V; color: V; power: number }[] = [
  ...[1.7, 4.8, 7.8].map((z) => ({ at: [4.9, 3.6, z] as V, color: [0.84, 1.06, 1.05] as V, power: 3.4 })),
  ...[5, 7.3].map((z) => ({ at: [1, 3.6, z] as V, color: [1.06, 1.06, 0.78] as V, power: 2.8 })),
  { at: [1.6, 3.6, 1.7], color: [1.04, 1.04, 0.86], power: 2.8 },
  ...[3.6, 7.2].map((z) => ({ at: [7, 3.6, z] as V, color: [0.86, 1.05, 1.02] as V, power: 2 })),
  { at: [5.1, 1.1, 0.25], color: [1.5, 0.3, 0.36], power: 0.9 },
  { at: [4.9, 1, 9.3], color: [0.8, 0.3, 1.2], power: 0.5 }
];

/** `drives` : la clé USB est là (son fichier existe). */
export function buildRoom(image: HTMLImageElement, drives: boolean, luck: Luck) {
  const solids: Solid[] = [], walls: Wall[] = [], doors: Door[] = [];
  let phone: Phone | undefined, mess: Place | undefined, seat: Place | undefined, visit: Place | undefined, guarded: Place | undefined, guest: { x: number; z: number; out: number; wall: Wall } | undefined, feet: { x: number; z: number; out: number } | undefined;
  const basins: Bowl[] = [], stalls: Bowl[] = [], /** Les cuvettes sans chasse : on peut seulement y vomir, et ça y reste. */ dry: Bowl[] = [];
  const parts = new Map<Texture, { p: number[]; n: number[]; uv: number[]; c: number[] }>();
  const part = (t: Texture) => parts.get(t) ?? parts.set(t, { p: [], n: [], uv: [], c: [] }).get(t)!;
  const rgb = (hex: string) => { const c = new Color(hex); return [c.r, c.g, c.b]; };

  /** Un panneau : `at` est le coin en bas à gauche pour qui le regarde. `size` fixe les morceaux, donc la finesse de l'ombre. */
  const quad = (t: Texture, at: V, u: V, v: V, n: V, tint = '#ffffff', shift: [number, number] = [0, 0]) => {
    const { p, n: ns, uv, c } = part(t), scale = TEXTURES[t][4], [lu, lv] = [Math.hypot(...u), Math.hypot(...v)], color = rgb(tint);
    const [nu, nv] = [Math.max(1, Math.ceil(lu / 0.4)), Math.max(1, Math.ceil(lv / 0.4))];
    const corner = (i: number, j: number) => {
      const [a, b] = [i / nu, j / nv];
      p.push(at[0] + u[0] * a + v[0] * b, at[1] + u[1] * a + v[1] * b, at[2] + u[2] * a + v[2] * b);
      ns.push(...n); c.push(...color);
      uv.push(...(scale ? [(a * lu + shift[0]) / scale, (b * lv + shift[1]) / scale] : [a, b]));
    };
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { corner(i, j); corner(i + 1, j); corner(i + 1, j + 1); corner(i, j); corner(i + 1, j + 1); corner(i, j + 1); }
  };
  /** Panneau debout qui regarde vers (nx, nz), centré en (x, z). */
  const panel = (t: Texture, x: number, z: number, nx: number, nz: number, w: number, y0: number, y1: number, tint?: string) => {
    const r: V = [-nz * w, 0, nx * w]; // la droite de qui le regarde
    quad(t, [x - r[0] / 2, y0, z - r[2] / 2], r, [0, y1 - y0, 0], [nx, 0, nz], tint, [(r[0] ? -nz * x : nx * z) - w / 2 + 20, y0]);
  };
  const box = (t: Texture, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, { tint, solid = false, shade = true }: { tint?: string; solid?: boolean; shade?: boolean } = {}) => {
    const [x, z] = [(x0 + x1) / 2, (z0 + z1) / 2];
    panel(t, x, z0, 0, -1, x1 - x0, y0, y1, tint); panel(t, x, z1, 0, 1, x1 - x0, y0, y1, tint);
    panel(t, x0, z, -1, 0, z1 - z0, y0, y1, tint); panel(t, x1, z, 1, 0, z1 - z0, y0, y1, tint);
    quad(t, [x0, y1, z0], [x1 - x0, 0, 0], [0, 0, z1 - z0], [0, 1, 0], tint, [x0, z0]);
    if (y0 > 0) quad(t, [x0, y0, z0], [x1 - x0, 0, 0], [0, 0, z1 - z0], [0, -1, 0], tint, [x0, z0]);
    if (shade) solids.push({ x0, x1, y0, y1, z0, z1 });
    if (solid) walls.push({ x0, x1, z0, z1 });
  };
  const shape = (t: Texture, g: BufferGeometry, matrix: Matrix4, tint: string) => {
    const flat = (g.index ? g.toNonIndexed() : g).applyMatrix4(matrix), out = part(t), color = rgb(tint);
    out.p.push(...flat.attributes.position.array); out.n.push(...flat.attributes.normal.array); out.uv.push(...flat.attributes.uv.array);
    for (let i = 0; i < flat.attributes.position.count; i++) out.c.push(...color);
  };
  const move = (x: number, y: number, z: number, turn = 0) => new Matrix4().makeRotationY(turn).setPosition(x, y, z);
  /** Tuyau d'un point à l'autre. */
  const pipe = (from: V, to: V, r: number, tint: string) => {
    const [a, b] = [new Vector3(...from), new Vector3(...to)], d = b.clone().sub(a);
    const g = new CylinderGeometry(r, r, d.length(), 6, Math.ceil(d.length() / 0.8), true);
    const m = new Matrix4().makeTranslation(...a.clone().add(b).multiplyScalar(0.5).toArray());
    const up = new Vector3(0, 1, 0), dir = d.clone().normalize(), axis = up.clone().cross(dir);
    if (axis.lengthSq() > 1e-6) m.multiply(new Matrix4().makeRotationAxis(axis.normalize(), up.angleTo(dir)));
    shape('plain', g, m, tint);
  };
  const lathe = (points: [number, number][], sides = 10, from = 0, length = Math.PI * 2) => new LatheGeometry(points.map(([x, y]) => new Vector2(x, y)), sides, from, length);

  const { width: W, depth: D, height: H } = ROOM;

  // --- Sol, plafond, quatre murs ---
  quad('floor', [0, 0, 0], [W, 0, 0], [0, 0, D], [0, 1, 0]);
  quad('ceiling', [0, H, 0], [W, 0, 0], [0, 0, D], [0, -1, 0]);
  panel('brick', W / 2, 0, 0, 1, W, 0, H); panel('brick', (AISLE.right + W) / 2, D, 0, -1, W - AISLE.right, 0, H);
  panel('brick', 0, D / 2, 1, 0, D, 0, H); panel('brick', W, D / 2, -1, 0, D, 0, H);
  walls.push({ x0: -1, x1: 0.05, z0: AISLE.to, z1: COLD.to + 1 }, { x0: -1, x1: BLOCK.right, z0: COLD.to, z1: COLD.to + 1 }, { x0: -1, x1: 0, z0: -1, z1: D + 1 }, { x0: W, x1: W + 1, z0: -1, z1: D + 1 }, { x0: -1, x1: W + 1, z0: -1, z1: 0 }, { x0: AISLE.right, x1: W + 1, z0: D, z1: D + 1 });
  panel('tag', 0.012, 1.42, 1, 0, 2.6, 1.08, 2.42); // le graffiti derrière le lavabo
  quad('drain', [1, 0.004, 3], [0.22, 0, 0], [0, 0, 0.22], [0, 1, 0]);

  // --- Mur de l'entrée : la porte vers le club, la vitre rose, le séchoir ---
  const frame = (x: number, z: number, nz: number, w: number, h: number) => {
    for (const s of [-1, 1]) box('plain', x + s * (w / 2 + 0.04) - 0.05, x + s * (w / 2 + 0.04) + 0.05, 0, h + 0.09, Math.min(z, z + nz * 0.07), Math.max(z, z + nz * 0.07), { tint: DARK, shade: false });
    box('plain', x - w / 2, x + w / 2, h, h + 0.09, Math.min(z, z + nz * 0.07), Math.max(z, z + nz * 0.07), { tint: DARK, shade: false });
  };
  panel('club', CLUB.x, 0.02, 0, 1, CLUB.width, 0, 2.15); frame(CLUB.x, 0, 1, CLUB.width, 2.15);
  panel('glass', 1.5, 0.02, 0, 1, 1.3, 1.05, 2.05);
  for (const [x0, x1, y0, y1] of [[0.8, 0.85, 1, 2.1], [2.15, 2.2, 1, 2.1], [0.8, 2.2, 1, 1.05], [0.8, 2.2, 2.05, 2.1]]) box('plain', x0, x1, y0, y1, 0, 0.05, { tint: DARK, shade: false });
  box('steel', 3.1, 3.4, 1.15, 1.5, 0, 0.17, { shade: false });
  panel('plan', 4.2, 0.02, 0, 1, 0.36, 1.3, 1.72);
  box('plain', 3.75, 4.1, 0, 0.62, 0.08, 0.4, { tint: BLACK, solid: true });
  box('plain', 0.12, 0.5, 0.42, 0.47, 0.5, 2.7, { tint: '#3a4038', solid: true }); // le banc
  for (const z of [0.6, 1.55, 2.55]) box('plain', 0.18, 0.44, 0, 0.42, z, z + 0.06, { tint: '#2b302a', shade: false });

  /** Les verres de bière oubliés : où ils sont posés, et vers où regarde l'étiquette. */
  const glasses: Glass[] = [], beer = (place: string, glass: Glass) => { if (luck.beers.includes(place)) glasses.push(glass); };
  beer('dryer', { shaky: true, at: [3.24, 1.5, 0.09], to: [0.15, 1] }); beer('bench', { at: [0.33, 0.47, 2.5], to: [1, -0.2] });
  beer('mirror', { at: [3.5, 0, BLOCK.from - 0.1], to: [0.2, -1] }); // par terre, au pied de la glace
  beer('back', { at: [4.1, 0, ROOM.depth - 0.09], to: [0.15, -1] }); // et au pied du mur du fond, à côté du rideau
  // --- Lavabo rond en inox et ses savons ---
  const { x: bx, z: bz, radius: R } = BASIN;
  shape('steel', lathe([[0.3, 0], [0.16, 0.12], [0.13, 0.55], [0.3, 0.72], [R, 0.84], [R, 0.93], [R - 0.05, 0.93], [R - 0.12, 0.82], [0.12, 0.76], [0.1, 1.02], [0.17, 1.06], [0.17, 1.12], [0, 1.13]], 16), move(bx, 0, bz), '#ffffff');
  for (const a of TAPS.map((t) => t - 0.7)) { shape('plain', lathe([[0.035, 0], [0.035, 0.15], [0.012, 0.17], [0.012, 0.21], [0, 0.21]], 6), move(bx + Math.sin(a) * 0.09, 1.12, bz + Math.cos(a) * 0.09), WHITE); pipe([bx, 1.06, bz], [bx + Math.sin(a + 0.7) * 0.32, 1.06, bz + Math.cos(a + 0.7) * 0.32], 0.018, '#b9beb8'); }
  walls.push({ x0: bx - R * 0.8, x1: bx + R * 0.8, z0: bz - R * 0.8, z1: bz + R * 0.8 });
  solids.push({ x0: bx - R * 0.7, x1: bx + R * 0.7, y0: 0.74, y1: 0.9, z0: bz - R * 0.7, z1: bz + R * 0.7 });

  // --- Pilier et muret, avant les urinoirs ---
  box('brick', 0, 0.3, 0, H, STUB.z - 0.5, STUB.z - 0.12, { solid: true });
  box('brick', STUB.left, STUB.right, 0, LOW, STUB.z - STUB.thick / 2, STUB.z + STUB.thick / 2, { solid: true });

  // --- Une cabine : façade vers (nx), porte, cuvette au fond ---
  let visited = 0; // les cabines où l'on entre, dans l'ordre : le papier n'est jamais posé au même endroit
  const dregs: Dregs[] = [], stale = (place: string, glass: Dregs) => { if (luck.dregs.includes(place)) dregs.push(glass); };
  stale('bench', { at: [0.31, 0, 0.34], to: [0.6, 0.8], z: [0, 1.5] }); // par terre, au bout du banc
  stale('post', { at: [ROW.left - 0.065, 0, ROW.from + 0.95], to: [-1, 0.2], z: [ROW.from - 0.3, ROW.from + 2.2] }); // dans le couloir, entre deux portes
  const cabin = (front: number, back: number, z0: number, z1: number, free: boolean, open: boolean, hinge: 'near' | 'far', flush: boolean, taken: boolean, stood: boolean, sprayed: boolean, sat: boolean, plain: boolean, kiss: boolean, called: boolean) => {
    const nx = Math.sign(front - back), mid = (z0 + z1) / 2, w = z1 - z0 - 0.18, wall = (a: number, b: number) => [Math.min(a, b), Math.max(a, b)] as const;
    const [f0, f1] = wall(front, front - nx * 0.06), [i0, i1] = wall(front, back);
    for (const z of [z0, z1 - 0.09]) box('plain', f0, f1, 0, LOW, z, z + 0.09, { tint: GREEN, solid: true });
    box('plain', f0, f1, LOW - 0.12, LOW, z0, z1, { tint: GREEN });
    const door: Door = { x: front - nx * 0.02, z: hinge === 'near' ? z0 + 0.09 : z1 - 0.09, width: w, out: nx, along: hinge === 'near' ? 1 : -1, mid, z0, z1, open: open ? 1 : 0, goal: open ? 1 : 0 };
    doors.push(door);
    if (free) {
      door.turn = () => {}; // la porte elle-même est dessinée plus bas, une fois la lumière connue
      // la cuvette suspendue, la plaque, l'étagère
      const wx = back + nx * 0.02;
      panel('brick', wx, mid, nx, 0, z1 - z0, 0, LOW);
      if (sprayed) mess = { front, back, out: nx, mid, z0, z1 };
      if (called) { visit = { front, back, out: nx, mid, z0, z1 }; door.hush = true; }
      if (stood) { door.taken = door.hush = true; guarded = { front, back, out: nx, mid, z0, z1 }; feet = { x: front - nx * 0.13, z: mid, out: nx }; }
      if (sat) seat = { front, back, out: nx, mid, z0, z1 };
      if (!taken) box('plain', ...wall(back, back + nx * 0.2), 0, 1.05, z0 + 0.03, z1 - 0.03, { tint: GREEN, solid: true });
      const from = taken ? back : back + nx * 0.2, at = from + nx * 0.22; // sans étagère, la cuvette est contre le mur
      shape('plain', lathe([[0.06, 0], [0.13, 0.1], [0.18, 0.24], [0.19, 0.29], [0.13, 0.29], [0.1, 0.18], [0, 0.14]], 10), move(at, 0.17, mid).multiply(new Matrix4().makeScale(1.25, 1, 1)), WHITE);
      box('plain', ...wall(from, from + nx * 0.05), 0.3, 0.46, mid - 0.16, mid + 0.16, { tint: WHITE, shade: false });
      panel('plain', from + nx * 0.005, mid, nx, 0, 0.24, taken ? 1.02 : 0.82, taken ? 1.18 : 0.98, '#c9cec8');
      walls.push({ ...(([x0, x1]) => ({ x0, x1 }))(wall(back, from + nx * 0.46)), z0: mid - 0.2, z1: mid + 0.2 });
      // la brosse, par terre à côté de la cuvette
      const bx = from + nx * 0.13, bz = z0 + 0.16;
      if (!sprayed) { shape('plain', new CylinderGeometry(0.055, 0.048, 0.15, 9, 1), move(bx, 0.075, bz), WHITE); pipe([bx, 0.14, bz], [bx, 0.43, bz], 0.011, WHITE); }
      /** Un rouleau de papier, debout ou couché ; `y` est ce sur quoi il est posé. */
      const roll = (x: number, y: number, z: number, lying = 0) => shape('plain', new CylinderGeometry(0.055, 0.055, 0.1, 10, 1), lying ? new Matrix4().makeTranslation(x, y + 0.055, z).multiply(new Matrix4().makeRotationY(lying)).multiply(new Matrix4().makeRotationX(Math.PI / 2)) : move(x, y + 0.05, z), '#f2f1ea');
      if (!flush && !sat) dry.push({ x: at, z: mid, z0, z1, out: nx, front, swirl: () => {} });
      if (taken) {
        // tout près de la porte, pour qu'on l'aperçoive du couloir ; tant qu'elle est ouverte, on n'entre pas
        const wall = { x0: front - 0.05, x1: front + 0.05, z0, z1 };
        guest = { x: back + nx * 1.06, z: mid - 0.02, out: nx, wall }; walls.push(wall);
        // le couvercle relevé et le rouleau posé par terre
        shape('plain', new CylinderGeometry(0.19, 0.19, 0.02, 12, 1), new Matrix4().makeTranslation(back + nx * 0.06, 0.68, mid).multiply(new Matrix4().makeRotationZ(Math.PI / 2 - nx * 0.12)).multiply(new Matrix4().makeScale(1.25, 1, 1)), WHITE);
        roll(back + nx * 0.75, 0, z1 - 0.13);
        return;
      }
      if (flush || sat) basins.push({ x: at, z: mid, z0, z1, out: nx, front, swirl: () => {} });
      // sur l'étagère : la poubelle ; au mur, le distributeur
      box('plain', ...wall(back + nx * 0.04, back + nx * 0.17), 1.05, 1.27, z1 - 0.26, z1 - 0.1, { tint: '#3c423e', shade: false });
      const shelf = back + nx * 0.1, first = plain || kiss || called || stood ? 0 : visited++ % 5, place = front === BLOCK.right ? (flush ? 0 : -1) : z0 < ROW.from + 1.5 ? 1 : plain ? 2 : sat ? 3 : -1, turn = place < 0 ? first : luck.rolls[place];
      if (flush) stale('shelf', { at: [shelf, 1.05, z0 + 0.22], to: [nx, 0.2], z: [z0, z1] }); // le verre aux mégots, à côté de la cuvette
      if (kiss) walls.push({ x0: Math.min(front, back), x1: Math.max(front, back), z0, z1 }); // il n'y a plus de place
      if (plain) beer('shelf2', { at: [shelf, 1.05, z0 + 0.2], to: [nx, 0.25], z: [z0, z1] }); // une bière oubliée
      if (turn === 0 && !stood) roll(back + nx * 0.5, 0, z1 - 0.15, 0.5); // tombé par terre
      else if (turn === 1) { roll(shelf, 1.05, z0 + 0.17); phone = { x: back + nx * 0.115, z: mid - 0.015, z0, z1, out: nx, front, gone: false, grip: 0 }; }
      else if (turn === 2) { roll(shelf, 1.05, mid - 0.06); roll(shelf, 1.15, mid - 0.055); } // deux, empilés
      else if (turn === 3) { if (!sprayed) roll(shelf, 1.05, mid + 0.03, 1.2); } // couché ; dans la cabine à saccager, il est à part (room-tasks.ts)
      else roll(back + nx * 0.36, 0, z1 - 0.14); // debout, par terre
      shape('plain', new CylinderGeometry(0.12, 0.12, 0.1, 12, 1), new Matrix4().makeTranslation(back + nx * 0.62, 0.95, z0 + 0.08).multiply(new Matrix4().makeRotationX(Math.PI / 2)), '#cfd6d2');
    } else {
      solids.push({ x0: f0, x1: f1, y0: GAP, y1: LOW, z0, z1 });
      walls.push({ x0: i0, x1: i1, z0, z1 });
    }
  };
  const cabins = (front: number, back: number, from: number, to: number, count: number, { free, open, flush, guest: taken, feet: stood, acab: sprayed, sit: sat, plain: ordinary = -1, kiss: lovers = -1, visit: next = -1 }: { free: number[]; open: number[]; flush: number; guest: number; feet: number; acab: number; sit: number; plain?: number; kiss?: number; visit?: number }, hinge: 'near' | 'far') => {
    const step = (to - from) / count, [x0, x1] = [Math.min(front, back), Math.max(front, back)];
    for (let i = 0; i <= count; i++) box('plain', x0, x1, i === 0 || i === count ? 0 : GAP, LOW, from + i * step - 0.025, from + i * step + 0.025, { tint: GREEN, solid: true });
    for (let i = 0; i < count; i++) cabin(front, back, from + i * step, from + (i + 1) * step, free.includes(i), open.includes(i), i === 0 ? hinge : 'far', i === flush, i === taken, i === stood, i === sprayed, i === sat, i === ordinary, i === lovers, i === next); // sur le dessin, seule la première porte s'ouvre vers l'entrée
  };
  cabins(BLOCK.right, BLOCK.left + 0.1, BLOCK.from + 0.05, BLOCK.to, BLOCK.cabins, { ...BLOCK, open: BLOCK.open.filter((i) => i > 0 || luck.open.includes('b0')) }, 'near');
  cabins(ROW.left, ROW.right, ROW.from, ROW.to, ROW.cabins, { ...ROW, open: [...[1, 2, 4].filter((i) => luck.open.includes(`r${i}`)), ROW.sit] }, 'far');
  panel('notice', NOTICE.x, NOTICE.z, 0, -1, NOTICE.width, NOTICE.low, NOTICE.high);
  box('brick', BLOCK.left, BLOCK.left + 0.1, 0, LOW, BLOCK.from + 0.05, BLOCK.to, { solid: true });
  // la face vers le lavabo : le miroir est posé dessus dans room.ts
  box('plain', BLOCK.left, BLOCK.right, 0, LOW, BLOCK.from, BLOCK.from + 0.05, { tint: GREEN, solid: true });
  panel('care', BLOCK.right - 0.32, BLOCK.from - 0.03, 0, -1, 0.46, 0.85, 1.55);
  for (const [x, y, w] of [[2.45, 1.62, 0.17], [2.95, 1.7, 0.22]]) shape('plain', new CylinderGeometry(w, w, 0.02, 14), new Matrix4().makeTranslation(x, y, BLOCK.from - 0.03).multiply(new Matrix4().makeRotationX(Math.PI / 2)).multiply(new Matrix4().makeScale(1, 1, 1.35)), '#173f2b');

  // sur la porte d'à côté, le même portrait
  if (BLOCK.guest > 0) panel('poster', BLOCK.right - 0.02, BLOCK.from + 0.05 + ((BLOCK.to - BLOCK.from - 0.05) / BLOCK.cabins) * (BLOCK.guest - 0.5), 1, 0, 0.34, 1.3, 1.76);

  // --- Bout du bloc et de l'allée : la porte au portrait ---
  { // percé pour la porte
    const [a, b] = [PORTRAIT.x - PORTRAIT.width / 2, PORTRAIT.x + PORTRAIT.width / 2], [n, f] = [AISLE.to, AISLE.to + 0.12], end = AISLE.right + 0.1;
    box('brick', AISLE.left, a, 0, H, n, f, { shade: false }); box('brick', b, end, 0, H, n, f, { shade: false }); box('brick', a, b, PORTRAIT.height, H, n, f, { shade: false });
    solids.push({ x0: AISLE.left, x1: end, y0: 0, y1: H, z0: n, z1: f }); walls.push({ x0: AISLE.left, x1: a, z0: n, z1: f }, { x0: b, x1: end, z0: n, z1: f });
  }
  walls.push({ x0: AISLE.right, x1: BLOCK.right, z0: AISLE.to, z1: COLD.to }, { x0: COLD.left, x1: COLD.left + 0.33, z0: COLD.from + 1.25, z1: COLD.to }, { x0: COLD.right - 0.42, x1: COLD.right, z0: COLD.from + 0.85, z1: COLD.to }); // le mur, puis l'étagère et les jambons de la chambre froide
  // le mur du fond du couloir, creusé d'une embrasure pour la porte secrète
  {
    const [deep, a, b] = [SECRET.x - 0.55, SECRET.z - SECRET.width / 2, SECRET.z + SECRET.width / 2];
    box('brick', BLOCK.left + 0.1, deep, 0, LOW, AISLE.to, D);
    box('brick', deep, BLOCK.right, 0, LOW, AISLE.to, a); box('brick', deep, BLOCK.right, 0, LOW, b, D);
    box('brick', deep, BLOCK.right, 2.08, LOW, a, b);
  }
  frame(PORTRAIT.x, AISLE.to, -1, PORTRAIT.width, PORTRAIT.height); // son battant est dans room-key.ts

  // --- Urinoirs, chasses et tuyau vert ---
  const urinal = (x: number, z: number, nx: number) => {
    const m = move(x + nx * 0.03, 0.52, z);
    shape('plain', lathe([[0.02, 0], [0.1, 0.03], [0.16, 0.16], [0.19, 0.34], [0.2, 0.44], [0.16, 0.44], [0.13, 0.3], [0.07, 0.16], [0, 0.13]], 9, nx > 0 ? 0 : Math.PI, Math.PI).applyMatrix4(new Matrix4().makeScale(1.5, 1, 1)), m, WHITE);
    shape('plain', new SphereGeometry(0.2, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2).applyMatrix4(new Matrix4().makeScale(0.35, 1.05, 1)), move(x + nx * 0.01, 0.94, z), WHITE);
    box('plain', Math.min(x, x + nx * 0.07), Math.max(x, x + nx * 0.07), 0.6, 0.95, z - 0.18, z + 0.18, { tint: WHITE, shade: false });
    panel('plain', x + nx * 0.075, z, nx, 0, 0.05, 0.66, 0.7, '#59605a');
    pipe([x + nx * 0.05, 1.14, z], [x + nx * 0.05, 1.42, z], 0.013, '#c4c9c2');
    box('steel', x + (nx > 0 ? 0 : -0.1), x + (nx > 0 ? 0.1 : 0), 1.4, 1.47, z - 0.035, z + 0.035, { shade: false });
    walls.push({ x0: nx > 0 ? x : x - 0.3, x1: nx > 0 ? x + 0.3 : x, z0: z - 0.18, z1: z + 0.18 });
  };
  const gap = 0.82;
  { const z = AISLE.from + 0.55 + 3 * gap - 0.2; stale('urinal', { at: [AISLE.right - 0.23, 0, z], to: [-1, 0.25], z: [z - 1.2, z + 1.2] }); } // et un autre par terre, presque sous un urinoir
  for (let i = 0; i < AISLE.urinals; i++) { const z = AISLE.from + 0.55 + i * gap; for (const [x, out] of [[AISLE.left, 1], [AISLE.right, -1]]) { urinal(x, z, out); stalls.push({ brief: true, shy: true, x: x + out * 0.25, z, z0: z - gap / 2, z1: z + gap / 2, out, front: x + out * 1.3, swirl: () => {} }); } }
  for (const x of [AISLE.left + 0.05, AISLE.right - 0.05]) { pipe([x, 1.48, AISLE.from + 0.2], [x, 1.48, AISLE.to - 0.3], 0.022, '#3f9a69'); pipe([x, 0.36, AISLE.from + 0.2], [x, 0.36, AISLE.to - 0.3], 0.04, '#24302a'); }
  // la chaîne, à droite de la porte
  for (let i = 0; i < 26; i++) shape('plain', new TorusGeometry(0.02, 0.007, 4, 6), move(1.78, 2.2 - i * 0.034, AISLE.to - 0.06, i % 2 ? Math.PI / 2 : 0), '#9aa19b');

  // --- Fond du couloir : le rideau violet ---
  panel('curtain', CURTAIN.x, D - 0.03, 0, -1, CURTAIN.width, 0, 2.2); frame(CURTAIN.x, D, -1, CURTAIN.width, 2.2);
  box('plain', 4.7, 5, 3.05, 3.2, D - 0.08, D, { tint: WHITE, shade: false }); // lampe de secours

  // --- Tuyaux et goulottes ---
  box('duct', 0, 0.07, 2.72, 2.95, 0.1, AISLE.to, { shade: false });
  pipe([0.06, 2.6, 0], [0.06, 2.6, AISLE.to], 0.025, BLUE);
  for (const [y, r] of [[3.1, 0.035], [3.22, 0.02], [3.3, 0.02], [3.42, 0.045]]) pipe([0.07, y, 0], [0.07, y, AISLE.to], r, CREAM);
  pipe([0.12, 0, STUB.z - 0.55], [0.12, H, STUB.z - 0.55], 0.045, CREAM);
  for (const y of [2.55, 2.63]) { pipe([W - 0.05, y, 0], [W - 0.05, y, D], 0.025, BLUE); pipe([2.2, y, 0.05], [W, y, 0.05], 0.025, BLUE); pipe([AISLE.right, y, D - 0.05], [W, y, D - 0.05], 0.022, y > 2.6 ? CREAM : BLUE); }
  for (const y of [2.78, 2.86]) pipe([AISLE.right, y, D - 0.05], [W, y, D - 0.05], 0.018, '#3f9a69');
  pipe([W - 0.2, LOW, 2.9], [W - 0.2, H, 2.9], 0.07, '#2a3730');
  pipe([0, 3.78, 3.1], [W, 3.78, 3.1], 0.04, BLACK); pipe([3.9, 3.8, 0], [3.9, 3.8, D], 0.035, BLACK); pipe([2.6, 3.8, 3.1], [2.6, 3.8, D], 0.03, CREAM);
  pipe([2.2, 3.5, 2.7], [6, 3.5, 2.7], 0.022, BLACK); // la rampe de projecteurs
  for (let i = 0; i < 6; i++) { const x = 2.5 + i * 0.6; pipe([x, 3.5, 2.7], [x, 3.38, 2.7], 0.012, BLACK); shape('plain', new CylinderGeometry(0.05, 0.085, 0.2, 7), new Matrix4().makeTranslation(x, 3.3, 2.7 + (i % 2 ? 0.05 : -0.05)).multiply(new Matrix4().makeRotationX(i % 2 ? -0.7 : 0.6)), BLACK); }
  panel('duct', 5.1, 0.02, 0, 1, 0.9, 2.9, 3.25, '#8b938a');

  // --- Enceintes : une caisse noire penchée vers la pièce, sur son support ---
  for (const { x, y, z } of SPEAKERS) {
    const aim = Math.atan2(4.2 - x, (z < 6 ? 6 : 4) - z), m = move(x, y + 0.02, z, aim).multiply(new Matrix4().makeRotationX(0.42));
    const face = (t: Texture, pts: V[], n: V, tint: string) => {
      const out = part(t), color = rgb(tint), normal = new Vector3(...n).transformDirection(m), uvs = [[0, 0], [3, 0], [3, 4], [0, 0], [3, 4], [0, 4]];
      [0, 1, 2, 0, 2, 3].forEach((k, i) => { out.p.push(...new Vector3(...pts[k]).applyMatrix4(m).toArray()); out.n.push(...normal.toArray()); out.uv.push(...uvs[i]); out.c.push(...color); });
    };
    const [a, b, h, f, k] = [0.19, 0.1, 0.27, 0.16, -0.16]; // large devant, étroite derrière
    face('mesh', [[-a, -h, f], [a, -h, f], [a, h, f], [-a, h, f]], [0, 0, 1], '#ffffff'); face('plain', [[-0.05, -0.03, f + 0.004], [0.05, -0.03, f + 0.004], [0.05, 0, f + 0.004], [-0.05, 0, f + 0.004]], [0, 0, 1], '#8f9296');
    face('plain', [[-b, -h, k], [b, -h, k], [b, h, k], [-b, h, k]], [0, 0, -1], '#2b2c2f');
    face('plain', [[a, -h, f], [b, -h, k], [b, h, k], [a, h, f]], [1, 0, -0.3], '#34353a'); face('plain', [[-a, -h, f], [-b, -h, k], [-b, h, k], [-a, h, f]], [-1, 0, -0.3], '#34353a');
    face('plain', [[-a, h, f], [a, h, f], [b, h, k], [-b, h, k]], [0, 1, 0], '#4a4b51'); face('plain', [[-a, -h, f], [a, -h, f], [b, -h, k], [-b, -h, k]], [0, -1, 0], '#232427');
    box('plain', x - 0.05, x + 0.05, LOW - 0.02, y - 0.16, z - 0.05, z + 0.05, { tint: BLACK, shade: false });
  }

  // --- Lumière : calculée une fois par sommet, avec les ombres des cabines ---
  const blocked = (a: V, b: V) => solids.some((s) => {
    let [t0, t1] = [0.02, 0.97];
    for (const [from, to, lo, hi] of [[a[0], b[0], s.x0, s.x1], [a[1], b[1], s.y0, s.y1], [a[2], b[2], s.z0, s.z1]]) {
      const d = to - from;
      if (Math.abs(d) < 1e-6) { if (from <= lo || from >= hi) return false; continue; }
      const [p, q] = [(lo - from) / d, (hi - from) / d];
      t0 = Math.max(t0, Math.min(p, q)); t1 = Math.min(t1, Math.max(p, q));
      if (t0 >= t1) return false;
    }
    return true;
  });
  const lit = new Map<string, V>();
  const light = (p: V, n: V) => {
    const key = [...p, ...n].map((v) => v.toFixed(2)).join();
    const known = lit.get(key);
    if (known) return known;
    const from: V = [p[0] + n[0] * 0.05, p[1] + n[1] * 0.05, p[2] + n[2] * 0.05], sky = 0.2 + 0.09 * n[1] + 0.05 * Math.min(1, p[1] / 2), sum: V = [sky * 0.9, sky * 1.08, sky * 0.96];
    // la cabine du mot sous la porte a sa propre lampe, qui n'éclaire que chez elle
    const own = visit && p[2] > visit.z0 - 0.01 && p[2] < visit.z1 + 0.01 && p[0] > ROW.left - 0.12 ? [{ at: [visit.back + visit.out * 0.3, 1.95, visit.mid] as V, color: [1, 0.95, 0.78] as V, power: 2.5 }] : guarded && p[2] > guarded.z0 - 0.01 && p[2] < guarded.z1 + 0.01 && p[0] > ROW.left - 0.05 ? [{ at: [guarded.front - guarded.out * 0.5, 1.98, guarded.mid] as V, color: [1, 0.86, 0.62] as V, power: 1.7 }] : []; // et celle aux chaussures, la sienne
    for (const { at, color, power } of [...LIGHTS, ...own]) {
      const d: V = [at[0] - from[0], at[1] - from[1], at[2] - from[2]], far = Math.hypot(...d), facing = (d[0] * n[0] + d[1] * n[1] + d[2] * n[2]) / far;
      if (facing <= 0 && at[1] < 3) continue;
      const force = power * (Math.max(0, facing) * 0.8 + (at[1] > 3 ? 0.2 : 0)) / (1.4 + far * far * 0.62);
      if (force < 0.015 || blocked(from, at)) continue;
      for (const k of [0, 1, 2]) sum[k] += color[k] * force;
    }
    lit.set(key, sum);
    return sum;
  };

  const texture = (name: Texture) => {
    const [x, y, w, h] = TEXTURES[name], canvas = Object.assign(document.createElement('canvas'), { width: w, height: h });
    canvas.getContext('2d')!.drawImage(image, x, y, w, h, 0, 0, w, h);
    return Object.assign(new CanvasTexture(canvas), { magFilter: NearestFilter, wrapS: RepeatWrapping, wrapT: RepeatWrapping, colorSpace: SRGBColorSpace });
  };
  const group = new Group();
  for (const [name, { p, n, uv, c }] of parts) {
    for (let i = 0; i < p.length; i += 3) { const l = name === 'glass' || name === 'club' ? [1.15, 1.15, 1.15] : light([p[i], p[i + 1], p[i + 2]], [n[i], n[i + 1], n[i + 2]]); for (const k of [0, 1, 2]) c[i + k] *= l[k]; }
    const map = texture(name);
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(p), 3)); g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2)); g.setAttribute('color', new BufferAttribute(new Float32Array(c), 3));
    group.add(Object.assign(new Mesh(g, new MeshBasicMaterial({ map, vertexColors: true, side: DoubleSide, color: name === 'notice' ? new Color(1.35, 1.62, 1.55) : 0xffffff, transparent: ['tag', 'notice', 'phone', 'line'].includes(name) })), { name }));
  }
  // --- Les néons eux-mêmes ---
  const neons: Mesh<CylinderGeometry, MeshBasicMaterial>[] = [];
  for (const { at, color } of LIGHTS.slice(0, 8)) {
    const g = new CylinderGeometry(0.045, 0.045, 1.25, 6), mesh = new Mesh(g, new MeshBasicMaterial({ color: new Color(1.5 * color[0], 1.5 * color[1], 1.5 * color[2]) }));
    mesh.name = 'neon'; mesh.rotation.x = Math.PI / 2; mesh.position.set(at[0], at[1] + 0.06, at[2]); group.add(mesh); neons.push(mesh);
  }
  // --- Les portes qui s'ouvrent : leur lumière est calculée fermée et ouverte, puis mélangée en tournant ---
  const paint = new MeshBasicMaterial({ map: texture('door'), vertexColors: true, side: DoubleSide });
  for (const door of doors) {
    const [w, low, high, t] = [door.width, GAP, LOW - 0.12, 0.018], p: number[] = [], uv: number[] = [], n: V[] = [];
    const side = (x0: number, x1: number, s0: number, s1: number, u0: number, u1: number, normal: V) => {
      for (let i = 0; i < 3; i++) for (let j = 0; j < 5; j++) for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) {
        const [k, y] = [(i + a) / 3, (j + b) / 5];
        p.push(x0 + (x1 - x0) * k, low + (high - low) * y, s0 + (s1 - s0) * k); uv.push(u0 + (u1 - u0) * k, y); n.push(normal);
      }
    };
    side(0, w, -t, -t, 0, 1, [0, 0, -1]); side(0, w, t, t, 0, 1, [0, 0, 1]); side(w, w, -t, t, 0.02, 0.06, [1, 0, 0]);
    // direction de la porte : le long de la cloison fermée, vers le couloir ouverte
    const angle = (open: number) => Math.atan2(-door.along * Math.cos((open * Math.PI) / 2), door.out * Math.sin((open * Math.PI) / 2));
    const seen = [0, 1].map((open) => {
      const [c, s] = [Math.cos(angle(open)), Math.sin(angle(open))], turn = ([x, y, z]: V): V => [x * c + z * s, y, -x * s + z * c];
      return n.flatMap((normal, i) => { const [x, y, z] = turn([p[i * 3], p[i * 3 + 1], p[i * 3 + 2]]); return light([x + door.x, y, z + door.z], turn(normal)); });
    });
    const g = new BufferGeometry(), color = new BufferAttribute(new Float32Array(p.length), 3), mesh = Object.assign(new Mesh(g, paint.clone()), { name: 'door' }); // chacune son bois : MAXHETE peut en brûler une
    g.setAttribute('position', new BufferAttribute(new Float32Array(p), 3)); g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2)); g.setAttribute('color', color);
    mesh.position.set(door.x, 0, door.z); group.add(mesh); door.leaf = mesh;
    const turn = (open: number) => {
      door.open = open; mesh.rotation.y = angle(open);
      for (let i = 0; i < p.length; i++) color.array[i] = seen[0][i] + (seen[1][i] - seen[0][i]) * open;
      color.needsUpdate = true;
    };
    if (door.turn) door.turn = turn; else door.ajar = turn;
    turn(door.open);
  }
  // --- Ceux qu'on croise. `live` est appelé à chaque image avec la place du visiteur ---
  const moves: ((time: number, dt: number, me: { x: number; z: number; turn: number; tilt: number }, calm: boolean) => void)[] = [];
  // La porte secrète : un filet de lumière dessous, qui respire. Forcée, elle s'entrouvre et la lumière passe.
  const secret = { give: 0, jolt: 0 };
  {
    const [r, g, b] = light([SECRET.x + 0.3, 1.1, SECRET.z], [1, 0, 0]), warm = '#ffd9a0', w = SECRET.width;
    const face = new PlaneGeometry(w, 2.06).translate(w / 2, 1.05, 0).rotateY(-Math.PI / 2), leaf = new Mesh(face, new MeshBasicMaterial({ map: texture('door'), color: new Color(r, g, b), side: DoubleSide }));
    leaf.position.set(SECRET.x - 0.012, 0, SECRET.z - w / 2);
    // « BURIED HERE », un petit tag au marqueur noir juste au-dessus de la poignée : capitales penchées, deux coulures
    {
      const board = Object.assign(document.createElement('canvas'), { width: 160, height: 104 }), pen = board.getContext('2d')!;
      const letters: Record<string, string> = { B: '2,0 2,28|-2,1 12,4 11,10 3,13 14,18 12,26 -1,28', U: '0,0 2,24 8,28 13,22 14,-3', R: '2,31 2,0|-2,1 13,4 11,12 2,15 16,31', I: '4,-2 3,30', E: '14,-1 2,2 3,27 16,25|2,14 12,12', D: '1,-1 3,28|-3,0 13,8 14,19 0,29', H: '1,0 2,30|14,-3 13,31|-1,16 17,12' };
      const lines: number[][][] = [], write = (word: string, x: number, y: number) => [...word].forEach((letter, i) => letters[letter].split('|').forEach((line) => lines.push(line.split(' ').map((dot) => { const [a, b] = dot.split(',').map(Number); return [x + i * 21 - (letter === 'I' ? -3 : 0) + a - b * 0.18, y + (i % 2) * 2 - i * 1.4 + b]; }))));
      write('BURIED', 20, 17); write('HERE', 44, 55);
      pen.lineCap = 'square'; pen.lineJoin = 'bevel';
      pen.strokeStyle = '#000000'; pen.lineWidth = 5.5;
      for (const line of lines) { pen.beginPath(); line.forEach(([x, y], i) => (i ? pen.lineTo(x, y) : pen.moveTo(x, y))); pen.stroke(); }
      pen.lineWidth = 2; for (const [x, y, long] of [[18, 44, 24], [106, 80, 16]]) { pen.beginPath(); pen.moveTo(x, y); pen.lineTo(x, y + long); pen.stroke(); }
      const words = new Mesh(new PlaneGeometry(0.29, 0.188).rotateY(-Math.PI / 2), new MeshBasicMaterial({ map: Object.assign(new CanvasTexture(board), { colorSpace: SRGBColorSpace }), transparent: true, depthWrite: false, side: DoubleSide }));
      words.position.set(0.006, 1.245, w * 0.78); leaf.add(words);
    }
    // ce qu'on voit par l'ouverture : le fond, le montant, le linteau et le sol, éclairés de l'intérieur
    const glow = new MeshBasicMaterial({ color: '#000000', side: DoubleSide }), half = new MeshBasicMaterial({ color: '#000000', side: DoubleSide, vertexColors: true }), ray = new MeshBasicMaterial({ color: warm }), sill = new Mesh(new PlaneGeometry(w * 0.94, 0.03).rotateY(Math.PI / 2), ray);
    const inside = (g: PlaneGeometry, m: MeshBasicMaterial, x: number, y: number, z: number) => { const at = g.attributes.position, far = [...Array(at.count)].flatMap((_, i) => { const k = Math.max(0, 0.5 - at.getX(i) / 0.52); return [0.3 + 0.7 * k, 0.24 + 0.76 * k, 0.14 + 0.78 * k]; }); // plus clair vers le fond
      g.setAttribute('color', new BufferAttribute(new Float32Array(far), 3));
      const mesh = new Mesh(g, m); mesh.position.set(x, y, z); group.add(mesh); };
    inside(new PlaneGeometry(w, 2.08).rotateY(Math.PI / 2), glow, SECRET.x - 0.54, 1.04, SECRET.z);
    inside(new PlaneGeometry(0.52, 2.08), half, SECRET.x - 0.28, 1.04, SECRET.z + w / 2 - 0.004);
    inside(new PlaneGeometry(0.52, w).rotateX(Math.PI / 2), half, SECRET.x - 0.28, 2.076, SECRET.z); inside(new PlaneGeometry(0.52, w).rotateX(Math.PI / 2), half, SECRET.x - 0.28, 0.008, SECRET.z);
    sill.position.set(SECRET.x + 0.016, 0.016, SECRET.z);
    // la lumière qui s'étale sur le sol
    const spill = new Mesh(new PlaneGeometry(0.9, w).rotateX(-Math.PI / 2), new MeshBasicMaterial({ vertexColors: true, transparent: true, blending: AdditiveBlending, depthWrite: false }));
    spill.geometry.setAttribute('color', new BufferAttribute(new Float32Array([0, 1, 0, 1].flatMap((_, i) => (i % 2 ? [0, 0, 0] : [0.9, 0.66, 0.36]))), 3));
    spill.position.set(SECRET.x + 0.46, 0.012, SECRET.z); group.add(leaf, sill, spill);
    // un peu de brume passe sous la porte, rampe sur le carrelage et se défait ; davantage quand on force
    const cloud = Object.assign(document.createElement('canvas'), { width: 48, height: 48 }), ink = cloud.getContext('2d')!;
    for (let i = 0; i < 26; i++) { const [a, d, r] = [i * 2.4, 2 + (i % 7) * 1.7, 6 + (i % 5) * 1.7], [x, y] = [24 + Math.cos(a) * d, 24 + Math.sin(a) * d * 0.8], soft = ink.createRadialGradient(x, y, 0, x, y, r); soft.addColorStop(0, 'rgba(255,255,255,0.13)'); soft.addColorStop(1, 'rgba(255,255,255,0)'); ink.fillStyle = soft; ink.fillRect(0, 0, 48, 48); }
    const mist = new CanvasTexture(cloud), breath = [...Array(18)].map((_, i) => { const puff = new Sprite(new SpriteMaterial({ map: mist, color: '#e6f3ef', transparent: true, opacity: 0, depthWrite: false })); puff.renderOrder = 5; group.add(puff); return { puff, side: ((i * 0.618) % 1) - 0.5, way: ((i * 0.382) % 1) - 0.5, tall: i % 2 === 1 }; });
    let thick = 0;
    moves.push((time, dt, _, calm) => {
      thick += (Math.min(1, secret.give + Math.abs(secret.jolt)) - thick) * Math.min(1, dt * 1.5);
      breath.forEach(({ puff, side, way, tall }, i) => {
        const age = ((calm ? 4 : time) / 8 + i / breath.length) % 1, out = 1 - (1 - age) ** 2, size = 0.22 + out * (tall ? 0.5 : 0.75); // vite dehors, puis presque immobile
        puff.scale.set(size * (tall ? 1.4 : 1.7), size * (tall ? 0.8 : 0.6), 1);
        puff.position.set(SECRET.x + 0.06 + out * (tall ? 0.22 : 1.15), puff.scale.y * 0.42 + (tall ? age * 0.42 : 0), SECRET.z + side * w * 0.9 + way * out * 0.9 + Math.sin(age * 5 + i) * 0.05);
        puff.material.opacity = Math.min(1, age * 6) * (1 - age) ** 1.3 * (tall ? 0.27 : 0.6) * (1 + thick * 0.9);
      });
    });
    moves.push((time, _, __, calm) => {
      const { give, jolt } = secret;
      leaf.rotation.y = -Math.min(0.68, give * 0.36) + (calm ? 0 : jolt * 0.035 * Math.sin(time * 46));
      glow.color.set('#fff0d2').multiplyScalar(Math.min(1, 0.6 + give * 0.4)); half.color.set('#ffe9c4').multiplyScalar(Math.min(1, 0.45 + give * 0.55));
      (spill.material as MeshBasicMaterial).opacity = Math.min(1, give) * 0.6;
      ray.color.set(warm).multiplyScalar(calm ? 0.7 : 0.62 + 0.3 * Math.sin(time * 0.9));
    });
  }
  // L'affiche à lire attire l'œil, comme un objet de quête : un halo qui respire et de petits éclats sur ses bords. Lue, elle s'éteint.
  const notice = { seen: false };
  {
    const { x, z, width, low, high } = NOTICE, tall = high - low, pad = 0.15, [w, h] = [width + pad * 2, tall + pad * 2], mid = (low + high) / 2;
    const board = Object.assign(document.createElement('canvas'), { width: Math.round(w * 100), height: Math.round(h * 100) }), pen = board.getContext('2d')!, px = pen.createImageData(board.width, board.height);
    for (let i = 0; i < board.width * board.height; i++) {
      const [a, b] = [Math.max(0, Math.abs((i % board.width) / 100 + 0.005 - w / 2) - width / 2 + 0.03), Math.max(0, Math.abs(Math.floor(i / board.width) / 100 + 0.005 - h / 2) - tall / 2 + 0.03)];
      px.data.set([255, 246, 205, 255 * Math.max(0, 1 - Math.hypot(a, b) / (pad + 0.02)) ** 2.1], i * 4);
    }
    pen.putImageData(px, 0, 0);
    const bright = (map: CanvasTexture) => new MeshBasicMaterial({ map: Object.assign(map, { colorSpace: SRGBColorSpace }), transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false, side: DoubleSide });
    const halo = new Mesh(new PlaneGeometry(w, h), bright(new CanvasTexture(board)));
    halo.position.set(x, mid, z + 0.007); group.add(halo);
    // un éclat : une petite croix de pixels
    const cross = Object.assign(document.createElement('canvas'), { width: 7, height: 7 }), ink = cross.getContext('2d')!;
    for (const [a, b, c, d, k] of [[3, 0, 1, 7, 0.55], [0, 3, 7, 1, 0.55], [3, 2, 1, 3, 1], [2, 3, 3, 1, 1]]) { ink.fillStyle = `rgba(255,252,232,${k})`; ink.fillRect(a, b, c, d); }
    const star = Object.assign(new CanvasTexture(cross), { magFilter: NearestFilter });
    const glints = [[-0.52, 0.34], [0.5, 0.5], [0.52, -0.2], [-0.5, -0.42], [0.1, 0.53]].map(([a, b]) => { const m = new Mesh(new PlaneGeometry(0.066, 0.066), bright(star)); m.position.set(x + a * width, mid + b * tall, z - 0.012); group.add(m); return m; });
    let shine = 1;
    moves.push((time, dt, _, calm) => {
      if (!shine) return;
      if (notice.seen) shine = Math.max(0, shine - dt / 1.2);
      halo.visible = shine > 0; halo.material.opacity = shine * (calm ? 0.2 : 0.2 + 0.09 * Math.sin(time * 1.7));
      glints.forEach((m, i) => { const u = (time / 4.5 + i * 0.382) % 1 / 0.2, k = calm || u > 1 ? 0 : Math.sin(Math.PI * u); m.visible = k * shine > 0; m.material.opacity = k * shine * 0.8; m.scale.setScalar(0.5 + k * 0.6); });
    });
  }
  // Le téléphone, le ticket roulé et la ligne. Prise, elle disparaît d'un bout à l'autre.
  if (phone) {
    const p: Phone = phone, whole = new Group(), long = 0.27, y = 1.05, tint = new Color(0.86, 0.96, 0.88);
    const flat = (name: 'phone' | 'line', w: number, h: number, up: number, from = 0) => { const m = new Mesh(new PlaneGeometry(w, h).translate(from, 0, 0).rotateX(-Math.PI / 2), new MeshBasicMaterial({ map: texture(name), color: tint, transparent: true, alphaTest: 0.25 })); m.position.y = up; whole.add(m); return m; };
    const solid = (g: BufferGeometry, color: string, k: number) => { const m = new Mesh(g, new MeshBasicMaterial({ color: new Color(color).multiplyScalar(k) })); whole.add(m); return m; };
    solid(new BoxGeometry(long * 0.93, 0.014, 0.125), '#1b8fa6', 0.55).position.y = 0.007;
    flat('phone', long, 0.135, 0.0145);
    const line = flat('line', 0.17, 0.042, 0.0155, 0.085);
    line.position.x = -0.1; line.position.z = 0.012; line.rotation.y = 0.2;
    // le ticket roulé, en travers d'un coin : dessus clair, dessous dans l'ombre
    const ticket = new Group();
    for (const [up, k] of [[0.0125, 0.62], [0.0165, 0.95]] as const) { const m = solid(new CylinderGeometry(0.0105, 0.0105, 0.125, 8, 1).rotateZ(Math.PI / 2), '#e9e6da', k); m.position.y = up; ticket.add(m); }
    ticket.position.set(0.082, 0.012, -0.045); ticket.rotation.y = -0.3; whole.add(ticket);
    whole.position.set(p.x, y, p.z); whole.rotation.y = (p.out * Math.PI) / 2 + 0.16; group.add(whole);
    // en main : il quitte l'étagère, se redresse et vient se placer là où l'écran sera dessiné ; le retour est le même chemin
    const device = new Group(), body = whole.children.filter((m) => m !== line && m !== ticket) as Mesh<BufferGeometry, MeshBasicMaterial>[], shades = body.map((m) => m.material.color.clone()), bright = [new Color('#1b8fa6'), new Color(1, 1, 1)];
    device.add(...body); device.position.copy(whole.position); device.quaternion.copy(whole.quaternion); group.add(device);
    // la cuvette, dessous : un peu d'eau, sans chasse. Il y tombe quand on fait défiler une fois de trop, et reste de travers, à moitié dans l'eau
    const shelf = { at: device.position.clone(), lie: device.quaternion.clone() }, pit = { at: new Vector3(p.x + p.out * 0.3, 0.452, p.z + 0.02), lie: (() => { const up = new Vector3(-p.out * 0.66, 0.7, 0.3).normalize(), face = new Vector3(p.out * 0.7, 0.7, 0); face.addScaledVector(up, -face.dot(up)).normalize(); return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(up, face, new Vector3().crossVectors(up, face))); })() }, dim = light([pit.at.x, 0.42, pit.at.z], [0, 1, 0]);
    const pond = new Mesh(new CircleGeometry(0.125, 12), new MeshBasicMaterial({ color: new Color(0.5 * dim[0], 0.7 * dim[1], 0.7 * dim[2]) })); pond.rotation.x = -Math.PI / 2; pond.position.set(p.x + p.out * 0.305, 0.375, (p.z0 + p.z1) / 2); group.add(pond);
    const wash = new MeshBasicMaterial({ color: '#c9f0e4', transparent: true, opacity: 0.85 }), beads = Array.from({ length: 14 }, (_, i) => { const m = new Mesh(new SphereGeometry(0.0075 + (i % 3) * 0.002, 5, 4), wash); m.visible = false; group.add(m); return { m, v: new Vector3() }; });
    const splash = (much: number) => beads.forEach(({ m, v }, i) => { if (i >= beads.length * much) return; const a = i * 2.4; m.visible = true; m.position.set(pond.position.x + Math.cos(a) * 0.05, 0.4, pond.position.z + Math.sin(a) * 0.05); v.set(Math.cos(a) * (0.12 + (i % 4) * 0.09), 1.1 + (i % 5) * 0.28, Math.sin(a) * (0.12 + (i % 4) * 0.09)); });
    let fall = -1, lain = 0, wasHeld = false; const from = { at: new Vector3(), lie: new Quaternion() }, roll = new Quaternion(), axis = new Vector3();
    const home = shelf.at.clone(), flat0 = shelf.lie.clone(), hand = new Vector3(), upright = new Quaternion(), basis = new Matrix4(), [ahead, over, across] = [new Vector3(), new Vector3(), new Vector3()];
    moves.push((_, dt, me, calm) => {
      for (const { m, v } of beads) if (m.visible) { v.y -= 9.8 * Math.min(dt, 0.05); m.position.addScaledVector(v, Math.min(dt, 0.05)); if (m.position.y < 0.36) m.visible = false; }
      // --- Il échappe des mains ---
      if (wasHeld && !p.held && p.sunk && fall < 0 && home.equals(shelf.at)) { fall = 0; from.at.copy(device.position); from.lie.copy(device.quaternion); axis.set(Math.cos(me.turn), 0.25, -Math.sin(me.turn)).normalize(); }
      wasHeld = !!p.held;
      if (fall >= 0) {
        device.visible = true; fall = calm ? 1 : Math.min(1, fall + Math.min(dt, 0.1) / 0.72); const drift = 1 - (1 - fall) ** 1.6, sink = fall * fall;
        device.position.set(from.at.x + (pit.at.x - from.at.x) * drift, from.at.y + (pit.at.y - from.at.y) * sink + 0.05 * Math.sin(Math.PI * Math.min(1, fall * 2.4)) * (fall < 0.42 ? 1 : 0), from.at.z + (pit.at.z - from.at.z) * drift);
        device.quaternion.slerpQuaternions(from.lie, pit.lie, fall).premultiply(roll.setFromAxisAngle(axis, fall * Math.PI * 2));
        if (!calm) { const far = Math.hypot(pit.at.x - me.x, pit.at.z - me.z), low = Math.max(-1.05, Math.atan2(0.45 - EYE, far)), off = Math.atan2(pit.at.x - me.x, pit.at.z - me.z) - me.turn, k = 1 - Math.exp(-Math.min(dt, 0.1) * 5); me.tilt += (low - me.tilt) * k; me.turn += Math.atan2(Math.sin(off), Math.cos(off)) * k * 0.6; } // le regard le suit
        if (fall >= 1) { fall = -1; p.grip = lain = 0; home.copy(pit.at); flat0.copy(pit.lie); device.position.copy(home); device.quaternion.copy(flat0); body.forEach((m, i) => m.material.color.copy(shades[i])); if (!calm) splash(1); p.plunged?.(); }
        return;
      }
      const under = home.equals(pit.at);
      if (under && !p.grip) { lain += dt; const lit = lain > 6 ? 0 : calm ? 0.35 : lain > 2.1 && lain < 2.3 ? 0.1 : lain > 2.9 && lain < 3 ? 0.05 : 0.5 * (1 - Math.max(0, lain - 4.5) / 1.5); body.forEach((m, i) => m.material.color.copy(shades[i]).lerp(bright[i], i ? lit : 0)); if (!calm) { device.position.y = home.y + 0.004 * Math.sin(lain * 2.2) * Math.exp(-lain * 0.5); } } // l'écran éclaire encore un peu, hésite, puis s'éteint
      const before = p.grip;
      p.grip = calm ? (p.held ? 1 : 0) : Math.max(0, Math.min(1, p.grip + (p.held ? 1 : -1) * Math.min(dt, 0.1) / 0.85));
      if (before && !p.grip) { if (under) p.plunged?.(); else p.landed?.(); }
      if (under && !before && p.grip && !calm) splash(0.6);
      device.visible = !p.hidden;
      if (before || p.grip) {
        const k = p.grip * p.grip * (3 - 2 * p.grip), turn = Math.max(0, Math.min(1, (p.grip - 0.08) / 0.8)), v = p.view ?? { eye: EYE, fov: 68, tall: 0.8, low: 0 }, half = Math.tan((v.fov * Math.PI) / 360), far = long / (2 * half * v.tall), glass = far + 0.0145; // l'écran, pas le dos, à la bonne distance
        const [s, c, st, ct] = [Math.sin(me.turn), Math.cos(me.turn), Math.sin(me.tilt), Math.cos(me.tilt)];
        ahead.set(s * ct, st, c * ct); over.set(-s * st, ct, -c * st); across.crossVectors(over, ahead).negate();
        upright.setFromRotationMatrix(basis.makeBasis(over, ahead.clone().negate(), across));
        hand.set(me.x, v.eye, me.z).addScaledVector(ahead, glass).addScaledVector(over, -v.low * 2 * half * far);
        device.position.lerpVectors(home, hand, k); device.position.y += Math.sin(Math.PI * k) * 0.05;
        device.quaternion.slerpQuaternions(flat0, upright, turn * turn * (3 - 2 * turn));
        body.forEach((m, i) => m.material.color.lerpColors(shades[i], bright[i], k));
      }
      if (under && p.grip >= 1) { p.sunk = false; home.copy(shelf.at); flat0.copy(shelf.lie); } // repêché : on le reposera sur l'étagère
      ticket.position.y = p.grip || p.sunk ? -0.002 : 0.012;
      if (!p.gone || !line.visible) return;
      line.scale.x = calm ? 0 : Math.max(0, line.scale.x - dt / 1.1); line.visible = line.scale.x > 0.02; p.free = !line.visible;
    });
  }
  // Le papier au bout de la chaîne : il tourne à peine, comme dans un courant d'air.
  {
    const tall = NOTE.high - NOTE.low, map = texture('note'), hang = new Group();
    const leaf = (z: number, tilt: number, tint: Color) => { const m = new Mesh(new PlaneGeometry(NOTE.width, tall).translate(0, -tall / 2, 0), new MeshBasicMaterial({ map, color: tint, side: DoubleSide, transparent: true, alphaTest: 0.4 })); m.position.z = z; m.rotation.set(tilt, Math.PI, 0); hang.add(m); };
    leaf(0.006, 0.05, new Color(0.42, 0.52, 0.44)); leaf(-0.006, 0, new Color(0.86, 0.98, 0.88)); // plié : l'arrière, dans l'ombre, puis l'avant
    hang.position.set(NOTE.x, NOTE.high, NOTE.z); group.add(hang);
    moves.push((time, _, __, calm) => { if (!calm) { hang.rotation.y = Math.sin(time * 0.8) * 0.16 + Math.sin(time * 0.37) * 0.1; hang.rotation.z = Math.sin(time * 1.1) * 0.025; } });
  }
  // La personne de dos : elle respire et change à peine d'appui. On ne la croise qu'une fois : la porte refermée, elle est partie.
  const drink = ROW.traces < 0 ? undefined : buildTraces({ group, light, front: ROW.left, back: ROW.right, out: -1, mid: ROW.from + ((ROW.to - ROW.from) / ROW.cabins) * (ROW.traces + 0.5) });
  if (ROW.kiss >= 0) { const kiss = buildKiss({ group, light, x: ROW.left + 0.52, z: ROW.from + ((ROW.to - ROW.from) / ROW.cabins) * (ROW.kiss + 0.5), out: -1 }), door = doors.find((d) => d.turn && Math.abs(d.x - ROW.left) < 0.1 && d.z0 < kiss.z && d.z1 > kiss.z); if (door) { door.wait = door.slam = true; void kiss.ready.then(() => { door.wait = false; }, () => {}); } moves.push((time, _, __, calm) => kiss.live(time, calm, !door || door.open > 0)); } // verrouillée tant qu'ils ne sont pas là
  // Dans la cabine ordinaire, le code du téléphone, gravé à la clé sur la cloison.
  if (ROW.plain >= 0) {
    const board = Object.assign(document.createElement('canvas'), { width: 64, height: 32 }), pen = board.getContext('2d')!, step = (ROW.to - ROW.from) / ROW.cabins, z = ROW.from + step * ROW.plain + 0.032;
    const digits: Record<string, [number, number][]> = { 1: [[1, 5], [5, 0], [4, 19]], 2: [[0, 4], [4, 0], [9, 2], [9, 7], [1, 18], [11, 17]], 3: [[1, 1], [9, 0], [5, 8], [10, 12], [7, 18], [0, 17]] };
    [...'1312'].forEach((d, i) => { for (const [color, by] of [['rgba(6,30,18,.75)', 1], ['#a9cdb6', 0]] as const) { pen.strokeStyle = color; pen.lineWidth = 1.3; pen.beginPath(); digits[d].forEach(([x, y], k) => pen[k ? 'lineTo' : 'moveTo'](5 + i * 14 + x + by, 5 + y + (i % 2) * 2 + by)); pen.stroke(); } });
    const [l] = light([ROW.right - 0.62, 1.42, z], [0, 0, 1]), mesh = new Mesh(new PlaneGeometry(0.3, 0.15), new MeshBasicMaterial({ map: Object.assign(new CanvasTexture(board), { magFilter: NearestFilter, colorSpace: SRGBColorSpace }), transparent: true, depthWrite: false, side: DoubleSide, color: new Color().setScalar(0.35 + l * 0.8) }));
    mesh.matrixAutoUpdate = false; mesh.matrix.makeBasis(new Vector3(-1, 0, 0), new Vector3(0, 1, 0), new Vector3(0, 0, 1)).setPosition(ROW.right - 0.62, 1.42, z); group.add(mesh);
  }
  let altar: Altar | undefined;
  if (guest) {
    const { x, z, out, wall } = guest, map = texture('guest'), whole = new Group(), top = new Group();
    for (const [part, lift, into] of [[GUEST.body, 0, whole], [GUEST.head, GUEST.neck, top]] as const) {
      const c: number[] = [], p = part.p.map((v, i) => (i % 3 === 1 ? v - lift : v));
      part.n.forEach((n, i) => {
        // dans la pièce : la droite de la personne suit z, l'avant regarde le mur du fond
        const l = light([x - out * part.p[i * 3 + 2], part.p[i * 3 + 1], z + out * part.p[i * 3]], [-out * n[2], 0, out * n[0]]);
        c.push(...l.map((v) => 0.35 + v * 0.75));
      });
      const g = new BufferGeometry();
      g.setAttribute('position', new BufferAttribute(new Float32Array(p), 3)); g.setAttribute('uv', new BufferAttribute(new Float32Array(part.uv), 2)); g.setAttribute('color', new BufferAttribute(new Float32Array(c), 3));
      into.add(new Mesh(g, new MeshBasicMaterial({ map, vertexColors: true, side: DoubleSide })));
    }
    top.position.y = GUEST.neck; whole.add(top);
    // x local vers z de la pièce, z local vers le mur du fond
    const basis = new Matrix4().makeBasis(new Vector3(0, 0, out), new Vector3(0, 1, 0), new Vector3(-out, 0, 0)).setPosition(x, 0, z), holder = new Group();
    holder.matrixAutoUpdate = false; holder.matrix.copy(basis); holder.add(whole); group.add(holder);
    const door = doors.find((d) => z > d.z0 && z < d.z1 && d.out === out)!;
    // La porte est à moitié ouverte quand on arrive : on l'aperçoit de dos. On ne peut que la refermer, et elle ne se rouvre qu'une fois le reste fait.
    let gone = false; door.open = door.goal = 0.5; door.turn!(0.5);
    // À sa place, plus tard : le cercle, les bougies et son t-shirt (room-altar.ts).
    const ritual = altar = buildAltar({ group, light, photo: map.image as HTMLCanvasElement, door, back: x - out * 1.06, out, mid: (door.z0 + door.z1) / 2, z0: door.z0, z1: door.z1 });
    moves.push((time, dt, me, calm) => {
      if (gone) {
        // elle reste fermée jusqu'à ce que les deux autres choses soient faites
        const wait = !!tasks && !(tasks.quest.seat && tasks.quest.phone);
        if (door.later && !wait) tasks?.hooks.noise('lock');
        door.later = wait;
        return ritual.live(time, dt, calm);
      }
      const inside = (me.x - door.x) * out < 0 && me.z > door.z0 && me.z < door.z1;
      if (!door.goal) door.later = true; // dès qu'on la referme, plus moyen de revenir en arrière
      if (!door.open && !inside) { gone = true; holder.visible = false; ritual.show(); if (tasks) tasks.quest.met = true; walls.splice(walls.indexOf(wall), 1); return; }
      holder.visible = door.open > 0 || inside;
      if (calm) return;
      whole.rotation.z = Math.sin(time * 0.7) * 0.007; whole.scale.y = 1 + Math.sin(time * 1.5) * 0.0025; top.rotation.x = Math.sin(time * 0.43) * 0.035; top.rotation.z = Math.sin(time * 0.31 + 1) * 0.02;
    });
  }
  // Une fois par visite, quand on regarde le rideau depuis le couloir : un orage dehors. Le rideau s'éclaire par à-coups et l'ombre à cornes y apparaît, le temps d'un éclair.
  {
    const curtain = (y: number, material: MeshBasicMaterial) => {
      const m = new Mesh(new PlaneGeometry(CURTAIN.width, 2.2), material);
      m.position.set(CURTAIN.x, 1.1, D - y); m.rotation.y = Math.PI; m.visible = false; group.add(m); return m;
    };
    const lit = curtain(0.04, new MeshBasicMaterial({ map: texture('curtain'), color: new Color(4.2, 6.5, 2.6), transparent: true, depthWrite: false, blending: AdditiveBlending }));
    const shade = curtain(0.045, new MeshBasicMaterial({ map: texture('horned'), transparent: true, depthWrite: false })); shade.renderOrder = lit.renderOrder + 1;
    // la lueur qui passe sous le rideau, sur le sol
    const floor = new PlaneGeometry(CURTAIN.width * 1.5, 1.5, 6, 6).rotateX(-Math.PI / 2), at = floor.attributes.position, glow: number[] = [];
    for (let i = 0; i < at.count; i++) { const k = Math.max(0, 1 - Math.abs(at.getX(i)) / (CURTAIN.width * 0.75)) * Math.max(0, 0.5 + at.getZ(i) / 1.5) ** 1.8; glow.push(0.62 * k, 0.56 * k, 0.85 * k); }
    floor.setAttribute('color', new BufferAttribute(new Float32Array(glow), 3));
    const spill = new Mesh(floor, new MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: AdditiveBlending })); spill.position.set(CURTAIN.x, 0.012, D - 0.78); spill.visible = false; group.add(spill);
    // chaque éclair : quand, sa force, sa durée, et si l'ombre est là ; trois au plus, espacés, pour ne pas clignoter vite
    const BOLTS = [[0, 0.45, 0.16, 0], [0.55, 1, 0.6, 1], [1.5, 0.65, 0.35, 0.9]];
    let [since, stare, t, rumbled] = [0, 0, -1, false];
    moves.push((_, dt, me, calm) => {
      if (t > 4) return;
      if (tasks?.quest.candles) { t = 9; lit.visible = spill.visible = shade.visible = false; return; } // Mors ne vient qu'avant la fin : même un orage commencé s'arrête net
      if (t >= 0) {
        t += dt;
        let [light, mors] = [0, 0];
        if (calm) light = mors = Math.sin(Math.PI * Math.min(1, t / 3)) * 0.7; // animations réduites : une seule lueur, lente
        else for (const [from, force, long, there] of BOLTS) { const u = t - from; if (u < 0) continue; const k = force * Math.min(1, u / 0.04) * Math.exp(-Math.max(0, u - long * 0.45) / (long * 0.4)); light = Math.max(light, k); mors = Math.max(mors, Math.min(1, k * 1.5) * there); }
        if (light < 0.01) light = mors = 0;
        lit.visible = spill.visible = light > 0; shade.visible = mors > 0.02;
        lit.material.opacity = light; spill.material.opacity = light; shade.material.opacity = mors;
        if (!rumbled && t > 1) { rumbled = true; tasks?.hooks.noise('thunder'); }
        return;
      }
      if (since || me.z > START.z + 0.5) since += dt;
      const [dx, dz] = [CURTAIN.x - me.x, D - me.z], off = Math.atan2(dx, dz) - me.turn;
      const looking = dz > 1.8 && dz < 7.2 && me.x > BLOCK.right && me.x < ROW.left && Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) < 0.35;
      stare = looking ? stare + dt : 0;
      if (since > 15 && stare > 0.6) t = 0;
    });
  }
  // --- L'eau de la cuvette : elle tourne, descend, puis remonte ---
  for (const b of [...basins, ...dry]) {
    const g = new CircleGeometry(0.125, 12).toNonIndexed(), shade = light([b.x, 0.4, b.z], [0, 1, 0]), c: number[] = [];
    for (let i = 0; i < 36; i++) c.push(...[0.5, 0.72, 0.74].map((v, k) => v * shade[k] * (Math.floor(i / 3) % 4 === 0 && i % 3 !== 0 ? 1.7 : 1)));
    g.setAttribute('color', new BufferAttribute(new Float32Array(c), 3));
    const still = new MeshBasicMaterial({ color: new Color(0.5 * shade[0], 0.7 * shade[1], 0.7 * shade[2]), side: DoubleSide }), wild = new MeshBasicMaterial({ vertexColors: true, side: DoubleSide });
    const water = new Mesh(g, still);
    water.rotation.x = -Math.PI / 2; water.position.set(b.x, 0.375, b.z); group.add(water); if (dry.includes(b)) water.visible = false;
    const clear = still.color.clone(), brown = new Color(0.3 * shade[0], 0.17 * shade[1], 0.07 * shade[2]), white = new Color('#ffffff'), murk = new Color(0.62, 0.25, 0.1);
    let dirt = 0;
    b.stain = (much) => { dirt = much; water.visible ||= much > 0.04; still.color.lerpColors(clear, brown, much); wild.color.lerpColors(white, murk, much); };
    b.swirl = (progress, time) => {
      if (dirt && progress > 0.3) b.stain!(progress >= 1 ? 0 : Math.min(dirt, Math.max(0, 1 - (progress - 0.3) / 0.35))); // la chasse l'emporte
      const moving = progress > 0 && progress < 1, down = moving ? Math.min(1, progress / 0.25, (1 - progress) / 0.45) : 0;
      water.material = moving ? wild : still;
      water.rotation.z = moving ? time * 9 : 0;
      water.position.y = 0.375 - down * 0.022 + (moving ? Math.sin(time * 23) * 0.004 : 0); water.scale.setScalar(1 - down * 0.25);
    };
  }
  // La chasse des urinoirs : l'eau descend en filets le long du fond, puis s'arrête par le haut. Après « Pee », l'eau est jaune jusqu'à la chasse.
  for (const u of stalls) {
    const wall = u.x - u.out * 0.25, tall = 0.3, [cols, rows] = [19, 6], shade = light([wall + u.out * 0.1, 0.8, u.z], [u.out, 0, 0]);
    const g = new PlaneGeometry(0.29, tall, cols, rows).translate(0, -tall / 2, 0).rotateY(Math.PI / 2).toNonIndexed(), color = new BufferAttribute(new Float32Array(g.attributes.position.count * 3), 3);
    g.setAttribute('color', color);
    const film = new Mesh(g, new MeshBasicMaterial({ vertexColors: true, side: DoubleSide, transparent: true, opacity: 0.85 })), pool = new Mesh(new CircleGeometry(0.115, 12).rotateX(-Math.PI / 2).scale(1.45, 1, 1), new MeshBasicMaterial({ color: new Color(0.5 * shade[0], 0.7 * shade[1], 0.7 * shade[2]) }));
    const top = 0.95, clear = pool.material.color.clone(), gold = new Color(0.86 * shade[0], 0.74 * shade[1], 0.24 * shade[2]);
    let amber = 0;
    u.stain = (much) => { amber = much; pool.material.color.lerpColors(clear, gold, much); };
    film.position.set(wall + u.out * 0.08, top, u.z); film.visible = false; pool.position.set(wall + u.out * 0.075, 0.79, u.z); group.add(film, pool);
    u.swirl = (progress, time) => {
      film.visible = progress < 1; pool.position.y = 0.79;
      if (amber && progress > 0.3) u.stain!(progress >= 1 ? 0 : Math.max(0, amber - 0.03));
      if (!film.visible) return;
      const [fall, end] = [Math.min(1, time / 0.35), Math.max(0, (progress - 0.88) / 0.12)];
      film.scale.y = Math.max(0.01, fall - end); film.position.y = top - end * tall;
      pool.position.y += 0.035 * Math.min(1, progress / 0.2, (1 - progress) / 0.3) + Math.sin(time * 21) * 0.004;
      for (let f = 0; f < cols * rows; f++) {
        const [col, row] = [f % cols, Math.floor(f / cols)], thread = Math.sin(col * 2.7 + Math.sin(time * 3 + col) * 0.5), run = Math.sin(row * 0.8 - time * (13 + (col * 7) % 5) + col * 2.4), k = 1.12 + thread * 0.26 + Math.max(0, run) * 0.22;
        for (let v = 0; v < 6; v++) color.setXYZ(f * 6 + v, 0.55 * k * shade[0], 0.78 * k * shade[1], 0.8 * k * shade[2]);
      }
      color.needsUpdate = true;
    };
  }
  { const u = stalls[luck.yellow]; u.stain!(0.9); u.shy = false; } // quelqu'un est passé avant nous, sans tirer la chasse
  const tasks = mess && seat ? buildTasks({ group, light, mess, seat, bowl: basins.find((b) => b.z === seat!.mid)!, stalls, doors }) : undefined;
  group.scale.z = -1; // le plan regarde vers le fond, la caméra aussi
  if (drink) moves.push((_, dt, me, calm) => drink.live(dt, me, calm));
  const favour = feet && visit && buildFavour({ group, light, feet, from: doors.find((d) => d.taken && d.mid === feet!.z)!, place: visit, to: doors.find((d) => d.hush && !d.taken)! });
  const keyring: Key | undefined = visit && buildKey({ group, light, place: visit, doors, portrait: texture('portrait') });
  const shut: Wall = { x0: 0, x1: AISLE.right, z0: AISLE.to - 0.01, z1: AISLE.to + 0.1 }, butler: Butler | undefined = keyring && buildButler({ group, light, line: texture('line'), door: keyring.gateway }); if (keyring) { walls.push(shut); keyring.opened = () => { walls.splice(walls.indexOf(shut), 1); }; }
  const finale = tasks && buildFinale({ neons, doors });
  const papers = mess && seat && buildPapers({ stuck: luck.stuck, stall: seat, group, light, poster: texture('poster'), mess, shut: doors.find((d) => d.ajar && d.x > BLOCK.right + 1) });
  const stock = buildDispensers(group, light); moves.push((_, dt, me, calm) => stock.live(dt, me, calm));
  buildBlood(group);
  const club = buildClub(group, light, glasses, texture('beer')), balloon = buildBalloon(group), sick = buildSick(group, light, texture('beer'), dregs);
  const under = drives ? doors.find((d) => d.leaf && d.turn && Math.abs(d.x - BLOCK.right) < 0.1 && d.z0 < BLOCK.from + 0.1) : undefined, drive = under && buildDrive({ group, light, door: under }); // la porte des toilettes sous l'enceinte 2
  const found = buildConsole({ group, light }); walls.push(found.wall); moves.push((_, dt, __, calm) => found.live(dt, calm));
  infect(group); const hell = buildHell(group, [...basins, ...stalls]);
  const maxhete = finale && buildMaxhete(group, doors);
  favour?.strew(luck.ash);
  // Un néon fatigué : de temps en temps il baisse deux ou trois fois, doucement, puis reprend. `glow` : ce qu'il en reste autour de nous.
  const weak = neons[luck.neon], bright = weak.material.color.clone(), tired = { glow: 1 }; let rest = 6 + luck.neon, sag = -1, dips = 2;
  moves.push((_, dt, me, calm) => {
    if (finale && finale.time >= 0) { tired.glow = 1; return; } // ensuite, les néons sont à room-finale.ts
    if (calm) return;
    if (sag < 0) { rest -= dt; if (rest < 0) { sag = 0; dips = 2 + Math.floor(Math.random() * 2); } return; }
    sag += dt; const k = sag < dips * 0.75 ? Math.sin((Math.PI * sag) / 0.75) ** 2 * (0.55 + 0.25 * Math.sin(sag * 2.3)) : 0, far = Math.hypot(weak.position.x - me.x, weak.position.z - me.z);
    weak.material.color.copy(bright).multiplyScalar(1 - 0.8 * k); tired.glow = 1 - (0.14 * k) / (1 + far * far * 0.12);
    if (!k && sag > 0.1 && sag >= dips * 0.75) { sag = -1; rest = 11 + Math.random() * 14; }
  });
  return { luck, tired, group, found, hell, maxhete, stock, club, balloon, sick, drive, walls, doors, papers, finale, keyring, butler, favour, bowls: [...basins, ...stalls], dry, tasks, altar, drink, phone, secret, notice, live: (...now: Parameters<(typeof moves)[number]>) => { for (const move of moves) move(...now); } };
}
