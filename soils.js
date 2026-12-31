// Global Soil & Ground Properties via ISRIC SoilGrids 250 m (WCS 2.0.1 GeoTIFF, CC BY 4.0).
// Covers topsoil (0–5 cm mean) clay %, sand %, silt %, bulk density (g/cm³), and organic carbon (g/kg).
import { fromUTM, frameRing } from './terrain-core.js?v=5.64.1';

const ISRIC_WCS = 'https://maps.isric.org/mapserv';

export const SOIL_PROPS = {
  clay: { label: 'Clay', unit: '%', scale: 0.1, min: 5, max: 55, ramp: [[236, 224, 198], [218, 166, 108], [186, 104, 62], [126, 48, 34]] },
  sand: { label: 'Sand', unit: '%', scale: 0.1, min: 10, max: 85, ramp: [[182, 194, 178], [218, 206, 152], [234, 186, 98], [198, 128, 42]] },
  silt: { label: 'Silt', unit: '%', scale: 0.1, min: 10, max: 65, ramp: [[224, 224, 206], [176, 188, 142], [124, 148, 96], [68, 96, 62]] },
  bdod: { label: 'Bulk density', unit: 'g/cm³', scale: 0.01, min: 0.9, max: 1.7, ramp: [[102, 152, 182], [196, 206, 172], [214, 152, 92], [148, 66, 44]] },
  soc:  { label: 'Organic carbon', unit: 'g/kg', scale: 0.1, min: 5, max: 120, ramp: [[228, 218, 186], [166, 142, 98], [108, 82, 54], [54, 38, 26]] },
};

export const inSoils = f => !!f && f.lat > -60 && f.lat < 84;

async function inflate(src, comp) {
  if (comp === 1) return src.slice();
  if (comp === 8 || comp === 32946) {
    const ds = new DecompressionStream('deflate');
    return new Uint8Array(await new Response(new Blob([src]).stream().pipeThrough(ds)).arrayBuffer());
  }
  throw new Error(`Unsupported TIFF compression ${comp}`);
}

function readTagNums(dv, tag, le) {
  const { type, cnt, off, inline } = tag;
  const sz = type === 3 ? 2 : type === 4 ? 4 : type === 12 ? 8 : 1;
  const base = cnt * sz <= 4 ? inline : off;
  const out = new Array(cnt);
  for (let i = 0; i < cnt; i++) {
    const p = base + i * sz;
    out[i] = type === 3 ? dv.getUint16(p, le) : type === 4 ? dv.getUint32(p, le) : type === 12 ? dv.getFloat64(p, le) : dv.getUint8(p);
  }
  return out;
}

