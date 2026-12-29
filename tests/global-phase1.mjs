import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

const EMPTY = 'data:text/javascript,export default {};';
registerHooks({ resolve: (id, ctx, next) => /^https:/.test(id) ? /npm\/proj4@/.test(id) ? next('proj4', { ...ctx, parentURL: import.meta.url }) : { url: EMPTY, shortCircuit: true } : next(id, ctx) });

const { inGeology, parseHexRgb, geologyAt } = await import('../geology.js');
const { parseGemTuple } = await import('../geohazards.js');
const { SOIL_PROPS, inSoils, decodeSoilTiff, sampleGridSoil } = await import('../soils.js');
const { mask, read } = await import('../ground-maps.js');

test('global Phase 1 geology: inGeology is global, parseHexRgb decodes hex, geologyAt reads MACROSTRAT polygons', () => {
  assert.equal(inGeology({ lat: 37.77, lon: -122.42 }), true);   // San Francisco
  assert.equal(inGeology({ lat: 46.55, lon: 7.98 }), true);      // Swiss Alps
  assert.equal(inGeology({ lat: 35.68, lon: 139.69 }), true);    // Tokyo
  assert.deepEqual(parseHexRgb('#F9F97F'), [249, 249, 127]);
  assert.deepEqual(parseHexRgb('2b5a8c'), [43, 90, 140]);
  const geo = {
    source: 'MACROSTRAT',
    features: [{
      bx0: 0, by0: 0, bx1: 100, by1: 100,
      rings: [[[0, 0], [100, 0], [100, 100], [0, 100], [0, 0]]],
      name: 'Franciscan Complex', detail: 'Mesozoic · greywacke', rgb: [140, 170, 120],
    }],
  };
  assert.equal(geologyAt(geo, 50, 50)?.name, 'Franciscan Complex');
  assert.equal(geologyAt(geo, 150, 50), null);
});

test('global Phase 1 GEM faults: parseGemTuple extracts primary value from tuple strings', () => {
  assert.equal(parseGemTuple('(1.55,0.8,2.22)'), '1.55');
  assert.equal(parseGemTuple('(38,,)'), '38');
  assert.equal(parseGemTuple(''), '');
  assert.equal(parseGemTuple(null), '');
});

test('global Phase 1 SoilGrids: inSoils bounds, 5 properties, and Int16 TIFF decoding with horizontal predictor', async () => {
  assert.equal(inSoils({ lat: 53.54, lon: -113.49 }), true);
  assert.equal(inSoils({ lat: -33.87, lon: 151.21 }), true);
  assert.equal(inSoils({ lat: -75, lon: 0 }), false);
  assert.deepEqual(Object.keys(SOIL_PROPS), ['clay', 'sand', 'silt', 'bdod', 'soc']);

  // Build minimal 3x2 uncompressed Int16 stripped TIFF with predictor=2 (row deltas)
  const w = 3, h = 2, pxOff = 256, scaleOff = 180, tieOff = 204;
  const buf = new ArrayBuffer(pxOff + w * h * 2);
  const dv = new DataView(buf);
  dv.setUint16(0, 0x4949, false); // little-endian 'II'
  dv.setUint16(2, 42, true);
  dv.setUint32(4, 8, true);       // IFD at offset 8
  const tags = [
    [256, 4, 1, w],
    [257, 4, 1, h],
    [258, 3, 1, 16],
    [259, 3, 1, 1],       // uncompressed
    [273, 4, 1, pxOff],   // StripOffsets
    [278, 4, 1, h],       // RowsPerStrip
    [279, 4, 1, w * h * 2],
    [317, 3, 1, 2],       // Predictor = 2 (horizontal diff)
    [33550, 12, 3, scaleOff],
    [33922, 12, 6, tieOff],
  ];
  dv.setUint16(8, tags.length, true);
  tags.forEach(([id, type, cnt, val], i) => {
    const o = 10 + i * 12;
    dv.setUint16(o, id, true); dv.setUint16(o + 2, type, true); dv.setUint32(o + 4, cnt, true);
    if (type === 3 && cnt === 1) dv.setUint16(o + 8, val, true); else dv.setUint32(o + 8, val, true);
  });
  [0.0025, 0.0025, 0].forEach((v, i) => dv.setFloat64(scaleOff + i * 8, v, true));
  [0, 0, 0, -122.5, 37.8, 0].forEach((v, i) => dv.setFloat64(tieOff + i * 8, v, true));
  // True pixels: row 0 = [200, 250, 310], row 1 = [180, 150, 150] -> horizontal diffs: [200, 50, 60, 180, -30, 0]
  [200, 50, 60, 180, -30, 0].forEach((v, i) => dv.setInt16(pxOff + i * 2, v, true));

  const tif = await decodeSoilTiff(buf);
  assert.equal(tif.w, 3); assert.equal(tif.h, 2);
  assert.deepEqual([...tif.data], [200, 250, 310, 180, 150, 150]);
  assert.equal(tif.ox, -122.5); assert.equal(tif.oy, 37.8);
});

test('global audit fixes: ground-maps mask/read support soil and sampleGridSoil uses bilinear grid', () => {
  const s = { kind: 'grid', w: 2, h: 2, a: new Float32Array([10, 30, 40, NaN]) };
  const box = { x0: 0, y0: 100, W: 100, H: 100 };
  const m = mask('soil', s, box, 2, 2, { limit: 25 });
  assert.deepEqual([...m], [0, 1, 1, 0]);
  assert.equal(read('soil', s, box, 25, -25), '30.0%');
  assert.equal(read('soil', s, box, 25, 25), 'No data');

  const g = { nx: 32, ny: 32, cell: 10, x0: 332000, y0: 5936000, zone: 12 };
  const res = sampleGridSoil(g, { sampleLonLat: () => 24.5 }, 32);
  assert.equal(res.cw, 32); assert.equal(res.ch, 32);
  assert.equal(res.vals[0], 24.5);
});
