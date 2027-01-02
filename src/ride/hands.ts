import * as T from 'three';
import type { Look } from '../people/types.ts';
import { GRIP, WRIST, SLEEVE } from '../tool/shape.ts';
import type { ToolGlove } from '../tool/types.ts';
import type { CabinLight } from './light.ts';
import { BRACE, HELM, K, LADDER, SEATS } from './plan.ts';

export interface Grip {
  matrix: T.Matrix4;
  wrist: T.Vector3;
}

const down = new T.Vector3(...GRIP.low).sub(new T.Vector3(...GRIP.top)).normalize();
const middle = new T.Vector3(...GRIP.top).addScaledVector(down, 0.068);
const basis = new T.Matrix4()
  .makeBasis(new T.Vector3(1, 0, 0), down.clone().negate(), new T.Vector3(0, -down.z, down.y))
  .transpose();
basis.multiply(new T.Matrix4().makeTranslation(-middle.x, -middle.y, -middle.z));
const frame = [1, -1].map((side) => new T.Matrix4().makeScale(side, 1, 1).multiply(basis));
const wrist = new T.Vector3(...WRIST.at).addScaledVector(new T.Vector3(...WRIST.along).normalize(), -0.021);
const Y = new T.Vector3(0, 1, 0);
export function grips(): Grip[] {
  return frame.map(() => ({ matrix: new T.Matrix4(), wrist: new T.Vector3() }));
}
const m = new T.Matrix4(),
  q = new T.Matrix4();
export function atWheel(hands: Grip[], steer: number): Grip[] {
  for (const [i, hand] of hands.entries()) {
    const side = i ? -1 : 1,
      angle = side * 0.345 - steer * HELM.lock;
    m.makeRotationX(HELM.tilt).multiply(q.makeRotationZ(angle));
    hand.matrix.copy(m).multiply(q.makeTranslation(side * HELM.radius * K, 0, 0));
    hand.matrix.multiply(q.makeRotationY(0.24 * angle - 0.105 * side));
    const p = hand.matrix.elements;
    for (let j = 0; j < 3; j++) p[12 + j] += HELM.at[j] * K;
    hand.matrix.multiply(frame[i]);
    hand.wrist.copy(wrist).applyMatrix4(hand.matrix).addScaledVector(eye, -1);
  }
  return hands;
}
const eye = new T.Vector3(...SEATS[0]).multiplyScalar(K);
export function atBrace(index: number): Grip[] {
  const [x, y, z] = SEATS[index],
    hands = grips();
  const seat = new T.Vector3(x, y, z).multiplyScalar(K);
  for (const [i, hand] of hands.entries()) {
    const side = i ? -1 : 1;
    hand.matrix.makeRotationY(side * -0.24);
    hand.matrix.setPosition((x + side * BRACE.half) * K, BRACE.y * K, (z + BRACE.reach) * K);
    hand.matrix.multiply(frame[i]);
    hand.wrist.copy(wrist).applyMatrix4(hand.matrix).sub(seat);
  }
  return hands;
}
const ease = (t: number) => (t = Math.min(1, Math.max(0, t))) * t * (3 - 2 * t);
export function onRails(hands: Grip[], side: number, t: number): Grip[] {
  const { x, half, pitch } = LADDER;
  const phase = t * 5.4;
  for (const [i, hand] of hands.entries()) {
    const lead = i ? 0 : 1,
      cycle = Math.floor((phase + lead) / 2),
      f = ease(phase + lead - cycle * 2);
    const reach = Math.sin(f * Math.PI),
      level = Math.min(1.37, -1.18 + (cycle * 2 - lead + 2 * f) * pitch);
    m.makeRotationAxis(Y, (-side * Math.PI) / 2 + (i ? -1 : 1) * reach * 0.32);
    m.setPosition(side * (x + 0.16 * reach) * K, level * K, side * (i ? -1 : 1) * (half + 0.06 * reach) * K);
    hand.matrix.copy(m).multiply(frame[i]);
  }
  return hands;
}

