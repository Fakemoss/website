// En quittant l'écran d'entrée (Enter.astro), le marbre s'effondre : le nom se fissure et tombe en morceaux, heurte la chaîne, qui cède à son tour.
import { JOINTS, shapes } from './moss';

const GRAVITY = 1500; // px/s²
const FADE = 2; // le noir a fini de s’effacer (Enter.astro), en s
const CRACK = 0.4; // la pierre se fissure et tremble avant de céder, en s
const GAP = 13; // l'articulation de la chaîne 2 où elle est déjà cassée (moss.ts)
const STEP = 1 / 240;
const BEND = 9; // longueur, de part et d'autre d'une articulation, où la chaîne se plie, en px
const short = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));
const between = (a: number, b: number) => a + Math.random() * (b - a);

type Piece = { image: HTMLCanvasElement; x: number; y: number; vx: number; vy: number; turn: number; spin: number; wait: number; hit: boolean };
type Node = { x: number; y: number; px: number; py: number; x0: number; y0: number };

const sheet = (width: number, height: number) => {
  const canvas = Object.assign(document.createElement('canvas'), { width: Math.max(1, width), height: Math.max(1, height) });
  return { canvas, ctx: canvas.getContext('2d')! };
};

/** Sépare le nom en lettres, puis chaque lettre en un à trois morceaux aux bords irréguliers. */
const shatter = (source: HTMLCanvasElement, box: DOMRect) => {
  const { width: w, height: h } = source;
  const ratio = w / box.width;
  const data = source.getContext('2d')!.getImageData(0, 0, w, h).data;
  const label = new Int16Array(w * h);
  // En sable, les lettres se reconnaissent à la pierre d'avant, un peu élargie pour les grains.
  const shape = shapes.get(source);
  const full = shape ? new Uint8Array(w * h) : null;
  if (shape && full) for (let y = 0; y < shape.h; y++) for (let x = 0; x < shape.w; x++) if (shape.from[(y * shape.w + x) * 4 + 3] >= 40) full[(y + Math.round(shape.pad * shape.ratio)) * w + x] = 1;
  const there = (p: number) => full ? full[p] === 1 : data[p * 4 + 3] >= 40;
  const zones: { left: number; right: number; top: number; bottom: number; size: number }[] = [];
  const stack: number[] = [];
  for (let start = 0; start < w * h; start++) {
    if (label[start] || !there(start)) continue;
    const zone = { left: w, right: 0, top: h, bottom: 0, size: 0 };
    zones.push(zone);
    label[start] = zones.length;
    stack.push(start);
    while (stack.length) {
      const p = stack.pop()!;
      const [x, y] = [p % w, Math.floor(p / w)];
      zone.left = Math.min(zone.left, x); zone.right = Math.max(zone.right, x); zone.top = Math.min(zone.top, y); zone.bottom = Math.max(zone.bottom, y); zone.size++;
      for (const q of [x && p - 1, x < w - 1 && p + 1, y && p - w, y < h - 1 && p + w]) if (q && !label[q] && there(q)) { label[q] = zones.length; stack.push(q); }
    }
  }
  const pieces: Piece[] = [];
  zones.forEach((zone, n) => {
    if (zone.size < 30) return;
    const [zw, zh] = [zone.right - zone.left + 1, zone.bottom - zone.top + 1];
    const count = zone.size < 330 * ratio ** 2 ? 1 : Math.round(between(1.7, zone.size > 700 * ratio ** 2 ? 3.4 : 2.3));
    const seeds = Array.from({ length: count }, (_, i) => ({ x: zone.left + zw * between(0.15, 0.85), y: zone.top + zh * (i + between(0.25, 0.75)) / count }));
    const phase = between(0, 9);
    const parts = seeds.map(() => ({ ...sheet(zw, zh), pixels: new ImageData(zw, zh), sum: [0, 0, 0] }));
    for (let y = zone.top; y <= zone.bottom; y++) for (let x = zone.left; x <= zone.right; x++) {
      const p = y * w + x;
      if (label[p] !== n + 1) continue;
      // La cassure ondule un peu, comme dans la pierre.
      const [u, v] = [x / ratio, y / ratio];
      const [dx, dy] = [(2 * Math.sin(v * 0.42 + phase) + 0.45 * Math.sin(v * 1.3 + u * 0.4)) * ratio, (2 * Math.sin(u * 0.38 + phase * 2) + 0.45 * Math.sin(u * 1.2 + phase)) * ratio];
      let [best, first, second] = [0, Infinity, Infinity];
      seeds.forEach((seed, i) => {
        const d = Math.hypot(x + dx - seed.x, y + dy - seed.y);
        if (d < first) [second, first, best] = [first, d, i];
        else if (d < second) second = d;
      });
      const part = parts[best];
      const q = ((y - zone.top) * zw + x - zone.left) * 4;
      const shade = second - first < 1.3 * ratio ? 0.62 : 1; // la tranche, dans l'ombre
      for (let c = 0; c < 3; c++) part.pixels.data[q + c] = data[p * 4 + c] * shade;
      part.pixels.data[q + 3] = data[p * 4 + 3];
      part.sum[0] += x; part.sum[1] += y; part.sum[2]++;
    }
    const late = between(0, 0.34);
    for (const { ctx, pixels, sum } of parts) {
      if (sum[2] < 20) continue;
      ctx.putImageData(pixels, 0, 0);
      // Chaque morceau tourne autour de son centre.
      const [cx, cy] = [sum[0] / sum[2], sum[1] / sum[2]];
      const reach = Math.ceil(Math.hypot(zw, zh));
      const { canvas, ctx: own } = sheet(reach * 2, reach * 2);
      own.drawImage(ctx.canvas, reach - (cx - zone.left), reach - (cy - zone.top));
      const low = (cy - zone.top) / zh; // le bas cède en premier
      pieces.push({ image: canvas, x: box.left + cx / ratio, y: box.top + cy / ratio, vx: between(-26, 26), vy: 0, turn: 0, spin: between(-1.5, 1.5), wait: CRACK + late + (1 - low) * 0.14, hit: false });
    }
  });
  return { pieces, ratio };
};

