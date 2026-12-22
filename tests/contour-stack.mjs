import {test} from 'node:test';
import assert from 'node:assert/strict';
import {contourSheets, coreWalls, shrinkField, stackHeights, fieldAt, dropSpecks, autoInterval, sampleStep, bandColour} from '../contour-stack.js';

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
const tri = (p, t) => [[p[t], p[t + 1], p[t + 2]], [p[t + 3], p[t + 4], p[t + 5]], [p[t + 6], p[t + 7], p[t + 8]]];
const cross = ([a, b, c]) => { const u = b.map((v, i) => v - a[i]), w = c.map((v, i) => v - a[i]); return [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]; };
const topArea = s => { let a = 0; for (let t = 0; t < s.pos.length; t += 9) if (s.nor[t + 1] === 1) a += Math.abs(cross(tri(s.pos, t))[1]) / 2; return a; };

test('auto interval keeps the sheet count low, and big grids are sampled', () => {
  assert.equal(autoInterval(53), 5);
  assert.equal(autoInterval(400), 50);
  assert.equal(sampleStep(3001, 2001, 256), 12);
  assert.equal(sampleStep(200, 200, 256), 1);
});

test('each sheet is all the ground at or above its contour', () => {
  const g = hill(81, false), r = contourSheets(g, { interval: 10, sigma: 0.3 }), full = 160 ** 2;
  assert.equal(r.interval, 10);
  assert.ok(Math.abs(topArea(r.sheets[0]) - full) / full < 0.07, 'the lowest sheet covers the site');
  for (const s of r.sheets.slice(1)) {
    const radius = 2 * Math.sqrt(1500 * Math.log(80 / (s.level - 600))), want = Math.PI * radius ** 2;
    if (radius < 78) assert.ok(Math.abs(topArea(s) - want) / want < 0.08, `sheet ${s.level}: ${topArea(s)} against ${want}`);
  }
  for (let k = 1; k < r.sheets.length; k++) assert.ok(topArea(r.sheets[k]) <= topArea(r.sheets[k - 1]) * 1.001);
});

test('tops face up, edges face out and one unit down, contours close', () => {
  const s = contourSheets(hill(81, false), { interval: 10 }).sheets.at(-2);
  for (let t = 0; t < s.pos.length; t += 9) {
    const v = tri(s.pos, t), n = cross(v); if (Math.hypot(...n) < 1e-3) continue;
    assert.ok(n[0] * s.nor[t] + n[1] * s.nor[t + 1] + n[2] * s.nor[t + 2] > 0, 'wound to its normal');
    if (s.nor[t + 1] === 0) assert.ok(v[0][0] * s.nor[t] + v[0][2] * s.nor[t + 2] > 0, 'edge of a round hill faces away from its middle');
    for (const p of v) assert.ok(p[1] === 0 || p[1] === 1);
  }
  const ends = new Map(), key = i => `${s.lines[i].toFixed(2)},${s.lines[i + 2].toFixed(2)}`;
  for (let i = 0; i < s.lines.length; i += 3) ends.set(key(i), (ends.get(key(i)) || 0) + 1);
  assert.ok([...ends.values()].every(n => n % 2 === 0));
});

test('gaps are left out and closed with edges', () => {
  const r = contourSheets(hill(), { interval: 20 }), a = topArea(r.sheets[0]);
  assert.ok(Math.abs(a - Math.PI * 140 ** 2) / a < 0.05);
  for (const s of r.sheets) assert.ok(s.pos.every(Number.isFinite) && s.nor.every(Number.isFinite));
  assert.ok(Number.isNaN(fieldAt(r.field, 159, 159)) && fieldAt(r.field, 0, 0) > 670);
});

test('specks are levelled, real hills stay', () => {
  const n = 60, h = new Float32Array(n * n).fill(5); h[20 * n + 20] = 12; h[20 * n + 21] = 11;
  for (let j = 35; j < 48; j++) for (let i = 35; i < 48; i++) h[j * n + i] = 15;
  dropSpecks({ h, sx: n, sy: n }, 10, 30);
  assert.ok(h[20 * n + 20] < 10 && h[20 * n + 21] < 10);
  assert.equal(h[40 * n + 40], 15);
});

