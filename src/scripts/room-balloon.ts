// Un préservatif pris au distributeur devient une bombe à eau. Devant le lavabo rond, « Fill » : il se gonfle sous le robinet le plus proche ; puis « Throw » : il part où l'on regarde, éclate, et laisse une tache mouillée qui coule et sèche. Un à la fois.
import { BufferAttribute, CanvasTexture, Color, DoubleSide, Group, LatheGeometry, Matrix4, Mesh, MeshBasicMaterial, NearestFilter, type Object3D, PlaneGeometry, Raycaster, SRGBColorSpace, SphereGeometry, TorusGeometry, Vector2, Vector3 } from 'three';
import { BASIN, EYE, TAPS } from './room-map';
import type { Body, Noise, Spot } from './room-tasks';
import { foil } from './room-traces';

/** Se tourner vers le robinet, se remplir, venir en main ; la vitesse du lancer ; combien de temps la tache met à sécher. */
const TURN = 0.45, FILL = 2.5, HAND = 0.35, SPEED = 6.4, DRY = 42;
const soft = (x: number) => { const u = Math.max(0, Math.min(1, x)); return u * u * (3 - 2 * u); };

/** Par terre : l'étui déchiré, ou l'anneau après l'éclat (`ring`). */
export interface Scrap { x: number; z: number; turn: number; ring: boolean }
const SCRAPS = 12;

