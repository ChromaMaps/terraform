import test from 'node:test';
import assert from 'node:assert/strict';
import {
  POLYFORK_PILOT,
  nearbyPolyfork,
  desaturateColorArray,
  overlappingBuildingIndices,
} from '../landmarks/polyfork.js';

test('POLYFORK_PILOT entries have valid coordinates, slugs, and positive heights', () => {
  assert.equal(POLYFORK_PILOT.length, 4);
  for (const e of POLYFORK_PILOT) {
    assert.ok(e.key && e.name && e.slug);
    assert.ok(Number.isFinite(e.lat) && Math.abs(e.lat) <= 90);
    assert.ok(Number.isFinite(e.lon) && Math.abs(e.lon) <= 180);
    assert.ok(e.height > 0 && e.radius > 0);
  }
});

test('nearbyPolyfork matches London and Rio and skips Edmonton', () => {
  const london = nearbyPolyfork({ lat: 51.505, lon: -0.135, width: 2200, height: 1500 });
  assert.deepEqual(
    london.map(e => e.key).sort(),
    ['buckingham_palace', 'national_gallery', 'nelsons_column']
  );

  const rio = nearbyPolyfork({ lat: -22.952, lon: -43.210, width: 1000, height: 1000 });
  assert.deepEqual(rio.map(e => e.key), ['christ_redeemer']);

  const edmonton = nearbyPolyfork({ lat: 53.5444, lon: -113.4909, width: 1500, height: 1500 });
  assert.equal(edmonton.length, 0);
});

test('desaturateColorArray softens bright RGB while preserving neutral grey', () => {
  const arr = new Float32Array([1.0, 0.0, 0.0, 0.5, 0.5, 0.5]);
  desaturateColorArray(arr, 3, 0.25, false);
  // Pure red pulled 25% toward luminance 0.2126
  assert.ok(arr[0] < 0.85 && arr[0] > 0.78);
  assert.ok(arr[1] > 0.04 && arr[1] < 0.07);
  // Neutral grey stays exact
  assert.ok(Math.abs(arr[3] - 0.5) < 1e-6);
  assert.ok(Math.abs(arr[4] - 0.5) < 1e-6);
  assert.ok(Math.abs(arr[5] - 0.5) < 1e-6);
});

test('overlappingBuildingIndices suppresses footprints inside landmark radius', () => {
  const g = { zone: 30, x0: 0, y0: 1000, nx: 100, ny: 100, cell: 10 };
  const toUTM = () => [500, 500]; // maps to model (0, 0)
  const B = {
    starts: [0, 4, 8],
    pts: new Float32Array([
      -10, -10, 10, -10, 10, 10, -10, 10,       // b=0 at (0, 0) -> inside radius 50
      200, 200, 220, 200, 220, 220, 200, 220,   // b=1 at (210, 210) -> outside
    ]),
    base: new Float32Array([0, 0]),
  };
  const hide = overlappingBuildingIndices(B, g, [{ lat: 0, lon: 0, radius: 50 }], toUTM);
  assert.equal(hide.has(0), true);
  assert.equal(hide.has(1), false);
});
