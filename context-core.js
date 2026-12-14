// Terraform context core — buildings, roads and water for a built grid, in model coordinates.
//   Buildings: Overture Maps (OpenStreetMap + Microsoft / Google / Esri footprints), heights from lidar
//              (surface model minus ground), else the footprint's own height, else 6 m.
//   Roads, water: OpenStreetMap via OpenFreeMap vector tiles.
//   Streams, lakes, wetlands in Alberta: Government of Alberta base hydrography (Open Government Licence – Alberta).
// Model coordinates: x east, z south, metres from the grid centre (as terrain-core meshArrays).

import { PMTiles } from 'https://cdn.jsdelivr.net/npm/pmtiles@4.3.0/+esm';
import { VectorTile } from 'https://cdn.jsdelivr.net/npm/@mapbox/vector-tile@2.0.3/+esm';
import Pbf from 'https://cdn.jsdelivr.net/npm/pbf@4.0.1/+esm';
import { toUTM, gridCorners } from './terrain-core.js?v=0.3.1';

export const OVERTURE_BUILDINGS = 'https://overturemaps-extras-us-west-2.s3.us-west-2.amazonaws.com/tiles/2026-11-18.0/buildings.pmtiles';
export const OPENFREEMAP = 'https://tiles.openfreemap.org/planet';
export const AB_HYDRO = 'https://geospatial.alberta.ca/titan/rest/services/environment/base_water_feature/MapServer';

const ROAD_WIDTH = { motorway: 16, trunk: 14, primary: 12, secondary: 10, tertiary: 8, minor: 7, service: 4.5, track: 3.5, path: 1.8, rail: 3, transit: 3 };
export const KIND = { road: 1, stream: 2, intermittent: 3, rail: 4, water: 10, wetland: 11 };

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

