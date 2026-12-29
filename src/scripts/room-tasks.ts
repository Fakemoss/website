// Les tâches secrètes des toilettes : nettoyer la cabine taguée ou en rajouter, s'asseoir dans une autre. Rien ne les annonce, seuls de petits mots apparaissent de près.
// Quand tout est fait, toutes les chasses partent et les portes verrouillées s'entrouvrent (`finale`).
import { AdditiveBlending, BufferAttribute, type BufferGeometry, CanvasTexture, Color, CylinderGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, NearestFilter, PlaneGeometry, Quaternion, RingGeometry, SRGBColorSpace, Scene, SphereGeometry, SplineCurve, Vector2, Vector3 } from 'three';
import type { Bowl, Door } from './room-build';
import { buildPig } from './room-pig';
import { BASIN, BLOCK, ROW, TAPS } from './room-map';

type V = [number, number, number];
/** Une cabine : sa façade, son fond, vers où elle s'ouvre, son milieu et ses cloisons. */
export interface Place { front: number; back: number; out: number; mid: number; z0: number; z1: number }
export type Noise = 'kick' | 'paper' | 'spray' | 'plop' | 'lock' | 'push' | 'pee' | 'scrub' | 'wash' | 'blow' | 'sip' | 'clink' | 'slam' | 'grunt' | 'tap' | 'thunder';
export type TaskWord = 'kick' | 'unroll' | 'throw' | 'pick' | 'roll' | 'tidy' | 'spray' | 'scrub' | 'lock' | 'sit' | 'push' | 'wipe' | 'pee' | 'wash' | 'blow' | 'drink';
export interface Spot { word: TaskWord; x: number; z: number; act: () => void }
export interface Body { x: number; z: number; turn: number; tilt: number }
interface Kit { group: Group; light: (at: V, normal: V) => V; mess: Place; seat: Place; bowl: Bowl; stalls: Bowl[]; doors: Door[]; neons: Mesh<BufferGeometry, MeshBasicMaterial>[] }

const soft = (u: number) => { const k = Math.min(1, Math.max(0, u)); return k * k * (3 - 2 * k); };

// --- La bombe rouge. Lettres en traits : largeur, puis points (y vers le haut, capitales de 1,75) ---
const LETTERS: Record<string, [number, V2[][]]> = {
  A: [1.25, [[[0, -0.05], [0.35, 0.9], [0.62, 1.8]], [[0.62, 1.8], [0.85, 0.9], [1.2, -0.1]], [[0.1, 0.55], [0.6, 0.66], [1.15, 0.6]]]],
  B: [1.1, [[[0.14, 1.78], [0.16, 0.9], [0.12, 0]], [[0.05, 1.72], [0.65, 1.8], [0.85, 1.4], [0.6, 1], [0.2, 0.93]], [[0.2, 0.93], [0.85, 0.85], [0.98, 0.35], [0.6, 0], [0.05, 0.02]]]],
  C: [1.1, [[[1, 1.45], [0.65, 1.8], [0.12, 1.2], [0.2, 0.3], [0.65, -0.02], [1.05, 0.25]]]]
};
type V2 = [number, number];
const WIDE = 0.84, TALL = 0.504;

