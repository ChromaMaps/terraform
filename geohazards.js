// Geohazards & Water Infrastructure:
// - Permafrost (Government of Canada / AAFC National Ecological Framework FeatureServer)
// - Earthquakes (AGS Alberta Earthquakes in AB + USGS FDSNWS elsewhere) & AGS Major Bedrock Faults
// - Dams (geo.ca Parks Canada Federal Dams footprints + Ontario Dam Inventory + OSM waterway=dam crest geometry)
import * as THREE from 'three';
import { toUTM, frameRing, nearCanada } from './terrain-core.js?v=5.61.0';
import { inAlberta } from './geology.js?v=5.61.0';

const PF_URL  = 'https://services.arcgis.com/lGOekm0RsNxYnT3j/arcgis/rest/services/Cadre_%C3%A9cologique_national_pour_le_Canada_%C3%89codistrict/FeatureServer/6/query';
const AGS_EQ  = 'https://services2.arcgis.com/jQV6VMr2Loovu7GU/arcgis/rest/services/Alberta_Earthquakes_view/FeatureServer/0/query';
const AGS_FLT = 'https://services2.arcgis.com/jQV6VMr2Loovu7GU/arcgis/rest/services/Major_bedrock_faults/FeatureServer/0/query';
const GEM_FAULTS = 'https://raw.githubusercontent.com/GEMScienceTools/gem-global-active-faults/master/geojson/gem_active_faults_harmonized.geojson';
const USGS_EQ = 'https://earthquake.usgs.gov/fdsnws/event/1/query';
const FED_DAM = 'https://services2.arcgis.com/wCOMu5IS7YdSyPNx/arcgis/rest/services/vw_Dam_Comp_Barrage_V2_FGP/FeatureServer/0/query';
const ON_DAM  = 'https://ws.lioservices.lrc.gov.on.ca/arcgis2/rest/services/LIO_OPEN_DATA/LIO_Open04/MapServer/0/query';
const OVERPASS_URLS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
];
const WF_HIST = 'https://services.arcgis.com/wjcPoefzjpzCgffS/arcgis/rest/services/Historical_Wildfire_Perimeters_in_Canada/FeatureServer/0/query';
const NIFC_WF = 'https://services3.arcgis.com/T4QMspbfLg3qTGWY/arcgis/rest/services/InterAgencyFirePerimeterHistory_All_Years_View/FeatureServer/0/query';
const GLIMS_WFS = 'https://www.glims.org/geoserver/GLIMS/ows';
const inUS = f => !!f && f.lat >= 18 && f.lat <= 72 && f.lon >= -179 && f.lon <= -65;

export const PERMAFROST_LAYERS = {
  C: { label: 'Continuous (>90%)',             rgb: [52, 76, 168] },
  E: { label: 'Extensive discontinuous (50–90%)', rgb: [62, 134, 212] },
  S: { label: 'Sporadic discontinuous (10–50%)',  rgb: [88, 192, 214] },
  I: { label: 'Isolated patches (<10%)',       rgb: [152, 214, 224] },
  A: { label: 'Alpine permafrost',             rgb: [128, 114, 196] },
};


function utmEpsg(zone) {
  const z = Math.abs(zone) % 100;
  return zone > 0 && zone <= 60 ? 26900 + z : 32600 + z;
}

function frameBbox(f, padDeg = 0) {
  const ring = frameRing(f, 4);
  const lons = ring.map(p => p[0]), lats = ring.map(p => p[1]);
  return [Math.min(...lons) - padDeg, Math.min(...lats) - padDeg, Math.max(...lons) + padDeg, Math.max(...lats) + padDeg];
}

function toLocal(g, lon, lat) {
  const cx = g.x0 + g.nx * g.cell / 2, cy = g.y0 - g.ny * g.cell / 2;
  const [e, n] = toUTM(g.zone, lon, lat);
  return [e - cx, cy - n];
}

function insideModel(g, x, z) {
  const hw = g.nx * g.cell / 2, hh = g.ny * g.cell / 2;
  if (Math.abs(x) > hw || Math.abs(z) > hh) return false;
  return g.frame.shape !== 'circle' || x * x + z * z <= (g.frame.width / 2) ** 2;
}

// ---------- Permafrost (Government of Canada / AAFC National Ecological Framework, CORS *) ----------
// A district can hold several kinds, each with its share of the area. The largest comes first, the others follow in the detail.
export function permafrostAt(pf, e, n) {
  const at = allAt(pf?.features, e, n).sort((a, b) => (b.share || 0) - (a.share || 0)); if (at.length < 2) return at[0] || null;
  return { ...at[0], detail: `${at[0].detail} · Also ${at.slice(1).map(f => `${f.name}${f.share ? ` (${f.share}% of the area)` : ''}`).join('; ')}` };
}
const allAt = (features, e, n) => (features || []).filter(f => e >= f.bx0 && e <= f.bx1 && n >= f.by0 && n <= f.by1 && f.rings.reduce((c, r) => c + wfPointInRing(e, n, r), 0) % 2 === 1);

export const inPermafrost = f => !!f;

async function fetchGlimsGlaciers(g, signal) {
  const bbox = frameBbox(g.frame, 0.004);
  const url = `${GLIMS_WFS}?service=WFS&version=1.0.0&request=GetFeature&typeName=GLIMS:GLIMS_Glacier_Outlines&maxFeatures=120&outputFormat=application/json&bbox=${bbox.map(v => v.toFixed(5)).join(',')}`;
  const r = await fetch(url, { signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(14000)]) : AbortSignal.timeout(14000) });
  if (!r.ok) throw new Error(`GLIMS ${r.status}`);
  const j = await r.json();
  // Keep newest outline per glacier ID so historical outlines don't stack over modern extents.
  const latest = new Map();
  for (const ft of (j?.features || [])) {
    const p = ft.properties || {};
    const id = p.glac_id || p.glac_name || String(latest.size);
    const dt = String(p.src_date || p.anlys_time || '');
    const prev = latest.get(id);
    if (!prev || dt > prev.dt) latest.set(id, { dt, ft });
  }
  const features = [];
  const rgb = [118, 198, 232];
  for (const { dt, ft } of latest.values()) {
    const geom = ft.geometry; if (!geom) continue;
    const polys = geom.type === 'Polygon' ? [geom.coordinates] : geom.type === 'MultiPolygon' ? geom.coordinates : [];
    const rings = [];
    let bx0 = Infinity, by0 = Infinity, bx1 = -Infinity, by1 = -Infinity;
    for (const poly of polys) for (const ring of poly) {
      const utm = [];
      for (const [lon, lat] of ring) {
        const [e, n] = toUTM(g.zone, lon, lat);
        if (!Number.isFinite(e) || !Number.isFinite(n)) continue;
        if (e < bx0) bx0 = e; if (e > bx1) bx1 = e;
        if (n < by0) by0 = n; if (n > by1) by1 = n;
        utm.push([e, n]);
      }
      if (utm.length >= 3) rings.push(utm);
    }
    if (!rings.length) continue;
    const p = ft.properties || {};
    const name = p.glac_name && p.glac_name !== 'None' ? p.glac_name : 'Mapped glacier';
    const yr = dt.slice(0, 4);
    const detail = [yr && `Mapped ${yr}`, p.glac_id, 'GLIMS Global Glacier Database'].filter(Boolean).join(' · ');
    features.push({ rings, bx0, by0, bx1, by1, code: 'G', name, detail, rgb, share: 100 });
  }
  return {
    source: 'GLIMS Global Glaciers',
    features,
    legend: features.length ? [{ label: 'Glacier ice (GLIMS)', rgb }] : [],
    empty: features.length === 0,
    reason: features.length === 0 ? 'No mapped glaciers in this frame (GLIMS)' : '',
  };
}

