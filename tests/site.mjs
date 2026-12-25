// A small made-up site for tests: sloping ground, a lidar surface, and buildings whose right answer is known.
// Used by tests/context-core.mjs and, in a real browser, by tests/browser/worker.js.
const SIZE = 600, CELL = 2;
export const ground = (x, z) => 800 + x * 0.008 - z * 0.006;
// Local metres: centre x and z, width, depth, height. `from` says which sources know the building.
export const BUILDINGS = {
  mapped:   { x: -120, z: -80, w: 24, d: 14, h: 8, from: ['map', 'nrcan'] },         // both draw it: one building, not two
  rowWest:  { x: -90, z: 60, w: 14, d: 12, h: 6, from: ['map'] },
  rowEast:  { x: -73, z: 60, w: 14, d: 12, h: 6, from: ['map'] },
  rowJoined:{ x: -81.5, z: 60, w: 31, d: 12, h: 0, from: ['nrcan'] },                 // one outline over the two above
  longShed: { x: 0, z: -200, w: 60, d: 8, h: 6, from: ['map'] },
  acrossShed:{ x: 20, z: -195, w: 14, d: 26, h: 0, from: ['nrcan'] },                 // 31% on top of the shed, but no centre or corner inside it
  missing:  { x: 110, z: -90, w: 20, d: 14, h: 7, from: ['nrcan'] },                  // only NRCan has it
  gone:     { x: 140, z: 90, w: 20, d: 14, h: 0, from: ['nrcan'] },                   // the lidar shows bare ground
  trailer:  { x: 60, z: 120, w: 3, d: 16, h: 4, from: ['nrcan'] },
  unmapped: { x: -160, z: 130, w: 18, d: 14, h: 5, from: [] },                        // only the lidar shows it
};
export const at = (list, b) => list.findIndex(p => Math.hypot(p[0] - b.x, p[1] - b.z) < 4);

export function site(TC, Footprints) {
  const frame = TC.makeFrame({ lat: 54.402, lon: -116.806, width: SIZE, height: SIZE, shape: 'rect' }), n = SIZE / CELL;
  const z = new Float32Array(n * n), dsm = new Float32Array(n * n), c = (n - 1) / 2; let zmin = Infinity, zmax = -Infinity;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = (i - c) * CELL, y = (j - c) * CELL, v = ground(x, y);
    const b = Object.values(BUILDINGS).find(q => q.h && Math.abs(x - q.x) <= q.w / 2 && Math.abs(y - q.z) <= q.d / 2);
    z[j * n + i] = v; dsm[j * n + i] = v + (b ? b.h : 0); zmin = Math.min(zmin, v); zmax = Math.max(zmax, v);
  }
  const g = { z, nx: n, ny: n, cell: CELL, zone: frame.zone, x0: frame.xmin, y0: frame.ymax, zmin, zmax, frame, projects: [], tiles: [], usTiles: [], lidarShare: 1, source: 'HRDEM lidar' };
  const ring = b => [[-1, -1], [1, -1], [1, 1], [-1, 1], [-1, -1]].map(([u, v]) =>
    TC.fromUTM(g.zone, b.x + u * b.w / 2 + g.x0 + CELL / 2 + c * CELL, g.y0 - CELL / 2 - c * CELL - (b.z + v * b.d / 2)));
  const pick = s => Object.entries(BUILDINGS).filter(([, b]) => b.from.includes(s));
  const layer = pick('map').map(([id, b]) => ({ properties: { id, height: 3 }, toGeoJSON: () => ({ geometry: { type: 'Polygon', coordinates: [ring(b)] } }) }));
  const late = v => ({ ready: true, late: Promise.resolve(v) });
  const sources = [[{ vt: { layers: { building: { length: layer.length, feature: i => layer[i] } } }, osm: null, alternate: null, z: 14, x: 0, y: 0 }],
    late({ roofs: new Footprints(), features: [] }), [], [], late({}), [], late(pick('nrcan').map(([, b]) => ({ ring: ring(b), height: b.h || 5 })))];
  return { g, dsm, sources: Promise.resolve(sources) };
}

// Roads and water in the packed form the viewer reads: one pipeline through the middle, crossed by a road and a stream.
export function lines() {
  const list = [[6, [[-280, 0], [0, 0], [280, 0]]], [1, [[50, -280], [50, 280]]], [2, [[-40, -280], [-40, 280]]]];
  const lp = new Float32Array(list.flatMap(l => l[1].flat())), ls = new Uint32Array(list.length + 1); list.forEach((l, i) => { ls[i + 1] = ls[i] + l[1].length; });
  return { lp, ls, lk: Uint8Array.from(list, l => l[0]), lw: new Float32Array(list.length).fill(5), lb: new Uint8Array(list.length),
    lprops: [{ lic: '12345', line: '1', co: 'Test Pipelines', sub: 'Natural Gas', st: 'Operating' }, null, null],
    pp: new Float32Array(0), rs: new Uint32Array(1), rpoly: new Uint32Array(0), pk: new Uint8Array(0), names: [], partial: false, stats: { lines: 3, polys: 0, pipelines: 1 } };
}
