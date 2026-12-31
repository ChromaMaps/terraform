// Canadian Wetland Inventory v3A (10 m national COG in EPSG:3979).
// Classes: 1 = Bog, 2 = Fen, 3 = Swamp, 4 = Marsh, 5 = Water; 0 = not wetland, 15 = no data. From the colour table in the file and
// NRCan's legend (datacube.services.geo.ca/assets/legend/legend_wetlands_classification.png). The Pan-Arctic file's own table
// (pan_arctic_wetlands.tif.vat.dbf) has the same five, then 6 = snow and ice, 7 = upland; there 0 = no data.
import { Cog } from './cog-lite.js?v=5.63.2';
import { RequestCache } from './request-cache.js?v=5.63.2';
import { fromUTM, frameRing, nearCanada } from './terrain-core.js?v=5.63.2';
import proj4 from 'https://cdn.jsdelivr.net/npm/proj4@2.12.1/+esm';

const CWI_URL = 'https://datacube-prod-data-public.s3.ca-central-1.amazonaws.com/store/land/wetlands/wetland-inventory/canadian-wetland-inventory-v3a-classification.tif';
const PAWI_URL = 'https://datacube-prod-data-public.s3.ca-central-1.amazonaws.com/store/land/wetlands/arctic-sdi/pan_arctic_wetlands.tif';
const JRC_SEAS = 'https://storage.googleapis.com/global-surface-water/downloads2021/seasonality/seasonality_';

// JRC Global Surface Water 10°×10° tile tag (top-left corner in 10° steps, 50°S–80°N).
export function jrcTileTag(lon, lat) {
  const lon0 = Math.floor(lon / 10) * 10;
  const lat0 = Math.ceil(lat / 10) * 10;
  const ew = lon0 < 0 ? `${Math.abs(lon0)}W` : `${lon0}E`;
  const ns = lat0 < 0 ? `${Math.abs(lat0)}S` : `${lat0}N`;
  return `${ew}_${ns}`;
}

// All JRC 10° tile tags overlapping a [bx0, by0, bx1, by1] WGS84 bbox (1 tile normally, 2–4 across 10° seams).
export function jrcTilesForBbox(bx0, by0, bx1, by1) {
  const out = [];
  const x0 = Math.floor(bx0 / 10) * 10, x1 = Math.floor(bx1 / 10) * 10;
  const y0 = Math.ceil(by0 / 10) * 10, y1 = Math.ceil(by1 / 10) * 10;
  for (let lat0 = y1; lat0 >= y0; lat0 -= 10) {
    if (lat0 <= -50 || lat0 > 80) continue;
    for (let lon0 = x0; lon0 <= x1; lon0 += 10) {
      const ew = lon0 < 0 ? `${Math.abs(lon0)}W` : `${lon0}E`;
      const ns = lat0 < 0 ? `${Math.abs(lat0)}S` : `${lat0}N`;
      out.push({ tag: `${ew}_${ns}`, ox: lon0, oy: lat0 });
    }
  }
  return out;
}

// Register EPSG:3573 (WGS 84 / North Pole LAEA Canada) for Pan-Arctic Wetland Inventory fallback.
proj4.defs('EPSG:3573', '+proj=laea +lat_0=90 +lon_0=-100 +x_0=0 +y_0=0 +datum=WGS84 +units=m +no_defs');

export const WETLAND_CLASSES = {
  1: { name: 'Bog',           rgb: [186, 138, 72] },
  2: { name: 'Fen',           rgb: [110, 174, 102] },
  3: { name: 'Swamp',         rgb: [54, 126, 86] },
  4: { name: 'Marsh',         rgb: [72, 190, 162] },
  5: { name: 'Shallow water', rgb: [58, 152, 214] },
};

export const inWetlands = f => !!f && f.lat > -50 && f.lat < 80;

const cogs = new RequestCache(16);
function openWetCog(url) {
  let p = cogs.get(url);
  if (!p) {
    p = Cog.open(url).catch(err => { cogs.delete(url); throw err; });
    cogs.set(url, p);
  }
  return p;
}

// Nearest-neighbour categorical lookup (returns 1..5, 0 for mapped ground that is not wetland, NO_DATA where nothing is mapped).
export const NO_DATA = 255;
function sampleClass(data, w, h, wx, wy, res, x, y, nodata = 15) {
  const i = Math.floor((x - wx) / res), j = Math.floor((wy - y) / res);
  if (i < 0 || j < 0 || i >= w || j >= h) return NO_DATA;
  const v = data[j * w + i];
  return v === nodata ? NO_DATA : WETLAND_CLASSES[v] ? v : 0;
}

