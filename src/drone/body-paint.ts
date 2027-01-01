import * as T from 'three';
import * as shader from './body-shader.ts';
import { grain } from '../pod/grain.ts';

export interface WorldLight {
  sunDirection: T.IUniform<T.Vector3>;
  hazeColor?: T.IUniform<T.Color>;
  hazeDensity?: T.IUniform<number>;
}

export interface BodyLook {
  uEye: T.IUniform<T.Vector4>;
  uGive: T.IUniform<number>;
  uWear: T.IUniform<number>;
}

type Swap = readonly [chunk: string, replacement: string];

const VERTEX_SWAPS: readonly Swap[] = [
  ['#include <common>', shader.vertexDeclarations],
  ['#include <skinbase_vertex>', 'mat4 boneX = getBoneMatrix(skinIndex.x);'],
  ['#include <skinnormal_vertex>', 'vPartN = objectNormal; objectNormal = normalize(mat3(boneX) * objectNormal);'],
  ['#include <skinning_vertex>', 'transformed = (boneX * vec4(transformed, 1.)).xyz;'],
  ['#include <project_vertex>', shader.vertexOutputs],
];

const FRAGMENT_SWAPS: readonly Swap[] = [
  ['#include <common>', `#include <common>\n${shader.declarations}`],
  ['#include <color_fragment>', shader.surface],
  ['#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(wdRough, .05, 1.);'],
  ['#include <metalnessmap_fragment>', 'float metalnessFactor = clamp(wdMetal, 0., 1.);'],
  ['#include <normal_fragment_maps>', shader.relief],
  ['#include <emissivemap_fragment>', 'totalEmissiveRadiance += wdGlow;'],
  ['#include <aomap_fragment>', shader.shelter],
  ['#include <opaque_fragment>', `#include <opaque_fragment>\n${shader.distantHaze}`],
];

function swapChunks(source: string, swaps: readonly Swap[]): string {
  return swaps.reduce((text, [chunk, replacement]) => {
    if (!text.includes(chunk))
      throw new Error(`This Three.js has no ${chunk}, so src/drone/body-paint.ts has to change`);
    return text.replace(chunk, () => replacement);
  }, source);
}

export class BodyPaint {
  declare private readonly shared: Record<string, T.IUniform>;

  constructor(light: WorldLight, anisotropy: number) {
    this.shared = {
      sunDirection: light.sunDirection,
      hazeColor: light.hazeColor ?? { value: new T.Color(0.7, 0.7, 0.7) },
      hazeDensity: light.hazeDensity ?? { value: 0 },
      uGrain: { value: grain(anisotropy) },
      uDust: { value: 0 },
    };
  }

  material(wear: number): { material: T.MeshStandardMaterial; look: BodyLook } {
    const material = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5, metalness: 0 });
    const look: BodyLook = {
      uEye: { value: new T.Vector4(0, 0, 0.3, 0) },
      uGive: { value: 0.4 },
      uWear: { value: wear },
    };
    material.name = 'warden';
    material.shadowSide = T.FrontSide;
    material.onBeforeCompile = (program) => {
      Object.assign(program.uniforms, this.shared, look);
      program.vertexShader = swapChunks(program.vertexShader, VERTEX_SWAPS);
      program.fragmentShader = swapChunks(program.fragmentShader, FRAGMENT_SWAPS);
    };
    material.customProgramCacheKey = () => 'warden';
    return { material, look };
  }
}
