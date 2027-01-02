import * as T from 'three';
import { gone, once } from '../animal/thrift.ts';
import { buildModel, DESK, SHEET } from './model.ts';
import { DOOR, PANE, HULL, RAMP, LEG, strut, type StrutPose } from './plan.ts';
import { createPaint, type Paint } from './paint.ts';
import { createOwnShadow, type OwnShadow } from './own.ts';
import { createGlass, createScreen } from './glass.ts';
import { drawMarks } from './marks.ts';
import { createLoose, type Loose } from './loose.ts';
import { createBeacon } from './beacon.ts';
import type { World } from '../world/types.ts';
import type { Board } from './board.ts';
import type { Spot } from './level.ts';
import type { Packed } from './shape.ts';

export type Baked = Omit<Packed, 'small'>;

export type MeshOf = (bin: Baked, material: T.Material) => T.Mesh;

export type BakedLight = T.DataTexture & { fits?: boolean };

export interface PodBuildOptions {
  renderer: T.WebGLRenderer;
  scene: T.Scene;
  world: World;
  spot: Spot;
  board: Board;
  quality?: number;
  assets?: string;
}

export interface PodNow {
  open: number;
  storm: number;
  within: number;
  now: number;
  far?: number;
  eye?: T.Vector3;
}

export interface PodModel {
  group: T.Group;
  hull: T.Group;
  bake: BakedLight;
  paint: Paint;
  own: OwnShadow;
  loose: Loose;
  angle?: number;
  pose(angle: number): void;
  update(dt: number, now: PodNow): void;
  glow(
    p: T.Vector3,
    k: number,
    win: T.Color,
    toWin: T.Vector3,
    room: T.Color,
    bulb?: T.Color,
    toBulb?: T.Vector3,
  ): number;
  dispose(): void;
}

const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x)),
  ease = (now: number, to: number, dt: number, k: number) => now + (to - now) * (1 - Math.exp(-dt * k));

