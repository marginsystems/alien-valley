import { mkdirSync, writeFileSync } from 'node:fs';
import { open } from '../film/browser.ts';
import type { Form } from '../../src/animal/types.ts';

interface AnimalShot {
  form: Form;
  seed: number;
  speed: number | 'walk' | 'trot' | 'top';
  time: number;
  side: number;
  far: number;
  high: number;
  look: number;
  fov: number;
}

const args = process.argv.slice(2),
  option = (k: string, d: number): number => +(args.find((a) => a.startsWith(`${k}=`))?.slice(k.length + 1) ?? d),
  names = args.filter((a) => !a.includes('='));
const list: Record<string, AnimalShot> = {
  small_stand: { form: 'skink', seed: 4, speed: 0, time: 1, side: 100, far: 1.7, high: 0.5, look: 0.2, fov: 30 },
  small_walk: {
    form: 'crawler',
    seed: 3,
    speed: 'walk',
    time: 2.4,
    side: -70,
    far: 1.5,
    high: 0.45,
    look: 0.15,
    fov: 30,
  },
  run_away: { form: 'runner', seed: 9, speed: 'top', time: 3, side: 90, far: 4.4, high: 0.7, look: 0.45, fov: 32 },
  run_sun: { form: 'runner', seed: 9, speed: 'top', time: 3, side: -115, far: 4.4, high: 0.6, look: 0.45, fov: 32 },
  giant_side: { form: 'giant', seed: 2, speed: 'walk', time: 7, side: 80, far: 2.6, high: 0.25, look: 0.45, fov: 38 },
  giant_sun: { form: 'giant', seed: 2, speed: 'walk', time: 7, side: -100, far: 2.4, high: 0.25, look: 0.45, fov: 38 },
  dust_run: { form: 'runner', seed: 9, speed: 6, time: 4, side: 50, far: 3.2, high: 1.1, look: 0.25, fov: 42 },
  dust_flank: { form: 'runner', seed: 9, speed: 6, time: 4, side: 90, far: 3.6, high: 0.4, look: 0.3, fov: 42 },
  dust_sun: { form: 'runner', seed: 9, speed: 6, time: 4, side: -60, far: 3.2, high: 0.6, look: 0.25, fov: 42 },
  dust_above: { form: 'runner', seed: 9, speed: 6, time: 4, side: 40, far: 2.4, high: 4, look: 0, fov: 42 },
  dust_walk: { form: 'crawler', seed: 3, speed: 'walk', time: 4, side: 60, far: 2, high: 0.8, look: 0.2, fov: 36 },
  dust_scurry: { form: 'crawler', seed: 3, speed: 'top', time: 3, side: 60, far: 2.4, high: 0.8, look: 0.2, fov: 40 },
  dust_giant: { form: 'giant', seed: 2, speed: 'walk', time: 7, side: 60, far: 2.2, high: 0.5, look: 0.25, fov: 42 },
  trail_giant: { form: 'giant', seed: 2, speed: 'walk', time: 9, side: 15, far: 1.5, high: 0.55, look: 0, fov: 45 },
  trail_run: { form: 'runner', seed: 9, speed: 'walk', time: 5, side: 20, far: 1.6, high: 0.8, look: 0, fov: 40 },
  trail_small: { form: 'crawler', seed: 3, speed: 'walk', time: 4, side: 20, far: 1.3, high: 1.1, look: 0, fov: 40 },
  giant_foot: { form: 'giant', seed: 2, speed: 'walk', time: 7, side: -60, far: 1.0, high: 0.2, look: 0.12, fov: 38 },
};
mkdirSync('shots', { recursive: true });
const q = option('q', 2),
  { page, close, errors } = await open(`?film&quality=${q}`, { width: option('w', 960), height: option('h', 540) });
for (const [name, s] of Object.entries(list)) {
  if (names.length && !names.some((n) => name.startsWith(n))) continue;
  const r = await page.evaluate(async (s) => {
    film.clear();
    film.world.clear();
    film.renderer.info.autoReset = false;
    const told = await film.grow(s.seed, { form: s.form }),
      a = film.now!,
      dt = 1 / 30;
    for (let t = 0; t < s.time; t += dt) {
      a.walker.want.speed = typeof s.speed === 'string' ? told[s.speed] : s.speed;
      a.walker.want.turn = 0;
      film.advance(dt);
      film.world.update(dt, film.camera, a.focus, a.size * 1.15);
    }
    const w = a.walker,
      f = a.focus,
      on = (x: number, z: number): number => film.ground.height(x, z),
      H = told.height;
    const way =
        Math.atan2(w.spine[0].p.x - w.spine.at(-1)!.p.x, w.spine[0].p.z - w.spine.at(-1)!.p.z) +
        (s.side * Math.PI) / 180,
      d = told.size * s.far + 0.3;
    const x = f.x + Math.sin(way) * d,
      z = f.z + Math.cos(way) * d;
    film.look([x, on(x, z) + Math.max(0.12, s.high * H), z], [f.x, on(f.x, f.z) + s.look * H, f.z], s.fov);
    film.renderer.info.reset();
    const t = performance.now();
    film.draw(0);
    const picture = film.renderer.domElement.toDataURL('image/jpeg', 0.9),
      i = film.renderer.info.render;
    return {
      picture,
      line: `${told.name} (${told.form}) hip ${H.toFixed(2)} m, top ${told.top.toFixed(1)} m/s, ${i.calls} calls, ${(i.triangles / 1e6).toFixed(2)} M triangles, ${((performance.now() - t) / 1000).toFixed(1)} s`,
    };
  }, s);
  writeFileSync(`shots/a_${name}.jpg`, Buffer.from(r.picture.split(',')[1], 'base64'));
  console.log(name, r.line);
}
await close();
process.exit(errors.length ? 1 : 0);
