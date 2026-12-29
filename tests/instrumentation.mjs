import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

const EMPTY = 'data:text/javascript,export default {};';
registerHooks({ resolve: (id, ctx, next) => /^https:/.test(id) ? /npm\/proj4@/.test(id) ? next('proj4', { ...ctx, parentURL: import.meta.url }) : { url: EMPTY, shortCircuit: true } : next(id, ctx) });
let INST;
try { await import('proj4'); INST = await import('../instrumentation.js'); } catch (e) { if (process.env.CI || e.code !== 'ERR_MODULE_NOT_FOUND') throw e; }

test('buildStationGroup builds distinct 3D models for hydro, climate, and piezometer stations', { skip: !INST }, () => {
  const flat = () => 50;
  const grp = INST.buildStationGroup([
    { kind: 'hydro', x: 0, z: 0, realtime: true, title: 'Bow River (05BH004)', detail: 'Level 0.89 m' },
    { kind: 'climate', x: 100, z: 0, title: 'Calgary Int', detail: '1084 m elev' },
    { kind: 'piezo', x: 0, z: 100, title: 'Obs Well 071', detail: 'SWL 19.2 m' },
  ], flat, 1.5, 1500);
  assert.equal(grp.children.length, 3);
  assert.equal(grp.userData.pickTargets.length, 6);
  assert.ok(grp.userData.pickTargets.every(m => m.userData.kind === 'station'));
});

test('dedupeWells prioritizes core-logged boreholes and buildWellGroup shares geometry', { skip: !INST }, () => {
  const deduped = INST.dedupeWells([
    { x: 0, z: 0, hasCore: false, category: 'Active Oil', title: 'ST37', detail: 'AER' },
    { x: 10, z: 5, hasCore: true, category: 'Core borehole', title: 'Core 1', detail: 'AGS' },
    { x: 200, z: 0, hasCore: false, category: 'Abandoned', title: 'ST37-2', detail: 'AER' },
  ], 25);
  assert.equal(deduped.length, 2);
  assert.equal(deduped[0].hasCore, true);
  assert.equal(INST.wellColor(deduped[0]), 0xe8a838);
  assert.equal(INST.wellColor(deduped[1]), 0x8e99a2);

  const grp = INST.buildWellGroup([
    ...deduped,
    { x: -100, z: 0, hasCore: false, category: 'Active Oil', title: 'ST37-Active', detail: 'AER' },
  ], () => 40, 1.5, 1500);
  // Core borehole (3 parts) + Abandoned cap (1 part) + Active Christmas-tree wellhead (4 parts) = 8 meshes
  assert.equal(grp.children.length, 8);
  assert.equal(grp.userData.pickTargets.length, 5);
});

test('separateStations nudges co-located stations at least 6 m apart without moving distant ones', { skip: !INST }, () => {
  const out = INST.separateStations([
    { kind: 'hydro', x: 10, z: 20 },
    { kind: 'climate', x: 10, z: 20 },
    { kind: 'piezo', x: 200, z: 200 },
  ], 7);
  const d01 = Math.hypot(out[1].x - out[0].x, out[1].z - out[0].z);
  assert.ok(d01 >= 6.5, `expected >= 6.5 m separation, got ${d01}`);
  assert.equal(out[2].x, 200);
  assert.equal(out[2].z, 200);
});

test('wells on one pad stay separate, and working wells are green', { skip: !INST }, () => {
  const W = (x, category) => ({ x, z: 0, hasCore: false, category, title: `Well ${x}`, detail: 'AER' });
  assert.equal(INST.dedupeWells([W(0, 'Oil'), W(8, 'Oil'), W(16, 'Oil'), W(16, 'Oil')]).length, 3);
  assert.deepEqual(['Oil', 'Gas', 'Crude Bitumen'].map(category => INST.wellColor({ category })), [0x45b87a, 0x45b87a, 0x45b87a]);
  assert.deepEqual(['Suspended Oil', 'Abandoned Gas', 'Injection'].map(category => INST.wellColor({ category })), [0xd98a36, 0x8e99a2, 0x3b92d6]);
});
