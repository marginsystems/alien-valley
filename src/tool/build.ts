import * as T from 'three';
import { once, sent } from '../animal/thrift.ts';
import { buildTool, LCD } from './shape.ts';
import { createToolPaint, type HandUniforms, type ToolPaint } from './paint.ts';
import { createOwnShadow } from '../pod/own.ts';
import { M } from '../pod/model.ts';
import type { World } from '../world/types.ts';
import type { ToolGlove } from './types.ts';

export interface Hand {
  group: T.Group;
  paint: ToolPaint;
  glove: ToolGlove;
  uniforms: HandUniforms;
  triangles: number;
  shade(sun: T.Vector3): void;
  dispose(): void;
}

export interface HandOptions {
  renderer: T.WebGLRenderer;
  world: Pick<World, 'light'>;
  sheet: T.Texture;
  assets?: string;
}

const attribute = (g: T.BufferGeometry, n: string, a: T.TypedArray, size: number, even?: boolean) =>
  g.setAttribute(n, once(new T.BufferAttribute(a, size, even)));
async function readBake(url: string, mark: number) {
  const [about, blob] = await Promise.all([
      fetch(`${url}scanner.json`).then((r) => r.json() as Promise<{ size: number; mark: number }>),
      fetch(`${url}scanner.webp`).then((r) => r.blob()),
    ]),
    size = about.size,
    bitmap = await createImageBitmap(blob, {
      colorSpaceConversion: 'none',
    }),
    canvas = document.createElement('canvas');
  canvas.width = size * 2;
  canvas.height = size;
  const pen = canvas.getContext('2d', { willReadFrequently: true })!;
  pen.drawImage(bitmap, 0, 0);
  bitmap.close();
  const a = pen.getImageData(0, 0, size, size).data,
    b = pen.getImageData(size, 0, size, size).data,
    two = new Uint8Array(size * size * 2);
  for (let i = 0; i < size * size; i++) {
    two[i * 2] = a[i * 4];
    two[i * 2 + 1] = b[i * 4];
  }
  canvas.width = canvas.height = 1;
  const t = new T.DataTexture(two, size, size, T.RGFormat);
  t.magFilter = T.LinearFilter;
  t.generateMipmaps = true;
  t.minFilter = T.LinearMipmapLinearFilter;
  t.needsUpdate = true;
  if (about.mark !== mark)
    console.warn('The baked light of the scanner is older than its shape: run tools/pod/bake.sh');
  return sent(t);
}
async function readGlove(url: string) {
  const b = await (await fetch(`${url}glove.bin`)).arrayBuffer(),
    [n, f] = new Uint32Array(b, 0, 2),
    g = new T.BufferGeometry(),
    p = new Int16Array(b, 8, n * 4),
    at = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) at[i * 3 + k] = p[i * 4 + k] / 60000;
  attribute(g, 'position', at, 3);
  attribute(g, 'normal', new Int8Array(b, 8 + n * 8, n * 4), 4, true);
  attribute(g, 'tag', new Uint8Array(b, 8 + n * 12, n * 4), 4, true);
  g.setIndex(once(new T.BufferAttribute(new Uint32Array(b, 8 + n * 16, f), 1)));
  g.computeBoundingSphere();
  return g;
}
export async function buildHand({
  renderer,
  world,
  sheet,
  assets = `${import.meta.env?.BASE_URL ?? '/'}pod/`,
}: HandOptions): Promise<Hand> {
  const model = buildTool(),
    bin = model.bins.tool,
    own = createOwnShadow({ renderer, world, size: 1024, reach: 0.2 }),
    [bake, soft] = await Promise.all([readBake(assets, model.mark), readGlove(assets)]);
  const paint = createToolPaint({
      world,
      bake,
      own,
      sheet,
      anisotropy: Math.min(8, renderer.capabilities.getMaxAnisotropy()),
    }),
    U = paint.uniforms,
    g = new T.BufferGeometry();
  attribute(g, 'position', bin.position, 3);
  attribute(g, 'normal', bin.normal, 3);
  attribute(g, 'uv', bin.uv, 2);
  attribute(g, 'bakeUv', bin.uv2, 2);
  attribute(g, 'tag', bin.tag, 4, true);
  g.setIndex(once(new T.BufferAttribute(bin.index, 1)));
  g.computeBoundingSphere();
  const glass = new T.PlaneGeometry(LCD.w, LCD.h);
  glass.translate(0, LCD.y, LCD.z);
  attribute(glass, 'bakeUv', glass.attributes.uv.array as T.TypedArray, 2);
  attribute(glass, 'tag', new Uint8Array([1, 2, 3, 4].flatMap(() => [M.plastic, 255, 128, 0])), 4, true);
  const group = new T.Group(),
    parts = [new T.Mesh(g, paint.body), new T.Mesh(glass, paint.lcd), new T.Mesh(soft, paint.cloth)],
    casters = new T.Group();
  for (const m of parts) {
    m.receiveShadow = true;
    group.add(m);
  }
  for (const k of [g, soft]) {
    const c = new T.Mesh(k, paint.body);
    c.castShadow = true;
    c.frustumCulled = false;
    casters.add(c);
  }
  const middle = new T.Vector3(0.01, -0.05, 0.02),
    sun = new T.Vector3(),
    was = new T.Vector3(),
    pos = new T.Vector3(),
    scale = new T.Vector3(),
    turn = new T.Quaternion();
  return {
    group,
    paint,
    glove: { geometry: soft, grain: U.uGrain },
    uniforms: U,
    triangles: (bin.index.length + soft.index!.count) / 3,
    shade(world2) {
      sun.copy(world2);
      group.matrixWorld.decompose(pos, turn, scale);
      sun.applyQuaternion(turn.invert());
      if (sun.distanceToSquared(was) < 4e-6) return;
      was.copy(sun);
      U.uSunIn.value.copy(sun);
      own.draw(casters, middle, sun);
    },
    dispose() {
      for (const m of parts) m.geometry.dispose();
      paint.dispose();
      own.dispose();
      bake.dispose();
    },
  };
}
