// The skin as shader text. Everything is laid out in the rest pose: a point of the skin keeps its place in
// `vRest` however the bones move, and the slope found there is turned into the picture by the same matrix
// that turns the normal (`vTurn`).

export const skinVertexPars = /* glsl */`
attribute vec4 tone; attribute vec4 part; attribute vec3 grain;
uniform highp sampler2D skinFit; uniform vec3 skinJiggle;
varying vec4 vRest; varying vec4 vRestN; varying vec4 vTone; varying vec4 vPart; varying vec4 vGrain; varying mat3 vTurn;
`
export const skinVertexNormal = /* glsl */`
  {
    ivec2 fitSize = textureSize(skinFit, 0); vec4 fit = texelFetch(skinFit, ivec2(gl_VertexID % fitSize.x, gl_VertexID / fitSize.x), 0);
    vRest = vec4(position, fit.x); vRestN = vec4(normal, fit.z); vTone = tone; vPart = part; vGrain = vec4(grain, fit.y);
    #ifdef USE_SKINNING
      vTurn = normalMatrix * mat3(skinMatrix);
    #else
      vTurn = normalMatrix;
    #endif
  }
`
// Soft flesh stays behind. `skinJiggle` is given in the world, the vertex lives in the frame of the mesh.
export const jigglePars = 'uniform vec3 skinJiggle;\n'
export const jiggle = /* glsl */`
  transformed += inverse(mat3(modelMatrix)) * skinJiggle * part.w;
`

// Light from the world, shared by skin and eyes.
export const worldPars = /* glsl */`
uniform vec3 sunDirection, skyColor, groundColor, hazeColor; uniform float hazeDensity;
uniform highp sampler3D skinNoise;
vec3 skReach = vec3(0.);   // how far towards the sun a shadow is looked up, metres in the world
float skShade = 1.;        // the shadow of the light at hand, kept apart from its colour
#if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
  uniform mat4 directionalShadowMatrix[NUM_DIR_LIGHT_SHADOWS];
#endif
`
// The part of the sky a surface sees comes from the environment map, the part of the ground it sees from
// the sunlit ground, never both.
export const skyPars = /* glsl */`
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
`

export const skinPars = kind => /* glsl */`
#define SKIN_${kind.toUpperCase()}
varying vec4 vRest; varying vec4 vRestN; varying vec4 vTone; varying vec4 vPart; varying vec4 vGrain; varying mat3 vTurn;
uniform sampler2D skinMap; uniform vec4 skinMapSize; // tile in grains, steepness
uniform vec3 skinBase, skinBack, skinBelly, skinMark, skinHorn;
uniform vec4 skinLook;  // grain, pattern size, contrast, dust
uniform vec4 skinBody;  // hip height, pattern, two numbers of the seed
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
// A row of folds across the grain: rounded backs, sharp valleys. Slope along the grain, depth of the valley.
vec2 skFold(float at, float long1, float deep) {
  float v = fract(at) * 2. - 1., d = abs(v), d3 = d * d * d;
  return vec2(-8. * d3 * sign(v) * deep / long1, d3 * d3);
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
`

