// Geohazards Instrumentation & Subsurface Wells (all 200, CORS *):
// - ECCC Water Survey of Canada Hydrometric Gauges (live water level & discharge via GeoMet OGC API)
// - ECCC Climate & Weather Stations (GeoMet OGC API)
// - Groundwater Observation Wells / Piezometers (BC PGOWN Active Wells + AGS Alberta Hydraulic Head)
// - AER ST37 Alberta Well Licences + AGS Oil Sands Core Boreholes
import * as THREE from 'three';
import { toUTM, frameRing, nearCanada } from './terrain-core.js?v=5.33.1';
import { inAlberta } from './geology.js?v=5.33.1';

const HYDRO_STN = 'https://api.weather.gc.ca/collections/hydrometric-stations/items';
const HYDRO_RT  = 'https://api.weather.gc.ca/collections/hydrometric-realtime/items';
const CLIM_STN  = 'https://api.weather.gc.ca/collections/climate-stations/items';
const BC_PGOWN  = 'https://services6.arcgis.com/ubm4tcTYICKBpist/arcgis/rest/services/Groundwater_Observation_Well_Data_Active_Wells_View/FeatureServer/0/query';
const AGS_HH    = 'https://services2.arcgis.com/jQV6VMr2Loovu7GU/arcgis/rest/services/CR_HH_NEW/FeatureServer/0/query';
const AGS_ST37  = 'https://services2.arcgis.com/jQV6VMr2Loovu7GU/arcgis/rest/services/AB_Well_Licence_WebM/FeatureServer/0/query';
const AGS_OSW   = 'https://services2.arcgis.com/jQV6VMr2Loovu7GU/arcgis/rest/services/Oil_Sands_Wells/FeatureServer/0/query';

