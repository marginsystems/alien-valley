import ts from 'typescript';

export const NOTICE = /\b(MIT|CC0|CC-BY|licen[cs]ed?|copyright)\b|©/i;

export interface Cut {
  from: number;
  to: number;
  put: string;
}

export const parse = (name: string, text: string, kind: ts.ScriptKind): ts.SourceFile =>
  ts.createSourceFile(name, text, ts.ScriptTarget.Latest, true, kind);

const isDoc = (node: ts.Node): boolean =>
  node.kind >= ts.SyntaxKind.FirstJSDocNode && node.kind <= ts.SyntaxKind.LastJSDocNode;

export function tokens(file: ts.SourceFile): ts.Node[] {
  const found: ts.Node[] = [];
  const visit = (node: ts.Node): void => {
    if (isDoc(node)) return;
    const children = node.getChildren(file);
    if (children.length) children.forEach(visit);
    else if (node.kind !== ts.SyntaxKind.SyntaxList) found.push(node);
  };
  visit(file);
  return found;
}

export function comments(file: ts.SourceFile): [number, number][] {
  const text = file.text;
  const found: [number, number][] = [];
  for (const token of tokens(file)) {
    const end = token.getStart(file, false);
    let at = token.pos === 0 ? (ts.getShebang(text)?.length ?? 0) : token.pos;
    while (at < end) {
      const two = text.slice(at, at + 2);
      if (two !== '//' && two !== '/*') {
        at++;
        continue;
      }
      const close = two === '//' ? text.slice(at).search(/\r?\n|$/) + at : text.indexOf('*/', at + 2) + 2;
      found.push([at, close]);
      at = close;
    }
  }
  return found;
}

export function cutComment(text: string, from: number, to: number): Cut {
  const lineStart = text.lastIndexOf('\n', from - 1) + 1;
  const breakAt = text.indexOf('\n', to);
  const lineEnd = breakAt < 0 ? text.length : breakAt;
  const alone = !text.slice(lineStart, from).trim() && !text.slice(to, lineEnd).trim();
  if (alone) return { from: lineStart, to: Math.min(text.length, lineEnd + 1), put: '' };
  return { from, to, put: text.slice(from, to).includes('\n') ? '\n' : ' ' };
}

export function apply(text: string, cuts: Cut[]): string {
  let out = text;
  for (const { from, to, put } of [...cuts].sort((a, b) => b.from - a.from))
    out = out.slice(0, from) + put + out.slice(to);
  return out;
}

export function withoutComments(name: string, text: string, kind: ts.ScriptKind): string {
  const file = parse(name, text, kind);
  const dropped = comments(file).filter(([from, to]) => !NOTICE.test(text.slice(from, to)));
  return apply(
    text,
    dropped.map(([from, to]) => cutComment(text, from, to)),
  );
}

export type Rename = (reference: string) => string | null;

const isGlob = (node: ts.Node): boolean =>
  ts.isCallExpression(node) && node.expression.getText() === 'import.meta.glob';

export function withReferences(name: string, text: string, kind: ts.ScriptKind, rename: Rename, prose: Rename): string {
  const file = parse(name, text, kind);
  const cuts: Cut[] = [];
  const globs = file.text.includes('import.meta.glob');
  const inner = (node: ts.Node): [number, number] => {
    const from = node.getStart(file) + 1;
    const closing = node.kind === ts.SyntaxKind.TemplateHead || node.kind === ts.SyntaxKind.TemplateMiddle ? 2 : 1;
    return [from, node.getEnd() - closing];
  };
  const isPath = (node: ts.Node): boolean => {
    const up = node.parent;
    if (ts.isImportDeclaration(up) || ts.isExportDeclaration(up)) return true;
    if (ts.isCallExpression(up)) return up.expression.kind === ts.SyntaxKind.ImportKeyword || isGlob(up);
    if (ts.isArrayLiteralExpression(up)) return isGlob(up.parent);
    return ts.isNewExpression(up) && up.expression.getText(file) === 'URL';
  };
  for (const node of tokens(file)) {
    const literal = ts.isStringLiteralLike(node);
    const template = node.kind >= ts.SyntaxKind.TemplateHead && node.kind <= ts.SyntaxKind.TemplateTail;
    if (!literal && !template) continue;
    const [from, to] = inner(node);
    const old = text.slice(from, to);
    let put = literal && isPath(node) ? rename(old) : null;
    if (put === null && globs && node.kind === ts.SyntaxKind.TemplateTail && old === '/index.js') put = '/index.ts';
    if (put === null && !name.startsWith('src/')) put = prose(old);
    if (put !== null && put !== old) cuts.push({ from, to, put });
  }
  return apply(text, cuts);
}

export const withoutStyleComments = (text: string): string =>
  text.replace(
    /("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')|[ \t]*\/\*[^]*?\*\/\n?/g,
    (all: string, quoted: string | undefined) => quoted ?? (NOTICE.test(all) ? all : ''),
  );

export const withoutShellComments = (text: string): string =>
  text
    .split('\n')
    .filter((line) => !/^\s*#(?!!)/.test(line) || NOTICE.test(line))
    .join('\n');
