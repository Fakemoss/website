// La page est une boîte de Petri : la souris (ou le défilement, sur téléphone) y sème des spores.
// Chaque spore devient une colonie : de la poussière, puis un velours sombre dans une ombre floue, qui s'effrite et laisse une tache qui ne part plus.
// Les taches s'additionnent et restent d'une visite à l'autre (localStorage), pendant 24 heures. Trop de passages, ou cinq minutes d'abandon, et la pourriture gagne.
// Cette toile est derrière le contenu. La matière vient de trois images qui se répètent (ombres, relief, irrégularités).
import { DAY, rot as rotten } from './level';
import shadeUrl from '../assets/mould/shade.webp?url';
import heightUrl from '../assets/mould/height.webp?url';
import orderUrl from '../assets/mould/order.webp?url';

const TILE = 700; // largeur du motif, en pixels de page
const MOST = 84; // colonies et taches à la fois
const LIFE = 78; // secondes, de la spore à la tache définitive
const ALONE = 5 * 60; // secondes d'abandon avant qu'une tache reparte et s'étende
const FULL = 130; // total des colonies mûres (une très pourrie compte pour quatre) où la petite chaîne sous « Fake Moss » est au pire
const WORST = 3; // degrés de pourriture

export const PIECE = 256; // la toile est peinte par carrés, et seuls ceux où quelque chose vit sont repeints
export const ROOM = 34; // place autour d'une colonie pour sa lueur, en pixels
const FINEST = 7e6; // pixels de toile au plus, pour les très grands écrans
const VEIL = { stone: 0.5, black: 0.68, grey: 1 }; // part de la pourriture qui s'efface (avant le fondu) derrière un nom en marbre, un texte noir, un petit texte gris
const CELL = 16; // finesse de la carte des textes, en pixels de page

