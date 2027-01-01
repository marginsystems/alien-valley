import { SURFACE } from './body-model.ts';
import type { Surface } from './body-model.ts';
import { glslTurnOfLight } from './scan-light.ts';

const isAny = (...surfaces: Surface[]): string => surfaces.map((name) => `kind == ${SURFACE[name]}`).join(' || ');

export const declarations = /* glsl */ `
uniform sampler2D uGrain;
uniform vec3 sunDirection, hazeColor;
uniform float hazeDensity, uDust;
uniform vec4 uEye;
uniform float uGive, uWear;
varying vec3 vPart, vPartN, vInto, vWorldUp;
varying vec4 vTint, vTag;
flat varying float vBone;

${glslTurnOfLight}
const vec3 COOL = vec3(.09, .42, 1.), WARM = vec3(1., .17, .05);
const vec3 PRIMER = vec3(.17, .11, .075), GREASE = vec3(.018, .015, .012);
const vec3 RUST = vec3(.115, .055, .028), VERDIGRIS = vec3(.075, .042, .024);

float wdRough, wdMetal, wdOpen, wdBump = 0.;
vec3 wdGlow = vec3(0.);

struct Grain {
  vec4 broad, middle, fine;
};

vec4 wdGrainAt(vec2 u, vec2 dx, vec2 dy, float size, float offset) {
  return textureGrad(uGrain, u * size + offset, dx * size, dy * size);
}

Grain wdGrain(out float pixel) {
  vec3 facing = abs(vPartN), dx = dFdx(vPart), dy = dFdy(vPart);
  vec2 u, a, b;
  if (facing.y > max(facing.x, facing.z)) {
    u = vPart.xz;
    a = dx.xz;
    b = dy.xz;
  } else if (facing.x > facing.z) {
    u = vPart.zy;
    a = dx.zy;
    b = dy.zy;
  } else {
    u = vPart.xy;
    a = dx.xy;
    b = dy.xy;
  }
  u += vBone * vec2(.371, .173) + uWear;
  pixel = max(length(a), length(b));
  return Grain(wdGrainAt(u, a, b, 1.3, 0.), wdGrainAt(u, a, b, 4.7, .31), wdGrainAt(u, a, b, 15., .7));
}

vec3 wdPaint(vec3 c, vec3 bare, Grain g, float edge, float hollow, float pixel) {
  c *= .88 + .24 * g.broad.r;
  float chalk = smoothstep(.35, .85, g.broad.r) * smoothstep(-.2, .8, vWorldUp.y);
  c = mix(c, vec3(dot(c, vec3(.3, .55, .15))) * 1.08 + .015, chalk * .30);
  wdRough += .16 * (g.broad.r - .45) + .10 * (g.middle.g - .5);
  float hard = .925 - .58 * edge - .46 * (g.middle.r - .5) - .34 * (g.fine.g - .5) - .42 * (g.broad.r - .5);
  float scratch = smoothstep(.45, .85, g.middle.b) * smoothstep(.5, .8, g.broad.r);
  float chip = max((1. - smoothstep(.43, .50, hard)), scratch * .8 * (1. - smoothstep(.002, .006, pixel)));
  float primer = max((1. - smoothstep(.52, .62, hard)), scratch * .7);
  c = mix(mix(c, PRIMER, primer * .8), bare, chip);
  wdMetal = mix(wdMetal, .85, chip);
  wdRough = mix(wdRough, .42, chip);
  wdBump = -.00025 * chip;
  return c * (1. - .42 * smoothstep(.12, .75, hollow) * (.5 + .7 * g.middle.r));
}

vec3 wdMachine(vec3 c, vec3 bare, Grain g, float edge, float hollow) {
  c *= .78 + .40 * g.broad.r;
  wdRough += .16 * (g.middle.r - .5) + .10 * (g.fine.g - .5);
  float rubbed = edge * smoothstep(.30, .62, g.middle.r + .3 * g.fine.g) * .75;
  c = mix(c, bare, rubbed);
  wdMetal = mix(wdMetal, .9, rubbed);
  float grease = smoothstep(.55, .85, hollow + .35 * (g.broad.r - .4));
  wdRough = mix(wdRough, .40, grease * .6);
  wdMetal *= 1. - grease * .8;
  return mix(c, GREASE, grease * .7);
}

vec3 wdBareMetal(vec3 c, Grain g, float hollow) {
  c *= .76 + .40 * g.broad.r;
  wdRough += .14 * (g.middle.r - .5) + .12 * g.middle.b;
  float rust = smoothstep(.55, .85, g.middle.r * .6 + g.broad.r * .35 + hollow * .30);
  wdMetal *= 1. - rust * .6;
  wdRough = mix(wdRough, .8, rust * .7);
  return mix(c, RUST * (.6 + .8 * g.fine.g), rust * .4);
}

vec3 wdCopper(vec3 c, Grain g, float hollow) {
  c *= .72 + .5 * g.broad.r;
  float dull = smoothstep(.35, .8, g.middle.r * .6 + hollow * .5);
  wdRough += .25 * dull + .08 * (g.fine.g - .5);
  return mix(c, VERDIGRIS, dull * .6);
}

vec3 wdEye(vec3 lamp, float pixel) {
  const float SEGMENT = 6.2831853 / 9.;
  vec3 into = normalize(vInto);
  vec2 bend = into.xy / max(.35, -into.z) * .62;
  vec2 onMarks = vPart.xy + bend * .010, onBlades = vPart.xy + bend * .026, onLamp = vPart.xy + bend * .042;
  float soft = max(pixel * 1.2, .0004), rim = length(vPart.xy) / .0598;

  float marksAt = length(onMarks), marksAngle = atan(onMarks.y, onMarks.x);
  float marks = smoothstep(.0452 - soft, .0452 + soft, marksAt) * (1. - smoothstep(.0545 - soft, .0545 + soft, marksAt));
  marks *= step(.62, fract(marksAngle * 7.6394 + .2)) * (1. - smoothstep(.001, .004, pixel));

  float hole = mix(.012, .034, uEye.z), bladesAt = length(onBlades);
  float bladesAngle = atan(onBlades.y, onBlades.x) + uEye.z * 1.3;
  float edgeAt = bladesAt * cos((mod(bladesAngle, SEGMENT) - SEGMENT * .5) * .92);
  float blade = smoothstep(hole - soft, hole + soft, edgeAt);
  float leaf = .5 + .5 * fract(bladesAngle / SEGMENT + bladesAt * 9.);

  float lampAt = length(onLamp);
  float core = exp(-lampAt * lampAt / (.018 * .018)) * (1. - blade);
  float ring = exp(-pow((lampAt - .024) / .0028, 2.)) * (1. - blade) * .5;
  float spill = exp(-max(0., edgeAt - hole) / .009) * blade * .14;

  wdGlow = lamp * (.22 + uEye.x) * (core * 15. + ring * 5. + spill * 5. + marks * .5 * uEye.x);
  wdGlow += lamp * uEye.x * .20 * (1. - smoothstep(.2, 1., rim));
  wdRough = .05;
  vec3 c = mix(vec3(.004), vec3(.030, .032, .036) * (.35 + .9 * leaf), blade) + marks * vec3(.05);
  return c * (1. - .5 * smoothstep(.8, 1., rim));
}
`;