export async function fetchPermafrost(g, _layerId = 0, { signal } = {}) {
  if (!inPermafrost(g.frame)) return { features: [], legend: [], empty: true, reason: 'Outside permafrost / glacier coverage' };
  if (!nearCanada(g.frame) || g.frame.lat < 50) return fetchGlimsGlaciers(g, signal);
  const epsg = utmEpsg(g.zone), W = g.nx * g.cell, H = g.ny * g.cell;
  const env = `${g.x0},${g.y0 - H},${g.x0 + W},${g.y0}`;
  const q = `${PF_URL}?geometry=${env}&geometryType=esriGeometryEnvelope&inSR=${epsg}&outSR=${epsg}&spatialRel=esriSpatialRelIntersects&outFields=PERMAFROST_CODE,PERMAFROST_PERCENT,DESCRIPTION_EN,DESC_CARTO_EN&returnGeometry=true&maxAllowableOffset=20&geometryPrecision=1&resultRecordCount=500&f=json`;
  const r = await fetch(q, { signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(14000)]) : AbortSignal.timeout(14000) });
  if (!r.ok) throw new Error(`Permafrost ${r.status}`);
  const j = await r.json();
  if (j.error) throw new Error(j.error.message || 'Permafrost query error');
  const features = [], legendMap = new Map();
  for (const feat of (j.features || [])) {
    const rings = feat.geometry?.rings; if (!rings?.length) continue;
    const a = feat.attributes || {};
    const code = String(a.PERMAFROST_CODE || '').trim();
    const first = code[0]?.toUpperCase() || '';
    const spec = PERMAFROST_LAYERS[first];
    if (!spec) continue; // skip 'N' / none
    let bx0 = Infinity, by0 = Infinity, bx1 = -Infinity, by1 = -Infinity;
    for (const ring of rings) for (const [x, y] of ring) {
      if (x < bx0) bx0 = x; if (x > bx1) bx1 = x;
      if (y < by0) by0 = y; if (y > by1) by1 = y;
    }
    const name = a.DESCRIPTION_EN || a.DESC_CARTO_EN || spec.label;
    const pct = Number.isFinite(+a.PERMAFROST_PERCENT) && +a.PERMAFROST_PERCENT > 0 ? `${Math.round(+a.PERMAFROST_PERCENT)}% area` : '';
    const detail = [code && `Code ${code}`, pct, 'Government of Canada Permafrost'].filter(Boolean).join(' · ');
    features.push({ rings, bx0, by0, bx1, by1, code, name, detail, rgb: spec.rgb, share: Number.isFinite(+a.PERMAFROST_PERCENT) ? Math.round(+a.PERMAFROST_PERCENT) : 0 });
    if (!legendMap.has(spec.label)) legendMap.set(spec.label, { label: spec.label, rgb: spec.rgb });
  }
  features.sort((a, b) => a.share - b.share);                          // the largest share is painted last, on top
  return {
    features,
    legend: [...legendMap.values()],
    empty: features.length === 0,
    reason: features.length === 0 ? 'No mapped permafrost in this frame (try north of 55°N, e.g. Yellowknife or Tuktoyaktuk)' : '',
  };
}

export function paintPermafrost(g, hsCanvas, pf, { opacity = 0.55 } = {}) {
  const scale = Math.min(1, 512 / Math.max(g.nx, g.ny));
  const cw = Math.max(2, Math.round(g.nx * scale)), ch = Math.max(2, Math.round(g.ny * scale));
  const cv = document.createElement('canvas'); cv.width = cw; cv.height = ch;
  const ctx = cv.getContext('2d');
  ctx.drawImage(hsCanvas, 0, 0, cw, ch);
  if (!pf || pf.empty) return cv;
  const ov = document.createElement('canvas'); ov.width = cw; ov.height = ch;
  const oc = ov.getContext('2d');
  const W = g.nx * g.cell, H = g.ny * g.cell, sx = cw / W, sy = ch / H;
  for (const f of pf.features) {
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
    oc.strokeStyle = 'rgba(18,32,52,0.5)';
    oc.lineWidth = 1;
    oc.stroke();
  }
  ctx.save();
  ctx.globalAlpha = opacity;
  ctx.globalCompositeOperation = 'multiply';
  ctx.drawImage(ov, 0, 0);
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = opacity * 0.45;
  ctx.drawImage(ov, 0, 0);
  ctx.restore();
  return cv;
}

// ---------- Earthquakes & Faults ----------
export function quakeColor(mag) {
  if (mag >= 4.5) return 0xd93829;
  if (mag >= 3.0) return 0xe07b2a;
  if (mag >= 2.0) return 0xe8b83a;
  return 0x5cc8d7;
}

// Several sources at once. One that cannot be reached is named in `failed`, so that nothing found is never mistaken for nothing there.
export async function gather(jobs, signal) {
  const failed = [], got = await Promise.all(jobs.map(([name, job]) => job.catch(err => { if (signal?.aborted) throw err; console.warn(`${name}:`, err); failed.push(name); return []; })));
  return { got, failed };
}
export async function json(url, init) {
  const r = await fetch(url, init); if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const j = await r.json(); if (j?.error) throw new Error(j.error.message || 'query error'); return j;
}
const MOST_QUAKES = 300;                                             // drawn on the model, the largest first
export const QUAKE_TYPES = { SI: 'Suspected induced', KI: 'Known induced', E: 'Thought to be natural' };

// Parse GEM tuple strings like "(1.55,0.8,2.22)" -> "1.55".
export function parseGemTuple(raw) {
  const m = String(raw || '').match(/(-?\d+(?:\.\d+)?)/);
  return m ? m[1] : '';
}

