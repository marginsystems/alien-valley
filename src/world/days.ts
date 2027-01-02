import * as THREE from 'three';
import { bytes, json, surface } from './load.ts';
import { thrift } from '../animal/thrift.ts';
import type { MakeEnvironment } from './sky.ts';
import type { DayLight, LandMaps, Quat, Rgb } from './types.ts';

export const HOURS = 3;
const FILM: Quat = [1.2, 0.97, 0.68, 0.7];
const PIECE = 2 ** 21;

export interface SkyInfo {
  base: [number, number];
  detail: number;
  sun: { azimuth: number; elevation: number; irradiance: Rgb };
  skyIrradiance: Rgb;
  horizon: Rgb;
  haze?: number;
  film?: Quat;
  grains?: number;
}

export interface HourLight extends Omit<DayLight, 'target'> {
  density: number;
  film: THREE.Vector4;
  grains: number;
}

type Picture = Uint8Array<ArrayBuffer>;

export interface Hour extends HourLight {
  info: SkyInfo;
  direction: THREE.Vector3;
  smooth: THREE.DataTexture;
  target: THREE.WebGLRenderTarget;
  detail: Picture;
  near: Picture;
  far: Picture;
  stones: Uint8Array;
}

interface Asked {
  file: Blob;
  one: boolean;
  other: Blob | null;
  side: number;
  yes: (data: Picture) => void;
  no: (reason: unknown) => void;
}

export interface Unpacker {
  ask(file: Blob, one?: boolean, other?: Blob | null, side?: number): Promise<Picture>;
  rest(): void;
  close(): void;
}

export interface Days {
  readonly today: number;
  prepare(step: number): Promise<Hour>;
  set(step: number, atOnce?: boolean): boolean;
  update(): void;
  dispose(): void;
}

interface Unpacked {
  id: number;
  data?: Picture;
}

export interface Piece {
  layer: number;
  y: number;
  rows: number;
  last?: boolean;
}

type PieceMap = THREE.DataTexture | THREE.DataArrayTexture;

export interface DaysOptions {
  renderer: THREE.WebGLRenderer;
  assets: string;
  soil: Rgb;
  density: number;
  first: Hour;
  land: Pick<LandMaps, 'uLandNear' | 'uLandFar'>;
  rocks: { shade(stones: Uint8Array): void };
  skyDetail: THREE.DataTexture;
  environment: MakeEnvironment;
  turn: (hour: Hour, step: number, atOnce?: boolean) => void;
}

async function unpack(file: Blob, one: boolean, other: Blob | null, side: number) {
  const read = async (f: Blob) => {
    const image = await createImageBitmap(f, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }),
      width = side || image.width,
      height = side || image.height;
    const canvas = new OffscreenCanvas(width, height),
      pen = canvas.getContext('2d', { willReadFrequently: true })!;
    pen.drawImage(image, 0, 0, width, height);
    image.close();
    const data = new Uint8Array(pen.getImageData(0, 0, width, height).data.buffer);
    canvas.width = canvas.height = 1;
    return data;
  };
  const all = await read(file);
  if (!one) return all;
  const more = other ? await read(other) : null,
    n = all.length / 4,
    out = new Uint8Array(more ? n * 2 : n);
  if (more)
    for (let i = 0; i < n; i++) {
      out[i * 2] = all[i * 4];
      out[i * 2 + 1] = more[i * 4];
    }
  else for (let i = 0; i < n; i++) out[i] = all[i * 4];
  return out;
}
export function unpacker(): Unpacker {
  const asked = new Map<number, Asked>();
  let worker: Worker | null | undefined,
    id = 0;
  const here: (a: Asked) => void = (a) => unpack(a.file, a.one, a.other, a.side).then(a.yes, a.no);
  const give = () => {
    const all = [...asked.values()];
    asked.clear();
    worker?.terminate();
    worker = null;
    all.forEach(here);
  };
  function hire() {
    const url = URL.createObjectURL(
      new Blob(
        [
          `const unpack = ${unpack}; onmessage = ({ data: { file, one, other, side, id } }) => unpack(file, one, other, side).then(data => postMessage({ id, data }, [data.buffer]), () => postMessage({ id }));`,
        ],
        { type: 'text/javascript' },
      ),
    );
    try {
      worker = new Worker(url);
    } catch {
      worker = null;
      return;
    } finally {
      URL.revokeObjectURL(url);
    }
    worker.onmessage = ({ data: { id, data } }: MessageEvent<Unpacked>) => {
      const a = asked.get(id);
      asked.delete(id);
      if (a) data ? a.yes(data) : here(a);
    };
    worker.onerror = (e) => {
      e.preventDefault?.();
      give();
    };
  }
  return {
    ask: (file, one = false, other = null, side = 0) =>
      new Promise((yes, no) => {
        const a = { file, one, other, side, yes, no };
        if (worker === undefined) hire();
        if (!worker) return here(a);
        asked.set(++id, a);
        worker.postMessage({ file, one, other, side, id });
      }),
    rest() {
      if (!asked.size) {
        worker?.terminate();
        worker = undefined;
      }
    },
    close() {
      worker?.terminate();
      worker = null;
    },
  };
}

export const towards = ({ azimuth, elevation }: Pick<SkyInfo['sun'], 'azimuth' | 'elevation'>): THREE.Vector3 =>
  new THREE.Vector3(
    Math.cos(elevation) * Math.cos(azimuth),
    Math.sin(elevation),
    Math.cos(elevation) * Math.sin(azimuth),
  );

