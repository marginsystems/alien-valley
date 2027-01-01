import { RADIUS } from './common.ts';

export const AIR = `
#define PLANET ${RADIUS}.0

uniform float uHigh, uLens;
uniform vec3 uSun, uSunLight;

const vec3 BLUE = vec3(5.8, 13.5, 33.1) * 0.62e-3;
const float DUST = 0.011;
const float BLUE_DEEP = 8.0;
const float DUST_DEEP = 2.6;
const float AIR_TOP = 75.0;
const vec3 DUST_COLOUR = vec3(0.96, 0.86, 0.72);

vec3 shell(float up, float altitude) {
  float b = (PLANET + uHigh) * up;
  float c = (uHigh - altitude) * (2.0 * PLANET + uHigh + altitude);
  float k = b * b - c;
  if (k <= 0.0) return vec3(-b, -b, k);
  float s = sqrt(k);
  return b < 0.0 ? vec3(c / (s - b), s - b, k) : vec3(-b - s, -c / (s + b), k);
}

float height(vec3 d, float t) {
  return uHigh + t * d.y + 0.5 * t * t * (1.0 - d.y * d.y) / (PLANET + uHigh);
}

float slant(float up, float deep) {
  float c = sqrt(PI * 0.5 * PLANET / deep);
  if (up > 0.0) return c / ((c - 1.0) * up + 1.0);
  return c / max(1.0 - (c - 1.0) * -up * 0.35 / (1.0 + 9.0 * -up), 0.02);
}

float day(float up) {
  return pow(max(up, 0.0), 0.62) * uLens;
}

vec3 sunAt(float altitude, float up) {
  float a = max(altitude, 0.0);
  vec3 blue = BLUE * BLUE_DEEP * exp(-a / BLUE_DEEP) * slant(up, BLUE_DEEP);
  vec3 dust = DUST * vec3(1.0, 1.12, 1.35) * DUST_DEEP * exp(-a / DUST_DEEP) * slant(up, DUST_DEEP);
  return exp(-(blue + dust));
}

float sunUp(vec3 p) {
  return dot(normalize(p + vec3(0.0, PLANET + uHigh, 0.0)), uSun);
}

vec3 air(vec3 d, float from, float to, out vec3 through) {
  through = vec3(1.0);
  vec3 top = shell(d.y, AIR_TOP);
  if (top.z <= 0.0) return vec3(0.0);
  float a = max(from, top.x);
  float b = min(to, top.y);
  if (b <= a) return vec3(0.0);

  float s = (b - a) / float(STEPS);
  float mu = dot(d, uSun);
  float g = 0.72;
  float clearPhase = 3.0 / (16.0 * PI) * (1.0 + mu * mu);
  float dustPhase = (1.0 - g * g) / (4.0 * PI * pow(1.0 + g * g - 2.0 * g * mu, 1.5));
  vec3 sum = vec3(0.0);
  vec3 deep = vec3(0.0);

  for (int i = 0; i < STEPS; i++) {
    float t = a + (float(i) + 0.5) * s;
    float h = max(height(d, t), 0.0);
    vec3 blue = BLUE * exp(-h / BLUE_DEEP) * s;
    float dust = DUST * exp(-h / DUST_DEEP) * s;
    vec3 stop = blue + dust;
    vec3 sun = sunAt(h, sunUp(d * t));
    vec3 fromBlue = blue * (clearPhase * sun + 0.055 * sqrt(sun));
    vec3 fromDust = dust * DUST_COLOUR * (dustPhase * sun + 0.05 * sqrt(sun));
    sum += (fromBlue + fromDust) * exp(-deep - stop * 0.5);
    deep += stop;
  }

  through = exp(-deep);
  return sum * uSunLight;
}
`;
