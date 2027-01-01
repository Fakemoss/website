// Deux papiers qu'on peut arracher. L'affiche, entre les urinoirs de gauche : elle se déchire, tombe, et découvre une autre image. Neuf autocollants, trois de chaque série, collés à trois places sur cinq, tirées à chaque partie (room-luck.ts) : quelques centimètres, on se penche pour les décoller.
// Et le flyer, à gauche de la sortie, qu'on regarde de près (room.ts l'ouvre).
// Une feuille est une grille recalculée à chaque image : un pli qui avance en travers, puis une chute en balançant.
import { BackSide, BufferAttribute, BufferGeometry, CanvasTexture, Color, DoubleSide, FrontSide, Group, LinearFilter, LinearMipmapLinearFilter, Mesh, MeshBasicMaterial, SRGBColorSpace, type Texture, TextureLoader } from 'three';
import { AISLE, BLOCK, EYE, FLYER, ROW, STAR, STUB } from './room-map';
import { STUCK } from './room-luck';
import type { Door } from './room-build';
import type { Body, Noise, Place, Spot } from './room-tasks';

type V = [number, number, number];
/** Où la feuille est collée : son centre, la droite de qui la regarde, et vers où elle regarde. */
interface Wall { at: V; right: V; out: V; tilt?: number; /** De combien la surface regarde vers le haut. */ pitch?: number }
interface Kit { group: Group; light: (at: V, normal: V) => V; poster: Texture; mess: Place; /** La porte condamnée où l'on colle. */ shut?: Door; /** La cabine au cochon. */ stall: Place; /** Les neuf places tirées pour cette partie (room-luck.ts). */ stuck: string[] }
const [files] = [Object.values(import.meta.glob<string>('../assets/room/paper.webp', { query: '?url', import: 'default', eager: true }))];
const sheets = Object.values(import.meta.glob<string>('../assets/room/stickers.webp', { query: '?url', import: 'default', eager: true }));
const flyer = Object.values(import.meta.glob<string>('../assets/room/flyer.webp', { query: '?url', import: 'default', eager: true }));
const soft = (u: number) => { const k = Math.min(1, Math.max(0, u)); return k * k * (3 - 2 * k); };
/** Dans paper.webp : gauche, haut, largeur, hauteur. */
const PICTURE = [0, 0, 384, 256], STICKER = [384, 0, 128, 77];
/** Dans stickers.webp. */
const BLACK = [0, 0, 256, 154], CUT = [260, 0, 252, 115];
const uvs = ([x, y, w, h]: number[]): V[] => [[x / 512, 1 - (y + h) / 256, 0], [w / 512, h / 256, 0]];

/** Les autocollants : Kiosk Radio, rouge ou noir, SUSOBRINO et l'étoile. */
export type Look = 'red' | 'black' | 'suso' | 'star';
/** Sa série. */
export const family = (look: Look) => (look === 'red' || look === 'black' ? 'kiosk' : look);

