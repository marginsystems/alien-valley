import * as T from 'three';
import { grain } from './grain.ts';
import { M, LAMPS } from './model.ts';
import { HULL, PANE, DOOR } from './plan.ts';
import type { World, WorldLight } from '../world/types.ts';
import type { OwnShadow } from './own.ts';

type Coat = keyof typeof M;

export interface PaintOptions {
  world: Pick<World, 'light'>;
  anisotropy?: number;
  bake: T.Texture;
  own: OwnShadow;
  marks: T.Texture;
}

export interface Looks {
  uLook: T.IUniform<T.Vector4[]>;
  uWear: T.IUniform<number[]>;
}

export interface PaintUniforms extends WorldLight, Looks {
  uGrain: T.IUniform<T.DataTexture>;
  uBake: T.IUniform<T.Texture>;
  uMarks: T.IUniform<T.Texture>;
  uAdapt: T.IUniform<number>;
  uBulb: T.IUniform<T.Vector3[]>;
  uBulbK: T.IUniform<T.Vector2>;
  uOwn: OwnShadow['map'];
  uOwnMatrix: OwnShadow['matrix'];
  uOwnTexel: OwnShadow['texel'];
  uPod: T.IUniform<T.Matrix4>;
  uReach: T.IUniform<number>;
  uLampIn: T.IUniform<T.Color>;
  uLampOut: T.IUniform<T.Color>;
  uLampMast: T.IUniform<T.Color>;
  uDoor: T.IUniform<number>;
  uDust: T.IUniform<number>;
}

export interface Paint {
  material: T.MeshStandardMaterial;
  words: T.MeshStandardMaterial;
  uniforms: PaintUniforms;
  dispose(): void;
}

const LOOKS: Record<Coat, [string, number, number, number]> = {
  hull: ['#a29b8a', 0.52, 0, 1],
  dark: ['#33363a', 0.56, 0, 0.85],
  signal: ['#9e4c22', 0.5, 0, 0.9],
  metal: ['#a8a6a2', 0.42, 1, 0],
  rod: ['#c9c9c8', 0.13, 1, 0],
  rubber: ['#212224', 0.82, 0, 0],
  liner: ['#8f948b', 0.55, 0, 0.5],
  cloth: ['#3c4038', 0.95, 0, 0],
  plastic: ['#2a2c2f', 0.5, 0, 0.25],
  tread: ['#6a6864', 0.44, 1, 0],
  nozzle: ['#7c6a5a', 0.36, 1, 0],
  lamp: ['#d9d6cc', 0.35, 0, 0],
  strap: ['#6b2e22', 0.9, 0, 0],
  olive: ['#4d5138', 0.58, 0, 0.5],
  gas: ['#5d7468', 0.45, 0, 0.8],
  cable: ['#28292b', 0.6, 0, 0],
  pad: ['#857a64', 0.95, 0, 0],
  paper: ['#cfc6ae', 0.9, 0, 0],
};
const names = (Object.keys(M) as Coat[]).sort((a, b) => M[a] - M[b]);
const v2 = (x: number, y: number) => `vec2(${x.toFixed(4)}, ${y.toFixed(4)})`;

