// NRCan Flood Susceptibility (30 m COGs, 2023 historic + 2050/2070/2100 future) and
// Emergency Geomatics Services (EGS) satellite-mapped historical flood archive + event records.
import { Cog } from './cog-lite.js?v=5.56.6';
import { RequestCache } from './request-cache.js?v=5.56.6';
import { fromUTM, frameRing, nearCanada } from './terrain-core.js?v=5.56.6';
import proj4 from 'https://cdn.jsdelivr.net/npm/proj4@2.12.1/+esm';

const FS_BASE = 'https://datacube-prod-data-public.s3.ca-central-1.amazonaws.com/store/water/flood-susceptibility/';
const EGS_EXPORT = 'https://maps-cartes.services.geo.ca/server_serveur/rest/services/NRCan/EGS_Flood_Product_Archive-LCC_en/MapServer/export';
const HFE_QUERY = 'https://maps-cartes.services.geo.ca/server_serveur/rest/services/NRCan/historical_flood_event_en/MapServer/0/query';
const JRC_OCC = 'https://storage.googleapis.com/global-surface-water/downloads2021/occurrence/occurrence_';

function jrcTiles(bx0, by0, bx1, by1) {
  const out = [];
  const x0 = Math.floor(bx0 / 10) * 10, x1 = Math.floor(bx1 / 10) * 10;
  const y0 = Math.ceil(by0 / 10) * 10, y1 = Math.ceil(by1 / 10) * 10;
  for (let lat0 = y1; lat0 >= y0; lat0 -= 10) {
    if (lat0 <= -50 || lat0 > 80) continue;
    for (let lon0 = x0; lon0 <= x1; lon0 += 10) {
      out.push(`${lon0 < 0 ? Math.abs(lon0) + 'W' : lon0 + 'E'}_${lat0 < 0 ? Math.abs(lat0) + 'S' : lat0 + 'N'}`);
    }
  }
  return out;
}

export const FLOOD_MODES = {
  historic: { label: 'Historic (2023)', url: `${FS_BASE}fs-historic/fsm-2023-historic-mc.tif` },
  '2050':   { label: 'Future 2050 (SSP2-4.5)', url: `${FS_BASE}fs-future/fsm-2050-245-future-mc.tif` },
  '2070':   { label: 'Future 2070 (SSP2-4.5)', url: `${FS_BASE}fs-future/fsm-2070-245-future-mc.tif` },
  '2100':   { label: 'Future 2100 (SSP2-4.5)', url: `${FS_BASE}fs-future/fsm-2100-245-future-mc.tif` },
  '2100h':  { label: 'Future 2100 (SSP5-8.5)', url: `${FS_BASE}fs-future/fsm-2100-585-future-mc.tif` },
};

export const inFlood = f => !!f && f.lat > -50 && f.lat < 80;

const cogs = new RequestCache(16);
function openFloodCog(url) {
  let p = cogs.get(url);
  if (!p) {
    p = Cog.open(url).catch(err => { cogs.delete(url); throw err; });
    cogs.set(url, p);
  }
  return p;
}

// Bilinear sample of a 0..100 flood susceptibility window (nodata -> NaN).
function sampleWindow(data, w, h, wx, wy, res, x, y) {
  const fx = (x - wx) / res - 0.5, fy = (wy - y) / res - 0.5;
  const i = Math.floor(fx), j = Math.floor(fy), tx = fx - i, ty = fy - j;
  if (i < -1 || j < -1 || i >= w || j >= h) return NaN;
  const at = (a, b) => {
    a = Math.min(w - 1, Math.max(0, a));
    b = Math.min(h - 1, Math.max(0, b));
    const v = data[b * w + a];
    return Number.isFinite(v) && v >= 0 && v <= 100 ? v : NaN;
  };
  const v00 = at(i, j), v10 = at(i + 1, j), v01 = at(i, j + 1), v11 = at(i + 1, j + 1);
  if (v00 === v00 && v10 === v10 && v01 === v01 && v11 === v11)
    return (v00 * (1 - tx) + v10 * tx) * (1 - ty) + (v01 * (1 - tx) + v11 * tx) * ty;
  return at(Math.round(fx), Math.round(fy));
}

