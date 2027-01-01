import { FAN, WINDOW } from './height-window.ts';
import { ALARM_LINE, ALARM_RED, SCAN_BLUE, SCAN_LINE, glslColour, glslTurnOfLight } from './scan-light.ts';

const float = (value: number): string => value.toFixed(7);

const cone = /* glsl */ `
uniform vec3 uEye, uSide, uUp, uAhead;
uniform vec4 uBeam;
uniform highp sampler2D uHeights, uHorizon;
uniform vec4 uLand;
uniform float uYaw;
uniform vec3 uSweep;
uniform float uHaze, uPulse;
varying vec3 vWorld;

${glslTurnOfLight}
vec3 lampColour() { return turnOfLight(${glslColour(SCAN_BLUE)}, ${glslColour(ALARM_RED)}, uBeam.w); }
vec3 lineColour() { return turnOfLight(${glslColour(SCAN_LINE)}, ${glslColour(ALARM_LINE)}, uBeam.w); }

float heightAt(vec2 p) {
  return uLand.z > .5 ? textureLod(uHeights, p * uLand.x + ${float(0.5 / WINDOW.points)}, 0.).r + uLand.y : uLand.w;
}

float unshadowed(vec3 p) {
  if (uLand.z < .5) return 1.;
  vec2 offset = p.xz - uEye.xz;
  float far = max(length(offset), .05);
  float angle = atan(offset.x, offset.y) - uYaw;
  angle -= 6.2831853 * floor(angle / 6.2831853 + .5);
  vec2 seat = vec2(angle / ${float(FAN.halfAngle)} * .5 + .5, far / ${float(FAN.reach)} + ${float(0.5 / FAN.distances)});
  float above = (p.y - uEye.y) / far - textureLod(uHorizon, seat, 0.).r;
  return smoothstep(-.035, .02, above * min(1., far * .25));
}

vec3 inBeam(vec3 v) { return vec3(dot(v, uSide), dot(v, uUp), dot(v, uAhead)); }

bool crossCone(vec3 origin, vec3 way, out float enters, out float leaves) {
  vec3 p = inBeam(origin - uEye), v = inBeam(way);
  float k = uBeam.x * uBeam.x;
  float a = dot(v.xy, v.xy) - k * v.z * v.z;
  float b = dot(p.xy, v.xy) - k * p.z * v.z;
  float c = dot(p.xy, p.xy) - k * p.z * p.z;
  float inside = b * b - a * c;
  if (inside <= 0.) return false;
  float root = sqrt(inside), t0 = (-b - root) / a, t1 = (-b + root) / a;
  float low = min(t0, t1), high = max(t0, t1);
  if (a > 0.) {
    if (p.z + v.z * (low + high) * .5 < 0.) return false;
    enters = low;
    leaves = high;
  } else if (v.z > 0.) {
    enters = high;
    leaves = 1e4;
  } else {
    enters = -1e4;
    leaves = low;
  }
  if (abs(v.z) > 1e-4) {
    float end = (uBeam.y - p.z) / v.z;
    if (v.z > 0.) leaves = min(leaves, end);
    else enters = max(enters, end);
  } else if (p.z > uBeam.y) {
    return false;
  }
  enters = max(enters, .02);
  return leaves > enters;
}

float meetLand(vec3 origin, vec3 way, float from, float to) {
  vec3 p = origin + way * from;
  float above = p.y - heightAt(p.xz);
  if (above < 0.) return from;
  float t = from, least = (to - from) / float(STEPS * 2);
  for (int i = 0; i < STEPS * 2; i++) {
    if (t >= to) break;
    float before = t;
    t = min(to, t + max(least, above * .8));
    p = origin + way * t;
    above = p.y - heightAt(p.xz);
    if (above < 0.) {
      float low = before, high = t;
      for (int k = 0; k < 7; k++) {
        float middle = .5 * (low + high);
        vec3 q = origin + way * middle;
        if (q.y < heightAt(q.xz)) high = middle;
        else low = middle;
      }
      return high;
    }
  }
  return 1e4;
}

float strengthAlong(float z) { return (1. - smoothstep(uBeam.y * .55, uBeam.y, z)) / (1. + z * z * .010); }

float strengthAcross(float off) {
  return (.34 + .62 * smoothstep(.66, .95, off) + .30 * exp(-off * off * 9.)) * (1. - smoothstep(.965, 1., off));
}
`;

