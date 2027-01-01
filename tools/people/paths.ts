export interface PathWant {
  x?: number;
  z?: number;
  run?: boolean | number;
  crouch?: boolean | number;
  jump?: boolean | number;
}
export interface PathTurn {
  turn?: number;
  pitch?: number;
  scan?: boolean;
  seat?: number | null;
}
export type PathRow = [seconds: number, want: PathWant, turn?: PathTurn];

export const PATHS: Record<string, PathRow[]> = {
  stand: [[3, {}]],
  look: [
    [0.6, {}],
    [0.6, {}, { turn: 1.2 }],
    [1.4, {}],
    [1, {}, { turn: -2.6 }],
    [1.5, {}, { pitch: -0.6 }],
    [1.5, {}, { pitch: 0.5 }],
  ],
  walk: [
    [0.5, {}],
    [5, { z: 1 }],
    [1.5, {}],
  ],
  run: [
    [0.5, {}],
    [5, { z: 1, run: true }],
    [1.5, {}],
  ],
  pace: [
    [0.4, {}],
    [2, { z: 1 }],
    [2.5, { z: 1, run: true }],
    [2, { z: 1 }],
    [1, {}],
  ],
  bend: [
    [0.4, {}],
    [1.5, { z: 1 }],
    [2, { z: 1 }, { turn: 1.4 }],
    [2, { z: 1 }, { turn: -1.8 }],
    [1, {}],
  ],
  sharp: [
    [0.4, {}],
    [1.6, { z: 1, run: true }],
    [0.35, { z: 1, run: true }, { turn: 4.5 }],
    [1.5, { z: 1, run: true }],
    [0.7, { z: 1, run: true }, { turn: -4.5 }],
    [1.5, { z: 1, run: true }],
    [1, {}],
  ],
  sides: [
    [0.4, {}],
    [2, { x: 1 }],
    [2, { x: -1 }],
    [2, { z: -1 }],
    [2, { x: 0.7, z: 0.7 }],
    [2, { x: -0.7, z: -0.7 }],
    [1, {}],
  ],
  crouch: [
    [0.5, {}],
    [1, { crouch: true }],
    [3, { z: 1, crouch: true }],
    [1, { crouch: true }],
    [1, {}],
  ],
  jump: [
    [0.5, {}],
    [0.1, { jump: true }],
    [1.6, {}],
    [1.2, { z: 1 }],
    [0.1, { z: 1, jump: true }],
    [1.6, { z: 1 }],
    [1, { z: 1, run: true }],
    [0.1, { z: 1, run: true, jump: true }],
    [1.8, { z: 1, run: true }],
    [1, {}],
  ],
  scan: [
    [0.5, {}],
    [1.5, {}, { scan: true, pitch: 0.1 }],
    [2, { z: 0.4 }, { scan: true, turn: 0.4 }],
    [1, {}],
  ],
  stops: Array.from({ length: 12 }, (_, i) => [0.45, i % 2 ? {} : { z: 1, x: [0, 1, -1][i % 3] }]),
};