/** La chaîne : des maillons rigides, reliés par leurs articulations. */
const rope = (source: HTMLCanvasElement, box: DOMRect, joints: number[], wide: number) => {
  const { width: w, height: h } = source;
  const ratio = w / box.width;
  const data = source.getContext('2d')!.getImageData(0, 0, w, h).data;
  const middle = (x: number) => {
    let [sum, n] = [0, 0];
    for (let y = 0; y < h; y++) if (data[(y * w + Math.min(w - 1, Math.round(x * ratio))) * 4 + 3] > 150) { sum += y; n++; }
    return n ? sum / n / ratio : box.height / 2;
  };
  const node = (x: number): Node => { const [a, b] = [box.left + x, box.top + middle(x)]; return { x: a, y: b, px: a, py: b, x0: a, y0: b }; };
  // Là où la chaîne est déjà cassée, les deux parties tombent chacune de leur côté.
  const gap = joints[GAP];
  return [[0, ...joints.filter((x) => x <= gap)], [...joints.filter((x) => x >= gap), wide]].filter((part) => part.length > 1).map((part) => ({ nodes: part.map(node), xs: part }));
};

/** Un canvas WebGL qui dessine l'image de la chaîne le long d'une bande. Renvoie null si l'appareil ne sait pas faire. */
const strips = (image: HTMLCanvasElement, width: number, height: number) => {
  const canvas = Object.assign(document.createElement('canvas'), { width, height });
  const gl = canvas.getContext('webgl', { premultipliedAlpha: true, antialias: true });
  if (!gl) return null;
  const program = gl.createProgram()!;
  for (const [type, code] of [
    [gl.VERTEX_SHADER, 'attribute vec4 a;uniform vec2 s;varying vec2 v;void main(){v=a.zw;gl_Position=vec4(a.x/s.x*2.-1.,1.-a.y/s.y*2.,0.,1.);}'],
    [gl.FRAGMENT_SHADER, 'precision mediump float;varying vec2 v;uniform sampler2D t;void main(){vec4 c=texture2D(t,v);gl_FragColor=c*smoothstep(.42,.62,c.a);}' /* sans l'ombre portée */]
  ] as const) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, code);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  const place = gl.getAttribLocation(program, 'a');
  gl.enableVertexAttribArray(place);
  gl.vertexAttribPointer(place, 4, gl.FLOAT, false, 0, 0);
  gl.uniform2f(gl.getUniformLocation(program, 's'), innerWidth, innerHeight);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
  for (const [key, value] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, key, value);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  return {
    canvas,
    clear: () => gl.clear(gl.COLOR_BUFFER_BIT),
    strip: (points: number[]) => {
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(points), gl.DYNAMIC_DRAW);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, points.length / 4);
    }
  };
};