export const beamVertex = /* glsl */ `
uniform vec3 uEye, uSide, uUp, uAhead;
uniform vec4 uBeam;
varying vec3 vWorld;
void main() {
  float wide = uBeam.x * uBeam.y * 1.02;
  vWorld = uEye + (uSide * position.x + uUp * position.y) * wide + uAhead * position.z * uBeam.y;
  gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.);
}
`;

export const airFragment = /* glsl */ `
${cone}
uniform sampler2D uGrain;
uniform vec3 uDrift;
uniform float uDazzle;

float dustAt(vec3 p) {
  vec3 q = p - uDrift;
  float broad = textureLod(uGrain, q.xz * .043 + q.y * .021, 1.).r;
  float fine = textureLod(uGrain, vec2(q.x + q.z, q.y * 1.3 - q.z * .4) * .117, 1.).r;
  return .35 + 1.05 * broad * (.45 + 1.1 * fine);
}

float dither() { return fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(.06711056, .00583715)))); }

float raysOf(vec3 p) {
  float seat = p.x / max(1e-3, uBeam.x * p.z);
  float comb = .5 + .5 * cos(seat * 46.);
  return .50 + .80 * comb * comb * (.4 + 1.2 * textureLod(uGrain, vec2(seat * .31 + .07, .43), 0.).r);
}

float pulseAt(float z) {
  float wave = fract(z * .17 - uPulse);
  return wave * wave * wave * wave;
}

vec2 scatteredLight(vec3 origin, vec3 way, float from, float to) {
  float stride = (to - from) / float(STEPS);
  vec2 sum = vec2(0.);
  for (int i = 0; i < STEPS; i++) {
    vec3 world = origin + way * (from + stride * (float(i) + dither()));
    vec3 p = inBeam(world - uEye);
    float off = length(p.xy) / max(1e-3, uBeam.x * p.z);
    if (p.z <= 0. || off >= 1.) continue;
    float fromSheet = p.y / (uBeam.x * p.z) - uSweep.x;
    float body = strengthAcross(off) * (.72 + .75 * pulseAt(p.z));
    float sheet = uSweep.y * exp(-fromSheet * fromSheet * 300.) * (1. - smoothstep(.9, 1., off)) * raysOf(p);
    sum += stride * vec2(body, sheet) * strengthAlong(p.z) * dustAt(world) * unshadowed(world) * smoothstep(.15, .6, p.z) * (.8 + 7. / (.7 + p.z));
  }
  return sum;
}

float scanSheet(vec3 origin, vec3 way, float from, float to) {
  vec3 o = inBeam(origin - uEye), v = inBeam(way);
  float slope = uSweep.x * uBeam.x, facing = v.y - slope * v.z;
  if (abs(facing) < 1e-4) return 0.;
  float t = (slope * o.z - o.y) / facing;
  if (t < from || t > to) return 0.;
  vec3 p = o + v * t, world = origin + way * t;
  float off = length(p.xy) / max(1e-3, uBeam.x * p.z);
  if (p.z < .2 || off >= 1.) return 0.;
  float glancing = min(2.2, 1. / max(.12, abs(facing))) * smoothstep(.02, .22, abs(facing));
  return strengthAlong(p.z) * (1. - smoothstep(.9, 1., off)) * unshadowed(world) * (.45 + 1.1 * dustAt(world)) * glancing * raysOf(p) * uSweep.y;
}

void main() {
  vec3 way = normalize(vWorld - cameraPosition);
  float from, to;
  if (!crossCone(cameraPosition, way, from, to)) discard;
  to = min(to, meetLand(cameraPosition, way, from, to));
  if (to <= from) discard;
  vec2 light = scatteredLight(cameraPosition, way, from, to);
  float clear = uBeam.z * exp(-uHaze * from), calm = 1. - .5 * uDazzle;
  float body = .80 * calm * (1. - exp(-light.x * clear * .80));
  float sheet = .95 * calm * (1. - exp(-(light.y * .95 + scanSheet(cameraPosition, way, from, to) * .22) * clear));
  float kept = (1. - body * .96) * (1. - sheet * .8);
  vec3 colour = lampColour() * body * (1. - sheet) + mix(lampColour(), lineColour(), sheet) * sheet;
  gl_FragColor = vec4(colour, 1. - kept);
}
`;

