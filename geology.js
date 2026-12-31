// Surficial and Bedrock Geology overlay for Canada:
// - Alberta: Alberta Geological Survey (AGS) Map 601 (Surficial, DIG 2013-0002) & Map 600 (Bedrock, DIG 2013-0018)
//   vector FeatureServers with official AGS RGB colours and instant point-in-polygon identification.
// - Rest of Canada: NRCan Geological Survey of Canada (GSC) MapServer raster export + identify.
import { fromUTM, toUTM, frameRing, nearCanada } from './terrain-core.js?v=5.64.0';

let mvtP = null;
const loadMvt = () => (mvtP ??= Promise.all([
  import('https://cdn.jsdelivr.net/npm/@mapbox/vector-tile@2.0.3/+esm'),
  import('https://cdn.jsdelivr.net/npm/pbf@4.0.1/+esm'),
]).then(([{ VectorTile }, { default: Pbf }]) => ({ VectorTile, Pbf })));

const AGS_SURF = 'https://services2.arcgis.com/jQV6VMr2Loovu7GU/arcgis/rest/services/Surficial_Geology_of_Alberta_DIG_2013_0002/FeatureServer/0/query';
const AGS_BED  = 'https://services2.arcgis.com/jQV6VMr2Loovu7GU/arcgis/rest/services/Bedrock_Geology_of_Alberta_POLY_DIG_2013_0018/FeatureServer/0/query';
const AGS_BTOP = 'https://tiles.arcgis.com/tiles/jQV6VMr2Loovu7GU/arcgis/rest/services/Bedrock_Topography_of_Alberta_DIG_2020_0022/MapServer/tile';
const AGS_SED  = 'https://services2.arcgis.com/jQV6VMr2Loovu7GU/arcgis/rest/services/NEW_Sediment_thickness_histogram_regions/FeatureServer/0/query';
const AGS_AGG  = 'https://services2.arcgis.com/jQV6VMr2Loovu7GU/arcgis/rest/services/Surficial_Sand_and_Gravel_Deposits_of_Alberta_DIG_2015_0027/FeatureServer/0/query';
const AGS_GLAC = 'https://services2.arcgis.com/jQV6VMr2Loovu7GU/arcgis/rest/services/Glacial_Landforms/FeatureServer/0/query';
const AGS_STRUC = 'https://services2.arcgis.com/jQV6VMr2Loovu7GU/arcgis/rest/services/Bedrock_Geology_of_Alberta_Structures_LINE_DIG_2013_0021/FeatureServer/0/query';
const GSC_SURF = 'https://maps-cartes.services.geo.ca/server_serveur/rest/services/NRCan/gsc_surficial_geology_en/MapServer';
const GSC_BED  = 'https://maps-cartes.services.geo.ca/server_serveur/rest/services/NRCan/gsc_bedrock_geology_en/MapServer';
const OGS_SURF = 'https://ws.lioservices.lrc.gov.on.ca/arcgis2/rest/services/GeologyOntario/GeologyOntario_Map/MapServer/52/query';
const OGS_BED  = 'https://ws.lioservices.lrc.gov.on.ca/arcgis2/rest/services/GeologyOntario/GeologyOntario_Map/MapServer/57/query';
const SGS_SURF = 'https://gis.saskatchewan.ca/egis/rest/services/Economy/Million_Scale_Geology/MapServer/5/query';
const SGS_BED  = 'https://gis.saskatchewan.ca/egis/rest/services/Economy/Million_Scale_Geology/MapServer/6/query';
const BGS_WMS  = 'https://map.bgs.ac.uk/arcgis/services/BGS_Detailed_Geology/MapServer/WMSServer';
const CH_WMS   = 'https://wms.geo.admin.ch/';
const NGU_SURF = 'https://geo.ngu.no/mapserver/LosmasserWMS2';
const NGU_BED  = 'https://geo.ngu.no/mapserver/BerggrunnWMS3';
const MACRO_MVT = 'https://tiles.macrostrat.org/carto';

export const inGeology = f => !!f;
export const inAlberta = f => !!f && f.lat >= 48.95 && f.lat <= 60.05 && f.lon >= -120.05 && f.lon <= -109.95;
export const inSaskatchewan = f => !!f && f.lat >= 48.95 && f.lat <= 60.05 && f.lon > -110.05 && f.lon <= -101.30;
export const inOntario = f => !!f && f.lat >= 41.65 && f.lat <= 56.90 && f.lon >= -95.20 && f.lon <= -74.30;
export const inUKGeo = f => !!f && f.lat >= 49.80 && f.lat <= 60.90 && f.lon >= -8.20 && f.lon <= 2.10;
export const inSwitzerlandGeo = f => !!f && f.lat >= 45.80 && f.lat <= 47.85 && f.lon >= 5.90 && f.lon <= 10.55;
export const inNorwayGeo = f => !!f && f.lat >= 57.90 && f.lat <= 71.30 && f.lon >= 4.50 && f.lon <= 31.30;
const isVectorGeo = src => src === 'AGS' || src === 'OGS' || src === 'SGS' || src === 'MACROSTRAT';

export function parseHexRgb(hex, seed = '') {
  const m = String(hex || '').trim().match(/^#?([0-9a-f]{6})$/i);
  if (m) { const v = parseInt(m[1], 16); return [(v >> 16) & 255, (v >> 8) & 255, v & 255]; }
  return parseAgsRgb('', seed);
}

// Parse AGS "R-G-B" string (e.g. "215-190-145") into [r, g, b], with deterministic fallback hue.
export function parseAgsRgb(raw, seed = '') {
  const m = String(raw || '').match(/(\d+)\D+(\d+)\D+(\d+)/);
  if (m) return [+m[1], +m[2], +m[3]];
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  return [130 + (h % 95), 125 + ((h >> 7) % 95), 115 + ((h >> 14) % 95)];
}

function utmEpsg(zone) {
  const z = Math.abs(zone) % 100;
  return zone > 0 && zone <= 60 ? 26900 + z : 32600 + z;
}

function pointInRing(x, y, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0], yi = ring[i][1], xj = ring[j][0], yj = ring[j][1];
    if (((yi > y) !== (yj > y)) && (x < (xj - xi) * (y - yi) / (yj - yi || 1e-12) + xi)) inside = !inside;
  }
  return inside;
}

