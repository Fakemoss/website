// Deux personnes qui s'embrassent, debout dans une cabine (`kiss` dans room-map.ts) : un treillis et un bandeau noir, un uniforme sombre et un béret bordeaux. Elles ne voient rien d'autre ; la porte se referme aussitôt ouverte.
// Les corps viennent de MakeHuman (CC0), habillés et posés d'avance : `kiss.bin` (compressé) contient les points, la couleur, l'ombre propre et quatre mouvements (les têtes, le souffle, une main vers la joue, l'autre dans le dos) ; `kiss.webp`, le treillis et les visages.
import { BufferAttribute, BufferGeometry, DoubleSide, type Group, Mesh, MeshBasicMaterial, SRGBColorSpace, TextureLoader } from 'three';
import data from '../assets/room/kiss.bin?url';
import picture from '../assets/room/kiss.webp?url';

type V = [number, number, number];
interface Kit { group: Group; light: (at: V, normal: V) => V; x: number; z: number; out: number }

const load = async () => {
  const [r, map] = await Promise.all([fetch(data), new TextureLoader().loadAsync(picture)]);
  if (!r.ok || !r.body) throw new Error(String(r.status));
  map.colorSpace = SRGBColorSpace;
  return { map, bytes: await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() };
};

const near = (v: number, steps: number) => Math.round(v * steps) / steps;
/** Un aller-retour lent, qui s'arrête un peu à chaque bout. */
const stroke = (t: number) => { const s = 0.5 - 0.5 * Math.cos(t); return s * s * (3 - 2 * s); };

export const buildKiss = ({ group, light, x, z, out }: Kit) => {
  let mesh: Mesh | undefined;
  /** Chargé à part, pendant qu'on entre ; la porte reste verrouillée jusque-là. */
  const dress = async () => {
    const { map, bytes } = await load(), [n, faces] = new Uint32Array(bytes, 0, 2), steps = new Float32Array(bytes, 8, 4);
    let at = 24;
    // Chaque composante est rangée à la suite, tous les points d'un coup : cela se comprime mieux.
    const take = <T extends Int16ArrayConstructor | Uint16ArrayConstructor | Int8ArrayConstructor | Uint8ArrayConstructor>(Kind: T, size: number, count = n) => { const a = new Kind(bytes, at, size * count); at += a.byteLength; return (i: number, k: number) => a[k * count + i]; };
    const place = take(Int16Array, 3), spot = take(Uint16Array, 2), corner = take(Uint16Array, 3, faces), normal = take(Int8Array, 3), paint = take(Uint8Array, 4), moves = [...steps].map((step) => ({ step, by: take(Int8Array, 3) }));
    // Le repère du fichier : `x` vers la droite, `z` vers la porte.
    const turned = (from: (i: number, k: number) => number, by: number, [px, pz] = [0, 0]) => { const a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([px + out * from(i, 2) * by, from(i, 1) * by, pz - from(i, 0) * by], i * 3); return a; };
    const p = turned(place, 1 / 8000, [x, z]), up = turned(normal, 1 / 127), uv = new Float32Array(n * 2), index = new Uint16Array(faces * 3), color = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) uv.set([spot(i, 0) / 65535, spot(i, 1) / 65535], i * 2);
    for (let i = 0; i < faces; i++) index.set([corner(i, 0), corner(i, 1), corner(i, 2)], i * 3);
    for (let i = 0, since = performance.now(); i < n; i++) {
      const [nx, ny, nz] = [up[i * 3], up[i * 3 + 1], up[i * 3 + 2]], l = light([near(p[i * 3], 20), Math.max(0.05, near(p[i * 3 + 1], 20)), near(p[i * 3 + 2], 20)], [near(nx, 4), near(ny, 4), near(nz, 4)]); // arrondi : les points voisins partagent le même calcul
      const form = (0.82 + 0.2 * ny + 0.22 * nx * out) * (0.22 + 0.78 * paint(i, 3) / 255); // le modelé : plus clair vers le haut et vers la porte, sombre dans les plis
      for (const k of [0, 1, 2]) color[i * 3 + k] = (paint(i, k) / 255) * (0.12 + l[k]) * form;
      if (i % 32 === 0 && performance.now() - since > 8) { await new Promise((done) => setTimeout(done)); since = performance.now(); } // sans à-coup
    }
    const g = new BufferGeometry();
    g.setIndex(new BufferAttribute(index, 1)); g.setAttribute('position', new BufferAttribute(p, 3)); g.setAttribute('uv', new BufferAttribute(uv, 2)); g.setAttribute('color', new BufferAttribute(color, 3));
    g.morphAttributes.position = moves.map(({ by, step }) => new BufferAttribute(turned(by, step), 3)); g.morphTargetsRelative = true;
    mesh = new Mesh(g, new MeshBasicMaterial({ map, vertexColors: true, side: DoubleSide })); group.add(mesh);
  };
  const ready = dress();
  const live = (time: number, calm: boolean, seen: boolean) => {
    if (mesh) mesh.visible = seen; // porte fermée, rien à dessiner
    if (!mesh?.morphTargetInfluences || calm || !seen) return;
    mesh.morphTargetInfluences[0] = Math.sin(time * 0.62) * 0.7 + Math.sin(time * 0.27 + 1) * 0.3; // les têtes tournent un peu
    mesh.morphTargetInfluences[1] = Math.sin(time * 1.35) * 0.4 + Math.sin(time * 0.41) * 0.3; // ils respirent, se rapprochent
    mesh.morphTargetInfluences[2] = stroke(time * 0.55); // la main monte du cou à la joue, s'attarde, redescend
    mesh.morphTargetInfluences[3] = stroke(time * 0.43 + 2); // l'autre caresse le dos
  };
  return { live, ready, z };
};