async function fetchJrcOccurrence(frame, mode, signal) {
  const spec = { label: 'JRC 1984–2021 water occurrence' };
  const res = 0.00025;
  const ring = frameRing(frame, 8);
  const pad = res * 3;
  const xs = ring.map(p => p[0]), ys = ring.map(p => p[1]);
  const bx0 = Math.min(...xs) - pad, bx1 = Math.max(...xs) + pad;
  const by0 = Math.min(...ys) - pad, by1 = Math.max(...ys) + pad;
  const gx0 = Math.floor(bx0 / res), gx1 = Math.ceil(bx1 / res);
  const gy0 = Math.floor(-by1 / res), gy1 = Math.ceil(-by0 / res);
  const w = gx1 - gx0, h = gy1 - gy0;
  if (w <= 0 || h <= 0) return { mode, spec, source: 'JRC Global Surface Water, 30 m', crs: 'EPSG:4326', empty: true, reason: 'Outside JRC surface water bounds' };
  const wx = gx0 * res, wy = -gy0 * res;
  const data = new Uint8Array(w * h).fill(255);
  await Promise.all(jrcTiles(bx0, by0, bx1, by1).map(async tag => {
    const cog = await openFloodCog(`${JRC_OCC}${tag}v1_4_2021.tif`).catch(() => null);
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
        data[dj * w + di] = r.data[j * r.w + i];
      }
    }
  }));
  let valid = 0, maxPct = 0, highCount = 0;
  for (let k = 0; k < data.length; k++) {
    const v = data[k];
    if (v > 0 && v <= 100) {
      valid++;
      if (v > maxPct) maxPct = v;
      if (v >= 50) highCount++;
    }
  }
  const sampleLonLat = (lon, lat) => sampleWindow(data, w, h, wx, wy, res, lon, lat);
  return {
    mode, spec, source: 'JRC Global Surface Water, 30 m', crs: 'EPSG:4326',
    data, w, h, wx, wy, res,
    valid, total: data.length, maxPct, highShare: valid ? highCount / valid : 0,
    empty: valid === 0,
    reason: valid === 0 ? 'No surface water occurrence mapped in this frame (JRC 30 m)' : '',
    sampleLonLat,
  };
}

export async function fetchFloodSusceptibility(frame, mode = 'historic', { signal } = {}) {
  const spec = FLOOD_MODES[mode] || FLOOD_MODES.historic;
  if (!inFlood(frame)) return { mode, spec, empty: true, reason: 'Outside flood coverage' };
  if (!nearCanada(frame)) return fetchJrcOccurrence(frame, mode, signal);
  const cog = await openFloodCog(spec.url);
  const l = cog.pick(30);
  const ring = frameRing(frame, 8).map(p => proj4('EPSG:4326', 'EPSG:3979', p));
  if (!ring.every(([x, y]) => Number.isFinite(x) && Number.isFinite(y))) return { mode, spec, empty: true, reason: 'Outside projection bounds' };
  const pad = l.res * 3;
  const xs = ring.map(p => p[0]), ys = ring.map(p => p[1]);
  const bx0 = Math.min(...xs) - pad, bx1 = Math.max(...xs) + pad;
  const by0 = Math.min(...ys) - pad, by1 = Math.max(...ys) + pad;
  const x0 = Math.max(0, Math.floor((bx0 - cog.ox) / l.res));
  const x1 = Math.min(l.w, Math.ceil((bx1 - cog.ox) / l.res));
  const y0 = Math.max(0, Math.floor((cog.oy - by1) / l.res));
  const y1 = Math.min(l.h, Math.ceil((cog.oy - by0) / l.res));
  if (x1 <= x0 || y1 <= y0) return fetchJrcOccurrence(frame, mode, signal);
  const r = await cog.read(l, x0, y0, x1, y1, { signal });
  const wx = cog.ox + x0 * l.res, wy = cog.oy - y0 * l.res;
  let valid = 0, maxPct = 0, highCount = 0;
  for (let k = 0; k < r.data.length; k++) {
    const v = r.data[k];
    if (Number.isFinite(v) && v >= 0 && v <= 100) {
      valid++;
      if (v > maxPct) maxPct = v;
      if (v >= 50) highCount++;
    }
  }
  if (valid === 0) return fetchJrcOccurrence(frame, mode, signal);
  const sampleLonLat = (lon, lat) => {
    const [x, y] = proj4('EPSG:4326', 'EPSG:3979', [lon, lat]);
    return Number.isFinite(x) && Number.isFinite(y) ? sampleWindow(r.data, r.w, r.h, wx, wy, l.res, x, y) : NaN;
  };
  return {
    mode, spec, data: r.data, w: r.w, h: r.h, wx, wy, res: l.res,
    valid, total: r.data.length, maxPct, highShare: valid ? highCount / valid : 0,
    empty: valid === 0,
    reason: valid === 0 ? 'No flood susceptibility data in this frame' : '',
    sampleLonLat,
  };
}

