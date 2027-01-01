import * as T from 'three';
import { LAND, NOISE } from '../world/glsl.ts';
import { SOIL } from '../world/terrain.ts';
import type { Uniforms } from '../world/types.ts';
import { COMMON } from './glsl.ts';
import type { HeatUniforms } from './types.ts';

const HEAD = `
#include <common>
${COMMON}
uniform vec3 uSun; uniform vec4 uWarmAt[4]; uniform float uWarmth[4];
varying vec3 hView, hNormal, hRest;
void give(float cold, float hot, float glow, vec3 world) {
  for (int i = 0; i < 4; i++) if (uWarmth[i] > 0.) { vec3 d = world - uWarmAt[i].xyz; hot = max(hot, uWarmth[i] * exp(-dot(d, d) / (uWarmAt[i].w * uWarmAt[i].w))); }
  throughAir(cold, hot, world); gl_FragColor = vec4(cold, hot, glow, 1.);
}
`;
const TRAIL = `
uniform sampler2D uTrail; uniform vec3 uTrailAt;
float trail(vec2 p) { vec2 q = (p - uTrailAt.xy) * uTrailAt.z, e = 1. - smoothstep(.42, .5, abs(q)); return uTrailAt.z > 0. && e.x * e.y > 0. ? texture(uTrail, q + .5).r * e.x * e.y : 0.; }
`;

const GROUND = `${HEAD}${NOISE}${LAND}${SOIL}${TRAIL}
varying vec3 vWorld;
void main() {
  vec2 p = vWorld.xz, px = dFdx(p), py = dFdy(p); float wide = max(length(px), length(py)), away = distance(vWorld, cameraPosition);
  Land land = landAt(p, px, py);
  float loose = land.cover.r + (noise1(p * 2.7) - .5) * .3, sandy = smoothstep(.25, .75, loose);
  vec3 t = textureGrad(uGroundRelief, vec3(mat2(.921, -.389, .389, .921) * p / 2.48, 0.), px / 2.48, py / 2.48).rgb, s = textureGrad(uGroundRelief, vec3(p.yx / 2.9 + .3, 1.), px.yx / 2.9, py.yx / 2.9).rgb;
  t = mix(t, s, sandy); vec2 slope = (t.xy * 2. - 1.) * vec2(1., -1.);
  float mid = scanHigh(p + 7. * noise1(p * .021), px, py, 31., 0.) - .5, big = scanHigh(p.yx + 60. * noise1(p * .003), px.yx, py.yx, 270., 1.) - .5;
  float bare = land.cover.g; vec3 n = land.normal;
  // Bare rock: its sheets hold the day's warmth each in its own way, so cliffs show their layers.
  float sheets = 0., grain = t.b - .5; vec3 lean = vec3(slope.x, 0., slope.y) * .7;
  if (bare > .02) {
    float tilt = vWorld.y + .30 * dot(p, uDip), wobble = (noise1(p * .045) - .5) * 2.4 + (noise1(p * .4) - .5) * .5;
    float rows = dot(layersOfRock((tilt + wobble) / 14.), vec3(.33)) / dot(uStrataMean, vec3(.33)) - 1., far = smoothstep(60., 320., away);
    rows = mix(rows, dot(layersOfRock((tilt + wobble * 5.) / 130. + .37), vec3(.33)) / dot(uStrataMean, vec3(.33)) - 1., far * .75 + .12);
    sheets = bare * (rows * .55 + (noise1(vec2(tilt * 5.5 + wobble, dot(p, vec2(-uDip.y, uDip.x)) * .21)) - .5) * .5 * (1. - smoothstep(.05, .3, wide)));
    vec3 w = pow(abs(n), vec3(4.)); w /= w.x + w.y + w.z; float k = smoothstep(.02, .15, wide);
    vec2 a = vec2(p.y, tilt), b = vec2(p.x, tilt); vec3 ra = mix(textureGrad(uGroundRelief, vec3(a / 1.83, 2.), vec2(px.y, dFdx(tilt)) / 1.83, vec2(py.y, dFdy(tilt)) / 1.83).rgb, textureGrad(uGroundRelief, vec3(a / 13.1, 2.), vec2(px.y, dFdx(tilt)) / 13.1, vec2(py.y, dFdy(tilt)) / 13.1).rgb, k);
    vec3 rb = mix(textureGrad(uGroundRelief, vec3(b / 1.83, 2.), vec2(px.x, dFdx(tilt)) / 1.83, vec2(py.x, dFdy(tilt)) / 1.83).rgb, textureGrad(uGroundRelief, vec3(b / 13.1, 2.), vec2(px.x, dFdx(tilt)) / 13.1, vec2(py.x, dFdy(tilt)) / 13.1).rgb, k);
    float side = clamp(w.x + w.z, 0., 1.) * smoothstep(.05, .5, bare); vec3 r = (ra * w.x + rb * w.z) / max(w.x + w.z, .001);
    grain = mix(grain, r.b - .5, side); lean = mix(lean, w.x * vec3(0., -(r.y * 2. - 1.), r.x * 2. - 1.) + w.z * vec3(r.x * 2. - 1., -(r.y * 2. - 1.), 0.), side);
  }
  n = normalize(n + lean * (1. - .5 * smoothstep(.01, .2, wide)));
  float lit = land.sun * (.30 + .70 * smoothstep(-.05, .75, dot(n, uSun)));
  // Open to the sky it has lost warmth; stone took more of the sun than sand; what lies low between the grains is cooler.
  float cold = .100 + .190 * lit + .022 * (1. - land.open) + .050 * bare - .014 * sandy;
  cold *= 1. + grain * mix(.95, .50, sandy) + mid * mix(.25, .60, smoothstep(.01, .12, wide)) + big * .45 + sheets;
  float step_ = trail(p);
  give(clamp(cold, .03, .5), step_, 0., vWorld);
}`;

