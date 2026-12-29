import test from 'node:test';
import assert from 'node:assert/strict';
import { gather, computeTerrainAnalysis, slopeColour, twiColour, aspectName, leaveOutWater } from '../terrain-analysis.js';

test('computeTerrainAnalysis measures exact 45-degree plane slope and higher TWI in a valley channel', () => {
  // 21x21 V-shaped valley tilted south, 45-degree walls
  const nx = 21, ny = 21, cell = 10, z = new Float32Array(nx * ny);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    z[j * nx + i] = Math.abs(i - 10) * cell - j * 0.5;
  }
  const g = { nx, ny, cell, z, zmin: -10, zmax: 100 };
  const a = computeTerrainAnalysis(g, 64);
  const wall = a.sampleLocal(-50, 0);
  const thalweg = a.sampleLocal(0, 80);
  assert.ok(wall && Math.abs(wall.deg - 45) < 1.5, `expected ~45 deg wall, got ${wall?.deg}`);
  assert.equal(wall.aspect, 'E');
  assert.ok(thalweg && thalweg.twi > wall.twi + 2, `valley channel TWI (${thalweg?.twi}) should exceed wall (${wall?.twi})`);
});

test('slopeColour and twiColour mask below thresholds and return valid RGBA', () => {
  assert.equal(slopeColour(4.9, 5), null);
  assert.ok(slopeColour(30, 5)[0] > 200);
  assert.equal(twiColour(7.5, 8), null);
  assert.ok(twiColour(12, 8)[2] > 100);
  assert.equal(aspectName(0), 'N');
  assert.equal(aspectName(225), 'SW');
});

test('slope is right up to the edge, beside gaps, and on any grid', () => {
  const nx = 101, ny = 77, cell = 2, z = new Float32Array(nx * ny); for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) z[j * nx + i] = i * cell * .5;   // rises to the east: 26.57 deg, faces west
  for (let k = 0; k < 6; k++) z[(30 + k) * nx + 40] = NaN;
  for (const slopeCells of [1024, 60]) {
    const a = computeTerrainAnalysis({ nx, ny, cell, z }, { slopeCells }), good = a.slopeDeg.filter(v => v === v);
    assert.ok(Math.min(...good) > 26.4 && Math.max(...good) < 26.7, `${slopeCells}: ${Math.min(...good)} to ${Math.max(...good)}`);
    assert.equal(a.sampleLocal(-nx * cell / 2 + .5, 0).aspect, 'W');
  }
});

test('a steep bank a few metres wide keeps its slope', () => {
  const nx = 600, ny = 600, cell = 1, z = new Float32Array(nx * ny); for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) z[j * nx + i] = Math.min(6, Math.max(0, i - 300)) * 1;   // 6 m at 45 deg
  assert.ok(Math.abs(computeTerrainAnalysis({ nx, ny, cell, z }).maxSlope - 45) < .1);
});

test('water runs on through a hollow, and water from outside the site is marked', () => {
  const w = 41, h = 21, z = new Float32Array(w * h); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) z[j * w + i] = 100 - i + Math.abs(j - 10) * .5;   // a valley that falls to the east
  for (let j = 9; j < 12; j++) for (let i = 18; i < 21; i++) z[j * w + i] -= 30;                                                                          // with a pit in it
  const { acc, open } = gather({ w, h, z }), out = 10 * w + w - 1;
  assert.ok(acc[out] > w * h * .5, `only ${acc[out]} of ${w * h} cells reach the way out`);
  assert.equal(open[10 * w + 20], 1);                                // the valley floor starts at the edge of the site
  const hill = new Float32Array(w * h); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) hill[j * w + i] = -Math.hypot(i - 20, j - 10);
  assert.equal(gather({ w, h, z: hill }).open.reduce((a, b) => a + b, 0), 0);   // nothing runs onto a hill from outside
});

test('wetness leaves out rivers and lakes, but not an island or a wetland', () => {
  const ana = { wet: { w: 20, h: 10 }, twi: new Float32Array(200).fill(9) }, at = (c, r) => ana.twi[r * 20 + c], box = (x, y, X, Y) => [x, y, X, y, X, Y, x, Y];
  const L = { pp: [...box(-100, -50, 0, 50), ...box(-60, -20, -40, 20), ...box(50, -50, 100, 50)], rs: [0, 4, 8, 12], rpoly: [0, 0, 1], pk: [10, 11] };
  leaveOutWater(ana, L, 200, 100);
  assert.ok(Number.isNaN(at(0, 0)) && Number.isNaN(at(9, 9))); assert.equal(at(5, 5), 9); assert.equal(at(10, 5), 9); assert.equal(at(18, 5), 9);
  assert.equal(ana.twi.filter(v => v !== v).length, 100 - 8);
  leaveOutWater(ana, { ...L, pk: [11, 11] }, 200, 100); assert.equal(ana.twi.filter(v => v !== v).length, 0);
});
