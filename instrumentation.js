// Geohazards Instrumentation & Subsurface Wells (all 200, CORS *):
// - ECCC Water Survey of Canada Hydrometric Gauges (live water level & discharge via GeoMet OGC API)
// - ECCC Climate & Weather Stations (GeoMet OGC API)
// - Groundwater Observation Wells / Piezometers (BC PGOWN Active Wells + AGS Alberta Hydraulic Head)
// - AER ST37 Alberta Well Licences + AGS Oil Sands Core Boreholes
import * as THREE from 'three';
import { toUTM, frameRing, nearCanada } from './terrain-core.js?v=5.51.2';
import { inAlberta } from './geology.js?v=5.51.2';
import { gather, json } from './geohazards.js?v=5.51.2';

const HYDRO_STN = 'https://api.weather.gc.ca/collections/hydrometric-stations/items';
const HYDRO_RT  = 'https://api.weather.gc.ca/collections/hydrometric-realtime/items';
const CLIM_STN  = 'https://api.weather.gc.ca/collections/climate-stations/items';
const BC_PGOWN  = 'https://services6.arcgis.com/ubm4tcTYICKBpist/arcgis/rest/services/Groundwater_Observation_Well_Data_Active_Wells_View/FeatureServer/0/query';
const AGS_HH    = 'https://services2.arcgis.com/jQV6VMr2Loovu7GU/arcgis/rest/services/CR_HH_NEW/FeatureServer/0/query';
const AGS_ST37  = 'https://services2.arcgis.com/jQV6VMr2Loovu7GU/arcgis/rest/services/AB_Well_Licence_WebM/FeatureServer/0/query';
const AGS_OSW   = 'https://services2.arcgis.com/jQV6VMr2Loovu7GU/arcgis/rest/services/Oil_Sands_Wells/FeatureServer/0/query';
const USGS_LOC  = 'https://api.waterdata.usgs.gov/ogcapi/v0/collections/monitoring-locations/items';
const USGS_RT   = 'https://api.waterdata.usgs.gov/ogcapi/v0/collections/latest-continuous/items';
const NOAA_STN  = 'https://api.tidesandcurrents.noaa.gov/mdapi/prod/webapi/stations.json?type=waterlevels';
const UK_EA_STN = 'https://environment.data.gov.uk/flood-monitoring/id/stations';

const inBC = f => !!f && f.lat >= 48.2 && f.lat <= 60.1 && f.lon >= -139.1 && f.lon <= -114.0;
export const inUS = f => !!f && f.lat >= 18 && f.lat <= 72 && f.lon >= -179 && f.lon <= -65;
export const inUK = f => !!f && f.lat >= 49.8 && f.lat <= 56.0 && f.lon >= -6.5 && f.lon <= 2.1;

let noaaP = null;
const loadNoaaStations = () => (noaaP ??= fetch(NOAA_STN, { signal: AbortSignal.timeout(12000) })
  .then(r => { if (!r.ok) throw new Error(`NOAA ${r.status}`); return r.json(); })
  .then(j => j?.stations || [])
  .catch(err => { noaaP = null; throw err; }));

// Format a USGS OGC latest-continuous reading into metric units (ft³/s -> m³/s, ft -> m).
export function fmtUsgsReading(param, val) {
  const num = parseFloat(val);
  if (!Number.isFinite(num)) return '';
  if (param === '00060') return `Flow ${(num * 0.0283168).toFixed(1)} m³/s`;
  if (param === '00065') return `Stage ${(num * 0.3048).toFixed(2)} m`;
  if (param === '72019') return `Depth to water ${(num * 0.3048).toFixed(2)} m`;
  return '';
}

function frameBbox(f, padDeg = 0.004) {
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
  if (g.frame.shape === 'circle' && x * x + z * z > (g.frame.width / 2) ** 2) return false;
  return true;
}

