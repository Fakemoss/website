// Le dessin : trois aplats, des hachures entre la lumière et l'ombre, les creux des muscles à l'encre, une lumière qui découpe le bord, et un trait dehors, plus gras vers le bas.
import { BackSide, Color, ShaderMaterial, Vector3 } from 'three';

export interface Ink {
  color: { value: Color }; /** Ce que devient la couleur à l'ombre. */ shade: { value: Color }; rim: { value: Color }; ink: { value: Color };
  light: { value: Vector3 }; /** Largeur d'un trait, en pixels. */ pen: { value: number }; /** 0 à 1 : tout blanc, à l'impact. */ flash: { value: number }; /** Les couleurs qui basculent pendant le coup final. */ swap: { value: number }; high: { value: number };
}
export const mix = (color: string, shade: string, rim = '#fff1c9'): Ink => ({ color: { value: new Color(color) }, shade: { value: new Color(shade) }, rim: { value: new Color(rim) }, ink: { value: new Color('#120d14') }, light: { value: new Vector3(-0.35, 0.75, 0.55).normalize() }, pen: { value: 1 }, flash: { value: 0 }, swap: { value: 0 }, high: { value: 720 } });

const SKIN = /* glsl */ `#include <common>
#include <skinning_pars_vertex>
attribute float crease, kind; attribute vec3 tint; varying vec3 vN; varying vec3 vP; varying float vC; varying vec3 vT; flat varying float vK;`;
const MOVE = /* glsl */ `#include <skinbase_vertex>
#include <beginnormal_vertex>
#include <skinnormal_vertex>
#include <begin_vertex>
#include <skinning_vertex>
vec4 world = modelMatrix * vec4(transformed, 1.0); vN = mat3(modelMatrix) * objectNormal; vP = world.xyz; vC = crease; vT = tint; vK = kind;`;