let gemFaultsP = null;
function loadGemFaults() {
  return gemFaultsP ??= fetch(GEM_FAULTS, { signal: AbortSignal.timeout(20000) })
    .then(r => { if (!r.ok) throw new Error(`GEM faults ${r.status}`); return r.json(); })
    .then(gj => {
      const idx = [];
      for (const ft of (gj?.features || [])) {
        const g = ft.geometry; if (!g) continue;
        const lines = g.type === 'LineString' ? [g.coordinates] : g.type === 'MultiLineString' ? g.coordinates : [];
        if (!lines.length) continue;
        let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
        for (const ln of lines) for (const [lon, lat] of ln) {
          if (lon < x0) x0 = lon; if (lon > x1) x1 = lon;
          if (lat < y0) y0 = lat; if (lat > y1) y1 = lat;
        }
        const p = ft.properties || {};
        const name = p.name || 'Active fault';
        const slip = p.slip_type ? `${name} (${p.slip_type})` : name;
        const rate = parseGemTuple(p.net_slip_rate), dip = parseGemTuple(p.average_dip);
        const src = [rate && `Slip ${rate} mm/yr`, dip && `Dip ${dip}°`, p.catalog_name, 'GEM Global Active Faults (CC BY-SA 4.0)'].filter(Boolean).join(' · ');
        idx.push({ x0, y0, x1, y1, lines, type: slip, src });
      }
      return idx;
    })
    .catch(err => { gemFaultsP = null; throw err; });
}

export async function fetchGemFaults(g, bbox, { signal } = {}) {
  const idx = await loadGemFaults();
  if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
  const [b0, b1, b2, b3] = bbox;
  const out = [];
  for (const f of idx) {
    if (f.x1 < b0 || f.x0 > b2 || f.y1 < b1 || f.y0 > b3) continue;
    for (const ln of f.lines) {
      const pts = ln.map(([lon, lat]) => toLocal(g, lon, lat)).filter(([x, z]) => Number.isFinite(x) && Number.isFinite(z));
      if (pts.length >= 2) out.push({ type: f.type, src: f.src, pts });
    }
  }
  return out;
}

export async function fetchSeismic(g, { signal } = {}) {
  const f = g.frame;
  const bbox = frameBbox(f, 0.01);
  const env = bbox.map(v => v.toFixed(5)).join(',');
  const init = { signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(12000)]) : AbortSignal.timeout(12000) };
  const ab = inAlberta(f);

  const eqPromise = ab
    ? json(`${AGS_EQ}?geometry=${env}&geometryType=esriGeometryEnvelope&inSR=4326&outSR=4326&spatialRel=esriSpatialRelIntersects&outFields=Datetime_MT,Latitude,Longitude,Depth_km,Earthquake_type,MLy,ML,M,Mw,Location&returnGeometry=false&resultRecordCount=5000&f=json`, init)
        .then(j => (j.features || []).map(ft => {
          const a = ft.attributes || {};
          const mag = [a.Mw, a.M, a.ML, a.MLy].find(Number.isFinite);
          const [x, z] = toLocal(g, +a.Longitude, +a.Latitude), type = String(a.Earthquake_type || '').trim();
          return {
            x, z, mag: mag ?? null,
            depth: Number.isFinite(a.Depth_km) ? a.Depth_km : null,
            date: String(a.Datetime_MT || '').slice(0, 10),
            type: QUAKE_TYPES[type] || (type && `AGS type ${type}`),
            place: a.Location || '',
            src: 'AGS Alberta Earthquakes',
          };
        }).filter(q => Number.isFinite(q.x) && insideModel(g, q.x, q.z)))
    : json(`${USGS_EQ}?format=geojson&minlongitude=${bbox[0].toFixed(4)}&minlatitude=${bbox[1].toFixed(4)}&maxlongitude=${bbox[2].toFixed(4)}&maxlatitude=${bbox[3].toFixed(4)}&minmagnitude=1.5&limit=5000`, init)
        .then(j => (j.features || []).map(ft => {
          const c = ft.geometry?.coordinates, p = ft.properties || {};
          if (!c || c.length < 2) return null;
          const [x, z] = toLocal(g, c[0], c[1]);
          return {
            x, z, mag: Number.isFinite(p.mag) ? p.mag : null,
            depth: Number.isFinite(c[2]) ? c[2] : null,
            date: p.time ? new Date(p.time).toISOString().slice(0, 10) : '',
            type: p.type || '',
            place: p.place || '',
            src: 'USGS Earthquake Catalog',
          };
        }).filter(q => q && insideModel(g, q.x, q.z)));

  // The layer holds folds as well. Only faults belong here; Faults and folds in the list shows both.
  const fltPromise = ab
    ? json(`${AGS_FLT}?where=${encodeURIComponent("Type LIKE '%Fault%'")}&geometry=${env}&geometryType=esriGeometryEnvelope&inSR=4326&outSR=4326&spatialRel=esriSpatialRelIntersects&outFields=Type&returnGeometry=true&maxAllowableOffset=0.0001&geometryPrecision=5&resultRecordCount=1000&f=json`, init)
        .then(j => (j.features || []).flatMap(ft => {
          const type = ft.attributes?.Type || 'Major bedrock fault';
          return (ft.geometry?.paths || []).map(path => ({
            type,
            src: 'AGS Major Bedrock Faults',
            pts: path.map(([lon, lat]) => toLocal(g, lon, lat)).filter(([x, z]) => Number.isFinite(x) && Number.isFinite(z)),
          })).filter(p => p.pts.length >= 2);
        }))
    : fetchGemFaults(g, bbox, { signal: init.signal });

  const { got: [all, faults], failed } = await gather([['earthquakes', eqPromise], ['faults', fltPromise]], signal);
  const quakes = [...all].sort((a, b) => (b.mag ?? -9) - (a.mag ?? -9)).slice(0, MOST_QUAKES);
  return { quakes, faults, total: all.length, failed };
}