// ---------- Monitoring Stations (Hydrometric + Climate + Groundwater Piezometers) ----------
export async function fetchStations(g, { signal } = {}) {
  const f = g.frame;
  const ca = nearCanada(f), us = inUS(f) && (!ca || f.lat < 49.5 || f.lon < -140.5), uk = inUK(f);
  if (!ca && !us && !uk) return Object.assign([], { failed: [] });
  const bbox = frameBbox(f, 0.004);
  const bboxStr = bbox.map(v => v.toFixed(5)).join(',');
  const sig = signal ? AbortSignal.any([signal, AbortSignal.timeout(12000)]) : AbortSignal.timeout(12000);

  const jobs = [];
  if (ca) jobs.push(
    // 1. ECCC Hydrometric Gauges (+ live water level/discharge via 1-shot parallel bbox query)
    ['stream gauges', Promise.all([
      json(`${HYDRO_STN}?f=json&bbox=${bboxStr}&limit=200`, { signal: sig }),
      json(`${HYDRO_RT}?f=json&bbox=${bboxStr}&sortby=-DATETIME&limit=100`, { signal: sig }).catch(() => null),
    ]).then(async ([j, rtBulk]) => {
        const list = (j?.features || []).map(ft => {
          const [lon, lat] = ft.geometry?.coordinates || [];
          const p = ft.properties || {};
          if (!Number.isFinite(lon) || !Number.isFinite(lat)) return null;
          const [x, z] = toLocal(g, lon, lat);
          if (!insideModel(g, x, z)) return null;
          return {
            kind: 'hydro', x, z,
            id: p.STATION_NUMBER || p.IDENTIFIER || '',
            name: p.STATION_NAME || 'Hydrometric Gauge',
            active: p.STATUS_EN === 'Active',
            realtime: p.REAL_TIME === 1,
            datum: /assum/i.test(p.VERTICAL_DATUM || '') ? 'above the gauge\'s own datum' : p.VERTICAL_DATUM ? `above ${p.VERTICAL_DATUM}` : '',
            live: '',
          };
        }).filter(Boolean);
        // Index newest live reading per station from the parallel bbox response
        const rtById = new Map();
        for (const ft of (rtBulk?.features || [])) {
          const rp = ft?.properties;
          const id = rp?.STATION_NUMBER;
          if (id && !rtById.has(id)) rtById.set(id, rp);
        }
        const fmtLive = (s, rp) => {
          const bits = [];
          if (Number.isFinite(rp.LEVEL)) bits.push(`Level ${rp.LEVEL.toFixed(2)} m${s.datum ? ` ${s.datum}` : ''}`);
          if (Number.isFinite(rp.DISCHARGE)) bits.push(`Flow ${rp.DISCHARGE.toFixed(1)} m³/s`);
          if (rp.DATETIME_LST) bits.push(String(rp.DATETIME_LST).slice(0, 16).replace('T', ' ') + ' standard time');
          return bits.join(' · ');
        };
        const missing = [];
        for (const s of list) {
          if (!s.realtime || !s.id) continue;
          const rp = rtById.get(s.id);
          if (rp) s.live = fmtLive(s, rp);
          else if (missing.length < 10) missing.push(s);
        }
        // Only fall back to per-station lookup for real-time gauges not covered by the bulk bbox page
        if (missing.length) {
          await Promise.all(missing.map(s =>
            fetch(`${HYDRO_RT}?f=json&STATION_NUMBER=${encodeURIComponent(s.id)}&sortby=-DATETIME&limit=1`, { signal: sig })
              .then(r => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); })
              .then(rj => {
                const rp = rj?.features?.[0]?.properties;
                if (rp) s.live = fmtLive(s, rp);
              })
              .catch(() => { s.live = 'Live reading did not load'; })
          ));
        }
        return list.map(s => ({
          ...s,
          title: `${s.name} (${s.id})`,
          detail: [s.live, s.active ? (s.realtime ? 'Real-time gauge' : 'Active gauge') : 'Historical gauge', 'Water Survey of Canada (ECCC)'].filter(Boolean).join(' · '),
        }));
      })],

    // 2. ECCC Climate & Weather Stations
    ['climate stations', json(`${CLIM_STN}?f=json&bbox=${bboxStr}&limit=200`, { signal: sig })
      .then(j => (j?.features || []).map(ft => {
        const [lon, lat] = ft.geometry?.coordinates || [];
        const p = ft.properties || {};
        if (!Number.isFinite(lon) || !Number.isFinite(lat)) return null;
        const [x, z] = toLocal(g, lon, lat);
        if (!insideModel(g, x, z)) return null;
        const elev = parseFloat(p.ELEVATION), y0 = String(p.FIRST_DATE || '').slice(0, 4), y1 = String(p.LAST_DATE || '').slice(0, 4);
        return {
          kind: 'climate', x, z,
          title: p.STATION_NAME || 'Climate Station',
          detail: [p.CLIMATE_IDENTIFIER && `ID ${p.CLIMATE_IDENTIFIER}`, y0 && `Records ${y0} to ${y1 || 'now'}`, Number.isFinite(elev) && `${elev.toFixed(0)} m elev`, 'ECCC Climate Station'].filter(Boolean).join(' · '),
        };
      }).filter(Boolean))]
  );

  // 3a. BC PGOWN Groundwater Observation Wells (Piezometers)
  if (inBC(f)) {
    jobs.push(['BC observation wells',
      json(`${BC_PGOWN}?geometry=${bboxStr}&geometryType=esriGeometryEnvelope&inSR=4326&outSR=4326&spatialRel=esriSpatialRelIntersects&outFields=name,label,aquifertype,status,welltagno,datasource&returnGeometry=true&geometryPrecision=5&resultRecordCount=500&f=json`, { signal: sig })
        .then(j => (j?.features || []).map(ft => {
          const pt = ft.geometry, a = ft.attributes || {};
          if (!pt || !Number.isFinite(pt.x) || !Number.isFinite(pt.y)) return null;
          const [x, z] = toLocal(g, pt.x, pt.y);
          return insideModel(g, x, z) ? {
            kind: 'piezo', x, z,
            title: a.name || a.label || 'Groundwater Observation Well',
            detail: [a.label, a.aquifertype, a.welltagno && `WTN ${a.welltagno}`, a.status, 'BC PGOWN'].filter(Boolean).join(' · '),
          } : null;
        }).filter(Boolean))
    ]);
  }

  // 3b. Alberta AGS Groundwater Observation Wells & Hydraulic Head (DIG 2018-0005)
  if (inAlberta(f)) {
    jobs.push(['AGS groundwater wells',
      json(`${AGS_HH}?geometry=${bboxStr}&geometryType=esriGeometryEnvelope&inSR=4326&outSR=4326&spatialRel=esriSpatialRelIntersects&outFields=WellLoc_ID,SWL_m,HydrHead_m,Data_Type&returnGeometry=true&geometryPrecision=5&resultRecordCount=1000&f=json`, { signal: sig })
        .then(j => (j?.features || []).map(ft => {
          const pt = ft.geometry, a = ft.attributes || {};
          if (!pt || !Number.isFinite(pt.x) || !Number.isFinite(pt.y)) return null;
          const [x, z] = toLocal(g, pt.x, pt.y);
          return insideModel(g, x, z) ? {
            kind: 'piezo', x, z,
            title: a.WellLoc_ID || 'Groundwater Observation Well',
            detail: [
              Number.isFinite(a.SWL_m) && `SWL ${a.SWL_m.toFixed(1)} m`,
              Number.isFinite(a.HydrHead_m) && `Head ${a.HydrHead_m.toFixed(1)} m`,
              a.Data_Type, 'AGS Groundwater (DIG 2018-0005)',
            ].filter(Boolean).join(' · '),
          } : null;
        }).filter(Boolean))
    ]);
  }

  // 4. US USGS Water Data OGC API (real-time stream gauges & groundwater wells) + NOAA CO-OPS water levels
  if (us) {
    jobs.push(['USGS gauges & wells', Promise.all([
      json(`${USGS_LOC}?f=json&bbox=${bboxStr}&limit=200`, { signal: sig }),
      json(`${USGS_RT}?f=json&bbox=${bboxStr}&limit=200`, { signal: sig }).catch(() => null),
    ]).then(([loc, rt]) => {
      const liveById = new Map();
      for (const ft of (rt?.features || [])) {
        const p = ft?.properties;
        const id = p?.monitoring_location_id;
        const txt = fmtUsgsReading(p?.parameter_code, p?.value);
        if (!id || !txt) continue;
        const cur = liveById.get(id) || [];
        if (!cur.some(s => s.startsWith(txt.split(' ')[0]))) cur.push(txt);
        liveById.set(id, cur);
      }
      return (loc?.features || []).map(ft => {
        const [lon, lat] = ft.geometry?.coordinates || [];
        const p = ft.properties || {};
        if (!Number.isFinite(lon) || !Number.isFinite(lat)) return null;
        const stc = String(p.site_type_code || '');
        const isGw = stc.startsWith('GW'), isSw = stc.startsWith('ST') || stc.startsWith('LK') || stc.startsWith('ES') || stc.startsWith('OC');
        if (!isGw && !isSw) return null;
        const [x, z] = toLocal(g, lon, lat);
        if (!insideModel(g, x, z)) return null;
        const id = p.id || `USGS-${p.monitoring_location_number || ''}`;
        const live = (liveById.get(id) || []).join(' · ');
        return {
          kind: isGw ? 'piezo' : 'hydro', x, z,
          title: `${p.monitoring_location_name || (isGw ? 'USGS Groundwater Well' : 'USGS Stream Gauge')} (${p.monitoring_location_number || id})`,
          detail: [live, isGw ? 'Groundwater well' : 'Stream / water gauge', 'USGS Water Data'].filter(Boolean).join(' · '),
        };
      }).filter(Boolean);
    })]);

    jobs.push(['NOAA water-level stations', loadNoaaStations().then(stns =>
      stns.map(s => {
        const lon = +s.lng, lat = +s.lat;
        if (!Number.isFinite(lon) || !Number.isFinite(lat)) return null;
        if (lon < bbox[0] || lon > bbox[2] || lat < bbox[1] || lat > bbox[3]) return null;
        const [x, z] = toLocal(g, lon, lat);
        if (!insideModel(g, x, z)) return null;
        return {
          kind: 'hydro', x, z,
          title: `${s.name || 'NOAA Water Level Station'} (${s.id})`,
          detail: [s.tidal ? 'Tidal water-level gauge' : s.greatlakes ? 'Great Lakes water-level gauge' : 'Water-level gauge', s.state, 'NOAA CO-OPS'].filter(Boolean).join(' · '),
        };
      }).filter(Boolean)
    )]);
  }

  // 5. England UK Environment Agency Flood Monitoring API (river & tidal gauges)
  if (uk) {
    const distKm = Math.max(2, Math.min(30, Math.ceil(Math.hypot(f.width, f.height) / 1000)));
    jobs.push(['UK EA gauges', json(`${UK_EA_STN}?lat=${f.lat.toFixed(5)}&long=${f.lon.toFixed(5)}&dist=${distKm}&_limit=100`, { signal: sig })
      .then(j => (j?.items || []).map(s => {
        const lon = +s.long, lat = +s.lat;
        if (!Number.isFinite(lon) || !Number.isFinite(lat)) return null;
        const [x, z] = toLocal(g, lon, lat);
        if (!insideModel(g, x, z)) return null;
        const ms = Array.isArray(s.measures) ? s.measures : s.measures ? [s.measures] : [];
        const params = [...new Set(ms.map(m => m.parameterName).filter(Boolean))].slice(0, 3).join(', ');
        return {
          kind: 'hydro', x, z,
          title: `${s.label || 'River Gauge'}${s.stationReference ? ` (${s.stationReference})` : ''}`,
          detail: [s.riverName, params, s.catchmentName, 'UK Environment Agency'].filter(Boolean).join(' · '),
        };
      }).filter(Boolean))
    ]);
  }

  const { got, failed } = await gather(jobs, signal);
  return Object.assign(separateStations(got.flat()), { failed });
}

