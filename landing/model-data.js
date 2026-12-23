// Turns edmonton.bin and detail.webp into arrays the graphics card can take as they are. Runs in model-worker.js, so the
// page stays free while it works. If workers are blocked, landing.js runs it on the page instead. The format is written by
// tools/landing-bake.py. No three.js here.
export const BASE = -16;                                             // flat underside of the model
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

// Vertex normals for a grid (area weighted), and flat walls from its edge down to BASE.
function surface(W, D, gx, gy, dx, dz, x0, at) {
  const pos = new Float32Array(gx * gy * 3), nor = new Float32Array(gx * gy * 3), idx = new Uint32Array((gx - 1) * (gy - 1) * 6);
  for (let j = 0, k = 0; j < gy; j++) for (let i = 0; i < gx; i++) { pos[k++] = Math.min(W, x0 + i * dx) - W / 2; pos[k++] = at(i, j); pos[k++] = Math.min(D, x0 + j * dz) - D / 2; }
  for (let j = 0, k = 0; j < gy - 1; j++) for (let i = 0; i < gx - 1; i++) { const a = j * gx + i, c = a + gx; idx[k++] = a; idx[k++] = c; idx[k++] = a + 1; idx[k++] = a + 1; idx[k++] = c; idx[k++] = c + 1; }
  for (let t = 0; t < idx.length; t += 3) {
    const a = 3 * idx[t], b = 3 * idx[t + 1], c = 3 * idx[t + 2], ux = pos[c] - pos[b], uy = pos[c + 1] - pos[b + 1], uz = pos[c + 2] - pos[b + 2], vx = pos[a] - pos[b], vy = pos[a + 1] - pos[b + 1], vz = pos[a + 2] - pos[b + 2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; for (const q of [a, b, c]) { nor[q] += x; nor[q + 1] += y; nor[q + 2] += z; }
  }
  for (let k = 0; k < nor.length; k += 3) { const l = Math.hypot(nor[k], nor[k + 1], nor[k + 2]) || 1; nor[k] /= l; nor[k + 1] /= l; nor[k + 2] /= l; }
  const run = []; for (let i = 0; i < gx; i++) run.push(i); for (let j = 1; j < gy; j++) run.push(j * gx + gx - 1); for (let i = gx - 2; i >= 0; i--) run.push((gy - 1) * gx + i); for (let j = gy - 2; j >= 0; j--) run.push(j * gx);
  const wpos = new Float32Array((run.length - 1) * 18), wnor = new Float32Array(wpos.length);
  for (let i = 0, k = 0; i + 1 < run.length; i++) {
    const a = 3 * run[i], c = 3 * run[i + 1], ax = pos[a], ay = pos[a + 1], az = pos[a + 2], cx = pos[c], cy = pos[c + 1], cz = pos[c + 2], l = Math.hypot(cx - ax, cz - az) || 1, n = [(cz - az) / l, 0, -(cx - ax) / l];
    wpos.set([ax, ay, az, cx, cy, cz, ax, BASE, az, cx, cy, cz, cx, BASE, cz, ax, BASE, az], k); for (let q = 0; q < 6; q++, k += 3) wnor.set(n, k);
  }
  return { pos, nor, idx, wpos, wnor };
}

export async function build(buf, picture, small) {
  const zipped = new Uint8Array(buf, 0, 2);
  const raw = zipped[0] === 0x1f && zipped[1] === 0x8b ? await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : buf;
  const n = new Uint32Array(raw, 0, 1)[0], H = JSON.parse(new TextDecoder().decode(new Uint8Array(raw, 4, n)));
  const sec = (k, T, len) => new T(raw, 4 + n + H.secs[k][0], len);
  // planes: low bytes, high bytes, then zigzag back to signed (see tools/landing-bake.py)
  const signed = (k, len, n = 2) => { const p = sec(k, Uint8Array, len * n), o = new Int32Array(len); for (let i = 0; i < len; i++) { let u = p[i] | p[i + len] << 8; if (n > 2) u |= p[i + 2 * len] << 16; o[i] = u & 1 ? -(u + 1) / 2 : u / 2; } return o; };
  const undo = (src, scale) => { const o = new Float32Array(src.length); let a = 0; for (let i = 0; i < o.length; i++) { a += src[i]; o[i] = a * scale; } return o; };
  const { nx, ny, cell } = H, W = nx * cell, D = ny * cell, zi = signed('z', nx * ny), z = new Float32Array(nx * ny);
  for (let j = 0, k = 0; j < ny; j++) for (let i = 0; i < nx; i++, k++) { zi[k] += (i ? zi[k - 1] : 0) + (j ? zi[k - nx] : 0) - (i && j ? zi[k - nx - 1] : 0); z[k] = zi[k] / H.q; }
  const z30 = Float32Array.from(sec('z30', Int16Array, H.n30[0] * H.n30[1]), v => v / H.q);
  const ground = (x, y) => { const fx = clamp(x / cell - .5, 0, nx - 1.001), fy = clamp(y / cell - .5, 0, ny - 1.001), i = fx | 0, j = fy | 0, a = fx - i, c = fy - j, k = j * nx + i, u = z[k] + (z[k + 1] - z[k]) * a, v = z[k + nx] + (z[k + nx + 1] - z[k + nx]) * a; return u + (v - u) * c; };

  // three grey tiles to one texture: east, south, water
  const im = await createImageBitmap(picture, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }), w = im.width, h = im.height / 3, N = w * h, tex = new Uint8Array(N * 4);
  const c = typeof OffscreenCanvas === 'undefined' ? Object.assign(document.createElement('canvas'), { width: w, height: h * 3 }) : new OffscreenCanvas(w, h * 3), cx = c.getContext('2d', { willReadFrequently: true }); cx.drawImage(im, 0, 0); im.close();
  const px = cx.getImageData(0, 0, w, h * 3).data; for (let i = 0; i < N; i++) { tex[4 * i] = px[4 * i]; tex[4 * i + 1] = px[4 * (i + N)]; tex[4 * i + 2] = px[4 * (i + 2 * N)]; tex[4 * i + 3] = 255; }

  const step = small ? 2 : 1, gx = Math.floor((nx - 1) / step) + 1, gy = Math.floor((ny - 1) / step) + 1, s30 = H.s30 * cell;
  const lidar = surface(W, D, gx, gy, cell * step, cell * step, cell / 2, (i, j) => z[j * step * nx + i * step]), coarse = surface(W, D, H.n30[0], H.n30[1], s30, s30, cell / 2, (i, j) => z30[j * H.n30[0] + i]);

  // buildings: positions, the ground under each corner, which building each corner belongs to
  const bx = undo(signed('bx', H.verts), .1), by = undo(signed('by', H.verts), .1), bz = undo(signed('bz', H.verts), .1), bv = sec('bv', Uint16Array, H.buildings), bk = sec('bk', Uint8Array, H.buildings).slice();
  const df = signed('bf', H.tris * 3, 3), f = new Uint32Array(df.length); for (let i = 0, a = 0; i < f.length; i++) f[i] = a += df[i];
  const pos = new Float32Array(H.verts * 3), gy0 = new Float32Array(H.verts), own = new Uint16Array(H.verts), low = new Float32Array(H.buildings);
  for (let i = 0; i < H.verts; i++) { pos[3 * i] = bx[i] - W / 2; pos[3 * i + 1] = by[i]; pos[3 * i + 2] = bz[i] - D / 2; gy0[i] = ground(bx[i], bz[i]) - 1.5; }
  for (let k = 0, i = 0; k < H.buildings; k++) { let m = 1e9; for (const e = i + bv[k]; i < e; i++) { own[i] = k; m = Math.min(m, by[i]); } low[k] = m + 1; }

  // trees: one matrix each
  const tx = undo(signed('tx', H.trees), 2), tz = undo(signed('tz', H.trees), 2), th = Float32Array.from(sec('th', Uint8Array, H.trees), v => v / 4), mat = new Float32Array(H.trees * 16);
  for (let i = 0, k = 0; i < H.trees; i++, k += 16) { const r = clamp(th[i] * .3, 1.8, 5); mat[k] = mat[k + 10] = r; mat[k + 5] = th[i] * .46; mat[k + 12] = tx[i] - W / 2; mat[k + 13] = ground(tx[i], tz[i]); mat[k + 14] = tz[i] - D / 2; mat[k + 15] = 1; }
  return { H, z, z30, tex, w, h, lidar, coarse, bld: { pos, gy0, own, low, bk, f }, trees: { h: th, mat } };
}

// Realistic façades: flat faces, each corner with its height above ground, style and tone.
export function facades({ pos, gy0, own, low, bk, f }) {
  const n = f.length, P = new Float32Array(n * 3), N = new Float32Array(n * 3), D = new Float32Array(n * 3), G = new Float32Array(n), T = new Uint8Array(n);
  for (let i = 0; i < n; i += 3) {
    const [a, b, c] = [3 * f[i], 3 * f[i + 1], 3 * f[i + 2]], ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.hypot(x, y, z) || 1, k = own[f[i]], tone = Math.imul(k + 7, 2654435761) >>> 24;
    for (let e = 0; e < 3; e++) { const q = i + e, s = 3 * f[q]; P[3 * q] = pos[s]; P[3 * q + 1] = pos[s + 1]; P[3 * q + 2] = pos[s + 2]; N[3 * q] = x / l; N[3 * q + 1] = y / l; N[3 * q + 2] = z / l; D[3 * q] = pos[s + 1] - low[k]; D[3 * q + 1] = bk[k]; G[q] = gy0[f[q]]; T[q] = tone; }
  }
  return { P, N, D, G, T };
}
