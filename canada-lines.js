// Canadian pipelines and watercourses beyond Alberta and BC. Pure rules plus small bounding-box queries; every service
// here answers a web page directly (CORS), without a key. Checked 2026-12-24; licences are in docs/canada-lines.md.
//   Pipelines: Saskatchewan (Ministry of Energy and Resources), and named mainlines from OpenStreetMap.
//   Water: Ontario Hydro Network, Quebec GRHQ (lidar-derived where published), Canadian Hydrospatial Network (Atlantic).

// west, south, east, north. Generous boxes: a service simply returns nothing outside its province.
export const AREAS = { sk: [-110.1, 48.9, -101.3, 60.1], ab: [-120.1, 48.9, -109.9, 60.1], bc: [-139.1, 48.2, -114.0, 60.1],
  on: [-95.2, 41.6, -74.3, 56.9], qc: [-79.9, 44.9, -57.0, 62.7], atlantic: [-69.1, 43.3, -59.6, 48.2] };
export const touches = (a, b) => a[2] >= b[0] && a[0] <= b[2] && a[3] >= b[1] && a[1] <= b[3];

const SK = 'https://gis.saskatchewan.ca/egis/rest/services/Economy/Pipelines_and_Flowlines/MapServer';
const LIO = 'https://ws.lioservices.lrc.gov.on.ca/arcgis2/rest/services/LIO_OPEN_DATA/LIO_Open01/MapServer';
const GRHQ_HR = 'https://servicescarto.mrnf.gouv.qc.ca/pes/rest/services/Territoire/GRHQ_HR_REST/MapServer';
const GRHQ = 'https://servicescarto.mrnf.gouv.qc.ca/pes/rest/services/Territoire/GRHQ_WMS/MapServer';
const CHN = 'https://maps-cartes.services.geo.ca/server_serveur/rest/services/NRCan/chn_en/MapServer';

// One ArcGIS layer over a box, as GeoJSON features. null if the service did not answer, so callers can tell that from "none here".
async function layer(url, box, fields, { size = 1000, pages = 5, timeout = 7000 } = {}) {
  const out = [];
  for (let page = 0; page < pages; page++) {
    const q = new URLSearchParams({ where: '1=1', geometry: box.join(','), geometryType: 'esriGeometryEnvelope', inSR: '4326', spatialRel: 'esriSpatialRelIntersects',
      outSR: '4326', outFields: fields, returnGeometry: 'true', geometryPrecision: '6', maxAllowableOffset: '0.000005', resultOffset: String(page * size), resultRecordCount: String(size), f: 'geojson' });
    const j = await fetch(`${url}/query?${q}`, { signal: AbortSignal.timeout(timeout) }).then(r => r.ok ? r.json() : null).catch(() => null);
    if (!j?.features) return page ? out : null;
    out.push(...j.features);
    if (!j.exceededTransferLimit && !j.properties?.exceededTransferLimit) break;
  }
  return out;
}

// ---------- pipelines ----------
export function normalizeSkPipe(p) {
  if (!p) return null;
  const sub = p.SUBSTANCE || 'Pipeline';
  return { lic: p.LICENCENUMBER || '', line: p.SEGMENTNUMBER != null ? String(p.SEGMENTNUMBER) : '', co: p.OWNERNAME || '', st: p.SEGMENTSTATUS || '', sub,
    qual: p.SUBSTANCEQUALIFIER || undefined, name: p.PIPELINENAME || undefined, kind: p.LICENCETYPE || undefined, built: (p.SEGMENTCONSTRUCTIONDATE || '').slice(0, 10) || undefined, src: 'SK' };
}
export async function skPipelines(box, { nullOnFail = false } = {}) {
  if (!touches(box, AREAS.sk)) return [];
  const f = 'LICENCENUMBER,LICENCETYPE,OWNERNAME,PIPELINENAME,SEGMENTNUMBER,SEGMENTSTATUS,SEGMENTCONSTRUCTIONDATE,SUBSTANCE,SUBSTANCEQUALIFIER';
  const got = await Promise.all([0, 1].map(id => layer(`${SK}/${id}`, box, f, { size: 2000 })));
  if (nullOnFail && !got.some(Boolean)) return null;
  return got.flatMap(l => l || []).map(x => ({ ...x, properties: normalizeSkPipe(x.properties) }));
}

// OpenStreetMap lines worth showing: mapped oil and gas mainlines. Plant piping, water, sewage and unnamed scraps are left out.
const SUBSTANCE = [[/^(oil|crude)/i, 'Crude oil'], [/gas(?!oline)/i, 'Natural gas'], [/fuel|gasoline|diesel|kerosene|refined/i, 'Refined products'], [/ngl|lpg|propane|ethane|butane|condensate/i, 'NGL'],
  [/carbon|co2/i, 'Carbon dioxide'], [/hydrogen/i, 'Hydrogen'], [/ethylene/i, 'Ethylene product']];
