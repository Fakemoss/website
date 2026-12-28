// ESSAI C, à enlever ou à finir : une moisissure pâle sur le noir de l'écran d'entrée, sous la souris, et d'elle-même au bord.
import { vertex, fragment, load, urls } from './mould';
const MOST = 40;
const between = (a: number, b: number) => a + Math.random() * (b - a);
const start = async (screen: HTMLElement) => {
  const canvas = Object.assign(document.createElement('canvas'), { className: 'enter-rot' });
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: false });
  if (!gl) return;
  const images = await Promise.all(urls.map(load));
  const pale = fragment
    .replace(/const vec3 DARK[^;]*;/, 'const vec3 DARK = vec3(.13, .14, .115), OLIVE = vec3(.36, .39, .30), AMBER = vec3(.62, .58, .45);')
    .replace(/const vec3 DUST[^;]*;/, 'const vec3 DUST = vec3(.56, .59, .50), STAIN = vec3(.2, .21, .17), GLOW = vec3(.03, .035, .03);')
    .replace('.12 + .26 * ripe', '.03 + .10 * ripe');
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, pale]] as const) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;
  gl.useProgram(program);
  const at = (name: string) => gl.getUniformLocation(program, name);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 2, 0, 0, 2]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(gl.getAttribLocation(program, 'p'));
  gl.vertexAttribPointer(gl.getAttribLocation(program, 'p'), 2, gl.FLOAT, false, 0, 0);
  const texture = (unit: number, name: string, wrap: number) => {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.uniform1i(at(name), unit);
    for (const [key, value] of [[gl.TEXTURE_WRAP_S, wrap], [gl.TEXTURE_WRAP_T, wrap], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, key, value);
  };
  images.forEach((image, unit) => { texture(unit, ['shade', 'height', 'order'][unit], gl.REPEAT); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image); });
  texture(3, 'texts', gl.CLAMP_TO_EDGE);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  const [w, h] = [innerWidth, innerHeight];
  // Plus pâle derrière le nom, la chaîne et « Enter ».
  const [cols, rows] = [64, 64];
  const wide = Math.min(w * 0.46, 300);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, cols, rows, 0, gl.RED, gl.UNSIGNED_BYTE, Uint8Array.from({ length: cols * rows }, (_, i) => {
    const d = Math.hypot(((i % cols + 0.5) / cols - 0.5) * w / wide, ((Math.floor(i / cols) + 0.5) / rows - 0.5) * h / 170);
    return 255 * 0.8 * Math.min(1, Math.max(0, 1.55 - d));
  }));
  const scale = Math.min(devicePixelRatio, 1.4);
  canvas.width = Math.round(w * scale); canvas.height = Math.round(h * scale);
  gl.viewport(0, 0, canvas.width, canvas.height);
  gl.uniform2f(at('size'), w, h); gl.uniform2f(at('from'), -w / 2, 0); gl.uniform2f(at('sheet'), w, h);
  screen.append(canvas);
  const spots: { x: number; y: number; size: number; born: number; luck: number }[] = [];
  const sow = (x: number, y: number, size: number) => {
    if (spots.length >= MOST || spots.some((s) => Math.hypot(s.x - x, s.y - y) < (s.size + size) * 0.45)) return;
    spots.push({ x, y, size, born: performance.now(), luck: Math.random() });
  };
  let before: { x: number; y: number } | null = null, walked = 0, next = 0, drawn = 0;
  screen.addEventListener('pointermove', (e) => {
    walked += before ? Math.hypot(e.clientX - before.x, e.clientY - before.y) : 0;
    before = { x: e.clientX, y: e.clientY };
    if (walked < 55) return;
    walked = 0;
    sow(e.clientX - w / 2 + between(-40, 40), e.clientY + between(-40, 40), Math.random() < 0.35 ? between(80, 130) : between(26, 70));
  }, { passive: true });
  const step = (now: number) => {
    if (!canvas.isConnected) return gl.getExtension('WEBGL_lose_context')?.loseContext();
    requestAnimationFrame(step);
    if (screen.matches('.fall, .leave')) return;
    // D'elle-même, lentement, loin du nom.
    if (now > next && spots.length < 14) {
      next = now + between(900, 1900);
      const angle = between(0, 6.28);
      sow(Math.cos(angle) * w * between(0.36, 0.52), h / 2 + Math.sin(angle) * h * between(0.36, 0.52), between(35, Math.min(120, w * 0.2)));
    }
    if (now - drawn < 40) return;
    drawn = now;
    gl.uniform1i(at('count'), spots.length);
    if (!spots.length) return;
    gl.uniform4fv(at('spots'), spots.flatMap((s) => [s.x, s.y, s.size, Math.min(28, (now - s.born) / 1000 * 1.7)]));
    gl.uniform3fv(at('kinds'), spots.flatMap((s) => [s.luck, 0, 1]));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
  requestAnimationFrame(step);
};
const screen = document.querySelector<HTMLElement>('.enter');
if (screen && new URLSearchParams(location.search).get('enter') === 'c' && !matchMedia('(prefers-reduced-motion: reduce)').matches) void start(screen).catch(() => {});
