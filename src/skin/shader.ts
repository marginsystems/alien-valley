import { facePars, faceMarks } from './face.ts';
import { hideDetail, wetDetail, scaleDetail } from './surface.ts';
import { MIST } from '../world/glsl.ts';
import type { Coat } from '../animal/types.ts';

export const skinVertexPars = `
attribute vec4 tone; attribute vec4 part; attribute vec3 grain;
uniform highp sampler2D skinFit; uniform vec3 skinJiggle;
varying vec4 vRest; varying vec4 vRestN; varying vec4 vTone; varying vec4 vPart; varying vec4 vGrain; varying mat3 vTurn;
`;
export const skinVertexNormal = `
  {
    ivec2 fitSize = textureSize(skinFit, 0); vec4 fit = texelFetch(skinFit, ivec2(gl_VertexID % fitSize.x, gl_VertexID / fitSize.x), 0);
    vRest = vec4(position, fit.x); vRestN = vec4(normal, fit.z); vTone = tone; vPart = part; vGrain = vec4(grain, fit.y - fit.w);
    #ifdef USE_SKINNING
      vTurn = normalMatrix * mat3(skinMatrix);
    #else
      vTurn = normalMatrix;
    #endif
  }
`;
export const jigglePars = 'uniform vec3 skinJiggle;\n';
export const jiggle = `
  transformed += skinJiggle * part.w;
`;

export const worldPars = `
${MIST}
uniform vec3 sunDirection, skyColor, groundColor, hazeColor; uniform float hazeDensity;
uniform highp sampler3D skinNoise;
vec3 skReach = vec3(0.);   // how far towards the sun a shadow is looked up, metres in the world
float skShade = 1.;        // the shadow of the light at hand, kept apart from its colour
#if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
  uniform mat4 directionalShadowMatrix[NUM_DIR_LIGHT_SHADOWS];
#endif
`;
export const skyPars = `
vec3 skAbove(vec3 n) {
  #if defined(USE_ENVMAP) && defined(ENVMAP_TYPE_PMREM)
    return PI * textureLod(envMap, envMapRotation * normalize(vec3(n.x, mix(n.y, 1., .45), n.z)), ENVMAP_MAX_LOD).rgb * envMapIntensity;
  #else
    return PI * skyColor;
  #endif
}
vec3 skMirror(vec3 viewDir, vec3 n, float rough) {
  vec3 r = transformDirectionByInverseViewMatrix(reflect(-viewDir, n), viewMatrix);
  #if defined(USE_ENVMAP) && defined(ENVMAP_TYPE_PMREM)
    vec3 far = getIBLRadiance(viewDir, n, rough);
  #else
    vec3 far = skyColor;
  #endif
  float soft = .02 + rough * .55;
  return mix(groundColor, far, smoothstep(-soft, soft, r.y));
}
vec3 skBounce(float ao, vec3 albedo) { vec3 a = 2.0404 * albedo - .3324, b = -4.7951 * albedo + .6417, c = 2.7552 * albedo + .6903; return max(vec3(ao), ((ao * a + b) * ao + c) * ao); }
`;