export function geologyAt(geo, e, n) {
  if (!geo || (!isVectorGeo(geo.source) && geo.source !== 'AGS_BTOP') || !geo.features?.length) return null;
  for (const f of geo.features) {
    if (e < f.bx0 || e > f.bx1 || n < f.by0 || n > f.by1) continue;
    let hits = 0;
    for (const r of f.rings) if (pointInRing(e, n, r)) hits++;
    if (hits % 2 === 1) return f;
  }
  return null;
}

async function fetchAgs(g, kind, signal) {
  const isBed = kind === 'bedrock';
  const url = isBed ? AGS_BED : AGS_SURF;
  const epsg = utmEpsg(g.zone);
  const W = g.nx * g.cell, H = g.ny * g.cell;
  const env = `${g.x0},${g.y0 - H},${g.x0 + W},${g.y0}`;
  const fields = isBed ? 'Unit_Name,Lithology,Age,Environ,RGB' : 'MAP_LABEL,GENETIC_GR,UNIT_DESC,TEXTURE,AGE,RGB';
  const q = `${url}?geometry=${env}&geometryType=esriGeometryEnvelope&inSR=${epsg}&outSR=${epsg}&spatialRel=esriSpatialRelIntersects&outFields=${fields}&returnGeometry=true&maxAllowableOffset=5&geometryPrecision=1&resultRecordCount=2000&f=json`;
  const r = await fetch(q, { signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(14000)]) : AbortSignal.timeout(14000) });
  if (!r.ok) throw new Error(`AGS ${r.status}`);
  const j = await r.json();
  if (j.error) throw new Error(j.error.message || 'AGS query error');
  const features = [];
  const legendMap = new Map();
  for (const feat of (j.features || [])) {
    const rings = feat.geometry?.rings;
    if (!rings?.length) continue;
    const a = feat.attributes || {};
    let bx0 = Infinity, by0 = Infinity, bx1 = -Infinity, by1 = -Infinity;
    for (const ring of rings) for (const [x, y] of ring) {
      if (x < bx0) bx0 = x; if (x > bx1) bx1 = x;
      if (y < by0) by0 = y; if (y > by1) by1 = y;
    }
    const name = isBed ? (a.Unit_Name || 'Bedrock unit') : (a.GENETIC_GR || a.MAP_LABEL || 'Surficial unit');
    const code = isBed ? '' : (a.MAP_LABEL || '');
    const rgb = parseAgsRgb(a.RGB, name);
    const detail = isBed
      ? [a.Lithology, a.Age, a.Environ].filter(Boolean).join(' · ')
      : [code && `Map ${code}`, a.TEXTURE, a.AGE].filter(Boolean).join(' · ');
    features.push({ rings, bx0, by0, bx1, by1, name, code, detail, rgb });
    const key = code ? `${code}: ${name}` : name;
    if (!legendMap.has(key)) legendMap.set(key, { label: key, rgb });
  }
  return {
    source: 'AGS',
    sourceLabel: isBed ? 'AGS Map 600 (Alberta bedrock, 1:1 million)' : 'AGS Map 601 (Alberta surficial, 1:1 million)',
    kind,
    features,
    legend: [...legendMap.values()],
    empty: features.length === 0,
  };
}

async function fetchGsc(g, kind, signal) {
  const isBed = kind === 'bedrock';
  const base = isBed ? GSC_BED : GSC_SURF;
  const epsg = utmEpsg(g.zone);
  const W = g.nx * g.cell, H = g.ny * g.cell;
  const scale = Math.min(1, 512 / Math.max(g.nx, g.ny));
  const iw = Math.max(64, Math.round(g.nx * scale)), ih = Math.max(64, Math.round(g.ny * scale));
  const bbox = `${g.x0},${g.y0 - H},${g.x0 + W},${g.y0}`;
  const layers = isBed ? 'show:1' : 'show:1,3';
  const u = `${base}/export?bbox=${bbox}&bboxSR=${epsg}&imageSR=${epsg}&size=${iw},${ih}&layers=${layers}&format=png32&transparent=true&f=image`;
  const r = await fetch(u, { signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(14000)]) : AbortSignal.timeout(14000) });
  if (!r.ok || !/image\/png/i.test(r.headers.get('content-type') || '')) throw new Error(`GSC ${r.status}`);
  const blob = await r.blob();
  const image = blob.size > 300 && typeof createImageBitmap === 'function' ? await createImageBitmap(blob) : null;
  return {
    source: 'GSC',
    sourceLabel: isBed ? 'NRCan GSC Bedrock Geology' : 'NRCan GSC Surficial Geology',
    kind,
    image,
    legend: [],
    empty: !image,
    reason: !image ? 'No GSC geology coverage in this frame' : '',
  };
}

