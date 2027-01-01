// Près de l'entrée. La vitre rose : de près, on devine des gens qui dansent ; « Knock », un silence, et quelqu'un répond au même rythme, la main posée sur le verre. Le séchoir : « Dry », les mains mouillées. Les bières oubliées : « Drink », d'un trait.
import { BufferAttribute, CanvasTexture, CircleGeometry, Color, CylinderGeometry, DoubleSide, Group, IcosahedronGeometry, Mesh, MeshBasicMaterial, NearestFilter, PlaneGeometry, SRGBColorSpace, ShaderMaterial, SphereGeometry, Vector3 } from 'three';
import { EYE, ROW } from './room-map';
import type { Body, Noise, Spot } from './room-tasks';
import { foil } from './room-traces';

type V = [number, number, number];
/** Un verre : où il est posé, vers où regarde l'étiquette, et dans quelle cabine (`z`), s'il y est. */
export interface Glass { /** Posé sur le séchoir : il tremble avec lui. */ shaky?: boolean; at: V; to: [number, number]; z?: [number, number] }
/** La vitre : milieu, largeur, bas et haut. Le séchoir : milieu, dessous. */
const PANE = { x: 1.5, width: 1.3, low: 1.05, high: 2.05 };
export const DRYER = { x: 3.25, y: 1.15, z: 0.09 };
/** Le silence avant qu'on réponde à la vitre ; le temps que la main y reste. */
const REPLY = 1.3, STAY = 3.4;
/** Combien de temps les mains restent mouillées, et combien de temps le séchoir souffle. */
const WET = 50, BLOW = 4.9;
/** Où l'on se penche pour se sécher, de combien, et en combien de temps. */
const UNDER = { x: 3.25, z: 0.78, turn: Math.PI, tilt: -0.36 }, BEND = 0.1, LEAN = 0.5;
const soft = (x: number) => { const u = Math.max(0, Math.min(1, x)); return u * u * (3 - 2 * u); };

