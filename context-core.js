// Terraform context core — buildings, roads and water for a built grid, in model coordinates.
//   Buildings: Overture Maps (OpenStreetMap + Microsoft / Google / Esri footprints), heights from lidar
//              (surface model minus ground), else the footprint's own height, else 6 m.
//   Roads, water: OpenStreetMap via OpenFreeMap vector tiles.
//   Streams, lakes, wetlands in Alberta: Government of Alberta base hydrography (Open Government Licence – Alberta).
// Model coordinates: x east, z south, metres from the grid centre (as terrain-core meshArrays).

import { PMTiles, FileSource } from 'https://cdn.jsdelivr.net/npm/pmtiles@4.3.0/+esm';
import { VectorTile } from 'https://cdn.jsdelivr.net/npm/@mapbox/vector-tile@2.0.3/+esm';
import Pbf from 'https://cdn.jsdelivr.net/npm/pbf@4.0.1/+esm';
import { toUTM, gridCorners } from './terrain-core.js?v=0.6.10';
import { ChunkedSource } from './chunked-source.js?v=0.6.10';

export const OVERTURE_BUILDINGS = 'https://overturemaps-extras-us-west-2.s3.us-west-2.amazonaws.com/tiles/2026-11-18.0/buildings.pmtiles';
export const OPENFREEMAP = 'https://tiles.openfreemap.org/planet';
export const AB_HYDRO = 'https://geospatial.alberta.ca/titan/rest/services/environment/base_water_feature/MapServer';

const ROAD_WIDTH = { motorway: 16, trunk: 14, primary: 12, secondary: 10, tertiary: 8, minor: 7, service: 4.5, track: 3.5, path: 1.8, rail: 3, transit: 3 };
export const AB_CUTLINES = 'https://geospatial.alberta.ca/titan/rest/services/base_access/base_access_cutline_trail/MapServer/0';
export const KIND = { road: 1, stream: 2, intermittent: 3, rail: 4, cutline: 5, pipeline: 6, water: 10, wetland: 11,
  // land use and land cover (OpenStreetMap via OpenFreeMap), painted as muted tints in the Model look
  residential: 20, commercial: 21, industrial: 22, institutional: 23, park: 24, grass: 25, farmland: 26, wood: 27, bare: 28 };
const LANDUSE = { residential: 20, suburb: 20, neighbourhood: 20, quarter: 20, commercial: 21, retail: 21, industrial: 22, garages: 22, railway: 22, military: 22,
  school: 23, university: 23, college: 23, kindergarten: 23, hospital: 23, library: 23, cemetery: 24, stadium: 24, pitch: 24, playground: 24, track: 24, theme_park: 24, zoo: 24 };
const LANDCOVER = { grass: 25, farmland: 26, wood: 27, sand: 28, rock: 28 };
// Cleared width assumed for each right-of-way type, metres.
export const ROW_WIDTH = { cutline: 6, pipeline: 20 };

// Pipelines: AER pipelines as PMTiles (built by GeoDesk), built in as data/pipelines.pmtiles.part0, .part1 … listed in
// data/pipelines.json (GitHub Pages' 100 MB file limit), read by range requests: only the tiles a site needs.
export const PIPELINES_MANIFEST = new URL('./data/pipelines.json', import.meta.url).href.replace(/\?.*$/, '');
let pipelinesTiles = null, builtIn = null;
export function setPipelinesFile(file) { pipelinesTiles = file ? new PMTiles(new FileSource(file)) : null; return !!file; }
function pipelinesSource() {
  if (pipelinesTiles) return Promise.resolve(pipelinesTiles);
  return builtIn ??= (async () => { const p = new PMTiles(await ChunkedSource.open(PIPELINES_MANIFEST)); await p.getHeader(); return p; })().catch(() => null);
}

let overture = null;
const tileCache = new Map();

// Model-space converter for a grid.
function localizer(g) {
  const cx = (g.nx - 1) / 2, cz = (g.ny - 1) / 2;
  return (lon, lat) => {
    const [e, n] = toUTM(g.zone, lon, lat);
    return [e - g.x0 - g.cell / 2 - cx * g.cell, g.y0 - g.cell / 2 - n - cz * g.cell];
  };
}

// Area to fetch for: the frame itself when known, so a prefetch at Build start (frame only) asks for exactly
// the tiles and queries the context step asks for later.
const area = g => g.frame ? { x0: g.frame.xmin, y0: g.frame.ymax, nx: g.frame.width, ny: g.frame.height, cell: 1, zone: g.frame.zone } : g;
const memo = new Map();
const once = (key, make) => { if (!memo.has(key)) memo.set(key, make().catch(err => { memo.delete(key); throw err; })); return memo.get(key); };

