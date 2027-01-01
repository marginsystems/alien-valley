import * as T from 'three';
import type { ProbeGrid } from './mesh.ts';
import { GROUPS, LAMPS, type Group, type Lamp } from './names.ts';

export type GroupColours = Record<Group, T.Color>;

const emptyColours = (): GroupColours => ({
  main: new T.Color(0),
  accent: new T.Color(0),
  screens: new T.Color(0),
  front: new T.Color(0),
  rear: new T.Color(0),
  floor: new T.Color(0),
  window: new T.Color(0),
  hatch: new T.Color(0),
  sun: new T.Color(0),
});

function volume(size: T.Vector3): T.Data3DTexture {
  const texture = new T.Data3DTexture(new Float32Array(size.x * size.y * size.z * 4), size.x, size.y, size.z);
  texture.format = T.RGBAFormat;
  texture.type = T.FloatType;
  texture.minFilter = T.LinearFilter;
  texture.magFilter = T.LinearFilter;
  return texture;
}

export class LightMix {
  readonly colours: GroupColours = emptyColours();
  readonly lamps = LAMPS.map(() => new T.Color(0));
  readonly weights = GROUPS.map(() => new T.Vector3());
  declare readonly volumes: T.Data3DTexture[];
  declare private readonly probes: ProbeGrid;
  declare private readonly top: number[];

  constructor(probes: ProbeGrid, top: number[]) {
    this.probes = probes;
    this.top = top;
    this.volumes = [0, 1, 2].map(() => volume(probes.size));
  }

  lamp(name: Lamp): T.Color {
    return this.lamps[LAMPS.indexOf(name)];
  }

  apply(): void {
    GROUPS.forEach((group, i) => {
      const { r, g, b } = this.colours[group];
      this.weights[i].set(r, g, b).multiplyScalar(this.top[i]);
    });
    this.fill(0, (colour) => colour.r);
    this.fill(1, (colour) => colour.g);
    this.fill(2, (colour) => colour.b);
  }

  dispose(): void {
    for (const texture of this.volumes) texture.dispose();
  }

  private fill(channel: number, pick: (colour: T.Color) => number): void {
    const texture = this.volumes[channel];
    const out = texture.image.data as Float32Array;
    out.fill(0);
    GROUPS.forEach((group, i) => {
      const weight = pick(this.colours[group]);
      if (weight === 0) return;
      const values = this.probes.values[i];
      for (let k = 0; k < out.length; k++) out[k] += values[k] * weight;
    });
    texture.needsUpdate = true;
  }
}
