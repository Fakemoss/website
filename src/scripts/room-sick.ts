// Les deux verres aux mégots : dans la cabine sous l'enceinte 2, et par terre, presque sous un urinoir. « Drink » : une gorgée, on s'arrête, et on ne se sent pas bien. Vingt secondes plus tard, on vomit là où l'on est ; ou avant, dans une cuvette, si on l'atteint (« Puke »). Chaque verre rend malade une fois. Les flaques restent, même si on recommence.
import { BufferAttribute, BufferGeometry, CanvasTexture, CircleGeometry, Color, CylinderGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, NearestFilter, SRGBColorSpace, SphereGeometry, Vector3 } from 'three';
import type { Bowl } from './room-build';
import { EYE } from './room-map';
import { type Ring, rod } from './room-smoke';
import type { Body, Noise, Spot } from './room-tasks';

type V = [number, number, number];
/** Où le verre est posé, vers où regarde l'étiquette, et jusqu'où on peut le prendre. */
export interface Dregs { at: V; to: [number, number]; z: [number, number] }
/** Le temps qu'on tient ; les deux fois où le ventre gargouille. */
const HOLD = 20, GURGLES = [6.5, 14];
/** « Puke » vient avec le premier gargouillis : le verre est à côté de la cuvette. */
const READY = GURGLES[0];
/** Lever, une gorgée, reposer ; et la toux, juste après. */
const LIFT = 0.5, GULP = 0.75, COUGH = LIFT + GULP + 0.2;
/** Se pencher ; les haut-le-cœur, et leur force ; la fin. */
const BEND = 0.65, HEAVES: [number, number][] = [[0.75, 0.8], [1.85, 1], [3, 0.55]], SPURT = 0.55, UP = 3.95, END = 4.9;
const soft = (x: number) => { const u = Math.max(0, Math.min(1, x)); return u * u * (3 - 2 * u); };
/** Un mégot, de la cendre au filtre. */
const BUTT: Ring[] = [{ at: -0.032, r: 0, tint: '#2b1d14' }, { at: -0.032, r: 0.0062, tint: '#2b1d14' }, { at: -0.026, r: 0.0068, tint: '#8f8a80', rough: true }, { at: -0.02, r: 0.0068, tint: '#d8cfb8' }, { at: -0.006, r: 0.0068, tint: '#cdc3aa' }, { at: -0.006, r: 0.0071, tint: '#e0761c' }, { at: 0.026, r: 0.0071, tint: '#c8620f' }, { at: 0.026, r: 0, tint: '#c9a36b' }];
const MATCH: Ring[] = [{ at: -0.03, r: 0.0034, tint: '#17120f' }, { at: -0.02, r: 0.0036, tint: '#17120f' }, { at: -0.018, r: 0.0026, tint: '#6b5237' }, { at: -0.008, r: 0.0026, tint: '#e9dcb4' }, { at: 0.032, r: 0.0026, tint: '#efe4c2' }];

/** Une flaque : où, et son bord (cosinus, sinus, rayon). */
export interface Puddle { x: number; z: number; rim: number[][] }
const PUDDLES = 6;

