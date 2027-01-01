import * as T from 'three';

const LIFE = 6;
const PARTS = {
  pod: { from: new T.Vector3(1.9, -2.2, 3.4), speed: new T.Vector3(1.3, -4.6, 15), size: 1.5 },
  crawler: { from: new T.Vector3(-1.9, -2.3, 3.6), speed: new T.Vector3(-1.7, -4.2, 17), size: 1.9 },
} as const;

type Name = keyof typeof PARTS;

const VERTEX = `
  varying vec3 vNormal2;
  varying vec3 vTint;
  attribute vec3 tint;
  void main() {
    vNormal2 = normalize(mat3(modelMatrix) * normal);
    vTint = tint;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
  }`;

const FRAGMENT = `
  varying vec3 vNormal2;
  varying vec3 vTint;
  uniform vec3 uSun, uSky, uWay;
  void main() {
    vec3 n = normalize(vNormal2);
    vec3 colour = vTint * (uSun * max(dot(n, uWay), 0.) + uSky * (.6 + .4 * n.y));
    gl_FragColor = vec4(colour, 1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

function tinted(geometry: T.BufferGeometry, colour: number): T.BufferGeometry {
  const { r, g, b } = new T.Color(colour);
  const { count } = geometry.attributes.position;
  geometry.setAttribute(
    'tint',
    new T.BufferAttribute(new Float32Array(Array.from({ length: count }, () => [r, g, b]).flat()), 3),
  );
  return geometry;
}

function shapeOf(size: number): T.BufferGeometry[] {
  const capsule = [
    [0, -1],
    [0.72, -0.94],
    [1, -0.72],
    [1, 0.34],
    [0.8, 0.78],
    [0.34, 1],
    [0, 1.02],
  ].map(([r, y]) => new T.Vector2(r * size, y * size));
  const ribs = Array.from({ length: 8 }, (_, i) => {
    const rib = new T.BoxGeometry(size * 0.07, size * 1.1, size * 0.1);
    const turn = (i * Math.PI) / 4;
    rib.translate(0, -size * 0.18, size * 1.01);
    rib.rotateY(turn);
    return tinted(rib, 0x3b3a38);
  });
  const band = new T.CylinderGeometry(size * 1.012, size * 1.012, size * 0.16, 32, 1, true);
  band.translate(0, size * 0.2, 0);
  return [tinted(new T.LatheGeometry(capsule, 32), 0xb9b4a8), tinted(band, 0xc8571d), ...ribs];
}

interface Drop {
  group: T.Group;
  age: number;
  name: Name;
}

export class Drops {
  readonly group = new T.Group();
  private readonly list: Drop[] = [];
  private readonly uniforms = {
    uSun: { value: new T.Color() },
    uSky: { value: new T.Color() },
    uWay: { value: new T.Vector3() },
  };
  private readonly material = new T.ShaderMaterial({
    name: 'opening drop',
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    uniforms: this.uniforms,
  });

  release(name: Name): void {
    const group = new T.Group();
    for (const geometry of shapeOf(PARTS[name].size)) group.add(new T.Mesh(geometry, this.material));
    this.list.push({ group, age: 0, name });
    this.group.add(group);
  }

  update(dt: number, sun: T.Color, sky: T.Color, way: T.Vector3): void {
    this.uniforms.uSun.value.copy(sun);
    this.uniforms.uSky.value.copy(sky);
    this.uniforms.uWay.value.copy(way);
    const ship = this.group.parent?.children.find(({ name }) => name === 'ship');
    if (ship) this.group.quaternion.copy(ship.quaternion);
    for (const drop of this.list) {
      drop.age += dt;
      const { from, speed } = PARTS[drop.name];
      const { age, group } = drop;
      group.position.copy(from).addScaledVector(speed, age);
      group.position.y -= 2.4 * age * age;
      group.rotation.set(0.5 * age + 0.2, 0.3 * age, 0.22 * age);
      group.visible = age < LIFE;
    }
  }

  dispose(): void {
    for (const { group } of this.list) {
      for (const part of group.children) (part as T.Mesh<T.BufferGeometry>).geometry.dispose();
    }
    this.list.length = 0;
    this.material.dispose();
    this.group.removeFromParent();
  }
}