const vertex = `#version 300 es
in vec2 p; out vec2 at; uniform vec2 size;
void main() { at = vec2(p.x, 1. - p.y) * size; gl_Position = vec4(p * 2. - 1., 0., 1.); }`;
/** dark : la version pâle, pour le noir de l'écran d'entrée (enter-mould.ts). */
const fragment = (dark: boolean) => `#version 300 es
precision highp float;
in vec2 at; out vec4 color;
uniform sampler2D shade, height, order, texts;
uniform vec2 from, sheet;
uniform int count;
uniform vec4 spots[${MOST}]; // x, y, rayon final, âge en secondes
uniform vec3 kinds[${MOST}]; // hasard, pourriture, présence
${dark ? `
const vec3 DARK = vec3(.13, .14, .115), OLIVE = vec3(.36, .39, .30), AMBER = vec3(.62, .58, .45);
const vec3 DUST = vec3(.56, .59, .50), STAIN = vec3(.2, .21, .17), GLOW = vec3(.03, .035, .03);` : `
const vec3 DARK = vec3(.085, .088, .072), OLIVE = vec3(.25, .265, .165), AMBER = vec3(.60, .44, .20);
const vec3 DUST = vec3(.15, .165, .155), STAIN = vec3(.33, .34, .26), GLOW = vec3(.95, .96, .92);`}
void main() {
  vec2 page = at + from; // depuis le haut et le milieu de la page
  vec2 tile = page / ${TILE}.;
  float rough = texture(order, tile * .9).r - .5;
  float beads = texture(order, tile * 2.9 + .31).r - .5;
  float h = texture(height, tile).r;
  float wisp = texture(order, tile * 6.3 + .7).r - .5;
  float fray = rough * 24. + (beads * 11. + wisp * 15.) * (.55 + rough * 1.4); // des bords irréguliers
  // Chaque colonie se fond dans ses voisines : on garde partout le plus dense, et une moyenne de leurs couleurs.
  float solid = 0., much = 0., shadow = 0., glow = 0., halo = 0., clean = 1., foul = 0., weight = 1e-6;
  vec3 mood = vec3(0.); // lumière, chaleur, pourriture
  for (int i = 0; i < count; i++) {
    vec4 c = spots[i];
    vec2 off = page - c.xy;
    float room = c.z * 1.7 + ${ROOM}.; // au-delà, plus rien
    if (abs(off.x) > room || abs(off.y) > room) continue;
    float far = length(off);
    float angle = atan(off.y, off.x);
    float seed = kinds[i].x * 6.28;
    // Un contour lobé, jamais un cercle parfait.
    float lobes = 1. + .10 * sin(angle * 3. + seed) + .06 * sin(angle * 5. - seed * 2.) + .035 * sin(angle * 11. + seed * 3.);
    float d = far / (c.z * lobes) * (1. + rough * .55) + beads * .14;
    float t = c.w, worse = kinds[i].y;
    float front = 1. - exp(-t / 5.5);
    // Depuis combien de temps la colonie est arrivée ici : le milieu est toujours le plus vieux.
    float local = t + 5.5 * log(max(1. - min(d, .985), .015));
    float dying = clamp((t - 30. - d * 9. - h * 5. + rough * 10.) / 14., 0., 1.);
    if (worse > 1.5) dying = min(dying, 1. - .3 * smoothstep(.15, .36, beads + rough * .5 + d * .10 - .06 * (3. - worse))); // très pourri, il reste toujours des miettes
    float over = (front - d) * c.z;
    float inside = smoothstep(room, c.z * 1.3 + 10., far);
    halo = max(halo, smoothstep(1.55, .7, far / (c.z * max(front, .05))) * smoothstep(0., 3., t) * (1. - smoothstep(40., 58., t)));
    float ring = inside * smoothstep(1.02, .9, d) * (.45 + .16 * worse + (.55 - .1 * worse) * smoothstep(.55, .9, d));
    float mark = ring * smoothstep(32., 48., t) * mix(1., .5 + .17 * worse, smoothstep(54., ${LIFE}., t)) * kinds[i].z;
    clean *= 1. - mark * (.42 + .10 * worse + .8 * max(rough + .12, 0.)); // les taches s'additionnent
    foul = max(foul, mark * worse / 3.);
    if (dying >= 1. || kinds[i].z < .5) continue;
    // Un velours sombre et flou, éclairé d'un côté, dont les bords partent en poussière.
    float edge = over + fray;
    float ripe = clamp((local - 2.5) / 11. - h * .22 - beads * .3, 0., 1.);
    float gone = smoothstep(.0, .6, dying - .25 + beads * .9 + rough * .5); // il s'effrite par plaques
    float fade = 1. - smoothstep(.1, .9, dying);
    float dense = smoothstep(2., 44., edge) * smoothstep(.12, .75, ripe) * (1. - gone) * .95;
    solid = max(solid, dense);
    // La poussière est serrée au bord et au début, puis partout quand il meurt.
    much = max(much, inside * smoothstep(-30., 16., over + rough * 34.) * (.05 + .30 * (1. - smoothstep(.2, .8, ripe)) + .40 * smoothstep(-10., 12., edge) * smoothstep(46., 14., edge) + .42 * gone) * (1. - smoothstep(.45, 1., dying)));
    // Une ombre douce, et juste autour une lueur, comme sur un photogramme.
    shadow = max(shadow, inside * smoothstep(-8., 58., over + rough * 30.) * ${dark ? '(.03 + .10 * ripe)' : '(.12 + .26 * ripe)'} * fade);
    glow = max(glow, inside * exp(-pow((over + rough * 26. + 5.) / 13., 2.)) * .42 * fade * smoothstep(0., .4, ripe + .1));
    float w = dense * dense;
    weight += w;
    mood += w * vec3(dot(off / max(far, 1.), vec2(-.62, -.78)) * smoothstep(.15, 1., d) * .5, smoothstep(.35, 1., kinds[i].x + rough), worse / 3.);
  }
  mood /= weight;
  float lamp = clamp(mood.x + .42 + (h - .5) * .5, 0., 1.);
  vec3 velvet = mix(DARK, mix(OLIVE, AMBER, mood.y), lamp * lamp * 1.45);
  velvet *= .4 + 1.15 * smoothstep(.25, .95, texture(shade, tile * 2.6).r);
  velvet = mix(velvet, DUST, mood.z * .5);
  glow *= 1. - smoothstep(.1, .5, solid);

  vec2 cell = floor(page / 1.9);
  vec3 toss = fract(sin(vec3(dot(cell, vec2(12.9898, 78.233)), dot(cell, vec2(39.346, 11.135)), dot(cell, vec2(73.156, 52.235)))) * 43758.5453);
  float dice = toss.x * .996 + .004;
  float speck = smoothstep(1.25, .35, length(page - (cell + .25 + toss.yz * .5) * 1.9) / (.45 + .75 * fract(toss.y * 5.7))); // ronds et inégaux
  float grain = step(dice, much) * speck * .85;

  // Les taches qui restent : un lavis, et un peu de poussière.
  float stain = clamp(1. - (1. - halo * .05) * (.5 + .5 * clean), 0., 1.);
  float old = step(fract(dice * 7.31) + .004, stain * (.34 + 1.1 * foul)) * speck * .6;
  vec4 seen = vec4(mix(STAIN, DUST, foul * .5), 1.) * stain * (.75 - .3 * foul) * (1. + rough * 1.6 * foul);
  seen = vec4(DUST, 1.) * old + seen * (1. - old);
  seen = vec4(GLOW, 1.) * glow + seen * (1. - glow);
  seen = vec4(DUST, 1.) * shadow + seen * (1. - shadow);
  seen = vec4(velvet, 1.) * solid + seen * (1. - solid);
  seen = vec4(DUST, 1.) * grain + seen * (1. - grain);
  // Derrière les textes, elle continue en plus pâle, avec un passage large et irrégulier.
  vec2 there = page + vec2(rough + wisp * .3, beads) * 46.;
  color = seen * (1. - texture(texts, vec2((there.x + sheet.x * .5) / sheet.x, there.y / sheet.y)).r);
}`;

