// Stands in for build-worker.js during tests/browser/start.mjs: same messages, made-up site, no downloads.
// Served at build-worker.js's own address, so these imports load the app's real modules.
import * as TC from './terrain-core.js';
import * as CC from './context-core.js';
import { Footprints } from './building-data.js';
import { site, lines } from './tests/site.mjs';
let S = null;
onmessage = async ({ data: { id, cmd } }) => {
  const ok = result => postMessage({ id, ok: true, result });
  try {
    if (cmd === 'build') { S = site(TC, Footprints); const { g } = S; ok({ grid: g, hs: TC.hillshade(g, { exaggeration: 1.5 }), mesh: TC.meshArrays(g, { compact: true }), ponds: { count: 0, mask: new Uint8Array(0) } }); }
    else if (cmd === 'extras') { const z30 = S.g.z.map(v => v + 1); ok({ z30, mesh30: TC.meshArrays(S.g, { z: z30, comparison: true, compact: true }), hs30: TC.hillshade(S.g, { exaggeration: 1.5, z: z30 }) }); }
    else if (cmd === 'context') ok({ buildings: await CC.buildings(S.g, { dsm: S.dsm, sources: S.sources }), lines: lines(), structs: { list: [], power: [], tracks: { ways: [], rides: [] } }, survey: 0, dsm: S.dsm.slice(), surfaceCell: S.g.cell, surfaceProvider: '', times: {} });
    else postMessage({ id, ok: false, error: 'offline test' });
  } catch (e) { postMessage({ id, ok: false, error: String(e.stack || e) }); }
};
