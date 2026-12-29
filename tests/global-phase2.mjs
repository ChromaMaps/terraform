import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

const EMPTY = 'data:text/javascript,export default {};';
registerHooks({ resolve: (id, ctx, next) => /^https:/.test(id) ? /npm\/proj4@/.test(id) ? next('proj4', { ...ctx, parentURL: import.meta.url }) : { url: EMPTY, shortCircuit: true } : next(id, ctx) });

const { inWetlands, jrcTileTag, jrcTilesForBbox } = await import('../wetlands.js');
const { inFlood } = await import('../flood.js');

test('global Phase 2 JRC tile naming covers all 4 hemispheres and stitches 10-degree seams', () => {
  assert.equal(jrcTileTag(-122.42, 37.77), '130W_40N');  // San Francisco
  assert.equal(jrcTileTag(7.98, 46.55), '0E_50N');       // Swiss Alps
  assert.equal(jrcTileTag(139.69, 35.68), '130E_40N');   // Tokyo
  assert.equal(jrcTileTag(151.21, -33.87), '150E_30S');  // Sydney
  // Straddling Prime Meridian (Greenwich, London) -> 2 tiles
  assert.deepEqual(jrcTilesForBbox(-0.05, 51.45, 0.05, 51.55).map(t => t.tag), ['10W_60N', '0E_60N']);
  // Straddling 120W & 50N corner -> 4 tiles
  assert.deepEqual(jrcTilesForBbox(-120.05, 49.95, -119.95, 50.05).map(t => t.tag), ['130W_60N', '120W_60N', '130W_50N', '120W_50N']);
});

test('global Phase 2 inWetlands and inFlood cover 50S to 80N globally', () => {
  for (const fn of [inWetlands, inFlood]) {
    assert.equal(fn({ lat: 53.54, lon: -113.49 }), true);  // Edmonton
    assert.equal(fn({ lat: 37.77, lon: -122.42 }), true);  // San Francisco
    assert.equal(fn({ lat: 35.68, lon: 139.69 }), true);   // Tokyo
    assert.equal(fn({ lat: -33.87, lon: 151.21 }), true);  // Sydney
    assert.equal(fn({ lat: -65, lon: 0 }), false);         // Antarctica
  }
});
