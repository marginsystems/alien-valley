import { Vector4, type IUniform } from 'three';
import type { FacePlan } from '../animal/types.ts';
import type { Wearer } from './types.ts';

export interface FaceUniforms {
  faceFrame: IUniform<Vector4>;
  faceEye: IUniform<Vector4>;
  faceRear: IUniform<Vector4>;
  faceNose: IUniform<Vector4>;
  faceStyle: IUniform<Vector4>;
}

export interface Face {
  uniforms: FaceUniforms;
  set: (marks: FacePlan) => void;
}

export function faceUniforms(plan: Pick<Wearer, 'head' | 'form'>): Face {
  const head = plan.head,
    group =
      (
        {
          grazer: 1,
          hexer: 1,
          strider: 2,
          runner: 2,
          skink: 3,
          crawler: 3,
          crab: 4,
          strand: 4,
          giant: 5,
          flier: 6,
          sandworm: 7,
        } as Record<string, number>
      )[plan.form!] ?? 0;
  const vec = (...args: [number, number, number, number]) => ({ value: new Vector4(...args) });
  const uniforms = {
    faceFrame: vec(0, 0, 1, 0),
    faceEye: vec(0, 0, 0, 0),
    faceRear: vec(0, 0, 0, 0),
    faceNose: vec(0, 0, 0, 0),
    faceStyle: vec(group, head?.skull ?? 0.46, head?.brow ?? 0.6, head?.face === 'bill' ? 1 : 0),
  };
  function set({ frame, orbits, nose }: FacePlan) {
    uniforms.faceFrame.value.fromArray(frame);
    uniforms.faceEye.value.fromArray(orbits[0]);
    uniforms.faceRear.value.fromArray(orbits[1] ?? orbits[0]);
    uniforms.faceNose.value.set(...nose, head!.beak ? 0 : 1);
  }
  return { uniforms, set };
}

export const facePars = `
uniform vec4 faceFrame, faceEye, faceRear, faceNose, faceStyle;
`;

