// Can a browser really use each elevation source? Checks one small request per source: it answers, allows other sites
// (CORS), and returns a file rather than an error page. Runs on GitHub, where every host is reachable.
//   node tools/probe-sources.mjs [--candidates]
import { readFileSync } from 'node:fs';
const all = JSON.parse(readFileSync(new URL('../automation/sources.json', import.meta.url))).sources;
const list = all.filter(s => s.probe && (process.argv.includes('--candidates') ? s.status === 'candidate' : s.status === 'live'));
const out = [];
for (const s of list) {
  const t = Date.now(); let r = { id: s.id };
  try {
    const res = await fetch(s.probe, { headers: { Origin: 'https://chromamaps.github.io', ...(s.range ? { Range: 'bytes=0-65535' } : {}) }, signal: AbortSignal.timeout(30000) });
    const type = res.headers.get('content-type') || '', cors = res.headers.get('access-control-allow-origin'), body = Buffer.from(await res.arrayBuffer());
    const file = /^(II|MM)/.test(body.toString('latin1', 0, 2)) || body.toString('latin1', 1, 4) === 'PNG' || body.toString('latin1', 8, 12) === 'WEBP', json = /json/.test(type);
    r = { ...r, http: res.status, cors: cors || 'none', type: type.split(';')[0], kB: Math.round(body.length / 1024), ms: Date.now() - t, ok: res.ok && !!cors && (file || (!!s.json && json)) };
    if (!r.ok) r.says = body.toString('utf8', 0, 160).replace(/\s+/g, ' ');
  } catch (e) { r = { ...r, ok: false, says: String(e.cause?.code || e.message).slice(0, 120) }; }
  out.push(r);
}
console.log(JSON.stringify(out));
process.exit(out.every(r => r.ok) || process.argv.includes('--candidates') ? 0 : 1);
