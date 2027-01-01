export const KINDS = [
  'white',
  'orange',
  'graphite',
  'metal',
  'rubber',
  'tile',
  'foil',
  'lamp',
  'char',
  'under',
  'tank',
  'copper',
] as const;

export type Kind = (typeof KINDS)[number];

const is = (...kinds: Kind[]): string => `(${kinds.map((kind) => `kind == ${KINDS.indexOf(kind)}`).join(' || ')})`;

export const VERTEX_PARS = /* glsl */ `
attribute vec2 place;
attribute vec4 tag;
attribute float tone;
#ifdef PIECES
attribute vec3 local;
attribute vec3 localNormal;
attribute vec4 turn;
flat varying vec4 vTurn;
#endif
varying vec3 vLocal, vLocalNormal, vLand;
varying vec2 vPlace;
varying vec3 vMask;
flat varying float vTone;
flat varying int vKind;
`;

export const VERTEX_MAIN = /* glsl */ `
vKind = int(tag.x * 255. + .5);
vMask = tag.yzw;
vTone = tone;
vPlace = place;
vLand = (modelMatrix * vec4(transformed, 1.)).xyz;
#ifdef PIECES
vLocal = local;
vLocalNormal = localNormal;
vTurn = turn;
#else
vLocal = position;
vLocalNormal = normal;
#endif
`;