// Gently separate co-located monitoring stations (e.g. a stream gauge and climate station at the same coordinate)
// by minSep metres so their 3D models never clip into each other.
export function separateStations(list, minSep = 7) {
  const out = list.map(s => ({ ...s }));
  for (let i = 0; i < out.length; i++) {
    for (let j = i + 1; j < out.length; j++) {
      const dx = out[j].x - out[i].x, dz = out[j].z - out[i].z;
      const d = Math.hypot(dx, dz);
      if (d < minSep) {
        const ang = d > 1e-4 ? Math.atan2(dz, dx) : (j * 2.39996); // golden angle if identical
        const push = (minSep - d) * 0.5 + 0.2;
        out[i].x -= Math.cos(ang) * push; out[i].z -= Math.sin(ang) * push;
        out[j].x += Math.cos(ang) * push; out[j].z += Math.sin(ang) * push;
      }
    }
  }
  return out;
}

export function buildStationGroup(stations, groundAt, ex, span) {
  const grp = new THREE.Group();
  const pickTargets = [];
  if (!stations?.length) { grp.userData.pickTargets = pickTargets; return grp; }
  const s = Math.max(1.0, Math.min(2.6, span / 1400));

  // Shared materials & geometries
  const mats = {
    steel:   new THREE.MeshStandardMaterial({ color: 0xcfd6dc, roughness: 0.45, metalness: 0.35 }),
    white:   new THREE.MeshStandardMaterial({ color: 0xedf2f5, roughness: 0.5, metalness: 0.05 }),
    roof:    new THREE.MeshStandardMaterial({ color: 0x3b4854, roughness: 0.6, metalness: 0.2 }),
    door:    new THREE.MeshStandardMaterial({ color: 0x52606d, roughness: 0.55, metalness: 0.3 }),
    solar:   new THREE.MeshStandardMaterial({ color: 0x1d3b5c, roughness: 0.25, metalness: 0.55 }),
    teal:    new THREE.MeshStandardMaterial({ color: 0x4fd1c5, roughness: 0.3, metalness: 0.15 }),
    amber:   new THREE.MeshStandardMaterial({ color: 0xe6a83a, roughness: 0.35, metalness: 0.15 }),
    yellow:  new THREE.MeshStandardMaterial({ color: 0xe5b82e, roughness: 0.42, metalness: 0.2 }),
    blue:    new THREE.MeshStandardMaterial({ color: 0x3b92d6, roughness: 0.4, metalness: 0.2 }),
    pad:     new THREE.MeshStandardMaterial({ color: 0x9aa2a8, roughness: 0.85, metalness: 0.05 }),
  };

  // 1. Hydrometric gauge house: corrugated hut + pitched gable roof + door + intake pipe + Yagi mast + staff gauge
  const gHouse  = new THREE.BoxGeometry(3.2 * s, 2.8 * s, 2.6 * s);
  const gRoof   = new THREE.CylinderGeometry(1.9 * s, 1.9 * s, 3.6 * s, 3); // triangular prism gable roof
  gRoof.rotateZ(Math.PI / 2);
  gRoof.scale(1, 0.52, 0.96);
  const gDoor   = new THREE.BoxGeometry(0.95 * s, 2.0 * s, 0.14 * s);
  const gMast   = new THREE.CylinderGeometry(0.14 * s, 0.18 * s, 6.0 * s, 8);
  const gYagi   = new THREE.BoxGeometry(1.6 * s, 0.1 * s, 0.1 * s);
  const gSolar  = new THREE.BoxGeometry(1.9 * s, 0.12 * s, 1.25 * s);
  const gPipe   = new THREE.CylinderGeometry(0.26 * s, 0.26 * s, 4.8 * s, 10);
  const gStaff  = new THREE.BoxGeometry(0.22 * s, 2.4 * s, 0.08 * s);
  const gCap    = new THREE.SphereGeometry(0.45 * s, 10, 8);

  // 2. Climate station: 3-leg angled tripod + central mast + radiation shield + cross-arm + rain gauge
  const cLeg    = new THREE.CylinderGeometry(0.08 * s, 0.11 * s, 3.8 * s, 6);
  const cMast   = new THREE.CylinderGeometry(0.11 * s, 0.14 * s, 7.2 * s, 8);
  const cShield = new THREE.CylinderGeometry(0.44 * s, 0.44 * s, 0.95 * s, 12);
  const cArm    = new THREE.BoxGeometry(3.0 * s, 0.14 * s, 0.14 * s);
  const cCup    = new THREE.CylinderGeometry(0.32 * s, 0.32 * s, 0.55 * s, 10);
  const cRainP  = new THREE.CylinderGeometry(0.08 * s, 0.08 * s, 1.5 * s, 6);
  const cRain   = new THREE.CylinderGeometry(0.38 * s, 0.38 * s, 1.1 * s, 12);

  // 3. Piezometer: concrete pad + 4 yellow protective bollards + lockable blue monument casing
  const pPad    = new THREE.CylinderGeometry(2.0 * s, 2.2 * s, 0.45 * s, 8);
  const pBoll   = new THREE.CylinderGeometry(0.13 * s, 0.14 * s, 1.7 * s, 8);
  const pPipe   = new THREE.CylinderGeometry(0.34 * s, 0.38 * s, 3.6 * s, 10);
  const pCap    = new THREE.BoxGeometry(0.92 * s, 0.42 * s, 0.92 * s);

  for (const st of stations) {
    const y0 = groundAt(st.x, st.z);
    if (!Number.isFinite(y0)) continue;
    const y = y0 * ex;
    const meta = { kind: 'station', title: st.title, detail: st.detail };
    const node = new THREE.Group();
    node.position.set(st.x, y, st.z);

    if (st.kind === 'hydro') {
      const house  = new THREE.Mesh(gHouse, mats.steel); house.position.y = 1.4 * s; house.castShadow = true; house.userData = meta;
      const roof   = new THREE.Mesh(gRoof, mats.roof);   roof.position.y = 3.22 * s; roof.castShadow = true; roof.userData = meta;
      const door   = new THREE.Mesh(gDoor, mats.door);   door.position.set(0, 1.05 * s, 1.32 * s); door.userData = meta;
      const mast   = new THREE.Mesh(gMast, mats.steel);  mast.position.set(1.35 * s, 3.0 * s, -0.5 * s); mast.userData = meta;
      const yagi   = new THREE.Mesh(gYagi, mats.steel);  yagi.position.set(1.35 * s, 5.45 * s, -0.5 * s); yagi.userData = meta;
      const solar  = new THREE.Mesh(gSolar, mats.solar); solar.position.set(1.35 * s, 4.35 * s, 0.05 * s); solar.rotation.x = 0.58; solar.userData = meta;
      const pipe   = new THREE.Mesh(gPipe, mats.roof);   pipe.position.set(-1.9 * s, 0.65 * s, 0); pipe.rotation.z = 0.42; pipe.userData = meta;
      const staff  = new THREE.Mesh(gStaff, mats.white); staff.position.set(-2.6 * s, 1.2 * s, 0.7 * s); staff.userData = meta;
      const beacon = new THREE.Mesh(gCap, st.realtime ? mats.teal : mats.blue); beacon.position.set(1.35 * s, 6.15 * s, -0.5 * s); beacon.userData = meta;
      node.add(house, roof, door, mast, yagi, solar, pipe, staff, beacon);
      pickTargets.push(house, beacon);
    } else if (st.kind === 'climate') {
      // 3-leg splayed tripod meeting at y = 3.4 * s
      for (let k = 0; k < 3; k++) {
        const a = (k / 3) * Math.PI * 2;
        const leg = new THREE.Mesh(cLeg, mats.steel);
        leg.position.set(Math.cos(a) * 0.75 * s, 1.75 * s, Math.sin(a) * 0.75 * s);
        leg.rotation.z = Math.cos(a) * 0.36;
        leg.rotation.x = -Math.sin(a) * 0.36;
        leg.castShadow = true; leg.userData = meta;
        node.add(leg);
      }
      const mast   = new THREE.Mesh(cMast, mats.steel);   mast.position.y = 3.6 * s; mast.castShadow = true; mast.userData = meta;
      const shield = new THREE.Mesh(cShield, mats.white); shield.position.set(-0.65 * s, 4.7 * s, 0); shield.userData = meta;
      const arm    = new THREE.Mesh(cArm, mats.steel);    arm.position.y = 6.7 * s; arm.userData = meta;
      const solar  = new THREE.Mesh(gSolar, mats.solar);  solar.position.set(0, 3.85 * s, 0.7 * s); solar.rotation.x = 0.62; solar.userData = meta;
      const cup    = new THREE.Mesh(cCup, mats.amber);    cup.position.set(1.35 * s, 7.05 * s, 0); cup.userData = meta;
      const rPost  = new THREE.Mesh(cRainP, mats.steel);  rPost.position.set(2.0 * s, 0.75 * s, 0.5 * s); rPost.userData = meta;
      const rGauge = new THREE.Mesh(cRain, mats.white);   rGauge.position.set(2.0 * s, 1.9 * s, 0.5 * s); rGauge.userData = meta;
      node.add(mast, shield, arm, solar, cup, rPost, rGauge);
      pickTargets.push(mast, cup);
    } else {
      const pad  = new THREE.Mesh(pPad, mats.pad);    pad.position.y = 0.22 * s; pad.userData = meta;
      const pipe = new THREE.Mesh(pPipe, mats.blue);  pipe.position.y = 2.0 * s; pipe.castShadow = true; pipe.userData = meta;
      const cap  = new THREE.Mesh(pCap, mats.steel);  cap.position.y = 3.95 * s; cap.userData = meta;
      node.add(pad, pipe, cap);
      for (const [bx, bz] of [[1.15, 1.15], [-1.15, 1.15], [1.15, -1.15], [-1.15, -1.15]]) {
        const boll = new THREE.Mesh(pBoll, mats.yellow);
        boll.position.set(bx * s, 0.95 * s, bz * s);
        boll.castShadow = true; boll.userData = meta;
        node.add(boll);
      }
      pickTargets.push(pipe, cap);
    }
    grp.add(node);
  }
  if (!pickTargets.length) {
    for (const geo of [gHouse, gRoof, gDoor, gMast, gYagi, gSolar, gPipe, gStaff, gCap, cLeg, cMast, cShield, cArm, cCup, cRainP, cRain, pPad, pBoll, pPipe, pCap]) geo.dispose();
    for (const m of Object.values(mats)) m.dispose();
  }
  grp.userData.pickTargets = pickTargets;
  return grp;
}

