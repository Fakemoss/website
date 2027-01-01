// One Night Only : marcher dans les toilettes. Quatre pistes, une par enceinte, et cinq minutes avant de disparaître.
import type { Arcade, ConsoleWords } from './arcade';
import type { Found } from './room-console';
import { navigate } from 'astro:transitions/client';
import { Color, Fog, Mesh, MeshBasicMaterial, NearestFilter, OrthographicCamera, PerspectiveCamera, PlaneGeometry, Scene, ShaderMaterial, WebGLRenderTarget, WebGLRenderer, Vector2 } from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { ARRIVAL, STEP, buildBeyond, keep } from './room-beyond';
import { buildSoak } from './room-flood';
import { buildRoom, type Bowl, type Phone, type Door } from './room-build';
import { deal, type Luck } from './room-luck';
import type { Altar } from './room-altar';
import type { Ash, Favour } from './room-favour';
import type { Puddle } from './room-sick';
import type { Scrap } from './room-balloon';
import type { Dropped } from './room-dispenser';
import type { Butler } from './room-butler';
import { type Look, type Papers, family } from './room-papers';
import type { Drive } from './room-drive';
import type { Key } from './room-key';
import { type Club, DRYER } from './room-club';
import type { Sick } from './room-sick';
import type { Balloon } from './room-balloon';
import { buildBench } from './room-bench';
import { buildSmoke } from './room-smoke';
import letter from '../assets/room/letter.png?url';
import type { Finale } from './room-finale';
import type { Maxhete } from './room-maxhete';
import type { Hell } from './room-hell';
import type { Drink } from './room-traces';
import { type LessonWords, buildLesson } from './room-lesson';
import { type HeldPhone, type PhoneWords, buildPhone } from './room-phone';
import type { Noise, Spot, TaskWord, Tasks } from './room-tasks';
import { FLICKS, scrubs } from './room-tasks';
import { AISLE, BLOCK, CLUB, EYE, FLYER, NOTE, NOTICE, ROW, SECRET, SPEAKERS, START, levels } from './room-map';

interface Config { /** Les mots de la console, et ceux du jeu. */ console: ConsoleWords; flyer?: boolean; lesson: LessonWords; phone?: { video: string; next?: string; last?: string; words: PhoneWords }; beyond: { image: string; audio?: string }; drive?: string; tracks: (string | undefined)[]; image: string; back: string; minutes: number; error: string; flush?: string; hints: { key: string; water: string; taste: string; plug: string; sick: string; tampon: string }; peels: { kiosk: string; suso: string; star: string }; words: { open: string; close: string; locked: string; later: string; flush: string; read: string; note: string; take: string; force: string; again: string; harder: string; almost: string } & Record<TaskWord, string> }

/** Entre les enceintes 2, 3 et 4 : elles y sont presque à égalité. */
const MIDDLE = { x: 4.95, z: 6.4 };
const LINES = 216; // hauteur de l'image en gros pixels (le petit côté, sur téléphone)
const PACE = 1.55; // mètres par seconde
const BODY = 0.24; // rayon du corps
const REACH = 1.35; // à cette distance, on peut toucher une porte
const SWING = 0.9; // secondes pour ouvrir ou fermer
/** Tout ce qui n'est pas l'œuvre (pistes 1 à 4, TMWYW) passe dessous : un seul réglage pour tous les bruits. */
const REST = 0.48;
const LOUD = 0.15; /* la musique à partir de laquelle le vomi garde toute sa force */
const MEMORY = 0.13, FLOOR = 0.5; // le morceau de la clé USB : sa force contre l'enceinte 1, et la part qui reste partout dans la salle
const THIRST = 10; // secondes de vue trouble avant de penser à boire
const DAZE = 30; // secondes de vue trouble, une fois le téléphone reposé
const FADE = 10; // dernières secondes : néons et son baissent
const LINE = 10; // secondes qu'une ligne prend sur la visite ; un verre d'eau les rend
const HAZE = [0, 0.8, 1.05, 1.3]; // une, deux, trois lignes : la vue se trouble un peu plus, jamais au-delà
/** Ce qui passe d'une visite à la suivante quand on recommence : le son déjà autorisé par le visiteur, pour l'iPhone. */
interface Kept { sound: AudioContext; mix: { fade: GainNode; music: AudioNode; rest: AudioNode }; voices: { audio: HTMLAudioElement; own: GainNode; gain: GainNode; side: StereoPannerNode }[]; rush?: AudioBuffer; chant?: AudioBuffer }
/** Ce qui traîne par terre, d'une visite à l'autre : mégots, vomi, ce qui est tombé des distributeurs, étuis déchirés. Partir pour de bon efface tout. */
const CLEAN: { ash: Ash[]; puddles: Puddle[]; dropped: Dropped[][]; scraps: Scrap[] } = { ash: [], puddles: [], dropped: [], scraps: [] };
let mess = CLEAN;

