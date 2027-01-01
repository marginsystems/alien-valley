import { wrapAngle } from '../../src/drone/math.ts';
import { patrolsOf } from '../../src/drone/patrol.ts';
import { Warden } from '../../src/drone/warden.ts';
import { home, preyAt, valley } from '../../test/drone/valley.ts';

const FRAME = 1 / 60;
const seconds = Number(process.argv[2] ?? 13);
const [patrol] = patrolsOf(valley, 1, [home]);
const warden = new Warden({ id: 0, patrol: patrol!, ground: valley });
const begins = patrol!.startOf(patrol!.stops[1]!);
const around = { prey: preyAt({ exposed: false }), visibleShare: () => 0 };
warden.returnToPatrol(begins - 6);
for (let time = -6; time < 0; time += FRAME) warden.update(FRAME, begins + time, around);

const rows: string[] = [];
let eyeBefore = warden.eyeYaw;
for (let frame = 0; frame < seconds / FRAME; frame++) {
  warden.update(FRAME, begins + frame * FRAME, around);
  const eyeSpeed = wrapAngle(warden.eyeYaw - eyeBefore) / FRAME;
  eyeBefore = warden.eyeYaw;
  const { yaw, spin, bank, nod, drift, velocity } = warden;
  const pace = Math.hypot(velocity.x, velocity.z);
  if (frame % 2 === 0)
    rows.push(
      [frame * FRAME, yaw, spin, eyeSpeed, bank, nod, drift.y, pace].map((value) => value.toFixed(3)).join(','),
    );
}
console.log('seconds,yaw,bodySpeed,eyeSpeed,bank,nod,lift,pace');
console.log(rows.join('\n'));