const PLACE = `${HEAD}${NOISE}${LAND}${SOIL}
varying vec3 vWorld, vLean; varying vec2 vLit; varying float vPart;
void main() {
  if (vPart > .005) {
    float grain = fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(.06711056, .00583715)))), t = (vPart < .5 ? vPart - .01 : vPart - .51) / .48;
    if ((vPart < .5) != (grain < t)) discard;
  }
  vec2 p = vWorld.xz; vec3 dx = dFdx(vWorld), dy = dFdy(vWorld), n = normalize(vLean), w = pow(abs(n), vec3(4.)); w /= w.x + w.y + w.z;
  float wide = max(length(dx), length(dy)), k = smoothstep(.02, .15, wide), tilt = vWorld.y + .30 * dot(p, uDip), wobble = (noise1(p * .045) - .5) * 2.4 + (noise1(p * .4) - .5) * .5;
  vec3 a = mix(textureGrad(uGroundRelief, vec3(vWorld.zy / 1.83, 2.), dx.zy / 1.83, dy.zy / 1.83).rgb, textureGrad(uGroundRelief, vec3(vWorld.zy / 13.1, 2.), dx.zy / 13.1, dy.zy / 13.1).rgb, k);
  vec3 b = mix(textureGrad(uGroundRelief, vec3(vWorld.xy / 1.83, 2.), dx.xy / 1.83, dy.xy / 1.83).rgb, textureGrad(uGroundRelief, vec3(vWorld.xy / 13.1, 2.), dx.xy / 13.1, dy.xy / 13.1).rgb, k);
  float side = clamp(w.x + w.z, 0., 1.), grain = (dot(vec2(a.b, b.b), w.xz) / max(w.x + w.z, .001) - .5) * side;
  vec3 lean = w.x * vec3(0., 1. - a.y * 2., a.x * 2. - 1.) + w.z * vec3(b.x * 2. - 1., 1. - b.y * 2., 0.);
  #ifdef BONE
  float sheets = (noise1(vec2(tilt * 2.1, dot(p, vec2(.7)))) - .5) * .25, base = .172; lean *= .35; grain *= .5;
  #else
  float rows = dot(layersOfRock((tilt + wobble) / 14.), vec3(.33)) / dot(uStrataMean, vec3(.33)) - 1., base = .150;
  float sheets = rows * .55 + (noise1(vec2(tilt * 5.5 + wobble, dot(p, vec2(-uDip.y, uDip.x)) * .21)) - .5) * .5 * (1. - smoothstep(.05, .3, wide));
  #endif
  n = normalize(n + lean * (1. - .5 * smoothstep(.01, .2, wide)));
  float lit = vLit.x * (.30 + .70 * smoothstep(-.05, .75, dot(n, uSun)));
  give(clamp((base + .190 * lit + .022 * (1. - vLit.y)) * (1. + grain * .95 + sheets), .03, .5), 0., 0., vWorld);
}`;

