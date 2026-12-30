// La cigarette aux lèvres (« Smoke », room-visit.ts) : on n'en voit que le bout, en bas de l'écran. Elle ne fume pas sans arrêt :
// de temps en temps on tire (la braise rougit, elle raccourcit), puis on souffle. Consumée, elle tombe d'elle-même ; le mégot reste par terre (room-visit.ts).
import { AdditiveBlending, BufferAttribute, BoxGeometry, BufferGeometry, CanvasTexture, Color, DoubleSide, Group, Mesh, MeshBasicMaterial, type OrthographicCamera, PerspectiveCamera, PlaneGeometry, Scene, ShaderMaterial, Sprite, SpriteMaterial, type WebGLRenderer } from 'three';
import type { Body, Noise } from './room-tasks';

const LIGHT = [1.25, 2.1]; // le briquet prend, la cigarette aussi
/** Le nombre de bouffées. Puis, en secondes : le temps d'inspirer avant de souffler, celui que le nuage se défasse, et l'attente avant la suivante. */
const PUFFS = 4, DRAW = 1.5, CLOUD = 4.3, REST = 0.8; // moins de trente secondes en tout, briquet compris
/** Ce qui dépasse des lèvres, neuve et consumée, en mètres. */
const FRESH = 0.078, SPENT = 0.03, R = 0.0042;

const ease = (u: number) => { const k = Math.min(1, Math.max(0, u)); return k * k * (3 - 2 * k); };
export const grit = (n: number) => { const v = Math.sin(n * 91.7) * 4375.5; return v - Math.floor(v); };
/** Un anneau : où, quel rayon, quelle couleur ; `hot` : il brille seul ; `rough` : irrégulier, comme la cendre ; `fall` : il pend. */
export interface Ring { at: number; r: number; tint: string; hot?: boolean; rough?: boolean; fall?: number }
/** Un petit cylindre d'anneaux, le long de x. `l` : la lumière qu'il reçoit. */
export const rod = (rings: Ring[], l: number[], around = 10, shade = 1) => {
  const p: number[] = [], c: number[] = [];
  const spot = (i: number, k: number) => { const { at, r, rough, fall = 0 } = rings[i], a = (k / around) * Math.PI * 2, f = rough ? 0.82 + 0.3 * grit(i * 13 + (k % around)) : 1; return [at, Math.sin(a) * r * f - fall, Math.cos(a) * r * f]; };
  for (let i = 0; i + 1 < rings.length; i++) for (let k = 0; k < around; k++) for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 0], [1, 1], [0, 1]]) {
    const ring = rings[i + a], up = Math.sin(((k + b) / around) * Math.PI * 2), speck = ring.rough ? 0.72 + 0.5 * grit((i + a) * 5 + k) : 1;
    p.push(...spot(i + a, k + b)); c.push(...new Color(ring.tint).toArray().map((v, n) => v * (ring.hot ? 1.5 : Math.min(1.1, 0.35 + l[n] * 0.55) * (shade - 0.28 + (1.34 - shade) * up) * speck)));
  }
  const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(p), 3)); g.setAttribute('color', new BufferAttribute(new Float32Array(c), 3));
  return new Mesh(g, new MeshBasicMaterial({ vertexColors: true, side: DoubleSide }));
};

