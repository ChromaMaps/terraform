// Contour sheets: the height grid as a stack of solid sheets, like a laser-cut card model. Sheet k is all the ground
// at or above its contour, so each sheet runs on under the ones above it and nothing shows through when they part.
// Coordinates match terrain-core meshArrays: x east, z south, metres from the model's centre. Heights are left to the
// viewer: a sheet is one unit thick (top at y = 1, underside at y = 0) and is scaled and placed as it moves.
// Contours are drawn from a lightly smoothed copy of the grid without specks, so they read as clean curves.
// No three.js here: the viewer turns the arrays into meshes, and the tests run it in Node.

export const CONTOUR_STEPS = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000];

// Smallest step that keeps the sheet count at or under max.
export function autoInterval(relief, max = 14) {
  for (const s of CONTOUR_STEPS) if (relief / s <= max) return s;
  return CONTOUR_STEPS[CONTOUR_STEPS.length - 1];
}

// Grid step that keeps the sampled grid at or under maxCells on its longer side.
export function sampleStep(nx, ny, maxCells) {
  return Math.max(1, Math.ceil((Math.max(nx, ny) - 1) / maxCells));
}

// The grid resampled to at most maxCells a side over the same ground, averaged and smoothed (sigma in new cells).
// { h, sx, sy, cell } with h NaN in gaps; node (0, 0) and the last node sit on the corners of the original grid.
export function smoothField(g, maxCells = 320, sigma = 1.3) {
  const { z, nx, ny } = g, s = sampleStep(nx, ny, maxCells);
  const sx = Math.max(2, Math.round((nx - 1) / s) + 1), sy = Math.max(2, Math.round((ny - 1) / s) + 1), fx = (nx - 1) / (sx - 1), fy = (ny - 1) / (sy - 1);
  const n = sx * sy, r = s >> 1, valid = new Uint8Array(n);
  let v = new Float32Array(n), w = new Float32Array(n);
  for (let j = 0; j < sy; j++) for (let i = 0; i < sx; i++) {
    const cx = Math.round(i * fx), cy = Math.round(j * fy), c = z[cy * nx + cx], k = j * sx + i;
    if (c !== c) continue;
    let sum = 0, m = 0;
    for (let b = Math.max(0, cy - r); b <= Math.min(ny - 1, cy + r); b++) for (let a = Math.max(0, cx - r); a <= Math.min(nx - 1, cx + r); a++) { const q = z[b * nx + a]; if (q === q) { sum += q; m++; } }
    valid[k] = 1; v[k] = sum / m; w[k] = 1;
  }
  const R = Math.ceil(sigma * 2.5), kern = Array.from({ length: R + 1 }, (_, d) => Math.exp(-d * d / (2 * sigma * sigma)));
  for (const [step, len, other] of [[1, sx, sy], [sx, sy, sx]]) {              // one pass each way; gaps carry no weight
    const v2 = new Float32Array(n), w2 = new Float32Array(n), across = step === 1 ? sx : 1;
    for (let o = 0; o < other; o++) for (let i = 0; i < len; i++) {
      const k = o * across + i * step; let sum = 0, m = 0;
      for (let d = -R; d <= R; d++) { const q = i + d; if (q < 0 || q >= len) continue; const p = o * across + q * step, c = kern[Math.abs(d)] * w[p]; sum += c * v[p]; m += c; }
      if (m > 0) { v2[k] = sum / m; w2[k] = 1; }
    }
    v = v2; w = w2;
  }
  for (let k = 0; k < n; k++) if (!valid[k]) v[k] = NaN;
  return { h: v, sx, sy, cellX: fx * g.cell, cellY: fy * g.cell };
}