// ---------- Alberta Subsurface Wells & Core Boreholes (AER ST37 + AGS Oil Sands Core) ----------
export function dedupeWells(list, dist = 25) {
  // Prefer AGS core-logged boreholes first so they keep core details while merging ST37 duplicates
  // (wells of the same list stand a few metres apart on a pad: those are different wells, and only an exact repeat goes).
  const core = [], out = [], seen = new Set();
  for (const w of list) if (w.hasCore && !core.some(o => Math.hypot(o.x - w.x, o.z - w.z) < 1)) core.push(w);
  for (const w of list) {
    if (w.hasCore) continue; const key = `${Math.round(w.x)},${Math.round(w.z)},${w.title},${w.category}`; if (seen.has(key)) continue; seen.add(key);
    const hit = core.find(o => Math.hypot(o.x - w.x, o.z - w.z) < dist); if (!hit) out.push(w); else if (!hit.category && w.category) hit.category = w.category;
  }
  return [...core, ...out];
}

export async function fetchWells(g, { signal } = {}) {
  const f = g.frame;
  if (!inAlberta(f)) return [];
  const bbox = frameBbox(f, 0.002);
  const env = bbox.map(v => v.toFixed(5)).join(',');
  const sig = signal ? AbortSignal.any([signal, AbortSignal.timeout(12000)]) : AbortSignal.timeout(12000);

  let more = false;                                                    // the server has more wells here than it hands over at once
  const { got: [st37, osw], failed } = await gather([
    ['AER well list', json(`${AGS_ST37}?geometry=${env}&geometryType=esriGeometryEnvelope&inSR=4326&outSR=4326&spatialRel=esriSpatialRelIntersects&outFields=Well_Category,Surface_Location,Well_Type&returnGeometry=true&geometryPrecision=5&resultRecordCount=2000&f=json`, { signal: sig })
      .then(j => {
        more = !!j.exceededTransferLimit;
        return (j?.features || []).map(ft => {
          const pt = ft.geometry, a = ft.attributes || {};
          if (!pt || !Number.isFinite(pt.x) || !Number.isFinite(pt.y)) return null;
          const [x, z] = toLocal(g, pt.x, pt.y);
          if (!insideModel(g, x, z)) return null;
          const cat = a.Well_Category || a.Well_Type || 'Well';
          return {
            x, z, hasCore: false, category: cat,
            title: a.Surface_Location ? `Well ${a.Surface_Location}` : 'Alberta Well',
            detail: [cat, 'AER ST37 Well Licence'].filter(Boolean).join(' · '),
          };
        }).filter(Boolean);
      })],

    ['AGS core holes', json(`${AGS_OSW}?geometry=${env}&geometryType=esriGeometryEnvelope&inSR=4326&outSR=4326&spatialRel=esriSpatialRelIntersects&outFields=Well_Name,UWI_Label,WellLic_No,KB_Elev_m,Grnd_Elev_m&returnGeometry=true&geometryPrecision=5&resultRecordCount=1000&f=json`, { signal: sig })
      .then(j => {
        return (j?.features || []).map(ft => {
          const pt = ft.geometry, a = ft.attributes || {};
          if (!pt || !Number.isFinite(pt.x) || !Number.isFinite(pt.y)) return null;
          const [x, z] = toLocal(g, pt.x, pt.y);
          if (!insideModel(g, x, z)) return null;
          return {
            x, z, hasCore: true, category: 'Core borehole',
            title: a.Well_Name || a.UWI_Label || 'AGS Core Borehole',
            detail: [
              a.UWI_Label,
              a.WellLic_No && `Lic ${a.WellLic_No}`,
              Number.isFinite(a.Grnd_Elev_m) && `Grnd ${a.Grnd_Elev_m} m`,
              Number.isFinite(a.KB_Elev_m) && `KB ${a.KB_Elev_m} m`,
              'AGS Core-Logged Borehole',
            ].filter(Boolean).join(' · '),
          };
        }).filter(Boolean);
      })],
  ], signal);

  // The ones nearest the middle are drawn. The note says how many there are.
  const all = dedupeWells([...osw, ...st37]).sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z));
  return Object.assign(all.slice(0, 350), { total: all.length, more, failed });
}

