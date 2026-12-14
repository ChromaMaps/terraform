// Terraform build worker: runs coverage checks, grid builds, mesh arrays and context data off the main thread.
// One worker per page, so opened COGs, thumbnails and vector tiles stay cached between calls.
import * as TC from './terrain-core.js?v=0.3.0';

const send = (msg, transfer) => postMessage(msg, transfer || []);
let last = null;                                                    // copy of the last grid, for context requests
let CC = null;                                                      // context-core, loaded on first use

onmessage = async ({ data: { id, cmd, frame, opts = {} } }) => {
  try {
    if (cmd === 'coverage') {
      send({ id, ok: true, result: await TC.checkCoverage(frame, opts) });
    } else if (cmd === 'build') {
      const g = await TC.buildGrid(frame, { ...opts, dsm: true, compare: true, onStep: (step, state, detail) => send({ id, step: [step, state, detail] }) });
      send({ id, step: ['mesh', 'run'] });
      last = { ...g, z: g.z.slice(), dsm: g.dsm ? g.dsm.slice() : null };
      const hs = TC.hillshade(g, { exaggeration: 1.5 });
      const m = TC.meshArrays(g);
      let m30 = null, hs30 = null;
      if (g.z30) { m30 = TC.meshArrays(g, { z: g.z30 }); hs30 = TC.hillshade(g, { exaggeration: 1.5, z: g.z30 }); }
      send({ id, step: ['mesh', 'done', `${(m.index.length / 3 / 1e6).toFixed(2)} M triangles`] });
      const buffers = [g.z.buffer, hs.buffer, m.pos.buffer, m.nor.buffer, m.uv.buffer, m.index.buffer, m.wallPos.buffer, m.wallNor.buffer];
      if (m30) buffers.push(m30.pos.buffer, m30.nor.buffer, m30.uv.buffer, m30.index.buffer, m30.wallPos.buffer, m30.wallNor.buffer, hs30.buffer, g.z30.buffer);
      if (g.dsm) buffers.push(g.dsm.buffer);
      send({ id, ok: true, result: { grid: g, hs, mesh: m, mesh30: m30, hs30 } }, buffers);
    } else if (cmd === 'context') {
      if (!last) throw new Error('Build a model first');
      CC ??= await import('./context-core.js?v=0.3.0');
      const [b, w] = await Promise.all([
        CC.buildings(last, { dsm: last.dsm }).catch(err => ({ error: err.message })),
        CC.linesAndWater(last).catch(err => ({ error: err.message })),
      ]);
      const buffers = [];
      if (b.pts) buffers.push(b.pts.buffer, b.starts.buffer, b.base.buffer, b.height.buffer);
      if (w.lp) buffers.push(w.lp.buffer, w.ls.buffer, w.lk.buffer, w.lw.buffer, w.pp.buffer, w.rs.buffer, w.rpoly.buffer, w.pk.buffer);
      send({ id, ok: true, result: { buildings: b, lines: w } }, buffers);
    } else throw new Error(`Unknown command ${cmd}`);
  } catch (err) {
    send({ id, ok: false, error: err.message || String(err) });
  }
};
