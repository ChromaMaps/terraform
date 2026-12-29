// Lazy-loaded Polyfork flat-shaded GLB landmarks (Wave 1 — 31 global icons).
// Dual-look shading: architectural white plaster in Model look, subtly desaturated
// vertex colors in Realistic look so models match Terraform's palette.

export const POLYFORK_CDN = 'https://polyfork.dev/cdn/';

export const POLYFORK_LANDMARKS = [
  // London (5)
  { key: 'buckingham_palace',       name: 'Buckingham Palace',           city: 'London',        lat: 51.50136,  lon: -0.14189,  slug: 'buckingham-palace-london-970535',           rot: -28, scale: 1,    radius: 73,  height: 32 },
  { key: 'national_gallery',        name: 'National Gallery',            city: 'London',        lat: 51.50893,  lon: -0.12830,  slug: 'national-gallery-trafalgar-square-f426cb',  rot: 14,  scale: 1,    radius: 66,  height: 32 },
  { key: 'nelsons_column',          name: "Nelson's Column",             city: 'London',        lat: 51.50774,  lon: -0.12797,  slug: 'nelson-s-column-trafalgar-785d8e',          rot: 14,  scale: 1,    radius: 15,  height: 52 },
  { key: 'royal_albert_hall',       name: 'Royal Albert Hall',           city: 'London',        lat: 51.50094,  lon: -0.17744,  slug: 'royal-albert-hall-london-bdbd47',           rot: 0,   scale: 1,    radius: 49,  height: 41 },
  { key: 'battersea_power_station', name: 'Battersea Power Station',     city: 'London',        lat: 51.48165,  lon: -0.14456,  slug: 'battersea-power-station-london-93775f',     rot: -18, scale: 1,    radius: 85,  height: 103 },

  // Paris (3)
  { key: 'palais_garnier',          name: 'Palais Garnier',              city: 'Paris',         lat: 48.87196,  lon: 2.33160,   slug: 'palais-garnier-paris-opera-b0bb32',         rot: -12, scale: 1,    radius: 68,  height: 56 },
  { key: 'grand_palais',            name: 'Grand Palais',                city: 'Paris',         lat: 48.86616,  lon: 2.31255,   slug: 'grand-palais-paris-fe1d18',                 rot: 16,  scale: 1,    radius: 125, height: 60 },
  { key: 'moulin_rouge',            name: 'Moulin Rouge',                city: 'Paris',         lat: 48.88412,  lon: 2.33225,   slug: 'moulin-rouge-paris-7ed314',                 rot: 15,  scale: 1,    radius: 15,  height: 22 },

  // Amsterdam (2)
  { key: 'rijksmuseum',             name: 'Rijksmuseum',                 city: 'Amsterdam',     lat: 52.35999,  lon: 4.88522,   slug: 'rijksmuseum-amsterdam-556d2b',              rot: -34, scale: 1,    radius: 68,  height: 45 },
  { key: 'van_gogh_museum',         name: 'Van Gogh Museum',             city: 'Amsterdam',     lat: 52.35842,  lon: 4.88108,   slug: 'van-gogh-museum-amsterdam-46e32c',          rot: -34, scale: 1,    radius: 37,  height: 19 },

  // Moscow (2)
  { key: 'st_basils',               name: "St Basil's Cathedral",        city: 'Moscow',        lat: 55.75252,  lon: 37.62309,  slug: 'st-basil-s-cathedral-e01393',               rot: 36,  scale: 1,    radius: 22,  height: 48 },
  { key: 'spasskaya_tower',         name: 'Spasskaya Tower',             city: 'Moscow',        lat: 55.75255,  lon: 37.62140,  slug: 'spasskaya-tower-moscow-kremlin-e9059c',     rot: 36,  scale: 1,    radius: 14,  height: 71 },

  // New York (3)
  { key: 'rockefeller_center',      name: 'Rockefeller Center',          city: 'New York',      lat: 40.75874,  lon: -73.97867, slug: 'rockefeller-center-new-york-1ccd48',        rot: -29, scale: 2.58, radius: 58,  height: 259 },
  { key: 'grand_central',           name: 'Grand Central Terminal',      city: 'New York',      lat: 40.75273,  lon: -73.97723, slug: 'beaux-arts-rail-terminal-c901c5',           rot: -29, scale: 2.2,  radius: 32,  height: 53 },
  { key: 'un_hq',                   name: 'United Nations Headquarters', city: 'New York',      lat: 40.74888,  lon: -73.96801, slug: 'united-nations-headquarters-new-3e4f3b',    rot: -29, scale: 2.48, radius: 66,  height: 154 },

  // Los Angeles (1)
  { key: 'hollywood_sign',          name: 'Hollywood Sign',              city: 'Los Angeles',   lat: 34.13412,  lon: -118.32155, slug: 'hillside-white-corrugated-block-c76f24',   rot: 0,   scale: 1,    radius: 48,  height: 15 },

  // Tokyo & Kyoto (4)
  { key: 'tokyo_station',           name: 'Tokyo Station Marunouchi',    city: 'Tokyo',         lat: 35.68124,  lon: 139.76712, slug: 'red-brick-twin-domed-8e786e',               rot: -76, scale: 2.4,  radius: 46,  height: 43 },
  { key: 'rainbow_bridge_tokyo',    name: 'Rainbow Bridge',              city: 'Tokyo',         lat: 35.63656,  lon: 139.76315, slug: 'white-twin-tower-double-820dee',            rot: 22,  scale: 4.0,  radius: 140, height: 126 },
  { key: 'kinkaku_ji',              name: 'Kinkaku-ji',                  city: 'Kyoto',         lat: 35.03937,  lon: 135.72924, slug: 'kinkaku-ji-the-golden-750bae',              rot: 0,   scale: 1,    radius: 14,  height: 13 },
  { key: 'kiyomizu_dera',           name: 'Kiyomizu-dera',               city: 'Kyoto',         lat: 34.99486,  lon: 135.78505, slug: 'kiyomizu-dera-main-hall-9fcab3',            rot: 0,   scale: 1,    radius: 25,  height: 33 },

  // Hong Kong & Shanghai (4)
  { key: 'bank_of_china_hk',        name: 'Bank of China Tower',         city: 'Hong Kong',     lat: 22.27929,  lon: 114.16147, slug: 'bank-of-china-tower-b581e9',                rot: -15, scale: 1,    radius: 43,  height: 367 },
  { key: 'oriental_pearl',          name: 'Oriental Pearl Tower',        city: 'Shanghai',      lat: 31.23969,  lon: 121.49976, slug: 'tripod-three-sphere-broadcast-d1193b',      rot: 0,   scale: 3.95, radius: 55,  height: 468 },
  { key: 'shanghai_tower',          name: 'Shanghai Tower',              city: 'Shanghai',      lat: 31.23349,  lon: 121.50563, slug: 'spiralling-twisting-glass-megatall-0c79f7', rot: 0,   scale: 4.56, radius: 64,  height: 632 },
  { key: 'jin_mao_tower',           name: 'Jin Mao Tower',               city: 'Shanghai',      lat: 31.23526,  lon: 121.50576, slug: 'jin-mao-tower-shanghai-e74837',             rot: 0,   scale: 3.56, radius: 46,  height: 421 },

  // Mumbai (1)
  { key: 'gateway_of_india',        name: 'Gateway of India',            city: 'Mumbai',        lat: 18.92198,  lon: 72.83465,  slug: 'yellow-basalt-indo-saracenic-b282d3',       rot: 60,  scale: 1.33, radius: 18,  height: 26 },

  // Cairo & Giza (2)
  { key: 'great_sphinx',            name: 'Great Sphinx of Giza',        city: 'Giza',          lat: 29.97527,  lon: 31.13757,  slug: 'great-sphinx-8eeb79',                       rot: 90,  scale: 2.5,  radius: 26,  height: 20 },
  { key: 'grand_egyptian_museum',   name: 'Grand Egyptian Museum',       city: 'Giza',          lat: 29.99422,  lon: 31.11955,  slug: 'grand-egyptian-museum-giza-b78d5f',         rot: -32, scale: 2.5,  radius: 96,  height: 45 },

  // Latin America (4)
  { key: 'palacio_bellas_artes',    name: 'Palacio de Bellas Artes',     city: 'Mexico City',   lat: 19.43520,  lon: -99.14120, slug: 'white-marble-orange-domed-e052c7',          rot: 0,   scale: 2.4,  radius: 40,  height: 53 },
  { key: 'christ_redeemer',         name: 'Christ the Redeemer',         city: 'Rio de Janeiro', lat: -22.95192, lon: -43.21049, slug: 'christ-the-redeemer-rio-3f4cec',            rot: 90,  scale: 1,    radius: 20,  height: 38 },
  { key: 'casa_rosada',             name: 'Casa Rosada',                 city: 'Buenos Aires',  lat: -34.60806, lon: -58.37028, slug: 'dusty-pink-presidential-triumphal-75bedb',  rot: 0,   scale: 1.6,  radius: 32,  height: 33 },
  { key: 'gran_torre_santiago',     name: 'Gran Torre Santiago',         city: 'Santiago',      lat: -33.41701, lon: -70.60669, slug: 'tapered-faceted-glass-megatall-f4db0a',     rot: 0,   scale: 2.19, radius: 40,  height: 300 },
];