const ROCK = `${HEAD}${NOISE}${TRAIL}
uniform highp sampler2DArray uRockColour, uRockRelief;
varying vec2 vAt; varying vec3 vWorld, vFace; varying vec4 vStone; varying float vUp, vTint, vPart;
void main() {
  if (vPart > .005) {
    float grain = fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(.06711056, .00583715)))), t = (vPart < .5 ? vPart - .01 : vPart - .51) / .48;
    if ((vPart < .5) != (grain < t)) discard;
  }
  vec3 at = vec3(vAt, vStone.x), relief = texture(uRockRelief, at).rgb, n = normalize(vFace), wx = dFdx(vWorld), wy = dFdy(vWorld); vec2 ux = dFdx(vAt), uy = dFdy(vAt);
  float light = dot(texture(uRockColour, at).rgb, vec3(.33));
  vec3 a = cross(wy, n), b = cross(n, wx), t = a * ux.x + b * uy.x, u = a * ux.y + b * uy.y; float s = inversesqrt(max(max(dot(t, t), dot(u, u)), 1e-20));
  vec3 bump = relief * 2. - 1.; bump.z = sqrt(max(0., 1. - dot(bump.xy, bump.xy))); n = normalize(t * s * bump.x - u * s * bump.y + n * bump.z);
  float sun = mix(vStone.y, vStone.z, smoothstep(.1, .6, vUp)), lit = sun * smoothstep(-.15, .85, dot(n, uSun) * .55 + dot(normalize(vFace), uSun) * .45);
  // The side that stood in the sun, dark stone more than pale; the foot is as cool as the ground.
  float cold = .118 + (.205 + .05 * fract(vTint * 3.7)) * lit * smoothstep(-.05, .4, vUp) * (1.12 - .8 * light) + .035 * (1. - n.y) * .5;
  cold *= .80 + .55 * light + .16 * (fract(vTint * 7.3) - .5) + .10 * bump.x;
  give(clamp(cold, .03, .55), trail(vWorld.xz) * (1. - smoothstep(.1, .35, vUp)), 0., vWorld);
}`;

const WATER = `${HEAD}
varying vec3 vWorld; varying vec2 vFlow; varying vec4 vState;
void main() {
  vec3 look = normalize(vWorld - cameraPosition); float fast = length(vFlow), low = pow(1. - clamp(-look.y, 0., 1.), 5.), far = distance(vWorld, cameraPosition);
  vec2 way = fast > .01 ? vFlow / fast : vec2(1., 0.), at = vec2(dot(vWorld.xz, way), dot(vWorld.xz, vec2(-way.y, way.x)));
  float threads = hum(vec3((at.x - uTick * .5 * min(fast, 1.2)) * .11, at.y * .62, .3)).r + .5 * hum(vec3((at.x - uTick * .7 * min(fast, 1.2)) * .31, at.y * 1.7, .7)).g - .75;
  float cold = .088 + .034 * (1. - smoothstep(0., .22, vState.x)) + .030 * threads * smoothstep(.02, .5, fast) / (1. + far * .03);
  give(mix(cold, .050, low * .8), 0., 0., vWorld);
}`;