export const skinPars = (kind: Coat): string => `
#define SKIN_${kind.toUpperCase()}
varying vec4 vRest; varying vec4 vRestN; varying vec4 vTone; varying vec4 vPart; varying vec4 vGrain; varying mat3 vTurn;
uniform sampler2D skinMap; uniform vec4 skinMapSize; // tile in grains, steepness
uniform vec3 skinBase, skinBack, skinBelly, skinMark, skinHorn, skinDisplay;
uniform vec2 skinHead; // length and relative width
${facePars}
uniform vec4 skinLamp;  // light organs: how strong, their clock, their own number
float skLamp = 0.;
uniform vec4 skinLook;  // grain, pattern size, contrast, dust
uniform vec4 skinBody;  // hip height, pattern, two numbers of the seed
uniform float skinFolds; uniform vec2 skinLegs; uniform vec4 skinStyle; // depth of the net, wrinkles, size of the net, worn
float skLost = 0., skRough = .7, skOpen = 1., skCave = 1., skSoft = .5, skWet = 0., skThin = 0., skCoat = 0.;
vec3 skNormal = vec3(0., 0., 1.), skFlat = vec3(0., 0., 1.), skGlow = vec3(0.);

// Slope and height of a tiling map seen from three sides. Returns the slope in rest space, height in w.
vec4 skRelief(vec3 p, vec3 dx, vec3 dy, vec3 w, float tile, float deep, out float lost) {
  p /= tile; dx /= tile; dy /= tile; vec3 g = vec3(0.); float h = 0., m = 0.; vec4 t; vec2 d;
  if (w.x > 0.) { t = textureGrad(skinMap, p.zy + vec2(.13, .71), dx.zy, dy.zy); d = (t.xy - .50196) * 2.008; g += w.x * vec3(0., d.y, d.x); h += w.x * t.z; m += w.x * max(0., t.w * .25 - dot(d, d)); }
  if (w.y > 0.) { t = textureGrad(skinMap, p.xz + vec2(.57, .29), dx.xz, dy.xz); d = (t.xy - .50196) * 2.008; g += w.y * vec3(d.x, 0., d.y); h += w.y * t.z; m += w.y * max(0., t.w * .25 - dot(d, d)); }
  if (w.z > 0.) { t = textureGrad(skinMap, p.xy + vec2(.83, .41), dx.xy, dy.xy); d = (t.xy - .50196) * 2.008; g += w.z * vec3(d.xy, 0.); h += w.z * t.z; m += w.z * max(0., t.w * .25 - dot(d, d)); }
  float k = skinMapSize.y * deep / tile; lost = m * k * k;
  return vec4(g * k, h);
}
// Folds across the grain. Each has its own beginning and end: where finds its strength in the noise by its
// number, and between two folds nothing is steep, so no edge shows where one ends. Slope along the grain, depth.
vec3 skFold(float at, float long1, float deep, float narrow, vec3 where, float often) {
  float id = floor(at + .5), v = at - id; vec4 n = texture(skinNoise, where + vec3(.317, .173, .411) * id);
  float there = smoothstep(.5 - often, .78 - often, n.r) * (.55 + .45 * n.g), g = v / narrow, line = exp(-g * g), broad = 1. - 4. * v * v;
  float lean = (n.a - .5) * 1.2, h = .62 * line * (1. + lean * g) + .38 * broad * broad;
  float dh = .62 * line * (lean - 2. * g * (1. + lean * g)) / narrow - .38 * 16. * v * broad;
  return vec3(-dh * deep * there / long1, line * there, there); // height is -deep * h
}
#ifdef SKIN_SCALES
uniform highp usampler2D scaleSpots, scaleLists, scaleShift; uniform vec4 scaleGrid; uniform uvec4 scaleDims; uniform vec4 scaleSpan;
uint skMix(uint k) { k ^= k >> 16u; k *= 0x7feb352du; k ^= k >> 15u; k *= 0x846ca68bu; return k ^ (k >> 16u); }
struct Scale { float top, next; vec2 slope; vec3 at; vec4 luck; float rim, size, lap; vec2 where; };
// The scales that reach this point, and the one that lies on top.
Scale skScales(vec3 P, vec3 N, vec3 G, vec3 B, float pixel) {
  Scale s = Scale(-9., -9., vec2(0.), P, vec4(.5), 1., 1., 0., vec2(0.));
  if (scaleDims.z == 0u) return s;
  uvec3 c = uvec3(max(vec3(0.), floor((P - scaleGrid.xyz) * scaleGrid.w))); uint id = c.x + scaleDims.x * (c.y + scaleDims.y * c.z);
  uint b = skMix(id) % scaleDims.w, shift = texelFetch(scaleShift, ivec2(b % 1024u, b / 1024u), 0).r, slot = skMix(id + (shift + 1u) * 0x9e3779b9u) % scaleDims.z;
  uvec4 list = texelFetch(scaleLists, ivec2(slot % 1024u, slot / 1024u), 0);
  for (int i = 0; i < 8; i++) {
    uint e = (i & 1) == 0 ? list[i >> 1] & 65535u : list[i >> 1] >> 16u; if (e == 65535u) break;
    uvec4 t = texelFetch(scaleSpots, ivec2(e % 256u, e / 256u), 0);
    float size = float(t.y & 65535u) * scaleSpan.w; vec3 at = scaleGrid.xyz + vec3(t.x >> 16u, t.x & 65535u, t.y >> 16u) * scaleSpan.xyz, d = (P - at) / size;
    if (dot(d, d) > 1.6 || abs(dot(d, N)) > .7) continue;
    vec4 shape = vec4(t.z >> 24u, t.z >> 16u & 255u, t.z >> 8u & 255u, t.z & 255u) / 255., luck = vec4(t.w >> 24u, t.w >> 16u & 255u, t.w >> 8u & 255u, t.w & 255u) / 255.;
    vec2 q = vec2(dot(d, G), dot(d, B)); float turn = (shape.x - .5) * .22; q = vec2(q.x - turn * q.y, q.y + turn * q.x);
    float lap = shape.y, square = shape.w; vec2 reach = vec2(q.x > 0. ? .52 + .36 * lap : .56 + .42 * lap, .53 + .06 * lap);
    // Outline: round beads, pointed shingles, plates with corners.
    float power = q.x > 0. ? mix(mix(2.1, 1.55, lap), 4., square) : mix(2.1, 4., square); vec2 u = abs(q) / reach + 1e-4, up = pow(u, vec2(power)); float r = pow(up.x + up.y, 1. / power);
    if (r > 1.3) continue;
    vec2 dr = sign(q) * up / u / pow(r, power - 1.) / reach;
    float w = max(mix(.3, .2, lap), 2.4 * pixel / size), e0 = 1. - w, f = clamp((r - e0) / w, 0., 1.), tilt = .17 * lap, dome = mix(.21, .08, lap) * (1. - .55 * square), cliff = .2;
    float ridge = shape.z * .1 * smoothstep(-.6, .1, q.x), rw = .13 + .25 * pixel / size, ry = exp(-q.y * q.y / (rw * rw));
    float h = tilt * q.x + dome * (1. - r * r) + ridge * ry - cliff * f * f - max(0., r - 1.) * 2.5;
    vec2 slope = vec2(tilt, -ridge * ry * 2. * q.y / (rw * rw)) - (dome * 2. * r + cliff * 2. * f / w) * dr;
    slope += (luck.zw - .5) * vec2(.1, .16); h += dot(q, (luck.zw - .5) * vec2(.1, .16));
    if (h > s.top) { s.next = s.top; s.top = h; s.slope = slope; s.at = at; s.luck = vec4(shape.x, luck.xzw); s.rim = r; s.size = size; s.lap = lap; s.where = q; } else s.next = max(s.next, h);
  }
  return s;
}
#endif
`;

