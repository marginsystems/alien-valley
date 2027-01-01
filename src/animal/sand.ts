import * as T from 'three';
import { SKY, HAZE, HEIGHT } from '../world/glsl.ts';
import { noiseBlock } from '../skin/maps.ts';
import { length as bodyLength } from './worm-form.ts';
import type { Dive, SandEvent } from './burrow.ts';
import type { Drops } from './sand-spray.ts';
import type { WildWorld } from './types.ts';

type Cloud = T.Mesh<T.InstancedBufferGeometry, T.ShaderMaterial> & { boundingSphere?: T.Sphere };
export interface Spray {
  mesh: Cloud;
  at(event: Pick<SandEvent, 'path' | 'age'>, scale: number): void;
  dispose(): void;
}

const vertexShader = `
  #include <common>
  ${SKY}
  ${HAZE}
  ${HEIGHT}
  attribute vec4 origin, speed, look;
  uniform vec4 upHole, downHole, ledges[42];
  uniform vec3 shoulder;
  uniform vec3 uSoil, uBounce, uSun, uSky, uWind;
  uniform vec2 direction;
  uniform float scale, pace;
  varying vec4 vSpeck;
  varying float vHard;
  varying vec3 vLit;
  varying vec2 vPoint;
  void main() {
    gl_Position = vec4(2., 2., 2., 1.);
    bool falling = origin.w > 1.5;
    vec4 hole = origin.w < .5 ? upHole : downHole;
    if (falling) {
      int lower = min(4, int(origin.w) - 2);
      float t = clamp(origin.z / .8, 0., 6.);
      int row = min(5, int(t));
      int i = row * 6 + lower;
      float col = origin.w - float(lower + 2);
      vec4 early = mix(ledges[i], ledges[i + 1], col);
      vec4 late = mix(ledges[i + 6], ledges[i + 7], col);
      vec4 ledge = mix(early, late, t - float(row));
      hole = vec4(ledge.xyz, upHole.w - ledge.w);
    }
    float birth = min(origin.z, 0.) + max(origin.z, 0.) * pace;
    float age = hole.w - birth, life = age / speed.w;
    if (life < 0. || life >= 1.) return;
    vec3 side = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
    vec3 top = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
    vec3 across = vec3(direction.y, 0., -direction.x), along = vec3(direction.x, 0., direction.y);
    float tail = 1. - .78 * smoothstep(4.2, 7.3, origin.z);
    if (falling) across = shoulder;
    vec3 centre = hole.xyz + scale * tail * (across * origin.x + along * origin.y);
    if (origin.z < -.5) centre.y = landHeightAs(centre.xz, 1.);
    vec3 velocity = (across * speed.x + along * speed.z + vec3(0., speed.y, 0.)) * scale;
    float rad = look.x * scale, a = look.w * 6.283 + age * (look.z > .5 ? 7. : .26);
    vec2 q = mat2(cos(a), sin(a), -sin(a), cos(a)) * position.xy;
    float alpha = look.y * smoothstep(0., .13, age), lift = .16;
    if (look.z > .5) {
      centre += velocity * age + vec3(0., .24 - 4.905 * age * age, 0.);
      alpha *= 1. - smoothstep(.89, 1., life);
    } else {
      float drag = 1.3 + look.w;
      centre += velocity * (1. - exp(-age * drag)) / drag + uWind * age * smoothstep(.15, 1.8, age);
      rad *= .22 + .78 * (1. - exp(-3.2 * life));
      if (falling) q *= vec2(.6, 1.05 + .73 * smoothstep(.12, .88, age));
      centre.y += .28 * rad - (falling ? 3.39 * age * age : 0.);
      alpha *= (1. - life) * (1. - .63 * life);
      lift = rad;
    }
    float near = distance(centre, cameraPosition);
    vHard = look.z;
    alpha *= smoothstep(.13 * rad, .89 * rad, near);
    vec3 p = centre + rad * (side * q.x + top * q.y * (.77 + .26 * look.w));
    float above = p.y - landHeightAs(p.xz, 1.);
    float sun = max(dot(normalize(centre - cameraPosition), uSunDirection), 0.);
    float hot = .18 + .7 * uSunDirection.y + .21 * pow(sun, 10.);
    vec3 light = uSoil * (mix(uBounce, uSky, .82) + uSun * hot * RECIPROCAL_PI);
    light *= (.88 + .25 * look.w + .16 * q.y) * (look.z > .5 ? .61 : 1.14);
    vLit = inHaze(light, centre);
    vSpeck = vec4(alpha, life, look.w, above / lift);
    vPoint = position.xy;
    gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
  }
`;