export const surface = /* glsl */ `
{
  int kind = int(vTag.x + .5);
  float pixel, edge = vTag.z / 255.;
  Grain g = wdGrain(pixel);
  vec3 lamp = turnOfLight(COOL, WARM, uEye.y), bare = vec3(.40, .385, .365) * (.7 + .5 * g.fine.g);
  vec3 c = vTint.rgb * vTint.rgb;
  wdRough = vTint.a;
  wdMetal = vTag.w / 255.;
  wdOpen = mix(.10, 1., vTag.y / 255.);
  float hollow = 1. - wdOpen;

  if (${isAny('paint')}) c = wdPaint(c, bare, g, edge, hollow, pixel);
  else if (${isAny('machine')}) c = wdMachine(c, bare, g, edge, hollow);
  else if (${isAny('metal', 'bolt')}) c = wdBareMetal(c, g, hollow);
  else if (${isAny('copper')}) c = wdCopper(c, g, hollow);
  else if (${isAny('rubber')}) {
    c *= .7 + .6 * g.broad.r;
    wdBump = .0002 * g.fine.g;
  } else if (${isAny('eye')}) c = wdEye(lamp, pixel);
  else if (${isAny('scan')}) wdGlow = lamp * (.05 + 5.5 * uEye.x) * (.5 + .5 * smoothstep(-.2, .8, vPartN.z));
  else if (${isAny('beacon')}) wdGlow = mix(vec3(1., .42, .10), WARM, uEye.y) * uEye.w * 7. * (.4 + .6 * wdOpen);
  else if (${isAny('tail')}) wdGlow = vec3(1., .09, .03) * .9;
  else if (${isAny('heat')}) wdGlow = vec3(1., .33, .09) * uGive * 1.1;

  float lies = smoothstep(.25, .95, vWorldUp.y), patchy = .55 * g.middle.r + .45 * g.broad.r;
  float dust = clamp((lies * .58 + hollow * .40 + .12 + uDust * .3) * (.30 + 1.30 * patchy) - .10, 0., .85);
  if (${isAny('lens', 'eye')}) dust *= .22;
  else if (${isAny('scan', 'beacon', 'tail')}) dust *= .35;
  else if (${isAny('heat')}) dust *= .2;
  c = mix(c, mix(vec3(.235, .132, .072), vec3(.36, .232, .138), g.middle.r), dust * .86);
  wdRough = mix(wdRough, .97, dust);
  wdMetal *= 1. - dust;
  wdBump += .0002 * g.fine.g * dust;
  wdGlow *= 1. - dust * .7;
  diffuseColor.rgb = c;
}
`;