export function buildSeismicGroup(seismic, groundAt, ex, span) {
  const grp = new THREE.Group();
  const pickTargets = [];
  const scale = Math.max(8, Math.min(34, span * 0.011));
  const sphereGeo = new THREE.SphereGeometry(1, 14, 10);
  const stemGeo   = new THREE.CylinderGeometry(0.14, 0.14, 1, 8);
  const ringInGeo = new THREE.RingGeometry(1.45, 1.85, 28); ringInGeo.rotateX(-Math.PI / 2);
  const ringOutGeo = new THREE.RingGeometry(2.35, 2.75, 28); ringOutGeo.rotateX(-Math.PI / 2);
  const matCache = new Map();
  const ringCache = new Map();
  const matFor = hex => {
    let m = matCache.get(hex);
    if (!m) { m = new THREE.MeshStandardMaterial({ color: hex, roughness: 0.35, metalness: 0.15 }); matCache.set(hex, m); }
    return m;
  };
  const ringMatFor = hex => {
    let m = ringCache.get(hex);
    if (!m) { m = new THREE.MeshBasicMaterial({ color: hex, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false }); ringCache.set(hex, m); }
    return m;
  };
  let faultMat = null;

  for (const q of seismic.quakes || []) {
    const y0 = groundAt(q.x, q.z);
    if (!Number.isFinite(y0)) continue;
    const hex = quakeColor(q.mag);
    const r = scale * (0.38 + Math.max(0, q.mag || 0) * 0.2);
    const stemH = r * 1.9;
    const yG = y0 * ex;
    const meta = {
      kind: 'quake',
      title: q.mag == null ? 'Earthquake, magnitude not given' : `M ${q.mag.toFixed(1)} earthquake`,
      detail: [q.date, q.depth != null && `${q.depth.toFixed(1)} km depth`, q.type, q.place, q.src].filter(Boolean).join(' · '),
    };

    const orb = new THREE.Mesh(sphereGeo, matFor(hex));
    orb.scale.setScalar(r);
    orb.position.set(q.x, yG + stemH + r * 0.8, q.z);
    orb.castShadow = true;
    orb.userData = meta;

    const stem = new THREE.Mesh(stemGeo, matFor(hex));
    stem.scale.set(r, stemH, r);
    stem.position.set(q.x, yG + stemH * 0.5, q.z);
    stem.userData = meta;

    const r1 = new THREE.Mesh(ringInGeo, ringMatFor(hex));
    r1.scale.setScalar(r);
    r1.position.set(q.x, yG + 0.8, q.z);
    r1.userData = meta;

    const r2 = new THREE.Mesh(ringOutGeo, ringMatFor(hex));
    r2.scale.setScalar(r);
    r2.position.set(q.x, yG + 0.8, q.z);
    r2.userData = meta;

    grp.add(orb, stem, r1, r2);
    pickTargets.push(orb);
  }
  if (!pickTargets.length) { sphereGeo.dispose(); stemGeo.dispose(); ringInGeo.dispose(); ringOutGeo.dispose(); }

  for (const flt of seismic.faults || []) {
    const verts = [];
    for (const [x, z] of flt.pts) {
      const y = groundAt(x, z);
      if (Number.isFinite(y)) verts.push(x, y * ex + 3.5, z);
    }
    if (verts.length < 6) continue;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    faultMat ??= new THREE.LineBasicMaterial({ color: 0xe84a3a });
    const line = new THREE.Line(geo, faultMat);
    line.userData = { kind: 'fault', title: flt.type, detail: flt.src };
    grp.add(line);
  }
  grp.userData.pickTargets = pickTargets;
  return grp;
}

// ---------- Dams (geo.ca Federal Dams footprints + Ontario Dam Inventory + OSM crest geometry) ----------
const damGeomRank = d => d.poly?.length >= 3 ? 2 : (d.line?.length >= 2 ? 1 : 0);

function ptToSegDist(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz;
  if (l2 < 1e-9) return Math.hypot(px - ax, pz - az);
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / l2));
  return Math.hypot(px - (ax + t * dx), pz - (az + t * dz));
}

function ptInPoly(px, pz, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0], zi = poly[i][1], xj = poly[j][0], zj = poly[j][1];
    if (((zi > pz) !== (zj > pz)) && (px < (xj - xi) * (pz - zi) / (zj - zi || 1e-12) + xi)) inside = !inside;
  }
  return inside;
}

function ptNearDamGeom(px, pz, o, tol) {
  if (o.poly?.length >= 3) {
    if (ptInPoly(px, pz, o.poly)) return true;
    for (let i = 0, j = o.poly.length - 1; i < o.poly.length; j = i++) {
      if (ptToSegDist(px, pz, o.poly[j][0], o.poly[j][1], o.poly[i][0], o.poly[i][1]) <= tol) return true;
    }
    return false;
  }
  if (o.line?.length >= 2) {
    for (let i = 0; i < o.line.length - 1; i++) {
      if (ptToSegDist(px, pz, o.line[i][0], o.line[i][1], o.line[i + 1][0], o.line[i + 1][1]) <= tol) return true;
    }
    return false;
  }
  return Math.hypot(px - o.x, pz - o.z) <= tol;
}

function damsOverlap(kept, cand, dist) {
  if (Math.hypot(kept.x - cand.x, kept.z - cand.z) < dist) return true;
  const cPts = cand.poly?.length >= 3 ? cand.poly : (cand.line?.length >= 2 ? cand.line : null);
  if (!cPts) {
    // Point-only candidate (e.g. Ontario Dam Inventory / OSM node) anywhere along an existing dam footprint or crest
    return ptNearDamGeom(cand.x, cand.z, kept, Math.min(dist, 60));
  }
  // Polygon or polyline candidate: conflict only if >= 40% of its vertices fall on/inside the kept dam geometry
  // (merges duplicate geo.ca + OSM records of the same dam without eating genuinely separate adjacent spillways).
  const tol = 35;
  let hits = 0;
  for (const [px, pz] of cPts) if (ptNearDamGeom(px, pz, kept, tol)) hits++;
  return hits / cPts.length >= 0.4;
}

export function dedupeDams(list, dist = 80) {
  // Prefer records with real polygon/crest geometry first so point-only records enrich rather than overlap them.
  const sorted = [...list].sort((a, b) => damGeomRank(b) - damGeomRank(a));
  const out = [];
  for (const d of sorted) {
    const hit = out.find(o => damsOverlap(o, d, dist));
    if (!hit) { out.push(d); continue; }
    if ((hit.name === 'Dam' || !hit.name) && d.name && d.name !== 'Dam') hit.name = d.name;
    if (!hit.height && d.height) hit.height = d.height;
    if (!hit.damType && d.damType) hit.damType = d.damType;
    if (d.detail && !hit.detail?.includes(d.detail)) hit.detail = [hit.detail, d.detail].filter(Boolean).join(' · ');
  }
  return out;
}

const cleanBilingual = s => String(s || '').split('//')[0].trim();

