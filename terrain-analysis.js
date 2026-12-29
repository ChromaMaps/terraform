// Terrain analysis from the model's own ground (zero network, works worldwide):
// - Slope angle (Horn 3x3 gradient in degrees, percent, H:V, and compass aspect)
// - Drainage / Topographic Wetness Index (D8 flow accumulation -> TWI = ln(a / tan(beta)))

const DIRS = [
  [1, 0, 1], [1, 1, Math.SQRT2], [0, 1, 1], [-1, 1, Math.SQRT2],
  [-1, 0, 1], [-1, -1, Math.SQRT2], [0, -1, 1], [1, -1, Math.SQRT2],
];
const COMPASS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];

export function aspectName(deg) {
  if (!Number.isFinite(deg)) return '';
  return COMPASS[Math.round(((deg % 360) + 360) % 360 / 45) % 8];
}

// The ground on a grid of at most maxDim cells that covers the site edge to edge, read between the survey's cells.
function onGrid(g, maxDim) {
  const k = Math.min(1, maxDim / Math.max(g.nx, g.ny)), w = Math.max(3, Math.round(g.nx * k)), h = Math.max(3, Math.round(g.ny * k));
  const dx = g.nx * g.cell / w, dy = g.ny * g.cell / h; if (w === g.nx && h === g.ny) return { w, h, dx, dy, z: g.z };
  const z = new Float32Array(w * h), at = (i, j) => g.z[j * g.nx + i];
  for (let j = 0, q = 0; j < h; j++) {
    const y = Math.min(g.ny - 1, Math.max(0, (j + .5) / h * g.ny - .5)), j0 = Math.min(g.ny - 2, y | 0), b = y - j0;
    for (let i = 0; i < w; i++, q++) {
      const x = Math.min(g.nx - 1, Math.max(0, (i + .5) / w * g.nx - .5)), i0 = Math.min(g.nx - 2, x | 0), a = x - i0;
      const v = (at(i0, j0) * (1 - a) + at(i0 + 1, j0) * a) * (1 - b) + (at(i0, j0 + 1) * (1 - a) + at(i0 + 1, j0 + 1) * a) * b;
      z[q] = v;                                                      // beside a gap it stays a gap, so no slope is made up there
    }
  }
  return { w, h, dx, dy, z };
}
// Horn 3x3 slope and aspect. Beside the edge of the site or a gap the missing height is carried on from the opposite
// side, so the slope there is not halved.
function hornSlope({ w, h, dx, dy, z }) {
  const N = w * h, slopeDeg = new Float32Array(N).fill(NaN), aspectDeg = new Float32Array(N).fill(NaN), slopeTan = new Float32Array(N).fill(0.005); let maxSlope = 0;
  const get = (i, j) => i < 0 || j < 0 || i >= w || j >= h ? NaN : z[j * w + i];
  for (let j = 0, k = 0; j < h; j++) for (let i = 0; i < w; i++, k++) {
    const zc = z[k]; if (zc !== zc) continue;
    let a, b, c, d, e, f, p, q;                                      // a b c / d . e / f p q, north at the top
    if (i && j && i < w - 1 && j < h - 1) { a = z[k - w - 1]; b = z[k - w]; c = z[k - w + 1]; d = z[k - 1]; e = z[k + 1]; f = z[k + w - 1]; p = z[k + w]; q = z[k + w + 1]; }
    if (!(a + b + c + d + e + f + p + q === a + b + c + d + e + f + p + q)) {
      const v = (x, y) => { const o = get(i + x, j + y); if (o === o) return o; const r = get(i - x, j - y); return r === r ? 2 * zc - r : x && y ? v(x, 0) + v(0, y) - zc : zc; };
      a = v(-1, -1); b = v(0, -1); c = v(1, -1); d = v(-1, 0); e = v(1, 0); f = v(-1, 1); p = v(0, 1); q = v(1, 1);
    }
    const gx = ((c + 2 * e + q) - (a + 2 * d + f)) / (8 * dx), gy = ((f + 2 * p + q) - (a + 2 * b + c)) / (8 * dy), mag = Math.sqrt(gx * gx + gy * gy);
    slopeTan[k] = Math.max(0.005, mag); const deg = slopeDeg[k] = Math.atan(mag) * 180 / Math.PI; if (deg > maxSlope) maxSlope = deg;
    if (mag > 1e-4) aspectDeg[k] = (Math.atan2(-gx, gy) * 180 / Math.PI + 360) % 360;
  }
  return { slopeDeg, aspectDeg, slopeTan, maxSlope };
}

