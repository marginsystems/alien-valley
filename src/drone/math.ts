export const TAU = Math.PI * 2;

export const clamp = (value: number, low: number, high: number): number => Math.min(high, Math.max(low, value));

export const lerp = (from: number, to: number, share: number): number => from + (to - from) * share;

export const smoothstep = (from: number, to: number, value: number): number => {
  const share = clamp((value - from) / (to - from), 0, 1);
  return share * share * (3 - 2 * share);
};

export const wrapAngle = (angle: number): number => angle - TAU * Math.round(angle / TAU);

export const approach = (value: number, target: number, rate: number, dt: number): number =>
  value + (target - value) * (1 - Math.exp(-dt * rate));

export const flatDistance = (a: { x: number; z: number }, b: { x: number; z: number }): number =>
  Math.hypot(a.x - b.x, a.z - b.z);

export class Spring {
  declare value: number;
  velocity = 0;

  constructor(value = 0) {
    this.value = value;
  }

  toward(target: number, stiffness: number, dt: number, damping = 2): number {
    const steps = Math.max(1, Math.ceil(dt * 120));
    const step = dt / steps;
    for (let i = 0; i < steps; i++) {
      this.velocity += ((target - this.value) * stiffness - damping * Math.sqrt(stiffness) * this.velocity) * step;
      this.value += this.velocity * step;
    }
    return this.value;
  }

  jump(value: number): void {
    this.value = value;
    this.velocity = 0;
  }
}
