import { KINDS, kindIndex, type Kind } from './names.ts';

const is = (...kinds: Kind[]): string => kinds.map((kind) => `kind == ${kindIndex(kind)}`).join(' || ');

export const JOINTS = `
  uniform mat4 uJoints[JOINT_COUNT];
  mat4 joint(float id) {
    if (id < 1.5) return mat4(1.);
    return uJoints[int(id) - 2];
  }`;

export const VERTEX = `
  #ifdef JOINT_COUNT
    ${JOINTS}
  #endif
  const vec3 SKIN = vec3(.697, .447, .5595);
  const float SKIN_AT = 2.5;
  attribute vec4 tint;
  attribute vec4 tag;
  #ifdef LIGHT_MAP
    attribute vec2 lightUv;
    varying vec2 vLightUv;
  #endif
  #ifdef LIGHT_POINTS
    attribute vec4 lit0;
    attribute vec4 lit1;
    attribute vec4 lit2;
    varying vec3 vLit0;
    varying vec3 vLit1;
    varying vec3 vLit2;
  #endif
  uniform mat4 uPlace;
  uniform vec3 uEye;
  varying vec3 vPos;
  varying vec3 vNor;
  varying vec2 vScan;
  varying vec4 vTint;
  flat varying ivec2 vTag;
  varying float vWear;
  void main() {
    vec4 local = vec4(position, 1.);
    vec3 norm = normal.xyz;
    #ifdef JOINT_COUNT
      mat4 part = joint(tag.w);
      local = part * local;
      norm = mat3(part) * norm;
    #endif
    vPos = (uPlace * local).xyz;
    vNor = mat3(uPlace) * norm;
    vScan = uv;
    vTint = tint;
    vTag = ivec2(tag.xy + .5);
    vWear = tag.z / 255.;
    #ifdef LIGHT_MAP
      vLightUv = lightUv;
    #endif
    #ifdef LIGHT_POINTS
      vLit0 = lit0.rgb;
      vLit1 = lit1.rgb;
      vLit2 = lit2.rgb;
    #endif
    gl_Position = projectionMatrix * modelViewMatrix * local;
    if (tag.w == 1. && dot(uEye, SKIN) > SKIN_AT) gl_Position = vec4(0., 0., 2., 1.);
  }`;

const HEAD = `
  precision highp sampler2DArray;
  precision highp sampler3D;
  precision highp sampler2DShadow;
  uniform vec3 uEye;
  uniform vec3 uWeight[9];
  uniform vec4 uArc;
  uniform float uHome;
  uniform sampler3D uProbe[3];
  uniform vec3 uProbeAt;
  uniform vec3 uProbeStep;
  uniform vec3 uProbeSize;
  uniform sampler2D uRound;
  uniform vec3 uSun;
  uniform vec3 uSunWay;
  uniform highp sampler2DShadow uShade;
  uniform mat4 uShadeMatrix;
  uniform float uShadeTexel;
  uniform float uAir;
  uniform vec3 uHaze;
  uniform float uHazeDensity;
  uniform float uSeed;
  uniform float uShines;
  varying vec3 vPos;
  varying vec3 vNor;
  varying vec2 vScan;
  varying vec4 vTint;
  flat varying ivec2 vTag;
  varying float vWear;
  const float PI_ = 3.14159265;

  float luma(vec3 c) { return dot(c, vec3(.2126, .7152, .0722)); }

  float hash(vec2 p) {
    vec3 q = fract(vec3(p.xyx) * .1031);
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
  }

  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3. - 2. * f);
    float a = mix(hash(i), hash(i + vec2(1., 0.)), f.x);
    float b = mix(hash(i + vec2(0., 1.)), hash(i + vec2(1.)), f.x);
    return mix(a, b, f.y);
  }

  float cloudy(vec2 p) {
    const mat2 turn = mat2(.79, .61, -.61, .79);
    vec2 a = turn * p, b = turn * a * 2.13 + 7.1, c = turn * b * 2.03 + 3.7;
    return noise(a) * .53 + noise(b) * .29 + noise(c) * .18;
  }

  float grain() {
    return fract(52.9829189 * fract(dot(gl_FragCoord.xy + uSeed * 5.588238, vec2(.06711056, .00583715))));
  }
`;

