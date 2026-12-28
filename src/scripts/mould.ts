// La page est une boîte de Petri : la souris (ou le défilement, sur téléphone) y sème des spores.
// Chaque spore devient une colonie ronde : duvet blanc, anneaux gris et presque noirs, puis elle brunit, s'effondre par le milieu et laisse une tache qui ne part plus.
// Les taches s'additionnent et restent d'une visite à l'autre (localStorage), pendant 24 heures. Trop de passages, ou cinq minutes d'abandon, et la pourriture gagne.
// Cette toile est derrière le contenu. La matière vient de trois images qui se répètent (ombres, relief, irrégularités).
import shadeUrl from '../assets/mould/shade.webp?url';
import heightUrl from '../assets/mould/height.webp?url';
import orderUrl from '../assets/mould/order.webp?url';

const TILE = 700; // largeur du motif, en pixels de page
const MOST = 84; // colonies et taches à la fois
const LIFE = 78; // secondes, de la spore à la tache définitive
const ALONE = 5 * 60; // secondes d'abandon avant qu'une tache reparte et s'étende
const DAY = 24 * 3600; // secondes après la première spore : la page redevient propre
const WORST = 3; // degrés de pourriture

// Les cendres : duvet, liseré, mort, fin, tache, puis trois sortes de colonies (jeune, mûre, cœur).
const COLOURS = 'dfe0dc c9c4b4 8a8275 3d3832 3d3f38 b5bab3 6f7a74 3f4743 a9ada4 5a5f58 2e332f d6d2c6 aaa598 87806f';
const PIECE = 256; // la toile est peinte par carrés, et seuls ceux où quelque chose vit sont repeints
const FINEST = 7e6; // pixels de toile au plus, pour les très grands écrans
const CELL = 16; // finesse de la carte des textes, en pixels de page

