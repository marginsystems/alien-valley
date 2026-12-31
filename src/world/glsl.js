// Shader pieces that ground, rocks, dust and sky share.

// The sky photo: smooth light times fine detail. Direction: x = cos, z = sin of the azimuth.
export const SKY = /* glsl */`
uniform highp sampler2D uSkyBase;
uniform vec3 uSunDirection;
const float SKY_ROWS = 1088. / 2048.;
vec3 skyLight(float azimuth, float up) {
  return texture(uSkyBase, vec2(azimuth * .15915494 + .5, clamp(acos(clamp(up, -1., 1.)) * .31830989 / SKY_ROWS, .004, .996))).rgb;
}
// What far air shines with, looking this way: the sky just above the horizon there.
vec3 hazeLight(vec3 d) {
  float a = atan(d.z, d.x);
  vec3 c = skyLight(a, .045) * .5 + skyLight(a + .12, .07) * .25 + skyLight(a - .12, .07) * .25;
  return min(c, vec3(2.4));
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
  if (m < 63.) return heightNear(p);
  if (m < 230.) return heightFar(p, 2., 0);
  if (m < 250.) return mix(heightFar(p, 2., 0), heightFar(p, .5, 1), (m - 230.) / 20.);
  if (m < 920.) return heightFar(p, .5, 1);
  if (m < 1000.) return mix(heightFar(p, .5, 1), heightFar(p, .125, 2), (m - 920.) / 80.);
  return heightFar(p, .125, 2);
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

export const NOISE = /* glsl */`
float hash1(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float noise1(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash1(i), hash1(i + vec2(1., 0.)), f.x), mix(hash1(i + vec2(0., 1.)), hash1(i + vec2(1., 1.)), f.x), f.y);
}
`;