export function lightOf(info: SkyInfo, soil: Rgb, density: number): HourLight {
  const sun = info.sun.irradiance,
    sky = info.skyIrradiance,
    strength = Math.max(...sun),
    up = Math.sin(info.sun.elevation);
  return {
    sun: new THREE.Color(...sun),
    sky: new THREE.Color(...(sky.map((v) => v / Math.PI) as Rgb)),
    haze: new THREE.Color(...info.horizon),
    density: info.haze ?? density,
    film: new THREE.Vector4(...(info.film ?? FILM)),
    grains: info.grains ?? 0,
    ground: new THREE.Color(...(soil.map((a, i) => (a / Math.PI) * (sun[i] * up * 0.92 + sky[i])) as Rgb)),
    lamp: new THREE.Color(...(sun.map((v) => v / strength) as Rgb)),
    strength,
  };
}

export function pieces(width: number, height: number, layers = 1, most = PIECE): Piece[] {
  const rows = Math.max(1, Math.floor(most / (width * 4))),
    out: Piece[] = [];
  for (let layer = 0; layer < layers; layer++)
    for (let y = 0; y < height; y += rows) out.push({ layer, y, rows: Math.min(rows, height - y) });
  out[out.length - 1].last = true;
  return out;
}

export function createDays({
  renderer,
  assets,
  soil,
  density,
  first,
  land,
  rocks,
  skyDetail,
  environment,
  turn,
}: DaysOptions): Days {
  const hands = unpacker(),
    ready: (Hour | null)[] = [first],
    coming: (Promise<Hour> | null)[] = [Promise.resolve(first)],
    work: (() => void)[] = [],
    at = new THREE.Vector3();
  let today = 0;

  async function open(step: number) {
    const name = `${assets}day${step}`,
      file = async (n: string) => new Blob([await bytes(name + n)], { type: 'image/webp' });
    const [info, base, detail, near, far, stones] = await Promise.all([
      json<SkyInfo>(`${name}.json`),
      bytes(`${name}_sky.bin`),
      file('_sky.webp').then((f) => hands.ask(f)),
      file('_near.webp').then((f) => hands.ask(f, true)),
      file('_far.webp').then((f) => hands.ask(f, true)),
      bytes(`${name}_stones.bin`),
    ]);
    const hour = {
      info,
      direction: towards(info.sun),
      ...lightOf(info, soil, density),
      detail,
      near,
      far,
      stones: new Uint8Array(stones),
      smooth: smoothSky(info, base),
    } as Hour;
    hour.target = environment(hour.smooth, hour.direction, hour.ground);
    ready[step] = hour;
    if (thrift.on) hands.rest();
    return hour;
  }

  function send(texture: PieceMap, { layer, y, rows, last }: Piece) {
    const { width, height, data } = texture.image,
      from = (layer * height + y) * width * 4;
    const part = new THREE.DataTexture(data!.subarray(from, from + rows * width * 4), width, rows);
    texture.generateMipmaps = !!last;
    renderer.copyTextureToTexture(part, texture, null, at.set(0, y, layer));
  }
  function shade(texture: PieceMap, sun: Uint8Array, piece: Piece) {
    const { width, height, data } = texture.image;
    for (let i = (piece.layer * height + piece.y) * width, end = i + piece.rows * width; i < end; i++)
      data![i * 4 + 2] = sun[i];
    send(texture, piece);
  }

  const days: Days = {
    get today() {
      return today;
    },
    prepare(step) {
      if (!(step >= 0 && step < HOURS)) return Promise.reject(new Error(`There is no hour ${step}`));
      return (coming[step] ??= open(step).catch((error: unknown) => {
        coming[step] = null;
        throw error;
      }));
    },
    set(step, atOnce) {
      if (step === today) {
        if (atOnce) while (work.length) work.shift()!();
        return true;
      }
      const hour = ready[step];
      if (!hour) {
        days.prepare(step).catch(() => {});
        return false;
      }
      const was = today;
      today = step;
      work.length = 0;
      turn(hour, step, atOnce);
      rocks.shade(hour.stones);
      skyDetail.image.data = hour.detail;
      const near = land.uLandNear.value,
        far = land.uLandFar.value;
      for (const p of pieces(near.image.width, near.image.height)) work.push(() => shade(near, hour.near, p));
      for (const p of pieces(far.image.width, far.image.height, 3)) work.push(() => shade(far, hour.far, p));
      for (const p of pieces(skyDetail.image.width, skyDetail.image.height)) work.push(() => send(skyDetail, p));
      if (atOnce) while (work.length) work.shift()!();
      if (was && was !== step) {
        const old = ready[was]!;
        ready[was] = coming[was] = null;
        old.target.dispose();
        old.smooth.dispose();
      }
      return true;
    },
    update() {
      work.shift()?.();
    },
    dispose() {
      hands.close();
      for (const h of ready)
        if (h && h !== first) {
          h.target.dispose();
          h.smooth.dispose();
        }
    },
  };
  return days;
}

export function smoothSky(info: Pick<SkyInfo, 'base'>, base: ArrayBuffer): THREE.DataTexture {
  const [w, h] = info.base,
    rgb = new Uint16Array(base),
    rgba = new Uint16Array(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    rgba[i * 4] = rgb[i * 3];
    rgba[i * 4 + 1] = rgb[i * 3 + 1];
    rgba[i * 4 + 2] = rgb[i * 3 + 2];
    rgba[i * 4 + 3] = 0x3c00;
  }
  const t = surface(new THREE.DataTexture(rgba, w, h, THREE.RGBAFormat, THREE.HalfFloatType), { mips: false });
  t.wrapS = THREE.RepeatWrapping;
  return t;
}
