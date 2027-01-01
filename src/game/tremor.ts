import { Vector3 } from 'three';
import { clamp, smooth } from '../animal/random.ts';
import type { PerspectiveCamera } from 'three';
import type { Dive, SandEvent } from '../animal/burrow.ts';
import type { Sound } from '../sound.ts';
import type { Player } from './player.ts';
import type { Tag } from './ui.ts';

type Bearing = Pick<Tag, 'x' | 'y'>;
type Heave = Pick<SandEvent, 'age'> & { path: Pick<Dive, 'rise'> };

export function clearPod(cue: Bearing, pin: Bearing | null, width: number, height: number): void {
  const pad = Math.min(0.25, 60 / width);
  cue.x = clamp(cue.x, pad, 1 - pad);
  let y = Math.max(cue.y * height, 122);
  if (pin) {
    const zoom = clamp(Math.min(height / 820, width / 1300), 1, 1.6);
    const px = clamp(pin.x * width, 100 * zoom, width - 100 * zoom);
    const py = pin.y * height,
      rim = 23 * zoom + 6;
    if (Math.abs(cue.x * width - px) < 100 * zoom + 58 && y > py - rim && y < py + rim + 52) {
      y = py - rim >= 122 ? py - rim : py + rim + 52;
    }
  }
  cue.y = y / height;
}

export class Tremor {
  point = new Vector3();
  cue: Tag | null = null;
  last: Heave['path'] | null = null;
  age = 0;

  update(
    event: Heave | null,
    camera: PerspectiveCamera,
    player: Pick<Player, 'shake'>,
    sound?: Pick<Sound, 'tremor'>,
    sheltered = false,
  ): void {
    this.cue = null;
    if (!event) {
      this.last = null;
      return;
    }
    const { age, path } = event;
    const p = this.point.copy(path.rise).applyMatrix4(camera.matrixWorldInverse);
    const far = p.length();
    const k = Math.max(-p.z, 0.001),
      x = (p.x * camera.projectionMatrix.elements[0]) / k,
      y = (p.y * camera.projectionMatrix.elements[5]) / k;
    const level = (1 - smooth(110, 300, far)) * (sheltered ? 0.6 : 1);
    const fresh = this.last !== path;
    if ((fresh && age < -0.3) || (!fresh && this.age < 0 && age >= 0 && age < 0.35)) {
      sound?.tremor(level * (age < 0 ? 0.56 : 1), p.x / Math.max(far, 1));
      player.shake = Math.max(player.shake, (age < 0 ? 0.12 : 0.36) * (1 - smooth(16, 84, far)));
    }
    this.last = path;
    this.age = age;
    if (far > 285 || far < 10) return;
    const here = p.z < 0 && Math.abs(x) < 0.88 && Math.abs(y) < 0.97;
    if (here && age > -0.1) return;
    const left = p.x < 0;
    const name = age < -0.1 ? 'Sand rising' : 'Sandworm';
    const to = left ? '‹  ' + name : name + '  ›';
    const inset = camera.aspect < 1 ? 0.19 : 0.105;
    this.cue = {
      id: here ? 'sand rising' : 'sand offscreen',
      name: here ? name : to,
      line: Math.round(far) + ' m',
      x: here ? clamp(0.5 + x * 0.5, inset, 1 - inset) : left ? inset : 1 - inset,
      y: here ? clamp(0.5 - y * 0.5, 0.31, 0.58) : 0.42,
      arrow: here,
      avoidPod: true,
      on: true,
    };
  }
}
