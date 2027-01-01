// Un corps et son squelette. Les pièces viennent de MakeHuman (CC0), serrées dans un petit fichier : points, normales, os, poids, et les creux à encrer.
// Une pose ne dit pas l'angle de chaque os : elle dit où sont le bassin, les mains et les pieds, et vers où regardent le buste et la tête. Les coudes et les genoux suivent, à la taille de chacun.
import { Bone, BufferAttribute, BufferGeometry, Group, Matrix4, Quaternion, Skeleton, SkinnedMesh, Vector3 } from 'three';
import { inked, outlined, type Ink } from './ink';
import { at, type Flat } from './poses';

interface Head { n: number; t: number; lo: number[]; hi: number[]; bones: [string, number, number, number, number][] }
/** Ce qui emporte les ailes, la queue et les cheveux : vitesses dans le sens du corps, hauteur, temps. */
export interface Drift { vx: number; vy: number; y: number; beat: number }
export interface Flesh { head: Head; geometry: BufferGeometry }

export const fetchFlesh = async (url: string): Promise<Flesh> => {
  const r = await fetch(url);
  if (!r.ok || !r.body) throw new Error(`${url} ${r.status}`);
  const raw = await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(), long = new DataView(raw).getUint32(0, true);
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(raw, 4, long))) as Head, { n, t, lo, hi } = head;
  let o = 4 + long;
  const cut = (size: number) => { const from = o; o += size; return raw.slice(from, o); };
  const q = new Uint16Array(cut(n * 6)), face = new Uint16Array(cut(t * 6)), normal = new Int8Array(cut(n * 3)), bone = new Uint8Array(cut(n * 4)), weight = new Uint8Array(cut(n * 4)), crease = new Uint8Array(cut(n)), painted = raw.byteLength > o, tint = painted ? new Uint8Array(cut(n * 3)) : new Uint8Array(n * 3).fill(255), kind = painted ? new Uint8Array(cut(n)) : new Uint8Array(n), p = new Float32Array(n * 3);
  for (let i = 0; i < p.length; i++) p[i] = lo[i % 3] + (q[i] / 65535) * (hi[i % 3] - lo[i % 3]);
  const geometry = new BufferGeometry();
  geometry.setIndex(new BufferAttribute(face, 1));
  geometry.setAttribute('position', new BufferAttribute(p, 3)); geometry.setAttribute('normal', new BufferAttribute(normal, 3, true));
  geometry.setAttribute('skinIndex', new BufferAttribute(bone, 4)); geometry.setAttribute('skinWeight', new BufferAttribute(weight, 4, true)); geometry.setAttribute('crease', new BufferAttribute(crease, 1, true));
  geometry.setAttribute('tint', new BufferAttribute(tint, 3, true)); geometry.setAttribute('kind', new BufferAttribute(kind, 1));
  return { head, geometry };
};

const RAD = Math.PI / 180, UP = new Vector3(0, 1, 0), EAST = new Vector3(1, 0, 0), NEAR = new Vector3(0, 0, 1);

