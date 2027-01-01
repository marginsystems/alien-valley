import * as THREE from 'three';
import type { WorldLight } from '../world/types.ts';

const BOX = [10, 5, 10];

type Room = {
  uRoom: THREE.IUniform<THREE.Vector4>;
  uRoomSize: THREE.IUniform<THREE.Vector2>;
};

export type GrainsUniforms = Room & {
  uGone: THREE.IUniform<THREE.Vector3>;
  uBlow: THREE.IUniform<THREE.Vector3>;
  uMuch: THREE.IUniform<number>;
  uShelter: THREE.IUniform<number>;
  uPixel: THREE.IUniform<number>;
  uTime: THREE.IUniform<number>;
  uLit: THREE.IUniform<THREE.Color>;
  uSunDirection: THREE.IUniform<THREE.Vector3>;
  uSunNow: THREE.IUniform<THREE.Color>;
};

export interface Grains {
  mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  uniforms: GrainsUniforms;
  dispose(): void;
}

interface GrainsOptions {
  light: Pick<WorldLight, 'sunDirection' | 'sunColor'>;
  count: number;
  room: Room;
}

export function createGrains({ light, count, room }: GrainsOptions): Grains {
  const geometry = new THREE.InstancedBufferGeometry(),
    seeds = new Float32Array(count * 4);
  let seed = 77;
  const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  for (let i = 0; i < seeds.length; i++) seeds[i] = random();
  geometry.setAttribute(
    'position',
    new THREE.BufferAttribute(new Float32Array([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0]), 3),
  );
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  geometry.setAttribute('seed', new THREE.InstancedBufferAttribute(seeds, 4));
  geometry.instanceCount = count;
  const uniforms: GrainsUniforms = {
    uGone: { value: new THREE.Vector3() },
    uBlow: { value: new THREE.Vector3() },
    uMuch: { value: 0 },
    uShelter: { value: 0 },
    uPixel: { value: 0.001 },
    uTime: { value: 0 },
    ...room,
    uLit: { value: new THREE.Color() },
    uSunDirection: light.sunDirection,
    uSunNow: light.sunColor,
  };
  const material = new THREE.ShaderMaterial({
    name: 'storm grains',
    transparent: true,
    depthWrite: false,
    premultipliedAlpha: true,
    side: THREE.DoubleSide,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    uniforms,
    vertexShader: `
      attribute vec4 seed;
      uniform vec3 uGone, uBlow; uniform float uMuch, uShelter, uPixel, uTime;
      uniform vec4 uRoom; uniform vec2 uRoomSize;
      varying float vAlong, vShow, vTone; varying vec3 vWorld;
      void main() {
        const vec3 box = vec3(${BOX.map((v) => v.toFixed(1)).join(', ')});
        float own = .72 + .5 * seed.w;
        // The heavier ones keep low and are slower.
        vec3 at = seed.xyz * box + uGone * own + vec3(0., .16, 0.) * sin(uTime * (2. + 5. * seed.w) + seed.x * 40.);
        vec3 p = mod(at - cameraPosition, box) - box * .5;
        vec3 fly = uBlow * own * .011;               // a ninetieth of a second
        vec3 a = p, b = p - fly, c = mix(a, b, position.x);
        vec3 across = normalize(cross(fly + 1e-5, c + 1e-5));
        float far = length(p), wide = .0008 + .0022 * seed.z * seed.z, seen = max(wide, uPixel * far * .55);
        c += across * seen * position.y;
        vShow = step(seed.y, uMuch) * wide / seen * smoothstep(.35, 1.1, far) * (1. - smoothstep(3.4, 4.9, far)) ;
        // None in the room, its door open or closed. Both ends of a streak have to be outside.
        if (uRoomSize.x > 0.) {
          for (int i = 0; i < 2; i++) { vec2 d = cameraPosition.xz + (i == 0 ? a.xz : b.xz) - uRoom.xy, e = abs(vec2(d.x * uRoom.w - d.y * uRoom.z, dot(d, uRoom.zw))) - uRoomSize; vShow *= step(0., max(e.x, e.y)); }
        } else if (uShelter > .01) vShow *= smoothstep(3., 3.6, far);
        vAlong = position.x; vTone = seed.x; vWorld = c;
        gl_Position = vShow > .002 ? projectionMatrix * viewMatrix * vec4(cameraPosition + c, 1.) : vec4(2., 2., 2., 1.);
      }`,
    fragmentShader: `
      uniform vec3 uLit, uSunNow, uSunDirection;
      varying float vAlong, vShow, vTone; varying vec3 vWorld;
      void main() {
        float a = vShow * smoothstep(0., .25, vAlong) * smoothstep(1., .6, vAlong) * .75, c = dot(normalize(vWorld), uSunDirection);
        gl_FragColor = vec4((uLit + uSunNow * (.03 + .5 * pow(max(c, 0.), 12.))) * vec3(1., .80, .58) * (vTone < .55 ? .25 + .5 * vTone : 1.2 + 1.6 * (vTone - .55)), 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        gl_FragColor = vec4(gl_FragColor.rgb * a, a);
      }`,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'storm grains';
  mesh.frustumCulled = false;
  mesh.renderOrder = 960;
  mesh.visible = false;
  return {
    mesh,
    uniforms,
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}