function mesh(bin: Baked, material: T.Material): T.Mesh {
  const g = new T.BufferGeometry();
  g.setAttribute('position', once(new T.BufferAttribute(bin.position, 3)));
  g.setAttribute('normal', once(new T.BufferAttribute(bin.normal, 3)));
  g.setAttribute('uv', once(new T.BufferAttribute(bin.uv, 2)));
  g.setAttribute('bakeUv', once(new T.BufferAttribute(bin.uv2, 2)));
  g.setAttribute('tag', once(new T.BufferAttribute(bin.tag, 4, true)));
  g.setIndex(once(new T.BufferAttribute(bin.index, 1)));
  g.computeBoundingSphere();
  const m = new T.Mesh(g, material);
  m.castShadow = m.receiveShadow = true;
  return m;
}
function fine(of: T.Mesh, bin: Packed): T.Mesh {
  const g = new T.BufferGeometry();
  for (const k in of.geometry.attributes) g.setAttribute(k, of.geometry.attributes[k]);
  g.setIndex(once(new T.BufferAttribute(bin.small, 1)));
  g.boundingSphere = of.geometry.boundingSphere;
  const m = new T.Mesh(g, of.material);
  m.receiveShadow = true;
  return m;
}
const whole = (b: Packed) => {
  const i = new Uint32Array(b.index.length + b.small.length);
  i.set(b.index);
  i.set(b.small, b.index.length);
  return { ...b, index: i };
};
function gather(list: [Baked, T.Matrix4][]): Baked {
  const n = list.reduce((s, [b]) => s + b.position.length / 3, 0),
    e = list.reduce((s, [b]) => s + b.index.length, 0),
    out = {
      position: new Float32Array(n * 3),
      normal: new Float32Array(n * 3),
      uv: new Float32Array(n * 2),
      uv2: new Float32Array(n * 2),
      tag: new Uint8Array(n * 4),
      index: new Uint32Array(e),
    },
    v = new T.Vector3(),
    N = new T.Matrix3();
  let at = 0,
    to = 0;
  for (const [b, m] of list) {
    const k = b.position.length / 3,
      turned = m.determinant() < 0;
    N.getNormalMatrix(m);
    for (let i = 0; i < k; i++) {
      v.fromArray(b.position, i * 3)
        .applyMatrix4(m)
        .toArray(out.position, (at + i) * 3);
      v.fromArray(b.normal, i * 3)
        .applyMatrix3(N)
        .normalize()
        .toArray(out.normal, (at + i) * 3);
    }
    out.uv.set(b.uv, at * 2);
    out.uv2.set(b.uv2, at * 2);
    out.tag.set(b.tag, at * 4);
    for (let i = 0; i < b.index.length; i += 3) {
      out.index[to + i] = b.index[i] + at;
      out.index[to + i + 1] = b.index[i + (turned ? 2 : 1)] + at;
      out.index[to + i + 2] = b.index[i + (turned ? 1 : 2)] + at;
    }
    at += k;
    to += b.index.length;
  }
  return out;
}
async function readLight(url: string, mark: number, quality: number): Promise<BakedLight> {
  try {
    const [about, blob] = await Promise.all([
        fetch(`${url}light.json`).then((r) => r.json() as Promise<{ size: number; mark: number }>),
        fetch(`${url}light.webp`).then((r) => r.blob()),
      ]),
      whole = about.size,
      size = quality ? whole : whole / 2,
      bitmap = await createImageBitmap(blob, {
        colorSpaceConversion: 'none',
        premultiplyAlpha: 'none',
      });
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const pen = canvas.getContext('2d', { willReadFrequently: true })!,
      all = new Uint8Array(size * size * 4);
    for (let c = 0; c < 4; c++) {
      pen.drawImage(bitmap, (c % 2) * whole, (c >> 1) * whole, whole, whole, 0, 0, size, size);
      const part = pen.getImageData(0, 0, size, size).data;
      for (let i = 0; i < all.length; i += 4) all[i + c] = part[i];
    }
    bitmap.close();
    canvas.width = canvas.height = 1;
    const t: BakedLight = new T.DataTexture(all, size, size);
    t.magFilter = T.LinearFilter;
    t.minFilter = T.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.needsUpdate = true;
    t.fits = about.mark === mark;
    if (!t.fits) console.warn('The baked light of the pod is older than its shape: run tools/pod/bake.sh');
    return gone(t);
  } catch (e) {
    console.warn('No baked light for the pod', (e as Error).message);
    const t = new T.DataTexture(new Uint8Array([215, 140, 40, 60]), 1, 1);
    t.needsUpdate = true;
    return gone(t);
  }
}

