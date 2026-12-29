import {newYork} from './world-buildings.js?v=5.47.4';
import {regional,regionPlan,mapLimited} from './regional.js?v=5.47.4';
import {RequestCache} from './request-cache.js?v=5.47.4';
import {municipalMeshes,edmontonInventory,parcelAddress} from './alberta.js?v=5.47.4';
import { plateauBuildings } from './plateau.js?v=5.47.4';
import { intersectsOsaka, liveRoutes } from './rides.js?v=5.47.4';
import { supportRuns } from './infrastructure.js?v=5.47.4';
import { loadPacks } from './landmark-packs.js?v=5.47.4';
import { observationWheels, Footprints, inside, cityRoofs, siteLandmarks, facade } from './building-data.js?v=5.47.4';
// Terraform context core — buildings, roads and water for a built grid, in model coordinates.
//   Buildings: Overture Maps (OpenStreetMap + Microsoft / Google / Esri footprints), heights from lidar
//              (surface model minus ground), else the footprint's own height, else 6 m.
//   Roads, water: OpenStreetMap via OpenFreeMap vector tiles.
//   Streams, lakes, wetlands in Alberta: Government of Alberta base hydrography (Open Government Licence – Alberta).
//   Streams, lakes, rivers, wetlands in BC: GeoBC Freshwater Atlas via OGC API Features (Open Government Licence – BC).
//   Pipelines in BC: BC Energy Regulator PASR_PL_SEGMENT_LN (BC Energy Regulator Open Data Licence).
//   Pipelines in Saskatchewan, federal mainlines, and water in Ontario, Quebec and the Atlantic: canada-lines.js.
// Model coordinates: x east, z south, metres from the grid centre (as terrain-core meshArrays).

import { PMTiles, FileSource } from 'https://cdn.jsdelivr.net/npm/pmtiles@4.3.0/+esm';
import { VectorTile } from 'https://cdn.jsdelivr.net/npm/@mapbox/vector-tile@2.0.3/+esm';
import Pbf from 'https://cdn.jsdelivr.net/npm/pbf@4.0.1/+esm';
import { toUTM, gridCorners } from './terrain-core.js?v=5.47.4';
import { ChunkedSource, RangeSource } from './chunked-source.js?v=5.47.4';
import { canadaBuildings, looksBuilt, SOURCE as NRCAN } from './canada-buildings.js?v=5.47.4';
import { skPipelines, osmPipe, osmWanted, regulatedHere, alreadyMapped, FEDERAL, canadaWater } from './canada-lines.js?v=5.47.4';

export const OVERTURE_BUILDINGS = 'https://overturemaps-extras-us-west-2.s3.us-west-2.amazonaws.com/tiles/2026-11-18.0/buildings.pmtiles';
export const OPENFREEMAP = 'https://tiles.openfreemap.org/planet';
export const AB_HYDRO = 'https://geospatial.alberta.ca/titan/rest/services/environment/base_water_feature/MapServer';
export const BC_FWA = 'https://features.hillcrestgeo.ca/fwa/collections';
export const BC_PIPELINES = 'https://geoweb-ags.bc-er.ca/arcgis/rest/services/PASR/PASR_PL_SEGMENT_LN/MapServer/0';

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
  return builtIn ??= (async () => { const p = new PMTiles(await ChunkedSource.open(PIPELINES_MANIFEST)); await p.getHeader(); return p; })().catch(() => { builtIn=null; return null; });
}