const pars = `
uniform sampler2D uGrain, uBake; uniform highp sampler2DShadow uOwn; uniform mat4 uOwnMatrix, uPod; uniform float uOwnTexel;
uniform vec4 uLook[18]; uniform float uWear[18];
uniform vec3 sunDirection, sunColor, skyColor, groundColor, hazeColor; uniform float hazeDensity;
uniform vec3 uLampIn, uLampOut, uLampMast; uniform vec3 uBulb[2]; uniform vec2 uBulbK; uniform float uDoor, uDust, uReach, uAdapt;
varying vec3 vPod, vPodN, vLand; varying vec2 vGrainUv, vBakeUv; varying vec4 vTag; flat varying float vMat;
uniform sampler2D uMarks;
vec4 pdBake; float pdRough, pdMetal, pdShade = 1.; vec3 pdGlow = vec3(0.);
bool pdIs(int m) { return int(vMat + .5) == m; }

// The pod's own shadow, sharp to a few millimetres, drawn again only when the door has moved.
float pdOwn(vec3 at, vec3 n) {
  vec4 q = uOwnMatrix * vec4(at + n * uOwnTexel * 2.2 + sunDirection * uOwnTexel * 1.5, 1.); vec3 c = q.xyz;
  if (any(lessThan(c.xy, vec2(0.))) || any(greaterThan(c.xy, vec2(1.)))) return 1.;
  float t = 6.2832 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))), s = 0.; mat2 m = mat2(cos(t), sin(t), -sin(t), cos(t)); vec2 e = vec2(1.6 / float(textureSize(uOwn, 0).x));
  s += texture(uOwn, vec3(c.xy + m * vec2(.72, .28) * e, c.z)); s += texture(uOwn, vec3(c.xy + m * vec2(-.32, .81) * e, c.z)); s += texture(uOwn, vec3(c.xy + m * vec2(-.86, -.30) * e, c.z)); s += texture(uOwn, vec3(c.xy + m * vec2(.36, -.88) * e, c.z)); s += texture(uOwn, vec3(c.xy, c.z));
  return s / 5.;
}
float pdBox(vec2 p, vec2 h, float r) { vec2 q = abs(p) - h + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }
// How high the surface stands, in metres. Only what light can show.
float pdHeight(vec2 u) {
  vec4 a = texture(uGrain, u * 3.1), b = texture(uGrain, u * 11.); float h = 0.;
  if (pdIs(${M.tread})) { vec2 q = u * 22., k = vec2(q.x + q.y, q.x - q.y) * .7071; vec2 c = floor(k), f = fract(k) - .5; if (mod(c.x + c.y, 2.) > .5) f = f.yx; h = .0011 * smoothstep(.0, .35, 1. - length(f * vec2(2.3, 7.5))); h -= a.b * .00006; }
  else if (pdIs(${M.cloth}) || pdIs(${M.strap}) || pdIs(${M.pad})) { vec2 q = u * (pdIs(${M.strap}) ? vec2(520., 420.) : vec2(640., 640.)); float over = step(.5, fract((floor(q.x) + floor(q.y)) * .5)); vec2 f = fract(q) - .5; h = .00022 * mix(1. - 3.2 * f.x * f.x, 1. - 3.2 * f.y * f.y, over) + a.r * .004; }
  else if (pdIs(${M.rubber})) h = b.g * .00010 + a.a * .0001;
  else if (pdIs(${M.metal}) || pdIs(${M.nozzle})) h = b.g * .00004 - a.b * .00007;
  else if (pdIs(${M.rod})) h = -a.b * .00002;
  else h = b.g * .00007 + a.r * .0009 - a.b * .00005 - a.a * .0002; // rolled sheet is never quite flat, paint has a skin
  return h;
}
// The bulbs on their cords: small lights that move when they swing. They glint on edges, frames and rubber.
vec3 pdBulb(int i, vec3 p, vec3 n, vec3 r, float sharp, float seen, inout vec3 glint) {
  vec3 b = uBulb[i] - p; float l = dot(b, b); vec3 much = uLampIn * uBulbK[i] / (l + (i == 0 ? .02 : .06)) * seen; b /= sqrt(l);
  glint += much * .5 * sharp * exp((dot(r, b) - 1.) * sharp) * step(0., dot(n, b)); return much * saturate(dot(n, b) * .8 + .2);
}
`;
const surface = `
{
  vec4 look = uLook[int(vMat + .5)]; float wear = uWear[int(vMat + .5)], edge = vTag.x, inside = step(.5, vTag.z), px = length(fwidth(vGrainUv));
  { vec2 q = vBakeUv * float(textureSize(uBake, 0).x), a = dFdx(q), b = dFdy(q); pdBake = textureLod(uBake, vBakeUv, clamp(.5 * log2(max(dot(a, a), dot(b, b))), pdIs(${M.strap}) ? 1.7 : 0., pdIs(${M.strap}) ? 2.2 : 1.5)); } /* a belt is a few points wide there */ pdBake += (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .5) / 255. * step(.004, pdBake); /* no steps in soft shade */ pdBake *= pdBake * pdBake; if (pdIs(${M.rod}) && inside < .5) pdBake.rg = max(pdBake.rg, vec2(.34, .30)); // rods slide out of their sleeves
  vec4 g1 = texture(uGrain, vGrainUv * 1.3), g2 = texture(uGrain, vGrainUv * 5.7 + .31), g3 = texture(uGrain, vGrainUv * 19.); vec3 up = vPodN;
  vec3 c = look.rgb * (.86 + .28 * vTag.y); pdRough = look.a; pdMetal = 0.; float ao = inside > .5 ? clamp((pdBake.r + pdBake.g + pdBake.b) * 2.2, 0., 1.) : clamp(pdBake.r + pdBake.g, 0., 1.);
  #ifdef MARKS
  { float cell = floor(vMat + .5); vec2 at = vec2(clamp(vTag.x, .004, .996) * .5 + .5 * mod(cell, 2.), 1. - (floor(cell * .5) + 1. - clamp(vTag.y, .02, .98)) / 16.); vec4 ink = texture(uMarks, at); vec2 q = vPod.xy * 1.3 + vPod.zy;
    vec4 w1 = texture(uGrain, q * 1.7), w2 = texture(uGrain, q * 7.); float gone = smoothstep(.36, .30, .55 * w1.r + .45 * w2.g) + .8 * smoothstep(.5, .9, w1.b); c = ink.rgb / max(ink.a, .01); c *= c; pdRough = .6; diffuseColor.a = ink.a * (1. - clamp(gone, 0., 1.) * .85) * .93; if (diffuseColor.a < .01) discard; }
  #else
  if (pdIs(${M.metal}) || pdIs(${M.rod}) || pdIs(${M.tread}) || pdIs(${M.nozzle})) {
    pdMetal = 1.; pdRough += .16 * (g1.r - .5) + .12 * (g2.g - .5) + .18 * g1.b; c *= .82 + .3 * g1.r;
    float dull = smoothstep(.45, .8, g2.r + .25 * (1. - ao)) * (pdIs(${M.rod}) ? .0 : .5); c = mix(c, c * vec3(.62, .55, .47), dull); pdRough = mix(pdRough, .75, dull); pdMetal -= .45 * dull;
    if (pdIs(${M.tread})) { pdRough += .1; pdMetal -= .25 * g1.r; }
    if (pdIs(${M.nozzle})) c = mix(c, mix(vec3(.30, .20, .13), vec3(.16, .15, .19), smoothstep(.3, .7, g1.r)), .55);
  } else if (wear > 0.) {
    // Paint: slightly uneven, chalked by the sun, streaked by what ran down.
    c *= .93 + .14 * g1.r; float chalk = smoothstep(.35, .9, g1.r) * (1. - inside); c = mix(c, c * 1.05 + .012, chalk * .5); pdRough += .14 * (g1.r - .4) + .10 * (g2.g - .5);
    float run = texture(uGrain, vec2(dot(vPod.xz, vec2(1.9, 1.7)) + .2, vPod.y * .13)).g * smoothstep(.35, .8, texture(uGrain, vPod.xz * .9 + vPod.y * .15).r); c *= 1. - .20 * run * (1. - abs(up.y)) * (1. - .7 * inside);
    // A band of signal paint, bleached by the sun: seen from afar it is not a rock.
    if (inside < .5 && pdIs(${M.hull})) { float band = smoothstep(.004, .0, abs(vPod.y - 2.575) - .075); c = mix(c, mix(vec3(.42, .115, .035), vec3(.50, .24, .13), .35 + .5 * g1.r) * (.85 + .3 * g2.g), band * .94); }
    // Below each joint the rain and the dust of years have left a stain.
    if (inside < .5 && pdIs(${M.hull})) { float s1 = vPod.y < 1.72 ? 1.72 : vPod.y < 2.4 ? 2.4 : 2.9, below = s1 - vPod.y, stain = smoothstep(.55, .0, below + .30 * (texture(uGrain, vec2(dot(vPod.xz, vec2(1.1, 1.3)), .37)).g)) * (1. - abs(up.y)); c = mix(c, c * vec3(.66, .58, .48), stain * (.25 + .75 * run) * .85); }
    // Bare places: along the edges, in deep scratches, where something knocked.
    float hard = edge * 1.12 + .07 + .20 * inside + .62 * (g2.r - .5) + .34 * (g3.g - .5) + .45 * (g1.r - .5), much = wear * (inside > .5 ? (pdIs(${M.dark}) ? .02 : .19) : .40);
    float chip = 1. - smoothstep(much - .05, much + .03, hard), prime = 1. - smoothstep(much + .04, much + .13, hard);
    float knock = smoothstep(.55, .9, g1.a) * smoothstep(.70, .78, g2.r) * wear * (1. - .8 * inside), line = smoothstep(.42, .8, texture(uGrain, vGrainUv * 1.9 + .6).b) * smoothstep(.38, .75, g1.r) * wear; chip = max(chip, max(knock, line * .8)) * (1. - .8 * smoothstep(.010, .035, px)); prime = max(prime, max(smoothstep(.2, .6, g1.a) * smoothstep(.68, .76, g2.r) * (1. - .8 * inside), line * (1. - .6 * inside)));
    // Rubbed: paler and smoother before it goes.
    c = mix(c, c * 1.16 + .015, (1. - smoothstep(.0, .75, edge + .4 * (g2.r - .5))) * .45); pdRough -= .06 * (1. - edge);
    c = mix(c, vec3(.33, .30, .24), prime * .75); vec3 bare = vec3(.50, .48, .45) * (.75 + .4 * g3.g); c = mix(c, bare, chip); pdMetal = chip * .9; pdRough = mix(pdRough, .42 + .2 * g3.g, chip);
    c *= 1. - .35 * line * (1. - chip);
  } else if (pdIs(${M.rubber}) || pdIs(${M.cable})) { c *= .8 + .5 * g1.r; pdRough += .1 * (g2.g - .5); c = mix(c, vec3(.13, .115, .10), smoothstep(.4, .9, g2.r) * .35); }
  else if (pdIs(${M.cloth}) || pdIs(${M.strap}) || pdIs(${M.pad})) { c *= .72 + .5 * g1.r; c = mix(c, pdIs(${M.pad}) ? c * .55 : c * 1.5 + .02, smoothstep(.5, .0, edge) * .5); if (pdIs(${M.pad})) { c = mix(c, vec3(.13, .085, .05), .55 * smoothstep(.45, .85, g1.r * .6 + g2.r * .5) * smoothstep(2.9, 1.6, vPod.y)); c *= .93 + .12 * g3.g; } }
  #endif
  // A grating for a floor: bars over a dark hollow, seen from any side. Outside the ramp is chequered plate.
  if (pdIs(${M.tread}) && inside > .5 && up.y > .8) { vec3 v = normalize((uPod * vec4(cameraPosition, 1.)).xyz - vPod); vec2 q = vPod.xz / vec2(.036, .112); float soft = length(fwidth(q)) * .7 + .02; vec2 e = abs(fract(q) - .5) - .5 + vec2(.15, .055), below = abs(fract((vPod.xz - v.xz / max(v.y, .15) * .024) / vec2(.036, .112)) - .5) - .5 + vec2(.15, .055); float bar = max(smoothstep(-soft, soft, e.x), smoothstep(-soft * .4, soft * .4, e.y)), wall = max(smoothstep(-.02, .03, below.x), smoothstep(-.01, .015, below.y)); float far = smoothstep(.25, 1.1, soft); vec3 hollow = mix(vec3(.045, .030, .020), c * .30, wall); float open = 1. - bar; open = mix(open, .62, far); c = mix(c * .9, hollow, open); pdMetal *= 1. - open; pdRough = mix(pdRough, 1., open); }
  // Soot over the engines and around the little nozzles on the roof; the sun has bleached what faces the sky.
  if (inside < .5) { vec2 n = abs(vPod.xz) - vec2(.98, .56); float soot = smoothstep(.62, .12, length(n) + .25 * (g1.r - .5)) * smoothstep(1.02, .55, vPod.y + .22 * (g2.r - .5)); vec2 r = abs(vPod.xz) - vec2(1.10, 1.0); soot = max(soot, .75 * smoothstep(.34, .06, length(vec3(r, vPod.y - 3.08)) + .12 * (g2.r - .5))); c = mix(c, vec3(.020, .018, .017) * (.7 + .6 * g2.g), soot * .82); pdRough = mix(pdRough, .92, soot); pdMetal *= 1. - soot * .8; c = mix(c, vec3(dot(c, vec3(.3, .55, .15))) * 1.18 + .03, .38 * smoothstep(.2, 1., up.y) * (1. - pdMetal) * (.6 + .6 * g1.r) * (pdIs(${M.lamp}) ? 0. : 1.)); }
  // Dust: on whatever looks up, in corners, thrown up from the ground, blown in at the door.
  float low = 1. - smoothstep(.1, 1.5, vPod.y + .5 * (g1.r - .5)), lies = smoothstep(.35, .95, up.y), corner = 1. - smoothstep(.12, .62, ao), thin = .55 * g2.r + .45 * g1.r; if (pdIs(${M.tread}) && inside < .5) thin = mix(.5, thin, .45); // a plate full of steps is dusty all over
  float d = inside > .5 ? lies * (.24 + .5 * smoothstep(1.7, .9, vPod.y) * smoothstep(-.6, 1.3, vPod.z)) + .30 * corner * smoothstep(1.5, .8, vPod.y) : lies * .62 + .75 * low * (.45 + .55 * thin) + .42 * corner + .10 + (pdIs(${M.hull}) ? .26 * smoothstep(.30, .04, edge) * thin : 0.);
  d = clamp((d + uDust * .25 * (1. - inside)) * (.35 + 1.25 * thin) - .06, 0., .93); if (pdIs(${M.rod})) d *= .15; if (pdIs(${M.tread}) && inside > .5) d *= .45; if (pdIs(${M.tread})) { float walked = smoothstep(.62, .08, abs(vPod.x) + .35 * (g1.r - .5)) * smoothstep(-.9, -.2, vPod.z); d *= 1. - .72 * walked; pdRough -= .10 * walked * (1. - d); } if (pdIs(${M.lamp})) d *= .5;
  vec3 soil = mix(vec3(.27, .155, .083), vec3(.38, .245, .145), g2.r); c = mix(c, soil, d * .82); pdRough = mix(pdRough, .96, d); pdMetal *= 1. - d;
  if (pdIs(${M.lamp})) { pdGlow = (vTag.y < .15 ? uLampIn : vTag.y < .5 ? uLampOut : uLampMast);
    if (vTag.y < .15 && vPod.y > 2.9) { // Two tubes behind a ribbed pane with dust on it.
      vec2 q = vPod.xz - ${v2(LAMPS.ceiling.x, LAMPS.ceiling.z)}; float rib = .5 + .5 * cos(q.x * 6.2832 / .009), t1 = exp(-pow((abs(q.y) - .052) / .021, 2.)), ends = smoothstep(.325, .27, abs(q.x)), dirt = .55 + .45 * smoothstep(.75, .4, g1.r * .5 + g2.r * .5);
      pdGlow *= (.012 + .050 * t1 * ends) * mix(1., .75 + .5 * rib, 1. - smoothstep(.002, .006, px)) * dirt * mix(.45, 1., smoothstep(.0, .03, .10 - abs(q.y))); }
  }
  if (pdIs(${M.lamp}) && inside > .5 && vTag.y < .15 && vPod.y < 2.9) { float full = abs(dot(normalize(vPodN), normalize((uPod * vec4(cameraPosition, 1.)).xyz - vPod))); pdGlow *= mix(.006, .12, pow(full, 5.)) * mix(vec3(1., .66, .34), vec3(1.), full * full); } // a frosted bulb: hot in the middle, warm at its rim
  diffuseColor.rgb = c;
}
`;
const lights = `
{
  vec3 p = vPod, n = normalize((uPod * vec4(transformNormalByInverseViewMatrix(normal, viewMatrix), 0.)).xyz), wn = transformNormalByInverseViewMatrix(normal, viewMatrix), wv = transformDirectionByInverseViewMatrix(geometryViewDir, viewMatrix), wr = reflect(-wv, wn), r = (uPod * vec4(wr, 0.)).xyz; float rough = material.roughness, sharp = min(2. / max(rough * rough * rough * rough, .002), 90.);
  if (vTag.z < .5) {
    float ao = clamp(pdBake.r + pdBake.g, 0., 1.); iblIrradiance += getIBLIrradiance(geometryNormal) * ao + PI * uLampOut * pdBake.b;
    float dotNV = saturate(dot(geometryNormal, geometryViewDir)); radiance += getIBLRadiance(geometryViewDir, geometryNormal, rough) * computeSpecularOcclusion(dotNV, ao, rough);
    // The deep sides of the window belong to the hull, but behind the pane the cabin lights them.
    float reveal = smoothstep(-1.335, -1.31, p.z) * step(p.z, -1.1) * step(abs(p.x), .95) * step(1.69, p.y) * step(p.y, 2.85); if (reveal > 0.) { vec3 glint = vec3(0.); iblIrradiance += PI * (pdBulb(1, p, n, r, sharp, reveal, glint) + uLampIn * .002 * reveal * (1.2 + n.y)); radiance += glint; }
  } else {
    // What is seen through the openings: half ground, half far land and sky.
    vec3 through = groundColor * .50 + mix(skyColor, hazeColor, .55) * .55; float gap = smoothstep(0., .75, uDoor);
    // Sun that falls in lights the floor and that lights the room.
    vec3 s = (uPod * vec4(sunDirection, 0.)).xyz; float falls = max(s.z, 0.) * gap * ${(2 * DOOR.half * (DOOR.high - DOOR.low)).toFixed(3)} + max(-s.z, 0.) * ${(2 * PANE.half * (PANE.high - PANE.low)).toFixed(3)} * .8; vec3 floorGlow = sunColor * falls * .30 / PI / 5.;
    vec3 E = uAdapt * through * (pdBake.r * .88 + pdBake.g * gap) + uLampIn * pdBake.b + uAdapt * .6 * floorGlow * pdBake.a;
    float ajar = vTag.z < .9 ? gap : 0.; E = mix(E, getIBLIrradiance(geometryNormal) / PI * .8, ajar); iblIrradiance += PI * E; // the door's own inner side turns outdoors
    vec3 glint = vec3(0.); float seesIt = min(1., 5. * (pdBake.r + pdBake.b + pdBake.g) + .25); E += pdBulb(0, p, n, r, sharp, seesIt, glint) + pdBulb(1, p, n, r, sharp, max(seesIt, smoothstep(-.85, -1.05, p.z) * smoothstep(1.55, 1.75, p.y)), glint);
    // Mirrors: window, doorway and lamp where the reflected ray meets them, the dim room elsewhere.
    vec3 seen = E * .55 + .15 * uLampIn * pdBake.b + glint; float far;
    #if defined(USE_ENVMAP) && defined(ENVMAP_TYPE_PMREM)
      vec3 out1 = textureLod(envMap, envMapRotation * normalize(wr), roughnessToMip(rough)).rgb * envMapIntensity;
    #else
      vec3 out1 = through;
    #endif
    float spread = rough * rough * 1.1 + .01;
    if (r.z < -.02) { far = max(0., (-${HULL.deep.toFixed(3)} - p.z) / r.z); vec2 h = p.xy + r.xy * far - ${v2(0, (PANE.low + PANE.high) / 2)}; float w = spread * far + .008; seen = mix(seen, out1, smoothstep(w, -w, pdBox(h, ${v2(PANE.half, (PANE.high - PANE.low) / 2)}, .16)) * min(1., .5 / w)); }
    if (r.z > .02) { far = max(0., (${HULL.deep.toFixed(3)} - p.z) / r.z); vec2 h = p.xy + r.xy * far - ${v2(0, (DOOR.low + DOOR.high) / 2)}; float w = spread * far + .008; seen = mix(seen, out1, gap * smoothstep(w, -w, pdBox(h, ${v2(DOOR.half, (DOOR.high - DOOR.low) / 2)}, .13)) * min(1., .5 / w)); }
    if (r.y > .02) { far = max(0., (${LAMPS.ceiling.y.toFixed(3)} - p.y) / r.y); vec2 h = p.xz + r.xz * far - ${v2(LAMPS.ceiling.x, LAMPS.ceiling.z)}; float w = spread * far + .006; seen += uLampIn * smoothstep(w, -w, pdBox(h, ${v2(LAMPS.ceiling.w / 2, LAMPS.ceiling.d / 2)}, .02)) * min(1., .06 / w); }
    seen = mix(seen, getIBLRadiance(geometryViewDir, geometryNormal, rough), ajar);
    radiance += seen * smoothstep(0., .06, dot(E, vec3(.4)) * 2. + pdBake.b);
  }
}
`;
const haze = `
#ifndef USE_FOG
  gl_FragColor.rgb = mix(gl_FragColor.rgb, hazeColor, 1. - exp(-hazeDensity * length(vViewPosition)));
#endif
`;
export function splitShadow(fragment: string, chunk: typeof T.ShaderChunk): string {
  const begin = chunk.lights_fragment_begin.replace(
      /directLight\.color \*= (\( directLight\.visible && receiveShadow \) \? .* : 1\.0;)/g,
      'pdShade = $1 directLight.color *= pdShade * pdSun;',
    ),
    at = 'vSunShadowWorldPosition.xyz +';
  if (!begin.includes('pdShade = (') || !chunk.shadowmap_pars_fragment.includes(at))
    throw new Error('This Three.js lights in another way, look at splitShadow');
  return fragment
    .replace(
      '#include <shadowmap_pars_fragment>',
      chunk.shadowmap_pars_fragment.replaceAll(at, `${at} sunDirection * uReach +`),
    )
    .replace(
      '#include <lights_fragment_begin>',
      'float pdSun = pdOwn(vLand, transformNormalByInverseViewMatrix(nonPerturbedNormal, viewMatrix));\n' + begin,
    );
}

