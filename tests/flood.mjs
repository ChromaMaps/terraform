import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

const EMPTY = 'data:text/javascript,export default {};';
registerHooks({ resolve: (id, ctx, next) => /^https:/.test(id) ? /npm\/proj4@/.test(id) ? next('proj4', { ...ctx, parentURL: import.meta.url }) : { url: EMPTY, shortCircuit: true } : next(id, ctx) });
let FL, TC;
try { await import('proj4'); [FL, TC] = [await import('../flood.js'), await import('../terrain-core.js')]; } catch (e) { if (process.env.CI || e.code !== 'ERR_MODULE_NOT_FOUND') throw e; }

test('inFlood accepts Canadian sites and rejects outside Canada', { skip: !FL }, () => {
  assert.equal(FL.inFlood(TC.makeFrame({ lat: 56.7267, lon: -111.3810, width: 1500, height: 1500 })), true);
  assert.equal(FL.inFlood(TC.makeFrame({ lat: 53.5444, lon: -113.4909, width: 1500, height: 1500 })), true);
  assert.equal(FL.inFlood(TC.makeFrame({ lat: 48.858, lon: 2.2945, width: 1500, height: 1500 })), true);
  assert.equal(FL.inFlood({ lat: -65, lon: 0 }), false);
  assert.equal(Object.keys(FL.FLOOD_MODES).length, 5);
});

test('floodColour masks below threshold and ramps blue-dominant', { skip: !FL }, () => {
  assert.equal(FL.floodColour(NaN, 20), null);
  assert.equal(FL.floodColour(19.9, 20), null);
  const mid = FL.floodColour(45, 20);
  const hi = FL.floodColour(90, 20);
  assert.ok(mid && mid[2] > mid[0], 'flood colour should be blue-dominant');
  assert.ok(hi && hi[3] > mid[3], 'higher susceptibility should have higher opacity');
});

test('sampleGridFlood projects a synthetic EPSG:3979 raster onto a UTM terrain grid', { skip: !FL }, () => {
  const f = TC.makeFrame({ lat: 53.5444, lon: -113.4909, width: 1000, height: 1000 });
  const g = { nx: 20, ny: 20, cell: 50, x0: f.xmin, y0: f.ymax, zone: f.zone };
  const w = 100, h = 100, data = new Float32Array(w * h).fill(64);
  const flood = { data, w, h, wx: -1300000, wy: 800000, res: 2500 };
  const s = FL.sampleGridFlood(g, flood, 20);
  assert.equal(s.cw, 20);
  assert.equal(s.ch, 20);
  assert.ok(Math.abs(s.pcts[0] - 64) < 0.01);
});
