// Canadian & Global Waterfalls (NRCan CGNDB Geonames API + OpenStreetMap waterway=waterfall)
// with sculpted 3D cascading water sheets, foam plunge pools, and mist clouds seated on 1 m lidar.
import * as THREE from 'three';
import { toUTM, frameRing, nearCanada } from './terrain-core.js?v=5.35.0';

const NRCAN_FALLS = 'https://geogratis.gc.ca/services/geoname/en/geonames.json';
const OVERPASS_URLS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
];

function frameBbox(f, padDeg = 0.005) {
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

export function dedupeWaterfalls(list, dist = 70) {
  // Prefer records with official NRCan name or mapped drop height first
  const score = w => (w.height ? 2 : 0) + (w.name && w.name !== 'Waterfall' ? 1 : 0);
  const sorted = [...list].sort((a, b) => score(b) - score(a));
  const out = [];
  for (const w of sorted) {
    const hit = out.find(o => Math.hypot(o.x - w.x, o.z - w.z) < dist);
    if (!hit) { out.push({ ...w }); continue; }
    if ((hit.name === 'Waterfall' || !hit.name) && w.name && w.name !== 'Waterfall') hit.name = w.name;
    if (!hit.height && w.height) hit.height = w.height;
    if (w.src && !hit.src.includes(w.src)) hit.src = `${hit.src} · ${w.src}`;
  }
  return out;
}

export async function fetchWaterfalls(g, { signal } = {}) {
  const f = g.frame;
  const bbox = frameBbox(f, 0.005);
  const sig = signal ? AbortSignal.any([signal, AbortSignal.timeout(12000)]) : AbortSignal.timeout(12000);
  const jobs = [];

  // 1. Official NRCan Canadian Geographical Names Database (all 13 provinces/territories, CORS *)
  if (nearCanada(f)) {
    const bstr = bbox.map(v => v.toFixed(5)).join(',');
    jobs.push(
      fetch(`${NRCAN_FALLS}?concise=FALL&bbox=${bstr}&num=100`, { signal: sig })
        .then(r => r.ok ? r.json() : null)
        .then(j => (j?.items || []).map(it => {
          const lon = +it.longitude, lat = +it.latitude;
          if (!Number.isFinite(lon) || !Number.isFinite(lat)) return null;
          const [x, z] = toLocal(g, lon, lat);
          if (!insideModel(g, x, z)) return null;
          return {
            x, z, height: 0,
            name: it.name || 'Waterfall',
            src: 'NRCan CGNDB',
          };
        }).filter(Boolean))
        .catch(() => [])
    );
  }

  // 2. OSM waterway=waterfall (adds drop height + local cascades across Canada & global)
  const q = `[out:json][timeout:10];(node["waterway"="waterfall"](${bbox[1].toFixed(5)},${bbox[0].toFixed(5)},${bbox[3].toFixed(5)},${bbox[2].toFixed(5)});way["waterway"="waterfall"](${bbox[1].toFixed(5)},${bbox[0].toFixed(5)},${bbox[3].toFixed(5)},${bbox[2].toFixed(5)}););out center tags;`;
  jobs.push((async () => {
    for (const ep of OVERPASS_URLS) {
      try {
        const r = await fetch(ep, {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'Accept': 'application/json' },
          body: 'data=' + encodeURIComponent(q),
          signal: sig,
        });
        if (!r.ok) continue;
        const j = await r.json();
        return (j?.elements || []).map(el => {
          const lon = el.lon ?? el.center?.lon, lat = el.lat ?? el.center?.lat;
          if (!Number.isFinite(lon) || !Number.isFinite(lat)) return null;
          const [x, z] = toLocal(g, lon, lat);
          if (!insideModel(g, x, z)) return null;
          const t = el.tags || {};
          const h = parseFloat(t.height);
          const height = Number.isFinite(h) && h >= 1 && h <= 600 ? h : 0;
          return {
            x, z, height,
            name: t.name || 'Waterfall',
            src: 'OpenStreetMap',
          };
        }).filter(Boolean);
      } catch (err) {
        if (err?.name === 'AbortError') return [];
      }
    }
    return [];
  })());

  const res = await Promise.all(jobs);
  return dedupeWaterfalls(res.flat());
}

