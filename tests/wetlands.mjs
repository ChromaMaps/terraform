import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

const EMPTY = 'data:text/javascript,export default {};';
registerHooks({ resolve: (id, ctx, next) => /^https:/.test(id) ? /npm\/proj4@/.test(id) ? next('proj4', { ...ctx, parentURL: import.meta.url }) : { url: EMPTY, shortCircuit: true } : next(id, ctx) });
let WET, TC;
try { await import('proj4'); [WET, TC] = [await import('../wetlands.js'), await import('../terrain-core.js')]; } catch (e) { if (process.env.CI || e.code !== 'ERR_MODULE_NOT_FOUND') throw e; }

test('inWetlands accepts Canadian sites and exposes 5 CWI classes', { skip: !WET }, () => {
  assert.equal(WET.inWetlands(TC.makeFrame({ lat: 56.7267, lon: -111.3810, width: 1500, height: 1500 })), true);
  assert.equal(WET.inWetlands(TC.makeFrame({ lat: 48.858, lon: 2.2945, width: 1500, height: 1500 })), true);
  assert.equal(WET.inWetlands({ lat: -65, lon: 0 }), false);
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

test('wetland class numbers mean what NRCan says they mean', { skip: !WET }, () => {
  // From NRCan's legend and the colour table in the file (3 orange = Swamp, 4 yellow = Marsh), and the Pan-Arctic attribute table.
  assert.deepEqual([1, 2, 3, 4, 5].map(k => WET.WETLAND_CLASSES[k].name), ['Bog', 'Fen', 'Swamp', 'Marsh', 'Shallow water']);
});

test('the names beside the map and in the settings follow the same numbers', { skip: !WET }, async () => {
  const { read } = await import('../ground-maps.js'), { readFileSync } = await import('node:fs'), page = readFileSync(new URL('../dev.html', import.meta.url), 'utf8');
  const box = { x0: 0, y0: 100, W: 100, H: 100 };
  for (const [k, c] of Object.entries(WET.WETLAND_CLASSES)) {
    assert.equal(read('wetlands', { kind: 'grid', w: 1, h: 1, a: [+k] }, box, 0, 0), c.name);
    assert.ok(page.includes(`data-wcls="${k}" checked><i style="background:rgb(${c.rgb.join(',')})"></i>${c.name}</label>`), c.name);
  }
  assert.equal(read('wetlands', { kind: 'grid', w: 1, h: 1, a: [WET.NO_DATA] }, box, 0, 0), 'No data');
  assert.equal(read('wetlands', { kind: 'grid', w: 1, h: 1, a: [0] }, box, 0, 0), 'Not wetland');
});