const LIGHT = `
  vec3 probeCell(vec3 p) {
    return ((p - uProbeAt) / uProbeStep + .5) / uProbeSize;
  }

  void probe(vec3 p, out vec4 red, out vec4 green, out vec4 blue) {
    vec3 cell = probeCell(p);
    red = texture(uProbe[0], cell);
    green = texture(uProbe[1], cell);
    blue = texture(uProbe[2], cell);
  }

  vec3 facing(vec4 red, vec4 green, vec4 blue, vec3 n) {
    vec4 way = vec4(n, 1.);
    vec3 mean = vec3(red.w, green.w, blue.w);
    return max(vec3(dot(red, way), dot(green, way), dot(blue, way)), mean * .12);
  }

  float shade(vec3 p, float spread) {
    if (uSunWay.y > 0. && vPos.y > 2.01 && vPos.y < 2.065) {
      vec2 roof = vPos.xz + uSunWay.xz * (max(0., 2.055 - vPos.y) / uSunWay.y);
      if (all(lessThanEqual(abs(roof - vec2(1.27, .81)), vec2(.32, .65)))) return 0.;
    }
    vec4 at = uShadeMatrix * vec4(p, 1.);
    if (any(lessThan(at.xyz, vec3(0.))) || any(greaterThan(at.xyz, vec3(1.)))) return 1.;
    float turn = grain() * 6.2831853, lit = 0.;
    vec2 a = vec2(cos(turn), sin(turn)) * spread * uShadeTexel;
    for (int i = 0; i < 8; i++) {
      float r = sqrt((float(i) + .5) / 8.);
      lit += texture(uShade, vec3(at.xy + a * r, at.z));
      a = mat2(-.7373688, .6754903, -.6754903, -.7373688) * a;
    }
    return lit / 8.;
  }

  float shadeOnce(vec3 p) {
    vec4 at = uShadeMatrix * vec4(p, 1.);
    return texture(uShade, at.xyz);
  }

  const vec3 ROOM_LOW = vec3(-1.6, -.05, -2.8);
  const vec3 ROOM_HIGH = vec3(1.6, 2.2, 2.65);
  const vec2 SHEET = vec2(1032., 528.);
  const vec4 LEVEL[6] = vec4[6](
    vec4(0., 512., 256., .10), vec4(256., 256., 128., .22), vec4(384., 128., 64., .38),
    vec4(448., 64., 32., .56), vec4(480., 32., 16., .78), vec4(496., 32., 16., 1.));

  vec3 roundLevel(vec2 way, float place, int level) {
    vec4 l = LEVEL[level];
    vec2 at = vec2(2. + place * 516. + way.x * l.y, l.x + clamp(way.y * l.z, .5, l.z - .5));
    return texture(uRound, at / SHEET).rgb;
  }

  vec3 roundFrom(vec3 p, vec3 r, vec3 centre, float place, float rough) {
    vec3 far = max((ROOM_HIGH - p) / r, (ROOM_LOW - p) / r);
    vec3 d = normalize(p + r * max(min(min(far.x, far.y), far.z), 0.) - centre);
    vec2 way = vec2(atan(d.x, d.z) / 6.2831853 + .5, asin(clamp(d.y, -1., 1.)) / PI_ + .5);
    int low = 0;
    for (int i = 1; i < 5; i++) if (rough > LEVEL[i].w) low = i;
    float k = clamp((rough - LEVEL[low].w) / (LEVEL[low + 1].w - LEVEL[low].w), 0., 1.);
    return mix(roundLevel(way, place, low), roundLevel(way, place, low + 1), k);
  }

  vec3 mirrored(vec3 p, vec3 r, float rough) {
    vec3 q = r + vec3(1e-5);
    float k = smoothstep(-1.1, .25, p.z);
    vec3 front = k > 0. ? roundFrom(p, q, vec3(0., 1.3, .55), 0., rough) : vec3(0.);
    vec3 back = k < 1. ? roundFrom(p, q, vec3(0., 1.3, -1.45), 1., rough) : vec3(0.);
    return mix(back, front, k);
  }

  vec3 glancing(vec3 f0, float rough, float ndv) {
    vec4 r = rough * vec4(-1., -.0275, -.572, .022) + vec4(1., .0425, 1.04, -.04);
    float a = min(r.x * r.x, exp2(-9.28 * ndv)) * r.x + r.y;
    vec2 ab = vec2(-1.04, 1.04) * a + r.zw;
    return f0 * ab.x + ab.y;
  }

  float shine(vec3 n, vec3 v, vec3 l, float rough) {
    vec3 h = normalize(v + l);
    float a = max(rough * rough, .002), ndh = max(dot(n, h), 0.), ndl = max(dot(n, l), 0.), ndv = max(dot(n, v), 1e-3);
    float d = ndh * ndh * (a * a - 1.) + 1.;
    float k = (rough + 1.) * (rough + 1.) / 8.;
    float g = 1. / ((ndv * (1. - k) + k) * (ndl * (1. - k) + k));
    return a * a / (PI_ * d * d) * g * .25 * ndl;
  }

  vec3 beams(vec3 p) {
    if (uAir <= 0. || uSun.r <= 0.) return vec3(0.);
    vec3 way = p - uEye;
    float far = min(length(way), 7.), start = grain(), lit = 0.;
    way = normalize(way);
    for (int i = 0; i < AIR_STEPS; i++) {
      vec3 q = uEye + way * far * (float(i) + start) / float(AIR_STEPS);
      float inside = 1. - smoothstep(1.7, 2.6, q.x);
      lit += shadeOnce(q) * inside;
    }
    float ahead = dot(way, uSunWay);
    float phase = .55 + 1.6 * pow(max(ahead, 0.), 6.);
    return uSun * (lit / float(AIR_STEPS) * far * uAir * phase);
  }

  vec3 distant(vec3 colour, vec3 p) {
    float far = max(distance(p, uEye) - 6., 0.);
    return mix(uHaze, colour, exp(-far * uHazeDensity));
  }
`;