function tileRange(g, z) {
  const c = gridCorners(area(g)), lons = c.map(p => p[0]), lats = c.map(p => p[1]), n = 2 ** z;
  const tx = lon => Math.floor((lon + 180) / 360 * n);
  const ty = lat => { const s = Math.sin(lat * Math.PI / 180); return Math.floor((0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * n); };
  const out = [];
  for (let y = ty(Math.max(...lats)); y <= ty(Math.min(...lats)); y++) for (let x = tx(Math.min(...lons)); x <= tx(Math.max(...lons)); x++) out.push([z, x, y]);
  return out;
}

async function openFreeMapTile(z, x, y) {
  const key = `ofm/${z}/${x}/${y}`;
  if (!tileCache.has(key)) tileCache.set(key, (async () => {
    if (!openFreeMapTile.tpl) openFreeMapTile.tpl = (await (await fetch(OPENFREEMAP)).json()).tiles[0];
    const r = await fetch(openFreeMapTile.tpl.replace('{z}', z).replace('{x}', x).replace('{y}', y));
    if (!r.ok) return null;
    return new VectorTile(new Pbf(new Uint8Array(await r.arrayBuffer())));
  })().catch(() => null));
  return tileCache.get(key);
}
async function overtureTile(z, x, y) {
  const key = `ov/${z}/${x}/${y}`;
  if (!tileCache.has(key)) tileCache.set(key, (async () => {
    overture ??= new PMTiles(OVERTURE_BUILDINGS);
    const r = await overture.getZxy(z, x, y);
    return r ? new VectorTile(new Pbf(new Uint8Array(r.data))) : null;
  })().catch(() => null));
  return tileCache.get(key);
}

// Point in polygon (ring of [x, z]).
function inside(ring, x, z) {
  let c = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, zi] = ring[i], [xj, zj] = ring[j];
    if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) c = !c;
  }
  return c;
}

// Grid value at model point (nearest cell); NaN outside.
function gridAt(g, arr, x, z) {
  const i = Math.round(x / g.cell + (g.nx - 1) / 2), j = Math.round(z / g.cell + (g.ny - 1) / 2);
  if (i < 0 || j < 0 || i >= g.nx || j >= g.ny) return NaN;
  return arr[j * g.nx + i];
}

