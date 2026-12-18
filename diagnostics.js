// Local, bounded counters. No URLs, coordinates, stack traces or provider payloads.
// Count distinct backing buffers in the primary terrain mesh packet.
export function meshBytes(mesh) {
  const buffers=new Set();
  let bytes=0;
  for(const a of Object.values(mesh || {})) {
    if(!ArrayBuffer.isView(a) || buffers.has(a.buffer)) continue;
    bytes+=a.buffer.byteLength;
    buffers.add(a.buffer);
  }
  return bytes;
}

export function monitor(clock = () => performance.now()) {
  const events = [], intervals = [];
  let started, previous, builds = 0, failures = 0, losses = 0, terrainMs = null, contextMs = null;
  function record(kind) {
    if (kind === 'build') {
      started = clock();
      intervals.length = 0;
      previous = undefined;
      terrainMs = contextMs = null;
    }
    if (kind === 'terrain') {
      builds++;
      terrainMs = Math.round(clock() - started);
    }
    if (kind === 'context' && started!=null && contextMs==null) contextMs=Math.round(clock()-started);
    if (kind === 'build failed') failures++;
    if (kind === 'graphics lost') losses++;
    events.push({kind, ms: Math.round(clock())});
    if (events.length > 24) events.shift();
  }
  function frame(moving, now) {
    if (moving && previous != null && now > previous) {
      intervals.push(Math.round(now - previous));
      if (intervals.length > 120) intervals.shift();
    }
    previous = moving ? now : undefined;
  }
  function snapshot() {
    const sorted = [...intervals].sort((a,b) => a-b);
    return {builds, failures, losses, terrainMs, contextMs, samples: sorted.length,
      p95Ms: sorted[Math.ceil(sorted.length * .95)-1] ?? null, events: events.slice()};
  }
  return {record, frame, snapshot};
}

export function attachDiagnostics(renderer, version, sceneStats) {
  const log = monitor();
  // An interrupted build can also mean a normal reload. Never infer a crash from it.
  const key='terraform.lastStage';
  const stages=['build','terrain','build failed','graphics lost','graphics restored',
    'worker failed','script error','unhandled rejection'];
  let previousStage=null;
  try {
    const value=sessionStorage.getItem(key);
    if (stages.includes(value)) previousStage=value;
    sessionStorage.removeItem(key);
  } catch { /* Storage may be disabled. */ }
  function record(kind) {
    log.record(kind);
    if (stages.includes(kind)) {
      try { sessionStorage.setItem(key,kind); } catch { /* Counters still work. */ }
    }
  }
  const panel = document.getElementById('performancePanel');
  const heap = () => performance.memory?.usedJSHeapSize;
  function snapshot() {
    const {memory, render} = renderer.info;
    return {version, previousStage, ...log.snapshot(), ...sceneStats(), ...memory,
      calls: render.calls, triangles: render.triangles,
      heapMiB: heap() ? Math.round(heap()/1048576) : null,
      canvas: [renderer.domElement.width, renderer.domElement.height]};
  }
  function refresh() {
    const s = snapshot();
    panel.querySelector('output').textContent = [
      `Builds ${s.builds} · Failed ${s.failures} · GL losses ${s.losses}`,
      `Terrain ${s.terrainMs ?? '–'} ms · Layers ${s.contextMs ?? '–'} ms`,
      `Orbit p95 ${s.p95Ms ?? '–'} ms`,
      `${s.triangles.toLocaleString()} triangles · ${s.calls} draws`,
      `${s.geometries} geometries · ${s.textures} textures`,
      `Terrain buffers ${(s.terrainBytes/1048576).toFixed(1)} MiB`,
      s.heapMiB == null ? 'JS heap unavailable' : `JS heap ≈ ${s.heapMiB} MiB`
    ].join('\n');
  }
  let timer;
  panel.ontoggle = () => {
    clearInterval(timer);
    if (panel.open) {
      refresh();
      timer = setInterval(() => { if (panel.getClientRects().length) refresh(); }, 1000);
    }
  };
  panel.querySelector('button').onclick = () => {
    const a = document.createElement('a');
    a.download = 'terraform-performance.json';
    a.href = URL.createObjectURL(new Blob([JSON.stringify(snapshot(),null,2)],{type:'application/json'}));
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  };
  window.addEventListener('error', () => record('script error'));
  window.addEventListener('unhandledrejection', () => record('unhandled rejection'));
  document.addEventListener('visibilitychange', () => log.frame(false));
  return {...log,record,snapshot};
}
