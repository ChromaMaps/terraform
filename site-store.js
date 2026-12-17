// Terraform site store — built sites kept in IndexedDB, so a site opens again without downloading or decoding.
// Works in the page and in the build worker.
//
// Two object stores: 'meta' (small: name, frame, sizes, dates; for lists) and 'data' (heavy: height grid,
// lidar surface, 30 m grid, context, imagery). Same key in both: frame + grid size (see siteKey).
//   Recent sites: saved automatically after every build; the newest KEEP_RECENT are kept.
//   Field sites: pinned by "Save for field", with their context and imagery; never removed automatically.

const DB = 'terraform-sites', VERSION = 1, KEEP_RECENT = 8;
let dbP = null;
function db() {
  return dbP ??= new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') return reject(new Error('No IndexedDB'));
    const r = indexedDB.open(DB, VERSION);
    r.onupgradeneeded = () => { const d = r.result; d.createObjectStore('meta', { keyPath: 'key' }); d.createObjectStore('data', { keyPath: 'key' }); };
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  }).catch(err => { dbP = null; throw err; });
}
const req = r => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
async function tx(stores, mode, fn) {
  const d = await db(), t = d.transaction(stores, mode), out = await fn(...stores.map(s => t.objectStore(s)));
  await new Promise((res, rej) => { t.oncomplete = res; t.onerror = () => rej(t.error); t.onabort = () => rej(t.error); });
  return out;
}

export const siteKey = (f, maxCells) => `${f.lat.toFixed(6)},${f.lon.toFixed(6)},${f.width},${f.height},${f.shape}|${Math.round(maxCells)}`;

// Bytes held by a data record (typed arrays and blobs).
function sizeOf(v, seen = new Set()) {
  if (v == null || typeof v !== 'object' || seen.has(v)) return 0; seen.add(v);
  if (ArrayBuffer.isView(v)) return v.byteLength;
  if (v instanceof ArrayBuffer) return v.byteLength;
  if (typeof Blob !== 'undefined' && v instanceof Blob) return v.size;
  let n = 0; for (const k in v) n += sizeOf(v[k], seen); return n;
}

export async function getData(key) { try { return await tx(['data'], 'readonly', d => req(d.get(key))) || null; } catch { return null; } }
export async function getMeta(key) { try { return await tx(['meta'], 'readonly', m => req(m.get(key))) || null; } catch { return null; } }
export async function list() { try { return (await tx(['meta'], 'readonly', m => req(m.getAll()))).sort((a, b) => b.usedAt - a.usedAt); } catch { return []; } }

// Merge fields into a site's data record (creating it), and update its meta. The record is written after a
// read, so pass copies of any arrays that will be transferred to another thread.
export function patch(key, fields, meta = {}) {
  return db().then(d => new Promise((resolve, reject) => {
    const t = d.transaction(['data', 'meta'], 'readwrite'), ds = t.objectStore('data'), ms = t.objectStore('meta');
    const g = ds.get(key);
    g.onsuccess = () => {
      // A new grid invalidates derived grids and old overlay alignments.
      const rec = Object.assign(fields.grid ? {key} : g.result || {key}, fields);
      ds.put(rec);
      const m0 = ms.get(key);
      m0.onsuccess = () => ms.put(Object.assign(m0.result || { key, savedAt: Date.now(), pinned: false }, meta, { usedAt: Date.now(), bytes: sizeOf(rec) }));
    };
    t.oncomplete = () => resolve(); t.onerror = () => reject(t.error); t.onabort = () => reject(t.error);
  })).then(trimRecent).catch(err => console.warn('Site store:', err.message));
}
export async function touch(key) {
  try { await tx(['meta'], 'readwrite', async m => { const r = await req(m.get(key)); if (r) { r.usedAt = Date.now(); m.put(r); } }); } catch {}
}
export async function pin(key, name, on = true) {
  await tx(['meta'], 'readwrite', async m => { const r = await req(m.get(key)); if (r) { r.pinned = on; if (name) r.name = name; m.put(r); } });
}
export async function remove(key) { await tx(['data', 'meta'], 'readwrite', (d, m) => { d.delete(key); m.delete(key); }); }

// Bound both the number and estimated binary size of unpinned models.
// Keep the latest model even when it alone exceeds the target.
export function evictions(records, budget=192*1024*1024) {
  const recent=records.filter(r=>!r.pinned).sort((a,b)=>b.usedAt-a.usedAt);
  let used=0;
  return recent.filter((r,i)=>{
    used+=r.bytes || 0;
    return i>0 && (i>=KEEP_RECENT || used>budget);
  }).map(r=>r.key);
}

async function trimRecent() {
  // Select and remove in one transaction so a concurrent pin cannot be lost.
  await tx(['data','meta'],'readwrite',async (data,meta)=>{
    for(const key of evictions(await req(meta.getAll()))) {
      data.delete(key);
      meta.delete(key);
    }
  });
}

// { sites, pinned, bytes }
export async function stats() {
  const all = await list();
  return { sites: all.length, pinned: all.filter(r => r.pinned).length, bytes: all.reduce((a, r) => a + (r.bytes || 0), 0) };
}
