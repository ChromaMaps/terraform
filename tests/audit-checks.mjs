import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {landmarks, LANDMARK_HEIGHTS} from '../building-data.js';
import {paintLayers} from '../terrain-paint.js';

const read = name => readFileSync(new URL('../' + name, import.meta.url), 'utf8');

test('all 74 landmarks stay registered across landmarks/*, viewer3d, building-mesh and context-core', () => {
  const rl = ['landmarks/na.js','landmarks/eu.js','landmarks/apac.js','landmarks/ancient.js','landmarks/castles.js'].map(read).join('\n');
  const v3 = read('viewer3d.js');
  const bm = read('building-mesh.js');
  const cc = read('context-core.js');
  const special = new Set(['eiffel','calgary','cn','bow','brook','library','telus','arena']);
  const bridges = new Set(['peace','lions_gate','sydney_harbour','tower_bridge']);
  assert.equal(landmarks.length, 74);   // new landmarks go in landmarks/packs, checked by tests/packs.mjs
  for (const [key] of landmarks) {
    if (special.has(key)) continue;
    assert.ok(rl.includes(`'${key}'`), `missing in landmarks/*: ${key}`);
    if (key !== 'leg' && key !== 'globe') {
      assert.ok(LANDMARK_HEIGHTS[key] > 0, `missing height in building-data.js: ${key}`);
      if (!bridges.has(key)) {
        assert.ok(cc.includes(`'${key}'`), `missing suppression in context-core.js: ${key}`);
        assert.ok(bm.includes(`'${key}'`), `missing hide entry in building-mesh.js: ${key}`);
      }
    }
  }
});

test('terrain-paint honours roadStyle override across Model and Realistic looks', () => {
  const strokes = [];
  const mockCtx = {
    save() {}, restore() {}, beginPath() {}, moveTo() {}, lineTo() {}, closePath() {}, fill() {},
    stroke() { strokes.push(this.strokeStyle); },
    setLineDash() {}, getTransform: () => ({ a: 1 }),
    fillStyle: '', strokeStyle: '', lineWidth: 0, lineCap: '', lineJoin: '',
  };
  const lines = { lp: new Int32Array([1]), lk: new Uint8Array([1]), lw: new Float32Array([8]), ls: new Int32Array([0, 2]), lv: new Float32Array([0, 0, 50, 0]) };
  const run = show => { strokes.length = 0; paintLayers(mockCtx, show, lines); return [...strokes]; };

  const modelAuto = run({ roads: true, natural: false, roadStyle: 'auto' });
  assert.ok(modelAuto.includes('#8f989e') && !modelAuto.includes('#c2bcb0'));

  const realAuto = run({ roads: true, natural: true, roadStyle: 'auto' });
  assert.ok(realAuto.includes('#c2bcb0') && realAuto.includes('#e6d59c'));

  const realForcedModel = run({ roads: true, natural: true, roadStyle: 'model' });
  assert.ok(realForcedModel.includes('#8f989e') && !realForcedModel.includes('#c2bcb0'));

  const modelForcedReal = run({ roads: true, natural: false, roadStyle: 'realistic' });
  assert.ok(modelForcedReal.includes('#c2bcb0') && modelForcedReal.includes('#e6d59c'));
});

import {encodeViewState, decodeViewState} from '../share-view.js';
test('share-view preserves optional roadStyle and allLookLight while keeping legacy links valid', () => {
  const base = { look: 'model', view: 'persp', ex: 1.5, day: 'low', az: '135', px: 100, py: 80, pz: 120, tx: 0, ty: 0, tz: 0, zoom: 1.2 };
  const plain = decodeViewState(encodeViewState(base));
  assert.equal(plain.roadStyle ?? 'auto', 'auto');
  assert.equal(!!plain.allLookLight, false);
  const custom = decodeViewState(encodeViewState({ ...base, roadStyle: 'realistic', allLookLight: true }));
  assert.equal(custom.roadStyle, 'realistic');
  assert.equal(custom.allLookLight, true);
  assert.equal(!!decodeViewState('model,persp,1.5,low,135,100,80,120,0,0,0,1.2').allLookLight, false);
  const sun = decodeViewState(encodeViewState({ ...base, az: 287, alt: 33, sunMoved: true }));   // a light the person moved
  assert.deepEqual([sun.az, sun.alt, sun.sunMoved], ['287', 33, true]);
  assert.equal(decodeViewState(encodeViewState({ ...base, alt: 33, sunMoved: false })).alt, undefined);
  assert.equal(decodeViewState('imagery,persp,1.5,low,135,100,80,120,0,0,0,1.2').look, 'imagery');   // old links still open; the viewer shows Realistic
});

