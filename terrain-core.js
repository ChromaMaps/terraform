import {regional,regionPlan,japan,gsiHeight,mapLimited,GSI_LAYERS,gsiTileSpan,nzTopoSheets,inCH,inNZ,inNL,inBE,inNRW,inNI,inCZ,inFR,inNO,dsmCandidates,DSM_LABELS,dsmCoverage,wcsDsmUrl} from './regional.js?v=5.62.1';
import { gemFiles, joinIn, GEM_NAME, GEM_CELL } from './gem15.js?v=5.62.1';
export {inCH,inNZ,inNL,inBE,inNRW,inNI,inCZ,inFR,inNO,dsmCandidates};
import {RequestCache} from './request-cache.js?v=5.62.1';
// Terraform terrain core — shared terrain engine for ChromaMaps tools (Terraform, Slope Walk).
// Turns a site frame (centre, size, shape) into a north-up UTM height grid from NRCan CanElevation data.
//
//   import * as TC from 'https://chromamaps.github.io/terraform/terrain-core.js';
//   const frame = TC.makeFrame({ lat: 56.7267, lon: -111.381, width: 2000, height: 2000, shape: 'rect' });
//   const cov = await TC.checkCoverage(frame);            // { level: '1m'|'2m'|'30m', lidarShare: 0..1 }
//   const grid = await TC.buildGrid(frame, { onStep });   // { z: Float32Array, nx, ny, cell, x0, y0, zone, ... }
//
// Data: Natural Resources Canada, CanElevation Series (HRDEM Mosaic, MRDEM-30), Open Government Licence – Canada.

import { Cog } from './cog-lite.js?v=5.62.1';
import proj4 from 'https://cdn.jsdelivr.net/npm/proj4@2.12.1/+esm';

export const VERSION = '5.21.0';
export const STAC = 'https://datacube.services.geo.ca/stac/api';
export const MRDEM_DTM = 'https://canelevation-dem.s3.ca-central-1.amazonaws.com/mrdem-30/mrdem-30-dtm.tif';
export const MIN_SIZE = 500, MAX_SIZE = 20000, MIN_LAT = -80, MAX_LAT = 84;   // UTM's range

// Canada Atlas Lambert: the projection of every CanElevation COG (confirmed in Phase 0).
proj4.defs('EPSG:3979', '+proj=lcc +lat_0=49 +lon_0=-95 +lat_1=49 +lat_2=77 +x_0=0 +y_0=0 +ellps=GRS80 +towgs84=0,0,0,0,0,0,0 +units=m +no_defs');

export const utmZone = lon => Math.min(60, Math.max(1, Math.floor((lon + 180) / 6) + 1));
// A zone code carries the hemisphere and datum as well as the UTM zone number, so it stays one plain number:
//   1–60     northern zone, NAD83 (North America: matches NRCan's data);
//   101–160  northern zone, WGS84 (elsewhere);
//   −1…−60   southern zone, WGS84.
export const zoneCode = (lon, lat) => { const z = utmZone(lon); return lat < 0 ? -z : inNorthAmerica(lon, lat) ? z : z + 100; };
const inNorthAmerica = (lon, lat) => lat > 14 && lon < -50 && lon > -172;
export const zoneLabel = code => `${Math.abs(code) % 100}${code < 0 ? 'S' : 'N'}`;
const utmDef = code => `+proj=utm +zone=${Math.abs(code) % 100}${code < 0 ? ' +south' : ''} +datum=${code > 0 && code < 100 ? 'NAD83' : 'WGS84'} +units=m +no_defs`;
// One converter a zone: proj4 reads the definition text again on every call that passes it, which costs far more than
// the projection itself (every corner of every building goes through here).
const converters = new Map();
const converter = zone => { let c = converters.get(zone); if (!c) converters.set(zone, c = proj4('EPSG:4326', utmDef(zone))); return c; };
export const toUTM = (zone, lon, lat) => converter(zone).forward([lon, lat]);
export const fromUTM = (zone, e, n) => converter(zone).inverse([e, n]);

// ---------- frame ----------
// A frame is a north-up rectangle or circle in the UTM zone of its centre. All sizes in metres.
export function makeFrame({ lat, lon, width, height, shape = 'rect' }) {
  const clamp = v => Math.min(MAX_SIZE, Math.max(MIN_SIZE, Math.round(v)));
  width = clamp(width); height = shape === 'circle' ? width : clamp(height ?? width);
  lat = Math.min(MAX_LAT, Math.max(MIN_LAT, lat));
  lon = ((lon + 180) % 360 + 360) % 360 - 180;
  const zone = zoneCode(lon, lat);
  const [e, n] = toUTM(zone, lon, lat);
  return { lat, lon, width, height, shape, zone, e, n,
    xmin: e - width / 2, xmax: e + width / 2, ymin: n - height / 2, ymax: n + height / 2 };
}

// Outline as [lon, lat] ring (closed), densified so long edges follow the projection.
export function frameRing(f, steps = 16) {
  const pts = [];
  if (f.shape === 'circle') {
    const r = f.width / 2;
    for (let i = 0; i <= 96; i++) { const a = i / 96 * Math.PI * 2; pts.push([f.e + r * Math.cos(a), f.n + r * Math.sin(a)]); }
  } else {
    const c = [[f.xmin, f.ymax], [f.xmax, f.ymax], [f.xmax, f.ymin], [f.xmin, f.ymin], [f.xmin, f.ymax]];
    for (let k = 0; k < 4; k++) for (let i = 0; i < steps; i++) {
      const t = i / steps; pts.push([c[k][0] + (c[k + 1][0] - c[k][0]) * t, c[k][1] + (c[k + 1][1] - c[k][1]) * t]);
    }
    pts.push(c[4]);
  }
  return pts.map(([e, n]) => fromUTM(f.zone, e, n));
}

// Inside the box that holds Canada (NRCan's catalogue and MRDEM are only asked about sites in it).
export const nearCanada = f => f.lat > 41 && f.lat < 84 && f.lon > -142 && f.lon < -52;
export const frameArea = f => f.shape === 'circle' ? Math.PI * (f.width / 2) ** 2 : f.width * f.height;
export const inFrame = (f, e, n) => f.shape !== 'circle' || (e - f.e) ** 2 + (n - f.n) ** 2 <= (f.width / 2) ** 2;

// Bounding box of the frame in lon/lat and in EPSG:3979, with an optional pad in metres.
function frameBounds(f, pad = 0) {
  const ring = frameRing({ ...f, shape: 'rect' }, 8);
  const lons = ring.map(p => p[0]), lats = ring.map(p => p[1]);
  const lcc = ring.map(p => proj4('EPSG:4326', 'EPSG:3979', p));
  const xs = lcc.map(p => p[0]), ys = lcc.map(p => p[1]);
  return {
    ll: [Math.min(...lons), Math.min(...lats), Math.max(...lons), Math.max(...lats)],
    lcc: [Math.min(...xs) - pad, Math.min(...ys) - pad, Math.max(...xs) + pad, Math.max(...ys) + pad],
  };
}

// ---------- data access ----------
// cog-lite reads only the index entries and tiles a window needs (see cog-lite.js for why).
// geotiff.js 3 is the fallback for any file cog-lite cannot read.
const cogCache = new RequestCache(16);          // href -> Promise<reader>
function openCog(href) {
  if (!cogCache.has(href)) cogCache.set(href, Cog.open(href).then(c => ({
    nodata: c.nodata, epsg: c.epsg, read: async (cell, box, prog = {}) => {
      const l = c.pick(cell);
      const x0 = Math.floor((box[0] - c.ox) / l.res), x1 = Math.ceil((box[2] - c.ox) / l.res);
      const y0 = Math.floor((c.oy - box[3]) / l.res), y1 = Math.ceil((c.oy - box[1]) / l.res);
      const r = await c.read(l, x0, y0, x1, y1, { ...prog, step: l.strips ? cell / l.res : 1 });   // stripped files: every n-th row at coarse cells
      return { data: r.data, w: r.w, h: r.h, res: l.res, wx: c.ox + Math.max(0, x0) * l.res, wy: c.oy - Math.max(0, y0) * l.res };
    },
  })).catch(async err => {
    if (!String(err?.message || '').includes('34887')) console.warn('cog-lite could not read', href, err.message, '— using geotiff.js');
    const { fromUrl } = await import('https://cdn.jsdelivr.net/npm/geotiff@3.0.5/+esm');
    const tiff = await fromUrl(href), base = await tiff.getImage(0), [ox, oy] = base.getOrigin();
    const baseRes = base.getResolution()[0], baseW = base.getWidth(), nodata = base.getGDALNoData();
    const gk = base.getGeoKeys?.() || base.geoKeys || {};
    const epsg = gk.ProjectedCSTypeGeoKey || gk.GeographicTypeGeoKey || null;
    return { nodata, epsg, read: async (cell, box) => {
      let img = base;
      for (let k = 1; baseRes * 2 ** k <= cell * 1.01; k++) { try { img = await tiff.getImage(k); } catch { break; } }
      const res = baseRes * baseW / img.getWidth();
      const x0 = Math.max(0, Math.floor((box[0] - ox) / res)), x1 = Math.min(img.getWidth(), Math.ceil((box[2] - ox) / res));
      const y0 = Math.max(0, Math.floor((oy - box[3]) / res)), y1 = Math.min(img.getHeight(), Math.ceil((oy - box[1]) / res));
      if (x1 <= x0 || y1 <= y0) return { data: new Float32Array(0), w: 0, h: 0, res, wx: 0, wy: 0 };
      const [d] = await img.readRasters({ window: [x0, y0, x1, y1] });
      const data = Float32Array.from(d, v => v === nodata || v < -1e30 ? NaN : v);
      return { data, w: x1 - x0, h: y1 - y0, res, wx: ox + x0 * res, wy: oy - y0 * res };
    } };
  }));
  return cogCache.get(href);
}

// STAC search: HRDEM DTM COGs overlapping a lon/lat bbox, with each tile's thumbnail and EPSG:3979 bounds.
// Recent STAC answers are reused: coverage, preview and full build ask the same question.
const stacCache = new RequestCache(48);
function stac(url) {
  if (!stacCache.has(url)) stacCache.set(url, fetch(url,{signal:AbortSignal.timeout(15000)}).then(r => { if (!r.ok) throw new Error(`Elevation catalogue answered HTTP ${r.status}`); return r.json(); }));
  return stacCache.get(url);
}
// `asset`: 'dtm' for lidar ground, 'dsm' for the northern satellite model, which has no bare-earth version.
export async function findTiles(collection, ll, asset = 'dtm') {
  const json = await stac(`${STAC}/search?collections=${collection}&bbox=${ll.map(v => v.toFixed(6)).join(',')}&limit=20`);
  return json.features.filter(f => f.assets && f.assets[asset]).map(f => {
    const t = f.properties['proj:transform'], sh = f.properties['proj:shape'];
    const bounds = t && sh ? [t[2], t[5] + t[4] * sh[0], t[2] + t[0] * sh[1], t[5]] : null;   // xmin, ymin, xmax, ymax
    return { id: f.id, href: f.assets[asset].href, thumb: f.assets.thumbnail?.href, bounds };
  });
}