async function readWetlandSource(frame, url, crs, label, nodata, signal) {
  const cog = await openWetCog(url);
  const cell = Math.max(10, Math.ceil(Math.max(frame.width, frame.height) / 512 / 10) * 10);
  const l = cog.pick(cell);
  const ring = frameRing(frame, 8).map(p => proj4('EPSG:4326', crs, p));
  if (!ring.every(([x, y]) => Number.isFinite(x) && Number.isFinite(y))) return { source: label, crs, empty: true, reason: 'Outside projection bounds' };
  const pad = l.res * 2;
  const xs = ring.map(p => p[0]), ys = ring.map(p => p[1]);
  const bx0 = Math.min(...xs) - pad, bx1 = Math.max(...xs) + pad;
  const by0 = Math.min(...ys) - pad, by1 = Math.max(...ys) + pad;
  const x0 = Math.max(0, Math.floor((bx0 - cog.ox) / l.res));
  const x1 = Math.min(l.w, Math.ceil((bx1 - cog.ox) / l.res));
  const y0 = Math.max(0, Math.floor((cog.oy - by1) / l.res));
  const y1 = Math.min(l.h, Math.ceil((cog.oy - by0) / l.res));
  if (x1 <= x0 || y1 <= y0) return { source: label, crs, empty: true, reason: 'Outside wetland inventory mosaic' };
  const r = await cog.read(l, x0, y0, x1, y1, { signal });
  const wx = cog.ox + x0 * l.res, wy = cog.oy - y0 * l.res;
  const counts = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  let wetCount = 0;
  for (let k = 0; k < r.data.length; k++) {
    const v = r.data[k];
    if (counts[v] !== undefined) { counts[v]++; wetCount++; }
  }
  const sampleLonLat = (lon, lat) => {
    const [x, y] = proj4('EPSG:4326', crs, [lon, lat]);
    return Number.isFinite(x) && Number.isFinite(y) ? sampleClass(r.data, r.w, r.h, wx, wy, l.res, x, y, nodata) : NO_DATA;
  };
  return {
    source: label, crs, nodata, data: r.data, w: r.w, h: r.h, wx, wy, res: l.res,
    counts, wetCount, total: r.data.length,
    share: r.data.length ? wetCount / r.data.length : 0,
    empty: wetCount === 0,
    reason: wetCount === 0 ? `No mapped wetlands in this frame (${label})` : '',
    sampleLonLat,
  };
}

async function readJrcSeasonality(frame, signal) {
  const res = 0.00025;
  const ring = frameRing(frame, 8);
  const pad = res * 3;
  const xs = ring.map(p => p[0]), ys = ring.map(p => p[1]);
  const bx0 = Math.min(...xs) - pad, bx1 = Math.max(...xs) + pad;
  const by0 = Math.min(...ys) - pad, by1 = Math.max(...ys) + pad;
  const gx0 = Math.floor(bx0 / res), gx1 = Math.ceil(bx1 / res);
  const gy0 = Math.floor(-by1 / res), gy1 = Math.ceil(-by0 / res);
  const w = gx1 - gx0, h = gy1 - gy0;
  if (w <= 0 || h <= 0) return { source: 'JRC Surface Water (30 m)', crs: 'EPSG:4326', res: 30, empty: true, reason: 'Outside JRC tile bounds' };
  const wx = gx0 * res, wy = -gy0 * res;
  const raw = new Uint8Array(w * h).fill(255);
  const tiles = jrcTilesForBbox(bx0, by0, bx1, by1);
  await Promise.all(tiles.map(async t => {
    const cog = await openWetCog(`${JRC_SEAS}${t.tag}v1_4_2021.tif`).catch(() => null);
    if (!cog) return;
    const l = cog.levels[0];
    const tx0 = Math.max(0, Math.floor((bx0 - cog.ox) / l.res)), tx1 = Math.min(l.w, Math.ceil((bx1 - cog.ox) / l.res));
    const ty0 = Math.max(0, Math.floor((cog.oy - by1) / l.res)), ty1 = Math.min(l.h, Math.ceil((cog.oy - by0) / l.res));
    if (tx1 <= tx0 || ty1 <= ty0) return;
    const r = await cog.read(l, tx0, ty0, tx1, ty1, { signal }).catch(() => null);
    if (!r) return;
    const dx = Math.round((cog.ox + tx0 * l.res - wx) / res);
    const dy = Math.round((wy - (cog.oy - ty0 * l.res)) / res);
    for (let j = 0; j < r.h; j++) {
      const dj = dy + j; if (dj < 0 || dj >= h) continue;
      for (let i = 0; i < r.w; i++) {
        const di = dx + i; if (di < 0 || di >= w) continue;
        raw[dj * w + di] = r.data[j * r.w + i];
      }
    }
  }));
  const mapped = new Uint8Array(raw.length);
  const counts = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  let wetCount = 0;
  for (let k = 0; k < raw.length; k++) {
    const m = raw[k];
    if (m === 255) { mapped[k] = NO_DATA; continue; }
    if (m === 0) { mapped[k] = 0; continue; }
    const cls = m >= 10 ? 5 : m >= 6 ? 3 : 4; // 10–12 mo permanent water, 6–9 mo semi-permanent swamp/wetland, 1–5 mo seasonal marsh
    mapped[k] = cls; counts[cls]++; wetCount++;
  }
  const sampleLonLat = (lon, lat) => sampleClass(mapped, w, h, wx, wy, res, lon, lat, NO_DATA);
  return {
    source: 'JRC Surface Water Seasonality', crs: 'EPSG:4326', nodata: NO_DATA,
    data: mapped, w, h, wx, wy, res: 30,
    counts, wetCount, total: mapped.length,
    share: mapped.length ? wetCount / mapped.length : 0,
    empty: wetCount === 0,
    reason: wetCount === 0 ? 'No seasonal or permanent surface water mapped in this frame (JRC 30 m)' : '',
    sampleLonLat,
  };
}

