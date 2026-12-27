import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

const EMPTY = 'data:text/javascript,export default {};';
registerHooks({ resolve: (id, ctx, next) => /^https:/.test(id) ? /npm\/proj4@/.test(id) ? next('proj4', { ...ctx, parentURL: import.meta.url }) : { url: EMPTY, shortCircuit: true } : next(id, ctx) });
let WT;
try { await import('proj4'); WT = await import('../wind-turbines.js'); } catch (e) { if (process.env.CI || e.code !== 'ERR_MODULE_NOT_FOUND') throw e; }

test('windLayersFor maps Canadian bboxes to matching province layer IDs', { skip: !WT }, () => {
  assert.ok(WT.windLayersFor([-114.1, 49.4, -113.8, 49.6]).includes(0), 'Pincher Creek should include Alberta (0)');
  assert.ok(WT.windLayersFor([-79.5, 43.5, -79.2, 43.8]).includes(7), 'Toronto should include Ontario (7)');
  assert.equal(WT.windLayersFor([2.2, 48.8, 2.4, 48.9]).length, 0, 'Paris should match no Canadian layers');
});

test('mergeWindTurbines replaces nearby OSM wind turbines and keeps other structures', { skip: !WT }, () => {
  const existing = [
    { kind: 'wind', x: 10, z: 20, h: 90, src: 'OSM' },
    { kind: 'wind', x: 400, z: 400, h: 90, src: 'OSM' },
    { kind: 'mast', x: 12, z: 22, h: 50, src: 'OSM' },
  ];
  const nrcan = [{ kind: 'wind', x: 18, z: 24, hub: 80, d: 90, h: 125, src: 'NRCan Wind Turbine Database' }];
  const merged = WT.mergeWindTurbines(existing, nrcan);
  assert.equal(merged.length, 3);
  assert.equal(merged.filter(s => s.kind === 'wind').length, 2);
  assert.ok(merged.some(s => s.src === 'NRCan Wind Turbine Database'));
  assert.ok(merged.some(s => s.kind === 'mast'));
});
