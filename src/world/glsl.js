// Shader pieces that ground, rocks, dust and sky share.

// The sky photo: smooth light times fine detail. Direction: x = cos, z = sin of the azimuth.
export const SKY = /* glsl */`
uniform highp sampler2D uSkyBase;
uniform vec3 uSunDirection;
const float SKY_ROWS = 1088. / 2048.;
vec3 skyLight(float azimuth, float up) {
  return texture(uSkyBase, vec2(azimuth * .15915494 + .5, clamp(acos(clamp(up, -1., 1.)) * .31830989 / SKY_ROWS, .004, .996))).rgb;
}
// The sky as film would hold it: the glare around the sun rolls off softly and warm, so its colour survives.
// Only what is seen goes through this. The light that falls on things stays as measured.
vec3 onFilm(vec3 c, vec3 d) {
  float l = dot(c, vec3(.2126, .7152, .0722)), k = l > .5 ? .5 + .56 * log(1. + (l - .5) / .56) : l;
  float over = 1. - k / max(l, 1e-4);
  c = max(vec3(0.), mix(vec3(l), c, 1. + .7 * over)) * (k / max(l, 1e-4));
  float glow = exp(-acos(clamp(dot(d, uSunDirection), -1., 1.)) * 2.6);
  return c * mix(vec3(1.), vec3(1.20, .97, .68), glow);
}
// What far air shines with, looking this way: the sky just above the horizon there.
vec3 hazeLight(vec3 d) {
  float a = atan(d.z, d.x);
  vec3 c = skyLight(a, .045) * .5 + skyLight(a + .12, .07) * .25 + skyLight(a - .12, .07) * .25;
  return onFilm(c, d);
}
`;

// Air between the eye and a point. Denser near the ground.
export const HAZE = /* glsl */`
uniform float uHaze;
vec3 inHaze(vec3 colour, vec3 world) {
  vec3 v = world - cameraPosition;
  float far = length(v);
  float a = max(cameraPosition.y, 0.) / 260., b = max(world.y, 0.) / 260.;
  float thin = abs(b - a) < .001 ? exp(-a) : (exp(-a) - exp(-b)) / (b - a);
  float through = exp(-uHaze * far * thin);
  return mix(hazeLight(v / max(far, 1e-4)), colour, through);
}
`;

// The heights, read exactly like src/world/ground.js reads them.
export const HEIGHT = /* glsl */`
uniform highp sampler2D uHeightNear;
uniform highp sampler2DArray uHeightFar;
float heightNear(vec2 p) {
  vec2 f = clamp(p * 16. + 1024., vec2(0.), vec2(2046.99));
  ivec2 i = ivec2(f); vec2 u = f - vec2(i);
  return mix(mix(texelFetch(uHeightNear, i, 0).r, texelFetch(uHeightNear, i + ivec2(1, 0), 0).r, u.x),
             mix(texelFetch(uHeightNear, i + ivec2(0, 1), 0).r, texelFetch(uHeightNear, i + ivec2(1, 1), 0).r, u.x), u.y);
}
float heightFar(vec2 p, float inv, int l) {
  vec2 f = clamp(p * inv + 512., vec2(0.), vec2(1022.99));
  ivec2 i = ivec2(f); vec2 u = f - vec2(i);
  return mix(mix(texelFetch(uHeightFar, ivec3(i, l), 0).r, texelFetch(uHeightFar, ivec3(i + ivec2(1, 0), l), 0).r, u.x),
             mix(texelFetch(uHeightFar, ivec3(i + ivec2(0, 1), l), 0).r, texelFetch(uHeightFar, ivec3(i + ivec2(1, 1), l), 0).r, u.x), u.y);
}
float landHeight(vec2 p) {
  float m = max(abs(p.x), abs(p.y));
  float h = 0.;                                       // one way out: Windows warns about more
  if (m < 63.) h = heightNear(p);
  else if (m < 230.) h = heightFar(p, 2., 0);
  else if (m < 250.) h = mix(heightFar(p, 2., 0), heightFar(p, .5, 1), (m - 230.) / 20.);
  else if (m < 920.) h = heightFar(p, .5, 1);
  else if (m < 1000.) h = mix(heightFar(p, .5, 1), heightFar(p, .125, 2), (m - 920.) / 80.);
  else h = heightFar(p, .125, 2);
  return h;
}
`;

// Baked per point of the land: normal, sun, open sky; and what lies there: sand, bare rock, pale crust.
export const LAND = /* glsl */`
uniform sampler2D uLandNear;
uniform highp sampler2DArray uLandFar;
uniform highp sampler2DArray uCover;
struct Land { vec3 normal; float sun; float open; vec3 cover; };
vec4 landRaw;
Land landAt(vec2 p, vec2 dx, vec2 dy) {
  float m = max(abs(p.x), abs(p.y));
  float a = 1. - smoothstep(58., 62.5, m), b = 1. - smoothstep(225., 250., m), c = 1. - smoothstep(880., 1000., m);
  vec4 v = vec4(0.); vec3 k = vec3(0.);
  if (a > 0.) {
    v += a * textureGrad(uLandNear, p / 128. + .5 + .5 / 2048., dx / 128., dy / 128.);
    k += a * textureGrad(uCover, vec3(p / 128. + .5 + .5 / 1024., 0.), dx / 128., dy / 128.).rgb;
  }
  if (a < 1. && b > 0.) {
    vec3 q = vec3(p / 512. + .5 + .5 / 1024., 0.);
    v += (1. - a) * b * textureGrad(uLandFar, q, dx / 512., dy / 512.);
    k += (1. - a) * b * textureGrad(uCover, q + vec3(0., 0., 1.), dx / 512., dy / 512.).rgb;
  }
  if (b < 1. && c > 0.) {
    vec3 q = vec3(p / 2048. + .5 + .5 / 1024., 1.);
    v += (1. - b) * c * textureGrad(uLandFar, q, dx / 2048., dy / 2048.);
    k += (1. - b) * c * textureGrad(uCover, q + vec3(0., 0., 1.), dx / 2048., dy / 2048.).rgb;
  }
  if (c < 1.) {
    vec3 q = vec3(p / 8192. + .5 + .5 / 1024., 2.);
    v += (1. - c) * textureGrad(uLandFar, q, dx / 8192., dy / 8192.);
    k += (1. - c) * textureGrad(uCover, q + vec3(0., 0., 1.), dx / 8192., dy / 8192.).rgb;
  }
  landRaw = v;
  vec2 n = (v.xy * 255. - 128.) / 127.;
  return Land(normalize(vec3(n.x, sqrt(max(1. - dot(n, n), .02)), n.y)), v.z, v.w, k);
}
`;

// How often loops run. The numbers never change, but as uniforms they keep the Windows compiler from unrolling the
// loops, which copies every function inside and once made it work for a minute.
export const loops = { uTwo: { value: 2 }, uFive: { value: 5 }, uSix: { value: 6 }, uEight: { value: 8 } };
export const NOISE = /* glsl */`
uniform int uTwo, uFive, uSix, uEight;
uniform highp sampler2D uNoise;                       // 256 x 256 random values, one look each
float noise1(vec2 p) {
  vec2 i = floor(p), f = p - i;
  return textureLod(uNoise, (i + f * f * (3. - 2. * f) + .5) / 256., 0.).r;
}
`;
