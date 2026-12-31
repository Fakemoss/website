// L'Enfer : ce que devient la pièce une fois la dernière bougie soufflée (room-finale.ts), jusqu'à la fin du temps.
// Toutes les matières de la pièce passent par le même petit ajout de shader (`curse`), en coordonnées de la pièce : le vert devient braise et charbon, le sol se fend, le plafond brûle et s'ouvre sur un ciel rouge.
// Le reste est posé par-dessus et caché jusque-là : la Mort de Van Eyck au fond, le Lucifer de Geefs devant la porte au portrait, les chaînes, les torches, les flammes, les braises, la lave dans les cuvettes.
import { AdditiveBlending, BackSide, BoxGeometry, BufferAttribute, BufferGeometry, CanvasTexture, CircleGeometry, Color, CylinderGeometry, DoubleSide, Group, InstancedBufferAttribute, InstancedBufferGeometry, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, NearestFilter, PlaneGeometry, Points, Quaternion, ShaderMaterial, SphereGeometry, Sprite, SpriteMaterial, SRGBColorSpace, TorusGeometry, Vector3 } from 'three';
import type { Bowl, Door } from './room-build';
import { AISLE, BASIN, BLOCK, CURTAIN, LOW, ROOM, ROW } from './room-map';

type V = [number, number, number];
/** Les deux œuvres : sans leurs fichiers, l'Enfer se passe d'elles. */
const art = import.meta.glob<string>('../assets/room/{judgment.webp,lucifer.webp,lucifer-depth.png}', { query: '?url', import: 'default', eager: true }), work = (name: string) => art[`../assets/room/${name}`];
const grit = (n: number) => { const v = Math.sin(n * 91.7) * 4375.5; return v - Math.floor(v); };
const { width: W, depth: D, height: H } = ROOM;

/** `hell` : de 0 à 1, l'Enfer avance du fond vers l'entrée ; `time` : les nuages, la lave, les flammes (figé si les animations sont réduites) ; `bolt` : l'éclair, loin dans les nuages ; `foot` : où l'on marche ;
 *  `gloom` : le noir d'avant, que seul le feu du rideau (`fire`) éclaire ; `burn` : la part du rideau déjà brûlée ; `since` : le temps depuis la première flamme. */
const shared = { hell: { value: 0 }, time: { value: 0 }, bolt: { value: 0 }, foot: { value: new Vector3() }, gloom: { value: 0 }, fire: { value: 0 }, burn: { value: 0 }, since: { value: 0 } };

