import {patchPlan,blendPatch,patchHeight} from './detail-terrain.js?v=5.16.0';
import {overviewIndices,motionIndices,wideMotion} from './render-budget.js?v=5.16.0';
import {cityGrid} from './city-stream.js?v=5.16.0';
import {regional} from './regional.js?v=5.16.0';
import {surveySurface} from './alberta.js?v=5.16.0';
import { readFootprints } from './building-data.js?v=5.16.0';
let localFootprints=null;
// Terraform build worker: coverage checks, grid builds, mesh arrays and context data, off the main thread.
// One worker per page, so opened COGs, thumbnails and vector tiles stay cached between calls.
//
// A build answers up to three times:
//   1. a quick preview (about 8 m cells) as a `partial` message, so the 3D view opens at once;
//   2. the full-detail ground model (the job's result);
//   3. the 30 m comparison grid, with cmd 'extras'.
// The lidar surface model (building and tree heights) is read only when the context step asks for it,
// at 2 m unless the page asks for the grid's own cell.
// A site built before opens from the site store (IndexedDB): no download, no decoding.
import * as TC from './terrain-core.js?v=5.16.0';
import * as SS from './site-store.js?v=5.16.0';
import { cacheStats, clearCache } from './cog-lite.js?v=5.16.0';
import { terrainOcclusion } from './terrain-mesh.js?v=5.16.0';
import { contourSheets } from './contour-stack.js?v=5.16.0';

const send = (msg, transfer) => postMessage(msg, transfer || []);
let last = null, z30P = null, surf = null, CC = null, pipesLoaded = false;
// Bump when buildings, roads or water are made differently: saved context from older versions is then rebuilt.
const CTX_VERSION = 40;

function startBuildingSources(g) {
  const pending=import('./context-core.js?v=5.16.0').then(m=>m.buildingSources(g));
  // If terrain fails or gets replaced, the download may never be awaited.
  pending.catch(()=>{});
  return pending;
}

function meshPack(g, withOcclusion = false) {
  const hs = TC.hillshade(g, { exaggeration: 1.5 }), m = TC.meshArrays(g,{compact:true});
  const buffers = [g.z.buffer, hs.buffer, m.pos.buffer, m.nor.buffer, m.uv.buffer, m.index.buffer, m.wallPos.buffer, m.wallNor.buffer];
  if (withOcclusion) {
    m.occlusion = terrainOcclusion(g);
    buffers.push(m.occlusion.buffer);
  }
  return { hs, m, buffers };
}
const GRID_FIELDS = ['nx', 'ny', 'cell', 'zone', 'x0', 'y0', 'zmin', 'zmax', 'projects', 'tiles', 'usTiles', 'lidarShare', 'satShare', 'source', 'via'];
const pickGrid = g => Object.fromEntries(GRID_FIELDS.map(k => [k, g[k]]));

// Lidar surface model on the current grid at `cell` metres, read once per cell size (and saved with the site).
function surface(cell) {
  const g = last; if (!TC.hasSurface(g)) return Promise.resolve(null);
  cell = Math.max(g.cell, cell);
  if (surf?.g === g && surf.cell === cell) return surf.p;
  const saved = g.saved?.dsm?.cell === cell ? g.saved.dsm.data : null;
  if (saved && g.saved?.dsm?.provider) g.surfaceProvider = g.saved.dsm.provider;
  const prefetched=g.earlySurface?.cell===cell ? g.earlySurface.prefetched : null;
  g.earlySurface=null;
  const p = saved ? Promise.resolve(saved) : TC.buildSurface(g, { cell, prefetched, onStep: (s, st, d) => send({ id: 0, extrasProgress: `Lidar surface (${cell} m)… ${d}` }) })
    .then(dsm => { if (dsm) SS.patch(g.key, { dsm: { cell, provider: g.surfaceProvider || '', data: dsm.slice() } }); return dsm; });
  surf = { g, cell, p };
  return p;
}