let overture = null;
const tileCache = new RequestCache(96);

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
const memo = new RequestCache(16);
const once = (key, make) => { if (!memo.has(key)) memo.set(key, make()); return memo.get(key); };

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
    openFreeMapTile.tpl ??= await once('ofm-template',async()=>{
      const response=await fetch(OPENFREEMAP,{signal:AbortSignal.timeout(8000)});
      return (await response.json()).tiles[0];
    });
    const r = await fetch(openFreeMapTile.tpl.replace('{z}', z).replace('{x}', x).replace('{y}', y),{signal:AbortSignal.timeout(10000)});
    if (!r.ok) return null;
    return new VectorTile(new Pbf(new Uint8Array(await r.arrayBuffer())));
  })().catch(() => null));
  return tileCache.get(key);
}
async function overtureTile(z, x, y) {
  const key = `ov/${z}/${x}/${y}`;
  if (!tileCache.has(key)) tileCache.set(key, (async () => {
    overture ??= new PMTiles(new RangeSource(OVERTURE_BUILDINGS));
    const r = await overture.getZxy(z, x, y);
    return r ? new VectorTile(new Pbf(new Uint8Array(r.data))) : null;
  })().catch(() => null));
  return tileCache.get(key);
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

// A building part: P = [cx, cz, minH, roofH, shape, 0, 0, topH], P2 = [ux, uz, hl, hw] (long axis, for gabled roofs).
// Roof height when not mapped: domes and onions half the part's width, cones and spires the height above the walls
// or twice the width, pyramids and gables 40% of the short half-width × 2.
function partEntry(ring, base, minH, topH, shape, roofH) {
  let code = ROOF[shape] ?? 0;
  const box = obb(ring) || { cx: ring[0][0], cz: ring[0][1], ux: 1, uz: 0, hl: 1, hw: 1 }, area = polyArea(ring);
  let cx = 0, cz = 0; for (const [a, b] of ring) { cx += a; cz += b; } cx /= ring.length; cz /= ring.length;
  // Only approximate a hip with a rectangular ridge on a near-rectangular footprint.
  if (code === 7 && area < 0.9 * 4 * box.hl * box.hw) code = 1;
  if (code === 7) { cx = box.cx; cz = box.cz; }
  const span = topH - minH, rEq = Math.sqrt(area / Math.PI);
  let rh = roofH > 0 ? roofH : code === 2 ? rEq : code === 3 ? rEq * 1.5 : code === 4 ? Math.min(span * 0.6, rEq * 4) : code === 1 || code === 5 || code === 7 ? box.hw * 0.8 : 0;
  rh = Math.min(rh, span * (code === 4 ? 0.95 : 0.8));
  return { type: BTYPE.part, ring, base, height: topH + 0.3, P: [cx, cz, minH, rh, code, 0, 0, topH], P2: [box.ux, box.uz, box.hl, box.hw] };
}

// ---------- structures: towers, masts, chimneys, wind turbines, water towers, observation wheels ----------
// From Overture's base layer (infrastructure, with the OpenStreetMap tags it came from) and, best effort, from OpenStreetMap
// through Overpass (observation wheels, chimneys and turbines are not all in Overture). Height: the mapped height, else
// the lidar surface (highest point within 4 m), else a typical height for the kind.
export const OVERTURE_BASE = 'https://overturemaps-extras-us-west-2.s3.us-west-2.amazonaws.com/tiles/2026-11-18.0/base.pmtiles';
let basePm = null;
const baseTile = (z, x, y) => {
  const key = `base/${z}/${x}/${y}`;
  if (!tileCache.has(key)) tileCache.set(key, (async () => {
    basePm ??= new PMTiles(new RangeSource(OVERTURE_BASE));
    const t = await basePm.getZxy(z, x, y); return t ? new VectorTile(new Pbf(new Uint8Array(t.data))) : null;
  })().catch(() => null));
  return tileCache.get(key);
};
const OVERPASS = ['https://overpass-api.de/api/interpreter'];
function classify(t) {
  if (t.man_made === 'tower' && /^(Calgary Tower|CN Tower|Tour CN)$/i.test(t.name || t['name:en'])) return 'tower';
  if (t.attraction === 'big_wheel') return 'wheel';
  if (t['generator:source'] === 'wind' || t['power'] === 'generator' && /wind/.test(t['generator:method'] || '')) return 'wind';
  if (t.man_made === 'chimney') return 'chimney';
  if (t.man_made === 'water_tower') return 'watertower';
  if (t.man_made === 'mast') return 'mast';
  if (t.man_made === 'tower' && /communication|transmission|radio|tv/.test(t['tower:type'] || '')) return 'lattice';
  if (t.man_made === 'tower' && /observation|lookout|cooling|watchtower|monitoring/.test(t['tower:type'] || '')) return 'tower';
  return null;
}
// The map extent determines structure requests. Heights and support matching
// still use the final grid, after the terrain and survey surface are ready.
export async function structureSources(g) {
  const osaka=intersectsOsaka(gridCorners(area(g)));
  return Promise.all([
    (async () => {                                                   // Overpass, best effort, 9 s
      const c = gridCorners(area(g)), lons = c.map(p => p[0]), lats = c.map(p => p[1]);
      const bb = [Math.min(...lats),Math.min(...lons),Math.max(...lats),Math.max(...lons)]
        .map((v,i)=>(i<2 ? Math.floor(v*10000) : Math.ceil(v*10000))/10000).join(',');
      const q = `[out:json][timeout:8];(nwr["attraction"="big_wheel"](${bb});nwr["man_made"~"^(chimney|water_tower|mast|tower)$"](${bb});nwr["generator:source"="wind"](${bb}););out tags geom 600;way["power"~"^(line|minor_line)$"](${bb})->.pl;.pl out body geom 600;node(w.pl)(${bb})["power"~"^(tower|pole|portal|terminal)$"];out skel;way["roller_coaster"="track"](${bb});out body geom 250;`;
      for (const ep of OVERPASS) {
        try {
          const r = await fetch(ep+'?'+new URLSearchParams({data:q}),{signal:AbortSignal.timeout(9000)});
          if (!r.ok) continue; const j = await r.json(); return j.elements || [];
        } catch {}
      }
      return null;
    })(),
    osaka ? fetch(new URL('./data/usj-tracks.json?v=5.47.4',import.meta.url),{signal:AbortSignal.timeout(3500)})
      .then(r=>r.ok?r.json():null).catch(()=>null) : null,
    mapLimited(tileRange(g,13),8,async ([z,x,y])=>({
      z,x,y,L:(await baseTile(z,x,y).catch(()=>null))?.layers.infrastructure
    }))
  ]);
}

export async function structures(g, { dsm, sources } = {}) {
  const loc = localizer(g), W = (g.nx - 1) * g.cell / 2 + 10, D = (g.ny - 1) * g.cell / 2 + 10, found = [], ovPower = [], ovSup = [], power = [];
  // Power line as model points: supports (towers or poles) inside the model, with the height for the voltage.
  const W0 = W - 10, D0 = D - 10;
  // Only overhead lines: underground cables, substation busbars and bays, and disused lines are left out.
  const overhead = t => /^(line|minor_line)$/.test(t.power || '') && !/underground|underwater/.test(`${t.location || ''}`) && !/^(yes|true)$/.test(`${t.underground || ''}`)
    && !/^(busbar|bay)$/.test(`${t.line || ''}`) && !t.disused && !t['disused:power'];
  const addPower = (t, coords, real) => {
    if (!overhead(t)) return;
    const minor = t.power === 'minor_line', v = num(String(t.voltage || '').split(';')[0]) || 0;
    const h = num(t.height) > 0 ? num(t.height) : minor ? 11 : v >= 400000 ? 50 : v >= 200000 ? 40 : v >= 100000 ? 30 : v >= 50000 ? 22 : v > 0 ? 16 : 25;
    const points=coords.map(coord=>{
      if(!coord) return null;
      const [x,z]=loc(...coord);
      return Math.abs(x)>W0 || Math.abs(z)>D0 ? null : [x,z];
    });
    for(const pts of supportRuns(points,real,minor)) power.push({pts,minor:minor||h<18,h,v,name:t.name||t.ref||''});
  };
  const add = (kind, tags, lon, lat, axis, src) => {
    const [x, z] = loc(lon, lat); if (Math.abs(x) > W || Math.abs(z) > D) return;
    if (found.some(f => Math.hypot(f.x - x, f.z - z) < 8 && (f.kind === kind || kind === 'wheel'))) return;
    found.push({ kind, x, z, tags, axis, src });
  };
  const [ovp,localTracks,tiles]=await (sources || structureSources(g));
  for(const {z,x,y,L} of tiles) {
    if(!L) continue;
    for (let k = 0; k < L.length; k++) {
      const f = L.feature(k), p = f.properties;
      if (p.subtype === 'power' && /line/.test(`${p.class}`) && f.type === 2) {   // power lines: vertices inside the tile are towers or poles
        let tags = {}; try { tags = JSON.parse(p.source_tags || '{}'); } catch {}
        const geo = f.loadGeometry(), gj = f.toGeoJSON(x, y, z).geometry, E = f.extent;
        const lls = gj.type === 'LineString' ? [gj.coordinates] : gj.type === 'MultiLineString' ? gj.coordinates : [];
        lls.forEach((cs, r) => ovPower.push({ tags: { power: /minor/.test(p.class) ? 'minor_line' : 'line', ...tags }, coords: cs,
          real: (geo[r] || []).map(pt => pt.x > 0 && pt.y > 0 && pt.x < E && pt.y < E) }));
        continue;
      }
      if (/^power_(tower|pole)$/.test(`${p.class}`) && f.type === 1) {   // supports, to place towers only where they stand
        const c = f.toGeoJSON(x, y, z).geometry.coordinates; ovSup.push(loc(c[0], c[1])); continue;
      }
      if (!/tower|mast|chimney|generator|water/.test(`${p.class}`)) continue;
      let tags = {}; try { tags = JSON.parse(p.source_tags || '{}'); } catch {}
      const kind = classify(tags) || (p.class === 'communication_tower' ? 'lattice' : null); if (!kind) continue;
      const gj = f.toGeoJSON(x, y, z).geometry, pt = gj.type === 'Point' ? gj.coordinates : centroidLL(gj);
      if (pt) add(kind, tags, pt[0], pt[1], null, 'Overture');
    }
  }
  // Supports: where a line has towers or poles mapped, only those vertices carry it; bends and junctions between them do not.
  // Omit unsupported runs rather than invent poles from geometry vertices.
  if (ovp) {
    const sup = new Set(ovp.filter(e => e.type === 'node').map(e => e.id));
    for (const e of ovp) if (e.type === 'way' && e.tags?.power && e.geometry?.length) {
      const real = e.nodes?.length === e.geometry.length ? e.nodes.map(id => sup.has(id)) : null;
      addPower(e.tags,e.geometry.map(p=>p && [p.lon,p.lat]),real);
    }
  } else for (const l of ovPower) {
    const near = l.coords.map(([lon, lat]) => { const [px, pz] = loc(lon, lat); return ovSup.some(q => Math.hypot(q[0] - px, q[1] - pz) < 3); });
    addPower(l.tags,l.coords,l.real.map((v,i)=>v && near[i]));
  }
  for (const e of ovp || []) {
    const t = e.tags || {}, kind = classify(t); if (!kind) continue;
    let lon, lat, axis = null;
    if (e.type === 'node') { lon = e.lon; lat = e.lat; }
    else if (e.geometry?.length) {
      lon = e.geometry.reduce((s2, p) => s2 + p.lon, 0) / e.geometry.length; lat = e.geometry.reduce((s2, p) => s2 + p.lat, 0) / e.geometry.length;
      if (kind === 'wheel') {                                        // a wheel's outline runs along its plane
        const pts = e.geometry.map(p => loc(p.lon, p.lat)), b = obb(pts); if (b) axis = [b.ux, b.uz];
      }
    } else continue;
    const [x, z] = loc(lon, lat);
    const i = found.findIndex(f => Math.hypot(f.x - x, f.z - z) < 8); if (i >= 0) found.splice(i, 1);   // Overpass has the fuller tags
    add(kind, t, lon, lat, axis, 'OpenStreetMap');
  }
  // OSM wheel outlines commonly lack dimensions. Only match the two known sites.
  for(const wheel of observationWheels) {
    const [x,z]=loc(...wheel.center);
    if(Math.abs(x)>W-10 || Math.abs(z)>D-10) continue;
    const [ax,az]=loc(...wheel.end);
    const foundWheel=found.find(f=>f.kind==='wheel' && Math.hypot(f.x-x,f.z-z)<35);
    const item=foundWheel || {kind:'wheel',tags:{},src:'Landmark model'};
    Object.assign(item,{x,z,axis:[ax-x,az-z],wheel});
    if(!foundWheel) found.push(item);
  }
  const DEF = { lattice: 60, mast: 50, chimney: 40, watertower: 35, wind: 90, tower: 30, wheel: 60 };
  const towers = siteLandmarks(loc, W - 10, D - 10).filter(l => ['cn','calgary','eiffel'].includes(l.key));
  for (const l of towers) {
    // Small turbines on the tower are mounted in the truss, not ground-based masts.
    if (l.key==='eiffel') for (let i=found.length-1;i>=0;i--) {
      const f=found[i];
      if (f.kind==='wind' && Math.hypot(f.x-l.x,f.z-l.z)<25) found.splice(i,1);
    }
    const matches = found.filter(f => ['tower','lattice','mast'].includes(f.kind) && Math.hypot(f.x-l.x,f.z-l.z) < 17);
    const item = matches.find(f => f.tags.name === l.name) || matches[0];
    for (const m of matches) found.splice(found.indexOf(m),1);
    found.push({ kind:'tower', x:l.x, z:l.z, profile:l.key, src:'Landmark model', tags: { name:l.name, height:item?.tags?.name === l.name ? item.tags.height : undefined } });
  }
  // Remove generic OSM lattice/mast placeholders overlapping custom landmarkDetail towers.
  for (const l of siteLandmarks(loc, W - 10, D - 10).filter(x => ['sky_tower_ak','space_needle','tokyo_tower','tokyo_skytree'].includes(x.key))) {
    for (let i = found.length - 1; i >= 0; i--) {
      if (['tower','lattice','mast'].includes(found[i].kind) && Math.hypot(found[i].x - l.x, found[i].z - l.z) < 35) found.splice(i, 1);
    }
  }
  const tracks=Array.isArray(localTracks?.ways) && Array.isArray(localTracks?.rides)
    ? localTracks : liveRoutes(ovp);
  for(const way of tracks.ways) way.points=way.points.map(pt=>loc(...pt));
  return { tracks, list: found.map(f => {
    const t = f.tags, tagH = num(t.height), hub = num(t['height:hub']) || num(t.hub_height);
    let h = tagH > 0 ? tagH : NaN, from = 'mapped';
    if(f.wheel && !(h>0)) { h=f.wheel.height; from='nominal'; }
    const profile = f.profile;
    if (profile && !(h > 0)) { h = profile === 'cn' ? 553.3 : profile === 'eiffel' ? 330 : 191; from = 'nominal'; }
    if (!(h === h) && dsm) {                                         // highest lidar surface within 4 m
      let top = -Infinity; const gnd = gridAt(g, g.z, f.x, f.z);
      for (let dz = -4; dz <= 4; dz += g.cell) for (let dx = -4; dx <= 4; dx += g.cell) { const v = gridAt(g, dsm, f.x + dx, f.z + dz); if (v > top) top = v; }
      if (top - gnd > 5) { h = top - gnd; from = 'lidar'; }
    }
    if (!(h === h)) { h = DEF[f.kind]; from = 'typical'; }
    const rotor = num(t['rotor:diameter']) || num(t['generator:rotor:diameter']);
    return { kind: f.kind, profile, x: f.x, z: f.z, h, from, hub: f.kind === 'wind' ? (hub || (from === 'mapped' && rotor ? h - rotor / 2 : h * 0.62)) : 0,
      cabins:f.wheel?.cabins, wheelKey:f.wheel?.key, d: num(t.diameter) || f.wheel?.diameter || (f.kind === 'wind' ? rotor || h * 0.7 : f.kind === 'wheel' ? h * 0.9 : 0), axis: f.axis, name: f.wheel?.name || t.name || t['name:en'] || '', src: f.src };
  }), power, overpass: ovp != null };
}
const centroidLL = gj => { const r = gj.type === 'Polygon' ? gj.coordinates[0] : gj.type === 'MultiPolygon' ? gj.coordinates[0][0] : gj.type === 'LineString' ? gj.coordinates : null; if (!r?.length) return null;
  return [r.reduce((s2, p) => s2 + p[0], 0) / r.length, r.reduce((s2, p) => s2 + p[1], 0) / r.length]; };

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
export const BTYPE = { flat: 0, gable: 1, tank: 2, lidar: 3, part: 4 };
// Roof shapes for building parts (OpenStreetMap roof:shape via Overture): 0 flat, 1 pyramid (pyramidal, hipped, …), 2 dome,
// 3 onion, 4 cone or spire, 5 gabled, 6 skillion (drawn flat), 7 hipped.
export const ROOF = { flat: 0, skillion: 6, gabled: 5, pyramidal: 1, hipped: 7, half_hipped: 1, mansard: 1, gambrel: 5, saltbox: 5, side_hipped: 1,
  dome: 2, round: 2, onion: 3, cone: 4, spire: 4 };
const num = v => { const n = parseFloat(String(v ?? '').replace(',', '.')); return n === n ? n : NaN; };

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

async function alternateBuildings(z,x,y) {
  const key='versa/'+[z,x,y].join('/');
  if(!tileCache.has(key)) tileCache.set(key,(async()=>{
    const r=await fetch('https://tiles.versatiles.org/tiles/osm-vector/'+[z,x,y].join('/'),{signal:AbortSignal.timeout(3200)});
    if(!r.ok) return null;
    return new VectorTile(new Pbf(new Uint8Array(await r.arrayBuffer()))).layers.buildings || null;
  })().catch(()=>null));
  return tileCache.get(key);
}

// Footprints and municipal models depend on the extent only. Start the
// downloads while elevation is pending, then place them on the final grid.
const lonLatBox = g => { const c = gridCorners(g), x = c.map(p => p[0]), y = c.map(p => p[1]); return [Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y)]; };
// Optional sources that can be slow, wrapped so that the first buildings do not wait for them.
const late = (name, p) => { const l = { name, ready:false }; l.late = p.finally(() => { l.ready = true; }); return l; };
export async function buildingSources(g) {
  const loc=localizer(g);
  return Promise.all([
    Promise.all(tileRange(g, 14).map(async ([z,x,y]) => {
      const [vt, osm] = await Promise.all([overtureTile(z,x,y), openFreeMapTile(z,x,y)]);
      const alternate=!osm?.layers.building && !vt?.layers.building ? await alternateBuildings(z,x,y) : null;
      return { vt, osm, alternate, z, x, y };
    })),
    late('city data', cityRoofs(gridCorners(area(g)), loc)), plateauBuildings(g), municipalMeshes(g), late('city data', edmontonInventory(gridCorners(g),loc)), newYork(g,gridCorners(g)),
    late('NRCan outlines', canadaBuildings(lonLatBox(g)))
  ]);
}

