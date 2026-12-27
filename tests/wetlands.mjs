import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

const EMPTY = 'data:text/javascript,export default {};';
registerHooks({ resolve: (id, ctx, next) => /^https:/.test(id) ? /npm\/proj4@/.test(id) ? next('proj4', { ...ctx, parentURL: import.meta.url }) : { url: EMPTY, shortCircuit: true } : next(id, ctx) });
let WET, TC;
try { await import('proj4'); [WET, TC] = [await import('../wetlands.js'), await import('../terrain-core.js')]; } catch (e) { if (process.env.CI || e.code !== 'ERR_MODULE_NOT_FOUND') throw e; }

test('inWetlands accepts Canadian sites and exposes 5 CWI classes', { skip: !WET }, () => {
  assert.equal(WET.inWetlands(TC.makeFrame({ lat: 56.7267, lon: -111.3810, width: 1500, height: 1500 })), true);
  assert.equal(WET.inWetlands(TC.makeFrame({ lat: 48.858, lon: 2.2945, width: 1500, height: 1500 })), false);
  assert.equal(Object.keys(WET.WETLAND_CLASSES).length, 5);
});

test('sampleGridWetlands projects categorical CWI classes without interpolating integers', { skip: !WET }, () => {
  const f = TC.makeFrame({ lat: 53.5444, lon: -113.4909, width: 1000, height: 1000 });
  const g = { nx: 20, ny: 20, cell: 50, x0: f.xmin, y0: f.ymax, zone: f.zone };
  const w = 100, h = 100, data = new Uint8Array(w * h).fill(2); // Fen
  const wet = { data, w, h, wx: -1300000, wy: 800000, res: 2500 };
  const s = WET.sampleGridWetlands(g, wet, 20);
  assert.equal(s.cw, 20);
  assert.equal(s.ch, 20);
  assert.equal(s.cls[0], 2);
});