// Decode a small single-band Int16 GeoTIFF (tiled or stripped, uncompressed or Deflate, predictor 1 or 2).
export async function decodeSoilTiff(buf) {
  const dv = new DataView(buf);
  const le = dv.getUint16(0, false) === 0x4949;
  const ifd = dv.getUint32(4, le), n = dv.getUint16(ifd, le);
  const tags = {};
  for (let i = 0; i < n; i++) {
    const o = ifd + 2 + i * 12;
    const id = dv.getUint16(o, le), type = dv.getUint16(o + 2, le), cnt = dv.getUint32(o + 4, le);
    tags[id] = { type, cnt, off: dv.getUint32(o + 8, le), inline: o + 8 };
  }
  const w = readTagNums(dv, tags[256], le)[0], h = readTagNums(dv, tags[257], le)[0];
  const comp = tags[259] ? readTagNums(dv, tags[259], le)[0] : 1;
  const pred = tags[317] ? readTagNums(dv, tags[317], le)[0] : 1;
  const scale = tags[33550] ? readTagNums(dv, tags[33550], le) : [1, 1, 0];
  const tie = tags[33922] ? readTagNums(dv, tags[33922], le) : [0, 0, 0, 0, 0, 0];
  const out = new Int16Array(w * h);
  const u8 = new Uint8Array(buf);

  const decodeChunk = async (raw, cw, ch) => {
    const px = await inflate(raw, comp);
    const cdv = new DataView(px.buffer, px.byteOffset, px.byteLength);
    if (pred === 2) {
      for (let y = 0; y < ch; y++) for (let x = 1; x < cw; x++) {
        const o = (y * cw + x) * 2;
        cdv.setUint16(o, (cdv.getUint16(o, le) + cdv.getUint16(o - 2, le)) & 65535, le);
      }
    }
    const vals = new Int16Array(cw * ch);
    for (let i = 0; i < cw * ch && i * 2 + 1 < px.byteLength; i++) vals[i] = cdv.getInt16(i * 2, le);
    return vals;
  };

  if (tags[324]) {
    const tw = readTagNums(dv, tags[322], le)[0], th = readTagNums(dv, tags[323], le)[0];
    const offs = readTagNums(dv, tags[324], le), cnts = readTagNums(dv, tags[325], le);
    const nx = Math.ceil(w / tw);
    for (let idx = 0; idx < offs.length; idx++) {
      const tx = (idx % nx) * tw, ty = Math.floor(idx / nx) * th;
      const vals = await decodeChunk(u8.subarray(offs[idx], offs[idx] + cnts[idx]), tw, th);
      for (let y = 0; y < th && ty + y < h; y++) {
        for (let x = 0; x < tw && tx + x < w; x++) out[(ty + y) * w + (tx + x)] = vals[y * tw + x];
      }
    }
  } else if (tags[273]) {
    const rps = tags[278] ? readTagNums(dv, tags[278], le)[0] : h;
    const offs = readTagNums(dv, tags[273], le), cnts = readTagNums(dv, tags[279], le);
    for (let idx = 0; idx < offs.length; idx++) {
      const y0 = idx * rps, ch = Math.min(rps, h - y0);
      const vals = await decodeChunk(u8.subarray(offs[idx], offs[idx] + cnts[idx]), w, ch);
      out.set(vals.subarray(0, w * ch), y0 * w);
    }
  }
  return { w, h, data: out, ox: tie[3], oy: tie[4], dx: scale[0], dy: scale[1] };
}

export async function fetchSoil(frame, prop = 'clay', { signal } = {}) {
  if (!inSoils(frame)) return { empty: true, reason: 'Outside SoilGrids coverage' };
  const spec = SOIL_PROPS[prop] || SOIL_PROPS.clay;
  const ring = frameRing(frame, 8);
  const lons = ring.map(p => p[0]), lats = ring.map(p => p[1]);
  const pad = 0.004;
  const x0 = Math.min(...lons) - pad, x1 = Math.max(...lons) + pad;
  const y0 = Math.min(...lats) - pad, y1 = Math.max(...lats) + pad;
  const crs = encodeURIComponent('http://www.opengis.net/def/crs/EPSG/0/4326');
  const url = `${ISRIC_WCS}?map=/map/${prop}.map&SERVICE=WCS&VERSION=2.0.1&REQUEST=GetCoverage&COVERAGEID=${prop}_0-5cm_mean&FORMAT=image/tiff&SUBSET=X(${x0.toFixed(5)},${x1.toFixed(5)})&SUBSET=Y(${y0.toFixed(5)},${y1.toFixed(5)})&SUBSETTINGCRS=${crs}&OUTPUTCRS=${crs}`;
  const r = await fetch(url, { signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(14000)]) : AbortSignal.timeout(14000) });
  if (!r.ok || !/tiff/i.test(r.headers.get('content-type') || '')) throw new Error(`SoilGrids ${r.status}`);
  const tif = await decodeSoilTiff(await r.arrayBuffer());
  const vals = new Float32Array(tif.w * tif.h);
  let minVal = Infinity, maxVal = -Infinity, valid = 0;
  for (let i = 0; i < tif.data.length; i++) {
    const raw = tif.data[i];
    if (raw <= 0 || raw === -32768) { vals[i] = NaN; continue; }
    const v = raw * spec.scale;
    vals[i] = v;
    if (v < minVal) minVal = v;
    if (v > maxVal) maxVal = v;
    valid++;
  }
  const sampleLonLat = (lon, lat) => {
    const fx = (lon - tif.ox) / tif.dx - 0.5, fy = (tif.oy - lat) / tif.dy - 0.5;
    const i = Math.floor(fx), j = Math.floor(fy);
    if (i < 0 || j < 0 || i >= tif.w || j >= tif.h) return NaN;
    const i1 = Math.min(tif.w - 1, i + 1), j1 = Math.min(tif.h - 1, j + 1);
    const tx = Math.max(0, Math.min(1, fx - i)), ty = Math.max(0, Math.min(1, fy - j));
    const v00 = vals[j * tif.w + i], v10 = vals[j * tif.w + i1], v01 = vals[j1 * tif.w + i], v11 = vals[j1 * tif.w + i1];
    if (Number.isFinite(v00) && Number.isFinite(v10) && Number.isFinite(v01) && Number.isFinite(v11)) {
      return (v00 * (1 - tx) + v10 * tx) * (1 - ty) + (v01 * (1 - tx) + v11 * tx) * ty;
    }
    return vals[Math.min(tif.h - 1, Math.max(0, Math.round(fy))) * tif.w + Math.min(tif.w - 1, Math.max(0, Math.round(fx)))];
  };
  return {
    prop, spec, source: 'ISRIC SoilGrids 250 m',
    w: tif.w, h: tif.h, minVal, maxVal, valid,
    empty: valid === 0,
    reason: valid === 0 ? 'No mapped soil data in this frame (water, ice, or urban mask)' : '',
    sampleLonLat,
  };
}