// Level off islands and hollows of fewer than minCells nodes at a contour, so no specks float or gape.
export function dropSpecks(f, level, minCells) {
  const { h, sx, sy } = f, seen = new Uint8Array(h.length), stack = [], eps = Math.max(1e-3, Math.abs(level) * 1e-6);
  for (let k0 = 0; k0 < h.length; k0++) {
    if (seen[k0] || h[k0] !== h[k0]) continue;
    const above = h[k0] >= level, part = [k0]; let edge = false;
    seen[k0] = 1; stack.push(k0);
    while (stack.length) {
      const k = stack.pop(), i = k % sx, j = (k - i) / sx;
      if (i === 0 || j === 0 || i === sx - 1 || j === sy - 1) edge = true;
      for (const q of [i > 0 ? k - 1 : -1, i < sx - 1 ? k + 1 : -1, j > 0 ? k - sx : -1, j < sy - 1 ? k + sx : -1]) {
        if (q < 0 || seen[q] || h[q] !== h[q] || (h[q] >= level) !== above) continue;
        seen[q] = 1; stack.push(q); if (part.length < minCells) part.push(q); else part.big = true;
      }
    }
    if (part.big || part.length >= minCells * (edge ? 0.5 : 1)) continue;
    for (const k of part) h[k] = above ? level - eps : level + eps;
  }
}

class Buf {
  constructor() { this.a = new Float32Array(4096); this.n = 0; }
  push3(x, y, z) {
    if (this.n + 3 > this.a.length) { const b = new Float32Array(this.a.length * 2); b.set(this.a); this.a = b; }
    this.a[this.n++] = x; this.a[this.n++] = y; this.a[this.n++] = z;
  }
  out() { return this.a.slice(0, this.n); }
}

