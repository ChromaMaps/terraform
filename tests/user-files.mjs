import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

// Needs proj4 and three, as tests/context-core.mjs does. The app loads its libraries from a CDN.
const EMPTY = 'data:text/javascript,' + encodeURIComponent('export class PMTiles{} export class FileSource{} export class VectorTile{} export default class{}');
registerHooks({ resolve: (id, ctx, next) => /^https:/.test(id) ? /npm\/proj4@/.test(id) ? next('proj4', { ...ctx, parentURL: import.meta.url }) : { url: EMPTY, shortCircuit: true } : next(id, ctx) });
let on = true; try { await import('proj4'); await import('three'); } catch (e) { if (process.env.CI) throw e; on = false; }
const load = f => on ? import(f) : {}, { smoothField } = await load('../contour-stack.js'), { joinNamed, anchorsOf } = await load('../label-layer.js'), { contourLines, thin, siteDXF, layerName } = await load('../cad-export.js'), { placeTable, zoneFor, zoneNamed } = await load('../user-files.js'), { readDelimited } = await load('../table-reader.js');

test('a table with a title row and its columns in any order becomes points', { skip: !on }, () => {
  const r = placeTable(readDelimited('Report,,,\nDepth,Longitude,Site ID,Latitude\n12,-116.8066,BH-01,54.4012\n9,-116.8052,BH-02,54.4018\n,,BH-03,\n'), 11);
  assert.equal(r.items.length, 2); assert.equal(r.utm, false);
  assert.deepEqual([r.items[0].name, r.items[0].rings[0][0], r.items[0].data], ['BH-01', [-116.8066, 54.4012], { Depth: '12' }]);
});
test('eastings and northings use the zone they are given, or the one in the table', { skip: !on }, () => {
  const csv = z => readDelimited(`Name,Easting,Northing${z ? ',Zone' : ''}\nA,512593.77,6028207.2${z ? ',' + z : ''}\n`);
  const a = placeTable(csv(''), 11), b = placeTable(csv(''), 12), c = placeTable(csv('11N'), 12);
  assert.equal(a.utm, true); assert.equal(c.utm, false);
  assert.ok(Math.abs(a.items[0].rings[0][0][0] + 116.806) < .001 && Math.abs(b.items[0].rings[0][0][0] + 110.806) < .001);
  assert.deepEqual(c.items[0].rings, a.items[0].rings);
});
test('the zone comes from the file, then from the box, and otherwise is asked for', { skip: !on }, () => {
  const t = (h = 'Name') => readDelimited(`${h},Easting,Northing\nA,512593.77,6028207.2\n`);
  for (const n of ['sites utm 12', 'sites_zone12', 'NAD83 UTM Zone 12N', 'UTM83-12']) assert.equal(zoneNamed(t(), n), 12, n);
  for (const n of ['sites', 'utm 83', 'zone 3', 'utm11 and utm12', 'dam 12']) assert.equal(zoneNamed(t(), n), 0, n);
  assert.deepEqual(zoneFor(t('UTM Zone 11'), 'x', 12, [-113.5, 53.5]), { zone: 11, how: 'named' });
  assert.deepEqual(zoneFor(t(), 'x', 11, [-116.8, 54.4]), { zone: 11, how: 'near' });
  assert.deepEqual(zoneFor(t(), 'x', 12, [-116.8, 54.4]), { zone: 11, how: 'near' });
  assert.equal(zoneFor(t(), 'x', 12, [-113.5, 53.5]).how, 'ask');
});
test('a table without coordinates says so', { skip: !on }, () => assert.throws(() => placeTable(readDelimited('Name,Note\nA,x\nB,y\n'), 11), /no coordinates/));

test('pieces of one street are joined, and its name finds straight places to stand', { skip: !on }, () => {
  const road = (name, ...pts) => ({ name, kind: 'road', pts }), j = joinNamed([road('A', [0, 0], [50, 0]), road('A', [120, 0], [50, 0]), road('B', [0, 9], [9, 9])]);
  assert.deepEqual(j.map(l => l.pts.length).sort(), [2, 3]);
  const a = anchorsOf([[0, 0], [200, 0]]); assert.equal(a.length, 2); assert.ok(a.every(p => Math.abs(p.dx - 1) < 1e-9 && p.room > 90));
});

const n = 41, bowl = { nx: n, ny: n, cell: 5, zone: 11, x0: 500000, y0: 6000000, z: Float32Array.from({ length: n * n }, (_, k) => 100 + Math.hypot(k % n - 20, (k / n | 0) - 20)), zmin: 100, zmax: 129, frame: { width: 205, height: 205, xmin: 500000, xmax: 500205, ymin: 5999795, ymax: 6000000 } };
test('contours are closed rings at their level, and thinning keeps their shape', { skip: !on }, () => {
  const f = smoothField(bowl, 100, .3), rings = contourLines(f, 5).filter(l => l.closed); assert.deepEqual(rings.map(r => r.level).sort((a, b) => a - b).slice(0, 3), [105, 110, 115]);
  const r = rings.find(l => l.level === 110); assert.ok(r.pts.every(([x, z]) => Math.abs(Math.hypot(x, z) - 50) < 3)); assert.ok(thin(r.pts, .5).length < r.pts.length);
});
test('the DXF is in real coordinates, with layers only for what it holds', { skip: !on }, async () => {
  const at = (x, z) => 0 * x + 0 * z, { blob, layers } = siteDXF({ g: bowl, ctx: { lines: { lk: [1], ls: [0, 2], lp: [-50, 0, 50, 0], rpoly: [], pk: [] } } }, { interval: 5, show: { roads: true }, groundAt: at, files: [{ name: 'my sites', color: '#c2255c', items: [{ name: 'BH-1', kind: 'point', pts: [[[10, 0]]] }] }] });
  const t = await blob.text(); assert.ok(layers.SURFACE && layers.CONTOUR && layers.ROADS === 1 && layers.MY_SITES === 2 && !layers.WATER); assert.match(t, /\r\n0\r\nEOF\r\n$/);
  assert.match(t, /POINT\r\n8\r\nMY_SITES\r\n10\r\n500112\.500\r\n20\r\n5999897\.500\r\n30\r\n100\.000/); assert.equal(layerName('  a b/c '), 'A_B_C');
});