async function fetchAgsAggregate(g, signal) {
  const epsg = utmEpsg(g.zone), W = g.nx * g.cell, H = g.ny * g.cell;
  const env = `${g.x0},${g.y0 - H},${g.x0 + W},${g.y0}`;
  const q = `${AGS_AGG}?geometry=${env}&geometryType=esriGeometryEnvelope&inSR=${epsg}&outSR=${epsg}&spatialRel=esriSpatialRelIntersects&outFields=MATERIAL,PROPORTION,GENESIS,SRF_BURIED&returnGeometry=true&maxAllowableOffset=5&geometryPrecision=1&resultRecordCount=2000&f=json`;
  const r = await fetch(q, { signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(14000)]) : AbortSignal.timeout(14000) });
  if (!r.ok) throw new Error(`AGS Aggregate ${r.status}`);
  const j = await r.json();
  if (j.error) throw new Error(j.error.message || 'AGS Aggregate query error');
  const features = [], legendMap = new Map();
  for (const feat of (j.features || [])) {
    const rings = feat.geometry?.rings; if (!rings?.length) continue;
    const a = feat.attributes || {};
    let bx0 = Infinity, by0 = Infinity, bx1 = -Infinity, by1 = -Infinity;
    for (const ring of rings) for (const [x, y] of ring) {
      if (x < bx0) bx0 = x; if (x > bx1) bx1 = x;
      if (y < by0) by0 = y; if (y > by1) by1 = y;
    }
    const buried = /buried/i.test(a.SRF_BURIED || '');
    const mat = a.MATERIAL || 'Sand & gravel';
    const name = `${buried ? 'Buried ' : ''}${mat}`;
    const rgb = buried ? [168, 126, 186] : /gravel/i.test(mat) ? [226, 162, 62] : [234, 206, 108];
    const detail = [a.SRF_BURIED, a.PROPORTION, a.GENESIS].filter(Boolean).join(' · ');
    features.push({ rings, bx0, by0, bx1, by1, name, detail, rgb });
    if (!legendMap.has(name)) legendMap.set(name, { label: name, rgb });
  }
  return {
    source: 'AGS', sourceLabel: 'AGS Sand & Gravel Deposits (DIG 2015-0027)', kind: 'aggregate',
    features, legend: [...legendMap.values()], empty: features.length === 0,
    reason: features.length === 0 ? 'No mapped sand & gravel deposits in this frame' : '',
  };
}

async function fetchAgsGlacial(g, signal) {
  const epsg = utmEpsg(g.zone), W = g.nx * g.cell, H = g.ny * g.cell;
  const env = `${g.x0},${g.y0 - H},${g.x0 + W},${g.y0}`;
  const q = `${AGS_GLAC}?geometry=${env}&geometryType=esriGeometryEnvelope&inSR=${epsg}&outSR=${epsg}&spatialRel=esriSpatialRelIntersects&outFields=DESCRIPTIO&returnGeometry=true&maxAllowableOffset=5&geometryPrecision=1&resultRecordCount=2000&f=json`;
  const r = await fetch(q, { signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(14000)]) : AbortSignal.timeout(14000) });
  if (!r.ok) throw new Error(`AGS Glacial ${r.status}`);
  const j = await r.json();
  if (j.error) throw new Error(j.error.message || 'AGS Glacial query error');
  const lines = [], legendMap = new Map();
  for (const feat of (j.features || [])) {
    const paths = feat.geometry?.paths; if (!paths?.length) continue;
    const desc = feat.attributes?.DESCRIPTIO || 'Glacial landform';
    const rgb = /esker/i.test(desc) ? [226, 114, 52] : /moraine|ridge/i.test(desc) ? [164, 92, 186] : /channel|meltwater/i.test(desc) ? [52, 158, 214] : [76, 182, 134];
    lines.push({ paths, name: desc, rgb });
    if (!legendMap.has(desc)) legendMap.set(desc, { label: desc, rgb });
  }
  return {
    source: 'AGS_LINES', sourceLabel: 'AGS Glacial Landforms (DIG 2014-0022)', kind: 'glacial',
    lines, legend: [...legendMap.values()], empty: lines.length === 0,
    reason: lines.length === 0 ? 'No mapped glacial landforms in this frame' : '',
  };
}

async function fetchAgsStructures(g, signal) {
  const epsg = utmEpsg(g.zone), W = g.nx * g.cell, H = g.ny * g.cell;
  const env = `${g.x0},${g.y0 - H},${g.x0 + W},${g.y0}`;
  const q = `${AGS_STRUC}?geometry=${env}&geometryType=esriGeometryEnvelope&inSR=${epsg}&outSR=${epsg}&spatialRel=esriSpatialRelIntersects&outFields=Type&returnGeometry=true&maxAllowableOffset=5&geometryPrecision=1&resultRecordCount=2000&f=json`;
  const r = await fetch(q, { signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(14000)]) : AbortSignal.timeout(14000) });
  if (!r.ok) throw new Error(`AGS Bedrock Structures ${r.status}`);
  const j = await r.json();
  if (j.error) throw new Error(j.error.message || 'AGS Bedrock Structures query error');
  const lines = [], legendMap = new Map();
  for (const feat of (j.features || [])) {
    const paths = feat.geometry?.paths; if (!paths?.length) continue;
    const desc = feat.attributes?.Type || 'Bedrock structure';
    const rgb = /thrust|fault/i.test(desc) ? [226, 68, 56] : /anticline/i.test(desc) ? [232, 168, 48] : /syncline/i.test(desc) ? [56, 152, 224] : [176, 114, 212];
    lines.push({ paths, name: desc, rgb });
    if (!legendMap.has(desc)) legendMap.set(desc, { label: desc, rgb });
  }
  return {
    source: 'AGS_LINES', sourceLabel: 'AGS Bedrock Structures (DIG 2013-0021)', kind: 'structures',
    lines, legend: [...legendMap.values()], empty: lines.length === 0,
    reason: lines.length === 0 ? 'No mapped bedrock faults or folds in this frame' : '',
  };
}

