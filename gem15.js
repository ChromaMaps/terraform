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
// Put Google's heights where z has none. Where they meet measured ground, they are first moved by the median difference, so the
// join is not a false step (up to 0.5 m in the checks). A difference over 3 m is no datum shift: then nothing is moved.
// level: false beside the northern satellite surface, which holds treetops: there the ground must not be lifted to meet it.
export function fillLevelled(z, gem, { level = true } = {}) {
  const d = []; let filled = 0; const stride = Math.max(1, Math.floor(z.length / 200000));
  for (let k = 0; k < z.length; k += stride) if (level && z[k] === z[k] && gem[k] === gem[k]) d.push(z[k] - gem[k]);
  d.sort((a, b) => a - b); const mid = d.length * stride >= 100 ? d[d.length >> 1] : 0, shift = Math.abs(mid) <= 3 ? mid : 0;
  for (let k = 0; k < z.length; k++) if (z[k] !== z[k] && gem[k] === gem[k]) { z[k] = gem[k] + shift; filled++; }
  return { filled, shift };
}