export const patchFragment = /* glsl */ `
${cone}
void main() {
  vec3 way = normalize(vWorld - cameraPosition);
  float from, to;
  if (!crossCone(cameraPosition, way, from, to)) discard;
  float hit = meetLand(cameraPosition, way, from, to);
  if (hit > 1e3) discard;
  vec3 world = cameraPosition + way * hit, offset = world - uEye, p = inBeam(offset);
  float off = length(p.xy) / max(1e-3, uBeam.x * p.z);
  if (off >= 1.) discard;
  const float reach = .3;
  float alongX = heightAt(world.xz + vec2(reach, 0.)) - heightAt(world.xz - vec2(reach, 0.));
  float alongZ = heightAt(world.xz + vec2(0., reach)) - heightAt(world.xz - vec2(0., reach));
  vec3 normal = normalize(vec3(-alongX, 2. * reach, -alongZ));
  float facing = clamp(dot(normal, -normalize(offset)) * 1.6 + .15, 0., 1.);
  vec2 seat = p.xy / max(1e-3, uBeam.x * p.z);
  float fromLine = seat.y - uSweep.x, blur = fwidth(fromLine), soft = max(blur * 1.6, .028), whole = (1. - smoothstep(.10, .30, blur));
  float line = (exp(-fromLine * fromLine / (soft * soft)) + .45 * exp(-fromLine * fromLine * 70.)) * whole * (1. - smoothstep(.9, 1., off));
  float behind = max(0., -fromLine * uSweep.z);
  float wake = step(0., -fromLine * uSweep.z) * exp(-behind * 2.6);
  vec2 cell = seat * vec2(9., 14.), thin = max(fwidth(cell) * 1.2, vec2(.045, .065));
  vec2 near = abs(fract(cell) - .5);
  vec2 drawn = smoothstep(.5 - thin, vec2(.5), near) * (1. - smoothstep(.2, .5, thin));
  float grid = max(drawn.x, drawn.y) * (.22 + .78 * wake) * (1. - smoothstep(.93, 1., off));
  float rim = exp(-pow((off - .96) / max(.018, fwidth(off) * 1.5), 2.)) * whole;
  float falloff = .35 + .65 * strengthAlong(p.z);
  float seen = unshadowed(world + normal * .06) * uBeam.z * exp(-uHaze * hit) * falloff;
  float fill = clamp((.54 + .16 * strengthAcross(off) + .24 * wake * uSweep.y) * (.62 + .38 * facing), 0., .88) * (1. - smoothstep(.965, 1., off)) * seen;
  float marks = clamp(line * uSweep.y + .75 * grid * uSweep.y + .8 * rim, 0., 1.) * (.4 + .6 * facing) * seen;
  vec3 colour = lampColour() * fill * (1. - marks) + mix(lampColour(), lineColour(), clamp(line * uSweep.y + .35 * rim, 0., 1.)) * marks;
  gl_FragColor = vec4(colour, 1. - (1. - fill * .92) * (1. - marks * .85));
}
`;

export const flareVertex = /* glsl */ `
attribute vec4 place, shine;
varying vec2 vAt;
varying vec4 vShine;
void main() {
  vAt = position.xy;
  vShine = shine;
  vec4 seen = viewMatrix * vec4(place.xyz, 1.);
  seen.z += .25;
  seen.xy += position.xy * place.w;
  gl_Position = projectionMatrix * seen;
}
`;

export const flareFragment = /* glsl */ `
varying vec2 vAt;
varying vec4 vShine;
void main() {
  float r = length(vAt);
  if (r > 1.) discard;
  float edge = 1. - r;
  float core = .9 * exp(-r * r * 260.), halo = .30 * exp(-r * r * 22.) * edge + .10 * edge * edge * edge;
  float streak = .16 * exp(-vAt.y * vAt.y * 900.) * edge * edge;
  float shown = (core + halo + streak) * vShine.a;
  vec3 colour = mix(vShine.rgb, vec3(1.), clamp(core * 1.1, 0., 1.));
  gl_FragColor = vec4(colour * shown, shown * .5);
}
`;