const SURFACE = `
  uniform sampler2DArray uScan;
  uniform sampler2DArray uCloth;
  uniform sampler2DArray uPropColour;
  uniform sampler2DArray uPropRelief;
  uniform sampler2D uScreen;
  #ifdef LIGHT_MAP
    uniform sampler2D uLabel;
  #endif
  uniform vec3 uLamp[11];
  #ifdef LIGHT_MAP
    uniform sampler2DArray uLight;
    varying vec2 vLightUv;
  #endif
  #ifdef LIGHT_POINTS
    varying vec3 vLit0;
    varying vec3 vLit1;
    varying vec3 vLit2;
  #endif

  vec3 weighted(vec3 a, vec3 b, vec3 c) {
    a *= a;
    b *= b;
    c *= c;
    vec3 home = uWeight[0] * a.r + uWeight[1] * a.g + uWeight[2] * a.b;
    home += uWeight[3] * b.r + uWeight[4] * b.g + uWeight[5] * b.b + uWeight[6] * c.r;
    return home * uHome + uWeight[7] * c.g + uWeight[8] * c.b;
  }

  vec3 bumped(vec3 n, vec2 lean, vec2 dx, vec2 dy, vec3 px, vec3 py) {
    vec3 r1 = cross(py, n), r2 = cross(n, px);
    vec3 along = r1 * dx.x + r2 * dy.x, across = r1 * dx.y + r2 * dy.y;
    float size = max(dot(along, along), dot(across, across));
    if (size <= 0.) return n;
    return normalize(n + (along * lean.x + across * lean.y) * inversesqrt(size));
  }
`;

const LAYER: Partial<Record<Kind, string>> = {
  paint: 'vec4(0., .4, .8, 0.)',
  metal: 'vec4(1., .5, .8, 0.)',
  rubber: 'vec4(2., .5, .9, 0.)',
  cloth: 'vec4(0., 3.5088, .8, 1.)',
  leather: 'vec4(1., 3.3333, .8, 1.)',
  web: 'vec4(2., 3.5714, .8, 1.)',
  pitted: 'vec4(3., 1., .8, 1.)',
  tread: 'vec4(4., 2., .9, 1.)',
};

const TABLE = `const vec4 SCAN[${KINDS.length}] = vec4[${KINDS.length}](${KINDS.map((kind) => LAYER[kind] ?? 'vec4(-1.)').join(', ')});`;