export const FRAGMENT_PARS = /* glsl */ `
uniform highp sampler2DArray uSurfaces;
uniform sampler2D uGrain, uLight, uInk;
uniform highp sampler2DShadow uOwn;
uniform mat4 uOwnMatrix;
uniform float uOwnTexel, uReach, uBroken, uEmber, uSoilLevel;
uniform vec3 uLook[${KINDS.length}];
uniform float uRough[${KINDS.length}];
uniform vec3 sunDirection, sunColor, skyColor, groundColor, hazeColor;
uniform float hazeDensity;
#ifdef PIECES
flat varying vec4 vTurn;
#else
uniform mat3 uTurn;
uniform vec3 uMarkAt[MARKS], uMarkU[MARKS], uMarkV[MARKS], uMarkInk[MARKS];
uniform vec4 uMarkRect[MARKS];
#endif
varying vec3 vLocal, vLocalNormal, vLand;
varying vec2 vPlace;
varying vec3 vMask;
flat varying float vTone;
flat varying int vKind;

float pdShade = 1.;
float paintRough, paintMetal;
vec2 paintLight;
vec3 paintNormal, paintGlow = vec3(0.);

float stipple() { return fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))); }

vec3 toLand(vec3 v) {
#ifdef PIECES
  return v + 2. * cross(vTurn.xyz, cross(vTurn.xyz, v) + vTurn.w * v);
#else
  return uTurn * v;
#endif
}

float pdOwn(vec3 at, vec3 n) {
  vec3 c = (uOwnMatrix * vec4(at + n * uOwnTexel * 3.2 + sunDirection * uOwnTexel * 2., 1.)).xyz;
  if (any(lessThan(c.xy, vec2(0.))) || any(greaterThan(c.xy, vec2(1.)))) return 1.;
  float t = 6.2832 * stipple();
  mat2 m = mat2(cos(t), sin(t), -sin(t), cos(t));
  float e = 1.6 / float(textureSize(uOwn, 0).x);
  float lit = texture(uOwn, c);
  lit += texture(uOwn, vec3(c.xy + m * vec2(.72, .28) * e, c.z));
  lit += texture(uOwn, vec3(c.xy + m * vec2(-.32, .81) * e, c.z));
  lit += texture(uOwn, vec3(c.xy + m * vec2(-.86, -.30) * e, c.z));
  lit += texture(uOwn, vec3(c.xy + m * vec2(.36, -.88) * e, c.z));
  return lit * .2;
}

struct Sheet { vec2 q, dx, dy; vec3 u, v; };
Sheet sheetA, sheetB;
float shareB;

Sheet sheetAlong(int axis, vec3 p, vec3 px, vec3 py) {
  if (axis == 0) return Sheet(p.zy, px.zy, py.zy, vec3(0., 0., 1.), vec3(0., 1., 0.));
  if (axis == 1) return Sheet(p.xz, px.xz, py.xz, vec3(1., 0., 0.), vec3(0., 0., 1.));
  return Sheet(p.xy, px.xy, py.xy, vec3(1., 0., 0.), vec3(0., 1., 0.));
}

void chooseSheets(vec3 p, vec3 n) {
  vec3 a = abs(n), px = dFdx(p), py = dFdy(p);
  int first = a.x >= a.y && a.x >= a.z ? 0 : a.y >= a.z ? 1 : 2;
  int one = (first + 1) % 3, two = (first + 2) % 3, second = a[one] > a[two] ? one : two;
  shareB = .5 * smoothstep(.70, 1., a[second] / a[first]);
  sheetA = sheetAlong(first, p, px, py);
  sheetB = sheetAlong(second, p, px, py);
}

vec4 scanOn(Sheet s, int layer, float size) {
  vec2 k = vec2(1., -1.) / size, shift = vec2(vTone * 7.3, vTone * 3.1) + float(layer) * .37;
  return textureGrad(uSurfaces, vec3(s.q * k + shift, float(layer)), s.dx * k, s.dy * k);
}

vec4 scan(int layer, float size, out vec3 relief) {
  vec4 a = scanOn(sheetA, layer, size);
  relief = sheetA.u * (a.x * 2. - 1.) + sheetA.v * (a.y * 2. - 1.);
  if (shareB < .004) return a;
  vec4 b = scanOn(sheetB, layer, size);
  relief = mix(relief, sheetB.u * (b.x * 2. - 1.) + sheetB.v * (b.y * 2. - 1.), shareB);
  return mix(a, b, shareB);
}

vec4 grainOn(Sheet s, vec2 size, vec2 shift) { return textureGrad(uGrain, s.q * size + shift, s.dx * size, s.dy * size); }

vec4 grainAt(vec2 size, vec2 shift) {
  vec4 a = grainOn(sheetA, size, shift);
  return shareB < .004 ? a : mix(a, grainOn(sheetB, size, shift), shareB);
}

vec3 temper(float h) {
  vec3 c = mix(vec3(.50, .47, .43), vec3(.43, .31, .185), smoothstep(.15, .45, h));
  c = mix(c, vec3(.205, .150, .112), smoothstep(.45, .68, h));
  return mix(c, vec3(.100, .104, .112), smoothstep(.68, .95, h));
}
`;

const INK = /* glsl */ `
#ifndef PIECES
  if (painted) {
    vec2 at = vec2(0.), dx = vec2(0.), dy = vec2(0.);
    vec3 ink = vec3(-1.), px = dFdx(p), py = dFdy(p);
    for (int i = 0; i < MARKS; i++) {
      vec3 d = p - uMarkAt[i];
      vec3 a = uMarkU[i] / dot(uMarkU[i], uMarkU[i]), b = -uMarkV[i] / dot(uMarkV[i], uMarkV[i]);
      vec2 q = vec2(dot(d, a), dot(d, b)), size = uMarkRect[i].zw * .5;
      vec3 out_ = cross(uMarkU[i], uMarkV[i]);
      if (max(abs(q.x), abs(q.y)) > 1. || dot(out_, n) < .55 * length(out_) || abs(dot(d, normalize(out_))) > .35) continue;
      at = uMarkRect[i].xy + size * (q + 1.);
      dx = vec2(dot(px, a), dot(px, b)) * size;
      dy = vec2(dot(py, a), dot(py, b)) * size;
      ink = uMarkInk[i];
    }
    float much = textureGrad(uInk, at, dx, dy).r;
    if (ink.r >= 0.) colour = mix(colour, ink * (.8 + .5 * g1.r), much * smoothstep(.12 + .24 * g1.r, .18 + .24 * g1.r, hard) * .94);
  }
#endif
`;

