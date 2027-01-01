import * as THREE from 'three';
import { grain } from '../../pod/grain.ts';
import { splitShadow } from '../../pod/paint.ts';
import type { Mark } from './load.ts';
import { AIR, FRAGMENT_PARS, KINDS, LIGHTING, SURFACE, VERTEX_MAIN, VERTEX_PARS } from './surface.glsl.ts';
import type { Kind } from './surface.glsl.ts';
import type { OwnShadow, ValleyLight } from './world.ts';

interface Look {
  colour: string;
  rough: number;
}

const LOOKS: Record<Kind, Look> = {
  white: { colour: '#bfb8a9', rough: 0.5 },
  orange: { colour: '#a4583a', rough: 0.5 },
  graphite: { colour: '#35373a', rough: 0.54 },
  metal: { colour: '#b0aeaa', rough: 0.4 },
  rubber: { colour: '#232426', rough: 0.8 },
  tile: { colour: '#4a413b', rough: 0.93 },
  foil: { colour: '#b48f5c', rough: 0.24 },
  lamp: { colour: '#33383a', rough: 0.1 },
  char: { colour: '#2b2725', rough: 0.95 },
  under: { colour: '#6c7148', rough: 0.7 },
  tank: { colour: '#a5a49d', rough: 0.36 },
  copper: { colour: '#a86c48', rough: 0.42 },
};

export interface PaintSources {
  light: ValleyLight;
  surfaces: THREE.DataArrayTexture;
  sky: THREE.DataTexture;
  ink: THREE.DataTexture;
  marks: Mark[];
  own: OwnShadow;
  anisotropy: number;
  soilLevel: number;
}

export interface Paint {
  hull: THREE.MeshStandardMaterial;
  pieces: THREE.MeshStandardMaterial;
  follow(thing: THREE.Object3D): void;
  broken: { value: number };
  ember: { value: number };
  dispose(): void;
}

const BEHIND_SHIP = 9;

function looks(): Record<string, THREE.IUniform> {
  const colours = KINDS.map((kind) => new THREE.Color(LOOKS[kind].colour));
  return { uLook: { value: colours }, uRough: { value: KINDS.map((kind) => LOOKS[kind].rough) } };
}

function markUniforms(marks: Mark[]): Record<string, THREE.IUniform> {
  const directions = (pick: (mark: Mark) => number[]): THREE.IUniform => ({
    value: marks.map((mark) => new THREE.Vector3().fromArray(pick(mark))),
  });
  return {
    uMarkAt: directions((mark) => mark.at),
    uMarkU: directions((mark) => mark.u),
    uMarkV: directions((mark) => mark.v),
    uMarkInk: directions((mark) => mark.ink),
    uMarkRect: { value: marks.map((mark) => new THREE.Vector4().fromArray(mark.rect)) },
  };
}

const NORMAL = 'normal = normalize((viewMatrix * vec4(paintNormal, 0.)).xyz);';

function dress(material: THREE.MeshStandardMaterial, uniforms: Record<string, THREE.IUniform>): void {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${VERTEX_PARS}`)
      .replace('#include <project_vertex>', `#include <project_vertex>\n${VERTEX_MAIN}`);
    const split = splitShadow(shader.fragmentShader, THREE.ShaderChunk) as string;
    shader.fragmentShader = split
      .replace('#include <common>', `#include <common>\n${FRAGMENT_PARS}`)
      .replace('#include <color_fragment>', SURFACE)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(paintRough, .05, 1.);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = clamp(paintMetal, 0., 1.);')
      .replace('#include <normal_fragment_maps>', NORMAL)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += paintGlow;')
      .replace('#include <lights_fragment_maps>', LIGHTING)
      .replace('#include <opaque_fragment>', `#include <opaque_fragment>\n${AIR}`);
  };
}

export function createPaint(sources: PaintSources): Paint {
  const { light, surfaces, sky, ink, marks, own, anisotropy, soilLevel } = sources;
  const turn = new THREE.Matrix3();
  const broken = { value: 1 };
  const ember = { value: 1 };
  const shared: Record<string, THREE.IUniform> = {
    sunDirection: light.sunDirection,
    sunColor: light.sunColor,
    skyColor: light.skyColor,
    groundColor: light.groundColor,
    hazeColor: light.hazeColor,
    hazeDensity: light.hazeDensity,
    uSurfaces: { value: surfaces },
    uGrain: { value: grain(anisotropy) },
    uLight: { value: sky },
    uInk: { value: ink },
    uOwn: own.map,
    uOwnMatrix: own.matrix,
    uOwnTexel: own.texel,
    uBroken: broken,
    uEmber: ember,
    uSoilLevel: { value: soilLevel },
    uTurn: { value: turn },
    ...looks(),
    ...markUniforms(marks),
  };
  const make = (name: string, defines: Record<string, number>, reach: number): THREE.MeshStandardMaterial => {
    const material = new THREE.MeshStandardMaterial({ name, roughness: 0.5, metalness: 0 });
    material.defines = { ...material.defines, MARKS: marks.length, ...defines };
    material.shadowSide = THREE.DoubleSide;
    material.customProgramCacheKey = () => name;
    dress(material, { ...shared, uReach: { value: reach } });
    return material;
  };
  const hull = make('wreck hull', {}, BEHIND_SHIP);
  const pieces = make('wreck pieces', { PIECES: 1 }, 0);
  return {
    hull,
    pieces,
    follow(thing) {
      turn.setFromMatrix4(thing.matrixWorld);
      Object.assign(hull, { uniformsNeedUpdate: true });
    },
    broken,
    ember,
    dispose() {
      hull.dispose();
      pieces.dispose();
    },
  };
}
