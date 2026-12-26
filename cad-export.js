// DXF for AutoCAD and Civil 3D: contours, a terrain surface, buildings, roads, water, pipelines, names and the person's
// own files, each on its own layer. Real UTM coordinates and true elevations in metres; the vertical exaggeration on
// screen is left out. AC1009 (R12) text, which every version of AutoCAD opens.
import { smoothField } from './contour-stack.js?v=5.21.0';
import { zoneLabel } from './terrain-core.js?v=5.21.0';

// Contour lines of a field, joined into polylines: [{ level, closed, pts: [[x, z], …] }] in local metres.
export function contourLines(f, interval) {
  const { h, sx, sy, cellX, cellY } = f, out = [], links = new Map();   // level → Map(edge → [point, edge, edge])
  const X = i => (i - (sx - 1) / 2) * cellX, Z = j => (j - (sy - 1) / 2) * cellY;
  for (let j = 0; j < sy - 1; j++) for (let i = 0; i < sx - 1; i++) {
    const k = j * sx + i, a = h[k], b = h[k + 1], c = h[k + sx + 1], d = h[k + sx]; if (!(a === a && b === b && c === c && d === d)) continue;
    const lo = Math.min(a, b, c, d), hi = Math.max(a, b, c, d);
    for (let n = Math.ceil(lo / interval); n * interval <= hi; n++) {
      const L = n * interval + 1e-7, up = [a > L, b > L, c > L, d > L]; if (up[0] === up[1] && up[1] === up[2] && up[2] === up[3]) continue;
      // Edges: top and left belong to this cell, right and bottom to its neighbours.
      const E = [[2 * k, a, b, i, j, 1, 0], [2 * (k + 1) + 1, b, c, i + 1, j, 0, 1], [2 * (k + sx), d, c, i, j + 1, 1, 0], [2 * k + 1, a, d, i, j, 0, 1]];
      const cut = [up[0] !== up[1], up[1] !== up[2], up[3] !== up[2], up[0] !== up[3]].map((y, q) => y ? q : -1).filter(q => q >= 0);
      const pairs = cut.length === 2 ? [cut] : (a + b + c + d) / 4 > L === up[0] ? [[0, 1], [2, 3]] : [[0, 3], [1, 2]];
      let M = links.get(n); if (!M) links.set(n, M = new Map());
      const node = q => { const [id, u, v, x, y, dx, dy] = E[q]; let e = M.get(id); if (!e) { const t = (L - u) / (v - u); M.set(id, e = { p: [X(x + dx * t), Z(y + dy * t)], to: [] }); } return [id, e]; };
      for (const [p, q] of pairs) { const [ia, ea] = node(p), [ib, eb] = node(q); ea.to.push(ib); eb.to.push(ia); }
    }
  }
  for (const [n, M] of links) {
    const run = (start, closed) => { const pts = []; let id = start; while (id !== undefined) { const e = M.get(id); if (e.done) break; e.done = true; pts.push(e.p); id = e.to.find(t => !M.get(t).done); } if (pts.length > 1) out.push({ level: n * interval, closed: closed && pts.length > 2, pts }); };
    for (const [id, e] of M) if (!e.done && e.to.length === 1) run(id, false);
    for (const [id, e] of M) if (!e.done) run(id, true);
  }
  return out;
}
// Douglas–Peucker: drops the points a line can do without, to within tol metres.
export function thin(pts, tol) {
  if (pts.length < 3) return pts;
  const keep = new Uint8Array(pts.length), stack = [[0, pts.length - 1]]; keep[0] = keep[pts.length - 1] = 1;
  while (stack.length) {
    const [a, b] = stack.pop(), [x0, z0] = pts[a], dx = pts[b][0] - x0, dz = pts[b][1] - z0, L = Math.hypot(dx, dz); let far = tol, at = 0;
    for (let i = a + 1; i < b; i++) { const d = L > 1e-9 ? Math.abs((pts[i][0] - x0) * dz - (pts[i][1] - z0) * dx) / L : Math.hypot(pts[i][0] - x0, pts[i][1] - z0); if (d > far) { far = d; at = i; } }
    if (at) { keep[at] = 1; stack.push([a, at], [at, b]); }
  }
  return pts.filter((_, i) => keep[i]);
}

