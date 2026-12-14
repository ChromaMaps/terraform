// Terraform build worker: runs coverage checks, grid builds and mesh arrays off the main thread.
// One worker per page, so opened COGs and thumbnails stay cached between calls.
import * as TC from './terrain-core.js?v=0.2.1';

const send = (msg, transfer) => postMessage(msg, transfer || []);

onmessage = async ({ data: { id, cmd, frame, opts = {} } }) => {
  try {
    if (cmd === 'coverage') {
      send({ id, ok: true, result: await TC.checkCoverage(frame, opts) });
    } else if (cmd === 'build') {
      const g = await TC.buildGrid(frame, { ...opts, onStep: (step, state, detail) => send({ id, step: [step, state, detail] }) });
      send({ id, step: ['mesh', 'run'] });
      const hs = TC.hillshade(g, { exaggeration: 1.5 });
      const m = TC.meshArrays(g);
      send({ id, step: ['mesh', 'done', `${(m.index.length / 3 / 1e6).toFixed(2)} M triangles`] });
      const buffers = [g.z.buffer, hs.buffer, m.pos.buffer, m.nor.buffer, m.uv.buffer, m.index.buffer, m.wallPos.buffer, m.wallNor.buffer];
      send({ id, ok: true, result: { grid: g, hs, mesh: m } }, buffers);
    } else throw new Error(`Unknown command ${cmd}`);
  } catch (err) {
    send({ id, ok: false, error: err.message || String(err) });
  }
};
