export const RADIUS = 3400;

export const MAP = { reach: 1040, fine: 230, sun: { east: 0.3746, south: 0.9272 } };

export const VERTEX = `
uniform vec3 uRight, uUp, uAhead;
varying vec3 vRay;

void main() {
  gl_Position = vec4(position.xy, 1.0, 1.0);
  vRay = uAhead + position.x * uRight + position.y * uUp;
}
`;

export const GRAIN = `
uniform float uGrain;

float grainAt(vec2 p) {
  return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715))));
}

vec3 grain() {
  vec2 p = gl_FragCoord.xy;
  vec3 a = vec3(grainAt(p), grainAt(p + vec2(47.0, 17.0)), grainAt(p + vec2(113.0, 71.0)));
  vec3 b = vec3(grainAt(p + vec2(29.0, 97.0)), grainAt(p + vec2(83.0, 5.0)), grainAt(p + vec2(7.0, 61.0)));
  return (a + b - 1.0) * uGrain;
}
`;