// The steps of the source's own legend: from, to (metres above sea level) and the colour in its tiles.
export const BEDROCK_STEPS = [[130, 230, 106, 106, 255], [231, 300, 125, 136, 254], [301, 370, 135, 160, 255], [371, 400, 138, 181, 255], [401, 460, 138, 204, 255], [461, 510, 131, 229, 255], [511, 560, 115, 254, 255], [561, 600, 153, 255, 246], [601, 630, 183, 255, 226], [631, 670, 207, 255, 203], [671, 710, 225, 255, 180], [711, 750, 242, 255, 157], [751, 800, 254, 255, 134], [801, 850, 255, 254, 101], [851, 900, 255, 233, 101], [901, 1000, 254, 210, 101], [1001, 1200, 255, 190, 101], [1201, 1400, 254, 167, 100], [1401, 1800, 216, 105, 62], [1801, 3500, 202, 56, 56]];
export function bedrockStep(r, g, b) {                               // null where the colour is none of them
  let best = 40 * 40, at = null; for (const s of BEDROCK_STEPS) { const d = (s[2] - r) ** 2 + (s[3] - g) ** 2 + (s[4] - b) ** 2; if (d < best) { best = d; at = s; } } return at;
}
// How deep the rock is, from the height of the ground and the step the rock is in.
export const depthRange = (ground, [lo, hi]) => { const a = Math.max(0, Math.round(ground - hi)), b = Math.max(0, Math.round(ground - lo)); return b <= 0 ? 'rock at or near the surface' : `about ${a} to ${b} m below ground`; };
export const stepName = s => `${s[0].toLocaleString('en-CA')} to ${s[1].toLocaleString('en-CA')} m`;
async function fetchAgsBedrockTopo(g, signal) {
  // Stitch Web Mercator tiles from AGS Bedrock Topography (DIG 2020-0022) + fetch sediment thickness regions for identify.
  const ring = frameRing(g.frame, 4);
  const lons = ring.map(p => p[0]), lats = ring.map(p => p[1]);
  const wLon = Math.min(...lons), eLon = Math.max(...lons), sLat = Math.min(...lats), nLat = Math.max(...lats);
  const spanM = Math.max(g.nx * g.cell, g.ny * g.cell);
  const z = Math.max(8, Math.min(13, Math.round(Math.log2(156543 * Math.cos(g.frame.lat * Math.PI / 180) * 512 / spanM))));
  const n = 2 ** z;
  const lon2x = lon => (lon + 180) / 360 * n;
  const lat2y = lat => (1 - Math.asinh(Math.tan(lat * Math.PI / 180)) / Math.PI) / 2 * n;
  const tx0 = Math.floor(lon2x(wLon)), tx1 = Math.floor(lon2x(eLon));
  const ty0 = Math.floor(lat2y(nLat)), ty1 = Math.floor(lat2y(sLat));
  const sig = signal ? AbortSignal.any([signal, AbortSignal.timeout(12000)]) : AbortSignal.timeout(12000);

  const tiles = []; let lost = 0;                                      // tiles that could not be fetched, as against ones that do not exist
  for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) tiles.push([tx, ty]);
  const [bitmaps, sedResp] = await Promise.all([
    Promise.all(tiles.map(([tx, ty]) =>
      fetch(`${AGS_BTOP}/${z}/${ty}/${tx}`, { signal: sig })
        .then(r => { if (r.status !== 404 && !r.ok) throw new Error(`Tile ${r.status}`); return r.ok ? r.blob() : null; })           // the server calls its JPEGs application/octet-stream, so the type is not asked
        .then(b => b?.size && typeof createImageBitmap === 'function' ? createImageBitmap(b) : null)
        .catch(err => { if (signal?.aborted) throw err; lost++; return null; })
    )),
    (async () => {
      const epsg = utmEpsg(g.zone), W = g.nx * g.cell, H = g.ny * g.cell;
      const env = `${g.x0},${g.y0 - H},${g.x0 + W},${g.y0}`;
      const q = `${AGS_SED}?geometry=${env}&geometryType=esriGeometryEnvelope&inSR=${epsg}&outSR=${epsg}&spatialRel=esriSpatialRelIntersects&outFields=RegionName,SubRegName,SedMean_m,SedStd_m,BedType,LandDesc&returnGeometry=true&maxAllowableOffset=15&geometryPrecision=1&resultRecordCount=40&f=json`;
      return fetch(q, { signal: sig }).then(r => r.ok ? r.json() : null).catch(() => null);
    })(),
  ]);

  const tileGrid = { z, tx0, ty0, tw: tx1 - tx0 + 1, th: ty1 - ty0 + 1, bitmaps };
  const features = [];
  for (const feat of (sedResp?.features || [])) {
    const rings = feat.geometry?.rings; if (!rings?.length) continue;
    const a = feat.attributes || {};
    let bx0 = Infinity, by0 = Infinity, bx1 = -Infinity, by1 = -Infinity;
    for (const ring of rings) for (const [x, y] of ring) {
      if (x < bx0) bx0 = x; if (x > bx1) bx1 = x;
      if (y < by0) by0 = y; if (y > by1) by1 = y;
    }
    const said = v => v && !/^\s*(n\/?a|none|null)\s*$/i.test(v) && v;              // the source writes N/A where it has no name
    const name = said(a.SubRegName) || said(a.RegionName) || 'Alberta Hydrogeological Region';
    const detail = [
      Number.isFinite(+a.SedMean_m) && `Mean overburden ${(+a.SedMean_m).toFixed(0)} m${Number.isFinite(+a.SedStd_m) ? ` (±${(+a.SedStd_m).toFixed(0)} m)` : ''}`,
      said(a.BedType) && `Bedrock: ${a.BedType}`,
      said(a.LandDesc),
    ].filter(Boolean).join(' · ');
    features.push({ rings, bx0, by0, bx1, by1, name, detail, rgb: [160, 175, 190] });
  }
  const hasAny = bitmaps.some(Boolean); if (lost) { for (const b of bitmaps) b?.close?.(); throw new Error(`${lost} of ${tiles.length} map tiles did not load`); }
  // Heights are read back from the colours, by the source's legend.
  let stepAt = null; const legend = [];
  if (hasAny && typeof OffscreenCanvas === 'function') {
    const w = tileGrid.tw * 256, h = tileGrid.th * 256, c = new OffscreenCanvas(w, h).getContext('2d', { willReadFrequently: true }); bitmaps.forEach((b, i) => { if (b) c.drawImage(b, i % tileGrid.tw * 256, Math.floor(i / tileGrid.tw) * 256); });
    const px = c.getImageData(0, 0, w, h).data;
    stepAt = (e, no) => { const [lon, lat] = fromUTM(g.zone, e, no), x = Math.floor((lon2x(lon) - tx0) * 256), y = Math.floor((lat2y(lat) - ty0) * 256), k = 4 * (y * w + x); return x >= 0 && y >= 0 && x < w && y < h && px[k + 3] ? bedrockStep(px[k], px[k + 1], px[k + 2]) : null; };
    const here = new Set(); for (let j = 0; j < 48; j++) for (let i = 0; i < 48; i++) here.add(stepAt(g.x0 + (i + .5) / 48 * g.nx * g.cell, g.y0 - (j + .5) / 48 * g.ny * g.cell));
    for (const s of BEDROCK_STEPS) if (here.has(s)) legend.push({ label: stepName(s), rgb: s.slice(2) });
  }
  return {
    source: 'AGS_BTOP', sourceLabel: 'AGS Bedrock Topography (DIG 2020-0022)', kind: 'bedrock_topo',
    tileGrid, features, legend, stepAt, empty: !hasAny,
    reason: !hasAny ? 'Bedrock topography tiles unavailable for this frame' : '',
  };
}

