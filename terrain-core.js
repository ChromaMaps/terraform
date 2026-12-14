// Terraform terrain core — shared terrain engine for ChromaMaps tools (Terraform, Slope Walk).
// Turns a site frame (centre, size, shape) into a north-up UTM height grid from NRCan CanElevation data.
//
//   import * as TC from 'https://chromamaps.github.io/terraform/terrain-core.js';
//   const frame = TC.makeFrame({ lat: 56.7267, lon: -111.381, width: 2000, height: 2000, shape: 'rect' });
//   const cov = await TC.checkCoverage(frame);            // { level: '1m'|'2m'|'30m', lidarShare: 0..1 }
//   const grid = await TC.buildGrid(frame, { onStep });   // { z: Float32Array, nx, ny, cell, x0, y0, zone, ... }
//
// Data: Natural Resources Canada, CanElevation Series (HRDEM Mosaic, MRDEM-30), Open Government Licence – Canada.

import { fromUrl } from 'https://cdn.jsdelivr.net/npm/geotiff@2.1.3/+esm';
import proj4 from 'https://cdn.jsdelivr.net/npm/proj4@2.12.1/+esm';

export const VERSION = '0.1.2';
export const STAC = 'https://datacube.services.geo.ca/stac/api';
export const MRDEM_DTM = 'https://canelevation-dem.s3.ca-central-1.amazonaws.com/mrdem-30/mrdem-30-dtm.tif';
export const MIN_SIZE = 500, MAX_SIZE = 5000;

// Canada Atlas Lambert: the projection of every CanElevation COG (confirmed in Phase 0).
proj4.defs('EPSG:3979', '+proj=lcc +lat_0=49 +lon_0=-95 +lat_1=49 +lat_2=77 +x_0=0 +y_0=0 +ellps=GRS80 +towgs84=0,0,0,0,0,0,0 +units=m +no_defs');

export const utmZone = lon => Math.min(60, Math.max(1, Math.floor((lon + 180) / 6) + 1));
const utmDef = zone => `+proj=utm +zone=${zone} +datum=NAD83 +units=m +no_defs`;
export const toUTM = (zone, lon, lat) => proj4('EPSG:4326', utmDef(zone), [lon, lat]);
export const fromUTM = (zone, e, n) => proj4(utmDef(zone), 'EPSG:4326', [e, n]);