export async function fetchDams(g, { signal } = {}) {
  const f = g.frame;
  const bbox = frameBbox(f, 0.005);
  const env = bbox.map(v => v.toFixed(5)).join(',');
  const within = ms => signal ? AbortSignal.any([signal, AbortSignal.timeout(ms)]) : AbortSignal.timeout(ms), sig = within(12000);
  const inON = f.lat >= 41.6 && f.lat <= 56.9 && f.lon >= -95.2 && f.lon <= -74.3;

  const jobs = [];
  if (nearCanada(f)) {
    // Official geo.ca / Open Canada Federal Dams (Parks Canada & federal water control structures, polygon footprints)
    jobs.push(['federal dams',
      json(`${FED_DAM}?geometry=${env}&geometryType=esriGeometryEnvelope&inSR=4326&outSR=4326&spatialRel=esriSpatialRelIntersects&outFields=Name_Nom,Dam_Type_Barrage&returnGeometry=true&resultRecordCount=100&f=json`, { signal: sig })
        .then(j => (j?.features || []).map(ft => {
          const ring = ft.geometry?.rings?.[0], a = ft.attributes || {};
          if (!ring || ring.length < 3) return null;
          const pts = ring.map(([lon, lat]) => toLocal(g, lon, lat));
          const cx = pts.reduce((s, p) => s + p[0], 0) / pts.length;
          const cz = pts.reduce((s, p) => s + p[1], 0) / pts.length;
          if (!insideModel(g, cx, cz)) return null;
          const type = cleanBilingual(a.Dam_Type_Barrage);
          return {
            x: cx, z: cz, poly: pts,
            damType: type,
            name: cleanBilingual(a.Name_Nom) || 'Federal Dam',
            detail: [type, 'geo.ca Federal Dams'].filter(Boolean).join(' · '),
          };
        }).filter(Boolean))
    ]);
  }
  if (inON) {
    jobs.push(['Ontario dams',
      json(`${ON_DAM}?geometry=${env}&geometryType=esriGeometryEnvelope&inSR=4326&outSR=4326&spatialRel=esriSpatialRelIntersects&outFields=DAM_NAME,DAM_OWNERSHIP,GENERAL_COMMENTS&returnGeometry=true&resultRecordCount=100&f=json`, { signal: sig })
        .then(j => (j?.features || []).map(ft => {
          const pt = ft.geometry, a = ft.attributes || {};
          if (!pt || !Number.isFinite(pt.x) || !Number.isFinite(pt.y)) return null;
          const [x, z] = toLocal(g, pt.x, pt.y);
          return insideModel(g, x, z) ? {
            x, z,
            name: a.DAM_NAME || 'Dam',
            detail: [a.DAM_OWNERSHIP, 'Ontario Dam Inventory'].filter(Boolean).join(' · '),
          } : null;
        }).filter(Boolean))
    ]);
  }
  // OSM waterway=dam with full crest/footprint geometry (covers Glenmore, Oldman, Dickson, Ghost, Brazeau, BC, SK, global).
  const q = `[out:json][timeout:10];(node["waterway"="dam"](${bbox[1].toFixed(5)},${bbox[0].toFixed(5)},${bbox[3].toFixed(5)},${bbox[2].toFixed(5)});way["waterway"="dam"](${bbox[1].toFixed(5)},${bbox[0].toFixed(5)},${bbox[3].toFixed(5)},${bbox[2].toFixed(5)}););out geom tags;`;
  jobs.push(['OpenStreetMap dams', (async () => {
    let last = null;
    for (const ep of OVERPASS_URLS) {
      try {
        const r = await fetch(ep, {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'Accept': 'application/json' },
          body: 'data=' + encodeURIComponent(q),
          signal: within(9000),
        });
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        const j = await r.json(); if (/error|timed out/i.test(j.remark || '')) throw new Error(j.remark);
        return (j?.elements || []).map(el => {
          const t = el.tags || {};
          const h = parseFloat(t.height);
          const height = Number.isFinite(h) && h > 1 && h < 350 ? h : 0;
          const damType = t['dam:type'] || t.material || '';
          const detail = [height && `${height} m high`, t.operator, damType, 'OpenStreetMap'].filter(Boolean).join(' · ');
          if (el.type === 'way' && el.geometry?.length >= 2) {
            const pts = el.geometry.map(p => toLocal(g, p.lon, p.lat));
            const closed = pts.length >= 4 && Math.hypot(pts[0][0] - pts.at(-1)[0], pts[0][1] - pts.at(-1)[1]) < 1.5;
            const cx = pts.reduce((s, p) => s + p[0], 0) / pts.length;
            const cz = pts.reduce((s, p) => s + p[1], 0) / pts.length;
            if (!insideModel(g, cx, cz)) return null;
            return {
              x: cx, z: cz,
              poly: closed ? pts : null,
              line: closed ? null : pts,
              height, damType,
              name: t.name || 'Dam',
              detail,
            };
          }
          const lon = el.lon ?? el.center?.lon, lat = el.lat ?? el.center?.lat;
          if (!Number.isFinite(lon) || !Number.isFinite(lat)) return null;
          const [x, z] = toLocal(g, lon, lat);
          return insideModel(g, x, z) ? { x, z, height, damType, name: t.name || 'Dam', detail } : null;
        }).filter(Boolean);
      } catch (err) {
        if (signal?.aborted) throw err; last = err;
      }
    }
    throw last;
  })()]);

  const { got, failed } = await gather(jobs, signal);
  return Object.assign(dedupeDams(got.flat()), { failed });
}

// Compute principal crest axis (unit vector [ux, uz]) and half-extents of a polygon or point list.
export function damPrincipalAxis(pts) {
  let mx = 0, mz = 0;
  for (const [x, z] of pts) { mx += x; mz += z; }
  mx /= pts.length; mz /= pts.length;
  let sxx = 0, szz = 0, sxz = 0;
  for (const [x, z] of pts) { const dx = x - mx, dz = z - mz; sxx += dx * dx; szz += dz * dz; sxz += dx * dz; }
  const ang = 0.5 * Math.atan2(2 * sxz, sxx - szz);
  const ux = Math.cos(ang), uz = Math.sin(ang);
  let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
  for (const [x, z] of pts) {
    const dx = x - mx, dz = z - mz;
    const u = dx * ux + dz * uz, v = -dx * uz + dz * ux;
    if (u < u0) u0 = u; if (u > u1) u1 = u;
    if (v < v0) v0 = v; if (v > v1) v1 = v;
  }
  return { cx: mx, cz: mz, ux, uz, len: u1 - u0, thick: v1 - v0 };
}

// Detect which perpendicular side (-1 or +1) is downstream by sampling lidar elevation.
function downstreamSign(cx, cz, nx, nz, probeDist, groundAt) {
  const ya = groundAt(cx + nx * probeDist, cz + nz * probeDist);
  const yb = groundAt(cx - nx * probeDist, cz - nz * probeDist);
  if (Number.isFinite(ya) && Number.isFinite(yb)) return ya <= yb ? 1 : -1;
  return 1;
}