export const POLYFORK_PILOT = POLYFORK_LANDMARKS;

// Fast pure-JS frame filter (no Three.js import needed until a frame actually hits).
export function nearbyPolyfork(frame, entries = POLYFORK_LANDMARKS) {
  if (!frame || !Number.isFinite(frame.lat) || !Number.isFinite(frame.lon)) return [];
  const w = (frame.width || 1500) / 2 + 120;
  const h = (frame.height || 1500) / 2 + 120;
  const dLat = h / 111320;
  const cosLat = Math.max(0.1, Math.cos(frame.lat * Math.PI / 180));
  const dLon = w / (111320 * cosLat);
  return entries.filter(e =>
    Math.abs(e.lat - frame.lat) <= dLat && Math.abs(e.lon - frame.lon) <= dLon
  );
}

// Softly pull saturated vertex colors toward neutral stone/plaster once at load time.
export function desaturateColorArray(arr, itemSize = 3, amount = 0.22, normalized = false) {
  if (!arr || itemSize < 3 || amount <= 0) return arr;
  const maxV = normalized ? (arr instanceof Uint16Array ? 65535 : arr instanceof Uint8Array ? 255 : 1) : 1;
  for (let i = 0; i < arr.length; i += itemSize) {
    const r = arr[i] / maxV, g = arr[i + 1] / maxV, b = arr[i + 2] / maxV;
    const l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    arr[i]     = (r + (l - r) * amount) * maxV;
    arr[i + 1] = (g + (l - g) * amount) * maxV;
    arr[i + 2] = (b + (l - b) * amount) * maxV;
  }
  return arr;
}