function tileRange(g, z) {
  const c = gridCorners(g), lons = c.map(p => p[0]), lats = c.map(p => p[1]), n = 2 ** z;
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
export async function buildings(g, { dsm } = {}) {
  const loc = localizer(g), W = (g.nx - 1) * g.cell / 2, D = (g.ny - 1) * g.cell / 2;
  const tiles = await Promise.all(tileRange(g, 14).map(([z, x, y]) => overtureTile(z, x, y).then(vt => ({ vt, z, x, y }))));
  const seen = new Set(), out = [];
  const stats = { total: 0, lidarHeight: 0, sourceHeight: 0, defaultHeight: 0, sources: {} };
  for (const { vt, z, x, y } of tiles) {
    const layer = vt?.layers.building; if (!layer) continue;
    for (let k = 0; k < layer.length; k++) {
      const f = layer.feature(k), p = f.properties;
      if (p.is_underground) continue;
      if (p.id && seen.has(p.id)) continue; if (p.id) seen.add(p.id);
      const gj = f.toGeoJSON(x, y, z);
      const polys = gj.geometry.type === 'Polygon' ? [gj.geometry.coordinates] : gj.geometry.type === 'MultiPolygon' ? gj.geometry.coordinates : [];
      for (const poly of polys) {
        const ring = poly[0].map(([lon, lat]) => loc(lon, lat));
        if (ring.length < 4) continue;
        let cxs = 0, czs = 0; for (const [a, b] of ring) { cxs += a; czs += b; } cxs /= ring.length; czs /= ring.length;
        if (Math.abs(cxs) > W || Math.abs(czs) > D) continue;
        // ground: lowest terrain under the outline; skip footprints over missing data (circle edge, gaps)
        let ground = Infinity, okv = 0;
        for (const [a, b] of ring) { const v = gridAt(g, g.z, a, b); if (v === v) { ground = Math.min(ground, v); okv++; } }
        if (okv < ring.length * 0.6) continue;
        // height: lidar surface minus ground over interior cells (75th percentile), else the source's height
        let h = NaN, src = 'default';
        if (dsm) {
          let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
          for (const [a, b] of ring) { x0 = Math.min(x0, a); x1 = Math.max(x1, a); z0 = Math.min(z0, b); z1 = Math.max(z1, b); }
          const step = Math.max(g.cell, Math.min(x1 - x0, z1 - z0) / 6), vals = [];
          for (let zz = z0 + step / 2; zz < z1; zz += step) for (let xx = x0 + step / 2; xx < x1; xx += step)
            if (inside(ring, xx, zz)) { const s = gridAt(g, dsm, xx, zz); if (s === s) vals.push(s - ground); }
          if (!vals.length) { const s = gridAt(g, dsm, cxs, czs); if (s === s) vals.push(s - ground); }
          if (vals.length) { vals.sort((a, b) => a - b); const v = vals[Math.floor(vals.length * 0.75)]; if (v >= 2.2 && v < 250) { h = v; src = 'lidar'; } }
        }
        if (!(h === h) && p.height > 0) { h = p.height; src = 'source'; }
        if (!(h === h) && p.num_floors > 0) { h = p.num_floors * 3.2; src = 'source'; }
        if (!(h === h)) h = 6;
        stats[src === 'lidar' ? 'lidarHeight' : src === 'source' ? 'sourceHeight' : 'defaultHeight']++;
        const s = p['@geometry_source'] || 'Other'; stats.sources[s] = (stats.sources[s] || 0) + 1; stats.total++;
        out.push({ ring, base: ground - g.zmin - 0.3, height: h + 0.3 });
      }
    }
  }
  // Pack for transfer: flat rings, ring starts, base and height per building.
  let nPts = 0; for (const b of out) nPts += b.ring.length;
  const pts = new Float32Array(nPts * 2), starts = new Uint32Array(out.length + 1), base = new Float32Array(out.length), height = new Float32Array(out.length);
  let p = 0; out.forEach((b, i) => { starts[i] = p / 2; for (const [a, c] of b.ring) { pts[p++] = a; pts[p++] = c; } base[i] = b.base; height[i] = b.height; });
  starts[out.length] = p / 2;
  return { pts, starts, base, height, stats };
}

// ---------- roads and water ----------
async function abHydro(g) {
  const c = gridCorners(g), lons = c.map(p => p[0]), lats = c.map(p => p[1]);
  if (Math.max(...lons) < -120.1 || Math.min(...lons) > -109.9 || Math.max(...lats) < 48.9 || Math.min(...lats) > 60.1) return [];   // Alberta only
  const env = `${Math.min(...lons)},${Math.min(...lats)},${Math.max(...lons)},${Math.max(...lats)}`;
  const q = id => fetch(`${AB_HYDRO}/${id}/query?where=1%3D1&geometry=${env}&geometryType=esriGeometryEnvelope&inSR=4326&spatialRel=esriSpatialRelIntersects&outSR=4326&outFields=FEATURE_TYPE,NAME&returnGeometry=true&geometryPrecision=6&f=geojson`)
    .then(r => r.json()).then(j => (j.features || []).map(f => ({ ...f, layer: id }))).catch(() => []);
  return (await Promise.all([72, 77, 107, 108].map(q))).flat();
}

export async function linesAndWater(g) {
  const loc = localizer(g);
  const lines = [], polys = [];
  const addLine = (coords, kind, width) => { if (coords.length > 1) lines.push({ pts: coords.map(([lon, lat]) => loc(lon, lat)), kind, width }); };
  const addPoly = (rings, kind) => polys.push({ rings: rings.map(r => r.map(([lon, lat]) => loc(lon, lat))), kind });
  const geomEach = (geom, onLine, onPoly) => {
    if (!geom) return;
    if (geom.type === 'LineString') onLine(geom.coordinates);
    else if (geom.type === 'MultiLineString') geom.coordinates.forEach(onLine);
    else if (geom.type === 'Polygon') onPoly(geom.coordinates);
    else if (geom.type === 'MultiPolygon') geom.coordinates.forEach(onPoly);
  };
  const [tiles, hydro] = await Promise.all([
    Promise.all(tileRange(g, 14).map(([z, x, y]) => openFreeMapTile(z, x, y).then(vt => ({ vt, z, x, y })))),
    abHydro(g),
  ]);
  let osmRoads = 0, osmWater = 0;
  for (const { vt, z, x, y } of tiles) {
    if (!vt) continue;
    const tr = vt.layers.transportation;
    if (tr) for (let k = 0; k < tr.length; k++) {
      const f = tr.feature(k), cls = f.properties.class;
      if (f.properties.brunnel === 'tunnel') continue;
      const w = ROAD_WIDTH[cls]; if (!w) continue;
      geomEach(f.toGeoJSON(x, y, z).geometry, c => { addLine(c, cls === 'rail' || cls === 'transit' ? KIND.rail : KIND.road, w); osmRoads++; }, () => {});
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
    const lp = new Float32Array(n * 2), ls = new Uint32Array(lines.length + 1), lk = new Uint8Array(lines.length), lw = new Float32Array(lines.length);
    let p = 0; lines.forEach((l, i) => { ls[i] = p / 2; for (const [a, b] of l.pts) { lp[p++] = a; lp[p++] = b; } lk[i] = l.kind; lw[i] = l.width; }); ls[lines.length] = p / 2;
    let m = 0, nr = 0; for (const q of polys) for (const r of q.rings) { m += r.length; nr++; }
    const pp = new Float32Array(m * 2), rs = new Uint32Array(nr + 1), rpoly = new Uint32Array(nr), pk = new Uint8Array(polys.length);
    let o = 0, ri = 0; polys.forEach((q, i) => { pk[i] = q.kind; for (const r of q.rings) { rs[ri] = o / 2; rpoly[ri++] = i; for (const [a, b] of r) { pp[o++] = a; pp[o++] = b; } } }); rs[nr] = o / 2;
    return { lp, ls, lk, lw, pp, rs, rpoly, pk };
  };
  return { ...pack(), stats: { lines: lines.length, polys: polys.length, osmRoads, osmWater, abHydro: hydro.length } };
}