function enter(root: HTMLElement, kept?: Kept) {
  const fresh = root.cloneNode(true) as HTMLElement; // la page d'avant, pour pouvoir recommencer
  const config: Config = JSON.parse(root.dataset.room!);
  const $ = <T extends HTMLElement>(name: string) => root.querySelector<T>(`[data-${name}]`)!;
  const stop = new AbortController(), { signal } = stop;
  const [canvas, gate, clock, leave, hint, pad, stick, black] = [root.querySelector('canvas')!, $('gate'), $('clock'), $('leave'), $('hint'), $('pad'), $('stick'), $('black')];
  const [act, reader, sheets] = [$<HTMLButtonElement>('act'), $('reader'), [...root.querySelectorAll<HTMLElement>('[data-sheet]')]];
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let hell: Hell | undefined, maxhete: Maxhete | undefined, sick: Sick | undefined, stock: ReturnType<typeof buildRoom>['stock'] | undefined, walls: ReturnType<typeof buildRoom>['walls'] = [], doors: Door[] = [], bowls: Bowl[] = [], phone: Phone | undefined, live: ReturnType<typeof buildRoom>['live'] | undefined, tasks: Tasks | undefined, altar: Altar | undefined, drink: Drink | undefined, finale: Finale | undefined, favour: Favour | undefined, keyring: Key | undefined, club: Club | undefined, balloon: Balloon | undefined, drive: Drive | undefined, butler: Butler | undefined, papers: Papers | undefined;
  /** La console trouvée dans la poubelle, et le jeu qui tourne dessus : tant qu'il est là, toute la salle est arrêtée. */
  let found: Found | undefined, arcade: Arcade | undefined, gaming = false;
  let dry: Bowl[] = [], luck: Luck | undefined, tired = { glow: 1 }, played = 0;
  let playing = false, over = false, reading = false, asking = false, away = false, passing = false, left = config.minutes * 60;

  document.querySelector<HTMLElement>('[data-player-close]')?.click(); // la musique du site s'arrête

  // --- Les menus : le curseur suit la souris, le doigt et les flèches ---
  const pick = (all: HTMLButtonElement[], which: HTMLButtonElement) => { for (const b of all) b.classList.toggle('on', b === which); };
  const other = (all: HTMLButtonElement[], e: KeyboardEvent) => {
    const free = all.filter((b) => !b.disabled && !b.hidden), at = free.indexOf(document.activeElement as HTMLButtonElement), by = ['ArrowUp', 'KeyW'].includes(e.code) ? -1 : 1;
    free[at < 0 ? 0 : (at + by + free.length) % free.length]?.focus({ preventScroll: true });
  };

  // --- Partir ---
  const back = () => {
    if (over && signal.aborted) return;
    const known = (history.state as { index?: number } | null)?.index;
    if (known) history.back(); else void navigate(config.back, { history: 'replace' });
  };
  const vanish = (wait: number, then = back) => {
    if (over) return;
    over = true; playing = false;
    document.exitPointerLock?.();
    black.classList.add('on'); black.style.transitionDuration = `${wait}ms`;
    mix?.fade.gain.setTargetAtTime(0, sound!.currentTime, wait / 5000);
    setTimeout(then, wait);
  };
  root.querySelector('[data-no]')!.addEventListener('click', back, { signal });
  leave.addEventListener('click', () => { leave.blur(); if (playing && !reading && !passing) wonder(); }, { signal });

  // --- Son : quatre lecteurs au fil de l'eau, chacun son volume et son côté ---
  let sound: AudioContext | undefined, handed = false;
  /** Les quatre pistes ont leur propre chemin (`music`) : aucun autre bruit (`master`) ne peut les faire baisser. `mix.fade` : tout ensemble, pour entrer et partir. */
  let master: GainNode | undefined, music: GainNode | undefined, mix: Kept['mix'] | undefined;
  const voices: Kept['voices'] = [];
  const listen = () => {
    const session = (navigator as { audioSession?: { type: string } }).audioSession;
    if (session) session.type = 'playback'; // iPhone : le son ne dépend pas du bouton silencieux
    sound = kept?.sound ?? new AudioContext(); master = sound.createGain(); music = sound.createGain();
    if (kept) { // on recommence : les mêmes pistes, depuis le début
      ({ mix, rush, chant } = kept); master.connect(mix.rest); music.connect(mix.music); mix.fade.gain.cancelScheduledValues(0); mix.fade.gain.setTargetAtTime(1, sound.currentTime, 0.7);
      kept.voices.forEach((v, i) => { v.own.gain.cancelScheduledValues(0); v.own.gain.value = 1; v.side.connect(music!); v.gain.gain.cancelScheduledValues(0); v.gain.gain.value = 0; v.audio.currentTime = 0; voices[i] = v; });
      void sound.resume(); return sing();
    }
    // quatre pistes fortes au même moment ne doivent pas saturer ; le dernier volume annule celui que le limiteur ajoute
    const fade = new GainNode(sound, { gain: 0 }), hold = (level = 1) => { const limit = new DynamicsCompressorNode(sound!, { threshold: -3, knee: 0, ratio: 20, attack: 0.003, release: 0.25 }); limit.connect(new GainNode(sound!, { gain: 0.82 * level })).connect(fade); return limit; };
    // les deux chemins ensemble : intacts jusqu'à 0,8, puis arrondis, jamais au-delà de 1
    const curve = Float32Array.from({ length: 4097 }, (_, i) => { const x = (i / 2048 - 1) * 2, a = Math.abs(x); return a < 0.8 ? x : Math.sign(x) * (0.8 + 0.18 * Math.tanh((a - 0.8) / 0.18)); });
    fade.connect(new GainNode(sound, { gain: 0.5 })).connect(new WaveShaperNode(sound, { curve })).connect(sound.destination);
    mix = { fade, music: hold(), rest: hold(REST) }; music.connect(mix.music); master.connect(mix.rest);
    fade.gain.setTargetAtTime(1, sound.currentTime, 0.7);
    config.tracks.forEach((src, i) => {
      if (!src) return;
      const audio = Object.assign(new Audio(src), { loop: true, preload: 'auto' }), own = sound!.createGain(), gain = sound!.createGain(), side = sound!.createStereoPanner();
      gain.gain.value = 0;
      sound!.createMediaElementSource(audio).connect(own).connect(gain).connect(side).connect(music!);
      voices[i] = { audio, own, gain, side };
      void audio.play().catch(() => {});
    });
    void sound.resume();
    const [voice] = Object.values(import.meta.glob<string>('../assets/room/suso.m4a', { query: '?url', import: 'default', eager: true })); // sans le fichier, la petite note habituelle
    if (voice) void fetch(voice).then((r) => r.arrayBuffer()).then((data) => sound!.decodeAudioData(data)).then((b) => { chant = b; }).catch(() => {});
    if (config.flush) void fetch(config.flush).then((r) => r.arrayBuffer()).then((data) => sound!.decodeAudioData(data)).then((b) => { rush = b; }).catch(() => {});
  };
  // --- La chasse, plus faible de loin. L'eau tourne quelques secondes ; le réservoir se remplit jusqu'à la fin du son ---
  let rush: AudioBuffer | undefined, chant: AudioBuffer | undefined;
  /** Les chasses en train de couler. `time` négatif : elle part un peu plus tard. */
  interface Running { bowl: Bowl; time: number; length: number; gain?: GainNode; side?: StereoPannerNode }
  const running: Running[] = [], BRIEF = 4.5;
  const pull = (bowl: Bowl, late = 0) => {
    if (!sound || running.some((r) => r.bowl === bowl)) return;
    const r: Running = { bowl, time: -late, length: bowl.brief ? BRIEF : Math.min(7, rush?.duration ?? 7) };
    running.push(r);
    if (!rush) return;
    const source = sound.createBufferSource(), gain = sound.createGain(), side = sound.createStereoPanner();
    gain.gain.value = 0;
    source.buffer = rush; source.playbackRate.value = bowl.brief ? 1.22 : 1; // moins d'eau, plus aigu
    source.connect(gain).connect(side).connect(master!); source.start(sound.currentTime + late); source.stop(sound.currentTime + late + (rush.duration / source.playbackRate.value));
    Object.assign(r, { gain, side }); wets.push(r); source.onended = () => { wets.splice(wets.indexOf(r), 1); }; hear(true);
  };
  const wets: Running[] = []; // celles qu'on entend encore : le réservoir se remplit après l'eau
  /** Toutes les chasses à la fois, l'une après l'autre, même derrière les portes verrouillées. */
  const everywhere = () => {
    bowls.filter((b) => !b.taken).sort((a, b) => Math.hypot(a.x - me.x, a.z - me.z) - Math.hypot(b.x - me.x, b.z - me.z)).forEach((b, i) => pull(b, i * 0.2));
    doors.filter((d) => d.ajar && !d.taken).slice(0, 3).forEach((d, i) => pull({ x: d.x - d.out * 0.8, z: d.mid, z0: d.z0, z1: d.z1, out: d.out, front: d.x, swirl: () => {} }, 0.5 + i * 0.45));
  };
  /** Des coups sur une porte verrouillée : [quand, force]. Le son est fabriqué ici : un bois creux, frappé du doigt. `near` : de notre côté, plus sec et plus clair. `glass` : sur la vitre. */
  const knock = (door: Pick<Door, 'x' | 'mid'>, hits: [number, number][], near = false, glass = false) => {
    if (!sound || !master) return () => {};
    const rate = sound.sampleRate, buffer = sound.createBuffer(1, rate * (hits[hits.length - 1][0] + 0.72), rate), data = buffer.getChannelData(0), [low, high, dry, skin] = glass ? (near ? [236, 905, 52, 0.3] : [204, 760, 40, 0.12]) : near ? [152, 410, 38, 0.42] : [128, 331, 26, 0.3];
    for (const [at, force] of hits) for (let i = 0; i < rate * 0.3; i++) {
      const t = i / rate, thud = Math.sin(2 * Math.PI * (low * t + 1.1 * (1 - Math.exp(-t * 70)))) * Math.exp(-t * dry) + 0.45 * Math.sin(2 * Math.PI * high * t) * Math.exp(-t * 48) + skin * (Math.random() * 2 - 1) * Math.exp(-t * 320);
      data[Math.round(at * rate) + i] += thud * force * 0.62;
    }
    const source = sound.createBufferSource(), side = sound.createStereoPanner(), [dx, dz] = [door.x - me.x, door.mid - me.z];
    source.buffer = buffer; side.pan.value = Math.sin(Math.atan2(dx, dz) - me.turn) * 0.6;
    source.connect(side).connect(master); source.start();
    return () => source.stop();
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
  /** Les petits bruits des tâches, tous très bas : durée, volume, puis le son à l'instant t. */
  const NOISES: Record<Exclude<Noise, 'suso'>, [number, number, (t: number, hiss: number, low: number, more: number) => number]> = {
    kick: [0.6, 0.22, (t, hiss) => [0, 0.13, 0.31].reduce((sum, at, i) => { const u = t - at; return u < 0 ? sum : sum + (Math.sin(2 * Math.PI * (410 + i * 90) * u) * 0.6 + hiss * 0.3) * Math.exp(-u * (55 + i * 15)) * (1 - i * 0.28); }, 0)],
    paper: [0.75, 0.11, (t, hiss, low) => (hiss - low) * Math.max(0, Math.sin(t * 21) * 0.5 + 0.5) * Math.sin(Math.PI * Math.min(1, t / 0.75))],
    spray: [0.95, 0.07, (t, hiss, low) => (hiss - low) * Math.min(1, t * 30) * Math.min(1, (0.95 - t) * 9)],
    plop: [0.5, 0.3, (t, _, low) => Math.sin(2 * Math.PI * (230 * t + 620 * t * t)) * Math.exp(-t * 19) * Math.min(1, t * 200) + (t > 0.09 ? low * 1.2 * Math.exp(-(t - 0.09) * 16) : 0)],
    scrub: [0.75, 0.12, (t, hiss, low) => ((hiss - low) * 0.5 + low * 0.9) * Math.abs(Math.sin(t * 17)) * Math.min(1, t * 25) * Math.min(1, (0.75 - t) * 9)],
    slam: [0.8, 0.18, (t, hiss, low) => { // le battant contre le cadre, la cloison qui tremble, le loquet
      const u = t - 0.045;
      return (Math.sin(2 * Math.PI * (92 * t + 0.9 * (1 - Math.exp(-t * 60)))) * Math.exp(-t * 15) + 0.35 * Math.sin(2 * Math.PI * 214 * t) * Math.exp(-t * 30) + low * 1.6 * Math.exp(-t * 24)) * Math.min(1, t * 500) + (u < 0 ? 0 : (Math.sin(2 * Math.PI * 1050 * u) * 0.14 + hiss * 0.12) * Math.exp(-u * 95)) + low * 0.5 * Math.abs(Math.sin(t * 60)) * Math.exp(-t * 9);
    }],
    lock: [0.2, 0.2, (t, hiss) => [0, 0.075].reduce((sum, at) => { const u = t - at; return u < 0 ? sum : sum + (Math.sin(2 * Math.PI * 1150 * u) * 0.4 + hiss * 0.5) * Math.exp(-u * 150); }, 0)],
    pee: [6.4, 0.085, (t, hiss, low, more) => { // le temps de s'approcher, puis le filet dans l'eau
      const v = t - 0.95, u = v < 2.6 ? v : Math.max(2.6, v - more), force = u < 0 || u > 5.4 ? 0 : u < 3.9 ? Math.min(1, u / 0.35) * (1 - 0.3 * Math.min(1, Math.max(0, (u - 2.6) / 1.3))) : 0.55 * Math.max(0, Math.sin((u - 3.9) * 4.19)) * (1 - (u - 3.9) / 1.9);
      return force * ((hiss - low) * 0.3 * (0.7 + 0.3 * Math.sin(v * 47 + Math.sin(v * 13) * 3)) + low * 1.5 + 0.16 * Math.sin(2 * Math.PI * (520 + 170 * Math.sin(v * 23) + 110 * Math.sin(v * 61)) * v * 0.02 + Math.sin(v * 310) * 5));
    }],
    flick: [0.42, 0.055, (t, hiss, low) => { const rasp = t < 0.075 ? hiss * (0.55 + 0.45 * Math.sin(t * 2600)) * Math.min(1, t * 200) : 0, u = t - 0.07; return rasp + (u > 0 ? (hiss - low) * 0.2 * Math.min(1, u * 40) * Math.max(0, 1 - u / 0.35) + low * 0.9 * Math.exp(-u * 22) : 0); }], // la molette du briquet, puis le gaz
    draw: [1.35, 0.05, (t, hiss, low) => { const u = t / 1.35, crack = Math.sin(t * 7919 + Math.sin(t * 431) * 40); return (hiss - low) * 0.42 * Math.sin(Math.PI * Math.min(1, u * 1.1)) ** 1.5 * (0.5 + 0.5 * u) + (Math.abs(hiss) > 0.86 && crack > 0.55 ? hiss * 0.8 : 0) * Math.sin(Math.PI * u); }], // on tire : le souffle, et le tabac qui crépite
    blow: [0.95, 0.06, (t, hiss, low) => Math.min(1, t * 9) * Math.max(0, 1 - t / 0.95) ** 1.4 * (low * 2.2 + (hiss - low) * 0.16)],
    sip: [1.15, 0.055, (t, hiss, low) => { const u = t - 0.72; return (hiss - low) * 0.5 * Math.min(1, t * 8) * Math.max(0, 1 - t / 0.6) * (0.55 + 0.45 * Math.sin(t * 95 + Math.sin(t * 31) * 3)) + (u < 0 ? 0 : (Math.sin(2 * Math.PI * (150 * u + 330 * u * u)) * 0.9 + low * 0.8) * Math.min(1, u * 90) * Math.exp(-u * 15)); }],
    grunt: [0.6, 0.13, (t, hiss, low) => { // un grognement dans le groin
      const [u, long] = [t, 0.58]; if (u > long) return 0;
      const f = 76 * u - 14 * u * u, saw = 2 * (f - Math.floor(f + 0.5)), snort = 0.45 + 0.55 * Math.abs(Math.sin(2 * Math.PI * 13 * u));
      return (0.5 * Math.sin(2 * Math.PI * f) + 0.28 * saw + 0.22 * Math.sin(2 * Math.PI * 4.1 * f) + low * 1.1 + (hiss - low) * 0.09) * snort * Math.min(1, u * 28) * Math.min(1, (long - u) * 9);
    }],
    tap: [0.25, 0.1, (t, hiss) => Math.sin(2 * Math.PI * (190 * t + 0.4 * (1 - Math.exp(-t * 90)))) * Math.exp(-t * 34) + hiss * 0.3 * Math.exp(-t * 170)],
    thunder: [4.2, 0.1, (t, _, low) => low * 2.4 * Math.min(1, t * 5) * (0.55 + 0.45 * Math.sin(t * 9 + Math.sin(t * 4) * 2)) * Math.exp(-t * 0.95) * Math.min(1, (4.2 - t) * 2)], // au loin, derrière le rideau
    rattle: [0.5, 0.16, (t, hiss) => [0, 0.09, 0.2, 0.29].reduce((sum, at, i) => { const u = t - at; return u < 0 ? sum : sum + (Math.sin(2 * Math.PI * (i % 2 ? 820 : 640) * u) * 0.35 + Math.sin(2 * Math.PI * 170 * u) * 0.5 + hiss * 0.3) * Math.exp(-u * 60); }, 0)], // la poignée, verrouillée
    boom: [2.2, 0.3, (t, hiss, low) => Math.min(1, t * 300) * (Math.sin(2 * Math.PI * (38 * t + 3.4 * (1 - Math.exp(-t * 16)))) * Math.exp(-t * 2.4) + 0.4 * Math.sin(2 * Math.PI * 131 * t) * Math.exp(-t * 9) + low * 1.5 * Math.exp(-t * 5) + hiss * 0.25 * Math.exp(-t * 45))], // un coup sourd, dans tout le bâtiment
    buzz: [0.62, 0.09, (t, hiss) => Math.min(1, t * 400) * Math.min(1, (0.62 - t) * 12) * (0.5 * Math.sign(Math.sin(2 * Math.PI * 100 * t)) * (0.6 + 0.4 * Math.sin(t * 61)) + 0.3 * Math.sin(2 * Math.PI * 1210 * t) * Math.exp(-t * 7) + hiss * 0.18 + hiss * Math.exp(-t * 60))], // un néon qui s'allume
    tear: [0.95, 0.17, (t, hiss, low) => (hiss - low * 0.6) * (0.35 + 0.65 * Math.abs(Math.sin(t * 190 + Math.sin(t * 37) * 6))) * Math.min(1, t * 30) * Math.max(0, 1 - t / 0.95) ** 1.3], // du papier
    blaze: [2.6, 0.14, (t, hiss, low) => Math.min(1, t * 2.6) * Math.max(0, 1 - t / 2.6) ** 1.4 * (low * 2.6 * (0.7 + 0.3 * Math.sin(t * 23 + Math.sin(t * 9) * 3)) + (hiss - low) * 0.16) + (Math.abs(hiss) > 0.9985 ? hiss * 1.2 * Math.min(1, t * 2) * (1 - t / 2.6) : 0)], // le feu qui prend d'un coup
    crackle: [3, 0.038, (t, hiss, low) => { const edge = Math.min(1, t * 2.5) * Math.min(1, (3 - t) * 2.5); return edge * (low * 1.5 * (0.7 + 0.3 * Math.sin(t * 6.1)) + (Math.abs(hiss) > 0.9993 ? hiss * 4 : 0)); }], // le feu, en fond
    scrape: [0.85, 0.038, (t, hiss, low) => { const u = t / 0.85, grain = 0.5 + 0.5 * Math.sin(t * 410 + Math.sin(t * 57) * 9); return Math.sin(Math.PI * u) ** 0.7 * ((hiss - low) * 0.3 * grain + 0.13 * Math.sin(2 * Math.PI * (1430 + 260 * u + 40 * Math.sin(t * 33)) * t) * grain + 0.08 * Math.sin(2 * Math.PI * 2710 * t) * grain); }], // la pointe de la machette sur le sol
    whisper: [2.6, 0.12, (t, hiss, low) => { let s = 0; for (let i = 0; i < 6; i++) { const u = (t - 0.12 - i * 0.37 - 0.06 * Math.sin(i * 4.1)) / (0.24 + 0.09 * Math.sin(i * 2.3)); if (u > 0 && u < 1) s += Math.sin(Math.PI * u) ** 1.3 * ((hiss - low) * (i % 3 === 1 ? 0.5 : 0.2) + low * (i % 3 === 1 ? 0.6 : 1.7) * (0.75 + 0.25 * Math.sin(t * 190))) * (1 - i * 0.1); } return s; }], // un souffle, tout près : pas de vrais mots
    tray: [0.55, 0.026, (t) => [0, 0.05, 0.13, 0.17, 0.29].reduce((sum, at, i) => { const u = t - at; return u < 0 ? sum : sum + (Math.sin(2 * Math.PI * (2140 + i * 310) * u) + 0.6 * Math.sin(2 * Math.PI * (3470 - i * 190) * u) + 0.4 * Math.sin(2 * Math.PI * 1180 * u)) * Math.exp(-u * 34) * (1 - i * 0.15); }, 0)], // le plateau d'argent qui tremble
    hum: [2.1, 0.02, (t, hiss) => Math.sin(Math.PI * Math.min(1, t / 2.1)) ** 0.7 * (0.6 * Math.sin(2 * Math.PI * 118 * t) + 0.35 * Math.sin(2 * Math.PI * 236.6 * t) + 0.12 * Math.sin(2 * Math.PI * 1890 * t) * (0.6 + 0.4 * Math.sin(t * 40)) + hiss * 0.05)], // les moteurs de la chambre froide
    creak: [1.5, 0.07, (t, hiss, low) => { const u = t / 1.5, f = 58 * t + 34 * t * t + Math.sin(t * 7) * 1.6, pop = Math.max(0, Math.sin(2 * Math.PI * f)) ** 9; return Math.sin(Math.PI * u) * (pop * (0.8 * Math.sin(2 * Math.PI * 690 * t) + 0.5 * Math.sin(2 * Math.PI * 1130 * t) + hiss * 0.35) + low * 0.5); }], // de vieux gonds
    step: [0.32, 0.34, (t, hiss, low) => { const u = t - 0.07; return (Math.sin(2 * Math.PI * (74 * t + 0.5 * (1 - Math.exp(-t * 80)))) * 0.9 + low * 1.5) * Math.exp(-t * 30) + (u < 0 ? 0 : ((hiss - low) * 0.1 + low * 0.5) * Math.exp(-u * 34)); }], // une semelle sur le sol mouillé : le talon, puis la pointe
    clink: [0.35, 0.035, (t) => (Math.sin(2 * Math.PI * 2350 * t) + 0.5 * Math.sin(2 * Math.PI * 3870 * t)) * Math.exp(-t * 26)],
    wash: [5.6, 0.12, (t, hiss, low) => { const u = t - 0.95; return u < 0 || u > 4.4 ? 0 : Math.min(1, u * 6) * Math.min(1, (4.4 - u) * 5) * ((hiss - low) * 0.42 + low * (1.3 + 0.7 * Math.sin(u * 19 + Math.sin(u * 7) * 2))); }],
    shine: [1.1, 0.05, (t) => [1318.5, 1760].reduce((sum, f, i) => { const u = t - i * 0.13; return u < 0 ? sum : sum + Math.sin(2 * Math.PI * f * u) * Math.exp(-u * 5) * Math.min(1, u * 200); }, 0)],
    groan: [3.4, 0.2, (t, hiss, low) => { const u = t / 3.4, w = 2 * Math.PI * (61 * t + 2.6 * Math.sin(t * 2.3) + 0.5 * Math.sin(t * 9)); return Math.sin(Math.PI * u ** 0.6) * (Math.tanh(1.8 * Math.sin(w)) * 0.35 + 0.3 * Math.sin(w * 2.41 + Math.sin(w * 0.5)) + 0.16 * Math.sin(w * 5.13) + low * 1.4 + hiss * 0.03); }], // les tuyaux, quand on tourne la vanne
    cough: [0.75, 0.12, (t, hiss, low) => [0, 0.32].reduce((s, at, i) => { const u = t - at; return u < 0 ? s : s + (low * 2.4 + (hiss - low) * 0.35 + 0.35 * Math.sin(2 * Math.PI * (170 * u - 120 * u * u))) * Math.min(1, u * 90) * Math.exp(-u * (15 + i * 5)) * (1 - i * 0.35); }, 0)],
    gurgle: [1.7, 0.1, (t, _, low) => { let s = low * 0.35 * Math.sin((Math.PI * t) / 1.7); for (let i = 0; i < 8; i++) { const v = t - 0.08 - i * 0.17 - 0.05 * Math.sin(i * 5); if (v > 0 && v < 0.2) s += Math.sin(2 * Math.PI * ((62 + 23 * ((i * 5) % 4)) * v + 190 * v * v)) * Math.sin((Math.PI * v) / 0.2) * (0.5 + 0.3 * Math.sin(i * 3)); } return s; }], // le ventre
    heave: [1.15, 0.3, (t, hiss, low) => { // la gorge, puis ce qui part et ce qui tombe
      const v = t - 0.1, throat = t < 0.62 ? Math.sin(Math.PI * Math.min(1, t / 0.62)) : 0, f = 2 * Math.PI * (118 * t + 46 * t * t - 60 * t * t * t), rasp = 0.55 + 0.45 * Math.sin(2 * Math.PI * 31 * t + Math.sin(t * 40));
      const spill = v < 0 ? 0 : Math.min(1, v * 14) * Math.exp(-Math.max(0, v - 0.42) * 6.5), fall = v < 0.28 ? 0 : Math.min(1, (v - 0.28) * 16) * Math.exp(-Math.max(0, v - 0.6) * 7);
      return (Math.sin(f) + 0.6 * Math.sin(f * 2.02) + 0.35 * Math.sin(f * 3.05)) * 0.42 * throat * rasp + (low * 2.3 + (hiss - low) * 0.18) * spill * (0.6 + 0.4 * Math.sin(t * 71 + Math.sin(t * 23) * 3)) + (hiss - low) * 0.42 * fall * (0.5 + 0.5 * Math.sin(t * 118 + Math.sin(t * 37) * 2)); }],
    sigh: [1.9, 0.1, (t, hiss, low) => { const u = t / 1.9; return Math.sin(Math.PI * u ** 0.55) ** 2 * (low * 2.2 + (hiss - low) * 0.1) + Math.exp(-(((t - 0.35) / 0.2) ** 2)) * 0.3 * Math.sin(2 * Math.PI * (104 * t - 14 * t * t)) * (1 + 0.4 * Math.sin(2 * Math.PI * 27 * t)); }], // le majordome, trempé
    squelch: [0.32, 0.07, (t, hiss, low) => Math.min(1, t * 60) * Math.exp(-t * 15) * (low * 2 + (hiss - low) * 0.25 * (0.5 + 0.5 * Math.sin(t * 160))) + (t > 0.13 ? 0.5 * Math.sin(2 * Math.PI * (300 * t + 900 * (t - 0.13) ** 2)) * Math.exp(-(t - 0.13) * 40) : 0)],
    hands: [5.9, 0.12, (t, hiss, low) => { // l'eau, les mains qui frottent dedans, puis les deux secousses
      const u = t - 0.95, run = u < 0 || u > 4.4 ? 0 : Math.min(1, u * 6) * Math.min(1, (4.4 - u) * 5), rub = scrubs(u); let s = run * ((hiss - low) * (0.34 + 0.5 * rub) + low * (1.2 + 0.7 * Math.sin(u * 19 + Math.sin(u * 7) * 2) + 2.2 * rub) + 0.35 * rub * rub * Math.sin(2 * Math.PI * (240 + 90 * Math.sin(u * 13)) * u) * Math.max(0, Math.sin(u * 61)));
      for (const at of FLICKS) { const v = u - at; if (v > 0 && v < 0.3) s += (hiss - low) * 0.6 * Math.min(1, v * 40) * Math.exp(-v * 17); }
      return s;
    }],
    glug: [3, 0.2, (t, _, low) => { let s = low * 2 * Math.exp(-t * 3); for (let i = 0; i < 11; i++) { const v = t - 0.05 - i * 0.2 - 0.09 * Math.sin(i * 5.3); if (v > 0 && v < 0.22) s += Math.sin(2 * Math.PI * ((150 + 70 * Math.sin(i * 2.9)) * v + 700 * v * v)) * Math.exp(-v * 20) * Math.min(1, v * 200) * (1 - i * 0.07); } return s; }], // la tête passe sous l'eau
    air: [5.1, 0.05, (t, hiss, low) => Math.min(1, t * 2.2) * Math.min(1, (5.1 - t) * 1.8) * ((hiss - low) * 0.34 + low * 1.3 + 0.1 * Math.sin(2 * Math.PI * (118 * Math.min(1, t * 2) * t)) + 0.05 * Math.sin(2 * Math.PI * 236 * t) + 0.3 * Math.max(0, Math.sin(t * 94 + 2 * Math.sin(t * 11))) ** 12 * (0.6 + 0.4 * Math.sin(t * 11)) * (Math.sin(2 * Math.PI * 2310 * t) + 0.6 * Math.sin(2 * Math.PI * 3720 * t)))], // le séchoir, et le verre qui tinte dessus
    pour: [2.7, 0.1, (t, hiss, low) => Math.min(1, t * 9) * Math.min(1, (2.7 - t) * 12) * ((hiss - low) * 0.26 + low * 1.3 + 0.3 * Math.sin(2 * Math.PI * (210 * t + 62 * t * t) + 2 * Math.sin(t * 41)))], // l'eau dans le latex, de plus en plus aigu
    splash: [0.9, 0.26, (t, hiss, low) => hiss * 0.8 * Math.exp(-t * 190) + (hiss - low) * 0.5 * Math.min(1, t * 160) * Math.exp(-t * 13) + low * 1.9 * Math.exp(-t * 17) + (t > 0.12 ? (hiss - low) * 0.1 * Math.max(0, Math.sin(t * 71 + 5 * Math.sin(t * 23))) * Math.exp(-(t - 0.12) * 5) : 0)],
    push: [0.5, 0.135, (t, _, low) => low * 2.2 * Math.sin(Math.PI * Math.min(1, t / 0.5)) + 0.25 * Math.sin(2 * Math.PI * 74 * t) * Math.exp(-t * 14)]
  };
  /** Le bruit le plus fort de la pièce reste sous la musique : on mesure ce qu'elle donne là où l'on est, et on ne le dépasse jamais. */
  let scale: AnalyserNode | undefined, loudness = 0; const wave = new Float32Array(8192);
  const scales = () => { if (sound && music && !scale) { scale = sound.createAnalyser(); scale.fftSize = 8192; music.connect(scale); } };
  const weigh = (dt: number) => { if (!scale || !(sick?.sick || sick?.busy)) return; scale.getFloatTimeDomainData(wave); const now = Math.sqrt(wave.reduce((sum, v) => sum + v * v, 0) / wave.length); loudness += (now - loudness) * (1 - Math.exp(-dt * (now > loudness ? 20 : 0.1))); };
  const under = () => Math.max(0.15, Math.min(1, loudness / LOUD));
  const noise = (what: Noise, much = 1, from = 0, more = 0) => {
    if (what === 'sip') tasks?.sipped(); // une gorgée, de n'importe quoi
    if (!sound || !master) return () => {};
    if (what === 'suso') { // la voix, quand les trois SUSOBRINO sont décollés
      const source = sound.createBufferSource(), gain = sound.createGain(); gain.gain.value = 0.23 * much; if (chant) { source.buffer = chant; source.connect(gain).connect(master); source.start(); }
      return () => gain.gain.setTargetAtTime(0, sound!.currentTime, 0.05);
    }
    const [long, loud, make] = NOISES[what], rate = sound.sampleRate, buffer = sound.createBuffer(1, Math.ceil(rate * (long + more)), rate), data = buffer.getChannelData(0);
    let low = 0;
    for (let i = 0; i < data.length; i++) { const hiss = Math.random() * 2 - 1; low += (hiss - low) * 0.12; data[i] = make(i / rate, hiss, low, more) || 0; } // jamais de valeur invalide : elle couperait tout le chemin
    const source = sound.createBufferSource(), gain = sound.createGain();
    gain.gain.value = loud * much; source.buffer = buffer; source.connect(gain);
    if (from) { const side = sound.createStereoPanner(); side.pan.value = from; gain.connect(side).connect(master); } else gain.connect(master);
    source.start();
    return () => gain.gain.setTargetAtTime(0, sound!.currentTime, 0.05);
  };
  /** L'eau qui remplit la salle de « Buried » : un grondement en boucle, puis tout s'assourdit quand on est dessous. */
  let muffle: BiquadFilterNode | undefined, pour: { source: AudioBufferSourceNode; gain: GainNode } | undefined;
  const flow = () => {
    const flood = away ? beyond?.flood : undefined, on = !!flood && flood.time >= 0;
    if (!sound || !muffle) return;
    muffle.frequency.setTargetAtTime(on ? 20000 * (420 / 20000) ** Math.max(flood.under, 0.3 * Math.min(1, flood.level / 1.5)) : 20000, sound.currentTime, 0.12);
    if (on && !pour) {
      const rate = sound.sampleRate, n = rate * 3, lap = rate / 2, raw = new Float32Array(n + lap), buffer = sound.createBuffer(1, n, rate), data = buffer.getChannelData(0); let low = 0, deep = 0;
      for (let i = 0; i < raw.length; i++) { const hiss = Math.random() * 2 - 1; low += (hiss - low) * 0.12; deep += (low - deep) * 0.03; raw[i] = low * 0.9 + deep * 3 + (hiss - low) * 0.16; }
      for (let i = 0; i < n; i++) data[i] = i < lap ? raw[i] * Math.sqrt(i / lap) + raw[n + i] * Math.sqrt(1 - i / lap) : raw[i]; // sans couture
      const source = sound.createBufferSource(), gain = sound.createGain(); gain.gain.value = 0; Object.assign(source, { buffer, loop: true }); source.connect(gain).connect(muffle); source.start(); pour = { source, gain };
    }
    if (!pour) return;
    pour.gain.gain.setTargetAtTime(on ? 0.2 * REST * Math.min(1, flood.time / 2.5) * (passing ? 0 : flood.light) : 0, sound.currentTime, 0.2);
    if (!on && !passing) { pour.source.stop(sound.currentTime + 1.2); pour = undefined; }
  };
  const hear = (now = false) => {
    flow();
    if (!sound) return;
    for (const { bowl, time, gain, side } of wets) {
      const [dx, dz] = [bowl.x - me.x, bowl.z - me.z], far = Math.hypot(dx, dz), force = bowl.faint ? 0.3 : bowl.brief ? 0.7 * Math.min(1, Math.max(0, (BRIEF - time) / 1.3)) : 1;
      gain!.gain.setTargetAtTime(away ? 0 : (finale?.water ?? 1) * force / (1 + far * far * 0.4), sound.currentTime, now ? 0.01 : 0.12); side!.pan.setTargetAtTime(Math.sin(Math.atan2(dx, dz) - me.turn) * Math.min(1, far / 1.2) * 0.75, sound.currentTime, 0.1);
    }
    master!.gain.setTargetAtTime(bench.hush, sound.currentTime, 0.3); // sur le banc, il ne reste peu à peu que l'installation
    // assis, les pistes 2, 3 et 4 passent au mélange du milieu de la salle ; la 1 et le volume de l'ensemble ne changent pas
    const { mix: seated } = bench, here = levels(me.x, me.z), mid = levels(MIDDLE.x, MIDDLE.z), force = (l: number[]) => Math.hypot(...l.map((v, i) => (i ? v * SPEAKERS[i].loud : 0))), size = force(here) / force(mid);
    const all = (finale?.voices ?? 1) * (butler?.inside(me) ? 0.8 : 1) * (hand?.loud ? 0.8 : 1);
    if (memory) {
      const [dx, dz] = [SPEAKERS[0].x - me.x, SPEAKERS[0].z - me.z], far = Math.hypot(dx, dz);
      memory.space.gain.setTargetAtTime(away ? 0 : (FLOOR + (1 - FLOOR) / (1 + far * far * 0.12)) * all, sound.currentTime, now ? 0.01 : 0.12); memory.side.pan.setTargetAtTime(Math.sin(Math.atan2(dx, dz) - me.turn) * Math.min(1, far / 1.2) * 0.6, sound.currentTime, 0.1);
    }
    here.forEach((own, i) => {
      const near = i ? own + (mid[i] * size - own) * seated : own, ear = i ? { x: me.x + (MIDDLE.x - me.x) * seated, z: me.z + (MIDDLE.z - me.z) * seated } : me;
      const level = away ? 0 : near * all * SPEAKERS[i].loud; // de l'autre côté, on n'entend plus l'installation
      const voice = voices[i];
      if (!voice) return;
      const [dx, dz] = [SPEAKERS[i].x - ear.x, SPEAKERS[i].z - ear.z], far = Math.hypot(dx, dz);
      const side = Math.sin(Math.atan2(dx, dz) - me.turn) * Math.min(1, far / 1.2) * 0.75;
      voice.gain.gain.setTargetAtTime(level, sound!.currentTime, now ? 0.01 : 0.12); voice.side.pan.setTargetAtTime(side, sound!.currentTime, 0.1);
    });
  };

  // --- Image : dessinée en tout petit, peu de couleurs, puis agrandie ---
  const bench = buildBench(); let glance = 0;
  const me = { x: START.x, z: START.z, turn: START.turn, tilt: 0, step: 0 };
  let renderer: WebGLRenderer;
  try { renderer = new WebGLRenderer({ canvas, antialias: false, powerPreference: 'low-power' }); }
  catch { gate.querySelector('[data-text]')!.textContent = config.error; gate.querySelector<HTMLElement>('[data-yes]')!.hidden = true; return stop; }
  const scene = new Scene(), eye = new PerspectiveCamera(68, 1, 0.05, 30), small = new WebGLRenderTarget(2, 2, { minFilter: NearestFilter, magFilter: NearestFilter });
  scene.background = new Color('#0b1f15');
  const fog = scene.fog = new Fog('#000000', 90, 100); // le noir qui avance, à la fin ; loin de tout le reste du temps
  eye.rotation.order = 'YXZ';
  const mirror = new Reflector(new PlaneGeometry(BLOCK.right - BLOCK.left - 0.12, 1.85), { textureWidth: 200, textureHeight: 220, color: 0xb4c4b6, clipBias: 0.003, multisample: 0 });
  mirror.position.set((BLOCK.left + BLOCK.right) / 2, 1.22, -(BLOCK.from - 0.012)); // regarde vers le lavabo
  scene.add(mirror);
  const flat = new OrthographicCamera(-1, 1, 1, -1, 0, 1), screen = new Scene();
  const print = new ShaderMaterial({
    uniforms: { map: { value: small.texture }, light: { value: 1 }, steps: { value: 22 }, haze: { value: 0 }, lid: { value: 0 }, time: { value: -1 }, drift: { value: new Vector2() }, dot: { value: new Vector2() } },
    vertexShader: 'varying vec2 at; void main() { at = uv; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: `varying vec2 at; uniform sampler2D map; uniform float light, steps, haze, time, lid; uniform vec2 drift, dot;
      float bayer(vec2 p) { vec2 a = mod(p, 2.), b = mod(floor(p / 2.), 2.); return (4. * (a.x + a.y * 2. - a.x * a.y * 3. + a.y * a.x * 0.) + (b.x + b.y * 2. - b.x * b.y * 3.)) / 16.; }
      void main() {
        vec2 p = at;
        if (haze > 0. && time >= 0.) p += haze * dot * vec2(sin(at.y * 11. + time * 1.15) * 1.2 + sin(at.y * 5. - time * .7) * .9, sin(at.x * 8. + time * .9) * 1.); // une petite houle, comme sous l'eau
        vec3 c = texture2D(map, clamp(p, .002, .998)).rgb;
        if (haze > 0.) { // la vue trouble : l'image s'étale, et se dédouble un peu
          vec3 soft = c;
          for (int i = 0; i < 16; i++) { float a = float(i) * 2.4, r = sqrt((float(i) + .5) / 16.) * 3.4 * haze; vec2 off = vec2(cos(a), sin(a)) * r + drift * (mod(float(i), 2.) * 2. - 1.); soft += texture2D(map, clamp(p + off * dot, .002, .998)).rgb; }
          c = mix(c, soft / 17., min(1., haze * 1.6));
        }
        c *= light;
        if (lid > 0.) { // les paupières, en haut et en bas, qui se rejoignent un peu sous le milieu
          float bow = 1. - .3 * pow(abs(at.x - .5) * 2., 2.), gap = (1. - lid) * .85 * bow, off = at.y > .44 ? (at.y - .44) / .56 : (.44 - at.y) / .44, soft = .06 + .26 * (1. - lid);
          c *= 1. - .985 * smoothstep(gap - soft * .4, gap + soft * .6, off + .5 * soft * lid);
        }
        c = pow(clamp(c, 0., 1.), vec3(1. / 2.2));
        gl_FragColor = vec4(floor(c * steps + bayer(gl_FragCoord.xy) * .9 + .1) / steps, 1.);
      }`
  });
  screen.add(new Mesh(new PlaneGeometry(2, 2), print));
  const shade = new Scene(), night = new Mesh(new PlaneGeometry(2, 2), new MeshBasicMaterial({ color: '#000000', transparent: true, depthTest: false, depthWrite: false }));
  shade.add(night);
  const fit = () => {
    const [w, h] = [innerWidth, innerHeight], k = (away ? LINES * 1.7 : LINES) / Math.min(w, h) /* plus fin dans l'autre salle : la sculpture le mérite */, [a, b] = [Math.round(w * k), Math.round(h * k)];
    renderer.setSize(a, b, false); small.setSize(a, b);
    eye.aspect = w / h; eye.fov = w > h ? 68 : 84; eye.updateProjectionMatrix();
  };
  addEventListener('resize', fit, { signal }); fit();
  const picture = Object.assign(new Image(), { src: config.image });
  const ready = picture.decode().then(() => { const room = buildRoom(picture, !!config.drive, { ...deal(), ...(import.meta.env.PUBLIC_ROOM_TEST ? (window as { __luck?: Partial<Luck> }).__luck : undefined) }); ({ luck, tired, dry, found } = room); found.noise = noise; found.play = play; ({ hell, maxhete, sick, drive, stock, walls, doors, bowls, phone, secret, notice, live, tasks, altar, drink, finale, favour, keyring, club, balloon, butler, papers } = room); if (papers) { papers.noise = noise; papers.landed = landed; } if (butler) Object.assign(butler, { noise, clear, fit: part, taken: () => { spend(); blur(); if (!served) { served = true; thirst = 0; } } }); if (drive) Object.assign(drive, { noise, ready: () => { load(); hinted = 'plug'; told = 0; }, start: () => { load(); if (!memory) return; clearTimeout(resting); if (!begun && memory.audio.readyState) memory.audio.currentTime = 0; void memory.audio.play().catch(() => {}); }, plugged: () => { if (!memory) return; if (!begun && memory.audio.readyState) memory.audio.currentTime = 0; begun = memory.on = true; }, unplugged: () => silence() }); if (keyring) Object.assign(keyring, { noise, tried: () => { refuse(); hinted = 'key'; told = 0; } });
    if (favour) Object.assign(favour, { noise, read, knock: (door: Door, hits: [number, number][]) => knock(door, hits, true), has: () => !!stock?.pocket.tampon, spend: () => { stock!.pocket.tampon--; } }); favour?.litter(mess.ash); sick?.litter(mess.puddles); stock?.litter(mess.dropped); balloon?.litter(mess.scraps);
    if (stock) stock.noise = noise;
    if (sick) Object.assign(sick, { noise, under, free: (a: { x: number; z: number }, b: { x: number; z: number }) => clear(a, b, 0.01), said: () => { hinted = 'sick'; told = 0; scales(); } });
    if (club) Object.assign(club, { noise, knock: (at: { x: number; mid: number }, hits: [number, number][], near: boolean) => knock(at, hits, near, true) });
    if (balloon) Object.assign(balloon, { noise, left: () => stock?.pocket.condom ?? 0, spend: () => { stock!.pocket.condom--; }, touches: (p: { x: number; y: number; z: number }) => !!butler?.touches(p, 0.25) || !!maxhete?.touches(p, 0.3), struck: (p: { x: number; y: number; z: number }) => maxhete?.touches(p, 0.6) ? (maxhete.soak(), true) : !!butler?.touches(p, 0.5) && (butler!.soak(), true) });
    if (finale) Object.assign(finale, { noise, flush: everywhere, summon: () => maxhete?.stand(), release: () => { maxhete?.go(); left = Math.max(left, HELL); walls.push({ x0: 0.45, x1: 1.55, z0: AISLE.to - 0.62, z1: AISLE.to + 0.1 }); } }); // Lucifer garde la porte au portrait
    if (maxhete) Object.assign(maxhete, { noise, clear, fit: part, scorch: hell!.scorch, sow: hell!.sow });
    if (tasks) Object.assign(tasks.hooks, { noise, full: () => club?.full ?? 0, relieve: () => club?.relieve(), flush: everywhere, dizzy: () => (level > 0 && daze > 1) || lost.length > 0, water, candles: () => altar?.lit === 0, phone: () => !!hand?.open }); if (altar) altar.noise = noise; if (drink) drink.noise = noise; if (phone) { phone.landed = () => noise('tap'); phone.plunged = () => { noise('plop', 2.2); noise('tap', 0.5); }; } scene.add(room.group); });

  // --- Marcher : clavier, souris, pad ---
  const keys = new Set<string>(), KEYS = { ahead: ['KeyW', 'ArrowUp'], behind: ['KeyS', 'ArrowDown'], west: ['KeyA'], east: ['KeyD'], turnWest: ['ArrowLeft'], turnEast: ['ArrowRight'] };
  const held = (names: string[]) => (names.some((n) => keys.has(n)) ? 1 : 0);
  addEventListener('keydown', (e) => {
    if (asking) { // les flèches changent de choix, Échap fait rester
      if (e.key === 'Escape') { e.preventDefault(); remain(); }
      else if (['ArrowUp', 'ArrowDown', 'KeyW', 'KeyS'].includes(e.code)) { e.preventDefault(); if (!e.repeat) other(ways, e); }
      return;
    }
    if (gaming) { arcade?.key(e); return; }
    if (hand?.held) { // les chiffres font le code, Échap repose le téléphone
      if (e.key === 'Escape') { e.preventDefault(); putDown(); } else if (!e.repeat && hand.key(e)) e.preventDefault();
      return;
    }
    if (reading) {
      // les flèches font défiler l'affiche
      if (e.key === 'Escape' || (!e.repeat && ['KeyE', 'Enter'].includes(e.code))) { e.preventDefault(); shut(); }
      return;
    }
    if (e.key === 'Escape') { if (playing) { if (!passing && !e.repeat) { e.preventDefault(); wonder(); } } else if (!over && !kept) back(); return; }
    if (!playing || e.ctrlKey || e.metaKey || e.altKey) return;
    if (['KeyE', 'Space', 'Enter'].includes(e.code)) { e.preventDefault(); if (!e.repeat) touch(); return; }
    if (Object.values(KEYS).flat().includes(e.code)) { keys.add(e.code); e.preventDefault(); }
  }, { signal });
  addEventListener('keyup', (e) => keys.delete(e.code), { signal });
  addEventListener('blur', () => keys.clear(), { signal });
  /** Les premiers gestes, montrés une fois par entrée ; pas quand on recommence. */
  const lesson = kept ? undefined : buildLesson({ box: $('lesson'), pad, stick, act: $('act'), words: config.lesson, touch: matchMedia('(any-pointer: coarse) and (hover: none)').matches, calm });
  const look = (dx: number, dy: number, k: number) => { lesson?.looked(Math.hypot(dx, dy) * k); me.turn += dx * k; me.tilt = Math.max(-1.1, Math.min(1.1, me.tilt - dy * k)); };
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
    if (away) { if (beyond!.flood.under < 0.5) keep(me); if (me.z < 0.45 && !passing) pass(); return; } // on repasse entre les rideaux : retour aux toilettes
    for (let pass = 0; pass < 3; pass++) for (const w of walls) {
      const [cx, cz] = [Math.max(w.x0, Math.min(me.x, w.x1)), Math.max(w.z0, Math.min(me.z, w.z1))], [dx, dz] = [me.x - cx, me.z - cz], far = Math.hypot(dx, dz);
      if (far >= BODY) continue;
      if (far > 1e-6) { me.x = cx + (dx / far) * BODY; me.z = cz + (dz / far) * BODY; continue; }
      const out = [me.x - w.x0, w.x1 - me.x, me.z - w.z0, w.z1 - me.z], k = out.indexOf(Math.min(...out));
      if (k === 0) me.x = w.x0 - BODY; else if (k === 1) me.x = w.x1 + BODY; else if (k === 2) me.z = w.z0 - BODY; else me.z = w.z1 + BODY;
    }
  };
  /** Le bout de porte le plus proche du corps. */
  const edge = (d: Door, who: { x: number; z: number } = me) => {
    const a = (d.open * Math.PI) / 2, [ux, uz] = d.flat ? [Math.cos(a), Math.sin(a)] : [d.out * Math.sin(a), d.along * Math.cos(a)], k = Math.max(0, Math.min(d.width, (who.x - d.x) * ux + (who.z - d.z) * uz));
    const [x, z] = [who.x - d.x - ux * k, who.z - d.z - uz * k];
    return { x, z, far: Math.hypot(x, z) };
  };
  /** Le majordome : hors des murs et des portes, comme nous, mais sans rien retenir. */
  const part = (who: { x: number; z: number }, r: number, through?: Door) => {
    for (let pass = 0; pass < 2; pass++) {
      for (const d of doors) if (d.turn && d !== through) { const e = edge(d, who); if (e.far < r && e.far > 1e-6) { who.x += (e.x / e.far) * (r - e.far); who.z += (e.z / e.far) * (r - e.far); } }
      for (const w of walls) { const [cx, cz] = [Math.max(w.x0, Math.min(who.x, w.x1)), Math.max(w.z0, Math.min(who.z, w.z1))], [dx, dz] = [who.x - cx, who.z - cz], far = Math.hypot(dx, dz); if (far < r && far > 1e-6) { who.x = cx + (dx / far) * r; who.z = cz + (dz / far) * r; } }
    }
  };
  /** Rien entre deux points : ni mur, ni cloison, ni porte fermée. */
  const clear = (a: { x: number; z: number }, b: { x: number; z: number }, pad: number) => {
    for (let k = 0, n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.1)); k <= n; k++) {
      const [x, z] = [a.x + ((b.x - a.x) * k) / n, a.z + ((b.z - a.z) * k) / n];
      if (walls.some((w) => x > w.x0 - pad && x < w.x1 + pad && z > w.z0 - pad && z < w.z1 + pad)) return false;
      if (doors.some((d) => d.open < 0.6 && (d.flat ? x > d.x && x < d.x + d.width && Math.abs(z - d.z) < 0.06 + pad / 2 : z > d.z0 && z < d.z1 && Math.abs(x - d.x) < 0.06 + pad / 2))) return false;
    }
    return true;
  };
  const bump = () => { if (away) return; for (const d of doors) if (d.turn) { const e = edge(d); if (e.far < BODY && e.far > 1e-6) { me.x += (e.x / e.far) * (BODY - e.far); me.z += (e.z / e.far) * (BODY - e.far); } } };
  /** Les portes tournent et poussent doucement le corps. S'il est coincé, elles attendent. */
  const swing = (dt: number) => {
    for (const d of doors) {
      if (d.slam && d.open === d.goal) d.goal = 0; // on la referme de l'intérieur, à chaque fois
      if (!d.turn || d.open === d.goal) continue;
      const [was, x, z] = [d.open, me.x, me.z], step = (dt / SWING) * (0.35 + 1.3 * Math.sin(Math.PI * Math.min(0.97, Math.max(0.03, d.open)))) * (d.slam && !d.goal ? 1.5 : tasks?.hurried(d) ? 2.6 : 1);
      d.open = d.goal > was ? Math.min(d.goal, was + step) : Math.max(d.goal, was - step);
      for (let i = 0; i < 4; i++) { bump(); collide(); }
      if (edge(d).far < BODY - 0.03) { d.open = was; me.x = d.slam ? x + d.out * dt * 2.5 : x; me.z = z; } else d.turn(d.open); // celle-là repousse
      if (d.slam && was && !d.open) noise('slam');
      if (was && !d.open) tasks?.banged(d, me);
    }
  };

  // --- Ce qu'on a devant soi : une porte, la chasse ou l'affiche ---
  /** Les deux mots de la porte aux chaussures : écrits au feutre sur le papier à lettres, en pixels comme lui. */
  const written = async (sheet: HTMLCanvasElement) => {
    const pen = sheet.getContext('2d')!, paper = new Image(), lines = sheet.nextElementSibling!.textContent!.trim().split('\n'); paper.src = letter;
    await Promise.all([paper.decode(), document.fonts.load('30px "Gochi Hand"')]); if (signal.aborted) return;
    const face = (size: number) => { pen.font = `${size}px "Gochi Hand"`; }; face(30);
    const size = Math.min(38, (30 * 192) / Math.max(...lines.map((l) => pen.measureText(l).width))), step = size * 1.12;
    face(size); pen.fillStyle = '#3a2fa0'; pen.textAlign = 'center'; pen.textBaseline = 'middle';
    pen.translate(120, 128); pen.rotate(-0.035); lines.forEach((l, i) => pen.fillText(l, i ? 3 : -2, (i - (lines.length - 1) / 2) * step)); pen.resetTransform();
    const ink = pen.getImageData(0, 0, 240, 360); for (let i = 3; i < ink.data.length; i += 4) ink.data[i] = ink.data[i] > 170 ? 255 : ink.data[i] > 80 ? 130 : 0; // des bords nets
    pen.putImageData(ink, 0, 0); pen.globalCompositeOperation = 'destination-over'; pen.drawImage(paper, 0, 0);
  };
  root.querySelectorAll<HTMLCanvasElement>('[data-letter]').forEach((sheet) => void written(sheet).catch(() => sheet.closest('.room-slip')?.classList.add('plain')));
  /** L'affiche, ou le papier de la chaîne, s'ouvre en grand. On ne marche plus, mais le son et le temps continuent. */
  let open = '';
  const read = (which: string) => {
    open = which;
    if (which === 'read') notice.seen = true; // elle ne brille plus
    reading = true; reader.hidden = false; root.classList.add('reading');
    keys.clear(); push.id = gaze.id = -1; push.a = push.b = 0; place();
    document.exitPointerLock?.();
    for (const s of sheets) { s.hidden = s.dataset.sheet !== which; if (!s.hidden) { s.scrollTop = 0; s.focus({ preventScroll: true }); } }
  };
  let asked = false; // la première lettre a été lue : on pense à chercher un tampon, une seule fois
  const shut = () => { reading = false; reader.hidden = true; root.classList.remove('reading'); if (open) favour?.closed(me, open); if (open === 'slip' && !asked) { asked = true; if (!stock?.pocket.tampon) { hinted = 'tampon'; told = 0; } } open = ''; };
  /** Le téléphone, une fois la ligne prise. On ne marche plus, le temps continue. */
  const mobile = $('phone');
  let hand: HeldPhone | undefined;
  // --- Les lignes : chacune prend dix secondes à la visite et trouble un peu plus la vue ; chaque verre d'eau en défait une ---
  /** `daze` : ce qu'il reste de vue trouble ; `level` : de 0 à 3 ; `haze` : ce qu'on voit, qui suit doucement ; `lost` : le temps pris par chaque ligne ; `owed` : la ligne du téléphone attend qu'il soit reposé ; `spin` : ce que la montre a encore à défiler. */
  let daze = 0, level = 0, haze = 0, owed = false, spin = 0; const lost: number[] = [];
  const tell = (by: number) => {
    spin = calm ? 0 : spin - by; clock.classList.remove('less', 'more'); void clock.offsetWidth; clock.classList.add(by < 0 ? 'less' : 'more');
  };
  const spend = () => { const take = Math.min(LINE, Math.max(0, left - FADE)); if (take < 0.5) return; lost.push(take); left -= take; tell(-take); };
  const blur = () => { level = Math.min(HAZE.length - 1, level + 1); daze = DAZE; };
  /** Depuis combien de secondes on voit trouble sans avoir bu : la ligne du téléphone, et la première du plateau seulement. -1 : on n'en parle pas. */
  let thirst = -1, served = false;
  const water = () => { thirst = -1; const back = lost.pop() ?? 0; if (back) { left += back; tell(back); } if (owed) owed = false; else level = Math.max(0, level - 1); if (!level) daze = 0; };
  /** Jouer : le jeu se charge, la salle se fige et les pistes passent derrière. « Put down » rend tout comme c'était. */
  const play = () => {
    const box = $('console'), shelve = () => { arcade?.close(); arcade = undefined; if (!gaming) return; gaming = false; box.hidden = true; last = performance.now(); found?.back(); shut(); music?.gain.setTargetAtTime(1, sound!.currentTime, 0.4); noise('paper'); if (!signal.aborted && matchMedia('(pointer: fine)').matches) lock(); };
    gaming = reading = true; root.classList.add('reading'); box.hidden = false; keys.clear(); push.id = gaze.id = -1; push.a = push.b = speed.ahead = speed.east = 0; place(); document.exitPointerLock?.();
    music?.gain.setTargetAtTime(0.16, sound!.currentTime, 0.4);
    void import('./arcade').then(({ openArcade }) => { if (gaming && !signal.aborted) arcade = openArcade({ box, words: config.console, calm, context: sound, out: master, done: shelve }); }).catch(shelve);
    signal.addEventListener('abort', () => { gaming = false; arcade?.close(); arcade = undefined; }, { once: true });
  };
  const pickUp = () => {
    if (!config.phone || !phone) return;
    hand ??= buildPhone({ words: config.phone.words, video: config.phone.video, next: config.phone.next, last: config.phone.last, keys: $('keys'), calm, sound: () => sound, out: () => master, done: () => putDown(), slipped: () => letGo(true) });
    reading = phone.held = true; mobile.hidden = false; root.classList.add('reading');
    keys.clear(); push.id = gaze.id = -1; push.a = push.b = speed.ahead = speed.east = 0; place();
    document.exitPointerLock?.(); hand.lift(!!phone.sunk);
  };
  /** On repose le téléphone sur l'étagère ; ou bien il échappe des mains et tombe dans la cuvette (room-build.ts), d'où l'on peut le reprendre. */
  const letGo = (slip: boolean) => { if (!hand?.held) return; if (owed) { owed = false; blur(); thirst = 0; } hand.drop(slip); if (slip) phone!.sunk = true; phone!.held = false; mobile.hidden = true; shut(); if (matchMedia('(pointer: fine)').matches) lock(); };
  const putDown = () => letGo(false);
  $('down').addEventListener('click', putDown, { signal });
  /** Avant de laisser partir, on demande : partir, rester, recommencer. À la porte du club (`atDoor`), on recule d'un pas pendant la question. */
  const ask = $('ask'), ways = [...ask.querySelectorAll('button')], stayer = ask.querySelector<HTMLButtonElement>('[data-stay]')!;
  let atDoor = false;
  const wonder = (door = false) => {
    atDoor = door; asking = reading = true; ask.hidden = false; root.classList.add('reading');
    keys.clear(); push.id = gaze.id = -1; push.a = push.b = speed.ahead = speed.east = 0; place();
    document.exitPointerLock?.(); stayer.focus({ preventScroll: true }); pick(ways, stayer);
  };
  const remain = () => { asking = false; ask.hidden = true; shut(); if (matchMedia('(pointer: fine)').matches) lock(); };
  stayer.addEventListener('click', remain, { signal });
  ask.querySelector('[data-exit]')!.addEventListener('click', () => { asking = false; ask.hidden = true; vanish(700); }, { signal });
  /** Recommencer : la page redevient neuve, le son déjà permis reste, et ce qui traîne par terre aussi. */
  ask.querySelector('[data-again]')!.addEventListener('click', () => {
    asking = false; ask.hidden = true;
    vanish(500, () => {
      if (signal.aborted) return;
      mess = { ash: favour?.ash ?? [], puddles: sick?.puddles ?? [], dropped: stock?.dropped ?? [], scraps: balloon?.scraps ?? [] }; handed = !!sound;
      for (const { audio, side } of voices.filter(Boolean)) { audio.pause(); side.disconnect(); }
      master?.disconnect(); music?.disconnect();
      again(root, fresh, sound && { sound, mix: mix!, voices, rush, chant });
    });
  }, { signal });
  reader.addEventListener('click', (e) => {
    if (sheets.some((s) => s.contains(e.target as Node))) return;
    shut();
    if (matchMedia('(pointer: fine)').matches) lock();
  }, { signal });
  /** On est dans la même cabine (ou devant le même urinoir), et pas derrière le mur du fond. */
  const within = (t: Bowl | Phone) => (me.x - t.front) * t.out < 0 && (me.x - t.x) * t.out > 0 && me.z > t.z0 && me.z < t.z1;
  type Thing = { word: keyof Config['words']; door?: Door; bowl?: Bowl; spot?: Spot };
  let facing: Thing | undefined;
  const barred = (d: Door) => !!d.hush && !!d.turn && !d.taken; // celle des cigarettes, jusqu'à la deuxième lettre
  const search = () => {
    let best = 0.72, note = false;
    facing = undefined;
    const aim = (x: number, z: number, found: Thing | undefined, lift = 0) => {
      const [dx, dz] = [x - me.x, z - me.z], far = Math.hypot(dx, dz), ahead = far < 0.05 ? 1 : (dx * Math.sin(me.turn) + dz * Math.cos(me.turn)) / far;
      if (far < REACH && ahead - far * 0.06 > 0.72 && ahead - far * 0.06 + lift > best) { best = ahead - far * 0.06 + lift; facing = found; }
    };
    if (!away && me.x > SECRET.x && me.z > SECRET.z - 0.8 && !passing) aim(SECRET.x, SECRET.z, { word: strain < 0.08 ? 'force' : strain < 0.42 ? 'again' : strain < 0.72 ? 'harder' : 'almost' });
    if (!away) for (const d of doors) {
      if (d.flat) { if (d.turn && !hell?.level) { const a = (d.open * Math.PI) / 2, found = { word: d.goal > 0.5 ? 'close' : 'open', door: d } as const; aim(d.x + d.width / 2, d.z, found); aim(d.x + (Math.cos(a) * d.width) / 2, d.z + (Math.sin(a) * d.width) / 2, found); } continue; }
      if (d.mute && me.x < d.x) aim(d.x, d.mid, undefined, 0.05);
      if (tasks?.shut(d, me) || (!d.turn && !d.taken) || (d.slam && d.open) || (d.hush && !barred(d))) continue; // une porte verrouillée ne dit rien
      if ((me.x - d.x) * d.out < 0 && (!d.turn || me.z < d.z0 || me.z > d.z1)) continue; // pas à travers les cloisons
      const found = { word: tasks?.holds(d) || barred(d) ? 'locked' : d.later ? 'later' : d.wait ? 'locked' : d.goal ? 'close' : 'open', door: d } as const, a = (d.open * Math.PI) / 2;
      aim(d.x, d.mid, found);
      if (d.turn) aim(d.x + (d.out * Math.sin(a) * d.width) / 2, d.z + (d.along * Math.cos(a) * d.width) / 2, found);
    }
    if (!away) for (const bowl of bowls) if (!bowl.shy && !running.some((r) => r.bowl === bowl) && within(bowl)) aim(bowl.x - bowl.out * 0.3, bowl.z, { word: 'flush', bowl });
    if (!away && phone && !phone.gone && within(phone)) aim(phone.x, phone.z, { word: 'take' });
    if (!away && config.phone && phone?.free && !phone.held && !phone.grip && within(phone)) aim(phone.x, phone.z, { word: 'pick' }, 0.1);
    if (away && !passing) for (const spot of beyond!.flood.spots()) aim(spot.x, spot.z, { word: spot.word, spot });
    if (!away && me.z < NOTICE.z) aim(NOTICE.x, NOTICE.z, { word: 'read' });
    if (!away && config.flyer && me.z < ROW.from) aim(FLYER.x, FLYER.z, { word: 'look' });
    if (!away && me.x < BLOCK.left && me.z < NOTE.z) { // regardé bien en face, il passe devant la porte au portrait et le majordome
      const at = me.x + Math.tan(me.turn) * (NOTE.z - me.z), faced = Math.cos(me.turn) > 0.2 && Math.abs(at - NOTE.x) < NOTE.width / 2 + 0.07;
      note = faced;
    }
    if (!away && tasks) for (const spot of [...tasks.spots(me), ...(altar?.spots(me) ?? [])]) aim(spot.x, spot.z, { word: spot.word, spot }, 0.15); // une tâche passe devant la porte où elle se trouve
    if (!away) for (const spot of [...(drink?.spots(me) ?? []), ...(favour?.spots(me) ?? []), ...(keyring?.spots(me) ?? []), ...(drive?.spots(me) ?? []), ...(butler?.spots(me) ?? []), ...(stock?.spots(me) ?? []), ...(club?.spots(me) ?? []), ...(hell?.level ? [] : found?.spots(me) ?? []), ...bench.spots(me)]) aim(spot.x, spot.z, { word: spot.word, spot }, 0.15);
    if (!away && !tasks?.still) for (const spot of sick?.spots(me, [...bowls, ...dry].filter((b) => !running.some((r) => r.bowl === b) && within(b))) ?? []) aim(spot.x, spot.z, { word: spot.word, spot }, spot.word === 'puke' ? 0.35 : 0.04); // malade, la cuvette d'abord
    if (!away && !tasks?.still && !(level > 0 && daze > 1)) for (const spot of balloon?.spots(me) ?? []) aim(spot.x, spot.z, { word: spot.word, spot }, 0.18); // la vue trouble, on boit d'abord
    if (!away && !tasks?.still && !bench.still) for (const spot of papers?.spots(me) ?? []) if (!club?.wet || Math.hypot(spot.x - DRYER.x, spot.z - DRYER.z) > 0.4) aim(spot.x, spot.z, { word: spot.word, spot }, 0.25); // un autocollant regardé passe devant l'urinoir qui le porte
    if (!away && me.x < BLOCK.left && me.z < NOTE.z) aim(NOTE.x, NOTE.z, { word: 'note' }, note ? 0.4 : 0);
    if (bench.still && !['up', 'drink'].includes((facing as Thing | undefined)?.word ?? '')) facing = undefined;
    if (balloon?.held && !away) facing = { word: 'throw', spot: { word: 'throw', x: me.x, z: me.z, act: () => balloon!.throw(me, bench.low) } };
    if (tasks?.still || altar?.busy) facing = (facing as Thing | undefined)?.spot ? facing : undefined;
    if (drink?.busy || finale?.busy || favour?.still || favour?.busy || keyring?.busy || butler?.busy || papers?.still || club?.busy || sick?.busy || balloon?.still) facing = undefined;
    const now = facing as Thing | undefined, word = now ? config.words[now.word] : '';
    act.classList.toggle('on', !!word);
    if (word && act.textContent !== word) { act.textContent = word; act.classList.toggle('dim', now!.word === 'locked'); }
  };
  const refuse = () => { act.classList.remove('no'); void act.offsetWidth; act.classList.add('no'); };
  /** Un mot qu'on peut toucher pour de bon. */
  const useful = () => !!facing && act.classList.contains('on') && !['locked', 'later'].includes(facing.word);
  const touch = () => {
    if (!playing || reading || passing || !facing) return;
    if (useful()) lesson?.tapped();
    if (['force', 'again', 'harder', 'almost'].includes(facing.word)) return force();
    if (facing.spot) facing.spot.act();
    else if (facing.word === 'flush') { pull(facing.bowl!); tasks?.flushed(facing.bowl!); }
    else if (facing.word === 'take') { phone!.gone = true; owed = true; spend(); }
    else if (facing.word === 'pick') pickUp();
    else if (facing.word === 'read' || facing.word === 'look' || facing.word === 'note') read(facing.word);
    else if (facing.word === 'later' || tasks?.holds(facing.door!) || (facing.door && barred(facing.door))) { refuse(); noise('rattle'); }
    else if (facing.door?.turn && !facing.door.taken) facing.door.goal = facing.door.goal > (facing.door.flat ? 0.5 : 0) ? 0 : facing.door.slam ? 3 / 4 : 1; // celle du baiser ne s'ouvre qu'aux trois quarts
  };
  act.addEventListener('click', () => { act.blur(); touch(); }, { signal });
  /** Au moins ce temps en Enfer, en secondes, même quand la quête finit tard. */
  const HELL = 60; let embers = 0.6;
  const speed = { ahead: 0, east: 0 };
  // --- La porte secrète. Chaque coup la fait céder un peu ; dès qu'on s'arrête, elle se referme. Là-bas, le temps de la pièce s'arrête. ---
  let notice = { seen: false }, secret = { give: 0, jolt: 0 }, strain = 0, since = 9;
  // L'autre pièce n'est chargée qu'au premier coup. On y reste le temps de son extrait sonore.
  let beyond: ReturnType<typeof buildBeyond> | undefined, matter: HTMLImageElement | undefined, trailer: { audio: HTMLAudioElement; gain: GainNode } | undefined, stay = 0, coming: Promise<void> | undefined;
  const soak = buildSoak((what, much) => noise(what, much)); scene.add(soak.group);
  const summon = () => coming ??= (async () => {
    const view = Object.assign(new Image(), { src: config.beyond.image });
    if (config.beyond.audio && sound) {
      const audio = Object.assign(new Audio(config.beyond.audio), { preload: 'auto' }), gain = sound.createGain();
      gain.gain.value = 0; muffle = new BiquadFilterNode(sound, { type: 'lowpass', frequency: 20000, Q: 0.5 }); sound.createMediaElementSource(audio).connect(gain).connect(muffle).connect(music!); trailer = { audio, gain };
    }
    await view.decode(); matter = view;
  })().catch(() => { coming = undefined; });
  /** Fait jouer ce qui s'entend ici, et met le reste en pause. */
  const sing = () => {
    const play = (audio: HTMLAudioElement) => void audio.play().catch(() => addEventListener('pointerup', sing, { once: true, signal }));
    for (const { audio } of voices.filter(Boolean)) if (document.hidden || away || over) audio.pause(); else play(audio);
    if (memory?.on) { if (document.hidden || away || over) memory.audio.pause(); else play(memory.audio); }
    if (trailer && away) { if (document.hidden || over) trailer.audio.pause(); else play(trailer.audio); }
  };
  // --- La garde : les quatre pistes passent avant tout le reste. Une piste en pause, bloquée ou figée repart, calée sur les autres. ---
  const watch = [0, 1, 2, 3].map(() => ({ at: -1, stuck: 0, full: 0, dry: 0 })); let beat = -1;
  /** Relance ce qui s'est tu. `touch` : dans un geste du visiteur, ce que l'iPhone exige parfois. */
  const revive = (touch = false) => {
    if (!sound || !playing || over || document.hidden) return;
    if (sound.state !== 'running') { beat = -1; void sound.resume().catch(() => {}); if (!touch) return; } // un appel, Siri, une autre application
    else if (!touch) { // il se dit en marche, mais son horloge est arrêtée
      if (sound.currentTime === beat) { const resume = () => void sound!.resume().catch(() => {}); void sound.suspend().then(resume, resume); }
      beat = sound.currentTime;
    }
    if (passing) return;
    if (away) { if (trailer?.audio.paused && !trailer.audio.ended) void trailer.audio.play().catch(() => {}); return; }
    if (memory?.on) { if (memory.audio.error) { memory.audio.load(); } if (memory.audio.paused) void memory.audio.play().catch(() => {}); }
    const guide = voices.find((v, i) => v && !v.audio.paused && !watch[i].stuck && watch[i].at >= 0)?.audio;
    voices.forEach(({ audio }, i) => {
      const w = watch[i], quiet = audio.paused || audio.ended, was = w.stuck;
      const join = () => { const gap = guide && guide !== audio ? Math.abs(guide.currentTime - audio.currentTime) : 0; if (gap > 0.15 && gap < audio.duration - 1) audio.currentTime = guide!.currentTime; };
      if (!touch) {
        const full = audio.buffered.length ? audio.buffered.end(audio.buffered.length - 1) : 0;
        w.stuck = !quiet && audio.currentTime !== w.at ? 0 : w.stuck + 1; w.dry = w.stuck && full === w.full ? w.dry + 1 : 0; w.at = audio.currentTime; w.full = full;
        if (was > 1 && !w.stuck) join(); // elle repart : de nouveau avec les autres
      }
      if (audio.error || w.dry >= 8) { // le fichier s'est coupé en route : plus rien n'arrive
        const back = audio.currentTime; w.dry = 0; audio.load();
        audio.addEventListener('loadedmetadata', () => { audio.currentTime = guide?.currentTime ?? back; void audio.play().catch(() => {}); }, { once: true, signal });
      } else if (quiet) { join(); void audio.play().catch(() => {}); }
    });
  };
  // --- La clé USB (room-drive.ts) : son morceau prend la place de la piste 1, mais s'entend dans toute la salle : il n'est pas tenu à sa zone. La piste 1 continue sans bruit ; elle revient si le morceau ne vient pas. ---
  let memory: { audio: HTMLAudioElement; gain: GainNode; space: GainNode; side: StereoPannerNode; on: boolean; mute: number } | undefined;
  const load = () => {
    if (memory || !sound || !config.drive || !voices[0]) return;
    const audio = Object.assign(new Audio(config.drive), { preload: 'auto' }), gain = new GainNode(sound, { gain: 0 }), space = new GainNode(sound, { gain: 0 }), side = sound.createStereoPanner();
    audio.addEventListener('ended', () => { audio.currentTime = 0; if (!over && !away && !document.hidden) void audio.play().catch(() => {}); }, { signal }); // trop court : il reprend
    sound.createMediaElementSource(audio).connect(gain).connect(space).connect(side).connect(music!); memory = { audio, gain, space, side, on: false, mute: 9 };
  };
  /** `begun` : le morceau a déjà joué, il reprend où il en était ; `resting` : l'attente avant sa pause. */
  let begun = false, resting: ReturnType<typeof setTimeout> | undefined;
  /** On retire la clé : son morceau s'efface, la piste 1 revient. */
  const silence = () => {
    if (!memory || !sound) return; const m = memory;
    m.on = false; m.mute = 9; if (drive) drive.sounding = false;
    m.gain.gain.setTargetAtTime(0, sound.currentTime, 0.25); voices[0].own.gain.setTargetAtTime(1, sound.currentTime, 0.35);
    clearTimeout(resting); resting = setTimeout(() => { if (!m.on) m.audio.pause(); }, 1800);
  };
  const whisper = (dt: number) => {
    if (!memory?.on || !sound || !drive) return;
    const { audio, gain } = memory, ready = !audio.paused && !audio.seeking && audio.readyState > 2, now = sound.currentTime; if (away || passing) return;
    memory.mute = ready ? 0 : memory.mute + dt; drive.sounding = ready;
    gain.gain.setTargetAtTime(ready && !(audio.duration - audio.currentTime < 1.6) ? MEMORY : 0, now, 0.35); voices[0].own.gain.setTargetAtTime(memory.mute < 3 ? 0 : 1, now, 0.35);
  };
  const keeper = setInterval(() => revive(), 700);
  for (const name of ['pointerup', 'keydown'] as const) addEventListener(name, () => { if (sound && (sound.state !== 'running' || voices.some((v) => v?.audio.paused) || (memory?.on && memory.audio.paused && !away))) revive(true); }, { signal });
  const pass = () => {
    passing = true; black.style.transitionDuration = '450ms'; black.classList.add('on');
    if (away) trailer?.gain.gain.setTargetAtTime(0, sound!.currentTime, 0.15);
    else if (trailer) { trailer.gain.gain.cancelScheduledValues(0); trailer.gain.gain.value = 0; void trailer.audio.play().catch(() => {}); } // lancé dans le geste, sinon l'iPhone refuse
    setTimeout(async () => {
      if (!away) { await summon(); if (matter && !beyond) { beyond = buildBeyond(matter); beyond.flood.noise = (what, much) => noise(what, much); } } // construite dans le noir : rien ne saccade
      if (over || signal.aborted) return;
      const soaked = away && beyond!.flood.level > 0.6; beyond?.flood.reset();
      away = !away && !!beyond; strain = secret.give = secret.jolt = 0;
      Object.assign(me, away ? ARRIVAL : { x: SECRET.x + 0.45, z: SECRET.z, turn: Math.PI / 2 }, { tilt: 0 }); if (soaked) soak.begin(me);
      speed.ahead = speed.east = 0; keys.clear(); push.id = gaze.id = -1; push.a = push.b = 0; place();
      hear(true); root.classList.toggle('beyond', away);
      eye.near = away ? 0.12 : 0.05; fit();
      if (away) {
        mix?.fade.gain.setTargetAtTime(1, sound!.currentTime, 0.1); // même si l'on part dans les dernières secondes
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
    const pace = PACE * (away ? beyond!.flood.pace : 1);
    speed.ahead += (ahead * pace - speed.ahead) * ease; speed.east += (east * pace - speed.east) * ease;
    if (pace < 1) { const slow = Math.min(1, (PACE * pace) / (Math.hypot(speed.ahead, speed.east) || 1)); speed.ahead *= slow; speed.east *= slow; }
    const [s, c] = [Math.sin(me.turn), Math.cos(me.turn)], [x, z] = [me.x, me.z];
    for (let i = 0; i < 2; i++) { me.x += ((s * speed.ahead + c * speed.east) * dt) / 2; me.z += ((c * speed.ahead - s * speed.east) * dt) / 2; collide(); bump(); collide(); }
    const gone = Math.hypot(me.x - x, me.z - z);
    me.step += gone;
    // passer une porte vers l'extérieur, c'est partir
    const outward = c * speed.ahead - s * speed.east;
    if (!away && Math.abs(me.x - CLUB.x) < CLUB.width / 2 && outward < -0.3 && me.z < BODY + 0.05) wonder(true);
    lesson?.walked(gone);
  };

  // --- Le temps ---
  let last = 0;
  /** Où l'on en est de la visite, ramené aux 59 secondes de l'extrait. */
  const age = () => 59 * (1 - Math.max(0, stay) / (trailer?.audio.duration || 60));
  // --- À gauche : trois objets, un par chose à faire. Rien avant la première ; puis ils ne se montrent qu'un moment, à chaque pas (`met` compte : la porte de la personne de dos, ouverte puis refermée). Sous la montre : ce qu'on a en poche. ---
  const items = $('items'), quest = $('quest'), said = quest.querySelector('span')!, drawn = [...quest.querySelectorAll('svg'), ...items.querySelectorAll('svg')], many = items.querySelector('b')!;
  let stage = '000', shown = -1.5; // où en est la quête, et combien de temps elle se montre encore
  /** Juste sous la montre, chacun sa couleur, le temps qu'il dure : la vue trouble, et ce qu'on tient avant de vomir. */
  const spells = $('spells'), [dazed, ill] = [...spells.querySelectorAll('span')].map((is) => ({ is, says: is.querySelector('b')! }));
  const ticks = () => {
    const seen = !away && !passing && !reading && !hand?.held && !finale?.busy; let any = false;
    for (const [{ is, says }, s] of [[dazed, level ? daze : 0], [ill, sick?.left ?? 0]] as const) {
      const on = seen && s > 0; any ||= on; is.classList.toggle('on', on);
      const text = `${Math.ceil(s)}`; if (on && says.textContent !== text) says.textContent = text;
    }
    spells.classList.toggle('on', any); items.classList.toggle('low', any);
  };
  const tally = (dt: number) => {
    ticks(); if (!tasks) return;
    const { seat, candles, phone: opened, met } = tasks.quest, all = [seat, candles, opened], n = all.filter(Boolean).length, rubbers = stock?.pocket.condom ?? 0, carried = [!!drive?.carried, !!keyring?.carried, rubbers > 0, !!stock?.pocket.tampon];
    items.classList.toggle('on', carried.some(Boolean) && !away && !reading); const now = [seat, candles ? 2 : met, opened].map(Number).join('');
    if (now !== stage) { stage = now; shown = seat && opened && !candles ? 8 : 5; } else if (!away && !reading && !hand?.held) shown = Math.max(-1.5, shown - dt); // montrée quand elle avance, un peu plus quand il ne reste que les bougies
    quest.classList.toggle('on', shown > 0 && !finale?.over && !away && !reading && !hand?.held);
    all.forEach((is, i) => drawn[i].classList.toggle('on', is));
    drawn[1].classList.toggle('half', met && !candles); carried.forEach((is, i) => drawn[3 + i]?.classList.toggle('on', is)); items.classList.toggle('keyed', carried[1]); const count = rubbers ? `${rubbers}` : ''; if (many.textContent !== count) many.textContent = count; drawn[1].classList.toggle('call', seat && opened && !candles); // commencée ; puis elle appelle
    root.classList.toggle('show', !!finale?.busy && finale.time > 1.2);
    const text = n && !finale?.over ? `${n} / 3` : '';
    if (said.textContent !== text) said.textContent = text;
  };
  // --- En haut à gauche : les autocollants d'une même série, quand on vient d'en décoller un. ---
  const peels = $('peels'), heard = peels.querySelector('span')!, slots = peels.querySelector('div')!;
  let showing = 0;
  const landed = (looks: Look[], of: number) => {
    const set = family(looks[0]), full = looks.length === of;
    slots.replaceChildren(...Array.from({ length: of }, (_, i) => { const slot = document.createElement('i'); slot.className = looks[i] ? `${looks[i]} got${i === looks.length - 1 ? ' new' : ''}` : set === 'kiosk' ? 'red' : set; return slot; }));
    peels.classList.toggle('full', full); heard.textContent = `${config.peels[set]}, ${looks.length} / ${of}`; showing = full ? 5 : 4;
    if (full) setTimeout(() => { if (!signal.aborted) noise(set === 'suso' && chant ? 'suso' : 'shine'); }, 700);
  };
  /** Derrière une porte qui ne s'ouvre pas, ou chez le couple : une chasse, un verrou, une toux, tout bas. Tirés avec la partie ; ils attendent si l'on est occupé. */
  const neighbours = (dt: number) => {
    played += dt; const next = luck?.sounds[0];
    if (!next || played < next.at || reading || hand?.held || bench.still || favour?.still || tasks?.still || sick?.busy || lesson?.waiting || memory?.on || hell?.level || (finale && finale.time >= 0)) return;
    luck!.sounds.shift(); const shuts = doors.filter((d) => d.ajar && !d.taken), d = next.door < 3 ? shuts[next.door % shuts.length] : doors.find((o) => o.x === ROW.left && Math.abs(o.mid - (ROW.from + (ROW.kiss + 0.5) * 0.95)) < 0.1); if (!d) return;
    const [dx, dz] = [d.x - me.x, d.mid - me.z], far = Math.hypot(dx, dz);
    if (next.what === 'flush') pull({ faint: true, x: d.x - d.out * 0.8, z: d.mid, z0: d.z0, z1: d.z1, out: d.out, front: d.x, swirl: () => {} });
    else noise(next.what, 0.55 / (1 + far * 0.22), Math.sin(Math.atan2(dx, dz) - me.turn) * Math.min(1, far / 1.2) * 0.7);
  };
  const count = () => {
    const now = performance.now(), dt = (now - last) / 1000;
    last = now;
    if (!playing || document.hidden || gaming) return 0; // la console à la main, le temps s'arrête
    if (!away && !passing && !finale?.busy && !favour?.still && !tasks?.drinking && !lesson?.waiting) left -= dt; // les cinq minutes attendent pendant la visite, et pendant qu'on boit
    if (away && !passing) { stay -= dt; const flood = beyond!.flood; if (flood.time < 0 ? stay <= 0 : flood.over) pass(); } // la salle qui se remplit va jusqu'au bout
    if (finale?.busy) { daze = level = 0; owed = false; } // on y voit clair d'un coup
    else if (!hand?.held && daze > 0) { daze = Math.max(0, daze - dt); if (!daze) level = 0; }
    haze += (HAZE[level] * Math.min(1, daze / 10) - haze) * (1 - Math.exp(-dt * (finale?.busy ? 6 : 1.4))); // jamais de saut : elle glisse d'un niveau à l'autre
    spin = Math.sign(spin) * Math.max(0, Math.abs(spin) - dt * Math.max(4, Math.abs(spin) * 3));
    const s = Math.max(0, Math.ceil(away ? stay : left + spin)), text = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
    if (clock.textContent !== text) clock.textContent = text;
    const rest = away ? beyond!.dusk(age()) : Math.max(0, Math.min(1, left / FADE));
    print.uniforms.light.value = (rest * glow * (away ? 1 : (finale?.dim ?? 1) * (favour?.light ?? 1) * tired.glow * bench.light * (calm ? 1 - 0.4 * bench.lid : 1))) ** 1.6;
    tally(dt); if (!away && !passing) neighbours(dt);
    if (!away && !passing && left < FADE && mix) mix.fade.gain.setTargetAtTime(rest, sound!.currentTime, 0.1);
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
  const smoke = buildSmoke(); smoke.noise = (what, loud) => noise(what, loud); void ready.then(() => { if (favour) { favour.smoke = smoke.begin; favour.lit = () => smoke.on; smoke.fallen = favour.fallen; favour.clear = (x, z) => clear(me, { x, z }, 0.05); // ni dans un mur, ni de l'autre côté d'une cloison ou d'une porte fermée
  } });
  const tip = $('tip'); let told = -1, tasted = false, hinted: keyof Config['hints'] = 'key'; // qu'il faut une clé, quand on essaie la porte au portrait ; ou qu'il faudrait boire, après dix secondes de vue trouble
  let glow = 0.4; // la pénombre de l'écran titre, puis la lumière monte
  const opened = performance.now();
  const draw = () => {
    frame = requestAnimationFrame(draw);
    const dt = count();
    if (gaming) return;
    if (!playing && !over) { // écran titre : on regarde la salle, à peine en mouvement
      const t = calm ? 0 : (performance.now() - opened) / 1000;
      Object.assign(me, { x: START.x + Math.sin(t * 0.21) * 0.12, z: START.z + 0.4 * (1 - Math.cos(t * 0.16)), turn: Math.sin(t * 0.13) * 0.2, tilt: 0 });
      print.uniforms.light.value = glow ** 1.6;
    }
    if (playing) {
      glow = Math.min(1, glow + dt * 0.6);
      const step = Math.min(dt, 0.1), moving = Math.hypot(push.a, push.b) > 0.35 || Object.values(KEYS).slice(0, 4).some(held) || held(['ArrowUp', 'ArrowDown']) > 0;
      if (!away) tasks?.live(step, me, moving, !reading && !passing, calm);
      if (asking) { if (atDoor) me.z += (BODY + 0.4 - me.z) * (1 - Math.exp(-step * 4)); }
      else if (!passing && !tasks?.still && !altar?.still && !drink?.busy && !finale?.busy && !favour?.still && !favour?.busy && !keyring?.busy && !butler?.busy && !papers?.still && !club?.busy && !sick?.busy && !balloon?.still && !bench.still) walk(step);
      else if (bench.on) { me.turn += (held(KEYS.turnEast) - held(KEYS.turnWest)) * 1.7 * step; speed.ahead = speed.east = 0; }
      if (papers && !away && !passing) { if (papers.still) speed.ahead = speed.east = 0; papers.live(step, me, calm); }
      if (papers?.busy) showing = 0; else if (!reading) showing = Math.max(0, showing - step);
      if (shown > -1.5) peels.classList.add('under'); else if (!showing) peels.classList.remove('under');
      peels.classList.toggle('on', showing > 0 && !reading && !away && !passing && !finale?.busy);
      if (favour && !away && !passing) { if (favour.still) speed.ahead = speed.east = 0; favour.live(performance.now() / 1000, step, me, calm); }
      if (drive && !away && !passing) drive.live(step, me, EYE, calm);
      whisper(step);
      if (keyring && !away && !passing && !finale?.busy) { if (keyring.busy) speed.ahead = speed.east = 0; keyring.live(step, me, EYE, calm); }
      if (butler && !away && !passing) butler.live(step, me, !!finale?.busy || !!hell?.level, calm);
      if (!away) { soak.live(step, me); hell?.live(step, me, calm); }
      yieldTo(Math.min(dt, 0.1));
      swing(Math.min(dt, 0.1));
      if (!away && !passing) {
        const view = me.turn + me.tilt * 2, stir = moving || reading || !!club?.busy || !!sick?.busy || !!balloon?.held || Math.abs(view - glance) > 0.002; if (finale?.busy) { bench.rise(me); balloon?.lose(); sick?.cure(); }
        bench.live(step, me, stir, moving && !reading, calm); glance = me.turn + me.tilt * 2;
        if (club?.busy || sick?.busy || balloon?.still) speed.ahead = speed.east = 0;
        if (sick) { // tant que quelque chose nous retient, on tient bon
          const held = reading || asking || !!hand?.held || !!tasks?.still || !!drink?.busy || !!favour?.still || !!favour?.busy || !!keyring?.busy || !!butler?.busy || !!papers?.still || !!altar?.still || !!altar?.busy || !!club?.busy || !!balloon?.still || bench.lid > 0.2;
          weigh(step); if (sick.live(step, me, bench.low, held, bench.still, calm)) bench.rise(me); if (sick.state.t >= 0 && balloon?.held) balloon.lose();
        }
        club?.live(performance.now() / 1000, step, me, bench.low, (tasks?.rinsing ?? -1) > 1, moving && !reading, calm); balloon?.live(step, me, bench.low, !!hand?.held, calm);
      }
      root.classList.toggle('doze', bench.lid > 0.55 && !reading);
      if (finale && !away) { if (tasks?.quest.candles && finale.time < 0) finale.begin(me); if (finale.busy) { speed.ahead = speed.east = 0; finale.live(step, me, calm); if (hell) { hell.level = finale.hell; hell.dusk(finale.gloom, finale.fire, finale.burn); } if (maxhete) { maxhete.wake = finale.wake; maxhete.glow = finale.hell; } } }
      if (maxhete && !away && !passing) maxhete.live(step, me, calm);
      if (hell?.level && !away) { embers -= step; if (embers <= 0) { embers = 2.55; noise('crackle', hell.level); } }
      hear(); search();
      for (const r of [...running]) { r.time += dt; const over = r.time >= r.length; if (over) running.splice(running.indexOf(r), 1); if (r.time > 0) r.bowl.swirl(over ? 1 : r.time / r.length, r.time); }
    }
    eye.position.set(me.x, EYE + (away ? STEP : (finale?.lift ?? 0) - (tasks?.sit.low ?? 0) - (favour?.low ?? 0) - (papers?.low ?? 0) - bench.low - bench.nod * 0.3 - (club?.low ?? 0) - (sick?.low ?? 0)) + (calm ? 0 : Math.sin(me.step * 4.4) * 0.022), -me.z);
    { const tense = away || calm ? 0 : (tasks?.sit.tense ?? 0); eye.rotation.set(me.tilt - tense * 0.07 - (calm ? 0 : bench.nod), -me.turn, tense * 0.012 * Math.sin(performance.now() / 28) + (away ? 0 : (finale?.roll ?? 0) + (calm ? 0 : (sick?.queasy ?? 0) * 0.05 * Math.sin(performance.now() / 830)))); } // on pousse
    if (phone && hand) { phone.view = { eye: eye.position.y, fov: eye.fov, ...hand.frame(small.width, small.height) }; phone.hidden = hand.held && hand.cover >= 1; }
    if (away) { const { flood, head } = beyond!, swim = !passing && flood.under > 0.5; if (swim) flood.drift(me, Math.min(dt, 0.1), calm);
      const k = calm || gaze.id >= 0 ? 0 : (1 - Math.exp(-Math.min(dt, 0.1) * 0.9)) * flood.under; // dessous, on lève doucement les yeux vers elle
      if (k) { const [dx, dz] = [head.x - me.x, head.z - me.z], d = Math.atan2(dx, dz) - me.turn; me.turn += Math.atan2(Math.sin(d), Math.cos(d)) * k; me.tilt += (Math.atan2(head.y - eye.position.y, Math.hypot(dx, dz)) - me.tilt) * k; }
      beyond!.live(performance.now() / 1000, calm, me, age(), passing ? 0 : Math.min(dt, 0.1), eye.position.y); } else live?.(performance.now() / 1000, dt, me, calm);
    mirror.visible = me.z < BLOCK.from;
    print.uniforms.steps.value = away ? 46 : 22; // plus de nuances dans le noir
    { // la vue trouble
      const now = performance.now() / 1000, wet = away ? 0.4 * beyond!.flood.under : 0.8 * soak.veil, dozy = calm || away ? 0 : bench.blur * 1.15, seen = Math.max(wet, dozy, away ? 0 : (sick?.queasy ?? 0) * (calm ? 0.12 : 0.2 + 0.1 * Math.sin(now * 1.3)), away || hand?.held || haze < 0.004 ? 0 : haze * (calm ? 0.7 : 0.88 + 0.12 * Math.sin(now * 0.9)));
      print.uniforms.haze.value = seen; print.uniforms.time.value = calm || seen === dozy ? -1 : now % 3600; print.uniforms.lid.value = calm || away ? 0 : bench.lid; print.uniforms.dot.value.set(1 / small.width, 1 / small.height);
      print.uniforms.drift.value.set(calm ? 0 : Math.sin(now * 0.55) * 3 * (seen === dozy ? 0 : seen), calm ? 0 : Math.sin(now * 0.37 + 1) * 1.1 * (seen === dozy ? 0 : seen));
    }
    const broad = (innerWidth > innerHeight ? 68 : 84) + (away ? 0 : (finale?.wide ?? 0) - (favour?.tight ?? 0)); if (eye.fov !== broad) { eye.fov = broad; eye.updateProjectionMatrix(); }
    if (hell) (scene.background as Color).set(hell.level > 0.5 ? '#160303' : finale?.gloom ? '#000000' : '#0b1f15');
    if (finale) { fog.near = finale.near - 0.7; fog.far = finale.near + 0.5; }
    renderer.setRenderTarget(small); renderer.render(away ? beyond!.scene : scene, eye);
    if (!away && finale?.dark) { // le noir de la fin : la salle s'éteint
      night.material.opacity = finale.dark * 0.99;
      renderer.autoClear = false; renderer.render(shade, flat);
      renderer.autoClear = true;
    }
    hand?.live(Math.min(dt, 0.1), phone!.grip >= 1); hand?.render(renderer, small.width, small.height);
      if (!level) thirst = -1; else if (thirst >= 0 && !reading && !away && !tasks?.drinking) { thirst += dt; if (thirst > THIRST && told < 0) { hinted = 'water'; told = 0; thirst = -1; } }
      if (!tasted && drink?.finished && told < 0 && !reading && !away) { tasted = true; hinted = 'taste'; told = 0; } // la dernière gorgée d'espresso martini
      if (told >= 0 && !reading) told = (hinted === 'water' ? !level : hinted === 'key' ? !!keyring?.taken : hinted === 'tampon' ? !!stock?.pocket.tampon : hinted === 'plug' && (drive?.state.where === 'speaker' || told > 5)) || (hinted === 'sick' && told > 5) || told > 7 ? -1 : told + dt;
      if (told > 0) { const text = config.hints[hinted]; if (tip.textContent !== text) tip.textContent = text; }
      tip.classList.toggle('off', !(told > 0.3 && told < (hinted === 'plug' || hinted === 'sick' ? 4.8 : 6.5)) || !!finale?.busy || away);
      if (playing && lesson) { if (reading || away) lesson.skip(); lesson.live(Math.min(dt, 0.1), useful(), reading || passing || away || !!finale?.busy); }
      smoke.live(Math.min(dt, 0.1), me, small.width / small.height, eye.fov, reading || !!finale?.busy || !!favour?.still || !!altar?.busy || away, !!drink?.busy || !!hand?.held || !!tasks?.gulping, away ? 0.8 : (favour?.light ?? 1) * (1 - 0.85 * (finale?.dark ?? 0)), calm); smoke.render(renderer, flat);
    renderer.setRenderTarget(null); renderer.render(screen, flat);
  };

  const yes = root.querySelector<HTMLButtonElement>('[data-yes]')!;
  const begin = () => {
    if (playing || over) return;
    listen(); hear(true);
    gate.inert = true; if (kept) gate.hidden = true; else { gate.classList.add('gone'); setTimeout(() => { gate.hidden = true; }, 650); }
    for (const el of [clock, leave, hint, tip, act, items, quest, spells]) el.hidden = false;
    pad.hidden = !matchMedia('(any-pointer: coarse)').matches;
    if (matchMedia('(pointer: fine)').matches) lock();
    last = performance.now(); playing = true;
  };
  yes.addEventListener('click', begin, { signal });
  const choices = [yes, root.querySelector<HTMLButtonElement>('[data-no]')!];
  if (kept) { gate.hidden = true; black.style.transitionDuration = '0ms'; black.classList.add('on'); }
  for (const all of [choices, ways]) for (const b of all) { b.addEventListener('focus', () => pick(all, b), { signal }); b.addEventListener('pointerenter', () => { if (!b.disabled) b.focus({ preventScroll: true }); }, { signal }); }
  gate.addEventListener('keydown', (e) => {
    if (!['ArrowUp', 'ArrowDown', 'KeyW', 'KeyS'].includes(e.code)) return;
    e.preventDefault(); other(choices, e);
  }, { signal });
  void ready.then(() => { if (signal.aborted) return; if (kept) { begin(); draw(); requestAnimationFrame(() => { void black.offsetWidth; black.style.transitionDuration = '900ms'; black.classList.remove('on'); }); return; } yes.disabled = false; yes.focus({ preventScroll: true }); pick(choices, yes); draw(); }).catch(() => { if (signal.aborted) return; gate.querySelector('[data-text]')!.textContent = config.error; yes.hidden = true; }); // l'image n'est pas venue : on le dit, plutôt que de charger sans fin

  signal.addEventListener('abort', () => {
    hell?.end(); memory?.side.disconnect(); cancelAnimationFrame(frame); clearInterval(guard); clearInterval(keeper);
    document.exitPointerLock?.();
    for (const { audio } of [...(handed ? [] : voices.filter(Boolean)), ...(trailer ? [trailer] : []), ...(memory ? [memory] : [])]) { audio.pause(); audio.removeAttribute('src'); audio.load(); }
    hand?.close();
    if (!handed) void sound?.close();
    renderer.dispose(); renderer.forceContextLoss();
  });
  (window as { __room?: unknown }).__room = import.meta.env.PUBLIC_ROOM_TEST ? { get found() { return found; }, get arcade() { return arcade; }, get gaming() { return gaming; }, get hell() { return hell; }, get maxhete() { return maxhete; }, me, smoke, voices, running, get tasks() { return tasks; }, get altar() { return altar; }, get finale() { return finale; }, get drink() { return drink; }, get daze() { return daze; }, set daze(v: number) { daze = v; level = v ? Math.max(1, level) : 0; }, get high() { return { level, haze, lost: [...lost], owed }; }, get sound() { return sound; }, renderer, get hand() { return hand; }, get phone() { return phone; }, get favour() { return favour; }, get keyring() { return keyring; }, get butler() { return butler; }, get papers() { return papers; }, clear, facing: () => facing?.word, lesson: () => lesson?.state, away: () => away, get beyond() { return beyond; }, get mix() { return mix; }, get master() { return master; }, get music() { return music; }, get stock() { return stock; }, get club() { return club; }, get balloon() { return balloon; }, get sick() { return sick; }, get drive() { return drive; }, get memory() { return memory; }, bench, noise, loudness: () => loudness, strain: () => strain, get stay() { return stay; }, set stay(v: number) { stay = v; }, trailer: () => trailer, doors: () => doors, get luck() { return luck; }, get tired() { return tired; }, get played() { return played; }, set played(v: number) { played = v; }, get left() { return left; }, set left(v: number) { left = v; }, walls: () => walls } : undefined;
  return stop;
}

let current: AbortController | undefined;
/** Recommencer sans quitter la page : une salle neuve à la place de l'autre. */
const again = (root: HTMLElement, fresh: HTMLElement, kept?: Kept) => { current?.abort(); root.replaceWith(fresh); current = enter(fresh, kept ?? undefined); };
const start = () => { current?.abort(); mess = CLEAN; const root = document.querySelector<HTMLElement>('[data-room]'); current = root ? enter(root) : undefined; };
document.addEventListener('astro:page-load', start);
document.addEventListener('astro:before-swap', () => { current?.abort(); current = undefined; });
