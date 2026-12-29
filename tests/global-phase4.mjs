import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

const EMPTY = 'data:text/javascript,export default {};';
registerHooks({ resolve: (id, ctx, next) => /^https:/.test(id) ? /npm\/proj4@/.test(id) ? next('proj4', { ...ctx, parentURL: import.meta.url }) : { url: EMPTY, shortCircuit: true } : next(id, ctx) });

const { inWildfires, inPermafrost } = await import('../geohazards.js');

test('global Phase 4 wildfire and glacier/permafrost guards cover US and global sites', () => {
  assert.equal(inWildfires({ lat: 39.75, lon: -121.60 }), true);  // Paradise, CA (NIFC)
  assert.equal(inWildfires({ lat: 56.72, lon: -111.38 }), true);  // Fort McMurray (NRCan)
  assert.equal(inWildfires({ lat: 46.55, lon: 7.98 }), false);    // Swiss Alps (outside CA/US)
  assert.equal(inPermafrost({ lat: 46.55, lon: 7.98 }), true);    // Swiss Alps (GLIMS Glaciers)
  assert.equal(inPermafrost({ lat: 62.45, lon: -114.37 }), true); // Yellowknife (Canada Permafrost)
});
