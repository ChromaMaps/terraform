// Canadian & Global Waterfalls (NRCan CGNDB Geonames API + OpenStreetMap waterway=waterfall)
// with sculpted 3D cascading water sheets, foam plunge pools, and mist clouds seated on 1 m lidar.
import * as THREE from 'three';
import { toUTM, frameRing, nearCanada } from './terrain-core.js?v=5.35.1';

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

// Procedural seamless vertical-streaked foam texture for animated rushing waterfall curtains.
function makeCascadeTexture() {
  if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas');
  cv.width = 64; cv.height = 128;
  const ctx = cv.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = '#6ecce8';
  ctx.fillRect(0, 0, 64, 128);
  // Layered translucent vertical whitewater streaks (tileable seamlessly along Y)
  let seed = 4219;
  const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  for (let i = 0; i < 48; i++) {
    const x = rand() * 64, y = rand() * 128, w = 1.5 + rand() * 4.5, h = 18 + rand() * 42;
    const a = 0.18 + rand() * 0.45;
    ctx.fillStyle = `rgba(240, 251, 255, ${a.toFixed(2)})`;
    ctx.fillRect(x, y, w, h);
    if (y + h > 128) ctx.fillRect(x, y - 128, w, h); // wrap vertically for seamless scroll
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 1.8);
  return tex;
}