// ST37 calls a working well by what it makes: Oil, Gas, Crude Bitumen. Closed ones say so first (Suspended Oil, Abandoned Gas).
export function wellColor(w) {
  if (w.hasCore) return 0xe8a838; // amber-gold for core-logged boreholes
  const c = (w.category || '').toLowerCase();
  if (/abandon|reclaim|junk/.test(c)) return 0x8e99a2; // grey
  if (/suspend/.test(c)) return 0xd98a36; // amber
  if (/inject|water|dispos|observ/.test(c)) return 0x3b92d6; // blue
  if (/oil|gas|bitumen|active|flowing|pump|prod/.test(c)) return 0x45b87a; // green
  return 0x8e99a2; // grey where the list does not say
}

export function buildWellGroup(wells, groundAt, ex, span) {
  const grp = new THREE.Group();
  const pickTargets = [];
  if (!wells?.length) { grp.userData.pickTargets = pickTargets; return grp; }
  const s = Math.max(0.9, Math.min(2.2, span / 1500));

  // Shared geometries: pad, Christmas-tree spool + wing valves, core borehole monument, abandoned low cap
  const padGeo    = new THREE.CylinderGeometry(1.7 * s, 1.9 * s, 0.35 * s, 8);
  const spoolGeo  = new THREE.CylinderGeometry(0.42 * s, 0.58 * s, 3.2 * s, 8);
  const wingGeo   = new THREE.BoxGeometry(2.4 * s, 0.48 * s, 0.48 * s);
  const flangeGeo = new THREE.CylinderGeometry(0.76 * s, 0.76 * s, 0.24 * s, 10);
  const coreGeo   = new THREE.CylinderGeometry(0.32 * s, 0.38 * s, 3.8 * s, 8);
  const beaconGeo = new THREE.SphereGeometry(0.55 * s, 10, 8);
  const abanGeo   = new THREE.CylinderGeometry(0.62 * s, 0.72 * s, 1.15 * s, 8);

  const matCache = new Map();
  const matFor = hex => {
    let m = matCache.get(hex);
    if (!m) { m = new THREE.MeshStandardMaterial({ color: hex, roughness: 0.42, metalness: 0.32 }); matCache.set(hex, m); }
    return m;
  };
  const padMat = new THREE.MeshStandardMaterial({ color: 0x7c848a, roughness: 0.88, metalness: 0.05 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x2c353d, roughness: 0.48, metalness: 0.45 });

  for (const w of wells) {
    const y0 = groundAt(w.x, w.z);
    if (!Number.isFinite(y0)) continue;
    const y = y0 * ex;
    const meta = { kind: 'well', title: w.title, detail: w.detail };
    const mat = matFor(wellColor(w));
    const isAbandoned = !w.hasCore && /abandon|reclaim|junk/i.test(w.category || '');

    if (w.hasCore) {
      // AGS core-logged borehole: concrete collar + tall steel standpipe + amber-gold survey beacon
      const pad = new THREE.Mesh(padGeo, padMat); pad.position.set(w.x, y + 0.18 * s, w.z); pad.userData = meta;
      const pipe = new THREE.Mesh(coreGeo, darkMat); pipe.position.set(w.x, y + 2.0 * s, w.z); pipe.castShadow = true; pipe.userData = meta;
      const top = new THREE.Mesh(beaconGeo, mat); top.position.set(w.x, y + 4.15 * s, w.z); top.userData = meta;
      grp.add(pad, pipe, top);
      pickTargets.push(pipe, top);
    } else if (isAbandoned) {
      // Abandoned / reclaimed well: low-profile welded steel cap
      const cap = new THREE.Mesh(abanGeo, mat); cap.position.set(w.x, y + 0.58 * s, w.z); cap.castShadow = true; cap.userData = meta;
      grp.add(cap);
      pickTargets.push(cap);
    } else {
      // Active / suspended / injection well: flanged Christmas-tree wellhead with twin wing valves
      const pad = new THREE.Mesh(padGeo, padMat); pad.position.set(w.x, y + 0.18 * s, w.z); pad.userData = meta;
      const spool = new THREE.Mesh(spoolGeo, mat); spool.position.set(w.x, y + 1.75 * s, w.z); spool.castShadow = true; spool.userData = meta;
      const wing = new THREE.Mesh(wingGeo, darkMat); wing.position.set(w.x, y + 2.55 * s, w.z); wing.userData = meta;
      const flange = new THREE.Mesh(flangeGeo, darkMat); flange.position.set(w.x, y + 3.4 * s, w.z); flange.userData = meta;
      grp.add(pad, spool, wing, flange);
      pickTargets.push(spool, wing);
    }
  }
  if (!pickTargets.length) {
    for (const g of [padGeo, spoolGeo, wingGeo, flangeGeo, coreGeo, beaconGeo, abanGeo]) g.dispose();
    padMat.dispose(); darkMat.dispose();
  }
  grp.userData.pickTargets = pickTargets;
  return grp;
}