// ---------- frame ----------
// A frame is a north-up rectangle or circle in the UTM zone of its centre. All sizes in metres.
export function makeFrame({ lat, lon, width, height, shape = 'rect' }) {
  const clamp = v => Math.min(MAX_SIZE, Math.max(MIN_SIZE, Math.round(v)));
  width = clamp(width); height = shape === 'circle' ? width : clamp(height ?? width);
  const zone = utmZone(lon);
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
const tiffCache = new Map();          // href -> Promise<{ tiff, levels }>
async function openCog(href) {
  if (!tiffCache.has(href)) tiffCache.set(href, (async () => {
    const tiff = await fromUrl(href);
    const base = await tiff.getImage(0);
    const [ox, oy] = base.getOrigin();                                // top-left corner, EPSG:3979 metres
    const baseRes = base.getResolution()[0], baseW = base.getWidth();
    const count = await tiff.getImageCount();
    // Overviews halve the resolution at each level. Open a level only when it is needed:
    // parsing every level of a 500 km tile up front costs tens of seconds on a cold cache.
    const cache = new Map();
    const level = i => {
      if (!cache.has(i)) cache.set(i, (i ? tiff.getImage(i) : Promise.resolve(base)).then(img =>
        ({ img, res: baseRes * baseW / img.getWidth(), w: img.getWidth(), h: img.getHeight() })));
      return cache.get(i);
    };
    const pick = cell => { let i = 0; while (i + 1 < count && baseRes * 2 ** (i + 1) <= cell * 1.01) i++; return level(i); };
    return { tiff, pick, ox, oy, nodata: base.getGDALNoData(), epsg: (base.getGeoKeys() || {}).ProjectedCSTypeGeoKey };
  })().catch(err => { tiffCache.delete(href); throw err; }));
  return tiffCache.get(href);
}

// STAC search: HRDEM DTM COGs overlapping a lon/lat bbox, with each tile's thumbnail and EPSG:3979 bounds.
export async function findTiles(collection, ll) {
  const url = `${STAC}/search?collections=${collection}&bbox=${ll.map(v => v.toFixed(6)).join(',')}&limit=20`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Elevation catalogue answered HTTP ${res.status}`);
  const json = await res.json();
  return json.features.filter(f => f.assets && f.assets.dtm).map(f => {
    const t = f.properties['proj:transform'], sh = f.properties['proj:shape'];
    const bounds = t && sh ? [t[2], t[5] + t[4] * sh[0], t[2] + t[0] * sh[1], t[5]] : null;   // xmin, ymin, xmax, ymax
    return { id: f.id, href: f.assets.dtm.href, thumb: f.assets.thumbnail?.href, bounds };
  });
}

// Each tile ships a 600 px PNG where no-data is transparent (about 0.8 km a pixel on a 500 km tile).
// Reading it takes one request, against about 15 in a row to open the COG cold.
const thumbCache = new Map();
function thumbMask(tile) {
  if (!tile.thumb || !tile.bounds) return Promise.resolve(null);
  if (!thumbCache.has(tile.thumb)) thumbCache.set(tile.thumb, (async () => {
    const bmp = await createImageBitmap(await (await fetch(tile.thumb)).blob());
    const c = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(bmp.width, bmp.height) : Object.assign(document.createElement('canvas'), { width: bmp.width, height: bmp.height });
    const g = c.getContext('2d'); g.drawImage(bmp, 0, 0);
    const d = g.getImageData(0, 0, bmp.width, bmp.height).data, w = bmp.width, h = bmp.height;
    const [x0, y0, x1, y1] = tile.bounds;
    const px = (x, y) => [Math.floor((x - x0) / (x1 - x0) * w), Math.floor((y1 - y) / (y1 - y0) * h)];
    const on = (i, j) => i >= 0 && j >= 0 && i < w && j < h && d[(j * w + i) * 4 + 3] > 10;
    return {
      has: (x, y) => { const [i, j] = px(x, y); return on(i, j); },
      near: (x, y) => { const [i, j] = px(x, y); for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) if (on(i + a, j + b)) return true; return false; },
    };
  })().catch(err => { thumbCache.delete(tile.thumb); throw err; }));
  return thumbCache.get(tile.thumb);
}

// Read a window of a COG covering an EPSG:3979 box at about `cell` metres. Returns a sampler.
async function readWindow(href, box, cell) {
  const { pick, ox, oy, nodata } = await openCog(href);
  const lv = await pick(cell);                                       // coarsest level that is still fine enough
  const x0 = Math.max(0, Math.floor((box[0] - ox) / lv.res)), x1 = Math.min(lv.w, Math.ceil((box[2] - ox) / lv.res));
  const y0 = Math.max(0, Math.floor((oy - box[3]) / lv.res)), y1 = Math.min(lv.h, Math.ceil((oy - box[1]) / lv.res));
  if (x1 <= x0 || y1 <= y0) return null;
  const [data] = await lv.img.readRasters({ window: [x0, y0, x1, y1] });
  const w = x1 - x0, h = y1 - y0, res = lv.res, wx = ox + x0 * res, wy = oy - y0 * res;
  const ok = v => v !== nodata && v > -500 && v < 9000 && !Number.isNaN(v);
  return {
    res, w, h,
    // Bilinear sample at an EPSG:3979 point; NaN where there is no data.
    sample(x, y) {
      const fx = (x - wx) / res - 0.5, fy = (wy - y) / res - 0.5;
      const i = Math.floor(fx), j = Math.floor(fy), tx = fx - i, ty = fy - j;
      if (i < -1 || j < -1 || i >= w || j >= h) return NaN;
      const at = (a, b) => { a = Math.min(w - 1, Math.max(0, a)); b = Math.min(h - 1, Math.max(0, b)); const v = data[b * w + a]; return ok(v) ? v : NaN; };
      const v00 = at(i, j), v10 = at(i + 1, j), v01 = at(i, j + 1), v11 = at(i + 1, j + 1);
      if (!Number.isNaN(v00) && !Number.isNaN(v10) && !Number.isNaN(v01) && !Number.isNaN(v11))
        return (v00 * (1 - tx) + v10 * tx) * (1 - ty) + (v01 * (1 - tx) + v11 * tx) * ty;
      const near = at(Math.round(fx), Math.round(fy));               // edge of the data: nearest valid cell
      return near;
    },
  };
}

// ---------- coverage ----------
// Which data covers the frame. Answers in two passes:
//   1. tile thumbnails (fast, ~0.8 km pixels): enough to say "no lidar here" at once;
//   2. a coarse read of the COGs (exact; slow the first time a 500 km tile is opened, fast after).
// onQuick(result) is called after pass 1 when lidar looks present.
export async function checkCoverage(f, { signal, onQuick } = {}) {
  const { ll, lcc } = frameBounds(f);
  const N = 24, pts = [];
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const e = f.xmin + (i + 0.5) / N * f.width, n = f.ymin + (j + 0.5) / N * f.height;
    if (inFrame(f, e, n)) pts.push(proj4(utmDef(f.zone), 'EPSG:3979', [e, n]));
  }
  // The 2 m mosaic holds all lidar (1 m sources resampled), and its files are smaller: ask it first.
  const tiles2 = await findTiles('hrdem-mosaic-2m', ll);
  if (!tiles2.length) return { level: '30m', lidarShare: 0, tiles: 0 };
  const masks = (await Promise.all(tiles2.map(t => thumbMask(t).catch(() => null)))).filter(Boolean);
  if (masks.length === tiles2.length) {
    const near = pts.filter(([x, y]) => masks.some(m => m.near(x, y))).length;
    if (!near) return { level: '30m', lidarShare: 0, tiles: 0, quick: true };
    const has = pts.filter(([x, y]) => masks.some(m => m.has(x, y))).length;
    onQuick?.({ level: 'lidar', lidarShare: has / pts.length, quick: true });
  }
  if (signal?.aborted) return null;

  const cell = Math.max(f.width, f.height) / N;
  const share = async tiles => {
    if (!tiles.length) return 0;
    const samplers = (await Promise.all(tiles.map(t => readWindow(t.href, lcc, cell).catch(() => null)))).filter(Boolean);
    let hit = 0; for (const [x, y] of pts) if (samplers.some(s => !Number.isNaN(s.sample(x, y)))) hit++;
    return hit / pts.length;
  };
  const two = await share(tiles2);
  if (two < 0.02) return { level: '30m', lidarShare: 0, tiles: 0 };
  if (signal?.aborted) return null;
  const tiles1 = await findTiles('hrdem-mosaic-1m', ll);
  const one = await share(tiles1);
  if (one >= two - 0.02) return { level: '1m', lidarShare: one, tiles: tiles1.length };
  return { level: '2m', lidarShare: two, tiles: tiles2.length, oneShare: one };
}

// ---------- build ----------
// Build a north-up UTM height grid for the frame. Lidar first, MRDEM-30 fills any gaps.
// onStep(id, state, detail) reports progress: ids 'find', 'read', 'fill', 'grid'.
// Pass `coverage` (from checkCoverage) to skip lidar where there is none, or to use the 2 m mosaic.
export async function buildGrid(f, { maxCells = 1024, onStep = () => {}, signal, coverage } = {}) {
  const t0 = performance.now();
  const step = (id, state, detail) => onStep(id, state, detail);
  const { ll } = frameBounds(f);

  step('find', 'run');
  let collection = coverage?.level === '2m' ? 'hrdem-mosaic-2m' : 'hrdem-mosaic-1m';
  let tiles = coverage?.level === '30m' ? [] : await findTiles(collection, ll);
  if (!tiles.length && !coverage) { collection = 'hrdem-mosaic-2m'; tiles = await findTiles(collection, ll); }
  const native = tiles.length ? (collection.endsWith('1m') ? 1 : 2) : 30;
  const cell = Math.max(native, Math.ceil(Math.max(f.width, f.height) / maxCells * 4) / 4);   // 0.25 m steps
  const nx = Math.round(f.width / cell), ny = Math.round(f.height / cell);
  step('find', 'done', tiles.length ? `${tiles.length} lidar tile${tiles.length > 1 ? 's' : ''} (${native} m)` : 'No lidar here, using 30 m');
  if (signal?.aborted) throw new DOMException('Cancelled', 'AbortError');

  const { lcc } = frameBounds(f, cell * 2);
  step('read', 'run');
  const lidar = (await Promise.all(tiles.map(t => readWindow(t.href, lcc, cell)))).filter(Boolean);
  step('read', 'done', tiles.length ? `${nx} × ${ny} cells at ${cell} m` : 'skipped');

  // Project every grid cell centre to EPSG:3979 once.
  const z = new Float32Array(nx * ny).fill(NaN);
  const P = proj4(utmDef(f.zone), 'EPSG:3979');
  const xy = new Float64Array(nx * ny * 2);
  for (let j = 0; j < ny; j++) {
    const n = f.ymax - (j + 0.5) * cell;
    for (let i = 0; i < nx; i++) {
      const [x, y] = P.forward([f.xmin + (i + 0.5) * cell, n]);
      const k = j * nx + i; xy[2 * k] = x; xy[2 * k + 1] = y;
    }
  }
  let lidarCells = 0;
  for (let k = 0; k < z.length; k++) {
    for (const s of lidar) { const v = s.sample(xy[2 * k], xy[2 * k + 1]); if (!Number.isNaN(v)) { z[k] = v; lidarCells++; break; } }
  }

  let gaps = z.length - lidarCells;
  step('fill', 'run');
  if (gaps) {
    const mr = await readWindow(MRDEM_DTM, frameBounds(f, 90).lcc, 30);
    if (mr) for (let k = 0; k < z.length; k++) if (Number.isNaN(z[k])) { const v = mr.sample(xy[2 * k], xy[2 * k + 1]); if (!Number.isNaN(v)) { z[k] = v; gaps--; } }
  }
  step('fill', 'done', lidarCells === z.length ? 'No gaps' : `${Math.round(100 * (1 - lidarCells / z.length))}% filled from 30 m`);

  step('grid', 'run');
  if (f.shape === 'circle') for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++)
    if (!inFrame(f, f.xmin + (i + 0.5) * cell, f.ymax - (j + 0.5) * cell)) z[j * nx + i] = NaN;
  let zmin = Infinity, zmax = -Infinity;
  for (const v of z) if (!Number.isNaN(v)) { if (v < zmin) zmin = v; if (v > zmax) zmax = v; }
  step('grid', 'done', `${zmin.toFixed(1)}–${zmax.toFixed(1)} m`);

  return { z, nx, ny, cell, zone: f.zone, x0: f.xmin, y0: f.ymax, zmin, zmax, frame: f,
    lidarShare: lidarCells / z.length, source: tiles.length ? `HRDEM ${native} m` : 'MRDEM-30', ms: performance.now() - t0 };
}

// ---------- analysis ----------
// Horn hillshade, 0..1 (NaN outside data). Azimuth and altitude in degrees.
export function hillshade(g, { azimuth = 315, altitude = 45, exaggeration = 1 } = {}) {
  const { z, nx, ny, cell } = g, out = new Float32Array(nx * ny).fill(NaN);
  const az = (360 - azimuth + 90) * Math.PI / 180, alt = altitude * Math.PI / 180;
  const at = (i, j) => { i = Math.min(nx - 1, Math.max(0, i)); j = Math.min(ny - 1, Math.max(0, j)); return z[j * nx + i]; };
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const k = j * nx + i; if (Number.isNaN(z[k])) continue;
    const c = z[k], v = (a, b) => { const t = at(a, b); return Number.isNaN(t) ? c : t; };
    const a = v(i - 1, j - 1), b = v(i, j - 1), cc = v(i + 1, j - 1), d = v(i - 1, j), e = v(i + 1, j), ff = v(i - 1, j + 1), gg = v(i, j + 1), h = v(i + 1, j + 1);
    const dzdx = exaggeration * ((cc + 2 * e + h) - (a + 2 * d + ff)) / (8 * cell);
    const dzdy = exaggeration * ((ff + 2 * gg + h) - (a + 2 * b + cc)) / (8 * cell);
    const slope = Math.atan(Math.hypot(dzdx, dzdy)), aspect = Math.atan2(dzdy, -dzdx);
    out[k] = Math.max(0, Math.sin(alt) * Math.cos(slope) + Math.cos(alt) * Math.sin(slope) * Math.cos(az - aspect));
  }
  return out;
}

// Corners of the grid as [lon, lat] (top-left, top-right, bottom-right, bottom-left) for map image overlays.
export function gridCorners(g) {
  const x1 = g.x0 + g.nx * g.cell, y1 = g.y0 - g.ny * g.cell;
  return [[g.x0, g.y0], [x1, g.y0], [x1, y1], [g.x0, y1]].map(([e, n]) => fromUTM(g.zone, e, n));
}
