import assert from 'node:assert/strict';
import test from 'node:test';
import ts from 'typescript';
import {
  withoutComments,
  withoutShellComments,
  withoutStyleComments,
  withReferences,
} from '../../tools/typescript/source.ts';

const JS = ts.ScriptKind.JS;
const strip = (text: string): string => withoutComments('a.js', text, JS);

test('comments go, text in strings, templates and patterns stays', () => {
  assert.equal(strip("const a = 'x // y' // note\n"), "const a = 'x // y'  \n");
  assert.equal(
    strip('const g = `// shader\n/* kept */ ${a /* gone */} // kept`\n'),
    'const g = `// shader\n/* kept */ ${a  } // kept`\n',
  );
  assert.equal(strip('const r = /\\/\\/.*/ // gone\n'), 'const r = /\\/\\/.*/  \n');
  assert.equal(strip('// one\n// two\nlet b\n/* three\n four */\nlet c\n'), 'let b\nlet c\n');
});

test('a comment over several lines leaves the line break it was', () => {
  assert.equal(strip('return /* a\n b */ c\n').includes('\n'), true);
});

test('licence notices stay', () => {
  assert.equal(strip('// From somewhere (MIT)\nlet a\n'), '// From somewhere (MIT)\nlet a\n');
});

test('only references to renamed files change', () => {
  const rename = (path: string): string | null => (path === './a.js' ? './a.ts' : null);
  const out = withReferences(
    'src/b.js',
    "import a from './a.js'\nimport p from './p.js'\nconst w = new URL('./a.js', here), t = 'see ./a.js'\n",
    JS,
    rename,
    (text) => text.replaceAll('.js', '.ts'),
  );
  assert.equal(
    out,
    "import a from './a.ts'\nimport p from './p.js'\nconst w = new URL('./a.ts', here), t = 'see ./a.js'\n",
  );
});

test('style sheets and shell scripts lose their comments, licence notices and quoted text stay', () => {
  assert.equal(
    withoutStyleComments('/* big */\na::after { content: "/* kept */" } /* gone */\n/* Font: CC0 */\n'),
    'a::after { content: "/* kept */" }/* Font: CC0 */\n',
  );
  assert.equal(
    withoutShellComments('#!/bin/sh\n# gone\necho "# kept"\n# MIT, somebody\n'),
    '#!/bin/sh\necho "# kept"\n# MIT, somebody\n',
  );
});
