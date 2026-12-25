// Buildings end to end on a made-up site: heights from lidar, and NRCan outlines filling gaps without doubling anything.
// Needs proj4 (`npm i --no-save proj4@2.12.1`). Without it these are skipped, except on GitHub, where they must run.
import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { Footprints } from '../building-data.js';
import { site, BUILDINGS, at, ground } from './site.mjs';

// The app loads its libraries from a CDN. Here proj4 is the real one and the tile readers are empty stand-ins.
const EMPTY = 'data:text/javascript,' + encodeURIComponent('export class PMTiles{} export class FileSource{} export class VectorTile{} export default class{}');
registerHooks({ resolve: (id, ctx, next) => /^https:/.test(id) ? /npm\/proj4@/.test(id) ? next('proj4', { ...ctx, parentURL: import.meta.url }) : { url: EMPTY, shortCircuit: true } : next(id, ctx) });
let CC, TC; try { await import('proj4'); [CC, TC] = [await import('../context-core.js'), await import('../terrain-core.js')]; } catch (e) { if (process.env.CI || e.code !== 'ERR_MODULE_NOT_FOUND') throw e; }

test('buildings get lidar heights, NRCan fills gaps, and nothing is drawn twice', { skip: !CC }, async () => {
  const { g, dsm, sources } = site(TC, Footprints), b = await CC.buildings(g, { dsm, sources });
  const mid = [...b.base].map((_, i) => { let x = 0, z = 0; const n = b.starts[i + 1] - b.starts[i]; for (let k = b.starts[i]; k < b.starts[i + 1]; k++) { x += b.pts[2 * k] / n; z += b.pts[2 * k + 1] / n; } return [x, z]; });
  for (const name of ['mapped', 'rowWest', 'rowEast', 'longShed', 'missing', 'unmapped']) {
    const q = BUILDINGS[name], i = at(mid, q); assert.ok(i >= 0, `${name} is missing`);
    assert.ok(Math.abs(b.height[i] - q.h) < 1, `${name}: ${b.height[i]} m high, should be ${q.h}`);
    assert.ok(Math.abs(b.base[i] + g.zmin - ground(q.x, q.z)) < 1.5, `${name} does not stand on the ground`);
  }
  for (const name of ['rowJoined', 'acrossShed', 'gone', 'trailer']) assert.equal(at(mid, BUILDINGS[name]), -1, `${name} should be left out`);
  assert.equal(b.base.length, 6); assert.deepEqual([b.stats.total, b.stats.nrcan, b.stats.fromLidar], [5, 1, 1]);
});
test('without a lidar surface, mapped heights are used', { skip: !CC }, async () => {
  const { g, sources } = site(TC, Footprints), b = await CC.buildings(g, { dsm: null, surfaceCell: 0, sources });
  assert.equal(b.stats.lidarHeight, 0); assert.ok(b.stats.sourceHeight >= 4 && b.height[0] > 3 && b.height[0] < 4);
});