export const skinSurface = `
{
  vec3 P = vRest.xyz, N = normalize(vRestN.xyz), G = vGrain.xyz - N * dot(N, vGrain.xyz); G = dot(G, G) > 1e-5 ? normalize(G) : normalize(cross(N, vec3(.31, .9, .23))); vec3 B = cross(N, G);
  vec3 dx = dFdx(P), dy = dFdy(P); float pixel = .5 * (length(dx) + length(dy)), grain = skinLook.x, tall = skinBody.x;
  vec3 w = pow(abs(N), vec3(5.)); w = max(w / (w.x + w.y + w.z) - .08, 0.); w /= w.x + w.y + w.z;
  vec4 wide = texture(skinNoise, P / (tall * 1.1) + skinBody.z), near = texture(skinNoise, P / (grain * 34.) + .37), palm = texture(skinNoise, P / (.62 * sqrt(tall)) + skinBody.w * 1.7);
  vec4 soft = wide * 2. - 1., grit = near * 2. - 1., hand = palm * 2. - 1.; // the size of the animal, of a few folds, and of a hand
  float back = vTone.y, crease = vTone.z, leg = vTone.w, along = vRest.w, tip = max(0., vGrain.w), face = max(0., -vGrain.w), limb = tip, big = smoothstep(1.4, 5., tall);
  float horn = smoothstep(.36, .62, vPart.x + .16 * grit.a), wet = smoothstep(.15, .75, vPart.y), flesh = 1. - horn;
  vec3 slope = vec3(0.); float lost = 0., cave = 0., high = .5, l1, tint = 1., crust = 0., lines = 0.;
  vec3 spot = P; // where the pigment is looked up

  // Folds in the joints and on the neck, laid across the grain, and here and there on the body.
  // A line stays in the picture for as long as it is about two pixels wide.
  #ifdef SKIN_SCALES
    float loose = crease;
  #else
    float loose = max(crease, vRestN.w);
  #endif
  float folding = clamp(smoothstep(mix(.12, .08, big), mix(.75, .5, big), loose + .15 * soft.g + .12 * big * grit.r) + skinFolds * smoothstep(-.1, .6, soft.b * .5 + soft.r), 0., 1.) * flesh * (1. - .7 * smoothstep(.15, .6, face)) * (1. - .8 * vPart.z);
  if (folding > 0.) {
    float l = grain * FOLD_LONG, narrow = mix(.13, .18, big), k = 1. - smoothstep(.3, .75, pixel / (l * narrow)); vec3 a = skFold(along / l + mix(.5, .3, big) * grit.g + .35 * soft.r + .12 * big * grit.b, l, grain * FOLD_DEEP * folding * mix(1., .7, big), narrow, P / (l * mix(24., 12., big)), mix(.1, .16, big) + .3 * folding);
    slope -= G * a.x * mix(.35, 1., k); lost += folding * .05 * (1. - k); cave = max(cave, folding * a.y * mix(.4, 1., k)); lines = folding * a.y * k;
  }

  #ifdef SKIN_HIDE
    float quiet = (1. - .6 * smoothstep(.12, .62, face)) * mix(.45, 1., smoothstep(.12, .45, back)) * (1. - .75 * vPart.z), gate = (quiet * (.3 + .55 * smoothstep(-.5, .7, grit.r + .7 * soft.g)) + .75 * crease * (1. - .6 * smoothstep(.12, .62, face))) * skinStyle.x * (1. - .8 * vPart.z);
    vec4 a = skRelief(P + grit.rga * grain * .5, dx, dy, w, skinMapSize.x * grain * skinStyle.z, grain * .3 * gate, l1); slope += a.xyz * flesh; lost += l1; high = a.w;
    if (pixel < grain * .06) { float k = 1. - smoothstep(.02, .06, pixel / grain); vec4 b = skRelief(P + 3.1, dx, dy, w, skinMapSize.x * grain * skinStyle.z / 6.3, grain * .03 * k, l1); slope += b.xyz * flesh; high += (b.w - .7) * .25 * k; }
    // From further away the fine net is smaller than a pixel. Its place is taken by the same net, four times as large.
    { float far = smoothstep(.02, .14, pixel / grain); if (far > 0.) { vec4 b = skRelief(P + grit.gar * grain * 2. + 7.7, dx, dy, w, skinMapSize.x * grain * skinStyle.z * 3.9, grain * mix(.5, .72, big) * far * (.15 + .85 * quiet) * (.55 + .6 * soft.g + .5 * crease), l1); slope += b.xyz * flesh; lost += l1; cave = max(cave, .2 * far * (1. - smoothstep(.2, .6, b.w)) * quiet); } }
    { float l = grain * 1.25, k = 1. - smoothstep(.08, .28, pixel / (l * .3)), often = (.02 + .24 * smoothstep(-.3, .7, grit.b * .5 + .6 * soft.r + .6 * (1. - smoothstep(.5, 1., leg)) + .7 * crease)) * skinStyle.y * (1. - .8 * face);
      vec3 f = skFold(along / l + .9 * grit.g + .6 * grit.r + 1.1 * soft.g, l, grain * (.09 + .1 * crease), .24, P / (grain * 26.), often); slope -= G * f.x * k * flesh; lost += .03 * often * (1. - k); cave = max(cave, .5 * f.y * k); }
    // On a big animal whole fields of wrinkles are seen from twenty metres away.
    if (big > 0.) {
      float l = grain * 2.1, field = smoothstep(-.3, .45, .6 * soft.b + .45 * soft.r + .5 * grit.g + .9 * loose) * (1. - .8 * smoothstep(.12, .6, face)) * flesh, k = big * field * (1. - smoothstep(.3, .75, pixel / (l * .2)));
      if (k > 0.) { vec3 f = skFold(along / l + .34 * grit.r + .14 * grit.a + .9 * soft.b, l, grain * (.14 + .14 * smoothstep(.1, .6, loose)) * mix(.5, 1., smoothstep(.15, .5, back)), .2, P / (grain * 11.) + .23, .04 + .28 * field); slope -= G * f.x * k; cave = max(cave, .6 * f.y * k); lines = max(lines, f.y * k * .8); }
    }
    float deepest = (1. - smoothstep(.22, .62, high)) * min(1., .25 + .75 * gate), calm = smoothstep(.02, .2, pixel / grain); cave = max(cave, deepest * .45); tint = mix(1. - .22 * deepest, 1. - .06 * deepest, calm) * mix(1., .93 + .1 * smoothstep(.6, .95, high), 1. - calm); crust = deepest;
    skRough = mix(.74, .92, deepest) + .07 * grit.a - .12 * smoothstep(.1, .7, hand.g + .3 * hand.a); skSoft = .3;
    { ${hideDetail} }
  #endif

  #ifdef SKIN_SMOOTH
    float gate = mix(.18, 1., smoothstep(.25, .75, back + .12 * soft.g)) * (.75 + .5 * grit.r) * (1. - .7 * wet) * (1. - .85 * vPart.z);
    vec4 a = skRelief(P + grit.rga * grain * .4, dx, dy, w, skinMapSize.x * grain, grain * .62 * gate, l1); slope += a.xyz * flesh; lost += l1; high = a.w;
    if (pixel < grain * .12) { float k = 1. - smoothstep(.05, .12, pixel / grain); vec4 b = skRelief(P + 3.1, dx, dy, w, skinMapSize.x * grain / 4.3, grain * .05 * k, l1); slope += b.xyz * flesh; high += (b.w - .4) * .12 * k; }
    float wart = smoothstep(.34, .6, high) * gate; cave = max(cave, .7 * (1. - smoothstep(.1, .3, high))); tint = mix(.8, 1.05, smoothstep(.15, .4, high)) * (1. + .22 * wart * grit.g);
    skRough = mix(.66, .5, wart) + .08 * hand.g; skSoft = .55; skCoat = flesh * .34 * smoothstep(-.1, .8, hand.g + .5 * grit.g) * smoothstep(.2, .6, back); // moist only here and there
    { ${wetDetail} }
  #endif

  #ifdef SKIN_SCALES
    float size = vRestN.w, show = (1. - smoothstep(.13, .42, pixel / size)) * flesh * (1. - smoothstep(.6, .95, vPart.y));
    float bare = 1., litScale = .10; vec4 luck = vec4(.5);
    if (show > 0.) {
      Scale s = skScales(P, N, G, B, pixel); bare = 1. - smoothstep(-.2, -.12, s.top); luck = s.luck;
      slope += (G * s.slope.x + B * s.slope.y) * (1. - bare) * show * (1. - smoothstep(.1, .3, pixel / size)); spot = mix(P, s.at, .85 * show * (1. - bare));
      float groove = 1. - smoothstep(.0, .11, s.top - s.next), edge = smoothstep(.72, 1., s.rim); cave = max(cave, show * max(bare * .6, max(groove * .5, edge * .55)));
      // Growth lines run round each scale, and the free edge is worn.
      float worn = smoothstep(.45, .8, s.rim) * (1. - edge) * step(0., s.where.x);
      tint = mix(1., (.76 + .5 * luck.x) * (1. + .16 * worn) * (1. - .3 * edge) * mix(1., .7, bare), show);
      high = mix(.5, .5 + s.top, show); lost += (1. - show) * .05;
      litScale = mix(.10, step(.66, fract(luck.y * 7.31 + luck.z * 3.17)) * (1. - bare) * (1. - smoothstep(.35, .95, s.rim)) * (.45 + .55 * fract(luck.z * 9.7)), show);
      { ${scaleDetail} }
    } else lost += .05 * flesh;
    if (pixel < grain * .12) { float k = 1. - smoothstep(.05, .12, pixel / grain); vec4 b = skRelief(P + 3.1, dx, dy, w, skinMapSize.x * grain * .22, grain * .018 * k * (1. + 2. * bare), l1); slope += b.xyz * flesh; tint *= 1. + (b.w - .5) * .22 * k; }
    crust = cave; skRough = mix(.5, .7, luck.w) + .28 * cave + .1 * hand.g; skSoft = .2;
  #endif

  // Countershading. Keep a broad expanse of the species colour on both flanks.
  float t = back + .085 * soft.r + .035 * grit.a + skinLegs.y * smoothstep(.02, .2, limb) * (.22 * N.y + .08 * soft.b);
  float size1 = skinLook.y, line = along + dot(spot - P, G), m = 0., centre = 0.;
  int pattern = int(skinBody.y + .5);
  vec4 cloud = texture(skinNoise, spot / (size1 * 4.) + skinBody.w), c = cloud * 2. - 1.;
  float detail = 1. - smoothstep(.08, .3, pixel / grain);
  c.r += (.19 * (high - .6) + .09 * grit.a) * detail;
  // Broad amber bands on a black animal can read as the ochre coat at a
  // distance. Keep the bright pigment in narrow bands and at the lip of a sail.
  bool warning = dot(skinMark - skinBase, vec3(1.)) > 0.;
  float footprint = pixel / size1, bleed = .038 + .72 * footprint;
  float flank = smoothstep(.13, .38, t) * (1. - .86 * smoothstep(.18, .68, face));
  vec3 skin = mix(skinBelly, skinBase, smoothstep(.08, .34, t));
  skin = mix(skin, skinBack, smoothstep(.59, .93, t));

  // Pigment follows the animal's rest surface. Let fine marks resolve to the
  // underlying coat at distance rather than turning the entire hide into a mix.
  if (pattern == 1) {
    m = smoothstep(.22 - bleed, .22 + bleed, c.r + .19 * c.a);
  } else if (pattern == 2 || pattern == 5 || pattern == 6) {
    // Kudu stripes taper down the ribs. Rings wrap along the grain, with a
    // lighter pinstripe on one side. Wider bands break up over the shoulders.
    float ribs = (spot.z + .12 * spot.y) / size1 + .19 * c.r + .044 * c.a;
    float phase = pattern == 5 ? line / size1 + .16 * c.r : ribs;
    if (pattern == 6) phase = phase * .73 + .24 * c.g + .07 * c.a;
    float u = fract(phase + skinBody.z) - .5;
    float width = pattern == 2 ? .022 + .082 * smoothstep(.22, .9, t) : pattern == 5 ? .104 : .17;
    width *= (1. + .36 * c.g) * (warning ? .47 : 1.);
    m = 1. - smoothstep(width - bleed, width + bleed, abs(u));
    if (pattern == 2) m *= smoothstep(.18, .52, t + .19 * c.a);
    if (pattern == 5) centre = .54 * (1. - smoothstep(.03 - bleed, .03 + bleed, abs(u - width - .055)));
  } else if (pattern == 3 || pattern == 7 || pattern == 8) {
    // The blue channel stores the distance to a jittered cell centre. Cut
    // nested contours in the same cell, with gaps in a rosette's outer rim.
    float r = texture(skinNoise, spot / (size1 * 5.8) + skinBody.w + .025 * c.rga).b;
    r += .039 * c.a + .028 * grit.r * detail;
    float radius = .31 + .075 * c.g;
    m = 1. - smoothstep(radius - bleed, radius + bleed, r);
    if (pattern == 7) {
      centre = m * (1. - smoothstep(.045 - bleed, .045 + bleed, abs(r - radius * .53)));
    } else if (pattern == 8) {
      m *= smoothstep(radius - .13 - bleed, radius - .13 + bleed, r) * smoothstep(-.54, -.08, c.r + .33 * c.a);
      centre = .24 * (1. - smoothstep(radius - .2, radius - .07, r));
    }
  } else if (pattern == 4) {
    m = smoothstep(.61, .75 + bleed, t + .13 * sin(line * 2.4 / size1) + .16 * c.g);
  } else if (pattern == 9) {
    // Joined, irregular cells. The second pigment only borders the thicker veins.
    float web = abs(c.r + .17 * c.g + .072 * c.a);
    float width = .064 + .045 * c.g;
    m = 1. - smoothstep(width - bleed, width + bleed, web);
    centre = .35 * smoothstep(.1, .7, c.g) * (1. - smoothstep(.02 - bleed, .02 + bleed, web));
  }
  float coverage = flank * flesh * (1. - smoothstep(.12, .52, footprint));
  vec3 ink = pattern == 2 ? mix(skinMark, skinBelly, .73) : skinMark;
  skin = mix(skin, ink, m * skinLook.z * coverage);
  skin = mix(skin, pattern == 5 ? skinBelly : skinDisplay, centre * coverage);

  // The muzzle's centre stripe, cheek patch and throat meet at the jaw.
  float muzzle = abs(P.x) / (skinHead.x * skinHead.y) + .032 * grit.r;
  float mask = smoothstep(.22, .64, face + .04 * soft.b);
  float cheek = smoothstep(.17, .3, muzzle) * (1. - smoothstep(.035, .17, abs(t - .53 + .045 * c.r)));
  float blaze = (1. - smoothstep(.07, .145, muzzle)) * smoothstep(.56, .73, t);
  float throat = (1. - smoothstep(.12, .32, t)) * smoothstep(.05, .42, face) * (1. - smoothstep(.6, .92, face));
  float flag = smoothstep(.16, .9, vPart.z) * (.72 + .23 * c.a + .12 * soft.g);
  if (warning) flag *= smoothstep(.81, .97, vTone.x + .036 * c.r);
  skin = mix(skin, skinBack * .64, .68 * mask * smoothstep(.15, .55, t));
  float stripe = faceEye.w > 0. ? 0. : mask * (.9 * cheek + .72 * blaze);
  skin = mix(skin, skinDisplay, flesh * max(flag, max(.88 * throat, stripe)));
  ${faceMarks}
  #ifdef SKIN_SCALES
    // Structural colour shifts with the angle of a scale. It is reflected
    // pigment, so the flash still falls into shadow with the rest of the skin.
    float glancing = 1. - saturate(dot(normalize(vTurn * N), normalize(vViewPosition)));
    float sheen = glancing * glancing * flesh * flank * (.5 + .42 * luck.y);
    skin *= mix(vec3(1.), vec3(.66, 1.22, 1.56), sheen);
  #endif

  // Abrasion changes the value and sheen of the local pigment. Only actual
  // scratches and grit in recesses expose a different colour.
  float blotch = smoothstep(-.22, .3, c.r + .55 * soft.g + .3 * grit.a) - .5;
  float freckle = smoothstep(.45, .85, near.a + .25 * cloud.a * c.g);
  skin *= exp2(.32 * soft.g + .22 * blotch + .14 * c.a + .1 * grit.r - .28 * freckle * (.4 + .6 * back) * flesh);
  skin *= mix(vec3(1.), vec3(1.1, 1., .86), soft.a * .7 + .35 * grit.g + .3 * blotch);
  float rub = skinStyle.w * smoothstep(.16, .5, .62 * hand.r + .5 * hand.a + .3 * soft.b) * flesh * (1. - cave);
  float fleck = smoothstep(.5, .62, hand.a + .28 * soft.g) * flesh * (1. - .6 * face);
  skin *= exp2(.33 * hand.g + .12 * hand.a + .22 * rub) * (1. - .27 * fleck);
  skRough *= 1. - .105 * rub;
  skin *= 1. - .31 * smoothstep(.22, .7, dot(skin, vec3(.3, .6, .1)));
  skin *= mix(vec3(.66, .6, .56), vec3(1.), smoothstep(.1, .7, vTone.x + .1 * grit.g));
  // Old scratches: short pale lines, a few on each side.
  { float at1 = abs(hand.r - .24 + .1 * hand.a), wide1 = .012 + 1.2 * pixel / (.62 * sqrt(tall)) * 4., scar = (1. - smoothstep(wide1 * .4, wide1, at1)) * smoothstep(.22, .34, soft.a * .7 + .5 * hand.g) * flesh * (1. - smoothstep(.02, .05, wide1)); skin = mix(skin, sqrt(skin) * vec3(.62, .52, .47), .33 * scar); }
  skin *= tint * (1. - .42 * cave * (1. - smoothstep(.05, .5, pixel / grain) * .6)) * (1. - .3 * crease);

  skin *= 1. - mix(.2, .42, big) * lines;
  // Legs darken downwards, joints and toes harden, and the very tip is scuffed pale again.
  float low = smoothstep(.1, .85, limb + .12 * grit.r + .08 * soft.r) * flesh, joint = smoothstep(.05, .22, crease + .04 * grit.a) * smoothstep(.02, .2, limb) * flesh, toe = smoothstep(.76, 1., limb + .07 * grit.r + .1 * hand.r) * flesh;
  skin = mix(skin, skin * vec3(.4, .36, .34), skinLegs.x * low); float hard = skinLegs.y * max(joint * .85, toe);
  skin = mix(skin, mix(skin, skinHorn, .6) * vec3(.36, .32, .3), hard); skRough = mix(skRough, .4 + .12 * grit.g, .7 * hard); skin = mix(skin, sqrt(skin) * .55, skinLegs.y * .36 * smoothstep(.97, 1., limb + .02 * grit.a) * flesh);

  // Feet and shins carry the ground around, and it stays longest in the grooves.
  float boots = (1. - smoothstep(.08, .54, leg + .16 * hand.r + .1 * soft.g)) * mix(.95, .38, hard);
  float lodged = smoothstep(.16, .84, N.y + .12 * hand.a) * smoothstep(-.18, .64, hand.g + .4 * grit.g);
  float dust = skinLook.w * min(1., boots + lodged * (.055 + .34 * crust + .21 * crease)) * (1. - wet) * (1. - .85 * vPart.z);
  vec3 earth = groundColor / max(max(groundColor.r, groundColor.g), max(groundColor.b, 1e-4)); earth = mix(vec3(1.), earth, .75) * vec3(.42, .36, .3);
  skin = mix(skin, earth, dust * .8); skRough = mix(skRough, .95, dust); skCoat *= 1. - dust;

  // Horn grows in rings from the skin outwards; the tip is rubbed smooth.
  if (horn > 0.) {
    vec4 fibre = texture(skinNoise, N * .55 + vec3(.012 * along / grain)) * 2. - 1.; float old = 1. - smoothstep(.45, .95, tip), long1 = grain * .62, x = along / long1 + .5 * grit.r + .12 * fibre.r, k = 1. - smoothstep(.12, .4, pixel / long1);
    // Two sets of rings: fine ones from day to day, swellings from year to year.
    float ring = 6.2832 * x, rise = .5 + .5 * sin(ring + .5 * sin(ring)), y = 6.2832 * (along / (long1 * 5.3) + .35 * soft.r + .2 * grit.g), year = y + .7 * sin(y);
    slope += horn * old * (G * (.12 * cos(ring + .5 * sin(ring)) * k * (.55 + .6 * grit.a) + .09 * cos(year) * (.4 + .9 * grit.r)) + B * fibre.a * .12);
    vec3 plate = skinHorn * mix(.62, 1.1, smoothstep(0., .5, tip)) * (1. + .22 * fibre.a + .1 * grit.g) * (1. - .16 * k * old * (1. - rise)) * (1. - .08 * old * (1. - smoothstep(-.9, -.2, sin(year)))); plate = mix(plate, skinHorn * vec3(.4, .36, .33), .75 * smoothstep(.55, 1., tip + .1 * fibre.r));
    // Keratin darkens at the tips. A coloured base is visible on crests and
    // dorsal spines, while the claws retain the unpigmented horn material.
    float crest = smoothstep(.7, .95, leg) * smoothstep(.3, .68, P.y / tall) * (1. - smoothstep(.22, .76, tip));
    plate = mix(plate, skinDisplay * (.68 + .2 * fibre.a), .48 * crest);
    plate = mix(plate, earth, .5 * skinLook.w * old * (1. - smoothstep(0., .5, leg)));
    float bare = smoothstep(.13, .24, tip + .07 * grit.r + .05 * fibre.r); plate = mix(skin * .82, plate, bare); // the skin creeps up a little way
    skin = mix(skin, plate, horn); skRough = mix(skRough, mix(.62, .34, smoothstep(.4, 1., tip)) + .1 * fibre.a, horn); skSoft *= flesh; cave = mix(cave, .7 * (1. - smoothstep(0., .1, tip)), horn);
  }
  // Lips, nostrils and the rim of the eye are dark and wet.
  skin = mix(skin, skin * vec3(.4, .3, .28) + vec3(.006, .002, .002), wet * flesh * .9); skWet = wet * flesh; skRough = mix(skRough, .16, skWet * .9); slope *= 1. - .6 * skWet;
  skRough = max(skRough, nosePad * (.345 + .05 * grit.r));
  skCoat *= 1. - .81 * nosePad;

  #ifdef SKIN_HIDE
    if (faceStyle.x == 7.) {
      // The Orren's teeth sit in the soft lining of a deep throat. The
      // enamel is stained at the roots, with a worn edge on the cutters.
      float radius = length(P.xy);
      float mouth = (1. - smoothstep(4.48, 5.22, radius)) * smoothstep(-7.6, -3., P.z);
      float gum = mouth * wet;
      float rim = smoothstep(-3.3, .45, P.z + .42 * grit.a);
      vec3 tissue = mix(vec3(.026, .006, .003), vec3(.165, .031, .013), .18 + .6 * rim);
      tissue *= .92 + .48 * grit.r + .31 * hand.g + .3 * c.g;
      // Radial pleats end at the waterline. Let the finest ones disappear
      // into the lip colour instead of shimmering across the valley.
      float nearby = 1. - smoothstep(.045, .14, pixel);
      if (gum * nearby > .001 && radius > 1.) {
        float a = atan(P.y, P.x);
        float folds = 72. * a + .82 * grit.a + 1.74 * sin(13. * a + .8 * P.z);
        float vein = sin(folds) + .53 * sin(folds * 2. + .79 * hand.r);
        float pleat = nearby * rim * flesh;
        tissue *= 1. - .36 * pleat * smoothstep(.59, 1.37, vein);
        slope += vec3(-P.y, P.x, 0.) / radius * (.1 * cos(folds) + .062 * cos(2. * folds)) * pleat * gum;
      }
      skin = mix(skin, tissue, gum * flesh);
      skRough = mix(skRough, .29 + .066 * grit.a, gum * flesh);
      float worn = smoothstep(.22, .85, tip + .13 * grit.g);
      vec3 root = mix(vec3(.063, .03, .012), vec3(.47, .294, .132), worn);
      skin = mix(skin, root * (1. + .36 * grit.a + .21 * hand.r), .86 * gum * horn);
      skin *= 1. - .68 * (1. - rim) * gum;
      // The dark orbital saddle unites both pairs of hooded eyes.
      vec2 brow = vec2(abs(P.x) - 5.22, P.y - 2.54 + .29 * (P.z + 1.62));
      float mask = length(brow * vec2(.61, 1.)) + .098 * grit.g + .043 * hand.a;
      float cheek = smoothstep(-5.8, -2.9, P.z) * (1. - smoothstep(-1., -.4, P.z));
      skin *= 1. - .62 * cheek * (1. - smoothstep(.68, 1.24, mask)) * flesh;
      // A fine ochre edge and a dark line at the base of each scute.
      float cut = smoothstep(.13, .4, crease + .07 * soft.b) * (1. - smoothstep(-8., -4., P.z));
      skin *= 1. - .43 * cut;
      skin *= 1. - .34 * horn * (1. - wet) * (.89 + .41 * grit.r);
      float score = smoothstep(.53, .81, hand.r + .28 * hand.b);
      skin *= 1. + .41 * score * flesh;
      skRough = mix(skRough, .52 + .22 * grit.r, score * flesh);
    }
  #endif

  // Light organs. On scales it is single scales in a band along the flank that shine through, on bare skin a row of small round spots.
  // The light travels slowly from the head to the tail.
  if (skinLamp.x > 0. && limb < .02) {
    float flankOf = smoothstep(.35, .72, abs(N.x)) * flesh * (1. - smoothstep(.0, .3, face)), wave = .5 + .5 * sin(skinLamp.y * .8 + P.z / tall * 2.6 + skinLamp.z * 6.), breath = .40 + .60 * wave * wave;
    #ifdef SKIN_SCALES
      float line1 = (back - .53 - .05 * sin(P.z / tall * 5.1 + skinLamp.z * 9.)) / .115; skLamp = litScale * exp(-line1 * line1);
      skin *= 1. - .55 * skLamp; skRough = mix(skRough, .32, skLamp);
    #else
      float turn = length(vec2(dFdx(back), dFdy(back))) / max(pixel * 1.4, 1e-6);
      for (float k = 0.; k < 2.; k++) {
        float gap = tall * (k < .5 ? .118 : .047), u = P.z / gap + k * .37 + step(0., P.x) * .21, cell = floor(u), luck1 = fract(sin(cell * 12.9898 + k * 7.1 + skinLamp.z * 41.) * 43758.5453);
        vec2 d = vec2((fract(u) - .5 + .24 * (luck1 - .5)) * gap, (back - (k < .5 ? .50 : .64) - .06 * (fract(luck1 * 17.) - .5)) / max(turn, 1.2 / tall));
        float r = tall * (k < .5 ? .010 + .009 * luck1 : .0045 + .003 * luck1), at0 = length(d) / r, soft1 = max(.4, pixel / r), lens = 1. - smoothstep(1. - soft1, 1. + soft1, at0);
        skLamp = max(skLamp, lens / (1. + pixel / r)); skin *= 1. - .4 * (1. - smoothstep(1., 2.1, at0)) * flankOf;
      }
      skRough = mix(skRough, .3, skLamp * .7);
    #endif
    skLamp *= skinLamp.x * flankOf * breath;
  }

  float level = length(slope); slope *= 1. / (1. + .28 * level); // no groove is steeper than light can show
  slope -= N * dot(N, slope);
  skFlat = normalize(vTurn * N); skNormal = normalize(vTurn * normalize(N - slope));
  skin = mix(skin, skin * vec3(1.12, .84, .74), .6 * vPart.z * flesh * (1. - smoothstep(.1, .5, back))); // the bare inside of an ear shows its blood
  skThin = smoothstep(.1, .8, vPart.z) * flesh;
  if (faceStyle.x == 7.) skThin *= .09; // marked plates are thick, even at the margins
  float vein = smoothstep(.0, .035, abs(cloud.r - .5 + .3 * (near.r - .5))); skGlow = sqrt(clamp(skin, 0., 1.)) * mix(vec3(.8, .46, .34), vec3(1., .7, .54), vein) * (.85 + .3 * near.g);
  skOpen = clamp(vTone.x, 0., 1.); skCave = (1. - .56 * cave * (1. - .5 * smoothstep(.04, .3, pixel / grain))) * mix(.72, 1., smoothstep(.08, .6, vTone.x)); // a hollow gets less of everything
  skLost = min(lost, .35); float alpha = skRough * skRough; skRough = clamp(sqrt(sqrt(alpha * alpha + skLost)), .12, 1.);
  // A crab's legs and a crawler's back can be all that fits in a few pixels.
  // When the hip is under about 15 pixels high at 1080p, let the fine
  // markings resolve to the family pigment. Light and haze still apply.
  float small = smoothstep(58., 107., vViewPosition.z / tall);
  skin = mix(skin, skinBase * (1.18 + .38 * back), small * (.68 - .32 * horn));
  diffuseColor.rgb = clamp(skin, .004, .9);
}
`;

