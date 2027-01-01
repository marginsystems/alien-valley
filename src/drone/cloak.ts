import { Spring, clamp } from './math.ts';
import { CLOAK } from './tuning.ts';

export type CloakPress = 'raised' | 'dropped' | 'empty';

export class Cloak {
  charge = 1;
  private secondsLeft = 0;
  private readonly veil = new Spring();

  get raised(): boolean {
    return this.secondsLeft > 0;
  }

  get amount(): number {
    return clamp(this.veil.value, 0, 1);
  }

  get hiding(): number {
    return this.raised ? 1 : this.amount;
  }

  press(): CloakPress {
    if (this.raised) {
      this.drop();
      return 'dropped';
    }
    if (this.charge < 1) return 'empty';
    this.secondsLeft = CLOAK.seconds;
    return 'raised';
  }

  drop(): void {
    this.secondsLeft = 0;
  }

  reset(): void {
    this.secondsLeft = 0;
    this.charge = 1;
    this.veil.jump(0);
  }

  update(dt: number): { ranOut: boolean } {
    let ranOut = false;
    if (this.raised) {
      this.secondsLeft = Math.max(0, this.secondsLeft - dt);
      this.charge = this.secondsLeft / CLOAK.seconds;
      ranOut = !this.raised;
    } else {
      this.charge = Math.min(1, this.charge + dt / CLOAK.rechargeSeconds);
    }
    this.veil.toward(this.raised ? 1 : 0, (2.6 / CLOAK.closingSeconds) ** 2, dt, 1.9);
    return { ranOut };
  }
}
