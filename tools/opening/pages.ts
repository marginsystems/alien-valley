import { mkdir } from 'node:fs/promises';
import { open } from '../film/browser.ts';

const [out = 'shots/pages', quality = '1', patience = '120'] = process.argv.slice(2);
const slow = { timeout: Number(patience) * 1000 };
const SIZES = [
  { name: 'wide', width: 1720, height: 968, phone: false },
  { name: 'phone', width: 390, height: 844, phone: true },
];
await mkdir(out, { recursive: true });

for (const { name, width, height, phone } of SIZES) {
  const { page, browser, errors, close } = await open(`?opening&mute&quality=${phone ? '0' : quality}`, {
    width,
    height,
    phone,
  });
  const keep = async (what: string): Promise<void> => {
    await page.screenshot({ path: `${out}/${name}-${what}.jpg`, type: 'jpeg', quality: 90, ...slow });
    console.log(name, what);
  };
  await page.waitForTimeout(2500);
  await keep('title');
  const other = await browser.newPage({ viewport: { width, height } });
  await other.goto(page.url());
  await other.waitForTimeout(2500);
  await other.screenshot({ path: `${out}/${name}-loading.jpg`, type: 'jpeg', quality: 90, ...slow });
  await other.close();
  await page.click('#go');
  await page.waitForFunction(() => window.parts.opening.time > 2.2, null, slow);
  await keep('line');
  await page.evaluate(() => window.parts.opening.skip());
  await page.waitForFunction(() => window.parts.opening.phase === 'ground', null, slow);
  await keep('ground');
  await page.evaluate(() => {
    window.parts.opening.screen.showCard(30);
  });
  await page.waitForTimeout(2500);
  await keep('card');
  console.log(name, 'errors', errors.length);
  await close();
}
process.exit(0);