export const skinLights = `
void RE_Direct_Skin(const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight) {
  vec3 l = directLight.direction; float shade = skShade, nl = dot(geometryNormal, l), flat1 = dot(skFlat, l); skShade = 1.;
  // The highlight sits on the surface, so it keeps to the sharp normal and the plain shadow.
  float lit = saturate(nl) * smoothstep(-.02, .12, flat1) * shade * mix(1., skCave, .6);
  if (lit > 0.) {
    reflectedLight.directSpecular += lit * directLight.color * BRDF_GGX(l, geometryViewDir, geometryNormal, material) * material.multiScatteringCompensation;
    #ifdef USE_CLEARCOAT
      clearcoatSpecularDirect += saturate(dot(geometryClearcoatNormal, l)) * smoothstep(-.02, .12, flat1) * shade * directLight.color * BRDF_GGX_Clearcoat(l, geometryViewDir, geometryClearcoatNormal, material);
    #endif
  }
  // Light that went into the skin comes out a little further on, red the furthest: grooves look softer in
  // red, and past the edge of the shadow a red-brown rest remains.
  vec3 wrap = skSoft * vec3(.15, .08, .052), d = mix(vec3(flat1), vec3(nl), mix(vec3(1.), vec3(.55, .8, .92), skSoft));
  d = saturate((d + wrap) / ((1. + wrap) * (1. + wrap)));
  vec3 veil = vec3(pow(shade, 1. - .28 * skSoft), shade, pow(shade, 1. + .1 * skSoft));
  vec3 F = F_Schlick(material.specularColor, material.specularF90, saturate(dot(geometryViewDir, normalize(l + geometryViewDir))));
  reflectedLight.directDiffuse += d * veil * directLight.color * BRDF_Lambert(material.diffuseContribution) * (1. - F);
  // Against the light the fuzz and the dust on it draw a bright edge.
  float against = saturate(-dot(geometryViewDir, l)), rim = pow(1. - saturate(dot(skFlat, geometryViewDir)), 3.5) * against * against * smoothstep(-.2, .3, flat1) * shade;
  reflectedLight.directDiffuse += rim * directLight.color * (.05 + .30 * sqrt(material.diffuseContribution));
  // Sun behind a thin sheet of skin.
  float through = saturate(-flat1 * .85 + .15) * .5 + .8 * pow(saturate(dot(-geometryViewDir, normalize(l + skFlat * .25))), 5.);
  reflectedLight.directDiffuse += skThin * through * shade * directLight.color * skGlow * RECIPROCAL_PI * 1.05;
}
#undef RE_Direct
#define RE_Direct RE_Direct_Skin
`;

