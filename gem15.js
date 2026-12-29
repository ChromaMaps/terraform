// ---------- Google GEM-15: 15 m bare ground, nearly everywhere ----------
// "GEM-15: Global surface and terrain elevation models (15 meters)", Google Research, 2026, version 1.1. CC BY 4.0, credit:
// "This dataset is produced by Google". Marked experimental. Cloud Optimized GeoTIFFs in UTM, heights above EGM2008, one for each
// degree of latitude and longitude, open to web pages. Blank over water, snow and some dense forest, and in Russia, China,
// Mongolia, Greenland and Antarctica. Checked against LidarBC at nine sites in the BC Peace: docs/data-sources.md.
export const GEM_BASE = 'https://storage.googleapis.com/climate-and-sustainability/gem-15_v1.1.0', GEM_NAME = 'Google GEM-15 · 15 m', GEM_CELL = 15;

const sign = v => `${v < 0 ? 'm' : 'p'}${Math.abs(v)}`, bare = v => `${v < 0 ? 'm' : ''}${Math.abs(v)}`, ten = v => Math.floor(v / 10) * 10 || 0;
// The file for the degree whose south-west corner is (lon, lat): west 114, south 53 is p50_m120/wm114s53.
export const gemFile = (lon, lat) => `${GEM_BASE}/${sign(ten(lat))}_${sign(ten(lon))}/w${bare(lon)}s${bare(lat)}/dtm/zall/mosaic.tif`;
// All files a box [west, south, east, north] touches.
export function gemFiles([w, s, e, n]) {
  const out = []; if (![w, s, e, n].every(Number.isFinite) || n < -60 || s > 84) return out;
  for (let lat = Math.floor(s); lat <= Math.floor(n); lat++) for (let lon = Math.floor(w); lon <= Math.floor(e); lon++) out.push(gemFile((lon + 540) % 360 - 180, lat));
  return out;
}
// ---------- joining one elevation source to another ----------
// Values for the holes (NaN) of a w x h grid, spread smoothly from the cells around them: averaged down to one cell, then back up.
function spread(d, w, h) {
  const L = [[d, w, h]];
  while (Math.min(w, h) > 1) {
    const W = Math.ceil(w / 2), H = Math.ceil(h / 2), p = L[L.length - 1][0], o = new Float32Array(W * H).fill(NaN);
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { let s = 0, n = 0; for (let b = 2 * j; b < Math.min(h, 2 * j + 2); b++) for (let a = 2 * i; a < Math.min(w, 2 * i + 2); a++) { const v = p[b * w + a]; if (v === v) { s += v; n++; } } if (n) o[j * W + i] = s / n; }
    L.push([o, W, H]); w = W; h = H;
  }
  for (let l = L.length - 2; l >= 0; l--) {
    const [f, w, h] = L[l], [c, W, H] = L[l + 1], hole = [], from = [];
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const k = j * w + i; if (f[k] === f[k]) continue;
      const u = (i + .5) / 2 - .5, v = (j + .5) / 2 - .5, a = Math.floor(u), b = Math.floor(v), tx = u - a, ty = v - b; let s = 0, t = 0;
      for (let q = 0; q < 4; q++) { const X = Math.min(W - 1, Math.max(0, a + (q & 1))), Y = Math.min(H - 1, Math.max(0, b + (q >> 1))), z = c[Y * W + X], m = (q & 1 ? tx : 1 - tx) * (q >> 1 ? ty : 1 - ty); if (z === z) { s += z * m; t += m; } }
      hole.push(k); from.push(t ? s / t : 0);
    }
    for (let q = 0; q < hole.length; q++) f[hole[q]] = from[q];
    for (let r = 0; r < 8; r++) for (const k of hole) { const i = k % w; let s = 0, n = 0; if (i) { s += f[k - 1]; n++; } if (i < w - 1) { s += f[k + 1]; n++; } if (k >= w) { s += f[k - w]; n++; } if (k < w * (h - 1)) { s += f[k + w]; n++; } f[k] = s / n; }
  }
  return d;
}
// How far each cell is from the nearest one that has a height, in cells.
function away(z, w, h) {
  const d = new Float32Array(w * h), far = 1e9; for (let k = 0; k < d.length; k++) d[k] = z[k] === z[k] ? 0 : far;
  const at = (i, j) => i < 0 || j < 0 || i >= w || j >= h ? far : d[j * w + i];
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (d[j * w + i]) d[j * w + i] = Math.min(d[j * w + i], at(i - 1, j) + 1, at(i, j - 1) + 1, at(i - 1, j - 1) + 1.414, at(i + 1, j - 1) + 1.414);
  for (let j = h - 1; j >= 0; j--) for (let i = w - 1; i >= 0; i--) if (d[j * w + i]) d[j * w + i] = Math.min(d[j * w + i], at(i + 1, j) + 1, at(i, j + 1) + 1, at(i + 1, j + 1) + 1.414, at(i - 1, j + 1) + 1.414);
  return d;
}
// Fill the holes of z from a coarser source. At the join the two can differ by metres (5 m is common between GEM-15 and MRDEM-30 in
// the mountains), which would show as a scarp that is not there. So the coarser source meets z at the join and goes back to its own
// heights over REACH metres. datum: also move all of it by the median difference, up to 3 m (GEM-15 beside lidar, up to 0.5 m apart).
// ease: false beside the northern satellite surface, which holds treetops: there the ground must not be lifted to meet it.
export const REACH = 150;
export function joinIn(z, base, w, h, cell, { ease = true, datum = false } = {}) {
  let filled = 0, known = 0; const N = z.length; for (let k = 0; k < N; k++) if (z[k] !== z[k]) { if (base[k] === base[k]) filled++; } else if (base[k] === base[k]) known++;
  if (!filled) return { filled, shift: 0 };
  if (!ease || known < 100) { for (let k = 0; k < N; k++) if (z[k] !== z[k]) z[k] = base[k]; return { filled, shift: 0 }; }
  const d = new Float32Array(N); for (let k = 0; k < N; k++) d[k] = z[k] - base[k];
  let shift = 0; if (datum) { const s = [], step = Math.max(1, Math.floor(N / 200000)); for (let k = 0; k < N; k += step) if (d[k] === d[k]) s.push(d[k]); s.sort((a, b) => a - b); const m = s[s.length >> 1] || 0; if (Math.abs(m) <= 3) shift = m; }
  const far = away(z, w, h); spread(d, w, h);
  for (let k = 0; k < N; k++) if (z[k] !== z[k] && base[k] === base[k]) z[k] = base[k] + shift + (d[k] - shift) * Math.exp(-far[k] * cell / REACH);
  return { filled, shift };
}
