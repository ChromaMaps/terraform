// NRCan Canadian Wind Turbine Database (all 12 provinces/territories, ArcGIS MapServer with CORS).
// Returns true-scale wind turbine records (hub height, rotor diameter, manufacturer, model, kW, project)
// in local model (x, z) metres, deduplicated against any nearby OSM wind turbines.
import { toUTM, frameRing, nearCanada } from './terrain-core.js?v=5.60.0';

const BASE = 'https://maps-cartes.services.geo.ca/server_serveur/rest/services/NRCan/wind_turbine_database2_en/MapServer';

// Province/territory layer IDs with coarse WGS84 bounding boxes [w, s, e, n].
const LAYERS = [
  [0,  [-120.1, 48.9, -109.9, 60.1]], // Alberta
  [1,  [-139.1, 48.2, -114.0, 60.1]], // British Columbia
  [2,  [-102.1, 48.9,  -88.9, 60.1]], // Manitoba
  [3,  [ -69.1, 44.5,  -63.7, 48.1]], // New Brunswick
  [4,  [ -67.9, 46.5,  -52.5, 60.5]], // Newfoundland and Labrador
  [5,  [-136.6, 59.9, -101.9, 78.8]], // Northwest Territories
  [6,  [ -66.5, 43.3,  -59.6, 47.1]], // Nova Scotia
  [7,  [ -95.2, 41.6,  -74.3, 56.9]], // Ontario
  [8,  [ -64.5, 45.9,  -61.9, 47.1]], // Prince Edward Island
  [9,  [ -79.8, 44.9,  -57.0, 62.6]], // Quebec
  [10, [-110.1, 48.9, -101.3, 60.1]], // Saskatchewan
  [11, [-141.1, 59.9, -123.7, 69.7]], // Yukon
];

export function windLayersFor(bbox) {
  const [w, s, e, n] = bbox;
  return LAYERS.filter(([, [lw, ls, le, ln]]) => e >= lw && w <= le && n >= ls && s <= ln).map(([id]) => id);
}

const FIELDS = 'Project_Name,Turbine_Identifier,Turbine_Rated_Capacity_kW,Rotor_Diameter_m,Hub_Height_m,Manufacturer,Model,Commissioning';

export async function fetchWindTurbines(g, { signal } = {}) {
  const f = g?.frame;
  if (!f || !nearCanada(f)) return [];
  const ring = frameRing(f, 4);
  const lons = ring.map(p => p[0]), lats = ring.map(p => p[1]);
  const bbox = [Math.min(...lons), Math.min(...lats), Math.max(...lons), Math.max(...lats)];
  const ids = windLayersFor(bbox);
  if (!ids.length) return [];
  const env = bbox.map(v => v.toFixed(5)).join(',');
  const cx = g.x0 + g.nx * g.cell / 2, cy = g.y0 - g.ny * g.cell / 2;
  const hw = g.nx * g.cell / 2, hh = g.ny * g.cell / 2;
  const sig = signal ? AbortSignal.any([signal, AbortSignal.timeout(10000)]) : AbortSignal.timeout(10000);

  const pages = await Promise.all(ids.map(id =>
    fetch(`${BASE}/${id}/query?geometry=${env}&geometryType=esriGeometryEnvelope&inSR=4326&outSR=4326&spatialRel=esriSpatialRelIntersects&outFields=${FIELDS}&returnGeometry=true&resultRecordCount=250&f=json`, { signal: sig })
      .then(r => r.ok ? r.json() : null)
      .catch(() => null)
  ));

  const out = [];
  for (const j of pages) {
    for (const feat of (j?.features || [])) {
      const pt = feat.geometry, a = feat.attributes || {};
      if (!pt || !Number.isFinite(pt.x) || !Number.isFinite(pt.y)) continue;
      const [e, n] = toUTM(g.zone, pt.x, pt.y);
      const x = e - cx, z = cy - n;
      if (Math.abs(x) > hw || Math.abs(z) > hh) continue;
      if (f.shape === 'circle' && x * x + z * z > (f.width / 2) ** 2) continue;
      const hub = Math.max(20, Math.min(180, +a.Hub_Height_m || 80));
      const d = Math.max(15, Math.min(200, +a.Rotor_Diameter_m || 90));
      const kw = +a.Turbine_Rated_Capacity_kW || 0;
      const spec = [a.Manufacturer, a.Model].filter(Boolean).join(' ');
      out.push({
        kind: 'wind',
        x, z, hub, d, h: hub + d / 2,
        name: a.Project_Name || 'Wind turbine',
        id: a.Turbine_Identifier || '',
        spec, kw, year: a.Commissioning || '',
        from: 'NRCan',
        src: 'NRCan Wind Turbine Database',
      });
    }
  }
  return out;
}

// Merge NRCan turbines into an existing structures list, replacing nearby OSM wind entries within 35 m.
export function mergeWindTurbines(existing = [], nrcan = []) {
  if (!nrcan.length) return existing;
  const kept = existing.filter(st => st.kind !== 'wind' || !nrcan.some(w => Math.hypot(w.x - st.x, w.z - st.z) < 35));
  return [...kept, ...nrcan];
}