export const skinSky = `
{
  vec3 n = transformNormalByInverseViewMatrix(geometryNormal, viewMatrix), flat1 = transformNormalByInverseViewMatrix(skFlat, viewMatrix); n = normalize(mix(n, flat1, .35 * skSoft));
  float open = .5 + .5 * n.y; vec3 hold = skBounce(skOpen * skCave, material.diffuseColor);
  iblIrradiance += skAbove(n) * open * hold + PI * groundColor * (1. - open) * mix(.3, .85, skOpen) * mix(1., skCave, .7);
  if (skThin > .01) iblIrradiance += skThin * skAbove(-flat1) * skGlow * .3;
  float nv = saturate(dot(geometryNormal, geometryViewDir)), hide = computeSpecularOcclusion(nv, skOpen * skCave, material.roughness);
  radiance += skMirror(geometryViewDir, geometryNormal, material.roughness) * hide * mix(vec3(1.), vec3(1.5, 1.35, 1.15), skWet); // a film of tears mirrors more, and flesh warms it
  #ifdef USE_CLEARCOAT
    clearcoatRadiance += skMirror(geometryViewDir, geometryClearcoatNormal, material.clearcoatRoughness) * mix(hide, 1., .25);
  #endif
}
`;
export const scanPars = 'uniform vec4 skinScan;\n';
export const scan = `
if (skinScan.y > 0.) {
  float at = vRest.z, wide = max(fwidth(at), 1e-5), front = skinScan.x - at;
  // Keep the leading edge readable over a sunlit belly and a dark back.
  // At grazing angles suppress unresolved rings before they shimmer.
  float band = front / max(wide * 2., skinScan.z * .24);
  float sheet = 1. - smoothstep(.18, 1., abs(band));
  float edge = 1. - smoothstep(.1, 1., abs(band + .88));
  float ring = abs(fract(at / skinScan.z) - .5) * skinScan.z;
  float rings = 1. - smoothstep(wide * .4, wide * 1.45, ring);
  rings *= step(0., front) * exp(-max(front, 0.) / skinScan.w) * (1. - smoothstep(.28, .65, wide / skinScan.z));
  float facing = .38 + .62 * abs(dot(normalize(vNormal), normalize(vViewPosition)));
  gl_FragColor.rgb *= 1. - .64 * edge * skinScan.y;
  gl_FragColor.rgb += vec3(1., .75, .4) * (sheet * 1.48 + rings * .53) * facing * skinScan.y;
}
`;
export const lamp = `
float lampOut = skLamp * (1. - .9 * smoothstep(.02, .22, dot(outgoingLight, vec3(.2126, .7152, .0722))));
gl_FragColor.rgb += mix(vec3(.02, .50, .36), vec3(.16, .82, .60), lampOut) * lampOut;
`;
export const lampEnd =
  '\ngl_FragColor.a = 1. - clamp(lampOut * lampOut, 0., 1.) * exp(-length(vViewPosition) * .006);\n';
