import * as THREE from 'three';
import { bytes, json } from './load.ts';
import type { MakeGround } from './terrain.ts';
import type { Look, Rgb } from './types.ts';

const FADE = 0.8;

export interface PlaceLevel {
  file: number;
  vertices: number;
  indices: number;
  error: number;
  position: number;
  normal: number;
  light: number;
  index: number;
}

export interface PlaceShape {
  name: string;
  centre: Rgb;
  half: number;
  lods: PlaceLevel[];
}

interface Level {
  mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.Material>;
  part: THREE.InstancedBufferAttribute;
}

interface PlaceShown {
  shape: PlaceShape;
  levels: (Level | null)[];
  box: THREE.Box3;
}

export interface Places {
  group: THREE.Group;
  more(): Promise<void>;
  turn(step: number): void;
  update(renderer: THREE.WebGLRenderer, camera: THREE.Camera): void;
  dispose(): void;
}

type Whole = new (file: ArrayBuffer, from: number, n: number) => THREE.TypedArray;

export async function loadPlaces(at: string, make: MakeGround, look: Pick<Look, 'error'>): Promise<Places> {
  const [shapes, coarse] = await Promise.all([json<PlaceShape[]>(`${at}places.json`), bytes(`${at}places.bin`)]);
  const hour = { value: new THREE.Vector3(1, 0, 0) },
    group = new THREE.Group(),
    eye = new THREE.Vector3(),
    size = new THREE.Vector2();
  const rock = make('valley rock', true, { uHour: hour }),
    bone = make('valley bones', true, { uHour: hour }, { BONE: 1 });
  group.name = 'places';
  function open(shape: PlaceShape, l: PlaceLevel, file: ArrayBuffer): Level {
    const g = new THREE.InstancedBufferGeometry(),
      put = (name: string, T: Whole, from: number, n: number, wide: number) =>
        g.setAttribute(name, new THREE.BufferAttribute(new T(file, from, n), wide, true));
    put('position', Int16Array, l.position, l.vertices * 4, 4);
    put('normal', Int8Array, l.normal, l.vertices * 4, 4);
    put('light', Uint8Array, l.light, l.vertices * 4, 4);
    g.setIndex(new THREE.BufferAttribute(new Uint16Array(file, l.index, l.indices), 1));
    const part = new THREE.InstancedBufferAttribute(new Float32Array(1), 1).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('part', part);
    g.instanceCount = 1;
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), Math.sqrt(3));
    const mesh = new THREE.Mesh(g, shape.name === 'bones' ? bone : rock);
    mesh.position.fromArray(shape.centre);
    mesh.scale.setScalar(shape.half);
    mesh.updateMatrixWorld();
    mesh.matrixAutoUpdate = false;
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.visible = false;
    mesh.renderOrder = -1;
    group.add(mesh);
    return { mesh, part };
  }
  const all: PlaceShown[] = shapes.map((shape) => ({
    shape,
    levels: shape.lods.map((l) => (l.file ? null : open(shape, l, coarse))),
    box: new THREE.Box3(),
  }));
  for (const p of all) {
    const l = p.shape.lods[3],
      v = new Int16Array(coarse, l.position, l.vertices * 4),
      c = new THREE.Vector3();
    for (let i = 0; i < l.vertices; i++)
      p.box.expandByPoint(
        c
          .set(v[i * 4], v[i * 4 + 1], v[i * 4 + 2])
          .multiplyScalar(p.shape.half / 32767)
          .add(p.levels[3]!.mesh.position),
      );
  }
  for (const name of ['rock arch', 'bones']) {
    const { geometry, material, position, scale } = all.find((p) => p.shape.name === name)!.levels[3]!.mesh,
      g = new THREE.InstancedBufferGeometry(),
      drawn = new Set<THREE.Material>();
    for (const k of ['position', 'normal', 'light']) g.setAttribute(k, geometry.attributes[k]);
    g.setAttribute('part', new THREE.InstancedBufferAttribute(new Float32Array([0.01]), 1));
    g.setIndex(geometry.index);
    g.setDrawRange(0, 3);
    g.instanceCount = 1;
    const first = new THREE.Mesh(g, material);
    first.name = 'first draw';
    first.position.copy(position);
    first.scale.copy(scale);
    first.updateMatrixWorld();
    first.matrixAutoUpdate = first.frustumCulled = false;
    first.onAfterRender = (r, s, c, g, m) => {
      if (drawn.add(m).size > 1) first.visible = false;
    };
    group.add(first);
  }
  const waiting: (() => void)[] = [];
  let ended = false;
  const show = (l: Level, part: number) => {
    l.mesh.visible = true;
    if (l.part.array[0] !== part) {
      l.part.array[0] = part;
      l.part.needsUpdate = true;
    }
  };
  return {
    group,
    async more() {
      const file = await bytes(`${at}land_places.bin`);
      if (!ended)
        for (const p of all)
          p.shape.lods.forEach((l, i) => {
            if (l.file)
              waiting.push(() => {
                p.levels[i] = open(p.shape, l, file);
              });
          });
    },
    turn(step) {
      hour.value.set(step === 0 ? 1 : 0, step === 1 ? 1 : 0, step === 2 ? 1 : 0);
    },
    update(renderer, camera) {
      waiting.shift()?.();
      eye.setFromMatrixPosition(camera.matrixWorld);
      renderer.getDrawingBufferSize(size);
      const scale = size.y * 0.5 * camera.projectionMatrix.elements[5];
      for (const {
        shape: { lods },
        levels,
        box,
      } of all) {
        const px = scale / Math.max(0.3, box.distanceToPoint(eye)) / look.error;
        for (const l of levels) if (l) l.mesh.visible = false;
        let level = 3;
        while (level > 0 && lods[level].error * px > 1 && levels[level - 1]) level--;
        const t = level > 0 && levels[level - 1] ? (lods[level].error * px - FADE) / (1 - FADE) : 0;
        if (t > 0) {
          show(levels[level - 1]!, 0.01 + 0.48 * t);
          show(levels[level]!, 0.51 + 0.48 * t);
        } else show(levels[level]!, 0);
      }
    },
    dispose() {
      ended = true;
      waiting.length = 0;
      for (const m of group.children as THREE.Mesh[]) m.geometry.dispose();
      rock.dispose();
      bone.dispose();
    },
  };
}
