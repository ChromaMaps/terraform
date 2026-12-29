import test from 'node:test';
import assert from 'node:assert/strict';
import { block, closed, openEdges, writeSTL } from '../solid.js';

const volume = ({ pos, idx }) => { let v = 0; for (let t = 0; t < idx.length; t += 3) { const [a, b, c] = [0, 1, 2].map(e => pos.slice(3 * idx[t + e], 3 * idx[t + e] + 3)); v += (a[0] * (b[1] * c[2] - b[2] * c[1]) + a[1] * (b[2] * c[0] - b[0] * c[2]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6; } return v; };
const open = s => openEdges(s.idx, s.pos.length / 3).length;

test('a sheet of ground becomes one closed block of the right volume, whichever way it was wound', () => {
  const pos = [], idx = []; for (let j = 0; j < 5; j++) for (let i = 0; i < 6; i++) pos.push(i * 2, 3, j * 2);
  for (let j = 0; j < 4; j++) for (let i = 0; i < 5; i++) { const a = j * 6 + i; idx.push(a, a + 6, a + 1, a + 1, a + 6, a + 7); }
  for (const way of [idx, [...idx].reverse()]) { const s = block(pos, way, -2); assert.equal(open(s), 0); assert.ok(Math.abs(volume(s) - 10 * 8 * 5) < 1e-6, volume(s)); }
});

test('buildings that are inside out or have no floor come out closed and facing out', () => {
  const box = (x, floor) => { const p = []; for (const y of [0, 4]) for (const [a, b] of [[0, 0], [2, 0], [2, 3], [0, 3]]) p.push(x + a, y, b); const f = []; for (let k = 0; k < 4; k++) { const j = (k + 1) % 4; f.push(k, j, k + 4, j, j + 4, k + 4); } f.push(4, 5, 6, 4, 6, 7); if (floor) f.push(0, 2, 1, 0, 3, 2); return [p, f]; };
  const [p1, f1] = box(0, true), [p2, f2] = box(10, false), s = closed([...p1, ...p2], [...f1, ...f2.map(k => k + 8)]);
  assert.equal(open(s), 0); assert.ok(Math.abs(volume(s) - 48) < 1e-6, volume(s));
  const v = new DataView(writeSTL([s], 10, 0)); assert.equal(v.getUint32(80, true), s.idx.length / 3); assert.equal(v.byteLength, 84 + 50 * s.idx.length / 3);
});
