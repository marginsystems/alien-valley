export const SKY = `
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

export const MIST = `
float mistAlong(float from, float to, float far, float haze) {
  float a = max((from + 2.2) / 5.5, -.4), b = max((to + 2.2) / 5.5, -.4);
  float thin = abs(b - a) < .01 ? exp(-.5 * (a + b)) : (exp(-a) - exp(-b)) / (b - a);
  return haze * 9.5 * max(far - 14., 0.) * thin;
}
`;

export const HAZE = `
uniform float uHaze;
uniform vec3 uAir;                                   // 1 in clean air, less when a storm keeps the sun off it
${MIST}
float clearTo(vec3 world, float far) {
  float a = max(cameraPosition.y, 0.) / 260., b = max(world.y, 0.) / 260.;
  float thin = abs(b - a) < .001 ? exp(-a) : (exp(-a) - exp(-b)) / (b - a);
  return exp(-uHaze * far * thin - mistAlong(cameraPosition.y, world.y, far, uHaze));
}
vec3 inHaze(vec3 colour, vec3 world) {
  vec3 v = world - cameraPosition;
  float far = length(v);
  return mix(hazeLight(v / max(far, 1e-4)) * uAir, colour, clearTo(world, far));
}
// Against the light the edge of a rough thing shines: its dust and its smallest bumps pass the sun on. sun: what of it arrives there.
vec3 rimLight(vec3 n, vec3 world, vec3 sun) {
  vec3 toEye = normalize(cameraPosition - world); float against = max(-dot(toEye, uSunDirection), 0.);
  return sun * pow(1. - clamp(dot(n, toEye), 0., 1.), 4.) * against * against * smoothstep(-.1, .35, dot(n, uSunDirection)) * .14;
}
`;

export const PIECES_AT = `
#ifndef PIECES_AT
#define PIECES_AT
uniform highp sampler2D uLandTable;                  // under the prints, for 64 x 64 pieces of 8 m: how many metres from here to its place in the middle; every 2 m: the water nearby
vec4 pieceRow(ivec2 i) { return texelFetch(uLandTable, ivec2((i.y & 15) * 256 + i.x, 256 + (i.y >> 4)), 0); }
vec2 pieceAt(ivec2 c) { return pieceRow(clamp(c, 0, 63) * 4).rg; }
// Height of the nearest water, metres to its edge (negative in it), as src/world/river.ts laid it down.
vec2 waterAt(vec2 p) {
  vec2 f = p * .5 + 127.5; ivec2 i = clamp(ivec2(floor(f)), 0, 254); vec2 u = clamp(f - vec2(i), 0., 1.);
  return mix(mix(pieceRow(i).ba, pieceRow(i + ivec2(1, 0)).ba, u.x), mix(pieceRow(i + ivec2(0, 1)).ba, pieceRow(i + ivec2(1, 1)).ba, u.x), u.y);
}
// own: share of the piece one is in, along x and z; next: the nearer neighbour.
void piecesAt(vec2 p, out ivec2 here, out ivec2 next, out vec2 own) {
  vec2 q = p * .125 + 32.; here = ivec2(floor(q));
  vec2 f = (q - vec2(here)) * 8., e = min(f, 8. - f);
  next = here + ivec2(f.x < 4. ? -1 : 1, f.y < 4. ? -1 : 1);
  vec2 k = clamp(e * .5 + .5, 0., 1.); own = k * k * (3. - 2. * k);
}
#endif
`;
export const HEIGHT = `
${PIECES_AT}
uniform highp sampler2DArray uLandHeights;           // the three wide grids, then the four quarters of the middle
uniform highp sampler2D uRelief;                     // what the middle has beyond its half metre shape
uniform float uReliefAt;                             // where the middle of its first point lies, share of its width
float middleOf(ivec2 i) { return texelFetch(uLandHeights, ivec3(i & 1023, 3 + (i.x >> 10) + (i.y >> 10) * 2), 0).r; }
float heightNear(vec2 p) {
  vec2 f = clamp(p * 16. + 1024., vec2(0.), vec2(2046.99));
  ivec2 i = ivec2(f); vec2 u = f - vec2(i);
  return mix(mix(middleOf(i), middleOf(i + ivec2(1, 0)), u.x),
             mix(middleOf(i + ivec2(0, 1)), middleOf(i + ivec2(1, 1)), u.x), u.y);
}
float heightFar(vec2 p, float inv, int l) {
  vec2 f = clamp(p * inv + 512., vec2(0.), vec2(1022.99));
  ivec2 i = ivec2(f); vec2 u = f - vec2(i);
  return mix(mix(texelFetch(uLandHeights, ivec3(i, l), 0).r, texelFetch(uLandHeights, ivec3(i + ivec2(1, 0), l), 0).r, u.x),
             mix(texelFetch(uLandHeights, ivec3(i + ivec2(0, 1), l), 0).r, texelFetch(uLandHeights, ivec3(i + ivec2(1, 1), l), 0).r, u.x), u.y);
}
// The half metre shape, curved between its points.
vec4 curve(float f) { return vec4(f * (-.5 + f * (1. - .5 * f)), 1. + f * f * (1.5 * f - 2.5), f * (.5 + f * (2. - 1.5 * f)), f * f * (.5 * f - .5)); }
float shapeRow(ivec2 i, vec4 u) { return dot(u, vec4(texelFetch(uLandHeights, ivec3(i + ivec2(-1, 0), 0), 0).r, texelFetch(uLandHeights, ivec3(i, 0), 0).r, texelFetch(uLandHeights, ivec3(i + ivec2(1, 0), 0), 0).r, texelFetch(uLandHeights, ivec3(i + ivec2(2, 0), 0), 0).r)); }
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

