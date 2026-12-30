// NRCan Sentinel-1 DInSAR (2017–2024) pilot active ground deformation overlay.
// National 40 m Cloud Optimized GeoTIFFs in EPSG:3979 (m/yr), read on demand via cog-lite.
import { Cog } from './cog-lite.js?v=5.60.0';
import { RequestCache } from './request-cache.js?v=5.60.0';
import { fromUTM, frameRing, nearCanada } from './terrain-core.js?v=5.60.0';
import proj4 from 'https://cdn.jsdelivr.net/npm/proj4@2.12.1/+esm';

const BASE = 'https://datacube-prod-data-public.s3.ca-central-1.amazonaws.com/store/land/land-deformation/land-deformation-mosaic/active_deformation_processes_sentinel1_2017-2024_';

export const INSAR_MODES = {
  vertical: { label: 'Vertical', neg: 'subsiding', pos: 'rising', url: `${BASE}vertical.tif` },
  east:     { label: 'East–West', neg: 'westward', pos: 'eastward', url: `${BASE}east.tif` },
  asc:      { label: 'Ascending LOS', neg: 'away (down / E)', pos: 'toward (up / W)', url: `${BASE}asc.tif` },
  dsc:      { label: 'Descending LOS', neg: 'away (down / W)', pos: 'toward (up / E)', url: `${BASE}dsc.tif` },
};

export const inInSAR = f => !!f && nearCanada(f) && f.lat <= 77;

const cogs = new RequestCache(16);
function openInSARCog(url) {
  let p = cogs.get(url);
  if (!p) {
    p = Cog.open(url).catch(err => { cogs.delete(url); throw err; });
    cogs.set(url, p);
  }
  return p;
}

// Bilinear sample from an EPSG:3979 raster window, returning mm/yr (or NaN).
function sampleWindow(data, w, h, wx, wy, res, x, y) {
  const fx = (x - wx) / res - 0.5, fy = (wy - y) / res - 0.5;
  const i = Math.floor(fx), j = Math.floor(fy), tx = fx - i, ty = fy - j;
  if (i < -1 || j < -1 || i >= w || j >= h) return NaN;
  const at = (a, b) => {
    a = Math.min(w - 1, Math.max(0, a));
    b = Math.min(h - 1, Math.max(0, b));
    const v = data[b * w + a];
    return Number.isFinite(v) && Math.abs(v) < 10 ? v * 1000 : NaN;
  };
  const v00 = at(i, j), v10 = at(i + 1, j), v01 = at(i, j + 1), v11 = at(i + 1, j + 1);
  if (v00 === v00 && v10 === v10 && v01 === v01 && v11 === v11)
    return (v00 * (1 - tx) + v10 * tx) * (1 - ty) + (v01 * (1 - tx) + v11 * tx) * ty;
  return at(Math.round(fx), Math.round(fy));
}

export async function fetchInSAR(frame, mode = 'vertical', { signal } = {}) {
  const spec = INSAR_MODES[mode] || INSAR_MODES.vertical;
  if (!inInSAR(frame)) return { mode, empty: true, reason: 'Outside Canada InSAR coverage' };
  const cog = await openInSARCog(spec.url);
  const l = cog.pick(40);
  const ring = frameRing(frame, 8).map(p => proj4('EPSG:4326', 'EPSG:3979', p));
  if (!ring.every(([x, y]) => Number.isFinite(x) && Number.isFinite(y))) return { mode, empty: true, reason: 'Outside projection bounds' };
  const pad = l.res * 3;
  const xs = ring.map(p => p[0]), ys = ring.map(p => p[1]);
  const bx0 = Math.min(...xs) - pad, bx1 = Math.max(...xs) + pad;
  const by0 = Math.min(...ys) - pad, by1 = Math.max(...ys) + pad;
  const x0 = Math.max(0, Math.floor((bx0 - cog.ox) / l.res));
  const x1 = Math.min(l.w, Math.ceil((bx1 - cog.ox) / l.res));
  const y0 = Math.max(0, Math.floor((cog.oy - by1) / l.res));
  const y1 = Math.min(l.h, Math.ceil((cog.oy - by0) / l.res));
  if (x1 <= x0 || y1 <= y0) return { mode, empty: true, reason: 'Outside InSAR mosaic' };
  const r = await cog.read(l, x0, y0, x1, y1, { signal });
  const wx = cog.ox + x0 * l.res, wy = cog.oy - y0 * l.res;
  let valid = 0, minMm = Infinity, maxMm = -Infinity;
  for (let k = 0; k < r.data.length; k++) {
    const v = r.data[k];
    if (Number.isFinite(v) && Math.abs(v) < 10) {
      const mm = v * 1000;
      valid++;
      if (mm < minMm) minMm = mm;
      if (mm > maxMm) maxMm = mm;
    }
  }
  const sampleLonLat = (lon, lat) => {
    const [x, y] = proj4('EPSG:4326', 'EPSG:3979', [lon, lat]);
    return Number.isFinite(x) && Number.isFinite(y) ? sampleWindow(r.data, r.w, r.h, wx, wy, l.res, x, y) : NaN;
  };
  return {
    mode, spec, data: r.data, w: r.w, h: r.h, wx, wy, res: l.res,
    valid, total: r.data.length,
    minMm: valid ? minMm : 0, maxMm: valid ? maxMm : 0,
    empty: valid === 0,
    reason: valid === 0 ? 'No coherent InSAR signal in this frame' : '',
    sampleLonLat,
  };
}

