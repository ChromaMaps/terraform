// Turns surfaces into closed solids for 3D printing: every triangle faces out, and there are no open edges.
// Works on plain arrays: pos (x, y, z for each point) and idx (three points for each triangle). No three.js here.

// Points at the same place (within tol) become one.
export function weld(pos, idx, tol = 1e-3) {
  const n = pos.length / 3, bits = Math.ceil(Math.log2(Math.max(16, n * 2))), size = 1 << bits, slot = new Int32Array(size).fill(-1), to = new Int32Array(n), out = []; let m = 0;
  const q = new Int32Array(pos.length); for (let i = 0; i < q.length; i++) q[i] = Math.round(pos[i] / tol);
  const kept = new Int32Array(n);
  for (let i = 0; i < n; i++) {
    const x = q[3 * i], y = q[3 * i + 1], z = q[3 * i + 2]; let h = (Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791)) >>> (32 - bits);
    for (;;) { const k = slot[h]; if (k < 0) { slot[h] = m; kept[m] = i; to[i] = m++; break; } const o = kept[k]; if (q[3 * o] === x && q[3 * o + 1] === y && q[3 * o + 2] === z) { to[i] = k; break; } h = h + 1 & size - 1; }
  }
  const p = new Float64Array(3 * m); for (let k = 0; k < m; k++) for (let a = 0; a < 3; a++) p[3 * k + a] = pos[3 * kept[k] + a];
  for (let t = 0; t < idx.length; t += 3) { const a = to[idx[t]], b = to[idx[t + 1]], c = to[idx[t + 2]]; if (a !== b && b !== c && a !== c) out.push(a, b, c); }
  return { pos: p, idx: Uint32Array.from(out) };
}

// Edges that only one triangle uses, in the direction that triangle runs along them.
export function openEdges(idx, points) {
  const seen = new Map(), key = (a, b) => a * points + b;
  for (let t = 0; t < idx.length; t += 3) for (let e = 0; e < 3; e++) { const a = idx[t + e], b = idx[t + (e + 1) % 3], back = key(b, a), n = seen.get(back); if (n) { if (n === 1) seen.delete(back); else seen.set(back, n - 1); } else { const k = key(a, b); seen.set(k, (seen.get(k) || 0) + 1); } }
  const out = []; for (const [k, n] of seen) for (let i = 0; i < n; i++) out.push([Math.floor(k / points), k % points]); return out;
}

// A sheet of ground becomes a block: walls down to `base` from its edges, and a floor.
export function block(pos, idx, base) {
  const w = weld(pos, idx), n = w.pos.length / 3, rim = openEdges(w.idx, n), low = new Map(), p = [], t = [];
  let x = 0, z = 0; const under = a => { let k = low.get(a); if (k === undefined) { k = n + p.length / 3; low.set(a, k); p.push(w.pos[3 * a], base, w.pos[3 * a + 2]); x += w.pos[3 * a]; z += w.pos[3 * a + 2]; } return k; };
  for (const [a, b] of rim) { const c = under(a), d = under(b); t.push(b, a, c, b, c, d); }
  const mid = n + p.length / 3, m = low.size || 1; p.push(x / m, base, z / m); for (const [a, b] of rim) t.push(low.get(b), low.get(a), mid);
  return outward(join(w.pos, p), join(w.idx, t, Uint32Array));
}

// Any other surface: each separate piece gets its holes closed.
export function closed(pos, idx) {
  const w = weld(pos, idx), n = w.pos.length / 3, own = pieces(w.idx, n), rims = new Map(), p = [], t = [];
  for (const e of openEdges(w.idx, n)) { const k = own[e[0]]; let r = rims.get(k); if (!r) rims.set(k, r = []); r.push(e); }
  for (const r of rims.values()) for (const loop of loops(r)) { let c = [0, 0, 0]; for (const [a] of loop) for (let q = 0; q < 3; q++) c[q] += w.pos[3 * a + q] / loop.length; const mid = n + p.length / 3; p.push(...c); for (const [a, b] of loop) t.push(b, a, mid); }
  return outward(join(w.pos, p), join(w.idx, t, Uint32Array));
}
function loops(edges) {
  const from = new Map(), out = []; for (const e of edges) { const l = from.get(e[0]); if (l) l.push(e); else from.set(e[0], [e]); }
  for (const first of edges) { if (first.done) continue; const loop = []; let e = first; while (e && !e.done) { e.done = true; loop.push(e); e = from.get(e[1])?.find(q => !q.done); } out.push(loop); }
  return out;
}
const join = (a, b, T = Float64Array) => { const o = new T(a.length + b.length); o.set(a); o.set(b, a.length); return o; };
function pieces(idx, n) {
  const up = new Int32Array(n); for (let i = 0; i < n; i++) up[i] = i; const root = a => { while (up[a] !== a) a = up[a] = up[up[a]]; return a; };
  for (let t = 0; t < idx.length; t += 3) { const a = root(idx[t]), b = root(idx[t + 1]); up[a] = b; const c = root(idx[t + 2]); up[root(b)] = c; }
  for (let i = 0; i < n; i++) up[i] = root(i); return up;
}
// Pieces that are inside out (volume below nothing) are turned.
function outward(pos, idx) {
  const own = pieces(idx, pos.length / 3), vol = new Float64Array(pos.length / 3);
  for (let t = 0; t < idx.length; t += 3) {
    const o = own[idx[t]], r = 3 * o, a = 3 * idx[t], b = 3 * idx[t + 1], c = 3 * idx[t + 2], ax = pos[a] - pos[r], ay = pos[a + 1] - pos[r + 1], az = pos[a + 2] - pos[r + 2], bx = pos[b] - pos[r], by = pos[b + 1] - pos[r + 1], bz = pos[b + 2] - pos[r + 2], cx = pos[c] - pos[r], cy = pos[c + 1] - pos[r + 1], cz = pos[c + 2] - pos[r + 2];
    vol[o] += ax * (by * cz - bz * cy) + ay * (bz * cx - bx * cz) + az * (bx * cy - by * cx);
  }
  for (let t = 0; t < idx.length; t += 3) if (vol[own[idx[t]]] < 0) { const k = idx[t + 1]; idx[t + 1] = idx[t + 2]; idx[t + 2] = k; }
  return { pos, idx };
}

// Binary STL. Up is y in the parts and z in the file; north stays north. scale: file units (mm) for each metre.
export function writeSTL(parts, scale, floor) {
  const n = parts.reduce((s, p) => s + p.idx.length / 3, 0), buf = new ArrayBuffer(84 + 50 * n), v = new DataView(buf); new Uint8Array(buf).set(new TextEncoder().encode('Terraform, millimetres, z up'), 0); v.setUint32(80, n, true); let o = 84;
  for (const { pos, idx } of parts) for (let t = 0; t < idx.length; t += 3) {
    const P = [0, 1, 2].map(e => { const k = 3 * idx[t + e]; return [pos[k] * scale, -pos[k + 2] * scale, (pos[k + 1] - floor) * scale]; }), [a, b, c] = P, ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.hypot(x, y, z) || 1; v.setFloat32(o, x / l, true); v.setFloat32(o + 4, y / l, true); v.setFloat32(o + 8, z / l, true); o += 12;
    for (const q of P) { v.setFloat32(o, q[0], true); v.setFloat32(o + 4, q[1], true); v.setFloat32(o + 8, q[2], true); o += 12; } o += 2;
  }
  return buf;
}
