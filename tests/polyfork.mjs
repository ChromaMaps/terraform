import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  POLYFORK_LANDMARKS,
  nearbyPolyfork,
  desaturateColorArray,
  overlappingBuildingIndices,
} from '../landmarks/polyfork.js';

function haversineM(lat1, lon1, lat2, lon2) {
  const R = 6371000, r = Math.PI / 180;
  const dLat = (lat2 - lat1) * r, dLon = (lon2 - lon1) * r;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * r) * Math.cos(lat2 * r) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

test('POLYFORK_LANDMARKS has zero spatial overlaps (<120 m) with core, wheels, or city-pack landmarks', () => {
  const root = path.resolve(import.meta.dirname, '..');
  const bd = fs.readFileSync(path.join(root, 'building-data.js'), 'utf8');
  const existing = [];
  for (const m of bd.matchAll(/\[\s*'([^']+)'\s*,\s*'([^']+)'\s*,\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)/g)) {
    existing.push({ key: m[1], lon: +m[3], lat: +m[4] });
  }
  for (const m of bd.matchAll(/\{key:'([^']+)',\s*name:'([^']+)',\s*center:\[(-?\d*\.?\d+),(-?\d*\.?\d+)\]/g)) {
    existing.push({ key: m[1], lon: +m[3], lat: +m[4] });
  }
  const packDir = path.join(root, 'landmarks', 'packs');
  for (const f of fs.readdirSync(packDir)) {
    if (!f.endsWith('.json') || f === 'index.json') continue;
    const j = JSON.parse(fs.readFileSync(path.join(packDir, f), 'utf8'));
    for (const s of j.sites || []) existing.push({ key: s.key, lon: s.lon, lat: s.lat });
  }
  assert.ok(existing.length >= 150);
  for (const p of POLYFORK_LANDMARKS) {
    for (const e of existing) {
      const d = haversineM(p.lat, p.lon, e.lat, e.lon);
      assert.ok(d >= 120, `Overlap: ${p.key} is ${Math.round(d)} m from existing ${e.key}`);
    }
  }
});

test('POLYFORK_LANDMARKS Wave 1-4 entries have unique keys/slugs and valid coordinates, scale, height', () => {
  assert.equal(POLYFORK_LANDMARKS.length, 161);
  const keys = new Set(), slugs = new Set();
  for (const e of POLYFORK_LANDMARKS) {
    assert.ok(e.key && e.name && e.slug && e.city);
    assert.ok(!keys.has(e.key), `duplicate key: ${e.key}`);
    assert.ok(!slugs.has(e.slug), `duplicate slug: ${e.slug}`);
    keys.add(e.key); slugs.add(e.slug);
    assert.ok(Number.isFinite(e.lat) && Math.abs(e.lat) <= 90);
    assert.ok(Number.isFinite(e.lon) && Math.abs(e.lon) <= 180);
    assert.ok(e.scale > 0 && e.height > 0 && e.radius > 0);
  }
});

test('nearbyPolyfork matches global Wave 1 clusters and skips Edmonton', () => {
  const london = nearbyPolyfork({ lat: 51.505, lon: -0.135, width: 2200, height: 1500 });
  assert.deepEqual(
    london.map(e => e.key).sort(),
    ['buckingham_palace', 'national_gallery', 'nelsons_column', 'piccadilly_screens', 'shaftesbury_eros']
  );

  const shanghai = nearbyPolyfork({ lat: 31.236, lon: 121.503, width: 1500, height: 1500 });
  assert.deepEqual(
    shanghai.map(e => e.key).sort(),
    ['jin_mao_tower', 'oriental_pearl', 'shanghai_tower', 'shanghai_wfc']
  );

  const ba = nearbyPolyfork({ lat: -34.606, lon: -58.373, width: 2000, height: 1500 });
  assert.deepEqual(
    ba.map(e => e.key).sort(),
    ['casa_rosada', 'obelisco_ba', 'puente_mujer', 'teatro_colon']
  );

  const moscow = nearbyPolyfork({ lat: 55.7525, lon: 37.622, width: 800, height: 800 });
  assert.deepEqual(
    moscow.map(e => e.key).sort(),
    ['spasskaya_tower', 'st_basils']
  );

  const nyc = nearbyPolyfork({ lat: 40.754, lon: -73.974, width: 1800, height: 1800 });
  assert.deepEqual(
    nyc.map(e => e.key).sort(),
    ['grand_central', 'rockefeller_center', 'un_hq']
  );

  const rio = nearbyPolyfork({ lat: -22.952, lon: -43.210, width: 1000, height: 1000 });
  assert.deepEqual(rio.map(e => e.key), ['christ_redeemer']);

  const edmonton = nearbyPolyfork({ lat: 53.5444, lon: -113.4909, width: 1500, height: 1500 });
  assert.equal(edmonton.length, 0);
});

test('desaturateColorArray softens bright RGB while preserving neutral grey', () => {
  const arr = new Float32Array([1.0, 0.0, 0.0, 0.5, 0.5, 0.5]);
  desaturateColorArray(arr, 3, 0.25, false);
  assert.ok(arr[0] < 0.85 && arr[0] > 0.78);
  assert.ok(arr[1] > 0.04 && arr[1] < 0.07);
  assert.ok(Math.abs(arr[3] - 0.5) < 1e-6);
  assert.ok(Math.abs(arr[4] - 0.5) < 1e-6);
  assert.ok(Math.abs(arr[5] - 0.5) < 1e-6);
});

test('overlappingBuildingIndices suppresses footprints inside landmark radius', () => {
  const g = { zone: 30, x0: 0, y0: 1000, nx: 100, ny: 100, cell: 10 };
  const toUTM = () => [500, 500];
  const B = {
    starts: [0, 4, 8],
    pts: new Float32Array([
      -10, -10, 10, -10, 10, 10, -10, 10,
      200, 200, 220, 200, 220, 220, 200, 220,
    ]),
    base: new Float32Array([0, 0]),
  };
  const hide = overlappingBuildingIndices(B, g, [{ lat: 0, lon: 0, radius: 50 }], toUTM);
  assert.equal(hide.has(0), true);
  assert.equal(hide.has(1), false);
});