export const buildPapers = ({ group, light, poster, mess, shut, stall, stuck }: Kit) => {
  if (!files[0]) return undefined;
  const print = Object.assign(new TextureLoader().load(files[0]), { colorSpace: SRGBColorSpace, magFilter: LinearFilter, minFilter: LinearMipmapLinearFilter, anisotropy: 4 });
  /** Posé à plat, comme sur le banc, et non contre un mur. */
  const lying = (w: Wall) => (w.pitch ?? 0) > 1;
  const shade = (w: Wall, k = 1) => { const up = lying(w), l = light(up ? [w.at[0], w.at[1] + 0.1, w.at[2]] : [w.at[0] + w.out[0] * 0.1, w.at[1], w.at[2] + w.out[2] * 0.1], up ? [0, 1, 0] : w.out); return new Color(...(l.map((v) => Math.min(1.12, 0.3 + v * 0.7) * k) as V)); };
  /** Du repère de la feuille (droite, haut, vers nous) à celui de la pièce. */
  const spot = (w: Wall, [x, y, z]: V): V => { const [c, s] = [Math.cos(w.tilt ?? 0), Math.sin(w.tilt ?? 0)], [a, b] = [x * c - y * s, x * s + y * c], [cp, sp] = [Math.cos(w.pitch ?? 0), Math.sin(w.pitch ?? 0)], [up, off] = [b * cp + z * sp, z * cp - b * sp]; return [0, 1, 2].map((i) => w.at[i] + w.right[i] * a + (i === 1 ? up : 0) + w.out[i] * off) as V; };
  const mesh = (points: V[], uv: number[], index: number[], material: MeshBasicMaterial) => {
    const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(points.flat()), 3)); g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2)); g.setIndex(index); return new Mesh(g, material);
  };
  /** Un rectangle posé à plat sur le mur. */
  const flat = (w: Wall, size: [number, number], lift: number, material: MeshBasicMaterial, [from, span] = [[0, 0, 0], [1, 1, 0]] as V[], off: [number, number] = [0, 0]) => {
    const c = [[-1, -1], [1, -1], [1, 1], [-1, 1]]; return mesh(c.map(([a, b]) => spot(w, [off[0] + (a * size[0]) / 2, off[1] + (b * size[1]) / 2, lift])), c.flatMap(([a, b]) => [from[0] + (span[0] * (a + 1)) / 2, from[1] + (span[1] * (b + 1)) / 2]), [0, 1, 2, 0, 2, 3], material);
  };
  /** La feuille. `peel` : de 0, collée, à 1, roulée jusqu'au coin opposé ; `fall` : de 0, au mur, à 1, par terre en `down`. */
  const sheet = (w: Wall, [wide, tall]: [number, number], map: Texture, [from, span]: V[], roll: number, down: V, spin: number, limp: number, cut?: Texture, lit = 1) => {
    const [N, M] = [10, 12], n = (N + 1) * (M + 1), index: number[] = [], uv: number[] = [], long = Math.hypot(wide, tall), way = [wide / long, tall / long];
    for (let j = 0; j <= M; j++) for (let i = 0; i <= N; i++) { uv.push(from[0] + (span[0] * i) / N, from[1] + (span[1] * j) / M); if (i < N && j < M) { const a = j * (N + 1) + i; index.push(a, a + 1, a + N + 2, a, a + N + 2, a + N + 1); } }
    const blank = Array.from({ length: n }, () => [0, 0, 0] as V), tint = shade(w, lit), front = mesh(blank, uv, index, new MeshBasicMaterial({ map, side: BackSide, color: tint, alphaTest: cut ? 0.5 : 0 })), back = new Mesh(front.geometry, new MeshBasicMaterial({ color: tint.clone().multiply(new Color('#e4e0d2')), side: FrontSide, map: cut ?? null, alphaTest: cut ? 0.5 : 0 })); // la pièce est en miroir : l'endroit est l'envers
    front.frustumCulled = back.frustumCulled = false; group.add(front, back);
    const spots = front.geometry.attributes.position as BufferAttribute;
    return {
      set: (peel: number, fall: number, time: number) => {
        const away = [0, 1, 2].reduce((sum, i) => sum + (down[i] - w.at[i]) * w.out[i], 0); // elle ne rentre pas dans le mur
        const reach = long / 2, line = reach - peel * long * 1.02, free = soft((peel - 0.75) / 0.25), k = soft(fall), drop = fall * fall * (1.6 - 0.6 * fall), sway = Math.sin(fall * 8.2) * (1 - fall) * limp, flatten = soft(fall * 1.6);
        const lean90 = lying(w) ? 1 : k, [ca, sa] = [Math.cos(lean90 * Math.PI / 2 + sway * 0.7), Math.sin(lean90 * Math.PI / 2 + sway * 0.7)], [ct, st] = [Math.cos(spin * k), Math.sin(spin * k)];
        for (let j = 0; j <= M; j++) for (let i = 0; i <= N; i++) {
          const [px, py] = [(i / N - 0.5) * wide, (j / M - 0.5) * tall], s = px * way[0] + py * way[1], over = s - line;
          let [along, z] = [s, 0.004];
          if (over > 0) { const a = over / roll; if (a < Math.PI) { along = line + roll * Math.sin(a); z = 0.004 + roll * (1 - Math.cos(a)); } else { along = line - (over - Math.PI * roll); z = 0.004 + 2 * roll; } }
          // en tombant, elle se déplie ; par terre, il reste des plis et un coin relevé
          const crease = limp * (0.012 * Math.abs(Math.sin(px * 31 + py * 17)) + 0.02 * Math.max(0, s / reach - 0.45) * 3), open = flatten * free;
          along += (s - along) * open; z += (crease + 0.05 * limp * Math.sin(px * 9 + time * 5) * (1 - fall) - z) * open;
          const x = px + (along - s) * way[0], y = py + (along - s) * way[1];
          // le mur, puis le sol : elle bascule autour de sa largeur
          const [rx, ry] = [x * ct - y * st, x * st + y * ct], [uy, uz] = [ry * ca + z * sa, -ry * sa + z * ca], p = spot({ ...w, pitch: 0, tilt: (w.tilt ?? 0) * (1 - k) }, [rx + sway * wide * 0.5, 0, Math.max(lying(w) ? -1 : 0.003 - away * k, uz + (k ? tall * 0.5 * Math.sin(k * Math.PI) : 0))]);
          const q = j * (N + 1) + i, h = w.at[1] + (down[1] - w.at[1]) * drop + uy;
          const lean = spot(w, [x, y, z]), t = fall > 0 ? Math.min(1, fall * 12) : 0;
          const f: V = [p[0] + (down[0] - w.at[0]) * k, Math.max(0.006 + z * 0.4, h), p[2] + (down[2] - w.at[2]) * k];
          spots.setXYZ(q, ...(f.map((v, c) => lean[c] + (v - lean[c]) * t) as V));
        }
        spots.needsUpdate = true;
      }
    };
  };

  // --- L'affiche, et l'image qu'elle cachait ---
  const hung: Wall = { at: [AISLE.left + 0.02, 1.88, AISLE.from + 0.55 + 2.5 * 0.82], right: [0, 0, 1], out: [1, 0, 0] }, under = new Group(), color = shade(hung), tape = new MeshBasicMaterial({ color: shade(hung).multiply(new Color('#d8cfa6')), transparent: true, opacity: 0.55, depthWrite: false, side: DoubleSide });
  under.add(flat(hung, [0.4, 0.267], 0.001, new MeshBasicMaterial({ map: print, side: DoubleSide, color: color.clone().multiplyScalar(1.05) }), uvs(PICTURE)));
  for (const [x, y, a] of [[-0.185, 0.128, 0.7], [0.185, 0.128, -0.75], [-0.185, -0.128, -0.7], [0.185, -0.128, 0.8]]) under.add(flat({ ...hung, at: spot(hung, [x, y, 0]), tilt: a }, [0.055, 0.02], 0.0018, tape));
  // ce qui reste de l'affiche, sous son ruban
  for (const [x, y, sx, sy] of [[-1, 1, 0.062, 0.05], [1, 1, 0.034, 0.045], [-1, -1, 0.045, 0.036], [1, -1, 0.05, 0.03]]) {
    const at = (a: number, b: number): V => [x * (0.21 - a * sx), y * (0.28 - b * sy), 0.0022], ring = [[0, 0], [1, 0], [0.72, 0.3], [0.8, 0.52], [0.42, 0.5], [0.3, 0.85], [0, 1]].map(([a, b]) => at(a, b));
    const fan = (points: V[], material: MeshBasicMaterial) => mesh(points.map((p) => spot(hung, p)), points.flatMap(([a, b]) => [a / 0.42 + 0.5, b / 0.56 + 0.5]), [0, 1, 2, 0, 2, 3, 0, 3, 4, 0, 4, 5, 0, 5, 6], material);
    under.add(fan(ring.map(([a, b, c]) => [a - x * 0.004, b - y * 0.004, c - 0.0004]), new MeshBasicMaterial({ color: color.clone().multiply(new Color('#e4e0d2')), side: DoubleSide })), fan(ring, new MeshBasicMaterial({ map: poster, color, side: DoubleSide })));
  }
  under.visible = false; group.add(under);
  const big = sheet(hung, [0.42, 0.56], poster, [[0, 0, 0], [1, 1, 0]], 0.045, [AISLE.left + 0.62, 0.012, hung.at[2] + 0.06], 0.5, 1);
  big.set(0.012, 0, 0);

  // --- Le flyer ---
  if (flyer[0]) {
    const w: Wall = { at: [FLYER.x, (FLYER.low + FLYER.high) / 2, FLYER.z], right: [-1, 0, 0], out: [0, 0, 1], tilt: -0.012 }, [a, b] = [FLYER.width / 2 - 0.006, (FLYER.high - FLYER.low) / 2 - 0.006], map = Object.assign(new TextureLoader().load(flyer[0]), { colorSpace: SRGBColorSpace, magFilter: LinearFilter, minFilter: LinearMipmapLinearFilter, anisotropy: 4 });
    group.add(flat(w, [FLYER.width, FLYER.high - FLYER.low], 0.001, new MeshBasicMaterial({ map, side: DoubleSide, color: shade(w, 1.15) }), [[0, 0, 0], [1, 1, 0]]));
    for (const [x, y, t] of [[-a, b, 0.75], [a, b, -0.7], [-a, -b, -0.8], [a, -b, 0.7]]) group.add(flat({ ...w, at: spot(w, [x, y, 0]), tilt: t }, [0.07, 0.026], 0.0018, tape));
  }

  // --- Les autocollants ---
  const chance = (n: number) => { const v = Math.sin(n * 91.7) * 43758.5; return v - Math.floor(v); };
  interface Sticker { look: Look; w: Wall; size: [number, number]; map: Texture; part: V[]; roll: number; far: number; spin: number; grime?: boolean; /** Un peu plus clair, dans un coin sombre. */ lit?: number; cut?: { back: Texture; print: HTMLImageElement | HTMLCanvasElement; box: number[] }; can: (me: Body) => boolean; /** Collé sur une porte, côté couloir : à quelle distance des gonds. Il la suit quand elle s'entrouvre, à la fin. */ on?: { door: Door; along: number } }
  const stick = ({ look, w, size, map, part, roll, far, spin, grime, lit = 1, cut, can, on }: Sticker) => {
    const [W, H] = size[0] > size[1] ? [50, Math.round((50 * size[1]) / size[0])] : [Math.round((50 * size[0]) / size[1]), 50], glue = Object.assign(document.createElement('canvas'), { width: W, height: H }), pen = glue.getContext('2d')!;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { // la colle, et du papier resté accroché
      const edge = Math.min(x, y, W - 1 - x, H - 1 - y), torn = 0.7 * Math.sin(x * 0.21 + y * 0.55 + 1) + 0.6 * Math.sin(x * 0.47 - y * 0.23) + 0.5 * Math.sin(x * 0.12 + y * 0.9 + 2) + 0.4 * Math.sin(x * 1.3 + y * 0.4) + (chance(x + y * 50) - 0.5) * 0.7;
      if (edge < 1 && chance(x * 3 + y * 71) > 0.5) continue;
      pen.fillStyle = grime ? (torn > 1.1 ? '#8f8b7c' : torn > 0.75 ? '#aaa593' : `rgba(120,116,92,${0.3 + 0.2 * chance(x * 7 + y * 13)})`) : torn > 1.1 ? '#f0ece0' : torn > 0.75 ? '#cfcabb' : `rgba(214,222,206,${0.24 + 0.16 * chance(x * 7 + y * 13)})`; pen.fillRect(x, y, 1, 1);
    }
    const stain = Object.assign(new CanvasTexture(glue), { colorSpace: SRGBColorSpace }), side = on ? -on.door.out * on.door.along : 1, frame = new Group(), trace = flat(on ? { at: [on.along, w.at[1], side * 0.018], right: [-side, 0, 0], out: [0, 0, side], tilt: w.tilt } : w, size, 0.0008, new MeshBasicMaterial({ map: stain, color: shade(w), transparent: true, depthWrite: false, side: DoubleSide }), [[0, 0, 0], [1, 1, 0]]);
    trace.visible = false; frame.add(trace); group.add(frame);
    if (cut) void ('decode' in cut.print ? cut.print.decode() : Promise.resolve()).then(() => { const [x, y, a, b] = cut.box; pen.globalCompositeOperation = 'destination-in'; pen.drawImage(cut.print, x, y, a, b, 0, 0, W, H); stain.needsUpdate = true; }).catch(() => {});
    const down: V = [0, 0.008, 0], near: Body = { x: 0, z: 0, turn: 0, tilt: 0 }, reach = 0.03 + Math.max(...size), down90 = lying(w) ? 1.2 : 0, over = [reach * Math.cos(down90), reach * Math.sin(down90)]; // à plat : on se penche au-dessus
    let swung = -1;
    /** Suit la porte ; une fois décollé, la feuille reste où elle est tombée et seule la colle tourne encore. */
    const follow = (stuck: boolean) => {
      if (on) {
        const { x, z, along, out: way, open } = on.door; if (open === swung) return; swung = open;
        const angle = Math.atan2(-along * Math.cos((open * Math.PI) / 2), way * Math.sin((open * Math.PI) / 2)), [c, s] = [Math.cos(angle), Math.sin(angle)]; // la même que dans room-build.ts
        frame.position.set(x, 0, z); frame.rotation.y = angle; if (!stuck) return;
        w.out = [side * s, 0, side * c]; w.right = [-w.out[2], 0, w.out[0]]; w.at = [x + on.along * c + side * 0.018 * s, w.at[1], z - on.along * s + side * 0.018 * c];
      }
      const { at, out, right } = w; for (const i of [0, 2]) down[i] = at[i] + out[i] * far - right[i] * 0.03;
      Object.assign(near, { x: at[0] + out[0] * over[0], z: at[2] + out[2] * over[0], turn: Math.atan2(-out[0], -out[2]), tilt: -down90 }); leaf.set(0.13, 0, 0);
    };
    const leaf = sheet(w, size, map, part, roll, down, spin, 0.12, cut?.back, lit); follow(true);
    return { look, w, eye: w.at[1] + over[1], trace, leaf, can, follow: on && follow, t: -1, from: { x: 0, z: 0, turn: 0, tilt: 0 } as Body, near };
  };
  const { kiosk, suso, star: stars } = STUCK, here = (place: string) => stuck.includes(place), [far, , wall] = kiosk.tag;
  /** Le regard passe à moins de `wide` radians de l'autocollant. */
  const eyed = (me: Body, [x, y, z]: V, wide: number) => { const flat = Math.hypot(x - me.x, z - me.z), turn = Math.atan2(x - me.x, z - me.z) - me.turn, tilt = Math.atan2(y - EYE, flat) - me.tilt; return flat < 1.25 && Math.hypot(Math.atan2(Math.sin(turn), Math.cos(turn)), tilt) < wide; };
  const stickers: ReturnType<typeof stick>[] = [];
  if (here('kiosk.tag')) stickers.push(stick({ // à côté du tag, vers la porte
    look: 'red', w: { at: kiosk.tag, right: [1, 0, 0], out: [0, 0, -1], tilt: 0.11 }, size: [0.05, 0.03], map: print, part: uvs(STICKER), roll: 0.0042, far: 0.16, spin: 0.9,
    can: (me) => (me.x - mess.front) * mess.out < 0 && me.z > mess.z0 && me.z < mess.z1 && me.tilt > -0.5 && Math.cos(me.turn) > 0.5 && Math.abs(me.x + Math.tan(me.turn) * (wall - me.z) - far) < 0.16
  }));
  const crate: Wall = { at: kiosk.dryer, right: [-1, 0, 0], out: [0, 0, 1], tilt: -0.12 };
  if (here('kiosk.dryer')) stickers.push(stick({ // sur le distributeur blanc, sous la bière, à côté de la porte du club
    look: 'red', w: crate, size: [0.17, 0.102], map: print, part: uvs(STICKER), roll: 0.012, far: 0.3, spin: -0.6,
    can: (me) => me.z > 0.3 && eyed(me, crate.at, 0.24)
  }));
  if (here('kiosk.phone')) { // sur la cloison, dans la cabine du téléphone
    const w: Wall = { at: kiosk.phone, right: [1, 0, 0], out: [0, 0, -1], tilt: 0.09 };
    stickers.push(stick({ look: 'red', w, size: [0.15, 0.09], map: print, part: uvs(STICKER), roll: 0.0105, far: 0.24, spin: 0.7, can: (me) => me.x < BLOCK.right && me.z < w.at[2] && eyed(me, w.at, 0.22) }));
  }
  { // les étoiles, dessinées ici : au bas du grand miroir, sur l'urinoir caché par le muret, et sur la cloison de la cabine au cochon
    const draw = (color: string, edge: string) => { const board = Object.assign(document.createElement('canvas'), { width: 256, height: 256 }), ink = board.getContext('2d')!; ink.scale(2.56, 2.56); ink.lineJoin = 'round'; ink.lineWidth = 9; ink.strokeStyle = edge; ink.fillStyle = color; const shape = new Path2D(`M${STAR.split(' ').join('L')}Z`); ink.stroke(shape); ink.fill(shape); return board; };
    const skin = (board: HTMLCanvasElement) => Object.assign(new CanvasTexture(board), { colorSpace: SRGBColorSpace, magFilter: LinearFilter, minFilter: LinearMipmapLinearFilter, anisotropy: 4 });
    const star = draw('#956c88', '#ffffff'), map = skin(star), back = skin(draw('#ffffff', '#ffffff')), [bar, back9] = [stall.front, stall.out];
    const add = (w: Wall, wide: number, off: number, spin: number, can: (me: Body) => boolean, grime = false) => here(`star.${Object.entries(stars).find(([, at]) => at === w.at)![0]}`) && stickers.push(stick({ look: 'star', w, size: [wide, wide], map, part: [[0, 0, 0], [1, 1, 0]], roll: wide * 0.075, far: off, spin, grime, cut: { back, print: star, box: [0, 0, 256, 256] }, can: (me) => can(me) && eyed(me, w.at, 0.22) }));
    add({ at: stars.mirror, right: [1, 0, 0], out: [0, 0, -1], tilt: 0.2 }, 0.14, 0.34, 0.6, (me) => me.z < BLOCK.from);
    add({ at: stars.left0, right: [0, 0, 1], out: [1, 0, 0], tilt: -0.25, pitch: 0.1 }, 0.075, 0.42, -0.6, (me) => me.x < AISLE.right, true);
    add({ at: stars.stall, right: [1, 0, 0], out: [0, 0, -1], tilt: -0.18 }, 0.13, 0.2, 0.8, (me) => (me.x - bar) * back9 < 0 && me.z > stall.z0 && me.z < stall.z1);
    add({ at: stars.curtain, right: [1, 0, 0], out: [0, 0, -1], tilt: 0.16 }, 0.14, 0.3, -0.5, (me) => me.x > BLOCK.right);
    add({ at: stars.right4, right: [0, 0, -1], out: [-1, 0, 0], tilt: 0.2, pitch: 0.17 }, 0.075, 0.42, 0.7, (me) => me.x < AISLE.right, true);
  }
  if (sheets[0]) {
    const picture = Object.assign(new Image(), { src: sheets[0] }), board = Object.assign(document.createElement('canvas'), { width: 512, height: 256 }), ink = board.getContext('2d')!, back = Object.assign(new CanvasTexture(board), { colorSpace: SRGBColorSpace }), map = Object.assign(new TextureLoader().load(sheets[0]), { colorSpace: SRGBColorSpace, magFilter: LinearFilter, minFilter: LinearMipmapLinearFilter, anisotropy: 4 });
    void picture.decode().then(() => { ink.drawImage(picture, 0, 0); ink.globalCompositeOperation = 'source-in'; ink.fillStyle = '#fff'; ink.fillRect(0, 0, 512, 256); back.needsUpdate = true; }).catch(() => {});
    const add = (place: string, look: Look, w: Wall, size: [number, number], box: number[], off: number, spin: number) => here(place) && stickers.push(stick({ look, w, size, map, part: uvs(box), roll: 0.0045, far: off, spin, grime: true, cut: { back, print: picture, box }, can: (me) => me.x < AISLE.right && eyed(me, w.at, 0.2) }));
    add('kiosk.right2', 'black', { at: kiosk.right2, right: [0, 0, -1], out: [-1, 0, 0], tilt: -0.24, pitch: 0.17 }, [0.05, 0.03], BLACK, 0.4, -0.7); // sur la céramique, en haut
    add('suso.left3', 'suso', { at: suso.left3, right: [0, 0, 1], out: [1, 0, 0], tilt: 0.1, pitch: 0.1 }, [0.1, 0.0456], CUT, 0.42, 0.8);
    const bench: Wall = { at: suso.bench, right: [0, 0, 1], out: [1, 0, 0], tilt: 0.16, pitch: Math.PI / 2 };
    if (here('suso.bench')) stickers.push(stick({ look: 'suso', w: bench, size: [0.22, 0.1], lit: 1.15, map, part: uvs(CUT), roll: 0.013, far: 0.42, spin: -0.5, cut: { back, print: picture, box: CUT }, can: (me) => me.z < STUB.z && eyed(me, bench.at, 0.26) }));
    const more = (w: Wall, off: number, spin: number, can: (me: Body) => boolean) => stickers.push(stick({ look: 'suso', w, size: [0.2, 0.091], map, part: uvs(CUT), roll: 0.012, far: off, spin, cut: { back, print: picture, box: CUT }, can: (me) => can(me) && eyed(me, w.at, 0.22) }));
    if (here('suso.pillar')) more({ at: suso.pillar, right: [0, 0, 1], out: [1, 0, 0], tilt: 0.12 }, 0.34, -0.6, (me) => me.x > 0.35 && me.z < STUB.z);
    if (here('suso.under2')) more({ at: suso.under2, right: [1, 0, 0], out: [0, 0, -1], tilt: -0.1 }, 0.24, 0.6, (me) => me.x < BLOCK.right && me.z < suso.under2[2]);
    if (here('kiosk.corner')) { // à droite de l'affiche, près des distributeurs
      const w: Wall = { at: kiosk.corner, right: [1, 0, 0], out: [0, 0, -1], tilt: -0.1 };
      stickers.push(stick({ look: 'black', w, size: [0.16, 0.096], lit: 1.25, map, part: uvs(BLACK), roll: 0.011, far: 0.3, spin: -0.7, cut: { back, print: picture, box: BLACK }, can: (me) => me.z < ROW.from && eyed(me, w.at, 0.22) }));
    }
    if (shut && here('suso.shut')) { // côté couloir, sur une porte qui ne s'ouvre pas
      const w: Wall = { at: [0, 1.52, 0], right: [0, 0, 0], out: [0, 0, 0], tilt: -0.13 };
      stickers.push(stick({ look: 'suso', w, size: [0.22, 0.1], map, part: uvs(CUT), roll: 0.013, far: 0.34, spin: 0.7, cut: { back, print: picture, box: CUT }, on: { door: shut, along: shut.width * 0.43 },
        can: (me) => !shut.open && (me.x - w.at[0]) * shut.out > 0.05 && eyed(me, w.at, 0.22) }));
    }
  }

  // --- Où l'on en est : -1, encore collé ; sinon depuis combien de temps ---
  const TEAR = 1.25, POSTER = 5.2, PEEL = 1.35, AWAY = 3.1;
  const LAND = 2.85, peeled: Look[] = [];
  let [rip, low] = [-1, 0], from: Body = { x: 0, z: 0, turn: 0, tilt: 0 };
  const done = new Set<string>(), once = (name: string, act: () => void) => { if (!done.has(name)) { done.add(name); act(); } };
  const lead = (me: Body, a: Body, b: Body, k: number) => { for (const key of ['x', 'z', 'tilt'] as const) me[key] = a[key] + (b[key] - a[key]) * k; me.turn = a.turn + Math.atan2(Math.sin(b.turn - a.turn), Math.cos(b.turn - a.turn)) * k; };
  const before: Body = { x: AISLE.left + 0.8, z: hung.at[2], turn: -Math.PI / 2, tilt: 0.27 };

  const self = {
    noise: (() => {}) as (what: Noise, loud?: number) => void,
    /** Un autocollant touche le sol : ceux de la même série déjà décollés, dans l'ordre, et combien il y en a en tout. */
    landed: (() => {}) as (looks: Look[], of: number) => void,
    /** On en décolle un, il n'est pas encore tombé. */
    get busy() { return stickers.some((s) => s.t >= 0 && s.t < LAND); },
    /** On ne marche plus : la vue est guidée. */
    get still() { return (rip >= 0 && rip < POSTER) || stickers.some((s) => s.t >= 0 && s.t < AWAY); },
    get low() { return low; },
    get state() { return { rip, peel: stickers[0].t, peels: stickers.map((s) => s.t) }; },
    spots: (me: Body): Spot[] => {
      if (self.still) return [];
      if (rip < 0 && me.x < 1.3 && Math.abs(me.z - hung.at[2]) < 0.75 && Math.abs(me.z + (me.x - hung.at[0]) / Math.tan(-me.turn) - hung.at[2]) < 0.26 && Math.sin(me.turn) < -0.5) return [{ word: 'rip', x: hung.at[0], z: hung.at[2], act: () => { rip = 0; from = { ...me }; } }];
      for (const s of stickers) if (s.t < 0 && s.can(me)) return [{ word: 'peel', x: s.w.at[0], z: s.w.at[2], act: () => { s.t = 0; s.from = { ...me }; } }];
      return [];
    },
    live: (dt: number, me: Body, calm: boolean) => {
      if (rip >= 0 && rip < POSTER + 3) {
        const was = rip; rip += dt; const t = rip - 0.6;
        if (rip < POSTER) lead(me, from, before, calm ? 1 : soft(rip / 0.9)); // on reste devant, le temps de voir
        if (t > 0) once('tear', () => { under.visible = true; self.noise('tear'); });
        if (t > TEAR + 1.0) once('land', () => self.noise('paper', 0.7));
        if (was < POSTER) big.set(calm ? (t > 0 ? 1 : 0.012) : 0.012 + 0.988 * Math.min(1, Math.max(0, t / TEAR)) ** 1.7, calm ? (t > 0 ? 1 : 0) : Math.min(1, Math.max(0, (t - TEAR * 0.86) / 1.25)), rip);
      }
      for (const s of stickers) s.follow?.(s.t < 0);
      for (const s of stickers) if (s.t >= 0 && s.t < AWAY) {
        const was = s.t, t = s.t += dt, k = calm ? (t < AWAY - 0.7 ? 1 : 0) : soft(t / 0.9) * (1 - soft((t - AWAY + 0.95) / 0.95)); lead(me, s.from, s.near, k); low = (EYE - s.eye) * k;
        if (was <= 1.35 && t > 1.35) { s.trace.visible = true; self.noise('tear', 0.35); }
        s.leaf.set(calm ? (t > 1.35 ? 1 : 0.13) : 0.13 + 0.87 * soft((t - 1.35) / (PEEL * 0.62)), calm ? (t > 1.35 ? 1 : 0) : Math.min(1, Math.max(0, (t - 2.1) / 0.75)), t);
        if (was < LAND && t >= LAND) { peeled.push(s.look); const same = (look: Look) => family(look) === family(s.look); self.landed(peeled.filter(same), stickers.filter((o) => same(o.look)).length); }
        if (t >= AWAY) { low = 0; s.leaf.set(1, 1, 0); lead(me, s.from, s.from, 1); }
      }
    }
  };
  return self;
};
export type Papers = NonNullable<ReturnType<typeof buildPapers>>;
