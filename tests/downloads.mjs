// Rules that keep first visits fast. See "First visits" in docs/performance.md.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { RangeSource } from '../chunked-source.js';

const root = new URL('../', import.meta.url), read = f => readFileSync(new URL(f, root), 'utf8');
test('every byte range request skips the browser cache, so pieces of one file arrive side by side', () => {
  let n = 0;
  for (const f of readdirSync(root).filter(f => f.endsWith('.js'))) for (const line of read(f).split('\n'))
    if (/fetch\(/.test(line) && /Range:/.test(line)) { n++; assert.match(line, /\.\.\.NO_STORE/, `${f}: ${line.trim().slice(0, 80)}`); }
  assert.ok(n >= 3);
  assert.doesNotMatch(read('context-core.js'), /new PMTiles\((OVERTURE|'|")/, 'PMTiles needs a RangeSource, not a bare address');
});
test('RangeSource asks for the exact bytes and copes with the end of the file', async () => {
  const asked = [], real = globalThis.fetch;
  globalThis.fetch = async (u, o) => { asked.push([o.headers.Range, o.cache]); return new Response(new Uint8Array([1, 2, 3]), { status: 206, headers: { 'Content-Range': 'bytes 10-12/13' } }); };
  try { const { data } = await new RangeSource('https://x.test/a').getBytes(10, 8); assert.deepEqual([...new Uint8Array(data)], [1, 2, 3]); }
  finally { globalThis.fetch = real; }
  assert.deepEqual(asked, [['bytes=10-17', 'no-store']]);
});
test('each layer switch has an icon', () => {
  const app = read('app.js'), paths = app.slice(app.indexOf('const paths = {'), app.indexOf('.lrow input'));
  for (const [, id] of read('dev.html').matchAll(/<input[^>]*data-layer="(\w+)"/g)) assert.ok(paths.includes(`${id}:`), id);
});
