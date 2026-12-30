// Dans la salle de « Buried », derrière la sculpture : une petite vanne rouillée. « Turn », trois fois : les tuyaux grondent et la salle se remplit.
// L'eau noire monte jusqu'au menton de la sculpture ; on finit dessous, le puits bleu et son visage au-dessus de soi, puis le noir et les toilettes.
import { AdditiveBlending, CanvasTexture, CylinderGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, NearestFilter, PlaneGeometry, SRGBColorSpace, ShaderMaterial, Sprite, SpriteMaterial, TorusGeometry, Vector3, type BufferGeometry } from 'three';
import type { Noise } from './room-tasks';

type V = [number, number, number];
interface Kit { scene: Group; plan: Group; size: { wide: number; deep: number; high: number }; well: { x: number; z: number }; haze: Record<'thick' | 'tone', { value: unknown }>; rust: (g: BufferGeometry, tint: string) => Mesh<BufferGeometry, MeshBasicMaterial>; pipe: (from: V, to: V, r: number, tint: string) => void; /** Devant son visage, là où le courant porte. */ face: { x: number; z: number } }

/** Où est la vanne ; elle se touche depuis la plate-forme. */
const VALVE = { x: 0.42, y: 1.06, z: 15.5 };
/** Durée d'un tour, montée de l'eau, puis le temps passé dessous avant le noir et le retour. */
const SPIN = 1.25, RISE = 15.5, FADE = 20, END = 22;
/** Du ras du sol au menton de la sculpture. */
const LOW = 0.03, FULL = 2.42;
/** Là où l'eau tombe des tuyaux : x, hauteur, z, rayon. */
const JETS: [number, number, number, number][] = [[-2.7, 4, 16.7, 0.075], [2.5, 4, 16.7, 0.06], [-5, 3.65, 9.6, 0.05]];
/** Les bouffées de bulles : combien à la fois en vie, combien de bulles chacune, et toutes les combien de secondes on souffle. */
const BREATHS = 2, PUFF = 24, EVERY = 2.5;
const soft = (from: number, to: number, x: number) => { const u = Math.min(1, Math.max(0, (x - from) / (to - from))); return u * u * (3 - 2 * u); };

