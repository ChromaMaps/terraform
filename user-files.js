// Files people drop on the tool: KML, KMZ, CSV, TSV and Excel. They are read here on the device and sent nowhere.
// Result: { name, crs, utm, items: [{ name, kind: 'point' | 'line' | 'area', rings: [[[lon, lat], …]], color, data }] }
import { readText, readDelimited, kmlDoc, detectColumns, readWorkbook, bestSheet, numOf, angleOf } from './table-reader.js?v=5.21.0';
import { fromUTM } from './terrain-core.js?v=5.21.0';

export const ACCEPT = '.kml,.kmz,.csv,.tsv,.txt,.xlsx,.xlsm', COLOURS = ['#c2255c', '#1971c2', '#6741d9', '#2b8a3e', '#0b7285'];
const MOST = 100 * 1048576;

// The parts of a zip file, unpacked with the browser's own decompressor when they are asked for.
export const Unzip = {
  async loadAsync(data) {
    const buf = data instanceof ArrayBuffer ? data : await new Blob([data]).arrayBuffer(), v = new DataView(buf), u8 = new Uint8Array(buf), files = {};
    let e = buf.byteLength - 22;
    for (const stop = Math.max(0, e - 65535); e >= stop && v.getUint32(e, true) !== 0x06054b50; e--);
    if (e < 0 || v.getUint32(e, true) !== 0x06054b50) throw new Error('Not a zip file.');
    let p = v.getUint32(e + 16, true);
    for (let i = v.getUint16(e + 10, true); i > 0 && v.getUint32(p, true) === 0x02014b50; i--) {
      const n = v.getUint16(p + 28, true), name = new TextDecoder().decode(u8.subarray(p + 46, p + 46 + n)), method = v.getUint16(p + 10, true), size = v.getUint32(p + 20, true), at = v.getUint32(p + 42, true);
      files[name] = { name, async: async as => {
        if (at + 30 > buf.byteLength) throw new Error('Corrupt zip file.');
        const from = at + 30 + v.getUint16(at + 26, true) + v.getUint16(at + 28, true);
        if (from + size > buf.byteLength) throw new Error('Truncated zip entry.');
        if (method !== 0 && method !== 8) throw new Error(`Unsupported zip compression (${method}).`);
        const raw = u8.subarray(from, from + size);
        const out = method ? new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'))) : new Response(raw);
        return as === 'string' ? out.text() : out.arrayBuffer();
      } };
      p += 46 + n + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
    }
    return { files, file: name => files[name] || null };
  },
};