export const buildBalloon = (group: Group) => {
  let seed = 3; const some = () => { const v = Math.sin(++seed * 12.9898) * 43758.5453; return v - Math.floor(v); };

  // --- Le ballon : l'anneau et le col en haut, l'eau en bas ; le col est l'origine ---
  const skin = new MeshBasicMaterial({ vertexColors: true, transparent: true, side: DoubleSide, depthWrite: false }), belly = new LatheGeometry([[0.36, 0.36], [0.42, 0.3], [0.36, 0.24], [0.27, 0.16], [0.24, -0.1], [0.25, -0.42], [0.34, -0.78], [0.56, -1.16], [0.82, -1.62], [0.97, -2.15], [1, -2.65], [0.88, -3.2], [0.58, -3.62], [0.24, -3.78], [0.13, -3.9], [0, -3.98]].map(([r, y]) => new Vector2(r, y)), 18);
  { const { position: p, normal: n } = belly.attributes, c: number[] = [], rim = new Color('#c79a4e'), film = new Color('#e6d9b0'), wet = new Color('#a9cdb6'), pale = new Color('#f4fbe9'); // l'anneau doré, le latex, et l'eau au travers
    for (let i = 0; i < p.count; i++) { const y = p.getY(i), l = Math.max(0, 0.55 * n.getX(i) + 0.35 * n.getY(i) + 0.2), t = (y > 0.2 ? rim : y > -1 ? film : wet).clone().lerp(pale, l * 0.6).multiplyScalar(0.82 + 0.18 * n.getY(i)); c.push(t.r, t.g, t.b, y > 0.2 ? 1 : y > -1 ? 0.66 : 0.6); }
    belly.setAttribute('color', new BufferAttribute(new Float32Array(c), 4)); }
  const body = new Mesh(belly, skin), glint = new Mesh(new SphereGeometry(0.1, 7, 5).scale(1, 2.6, 0.4).translate(-0.5, -2.2, 0.74), new MeshBasicMaterial({ color: '#fffef6', transparent: true, opacity: 0.85 }));
  const whole = new Group(); whole.add(body, glint); whole.visible = false; group.add(whole);

  // --- Ce qui gicle, la tache, et ce qui reste du latex ---
  const water = new MeshBasicMaterial({ color: '#c9f0e4', transparent: true, opacity: 0.85 }), bead = new SphereGeometry(0.011, 5, 4);
  const spray = Array.from({ length: 30 }, () => { const m = new Mesh(bead, water); m.visible = false; group.add(m); return { m, v: new Vector3() }; });
  const stain = () => {
    const board = Object.assign(document.createElement('canvas'), { width: 72, height: 72 }), pen = board.getContext('2d')!; pen.fillStyle = '#fff';
    const blot = (x: number, y: number, r: number) => { pen.beginPath(); for (let i = 0; i <= 18; i++) { const a = (i / 18) * Math.PI * 2, k = r * (0.8 + 0.2 * Math.sin(a * 3 + seed) + 0.12 * Math.sin(a * 7 + seed * 2)); pen.lineTo(x + Math.cos(a) * k, y + Math.sin(a) * k); } pen.fill(); };
    blot(36, 35, 19); for (let i = 0; i < 20; i++) { const a = some() * 7, d = 17 + some() * 17; blot(36 + Math.cos(a) * d, 35 + Math.sin(a) * d, 0.8 + 3.6 * some() * (1 - (d - 17) / 24)); }
    return Object.assign(new CanvasTexture(board), { magFilter: NearestFilter, colorSpace: SRGBColorSpace });
  };
  const marks: { mark: Group; wet: MeshBasicMaterial; runs: { m: Mesh; long: number; late: number }[]; t: number }[] = [], scraps: { m: Mesh; from: number; t: number; ring: boolean }[] = [];
  const latex = new MeshBasicMaterial({ color: '#b89a5c', side: DoubleSide }), wrapper = foil(0);
  const ringed = () => new Mesh(new TorusGeometry(0.022, 0.0045, 5, 12).rotateX(Math.PI / 2), latex), torn = () => { const m = new Mesh(new PlaneGeometry(0.09, 0.09).rotateX(-Math.PI / 2), wrapper); m.geometry.setAttribute('color', new BufferAttribute(new Float32Array(12).fill(0.85), 3)); return m; };

  let step: 'none' | 'fill' | 'hand' | 'fly' = 'none', t = 0, burst = -1, sway = 0, swing = 0, hush = () => {}, from: Body = { x: 0, z: 0, turn: 0, tilt: 0 }, tap = { x: 0, z: 0 };
  const speed = new Vector3(), spot = new Vector3(), ray = new Raycaster(), away = new Vector3(), dir = new Vector3(), right = new Vector3(), up = new Vector3();
  let targets: Object3D[] = [];
  const flip = (v: Vector3) => v.set(v.x, v.y, -v.z); // le plan est en miroir de la scène
  const cast = (at: Vector3, way: Vector3, far: number) => { ray.set(at, way); ray.near = 0; ray.far = far; return ray.intersectObjects(targets, false)[0]; };
  const frame = (me: Body) => { const [s, c, k, h] = [Math.sin(me.turn), Math.cos(me.turn), Math.cos(me.tilt), Math.sin(me.tilt)]; dir.set(s * k, h, c * k); right.set(c, 0, -s); up.set(-s * h, k, -c * h); };
  /** Où il est tenu : en bas à droite de la vue. */
  const palm = (me: Body, low: number, into: Vector3) => { frame(me); return into.set(me.x, EYE - low, me.z).addScaledVector(dir, 0.56).addScaledVector(right, 0.1).addScaledVector(up, -0.07); };

  /** Il éclate contre ce qu'il touche ; `point` et `normal` sont ceux de la scène. */
  const splash = (point: Vector3, normal: Vector3, on?: Object3D) => {
    const n = flip(normal.clone()), p = flip(point.clone());
    burst = 0; for (const s of spray) { s.m.visible = true; s.m.position.copy(p).addScaledVector(n, 0.03); s.m.scale.setScalar(0.5 + some() * 1.1); s.v.set(some() - 0.5, some() * 0.8 - 0.15, some() - 0.5).multiplyScalar(3.1).addScaledVector(n, 0.5 + 1.5 * some()); }
    const scrap = ringed(); scrap.position.copy(p).addScaledVector(n, 0.1); scrap.rotation.y = some() * 6; group.add(scrap); scraps.push({ m: scrap, from: scrap.position.y, t: 0, ring: true });
    if (self.struck(p) || !on || !group.parent) return;
    // la tache se pose sur une surface plane : la plus grande qui tienne ici
    const wall = Math.abs(normal.y) < 0.7, top = wall ? new Vector3(0, 1, 0).addScaledVector(normal, -normal.y).normalize() : new Vector3(1, 0, 0).addScaledVector(normal, -normal.x).normalize(), side = top.clone().cross(normal), back = normal.clone().negate();
    const size = [0.27, 0.19, 0.11].find((r) => [[1, 0], [-1, 0], [0, 1], [0, -1]].every(([a, b]) => { const hit = cast(point.clone().addScaledVector(side, a * r).addScaledVector(top, b * r).addScaledVector(normal, 0.1), back, 0.2); return hit && Math.abs(hit.distance - 0.1) < 0.02 && hit.object === on; }));
    if (!size) return;
    const mark = new Group(), wet = new MeshBasicMaterial({ map: stain(), color: '#04170e', transparent: true, opacity: 0.58, depthWrite: false, side: DoubleSide }), run = new MeshBasicMaterial({ color: '#04170e', transparent: true, opacity: 0.42, depthWrite: false, side: DoubleSide });
    mark.add(new Mesh(new PlaneGeometry(size * 2.1, size * 2.1), wet));
    const runs = wall ? Array.from({ length: 7 }, (_, i) => { const m = new Mesh(new PlaneGeometry(0.009 + 0.012 * some(), 1).translate(0, -0.5, 0), run); m.position.set((i / 6 - 0.5) * size * 0.95 + (some() - 0.5) * 0.03, -size * (0.3 + 0.2 * some()), 0.001); m.scale.y = 0.001; mark.add(m); // une goutte s'arrête où finit la surface
      const want = size * (0.7 + 2 * some() ** 2), start = point.clone().addScaledVector(side, m.position.x).addScaledVector(top, m.position.y).addScaledVector(normal, 0.1); let long = 0;
      while (long < want) { const hit = cast(start.clone().addScaledVector(top, -long - 0.02), back, 0.2); if (!hit || hit.object !== on || Math.abs(hit.distance - 0.1) > 0.02) break; long += 0.02; }
      return { m, long, late: some() * 1.6 }; }) : [];
    mark.matrix.copy(new Matrix4().makeBasis(side, top, normal).setPosition(point.clone().addScaledVector(normal, 0.014))); mark.matrix.decompose(mark.position, mark.quaternion, mark.scale); mark.renderOrder = 2; group.parent.add(mark); mark.updateMatrixWorld(true); on.attach(mark); // sur une porte, elle tourne avec elle
    marks.push({ mark, wet, runs, t: 0 });
  };

  const self = {
    noise: (() => () => {}) as (what: Noise, loud?: number, side?: number) => () => void,
    /** Combien on en a en poche, et en prendre un. */
    left: (() => 0) as () => number, spend: () => {},
    /** Le majordome : l'a-t-on atteint en vol ; et quand ça éclate sur lui, il réagit (room-butler.ts). */
    touches: (() => false) as (p: Vector3) => boolean, struck: (() => false) as (p: Vector3) => boolean,
    /** Ceux d'avant restent quand on recommence. */
    get scraps(): Scrap[] { return scraps.map(({ m, ring }) => ({ x: m.position.x, z: m.position.z, turn: m.rotation.y, ring })).slice(-SCRAPS); },
    litter: (before: Scrap[]) => { for (const { x, z, turn, ring } of before) { const m = ring ? ringed() : torn(); m.position.set(x, 0.01, z); m.rotation.y = turn; group.add(m); scraps.push({ m, from: 0.01, t: 9, ring }); } },
    get still() { return step === 'fill'; }, get held() { return step === 'hand'; }, get step() { return step; },
    get state() { return { step, marks: marks.length, at: [spot.x, spot.y, spot.z].map((v) => +v.toFixed(2)) }; },
    /** La fin commence : il disparaît des mains. */
    lose: () => { if (step === 'none') return; hush(); step = 'none'; whole.visible = false; },
    /** Devant le lavabo, tant qu'on ne regarde pas l'eau. */
    spots: (me: Body): Spot[] => step !== 'none' || !self.left() || me.tilt < -0.42 || Math.hypot(me.x - BASIN.x, me.z - BASIN.z) > 1.2 ? [] : [{ word: 'fill', x: BASIN.x, z: BASIN.z, act: () => {
      self.spend(); step = 'fill'; t = 0; from = { ...me }; tap = TAPS.map((a) => ({ x: BASIN.x + Math.sin(a) * 0.32, z: BASIN.z + Math.cos(a) * 0.32 })).sort((a, b) => Math.hypot(a.x - me.x, a.z - me.z) - Math.hypot(b.x - me.x, b.z - me.z))[0];
      self.noise('tear', 0.35); const scrap = torn();
      scrap.position.set(me.x + (some() - 0.5) * 0.3, EYE - 0.6, me.z + (some() - 0.5) * 0.3); scrap.rotation.y = some() * 6; group.add(scrap); scraps.push({ m: scrap, from: scrap.position.y, t: 0, ring: false });
    } }],
    throw: (me: Body, low: number) => {
      palm(me, low, spot); step = 'fly'; t = 0; speed.copy(dir).multiplyScalar(SPEED).addScaledVector(up, 0.9); self.noise('blow', 0.5);
      targets = []; group.parent?.traverseVisible((o) => { const m = o as Mesh; if (!m.isMesh || o === body || o === glint) return; const s = Array.isArray(m.material) ? m.material[0] : m.material; if (!s.transparent) targets.push(o); });
    },
    live: (dt: number, me: Body, low: number, hidden: boolean, calm: boolean) => {
      t += dt;
      if (step === 'fill') {
        const k = soft(t / TURN), turn = Math.atan2(tap.x - from.x, tap.z - from.z), far = Math.hypot(tap.x - from.x, tap.z - from.z); me.x = from.x; me.z = from.z;
        me.turn = from.turn + Math.atan2(Math.sin(turn - from.turn), Math.cos(turn - from.turn)) * k; me.tilt = from.tilt + (-Math.atan2(0.66, far) - from.tilt) * k;
        if (t > TURN && t - dt <= TURN) hush = self.noise('pour', 0.8);
        const u = Math.min(1, Math.max(0, (t - TURN) / FILL)), r = 0.014 + 0.036 * u ** 0.6, shake = calm ? 0 : Math.sin(t * 23) * 0.05 * u * (1 - u * 0.5);
        whole.visible = t > TURN * 0.6; whole.position.set(tap.x, 1.035, tap.z); whole.rotation.set(shake * 0.7, me.turn, shake * 0.4); whole.scale.set(r * (0.8 + 0.2 * u + shake), r * (1.25 - 0.27 * u - shake), r * (0.8 + 0.2 * u + shake)); spot.copy(whole.position);
        if (t > TURN + FILL) { hush(); self.noise('tap', 0.3); step = 'hand'; t = 0; sway = 0.35; }
      } else if (step === 'hand') {
        const at = palm(me, low, away), k = calm ? 1 : soft(t / HAND), pull = Math.max(-0.5, Math.min(0.5, (at.x - whole.position.x) * right.x + (at.z - whole.position.z) * right.z)) * (k < 1 ? 0 : 5);
        swing += (-sway * 90 - swing * 5 - pull * 30) * dt; sway = Math.max(-0.5, Math.min(0.5, sway + swing * dt)); // l'eau ballotte
        whole.visible = !hidden; whole.position.lerpVectors(spot, at, k); whole.rotation.set(0, me.turn, calm ? 0 : sway); const w = calm ? 0 : Math.sin(t * 9) * 0.02 + sway * 0.12; whole.scale.set(0.05 * (1 + w), 0.05 * (1 - w), 0.05 * (1 + w)); if (k >= 1) spot.copy(at);
      } else if (step === 'fly') {
        const go = Math.min(dt, 0.05), next = away.copy(spot).addScaledVector(speed, go).setY(spot.y + speed.y * go - 4.9 * go * go), way = flip(next.clone()).sub(flip(spot.clone())), far = way.length(); speed.y -= 9.8 * go; way.normalize();
        const hit = cast(flip(spot.clone()), way, far + 0.05);
        const him = !hit && self.touches(next); if (hit || him || next.y < 0.03 || t > 3) {
          const normal = hit?.face ? hit.face.normal.clone().transformDirection(hit.object.matrixWorld) : him ? way.clone().negate() : new Vector3(0, 1, 0); if (normal.dot(way) > 0) normal.negate();
          step = 'none'; whole.visible = false; const p = hit ? hit.point : flip(next.clone()), side = Math.sin(Math.atan2(p.x - me.x, -p.z - me.z) - me.turn) * 0.7; self.noise('splash', 1 / (1 + Math.hypot(p.x - me.x, -p.z - me.z) * 0.22), side); splash(p, normal, hit?.object); targets = [];
        } else { spot.copy(next); whole.position.copy(spot); whole.rotation.set(t * 7, me.turn, t * 3); const w = Math.sin(t * 26) * 0.16; whole.scale.set(0.054 * (1 + w), 0.044 * (1 - w), 0.054 * (1 + w)); }
      }
      if (burst >= 0) { burst += dt; for (const { m, v } of spray) if (m.visible) { v.y -= 9.8 * dt; m.position.addScaledVector(v, dt); if (m.position.y < 0.01 || calm) m.visible = false; } if (burst > 2) { burst = -1; for (const { m } of spray) m.visible = false; } }
      for (const s of scraps) if (s.t < 2) { s.t += dt; s.m.position.y = calm ? 0.01 : Math.max(0.01, s.from - 3.2 * s.t * s.t); }
      for (const m of marks) { if (m.t > DRY) continue; m.t += dt; const dry = 1 - soft((m.t - 9) / (DRY - 9)); m.wet.opacity = 0.58 * dry; for (const r of m.runs) { r.m.scale.y = Math.max(0.001, r.long * (calm ? 1 : 1 - Math.exp(-Math.max(0, m.t - r.late) * 0.8))); (r.m.material as MeshBasicMaterial).opacity = 0.42 * dry; } if (m.t > DRY) m.mark.removeFromParent(); }
    }
  };
  return self;
};
export type Balloon = ReturnType<typeof buildBalloon>;
