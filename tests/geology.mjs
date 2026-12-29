import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

const EMPTY = 'data:text/javascript,export default {};';
registerHooks({ resolve: (id, ctx, next) => /^https:/.test(id) ? /npm\/proj4@/.test(id) ? next('proj4', { ...ctx, parentURL: import.meta.url }) : { url: EMPTY, shortCircuit: true } : next(id, ctx) });
let GEO, TC;
try { await import('proj4'); [GEO, TC] = [await import('../geology.js'), await import('../terrain-core.js')]; } catch (e) { if (process.env.CI || e.code !== 'ERR_MODULE_NOT_FOUND') throw e; }

test('inAlberta and inGeology classify sites cleanly', { skip: !GEO }, () => {
  const edm = TC.makeFrame({ lat: 53.5444, lon: -113.4909, width: 1500, height: 1500 });
  const ott = TC.makeFrame({ lat: 45.42, lon: -75.70, width: 1500, height: 1500 });
  const par = TC.makeFrame({ lat: 48.858, lon: 2.2945, width: 1500, height: 1500 });
  assert.equal(GEO.inAlberta(edm), true);
  assert.equal(GEO.inGeology(edm), true);
  assert.equal(GEO.inAlberta(ott), false);
  assert.equal(GEO.inGeology(ott), true);
  assert.equal(GEO.inAlberta(par), false);
  assert.equal(GEO.inGeology(par), true);
});

test('parseAgsRgb parses R-G-B strings and falls back deterministically', { skip: !GEO }, () => {
  assert.deepEqual(GEO.parseAgsRgb('215-190-145'), [215, 190, 145]);
  const a = GEO.parseAgsRgb('', 'Till'), b = GEO.parseAgsRgb('', 'Till');
  assert.deepEqual(a, b);
  assert.equal(a.length, 3);
});

test('geologyAt resolves point-in-polygon with holes (even-odd)', { skip: !GEO }, () => {
  const geo = {
    source: 'AGS',
    features: [{
      bx0: 0, by0: 0, bx1: 100, by1: 100, name: 'Colluvial Deposits', detail: 'Map C',
      rings: [
        [[0, 0], [100, 0], [100, 100], [0, 100], [0, 0]],
        [[40, 40], [60, 40], [60, 60], [40, 60], [40, 40]],
      ],
    }],
  };
  assert.equal(GEO.geologyAt(geo, 10, 10)?.name, 'Colluvial Deposits');
  assert.equal(GEO.geologyAt(geo, 50, 50), null); // inside hole
  assert.equal(GEO.geologyAt(geo, 150, 50), null);
});

test('bedrock surface takes pictures that the server labels as plain data, and says when they fail', { skip: !GEO }, async () => {
  const f = TC.makeFrame({ lat: 53.53, lon: -113.5, width: 2000, height: 2000 }), g = { nx: 20, ny: 20, cell: 100, x0: f.xmin, y0: f.ymax, zone: f.zone, frame: f };
  const real = globalThis.fetch, bitmap = globalThis.createImageBitmap; globalThis.createImageBitmap = async () => ({ width: 256, height: 256, close() {} });
  try {
    globalThis.fetch = async u => String(u).includes('/tile/') ? new Response(new Uint8Array([255, 216, 255]), { headers: { 'content-type': 'application/octet-stream' } }) : Response.json({ features: [] });
    assert.equal((await GEO.fetchGeology(g, 'bedrock_topo')).empty, false);
    globalThis.fetch = async u => String(u).includes('/tile/') ? new Response('', { status: 404 }) : Response.json({ features: [] });
    assert.equal((await GEO.fetchGeology(g, 'bedrock_topo')).empty, true);
    globalThis.fetch = async u => String(u).includes('/tile/') ? new Response('', { status: 503 }) : Response.json({ features: [] });
    await assert.rejects(GEO.fetchGeology(g, 'bedrock_topo'), /did not load/);
  } finally { globalThis.fetch = real; globalThis.createImageBitmap = bitmap; }
});

test('bedrock heights are read back from the source legend, and depth from the ground', { skip: !GEO }, () => {
  assert.equal(GEO.stepName(GEO.bedrockStep(207, 255, 203)), '631 to 670 m');
  assert.equal(GEO.stepName(GEO.bedrockStep(254, 211, 103)), '901 to 1,000 m');
  assert.equal(GEO.bedrockStep(20, 20, 20), null);
  assert.equal(GEO.depthRange(672, [631, 670]), 'about 2 to 41 m below ground');
  assert.equal(GEO.depthRange(620, [631, 670]), 'rock at or near the surface');
});