// Lidar acquisition projects over a lon/lat bbox, newest first: { id, name, date, year }.
// The HRDEM Mosaic shows the newest survey for each place; older projects support change detection.
export async function findProjects(ll) {
  const json = await stac(`${STAC}/search?collections=hrdem-lidar&bbox=${ll.map(v => v.toFixed(6)).join(',')}&limit=50`).catch(() => null);
  if (!json) return [];
  return json.features.map(f => {
    const date = f.properties.datetime || f.properties.start_datetime || '';
    const name = f.id.replace(/_UTM\d+/i, '').replace(/-\d+m$/i, '').replace(/_(\d{4})$/, ' $1').replace(/^([A-Z]{2})-/, '$1 · ').replace(/_/g, ' ');
    return { id: f.id, name, date: date.slice(0, 10), year: +date.slice(0, 4) || null, dtm: f.assets?.dtm?.href, dsm: f.assets?.dsm?.href, hrefs: f.assets?.dtm?.href ? [f.assets.dtm.href] : [] };
  }).sort((a, b) => b.date.localeCompare(a.date));
}

// Each tile ships a 600 px PNG where no-data is transparent (about 0.8 km a pixel on a 500 km tile).
// Reading it takes one request, against about 15 in a row to open the COG cold.
const thumbCache = new RequestCache(48);
function thumbMask(tile) {
  if (!tile.thumb || !tile.bounds) return Promise.resolve(null);
  if (!thumbCache.has(tile.thumb)) thumbCache.set(tile.thumb, (async () => {
    const bmp = await createImageBitmap(await (await fetch(tile.thumb,{signal:AbortSignal.timeout(12000)})).blob());
    const c = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(bmp.width, bmp.height) : Object.assign(document.createElement('canvas'), { width: bmp.width, height: bmp.height });
    const g = c.getContext('2d'); g.drawImage(bmp, 0, 0);
    const d = g.getImageData(0, 0, bmp.width, bmp.height).data, w = bmp.width, h = bmp.height;
    bmp.close();
    const [x0, y0, x1, y1] = tile.bounds;
    const px = (x, y) => [Math.floor((x - x0) / (x1 - x0) * w), Math.floor((y1 - y) / (y1 - y0) * h)];
    const on = (i, j) => i >= 0 && j >= 0 && i < w && j < h && d[(j * w + i) * 4 + 3] > 10;
    return {
      has: (x, y) => { const [i, j] = px(x, y); return on(i, j); },
      near: (x, y) => { const [i, j] = px(x, y); for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) if (on(i + a, j + b)) return true; return false; },
    };
  })());
  return thumbCache.get(tile.thumb);
}

// Read a window of a COG covering an EPSG:3979 box at about `cell` metres. Returns a sampler.
async function readWindow(href, box, cell, prog) {
  if (!box.every(Number.isFinite)) return null;                     // far from Canada the Canada Atlas projection breaks down
  const cog = await openCog(href);
  const { data, w, h, res, wx, wy } = await cog.read(cell, box, prog);
  if (!w || !h) return null;
  return {
    res, w, h,
    // Bilinear sample at an EPSG:3979 point; NaN where there is no data.
    sample(x, y) {
      const fx = (x - wx) / res - 0.5, fy = (wy - y) / res - 0.5;
      const i = Math.floor(fx), j = Math.floor(fy), tx = fx - i, ty = fy - j;
      if (i < -1 || j < -1 || i >= w || j >= h) return NaN;
      const at = (a, b) => { a = Math.min(w - 1, Math.max(0, a)); b = Math.min(h - 1, Math.max(0, b)); return data[b * w + a]; };
      const v00 = at(i, j), v10 = at(i + 1, j), v01 = at(i, j + 1), v11 = at(i + 1, j + 1);
      if (v00 === v00 && v10 === v10 && v01 === v01 && v11 === v11)        // none is NaN
        return (v00 * (1 - tx) + v10 * tx) * (1 - ty) + (v01 * (1 - tx) + v11 * tx) * ty;
      return at(Math.round(fx), Math.round(fy));                         // edge of the data: nearest cell
    },
  };
}

// ---------- Northern Canada: NRCan's 2 m satellite model (from ArcticDEM) ----------
// Stereo satellite imagery, 2017-2021, in the same bucket, format and projection as HRDEM. It covers the territories and
// nearby northern land where almost no lidar exists. It is a surface model: trees and buildings are part of the heights.
// Used only where lidar covers less than SAT_BELOW of the frame, so bare-earth lidar is never mixed into it by halves.
export const ARCTIC = 'hrdem-arcticdem', SAT_SOURCE = 'NRCan satellite 2 m (ArcticDEM)', SAT_BELOW = 0.1;
export const inNorth = f => f.lat >= 54 && f.lat <= 84 && f.lon >= -142.3 && f.lon <= -58;

// Share of [lon, lat] points inside any GeoJSON polygon.
export function shareInside(points, geometries) {
  const inRing = (x, y, r) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [xi, yi] = r[i], [xj, yj] = r[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; };
  const polys = geometries.flatMap(g => g?.type === 'Polygon' ? [g.coordinates] : g?.type === 'MultiPolygon' ? g.coordinates : []);
  if (!points.length) return 0;
  return points.filter(([x, y]) => polys.some(p => inRing(x, y, p[0]) && !p.slice(1).some(h => inRing(x, y, h)))).length / points.length;
}
// In the North the 2 m mosaic's thumbnail also shows satellite cells, which have no bare-earth file behind them.
// The outlines of the lidar projects tell the two apart.
async function lidarOutlineShare(ll, points) {
  const json = await stac(`${STAC}/search?collections=hrdem-lidar&bbox=${ll.map(v => v.toFixed(6)).join(',')}&limit=50`);
  return shareInside(points, json.features.map(f => f.geometry));
}

// ---------- coverage ----------
// Which data covers the frame, from the tiles' thumbnails (about 0.8 km pixels): a few requests,
// about 1–3 s even where the big COGs have never been opened. Shares are approximate at frame edges;
// buildGrid reads the real lidar. Also opens the chosen COG in the background so Build starts warm.
// `surface` and `source` say what Build will ask for, so only that is loaded ahead.
export async function checkCoverage(f, { signal, warm = true, maxCells = 1024, surface = 0, source = 'fast' } = {}) {
  if (regional(f)) return {level:"region",lidarShare:0};
  const { ll, lcc } = frameBounds(f);
  const N = 24, pts = [];
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const e = f.xmin + (i + 0.5) / N * f.width, n = f.ymin + (j + 0.5) / N * f.height;
    if (inFrame(f, e, n)) pts.push(proj4(utmDef(f.zone), 'EPSG:3979', [e, n]));
  }
  const look = async (collection, asset) => {
    const tiles = await findTiles(collection, ll, asset);
    const masks = (await Promise.all(tiles.map(t => thumbMask(t).catch(() => null)))).filter(Boolean);
    if (!masks.length) return { tiles, has: 0, near: 0 };
    let has = 0, near = 0;
    for (const [x, y] of pts) { if (masks.some(m => m.has(x, y))) has++; if (masks.some(m => m.near(x, y))) near++; }
    return { tiles, has: has / pts.length, near: near / pts.length };
  };
  // The 2 m mosaic holds all lidar (1 m sources resampled); the 1 m mosaic only the 1 m surveys.
  const none = { tiles: [], has: 0, near: 0 };
  let [two, one] = nearCanada(f) ? await Promise.all([look('hrdem-mosaic-2m'), look('hrdem-mosaic-1m')]) : [none, none];
  if (inNorth(f) && two.near && one.has < 0.95) {
    const share = await lidarOutlineShare(ll, pts.map(p => proj4('EPSG:3979', 'EPSG:4326', p))).catch(() => null);
    if (share === 0) two = none; else if (share != null) two = { ...two, has: Math.min(two.has, share), near: Math.min(two.near, share) };
  }
  if (signal?.aborted) return null;
  // British Columbia: LidarBC where NRCan HRDEM is missing or partial.
  if (inBC(f) && BC_PROXY && Math.max(two.has, one.has) < 0.95) {
    const bc = await findBcLidarTiles(ll).catch(() => []);
    if (bc.length) {
      const utmPts = []; for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const e = f.xmin + (i + 0.5) / N * f.width, n = f.ymin + (j + 0.5) / N * f.height; if (inFrame(f, e, n)) utmPts.push([e, n]); }
      const share = bcShare(f, bc, utmPts);
      if (share > 0.02 && share >= Math.max(two.has, one.has)) {
        if (warm) openCog(bc[0].href).catch(() => {});
        return { level: 'bc', lidarShare: Math.min(1, Math.max(share, one.has, two.has)), tiles: bc.length, res: bc[0].res, newest: bc[0].name, year: bc[0].year, approx: true, ...dsmCoverage(f, Math.max(one.has, two.has) > 0.02) };
      }
    }
  }
  if (!two.near && !one.near && inUS(f)) {                          // United States: USGS 3DEP 1 m
    const us = await usTilesSoon(f, ll);
    if (us.length) return { level: 'us', lidarShare: 1, tiles: us.length, newest: us[0].name, year: us[0].year, approx: true };
  }
  if (Math.max(two.has, one.has) < SAT_BELOW && inNorth(f)) {       // northern Canada: 2 m satellite surface
    const sat = await look(ARCTIC, 'dsm').catch(() => none);
    if (sat.has >= 0.1) return { level: 'sat', res: 2, lidarShare: 0, satShare: sat.has, tiles: sat.tiles.length, approx: true };
  }
  if (!two.near && !one.near) {                                     // no NRCan lidar: Mapterhorn or Japan GSI airborne lidar
    const [mz, gsi] = await Promise.all([
      mapterhornMaxZoom(f.lon, f.lat).catch(() => 0),
      japan(f) ? probeGSI(f).catch(() => null) : Promise.resolve(null),
    ]);
    const mtRes = mz >= 13 ? mercRes(f.lat, mz) : 0;
    if (gsi?.lidar && (!mtRes || gsi.res < mtRes * 0.9))
      return { level: 'jp', res: gsi.res, lidarShare: 1, tiles: 0, approx: true, gsi: gsi.id };
    const surf = dsmCoverage(f, false);
    if (mz >= 13) return { level: 'mt', res: mtRes, lidarShare: 1, tiles: 0, approx: true, ...surf };
    if (gsi) return { level: 'jp', res: gsi.res, lidarShare: 0, tiles: 0, gsi: gsi.id };
    return { level: '30m', gem: gemFirst(f) && await gemHere(f), lidarShare: 0, tiles: 0, ...surf };
  }
  const use1 = one.has >= two.has - 0.02 && one.near > 0;
  const pick = use1 ? one : two;
  const result = { level: use1 ? '1m' : '2m', lidarShare: Math.max(pick.has, pick.near * 0.5), tiles: pick.tiles.length, approx: true, ...dsmCoverage(f, true) };
  if (warm) {
    // Open the COG now, so Build does not pay for it. Prefetch the tiles too, at the level Build will read,
    // but only for small windows (about 24 MB or less): coverage runs every time the frame stops moving.
    let cell = use1 ? 1 : 2; while (Math.max(f.width, f.height) / cell > maxCells * 1.02) cell *= 2;
    warmUp(f, pick.tiles.map(t => t.href), lcc, cell, { small: (f.width / cell) * (f.height / cell) * 4 <= 24 * 1048576, surface, source });
  }
  return result;
}