const SURFICIAL_RE = /\b(quaternary|holocene|pleistocene|alluvi\w*|colluvi\w*|glaci\w*|till\b|moraine|esker|outwash|loess|dune|eolian|aeolian|fluvial|lacustrine|deltaic|peat|bog|marsh|mud|clay|silt|sand|gravel|terrace|floodplain|fill|landslide|talus|unconsolidated|surficial|regolith|drift)\b/i;
export const isSurficialUnit = p => {
  const txt = `${p?.t_int_name || ''} ${p?.best_int_name || ''} ${p?.name || ''} ${p?.lith || ''} ${p?.descrip || ''}`;
  return SURFICIAL_RE.test(txt);
};

async function fetchMacrostrat(g, kind, signal) {
  const ring = frameRing(g.frame, 8);
  const lons = ring.map(p => p[0]), lats = ring.map(p => p[1]);
  const spanKm = Math.max(g.frame.width, g.frame.height) / 1000;
  const z = Math.min(14, Math.max(8, Math.round(13.5 - Math.log2(Math.max(0.5, spanKm / 1.5)))));
  const n = 2 ** z;
  const tx = lon => Math.max(0, Math.min(n - 1, Math.floor((lon + 180) / 360 * n)));
  const ty = lat => {
    const s = Math.sin(Math.max(-85, Math.min(85, lat)) * Math.PI / 180);
    return Math.max(0, Math.min(n - 1, Math.floor((0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * n)));
  };
  const x0 = tx(Math.min(...lons)), x1 = tx(Math.max(...lons));
  const y0 = ty(Math.max(...lats)), y1 = ty(Math.min(...lats));
  const tiles = [];
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) tiles.push([x, y]);
  const sig = signal ? AbortSignal.any([signal, AbortSignal.timeout(14000)]) : AbortSignal.timeout(14000);
  const W = g.nx * g.cell, H = g.ny * g.cell;
  const gx0 = g.x0, gx1 = g.x0 + W, gy0 = g.y0 - H, gy1 = g.y0;
  const features = [], legendMap = new Map();

  const lonMin = Math.min(...lons), lonMax = Math.max(...lons);
  const latMin = Math.min(...lats), latMax = Math.max(...lats);
  const { VectorTile, Pbf } = await loadMvt();
  await Promise.all(tiles.map(async ([x, y]) => {
    const r = await fetch(`${MACRO_MVT}/${z}/${x}/${y}.mvt`, { signal: sig });
    if (!r.ok) return;
    const buf = new Uint8Array(await r.arrayBuffer());
    if (!buf.byteLength) return;
    const vt = new VectorTile(new Pbf(buf));
    const layer = vt.layers.units;
    if (!layer) return;
    const ext = layer.extent || 4096;
    // Frame bbox in tile-pixel space to skip 90%+ of out-of-frame polygons before proj4 toUTM.
    const fpx0 = ((lonMin + 180) / 360 * n - x) * ext, fpx1 = ((lonMax + 180) / 360 * n - x) * ext;
    const mercY = lat => (0.5 - Math.log((1 + Math.sin(lat * Math.PI / 180)) / (1 - Math.sin(lat * Math.PI / 180))) / (4 * Math.PI)) * n;
    const fpy0 = (mercY(latMax) - y) * ext, fpy1 = (mercY(latMin) - y) * ext;
    for (let i = 0; i < layer.length; i++) {
      const ft = layer.feature(i);
      if (ft.type !== 3) continue; // Polygon only
      const geom = ft.loadGeometry();
      let tminX = Infinity, tmaxX = -Infinity, tminY = Infinity, tmaxY = -Infinity;
      for (const ringPts of geom) for (const pt of ringPts) {
        if (pt.x < tminX) tminX = pt.x; if (pt.x > tmaxX) tmaxX = pt.x;
        if (pt.y < tminY) tminY = pt.y; if (pt.y > tmaxY) tmaxY = pt.y;
      }
      if (tmaxX < fpx0 || tminX > fpx1 || tmaxY < fpy0 || tminY > fpy1) continue;
      const p = ft.properties || {};
      const rings = [];
      let bx0 = Infinity, by0 = Infinity, bx1 = -Infinity, by1 = -Infinity;
      for (const ringPts of geom) {
        if (ringPts.length < 3) continue;
        const utmRing = [];
        for (const pt of ringPts) {
          const lon = ((x + pt.x / ext) / n) * 360 - 180;
          const latRad = Math.atan(Math.sinh(Math.PI * (1 - 2 * (y + pt.y / ext) / n)));
          const lat = latRad * 180 / Math.PI;
          const [e, nn] = toUTM(g.zone, lon, lat);
          if (!Number.isFinite(e) || !Number.isFinite(nn)) continue;
          if (e < bx0) bx0 = e; if (e > bx1) bx1 = e;
          if (nn < by0) by0 = nn; if (nn > by1) by1 = nn;
          utmRing.push([e, nn]);
        }
        if (utmRing.length >= 3) rings.push(utmRing);
      }
      if (!rings.length || bx1 < gx0 || bx0 > gx1 || by1 < gy0 || by0 > gy1) continue;
      const baseName = p.name || p.strat_name || p.best_int_name || 'Geologic unit';
      const surf = isSurficialUnit(p);
      const muted = kind === 'surficial' && !surf;
      const name = muted ? `Exposed bedrock (${baseName})` : baseName;
      const rgb = muted ? [210, 208, 202] : parseHexRgb(p.color, baseName);
      const detail = [muted && 'Pre-Quaternary bedrock at surface', p.best_int_name || p.t_int_name, p.lith, p.descrip && String(p.descrip).slice(0, 110)].filter(Boolean).join(' · ');
      features.push({ rings, bx0, by0, bx1, by1, name, code: '', detail, rgb });
      const legKey = muted ? 'Exposed bedrock' : baseName;
      if (!legendMap.has(legKey)) legendMap.set(legKey, { label: legKey, rgb });
    }
  }));

  return {
    source: 'MACROSTRAT',
    sourceLabel: kind === 'surficial' ? 'Macrostrat Surficial / Quaternary (CC BY 4.0)' : 'Macrostrat Bedrock & Stratigraphy (CC BY 4.0)',
    kind,
    features,
    legend: [...legendMap.values()],
    empty: features.length === 0,
    reason: features.length === 0 ? 'No Macrostrat geology mapped in this frame' : '',
  };
}

