// Exploded layer stack: the terrain drawn once per map layer (imagery, hillshade, slope, curvature, infrastructure),
// each copy floating above the last. This module holds the parts that need no three.js: a light sampled sheet mesh
// and the slope and curvature rasters. Coordinates match terrain-core meshArrays: x east, y up (metres above zmin), z south.

import { sampleStep } from './contour-stack.js?v=5.16.0';

// Sampled terrain sheet: positions, grid UVs (same convention as meshArrays) and the full-grid index of each vertex,
// so per-vertex attributes of the full grid (imagery UVs) can be picked out. Quads with a gap corner are left out.
export function sheetGrid(g, maxCells = 256) {
  const { z, nx, ny, cell, zmin } = g, s = sampleStep(nx, ny, maxCells);
  const sx = Math.floor((nx - 1) / s) + 1, sy = Math.floor((ny - 1) / s) + 1, cx = (nx - 1) / 2, cz = (ny - 1) / 2;
  const pos = new Float32Array(sx * sy * 3), uv = new Float32Array(sx * sy * 2), src = new Uint32Array(sx * sy);
  for (let j = 0; j < sy; j++) for (let i = 0; i < sx; i++) {
    const v = j * sx + i, gi = i * s, gj = j * s, k = gj * nx + gi, h = z[k];
    pos[3 * v] = (gi - cx) * cell; pos[3 * v + 1] = h === h ? h - zmin : 0; pos[3 * v + 2] = (gj - cz) * cell;
    uv[2 * v] = nx > 1 ? gi / (nx - 1) : 0; uv[2 * v + 1] = ny > 1 ? 1 - gj / (ny - 1) : 0;
    src[v] = k;
  }
  const ok = v => { const h = z[src[v]]; return h === h; };
  const idx = [];
  for (let j = 0; j < sy - 1; j++) for (let i = 0; i < sx - 1; i++) {
    const a = j * sx + i, b = a + 1, c = a + sx, d = c + 1;
    if (ok(a) && ok(b) && ok(c) && ok(d)) idx.push(a, c, b, b, c, d);
  }
  const index = sx * sy > 65535 ? new Uint32Array(idx) : new Uint16Array(idx);
  return { pos, uv, index, src, sx, sy, step: s };
}

// Slope in degrees at each grid cell (central differences, one side at edges and gaps). NaN in gaps.
export function slopeDegrees(g) {
  const { z, nx, ny, cell } = g, out = new Float32Array(nx * ny);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const k = j * nx + i, h = z[k];
    if (h !== h) { out[k] = NaN; continue; }
    const at = (ii, jj) => { const v = z[jj * nx + ii]; return v === v ? v : h; };
    const il = i > 0 ? i - 1 : i, ir = i < nx - 1 ? i + 1 : i, ju = j > 0 ? j - 1 : j, jd = j < ny - 1 ? j + 1 : j;
    const dx = ir > il ? (at(ir, j) - at(il, j)) / ((ir - il) * cell) : 0, dz = jd > ju ? (at(i, jd) - at(i, ju)) / ((jd - ju) * cell) : 0;
    out[k] = Math.atan(Math.hypot(dx, dz)) * 180 / Math.PI;
  }
  return out;
}

// Slope classes for geohazard screening, upper bound in degrees and colour.
export const SLOPE_CLASSES = [
  [5, [236, 240, 226]], [15, [190, 214, 140]], [25, [247, 214, 96]], [35, [240, 146, 58]], [45, [214, 64, 44]], [91, [120, 26, 40]],
];
export function slopeRGBA(g) {
  const sl = slopeDegrees(g), out = new Uint8ClampedArray(sl.length * 4);
  for (let k = 0; k < sl.length; k++) {
    const d = sl[k];
    if (d !== d) continue;
    const c = SLOPE_CLASSES.find(([top]) => d < top)[1];
    out[4 * k] = c[0]; out[4 * k + 1] = c[1]; out[4 * k + 2] = c[2]; out[4 * k + 3] = 255;
  }
  return out;
}

// Curvature: negative Laplacian of height over a window of `r` cells (smooths lidar noise), in 1/m.
// Positive = convex (crests, noses, scarp tops), negative = concave (hollows, channels, scarp toes).
export function curvature(g, r = 0) {
  const { z, nx, ny, cell } = g;
  const w = r || Math.max(1, Math.round(4 / cell));           // about 4 m either side
  const out = new Float32Array(nx * ny), d = w * cell;
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const k = j * nx + i, h = z[k];
    if (h !== h || i < w || j < w || i >= nx - w || j >= ny - w) { out[k] = NaN; continue; }
    const l = z[k - w], rr = z[k + w], u = z[k - w * nx], dn = z[k + w * nx];
    if (l !== l || rr !== rr || u !== u || dn !== dn) { out[k] = NaN; continue; }
    out[k] = -((l + rr + u + dn - 4 * h) / (d * d));
  }
  return out;
}

// Diverging colours: concave blue, flat pale, convex red, scaled to the 98th percentile of |curvature|.
export function curvatureRGBA(g) {
  const cv = curvature(g), out = new Uint8ClampedArray(cv.length * 4);
  const abs = []; for (let k = 0; k < cv.length; k += Math.max(1, Math.floor(cv.length / 20000))) if (cv[k] === cv[k]) abs.push(Math.abs(cv[k]));
  abs.sort((a, b) => a - b);
  const scale = abs.length ? abs[Math.floor(abs.length * 0.98)] || 1e-6 : 1e-6;
  const neg = [40, 92, 168], mid = [242, 240, 234], pos = [196, 52, 40];
  for (let k = 0; k < cv.length; k++) {
    const c = cv[k];
    if (c !== c) { out[4 * k] = mid[0]; out[4 * k + 1] = mid[1]; out[4 * k + 2] = mid[2]; out[4 * k + 3] = g.z[k] === g.z[k] ? 255 : 0; continue; }
    const t = Math.max(-1, Math.min(1, c / scale)), end = t < 0 ? neg : pos, u = Math.abs(t);
    for (let q = 0; q < 3; q++) out[4 * k + q] = mid[q] + u * (end[q] - mid[q]);
    out[4 * k + 3] = 255;
  }
  return out;
}