// Diverging geotech colour ramp. Default (flip=false): negative = red, positive = blue.
// When flip=true: positive = red, negative = blue.
export function insarColour(mm, thr = 3, maxMm = 20, flip = false) {
  if (!Number.isFinite(mm) || Math.abs(mm) < thr) return null;
  const t = Math.min(1, (Math.abs(mm) - thr) / Math.max(1, maxMm - thr));
  const mix = (a, b, u) => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u];
  const warm = flip ? mm > 0 : mm < 0;
  const rgb = warm
    ? (t < 0.5 ? mix([232, 163, 58], [201, 59, 43], t * 2) : mix([201, 59, 43], [125, 20, 29], (t - 0.5) * 2))
    : (t < 0.5 ? mix([79, 209, 197], [47, 126, 199], t * 2) : mix([47, 126, 199], [28, 62, 128], (t - 0.5) * 2));
  return [rgb[0], rgb[1], rgb[2], 0.36 + 0.48 * Math.pow(t, 0.75)];
}

// Project a coarse 17x17 UTM -> EPSG:3979 mesh and sample InSAR rates onto a (cw x ch) grid once per site/mode.
export function sampleGridInSAR(g, insar, maxDim = 512) {
  const scale = Math.min(1, maxDim / Math.max(g.nx, g.ny));
  const cw = Math.max(2, Math.round(g.nx * scale)), ch = Math.max(2, Math.round(g.ny * scale));
  const S = 16, gx = new Float64Array((S + 1) * (S + 1)), gy = new Float64Array((S + 1) * (S + 1));
  const W = g.nx * g.cell, H = g.ny * g.cell;
  for (let j = 0; j <= S; j++) for (let i = 0; i <= S; i++) {
    const e = g.x0 + (i / S) * W, n = g.y0 - (j / S) * H;
    const [lon, lat] = fromUTM(g.zone, e, n);
    const [x, y] = proj4('EPSG:4326', 'EPSG:3979', [lon, lat]);
    gx[j * (S + 1) + i] = x; gy[j * (S + 1) + i] = y;
  }
  const rates = new Float32Array(cw * ch);
  for (let py = 0; py < ch; py++) {
    const fy = ((py + 0.5) / ch) * S, j0 = Math.min(S - 1, Math.floor(fy)), ty = fy - j0;
    for (let px = 0; px < cw; px++) {
      const fx = ((px + 0.5) / cw) * S, i0 = Math.min(S - 1, Math.floor(fx)), tx = fx - i0;
      const k00 = j0 * (S + 1) + i0, k10 = k00 + 1, k01 = k00 + S + 1, k11 = k01 + 1;
      const x = (gx[k00] * (1 - tx) + gx[k10] * tx) * (1 - ty) + (gx[k01] * (1 - tx) + gx[k11] * tx) * ty;
      const y = (gy[k00] * (1 - tx) + gy[k10] * tx) * (1 - ty) + (gy[k01] * (1 - tx) + gy[k11] * tx) * ty;
      rates[py * cw + px] = sampleWindow(insar.data, insar.w, insar.h, insar.wx, insar.wy, insar.res, x, y);
    }
  }
  return { cw, ch, rates };
}

export function paintInSAR(hsCanvas, sampled, { thresholdMm = 3, maxMm = 20, flip = false } = {}) {
  const { cw, ch, rates } = sampled;
  const cv = document.createElement('canvas'); cv.width = cw; cv.height = ch;
  const ctx = cv.getContext('2d');
  ctx.drawImage(hsCanvas, 0, 0, cw, ch);
  const im = ctx.getImageData(0, 0, cw, ch), d = im.data;
  for (let k = 0; k < rates.length; k++) {
    const col = insarColour(rates[k], thresholdMm, maxMm, flip);
    if (!col) continue;
    const a = col[3], o = 4 * k;
    d[o]     = d[o] * (1 - a) + col[0] * a;
    d[o + 1] = d[o + 1] * (1 - a) + col[1] * a;
    d[o + 2] = d[o + 2] * (1 - a) + col[2] * a;
  }
  ctx.putImageData(im, 0, 0);
  return cv;
}
