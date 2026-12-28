import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MAPS, SETS, fillSet, fillAreas, mask, meet, edges, outline, read, units, advice, sayLimit, measurable } from '../ground-maps.js';

const box = { x0: 1000, y0: 5000, W: 100, H: 100 };                  // 100 m square
const area = (name, x0, y0, x1, y1, hole) => ({ name, rings: [[[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]], ...hole ? [hole] : []], bx0: x0, by0: y0, bx1: x1, by1: y1 });
const west = area('Till', 900, 4800, 1050, 5100), hole = [[1020, 4940], [1040, 4940], [1040, 4960], [1020, 4960], [1020, 4940]];

test('every set names real maps, starts with two of its own, and fills its gaps', () => {
  for (const [, [, maps, tick]] of Object.entries(SETS)) { assert.equal(maps.length, 7); assert.ok(maps.every(k => MAPS[k])); assert.ok(tick.every(k => maps.includes(k))); }
  assert.deepEqual(fillSet(['insar', 'slope'], ['slope', 'twi']), ['slope', 'twi']);      // outside Canada
  const got = fillSet(SETS.rock[1], ['slope', 'twi', 'insar', 'surficial', 'bedrock', 'flood', 'wetlands', 'wildfire']);
  assert.equal(new Set(got).size, 7); assert.deepEqual(got.slice(0, 3), ['surficial', 'bedrock', 'slope']);
});
test('areas fill the right cells, holes stay empty', () => {
  const m = fillAreas([area('a', 900, 4800, 1050, 5100, hole)], box, 10, 10);
  assert.equal(m.reduce((a, v) => a + v), 46);                       // half of 100 cells less a 2 x 2 hole
  assert.equal(m[0], 1); assert.equal(m[9], 0); assert.equal(m[4 * 10 + 2], 0);
});
test('north is the first row: a value there is read at negative z', () => {
  const s = { kind: 'grid', w: 2, h: 2, a: Float32Array.of(30, 5, 0, NaN) };
  assert.equal(read('slope', s, box, -40, -40), '30 deg'); assert.equal(read('slope', s, box, 40, -40), '5 deg'); assert.equal(read('slope', s, box, 40, 40), 'No data'); assert.equal(read('slope', s, box, 60, 0), '');
  assert.deepEqual([...mask('slope', s, box, 2, 2, { limit: 15 })], [1, 0, 0, 0]);
});
test('movement counts in both directions, and a picture never counts', () => {
  const s = { kind: 'grid', w: 3, h: 1, a: Float32Array.of(-5, 1, 5) };
  assert.deepEqual([...mask('insar', s, box, 3, 1, { limit: 3 })], [1, 0, 1]);
  assert.equal(measurable({ kind: 'image' }), false); assert.equal(mask('surficial', { kind: 'image' }, box, 4, 4), null);
});
test('where they meet leaves out ground outside the model', () => {
  const r = meet([Uint8Array.of(1, 1, 0, 1), Uint8Array.of(1, 0, 0, 1)], Uint8Array.of(1, 1, 1, 0));
  assert.deepEqual([...r.count], [2, 1, 0, 0]); assert.equal(r.all, 1); assert.equal(r.area, 3);
});
test('outlines are cut to the site and drawn in model metres', () => {
  const o = outline('surficial', { kind: 'areas', features: [west] }, box);
  assert.deepEqual(o, [[0, 50, 0, -50]]);                             // only the side inside the site
  const e = edges(Uint8Array.of(0, 0, 0, 0, 1, 0, 0, 0, 0), { ...box, W: 3, H: 3 }, 3, 3); assert.equal(e.length, 4);
});
test('lines reach 50 m, and are named when near', () => {
  const s = { kind: 'lines', lines: [{ name: 'Fault', paths: [[[1000, 3000], [1000, 9000]]] }] };
  const m = mask('structures', s, box, 10, 10); assert.equal(m[0], 1); assert.equal(m[4], 1); assert.equal(m[6], 0);
  assert.equal(read('structures', s, box, -30, 0), 'Fault'); assert.equal(read('structures', s, box, 30, 0), 'None within 50 m');
});
test('units are listed by how much of the site they cover', () => {
  const s = { kind: 'areas', features: [area('Clay', 1090, 4900, 1100, 5000), west, area('Elsewhere', 0, 0, 10, 10)] };
  assert.deepEqual(units(s, box), ['Till', 'Clay']);
});
test('advice about old slides needs slide material', () => {
  assert.match(advice(['insar', 'surficial'], { surficial: 'Colluvial Deposits' }), /moving again/);
  assert.match(advice(['insar', 'surficial'], { surficial: 'Glaciolacustrine Deposits' }), /No common reading/);
  assert.match(advice(['slope', 'insar', 'twi']), /active slide/);
  for (const k of Object.keys(MAPS)) if (k !== 'bedrock_topo') assert.ok(sayLimit(k, undefined, 'Till'), k);
});