// Upslope cells for every cell (D8). Small hollows are filled to their lowest way out first, so water runs on through them
// instead of stopping: many are only noise, a road bank or a culvert. Priority flood, Barnes and others 2014, with a tiny
// fall added so that filled flats drain. open: a cell that also takes water from the edge of the ground here. Its real
// area reaches outside the site, so the number is the least it can be.
export function gather({ w, h, z }) {
  const N = w * h, acc = new Float32Array(N), open = new Uint8Array(N), down = new Int32Array(N).fill(-1), fill = Float64Array.from(z), seen = new Uint8Array(N), order = new Int32Array(N);
  const heap = new Int32Array(N + 1); let size = 0, n = 0;
  const push = k => { let i = size++; while (i) { const p = (i - 1) >> 1; if (fill[heap[p]] <= fill[k]) break; heap[i] = heap[p]; i = p; } heap[i] = k; };
  const pop = () => { const top = heap[0], k = heap[--size]; let i = 0; for (;;) { let c = 2 * i + 1; if (c >= size) break; if (c + 1 < size && fill[heap[c + 1]] < fill[heap[c]]) c++; if (fill[heap[c]] >= fill[k]) break; heap[i] = heap[c]; i = c; } heap[i] = k; return top; };
  const ground = (i, j) => i >= 0 && j >= 0 && i < w && j < h && z[j * w + i] === z[j * w + i];
  for (let j = 0, k = 0; j < h; j++) for (let i = 0; i < w; i++, k++) { if (!ground(i, j)) continue; if (DIRS.some(([dx, dy]) => !ground(i + dx, j + dy))) { seen[k] = 1; open[k] = 1; push(k); } }
  while (size) {
    const k = pop(), i = k % w, j = (k - i) / w; order[n++] = k;
    for (const [dx, dy] of DIRS) { if (!ground(i + dx, j + dy)) continue; const q = k + dy * w + dx; if (seen[q]) continue; seen[q] = 1; if (!(fill[q] > fill[k])) fill[q] = fill[k] + 1e-5; push(q); }
  }
  for (let m = 0; m < n; m++) {                                      // steepest way down on the filled ground
    const k = order[m], i = k % w, j = (k - i) / w; let best = 0; acc[k] = 1;
    for (const [dx, dy, dist] of DIRS) { if (!ground(i + dx, j + dy)) continue; const q = k + dy * w + dx, drop = (fill[k] - fill[q]) / dist; if (drop > best) { best = drop; down[k] = q; } }
    if (open[k]) open[k] = down[k] >= 0 && DIRS.some(([dx, dy]) => !(dx && dy) && !ground(i + dx, j + dy) && ground(i - dx, j - dy) && z[k - dy * w - dx] < z[k]) ? 1 : 0;   // water comes in only where the ground falls inward from the edge
  }
  for (let m = n - 1; m >= 0; m--) { const k = order[m], d = down[k]; if (d >= 0) { acc[d] += acc[k]; if (open[k]) open[d] = 1; } }   // from the top down
  return { acc, open };
}

// Slope needs the lidar's own detail: on a coarse grid short steep banks flatten out. Wetness is about where water
// gathers over a whole slope, and its limits (8 damp, 11 wet) are set for the coarse grid.
export function computeTerrainAnalysis(g, { slopeCells = 1024, wetCells = 256 } = {}) {
  const fine = onGrid(g, slopeCells), S = hornSlope(fine), coarse = onGrid(g, wetCells), { w, h, z } = coarse, slopeTan = hornSlope(coarse).slopeTan, N = w * h, cell = Math.sqrt(coarse.dx * coarse.dy);

  const { acc, open } = gather({ w, h, z });

  const twi = new Float32Array(N).fill(NaN);
  for (let k = 0; k < N; k++) {
    if (!(z[k] === z[k])) continue;
    const specificArea = acc[k] * cell; // upslope area per unit contour width (m)
    twi[k] = Math.log(Math.max(1, specificArea) / slopeTan[k]);
  }

  const W = g.nx * g.cell, H = g.ny * g.cell;
  function sampleLocal(x, zPos) {
    const u = (x + W / 2) / W, v = (zPos + H / 2) / H;
    if (u < 0 || u > 1 || v < 0 || v > 1) return null;
    const cellOf = (nw, nh) => Math.min(nh - 1, Math.floor(v * nh)) * nw + Math.min(nw - 1, Math.floor(u * nw)), k = cellOf(fine.w, fine.h), q = cellOf(w, h);
    const deg = S.slopeDeg[k]; if (!(deg === deg)) return null;
    const pct = Math.tan(deg * Math.PI / 180) * 100;
    const hv = pct > 0.5 ? `${(100 / pct).toFixed(1)}H:1V` : 'flat';
    return { deg, pct, hv, aspect: aspectName(S.aspectDeg[k]), twi: twi[q], areaHa: (acc[q] * cell * cell) / 10000, open: !!open[q] };
  }

  const neat = v => +v.toFixed(1);
  return { slope: { w: fine.w, h: fine.h, cell: neat(Math.sqrt(fine.dx * fine.dy)) }, wet: { w, h, cell: neat(cell) }, slopeDeg: S.slopeDeg, aspectDeg: S.aspectDeg, maxSlope: S.maxSlope, twi, acc, open, sampleLocal };
}