const PAINTED = /* glsl */ `
    vec3 flaking;
    vec4 coat = scan(0, 1., relief), worn = scan(1, 1.7, flaking);
    float hard = .58 * worn.a + .30 * g2.r + .22 * g3.g;
    colour *= mix(1., clamp(coat.a * 2., .3, 1.5), .55) * (.94 + .12 * g1.r);
    paintRough += (coat.b - .51) * 1.6 + .10 * (g1.r - .5) + .08 * (g2.g - .5);
    float side = 1. - smoothstep(.55, .9, abs(land.y)), faint = kind == 2 ? .5 : 1.;
    float run = grainAt(vec2(2.3, .14), vec2(0.)).g * smoothstep(.35, .75, grainAt(vec2(.45, .12), vec2(0.)).r);
    float thinRun = smoothstep(.55, .85, grainAt(vec2(9., .30), vec2(.3)).g) * smoothstep(.45, .7, g1.r);
    float grime = smoothstep(.40, .74, g1.r * .65 + g2.r * .35);
    colour *= 1. - (vec3(.30, .34, .40) * run * side + vec3(.15, .18, .23) * thinRun * side + vec3(.12, .15, .20) * grime) * faint;
    ${INK}
    float scrape = smoothstep(.60, .80, grainAt(vec2(.16, 8.), vec2(.5)).g) * smoothstep(.75, .25, p.y + .5 * (g1.r - .5)) * uBroken;
    colour = mix(colour, colour * vec3(.60, .55, .50), scrape * .55 * faint);
    float scald = smoothstep(.70, -.15, p.y + .45 * (g1.r - .5)) * mix(.30, 1., smoothstep(.2, 3., p.z)) * mix(.4, 1., uBroken);
    scald *= .55 + .6 * grainAt(vec2(.35, 1.6), vec2(.2)).r;
    colour *= mix(vec3(1.), vec3(.58, .43, .31), clamp(scald, 0., .85) * faint);
    float ends = smoothstep(.32, .9, edge);
    float rubbed = smoothstep(.55, .0, p.y + .6 * (g1.r - .5)) * .14 * uBroken;
    float much = .03 + .40 * ends * (.25 + 1.0 * g1.r) + .42 * smoothstep(.15, .85, soot) * (.4 + 1.1 * g1.r) + rubbed;
    float bare = 1. - smoothstep(much - .05, much + .02, hard), primer = 1. - smoothstep(much + .02, much + .07, hard);
    float line = smoothstep(.45, .8, grainAt(vec2(1.9), vec2(.6)).b) * smoothstep(.42, .7, g1.r);
    bare = max(bare, line * .55);
    relief = mix(relief, flaking * 1.2, max(bare, primer) * smoothstep(.02, .2, much));
    vec3 tan_ = colour * vec3(.74, .55, .38);
    colour = mix(colour, tan_, smoothstep(.03, .34, soot + .22 * (g1.r - .5)) * .85);
    colour = mix(colour, vec3(.235, .225, .150) * (.8 + .4 * g2.g), primer * .75);
    vec3 alloy = mix(vec3(.47, .46, .44), temper(soot + .3 * g1.r), smoothstep(.08, .4, soot)) * (.7 + .5 * g2.g);
    colour = mix(colour, alloy, bare);
    paintMetal = bare * .85;
    paintRough = mix(paintRough, .40 + .25 * g2.g, bare);
`;