// Build trapezoidal wall geometry along a polyline [[x, z], ...] with steep upstream face, flat crest, battered downstream face.
// Reverses vertex order when dnSign < 0 so the right-hand tangent×normal frame always points +Y (outward normals).
export function buildTrapezoidWall(pts, yBase, yTop, crestW, upBatter, dnBatter, dnSign) {
  const ordered = dnSign < 0 ? [...pts].reverse() : pts;
  const pos = [], idx = [];
  const n = ordered.length;
  const h = Math.max(2, yTop - yBase);
  const halfC = crestW * 0.5;
  const upBaseOff = halfC + h * upBatter;
  const dnBaseOff = halfC + h * dnBatter;

  // Cross-section at each vertex: 4 profile points (upBase, upCrest, dnCrest, dnBase)
  for (let i = 0; i < n; i++) {
    const prev = ordered[Math.max(0, i - 1)], next = ordered[Math.min(n - 1, i + 1)];
    const tx = next[0] - prev[0], tz = next[1] - prev[1];
    const tl = Math.hypot(tx, tz) || 1;
    // Perpendicular unit vector pointing downstream (always +1 after ordering so tangent × normal = +Y)
    const nx = -tz / tl, nz = tx / tl;
    const [x, z] = ordered[i];
    pos.push(
      x - nx * upBaseOff, yBase, z - nz * upBaseOff, // 0: upstream toe
      x - nx * halfC,     yTop,  z - nz * halfC,     // 1: upstream crest
      x + nx * halfC,     yTop,  z + nz * halfC,     // 2: downstream crest
      x + nx * dnBaseOff, yBase, z + nz * dnBaseOff  // 3: downstream toe
    );
  }
  const quad = (a, b, c, d) => { idx.push(a, d, c, a, c, b); };
  for (let i = 0; i < n - 1; i++) {
    const o0 = i * 4, o1 = (i + 1) * 4;
    quad(o0 + 0, o1 + 0, o1 + 1, o0 + 1); // upstream face (outward)
    quad(o0 + 1, o1 + 1, o1 + 2, o0 + 2); // crest deck (+Y)
    quad(o0 + 2, o1 + 2, o1 + 3, o0 + 3); // downstream batter (outward)
  }
  // End caps (outward facing)
  quad(0, 3, 2, 1);
  const e = (n - 1) * 4;
  quad(e + 0, e + 1, e + 2, e + 3);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

// Add spillway piers, dark steel radial gates, and tailwater apron along a dam's central spillway span.
function addSpillwayDetails(parent, cx, cz, ux, uz, dnSign, yBase, yTop, spillLen, crestW, dnOffset, mats, meta, pickTargets) {
  const nx = -uz * dnSign, nz = ux * dnSign;
  const bays = Math.max(2, Math.min(6, Math.round(spillLen / 11)));
  const bayW = spillLen / bays;
  const h = Math.max(3, yTop - yBase);
  const pierW = Math.max(1.2, Math.min(2.6, bayW * 0.2));
  const pierH = Math.max(2.2, Math.min(5.5, h * 0.35));
  const pierDepth = crestW + Math.min(8, h * 0.45);

  const spillGrp = new THREE.Group();
  spillGrp.position.set(cx, 0, cz);
  // Right-handed basis (det = +1): X = downstream (nx, 0, nz), Y = +up, Z = X × Y = (-nz, 0, nx) along crest
  const m4 = new THREE.Matrix4().makeBasis(
    new THREE.Vector3(nx, 0, nz),
    new THREE.Vector3(0, 1, 0),
    new THREE.Vector3(-nz, 0, nx)
  );
  spillGrp.quaternion.setFromRotationMatrix(m4);

  // Concrete piers + steel spillway gates
  const pierGeo = new THREE.BoxGeometry(pierDepth, h + pierH, pierW);
  const gateGeo = new THREE.BoxGeometry(Math.max(1.0, crestW * 0.32), h * 0.52, bayW - pierW * 0.9);
  for (let i = 0; i <= bays; i++) {
    const zPos = -spillLen / 2 + i * bayW;
    const pier = new THREE.Mesh(pierGeo, mats.parapet);
    pier.position.set(dnOffset * 0.2, yBase + (h + pierH) / 2, zPos);
    pier.castShadow = true;
    pier.userData = meta;
    spillGrp.add(pier);
    pickTargets.push(pier);

    if (i < bays) {
      const gate = new THREE.Mesh(gateGeo, mats.gate);
      gate.position.set(dnOffset * 0.42, yTop - h * 0.32, zPos + bayW / 2);
      gate.userData = meta;
      spillGrp.add(gate);
    }
  }

  // Crest walkway bridge + twin safety parapet railings over spillway bays
  const bridgeW = Math.max(2.8, crestW * 0.7);
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(bridgeW, 1.0, spillLen + pierW), mats.deck);
  bridge.position.set(0, yTop + pierH * 0.72, 0);
  bridge.castShadow = true;
  bridge.userData = meta;
  spillGrp.add(bridge);
  pickTargets.push(bridge);

  const railGeo = new THREE.BoxGeometry(0.35, 1.15, spillLen + pierW);
  for (const side of [-1, 1]) {
    const rail = new THREE.Mesh(railGeo, mats.parapet);
    rail.position.set(side * (bridgeW * 0.5 - 0.18), yTop + pierH * 0.72 + 0.95, 0);
    rail.userData = meta;
    spillGrp.add(rail);
  }

  // Sloped concrete spillway chute + whitewater stilling basin apron at downstream toe
  const chuteLen = Math.hypot(Math.max(4, dnOffset), h * 0.88);
  const chute = new THREE.Mesh(new THREE.BoxGeometry(chuteLen, 0.8, spillLen * 0.94), mats.parapet);
  chute.position.set(dnOffset * 0.58, yBase + h * 0.44, 0);
  chute.rotation.z = -Math.atan2(h * 0.88, Math.max(4, dnOffset));
  chute.userData = meta;
  spillGrp.add(chute);

  const apronDepth = Math.max(8, Math.min(26, h * 1.1));
  const apron = new THREE.Mesh(new THREE.BoxGeometry(apronDepth, 0.5, spillLen * 0.96), mats.water);
  apron.position.set(dnOffset + apronDepth * 0.45, yBase + 0.35, 0);
  apron.userData = meta;
  spillGrp.add(apron);

  // Downstream intake / powerhouse block on large dams
  if (spillLen >= 34) {
    const phW = Math.max(9, Math.min(18, h * 0.9));
    const phH = Math.max(6, Math.min(13, h * 0.55));
    const phL = Math.max(12, Math.min(24, spillLen * 0.32));
    const ph = new THREE.Mesh(new THREE.BoxGeometry(phW, phH, phL), mats.concrete);
    ph.position.set(dnOffset + phW * 0.4, yBase + phH * 0.5, spillLen * 0.5 + phL * 0.65);
    ph.castShadow = true;
    ph.userData = meta;
    const phRoof = new THREE.Mesh(new THREE.BoxGeometry(phW + 0.8, 0.8, phL + 0.8), mats.deck);
    phRoof.position.set(dnOffset + phW * 0.4, yBase + phH + 0.35, spillLen * 0.5 + phL * 0.65);
    phRoof.userData = meta;
    spillGrp.add(ph, phRoof);
    pickTargets.push(ph);
  }

  parent.add(spillGrp);
}

