// Bundle this small, fixed ESM graph without third party build tools.
// Imports are all single-line named imports. Fail explicitly on new module forms.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { DIGEST } from '../src/model.mjs';
const root = new URL('../', import.meta.url);
const read = (name) => readFileSync(new URL(name, root));
const source = (name) => read(name).toString().replaceAll('\r\n', '\n');
const moduleText = (name) => {
  const original = source('src/' + name + '.mjs');
  const names = Array.from(
    original.matchAll(/^export (?:function|class|const) (\w+)/gm),
    (m) => m[1]
  );
  const text = original
    .replace(/^import \{[^\n]*?\} from '[^']+';\n/gm, '')
    .replace(/^export (?=(?:function|class|const) )/gm, '');
  if (/^\s*(?:import|export)\s/m.test(text)) throw Error('Unsupported module syntax in ' + name);
  if (name === 'model' || !names.length) return text;
  return 'const {' + names + '}=(()=>{\n' + text + '\nreturn {' + names + '};\n})();';
};
const base64 = (name) => read(name).toString('base64');
const replace = (text, needle, replacement) => {
  if (text.split(needle).length !== 2) throw Error('Expected exactly one ' + needle.slice(0, 62));
  return text.replace(needle, () => replacement);
};
const data = read('data/flywire.bin');
if (createHash('sha256').update(data).digest('hex') !== DIGEST) throw Error('Corrupt data');
const worker = ['model', 'validation', 'coast', 'worker'].map(moduleText).join('\n');
const app = ['model', 'ui', 'brain', 'print', 'verify', 'dark', 'visions', 'dream', 'app']
  .map(moduleText)
  .join('\n');
let script = replace(
  app,
  "new URL('./worker.mjs', import.meta.url), { type: 'module' }",
  'URL.createObjectURL(new Blob([' + JSON.stringify(worker) + "],{type:'text/javascript'}))"
);
script = replace(
  script,
  "fetch('data/flywire.bin')",
  "fetch('data:application/octet-stream;base64," + data.toString('base64') + "')"
);
const css = source('src/style.css').replace(
  /\.\.\/assets\/([a-z]+\.ttf)/g,
  (_, name) => 'data:font/ttf;base64,' + base64('assets/' + name)
);
let html = source('index.html').replaceAll(
  'assets/mark.svg',
  'data:image/svg+xml;base64,' + base64('assets/mark.svg')
);
html = replace(
  html,
  'assets/specimen.svg',
  'data:image/svg+xml;base64,' + base64('assets/specimen.svg')
);
html = replace(
  html,
  '<link rel="stylesheet" href="src/style.css" />',
  '<style>' + css + '</style>'
);
html = replace(html, '<script type="module" src="src/app.mjs"></script>', '');
const notices = [
  'LICENSE',
  'data/NOTICE.md',
  ...['spacegrotesk', 'ibmplexmono', 'manrope'].map((n) => 'assets/' + n + '-OFL.txt'),
]
  .map(source)
  .join('\n\n');
html = replace(
  html,
  '</body>',
  '<template id="notices">' +
    notices.replaceAll('&', '&amp;').replaceAll('<', '&lt;') +
    '</template>\n<script type="module">\n' +
    script.replaceAll('</script', '<\\/script') +
    '\n</script>\n</body>'
);
mkdirSync(new URL('dist/', root), { recursive: true });
writeFileSync(new URL('dist/Afterfly.html', root), html);
console.log('Created dist/Afterfly.html (' + (Buffer.byteLength(html) / 1e6).toFixed(1) + ' MB)');
