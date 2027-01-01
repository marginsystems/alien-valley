import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as prettier from 'prettier';
import ts from 'typescript';
import { NOTICE, withoutComments, withoutShellComments, withoutStyleComments, withReferences } from './source.ts';

const SCRIPT = /\.(js|mjs|cjs|jsx)$/;
const own = fileURLToPath(new URL('../../', import.meta.url));

const PYTHON = `
import ast, io, re, sys, tokenize
notice = re.compile(sys.argv[1], re.I)
text = sys.stdin.read()
lines = text.splitlines(keepends=True)
for t in reversed(list(tokenize.generate_tokens(io.StringIO(text).readline))):
    if t.type != tokenize.COMMENT or t.string.startswith('#!') or notice.search(t.string): continue
    row, col = t.start[0] - 1, t.start[1]
    left = lines[row][:col].rstrip()
    if left: lines[row] = left + '\\n'
    else: del lines[row]
out = ''.join(lines)
assert ast.dump(ast.parse(out)) == ast.dump(ast.parse(text))
sys.stdout.write(out)
`;

const SPECIAL: Record<string, [string, string][]> = {
  'test/heat/view.test.ts': [["f.endsWith('.js')", "f.endsWith('.ts')"]],
  'tools/storm/blue.ts': [
    ['`// 64 x 64 thresholds without clumps or lattice, made by tools/storm/blue.ts.\\nexport', '`export'],
    ["const BLUE = '$", "const BLUE =\\n  '$"],
  ],
  'tools/world/sizes.ts': [
    [
      '`// Bytes of every file in public/world that the first hour needs. Written by tools/world/sizes.ts.\nexport',
      '`export',
    ],
  ],
};

export function converted(files: string[]): Map<string, string> {
  return new Map(files.filter((f) => SCRIPT.test(f)).map((f) => [f, f.replace(SCRIPT, '.ts')]));
}

export function resolver(from: string, renamed: Map<string, string>): (reference: string) => string | null {
  return (reference) => {
    const target = reference.startsWith('/') ? reference.slice(1) : join(dirname(from), reference);
    return renamed.has(normalize(target)) ? reference.replace(SCRIPT, '.ts') : null;
  };
}

export function proseOf(renamed: Map<string, string>): (text: string) => string {
  const files = [...renamed.keys()],
    names = new Set(files.map((f) => basename(f)));
  const known = (path: string, file: string): boolean => {
    const folder = path.replace(/^(?:[.$][\w.{}]*\/|\/)+/, '');
    if (!folder.endsWith('/')) return names.has(file);
    const choices = folder
      .replace(/[.*]/g, '\\$&')
      .replace(/\{([^{}]*)\}/g, (_, list: string) => `(?:${list.replaceAll(',', '|')})`);
    const same = new RegExp(`(?:^|/)${choices}${file.replaceAll('.', '\\.')}$`);
    return files.some((f) => same.test(f));
  };
  return (text) =>
    text.replace(/([\w$.{}*,/-]*?)([\w.-]+|\})\.(m?js)\b/g, (all: string, path: string, name: string, end: string) => {
      if (/(^|\/)(private|node_modules)\//.test(path)) return all;
      return name === '}' || name.endsWith('.test') || known(path, `${name}.${end}`) ? `${path}${name}.ts` : all;
    });
}

async function pretty(root: string, file: string, text: string): Promise<string> {
  const { ignored, inferredParser } = await prettier.getFileInfo(join(own, file), {
    ignorePath: join(own, '.prettierignore'),
  });
  if (ignored || !inferredParser) return text;
  const config = await prettier.resolveConfig(join(own, file));
  try {
    return await prettier.format(text, { ...config, filepath: file });
  } catch (error) {
    throw new Error(`${join(root, file)} does not parse`, { cause: error });
  }
}

export async function convert(root: string): Promise<number> {
  const git = (...args: string[]): string => execFileSync('git', ['-C', root, ...args], { encoding: 'utf8' });
  const files = git('ls-files', '-z')
    .split('\0')
    .filter((f) => f && existsSync(join(root, f)));
  const renamed = converted(files);
  const prose = proseOf(renamed);
  for (const [from, to] of renamed) {
    const code = withoutComments(from, readFileSync(join(root, from), 'utf8'), ts.ScriptKind.JS);
    let out = withReferences(from, code, ts.ScriptKind.JS, resolver(from, renamed), prose);
    for (const [old, put] of SPECIAL[to] ?? []) out = out.replace(old, () => put);
    git('mv', from, to);
    const mark = to.includes('/') ? '// @ts-nocheck\n' : '';
    writeFileSync(join(root, to), mark + (await pretty(root, to, out)));
  }
  for (const file of files.filter((f) => /\.(sh|py|html|css|md|json)$/.test(f) && !f.startsWith('public/'))) {
    const old = readFileSync(join(root, file), 'utf8');
    let text = file.endsWith('package-lock.json') ? old : prose(old);
    if (file.endsWith('.sh')) text = withoutShellComments(text);
    if (file.endsWith('.css')) text = withoutStyleComments(text);
    if (file.endsWith('.py'))
      text = execFileSync('python3', ['-c', PYTHON, NOTICE.source], { input: text, encoding: 'utf8' });
    text = await pretty(root, file, text);
    if (text !== old) writeFileSync(join(root, file), text);
  }
  git('add', '--update');
  return renamed.size;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = process.argv[2];
  if (!root) throw new Error('usage: node tools/typescript/convert.ts <checkout>');
  console.log(`${await convert(root)} files are TypeScript now`);
}