// ---- KML ----
const kids = (n, t) => [...n.children].filter(c => c.localName === t), kid = (n, t) => kids(n, t)[0], word = (n, t) => kid(n, t)?.textContent.trim() || '';
const plain = html => String(html).replace(/<(br|\/p|\/tr|\/div)[^>]*>/gi, '\n').replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/[ \t]+/g, ' ').replace(/\s*\n\s*/g, '\n').trim();
const css = kml => { const m = /^#?([\da-f]{2})([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i.exec(kml || ''); return m ? `#${m[4]}${m[3]}${m[2]}`.toLowerCase() : ''; };   // aabbggrr
const ok = p => Number.isFinite(p[0]) && Number.isFinite(p[1]) && Math.abs(p[0]) <= 180 && Math.abs(p[1]) <= 90;
const coords = n => (n ? n.textContent : '').trim().split(/\s+/).map(s => s.split(',').map(Number).slice(0, 2)).filter(p => p.length === 2 && ok(p));
export function readKmlText(text) {
  const doc = kmlDoc(text), styles = new Map(), items = [];
  const styleOf = s => ({ point: css(word(kid(s, 'IconStyle') || s, 'color')), line: css(word(kid(s, 'LineStyle') || s, 'color')), area: css(word(kid(s, 'LineStyle') || s, 'color')) || css(word(kid(s, 'PolyStyle') || s, 'color')) });
  for (const s of doc.getElementsByTagNameNS('*', 'Style')) if (s.id) styles.set('#' + s.id, styleOf(s));
  for (const m of doc.getElementsByTagNameNS('*', 'StyleMap')) { const normal = kids(m, 'Pair').find(p => word(p, 'key') === 'normal'), to = normal && (styles.get(word(normal, 'styleUrl')) || (kid(normal, 'Style') && styleOf(kid(normal, 'Style')))); if (m.id && to) styles.set('#' + m.id, to); }
  for (const p of doc.getElementsByTagNameNS('*', 'Placemark')) {
    const own = kid(p, 'Style'), style = own ? styleOf(own) : styles.get(word(p, 'styleUrl').replace(/^[^#]*/, '')) || {}, data = {};
    for (const d of p.getElementsByTagNameNS('*', 'Data')) data[word(d, 'displayName') || d.getAttribute('name')] = word(d, 'value');
    for (const d of p.getElementsByTagNameNS('*', 'SimpleData')) data[d.getAttribute('name')] = d.textContent.trim();
    const notes = plain(word(p, 'description')); if (notes) data.Notes = notes.slice(0, 2000);
    const add = (kind, rings) => { rings = rings.filter(r => r.length > (kind === 'point' ? 0 : 1)); if (rings.length) items.push({ name: word(p, 'name'), kind, rings, color: style[kind] === '#ffffff' && kind === 'point' ? '' : style[kind] || '', data }); };
    const walk = n => { for (const g of n.children) {
      if (g.localName === 'Point') add('point', [coords(kid(g, 'coordinates')).slice(0, 1)]);
      else if (g.localName === 'LineString' || g.localName === 'LinearRing') add('line', [coords(kid(g, 'coordinates'))]);
      else if (g.localName === 'Polygon') add('area', [...kids(g, 'outerBoundaryIs'), ...kids(g, 'innerBoundaryIs')].map(b => coords(kid(kid(b, 'LinearRing') || b, 'coordinates'))));
      else if (g.localName === 'Track') add('line', [kids(g, 'coord').map(c => c.textContent.trim().split(/\s+/).map(Number).slice(0, 2)).filter(ok)]);
      else if (g.localName === 'MultiGeometry' || g.localName === 'MultiTrack') walk(g);
    } };
    walk(p);
  }
  if (!items.length && doc.getElementsByTagNameNS('*', 'NetworkLink').length) throw new Error('it only links to data on the web. Save the places themselves in Google Earth, then add that file.');
  return items;
}

// ---- tables ----
// zone: the UTM zone for eastings and northings, unless the table names one itself.
export function placeTable(rows, zone) {
  const d = detectColumns(rows);
  if (!d?.located) throw new Error('no coordinates found. It needs latitude and longitude columns, or easting and northing.');
  const used = new Set([d.xCol, d.yCol, d.nameCol]), items = [], utm = d.crsMode === 'utm', hex = v => /^#[\da-f]{6}$/i.test(v || '') ? v : '';
  const zoneIn = v => { const m = /^\s*(?:EPSG:?\s*)?(?:326|269|2695)?(\d{1,2})\s*[A-Z]?\s*$/i.exec(v || ''); return m && +m[1] >= 1 && +m[1] <= 60 ? +m[1] : 0; };
  let own = 0;
  for (const r of d.dataRows) {
    let p;
    if (utm) { const e = numOf(r[d.xCol]), n = numOf(r[d.yCol]), z = d.epsgCol >= 0 && zoneIn(r[d.epsgCol]); if (z) own = z; if (!(e > 1e5 && e < 9e5 && n > 0 && n < 1e7)) continue; p = fromUTM(z || zone, e, n); }
    else { p = [angleOf(r[d.xCol]), angleOf(r[d.yCol])]; if (d.west && p[0] > 0) p[0] = -p[0]; }
    if (!ok(p)) continue;
    const data = {}; d.headers.forEach((h, i) => { const t = String(r[i] ?? '').trim(); if (t && !used.has(i) && i < d.width) data[h] = t; });
    items.push({ name: String(r[d.nameCol] ?? '').trim(), kind: 'point', rings: [[p]], color: hex(r[d.colorCol]), data });
  }
  if (!items.length) throw new Error('its coordinates could not be read.');
  return { items, utm: utm && !own };
}

// The UTM zone a table or its file name says it is in: "UTM Zone 12N", "NAD83 / UTM 11", "UTM83-12", "sites_zone11". 0 if none, or if two are named.
export function zoneNamed(rows, name = '') {
  const said = new Set(), text = [name, ...rows.slice(0, 6).flat().map(v => String(v ?? ''))];
  for (const t of text) for (const m of t.matchAll(/(?:utm[\s_-]*(?:27|83|84)[\s_-]+|utm[\s_-]*(?:zone)?[\s_-]*|zone[\s_-]*)(\d{1,2})(?!\d)/gi)) if (+m[1] >= 7 && +m[1] <= 22) said.add(+m[1]);
  return said.size === 1 ? [...said][0] : 0;
}
// The zone for a table of eastings and northings that has no zone column: { zone, how }. how is 'named' where the file
// says it, 'near' where one zone puts the places beside the box at [lon, lat], and 'ask' where nothing settles it: the
// same numbers are a real place in every zone.
const BESIDE = 60;                                                   // kilometres
export function zoneFor(rows, name, zone, [lon, lat]) {
  const named = zoneNamed(rows, name); if (named) return { zone: named, how: 'named' };
  const sign = zone < 0 ? -1 : 1, base = zone > 100 ? 100 : 0, num = Math.abs(zone) % 100;
  let best = null;
  for (const n of [num, num - 1, num + 1]) {
    if (n < 1 || n > 60) continue;
    const z = sign * (base + n);
    const at = placeTable(rows, z).items.map(it => it.rings[0][0]), mid = k => at.map(p => p[k]).sort((a, b) => a - b)[at.length >> 1];
    const km = 111.2 * Math.hypot((mid(0) - lon) * Math.cos(lat * Math.PI / 180), mid(1) - lat); if (km <= BESIDE && (!best || km < best.km)) best = { zone: z, how: 'near', km };
  }
  return best ? { zone: best.zone, how: 'near' } : { zone, how: 'ask' };
}

export async function readUserFile(file, zone) {
  const name = file.name.replace(/\.[^.]+$/, ''), kind = /\.([^.]+)$/.exec(file.name)?.[1].toLowerCase();
  if (file.size > MOST) throw new Error('it is over 100 MB.');
  if (kind === 'kml') return { name, items: some(readKmlText(await readText(file))) };
  if (kind === 'kmz') {
    const zip = await Unzip.loadAsync(await file.arrayBuffer()), kmls = Object.keys(zip.files).filter(n => /\.kml$/i.test(n));
    if (!kmls.length) throw new Error('there is no KML inside it.');
    return { name, items: some(readKmlText(await zip.file(kmls.find(n => /(^|\/)doc\.kml$/i.test(n)) || kmls[0]).async('string'))) };
  }
  if (kind === 'xls') throw new Error('it is the old Excel format. Save it as .xlsx, then add it again.');
  let rows;
  if (kind === 'xlsx' || kind === 'xlsm') rows = bestSheet(await readWorkbook(await file.arrayBuffer(), Unzip)).sheet?.rows || [];
  else if (['csv', 'tsv', 'txt'].includes(kind)) rows = readDelimited(await readText(file));
  else throw new Error('only KML, KMZ, CSV and Excel files open here.');
  return { name, rows, ...placeTable(rows, zone) };
}
const some = items => { if (!items.length) throw new Error('there are no places in it.'); return items; };
// [west, south, east, north] of some items.
export function boundsOf(items) {
  const b = [180, 90, -180, -90];
  for (const it of items) for (const r of it.rings) for (const [x, y] of r) { b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], y); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], y); }
  return b;
}
