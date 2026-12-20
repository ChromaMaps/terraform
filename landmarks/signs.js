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
    key: 'enbridge_centre',
    name: 'Enbridge Centre',
    lon: -113.49495,
    lat: 53.54155,
    faces: [
      { dx: 0, dz: 19, y: 103, w: 28, h: 5.4, yaw: 0, text: 'ENBRIDGE', color: '#1b1d20', bg: '#ffb81c' },
      { dx: 0, dz: -19, y: 103, w: 28, h: 5.4, yaw: Math.PI, text: 'ENBRIDGE', color: '#1b1d20', bg: '#ffb81c' },
    ],
  },
  {
    key: 'bell_tower',
    name: 'Bell Tower',
    lon: -113.49265,
    lat: 53.54460,
    faces: [
      { dx: 0, dz: 18, y: 122, w: 24, h: 5.6, yaw: 0, text: 'BELL', color: '#ffffff', bg: '#00549a' },
      { dx: 0, dz: -18, y: 122, w: 24, h: 5.6, yaw: Math.PI, text: 'BELL', color: '#ffffff', bg: '#00549a' },
    ],
  },
  {
    key: 'cn_tower_edm',
    name: 'CN Tower Edmonton',
    lon: -113.49100,
    lat: 53.54510,
    faces: [
      { dx: 0, dz: 17, y: 104, w: 20, h: 5.8, yaw: 0, text: 'CN', color: '#ffffff', bg: '#d52b1e' },
      { dx: 0, dz: -17, y: 104, w: 20, h: 5.8, yaw: Math.PI, text: 'CN', color: '#ffffff', bg: '#d52b1e' },
    ],
  },
  {
    key: 'td_tower_edm',
    name: 'TD Tower Edmonton',
    lon: -113.49390,
    lat: 53.54260,
    faces: [
      { dx: 0, dz: 18, y: 109, w: 20, h: 5.6, yaw: 0, text: 'TD', color: '#ffffff', bg: '#008a00' },
      { dx: 0, dz: -18, y: 109, w: 20, h: 5.6, yaw: Math.PI, text: 'TD', color: '#ffffff', bg: '#008a00' },
    ],
  },
  {
    key: 'atb_place',
    name: 'ATB Place',
    lon: -113.49140,
    lat: 53.53975,
    faces: [
      { dx: 0, dz: 20, y: 117, w: 22, h: 5.6, yaw: 0, text: 'ATB', color: '#ffffff', bg: '#005eb8' },
      { dx: 0, dz: -20, y: 117, w: 22, h: 5.6, yaw: Math.PI, text: 'ATB', color: '#ffffff', bg: '#005eb8' },
    ],
  },
  {
    key: 'commerce_place',
    name: 'Commerce Place',
    lon: -113.49580,
    lat: 53.54120,
    faces: [
      { dx: 0, dz: 20, y: 118, w: 30, h: 5.0, yaw: 0, text: 'COMMERCE PLACE', color: '#f0ece2', bg: '#1e2c3a' },
      { dx: 0, dz: -20, y: 118, w: 30, h: 5.0, yaw: Math.PI, text: 'COMMERCE PLACE', color: '#f0ece2', bg: '#1e2c3a' },
    ],
  },
  {
    key: 'royal_alberta_museum',
    name: 'Royal Alberta Museum',
    lon: -113.48955,
    lat: 53.54695,
    faces: [
      { dx: 0, dz: 24, y: 22, w: 32, h: 5.0, yaw: 0, text: 'ROYAL ALBERTA MUSEUM', color: '#f3ede0', bg: '#303942' },
      { dx: 0, dz: -24, y: 22, w: 32, h: 5.0, yaw: Math.PI, text: 'ROYAL ALBERTA MUSEUM', color: '#f3ede0', bg: '#303942' },
    ],
  },
  {
    key: 'westin_edm',
    name: 'The Westin Edmonton',
    lon: -113.49095,
    lat: 53.54015,
    faces: [
      { dx: 0, dz: 17, y: 65, w: 24, h: 4.8, yaw: 0, text: 'WESTIN', color: '#ffffff', bg: '#263238' },
      { dx: 0, dz: -17, y: 65, w: 24, h: 4.8, yaw: Math.PI, text: 'WESTIN', color: '#ffffff', bg: '#263238' },
    ],
  },
  {
    key: 'fairmont_mac',
    name: 'Fairmont Hotel Macdonald',
    lon: -113.48915,
    lat: 53.54035,
    faces: [
      { dx: 0, dz: 18, y: 38, w: 30, h: 4.8, yaw: 0, text: 'HOTEL MACDONALD', color: '#f3e5c0', bg: '#1d242a', border: '#c7a252' },
      { dx: 0, dz: -18, y: 38, w: 30, h: 4.8, yaw: Math.PI, text: 'HOTEL MACDONALD', color: '#f3e5c0', bg: '#1d242a', border: '#c7a252' },
    ],
  },
  {
    key: 'macewan',
    name: 'MacEwan University',
    lon: -113.50485,
    lat: 53.54645,
    faces: [
      { dx: 0, dz: 22, y: 24, w: 28, h: 5.0, yaw: 0, text: 'MacEWAN', color: '#ffffff', bg: '#8a1538' },
      { dx: 0, dz: -22, y: 24, w: 28, h: 5.0, yaw: Math.PI, text: 'MacEWAN', color: '#ffffff', bg: '#8a1538' },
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
  // Toronto
  {
    key: 'first_canadian_place',
    name: 'First Canadian Place (BMO)',
    lon: -79.38170,
    lat: 43.64860,
    faces: [
      { dx: 0, dz: 21, y: 288, w: 28, h: 6.4, yaw: 0, text: 'BMO', color: '#ffffff', bg: '#0075be' },
      { dx: 0, dz: -21, y: 288, w: 28, h: 6.4, yaw: Math.PI, text: 'BMO', color: '#ffffff', bg: '#0075be' },
    ],
  },
  {
    key: 'td_centre',
    name: 'TD Bank Tower',
    lon: -79.38140,
    lat: 43.64700,
    faces: [
      { dx: 0, dz: 19, y: 215, w: 24, h: 6.2, yaw: 0, text: 'TD', color: '#ffffff', bg: '#008a00' },
      { dx: 0, dz: -19, y: 215, w: 24, h: 6.2, yaw: Math.PI, text: 'TD', color: '#ffffff', bg: '#008a00' },
    ],
  },
  {
    key: 'cibc_square',
    name: 'CIBC Square',
    lon: -79.37750,
    lat: 43.64420,
    faces: [
      { dx: 0, dz: 20, y: 230, w: 26, h: 6.0, yaw: 0, text: 'CIBC', color: '#ffffff', bg: '#c41f3e' },
      { dx: 0, dz: -20, y: 230, w: 26, h: 6.0, yaw: Math.PI, text: 'CIBC', color: '#ffffff', bg: '#c41f3e' },
    ],
  },
  {
    key: 'scotiabank_arena',
    name: 'Scotiabank Arena',
    lon: -79.37910,
    lat: 43.64350,
    faces: [
      { dx: 0, dz: 34, y: 34, w: 36, h: 6.2, yaw: 0, text: 'SCOTIABANK ARENA', color: '#ffffff', bg: '#ec111a' },
      { dx: 0, dz: -34, y: 34, w: 36, h: 6.2, yaw: Math.PI, text: 'SCOTIABANK ARENA', color: '#ffffff', bg: '#ec111a' },
    ],
  },
  // Vancouver
  {
    key: 'telus_garden',
    name: 'TELUS Garden',
    lon: -123.11730,
    lat: 49.28100,
    faces: [
      { dx: 0, dz: 18, y: 126, w: 24, h: 5.4, yaw: 0, text: 'TELUS', color: '#ffffff', bg: '#4b286d' },
      { dx: 0, dz: -18, y: 126, w: 24, h: 5.4, yaw: Math.PI, text: 'TELUS', color: '#ffffff', bg: '#4b286d' },
    ],
  },
  {
    key: 'mnp_tower',
    name: 'MNP Tower',
    lon: -123.11890,
    lat: 49.28730,
    faces: [
      { dx: 0, dz: 16, y: 136, w: 22, h: 5.4, yaw: 0, text: 'MNP', color: '#ffffff', bg: '#10253f' },
      { dx: 0, dz: -16, y: 136, w: 22, h: 5.4, yaw: Math.PI, text: 'MNP', color: '#ffffff', bg: '#10253f' },
    ],
  },
  // New York
  {
    key: 'empire_state',
    name: 'Empire State Building',
    lon: -73.98570,
    lat: 40.74840,
    faces: [
      { dx: 0, dz: 24, y: 318, w: 34, h: 5.8, yaw: 0, text: 'EMPIRE STATE', color: '#f2ead9', bg: '#2c333a', border: '#c7a45a' },
      { dx: 0, dz: -24, y: 318, w: 34, h: 5.8, yaw: Math.PI, text: 'EMPIRE STATE', color: '#f2ead9', bg: '#2c333a', border: '#c7a45a' },
    ],
  },
  {
    key: 'one_wtc',
    name: 'One World Trade Center',
    lon: -74.01340,
    lat: 40.71270,
    faces: [
      { dx: 0, dz: 26, y: 406, w: 34, h: 6.2, yaw: 0, text: 'ONE WTC', color: '#e6eff7', bg: '#152a3f' },
      { dx: 0, dz: -26, y: 406, w: 34, h: 6.2, yaw: Math.PI, text: 'ONE WTC', color: '#e6eff7', bg: '#152a3f' },
    ],
  },
  // San Francisco
  {
    key: 'salesforce_sf',
    name: 'Salesforce Tower',
    lon: -122.39690,
    lat: 37.78970,
    faces: [
      { dx: 0, dz: 22, y: 298, w: 30, h: 6.0, yaw: 0, text: 'SALESFORCE', color: '#ffffff', bg: '#00a1e0' },
      { dx: 0, dz: -22, y: 298, w: 30, h: 6.0, yaw: Math.PI, text: 'SALESFORCE', color: '#ffffff', bg: '#00a1e0' },
    ],
  },
  // London (Canary Wharf)
  {
    key: 'hsbc_cw',
    name: '8 Canada Square (HSBC)',
    lon: -0.01760,
    lat: 51.50550,
    faces: [
      { dx: 0, dz: 22, y: 192, w: 28, h: 6.0, yaw: 0, text: 'HSBC', color: '#ffffff', bg: '#db0011' },
      { dx: 0, dz: -22, y: 192, w: 28, h: 6.0, yaw: Math.PI, text: 'HSBC', color: '#ffffff', bg: '#db0011' },
    ],
  },
  {
    key: 'citi_cw',
    name: '25 Canada Square (Citi)',
    lon: -0.01690,
    lat: 51.50420,
    faces: [
      { dx: 0, dz: 22, y: 192, w: 26, h: 6.0, yaw: 0, text: 'CITI', color: '#ffffff', bg: '#003b70' },
      { dx: 0, dz: -22, y: 192, w: 26, h: 6.0, yaw: Math.PI, text: 'CITI', color: '#ffffff', bg: '#003b70' },
    ],
  },
  {
    key: 'barclays_cw',
    name: 'One Churchill Place (Barclays)',
    lon: -0.01380,
    lat: 51.50480,
    faces: [
      { dx: 0, dz: 22, y: 148, w: 30, h: 5.8, yaw: 0, text: 'BARCLAYS', color: '#ffffff', bg: '#00aeef' },
      { dx: 0, dz: -22, y: 148, w: 30, h: 5.8, yaw: Math.PI, text: 'BARCLAYS', color: '#ffffff', bg: '#00aeef' },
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
