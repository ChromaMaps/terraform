import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {landmarks} from '../building-data.js';
import {paintLayers} from '../terrain-paint.js';

const read = name => readFileSync(new URL('../' + name, import.meta.url), 'utf8');

test('all 74 landmarks stay registered across landmarks/*, viewer3d, building-mesh and context-core', () => {
  const rl = ['landmarks/na.js','landmarks/eu.js','landmarks/apac.js','landmarks/ancient.js','landmarks/castles.js'].map(read).join('\n');
  const v3 = read('viewer3d.js');
  const bm = read('building-mesh.js');
  const cc = read('context-core.js');
  const special = new Set(['eiffel','calgary','cn','bow','brook','library','telus','arena']);
  const bridges = new Set(['peace','lions_gate','sydney_harbour','tower_bridge']);
  assert.equal(landmarks.length, 74);
  for (const [key] of landmarks) {
    if (special.has(key)) continue;
    assert.ok(rl.includes(`'${key}'`), `missing in landmarks/*: ${key}`);
    if (key !== 'leg' && key !== 'globe') {
      assert.ok(v3.includes(`site.key==='${key}'`), `missing height in viewer3d.js: ${key}`);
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
});

test('external CDN imports stay pinned to valid upstream versions', () => {
  for (const file of ['app.js', 'context-core.js']) {
    assert.ok(read(file).includes('pmtiles@4.3.0/+esm'), `${file} lost pmtiles@4.3.0 pin`);
  }
});

test('BC Freshwater Atlas and BCER pipeline sources stay wired', () => {
  const cc = read('context-core.js');
  const v3 = read('viewer3d.js');
  assert.ok(cc.includes('features.hillcrestgeo.ca/fwa/collections'), 'missing BC FWA endpoint');
  assert.ok(cc.includes('geoweb-ags.bc-er.ca/arcgis/rest/services/PASR/PASR_PL_SEGMENT_LN'), 'missing BCER pipeline endpoint');
  assert.ok(v3.includes('BC Freshwater Atlas'), 'missing BC hydro credit in viewer3d.js');
  assert.ok(v3.includes('/operat|active/i'), 'missing BCER Active status check in viewer3d.js');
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
