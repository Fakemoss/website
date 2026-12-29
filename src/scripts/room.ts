// One Night Only : marcher dans les toilettes. Quatre pistes, une par enceinte, et cinq minutes avant de disparaître.
import { navigate } from 'astro:transitions/client';
import { Color, Mesh, NearestFilter, OrthographicCamera, PerspectiveCamera, PlaneGeometry, Scene, ShaderMaterial, WebGLRenderTarget, WebGLRenderer } from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { ARRIVAL, STEP, buildBeyond, keep } from './room-beyond';
import { buildRoom, type Bowl, type Phone, type Door } from './room-build';
import { BLOCK, CLUB, EYE, NOTE, NOTICE, SECRET, SPEAKERS, START, levels } from './room-map';

interface Config { beyond: { image: string; audio?: string }; tracks: (string | undefined)[]; image: string; back: string; minutes: number; error: string; flush?: string; words: { open: string; close: string; locked: string; flush: string; read: string; note: string; take: string; force: string; again: string; harder: string; almost: string } }

const LINES = 216; // hauteur de l'image en gros pixels (le petit côté, sur téléphone)
const PACE = 1.55; // mètres par seconde
const BODY = 0.24; // rayon du corps
const REACH = 1.35; // à cette distance, on peut toucher une porte
const SWING = 0.9; // secondes pour ouvrir ou fermer
const FADE = 10; // dernières secondes : néons et son baissent

