// What the ground maps are called, how each one is read at a spot, where the chosen ones meet, and the outline of one map
// to draw over the others. Numbers only: no page, no three.js. The viewer hands over each map as a "shape":
//   { kind:'grid', w, h, a }         one value per cell over the whole site, row 0 in the north
//   { kind:'areas', features }       outlines in the site's own UTM coordinates, each with a name
//   { kind:'lines', lines }          the same for lines
//   { kind:'image' }                 a picture from a map server: it can be looked at, not measured
// A place on the model is x metres east and z metres south of the middle of the site.

export const GROUPS = { ground: 'Ground', geology: 'Geology', water: 'Water', land: 'Land' };
export const MAPS = {
  slope:        { name: 'Slope angle', group: 'ground', about: 'How steep the ground is', colours: '7cb062 ecc244 e47c2e c63026' },
  twi:          { name: 'Wet ground', group: 'ground', about: 'Where water collects', colours: '4eced0 2684d6 183492' },
  insar:        { name: 'Ground movement', short: 'Movement', group: 'ground', about: 'Satellite radar, 40 m', colours: '1c3e80 4fd1c5 eeeeee e8a33a a5241d' },
  permafrost:   { name: 'Permafrost', group: 'ground', about: 'Extent and ground ice', colours: 'dcefee 9fd3da 5b9fb8' },
  surficial:    { name: 'Surface geology', short: 'Surface', group: 'geology', about: 'Soils at the surface', colours: 'e8c66a c9764b 8fa7c9 9db07f' },
  bedrock:      { name: 'Bedrock geology', short: 'Bedrock', group: 'geology', about: 'Rock under the soil', colours: '7f8f86 d8b56d' },
  bedrock_topo: { name: 'Bedrock surface', group: 'geology', about: 'Height of the rock', colours: '2b5a8c 6fb0a0 d9cf8a b5764a' },
  aggregate:    { name: 'Sand and gravel', group: 'geology', about: 'Mapped deposits', colours: 'e0a43a e9d9b6' },
  glacial:      { name: 'Glacial landforms', short: 'Landforms', group: 'geology', about: 'Ridges and channels', colours: '5d7fa8 c0a26b' },
  structures:   { name: 'Faults and folds', group: 'geology', about: 'Bedrock structures', colours: 'a02c4a e2dfd9' },
  soil:         { name: 'Soil properties', short: 'Soil', group: 'geology', about: 'ISRIC SoilGrids 250 m (clay, sand, silt, density)', colours: 'ece0c6 daa66c ba683e 7e3022' },
  flood:        { name: 'Flood', group: 'water', about: 'Susceptibility, and past floods', colours: '4cc9da 2980d6 302a94' },
  wetlands:     { name: 'Wetlands', group: 'water', about: 'Bog, fen, marsh and swamp', colours: 'ba8a48 6eae66 48bea2 3a98d6' },
  wildfire:     { name: 'Past wildfires', short: 'Wildfires', group: 'land', about: 'Burned areas by year', colours: 'a8844c d99234 e0522c' },
};
// Ready-made sets: the maps in order, and the two that start ticked. A map with no data at the site gives its place to the next.
export const SETS = {
  slope: ['Slope stability', ['slope', 'insar', 'surficial', 'twi', 'bedrock', 'flood', 'wildfire'], ['slope', 'insar']],
  river: ['River crossing', ['flood', 'slope', 'insar', 'surficial', 'bedrock_topo', 'twi', 'wetlands'], ['slope', 'flood']],
  rock:  ['Geology', ['surficial', 'bedrock', 'bedrock_topo', 'aggregate', 'glacial', 'structures', 'slope'], ['slope', 'surficial']],
  soft:  ['Soft and wet ground', ['twi', 'wetlands', 'insar', 'surficial', 'permafrost', 'flood', 'slope'], ['insar', 'twi']],
  fire:  ['After a wildfire', ['wildfire', 'slope', 'twi', 'surficial', 'insar', 'bedrock', 'flood'], ['slope', 'wildfire']],
};
export const SPARE = ['slope', 'twi', 'insar', 'surficial', 'bedrock', 'soil', 'flood', 'wetlands', 'aggregate', 'glacial', 'structures', 'bedrock_topo', 'permafrost', 'wildfire'];
// The chip beside a map's name: its own colours, side by side.
export const chipOf = id => { const c = MAPS[id].colours.split(' '), n = 100 / c.length; return `linear-gradient(90deg, ${c.map((h, i) => `#${h} ${Math.round(i * n)}% ${Math.round((i + 1) * n)}%`).join(', ')})`; };
export function fillSet(want, here, n = 7) {
  const out = want.filter(k => here.includes(k));
  for (const k of SPARE) if (out.length < n && here.includes(k) && !out.includes(k)) out.push(k);
  return out.slice(0, n);
}

// ---------- limits: what counts for a map in "Where they meet" ----------
export const LIMITS = {
  slope: { label: 'Steeper than', min: 1, max: 45, step: 1, value: 15, unit: ' deg' },
  twi:   { label: 'Wetness over', min: 4, max: 14, step: .5, value: 8, unit: '' },
  insar: { label: 'Moving over', min: 1, max: 15, step: .5, value: 3, unit: ' mm/yr' },
  flood: { label: 'Flood susceptibility over', min: 5, max: 95, step: 5, value: 20, unit: '%' },
  soil:  { label: 'Soil clay over', min: 5, max: 60, step: 5, value: 25, unit: '%' },
};
const NEAR = 50;                                                     // metres either side of a fault, fold or landform line
export const measurable = s => !!s && (s.kind !== 'image');
// The names of a map's units, the one that covers most of the site first.
export function units(s, box) {
  if (s?.kind !== 'areas') return [];
  const n = new Map(), w = 64, h = 64; for (const f of s.features) if (!n.has(f.name)) n.set(f.name, 0);
  for (const name of n.keys()) n.set(name, fillAreas(s.features.filter(f => f.name === name), box, w, h).reduce((a, v) => a + v, 0));
  return [...n].filter(([, c]) => c > 0).sort((a, b) => b[1] - a[1]).map(([k]) => k);
}
export function sayLimit(id, lim, unit) {
  const L = LIMITS[id], v = lim ?? L?.value, u = unit ? unit[0].toLowerCase() + unit.slice(1) : '';
  return { slope: `steeper than ${v} deg`, twi: 'collecting water', insar: `moving over ${v} mm/yr`, flood: `over ${v}% flood susceptibility`, surficial: `mapped as ${u}`, bedrock: `over ${u}`, permafrost: 'in permafrost',
    aggregate: 'on mapped sand or gravel', glacial: `within ${NEAR} m of a glacial landform`, structures: `within ${NEAR} m of a fault or fold`, soil: `soil over ${v}%`, wetlands: 'wetland', wildfire: 'burned in the past' }[id] || '';
}

// box: { x0, y0, W, H } = the site's west and north edges in UTM, and its size.
export const boxOf = g => ({ x0: g.x0, y0: g.y0, W: g.nx * g.cell, H: g.ny * g.cell });
// Even-odd fill, one test per cell centre along each row.
export function fillAreas(features, box, w, h, out = new Uint8Array(w * h)) {
  for (const f of features) for (let j = 0; j < h; j++) {
    const y = box.y0 - (j + .5) / h * box.H; if (y < f.by0 || y > f.by1) continue;
    const xs = [];
    for (const r of f.rings) for (let i = 0, k = r.length - 1; i < r.length; k = i++) { const [xa, ya] = r[i], [xb, yb] = r[k]; if ((ya > y) !== (yb > y)) xs.push(xa + (y - ya) / (yb - ya) * (xb - xa)); }
    xs.sort((a, b) => a - b);
    for (let q = 0; q + 1 < xs.length; q += 2) { const a = Math.max(0, Math.ceil((xs[q] - box.x0) / box.W * w - .5)), b = Math.min(w - 1, Math.floor((xs[q + 1] - box.x0) / box.W * w - .5)); for (let i = a; i <= b; i++) out[j * w + i] = 1; }
  }
  return out;
}
function nearLines(lines, box, w, h, reach) {
  const out = new Uint8Array(w * h), sx = w / box.W, sy = h / box.H, rx = reach * sx, ry = reach * sy;
  const dot = (px, py) => { for (let j = Math.max(0, Math.ceil(py - ry - .5)); j <= Math.min(h - 1, py + ry - .5); j++) for (let i = Math.max(0, Math.ceil(px - rx - .5)); i <= Math.min(w - 1, px + rx - .5); i++) if (((i + .5 - px) / rx) ** 2 + ((j + .5 - py) / ry) ** 2 <= 1) out[j * w + i] = 1; };
  for (const s of cutLines(lines.flatMap(l => l.paths), { ...box, x0: box.x0 - reach, y0: box.y0 + reach, W: box.W + 2 * reach, H: box.H + 2 * reach })) {
    const n = Math.max(1, Math.ceil(Math.hypot(s[2] - s[0], s[3] - s[1]) / (reach / 2))); for (let t = 0; t <= n; t++) dot((s[0] + (s[2] - s[0]) * t / n - box.x0) * sx, (box.y0 - s[1] - (s[3] - s[1]) * t / n) * sy);
  }
  return out;
}
// Straight pieces inside the box, in UTM. A line can be far longer than the site.
function cutLines(paths, box) {
  const X0 = box.x0, X1 = box.x0 + box.W, Y1 = box.y0, Y0 = box.y0 - box.H, out = [];
  for (const p of paths) for (let i = 0; i + 1 < p.length; i++) {
    const [ax, ay] = p[i], [bx, by] = p[i + 1], dx = bx - ax, dy = by - ay; let a = 0, b = 1;
    for (const [d, q] of [[-dx, ax - X0], [dx, X1 - ax], [-dy, ay - Y0], [dy, Y1 - ay]]) { if (!d) { if (q < 0) a = 2; } else { const t = q / d; if (d < 0) a = Math.max(a, t); else b = Math.min(b, t); } }
    if (a < b) out.push([ax + dx * a, ay + dy * a, ax + dx * b, ay + dy * b]);
  }
  return out;
}
const passes = { slope: (v, n) => v >= n, twi: (v, n) => v >= n, insar: (v, n) => Math.abs(v) >= n, flood: (v, n) => v >= n, soil: (v, n) => v >= n, wetlands: v => v >= 1 && v <= 5 };
// One byte per cell: 1 where the map counts. null when the map cannot be measured.
export function mask(id, s, box, w, h, { limit, unit } = {}) {
  if (!measurable(s)) return null;
  if (s.kind === 'areas') return fillAreas(unit ? s.features.filter(f => f.name === unit) : s.features, box, w, h);
  if (s.kind === 'lines') return nearLines(s.lines, box, w, h, NEAR);
  const out = new Uint8Array(w * h), ok = passes[id], n = limit ?? LIMITS[id]?.value;
  if (!ok) return null;
  for (let j = 0, k = 0; j < h; j++) { const q = Math.min(s.h - 1, ((j + .5) / h * s.h) | 0) * s.w; for (let i = 0; i < w; i++, k++) { const v = s.a[q + Math.min(s.w - 1, ((i + .5) / w * s.w) | 0)]; if (v === v && ok(v, n)) out[k] = 1; } }
  return out;
}
// How many of the masks count at each cell (0 outside the model), and the share of the model where all of them do.
export function meet(masks, land) {
  const n = masks[0]?.length || 0, count = new Uint8Array(n); let all = 0, area = 0;
  for (let k = 0; k < n; k++) { if (land && !land[k]) continue; area++; let c = 0; for (const m of masks) c += m[k]; count[k] = c; if (c === masks.length) all++; }
  return { count, all, area, share: area ? all / area : 0 };
}

// ---------- outlines, as pieces on the model: [x, z, x, z] ----------
export function edges(m, box, w, h) {
  const out = [], at = (i, j) => i >= 0 && j >= 0 && i < w && j < h ? m[j * w + i] : -1, sx = box.W / w, sz = box.H / h, X = i => (i + .5) * sx - box.W / 2, Z = j => (j + .5) * sz - box.H / 2;
  // marching squares between cell centres, halfway along each side
  for (let j = 0; j + 1 < h; j++) for (let i = 0; i + 1 < w; i++) {
    const c = at(i, j) | at(i + 1, j) << 1 | at(i + 1, j + 1) << 2 | at(i, j + 1) << 3; if (!c || c === 15) continue;
    const N = [X(i + .5), Z(j)], E = [X(i + 1), Z(j + .5)], S = [X(i + .5), Z(j + 1)], W = [X(i), Z(j + .5)];
    for (const [a, b] of { 1: [[W, N]], 2: [[N, E]], 3: [[W, E]], 4: [[E, S]], 5: [[W, N], [E, S]], 6: [[N, S]], 7: [[W, S]], 8: [[S, W]], 9: [[N, S]], 10: [[N, E], [S, W]], 11: [[E, S]], 12: [[W, E]], 13: [[N, E]], 14: [[W, N]] }[c]) out.push([...a, ...b]);
  }
  return out;
}
export function outline(id, s, box, { limit } = {}) {
  if (!measurable(s)) return [];
  if (s.kind === 'grid') { const k = Math.min(1, 320 / Math.max(s.w, s.h)), w = Math.max(2, Math.round(s.w * k)), h = Math.max(2, Math.round(s.h * k)); return edges(mask(id, s, box, w, h, { limit }), box, w, h); }
  const paths = s.kind === 'lines' ? s.lines.flatMap(l => l.paths) : s.features.flatMap(f => f.rings), cx = box.x0 + box.W / 2, cy = box.y0 - box.H / 2;
  return cutLines(paths, box).map(([a, b, c, d]) => [a - cx, cy - b, c - cx, cy - d]);
}

// ---------- reading a map at a spot: a few words ----------
const inRing = (x, y, r) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > y) !== (r[j][1] > y) && x < (r[j][0] - r[i][0]) * (y - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) c = !c; return c; };
export function areaAt(features, e, n) {
  for (let q = features.length - 1; q >= 0; q--) { const f = features[q]; if (e < f.bx0 || e > f.bx1 || n < f.by0 || n > f.by1) continue; let hit = false; for (const r of f.rings) if (inRing(e, n, r)) hit = !hit; if (hit) return f; }
  return null;
}
const WET = ['', 'Bog', 'Fen', 'Swamp', 'Marsh', 'Shallow water'];
export function read(id, s, box, x, z) {
  if (!s || Math.abs(x) > box.W / 2 || Math.abs(z) > box.H / 2) return '';
  const e = box.x0 + box.W / 2 + x, n = box.y0 - box.H / 2 - z;
  if (s.kind === 'image') { const t = s.at?.(e, n); if (t) return t; const f = s.features && areaAt(s.features, e, n); return f?.name || ''; }
  if (s.kind === 'areas') { const f = areaAt(s.features, e, n); return f ? f.name : { wildfire: 'Not burned', permafrost: 'None mapped', aggregate: 'None mapped' }[id] || 'Not mapped'; }
  if (s.kind === 'lines') {
    let best = NEAR, name = 'None within 50 m';
    for (const l of s.lines) for (const p of l.paths) for (let i = 0; i + 1 < p.length; i++) { const [ax, ay] = p[i], [bx, by] = p[i + 1], dx = bx - ax, dy = by - ay, t = Math.max(0, Math.min(1, ((e - ax) * dx + (n - ay) * dy) / (dx * dx + dy * dy || 1))), d = Math.hypot(e - ax - t * dx, n - ay - t * dy); if (d < best) { best = d; name = l.name; } }
    return name;
  }
  const v = s.a[Math.max(0, Math.min(s.h - 1, ((z / box.H + .5) * s.h) | 0)) * s.w + Math.max(0, Math.min(s.w - 1, ((x / box.W + .5) * s.w) | 0))];
  if (id === 'wetlands') return v === 255 ? 'No data' : WET[v] || 'Not wetland';
  if (!(v === v)) return id === 'insar' ? 'No signal' : 'No data';
  if (id === 'soil') return v < 3 ? `${v.toFixed(2)} g/cm³` : `${v.toFixed(1)}%`;
  return id === 'slope' ? `${v.toFixed(0)} deg` : id === 'twi' ? (v >= 11 ? 'Wet' : v >= 8 ? 'Damp' : 'Dry') : id === 'insar' ? (Math.abs(v) < .5 ? 'Steady' : `${v > 0 ? '+' : ''}${v.toFixed(1)} mm/yr`) : `${Math.round(v)}%`;
}