// Return indices of OSM/lidar buildings overlapping placed Polyfork landmarks so they don't z-fight.
export function overlappingBuildingIndices(B, g, entries, toUTM) {
  const hide = new Set();
  if (!B?.starts || !B.pts || !entries?.length) return hide;
  const cx0 = g.x0 + g.nx * g.cell / 2, cz0 = g.y0 - g.ny * g.cell / 2;
  const sites = entries.map(entry => {
    const [e, n] = toUTM(g.zone, entry.lon, entry.lat);
    return { x: e - cx0, z: cz0 - n, r2: (entry.radius || 30) ** 2 };
  });
  const count = B.base?.length ?? (B.starts.length - 1);
  for (let b = 0; b < count; b++) {
    const s = B.starts[b], e = B.starts[b + 1];
    if (e <= s) continue;
    let bx = 0, bz = 0;
    for (let j = s; j < e; j++) { bx += B.pts[2 * j]; bz += B.pts[2 * j + 1]; }
    bx /= (e - s); bz /= (e - s);
    for (const site of sites) {
      const dx = bx - site.x, dz = bz - site.z;
      if (dx * dx + dz * dz <= site.r2) { hide.add(b); break; }
    }
  }
  return hide;
}

const templateCache = new Map();
let mats = null;
let loaderPromise = null;

