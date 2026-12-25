import {readRange,NO_STORE} from './read-range.js?v=5.15.0';
// Terraform chunked source — a PMTiles archive split into parts (GitHub Pages allows files up to 100 MB),
// read as one file. A manifest lists the parts in order: { total, parts: [{ url, size }] } (see data/pipelines.json).
// Each byte range is read from the part or parts it falls in, with HTTP range requests.
//   const src = await ChunkedSource.open('./data/pipelines.json');  new PMTiles(src)

export class ChunkedSource {
  constructor(key, parts) {
    this.key = key; this.parts = []; let start = 0;
    for (const p of parts) { this.parts.push({ url: p.url, start, end: start + p.size }); start += p.size; }
    this.total = start;
  }
  static async open(manifestUrl) {
    const r = await fetch(manifestUrl,{signal:AbortSignal.timeout(12000)}); if (!r.ok) throw new Error(`No pipelines manifest (HTTP ${r.status})`);
    const m = await r.json();
    return new ChunkedSource(manifestUrl, m.parts.map(p => ({ url: new URL(p.url, new URL(manifestUrl, globalThis.location?.href)).href, size: p.size })));
  }
  getKey() { return this.key; }
  async getBytes(offset, length, signal) {
    if(!length || offset>=this.total) return {data:new ArrayBuffer(0)};
    const end = Math.min(offset + length, this.total), out = new Uint8Array(Math.max(0, end - offset));
    await Promise.all(this.parts.filter(p => p.end > offset && p.start < end).map(async p => {
      const a = Math.max(offset, p.start) - p.start, b = Math.min(end, p.end) - p.start;   // [a, b) within the part
      const r = await fetch(p.url, { ...NO_STORE, headers: { Range: `bytes=${a}-${b - 1}` }, signal:signal ? AbortSignal.any([signal,AbortSignal.timeout(20000)]) : AbortSignal.timeout(20000) });
      const buf=await readRange(r,a,b-a);
      out.set(new Uint8Array(buf),p.start+a-offset);
    }));
    return { data: out.buffer };
  }
}

// One file on a server that answers byte ranges, for PMTiles: pieces arrive side by side (see read-range.js).
export class RangeSource {
  constructor(url) { this.url = url; }
  getKey() { return this.url; }
  async getBytes(offset, length, signal) {
    const limit = AbortSignal.timeout(20000);
    const r = await fetch(this.url, { ...NO_STORE, headers: { Range: `bytes=${offset}-${offset + length - 1}` }, signal: signal ? AbortSignal.any([signal, limit]) : limit });
    return { data: await readRange(r, offset, length, { allowEOF: true }) };
  }
}
