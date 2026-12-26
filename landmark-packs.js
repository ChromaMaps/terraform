// City packs: landmarks added one city at a time, fetched only when a frame overlaps the city.
//   landmarks/packs/index.json        [{ id, box:[west,south,east,north], v }]
//   landmarks/packs/<id>.json         { id, city, country, sites:[{ key,name,lon,lat,height,clear,... }] }
//   landmarks/packs/<id>.js           export function build(key, add, extraSigns) -> true when it drew the key
// The worker needs only the sites. The page also loads the model files. See automation/PLAYBOOK.md.
import { landmarks } from './building-data.js?v=5.21.0';

const base = new URL('./landmarks/packs/', import.meta.url);
const packs = new Map(), builders = new Map();
let index;

const listing = () => index ??= fetch(new URL('index.json', base), { cache: 'no-cache' })
  .then(r => { if (!r.ok) throw Error(r.status); return r.json(); }).catch(() => { index = undefined; return []; });

export { landmarks };
export function frameBox(f) {
  const dy = f.height / 2 / 111320, dx = f.width / 2 / (111320 * Math.max(.05, Math.cos(f.lat * Math.PI / 180)));
  return [f.lon - dx, f.lat - dy, f.lon + dx, f.lat + dy];
}
const meet = (a, b) => a[0] <= b[2] && a[2] >= b[0] && a[1] <= b[3] && a[3] >= b[1];

// Registers the sites of each pack that overlaps the frame. A pack that fails to load is left out; the site still builds.
export async function loadPacks(frame, { models = false } = {}) {
  if (!frame || !Number.isFinite(frame.lat) || !Number.isFinite(frame.lon) || !(frame.width > 0) || !(frame.height > 0)) return [];
  const box = frameBox(frame), near = (await listing()).filter(p => meet(p.box, box)), loaded = [];
  await Promise.all(near.map(async p => {
    try {
      const pack = await (packs.get(p.id) || packs.set(p.id, fetch(new URL(`${p.id}.json?v=${p.v}`, base)).then(r => { if (!r.ok) throw Error(r.status); return r.json(); })).get(p.id));
      register(pack);
      if (models && !builders.has(p.id)) {
        const { build } = await import(new URL(`${p.id}.js?v=${p.v}`, base).href);
        if (typeof build !== 'function') throw Error('missing build export');
        builders.set(p.id, build);
      }
      loaded.push(p.id);
    } catch (err) { packs.delete(p.id); console.warn('City pack unavailable', p.id, err); }
  }));
  return loaded;
}

export function register(pack) {
  for (const s of pack.sites) {
    if (landmarks.some(l => l[0] === s.key)) continue;
    landmarks.push([s.key, s.name, s.lon, s.lat, s.overture || null, { pack: pack.id, height: s.height, clear: s.clear || 0, area: s.area || 0 }]);
  }
}

// True once the page can draw this key, so its plain block may be hidden.
export const packModel = key => { const p = landmarks.find(l => l[0] === key)?.[5]?.pack; return !!p && builders.has(p); };
export function buildPack(key, add, extraSigns) {
  const p = landmarks.find(l => l[0] === key)?.[5]?.pack, build = p && builders.get(p);
  return build ? build(key, add, extraSigns) : false;
}