const METALS = /* glsl */ `
    vec4 worn = scan(1, 1.9, relief);
    paintMetal = 1.;
    paintRough += .18 * (g1.r - .5) + .14 * (g2.g - .5) + .22 * g1.b + .10 * (1. - worn.a);
    colour *= .74 + .32 * g1.r + .12 * worn.a;
    float glow = heat * (.55 + .75 * g1.r);
    colour = mix(colour, temper(glow) * (.8 + .4 * g2.g), smoothstep(.1, .5, heat));
    float dull = smoothstep(.5, .85, g2.r + .2 * (1. - worn.a)) * .55;
    colour = mix(colour, colour * vec3(.62, .55, .47), dull);
    paintRough = mix(paintRough, .74, dull * .7);
    paintMetal -= .4 * dull;
    relief *= .25;
`;

const MINERAL = /* glsl */ `
    vec4 crust = scan(2, ${is('tile')} ? .9 : 1.6, relief);
    relief *= 1.5;
    colour *= .45 + 1.1 * crust.a;
    if (${is('tile')}) {
      colour *= .55 + .8 * vTone;
      colour = mix(colour, vec3(.030, .027, .025), smoothstep(.45, .8, g1.r + .3 * (grainAt(vec2(.5, 2.4), vec2(.1)).r - .5)) * .7);
      colour = mix(colour, vec3(.15, .135, .12), smoothstep(.5, 1., edge + .6 * (g2.r - .5)) * .45);
    } else {
      colour = mix(colour, vec3(.10, .092, .085), smoothstep(.55, .9, g1.r + .3 * (crust.a - .5)) * .6);
      float coal = smoothstep(.63, .80, g1.r * .5 + g2.r * .5) * smoothstep(.55, .75, grainAt(vec2(.55), vec2(.17)).r);
      coal *= smoothstep(.35, .75, crust.a + .3 * edge) * uEmber;
      paintGlow = vec3(1.5, .26, .03) * coal * coal;
    }
`;

const SHINY = /* glsl */ `
    if (${is('foil')}) {
      scan(2, .55, relief);
      relief *= 1.6;
      paintMetal = 1.;
      paintRough += .18 * g2.r;
      colour *= .8 + .4 * g1.r;
    } else if (${is('lamp')}) {
      colour = mix(vec3(.030, .034, .036), vec3(.10, .13, .12), step(.8, vTone));
      paintRough = .06 + .25 * smoothstep(.5, .9, g1.r);
    } else {
      colour *= .75 + .5 * g1.r;
      paintRough += .12 * (g2.g - .5);
      if (${is('copper')}) {
        paintMetal = .9;
        colour = mix(colour, vec3(.10, .075, .06), smoothstep(.4, .8, g1.r) * .6);
      }
    }
`;

const GRIME = /* glsl */ `
  float licked = grainAt(vec2(2.1, .42), vec2(.4)).r;
  float black = smoothstep(.30, .92, soot + .30 * (g1.r - .5) + .50 * (licked - .5) + .30 * (g2.r - .5) + .12 * (g3.g - .5));
  if (black > .003) {
    vec3 crusted;
    vec4 crust = scan(2, 1.3, crusted);
    colour = mix(colour, vec3(.019, .017, .016) * (.5 + 1.2 * crust.a), black * .95);
    relief = mix(relief, crusted * .9, black * .8);
    paintRough = mix(paintRough, .94, black);
    paintMetal *= 1. - .92 * black;
  }
  float open = clamp(paintLight.x + paintLight.y, 0., 1.), lies = smoothstep(.45, .97, land.y);
  float height = vLand.y - uSoilLevel, low = 1. - smoothstep(.05, .85, height + .7 * (g1.r - .5));
  float thin = .55 * g2.r + .45 * g1.r, corner = 1. - smoothstep(.10, .5, open);
  float dust = lies * .46 + low * .85 * (.35 + .65 * thin) + corner * .22 + .05;
#ifdef PIECES
  dust = lies * .55 + (1. - smoothstep(.0, .28, vLocal.y)) * .55 + corner * .25;
#endif
  dust = clamp(dust * (.25 + 1.45 * thin) - .07, 0., .93) * uBroken;
  if (${is('lamp', 'foil')}) dust *= .5;
  vec3 soil = mix(vec3(.27, .155, .083), vec3(.38, .245, .145), g2.r);
  colour = mix(colour, soil, dust * .85);
  paintRough = mix(paintRough, .96, dust);
  paintMetal *= 1. - dust;
  relief *= 1. - .6 * dust;
`;

