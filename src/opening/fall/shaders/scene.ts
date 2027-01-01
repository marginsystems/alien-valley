import { AIR } from './air.ts';
import { GRAIN, MAP } from './common.ts';

const RIM = Math.hypot(MAP.fine, MAP.reach) / MAP.reach;

export const SCENE = `
precision highp float;
precision highp sampler3D;

varying vec3 vRay;
uniform sampler2D uGround, uClouds;
uniform sampler3D uBillows;
uniform vec2 uTurn, uAt;
uniform float uCover, uNear, uCloud, uTime, uDot;

#include <common>
${AIR}
${GRAIN}

const float BASE = 5.2;
const float TOP = 10.2;
const float LAYER = 6.5;
const float TEXEL = 0.2;

vec2 land(vec2 p) {
  return vec2(uTurn.x * p.x - uTurn.y * p.y, uTurn.y * p.x + uTurn.x * p.y) + uAt;
}

vec2 onMap(vec2 m) {
  return 0.5 + 0.5 * ${RIM.toFixed(6)} * m / sqrt(${(MAP.fine * MAP.fine).toFixed(1)} + dot(m, m));
}

float thick(vec2 m, float b) {
  float less = (1.0 - uCover) * 0.62 * exp(-dot(m, m) / 26000.0);
  return max(b * b - less, 0.0) / (1.0 - less * 0.7);
}

vec2 heap(vec2 m, float lod) {
  vec2 uv = onMap(m);
  float here = thick(m, textureLod(uClouds, uv, lod).r);
  float around = thick(m, textureLod(uClouds, uv, max(lod, 3.3)).r);
  vec2 elsewhere = onMap(vec2(m.y, -m.x) * 0.8 + vec2(20.0, -40.0));
  float n = textureLod(uClouds, elsewhere, max(lod, 1.0)).r;
  return max(vec2(here, around), vec2(n * 0.75, n * 0.4) * smoothstep(0.42, 0.95, n));
}

float crown(vec2 b) {
  return BASE + 0.2 + 3.5 * b.y + sqrt(b.x);
}
`;
