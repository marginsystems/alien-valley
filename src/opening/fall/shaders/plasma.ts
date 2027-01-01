export const PLASMA = `
uniform mat3 uShip;
uniform float uHeat, uFlicker;

const vec3 WIND = vec3(0.0, -0.3987, 0.9171);
const vec3 WIND_UP = vec3(0.0, 0.9171, 0.3987);

vec3 hot(float v) {
  vec3 c = mix(vec3(1.0, 0.33, 0.11), vec3(1.0, 0.225, 0.05), smoothstep(0.05, 0.6, v));
  c = mix(c, vec3(1.0, 0.30, 0.075), smoothstep(0.5, 1.8, v));
  return mix(c, vec3(1.0, 0.68, 0.34), smoothstep(1.5, 4.2, v));
}

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

float smoke(vec3 p) {
  return texture(uBillows, p).g;
}

float sheets(vec2 o, float z, float s, float along) {
  float sum = 0.0;
  float share = 1.0;
  for (int i = 0; i < 3; i++) {
    float f = float(i);
    float r = 1.5 + f * 1.1;
    vec3 p = vec3(o * r, (z * r + uTime * (13.0 + 5.0 * f)) * 0.045 + f * 0.31);
    vec2 bend = vec2(smoke(vec3(p.xy * 0.11, p.z * 1.7)), smoke(vec3(p.yx * 0.12 + 0.4, p.z * 1.5 + 0.2))) - 0.59;
    vec2 q = p.xy + bend * (1.1 + 0.5 * f);
    float tongue = smoothstep(0.47, 1.0, smoke(vec3(q * 0.13, p.z * 0.9 + 0.6)));
    float thread = smoke(vec3(q * 0.52 + 0.3, p.z * 0.6));
    float rim = pow(max(1.0 - abs(thread * 2.0 - 1.18), 0.0), 9.0);
    float bright = smoothstep(0.5, 0.95, thread);
    sum += share * (tongue * (0.70 + 1.7 * bright + 0.45 * rim) + 0.12 * bright);
    share *= 0.72;
  }
  float cushion = smoothstep(0.66, 0.965, along);
  if (cushion <= 0.0) return sum;
  vec2 across = o * s * (0.55 - 0.10 * s);
  float boil = smoke(vec3(across + 0.17 * smoke(vec3(across * 2.1, uTime * 1.1)), uTime * 1.9));
  return mix(sum, 0.26 + 1.25 * smoothstep(0.48, 0.95, boil), cushion);
}

vec3 sparks(vec2 o, float z, float s, float along) {
  vec3 sum = vec3(0.0);
  float around = atan(o.y, o.x) / 6.2831853 + 0.5;
  for (int i = 0; i < 2; i++) {
    float f = float(i);
    float turns = 34.0 + 26.0 * f;
    float a = around * turns;
    float cell = floor(a);
    float h = hash(vec2(cell, f + 3.0));
    float l = z * (1.2 + f) * 0.16 + uTime * (2.4 + 2.2 * h) + h * 17.0;
    float n = floor(l);
    float dice = hash(vec2(cell + n * 57.0, f));
    float on = step(0.93 - 0.08 * uHeat, dice) * smoothstep(0.25, 0.8, uHeat);
    float x = (a - cell - 0.2 - 0.6 * hash(vec2(dice * 91.0, cell))) / turns * 6.2831853 * s;
    float y = l - n;
    float w = max(uDot * 0.8, 0.0009 + 0.0007 * h);
    float body = exp(-x * x / (w * w)) * smoothstep(0.0, 0.02, y) * smoothstep(0.022 + 0.055 * h, 0.008, y);
    sum += vec3(1.0, 0.56, 0.22) * on * (1.5 + 5.0 * h) * body * smoothstep(1.0, 0.9, abs(along));
  }
  return sum;
}

vec4 plasma(vec3 ray) {
  vec3 d = uShip * ray;
  float along = dot(d, WIND);
  float s = max(length(d - along * WIND), 1e-3);
  vec2 o = vec2(d.x, dot(d, WIND_UP)) / s;
  float z = along / s;
  float front = smoothstep(-0.75, 0.95, along);

  float veil = 0.09 * front * front + 0.42 * pow(max(along, 0.0), 7.0);
  veil *= 0.75 + 0.5 * smoke(vec3(o * 0.3 * smoothstep(0.0, 0.5, s), min(z, 3.5) * 0.05 + uTime * 0.8));
  float v = veil + sheets(o, z, s, along) * (0.18 + 1.05 * front * front);

  v *= mix(0.45, 1.0, smoothstep(0.15, 1.1, v));
  float spread = smoothstep(0.12, 0.75, uHeat);
  float edge = mix(0.90, -1.3, spread);
  v *= smoothstep(edge - 0.32, edge + 0.16, along);
  v *= uFlicker * mix(uHeat * 0.62, uHeat * uHeat, spread) * 1.15;
  v *= mix(1.0, 0.35 + 0.65 * smoothstep(0.0, 1.3, v), spread);
  return vec4(hot(v) * v * 1.22 + sparks(o, z, s, along), v);
}
`;
