// Geohazards & Water Infrastructure:
// - Permafrost Atlas of Canada (NRCan MapServer export in exact UTM)
// - Earthquakes (AGS Alberta Earthquakes in AB + USGS FDSNWS elsewhere) & AGS Major Bedrock Faults
// - Dams (NRCan Low-Head Hydro + Ontario Dam Inventory + OSM waterway=dam for Alberta/global)
import * as THREE from 'three';
import { toUTM, frameRing, nearCanada } from './terrain-core.js?v=5.28.0';
import { inAlberta } from './geology.js?v=5.28.0';

const PF_BASE = 'https://maps-cartes.services.geo.ca/server_serveur/rest/services/NRCan/permafrost_atlas_of_canada_en/MapServer/export';
const AGS_EQ  = 'https://services2.arcgis.com/jQV6VMr2Loovu7GU/arcgis/rest/services/Alberta_Earthquakes_view/FeatureServer/0/query';
const AGS_FLT = 'https://services2.arcgis.com/jQV6VMr2Loovu7GU/arcgis/rest/services/Major_bedrock_faults/FeatureServer/0/query';
const USGS_EQ = 'https://earthquake.usgs.gov/fdsnws/event/1/query';
const NRCAN_DAM = 'https://maps-cartes.services.geo.ca/server_serveur/rest/services/NRCan/Low_Head_Hydro_Database_en/MapServer/0/query';
const ON_DAM    = 'https://ws.lioservices.lrc.gov.on.ca/arcgis2/rest/services/LIO_OPEN_DATA/LIO_Open04/MapServer/0/query';
const OVERPASS  = 'https://overpass-api.de/api/interpreter';

export const PERMAFROST_LAYERS = {
  0: 'Permafrost thickness',
  1: 'Permafrost temperature',
  2: 'Large ground ice',
  3: 'Ice wedges',
  4: 'Pingo ice',
};

export const inPermafrost = f => !!f && nearCanada(f) && f.lat >= 50;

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

// ---------- Permafrost ----------
export async function fetchPermafrost(g, layerId = 0, { signal } = {}) {
  if (!inPermafrost(g.frame)) return { layerId, empty: true, reason: 'Outside Canada permafrost coverage' };
  const epsg = utmEpsg(g.zone);
  const W = g.nx * g.cell, H = g.ny * g.cell;
  const scale = Math.min(1, 512 / Math.max(g.nx, g.ny));
  const iw = Math.max(64, Math.round(g.nx * scale)), ih = Math.max(64, Math.round(g.ny * scale));
  const bbox = `${g.x0},${g.y0 - H},${g.x0 + W},${g.y0}`;
  const u = `${PF_BASE}?bbox=${bbox}&bboxSR=${epsg}&imageSR=${epsg}&size=${iw},${ih}&layers=show:${layerId}&format=png32&transparent=true&f=image`;
  const r = await fetch(u, { signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(14000)]) : AbortSignal.timeout(14000) });
  if (!r.ok || !/image\/png/i.test(r.headers.get('content-type') || '')) throw new Error(`Permafrost ${r.status}`);
  const blob = await r.blob();
  const image = blob.size > 350 && typeof createImageBitmap === 'function' ? await createImageBitmap(blob) : null;
  return {
    layerId,
    label: PERMAFROST_LAYERS[layerId] || 'Permafrost',
    image,
    empty: !image,
    reason: !image ? 'No mapped permafrost layer in this frame' : '',
  };
}

export function paintPermafrost(g, hsCanvas, pf, { opacity = 0.55 } = {}) {
  const scale = Math.min(1, 512 / Math.max(g.nx, g.ny));
  const cw = Math.max(2, Math.round(g.nx * scale)), ch = Math.max(2, Math.round(g.ny * scale));
  const cv = document.createElement('canvas'); cv.width = cw; cv.height = ch;
  const ctx = cv.getContext('2d');
  ctx.drawImage(hsCanvas, 0, 0, cw, ch);
  if (pf?.image) {
    ctx.save();
    ctx.globalAlpha = opacity;
    ctx.globalCompositeOperation = 'multiply';
    ctx.drawImage(pf.image, 0, 0, cw, ch);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = opacity * 0.45;
    ctx.drawImage(pf.image, 0, 0, cw, ch);
    ctx.restore();
  }
  return cv;
}

// ---------- Earthquakes & Faults ----------
export function quakeColor(mag) {
  if (mag >= 4.5) return 0xd93829;
  if (mag >= 3.0) return 0xe07b2a;
  if (mag >= 2.0) return 0xe8b83a;
  return 0x5cc8d7;
}