const inBC = f => !!f && f.lat >= 48.2 && f.lat <= 60.1 && f.lon >= -139.1 && f.lon <= -114.0;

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
  if (!nearCanada(f)) return [];
  const bbox = frameBbox(f, 0.004);
  const bboxStr = bbox.map(v => v.toFixed(5)).join(',');
  const sig = signal ? AbortSignal.any([signal, AbortSignal.timeout(12000)]) : AbortSignal.timeout(12000);

  const jobs = [
    // 1. ECCC Hydrometric Gauges (+ live water level/discharge for active real-time stations)
    fetch(`${HYDRO_STN}?f=json&bbox=${bboxStr}&limit=40`, { signal: sig })
      .then(r => r.ok ? r.json() : null)
      .then(async j => {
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
            live: '',
          };
        }).filter(Boolean);
        // Fetch latest live reading for up to 6 real-time gauges in frame
        const rtList = list.filter(s => s.realtime && s.id).slice(0, 6);
        await Promise.all(rtList.map(s =>
          fetch(`${HYDRO_RT}?f=json&STATION_NUMBER=${encodeURIComponent(s.id)}&sortby=-DATETIME&limit=1`, { signal: sig })
            .then(r => r.ok ? r.json() : null)
            .then(rj => {
              const rp = rj?.features?.[0]?.properties;
              if (!rp) return;
              const bits = [];
              if (Number.isFinite(rp.LEVEL)) bits.push(`Level ${rp.LEVEL.toFixed(2)} m`);
              if (Number.isFinite(rp.DISCHARGE)) bits.push(`Flow ${rp.DISCHARGE.toFixed(1)} m³/s`);
              if (rp.DATETIME_LST) bits.push(String(rp.DATETIME_LST).slice(0, 16).replace('T', ' '));
              s.live = bits.join(' · ');
            })
            .catch(() => {})
        ));
        return list.map(s => ({
          ...s,
          title: `${s.name} (${s.id})`,
          detail: [s.live, s.active ? (s.realtime ? 'Real-time gauge' : 'Active gauge') : 'Historical gauge', 'Water Survey of Canada (ECCC)'].filter(Boolean).join(' · '),
        }));
      })
      .catch(() => []),

    // 2. ECCC Climate & Weather Stations
    fetch(`${CLIM_STN}?f=json&bbox=${bboxStr}&limit=25`, { signal: sig })
      .then(r => r.ok ? r.json() : null)
      .then(j => (j?.features || []).map(ft => {
        const [lon, lat] = ft.geometry?.coordinates || [];
        const p = ft.properties || {};
        if (!Number.isFinite(lon) || !Number.isFinite(lat)) return null;
        const [x, z] = toLocal(g, lon, lat);
        if (!insideModel(g, x, z)) return null;
        const elev = parseFloat(p.ELEVATION);
        return {
          kind: 'climate', x, z,
          title: p.STATION_NAME || 'Climate Station',
          detail: [p.CLIMATE_IDENTIFIER && `ID ${p.CLIMATE_IDENTIFIER}`, Number.isFinite(elev) && `${elev.toFixed(0)} m elev`, 'ECCC Climate Station'].filter(Boolean).join(' · '),
        };
      }).filter(Boolean))
      .catch(() => []),
  ];

  // 3a. BC PGOWN Groundwater Observation Wells (Piezometers)
  if (inBC(f)) {
    jobs.push(
      fetch(`${BC_PGOWN}?geometry=${bboxStr}&geometryType=esriGeometryEnvelope&inSR=4326&outSR=4326&spatialRel=esriSpatialRelIntersects&outFields=name,label,aquifertype,status,welltagno,datasource&returnGeometry=true&resultRecordCount=60&f=json`, { signal: sig })
        .then(r => r.ok ? r.json() : null)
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
        .catch(() => [])
    );
  }

  // 3b. Alberta AGS Groundwater Observation Wells & Hydraulic Head (DIG 2018-0005)
  if (inAlberta(f)) {
    jobs.push(
      fetch(`${AGS_HH}?geometry=${bboxStr}&geometryType=esriGeometryEnvelope&inSR=4326&outSR=4326&spatialRel=esriSpatialRelIntersects&outFields=WellLoc_ID,SWL_m,HydrHead_m,Data_Type&returnGeometry=true&resultRecordCount=80&f=json`, { signal: sig })
        .then(r => r.ok ? r.json() : null)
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
        .catch(() => [])
    );
  }

  const res = await Promise.all(jobs);
  return separateStations(res.flat());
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
    steel:  new THREE.MeshStandardMaterial({ color: 0xcfd6dc, roughness: 0.45, metalness: 0.35 }),
    roof:   new THREE.MeshStandardMaterial({ color: 0x3b4854, roughness: 0.6, metalness: 0.2 }),
    solar:  new THREE.MeshStandardMaterial({ color: 0x1d3b5c, roughness: 0.25, metalness: 0.55 }),
    teal:   new THREE.MeshStandardMaterial({ color: 0x4fd1c5, roughness: 0.3, metalness: 0.15 }),
    amber:  new THREE.MeshStandardMaterial({ color: 0xe6a83a, roughness: 0.35, metalness: 0.15 }),
    blue:   new THREE.MeshStandardMaterial({ color: 0x3b92d6, roughness: 0.4, metalness: 0.2 }),
    pad:    new THREE.MeshStandardMaterial({ color: 0x9aa2a8, roughness: 0.85, metalness: 0.05 }),
  };

  // Hydrometric gauge house geometries
  const gHouse = new THREE.BoxGeometry(3.2 * s, 3.0 * s, 2.6 * s);
  const gRoof  = new THREE.BoxGeometry(3.6 * s, 0.45 * s, 3.0 * s);
  const gMast  = new THREE.CylinderGeometry(0.18 * s, 0.22 * s, 5.5 * s, 8);
  const gSolar = new THREE.BoxGeometry(1.8 * s, 0.14 * s, 1.2 * s);
  const gPipe  = new THREE.CylinderGeometry(0.32 * s, 0.32 * s, 4.5 * s, 10);
  const gCap   = new THREE.SphereGeometry(0.55 * s, 10, 8);

  // Climate station geometries
  const cTower = new THREE.CylinderGeometry(0.18 * s, 0.55 * s, 7.0 * s, 6);
  const cArm   = new THREE.BoxGeometry(2.8 * s, 0.18 * s, 0.18 * s);
  const cCup   = new THREE.CylinderGeometry(0.42 * s, 0.42 * s, 0.7 * s, 10);

  // Piezometer geometries
  const pPad   = new THREE.CylinderGeometry(1.6 * s, 1.8 * s, 0.5 * s, 10);
  const pPipe  = new THREE.CylinderGeometry(0.36 * s, 0.4 * s, 3.8 * s, 10);
  const pCap   = new THREE.CylinderGeometry(0.52 * s, 0.44 * s, 0.6 * s, 10);

  for (const st of stations) {
    const y0 = groundAt(st.x, st.z);
    if (!Number.isFinite(y0)) continue;
    const y = y0 * ex;
    const meta = { kind: 'station', title: st.title, detail: st.detail };
    const node = new THREE.Group();
    node.position.set(st.x, y, st.z);

    if (st.kind === 'hydro') {
      const house = new THREE.Mesh(gHouse, mats.steel); house.position.y = 1.5 * s; house.castShadow = true; house.userData = meta;
      const roof  = new THREE.Mesh(gRoof, mats.roof);   roof.position.y = 3.15 * s; roof.userData = meta;
      const mast  = new THREE.Mesh(gMast, mats.steel);  mast.position.set(1.2 * s, 2.75 * s, 0); mast.userData = meta;
      const solar = new THREE.Mesh(gSolar, mats.solar); solar.position.set(1.2 * s, 4.9 * s, 0.3 * s); solar.rotation.x = 0.55; solar.userData = meta;
      const pipe  = new THREE.Mesh(gPipe, mats.roof);   pipe.position.set(-1.3 * s, 0.6 * s, 0); pipe.userData = meta;
      const beacon = new THREE.Mesh(gCap, st.realtime ? mats.teal : mats.blue); beacon.position.set(1.2 * s, 5.7 * s, 0); beacon.userData = meta;
      node.add(house, roof, mast, solar, pipe, beacon);
      pickTargets.push(house, beacon);
    } else if (st.kind === 'climate') {
      const tower = new THREE.Mesh(cTower, mats.steel); tower.position.y = 3.5 * s; tower.castShadow = true; tower.userData = meta;
      const arm   = new THREE.Mesh(cArm, mats.steel);   arm.position.y = 6.3 * s; arm.userData = meta;
      const solar = new THREE.Mesh(gSolar, mats.solar); solar.position.set(0, 4.2 * s, 0.6 * s); solar.rotation.x = 0.6; solar.userData = meta;
      const cup   = new THREE.Mesh(cCup, mats.amber);   cup.position.set(1.25 * s, 6.7 * s, 0); cup.userData = meta;
      node.add(tower, arm, solar, cup);
      pickTargets.push(tower, cup);
    } else {
      const pad  = new THREE.Mesh(pPad, mats.pad);    pad.position.y = 0.25 * s; pad.userData = meta;
      const pipe = new THREE.Mesh(pPipe, mats.blue);  pipe.position.y = 2.1 * s; pipe.castShadow = true; pipe.userData = meta;
      const cap  = new THREE.Mesh(pCap, mats.steel);  cap.position.y = 4.15 * s; cap.userData = meta;
      node.add(pad, pipe, cap);
      pickTargets.push(pipe, cap);
    }
    grp.add(node);
  }
  if (!pickTargets.length) {
    for (const geo of [gHouse, gRoof, gMast, gSolar, gPipe, gCap, cTower, cArm, cCup, pPad, pPipe, pCap]) geo.dispose();
    for (const m of Object.values(mats)) m.dispose();
  }
  grp.userData.pickTargets = pickTargets;
  return grp;
}