export const faceMarks = `
  float nosePad = 0.;
  if (faceEye.w > 0. && face > .001 && flesh > 0.) {
    vec2 h = P.yz - faceFrame.xy;
    vec3 p = vec3(abs(P.x), dot(h, faceFrame.zw), dot(h, vec2(-faceFrame.w, faceFrame.z))) / skinHead.x;
    float px = pixel / skinHead.x;
    float show = smoothstep(.001, .13, face) * (1. - smoothstep(.048, .16, px)) * flesh * (1. - vPart.z);
    vec3 q = p - faceEye.xyz, other = p - faceRear.xyz;
    float a = length(q) / faceEye.w, b = length(other) / faceRear.w;
    float orbit = min(a, b), radius = a < b ? faceEye.w : faceRear.w;
    vec3 nearest = a < b ? q : other;
    float x = p.x / skinHead.y, y = q.y / faceStyle.y, z = q.z;
    float w = .009 + px, edge = .019 * grit.r + .009 * grit.g + .014 * c.g;
    float side = smoothstep(.065, .21, x), plane = smoothstep(.015, .17, p.z) * (1. - smoothstep(.78, .94, p.z));
    float drop = y + .28 * z + edge, brow = y - .18 + .34 * z + edge;
    float hair = 1. - smoothstep(.006, .022, px);
    float ripple = hair * .015 * (high - .53 + .71 * grit.a);
    drop += ripple; brow += ripple;
    float blaze = 0., bib = 0., dark = 0., pale = 0., spot1 = 0.;
    vec3 soot = mix(skinBack * .16, vec3(.009, .006, .005), .73);
    vec3 chalk = mix(skinBelly, vec3(.74, .56, .32), .6);
    int style = int(faceStyle.x);
    if (style == 1) {
      // Kudu-like tear trough and a pale, tapering chevron across the bridge.
      float arch = p.z - (.64 - .51 * x) + edge;
      pale = 1. - smoothstep(.024 - w, .047 + w, abs(arch));
      dark = (1. - smoothstep(.073, .14 + w, abs(z + .36 * y + edge))) * side;
      bib = smoothstep(.11, .23, x) * (1. - smoothstep(.05, .12 + w, abs(drop + .32)));
      pale *= smoothstep(.02, .11, p.y);
    } else if (style == 2 || style == 6) {
      // The eye stripe forks at the temple. A bright swept brow rides above it.
      float notch = .69 * max(.0, -z - .055);
      dark = 1. - smoothstep(.11, .20 + w, abs(abs(drop) - notch) + max(z, 0.) * .38);
      dark *= side;
      pale = side * (1. - smoothstep(.019, .047 + w, abs(brow - notch * .55)));
      bib = side * (1. - smoothstep(.045, .17 + w, abs(drop + .31 + .28 * z)));
      blaze = (1. - smoothstep(.039, .10 + w, x + edge)) * smoothstep(.02, .13, p.y);
    } else if (style == 3 || style == 4) {
      // Lizards carry a broad band. On the swimmers it breaks into pale islands.
      dark = side * (1. - smoothstep(.12, .29 + w, abs(drop - .065)));
      bib = side * (1. - smoothstep(.06, .17 + w, abs(drop + .19)));
      blaze = (1. - smoothstep(.065, .14 + w, abs(x - .12 + edge))) * smoothstep(.03, .14, p.y);
      spot1 = smoothstep(.08, .26, x) * (1. - smoothstep(.095, .20 + w, abs(drop + .34)));
    } else {
      // The paired orbital plates of a giant are separated by a dark saddle.
      dark = .88 * side * (1. - smoothstep(.16, .39 + w, abs(drop)));
      pale = side * (1. - smoothstep(.015, .043 + w, abs(drop + .27 - .43 * z)));
      bib = smoothstep(.15, .34, x) * (1. - smoothstep(.033, .072 + w, abs(drop - .29)));
      spot1 = side * (1. - smoothstep(.11, .31 + w, abs(drop + .09)));
    }
    float socket = 1. - smoothstep(1.34, 2.18 + px / radius, orbit + edge * 6.);
    float stripe = smoothstep(-.48, -.29, y) * (1. - smoothstep(.26, .47, y));
    vec3 pigment = mix(skin, skinBase, .35 * plane);
    pigment = mix(pigment, skinDisplay, .91 * max(blaze, bib) * plane);
    pigment = mix(pigment, soot, .91 * max(dark * plane * stripe, socket));
    pigment = mix(pigment, chalk, .86 * pale * plane * (1. - socket));
    // Some cheeks have large ivory flecks. Use the cell distance from the
    // existing relief field to roll them around the curve of the cheek.
    if (spot1 > .0 && px < .025) {
      float scale = style == 4 ? .29 : .20;
      float cell = textureGrad(skinNoise, P / (skinHead.x * scale), dx / (skinHead.x * scale), dy / (skinHead.x * scale)).b;
      float flecks = (1. - smoothstep(.20, .32 + 3. * px, cell)) * (1. - smoothstep(.006, .025, px));
      float fade = style == 5 ? .53 + .34 * grit.g : .77 + .16 * grit.a;
      pigment = mix(pigment, chalk, fade * spot1 * flecks * plane * (1. - socket));
    }
    // A narrow rim of pigment just outside the moving lid. The waterline
    // and lash line are darker than either the rim or the iris.
    float limbus = 1. - smoothstep(.022, .087 + .74 * px / radius, abs(orbit - 1.42 + edge * 3.2));
    vec3 rim = mix(skinDisplay, chalk, .57 * smoothstep(-.3, .8, nearest.y / radius));
    pigment = mix(pigment, rim, (.53 + .24 * grit.a) * limbus * (1. - smoothstep(.085, .44, px / radius)));
    float line1 = (1. - smoothstep(1.12, 1.32 + .12 * faceStyle.z, orbit)) * side;
    pigment = mix(pigment, soot * .42, line1);
    // Around the nares, pigmented skin changes to a pebbled nose pad.
    vec3 d = p - faceNose.xyz;
    float nas = length(d * vec3(.85, 1.2, 1.));
    float pad = (1. - smoothstep(.045, .106, nas + edge * .39)) * faceNose.w;
    if (style == 1 || style == 2 || style == 5) {
      float tip1 = smoothstep(.85, .936, p.z + edge * .28 + .027 * (1. - x));
      pad = max(pad, tip1 * smoothstep(-.16, -.08, p.y) * (1. - faceStyle.w));
    }
    float lip = smoothstep(.5, .77, vPart.y) * smoothstep(.25, .48, p.z);
    float lining = max(line1, max(pad, lip));
    pigment = mix(pigment, mix(soot, skinHorn, .49) * (1. + .44 * grit.a), .91 * max(pad, lip));
    pigment *= 1. - .8 * pad * (1. - smoothstep(.036, .062, nas));
    nosePad = show * pad;
    skRough = mix(skRough, .39 + .085 * grit.g, show * lining);
    slope *= 1. - .52 * nosePad;
    if (px < .012 && lining > 0.) {
      float tile = .137 * skinHead.x;
      vec4 pores = textureGrad(skinNoise, P / tile, dx / tile, dy / tile) * 2. - 1.;
      float fine = lining * (1. - smoothstep(.003, .012, px));
      pigment *= 1. + fine * (.31 * pores.a + .26 * pores.g);
      slope += (G * pores.r + B * pores.a) * fine * show * .49;
    }
    skin = mix(skin, pigment, show);
  }
`;
