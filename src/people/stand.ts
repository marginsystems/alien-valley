import * as T from 'three';
import { BONES, SCALE } from './bones.ts';
import { SOLE } from './plan.ts';

export function stand(): T.Group {
  const root = new T.Group(),
    scene = new T.Group(),
    bones = new Map<string | null, T.Bone>();
  root.name = 'MotionRoot';
  scene.name = 'Scene';
  root.add(scene);
  for (const [name, up, p, q] of BONES) {
    const b = new T.Bone();
    b.name = name;
    b.position.set(...p);
    b.quaternion.set(...q).normalize();
    (bones.get(up) ?? scene).add(b);
    bones.set(name, b);
  }
  root.updateMatrixWorld(true);
  const list = [...bones.values()],
    at: number[] = [],
    bone: number[] = [],
    weight: number[] = [],
    ids = (n: string) => list.indexOf(bones.get(n)!),
    v = new T.Vector3();
  for (const [s, k] of [
    ['l', 1],
    ['r', -1],
  ] as const) {
    const foot = bones.get('foot_' + s)!.getWorldPosition(new T.Vector3());
    for (const [x, y, z, toe] of SOLE) {
      v.set(foot.x + (k * x) / SCALE, y / SCALE, foot.z + z / SCALE);
      at.push(v.x, v.y, v.z);
      bone.push(ids('foot_' + s), ids('ball_' + s), 0, 0);
      weight.push(1 - toe, toe, 0, 0);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(at, 3));
  g.setAttribute('skinIndex', new T.Uint16BufferAttribute(bone, 4));
  g.setAttribute('skinWeight', new T.Float32BufferAttribute(weight, 4));
  const boots = new T.SkinnedMesh(g, new T.MeshBasicMaterial());
  boots.name = 'suit_Feet';
  scene.add(boots);
  boots.updateMatrixWorld(true);
  boots.bind(new T.Skeleton(list));
  return root;
}