export async function buildPod({
  renderer,
  scene,
  world,
  spot,
  board,
  quality = 1,
  assets = `${import.meta.env?.BASE_URL ?? '/'}pod/`,
}: PodBuildOptions): Promise<PodModel> {
  const anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy()),
    model = buildModel(SHEET),
    { bins } = model,
    bake = await readLight(assets, model.mark, quality),
    own = createOwnShadow({ renderer, world, size: quality ? 2048 : 1024 }),
    marks = drawMarks(anisotropy),
    paint = createPaint({ world, anisotropy, bake, own, marks }),
    U = paint.uniforms;
  const group = new T.Group(),
    hull = new T.Group(),
    feet = new T.Group();
  group.add(hull, feet);
  const shell = mesh(bins.hull, paint.material),
    cabin = mesh(bins.cabin, paint.material);
  cabin.castShadow = false;
  cabin.userData.own = true;
  hull.add(shell, cabin);
  const hinge = new T.Group();
  hinge.position.set(0, DOOR.hinge.y, DOOR.hinge.z);
  const leaf = mesh(bins.door, paint.material);
  hinge.add(leaf);
  hull.add(hinge);
  const bolts = (
    [
      [shell, bins.hull, hull],
      [cabin, bins.cabin, hull],
      [leaf, bins.door, hinge],
    ] as const
  ).map(([m, b, to]) => {
    const f = fine(m, b);
    to.add(f);
    return f;
  });
  const both = (b: Packed) => {
      const m = mesh(
        gather([1, -1].map((i) => [b, new T.Matrix4().makeTranslation(i * DOOR.strut.x, 0, 0)])),
        paint.material,
      );
      hull.add(m);
      return m;
    },
    sleeves = both(bins.sleeve),
    rods = both(bins.rod);
  sleeves.position.set(0, DOOR.strut.foot.y, DOOR.strut.foot.z);
  {
    const list: [Baked, T.Matrix4][] = [
        [whole(bins.ramp), new T.Matrix4().makeRotationX(-spot.ramp.lean).setPosition(0, RAMP.sill.y, RAMP.sill.z)],
      ],
      a = new T.Vector3(),
      b = new T.Vector3(),
      up = new T.Vector3(0, 1, 0),
      q = new T.Quaternion(),
      one = new T.Vector3(1, 1, 1),
      was = new T.Vector3(LEG.top.x - LEG.foot.x, LEG.top.y - LEG.foot.y, LEG.top.z - LEG.foot.z).normalize();
    for (const l of spot.legs) {
      const flip = new T.Matrix4().makeScale(l.side, 1, l.end);
      a.set(was.x * l.side, was.y, was.z * l.end);
      b.set(l.side * LEG.top.x - l.x, LEG.top.y - l.y, l.end * LEG.top.z - l.z).normalize();
      list.push([
        bins.foot,
        new T.Matrix4().compose(new T.Vector3(l.x, l.y, l.z), q.setFromUnitVectors(a, b), one).multiply(flip),
      ]);
      list.push([
        whole(bins.pad),
        new T.Matrix4()
          .compose(new T.Vector3(l.x, l.y, l.z), q.setFromUnitVectors(up, b.copy(l.normal)), one)
          .multiply(new T.Matrix4().makeRotationY(l.side * 0.7 + l.end)),
      ]);
    }
    feet.add(mesh(gather(list), paint.material));
  }
  const glass = createGlass({ paint, own });
  hull.add(glass.window);
  hinge.add(glass.port);
  const screen = createScreen({ board, paint });
  screen.mesh.position.set(DESK.screen.x, DESK.screen.y, DESK.screen.z);
  screen.mesh.rotation.x = DESK.screen.lean;
  hull.add(screen.mesh);

  const words = mesh(bins.marks, paint.words),
    doorWords = mesh(bins.doorMarks, paint.words);
  for (const [m, to] of [
    [words, hull],
    [doorWords, hinge],
  ] as const) {
    m.castShadow = false;
    m.renderOrder = 1;
    to.add(m);
  }

  const loose = createLoose({ bins, mesh, paint, hull }),
    frame = new T.Vector2();
  const bright = (u: T.IUniform<T.Color>, most: number) => (c: T.Color) => c.copy(u.value).multiplyScalar(1 / most),
    beacon = createBeacon({
      renderer,
      scene,
      group,
      lamps: [
        bright(U.uLampMast, 22),
        bright(U.uLampOut, 24),
        (c) => c.setRGB(1, 0.72, 0.42).multiplyScalar(lit * dip),
      ],
    });

  const s = {} as StrutPose,
    middle = new T.Vector3(),
    warm = new T.Color(1, 0.76, 0.5),
    amber = new T.Color(1, 0.46, 0.12);
  let drawn = 99;
  const sunAt = new T.Vector3();
  let lit = 0.5,
    near = 0.0007,
    guide = 0,
    dip = 1,
    hold = 0,
    sink = 1,
    seed = 4211;
  const luck = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  return {
    group,
    hull,
    bake,
    paint,
    own,
    loose,
    pose(this: PodModel, angle) {
      hinge.rotation.x = -angle;
      strut(angle, s);
      rods.position.y = s.y;
      rods.position.z = s.z;
      sleeves.rotation.x = rods.rotation.x = s.lean;
      this.angle = angle;
    },
    update(this: PodModel, dt, { open, storm, within, now, far = 0, eye }) {
      for (const [i, b] of bolts.entries()) b.visible = far < (i === 1 ? 9 : 22) * (quality ? 1 : 0.55);
      cabin.visible = far < 60;
      group.updateWorldMatrix(true, false);
      U.uPod.value.copy(group.matrixWorld).invert();
      U.uDoor.value = open;
      U.uDust.value = ease(U.uDust.value, storm, dt, 0.4);
      const day = world.light.sunColor?.value,
        bright = day ? clamp((day.r + day.g + day.b) / 20, 0, 1) : 1;
      if (dt && hold <= 0 && luck() < dt * storm * 0.8) {
        hold = 0.08 + 0.16 * luck();
        sink = 0.38 + 0.4 * luck();
      }
      hold -= dt;
      dip = ease(dip, hold > 0 ? sink : 1, dt, hold > 0 ? 17 : 5);
      const tremble = 1 - storm * 0.05 * (Math.sin(now * 61) * Math.sin(now * 23.7));
      lit = ease(lit, 0.55 + 0.45 * (1 - bright), dt, 1.2);
      const k = lit * dip * tremble;
      U.uLampIn.value.copy(warm).multiplyScalar(96 * k);
      near = ease(near, 0.0008 + 0.0056 * (1 - bright), dt, 1.2);
      U.uBulbK.value.y = near;
      guide = ease(guide, clamp((1 - bright) * 1.4 + storm, 0, 1), dt, 1.1);
      U.uLampOut.value.copy(warm).multiplyScalar(0.12 + 26 * guide * (0.6 + 0.4 * dip));
      const beat = Math.pow(0.5 + 0.5 * Math.sin(now * 2.6), 6);
      U.uLampMast.value.copy(amber).multiplyScalar(0.1 + (1.5 + 32 * guide) * beat);
      loose.update(dt, { storm, within, tall: renderer.getDrawingBufferSize(frame).y });
      beacon.update(dt, { eye, storm, within, open });
      glass.update(dt, storm, now);
      screen.update(k, within);
      const sun = world.light.sunDirection.value;
      if (Math.abs(this.angle! - drawn) > 0.0018 || sunAt.distanceToSquared(sun) > 1e-6) {
        drawn = this.angle!;
        sunAt.copy(sun);
        middle.set(0, 1.75, 0.55).applyMatrix4(group.matrixWorld);
        own.draw(group, middle);
      }
    },
    glow(p, k, win, toWin, room, bulb, toBulb) {
      if (bulb) {
        toBulb!.copy(U.uBulb.value[1]).applyMatrix4(group.matrixWorld).sub(p);
        const l = toBulb!.lengthSq();
        toBulb!.divideScalar(Math.sqrt(l) || 1);
        bulb.copy(U.uLampIn.value).multiplyScalar((k * 0.75 * U.uBulbK.value.y) / (l + 0.06));
      }
      const L = world.light,
        g = L.groundColor.value,
        s = L.skyColor.value,
        h = L.hazeColor?.value ?? s,
        A = U.uAdapt.value;
      toWin
        .set(0, (PANE.low + PANE.high) / 2, -HULL.deep)
        .applyMatrix4(group.matrixWorld)
        .sub(p);
      const far = toWin.length(),
        size = (4 * PANE.half * (PANE.high - PANE.low)) / 2;
      toWin.divideScalar(far || 1);
      for (const c of ['r', 'g', 'b'] as const) {
        const through = g[c] * 0.5 + (s[c] * 0.45 + h[c] * 0.55) * 0.55;
        win[c] = (k * A * through * size) / (Math.PI * (far * far + 0.5));
        room[c] = k * (A * through * 0.035 + U.uLampIn.value[c] * 0.028);
      }
      return k;
    },
    dispose() {
      group.traverse((o) => (o as T.Mesh).geometry?.dispose());
      paint.dispose();
      own.dispose();
      bake.dispose();
      marks.dispose();
      glass.dispose();
      loose.dispose();
      beacon.dispose();
      screen.dispose();
    },
  };
}