// ---------- buildings ----------
const polyArea = r => { let a = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += (r[j][0] + r[i][0]) * (r[j][1] - r[i][1]); return Math.abs(a) / 2; };
const polyPerim = r => { let p = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) p += Math.hypot(r[i][0] - r[j][0], r[i][1] - r[j][1]); return p; };
function hull(pts) {
  const p = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]); if (p.length < 3) return p;
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo = [], up = [];
  for (const q of p) { while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
  for (let i = p.length - 1; i >= 0; i--) { const q = p[i]; while (up.length >= 2 && cross(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop(); up.push(q); }
  return lo.slice(0, -1).concat(up.slice(0, -1));
}
// Minimum-area oriented rectangle: { cx, cz, ux, uz (long axis), hl, hw }.
function obb(pts) {
  const h = hull(pts); let best = null;
  for (let i = 0; i < h.length; i++) {
    const a = h[i], b = h[(i + 1) % h.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 1e-6) continue;
    const ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L;
    let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
    for (const q of h) { const u = q[0] * ux + q[1] * uz, v = -q[0] * uz + q[1] * ux; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
    const area = (u1 - u0) * (v1 - v0);
    if (!best || area < best.area) {
      const cu = (u0 + u1) / 2, cv = (v0 + v1) / 2;
      best = { area, cx: cu * ux - cv * uz, cz: cu * uz + cv * ux, ux, uz, hl: (u1 - u0) / 2, hw: (v1 - v0) / 2 };
    }
  }
  if (best && best.hw > best.hl) { const t = best.hl; best.hl = best.hw; best.hw = t; const ux = best.ux; best.ux = -best.uz; best.uz = ux; }
  return best;
}
const pct = (arr, q) => { if (!arr.length) return NaN; const a = arr.slice().sort((x, y) => x - y); return a[Math.min(a.length - 1, Math.floor(a.length * q))]; };

// Tank as the lidar sees it: cells raised at least half the tank's height, connected to the cell nearest the
// footprint's centre, within 1.8 radii. Centre and equal-area radius, or null if the lidar disagrees too much.
function fitTank(g, dsm, cx, cz, r, h) {
  const at = (x, z) => { const i = Math.round(x / g.cell + (g.nx - 1) / 2), j = Math.round(z / g.cell + (g.ny - 1) / 2); return i < 0 || j < 0 || i >= g.nx || j >= g.ny ? -1 : j * g.nx + i; };
  const thr = Math.max(2, 0.5 * h), lim = 1.8 * r, up = k => dsm[k] - g.z[k] >= thr;
  let start = at(cx, cz);
  if (start < 0 || !up(start)) {                                    // centre misses: nearest raised cell within one radius
    start = -1; let best = Infinity;
    for (let dz = -r; dz <= r; dz += g.cell) for (let dx = -r; dx <= r; dx += g.cell) { const k = at(cx + dx, cz + dz), d = dx * dx + dz * dz; if (k >= 0 && d < best && up(k)) { best = d; start = k; } }
    if (start < 0) return null;
  }
  const seen = new Set([start]), stack = [start], cells = [];
  while (stack.length && cells.length < 200000) {
    const k = stack.pop(); cells.push(k);
    for (const d of [1, -1, g.nx, -g.nx]) {
      const n = k + d; if (n < 0 || n >= dsm.length || seen.has(n) || !up(n)) continue;
      const x = ((n % g.nx) - (g.nx - 1) / 2) * g.cell, z = (((n / g.nx) | 0) - (g.ny - 1) / 2) * g.cell;
      if ((x - cx) ** 2 + (z - cz) ** 2 > lim * lim) continue;
      seen.add(n); stack.push(n);
    }
  }
  let sx = 0, sz = 0; for (const k of cells) { sx += ((k % g.nx) - (g.nx - 1) / 2) * g.cell; sz += (((k / g.nx) | 0) - (g.ny - 1) / 2) * g.cell; }
  const A = cells.length * g.cell * g.cell, ratio = A / (Math.PI * r * r);
  if (ratio < 0.5 || ratio > 2.2) return null;
  return { x: sx / cells.length, z: sz / cells.length, r: Math.sqrt(A / Math.PI), cells };
}

// Kinds of building model: 0 flat footprint, 1 gable roof, 2 tank (cylinder), 3 structure found in lidar (box).
export const BTYPE = { flat: 0, gable: 1, tank: 2, lidar: 3 };

// Slide a footprint to where the lidar shows the building: try shifts up to 3 m (a best shift at the 3 m edge is refused); score = share of points inside the
// outline that stand 2 m or more above ground, minus the share just outside it (2 m out from each wall). The shift is
// used only if it beats the footprint's own place by 0.2 or more, reaches 0.5, and no other shift 2 m or more away
// scores within 0.03 of it (dense blocks and overhanging trees give no clear answer). Returns [dx, dz] or null.
function alignFootprint(g, dsm, ring, { maxShift = 3 } = {}) {
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const [a, b] of ring) { x0 = Math.min(x0, a); x1 = Math.max(x1, a); z0 = Math.min(z0, b); z1 = Math.max(z1, b); }
  const step = Math.max(g.cell, Math.min(x1 - x0, z1 - z0) / 6), ins = [], out = [];
  for (let zz = z0 + step / 2; zz < z1; zz += step) for (let xx = x0 + step / 2; xx < x1; xx += step) if (inside(ring, xx, zz)) ins.push([xx, zz]);
  let A = 0; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) A += (ring[j][0] - ring[i][0]) * (ring[j][1] + ring[i][1]);
  const sgn = A > 0 ? 1 : -1;
  for (let i = 0; i < ring.length; i++) {
    const [ax, az] = ring[i], [bx, bz] = ring[(i + 1) % ring.length], L = Math.hypot(bx - ax, bz - az); if (L < 1) continue;
    const nx = (bz - az) / L * sgn * 2, nz = -(bx - ax) / L * sgn * 2;
    for (const t of [0.25, 0.5, 0.75]) out.push([ax + (bx - ax) * t + nx, az + (bz - az) * t + nz]);
  }
  if (ins.length < 4 || out.length < 4) return null;
  const raised = (x, z) => { const d = gridAt(g, dsm, x, z) - gridAt(g, g.z, x, z); return d === d ? (d >= 2 ? 1 : 0) : -1; };
  const frac = (pts, dx, dz) => { let n = 0, r = 0; for (const [x, z] of pts) { const v = raised(x + dx, z + dz); if (v >= 0) { n++; r += v; } } return n ? r / n : 0; };
  const score = (dx, dz) => frac(ins, dx, dz) - frac(out, dx, dz);
  const base = score(0, 0); if (base >= 0.85) return null;
  const st = Math.max(1, g.cell), res = [];
  for (let dz = -maxShift; dz <= maxShift + 1e-6; dz += st) for (let dx = -maxShift; dx <= maxShift + 1e-6; dx += st) res.push([dx, dz, score(dx, dz)]);
  res.sort((a, b) => b[2] - a[2]);
  const [bx, bz, best] = res[0];
  if (best < 0.5 || best - base < 0.2 || (bx === 0 && bz === 0)) return null;
  if (Math.abs(bx) >= maxShift - 1e-6 || Math.abs(bz) >= maxShift - 1e-6) return null;   // best at the edge of the search: likely another building
  if (res.some(([x, z, sc]) => Math.hypot(x - bx, z - bz) >= 2 && sc >= best - 0.03)) return null;   // ambiguous
  return [bx, bz];
}

export async function buildings(g, { dsm, surfaceCell = g.cell, fit = true } = {}) {
  const loc = localizer(g), W = (g.nx - 1) * g.cell / 2, D = (g.ny - 1) * g.cell / 2;
  const tiles = await Promise.all(tileRange(g, 14).map(([z, x, y]) => overtureTile(z, x, y).then(vt => ({ vt, z, x, y }))));
  const seen = new Set(), out = [];
  const stats = { total: 0, lidarHeight: 0, sourceHeight: 0, defaultHeight: 0, dropped: 0, tanks: 0, gables: 0, fromLidar: 0, shifted: 0, sources: {} };
  const covered = new Uint8Array(g.nx * g.ny);                        // cells under a footprint (for lidar-found structures)
  const cellOf = (x, z) => { const i = Math.round(x / g.cell + (g.nx - 1) / 2), j = Math.round(z / g.cell + (g.ny - 1) / 2); return i < 0 || j < 0 || i >= g.nx || j >= g.ny ? -1 : j * g.nx + i; };
  for (const { vt, z, x, y } of tiles) {
    const layer = vt?.layers.building; if (!layer) continue;
    for (let k = 0; k < layer.length; k++) {
      const f = layer.feature(k), p = f.properties;
      if (p.is_underground) continue;
      if (p.id && seen.has(p.id)) continue; if (p.id) seen.add(p.id);
      const gj = f.toGeoJSON(x, y, z);
      const polys = gj.geometry.type === 'Polygon' ? [gj.geometry.coordinates] : gj.geometry.type === 'MultiPolygon' ? gj.geometry.coordinates : [];
      for (const poly of polys) {
        let ring = poly[0].map(([lon, lat]) => loc(lon, lat));
        if (ring.length > 1 && ring[0][0] === ring[ring.length - 1][0] && ring[0][1] === ring[ring.length - 1][1]) ring = ring.slice(0, -1);
        if (ring.length < 3) continue;
        let cxs = 0, czs = 0; for (const [a, b] of ring) { cxs += a; czs += b; } cxs /= ring.length; czs /= ring.length;
        if (Math.abs(cxs) > W || Math.abs(czs) > D) continue;
        // slivers and broken shapes: tiny, or thinner than 2.5 m on average (2 × area / perimeter)
        const area = polyArea(ring), per = polyPerim(ring);
        if (area < 18 || 2 * area / per < 1.25) { stats.dropped++; continue; }
        if (dsm && fit) {                                            // footprint onto the building the lidar shows
          const sh = alignFootprint(g, dsm, ring);
          if (sh) { ring = ring.map(([a, b]) => [a + sh[0], b + sh[1]]); cxs += sh[0]; czs += sh[1]; stats.shifted++; stats.shiftSum = (stats.shiftSum || 0) + Math.hypot(sh[0], sh[1]); }
        }
        let ground = Infinity, okv = 0;
        for (const [a, b] of ring) { const v = gridAt(g, g.z, a, b); if (v === v) { ground = Math.min(ground, v); okv++; } }
        if (okv < ring.length * 0.6) continue;
        let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
        for (const [a, b] of ring) { x0 = Math.min(x0, a); x1 = Math.max(x1, a); z0 = Math.min(z0, b); z1 = Math.max(z1, b); }
        // roof samples from lidar, and mark covered cells
        const step = Math.max(g.cell * 0.75, Math.min(x1 - x0, z1 - z0) / 8), roof = [];
        for (let zz = z0 + step / 2; zz < z1; zz += step) for (let xx = x0 + step / 2; xx < x1; xx += step) {
          if (!inside(ring, xx, zz)) continue;
          const c = cellOf(xx, zz); if (c >= 0) covered[c] = 1;
          if (dsm) { const s2 = gridAt(g, dsm, xx, zz); if (s2 === s2) roof.push(s2 - ground); }
        }
        for (const [a, b] of ring) { const c = cellOf(a, b); if (c >= 0) covered[c] = 1; }
        let h = NaN, src = 'default';
        const top = pct(roof, 0.75);
        if (top >= 2.2 && top < 250) { h = top; src = 'lidar'; }
        if (!(h === h) && p.height > 0) { h = p.height; src = 'source'; }
        if (!(h === h) && p.num_floors > 0) { h = p.num_floors * 3.2; src = 'source'; }
        if (!(h === h)) h = 6;
        stats[src === 'lidar' ? 'lidarHeight' : src === 'source' ? 'sourceHeight' : 'defaultHeight']++;
        const sname = p['@geometry_source'] || 'Other'; stats.sources[sname] = (stats.sources[sname] || 0) + 1; stats.total++;
        const base = ground - g.zmin - 0.3;
        // tanks: round outlines (isoperimetric quotient near 1)
        const q = 4 * Math.PI * area / (per * per);
        if (q > 0.86 && ring.length >= 8) {
          // Footprints can sit a few metres off the real tank: where the lidar shows it, use the lidar's centre and size.
          let tx = cxs, tz = czs, tr = Math.sqrt(area / Math.PI);
          const fit = dsm && src === 'lidar' ? fitTank(g, dsm, cxs, czs, tr, h) : null;
          if (fit) { tx = fit.x; tz = fit.z; tr = fit.r; stats.tanksFitted = (stats.tanksFitted || 0) + 1; for (const c of fit.cells) covered[c] = 1; }
          out.push({ type: BTYPE.tank, ring, base, height: h + 0.3, P: [tx, tz, tr, 0, 0, 0, h + 0.3, h + 0.3] }); stats.tanks++; continue;
        }
        // gable roofs: near-rectangular outline with a clear spread in roof heights
        const box = obb(ring);
        if (src === 'lidar' && box && area / (4 * box.hl * box.hw) > 0.85 && roof.length >= 6) {
          const eave = pct(roof, 0.15), ridge = pct(roof, 0.95);
          if (ridge - eave > Math.max(1.0, 0.18 * box.hw) && eave > 1.8) {
            out.push({ type: BTYPE.gable, ring, base, height: ridge + 0.3, P: [box.cx, box.cz, box.ux, box.uz, box.hl, box.hw, eave + 0.3, ridge + 0.3] }); stats.gables++; continue;
          }
        }
        out.push({ type: BTYPE.flat, ring, base, height: h + 0.3, P: [0, 0, 0, 0, 0, 0, h + 0.3, h + 0.3] });
      }
    }
  }
  // Structures the lidar shows but the footprints miss: raised (> 3 m), smooth on top (roofs, not tree crowns),
  // at least 40 m², not under a footprint, with walls (the surface drops sharply all round; canopy tapers).
  // Only from a surface of 2 m or finer: at 4 m, canopy is as smooth as a roof (v0.6.10 found 80 "buildings" in forest).
  if (dsm && surfaceCell <= 2) {
    const N = g.nx * g.ny, cand = new Uint8Array(N), seenC = new Uint8Array(N);
    for (let j = 1; j < g.ny - 1; j++) for (let i = 1; i < g.nx - 1; i++) {
      const k = j * g.nx + i; if (covered[k]) continue;
      const c = dsm[k] - g.z[k]; if (!(c >= 3 && c < 60)) continue;
      const lap = Math.abs(4 * dsm[k] - dsm[k - 1] - dsm[k + 1] - dsm[k - g.nx] - dsm[k + g.nx]);
      if (lap < 0.5 + 0.08 * g.cell) cand[k] = 1;
    }
    const minCells = Math.ceil(30 / (g.cell * g.cell));
    for (let k0 = 0; k0 < N; k0++) {
      if (!cand[k0] || seenC[k0]) continue;
      const stack = [k0], cells = []; seenC[k0] = 1;
      while (stack.length) {
        const k = stack.pop(); cells.push(k);
        for (const d of [1, -1, g.nx, -g.nx]) { const n = k + d; if (n >= 0 && n < N && cand[n] && !seenC[n]) { seenC[n] = 1; stack.push(n); } }
      }
      if (cells.length < minCells || cells.length > 40000) continue;
      const pts = cells.map(k => [((k % g.nx) - (g.nx - 1) / 2) * g.cell, (((k / g.nx) | 0) - (g.ny - 1) / 2) * g.cell]);
      const box = obb(pts); if (!box) continue;
      const fill = cells.length * g.cell * g.cell / (4 * (box.hl + g.cell / 2) * (box.hw + g.cell / 2));
      if (fill < 0.7 || box.hw < 2.5) continue;                        // compact blobs only, not hedges or tree rows
      const hs = cells.map(k => dsm[k] - g.z[k]), h = pct(hs, 0.75);
      if (pct(hs, 0.1) < 2.5 || cells.length * g.cell * g.cell < 40) continue;
      // roofs are planes (or two for a gable); tree canopy is not: fit z = a·x + b·y + c and check the scatter
      let sx = 0, sy = 0, sz = 0, sxx = 0, syy = 0, sxy = 0, sxz = 0, syz = 0; const n = cells.length;
      for (let q = 0; q < n; q++) { const [px, py] = pts[q], pz = dsm[cells[q]]; sx += px; sy += py; sz += pz; sxx += px * px; syy += py * py; sxy += px * py; sxz += px * pz; syz += py * pz; }
      const mx = sx / n, my = sy / n, mz = sz / n, cxx = sxx / n - mx * mx, cyy = syy / n - my * my, cxy = sxy / n - mx * my, cxz = sxz / n - mx * mz, cyz = syz / n - my * mz;
      const det = cxx * cyy - cxy * cxy, pa = det ? (cxz * cyy - cyz * cxy) / det : 0, pb = det ? (cyz * cxx - cxz * cxy) / det : 0;
      let rss = 0; for (let q = 0; q < n; q++) { const [px, py] = pts[q], r = dsm[cells[q]] - (mz + pa * (px - mx) + pb * (py - my)); rss += r * r; }
      if (Math.sqrt(rss / n) > 0.3 + 0.015 * Math.min(box.hw, 20)) continue;
      // walls: from each edge cell, the surface within 3 cells outward drops by most of the height
      // (the roof's own rim is not in the patch, and a resampled surface spreads a wall over two or three cells)
      const inPatch = new Set(cells); let edge = 0, wall = 0;
      for (const k of cells) for (const d of [1, -1, g.nx, -g.nx]) {
        const nb = k + d; if (inPatch.has(nb) || nb < 0 || nb >= N) continue;
        let low = Infinity; for (let st = 1; st <= 3; st++) { const q = k + st * d; if (q >= 0 && q < N && Math.abs((q % g.nx) - (k % g.nx)) <= 3) low = Math.min(low, dsm[q]); }
        edge++; if (dsm[k] - low >= 0.6 * h) wall++;
      }
      if (!edge || wall / edge < 0.6) continue;
      let ground = Infinity; for (const k of cells) ground = Math.min(ground, g.z[k]);
      const hl = box.hl + g.cell / 2, hw = box.hw + g.cell / 2;
      const ring = [[-hl, -hw], [hl, -hw], [hl, hw], [-hl, hw]].map(([u, v]) => [box.cx + u * box.ux - v * box.uz, box.cz + u * box.uz + v * box.ux]);
      out.push({ type: BTYPE.lidar, ring, base: ground - g.zmin - 0.3, height: h + 0.3, P: [box.cx, box.cz, box.ux, box.uz, hl, hw, h + 0.3, h + 0.3] });
      stats.fromLidar++;
    }
  }
  // Pack for transfer.
  let nPts = 0; for (const b of out) nPts += b.ring.length;
  const pts = new Float32Array(nPts * 2), starts = new Uint32Array(out.length + 1), base = new Float32Array(out.length), height = new Float32Array(out.length);
  const type = new Uint8Array(out.length), params = new Float32Array(out.length * 8);
  let p = 0; out.forEach((b, i) => { starts[i] = p / 2; for (const [a, c] of b.ring) { pts[p++] = a; pts[p++] = c; } base[i] = b.base; height[i] = b.height; type[i] = b.type; params.set(b.P, i * 8); });
  starts[out.length] = p / 2;
  return { pts, starts, base, height, type, params, stats };
}

// ---------- roads and water ----------
function abCutlines(g) {
  const c = gridCorners(area(g)), lons = c.map(p => p[0]), lats = c.map(p => p[1]);
  if (Math.max(...lons) < -120.1 || Math.min(...lons) > -109.9 || Math.max(...lats) < 48.9 || Math.min(...lats) > 60.1) return [];
  const env = `${Math.min(...lons)},${Math.min(...lats)},${Math.max(...lons)},${Math.max(...lats)}`;
  return once(`cut/${env}`, async () => {
  const out = []; let offset = 0;
  for (let page = 0; page < 10; page++) {                          // the service returns pages of up to 2000
    const j = await fetch(`${AB_CUTLINES}/query?where=1%3D1&geometry=${env}&geometryType=esriGeometryEnvelope&inSR=4326&spatialRel=esriSpatialRelIntersects&outSR=4326&outFields=FEATURE_TYPE_DESC&returnGeometry=true&geometryPrecision=6&resultOffset=${offset}&f=geojson`)
      .then(r => r.json()).catch(() => ({}));
    const f = j.features || []; out.push(...f); offset += f.length;
    if (!j.exceededTransferLimit && !(j.properties && j.properties.exceededTransferLimit)) break;
  }
  return out;
  });
}

async function pipelineLines(g) {
  const src = await pipelinesSource(); if (!src) return [];
  const h = await src.getHeader(), z = Math.min(14, h.maxZoom);
  const out = [];
  for (const [zz, x, y] of tileRange(g, z)) {
    const r = await src.getZxy(zz, x, y).catch(() => null); if (!r) continue;
    const vt = new VectorTile(new Pbf(new Uint8Array(r.data)));
    for (const layer of Object.values(vt.layers)) for (let k = 0; k < layer.length; k++) {
      const f = layer.feature(k); if (f.type !== 2) continue;      // lines only
      out.push(f.toGeoJSON(x, y, zz));
    }
  }
  return out;
}

function abHydro(g) {
  const c = gridCorners(area(g)), lons = c.map(p => p[0]), lats = c.map(p => p[1]);
  if (Math.max(...lons) < -120.1 || Math.min(...lons) > -109.9 || Math.max(...lats) < 48.9 || Math.min(...lats) > 60.1) return [];   // Alberta only
  const env = `${Math.min(...lons)},${Math.min(...lats)},${Math.max(...lons)},${Math.max(...lats)}`;
  const q = id => fetch(`${AB_HYDRO}/${id}/query?where=1%3D1&geometry=${env}&geometryType=esriGeometryEnvelope&inSR=4326&spatialRel=esriSpatialRelIntersects&outSR=4326&outFields=FEATURE_TYPE,NAME&returnGeometry=true&geometryPrecision=6&f=geojson`)
    .then(r => r.json()).then(j => (j.features || []).map(f => ({ ...f, layer: id }))).catch(() => []);
  return once(`hydro/${env}`, async () => (await Promise.all([72, 77, 107, 108].map(q))).flat());
}

// Start every context download for a frame (at Build start), so the context step finds them done.
// Buildings wait for the lidar surface model; their tiles need not.
export function prefetch(frame) {
  const g = { frame };
  for (const [z, x, y] of tileRange(g, 14)) { overtureTile(z, x, y); openFreeMapTile(z, x, y); }
  abHydro(g).catch(() => {}); abCutlines(g).catch(() => {});
}

export async function linesAndWater(g) {
  const loc = localizer(g);
  const lines = [], polys = [];
  const addLine = (coords, kind, width, bridge = 0, props = null) => { if (coords.length > 1) lines.push({ pts: coords.map(([lon, lat]) => loc(lon, lat)), kind, width, bridge, props }); };
  const addPoly = (rings, kind) => polys.push({ rings: rings.map(r => r.map(([lon, lat]) => loc(lon, lat))), kind });
  const geomEach = (geom, onLine, onPoly) => {
    if (!geom) return;
    if (geom.type === 'LineString') onLine(geom.coordinates);
    else if (geom.type === 'MultiLineString') geom.coordinates.forEach(onLine);
    else if (geom.type === 'Polygon') onPoly(geom.coordinates);
    else if (geom.type === 'MultiPolygon') geom.coordinates.forEach(onPoly);
  };
  const [tiles, hydro, cuts, pipes] = await Promise.all([
    Promise.all(tileRange(g, 14).map(([z, x, y]) => openFreeMapTile(z, x, y).then(vt => ({ vt, z, x, y })))),
    abHydro(g), abCutlines(g).catch(() => []), pipelineLines(g).catch(() => []),
  ]);
  for (const f of cuts) geomEach(f.geometry, c => addLine(c, KIND.cutline, ROW_WIDTH.cutline), () => {});
  for (const f of pipes) geomEach(f.geometry, c => addLine(c, KIND.pipeline, ROW_WIDTH.pipeline, 0, f.properties || null), () => {});   // attributes kept for the 3D pipeline info
  let osmRoads = 0, osmWater = 0;
  for (const { vt, z, x, y } of tiles) {
    if (!vt) continue;
    const tr = vt.layers.transportation;
    if (tr) for (let k = 0; k < tr.length; k++) {
      const f = tr.feature(k), cls = f.properties.class;
      if (f.properties.brunnel === 'tunnel') continue;
      const w = ROAD_WIDTH[cls]; if (!w) continue;
      const br = f.properties.brunnel === 'bridge' ? 1 : 0;           // bridges: built as decks in 3D, not painted on the ground
      geomEach(f.toGeoJSON(x, y, z).geometry, c => { addLine(c, cls === 'rail' || cls === 'transit' ? KIND.rail : KIND.road, w, br); osmRoads++; }, () => {});
    }
    for (const [name, table] of [['landcover', LANDCOVER], ['landuse', LANDUSE], ['park', null]]) {   // land use tints
      const lay = vt.layers[name]; if (!lay) continue;
      for (let k = 0; k < lay.length; k++) {
        const f = lay.feature(k), kind = table ? table[f.properties.class] : KIND.park; if (!kind) continue;
        geomEach(f.toGeoJSON(x, y, z).geometry, () => {}, r => addPoly(r, kind));
      }
    }
    const wa = vt.layers.water;
    if (wa && !hydro.length) for (let k = 0; k < wa.length; k++) {
      const f = wa.feature(k); geomEach(f.toGeoJSON(x, y, z).geometry, () => {}, r => { addPoly(r, KIND.water); osmWater++; });
    }
    const ww = vt.layers.waterway;
    if (ww && !hydro.length) for (let k = 0; k < ww.length; k++) {
      const f = ww.feature(k), cls = f.properties.class, w = cls === 'river' ? 8 : cls === 'canal' ? 5 : 2.5;
      geomEach(f.toGeoJSON(x, y, z).geometry, c => addLine(c, f.properties.intermittent ? KIND.intermittent : KIND.stream, w), () => {});
    }
  }
  for (const f of hydro) {
    if (f.layer === 72) geomEach(f.geometry, () => {}, r => addPoly(r, KIND.water));
    else if (f.layer === 77) geomEach(f.geometry, () => {}, r => addPoly(r, /WET|MARSH|SWAMP|BOG|FEN/i.test(f.properties.FEATURE_TYPE || '') ? KIND.wetland : KIND.water));
    else geomEach(f.geometry, c => addLine(c, f.layer === 108 ? KIND.intermittent : KIND.stream, f.layer === 108 ? 1.8 : 3), () => {});
  }
  // Pack: lines as flat points with starts, kind and width; polygons as rings with ring starts and a polygon index.
  const pack = () => {
    let n = 0; for (const l of lines) n += l.pts.length;
    const lp = new Float32Array(n * 2), ls = new Uint32Array(lines.length + 1), lk = new Uint8Array(lines.length), lw = new Float32Array(lines.length), lb = new Uint8Array(lines.length);
    let p = 0; lines.forEach((l, i) => { ls[i] = p / 2; for (const [a, b] of l.pts) { lp[p++] = a; lp[p++] = b; } lk[i] = l.kind; lw[i] = l.width; lb[i] = l.bridge || 0; }); ls[lines.length] = p / 2;
    let m = 0, nr = 0; for (const q of polys) for (const r of q.rings) { m += r.length; nr++; }
    const pp = new Float32Array(m * 2), rs = new Uint32Array(nr + 1), rpoly = new Uint32Array(nr), pk = new Uint8Array(polys.length);
    let o = 0, ri = 0; polys.forEach((q, i) => { pk[i] = q.kind; for (const r of q.rings) { rs[ri] = o / 2; rpoly[ri++] = i; for (const [a, b] of r) { pp[o++] = a; pp[o++] = b; } } }); rs[nr] = o / 2;
    const lprops = lines.map(l => l.props || null);                 // pipelines: lic, line, co, st, sub, od, maop, mat …
    return { lp, ls, lk, lw, lb, lprops, pp, rs, rpoly, pk };
  };
  return { ...pack(), stats: { bridges: lines.filter(l => l.bridge).length, lines: lines.length, polys: polys.length, osmRoads, osmWater, abHydro: hydro.length, cutlines: cuts.length, pipelines: pipes.length } };
}

// ---------- rights-of-way: berms, swales, trench settlement (from the lidar ground model) ----------
// Inside each cutline and pipeline corridor (its cleared width plus 4 m, roads and rail left out), ground standing above
// or below its surroundings (local relief: height minus the mean over about 16 m) in elongated patches 8 m or longer:
// 0.4 m or more for berms and swales, 0.3 m for trench lows (which must lie within 4 m of a pipeline's centre line):
//   cross berm   — raised, across the RoW (diversion berms, cross ditches' spoil)
//   berm         — raised, along the RoW (windrows, spoil, trench crown)
//   cross swale  — lowered, across the RoW (swales, cobble swales, crossing channels)
//   trench low   — lowered, along the RoW (trench settlement over a pipe, ditches)
// Needs a grid of 2 m or finer; at coarser cells these features are one or two cells wide and not reliable.
export const ROWF = { crossBerm: 1, berm: 2, crossSwale: 3, trench: 4 };
export function rowFeatures(g, lines, { minRelief = 0.25, minPeak = 0.4, trenchPeak = 0.3, minLen = 8, maxList = 80 } = {}) {
  if (!lines?.lp) return { list: [], skipped: 'no rights-of-way here' };
  if (g.cell > 2) return { list: [], skipped: `needs a 2 m grid or finer (this one is ${g.cell} m): use High detail or a smaller frame` };
  const { nx, ny, cell, z } = g, N = nx * ny, cx0 = (nx - 1) / 2, cz0 = (ny - 1) / 2;
  // corr: corridor kind per cell; pipeD: distance to the nearest pipeline centre line (m); road: road or rail corridor
  // (embankments and ditches, left out). Cells of several corridors keep the pipeline's.
  const corr = new Uint8Array(N), dirx = new Float32Array(N), dirz = new Float32Array(N), pipeD = new Float32Array(N).fill(1e9), road = new Uint8Array(N);
  for (let i = 0; i < lines.lk.length; i++) {
    const kind = lines.lk[i], isRoad = kind === KIND.road || kind === KIND.rail;
    if (kind !== KIND.cutline && kind !== KIND.pipeline && !isRoad) continue;
    const hw = isRoad ? lines.lw[i] / 2 + 4 : lines.lw[i] / 2 + 4;
    for (let q = lines.ls[i]; q < lines.ls[i + 1] - 1; q++) {
      const ax = lines.lp[2 * q], az = lines.lp[2 * q + 1], bx = lines.lp[2 * q + 2], bz = lines.lp[2 * q + 3];
      const L = Math.hypot(bx - ax, bz - az); if (L < 1e-3) continue;
      const ux = (bx - ax) / L, uz = (bz - az) / L;
      const i0 = Math.max(0, Math.floor((Math.min(ax, bx) - hw) / cell + cx0)), i1 = Math.min(nx - 1, Math.ceil((Math.max(ax, bx) + hw) / cell + cx0));
      const j0 = Math.max(0, Math.floor((Math.min(az, bz) - hw) / cell + cz0)), j1 = Math.min(ny - 1, Math.ceil((Math.max(az, bz) + hw) / cell + cz0));
      for (let j = j0; j <= j1; j++) for (let ii = i0; ii <= i1; ii++) {
        const x = (ii - cx0) * cell, zz = (j - cz0) * cell, t = Math.max(0, Math.min(L, (x - ax) * ux + (zz - az) * uz));
        const dist = Math.hypot(x - ax - ux * t, zz - az - uz * t); if (dist > hw) continue;
        const k = j * nx + ii;
        if (isRoad) { road[k] = 1; continue; }
        if (kind === KIND.pipeline && dist < pipeD[k]) pipeD[k] = dist;
        if (corr[k] !== KIND.pipeline) corr[k] = kind;
        dirx[k] = ux; dirz[k] = uz;
      }
    }
  }
  // local relief from summed-area tables (NaN cells left out of the mean)
  const R = Math.max(3, Math.round(8 / cell)), W1 = nx + 1, S = new Float64Array(W1 * (ny + 1)), C = new Float64Array(W1 * (ny + 1));
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const v = z[j * nx + i], ok = v === v, o = (j + 1) * W1 + i + 1;
    S[o] = (ok ? v : 0) + S[o - 1] + S[o - W1] - S[o - W1 - 1]; C[o] = (ok ? 1 : 0) + C[o - 1] + C[o - W1] - C[o - W1 - 1];
  }
  const rel = new Float32Array(N), cand = new Int8Array(N);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const k = j * nx + i; if (!corr[k] || road[k] || z[k] !== z[k]) continue;
    const a = Math.max(0, i - R), b = Math.max(0, j - R), c = Math.min(nx, i + R + 1), d = Math.min(ny, j + R + 1);
    const sum = S[d * W1 + c] - S[b * W1 + c] - S[d * W1 + a] + S[b * W1 + a], cnt = C[d * W1 + c] - C[b * W1 + c] - C[d * W1 + a] + C[b * W1 + a];
    rel[k] = z[k] - sum / cnt;
    if (rel[k] >= minRelief) cand[k] = 1; else if (rel[k] <= -minRelief) cand[k] = -1;
  }
  const seen = new Uint8Array(N), mask = new Uint8Array(N), list = [];
  const minCells = Math.max(3, Math.ceil(6 / (cell * cell)));
  for (let k0 = 0; k0 < N; k0++) {
    if (!cand[k0] || seen[k0]) continue;
    const sign = cand[k0], stack = [k0], cells = []; seen[k0] = 1;
    while (stack.length) { const k = stack.pop(); cells.push(k); for (const d of [1, -1, nx, -nx]) { const n = k + d; if (n >= 0 && n < N && cand[n] === sign && !seen[n] && Math.abs((n % nx) - (k % nx)) <= 1) { seen[n] = 1; stack.push(n); } } }
    if (cells.length < minCells || cells.length > 20000) continue;
    let peak = 0, rdx = 0, rdz = 0, row = 0;
    for (const k of cells) { peak = Math.max(peak, Math.abs(rel[k])); rdx += dirx[k]; rdz += dirz[k]; row = corr[k]; }
    if (peak < Math.min(minPeak, trenchPeak)) continue;
    const box = obb(cells.map(k => [((k % nx) - cx0) * cell, (((k / nx) | 0) - cz0) * cell])); if (!box) continue;
    const hl = box.hl + cell / 2, hw = box.hw + cell / 2;
    if (2 * hl < minLen || hl / hw < 2) continue;                    // elongated, 8 m or longer
    const rl = Math.hypot(rdx, rdz) || 1, across = Math.abs(box.ux * rdx / rl + box.uz * rdz / rl) < Math.cos(35 * Math.PI / 180);
    const t = sign > 0 ? (across ? ROWF.crossBerm : ROWF.berm) : (across ? ROWF.crossSwale : ROWF.trench);
    if (t === ROWF.berm && 2 * hl < 15) continue;                    // berms along the RoW: 15 m or longer
    if (t !== ROWF.trench && peak < minPeak) continue;              // 0.4 m for berms and swales, 0.3 m for trench lows
    if (t === ROWF.trench) {                                         // trench lows: over a pipe (within 4 m of its centre line)
      let near = 0; for (const k of cells) if (pipeD[k] <= 4) near++;
      if (near < cells.length * 0.6) continue;
    }
    for (const k of cells) mask[k] = t;
    list.push({ t, cx: box.cx, cz: box.cz, ux: box.ux, uz: box.uz, hl, hw, relief: +(sign * peak).toFixed(2), row, len: +(2 * hl).toFixed(1) });
  }
  list.sort((a, b) => Math.abs(b.relief) * b.len - Math.abs(a.relief) * a.len);
  return { list: list.slice(0, maxList), mask, found: list.length };
}
