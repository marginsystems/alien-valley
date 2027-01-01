import { AIR } from './air.ts';

export const STARS_VERTEX = `
attribute float size;
attribute vec3 tint;
varying vec3 vTint;
uniform float uStars, uScale;

#include <common>
${AIR}

void main() {
  vec3 d = position;
  gl_Position = (projectionMatrix * vec4(mat3(viewMatrix) * d, 1.0)).xyww;
  vec3 sphere = shell(d.y, 0.0);
  float shown = sphere.z > 0.0 && d.y < 0.0 ? 0.0 : uStars;
  float lowest = max(height(d, max(-(PLANET + uHigh) * d.y, 0.0)), 0.0);
  vec3 through = exp(-BLUE * 1050.0 * exp(-lowest / BLUE_DEEP));
  vTint = tint * size * shown * through;
  gl_PointSize = 5.0 * uScale;
  if (shown < 0.001) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}
`;

export const STARS_FRAGMENT = `
varying vec3 vTint;

void main() {
  vec2 q = (gl_PointCoord - 0.5) * 5.0;
  gl_FragColor = vec4(vTint * exp(-dot(q, q) * 1.5), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;
