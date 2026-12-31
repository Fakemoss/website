// MAXHETE, d'après la performance de Mario Barrantes Espinoza, et avec son accord : ce que la fin de la quête a fait venir (room-finale.ts).
// La boue sur la peau, les boucles mouillées qui cachent tout le visage, un cierge dans une main ; dans l'autre une machette bien trop longue, dont la pointe traîne.
// Il suit le visiteur partout, courbé, par à-coups, plus lentement que lui. Tout près il s'arrête, s'accroupit, penche la tête et souffle. Il ne touche jamais, et ne barre jamais le passage.
import { AdditiveBlending, BufferAttribute, BufferGeometry, CanvasTexture, Color, CylinderGeometry, DoubleSide, Group, Matrix4, Mesh, MeshBasicMaterial, PlaneGeometry, Quaternion, ShaderMaterial, SphereGeometry, Sprite, SpriteMaterial, Vector3 } from 'three';
import type { Door } from './room-build';
import type { Body, Noise } from './room-tasks';
import { BLOCK, CURTAIN, ROOM, ROW } from './room-map';

type V = [number, number, number];
interface Point { x: number; z: number }
const grit = (n: number) => { const v = Math.sin(n * 91.7) * 4375.5; return v - Math.floor(v); };
const bend = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)), soft = (u: number) => { const k = Math.min(1, Math.max(0, u)); return k * k * (3 - 2 * k); };
const far = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);

/** Son pas, en mètres par seconde (le visiteur : 1,55), et quand il est loin ; où il s'arrête ; de combien il tourne ; après combien de temps il s'accroupit. */
const PACE = 0.72, HURRY = 1.15, STOP = 1.2, SPIN = 2.1, SQUAT = 1.6;
/** Un pas entier, en mètres ; la longueur de la machette ; combien de temps son cierge reste éteint après une bombe à eau. */
const STEP = 0.62, BLADE = 1.42, OUT = 5.5;
/** Dans une cabine, il n'entre jamais. Il regarde depuis le seuil ; et si on s'y enferme, il brûle la porte, lentement (`BURNS` secondes) : elle ne revient qu'avec « Restart ». */
const BURNS = 12;
const sill = (p: Point): Point | undefined => (p.x > BLOCK.left && p.x < BLOCK.right && p.z > BLOCK.from && p.z < BLOCK.to ? { x: BLOCK.right + 0.72, z: p.z } : p.x > ROW.left && p.z > ROW.from ? { x: ROW.left - 0.72, z: p.z } : undefined);
/** Où il attend, derrière le rideau. */
const HOLE = { x: CURTAIN.x, z: ROOM.depth + 0.42 };

