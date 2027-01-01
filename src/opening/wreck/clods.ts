import * as THREE from 'three';
import { grain } from '../../pod/grain.ts';
import { clodPlacing } from './meshes.ts';
import { noise } from './noise.ts';
import { AIR } from './surface.glsl.ts';
import type { ValleyWorld } from './world.ts';

export interface Clods {
  mesh: THREE.InstancedMesh;
  dispose(): void;
}

function lump(): THREE.BufferGeometry {
  const geometry = new THREE.IcosahedronGeometry(1, 0);
  const position = geometry.getAttribute('position');
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i);
    const y = position.getY(i);
    const z = position.getZ(i);
    const swell = 1 + 0.42 * noise(x * 1.7 + 5, y * 1.7 + z * 2.3, 51);
    position.setXYZ(i, x * swell, y * swell, z * swell);
  }
  geometry.computeVertexNormals();
  return geometry;
}

const PARS = /* glsl */ `
uniform sampler2D uGrain;
uniform highp sampler2DArray uGroundColour;
uniform vec3 hazeColor;
uniform float hazeDensity;
varying vec3 vRock, vRockNormal;
`;

const COLOUR = /* glsl */ `
vec3 side = abs(vRockNormal);
vec2 flat_ = side.y > max(side.x, side.z) ? vRock.xz : side.x > side.z ? vRock.zy : vRock.xy;
float rough_ = texture(uGrain, flat_ * 2.6).r, speck = texture(uGrain, flat_ * 9.).g;
diffuseColor.rgb = texture(uGroundColour, vec3(flat_ / 2.48, 0.)).rgb * (.40 + .22 * rough_ + .25 * (speck - .5));
diffuseColor.rgb *= mix(.55, 1., smoothstep(-.7, .3, vRockNormal.y));
`;

const NORMAL = /* glsl */ `
vec2 h = vec2(dFdx(rough_ + speck * .4), dFdy(rough_ + speck * .4));
normal = normalize(normal - vec3(h * .9, 0.) * (1. - smoothstep(4., 14., length(vViewPosition))));
`;

export function createClods(world: ValleyWorld, quality: number): Clods {
  const placing = clodPlacing(world.ground, [400, 1000, 1500][quality] ?? 1000);
  const material = new THREE.MeshStandardMaterial({ name: 'wreck clods', roughness: 1, metalness: 0 });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      uGrain: { value: grain() },
      uGroundColour: world.uniforms.uGroundColour,
      hazeColor: world.light.hazeColor,
      hazeDensity: world.light.hazeDensity,
    });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vRock, vRockNormal;')
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        vRock = (modelMatrix * instanceMatrix * vec4(transformed, 1.)).xyz;
        vRockNormal = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${PARS}`)
      .replace('#include <color_fragment>', COLOUR)
      .replace('#include <normal_fragment_maps>', NORMAL)
      .replace('#include <opaque_fragment>', `#include <opaque_fragment>\n${AIR}`);
  };
  material.customProgramCacheKey = () => 'wreck clods';
  const mesh = new THREE.InstancedMesh(lump(), material, placing.count);
  mesh.name = 'wreck clods';
  mesh.instanceMatrix.set(placing.matrices);
  mesh.instanceMatrix.needsUpdate = true;
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.computeBoundingSphere();
  return {
    mesh,
    dispose() {
      mesh.geometry.dispose();
      mesh.dispose();
      material.dispose();
    },
  };
}
