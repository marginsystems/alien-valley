import * as T from 'three';
import type { Point } from './types.ts';

export const WINDOW = { points: 192, cell: 0.28 };
export const FAN = { directions: 96, distances: 48, halfAngle: 0.62, reach: 26.4 };

const TOTAL = WINDOW.points * WINDOW.points;
const NEVER = -(2 ** 30);
const toHalf = (value: number): number => T.DataUtils.toHalfFloat(value);
const wrapIndex = (value: number, size: number): number => ((value % size) + size) % size;

function heightTexture(data: Uint16Array<ArrayBuffer>, width: number, height: number, wrap: T.Wrapping): T.DataTexture {
  const texture = new T.DataTexture(data, width, height, T.RedFormat, T.HalfFloatType);
  texture.wrapS = texture.wrapT = wrap;
  texture.minFilter = texture.magFilter = T.LinearFilter;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
  return texture;
}

export class HeightWindow {
  owner: object | null = null;
  base = 0;
  declare readonly heights: T.DataTexture;
  declare readonly horizon: T.DataTexture;
  private readonly heightAt: (x: number, z: number) => number;
  private readonly metres = new Float32Array(TOTAL);
  private readonly seats = new Int32Array(TOTAL).fill(NEVER);
  private readonly heightData = new Uint16Array(TOTAL);
  private readonly horizonData = new Uint16Array(FAN.directions * FAN.distances);
  private cursor = 0;
  private complete = false;
  private cornerX = 0;
  private cornerZ = 0;

  constructor(heightAt: (x: number, z: number) => number) {
    this.heightAt = heightAt;
    this.heights = heightTexture(this.heightData, WINDOW.points, WINDOW.points, T.RepeatWrapping);
    this.horizon = heightTexture(this.horizonData, FAN.directions, FAN.distances, T.ClampToEdgeWrapping);
  }

  assign(owner: object, base: number): void {
    this.owner = owner;
    this.base = base;
    this.seats.fill(NEVER);
    this.cursor = 0;
    this.complete = false;
  }

  release(): void {
    this.owner = null;
  }

  fill(x: number, z: number, budget: number): boolean {
    const { points, cell } = WINDOW;
    const cornerX = Math.round(x / cell) - points / 2;
    const cornerZ = Math.round(z / cell) - points / 2;
    if (this.complete && cornerX === this.cornerX && cornerZ === this.cornerZ) return true;
    this.cornerX = cornerX;
    this.cornerZ = cornerZ;
    let sampled = 0;
    let visited = 0;
    for (; visited < TOTAL && sampled < budget; visited++) {
      const column = this.cursor % points;
      const row = Math.floor(this.cursor / points);
      const gridX = cornerX + wrapIndex(column - cornerX, points);
      const gridZ = cornerZ + wrapIndex(row - cornerZ, points);
      const seat = gridX * 32768 + gridZ;
      if (this.seats[this.cursor] !== seat) {
        const height = this.heightAt(gridX * cell, gridZ * cell);
        this.seats[this.cursor] = seat;
        this.metres[this.cursor] = height;
        this.heightData[this.cursor] = toHalf(T.MathUtils.clamp(height - this.base, -400, 400));
        sampled++;
      }
      this.cursor = (this.cursor + 1) % TOTAL;
    }
    if (sampled > 0) this.heights.needsUpdate = true;
    this.complete = visited === TOTAL;
    return this.complete;
  }

  castHorizon(eye: Point, yaw: number): void {
    const { directions, distances, halfAngle, reach } = FAN;
    for (let i = 0; i < directions; i++) {
      const angle = yaw + (((i + 0.5) / directions) * 2 - 1) * halfAngle;
      const sin = Math.sin(angle);
      const cos = Math.cos(angle);
      let steepest = -60;
      for (let j = 0; j < distances; j++) {
        this.horizonData[j * directions + i] = toHalf(steepest);
        for (const offset of [0.25, 0.75]) {
          const distance = ((j + offset) / distances) * reach;
          if (distance < 0.7) continue;
          const rise = this.sample(eye.x + sin * distance, eye.z + cos * distance) - eye.y;
          steepest = Math.max(steepest, rise / distance);
        }
      }
    }
    this.horizon.needsUpdate = true;
  }

  dispose(): void {
    this.heights.dispose();
    this.horizon.dispose();
  }

  private sample(x: number, z: number): number {
    const { points, cell } = WINDOW;
    const u = x / cell;
    const v = z / cell;
    const column = Math.floor(u);
    const row = Math.floor(v);
    const shareX = u - column;
    const shareZ = v - row;
    const left = wrapIndex(column, points);
    const right = (left + 1) % points;
    const top = wrapIndex(row, points) * points;
    const bottom = (top + points) % TOTAL;
    const { metres } = this;
    const near = metres[top + left]! * (1 - shareX) + metres[top + right]! * shareX;
    const far = metres[bottom + left]! * (1 - shareX) + metres[bottom + right]! * shareX;
    return near * (1 - shareZ) + far * shareZ;
  }
}
