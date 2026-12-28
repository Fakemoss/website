// Sous le vert de la page, un mur de béton. Il remonte là où passe la souris (ou quand on fait défiler, sur téléphone) :
// la mousse y naît, jaunit, brunit, tombe, puis le mur disparaît lentement. La couleur de la page reste --paper.
// Cette toile, derrière le contenu, ne dessine que le béton et la mousse.
import betonUrl from '../assets/beton.webp?url';
import orderUrl from '../assets/beton-green.webp?url';

const TILE = 1100; // largeur de la dalle de béton
const CELL = 16; // finesse de la carte de pousse, en pixels de page
const COLS = 256;
const ROWS = 1200;
const REACH = 190; // rayon gagné autour de la souris
const RISE = 900; // ms : lenteur du béton qui remonte
const GROW = 2000; // ms : lenteur de la mousse, qui pousse ensuite
const GREEN = 9000; // ms : le temps où tout est vert
const WITHER = 32_000; // ms : le temps de jaunir, brunir et tomber
const SINK = 24_000; // ms : le temps que le mur disparaisse, une fois la mousse tombée

const vertex = `#version 300 es
in vec2 p; out vec2 at; uniform vec2 size;
void main() { at = vec2(p.x, 1. - p.y) * size; gl_Position = vec4(p * 2. - 1., 0., 1.); }`;
// Le vert commence dans les taches et les pores (« order »), puis s'étend tant que la pousse (« field ») avance.
const fragment = `#version 300 es
precision highp float;
in vec2 at; out vec4 color;
uniform sampler2D wall, order, field; uniform vec2 from;
float worn(vec2 tile, float much) {
  vec2 uv = tile + vec2(.37, .61);
  float z = textureLod(order, uv, 1.7).r * .72 + textureLod(order, uv * 3., 1.).r * .28;
  float edge = 1. - smoothstep(.12, .68, z);
  return smoothstep(edge * .8, edge * .8 + .07, much - .02);
}
void main() {
  vec2 page = at + from; // depuis le haut et le milieu de la page
  vec2 tile = (page + vec2(${TILE / 2}., 0.)) / ${TILE}.;
  float z = texture(order, tile).r * 5.5 - 2.;
  vec4 life = texture(field, page / vec2(${COLS * CELL}., ${ROWS * CELL}.) + vec2(.5, 0.)); // mousse, âge, trace, béton
  float patchy = smoothstep(-1., 1.8, z);
  float late = 1. - smoothstep(-1.2, 2.2, z);
  float a = patchy * smoothstep(late * .75, late * .75 + .3, life.r * 1.05);
  float age = clamp(life.g * 1.7 - (1. - late) * .7, 0., 1.); // ce qui a poussé en dernier meurt en premier
  vec3 stone = texture(wall, tile).rgb * .93;
  vec3 tint = mix(vec3(.79, .85, .65), vec3(.88, .82, .62), smoothstep(0., .4, age));
  tint = mix(tint, vec3(.70, .62, .51) - .06 * smoothstep(.5, 2.5, z), smoothstep(.35, .8, age));
  a *= 1. - smoothstep(.72, 1., age);
  vec3 bare = stone * mix(vec3(1.), vec3(.74, .70, .62), life.b * patchy * .7);
  // La couleur de la page s'use comme une peinture : le béton perce par plaques, un peu en creux.
  float b = worn(tile, life.a);
  float lip = b * (1. - worn(tile - vec2(1.6, 2.2) / ${TILE}., life.a));
  float rim = worn(tile + vec2(1.2, 1.6) / ${TILE}., life.a) * (1. - b);
  vec3 seen = mix(bare, stone * tint, a) * (1. - .42 * lip);
  color = vec4(seen * b + vec3(.9, .94, .86) * rim * .35, b + rim * .35 * (1. - b));
}`;

const holder = document.querySelector<HTMLElement>('.wall');
const canvas = holder?.querySelector('canvas');
const gl = canvas?.getContext('webgl2', { alpha: true, antialias: false, powerPreference: 'low-power' });

const load = (src: string) => new Promise<HTMLImageElement>((resolve, reject) => {
  const image = new Image();
  image.onload = () => resolve(image);
  image.onerror = reject;
  image.src = src;
});