const LAYERS = { SURFACE: 252, CONTOUR: 34, 'CONTOUR-INDEX': 32, BUILDINGS: 8, ROADS: 7, RAIL: 6, WATER: 5, STREAMS: 4, PIPELINES: 2, POWER: 1, CUTLINES: 36, NAMES: 3 };
const text = s => String(s || '').replace(/[\x00-\x1f]+/g, ' ').replace(/[^\x20-\x7e]/g, c => '\\U+' + c.charCodeAt(0).toString(16).toUpperCase().padStart(4, '0')).slice(0, 250);
export const layerName = s => (String(s || 'FILE').normalize('NFKD').replace(/[^\w$-]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 31) || 'FILE').toUpperCase();
const aci = hex => { const n = parseInt((hex || '').slice(1), 16) || 0, [r, g, b] = [n >> 16, n >> 8 & 255, n & 255], m = Math.max(r, g, b); return !m ? 7 : r > .75 * m && g > .75 * m && b > .75 * m ? 7 : r === m ? (g > .6 * m ? 2 : b > .5 * m ? 6 : 1) : g === m ? (b > .6 * m ? 4 : 3) : r > .6 * m ? 6 : g > .6 * m ? 4 : 5; };

// M: the model. show: which layers are on. names: [{ name, x, z, kind }]. files: the person's own, in local metres.
export function siteDXF(M, { interval, show = {}, names = [], files = [], groundAt }) {
  const { g } = M, e0 = g.x0 + g.nx * g.cell / 2, n0 = g.y0 - g.ny * g.cell / 2, out = [], parts = [], used = new Map(), extra = new Map();
  const put = (...a) => { for (const v of a) out.push(v); if (out.length > 60000) parts.push(out.splice(0).join('\r\n') + '\r\n'); };
  const E = x => (e0 + x).toFixed(3), N = z => (n0 - z).toFixed(3), on = l => { used.set(l, (used.get(l) || 0) + 1); return l; }, Y = (x, z) => groundAt(x, z) + g.zmin;
  const poly = (layer, pts, { closed = false, flat = null, thick = 0 } = {}) => {        // flat: one elevation for the whole line
    if (pts.length < 2) return; const l = on(layer), three = flat === null;
    put(0, 'POLYLINE', 8, l, 66, 1, 10, '0.0', 20, '0.0', 30, three ? '0.0' : flat.toFixed(3)); if (thick) put(39, thick.toFixed(2)); put(70, (closed ? 1 : 0) + (three ? 8 : 0));
    for (const [x, z, y] of pts) { put(0, 'VERTEX', 8, l, 10, E(x), 20, N(z), 30, three ? y.toFixed(3) : flat.toFixed(3)); if (three) put(70, 32); }
    put(0, 'SEQEND', 8, l);
  };
  // A line on the ground: a point at least every few cells, cut where it leaves the model.
  const step = Math.max(g.cell * 2, 5), drape = (layer, pts, closed) => {
    let run = []; const end = () => { poly(layer, run); run = []; }, add = (x, z) => { const y = Y(x, z); if (y === y) run.push([x, z, y]); else end(); };
    const line = closed ? [...pts, pts[0]] : pts;
    for (let i = 0; i < line.length - 1; i++) { const [ax, az] = line[i], [bx, bz] = line[i + 1], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / step)); for (let k = 0; k < n; k++) add(ax + (bx - ax) * k / n, az + (bz - az) * k / n); }
    add(...line[line.length - 1]); end();
  };
  const label = (layer, x, z, t, size) => { const y = Y(x, z); if (y === y && t) put(0, 'TEXT', 8, on(layer), 10, E(x), 20, N(z), 30, y.toFixed(3), 40, size, 1, text(t)); };
  const size = Math.max(2, Math.round(Math.max(g.frame.width, g.frame.height) / 400));

  // Terrain: 3D faces from the same smoothed ground as the contours.
  const s = smoothField(g, 130, .6), at = (i, j) => s.h[j * s.sx + i], P = (i, j) => [E((i - (s.sx - 1) / 2) * s.cellX), N((j - (s.sy - 1) / 2) * s.cellY), at(i, j).toFixed(3)];
  const face = (a, b, c) => { put(0, '3DFACE', 8, on('SURFACE')); [a, b, c, c].forEach((p, i) => put(10 + i, p[0], 20 + i, p[1], 30 + i, p[2])); };
  for (let j = 0; j < s.sy - 1; j++) for (let i = 0; i < s.sx - 1; i++) { if ([at(i, j), at(i + 1, j), at(i, j + 1), at(i + 1, j + 1)].some(v => v !== v)) continue; face(P(i, j), P(i, j + 1), P(i + 1, j)); face(P(i + 1, j), P(i, j + 1), P(i + 1, j + 1)); }
  const f = smoothField(g, 600, 1.3);
  if (interval > 0) for (const l of contourLines(f, interval)) { const heavy = Math.abs(Math.round(l.level / interval) % 5) === 0, pts = thin(l.closed ? [...l.pts, l.pts[0]] : l.pts, g.cell * .12); if (pts.length > 1 && !(l.closed && pts.length < 4)) poly(heavy ? 'CONTOUR-INDEX' : 'CONTOUR', l.closed ? pts.slice(0, -1) : pts, { closed: l.closed, flat: l.level }); }

  const B = M.ctx?.buildings;
  if (show.buildings && B?.starts) for (let b = 0; b < B.base.length; b++) {
    if (!(B.height[b] > 0)) continue; const pts = []; let cx = 0, cz = 0; for (let q = B.starts[b]; q < B.starts[b + 1]; q++) { pts.push([B.pts[2 * q], B.pts[2 * q + 1]]); cx += B.pts[2 * q]; cz += B.pts[2 * q + 1]; }
    if (pts.length < 3) continue; const y = Y(cx / pts.length, cz / pts.length); if (y === y) poly('BUILDINGS', pts, { closed: true, flat: y, thick: B.height[b] });
  }
  const L = M.ctx?.lines, kinds = { 1: ['ROADS', show.roads], 2: ['STREAMS', show.water], 3: ['STREAMS', show.water], 4: ['RAIL', show.rails], 5: ['CUTLINES', show.rows], 6: ['PIPELINES', show.pipes] };
  if (L?.lk) {
    for (let i = 0; i < L.lk.length; i++) { const k = kinds[L.lk[i]]; if (!k?.[1] || L.lk[i] === 6 && show.pipe && !show.pipe(L.lprops?.[i])) continue; const pts = []; for (let q = L.ls[i]; q < L.ls[i + 1]; q++) pts.push([L.lp[2 * q], L.lp[2 * q + 1]]); if (pts.length > 1) drape(k[0], pts); }
    if (show.water) for (let r = 0; r < L.rpoly.length; r++) if (L.pk[L.rpoly[r]] === 10) { const pts = []; for (let q = L.rs[r]; q < L.rs[r + 1]; q++) pts.push([L.pp[2 * q], L.pp[2 * q + 1]]); if (pts.length > 2) drape('WATER', pts, true); }
  }
  if (show.power) for (const p of M.power?.lines || []) if (p.pts?.length > 1) drape('POWER', p.pts.map(q => Array.isArray(q) ? q : [q.x, q.z]));
  if (show.labels) for (const n of names) label('NAMES', n.x, n.z, n.name, size);
  for (const file of files) {
    const l = layerName(file.name); extra.set(l, aci(file.color));
    for (const it of file.items) { if (!it.pts?.[0]?.length) continue; const [x, z] = it.pts[0][0]; if (it.kind === 'point') { const y = Y(x, z); if (y === y) { put(0, 'POINT', 8, on(l), 10, E(x), 20, N(z), 30, y.toFixed(3)); label(l, x + size / 2, z - size / 2, it.name, size); } } else { for (const r of it.pts) drape(l, r, it.kind === 'area'); label(l, x, z, it.name, size); } }
  }
  put(0, 'ENDSEC', 0, 'EOF'); parts.push(out.join('\r\n') + '\r\n');
  const names2 = [...used.keys()], head = [999, `Terraform. ${g.zone > 0 && g.zone < 100 ? 'NAD83' : 'WGS84'} UTM zone ${zoneLabel(g.zone)}, metres. Elevations are true.`, 0, 'SECTION', 2, 'HEADER', 9, '$ACADVER', 1, 'AC1009', 9, '$INSUNITS', 70, 6, 9, '$PDMODE', 70, 34, 9, '$PDSIZE', 40, size,
    9, '$EXTMIN', 10, g.frame.xmin.toFixed(3), 20, g.frame.ymin.toFixed(3), 30, g.zmin.toFixed(3), 9, '$EXTMAX', 10, g.frame.xmax.toFixed(3), 20, g.frame.ymax.toFixed(3), 30, g.zmax.toFixed(3), 0, 'ENDSEC',
    0, 'SECTION', 2, 'TABLES', 0, 'TABLE', 2, 'LTYPE', 70, 1, 0, 'LTYPE', 2, 'CONTINUOUS', 70, 0, 3, 'Solid line', 72, 65, 73, 0, 40, '0.0', 0, 'ENDTAB', 0, 'TABLE', 2, 'LAYER', 70, names2.length];
  for (const l of names2) head.push(0, 'LAYER', 2, l, 70, 0, 62, LAYERS[l] ?? extra.get(l) ?? 7, 6, 'CONTINUOUS');
  head.push(0, 'ENDTAB', 0, 'ENDSEC', 0, 'SECTION', 2, 'ENTITIES');
  return { blob: new Blob([head.join('\r\n') + '\r\n', ...parts], { type: 'application/dxf' }), layers: Object.fromEntries(used) };
}
