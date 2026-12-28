// Sur le noir de l'écran d'entrée (Enter.astro), la même moisissure que derrière le site, en pâle : sous la souris, et d'elle-même, lentement, depuis les bords.
// Elle ne compte pas dans la pourriture du site, et disparaît avec le noir.
import { PIECE, prepare, ROOM } from './mould';

const MOST = 26; // colonies à la fois
const ALONE = 9; // dont celles qui viennent d'elles-mêmes
const SPEED = 1.7; // on ne reste pas longtemps ici : elle vit plus vite…
const RIPE = 28; // … et s'arrête une fois mûre, en secondes
const between = (a: number, b: number) => a + Math.random() * (b - a);
/** x : depuis le milieu de l'écran ; born : en ms. */
interface Spot { x: number; y: number; size: number; born: number; luck: number }

const start = async (screen: HTMLElement) => {
  const canvas = Object.assign(document.createElement('canvas'), { className: 'enter-rot' });
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: false, preserveDrawingBuffer: true, powerPreference: 'low-power' });
  const uniforms = gl && await prepare(gl, true);
  if (!gl || !uniforms || !screen.isConnected) return;
  const [size, from, sheet, count, spots, kinds] = uniforms;
  let [w, h, scale] = [0, 0, 1];
  let whole = true; // tout est à repeindre
  const place = () => {
    [w, h] = [innerWidth, innerHeight];
    scale = Math.min(devicePixelRatio, 1.4, Math.sqrt(3e6 / (w * h)));
    canvas.width = Math.round(w * scale);
    canvas.height = Math.round(h * scale);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(size, w, h);
    gl.uniform2f(from, -w / 2, 0);
    gl.uniform2f(sheet, w, h);
    // Plus discrète autour du nom, de la chaîne et de « Enter ».
    const cells = 64;
    const wide = Math.min(w * 0.46, 300);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, cells, cells, 0, gl.RED, gl.UNSIGNED_BYTE, Uint8Array.from({ length: cells * cells }, (_, i) => {
      const far = Math.hypot(((i % cells + 0.5) / cells - 0.5) * w / wide, ((Math.floor(i / cells) + 0.5) / cells - 0.5) * h / 170);
      return 255 * 0.85 * Math.min(1, Math.max(0, 1.6 - far));
    }));
    whole = true;
  };
  place();
  addEventListener('resize', place);
  screen.append(canvas);

  const colonies: Spot[] = [];
  const sow = (x: number, y: number, size: number) => {
    if (colonies.length >= MOST || colonies.some((c) => Math.hypot(c.x - x, c.y - y) < (c.size + size) * 0.55)) return;
    colonies.push({ x, y, size, born: performance.now(), luck: Math.random() });
  };
  let before: { x: number; y: number } | null = null;
  let [walked, next, drawn] = [0, 0, 0];
  screen.addEventListener('pointermove', (e) => {
    walked += before ? Math.hypot(e.clientX - before.x, e.clientY - before.y) : 0;
    before = { x: e.clientX, y: e.clientY };
    if (walked < 75) return;
    walked = 0;
    sow(e.clientX - w / 2 + between(-40, 40), e.clientY + between(-40, 40), Math.random() < 0.3 ? between(70, 115) : between(24, 60));
  }, { passive: true });

  const age = (c: Spot, now: number) => (now - c.born) / 1000 * SPEED;
  const step = (now: number) => {
    if (!canvas.isConnected) { // on est entré
      removeEventListener('resize', place);
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return;
    }
    requestAnimationFrame(step);
    if (now - drawn < 40 || screen.matches('.fall, .leave')) return;
    if (now > next && colonies.length < ALONE) {
      next = now + between(1000, 2200);
      const angle = between(0, 6.28);
      sow(Math.cos(angle) * w * between(0.38, 0.52), h / 2 + Math.sin(angle) * h * between(0.38, 0.52), between(35, Math.min(110, w * 0.18)));
    }
    // Seuls les carrés où quelque chose pousse encore sont repeints.
    for (let y = 0; y < h; y += PIECE) for (let x = 0; x < w; x += PIECE) {
      const here = colonies.filter((c) => Math.abs(c.x + w / 2 - x - PIECE / 2) < c.size * 1.7 + ROOM + PIECE / 2 + 1 && Math.abs(c.y - y - PIECE / 2) < c.size * 1.7 + ROOM + PIECE / 2 + 1);
      if (!here.length || !(whole || here.some((c) => age(c, drawn) < RIPE))) continue;
      const [left, right] = [Math.round(x * scale), Math.round((x + PIECE) * scale)];
      const [low, high] = [canvas.height - Math.round((y + PIECE) * scale), canvas.height - Math.round(y * scale)];
      gl.scissor(left, low, right - left, high - low);
      gl.uniform1i(count, here.length);
      gl.uniform4fv(spots, here.flatMap((c) => [c.x, c.y, c.size, Math.min(age(c, now), RIPE)]));
      gl.uniform3fv(kinds, here.flatMap((c) => [c.luck, 0, 1]));
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    whole = false;
    drawn = now;
  };
  requestAnimationFrame(step);
};

const screen = document.querySelector<HTMLElement>('.enter');
if (screen && !matchMedia('(prefers-reduced-motion: reduce), (forced-colors: active)').matches) void start(screen).catch(() => {});