// g: { z, nx, ny, cell, zmin, zmax }. Returns { interval, first, field, sheets: [{ index, level, pos, nor, lines, box }] },
// lowest first. Sheet 0 is the whole ground. pos and nor are triangles (tops face up, edges face out); lines are the
// contour itself as segments at y = 1; box is [x0, z0, x1, z1].
export function contourSheets(g, { interval = 0, maxCells = 320, maxSheets = 40, sigma = 1.3, minCells = 40 } = {}) {
  const f = smoothField(g, maxCells, sigma), { h, sx, sy, cellX, cellY } = f;
  let lo = Infinity, hi = -Infinity;
  for (const v of h) if (v === v) { if (v < lo) lo = v; if (v > hi) hi = v; }
  if (!(hi > lo)) return { interval: 0, first: 0, field: f, sheets: [] };
  let iv = interval > 0 ? interval : autoInterval(hi - lo);
  while ((hi - lo) / iv > maxSheets - 2) iv = CONTOUR_STEPS.find(s => s > iv) ?? iv * 2;
  const first = Math.floor(lo / iv) * iv, count = Math.floor((hi - first) / iv) + 1;
  for (let k = 1; k < count; k++) dropSpecks(f, first + k * iv, minCells);
  const X = i => (i - (sx - 1) / 2) * cellX, Z = j => (j - (sy - 1) / 2) * cellY;
  const whole = new Uint8Array(sx * sy);                            // cells with ground at all four corners
  for (let j = 0; j < sy - 1; j++) for (let i = 0; i < sx - 1; i++) { const q = j * sx + i, t = h[q] + h[q + 1] + h[q + sx] + h[q + sx + 1]; whole[q] = t === t ? 1 : 0; }
  const quad = (i, j) => i >= 0 && j >= 0 && i < sx - 1 && j < sy - 1 && whole[j * sx + i] === 1;
  // Outward direction at a contour point: downhill, blended between nodes so edges are lit as smooth curves.
  const grad = (i, j) => {
    const c = h[j * sx + i], at = (a, b) => { const v = h[Math.max(0, Math.min(sy - 1, b)) * sx + Math.max(0, Math.min(sx - 1, a))]; return v === v ? v : c; };
    return [(at(i - 1, j) - at(i + 1, j)) / cellX, (at(i, j - 1) - at(i, j + 1)) / cellY];
  };
  const sheets = [];
  for (let k = 0; k < count; k++) {
    const L = k ? first + k * iv : -Infinity, pos = new Buf(), nor = new Buf(), lines = new Buf(), box = [Infinity, Infinity, -Infinity, -Infinity];
    const top = (a, b, c) => { for (const p of [a, b, c]) { pos.push3(p[0], 1, p[1]); nor.push3(0, 1, 0); if (p[0] < box[0]) box[0] = p[0]; if (p[1] < box[1]) box[1] = p[1]; if (p[0] > box[2]) box[2] = p[0]; if (p[1] > box[3]) box[3] = p[1]; } };
    // Edge from p to q, with outward directions np and nq; wound to face outward.
    const side = (p, q, np, nq) => {
      if ((q[1] - p[1]) * (np[0] + nq[0]) - (q[0] - p[0]) * (np[1] + nq[1]) > 0) { [p, q] = [q, p]; [np, nq] = [nq, np]; }
      for (const [v, y, m] of [[p, 1, np], [p, 0, np], [q, 0, nq], [p, 1, np], [q, 0, nq], [q, 1, nq]]) { pos.push3(v[0], y, v[1]); nor.push3(m[0], 0, m[1]); }
    };
    const unit = (x, y) => { const l = Math.hypot(x, y); return l > 1e-9 ? [x / l, y / l] : null; };
    const outer = (A, B, m) => {                                    // frame edge or gap: where the ground is at or above L
      const a = A[2] >= L, b = B[2] >= L; if (!a && !b) return;
      const cut = () => { const t = (L - A[2]) / (B[2] - A[2]); return [A[0] + t * (B[0] - A[0]), A[1] + t * (B[1] - A[1])]; };
      side(a ? A : cut(), b ? B : cut(), m, m);
    };
    for (let j = 0; j < sy - 1; j++) {
      let run = -1;
      const flush = i => { if (run < 0) return; const e = 0.03 * cellY, x0 = X(run), x1 = X(i), z0 = Z(j) - e, z1 = Z(j + 1) + e; top([x0, z0], [x0, z1], [x1, z1]); top([x0, z0], [x1, z1], [x1, z0]); run = -1; };   // a hair of overlap between rows: no pinholes
      for (let i = 0; i < sx - 1; i++) {
        if (!quad(i, j)) { flush(i); continue; }
        const q = j * sx + i, n = (h[q] >= L) + (h[q + sx] >= L) + (h[q + sx + 1] >= L) + (h[q + 1] >= L);
        if (!n) { flush(i); continue; }
        if (n === 4 && quad(i - 1, j) && quad(i + 1, j) && quad(i, j - 1) && quad(i, j + 1)) { if (run < 0) run = i; else if (i - run >= 24) flush(i), run = i; continue; }
        const c = [[X(i), Z(j), h[q], i, j], [X(i), Z(j + 1), h[q + sx], i, j + 1], [X(i + 1), Z(j + 1), h[q + sx + 1], i + 1, j + 1], [X(i + 1), Z(j), h[q + 1], i + 1, j]];
        if (!quad(i - 1, j)) outer(c[0], c[1], [-1, 0]);
        if (!quad(i + 1, j)) outer(c[2], c[3], [1, 0]);
        if (!quad(i, j - 1)) outer(c[3], c[0], [0, -1]);
        if (!quad(i, j + 1)) outer(c[1], c[2], [0, 1]);
        if (n === 4) { if (run < 0) run = i; continue; }
        flush(i);
        for (const t of [[c[0], c[1], c[2]], [c[0], c[2], c[3]]]) {
          const keep = [], cuts = [];
          for (let e = 0; e < 3; e++) {
            const p = t[e], r = t[(e + 1) % 3], a = p[2] >= L, b = r[2] >= L;
            if (a) keep.push(p);
            if (a !== b) {
              const u = (L - p[2]) / (r[2] - p[2]), ga = grad(p[3], p[4]), gb = grad(r[3], r[4]);
              const x = [p[0] + u * (r[0] - p[0]), p[1] + u * (r[1] - p[1])];
              x.out = unit(ga[0] + u * (gb[0] - ga[0]), ga[1] + u * (gb[1] - ga[1]));
              keep.push(x); cuts.push(x);
            }
          }
          for (let v = 1; v + 1 < keep.length; v++) top(keep[0], keep[v], keep[v + 1]);
          if (cuts.length === 2) {
            const [p, r] = cuts, inside = t.find(v => v[2] >= L), flat = unit(r[1] - p[1], p[0] - r[0]);
            if (!flat) continue;
            const s = flat[0] * (inside[0] - p[0]) + flat[1] * (inside[1] - p[1]) > 0 ? -1 : 1, face = [flat[0] * s, flat[1] * s];
            const pick = d => d && d[0] * face[0] + d[1] * face[1] > 0.2 ? d : face;
            side(p, r, pick(p.out), pick(r.out));
            lines.push3(p[0], 1, p[1]); lines.push3(r[0], 1, r[1]);
          }
        }
      }
      flush(sx - 1);
    }
    if (pos.n) sheets.push({ index: k, level: first + k * iv, pos: pos.out(), nor: nor.out(), lines: lines.out(), box });
  }
  // How much of the model's outer edge the sheets reach on average: near 0 for a lone peak, near 1 for a plateau.
  let reach = 0, seen = 0;
  const rim = q => { const v = h[q]; if (v !== v) return; seen++; reach += Math.max(0, Math.min(count - 1, Math.floor((v - first) / iv))); };
  for (let i = 0; i < sx; i++) { rim(i); rim((sy - 1) * sx + i); }
  for (let j = 1; j < sy - 1; j++) { rim(j * sx); rim(j * sx + sx - 1); }
  return { interval: iv, first, field: f, sheets, edgeShare: seen && count > 1 ? reach / seen / (count - 1) : 0 };
}

