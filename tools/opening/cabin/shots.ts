import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';
import { chromium } from 'playwright';

const [root = 'dist-cabin', out = 'shots/cabin', wanted = 'day:seat,day:left', query = ''] = process.argv.slice(2);
const TYPES: Record<string, string> = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.json': 'application/json',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
};

const server = createServer((request, response) => {
  const path = normalize(new URL(request.url ?? '/', 'http://x').pathname);
  const file = path === '/' ? 'index.html' : path;
  readFile(join(root, file)).then(
    (body) => {
      response.setHeader('content-type', TYPES[extname(file)] ?? 'application/octet-stream');
      response.end(body);
    },
    () => {
      response.statusCode = 404;
      response.end();
    },
  );
});
await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
const address = server.address();
if (!address || typeof address === 'string') throw new Error('The little server has no port');

const box = process.env.MERGESTORM_BOX === '1';
const browser = await chromium.launch({
  args: ['--mute-audio', ...(box ? ['--use-gl=angle', '--use-angle=gl-egl', '--ignore-gpu-blocklist'] : [])],
});
const page = await browser.newPage({ viewport: { width: 960, height: 600 } });
page.on('console', (message) => {
  if (message.type() === 'error' || message.type() === 'warning') console.log('page:', message.text().slice(0, 900));
});
page.on('pageerror', (error) => console.log('page error:', String(error).slice(0, 900)));
await page.goto(`http://localhost:${address.port}/${query}`);
await page.waitForFunction('window.ready', null, { timeout: 90_000 });
await mkdir(out, { recursive: true });
for (const item of wanted.split(',')) {
  const [state, view] = item.split(':');
  const started = Date.now();
  const picture = await page.evaluate(([s, v]) => window.lab.shot(s, v), [state, view] as const);
  await writeFile(join(out, `${state}-${view}.jpg`), Buffer.from(picture.split(',')[1], 'base64'));
  console.log(item, Date.now() - started, 'ms');
}
console.log(
  JSON.stringify(await page.evaluate(() => ({ errors: window.lab.errors, info: window.lab.info() }))).slice(0, 4000),
);
await browser.close();
server.close();