/** Le tag qui se peint : `aim(n)` demande les n premières lettres, `live` avance la bombe puis fait couler la peinture. */
const makeTag = (text: string, seed: number, shade: V) => {
  const chance = (n: number) => { const v = Math.sin(seed * 91.7 + n * 47.3) * 43758.5; return v - Math.floor(v); };
  const board = Object.assign(document.createElement('canvas'), { width: 200, height: 120 }), pen = board.getContext('2d')!;
  const size = 184 / [...text].reduce((sum, c) => sum + LETTERS[c][0] + 0.2, 0), unit = Math.min(size, 37), lean = 0.02 + chance(1) * 0.12, slope = -0.02 - chance(2) * 0.06;
  let x = 10; const ends: number[] = [], dabs: V[] = [], drips: { x: number; y: number; long: number; after: number }[] = [];
  [...text].forEach((c, i) => {
    const [wide, lines] = LETTERS[c], drop = (chance(10 + i) - 0.5) * 7, grow = unit * (0.94 + chance(20 + i) * 0.12);
    let low: V2 = [0, 0];
    for (const line of lines) for (const p of new SplineCurve(line.map(([a, b]) => new Vector2(a, b))).getPoints(34)) {
      const at: V2 = [x + (p.x + p.y * lean) * grow, 94 + drop - p.y * grow + (x + p.x * grow) * slope];
      dabs.push([at[0], at[1], 4.5]); if (at[1] > low[1]) low = at;
    }
    ends.push(dabs.length); if (chance(30 + i) > 0.25) drips.push({ x: low[0], y: low[1], long: Math.min(118 - low[1], 9 + chance(40 + i) * 18), after: dabs.length });
    x += (wide + 0.2) * unit;
  });
  const map = Object.assign(new CanvasTexture(board), { colorSpace: SRGBColorSpace, magFilter: NearestFilter });
  const plane = new PlaneGeometry(WIDE, TALL), uv = plane.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setX(i, 1 - uv.getX(i)); // le plan est en miroir, les lettres non
  const mesh = new Mesh(plane, new MeshBasicMaterial({ map, color: new Color(...(shade.map((v) => Math.min(1.1, 0.35 + v * 0.65)) as V)), transparent: true, depthWrite: false, side: DoubleSide }));
  mesh.renderOrder = 1; mesh.visible = false;
  let [now, goal, wet, wiped, wipe] = [0, 0, 0, 0, 0];
  return {
    mesh,
    get busy() { return now < goal || wipe < wiped; },
    /** Un coup d'éponge : au troisième, il ne reste rien. */
    scrub: () => { wiped++; },
    aim: (letters: number) => { goal = ends[Math.min(letters, ends.length) - 1]; wet = 0; mesh.visible = true; },
    live: (dt: number, calm: boolean) => {
      if (wipe < wiped) {
        const to = calm ? wiped : Math.min(wiped, wipe + dt / 0.75);
        pen.globalCompositeOperation = 'destination-out';
        for (; wipe < to; wipe += 1 / 90) { // des allers-retours de haut en bas
          const u = wipe % 1, [a, b] = [100 + 100 * Math.cos(u * Math.PI * 13 + wiped), u * 128], sponge = pen.createRadialGradient(a, b, 0, a, b, 24);
          sponge.addColorStop(0, 'rgba(0,0,0,0.42)'); sponge.addColorStop(1, 'rgba(0,0,0,0)'); pen.fillStyle = sponge; pen.fillRect(a - 24, b - 24, 48, 48);
        }
        wipe = to; pen.globalCompositeOperation = 'source-over';
        if (wipe >= 3) { pen.clearRect(0, 0, 200, 120); mesh.visible = false; now = goal = wet = wiped = wipe = 0; }
        map.needsUpdate = true;
        return;
      }
      if (!mesh.visible || (now >= goal && wet > 1)) return;
      const to = calm ? goal : Math.min(goal, now + dt * 330);
      for (; now < to; now++) {
        const [a, b, r] = dabs[Math.floor(now)];
        if (Math.floor(now) % 4 === 0) { const mist = pen.createRadialGradient(a, b, 0, a, b, r * 2.9); mist.addColorStop(0, 'rgba(214,22,30,0.1)'); mist.addColorStop(1, 'rgba(214,22,30,0)'); pen.fillStyle = mist; pen.fillRect(a - 14, b - 14, 28, 28); }
        pen.fillStyle = '#d6161e'; pen.beginPath(); pen.arc(a, b, r, 0, 7); pen.fill();
      }
      if (now >= goal) wet += calm ? 2 : dt / 1.4;
      pen.fillStyle = '#c4141c';
      for (const d of drips) if (d.after <= now) pen.fillRect(Math.round(d.x) - 1, d.y, 2, d.long * (d.after === goal ? soft(wet) : 1));
      map.needsUpdate = true;
    }
  };
};