const vertex = `#version 300 es
in vec2 p; out vec2 at; uniform vec2 size;
void main() { at = vec2(p.x, 1. - p.y) * size; gl_Position = vec4(p * 2. - 1., 0., 1.); }`;
const fragment = `#version 300 es
precision highp float;
in vec2 at; out vec4 color;
uniform sampler2D shade, height, order, texts;
uniform vec2 from, sheet;
uniform int count;
uniform vec4 spots[${MOST}]; // x, y, rayon final, âge en secondes
uniform vec4 kinds[${MOST}]; // sorte (2 : petite et claire), hasard, pourriture, présence
uniform vec3 pal[14];
uniform int look;
void main() {
  vec2 page = at + from; // depuis le haut et le milieu de la page
  vec2 tile = page / ${TILE}.;
  float rough = texture(order, tile * .9).r - .5;
  float beads = texture(order, tile * 2.9 + .31).r - .5;
  float h = texture(height, tile).r;
  float best = -1e3, next = -1e3, near = 0., since = 0., dead = 0., kind = 0., luck = 0., rot = 0., halo = 0., clean = 1., foul = 0.;
  vec2 way = vec2(0.);
  for (int i = 0; i < count; i++) {
    vec4 c = spots[i];
    vec2 off = page - c.xy;
    if (abs(off.x) > c.z * 1.7 || abs(off.y) > c.z * 1.7) continue;
    float far = length(off);
    float angle = atan(off.y, off.x);
    float seed = kinds[i].y * 6.28;
    // Un contour lobé, jamais un cercle parfait.
    float lobes = 1. + .10 * sin(angle * 3. + seed) + .06 * sin(angle * 5. - seed * 2.) + .035 * sin(angle * 11. + seed * 3.);
    float d = far / (c.z * lobes) * (1. + rough * .55) + beads * .14;
    float t = c.w, worse = kinds[i].z;
    float front = 1. - exp(-t / 5.5);
    // Depuis combien de temps la colonie est arrivée ici : le milieu est toujours le plus vieux.
    float local = t + 5.5 * log(max(1. - min(d, .985), .015));
    float dying = clamp((t - 30. - d * 9. - h * 5. + rough * 10.) / 14., 0., 1.);
    if (worse > 1.5) dying = min(dying, 1. - .3 * smoothstep(.15, .36, beads + rough * .5 + d * .10 - .06 * (3. - worse))); // très pourri, il reste toujours des miettes
    float over = (front - d) * c.z;
    float key = dying < 1. && kinds[i].w > .5 ? over : -1e3;
    halo = max(halo, smoothstep(1.55, .7, far / (c.z * max(front, .05))) * smoothstep(0., 3., t) * (1. - smoothstep(40., 58., t)));
    float ring = smoothstep(1.02, .9, d) * (.45 + .16 * worse + (.55 - .1 * worse) * smoothstep(.55, .9, d));
    float mark = ring * smoothstep(32., 48., t) * mix(1., .5 + .17 * worse, smoothstep(54., ${LIFE}., t)) * kinds[i].w;
    clean *= 1. - mark * (.42 + .10 * worse + .8 * max(rough + .12, 0.)); // les taches s'additionnent
    foul = max(foul, mark * worse / 3.);
    if (key > best) { next = best; best = key; near = d; since = local; dead = dying; kind = kinds[i].x; luck = kinds[i].y; rot = kinds[i].z / 3.; way = off / max(far, 1.); }
    else next = max(next, key);
  }
  float s = texture(shade, tile + luck * .37).r;
  float fuzz = texture(shade, tile * 3.3 + .17).r - .6;
  float a = smoothstep(0., 9., best + fuzz * 14.);
  float ripe = clamp((since - 2.5) / 11. - h * .22 - beads * .3, 0., 1.);

  int first = 5 + int(kind + .5) * 3;
  vec3 white = mix(pal[0], pal[2], rot * .45), one = pal[first], two = mix(pal[first + 1], pal[3], rot * .5), heart = mix(pal[first + 2], pal[3] * .7, rot * .6);
  vec3 tint = mix(white, one, smoothstep(.02, .35, ripe));
  tint = mix(tint, two, smoothstep(.3, .8, ripe));
  // Les anneaux : un cœur d'une autre couleur, un fin liseré rosé, des perles blanches éparses, le bord toujours blanc.
  float inner = .42 + luck * .16;
  tint = mix(tint, heart, smoothstep(inner + .05, inner - .08, near) * smoothstep(.45, 1., ripe));
  tint = mix(tint, pal[1], exp(-pow((near - inner) / .035, 2.)) * .75 * smoothstep(.5, 1., ripe));
  tint = mix(tint, white, smoothstep(.13, .33, beads + rough * .15 + (h - .5) * .1) * .6 * smoothstep(.2, .5, ripe));
  tint = mix(tint, white, smoothstep(.80, .97, near) * .85);
  // La mort : brun, puis des trous qui s'ouvrent.
  tint = mix(tint, pal[2], smoothstep(0., .4, dead) * .85);
  tint = mix(tint, pal[3], smoothstep(.35, .8, dead));
  tint = mix(vec3(dot(tint, vec3(.3, .55, .15))), tint, .62); // sourd, comme une vraie matière
  float relief = (kind > 1.5 ? .6 : .8) + .35 * smoothstep(.2, .9, ripe);
  float body = .62 + (s - .62) * relief;
  body += dot(way, vec2(-.55, -.7)) * .13 * smoothstep(26., 0., best); // le bord est bombé
  body *= 1. - .35 * smoothstep(9., 0., best - next) * step(0., next); // un pli là où deux colonies se touchent
  a *= 1. - smoothstep(.72, .98, dead + fuzz * .2);

  float low = 1. - (1. - halo * .13) * (.5 + .5 * clean);
  low = clamp(low, 0., 1.) * (1. - a);
  vec4 seen = vec4(tint * body * a + mix(pal[4], pal[3] * .6, foul * .6) * low, a + low);
  if (look > 0) {
    vec3 ink = vec3(.15, .17, .16);
    float on = smoothstep(0., 2.5, best + fuzz * 3.);
    float fade = 1. - smoothstep(.1, 1., dead);
    float stain = clamp(1. - (1. - halo * .06) * (.5 + .5 * clean), 0., 1.);
    if (look == 1) { // encre dans l'eau : des lavis et des lignes de marée
      float wob = near + rough * .30 + beads * .10;
      float tide = exp(-max(best + beads * 14., 0.) / 4.) * .55 + exp(-max(best, 0.) / 26.) * .20;
      float rings = exp(-pow((wob - .30) / .022, 2.)) * .5 + exp(-pow((wob - .55) / .016, 2.)) * .4 + exp(-pow((wob - .74) / .012, 2.)) * .3;
      float p = on * fade * (.07 + .13 * (h + rough) + tide + rings * smoothstep(.2, .8, ripe) + .22 * smoothstep(.4, .0, wob) * ripe);
      seen = vec4(ink * p, p) + vec4(pal[4] * stain, stain) * (1. - p);
    } else if (look == 2) { // courbes de niveau : seulement des lignes
      float f = (best + rough * 34. + beads * 5.) / (6. + 5. * luck);
      float line = 1. - smoothstep(.45, 1.35, abs(fract(f + .5) - .5) / max(fwidth(f), .001));
      float p = line * on * fade * (.30 + .55 * smoothstep(.0, .9, ripe) * smoothstep(.95, .1, near));
      stain *= .55;
      seen = vec4(ink * p, p) + vec4(pal[4] * stain, stain) * (1. - p);
    } else if (look == 3) { // poussière : une empreinte de spores, en grains
      vec2 cell = floor(page / 1.5);
      float dice = fract(sin(dot(cell, vec2(12.9898, 78.233))) * 43758.5453) * .996 + .004;
      float wide = smoothstep(-14., 18., best + rough * 30.);
      float much = wide * fade * (.07 + .75 * smoothstep(.62, .92, near + rough * .3) * smoothstep(1.02, .92, near) + .65 * smoothstep(.45, .05, near + rough * .3) * ripe + .18 * h);
      float p = step(dice, much) * .8;
      float old = step(fract(dice * 7.31), stain * .75) * .5;
      seen = vec4(ink * p, p) + vec4(pal[4] * old, old) * (1. - p);
    } else if (look == 5) { // velours : des coussins sombres aux bords poilus, un peu d'ambre du côté de la lumière, des coulures
      float hair = texture(order, way * 1.7 + luck * 3. + near * .05).r - .5;
      float strand = texture(order, way * (3. + near * 5.5) + luck * 5.).r - .5;
      float edge = best + rough * 22. + (hair * 11. + strand * 15.) * (.55 + rough * 1.4);
      float body5 = smoothstep(-7., 13., edge) * step(-90., best) * fade;
      float tuft = texture(shade, tile * 2.6 + luck).r;
      float lamp = clamp(dot(way, vec2(-.62, -.78)) * smoothstep(.15, 1., near) * .5 + .42 + (h - .5) * .5, 0., 1.);
      vec3 moss5 = mix(vec3(.075, .075, .055), mix(vec3(.25, .27, .13), vec3(.50, .36, .15), smoothstep(.1, .9, luck + rough)), lamp * lamp * 1.25);
      moss5 *= .35 + 1.25 * smoothstep(.25, .95, tuft);
      moss5 = mix(moss5 * 1.5 + .12, moss5, smoothstep(.0, .5, ripe));
      float run = smoothstep(.0, .22, texture(order, vec2(tile.x * 3.1, tile.y * .22)).r - .5) * smoothstep(-46., 0., best) * smoothstep(.1, .9, way.y) * smoothstep(1.55, 1.1, near) * .34 * fade;
      float shadow5 = smoothstep(-34., 6., best + rough * 20.) * smoothstep(1.55, 1.05, near) * .26 * fade;
      float under5 = max(run, shadow5);
      float p = under5 + stain * (1. - under5);
      seen = vec4(moss5 * body5, body5) + vec4(mix(pal[4], ink, .55) * p, p) * (1. - body5);
    } else { // photogramme : des ombres floues, bordées de lumière
      float soft = smoothstep(-6., 60., best + rough * 30.);
      float rim = exp(-pow((best + rough * 26. + 2.) / 10., 2.)) * .55 * fade;
      float p = soft * fade * (.30 + .42 * ripe * smoothstep(.9, .1, near));
      stain *= .8;
      vec4 under = vec4(ink * p, p) + vec4(pal[4] * stain, stain) * (1. - p);
      seen = vec4(vec3(.95, .96, .92) * rim, rim) + under * (1. - rim);
    }
  }
  color = seen * (1. - .94 * texture(texts, vec2((page.x + sheet.x * .5) / sheet.x, page.y / sheet.y)).r); // un simple voile sous les textes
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
interface Colony { x: number; y: number; size: number; born: number; kind: number; luck: number; rot: number; done?: boolean; gone?: number }

async function start(holder: HTMLElement, canvas: HTMLCanvasElement, gl: WebGL2RenderingContext) {
  const images = await Promise.all([shadeUrl, heightUrl, orderUrl].map(load));
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return; // la page reste unie
  gl.useProgram(program);
  gl.enable(gl.SCISSOR_TEST);
  const uniform = (name: string) => gl.getUniformLocation(program, name);
  const [size, from, sheet, count, spots, kinds, pal] = ['size', 'from', 'sheet', 'count', 'spots', 'kinds', 'pal'].map(uniform);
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

  gl.uniform1i(uniform('look'), Number(new URLSearchParams(location.search).get('rot') ?? 0)); // essais
  gl.uniform3fv(pal, COLOURS.split(' ').flatMap((hex) => [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255 / 0.62)));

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
  const remember = () => { try { localStorage.setItem('mould', JSON.stringify({ since, colonies })); } catch { /* navigation privée */ } };
  let { since, colonies } = recall();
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
    document.querySelectorAll('.top a, .title, summary, .cut, .prose, .label, .facts dt, .facts dd, main li, main p, .events *').forEach((el) => {
      if (!el.checkVisibility()) return; // dans un onglet fermé
      const much = el.closest('.top, .title, summary, .cut') ? 0.25 : 1; // les noms en marbre ressortent mieux sur le sombre
      const range = document.createRange();
      range.selectNodeContents(el);
      for (const box of range.getClientRects()) {
        if (!box.width) continue;
        for (let r = Math.max(0, Math.floor((box.top + scrollY) / CELL)); r < Math.min(rows, (box.bottom + scrollY) / CELL); r++) {
          for (let k = Math.max(0, Math.floor(box.left / CELL)); k < Math.min(cols, box.right / CELL); k++) map[r * cols + k] = Math.max(map[r * cols + k], much);
        }
      }
    });
    for (const [step, limit] of [[1, cols], [cols, rows], [1, cols], [cols, rows]]) {
      const soft = new Float32Array(map.length);
      for (let i = 0; i < map.length; i++) {
        const k = step === 1 ? i % cols : Math.floor(i / cols);
        soft[i] = (map[i] + (k ? map[i - step] : map[i]) + (k < limit - 1 ? map[i + step] : map[i])) / 3;
      }
      map = soft;
    }
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, cols, rows, 0, gl.RED, gl.UNSIGNED_BYTE, Uint8Array.from(map, (v) => Math.min(1, v * 3) * 255));
    gl.uniform2f(sheet, cols * CELL, rows * CELL);
  };

  const draw = () => {
    frame = 0;
    if (away) return;
    const now = seconds();
    const reach = (c: Colony, x: number, y: number, w: number, h: number) => c.x + c.size * 1.7 > x && c.x - c.size * 1.7 < x + w && c.y + c.size * 1.7 > y && c.y - c.size * 1.7 < y + h;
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
      gl.uniform4fv(kinds, some.flatMap((c) => [c.kind, c.luck, c.rot, c.gone ? Math.max(0, 1 - (now - c.gone) / 8) : 1]));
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
    const chance = Math.random();
    const kind = chance < 0.5 ? 0 : chance < 0.82 ? 1 : 2;
    since ||= now;
    colonies.push({ x: Math.round(x), y: Math.round(y), size: Math.round(size * (kind === 2 ? 0.55 : 1) * (1 + rot * 0.14)), born: Math.round(now * 100) / 100, kind, luck: Math.round(Math.random() * 1000) / 1000, rot });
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

  // Au doigt, c'est le défilement qui sème, à des endroits au hasard de l'écran.
  const touch = matchMedia('(hover: none)');
  let at = scrollY;
  let slid = 0;
  addEventListener('scroll', () => {
    before = null;
    if (scrollY < top || scrollY + innerHeight > top + height) { place(); cancelAnimationFrame(frame); draw(); }
    slid += Math.min(Math.abs(scrollY - at), 200);
    at = scrollY;
    if (!touch.matches || slid < 60) return;
    slid = 0;
    sow(between(-0.5, 0.5) * width, scrollY + between(0.08, 0.92) * innerHeight, Math.random() < 0.4 ? between(70, 115) : between(24, 60));
  }, { passive: true });

  const again = () => {
    away = !!document.querySelector('.rest');
    if (away) return;
    at = scrollY;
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
  // La page d'abord, la moisissure ensuite.
  const go = () => setTimeout(() => void start(holder, canvas, gl).catch(() => {}), 200);
  if (document.readyState === 'complete') go(); else addEventListener('load', go, { once: true });
}