const holder = document.querySelector<HTMLElement>('.mould');
const canvas = holder?.querySelector('canvas');
const gl = canvas?.getContext('webgl2', { alpha: true, antialias: false, preserveDrawingBuffer: true, powerPreference: 'low-power' });

const load = (src: string) => new Promise<HTMLImageElement>((resolve, reject) => {
  const image = new Image();
  image.onload = () => resolve(image);
  image.onerror = reject;
  image.src = src;
});

/** born : en secondes depuis 1970 ; rot : degré de pourriture ; done : ne repartira plus ; gone : s'efface pour laisser la place. */
interface Colony { x: number; y: number; size: number; born: number; luck: number; rot: number; done?: boolean; gone?: number }

/** Prépare le dessin et ses trois images. La carte des textes (R8, unité 3) reste à remplir. Renvoie les réglages, ou null si l'appareil ne sait pas faire. */
export const prepare = async (gl: WebGL2RenderingContext, dark = false) => {
  const images = await Promise.all([shadeUrl, heightUrl, orderUrl].map(load));
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment(dark)]] as const) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null; // la page reste unie
  gl.useProgram(program);
  gl.enable(gl.SCISSOR_TEST);
  const uniform = (name: string) => gl.getUniformLocation(program, name);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 2, 0, 0, 2]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(gl.getAttribLocation(program, 'p'));
  gl.vertexAttribPointer(gl.getAttribLocation(program, 'p'), 2, gl.FLOAT, false, 0, 0);
  const texture = (unit: number, name: string, wrap: number) => {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.uniform1i(uniform(name), unit);
    for (const [key, value] of [[gl.TEXTURE_WRAP_S, wrap], [gl.TEXTURE_WRAP_T, wrap], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, key, value);
  };
  images.forEach((image, unit) => {
    texture(unit, ['shade', 'height', 'order'][unit], gl.REPEAT);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
  });
  texture(3, 'texts', gl.CLAMP_TO_EDGE);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  return ['size', 'from', 'sheet', 'count', 'spots', 'kinds'].map(uniform);
};