export function buildDamGroup(dams, groundAt, ex, span) {
  const grp = new THREE.Group();
  const pickTargets = [];
  const mats = {
    concrete: new THREE.MeshStandardMaterial({ color: 0xbcb9b0, roughness: 0.72, metalness: 0.08 }),
    earth:    new THREE.MeshStandardMaterial({ color: 0x9b8c76, roughness: 0.92, metalness: 0.02 }),
    parapet:  new THREE.MeshStandardMaterial({ color: 0xd4d1c7, roughness: 0.65, metalness: 0.08 }),
    deck:     new THREE.MeshStandardMaterial({ color: 0x5c646b, roughness: 0.85, metalness: 0.05 }),
    gate:     new THREE.MeshStandardMaterial({ color: 0x2c3e4d, roughness: 0.42, metalness: 0.55 }),
    water:    new THREE.MeshStandardMaterial({ color: 0x9ad4e8, roughness: 0.25, metalness: 0.1, transparent: true, opacity: 0.72 }),
  };

  for (const d of dams || []) {
    const meta = { kind: 'dam', title: d.name, detail: d.detail };
    const isEarth = /earth|embankment|rockfill|fill|causeway/i.test(`${d.damType || ''} ${d.name || ''}`);
    const bodyMat = isEarth ? mats.earth : mats.concrete;

    if (d.poly?.length >= 3) {
      // Real polygon footprint (geo.ca Federal Dams / OSM closed way like Glenmore Dam)
      const ys = d.poly.map(([x, z]) => groundAt(x, z)).filter(Number.isFinite).sort((a, b) => a - b);
      if (!ys.length) continue;
      const yMin = ys[0] * ex;
      const yCrest = ys[Math.min(ys.length - 1, Math.floor(ys.length * 0.85))] * ex;
      const minH = Math.max(5, Math.min(24, (d.height || 8) * ex));
      const yBase = yMin - 3.5;
      const yTop = Math.max(yCrest + 1.4, yMin + minH);

      // Shape in XZ plane (Shape uses X, -Z so rotating X by -PI/2 maps back to +X, +Z)
      const shape = new THREE.Shape();
      d.poly.forEach(([x, z], i) => { if (i === 0) shape.moveTo(x, -z); else shape.lineTo(x, -z); });
      shape.closePath();
      const bodyGeo = new THREE.ExtrudeGeometry(shape, { depth: yTop - yBase, bevelEnabled: true, bevelThickness: 0.6, bevelSize: 0.5, bevelSegments: 1 });
      bodyGeo.rotateX(-Math.PI / 2);
      const body = new THREE.Mesh(bodyGeo, bodyMat);
      body.position.y = yBase;
      body.castShadow = true;
      body.receiveShadow = true;
      body.userData = meta;
      grp.add(body);
      pickTargets.push(body);

      const ax = damPrincipalAxis(d.poly);
      const nx = -ax.uz, nz = ax.ux;
      const dnSign = downstreamSign(ax.cx, ax.cz, nx, nz, Math.max(18, ax.thick * 0.8), groundAt);
      const spillLen = Math.max(18, Math.min(ax.len * 0.45, 95));
      addSpillwayDetails(grp, ax.cx, ax.cz, ax.ux, ax.uz, dnSign, yBase + 2.5, yTop, spillLen, Math.max(5, Math.min(14, ax.thick * 0.55)), ax.thick * 0.45, mats, meta, pickTargets);
    } else if (d.line?.length >= 2) {
      // Real crest polyline (OSM open way across valley)
      const ys = d.line.map(([x, z]) => groundAt(x, z)).filter(Number.isFinite).sort((a, b) => a - b);
      if (!ys.length) continue;
      const yMin = ys[0] * ex;
      const yCrest = ys[Math.min(ys.length - 1, Math.floor(ys.length * 0.85))] * ex;
      const minH = Math.max(6, Math.min(28, (d.height || 10) * ex));
      const yBase = yMin - 3.5;
      const yTop = Math.max(yCrest + 1.5, yMin + minH);

      const ax = damPrincipalAxis(d.line);
      const nx = -ax.uz, nz = ax.ux;
      const dnSign = downstreamSign(ax.cx, ax.cz, nx, nz, 25, groundAt);
      const crestW = isEarth ? 9 : 6;
      const wallGeo = buildTrapezoidWall(d.line, yBase, yTop, crestW, isEarth ? 1.1 : 0.15, isEarth ? 1.6 : 0.65, dnSign);
      const wall = new THREE.Mesh(wallGeo, bodyMat);
      wall.castShadow = true;
      wall.receiveShadow = true;
      wall.userData = meta;
      grp.add(wall);
      pickTargets.push(wall);

      // Place spillway centered on lowest terrain vertex along the crest (the river channel)
      let lowPt = d.line[Math.floor(d.line.length / 2)], lowY = Infinity;
      for (const p of d.line) { const py = groundAt(p[0], p[1]); if (Number.isFinite(py) && py < lowY) { lowY = py; lowPt = p; } }
      const spillLen = Math.max(16, Math.min(ax.len * 0.35, 80));
      addSpillwayDetails(grp, lowPt[0], lowPt[1], ax.ux, ax.uz, dnSign, yBase + 2.5, yTop, spillLen, crestW, crestW * 0.5 + (yTop - yBase) * (isEarth ? 0.9 : 0.45), mats, meta, pickTargets);
    } else {
      // Point-only dam record (Ontario Dam Inventory / OSM node): auto-orient perpendicular to local valley slope
      const y0 = groundAt(d.x, d.z);
      if (!Number.isFinite(y0)) continue;
      let bestAng = 0, lowY = Infinity;
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        const py = groundAt(d.x + Math.cos(a) * 32, d.z + Math.sin(a) * 32);
        if (Number.isFinite(py) && py < lowY) { lowY = py; bestAng = a; }
      }
      // Downstream unit vector = (cos(bestAng), sin(bestAng)); crest is perpendicular
      const dnx = Math.cos(bestAng), dnz = Math.sin(bestAng);
      const ux = dnz, uz = -dnx;
      const len = Math.max(28, Math.min(68, span * 0.036));
      const h = Math.max(6, Math.min(20, (d.height || 9) * ex));
      const yBase = Math.min(y0, Number.isFinite(lowY) ? lowY : y0) * ex - 2.5;
      const yTop = y0 * ex + h;
      const pts = [[d.x - ux * len / 2, d.z - uz * len / 2], [d.x + ux * len / 2, d.z + uz * len / 2]];
      const wallGeo = buildTrapezoidWall(pts, yBase, yTop, 5.5, 0.15, 0.65, 1);
      const wall = new THREE.Mesh(wallGeo, bodyMat);
      wall.castShadow = true;
      wall.receiveShadow = true;
      wall.userData = meta;
      grp.add(wall);
      pickTargets.push(wall);
      addSpillwayDetails(grp, d.x, d.z, ux, uz, 1, yBase + 2.0, yTop, len * 0.58, 5.5, 5.5 * 0.5 + (yTop - yBase) * 0.45, mats, meta, pickTargets);
    }
  }
  grp.userData.pickTargets = pickTargets;
  return grp;
}

// ---------- Wildfire Burn History (NRCan NBAC in Canada + NIFC All-Years in US, CORS *) ----------
export const inWildfires = f => !!f && (nearCanada(f) || inUS(f));

function wfPointInRing(x, y, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0], yi = ring[i][1], xj = ring[j][0], yj = ring[j][1];
    if (((yi > y) !== (yj > y)) && (x < (xj - xi) * (y - yi) / (yj - yi || 1e-12) + xi)) inside = !inside;
  }
  return inside;
}

// The newest fire at a spot, as the map shows it, and the years of any earlier ones.
export function wildfireAt(wf, e, n) {
  const at = allAt(wf?.features, e, n).reverse(); if (!at.length) return null;   // features run from old to new
  const before = [...new Set(at.slice(1).map(f => f.year).filter(y => y && y !== at[0].year))];
  return before.length ? { ...at[0], detail: [at[0].detail, `Also burned ${before.join(', ')}`].filter(Boolean).join(' · ') } : at[0];
}

