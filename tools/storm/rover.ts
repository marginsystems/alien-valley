import { mkdirSync } from 'node:fs';
import { open, snap } from '../film/browser.ts';

interface Shot {
  name: string;
  time: number;
  yaw: number;
  pitch: number;
  at?: [number, number];
  wave?: number;
}

type RoverPage = typeof window & {
  crossing(shot: Shot): (string | number | boolean | undefined)[];
};

const shots: Shot[] = [
  { name: 'rise', time: 41.3, yaw: 0.04, pitch: 0.005, wave: 0 },
  { name: 'pan', time: 53.5, yaw: 0.1, pitch: -0.42, at: [127, 6] },
  { name: 'edge', time: 56, yaw: 0.4, pitch: 0.11 },
  { name: 'inside', time: 63.6, yaw: 3.14, pitch: 0.071, at: [28, 24], wave: 1 },
  { name: 'gust', time: 72, yaw: 0.06, pitch: 0.1 },
  { name: 'return', time: 84.5, yaw: 0.06, pitch: 0.1, wave: 2 },
  { name: 'tail', time: 96, yaw: 2.78, pitch: -0.42, at: [127, 6] },
  { name: 'clear', time: 101, yaw: 2.78, pitch: -0.42 },
];

async function start({ hour, width }: { hour: number; width: number }) {
  const g = game(),
    { storm, world, renderer, camera } = parts;
  g.begin();
  if (!g.wildlife) throw Error('Missing wildlife');
  await g.wildlife.ready;
  const visitor = g.wildlife.animals.filter((a) => a.plan.form === 'sandworm')[2];
  if (!visitor) throw Error('Missing storm sandworm');
  await world.prepareDay(hour);
  world.day(hour);
  renderer.setSize(width, Math.round((width * 9) / 16), false);
  g.empty();
  g.next = 9999;
  const r = g.rides[0],
    from = 4.75,
    dt = 1 / 30;
  const idle = { x: 0, z: 0, turnX: 0, turnY: 0, brake: true, hits: [] };
  g.seat = { ride: 0, place: 0 };
  g.chase = true;
  r.drive.place(28, 24, from);
  for (let i = 0; i < 40; i++) g.advance(dt, idle);
  g.trouble = true;
  g.sky = { x: Math.sin(from), z: Math.cos(from) };
  g.since = 7;
  g.from = from;
  g.advance(dt, idle);
  g.rushIn = 0;
  const u = storm.air.uniforms;
  for (const name of ['uHeightNear', 'uHeightFar', 'uRelief', 'uReliefAt', 'uPieces']) {
    if (!world.uniforms[name] || u[name] !== world.uniforms[name]) throw Error('Storm missing ' + name);
  }
  (window as RoverPage).crossing = ({ name, time, yaw, pitch, at, wave }) => {
    if (at) r.drive.place(at[0], at[1], from);
    g.head.yaw = yaw;
    g.head.pitch = pitch;
    for (let i = Math.round((time - storm.time) / dt); i > 0; i--) g.advance(dt, idle);
    r.view(camera, dt, { seat: 0, yaw, pitch, chase: true });
    storm.update(0, camera.position);
    g.draw(dt);
    if (wave != null && (storm.surge?.index !== wave || !visitor.mesh.visible)) throw Error('Missed ' + name);
    if (name === 'clear' && (visitor.mesh.visible || storm.air.on)) throw Error('Storm never ended');
    const stream = u.uStream.value;
    if (typeof stream !== 'number' || !Number.isFinite(stream)) throw Error('Invalid dust at ' + name);
    return [name, storm.time.toFixed(2), storm.phase, storm.surge?.index, visitor.mesh.visible, stream.toFixed(2)];
  };
}

const [out = 'shots/storm', root = 'dist', valley = '1', width = '1344', quality = '1'] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const { page, errors, close } = await open(`?mute&play&quality=${quality}&valley=${valley}`, {
  root,
  width: 320,
  height: 180,
  phone: +quality === 0,
});
try {
  await page.setViewportSize({ width: +width, height: Math.round((+width * 9) / 16) });
  await page.evaluate(start, { hour: (+valley + 2) % 3, width: +width });
  for (const shot of shots) {
    const result = await page.evaluate((s) => (window as RoverPage).crossing(s), shot);
    console.log(...result);
    await snap(page, `${out}/${valley}-${shot.name}.jpg`, 96);
    if (errors.length) throw Error(errors[0]);
  }
} finally {
  await close();
}
