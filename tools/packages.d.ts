declare module 'sharp' {
  export interface RawSize {
    width: number;
    height: number;
    channels: 1 | 2 | 3 | 4;
  }

  export interface Create extends RawSize {
    background: string;
  }

  export interface SharpOptions {
    raw?: RawSize;
    create?: Create;
  }

  export interface ResizeOptions {
    kernel?: 'nearest' | 'cubic' | 'mitchell' | 'lanczos2' | 'lanczos3';
  }

  export interface Layer {
    input: Buffer | { create: Create };
    left: number;
    top: number;
  }

  export interface Sharp {
    removeAlpha(): Sharp;
    greyscale(): Sharp;
    toColourspace(space: string): Sharp;
    resize(width: number, height: number, options?: ResizeOptions): Sharp;
    blur(sigma: number): Sharp;
    extract(region: { left: number; top: number; width: number; height: number }): Sharp;
    composite(layers: Layer[]): Sharp;
    raw(options?: { depth: 'uchar' | 'ushort' | 'float' }): Sharp;
    png(): Sharp;
    webp(options?: { quality?: number; effort?: number; smartSubsample?: boolean }): Sharp;
    avif(options?: { quality?: number; effort?: number; chromaSubsampling?: '4:2:0' | '4:4:4' }): Sharp;
    toBuffer(): Promise<Buffer>;
    toFile(file: string): Promise<{ size: number }>;
  }

  export default function sharp(input: string | Buffer | SharpOptions, options?: SharpOptions): Sharp;
}

declare module 'three-mesh-bvh' {
  import type { BufferGeometry, Intersection, Ray, Side } from 'three';

  export class MeshBVH {
    constructor(geometry: BufferGeometry);
    raycastFirst(ray: Ray, side?: Side): Intersection | null;
  }
}
