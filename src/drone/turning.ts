import { clamp, wrapAngle } from './math.ts';

export interface TurnStyle {
  snap: number;
  bounce: number;
  coil: number;
  windSeconds: number;
}

export type TurnPhase = 'follow' | 'wind' | 'snap';

const WHIP_FROM = 0.42;
const WIND_STIFFNESS = 150;
const DEEPEST_COIL = 0.42;
const SETTLE_SECONDS = 2.2;
const FOLLOW_BOUNCE = 0.8;

export class Turner {
  angle = 0;
  velocity = 0;
  phase: TurnPhase = 'follow';
  released = false;
  declare private readonly style: TurnStyle;
  private goal = 0;
  private whipGoal = 0;
  private coiledAngle = 0;
  private seconds = 0;
  private calm = 0;
  private windSeconds = 0;

  constructor(style: TurnStyle) {
    this.style = style;
  }

  jump(angle: number): void {
    this.angle = this.goal = this.whipGoal = angle;
    this.velocity = 0;
    this.phase = 'follow';
    this.released = false;
  }

  update(goal: number, dt: number, stiffness: number): number {
    this.released = false;
    this.goal =
      this.phase === 'follow' ? this.angle + wrapAngle(goal - this.angle) : this.goal + wrapAngle(goal - this.goal);
    const steps = Math.max(1, Math.ceil(dt * 120 - 1e-6));
    for (let i = 0; i < steps; i++) this.step(dt / steps, stiffness);
    return wrapAngle(this.angle);
  }

  private step(dt: number, stiffness: number): void {
    this.seconds += dt;
    const error = this.goal - this.angle;
    if (this.wantsToWhip(error)) this.windUp(error);
    else if (this.phase === 'wind' && this.seconds >= this.windSeconds) this.release();
    else if (this.phase === 'snap' && this.hasSettled(error)) this.phase = 'follow';
    if (this.phase === 'wind') this.spring(this.coiledAngle, WIND_STIFFNESS, 0.9, dt);
    else if (this.phase === 'follow') this.spring(this.goal, stiffness, FOLLOW_BOUNCE, dt);
    else this.spring(this.goal, this.style.snap, this.style.bounce + this.calm, dt);
  }

  private wantsToWhip(error: number): boolean {
    if (Math.abs(error) < WHIP_FROM || this.phase === 'wind') return false;
    return this.phase === 'follow' || Math.abs(this.goal - this.whipGoal) > WHIP_FROM;
  }

  private windUp(error: number): void {
    const { coil, windSeconds } = this.style;
    const size = Math.abs(error);
    this.phase = 'wind';
    this.seconds = 0;
    this.windSeconds = windSeconds * (0.75 + 0.25 * Math.min(2, size));
    this.coiledAngle = this.angle - Math.sign(error) * clamp(0.05 + coil * size, 0, DEEPEST_COIL);
  }

  private release(): void {
    this.phase = 'snap';
    this.seconds = 0;
    this.calm = clamp((Math.abs(this.goal - this.angle) - 1.2) * 0.06, 0, 0.1);
    this.whipGoal = this.goal;
    this.released = true;
  }

  private hasSettled(error: number): boolean {
    return this.seconds > SETTLE_SECONDS || (Math.abs(error) < 0.015 && Math.abs(this.velocity) < 0.06);
  }

  private spring(target: number, stiffness: number, bounce: number, dt: number): void {
    this.velocity += ((target - this.angle) * stiffness - 2 * bounce * Math.sqrt(stiffness) * this.velocity) * dt;
    this.angle += this.velocity * dt;
  }
}
