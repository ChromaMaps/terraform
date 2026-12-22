import {test} from 'node:test';
import assert from 'node:assert/strict';
import {contourBands, autoInterval, sampleStep, bandColour} from '../contour-stack.js';

// A round hill on a 2 m grid, with a gap ring outside radius 70 cells.
function hill(n = 161, gap = true) {
  const z = new Float32Array(n * n), c = (n - 1) / 2;
  let zmin = Infinity, zmax = -Infinity;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const r = Math.hypot(i - c, j - c), v = 600 + 80 * Math.exp(-r * r / 1500);
    z[j * n + i] = gap && r > 70 ? NaN : v;
  }
  for (const v of z) if (v === v) { zmin = Math.min(zmin, v); zmax = Math.max(zmax, v); }
  return { z, nx: n, ny: n, cell: 2, zmin, zmax };
}
// Horizontal area of the upward (flat) triangles in a band's soup.
function flatArea(pos) {
  let a = 0;
  for (let t = 0; t < pos.length; t += 9) {
    if (pos[t + 1] !== pos[t + 4] || pos[t + 1] !== pos[t + 7]) continue;
    a += Math.abs((pos[t + 3] - pos[t]) * (pos[t + 8] - pos[t + 2]) - (pos[t + 6] - pos[t]) * (pos[t + 5] - pos[t + 2])) / 2;
  }
  return a;
}

test('auto interval keeps the band count at 40 or fewer', () => {
  assert.equal(autoInterval(80), 2);
  assert.equal(autoInterval(400), 10);
  assert.equal(autoInterval(3000), 100);
  assert.equal(sampleStep(3001, 2001, 256), 12);
  assert.equal(sampleStep(200, 200, 256), 1);
});

test('sheets cover the whole grid once, one band per interval', () => {
  const g = hill(81, false), r = contourBands(g, { interval: 10 });
  assert.equal(r.interval, 10);
  assert.equal(r.count, Math.floor((g.zmax - r.first) / 10) + 1);
  const area = r.bands.reduce((s, b) => s + flatArea(b.pos), 0), full = (80 * 2) ** 2;
  assert.ok(Math.abs(area - full) / full < 1e-4, `area ${area} against ${full}`);
  for (const b of r.bands) {
    assert.equal(b.top, Math.max(b.level, g.zmin) - g.zmin);
    for (let t = 1; t < b.pos.length; t += 3) assert.ok(b.pos[t] <= b.top + 1e-3 && b.pos[t] >= b.top - 10 - 1e-3);
  }
});

test('gaps are left out and closed with outer walls', () => {
  const g = hill(), r = contourBands(g, { interval: 20 });
  const area = r.bands.reduce((s, b) => s + flatArea(b.pos), 0);
  assert.ok(area > 0 && area < (160 * 2) ** 2 * 0.8);
  assert.ok(r.bands[0].lines.length > 0);
  for (const b of r.bands) assert.ok(b.pos.every(Number.isFinite));
});

test('large grids are sampled and band counts are capped', () => {
  const g = hill(601, false), r = contourBands(g, { interval: 1, maxCells: 100, maxBands: 30 });
  assert.equal(r.step, 6);
  assert.ok(r.count <= 31, `count ${r.count}`);
  assert.ok(r.interval >= 5);
});

test('band colours run from the low ramp end to the high end', () => {
  assert.deepEqual(bandColour(0, 5), [0.20, 0.36, 0.31]);
  assert.deepEqual(bandColour(4, 5).map(v => +v.toFixed(2)), [0.91, 0.89, 0.85]);
});

import {sheetGrid, slopeDegrees, slopeRGBA, curvature, curvatureRGBA} from '../layer-stack.js';
test('layer sheet samples the grid and drops quads with gaps', () => {
  const g = hill(), sg = sheetGrid(g, 40);
  assert.equal(sg.step, 4);
  assert.equal(sg.sx, 41);
  assert.equal(sg.pos.length, sg.sx * sg.sy * 3);
  assert.ok(sg.index.length > 0 && sg.index.length < (sg.sx - 1) * (sg.sy - 1) * 6);
  for (const v of sg.index) assert.ok(g.z[sg.src[v]] === g.z[sg.src[v]]);
});
test('slope of a 1 in 1 plane is 45 degrees, and gaps stay empty', () => {
  const n = 20, z = new Float32Array(n * n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) z[j * n + i] = i * 2;
  z[0] = NaN;
  const g = { z, nx: n, ny: n, cell: 2, zmin: 0, zmax: 38 }, sl = slopeDegrees(g);
  assert.ok(Math.abs(sl[5 * n + 5] - 45) < 1e-4);
  assert.ok(Number.isNaN(sl[0]));
  const rgba = slopeRGBA(g);
  assert.equal(rgba[3], 0);
  assert.deepEqual([...rgba.slice((5 * n + 5) * 4, (5 * n + 5) * 4 + 3)], [120, 26, 40]);
});
test('curvature is positive on a crest and negative in a hollow', () => {
  const g = hill(81, false), c = curvature(g, 2);
  assert.ok(c[40 * 81 + 40] > 0);
  const bowl = { ...g, z: g.z.map(v => -v) };
  assert.ok(curvature(bowl, 2)[40 * 81 + 40] < 0);
  const rgba = curvatureRGBA(g);
  assert.ok(rgba[(40 * 81 + 40) * 4] > rgba[(40 * 81 + 40) * 4 + 2]);
});

import {gridUV, sampleGridUV} from '../contour-stack.js';
test('sheet UVs match the terrain mesh convention, and grid UV sets interpolate', () => {
  const g = {nx: 3, ny: 3, cell: 10};
  const pos = new Float32Array([-10, 0, -10, 10, 0, 10, 0, 5, 0]);
  assert.deepEqual([...gridUV(pos, g)], [0, 1, 1, 0, 0.5, 0.5]);
  const grid = new Float32Array(18); for (let k = 0; k < 9; k++) { grid[2 * k] = k % 3; grid[2 * k + 1] = Math.floor(k / 3); }
  assert.deepEqual([...sampleGridUV(new Float32Array([5, 0, -5]), g, grid)], [1.5, 0.5]);
});

import {sheetNormals} from '../contour-stack.js';
test('sheet tops take the terrain slope, pointing up once the back face is turned round', () => {
  const n = 41, z = new Float32Array(n * n); for (let k = 0; k < n * n; k++) z[k] = (k % n) * 1;       // rises 1 in 2 to the east
  const g = {z, nx: n, ny: n, cell: 2, zmin: 0, zmax: 40}, b = contourBands(g, {interval: 10}).bands[1], N = sheetNormals(b.pos, g);
  let tops = 0;
  for (let t = 0; t < b.pos.length; t += 9) {
    const [ax, ay, az, bx, by, bz, cx, cy, cz] = b.pos.slice(t, t + 9);
    const face = [(by - ay) * (cz - az) - (bz - az) * (cy - ay), (bz - az) * (cx - ax) - (bx - ax) * (cz - az), (bx - ax) * (cy - ay) - (by - ay) * (cx - ax)];
    if (Math.hypot(...face) < 1e-3) continue;
    assert.ok(face[0] * N[t] + face[1] * N[t + 1] + face[2] * N[t + 2] > 0, 'normal on the front side');
    if (ay === by && ay === cy) { tops++; const s = Math.sign(N[t + 1]); assert.ok(Math.abs(N[t] * s + 0.4472) < 1e-3 && Math.abs(N[t + 1] * s - 0.8944) < 1e-3); }
  }
  assert.ok(tops > 50);
});
