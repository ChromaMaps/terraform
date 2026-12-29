import test from 'node:test';
import assert from 'node:assert/strict';
import { gemFile, gemFiles, joinIn, REACH, GEM_BASE } from '../gem15.js';

const name = u => u.slice(GEM_BASE.length + 1).replace('/dtm/zall/mosaic.tif', '');
test('GEM-15 files are named as in Google\'s own catalogue', () => {
  for (const [lon, lat, want] of [[-114, 53, 'p50_m120/wm114s53'], [-71, -1, 'm10_m80/wm71sm1'], [-80, -9, 'm10_m80/wm80sm9'], [140, -31, 'm40_p140/w140sm31'], [0, 40, 'p40_p0/w0s40'], [9, 49, 'p40_p0/w9s49'], [100, 0, 'p0_p100/w100s0'], [-140, 69, 'p60_m140/wm140s69']]) assert.equal(name(gemFile(lon, lat)), want);
});
test('a site over a degree line asks for both files, one inside a degree for one', () => {
  assert.deepEqual(gemFiles([-114.02, 53.4, -113.98, 53.42]).map(name), ['p50_m120/wm115s53', 'p50_m120/wm114s53']);
  assert.equal(gemFiles([-117.6, 56.97, -117.55, 57.01]).length, 2);
  assert.equal(gemFiles([-117.6, 56.2, -117.55, 56.25]).length, 1);
  assert.deepEqual(gemFiles([0, 85, 1, 86]), []); assert.deepEqual(gemFiles([NaN, 0, 1, 1]), []);
});
const grid = (w, h, f) => Float32Array.from({ length: w * h }, (_, k) => f(k % w, Math.floor(k / w)));
test('a coarser source meets the better one at the join and is itself again further off', () => {
  const w = 120, h = 40, ground = grid(w, h, i => 600 + i * .2), z = ground.map((v, k) => k % w < 60 ? v : NaN), base = ground.map(v => v - 6), before = z.slice();
  assert.equal(joinIn(z, base, w, h, 15).filled, 60 * h);
  for (let k = 0; k < z.length; k++) if (before[k] === before[k]) assert.equal(z[k], before[k]);
  const at = i => z[20 * w + i] - ground[20 * w + i]; assert.ok(Math.abs(at(60)) < 1.2, at(60)); assert.ok(at(60) > at(70) && at(70) > at(100)); assert.ok(Math.abs(at(60 + REACH / 15 * 4) + 6) < .3);
});
test('with datum, the whole source moves by the median, unless that is over 3 m', () => {
  const w = 100, h = 40, ground = grid(w, h, (i, j) => 600 + j), z = () => ground.map((v, k) => k % w < 50 ? v : NaN);
  let a = z(), r = joinIn(a, ground.map(v => v - .5), w, h, 15, { datum: true }); assert.ok(Math.abs(r.shift - .5) < .001); assert.ok(a.every((v, k) => Math.abs(v - ground[k]) < .01));
  assert.equal(joinIn(z(), ground.map(v => v - 8), w, h, 15, { datum: true }).shift, 0);
});
test('no easing beside treetops or without enough overlap, and blanks in both stay blank', () => {
  const w = 60, h = 20, z = grid(w, h, i => i < 30 ? 20 : NaN), base = grid(w, h, i => i > 50 ? NaN : 10);
  joinIn(z, base, w, h, 15, { ease: false }); assert.equal(z[30], 10); assert.ok(Number.isNaN(z[55]));
  const few = grid(w, h, (i, j) => i < 2 && j < 4 ? 20 : NaN); joinIn(few, base, w, h, 15); assert.equal(few[5], 10);
});
test('the full build is never asked for as a preview: that drops the survey names', async () => {
  const { readFileSync } = await import('node:fs'), src = readFileSync(new URL('../build-worker.js', import.meta.url), 'utf8');
  assert.match(src, /const full = TC\.buildGrid\(frame, \{ \.\.\.opts, preview: false,/);
});
