import * as T from 'three';
import { clamp, mix, rumble, smooth } from './curve.ts';
import { DOOR, EYE } from './plan.ts';

export interface Look {
  yaw: number;
  pitch: number;
}

const NECK = new T.Vector3(0, -0.13, -0.07);
const WIDEST = 2.5;
const UPMOST = 1.15;
const DOWNMOST = -1.05;
const STANDING = { at: new T.Vector3(0.86, EYE.stand, 0.62), yaw: Math.PI / 2 };

class Spring {
  value = 0;
  private speed = 0;
  declare private readonly stiff: number;
  declare private readonly damp: number;

  constructor(stiff: number, damping = 0.55) {
    this.stiff = stiff;
    this.damp = 2 * damping * Math.sqrt(stiff);
  }

  step(dt: number, goal: number): number {
    const parts = Math.max(1, Math.ceil(dt * 120));
    const h = dt / parts;
    for (let i = 0; i < parts; i++) {
      this.speed += (this.stiff * (goal - this.value) - this.damp * this.speed) * h;
      this.value += this.speed * h;
    }
    return this.value;
  }

  kick(speed: number): void {
    this.speed += speed;
  }
}

export interface HeadState {
  time: number;
  shake: number;
  drag: number;
  slack: number;
  rise: number;
}

export class Head {
  readonly look: Look = { yaw: 0, pitch: -0.1 };
  readonly place = new T.Vector3();
  readonly turn = new T.Quaternion();
  private readonly nod = new Spring(120);
  private readonly lean = new Spring(90);
  private readonly ahead = new Spring(70);
  private readonly euler = new T.Euler(0, 0, 0, 'YXZ');
  private readonly offset = new T.Vector3();
  private led = 1;

  move(turnX: number, turnY: number): void {
    if (turnX || turnY) this.led = 0;
    this.look.yaw = clamp(this.look.yaw - turnX, -WIDEST, WIDEST);
    this.look.pitch = clamp(this.look.pitch - turnY, DOWNMOST, UPMOST);
  }

  knock(hard: number): void {
    this.nod.kick(-hard * 2.6);
    this.lean.kick(hard * 1.7);
    this.ahead.kick(hard * 0.7);
  }

  letLead(): void {
    this.led = 1;
  }

  glance(dt: number, yaw: number, pitch: number, speed: number): void {
    if (!this.led) return;
    const k = 1 - Math.exp(-dt * speed);
    this.look.yaw += (yaw - this.look.yaw) * k;
    this.look.pitch += (pitch - this.look.pitch) * k;
  }

  update(dt: number, { time, shake, drag, slack, rise }: HeadState): void {
    const { yaw, pitch } = this.look;
    const nod = this.nod.step(dt, -drag * 0.035);
    const lean = this.lean.step(dt, 0);
    const ahead = this.ahead.step(dt, drag * 0.022);
    const jolt = shake * 0.011;
    const swing = shake * 0.0085;
    this.euler.set(
      -(pitch * (1 - slack) - slack * 0.72 + nod + swing * rumble(time, 6.1, 1)),
      yaw * (1 - slack * 0.5) + swing * rumble(time, 5.3, 2),
      lean + slack * 0.16 + swing * 1.3 * rumble(time, 4.7, 3),
    );
    this.turn.setFromEuler(this.euler);
    this.offset.copy(NECK).negate().applyQuaternion(this.turn).add(NECK);
    this.place.set(EYE.seat[0], EYE.seat[1], EYE.seat[2]);
    const up = smooth(0, 1, rise);
    const arc = Math.sin(Math.PI * up);
    this.place.x = mix(this.place.x, STANDING.at.x, smooth(0.25, 1, rise));
    this.place.y = mix(this.place.y, STANDING.at.y, up) - arc * 0.05;
    this.place.z = mix(this.place.z, STANDING.at.z, smooth(0, 0.7, rise)) + arc * 0.16;
    this.place.add(this.offset);
    this.place.x += jolt * rumble(time, 7.9, 4);
    this.place.y += jolt * rumble(time, 9.1, 5) - slack * 0.05;
    this.place.z += jolt * 0.6 * rumble(time, 6.7, 6) + ahead;
  }
}

export const standing = { x: STANDING.at.x, z: STANDING.at.z, yaw: STANDING.yaw, door: DOOR.z };