async function fetchProvincialArcGIS(g, kind, { url, fields, source, sourceLabel, format, signal }) {
  const epsg = utmEpsg(g.zone);
  const W = g.nx * g.cell, H = g.ny * g.cell;
  const env = `${g.x0},${g.y0 - H},${g.x0 + W},${g.y0}`;
  const q = `${url}?geometry=${env}&geometryType=esriGeometryEnvelope&inSR=${epsg}&outSR=${epsg}&spatialRel=esriSpatialRelIntersects&outFields=${fields}&returnGeometry=true&maxAllowableOffset=5&geometryPrecision=1&resultRecordCount=1500&f=json`;
  const r = await fetch(q, { signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(14000)]) : AbortSignal.timeout(14000) });
  if (!r.ok) throw new Error(`${source} ${r.status}`);
  const j = await r.json();
  if (j.error) throw new Error(j.error.message || `${source} query error`);
  const features = [], legendMap = new Map();
  for (const feat of (j.features || [])) {
    const rings = feat.geometry?.rings;
    if (!rings?.length) continue;
    let bx0 = Infinity, by0 = Infinity, bx1 = -Infinity, by1 = -Infinity;
    for (const ring of rings) for (const [x, y] of ring) {
      if (x < bx0) bx0 = x; if (x > bx1) bx1 = x;
      if (y < by0) by0 = y; if (y > by1) by1 = y;
    }
    const { name, code, detail } = format(feat.attributes || {});
    const rgb = parseAgsRgb('', name + (code || ''));
    features.push({ rings, bx0, by0, bx1, by1, name, code: code || '', detail, rgb });
    if (!legendMap.has(name)) legendMap.set(name, { label: name, rgb });
  }
  return { source, sourceLabel, kind, features, legend: [...legendMap.values()], empty: features.length === 0 };
}

function fetchOgs(g, kind, signal) {
  const isBed = kind === 'bedrock';
  return fetchProvincialArcGIS(g, kind, {
    url: isBed ? OGS_BED : OGS_SURF,
    fields: isBed ? 'UNITNAME_P,ROCKTYPE_P,STRAT_P,SUPEREON_P' : 'UNIT_NAME,MATERIAL,AGE',
    source: 'OGS',
    sourceLabel: isBed ? 'Ontario Geological Survey (Bedrock 1:250k)' : 'Ontario Geological Survey (Quaternary / Surficial)',
    signal,
    format: a => {
      const clean = v => String(v || '').trim();
      if (isBed) {
        const name = clean(a.UNITNAME_P) || clean(a.STRAT_P).split(';')[0] || clean(a.ROCKTYPE_P) || 'Bedrock unit';
        const detail = [clean(a.ROCKTYPE_P), clean(a.STRAT_P), clean(a.SUPEREON_P)].filter(Boolean).join(' · ');
        return { name, code: '', detail };
      }
      const name = clean(a.UNIT_NAME) || 'Quaternary unit';
      const detail = [clean(a.MATERIAL), clean(a.AGE)].filter(Boolean).join(' · ');
      return { name, code: '', detail };
    },
  });
}