const SKY = `
#include <common>
${COMMON}
varying vec3 vRay;
void main() {
  vec3 d = normalize(vRay); float up = max(d.y, 0.);
  // A clear sky is the coldest thing there is. Low down one looks through more air, and thin cloud gives a little back.
  float cold = mix(.112, .036, 1. - exp(-up * 5.5)), veil = hum(vec3(d.x / (d.y + .22), 4., d.z / (d.y + .22)) * vec3(.17, 1., .13) + vec3(uTick * .0006, 0., 0.)).r * .6 + hum(vec3(d.x / (d.y + .22), 9., d.z / (d.y + .22)) * vec3(.55, 1., .47)).b * .4;
  cold += .022 * smoothstep(.45, .85, veil) * smoothstep(.02, .2, up);
  float hot = 0.; if (uStorm.w > 0.) throughAir(cold, hot, cameraPosition + d * min(4000., (230. + 130. * hum(vec3(d.x, d.z, uTick * .004) * 1.7).r) / max(d.y, .01))); gl_FragColor = vec4(cold, 0., 0., 1.);
}`;

const THING = `${HEAD}
uniform float uWarm;
#ifdef BAKED
uniform sampler2D uBake; varying vec2 vBakeUv; flat varying float vMat;
#endif
void main() {
  vec3 world = (uCam * vec4(hView, 1.)).xyz, n = mat3(uCam) * normalize(hNormal); if (!gl_FrontFacing) n = -n;
  #ifdef FLAT
  n = normalize(cross(dFdx(world), dFdy(world)));
  #endif
  float cold = .125 + .085 * max(dot(n, uSun), 0.) + .028 * (n.y * .5 + .5), hum = texture(uHum, hRest * .9).r - .5;
  #ifdef BAKED
  vec4 b = texture(uBake, vBakeUv); b *= b * b; cold *= .62 + .55 * clamp(b.r + b.g, 0., 1.) + .16 * b.b; cold *= .88 + .24 * fract(floor(vMat + .5) * .618);
  #endif
  cold *= 1. + .16 * hum;
  // Hardly warmer than the ground is only a paler grey; colour begins with real warmth, less of it where the surface turns away.
  float own = smoothstep(.12, .30, uWarm), nv = abs(dot(normalize(hNormal), normalize(hView)));
  give(cold + .30 * uWarm * (1. - own), uWarm * own * (.92 + .45 * hum + .55 * (texture(uHum, hRest * 2.3).r - .5) + .14 * (texture(uHum, hRest * 9.).g - .5)) * mix(.50, 1.08, nv), .1 * step(.5, uWarm), world);
}`;

const PERSON = `${HEAD}
uniform float uPixel; flat varying float vStuff; flat varying mat4 vWho;
void main() {
  if (vWho[0].w < .995 && fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(.06711056, .00583715)))) >= vWho[0].w) discard;
  vec3 world = (uCam * vec4(hView, 1.)).xyz, p = hRest; int k = int(vStuff + .5); float nv = abs(dot(normalize(hNormal), normalize(hView))), glow = .22;
  float leg = 1. - smoothstep(.22, .30, abs(p.x)), t = .30 + .13 * exp(-pow((p.y - 1.30) / .20, 2.)) * leg * smoothstep(-.10, .10, p.z) + .10 * exp(-pow((p.y - .54) / .07, 2.)) + .10 * exp(-pow((p.y - .98) / .09, 2.)) * leg - .06 * smoothstep(.45, .15, p.y);
  if (k == 5) { vec2 q = (p.xy - vec2(0., 1.73)) / vec2(.085, .115); t = .56 + .34 * exp(-dot(q, q)); glow = .5; }
  else if (k == 10) t = .50; else if (k == 7) { t = .74; glow = .6; } else if (k == 8) t = .40; else if (k == 6) t = .24; else if (k != 0) t = k == 4 ? .13 : k == 3 ? .17 : .20;
  t += (k == 0 ? .22 : .10) * (texture(uHum, p * 1.3).r - .5) + .10 * (texture(uHum, p * 5.).g - .5);
  float tall = 1.8 / (length(hView) * uPixel), far = clamp((34. - tall) / 28., 0., 1.);
  give(0., max(t * mix(.62, 1.06, sqrt(nv)), far * .7), glow + (1. - glow) * far, world);
}`;