export const LAND = `
${PIECES_AT}
uniform sampler2D uLandNear;
uniform highp sampler2DArray uLandFar;
uniform sampler2D uLandFine;
uniform float uFineIn;                               // 0..1, how much of it is there
uniform float uFineAt;                               // half a texel of the fine map, which is 2048 or 4096 across
struct Land { vec3 normal; float sun; float open; vec3 cover; float salt; };
vec2 leanOf(vec2 raw) { vec2 n = (raw * 255. - 128.) / 127.; return n / sqrt(max(1. - dot(n, n), .02)); }
// Lean and cover that one piece of the middle brings along.
void bring(ivec2 c, float share, vec2 p, vec2 dx, vec2 dy, inout vec2 lean, inout vec3 cover) {
  vec2 q = p + pieceAt(c);
  lean += share * (leanOf(textureGrad(uLandNear, q / 128. + .5 + .5 / 2048., dx / 128., dy / 128.).rg) - leanOf(textureGrad(uLandFar, vec3(q / 512. + .5 + .5 / 1024., 0.), dx / 512., dy / 512.).rg));
  cover += share * textureGrad(uLandFar, vec3(q / 128. + .5 + .5 / 1024., 6.), dx / 128., dy / 128.).rgb;
}
Land landAt(vec2 p, vec2 dx, vec2 dy) {
  float m = max(abs(p.x), abs(p.y));
  float a = 1. - smoothstep(60., 62.5, m), b = 1. - smoothstep(225., 250., m), c = 1. - smoothstep(880., 1000., m);
  vec4 v = vec4(0.); vec3 k = vec3(0.); float salt = 0.;
  if (a > 0.) {
    v += a * textureGrad(uLandNear, p / 128. + .5 + .5 / 2048., dx / 128., dy / 128.);
    k += a * textureGrad(uLandFar, vec3(p / 128. + .5 + .5 / 1024., 6.), dx / 128., dy / 128.).rgb;
  }
  if (a < 1. && b > 0.) {
    vec3 q = vec3(p / 512. + .5 + .5 / 1024., 0.);
    vec4 w = textureGrad(uLandFar, q, dx / 512., dy / 512.);
    vec3 wide = textureGrad(uLandFar, q + vec3(0., 0., 3.), dx / 512., dy / 512.).rgb, near = vec3(0.);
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
    k += (1. - b) * c * textureGrad(uLandFar, q + vec3(0., 0., 3.), dx / 2048., dy / 2048.).rgb;
  }
  if (c < 1.) {
    vec3 q = vec3(p / 8192. + .5 + .5 / 1024., 2.);
    v += (1. - c) * textureGrad(uLandFar, q, dx / 8192., dy / 8192.);
    k += (1. - c) * textureGrad(uLandFar, q + vec3(0., 0., 3.), dx / 8192., dy / 8192.).rgb;
  }
  vec2 n = (v.xy * 255. - 128.) / 127.;
  return Land(normalize(vec3(n.x, sqrt(max(1. - dot(n, n), .02)), n.y)), v.z, v.w, k, salt);
}
`;
export const LAND_ROUGH = `
${PIECES_AT}
uniform sampler2D uLandNear;
uniform highp sampler2DArray uLandFar;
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
vec3 coverNear(vec2 p, float lod) { return textureLod(uLandFar, vec3(p / 128. + .5 + .5 / 1024., 6.), lod).rgb; }
vec3 coverRough(vec2 p, float lod) {
  float a = middleAt(p); vec3 v = vec3(0.);
  if (a > 0.) v += a * coverNear(p, lod);
  if (a < 1.) {
    // Out there the finer cover comes with the pieces.
    vec3 wide = textureLod(uLandFar, vec3(p / 512. + .5 + .5 / 1024., 3.), max(0., lod - 2.)).rgb, near;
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

export const NOISE = `
uniform highp sampler2D uNoise;                       // 256 x 256 random values, one look each
float noise1(vec2 p) {
  vec2 i = floor(p), f = p - i;
  return textureLod(uNoise, (i + f * f * (3. - 2. * f) + .5) / 256., 0.).r;
}
`;

export const WET = `
${PIECES_AT}
float soaked(vec3 p, float grain) {
  if (max(abs(p.x), abs(p.z)) > 252.) return 0.;
  vec2 w = waterAt(p.xz); if (w.y > 9.) return 0.;
  return (1. - smoothstep(.05, .30 + .30 * grain, p.y - w.x)) * (1. - smoothstep(4., 8., w.y));
}
`;
