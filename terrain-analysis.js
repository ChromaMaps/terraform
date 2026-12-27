// Local 1 m lidar terrain analysis (zero network, works worldwide):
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

export function computeTerrainAnalysis(g, maxDim = 256) {
  const step = Math.max(1, Math.ceil(Math.max(g.nx, g.ny) / maxDim));
  const w = Math.max(3, Math.ceil(g.nx / step)), h = Math.max(3, Math.ceil(g.ny / step));
  const cell = g.cell * step;
  const N = w * h;
  const z = new Float32Array(N);
  for (let j = 0; j < h; j++) {
    const sj = Math.min(g.ny - 1, j * step);
    for (let i = 0; i < w; i++) {
      const si = Math.min(g.nx - 1, i * step);
      z[j * w + i] = g.z[sj * g.nx + si];
    }
  }

  // Horn 3x3 slope & aspect
  const slopeDeg = new Float32Array(N).fill(NaN);
  const aspectDeg = new Float32Array(N).fill(NaN);
  const slopeTan = new Float32Array(N).fill(0.005);
  for (let j = 0; j < h; j++) {
    const jm = Math.max(0, j - 1), jp = Math.min(h - 1, j + 1);
    for (let i = 0; i < w; i++) {
      const k = j * w + i, zc = z[k];
      if (!(zc === zc)) continue;
      const im = Math.max(0, i - 1), ip = Math.min(w - 1, i + 1);
      const v = (x, y) => { const q = z[y * w + x]; return q === q ? q : zc; };
      const dzdx = ((v(ip, jm) + 2 * v(ip, j) + v(ip, jp)) - (v(im, jm) + 2 * v(im, j) + v(im, jp))) / (8 * cell);
      const dzdy = ((v(im, jp) + 2 * v(i, jp) + v(ip, jp)) - (v(im, jm) + 2 * v(i, jm) + v(ip, jm))) / (8 * cell);
      const mag = Math.hypot(dzdx, dzdy);
      slopeTan[k] = Math.max(0.005, mag);
      slopeDeg[k] = Math.atan(mag) * 180 / Math.PI;
      if (mag > 1e-4) aspectDeg[k] = (Math.atan2(-dzdx, dzdy) * 180 / Math.PI + 360) % 360;
    }
  }

  // D8 flow direction + topological flow accumulation (no recursion)
  const down = new Int32Array(N).fill(-1);
  const indeg = new Uint16Array(N);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const k = j * w + i, zc = z[k];
    if (!(zc === zc)) continue;
    let bestDrop = 0, bestIdx = -1;
    for (const [dx, dy, dist] of DIRS) {
      const ni = i + dx, nj = j + dy;
      if (ni < 0 || nj < 0 || ni >= w || nj >= h) continue;
      const nk = nj * w + ni, zn = z[nk];
      if (!(zn === zn)) continue;
      const drop = (zc - zn) / dist;
      if (drop > bestDrop) { bestDrop = drop; bestIdx = nk; }
    }
    if (bestIdx >= 0) { down[k] = bestIdx; indeg[bestIdx]++; }
  }

  const acc = new Float32Array(N).fill(1);
  const queue = new Int32Array(N);
  let qh = 0, qt = 0;
  for (let k = 0; k < N; k++) if (indeg[k] === 0 && z[k] === z[k]) queue[qt++] = k;
  while (qh < qt) {
    const k = queue[qh++], d = down[k];
    if (d >= 0) {
      acc[d] += acc[k];
      if (--indeg[d] === 0) queue[qt++] = d;
    }
  }

  const twi = new Float32Array(N).fill(NaN);
  let maxSlope = 0;
  for (let k = 0; k < N; k++) {
    if (!(z[k] === z[k])) continue;
    if (slopeDeg[k] > maxSlope) maxSlope = slopeDeg[k];
    const specificArea = acc[k] * cell; // upslope area per unit contour width (m)
    twi[k] = Math.log(Math.max(1, specificArea) / slopeTan[k]);
  }

  const W = g.nx * g.cell, H = g.ny * g.cell;
  function sampleLocal(x, zPos) {
    const u = (x + W / 2) / W, v = (zPos + H / 2) / H;
    if (u < 0 || u > 1 || v < 0 || v > 1) return null;
    const i = Math.min(w - 1, Math.max(0, Math.floor(u * w)));
    const j = Math.min(h - 1, Math.max(0, Math.floor(v * h)));
    const k = j * w + i;
    if (!(slopeDeg[k] === slopeDeg[k])) return null;
    const deg = slopeDeg[k], pct = Math.tan(deg * Math.PI / 180) * 100;
    const hv = pct > 0.5 ? `${(100 / pct).toFixed(1)}H:1V` : 'flat';
    return {
      deg, pct, hv,
      aspect: aspectName(aspectDeg[k]),
      twi: twi[k],
      areaHa: (acc[k] * cell * cell) / 10000,
    };
  }

  return { w, h, cell, slopeDeg, aspectDeg, twi, acc, maxSlope, sampleLocal };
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
  const { w, h, slopeDeg, twi } = analysis;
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