export const SURFACE = /* glsl */ `
{
  int kind = vKind;
  vec3 p = vLocal, n = normalize(vLocalNormal), land = toLand(n), colour = uLook[kind] * (.93 + .14 * vTone);
  float edge = vMask.x, soot = vMask.y, heat = vMask.z;
#ifndef PIECES
  soot *= uBroken;
#endif
  vec2 texels = vPlace * float(textureSize(uLight, 0).x);
  float level = .5 * log2(max(dot(dFdx(texels), dFdx(texels)), dot(dFdy(texels), dFdy(texels))));
  paintLight = pow(textureLod(uLight, vPlace, clamp(level, 0., 2.)).rg, vec2(2.4));
  chooseSheets(p, n);
  vec4 g1 = grainAt(vec2(1.3), vec2(vTone)), g2 = grainAt(vec2(5.7), vec2(.31)), g3 = grainAt(vec2(19.), vec2(0.));
  vec3 relief = vec3(0.);
#ifdef PIECES
  soot = max(soot, .60 * smoothstep(.42, .74, grainAt(vec2(.55), vec2(vTone * 3.)).r + .3 * (g1.r - .5)));
#endif
  bool painted = ${is('white', 'orange', 'graphite', 'under')};
  paintRough = uRough[kind];
  paintMetal = 0.;
  if (painted) {
    ${PAINTED}
  } else if (${is('metal', 'tank')}) {
    ${METALS}
  } else if (${is('tile', 'char')}) {
    ${MINERAL}
  } else {
    ${SHINY}
  }
  ${GRIME}
  float near = 1. - smoothstep(.004, .02, max(length(sheetA.dx), length(sheetA.dy)));
  paintNormal = normalize(land + toLand(relief) * near);
  diffuseColor.rgb = colour;
}
`;

export const LIGHTING = /* glsl */ `
{
  vec3 at = normalize(transformNormalByInverseViewMatrix(normal, viewMatrix));
  float up = at.y * .5 + .5, ao = clamp(paintLight.x + paintLight.y, 0., 1.);
  float lean = (paintLight.x - up) - (paintLight.y - (1. - up));
  vec3 bent = normalize(at + vec3(0., clamp(lean, -.8, .8), 0.));
  float facing = saturate(dot(geometryNormal, geometryViewDir));
  float seen = computeSpecularOcclusion(facing, ao, material.roughness);
#ifdef USE_ENVMAP
  iblIrradiance += getIBLIrradiance(normalize((viewMatrix * vec4(bent, 0.)).xyz)) * ao;
  radiance += getIBLRadiance(geometryViewDir, geometryNormal, material.roughness) * seen;
#else
  vec3 mirrored = reflect(normalize(vLand - cameraPosition), at);
  iblIrradiance += PI * mix(groundColor, skyColor, bent.y * .5 + .5) * ao;
  radiance += mix(groundColor, skyColor, smoothstep(-.3, .4, mirrored.y)) * seen;
#endif
#if NUM_SUN_LIGHTS == 0
  IncidentLight alone;
  alone.color = sunColor * pdSun;
  alone.direction = normalize((viewMatrix * vec4(sunDirection, 0.)).xyz);
  alone.visible = true;
  RE_Direct(alone, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
#endif
}
`;

export const AIR = /* glsl */ `
gl_FragColor.rgb = mix(gl_FragColor.rgb, hazeColor, 1. - exp(-hazeDensity * length(vViewPosition)));
`;
