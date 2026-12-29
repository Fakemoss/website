// Le dobermann de la fin (room-finale.ts), derrière le rideau violet qui se déchire. En pleine lumière (`full`), en ombre (`shadow`) ou les yeux seuls (`none`).
// `dog.bin` (compressé), sculpté par tools/dog/exporter.py : la peau, son squelette, vingt-quatre images de galop, puis le saut gueule ouverte et gueule fermée.
import { AdditiveBlending, Bone, BufferAttribute, BufferGeometry, CanvasTexture, Color, DetachedBindMode, DoubleSide, Group, HemisphereLight, Matrix4, Mesh, MeshBasicMaterial, MeshPhongMaterial, PlaneGeometry, PointLight, Scene, Skeleton, SkinnedMesh, Vector3 } from 'three';
import data from '../assets/room/dog.bin?url';
import { CURTAIN, EYE, ROOM } from './room-map';

export type Body = 'full' | 'shadow' | 'none';
/** Depuis la déchirure, en secondes : les yeux s'ouvrent, la lumière meurt, il part, il est sur nous. */
export const WHEN: Record<Body, { open: number; out: number; go: number; run: number }> = { full: { open: 0, out: 1.17, go: 0, run: 1.05 }, shadow: { open: 0.5, out: 0.95, go: 1.25, run: 2.15 }, none: { open: 0.5, out: 0.95, go: 1.25, run: 2 } };
/** Un pas de galop ; le saut commence à cette part de la course ; sa taille. */
const STRIDE = 0.36, JUMP = 0.68, SIZE = 1.12, TALL = 2.2, HALF = CURTAIN.width / 2, D = ROOM.depth;
const ease = (x: number) => { const u = Math.max(0, Math.min(1, x)); return u * u * (3 - 2 * u); };

const load = async () => {
  const r = await fetch(data); if (!r.ok || !r.body) throw new Error(String(r.status));
  const bytes = await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(), [n, faces, count, poses, head] = new Uint32Array(bytes, 0, 5); let at = 20;
  const frames = new Float32Array(bytes, at, poses * count * 12); at += frames.byteLength; const pupils = new Float32Array(bytes, at, 6); at += 24;
  // Chaque composante est rangée à la suite, tous les points d'un coup : cela se comprime mieux.
  const take = (Kind: Int16ArrayConstructor | Uint16ArrayConstructor | Int8ArrayConstructor | Uint8ArrayConstructor, size: number, of: number, by: number) => {
    const a = new Kind(bytes, at, size * of), b = new Float32Array(size * of); at += a.byteLength; for (let i = 0; i < of; i++) for (let k = 0; k < size; k++) b[i * size + k] = a[k * of + i] * by; return b;
  };
  const place = take(Int16Array, 3, n, 1 / 20000), index = Uint16Array.from(take(Uint16Array, 3, faces, 1)), normal = take(Int8Array, 3, n, 1 / 127), paint = take(Uint8Array, 4, n, 1 / 255), joints = Uint16Array.from(take(Uint8Array, 4, n, 1)), weights = take(Uint8Array, 4, n, 1 / 255), color = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) color[i * 3 + k] = paint[i * 4 + k] ** 2 * (0.12 + 0.88 * paint[i * 4 + 3]);
  const g = new BufferGeometry(); g.setIndex(new BufferAttribute(index, 1)); g.setAttribute('position', new BufferAttribute(place, 3)); g.setAttribute('normal', new BufferAttribute(normal, 3)); g.setAttribute('color', new BufferAttribute(color, 3)); g.setAttribute('skinIndex', new BufferAttribute(joints, 4)); g.setAttribute('skinWeight', new BufferAttribute(weights, 4));
  const bones = Array.from({ length: count }, () => new Bone()), mesh = new SkinnedMesh(g, new MeshPhongMaterial({ vertexColors: true, shininess: 24, specular: '#343d43' }));
  mesh.bindMode = DetachedBindMode; mesh.bind(new Skeleton(bones, bones.map(() => new Matrix4())), new Matrix4()); mesh.frustumCulled = false; mesh.rotation.order = 'YXZ'; mesh.scale.setScalar(SIZE);
  const now = new Float32Array(count * 12), blend = (a: number, b: number, k: number, into = 1) => { for (let i = 0; i < now.length; i++) { const v = frames[a * now.length + i] * (1 - k) + frames[b * now.length + i] * k; now[i] += (v - now[i]) * into; } };
  const pose = (step: number, air: number, snap: number) => {
    const f = ((step % 1) + 1) % 1 * (poses - 2), i = Math.floor(f); blend(i, (i + 1) % (poses - 2), f - i); if (air > 0) blend(poses - 2, poses - 1, snap, air);
    bones.forEach((b, j) => { const m = now.subarray(j * 12, j * 12 + 12); b.matrixWorld.set(m[0], m[1], m[2], m[3], m[4], m[5], m[6], m[7], m[8], m[9], m[10], m[11], 0, 0, 0, 1); });
  };
  /** Où est un œil, dans le couloir. */
  const pupil = (i: number, to: Vector3) => to.fromArray(pupils, i * 3).applyMatrix4(bones[head].matrixWorld).multiplyScalar(SIZE).applyEuler(mesh.rotation).add(mesh.position);
  return { mesh, pose, pupil };
};