const fragmentShader = `
  uniform highp sampler3D cloud;
  varying float vHard;
  varying vec4 vSpeck;
  varying vec3 vLit;
  varying vec2 vPoint;
  void main() {
    vec3 uv = vec3(vPoint * .49, vSpeck.y * .37) + vSpeck.z * vec3(3.1, 7.7, 2.3);
    vec4 n = texture(cloud, uv);
    float f = dot(vPoint, vPoint) + .68 * (n.r - .5) + .36 * (n.a - .5);
    float density = (1. - smoothstep(.09, .93, f)) * (1. - smoothstep(.77, 1., dot(vPoint, vPoint)));
    if (vHard > .5) density = 1. - smoothstep(.49, .67, f);
    float a = density * vSpeck.x * smoothstep(-.04, .36, vSpeck.w);
    if (a < .003) discard;
    float hue = vHard > .5 ? .46 + .81 * n.a + .6 * vPoint.y : .74 + .46 * n.g + .23 * n.a;
    gl_FragColor = vec4(vLit * hue, a);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createSpray(world: Pick<WildWorld, 'light' | 'uniforms'>, drops: Drops): Spray {
  const geometry = new T.InstancedBufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  for (const [key, data] of Object.entries(drops)) geometry.setAttribute(key, new T.InstancedBufferAttribute(data, 4));
  geometry.instanceCount = drops.origin.length / 4;
  const uniforms = {
    ...world.uniforms,
    uSun: world.light.sunColor!,
    uSky: world.light.skyColor!,
    cloud: { value: noiseBlock() },
    upHole: { value: new T.Vector4() },
    downHole: { value: new T.Vector4() },
    direction: { value: new T.Vector2() },
    ledges: { value: Array.from({ length: 42 }, () => new T.Vector4()) },
    shoulder: { value: new T.Vector3() },
    scale: { value: 1 },
    pace: { value: 1 },
  };
  const material = new T.ShaderMaterial({
    name: 'sand spray',
    transparent: true,
    depthWrite: false,
    uniforms,
    vertexShader,
    fragmentShader,
  });
  const mesh: Cloud = new T.Mesh(geometry, material);
  mesh.name = 'sand spray';
  mesh.renderOrder = 949;
  mesh.visible = false;
  mesh.boundingSphere = new T.Sphere();
  mesh.onBeforeRender = (r, s, c, g, m) => g.setDrawRange(0, m === material ? 6 : 0);
  const p = new T.Vector3(),
    tangent = new T.Vector3();
  let current: Dive | undefined;
  function at({ path, age }: Pick<SandEvent, 'path' | 'age'>, scale: number) {
    const { rise, dive, speed, length } = path;
    const fall = age - length / speed,
      pace = (scale * bodyLength) / (speed * 7.3);
    mesh.visible = age >= -2.86 && fall < 7.32 * pace + 4.2;
    if (!mesh.visible) return;
    if (current !== path) {
      current = path;
      uniforms.shoulder.value.copy(path.right);
      uniforms.ledges.value.forEach((ledge, i) => {
        const d = 6 + 7.5 * (i % 6);
        path.follow(d, p, tangent, d / speed + Math.floor(i / 6) * 0.8 * pace);
        ledge.set(p.x, p.y, p.z, d / speed);
      });
    }
    uniforms.upHole.value.set(rise.x, rise.y, rise.z, age);
    uniforms.downHole.value.set(dive.x, dive.y, dive.z, fall);
    uniforms.direction.value.set(dive.x - rise.x, dive.z - rise.z).normalize();
    uniforms.scale.value = scale;
    uniforms.pace.value = pace;
    mesh.boundingSphere!.center.copy(rise).lerp(dive, 0.5);
    mesh.boundingSphere!.radius = rise.distanceTo(dive) * 0.5 + 46;
  }
  return {
    mesh,
    at,
    dispose() {
      mesh.removeFromParent();
      geometry.dispose();
      material.dispose();
    },
  };
}