// Fetch satellite-mapped historical flood extent PNG (exact UTM alignment) + NRCan historical flood event points.
export async function fetchHistoricalFloods(g, { signal } = {}) {
  const f = g.frame;
  if (!nearCanada(f)) return { extent: null, events: [], failed: [] };
  const zone = Math.abs(g.zone) % 100;
  const epsg = g.zone > 0 && g.zone <= 60 ? 26900 + zone : 32600 + zone;
  const W = g.nx * g.cell, H = g.ny * g.cell;
  const scale = Math.min(1, 512 / Math.max(g.nx, g.ny));
  const iw = Math.max(64, Math.round(g.nx * scale)), ih = Math.max(64, Math.round(g.ny * scale));
  const bboxUtm = `${g.x0},${g.y0 - H},${g.x0 + W},${g.y0}`;
  const expUrl = `${EGS_EXPORT}?bbox=${bboxUtm}&bboxSR=${epsg}&imageSR=${epsg}&size=${iw},${ih}&layers=show:0&format=png32&transparent=true&f=image`;

  const ring = frameRing(f, 4);
  const lons = ring.map(p => p[0]), lats = ring.map(p => p[1]);
  const padDeg = 0.04; // ~4 km search buffer for point-referenced historical flood events
  const env = `${(Math.min(...lons) - padDeg).toFixed(4)},${(Math.min(...lats) - padDeg).toFixed(4)},${(Math.max(...lons) + padDeg).toFixed(4)},${(Math.max(...lats) + padDeg).toFixed(4)}`;
  const evtUrl = `${HFE_QUERY}?geometry=${env}&geometryType=esriGeometryEnvelope&inSR=4326&outSR=4326&outFields=year,event_name,flood_cause,event_summary&returnGeometry=false&resultRecordCount=30&f=json`;

  const failed = [], miss = name => err => { if (signal?.aborted) throw err; failed.push(name); return null; };
  const [extent, events] = await Promise.all([
    fetch(expUrl, { signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(12000)]) : AbortSignal.timeout(12000) })
      .then(r => { if (!r.ok || !/image\/png/i.test(r.headers.get('content-type') || '')) throw new Error(`Flood archive ${r.status}`); return r.blob(); })
      .then(b => b && b.size > 400 && typeof createImageBitmap === 'function' ? createImageBitmap(b) : null)
      .catch(miss('mapped floods')),
    fetch(evtUrl, { signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(10000)]) : AbortSignal.timeout(10000) })
      .then(r => { if (!r.ok) throw new Error(`Flood events ${r.status}`); return r.json(); })
      .then(j => {
        if (j.error) throw new Error(j.error.message || 'Flood events query error');
        const seen = new Set(), out = [];
        for (const feat of (j?.features || [])) {
          const a = feat.attributes || {};
          if (!a.year) continue;
          const key = `${a.year}:${a.flood_cause || ''}`;
          if (seen.has(key)) continue;
          seen.add(key);
          out.push({ year: a.year, name: a.event_name || '', cause: (a.flood_cause || '').replace(/_/g, ' '), summary: a.event_summary || '' });
        }
        return out.sort((a, b) => b.year - a.year);
      })
      .catch(miss('flood records')),
  ]);
  return { extent, events: events || [], failed };
}