// Build sculpted 3D cascading waterfalls oriented down the steepest local 1 m lidar cliff drop.
export function buildWaterfallGroup(falls, groundAt, ex, span) {
  const grp = new THREE.Group();
  const pickTargets = [];
  if (!falls?.length) { grp.userData.pickTargets = pickTargets; return grp; }

  const mats = {
    water: new THREE.MeshStandardMaterial({ color: 0x6fd0ea, roughness: 0.2, metalness: 0.12, transparent: true, opacity: 0.84 }),
    foam:  new THREE.MeshStandardMaterial({ color: 0xecf8fc, roughness: 0.45, metalness: 0.02, transparent: true, opacity: 0.90 }),
    mist:  new THREE.MeshStandardMaterial({ color: 0xe6f4f8, roughness: 0.9, metalness: 0.0, transparent: true, opacity: 0.42, depthWrite: false }),
  };

  const mistGeo = new THREE.SphereGeometry(1, 10, 8);
  const poolGeo = new THREE.CylinderGeometry(1, 1.15, 0.55, 16);

  for (const wf of falls) {
    const y0 = groundAt(wf.x, wf.z);
    if (!Number.isFinite(y0)) continue;

    // Sample 16 directions at 16 m & 32 m to detect downstream cliff direction and local drop height
    let bestAng = 0, lowY = y0, highY = y0;
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const c = Math.cos(a), s = Math.sin(a);
      const y1 = groundAt(wf.x + c * 16, wf.z + s * 16);
      const y2 = groundAt(wf.x + c * 32, wf.z + s * 32);
      const yMin = Math.min(Number.isFinite(y1) ? y1 : y0, Number.isFinite(y2) ? y2 : y0);
      const yMax = Math.max(Number.isFinite(y1) ? y1 : y0, Number.isFinite(y2) ? y2 : y0);
      if (yMin < lowY) { lowY = yMin; bestAng = a; }
      if (yMax > highY) highY = yMax;
    }

    const dnx = Math.cos(bestAng), dnz = Math.sin(bestAng);
    const lidarDrop = Math.max(0, y0 - lowY);
    const dropM = wf.height || Math.max(6, Math.min(60, lidarDrop > 2.5 ? lidarDrop : 10));
    const dropY = dropM * ex;
    const width = Math.max(7, Math.min(28, dropM * 0.65 + span * 0.004));
    const run = Math.max(6, Math.min(24, dropM * 0.45));

    const yTop = y0 * ex + 0.8;
    const yBot = Math.min(lowY * ex, yTop - dropY) + 0.3;
    const actualDrop = Math.max(4, yTop - yBot);
    const slopeLen = Math.hypot(run, actualDrop);
    const pitch = Math.atan2(run, actualDrop);

    const detail = [
      wf.height ? `${wf.height} m drop` : (lidarDrop >= 2.5 ? `~${Math.round(lidarDrop)} m lidar drop` : ''),
      wf.src,
    ].filter(Boolean).join(' · ');
    const meta = { kind: 'waterfall', title: wf.name, detail };

    const node = new THREE.Group();
    node.position.set(wf.x, 0, wf.z);
    // Right-handed basis (det = +1): local +X = downstream (dnx, dnz), +Y = up, +Z = X × Y
    const m4 = new THREE.Matrix4().makeBasis(
      new THREE.Vector3(dnx, 0, dnz),
      new THREE.Vector3(0, 1, 0),
      new THREE.Vector3(-dnz, 0, dnx)
    );
    node.quaternion.setFromRotationMatrix(m4);

    // Main cascading water curtain
    const sheetGeo = new THREE.BoxGeometry(1.1, slopeLen, width);
    const sheet = new THREE.Mesh(sheetGeo, mats.water);
    sheet.position.set(run * 0.5, (yTop + yBot) * 0.5, 0);
    sheet.rotation.z = pitch;
    sheet.userData = meta;
    node.add(sheet);
    pickTargets.push(sheet);

    // Layered whitewater foam ribbons slightly in front of main curtain
    const ribGeo = new THREE.BoxGeometry(0.55, slopeLen * 0.96, width * 0.22);
    for (const zOff of [-width * 0.26, 0, width * 0.26]) {
      const rib = new THREE.Mesh(ribGeo, mats.foam);
      rib.position.set(run * 0.5 + 0.55, (yTop + yBot) * 0.5, zOff);
      rib.rotation.z = pitch;
      rib.userData = meta;
      node.add(rib);
    }

    // Crest lip foam bar
    const lip = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.9, width * 1.04), mats.foam);
    lip.position.set(0.4, yTop, 0);
    lip.userData = meta;
    node.add(lip);

    // Frothy plunge pool at downstream base
    const poolR = width * 0.72;
    const pool = new THREE.Mesh(poolGeo, mats.foam);
    pool.scale.set(poolR, 1, poolR * 1.15);
    pool.position.set(run + poolR * 0.25, yBot + 0.25, 0);
    pool.userData = meta;
    node.add(pool);
    pickTargets.push(pool);

    // Soft rising mist puffs above plunge pool
    for (const [mx, my, mz, mr] of [
      [run + 1.2, yBot + actualDrop * 0.16, -width * 0.25, width * 0.34],
      [run + 2.4, yBot + actualDrop * 0.22,  0,            width * 0.42],
      [run + 1.2, yBot + actualDrop * 0.15,  width * 0.25, width * 0.32],
    ]) {
      const puff = new THREE.Mesh(mistGeo, mats.mist);
      puff.scale.set(mr, mr * 0.75, mr);
      puff.position.set(mx, my, mz);
      puff.userData = meta;
      node.add(puff);
    }

    grp.add(node);
  }

  if (!pickTargets.length) {
    mistGeo.dispose(); poolGeo.dispose();
    for (const m of Object.values(mats)) m.dispose();
  }
  grp.userData.pickTargets = pickTargets;
  return grp;
}
