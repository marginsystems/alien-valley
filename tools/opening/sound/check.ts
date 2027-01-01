import { createServer } from 'node:http';
import type { Server } from 'node:http';
import { mkdirSync, writeFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import type { AddressInfo } from 'node:net';
import { stripTypeScriptTypes } from 'node:module';
import { extname, join, normalize } from 'node:path';
import { chromium } from 'playwright';
import type { Page } from 'playwright';
import type { Files, Stem, Take } from './page.ts';

const PAGE = '<!doctype html><title>sound</title><script type="module" src="/tools/opening/sound/page.ts"></script>';
const TYPES: Record<string, string> = { '.js': 'text/javascript', '.ts': 'text/javascript', '.mp3': 'audio/mpeg' };
const STEMS: Stem[] = ['all', 'raw', 'voice', 'rest', 'preview'];
const QUIETEST = -60;

const out = process.argv[2] ?? 'shots/sound';
const wanted = process.argv.slice(3);

async function answer(path: string): Promise<string | Buffer> {
  if (path === '/') return PAGE;
  if (path.startsWith('/without-voice/voice/')) throw new Error('left out on purpose');
  const file = join('.', path.replace('/without-voice/', '/public/opening/sound/'));
  if (extname(path) !== '.ts') return readFile(file);
  return stripTypeScriptTypes(await readFile(file, 'utf8'));
}

async function serve(): Promise<Server> {
  const server = createServer((request, response) => {
    const path = normalize(new URL(request.url ?? '/', 'http://localhost').pathname);
    answer(path).then(
      (body) => {
        response.setHeader('content-type', path === '/' ? 'text/html' : (TYPES[extname(path)] ?? 'text/plain'));
        response.end(body);
      },
      () => {
        response.statusCode = 404;
        response.end();
      },
    );
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  return server;
}

function faults({ missing, facts }: Files): string[] {
  const silent = facts.filter(({ secs, rms }) => !(secs > 0.02 && rms > QUIETEST));
  return [...missing.map((name) => `missing: ${name}`), ...silent.map(({ name }) => `silent: ${name}`)];
}

async function open(server: Server, problems: string[]): Promise<{ page: Page; close: () => Promise<void> }> {
  const browser = await chromium.launch({ args: ['--mute-audio'] });
  const page = await browser.newPage();
  page.on('console', (message) => {
    if (!message.text().includes('404')) console.log('page:', message.text().slice(0, 300));
  });
  page.on('pageerror', (error) => problems.push(String(error).slice(0, 500)));
  await page.goto(`http://localhost:${(server.address() as AddressInfo).port}/`);
  await page.waitForFunction(() => 'check' in window);
  return { page, close: () => browser.close() };
}

mkdirSync(`${out}/solo`, { recursive: true });
const problems: string[] = [];
const server = await serve();
const { page, close } = await open(server, problems);
const tops: Record<string, number> = {};

function keep(name: string, { wav, top }: Take): void {
  writeFileSync(`${out}/${name}.wav`, Buffer.from(wav, 'base64'));
  tops[name] = Number(top.toFixed(3));
}

const files = await page.evaluate(() => window.check.files());
problems.push(...faults(files));
const names = await page.evaluate(() => window.check.soloNames);
for (const name of names.filter((one) => !wanted.length || wanted.includes(one))) {
  keep(`solo/${name}`, await page.evaluate((one) => window.check.solo(one), name));
}
let phases: Take['phases'] = [];
for (const kind of STEMS.filter((one) => !wanted.length || wanted.includes(one))) {
  const take = await page.evaluate((one) => window.check.stem(one), kind);
  keep(kind, take);
  if (kind === 'all') phases = take.phases;
}
if (!wanted.length) problems.push(...(await page.evaluate(() => window.check.hardCases())));
writeFileSync(`${out}/report.json`, JSON.stringify({ files, tops, phases }));
console.log(`decoded ${files.decodedMegabytes.toFixed(1)} MB, tops ${JSON.stringify(tops)}`);
for (const problem of problems) console.log('PROBLEM', problem);
await close();
server.close();
process.exit(problems.length ? 1 : 0);
