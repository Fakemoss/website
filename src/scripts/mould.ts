// La page est une boîte de Petri : la souris (ou le défilement, sur téléphone) y sème des spores.
// Chaque spore devient une colonie ronde : duvet blanc, anneaux bleu-vert ou olive, puis elle brunit, s'effondre par le milieu et laisse une auréole.
// Cette toile est derrière le contenu. La matière vient de trois images qui se répètent (ombres, relief, irrégularités).
import shadeUrl from '../assets/mould/shade.webp?url';
import heightUrl from '../assets/mould/height.webp?url';
import orderUrl from '../assets/mould/order.webp?url';

const TILE = 700; // largeur du motif, en pixels de page
const MOST = 40; // colonies à la fois
const LIFE = 78; // secondes, de la spore à la dernière trace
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
uniform vec2 kinds[${MOST}]; // sorte (0 bleu-vert, 1 olive, 2 crème), hasard
void main() {
  vec2 page = at + from; // depuis le haut et le milieu de la page
  vec2 tile = page / ${TILE}.;
  float rough = texture(order, tile * .9).r - .5;
  float beads = texture(order, tile * 2.9 + .31).r - .5;
  float h = texture(height, tile).r;
  float best = -1e3, next = -1e3, near = 0., since = 0., dead = 0., kind = 0., luck = 0., halo = 0., mark = 0.;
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
    float t = c.w;
    float front = 1. - exp(-t / 5.5);
    // Depuis combien de temps la colonie est arrivée ici : le milieu est toujours le plus vieux.
    float local = t + 5.5 * log(max(1. - min(d, .985), .015));
    float dying = clamp((t - 30. - d * 9. - h * 5. + rough * 10.) / 14., 0., 1.);
    float over = (front - d) * c.z;
    float key = dying < 1. ? over : -1e3;
    halo = max(halo, smoothstep(1.55, .7, far / (c.z * max(front, .05))) * smoothstep(0., 3., t) * (1. - smoothstep(40., 58., t)));
    float ring = smoothstep(1.02, .9, d) * (.45 + .55 * smoothstep(.55, .9, d));
    mark = max(mark, ring * smoothstep(32., 48., t) * (1. - smoothstep(54., ${LIFE}., t)));
    if (key > best) { next = best; best = key; near = d; since = local; dead = dying; kind = kinds[i].x; luck = kinds[i].y; way = off / max(far, 1.); }
    else next = max(next, key);
  }
  float s = texture(shade, tile + luck * .37).r;
  float fuzz = texture(shade, tile * 3.3 + .17).r - .6;
  float a = smoothstep(0., 9., best + fuzz * 14.);
  float ripe = clamp((since - 2.5) / 11. - h * .22 - beads * .3, 0., 1.);

  vec3 white = vec3(1.42, 1.43, 1.36);
  vec3 one = kind < .5 ? vec3(.92, 1.17, 1.06) : kind < 1.5 ? vec3(1.06, 1.24, 1.00) : vec3(1.42, 1.36, 1.12);
  vec3 two = kind < .5 ? vec3(.46, .66, .57) : kind < 1.5 ? vec3(.70, .82, .48) : vec3(1.30, 1.18, .86);
  vec3 heart = kind < .5 ? vec3(.84, .92, .74) : kind < 1.5 ? vec3(.52, .62, .34) : vec3(1.18, 1.02, .70);
  vec3 tint = mix(white, one, smoothstep(.02, .35, ripe));
  tint = mix(tint, two, smoothstep(.3, .8, ripe));
  // Les anneaux : un cœur d'une autre couleur, un fin liseré rosé, des perles blanches éparses, le bord toujours blanc.
  float inner = .42 + luck * .16;
  tint = mix(tint, heart, smoothstep(inner + .05, inner - .08, near) * smoothstep(.45, 1., ripe));
  tint = mix(tint, vec3(1.34, 1.08, .92), exp(-pow((near - inner) / .035, 2.)) * .75 * smoothstep(.5, 1., ripe));
  tint = mix(tint, white, smoothstep(.13, .33, beads + rough * .15 + (h - .5) * .1) * .6 * smoothstep(.2, .5, ripe));
  tint = mix(tint, white, smoothstep(.80, .97, near) * .85);
  // La mort : brun, puis des trous qui s'ouvrent.
  tint = mix(tint, vec3(.92, .80, .56), smoothstep(0., .4, dead) * .85);
  tint = mix(tint, vec3(.56, .47, .36), smoothstep(.35, .8, dead));
  float relief = (kind > 1.5 ? .6 : .8) + .35 * smoothstep(.2, .9, ripe);
  float body = .62 + (s - .62) * relief;
  body += dot(way, vec2(-.55, -.7)) * .13 * smoothstep(26., 0., best); // le bord est bombé
  body *= 1. - .35 * smoothstep(9., 0., best - next) * step(0., next); // un pli là où deux colonies se touchent
  a *= 1. - smoothstep(.72, .98, dead + fuzz * .2);

  float low = halo * .13 + mark * (.20 + .5 * max(rough + .15, 0.));
  low = clamp(low, 0., 1.) * (1. - a);
  vec4 seen = vec4(tint * body * a + vec3(.40, .38, .24) * low, a + low);
  color = seen * (1. - .68 * texture(texts, vec2((page.x + sheet.x * .5) / sheet.x, page.y / sheet.y)).r); // un simple voile sous les textes
}`;

const holder = document.querySelector<HTMLElement>('.mould');
const canvas = holder?.querySelector('canvas');
const gl = canvas?.getContext('webgl2', { alpha: true, antialias: false, powerPreference: 'low-power' });

const load = (src: string) => new Promise<HTMLImageElement>((resolve, reject) => {
  const image = new Image();
  image.onload = () => resolve(image);
  image.onerror = reject;
  image.src = src;
});

interface Colony { x: number; y: number; size: number; born: number; kind: number; luck: number }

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
  const uniform = (name: string) => gl.getUniformLocation(program, name);
  const [size, from, sheet, count, spots, kinds] = ['size', 'from', 'sheet', 'count', 'spots', 'kinds'].map(uniform);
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

  // Les colonies restent en place quand on change de page.
  let colonies: Colony[] = [];
  let top = 0, width = 0, height = 0, frame = 0, later = 0;

  const place = () => {
    width = document.documentElement.clientWidth;
    height = innerHeight * 2;
    top = Math.max(0, Math.round(scrollY - innerHeight / 2));
    const scale = Math.min(devicePixelRatio, 1.4); // le motif n'est pas plus fin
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
    document.querySelectorAll('.top a, .title, summary, .cut, .prose, .label, .facts dt, .facts dd, main li, main p').forEach((el) => {
      if (!el.checkVisibility()) return; // dans un onglet fermé
      const range = document.createRange();
      range.selectNodeContents(el);
      for (const box of range.getClientRects()) {
        if (!box.width) continue;
        for (let r = Math.max(0, Math.floor((box.top + scrollY) / CELL)); r < Math.min(rows, (box.bottom + scrollY) / CELL); r++) {
          map.fill(1, r * cols + Math.max(0, Math.floor(box.left / CELL)), r * cols + Math.max(0, Math.min(cols, Math.ceil(box.right / CELL))));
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
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, cols, rows, 0, gl.RED, gl.UNSIGNED_BYTE, Uint8Array.from(map, (v) => Math.min(1, v * 1.5) * 255));
    gl.uniform2f(sheet, cols * CELL, rows * CELL);
  };

  const draw = () => {
    frame = 0;
    const now = performance.now() / 1000;
    colonies = colonies.filter((c) => now - c.born < LIFE);
    const seen = colonies.filter((c) => c.y + c.size * 1.7 > top && c.y - c.size * 1.7 < top + height);
    gl.uniform2f(size, width, height);
    gl.uniform2f(from, -width / 2, top);
    gl.uniform1i(count, seen.length);
    if (seen.length) {
      gl.uniform4fv(spots, seen.flatMap((c) => [c.x, c.y, c.size, now - c.born]));
      gl.uniform2fv(kinds, seen.flatMap((c) => [c.kind, c.luck]));
    }
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    clearTimeout(later);
    // Vieillir est lent : inutile de redessiner à chaque image.
    if (seen.length) later = window.setTimeout(wake, seen.some((c) => now - c.born < 9) ? 24 : 90);
  };
  const wake = () => {
    if (frame || document.hidden) return;
    frame = requestAnimationFrame(draw);
  };

  /** Une spore tombe (x : depuis le milieu de la page). */
  const sow = (x: number, y: number, size: number) => {
    if (colonies.length >= MOST) return;
    const now = performance.now() / 1000;
    if (colonies.some((c) => now - c.born < 34 && Math.hypot(c.x - x, c.y - y) < (c.size + size) * 0.42)) return; // la place est prise
    const draw = Math.random();
    const kind = draw < 0.5 ? 0 : draw < 0.82 ? 1 : 2;
    colonies.push({ x, y, size: kind === 2 ? size * 0.55 : size, born: now, kind, luck: Math.random() });
    wake();
  };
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

  const again = () => { at = scrollY; place(); read(); wake(); };
  addEventListener('resize', again);
  document.addEventListener('visibilitychange', wake);
  document.addEventListener('astro:page-load', again);
  document.addEventListener('toggle', again, true); // un onglet qui s'ouvre déplace les textes
  canvas.addEventListener('webglcontextlost', () => { holder.hidden = true; });
  again();
}

if (holder && canvas && gl && !matchMedia('(prefers-reduced-motion: reduce), (forced-colors: active)').matches) void start(holder, canvas, gl).catch(() => {});
