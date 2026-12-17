// ---------- 3D mesh ----------
// Vertex arrays for a three.js model of the grid, in metres: x east, y up (height above zmin), z south.
// Quads with a missing corner are left out (circle edges, gaps). Walls drop from every outer edge to the base.
export function meshArrays(g, { baseDepth, z = g.z, comparison = false } = {}) {
  const { nx, ny, cell, zmin, zmax } = g;
  const relief = zmax - zmin, base = -(baseDepth ?? Math.max(8, relief * 0.22));
  const N = nx * ny, cx = (nx - 1) / 2, cz = (ny - 1) / 2;
  const pos = new Float32Array(N * 3), nor = new Float32Array(N * 3), uv = comparison ? null : new Float32Array(N * 2);
  // Comparison surfaces use the same grid. Reuse connectivity only for identical gap masks.
  let shareIndex = comparison;
  const ok = k => !Number.isNaN(z[k]);
  const h = (i, j) => { const k = j * nx + i; return ok(k) ? z[k] - zmin : NaN; };
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const k = j * nx + i, c = h(i, j), y = Number.isNaN(c) ? 0 : c;
    pos[3 * k] = (i - cx) * cell; pos[3 * k + 1] = y; pos[3 * k + 2] = (j - cz) * cell;
    if (shareIndex && Number.isNaN(z[k]) !== Number.isNaN(g.z[k])) shareIndex = false;
    if (uv) { uv[2 * k] = nx > 1 ? i / (nx - 1) : 0; uv[2 * k + 1] = ny > 1 ? 1 - j / (ny - 1) : 0; }
    // Central differences, falling back to one side at edges and gaps.
    let il = i > 0 ? i - 1 : i, ir = i < nx - 1 ? i + 1 : i, ju = j > 0 ? j - 1 : j, jd = j < ny - 1 ? j + 1 : j;
    let hl = h(il, j), hr = h(ir, j), hu = h(i, ju), hd = h(i, jd);
    if (Number.isNaN(hl)) { hl = y; il = i; } if (Number.isNaN(hr)) { hr = y; ir = i; }
    if (Number.isNaN(hu)) { hu = y; ju = j; } if (Number.isNaN(hd)) { hd = y; jd = j; }
    const dx = ir > il ? (hr - hl) / ((ir - il) * cell) : 0, dz = jd > ju ? (hd - hu) / ((jd - ju) * cell) : 0;
    const len = Math.hypot(dx, 1, dz);
    nor[3 * k] = -dx / len; nor[3 * k + 1] = 1 / len; nor[3 * k + 2] = -dz / len;
  }
  if (shareIndex) return { pos, nor, uv, index: null };
  const quad = (i, j) => i >= 0 && j >= 0 && i < nx - 1 && j < ny - 1 &&
    ok(j * nx + i) && ok(j * nx + i + 1) && ok((j + 1) * nx + i) && ok((j + 1) * nx + i + 1);
  let nq = 0; for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) if (quad(i, j)) nq++;
  const index = new Uint32Array(nq * 6); let p = 0;
  const wp = [], wn = [];
  const wall = (ka, kb, nxv, nzv) => {                               // two top vertices, outward normal
    const ax = pos[3 * ka], ay = pos[3 * ka + 1], az = pos[3 * ka + 2], bx = pos[3 * kb], by = pos[3 * kb + 1], bz = pos[3 * kb + 2];
    wp.push(ax, ay, az, bx, by, bz, bx, base, bz, ax, ay, az, bx, base, bz, ax, base, az);
    for (let t = 0; t < 6; t++) wn.push(nxv, 0, nzv);
  };
  for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    if (!quad(i, j)) continue;
    const a = j * nx + i, b = a + 1, c = a + nx, d = c + 1;
    index[p++] = a; index[p++] = c; index[p++] = b; index[p++] = b; index[p++] = c; index[p++] = d;
    if (comparison) continue;
    if (!quad(i, j - 1)) wall(b, a, 0, -1);
    if (!quad(i, j + 1)) wall(c, d, 0, 1);
    if (!quad(i - 1, j)) wall(a, c, -1, 0);
    if (!quad(i + 1, j)) wall(d, b, 1, 0);
  }
  if (comparison) return { pos, nor, uv, index };
  return { pos, nor, uv, index, wallPos: new Float32Array(wp), wallNor: new Float32Array(wn), base, relief,
    width: (nx - 1) * cell, depth: (ny - 1) * cell };
}
