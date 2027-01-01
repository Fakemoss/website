// Le jeu de la console : il ne se charge qu'une fois la console ramassée. Tout vit dans la boîte qu'on lui donne, et tout s'efface en la reposant.
import { Color, Mesh, MeshBasicMaterial, PerspectiveCamera, PlaneGeometry, CanvasTexture, Scene, Vector3, WebGLRenderer } from 'three';
import alzar from '../../assets/arcade/alzar.bin?url';
import papi from '../../assets/arcade/papi.bin?url';
import { buildActor, type Actor } from './act';
import { buildAura } from './aura';
import css from './arcade.css?inline';
import { buildBody, fetchFlesh, type Body, type Drift, type Flesh } from './body';
import { buildFight, GAUGE, KEY, STAGE, type Fight } from './fight';
import { FIGHTERS, type Fighter } from './fighters';
import { buildHud, type Words } from './hud';
import { mix, type Ink } from './ink';
import { buildPad } from './pad';
import { buildRival } from './rival';
import { buildSound } from './sound';
import { buildStage } from './stage';

export interface ConsoleWords extends Words { ask: string; yes: string; no: string; down: string; pick: string; soon: string; names: string[]; jump: string; attack: string; skill: string; ultimate: string; pause: string; resume: string; change: string; again: string; win: string; lose: string; next: string; champion: string; error: string; stick: string }
interface Kit { box: HTMLElement; words: ConsoleWords; calm: boolean; context?: AudioContext; out?: AudioNode; done: () => void }
type Screen = 'load' | 'ask' | 'pick' | 'fight' | 'after' | 'broken';
const SLOTS = 8, SECOND: [string, string, string] = ['#a9826f', '#6f6a9c', '#c9f2ff'];

