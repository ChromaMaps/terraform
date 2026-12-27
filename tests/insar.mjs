import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

const EMPTY = 'data:text/javascript,export default {};';
registerHooks({ resolve: (id, ctx, next) => /^https:/.test(id) ? /npm\/proj4@/.test(id) ? next('proj4', { ...ctx, parentURL: import.meta.url }) : { url: EMPTY, shortCircuit: true } : next(id, ctx) });
let INS, TC;
try { await import('proj4'); [INS, TC] = [await import('../insar.js'), await import('../terrain-core.js')]; } catch (e) { if (process.env.CI || e.code !== 'ERR_MODULE_NOT_FOUND') throw e; }

test('inInSAR accepts Canadian sites and rejects outside coverage', { skip: !INS }, () => {
  assert.equal(INS.inInSAR(TC.makeFrame({ lat: 56.7267, lon: -111.3810, width: 1500, height: 1500 })), true);
  assert.equal(INS.inInSAR(TC.makeFrame({ lat: 53.5444, lon: -113.4909, width: 1500, height: 1500 })), true);
  assert.equal(INS.inInSAR(TC.makeFrame({ lat: 48.858, lon: 2.2945, width: 1500, height: 1500 })), false);
  assert.equal(INS.inInSAR(TC.makeFrame({ lat: 80, lon: -100, width: 1500, height: 1500 })), false);
  assert.equal(Object.keys(INS.INSAR_MODES).length, 4);
});

test('insarColour masks sub-threshold and non-finite rates, diverges red vs blue', { skip: !INS }, () => {
  assert.equal(INS.insarColour(NaN, 3), null);
  assert.equal(INS.insarColour(2.9, 3), null);
  assert.equal(INS.insarColour(-2.9, 3), null);
  const sub = INS.insarColour(-15, 3, 20);
  const up = INS.insarColour(15, 3, 20);
  assert.ok(sub && sub[0] > sub[2], 'default: subsidence should be red-dominant');
  assert.ok(up && up[2] > up[0], 'default: uplift should be blue-dominant');
  const subFlip = INS.insarColour(-15, 3, 20, true);
  const upFlip = INS.insarColour(15, 3, 20, true);
  assert.ok(upFlip && upFlip[0] > upFlip[2], 'flipped: positive should be red-dominant');
  assert.ok(subFlip && subFlip[2] > subFlip[0], 'flipped: negative should be blue-dominant');
  assert.ok(sub[3] > 0.35 && sub[3] <= 0.85);
});

test('sampleGridInSAR projects a synthetic EPSG:3979 raster onto a UTM terrain grid', { skip: !INS }, () => {
  const f = TC.makeFrame({ lat: 53.5444, lon: -113.4909, width: 1000, height: 1000 });
  const g = { nx: 20, ny: 20, cell: 50, x0: f.xmin, y0: f.ymax, zone: f.zone };
  const w = 100, h = 100, data = new Float32Array(w * h).fill(-0.012);
  const insar = { data, w, h, wx: -1300000, wy: 800000, res: 2500 };
  const s = INS.sampleGridInSAR(g, insar, 20);
  assert.equal(s.cw, 20);
  assert.equal(s.ch, 20);
  assert.ok(Math.abs(s.rates[0] - (-12)) < 0.01);
});
