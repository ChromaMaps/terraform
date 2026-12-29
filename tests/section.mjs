import test from 'node:test';
import assert from 'node:assert/strict';
import { sampleSection, steepest, slopeBetween, widestGap, rayToGround, sectionCsv } from '../section.js';

test('a section samples both ends and every surface', () => {
  const s = sampleSection([0, 0], [30, 40], [x => x, () => 5], 2);
  assert.equal(s.len, 50); assert.equal(s.n, 25); assert.equal(s.step, 2);
  assert.equal(s.rows[0][0], 0); assert.equal(s.rows[0][25], 30); assert.deepEqual(s.at(25), [30, 40]);
});
test('steepest finds a 45 degree bank and skips gaps in the data', () => {
  const bank = x => x < 100 ? 0 : x < 130 ? x - 100 : x < 160 ? NaN : 30, s = sampleSection([0, 0], [200, 0], [bank], 1);
  assert.ok(Math.abs(steepest(s.rows[0], s.step) - 45) < .01);
  assert.ok(Number.isNaN(steepest(Float64Array.from({ length: 50 }, () => NaN), 1)));
});
test('the widest gap is between the two surfaces', () => {
  const s = sampleSection([0, 0], [100, 0], [() => 10, x => x === 40 ? 3 : 9], 1), g = widestGap(s);
  assert.equal(g.gap, 7); assert.equal(g.i, 40); assert.equal(widestGap(sampleSection([0, 0], [9, 0], [() => 1])).i, -1);
});
test('a ray stops at the first ground it meets, and misses when there is none', () => {
  const p = rayToGround({ x: 0, y: 100, z: 0 }, { x: Math.SQRT1_2, y: -Math.SQRT1_2, z: 0 }, x => x > 50 ? 30 : 0, 300);
  assert.ok(Math.abs(p[0] - 70) < .01);
  assert.equal(rayToGround({ x: 0, y: 10, z: 0 }, { x: 1, y: 0, z: 0 }, () => NaN, 100), null);
});
test('CSV carries coordinates, leaves gaps empty and quotes names', () => {
  const s = sampleSection([0, 0], [4, 0], [x => x < 3 ? 1.234 : NaN], 2), rows = sectionCsv(s, ['Lidar, "new"'], (x, z) => [1000 + x, 2000 - z]).trim().split('\r\n');
  assert.equal(rows[0], 'distance_m,easting_m,northing_m,"Lidar, ""new"" elevation_m"'); assert.equal(rows[1], '0.00,1000.00,2000.00,1.23'); assert.equal(rows[3], '4.00,1004.00,2000.00,');
  assert.equal(sectionCsv(s, ['Ground'], () => [0, 0], 'NAD83 UTM zone 12N').split('\r\n')[0], 'distance_m,easting_m (NAD83 UTM zone 12N),northing_m (NAD83 UTM zone 12N),Ground elevation_m');
});
test('slope between two points of a section: degrees, percent and H:V, either way round', () => {
  const s = sampleSection([0, 0], [100, 0], [x => 50 - x / 2], 1), a = slopeBetween(s, 20, 60), b = slopeBetween(s, 60, 20);
  assert.ok(Math.abs(a.run - 40) < 1e-9 && Math.abs(a.rise + 20) < 1e-9 && Math.abs(a.pct + 50) < 1e-9 && Math.abs(a.hv - 2) < 1e-9 && Math.abs(a.deg - 26.565) < .001);
  assert.deepEqual(a, b); assert.equal(slopeBetween(s, 5, 5), null);
  assert.equal(slopeBetween({ ...s, rows: [s.rows[0].map(() => NaN)] }, 5, 9), null);
});
import { readFileSync } from 'node:fs';
import { drawSection } from '../section.js';
test('drawSection handles zero-length sections without hanging', () => {
  const svg = { clientWidth: 600, clientHeight: 220, innerHTML: '', setAttribute() {} };
  const s = sampleSection([0, 0], [0, 0], [() => 10], 1);
  assert.equal(drawSection(svg, s), null);
  assert.match(svg.innerHTML, /No ground under this line/);
});
test('section 6 fixes: closed DXF areas, null guards, pin scratch vector, label cache cap, and dial button check', () => {
  const dxf = readFileSync(new URL('../cad-export.js', import.meta.url), 'utf8');
  const cs = readFileSync(new URL('../cross-section.js', import.meta.url), 'utf8');
  const pins = readFileSync(new URL('../pins3d.js', import.meta.url), 'utf8');
  const lbl = readFileSync(new URL('../label-layer.js', import.meta.url), 'utf8');
  const mh = readFileSync(new URL('../model-handles.js', import.meta.url), 'utf8');
  assert.match(dxf, /drape\(l, r, it\.kind === 'area'\)/);
  assert.match(dxf, /if \(interval > 0\) for \(const l of contourLines/);
  assert.match(cs, /\$\('secFlip'\)\.onclick = \(\) => \{ if \(!P\) return;/);
  assert.match(pins, /tmp\.subVectors\(v, eye\)\.dot\(look\)/);
  assert.match(lbl, /if \(widths\.size > 2000\) widths\.clear\(\)/);
  assert.match(mh, /svg\.addEventListener\('pointerdown', e => \{ if \(e\.button\) return;/);
});
