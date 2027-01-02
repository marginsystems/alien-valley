import {
  Data3DTexture,
  DataUtils,
  HalfFloatType,
  LinearFilter,
  LinearMipmapLinearFilter,
  RedFormat,
  RepeatWrapping,
  RGFormat,
  SRGBColorSpace,
  Texture,
} from 'three';

const SIDE = 96;
const COLUMNS = 12;

export async function loadImage(url: string, widest = Infinity): Promise<ImageBitmap> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: ${response.status}`);
  const plain: ImageBitmapOptions = { colorSpaceConversion: 'none', premultiplyAlpha: 'none' };
  const whole = await createImageBitmap(await response.blob(), plain);
  if (whole.width <= widest) return whole;
  const small = await createImageBitmap(whole, {
    ...plain,
    resizeWidth: widest,
    resizeHeight: widest,
    resizeQuality: 'medium',
  });
  whole.close();
  return small;
}

export function mapTexture(bitmap: ImageBitmap, kind: 'colour' | 'grey', anisotropy: number): Texture {
  const texture = new Texture(bitmap);
  texture.flipY = false;
  texture.generateMipmaps = true;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.anisotropy = anisotropy;
  if (kind === 'grey') {
    texture.format = RedFormat;
    texture.unpackAlignment = 1;
  } else {
    texture.colorSpace = SRGBColorSpace;
  }
  texture.onUpdate = () => {
    bitmap.close();
    texture.onUpdate = null;
  };
  texture.needsUpdate = true;
  return texture;
}

function unpackBillows(bitmap: ImageBitmap): Uint8Array<ArrayBuffer> {
  const { width, height } = bitmap;
  const canvas = new OffscreenCanvas(width, height);
  const pen = canvas.getContext('2d', { willReadFrequently: true });
  if (!pen) throw new Error('This browser has no 2D canvas to unpack billows.webp');
  pen.drawImage(bitmap, 0, 0);
  const { data } = pen.getImageData(0, 0, width, height);
  bitmap.close();
  canvas.width = canvas.height = 1;

  const out = new Uint8Array(SIDE ** 3 * 2);
  let to = 0;
  for (let z = 0; z < SIDE; z++) {
    const top = Math.floor(z / COLUMNS) * SIDE;
    const left = (z % COLUMNS) * SIDE;
    for (let y = 0; y < SIDE; y++) {
      const row = (top + y) * width + left;
      for (let x = 0; x < SIDE; x++) {
        out[to++] = data[(row + x) * 4];
        out[to++] = data[(row + x + COLUMNS * SIDE) * 4];
      }
    }
  }
  return out;
}

function toHalfFloats(bytes: Uint8Array): Uint16Array<ArrayBuffer> {
  const steps = Uint16Array.from({ length: 256 }, (_, i) => DataUtils.toHalfFloat(i / 255));
  const out = new Uint16Array(bytes.length);
  bytes.forEach((byte, i) => (out[i] = steps[byte]));
  return out;
}

export function billowsTexture(bitmap: ImageBitmap): Data3DTexture {
  const texture = new Data3DTexture(toHalfFloats(unpackBillows(bitmap)), SIDE, SIDE, SIDE);
  texture.type = HalfFloatType;
  texture.format = RGFormat;
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.wrapR = RepeatWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.unpackAlignment = 1;
  texture.needsUpdate = true;
  return texture;
}
