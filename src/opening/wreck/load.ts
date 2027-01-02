import * as THREE from 'three';
import { sent } from '../../animal/thrift.ts';

export interface Part {
  position: Float32Array;
  normal: Int16Array;
  place: Uint16Array;
  tag: Uint8Array;
  index: Uint32Array;
  coarse: number;
}

export interface Mark {
  at: number[];
  u: number[];
  v: number[];
  rect: number[];
  ink: number[];
}

interface PartInfo {
  at: number;
  points: number;
  corners: number;
  coarse: number;
  low: number[];
  high: number[];
}

interface Picture {
  width: number;
  height: number;
  data: Uint8ClampedArray;
}

export type Tell = (bytes: number) => void;

export async function fetchBytes(url: string, tell: Tell): Promise<ArrayBuffer> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: ${response.status}`);
  const bytes = await response.arrayBuffer();
  tell(bytes.byteLength);
  return bytes;
}

function wideColumn(bytes: Uint8Array, at: number, points: number): Uint16Array {
  const out = new Uint16Array(points);
  let value = 0;
  for (let i = 0; i < points; i++) {
    const coded = bytes[at + i] | (bytes[at + points + i] << 8);
    value = (value + (coded & 1 ? -((coded + 1) >> 1) : coded >> 1)) & 65535;
    out[i] = value;
  }
  return out;
}

function narrowColumn(bytes: Uint8Array, at: number, points: number): Uint8Array {
  const out = new Uint8Array(points);
  let value = 0;
  for (let i = 0; i < points; i++) {
    value = (value + bytes[at + i]) & 255;
    out[i] = value;
  }
  return out;
}

function readIndex(bytes: Uint8Array, at: number, corners: number): Uint32Array {
  const out = new Uint32Array(corners);
  let value = 0;
  for (let i = 0; i < corners; i++) {
    const coded = bytes[at + i] | (bytes[at + corners + i] << 8) | (bytes[at + 2 * corners + i] << 16);
    value += coded & 1 ? -((coded + 1) >> 1) : coded >> 1;
    out[i] = value;
  }
  return out;
}

const signed = (value: number): number => (value > 32767 ? value - 65536 : value);

function readPart(bytes: Uint8Array, info: PartInfo): Part {
  const { points, corners, coarse, low, high } = info;
  const wide = Array.from({ length: 8 }, (_, c) => wideColumn(bytes, info.at + c * points * 2, points));
  const tags = info.at + points * 16;
  const narrow = Array.from({ length: 5 }, (_, c) => narrowColumn(bytes, tags + c * points, points));
  const position = new Float32Array(points * 3);
  const normal = new Int16Array(points * 4);
  const place = new Uint16Array(points * 2);
  const tag = new Uint8Array(points * 4);
  for (let i = 0; i < points; i++) {
    for (let c = 0; c < 3; c++) {
      position[i * 3 + c] = low[c] + (wide[c][i] / 65535) * (high[c] - low[c]);
      normal[i * 4 + c] = signed(wide[3 + c][i]);
    }
    normal[i * 4 + 3] = narrow[4][i] * 128;
    place[i * 2] = wide[6][i];
    place[i * 2 + 1] = wide[7][i];
    for (let c = 0; c < 4; c++) tag[i * 4 + c] = narrow[c][i];
  }
  return { position, normal, place, tag, index: readIndex(bytes, tags + points * 5, corners), coarse };
}

export async function loadParts(url: string, tell: Tell): Promise<Map<string, Part>> {
  const packed = new Blob([await fetchBytes(url, tell)]).stream().pipeThrough(new DecompressionStream('gzip'));
  const whole = new Uint8Array(await new Response(packed).arrayBuffer());
  const headLength = new DataView(whole.buffer).getUint32(0, true);
  const head = JSON.parse(new TextDecoder().decode(whole.subarray(4, 4 + headLength))) as {
    parts: Record<string, PartInfo>;
  };
  const body = whole.subarray(4 + headLength);
  return new Map(Object.entries(head.parts).map(([name, info]) => [name, readPart(body, info)]));
}

export async function loadMarks(url: string, tell: Tell): Promise<Mark[]> {
  return JSON.parse(new TextDecoder().decode(await fetchBytes(url, tell))) as Mark[];
}

async function loadPicture(url: string, widest: number, tell: Tell): Promise<Picture> {
  const type = url.endsWith('.avif') ? 'image/avif' : 'image/webp';
  const raw: ImageBitmapOptions = { colorSpaceConversion: 'none', premultiplyAlpha: 'none' };
  let image = await createImageBitmap(new Blob([await fetchBytes(url, tell)], { type }), raw);
  if (image.width > widest) {
    const whole = image;
    const resizeHeight = Math.round((whole.height * widest) / whole.width);
    image = await createImageBitmap(whole, { ...raw, resizeWidth: widest, resizeHeight, resizeQuality: 'medium' });
    whole.close();
  }
  const { width, height } = image;
  const canvas = new OffscreenCanvas(width, height);
  const pen = canvas.getContext('2d', { willReadFrequently: true });
  if (!pen) throw new Error(`No canvas for ${url}`);
  pen.drawImage(image, 0, 0);
  image.close();
  const { data } = pen.getImageData(0, 0, width, height);
  canvas.width = canvas.height = 1;
  return { width, height, data };
}

interface Finish {
  repeat?: boolean;
  anisotropy?: number;
}

function finish<Kind extends THREE.Texture>(texture: Kind, { repeat = false, anisotropy = 1 }: Finish): Kind {
  texture.wrapS = texture.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = anisotropy;
  texture.needsUpdate = true;
  sent(texture as THREE.Texture<{ data: unknown }>);
  return texture;
}

export async function loadChannels(
  url: string,
  channels: 1 | 2,
  widest: number,
  anisotropy: number,
  tell: Tell,
): Promise<THREE.DataTexture> {
  const { width, height, data } = await loadPicture(url, widest, tell);
  const kept = new Uint8Array(width * height * channels);
  for (let i = 0, o = 0; i < data.length; i += 4) for (let c = 0; c < channels; c++) kept[o++] = data[i + c];
  const format = channels === 1 ? THREE.RedFormat : THREE.RGFormat;
  const texture = new THREE.DataTexture(kept, width, height, format);
  texture.unpackAlignment = 1;
  return finish(texture, { anisotropy });
}

export async function loadSurfaces(
  reliefUrl: string,
  toneUrl: string,
  size: number,
  anisotropy: number,
  tell: Tell,
): Promise<THREE.DataArrayTexture> {
  const [relief, tone] = await Promise.all([loadPicture(reliefUrl, size, tell), loadPicture(toneUrl, size, tell)]);
  const data = new Uint8Array(relief.data.buffer, relief.data.byteOffset, relief.data.byteLength);
  for (let i = 0; i < data.length; i += 4) data[i + 3] = tone.data[i];
  const layers = new THREE.DataArrayTexture(data, relief.width, relief.width, relief.height / relief.width);
  return finish(layers, { repeat: true, anisotropy });
}