export async function fetchWetlands(frame, { signal } = {}) {
  if (!inWetlands(frame)) return { empty: true, reason: 'Outside wetland inventory coverage' };
  if (!nearCanada(frame)) return readJrcSeasonality(frame, signal);
  const cwi = await readWetlandSource(frame, CWI_URL, 'EPSG:3979', 'CWI v3A', 15, signal);
  if (!cwi.empty) return cwi;
  if (frame.lat >= 58) {
    const pawi = await readWetlandSource(frame, PAWI_URL, 'EPSG:3573', 'Pan-Arctic Wetland Inventory', 0, signal);
    if (!pawi.empty) return pawi;
  }
  // US border sites (e.g. Seattle, Chicago, Boston) fall inside nearCanada's loose box — fall back to global JRC 30 m.
  if (frame.lat < 49.5) return readJrcSeasonality(frame, signal);
  return cwi;
}

export function sampleGridWetlands(g, wet, maxDim = 512) {
  const crs = wet.crs || 'EPSG:3979';
  const scale = Math.min(1, maxDim / Math.max(g.nx, g.ny));
  const cw = Math.max(2, Math.round(g.nx * scale)), ch = Math.max(2, Math.round(g.ny * scale));
  const S = 16, gx = new Float64Array((S + 1) * (S + 1)), gy = new Float64Array((S + 1) * (S + 1));
  const W = g.nx * g.cell, H = g.ny * g.cell;
  for (let j = 0; j <= S; j++) for (let i = 0; i <= S; i++) {
    const e = g.x0 + (i / S) * W, n = g.y0 - (j / S) * H;
    const [lon, lat] = fromUTM(g.zone, e, n);
    const [x, y] = crs === 'EPSG:4326' ? [lon, lat] : proj4('EPSG:4326', crs, [lon, lat]);
    gx[j * (S + 1) + i] = x; gy[j * (S + 1) + i] = y;
  }
  const cls = new Uint8Array(cw * ch);
  for (let py = 0; py < ch; py++) {
    const fy = ((py + 0.5) / ch) * S, j0 = Math.min(S - 1, Math.floor(fy)), ty = fy - j0;
    for (let px = 0; px < cw; px++) {
      const fx = ((px + 0.5) / cw) * S, i0 = Math.min(S - 1, Math.floor(fx)), tx = fx - i0;
      const k00 = j0 * (S + 1) + i0, k10 = k00 + 1, k01 = k00 + S + 1, k11 = k01 + 1;
      const x = (gx[k00] * (1 - tx) + gx[k10] * tx) * (1 - ty) + (gx[k01] * (1 - tx) + gx[k11] * tx) * ty;
      const y = (gy[k00] * (1 - tx) + gy[k10] * tx) * (1 - ty) + (gy[k01] * (1 - tx) + gy[k11] * tx) * ty;
      cls[py * cw + px] = sampleClass(wet.data, wet.w, wet.h, wet.wx, wet.wy, wet.res, x, y, wet.nodata);
    }
  }
  return { cw, ch, cls };
}

export function paintWetlands(hsCanvas, sampled, { opacity = 0.65, enabled = null } = {}) {
  const { cw, ch, cls } = sampled;
  const cv = document.createElement('canvas'); cv.width = cw; cv.height = ch;
  const ctx = cv.getContext('2d');
  ctx.drawImage(hsCanvas, 0, 0, cw, ch);
  const im = ctx.getImageData(0, 0, cw, ch), d = im.data;
  for (let k = 0; k < cls.length; k++) {
    const c = cls[k];
    const spec = WETLAND_CLASSES[c];
    if (!spec || (enabled && !enabled.has(c))) continue;
    const o = 4 * k, [r, g, b] = spec.rgb;
    d[o]     = d[o] * (1 - opacity) + r * opacity;
    d[o + 1] = d[o + 1] * (1 - opacity) + g * opacity;
    d[o + 2] = d[o + 2] * (1 - opacity) + b * opacity;
  }
  ctx.putImageData(im, 0, 0);
  return cv;
}