// Runs in the place of <color_fragment>: works out colour, slope, roughness and occlusion in one go.
export const skinSurface = /* glsl */`
{
  vec3 P = vRest.xyz, N = normalize(vRestN.xyz), G = vGrain.xyz - N * dot(N, vGrain.xyz); G = dot(G, G) > 1e-5 ? normalize(G) : normalize(cross(N, vec3(.31, .9, .23))); vec3 B = cross(N, G);
  vec3 dx = dFdx(P), dy = dFdy(P); float pixel = .5 * (length(dx) + length(dy)), grain = skinLook.x, tall = skinBody.x;
  vec3 w = pow(abs(N), vec3(5.)); w = max(w / (w.x + w.y + w.z) - .08, 0.); w /= w.x + w.y + w.z;
  vec4 wide = texture(skinNoise, P / (tall * 1.1) + skinBody.z), near = texture(skinNoise, P / (grain * 34.) + .37);
  vec4 soft = wide * 2. - 1., grit = near * 2. - 1.;
  float back = vTone.y, crease = vTone.z, leg = vTone.w, along = vRest.w, tip = vGrain.w;
  float horn = smoothstep(.36, .62, vPart.x + .16 * grit.a), wet = smoothstep(.15, .75, vPart.y), flesh = 1. - horn;
  vec3 slope = vec3(0.); float lost = 0., cave = 0., high = .5, l1, tint = 1., crust = 0.;
  vec3 spot = P; // where the pigment is looked up

  // Folds in the joints and on the neck, laid across the grain.
  float folding = smoothstep(.2, .8, crease + .15 * soft.g) * flesh;
  if (folding > 0.) {
    float l = grain * FOLD_LONG, ends = .45 + .55 * smoothstep(-.5, .4, grit.r); vec2 a = skFold(along / l + .55 * grit.g, l, grain * FOLD_DEEP * folding * ends);
    vec2 b = skFold(along / (l * .41) + .5 * grit.r + .3, l * .41, grain * FOLD_DEEP * .28 * folding * (1.45 - ends)); float k = 1. - smoothstep(.12, .4, pixel / l), k2 = 1. - smoothstep(.12, .4, pixel / (l * .41));
    slope += G * (a.x * k + b.x * k2); lost += folding * .08 * (2. - k - k2); cave = max(cave, folding * max(a.y * ends * k, .55 * b.y * k2));
  }

  #ifdef SKIN_HIDE
    float gate = .72 + .4 * grit.r + .35 * crease;
    vec4 a = skRelief(P + grit.rga * grain * .5, dx, dy, w, skinMapSize.x * grain, grain * .23 * gate, l1); slope += a.xyz * flesh; lost += l1; high = a.w;
    if (pixel < grain * .09) { float k = 1. - smoothstep(.04, .09, pixel / grain); vec4 b = skRelief(P + 3.1, dx, dy, w, skinMapSize.x * grain / 5.7, grain * .032 * gate * k, l1); slope += b.xyz * flesh; high += (b.w - .5) * .3 * k; }
    { float l = grain * 1.9, run = smoothstep(.05, .75, grit.b * .6 + .55 * soft.r + .25 * grit.a + .5 * (1. - smoothstep(.5, 1., leg))), k = 1. - smoothstep(.12, .4, pixel / l); vec2 f = skFold(along / l + .8 * grit.g + .3 * soft.g, l, grain * .26 * run); slope += G * f.x * k * flesh; lost += .02 * run * (1. - k); cave = max(cave, .6 * f.y * run * k); }
    cave = max(cave, (1. - smoothstep(.12, .52, high)) * .9); tint = mix(mix(.74, .94, smoothstep(.03, .3, pixel / grain)), 1.06, smoothstep(.1, .75, high)); crust = 1. - smoothstep(.2, .6, high);
    skRough = mix(.86, .66, smoothstep(.35, .8, high)); skSoft = .5;
  #endif

  #ifdef SKIN_SMOOTH
    float gate = mix(.18, 1., smoothstep(.25, .75, back + .12 * soft.g)) * (.75 + .5 * grit.r) * (1. - .7 * wet);
    vec4 a = skRelief(P + grit.rga * grain * .4, dx, dy, w, skinMapSize.x * grain, grain * .62 * gate, l1); slope += a.xyz * flesh; lost += l1; high = a.w;
    if (pixel < grain * .12) { float k = 1. - smoothstep(.05, .12, pixel / grain); vec4 b = skRelief(P + 3.1, dx, dy, w, skinMapSize.x * grain / 4.3, grain * .05 * k, l1); slope += b.xyz * flesh; high += (b.w - .4) * .12 * k; }
    float wart = smoothstep(.34, .6, high) * gate; cave = max(cave, .7 * (1. - smoothstep(.1, .3, high))); tint = mix(.8, 1.05, smoothstep(.15, .4, high)) * (1. + .22 * wart * grit.g);
    skRough = mix(.5, .4, wart); skSoft = 1.; skCoat = flesh * (.55 + .35 * grit.g);
  #endif

  #ifdef SKIN_SCALES
    float size = vRestN.w, show = (1. - smoothstep(.28, .75, pixel / size)) * flesh * (1. - smoothstep(.6, .95, vPart.y));
    float bare = 1.; vec4 luck = vec4(.5);
    if (show > 0.) {
      Scale s = skScales(P, N, G, B, pixel); bare = smoothstep(-.12, -.2, s.top); luck = s.luck;
      slope += (G * s.slope.x + B * s.slope.y) * (1. - bare) * show; spot = mix(P, s.at, .85 * show * (1. - bare));
      float groove = 1. - smoothstep(.0, .11, s.top - s.next), edge = smoothstep(.72, 1., s.rim); cave = max(cave, show * max(bare * .9, max(groove * .55, edge * .6)));
      // Growth lines run round each scale, and the free edge is worn.
      float worn = smoothstep(.45, .8, s.rim) * (1. - edge) * step(0., s.where.x);
      tint = mix(1., (.76 + .5 * luck.x) * (1. + .16 * worn) * (1. - .3 * edge) * mix(1., .5, bare), show);
      high = mix(.5, .5 + s.top, show); lost += (1. - show) * .05;
    } else lost += .05 * flesh;
    if (pixel < grain * .12) { float k = 1. - smoothstep(.05, .12, pixel / grain); vec4 b = skRelief(P + 3.1, dx, dy, w, skinMapSize.x * grain * .22, grain * .018 * k * (1. + 2. * bare), l1); slope += b.xyz * flesh; tint *= 1. + (b.w - .5) * .22 * k; }
    crust = cave; skRough = mix(.46, .6, luck.w) + .3 * cave; skSoft = .35;
  #endif

  // Pigment. A pattern belongs to the back and the flanks and dies out on the belly.
  float t = back + .16 * soft.r + .05 * grit.a, size1 = skinLook.y, m = 0.; int pattern = int(skinBody.y + .5);
  vec4 cloud = texture(skinNoise, spot / (size1 * 4.) + skinBody.w); vec4 c = cloud * 2. - 1.;
  float bleed = .1 + .5 * pixel / size1, line = along + dot(spot - P, G);
  if (pattern == 1) m = smoothstep(-bleed, bleed, c.r + .28 * c.a + .1) * smoothstep(.1, .42, t);
  else if (pattern == 2) { float x = line / size1 + 1.1 * c.r + .22 * c.a, o = abs(fract(x) - .5) * 2.; float thin = mix(.95, .46, smoothstep(.15, .85, t)) + .3 * c.g; m = smoothstep(thin - bleed * 1.3, thin + bleed * 1.3, o) * smoothstep(.08, .4, t); }
  else if (pattern == 3) { vec4 dots = texture(skinNoise, spot / (size1 * 7.) + skinBody.w + .11 * c.rga * .3); float r = .27 + .11 * c.g; m = smoothstep(r + bleed * .6, r - bleed * .6, dots.b + .05 * c.a) * smoothstep(.12, .45, t); }
  else if (pattern == 4) { float x = line / (size1 * 2.6) + .5 * c.r; m = smoothstep(.0, .2 + bleed, t - .66 + .16 * sin(x * 6.2832) + .14 * c.g); }
  m *= skinLook.z * flesh;
  vec3 skin = mix(skinBelly, skinBase, smoothstep(.14, .5, t)); skin = mix(skin, skinBack, smoothstep(.52, .98, t) * .9);
  skin = mix(skin, skinMark, m);
  skin *= (1. + .16 * soft.g + .07 * c.a) * mix(vec3(1.), vec3(1.06, 1., .9), soft.a * .8 + .3 * grit.g);
  skin *= tint * (1. - .42 * cave * (1. - smoothstep(.05, .5, pixel / grain) * .6)) * (1. - .3 * crease);

  // Feet and shins carry the ground around, and it stays longest in the grooves.
  float dust = skinLook.w * clamp((1. - smoothstep(.02, .6, leg + .22 * grit.r + .1 * soft.g)) * .95 + .3 * smoothstep(.2, 1., N.y) * (.5 + .5 * grit.g) * smoothstep(.0, .5, soft.r + .2), 0., 1.) * (1. - wet);
  dust *= mix(.55, 1., crust); vec3 earth = groundColor / max(max(groundColor.r, groundColor.g), max(groundColor.b, 1e-4)); earth = mix(vec3(1.), earth, .75) * vec3(.42, .36, .3);
  skin = mix(skin, earth, dust * .8); skRough = mix(skRough, .95, dust); skCoat *= 1. - dust;

  // Horn grows in rings from the skin outwards; the tip is rubbed smooth.
  if (horn > 0.) {
    vec4 fibre = texture(skinNoise, N * .55 + vec3(.012 * along / grain)) * 2. - 1.; float old = 1. - smoothstep(.45, .95, tip), long1 = grain * .62, x = along / long1 + .5 * grit.r + .12 * fibre.r, k = 1. - smoothstep(.12, .4, pixel / long1);
    // Two sets of rings: fine ones from day to day, swellings from year to year.
    float ring = fract(x), rise = smoothstep(0., .75, ring) - smoothstep(.75, 1., ring), y = along / (long1 * 5.3) + .35 * soft.r + .2 * grit.g, year = fract(y);
    slope += horn * old * (G * ((ring < .75 ? .1 : -.3) * k * (.55 + .5 * grit.a) + (year < .7 ? .12 : -.28)) + B * fibre.a * .12);
    vec3 plate = skinHorn * mix(.62, 1.1, smoothstep(0., .5, tip)) * (1. + .22 * fibre.a + .1 * grit.g) * (1. - .2 * k * old * (1. - rise)) * (1. - .1 * old * smoothstep(.75, .98, year)); plate = mix(plate, skinHorn * vec3(.4, .36, .33), .75 * smoothstep(.55, 1., tip + .1 * fibre.r));
    plate = mix(plate, earth, .5 * skinLook.w * old * (1. - smoothstep(0., .5, leg)));
    skin = mix(skin, plate, horn); skRough = mix(skRough, mix(.62, .34, smoothstep(.4, 1., tip)) + .1 * fibre.a, horn); skSoft *= flesh; cave = mix(cave, .7 * (1. - smoothstep(0., .1, tip)), horn);
  }
  // Lips, nostrils and the rim of the eye are dark and wet.
  skin = mix(skin, skin * vec3(.4, .3, .28) + vec3(.006, .002, .002), wet * flesh * .9); skWet = wet * flesh; skRough = mix(skRough, .2, skWet * .85);

  float level = length(slope); slope *= 1. / (1. + .28 * level); // no groove is steeper than light can show
  slope -= N * dot(N, slope);
  skFlat = normalize(vTurn * N); skNormal = normalize(vTurn * normalize(N - slope));
  skThin = smoothstep(.1, .8, vPart.z) * flesh; float vein = smoothstep(.0, .12, abs(cloud.r - .5 + .3 * (near.r - .5))); skGlow = sqrt(clamp(skin, 0., 1.)) * mix(vec3(.5, .16, .09), vec3(.8, .43, .26), vein) * (.75 + .5 * near.g);
  skOpen = clamp(vTone.x, 0., 1.); skCave = 1. - .72 * cave * (1. - .5 * smoothstep(.04, .3, pixel / grain));
  skLost = min(lost, .35); float alpha = skRough * skRough; skRough = clamp(sqrt(sqrt(alpha * alpha + skLost)), .12, 1.);
  diffuseColor.rgb = clamp(skin, .004, .9);
}
`