export async function buildings(g, { dsm, surfaceCell = g.cell, fit = true, extra = null, sources = null, early = false } = {}) {
  const loc = localizer(g), W = (g.nx - 1) * g.cell / 2, D = (g.ny - 1) * g.cell / 2;
  const [tiles, cityP, plateau, alberta, inventoryP, nyc, nrcanP] = await (sources || buildingSources(g));
  // Early: only what has arrived. NRCan's outlines also need the lidar surface, which weeds out the wrong ones.
  const take = (l, none, usable = true) => early && !(l.ready && usable) ? none : l.late;
  const [city, inventory, nrcan] = await Promise.all([take(cityP, { roofs:new Footprints(), features:[] }), take(inventoryP, {}), take(nrcanP, [], !!dsm)]);
  await loadPacks(g.frame);
  const index = new Footprints(), sites = siteLandmarks(loc, W, D);
  const seen = new Set(), out = [];
  // building parts (towers, spires, domes, wings with their own heights and roofs), by building
  const partsOf = new Map(), seenPart = new Set();
  for (const { vt, z, x, y } of tiles) {
    const L = vt?.layers.building_part; if (!L) continue;
    for (let k = 0; k < L.length; k++) {
      const f = L.feature(k), p = f.properties; if (p.is_underground || !p.building_id) continue;
      if (p.id && seenPart.has(p.id)) continue; if (p.id) seenPart.add(p.id);
      const gj = f.toGeoJSON(x, y, z), polys = gj.geometry.type === 'Polygon' ? [gj.geometry.coordinates] : gj.geometry.type === 'MultiPolygon' ? gj.geometry.coordinates : [];
      for (const poly of polys) { if (!partsOf.has(p.building_id)) partsOf.set(p.building_id, []); partsOf.get(p.building_id).push({ p, ring: poly[0] }); }
    }
  }
  const stats = { total: 0, lidarHeight: 0, sourceHeight: 0, defaultHeight: 0, dropped: 0, tanks: 0, gables: 0, fromLidar: 0, shifted: 0, sources: {} };
  const covered = new Uint8Array(g.nx * g.ny);                        // cells under a footprint (for lidar-found structures)
  const cellOf = (x, z) => { const i = Math.round(x / g.cell + (g.nx - 1) / 2), j = Math.round(z / g.cell + (g.ny - 1) / 2); return i < 0 || j < 0 || i >= g.nx || j >= g.ny ? -1 : j * g.nx + i; };
  const local = (extra || []).filter(({ ring }) => {
    const [x,z] = loc(...ring[0]);
    return Math.abs(x)<W+500 && Math.abs(z)<D+500;
  }).map(({ ring,height })=>({
    properties: { height, '@geometry_source':'Local GeoJSON' },
    toGeoJSON:()=>({ geometry:{type:'Polygon', coordinates:[ring]} })
  }));
  const meshIndex=new Footprints();
  const meshes=alberta.concat(plateau);
  const batches = [
    {layer:{length:meshes.length,feature:i=>meshes[i]},cityMesh:true},
    ...tiles.map(t => ({ ...t, layer:t.vt?.layers.building })),
    {layer:{length:nyc.length,feature:i=>nyc[i]},ny:true},
    ...tiles.map(t => ({ ...t, layer:t.osm?.layers.building, fallback:true })),
    ...tiles.filter(t=>t.alternate).map(t=>({...t,layer:t.alternate,versa:true})),
    { layer: { length:city.features.length, feature:i=>city.features[i] }, municipal:true },
    { layer: { length:local.length, feature:i=>local[i] }, imported:true },
    // Last: these only fill gaps, so names, uses and roof shapes mapped by people stay.
    { layer: { length:nrcan.length, feature:i=>({ properties:{ height:nrcan[i].height, '@geometry_source':NRCAN }, toGeoJSON:()=>({ geometry:{ type:'Polygon', coordinates:[nrcan[i].ring] } }) }) }, lidarMade:true }
  ];
  for (const { layer, fallback, municipal, imported, ny, versa, cityMesh, lidarMade, z, x, y } of batches) {
    if (!layer) continue;
    for (let k = 0; k < layer.length; k++) {
      const f = layer.feature(k), p = { ...f.properties };
      if (p.is_underground || (fallback && p.hide_3d)) continue;
      if(versa) {
        if(p.part || p.hide_3d || p.min_height>0) continue;
        p['@geometry_source']='OpenStreetMap via VersaTiles';
      }
      if (fallback) {
        p['@geometry_source'] = 'OpenStreetMap';
        p.height = p.render_height;
      }
      if (p.id && seen.has(p.id)) continue; if (p.id) seen.add(p.id);
      const gj = cityMesh ? null : f.toGeoJSON(x, y, z);
      const polys = cityMesh ? [[f.ring]] : gj.geometry.type === 'Polygon' ? [gj.geometry.coordinates] : gj.geometry.type === 'MultiPolygon' ? gj.geometry.coordinates : [];
      for (const poly of polys) {
        let ring = cityMesh ? f.ring : poly[0].map(([lon, lat]) => loc(lon, lat));
        if (ring.length > 1 && ring[0][0] === ring[ring.length - 1][0] && ring[0][1] === ring[ring.length - 1][1]) ring = ring.slice(0, -1);
        if (ring.length < 3) continue;
        let cxs = 0, czs = 0; for (const [a, b] of ring) { cxs += a; czs += b; } cxs /= ring.length; czs /= ring.length;
        if (Math.abs(cxs) > W || Math.abs(czs) > D) continue;
        // slivers and broken shapes: tiny, or thinner than 2.5 m on average (2 × area / perimeter)
        const area = polyArea(ring), per = polyPerim(ring);
        if (area < 18 || 2 * area / per < 1.25) { stats.dropped++; continue; }
        if (!cityMesh && meshes.length) {
          const match=meshIndex.match(ring);
          if(match) {
            const name=p['@name'] || p.name;
            const target=match.info.info || match.info;
            if(!target.name && typeof name==='string' && name && inside(match.ring,cxs,czs)
                && Math.abs(polyArea(match.ring)/area-1)<.15) {
              target.name=name;
              target.nameSource=p['@geometry_source'] || 'Overture';
            }
            // Inherit mapped building class/subtype for untagged municipal solids (v2.8).
            if(match.info.entry && !match.info.entry.landmark && (p.class || p.subtype) && inside(match.ring,cxs,czs)) {
              const s=facade(p,match.info.entry.height,null);
              if(s!==0 && s!==1) match.info.entry.style=s;
            }
            continue;
          }
        }
        if ((fallback || municipal || imported || ny || versa || lidarMade) && index.match(ring)) continue;
        if (lidarMade && (!looksBuilt(area, obb(ring)) || index.share(ring) > .2)) continue;
        // The fountain sculpture is mapped as a circular building in some sources.
        if(!cityMesh && sites.some(l=>l.key==='globe' && Math.hypot(cxs-l.x,czs-l.z)<4 && area<220)) continue;
        const site = sites.find(l => (l.id && p.id === l.id) ||
          (l.clear && Math.hypot(cxs-l.x,czs-l.z)<l.clear && area>l.area) ||
          (l.key==='eiffel' && (inside(ring,l.x,l.z) || (/tour eiffel|eiffel tower/i.test(p['@name'] || p.name) && Math.hypot(cxs-l.x,czs-l.z)<85))) ||
          (l.key==='glass' && Math.hypot(cxs-l.x,czs-l.z)<40) ||
          (l.key==='commonwealth' && Math.hypot(cxs-l.x,czs-l.z)<70 && area>6000) ||
          (l.key==='saddledome' && Math.hypot(cxs-l.x,czs-l.z)<65 && area>4000) ||
          (l.key==='rogers_to' && Math.hypot(cxs-l.x,czs-l.z)<85 && area>6000) ||
          (l.key==='bc_place' && Math.hypot(cxs-l.x,czs-l.z)<85 && area>6000) ||
          (l.key==='canada_place' && Math.hypot(cxs-l.x,czs-l.z)<85 && (+p.height || 0)<35 && area>1200) ||
          (l.key==='olympic_mtl' && Math.hypot(cxs-l.x,czs-l.z)<90 && area>6000) ||
          (l.key==='biosphere' && Math.hypot(cxs-l.x,czs-l.z)<42 && area>800) ||
          (l.key==='oslo_opera' && Math.hypot(cxs-l.x,czs-l.z)<75 && area>2500) ||
          (l.key==='atomium' && Math.hypot(cxs-l.x,czs-l.z)<48) ||
          (l.key==='sky_tower_ak' && Math.hypot(cxs-l.x,czs-l.z)<24) ||
          (l.key==='cologne_dom' && Math.hypot(cxs-l.x,czs-l.z)<82 && area>200) ||
          (l.key==='louvre_pyramid' && Math.hypot(cxs-l.x,czs-l.z)<32) ||
          (l.key==='arc_triomphe' && Math.hypot(cxs-l.x,czs-l.z)<38) ||
          (l.key==='notre_dame' && Math.hypot(cxs-l.x,czs-l.z)<78 && area>200) ||
          (l.key==='grossmunster' && Math.hypot(cxs-l.x,czs-l.z)<42 && area>180) ||
          (l.key==='hanover_rathaus' && Math.hypot(cxs-l.x,czs-l.z)<72 && area>1200) ||
          (l.key==='parliament_ott' && (Math.hypot(cxs-l.x,czs-l.z)<28 || (Math.hypot(cxs-l.x,czs-l.z)<95 && area>400))) ||
          (l.key==='frontenac' && Math.hypot(cxs-l.x,czs-l.z)<75 && area>400) ||
          (l.key==='space_needle' && Math.hypot(cxs-l.x,czs-l.z)<32) ||
          (l.key==='transamerica' && Math.hypot(cxs-l.x,czs-l.z)<36) ||
          (l.key==='sydney_opera' && Math.hypot(cxs-l.x,czs-l.z)<92 && area>200) ||
          (l.key==='tokyo_tower' && Math.hypot(cxs-l.x,czs-l.z)<42) ||
          (l.key==='tokyo_skytree' && Math.hypot(cxs-l.x,czs-l.z)<52) ||
          (l.key==='big_ben' && Math.hypot(cxs-l.x,czs-l.z)<24) ||
          (l.key==='statue_liberty' && Math.hypot(cxs-l.x,czs-l.z)<42) ||
          (l.key==='giza' && Math.hypot(cxs-l.x,czs-l.z)<130) ||
          (l.key==='chichen_itza' && Math.hypot(cxs-l.x,czs-l.z)<42) ||
          (l.key==='colosseum' && Math.hypot(cxs-l.x,czs-l.z)<105) ||
          (l.key==='pantheon' && Math.hypot(cxs-l.x,czs-l.z)<46) ||
          (l.key==='parthenon' && Math.hypot(cxs-l.x,czs-l.z)<45) ||
          (l.key==='taj_mahal' && Math.hypot(cxs-l.x,czs-l.z)<68) ||
          (l.key==='pont_du_gard' && Math.hypot(cxs-l.x,czs-l.z)<145) ||
          (l.key==='angkor_wat' && Math.hypot(cxs-l.x,czs-l.z)<125) ||
          (l.key==='teotihuacan' && Math.hypot(cxs-l.x,czs-l.z)<135) ||
          (l.key==='tikal' && Math.hypot(cxs-l.x,czs-l.z)<32) ||
          (l.key==='borobudur' && Math.hypot(cxs-l.x,czs-l.z)<72) ||
          (l.key==='prambanan' && Math.hypot(cxs-l.x,czs-l.z)<68) ||
          (l.key==='ziggurat_ur' && Math.hypot(cxs-l.x,czs-l.z)<45) ||
          (l.key==='machu_picchu' && Math.hypot(cxs-l.x,czs-l.z)<85) ||
          (l.key==='roman_forum' && Math.hypot(cxs-l.x,czs-l.z)<78 && area>180) ||
          (l.key==='epidaurus' && Math.hypot(cxs-l.x,czs-l.z)<65) ||
          (l.key==='pompeii' && Math.hypot(cxs-l.x,czs-l.z)<78) ||
          (l.key==='segovia_aqueduct' && Math.hypot(cxs-l.x,czs-l.z)<115 && area>80) ||
          (l.key==='pula_arena' && Math.hypot(cxs-l.x,czs-l.z)<78) ||
          (l.key==='ephesus' && Math.hypot(cxs-l.x,czs-l.z)<30) ||
          (l.key==='neuschwanstein' && Math.hypot(cxs-l.x,czs-l.z)<65) ||
          (l.key==='himeji_castle' && Math.hypot(cxs-l.x,czs-l.z)<45) ||
          (l.key==='osaka_castle' && Math.hypot(cxs-l.x,czs-l.z)<45) ||
          (l.key==='mont_saint_michel' && Math.hypot(cxs-l.x,czs-l.z)<65) ||
          (l.key==='tower_of_london' && Math.hypot(cxs-l.x,czs-l.z)<72) ||
          (l.key==='castel_sant_angelo' && Math.hypot(cxs-l.x,czs-l.z)<64) ||
          (l.key==='naarden' && Math.hypot(cxs-l.x,czs-l.z)<32) ||
          (l.key==='edinburgh_castle' && Math.hypot(cxs-l.x,czs-l.z)<68) ||
          (l.key==='alhambra' && Math.hypot(cxs-l.x,czs-l.z)<105) ||
          (l.key==='chambord' && Math.hypot(cxs-l.x,czs-l.z)<90) ||
          (l.key==='windsor_castle' && Math.hypot(cxs-l.x,czs-l.z)<115) ||
          (l.key==='carcassonne' && Math.hypot(cxs-l.x,czs-l.z)<135 && area>200) ||
          (l.key==='palmanova' && Math.hypot(cxs-l.x,czs-l.z)<38) ||
          (l.key==='prague_castle' && Math.hypot(cxs-l.x,czs-l.z)<115 && area>200) ||
          (l.key!=='globe' && !p.id && inside(ring,l.x,l.z)));
        const key = (cityMesh && p.key) || site?.key;
        let sh = null;
        if (!cityMesh && dsm && fit) {                                            // footprint onto the building the lidar shows
          sh = alignFootprint(g, dsm, ring);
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
        // Drawn from lidar, so a surface that shows nothing here means it is gone, or never was a building.
        if (lidarMade && roof.length >= 4 && !(top >= 2)) { stats.dropped++; continue; }
        if (!cityMesh && top >= 2.2 && top < 250) { h = top; src = 'lidar'; }
        if (!(h > 0) && !municipal && (fallback || !p.height)) {
          const roof = city.roofs.match(ring);
          if (roof && Math.abs(polyArea(roof.ring)/area - 1) < .35) {
            h = roof.info; src = 'source'; stats.cityHeights = (stats.cityHeights || 0) + 1;
          }
        }
        if (!(h === h) && p.height > 0) { h = p.height; src = 'source'; }
        if (!(h === h) && p.num_floors > 0) { h = p.num_floors * 3.2; src = 'source'; }
        if (!(h === h)) h = 6;
        stats[src === 'lidar' ? 'lidarHeight' : src === 'source' ? 'sourceHeight' : 'defaultHeight']++;
        index.add(ring);
        if (imported) stats.imported = (stats.imported || 0) + 1;
        if (municipal) stats.city = (stats.city || 0) + 1;
        if (lidarMade) stats.nrcan = (stats.nrcan || 0) + 1;
        if (fallback) stats.osm = (stats.osm || 0) + 1;
        const sname = p['@geometry_source'] || 'Other'; stats.sources[sname] = (stats.sources[sname] || 0) + 1; stats.total++;
        const base = ground - g.zmin - 0.3;
        const style = facade(p,h,key);
        const name = site?.name || p['@name'] || p.name || '';
        const pitch=h/Number(p.num_floors);
        const address=inventory.index?.size ? parcelAddress(inventory.index,index.keys(ring),ring) : undefined;
        if(address) stats.addresses=(stats.addresses||0)+1;
        const info = {address,storey:pitch>=2.6 && pitch<=5.5 ? pitch : 0, name: typeof name==='string' ? name : '', kind:p.class || p.subtype || 'Building',
          source:sname==='Other' ? 'Overture' : sname, height:h, basis:src==='lidar'?'lidar':src==='source' && p.height && !fallback?'mapped':'estimate'};
        const emit = obj => out.push({ ...obj, style, landmark:key, info });
        if(cityMesh) {
          const entry={type:5,ring,base,height:h,mesh:f.mesh,P:[],style,landmark:key,info};
          meshIndex.add(ring,{info,entry});
          const field=alberta.length?'municipal':'plateau';
          stats[field]=(stats[field]||0)+1;
          out.push(entry);
          continue;
        }
        // Mapped in parts (landmarks, churches, stepped buildings): each part with its own base, height and roof.
        const parts = !fallback && p.id ? partsOf.get(p.id) : null;
        if (parts?.length) {
          const before = out.length;
          for (const { p: q, ring: pr } of parts) {
            let r2 = pr.map(([lon, lat]) => loc(lon, lat)); if (sh) r2 = r2.map(([a, b]) => [a + sh[0], b + sh[1]]);
            if (r2.length > 1 && r2[0][0] === r2[r2.length - 1][0] && r2[0][1] === r2[r2.length - 1][1]) r2 = r2.slice(0, -1);
            if (r2.length < 3 || polyArea(r2) < 1) continue;
            const minH = num(q.min_height) > 0 ? num(q.min_height) : num(q.min_floor) > 0 ? num(q.min_floor) * 3.2 : 0;
            let topH = num(q.height) > 0 ? num(q.height) : num(q.num_floors) > 0 ? num(q.num_floors) * 3.2 : h;
            if (topH <= minH) topH = minH + 3;
            stats.parts = (stats.parts || 0) + 1;
            emit(partEntry(r2, base, minH, topH, q.roof_shape, num(q.roof_height)));
          }
          if (out.length > before) continue;
        }
        if (fallback && p.render_min_height > 0 && p.render_height > p.render_min_height) {
          emit(partEntry(ring, base, +p.render_min_height, +p.render_height, 'flat', 0));
          continue;
        }
        // Whole buildings with a mapped roof shape other than flat (gabled roofs keep the lidar test below).
        const rs = ROOF[p.roof_shape];
        if (rs && rs !== ROOF.gabled && rs !== ROOF.skillion) { stats.shaped = (stats.shaped || 0) + 1; emit(partEntry(ring, base, 0, src === 'source' ? h : Math.max(h, num(p.height) || 0), p.roof_shape, num(p.roof_height))); continue; }
        // tanks: round outlines (isoperimetric quotient near 1)
        const q = 4 * Math.PI * area / (per * per);
        // Round is not enough (kiosks, cafés, rotundas): a tank is tagged as one, or is an unnamed round building
        // with no floors, levels or town use mapped.
        const tankTag = /tank|silo|gasometer/.test(`${p.class || ''} ${p.subtype || ''}`);
        // Small lidar-drawn outlines have rounded corners, so round proves little there.
        const plainRound = !(lidarMade && area < 100) && !p['@name'] && !(p.num_floors > 0) && p.level == null && p.min_floor == null && (!p.subtype || /industrial|agricultural|outbuilding/.test(p.subtype)) && (!p.class || /industrial|storage|farm|barn|silo|tank|warehouse/.test(p.class));
        if (q > 0.86 && ring.length >= 8 && (tankTag || plainRound) && h < 45) {
          // Footprints can sit a few metres off the real tank: where the lidar shows it, use the lidar's centre and size.
          let tx = cxs, tz = czs, tr = Math.sqrt(area / Math.PI);
          const fit = dsm && src === 'lidar' ? fitTank(g, dsm, cxs, czs, tr, h) : null;
          if (fit) { tx = fit.x; tz = fit.z; tr = fit.r; stats.tanksFitted = (stats.tanksFitted || 0) + 1; for (const c of fit.cells) covered[c] = 1; }
          emit({ type: BTYPE.tank, ring, base, height: h + 0.3, P: [tx, tz, tr, 0, 0, 0, h + 0.3, h + 0.3] }); stats.tanks++; continue;
        }
        // gable roofs: near-rectangular outline with a clear spread in roof heights
        const box = obb(ring);
        if (!key && h < 25 && src === 'lidar' && box && area / (4 * box.hl * box.hw) > 0.85 && roof.length >= 6) {
          const eave = pct(roof, 0.15), ridge = pct(roof, 0.95);
          if (ridge - eave > Math.max(1.0, 0.18 * box.hw) && eave > 1.8 && ridge - eave < Math.min(9, box.hw * 1.5)) {
            emit({ type: BTYPE.gable, ring, base, height: ridge + 0.3, P: [box.cx, box.cz, box.ux, box.uz, box.hl, box.hw, eave + 0.3, ridge + 0.3] }); stats.gables++; continue;
          }
        }
        emit({ type: BTYPE.flat, ring, base, height: h + 0.3, P: [0, 0, 0, 0, 0, 0, h + 0.3, h + 0.3] });
      }
    }
  }
  // Structures the lidar shows but the footprints miss: raised (> 3 m), smooth on top (roofs, not tree crowns),
  // at least 40 m², not under a footprint, with walls (the surface drops sharply all round; canopy tapers).
  // Only from a surface of 2 m or finer: at 4 m, canopy is as smooth as a roof (v0.6.17 found 80 "buildings" in forest).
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
  // Pack for transfer. params2 (4 per building): for parts, the outline's long axis and half sizes (gabled roofs).
  let nPts = 0; for (const b of out) nPts += b.ring.length;
  const pts = new Float32Array(nPts * 2), starts = new Uint32Array(out.length + 1), base = new Float32Array(out.length), height = new Float32Array(out.length);
  const type = new Uint8Array(out.length), params = new Float32Array(out.length * 8), params2 = new Float32Array(out.length * 4);
  let p = 0; out.forEach((b, i) => { starts[i] = p / 2; for (const [a, c] of b.ring) { pts[p++] = a; pts[p++] = c; } base[i] = b.base; height[i] = b.height; type[i] = b.type; params.set(b.P, i * 8); if (b.P2) params2.set(b.P2, i * 4); });
  starts[out.length] = p / 2;
  return { pts, starts, base, height, type, params, params2, stats, sites, retryCity:!!(alberta.incomplete || inventory.incomplete || nyc.incomplete || nrcan.incomplete),nycTruncated:!!nyc.truncated, transit:inventory.transit, streetTrees:inventory.trees, meshes:out.map(b=>b.mesh || null), info:out.map(b=>b.info || null),
    styles: Uint8Array.from(out, b => b.style || 0), landmark: out.map(b => b.landmark || null) };
}

// ---------- roads and water ----------
function abCutlines(g) {
  const c = gridCorners(area(g)), lons = c.map(p => p[0]), lats = c.map(p => p[1]);
  if (Math.max(...lons) < -120.1 || Math.min(...lons) > -109.9 || Math.max(...lats) < 48.9 || Math.min(...lats) > 60.1) return Promise.resolve([]);
  const env = `${Math.min(...lons)},${Math.min(...lats)},${Math.max(...lons)},${Math.max(...lats)}`;
  return once(`cut/${env}`, async () => {
  const out = [], deadline = performance.now() + 5500; let offset = 0;
  for (let page = 0; page < 3; page++) {                            // cap at 3 pages / 5.5 s so a slow server never stalls Roads & water
    const left = Math.max(1000, Math.round(deadline - performance.now()));
    const j = await fetch(`${AB_CUTLINES}/query?where=1%3D1&geometry=${env}&geometryType=esriGeometryEnvelope&inSR=4326&spatialRel=esriSpatialRelIntersects&outSR=4326&outFields=FEATURE_TYPE_DESC&returnGeometry=true&geometryPrecision=6&resultOffset=${offset}&f=geojson`,{signal:AbortSignal.timeout(Math.min(4500, left))})
      .then(r => r.ok ? r.json() : null).catch(() => null);
    if (!j?.features) return page ? out : null;
    const f = j.features; out.push(...f); offset += f.length;
    if (!f.length || (!j.exceededTransferLimit && !(j.properties && j.properties.exceededTransferLimit)) || performance.now() >= deadline) break;
  }
  return out;
  });
}

async function pipelineLines(g) {
  const corners=gridCorners(area(g));
  if(!pipelinesTiles && !corners.some(([x,y])=>x>=-120.1 && x<=-109.9 && y>=48.9 && y<=60.1)) return [];
  const src = await pipelinesSource(); if (!src) return [];
  const h = await src.getHeader(), z = Math.min(14, h.maxZoom);
  const out = [];
  const tiles=await mapLimited(tileRange(g,z),8,async ([zz,x,y])=>({
    zz,x,y,r:await src.getZxy(zz,x,y).catch(()=>null)
  }));
  for (const {zz,x,y,r} of tiles) {
    if(!r) continue;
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
  if (Math.max(...lons) < -120.1 || Math.min(...lons) > -109.9 || Math.max(...lats) < 48.9 || Math.min(...lats) > 60.1) return Promise.resolve([]);   // Alberta only
  const env = `${Math.min(...lons)},${Math.min(...lats)},${Math.max(...lons)},${Math.max(...lats)}`;
  const q = id => fetch(`${AB_HYDRO}/${id}/query?where=1%3D1&geometry=${env}&geometryType=esriGeometryEnvelope&inSR=4326&spatialRel=esriSpatialRelIntersects&outSR=4326&outFields=FEATURE_TYPE,NAME&returnGeometry=true&geometryPrecision=6&f=geojson`,{signal:AbortSignal.timeout(6000)})
    .then(r => r.ok ? r.json() : null).then(j => j?.features ? j.features.map(f => ({ ...f, layer: id })) : null).catch(() => null);
  return once(`hydro/${env}`, async () => { const got = await Promise.all([72, 77, 107, 108].map(q)); return got.some(Boolean) ? got.flatMap(l => l || []) : null; });
}

function inBC(corners) {
  const lons = corners.map(p => p[0]), lats = corners.map(p => p[1]);
  return Math.max(...lons) >= -139.1 && Math.min(...lons) <= -114.0 && Math.max(...lats) >= 48.2 && Math.min(...lats) <= 60.1;
}

export function normalizeBcerPipe(p) {
  if (!p) return null;
  const lenM = Number(p.PHYSICAL_PIPE_LENGTH);
  return {
    lic: p.PROJECT_NUMBER || '',
    line: p.SEGMENT_NUMBER != null ? String(p.SEGMENT_NUMBER) : '',
    co: p.PROPONENT || '',
    st: p.STATUS || '',
    sub: p.LINE_TYPE_DESC || p.LINE_TYPE || 'Pipeline',
    len: Number.isFinite(lenM) && lenM > 0 ? +(lenM / 1000).toFixed(2) : undefined,
    src: 'BCER',
  };
}

function bcPipelines(g) {
  const c = gridCorners(area(g));
  if (!inBC(c)) return Promise.resolve([]);
  const lons = c.map(p => p[0]), lats = c.map(p => p[1]);
  const env = `${Math.min(...lons)},${Math.min(...lats)},${Math.max(...lons)},${Math.max(...lats)}`;
  return once(`bcpipe/${env}`, async () => {
    const out = [];
    for (let offset = 0; offset < 4000; offset += 1000) {
      const url = `${BC_PIPELINES}/query?where=1%3D1&geometry=${env}&geometryType=esriGeometryEnvelope&inSR=4326&spatialRel=esriSpatialRelIntersects&outSR=4326&outFields=PROJECT_NUMBER,SEGMENT_NUMBER,LINE_TYPE,LINE_TYPE_DESC,PHYSICAL_PIPE_LENGTH,STATUS,PROPONENT&returnGeometry=true&geometryPrecision=6&resultOffset=${offset}&resultRecordCount=1000&f=geojson`;
      const j = await fetch(url, { signal: AbortSignal.timeout(6000) }).then(r => r.ok ? r.json() : null).catch(() => null);
      if (!j?.features) return offset ? out : null;
      const feats = j.features;
      for (const f of feats) out.push({ ...f, properties: normalizeBcerPipe(f.properties) });
      if (feats.length < 1000 || (!j?.exceededTransferLimit && !j?.properties?.exceededTransferLimit)) break;
    }
    return out;
  });
}

function bcHydro(g) {
  const c = gridCorners(area(g));
  if (!inBC(c)) return Promise.resolve([]);
  const lons = c.map(p => p[0]), lats = c.map(p => p[1]);
  const env = `${Math.min(...lons)},${Math.min(...lats)},${Math.max(...lons)},${Math.max(...lats)}`;
  const layers = [
    ['whse_basemapping.fwa_stream_networks_sp', 'bc_stream', 'gnis_name,edge_type,stream_order'],
    ['whse_basemapping.fwa_lakes_poly', 'bc_water', 'gnis_name_1'],
    ['whse_basemapping.fwa_rivers_poly', 'bc_water', 'gnis_name_1'],
    ['whse_basemapping.fwa_wetlands_poly', 'bc_wetland', 'gnis_name_1'],
  ];
  const q = ([col, tag, props]) => fetch(`${BC_FWA}/${col}/items?bbox=${env}&limit=2000&properties=${props}&f=json`, { signal: AbortSignal.timeout(12000) })
    .then(r => r.ok ? r.json() : null)
    .then(j => j?.features ? j.features.map(f => ({ ...f, layer: tag })) : null)
    .catch(() => null);
  return once(`bchydro/${env}`, async () => { const got = await Promise.all(layers.map(q)); return got.some(Boolean) ? got.flatMap(l => l || []) : null; });
}

const frameBox = g => { const c = gridCorners(area(g)), lons = c.map(p => p[0]), lats = c.map(p => p[1]); return [Math.min(...lons), Math.min(...lats), Math.max(...lons), Math.max(...lats)]; };
const skPipes = g => { const b = frameBox(g); return once(`skpipe/${b}`, () => skPipelines(b, { nullOnFail: true })); };
const caWater = g => { const b = frameBox(g); return once(`cawater/${b}`, () => canadaWater(b)); };
// Oil and gas mainlines from OpenStreetMap, in the Overture tiles also read for towers and power lines.
async function osmPipelines(g) {
  const box = frameBox(g); if (!osmWanted(box)) return [];
  const federalOnly = regulatedHere(box), out = [];
  const tiles = await mapLimited(tileRange(g, 13), 8, async ([z, x, y]) => ({ z, x, y, L: (await baseTile(z, x, y).catch(() => null))?.layers.infrastructure }));
  for (const { z, x, y, L } of tiles) for (let k = 0; k < (L?.length || 0); k++) {
    const f = L.feature(k), p = f.properties; if (p.class !== 'pipeline' || f.type !== 2) continue;
    let tags = {}, src = []; try { tags = JSON.parse(p.source_tags || '{}'); src = JSON.parse(p.sources || '[]'); } catch {}
    const props = osmPipe(tags, p['@name'], String(src[0]?.record_id || p.id || '').replace(/@.*/, '')); if (!props) continue;
    if (federalOnly && !FEDERAL.test(`${props.name || ''} ${props.co}`)) continue;
    out.push({ ...f.toGeoJSON(x, y, z), properties: props });
  }
  return out;
}

// Start every context download for a frame (at Build start), so the context step finds them done.
// Buildings wait for the lidar surface model; their tiles need not.
export function prefetch(frame) {
  if (regional(frame)) return;
  const g = { frame };
  for (const [z, x, y] of tileRange(g, 14)) { overtureTile(z, x, y); openFreeMapTile(z, x, y); }
  abHydro(g).catch(() => {}); abCutlines(g).catch(() => {});
  bcHydro(g).catch(() => {}); bcPipelines(g).catch(() => {});
  skPipes(g).catch(() => {}); caWater(g).catch(() => {});
}

// onEarly(result): called once with the OpenStreetMap roads, rail, land use and water alone, as soon as those
// tiles arrive, so they can be shown while the provincial hydrography, cutlines and pipelines are still loading.
// stats.timing: ms from the start until each source arrived (roads, abHydro, bcHydro, cutlines, pipelines, bcPipelines, caWater, skPipelines, osmPipelines).
export async function linesAndWater(g,{maskOnly=false,onEarly=null}={}) {
  const loc = localizer(g);
  const geomEach = (geom, onLine, onPoly) => {
    if (!geom) return;
    if (geom.type === 'LineString') onLine(geom.coordinates);
    else if (geom.type === 'MultiLineString') geom.coordinates.forEach(onLine);
    else if (geom.type === 'Polygon') onPoly(geom.coordinates);
    else if (geom.type === 'MultiPolygon') geom.coordinates.forEach(onPoly);
  };
  const wide=regional(g.frame);
  const t0=performance.now(), timing={};
  const timed=(k,p)=>Promise.resolve(p).finally(()=>{ timing[k]=Math.round(performance.now()-t0); });
  let sources;
  if (wide) sources=[await mapLimited(tileRange(g,Math.min(11,regionPlan(g.frame,1024).zoom)),8,
      async ([z,x,y])=>({vt:await openFreeMapTile(z,x,y),z,x,y})),[],[],[],[],[]];
  else {
    const tilesP=timed('roads',Promise.all(tileRange(g, 14).map(([z, x, y]) => openFreeMapTile(z, x, y).then(vt => ({ vt, z, x, y })))));
    if (onEarly && !maskOnly) tilesP.then(tiles => { try { onEarly(assemble(tiles, [], [], [], [], [])); } catch (err) { console.warn('Early roads failed', err); } });
    const cap = (p, ms = 6500) => Promise.race([p, new Promise(r => setTimeout(() => r([]), ms))]);
    sources=await Promise.all([
      tilesP,
      maskOnly?[]:timed('abHydro',cap(abHydro(g).then(r => r || []).catch(() => []))), maskOnly?[]:timed('bcHydro',cap(bcHydro(g).then(r => r || []).catch(() => []))), maskOnly?[]:timed('cutlines',cap(abCutlines(g).then(r => r || []).catch(() => []))),
      maskOnly?[]:timed('pipelines',cap(pipelineLines(g).catch(() => []), 8000)), maskOnly?[]:timed('bcPipelines',cap(bcPipelines(g).then(r => r || []).catch(() => []))),
      maskOnly?[]:timed('caWater',cap(caWater(g).then(r => r || []).catch(() => []))), maskOnly?[]:timed('skPipelines',cap(skPipes(g).then(r => r || []).catch(() => []))), maskOnly?[]:timed('osmPipelines',cap(osmPipelines(g).catch(() => []))),
    ]);
  }
  return assemble(...sources);

  function assemble(tiles, hydro, bch, cuts, pipes, bcPipes, water = [], sk = [], osmPipes = []) {
  const lines = [], polys = [], labels = [], told = new Set();
  // Names for the Labels layer: streets, water and places. The road shapes above carry no names in these tiles.
  const nameOf = p => p['name:latin'] || p.name || '';
  const addNames = (vt, z, x, y) => {
    const each = (layer, kind, rank, name = nameOf) => { const lay = vt.layers[layer]; if (lay) for (let k = 0; k < lay.length; k++) {
      const f = lay.feature(k), n = name(f.properties), r = rank(f.properties); if (!n || r === null) continue;
      const { type, coordinates: c } = f.toGeoJSON(x, y, z).geometry;
      for (const pts of type === 'Point' ? [[c]] : type === 'MultiPoint' ? c.map(p => [p]) : type === 'LineString' ? [c] : type === 'MultiLineString' ? c : []) {
        const own = pts.map(([lon, lat]) => loc(lon, lat)), key = kind + n + (own.length > 1 ? own[0].map(Math.round) + '|' + own[own.length - 1].map(Math.round) : '');
        if (!told.has(key)) { told.add(key); labels.push({ name: n, kind, rank: r, pts: own.map(p => [Math.round(p[0] * 10) / 10, Math.round(p[1] * 10) / 10]) }); }
      }
    } };
    const ROAD = { motorway: 0, trunk: 1, primary: 2, secondary: 3, tertiary: 4, minor: 6, service: 9, track: 9, path: null, rail: null, transit: null, ferry: null, aerialway: null };
    each('transportation_name', 'road', p => p.class in ROAD ? ROAD[p.class] : null, p => nameOf(p) || p.ref || '');
    each('waterway', 'water', p => p.class === 'river' ? 0 : 3); each('water_name', 'water', () => 0);
    each('place', 'place', p => ({ city: 0, town: 1, village: 2, suburb: 3, quarter: 4, neighbourhood: 5, hamlet: 4, island: 4 })[p.class] ?? null);
  };
  const addLine = (coords, kind, width, bridge = 0, props = null) => { if (coords.length > 1) lines.push({ pts: coords.map(([lon, lat]) => loc(lon, lat)), kind, width, bridge, props }); };
  const addPoly = (rings, kind, name='') => polys.push({ name, rings: rings.map(r => r.map(([lon, lat]) => loc(lon, lat))), kind });
  // Regulators' own lines first. OpenStreetMap adds the mainlines they leave out, not a second copy of theirs.
  const regulated = pipes.concat(bcPipes, sk), flat = regulated.flatMap(f => { const r = []; geomEach(f.geometry, c => r.push({ coords: c, owner: f.properties?.co }), () => {}); return r; });
  const mains = osmPipes.filter(f => { let seen = false; geomEach(f.geometry, c => { seen ||= alreadyMapped(c, f.properties.co || f.properties.name, flat); }, () => {}); return !seen; });
  const allPipes = regulated.concat(mains);
  for (const f of cuts) geomEach(f.geometry, c => addLine(c, KIND.cutline, ROW_WIDTH.cutline), () => {});
  for (const f of allPipes) geomEach(f.geometry, c => addLine(c, KIND.pipeline, ROW_WIDTH.pipeline, 0, f.properties || null), () => {});   // attributes kept for the 3D pipeline info
  let osmRoads = 0, osmWater = 0;
  for (const { vt, z, x, y } of tiles) {
    if (!vt) continue;
    addNames(vt, z, x, y);
    const tr = vt.layers.transportation;
    if (tr) for (let k = 0; k < tr.length; k++) {
      const f = tr.feature(k), cls = f.properties.class;
      const rail = cls === 'rail' || cls === 'transit', tun = f.properties.brunnel === 'tunnel';
      if (wide && (rail || tun)) continue;
      if (tun && !rail) continue;                                     // road tunnels: not shown; rail tunnels: drawn as track below ground
      const w = ROAD_WIDTH[cls]; if (!w) continue;
      const br = wide ? 0 : f.properties.brunnel === 'bridge' ? 1 : tun ? 2 : 0;   // bridges (1): decks in 3D; tunnels (2): track below; neither painted
      geomEach(f.toGeoJSON(x, y, z).geometry, c => { addLine(c, cls === 'rail' || cls === 'transit' ? KIND.rail : KIND.road, w, br, {name:f.properties.name || f.properties.ref, kind:f.properties.subclass || cls, path:cls==='path', level:f.properties.layer || 0}); osmRoads++; }, () => {});
    }
    for (const [name, table] of [['landcover', LANDCOVER], ['landuse', LANDUSE], ['park', null]]) {   // land use tints
      const lay = vt.layers[name]; if (!lay) continue;
      for (let k = 0; k < lay.length; k++) {
        const f = lay.feature(k), kind = table ? table[f.properties.class] : KIND.park; if (!kind) continue;
        geomEach(f.toGeoJSON(x, y, z).geometry, () => {}, r => addPoly(r, kind));
      }
    }
    const wa = vt.layers.water;
    const hasProvWater = hydro.some(f => f.layer === 72 || f.layer === 77) || bch.some(f => f.layer === 'bc_water' || f.layer === 'bc_wetland') || water.some(f => f.kind === 'water' || f.kind === 'wetland');
    if (wa && !hasProvWater) for (let k = 0; k < wa.length; k++) {
      const f = wa.feature(k); geomEach(f.toGeoJSON(x, y, z).geometry, () => {}, r => { addPoly(r, KIND.water, f.properties.name); osmWater++; });
    }
    const ww = vt.layers.waterway;
    const hasProvStreams = hydro.some(f => f.layer === 107 || f.layer === 108) || bch.some(f => f.layer === 'bc_stream') || water.some(f => f.kind === 'stream' || f.kind === 'intermittent');
    if (ww && !hasProvStreams) for (let k = 0; k < ww.length; k++) {
      const f = ww.feature(k), cls = f.properties.class, w = cls === 'river' ? 8 : cls === 'canal' ? 5 : 2.5;
      geomEach(f.toGeoJSON(x, y, z).geometry, c => addLine(c, f.properties.intermittent ? KIND.intermittent : KIND.stream, w, 0, { name: f.properties.name || '' }), () => {});
    }
  }
  for (const f of hydro) {
    if (f.layer === 72) geomEach(f.geometry, () => {}, r => addPoly(r, KIND.water, f.properties.NAME));
    else if (f.layer === 77) geomEach(f.geometry, () => {}, r => addPoly(r, /WET|MARSH|SWAMP|BOG|FEN/i.test(f.properties.FEATURE_TYPE || '') ? KIND.wetland : KIND.water, f.properties.NAME));
    else geomEach(f.geometry, c => addLine(c, f.layer === 108 ? KIND.intermittent : KIND.stream, f.layer === 108 ? 1.8 : 3, 0, { name: f.properties.NAME || '' }), () => {});
  }
  for (const f of bch) {
    const p = f.properties || {};
    if (f.layer === 'bc_water') geomEach(f.geometry, () => {}, r => addPoly(r, KIND.water, p.gnis_name_1 || ''));
    else if (f.layer === 'bc_wetland') geomEach(f.geometry, () => {}, r => addPoly(r, KIND.wetland, p.gnis_name_1 || ''));
    else if (f.layer === 'bc_stream') {
      const et = Number(p.edge_type);
      if (et >= 1400 && et < 2000) continue;   // skip inferred connector arcs inside lakes/wetlands
      const seasonal = et === 1050 || et === 1100;
      const w = seasonal ? 1.8 : (Number(p.stream_order) >= 4 ? 5 : 2.8);
      geomEach(f.geometry, c => addLine(c, seasonal ? KIND.intermittent : KIND.stream, w, 0, { name: p.gnis_name || '' }), () => {});
    }
  }
  for (const f of water) {
    if (f.kind === 'water' || f.kind === 'wetland') geomEach(f.geometry, () => {}, r => addPoly(r, KIND[f.kind], f.name));
    else geomEach(f.geometry, c => addLine(c, KIND[f.kind], f.kind === 'intermittent' ? 1.8 : 2.8, 0, { name: f.name }), () => {});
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
    return { lp, ls, lk, lw, lb, lprops, pp, rs, rpoly, pk, names:polys.map(p=>p.name), labels };
  };
  return { ...pack(), partial:tiles.some(t=>!t.vt), stats: { bridges: lines.filter(l => l.bridge === 1).length, lines: lines.length, polys: polys.length, osmRoads, osmWater, abHydro: hydro.length, bcHydro: bch.length, cutlines: cuts.length, pipelines: allPipes.length, bcPipelines: bcPipes.length, skPipelines: sk.length, osmPipelines: mains.length, waterFrom: [...new Set(water.map(f => f.src))], timing: { ...timing } } };
  }
}