test('sheet counts are capped', () => {
  assert.ok(contourSheets(hill(121, false), { interval: 1, maxSheets: 30 }).sheets.length <= 30);
  assert.equal(contourSheets({ z: new Float32Array(100).fill(3), nx: 10, ny: 10, cell: 1, zmin: 3, zmax: 3 }).sheets.length, 0);
});

test('the stack starts flat, thickens from the bottom, opens from the top, never crosses', () => {
  const flat = stackHeights(12, 0, 10, 50); assert.ok(flat.top.every(v => v === 0));
  const early = stackHeights(12, 0.2, 10, 50); assert.ok(early.th[0] > early.th[11]);
  const mid = stackHeights(12, 0.5, 10, 50), gap = k => mid.top[k] - mid.th[k] - mid.top[k - 1]; assert.ok(gap(11) > gap(1));
  assert.ok(Math.abs(stackHeights(12, 1, 10, 50).top[11] - (12 * 10 + 11 * 50)) < 1e-3);
  for (let p = 0; p <= 1.06; p += 0.02) { const s = stackHeights(12, p, 10, 50); for (let k = 1; k < 12; k++) assert.ok(s.top[k] - s.th[k] >= s.top[k - 1] - 1e-3); }
});

test('sheet colours run from the low ramp end to the high end', () => {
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

const siteGrid = f => { const n = 121, z = new Float32Array(n * n); let zmin = Infinity, zmax = -Infinity; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const v = z[j * n + i] = f(i / (n - 1), j / (n - 1)); zmin = Math.min(zmin, v); zmax = Math.max(zmax, v); } return { z, nx: n, ny: n, cell: 5, zmin, zmax }; };

test('a plateau cut by a valley reaches the edges, a lone peak does not', () => {
  const valley = contourSheets(siteGrid(x => 600 + 60 * Math.min(1, Math.abs(x - 0.5) / 0.2)));
  const peak = contourSheets(siteGrid((x, y) => 600 + 60 * Math.max(0, 1 - Math.hypot(x - 0.5, y - 0.5) * 2)));
  assert.ok(valley.edgeShare > 0.7, `valley ${valley.edgeShare}`);
  assert.ok(peak.edgeShare < 0.1, `peak ${peak.edgeShare}`);
});

test('the core is a closed wall set back under its sheet, facing out', () => {
  const r = contourSheets(siteGrid((x, y) => 600 + 60 * Math.min(1, Math.abs(x - 0.5 + 0.08 * Math.sin(y * 6)) / 0.2))), inset = 20, level = 630.5;
  const { pos, nor } = coreWalls(shrinkField(r.field, inset), level), ends = new Map(), key = (x, z) => `${x.toFixed(2)},${z.toFixed(2)}`;
  assert.ok(pos.length > 0 && pos.length === nor.length);
  for (let i = 0; i < pos.length; i += 18) {
    const a = [pos[i], pos[i + 2]], b = [pos[i + 6], pos[i + 8]], mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2, l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    for (const p of [a, b]) ends.set(key(...p), (ends.get(key(...p)) || 0) + 1);
    for (let t = 0; t < 8; t++) { const x = mx + Math.cos(t * Math.PI / 4) * inset * 0.6, z = mz + Math.sin(t * Math.PI / 4) * inset * 0.6; assert.ok(fieldAt(r.field, x, z) >= level - 0.5, 'high ground all round'); }
    if (l > 0.5) {                                                    // front face and normal agree: cross of (down, along) points out
      const face = [-(b[1] - a[1]), b[0] - a[0]];
      assert.ok(face[0] * nor[i] + face[1] * nor[i + 2] > 0, 'wound to its normal');
    }
  }
  for (const [p, n] of ends) assert.equal(n % 2, 0, `open end at ${p}`);
});