// Sequential hydrological colour ramp: aqua -> sky -> royal blue -> deep indigo.
export function floodColour(pct, thr = 20) {
  if (!Number.isFinite(pct) || pct < thr) return null;
  const t = Math.min(1, (pct - thr) / Math.max(1, 100 - thr));
  const mix = (a, b, u) => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u];
  const rgb = t < 0.5
    ? mix([76, 201, 218], [41, 128, 214], t * 2)
    : mix([41, 128, 214], [48, 42, 148], (t - 0.5) * 2);
  return [rgb[0], rgb[1], rgb[2], 0.34 + 0.48 * Math.pow(t, 0.75)];
}

export function sampleGridFlood(g, flood, maxDim = 512) {
  const crs = flood.crs || 'EPSG:3979';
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
  const pcts = new Float32Array(cw * ch);
  for (let py = 0; py < ch; py++) {
    const fy = ((py + 0.5) / ch) * S, j0 = Math.min(S - 1, Math.floor(fy)), ty = fy - j0;
    for (let px = 0; px < cw; px++) {
      const fx = ((px + 0.5) / cw) * S, i0 = Math.min(S - 1, Math.floor(fx)), tx = fx - i0;
      const k00 = j0 * (S + 1) + i0, k10 = k00 + 1, k01 = k00 + S + 1, k11 = k01 + 1;
      const x = (gx[k00] * (1 - tx) + gx[k10] * tx) * (1 - ty) + (gx[k01] * (1 - tx) + gx[k11] * tx) * ty;
      const y = (gy[k00] * (1 - tx) + gy[k10] * tx) * (1 - ty) + (gy[k01] * (1 - tx) + gy[k11] * tx) * ty;
      pcts[py * cw + px] = sampleWindow(flood.data, flood.w, flood.h, flood.wx, flood.wy, flood.res, x, y);
    }
  }
  return { cw, ch, pcts };
}

export function paintFlood(hsCanvas, sampled, extentImg, { thresholdPct = 20, showExtent = true } = {}) {
  const { cw, ch, pcts } = sampled;
  const cv = document.createElement('canvas'); cv.width = cw; cv.height = ch;
  const ctx = cv.getContext('2d');
  ctx.drawImage(hsCanvas, 0, 0, cw, ch);
  const im = ctx.getImageData(0, 0, cw, ch), d = im.data;
  for (let k = 0; k < pcts.length; k++) {
    const col = floodColour(pcts[k], thresholdPct);
    if (!col) continue;
    const a = col[3], o = 4 * k;
    d[o]     = d[o] * (1 - a) + col[0] * a;
    d[o + 1] = d[o + 1] * (1 - a) + col[1] * a;
    d[o + 2] = d[o + 2] * (1 - a) + col[2] * a;
  }
  ctx.putImageData(im, 0, 0);
  if (showExtent && extentImg) {
    // Tint satellite-mapped historical flood extents in crisp magenta-violet so they stand out over blue susceptibility.
    const tmp = document.createElement('canvas'); tmp.width = cw; tmp.height = ch;
    const tc = tmp.getContext('2d');
    tc.drawImage(extentImg, 0, 0, cw, ch);
    tc.globalCompositeOperation = 'source-in';
    tc.fillStyle = 'rgba(214, 70, 178, 0.58)';
    tc.fillRect(0, 0, cw, ch);
    ctx.drawImage(tmp, 0, 0);
  }
  return cv;
}
