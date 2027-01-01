import * as T from 'three';
import type { ProbeGrid } from './mesh.ts';
import type { LightMix } from './mix.ts';
import { FRAGMENT, GLASS, LABEL, VERTEX } from './glsl.ts';

export type LitBy = 'map' | 'points' | 'probes';

export interface SharedUniforms {
  [name: string]: T.IUniform;
  uEye: T.IUniform<T.Vector3>;
  uArc: T.IUniform<T.Vector4>;
  uSun: T.IUniform<T.Color>;
  uSunWay: T.IUniform<T.Vector3>;
  uAir: T.IUniform<number>;
  uSeed: T.IUniform<number>;
  uDirt: T.IUniform<number>;
  uOutside: T.IUniform<T.Color>;
  uHaze: T.IUniform<T.Color>;
  uHazeDensity: T.IUniform<number>;
  uShines: T.IUniform<number>;
}

export interface CabinTextures {
  scan: T.Texture;
  cloth: T.Texture;
  propColour: T.Texture;
  propRelief: T.Texture;
  light: T.Texture;
  label: T.Texture;
  screen: T.Texture;
  round: T.Texture;
}

export interface Shade {
  map: T.IUniform<T.Texture>;
  matrix: T.IUniform<T.Matrix4>;
  size: number;
}

export function sharedUniforms(
  textures: CabinTextures,
  light: LightMix,
  probes: ProbeGrid,
  shade: Shade,
): SharedUniforms {
  return {
    uEye: { value: new T.Vector3() },
    uArc: { value: new T.Vector4(0, 0, 0, 0) },
    uWeight: { value: light.weights },
    uLamp: { value: light.lamps },
    uProbe: { value: light.volumes },
    uProbeAt: { value: probes.at },
    uProbeStep: { value: probes.step },
    uProbeSize: { value: probes.size },
    uScan: { value: textures.scan },
    uCloth: { value: textures.cloth },
    uPropColour: { value: textures.propColour },
    uPropRelief: { value: textures.propRelief },
    uLight: { value: textures.light },
    uLabel: { value: textures.label },
    uScreen: { value: textures.screen },
    uRound: { value: textures.round },
    uSun: { value: new T.Color(0) },
    uSunWay: { value: new T.Vector3(0, 1, 0) },
    uShade: shade.map,
    uShadeMatrix: shade.matrix,
    uShadeTexel: { value: 1 / shade.size },
    uAir: { value: 0 },
    uSeed: { value: 0 },
    uDirt: { value: 1 },
    uOutside: { value: new T.Color(0) },
    uHaze: { value: new T.Color(0) },
    uHazeDensity: { value: 0 },
    uShines: { value: 0 },
  };
}

const own = (): { uPlace: T.IUniform<T.Matrix4>; uHome: T.IUniform<number> } => ({
  uPlace: { value: new T.Matrix4() },
  uHome: { value: 1 },
});

const DEFINES: Record<LitBy, Record<string, string>> = {
  map: { LIGHT_MAP: '' },
  points: { LIGHT_POINTS: '' },
  probes: {},
};

export function surfaceMaterial(shared: SharedUniforms, lit: LitBy, airSteps: number): T.ShaderMaterial {
  return new T.ShaderMaterial({
    name: `cabin ${lit}`,
    defines: { ...DEFINES[lit], AIR_STEPS: String(airSteps) },
    uniforms: { ...shared, ...own() },
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    side: T.DoubleSide,
  });
}

export function labelMaterial(shared: SharedUniforms): T.ShaderMaterial {
  return new T.ShaderMaterial({
    name: 'cabin labels',
    defines: { LIGHT_POINTS: '', AIR_STEPS: '1' },
    uniforms: { ...shared, ...own() },
    vertexShader: VERTEX,
    fragmentShader: LABEL,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
}

export function glassMaterial(shared: SharedUniforms): T.ShaderMaterial {
  return new T.ShaderMaterial({
    name: 'cabin glass',
    defines: { AIR_STEPS: '1' },
    uniforms: { ...shared, ...own() },
    vertexShader: VERTEX,
    fragmentShader: GLASS,
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    blending: T.CustomBlending,
    blendSrc: T.OneFactor,
    blendDst: T.OneMinusSrcAlphaFactor,
  });
}
