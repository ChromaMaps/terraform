import test from 'node:test';
import assert from 'node:assert/strict';
import { extractTrafficRoads } from '../traffic.js';

test('extractTrafficRoads keeps paved city roads and rejects trails, RoW, service roads, and bridges', () => {
  const L = {
    // 5 lines: [0] arterial 12m, [1] minor 7m, [2] service 4.5m, [3] cutline/trail lk=5, [4] pipeline RoW lk=6, [5] bridge lb=1
    lp: new Float32Array([
      0, 0, 120, 0,
      0, 20, 100, 20,
      0, 40, 120, 40,
      0, 60, 120, 60,
      0, 80, 120, 80,
      0, 100, 120, 100,
    ]),
    ls: new Uint32Array([0, 2, 4, 6, 8, 10, 12]),
    lk: new Uint8Array([1, 1, 1, 5, 6, 1]),
    lw: new Float32Array([12, 7, 4.5, 10, 12, 12]),
    lb: new Uint8Array([0, 0, 0, 0, 0, 1]),
  };
  const urban = extractTrafficRoads(L, { urban: true });
  assert.equal(urban.length, 2, 'urban mode keeps arterial (12 m) and minor city street (7 m) only');
  assert.deepEqual(urban.map(r => r.w), [12, 7]);

  const rural = extractTrafficRoads(L, { urban: false });
  assert.equal(rural.length, 1, 'non-urban mode keeps only >= 8 m highways');
  assert.equal(rural[0].w, 12);
});