async function fetchNifcWildfires(g, signal) {
  const bbox = frameBbox(g.frame, 0.004);
  const env = bbox.map(v => v.toFixed(5)).join(',');
  const q = `${NIFC_WF}?geometry=${env}&geometryType=esriGeometryEnvelope&inSR=4326&outSR=4326&spatialRel=esriSpatialRelIntersects&outFields=INCIDENT,FIRE_YEAR,GIS_ACRES,AGENCY&returnGeometry=true&maxAllowableOffset=0.0002&geometryPrecision=5&resultRecordCount=1000&f=json`;
  const r = await fetch(q, { signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(14000)]) : AbortSignal.timeout(14000) });
  if (!r.ok) throw new Error(`NIFC Wildfire ${r.status}`);
  const j = await r.json();
  if (j.error) throw new Error(j.error.message || 'NIFC query error');
  const features = [];
  for (const feat of (j.features || [])) {
    const rawRings = feat.geometry?.rings; if (!rawRings?.length) continue;
    const a = feat.attributes || {};
    const rings = [];
    let bx0 = Infinity, by0 = Infinity, bx1 = -Infinity, by1 = -Infinity;
    for (const ring of rawRings) {
      const utm = [];
      for (const [lon, lat] of ring) {
        const [e, n] = toUTM(g.zone, lon, lat);
        if (!Number.isFinite(e) || !Number.isFinite(n)) continue;
        if (e < bx0) bx0 = e; if (e > bx1) bx1 = e;
        if (n < by0) by0 = n; if (n > by1) by1 = n;
        utm.push([e, n]);
      }
      if (utm.length >= 3) rings.push(utm);
    }
    if (!rings.length) continue;
    const year = +(a.FIRE_YEAR || 0);
    const ha = Math.round(+(a.GIS_ACRES || 0) * 0.404686);
    const rgb = year >= 2015 ? [224, 82, 44] : year >= 2000 ? [217, 146, 52] : [168, 132, 76];
    const name = a.INCIDENT ? `${a.INCIDENT}${year ? ` (${year})` : ''}` : year ? `${year} Wildfire` : 'Historical wildfire';
    const detail = [ha > 0 && `${ha.toLocaleString()} ha`, a.AGENCY, 'NIFC Fire History'].filter(Boolean).join(' · ');
    features.push({ rings, bx0, by0, bx1, by1, year, name, detail, rgb });
  }
  features.sort((a, b) => a.year - b.year);
  const years = [...new Set(features.map(f => f.year).filter(Boolean))].sort((a, b) => b - a);
  return { source: 'NIFC US Wildfire History', features, years, empty: features.length === 0, reason: features.length === 0 ? 'No recorded US wildfire burn scars in this frame (NIFC)' : '' };
}

export async function fetchWildfires(g, { signal } = {}) {
  if (!inWildfires(g.frame)) return { features: [], years: [], empty: true, reason: 'Outside wildfire history coverage (Canada & US)' };
  if (!nearCanada(g.frame)) return fetchNifcWildfires(g, signal);
  const epsg = utmEpsg(g.zone), W = g.nx * g.cell, H = g.ny * g.cell;
  const env = `${g.x0},${g.y0 - H},${g.x0 + W},${g.y0}`;
  const q = `${WF_HIST}?geometry=${env}&geometryType=esriGeometryEnvelope&inSR=${epsg}&outSR=${epsg}&spatialRel=esriSpatialRelIntersects&outFields=YEAR,FIRE_YEAR,NFIREID,FIRECAUS,POLY_HA,ADJ_HA,ADMIN_NAME&returnGeometry=true&maxAllowableOffset=15&geometryPrecision=1&resultRecordCount=1000&f=json`;
  const r = await fetch(q, { signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(14000)]) : AbortSignal.timeout(14000) });
  if (!r.ok) throw new Error(`Wildfire ${r.status}`);
  const j = await r.json();
  if (j.error) throw new Error(j.error.message || 'Wildfire query error');
  const features = [];
  for (const feat of (j.features || [])) {
    const rings = feat.geometry?.rings; if (!rings?.length) continue;
    const a = feat.attributes || {};
    let bx0 = Infinity, by0 = Infinity, bx1 = -Infinity, by1 = -Infinity;
    for (const ring of rings) for (const [x, y] of ring) {
      if (x < bx0) bx0 = x; if (x > bx1) bx1 = x;
      if (y < by0) by0 = y; if (y > by1) by1 = y;
    }
    const year = +(a.YEAR || a.FIRE_YEAR || 0);
    const ha = Math.round(+(a.ADJ_HA || a.POLY_HA || 0));
    const rgb = year >= 2015 ? [224, 82, 44] : year >= 2000 ? [217, 146, 52] : [168, 132, 76];
    const cause = a.FIRECAUS && a.FIRECAUS !== 'U' ? ({ L: 'Lightning', H: 'Human', P: 'Prescribed' }[a.FIRECAUS] || a.FIRECAUS) : '';
    const detail = [ha > 0 && `${ha.toLocaleString()} ha`, cause, a.ADMIN_NAME, 'NRCan NBAC'].filter(Boolean).join(' · ');
    features.push({ rings, bx0, by0, bx1, by1, year, name: year ? `${year} Wildfire` : 'Historical wildfire', detail, rgb });
  }
  features.sort((a, b) => a.year - b.year); // paint older first so newest burn sits on top
  const years = [...new Set(features.map(f => f.year).filter(Boolean))].sort((a, b) => b - a);
  if (!features.length && inUS(g.frame) && (g.frame.lat < 49.5 || g.frame.lon < -140.5)) return fetchNifcWildfires(g, signal);
  return { features, years, empty: features.length === 0, reason: features.length === 0 ? 'No recorded wildfire burn scars in this frame' : '' };
}

export function paintWildfires(g, hsCanvas, wf, { opacity = 0.58 } = {}) {
  const scale = Math.min(1, 512 / Math.max(g.nx, g.ny));
  const cw = Math.max(2, Math.round(g.nx * scale)), ch = Math.max(2, Math.round(g.ny * scale));
  const cv = document.createElement('canvas'); cv.width = cw; cv.height = ch;
  const ctx = cv.getContext('2d');
  ctx.drawImage(hsCanvas, 0, 0, cw, ch);
  if (!wf || wf.empty) return cv;
  const ov = document.createElement('canvas'); ov.width = cw; ov.height = ch;
  const oc = ov.getContext('2d');
  const W = g.nx * g.cell, H = g.ny * g.cell, sx = cw / W, sy = ch / H;
  for (const f of wf.features) {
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
    oc.strokeStyle = 'rgba(40,14,10,0.6)';
    oc.lineWidth = 1.2;
    oc.stroke();
  }
  ctx.save();
  ctx.globalAlpha = opacity;
  ctx.drawImage(ov, 0, 0);
  ctx.restore();
  return cv;
}