export const collapse = (screen: HTMLElement, done: () => void) => {
  const [name, chain] = screen.querySelectorAll<HTMLCanvasElement>('.enter-name canvas, .enter-chain canvas');
  if (!name || !chain) return false;
  const [nameBox, chainBox] = [name, chain].map((c) => c.getBoundingClientRect());
  const { pieces, ratio } = shatter(name, nameBox);
  const wide = Number(chain.dataset.width);
  const source = sheet(chain.width, chain.height);
  source.ctx.drawImage(chain, 0, 0);
  const parts = rope(source.canvas, chainBox, JOINTS[2].map((x) => x / 1076 * wide), wide);

  const dpr = Math.min(devicePixelRatio || 1, 2);
  const { canvas, ctx } = sheet(innerWidth * dpr, innerHeight * dpr);
  const ribbon = strips(source.canvas, canvas.width, canvas.height);
  if (!ribbon) return false;
  for (const layer of [ribbon.canvas, canvas]) {
    layer.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none';
    screen.append(layer);
  }
  name.style.visibility = chain.style.visibility = 'hidden';
  screen.classList.add('fall');

  // Des éclats de pierre, qui partent des cassures.
  const crumbs = Array.from({ length: 54 }, () => {
    const from = pieces[Math.floor(Math.random() * pieces.length)];
    const size = Math.random() < 0.8 ? between(0.6, 1.5) : between(1.8, 3);
    return { x: from.x + between(-14, 14), y: from.y + between(-16, 16), vx: between(-60, 60), vy: between(-70, 20), size, shape: Array.from({ length: 6 }, () => between(0.45, 1.05)), turn: between(0, 6), spin: between(-7, 7), wait: from.wait - between(0, 0.16), tone: Math.round(between(150, 232)) };
  });

  // Le sable qui coule des morceaux pendant qu'ils tombent.
  const sandy = shapes.get(name)?.sandy() ?? 0;
  const sand = Array.from({ length: Math.round(900 * sandy) }, () => ({ from: pieces[Math.floor(Math.random() * pieces.length)], links: Math.random() < 0.35, x: 0, y: 0, vx: 0, vy: 0, wait: between(0.05, 1.25), size: between(0.6, 1.3), tone: between(0.72, 1), out: false }));
  let hurt = Infinity; // quand la chaîne est touchée
  let [clock, owed, last, left] = [0, 0, 0, 0];
  const step = (t: number, dt: number) => {
    for (const p of pieces) {
      if (t < p.wait) continue;
      p.vy += GRAVITY * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.turn += p.spin * dt;
      if (p.hit) continue;
      for (const { nodes } of parts) for (const n of nodes) if (Math.abs(n.x - p.x) < 20 && p.y > n.y - 16) {
        // Le morceau heurte la chaîne : il ralentit, bascule, et l'entraîne vers le bas.
        if (!p.hit) { p.vy *= 0.5; p.spin += Math.sign(p.x - n.x || 1) * between(0.8, 2.6); p.vx += Math.sign(p.x - n.x || 1) * between(8, 40); hurt = Math.min(hurt, t); }
        p.hit = true;
        n.py -= 2.4;
      }
    }
    for (const c of crumbs) if (t >= c.wait) { c.vy += GRAVITY * dt; c.x += c.vx * dt; c.y += c.vy * dt; c.turn += c.spin * dt; }
    for (const s of sand) {
      if (t < s.wait) continue;
      if (!s.out) {
        s.out = true;
        const { nodes } = parts[Math.floor(Math.random() * parts.length)];
        const n = nodes[Math.floor(Math.random() * nodes.length)];
        Object.assign(s, s.links ? { x: n.x + between(-14, 14), y: n.y + between(-6, 8), vx: between(-9, 9), vy: 0 } : { x: s.from.x + between(-13, 13), y: s.from.y + between(-15, 15), vx: s.from.vx * 0.4 + between(-14, 14), vy: s.from.vy * 0.35 });
      }
      s.vy += (420 - s.vy * 1.1) * dt; s.x += s.vx * dt; s.y += s.vy * dt; // léger, l'air le retient
    }
    if (t < hurt) return;
    parts.forEach(({ nodes }, k) => {
      // Les deux bouts lâchent l'un après l'autre.
      const free = [t > hurt + (k ? 0.1 : 0.2), t > hurt + (k ? 0.26 : 0.07)];
      nodes.forEach((n, i) => {
        if ((!i && !free[0]) || (i === nodes.length - 1 && !free[1])) return;
        const [vx, vy] = [(n.x - n.px) * 0.998, (n.y - n.py) * 0.998];
        n.px = n.x; n.py = n.y; n.x += vx; n.y += vy + GRAVITY * dt * dt;
      });
      const pull = (a: Node, b: Node, stiff: number, min = false) => {
        const [dx, dy] = [b.x - a.x, b.y - a.y];
        const [now, rest] = [Math.hypot(dx, dy) || 1, Math.hypot(b.x0 - a.x0, b.y0 - a.y0)];
        if (min && now > rest * 0.975) return;
        const move = (now - (min ? rest * 0.975 : rest)) / now * 0.5 * stiff;
        a.x += dx * move; a.y += dy * move; b.x -= dx * move; b.y -= dy * move;
      };
      for (let round = 0; round < 8; round++) {
        for (let i = 1; i < nodes.length; i++) pull(nodes[i - 1], nodes[i], 1);
        for (let i = 2; i < nodes.length; i++) pull(nodes[i - 2], nodes[i], 1, true); // un maillon ne se replie pas sur l'autre
        if (!free[0]) { nodes[0].x = nodes[0].x0; nodes[0].y = nodes[0].y0; }
        if (!free[1]) { const n = nodes.at(-1)!; n.x = n.x0; n.y = n.y0; }
      }
    });
  };

  const draw = (t: number) => {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    for (const s of sand) if (s.out && s.y < innerHeight) {
      ctx.fillStyle = `rgba(${Math.round(226 * s.tone)}, ${Math.round(224 * s.tone)}, ${Math.round(216 * s.tone)}, ${Math.max(0, 1 - Math.max(0, t - s.wait - 0.7) / 1.3)})`;
      ctx.fillRect(s.x, s.y, s.size, s.size);
    }
    left = 0;
    ribbon.clear();
    parts.forEach(({ nodes, xs }, k) => {
      const turns = nodes.slice(1).map((b, i) => {
        const a = nodes[i];
        const turn = Math.atan2(b.y - a.y, b.x - a.x) - Math.atan2(b.y0 - a.y0, b.x0 - a.x0);
        return Math.atan2(Math.sin(turn), Math.cos(turn));
      });
      const column: number[] = [];
      turns.forEach((turn, i) => {
        const [a, from, to] = [nodes[i], xs[i], xs[i + 1] + (k === parts.length - 1 && i === turns.length - 1 ? chainBox.width - wide : 0)];
        if (Math.min(a.y, nodes[i + 1].y) < innerHeight + 60) left++;
        // Chaque maillon est rigide, sauf tout près de l'articulation, où l'angle passe doucement de l'un à l'autre : pas de coupe visible.
        const soft = Math.min(BEND, (xs[i + 1] - from) / 2);
        const rise = (nodes[i + 1].y0 - a.y0) / (xs[i + 1] - from);
        // Une surface continue : chaque colonne donne un point en haut et un en bas, partagés avec la suivante.
        for (let x = from; ; x = Math.min(to, x + 1.5)) {
          const [before, after] = [x - from, xs[i + 1] - x];
          let angle = turn;
          if (before < soft && i) angle += short(turns[i - 1] - turn) * 0.5 * (1 - before / soft);
          else if (after < soft && i < turns.length - 1) angle += short(turns[i + 1] - turn) * 0.5 * (1 - Math.max(0, after) / soft);
          const my = rise * before; // le milieu du maillon, puis sa place une fois tourné
          const [cx, cy] = [a.x + before * Math.cos(turn) - my * Math.sin(turn), a.y + before * Math.sin(turn) + my * Math.cos(turn)];
          const top = chainBox.top - a.y0 - my;
          for (const [y, v] of [[top, 0], [top + chainBox.height, 1]]) column.push(cx - y * Math.sin(angle), cy + y * Math.cos(angle), x / chainBox.width, v);
          if (x >= to) break;
        }
      });
      ribbon.strip(column);
    });
    for (const p of pieces) {
      if (p.y < innerHeight + 80) left++;
      const shake = t < p.wait ? Math.min(1, t / CRACK) * 0.7 : 0;
      ctx.setTransform(dpr, 0, 0, dpr, (p.x + between(-shake, shake)) * dpr, (p.y + between(-shake, shake)) * dpr);
      ctx.rotate(p.turn);
      const size = p.image.width / ratio;
      ctx.drawImage(p.image, -size / 2, -size / 2, size, size);
    }
    for (const c of crumbs) if (t >= c.wait && c.y < innerHeight + 10) {
      ctx.setTransform(dpr, 0, 0, dpr, c.x * dpr, c.y * dpr);
      ctx.rotate(c.turn);
      ctx.fillStyle = `rgb(${c.tone} ${c.tone - 4} ${c.tone - 14})`;
      ctx.beginPath();
      c.shape.forEach((r, i) => ctx.lineTo(Math.cos(i * 1.047) * c.size * r, Math.sin(i * 1.047) * c.size * r));
      ctx.fill();
    }
  };

  const loop = (now: number) => {
    owed += Math.min(50, now - (last || now)) / 1000; // après un à-coup, l'animation reprend où elle en était
    last = now;
    for (; owed >= STEP; owed -= STEP) { step(clock, STEP); clock += STEP; }
    draw(clock);
    if ((left || clock < FADE) && clock < 4) requestAnimationFrame(loop);
    else done();
  };
  requestAnimationFrame(loop);
  return true;
};