export const buildClub = (group: Group, light: (at: V, normal: V) => V, glasses: Glass[], beer: CanvasTexture) => {
  // --- La vitre : des silhouettes floues, plus nettes quand elles s'approchent, et une main ---
  const veil = new ShaderMaterial({
    transparent: true, depthWrite: false, side: DoubleSide, uniforms: { time: { value: 0 }, near: { value: 0 }, come: { value: 0 }, hand: { value: 0 } },
    vertexShader: 'varying vec2 at; void main() { at = uv * vec2(1.3, 1.); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec2 at; uniform float time, near, come, hand;
      float limb(vec2 p, vec2 a, vec2 b, float r) { vec2 u = p - a, v = b - a; return length(u - v * clamp(dot(u, v) / dot(v, v), 0., 1.)) - r; }
      float join(float a, float b) { float k = .085, h = clamp(.5 + .5 * (b - a) / k, 0., 1.); return mix(b, a, h) - k * h * (1. - h); }
      float dancer(vec2 p, float size, float beat, float lift) { // debout, coupé à la taille ; tout bouge depuis les hanches
        p /= size; float s = sin(beat), lean = s * .05; p.x -= lean * (p.y + .2) * 1.6; p.y -= abs(cos(beat)) * .025;
        float d = length((p - vec2(s * .02, .6)) * vec2(1.16, .9)) - .092; d = min(d, length((p - vec2(s * .02 - .018, .63)) * vec2(1., 1.05)) - .093); d = join(d, limb(p, vec2(s * .01, .5), vec2(0., .42), .042));
        d = join(d, min(limb(p, vec2(0., .41), vec2(.105, .355), .046), limb(p, vec2(0., .41), vec2(-.105, .355), .046))); d = join(d, limb(p, vec2(0., .28), vec2(s * -.02, .08), .092)); d = join(d, limb(p, vec2(s * -.02, .02), vec2(s * -.03, -.5), .118));
        vec2 e = vec2(.2, .3 + .22 * lift), w = vec2(.16 + .05 * s, .38 + .42 * lift); d = join(d, min(limb(p, vec2(.13, .38), e, .032), limb(p, e, w, .027)));
        vec2 f = vec2(-.185, .19), g = vec2(-.175 + .03 * s, .0 + .05 * s); return join(d, min(limb(p, vec2(-.13, .38), f, .032), limb(p, f, g, .027))) * size;
      }
      void main() {
        vec2 q = floor(at * 56.) / 56.; float dark = 0., t = time * 1.9;
        dark = max(dark, .5 * smoothstep(.075, -.05, dancer(q - vec2(.2, .1), .8, t, .9)));
        dark = max(dark, .42 * smoothstep(.085, -.05, dancer(q - vec2(1.12, .06), .76, t * .5 + 1.4, .15)));
        dark = max(dark, .38 * smoothstep(.09, -.05, dancer((q - vec2(.86, .12)) * vec2(-1., 1.), .66, t + 2.2, 1.)));
        float edge = mix(.085, .06, come); dark = max(dark, mix(.5, .7, come) * smoothstep(edge, -.04, dancer(q - vec2(mix(.52, .6, come), mix(.02, .0, come)), mix(.84, 1.12, come), t * mix(.5, .12, come) + .6, .1)));
        vec2 h = (floor(at * 90.) / 90. - vec2(.8, .5)) / .92; h = mat2(.985, .17, -.17, .985) * h; float m = limb(h, vec2(0., -.012), vec2(0., .02), .042);
        for (int i = 0; i < 4; i++) { float k = float(i) - 1.5; m = min(m, limb(h, vec2(k * .023, .05), vec2(k * .034, .125 - abs(k - .3) * .014), .0095)); } m = min(m, limb(h, vec2(-.036, -.01), vec2(-.082, .05), .0105));
        float touch = hand * smoothstep(.012, -.008, m);
        vec3 c = mix(vec3(.13, .01, .055), vec3(.42, .06, .12), touch * .55); float a = max(dark * near, touch * .92);
        gl_FragColor = vec4(c, a);
      }`
  });
  const pane = new Mesh(new PlaneGeometry(PANE.width, PANE.high - PANE.low), veil); pane.position.set(PANE.x, (PANE.low + PANE.high) / 2, 0.026); pane.renderOrder = 1; group.add(pane);
  let taps: number[] = [], now = 0, answer = -1, beats: number[] = [], said = 0, come = 0, hand = 0;

  // --- Les bières : ce qu'il en reste, dans un dessin à chacune ---
  const TALL = 0.18, beers = glasses.map(({ at, to, z }) => {
    const whole = new Group(), board = document.createElement('canvas'), full = beer.image as HTMLCanvasElement; Object.assign(board, { width: full.width, height: full.height }); const pen = board.getContext('2d')!; pen.drawImage(full, 0, 0);
    const map = Object.assign(new CanvasTexture(board), { magFilter: NearestFilter, colorSpace: SRGBColorSpace }), side = new CylinderGeometry(0.042, 0.033, TALL, 10, 1, true).translate(0, TALL / 2, 0), uv = side.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setX(i, 1 - uv.getX(i)); // le plan est en miroir, l'étiquette non
    const [r, g, b] = light([at[0], at[1] + 0.1, at[2]], [to[0], 0, to[1]]), shade = new Color(Math.min(1, 0.3 + r * 0.7), Math.min(1, 0.3 + g * 0.6), Math.min(1, 0.3 + b * 0.6));
    // à moitié pleine : la bière et l'étiquette sont dans l'image, le haut du verre est transparent
    const foam = new Mesh(new CircleGeometry(0.0365, 10).rotateX(-Math.PI / 2), new MeshBasicMaterial({ color: new Color('#f3ecc9').multiply(shade), side: DoubleSide })); foam.position.y = TALL * 0.49;
    whole.add(foam, new Mesh(side, new MeshBasicMaterial({ map, color: shade, transparent: true, side: DoubleSide, alphaTest: 0.03 }))); whole.position.set(...at); whole.rotation.y = Math.atan2(-to[0], -to[1]); group.add(whole);
    const [w, h] = [board.width, board.height], TOP = 0.45, END = 0.94, clear = pen.getImageData(2, Math.round(h * 0.3), 1, 1).data;
    /** `k` : ce qui a été bu, de 0 à 1. La mousse descend avec la bière et laisse un voile. */
    const level = (k: number) => {
      const from = Math.round(h * TOP), down = Math.round(h * (END - TOP) * k); pen.clearRect(0, from, w, h * (END - TOP)); pen.drawImage(full, 0, from, w, h * (END - TOP) - down, 0, from + down, w, h * (END - TOP) - down);
      if (down) { pen.fillStyle = `rgba(${clear[0]},${clear[1]},${clear[2]},${clear[3] / 255})`; pen.fillRect(0, from, w, down); pen.fillStyle = 'rgba(243,236,201,.4)'; for (let i = 0; i < down * 1.4; i++) pen.fillRect((i * 37) % w, from + ((i * 53) % down), 1 + (i % 3), 1); }
      foam.position.y = TALL * (0.49 - 0.44 * k); foam.scale.setScalar(1 - 0.18 * k); foam.visible = k < 0.97; map.needsUpdate = true;
    };
    return { whole, foam, level, home: new Vector3(...at), turn: whole.rotation.y, z, empty: false, t: -1, seen: -1 };
  });
  const shaky = beers[glasses.findIndex((g) => g.shaky)] as (typeof beers)[number] | undefined;
  const LIFT = 0.45, GULP = 1.25;
  let owed = 0;

  // --- Le séchoir : l'air qu'on devine, les gouttes, et ce qui traîne dessous ---
  const air = new MeshBasicMaterial({ color: '#e9fff4', transparent: true, opacity: 0, depthWrite: false, side: DoubleSide }), streaks = Array.from({ length: 9 }, (_, i) => { const m = new Mesh(new PlaneGeometry(0.005, 0.15), air); m.position.set(DRYER.x + (i / 8 - 0.5) * 0.17, 1, DRYER.z + 0.02 + (i % 3) * 0.03); m.visible = false; group.add(m); return m; });
  const drops = Array.from({ length: 26 }, (_, i) => { const m = new Mesh(new SphereGeometry(0.004 + (i % 3) * 0.0014, 4, 3), new MeshBasicMaterial({ color: '#d8fff2' })); m.visible = false; group.add(m); return m; });
  const litter = [[3.12, 0.3, 0.5], [3.42, 0.36, 1.9], [3.27, 0.46, 4]].map(([x, z, turn], i) => {
    const l = light([x, 0.03, z], [0, 1, 0]), g = i === 0 ? new PlaneGeometry(0.09, 0.09).rotateX(-Math.PI / 2) : new IcosahedronGeometry(0.03 + 0.006 * i, 0).scale(1.25, 0.62, 1), n = g.attributes.normal, p = g.attributes.position, c: number[] = [];
    if (i) for (let v = 0; v < p.count; v++) { const k = 1 + 0.35 * Math.sin(p.getX(v) * 310 + i) * Math.sin(p.getZ(v) * 270); p.setXYZ(v, p.getX(v) * k, p.getY(v), p.getZ(v) * k); }
    if (i) g.computeVertexNormals(); for (let v = 0; v < p.count; v++) c.push(...l.map((k) => Math.min(1.05, (0.35 + k * 0.7) * (i ? 0.6 + 0.24 * n.getY(v) : 1)))); g.setAttribute('color', new BufferAttribute(new Float32Array(c), 3));
    const m = new Mesh(g, i ? new MeshBasicMaterial({ vertexColors: true, side: DoubleSide }) : foil(2)); m.position.set(x, i ? 0.02 : 0.009, z); m.rotation.y = turn; group.add(m); return { m, push: 0, way: (i - 1) * 0.55, flat: !i };
  });
  let damp = 0, blow = -1, hush = () => {}, lean: { from: Body; k: number; back: boolean } | undefined, bob = 0;
  const stop = () => { blow = -1; air.opacity = 0; for (const s of [...streaks, ...drops]) s.visible = false; };

  const self = {
    noise: (() => () => {}) as (what: Noise, loud?: number, side?: number) => () => void,
    /** Des coups sur la vitre ; `near` : les nôtres. */
    knock: (() => {}) as (at: { x: number; mid: number }, hits: [number, number][], near: boolean) => void,
    /** On porte un verre à la bouche. */
    get busy() { return !!lean || beers.some((b) => b.t >= 0); },
    /** Penché sous le séchoir : de combien les yeux descendent. */
    get low() { return lean ? BEND * soft(lean.k) : 0; },
    /** Les mains sont mouillées, ou le séchoir souffle : « Dry » passe avant l'autocollant. */
    get wet() { return damp > 0 || blow >= 0; },
    /** Les bières bues depuis la dernière fois : elles se rendent aux urinoirs. */
    get full() { return owed; }, relieve: () => { owed = 0; },
    get state() { return { damp, blow, come, hand, taps: taps.length, answer, empty: beers.map((b) => b.empty), push: litter.map((l) => +l.push.toFixed(2)) }; },
    spots: (me: Body): Spot[] => {
      if (self.busy) return [];
      const found: Spot[] = [];
      if (Math.abs(me.x - PANE.x) < 0.95 && me.z < 1.15) found.push({ word: 'knock', x: Math.max(PANE.x - 0.4, Math.min(PANE.x + 0.4, me.x)), z: 0, act: () => { if (answer >= 0) return; self.knock({ x: PANE.x, mid: 0 }, [[0, 0.5]], true); taps.push(now); if (taps.length > 5) taps.shift(); } });
      const ready = damp > 0 && blow < 0;
      if (ready) found.push({ word: 'dry', x: DRYER.x, z: DRYER.z, act: () => { blow = 0; damp = 0; bob = 0; hush = self.noise('air'); lean = { from: { x: me.x, z: me.z, turn: me.turn, tilt: me.tilt }, k: 0, back: false }; } });
      for (const b of beers) if (!b.empty && !(b === shaky && (ready || blow >= 0)) && (!b.z || (me.x > ROW.left && me.z > b.z[0] && me.z < b.z[1]))) found.push({ word: 'drink', x: b.home.x, z: b.home.z, act: () => { b.t = 0; } });
      return found;
    },
    /** `leave` : on veut partir. `rinsing` : on se lave les mains. `low` : de combien on est assis. */
    live: (time: number, dt: number, me: Body, low: number, rinsing: boolean, leave: boolean, calm: boolean) => {
      now += dt;
      // --- La vitre ---
      const far = Math.hypot(me.x - PANE.x, me.z); pane.visible = far < 6; const u = veil.uniforms; u.time.value = calm ? 1 : time % 3600; u.near.value = 0.22 + 0.78 * soft((3.2 - far) / 2.2);
      if (taps.length && answer < 0 && now - taps[taps.length - 1] > REPLY) { beats = taps.map((t) => t - taps[0]); taps = []; if (far < 2.6) { answer = 0; said = 0; } }
      if (answer >= 0) {
        answer += dt; while (said < beats.length && answer > 0.35 + beats[said]) { self.knock({ x: PANE.x, mid: 0 }, [[0, 0.4]], false); said++; }
        if (answer > beats[beats.length - 1] + STAY + 1.4) answer = -1;
      }
      const last = beats[beats.length - 1] ?? 0, here = answer >= 0 && answer < last + STAY, touch = answer > last + 0.75 && answer < last + STAY; come += ((here || taps.length ? 1 : 0) - come) * (1 - Math.exp(-dt * (here ? 2.6 : 1.3))); hand += ((touch ? 1 : 0) - hand) * (1 - Math.exp(-dt * (touch ? 9 : 2.2))); u.come.value = come; u.hand.value = hand;
      // --- Les verres ---
      for (const b of beers) if (b.t >= 0) {
        const before = b.t; b.t += dt; const { t } = b, sip = Math.max(0, Math.min(1, (t - LIFT) / GULP)), near = calm ? 0 : soft(t < LIFT + GULP ? t / LIFT : 1 - (t - LIFT - GULP) / LIFT);
        if (before < LIFT && t >= LIFT) self.noise('sip', 1); if (before < LIFT + 0.6 && t >= LIFT + 0.6) self.noise('sip', 0.8);
        const step = Math.round(sip * 24); if (step !== b.seen) { b.seen = step; b.level(step / 24); }
        const [s, c] = [Math.sin(me.turn), Math.cos(me.turn)], tilt = soft(sip * 1.4), tip = near * (0.12 + 0.85 * tilt); b.whole.position.set(b.home.x + (me.x + s * 0.31 - b.home.x) * near, b.home.y + (EYE - low - 0.27 + 0.075 * tilt - b.home.y) * near + Math.sin(Math.PI * near) * 0.05, b.home.z + (me.z + c * 0.31 - b.home.z) * near);
        b.whole.quaternion.setFromAxisAngle(new Vector3(-c, 0, s), tip); b.whole.rotateY(b.turn);
        if (t > LIFT * 2 + GULP) { b.t = -1; b.empty = true; owed++; b.whole.position.copy(b.home); b.whole.rotation.set(0, b.turn, 0); self.noise('clink', 0.8); }
      }
      // --- Le séchoir ---
      if (lean) { // on se penche, on frotte dans l'air, on se redresse
        if (leave || blow < 0) lean.back = true; lean.k = Math.max(0, Math.min(1, lean.k + ((lean.back ? -dt : dt) / LEAN) * (calm ? 99 : 1)));
        const { from } = lean, k = soft(lean.k), turn = Math.atan2(Math.sin(UNDER.turn - from.turn), Math.cos(UNDER.turn - from.turn)), up = lean.back ? -0.1 : from.tilt, next = calm || lean.back ? 0 : 0.014 * Math.sin(blow * 10.5) * k;
        me.x = from.x + (UNDER.x - from.x) * k; me.z = from.z + (UNDER.z - from.z) * k; if (lean.k < 1 || lean.back) { me.turn = from.turn + turn * (lean.back ? 1 : k); me.tilt = up + (UNDER.tilt - up) * k; } else me.tilt += next - bob; bob = next;
        if (lean.back && !lean.k) lean = undefined;
      }
      if (rinsing) damp = WET; else damp = Math.max(0, damp - dt);
      if (blow >= 0) {
        blow += dt; const power = soft(blow / 0.5) * (1 - soft((blow - BLOW + 0.6) / 0.6)), glass = shaky;
        air.opacity = 0.2 * power; streaks.forEach((s, i) => { const k = (blow * 2.3 + i * 0.37) % 1; s.visible = !calm; s.position.y = DRYER.y - 0.05 - k * 0.42; s.scale.set(1.3, 0.5 + Math.sin(Math.PI * k), 1); s.rotation.z = Math.sin(blow * 9 + i * 2) * 0.12; });
        const left = 1 - Math.max(0, blow - 0.5) / (BLOW - 1.5); // de moins en moins de gouttes, jusqu'aux mains sèches
        drops.forEach((d, i) => { const w = blow * 2.4 + i * 0.618, k = w % 1, a = Math.floor(w) * 2.4 + i * 1.9, out = 0.03 + (0.1 + 0.05 * Math.sin(i * 3.7)) * k; d.visible = blow > 0.35 && !calm && i / drops.length < left; d.position.set(DRYER.x + Math.sin(a) * out * 1.5, 1.03 + 0.05 * Math.sin(a * 1.7) - 0.12 * k - 0.5 * k * k, DRYER.z + 0.14 + Math.abs(Math.cos(a)) * out); });
        const shake = calm ? 0 : power * (0.75 + 0.25 * Math.sin(blow * 11)); // le verre tremble, tourne un peu, la mousse ballotte
        if (glass && glass.t < 0) { glass.whole.position.set(glass.home.x + Math.sin(blow * 61) * 0.0055 * shake, glass.home.y + Math.abs(Math.sin(blow * 47)) * 0.004 * shake, glass.home.z + Math.sin(blow * 53) * 0.004 * shake); glass.whole.rotation.set(Math.sin(blow * 49) * 0.05 * shake, glass.turn + Math.sin(blow * 5) * 0.12 * shake, Math.sin(blow * 57) * 0.06 * shake); glass.foam.rotation.set(Math.sin(blow * 19) * 0.16 * shake, 0, Math.sin(blow * 23) * 0.16 * shake); }
        for (const l of litter) { const add = calm ? 0 : dt * power * 0.12 * Math.exp(-l.push * 2.2) * (1 + 0.8 * Math.sin(blow * 7 + l.way * 9)); l.push += add; l.m.position.z += add; l.m.position.x += add * l.way; l.m.rotation.y += add * (l.way || 0.4) * 7; if (l.flat) l.m.rotation.x = calm ? 0 : -0.16 * power * Math.abs(Math.sin(blow * 13)); }
        if (blow > BLOW || lean?.back || Math.hypot(me.x - DRYER.x, me.z - DRYER.z) > 1.5) { hush(); stop(); if (glass && glass.t < 0) { glass.whole.position.copy(glass.home); glass.whole.rotation.set(0, glass.turn, 0); glass.foam.rotation.set(0, 0, 0); } }
      }
    }
  };
  return self;
};
export type Club = ReturnType<typeof buildClub>;
