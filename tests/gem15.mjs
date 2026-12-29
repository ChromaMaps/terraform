import test from 'node:test';
import assert from 'node:assert/strict';
import { gemFile, gemFiles, fillLevelled, GEM_BASE } from '../gem15.js';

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
test('Google heights only fill gaps, moved to meet the lidar beside them', () => {
  const N = 1000, lidar = i => 600 + i * .1, z = Float32Array.from({ length: N }, (_, i) => i < 600 ? lidar(i) : NaN), gem = Float32Array.from({ length: N }, (_, i) => i > 950 ? NaN : lidar(i) - .5), before = z.slice(0, 600);
  const r = fillLevelled(z, gem); assert.equal(r.filled, 351); assert.ok(Math.abs(r.shift - .5) < .001); assert.ok(Math.abs(z[700] - lidar(700)) < .001); assert.deepEqual(z.slice(0, 600), before); assert.ok(Number.isNaN(z[980]));
});
test('no shift without enough overlap, over 3 m, or beside treetops', () => {
  const run = (over, off, opt) => { const z = new Float32Array(1000).fill(NaN).map((v, i) => i < over ? 10 : NaN); return fillLevelled(z, new Float32Array(1000).fill(10 - off), opt).shift; };
  assert.equal(run(50, 1), 0); assert.equal(run(500, 8), 0); assert.equal(run(500, 2, { level: false }), 0); assert.equal(run(500, 2), 2);
});
