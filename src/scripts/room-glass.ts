// Les pièces de verre soufflé posées dans la salle de « Buried » : une corne torsadée, un corps à bulles, une longue aiguille.
import { CylinderGeometry, DoubleSide, Group, Mesh, ShaderMaterial } from 'three';
import { blend, bone, egg, skin, type V } from './room-statue';

const coil: V[] = [...Array(37)].map((_, i) => { const t = i / 36, r = 0.012 + t * 0.012; return [Math.cos(t * 25) * r, Math.sin(t * 25) * r, -0.56 + t * 0.24]; });
/** `r` à droite, `u` en haut, `d` vers la pointe. */
const horn = (r: number, u: number, d: number) => {
  const p: V = [r, u, d];
  let k = blend(egg(r, u, d + 0.29, 0.07, 0.07, 0.062), bone(p, [0, 0, -0.27], [0, 0, -0.08], 0.058, 0.054), 0.03);
  k = blend(k, Math.max(Math.hypot(r, u) - 0.064, Math.abs(d + 0.17) - 0.014), 0.004); // la bague
  for (const s of [-1, 1]) k = blend(k, blend(bone(p, [s * 0.05, 0.01, -0.29], [s * 0.09, 0.015, -0.3], 0.013, 0.013), egg(r - s * 0.115, u - 0.015, d + 0.3, 0.04, 0.027, 0.026), 0.01), 0.012);
  k = blend(k, bone(p, [0, 0, -0.02], [0, 0, 0.17], 0.098, 0.026), 0.05);
  k = blend(k, bone(p, [-0.05, 0, -0.01], [-0.17, 0.015, -0.05], 0.05, 0.005), 0.04); // la pointe de côté
  k = blend(k, Math.hypot(r - 0.105, u - 0.012, d - 0.005) - 0.066, 0.014); k = blend(k, Math.hypot(r - 0.085, u + 0.02, d - 0.09) - 0.05, 0.014); // les deux bulles
  k = blend(k, bone(p, [0, 0, 0.17], [0, 0, 0.56], 0.031, 0.007), 0.008);
  if (d < -0.29) for (let i = 1; i < coil.length; i++) k = blend(k, bone(p, coil[i - 1], coil[i], 0.008 + (i / 36) * 0.007, 0.008 + (i / 36) * 0.007), 0.004);
  return k;
};
/** Du verre : presque rien au milieu, une ligne de lumière sur les bords. */
const material = new ShaderMaterial({
  transparent: true, depthWrite: false, side: DoubleSide,
  vertexShader: 'varying vec3 n, look; void main() { n = normal; vec4 p = modelMatrix * vec4(position, 1.); look = transpose(mat3(modelMatrix)) * (cameraPosition - p.xyz); gl_Position = projectionMatrix * viewMatrix * p; }',
  fragmentShader: `varying vec3 n, look;
    void main() {
      vec3 N = normalize(n), V = normalize(look); float f = abs(dot(N, V)); if (dot(N, V) < 0.) N = -N;
      vec3 r = reflect(-V, N);
      float rim = pow(1. - f, 3.), spark = smoothstep(.93, .98, r.y) * .5 + exp(-pow((r.y - .12) / .05, 2.)) * smoothstep(.1, .8, r.x) * .5;
      gl_FragColor = vec4(mix(vec3(.1, .13, .17), vec3(.86, .93, 1.), clamp(rim * 1.4 + spark, 0., 1.)), clamp(.1 + rim * .9 + spark, 0., 1.));
    }`
});

export function buildGlass() {
  const group = new Group();
  group.add(new Mesh(skin(horn, [-0.2, -0.1, -0.59], [0.19, 0.1, 0.58], 0.0095), material), new Mesh(new CylinderGeometry(0.0025, 0.006, 0.38, 5, 1).rotateX(Math.PI / 2).translate(0, 0, 0.74), material));
  return group;
}