async function getDeps() {
  if (!loaderPromise) {
    loaderPromise = Promise.all([
      import('three'),
      import('three/addons/loaders/GLTFLoader.js'),
    ]).then(([THREE, { GLTFLoader }]) => {
      mats = {
        model: new THREE.MeshStandardMaterial({ color: 0xfbf9f4, roughness: 0.85, metalness: 0, vertexColors: false }),
        real:  new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.82, metalness: 0.04, vertexColors: true }),
      };
      return { THREE, loader: new GLTFLoader() };
    });
  }
  return loaderPromise;
}

async function fetchTemplate(slug, signal) {
  if (templateCache.has(slug)) return templateCache.get(slug);
  const { THREE, loader } = await getDeps();
  const res = await fetch(`${POLYFORK_CDN}${slug}.glb`, { signal });
  if (!res.ok) throw new Error(`Polyfork ${slug}: HTTP ${res.status}`);
  const buf = await res.arrayBuffer();
  if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
  const gltf = await loader.parseAsync(buf, '');
  const root = gltf.scene;
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root);
  const minY = Number.isFinite(box.min.y) ? box.min.y : 0;
  root.traverse(obj => {
    if (!obj.isMesh || !obj.geometry) return;
    const col = obj.geometry.attributes.color;
    if (col) {
      desaturateColorArray(col.array, col.itemSize, 0.22, col.normalized);
      col.needsUpdate = true;
    }
    obj.castShadow = true;
    obj.receiveShadow = true;
  });
  const tpl = { root, minY };
  templateCache.set(slug, tpl);
  return tpl;
}

export function stylePolyforkGroup(grp, isReal) {
  if (!grp || !mats) return;
  const mat = isReal ? mats.real : mats.model;
  grp.traverse(obj => {
    if (obj.isMesh) obj.material = mat;
  });
}

export function placePolyforkGroup(grp, groundAt, ex) {
  if (!grp) return;
  for (const child of grp.children) {
    const { x, z } = child.userData;
    const y = groundAt(x, z);
    child.position.y = (Number.isFinite(y) ? y : 0) * ex;
  }
}

export async function loadPolyforkGroup(g, entries, groundAt, ex, isReal, { toUTM, signal } = {}) {
  if (!entries?.length) return null;
  const { THREE } = await getDeps();
  const grp = new THREE.Group();
  grp.name = 'polyforkLandmarks';
  const cx0 = g.x0 + g.nx * g.cell / 2, cz0 = g.y0 - g.ny * g.cell / 2;
  const loaded = await Promise.allSettled(entries.map(async entry => {
    const tpl = await fetchTemplate(entry.slug, signal);
    return { entry, tpl };
  }));
  if (signal?.aborted) return null;
  for (const item of loaded) {
    if (item.status !== 'fulfilled') continue;
    const { entry, tpl } = item.value;
    const [e, n] = toUTM(g.zone, entry.lon, entry.lat);
    const x = e - cx0, z = cz0 - n;
    const y = groundAt(x, z);
    if (!Number.isFinite(y)) continue;
    const scale = entry.scale || 1;
    const holder = new THREE.Group();
    const clone = tpl.root.clone(true);
    if (scale !== 1) clone.scale.setScalar(scale);
    clone.position.y -= tpl.minY * scale;
    holder.add(clone);
    holder.position.set(x, y * ex, z);
    holder.rotation.y = (entry.rot || 0) * Math.PI / 180;
    holder.userData = {
      name: entry.name,
      key: entry.key,
      x, z,
      h: entry.height,
      from: 'Polyfork',
      src: 'Polyfork 3D (CC BY 4.0)',
      polyfork: true,
    };
    grp.add(holder);
  }
  if (!grp.children.length) return null;
  stylePolyforkGroup(grp, isReal);
  return grp;
}