export function osmPipe(tags, name, id) {
  const s = String(tags.substance || tags.type || ''), sub = SUBSTANCE.find(([re]) => re.test(s))?.[1];
  if (s && !sub) return null;                                        // water, sewage, steam, heat …
  if (tags.disused || tags.construction || tags.proposed) return null;
  const main = tags.usage === 'transmission', co = tags.operator || '';
  if (!main && !name && !co) return null;
  if (!main && /over|bridge/.test(tags.location || '')) return null;   // above ground inside plants
  return { lic: '', line: String(id || ''), co, name: name || undefined, st: '', sub: sub || 'Not listed', dia: tags.diameter || undefined, src: 'OSM' };
}
// Alberta, BC and Saskatchewan publish their own lines, but not all federally regulated ones: there, only these are taken from OpenStreetMap.
export const FEDERAL = /enbridge|lakehead|trans ?mountain|\btmpl\b|trans ?canada|\btc (energy|pipe)|nova gas|\bngtl\b|foothills|keystone|alliance|westcoast|spectra|express pipe|trans.?northern|cochin|norman wells|line 21|many islands|wascana/i;
const toM = lat => [111320 * Math.cos(lat * Math.PI / 180), 110540];
const firstWord = v => String(v || '').toLowerCase().match(/[a-z]{3,}/)?.[0] || '';
// Is this line already there from the regulator? Same owner within 40 m along most of it.
export function alreadyMapped(coords, owner, regulated) {
  const word = firstWord(owner); if (!word || coords.length < 2) return false;
  const [mx, my] = toM(coords[0][1]), near = regulated.filter(r => firstWord(r.owner) === word); if (!near.length) return false;
  const pts = [], n = 12;
  for (let i = 0; i < n; i++) { const t = i / (n - 1) * (coords.length - 1), k = Math.min(coords.length - 2, Math.floor(t)), u = t - k; pts.push([coords[k][0] + (coords[k + 1][0] - coords[k][0]) * u, coords[k][1] + (coords[k + 1][1] - coords[k][1]) * u]); }
  const close = ([x, y]) => near.some(r => { for (let i = 0; i < r.coords.length - 1; i++) {
    const ax = (r.coords[i][0] - x) * mx, ay = (r.coords[i][1] - y) * my, bx = (r.coords[i + 1][0] - x) * mx, by = (r.coords[i + 1][1] - y) * my, dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy;
    const t = L ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / L)) : 0; if (Math.hypot(ax + dx * t, ay + dy * t) < 40) return true; } return false; });
  return pts.filter(close).length >= n * 0.7;
}
export const osmWanted = box => box[3] >= 41.6 && box[1] <= 84 && box[2] >= -141.1 && box[0] <= -52 && !(box[2] < -95.2 && box[3] < 48.95);
export const regulatedHere = box => ['ab', 'bc', 'sk'].some(k => touches(box, AREAS[k]));

// ---------- water ----------
const tag = (list, kind, name, src) => (list || []).map(f => ({ geometry: f.geometry, kind: typeof kind === 'function' ? kind(f.properties || {}) : kind, name: f.properties?.[name] || '', src })).filter(f => f.kind);
export const onStream = p => /virtual/i.test(p.WATERCOURSE_TYPE || '') ? null : /intermittent/i.test(p.PERMANENCY || '') ? 'intermittent' : 'stream';
// GRHQ: only real watercourse bed lines (type 10, main line). Centre lines through lakes and wide rivers are skipped; those are drawn as areas.
export const qcStream = p => +p.TYPECE !== 10 || +p.FONCTION !== 1 ? null : /I/.test(p.PERENNITE || '') ? 'intermittent' : 'stream';
export const chnStream = p => +p.feature_type === 2 || +p.feature_type === 6 ? null : 'stream';   // inferred through water, virtual connector
async function ontario(box) {
  const [s, w, m] = await Promise.all([layer(`${LIO}/26`, box, 'WATERCOURSE_TYPE,OFFICIAL_NAME_LABEL,PERMANENCY'), layer(`${LIO}/25`, box, 'WATERBODY_TYPE,OFFICIAL_NAME_LABEL'), layer(`${LIO}/15`, box, 'WETLAND_TYPE')]);
  return [...tag(s, onStream, 'OFFICIAL_NAME_LABEL', 'Ontario Hydro Network'), ...tag(w, 'water', 'OFFICIAL_NAME_LABEL', 'Ontario Hydro Network'), ...tag(m, 'wetland', '', 'Ontario Hydro Network')];
}
async function quebec(box) {
  let [s, w] = await Promise.all([layer(`${GRHQ_HR}/0`, box, 'TYPECE,PERENNITE,FONCTION,TOPONYME'), layer(`${GRHQ_HR}/1`, box, 'TYPECE,TOPONYME')]), src = 'Quebec GRHQ-HR (lidar)';
  if (!s?.length && !w?.length) { [s, w] = await Promise.all([layer(`${GRHQ}/15`, box, '*'), layer(`${GRHQ}/23`, box, '*')]); src = 'Quebec GRHQ'; }   // high resolution not published here yet
  return [...tag(s, qcStream, 'TOPONYME', src), ...tag(w, 'water', 'TOPONYME', src)];
}
async function atlantic(box) {
  const [s, w] = await Promise.all([layer(`${CHN}/5`, box, 'feature_type,name_en'), layer(`${CHN}/12`, box, 'name_en')]);
  return [...tag(s, chnStream, 'name_en', 'Canadian Hydrospatial Network'), ...tag(w, 'water', 'name_en', 'Canadian Hydrospatial Network')];
}
export async function canadaWater(box) {
  const jobs = []; if (touches(box, AREAS.on)) jobs.push(ontario(box)); if (touches(box, AREAS.qc)) jobs.push(quebec(box)); if (touches(box, AREAS.atlantic)) jobs.push(atlantic(box));
  return (await Promise.all(jobs.map(j => j.catch(() => [])))).flat();
}
