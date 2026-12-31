// Shader pieces that ground, rocks, dust and sky share.

// The sky photo: smooth light times fine detail. Direction: x = cos, z = sin of the azimuth.
export const SKY = /* glsl */`
uniform highp sampler2D uSkyBase;
uniform vec3 uSunDirection;
uniform vec4 uFilm;                                  // tint of the glare, and how much of its colour comes back
const float SKY_ROWS = 1088. / 2048.;
vec3 skyLight(float azimuth, float up) {
  return texture(uSkyBase, vec2(azimuth * .15915494 + .5, clamp(acos(clamp(up, -1., 1.)) * .31830989 / SKY_ROWS, .004, .996))).rgb;
}
// The sky as film would hold it: the glare around the sun rolls off softly and warm, so its colour survives.
// Only what is seen goes through this. The light that falls on things stays as measured.
vec3 onFilm(vec3 c, vec3 d) {
  float l = dot(c, vec3(.2126, .7152, .0722)), k = l > .5 ? .5 + .56 * log(1. + (l - .5) / .56) : l;
  float over = 1. - k / max(l, 1e-4);
  c = max(vec3(0.), mix(vec3(l), c, 1. + uFilm.a * over)) * (k / max(l, 1e-4));
  float glow = exp(-acos(clamp(dot(d, uSunDirection), -1., 1.)) * 2.6);
  return c * mix(vec3(1.), uFilm.rgb, glow);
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
uniform vec3 uAir;                                   // 1 in clean air, less when a storm keeps the sun off it
vec3 inHaze(vec3 colour, vec3 world) {
  vec3 v = world - cameraPosition;
  float far = length(v);
  float a = max(cameraPosition.y, 0.) / 260., b = max(world.y, 0.) / 260.;
  float thin = abs(b - a) < .001 ? exp(-a) : (exp(-a) - exp(-b)) / (b - a);
  float through = exp(-uHaze * far * thin);
  return mix(hazeLight(v / max(far, 1e-4)) * uAir, colour, through);
}
`;

// The heights, read exactly like src/world/ground.js reads them.
// PIECES_AT: which pieces of the middle's relief lie at a point: at most four, their shares and what leads from here to there.
const PIECES_AT = /* glsl */`
#ifndef PIECES_AT
#define PIECES_AT
uniform highp sampler2D uPieces;                     // for 64 x 64 pieces of 8 m: how many metres from here to its place in the middle
vec2 pieceAt(ivec2 c) { return texelFetch(uPieces, clamp(c, 0, 63), 0).rg; }
// own: share of the piece one is in, along x and z; next: the nearer neighbour.
void piecesAt(vec2 p, out ivec2 here, out ivec2 next, out vec2 own) {
  vec2 q = p * .125 + 32.; here = ivec2(floor(q));
  vec2 f = (q - vec2(here)) * 8., e = min(f, 8. - f);
  next = here + ivec2(f.x < 4. ? -1 : 1, f.y < 4. ? -1 : 1);
  vec2 k = clamp(e * .5 + .5, 0., 1.); own = k * k * (3. - 2. * k);
}
#endif
`;
export const HEIGHT = /* glsl */`
${PIECES_AT}
uniform highp sampler2D uHeightNear;
uniform highp sampler2DArray uHeightFar;
uniform highp sampler2D uRelief;                     // what the middle has beyond its half metre shape
uniform float uReliefAt;                             // where the middle of its first point lies, share of its width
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
// The half metre shape, curved between its points.
vec4 curve(float f) { return vec4(f * (-.5 + f * (1. - .5 * f)), 1. + f * f * (1.5 * f - 2.5), f * (.5 + f * (2. - 1.5 * f)), f * f * (.5 * f - .5)); }
float shapeRow(ivec2 i, vec4 u) { return dot(u, vec4(texelFetch(uHeightFar, ivec3(i + ivec2(-1, 0), 0), 0).r, texelFetch(uHeightFar, ivec3(i, 0), 0).r, texelFetch(uHeightFar, ivec3(i + ivec2(1, 0), 0), 0).r, texelFetch(uHeightFar, ivec3(i + ivec2(2, 0), 0), 0).r)); }
float shapeAt(vec2 p) {
  vec2 f = p * 2. + 512.; ivec2 i = ivec2(f); vec2 k = f - vec2(i); vec4 u = curve(k.x);
  return dot(curve(k.y), vec4(shapeRow(i + ivec2(0, -1), u), shapeRow(i, u), shapeRow(i + ivec2(0, 1), u), shapeRow(i + ivec2(0, 2), u)));
}
float reliefOf(ivec2 c, vec2 p) { return textureLod(uRelief, (p + pieceAt(c)) / 128. + .5 + uReliefAt, 0.).r; }
float reliefAt(vec2 p) {
  ivec2 c, n; vec2 own; piecesAt(p, c, n, own);
  float r = reliefOf(c, p) * own.x * own.y;
  if (own.x < 1.) r += reliefOf(ivec2(n.x, c.y), p) * (1. - own.x) * own.y;
  if (own.y < 1.) { r += reliefOf(ivec2(c.x, n.y), p) * own.x * (1. - own.y); if (own.x < 1.) r += reliefOf(n, p) * (1. - own.x) * (1. - own.y); }
  return r;
}
// how: 0 the ground itself, 1 without its finest shape, for far ground and for what only has to know roughly.
float landHeightAs(vec2 p, float how) {
  float m = max(abs(p.x), abs(p.y));
  float h = 0.;                                       // one way out: Windows warns about more
  if (m < 63.) h = heightNear(p);
  else if (m < 250.) {
    h = how < 1. ? shapeAt(p) : heightFar(p, 2., 0);
    if (m < 248.) h += reliefAt(p) * min(1., (248. - m) / 8.);
    if (m > 230.) h = mix(h, heightFar(p, .5, 1), (m - 230.) / 20.);
  }
  else if (m < 920.) h = heightFar(p, .5, 1);
  else if (m < 1000.) h = mix(heightFar(p, .5, 1), heightFar(p, .125, 2), (m - 920.) / 80.);
  else h = heightFar(p, .125, 2);
  return h;
}
float landHeight(vec2 p) { return landHeightAs(p, 0.); }
`;