export const buildFlood = ({ scene, plan, size, well, haze, rust, pipe, face }: Kit) => {
  // --- La vanne : un tuyau sorti de l'eau, un coude vers le mur, un volant à quatre rayons ---
  const { x: vx, y: vy, z: vz } = VALVE;
  pipe([vx, 0, vz + 0.14], [vx, vy + 0.06, vz + 0.14], 0.036, '#8d6a50'); pipe([vx, vy, vz + 0.14], [vx, vy, size.deep], 0.036, '#8d6a50'); pipe([vx, vy, vz + 0.15], [vx, vy, vz + 0.02], 0.02, '#a08a78');
  for (const y of [0.42, vy - 0.12]) pipe([vx, y, vz + 0.14], [vx, y + 0.05, vz + 0.14], 0.052, '#6d4a36');
  const wheel = new Group(), RED = '#74382a'; wheel.position.set(vx, vy, vz);
  wheel.add(rust(new TorusGeometry(0.135, 0.017, 6, 20).translate(vx, vy, vz), RED), rust(new CylinderGeometry(0.032, 0.032, 0.045, 8).rotateX(Math.PI / 2).translate(vx, vy, vz), '#8a6a54'));
  for (const a of [0, Math.PI / 2]) wheel.add(rust(new CylinderGeometry(0.011, 0.011, 0.26, 5).rotateZ(a + 0.3).translate(vx, vy, vz), RED));
  for (const m of wheel.children) (m as Mesh).geometry.translate(-vx, -vy, -vz);
  plan.add(wheel);

  // --- La surface : noire vue d'en haut, avec le puits bleu qui s'y reflète ; vue d'en dessous, une fenêtre claire au-dessus de soi ---
  const sea = new ShaderMaterial({
    transparent: true, depthWrite: false, side: DoubleSide,
    uniforms: { ...haze, time: { value: 0 }, deep: { value: 0 }, below: { value: 0 }, high: { value: size.high }, well: { value: [well.x, -well.z] }, jets: { value: JETS.map(([x, , z]) => new Vector3(x, -z, 0)) }, me: { value: new Vector3() } },
    vertexShader: 'varying vec3 at; void main() { vec4 p = modelMatrix * vec4(position, 1.); at = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }',
    fragmentShader: `varying vec3 at; uniform float time, deep, below, high, thick; uniform vec3 tone, me, jets[3]; uniform vec2 well;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
      float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
      float ring(vec2 c, float force) { float r = distance(at.xz, c); return sin(r * 13. - time * 6.) * exp(-r * .75) * force; }
      float swell(vec2 p) { return noise(p * 1.3 + time * vec2(.35, .2)) * .6 + noise(p * 3.1 - time * vec2(.3, .5)) * .28 + noise(p * 7. + time * .7) * .1; }
      void main() {
        vec2 p = at.xz; float e = .06, h = swell(p);
        vec2 slope = vec2(swell(p + vec2(e, 0.)) - h, swell(p + vec2(0., e)) - h) / e * .11;
        float rings = ring(jets[0].xy, 1.) + ring(jets[1].xy, 1.) + ring(jets[2].xy, .8) + ring(me.xy, .35 * me.z);
        slope += rings * .05;
        vec3 view = at - cameraPosition; float far = length(view); view /= far;
        vec3 N = normalize(vec3(-slope.x, 1., -slope.y));
        float fogged = 1. - exp(-pow(far * thick, 2.));
        if (below < .5) {
          vec3 r = reflect(view, N); r.y = max(r.y, .04); vec2 q = abs(p + r.xz * (high - at.y) / r.y - well);
          float light = (1. - smoothstep(.3, 1.05, q.x)) * (1. - smoothstep(.2, .9, q.y)), glow = exp(-dot(q, q) * .35);
          float edge = pow(1. - clamp(dot(-view, N), 0., 1.), 4.);
          vec3 c = vec3(.006, .012, .015) + vec3(.1, .14, .18) * edge + vec3(.45, .72, 1.08) * light * .8 + vec3(.1, .19, .32) * glow * .8;
          c += vec3(.5, .62, .75) * smoothstep(.55, .95, rings) * .4 + vec3(.4, .5, .56) * smoothstep(.76, .8, noise(p * 2.2 + slope * 3. + time * .05) * .7 + noise(p * 9.) * .3) * .16;
          gl_FragColor = vec4(mix(c, tone, fogged), mix(.5, mix(.97, .72, edge), smoothstep(0., .5, deep)));
        } else {
          float up = view.y + dot(slope, view.xz) * 2.2, open = smoothstep(.14, .42, up);
          vec3 c = mix(vec3(.008, .04, .05), vec3(.012, .06, .075), open) + vec3(.35, .6, .7) * pow(clamp(h * 1.5 - .1, 0., 1.), 7.) * (.25 + open * .5);
          gl_FragColor = vec4(mix(c, tone, fogged * .8 * (1. - open)), mix(.93, .03 + .5 * h * h, open)); // elle assombrit sans voiler : le visage reste lisible au travers
        }
      }`
  });
  const surface = new Mesh(new PlaneGeometry(size.wide * 2, size.deep).rotateX(-Math.PI / 2).translate(0, 0, -size.deep / 2), sea); surface.renderOrder = 7; surface.visible = false; surface.frustumCulled = false; scene.add(surface);

  // --- L'eau qui tombe des tuyaux ---
  const spout = new ShaderMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: { time: { value: 0 }, force: { value: 0 }, level: { value: 0 }, ...haze },
    vertexShader: 'varying vec3 at; varying float far; void main() { vec4 p = modelMatrix * vec4(position, 1.); at = p.xyz; far = distance(p.xyz, cameraPosition); gl_Position = projectionMatrix * viewMatrix * p; }',
    fragmentShader: `varying vec3 at; varying float far; uniform float time, force, level, thick;
      void main() { if (at.y < level || at.y < 4. - force * 4.5) discard; float k = at.y * 6. + time * 13. + at.x * 41. + at.z * 57.; gl_FragColor = vec4(vec3(.5, .66, .8) * (.2 + .4 * smoothstep(-.2, 1., sin(k) * .5 + sin(k * 2.3) * .5)) * exp(-pow(far * thick, 2.)) * min(1., force * 3.), 1.); }`
  });
  const falls = JETS.map(([x, top, z, r]) => { const m = new Mesh(new CylinderGeometry(r * 0.75, r * 1.7, top, 7, 6, true).translate(x, top / 2, -z), spout); m.renderOrder = 6; m.visible = false; scene.add(m); return m; });

  // --- Dessous : on souffle, par bouffées, et les bulles remontent devant les yeux jusqu'à la surface ---
  const board = Object.assign(document.createElement('canvas'), { width: 16, height: 16 }), pen = board.getContext('2d')!; pen.strokeStyle = 'rgba(200,235,245,.9)'; pen.lineWidth = 1.6; pen.beginPath(); pen.arc(8, 8, 5.5, 0, 7); pen.stroke(); pen.fillStyle = 'rgba(255,255,255,.9)'; pen.fillRect(5, 4, 3, 2);
  const round = new CanvasTexture(board), bubbles = [...Array(BREATHS * PUFF)].map((_, i) => {
    const s = new Sprite(new SpriteMaterial({ map: round, transparent: true, opacity: 0, depthWrite: false, fog: false })), n = (k: number) => { const v = Math.sin((i + 1) * k) * 4375.5; return v - Math.floor(v); };
    s.renderOrder = 11; s.visible = false; scene.add(s);
    return { s, puff: i % PUFF, breath: Math.floor(i / PUFF), size: 0.011 + 0.034 * n(3.7) ** 2.4, late: n(5.9) ** 1.4 * 1.35, a: n(1.3) * 6.28, out: 0.03 + 0.1 * n(2.1), pace: 0.34 + 0.24 * n(7.7), from: new Vector3(), of: -1 };
  });

  // la lumière du puits, étalée derrière le visage : vu d'en dessous, il se découpe
  const wash = Object.assign(document.createElement('canvas'), { width: 32, height: 32 }), brush = wash.getContext('2d')!, spread = brush.createRadialGradient(16, 16, 0, 16, 16, 16);
  spread.addColorStop(0, 'rgba(150,215,235,.85)'); spread.addColorStop(0.45, 'rgba(120,190,215,.36)'); spread.addColorStop(1, 'rgba(90,160,190,0)'); brush.fillStyle = spread; brush.fillRect(0, 0, 32, 32);
  const halo = new Sprite(new SpriteMaterial({ map: new CanvasTexture(wash), transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false, fog: false })); halo.scale.set(2.5, 2.2, 1); halo.position.set(face.x - 0.24, 2.98, -(face.z + 1.7)); halo.renderOrder = 5; halo.visible = false; scene.add(halo);

  let turns = 0, spin = -1, time = -1, under = 0, dived = false, warm = 0, air = 0, breath = -1;
  const self = {
    noise: (_what: Noise, _much?: number) => {},
    /** Le niveau de l'eau, en mètres. */
    level: 0,
    /** Le temps depuis le troisième tour ; -1 avant. */
    get time() { return time; },
    get turns() { return turns; },
    /** De 0 à 1 : a-t-on la tête sous l'eau. */
    get under() { return under; },
    /** On avance moins vite dans l'eau. */
    get pace() { return 1 - 0.62 * soft(0.45, 1.5, self.level); },
    /** Dessous, on flotte : plus de passerelle, et le courant porte doucement jusque sous le visage de la sculpture. */
    drift: (me: { x: number; z: number }, dt: number, calm: boolean) => {
      if (!calm && under > 0.5) { const [dx, dz] = [face.x - me.x, face.z - me.z], far = Math.hypot(dx, dz), go = Math.min(far, dt * Math.min(1.1, far * 0.9) * soft(RISE - 3, RISE, time)); if (far > 0.01) { me.x += (dx / far) * go; me.z += (dz / far) * go; } }
      me.x = Math.max(-4.3, Math.min(4.3, me.x)); me.z = Math.max(0.6, Math.min(15.4, me.z));
    },
    /** La lumière, à la fin. */
    get light() { return time < 0 ? 1 : 1 - soft(FADE, END - 0.1, time); },
    get over() { return time >= END; },
    reset: () => { turns = 0; spin = time = -1; under = self.level = 0; dived = false; air = 0; breath = -1; for (const b of bubbles) b.of = -1; halo.visible = false; wheel.rotation.z = 0; for (const m of [surface, ...falls]) m.visible = true; surface.position.y = -9; spout.uniforms.force.value = 0; warm = 3; for (const { s } of bubbles) s.visible = false; }, // dessinées une fois dans le noir : rien ne saccade au troisième tour,
    spots: () => (time < 0 && spin < 0 ? [{ word: 'turn' as const, x: VALVE.x, z: VALVE.z, act: () => { spin = 0; self.noise('creak', 1.5); } }] : []),
    live: (now: number, dt: number, me: { x: number; z: number; turn: number }, eye: number, calm: boolean) => {
      if (spin >= 0) { // un tour : ça résiste, puis ça vient
        spin += dt / SPIN; const u = Math.min(1, spin); wheel.rotation.z = -(turns + soft(0.12, 1, u) + (calm ? 0 : 0.03 * Math.sin(u * 60) * (1 - u))) * 2.1;
        if (spin >= 1) { spin = -1; turns++; self.noise('groan', 0.3 + 0.35 * turns); if (turns === 3) time = 0; }
      }
      if (time < 0) { if (warm > 0 && !--warm) for (const m of [surface, ...falls]) m.visible = false; return; }
      time += dt;
      const u = Math.min(1, Math.max(0, (time - 0.9) / (RISE - 0.9))); const calmly = LOW + (FULL - LOW) * (0.35 * u * u + 0.65 * u);
      self.level = calmly + 0.24 * soft(eye - 0.17, eye - 0.13, calmly) * (1 - soft(FULL - 0.3, FULL, calmly)); // une vague passe par-dessus les yeux : la surface n'est jamais juste devant
      under = soft(-0.05, 0.05, self.level - eye); if (under > 0.5 && !dived) { dived = true; self.noise('glug'); }
      const t = calm ? 4 : now % 1000, bob = calm ? 0 : 0.012 * Math.sin(now * 1.7);
      surface.visible = true; surface.position.y = self.level + bob; sea.uniforms.time.value = t; sea.uniforms.deep.value = self.level - 0.3; sea.uniforms.below.value = self.level + bob > eye ? 1 : 0; sea.uniforms.me.value.set(me.x, -me.z, soft(0.3, 0.5, self.level));
      halo.visible = under > 0; halo.material.opacity = 0.75 * soft(RISE - 3.2, RISE + 0.5, time);
      const force = Math.min(1, time / 0.9) * (1 - soft(RISE - 1.5, RISE + 1, time)); spout.uniforms.time.value = calm ? 4 : now % 100; spout.uniforms.force.value = force; spout.uniforms.level.value = self.level; for (const m of falls) m.visible = force > 0.01;
      if (dived) air += dt;
      const blown = Math.floor(air / EVERY); if (dived && blown > breath) { breath = blown; if (breath) self.noise('glug', 0.4); }
      for (const b of bubbles) { // de la bouche, sous les yeux ; les plus grosses montent plus vite, toutes s'écartent et ondulent
        const turn = breath - ((((breath - b.breath) % BREATHS) + BREATHS) % BREATHS), age = air - turn * EVERY - b.late;
        if (!dived || turn < 0 || age < 0) { b.s.visible = false; continue; }
        if (b.of !== turn) { b.from.set(me.x + Math.sin(me.turn) * 0.4, eye - 0.3, -(me.z + Math.cos(me.turn) * 0.4)); b.of = turn; }
        const rise = age * (b.pace + b.size * 9) + 0.12 * age * age, wide = b.out * (1 + rise * 1.5), y = b.from.y + rise, sway = 0.022 * Math.sin(age * 7 + b.a) * Math.min(1, rise * 3);
        b.s.position.set(b.from.x + Math.cos(b.a) * wide * 0.8 + sway, y, b.from.z + Math.sin(b.a) * wide * 0.8 + sway * 0.6); b.s.scale.setScalar(b.size * (0.55 + 0.45 * Math.min(1, age * 2.5)));
        b.s.visible = y < self.level - 0.02; b.s.material.opacity = 0.85 * under * Math.min(1, age * 7);
      }
    }
  };
  return self;
};
/** De retour aux toilettes, trempé : une flaque aux pieds, des traces de plus en plus petites, des gouttes de plus en plus rares, et la vue mouillée un instant. */
export const buildSoak = (noise: (what: Noise, much?: number) => void) => {
  const group = new Group(), board = Object.assign(document.createElement('canvas'), { width: 64, height: 64 }), pen = board.getContext('2d')!, image = pen.createImageData(64, 64);
  for (let i = 0; i < 4096; i++) { // une flaque au bord irrégulier ; un liseré clair, d'un côté
    const [x, y] = [(i % 64) / 32 - 1, Math.floor(i / 64) / 32 - 1], a = Math.atan2(y, x), shore = 0.74 + 0.12 * Math.sin(a * 2 + 1) + 0.07 * Math.sin(a * 5 + 2) + 0.04 * Math.sin(a * 11), d = shore - Math.hypot(x, y), rim = d > 0 && d < 0.09 && Math.sin(a + 2.2) > 0.1;
    const shine = Math.exp(-(((x + 0.15) / 0.3) ** 2) - ((y + 0.1) / 0.09) ** 2); image.data.set(rim ? [150, 205, 180, 150] : [14 + shine * 120, 40 + shine * 150, 32 + shine * 130, d > 0 ? 165 : 0], i * 4);
  }
  pen.putImageData(image, 0, 0); const map = Object.assign(new CanvasTexture(board), { magFilter: NearestFilter, colorSpace: SRGBColorSpace });
  const marks = [...Array(13)].map(() => { const m = new Mesh(new PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new MeshBasicMaterial({ map, transparent: true, depthWrite: false })); m.visible = false; m.renderOrder = 1; group.add(m); return m; });
  let since = -1, next = 0, used = 0, last = { x: 0, z: 0 };
  const put = (x: number, z: number, size: number) => { const m = marks[used++]; m.position.set(x, 0.007 + used * 0.0002, -z); m.rotation.y = used * 2.1; m.scale.set(size, 1, size * 0.82); m.visible = true; last = { x, z }; };
  return {
    group,
    /** À quel point la vue est encore mouillée, de 1 à 0. */
    get veil() { return since < 0 ? 0 : Math.max(0, 1 - since / 3.2) ** 1.5; },
    get since() { return since; },
    begin: (me: { x: number; z: number }) => { for (const m of marks) m.visible = false; used = 0; since = 0; next = 0.7; put(me.x, me.z, 0.95); },
    live: (dt: number, me: { x: number; z: number }) => {
      if (since < 0) return; since += dt;
      if (used < marks.length && since < 25 && Math.hypot(me.x - last.x, me.z - last.z) > 0.42) put(me.x + 0.07 * (used % 2 ? 1 : -1), me.z, 0.3 - used * 0.018);
      if (since > next && since < 22) { next = since + 0.3 + since * 0.09 + Math.random() * 0.5; noise('plop', 0.16 * (1 - since / 26)); }
    }
  };
};
export type Flood = ReturnType<typeof buildFlood>;