function enter(root: HTMLElement) {
  const config: Config = JSON.parse(root.dataset.room!);
  const $ = <T extends HTMLElement>(name: string) => root.querySelector<T>(`[data-${name}]`)!;
  const stop = new AbortController(), { signal } = stop;
  const [canvas, gate, clock, leave, hint, pad, stick, black] = [root.querySelector('canvas')!, $('gate'), $('clock'), $('leave'), $('hint'), $('pad'), $('stick'), $('black')];
  const [act, reader, sheets] = [$<HTMLButtonElement>('act'), $('reader'), [...root.querySelectorAll<HTMLElement>('[data-sheet]')]];
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let walls: ReturnType<typeof buildRoom>['walls'] = [], doors: Door[] = [], bowls: Bowl[] = [], phone: Phone | undefined, live: ReturnType<typeof buildRoom>['live'] | undefined;
  let playing = false, over = false, reading = false, away = false, passing = false, left = config.minutes * 60;

  document.querySelector<HTMLElement>('[data-player-close]')?.click(); // la musique du site s'arrête

  // --- Partir ---
  const back = () => {
    if (over && signal.aborted) return;
    const known = (history.state as { index?: number } | null)?.index;
    if (known) history.back(); else void navigate(config.back, { history: 'replace' });
  };
  const vanish = (wait: number) => {
    if (over) return;
    over = true; playing = false;
    document.exitPointerLock?.();
    black.classList.add('on'); black.style.transitionDuration = `${wait}ms`;
    master?.gain.setTargetAtTime(0, sound!.currentTime, wait / 5000);
    setTimeout(back, wait);
  };
  root.querySelector('[data-no]')!.addEventListener('click', back, { signal });
  leave.addEventListener('click', () => vanish(500), { signal });

  // --- Son : quatre lecteurs au fil de l'eau, chacun son volume et son côté ---
  let sound: AudioContext | undefined, master: GainNode | undefined;
  const voices: { audio: HTMLAudioElement; gain: GainNode; side: StereoPannerNode }[] = [];
  const listen = () => {
    const session = (navigator as { audioSession?: { type: string } }).audioSession;
    if (session) session.type = 'playback'; // iPhone : le son ne dépend pas du bouton silencieux
    sound = new AudioContext(); master = sound.createGain(); master.gain.value = 0; 
    // quatre pistes fortes au même moment ne doivent pas saturer ; le dernier volume annule celui que le limiteur ajoute
    const limit = new DynamicsCompressorNode(sound, { threshold: -3, knee: 0, ratio: 20, attack: 0.003, release: 0.25 });
    master.connect(limit).connect(new GainNode(sound, { gain: 0.82 })).connect(sound.destination);
    master.gain.setTargetAtTime(1, sound.currentTime, 0.7);
    config.tracks.forEach((src, i) => {
      if (!src) return;
      const audio = Object.assign(new Audio(src), { loop: true, preload: 'auto' }), gain = sound!.createGain(), side = sound!.createStereoPanner();
      gain.gain.value = 0;
      sound!.createMediaElementSource(audio).connect(gain).connect(side).connect(master!);
      voices[i] = { audio, gain, side };
      void audio.play().catch(() => {});
    });
    void sound.resume();
    if (config.flush) void fetch(config.flush).then((r) => r.arrayBuffer()).then((data) => sound!.decodeAudioData(data)).then((b) => { rush = b; }).catch(() => {});
  };
  // --- La chasse, plus faible de loin. L'eau tourne quelques secondes ; le réservoir se remplit jusqu'à la fin du son ---
  let rush: AudioBuffer | undefined, water: { gain: GainNode; side: StereoPannerNode } | undefined;
  const flush = { time: 0, length: 0 }, BRIEF = 4.5;
  let at: Bowl | undefined; // la cuvette, ou l'urinoir, dont on vient de tirer la chasse
  const pull = (which: Bowl) => {
    if (flush.length || !sound) return;
    at = which; flush.time = 0; flush.length = at.brief ? BRIEF : Math.min(7, rush?.duration ?? 7);
    if (!rush) return;
    const source = sound.createBufferSource(), gain = sound.createGain(), side = sound.createStereoPanner();
    water?.gain.gain.cancelScheduledValues(0); water?.gain.gain.setTargetAtTime(0, sound.currentTime, 0.15); // la précédente s'efface
    gain.gain.value = 0;
    source.buffer = rush; source.playbackRate.value = at.brief ? 1.22 : 1; // moins d'eau, plus aigu
    source.connect(gain).connect(side).connect(master!); source.start();
    water = { gain, side }; hear(true);
  };
  /** Trois petits coups, de l'autre côté d'une porte verrouillée. Le son est fabriqué ici : un bois creux, frappé du doigt. */
  const knock = (door: Door) => {
    if (!sound || !master) return;
    const rate = sound.sampleRate, buffer = sound.createBuffer(1, rate * 1.7, rate), data = buffer.getChannelData(0);
    for (const [at, force] of [[0, 0.8], [0.47, 0.68], [0.98, 1]]) for (let i = 0; i < rate * 0.3; i++) {
      const t = i / rate, thud = Math.sin(2 * Math.PI * (128 * t + 1.1 * (1 - Math.exp(-t * 70)))) * Math.exp(-t * 26) + 0.45 * Math.sin(2 * Math.PI * 331 * t) * Math.exp(-t * 48) + 0.3 * (Math.random() * 2 - 1) * Math.exp(-t * 320);
      data[Math.round(at * rate) + i] += thud * force * 0.62;
    }
    const source = sound.createBufferSource(), side = sound.createStereoPanner(), [dx, dz] = [door.x - me.x, door.mid - me.z];
    source.buffer = buffer; side.pan.value = Math.sin(Math.atan2(dx, dz) - me.turn) * 0.6;
    source.connect(side).connect(master); source.start(sound.currentTime + 1.2);
  };
  /** La porte qu'on force : à peine un appui sourd et un frottement de bois, très bas. Fabriqué ici aussi. */
  const nudge = (tight: number) => {
    if (!sound || !master) return;
    const rate = sound.sampleRate, buffer = sound.createBuffer(1, rate * 0.4, rate), data = buffer.getChannelData(0);
    let soft = 0, softer = 0;
    for (let i = 0; i < data.length; i++) {
      const t = i / rate, rise = 1 - Math.exp(-t * 90);
      soft += (Math.random() * 2 - 1 - soft) * 0.05; softer += (soft - softer) * 0.05;
      data[i] = rise * (0.5 * Math.sin(2 * Math.PI * (82 + 14 * tight) * t) * Math.exp(-t * 20) + softer * 2.2 * Math.exp(-t * 11));
    }
    const source = sound.createBufferSource(), gain = sound.createGain();
    gain.gain.value = 0.2; source.buffer = buffer; source.connect(gain).connect(master); source.start();
  };
  const tries = new Map<Door, number>();
  const hear = (now = false) => {
    if (!sound) return;
    if (water && at) {
      const [dx, dz] = [at.x - me.x, at.z - me.z], far = Math.hypot(dx, dz), force = at.brief ? 0.7 * Math.min(1, Math.max(0, (BRIEF - flush.time) / 1.3)) : 1;
      water.gain.gain.setTargetAtTime(away ? 0 : force / (1 + far * far * 0.4), sound.currentTime, now ? 0.01 : 0.12); water.side.pan.setTargetAtTime(Math.sin(Math.atan2(dx, dz) - me.turn) * Math.min(1, far / 1.2) * 0.75, sound.currentTime, 0.1);
    }
    levels(me.x, me.z).forEach((near, i) => {
      const level = away ? 0 : near * SPEAKERS[i].loud; // de l'autre côté, on n'entend plus l'installation
      const voice = voices[i];
      if (!voice) return;
      const [dx, dz] = [SPEAKERS[i].x - me.x, SPEAKERS[i].z - me.z], far = Math.hypot(dx, dz);
      const side = Math.sin(Math.atan2(dx, dz) - me.turn) * Math.min(1, far / 1.2) * 0.75;
      voice.gain.gain.setTargetAtTime(level, sound!.currentTime, now ? 0.01 : 0.12); voice.side.pan.setTargetAtTime(side, sound!.currentTime, 0.1);
    });
  };

  // --- Image : dessinée en tout petit, peu de couleurs, puis agrandie ---
  const me = { x: START.x, z: START.z, turn: START.turn, tilt: 0, step: 0 };
  let renderer: WebGLRenderer;
  try { renderer = new WebGLRenderer({ canvas, antialias: false, powerPreference: 'low-power' }); }
  catch { gate.querySelector('[data-text]')!.textContent = config.error; gate.querySelector<HTMLElement>('[data-yes]')!.hidden = true; return stop; }
  const scene = new Scene(), eye = new PerspectiveCamera(68, 1, 0.05, 30), small = new WebGLRenderTarget(2, 2, { minFilter: NearestFilter, magFilter: NearestFilter });
  scene.background = new Color('#0b1f15');
  eye.rotation.order = 'YXZ';
  const mirror = new Reflector(new PlaneGeometry(BLOCK.right - BLOCK.left - 0.12, 1.85), { textureWidth: 200, textureHeight: 220, color: 0xb4c4b6, clipBias: 0.003, multisample: 0 });
  mirror.position.set((BLOCK.left + BLOCK.right) / 2, 1.22, -(BLOCK.from - 0.012)); // regarde vers le lavabo
  scene.add(mirror);
  const flat = new OrthographicCamera(-1, 1, 1, -1, 0, 1), screen = new Scene();
  const print = new ShaderMaterial({
    uniforms: { map: { value: small.texture }, light: { value: 1 }, steps: { value: 22 } },
    vertexShader: 'varying vec2 at; void main() { at = uv; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: `varying vec2 at; uniform sampler2D map; uniform float light, steps;
      float bayer(vec2 p) { vec2 a = mod(p, 2.), b = mod(floor(p / 2.), 2.); return (4. * (a.x + a.y * 2. - a.x * a.y * 3. + a.y * a.x * 0.) + (b.x + b.y * 2. - b.x * b.y * 3.)) / 16.; }
      void main() {
        vec3 c = texture2D(map, at).rgb * light;
        c = pow(clamp(c, 0., 1.), vec3(1. / 2.2));
        gl_FragColor = vec4(floor(c * steps + bayer(gl_FragCoord.xy) * .9 + .1) / steps, 1.);
      }`
  });
  screen.add(new Mesh(new PlaneGeometry(2, 2), print));
  const fit = () => {
    const [w, h] = [innerWidth, innerHeight], k = (away ? LINES * 1.7 : LINES) / Math.min(w, h) /* plus fin dans l'autre salle : la sculpture le mérite */, [a, b] = [Math.round(w * k), Math.round(h * k)];
    renderer.setSize(a, b, false); small.setSize(a, b);
    eye.aspect = w / h; eye.fov = w > h ? 68 : 84; eye.updateProjectionMatrix();
  };
  addEventListener('resize', fit, { signal }); fit();
  const picture = Object.assign(new Image(), { src: config.image });
  const ready = picture.decode().then(() => { const room = buildRoom(picture); ({ walls, doors, bowls, phone, secret, live } = room); scene.add(room.group); });

  // --- Marcher : clavier, souris, pad ---
  const keys = new Set<string>(), KEYS = { ahead: ['KeyW', 'ArrowUp'], behind: ['KeyS', 'ArrowDown'], west: ['KeyA'], east: ['KeyD'], turnWest: ['ArrowLeft'], turnEast: ['ArrowRight'] };
  const held = (names: string[]) => (names.some((n) => keys.has(n)) ? 1 : 0);
  addEventListener('keydown', (e) => {
    if (reading) {
      // les flèches font défiler l'affiche
      if (e.key === 'Escape' || (!e.repeat && ['KeyE', 'Enter'].includes(e.code))) { e.preventDefault(); shut(); }
      return;
    }
    if (e.key === 'Escape') { if (playing) vanish(500); else if (!over) back(); return; }
    if (!playing || e.ctrlKey || e.metaKey || e.altKey) return;
    if (['KeyE', 'Space', 'Enter'].includes(e.code)) { e.preventDefault(); if (!e.repeat) touch(); return; }
    if (Object.values(KEYS).flat().includes(e.code)) { keys.add(e.code); e.preventDefault(); }
  }, { signal });
  addEventListener('keyup', (e) => keys.delete(e.code), { signal });
  addEventListener('blur', () => keys.clear(), { signal });
  const look = (dx: number, dy: number, k: number) => { me.turn += dx * k; me.tilt = Math.max(-1.1, Math.min(1.1, me.tilt - dy * k)); };
  const push = { id: -1, x: 0, y: 0, a: 0, b: 0 }, gaze = { id: -1, x: 0, y: 0 };
  const lock = () => { try { void (canvas.requestPointerLock() as unknown as Promise<void> | undefined)?.catch?.(() => {}); } catch { /* on regarde en glissant */ } };
  addEventListener('mousemove', (e) => { if (playing && !reading && document.pointerLockElement === canvas) look(Math.max(-150, Math.min(150, e.movementX)), Math.max(-150, Math.min(150, e.movementY)), 0.0024); }, { signal });
  const place = () => { stick.style.transform = `translate(${Math.round((push.a * 34) / 4) * 4}px, ${Math.round((push.b * 34) / 4) * 4}px)`; };
  canvas.addEventListener('pointerdown', (e) => {
    if (!playing) return;
    if (e.pointerType === 'mouse') { if (document.pointerLockElement === canvas) touch(); else lock(); }
    if (e.pointerType !== 'mouse' && e.clientX < innerWidth * 0.45 && push.id < 0) {
      const r = pad.getBoundingClientRect(), [cx, cy] = [r.left + r.width / 2, r.top + r.height / 2], close = Math.hypot(e.clientX - cx, e.clientY - cy) < r.width * 0.75;
      Object.assign(push, { id: e.pointerId, x: close ? cx : e.clientX, y: close ? cy : e.clientY });
      steer(e);
    } else if (gaze.id < 0) Object.assign(gaze, { id: e.pointerId, x: e.clientX, y: e.clientY });
    try { canvas.setPointerCapture(e.pointerId); } catch { /* doigt déjà parti */ }
  }, { signal });
  const steer = (e: PointerEvent) => {
    const [a, b] = [(e.clientX - push.x) / 44, (e.clientY - push.y) / 44], far = Math.max(1, Math.hypot(a, b));
    push.a = a / far; push.b = b / far; place();
  };
  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerId === push.id) steer(e);
    else if (e.pointerId === gaze.id && document.pointerLockElement !== canvas) { look(e.clientX - gaze.x, e.clientY - gaze.y, e.pointerType === 'mouse' ? 0.004 : 0.0062); gaze.x = e.clientX; gaze.y = e.clientY; }
  }, { signal });
  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) canvas.addEventListener(name, (e) => {
    if (e.pointerId === push.id) { push.id = -1; push.a = push.b = 0; place(); }
    if (e.pointerId === gaze.id) gaze.id = -1;
  }, { signal });

  /** Repousse le corps hors des murs, et le laisse glisser le long. */
  const collide = () => {
    if (away) { keep(me); if (me.z < 0.45 && !passing) pass(); return; } // on repasse entre les rideaux : retour aux toilettes
    for (let pass = 0; pass < 3; pass++) for (const w of walls) {
      const [cx, cz] = [Math.max(w.x0, Math.min(me.x, w.x1)), Math.max(w.z0, Math.min(me.z, w.z1))], [dx, dz] = [me.x - cx, me.z - cz], far = Math.hypot(dx, dz);
      if (far >= BODY) continue;
      if (far > 1e-6) { me.x = cx + (dx / far) * BODY; me.z = cz + (dz / far) * BODY; continue; }
      const out = [me.x - w.x0, w.x1 - me.x, me.z - w.z0, w.z1 - me.z], k = out.indexOf(Math.min(...out));
      if (k === 0) me.x = w.x0 - BODY; else if (k === 1) me.x = w.x1 + BODY; else if (k === 2) me.z = w.z0 - BODY; else me.z = w.z1 + BODY;
    }
  };
  /** Le bout de porte le plus proche du corps. */
  const edge = (d: Door) => {
    const a = (d.open * Math.PI) / 2, [ux, uz] = [d.out * Math.sin(a), d.along * Math.cos(a)], k = Math.max(0, Math.min(d.width, (me.x - d.x) * ux + (me.z - d.z) * uz));
    const [x, z] = [me.x - d.x - ux * k, me.z - d.z - uz * k];
    return { x, z, far: Math.hypot(x, z) };
  };
  const bump = () => { if (away) return; for (const d of doors) if (d.turn) { const e = edge(d); if (e.far < BODY && e.far > 1e-6) { me.x += (e.x / e.far) * (BODY - e.far); me.z += (e.z / e.far) * (BODY - e.far); } } };
  /** Les portes tournent et poussent doucement le corps. S'il est coincé, elles attendent. */
  const swing = (dt: number) => {
    for (const d of doors) {
      if (!d.turn || d.open === d.goal) continue;
      const [was, x, z] = [d.open, me.x, me.z], step = (dt / SWING) * (0.35 + 1.3 * Math.sin(Math.PI * Math.min(0.97, Math.max(0.03, d.open))));
      d.open = d.goal > was ? Math.min(d.goal, was + step) : Math.max(d.goal, was - step);
      for (let i = 0; i < 4; i++) { bump(); collide(); }
      if (edge(d).far < BODY - 0.03) { d.open = was; me.x = x; me.z = z; } else d.turn(d.open);
    }
  };

  // --- Ce qu'on a devant soi : une porte, la chasse ou l'affiche ---
  /** L'affiche, ou le papier de la chaîne, s'ouvre en grand. On ne marche plus, mais le son et le temps continuent. */
  const read = (which: string) => {
    reading = true; reader.hidden = false; root.classList.add('reading');
    keys.clear(); push.id = gaze.id = -1; push.a = push.b = 0; place();
    document.exitPointerLock?.();
    for (const s of sheets) { s.hidden = s.dataset.sheet !== which; if (!s.hidden) { s.scrollTop = 0; s.focus({ preventScroll: true }); } }
  };
  const shut = () => { reading = false; reader.hidden = true; root.classList.remove('reading'); };
  reader.addEventListener('click', (e) => {
    if (sheets.some((s) => s.contains(e.target as Node))) return;
    shut();
    if (matchMedia('(pointer: fine)').matches) lock();
  }, { signal });
  /** On est dans la même cabine (ou devant le même urinoir), et pas derrière le mur du fond. */
  const within = (t: Bowl | Phone) => (me.x - t.front) * t.out < 0 && (me.x - t.x) * t.out > 0 && me.z > t.z0 && me.z < t.z1;
  type Thing = { word: keyof Config['words']; door?: Door; bowl?: Bowl };
  let facing: Thing | undefined;
  const search = () => {
    let best = 0.72;
    facing = undefined;
    const aim = (x: number, z: number, found: Thing) => {
      const [dx, dz] = [x - me.x, z - me.z], far = Math.hypot(dx, dz), ahead = far < 0.05 ? 1 : (dx * Math.sin(me.turn) + dz * Math.cos(me.turn)) / far;
      if (far < REACH && ahead - far * 0.06 > best) { best = ahead - far * 0.06; facing = found; }
    };
    if (!away && me.x > SECRET.x && me.z > SECRET.z - 0.8 && !passing) aim(SECRET.x, SECRET.z, { word: strain < 0.08 ? 'force' : strain < 0.42 ? 'again' : strain < 0.72 ? 'harder' : 'almost' });
    if (!away) for (const d of doors) {
      if ((me.x - d.x) * d.out < 0 && (!d.turn || me.z < d.z0 || me.z > d.z1)) continue; // pas à travers les cloisons
      const found = { word: !d.turn ? 'locked' : d.goal ? 'close' : 'open', door: d } as const, a = (d.open * Math.PI) / 2;
      aim(d.x, d.mid, found);
      if (d.turn) aim(d.x + (d.out * Math.sin(a) * d.width) / 2, d.z + (d.along * Math.cos(a) * d.width) / 2, found);
    }
    if (!away && !flush.length) for (const bowl of bowls) if (within(bowl)) aim(bowl.x - bowl.out * 0.3, bowl.z, { word: 'flush', bowl });
    if (!away && phone && !phone.gone && within(phone)) aim(phone.x, phone.z, { word: 'take' });
    if (!away && me.z < NOTICE.z) aim(NOTICE.x, NOTICE.z, { word: 'read' });
    if (!away && me.x < BLOCK.left && me.z < NOTE.z) aim(NOTE.x, NOTE.z, { word: 'note' });
    const now = facing as Thing | undefined, word = now ? config.words[now.word] : '';
    act.classList.toggle('on', !!word);
    if (word && act.textContent !== word) { act.textContent = word; act.classList.toggle('dim', now!.word === 'locked'); }
  };
  const touch = () => {
    if (!playing || reading || passing || !facing) return;
    if (['force', 'again', 'harder', 'almost'].includes(facing.word)) return force();
    if (facing.word === 'flush') pull(facing.bowl!);
    else if (facing.word === 'take') phone!.gone = true;
    else if (facing.word === 'read' || facing.word === 'note') read(facing.word);
    else if (facing.door?.turn) facing.door.goal = facing.door.goal ? 0 : 1;
    else { act.classList.remove('no'); void act.offsetWidth; act.classList.add('no');
      const n = (tries.get(facing.door!) ?? 0) + 1;
      tries.set(facing.door!, n);
      if (n === 3) knock(facing.door!); // on n'a de réponse qu'une fois par porte
    }
  };
  act.addEventListener('click', () => { act.blur(); touch(); }, { signal });
  const speed = { ahead: 0, east: 0 };
  // --- La porte secrète. Chaque coup la fait céder un peu ; dès qu'on s'arrête, elle se referme. Là-bas, le temps de la pièce s'arrête. ---
  let secret = { give: 0, jolt: 0 }, strain = 0, since = 9;
  // L'autre pièce n'est chargée qu'au premier coup. On y reste le temps de son extrait sonore.
  let beyond: ReturnType<typeof buildBeyond> | undefined, matter: HTMLImageElement | undefined, trailer: { audio: HTMLAudioElement; gain: GainNode } | undefined, stay = 0, coming: Promise<void> | undefined;
  const summon = () => coming ??= (async () => {
    const view = Object.assign(new Image(), { src: config.beyond.image });
    if (config.beyond.audio && sound) {
      const audio = Object.assign(new Audio(config.beyond.audio), { preload: 'auto' }), gain = sound.createGain();
      gain.gain.value = 0; sound.createMediaElementSource(audio).connect(gain).connect(master!); trailer = { audio, gain };
    }
    await view.decode(); matter = view;
  })().catch(() => { coming = undefined; });
  /** Fait jouer ce qui s'entend ici, et met le reste en pause. */
  const sing = () => {
    const play = (audio: HTMLAudioElement) => void audio.play().catch(() => addEventListener('pointerup', sing, { once: true, signal }));
    for (const { audio } of voices.filter(Boolean)) if (document.hidden || away || over) audio.pause(); else play(audio);
    if (trailer && away) { if (document.hidden || over) trailer.audio.pause(); else play(trailer.audio); }
  };
  const pass = () => {
    passing = true; black.style.transitionDuration = '450ms'; black.classList.add('on');
    if (away) trailer?.gain.gain.setTargetAtTime(0, sound!.currentTime, 0.15);
    else if (trailer) { trailer.gain.gain.cancelScheduledValues(0); trailer.gain.gain.value = 0; void trailer.audio.play().catch(() => {}); } // lancé dans le geste, sinon l'iPhone refuse
    setTimeout(async () => {
      if (!away) { await summon(); if (matter && !beyond) beyond = buildBeyond(matter); } // construite dans le noir : rien ne saccade
      if (over || signal.aborted) return;
      away = !away && !!beyond; strain = secret.give = secret.jolt = 0;
      Object.assign(me, away ? ARRIVAL : { x: SECRET.x + 0.45, z: SECRET.z, turn: Math.PI / 2 }, { tilt: 0 });
      speed.ahead = speed.east = 0; keys.clear(); push.id = gaze.id = -1; push.a = push.b = 0; place();
      hear(true); hint.classList.add('off'); root.classList.toggle('beyond', away);
      eye.near = away ? 0.12 : 0.05; fit();
      if (away) {
        master?.gain.setTargetAtTime(1, sound!.currentTime, 0.1); // même si l'on part dans les dernières secondes
        stay = trailer?.audio.duration || 60;
        if (trailer) { trailer.audio.currentTime = 0; trailer.gain.gain.setTargetAtTime(1, sound!.currentTime, 0.05); }
      } else trailer?.audio.pause();
      sing(); // la musique des toilettes s'arrête, et reprend là où elle en était
      setTimeout(() => { if (over) return; passing = false; black.style.transitionDuration = '900ms'; black.classList.remove('on'); }, 250);
    }, 620);
  };
  const force = () => {
    void summon();
    strain = Math.min(1, strain + 0.17); since = 0; secret.jolt = 1;
    act.classList.remove('no'); void act.offsetWidth; act.classList.add('no');
    nudge(strain);
    if (strain >= 1) pass();
  };
  /** La porte suit l'effort, puis revient d'elle-même. */
  const yieldTo = (dt: number) => {
    since += dt;
    if (!passing && since > 0.7) strain = Math.max(0, strain - dt * 0.22);
    secret.give += ((passing ? 2.6 : strain) - secret.give) * (1 - Math.exp(-dt * (passing ? 5 : 14)));
    secret.jolt *= Math.exp(-dt * 7);
    if (passing && !away && strain) { const k = 1 - Math.exp(-dt * 4); me.x += (SECRET.x + 0.05 - me.x) * k; me.z += (SECRET.z + 0.1 - me.z) * k; } // elle cède : on est emporté dedans
  };
  const walk = (dt: number) => {
    me.turn += (held(KEYS.turnEast) - held(KEYS.turnWest)) * 1.7 * dt;
    let ahead = held(KEYS.ahead) - held(KEYS.behind) - push.b, east = held(KEYS.east) - held(KEYS.west) + push.a;
    const full = Math.max(1, Math.hypot(ahead, east)), ease = 1 - Math.exp(-dt * 9);
    ahead /= full; east /= full;
    speed.ahead += (ahead * PACE - speed.ahead) * ease; speed.east += (east * PACE - speed.east) * ease;
    const [s, c] = [Math.sin(me.turn), Math.cos(me.turn)], [x, z] = [me.x, me.z];
    for (let i = 0; i < 2; i++) { me.x += ((s * speed.ahead + c * speed.east) * dt) / 2; me.z += ((c * speed.ahead - s * speed.east) * dt) / 2; collide(); bump(); collide(); }
    const gone = Math.hypot(me.x - x, me.z - z);
    me.step += gone;
    // passer une porte vers l'extérieur, c'est partir
    const outward = c * speed.ahead - s * speed.east;
    if (!away && Math.abs(me.x - CLUB.x) < CLUB.width / 2 && outward < -0.3 && me.z < BODY + 0.05) vanish(700);
    if (gone > 0.004) hint.classList.add('off');
  };

  // --- Le temps ---
  let last = 0;
  /** Où l'on en est de la visite, ramené aux 59 secondes de l'extrait. */
  const age = () => 59 * (1 - Math.max(0, stay) / (trailer?.audio.duration || 60));
  const count = () => {
    const now = performance.now(), dt = (now - last) / 1000;
    last = now;
    if (!playing || document.hidden) return 0;
    if (!away && !passing) left -= dt; // les cinq minutes attendent pendant la visite
    if (away && !passing) { stay -= dt; if (stay <= 0) pass(); }
    const s = Math.max(0, Math.ceil(away ? stay : left)), text = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
    if (clock.textContent !== text) clock.textContent = text;
    const rest = away ? beyond!.dusk(age()) : Math.max(0, Math.min(1, left / FADE));
    print.uniforms.light.value = (rest * glow) ** 1.6;
    if (!away && !passing && left < FADE && master) master.gain.setTargetAtTime(rest, sound!.currentTime, 0.1);
    if (left <= 0 && !away && !passing) vanish(700);
    return dt;
  };
  document.addEventListener('visibilitychange', () => {
    last = performance.now(); keys.clear();
    if (!playing) return;
    sing();
    if (document.hidden) void sound?.suspend(); else void sound?.resume();
  }, { signal });
  const guard = setInterval(count, 500); // même si l'image est arrêtée, on sort à l'heure
  let frame = 0;
  let glow = 0.4; // la pénombre de l'écran titre, puis la lumière monte
  const opened = performance.now();
  const draw = () => {
    frame = requestAnimationFrame(draw);
    const dt = count();
    if (!playing && !over) { // écran titre : on regarde la salle, à peine en mouvement
      const t = calm ? 0 : (performance.now() - opened) / 1000;
      Object.assign(me, { x: START.x + Math.sin(t * 0.21) * 0.12, z: START.z + 0.4 * (1 - Math.cos(t * 0.16)), turn: Math.sin(t * 0.13) * 0.2, tilt: 0 });
      print.uniforms.light.value = glow ** 1.6;
    }
    if (playing) {
      glow = Math.min(1, glow + dt * 0.6);
      if (!passing) walk(Math.min(dt, 0.1));
      yieldTo(Math.min(dt, 0.1));
      swing(Math.min(dt, 0.1)); hear(); search();
      if (flush.length) { flush.time += dt; if (flush.time >= flush.length) flush.length = 0; at?.swirl(flush.length ? flush.time / flush.length : 1, flush.time); }
    }
    eye.position.set(me.x, EYE + (away ? STEP : 0) + (calm ? 0 : Math.sin(me.step * 4.4) * 0.022), -me.z);
    eye.rotation.set(me.tilt, -me.turn, 0);
    if (away) beyond!.live(performance.now() / 1000, calm, me, age()); else live?.(performance.now() / 1000, dt, me, calm);
    mirror.visible = me.z < BLOCK.from;
    print.uniforms.steps.value = away ? 46 : 22; // plus de nuances dans le noir
    renderer.setRenderTarget(small); renderer.render(away ? beyond!.scene : scene, eye);
    renderer.setRenderTarget(null); renderer.render(screen, flat);
  };

  const yes = root.querySelector<HTMLButtonElement>('[data-yes]')!;
  yes.addEventListener('click', () => {
    if (playing || over) return;
    listen(); hear(true);
    gate.inert = true; gate.classList.add('gone'); setTimeout(() => { gate.hidden = true; }, 650);
    for (const el of [clock, leave, hint, act]) el.hidden = false;
    pad.hidden = !matchMedia('(any-pointer: coarse)').matches;
    if (matchMedia('(pointer: fine)').matches) lock();
    last = performance.now(); playing = true;
  }, { signal });
  // le curseur suit la souris, le doigt et les flèches
  const choices = [yes, root.querySelector<HTMLButtonElement>('[data-no]')!];
  const pick = (which: HTMLButtonElement) => { for (const b of choices) b.classList.toggle('on', b === which); };
  for (const b of choices) { b.addEventListener('focus', () => pick(b), { signal }); b.addEventListener('pointerenter', () => { if (!b.disabled) b.focus({ preventScroll: true }); }, { signal }); }
  gate.addEventListener('keydown', (e) => {
    if (!['ArrowUp', 'ArrowDown', 'KeyW', 'KeyS'].includes(e.code)) return;
    e.preventDefault(); choices.find((b) => b !== document.activeElement && !b.disabled && !b.hidden)?.focus({ preventScroll: true });
  }, { signal });
  void ready.then(() => { if (signal.aborted) return; yes.disabled = false; yes.focus({ preventScroll: true }); pick(yes); draw(); });

  signal.addEventListener('abort', () => {
    cancelAnimationFrame(frame); clearInterval(guard);
    document.exitPointerLock?.();
    for (const { audio } of [...voices.filter(Boolean), ...(trailer ? [trailer] : [])]) { audio.pause(); audio.removeAttribute('src'); audio.load(); }
    void sound?.close();
    renderer.dispose(); renderer.forceContextLoss();
  });
  (window as { __room?: unknown }).__room = import.meta.env.PUBLIC_ROOM_TEST ? { me, voices, flush, tries, facing: () => facing?.word, away: () => away, strain: () => strain, get stay() { return stay; }, set stay(v: number) { stay = v; }, trailer: () => trailer, doors: () => doors, get left() { return left; }, set left(v: number) { left = v; }, walls: () => walls } : undefined;
  return stop;
}

let current: AbortController | undefined;
const start = () => { current?.abort(); const root = document.querySelector<HTMLElement>('[data-room]'); current = root ? enter(root) : undefined; };
document.addEventListener('astro:page-load', start);
document.addEventListener('astro:before-swap', () => { current?.abort(); current = undefined; });