export async function fetchSeismic(g, { signal } = {}) {
  const f = g.frame;
  const bbox = frameBbox(f, 0.01);
  const env = bbox.map(v => v.toFixed(5)).join(',');
  const sig = signal ? AbortSignal.any([signal, AbortSignal.timeout(12000)]) : AbortSignal.timeout(12000);
  const ab = inAlberta(f);

  const eqPromise = ab
    ? fetch(`${AGS_EQ}?geometry=${env}&geometryType=esriGeometryEnvelope&inSR=4326&outSR=4326&spatialRel=esriSpatialRelIntersects&outFields=Datetime_MT,Latitude,Longitude,Depth_km,Earthquake_type,MLy,ML,M,Mw,Location&returnGeometry=false&resultRecordCount=300&f=json`, { signal: sig })
        .then(r => r.ok ? r.json() : null)
        .then(j => (j?.features || []).map(ft => {
          const a = ft.attributes || {};
          const mag = [a.Mw, a.M, a.ML, a.MLy].find(v => Number.isFinite(+v) && +v > 0);
          const [x, z] = toLocal(g, +a.Longitude, +a.Latitude);
          return {
            x, z, mag: mag != null ? +mag : 0,
            depth: Number.isFinite(+a.Depth_km) ? +a.Depth_km : null,
            date: String(a.Datetime_MT || '').slice(0, 10),
            type: a.Earthquake_type === 'SI' ? 'Suspected induced' : a.Earthquake_type || '',
            place: a.Location || '',
            src: 'AGS Alberta Earthquakes',
          };
        }).filter(q => Number.isFinite(q.x) && insideModel(g, q.x, q.z)))
        .catch(() => [])
    : fetch(`${USGS_EQ}?format=geojson&minlongitude=${bbox[0].toFixed(4)}&minlatitude=${bbox[1].toFixed(4)}&maxlongitude=${bbox[2].toFixed(4)}&maxlatitude=${bbox[3].toFixed(4)}&minmagnitude=1.5&limit=200`, { signal: sig })
        .then(r => r.ok ? r.json() : null)
        .then(j => (j?.features || []).map(ft => {
          const c = ft.geometry?.coordinates, p = ft.properties || {};
          if (!c || c.length < 2) return null;
          const [x, z] = toLocal(g, c[0], c[1]);
          return {
            x, z, mag: Number.isFinite(+p.mag) ? +p.mag : 0,
            depth: Number.isFinite(+c[2]) ? +c[2] : null,
            date: p.time ? new Date(p.time).toISOString().slice(0, 10) : '',
            type: p.type || '',
            place: p.place || '',
            src: 'USGS Earthquake Catalog',
          };
        }).filter(q => q && insideModel(g, q.x, q.z)))
        .catch(() => []);

  const fltPromise = ab
    ? fetch(`${AGS_FLT}?geometry=${env}&geometryType=esriGeometryEnvelope&inSR=4326&outSR=4326&spatialRel=esriSpatialRelIntersects&outFields=Type&returnGeometry=true&resultRecordCount=150&f=json`, { signal: sig })
        .then(r => r.ok ? r.json() : null)
        .then(j => (j?.features || []).flatMap(ft => {
          const type = ft.attributes?.Type || 'Major bedrock fault';
          return (ft.geometry?.paths || []).map(path => ({
            type,
            src: 'AGS Major Bedrock Faults',
            pts: path.map(([lon, lat]) => toLocal(g, lon, lat)).filter(([x, z]) => Number.isFinite(x) && Number.isFinite(z)),
          })).filter(p => p.pts.length >= 2);
        }))
        .catch(() => [])
    : Promise.resolve([]);

  const [quakes, faults] = await Promise.all([eqPromise, fltPromise]);
  return { quakes, faults };
}

export function buildSeismicGroup(seismic, groundAt, ex, span) {
  const grp = new THREE.Group();
  const pickTargets = [];
  const scale = Math.max(8, Math.min(36, span * 0.012));

  for (const q of seismic.quakes || []) {
    const y0 = groundAt(q.x, q.z);
    if (!Number.isFinite(y0)) continue;
    const r = scale * (0.45 + Math.max(0, q.mag) * 0.24);
    const mat = new THREE.MeshStandardMaterial({ color: quakeColor(q.mag), roughness: 0.4, metalness: 0.1 });
    const mesh = new THREE.Mesh(new THREE.OctahedronGeometry(r, 1), mat);
    mesh.position.set(q.x, y0 * ex + r * 1.15, q.z);
    mesh.userData = {
      kind: 'quake',
      title: `M ${q.mag.toFixed(1)} earthquake`,
      detail: [q.date, q.depth != null && `${q.depth.toFixed(1)} km depth`, q.type, q.place, q.src].filter(Boolean).join(' · '),
    };
    grp.add(mesh);
    pickTargets.push(mesh);
  }

  for (const flt of seismic.faults || []) {
    const verts = [];
    for (const [x, z] of flt.pts) {
      const y = groundAt(x, z);
      if (Number.isFinite(y)) verts.push(x, y * ex + 3.5, z);
    }
    if (verts.length < 6) continue;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    const line = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: 0xe84a3a }));
    line.userData = { kind: 'fault', title: flt.type, detail: flt.src };
    grp.add(line);
  }
  grp.userData.pickTargets = pickTargets;
  return grp;
}

