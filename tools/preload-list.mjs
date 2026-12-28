// Writes dev.html's modulepreload list: every module the tool needs at start, so the browser fetches them side by
// side instead of finding them one after another. Run after adding, removing or renaming a module:
//   node tools/preload-list.mjs          (write)      node tools/preload-list.mjs --check   (tests)
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = join(dirname(fileURLToPath(import.meta.url)), '..'), A = '<!-- modules:start -->', Z = '<!-- modules:end -->';
let html = readFileSync(join(root, 'dev.html'), 'utf8');
const eol = html.includes('\r\n') ? '\r\n' : '\n';
const seen = new Map(), bare = new Set();
const walk = (file, query) => {
  file = file.replaceAll('\\', '/');
  if (seen.has(file)) return; seen.set(file, query);
  const text = readFileSync(join(root, file), 'utf8').replace(/^\s*\/\/.*$/gm, '');
  for (const [, u] of text.matchAll(/^\s*(?:(?:import|export)\b[^'"();=]*?\bfrom|import)\s*['"]([^'"]+)['"]/gm)) {
    if (u.startsWith('.')) { const [path, q = ''] = u.split('?'); walk(normalize(join(dirname(file), path)), q); } else bare.add(u);
  }
};
// The map's own modules come first. Files arrive in this order, so the map starts before the 3D part is here.
const entry = name => { const [, file, q] = html.match(new RegExp(`type="module" src="\\./(${name})\\?([^"]+)"`)); walk(file, q); };
entry('site-map\\.js'); const early = [...bare]; entry('app\\.js');
const map = JSON.parse(html.match(/<script type="importmap">([\s\S]*?)<\/script>/)[1]).imports;
const url = u => /^https:/.test(u) ? u : map[u] ?? (u.startsWith('three/addons/') ? map['three/addons/'] + u.slice(13) : null);
const list = [...seen].map(([f, v]) => `./${f}${v ? `?${v}` : ''}`), first = list.indexOf('./app.js?' + seen.get('app.js'));
list.splice(first, 0, ...[...bare].filter(u => !early.includes(u)).map(url).filter(Boolean)); list.unshift(...early.map(url).filter(Boolean));
const block = `${A}${eol}${list.map(u => `<link rel="modulepreload" href="${u}">`).join(eol)}${eol}${Z}`;
const next = html.includes(A) ? html.replace(new RegExp(`${A}[\\s\\S]*?${Z}`), () => block) : html.replace('<link rel="stylesheet" href="./styles.css', () => `${block}${eol}<link rel="stylesheet" href="./styles.css`);
if (process.argv.includes('--check')) { if (next !== html) { console.error('dev.html module list is out of date: run node tools/preload-list.mjs'); process.exit(1); } }
else { writeFileSync(join(root, 'dev.html'), next); console.log(list.length, 'modules'); }
