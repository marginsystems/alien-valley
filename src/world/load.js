// Fetching and unpacking what tools/world has baked.
import * as THREE from 'three';

export async function bytes(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  return r.arrayBuffer();
}

export const json = async url => JSON.parse(new TextDecoder().decode(await bytes(url)));

// A picture as raw RGBA, exactly as stored: no colour management, no alpha games.
export async function pixels(url) {
  const blob = new Blob([await bytes(url)], { type: url.endsWith('.avif') ? 'image/avif' : 'image/webp' });
  const image = await createImageBitmap(blob, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
  const canvas = new OffscreenCanvas(image.width, image.height);
  const pen = canvas.getContext('2d', { willReadFrequently: true });
  pen.drawImage(image, 0, 0);
  const { width, height } = image;
  image.close();
  return { width, height, data: pen.getImageData(0, 0, width, height).data };
}

export function surface(texture, { srgb = false, repeat = false, mips = true, anisotropy = 1 } = {}) {
  texture.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  texture.wrapS = texture.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = mips ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
  texture.generateMipmaps = mips;
  texture.anisotropy = anisotropy;
  texture.needsUpdate = true;
  return texture;
}

// Square layers stacked in one picture become the layers of a texture array.
export const layers = (p, options) =>
  surface(new THREE.DataArrayTexture(new Uint8Array(p.data.buffer, p.data.byteOffset, p.data.byteLength), p.width, p.width, p.height / p.width), options);