export const buildSmoke = () => {
  const veil = new ShaderMaterial({
    transparent: true, depthTest: false, depthWrite: false,
    uniforms: { time: { value: 0 }, wide: { value: 1 }, on: { value: 0 }, lean: { value: 0 }, late: { value: 0 }, pace: { value: 0 }, puff: { value: -1 }, strand: { value: 0 }, tip: { value: [0, 0] } },
    vertexShader: 'varying vec2 at; void main() { at = uv; gl_Position = vec4(position.xy * 2.0, 0.0, 1.0); }',
    fragmentShader: `
      varying vec2 at; uniform float time, wide, on, lean, late, pace, puff, strand; uniform vec2 tip;
      float grit(vec2 p) { p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
      float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(grit(i), grit(i + vec2(1, 0)), f.x), mix(grit(i + vec2(0, 1)), grit(i + vec2(1, 1)), f.x), f.y); }
      float cloud(vec2 p) { return noise(p) * 0.55 + noise(p * 2.1 + 7.3) * 0.3 + noise(p * 4.3 + 1.7) * 0.15; }
      void main() {
        vec2 p = vec2((at.x - 0.5) * wide, at.y);
        float h = p.y - tip.y, thick = 0.0;
        // la tête tourne : le bas suit tout de suite, le haut traîne
        float bent = mix(lean, late, smoothstep(0.0, 0.7, h)) * pow(max(h, 0.0), 1.25);
        if (h > 0.0 && strand > 0.0) for (int k = 0; k < 3; k++) {
          float n = float(k), s = time * (0.75 + n * 0.13) - h * (5.4 + n * 1.3) + n * 2.4;
          float x = tip.x + bent + pow(h, 1.3) * (0.13 * sin(s) + 0.06 * sin(s * 1.9 + n) + (n - 1.0) * (0.12 + pace * 0.22)) + 0.05 * h * (noise(vec2(h * 5.0 - time * 0.9, n * 9.0)) - 0.5);
          float w = 0.007 + 0.05 * pow(h, 1.2) * (0.6 + 0.4 * sin(s * 1.3 + n)), d = (p.x - x) / w;
          float torn = 0.35 + 0.9 * cloud(vec2(p.x * 7.0 + n * 5.0, h * 5.0 - time * 0.95));
          thick += strand * exp(-d * d) * torn * (n == 0.0 ? 0.5 : 0.3) * smoothstep(0.0, 0.05, h) * pow(max(0.0, 1.0 - h * (1.05 + pace * 0.5)), 0.85);
        }
        if (puff >= 0.0) { // on souffle : un nuage part de la bouche, s'ouvre et se défait
          vec2 q = vec2(p.x - bent * 0.6 - 0.02, p.y + 0.08); float r = 0.12 + 0.75 * sqrt(puff), far = length(q * vec2(0.8, 1.0)) / r;
          thick += smoothstep(1.0, 0.25, far + 0.55 * (cloud(vec2(p.x * 3.2, p.y * 3.2 - puff * 2.4)) - 0.5)) * cloud(vec2(p.x * 5.0 + 3.0, p.y * 5.0 - puff * 5.0)) * 0.95 * smoothstep(0.0, 0.08, puff) * pow(1.0 - puff, 1.6);
        }
        gl_FragColor = vec4(0.66, 0.76, 0.7, min(0.62, thick) * on);
      }`
  });
  const air = new Scene(), sheet = new Mesh(new PlaneGeometry(1, 1), veil); sheet.frustumCulled = false; air.add(sheet);

  // --- Le bout de la cigarette : le papier s'étire des lèvres à la braise ; il pointe vers -z, comme le regard ---
  const near = new Scene(), lens = new PerspectiveCamera(68, 1, 0.01, 1), whole = new Group(), end = new Group(); near.add(whole); whole.add(end);
  const lit = [1, 1.05, 0.98], seam = (at: number, tint: string): Ring => ({ at, r: R, tint });
  const paper = rod([seam(0, '#efece2'), seam(0.3, '#e6e3d8'), seam(0.55, '#f3f1e8'), seam(0.8, '#e9e6da'), seam(1, '#efe9da')], lit, 14, 0.86); paper.rotation.y = Math.PI / 2; whole.add(paper);
  const rim = rod([seam(-0.0002, '#efe9da'), { at: 0.0014, r: R * 0.99, tint: '#9a7650' }, { at: 0.0026, r: R * 0.97, tint: '#2b1d18' }], lit, 14, 0.86);
  const coal = rod([{ at: 0.0024, r: R * 0.95, tint: '#ff8a3a', hot: true }, { at: 0.004, r: R * 0.95, tint: '#ff4a14', hot: true, rough: true }, { at: 0.0054, r: R * 0.92, tint: '#d8380e', hot: true, rough: true }], lit, 14, 0.86);
  const ash = rod([{ at: 0, r: R * 0.93, tint: '#5e5450', rough: true }, { at: 0.002, r: R * 0.9, tint: '#a7a7a1', rough: true }, { at: 0.005, r: R * 0.86, tint: '#84847f', rough: true }, { at: 0.008, r: R * 0.8, tint: '#b4b4ad', rough: true }, { at: 0.0098, r: R * 0.45, tint: '#93938d', rough: true }, { at: 0.01, r: 0, tint: '#7b7b76' }], lit, 14, 0.86);
  for (const m of [rim, coal, ash]) { m.rotation.y = Math.PI / 2; end.add(m); } ash.position.z = -0.0052;
  const board = Object.assign(document.createElement('canvas'), { width: 32, height: 32 }), pen = board.getContext('2d')!, round = pen.createRadialGradient(16, 16, 0, 16, 16, 16);
  round.addColorStop(0, 'rgba(255,255,255,.8)'); round.addColorStop(0.5, 'rgba(255,255,255,.2)'); round.addColorStop(1, 'rgba(255,255,255,0)'); pen.fillStyle = round; pen.fillRect(0, 0, 32, 32);
  const halo = new Sprite(new SpriteMaterial({ map: new CanvasTexture(board), color: '#ff5a1c', transparent: true, blending: AdditiveBlending, depthWrite: false, depthTest: false })); halo.position.z = -0.004; end.add(halo);
  const flake = new Mesh(new PlaneGeometry(0.0022, 0.0016), new MeshBasicMaterial({ color: '#a0a09a', side: DoubleSide })); near.add(flake); flake.visible = false;

  // --- Une neuve : le tabac au bout, un briquet qui monte, la flamme ---
  const leaf = rod([{ at: 0, r: R * 0.97, tint: '#8a6434', rough: true }, { at: 0.0003, r: 0, tint: '#a57c44' }], lit, 14); leaf.rotation.y = Math.PI / 2; end.add(leaf);
  const sheetlet = Object.assign(document.createElement('canvas'), { width: 24, height: 48 }), ink = sheetlet.getContext('2d')!; for (let y = 0; y < 48; y++) for (let x = 0; x < 24; x++) { const v = 1 - y / 48, wide = v < 0.3 ? Math.sqrt(1 - ((0.3 - v) / 0.3) ** 2) : (1 - (v - 0.3) / 0.7) ** 0.8, d = Math.abs(x - 11.5) / (11 * wide + 0.01); ink.fillStyle = `rgba(255,255,255,${Math.max(0, 1 - d ** 2.4)})`; ink.fillRect(x, y, 1, 1); }
  const drip = new CanvasTexture(sheetlet), lighter = new Group(), flame = new Group(), part = (w: number, h: number, d: number, y: number, color: string) => { const m = new Mesh(new BoxGeometry(w, h, d), [0.7, 0.55, 1.15, 0.5, 1, 0.6].map((k) => { const c = new MeshBasicMaterial({ color }); c.color.multiplyScalar(k); return c; })); m.position.y = y; lighter.add(m); return m; };
  part(0.0125, 0.045, 0.007, -0.0285, '#e8478f'); part(0.0118, 0.0052, 0.0066, -0.0034, '#b9bdc0'); part(0.0052, 0.0034, 0.0044, 0.0006, '#3c3f42').position.x = 0.0034; near.add(lighter, flame);
  const tongues = ([['#ff7a1e', 0.0125, 0.03, 0.55], ['#ffd873', 0.0075, 0.02, 0.9], ['#4c7dff', 0.007, 0.007, 0.5]] as const).map(([color, w, h, a]) => { const s = new Sprite(new SpriteMaterial({ map: drip, color, transparent: true, opacity: a, blending: AdditiveBlending, depthWrite: false, depthTest: false })); s.center.set(0.5, 0.12); s.scale.set(w, h, 1); flame.add(s); return { s, w, h, a }; });
  lighter.visible = flame.visible = false;

  const u = veil.uniforms, was = { x: 0, z: 0, turn: 0 };
  let t = -1, up = 0, time = 0, puffs = 0, drawn = false, blown = false, burnt = 0, glow = 0.4, grown = 0.7, away = 0, drop = -1, flying = -1, raw = false, lighting = false;
  const self = {
    noise: (() => {}) as (what: Noise, loud?: number) => void,
    /** Elle vient de quitter les lèvres : le mégot tombe devant. */
    fallen: (() => {}) as (me: Body) => void,
    /** La cigarette arrive aux lèvres. */
    begin: (me: Body, unlit = false) => {
      t = time = up = puffs = burnt = 0; drawn = blown = false; grown = unlit ? 0.1 : 0.7; drop = flying = -1; glow = unlit ? 0 : 0.4; whole.visible = true; raw = lighting = unlit; Object.assign(was, { x: me.x, z: me.z, turn: me.turn });
    },
    /** Une cigarette aux lèvres. */
    get on() { return t >= 0; },
    get state() { return { t, puffs, burnt, puff: u.puff.value as number, glow, drop }; },
    /** Ce qu'il y a de fumée devant les yeux : un peu tout le temps, beaucoup quand on souffle. */
    get haze() { const p = u.puff.value as number; return t < 0 || raw ? 0 : Math.max(0.2, p >= 0 ? ease(p / 0.08) * (1 - ease((p - 0.45) / 0.55)) : 0); },
    /** Pour les essais : aller droit à la bouffée n. */
    skip: (n: number) => { puffs = n; burnt = (n / PUFFS) * 0.96; },
    /** `quiet` : on ne tire pas maintenant (on lit, la vue est guidée). `aside` : les mains passent devant la bouche, elle se baisse. `power` : ce qui reste de lumière. */
    live: (dt: number, me: Body, wide: number, fov: number, quiet: boolean, aside: boolean, power: number, calm: boolean) => {
      if (t < 0 || !dt) return;
      t += dt; up = Math.min(1, up + dt / 0.7);
      const jump = Math.hypot(me.x - was.x, me.z - was.z) > 0.6, spin = jump ? 0 : Math.atan2(Math.sin(me.turn - was.turn), Math.cos(me.turn - was.turn)) / dt, walk = jump ? 0 : Math.hypot(me.x - was.x, me.z - was.z) / dt;
      Object.assign(was, { x: me.x, z: me.z, turn: me.turn });
      const to = (v: { value: number }, goal: number, k: number) => { v.value += (goal - v.value) * (1 - Math.exp(-dt * k)); }, push = calm ? 0 : Math.max(-1, Math.min(1, -spin * 0.32));
      to(u.lean, push, 6); to(u.late, push * 1.5, 2); to(u.pace, calm ? 0 : Math.min(1, walk / 1.5), 2.2);
      away += ((aside ? 1 : 0) - away) * (1 - Math.exp(-dt * 6));
      // --- Une bouffée peu après l'avoir prise, puis de temps en temps ---
      if (raw) { // on l'allume
        const was = t - dt, passed = (s: number) => was < s && t >= s;
        if (passed(LIGHT[0]) || passed(LIGHT[0] - 0.42)) self.noise('flick', passed(LIGHT[0]) ? 1 : 0.7); // la première étincelle ne prend pas
        if (t > LIGHT[1] - 0.25) { raw = false; time = 0.71; } // on tire dessus pour qu'elle prenne
      }
      if (drop < 0 && !raw && (!(quiet || aside) || drawn)) time += dt;
      if (!drawn && puffs < PUFFS && time > 0.7) { drawn = true; time = 0; puffs++; self.noise('draw', puffs < 2 ? 1 : 0.6); }
      if (drawn && !blown && time > DRAW) { blown = true; self.noise('blow', puffs < 2 ? 0.9 : 0.55); if (grown > 0.6) { grown = 0.15; flying = 0; } }
      const pull = drawn && !blown ? Math.sin(Math.PI * Math.min(1, time / DRAW)) : 0;
      const fire = raw ? 0 : 1; glow += (fire * (0.32 + 1.1 * pull) - glow) * (1 - Math.exp(-dt * 7)); grown = Math.min(1.25, grown + fire * dt * (0.03 + 0.3 * pull));
      burnt = Math.min(1, burnt + (fire * dt * (pull > 0 ? 1 : 0.3)) / (PUFFS * (DRAW + 0.3 * (CLOUD + REST))));
      if (drawn && pull) burnt = Math.max(burnt, ((puffs - 1 + time / DRAW) / PUFFS) * 0.96);
      u.puff.value = blown && time < DRAW + CLOUD ? (time - DRAW) / CLOUD : -1;
      u.strand.value = drawn ? Math.min(1, time / 0.9) * Math.max(0, 1 - Math.max(0, time - DRAW) / (CLOUD * 0.8)) : 0;
      if (drawn && time > DRAW + CLOUD + REST) { time = 0.7; drawn = blown = false; }
      // --- Il n'en reste que le filtre : elle glisse des lèvres ---
      if (puffs >= PUFFS && !drawn && drop < 0 && !quiet && !aside) { drop = 0; }
      if (drop >= 0) { const before = drop; drop += dt; if (before < 0.42 && drop >= 0.42) self.fallen(me); if (drop > 1.2) { t = -1; u.on.value = 0; whole.visible = false; return; } }
      // --- Où est le bout : toujours en bas de l'écran, un peu à droite ---
      const long = FRESH + (SPENT - FRESH) * burnt, deep = 0.034 + long, tall = Math.tan((fov * Math.PI) / 360), bob = calm ? 0 : Math.sin(t * 1.3) * 0.006 + Math.sin(t * 7) * 0.012 * u.pace.value, low = (1 - up) ** 2 * 0.5 + away * 0.5;
      const x = 0.1 * Math.min(1, wide) + u.lean.value * 0.03, y = -0.74 - low + bob + 0.02 * pull, k = drop < 0 ? 0 : calm ? (drop > 0.4 ? 9 : 0) : Math.max(0, drop - 0.12) ** 2 * 7;
      const tip = [x * tall * deep, (y - k) * tall * deep, -deep], lips = [tip[0] * 0.7 + 0.004, tip[1] - 0.016, -0.034];
      whole.position.set(lips[0], lips[1], lips[2]); whole.rotation.set(Math.atan2(tip[1] - lips[1], long) - k * 0.5, -Math.atan2(tip[0] - lips[0], long), 0, 'YXZ');
      paper.scale.x = long; end.position.z = -long; ash.scale.x = grown;
      for (const m of [paper, rim, ash]) m.material.color.setScalar(0.12 + 0.88 * power);
      const caught = !raw; coal.visible = ash.visible = rim.visible = halo.visible = caught; leaf.visible = !caught;
      { // le briquet, sous le bout
        const rise = calm ? (t > 0.5 && t < LIGHT[1] + 0.5 ? 1 : 0) : ease((t - 0.25) / 0.5) * (1 - ease((t - LIGHT[1] - 0.25) / 0.45)), on = lighting && t < LIGHT[1] + 1; lighter.visible = on && rise > 0; flame.visible = on && t > LIGHT[0] && t < LIGHT[1] + 0.3;
        if (t > LIGHT[1] + 1) lighting = false;
        lighter.position.set(tip[0] + 0.0035, tip[1] - 0.0125 - (1 - rise) * 0.05, tip[2] - 0.0045); flame.position.set(lighter.position.x - 0.0025, lighter.position.y + 0.0016, lighter.position.z);
        const live = calm ? 1 : 0.86 + 0.09 * Math.sin(t * 31) + 0.07 * Math.sin(t * 47 + 1), born = ease((t - LIGHT[0]) / 0.12); for (const { s, w, h } of tongues) { s.scale.set(w * (1.06 - live * 0.1), h * live * born * (1 - 0.25 * pull), 1); s.material.rotation = calm ? 0 : 0.07 * Math.sin(t * 9) + u.lean.value * 0.4 - 0.2 * pull; }
      }
      coal.material.color.setScalar(0.45 + glow * 0.75); halo.material.opacity = Math.min(1, glow * 0.7); halo.scale.setScalar(0.016 + 0.014 * glow);
      if (flying >= 0) { flying += dt; flake.visible = flying < 0.7 && !calm; flake.position.set(tip[0] + 0.002 * Math.sin(flying * 9), tip[1] - 0.09 * flying ** 2, tip[2]); flake.rotation.set(flying * 5, flying * 7, 0); if (flying > 0.7) flying = -1; } else flake.visible = false;
      u.tip.value = [x * 0.5, (y - k) * 0.5 + 0.5]; u.time.value = calm ? 4 : t; u.wide.value = wide; u.on.value = up * power * (1 - away);
      if (lens.fov !== fov || lens.aspect !== wide) { lens.fov = fov; lens.aspect = wide; lens.updateProjectionMatrix(); }
    },
    render: (renderer: WebGLRenderer, flat: OrthographicCamera) => {
      if (t < 0) return;
      const auto = renderer.autoClear; renderer.autoClear = false; renderer.clearDepth(); renderer.render(near, lens); if (u.puff.value >= 0 || u.strand.value > 0) renderer.render(air, flat); renderer.autoClear = auto;
    }
  };
  return self;
};