async function start(holder: HTMLElement, canvas: HTMLCanvasElement, gl: WebGL2RenderingContext) {
  const uniforms = await prepare(gl);
  if (!uniforms) return;
  const [size, from, sheet, count, spots, kinds] = uniforms;

  // Les colonies restent en place quand on change de page, et d'une visite à l'autre.
  const seconds = () => Date.now() / 1000;
  /** since : heure de la première spore. */
  const recall = (): { since: number; colonies: Colony[] } => {
    try {
      const kept = JSON.parse(localStorage.getItem('mould') ?? '');
      if (Array.isArray(kept.colonies) && seconds() - kept.since < DAY) return kept;
    } catch { /* rien, ou navigation privée */ }
    return { since: 0, colonies: [] };
  };
  const remember = () => { try { localStorage.setItem('mould', JSON.stringify({ since, colonies, level: rotten.level })); } catch { /* navigation privée */ } };
  let { since, colonies } = recall();
  /** Ce que montre la petite chaîne : ça ne recule jamais, sauf quand tout redevient propre. */
  const measure = () => {
    const now = seconds();
    const total = colonies.reduce((sum, c) => sum + (c.gone ? 0 : Math.min(1, Math.max(0, (now - c.born) / LIFE)) * (1 + c.rot)), 0);
    rotten.level = since ? Math.max(rotten.level, Math.min(1, total / FULL)) : 0;
  };
  measure();
  // Pendant l'absence, la pourriture a continué.
  for (const c of colonies) {
    const steps = c.done ? 0 : Math.min(WORST - c.rot, Math.floor(Math.max(0, seconds() - c.born - LIFE) / ALONE));
    c.rot += steps;
    c.size *= 1.18 ** steps;
    if (steps) c.done = c.rot >= WORST;
  }
  let top = 0, width = 0, height = 0, scale = 1, frame = 0, later = 0, last = 0;
  let whole = true; // tout est à repeindre
  let away = false; // chez Mors, rien ne pourrit

  const place = () => {
    width = document.documentElement.clientWidth;
    height = innerHeight * 2;
    top = Math.max(0, Math.round(scrollY - innerHeight / 2));
    whole = true;
    scale = Math.min(devicePixelRatio, 1.4, Math.sqrt(FINEST / (width * height))); // le motif n'est pas plus fin
    const [w, h] = [Math.round(width * scale), Math.round(height * scale)];
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      gl.viewport(0, 0, w, h);
    }
    canvas.style.transform = `translateY(${top}px)`;
  };

  /** Où sont les textes de cette page, avec un bord fondu : la moisissure s'y éclaircit, pour qu'on puisse lire. */
  const read = () => {
    const cols = Math.ceil(width / CELL);
    const rows = Math.min(Math.ceil(document.documentElement.scrollHeight / CELL), 2000);
    let map = new Float32Array(cols * rows);
    document.querySelectorAll('.top a, .title, summary, .cut, .prose, .label, .facts dt, .facts dd, main li, main p, .events *, figcaption, .door-word').forEach((el) => {
      if (!el.checkVisibility()) return; // dans un onglet fermé
      const much = el.closest('.top, .title, summary, .cut') ? VEIL.stone : el.closest('.label, dt, figcaption') ? VEIL.grey : VEIL.black;
      const range = document.createRange();
      range.selectNodeContents(el);
      for (const box of range.getClientRects()) {
        if (!box.width) continue;
        for (let r = Math.max(0, Math.floor((box.top + scrollY) / CELL)); r < Math.min(rows, (box.bottom + scrollY) / CELL); r++) {
          for (let k = Math.max(0, Math.floor(box.left / CELL)); k < Math.min(cols, box.right / CELL); k++) map[r * cols + k] = Math.max(map[r * cols + k], much);
        }
      }
    });
    // D'abord un peu plus large que les lettres, puis un fondu d'une centaine de pixels.
    const spread = (step: number, limit: number, mix: (a: number, b: number, c: number) => number) => {
      const next = new Float32Array(map.length);
      for (let i = 0; i < map.length; i++) {
        const k = step === 1 ? i % cols : Math.floor(i / cols);
        next[i] = mix(k ? map[i - step] : map[i], map[i], k < limit - 1 ? map[i + step] : map[i]);
      }
      map = next;
    };
    for (let i = 0; i < 2; i++) { spread(1, cols, Math.max); spread(cols, rows, Math.max); }
    for (let i = 0; i < 7; i++) { spread(1, cols, (a, b, c) => (a + b + c) / 3); spread(cols, rows, (a, b, c) => (a + b + c) / 3); }
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, cols, rows, 0, gl.RED, gl.UNSIGNED_BYTE, Uint8Array.from(map, (v) => v * 255));
    gl.uniform2f(sheet, cols * CELL, rows * CELL);
  };

  const draw = () => {
    frame = 0;
    if (away) return;
    const now = seconds();
    const reach = (c: Colony, x: number, y: number, w: number, h: number) => Math.abs(c.x - x - w / 2) < c.size * 1.7 + ROOM + w / 2 && Math.abs(c.y - y - h / 2) < c.size * 1.7 + ROOM + h / 2;
    const near = colonies.filter((c) => reach(c, -width / 2, top, width, height));
    const alive = near.filter((c) => c.gone || last - c.born < LIFE);
    colonies = colonies.filter((c) => !c.gone || now - c.gone < 8);
    const seen = near.filter((c) => !c.gone || now - c.gone < 8).slice(-MOST);
    gl.uniform2f(size, width, height);
    gl.uniform2f(from, -width / 2, top);
    for (let y = 0; y < height; y += PIECE) for (let x = 0; x < width; x += PIECE) {
      const here = (c: Colony) => reach(c, x - width / 2 - 1, y + top - 1, PIECE + 2, PIECE + 2);
      if (!whole && !alive.some(here)) continue;
      const [left, right] = [Math.round(x * scale), Math.round((x + PIECE) * scale)];
      const [low, high] = [canvas.height - Math.round((y + PIECE) * scale), canvas.height - Math.round(y * scale)];
      gl.scissor(left, low, right - left, high - low);
      const some = seen.filter(here);
      if (!some.length) { gl.clear(gl.COLOR_BUFFER_BIT); continue; }
      gl.uniform1i(count, some.length);
      gl.uniform4fv(spots, some.flatMap((c) => [c.x, c.y, c.size, Math.min(now - c.born, LIFE)]));
      gl.uniform3fv(kinds, some.flatMap((c) => [c.luck, c.rot, c.gone ? Math.max(0, 1 - (now - c.gone) / 8) : 1]));
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    whole = false;
    last = now;
    clearTimeout(later);
    // Vieillir est lent : inutile de redessiner à chaque image, et les taches ne bougent plus.
    if (seen.some((c) => c.gone || now - c.born < LIFE)) later = window.setTimeout(wake, seen.some((c) => now - c.born < 9) ? 24 : 90);
  };
  const wake = () => {
    if (frame || away || document.hidden) return;
    frame = requestAnimationFrame(draw);
  };

  /** Une spore tombe (x : depuis le milieu de la page). Sur des taches déjà superposées, elle est plus pourrie. */
  const sow = (x: number, y: number, size: number, rot = 0) => {
    if (away) return;
    const now = seconds();
    const close = (c: Colony, much: number) => Math.hypot(c.x - x, c.y - y) < much;
    if (colonies.some((c) => now - c.born < 34 && close(c, (c.size + size) * 0.42))) return; // la place est prise
    const under = colonies.filter((c) => now - c.born > 45 && close(c, c.size * 0.9));
    rot = Math.min(WORST, Math.max(rot, Math.floor(under.length / 2), ...under.map((c) => c.rot)));
    const old = colonies.filter((c) => !c.gone && now - c.born > LIFE);
    if (colonies.length >= MOST) {
      if (!old.length) return;
      old.sort((a, b) => a.rot - b.rot || a.born - b.born)[0].gone = now; // la plus légère s'efface
    }
    since ||= now;
    colonies.push({ x: Math.round(x), y: Math.round(y), size: Math.round(size * (Math.random() < 0.18 ? 0.55 : 1) * (1 + rot * 0.14)), born: Math.round(now * 100) / 100, luck: Math.round(Math.random() * 1000) / 1000, rot });
    wake();
  };

  // Une tache laissée seule cinq minutes repart, plus grande et plus pourrie, et envoie une spore à côté.
  setInterval(() => {
    if (away || document.hidden) return;
    const now = seconds();
    if (since && now - since > DAY) { // la page était restée ouverte : tout s'efface doucement
      since = 0;
      for (const c of colonies) c.gone ??= now;
      wake();
    }
    const alone = colonies.find((c) => !c.done && !c.gone && now - c.born > LIFE + ALONE);
    if (alone) {
      alone.done = true;
      if (alone.rot < WORST) {
        const [turn, away] = [between(0, 6.28), alone.size * between(1.1, 1.6)];
        sow(alone.x, alone.y, alone.size * 1.12, alone.rot + 1);
        sow(alone.x + Math.cos(turn) * away, Math.max(0, alone.y + Math.sin(turn) * away), alone.size * between(0.4, 0.8), alone.rot);
      }
    }
    measure();
    remember();
  }, 4000);
  addEventListener('pagehide', remember);
  const between = (a: number, b: number) => a + Math.random() * (b - a);

  let before: { x: number; y: number } | null = null;
  let walked = 0;
  document.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch' || (e.target as Element).closest?.('dialog')) { before = null; return; }
    const here = { x: e.clientX - width / 2, y: e.clientY + scrollY };
    walked += before ? Math.hypot(here.x - before.x, here.y - before.y) : 0;
    before = here;
    if (walked < 55) return;
    walked = 0;
    sow(here.x + between(-45, 45), here.y + between(-45, 45), Math.random() < 0.35 ? between(85, 150) : between(28, 75));
  }, { passive: true });

  // Au doigt : la poussière tombe autour de lui, même quand la page défile. Une fois levé, la page qui glisse encore garde sa trace.
  let finger: { x: number; y: number } | null = null; // à l'écran
  let held = false;
  let at = scrollY;
  let slid = 0;
  const dust = (spread: number) => {
    if (!finger) return;
    slid = 0;
    const [turn, away] = [between(0, 6.28), between(0, spread)];
    sow(finger.x - width / 2 + Math.cos(turn) * away, finger.y + scrollY + Math.sin(turn) * away, Math.random() < 0.3 ? between(60, 95) : between(24, 55));
  };
  const touched = (e: TouchEvent) => {
    held = e.touches.length > 0;
    const touch = e.touches[0];
    if (!touch || (e.target as Element).closest?.('dialog')) return;
    const here = { x: touch.clientX, y: touch.clientY };
    slid += finger && e.type === 'touchmove' ? Math.hypot(here.x - finger.x, here.y - finger.y) : 0;
    finger = here;
    if (e.type === 'touchstart') dust(8);
    else if (slid > 45) dust(95);
  };
  for (const type of ['touchstart', 'touchmove', 'touchend', 'touchcancel'] as const) document.addEventListener(type, touched, { passive: true });
  addEventListener('scroll', () => {
    before = null;
    if (!away && (scrollY < top || scrollY + innerHeight > top + height)) { place(); cancelAnimationFrame(frame); draw(); }
    if (!held) {
      slid += Math.min(Math.abs(scrollY - at), 200);
      if (slid > 60) dust(40);
    }
    at = scrollY;
  }, { passive: true });

  const again = () => {
    away = !!document.querySelector('.rest');
    if (away) return;
    at = scrollY;
    finger = null; // une nouvelle page défile d'elle-même vers le haut
    place();
    read();
    wake();
  };
  addEventListener('resize', again);
  document.addEventListener('visibilitychange', wake);
  document.addEventListener('astro:page-load', again);
  document.addEventListener('toggle', again, true); // un onglet qui s'ouvre déplace les textes
  canvas.addEventListener('webglcontextlost', () => { holder.hidden = true; });
  again();
}

if (holder && canvas && gl && !matchMedia('(prefers-reduced-motion: reduce), (forced-colors: active)').matches) {
  rotten.alive = true;
  // La page d'abord, la moisissure ensuite.
  const go = () => setTimeout(() => void start(holder, canvas, gl).catch(() => {}), 200);
  if (document.readyState === 'complete') go(); else addEventListener('load', go, { once: true });
}
