import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

const EMPTY = 'data:text/javascript,export default {};';
registerHooks({ resolve: (id, ctx, next) => /^https:/.test(id) ? /npm\/proj4@/.test(id) ? next('proj4', { ...ctx, parentURL: import.meta.url }) : { url: EMPTY, shortCircuit: true } : next(id, ctx) });
let GH, TC;
try { await import('proj4'); [GH, TC] = [await import('../geohazards.js'), await import('../terrain-core.js')]; } catch (e) { if (process.env.CI || e.code !== 'ERR_MODULE_NOT_FOUND') throw e; }

test('inPermafrost requires northern Canada (>= 50 N)', { skip: !GH }, () => {
  assert.equal(GH.inPermafrost(TC.makeFrame({ lat: 62.45, lon: -114.37, width: 1500, height: 1500 })), true);
  assert.equal(GH.inPermafrost(TC.makeFrame({ lat: 56.72, lon: -111.38, width: 1500, height: 1500 })), true);
  assert.equal(GH.inPermafrost(TC.makeFrame({ lat: 45.42, lon: -75.70, width: 1500, height: 1500 })), false);
  assert.equal(Object.keys(GH.PERMAFROST_LAYERS).length, 5);
});

test('quakeColor scales from cyan to red with magnitude and dedupeDams merges close records', { skip: !GH }, () => {
  assert.equal(GH.quakeColor(1.5), 0x5cc8d7);
  assert.equal(GH.quakeColor(2.5), 0xe8b83a);
  assert.equal(GH.quakeColor(3.5), 0xe07b2a);
  assert.equal(GH.quakeColor(5.0), 0xd93829);
  const deduped = GH.dedupeDams([
    { x: 0, z: 0, name: 'A' },
    { x: 30, z: 40, name: 'B' },   // 50 m away -> merged
    { x: 200, z: 0, name: 'C' },
  ], 80);
  assert.equal(deduped.length, 2);
  assert.deepEqual(deduped.map(d => d.name), ['A', 'C']);
});