export const relief = /* glsl */ `
{
  float near = 1. - smoothstep(.0006, .003, length(fwidth(vPart)));
  if (near > 0.) {
    vec2 slope = vec2(dFdx(wdBump), dFdy(wdBump)) * near;
    vec3 alongX = dFdx(-vViewPosition), alongY = dFdy(-vViewPosition);
    vec3 r1 = cross(alongY, normal), r2 = cross(normal, alongX);
    float det = dot(alongX, r1) * faceDirection;
    normal = normalize(abs(det) * normal - sign(det) * (slope.x * r1 + slope.y * r2));
  }
}
`;

export const shelter = /* glsl */ `
{
  float facing = saturate(dot(geometryNormal, geometryViewDir));
  reflectedLight.indirectDiffuse *= wdOpen;
  reflectedLight.indirectSpecular *= computeSpecularOcclusion(facing, wdOpen, material.roughness);
  reflectedLight.directSpecular *= smoothstep(.0, .5, wdOpen);
}
`;

export const distantHaze = /* glsl */ `
#ifndef USE_FOG
  gl_FragColor.rgb = mix(gl_FragColor.rgb, hazeColor, 1. - exp(-hazeDensity * length(vViewPosition)));
#endif
`;

export const vertexDeclarations = /* glsl */ `
#include <common>
attribute vec4 tint, tag;
varying vec3 vPart, vPartN, vInto, vWorldUp;
varying vec4 vTint, vTag;
flat varying float vBone;
`;

export const vertexOutputs = /* glsl */ `
#include <project_vertex>
vPart = position;
vWorldUp = normalize(mat3(modelMatrix) * objectNormal);
vTint = tint;
vTag = tag;
vBone = skinIndex.x;
vInto = ((modelMatrix * vec4(transformed, 1.)).xyz - cameraPosition) * mat3(boneX);
`;