const NOISE = `
  float h21(vec2 p) { p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
  vec2 h22(vec2 p) { float n = h21(p); return vec2(n, h21(p + n + 7.1)); }
  float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h21(i), h21(i + vec2(1., 0.)), f.x), mix(h21(i + vec2(0., 1.)), h21(i + vec2(1.)), f.x), f.y); }
  float fbm(vec2 p) { float v = 0., a = .5; for (int i = 0; i < 4; i++) { v += a * vn(p); p = p * 2.03 + 11.7; a *= .5; } return v; }
  // la distance au bord de la plaque la plus proche
  float cracks(vec2 p) { vec2 n = floor(p), f = fract(p), mg = vec2(0.), mr = vec2(0.); float md = 8.;
    for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 g = vec2(float(i), float(j)), r = g + h22(n + g) * .86 - f; float d = dot(r, r); if (d < md) { md = d; mr = r; mg = g; } }
    md = 8.; for (int j = -2; j <= 2; j++) for (int i = -2; i <= 2; i++) { vec2 g = mg + vec2(float(i), float(j)), r = g + h22(n + g) * .86 - f; if (dot(mr - r, mr - r) > 1e-5) md = min(md, dot(.5 * (mr + r), normalize(r - mr))); }
    return md; }
  vec3 ember(float k) { return vec3(1.5, .26, .03) * k + vec3(.5, .55, .12) * k * k * k; }
  vec3 heaven(vec3 d) { // le ciel rouge, vu dans une direction
    vec2 p = d.xz / max(.16, d.y * .75 + .12) * 1.15; float slow = time * .018, n = fbm(p * 1.1 + vec2(slow, slow * .6) + fbm(p * 1.7 - slow) * 1.3), low = smoothstep(.75, .05, d.y);
    float lit = smoothstep(.36, .74, n), hot = pow(smoothstep(.44, .82, fbm(p * .7 - slow * .8 + 4.)), 1.6);
    vec3 c = mix(vec3(.03, .002, .003), vec3(.5, .02, .012), lit) + vec3(.95, .2, .02) * hot * lit * (.55 + .7 * low);
    float seam = smoothstep(.05, .0, abs(fbm(p * 2.3 + 9.) - .5)) * smoothstep(.35, .8, n);
    return c + bolt * (vec3(.9, .2, .16) * smoothstep(.3, .8, n) + vec3(1.2, .7, .5) * seam); }
`;
const CX = CURTAIN.x.toFixed(3), HALF = (CURTAIN.width / 2).toFixed(3), TALL = 2.2;
const CURSE = `
  if (kind > 6.5 && hell <= 0.) discard; // le sang n'arrive qu'avec l'Enfer
  if (burn > 0. && abs(vAt.x - ${CX}) < ${HALF} && vAt.y < ${TALL.toFixed(1)}) {
    if (kind > 4.5 && kind < 5.5) { // le rideau brûle par le bas
      float line = vAt.y - burn * 2.75 + .45 * fbm(vec2(vAt.x * 3.2, vAt.y * 1.6 + time * .1)) + .12 * vn(vAt.xy * 13.); if (line < 0.) discard;
      gl_FragColor.rgb *= smoothstep(.0, .3, line); if (gloom < 0.5) gl_FragColor.rgb += ember(smoothstep(.1, .0, line)); lick = smoothstep(.09, .0, line) * 1.1;
    } else if (kind > .5 && kind < 1.5 && -vAt.z > ${(D - 0.01).toFixed(2)}) discard; // il n'y a plus de mur derrière
  }
  if (gloom > 0.) { vec3 to = vAt - vec3(${CX}, .7, ${(-D + 0.35).toFixed(2)}); float d = dot(to, to), l0 = dot(gl_FragColor.rgb, vec3(.35, .45, .2)); gl_FragColor.rgb = gl_FragColor.rgb * (1. - gloom) + gloom * (kind < -.5 ? 0. : 1.) * fire * vec3(1.7, .36, .07) * (l0 * .8 + gl_FragColor.rgb * .3) * 2.3 / (1. + d * 1.5); }
  if (hell > 0.) {
    vec3 at = vec3(vAt.x, vAt.y, -vAt.z), dir = normalize(vAt - cameraPosition); vec2 flat_ = kind > 1.5 && kind < 3.5 ? at.xz : vec2(at.x + at.z, at.y);
    float front = hell * 1.35 - (1. - at.z / ${D.toFixed(1)}) - .1 * vn(flat_ * 2.6) - .05 * vn(flat_ * 11.), k = clamp(front / .07, 0., 1.), rim = smoothstep(.0, .015, front) * smoothstep(.085, .02, front) * step(hell, .999), far = length(vAt - cameraPosition);
    vec3 was = gl_FragColor.rgb; float l = dot(was, vec3(.3, .5, .2)); vec3 c;
    vec2 wall = vec2(at.x + at.z, at.y);
    if (kind > 6.5) { if (k <= 0.) discard; c = was * vec3(1.25, .8, .8) + vec3(.05, .0, .0); rim *= .4; gl_FragColor.a *= k; } // du sang frais
    else if (kind > 3.5 && kind < 4.5) c = ember(.35 + .45 * vn(at.zy * 5. + time * .35)); // les graffitis brûlent
    else if (kind > 2.5 && kind < 3.5) c = heaven(dir); // le plafond n'est plus là
    else if (kind > 1.5 && kind < 2.5) { // le sol : une croûte noire, la lave entre les plaques
      vec2 p = at.xz * 1.55 + .22 * vec2(vn(at.xz * 5.), vn(at.zx * 5. + 9.)); float e = cracks(p), fine = cracks(p * 2.7 + 4.), breathe = .72 + .28 * sin(time * .7 + vn(at.xz) * 9.), near = exp(-dot(at.xz - foot.xz, at.xz - foot.xz) * 2.2), wide = .035 + .06 * vn(at.xz * .9 + 3.) + .03 * near;
      float hot = smoothstep(wide, .0, e) + .3 * smoothstep(.07, .0, fine) * smoothstep(.35, .7, vn(at.xz * 1.3 + 20.));
      c = vec3(.06, .009, .006) * (.45 + .9 * vn(p * 7.)) * (.6 + l * 2.) + ember(hot * (.55 + .5 * vn(at.xz * 3. + time * .16)) * breathe) + vec3(.32, .035, .008) * exp(-e * 7.) * (.6 + near);
    } else {
      float soot = fbm(at.xy * 2.3 + at.z * 1.9); c = vec3(.95, .075, .03) * l * (.12 + 1.15 * l) * (.5 + .95 * soot) + vec3(.5, .42, .2) * l * l * l * l; // la braise et le charbon
      c += c * 1.5 * exp(-at.y * 1.5) + vec3(.11, .011, .003) * exp(-at.y * 2.2); // éclairé d'en bas
      if (kind > .5 && kind < 1.5) { // les murs : des racines, une chair, des fentes
        float warp = fbm(wall * 1.3 + 2.), vein = abs(fbm(vec2(wall.x * 2.1 + warp * 2.4, wall.y * .75 + warp)) - .47), root = smoothstep(.05, .012, vein) * smoothstep(.2, .55, fbm(wall * .8 + 5.) + .12), pulse = .5 + .5 * sin(time * .8 + wall.x * 1.7);
        c = mix(c, vec3(.05, .008, .007) + vec3(.35, .035, .02) * smoothstep(.018, .034, vein) * (.7 + .3 * pulse), root * .92);
        float e = cracks(wall * vec2(.8, 1.1) + warp * .8), some = smoothstep(.5, .68, fbm(wall * .55 + 13.)); c += ember(smoothstep(.03, .0, e) * some * (.45 + .3 * pulse)) + vec3(.2, .02, .0) * exp(-e * 9.) * some;
        float edge = at.y - 2.72 - .75 * fbm(vec2(wall.x * 1.15, 3.)) - .16 * vn(wall * 6.); // le haut des murs s'est effondré
        if (edge > 0.) c = heaven(dir); else c += ember(smoothstep(-.09, .0, edge) * (.5 + .4 * vn(wall * 9. + time * .5)));
      } else if (kind > -.5) {
        if (at.y > 2.98 || (at.z > ${(D - 0.1).toFixed(2)} && at.y > 2.32)) discard; // les tuyaux du plafond et du fond sont tombés
        if (l < .3) { float e = cracks(vec2(at.x + at.z, at.y * .55) * 2.3 + soot * .9), some = smoothstep(.47, .6, soot + .22 * exp(-at.y * 2.4)); c += (ember(smoothstep(.05, .0, e) * .55) + vec3(.16, .015, .0) * exp(-e * 8.)) * some; } // le bois des portes a brûlé
      } else c = vec3(1.5, .2, .09) * l; // les néons
    }
    if (kind < 6.5) c = mix(c, vec3(.16, .014, .008), kind > 2.5 && kind < 3.5 ? 0. : smoothstep(3., 13., far) * .55); // la fumée rouge, au loin
    c *= 1. - gloom * (1. - k);
    gl_FragColor.rgb = mix(was, c, k) + ember(rim * (.3 + .6 * vn(flat_ * 14.)));
  }
  if (scorch > 0.) { // une porte qu'il brûle : un trou part de la hauteur du cierge et mange le bois
    vec2 q = vOn.xy - vec2(.36, .95); float hole = scorch * 1.55 - .12 - length(q * vec2(1.5, .95)) + .5 * (fbm(vOn.xy * 5. + 3.) - .5) + .1 * (vn(vOn.xy * 26.) - .5); if (hole > 0. || scorch >= 1.) discard;
    gl_FragColor.rgb = gl_FragColor.rgb * smoothstep(.0, -.55, hole) + ember(smoothstep(-.07, .0, hole) * 1.05 + smoothstep(-.3, .0, hole) * (.22 + .3 * vn(vOn.xy * 17. + time * .6)));
  }
  gl_FragColor.rgb += ember(lick);`;

