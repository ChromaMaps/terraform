// Terraform build worker: coverage checks, grid builds, mesh arrays and context data, off the main thread.
// One worker per page, so opened COGs, thumbnails and vector tiles stay cached between calls.
//
// A build answers three times:
//   1. a quick preview (about 8 m cells) as a `partial` message, so the 3D view opens at once;
//   2. the full-detail ground model (the job's result);
//   3. extras (lidar surface model and the 30 m comparison grid), fetched with cmd 'extras'.
import * as TC from './terrain-core.js?v=0.5.4';

const send = (msg, transfer) => postMessage(msg, transfer || []);
let last = null, extrasP = null, CC = null;

function meshPack(g) {
  const hs = TC.hillshade(g, { exaggeration: 1.5 }), m = TC.meshArrays(g);
  return { hs, m, buffers: [g.z.buffer, hs.buffer, m.pos.buffer, m.nor.buffer, m.uv.buffer, m.index.buffer, m.wallPos.buffer, m.wallNor.buffer] };
}

onmessage = async ({ data: { id, cmd, frame, opts = {} } }) => {
  try {
    if (cmd === 'coverage') {
      send({ id, ok: true, result: await TC.checkCoverage(frame, opts) });   // opts.maxCells: the page's detail

    } else if (cmd === 'build') {
      extrasP = null; last = null;
      // Context downloads (buildings, roads, water, cutlines) need only the frame: start them now, beside the lidar.
      import('./context-core.js?v=0.5.4').then(m => { CC = m; m.prefetch(frame); }).catch(() => {});
      const onStep = (step, state, detail) => send({ id, step: [step, state, detail] });
      const full = TC.buildGrid(frame, { ...opts, onStep });
      // Preview on the side: coarse cells read from the files' overviews, a few hundred KB.
      const span = Math.max(frame.width, frame.height);
      const preview = opts.preview === false ? null : TC.buildGrid(frame, { coverage: opts.coverage, cell: Math.max(6, Math.round(span / 220)) })
        .then(g => { delete g.xy; const p = meshPack(g); send({ id, partial: { grid: g, hs: p.hs, mesh: p.m } }, p.buffers); })
        .catch(() => {});
      const g = await full;
      await preview;                                                // keep the order: preview, then full
      send({ id, step: ['mesh', 'run'] });
      const xy = g.xy; delete g.xy;                                // projected cells stay here, for the extras
      last = { ...g, z: g.z.slice(), xy };
      const ponds = TC.findPonds(g);
      const p = meshPack(g);
      send({ id, step: ['mesh', 'done', `${(p.m.index.length / 3 / 1e6).toFixed(2)} M triangles`] });
      send({ id, ok: true, result: { grid: g, hs: p.hs, mesh: p.m, ponds } }, [...p.buffers, ponds.mask.buffer]);
      // Extras start at once; the page asks for them with cmd 'extras'.
      const base = last;
      extrasP = TC.buildExtras(base, { onStep: (s, st, d) => send({ id: 0, extrasProgress: d }) }).then(x => { if (last === base) Object.assign(last, x); return x; });

    } else if (cmd === 'extras') {
      if (!extrasP) throw new Error('Build a model first');
      const g = last, { dsm, z30 } = await extrasP;
      let mesh30 = null, hs30 = null; const buffers = [];
      if (z30) {
        mesh30 = TC.meshArrays(g, { z: z30 }); hs30 = TC.hillshade(g, { exaggeration: 1.5, z: z30 });
        buffers.push(mesh30.pos.buffer, mesh30.nor.buffer, mesh30.uv.buffer, mesh30.index.buffer, mesh30.wallPos.buffer, mesh30.wallNor.buffer, hs30.buffer);
      }
      send({ id, ok: true, result: { dsm: dsm ? dsm.slice() : null, z30: z30 ? z30.slice() : null, mesh30, hs30 } }, buffers);

    } else if (cmd === 'setPipelines') {
      CC ??= await import('./context-core.js?v=0.5.4');
      send({ id, ok: true, result: CC.setPipelinesFile(opts.file || null) });

    } else if (cmd === 'context') {
      if (!last) throw new Error('Build a model first');
      CC ??= await import('./context-core.js?v=0.5.4');
      const [lw, b] = await Promise.all([
        CC.linesAndWater(last).catch(err => ({ error: err.message })),
        (extrasP || Promise.resolve({})).then(() => CC.buildings(last, { dsm: last.dsm })).catch(err => ({ error: err.message })),
      ]);
      const buffers = [];
      if (b.pts) buffers.push(b.pts.buffer, b.starts.buffer, b.base.buffer, b.height.buffer, b.type.buffer, b.params.buffer);
      if (lw.lp) buffers.push(lw.lp.buffer, lw.ls.buffer, lw.lk.buffer, lw.lw.buffer, lw.pp.buffer, lw.rs.buffer, lw.rpoly.buffer, lw.pk.buffer);
      send({ id, ok: true, result: { buildings: b, lines: lw } }, buffers);

    } else throw new Error(`Unknown command ${cmd}`);
  } catch (err) {
    send({ id, ok: false, error: err.message || String(err) });
  }
};
