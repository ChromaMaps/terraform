import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

const EMPTY = 'data:text/javascript,export default {};';
registerHooks({ resolve: (id, ctx, next) => /^https:/.test(id) ? /npm\/proj4@/.test(id) ? next('proj4', { ...ctx, parentURL: import.meta.url }) : { url: EMPTY, shortCircuit: true } : next(id, ctx) });
let WF;
try { await import('proj4'); WF = await import('../waterfalls.js'); } catch (e) { if (process.env.CI || e.code !== 'ERR_MODULE_NOT_FOUND') throw e; }

test('dedupeWaterfalls merges NRCan and OSM duplicates while keeping drop height and official name', { skip: !WF }, () => {
  const out = WF.dedupeWaterfalls([
    { x: 0, z: 0, height: 0, name: 'Athabasca Falls', src: 'NRCan CGNDB' },
    { x: 20, z: 15, height: 23, name: 'Waterfall', src: 'OpenStreetMap' },
    { x: 300, z: 0, height: 12, name: 'Lower Cascade', src: 'OpenStreetMap' },
  ], 70);
  assert.equal(out.length, 2);
  const atha = out.find(w => w.name === 'Athabasca Falls');
  assert.ok(atha);
  assert.equal(atha.height, 23);
  assert.match(atha.src, /NRCan CGNDB/);
  assert.match(atha.src, /OpenStreetMap/);
});

test('buildWaterfallGroup creates sculpted cascade, foam, plunge pool, and mist aligned to cliff drop', { skip: !WF }, () => {
  // Cliff dropping steeply toward +X
  const cliff = (x) => x > 6 ? 75 : 100;
  const grp = WF.buildWaterfallGroup([
    { x: 0, z: 0, height: 23, name: 'Athabasca Falls', src: 'NRCan CGNDB' },
  ], cliff, 1.5, 1500);
  assert.equal(grp.children.length, 1);
  assert.equal(grp.userData.pickTargets.length, 2);
  assert.ok(grp.userData.pickTargets.every(m => m.userData.kind === 'waterfall'));
  assert.equal(typeof grp.userData.update, 'function');
  assert.doesNotThrow(() => grp.userData.update(0.016));
});