/** Donne à toutes les matières simples d'un groupe la double vie de la pièce. `kind` : 1 un mur, 2 le sol, 3 le plafond, 7 le sang du miroir, 0 tout le reste. */
export const infect = (group: Group) => group.traverse((o) => {
  const m = (o as Mesh).material as MeshBasicMaterial | undefined; if (!m || !(m instanceof MeshBasicMaterial) || m.userData.cursed) return;
  const scorch = m.userData.scorch = { value: 0 }; m.userData.cursed = true; const kind = { value: ({ brick: 1, floor: 2, ceiling: 3, neon: -1, tag: 4, curtain: 5, door: 6, blood: 7 } as Record<string, number>)[o.name] ?? 0 };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, shared, { kind, scorch });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt, vOn;').replace('#include <project_vertex>', '#include <project_vertex>\nvAt = (modelMatrix * vec4(transformed, 1.)).xyz; vOn = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vAt, vOn; uniform float hell, time, bolt, kind, gloom, fire, burn, scorch; uniform vec3 foot;${NOISE}`).replace('#include <opaque_fragment>', `#include <opaque_fragment>\nfloat lick = 0.;${CURSE}`);
  };
});

export const buildHell = (group: Group, bowls: Bowl[]) => {
  const all = new Group(), rest = new Group(); all.visible = false; group.add(all); all.add(rest); // `rest` : ce qui n'est là qu'avec l'Enfer, pas encore dans le noir
  const uniforms = shared;

  // --- Les flammes : des feuilles debout, tournées vers nous, chacune à son rythme ---
  const fires: { at: V; w: number; h: number; when: number }[] = [], fire = (x: number, y: number, z: number, w: number, h: number, when = 0) => fires.push({ at: [x, y, z], w, h, when }); // `when` : 0, avec l'Enfer ; sinon tant de secondes après la première flamme ; 100 et plus, sur la ligne qui monte le long du rideau
  // --- Le solide : cierges, boue, torches, plateau, d'une seule pièce ---
  let p: number[] = [], c: number[] = []; const up = new Vector3(0, 1, 0), bake = (into: Group) => { const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(p), 3)); g.setAttribute('color', new BufferAttribute(new Float32Array(c), 3)); into.add(new Mesh(g, new MeshBasicMaterial({ vertexColors: true, side: DoubleSide }))); p = []; c = []; };
  const solid = (g: BufferGeometry, m: Matrix4 | undefined, tint: string, glow = 0) => {
    const f = g.index ? g.toNonIndexed() : g; if (m) f.applyMatrix4(m); f.computeVertexNormals(); const at = f.attributes.position.array, n = f.attributes.normal.array, t = new Color(tint);
    for (let i = 0; i < at.length; i += 3) { const k = 0.45 + 0.35 * Math.max(0, n[i + 1]) + 0.45 * Math.max(0, -n[i + 1]) + 0.12 * n[i] + glow; p.push(at[i], at[i + 1], at[i + 2]); c.push(t.r * k * 1.5, t.g * k * 0.75, t.b * k * 0.6); }
  };
  const put = (x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) => new Matrix4().makeTranslation(x, y, z).multiply(new Matrix4().makeRotationY(ry)).multiply(new Matrix4().makeRotationX(rx)).multiply(new Matrix4().makeRotationZ(rz));
  const stick = (a: V, b: V, r0: number, r1: number, tint: string, sides = 6) => { const [q, s] = [new Vector3(...a), new Vector3(...b)], d = s.clone().sub(q); solid(new CylinderGeometry(r1, r0, d.length(), sides), new Matrix4().makeRotationFromQuaternion(new Quaternion().setFromUnitVectors(up, d.normalize())).setPosition(q.add(s).multiplyScalar(0.5)), tint); };
  const candle = (x: number, y: number, z: number, tall: number, r = 0.018, when = 0) => { solid(new CylinderGeometry(r * 0.92, r * 1.1, tall, 7), put(x, y + tall / 2, z), '#e9b66a', 0.25); fire(x, y + tall - 0.004, z, 0.05, 0.12, when); };
  /** Un tas de boue, ses cierges, et quelques bâtons ficelés. */
  const mound = (x: number, z: number, r: number, candles: number, seed: number, sticks = 0) => {
    const g = new SphereGeometry(r, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), at = g.attributes.position; for (let i = 0; i < at.count; i++) { const k = 0.82 + 0.3 * grit(Math.round(at.getX(i) * 31) + Math.round(at.getZ(i) * 57) + seed); at.setXYZ(i, at.getX(i) * k, at.getY(i) * 0.42 * k, at.getZ(i) * k); }
    solid(g, put(x, 0, z), '#4a2214');
    for (let i = 0; i < candles; i++) { const a = grit(seed + i) * 6.3, q = r * (0.2 + 0.62 * grit(seed + i * 3 + 1)); candle(x + Math.cos(a) * q, Math.max(0, r * 0.36 * (1 - (q / r) ** 2)), z + Math.sin(a) * q, 0.07 + 0.13 * grit(seed + i * 7)); }
    for (let i = 0; i < sticks; i++) { const lean = (i - (sticks - 1) / 2) * 0.32, a: V = [x, r * 0.25, z], b: V = [x + Math.sin(lean) * 0.42, r * 0.25 + Math.cos(lean) * 0.42, z + 0.03 * i]; stick(a, b, 0.012, 0.016, '#7a4a26'); for (const u of [0.55, 0.7, 0.86]) solid(new TorusGeometry(0.02, 0.006, 4, 7), new Matrix4().makeRotationFromQuaternion(new Quaternion().setFromUnitVectors(new Vector3(0, 0, 1), new Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize())).setPosition(a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u), '#c08a4a'); fire(b[0], b[1], b[2], 0.07, 0.17); }
  };
  /** Une torche au mur du fond : un bois tors, une coupe, le feu. */
  const torch = (x: number, z: number, low: number, tall: number) => {
    for (let i = 0; i < 3; i++) { const a = (i * Math.PI * 2) / 3; let q: V = [x, low, z + 0.06]; for (let k = 1; k <= 7; k++) { const u = k / 7, t = a + u * 4.2, r = 0.012 + 0.05 * u ** 2, s: V = [x + Math.cos(t) * r, low + tall * u, z + Math.sin(t) * r]; stick(q, s, 0.016, 0.018, '#4b2415', 5); q = s; } }
    solid(new CylinderGeometry(0.1, 0.045, 0.09, 9, 1, true), put(x, low + tall + 0.03, z), '#5d2c17'); fire(x, low + tall + 0.02, z, 0.27, 0.62); fire(x + 0.03, low + tall, z - 0.02, 0.2, 0.42);
  };

  torch(CURTAIN.x - 0.83, D - 0.13, 0.95, 0.6); torch(CURTAIN.x + 0.83, D - 0.13, 0.95, 0.6);
  mound(CURTAIN.x - 0.82, D - 0.2, 0.2, 5, 3); mound(CURTAIN.x + 0.8, D - 0.2, 0.2, 5, 11);
  mound(0.36, 3.05, 0.3, 5, 21, 3); mound(W - 0.35, 1.5, 0.34, 6, 34, 5); mound(2.5, 0.42, 0.24, 4, 47);
  for (const [x, s] of [[0.42, 60], [1.6, 71]]) mound(x, AISLE.to - 0.4, 0.2, 4, s);
  for (let i = 0; i < 13; i++) { const a = (i / 13) * Math.PI * 2 + 0.1, r = BASIN.radius - 0.03; candle(BASIN.x + Math.cos(a) * r, 0.925, BASIN.z + Math.sin(a) * r, 0.05 + 0.07 * grit(i + 80), 0.015); }
  bake(rest);
  // au pied du rideau : une première flamme, puis d'autres ; puis la ligne de feu qui le mange
  [[-0.42, 0.01, 0.13], [0.36, 0.8, 0.1], [-0.2, 1.15, 0.09], [0.52, 1.35, 0.15], [0.12, 1.6, 0.07], [-0.56, 1.8, 0.1]].forEach(([x, when, tall], i) => candle(CURTAIN.x + x, 0, D - 0.16 - 0.09 * grit(i + 4), tall, 0.02, when));
  bake(all);
  for (let i = 0; i < 9; i++) fire(CURTAIN.x + (i / 8 - 0.5) * (CURTAIN.width - 0.12), 0.05 * grit(i), D - 0.06, 0.2 + 0.08 * grit(i + 2), 0.34 + 0.3 * grit(i + 6), 100);
  // le feu sur les cloisons des cabines, par endroits, et tout en haut de leurs façades
  const rows: [number, number, number, number, number][] = [[ROW.left, ROW.right, ROW.from, ROW.to, ROW.cabins], [BLOCK.right, BLOCK.left, BLOCK.from, BLOCK.to, BLOCK.cabins]];
  rows.forEach(([front, back, from, to, count], r) => {
    for (let i = 0; i <= count; i++) if (grit(i * 5 + r * 17 + 2) > 0.45) { const z = from + ((to - from) * i) / count; for (let k = 0; k < 4; k++) fire(front + (back - front) * (0.06 + 0.24 * k * (0.6 + 0.4 * grit(i + k))), LOW - 0.05, z, 0.26 + 0.12 * grit(i * 3 + k), (0.62 - k * 0.12) * (0.7 + 0.5 * grit(i * 7 + k))); }
    for (let i = 0; i < 9; i++) { const z = from + (to - from) * grit(i * 13 + r * 29); fire(front, LOW - 0.03, z, 0.17, 0.2 + 0.18 * grit(i + 40)); }
  });
  fire(3.24, 1.48, 0.1, 0.24, 0.42); fire(0.31, 0.44, 1.2, 0.3, 0.4); fire(0.31, 0.44, 0.8, 0.22, 0.26); // le séchoir, le banc

  // --- Les chaînes : de gros maillons, d'une ruine à l'autre, au-dessus du couloir ---
  {
    const link = new TorusGeometry(0.052, 0.017, 5, 9).scale(1, 1.5, 1), spots: Matrix4[] = [], cable = (a: V, b: V, sag: number) => {
      const on = (u: number) => new Vector3(a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u - sag * 4 * u * (1 - u), a[2] + (b[2] - a[2]) * u), N = 60; let was = on(0), left = 0, turn = 0;
      for (let i = 1; i <= N * 4; i++) { const q = on(i / (N * 4)); left += q.distanceTo(was); if (left > 0.118) { left = 0; const d = q.clone().sub(on((i - 1) / (N * 4))).normalize(); spots.push(new Matrix4().makeRotationFromQuaternion(new Quaternion().setFromUnitVectors(up, d)).multiply(new Matrix4().makeRotationY(turn++ % 2 ? Math.PI / 2 : 0)).setPosition(q)); } was = q; }
    };
    cable([BLOCK.right, 2.6, 3.7], [W, 3.7, 6.4], 0.55); cable([2.2, 3.9, 6.2], [ROW.left + 0.05, 2.35, 8.1], 0.3); cable([0, 3.4, 3.9], [2.05, 2.5, 6.4], 0.42); cable([BLOCK.right, 3.6, 1.2], [ROW.right, 3.3, 2.6], 0.35);
    cable([4.35, 4.6, 5.1], [4.35, 2.62, 5.1], 0); cable([5.75, 4.6, 7], [5.75, 2.4, 7], 0);
    const shade = link.attributes.normal, tone: number[] = []; for (let i = 0; i < shade.count; i++) { const k = 0.05 + 0.3 * Math.max(0, -shade.getY(i)) + 0.12 * Math.abs(shade.getX(i)); tone.push(k * 1.5, k * 0.34, k * 0.16); } link.setAttribute('color', new BufferAttribute(new Float32Array(tone), 3));
    const mesh = new InstancedMesh(link, new MeshBasicMaterial({ vertexColors: true }), spots.length); spots.forEach((m, i) => mesh.setMatrixAt(i, m)); mesh.frustumCulled = false; rest.add(mesh);
  }

  // --- La lave dans les cuvettes et les urinoirs, l'eau noire de la fontaine ---
  const lava = new ShaderMaterial({ uniforms: { ...uniforms, ink: { value: 0 } }, side: DoubleSide, vertexShader: 'varying vec3 vAt; varying vec2 on; void main() { on = uv - .5; vAt = (modelMatrix * vec4(position, 1.)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vAt, 1.); }', fragmentShader: `varying vec3 vAt; varying vec2 on; uniform float time, bolt, ink;${NOISE}
    void main() { vec2 p = vAt.xz * 13. + vAt.y * 9.; float n = fbm(p + fbm(p * .7 - time * .22) * 2. + vec2(time * .12, 0.)), e = smoothstep(.36, .62, n); gl_FragColor = vec4(ink > .5 ? vec3(.006, .002, .003) + vec3(.5, .09, .02) * smoothstep(.08, .0, abs(fbm(on * 5. + time * .05) - .5)) * .35 : ember(.35 + .95 * e), 1.); }` }), black = lava.clone(); Object.assign(black.uniforms, uniforms, { ink: { value: 1 } });
  const swell: { m: Mesh; b: Bowl; y: number }[] = [];
  for (const b of bowls) { const basin = !b.brief, m = new Mesh(new CircleGeometry(basin ? 0.14 : 0.13, 12).rotateX(-Math.PI / 2).scale(basin ? 1.15 : 1.5, 1, 1), lava), y = basin ? 0.4 : 0.82; m.position.set(basin ? b.x : b.x - b.out * 0.175, y, b.z); rest.add(m); swell.push({ m, b, y }); }
  { const m = new Mesh(new CircleGeometry(BASIN.radius - 0.07, 24).rotateX(-Math.PI / 2), black); m.position.set(BASIN.x, 0.875, BASIN.z); rest.add(m); }

  // --- Les flammes et les braises ---
  const blaze = new ShaderMaterial({ uniforms, transparent: true, depthWrite: false, side: DoubleSide, blending: AdditiveBlending, vertexShader: `attribute vec4 spot; attribute vec2 size; varying vec2 on; varying float own; uniform float hell, since, burn;
      void main() { on = uv; own = fract(sin(dot(spot.xyz, vec3(12.9, 78.2, 37.7))) * 4375.5); vec4 at = modelMatrix * vec4(spot.xyz, 1.); vec3 d = cameraPosition - at.xyz; vec2 side = normalize(vec2(d.z, -d.x) + 1e-5); float grow = clamp((hell * 1.35 - (1. - spot.z / ${D.toFixed(1)}) - .12) / .3, 0., 1.);
        if (spot.w > 99.) { at.y += max(0., burn * 2.75 - .34); grow = smoothstep(.02, .14, burn) * smoothstep(1., .82, burn); } else if (spot.w > 0.) grow = clamp((since - spot.w) / .5, 0., 1.);
        at.xz += side * (uv.x - .5) * size.x * 1.5 * grow; at.y += uv.y * size.y * 1.25 * grow; gl_Position = projectionMatrix * viewMatrix * at; }`,
    fragmentShader: `varying vec2 on; varying float own; uniform float time, bolt;${NOISE}
      void main() { float t = time * (1.5 + own * .7) + own * 40., y = on.y, x = (on.x - .5) * 2.; x += (vn(vec2(own * 9., y * 2.4 - t)) - .5) * 1.1 * y + (vn(vec2(x * 2.5 + own * 30., y * 5. - t * 1.7)) - .5) * .7 * y;
        float body = 1. - abs(x) / max(.02, (.62 - .56 * y) * smoothstep(-.12, .16, y)), tip = body - y * .55 + (vn(vec2(x * 3. + own * 7., y * 4. - t * 2.)) - .5) * .7 * y; float k = smoothstep(.0, .32, tip) * smoothstep(1., .82, y); if (k < .03) discard;
        gl_FragColor = vec4(mix(vec3(.75, .07, .01), vec3(1.3, .5, .06), smoothstep(.1, .5, tip)) * k + vec3(.7, .75, .4) * smoothstep(.5, .85, tip), 1.); }` });
  const kindle = (fires: { at: V; w: number; h: number; when: number }[], blaze: ShaderMaterial) => {
    const g = new InstancedBufferGeometry(), one = new PlaneGeometry(1, 1); g.index = one.index; g.setAttribute('position', one.attributes.position); g.setAttribute('uv', one.attributes.uv); g.instanceCount = fires.length;
    g.setAttribute('spot', new InstancedBufferAttribute(new Float32Array(fires.flatMap((f) => [...f.at, f.when])), 4)); g.setAttribute('size', new InstancedBufferAttribute(new Float32Array(fires.flatMap((f) => [f.w, f.h])), 2));
    const m = new Mesh(g, blaze); m.frustumCulled = false; m.renderOrder = 4; all.add(m); return m;
  };
  {
    const N = 260, seeds = new Float32Array(N * 3); for (let i = 0; i < N; i++) seeds.set([grit(i) * W, grit(i + 500), grit(i + 900) * D], i * 3);
    const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(seeds, 3));
    const m = new Points(g, new ShaderMaterial({ uniforms, transparent: true, depthWrite: false, blending: AdditiveBlending, vertexShader: `uniform float time, hell; varying float lit; void main() { float own = fract(position.x * 7.13 + position.z * 3.7), u = fract(position.y + time * (.045 + .06 * own)); vec3 at = vec3(position.x + sin(time * .7 + own * 40.) * .22 + sin(u * 9. + own * 20.) * .12, u * 4.8, position.z + cos(time * .5 + own * 30.) * .2);
        lit = hell * smoothstep(0., .06, u) * smoothstep(1., .6, u) * (.55 + .45 * sin(time * 2. + own * 60.)); vec4 q = modelViewMatrix * vec4(at, 1.); gl_Position = projectionMatrix * q; gl_PointSize = clamp(3.4 / -q.z, 1., 3.); }`, fragmentShader: 'varying float lit; void main() { gl_FragColor = vec4(vec3(1.4, .42, .07) * lit, 1.); }' })); m.frustumCulled = false; m.renderOrder = 5; all.add(m);
  }

  // --- La Mort, au fond : « Le Jugement dernier » de Van Eyck, autour du rideau, qui sort de la braise ---
  const load = async (src: string) => { const i = new Image(); i.src = src; await i.decode(); return i; };
  const picture = (i: HTMLImageElement) => { const b = Object.assign(document.createElement('canvas'), { width: i.width, height: i.height }); b.getContext('2d')!.drawImage(i, 0, 0); return Object.assign(new CanvasTexture(b), { colorSpace: SRGBColorSpace }); };
  const wings = async () => {
    const wide = 5.86, left = CURTAIN.x - wide * 0.453, tall = 4.05, g = new PlaneGeometry(wide, tall).translate(left + wide / 2, tall / 2 - 0.02, 0);
    // regardé depuis le couloir, le plan est miroité avec la pièce : l'image garde son sens
    const m = new Mesh(g, new ShaderMaterial({ uniforms: { ...uniforms, map: { value: picture(await load(work('judgment.webp'))) } }, transparent: true, side: DoubleSide, vertexShader: 'varying vec2 on; varying vec3 vAt; void main() { on = uv; vAt = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: `varying vec2 on; varying vec3 vAt; uniform sampler2D map; uniform float time, bolt, hell;${NOISE}
      void main() { if (abs(vAt.x - ${CURTAIN.x.toFixed(3)}) < ${(CURTAIN.width / 2 + 0.09).toFixed(3)} && vAt.y < 2.29) discard; if (vAt.x > ${W.toFixed(1)}) discard;
        vec3 q = texture2D(map, on).rgb; float l = dot(q, vec3(.34, .5, .16)), warm = smoothstep(-.02, .12, q.r - q.b * .9), skull = smoothstep(1.25, .5, length((vAt.xy - vec2(${CURTAIN.x.toFixed(2)}, 3.3)) * vec2(1., 1.)));
        float torn = vAt.y - 3.25 - .75 * fbm(vec2(vAt.x * 1.15, 8.)) - .5 * skull, keep = smoothstep(.05, -.12, torn) * smoothstep(.12, .55, hell);
        float breath = .82 + .18 * sin(time * .6 + vAt.x * .8); vec3 c = mix(vec3(.6, .06, .02), vec3(1.25, .62, .2), smoothstep(.12, .75, l) * warm) * pow(l, 1.15) * 1.75 * breath * (.75 + .5 * skull);
        gl_FragColor = vec4(c + bolt * vec3(.3, .05, .03) * l, keep); }` })); m.position.z = D - 0.022; m.renderOrder = 1; all.add(m);
  };
  // --- Lucifer, devant la porte au portrait : un marbre en relief, éclairé d'en bas ---
  const angel = async () => {
    const [skin, relief] = await Promise.all([load(work('lucifer.webp')), load(work('lucifer-depth.png'))]), [N, M] = [relief.width, relief.height], pen = Object.assign(document.createElement('canvas'), { width: N, height: M }).getContext('2d', { willReadFrequently: true })!; pen.drawImage(relief, 0, 0); const deep = pen.getImageData(0, 0, N, M).data;
    // plus de contraste : la lumière vient du sol
    const ink = Object.assign(document.createElement('canvas'), { width: skin.width, height: skin.height }), brush = ink.getContext('2d')!; brush.drawImage(skin, 0, 0); const face = brush.getImageData(0, 0, ink.width, ink.height); for (let i = 0; i < face.data.length; i += 4) face.data[i] = face.data[i + 1] = face.data[i + 2] = 255 * (face.data[i] / 255) ** 1.55; brush.putImageData(face, 0, 0);
    const tall = 2.25, wide = (tall * skin.width) / skin.height, g = new PlaneGeometry(wide, tall, N - 1, M - 1), at = g.attributes.position, tone: number[] = [], far = (i: number, j: number) => deep[(Math.min(M - 1, Math.max(0, j)) * N + Math.min(N - 1, Math.max(0, i))) * 4] / 255;
    for (let k = 0; k < at.count; k++) { const [i, j] = [k % N, Math.floor(k / N)], y = 1 - j / (M - 1), z = far(i, j), slope = far(i, j + 1) - far(i, j - 1), glow = 0.3 + 0.75 * Math.exp(-y * 2.4) + 0.5 * Math.max(-0.2, Math.min(0.3, slope)); at.setXYZ(k, -at.getX(k), at.getY(k) + tall / 2, -z * 0.62); tone.push(2.3 * glow, (0.5 + 0.22 * y) * glow, (0.14 + 0.2 * y) * glow); }
    g.setAttribute('color', new BufferAttribute(new Float32Array(tone), 3));
    const m = new Mesh(g, new MeshBasicMaterial({ map: Object.assign(new CanvasTexture(ink), { colorSpace: SRGBColorSpace }), vertexColors: true, alphaTest: 0.5, side: DoubleSide })); m.scale.x = -1; m.position.set(1, 0, AISLE.to - 0.12); rest.add(m);
  };

  // --- Derrière le rideau : un trou noir ---
  { const hole = new Group(), deep = 1.3, box = new Mesh(new BoxGeometry(CURTAIN.width + 0.02, TALL + 0.05, deep).translate(CURTAIN.x, TALL / 2 + 0.02, D + deep / 2 + 0.002), new MeshBasicMaterial({ color: '#000000', side: BackSide })); hole.add(box); all.add(hole);
    const ground = new Mesh(new PlaneGeometry(CURTAIN.width, deep).rotateX(-Math.PI / 2).translate(CURTAIN.x, 0.004, D + deep / 2), new MeshBasicMaterial({ color: '#6b7a5c', side: DoubleSide })); ground.name = 'floor'; const dirt = new Group(); dirt.add(ground); infect(dirt); all.add(dirt); }
  // --- Des yeux et des dents, par-dessus les cabines verrouillées : ils redescendent quand on approche ---
  const beasts = ([[BLOCK.right - 0.3, BLOCK.from + 0.05 + ((BLOCK.to - BLOCK.from - 0.05) / BLOCK.cabins) * 1.5], [ROW.left + 0.32, ROW.from + ((ROW.to - ROW.from) / ROW.cabins) * 0.5], [BLOCK.right - 0.35, BLOCK.from + 0.05 + ((BLOCK.to - BLOCK.from - 0.05) / BLOCK.cabins) * 3.5]] as [number, number][]).map(([x, z], i) => {
    const board = Object.assign(document.createElement('canvas'), { width: 40, height: 30 }), pen = board.getContext('2d')!; pen.fillStyle = '#090202'; pen.beginPath(); pen.ellipse(20, 20, 18, 16, 0, 0, 7); pen.fill(); for (const s of [-1, 1]) { pen.beginPath(); pen.moveTo(20 + s * 8, 10); pen.lineTo(20 + s * (15 - i), i); pen.lineTo(20 + s * 17, 13); pen.fill(); }
    for (let k = 0; k < 9; k++) { pen.fillStyle = k % 2 ? '#d8b070' : '#a87a45'; pen.beginPath(); const at = 7 + k * 3; pen.moveTo(at, 22 + 2 * Math.sin(k)); pen.lineTo(at + 1.5, 27 + Math.sin(k * 2)); pen.lineTo(at + 3, 22 + 2 * Math.sin(k + 1)); pen.fill(); }
    const face = new Sprite(new SpriteMaterial({ map: Object.assign(new CanvasTexture(board), { magFilter: NearestFilter, colorSpace: SRGBColorSpace }), transparent: true, alphaTest: 0.4 })); face.scale.set(0.46, 0.35, 1); all.add(face);
    const eyes = Object.assign(document.createElement('canvas'), { width: 40, height: 30 }), ink = eyes.getContext('2d')!; for (const s of [-1, 1]) { ink.fillStyle = '#ffb43c'; ink.beginPath(); ink.ellipse(20 + s * 7, 14, 4, 2.6, s * 0.35, 0, 7); ink.fill(); ink.fillStyle = '#140300'; ink.fillRect(19.4 + s * 6.6, 11.5, 1.3, 5); }
    const stare = new Sprite(new SpriteMaterial({ map: Object.assign(new CanvasTexture(eyes), { magFilter: NearestFilter, colorSpace: SRGBColorSpace }), transparent: true, alphaTest: 0.4 })); stare.scale.copy(face.scale); stare.renderOrder = 1; all.add(stare);
    return { x, z, face, stare, up: 0, i };
  });

  // --- Les flammes au pied de la porte qu'il brûle : les mêmes, avec leur propre horloge ---
  const pyre = blaze.clone(), height = { value: 0 }; Object.assign(pyre.uniforms, shared, { since: height });
  const lap = kindle([...Array(7)].map((_, i) => ({ at: [0.05 * (grit(i) - 0.5), i < 5 ? 0.03 : 0.55, (i < 5 ? (i / 4 - 0.5) * 0.56 : (i - 5.5) * 0.3)] as V, w: 0.2, h: 0.4 + 0.3 * grit(i + 3), when: 0.001 + i * 0.03 })), pyre); lap.visible = false;

  // --- La traînée de feu de MAXHETE : des flammes qui naissent sous ses pas, et meurent deux secondes après ---
  const LIVE = 2, TRAIL = 40, ago = { value: 0 }, sown = blaze.clone(); sown.vertexShader = sown.vertexShader.replace('grow = clamp((since - spot.w) / .5, 0., 1.);', `{ float u = (since - spot.w) / ${LIVE.toFixed(1)}; grow = u < 0. || u > 1. ? 0. : smoothstep(0., .1, u) * (1. - u * u * u); }`); Object.assign(sown.uniforms, shared, { since: ago });
  const wake = kindle([...Array(TRAIL)].map((_, i) => ({ at: [0, 0, 0] as V, w: 0.17 + 0.1 * grit(i), h: 0.26 + 0.24 * grit(i + 9), when: 0.001 })), sown), seeds = wake.geometry.getAttribute('spot') as InstancedBufferAttribute; let sowing = 0; ago.value = LIVE + 1;

  const finish = () => { bake(rest); kindle(fires, blaze); };
  solid(new BoxGeometry(0.4, 0.012, 0.27), put(1.05, 0.03, 6.9, 0.05, 0.6, 0.04), '#2a2422'); // le plateau du majordome, noirci
  finish();

  const mists: { m: SpriteMaterial; was: Color }[] = []; group.traverse((o) => { if (o instanceof Sprite && o.parent !== all) mists.push({ m: o.material, was: o.material.color.clone() }); }); const rust = new Color('#7a1206');
  let clock = 0, next = 5, flash = -1;
  return {
    all, ready: Promise.allSettled([wings(), angel()]), // sans elles, l'Enfer reste
    get level() { return shared.hell.value; }, set level(v: number) { shared.hell.value = v; all.visible = v > 0 || (shared.gloom.value > 0 && shared.since.value > 0); for (const { m, was } of mists) m.color.lerpColors(was, rust, v); },
    /** Le noir d'avant : combien, depuis quand la première flamme est là, et la part du rideau déjà brûlée. */
    dusk: (gloom: number, since: number, burn: number) => { shared.gloom.value = gloom; shared.since.value = since; shared.burn.value = burn; shared.fire.value = 0.3 * Math.min(1, since / 0.5) + 0.3 * Math.max(0, Math.min(1, (since - 0.8) / 1.2)) + 1.1 * Math.min(1, burn * 5) * (1 - 0.45 * Math.max(0, burn - 0.7) / 0.3); all.visible = since > 0; rest.visible = shared.hell.value > 0; for (const { m, was } of mists) m.color.copy(shared.hell.value ? rust : was).multiplyScalar((1 - gloom) ** 1.5); },
    live: (dt: number, me: { x: number; z: number }, calm: boolean) => {
      if (!all.visible) return; ago.value += dt; clock += calm ? 0 : dt; shared.time.value = calm ? 6 : clock; shared.foot.value.set(me.x, 0, me.z);
      // un éclair de temps en temps, loin et lent : une montée, une longue descente
      if (!calm) { next -= dt; if (next <= 0) { next = 7 + grit(clock) * 8; flash = 0; } if (flash >= 0) { flash += dt; shared.bolt.value = Math.min(1, flash / 0.12) * Math.exp(-flash * 2.1) * 0.75; if (flash > 3) { flash = -1; shared.bolt.value = 0; } } }
      for (const b of beasts) { const near = Math.hypot(b.x - me.x, b.z - me.z); b.up += ((near < 2 || shared.hell.value < 1 ? 0 : 1) - b.up) * (1 - Math.exp(-dt * (near < 2 ? 7 : 0.8))); b.face.visible = b.stare.visible = b.up > 0.03; const y = LOW - 0.2 + 0.32 * b.up + (calm ? 0 : 0.012 * Math.sin(clock * 0.9 + b.i)); b.face.position.set(b.x, y, b.z); b.stare.position.copy(b.face.position); b.stare.scale.y = !calm && (clock + b.i * 1.9) % 6 < 0.14 ? 0.04 : 0.35; }
      for (const { m, y } of swell) m.position.y = y + (calm ? 0 : 0.004 * Math.sin(clock * 1.7 + m.position.z * 5));
    },
    /** Une flamme de plus dans sa traînée. */
    sow: (x: number, z: number) => { seeds.setXYZW(sowing, x, 0.012, z, ago.value); sowing = (sowing + 1) % TRAIL; seeds.needsUpdate = true; },
    /** La porte qu'il brûle : combien, de 0 à 1 (elle n'existe plus), et la force des flammes à son pied. */
    scorch: (door: Door, much: number, force: number) => { ((door.leaf!.material as MeshBasicMaterial).userData.scorch as { value: number }).value = much; lap.visible = force > 0.02; height.value = force * 0.7; lap.position.set(door.x + door.out * 0.05, 0, door.mid); },
    /** Tout redevient comme avant (la page se referme ou recommence). */
    end: () => { for (const u of [shared.hell, shared.bolt, shared.time, shared.gloom, shared.fire, shared.burn, shared.since]) u.value = 0; }
  };
};
export type Hell = ReturnType<typeof buildHell>;