function fetchSgs(g, kind, signal) {
  const isBed = kind === 'bedrock';
  return fetchProvincialArcGIS(g, kind, {
    url: isBed ? SGS_BED : SGS_SURF,
    fields: isBed ? 'ROCK_CODE_1M,LITHOLOGICAL_DESCRIPT_1M,LITHOSTRAT_LEVEL3_GROUP,LITHOSTRAT_LEVEL5_FORMAT' : 'UNIT,CODE,DESCRIPTION,RELIEF_AND_THICKNESS',
    source: 'SGS',
    sourceLabel: isBed ? 'Saskatchewan Geological Survey (Bedrock 1:1M)' : 'Saskatchewan Geological Survey (Surficial 1:1M)',
    signal,
    format: a => {
      const clean = v => String(v || '').trim();
      if (isBed) {
        const name = clean(a.LITHOSTRAT_LEVEL5_FORMAT) || clean(a.LITHOSTRAT_LEVEL3_GROUP) || clean(a.ROCK_CODE_1M) || 'Bedrock unit';
        const detail = [clean(a.LITHOLOGICAL_DESCRIPT_1M), clean(a.LITHOSTRAT_LEVEL3_GROUP), clean(a.ROCK_CODE_1M)].filter(Boolean).join(' · ');
        return { name, code: clean(a.ROCK_CODE_1M), detail };
      }
      const name = clean(a.UNIT) || clean(a.CODE) || 'Surficial unit';
      const detail = [clean(a.DESCRIPTION), clean(a.RELIEF_AND_THICKNESS)].filter(Boolean).join(' · ');
      return { name, code: clean(a.CODE), detail };
    },
  });
}

async function fetchEuropeanWms(g, kind, { baseUrl, layer, sourceLabel, signal }) {
  const epsg = utmEpsg(g.zone);
  const W = g.nx * g.cell, H = g.ny * g.cell;
  const maxDim = 768, scale = Math.min(1, maxDim / Math.max(g.nx, g.ny));
  const w = Math.max(64, Math.round(g.nx * scale)), h = Math.max(64, Math.round(g.ny * scale));
  const bbox = `${g.x0},${g.y0 - H},${g.x0 + W},${g.y0}`;
  const sep = baseUrl.includes('?') ? '&' : '?';
  const url = `${baseUrl}${sep}SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS=${encodeURIComponent(layer)}&STYLES=&CRS=EPSG:${epsg}&BBOX=${bbox}&WIDTH=${w}&HEIGHT=${h}&FORMAT=image/png&TRANSPARENT=TRUE`;
  const r = await fetch(url, { signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(14000)]) : AbortSignal.timeout(14000) });
  if (!r.ok || !(r.headers.get('content-type') || '').includes('image/png')) throw new Error(`WMS ${r.status}`);
  const blob = await r.blob();
  const image = blob.size > 300 && typeof createImageBitmap === 'function' ? await createImageBitmap(blob) : null;
  return { source: 'WMS', sourceLabel, kind, image, features: [], legend: [], empty: !image };
}

export async function fetchGeology(g, kind = 'surficial', { signal } = {}) {
  if (!inGeology(g.frame)) return { source: 'none', kind, empty: true, reason: 'Outside geology coverage' };
  if (kind === 'aggregate' || kind === 'glacial' || kind === 'bedrock_topo' || kind === 'structures') {
    if (!inAlberta(g.frame)) return { source: 'none', kind, empty: true, reason: 'Alberta Geological Survey layer (Alberta sites only)' };
    if (kind === 'aggregate') return fetchAgsAggregate(g, signal);
    if (kind === 'glacial') return fetchAgsGlacial(g, signal);
    if (kind === 'structures') return fetchAgsStructures(g, signal);
    return fetchAgsBedrockTopo(g, signal);
  }
  if (inAlberta(g.frame)) {
    try {
      const ags = await fetchAgs(g, kind, signal);
      if (!ags.empty) return ags;
    } catch (err) {
      if (err.name === 'AbortError') throw err;
      console.warn('AGS geology fallback to GSC:', err);
    }
  }
  if (inSaskatchewan(g.frame)) {
    try {
      const sgs = await fetchSgs(g, kind, signal);
      if (!sgs.empty) return sgs;
    } catch (err) {
      if (err.name === 'AbortError') throw err;
      console.warn('SGS geology fallback to GSC:', err);
    }
  }
  if (inOntario(g.frame)) {
    try {
      const ogs = await fetchOgs(g, kind, signal);
      if (!ogs.empty) return ogs;
    } catch (err) {
      if (err.name === 'AbortError') throw err;
      console.warn('OGS geology fallback to GSC:', err);
    }
  }
  if (nearCanada(g.frame)) {
    // For provinces without a dedicated provincial vector server (BC, QC, MB, Atlantic, North),
    // prefer Macrostrat's 1:250k–1:1M vector polygons + click-identify for Bedrock over GSC's 1:5M raster.
    if (kind === 'bedrock') {
      try {
        const mc = await fetchMacrostrat(g, kind, signal);
        if (!mc.empty) return mc;
      } catch (err) {
        if (err.name === 'AbortError') throw err;
        console.warn('Macrostrat Canada bedrock fallback to GSC:', err);
      }
    }
    try {
      const gsc = await fetchGsc(g, kind, signal);
      if (!gsc.empty) return gsc;
    } catch (err) {
      if (err.name === 'AbortError') throw err;
      console.warn('GSC geology fallback to Macrostrat:', err);
    }
  }
  const eu = inUKGeo(g.frame)
    ? { baseUrl: BGS_WMS, layer: kind === 'bedrock' ? 'BGS.50k.Bedrock' : 'BGS.50k.Superficial.deposits', sourceLabel: kind === 'bedrock' ? 'BGS Geology 1:50k (Bedrock · UK)' : 'BGS Geology 1:50k (Superficial · UK)' }
    : inSwitzerlandGeo(g.frame)
      ? { baseUrl: CH_WMS, layer: 'ch.swisstopo.geologie-geocover', sourceLabel: 'swisstopo GeoCover 1:25k (Switzerland)' }
      : inNorwayGeo(g.frame)
        ? { baseUrl: kind === 'bedrock' ? NGU_BED : NGU_SURF, layer: kind === 'bedrock' ? 'Berggrunn_nasjonal_hovedbergarter' : 'Losmasse_flate', sourceLabel: kind === 'bedrock' ? 'NGU Bedrock 1:50k (Norway)' : 'NGU Surficial Løsmasser 1:50k (Norway)' }
        : null;
  if (eu) {
    try {
      const res = await fetchEuropeanWms(g, kind, { ...eu, signal });
      if (!res.empty) return res;
    } catch (err) {
      if (err.name === 'AbortError') throw err;
      console.warn('European geology WMS fallback to Macrostrat:', err);
    }
  }
  return fetchMacrostrat(g, kind, signal);
}

