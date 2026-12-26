// Building outlines the Government of Canada drew from the same national lidar this tool uses (NRCan "Automatically
// Extracted Buildings", Open Government Licence - Canada). The file is one 2.5 GB GeoParquet, but the server answers byte
// ranges and web pages (CORS), so only the blocks that touch the framed ground are read. data/nrcan-buildings-index.json
// says where each block is, which saves reading the file's own 4 MB table of contents. Details: docs/canada-buildings.md.
import { NO_STORE } from './read-range.js?v=5.21.0';
import { cachedRange } from './cog-lite.js?v=5.21.0';
export const FILE = 'https://download-telecharger.services.geo.ca/pub/nrcan_rncan/extraction/auto_building/auto_building_opti_2/auto_building_opti_2.parquet';
const READER = 'https://cdn.jsdelivr.net/npm/hyparquet@1.35.3/+esm';
export const SOURCE = 'NRCan lidar buildings';
const BOUNDS = [-139.9, 41.7, -52.6, 69.5];
const PAD = 0.0015;                                                    // blocks list south-west corners: also catch large buildings that start outside the frame
const MAX_BLOCKS = 10, DEADLINE = 9000;                                // about 1.1 MB a block

// Index rows are [west, south, width, height] in thousandths of a degree, rows, then where the four columns start and how long they are.
export function unpackIndex(j) {
  let at = 0;
  return { bytes: j.bytes, groups: j.groups.map(([w, s, dw, dh, rows, h, hl, g, gl, x, xl, y, yl]) => {
    const hs = at += h, gs = hs + g, xs = gs + gl + x, ys = xs + xl + y;
    return { box: [w / 1e3, s / 1e3, (w + dw) / 1e3, (s + dh) / 1e3], rows, height: [hs, hl], geometry: [gs, gl], xmin: [xs, xl], ymin: [ys, yl] };
  }) };
}
// The same index from the file's own metadata (hyparquet's parquetMetadata). Used to refresh it: tools/nrcan-buildings-index.mjs.
export function packIndex(metadata, bytes) {
  let at = 0;
  return { bytes, groups: metadata.row_groups.map(g => {
    const col = n => g.columns.find(c => c.meta_data.path_in_schema.join('.') === n).meta_data;
    const range = n => { const c = col(n); return [Number(c.dictionary_page_offset ?? c.data_page_offset), Number(c.total_compressed_size)]; };
    const st = n => col(`geometry_bbox.${n}`).statistics;
    const w = Math.floor(st('xmin').min_value * 1e3), s = Math.floor(st('ymin').min_value * 1e3), e = Math.ceil(st('xmax').max_value * 1e3), n = Math.ceil(st('ymax').max_value * 1e3);
    const [hs, hl] = range('heightmax'), [gs, gl] = range('geometry'), [xs, xl] = range('geometry_bbox.xmin'), [ys, yl] = range('geometry_bbox.ymin');
    const row = [w, s, e - w, n - s, Number(g.num_rows), hs - at, hl, gs - hs, gl, xs - gs - gl, xl, ys - xs - xl, yl];
    at = hs; return row;
  }) };
}
const meets = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
export const candidates = (index, box) => index.groups.filter(g => meets(g.box, box));

// The least metadata hyparquet needs to decode one block.
function blockMetadata(g) {
  const col = (path, type, [at, len]) => ({ file_offset: BigInt(at), meta_data: { type, encodings: ['PLAIN', 'RLE', 'RLE_DICTIONARY'], path_in_schema: path, codec: 'SNAPPY', num_values: BigInt(g.rows),
    total_uncompressed_size: BigInt(len), total_compressed_size: BigInt(len), data_page_offset: BigInt(at) } });
  return { version: 2, num_rows: BigInt(g.rows), metadata_length: 0, schema: [
    { repetition_type: 'REQUIRED', name: 'schema', num_children: 3 },
    { type: 'DOUBLE', repetition_type: 'OPTIONAL', name: 'heightmax' },
    { type: 'BYTE_ARRAY', repetition_type: 'OPTIONAL', name: 'geometry', logical_type: { type: 'GEOMETRY' } },
    { repetition_type: 'OPTIONAL', name: 'geometry_bbox', num_children: 2 },
    { type: 'FLOAT', repetition_type: 'REQUIRED', name: 'xmin' }, { type: 'FLOAT', repetition_type: 'REQUIRED', name: 'ymin' }],
  row_groups: [{ num_rows: BigInt(g.rows), total_byte_size: 0n, columns: [col(['heightmax'], 'DOUBLE', g.height), col(['geometry'], 'BYTE_ARRAY', g.geometry),
    col(['geometry_bbox', 'xmin'], 'FLOAT', g.xmin), col(['geometry_bbox', 'ymin'], 'FLOAT', g.ymin)] }] };
}