const MAIN = `
  void main() {
    int kind = vTag.x;
    vec3 v = normalize(uEye - vPos);
    vec3 px = dFdx(vPos), py = dFdy(vPos);
    vec2 dx = dFdx(vScan), dy = dFdy(vScan);
    vec3 flatNor = normalize(vNor) * (gl_FrontFacing ? 1. : -1.);
    vec3 n = flatNor;
    float pixel = max(length(px), length(py));
    vec3 tint = vTint.rgb * vTint.rgb;
    vec3 albedo = tint;
    float rough = .42, metal = 0.;
    vec3 glow = vec3(0.);
    float bloom = 1.;

    vec4 scan = SCAN[kind];
    if (scan.x >= 0.) {
      vec2 at = vScan * scan.y, ax = dx * scan.y, ay = dy * scan.y;
      vec4 s = scan.w < .5 ? textureGrad(uScan, vec3(at, scan.x), ax, ay) : textureGrad(uCloth, vec3(at, scan.x), ax, ay);
      float bright = min(s.r * s.r * 4., 1.8);
      n = bumped(flatNor, (s.ba * 2. - 1.) * scan.z, dx, dy, px, py);
      float cloud = cloudy(vScan * 5.), fine = cloudy(vScan * 140.);
      fine = mix(fine, .5, smoothstep(.0012, .005, pixel));
      if (${is('paint')}) {
        rough = s.g + .10;
        albedo *= .3 + .7 * bright;
        float stain = cloudy(vScan * vec2(9., 2.2) + 11.);
        albedo *= mix(1., .80, smoothstep(.52, .78, stain) * .8);
        rough += .16 * (cloud - .5);
        float chip = clamp((vWear * cloud * 1.1 + fine * .9 - 1.15) * 7., 0., 1.);
        float rub = smoothstep(.55, .95, vWear) * smoothstep(.40, .62, cloud) * .35;
        albedo = mix(albedo, albedo * .72 + .03, rub);
        rough = mix(rough, .34, rub);
        albedo = mix(albedo, vec3(.36, .345, .33) * (.75 + .5 * bright), chip);
        metal = chip * .9;
        rough = mix(rough, .36, chip);
      } else if (${is('metal')}) {
        rough = s.g * .55 + .10 + .10 * (cloud - .5);
        albedo *= bright;
        metal = .9;
        float polish = smoothstep(.35, .85, vWear) * smoothstep(.35, .65, cloud);
        albedo = mix(albedo, albedo * 1.35 + .03, polish);
        rough = mix(rough, rough * .62, polish);
      } else if (${is('tread')}) {
        rough = s.g;
        albedo *= bright;
        metal = .9;
      } else {
        rough = s.g;
        albedo *= .3 + .7 * bright;
        rough += .10 * (cloud - .5);
      }
      rough *= vTint.a;
    } else if (${is('plastic')}) {
      float cloud = cloudy(vScan * 6.), fine = cloudy(vScan * 420.);
      fine = mix(fine, .5, smoothstep(.0004, .0016, pixel));
      rough = (.40 + .14 * (cloud - .5) + .10 * (fine - .5)) * mix(1., vTint.a, .8);
      albedo *= .92 + .16 * fine;
      float rub = smoothstep(.45, .95, vWear) * smoothstep(.38, .62, cloud);
      albedo = mix(albedo, albedo * 1.25 + .012, rub);
      rough = mix(rough, .30, rub * .7);
    } else if (${is('prop')}) {
      vec3 at = vec3(vScan, float(vTag.y));
      vec3 c = textureGrad(uPropColour, at, dx, dy).rgb, relief = textureGrad(uPropRelief, at, dx, dy).rgb;
      albedo = pow(c, vec3(2.2));
      rough = relief.b;
      n = bumped(flatNor, relief.rg * 2. - 1., dx, dy, px, py);
    #ifdef LIGHT_MAP
    } else if (${is('decal')}) {
      vec4 ink = textureGrad(uLabel, vec2(vScan.x, 1. - vScan.y), dx * vec2(1., -1.), dy * vec2(1., -1.));
      if (ink.a < .2) discard;
      albedo *= pow(ink.rgb, vec3(2.2));
      rough = .51;
    #endif
    } else if (${is('lamp')}) {
      rough = .30;
      float ahead = max(dot(n, v), 0.);
      glow = uLamp[vTag.y] * tint * (.55 + .45 * ahead);
      bloom = 0.;
    } else if (${is('screen')}) {
      rough = .22;
      albedo = vec3(.012, .014, .013);
      vec3 c = textureGrad(uScreen, vScan, dx, dy).rgb;
      float ahead = max(dot(n, v), 0.);
      glow = pow(c, vec3(2.2)) * uLamp[2] * (.35 + .65 * ahead);
      bloom = .5;
    }
    rough = clamp(rough, .08, 1.);

    vec4 red, green, blue;
    probe(vPos + flatNor * .10, red, green, blue);
    vec3 mean = vec3(red.w, green.w, blue.w);
    vec3 bent = facing(red, green, blue, n), straight = facing(red, green, blue, flatNor);
    #if defined(LIGHT_MAP)
      vec3 light = weighted(texture(uLight, vec3(vLightUv, 0.)).rgb, texture(uLight, vec3(vLightUv, 1.)).rgb, texture(uLight, vec3(vLightUv, 2.)).rgb);
      light *= clamp(bent / max(straight, vec3(1e-5)), .35, 1.9);
    #elif defined(LIGHT_POINTS)
      vec3 light = weighted(vLit0, vLit1, vLit2);
      light *= clamp(bent / max(straight, vec3(1e-5)), .35, 1.9);
    #else
      vec3 light = bent;
    #endif

    vec3 f0 = mix(vec3(.04), albedo, metal);
    vec3 matte = albedo * (1. - metal);
    float ndv = max(dot(n, v), 1e-3);
    float open = clamp(luma(light) / max(luma(mean), 1e-5), 0., 1.25);
    vec3 way = normalize(mix(reflect(-v, n), n, rough * rough * .5));
    vec3 mirror = mirrored(vPos, way, rough) * mix(1., open, .45 + .55 * rough);
    vec3 colour = matte * light + mirror * glancing(f0, rough, ndv);

    if (uSun.r > 0.) {
      float ndl = dot(n, uSunWay), side = dot(flatNor, uSunWay);
      if (ndl > 0. && side > -.05) {
        float lit = shade(vPos + flatNor * (.004 + .008 * (1. - max(side, 0.))) + uSunWay * .003, 2.6);
        colour += uSun * lit * (matte * ndl + (f0 + (1. - f0) * .02) * shine(n, v, uSunWay, max(rough, .12)) * PI_);
      }
    }
    if (uArc.w > 0.) {
      vec3 delta = uArc.xyz - vPos;
      float r2 = max(dot(delta, delta), .0001);
      vec3 toward = delta * inversesqrt(r2);
      float direct = max(0., dot(n, toward));
      float spill = .16 * (1. - smoothstep(.04, .46, r2));
      vec3 intensity = vec3(1., .58, .24) * uArc.w * uArc.w / (.024 + r2);
      colour += intensity * (matte * (direct + spill) + f0 * shine(n, v, toward, max(rough, .23)) * direct);
    }
    colour += glow;
    colour += beams(vPos);
    colour = distant(colour, vPos);
    gl_FragColor = vec4(colour, mix(1., bloom, uShines));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

export const FRAGMENT = HEAD + LIGHT + SURFACE + TABLE + MAIN;

export const LABEL = `
  ${HEAD}
  ${LIGHT}
  uniform sampler2D uLabel;
  varying vec3 vLit0;
  varying vec3 vLit1;
  varying vec3 vLit2;
  void main() {
    vec4 c = texture2D(uLabel, vec2(vScan.x, 1. - vScan.y));
    if (c.a < .02) discard;
    vec3 albedo = pow(c.rgb, vec3(2.2)) * vTint.rgb * vTint.rgb;
    float worn = cloudy(vPos.xy * 90. + vPos.z * 70.);
    c.a *= smoothstep(.16, .30, worn + .06);
    vec3 a = vLit0 * vLit0, b = vLit1 * vLit1, d = vLit2 * vLit2;
    vec3 light = uWeight[0] * a.r + uWeight[1] * a.g + uWeight[2] * a.b;
    light += uWeight[3] * b.r + uWeight[4] * b.g + uWeight[5] * b.b;
    light += uWeight[6] * d.r + uWeight[7] * d.g + uWeight[8] * d.b;
    vec3 n = normalize(vNor), v = normalize(uEye - vPos);
    vec3 colour = albedo * light + mirrored(vPos, reflect(-v, n), .5) * glancing(vec3(.04), .5, max(dot(n, v), 1e-3)) * .8;
    if (uSun.r > 0.) colour += uSun * albedo * max(dot(n, uSunWay), 0.) * shade(vPos + n * .006, 2.6);
    gl_FragColor = vec4(colour, c.a);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

export const GLASS = `
  ${HEAD}
  ${LIGHT}
  uniform float uDirt;
  uniform vec3 uOutside;
  void main() {
    vec3 v = normalize(uEye - vPos), n = normalize(vNor);
    if (dot(n, v) < 0.) n = -n;
    float ndv = max(dot(n, v), 1e-3), f = .04 + .96 * pow(1. - ndv, 5.);
    vec3 mirror = mirrored(vPos, reflect(-v, n), .10);
    float film = cloudy(vScan * 7.) * .6 + cloudy(vScan * vec2(38., 11.)) * .4;
    float specks = smoothstep(.80, .90, noise(vScan * 260.)) * smoothstep(.45, .7, noise(vScan * 23.));
    float scratch = smoothstep(.93, .99, noise(vec2(dot(vScan, vec2(.8, .6)) * 900., dot(vScan, vec2(-.6, .8)) * 9.)));
    float dirt = uDirt * (.014 * smoothstep(.35, .95, film) + .018 * specks + .02 * scratch);
    float ahead = pow(max(dot(-v, uSunWay), 0.), 5.);
    vec3 colour = mirror * f * 1.6;
    colour += dirt * (uOutside * .16 + uSun * (.05 + .9 * ahead));
    float solid = clamp(f * 1.4 + dirt * .5 + .035, 0., 1.);
    gl_FragColor = vec4(colour, 1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    gl_FragColor.a = solid;
  }`;
