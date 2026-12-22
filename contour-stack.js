// Exploded contour model: the height grid cut into flat sheets, one per contour band, like a laser-cut layer model.
// contourBands(g) returns one entry per band with a triangle soup for the sheet (top face plus riser walls) and the
// contour outline segments. Coordinates match terrain-core meshArrays: x east, y up (metres above zmin), z south.
// Sheet k covers ground with level <= h < level + interval; its top face sits at the band's lower level and its
// walls drop one interval, so with no gap the sheets close into a terraced model of the terrain.
// No three.js here: the viewer turns the arrays into meshes, and the tests run it in Node.

export const CONTOUR_STEPS = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000];

// Smallest step that keeps the band count at or under maxBands.
export function autoInterval(relief, maxBands = 40) {
  for (const s of CONTOUR_STEPS) if (relief / s <= maxBands) return s;
  return CONTOUR_STEPS[CONTOUR_STEPS.length - 1];
}

// Grid step that keeps the sampled grid at or under maxCells on its longer side.
export function sampleStep(nx, ny, maxCells) {
  return Math.max(1, Math.ceil((Math.max(nx, ny) - 1) / maxCells));
}

// Clip a polygon (flat arrays of x, h, z) to h >= cut (keep = 1) or h < cut (keep = -1).
function clip(px, ph, pz, cut, keep) {
  const ox = [], oh = [], oz = [], n = px.length;
  for (let a = 0; a < n; a++) {
    const b = (a + 1) % n;
    const ina = keep > 0 ? ph[a] >= cut : ph[a] < cut, inb = keep > 0 ? ph[b] >= cut : ph[b] < cut;
    if (ina) { ox.push(px[a]); oh.push(ph[a]); oz.push(pz[a]); }
    if (ina !== inb) {
      const t = (cut - ph[a]) / (ph[b] - ph[a]);
      ox.push(px[a] + t * (px[b] - px[a])); oh.push(cut); oz.push(pz[a] + t * (pz[b] - pz[a]));
    }
  }
  return [ox, oh, oz];
}

class Buf {
  constructor() { this.a = new Float32Array(1024); this.n = 0; }
  push3(x, y, z) {
    if (this.n + 3 > this.a.length) { const b = new Float32Array(this.a.length * 2); b.set(this.a); this.a = b; }
    this.a[this.n++] = x; this.a[this.n++] = y; this.a[this.n++] = z;
  }
  out() { return this.a.slice(0, this.n); }
}

