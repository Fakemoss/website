// La fin (room-finale.ts) : le rideau violet se déchire sur du noir, deux yeux s'y allument, la lumière meurt, ils foncent sur le visiteur. On ne voit jamais le chien, on l'entend.
import { AdditiveBlending, CanvasTexture, Color, DoubleSide, Group, Mesh, MeshBasicMaterial, MeshPhongMaterial, PlaneGeometry, PointLight, HemisphereLight, Scene } from 'three';
import { CURTAIN, EYE, ROOM } from './room-map';

/** Depuis la déchirure, en secondes : les yeux s'ouvrent, la lumière meurt, ils partent, ils sont sur nous. */
export const OPEN = 0.5, OUT = 0.95, GO = 1.25, RUN = 2;
const TALL = 2.2, HALF = CURTAIN.width / 2, D = ROOM.depth;
const ease = (x: number) => { const u = Math.max(0, Math.min(1, x)); return u * u * (3 - 2 * u); };

export const buildDog = (ahead: number, x: number) => {
  const night = new Scene(), room = new Group(); room.scale.z = -1; night.add(room);
  const lamp = new PointLight('#e8fff4', 0, 0, 1), low = new HemisphereLight('#a8d8c6', '#1a2a22', 0); lamp.position.set(x + 0.75, 2.3, D - 2); room.add(lamp); night.add(low);
  // --- Le rideau : le noir derrière, et ses deux moitiés déchirées qui battent ---
  const hole = new Mesh(new PlaneGeometry(CURTAIN.width, TALL), new MeshBasicMaterial({ color: '#000000', side: DoubleSide })); hole.position.set(CURTAIN.x, TALL / 2, D - 0.045); room.add(hole);
  const cloth = new MeshPhongMaterial({ color: '#35208a', specular: '#1d1440', side: DoubleSide });
  const flaps = [-1, 1].map((s) => {
    const f = new PlaneGeometry(HALF, TALL, 8, 22), q = f.getAttribute('position');
    for (let i = 0; i < q.count; i++) { const u = q.getX(i) / HALF + 0.5, y = q.getY(i), rag = 0.12 * Math.sin(y * 9) + 0.07 * Math.sin(y * 23 + s); q.setXYZ(i, -s * u * (HALF + rag * u), y, 0.035 * Math.sin(u * 16)); }
    f.computeVertexNormals(); const m = new Mesh(f, cloth), hinge = new Group(); hinge.position.set(CURTAIN.x + s * HALF, TALL / 2, D - 0.06); hinge.add(m); room.add(hinge); return { s, hinge };
  });
  // --- Les yeux : la lumière renvoyée par le fond de l'œil, une amande claire et un halo ---
  const page = document.createElement('canvas'), ink = page.getContext('2d')!; page.width = page.height = 64;
  const halo = ink.createRadialGradient(32, 32, 0, 32, 32, 32); for (const [at, a] of [[0, 1], [0.2, 0.95], [0.3, 0.3], [0.6, 0.07], [1, 0]]) halo.addColorStop(at, `rgba(255,255,255,${a})`); ink.fillStyle = halo; ink.fillRect(0, 0, 64, 64);
  const glow = new MeshBasicMaterial({ map: new CanvasTexture(page), color: '#e6ffc4', transparent: true, depthTest: false, depthWrite: false, blending: AdditiveBlending, side: DoubleSide }), bright = new Color('#e6ffc4');
  const eyes = [-1, 1].map((s) => { const m = new Mesh(new PlaneGeometry(1, 1), glow); m.renderOrder = 2; room.add(m); return { s, m }; });

  return {
    night,
    /** `run` : le temps depuis la déchirure ; `lit` : la lumière du couloir. */
    live: (run: number, lit: number) => {
      const pull = Math.min(1, run / 0.13), wave = Math.exp(-run * 1.6); for (const { s, hinge } of flaps) hinge.rotation.y = -s * (0.95 * (1 - (1 - pull) ** 2) - 0.1 * (1 - wave) + 0.28 * wave * Math.sin(run * 17 + s));
      lamp.intensity = 26 * lit; low.intensity = 3 * lit; cloth.emissive.set('#1a0d4c').multiplyScalar(lit * 1.6);
      const u = Math.max(0, Math.min(1, (run - GO) / (RUN - GO))), z = D - 0.1 + (ahead + 0.5 - D + 0.1) * (0.55 * u + 0.45 * u * u), far = z - ahead, up = ease((u - 0.6) / 0.4), gait = ((run - GO) / 0.3) * Math.PI * 2;
      const lids = ease((run - OPEN) / 0.09) * (run > OUT + 0.08 && run < OUT + 0.17 ? 0.08 : 1); // ils clignent une fois, dans le noir
      glow.color.copy(bright).multiplyScalar(0.55 + 0.45 * u);
      for (const { s, m } of eyes) { // jamais plus petits qu'un point sur l'écran
        const size = Math.max(0.05, far * 0.034); m.visible = lids > 0 && run < RUN;
        m.position.set(CURTAIN.x + (x - CURTAIN.x) * u + s * Math.max(0.048, far * 0.014), 0.78 + 0.07 * Math.sin(gait) * Math.min(1, u * 8) * (1 - up) + (EYE - 0.76) * up, z);
        m.rotation.z = s * 0.35 + 0.1 * Math.sin(gait * 0.5) * (1 - up); m.scale.set(size, size * (0.72 - 0.2 * up) * lids, 1);
      }
    }
  };
};
export type Dog = ReturnType<typeof buildDog>;