// Load ahead what Build will read for this frame: the ground and the lidar surface model (building and tree heights).
// Mapterhorn's ground tiles are about a tenth of the size of NRCan's files but can take seconds the first time anyone asks
// for them, so NRCan's files start too when they are not in after WARM_MS. Moving on, or a finished ground, stops the rest.
const WARM_MS = 400;
let warmed = null;
const warmKey = (f, hrefs, cell) => [f.xmin, f.ymax, f.width, f.height, cell, ...hrefs].join('|');
function warmUp(f, hrefs, lcc, cell, { small, surface, source }) {
  const surfCell = surface === 1 ? cell : Math.max(2, cell), key = warmKey(f, hrefs, surfCell);
  if (warmed?.key === key) return;
  warmed?.stop.abort();
  const stop = new AbortController(), groundStop = new AbortController(), mine = warmed = { key, cell: surfCell, stop, groundStop, surface: null, ground: false };
  stop.signal.addEventListener('abort', () => groundStop.abort());
  // The surface model waits for the ground, so the two do not share the line.
  let groundIn; const grounded = new Promise(r => groundIn = r);
  const ground = async () => {
    if (mine.ground || stop.signal.aborted) return; mine.ground = true;
    await Promise.all(hrefs.map(h => (small ? readWindow(h, lcc, cell, { signal: groundStop.signal }) : openCog(h)).catch(() => {})));
    groundIn();
  };
  if (source === 'fast' && cell >= 2) {
    const n = 64, late = setTimeout(ground, WARM_MS);
    readTerrainTiles(f, n, n, f.width / n, new Float32Array(n * n), null, { zoom: mapterhornZoom(f.lat, cell), together: true }).catch(() => null)
      .then(r => { clearTimeout(late); if (r?.filled > 0) { groundStop.abort(); groundIn(); } else ground(); });
  } else ground();
  if (surface && small) mine.surface = grounded.then(() => stop.signal.aborted ? [] : surfaceWindows({ frame: f, tiles: hrefs }, surfCell, undefined, stop.signal)).catch(() => []);
}

// Is Google's 15 m ground the best there is after lidar? Not in the United States and Japan, whose 10 m models are finer. The box
// used for the United States also holds southern Canada, so along the 49th parallel the latitude decides.
const gemFirst = f => !(inUS(f) && !(f.lat > 49.01 && f.lon < -95.2)) && !japan(f);
const gemHere = async f => (await Promise.all(gemFiles(frameBounds(f).ll).map(h => openCog(h).then(() => true, () => false)))).some(Boolean);

// ---------- United States: USGS 3DEP (G2) ----------
// Found through The National Map's product search (TNM Access API), read from the USGS bucket (prd-tnm, public,
// range requests allowed from web pages). The 1 m DEMs are 10 km tiles, Cloud Optimized GeoTIFFs in NAD83 / UTM
// (LZW, float32, overviews), one set per lidar project; the newest project wins where projects overlap.
// Gaps: USGS 1/3 arc-second (about 10 m). Comparison model: USGS 1 arc-second (about 30 m). All bare ground, public domain.
export const TNM = 'https://tnmaccess.nationalmap.gov/api/v1/products';
export const inUS = f => f.lat > 24 && f.lat < 49.5 && f.lon > -125 && f.lon < -66.5;   // conterminous US
const US_1M = 'Digital Elevation Model (DEM) 1 meter', US_10M = 'National Elevation Dataset (NED) 1/3 arc-second', US_30M = 'National Elevation Dataset (NED) 1 arc-second';
async function tnm(dataset, ll, max = 50) {
  const json = await stac(`${TNM}?bbox=${ll.map(v => v.toFixed(5)).join(',')}&datasets=${encodeURIComponent(dataset)}&prodFormats=GeoTIFF&max=${max}&outputFormat=JSON`);
  return (json.items || []).filter(i => /\.tif$/i.test(i.downloadURL || ''));
}
// 1 m tiles over a lon/lat box, newest project first: { href, project, name, year, date }.
export async function findUS(ll) {
  const items = await tnm(US_1M, ll);
  return items.map(i => {
    // titles: "USGS 1 Meter 13 x49y440 CO_DRCOG_2020_B20" or "USGS one meter x50y440 CO_SoPlatteRiver-Lot5_2013"
    const project = (i.title || '').replace(/^USGS (?:1 Meter|one meter)\s+(?:\d+\s+)?x\d+y\d+\s+/i, '');
    const years = project.match(/(?:19|20)\d\d/g);
    const year = years ? +years[years.length - 1] : +String(i.publicationDate || '').slice(0, 4) || null;
    return { href: i.downloadURL, project, name: project.replace(/_[A-Z]\d\d$/, '').replace(/_/g, ' '), year, date: String(i.publicationDate || '').slice(0, 10) };
  }).sort((a, b) => (b.year || 0) - (a.year || 0) || b.date.localeCompare(a.date));
}
// The USGS catalogue sometimes hangs. Where Mapterhorn has lidar for the place, do not wait for it longer than this.
const US_WAIT = 3000;
async function usTilesSoon(f, ll, wait = US_WAIT) {
  const list = findUS(ll).catch(() => []); let timer;
  const soon = await Promise.race([list, new Promise(r => { timer = setTimeout(r, wait, null); })]); clearTimeout(timer);
  return soon ?? (await mapterhornMaxZoom(f.lon, f.lat).catch(() => 0) >= 13 ? [] : list);
}
// proj4 definition for the EPSG codes USGS and others use.
function crsDef(epsg) {
  if (epsg >= 26901 && epsg <= 26923) return `+proj=utm +zone=${epsg - 26900} +datum=NAD83 +units=m +no_defs`;
  if (epsg >= 3154 && epsg <= 3160) return `+proj=utm +zone=${[7, 8, 9, 10, 14, 15, 16][epsg - 3154]} +ellps=GRS80 +units=m +no_defs`;   // NAD83(CSRS) UTM 7–10, 14–16
  if (epsg >= 2955 && epsg <= 2962) return `+proj=utm +zone=${[11, 12, 13, 17, 18, 19, 20, 21][epsg - 2955]} +ellps=GRS80 +units=m +no_defs`;   // NAD83(CSRS) UTM 11–13, 17–21
  if (epsg >= 6650 && epsg <= 6656) return `+proj=utm +zone=${epsg - 6643} +ellps=GRS80 +units=m +no_defs`;   // NAD83(CSRS) UTM 7–13 + CGVD2013 heights (most LidarBC files)
  if (epsg === 3005 || epsg === 3153) return '+proj=aea +lat_0=45 +lon_0=-126 +lat_1=50 +lat_2=58.5 +x_0=1000000 +y_0=0 +ellps=GRS80 +towgs84=0,0,0,0,0,0,0 +units=m +no_defs';   // BC Albers
  if (epsg >= 6330 && epsg <= 6348) return `+proj=utm +zone=${epsg - 6329} +ellps=GRS80 +units=m +no_defs`;   // NAD83(2011) UTM 1–19
  if (epsg >= 32601 && epsg <= 32660) return `+proj=utm +zone=${epsg - 32600} +datum=WGS84 +units=m +no_defs`;
  if (epsg >= 32701 && epsg <= 32760) return `+proj=utm +zone=${epsg - 32700} +south +datum=WGS84 +units=m +no_defs`;
  if (epsg === 6350 || epsg === 5070) return '+proj=aea +lat_0=23 +lon_0=-96 +lat_1=29.5 +lat_2=45.5 +x_0=0 +y_0=0 +ellps=GRS80 +units=m +no_defs';
  if (epsg === 4269 || epsg === 4326 || epsg === 4617 || epsg === 6318) return '+proj=longlat +ellps=GRS80 +no_defs';
  if (epsg === 2056) return '+proj=somerc +lat_0=46.95240555555556 +lon_0=7.439583333333333 +k_0=1 +x_0=2600000 +y_0=1200000 +ellps=bessel +towgs84=674.374,15.056,405.346,0,0,0,0 +units=m +no_defs';
  if (epsg === 2154) return '+proj=lcc +lat_0=46.5 +lon_0=3 +lat_1=49 +lat_2=44 +x_0=700000 +y_0=6600000 +ellps=GRS80 +towgs84=0,0,0,0,0,0,0 +units=m +no_defs';
  if (epsg === 2193) return '+proj=tmerc +lat_0=0 +lon_0=173 +k=0.9996 +x_0=1600000 +y_0=10000000 +ellps=GRS80 +towgs84=0,0,0,0,0,0,0 +units=m +no_defs';
  if (epsg === 25832) return '+proj=utm +zone=32 +ellps=GRS80 +towgs84=0,0,0,0,0,0,0 +units=m +no_defs';
  if (epsg === 25833) return '+proj=utm +zone=33 +ellps=GRS80 +towgs84=0,0,0,0,0,0,0 +units=m +no_defs';
  if (epsg === 28992) return '+proj=sterea +lat_0=52.15616055555555 +lon_0=5.38763888888889 +k=0.9999079 +x_0=155000 +y_0=463000 +ellps=bessel +towgs84=565.417,50.3319,465.552,-0.398957,0.343988,-1.8774,4.0725 +units=m +no_defs';
  if (epsg === 31370) return '+proj=lcc +lat_1=51.16666723333333 +lat_2=49.8333339 +lat_0=90 +lon_0=4.367486666666666 +x_0=150000.013 +y_0=5400088.438 +ellps=intl +towgs84=-106.8686,52.2978,-103.7239,0.3366,-0.457,1.8422,-1.2747 +units=m +no_defs';
  if (epsg === 3857) return 'EPSG:3857';
  if (epsg === 3979) return 'EPSG:3979';
  return null;
}
// Read COGs in their own projections onto the grid, in the order given (first file wins), into NaN cells only.
async function readProjected(hrefs, f, nx, ny, cell, z, prog, { readCell = cell, defaultEpsg = null } = {}) {
  const xyBy = new Map(); let filled = 0, used = 0;
  for (const item of hrefs) {
    const href = item.href || item;                                 // a URL, or { href, epsg } when the catalogue knows the projection
    const cog = await openCog(href).catch(() => null); if (!cog) continue;
    const def = crsDef(cog.epsg || item.epsg || defaultEpsg); if (!def) continue;
    const geo = def.includes('longlat'), P = proj4(utmDef(f.zone), def);
    if (!xyBy.has(def)) xyBy.set(def, warpGrid(f, nx, ny, cell, (e, n) => P.forward([e, n])));
    const ring = frameRing({ ...f, shape: 'rect' }, 8).map(ll => proj4('EPSG:4326', def, ll));
    const pad = geo ? readCell * 2 / 111320 : readCell * 2, xs = ring.map(p => p[0]), ys = ring.map(p => p[1]);
    const box = [Math.min(...xs) - pad, Math.min(...ys) - pad, Math.max(...xs) + pad, Math.max(...ys) + pad];
    const w = await readWindow(href, box, geo ? readCell / 111320 : readCell, prog).catch(() => null);
    if (!w) continue;
    const n = sampleInto(z, xyBy.get(def), [w], true); filled += n; if (n) used++;
    if (!z.some(v => v !== v)) break;                                // grid full: older projects not needed
  }
  return { filled, used };
}