// The ground pulled in by `inset` metres on every side: each node takes the lowest ground within reach, and there is none
// past the model's edge or in gaps. A contour of this field is the same contour of the ground, moved inward and closed.
export function shrinkField(f, inset) {
  const { h, sx, sy, cellX, cellY } = f, LOW = -1e4, n = sx * sy, rx = Math.max(1, Math.round(inset / cellX)), ry = Math.max(1, Math.round(inset / cellY));
  let v = new Float32Array(n); for (let k = 0; k < n; k++) v[k] = h[k] === h[k] ? h[k] : LOW;
  // Reach along rows and columns, then along both diagonals: close to a circle.
  const pass = (di, dj, r) => {
    const o = new Float32Array(n);
    for (let j = 0; j < sy; j++) for (let i = 0; i < sx; i++) {
      let m = Infinity;
      for (let d = -r; d <= r; d++) { const x = i + d * di, y = j + d * dj, q = x < 0 || y < 0 || x >= sx || y >= sy ? LOW : v[y * sx + x]; if (q < m) m = q; }
      o[j * sx + i] = m;
    }
    v = o;
  };
  const line = Math.SQRT2 - 1, part = r => Math.max(1, Math.round(r * line)), diag = Math.max(1, Math.round(Math.min(rx, ry) * (1 - line) / 2 * Math.SQRT2 / 1.2));
  pass(1, 0, part(rx)); pass(0, 1, part(ry)); pass(1, 1, diag); pass(1, -1, diag);
  return { h: v, sx, sy, cellX, cellY };
}