// Baked per point of the land: normal, sun, open sky; and what lies there: sand, bare rock, pale crust.
// uCoverNear is the middle's, uCover holds the three wider ones. Outside the middle the finer lean and the finer cover come with the relief,
// and sun and sky from uLandFine once that has loaded.
export const LAND = /* glsl */`
${PIECES_AT}
uniform sampler2D uLandNear, uCoverNear;
uniform highp sampler2DArray uLandFar;
uniform highp sampler2DArray uCover;
uniform sampler2D uLandFine;
uniform float uFineIn;                               // 0..1, how much of it is there
uniform float uFineAt;                               // half a texel of the fine map, which is 2048 or 4096 across
struct Land { vec3 normal; float sun; float open; vec3 cover; float salt; };
vec2 leanOf(vec2 raw) { vec2 n = (raw * 255. - 128.) / 127.; return n / sqrt(max(1. - dot(n, n), .02)); }
// Lean and cover that one piece of the middle brings along.
void bring(ivec2 c, float share, vec2 p, vec2 dx, vec2 dy, inout vec2 lean, inout vec3 cover) {
  vec2 q = p + pieceAt(c);
  lean += share * (leanOf(textureGrad(uLandNear, q / 128. + .5 + .5 / 2048., dx / 128., dy / 128.).rg) - leanOf(textureGrad(uLandFar, vec3(q / 512. + .5 + .5 / 1024., 0.), dx / 512., dy / 512.).rg));
  cover += share * textureGrad(uCoverNear, q / 128. + .5 + .5 / 1024., dx / 128., dy / 128.).rgb;
}
Land landAt(vec2 p, vec2 dx, vec2 dy) {
  float m = max(abs(p.x), abs(p.y));
  float a = 1. - smoothstep(60., 62.5, m), b = 1. - smoothstep(225., 250., m), c = 1. - smoothstep(880., 1000., m);
  vec4 v = vec4(0.); vec3 k = vec3(0.); float salt = 0.;
  if (a > 0.) {
    v += a * textureGrad(uLandNear, p / 128. + .5 + .5 / 2048., dx / 128., dy / 128.);
    k += a * textureGrad(uCoverNear, p / 128. + .5 + .5 / 1024., dx / 128., dy / 128.).rgb;
  }
  if (a < 1. && b > 0.) {
    vec3 q = vec3(p / 512. + .5 + .5 / 1024., 0.);
    vec4 w = textureGrad(uLandFar, q, dx / 512., dy / 512.);
    vec3 wide = textureGrad(uCover, q, dx / 512., dy / 512.).rgb, near = vec3(0.);
    vec2 lean = leanOf(w.xy), own; ivec2 here, next; piecesAt(p, here, next, own);
    bring(here, own.x * own.y, p, dx, dy, lean, near);
    if (own.x < .999) bring(ivec2(next.x, here.y), (1. - own.x) * own.y, p, dx, dy, lean, near);
    if (own.y < .999) bring(ivec2(here.x, next.y), own.x * (1. - own.y), p, dx, dy, lean, near);
    if (max(own.x, own.y) < .999) bring(next, (1. - own.x) * (1. - own.y), p, dx, dy, lean, near);
    w.xy = (lean / sqrt(1. + dot(lean, lean)) * 127. + 128.) / 255.;
    if (uFineIn > 0.) {
      // The small version is the mean of two by two, so half a point of the large one is right for both.
      vec2 fine = textureGrad(uLandFine, p / 512. + .5 + uFineAt, dx / 512., dy / 512.).rg;
      // Close by the edge of a shadow is drawn sharper than its picture is.
      float hard = 1. - smoothstep(.02, .10, max(length(dx), length(dy)));
      fine.x = mix(fine.x, smoothstep(.22, .78, fine.x), hard);
      w.zw = mix(w.zw, fine, uFineIn * (1. - smoothstep(240., 250., m)));
    }
    v += (1. - a) * b * w;
    salt = (1. - a) * b * smoothstep(.66, .90, wide.b);     // that high it is no crust any more
    k += (1. - a) * b * vec3(clamp(near.r + (wide.r - .35) * .6, 0., 1.), max(near.g, wide.g) * (1. - salt), min(wide.b, .6));
  }
  if (b < 1. && c > 0.) {
    vec3 q = vec3(p / 2048. + .5 + .5 / 1024., 1.);
    v += (1. - b) * c * textureGrad(uLandFar, q, dx / 2048., dy / 2048.);
    k += (1. - b) * c * textureGrad(uCover, q, dx / 2048., dy / 2048.).rgb;
  }
  if (c < 1.) {
    vec3 q = vec3(p / 8192. + .5 + .5 / 1024., 2.);
    v += (1. - c) * textureGrad(uLandFar, q, dx / 8192., dy / 8192.);
    k += (1. - c) * textureGrad(uCover, q, dx / 8192., dy / 8192.).rgb;
  }
  vec2 n = (v.xy * 255. - 128.) / 127.;
  return Land(normalize(vec3(n.x, sqrt(max(1. - dot(n, n), .02)), n.y)), v.z, v.w, k, salt);
}
`;
// The same for pebbles and dust, in a vertex shader: raw light and cover at a point.
export const LAND_ROUGH = /* glsl */`
${PIECES_AT}
uniform sampler2D uLandNear, uCoverNear;
uniform highp sampler2DArray uLandFar, uCover;
// How much of the middle's own maps a point takes, as in landAt.
float middleAt(vec2 p) { return 1. - smoothstep(60., 62.5, max(abs(p.x), abs(p.y))); }
vec2 leanOf(vec2 raw) { vec2 n = (raw * 255. - 128.) / 127.; return n / sqrt(max(1. - dot(n, n), .02)); }
// Lean that one piece of the middle brings along, as in landAt.
vec2 pieceLean(ivec2 c, float share, vec2 p, float lod) {
  vec2 q = p + pieceAt(c);
  return share * (leanOf(textureLod(uLandNear, q / 128. + .5 + .5 / 2048., lod).rg) - leanOf(textureLod(uLandFar, vec3(q / 512. + .5 + .5 / 1024., 0.), max(0., lod - 3.)).rg));
}
vec4 landRough(vec2 p, float lod) {
  float a = middleAt(p); vec4 v = vec4(0.);
  if (a > 0.) v += a * textureLod(uLandNear, p / 128. + .5 + .5 / 2048., lod);
  if (a < 1.) {
    vec4 w = textureLod(uLandFar, vec3(p / 512. + .5 + .5 / 1024., 0.), max(0., lod - 3.));
    // The lean the pieces the point is in bring along, as in landAt.
    ivec2 here, next; vec2 own; piecesAt(p, here, next, own);
    vec2 lean = leanOf(w.xy) + pieceLean(here, own.x * own.y, p, lod) + pieceLean(ivec2(next.x, here.y), (1. - own.x) * own.y, p, lod)
      + pieceLean(ivec2(here.x, next.y), own.x * (1. - own.y), p, lod) + pieceLean(next, (1. - own.x) * (1. - own.y), p, lod);
    w.xy = (lean / sqrt(1. + dot(lean, lean)) * 127. + 128.) / 255.;
    v += (1. - a) * w;
  }
  return v;
}
vec3 coverNear(vec2 p, float lod) { return textureLod(uCoverNear, p / 128. + .5 + .5 / 1024., lod).rgb; }
vec3 coverRough(vec2 p, float lod) {
  float a = middleAt(p); vec3 v = vec3(0.);
  if (a > 0.) v += a * coverNear(p, lod);
  if (a < 1.) {
    // Out there the finer cover comes with the pieces.
    vec3 wide = textureLod(uCover, vec3(p / 512. + .5 + .5 / 1024., 0.), max(0., lod - 2.)).rgb, near;
    ivec2 here, next; vec2 own; piecesAt(p, here, next, own);
    near = own.x * own.y * coverNear(p + pieceAt(here), lod);
    if (own.x < .999) near += (1. - own.x) * own.y * coverNear(p + pieceAt(ivec2(next.x, here.y)), lod);
    if (own.y < .999) near += own.x * (1. - own.y) * coverNear(p + pieceAt(ivec2(here.x, next.y)), lod);
    if (max(own.x, own.y) < .999) near += (1. - own.x) * (1. - own.y) * coverNear(p + pieceAt(next), lod);
    v += (1. - a) * vec3(clamp(near.r + (wide.r - .35) * .6, 0., 1.), max(near.g, wide.g), wide.b);
  }
  return v;
}
`;

export const NOISE = /* glsl */`
uniform highp sampler2D uNoise;                       // 256 x 256 random values, one look each
float noise1(vec2 p) {
  vec2 i = floor(p), f = p - i;
  return textureLod(uNoise, (i + f * f * (3. - 2. * f) + .5) / 256., 0.).r;
}
`;