// Wetness means nothing on a river or lake: lidar sees a flat sheet, and the index draws streaks on it. Cells inside open
// water (kind 10 of the context layers, each polygon a run of rings in metres from the middle of the site) are left out.
export function leaveOutWater(ana, L, W, H) {
  if (ana.water === L) return ana; const { w, h } = ana.wet, twi = (ana.twiAll ??= ana.twi.slice()).slice(); ana.water = L;
  for (let i = 0; i < L.rpoly.length;) {
    const id = L.rpoly[i], first = i; while (i < L.rpoly.length && L.rpoly[i] === id) i++; if (L.pk[id] !== 10) continue;
    for (let r = 0; r < h; r++) {
      const y = ((r + .5) / h - .5) * H, xs = [];
      for (let q = first; q < i; q++) for (let a = L.rs[q], end = L.rs[q + 1], b = end - 1; a < end; b = a++) { const ya = L.pp[2 * a + 1], yb = L.pp[2 * b + 1]; if (ya > y !== yb > y) xs.push(L.pp[2 * a] + (y - ya) / (yb - ya) * (L.pp[2 * b] - L.pp[2 * a])); }
      xs.sort((a, b) => a - b); for (let k = 0; k + 1 < xs.length; k += 2) for (let c = Math.max(0, Math.ceil((xs[k] / W + .5) * w - .5)), last = Math.min(w - 1, Math.floor((xs[k + 1] / W + .5) * w - .5)); c <= last; c++) twi[r * w + c] = NaN;
    }
  }
  ana.twi.set(twi); return ana;
}

export function slopeColour(deg, minDeg = 5) {
  if (!Number.isFinite(deg) || deg < minDeg) return null;
  if (deg < 15) return [124, 176, 98, 0.52];
  if (deg < 25) return [236, 194, 68, 0.62];
  if (deg < 35) return [228, 124, 46, 0.72];
  if (deg < 45) return [198, 48, 38, 0.80];
  return [116, 18, 34, 0.86];
}

export function twiColour(v, minTwi = 8) {
  if (!Number.isFinite(v) || v < minTwi) return null;
  const t = Math.min(1, (v - minTwi) / 7);
  const mix = (a, b, u) => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u];
  const rgb = t < 0.5
    ? mix([78, 206, 208], [38, 132, 214], t * 2)
    : mix([38, 132, 214], [24, 52, 146], (t - 0.5) * 2);
  return [rgb[0], rgb[1], rgb[2], 0.34 + 0.52 * Math.pow(t, 0.75)];
}

export function paintTerrainAnalysis(hsCanvas, analysis, { mode = 'slope', threshold = 5 } = {}) {
  const { w, h } = mode === 'twi' ? analysis.wet : analysis.slope, { slopeDeg, twi } = analysis;
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const ctx = cv.getContext('2d');
  ctx.drawImage(hsCanvas, 0, 0, w, h);
  const im = ctx.getImageData(0, 0, w, h), d = im.data;
  const arr = mode === 'twi' ? twi : slopeDeg;
  const fn = mode === 'twi' ? twiColour : slopeColour;
  for (let k = 0; k < arr.length; k++) {
    const col = fn(arr[k], threshold);
    if (!col) continue;
    const a = col[3], o = 4 * k;
    d[o]     = d[o] * (1 - a) + col[0] * a;
    d[o + 1] = d[o + 1] * (1 - a) + col[1] * a;
    d[o + 2] = d[o + 2] * (1 - a) + col[2] * a;
  }
  ctx.putImageData(im, 0, 0);
  return cv;
}
