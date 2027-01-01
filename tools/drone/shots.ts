import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';
import { createServer } from 'vite';
import type { Film, Still } from './view.ts';

const OUT = 'shots/drone';
const args = process.argv.slice(2);
const names = args.filter((arg) => !arg.includes('='));
const option = (key: string, fallback: number): number =>
  Number(args.find((arg) => arg.startsWith(`${key}=`))?.slice(key.length + 1) ?? fallback);
const width = option('w', 960);
const height = option('h', 540);
const port = option('port', 5398);

const isWanted = (shot: string): boolean =>
  !names.length || names.some((name) => (name.endsWith('*') ? shot.startsWith(name.slice(0, -1)) : shot === name));
const save = (name: string, picture: string): void =>
  writeFileSync(`${OUT}/${name}.jpg`, Buffer.from(picture.split(',')[1]!, 'base64'));

const shots = JSON.parse(readFileSync(new URL('shots.json', import.meta.url), 'utf8')) as {
  stills: Record<string, Still>;
  films: Record<string, Film>;
};
mkdirSync(OUT, { recursive: true });
const server = await createServer({
  configFile: false,
  root: process.cwd(),
  server: { port, hmr: false, watch: null },
  logLevel: 'error',
});
await server.listen();

const hasGraphicsCard = process.env.MERGESTORM_BOX === '1' && process.platform !== 'win32';
const browser = await chromium.launch({
  args: [
    ...(hasGraphicsCard ? ['--use-gl=angle', '--use-angle=gl-egl', '--ignore-gpu-blocklist'] : []),
    '--disable-dev-shm-usage',
    '--mute-audio',
  ],
});
const page = await browser.newPage({ viewport: { width, height } });
let errors = 0;
page.on('console', (message) => {
  if (!['error', 'warning'].includes(message.type())) return;
  console.log(message.type(), message.text().slice(0, 2500));
  if (message.type() === 'error') errors++;
});
page.on('pageerror', (error) => {
  console.log('page error', error.message, error.stack?.slice(0, 600));
  errors++;
});

await page.goto(`http://localhost:${port}/tools/drone/view.html?quality=${option('q', 1)}`);
await Promise.race([
  page.waitForFunction(() => 'viewer' in window, null, { timeout: 300_000 }),
  page.waitForEvent('pageerror', { timeout: 300_000 }).then((error) => {
    throw error;
  }),
]);
console.log(await page.evaluate(() => window.viewer.summary));

for (const [name, still] of Object.entries(shots.stills).filter(([shot]) => isWanted(shot))) {
  const { picture, ...facts } = await page.evaluate(([shot, w, h]) => window.viewer.still(shot, w, h), [
    still,
    width,
    height,
  ] as const);
  save(name, picture);
  console.log(name, JSON.stringify(facts));
}
for (const [name, film] of Object.entries(shots.films).filter(([shot]) => isWanted(shot))) {
  const { sheets, events } = await page.evaluate(
    ([shot, w, h, part, parts]) => window.viewer.film(shot, w, h, part, parts),
    [film, option('fw', 480), option('fh', 270), option('part', 0), option('parts', 1)] as const,
  );
  const prefix = option('parts', 1) > 1 ? `${name}_${option('part', 0)}` : name;
  sheets.forEach((sheet, i) => save(`${prefix}_${i}`, sheet));
  console.log(name, JSON.stringify(events));
}
await browser.close();
await server.close();
process.exit(errors ? 1 : 0);