async function start(holder: HTMLElement, canvas: HTMLCanvasElement, gl: WebGL2RenderingContext) {
  const [wall, order] = await Promise.all([load(betonUrl), load(orderUrl)]);
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return; // le mur reste en béton
  gl.useProgram(program);
  const uniform = (name: string) => gl.getUniformLocation(program, name);
  const [size, from] = ['size', 'from'].map(uniform);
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
  texture(0, 'wall', gl.REPEAT);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, wall);
  texture(1, 'order', gl.REPEAT);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, order);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  texture(2, 'field', gl.CLAMP_TO_EDGE);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, COLS, ROWS, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);

  // La carte est celle du mur, pas de la page : le vert reste en place quand on change de page.
  const goal = new Float32Array(COLS * ROWS);
  const now = new Float32Array(COLS * ROWS);
  const age = new Float32Array(COLS * ROWS); // de 0 (vert) à 1 (tombé)
  const trace = new Float32Array(COLS * ROWS);
  const stone = new Float32Array(COLS * ROWS);
  const bytes = new Uint8Array(COLS * ROWS * 4);
  const rest = new Float32Array(COLS * ROWS); // ms depuis le dernier passage
  let later = 0;
  let top = 0, width = 0, height = 0, frame = 0, last = 0;
  let growing = false;
  const ease = (x: number, a: number, b: number) => { const k = Math.min(Math.max((x - a) / (b - a), 0), 1); return k * k * (3 - 2 * k); };

  const place = () => {
    width = document.documentElement.clientWidth;
    height = innerHeight * 2;
    top = Math.max(0, Math.round(scrollY - innerHeight / 2));
    const scale = Math.min(devicePixelRatio, 1.3); // la dalle n'est pas plus fine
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
  const rows = () => [Math.min(Math.floor(top / CELL), ROWS), Math.min(Math.ceil((top + height) / CELL) + 1, ROWS)];

  const draw = (time: number) => {
    frame = 0;
    const spent = Math.min(time - last, 250);
    const [rise, step] = [RISE, GROW].map((ms) => 1 - Math.exp(-spent / ms));
    last = time;
    const [first, end] = rows();
    let living = false;
    growing = false;
    for (let i = first * COLS; i < end * COLS; i++) {
      if (goal[i] || now[i] || age[i] || stone[i]) {
        living = true;
        if (goal[i]) {
          const gap = goal[i] - stone[i];
          if (gap > 0.003) { stone[i] += gap * rise; growing ||= gap > 0.02; }
          if (stone[i] > goal[i] * 0.6 && now[i] < goal[i]) {
            now[i] += (goal[i] - now[i]) * step;
            growing ||= goal[i] - now[i] > 0.02;
          }
          rest[i] += spent;
          if (rest[i] > GREEN) age[i] = Math.min(1, age[i] + spent / WITHER);
          trace[i] = Math.max(trace[i], now[i] * 0.9 * ease(age[i], 0.55, 1));
          if (age[i] >= 1) goal[i] = 0;
        } else if (now[i]) now[i] = Math.max(0, now[i] - spent / 700); // tombée : invisible, elle s'efface avant de pouvoir renaître
        else if (age[i]) age[i] = Math.max(0, age[i] - spent / 700);
        else {
          stone[i] = Math.max(0, stone[i] - spent / SINK);
          if (!stone[i]) trace[i] = 0;
        }
      }
      bytes[i * 4] = now[i] * 255;
      bytes[i * 4 + 1] = age[i] * 255;
      bytes[i * 4 + 2] = trace[i] * 255;
      bytes[i * 4 + 3] = stone[i] * 255;
    }
    if (end > first) gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, first, COLS, end - first, gl.RGBA, gl.UNSIGNED_BYTE, bytes, first * COLS * 4);
    gl.uniform2f(size, width, height);
    gl.uniform2f(from, -width / 2, top);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    clearTimeout(later);
    if (growing) wake();
    else if (living) later = window.setTimeout(wake, 100); // vieillir est très lent : inutile de redessiner à chaque image
  };
  const wake = () => {
    if (frame || document.hidden) return;
    frame = requestAnimationFrame(draw);
  };

  /** Le mur remonte autour d'un point de la page. */
  const touchWall = (x: number, y: number, more: number, reach = REACH) => {
    for (let r = Math.max(0, Math.floor((y - reach) / CELL)); r <= Math.min(ROWS - 1, (y + reach) / CELL); r++) {
      for (let c = Math.max(0, Math.floor((x - reach) / CELL)); c <= Math.min(COLS - 1, (x + reach) / CELL); c++) {
        const far = Math.hypot((c + 0.5) * CELL - x, (r + 0.5) * CELL - y) / reach;
        const i = r * COLS + c;
        if (far >= 1 || (age[i] && !goal[i])) continue;
        const care = (1 - far * far) ** 2 * more;
        goal[i] = Math.min(1, Math.max(goal[i], stone[i]) + care);
        rest[i] = goal[i] === care ? 0 : Math.max(0, rest[i] * (1 - care * 2)); // repasser redonne vie à ce qui sèche
        age[i] = Math.max(0, age[i] - care * 0.8);
      }
    }
    if (!growing) last = Math.max(last, performance.now() - 100);
    wake();
  };

  let before: { x: number; y: number } | null = null;
  document.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch' || (e.target as Element).closest?.('dialog')) { before = null; return; }
    const here = { x: e.clientX - width / 2 + (COLS * CELL) / 2, y: e.clientY + scrollY };
    const moved = before ? Math.hypot(here.x - before.x, here.y - before.y) : 0;
    if (before && moved < 6) return;
    const steps = before ? Math.ceil(Math.min(moved, 1500) / 40) : 0;
    for (let s = 1; s <= steps; s++) touchWall(before!.x + ((here.x - before!.x) * s) / steps, before!.y + ((here.y - before!.y) * s) / steps, moved / steps / 230);
    before = here;
  }, { passive: true });

  // Au doigt, le défilement réveille le mur, par taches, à des endroits au hasard de l'écran.
  const touch = matchMedia('(hover: none)');
  let at = scrollY;
  let slid = 0;
  addEventListener('scroll', () => {
    before = null;
    if (scrollY < top || scrollY + innerHeight > top + height) { place(); cancelAnimationFrame(frame); draw(performance.now()); }
    slid += Math.min(Math.abs(scrollY - at), 200);
    at = scrollY;
    if (!touch.matches || slid < 70) return;
    slid = 0;
    touchWall((COLS * CELL) / 2 + (Math.random() - 0.5) * width, scrollY + (0.1 + Math.random() * 0.8) * innerHeight, 0.7 + Math.random() * 0.3, 110 + Math.random() * 100);
  }, { passive: true });
  const again = () => { at = scrollY; place(); wake(); };
  addEventListener('resize', again);
  document.addEventListener('visibilitychange', wake);
  document.addEventListener('astro:after-swap', again);
  canvas.addEventListener('webglcontextlost', () => { holder.hidden = true; });
  place();
  wake();
}

if (holder && canvas && gl && !matchMedia('(prefers-reduced-motion: reduce), (forced-colors: active)').matches) void start(holder, canvas, gl).catch(() => {});