// ---------- British Columbia: LidarBC 1 m bare-earth DEMs ----------
// Found through a public STAC index of LidarBC (images.a11s.one, collection stac-elevation-bc: 100,000+ GeoTIFFs on
// nrs.objectstore.gov.bc.ca, in NAD83(CSRS) UTM or BC Albers). The BC object store allows range requests but sends no
// CORS header, so files are read through our own proxy (tools/bc-cors-proxy, a Cloudflare Worker locked to that host
// and to this site). Used where NRCan HRDEM does not cover the frame. Open Government Licence – British Columbia.
export const BC_LIDAR_STAC = 'https://images.a11s.one/search';
export const BC_PROXY = 'https://terraform-bc-proxy.josephdtnguyen.workers.dev';   // tools/bc-cors-proxy, deployed 2026-12-20; empty turns LidarBC off
export const inBC = f => f.lat >= 48.2 && f.lat <= 60.1 && f.lon >= -139.1 && f.lon <= -114.0;
export const bcProxied = href => BC_PROXY && /^https:\/\/nrs\.objectstore\.gov\.bc\.ca\//.test(href) ? `${BC_PROXY}?url=${encodeURIComponent(href)}` : href;
// Tiles over a lon/lat box, best first: 1 m before the older 2 m Albers compilation, newest survey first, unknown dates last.
// Each: { href (through the proxy), raw, dsm, epsg, res, year, unknownDate, name, poly (outline in its own CRS) }.
export async function findBcLidarTiles(ll) {
  if (!BC_PROXY) return [];
  const json = await stac(`${BC_LIDAR_STAC}?collections=stac-elevation-bc&bbox=${ll.map(v => v.toFixed(6)).join(',')}&limit=16`);
  return (json.features || []).filter(f => f.assets?.dem?.href).map(f => {
    const p = f.properties || {}, res = Math.abs(p['proj:transform']?.[0] || 1), unknownDate = !!p['lidarbc:datetime_unknown'];
    const year = unknownDate ? null : +String(p.datetime || '').slice(0, 4) || null;
    const g = p['proj:geometry'], poly = g?.type === 'Polygon' ? [g.coordinates] : g?.type === 'MultiPolygon' ? g.coordinates : null;
    return { href: bcProxied(f.assets.dem.href), raw: f.assets.dem.href, dsm: f.assets.dsm?.href ? bcProxied(f.assets.dsm.href) : null,
      epsg: p['proj:epsg'] || null, res, year, unknownDate, name: p['lidarbc:delivery'] || f.id, poly };
  }).sort((a, b) => (a.res > 1.5) - (b.res > 1.5) || a.unknownDate - b.unknownDate || (b.year || 0) - (a.year || 0));
}
// Share of frame points (UTM) inside any tile's outline: a quick coverage estimate, no file reads.
function bcShare(f, tiles, pts) {
  if (!tiles.length || !pts.length) return 0;
  const inRing = (x, y, r) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [xi, yi] = r[i], [xj, yj] = r[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; };
  const inPoly = (x, y, poly) => poly.some(p => inRing(x, y, p[0]) && !p.slice(1).some(h => inRing(x, y, h)));
  const byDef = new Map();
  for (const t of tiles) { const def = crsDef(t.epsg); if (!def || !t.poly) continue; if (!byDef.has(def)) byDef.set(def, []); byDef.get(def).push(t); }
  let n = 0;
  for (const [e, nn] of pts) for (const [def, ts] of byDef) { const [x, y] = proj4(utmDef(f.zone), def, [e, nn]); if (ts.some(t => inPoly(x, y, t.poly))) { n++; break; } }
  return n / pts.length;
}

// ---------- Global open lidar surface models (DSM) ----------
// Switzerland: swisstopo swissSURFACE3D Raster (0.5 m COG, EPSG:2056, Open Government Data CH).
// Netherlands: PDOK AHN 0.5 m DSM (WCS 2.0.1 GeoTIFF, EPSG:28992, CC0).
// France: IGN Geoplateforme LiDAR HD MNS 0.5 m (WMS-R GeoTIFF, EPSG:2154, Licence Ouverte 2.0) + HIGHRES MNS fallback.
// Norway: Kartverket NHM DOM 1 m (WCS 1.0.0 GeoTIFF, EPSG:25833, CC BY 4.0).
// New Zealand: LINZ national 1 m LiDAR DSM mosaic (1 m LERC COG, EPSG:2193, CC BY 4.0).
export const SWISS_STAC = 'https://data.geo.admin.ch/api/stac/v0.9/collections/ch.swisstopo.swisssurface3d-raster/items';
export const LINZ_DSM = 'https://nz-elevation.s3.ap-southeast-2.amazonaws.com/new-zealand/new-zealand/dsm_1m/2193';
export const hasSurface = g => !!(g && (g.tiles?.length || (g.frame && dsmCandidates(g.frame).length > 0)));
export const dsmProvider = g => {
  if (!g) return '';
  if (g.surfaceProvider) return g.surfaceProvider;
  if (g.tiles?.length) return 'NRCan HRDEM';
  const c = dsmCandidates(g.frame);
  return c.length ? DSM_LABELS[c[0]] : '';
};

// Fetch a single cropped float32 GeoTIFF from an open CORS WCS/WMS-R endpoint and sample onto the UTM grid.
async function readCoverageGeoTiff(kind, epsg, f, nx, ny, cell, readCell, z, prog) {
  const def = crsDef(epsg); if (!def) return 0;
  const geo = def.includes('longlat');
  const ring = frameRing({ ...f, shape: 'rect' }, 8).map(ll => geo ? ll : proj4('EPSG:4326', def, ll));
  const pad = geo ? readCell * 2 / 111320 : readCell * 2;
  const xs = ring.map(p => p[0]), ys = ring.map(p => p[1]);
  const box = [Math.min(...xs) - pad, Math.min(...ys) - pad, Math.max(...xs) + pad, Math.max(...ys) + pad];
  const spanX = geo ? (box[2] - box[0]) * 111320 * Math.cos(f.lat * Math.PI / 180) : box[2] - box[0];
  const spanY = geo ? (box[3] - box[1]) * 111320 : box[3] - box[1];
  const w = Math.min(1500, Math.max(64, Math.ceil(spanX / readCell)));
  const h = Math.min(1500, Math.max(64, Math.ceil(spanY / readCell)));
  const url = wcsDsmUrl(kind, box, w, h); if (!url) return 0;
  const r = await fetch(url, { signal: AbortSignal.timeout(15000) });
  if (!r.ok || !(r.headers.get('content-type') || '').includes('tiff')) return 0;
  const buf = await r.arrayBuffer();
  prog?.onBytes?.(buf.byteLength);
  const { fromArrayBuffer } = await import('https://cdn.jsdelivr.net/npm/geotiff@3.0.5/+esm');
  const tiff = await fromArrayBuffer(buf), img = await tiff.getImage(0);
  const [raw] = await img.readRasters();
  const rw = img.getWidth(), rh = img.getHeight(), nd = img.getGDALNoData();
  const [wx, wy] = img.getOrigin(), [rx, ry] = img.getResolution();
  const resX = Math.abs(rx), resY = Math.abs(ry);
  const data = new Float32Array(raw.length);
  for (let i = 0; i < raw.length; i++) {
    const v = raw[i];
    data[i] = Number.isFinite(v) && v !== nd && v > -500 && v < 9000 ? v : NaN;
  }
  const sampler = {
    sample(x, y) {
      const fx = (x - wx) / resX - 0.5, fy = (wy - y) / resY - 0.5;
      const i = Math.floor(fx), j = Math.floor(fy), tx = fx - i, ty = fy - j;
      if (i < -1 || j < -1 || i >= rw || j >= rh) return NaN;
      const at = (a, b) => { a = Math.min(rw - 1, Math.max(0, a)); b = Math.min(rh - 1, Math.max(0, b)); return data[b * rw + a]; };
      const v00 = at(i, j), v10 = at(i + 1, j), v01 = at(i, j + 1), v11 = at(i + 1, j + 1);
      if (v00 === v00 && v10 === v10 && v01 === v01 && v11 === v11)
        return (v00 * (1 - tx) + v10 * tx) * (1 - ty) + (v01 * (1 - tx) + v11 * tx) * ty;
      return at(Math.round(fx), Math.round(fy));
    },
  };
  const P = proj4(utmDef(f.zone), def);
  const xy = warpGrid(f, nx, ny, cell, (e, n) => P.forward([e, n]));
  return sampleInto(z, xy, [sampler], true);
}

