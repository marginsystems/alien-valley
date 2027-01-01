import * as T from 'three';
import { K } from './plan.ts';

const nx = 15,
  ny = 10,
  nz = 22;
const probe = `
uniform highp sampler3D uCabin;
uniform mat4 uCabFromWorld;
uniform float uPanel;
void cabinLight(inout ReflectedLight light, vec3 albedo, vec3 normal, vec3 viewPos) {
  if (uPanel < 0.) return;
  mat3 back = transpose(mat3(viewMatrix));
  vec3 p = (uCabFromWorld * vec4(cameraPosition - back * viewPos, 1.)).xyz / ${K};
  vec3 n = normalize(mat3(uCabFromWorld) * (back * normal));
  vec3 t = clamp((p + n * .065 - vec3(-1.61,.22,2.04))/vec3(3.22,1.97,4.86),0.,1.);
  vec3 size = vec3(${nx}.,${ny}.,${nz}.);
  vec3 uv = ((size - 1.) * t + .5) / size;
  uv.z *= .5;
  vec4 rgb = texture(uCabin,uv), lobe = texture(uCabin,uv+vec3(0.,0.,.5));
  float incidence = dot(n,lobe.xyz*2.-1.);
  vec3 transfer = rgb.rgb * (1. + lobe.w * incidence);
  // Replace the open-air irradiance, retaining a little fill on surfaces
  // below the probe spacing (a rib or a control knob).
  light.indirectDiffuse *= clamp(vec3(.45) + 1.54 * transfer, .42, 1.06);
  light.indirectSpecular *= clamp(.3 + 1.2 * rgb.a, .3, 1.);
  // Short, warm bounce from the real instrument lights. Zero with them off.
  vec3 d = (vec3(.62,1.14,5.91) - p) * vec3(1.,1.,1.3);
  float r = dot(d,d);
  light.indirectDiffuse += albedo * vec3(.105,.057,.023) *
    (uPanel * max(.0,dot(n,d)) * inversesqrt(.04+r) / (1.+1.75*r));
}`;

export interface CabinLight {
  dress<M extends T.Material>(mat: M): M;
  show(ride: { shine: number; group: T.Object3D } | null): void;
  dispose(): void;
}
export async function cabinLight(at: string): Promise<CabinLight> {
  const r = await fetch(at + 'cabin.bin');
  if (!r.ok) throw Error('cabin probes ' + r.status);
  const src = new Uint8Array(await r.arrayBuffer()),
    n = nx * ny * nz;
  if (src.length !== n * 8) throw Error('cabin probes size');
  const texels = new Uint8Array(src.length);
  for (let i = 0; i < n; i++) {
    texels.set(src.subarray(8 * i, 8 * i + 4), 4 * i);
    texels.set(src.subarray(8 * i + 4, 8 * i + 8), 4 * (n + i));
  }
  const texture = new T.Data3DTexture(texels, nx, ny, nz * 2);
  texture.minFilter = texture.magFilter = T.LinearFilter;
  texture.needsUpdate = true;
  const cab = { uCabin: { value: texture }, uCabFromWorld: { value: new T.Matrix4() }, uPanel: { value: -1 } };
  function dress<M extends T.Material>(mat: M) {
    const key = mat.customProgramCacheKey(),
      original = mat.onBeforeCompile;
    mat.customProgramCacheKey = () => 'cab ' + key;
    mat.onBeforeCompile = function (shader, renderer) {
      original.call(this, shader, renderer);
      Object.assign(shader.uniforms, cab);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\n' + probe)
        .replace(
          '#include <lights_fragment_begin>',
          T.ShaderChunk.lights_fragment_begin.replace('( NUM_SPOT_LIGHTS > 0 ) && defined( RE_Direct )', '0'),
        )
        .replace(
          '#include <lights_fragment_end>',
          '#include <lights_fragment_end>\ncabinLight(reflectedLight,material.diffuseColor,normal,vViewPosition);',
        );
    };
    return mat;
  }
  return {
    dress,
    show(ride: { shine: number; group: T.Object3D } | null) {
      cab.uPanel.value = ride ? ride.shine : -1;
      if (ride) cab.uCabFromWorld.value.copy(ride.group.matrixWorld).invert();
    },
    dispose() {
      texture.dispose();
    },
  };
}
