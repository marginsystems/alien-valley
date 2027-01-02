import * as T from 'three';
import { thrift } from '../../animal/thrift.ts';
import { GROUPS } from './names.ts';
import type { LightMix } from './mix.ts';
import { Pass } from './pass.ts';
import { closePicture, loadPicture, type Fetch } from './textures.ts';

const FRAGMENT = `
  uniform sampler2D uSheets[4];
  uniform vec3 uWeight[9];
  out vec4 colour;
  void main() {
    vec3 a = texture(uSheets[0], vUv).rgb, b = texture(uSheets[1], vUv).rgb;
    vec3 c = texture(uSheets[2], vUv).rgb, tone = texture(uSheets[3], vUv).rgb;
    a *= a; b *= b; c *= c; tone *= tone * 3.;
    vec3 sum = uWeight[0] * a.r + uWeight[1] * a.g + uWeight[2] * a.b;
    sum += uWeight[3] * b.r + uWeight[4] * b.g + uWeight[5] * b.b;
    sum += uWeight[6] * c.r + uWeight[7] * c.g + uWeight[8] * c.b;
    colour = vec4(sum * tone, 1.);
  }`;

export class Reflections {
  declare readonly target: T.WebGLRenderTarget;
  declare private readonly sheets: T.Texture[];
  declare private readonly top: number[];
  private readonly weight = GROUPS.map(() => new T.Vector3());
  declare private readonly pass: Pass;

  private constructor(sheets: T.Texture[], top: number[]) {
    this.sheets = sheets;
    this.top = top;
    const { width, height } = sheets[0].image as ImageBitmap;
    this.target = new T.WebGLRenderTarget(width, height, { type: T.HalfFloatType, depthBuffer: false });
    this.pass = new Pass(FRAGMENT, { uSheets: { value: sheets }, uWeight: { value: this.weight } });
  }

  static async load(fetchFile: Fetch): Promise<Reflections> {
    const [top, ...sheets] = await Promise.all([
      fetchFile('round.json').then((response) => response.json() as Promise<number[]>),
      loadPicture(fetchFile, 'round0.avif'),
      loadPicture(fetchFile, 'round1.avif'),
      loadPicture(fetchFile, 'round2.avif'),
      loadPicture(fetchFile, 'round3.webp'),
    ]);
    if (thrift.on) {
      for (const sheet of sheets) {
        sheet.onUpdate = () => {
          const image = sheet.image as { close?: () => void } | null;
          image?.close?.();
          sheet.onUpdate = null;
        };
      }
    }
    return new Reflections(sheets, top);
  }

  mix(renderer: T.WebGLRenderer, light: LightMix): void {
    GROUPS.forEach((group, i) => {
      const { r, g, b } = light.colours[group];
      this.weight[i].set(r, g, b).multiplyScalar(this.top[i]);
    });
    this.pass.render(renderer, this.target);
  }

  dispose(): void {
    this.pass.dispose();
    this.target.dispose();
    for (const sheet of this.sheets) closePicture(sheet);
  }
}