export async function findSwissDSM(ll) {
  const json = await stac(`${SWISS_STAC}?bbox=${ll.map(v => v.toFixed(6)).join(',')}&limit=16`);
  return (json.features || []).map(f => {
    const asset = Object.values(f.assets || {}).find(a => /\.tif$/i.test(a.href || ''));
    return asset ? { href: asset.href, epsg: 2056, date: String(f.properties?.datetime || f.id || '') } : null;
  }).filter(Boolean).sort((a, b) => b.date.localeCompare(a.date));
}
export async function findNZDSM(ll) {
  const def = crsDef(2193);
  const corners = [[ll[0], ll[1]], [ll[2], ll[1]], [ll[2], ll[3]], [ll[0], ll[3]]].map(p => proj4('EPSG:4326', def, p));
  const xs = corners.map(p => p[0]), ys = corners.map(p => p[1]);
  const sheets = nzTopoSheets(Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys));
  if (!sheets.length) return [];
  const col = await stac(`${LINZ_DSM}/collection.json`);
  const avail = new Set((col.links || []).filter(l => l.rel === 'item' && /\.json$/i.test(l.href || '')).map(l => l.href.replace(/^\.\//, '').replace(/\.json$/i, '')));
  return sheets.filter(id => avail.has(id)).map(id => ({ href: `${LINZ_DSM}/${id}.tiff`, epsg: 2193 }));
}

// ---------- build ----------
// ---------- Mapterhorn terrain tiles ----------
// Open terrain tiles (Terrarium RGB in 512 px WebP, Web Mercator). In Canada, zoom 13 and up come from NRCan's
// HRDEM (the same lidar), about 10x smaller to download than the COGs. Zoom 12 and below is Copernicus 30 m.
export const MAPTERHORN = 'https://tiles.mapterhorn.com';
const mtCache = new RequestCache(48);
const GSI_BY_ID = Object.fromEntries(GSI_LAYERS.map(l => [l.id, l]));
async function elevationTile(z, x, y, prog, provider='mt') {
  const path = `${z}/${x}/${y}`;
  const gsi=GSI_BY_ID[provider], aws=provider==='aws';
  const key = gsi ? provider+'/'+path : aws ? 'aws/'+path : path;
  if (!mtCache.has(key)) mtCache.set(key, (async () => {
    const url = gsi ? `https://cyberjapandata.gsi.go.jp/xyz/${gsi.path}/${path}.png` : aws ? `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${path}.png` : `${MAPTERHORN}/${path}.webp`;
    const r = await fetch(url,{signal:AbortSignal.timeout(12000)});
    if (!r.ok) return null;
    const blob = await r.blob(); prog?.onBytes?.(blob.size);
    const bmp = await createImageBitmap(blob, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
    if(bmp.width!==(provider==='mt'?512:256) || bmp.height!==bmp.width) { bmp.close(); return null; }
    const c = new OffscreenCanvas(bmp.width, bmp.height).getContext('2d', { willReadFrequently: true });
    c.drawImage(bmp, 0, 0);
    const size=bmp.width;
    bmp.close();
    const d = c.getImageData(0, 0, size, size).data, out = new Float32Array(size * size);
    for (let i = 0; i < out.length; i++) out[i] = gsi ? gsiHeight(d[4*i],d[4*i+1],d[4*i+2]) : d[4 * i] * 256 + d[4 * i + 1] + d[4 * i + 2] / 256 - 32768;
    return { z: out, w: size };
  })().catch(() => null));
  return mtCache.get(key);
}
// Finest GSI Japan elevation layer covering the site centre within the tile budget:
// DEM1A (1 m airborne lidar, z17) -> DEM5A (5 m airborne lidar, z15) -> DEM10B (10 m, z14).
async function probeGSI(f, maxTiles = 64) {
  if(!japan(f)) return null;
  for (const layer of GSI_LAYERS) {
    if (gsiTileSpan(f, layer.z) > maxTiles) continue;
    const n = 2 ** layer.z;
    const x = Math.floor((f.lon + 180) / 360 * n);
    const y = Math.floor((1 - Math.asinh(Math.tan(f.lat * Math.PI / 180)) / Math.PI) * n / 2);
    const tile = await elevationTile(layer.z, x, y, null, layer.id);
    if (tile?.z.some(Number.isFinite)) return layer;
  }
  return null;
}
// Zoom whose pixels are at least as fine as `cell` metres at this latitude (512 px tiles), up to maxZ.
export const mercRes = (lat, z) => 156543.034 * Math.cos(lat * Math.PI / 180) / 2 ** z / 2;
function mapterhornZoom(lat, cell, maxZ = 15) { let z = 10; while (z < maxZ && mercRes(lat, z) > cell * 1.05) z++; return z; }   // z15 is the finest in Canada
// Finest Mapterhorn zoom with a tile at this point: 12 (Copernicus 30 m, everywhere) up to 17 (national lidar, e.g. Switzerland).
const mtMax = new RequestCache(64);
export function mapterhornMaxZoom(lon, lat) {
  const key = `${lon.toFixed(2)},${lat.toFixed(2)}`;
  if (!mtMax.has(key)) mtMax.set(key, (async () => {
    const s = Math.sin(lat * Math.PI / 180);
    const has = z => { const n = 2 ** z; return elevationTile(z, Math.floor((lon + 180) / 360 * n), Math.floor((0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * n)); };
    // The middle zoom first, then the finer or the coarser ones together: two waits instead of up to six.
    const mid = await has(15), zooms = mid ? [17, 16] : [14, 13, 12], found = await Promise.all(zooms.map(has));
    return zooms.find((z, i) => found[i]) ?? (mid ? 15 : 0);
  })());
  const pending=mtMax.get(key);
  pending.then(z=>{ if(!z && mtMax.get(key)===pending) mtMax.delete(key); });
  return pending;
}

// Read Mapterhorn onto the grid cells (lon/lat per cell). Returns the number of cells filled, or -1 when the
// lidar zoom is not available here (then the caller uses NRCan's files).
// opts.maxZ: finest zoom to use (15 in Canada; mapterhornMaxZoom elsewhere); opts.zoom forces one (12: Copernicus 30 m).
async function readTerrainTiles(f, nx, ny, cell, z, prog, { maxZ = 15, zoom: forceZoom, provider='mt', allowPartial = false, onlyNaN = false, together = false } = {}) {
  const zoom = forceZoom ?? mapterhornZoom(f.lat, cell, maxZ);
  if (zoom < 13 && forceZoom == null) return { zoom, filled: -1 };
  const size=provider==='mt'?512:256, W=2 ** zoom * size;
  const lonlat = warpGrid(f, nx, ny, cell, (e, n) => {             // Web Mercator pixels of each cell centre
    const [lon, lat] = fromUTM(f.zone, e, n), s = Math.sin(lat * Math.PI / 180);
    return [(lon + 180) / 360 * W, (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * W];
  });
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (let k = 0; k < nx * ny; k++) { const px = lonlat[2 * k], py = lonlat[2 * k + 1]; if (px < x0) x0 = px; if (px > x1) x1 = px; if (py < y0) y0 = py; if (py > y1) y1 = py; }
  const tx0 = Math.floor((x0 - 1) / size), tx1 = Math.floor((x1 + 1) / size), ty0 = Math.floor((y0 - 1) / size), ty1 = Math.floor((y1 + 1) / size);
  if ((tx1-tx0+1)*(ty1-ty0+1)>64) return {zoom,filled:-1};
  // one tile first: if this zoom has no lidar tiles here, stop before fetching the rest (`together`: known to have lidar)
  if (!allowPartial && !together && !(await elevationTile(zoom, Math.floor((x0 + x1) / (2*size)), Math.floor((y0 + y1) / (2*size)), prog, provider))) return { zoom, filled: -1 };
  const tiles = new Map(), jobs = [];
  for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) jobs.push([tx,ty]);
  await mapLimited(jobs,12,async ([tx,ty])=>tiles.set(`${tx}/${ty}`,await elevationTile(zoom,tx,ty,prog,provider)));
  if (!allowPartial && [...tiles.values()].some(t => !t)) return { zoom, filled: -1 };   // a tile missing at this zoom: no lidar tiles here
  const at = (px, py) => { const tx = Math.floor(px / size), ty = Math.floor(py / size), t = tiles.get(`${tx}/${ty}`); return t ? t.z[(py - ty * size) * size + (px - tx * size)] : NaN; };
  let filled = 0;
  for (let k = 0; k < nx * ny; k++) {                               // bilinear on pixel centres
    if (onlyNaN && z[k] === z[k]) continue;
    const fx = lonlat[2 * k] - 0.5, fy = lonlat[2 * k + 1] - 0.5, i = Math.floor(fx), j = Math.floor(fy), a = fx - i, b = fy - j;
    const v = (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b;
    if (v === v && v > -500) { z[k] = v; filled++; }
  }
  return { zoom, filled };
}

// Download progress shared by the reads of one build: "3.4 of 9.8 MB".
function progress(report) {
  let total = 0, got = 0, last = 0;
  const say = () => { const now = performance.now(); if (now - last < 150 && got < total) return; last = now;
    report(total ? `${(got / 1048576).toFixed(1)} of ${(total / 1048576).toFixed(1)} MB` : got ? `${(got / 1048576).toFixed(1)} MB` : 'from cache'); };
  return { onTotal: (todo) => { total += todo; say(); }, onBytes: n => { got += n; say(); } };
}

// A smooth map of grid cells to another plane, for every cell: a 33 × 33 control grid is projected exactly
// and the rest interpolated. Over 5 km the error is under 0.1 mm against projecting every cell, and it is
// about 20× faster (a 2048² grid: 80 ms instead of 1.8 s). fn(e, n) → [x, y] for a UTM point.
function warpGrid(f, nx, ny, cell, fn, C = 32) {
  const ctl = new Float64Array((C + 1) * (C + 1) * 2), out = new Float64Array(nx * ny * 2);
  const ex = (nx - 1) * cell, ey = (ny - 1) * cell, e0 = f.xmin + cell / 2, n0 = f.ymax - cell / 2;
  for (let b = 0; b <= C; b++) for (let a = 0; a <= C; a++) {
    const [x, y] = fn(e0 + a / C * ex, n0 - b / C * ey), k = 2 * (b * (C + 1) + a); ctl[k] = x; ctl[k + 1] = y;
  }
  for (let j = 0; j < ny; j++) {
    const fy = ny > 1 ? j / (ny - 1) * C : 0, b = Math.min(C - 1, Math.floor(fy)), ty = fy - b;
    for (let i = 0; i < nx; i++) {
      const fx = nx > 1 ? i / (nx - 1) * C : 0, a = Math.min(C - 1, Math.floor(fx)), tx = fx - a;
      const k0 = 2 * (b * (C + 1) + a), k1 = k0 + 2 * (C + 1), o = 2 * (j * nx + i);
      out[o] = (ctl[k0] * (1 - tx) + ctl[k0 + 2] * tx) * (1 - ty) + (ctl[k1] * (1 - tx) + ctl[k1 + 2] * tx) * ty;
      out[o + 1] = (ctl[k0 + 1] * (1 - tx) + ctl[k0 + 3] * tx) * (1 - ty) + (ctl[k1 + 1] * (1 - tx) + ctl[k1 + 3] * tx) * ty;
    }
  }
  return out;
}
// Grid cell centres projected to EPSG:3979, once per grid.
function cellCentres(f, nx, ny, cell) {
  const P = proj4(utmDef(f.zone), 'EPSG:3979');
  return warpGrid(f, nx, ny, cell, (e, n) => P.forward([e, n]));
}
const sampleInto = (out, xy, samplers, onlyNaN = false) => {
  let hit = 0;
  for (let k = 0; k < out.length; k++) {
    if (onlyNaN && !Number.isNaN(out[k])) continue;
    for (const s of samplers) { const v = s.sample(xy[2 * k], xy[2 * k + 1]); if (!Number.isNaN(v)) { out[k] = v; hit++; break; } }
  }
  return hit;
};

// Build a north-up UTM height grid (bare ground, DTM) for the frame. Lidar first, MRDEM-30 fills any gaps.
// onStep(id, state, detail) reports progress: ids 'find', 'read', 'fill', 'grid'.
// Pass `coverage` (from checkCoverage) to skip lidar where there is none, or to use the 2 m mosaic.
// Pass `cell` to force a coarser grid (the quick preview).
// source: 'nrcan' (NRCan COGs only), 'mapterhorn' (Mapterhorn tiles, cells of 2 m and up), or 'fast' (default):
// for cells of 2 m and up, Mapterhorn first (about 10× smaller download, same HRDEM lidar, RMS 0.10 m against
// the COGs at Cheecham); NRCan's files start too if Mapterhorn has not finished within HEDGE_MS, and the first
// complete answer wins. Cells under 2 m always read NRCan's files.
const HEDGE_MS = 500, GAP_WAIT_MS = 10000;
// Quick regional mosaic. No catalogue queries, point clouds or full-resolution city tiles.
export async function overviewGrid(f,{maxCells=1024,preview=false,onStep=()=>{}}={}) {
  const start=performance.now(), {nx,ny,cell,zoom}=regionPlan(f,maxCells,preview);
  const z=new Float32Array(nx*ny);
  onStep('find','done',preview?'Overview':'Regional terrain');
  onStep('read','run');
  const prog=progress(d=>onStep('read','run',d));
  const low=Math.min(12,zoom);
  const sources=preview ? [[zoom,'mt']] : [
    ...(zoom>12?[[zoom,'mt']]:[]),[low,'mt'],[low-1,'mt'],[low,'aws']
  ];
  for(const [level,provider] of sources) {
    z.fill(NaN);
    const r=await readTerrainTiles(f,nx,ny,cell,z,prog,{zoom:level,provider}).catch(()=>null);
    if(!(r?.filled>0)) continue;
    let zmin=Infinity,zmax=-Infinity;
    for(let i=0;i<z.length;i++) {
      if(f.shape==='circle' && !inFrame(f,f.xmin+(i%nx+.5)*cell,f.ymax-(Math.floor(i/nx)+.5)*cell)) z[i]=NaN;
      if(Number.isFinite(z[i])) { zmin=Math.min(zmin,z[i]); zmax=Math.max(zmax,z[i]); }
    }
    if(!Number.isFinite(zmin)) continue;
    const source=provider==='aws'?'Mapzen Terrain Tiles · coarse estimate':level>12?'Mapterhorn regional terrain':'Copernicus GLO-30 via Mapterhorn';
    onStep('read','done',source);
    onStep('fill','done','Regional grid');
    onStep('grid','done',nx+' × '+ny);
    return {z,nx,ny,cell,zmin,zmax,zone:f.zone,x0:f.xmin,y0:f.ymax,frame:f,projects:[],tiles:[],usTiles:[],
      lidarShare:0,source,via:'Zoom '+level,ms:performance.now()-start};
  }
  throw Error('Regional terrain is unavailable. Try again or choose a smaller frame.');
}

export async function buildGrid(f, { maxCells = 1024, onStep = () => {}, signal, coverage, cell: forceCell, source = 'fast', onLayout, preview = false } = {}) {
  if(regional(f)) return overviewGrid(f,{maxCells,onStep});
  const t0 = performance.now();
  const step = (id, state, detail) => onStep(id, state, detail);
  const { ll } = frameBounds(f);

  step('find', 'run');
  let collection = coverage?.level === '2m' ? 'hrdem-mosaic-2m' : 'hrdem-mosaic-1m';
  const ca = nearCanada(f);
  let tiles = [];
  if (ca && !['30m', 'mt', 'sat'].includes(coverage?.level)) {
    if (!coverage) {
      const [t1, t2] = await Promise.all([findTiles('hrdem-mosaic-1m', ll), findTiles('hrdem-mosaic-2m', ll)]);
      if (t1.length) { collection = 'hrdem-mosaic-1m'; tiles = t1; }
      else { collection = 'hrdem-mosaic-2m'; tiles = t2; }
    } else {
      tiles = await findTiles(collection, ll);
    }
  }
  // United States: USGS 3DEP 1 m lidar.
  const usTiles = !tiles.length && inUS(f) && coverage?.level !== '30m' ? await usTilesSoon(f, ll, coverage?.level === 'mt' ? 0 : US_WAIT) : [];   // 'mt': the check already waited
  // British Columbia: LidarBC fills what HRDEM does not (all of the frame where HRDEM has nothing).
  const bcTiles = inBC(f) && BC_PROXY && coverage?.level !== '30m' && coverage?.level !== 'sat' && (!tiles.length || coverage?.level === 'bc' || !(coverage?.lidarShare >= 0.95))
    ? await findBcLidarTiles(ll).catch(() => []) : [];
  // No NRCan or USGS lidar: Mapterhorn's national lidar and Japan GSI airborne lidar (DEM1A 1 m / DEM5A 5 m),
  // else 30 m: MRDEM in Canada, GSI DEM10B in Japan, Copernicus GLO-30 elsewhere.
  const [mtZ, gsi] = tiles.length || usTiles.length || bcTiles.length || coverage?.level === 'sat' ? [0, null] : await Promise.all([
    mapterhornMaxZoom(f.lon, f.lat).catch(() => 0),
    japan(f) ? probeGSI(f).catch(() => null) : Promise.resolve(null),
  ]);
  const mtRes = mtZ >= 13 ? mercRes(f.lat, mtZ) : 0;
  const noLidar = !tiles.length && !usTiles.length && !bcTiles.length && !mtRes && !gsi && coverage?.level !== 'sat';
  const gem15 = noLidar && gemFirst(f) && (coverage?.gem ?? await gemHere(f));
  const useGSILidar = !!(gsi?.lidar && (!mtRes || gsi.res < mtRes * 0.9));
  const native = coverage?.level === 'sat' ? 2 : tiles.length ? (collection.endsWith('1m') ? 1 : 2) : usTiles.length ? 1 : bcTiles.length ? Math.max(1, Math.round(bcTiles[0].res)) : useGSILidar ? gsi.res : mtRes ? [1, 2, 4, 8, 16].find(c => c >= mtRes * 0.95) || 16 : gsi ? 10 : gem15 ? GEM_CELL : 30;
  // Cells snap to the files' own levels (native, 2×, 4× …), so each cell is read straight from an overview
  // without resampling, and a big site reads a coarser level instead of 4× the data.
  let cell = forceCell;
  if (cell == null) { cell = native; while (Math.max(f.width, f.height) / cell > maxCells * 1.02) cell *= 2; }
  const nx = Math.round(f.width / cell), ny = Math.round(f.height / cell);
  step('find', 'done', coverage?.level === 'sat' ? 'Satellite surface (2 m)' : tiles.length ? `${tiles.length} lidar tile${tiles.length > 1 ? 's' : ''} (${native} m)` : usTiles.length ? `${usTiles.length} USGS lidar tile${usTiles.length > 1 ? 's' : ''} (1 m)` : bcTiles.length ? `${bcTiles.length} LidarBC tile${bcTiles.length > 1 ? 's' : ''} (${native} m)` : useGSILidar ? `${gsi.label} (airborne lidar)` : mtRes ? `Lidar from Mapterhorn (about ${mtRes.toFixed(1)} m)` : gsi ? 'Checking GSI Japan DEM10B' : gem15 ? 'No lidar here, using 15 m' : 'No lidar here, using 30 m');
  if (signal?.aborted) throw new DOMException('Cancelled', 'AbortError');

  const groundWarm = !!warmed?.ground && warmed.key === warmKey(f, tiles.map(t => t.href), warmed.cell);
  onLayout?.({nx,ny,cell,zone:f.zone,x0:f.xmin,y0:f.ymax,frame:f,tiles:tiles.map(t=>t.href)});
  const { lcc } = frameBounds(f, cell * 2);
  step('read', 'run');
  const prog = progress(d => step('read', 'run', d));
  const projectsP = ca && !preview ? findProjects(ll).catch(() => []) : Promise.resolve([]);
  const z = new Float32Array(nx * ny).fill(NaN);
  let lidarCells = 0, via = tiles.length ? 'NRCan COG' : '', mt = null;
  // NRCan's COGs by default (1 m, our own tile cache). Mapterhorn (the same HRDEM, resampled to 2 m-class web tiles;
  // RMS 0.10 m against NRCan at Cheecham) on request, or as a backup when the COGs fail.
  // Lazy EPSG:3979 projection grid: skipped entirely when fast Mapterhorn tiles fill the model.
  let _xy = null;
  const getXY = () => _xy ??= cellCentres(f, nx, ny, cell);
  if (tiles.length && source === 'mapterhorn' && cell >= 2) {
    mt = await readTerrainTiles(f, nx, ny, cell, z, prog).catch(() => ({ filled: -1 }));
    if (mt.filled > nx * ny * 0.9) { lidarCells = mt.filled; via = `Mapterhorn z${mt.zoom}`; } else z.fill(NaN);
  } else if (tiles.length && source === 'fast' && cell >= 2) {
    // Hedged read: Mapterhorn now, NRCan after HEDGE_MS (or at once if Mapterhorn fails); first full grid wins.
    const zm = new Float32Array(nx * ny).fill(NaN), zn = new Float32Array(nx * ny).fill(NaN);
    let startNr, nrP = null; const nrStop = new AbortController();
    const nrGo = new Promise(r => startNr = r);
    const mtP = readTerrainTiles(f, nx, ny, cell, zm, prog, { together: true }).catch(() => ({ filled: -1 }))
      .then(r => { if (r.filled > nx * ny * 0.9) return { z: zm, filled: r.filled, via: `Mapterhorn z${r.zoom}` }; startNr(); throw new Error('Mapterhorn incomplete'); });
    const timer = setTimeout(startNr, groundWarm ? 0 : HEDGE_MS);     // already on its way: use it
    nrP = nrGo.then(async () => {
      const lidar = (await Promise.all(tiles.map(t => readWindow(t.href, lcc, cell, { ...prog, signal: nrStop.signal })))).filter(Boolean);
      return { z: zn, filled: sampleInto(zn, getXY(), lidar), via: 'NRCan COG' };
    });
    const win = await Promise.any([mtP, nrP]).catch(() => null);
    clearTimeout(timer);
    if (win) { z.set(win.z); lidarCells = win.filled; via = win.via; }
    if (win?.z === zm) { nrStop.abort(); if (!preview) warmed?.groundStop?.abort(); }   // leave the line to the surface model
    // In BC, NRCan can win with gaps that LidarBC would fill: one small file at a time through the proxy, which took over
    // three minutes at Kelowna. Mapterhorn is already on its way and usually whole, so give it a moment to fill them first.
    if (win?.z === zn && bcTiles.length && z.some(v => v !== v)) {
      let wait; const whole = await Promise.race([mtP.catch(() => null), new Promise(r => { wait = setTimeout(r, GAP_WAIT_MS, null); })]);
      clearTimeout(wait);
      if (whole) { let n = 0; for (let k = 0; k < z.length; k++) if (z[k] !== z[k] && zm[k] === zm[k]) { z[k] = zm[k]; n++; } lidarCells += n; if (n) via += ` + ${whole.via}`; }
    }
  }
  if (!lidarCells && tiles.length) {
    try {
      const lidar = (await Promise.all(tiles.map(t => readWindow(t.href, lcc, cell, prog)))).filter(Boolean);
      lidarCells = sampleInto(z, getXY(), lidar);
    } catch (err) {
      mt = await readTerrainTiles(f, nx, ny, cell, z, prog).catch(() => ({ filled: -1 }));
      if (mt.filled > 0) { lidarCells = mt.filled; via = `Mapterhorn z${mt.zoom} (NRCan files failed)`; } else throw err;
    }
  }
  if (usTiles.length) {
    const r = await readProjected(usTiles.map(t => t.href), f, nx, ny, cell, z, prog);
    lidarCells = r.filled; via = 'USGS 3DEP COG';
  }
  let bcCells = 0; const hrCells = tiles.length ? lidarCells : 0;    // HRDEM's own share, before LidarBC
  if (bcTiles.length && z.some(v => v !== v)) {                    // LidarBC into the cells HRDEM left empty
    const r = await readProjected(bcTiles.map(t => ({ href: t.href, epsg: t.epsg })), f, nx, ny, cell, z, prog).catch(() => ({ filled: 0 }));
    if (r.filled) { bcCells = r.filled; lidarCells += r.filled; via = via && hrCells ? `${via} + LidarBC (proxy)` : 'LidarBC via proxy'; }
  }
  let gsiLidar = null;
  if (useGSILidar) {
    for (const layer of GSI_LAYERS.filter(l => l.lidar && l.z <= gsi.z)) {
      if (!z.some(Number.isNaN)) break;
      const r = await readTerrainTiles(f, nx, ny, cell, z, prog, { zoom: layer.z, provider: layer.id, allowPartial: true, onlyNaN: true }).catch(() => ({ filled: -1 }));
      if (r.filled > 0) {
        lidarCells += r.filled;
        if (!gsiLidar) { gsiLidar = layer; via = layer.via; }
      }
    }
  }
  if (!tiles.length && !lidarCells && mtRes) {
    mt = await readTerrainTiles(f, nx, ny, cell, z, prog, { maxZ: mtZ }).catch(() => ({ filled: -1 }));
    if (mt.filled > 0) { lidarCells = mt.filled; via = `Mapterhorn z${mt.zoom}`; }
  }
  // Northern Canada: satellite surface where lidar is missing (or covers next to nothing).
  let satCells = 0;
  if (ca && inNorth(f) && lidarCells < z.length * SAT_BELOW) {
    const sat = await findTiles(ARCTIC, ll, 'dsm').catch(() => []);
    const wins = (await Promise.all(sat.map(t => readWindow(t.href, lcc, cell, prog).catch(() => null)))).filter(Boolean);
    satCells = sampleInto(z, getXY(), wins, true);
    if (satCells) via = lidarCells ? `${via} + satellite` : 'NRCan COG (satellite)';
  }
  // Build was pressed before the lidar check, and the lidar files nearby hold nothing for this site: cells as fine as lidar would
  // promise detail that is not there, so start again at the size of the ground that is.
  if (!coverage && forceCell == null && !preview && (tiles.length || bcTiles.length) && !lidarCells && !satCells && !usTiles.length) return buildGrid(f, { maxCells, onStep, signal, source, onLayout, coverage: { level: '30m', gem: gemFirst(f) && await gemHere(f), lidarShare: 0 } });
  step('read', 'done', satCells || tiles.length || usTiles.length || bcTiles.length || lidarCells ? `${nx} × ${ny} cells at ${cell} m · ${via}` : 'skipped');
  step('fill', 'run');
  let fill30 = null;
  if(japan(f) && z.some(Number.isNaN) && (gsi || mtRes)) {
    const r=await readTerrainTiles(f,nx,ny,cell,z,prog,{zoom:14,provider:'gsi',allowPartial:true,onlyNaN:true}).catch(()=>null);
    if(r?.filled>0) fill30='GSI Japan DEM10B · 10 m';
  }
  let gemCells = 0;
  const google = async () => {
    const gz = new Float32Array(z.length).fill(NaN), r = await readProjected(gemFiles(ll), f, nx, ny, cell, gz, prog).catch(() => ({ filled: 0 }));
    if (r.filled) { const n = joinIn(z, gz, nx, ny, cell, { ease: !satCells, datum: true }).filled; if (n) { gemCells += n; fill30 = fill30 ? `${fill30} + ${GEM_NAME}` : GEM_NAME; } }
  };
  let holes = 0; for (let k = 0; k < z.length; k++) if (z[k] !== z[k]) holes++;
  if (gemFirst(f) && holes > z.length * .005) await google();     // a few holes in lidar are water, which Google leaves blank too
  if (z.some(Number.isNaN)) {
    const mr = nearCanada(f) ? await readWindow(MRDEM_DTM, frameBounds(f, 90).lcc, 30).catch(() => null) : null;
    const mz = mr && new Float32Array(z.length).fill(NaN);
    if (mr && sampleInto(mz, getXY(), [mr]) && joinIn(z, mz, nx, ny, cell, { ease: !satCells }).filled) fill30 = fill30 ? `${fill30} + MRDEM-30` : 'MRDEM-30';
    if (inUS(f) && z.some(v => v !== v)) {                          // United States: USGS 10 m, bare ground
      const t10 = await tnm(US_10M, ll, 8).catch(() => []);
      const r = await readProjected(t10.map(t => t.downloadURL), f, nx, ny, cell, z, prog);
      if (r.filled) fill30 = fill30 ? `${fill30} + USGS 10 m` : 'USGS 10 m';
    }
    if (!gemFirst(f) && z.some(v => v !== v)) await google();
    if (z.some(v => v !== v)) {                                     // outside Canada (or MRDEM missing): Copernicus 30 m
      const zc = new Float32Array(z.length).fill(NaN);
      const r = await readTerrainTiles(f, nx, ny, cell, zc, prog, { zoom: 12 }).catch(() => ({ filled: 0 }));
      if (r.filled > 0) { joinIn(z, zc, nx, ny, cell, { ease: !satCells }); fill30 = fill30 ? `${fill30} + Copernicus 30 m` : 'Copernicus 30 m'; }
    }
  }
  // Last-resort global terrain only. Never mix Mapzen heights into a partial survey.
  if (!z.some(Number.isFinite)) {
    const result=await readTerrainTiles(f,nx,ny,cell,z,prog,{zoom:12,provider:'aws'}).catch(()=>null);
    if (!(result?.filled > 0)) throw Error('No elevation data available. Try again or choose another site.');
    fill30='Mapzen Terrain Tiles · coarse estimate';
  }
  step('fill', 'done', lidarCells + satCells === z.length ? 'No gaps' : `${Math.round(100 * (1 - (lidarCells + satCells) / z.length))}% filled from ${fill30 || '30 m'}`);

  step('grid', 'run');
  if (f.shape === 'circle') for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++)
    if (!inFrame(f, f.xmin + (i + 0.5) * cell, f.ymax - (j + 0.5) * cell)) z[j * nx + i] = NaN;
  let zmin = Infinity, zmax = -Infinity;
  for (const v of z) if (!Number.isNaN(v)) { if (v < zmin) zmin = v; if (v > zmax) zmax = v; }
  if (!Number.isFinite(zmin)) throw Error('No elevation data inside this site frame.');
  step('grid', 'done', `${zmin.toFixed(1)}–${zmax.toFixed(1)} m`);

  const projects = usTiles.length ? [...usTiles.reduce((m, t) => { const p = m.get(t.project) || { id: t.project, name: t.name, date: t.date, year: t.year, hrefs: [] }; p.hrefs.push(t.href); return m.set(t.project, p); }, new Map()).values()] : satCells && !lidarCells ? [] : await projectsP;
  return { z, xy: _xy, projects, nx, ny, cell, zone: f.zone, x0: f.xmin, y0: f.ymax, zmin, zmax, frame: f,
    tiles: tiles.map(t => t.href), lidarShare: lidarCells / z.length, satShare: satCells / z.length, gemShare: gemCells / z.length,
    usTiles: usTiles.map(t => t.href), bcTiles: bcCells ? bcTiles.map(t => t.href) : [],
    source: satCells && !lidarCells ? SAT_SOURCE : hrCells && bcCells ? `HRDEM ${native} m + LidarBC` : bcCells ? 'LidarBC 1 m' : tiles.length ? `HRDEM ${native} m` : usTiles.length && lidarCells ? `USGS 3DEP ${native} m` : gsiLidar ? gsiLidar.label : mtRes && lidarCells ? `Lidar ${native} m (Mapterhorn)` : fill30 || '30 m', via: via || fill30 || '', ms: performance.now() - t0 };
}

// Extra layers on the same grid, read after the model is on screen.
//   buildSurface — lidar surface model (ground plus buildings and trees), for building and tree heights.
//     `cell` sets the level read: 2 m by default (a quarter of the 1 m download; crowns and roofs still show),
//     or the grid's own cell for full detail. Sampled onto the grid's cells either way.
//     Supports Canada (NRCan HRDEM), Switzerland (swisstopo swissSURFACE3D) and New Zealand (LINZ 1 m DSM).
//   buildZ30 — the 30 m national model (MRDEM-30), for the before / after comparison.
export async function surfaceWindows(g,cell,onStep=()=>{},signal) {
  const {lcc}=frameBounds(g.frame,cell*2);
  const prog={...progress(d=>onStep('surface','run',d)),priority:'low',signal};   // the ground comes first
  const reads=g.tiles.map(h=>readWindow(h.replace(/-dtm\.tif$/, '-dsm.tif'),lcc,cell,prog).catch(()=>null));
  return (await Promise.all(reads)).filter(Boolean);
}

// Start reading the lidar surface model while terrain downloads (NRCan COG windows or global open DSMs).
export function prefetchSurface(layout, cell, onStep = () => {}) {
  if (layout.tiles?.length)
  {
    const read = () => surfaceWindows(layout, cell, onStep).catch(() => []);
    const ready = warmed?.key === warmKey(layout.frame, layout.tiles, cell) ? warmed.surface : null;
    if (ready) warmed = { key: '', stop: warmed.groundStop, groundStop: warmed.groundStop };   // handed over: the next frame no longer stops it
    return { kind: 'windows', p: ready ? ready.then(w => w.length ? w : read()) : read() };
  }
  if (!dsmCandidates(layout.frame).length) return null;
  const job = { ...layout };
  return {
    kind: 'dsm',
    p: buildSurface(job, { cell, onStep })
      .then(dsm => dsm ? { dsm, provider: job.surfaceProvider || '' } : null)
      .catch(() => null),
  };
}

export async function buildSurface(g, { cell = Math.max(g.cell, 2), onStep = () => {}, windows, prefetched } = {}) {
  const len = g.z ? g.z.length : g.nx * g.ny;
  if (prefetched?.kind === 'dsm') {
    const res = await prefetched.p;
    if (res?.dsm && res.dsm.length === len) {
      if (g.z) for (let k = 0; k < len; k++) if (Number.isNaN(g.z[k])) res.dsm[k] = NaN;
      g.surfaceProvider = res.provider;
      return res.dsm;
    }
  }
  if (g.tiles?.length) {
    const xy=g.xy || (g.xy=cellCentres(g.frame,g.nx,g.ny,g.cell));
    const s=await (windows ?? (prefetched?.kind === 'windows' ? prefetched.p : null) ?? surfaceWindows(g,cell,onStep));
    if (!s.length) return null;
    const dsm = new Float32Array(len).fill(NaN); sampleInto(dsm, xy, s);
    if (g.z) for (let k = 0; k < len; k++) if (Number.isNaN(g.z[k])) dsm[k] = NaN;
    g.surfaceProvider = 'NRCan HRDEM';
    return dsm;
  }
  const cands = dsmCandidates(g.frame);
  if (!cands.length) return null;
  const { ll } = frameBounds(g.frame, cell * 2);
  const dsm = new Float32Array(len).fill(NaN), prog = progress(d => onStep('surface', 'run', d));
  let totalFilled = 0, usedLabel = '';
  for (const kind of cands) {
    let filled = 0;
    if (kind === 'ch' || kind === 'nz') {
      const dsmTiles = await (kind === 'ch' ? findSwissDSM(ll) : findNZDSM(ll)).catch(() => []);
      if (dsmTiles.length) {
        const r = await readProjected(dsmTiles.map(t => t.href), g.frame, g.nx, g.ny, g.cell, dsm, prog, { readCell: cell, defaultEpsg: dsmTiles[0].epsg }).catch(() => ({ filled: 0 }));
        filled = r.filled;
      }
    } else if (kind === 'nl') {
      filled = await readCoverageGeoTiff('nl', 28992, g.frame, g.nx, g.ny, g.cell, cell, dsm, prog).catch(() => 0);
    } else if (kind === 'be') {
      filled = await readCoverageGeoTiff('be', 31370, g.frame, g.nx, g.ny, g.cell, cell, dsm, prog).catch(() => 0);
    } else if (kind === 'de_nrw') {
      filled = await readCoverageGeoTiff('de_nrw', 25832, g.frame, g.nx, g.ny, g.cell, cell, dsm, prog).catch(() => 0);
    } else if (kind === 'de_ni') {
      filled = await readCoverageGeoTiff('de_ni', 25832, g.frame, g.nx, g.ny, g.cell, cell, dsm, prog).catch(() => 0);
    } else if (kind === 'cz') {
      filled = await readCoverageGeoTiff('cz', 3857, g.frame, g.nx, g.ny, g.cell, cell, dsm, prog).catch(() => 0);
      if (filled < len * 0.5) {
        const fb = await readCoverageGeoTiff('cz_1g', 3857, g.frame, g.nx, g.ny, g.cell, cell, dsm, prog).catch(() => 0);
        if (fb && !filled) usedLabel = 'ČÚZK DMP 1G';
        filled += fb;
      }
    } else if (kind === 'fr') {
      filled = await readCoverageGeoTiff('fr', 2154, g.frame, g.nx, g.ny, g.cell, cell, dsm, prog).catch(() => 0);
      if (filled < len * 0.5) {
        const fb = await readCoverageGeoTiff('fr_hi', 4326, g.frame, g.nx, g.ny, g.cell, cell, dsm, prog).catch(() => 0);
        if (fb && !filled) usedLabel = 'IGN RGE MNS';
        filled += fb;
      }
    } else if (kind === 'no') {
      filled = await readCoverageGeoTiff('no', 25833, g.frame, g.nx, g.ny, g.cell, cell, dsm, prog).catch(() => 0);
    }
    if (filled > 0) {
      totalFilled += filled;
      if (!usedLabel) usedLabel = DSM_LABELS[kind];
      if (totalFilled >= len * 0.85) break;
    }
  }
  if (!totalFilled) return null;
  if (g.z) for (let k = 0; k < len; k++) if (Number.isNaN(g.z[k])) dsm[k] = NaN;
  g.surfaceProvider = usedLabel;
  return dsm;
}
export async function buildZ30(g) {
  const f = g.frame, xy = g.xy || (g.xy = cellCentres(f, g.nx, g.ny, g.cell));
  const mr = nearCanada(f) ? await readWindow(MRDEM_DTM, frameBounds(f, 90).lcc, 30).catch(() => null) : null;
  const z30 = new Float32Array(g.z.length).fill(NaN);
  if (mr) sampleInto(z30, xy, [mr]);
  if (inUS(f) && z30.some(v => v !== v)) {                          // United States: USGS 1 arc-second, bare ground
    const t30 = await tnm(US_30M, frameBounds(f).ll, 4).catch(() => []);
    await readProjected(t30.map(t => t.downloadURL), f, g.nx, g.ny, g.cell, z30, null);
  }
  if (z30.some(v => v !== v)) {                                     // elsewhere: Copernicus GLO-30 via Mapterhorn zoom 12
    const zc = new Float32Array(g.z.length).fill(NaN);
    const r = await readTerrainTiles(f, g.nx, g.ny, g.cell, zc, null, { zoom: 12 }).catch(() => ({ filled: 0 }));
    if (r.filled > 0) for (let k = 0; k < z30.length; k++) if (z30[k] !== z30[k]) z30[k] = zc[k];
  }
  if (!z30.some(v => v === v)) return null;
  for (let k = 0; k < g.z.length; k++) if (Number.isNaN(g.z[k])) z30[k] = NaN;
  return z30;
}
// One lidar survey (its own DTM files, newest mosaic aside) on the grid: for comparing two surveys. NaN where it has no data.
export async function buildSurvey(g, hrefs, { onStep = () => {} } = {}) {
  const z = new Float32Array(g.z.length).fill(NaN), prog = progress(d => onStep('survey', 'run', d));
  const r = await readProjected(hrefs, g.frame, g.nx, g.ny, g.cell, z, prog);
  for (let k = 0; k < z.length; k++) if (Number.isNaN(g.z[k])) z[k] = NaN;
  return r.filled ? z : null;
}
// Both, as before (Slope Walk and older callers). Surface at the grid's own cell.
export async function buildExtras(g, { onStep = () => {} } = {}) {
  const [dsm, z30] = await Promise.all([buildSurface(g, { cell: g.cell, onStep: (s, st, d) => onStep('extras', st, d) }), buildZ30(g)]);
  return { dsm, z30 };
}

// ---------- analysis ----------
export {hillshade} from './terrain-mesh.js?v=5.62.1';

// Corners of the grid as [lon, lat] (top-left, top-right, bottom-right, bottom-left) for map image overlays.
export function gridCorners(g) {
  const x1 = g.x0 + g.nx * g.cell, y1 = g.y0 - g.ny * g.cell;
  return [[g.x0, g.y0], [x1, g.y0], [x1, y1], [g.x0, y1]].map(([e, n]) => fromUTM(g.zone, e, n));
}

export {meshArrays} from './terrain-mesh.js?v=5.62.1';

// Texture coordinates into a Web Mercator image (stitched XYZ tiles), for every grid vertex.
// Mosaic = { z, x0, y0, width, height } in tile pixels at zoom z. A 33 × 33 control grid is projected
// exactly and the rest interpolated: the UTM-to-Mercator warp is smooth over a few kilometres.
export function mercatorUV(g, m) {
  const C = 32, world = 256 * 2 ** m.z, ctl = new Float64Array((C + 1) * (C + 1) * 2);
  const gx = (g.nx - 1) * g.cell, gy = (g.ny - 1) * g.cell, e0 = g.x0 + g.cell / 2, n0 = g.y0 - g.cell / 2;
  for (let b = 0; b <= C; b++) for (let a = 0; a <= C; a++) {
    const [lon, lat] = fromUTM(g.zone, e0 + a / C * gx, n0 - b / C * gy), s = Math.sin(lat * Math.PI / 180);
    const px = (lon + 180) / 360 * world - m.x0, py = (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * world - m.y0;
    const k = (b * (C + 1) + a) * 2; ctl[k] = px / m.width; ctl[k + 1] = 1 - py / m.height;
  }
  const out = new Float32Array(g.nx * g.ny * 2);
  for (let j = 0; j < g.ny; j++) {
    const fy = g.ny > 1 ? j / (g.ny - 1) * C : 0, b = Math.min(C - 1, Math.floor(fy)), ty = fy - b;
    for (let i = 0; i < g.nx; i++) {
      const fx = g.nx > 1 ? i / (g.nx - 1) * C : 0, a = Math.min(C - 1, Math.floor(fx)), tx = fx - a;
      const k00 = (b * (C + 1) + a) * 2, k10 = k00 + 2, k01 = k00 + (C + 1) * 2, k11 = k01 + 2, o = (j * g.nx + i) * 2;
      for (let q = 0; q < 2; q++)
        out[o + q] = (ctl[k00 + q] * (1 - tx) + ctl[k10 + q] * tx) * (1 - ty) + (ctl[k01 + q] * (1 - tx) + ctl[k11 + q] * tx) * ty;
    }
  }
  return out;
}

// ---------- ponds ----------
// Lidar ground models flatten water to one level (hydro-flattening), so ponds, dugouts and lakes show as patches
// that are exactly flat and lower than their banks. Mask of those cells (1), with the count found.
// flatTol: largest step between neighbouring water cells. Hydro-flattened water is one value, so 1 cm is ample;
// 3 cm (v0.5.6 and before) also caught ground sloping under 3%. A patch must also span 5 cm or less in all.
export function findPonds(g, { minArea = 120, flatTol = 0.01, rim = 0.15, span = 0.05 } = {}) {
  const { z, nx, ny, cell } = g, N = nx * ny, flat = new Uint8Array(N), mask = new Uint8Array(N), seen = new Uint8Array(N);
  for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const k = j * nx + i, v = z[k]; if (v !== v) continue;
    if (Math.abs(z[k - 1] - v) <= flatTol && Math.abs(z[k + 1] - v) <= flatTol && Math.abs(z[k - nx] - v) <= flatTol && Math.abs(z[k + nx] - v) <= flatTol) flat[k] = 1;
  }
  const minCells = Math.ceil(minArea / (cell * cell)); let count = 0;
  for (let k0 = 0; k0 < N; k0++) {
    if (!flat[k0] || seen[k0]) continue;
    const stack = [k0], cells = []; seen[k0] = 1;
    while (stack.length) { const k = stack.pop(); cells.push(k);
      for (const d of [1, -1, nx, -nx]) { const n = k + d; if (n >= 0 && n < N && flat[n] && !seen[n] && Math.abs(z[n] - z[k0]) <= span) { seen[n] = 1; stack.push(n); } } }
    if (cells.length < minCells) continue;
    let lo = Infinity, hi = -Infinity; for (const k of cells) { if (z[k] < lo) lo = z[k]; if (z[k] > hi) hi = z[k]; }
    if (hi - lo > span) continue;
    // banks: cells just outside the patch should stand higher (water sits low)
    let level = 0; for (const k of cells) level += z[k]; level /= cells.length;
    let higher = 0, edge = 0;
    // step outward from the patch until the ground leaves the water level, then compare
    for (const k of cells) {
      const row = Math.floor(k / nx);
      for (const d of [1, -1, nx, -nx]) {
        const horiz = d === 1 || d === -1;
        const n1 = k + d; if (n1 < 0 || n1 >= N || (horiz && Math.floor(n1 / nx) !== row) || (seen[n1] && flat[n1])) continue;
        let n = n1, v = z[n], steps = 0;
        while (v === v && Math.abs(v - level) <= flatTol && steps < 4) { n += d; if (n < 0 || n >= N || (horiz && Math.floor(n / nx) !== row)) { v = NaN; break; } v = z[n]; steps++; }
        if (v !== v) continue; edge++; if (v > level + rim * 0.3) higher++;
      }
    }
    if (!edge || higher / edge < 0.75) continue;
    for (const k of cells) mask[k] = 1;
    // include the shoreline ring
    for (const k of cells) {
      const row = Math.floor(k / nx);
      for (const d of [1, -1, nx, -nx]) { const n = k + d; if (n >= 0 && n < N && (!(d === 1 || d === -1) || Math.floor(n / nx) === row) && !mask[n] && z[n] - level < rim) mask[n] = 1; }
    }
    count++;
  }
  return { mask, count };
}

// A bounded, optional Mapterhorn read at neighbourhood scale.
export async function cityElevation(p,lat) {
  const zoom=mapterhornZoom(lat,p.cell,15);
  if(zoom<14) return null;
  const z=new Float32Array(p.nx*p.ny).fill(NaN);
  const r=await readTerrainTiles({lat,zone:p.zone,xmin:p.x0,ymax:p.y0},p.nx,p.ny,p.cell,z,null,{zoom});
  return r.filled===z.length ? {z,zoom} : null;
}
