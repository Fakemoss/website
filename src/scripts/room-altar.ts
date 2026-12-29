// Ce qui apparaît dans la dernière cabine du bloc, une fois la personne partie : un cercle de charbon, six bougies rouges, son t-shirt pendu.
// Rien ne l'annonce, sauf un peu de lumière sous la porte. « Blow » souffle les bougies, deux par deux ; elles restent éteintes jusqu'à la prochaine visite.
import { AdditiveBlending, BoxGeometry, BufferAttribute, BufferGeometry, CanvasTexture, Color, CylinderGeometry, DoubleSide, Euler, Group, Matrix4, Mesh, MeshBasicMaterial, NearestFilter, PlaneGeometry, Quaternion, SRGBColorSpace, Sprite, SpriteMaterial, Vector3 } from 'three';
import type { Door } from './room-build';
import type { Noise, Spot } from './room-tasks';

type V = [number, number, number];
interface Body { x: number; z: number; turn: number; tilt: number }
interface Kit { group: Group; light: (at: V, normal: V) => V; photo: CanvasImageSource; door: Door; back: number; out: number; mid: number; z0: number; z1: number }

const RADIUS = 0.4, HEIGHTS = [0.1, 0.12, 0.085, 0.11, 0.095, 0.13];

export const buildAltar = ({ group, light, photo, door, back, out, mid, z0, z1 }: Kit) => {
  const all = new Group(), center = { x: back + out * 1.08, z: mid };
  all.visible = false; group.add(all);
  let seed = 11;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const sheet = (w: number, h: number, draw: (pen: CanvasRenderingContext2D) => void) => {
    const board = Object.assign(document.createElement('canvas'), { width: w, height: h });
    draw(board.getContext('2d')!);
    return Object.assign(new CanvasTexture(board), { magFilter: NearestFilter, colorSpace: SRGBColorSpace });
  };
  /** Cinq pointes, la première vers le mur du fond. */
  const tip = (i: number) => { const a = (i * Math.PI * 2) / 5; return { x: center.x - out * Math.cos(a) * RADIUS, z: center.z + Math.sin(a) * RADIUS }; };

  // --- Le charbon : des morceaux cassés, jamais deux pareils, le long du cercle et de l'étoile ---
  {
    const p: number[] = [], c: number[] = [], at = new Vector3(), n = new Vector3();
    const lump = (x: number, z: number, size: number) => {
      const long = size * (0.7 + rnd() * 0.9), flat = size * (0.45 + rnd() * 0.45), turn = new Quaternion().setFromEuler(new Euler((rnd() - 0.5) * 0.7, rnd() * 7, (rnd() - 0.5) * 0.7));
      const g = new BoxGeometry(long, flat, size * (0.5 + rnd() * 0.5)).toNonIndexed(), pos = g.attributes.position, tone = 0.022 + rnd() * 0.035;
      g.applyMatrix4(new Matrix4().compose(new Vector3(x, flat * 0.42, z), turn, new Vector3(1, 1, 1)));
      for (let i = 0; i < pos.count; i++) {
        at.fromBufferAttribute(pos, i); n.fromBufferAttribute(g.attributes.normal, i);
        const l = light([at.x, Math.max(0.01, at.y), at.z], [n.x, n.y, n.z]);
        p.push(at.x, at.y, at.z); c.push(...l.map((v) => v * tone * (1 + Math.max(0, n.y) * 0.9)));
      }
    };
    const near = (v: number, by: number) => v + (rnd() - 0.5) * by;
    for (let i = 0; i < 118; i++) { const a = near((i / 118) * Math.PI * 2, 0.05), r = near(RADIUS, 0.05); lump(center.x + Math.cos(a) * r, center.z + Math.sin(a) * r, 0.026 + rnd() * 0.022); }
    for (let i = 0; i < 5; i++) {
      const [a, b] = [tip(i), tip(i + 2)];
      for (let k = 1; k < 30; k++) { const u = near(k / 30, 0.02); lump(near(a.x + (b.x - a.x) * u, 0.022), near(a.z + (b.z - a.z) * u, 0.022), 0.019 + rnd() * 0.017); }
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(p), 3)); g.setAttribute('color', new BufferAttribute(new Float32Array(c), 3));
    all.add(new Mesh(g, new MeshBasicMaterial({ vertexColors: true, side: DoubleSide })));
  }

  // --- Le t-shirt, sur un cintre, pendu au mur du fond : le même que sur la personne, son dos vers nous ---
  const cloth = new Group();
  {
    const [w, h] = [96, 108], one = 0.0066, map = sheet(w, h, (pen) => {
      pen.strokeStyle = '#9aa39d'; pen.lineWidth = 1.5; // le cintre
      pen.beginPath(); pen.moveTo(48, 1); pen.lineTo(48, 10); pen.lineTo(30, 17); pen.moveTo(48, 10); pen.lineTo(66, 17); pen.stroke();
      const tee = new Path2D('M38 12 Q48 19 58 12 L72 18 Q80 24 84 48 L88 60 L74 65 L70 50 L71 82 L73 106 Q48 110 23 106 L25 82 L26 50 L22 65 L8 60 L12 48 Q16 24 24 18 Z');
      pen.fillStyle = '#17181b'; pen.fill(tee);
      pen.save(); pen.clip(tee);
      for (const [x0, y0, x1, y1, k] of [[27, 48, 31, 106, 0.09], [42, 74, 38, 108, 0.07], [56, 70, 60, 108, 0.08], [69, 46, 66, 104, 0.1], [14, 40, 19, 62, 0.1], [82, 40, 78, 62, 0.1], [36, 14, 28, 30, 0.08]]) { pen.strokeStyle = `rgba(190,205,200,${k})`; pen.lineWidth = 3; pen.beginPath(); pen.moveTo(x0, y0); pen.lineTo(x1, y1); pen.stroke(); }
      pen.globalCompositeOperation = 'lighten'; pen.drawImage(photo, 34, 34, 54, 41, 21, 26, 54, 41);
      pen.restore();
      pen.strokeStyle = 'rgba(120,130,126,.5)'; pen.lineWidth = 1; pen.beginPath(); pen.moveTo(38, 13); pen.quadraticCurveTo(48, 20, 58, 13); pen.stroke();
    });
    const g = new PlaneGeometry(w * one, h * one, 8, 6), pos = g.attributes.position, c: number[] = [];
    for (let i = 0; i < pos.count; i++) {
      const [x, y] = [pos.getX(i), pos.getY(i) - (h * one) / 2];
      pos.setXYZ(i, x, y, 0.03 + Math.cos(x * 5) * 0.03 + Math.sin(x * 26 + y * 5) * 0.008 * Math.min(1, -y * 3));
      c.push(...light([back + out * 0.06, 1.98 + y, mid + x], [out, 0, 0]).map((v) => 0.3 + v * 0.8));
    }
    g.setAttribute('color', new BufferAttribute(new Float32Array(c), 3));
    // x local : la droite de qui le regarde ; z local : vers la porte. (La pièce est ensuite retournée en z.)
    cloth.add(new Mesh(g, new MeshBasicMaterial({ map, vertexColors: true, alphaTest: 0.5, side: DoubleSide })));
    const nail = new Mesh(new CylinderGeometry(0.008, 0.008, 0.05, 6).rotateX(Math.PI / 2), new MeshBasicMaterial({ color: '#6d7a72' }));
    nail.position.z = 0.025;
    const holder = new Group();
    holder.matrixAutoUpdate = false; holder.matrix.makeBasis(new Vector3(0, 0, out), new Vector3(0, 1, 0), new Vector3(out, 0, 0)).setPosition(back + out * 0.005, 1.98, mid);
    holder.add(cloth, nail); all.add(holder);
  }

  // --- La lumière : des halos doux, sans vraie lampe ---
  const halo = sheet(64, 64, (pen) => {
    const g = pen.createRadialGradient(32, 32, 0, 32, 32, 32);
    for (const [k, a] of [[0, 1], [0.25, 0.62], [0.5, 0.27], [0.75, 0.07], [1, 0]]) g.addColorStop(k, `rgba(255,255,255,${a})`);
    pen.fillStyle = g; pen.fillRect(0, 0, 64, 64);
  });
  Object.assign(halo, { magFilter: 1006 });
  const glow = (color: string, map = halo) => new MeshBasicMaterial({ map, color, transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false, side: DoubleSide });
  const deep = 1.7 - 0.06, lit: { mesh: Mesh<PlaneGeometry, MeshBasicMaterial>; much: number }[] = [];
  /** Une nappe de lumière, coupée aux bords du mur : `u` et `v` disent où tombe son centre. */
  const pool = (w: number, h: number, u: number, v: number, size: number, much: number, matrix: Matrix4) => {
    const g = new PlaneGeometry(w, h), uv = g.attributes.uv;
    for (let i = 0; i < 4; i++) uv.setXY(i, ((uv.getX(i) - u) * w) / size + 0.5, ((uv.getY(i) - v) * h) / size + 0.5);
    const mesh = new Mesh(g.applyMatrix4(matrix), glow('#ff8a3c')); all.add(mesh); lit.push({ mesh, much });
  };
  const x = back + (out * deep) / 2, wide = z1 - z0 - 0.06, along = out > 0 ? center.x - back : 0;
  pool(deep + 0.3, wide, (out > 0 ? along : deep + 0.3 - 1.08) / (deep + 0.3), 0.5, 1.9, 0.6, new Matrix4().makeRotationX(-Math.PI / 2).setPosition(x + out * 0.15, 0.006, mid)); // le sol, et un peu sous la porte
  for (const z of [z0 + 0.032, z1 - 0.032]) pool(deep, 1.5, along / deep, 0.08, 2.1, 0.5, new Matrix4().makeTranslation(x, 0.76, z));
  pool(wide, 2, 0.5, 0.15, 2.7, 0.42, new Matrix4().makeRotationY(Math.PI / 2).setPosition(back + out * 0.012, 1.02, mid));

  // --- Les bougies ---
  const spark = sheet(7, 12, (pen) => {
    const rows = ['...o...', '...o...', '...o...', '..oyo..', '..oyo..', '..yyo..', '.oywyo.', '.oywyo.', '.oywyo.', '.oywyo.', '..oyo..', '...b...'], ink: Record<string, string> = { o: '#ff7a1e', y: '#ffd35a', w: '#fffbe2', b: '#5a6cff' };
    rows.forEach((row, j) => [...row].forEach((k, i) => { if (ink[k]) { pen.fillStyle = ink[k]; pen.fillRect(i, j, 1, 1); } }));
  });
  const puff = sheet(16, 16, (pen) => { const g = pen.createRadialGradient(8, 8, 0, 8, 8, 8); g.addColorStop(0, 'rgba(205,220,212,.55)'); g.addColorStop(1, 'rgba(205,220,212,0)'); pen.fillStyle = g; pen.fillRect(0, 0, 16, 16); });
  const candles = [...Array(5).keys()].map(tip).concat(center).map(({ x, z }, i) => {
    const tall = HEIGHTS[i], g = new CylinderGeometry(0.027, 0.029, tall, 9, 3).translate(0, tall / 2, 0), hot = new Color('#ff5a22'), red = new Color('#8e140c');
    const paint = (on: boolean) => {
      const c: number[] = [];
      for (let k = 0; k < g.attributes.position.count; k++) { const up = g.attributes.position.getY(k) / tall, tone = red.clone().lerp(hot, on ? up ** 2 * 0.85 : 0).multiplyScalar(on ? 0.85 + up * 0.5 : 0.62); c.push(tone.r, tone.g, tone.b); }
      g.setAttribute('color', new BufferAttribute(new Float32Array(c), 3));
    };
    paint(true);
    const body = new Mesh(g, new MeshBasicMaterial({ vertexColors: true })), wick = new Mesh(new CylinderGeometry(0.003, 0.003, 0.016, 4).translate(0, tall + 0.008, 0), new MeshBasicMaterial({ color: '#14100c' }));
    const wax = new Mesh(new CylinderGeometry(0.04 + (i % 3) * 0.006, 0.046 + (i % 3) * 0.006, 0.008, 9).translate(0, 0.004, 0), new MeshBasicMaterial({ color: '#6d0f09' }));
    const flame = new Sprite(new SpriteMaterial({ map: spark, transparent: true, depthWrite: false })), aura = new Sprite(new SpriteMaterial({ map: halo, color: '#ff9a48', transparent: true, blending: AdditiveBlending, depthWrite: false }));
    flame.center.set(0.5, 0); flame.position.y = tall + 0.006; aura.position.y = tall + 0.03; aura.scale.setScalar(0.34);
    const smoke = [0, 1, 2, 3].map(() => { const s = new Sprite(new SpriteMaterial({ map: puff, transparent: true, opacity: 0, depthWrite: false })); s.visible = false; return s; });
    const whole = new Group(); whole.position.set(x, 0, z); whole.add(body, wick, wax, aura, flame, ...smoke); all.add(whole);
    return { x, z, tall, on: true, wait: -1, since: 0, flame, aura, smoke, paint };
  });

  let [bright, pause] = [1, 0], glide: { me: Body; t: number; from: Body; to: Body } | undefined;
  const blow = (me: Body) => {
    self.noise('blow'); pause = candles.filter((c) => c.on).length > 2 ? 1.05 : 2;
    candles.filter((c) => c.on).sort((a, b) => Math.hypot(a.x - me.x, a.z - me.z) - Math.hypot(b.x - me.x, b.z - me.z)).slice(0, 2).forEach((c, i) => { c.wait = 0.28 + i * 0.22; });
  };
  const self = {
    noise: (() => () => {}) as (what: Noise) => () => void,
    get lit() { return all.visible ? candles.filter((c) => c.on).length : -1; },
    /** La personne est partie : la cabine a changé. */
    show: () => { all.visible = true; },
    /** Le regard se penche sur le cercle avant de souffler : on ne marche pas pendant ce temps. */
    get still() { return !!glide; },
    /** Entre deux souffles, aucun mot : on ne ferme pas la porte par erreur. */
    get busy() { return !!glide || pause > 0; },
    /** De l'intérieur de la cabine, ou du seuil en regardant par terre. */
    spots: (me: Body): Spot[] => {
      const ahead = (me.x - door.x) * out;
      if (!all.visible || glide || pause > 0 || !candles.some((c) => c.on) || (me.x - back) * out < 0 || me.z < z0 || me.z > z1) return [];
      if (ahead > 0 && (ahead > 0.8 || door.open < 0.6 || me.tilt > -0.3)) return [];
      return [{ word: 'blow', x: me.x - out * 0.5, z: me.z, act: () => {
        const open = door.open > 0.6, face = (-out * Math.PI) / 2, turn = me.turn + Math.atan2(Math.sin(face - me.turn), Math.cos(face - me.turn));
        glide = { me, t: 0, from: { x: me.x, z: me.z, turn: me.turn, tilt: me.tilt }, to: { x: door.x + out * (open ? 0.32 : -0.16), z: mid, turn, tilt: open ? -0.74 : -0.95 } };
      } }];
    },
    live: (time: number, dt: number, calm: boolean) => {
      if (!all.visible) return;
      pause = Math.max(0, pause - dt);
      if (glide) {
        const { me, from, to } = glide, far = Math.hypot(to.x - from.x, to.z - from.z) + Math.abs(to.turn - from.turn) + Math.abs(to.tilt - from.tilt);
        glide.t = Math.min(1, glide.t + dt / (calm || far < 0.1 ? 0.01 : 0.65));
        const k = glide.t ** 2 * (3 - 2 * glide.t);
        for (const key of ['x', 'z', 'turn', 'tilt'] as const) me[key] = from[key] + (to[key] - from[key]) * k;
        if (glide.t >= 1) { glide = undefined; blow(me); }
      }
      candles.forEach((c, i) => {
        if (c.wait >= 0 && c.on) { c.wait -= dt; if (c.wait < 0) { c.on = false; c.paint(false); } }
        c.flame.visible = c.aura.visible = c.on;
        if (c.on) {
          const blown = c.wait >= 0 ? 1 : 0, beat = calm ? 0 : Math.sin(time * 9 + i * 2.1) * 0.06 + Math.sin(time * 23 + i) * 0.04;
          c.flame.scale.set(0.034 * (1 - blown * 0.3), 0.06 * (1 + beat) * (1 - blown * 0.45), 1); c.flame.material.rotation = calm ? 0 : Math.sin(time * 3.1 + i * 1.7) * 0.07 + blown * 0.7;
          c.aura.material.opacity = 0.34 * (1 + beat) * (1 - blown * 0.5);
        } else if (c.since < 5) {
          c.since += dt;
          c.smoke.forEach((s, k) => {
            const u = (c.since - k * 0.42) / 2.6;
            s.visible = u > 0 && u < 1;
            if (s.visible) { s.position.set(calm ? 0 : Math.sin(u * 5 + i + k) * 0.035 * u, c.tall + 0.03 + (calm ? 0.05 : u * 0.6), 0); s.scale.setScalar(0.035 + u * 0.12); s.material.opacity = Math.sin(Math.PI * Math.sqrt(u)) * 0.6; }
          });
        }
      });
      const want = candles.filter((c) => c.on).length / candles.length;
      bright += (want - bright) * Math.min(1, dt * 5);
      const beat = calm ? 1 : 1 + Math.sin(time * 7.3) * 0.035 + Math.sin(time * 17.1) * 0.025;
      for (const { mesh, much } of lit) { mesh.material.opacity = much * bright * beat; mesh.visible = bright > 0.01; }
      cloth.rotation.z = calm ? 0 : Math.sin(time * 0.8) * 0.012;
    }
  };
  return self;
};
export type Altar = ReturnType<typeof buildAltar>;
