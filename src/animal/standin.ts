import * as T from 'three';
import { rough, type RoughGround } from './rough.ts';
import type { PlainSkin, SkinOptions } from '../skin/types.ts';
import type { WorldLight, WorldOptions } from '../world/types.ts';

export interface PlainWorld {
  ground: RoughGround;
  sun: { direction: T.Vector3; light: T.DirectionalLight };
  light: Partial<WorldLight>;
  step(): void;
  dispose(): void;
  update(dt: number, camera: T.Camera, focus: T.Vector3, radius: number): void;
}

export async function createWorld({
  scene,
  renderer,
  strength = 1,
}: Pick<WorldOptions, 'scene' | 'renderer'> & { strength?: number }): Promise<PlainWorld> {
  const ground = rough(strength);
  ground.half = 80;
  ground.starts = [{ x: 0, z: 0, heading: 0.6 }];
  const n = 560,
    s = 90,
    g = new T.PlaneGeometry(s, s, n, n);
  g.rotateX(-Math.PI / 2);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setY(i, ground.height(p.getX(i), p.getZ(i)));
  g.computeVertexNormals();
  const m = new T.Mesh(g, new T.MeshStandardMaterial({ color: 0x9a7d5c, roughness: 1 }));
  m.receiveShadow = true;
  scene.add(m);
  scene.background = new T.Color(0xb9c6cf);
  scene.fog = new T.Fog(0xb9c6cf, 30, 110);
  scene.add(new T.HemisphereLight(0xbcd0e6, 0x8a6a48, 1.5));
  const sun = new T.DirectionalLight(0xffe2b8, 4.2),
    direction = new T.Vector3(0.75, 0.52, 0.4).normalize();
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.02;
  scene.add(sun, sun.target);
  renderer.toneMapping = T.AgXToneMapping;
  renderer.toneMappingExposure = 1.25;
  return {
    ground,
    sun: { direction, light: sun },
    light: {},
    step() {},
    dispose() {},
    update(dt: number, camera: T.Camera, focus: T.Vector3, radius: number) {
      sun.target.position.copy(focus);
      sun.position.copy(focus).addScaledVector(direction, radius * 4);
      const c = sun.shadow.camera;
      c.left = c.bottom = -radius * 1.5;
      c.right = c.top = radius * 1.5;
      c.near = 0.1;
      c.far = radius * 9;
      c.updateProjectionMatrix();
    },
  };
}
export function createSkin({ plan }: Pick<SkinOptions, 'plan'>): PlainSkin {
  const s = plan.skin,
    material = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.72 }),
    uniforms = {
      cBase: { value: new T.Color(s.base) },
      cBack: { value: new T.Color(s.back) },
      cBelly: { value: new T.Color(s.belly) },
      cHorn: { value: new T.Color(s.horn) },
    };
  material.onBeforeCompile = (o) => {
    Object.assign(o.uniforms, uniforms);
    o.vertexShader =
      'attribute vec4 tone, part; varying vec4 vTone, vPart;\n' +
      o.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvTone = tone; vPart = part;');
    o.fragmentShader =
      'varying vec4 vTone, vPart; uniform vec3 cBase, cBack, cBelly, cHorn;\n' +
      o.fragmentShader
        .replace(
          '#include <color_fragment>',
          'vec3 c = mix(cBelly, cBase, smoothstep(.12, .5, vTone.y)); c = mix(c, cBack, smoothstep(.55, .95, vTone.y)); c *= mix(1., .7, vTone.z); c = mix(c, cHorn, vPart.x); diffuseColor.rgb = c;',
        )
        .replace(
          '#include <aomap_fragment>',
          'reflectedLight.indirectDiffuse *= vTone.x; reflectedLight.indirectSpecular *= vTone.x;',
        );
  };
  return {
    material,
    eye: new T.MeshPhysicalMaterial({ color: 0x140c06, roughness: 0.08, clearcoat: 1 }),
    update() {},
    dispose() {
      material.dispose();
    },
  };
}