const KEEP =
  '\n{ float g = dot(gl_FragColor.rgb, vec3(.2126, .7152, .0722)); gl_FragColor = vec4(.04 + pow(clamp(g, 0., 1.), .4545) * .62, 0., 0., 1.); }\n}';

const nothing = new T.ShaderMaterial({ visible: false });
type Painted = 'ground' | 'rock' | 'place' | 'thing' | 'person';
type Kind = Painted | 'sky' | 'water' | 'keep';
interface Found extends T.Material {
  readonly isMeshStandardMaterial?: boolean;
  readonly isMeshLambertMaterial?: boolean;
  readonly isMeshPhongMaterial?: boolean;
  readonly isMeshBasicMaterial?: boolean;
  readonly isMeshToonMaterial?: boolean;
  readonly isMeshMatcapMaterial?: boolean;
  readonly isShaderMaterial?: boolean;
  readonly isPointsMaterial?: boolean;
  readonly isLineBasicMaterial?: boolean;
  readonly isSpriteMaterial?: boolean;
  uniforms?: Uniforms;
  vertexShader?: string;
}
export interface Who {
  key: string;
  own: Uniforms;
}
const LIT = (m: Found) =>
  m.isMeshStandardMaterial ||
  m.isMeshLambertMaterial ||
  m.isMeshPhongMaterial ||
  m.isMeshBasicMaterial ||
  m.isMeshToonMaterial ||
  m.isMeshMatcapMaterial;