export const inked = (ink: Ink) => new ShaderMaterial({
  uniforms: ink as unknown as Record<string, { value: unknown }>,
  vertexShader: `${SKIN}\nvoid main() {\n${MOVE}\ngl_Position = projectionMatrix * viewMatrix * world; }`,
  fragmentShader: /* glsl */ `#include <common>
  uniform vec3 color, shade, rim, ink, light; uniform float pen, flash, swap; varying vec3 vN; varying vec3 vP; varying float vC; varying vec3 vT; flat varying float vK;
  float edge(float a, float x) { float w = fwidth(x) * 0.8 + 0.004; return smoothstep(a - w, a + w, x); }
  void main() {
    vec3 n = normalize(vN), eye = normalize(cameraPosition - vP);
    float lit = dot(n, light) - vC * 0.9, bright = edge(0.16, lit), deep = 1.0 - edge(-0.3, lit);
    vec3 own = color * vT * vT; // la couleur de la pièce ; vT² : du sRVB à la lumière
    vec3 c = mix(own * shade, own, bright);
    c = mix(c, own * shade * shade * 0.8, deep);
    float seen = step(0.02, color.r + color.g), gloss = dot(n, normalize(light + eye)), back = dot(n, normalize(vec3(0.8, 0.15, 0.3))); bool skin = vK < 0.5;
    if (skin) { float warm = smoothstep(0.05, 0.2, own.r - own.b); c = mix(c, own + (mix(vec3(1.0), vec3(1.0, 0.7, 0.45), warm) - own) * mix(0.55, 0.5, warm) * seen, edge(0.93 + warm * 0.018, gloss - vC * 0.3)); }
    else if (vK < 1.5) { // latex : presque noir, des reflets blancs à bord net
      c = mix(own * 0.6, own + vec3(0.012, 0.011, 0.022) * seen, edge(0.35, lit)); c = mix(c, vec3(0.085, 0.085, 0.13) * seen, edge(0.86, gloss)); c = mix(c, vec3(0.95, 0.96, 1.0) * seen, edge(0.955, gloss)); c = mix(c, vec3(0.13, 0.11, 0.2) * seen, edge(0.86, back) * (1.0 - edge(0.96, back)));
    } else if (vK < 2.5) { c = mix(c, own + vec3(0.03) * seen, edge(0.5, lit)); c = mix(c, own + vec3(0.2, 0.19, 0.22) * seen, edge(0.945, gloss)); }
    else if (vK < 3.5) { c = mix(own * 0.18, own, edge(-0.05, n.y)); c = mix(c, own * 0.35, edge(0.42, n.y) * (1.0 - edge(0.62, n.y))); c = mix(c, vec3(seen), edge(0.86, gloss)); }
    else if (vK < 4.5) { float hair = fract(vP.y * 30.0 + vP.x * 34.0 + sin(vP.x * 90.0 + vP.y * 40.0) * 0.22); c = mix(c, c * 0.6, step(hair, 0.14) * step(0.2, lit) * (1.0 - step(0.62, lit))); c = mix(c, own + vec3(0.035, 0.033, 0.045) * seen, edge(0.93 + sin(vP.x * 120.0 + vP.y * 80.0) * 0.012, gloss)); }
    else if (vK < 5.5) { float w = sin(vP.x * 90.0 + vP.z * 70.0) * 0.03; c = own; c = mix(c, vec3(0.022, 0.023, 0.04) * seen, edge(0.72 + w, gloss)); c = mix(c, vec3(0.42, 0.45, 0.6) * seen, edge(0.965 + w * 0.5, gloss)); }
    else if (vK < 6.5) { c = mix(own * 0.5, own, edge(-0.1, dot(n, light))); c = mix(c, own * 1.7 + vec3(0.015) * seen, edge(0.66, dot(n, light))); }
    else if (vK < 7.5) c = own;
    else { c = mix(own, own + vec3(0.12, 0.11, 0.16) * seen, edge(0.5, lit)); c = mix(c, vec3(0.8) * seen, edge(0.93, gloss)); }
    // des hachures, serrées quand l'ombre s'épaissit
    float band = smoothstep(0.34, 0.12, lit) * smoothstep(-0.5, -0.05, lit), at = (gl_FragCoord.x * 0.62 + gl_FragCoord.y * 0.78) / (pen * 5.2), near = abs(fract(at) - 0.5) * 2.0, thin = fwidth(at) * 2.0;
    float hatch = (vK < 0.5 || vK > 5.5 && vK < 6.5 || vK > 3.5 && vK < 4.5 ? 1.0 : 0.0) * smoothstep(band * 0.5 + thin, band * 0.5 - thin, near) * step(0.03, band);
    c = mix(c, ink, hatch * 0.82);
    c = mix(c, ink, edge(0.42, vC) * 0.9);
    float side = 1.0 - max(0.0, dot(n, eye)), glow = edge(0.62, side) * step(0.1, dot(n, normalize(vec3(0.85, 0.35, -0.4)))); c = mix(c, rim, glow * (vK > 6.5 && vK < 7.5 || vK > 4.5 && vK < 5.5 ? 0.0 : vK > 5.5 ? 0.0 : vK > 0.5 && vK < 1.5 ? 0.5 : 0.9));
    float grey = dot(c, vec3(0.3, 0.6, 0.1)); c = mix(c, mix(vec3(0.16, 0.02, 0.32), vec3(1.0, 0.86, 0.2), smoothstep(0.05, 0.6, grey)), swap);
    gl_FragColor = vec4(mix(c, vec3(1.0), flash), 1.0);
    #include <colorspace_fragment>
  }`
});

export const outlined = (ink: Ink) => new ShaderMaterial({
  uniforms: ink as unknown as Record<string, { value: unknown }>, side: BackSide,
  vertexShader: `${SKIN}\nuniform float pen, high;\nvoid main() {\n${MOVE}
  vec4 p = projectionMatrix * viewMatrix * world; vec3 n = normalize(mat3(viewMatrix) * vN);
  float fat = pen * (1.5 + 1.1 * clamp(-vN.y * 0.7 + vN.x * 0.3, -0.5, 1.0)); // plus gras dessous
  p.xy += normalize(n.xy + 1e-5) * vec2(projectionMatrix[0][0] / projectionMatrix[1][1], 1.0) * fat * 2.0 / high * p.w; p.z += 0.0004 * p.w; gl_Position = p; }`,
  fragmentShader: `uniform vec3 ink; uniform float flash; void main() { gl_FragColor = vec4(mix(ink, vec3(1.0), flash * 0.0), 1.0);\n#include <colorspace_fragment>\n}`
});
