import * as T from 'three';
import { Pass } from './pass.ts';

export type Fetch = (name: string) => Promise<Response>;

async function bitmap(fetchFile: Fetch, name: string): Promise<ImageBitmap> {
  const response = await fetchFile(name);
  if (!response.ok) throw new Error(`The cabin did not load: ${name} ${response.status}`);
  return createImageBitmap(await response.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
}

export async function loadPicture(fetchFile: Fetch, name: string): Promise<T.Texture> {
  const texture = new T.Texture(await bitmap(fetchFile, name));
  texture.flipY = false;
  texture.colorSpace = T.NoColorSpace;
  texture.generateMipmaps = false;
  texture.minFilter = T.LinearFilter;
  texture.magFilter = T.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

export function closePicture(texture: T.Texture): void {
  const image = texture.image as unknown;
  if (image instanceof ImageBitmap) image.close();
  texture.dispose();
}

export function layers(size: number, depth: number, anisotropy: number): T.WebGLArrayRenderTarget {
  const target = new T.WebGLArrayRenderTarget(size, size, depth, { depthBuffer: false, generateMipmaps: false });
  target.texture.minFilter = T.LinearMipmapLinearFilter;
  target.texture.magFilter = T.LinearFilter;
  target.texture.wrapS = T.RepeatWrapping;
  target.texture.wrapT = T.RepeatWrapping;
  target.texture.anisotropy = anisotropy;
  return target;
}

const SURFACE = `
  uniform sampler2D uFirst, uSecond;
  out vec4 colour;
  void main() {
    vec2 at = vec2(vUv.x, 1. - vUv.y);
    vec4 first = texture(uFirst, at), second = texture(uSecond, at);
    colour = vec4(first.r * sqrt(mix(.45, 1., first.b)), first.g, second.rg);
  }`;

const SHEET = `
  uniform sampler2D uFirst;
  uniform float uRow, uRows;
  out vec4 colour;
  void main() {
    colour = vec4(texture(uFirst, vec2(vUv.x, (uRow + 1. - vUv.y) / uRows)).rgb, 1.);
  }`;

export async function loadSurfaces(
  renderer: T.WebGLRenderer,
  fetchFile: Fetch,
  names: string[],
  size: number,
  anisotropy: number,
  done: () => void,
): Promise<T.WebGLArrayRenderTarget> {
  const target = layers(size, names.length, anisotropy);
  const uniforms = { uFirst: { value: null as T.Texture | null }, uSecond: { value: null as T.Texture | null } };
  const pass = new Pass(SURFACE, uniforms);
  for (const [layer, name] of names.entries()) {
    const [first, second] = await Promise.all([
      loadPicture(fetchFile, `${name}a.avif`),
      loadPicture(fetchFile, `${name}b.avif`),
    ]);
    uniforms.uFirst.value = first;
    uniforms.uSecond.value = second;
    target.texture.generateMipmaps = layer === names.length - 1;
    pass.render(renderer, target, layer);
    closePicture(first);
    closePicture(second);
    done();
  }
  pass.dispose();
  return target;
}

export async function loadSheet(
  renderer: T.WebGLRenderer,
  fetchFile: Fetch,
  name: string,
  size: number,
  anisotropy: number,
): Promise<T.WebGLArrayRenderTarget> {
  const sheet = await loadPicture(fetchFile, name);
  const image = sheet.image as ImageBitmap;
  const rows = image.height / image.width;
  const target = layers(size, rows, anisotropy);
  const uniforms = { uFirst: { value: sheet }, uRow: { value: 0 }, uRows: { value: rows } };
  const pass = new Pass(SHEET, uniforms);
  for (let row = 0; row < rows; row++) {
    uniforms.uRow.value = row;
    target.texture.generateMipmaps = row === rows - 1;
    pass.render(renderer, target, row);
  }
  closePicture(sheet);
  pass.dispose();
  return target;
}