// ---------- Alberta Subsurface Wells & Core Boreholes (AER ST37 + AGS Oil Sands Core) ----------
export function dedupeWells(list, dist = 25) {
  // Prefer AGS core-logged boreholes first so they keep core details while merging ST37 duplicates
  const sorted = [...list].sort((a, b) => (b.hasCore ? 1 : 0) - (a.hasCore ? 1 : 0));
  const out = [];
  for (const w of sorted) {
    const hit = out.find(o => Math.hypot(o.x - w.x, o.z - w.z) < dist);
    if (!hit) { out.push(w); continue; }
    if (!hit.category && w.category) hit.category = w.category;
  }
  return out;
}

export async function fetchWells(g, { signal } = {}) {
  const f = g.frame;
  if (!inAlberta(f)) return [];
  const bbox = frameBbox(f, 0.002);
  const env = bbox.map(v => v.toFixed(5)).join(',');
  const sig = signal ? AbortSignal.any([signal, AbortSignal.timeout(12000)]) : AbortSignal.timeout(12000);

  const [st37, osw] = await Promise.all([
    fetch(`${AGS_ST37}?geometry=${env}&geometryType=esriGeometryEnvelope&inSR=4326&outSR=4326&spatialRel=esriSpatialRelIntersects&outFields=Well_Category,Surface_Location,Well_Type&returnGeometry=true&resultRecordCount=300&f=json`, { signal: sig })
      .then(r => r.ok ? r.json() : null)
      .then(j => {
        if (j?.error) throw new Error(j.error.message || 'ST37 query error');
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
      })
      .catch(() => []),

    fetch(`${AGS_OSW}?geometry=${env}&geometryType=esriGeometryEnvelope&inSR=4326&outSR=4326&spatialRel=esriSpatialRelIntersects&outFields=Well_Name,UWI_Label,WellLic_No,KB_Elev_m,Grnd_Elev_m&returnGeometry=true&resultRecordCount=200&f=json`, { signal: sig })
      .then(r => r.ok ? r.json() : null)
      .then(j => {
        if (j?.error) throw new Error(j.error.message || 'AGS Core Wells query error');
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
      })
      .catch(() => []),
  ]);

  return dedupeWells([...osw, ...st37]).slice(0, 350);
}