export function paintGeology(g, hsCanvas, geo, { opacity = 0.55 } = {}) {
  const scale = Math.min(1, 512 / Math.max(g.nx, g.ny));
  const cw = Math.max(2, Math.round(g.nx * scale)), ch = Math.max(2, Math.round(g.ny * scale));
  const cv = document.createElement('canvas'); cv.width = cw; cv.height = ch;
  const ctx = cv.getContext('2d');
  ctx.drawImage(hsCanvas, 0, 0, cw, ch);
  if (!geo || geo.empty) return cv;

  const ov = document.createElement('canvas'); ov.width = cw; ov.height = ch;
  const oc = ov.getContext('2d');
  if (isVectorGeo(geo.source)) {
    const W = g.nx * g.cell, H = g.ny * g.cell;
    const sx = cw / W, sy = ch / H;
    oc.lineJoin = 'round';
    for (const f of geo.features) {
      oc.beginPath();
      for (const ring of f.rings) {
        for (let i = 0; i < ring.length; i++) {
          const px = (ring[i][0] - g.x0) * sx, py = (g.y0 - ring[i][1]) * sy;
          if (i === 0) oc.moveTo(px, py); else oc.lineTo(px, py);
        }
        oc.closePath();
      }
      oc.fillStyle = `rgb(${f.rgb[0]},${f.rgb[1]},${f.rgb[2]})`;
      oc.fill('evenodd');
      oc.strokeStyle = 'rgba(20,26,30,0.45)';
      oc.lineWidth = 1;
      oc.stroke();
    }
  } else if (geo.source === 'AGS_LINES') {
    const W = g.nx * g.cell, H = g.ny * g.cell, sx = cw / W, sy = ch / H;
    oc.lineCap = 'round'; oc.lineJoin = 'round'; oc.lineWidth = 2.4;
    for (const ln of geo.lines || []) {
      oc.strokeStyle = `rgb(${ln.rgb[0]},${ln.rgb[1]},${ln.rgb[2]})`;
      oc.beginPath();
      for (const path of ln.paths) {
        for (let i = 0; i < path.length; i++) {
          const px = (path[i][0] - g.x0) * sx, py = (g.y0 - path[i][1]) * sy;
          if (i === 0) oc.moveTo(px, py); else oc.lineTo(px, py);
        }
      }
      oc.stroke();
    }
  } else if (geo.source === 'AGS_BTOP' && geo.tileGrid) {
    const { z, tx0, ty0, tw, th, bitmaps } = geo.tileGrid;
    const mos = document.createElement('canvas'); mos.width = tw * 256; mos.height = th * 256;
    const mc = mos.getContext('2d');
    for (let j = 0; j < th; j++) for (let i = 0; i < tw; i++) {
      const bm = bitmaps[j * tw + i];
      if (bm) mc.drawImage(bm, i * 256, j * 256);
    }
    const n = 2 ** z;
    const [lonW, latN] = fromUTM(g.zone, g.x0, g.y0);
    // North on the web map leans against the site's grid: up to 2.5 degrees, hundreds of metres at the far side of a 20 km site.
    // Three corners give the lean.
    const [lonA, latA] = fromUTM(g.zone, g.x0 + g.nx * g.cell, g.y0), [lonB, latB] = fromUTM(g.zone, g.x0, g.y0 - g.ny * g.cell), PX = lon => ((lon + 180) / 360 * n - tx0) * 256, PY = lat => ((1 - Math.asinh(Math.tan(lat * Math.PI / 180)) / Math.PI) / 2 * n - ty0) * 256;
    const ox = PX(lonW), oy = PY(latN), ax = (PX(lonA) - ox) / cw, ay = (PY(latA) - oy) / cw, bx = (PX(lonB) - ox) / ch, by = (PY(latB) - oy) / ch, det = ax * by - ay * bx;
    oc.save(); oc.setTransform(by / det, -ay / det, -bx / det, ax / det, (bx * oy - by * ox) / det, (ay * ox - ax * oy) / det); oc.drawImage(mos, 0, 0); oc.restore();
  } else if (geo.image) {
    oc.drawImage(geo.image, 0, 0, cw, ch);
  }
  ctx.save();
  ctx.globalAlpha = opacity;
  ctx.globalCompositeOperation = 'multiply';
  ctx.drawImage(ov, 0, 0);
  // Lightly blend normal pass on top so pale units stay readable on shadowed slopes.
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = opacity * 0.45;
  ctx.drawImage(ov, 0, 0);
  ctx.restore();
  return cv;
}