export function sampleGridSoil(g, soil, maxDim = 512) {
  const scale = Math.min(1, maxDim / Math.max(g.nx, g.ny));
  const cw = Math.max(2, Math.round(g.nx * scale)), ch = Math.max(2, Math.round(g.ny * scale));
  const S = 16, glon = new Float64Array((S + 1) * (S + 1)), glat = new Float64Array((S + 1) * (S + 1));
  const W = g.nx * g.cell, H = g.ny * g.cell;
  for (let j = 0; j <= S; j++) for (let i = 0; i <= S; i++) {
    const [lon, lat] = fromUTM(g.zone, g.x0 + (i / S) * W, g.y0 - (j / S) * H);
    glon[j * (S + 1) + i] = lon; glat[j * (S + 1) + i] = lat;
  }
  const vals = new Float32Array(cw * ch);
  for (let py = 0; py < ch; py++) {
    const fy = ((py + 0.5) / ch) * S, j0 = Math.min(S - 1, Math.floor(fy)), ty = fy - j0;
    for (let px = 0; px < cw; px++) {
      const fx = ((px + 0.5) / cw) * S, i0 = Math.min(S - 1, Math.floor(fx)), tx = fx - i0;
      const k00 = j0 * (S + 1) + i0, k10 = k00 + 1, k01 = k00 + S + 1, k11 = k01 + 1;
      const lon = (glon[k00] * (1 - tx) + glon[k10] * tx) * (1 - ty) + (glon[k01] * (1 - tx) + glon[k11] * tx) * ty;
      const lat = (glat[k00] * (1 - tx) + glat[k10] * tx) * (1 - ty) + (glat[k01] * (1 - tx) + glat[k11] * tx) * ty;
      vals[py * cw + px] = soil.sampleLonLat(lon, lat);
    }
  }
  return { cw, ch, vals };
}

function rampColor(ramp, t) {
  const u = Math.max(0, Math.min(1, t)) * (ramp.length - 1);
  const i = Math.min(ramp.length - 2, Math.floor(u)), f = u - i;
  const a = ramp[i], b = ramp[i + 1];
  return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
}

export function paintSoil(hsCanvas, sampled, spec, { opacity = 0.62 } = {}) {
  const { cw, ch, vals } = sampled;
  const cv = document.createElement('canvas'); cv.width = cw; cv.height = ch;
  const ctx = cv.getContext('2d');
  ctx.drawImage(hsCanvas, 0, 0, cw, ch);
  const im = ctx.getImageData(0, 0, cw, ch), d = im.data;
  const span = Math.max(1e-6, spec.max - spec.min);
  for (let k = 0; k < vals.length; k++) {
    const v = vals[k];
    if (!Number.isFinite(v)) continue;
    const [r, g, b] = rampColor(spec.ramp, (v - spec.min) / span);
    const p = k * 4, a = opacity;
    d[p]     = d[p]     * (1 - a) + (d[p]     * r / 255 * 0.65 + r * 0.35) * a;
    d[p + 1] = d[p + 1] * (1 - a) + (d[p + 1] * g / 255 * 0.65 + g * 0.35) * a;
    d[p + 2] = d[p + 2] * (1 - a) + (d[p + 2] * b / 255 * 0.65 + b * 0.35) * a;
  }
  ctx.putImageData(im, 0, 0);
  return cv;
}