export function looks(): Looks {
  const C = new T.Color();
  return {
    uLook: {
      value: names.map((n) => {
        C.set(LOOKS[n][0]);
        return new T.Vector4(C.r, C.g, C.b, LOOKS[n][1]);
      }),
    },
    uWear: { value: names.map((n) => LOOKS[n][3]) },
  };
}
export function createPaint({ world, anisotropy = 8, bake, own, marks }: PaintOptions): Paint {
  const light = world.light,
    given = <K extends keyof WorldLight>(n: K, v: WorldLight[K]['value']) =>
      light[n] ?? ({ value: v } as WorldLight[K]);
  const uniforms: PaintUniforms = {
    sunDirection: given('sunDirection', new T.Vector3(0, 1, 0)),
    sunColor: given('sunColor', new T.Color(3, 3, 3)),
    skyColor: given('skyColor', new T.Color(0.4, 0.5, 0.6)),
    groundColor: given('groundColor', new T.Color(0.3, 0.2, 0.1)),
    hazeColor: given('hazeColor', new T.Color(0.7, 0.7, 0.7)),
    hazeDensity: given('hazeDensity', 0),
    uGrain: { value: grain(anisotropy) },
    uBake: { value: bake },
    uMarks: { value: marks },
    uAdapt: { value: 7 },
    uBulb: { value: [new T.Vector3(1, 2.6, 0.6), new T.Vector3(0.37, 2.66, -1.05)] },
    uBulbK: { value: new T.Vector2(0.0042, 0.0016) },
    uOwn: own.map,
    uOwnMatrix: own.matrix,
    uOwnTexel: own.texel,
    uPod: { value: new T.Matrix4() },
    uReach: { value: 5.5 },
    ...looks(),
    uLampIn: { value: new T.Color() },
    uLampOut: { value: new T.Color() },
    uLampMast: { value: new T.Color() },
    uDoor: { value: 0 },
    uDust: { value: 0 },
  };
  const material = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5, metalness: 0 });
  material.name = 'pod';
  material.shadowSide = T.DoubleSide;
  material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
      attribute vec2 bakeUv; attribute vec4 tag; uniform mat4 uPod; varying vec3 vPod, vPodN, vLand; varying vec2 vGrainUv, vBakeUv; varying vec4 vTag; flat varying float vMat;`,
      )
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
      vMat = tag.x * 255.; vTag = vec4(tag.yzw, 0.); vGrainUv = uv; vBakeUv = bakeUv; vLand = (modelMatrix * vec4(transformed, 1.)).xyz; vPod = (uPod * vec4(vLand, 1.)).xyz; vPodN = (uPod * modelMatrix * vec4(normal, 0.)).xyz;`,
      );
    s.fragmentShader = splitShadow(s.fragmentShader, T.ShaderChunk)
      .replace('#include <common>', '#include <common>\n' + pars)
      .replace('#include <color_fragment>', surface)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(pdRough, .05, 1.);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = clamp(pdMetal, 0., 1.);')
      .replace(
        '#include <normal_fragment_maps>',
        `{ float near = 1. - smoothstep(.0012, .006, length(fwidth(vGrainUv))); if (near > 0.) { vec2 dx = dFdx(vGrainUv), dy = dFdy(vGrainUv); float h = pdHeight(vGrainUv); vec2 d = vec2(pdHeight(vGrainUv + dx) - h, pdHeight(vGrainUv + dy) - h) * near; vec3 sx = dFdx(vLand), sy = dFdy(vLand), wn = transformNormalByInverseViewMatrix(normal, viewMatrix), r1 = cross(sy, wn), r2 = cross(wn, sx); float det = dot(sx, r1); normal = normalize((viewMatrix * vec4(normalize(abs(det) * wn - sign(det) * (d.x * r1 + d.y * r2)), 0.)).xyz); } }`,
      )
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += pdGlow;')
      .replace('#include <lights_fragment_maps>', lights)
      .replace('#include <opaque_fragment>', '#include <opaque_fragment>\n' + haze);
  };
  material.customProgramCacheKey = () => 'pod paint';
  const words = material.clone();
  words.name = 'pod words';
  words.onBeforeCompile = material.onBeforeCompile;
  words.customProgramCacheKey = () => 'pod words';
  words.defines = { ...words.defines, MARKS: 1 };
  words.transparent = true;
  words.depthWrite = false;
  words.polygonOffset = true;
  words.polygonOffsetFactor = -2;
  words.polygonOffsetUnits = -4;
  return {
    material,
    words,
    uniforms,
    dispose() {
      material.dispose();
      words.dispose();
    },
  };
}
