import * as THREE from 'three';
import { signMesh } from './helpers.js?v=5.1.1';

// Layer A corporate crown signage registry.
// Each entry mounts crisp canvas wordmarks directly onto real OSM/Overture/lidar
// building facades in Realistic view without altering building geometry.
// `dx`/`dz`: horizontal offset (metres) from the tower centre; `y`: height above ground (metres).
export const CORPORATE_SIGNS = [
  {
    key: 'stantec',
    name: 'Stantec Tower',
    lon: -113.49616,
    lat: 53.54505,
    faces: [
      { dx: 0, dz: 18, y: 242, w: 30, h: 6.2, yaw: 0, text: 'STANTEC', color: '#ffffff', bg: '#e35205' },
      { dx: 0, dz: -18, y: 242, w: 30, h: 6.2, yaw: Math.PI, text: 'STANTEC', color: '#ffffff', bg: '#e35205' },
    ],
  },
  {
    key: 'jw_marriott',
    name: 'JW Marriott Edmonton',
    lon: -113.49695,
    lat: 53.54595,
    faces: [
      { dx: 0, dz: 17, y: 182, w: 28, h: 5.4, yaw: 0, text: 'JW MARRIOTT', color: '#f3e5c0', bg: '#1b2229', border: '#c7a252' },
      { dx: 0, dz: -17, y: 182, w: 28, h: 5.4, yaw: Math.PI, text: 'JW MARRIOTT', color: '#f3e5c0', bg: '#1b2229', border: '#c7a252' },
    ],
  },
  {
    key: 'epcor',
    name: 'EPCOR Tower',
    lon: -113.49790,
    lat: 53.54736,
    faces: [
      { dx: 0, dz: 20, y: 141, w: 26, h: 5.6, yaw: 0, text: 'EPCOR', color: '#ffffff', bg: '#00629b' },
      { dx: 0, dz: -20, y: 141, w: 26, h: 5.6, yaw: Math.PI, text: 'EPCOR', color: '#ffffff', bg: '#00629b' },
    ],
  },
  {
    key: 'manulife',
    name: 'Manulife Place',
    lon: -113.49370,
    lat: 53.54160,
    faces: [
      { dx: 0, dz: 19, y: 138, w: 28, h: 5.4, yaw: 0, text: 'MANULIFE', color: '#ffffff', bg: '#00a758' },
      { dx: 0, dz: -19, y: 138, w: 28, h: 5.4, yaw: Math.PI, text: 'MANULIFE', color: '#ffffff', bg: '#00a758' },
    ],
  },
  {
    key: 'bow',
    name: 'The Bow',
    lon: -114.06197,
    lat: 51.04786,
    faces: [
      { dx: 0, dz: 21, y: 224, w: 26, h: 5.6, yaw: 0, text: 'CENOVUS', color: '#ffffff', bg: '#c83e2b' },
      { dx: 0, dz: -21, y: 224, w: 26, h: 5.6, yaw: Math.PI, text: 'CENOVUS', color: '#ffffff', bg: '#c83e2b' },
    ],
  },
  {
    key: 'brook',
    name: 'Brookfield Place',
    lon: -114.06603,
    lat: 51.04718,
    faces: [
      { dx: 0, dz: 22, y: 236, w: 30, h: 5.8, yaw: 0, text: 'BROOKFIELD', color: '#ffffff', bg: '#0f2c52' },
      { dx: 0, dz: -22, y: 236, w: 30, h: 5.8, yaw: Math.PI, text: 'BROOKFIELD', color: '#ffffff', bg: '#0f2c52' },
    ],
  },
  {
    key: 'telus',
    name: 'TELUS Sky',
    lon: -114.06357,
    lat: 51.04680,
    faces: [
      { dx: 0, dz: 18, y: 212, w: 24, h: 5.4, yaw: 0, text: 'TELUS', color: '#ffffff', bg: '#4b286d' },
      { dx: 0, dz: -18, y: 212, w: 24, h: 5.4, yaw: Math.PI, text: 'TELUS', color: '#ffffff', bg: '#4b286d' },
    ],
  },
  {
    key: 'bankers_hall',
    name: 'Bankers Hall',
    lon: -114.06910,
    lat: 51.04540,
    faces: [
      { dx: 0, dz: 20, y: 188, w: 30, h: 5.2, yaw: 0, text: 'BANKERS HALL', color: '#1b2632', bg: '#e6ded0', border: '#7b6b53' },
      { dx: 0, dz: -20, y: 188, w: 30, h: 5.2, yaw: Math.PI, text: 'BANKERS HALL', color: '#1b2632', bg: '#e6ded0', border: '#7b6b53' },
    ],
  },
];

// Build one lightweight Group containing crown signs for all registry entries inside the active model frame.
export function buildCorporateSigns(g, toUTM, groundAt, ex) {
  const group = new THREE.Group();
  const halfW = (g.nx - 1) * g.cell / 2;
  const halfD = (g.ny - 1) * g.cell / 2;
  const items = [];
  for (const entry of CORPORATE_SIGNS) {
    const [e, n] = toUTM(g.zone, entry.lon, entry.lat);
    const x = e - g.x0 - g.cell / 2 - halfW;
    const z = g.y0 - g.cell / 2 - n - halfD;
    if (Math.abs(x) > halfW || Math.abs(z) > halfD) continue;
    const base = groundAt(x, z);
    if (!Number.isFinite(base)) continue;
    for (const f of entry.faces) {
      const m = signMesh(f.text, f.w, f.h, {
        color: f.color,
        bg: f.bg || null,
        border: f.border || null,
        emblem: f.emblem || null,
        sub: f.sub || null,
      });
      m.position.set(x + (f.dx || 0), base * ex + f.y, z + (f.dz || 0));
      m.rotation.y = f.yaw || 0;
      m.userData = { base, y: f.y, key: entry.key, name: entry.name };
      group.add(m);
      items.push(m);
    }
  }
  if (!items.length) return null;
  group.userData.scale = ex;
  group.userData.updateScale = scale => {
    for (const m of items) m.position.y = m.userData.base * scale + m.userData.y;
  };
  return group;
}