export const openArcade = ({ box, words, calm, context, out, done }: Kit) => {
  const end = new AbortController(), { signal } = end, sound = buildSound(context, out);
  box.innerHTML = `<style>${css}</style><div class="cx"><div class="cx-case"></div><div class="cx-glass"><canvas data-three></canvas><canvas data-hud></canvas><div data-page></div></div>
    <div class="cx-stick" data-lever role="img"><i></i></div><div class="cx-keys" data-buttons></div><div class="cx-bar"><button type="button" data-halt hidden></button><button type="button" data-quit></button></div></div>`;
  const $ = <T extends HTMLElement>(n: string) => box.querySelector<T>(`[data-${n}]`)!, root = box.querySelector<HTMLElement>('.cx')!, glass = box.querySelector<HTMLElement>('.cx-glass')!, page = $('page'), halt = $<HTMLButtonElement>('halt'), quit = $<HTMLButtonElement>('quit');
  halt.textContent = words.pause; quit.textContent = words.down; $('lever').ariaLabel = words.stick;
  for (const [name, key, code] of [['jump', KEY.up, '␣'], ['attack', KEY.attack, 'X'], ['skill', KEY.skill, 'C'], ['ultimate', KEY.ultimate, 'V']] as const) { const b = document.createElement('button'); b.type = 'button'; b.tabIndex = -1; b.dataset[name] = ''; b.dataset.key = String(key); const label = document.createElement('span'); label.textContent = words[name]; b.append(label); const k = document.createElement('kbd'); k.textContent = code; b.append(k); $('buttons').append(b); }
  const pad = buildPad($('lever'), $('buttons'), signal), strong = $('ultimate'), trick = $('skill'), clock = document.createElement('b'); trick.append(clock);
  /** Sur les boutons : ce qu'il reste à attendre, et la charge du coup final. */
  const gauges = (cool: number, charge: number) => { const left = Math.ceil(cool * 40), full = charge >= 1; trick.style.setProperty('--left', String(left / 40)); trick.classList.toggle('wait', cool > 0); const s = cool > 0 ? String(Math.ceil((cool * FIGHTERS[mine].cool) / 60)) : ''; if (clock.textContent !== s) clock.textContent = s; strong.style.setProperty('--charge', charge.toFixed(2)); strong.classList.toggle('full', full); };
  const renderer = new WebGLRenderer({ canvas: $<HTMLCanvasElement>('three'), antialias: true, powerPreference: 'high-performance' }); renderer.info.autoReset = true;
  const hud = buildHud($<HTMLCanvasElement>('hud'), calm, words), scene = new Scene(), camera = new PerspectiveCamera(30, 1, 0.1, 60), stage = buildStage(); scene.add(stage.group);
  let screen: Screen = 'load', W = 1, H = 1, dpr = 1, flesh: Record<Fighter['body'], Flesh> | undefined, frame = 0, last = 0, debt = 0, paused = false, closed = false;

  // --- La taille : debout, l'écran en haut et les touches dessous ; couché, les touches de chaque côté ---
  const size = () => {
    const w = root.clientWidth, h = root.clientHeight, tall = h > w * 1.05, touch = matchMedia('(any-pointer: coarse)').matches; if (!w || !h) return;
    let [x, y] = [0, 0], s = 130, k = 190;
    if (tall) { W = w - 20; H = Math.round(Math.min(h * 0.56, W * 1.18)); x = 10; y = 54; const left = h - y - H; s = Math.min(150, left * 0.62, w * 0.36); k = Math.min(190, left * 0.8, w * 0.48); const mid = y + H + left / 2; root.style.setProperty('--sy', `${mid - s / 2}px`); root.style.setProperty('--ky', `${mid - k / 2}px`); }
    else if (touch && h < 560) { W = w - 16; H = h - 16; x = 8; y = 8; s = Math.min(130, h * 0.36); k = Math.min(180, h * 0.5); root.style.setProperty('--sy', `${h - s - 26}px`); root.style.setProperty('--ky', `${h - k - 22}px`); }
    else { const side = Math.min(190, w * 0.14); W = Math.min(w - side * 2, (h - 70) * 1.78); H = Math.min(h - 70, W / 1.5); x = (w - W) / 2; y = Math.max(50, (h - H) / 2); s = side * 0.66; k = side * 0.9; root.style.setProperty('--sy', `${y + H * 0.22}px`); root.style.setProperty('--ky', `${y + H * 0.42}px`); }
    W = Math.round(W); H = Math.round(H);
    for (const [n, v] of Object.entries({ x, y, w: W, h: H, s, k, b: k * 0.41 })) root.style.setProperty(`--${n}`, `${Math.round(v)}px`);
    const over = !tall && touch && h < 560, inset = over ? 22 : tall ? 16 : Math.max(8, ((w - W) / 2 - k) / 2);
    $('lever').style.cssText = `left:calc(${inset}px + env(safe-area-inset-left)); top:var(--sy); opacity:${over ? 0.62 : 1}`; $('buttons').style.cssText = `right:calc(${inset}px + env(safe-area-inset-right)); top:var(--ky); opacity:${over ? 0.78 : 1}`;
    root.classList.toggle('wide', over); hud.inset(over ? k + 34 : 0);
    dpr = Math.min(devicePixelRatio || 1, 2); renderer.setPixelRatio(dpr); renderer.setSize(W, H, false); hud.size(W, H, dpr);
    const t = Math.min(64, (W - 40) / (W > 620 ? 9 : 4.6), H * 0.17); root.style.setProperty('--n', String(W > 620 ? 8 : 4)); root.style.setProperty('--t', `${Math.round(t)}px`); root.style.setProperty('--g', `${Math.round(t * (W > 620 ? 1 : 2) + 12)}px`);
    for (const d of duo) if (d) { d.ink.high.value = H; d.ink.pen.value = Math.max(0.8, H / 620); }
  };

  // --- Les deux corps ---
  interface Man { who: Fighter; body: Body; act: Actor; ink: Ink; shadow: Mesh<PlaneGeometry, MeshBasicMaterial>; go: Drift; aura?: ReturnType<typeof buildAura> }
  let duo: [Man?, Man?] = [];
  const dark = (() => { const c = document.createElement('canvas'); c.width = 128; c.height = 64; const g = c.getContext('2d')!; g.beginPath(); g.ellipse(64, 32, 60, 28, 0, 0, 7); g.clip(); g.fillStyle = '#120d14b0'; g.fillRect(0, 0, 128, 64); g.strokeStyle = '#120d14'; g.lineWidth = 3; for (let i = -64; i < 128; i += 9) { g.beginPath(); g.moveTo(i, 64); g.lineTo(i + 64, 0); g.stroke(); } return new CanvasTexture(c); })();
  const cast = (i: 0 | 1, who: Fighter) => {
    drop(i); const alike = i === 1 && duo[0]?.who === who, ink = mix(...(alike ? SECOND : who.colors)); ink.ink.value.set(who.ink); ink.high.value = H; ink.pen.value = Math.max(0.8, H / 620);
    const body = buildBody(flesh![who.body], ink), shadow = new Mesh(new PlaneGeometry(1.5, 0.75), new MeshBasicMaterial({ map: dark, transparent: true, depthWrite: false })); shadow.rotation.x = -Math.PI / 2;
    scene.add(body.group, shadow); duo[i] = { who, body, act: buildActor(who), ink, shadow, go: { vx: 0, vy: 0, y: 0, beat: Math.random() * 5 } }; if (who.aura) { const aura = duo[i]!.aura = buildAura(); scene.add(aura.group); }
  };
  const drop = (i: 0 | 1) => { const d = duo[i]; if (!d) return; scene.remove(d.body.group, d.shadow); if (d.aura) { scene.remove(d.aura.group); d.aura.dispose(); } d.body.dispose(); d.shadow.geometry.dispose(); d.shadow.material.dispose(); duo[i] = undefined; };

  const float = (d: Man, p: { vx: number; vy: number; y: number; face: number }) => { const { go } = d; go.beat += 1 / 60; go.vx = Math.max(-5, Math.min(5, p.vx * p.face)); go.vy = Math.max(-6, Math.min(6, p.vy)); go.y = p.y; return go; };
  /** Le sol qui se fend, là où il est retombé. */
  const crack = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d')!; g.translate(256, 256); g.lineCap = 'round'; let seed = 7; const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (const [color, fat] of [['#f4e9cf', 2.1], ['#120d14', 1]] as const) { seed = 7; g.strokeStyle = g.fillStyle = color; for (let i = 0; i < 15; i++) { let a = (i / 15) * 6.283 + r() * 0.3, x = Math.cos(a) * 20, y = Math.sin(a) * 20; const long = 5 + Math.floor(r() * 4); for (let k = 0; k < long; k++) { const nx = x + Math.cos(a) * 32, ny = y + Math.sin(a) * 32; g.lineWidth = (9 - k) * fat * 0.9; g.beginPath(); g.moveTo(x, y); g.lineTo(nx, ny); g.stroke(); x = nx; y = ny; a += (r() - 0.5) * 1.1; } } g.beginPath(); for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283, q = (34 + r() * 26) * (fat > 1 ? 1.1 : 1); g.lineTo(Math.cos(a) * q, Math.sin(a) * q); } g.fill(); }
    const mesh = new Mesh(new PlaneGeometry(3.4, 2.2), new MeshBasicMaterial({ map: new CanvasTexture(c), transparent: true, depthWrite: false })); mesh.rotation.x = -Math.PI / 2; mesh.position.y = 0.004; mesh.visible = false; scene.add(mesh); return { mesh, t: 999, dispose: () => { mesh.geometry.dispose(); mesh.material.map!.dispose(); mesh.material.dispose(); } };
  })();

  // --- Choisir ---
  let mine = 0, ladder: number[] = [], rung = 0, chosen = -1, held = 0;
  const rivals = (i: number) => [...FIGHTERS.keys()].filter((k) => k !== i).concat(i); // les autres, puis son double
  const cards: HTMLButtonElement[] = [];
  const faces: HTMLCanvasElement[] = [], hidden: HTMLCanvasElement[] = [];
  const portraits = () => { // un portrait de chacun, dessiné une fois
    const eye = new PerspectiveCamera(24, 1, 0.1, 10); renderer.setPixelRatio(1); renderer.setSize(160, 160, false); stage.group.visible = false;
    FIGHTERS.forEach((who, i) => {
      cast(0, who); const d = duo[0]!; d.ink.high.value = 160; d.ink.pen.value = 0.5; d.shadow.visible = false; d.body.pose(d.act.get('idle')); d.body.group.updateMatrixWorld(true); const h = d.body.where('head'); eye.position.set(h.x + 0.75, h.y + 0.1, 1.15); eye.lookAt(h.x + 0.02, h.y + 0.03, h.z); scene.background = new Color(['#c2415f', '#3f6f9e', '#c98a2e', '#5b8f5a'][i % 4]); renderer.render(scene, eye);
      const keep = () => { const c = document.createElement('canvas'); c.width = c.height = 160; c.getContext('2d')!.drawImage(renderer.domElement, 0, 0, 160, 160); return c; };
      faces[i] = keep(); for (const k of ['color', 'shade', 'rim', 'ink'] as const) d.ink[k].value.set('#0f0b14'); scene.background = new Color('#51465f'); renderer.render(scene, eye); hidden[i] = keep(); // les autres : rien qu'une ombre
    });
    drop(0); scene.background = null; stage.group.visible = true;
  };
  const point = (i: number, quiet = false) => {
    if (i < 0 || i >= SLOTS) return; held = i; cards.forEach((c, k) => c.classList.toggle('me', k === i)); if (!quiet) sound.play('move');
    const open = i < FIGHTERS.length; $('me').textContent = open ? words.names[i] : words.soon; if (!open) return;
    mine = i; cast(0, FIGHTERS[i]); const foe = rivals(i)[0]; cast(1, FIGHTERS[foe]); $('other').textContent = words.names[foe];
  };
  const pick = () => {
    show('pick'); hud.clear(); chosen = -1; page.innerHTML = `<div class="cx-pick cx-off"><h2></h2><div class="cx-name" data-me aria-live="polite"></div><div class="cx-name" data-other></div><div class="cx-grid" role="group"></div></div>`; page.querySelector('h2')!.textContent = words.pick; cards.length = 0;
    const grid = page.querySelector<HTMLElement>('.cx-grid')!; grid.ariaLabel = words.pick;
    for (let i = 0; i < SLOTS; i++) { const b = document.createElement('button'), c = document.createElement('canvas'), open = i < FIGHTERS.length; c.width = c.height = 160; c.getContext('2d')!.drawImage(open ? faces[i] : hidden[i % hidden.length], 0, 0); b.type = 'button'; b.append(c); b.ariaLabel = open ? words.names[i] : words.soon; if (!open) b.ariaDisabled = 'true'; b.addEventListener('click', () => { if (held === i && open) choose(); else point(i); }); grid.append(b); cards.push(b); }
    size(); point(mine, true);
  };
  const choose = () => { if (chosen >= 0 || held >= FIGHTERS.length) return; chosen = 46; sound.play('pick'); duo[0]!.ink.flash.value = calm ? 0 : 0.8; ladder = rivals(mine); rung = 0; };

  // --- Se battre ---
  let fight: Fight | undefined, rival: (() => number) | undefined, names: [string, string] = ['', ''], shake = 0, look = new Vector3(0, 1.1, 8), flashed = -99, tick = 0;
  const start = () => {
    const foe = ladder[rung]; cast(0, FIGHTERS[mine]); cast(1, FIGHTERS[foe]); names = [words.names[mine], words.names[foe]]; fight = buildFight([FIGHTERS[mine], FIGHTERS[foe]]); rival = buildRival(fight, 1, Math.min(1, 0.12 + (rung / Math.max(1, ladder.length - 1)) * 0.62));
    crack.t = 999; crack.mesh.visible = false; stage.reset(); hud.reset(); page.innerHTML = ''; paused = false; look.set(0, 1.1, 8); show('fight'); pad.clear();
  };
  const heard = () => {
    for (const e of fight!.news()) {
      const side = (e.x - look.x) / 4; if (e.what !== 'ko') sound.play(e.what, e.power, side);
      switch (e.what) {
        case 'hit': hud.mark('burst', e.x, e.y, 0.42); shake = Math.max(shake, 0.03); break;
        case 'heavy': hud.mark('burst', e.x, e.y, 0.72, '#ffb52e'); if (Math.random() < 0.4) hud.noise('heavy', e.x + (Math.random() - 0.5), e.y + 0.75, 0.8); shake = Math.max(shake, 0.09); flash(1 - e.by); break;
        case 'block': hud.mark('guard', e.x, e.y, 0.6, '#8fd8ff'); break;
        case 'armor': hud.mark('guard', e.x, e.y, 0.8, '#ffd84d'); break;
        case 'just': hud.mark('ring', e.x, e.y, 0.9, '#8fffe0'); hud.word(words.just, e.x, e.y + 0.7); break;
        case 'tech': hud.mark('ring', e.x, e.y, 1.2, '#fff6dc'); break;
        case 'whoosh': { const p = fight!.men[e.by], m = fight!.move(p); if (p.move === 's' && m && m.reach[1] > 2) hud.slash(p.x + m.reach[1] * p.face, p.y + (m.reach[2] + m.reach[3]) / 2, m.reach[1] - 0.5, p.face); break; }
        case 'quake': crack.t = 0; crack.mesh.position.x = e.x; crack.mesh.visible = true; for (const k of [-1, 0, 1]) hud.mark('dust', e.x + k * 0.7, 0, 1.7 - Math.abs(k) * 0.5); hud.noise('ko', e.x, 2, 0.8); shake = 0.2; break;
        case 'fall': hud.mark('dust', e.x, 0, 1.6); shake = Math.max(shake, 0.05); break;
        case 'land': case 'jump': hud.mark('dust', e.x, 0, 0.9); break;
        case 'super': hud.say('', 0); hud.noise('super', e.x, e.y + 0.5, 1.15); break;
        case 'ko': sound.play('ko', 3, side); hud.say(words.ko, 64); hud.mark('burst', e.x, e.y, 0.95, '#ff4d8d'); shake = 0.16; break;
        case 'time': hud.say(words.time, 90); break;
        case 'round': hud.say(e.power >= 3 ? words.last : `${words.round} ${e.power}`, 76); break;
        case 'go': hud.say(words.fight, 40); break;
      }
    }
  };
  /** Un éclair blanc sur celui qui prend le coup ; jamais plus de deux par seconde. */
  const flash = (i: number) => { if (calm || tick - flashed < 31) return; flashed = tick; duo[i]!.ink.flash.value = 0.75; };
  const step = () => {
    tick++; for (const d of duo) if (d && d.ink.flash.value > 0) d.ink.flash.value = Math.max(0, d.ink.flash.value - 0.14);
    if (screen === 'pick') {
      const k = pad.now(), hit = k & ~before; before = k;
      if (chosen < 0) { const cols = W > 620 ? 8 : 4; if (hit & KEY.left) point((held + SLOTS - 1) % SLOTS); if (hit & KEY.right) point((held + 1) % SLOTS); if (hit & (KEY.up | KEY.down)) point((held + cols) % SLOTS); if (hit & (KEY.attack | KEY.skill | KEY.ultimate)) choose(); }
      else if (--chosen <= 0) { chosen = -1; start(); return; }
      for (const d of duo) if (d) { const p = IDLE(d.who, chosen > 0 && d === duo[0]); d.body.pose(d.act.live(p), float(d, p)); }
      return;
    }
    if (screen !== 'fight' && screen !== 'after') return;
    const f = fight!, { now, men } = f;
    f.tick([pad.now(), rival!()]); heard();
    const big = now.cinema > 0;
    men.forEach((p, i) => { const d = duo[i]!; /* à l'impact le temps s'arrête, mais les corps finissent leur pose : le bras arrive au bout */ if ((!now.freeze || p.state === 'attack' || p.state === 'hit' || p.state === 'flung' || p.state === 'block') && (!!now.freeze || !now.slow || now.slow % 3 === 0) && (!big || i === now.star)) d.body.pose(d.act.live(p, big), float(d, p)); });
    men.forEach((p, i) => { const d = duo[i]!; d.aura?.live(p.x, p.y, p.face, now.freeze || p.y > 3 ? 0 : (p.gauge / GAUGE) * 0.6 + 0.3 + (big || p.move === 'super' ? 0.5 : 0)); });
    if (crack.t < 130) { crack.t++; crack.mesh.material.opacity = Math.min(1, (130 - crack.t) / 50); crack.mesh.visible = crack.t < 130; }
    shake *= 0.86; gauges(men[0].cool / men[0].who.cool, men[0].gauge / GAUGE);
    const swap = men.map((p, i) => (p.move === 'super' && !big ? (p.who.moves.super.dive ? 0 : 1) : big && i !== now.star ? 0.4 : 0)); duo.forEach((d, i) => { d!.ink.swap.value += (Math.min(0.85, swap[i]) - d!.ink.swap.value) * 0.3; });
    dim += ((big ? 1 : men.some((p) => p.move === 'super') ? 0.72 : 0) - dim) * 0.25; stage.dim(dim); if (!calm && !now.freeze && !big) stage.live();
    if (now.phase === 'over' && screen === 'fight') after(now.winner === 0);
  };
  let before = 0, dim = 0;
  const poses = new Map<Fighter, ReturnType<typeof buildFight>['men'][0]>();
  const IDLE = (who: Fighter, glad: boolean) => { let p = poses.get(who); if (!p) { p = buildFight([who, who]).men[0]; poses.set(who, p); } p.state = glad ? 'win' : 'idle'; return p; };

  const sheet = (title: string, lines: string[], ...ways: [string, () => void][]) => {
    page.innerHTML = '<div class="cx-sheet cx-off" role="group"><h2></h2></div>'; const s = page.firstElementChild as HTMLElement; s.ariaLabel = title; s.querySelector('h2')!.textContent = title;
    for (const l of lines) { const p = document.createElement('p'); p.textContent = l; s.append(p); }
    for (const [label, go] of ways) { const b = document.createElement('button'); b.type = 'button'; b.textContent = label; b.addEventListener('click', () => { sound.play('pick'); go(); }); s.append(b); }
    s.querySelector('button')?.focus({ preventScroll: true }); return s;
  };
  const after = (won: boolean) => {
    show('after'); const more = rung < ladder.length - 1;
    const s = won ? more ? sheet(words.win, [], [words.next, () => { rung++; start(); }], [words.change, pick]) : sheet(words.champion, [names[0]], [words.change, pick], [words.down, leave]) : sheet(words.lose, [], [words.again, start], [words.change, pick]);
    s.classList.add('veil');
  };
  const pause = () => { if (screen !== 'fight' || paused) return; paused = true; pad.clear(); sheet(words.pause, [], [words.resume, resume], [words.change, () => { paused = false; pick(); }]).classList.add('veil'); };
  const resume = () => { paused = false; page.innerHTML = ''; halt.focus({ preventScroll: true }); halt.blur(); };
  const show = (s: Screen) => { screen = s; halt.hidden = s !== 'fight'; paused = false; root.dataset.on = s; before = ~0; if (s !== 'fight' && s !== 'after') gauges(0, 0); };

  // --- L'image ---
  const aim = new Vector3(), eye = new Vector3(), v = new Vector3();
  const spot = (x: number, y: number): [number, number] => { v.set(x, y, 0.3).project(camera); return [(v.x * 0.5 + 0.5) * W, (0.5 - v.y * 0.5) * H]; };
  const draw = () => {
    const wide = W / H;
    if (screen === 'pick') {
      renderer.setScissorTest(true); stage.group.visible = false; camera.fov = 26; camera.aspect = W / 2 / H; camera.updateProjectionMatrix();
      duo.forEach((d, i) => { if (!d) return; for (const o of duo) if (o) { o.body.group.visible = o === d; if (o.aura) o.aura.group.visible = false; o.shadow.visible = false; } d.body.group.position.set(0, 0, 0); d.body.group.scale.x = i ? -1 : 1; const far = 3.5 * Math.max(1, 0.62 / camera.aspect), s = i ? -1 : 1, y = d.who.tall * 0.64; camera.position.set(0.5 * s, y + 0.2, far); camera.lookAt(0.14 * s, y, 0); renderer.setViewport(i ? W / 2 : 0, 0, W / 2, H); renderer.setScissor(i ? W / 2 : 0, 0, W / 2, H); renderer.setClearColor(i ? '#28406b' : '#8d2648', 1); renderer.clear(); renderer.render(scene, camera); });
      renderer.setScissorTest(false); renderer.setViewport(0, 0, W, H); return;
    }
    if (screen !== 'fight' && screen !== 'after') { renderer.setClearColor('#0d0a12', 1); renderer.clear(); return; }
    stage.group.visible = true; const { men, now } = fight!, [a, b] = men;
    men.forEach((p, i) => { const d = duo[i]!; d.body.group.visible = d.shadow.visible = !now.cinema || i === now.star; if (d.aura) d.aura.group.visible = d.body.group.visible; const jolt = now.freeze && !calm && (p.state === 'hit' || p.state === 'flung' || p.state === 'block') ? Math.sin(now.freeze * 2.6) * 0.035 : 0; d.body.group.position.set(p.x + jolt, p.y, i ? -0.02 : 0.02); d.body.group.scale.x = p.face; d.shadow.position.set(p.x, 0.006 + i * 0.002, 0.02); const k = p.y > 2.5 ? 1.25 : 1 - Math.min(0.5, p.y * 0.2); d.shadow.scale.set(k * (p.state === 'down' || p.state === 'flung' ? 1.5 : 1), k, 1); });
    camera.fov = 30; camera.aspect = wide; const half = Math.tan((15 * Math.PI) / 180);
    const star = now.cinema > 0 ? men[now.star] : undefined, won = (now.phase === 'ko' && now.t > 120) || now.phase === 'over' ? men[now.winner] : undefined;
    if (star && !calm) { const k = 1 - now.cinema / 48, h = duo[now.star]!.body.where('head'), hx = star.x + h.x * star.face, low = Math.min(1, Math.max(0, 1.5 - h.y)); aim.set(hx + 0.1 * star.face, h.y - 0.1 - low * 0.12, 0); eye.set(hx + (1.1 - 0.5 * k) * star.face, h.y - 0.24 + low * 0.3, 2.5 - 0.5 * k); }
    else if (won) { aim.set(won.x, 1.15, 0); eye.set(won.x + 0.6 * won.face, 1.1, 4.4 * Math.max(1, 1.1 / wide)); }
    else { const gap = Math.abs(a.x - b.x), need = Math.max(3.1, gap + 1.9), held = a.state === 'held' || b.state === 'held', up = Math.min(2.1, Math.max(a.y, b.y) * (held ? 1.25 : 1)) - (held ? 0 : Math.max(0, Math.min(2.1, Math.max(a.y, b.y)) - 1.7)), far = Math.max(need / 2 / half / wide, 5.3) + up * 1.35, limit = Math.max(0, STAGE + 1 - (far * half * wide)); const mid = Math.max(-limit, Math.min(limit, (a.x + b.x) / 2)); aim.set(mid, 1.08 + up * 0.5 + (far - up * 1.35 - 5.3) * 0.06, 0); eye.set(mid, aim.y + 0.12, far); }
    const soft = star ? 0.3 : men.some((p) => p.state === 'held') ? 0.24 : 0.14; if (look.z === 8 && now.tick < 3) { camera.position.copy(eye); target.copy(aim); } camera.position.lerp(eye, soft); target.lerp(aim, soft); look.copy(target); look.z = camera.position.z;
    camera.lookAt(target); if (!calm && shake > 0.002) { camera.position.x += Math.sin(tick * 2.9) * shake * 0.5; camera.position.y += Math.cos(tick * 3.7) * shake * 0.5; }
    camera.updateProjectionMatrix(); camera.updateMatrixWorld(); renderer.setClearColor('#0d0a12', 1); renderer.render(scene, camera);
    const [, low] = spot(target.x, 0), [, top] = spot(target.x, 1), moving = !paused;
    hud.draw(fight!, names, spot, Math.abs(low - top), moving);
    if (star) { const [x, y] = spot(star.x, 1.5); hud.rush(x, y, 0.9, true, '#fff6dc'); } else if (now.freeze > 5 && men.some((p) => p.state === 'flung' || p.state === 'hit')) { const p = men.find((q) => q.state === 'flung' || q.state === 'hit')!, [x, y] = spot(p.x, p.y + 1.1); hud.rush(x, y, 0.75, false); }
  };
  const target = new Vector3(0, 1.1, 0);
  const loop = (t: number) => {
    if (closed) return; frame = requestAnimationFrame(loop); const dt = Math.min(0.1, (t - last) / 1000 || 0); last = t;
    if (!paused) { debt += dt; let n = 0; while (debt >= 1 / 60 && n < 5) { step(); debt -= 1 / 60; n++; } if (n === 5) debt = 0; }
    draw();
  };

  const leave = () => { if (!closed) done(); };
  const close = () => { if (closed) return; closed = true; cancelAnimationFrame(frame); end.abort(); watch.disconnect(); sound.dispose(); drop(0); drop(1); for (const f of Object.values(flesh ?? {})) f.geometry.dispose(); stage.dispose(); crack.dispose(); dark.dispose(); renderer.dispose(); renderer.forceContextLoss(); box.innerHTML = ''; };
  const key = (e: KeyboardEvent) => {
    if (e.key === 'Escape') { e.preventDefault(); if (!e.repeat) { if (screen === 'fight') { if (paused) resume(); else pause(); } else leave(); } return; }
    if (e.key === 'Tab' || e.ctrlKey || e.metaKey || e.altKey) return;
    const ways = [...page.querySelectorAll<HTMLButtonElement>('.cx-sheet button')];
    if (ways.length) { const i = ways.indexOf(document.activeElement as HTMLButtonElement); if (/^(Arrow(Up|Down|Left|Right)|Key[WS])$/.test(e.code)) { e.preventDefault(); ways[(i + (/Up|Left|W$/.test(e.code) ? ways.length - 1 : 1) + ways.length) % ways.length].focus(); } else if (/^Key[XJ]$/.test(e.code) && i >= 0 && !e.repeat) ways[i].click(); return; }
    if (screen === 'pick' && /^(Enter|NumpadEnter)$/.test(e.code)) { const on = document.activeElement; if (!(on instanceof HTMLButtonElement) || !root.contains(on)) { e.preventDefault(); choose(); } return; }
    if (screen === 'pick' && e.code === 'Space') { if (!page.contains(document.activeElement)) { e.preventDefault(); choose(); } return; }
    if (pad.down(e.code)) e.preventDefault();
  };
  addEventListener('keyup', (e) => pad.up(e.code), { signal });
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); }, { signal });
  halt.addEventListener('click', pause, { signal }); quit.addEventListener('click', leave, { signal });
  root.addEventListener('contextmenu', (e) => e.preventDefault(), { signal });
  const watch = new ResizeObserver(size); watch.observe(root); size();
  page.innerHTML = '<div class="cx-sheet"><div class="cx-load"></div></div>'; last = performance.now(); frame = requestAnimationFrame(loop); quit.focus({ preventScroll: true });
  void Promise.all([fetchFlesh(alzar), fetchFlesh(papi), document.fonts?.load('italic 900 40px "Libre Franklin Variable"'), new Promise((r) => setTimeout(r, calm ? 0 : 900))]).then(([a, b]) => {
    if (closed) { a.geometry.dispose(); b.geometry.dispose(); return; }
    flesh = { alzar: a, papi: b }; portraits(); size(); show('ask'); sheet(words.ask, [], [words.yes, pick], [words.no, leave]);
  }).catch(() => { if (closed) return; show('broken'); sheet(words.error, [], [words.down, leave]); });
  return { close, key, state: () => ({ screen, paused, fight, rung, mine, calls: renderer.info.render.calls, memory: renderer.info.memory }) };
};
export type Arcade = ReturnType<typeof openArcade>;