export const haze = `
#ifndef USE_FOG
  { float far = length(vViewPosition), up = cameraPosition.y - dot(vec3(viewMatrix[1][0], viewMatrix[1][1], viewMatrix[1][2]), vViewPosition); gl_FragColor.rgb = mix(gl_FragColor.rgb, hazeColor, 1. - exp(-hazeDensity * far - mistAlong(cameraPosition.y, up, far, hazeDensity))); }
#endif
`;

export function splitShadow(
  fragment: string,
  chunk: { lights_fragment_begin: string; shadowmap_pars_fragment: string },
): string {
  const begin = chunk.lights_fragment_begin
    .replace(/directLight\.color \*= (\( directLight\.visible && receiveShadow \) \? .* : 1\.0;)/g, 'skShade = $1')
    .replaceAll(
      'vDirectionalShadowCoord[ i ]',
      '( vDirectionalShadowCoord[ i ] + directionalShadowMatrix[ i ] * vec4( skReach, 0.0 ) )',
    );
  const shadows = chunk.shadowmap_pars_fragment.replace(
    'vSunShadowWorldPosition.xyz +',
    'vSunShadowWorldPosition.xyz + skReach +',
  );
  if (!begin.includes('skShade = (') || !begin.includes('skReach') || !shadows.includes('skReach'))
    throw new Error('This Three.js lights in another way, look at splitShadow');
  return fragment
    .replace('#include <lights_fragment_begin>', begin)
    .replace('#include <shadowmap_pars_fragment>', shadows);
}