export const buildSick = (group: Group, light: (at: V, normal: V) => V, beer: CanvasTexture, places: Dregs[]) => {
  // --- Le verre : un tiers de bière plate, la mousse sale, trois mégots, deux allumettes, du tabac ---
  const TALL = 0.18, TOP = TALL * 0.37, full = beer.image as HTMLCanvasElement, board = Object.assign(document.createElement('canvas'), { width: full.width, height: full.height }), pen = board.getContext('2d')!, [w, h] = [board.width, board.height];
  pen.drawImage(full, 0, 0);
  { const clear = pen.getImageData(2, Math.round(h * 0.3), 1, 1).data, from = Math.round(h * 0.45), top = Math.round(h * 0.63), end = Math.round(h * 0.94);
    pen.clearRect(0, from, w, end - from); pen.fillStyle = `rgba(${clear[0]},${clear[1]},${clear[2]},${clear[3] / 640})`; pen.fillRect(0, from, w, top - from);
    for (let i = 0; i < 70; i++) { pen.fillStyle = i % 4 ? 'rgba(206,192,146,.3)' : 'rgba(80,58,30,.55)'; pen.fillRect((i * 37) % w, from + ((i * 53) % (top - from)), 1 + (i % 3), 1); }
    pen.fillStyle = '#8a5a1c'; pen.fillRect(0, top, w, end - top); for (let x = 0; x < w; x += 8) { pen.fillStyle = x % 16 ? '#7a4d17' : '#9c6a24'; pen.fillRect(x, top + 6, 4, end - top - 6); }
    pen.fillStyle = '#d8cda4'; pen.fillRect(0, top, w, 2); for (let i = 0; i < 60; i++) { pen.fillStyle = i % 3 ? '#3f2510' : '#5a3515'; pen.fillRect((i * 29) % w, top + 2 + ((i * i * 7) % 13), 1 + (i % 2), 1); } } // le tabac, sous la mousse
  const map = Object.assign(new CanvasTexture(board), { magFilter: NearestFilter, colorSpace: SRGBColorSpace }), side = new CylinderGeometry(0.042, 0.033, TALL, 10, 1, true).translate(0, TALL / 2, 0), uv = side.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setX(i, 1 - uv.getX(i)); // le plan est en miroir, l'étiquette non
  /** Vu d'en haut : de la mousse en bulles, et le tabac où elle manque. En `wide` : la flaque. */
  const scum = (size: number, wide: boolean) => {
    const c = Object.assign(document.createElement('canvas'), { width: size, height: size }), p = c.getContext('2d')!, some = (i: number) => { const s = Math.sin(i * 127.1 + 3.7) * 43758.5; return s - Math.floor(s); };
    p.fillStyle = wide ? '#a88540' : '#54351a'; p.fillRect(0, 0, size, size);
    for (let i = 0; i < size * size * (wide ? 0.13 : 0.3); i++) { p.fillStyle = (wide ? ['#a07f39', '#b08c46', '#9b7a35', '#b5924d'] : ['#3a2412', '#4d3018', '#64421f', '#2a190c'])[i % 4]; p.fillRect(Math.floor(some(i) * size), Math.floor(some(i + 999) * size), 1 + (i % 2), 1); }
    for (let i = 0; i < size * (wide ? 4 : 3); i++) { const a = some(i + 50) * 6.283, r = Math.sqrt(some(i + 300)) * size * 0.5, x = size / 2 + Math.cos(a) * r, y = size / 2 + Math.sin(a) * r; if (wide ? r < size * 0.3 ? i % 9 : (Math.sin(a * 2 + 1) < 0.1 && i % 6) : x < size * 0.42 && y > size * 0.35) continue; p.fillStyle = ['#d9cda2', '#b9a873', '#e6dcb8'][i % 3]; const s = 1 + (some(i + 700) > 0.7 ? 1 : 0); p.fillRect(Math.floor(x), Math.floor(y), s, s); }
    if (wide) for (let i = 0; i < 15; i++) { const a = some(i + 90) * 6.283, r = Math.sqrt(some(i + 21)) * size * 0.4; p.fillStyle = ['#ead9a2', '#8a5a1f', '#5c3511'][i % 3]; p.fillRect(Math.floor(size / 2 + Math.cos(a) * r), Math.floor(size / 2 + Math.sin(a) * r), 2, 1 + (i % 2)); }
    return Object.assign(new CanvasTexture(c), { magFilter: NearestFilter, colorSpace: SRGBColorSpace });
  };
  const crust = scum(24, false);
  const glasses = places.map(({ at, to, z }, n) => {
  const whole = new Group(), lit = light([at[0], at[1] + 0.1, at[2]], [to[0], 0, to[1]]), shade = new Color(...lit.map((k) => Math.min(1, 0.32 + k * 0.65)));
  const top = new Mesh(new CircleGeometry(0.0368, 12).rotateX(-Math.PI / 2), new MeshBasicMaterial({ map: crust, color: shade, side: DoubleSide })); top.position.y = TOP; whole.add(top);
  for (const [rings, x, y, z, turn, lean] of [[BUTT, 0.002, 0.021, 0.01, 0.4, 0.95], [BUTT, -0.006, 0.024, 0.002, 2.7, 1.15], [BUTT, 0.004, 0.016, -0.012, 4.4, 0.8], [MATCH, -0.006, 0.013, 0.012, 1.6, 0.6], [MATCH, 0.006, 0.014, 0, 5.5, 0.8]] as [Ring[], number, number, number, number, number][]) { const m = rod(rings, lit.map((k) => 0.25 + k * 0.45), 7); m.position.set(x, TOP + y, z); m.rotation.set(0, turn + n * 1.7, lean, 'YXZ'); m.scale.setScalar(rings === BUTT ? 1.12 : 0.95); whole.add(m); }
  whole.add(new Mesh(side, new MeshBasicMaterial({ map, color: shade, transparent: true, side: DoubleSide, alphaTest: 0.03 })));
  const home = new Vector3(...at), turn = Math.atan2(-to[0], -to[1]); whole.position.copy(home); whole.rotation.y = turn; group.add(whole);
    return { whole, home, turn, to, z, drunk: false };
  });

  // --- Ce qui tombe, et la flaque ---
  const drops = Array.from({ length: 44 }, (_, i) => { const m = new Mesh(new SphereGeometry(0.009 + (i % 4) * 0.004, 5, 4), new MeshBasicMaterial({ color: ['#a88540', '#c2a35c', '#86672a', '#ddd0a0'][i % 4] })); m.visible = false; group.add(m); return { m, t: -1, a: 0 }; });
  const RIM = 26, floor = new MeshBasicMaterial({ map: scum(56, true), vertexColors: true, side: DoubleSide }), puddle = () => { const pool = new Mesh(new BufferGeometry(), floor), stub = rod(BUTT, [0.6, 0.7, 0.6], 7); pool.visible = false; stub.scale.setScalar(1.7); pool.add(stub); group.add(pool); return { pool, stub, rim: [] as number[][] }; }, old: ReturnType<typeof puddle>[] = [], pools = glasses.map(puddle);

  let one = glasses[0], { pool, stub } = pools[0], sip = -1, wait = -1, since = 0, t = -1, bowl: Bowl | undefined, from: Body = { x: 0, z: 0, turn: 0, tilt: 0 }, aim = { x: 0, z: 0, turn: 0, tilt: 0 }, grown = 0, queasy = 0, quiet: (() => void)[] = [];
  const hit = { x: 0, y: 0, z: 0 }, tints = new Color();
  /** La flaque, là où elle tombe : elle ne traverse ni mur ni porte. */
  const spread = (x: number, z: number) => {
    const rim = Array.from({ length: RIM }, (_, i) => {
      const a = (i / RIM) * Math.PI * 2, want = 0.32 + 0.045 * Math.sin(a * 2 + 1) + 0.03 * Math.sin(a * 3 + 2.4) + 0.028 * Math.sin(a * 7); let r = 0.04; while (r < want && self.free({ x, z }, { x: x + Math.cos(a) * (r + 0.02), z: z + Math.sin(a) * (r + 0.02) })) r += 0.02;
      return [Math.cos(a), Math.sin(a), Math.min(r, want)];
    });
    lay(pools.find((p) => p.pool === pool)!, x, z, rim, old.length + pools.findIndex((p) => p.pool === pool)); stub.visible = false; grown = 0;
  };
  /** Sa forme, sa lumière et son mégot ; `rank` : celle du dessus. */
  const lay = (one: ReturnType<typeof puddle>, x: number, z: number, rim: number[][], rank: number) => {
    const { pool, stub } = one, p: number[] = [], c: number[] = [], u: number[] = [], l = light([x, 0.03, z], [0, 1, 0]); one.rim = rim;
    tints.setRGB(...(l.map((k) => Math.min(1.05, 0.4 + k * 0.62)) as V));
    const dot = ([cx, cz, r]: number[], k: number, dim: number) => { p.push(cx * r * k, 0, cz * r * k); u.push(0.5 + cx * r * k * 1.25, 0.5 + cz * r * k * 1.25); c.push(tints.r * dim, tints.g * dim, tints.b * dim); };
    for (let i = 0; i < RIM; i++) { const [a, b] = [rim[i], rim[(i + 1) % RIM]]; dot([0, 0, 0], 0, 1); dot(a, 0.88, 1); dot(b, 0.88, 1); dot(a, 0.88, 0.95); dot(a, 1, 0.55); dot(b, 1, 0.55); dot(a, 0.88, 0.95); dot(b, 1, 0.55); dot(b, 0.88, 0.95); }
    const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(p), 3)); g.setAttribute('color', new BufferAttribute(new Float32Array(c), 3)); g.setAttribute('uv', new BufferAttribute(new Float32Array(u), 2));
    pool.geometry.dispose(); pool.geometry = g; pool.position.set(x, 0.008 + 0.003 * rank, z); stub.position.set(0.07, 0.013, -0.05); stub.rotation.set(0, 0.7, 0);
  };
  const start = (me: Body, into?: Bowl) => {
    wait = -1; t = 0; bowl = into; from = { x: me.x, z: me.z, turn: me.turn, tilt: me.tilt }; const eye = EYE - 0.42;
    if (into) { const x = into.x + into.out * 0.5, z = into.z; aim = { x, z, turn: Math.atan2(into.x - x, 0), tilt: -Math.atan2(eye - 0.38, 0.5) + 0.06 }; Object.assign(hit, { x: into.x, y: 0.39, z: into.z }); return; }
    let far = 0.5; const spot = () => ({ x: me.x + Math.sin(me.turn) * far, z: me.z + Math.cos(me.turn) * far }); while (far > 0.1 && !self.free(me, spot())) far -= 0.05; // contre un mur, à ses pieds
    aim = { x: me.x, z: me.z, turn: me.turn, tilt: -Math.min(1.35, Math.atan2(eye, far + 0.1)) }; Object.assign(hit, spot(), { y: 0.01 }); spread(hit.x, hit.z);
  };
  const self = {
    noise: (() => () => {}) as (what: Noise, loud?: number) => () => void,
    /** Rien entre les deux points : ni mur, ni cloison, ni porte. */
    free: (() => true) as (a: { x: number; z: number }, b: { x: number; z: number }) => boolean,
    /** De combien le bruit doit descendre pour rester sous la musique, là où l'on est. */
    under: () => 1 as number,
    /** On vient de boire : un mot à l'écran. */
    said: () => {},
    /** Celles d'avant : recommencer la visite ne lave pas le sol. Une flaque commencée compte entière. */
    get puddles(): Puddle[] { return [...old, ...pools.filter((p) => p.pool.visible || (p.pool === pool && t >= 0 && !bowl))].map(({ pool: { position: { x, z } }, rim }) => ({ x, z, rim })).slice(-PUDDLES); },
    litter: (before: Puddle[]) => before.forEach(({ x, z, rim }, i) => { const one = puddle(); lay(one, x, z, rim, i); one.pool.visible = one.stub.visible = true; old.push(one); }),
    get busy() { return sip >= 0 || t >= 0; }, get sick() { return wait >= 0; },
    /** Ce qu'il reste à tenir, en secondes ; 0 : on n'est pas malade. */
    get left() { return wait >= 0 ? Math.max(0, HOLD - since) : 0; },
    get low() { return t < 0 ? 0 : 0.42 * soft(t / BEND) * (1 - soft((t - UP) / (END - UP))); },
    /** Le malaise, de 0 à 1 : la vue se trouble, et penche. */
    get queasy() { return queasy; },
    get state() { return { sip, drunk: glasses.map((g) => g.drunk), wait, t, into: !!bowl, grown, at: [pool.position.x, pool.position.z], pool: pool.visible }; },
    spots: (me: Body, bowls: Bowl[]): Spot[] => {
      if (self.busy) return [];
      const found: Spot[] = wait >= 0 ? [] : glasses.filter((g) => !g.drunk && me.z > g.z[0] && me.z < g.z[1] && (me.x - g.home.x) * g.to[0] > 0).map((g) => ({ word: 'drink', x: g.home.x, z: g.home.z, act: () => { one = g; ({ pool, stub } = pools[glasses.indexOf(g)]); sip = 0; } }));
      if (wait >= READY) for (const b of bowls) if (!b.brief) found.push({ word: 'puke', x: b.x - b.out * 0.3, z: b.z, act: () => start(me, b) });
      return found;
    },
    /** La fin commence : on va mieux tout de suite. */
    cure: () => { wait = -1; if (t >= 0) { t = -1; for (const q of quiet) q(); for (const d of drops) { d.t = -1; d.m.visible = false; } } },
    /** `held` : quelque chose nous retient, on tient encore. `low` : de combien on est assis. Rend vrai quand il faut se lever d'abord. */
    live: (dt: number, me: Body, low: number, held: boolean, seated: boolean, calm: boolean) => {
      if (sip >= 0) {
        const { whole, home, turn } = one;
        const was = sip; sip += dt; const past = (k: number) => was < k && sip >= k, near = calm ? 0 : soft(sip < LIFT + GULP ? sip / LIFT : 1 - (sip - LIFT - GULP) / LIFT), tilt = soft((sip - LIFT) / 0.35), [s, c] = [Math.sin(me.turn), Math.cos(me.turn)];
        whole.position.set(home.x + (me.x + s * 0.31 - home.x) * near, home.y + (EYE - low - 0.27 + 0.075 * tilt - home.y) * near + Math.sin(Math.PI * near) * 0.05, home.z + (me.z + c * 0.31 - home.z) * near);
        whole.quaternion.setFromAxisAngle(new Vector3(-c, 0, s), near * (0.12 + 0.6 * tilt)); whole.rotateY(turn);
        if (past(LIFT)) self.noise('sip', 1); if (past(COUGH)) self.noise('cough', 1);
        if (sip > LIFT * 2 + GULP) { sip = -1; one.drunk = true; whole.position.copy(home); whole.rotation.set(0, turn, 0); self.noise('clink', 0.8); wait = since = 0; self.said(); }
      }
      let rise = false;
      if (wait >= 0 && !held) {
        const was = since; since += dt; wait = Math.min(HOLD, since); for (const g of GURGLES) if (was < g && since >= g) self.noise('gurgle', 1);
        if (since >= HOLD) { if (seated) rise = true; else start(me); }
      }
      const goal = wait >= 0 ? 0.2 + 0.8 * soft(since / HOLD) : t >= 0 && t < UP ? 0.7 : 0; queasy += (goal - queasy) * (1 - Math.exp(-dt * 1.6)); if (!goal && queasy < 0.004) queasy = 0;
      if (t >= 0) {
        const was = t; t += dt; const k = calm ? 1 : soft(t / BEND), back = soft((t - UP) / (END - UP)); let nod = 0;
        me.x = from.x + (aim.x - from.x) * k; me.z = from.z + (aim.z - from.z) * k; me.turn = from.turn + Math.atan2(Math.sin(aim.turn - from.turn), Math.cos(aim.turn - from.turn)) * k;
        HEAVES.forEach(([when, much], n) => {
          if (was < when - 0.12 && t >= when - 0.12) quiet[n] = self.noise('heave', much * self.under());
          const u = t - when; if (u > -0.12 && u < 0.7) nod += much * 0.09 * Math.sin(Math.PI * Math.min(1, (u + 0.12) / 0.82));
          if (u >= 0 && u < SPURT * much) for (let i = 0; i < drops.length && i < 3; i++) { const d = drops.find((d) => d.t < 0); if (d) { d.t = 0; d.a = Math.random() * 6.28; } } // les gouttes partent par trois
          if (u > 0.28 && u < 0.28 + SPURT * much + 0.2) grown = Math.min(1, grown + dt * 0.8);
        });
        me.tilt = from.tilt * (1 - k) + aim.tilt * k * (1 - back) - 0.18 * back - (calm ? 0 : nod * (1 - back));
        if (t > UP) grown = Math.min(1, grown + dt);
        if (bowl) bowl.stain?.(Math.min(1, grown * 1.1)); else { pool.visible = grown > 0; pool.scale.set(0.25 + 0.75 * soft(grown), 1, 0.25 + 0.75 * soft(grown)); if (t > HEAVES[1][0] + 0.5) stub.visible = true; }
        if (t >= END) { t = -1; quiet = []; }
      }
      for (const d of drops) if (d.t >= 0) { // de la bouche au sol, ou à la cuvette
        d.t += dt; const u = d.t / 0.34, wide = 0.07 * u; d.m.visible = u < 1 && !calm; if (u >= 1) { d.t = -1; continue; }
        const [s, c] = [Math.sin(me.turn), Math.cos(me.turn)], x = me.x + s * 0.13, z = me.z + c * 0.13, y = EYE - self.low - 0.2; d.m.position.set(x + (hit.x - x) * u + Math.cos(d.a) * wide, y + (hit.y - y) * u * (0.55 + 0.45 * u), z + (hit.z - z) * u + Math.sin(d.a) * wide); const big = 0.3 + 0.7 * u; d.m.scale.set(big, big * (1 + 1.3 * u), big);
      }
      return rise;
    }
  };
  return self;
};
export type Sick = ReturnType<typeof buildSick>;