// ---------- what two maps agreeing can mean; the first line that fits is shown ----------
const slide = u => /colluvi|slump|slide|landslide|mass/i.test(u || '');
const CHECK = [
  ['slope insar', 'Possible active slide. Rank it first for a site visit.'],
  ['insar surficial', 'Old slide material that is moving again.', o => slide(o.surficial)],
  ['slope flood', 'Steep ground beside water that floods. Check for erosion at the toe.'],
  ['insar flood', 'Movement beside water that floods. Check for erosion at the toe.'],
  ['slope wildfire', 'Burned slope. Check for runoff, debris and shallow slides.'],
  ['slope surficial', 'Slide or slope debris on steep ground. Erosion or loading could restart it.', o => slide(o.surficial)],
  ['slope aggregate', 'Loose sand or gravel on a slope. Check for erosion and washout.'],
  ['insar permafrost', 'Movement in permafrost. Check for thaw settlement or a thaw slide.'],
  ['insar twi', 'Seepage may be driving the movement. Check drainage.'],
  ['insar wetlands', 'Soft, wet ground. The movement may be settlement, or moisture fooling the radar.'],
  ['slope twi', 'Seepage on a slope. Both maps come from the same lidar, so check on site.'],
];
export function advice(ids, unit = {}) {
  const hit = CHECK.find(([p, , when]) => p.split(' ').every(k => ids.includes(k)) && (!when || when(unit)));
  return hit ? hit[1] : 'No common reading for this pair. Look at the spots on the model.';
}