// Build a curved parabolic waterfall veil (true gravity arc off the crest lip + organic cross-width ripples + vertex color gradient).
function buildParabolicCurtain(width, run, yTop, yBot, phase = 0) {
  const segU = 10, segV = 12;
  const drop = Math.max(4, yTop - yBot);
  const pos = [], uvs = [], cols = [], idx = [];
  for (let j = 0; j <= segV; j++) {
    const v = j / segV; // 0 = crest lip, 1 = plunge pool
    // Horizontal lip launch transitioning into steep gravity arc
    const xBase = run * Math.pow(v, 0.62);
    const yBase = yTop - drop * (0.18 * v + 0.82 * v * v);
    // Frothy bright white at crest & impact, vivid glacier-turquoise in mid-fall
    const foam = Math.max(Math.exp(-v * 7.5), Math.exp(-(1 - v) * 5.0));
    const r = 0.56 + 0.42 * foam, g = 0.85 + 0.14 * foam, b = 0.94 + 0.06 * foam;
    for (let i = 0; i <= segU; i++) {
      const u = i / segU; // 0..1 across width
      const z = (u - 0.5) * width * (1 + 0.14 * v); // slight fan-out as water falls
      // Organic rock-ledge waviness across the curtain
      const wave = (Math.sin(u * Math.PI * 3 + phase) * 0.55 + Math.cos(u * Math.PI * 5 - phase) * 0.3) * Math.sin(v * Math.PI);
      pos.push(xBase + wave * 1.1, yBase, z);
      uvs.push(u, v);
      cols.push(r, g, b);
    }
  }
  const stride = segU + 1;
  for (let j = 0; j < segV; j++) {
    for (let i = 0; i < segU; i++) {
      const a = j * stride + i, b = a + 1, c = a + stride, d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

// Build animated, sculpted 3D cascading waterfalls oriented down the steepest local 1 m lidar cliff drop.
export function buildWaterfallGroup(falls, groundAt, ex, span) {
  const grp = new THREE.Group();
  const pickTargets = [];
  if (!falls?.length) { grp.userData.pickTargets = pickTargets; return grp; }

  const flowTex = makeCascadeTexture();
  const mats = {
    curtain: new THREE.MeshStandardMaterial({
      color: 0xffffff, vertexColors: true, map: flowTex,
      roughness: 0.22, metalness: 0.08, transparent: true, opacity: 0.88, side: THREE.DoubleSide,
    }),
    plume: new THREE.MeshStandardMaterial({
      color: 0xf0fbff, map: flowTex,
      roughness: 0.35, metalness: 0.02, transparent: true, opacity: 0.72, side: THREE.DoubleSide,
    }),
    pool: new THREE.MeshStandardMaterial({
      color: 0xdff5fc, roughness: 0.3, metalness: 0.08, transparent: true, opacity: 0.84,
    }),
    ripple: new THREE.MeshBasicMaterial({
      color: 0xffffff, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false,
    }),
    mist: new THREE.MeshStandardMaterial({
      color: 0xecf7fb, roughness: 0.92, metalness: 0.0, transparent: true, opacity: 0.34, depthWrite: false,
    }),
  };

  const mistGeo = new THREE.SphereGeometry(1, 10, 8);
  const poolGeo = new THREE.CylinderGeometry(1, 1.18, 0.45, 20);
  const rippleGeo = new THREE.RingGeometry(0.85, 1.05, 24);
  rippleGeo.rotateX(-Math.PI / 2);

  const animPuffs = [];
  const animRipples = [];

  for (let wi = 0; wi < falls.length; wi++) {
    const wf = falls[wi];
    const y0 = groundAt(wf.x, wf.z);
    if (!Number.isFinite(y0)) continue;

    // Sample 16 directions at 16 m & 32 m to detect downstream cliff direction and local drop height
    let bestAng = 0, lowY = y0;
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const c = Math.cos(a), s = Math.sin(a);
      const y1 = groundAt(wf.x + c * 16, wf.z + s * 16);
      const y2 = groundAt(wf.x + c * 32, wf.z + s * 32);
      const yMin = Math.min(Number.isFinite(y1) ? y1 : y0, Number.isFinite(y2) ? y2 : y0);
      if (yMin < lowY) { lowY = yMin; bestAng = a; }
    }

    const dnx = Math.cos(bestAng), dnz = Math.sin(bestAng);
    const lidarDrop = Math.max(0, y0 - lowY);
    const dropM = wf.height || Math.max(6, Math.min(65, lidarDrop > 2.5 ? lidarDrop : 11));
    const dropY = dropM * ex;
    const width = Math.max(8, Math.min(32, dropM * 0.68 + span * 0.004));
    const run = Math.max(6, Math.min(24, dropM * 0.42));

    const yTop = y0 * ex + 0.9;
    const yBot = Math.min(lowY * ex, yTop - dropY) + 0.3;
    const actualDrop = Math.max(4, yTop - yBot);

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

    // 1. Primary parabolic curved waterfall curtain
    const mainGeo = buildParabolicCurtain(width, run, yTop, yBot, wi * 1.7);
    const main = new THREE.Mesh(mainGeo, mats.curtain);
    main.userData = meta;
    node.add(main);
    pickTargets.push(main);

    // 2. Layered secondary outer veil (slightly forward & narrower for 3D volumetric depth)
    const veilGeo = buildParabolicCurtain(width * 0.78, run * 1.12, yTop + 0.15, yBot + 0.4, wi * 1.7 + 2.1);
    const veil = new THREE.Mesh(veilGeo, mats.plume);
    veil.position.x = 0.65;
    veil.userData = meta;
    node.add(veil);

    // 3. Frothy plunge pool + expanding animated whitewater ripple ring
    const poolR = width * 0.68;
    const pool = new THREE.Mesh(poolGeo, mats.pool);
    pool.scale.set(poolR, 1, poolR * 1.18);
    pool.position.set(run + poolR * 0.28, yBot + 0.22, 0);
    pool.userData = meta;
    node.add(pool);
    pickTargets.push(pool);

    const rip = new THREE.Mesh(rippleGeo, mats.ripple);
    rip.position.set(run + poolR * 0.28, yBot + 0.55, 0);
    rip.scale.setScalar(poolR * 0.8);
    rip.userData = meta;
    node.add(rip);
    animRipples.push({ mesh: rip, baseR: poolR, phase: wi * 1.3 });

    // 4. Soft rising & pulsing mist cloud at the plunge base
    const puffs = [
      [run + 1.0, yBot + actualDrop * 0.12, -width * 0.30, width * 0.30, 0.0],
      [run + 2.2, yBot + actualDrop * 0.18, -width * 0.08, width * 0.38, 1.4],
      [run + 1.8, yBot + actualDrop * 0.16,  width * 0.16, width * 0.35, 2.8],
      [run + 0.9, yBot + actualDrop * 0.11,  width * 0.34, width * 0.26, 4.1],
    ];
    for (const [mx, my, mz, mr, ph] of puffs) {
      const puff = new THREE.Mesh(mistGeo, mats.mist);
      puff.scale.set(mr, mr * 0.72, mr);
      puff.position.set(mx, my, mz);
      puff.userData = meta;
      node.add(puff);
      animPuffs.push({ mesh: puff, baseY: my, baseR: mr, ampY: Math.max(0.8, actualDrop * 0.06), phase: ph + wi });
    }

    grp.add(node);
  }

  if (!pickTargets.length) {
    mistGeo.dispose(); poolGeo.dispose(); rippleGeo.dispose();
    flowTex?.dispose();
    for (const m of Object.values(mats)) m.dispose();
  }

  // Lightweight 60 fps flow + mist + ripple animation (< 0.05 ms/frame)
  let tAcc = 0;
  grp.userData.update = dt => {
    tAcc += dt;
    if (flowTex) flowTex.offset.y = (flowTex.offset.y + dt * 1.45) % 1;
    for (const p of animPuffs) {
      const cyc = (tAcc * 0.65 + p.phase) % (Math.PI * 2);
      const lift = (Math.sin(cyc) * 0.5 + 0.5);
      p.mesh.position.y = p.baseY + lift * p.ampY;
      const sc = p.baseR * (0.9 + 0.22 * lift);
      p.mesh.scale.set(sc, sc * 0.72, sc);
    }
    for (const r of animRipples) {
      const cyc = (tAcc * 0.55 + r.phase) % 1;
      const sc = r.baseR * (0.7 + cyc * 0.75);
      r.mesh.scale.set(sc, 1, sc * 1.15);
    }
  };
  grp.userData.pickTargets = pickTargets;
  return grp;
}