// g: { z, nx, ny, cell, zmin, zmax }. Options: interval in metres (0 = auto), maxCells per side, maxBands.
export function contourBands(g, { interval = 0, maxCells = 256, maxBands = 80 } = {}) {
  const { z, nx, ny, cell, zmin, zmax } = g;
  const relief = zmax - zmin;
  if (!(relief > 0) || nx < 2 || ny < 2) return { interval: 0, step: 1, bands: [] };
  let step0 = interval > 0 ? interval : autoInterval(relief);
  while (relief / step0 > maxBands) step0 = CONTOUR_STEPS.find(s => s > step0) ?? step0 * 2;
  const iv = step0;
  const s = sampleStep(nx, ny, maxCells);
  const sx = Math.floor((nx - 1) / s) + 1, sy = Math.floor((ny - 1) / s) + 1;
  const cx = (nx - 1) / 2, cz = (ny - 1) / 2;
  const first = Math.floor(zmin / iv) * iv;                 // absolute elevation of band 0's lower level
  const count = Math.floor((zmax - first) / iv) + 1;
  const sheets = Array.from({ length: count }, () => new Buf()), lines = Array.from({ length: count }, () => new Buf());
  const H = (i, j) => z[(j * s) * nx + i * s];              // absolute height at a sampled node
  const okQuad = (i, j) => {
    if (i < 0 || j < 0 || i >= sx - 1 || j >= sy - 1) return false;
    const a = H(i, j), b = H(i + 1, j), c = H(i, j + 1), d = H(i + 1, j + 1);
    return a === a && b === b && c === c && d === d;
  };
  const top = k => Math.max(first + k * iv, zmin) - zmin;  // sheet top, metres above zmin
  // Riser wall under a segment of sheet k, plus its outline.
  const wall = (k, x0, z0, x1, z1) => {
    const y = top(k), yb = y - iv, b = sheets[k];
    b.push3(x0, y, z0); b.push3(x1, y, z1); b.push3(x1, yb, z1);
    b.push3(x0, y, z0); b.push3(x1, yb, z1); b.push3(x0, yb, z0);
    lines[k].push3(x0, y, z0); lines[k].push3(x1, y, z1);
  };
  const band = h => Math.min(count - 1, Math.max(0, Math.floor((h - first) / iv)));
  const tri = (ax, ah, az, bx, bh, bz, cxx, ch, czz, edgeOut) => {
    const lo = Math.min(ah, bh, ch), hi = Math.max(ah, bh, ch);
    const k0 = band(lo), k1 = band(hi);
    for (let k = k0; k <= k1; k++) {
      const L = first + k * iv, U = L + iv, y = top(k), b = sheets[k];
      let [px, ph, pz] = [[ax, bx, cxx], [ah, bh, ch], [az, bz, czz]];
      if (k > k0) [px, ph, pz] = clip(px, ph, pz, L, 1);
      if (k < k1) [px, ph, pz] = clip(px, ph, pz, U, -1);
      for (let t = 1; t + 1 < px.length; t++) { b.push3(px[0], y, pz[0]); b.push3(px[t], y, pz[t]); b.push3(px[t + 1], y, pz[t + 1]); }
    }
    // Contour crossings inside the triangle: each level is the outer edge of the band above and the inner edge of the band below.
    const P = [[ax, ah, az], [bx, bh, bz], [cxx, ch, czz]];
    for (let k = k0 + 1; k <= k1; k++) {
      const L = first + k * iv, pts = [];
      for (let e = 0; e < 3; e++) {
        const p = P[e], q = P[(e + 1) % 3];
        if ((p[1] < L) !== (q[1] < L)) { const t = (L - p[1]) / (q[1] - p[1]); pts.push(p[0] + t * (q[0] - p[0]), p[2] + t * (q[2] - p[2])); }
      }
      if (pts.length === 4) { wall(k, pts[0], pts[1], pts[2], pts[3]); wall(k - 1, pts[0], pts[1], pts[2], pts[3]); }
    }
    // Outer edges of the model (frame edge or a gap): walls for every band the edge passes through.
    for (const e of edgeOut) {
      const p = P[e], q = P[(e + 1) % 3];
      const kk0 = band(Math.min(p[1], q[1])), kk1 = band(Math.max(p[1], q[1]));
      for (let k = kk0; k <= kk1; k++) {
        const L = first + k * iv, U = L + iv;
        let t0 = 0, t1 = 1;
        if (q[1] !== p[1]) {
          const tl = (L - p[1]) / (q[1] - p[1]), tu = (U - p[1]) / (q[1] - p[1]);
          if (k > kk0) { if (q[1] > p[1]) t0 = Math.max(t0, tl); else t1 = Math.min(t1, tl); }
          if (k < kk1) { if (q[1] > p[1]) t1 = Math.min(t1, tu); else t0 = Math.max(t0, tu); }
        }
        if (t1 <= t0) continue;
        wall(k, p[0] + t0 * (q[0] - p[0]), p[2] + t0 * (q[2] - p[2]), p[0] + t1 * (q[0] - p[0]), p[2] + t1 * (q[2] - p[2]));
      }
    }
  };
  const X = i => (i * s - cx) * cell, Z = j => (j * s - cz) * cell;
  for (let j = 0; j < sy - 1; j++) for (let i = 0; i < sx - 1; i++) {
    if (!okQuad(i, j)) continue;
    const x0 = X(i), x1 = X(i + 1), z0 = Z(j), z1 = Z(j + 1);
    const h00 = H(i, j), h10 = H(i + 1, j), h01 = H(i, j + 1), h11 = H(i + 1, j + 1);
    // Triangle A: 00, 10, 11 (edges: 00-10 north side, 10-11 east side). Triangle B: 00, 11, 01 (11-01 south, 01-00 west).
    const outA = [], outB = [];
    if (!okQuad(i, j - 1)) outA.push(0);
    if (!okQuad(i + 1, j)) outA.push(1);
    if (!okQuad(i, j + 1)) outB.push(1);
    if (!okQuad(i - 1, j)) outB.push(2);
    tri(x0, h00, z0, x1, h10, z0, x1, h11, z1, outA);
    tri(x0, h00, z0, x1, h11, z1, x0, h01, z1, outB);
  }
  const bands = [];
  for (let k = 0; k < count; k++) {
    const pos = sheets[k].out();
    if (!pos.length) continue;
    bands.push({ index: k, level: first + k * iv, top: top(k), pos, lines: lines[k].out() });
  }
  return { interval: iv, step: s, first, count, bands };
}

