// Lazy-loaded Polyfork flat-shaded GLB landmarks (pilot set).
// Dual-look shading: architectural white plaster in Model look, subtly desaturated
// vertex colors in Realistic look so models match Terraform's palette.

export const POLYFORK_CDN = 'https://polyfork.dev/cdn/';

export const POLYFORK_PILOT = [
  { key: 'buckingham_palace', name: 'Buckingham Palace', lat: 51.50136, lon: -0.14189, slug: 'buckingham-palace-london-970535', rot: -28, radius: 72, height: 32 },
  { key: 'national_gallery',  name: 'National Gallery',  lat: 51.50893, lon: -0.12830, slug: 'national-gallery-trafalgar-square-f426cb', rot: 14, radius: 72, height: 32 },
  { key: 'nelsons_column',    name: "Nelson's Column",   lat: 51.50774, lon: -0.12797, slug: 'nelson-s-column-trafalgar-785d8e', rot: 14, radius: 14, height: 52 },
  { key: 'christ_redeemer',   name: 'Christ the Redeemer', lat: -22.95192, lon: -43.21049, slug: 'christ-the-redeemer-rio-3f4cec', rot: 90, radius: 22, height: 38 },
];

// Fast pure-JS frame filter (no Three.js import needed until a frame actually hits).
export function nearbyPolyfork(frame, entries = POLYFORK_PILOT) {
  if (!frame || !Number.isFinite(frame.lat) || !Number.isFinite(frame.lon)) return [];
  const w = (frame.width || 1500) / 2 + 80;
  const h = (frame.height || 1500) / 2 + 80;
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
    const holder = new THREE.Group();
    const clone = tpl.root.clone(true);
    clone.position.y -= tpl.minY;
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