export const skinLights = /* glsl */`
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
  // Sun behind a thin sheet of skin.
  float through = saturate(-flat1 * .85 + .15) * .5 + .8 * pow(saturate(dot(-geometryViewDir, normalize(l + skFlat * .25))), 5.);
  reflectedLight.directDiffuse += skThin * through * shade * directLight.color * skGlow * RECIPROCAL_PI * .42;
}
#undef RE_Direct
#define RE_Direct RE_Direct_Skin
`

// Runs in the place of <lights_fragment_maps>.
export const skinSky = /* glsl */`
{
  vec3 n = transformNormalByInverseViewMatrix(geometryNormal, viewMatrix), flat1 = transformNormalByInverseViewMatrix(skFlat, viewMatrix); n = normalize(mix(n, flat1, .35 * skSoft));
  float open = .5 + .5 * n.y; vec3 hold = skBounce(skOpen * skCave, material.diffuseColor);
  iblIrradiance += skAbove(n) * open * hold + PI * groundColor * (1. - open) * mix(.3, .85, skOpen) * mix(1., skCave, .7);
  iblIrradiance += skThin * skAbove(-flat1) * skGlow * .12;
  float nv = saturate(dot(geometryNormal, geometryViewDir)), hide = computeSpecularOcclusion(nv, skOpen * skCave, material.roughness);
  radiance += skMirror(geometryViewDir, geometryNormal, material.roughness) * hide;
  #ifdef USE_CLEARCOAT
    clearcoatRadiance += skMirror(geometryViewDir, geometryClearcoatNormal, material.clearcoatRoughness) * mix(hide, 1., .25);
  #endif
}
`
export const haze = /* glsl */`
#ifndef USE_FOG
  gl_FragColor.rgb = mix(gl_FragColor.rgb, hazeColor, 1. - exp(-hazeDensity * length(vViewPosition)));
#endif
`

// Three.js multiplies the shadow into the colour of the light. Here it is handed over by itself, so the
// edge of a shadow can turn red, and it is looked up a little towards the sun where the skin faces away:
// light crosses an ear or the rim of a limb, not a whole animal.
export function splitShadow(fragment, chunk) {
  const begin = chunk.lights_fragment_begin.replace(/directLight\.color \*= (\( directLight\.visible && receiveShadow \) \? .* : 1\.0;)/g, 'skShade = $1')
    .replaceAll('vDirectionalShadowCoord[ i ]', '( vDirectionalShadowCoord[ i ] + directionalShadowMatrix[ i ] * vec4( skReach, 0.0 ) )')
  const shadows = chunk.shadowmap_pars_fragment.replace('vSunShadowWorldPosition.xyz +', 'vSunShadowWorldPosition.xyz + skReach +')
  if (!begin.includes('skShade = (') || !begin.includes('skReach') || !shadows.includes('skReach')) throw new Error('This Three.js lights in another way, look at splitShadow')
  return fragment.replace('#include <lights_fragment_begin>', begin).replace('#include <shadowmap_pars_fragment>', shadows)
}