// Hypsometric colour for band k of n: low ground dark green, through tan, to pale grey at the top. Returns [r, g, b] 0–1.
const RAMP = [[0.20, 0.36, 0.31], [0.42, 0.55, 0.36], [0.72, 0.69, 0.48], [0.78, 0.63, 0.47], [0.91, 0.89, 0.85]];
export function bandColour(k, n) {
  const t = n > 1 ? k / (n - 1) : 0, f = t * (RAMP.length - 1), i = Math.min(RAMP.length - 2, Math.floor(f)), u = f - i;
  return RAMP[i].map((v, c) => v + u * (RAMP[i + 1][c] - v));
}

// Grid texture coordinates for any x, z positions (same convention as meshArrays: u east, v = 1 at the north edge).
export function gridUV(pos, g) {
  const { nx, ny, cell } = g, cx = (nx - 1) / 2, cz = (ny - 1) / 2, n = pos.length / 3, uv = new Float32Array(n * 2);
  for (let v = 0; v < n; v++) {
    uv[2 * v] = (pos[3 * v] / cell + cx) / Math.max(1, nx - 1);
    uv[2 * v + 1] = 1 - (pos[3 * v + 2] / cell + cz) / Math.max(1, ny - 1);
  }
  return uv;
}
// A per-grid-vertex UV set (such as the imagery's Mercator UVs), interpolated at any x, z positions.
export function sampleGridUV(pos, g, grid) {
  const { nx, ny, cell } = g, cx = (nx - 1) / 2, cz = (ny - 1) / 2, n = pos.length / 3, out = new Float32Array(n * 2);
  for (let v = 0; v < n; v++) {
    const fx = Math.max(0, Math.min(nx - 1, pos[3 * v] / cell + cx)), fz = Math.max(0, Math.min(ny - 1, pos[3 * v + 2] / cell + cz));
    const i = Math.min(nx - 2, Math.floor(fx)), j = Math.min(ny - 2, Math.floor(fz)), a = fx - i, b = fz - j, k = j * nx + i;
    for (let q = 0; q < 2; q++)
      out[2 * v + q] = (grid[2 * k + q] * (1 - a) + grid[2 * (k + 1) + q] * a) * (1 - b) + (grid[2 * (k + nx) + q] * (1 - a) + grid[2 * (k + nx + 1) + q] * a) * b;
  }
  return out;
}

// Normals for a sheet's triangles, so a sheet is lit like the terrain it was cut from: flat tops take the terrain's
// own slope at each corner, riser walls their facing. Each normal points to its triangle's front face, because
// double-sided materials turn it round for the back.
export function sheetNormals(pos, g) {
  const { z, nx, ny, cell } = g, cx = (nx - 1) / 2, cz = (ny - 1) / 2, out = new Float32Array(pos.length);
  const at = (i, j, h) => { const v = z[Math.max(0, Math.min(ny - 1, j)) * nx + Math.max(0, Math.min(nx - 1, i))]; return v === v ? v : h; };
  for (let t = 0; t < pos.length; t += 9) {
    if (pos[t + 1] === pos[t + 4] && pos[t + 1] === pos[t + 7]) {
      const up = (pos[t + 5] - pos[t + 2]) * (pos[t + 6] - pos[t]) - (pos[t + 3] - pos[t]) * (pos[t + 8] - pos[t + 2]) >= 0 ? 1 : -1;
      for (let v = t; v < t + 9; v += 3) {
        const i = Math.round(pos[v] / cell + cx), j = Math.round(pos[v + 2] / cell + cz), h = at(i, j, 0);
        const dx = (at(i + 1, j, h) - at(i - 1, j, h)) / (2 * cell), dz = (at(i, j + 1, h) - at(i, j - 1, h)) / (2 * cell), l = up / Math.hypot(dx, 1, dz);
        out[v] = -dx * l; out[v + 1] = l; out[v + 2] = -dz * l;
      }
    } else {
      const ax = pos[t + 3] - pos[t], ay = pos[t + 4] - pos[t + 1], az = pos[t + 5] - pos[t + 2], bx = pos[t + 6] - pos[t], by = pos[t + 7] - pos[t + 1], bz = pos[t + 8] - pos[t + 2];
      const x = ay * bz - az * by, y = az * bx - ax * bz, w = ax * by - ay * bx, l = Math.hypot(x, y, w) || 1;
      for (let v = t; v < t + 9; v += 3) { out[v] = x / l; out[v + 1] = y / l; out[v + 2] = w / l; }
    }
  }
  return out;
}