export interface ColdOptions {
  uniforms: HeatUniforms;
  renderer: T.WebGLRenderer;
  trail: Uniforms;
}
export interface Cold {
  of(m: T.Material, who: Who | null): T.Material;
  nothing: T.Material;
  dispose(): void;
}
export function createCold({ uniforms, renderer, trail }: ColdOptions): Cold {
  const made = new Map<T.Material, Map<string, T.Material>>();
  const extra: Partial<Record<Kind, Uniforms>> = { ground: trail, rock: trail };
  function derive(m: Found, kind: Kind, own: Uniforms): T.Material {
    const u = { ...uniforms, ...extra[kind], ...own };
    if (m.isShaderMaterial) {
      if (kind === 'sky')
        return new T.ShaderMaterial({
          name: 'heat sky',
          uniforms: { ...m.uniforms, ...u },
          vertexShader: m.vertexShader,
          fragmentShader: SKY,
          depthWrite: false,
        });
      if (kind === 'water')
        return new T.ShaderMaterial({
          name: 'heat water',
          uniforms: u,
          vertexShader: ours(m.vertexShader!, 'vec3(0., 1., 0.)', '(modelViewMatrix * vec4(position, 1.)).xyz'),
          fragmentShader: WATER,
        });
      const vertexShader = ours(m.vertexShader!, 'vec3(0., 0., 1.)', '(modelViewMatrix * vec4(position, 1.)).xyz');
      return new T.ShaderMaterial({
        name: 'heat thing',
        uniforms: { ...m.uniforms, ...u },
        defines: { ...m.defines, FLAT: '' },
        side: m.side,
        vertexShader,
        fragmentShader: THING,
      });
    }
    const lib = T.ShaderLib.physical,
      key = m.customProgramCacheKey();
    if (kind === 'keep') {
      const o = m.clone();
      o.name = 'heat keep';
      o.defines = { ...m.defines };
      o.toneMapped = false;
      o.customProgramCacheKey = () => `heat keep ${key}`;
      o.onBeforeCompile = (shader) => {
        m.onBeforeCompile(shader, renderer);
        shader.fragmentShader = shader.fragmentShader.slice(0, shader.fragmentShader.lastIndexOf('}')) + KEEP;
      };
      return o;
    }
    const o = new T.ShaderMaterial({
      name: `heat ${kind}`,
      uniforms: u,
      vertexShader: lib.vertexShader,
      fragmentShader: lib.fragmentShader,
      side: m.side,
      defines: { ...m.defines },
    });
    if (m.isMeshBasicMaterial) o.defines!.FLAT = '';
    o.onBeforeCompile = (shader) => {
      m.onBeforeCompile(shader, renderer);
      const v = shader.vertexShader
        .replace('#include <shadowmap_pars_vertex>', '')
        .replace('#include <shadowmap_vertex>', '')
        .replace('#include <fog_vertex>', '')
        .replace('#include <fog_pars_vertex>', '');
      shader.vertexShader = ours(v, 'transformedNormal', 'mvPosition.xyz');
      shader.fragmentShader =
        (kind === 'thing' && shader.uniforms.uBake && /varying [^;]*vBakeUv/.test(v) && /varying float vMat/.test(v)
          ? '#define BAKED\n'
          : '') + { ground: GROUND, rock: ROCK, place: PLACE, thing: THING, person: PERSON }[kind as Painted];
    };
    o.customProgramCacheKey = () => `heat ${kind} ${key}`;
    return o;
  }
  function ours(vertex: string, normal: string, view: string) {
    const at = vertex.lastIndexOf('}'),
      open = vertex.search(/void\s+main\s*\(/);
    return `${vertex.slice(0, open)}\nvarying vec3 hView, hNormal, hRest;\n${vertex.slice(open, at)}\nhView = ${view}; hNormal = ${normal}; hRest = position.xyz;\n}`;
  }
  const kindOf = (m: T.Material): Kind =>
    m.name === 'valley ground'
      ? 'ground'
      : m.name === 'valley rocks'
        ? 'rock'
        : m.name === 'valley rock' || m.name === 'valley bones'
          ? 'place'
          : m.name === 'valley sky'
            ? 'sky'
            : m.name === 'valley water'
              ? 'water'
              : m.name === 'scanner display'
                ? 'keep'
                : m.name === 'people'
                  ? 'person'
                  : 'thing';
  const hides = (m: Found) =>
    !m.visible ||
    (m.name !== 'valley water' &&
      (m.colorWrite === false ||
        m.transparent ||
        (m.opacity ?? 1) < 0.5 ||
        m.isPointsMaterial ||
        m.isLineBasicMaterial ||
        m.isSpriteMaterial ||
        !(LIT(m) || m.isShaderMaterial)));
  function of(m: T.Material, who: Who | null): T.Material {
    if (hides(m)) return nothing;
    const kind = kindOf(m),
      key = who && kind === 'thing' ? who.key : kind;
    let mine = made.get(m);
    if (!mine) {
      made.set(m, (mine = new Map<string, T.Material>()));
      m.addEventListener('dispose', gone);
    }
    let o = mine.get(key);
    if (!o)
      mine.set(
        key,
        (o = derive(
          m,
          kind,
          who?.own ?? { uWarm: { value: m.name === 'glove' ? 0.56 : m.name === 'scanner' ? 0.1 : 0 } },
        )),
      );
    return o;
  }
  function gone({ target }: { target: T.Material }) {
    target.removeEventListener('dispose', gone);
    for (const o of made.get(target)?.values() ?? []) o.dispose();
    made.delete(target);
  }
  return {
    of,
    nothing,
    dispose() {
      for (const [m, mine] of made) {
        m.removeEventListener('dispose', gone);
        for (const o of mine.values()) o.dispose();
      }
      made.clear();
    },
  };
}
