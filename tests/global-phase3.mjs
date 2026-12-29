import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

const EMPTY = 'data:text/javascript,export default {};';
registerHooks({ resolve: (id, ctx, next) => /^https:/.test(id) ? /npm\/proj4@/.test(id) ? next('proj4', { ...ctx, parentURL: import.meta.url }) : { url: EMPTY, shortCircuit: true } : next(id, ctx) });

const { inUS, inUK, fmtUsgsReading } = await import('../instrumentation.js');

test('global Phase 3 region guards classify US and UK cleanly', () => {
  assert.equal(inUS({ lat: 47.60, lon: -122.33 }), true);   // Seattle
  assert.equal(inUS({ lat: 29.95, lon: -90.07 }), true);    // New Orleans
  assert.equal(inUS({ lat: 51.50, lon: -0.12 }), false);    // London
  assert.equal(inUK({ lat: 51.50, lon: -0.12 }), true);     // London
  assert.equal(inUK({ lat: 47.60, lon: -122.33 }), false);  // Seattle
});

test('global Phase 3 USGS reading converter converts imperial flow/stage/groundwater to metric', () => {
  assert.equal(fmtUsgsReading('00060', '100'), 'Flow 2.8 m³/s');
  assert.equal(fmtUsgsReading('00065', '10'), 'Stage 3.05 m');
  assert.equal(fmtUsgsReading('72019', '20'), 'Depth to water 6.10 m');
  assert.equal(fmtUsgsReading('00060', 'NaN'), '');
});