export const buildMaxhete = (group: Group, doors: Door[]) => {
  const man = new Group(); man.visible = false; group.add(man);
  const uniforms = { flame: { value: new Vector3() }, lit: { value: 1 }, rise: { value: 1 } };
  const matter = new ShaderMaterial({ uniforms, vertexColors: true, side: DoubleSide, vertexShader: 'varying vec3 vAt, vN, vC; void main() { vC = color; vec4 at = modelMatrix * vec4(position, 1.); vAt = at.xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * at; }',
    fragmentShader: `varying vec3 vAt, vN, vC; uniform vec3 flame; uniform float lit, rise;
      void main() { vec3 see = normalize(cameraPosition - vAt), n = normalize(vN); if (dot(n, see) < 0.) n = -n;
        vec3 to = flame - vAt; float d = length(to); to /= d; float candle = lit * (.25 + .75 * max(0., dot(n, to))) * 1.5 / (.35 + d * d * 2.6), ground = (.35 + .65 * max(0., -n.y)) * exp(-vAt.y * 1.1), rim = pow(1. - max(0., dot(n, see)), 3.);
        vec3 c = vC * (vec3(.1, .03, .025) + vec3(2.1, 1.15, .5) * candle + vec3(1.2, .22, .05) * ground * rise) + vec3(1., .16, .04) * rim * (.2 + .8 * rise) * (.12 + vC.r); gl_FragColor = vec4(c, 1.); }` });

  // la lame, chauffée : le fil rougeoie, de plus en plus vers la pointe qui traîne
  const hot = matter.clone(); hot.uniforms = { ...uniforms, pulse: { value: 1 } };
  hot.vertexShader = hot.vertexShader.replace('varying vec3 vAt,', 'varying float along; varying vec3 vAt,').replace('vC = color;', 'vC = color; along = position.y;');
  hot.fragmentShader = hot.fragmentShader.replace('varying vec3 vAt,', 'varying float along; uniform float pulse; varying vec3 vAt,').replace('gl_FragColor = vec4(c, 1.);', `float up = smoothstep(.16, 1.3, along), edge = smoothstep(.75, .95, vC.r); if (along > .15) c += pulse * (vec3(.75, .13, .02) * (.25 + .75 * up) + edge * vec3(.95, .5, .14) * (.35 + .65 * up)); gl_FragColor = vec4(c, 1.);`);

  // --- Les morceaux : chacun part de l'origine et monte le long de y, puis va d'un point à l'autre ---
  const forge = () => {
    const p: number[] = [], c: number[] = [], n: number[] = [];
    return {
      add: (g: BufferGeometry, m: Matrix4 | undefined, tint: string | ((p: V, n: V) => string)) => { const f = g.index ? g.toNonIndexed() : g; if (m) f.applyMatrix4(m); const at = f.attributes.position.array, up = f.attributes.normal.array; for (let i = 0; i < at.length; i += 3) { const q: V = [at[i], at[i + 1], at[i + 2]], s: V = [up[i], up[i + 1], up[i + 2]]; p.push(...q); n.push(...s); c.push(...new Color(typeof tint === 'string' ? tint : tint(q, s)).toArray()); } },
      mesh: () => { const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(p), 3)); g.setAttribute('normal', new BufferAttribute(new Float32Array(n), 3)); g.setAttribute('color', new BufferAttribute(new Float32Array(c), 3)); const m = new Mesh(g, matter); m.frustumCulled = false; man.add(m); return m; }
    };
  };
  /** Un volume en tranches le long de y : hauteur, centre x et z, demi-largeur, demi-profondeur. */
  const loft = (rings: V5[], sides = 10) => {
    const g = new BufferGeometry(), p: number[] = [], index: number[] = [];
    for (const [y, x, z, a, b] of rings) for (let k = 0; k <= sides; k++) { const t = (k / sides) * Math.PI * 2; p.push(x + Math.sin(t) * a, y, z + Math.cos(t) * b); }
    for (let i = 0; i + 1 < rings.length; i++) for (let k = 0; k < sides; k++) { const a = i * (sides + 1) + k, b = a + sides + 1; index.push(a, a + 1, b, a + 1, b + 1, b); }
    g.setAttribute('position', new BufferAttribute(new Float32Array(p), 3)); g.setIndex(index); g.computeVertexNormals(); return g;
  };
  type V5 = [number, number, number, number, number];
  /** La peau, et la boue qui sèche dessus par plaques. */
  const skin = (seed: number, much = 0.5) => ([x, y, z]: V) => { const v = 0.5 + 0.28 * Math.sin(x * 31 + y * 17 + seed) + 0.28 * Math.sin(z * 37 - y * 23 + seed * 2.1) + 0.24 * (grit(Math.round(x * 60) + Math.round(y * 60) * 13 + Math.round(z * 60) * 7 + seed) - 0.5); return v < much * 0.62 ? '#1a0d09' : v < much ? '#331811' : v > 0.92 ? '#b98a66' : '#7d4d36'; };
  const limb = (long: number, rings: V5[], seed: number, much: number) => { const f = forge(); f.add(loft(rings.map(([u, x, z, a, b]) => [u * long, x, z, a, b] as V5), 9), undefined, skin(seed, much)); return f.mesh(); };
  const THIGH = 0.43, SHIN = 0.43, ARM = 0.3, FORE = 0.27, TRUNK = 0.52;
  const thighs = [0, 1].map((i) => limb(THIGH, [[-0.06, 0, 0, 0.05, 0.05], [0, 0, 0, 0.085, 0.088], [0.3, 0, 0.012, 0.082, 0.088], [0.7, 0, 0.01, 0.062, 0.068], [0.95, 0, 0.008, 0.056, 0.06], [1.08, 0, 0.004, 0.03, 0.034]], i + 1, 0.62));
  const shins = [0, 1].map((i) => limb(SHIN, [[-0.06, 0, 0, 0.034, 0.036], [0.02, 0, 0, 0.056, 0.058], [0.28, 0, -0.022, 0.056, 0.064], [0.62, 0, -0.008, 0.04, 0.045], [0.9, 0, 0, 0.032, 0.038], [1.04, 0, 0, 0.034, 0.04]], i + 4, 0.8));
  const feet = [0, 1].map((i) => { const f = forge(); f.add(loft([[0, 0, 0.06, 0.044, 0.12], [0.025, 0, 0.055, 0.047, 0.125], [0.05, 0, 0.02, 0.04, 0.085], [0.085, 0, -0.02, 0.033, 0.042]], 10), undefined, skin(i + 8, 0.95)); return f.mesh(); });
  const arms = [0, 1].map((i) => limb(ARM, [[-0.1, 0, 0, 0.034, 0.036], [0, 0, 0, 0.062, 0.064], [0.4, 0, 0.006, 0.05, 0.052], [0.9, 0, 0, 0.038, 0.04], [1.08, 0, 0, 0.022, 0.022]], i + 11, 0.5));
  const fores = [0, 1].map((i) => { const f = forge(); f.add(loft([[-0.02, 0, 0, 0.024, 0.024], [0.03, 0, 0, 0.041, 0.043], [0.1, 0, 0, 0.042, 0.043], [0.24, 0, 0, 0.028, 0.026], [0.27, 0, 0, 0.026, 0.025]], 8), undefined, skin(i + 14, 0.75)); f.add(new SphereGeometry(0.045, 8, 6), new Matrix4().makeTranslation(0, FORE + 0.035, 0).multiply(new Matrix4().makeScale(0.85, 1.15, 0.8)), skin(i + 17, 0.8)); return f.mesh(); });
  const trunk = (() => {
    const f = forge(); f.add(loft([[-0.04, 0, 0, 0.135, 0.095], [0.06, 0, 0, 0.13, 0.092], [0.16, 0, 0.006, 0.126, 0.09], [0.28, 0, 0.014, 0.155, 0.108], [0.38, 0, 0.012, 0.172, 0.112], [0.46, 0, 0, 0.168, 0.095], [0.5, 0, -0.008, 0.12, 0.075], [0.54, 0, 0, 0.056, 0.056], [0.6, 0, 0.012, 0.05, 0.052]], 14), undefined, (p, n) => (Math.abs(p[0]) < 0.012 && n[2] < -0.5 ? '#54281a' : p[1] > 0.2 && p[1] < 0.36 && Math.sin(p[1] * 95) > 0.75 ? '#7a452c' : skin(21, 0.55)(p))); // la colonne, les côtes
    for (const s of [-1, 1]) f.add(new SphereGeometry(0.07, 9, 7), new Matrix4().makeTranslation(s * 0.172, 0.44, 0), skin(23, 0.6)); return f.mesh();
  })();
  // le tissu sombre, déchiré, autour des hanches
  const cloth = (() => {
    const f = forge(), g = new BufferGeometry(), p: number[] = [], N = 34;
    for (let i = 0; i < N; i++) { const [a, b] = [(i / N) * Math.PI * 2, ((i + 1) / N) * Math.PI * 2], long = -0.3 - 0.2 * grit(i + 3) - (i % 5 === 0 ? 0.12 : 0), r = (t: number, k: number, y: number): V => [Math.sin(t) * 0.15 * k, y, Math.cos(t) * 0.12 * k + 0.004 * Math.sin(t * 9)], [q0, q1, q2, q3] = [r(a, 1, 0.08), r(b, 1, 0.08), r(b, 1.2 + 0.1 * grit(i), long * 0.6), r(a, 1.2 + 0.1 * grit(i + 9), long * 0.6)], tip = r((a + b) / 2 + 0.1 * (grit(i + 5) - 0.5), 1.28 + 0.16 * grit(i + 7), long); p.push(...q0, ...q3, ...q1, ...q1, ...q3, ...q2, ...q3, ...tip, ...q2); }
    g.setAttribute('position', new BufferAttribute(new Float32Array(p), 3)); g.computeVertexNormals(); f.add(g, undefined, ([, y, z]) => (y > 0.03 ? '#4a2a1c' : grit(Math.round(z * 90)) > 0.6 ? '#241110' : '#381a16')); f.add(new CylinderGeometry(0.152, 0.152, 0.035, 14, 1, true), new Matrix4().makeTranslation(0, 0.07, 0).multiply(new Matrix4().makeScale(1, 1, 0.8)), '#6d4325'); return f.mesh();
  })();
  // la tête : on n'en voit que les boucles ; dessous, deux braises
  const head = (() => {
    const f = forge(); f.add(new SphereGeometry(0.098, 12, 9), new Matrix4().makeTranslation(0, 0.13, 0.012).multiply(new Matrix4().makeScale(0.86, 1.18, 1)), (p) => (p[1] < 0.09 && p[2] > 0.05 ? '#2c130c' : skin(31, 0.8)(p)));
    /** Une boucle : elle part du crâne, retombe, et tourne sur elle-même jusqu'au bout. */
    const curl = (turn: number, tall: number, long: number, thick: number, seed: number) => {
      const [sx, sz] = [Math.sin(turn), Math.cos(turn)], from = new Vector3(sx * 0.088 * Math.cos(tall), 0.14 + 0.115 * Math.sin(tall), sz * 0.102 * Math.cos(tall) + 0.01), N = 9; let was = from; const tone = ['#070303', '#0e0605', '#1a0c08', '#28140c'][Math.floor(grit(seed) * 4)];
      for (let k = 1; k <= N; k++) {
        const u = k / N, out = (0.092 * Math.cos(tall * (1 - Math.min(1, u * 2.2)))) + 0.02 + 0.034 * Math.sin(Math.min(1, u * 1.5) * Math.PI * 0.6) + 0.03 * grit(seed + 2) * u, coil = 0.019 * Math.min(1, u * 4), a = u * long * 58 + seed, q = new Vector3(sx * out + Math.cos(a) * coil, from.y + (0.012 + 0.03 * grit(seed + 5)) * Math.sin(Math.min(1, u * 2.4) * Math.PI) * (1 - u) - long * u ** 1.35, sz * out * 1.04 + 0.01 + Math.sin(a) * coil), d = q.clone().sub(was);
        f.add(new CylinderGeometry(thick * (1 - u * 0.65), thick * (1.12 - u * 0.65), d.length() * 1.15, 4, 1, true), new Matrix4().makeRotationFromQuaternion(new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), d.normalize())).setPosition(was.clone().add(q).multiplyScalar(0.5)), k > N - 2 ? '#4a2a14' : tone); was = q;
      }
    };
    for (let i = 0; i < 96; i++) { const turn = (i / 96) * Math.PI * 2 * 5.03 + 0.5 * grit(i + 61), tall = 0.2 + 1.15 * grit(i + 40), a = Math.abs(bend(turn)), front = a < 0.75; if (front && a > 0.24 && a < 0.42 && i % 3) continue; curl(front ? bend(turn) : turn, tall, front ? 0.2 + 0.09 * grit(i) : 0.27 + 0.15 * grit(i), 0.0115 + 0.006 * grit(i + 70), i * 1.7); } // un jour devant chaque œil
    return f.mesh();
  })();
  const board = Object.assign(document.createElement('canvas'), { width: 32, height: 32 }), pen = board.getContext('2d')!, round = pen.createRadialGradient(16, 16, 0, 16, 16, 16); round.addColorStop(0, '#fff'); round.addColorStop(0.3, 'rgba(255,255,255,.6)'); round.addColorStop(1, 'rgba(255,255,255,0)'); pen.fillStyle = round; pen.fillRect(0, 0, 32, 32); const blur = new CanvasTexture(board);
  const spark = (color: string, size: number, into: { add: (o: Sprite) => void }) => { const s = new Sprite(new SpriteMaterial({ map: blur, color, transparent: true, blending: AdditiveBlending, depthWrite: false })); s.scale.setScalar(size); s.renderOrder = 6; into.add(s); return s; };
  const eyes = [-1, 1].map((s) => { const e = spark('#ffc060', 0.034, head); e.position.set(s * 0.04, 0.14, 0.172); return e; });
  // le cierge, dans la main gauche ; la machette, dans la droite
  const candle = (() => { const f = forge(); f.add(new CylinderGeometry(0.024, 0.027, 0.13, 9), new Matrix4().makeTranslation(0, 0.02, 0), '#f3c987'); f.add(new CylinderGeometry(0.029, 0.026, 0.02, 9), new Matrix4().makeTranslation(0.004, 0.075, 0), '#ffe3ae'); return f.mesh(); })();
  const tongue = [['#ff7a1e', 0.13, 0.26], ['#ffd873', 0.075, 0.17]].map(([color, w, h]) => { const s = spark(color as string, 1, man); s.scale.set(w as number, h as number, 1); s.center.set(0.5, 0.22); return s; }), halo = spark('#ff6a1c', 0.75, man); halo.material.opacity = 0.32;
  const blade = (() => {
    const f = forge(), g = new BufferGeometry(), shape: [number, number, number][] = [[0.14, -0.026, 0.026], [0.4, -0.046, 0.034], [0.8, -0.078, 0.038], [1.14, -0.118, 0.036], [1.32, -0.112, 0.012], [1.42, -0.045, -0.036]], p: number[] = [], c: number[] = []; // y, le tranchant, le dos
    for (const s of [-1, 1]) for (let i = 0; i + 1 < shape.length; i++) { const [a, b] = [shape[i], shape[i + 1]], w = (r: number[], k: number): V => [k === 1 ? s * 0.006 : 0, r[0], r[1] + (r[2] - r[1]) * [0, 0.3, 1][k]]; for (const k of [0, 1]) p.push(...w(a, k), ...w(b, k), ...w(a, k + 1), ...w(a, k + 1), ...w(b, k), ...w(b, k + 1)); }
    g.setAttribute('position', new BufferAttribute(new Float32Array(p), 3)); g.computeVertexNormals(); void c;
    f.add(g, undefined, ([, y, z]) => { const edge = z < -0.02 - y * 0.05; return edge ? '#fff0dc' : grit(Math.round(y * 44) + Math.round(z * 160) * 5) > 0.62 ? '#8a5a44' : '#c4aa9a'; });
    f.add(new CylinderGeometry(0.018, 0.022, 0.18, 8), new Matrix4().makeTranslation(0, 0.05, 0), '#2a1710'); for (const y of [0, 0.05, 0.1]) f.add(new CylinderGeometry(0.024, 0.024, 0.016, 8), new Matrix4().makeTranslation(0, y, 0), '#8a5a30'); const m = f.mesh(); m.material = hot; return m;
  })();
  const ember = spark('#ff5a14', 0.42, man); ember.material.opacity = 0.3; // la pointe, chaude
  const shadow = new Mesh(new PlaneGeometry(1, 0.9).rotateX(-Math.PI / 2), new MeshBasicMaterial({ map: blur, color: '#080101', transparent: true, opacity: 0.8, depthWrite: false, side: DoubleSide })); shadow.position.y = 0.013; man.add(shadow);

  // --- Derrière lui : la boue, et les étincelles de la lame ---
  const smear = [...Array(44)].map(() => { const m = new Mesh(new PlaneGeometry(0.3, 0.46).rotateX(-Math.PI / 2), new MeshBasicMaterial({ map: blur, color: '#120403', transparent: true, opacity: 0, depthWrite: false, side: DoubleSide })); m.visible = false; group.add(m); return { m, t: 99 }; });
  const chips = [...Array(14)].map((_, i) => ({ s: spark(i % 2 ? '#ffd27a' : '#ff8a30', 0.028, group), v: new Vector3(), t: 9 })); for (const { s } of chips) s.visible = false;

  // --- Le squelette : deux os et un genou, entre deux points ---
  const up = new Vector3(0, 1, 0), place = (m: Mesh, a: Vector3, b: Vector3, roll?: Vector3) => {
    const y = b.clone().sub(a).normalize(); if (!roll) { m.quaternion.setFromUnitVectors(up, y); m.position.copy(a); return; }
    const x = new Vector3().crossVectors(y, roll).normalize(), z = new Vector3().crossVectors(x, y); m.quaternion.setFromRotationMatrix(new Matrix4().makeBasis(x, y, z)); m.position.copy(a);
  };
  const joint = (a: Vector3, b: Vector3, l0: number, l1: number, pole: Vector3) => { const d = b.clone().sub(a), long = Math.min(l0 + l1 - 0.004, Math.max(0.05, d.length())); d.normalize(); const k = (l0 * l0 - l1 * l1 + long * long) / (2 * long), h = Math.sqrt(Math.max(0, l0 * l0 - k * k)), side = pole.clone().addScaledVector(d, -pole.dot(d)).normalize(); return { mid: a.clone().addScaledVector(d, k).addScaledVector(side, h), end: a.clone().addScaledVector(d, long) }; };

  const him = { x: HOLE.x, z: HOLE.z, turn: Math.PI }; let state: 'gone' | 'wait' | 'out' | 'follow' = 'gone', trail: Point[] = [], clock = 0, gone = 0, speed = 0, look = 0, stuck = 0, still = 0, low = 0, wet = -1, breath = 1, heard = 0, tilt = 0, trod = 0, sown = 0, opened = 0, flash = 0, reach = 0, heat = 0, pyre: Door | undefined, anchor: Point = { x: 0, z: 0 }; const burnt = new Map<Door, number>();
  const reset = () => { state = 'gone'; man.visible = false; Object.assign(him, HOLE, { turn: Math.PI }); trail = []; gone = speed = stuck = still = low = opened = flash = reach = heat = 0; pyre = undefined; burnt.clear(); wet = -1; breath = 1; for (const p of smear) { p.t = 99; p.m.visible = false; } for (const c of chips) { c.t = 9; c.s.visible = false; } };
  const tip = new Vector3();

  const self = {
    noise: (() => {}) as (what: Noise, loud?: number, side?: number) => void,
    /** La voie est-elle libre, d'un point à l'autre ? Repousse un corps hors des murs et des portes. */
    clear: (() => true) as (a: Point, b: Point, pad: number) => boolean,
    fit: (() => {}) as (body: Point, radius: number, through?: Door) => void,
    reset,
    /** Il laisse derrière lui une traînée de feu, qui meurt en deux secondes (room-hell.ts). */
    sow: (() => {}) as (x: number, z: number) => void,
    /** La porte qu'il brûle : combien, et la force des flammes (room-hell.ts). */
    scorch: (() => {}) as (door: Door, much: number, force: number) => void,
    /** Le rideau brûle : il est là. `wake` : ses yeux s'ouvrent, de 0 à 1. */
    stand: () => { reset(); state = 'wait'; man.visible = true; }, wake: 0,
    /** Il sort, et ne nous lâche plus. */
    go: () => { if (state === 'wait') { state = 'out'; trail = [{ x: HOLE.x, z: ROOM.depth - 0.55 }]; } },
    /** La part de la lumière du sol en feu qui l'éclaire. */
    set glow(v: number) { uniforms.rise.value = v; },
    touches: (p: { x: number; y: number; z: number }, wide: number) => state !== 'gone' && p.y < 1.75 && Math.hypot(p.x - him.x, p.z - him.z) < wide,
    /** Une bombe à eau : son cierge s'éteint, puis se rallume tout seul. */
    soak: () => { wet = 0; self.noise('blow', 1.6); },
    get state() { return { burning: pyre && burnt.get(pyre), state, x: him.x, z: him.z, turn: him.turn, trail: trail.length, low, wet, speed }; },
    live: (dt: number, me: Body, calm: boolean) => {
      if (state === 'gone') return; clock += dt; const near = far(me, him), seen = self.clear(me, him, 0.02), pan = Math.sin(Math.atan2(him.x - me.x, him.z - me.z) - me.turn) * 0.7, loud = Math.min(1, 1.6 / (0.6 + near * near * 0.3)) * (seen ? 1 : 0.45);
      // --- Où il va ---
      let goal: Point | undefined, turn = him.turn;
      if (state === 'wait') turn = Math.atan2(me.x - him.x, me.z - him.z);
      else {
        const last = trail[trail.length - 1] ?? him; const door = sill(me), aim = door ?? me; if (state === 'follow' && far(aim, last) > 0.14) trail.push({ x: aim.x, z: aim.z });
        if (state === 'out') { if (far(him, trail[0]) < 0.1) { state = 'follow'; trail = [{ x: aim.x, z: aim.z }]; } }
        else {
          look -= dt; if (look <= 0) { look = 0.2; for (let i = trail.length - 1; i > 0; i--) if (self.clear(him, trail[i], 0.17)) { trail.splice(0, i); break; } }
          while (trail.length && far(him, trail[0]) < 0.12) { trail.shift(); stuck = 0; }
        }
        let left = trail.length ? far(him, trail[0]) : 0; for (let i = 1; i < trail.length; i++) left += far(trail[i], trail[i - 1]);
        const wait = state === 'follow' && !door && ((seen && near < STOP + (speed > 0.05 ? 0 : 0.35)) || (!seen && left < STOP));
        if (!wait && trail.length) {
          goal = trail[0];
          if (far(him, anchor) > 0.1 || Math.abs(bend(Math.atan2(goal.x - him.x, goal.z - him.z) - him.turn)) > 0.7) { anchor = { x: him.x, z: him.z }; stuck = 0; } else stuck += dt;
          if (stuck > 0.7) for (const d of doors) if (d.turn && !d.flat && !d.taken && !d.hush && !d.slam && !d.bolt && d.goal > 0.5) { // une porte ouverte le gêne : il la referme
            const a = (d.open * Math.PI) / 2, [ux, uz] = [d.out * Math.sin(a), d.along * Math.cos(a)], k = Math.max(0, Math.min(d.width, (him.x - d.x) * ux + (him.z - d.z) * uz)); if (Math.hypot(him.x - d.x - ux * k, him.z - d.z - uz * k) < 0.3) { d.goal = 0; stuck = -0.6; self.noise('creak', loud, pan); break; } }
          if (stuck > 2) { stuck = 0; if (trail.length > 1) trail.shift(); else trail = [{ x: aim.x, z: aim.z }]; if (!seen && near > 3) Object.assign(him, { x: trail[0].x, z: trail[0].z }); } // coincé pour de bon, hors de vue : il est déjà plus loin
        } else stuck = 0;
        // on s'est enfermé : son cierge contre la porte, et le bois brûle
        const shut = door && far(him, door) < 0.5 ? doors.find((d) => d.turn && !d.flat && !d.bolt && !d.taken && !d.hush && !d.slam && d.goal < 0.5 && d.open < 0.05 && Math.abs(d.x - door.x) < 0.9 && me.z > d.z0 - 0.1 && me.z < d.z1 + 0.1) : undefined;
        if (shut) { goal = undefined; opened += dt; } else opened = 0;
        if (shut && opened > 1.3 && wet < 0) {
          if (pyre !== shut) { pyre = shut; heat = 0; self.noise('blaze', 0.7 * loud, pan); }
          const much = Math.min(1, (burnt.get(shut) ?? 0) + dt / BURNS); burnt.set(shut, much); heat = Math.min(1, heat + dt * 0.7);
          if (much >= 1) { shut.turn = undefined; shut.open = shut.goal = 1; shut.hush = true; shut.leaf!.visible = false; self.scorch(shut, 1, 0); pyre = undefined; heat = 0; self.noise('boom', 0.35, pan); self.noise('blaze', 0.8, pan); }
        } else heat = Math.max(0, heat - dt * 0.8);
        if (pyre) { self.scorch(pyre, burnt.get(pyre) ?? 0, heat); if (!heat && pyre !== shut) pyre = undefined; }
        reach += ((shut ? 1 : 0) - reach) * (1 - Math.exp(-dt * 1.6));
        turn = goal ? Math.atan2(goal.x - him.x, goal.z - him.z) : seen || door ? Math.atan2(me.x - him.x, me.z - him.z) : him.turn;
      }
      const off = bend(turn - him.turn); him.turn += Math.sign(off) * Math.min(Math.abs(off), SPIN * Math.min(1, 0.25 + Math.abs(off)) * dt);
      // il avance par à-coups : une jambe tire l'autre
      const phase = (gone / STEP) % 1, lurch = calm ? 1 : 0.42 + 1.05 * Math.max(0, Math.sin(phase * Math.PI * 2 - 0.4)) ** 0.8, pace = (state === 'out' ? 0.62 : near > 3.4 ? HURRY : PACE) * lurch * (1 - low * 0.92) * (wet >= 0 && wet < 2.4 ? 0 : 1);
      speed += ((goal ? pace * Math.max(0, Math.cos(off)) ** 2 : 0) - speed) * (1 - Math.exp(-dt * 7)); if (!goal && speed < 0.02) speed = 0;
      const was = { x: him.x, z: him.z }; if (goal) { const k = Math.min(1, (speed * dt) / Math.max(1e-3, far(him, goal))); him.x += (goal.x - him.x) * k; him.z += (goal.z - him.z) * k; }
      if (state === 'follow') { if (near < 0.62) { const a = Math.atan2(him.x - me.x, him.z - me.z) + 0.5, k = Math.max(0.05, 0.62 - near) * Math.min(1, dt * 9); him.x += Math.sin(a) * k; him.z += Math.cos(a) * k; } self.fit(him, 0.18);
        if (sill(him)) { Object.assign(him, was); const back = sill(him); if (back) Object.assign(him, back); } } // rien ne le pousse à travers une cloison
      const went = far(him, was); gone += went + (Math.abs(off) > 0.08 && !goal ? 0.3 * dt : 0); const go = Math.min(1, speed / 0.5);
      still = state === 'follow' && reach < 0.2 && speed < 0.05 && near < 2.2 && seen ? still + dt : 0; low += ((still > SQUAT ? 1 : 0) - low) * (1 - Math.exp(-dt * (still > SQUAT ? 1.6 : 2.6)));
      if (state === 'wait') low = Math.max(low, 0);
      // --- La pose, dans son repère : y vers le haut, z devant lui ---
      const q = 0.6 * soft(low), k = calm ? 0 : 1, sway = k * Math.sin(phase * Math.PI * 2), air = k * Math.sin(clock * 1.1), hipY = 0.8 - 0.035 * go * Math.abs(sway) - 0.43 * q + 0.006 * air, lean = 0.62 + 0.09 * go * sway + 0.42 * q + 0.02 * air - (state === 'wait' ? 0.28 : 0), twist = 0.12 * sway * go;
      const hip = new Vector3(0.02 * sway * go, hipY, -0.1 - 0.16 * q), spine = new Vector3(Math.sin(twist) * 0.12, Math.cos(lean), Math.sin(lean)).normalize(), neck = hip.clone().addScaledVector(spine, TRUNK + 0.05), right = new Vector3(Math.cos(twist), 0, -Math.sin(twist));
      place(trunk, hip, neck, new Vector3(0, -Math.sin(lean), Math.cos(lean))); trunk.quaternion.multiply(new Quaternion().setFromAxisAngle(up, twist * 0.6));
      cloth.position.copy(hip); cloth.rotation.set(0.12 + 0.25 * q, twist, 0); cloth.scale.y = 1 - 0.3 * q;
      // le pied gauche avance, le droit traîne
      const swing = (u: number) => { const v = ((u % 1) + 1) % 1; return v < 0.36 ? { z: -0.24 + 0.5 * soft(v / 0.36), y: Math.sin((Math.PI * v) / 0.36) } : { z: 0.26 - 0.5 * ((v - 0.36) / 0.64), y: 0 }; }, paces = [swing(phase), swing(phase + 0.52)];
      [-1, 1].forEach((s, i) => {
        const g = go * k, foot = new Vector3(s * (0.13 + 0.09 * q), 0.075 + g * paces[i].y * (i ? 0.012 : 0.07), (i ? -0.06 : 0.1) * (1 - g) * (1 - q) + g * paces[i].z * (i ? 0.8 : 1) - (i ? 0.1 : 0) * g + q * (i ? -0.22 : 0.16)), from = hip.clone().addScaledVector(right, s * 0.085);
        const { mid, end } = joint(from, foot, THIGH, SHIN, new Vector3(s * (0.35 + 0.8 * q), 0.12, 1)); place(thighs[i], from, mid); place(shins[i], mid, end); feet[i].position.set(end.x, Math.max(0, end.y - 0.075), end.z); feet[i].rotation.set(-0.25 * g * paces[i].y * (i ? 0 : 1) + (i && q ? 0.35 * q : 0), s * (0.18 + 0.4 * q), 0);
      });
      const chest = hip.clone().addScaledVector(spine, 0.44);
      // la main gauche porte le cierge devant ; la droite traîne la lame, ou s'appuie au sol
      { const from = chest.clone().addScaledVector(right, 0.178), hand = new Vector3(0.27, 0.98 - 0.24 * q + 0.012 * air + 0.015 * sway * go, 0.52 + 0.1 * q + 0.08 * reach), { mid, end } = joint(from, hand, ARM, FORE + 0.02, new Vector3(0.75, -0.7, -0.35)); place(arms[1], from, mid); place(fores[1], mid, end); candle.position.copy(end).add(new Vector3(0, 0.06, 0.02)); candle.rotation.set(0.06 * air, 0, -0.08 + 0.05 * sway * go); }
      const flame = candle.position.clone().add(new Vector3(0.004, 0.095, 0));
      { const from = chest.clone().addScaledVector(right, -0.178), hand = new Vector3(-0.3 - 0.04 * q, 0.6 + 0.03 * sway * go - 0.49 * q, -0.04 + 0.05 * go * sway + 0.46 * q), { mid, end } = joint(from, hand, ARM, FORE + 0.02, new Vector3(-0.6, 0.15, -1)); place(arms[0], from, mid); place(fores[0], mid, end);
        const grip = end.clone().add(new Vector3(0, -0.015, 0)), drop = Math.max(0.02, grip.y - 0.022), flat = Math.sqrt(Math.max(0, BLADE * BLADE - drop * drop)), a = Math.PI + 0.24 - 0.1 * sway * go + 0.5 * q, end2 = new Vector3(grip.x + Math.sin(a) * flat, 0.022, grip.z + Math.cos(a) * flat); place(blade, grip, end2, new Vector3(0, 1, 0)); tip.copy(end2); const beat = calm ? 1 : 0.88 + 0.12 * Math.sin(clock * 2.1); hot.uniforms.pulse.value = beat; ember.position.copy(grip).lerp(end2, 0.9); ember.material.opacity = 0.32 * beat; }
      // la tête : baissée quand il marche ; accroupi, elle se lève vers nous et se penche
      const eyeY = 1.55, aim = Math.atan2(eyeY - neck.y - 0.15, Math.max(0.5, near)), side = Math.max(-0.6, Math.min(0.6, bend(Math.atan2(me.x - him.x, me.z - him.z) - him.turn))); tilt += (((still > SQUAT + 1 ? 0.42 * Math.sin(Math.floor((clock + 1) / 4.5) * 2.4) : 0) + 0.05 * sway * go) - tilt) * (1 - Math.exp(-dt * 1.3));
      const douse = wet >= 0 ? Math.min(1, wet * 6) * (1 - soft((wet - OUT) / 0.5)) : 0, stare = wet >= 0.4 && wet < OUT ? 1 : 0;
      head.position.copy(neck).add(new Vector3(0, -0.02, 0.01)); head.rotation.order = 'YXZ'; head.rotation.set(stare ? 0.5 : 0.24 - 0.2 * go * 0 - (0.5 * q + (state === 'wait' ? 0.3 : 0.16)) * Math.max(-0.3, aim) + 0.03 * air, stare ? 0.5 : side * 0.8, tilt * k);
      man.position.set(him.x, 0, him.z); man.rotation.y = him.turn; man.updateMatrixWorld();
      // --- Le feu qu'il porte ---
      if (wet >= 0) { const before = wet; wet += dt; if (before < OUT && wet >= OUT) self.noise('flick', loud, pan); if (wet > OUT + 0.6) wet = -1; }
      const quiver = calm ? 1 : 0.9 + 0.1 * Math.sin(clock * 7.3) * Math.sin(clock * 3.1), burn = (1 - douse) * quiver; uniforms.lit.value = burn; tongue.forEach((s, i) => { s.position.copy(flame); s.visible = burn > 0.02; s.scale.set((i ? 0.075 : 0.13) * (0.7 + 0.3 * burn), (i ? 0.17 : 0.26) * burn * (1 + k * 0.08 * Math.sin(clock * 11 + i)), 1); s.material.rotation = k * 0.09 * Math.sin(clock * 2.3 + i) + speed * 0.12; }); halo.position.copy(flame); halo.material.opacity = 0.32 * burn; candle.localToWorld(uniforms.flame.value.set(0, 0.14, 0));
      const lids = self.wake * (!calm && (clock % 5.3) < 0.13 ? 0.1 : 1); for (const e of eyes) { e.scale.set(0.058 + near * 0.012, (0.048 + near * 0.012) * lids, 1); e.visible = lids > 0.01; }
      // --- Ce qu'on entend, ce qui reste par terre ---
      if (Math.floor(gone / 0.09) !== sown && went && speed > 0.05) { sown = Math.floor(gone / 0.09); const [s, c] = [Math.sin(him.turn), Math.cos(him.turn)], a = (grit(sown) - 0.5) * 0.3; self.sow(him.x - s * 0.24 + c * a, him.z - c * 0.24 - s * a); }
      const beat = Math.floor(gone / STEP + 0.45); if (beat !== heard && went) {
        heard = beat; self.noise('scrape', 0.9 * loud, pan); self.noise('step', 0.16 * loud, pan); flash = calm ? 0 : 0.35;
        const p = smear[trod++ % smear.length]; p.t = 0; p.m.position.set(him.x - Math.sin(him.turn) * 0.2 - Math.cos(him.turn) * 0.1, 0.0116 + (trod % 9) * 0.0001, him.z - Math.cos(him.turn) * 0.2 + Math.sin(him.turn) * 0.1); p.m.rotation.y = him.turn; }
      for (const p of smear) { if (p.t > 40) { p.m.visible = false; continue; } p.t += dt; p.m.visible = true; p.m.material.opacity = 0.85 * Math.min(1, p.t * 2) * (1 - p.t / 40); }
      flash = Math.max(0, flash - dt); const edge = tip.clone().applyMatrix4(man.matrix);
      for (const c of chips) { c.t += dt; if (c.t > 0.45) { c.s.visible = false; if (flash > 0 && grit(clock * 13 + c.v.x) > 0.6) { c.t = 0; c.s.position.copy(edge); c.v.set((grit(clock * 3 + c.v.z) - 0.5) * 1.1, 0.5 + grit(clock * 7) * 0.9, (grit(clock * 5 + c.v.y) - 0.5) * 1.1); } continue; } c.s.visible = true; c.v.y -= dt * 4.5; c.s.position.addScaledVector(c.v, dt); if (c.s.position.y < 0.02) c.s.position.y = 0.02; c.s.material.opacity = 1 - c.t / 0.45; }
      if (state === 'follow' && near < 1.75 && seen) { breath -= dt; if (breath <= 0) { breath = 4.2 + 2.5 * grit(clock); self.noise('whisper', 1, pan); } } else breath = Math.min(breath, 0.8);
    }
  };
  return self;
};
export type Maxhete = ReturnType<typeof buildMaxhete>;