export interface Gloves {
  group: T.Group;
  draw(parent: T.Object3D, hands: Grip[], look: Partial<Look> | null, climbing: boolean, scan?: boolean): void;
  dispose(): void;
}
export function makeGloves({ geometry, grain }: ToolGlove, light?: Pick<CabinLight, 'dress'> | null): Gloves {
  const g = new T.BufferGeometry();
  for (const [name, a] of Object.entries(geometry.attributes)) g.setAttribute(name, a);
  g.setIndex(geometry.index);
  if (geometry.boundingSphere) g.boundingSphere = geometry.boundingSphere;
  const short = g.index!.count - 6 * SLEEVE.rows * SLEEVE.columns;
  const mat = new T.MeshStandardMaterial({ roughness: 0.82 });
  const suit = new T.Color(),
    trim = new T.Color();
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { weave: grain, shell: { value: suit }, tape: { value: trim } });
    shader.vertexShader =
      'attribute vec4 tag; varying vec4 gloveTag; varying vec3 restHand;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n gloveTag=tag; restHand=position;',
      );
    shader.fragmentShader =
      'varying vec4 gloveTag; varying vec3 restHand; uniform sampler2D weave; uniform vec3 shell,tape;\n' +
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
        vec2 p = restHand.xy + restHand.z * vec2(.61, -.34);
        vec4 fleck = texture2D(weave, p * 8.);
        float rubber = smoothstep(.34, .67, gloveTag.x);
        vec3 canvas = mix(vec3(.255,.235,.195), shell, .46);
        vec3 glove = mix(canvas, vec3(.034,.031,.025), rubber);
        float sky = pow(clamp(dot(gloveTag.zw, vec2(.54,.46)),0.,1.),3.);
        diffuseColor.rgb = mix(glove,tape * .87,smoothstep(.33,.65,gloveTag.y)) *
          mix(.34,1.25,sky) * (.60 + .57 * fleck.r + .23 * fleck.g);
      `,
        )
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=.78+.19*(fleck.g-.5)-.27*rubber;')
        .replace(
          '#include <normal_fragment_maps>',
          `
        vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition);
        vec3 tx = cross(dy, normal), ty = cross(normal, dx);
        float det = dot(dx,tx), relief = (.00029 * fleck.g + .00015*fleck.b) * (1. - .6*rubber);
        normal = normalize(normal - (dFdx(relief)*tx + dFdy(relief)*ty) * sign(det)/max(abs(det),1e-9));
      `,
        );
  };
  const seal = new T.LatheGeometry(
    [
      [0.031, -0.014],
      [0.043, -0.014],
      [0.046, -0.012],
      [0.046, -0.006],
      [0.048, -0.005],
      [0.048, -0.002],
      [0.046, -0.001],
      [0.046, 0.004],
      [0.048, 0.006],
      [0.048, 0.011],
      [0.045, 0.014],
      [0.037, 0.014],
      [0.033, 0.01],
      [0.031, -0.014],
    ].map(([r, h]) => new T.Vector2(r, h)),
    36,
  );
  seal.applyQuaternion(new T.Quaternion().setFromUnitVectors(Y, new T.Vector3(...WRIST.along).normalize()));
  seal.translate(...WRIST.at);
  const band = new T.MeshStandardMaterial({ color: 0x665e51, roughness: 0.38, metalness: 0.54 });
  light?.dress(mat);
  light?.dress(band);
  const group = new T.Group();
  group.name = 'climber';
  for (const name of ['left grip', 'right grip']) {
    const hand = new T.Mesh(g, mat);
    hand.name = name;
    hand.receiveShadow = true;
    hand.matrixAutoUpdate = false;
    hand.add(new T.Mesh(seal, band));
    group.add(hand);
  }
  return {
    group,
    draw(parent: T.Object3D, hands: Grip[], look: Partial<Look> | null, climbing: boolean, scan = false) {
      if (group.parent !== parent) parent.add(group);
      g.setDrawRange(0, climbing ? g.index!.count : short);
      suit.set(look?.suit ?? '#b5ac93');
      trim.set(look?.trim ?? '#98532f');
      group.children.forEach((hand, i) => {
        hand.visible = !i || !scan;
        hand.matrix.copy(hands[i].matrix);
        hand.matrixWorldNeedsUpdate = true;
      });
    },
    dispose() {
      group.removeFromParent();
      g.dispose();
      mat.dispose();
      seal.dispose();
      band.dispose();
    },
  };
}
