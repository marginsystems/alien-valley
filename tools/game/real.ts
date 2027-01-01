import { mkdirSync } from 'node:fs';
import { open } from '../film/browser.ts';
type Touch = [x: number, y: number, id: number];
const [out = 'shots/real', width = 1280, height = 720, phone = ''] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const { page, errors, close } = await open('?quality=0', { width: +width, height: +height, phone: !!phone });
const shot = (n: string) => page.screenshot({ path: `${out}/${n}.jpg`, type: 'jpeg', quality: 88, timeout: 240000 }),
  wait = (s: number) => page.waitForTimeout(s * 1000),
  pass = async (s: number) => {
    const to = (await page.evaluate(() => game().time)) + s;
    await page
      .waitForFunction((to) => game().time >= to, to, { timeout: 200000 })
      .catch(async () => {
        const now = await page.evaluate(() => {
          const g = game();
          return {
            time: g.time,
            state: g.state,
            ready: g.ready,
            resting: !!g.resting,
            reading: !!g.reading,
            seen,
            lock: document.pointerLockElement?.id ?? null,
            focus: document.hasFocus(),
            hidden: document.hidden,
          };
        });
        console.log('BAD  the game stands still:', JSON.stringify(now), 'errors', errors.slice(0, 5));
        await shot('stuck');
        await close();
        process.exit(1);
      });
  },
  say = (what: string, ok: unknown, more = '') => {
    if (!ok) process.exitCode = 1;
    console.log(ok ? 'ok  ' : 'BAD ', what, more);
  },
  at = () =>
    page.evaluate(() => {
      const g = game(),
        p = g.player;
      return {
        x: p.pos.x,
        z: p.pos.z,
        yaw: p.yaw,
        state: g.state,
        time: g.time,
        reading: !!g.reading,
        resting: !!g.resting,
      };
    });
const loud = (secs: number) =>
  page.evaluate(async (secs) => {
    const s = game().sounds;
    if (!s) return -1;
    const a = s.c.createAnalyser();
    a.fftSize = 2048;
    s.out.connect(a);
    const d = new Float32Array(2048);
    let top = 0;
    for (let i = 0; i < secs * 20; i++) {
      await new Promise((r) => setTimeout(r, 50));
      a.getFloatTimeDomainData(d);
      for (const v of d) top = Math.max(top, Math.abs(v));
    }
    return top;
  }, secs);
console.log(await page.evaluate(() => marks.join(', ')));
await page.evaluate(() => {
  window.seen = [];
  for (const t of ['pointerdown', 'pointerup', 'pointercancel', 'blur'])
    addEventListener(
      t,
      (e: Event & Partial<Pick<PointerEvent, 'pointerType' | 'clientX' | 'clientY'>>) =>
        seen.push(
          `${t} ${e.pointerType ?? ''} ${Math.round(e.clientX ?? 0)},${Math.round(e.clientY ?? 0)} ${(e.target as Element | null)?.id ?? ''} at ${game().time.toFixed(1)}`,
        ),
      true,
    );
});
await wait(2);
await shot('1-title');
await page.click('#go');
await pass(4.5);
const a = await at();
say('the click starts it', a.state === 'play');
if (phone) {
  const c = await page.context().newCDPSession(page),
    t = (type: 'touchStart' | 'touchMove' | 'touchEnd', pts: Touch[]) =>
      c.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id]) => ({ x, y, id })) });
  await t('touchStart', [[70, (height as number) * 0.7, 1]]);
  for (let i = 1; i <= 8; i++) {
    await t('touchMove', [[70, (height as number) * 0.7 - i * 8, 1]]);
    await wait(0.05);
  }
  await pass(4);
  await t('touchEnd', []);
} else {
  await page.keyboard.down('w');
  await pass(4);
  await page.keyboard.up('w');
}
const b = await at();
const far = Math.hypot(b.x - a.x, b.z - a.z);
say(phone ? 'the left thumb walks' : 'W walks', far > 3, far.toFixed(1) + ' m');
await shot('2-out');
if (phone) {
  const c = await page.context().newCDPSession(page),
    t = (type: 'touchStart' | 'touchMove' | 'touchEnd', pts: Touch[]) =>
      c.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id]) => ({ x, y, id })) });
  await t('touchStart', [[(width as number) * 0.7, (height as number) * 0.35, 2]]);
  for (let i = 1; i <= 8; i++) {
    await t('touchMove', [[(width as number) * 0.7 - i * 9, (height as number) * 0.35, 2]]);
    await wait(0.05);
  }
  await t('touchEnd', []);
} else {
  await page.mouse.move((width as number) * 0.5, (height as number) * 0.5);
  await page.mouse.down();
  await page.mouse.up();
  await pass(0.3);
  await page.mouse.move((width as number) * 0.3, (height as number) * 0.5, { steps: 30 });
  await pass(0.2);
  await page.mouse.move((width as number) * 0.1, (height as number) * 0.5, { steps: 30 });
}
await pass(0.3);
const c = await at();
say(phone ? 'the right thumb looks' : 'the mouse looks', Math.abs(c.yaw - b.yaw) > 0.1, (c.yaw - b.yaw).toFixed(2));
const l = await loud(3);
say('sound comes out', l > 0.002, l.toFixed(4));
await shot('3-look');
if (phone) await page.tap('#padBook');
else await page.keyboard.press('Tab');
await pass(1.5);
say('the guide opens', (await at()).reading);
await shot('4-guide');
await page.click('#closeBook');
await pass(0.6);
say('and closes', !(await at()).reading);
await page.evaluate(() => {
  Object.defineProperty(document, 'hidden', { value: true, configurable: true });
  document.dispatchEvent(new Event('visibilitychange'));
});
await wait(1.5);
const p = await at();
await wait(1);
const q = await at();
say('leaving pauses', p.resting && Math.abs(q.time - p.time) < 1e-6);
await shot('5-pause');
await page.evaluate(() => {
  Object.defineProperty(document, 'hidden', { value: false, configurable: true });
});
await page.click('#on');
await pass(0.5);
say('and goes on', (await at()).time > q.time);
console.log('events', (await page.evaluate(() => seen)).join(' | '));
console.log('errors', errors.length, errors.slice(0, 3));
await close();
process.exit();