export const buildBody = (flesh: Flesh, ink: Ink) => {
  const group = new Group(), { bones: list } = flesh.head, index = new Map(list.map(([name], i) => [name, i])), id = (name: string) => index.get(name)!;
  const rest = list.map(([, , x, y, z]) => new Vector3(x, y, z)), bones = list.map(([name]) => { const b = new Bone(); b.name = name; return b; });
  list.forEach(([, parent], i) => { bones[i].position.copy(rest[i]); if (parent >= 0) { bones[i].position.sub(rest[parent]); bones[parent].add(bones[i]); } else group.add(bones[i]); });
  const skeleton = new Skeleton(bones, rest.map((v) => new Matrix4().makeTranslation(-v.x, -v.y, -v.z)));
  const skin = new SkinnedMesh(flesh.geometry, inked(ink)), line = new SkinnedMesh(flesh.geometry, outlined(ink));
  for (const m of [line, skin]) { m.bind(skeleton, new Matrix4()); m.frustumCulled = false; group.add(m); }

  // --- Mesures prises au repos ---
  const far = (a: string, b: string) => rest[id(a)].distanceTo(rest[id(b)]), arm = far('armL', 'foreL'), fore = far('foreL', 'handL'), thigh = far('thighL', 'shinL'), shin = far('shinL', 'footL');
  const ankle = rest[id('footL')].y, sole = far('footL', 'toeL'), stand = rest[id('thighL')].y, hip = rest[0].y, leg = thigh + shin, reach = arm + fore;
  const world = list.map(() => new Quaternion()), place = list.map(() => new Vector3());
  const a = new Vector3(), b = new Vector3(), c = new Vector3(), d = new Vector3(), e = new Vector3(), pole = new Vector3(), m = new Matrix4(), m0 = new Matrix4(), q = new Quaternion(), q2 = new Quaternion();
  const turn = (out: Quaternion, yaw: number, lean: number, roll: number) => out.setFromAxisAngle(NEAR, -lean * RAD).multiply(q.setFromAxisAngle(EAST, roll * RAD)).multiply(q.setFromAxisAngle(UP, yaw * RAD));
  /** Où tombe un os, d'après celui qui le porte. */
  const put = (i: number) => { const up = list[i][1]; place[i].copy(rest[i]).sub(rest[up]).applyQuaternion(world[up]).add(place[up]); };
  const frame = (out: Matrix4, along: Vector3, side: Vector3) => { d.copy(along).normalize(); e.copy(side).addScaledVector(d, -side.dot(d)).normalize(); c.crossVectors(d, e); return out.makeBasis(d, e, c); };
  /** Tourner un os pour qu'il aille vers `along`, son pli du côté de `side`. */
  const aim = (i: number, next: number, along: Vector3, side: Vector3, side0: Vector3) => {
    b.copy(rest[next]).sub(rest[i]); frame(m0, b, side0); frame(m, along, side); world[i].setFromRotationMatrix(m.multiply(m0.transpose()));
  };
  const BACK = new Vector3(0, 0, -1), goal = new Vector3(), knee = new Vector3(), dir = new Vector3();
  const bend = (top: number, mid: number, end: number, one: number, two: number, target: Vector3, side0: Vector3) => {
    dir.copy(target).sub(place[top]); const long = Math.min(dir.length(), (one + two) * 0.998); dir.normalize();
    pole.addScaledVector(dir, -pole.dot(dir)).normalize();
    const along = (one * one - two * two + long * long) / (2 * long), off = Math.sqrt(Math.max(0, one * one - along * along));
    knee.copy(dir).multiplyScalar(along).addScaledVector(pole, off); // du haut vers le pli
    aim(top, mid, a.copy(knee), pole, side0); put(mid);
    a.copy(dir).multiplyScalar(long).sub(knee); aim(mid, end, a, pole, side0);
  };

  /** L'axe autour duquel les doigts se ferment, vers la paume : au repos, les doigts sont déjà un peu pliés de ce côté. */
  const grip = (s: string) => {
    const way = (from: string, to: string) => rest[id(to + s)].clone().sub(rest[id(from + s)]).normalize(), hinge = way('hand', 'f1').cross(way('f2', 'f3')).normalize();
    const long = way('hand', 'f1'), palm = hinge.clone().cross(long).normalize(), thumb = way('t1', 't2').cross(palm.addScaledVector(long, 0.3)).normalize();
    return { hinge, thumb };
  };
  const grips = { L: grip('L'), R: grip('R') };

  // --- Ce qui suit le corps : la queue, les ailes, les cheveux. Chacun rattrape sa place avec un peu de retard. ---
  const has = (name: string) => index.has(name), tail = list.flatMap(([name], i) => (/^q\d+$/.test(name) ? [i] : [])), link = tail.length > 1 ? rest[tail[0]].distanceTo(rest[tail[1]]) : 0;
  const bent = tail.map(() => [180, -40] as [number, number]), way = new Vector3(), was = new Vector3(), knot = (p: Flat, o: number, k: number) => { const x = k * 2.999, i = Math.floor(x), f = x - i, s = f * f * (3 - 2 * f); return p[o + i] + (p[o + i + 1] - p[o + i]) * s; };
  let faced = 0;
  const trail = (p: Flat, go: Drift, snap: boolean) => {
    place[tail[0]].copy(rest[tail[0]]).sub(rest[0]).applyQuaternion(world[0]).add(place[0]); was.copy(BACK);
    const spun = snap ? 0 : p[at.root] - faced; faced = p[at.root];
    tail.forEach((i, n) => {
      const k = n / (tail.length - 1), rate = snap ? 1 : 0.62 - 0.36 * k, own = bent[n]; own[0] -= spun * (1 - rate) * Math.max(0, 1 - k * 0.8); // quand il pivote, la queue part avec son dos
      own[0] += (knot(p, at.tail, k) + Math.sin(go.beat * 2 - k * 3.2) * 13 * k - own[0]) * rate; own[1] += (knot(p, at.tail + 4, k) + Math.sin(go.beat * 1.5 - k * 2.6) * 7 * k - go.vy * 7 * k - own[1]) * rate;
      const yaw = own[0] * RAD, up = own[1] * RAD; way.set(Math.cos(up) * Math.cos(yaw), Math.sin(up), Math.cos(up) * Math.sin(yaw));
      const low = -go.y + 0.05; if (place[i].y + way.y * link < low) { way.y = Math.max(-0.98, (low - place[i].y) / link); const flatness = Math.hypot(way.x, way.z) || 1, r = Math.sqrt(Math.max(0, 1 - way.y * way.y)) / flatness; way.x *= r; way.z *= r; }
      world[i].copy(q.setFromUnitVectors(was, way)); if (n) world[i].multiply(world[tail[n - 1]]); was.copy(way);
      if (n < tail.length - 1) place[tail[n + 1]].copy(place[i]).addScaledVector(way, link);
    });
  };
  /** Les angles des os de l'aile, fermée ; ouverte, elle est comme au repos. */
  const SHUT = { wa: 21, wb: 25, w0: -54, w1: -28, w2: -13, w3: -4 }, lifts = [0, 0];
  const wing = (p: Flat, n: 0 | 1, go: Drift, snap: boolean) => {
    const s = n ? 'R' : 'L', o = at.wings + n * 3, left = n ? -1 : 1, open = p[o], beat = Math.sin(go.beat * 1.7 + n * 0.5) * 2.5, lift = p[o + 1] + beat; lifts[n] += (lift - go.vy * 4 - lifts[n]) * (snap ? 1 : 0.3);
    a.copy(rest[id('wb' + s)]).sub(rest[id('wa' + s)]).setY(0).normalize().cross(UP); // l'axe autour duquel elle se replie
    q2.copy(world[id('chest')]).multiply(q.setFromAxisAngle(UP, p[o + 2] * RAD * left));
    for (const name of ['wa', 'wb', 'wc', 'w0', 'w1', 'w2', 'w3'] as const) { const i = id(name + s), late = name === 'wa' || name === 'wb' ? lift : lifts[n]; world[i].copy(q2).multiply(q.setFromAxisAngle(a, ((name === 'wc' ? SHUT.wb : SHUT[name]) * (1 - open) + late) * RAD)); put(i); }
  };
  /** Une mèche, une chaîne : elle tombe, et le mouvement la tire. */
  const locks = [['h1', 0.5], ['h2', 0.75], ['h3', 0.9], ['c1', 0.9], ['c2', 1], ['c3', 1]].flatMap(([name, loose]) => (has(name as string) ? [{ i: id(name as string), loose: loose as number, dir: new Vector3(0, -1, 0) }] : []));
  const hang = (go: Drift, snap: boolean) => { for (const l of locks) { const up = list[l.i][1]; way.set(0, -1, 0).applyQuaternion(world[up]); a.copy(way).multiplyScalar(1 - l.loose).add(b.set(-go.vx * 0.11 + Math.sin(go.beat * 1.9) * 0.03, -1 - go.vy * 0.12, 0).multiplyScalar(l.loose)).normalize(); if (snap) l.dir.copy(a); else l.dir.lerp(a, 0.24).normalize(); world[l.i].setFromUnitVectors(way, l.dir).multiply(world[up]); put(l.i); } };
  const STILL: Drift = { vx: 0, vy: 0, y: 0, beat: 0 };

  /** `go` : le mouvement, pour ce qui flotte ; sans lui, tout se met en place d'un coup. */
  const pose = (p: Flat, go?: Drift) => {
    turn(world[0], p[at.root], p[at.root + 1], p[at.root + 2]);
    place[0].set(p[at.hip] * leg, p[at.hip + 1] * stand + (hip - stand), p[at.hip + 2] * leg);
    const spine = id('spine'), chest = id('chest'), neck = id('neck'), head = id('head');
    turn(world[chest], p[at.chest], p[at.chest + 1], p[at.chest + 2]); world[spine].copy(world[0]).slerp(world[chest], 0.5);
    put(spine); put(chest); put(neck); turn(world[head], p[at.head], p[at.head + 1], p[at.head + 2]); world[neck].copy(world[chest]).slerp(world[head], 0.5); put(head);
    for (const [s, o, left] of [['L', at.left, 1], ['R', at.right, -1]] as const) {
      const clav = id('clav' + s), top = id('arm' + s), mid = id('fore' + s), twist = id('twist' + s), hand = id('hand' + s);
      dir.set(p[o], p[o + 1], p[o + 2]);
      put(clav); a.copy(rest[top]).sub(rest[clav]).applyQuaternion(world[chest]).normalize(); b.copy(dir).normalize();
      world[clav].identity().slerp(q.setFromUnitVectors(a, b), 0.2 * Math.min(1, dir.length())).multiply(world[chest]); put(top);
      goal.copy(dir).multiplyScalar(reach).add(place[top]);
      // le coude tombe, un peu en arrière ; `swivel` l'écarte du corps
      pole.set(-0.45, -1, 0).applyAxisAngle(b.copy(dir).normalize(), p[o + 3] * RAD * left);
      bend(top, mid, hand, arm, fore, goal, BACK);
      const roll = p[o + 5] * RAD * left; b.copy(goal).sub(place[mid]).normalize();
      put(twist); world[twist].setFromAxisAngle(b, roll / 2).multiply(world[mid]); put(hand);
      world[hand].setFromAxisAngle(b, roll).multiply(world[mid]);
      const { hinge, thumb } = grips[s];
      world[hand].multiply(q.setFromAxisAngle(hinge, p[o + 6] * RAD));
      const curl = p[o + 4];
      let up = hand;
      for (const [n, k] of [['f1', 74], ['f2', 96], ['f3', 60]] as const) { const i = id(n + s); world[i].copy(world[up]).multiply(q.setFromAxisAngle(hinge, curl * k * RAD)); put(i); up = i; }
      up = hand;
      for (const [n, k] of [['t1', 26], ['t2', 46]] as const) { const i = id(n + s); world[i].copy(world[up]).multiply(q.setFromAxisAngle(thumb, curl * k * RAD)); put(i); up = i; }
    }
    for (const [s, o] of [['L', at.footL], ['R', at.footR]] as const) {
      const top = id('thigh' + s), mid = id('shin' + s), foot = id('foot' + s), toe = id('toe' + s), yaw = p[o + 3] * RAD, tip = p[o + 4];
      put(top); goal.set(p[o] * leg, p[o + 1] * leg + ankle + Math.max(0, Math.sin(tip * RAD)) * sole, p[o + 2] * leg);
      pole.set(Math.sin(yaw), 0.15, Math.cos(yaw)); bend(top, mid, foot, thigh, shin, goal, NEAR); put(foot);
      world[foot].setFromAxisAngle(UP, yaw).multiply(q.setFromAxisAngle(EAST, tip * RAD)); put(toe);
      world[toe].setFromAxisAngle(UP, yaw).multiply(q.setFromAxisAngle(EAST, (p[o + 1] < 0.03 ? 0 : tip) * RAD));
    }
    const drift = go ?? STILL;
    if (tail.length) trail(p, drift, !go);
    if (has('waL')) { wing(p, 0, drift, !go); wing(p, 1, drift, !go); }
    hang(drift, !go);
    for (const s of ['L', 'R']) if (has('ear' + s)) { const i = id('ear' + s); world[i].copy(world[head]).multiply(q.setFromAxisAngle(EAST, -p[at.face + 1] * 55 * RAD)); put(i); }
    if (has('jaw')) { const i = id('jaw'); world[i].copy(world[head]).multiply(q.setFromAxisAngle(EAST, p[at.face] * 30 * RAD)); put(i); }
    list.forEach(([, up], i) => { if (up < 0) { bones[i].position.copy(place[i]); bones[i].quaternion.copy(world[i]); } else bones[i].quaternion.copy(q2.copy(world[up]).invert()).multiply(world[i]); });
  };
  return { group, pose, skin, line, tall: flesh.head.hi[1], /** Où est un os, dans l'espace du corps. */ where: (name: string) => place[id(name)], dispose: () => { skin.material.dispose(); line.material.dispose(); skeleton.dispose(); } };
};
export type Body = ReturnType<typeof buildBody>;