test('external CDN imports stay pinned to valid upstream versions', () => {
  assert.ok(read('context-core.js').includes('pmtiles@4.3.0/+esm'), 'context-core.js lost pmtiles@4.3.0 pin');
  // The page fills its pipeline filters from data/pipelines.json. Opening the archive there downloads 17 MB of metadata.
  assert.ok(!read('app.js').includes('pmtiles@'), 'app.js opens the pipeline archive again');
});

test('BC Freshwater Atlas and BCER pipeline sources stay wired', () => {
  const cc = read('context-core.js');
  const v3 = read('viewer3d.js');
  assert.ok(cc.includes('features.hillcrestgeo.ca/fwa/collections'), 'missing BC FWA endpoint');
  assert.ok(cc.includes('geoweb-ags.bc-er.ca/arcgis/rest/services/PASR/PASR_PL_SEGMENT_LN'), 'missing BCER pipeline endpoint');
  const vu = read('viewer-utilities.js');
  assert.ok(v3.includes('BC Freshwater Atlas'), 'missing BC hydro credit in viewer3d.js');
  assert.ok(vu.includes('/operat|active/i'), 'missing BCER Active status check in viewer-utilities.js');
});

test('LidarBC: BC frames, proxied object-store URLs, CSRS UTM and BC Albers projections', async () => {
  const src = read('terrain-core.js');
  assert.match(src, /export const BC_LIDAR_STAC = 'https:\/\/images\.a11s\.one\/search'/);
  assert.match(src, /collections=stac-elevation-bc/);
  // inBC box from the handoff: 48.2–60.1 N, 139.1–114.0 W
  const inBC = new Function('f', 'return ' + src.match(/export const inBC = f => ([^;]+);/)[1]);
  assert.equal(inBC({ lat: 49.708, lon: -123.145 }), true);              // Squamish
  assert.equal(inBC({ lat: 53.54, lon: -113.49 }), false);              // Edmonton
  assert.equal(inBC({ lat: 47.6, lon: -122.3 }), false);                // Seattle
  // proxied URLs carry the object-store URL encoded in ?url=
  const proxy = 'https://terraform-bc-proxy.example.workers.dev';
  const bcProxied = new Function('BC_PROXY', 'href', 'return ' + src.match(/export const bcProxied = href => ([^;]+);/)[1]);
  const raw = 'https://nrs.objectstore.gov.bc.ca/gdwuts/092/092g/2016/dem/bc_092g075_xl1m_utm10_170601.tif';
  assert.equal(bcProxied(proxy, raw), `${proxy}?url=${encodeURIComponent(raw)}`);
  assert.equal(bcProxied(proxy, 'https://example.com/a.tif'), 'https://example.com/a.tif');
  assert.equal(bcProxied('', raw), raw);
  // projections LidarBC uses
  assert.match(src, /epsg >= 3154 && epsg <= 3160/);
  assert.match(src, /epsg === 3005/);
  assert.match(src, /epsg >= 6650 && epsg <= 6656\) return `\+proj=utm \+zone=\$\{epsg - 6643\}/);   // 6653 = UTM 10N + CGVD2013
  assert.match(src, /\[7, 8, 9, 10, 14, 15, 16\]\[epsg - 3154\]/);
  // licence named in the docs and the map credits
  assert.match(read('docs/data-sources.md'), /Open Government Licence – British Columbia/);
  assert.match(read('app.js'), /LidarBC © Province of British Columbia/);
});

test('cog-lite reads stripped GeoTIFFs (LidarBC 2024 layout: one-row strips, no tiles), every n-th row at coarse cells', async () => {
  // 6 × 8 float32 image, value = row * 10 + col, uncompressed, one row per strip
  const W = 6, H = 8, tags = [];
  const pixOff = 1024, rowBytes = W * 4;
  const tag = (id, type, count, value) => tags.push([id, type, count, value]);
  const extra = [];   // [offset, bytes]
  const stripOffs = 512, stripCnts = 768, scaleOff = 900, tieOff = 940;
  tag(256, 3, 1, W); tag(257, 3, 1, H); tag(258, 3, 1, 32); tag(259, 3, 1, 1); tag(262, 3, 1, 1);
  tag(273, 4, H, stripOffs); tag(277, 3, 1, 1); tag(278, 3, 1, 1); tag(279, 4, H, stripCnts); tag(339, 3, 1, 3);
  tag(33550, 12, 3, scaleOff); tag(33922, 12, 6, tieOff);
  const buf = new ArrayBuffer(pixOff + W * H * 4), dv = new DataView(buf), le = true;
  dv.setUint16(0, 0x4949); dv.setUint16(2, 42, le); dv.setUint32(4, 8, le);
  dv.setUint16(8, tags.length, le);
  tags.forEach(([id, type, count, value], i) => { const o = 10 + i * 12; dv.setUint16(o, id, le); dv.setUint16(o + 2, type, le); dv.setUint32(o + 4, count, le); if (type === 3 && count === 1) dv.setUint16(o + 8, value, le); else dv.setUint32(o + 8, value, le); });
  dv.setUint32(10 + tags.length * 12, 0, le);
  for (let y = 0; y < H; y++) { dv.setUint32(stripOffs + 4 * y, pixOff + y * rowBytes, le); dv.setUint32(stripCnts + 4 * y, rowBytes, le); }
  [1, 1, 0].forEach((v, i) => dv.setFloat64(scaleOff + 8 * i, v, le));
  [0, 0, 0, 500000, 6000000, 0].forEach((v, i) => dv.setFloat64(tieOff + 8 * i, v, le));
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) dv.setFloat32(pixOff + (y * W + x) * 4, y * 10 + x, le);
  const bytes = new Uint8Array(buf), realFetch = globalThis.fetch, asked = [];
  globalThis.fetch = async (url, opts) => {
    const [, a, b] = opts.headers.Range.match(/bytes=(\d+)-(\d+)/); const s = +a, e = Math.min(+b, bytes.length - 1); asked.push([s, e]);
    return new Response(bytes.slice(s, e + 1), { status: 206, headers: { 'Content-Range': `bytes ${s}-${e}/${bytes.length}` } });
  };
  try {
    const { Cog } = await import('../cog-lite.js');
    const c = await Cog.open('mem://strips.tif');
    assert.equal(c.levels.length, 1); assert.equal(c.levels[0].strips, true); assert.equal(c.levels[0].th, 1);
    const full = await c.read(c.levels[0], 1, 2, 4, 6);
    assert.deepEqual([...full.data], [21, 22, 23, 31, 32, 33, 41, 42, 43, 51, 52, 53]);
    const coarse = await c.read(c.levels[0], 0, 0, 2, 8, { step: 4 });   // rows 0 and 4 fetched, repeated below
    assert.deepEqual([...coarse.data], [0, 1, 0, 1, 0, 1, 0, 1, 40, 41, 40, 41, 40, 41, 40, 41]);
  } finally { globalThis.fetch = realFetch; }
});

test('dev.html preloads exactly the modules the tool needs at start', async () => {
  const { execFileSync } = await import('node:child_process');
  const { fileURLToPath } = await import('node:url');
  execFileSync(process.execPath, [fileURLToPath(new URL('../tools/preload-list.mjs', import.meta.url)), '--check']);
});

test('the landing page asks for every file at the tool\'s version', async () => {
  const { readFileSync } = await import('node:fs');
  const read = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
  const version = read('app-shared.js').match(/VERSION = '([\d.]+)'/)[1], html = read('index.html');
  const own = [...html.matchAll(/(?:href|src)="((?:landing\/)?[\w-]+\.(?:js|css|webp|bin))(\?v=[\d.]+)?"/g)];
  assert.ok(own.length >= 7);
  for (const [, file, v] of own) assert.equal(v, `?v=${version}`, `${file} in index.html`);
});

test('bc-cors-proxy rejects ports, credentials, and redirects off allowlisted hosts', async () => {
  const { default: worker } = await import('../tools/bc-cors-proxy/worker.js');
  const origFetch = globalThis.fetch;
  try {
    const portRes = await worker.fetch(new Request('https://proxy.example/?url=' + encodeURIComponent('https://nrs.objectstore.gov.bc.ca:8443/a.tif')));
    assert.equal(portRes.status, 403);
    const credRes = await worker.fetch(new Request('https://proxy.example/?url=' + encodeURIComponent('https://user:pass@nrs.objectstore.gov.bc.ca/a.tif')));
    assert.equal(credRes.status, 403);
    globalThis.fetch = async (url, opts) => {
      assert.equal(opts.redirect, 'manual');
      if (url.includes('/evil-redirect')) return new Response(null, { status: 302, headers: { Location: 'https://evil.example/secret' } });
      if (url.includes('/ok-redirect')) return new Response(null, { status: 302, headers: { Location: 'https://openmaps.gov.bc.ca/final.tif' } });
      return new Response('ok', { status: 200 });
    };
    const blocked = await worker.fetch(new Request('https://proxy.example/?url=' + encodeURIComponent('https://nrs.objectstore.gov.bc.ca/evil-redirect')));
    assert.equal(blocked.status, 403);
    const allowed = await worker.fetch(new Request('https://proxy.example/?url=' + encodeURIComponent('https://nrs.objectstore.gov.bc.ca/ok-redirect')));
    assert.equal(allowed.status, 200);
    assert.equal(await allowed.text(), 'ok');
  } finally { globalThis.fetch = origFetch; }
});
