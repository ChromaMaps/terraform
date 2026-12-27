import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

const EMPTY = 'data:text/javascript,export default {};';
registerHooks({ resolve: (id, ctx, next) => /^https:/.test(id) ? /npm\/proj4@/.test(id) ? next('proj4', { ...ctx, parentURL: import.meta.url }) : { url: EMPTY, shortCircuit: true } : next(id, ctx) });
let GH, TC;
try { await import('proj4'); [GH, TC] = [await import('../geohazards.js'), await import('../terrain-core.js')]; } catch (e) { if (process.env.CI || e.code !== 'ERR_MODULE_NOT_FOUND') throw e; }

test('inPermafrost requires northern Canada (>= 50 N)', { skip: !GH }, () => {
  assert.equal(GH.inPermafrost(TC.makeFrame({ lat: 62.45, lon: -114.37, width: 1500, height: 1500 })), true);
  assert.equal(GH.inPermafrost(TC.makeFrame({ lat: 56.72, lon: -111.38, width: 1500, height: 1500 })), true);
  assert.equal(GH.inPermafrost(TC.makeFrame({ lat: 45.42, lon: -75.70, width: 1500, height: 1500 })), false);
  assert.equal(Object.keys(GH.PERMAFROST_LAYERS).length, 5);
});

test('quakeColor scales from cyan to red with magnitude and dedupeDams merges close records', { skip: !GH }, () => {
  assert.equal(GH.quakeColor(1.5), 0x5cc8d7);
  assert.equal(GH.quakeColor(2.5), 0xe8b83a);
  assert.equal(GH.quakeColor(3.5), 0xe07b2a);
  assert.equal(GH.quakeColor(5.0), 0xd93829);
  const deduped = GH.dedupeDams([
    { x: 0, z: 0, name: 'Dam' },
    { x: 30, z: 40, name: 'Glenmore Dam', poly: [[0, 0], [80, 0], [80, 12], [0, 12]], height: 18 },
    { x: 200, z: 0, name: 'C' },
  ], 80);
  assert.equal(deduped.length, 2);
  assert.equal(deduped[0].name, 'Glenmore Dam');
  assert.ok(deduped[0].poly);
  const ax = GH.damPrincipalAxis([[0, 0], [100, 0], [100, 14], [0, 14]]);
  assert.ok(Math.abs(ax.len - 100) < 1e-6);
  assert.ok(Math.abs(ax.thick - 14) < 1e-6);
});

test('dedupeDams prevents overlaps on long dams while preserving distinct adjacent structures', { skip: !GH }, () => {
  // 600 m long federal dam footprint + OSM crest overlapping it + point record 250 m off centroid on the crest
  // + genuinely separate spillway 120 m off to the side.
  const out = GH.dedupeDams([
    { x: 0, z: 0, name: 'Main Dam', poly: [[-300, -10], [300, -10], [300, 10], [-300, 10]], detail: 'geo.ca' },
    { x: 180, z: 0, name: 'Main Dam', line: [[-100, 0], [280, 0]], height: 22, detail: 'OpenStreetMap' },
    { x: -240, z: 12, name: 'Main Dam Point', detail: 'Ontario' },
    { x: 0, z: 140, name: 'Side Spillway', poly: [[-40, 130], [40, 130], [40, 150], [-40, 150]], detail: 'geo.ca' },
  ], 80);
  assert.equal(out.length, 2);
  assert.equal(out[0].name, 'Main Dam');
  assert.equal(out[0].height, 22);
  assert.equal(out[1].name, 'Side Spillway');
});

test('buildDamGroup creates 3D spillway structures for polygon, polyline, and point dams', { skip: !GH }, () => {
  const flat = (x, z) => 100 - z * 0.05;
  const grp = GH.buildDamGroup([
    { x: 0, z: 0, name: 'Poly Dam', poly: [[-40, -6], [40, -6], [40, 6], [-40, 6]], height: 15, detail: 'geo.ca' },
    { x: 0, z: 120, name: 'Crest Dam', line: [[-50, 120], [0, 122], [50, 120]], height: 12, detail: 'OSM' },
    { x: 120, z: 0, name: 'Point Dam', detail: 'Ontario' },
  ], flat, 1.5, 1500);
  assert.ok(grp.children.length >= 6);
  assert.ok(grp.userData.pickTargets.length >= 6);
  assert.ok(grp.userData.pickTargets.every(m => m.userData.kind === 'dam'));
  // Crest normals must face +Y for both dnSign = +1 and dnSign = -1 (never inside-out).
  for (const sgn of [1, -1]) {
    const geo = GH.buildTrapezoidWall([[-50, 0], [50, 0]], 10, 25, 6, 0.15, 0.65, sgn);
    const nrm = geo.attributes.normal;
    // Vertices 1 and 2 (upstream/downstream crest) must have positive Y normal component
    assert.ok(nrm.getY(1) > 0 && nrm.getY(2) > 0, `crest normals should face +Y for dnSign=${sgn}`);
    geo.dispose();
  }
  // Seismic group shares epicentre sphere/ring geometry and caches materials by magnitude colour
  const sg = GH.buildSeismicGroup({
    quakes: [
      { x: 0, z: 0, mag: 2.4, date: '2024-01-01', src: 'AGS' },
      { x: 50, z: 50, mag: 2.6, date: '2024-01-02', src: 'AGS' },
    ],
    faults: [],
  }, flat, 1.5, 1500);
  assert.equal(sg.userData.pickTargets.length, 2);
  assert.equal(sg.userData.pickTargets[0].geometry, sg.userData.pickTargets[1].geometry);
  assert.equal(sg.userData.pickTargets[0].material, sg.userData.pickTargets[1].material);
  assert.equal(sg.children.length, 8); // orb + stem + 2 concentric rings per quake
});
