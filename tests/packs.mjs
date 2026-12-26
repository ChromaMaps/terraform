// City packs: data is complete and sourced, models are the right height, sit on the ground and stay light.
// The model checks need three.js: `npm i --no-save three@0.170.0`. Without it they are skipped.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { landmarks, frameBox, register, loadPacks } from '../landmark-packs.js';

const dir = new URL('../landmarks/packs/', import.meta.url), json = n => JSON.parse(readFileSync(new URL(n, dir)));
const index = json('index.json'), builtIn = new Set(landmarks.map(l => l[0]));
let THREE; try { THREE = await import('three'); } catch {}

test('every pack is listed once, with both of its files', () => {
  const ids = index.map(p => p.id), files = readdirSync(dir).filter(f => f !== 'index.json');
  assert.equal(new Set(ids).size, ids.length);
  assert.deepEqual(files.sort(), ids.flatMap(i => [`${i}.js`, `${i}.json`]).sort());
  for (const p of index) assert.ok(/^[a-z]{2}-[a-z0-9-]+$/.test(p.id) && Number.isInteger(p.v) && p.v > 0 && p.box.length === 4 && p.box[0] < p.box[2] && p.box[1] < p.box[3], p.id);
});

test('sites are complete, sourced, inside their box and never repeat a key', () => {
  const seen = new Set(builtIn);
  for (const p of index) for (const s of json(`${p.id}.json`).sites) {
    const at = `${p.id}/${s.key}`;
    assert.ok(/^[a-z0-9_]+$/.test(s.key) && !seen.has(s.key), `key ${at}`); seen.add(s.key);
    assert.ok(s.name && s.height > 1 && s.height < 1000, `name and height ${at}`);
    assert.ok(s.lon > p.box[0] && s.lon < p.box[2] && s.lat > p.box[1] && s.lat < p.box[3], `inside box ${at}`);
    assert.ok(s.clear >= 0 && s.clear <= 250, `clear ${at}`);
    assert.ok(/^https:\/\//.test(s.source) && s.basis && /^\d{4}-\d\d-\d\d$/.test(s.checked), `source ${at}`);
  }
});

test('packs stay small', () => {
  for (const p of index) assert.ok(statSync(new URL(`${p.id}.js`, dir)).size < 60000 && statSync(new URL(`${p.id}.json`, dir)).size < 20000, p.id);
});

test('models match their height, stand on the ground and stay light', { skip: !THREE }, async () => {
  for (const p of index) {
    const { build } = await import(new URL(`${p.id}.js`, dir));
    for (const s of json(`${p.id}.json`).sites) {
      const box = new THREE.Box3(), at = `${p.id}/${s.key}`; let tris = 0;
      const add = (g, x, y, z) => { g = g.clone().translate(x, y, z); g.computeBoundingBox(); assert.ok(Number.isFinite(g.boundingBox.min.x + g.boundingBox.max.y), `finite ${at}`); box.union(g.boundingBox); tris += (g.index ? g.index.count : g.attributes.position.count) / 3; };
      assert.equal(build(s.key, add, []), true, `draws ${at}`);
      assert.ok(Math.abs(box.max.y - s.height) <= Math.max(1.5, s.height * .03), `height ${at}: ${box.max.y.toFixed(1)} for ${s.height}`);
      assert.ok(box.min.y > -12 && box.min.y < 2, `ground ${at}: ${box.min.y.toFixed(1)}`);
      assert.ok(tris <= 20000, `${at}: ${tris} triangles`);
    }
    assert.equal(build('no_such_key', () => assert.fail('drew an unknown key'), []), false);
  }
});

test('registering twice adds a site once, and a frame box spans the frame', () => {
  const n = landmarks.length, pack = json(`${index[0].id}.json`);
  register(pack); register(pack); assert.equal(landmarks.length, n + pack.sites.length);
  const b = frameBox({ lat: 60, lon: 10, width: 2000, height: 1000 });
  assert.ok(Math.abs((b[2] - b[0]) * 111320 * .5 - 2000) < 2 && Math.abs((b[3] - b[1]) * 111320 - 1000) < 2);
});

test('no pack repeats a built-in landmark under another key', () => {
  for (const p of index) for (const s of json(`${p.id}.json`).sites) for (const [key, , lon, lat] of landmarks.filter(l => builtIn.has(l[0])))
    assert.ok(Math.hypot((s.lon - lon) * 111320 * Math.cos(lat * Math.PI / 180), (s.lat - lat) * 111320) > 40, `${s.key} stands on ${key}`);
});

test('the queue is valid and every id is used once', () => {
  const { items } = JSON.parse(readFileSync(new URL('../automation/queue.json', import.meta.url))), ids = items.map(i => i.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const i of items) assert.ok(['city', 'lidar', 'canada'].includes(i.kind) && (!i.status || ['done', 'parked'].includes(i.status)), i.id);
});

test('structModel preserves Eiffel height in geometry and avoids inverted watertower scale', { skip: !THREE }, async () => {
  const { structModel } = await import('../landmark-mesh.js');
  const eiffel = structModel({ profile: 'eiffel', h: 165 });
  assert.equal(eiffel.scale.y, 1);
  const eb = new THREE.Box3().setFromObject(eiffel);
  assert.ok(Math.abs(eb.max.y - 165) < 1, `eiffel height ${eb.max.y}`);
  for (const h of [30, 6]) {
    const wt = structModel({ kind: 'watertower', h });
    wt.traverse(m => { if (m.isMesh) assert.ok(m.scale.x * m.scale.y * m.scale.z > 0, 'positive winding scale'); });
    const wb = new THREE.Box3().setFromObject(wt);
    assert.ok(Number.isFinite(wb.max.y) && wb.max.y > 0);
  }
});

test('loadPacks retries index after HTTP failure and rejects invalid frames', async () => {
  assert.deepEqual(await loadPacks({ lat: 45, lon: NaN, width: 1000, height: 1000 }), []);
  assert.deepEqual(await loadPacks({ lat: 45, lon: -75, width: 0, height: 1000 }), []);
  const origFetch = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => {
    calls++;
    if (calls === 1) return { ok: false, status: 503, json: async () => [] };
    return { ok: true, status: 200, json: async () => [] };
  };
  try {
    assert.deepEqual(await loadPacks({ lat: 45, lon: -75, width: 1000, height: 1000 }), []);
    assert.deepEqual(await loadPacks({ lat: 45, lon: -75, width: 1000, height: 1000 }), []);
    assert.equal(calls, 2);
  } finally { globalThis.fetch = origFetch; }
});