// ---------- Dams ----------
export function dedupeDams(list, dist = 80) {
  const out = [];
  for (const d of list) {
    if (!out.some(o => Math.hypot(o.x - d.x, o.z - d.z) < dist)) out.push(d);
  }
  return out;
}

export async function fetchDams(g, { signal } = {}) {
  const f = g.frame;
  const bbox = frameBbox(f, 0.005);
  const env = bbox.map(v => v.toFixed(5)).join(',');
  const sig = signal ? AbortSignal.any([signal, AbortSignal.timeout(12000)]) : AbortSignal.timeout(12000);
  const inON = f.lat >= 41.6 && f.lat <= 56.9 && f.lon >= -95.2 && f.lon <= -74.3;

  const jobs = [];
  if (nearCanada(f)) {
    jobs.push(
      fetch(`${NRCAN_DAM}?geometry=${env}&geometryType=esriGeometryEnvelope&inSR=4326&outSR=4326&spatialRel=esriSpatialRelIntersects&outFields=*&returnGeometry=true&resultRecordCount=100&f=json`, { signal: sig })
        .then(r => r.ok ? r.json() : null)
        .then(j => (j?.features || []).map(ft => {
          const pt = ft.geometry, a = ft.attributes || {};
          if (!pt || !Number.isFinite(pt.x) || !Number.isFinite(pt.y)) return null;
          const [x, z] = toLocal(g, pt.x, pt.y);
          return insideModel(g, x, z) ? {
            x, z,
            name: a.Site_Name || a.Station_Name || a.Name || 'Hydro / Dam site',
            detail: [a.River_Name || a.Watercourse, a.Head_m && `${a.Head_m} m head`, a.Power_MW && `${a.Power_MW} MW`, 'NRCan Low-Head Hydro'].filter(Boolean).join(' · '),
          } : null;
        }).filter(Boolean))
        .catch(() => [])
    );
  }
  if (inON) {
    jobs.push(
      fetch(`${ON_DAM}?geometry=${env}&geometryType=esriGeometryEnvelope&inSR=4326&outSR=4326&spatialRel=esriSpatialRelIntersects&outFields=DAM_NAME,DAM_OWNERSHIP,GENERAL_COMMENTS&returnGeometry=true&resultRecordCount=100&f=json`, { signal: sig })
        .then(r => r.ok ? r.json() : null)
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
        .catch(() => [])
    );
  }
  // OSM waterway=dam covers Alberta (Oldman, Dickson, Brazeau, Ghost, Glenmore, etc.), BC, SK, and global sites.
  const q = `[out:json][timeout:10];(node["waterway"="dam"](${bbox[1].toFixed(5)},${bbox[0].toFixed(5)},${bbox[3].toFixed(5)},${bbox[2].toFixed(5)});way["waterway"="dam"](${bbox[1].toFixed(5)},${bbox[0].toFixed(5)},${bbox[3].toFixed(5)},${bbox[2].toFixed(5)}););out center tags;`;
  jobs.push(
    fetch(OVERPASS, { method: 'POST', body: 'data=' + encodeURIComponent(q), signal: sig })
      .then(r => r.ok ? r.json() : null)
      .then(j => (j?.elements || []).map(el => {
        const lon = el.lon ?? el.center?.lon, lat = el.lat ?? el.center?.lat;
        if (!Number.isFinite(lon) || !Number.isFinite(lat)) return null;
        const [x, z] = toLocal(g, lon, lat);
        const t = el.tags || {};
        return insideModel(g, x, z) ? {
          x, z,
          name: t.name || 'Dam',
          detail: [t.height && `${t.height} m high`, t.operator, t['dam:type'], 'OpenStreetMap'].filter(Boolean).join(' · '),
        } : null;
      }).filter(Boolean))
      .catch(() => [])
  );

  const res = await Promise.all(jobs);
  return dedupeDams(res.flat());
}

export function buildDamGroup(dams, groundAt, ex, span) {
  const grp = new THREE.Group();
  const pickTargets = [];
  const sz = Math.max(10, Math.min(34, span * 0.013));
  const mat = new THREE.MeshStandardMaterial({ color: 0x38b6d6, roughness: 0.35, metalness: 0.15 });
  for (const d of dams || []) {
    const y0 = groundAt(d.x, d.z);
    if (!Number.isFinite(y0)) continue;
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(sz * 1.3, sz * 0.85, sz * 0.55), mat);
    mesh.position.set(d.x, y0 * ex + sz * 0.55, d.z);
    mesh.castShadow = true;
    mesh.userData = { kind: 'dam', title: d.name, detail: d.detail };
    grp.add(mesh);
    pickTargets.push(mesh);
  }
  grp.userData.pickTargets = pickTargets;
  return grp;
}