export const buildDog = async (ahead: number, x: number, body: Body) => {
  const { open, out, go, run: RUN } = WHEN[body], skin = body === 'none' ? undefined : await load();
  const night = new Scene(), room = new Group(); room.scale.z = -1; night.add(room); if (skin) room.add(skin.mesh);
  const lamp = new PointLight('#f2fff6', 0, 0, 1), back = new PointLight('#a9ffd6', 0, 0, 1), low = new HemisphereLight('#a8d8c6', '#1a2a22', 0); room.add(lamp, back); night.add(low);
  // --- Le rideau : le noir derrière, et ses deux moitiés déchirées qui battent ---
  const hole = new Mesh(new PlaneGeometry(CURTAIN.width, TALL), new MeshBasicMaterial({ color: '#000000', side: DoubleSide })); hole.position.set(CURTAIN.x, TALL / 2, D - 0.045); room.add(hole);
  const cloth = new MeshBasicMaterial({ vertexColors: true, side: DoubleSide });
  const flaps = [-1, 1].map((s) => {
    const f = new PlaneGeometry(HALF, TALL, 12, 26), q = f.getAttribute('position'), shade = new Float32Array(q.count * 3), violet = new Color('#4327a4');
    for (let i = 0; i < q.count; i++) { const u = q.getX(i) / HALF + 0.5, y = q.getY(i), rag = 0.12 * Math.sin(y * 9) + 0.07 * Math.sin(y * 23 + s), l = 0.62 + 0.38 * Math.sin(u * 16 + 0.8); q.setXYZ(i, -s * u * (HALF + rag * u), y, 0.035 * Math.sin(u * 16)); shade.set([violet.r * l, violet.g * l, violet.b * l], i * 3); }
    f.setAttribute('color', new BufferAttribute(shade, 3)); const m = new Mesh(f, cloth), hinge = new Group(); hinge.position.set(CURTAIN.x + s * HALF, TALL / 2, D - 0.06); hinge.add(m); room.add(hinge); return { s, hinge };
  });
  // --- Les yeux dans le noir : la lumière renvoyée par le fond de l'œil, une amande claire et un halo ---
  const page = document.createElement('canvas'), ink = page.getContext('2d')!; page.width = page.height = 64;
  const halo = ink.createRadialGradient(32, 32, 0, 32, 32, 32); for (const [at, a] of [[0, 1], [0.2, 0.95], [0.3, 0.3], [0.6, 0.07], [1, 0]]) halo.addColorStop(at, `rgba(255,255,255,${a})`); ink.fillStyle = halo; ink.fillRect(0, 0, 64, 64);
  const bright = new Color('#e6ffc4'), glow = new MeshBasicMaterial({ map: new CanvasTexture(page), transparent: true, depthTest: false, depthWrite: false, blending: AdditiveBlending, side: DoubleSide });
  const eyes = [-1, 1].map((s) => { const m = new Mesh(new PlaneGeometry(1, 1), glow); m.renderOrder = 2; m.visible = false; room.add(m); return { s, m }; }), spot = new Vector3();

  return {
    night,
    /** `run` : le temps depuis la déchirure ; `lit` : la lumière du couloir. */
    live: (run: number, lit: number) => {
      const pull = Math.min(1, run / 0.13), wave = Math.exp(-run * 1.6); for (const { s, hinge } of flaps) hinge.rotation.y = -s * (0.95 * (1 - (1 - pull) ** 2) - 0.2 * (1 - wave) + 0.28 * wave * Math.sin(run * 17 + s));
      cloth.color.setScalar(lit * 2.6);
      const t = run - go, u = Math.max(0, Math.min(1, t / (RUN - go))), dark = body !== 'full', gone = run >= RUN + 0.14 || (dark && run >= RUN);
      if (skin) {
        const { mesh, pose } = skin, up = ease((u - JUMP) / (0.93 - JUMP)), burst = dark ? 0 : Math.max(0, 1 - run / 0.26), lunge = ease((run - RUN + 0.1) / 0.22), z = D + 0.35 + (ahead + 1.26 - D - 0.35) * u - 0.24 * lunge;
        mesh.visible = !gone && t >= 0; pose(t / STRIDE + 0.12, Math.max(ease(burst * 1.4), up), 0.4 * ease((run - RUN - 0.06) / 0.08));
        mesh.position.set(CURTAIN.x + (x - CURTAIN.x) * u + 0.07 * Math.sin(t * 7) * (1 - u), 0.5 * burst * (2 - burst) + (EYE - 0.93) * up + 0.03 * lunge, z); mesh.rotation.set(0, Math.PI / 2 + 0.07 * Math.sin(t * 9) * (1 - up), 0.16 * burst + 0.04 * up); mesh.updateMatrixWorld();
        lamp.position.set(x + 0.75, 2.1, z - 1.5); back.position.set(x - 1.1, 1.7, z + 0.7); low.intensity = 3.4 * lit;
        lamp.intensity = dark ? 0.35 + 1.5 * up : (34 - 14 * up) * lit; back.intensity = dark ? 5 : 26 * lit; if (dark) back.position.set(x - 0.5, 2.3, z + 1.1);
      }
      const far = Math.max(0, D - 0.1 + (ahead + 0.5 - D + 0.1) * (0.55 * u + 0.45 * u * u) - ahead), up = ease((u - 0.6) / 0.4), gait = (t / 0.3) * Math.PI * 2;
      const lids = dark && !gone ? ease((run - open) / 0.09) * (run > out + 0.08 && run < out + 0.17 ? 0.08 : 1) : 0; // ils clignent une fois, dans le noir
      glow.color.copy(bright).multiplyScalar(skin ? 0.6 : 0.55 + 0.45 * u);
      eyes.forEach(({ s, m }, i) => { // jamais plus petits qu'un point sur l'écran
        m.visible = lids > 0; let away = far;
        if (skin && t >= 0) { skin.pupil(i, spot); away = spot.z - ahead; m.position.copy(spot); m.position.x += Math.sign(spot.x - skin.mesh.position.x) * Math.max(0, away * 0.012 - 0.038); }
        else m.position.set(CURTAIN.x + (x - CURTAIN.x) * u + s * Math.max(0.048, far * 0.014), 0.78 + 0.07 * Math.sin(gait) * Math.min(1, u * 8) * (1 - up) + (EYE - 0.76) * up, D - 0.1 + far + ahead - D + 0.1);
        const size = Math.max(skin ? 0.034 : 0.05, away * 0.034); m.rotation.z = s * 0.35; m.scale.set(size, size * (0.72 - 0.2 * up) * lids, 1);
      });
    }
  };
};
export type Dog = Awaited<ReturnType<typeof buildDog>>;