onmessage = async ({ data: { id, cmd, frame, opts = {} } }) => {
  try {
    if (cmd === 'coverage') {
      send({ id, ok: true, result: await TC.checkCoverage(frame, opts) });   // opts.maxCells: the page's detail
      import('./context-core.js?v=5.16.0').catch(() => {});          // the buildings and roads code, ready before Build

    } else if (cmd === 'ground') {                                  // the frame's ground in shades, for the map before Build
      const span = Math.max(frame.width, frame.height), g = regional(frame) ? await TC.overviewGrid(frame, { preview: true }) : await TC.buildGrid(frame, { coverage: opts.coverage, cell: Math.max(4, Math.round(span / 500)), source: opts.source });
      const hs = TC.hillshade(g, { exaggeration: 1.5 });
      send({ id, ok: true, result: { grid: { ...pickGrid(g), z: g.z }, hs } }, [g.z.buffer, hs.buffer]);

    } else if (cmd === 'build') {
      z30P = null; surf = null; last = null;
      const key = SS.siteKey(frame, opts.maxCells || 1024);
      const onStep = (step, state, detail) => send({ id, step: [step, state, detail] });
      let rec = opts.fresh ? null : await SS.getData(key);
      const meta = rec?.grid ? await SS.getMeta(key) : null;
      // Older snapshots lack US tile metadata. Rebuild stale unpinned grids.
      if (rec?.grid && !meta?.pinned && ((TC.inUS(frame) && rec.grid.usTiles===undefined) ||
        (TC.inNorth(frame) && rec.grid.satShare===undefined && !(rec.grid.lidarShare>=TC.SAT_BELOW)) ||
        (opts.source==='nrcan' && rec.grid.tiles?.length && rec.grid.via?.startsWith('Mapterhorn')))) rec=null;
      // Retry primary sources after a temporary outage. Respect pinned offline sites.
      if(rec?.grid?.source?.startsWith("Mapzen") && !meta?.pinned) rec=null;
      let g,buildingData,earlySurface,earlyLines,earlyStructures,earlyRoads=null;
      if (rec?.grid) {                                              // opened from the site store
        g = { ...rec.grid, z: new Float32Array(rec.grid.z), frame, ms: 0, fromStore: meta?.pinned ? 'field' : 'recent' };
        for (const s of ['find', 'read', 'fill', 'grid']) onStep(s, 'done', s === 'read' ? (meta?.pinned ? `Saved for field${meta.name ? `: ${meta.name}` : ''}` : 'Saved from an earlier build') : '');
        SS.touch(key);
      } else {
        // Context downloads (buildings, roads, water, cutlines) need only the frame: start them now, beside the lidar.
        import('./context-core.js?v=5.16.0').then(m => { CC = m; m.prefetch(frame); }).catch(() => {});
        // Once the grid dimensions are known, fetch municipal models and
        // footprints concurrently with elevation. Only the final grid does this.
        const full = TC.buildGrid(frame, { ...opts, onStep,
          onLayout:layout=>{
            buildingData=startBuildingSources(layout);
            earlyStructures=import('./context-core.js?v=5.16.0').then(m=>m.structureSources(layout)).catch(()=>null);
            earlyRoads={value:null,send:null};
            earlyLines=import('./context-core.js?v=5.16.0').then(m=>m.linesAndWater(layout,{onEarly:r=>{ earlyRoads.value=r; earlyRoads.send?.(r); }})).catch(()=>null);
            if(opts.surface && TC.hasSurface(layout)) {
              // Start NRCan surface windows or global open DSMs now. Final ground masking waits for terrain.
              const cell=opts.surface===1 ? layout.cell : Math.max(2,layout.cell);
              earlySurface={cell,prefetched:TC.prefetchSurface(layout,cell)};
            }
          }
        });
        // Preview on the side: coarse cells read from the files' overviews, a few hundred KB.
        const span = Math.max(frame.width, frame.height);
        let pending=true;
        if(opts.preview!==false) (span>=1500 ? TC.overviewGrid(frame,{preview:true}) :
          TC.buildGrid(frame, { coverage: opts.coverage, cell: Math.max(6, Math.round(span / 220)) }))
          .then(g => { if(!pending) return; delete g.xy; const p = meshPack(g); send({ id, partial: { grid: g, hs: p.hs, mesh: p.m } }, p.buffers); })
          .catch(() => {});
        try { g=await full; } finally { pending=false; }  // a slow preview cannot delay or replace the result
      }
      send({ id, step: ['mesh', 'run'] });
      const xy = g.xy; delete g.xy;                                // projected cells stay here, for the extras
      const zKeep = rec?.grid?.z ?? g.z.slice();
      if (!rec?.grid) SS.patch(key, { grid: { ...pickGrid(g), z: zKeep } }, { frame, maxCells: opts.maxCells || 1024 });
      last = { ...g, z: zKeep, xy, key, saved: rec, buildingData, earlySurface, earlyLines, earlyStructures, earlyRoads };
      const ponds = regional(frame) ? {count:0,mask:new Uint8Array(0)} : TC.findPonds(g);
      const p = meshPack(g, !regional(frame));
      if(regional(frame)) {
        p.m.overview=overviewIndices(g,p.m.index.length);
        if(p.m.overview) p.buffers.push(p.m.overview.buffer);
      }
      // Keep the first drag off the main thread's grid traversal path.
      p.m.motion=motionIndices(g);
      if(p.m.motion) p.buffers.push(p.m.motion.buffer);
      const wide=!regional(frame) && p.m.motion && wideMotion(g);
      if(wide) {
        p.m.wideMotion=wide.index;
        p.m.wideError=wide.error;
        p.buffers.push(wide.index.buffer);
      }
      send({ id, step: ['mesh', 'done', `${(p.m.index.length / 3 / 1e6).toFixed(2)} M triangles`] });
      const savedImagery = rec?.imagery ? { blob: rec.imagery, meta: rec.imgMeta } : null;
      send({ id, ok: true, result: { grid: g, hs: p.hs, mesh: p.m, ponds, savedImagery } }, [...p.buffers, ponds.mask.buffer]);
      const base = last;
      z30P = regional(frame) ? Promise.resolve(null) : rec?.z30 ? Promise.resolve(rec.z30)
        : TC.buildZ30(base).then(z30 => { if (z30) SS.patch(key, { z30: z30.slice() }); return z30; });

    } else if (cmd === 'extras') {                                  // the 30 m comparison model
      if (!z30P) throw new Error('Build a model first');
      const g = last, z30 = await z30P;
      let mesh30 = null, hs30 = null; const buffers = [];
      if (z30) {
        mesh30 = TC.meshArrays(g, { z: z30, comparison: true, compact:true }); hs30 = TC.hillshade(g, { exaggeration: 1.5, z: z30 });
        buffers.push(mesh30.pos.buffer, mesh30.nor.buffer, hs30.buffer);
        if (mesh30.index) buffers.push(mesh30.index.buffer);
      }
      const heights = z30 ? z30.slice() : null;
      if (heights) buffers.push(heights.buffer);
      send({ id, ok: true, result: { z30: heights, mesh30, hs30 } }, buffers);

    } else if (cmd === 'contours') {                                // contour sheets, cut ahead of the first press
      if (!last || SS.siteKey(last.frame, 0) !== SS.siteKey(frame, 0) || last.nx !== opts.nx || last.ny !== opts.ny) throw new Error('Replaced by a new build');
      const r = contourSheets(last, opts.cut);
      send({ id, ok: true, result: r }, [r.field.h.buffer, ...r.sheets.flatMap(s => [s.pos.buffer, s.nor.buffer, s.lines.buffer])]);

    } else if (cmd === 'survey') {                                  // another lidar survey on the same grid, for comparison
      if (!last) throw new Error('Build a model first');
      const g=last;
      const p = (g.projects || []).find(q => q.id === opts.id); if (!p?.hrefs?.length) throw new Error('No files for that survey');
      const zs = await TC.buildSurvey(g, p.hrefs, { onStep: (s, st, d) => send({ id: 0, extrasProgress: `Lidar ${p.name}… ${d}` }) });
      if (!zs) throw new Error('That survey has no data in this frame');
      const mesh = TC.meshArrays(g, { z: zs, comparison: true, compact:true }), hs = TC.hillshade(g, { exaggeration: 1.5, z: zs });
      send({ id, ok: true, result: { z: zs, mesh, hs, survey: { id: p.id, name: p.name, year: p.year, date: p.date } } },
        [zs.buffer, mesh.pos.buffer, mesh.nor.buffer, mesh.index?.buffer, hs.buffer].filter(Boolean));

    } else if (cmd === 'footprints') {
      if (opts.file?.size > 25*1024*1024) throw Error('Clip the GeoJSON to your site first (25 MB maximum).');
      localFootprints=opts.file ? readFootprints(JSON.parse(await opts.file.text())) : null;
      send({ id, ok:true, result:localFootprints?.length || 0 });
    } else if (cmd === 'setPipelines') {
      CC ??= await import('./context-core.js?v=5.16.0');
      pipesLoaded = CC.setPipelinesFile(opts.file || null);
      send({ id, ok: true, result: pipesLoaded });

    } else if (cmd === 'city') {
      const parent=last;
      if (!parent || !regional(parent.frame)) throw Error('A regional grid is required');
      const {x,z}=opts, key=x+','+z+':'+(opts.fine!==false);
      const cache=parent.neighbourhoods ??= new Map();
      let packet=cache.get(key);
      if (packet) {
        cache.delete(key);
        cache.set(key,packet);
      } else {
        const grid=cityGrid(parent,{x,z},TC.fromUTM);
        CC ??= await import('./context-core.js?v=5.16.0');
        const plan=opts.fine!==false && patchPlan(parent,x,z);
        const fine=plan && Promise.race([TC.cityElevation(plan,grid.frame.lat).catch(()=>null),
          new Promise(resolve=>setTimeout(()=>resolve(null),4500))]);
        const sources=startBuildingSources(grid);
        const linesP=CC.linesAndWater(grid,{maskOnly:true}).catch(()=>null);
        const data=await fine;
        const patch=data && blendPatch(parent,{...plan,zoom:data.zoom},data.z);
        if(patch) for(let j=0;j<grid.ny;j++) for(let i=0;i<grid.nx;i++) {
          const value=patchHeight(patch,x+(i-(grid.nx-1)/2)*grid.cell,z+(j-(grid.ny-1)/2)*grid.cell);
          if(Number.isFinite(value)) grid.z[j*grid.nx+i]=value;
        }
        if(last!==parent) throw Error('Regional model replaced');
        const [buildings,lines,surface]=await Promise.all([
          CC.buildings(grid,{fit:false,sources}),
          linesP,
          surveySurface(grid,null).catch(()=>({dsm:null}))
        ]);
        if(last!==parent) throw Error('Regional model replaced');
        grid.dsm=surface.dsm;
        packet={grid,buildings,lines,patch};
        if (lines && !lines.partial && !buildings.retryCity && buildings.base.length) {
          cache.set(key,packet);
          if(cache.size>2) cache.delete(cache.keys().next().value);
        }
      }
      send({id,ok:true,result:packet});

    } else if (cmd === 'context') {
      // opts.surface: 0 (no lidar surface: buildings get source or default heights), 2 (2 m) or 1 (the grid's own cell).
      if (!last) throw new Error('Build a model first');
      if (regional(last.frame)) {
        const grid=last;
        let lines=grid.saved?.regionalLines;
        if (!lines) {
          CC ??= await import('./context-core.js?v=5.16.0');
          lines=await CC.linesAndWater(grid);
          if (last!==grid) throw Error('Replaced by a new build');
          if (!lines.partial) SS.patch(grid.key,{regionalLines:lines});
        }
        send({id,ok:true,result:{lines,buildings:{},structs:{list:[]},surfaceCell:0}});
        return;
      }
      const g = last, want = opts.surface ? (opts.surface === 1 ? g.cell : 2) : 0, fit = opts.fit !== false;
      const sources=g.buildingData ?? (g.saved?.ctx ? null : startBuildingSources(g));
      const linesReady=g.earlyLines,structuresReady=g.earlyStructures,roadsReady=g.earlyRoads;
      g.buildingData=g.earlyLines=g.earlyStructures=g.earlyRoads=null;
      if(!want) g.earlySurface=null;
      // Timings (ms from the start of this step) for the progress card and Model details.
      const t0=performance.now(), times={};
      const lap=(k,p)=>Promise.resolve(p).finally(()=>{ times[k]=Math.round(performance.now()-t0); });
      // Roads and water need no lidar surface: start them now and send them ahead, so they show while the
      // surface downloads and the buildings are fitted. A copy is sent; the final result carries them again.
      // OpenStreetMap roads, rail, land use and water come first (from their tiles alone); provincial hydrography,
      // cutlines and pipelines follow in the full set.
      let linesEarly=null, sentLines=false;
      const sendLines=(lines,stage)=>{ if(lines?.lp && last===g && !sentLines) { if(stage==='full') sentLines=true; send({id,partial:{lines,stage,ms:Math.round(performance.now()-t0)}}); } };
      if(!g.saved?.ctx || localFootprints) {
        CC ??= await import('./context-core.js?v=5.16.0');
        if(roadsReady) { if(roadsReady.value) sendLines(roadsReady.value,'osm'); else roadsReady.send=r=>sendLines(r,'osm'); }
        linesEarly=lap('roads',(linesReady?.then(lines=>lines || CC.linesAndWater(g,{onEarly:r=>sendLines(r,'osm')})) ?? CC.linesAndWater(g,{onEarly:r=>sendLines(r,'osm')})).catch(err => ({ error: err.message })));
        linesEarly.then(lines=>sendLines(lines,'full'));
      }
      if(sources) lap('footprints',sources).catch(()=>{});
      // The lidar surface can take seconds. Until it lands, show the buildings from their mapped outlines and heights.
      let surfaceIn=false;
      if(want && sources && !g.saved?.ctx) setTimeout(async()=>{
        try {
          if(surfaceIn || last!==g) return;
          CC ??= await import('./context-core.js?v=5.16.0');
          const buildings=await CC.buildings(g,{fit:false,surfaceCell:0,extra:localFootprints,sources,early:true});
          if(!surfaceIn && last===g && buildings.base.length) send({id,partial:{buildings,provisional:true}});
        } catch { /* the full step reports its own errors */ }
      },250);
      const sampled = want ? await surface(want).catch(() => null) : null;
      surfaceIn=true;
      // Some survey tiles contain no surface values in the selected frame.
      const original=sampled?.some(Number.isFinite)?sampled:null;
      if(last!==g) throw Error("Replaced by a new build");
      const {dsm,count,coverage}=want ? await surveySurface(g,original) : {dsm:null,count:0};
      if(want) times.surface=Math.round(performance.now()-t0);
      const cell = dsm ? Math.max(g.cell, want) : 0;
      const extra = localFootprints;
      const sc = !extra && g.saved?.ctx;
      let result;
      if (sc && sc.survey===coverage && sc.v === CTX_VERSION && sc.cell === cell && sc.fit === fit && (!pipesLoaded || sc.pipes)) { result = structuredClone(sc.data); times.saved = true; }   // saved with the site
      else {
        CC ??= await import('./context-core.js?v=5.16.0');
        const linesP=linesEarly ?? lap('roads',(linesReady?.then(lines=>lines || CC.linesAndWater(g)) ?? CC.linesAndWater(g)).catch(err => ({ error: err.message })));
        const buildingsP=lap('buildings',(async()=>{
          // NRCan's extra outlines and Edmonton's city data can take a few seconds more: show the fitted buildings first, then add them.
          if(sources) {
            const waiting=(await sources).filter(s=>s?.late), slow=()=>waiting.filter(s=>!s.ready).map(s=>s.name);
            if(slow().length) {
              const first=await CC.buildings(g,{dsm,surfaceCell:cell,fit,extra,sources,early:true});
              const names=[...new Set(slow())];
              if(last===g && first.base.length && names.length) send({id,partial:{buildings:first,provisional:true,fitted:names.join(' and ')}});
            }
          }
          return CC.buildings(g, { dsm, surfaceCell: cell, fit, extra, sources });
        })().catch(err => ({ error: err.message })));
        // Buildings go ahead too, so they show without waiting for towers, power lines and rides (Overpass is slow).
        buildingsP.then(buildings=>{ if(buildings?.pts && last===g) send({id,partial:{buildings,dsm,surfaceCell:cell,ms:Math.round(performance.now()-t0)}}); });
        const [lines, buildings, structs] = await Promise.all([
          linesP,
          buildingsP,
          lap('structures',Promise.resolve(structuresReady).then(sources=>CC.structures(g,{dsm,sources}))
            .catch(err=>({list:[],error:err.message}))),
        ]);
        result = { buildings, lines, structs };
        if (!extra && lines.lp && !lines.partial && buildings.pts && !buildings.retryCity && !structs.error) {
          const data = structuredClone(result);
          SS.patch(g.key, { ctx: { v: CTX_VERSION, survey:coverage, cell, fit, pipes: pipesLoaded, data } });
          if (g.saved) g.saved.ctx = { v: CTX_VERSION, survey:coverage, cell, fit, pipes: pipesLoaded, data };
        }
      }
      const b = result.buildings, lw = result.lines, buffers = [];
      if (b.pts) buffers.push(b.pts.buffer, b.starts.buffer, b.base.buffer, b.height.buffer, b.type.buffer, b.params.buffer, ...(b.params2 ? [b.params2.buffer] : []));
      if (lw.lp) buffers.push(lw.lp.buffer, lw.ls.buffer, lw.lk.buffer, lw.lw.buffer, ...(lw.lb ? [lw.lb.buffer] : []), lw.pp.buffer, lw.rs.buffer, lw.rpoly.buffer, lw.pk.buffer);
      const d = dsm ? dsm.slice() : null; if (d) buffers.push(d.buffer);
      send({ id, ok: true, result: { ...result, survey:count, dsm: d, surfaceCell: cell, surfaceProvider: g.surfaceProvider || '', times } }, buffers);

    } else if (cmd === 'storage') {
      const [tiles, sites, list] = await Promise.all([cacheStats(), SS.stats(), SS.list()]);
      send({ id, ok: true, result: { tiles, sites, list: list.map(({ key, name, frame, maxCells, pinned, bytes, savedAt, usedAt }) => ({ key, name, frame, maxCells, pinned, bytes, savedAt, usedAt })) } });

    } else if (cmd === 'clearTiles') {
      await clearCache(); send({ id, ok: true, result: true });

    } else if (cmd === 'removeSite') {
      await SS.remove(opts.key); send({ id, ok: true, result: true });

    } else throw new Error(`Unknown command ${cmd}`);
  } catch (err) {
    send({ id, ok: false, error: err.message || String(err) });
  }
};