// The core under a sheet: an upright wall along a contour of the shrunk ground, drawn in the gap below the sheet so that
// nothing shows through the stack from any side. One unit tall (y 0 to 1), facing out. Returns { pos, nor }.
export function coreWalls(core, level) {
  const { h, sx, sy, cellX, cellY } = core, X = i => (i - (sx - 1) / 2) * cellX, Z = j => (j - (sy - 1) / 2) * cellY, pos = [], nor = [];
  const at = (i, j) => h[Math.max(0, Math.min(sy - 1, j)) * sx + Math.max(0, Math.min(sx - 1, i))], lim = v => Math.max(level - 50, Math.min(level + 50, v));
  const slope = (x, z) => {                                          // outward direction, from a wide stencil so the wall shades as a curve
    const i = Math.round(x / cellX + (sx - 1) / 2), j = Math.round(z / cellY + (sy - 1) / 2); let gx = 0, gz = 0;
    for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) { const v = lim(at(i + a, j + b)); gx -= a * v; gz -= b * v; }
    const l = Math.hypot(gx, gz); return l > 1e-6 ? [gx / l, gz / l] : null;
  };
  for (let j = 0; j < sy - 1; j++) for (let i = 0; i < sx - 1; i++) {
    const q = j * sx + i, m = (h[q] >= level) + (h[q + 1] >= level) + (h[q + sx] >= level) + (h[q + sx + 1] >= level);
    if (!m || m === 4) continue;
    const c = [[X(i), Z(j), h[q]], [X(i), Z(j + 1), h[q + sx]], [X(i + 1), Z(j + 1), h[q + sx + 1]], [X(i + 1), Z(j), h[q + 1]]];
    for (const t of [[c[0], c[1], c[2]], [c[0], c[2], c[3]]]) {
      const cut = [];
      for (let e = 0; e < 3; e++) { const a = t[e], b = t[(e + 1) % 3]; if ((a[2] >= level) !== (b[2] >= level)) { const u = (level - a[2]) / (b[2] - a[2]); cut.push([a[0] + u * (b[0] - a[0]), a[1] + u * (b[1] - a[1])]); } }
      if (cut.length !== 2) continue;
      let [a, b] = cut; const inside = t.find(v => v[2] >= level), l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (l < 1e-9) continue;
      let face = [-(b[1] - a[1]) / l, (b[0] - a[0]) / l];
      if (face[0] * (inside[0] - a[0]) + face[1] * (inside[1] - a[1]) > 0) { face = [-face[0], -face[1]]; [a, b] = [b, a]; }
      const pick = p => { const d = slope(p[0], p[1]); return d && d[0] * face[0] + d[1] * face[1] > 0.2 ? d : face; }, na = pick(a), nb = pick(b);
      for (const [v, y, d] of [[a, 1, na], [a, 0, na], [b, 0, nb], [a, 1, na], [b, 0, nb], [b, 1, nb]]) { pos.push(v[0], y, v[1]); nor.push(d[0], 0, d[1]); }
    }
  }
  return { pos: new Float32Array(pos), nor: new Float32Array(nor) };
}

// Smoothed ground height at x, z (metres from the centre), or NaN off the model.
export function fieldAt(f, x, z) {
  const fx = x / f.cellX + (f.sx - 1) / 2, fz = z / f.cellY + (f.sy - 1) / 2;
  if (!(fx >= 0 && fz >= 0 && fx <= f.sx - 1 && fz <= f.sy - 1)) return NaN;
  const i = Math.min(f.sx - 2, Math.floor(fx)), j = Math.min(f.sy - 2, Math.floor(fz)), a = fx - i, b = fz - j, k = j * f.sx + i;
  return (f.h[k] * (1 - a) + f.h[k + 1] * a) * (1 - b) + (f.h[k + f.sx] * (1 - a) + f.h[k + f.sx + 1] * a) * b;
}

// How a stack of n sheets comes apart, for progress p: 0 together and flat, 1 apart, a little over 1 while it bounces.
// The sheets first gain their thickness, lowest first; then gaps open from the top down. Returns the top of each sheet
// and its thickness, given a full thickness and a full gap.
const ease = t => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
export function stackHeights(n, p, thick, gap) {
  const top = new Float32Array(n), th = new Float32Array(n);
  let y = 0;
  for (let k = 0; k < n; k++) {
    const u = n > 1 ? k / (n - 1) : 0;
    th[k] = thick * ease((p - 0.2 * u) / 0.34);
    y += th[k] + (k ? gap * (ease((p - 0.24 - 0.26 * (1 - u)) / 0.5) + Math.max(0, p - 1) * 1.4) : 0);
    top[k] = y;
  }
  return { top, th };
}

// Elevation colour for sheet k of n: low ground dark green, through tan, to pale grey at the top. Returns [r, g, b] 0–1.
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