export const buildTasks = ({ group, light, mess, seat, bowl, stalls, doors, neons }: Kit) => {
  /** Assigné par room.ts : les bruits, la chasse, et si la vue est trouble. */
  const hooks = { noise: (_: Noise): (() => void) => () => {}, flush: (_: number) => {}, dizzy: () => false, candles: () => false, phone: () => false };
  const inside = (p: Place, me: Body) => (me.x - p.front) * p.out < 0 && me.z > p.z0 && me.z < p.z1;

  // --- 1. La cabine taguée, en désordre à l'arrivée. On range le sol, on tague la cloison ou on la frotte ; une fois propre, on peut tout resalir ---
  const { back, out, mid, z0 } = mess;
  const at = (far: number, y: number, side: number) => new Vector3(back + out * far, y, mid + side), up = new Vector3(0, 1, 0);
  const toward = (x: number, y: number, z: number) => new Quaternion().setFromUnitVectors(up, new Vector3(out * x, y, z).normalize());
  /** Une pièce éclairée comme le reste ; sa lumière ne change pas quand elle tombe. */
  const piece = (g: BufferGeometry, color: string, lit: Vector3) => {
    const flat = g.index ? g.toNonIndexed() : g, n = flat.attributes.normal, c: number[] = [], tint = new Color(color), whole = new Map<string, V>();
    for (let i = 0; i < n.count; i++) {
      const normal: V = [n.getX(i), n.getY(i), n.getZ(i)], key = normal.map((v) => v.toFixed(1)).join(), l = whole.get(key) ?? whole.set(key, light([lit.x, lit.y + 0.1, lit.z], normal)).get(key)!;
      c.push(tint.r * (0.12 + l[0]), tint.g * (0.12 + l[1]), tint.b * (0.12 + l[2]));
    }
    flat.setAttribute('color', new BufferAttribute(new Float32Array(c), 3));
    return new Mesh(flat, new MeshBasicMaterial({ vertexColors: true, side: DoubleSide }));
  };
  interface Fall { thing: Mesh | Group; p: [Vector3, Vector3]; q: [Quaternion, Quaternion]; wait: number; last: number; hop: number; t: number; down: boolean; hidden: boolean }
  const falls: Record<'kick' | 'unroll' | 'throw', Fall[]> = { kick: [], unroll: [], throw: [] };
  const drop = (when: keyof typeof falls, thing: Mesh | Group, p: Fall['p'], q: Fall['q'], wait: number, last: number, hop: number, hidden = false) => { thing.position.copy(p[1]); thing.quaternion.copy(q[1]); group.add(thing); falls[when].push({ thing, p, q, wait, last, hop, t: wait + last, down: true, hidden }); };
  const stand = new Quaternion(), nook = z0 + 0.16 - mid;
  drop('kick', piece(new CylinderGeometry(0.055, 0.048, 0.15, 9, 1), '#e9ece4', at(0.5, 0.2, nook)), [at(0.33, 0.075, nook), at(0.5, 0.056, -0.31)], [stand, toward(0.76, 0, 0.65)], 0, 0.5, 0.1);
  const brush = new Group();
  brush.add(piece(new CylinderGeometry(0.012, 0.012, 0.42, 6), '#e9ece4', at(0.5, 0.3, nook)), piece(new CylinderGeometry(0.034, 0.034, 0.1, 8).translate(0, -0.2, 0), '#d9dcd2', at(0.5, 0.3, nook)));
  drop('kick', brush, [at(0.33, 0.27, nook), at(0.92, 0.034, -0.12)], [stand, toward(0.4, 0, -0.92)], 0.04, 0.62, 0.22);
  const roll = piece(new CylinderGeometry(0.055, 0.055, 0.1, 10, 1), '#f2f1ea', at(0.3, 1.2, 0.03));
  drop('unroll', roll, [at(0.1, 1.105, 0.03), at(0.62, 0.055, 0.32)], [toward(0.93, 0, 0.36), toward(0.25, 0, 0.97)], 0, 0.55, 0.12);
  const strip: V2[] = [[0.64, 0.32], [0.86, 0.29], [1.02, 0.2], [1.24, 0.17], [1.36, 0.06]], ribbon = strip.slice(1).map(([c, d], i) => {
    const [a, b] = strip[i], long = Math.hypot(c - a, d - b), m = piece(new PlaneGeometry(long + 0.03, 0.095).rotateX(-Math.PI / 2).translate(long / 2, 0, 0), i % 2 ? '#e2e2d8' : '#f2f1ea', at((a + c) / 2, 0.05, (b + d) / 2));
    m.position.copy(at(a, 0.014 + i * 0.002, b)); m.rotation.y = -Math.atan2(d - b, out * (c - a)); group.add(m); return m;
  });
  for (const [i, [far, side, r]] of ([[0.74, -0.2, 0.034], [1.12, -0.22, 0.04], [0.45, 0.3, 0.032], [1.2, 0.33, 0.03], [1.42, -0.12, 0.036]] as V[]).entries()) {
    const ball = piece(new SphereGeometry(r, 5, 4).scale(1.15, 0.8, 0.95), '#e9e8df', at(far, 0.1, side));
    drop('throw', ball, [at(1.05, 1.15, 0.05), at(far, r * 0.8, side)], [toward(0.3, 1, i), stand], i * 0.11, 0.55, 0.16, true);
  }
  const can = new Group(), canAt = at(0.1, 1.05, -0.2);
  can.add(piece(new CylinderGeometry(0.033, 0.033, 0.16, 10).translate(0, 0.08, 0), '#c9151d', canAt), piece(new CylinderGeometry(0.018, 0.031, 0.022, 10).translate(0, 0.171, 0), '#c4c9c2', canAt), piece(new CylinderGeometry(0.012, 0.012, 0.022, 8).translate(0, 0.192, 0), '#e9ece4', canAt));
  can.position.copy(canAt); group.add(can);
  const paint = (seed: number, place: Vector3, turn: number, normal: V, size: number) => {
    const tag = makeTag('ACAB', seed, light([place.x + normal[0] * 0.1, place.y, place.z + normal[2] * 0.1], normal));
    tag.mesh.position.copy(place); tag.mesh.rotation.y = turn; tag.mesh.scale.setScalar(size); group.add(tag.mesh);
    return tag;
  };
  // au fond, le tag est là depuis toujours et ne s'efface pas
  const rear = paint(3, at(0.034, 1.7, 0), (out * Math.PI) / 2, [out, 0, 0], 1);
  rear.aim(4); rear.live(0, true);
  // sur la cloison, on en ajoute un, lettre par lettre ; celui-là s'efface en trois coups d'éponge
  const extra = paint(8, new Vector3(back + out * 0.82, 1.62, mess.z1 - 0.032), Math.PI, [0, 0, -1], 0.64);
  let [letters, rubs] = [0, 0];
  const mark = () => {
    if (letters < 4) { extra.aim(++letters); hooks.noise('spray'); return; }
    extra.scrub(); hooks.noise('scrub'); if (++rubs === 3) letters = rubs = 0;
  };
  // le sol : 3 en désordre, 0 rangé
  let [level, dirty, hold, unrolled, cared] = [3, true, 0, 5, false];
  const ORDER = ['kick', 'unroll', 'throw'] as const, BACK = ['tidy', 'roll', 'pick'] as const;
  const floor = (): TaskWord => (dirty ? BACK[level - 1] : ORDER[level]);
  const stir = () => {
    const which = ORDER[dirty ? level - 1 : level];
    for (const f of falls[which]) f.down = !dirty;
    hooks.noise(which === 'kick' ? 'kick' : 'paper'); hold = 0.55;
    level += dirty ? -1 : 1; if (level === 0 || level === 3) dirty = level === 3;
  };

  // --- 2. La cabine où l'on s'assoit : il faut d'abord s'y enfermer ---
  const door = doors.find((d) => d.mid === seat.mid && d.out === seat.out)!;
  bowl.shy = true;
  const pig = buildPig({ group, light, back: seat.back, out: seat.out, mid: seat.mid, x: bowl.x });
  /** La chasse partie, le cochon attend que l'eau soit claire. Une fois là, la cuvette est prise. */
  let [rising, met, peek] = [-1, false, 0];
  const chair = { x: seat.back + seat.out * 0.5, z: seat.mid }, foot = { x: seat.back + seat.out * 0.96, z: seat.mid };
  const sit = { on: false, low: 0, pushes: 0, wiped: false, plop: -1, tense: 0, rest: 0 };
  let glide: { from: Body; to: Body; t: number; low: [number, number]; quick?: number; then?: () => void } | undefined, relieved = false;
  const go = (me: Body, to: Body, low: number) => { to.turn += Math.PI * 2 * Math.round((me.turn - to.turn) / (Math.PI * 2)); glide = { from: { x: me.x, z: me.z, turn: me.turn, tilt: me.tilt }, to, t: 0, low: [sit.low, low] }; };
  const rise = (me: Body, turn: number, tilt = 0) => { sit.on = false; go(me, { ...foot, turn, tilt }, 0); };

  // --- Aux urinoirs de gauche (les autres sont adossés aux cabines) : un filet, vu d'en haut, qui faiblit puis s'arrête par à-coups. On ne voit que lui. S'éloigner l'arrête ---
  const PEE = 5.4, BITS = 22, pee = { at: undefined as Bowl | undefined, t: 0, from: new Vector3(), hush: () => {} };
  const streamAt = new BufferAttribute(new Float32Array(BITS * 18), 3), streamColor = new BufferAttribute(new Float32Array(BITS * 18), 3), stream = new Mesh(new PlaneGeometry(), new MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.88, side: DoubleSide }));
  stream.geometry.deleteAttribute('uv'); stream.geometry.deleteAttribute('normal'); stream.geometry.setIndex(null); stream.geometry.setAttribute('position', streamAt); stream.geometry.setAttribute('color', streamColor);
  stream.frustumCulled = false; stream.visible = false; stream.renderOrder = 2; group.add(stream);
  /** Force du jet à l'instant t : il part, tient, faiblit, puis deux derniers à-coups. */
  const flow = (t: number) => (t < 3.9 ? Math.min(1, t / 0.35) * (1 - 0.3 * soft((t - 2.6) / 1.3)) : 0.55 * Math.max(0, Math.sin((t - 3.9) * 4.19)) * (1 - (t - 3.9) / 1.9));
  const done = () => { const u = pee.at; if (!u) return; pee.at = undefined; stream.visible = false; pee.hush(); u.shy = false; };
  const pour = (dt: number, me: Body, calm: boolean) => {
    const u = pee.at;
    if (!u) return;
    if (!glide) pee.t += dt;
    if (pee.t > PEE || (!glide && Math.hypot(me.x - (u.x + u.out * 0.4), me.z - u.z) > 0.22)) return done();
    me.tilt = Math.max(-0.62, me.tilt); // le départ du jet reste hors de l'image
    const force = flow(pee.t), wall = u.x - u.out * 0.25, sway = calm ? 0 : Math.sin(pee.t * 2.1) * 0.018, head = Math.min(1, pee.t / 0.3);
    stream.visible = force > 0.06; u.stain!(soft(pee.t / 3.6) * 0.9);
    const a = [me.x - u.out * 0.16, 0.98, me.z], b = [wall + u.out * (0.1 + (1 - force) * 0.1), 0.8, u.z + sway], l = light([wall + u.out * 0.3, 1, u.z], [u.out, 0, 0]);
    const spot = (k: number) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k + (0.32 + 0.24 * force) * k * (1 - k), a[2] + (b[2] - a[2]) * k + (calm ? 0 : Math.sin(k * 9 - pee.t * 17) * 0.0035)];
    for (let i = 0; i < BITS; i++) {
      const [p, q] = [spot((i / BITS) * head), spot(((i + 1) / BITS) * head)], w = 0.0078 * (0.55 + force * 0.5) * (1 + (calm ? 0 : 0.3 * Math.sin(i * 1.9 - pee.t * 31)));
      [[p, -1], [p, 1], [q, 1], [p, -1], [q, 1], [q, -1]].forEach(([at, side], v) => { const [x, y, z] = at as number[]; streamAt.setXYZ(i * 6 + v, x, y, z + (side as number) * w); });
      const shine = (calm ? 0.8 : 0.78 + 0.3 * Math.max(0, Math.sin(i * 1.3 - pee.t * 24)));
      for (let v = 0; v < 6; v++) streamColor.setXYZ(i * 6 + v, 1.02 * shine * (0.4 + l[0] * 0.6), 0.9 * shine * (0.4 + l[1] * 0.6), 0.38 * shine * (0.4 + l[2] * 0.6));
    }
    streamAt.needsUpdate = streamColor.needsUpdate = true;
  };

  // --- Au lavabo : le robinet le plus proche coule, l'eau ride le fond et éclabousse un peu. S'éloigner le ferme. Quand la vue est trouble, on se penche pour y boire ---
  const WASH = 4.8, wash = { t: -1, hush: () => {}, drink: false, sips: 0, x: 0, z: 0 }, tap = new Group(), lit = light([BASIN.x, 1.1, BASIN.z], [0, 1, 0]);
  const wet = (r: number, g: number, b: number, opacity: number) => new MeshBasicMaterial({ color: new Color(r * (0.45 + lit[0] * 0.55), g * (0.45 + lit[1] * 0.55), b * (0.45 + lit[2] * 0.55)), transparent: true, opacity, side: DoubleSide, depthWrite: false });
  const jet = new Mesh(new CylinderGeometry(0.009, 0.013, 0.25, 7, 1, true).translate(0, -0.125, 0), wet(0.72, 0.95, 0.98, 0.8)), core = new Mesh(new CylinderGeometry(0.004, 0.005, 0.25, 5, 1, true).translate(0, -0.125, 0), wet(1, 1.1, 1.1, 1));
  const puddle = new Mesh(new RingGeometry(0, 0.13, 14).rotateX(-Math.PI / 2), wet(0.45, 0.72, 0.76, 0.5)), rings = [0, 1, 2].map(() => new Mesh(new RingGeometry(0.84, 1, 16).rotateX(-Math.PI / 2), wet(0.85, 1.05, 1.05, 0.7)));
  const drops = [...Array(7)].map(() => new Mesh(new SphereGeometry(0.006, 4, 3), wet(0.9, 1.08, 1.1, 0.95)));
  jet.position.y = core.position.y = 0.245; puddle.position.y = 0.004; tap.add(puddle, ...rings, jet, core, ...drops); tap.visible = false; group.add(tap);
  const dry = (me: Body) => {
    if (wash.t < 0) return;
    wash.t = -1; tap.visible = false; wash.hush();
    if (wash.drink) { wash.drink = false; go(me, { x: wash.x, z: wash.z, turn: me.turn, tilt: -0.12 }, 0); } // on se redresse
  };
  const rinse = (dt: number, me: Body, calm: boolean) => {
    if (wash.t < 0) return;
    if (!glide) wash.t += dt;
    if (wash.t > WASH) return dry(me);
    if (wash.drink && wash.sips < 3 && wash.t > 0.35 + wash.sips * 1.2) { wash.sips++; hooks.noise('sip'); }
    const t = wash.t, run = soft(t / 0.25) * (1 - soft((t - WASH + 0.7) / 0.25)), left = 1 - soft((t - WASH + 0.5) / 0.5), time = calm ? 0.4 : t;
    tap.visible = t > 0;
    jet.scale.set(run * (1 + (calm ? 0 : 0.14 * Math.sin(t * 39))), Math.max(0.01, soft(t / 0.16)), run); core.scale.copy(jet.scale); core.position.x = calm ? 0 : Math.sin(t * 27) * 0.002;
    jet.visible = core.visible = run > 0.05;
    puddle.scale.setScalar(0.3 + 0.7 * soft(t / 1.2) * left); puddle.material.opacity = 0.5 * left;
    rings.forEach((ring, i) => { const u = (time * 1.5 + i / 3) % 1; ring.scale.setScalar(0.02 + u * 0.11); ring.position.y = 0.007; ring.material.opacity = 0.7 * (1 - u) * left; });
    drops.forEach((drop, i) => { const u = (time * 2.6 + i * 0.37) % 1, way = i * 2.4 + Math.floor(time * 2.6 + i * 0.37), far = 0.03 + u * 0.075; drop.visible = run > 0.5 && !calm; drop.position.set(Math.sin(way) * far, 0.01 + Math.sin(Math.PI * u) * (0.03 + (i % 3) * 0.014), Math.cos(way) * far); });
  };

  // --- Les trois choses à faire, dans n'importe quel ordre : s'enfermer et tirer la chasse, souffler les bougies, déverrouiller le téléphone. Le compteur sous la montre les suit. ---
  const quest = { seat: false, candles: false, phone: false };
  // --- La fin, une seule fois : les chasses, la lumière qui vacille, les portes verrouillées qui s'entrouvrent puis claquent. À la dernière, le noir : deux néons restent, puis les autres reviennent un par un. ---
  const ajar = doors.filter((d) => d.ajar && !d.taken), BLACK = 5.1, HOLD = 1.35, EACH = 0.3;
  const kept = [2, 1], others = neons.map((_, i) => i).filter((i) => !kept.includes(i)), END = BLACK + HOLD + others.length * EACH + 0.8;
  const tubes = neons.map((m) => m.material.color.clone()), shut = ajar.map((_, i) => BLACK - 0.12 - 1.9 * ((ajar.length - 1 - i) / Math.max(1, ajar.length - 1)) ** 1.3), slammed = new Set<number>();
  // les deux néons qui restent, redessinés dans le noir, avec leur halo et un peu de lumière au sol
  const lamps = new Scene(), glows: MeshBasicMaterial[] = [];
  {
    const c = Object.assign(document.createElement('canvas'), { width: 64, height: 64 }), pen = c.getContext('2d')!, round = pen.createRadialGradient(32, 32, 0, 32, 32, 32);
    [[0, 1], [0.25, 0.5], [0.6, 0.12], [1, 0]].forEach(([at, k]) => round.addColorStop(at, `rgba(255,255,255,${k})`)); pen.fillStyle = round; pen.fillRect(0, 0, 64, 64);
    const map = new CanvasTexture(c), whole = new Group(); whole.scale.z = -1; lamps.add(whole);
    for (const i of kept) {
      const { x, y, z } = neons[i].position, tube = new Mesh(neons[i].geometry, new MeshBasicMaterial({ color: '#eafff6', transparent: true })); tube.rotation.x = Math.PI / 2; tube.position.set(x, y, z);
      const flat = (wide: number, long: number, high: number, color: string) => { const m = new Mesh(new PlaneGeometry(wide, long).rotateX(-Math.PI / 2), new MeshBasicMaterial({ map, color, transparent: true, blending: AdditiveBlending, depthWrite: false, side: DoubleSide })); m.position.set(x, high, z); return m; };
      const floor = flat(2.4, 3.6, 0.02, '#2c5a48'), ceiling = flat(2, 3, y + 0.25, '#4f8f78');
      const halo = new Mesh(new PlaneGeometry(0.9, 0.9), new MeshBasicMaterial({ map, color: '#6fae98', transparent: true, blending: AdditiveBlending, depthWrite: false, side: DoubleSide })); halo.position.set(x, y, z);
      whole.add(floor, ceiling, halo, tube); for (const m of [tube, floor, ceiling, halo]) glows.push(m.material);
    }
  }
  let [ready, final] = [0, -1];
  const finale = (dt: number, me: Body, free: boolean, calm: boolean) => {
    quest.seat = relieved; quest.candles ||= hooks.candles(); quest.phone ||= hooks.phone();
    if (final < 0) {
      if (!quest.seat || !quest.candles || !quest.phone) return;
      const out = me.z < BLOCK.from - 0.2 ? me.z > 0.6 : me.x > BLOCK.right + 0.5 && me.x < ROW.left - 0.35; // dans le couloir ou à l'entrée, pour voir les portes
      ready = free && out ? ready + dt : 0;
      if (ready < 1.6) return;
      final = 0; hooks.flush(0);
    }
    if (final > END) return;
    final = Math.min(END + 0.01, final + dt);
    ajar.forEach((d, i) => {
      const k = soft((final - 0.7 - i * 0.22) / (calm ? 1.6 : 0.8)) * (1 - (calm ? soft((final - shut[i] + 0.6) / 1.2) : Math.min(1, Math.max(0, (final - shut[i]) / 0.12)) ** 2));
      if (d.open !== k * 0.42) d.ajar!(k * 0.42);
      if (!calm && !slammed.has(i) && final >= shut[i] + 0.1) { slammed.add(i); hooks.noise('slam'); }
    });
    // la part de lumière de chaque néon : 0 dans le noir
    const power = (i: number) => {
      if (kept.includes(i)) return 1;
      const back = BLACK + HOLD + others.indexOf(i) * EACH;
      return calm ? 1 - soft((final - BLACK + 1) / 1.2) + soft((final - back) / 1.2) : final < BLACK ? 1 : soft((final - back) / 0.16);
    };
    neons.forEach((m, i) => m.material.color.copy(tubes[i]).multiplyScalar(Math.min(1, 0.04 + 0.96 * power(i))));
    const on = others.reduce((sum, i) => sum + Math.min(1, power(i)), 0) / Math.max(1, others.length);
    const shake = calm || final >= BLACK ? 0 : (0.42 + 0.3 * (final / BLACK)) * Math.max(0, Math.sin(final * 7.4) * Math.sin(final * 2.9 + 1)); // moins de trois éclats par seconde
    self.dim = 1 - shake; self.dark = Math.max(0, 1 - on);
  };

  const self = {
    hooks, dim: 1, dark: 0, lamps, glow: (k: number) => { for (const m of glows) m.opacity = k; }, sit, door, quest,
    /** La fin est passée : tout est revenu à la normale. */
    get over() { return final > END; },
    get still() { return sit.on || peek > 0 || !!glide || !!pee.at || wash.t >= 0; },
    get pig() { return pig.since; },
    get rinsing() { return wash.t; },
    get gulping() { return wash.drink && wash.t > 0.9; },
    get pouring() { return pee.at ? pee.t : -1; },
    get state() { return { level, dirty, letters, cared, relieved, final, locked: !!door.bolt }; },
    /** Enfermé : la porte ne propose « Open » qu'une fois la chasse tirée. */
    shut: (d: Door, me: Body) => d === door && inside(seat, me) && !door.goal && (!relieved || door.open > 0),
    /** Ce qu'on peut faire d'ici. */
    spots: (me: Body): Spot[] => {
      if (glide || pee.at || peek > 0 || wash.t >= 0) return [];
      if (sit.on) { const here = { x: me.x, z: me.z }; return sit.plop >= 0 || sit.rest > 0 ? [] : sit.pushes < 3 ? [{ word: 'push', ...here, act: () => { sit.pushes++; sit.tense = 1; sit.rest = 0.55; hooks.noise('push'); if (sit.pushes === 3) sit.plop = 0; } }] : [{ word: 'wipe', ...here, act: () => { sit.wiped = true; bowl.shy = false; hooks.noise('paper'); rise(me, (-seat.out * Math.PI) / 2, -0.45); } }]; }
      const found: Spot[] = [];
      if (inside(mess, me)) {
        if (me.tilt < -0.36) { if (hold <= 0) found.push({ word: floor(), x: me.x, z: me.z, act: stir }); } // on regarde par terre
        else if (!extra.busy) found.push({ word: letters === 4 ? 'scrub' : 'spray', x: back + out * 0.82, z: mess.z1, act: () => {
          // on se place d'abord face à la cloison : on voit toujours la peinture arriver
          const spot = { x: back + out * 0.92, z: mess.z1 - 0.68, turn: 0.15, tilt: 0 };
          if (Math.hypot(me.x - spot.x, me.z - spot.z) < 0.08 && Math.abs(Math.sin((me.turn - spot.turn) / 2)) < 0.06 && Math.abs(me.tilt) < 0.15) return mark();
          go(me, spot, 0); Object.assign(glide!, { quick: 0.55, then: mark });
        } });
      }
      if (inside(seat, me)) {
        if (!door.open && !door.goal && !door.bolt && !relieved) found.push({ word: 'lock', x: door.x, z: door.mid, act: () => { hooks.noise('lock'); door.bolt = true; } });
        if (door.bolt && !sit.wiped) found.push({ word: 'sit', x: seat.back + seat.out * 0.3, z: seat.mid, act: () => { sit.on = true; go(me, { ...chair, turn: (seat.out * Math.PI) / 2, tilt: -0.06 }, 0.58); } });
      }
      for (const u of stalls) if (u.out > 0 && u.shy && (me.x - u.front) * u.out < 0 && (me.x - u.x) * u.out > 0 && me.z > u.z0 && me.z < u.z1) found.push({ word: 'pee', x: u.x - u.out * 0.1, z: u.z, act: () => {
        Object.assign(pee, { at: u, t: 0, hush: hooks.noise('pee') });
        go(me, { x: u.x + u.out * 0.4, z: u.z, turn: (-u.out * Math.PI) / 2, tilt: -0.55 }, 0);
      } });
      if (Math.hypot(me.x - BASIN.x, me.z - BASIN.z) < 1.2) found.push({ word: hooks.dizzy() ? 'drink' : 'wash', x: BASIN.x, z: BASIN.z, act: () => {
        const near = TAPS.map((a) => ({ x: BASIN.x + Math.sin(a) * 0.32, z: BASIN.z + Math.cos(a) * 0.32 })).sort((a, b) => Math.hypot(a.x - me.x, a.z - me.z) - Math.hypot(b.x - me.x, b.z - me.z))[0], far = Math.hypot(near.x - me.x, near.z - me.z);
        tap.position.set(near.x, 0.795, near.z); Object.assign(wash, { t: 0, hush: hooks.noise('wash'), drink: hooks.dizzy(), sips: 0, x: me.x, z: me.z });
        const close = wash.drink ? Math.max(0, 1 - 0.44 / far) : 0, reach = far * (1 - close);
        go(me, { x: me.x + (near.x - me.x) * close, z: me.z + (near.z - me.z) * close, turn: Math.atan2(near.x - me.x, near.z - me.z), tilt: -Math.atan2(wash.drink ? 0.2 : 0.62, reach) }, wash.drink ? 0.42 : 0);
      } });
      return found;
    },
    /** La chasse tirée après s'être essuyé termine la deuxième tâche. */
    flushed: (which: Bowl) => { if (which === bowl && sit.wiped && !relieved) { relieved = true; door.bolt = false; bowl.shy = bowl.taken = true; rising = 0; } },
    /** `moving` : on essaie de marcher. `free` : on est dans la pièce, sans rien lire. */
    live: (dt: number, me: Body, moving: boolean, free: boolean, calm: boolean) => {
      hold -= dt; sit.rest -= dt;
      for (const list of Object.values(falls)) for (const f of list) {
        const end = f.down ? f.wait + f.last : 0;
        if (f.t === end) continue;
        f.t = calm ? end : f.down ? Math.min(end, f.t + dt) : Math.max(0, f.t - dt);
        const u = Math.min(1, Math.max(0, (f.t - f.wait) / f.last)), hop = Math.sin(Math.PI * u) * f.hop + (f.down && u > 0.7 ? Math.sin(((u - 0.7) / 0.3) * Math.PI) * 0.02 : 0);
        f.thing.visible = !f.hidden || u > 0;
        f.thing.position.lerpVectors(f.p[0], f.p[1], u); f.thing.position.y = f.p[0].y + (f.p[1].y - f.p[0].y) * u * u + hop; f.thing.quaternion.slerpQuaternions(f.q[0], f.q[1], soft(u * 1.2));
      }
      const spread = falls.unroll[0].down ? 5 : 0;
      if (unrolled !== spread) {
        unrolled = calm ? spread : spread ? Math.min(5, unrolled + dt * 5) : Math.max(0, unrolled - dt * 9);
        ribbon.forEach((m, i) => { const k = Math.min(1, Math.max(0, unrolled - 1.6 - i * 0.8)); m.visible = k > 0; m.scale.x = Math.max(0.01, k); });
      }
      extra.live(dt, calm);
      can.visible = !extra.busy || rubs > 0 || !letters; // en main quand on tague
      cared ||= !extra.busy && (letters === 4 || (level === 0 && !letters)); // un tag de plus, ou tout rangé
      // assis, puis debout
      if (glide) {
        glide.t += dt / (calm ? 0.01 : glide.quick ?? 0.95);
        const k = soft(glide.t), { from, to } = glide;
        for (const key of ['x', 'z', 'turn', 'tilt'] as const) me[key] = from[key] + (to[key] - from[key]) * k;
        sit.low = glide.low[0] + (glide.low[1] - glide.low[0]) * k;
        if (glide.t >= 1) { const { then } = glide; glide = undefined; then?.(); }
      } else if (sit.on && moving) rise(me, me.turn);
      else if (pee.at && moving) done();
      else if (peek > 0) { peek = moving || Math.sin(me.turn) * -seat.out < 0.8 ? 0 : peek - dt; if (peek <= 0) go(me, { ...foot, turn: me.turn, tilt: Math.max(-0.5, me.tilt) }, 0); }
      else if (moving) dry(me);
      rinse(dt, me, calm);
      pour(dt, me, calm);
      sit.tense *= Math.exp(-dt * 4);
      if (sit.plop >= 0) { sit.plop += dt; if (sit.plop > 0.9) { sit.plop = -1; sit.rest = 0.7; hooks.noise('plop'); bowl.stain!(1); } }
      if (rising >= 0 && pig.since < 0) {
        rising += dt;
        if (rising > 5.2) {
          pig.come(); hooks.noise('plop');
          if (free && !moving && !glide && inside(seat, me)) { // le bruit fait se pencher ; bouger redresse
            const [x, z] = [bowl.x + seat.out * 0.66, seat.mid];
            peek = 4.5; go(me, { x, z, turn: (-seat.out * Math.PI) / 2, tilt: -0.5 }, 0.6);
          }
        }
      }
      pig.live(dt, me, calm);
      if (pig.since > 1.5 && !met) { met = true; hooks.noise('grunt'); } // il ne grogne qu'une fois, en sortant
      finale(dt, me, free, calm);
    }
  };
  return self;
};
export type Tasks = ReturnType<typeof buildTasks>;