// The extraction also outlines trailers, containers, rows of parked vehicles and garden sheds. Against aerial photos of eight
// areas (Quebec, Ontario, BC, Nova Scotia), these limits left those out and kept the real buildings. `box` is half length and half width, m.
export const looksBuilt = (area, box) => area >= 40 && !!box && Math.min(box.hw, box.hl) >= 2.5 && Math.max(box.hw, box.hl) < 4 * Math.min(box.hw, box.hl);

let indexP = null, readerP = null;
const cache = new Map();                                               // blocks already read, so neighbouring tiles do not ask again
const keep = (key, make) => {
  if (!cache.has(key)) {
    const p = make(); p.catch(() => { if (cache.get(key) === p) cache.delete(key); }); cache.set(key, p);
    if (cache.size > 60) cache.delete(cache.keys().next().value);
  }
  return cache.get(key);
};
const loadIndex = () => indexP ??= fetch(new URL('./data/nrcan-buildings-index.json', import.meta.url)).then(r => { if (!r.ok) throw Error('index'); return r.json(); }).then(unpackIndex)
  .catch(e => { indexP = null; throw e; });

// A new edition moves every block: better no outlines than wrong ones. Asked once a visit, beside the first pieces.
let editionP = null;
const edition = bytes => editionP ??= fetch(FILE, { method: 'HEAD', ...NO_STORE, signal: AbortSignal.timeout(20000) })
  .then(r => { if (!r.ok || Number(r.headers.get('content-length')) !== bytes) throw Error('NRCan building file changed'); })
  .catch(e => { editionP = null; throw e; });

const reader = () => readerP ??= import(READER).catch(e => { readerP = null; throw e; });
async function readBlock(g, bytes, columns) {
  const { parquetReadObjects } = await reader();
  const file = { byteLength: bytes, slice: async (a, b = bytes) => {
    return (await Promise.all([cachedRange(FILE, a, b - a, 'low'), edition(bytes)]))[0];
  } };
  return parquetReadObjects({ file, metadata: blockMetadata(g), columns });
}

// Features in the box: { ring, height }, rings in lon/lat. `incomplete` is set when a block did not arrive in time.
export async function canadaBuildings(box, { deadline = DEADLINE, read = readBlock, index = null } = {}) {
  const out = []; if (!meets(BOUNDS, box)) return out;
  let done = false;
  const work = (async () => {
    if (read === readBlock) reader().catch(() => {});                // beside the index, not after it
    const idx = index || await loadIndex(), near = [box[0] - PAD, box[1] - PAD, box[2], box[3]];
    const hits = (await Promise.all(candidates(idx, box).map(async g => {
      const rows = await keep(`${g.xmin[0]}/box`, () => read(g, idx.bytes, ['geometry_bbox']));
      const at = []; rows.forEach((r, i) => { const q = r.geometry_bbox; if (q && q.xmin >= near[0] && q.xmin <= near[2] && q.ymin >= near[1] && q.ymin <= near[3]) at.push(i); });
      return at.length ? { g, at } : null;
    }))).filter(Boolean).sort((a, b) => b.at.length - a.at.length);
    if (hits.length > MAX_BLOCKS) out.capped = true;
    await Promise.all(hits.slice(0, MAX_BLOCKS).map(async ({ g, at }) => {
      const rows = await keep(`${g.xmin[0]}/shape`, () => read(g, idx.bytes, ['geometry', 'heightmax']));
      if (done) return;
      for (const i of at) {
        const s = rows[i]?.geometry; if (!s) continue;
        for (const poly of s.type === 'Polygon' ? [s.coordinates] : s.type === 'MultiPolygon' ? s.coordinates : []) if (poly[0]?.length > 3) out.push({ ring: poly[0], height: rows[i].heightmax });
      }
    }));
  })().catch(() => { out.incomplete = true; });
  let timer; await Promise.race([work, new Promise(r => { timer = setTimeout(() => { out.incomplete = true; r(); }, deadline); })]);
  clearTimeout(timer); done = true;
  return out;
}
