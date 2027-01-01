import type { LineId } from './sound/index.ts';

export type Goal = 'step out' | 'pod' | 'settle' | 'crawler' | 'drive' | 'done';
export type GuideCue = 'flare' | 'beacon' | 'chirp' | 'unlock' | 'done';

export interface Place {
  x: number;
  z: number;
}

export interface Sight extends Place {
  yaw: number;
  inShip: number;
  inPod: number;
  riding: boolean;
  studied: boolean;
  animal: number;
  pod: Place;
  crawler: Place;
  ship: Place;
}

export interface GuideStep {
  lines: LineId[];
  cues: GuideCue[];
}

const CLOSE = 16;
const ARRIVED = 0.6;
const TURN_AWAY = 0.95;
const REMIND = 15;
const STUDY = 24;
const BESIDE = 34;

const wrap = (angle: number): number => angle - Math.PI * 2 * Math.round(angle / (Math.PI * 2));

export function bearing(from: Place, yaw: number, to: Place): number {
  return wrap(Math.atan2(to.x - from.x, to.z - from.z) - yaw);
}

const far = (a: Place, b: Place): number => Math.hypot(a.x - b.x, a.z - b.z);

function sideLine(turn: number): LineId {
  if (Math.abs(turn) > 2.2) return 'behind';
  return turn > 0 ? 'left' : 'right';
}

export class Guide {
  goal: Goal = 'step out';
  private since = 0;
  private quiet = 0;
  private lost = 0;
  private best = Infinity;
  private ring = 0;
  private readonly told = new Set<LineId>();

  get armed(): boolean {
    return (
      this.goal === 'crawler' ||
      this.goal === 'drive' ||
      this.goal === 'done' ||
      (this.goal === 'settle' && this.told.has('scan'))
    );
  }

  jump(goal: Goal): void {
    this.enter(goal);
  }

  update(dt: number, sight: Sight): GuideStep {
    const step: GuideStep = { lines: [], cues: [] };
    this.since += dt;
    this.quiet += dt;
    this.ring -= dt;
    if (this.goal === 'step out') this.stepOut(sight, step);
    else if (this.goal === 'pod') this.toPod(dt, sight, step);
    else if (this.goal === 'settle') this.settle(sight, step);
    else if (this.goal === 'crawler') this.toCrawler(dt, sight, step);
    else if (this.goal === 'drive') this.drive(step);
    return step;
  }

  private enter(goal: Goal): void {
    this.goal = goal;
    this.since = 0;
    this.lost = 0;
    this.ring = 0;
    this.best = Infinity;
  }

  private tell(step: GuideStep, line: LineId, again = false): boolean {
    if (this.told.has(line) && !again) return false;
    this.told.add(line);
    this.quiet = 0;
    step.lines.push(line);
    return true;
  }

  private call(step: GuideStep, cue: GuideCue, every: number): void {
    if (this.ring > 0) return;
    this.ring = every;
    step.cues.push(cue);
  }

  private stepOut(sight: Sight, step: GuideStep): void {
    if (sight.inPod > ARRIVED) this.arrive(step);
    else if (sight.inShip < 0.1 || this.since > 22) {
      this.enter('pod');
      this.ring = 2.2;
      step.cues.push('flare');
    }
  }

  private toPod(dt: number, sight: Sight, step: GuideStep): void {
    if (sight.inPod > ARRIVED) {
      this.arrive(step);
      return;
    }
    this.call(step, 'beacon', 3.6);
    if (this.since > 2.6) this.tell(step, 'pod');
    this.chat(sight, step);
    this.lead(dt, sight, sight.pod, step);
  }

  private arrive(step: GuideStep): void {
    this.enter('settle');
    this.tell(step, 'home');
  }

  private settle(sight: Sight, step: GuideStep): void {
    if (this.since > 4.6 && this.tell(step, 'scan')) step.cues.push('unlock');
    const ready = sight.studied ? this.since > 11 : this.since > STUDY;
    if (sight.riding) this.board(step);
    else if (ready) {
      this.enter('crawler');
      this.tell(step, far(sight.crawler, sight.pod) < BESIDE ? 'beside' : 'crawler');
    }
  }

  private toCrawler(dt: number, sight: Sight, step: GuideStep): void {
    if (sight.riding) {
      this.board(step);
      return;
    }
    this.call(step, 'chirp', 4.4);
    if (this.since > 20) this.lead(dt, sight, sight.crawler, step);
  }

  private board(step: GuideStep): void {
    this.enter('drive');
    step.cues.push('done');
    this.tell(step, 'drive');
  }

  private drive(step: GuideStep): void {
    if (this.since > 12 && this.tell(step, 'end')) this.enter('done');
  }

  private chat(sight: Sight, step: GuideStep): void {
    if (this.quiet < 6) return;
    if (sight.animal < 11) {
      this.tell(step, 'slow');
      return;
    }
    const away = far(sight, sight.ship);
    if (away > 5 && away < 15 && Math.abs(bearing(sight, sight.yaw, sight.ship)) < 0.5) this.tell(step, 'wreck');
  }

  private lead(dt: number, sight: Sight, goal: Place, step: GuideStep): void {
    const away = far(sight, goal);
    const turn = bearing(sight, sight.yaw, goal);
    if (away < CLOSE) {
      if (this.quiet > 3) this.tell(step, 'near');
      return;
    }
    const closer = away < this.best - 0.4;
    if (closer) this.best = away;
    if (closer && Math.abs(turn) < TURN_AWAY) this.lost = 0;
    else this.lost += dt;
    if (this.lost < 9 || this.quiet < REMIND || Math.abs(turn) < 0.35) return;
    this.lost = 0;
    this.best = away;
    this.tell(step, sideLine(turn), true);
  }
}