export function wellColor(w) {
  if (w.hasCore) return 0xe8a838; // amber-gold for core-logged boreholes
  const c = (w.category || '').toLowerCase();
  if (/active|flowing|pump|prod/.test(c)) return 0x45b87a; // green
  if (/inject|water|dispos|observ/.test(c)) return 0x3b92d6; // blue
  if (/suspend/.test(c)) return 0xd98a36; // amber
  return 0x8e99a2; // grey for abandoned / reclaimed
}

export function buildWellGroup(wells, groundAt, ex, span) {
  const grp = new THREE.Group();
  const pickTargets = [];
  if (!wells?.length) { grp.userData.pickTargets = pickTargets; return grp; }
  const s = Math.max(0.9, Math.min(2.2, span / 1500));

  const collarGeo = new THREE.CylinderGeometry(0.55 * s, 0.72 * s, 3.2 * s, 8);
  const headGeo   = new THREE.BoxGeometry(1.5 * s, 0.85 * s, 1.5 * s);
  const matCache = new Map();
  const matFor = hex => {
    let m = matCache.get(hex);
    if (!m) { m = new THREE.MeshStandardMaterial({ color: hex, roughness: 0.45, metalness: 0.25 }); matCache.set(hex, m); }
    return m;
  };
  const capMat = new THREE.MeshStandardMaterial({ color: 0x2c353d, roughness: 0.5, metalness: 0.4 });

  for (const w of wells) {
    const y0 = groundAt(w.x, w.z);
    if (!Number.isFinite(y0)) continue;
    const y = y0 * ex;
    const meta = { kind: 'well', title: w.title, detail: w.detail };
    const col = new THREE.Mesh(collarGeo, matFor(wellColor(w)));
    col.position.set(w.x, y + 1.6 * s, w.z);
    col.castShadow = true;
    col.userData = meta;
    const head = new THREE.Mesh(headGeo, capMat);
    head.position.set(w.x, y + 3.45 * s, w.z);
    head.userData = meta;
    grp.add(col, head);
    pickTargets.push(col, head);
  }
  if (!pickTargets.length) { collarGeo.dispose(); headGeo.dispose(); capMat.dispose(); }
  grp.userData.pickTargets = pickTargets;
  return grp;
}
