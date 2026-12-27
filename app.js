import {regional,regionPlan} from './regional.js?v=5.26.0';
import * as TC from './terrain-core.js?v=5.26.0';   // bump ?v= on every module change (Pages caches for 10 min)
import { $, fmt, toast, work, hooks, VERSION } from './app-shared.js?v=5.26.0';
import { offerPipes } from './map-tools.js?v=5.26.0';
import { createViewer } from './viewer3d.js?v=5.26.0';
import { groundInFrame } from './ground-frame.js?v=5.26.0';
import { readUserFile, placeTable, zoneFor, boundsOf, ACCEPT, COLOURS } from './user-files.js?v=5.26.0';
import { buildShareUrl, decodeViewState } from './share-view.js?v=5.26.0';

// ---------- state (kept in the URL hash so a site can be shared) ----------
const DEFAULT = { lat: 53.5444, lon: -113.4909, width: 1500, height: 1500, shape: 'rect' };
function readHash() {
  const p = location.hash.slice(1).split(',');
  if (p.length < 5) return { ...DEFAULT };
  const [lat, lon, w, h, shape] = p;
  if (!isFinite(+lat) || !isFinite(+lon)) return { ...DEFAULT };
  return { lat: +lat, lon: +lon, width: +w || 2000, height: +h || 2000, shape: shape === 'circle' ? 'circle' : 'rect' };
}
let frame = TC.makeFrame(readHash());
let hashTimer = 0;
const writeHash = () => { clearTimeout(hashTimer); hashTimer = setTimeout(saveHash, 150); };   // not at every step of a drag
const saveHash = () => history.replaceState(null, '', `#${frame.lat.toFixed(5)},${frame.lon.toFixed(5)},${frame.width},${frame.height},${frame.shape}`);

// ---------- map ----------
// The frame follows the UTM grid, which leans up to about three degrees from true north. The map turns by that much, so
// the frame stands straight on the screen.
function gridNorth(f) {
  const [a, b] = TC.fromUTM(f.zone, f.e, f.n - 500), [c, d] = TC.fromUTM(f.zone, f.e, f.n + 500), y = v => Math.asinh(Math.tan(v * Math.PI / 180));
  return Math.atan2((c - a) * Math.PI / 180, y(d) - y(b)) * 180 / Math.PI;
}
// Base map: Esri World Imagery with place labels.
const esri = path => ({ type: 'raster', tileSize: 256, tiles: [`https://server.arcgisonline.com/ArcGIS/rest/services/${path}/MapServer/tile/{z}/{y}/{x}`] });
// The ground's shading, and the same colours clear, to fade between.
const inks = on => Object.fromEntries([['shadow', '43,53,60'], ['highlight', '251,248,238'], ['accent', '85,98,107']].flatMap(([k, c]) => [[`hillshade-${k}-color`, `rgba(${c},${on ? 1 : 0})`], [`hillshade-${k}-color-transition`, { duration: 260 }]]));
const style = {
  version: 8,
  sources: {
    imagery: { ...esri('World_Imagery'), maxzoom: 19, attribution: 'Imagery © Esri, Maxar, Earthstar Geographics' },
    labels: { ...esri('Reference/World_Boundaries_and_Places'), maxzoom: 19 },
    // Ground: the national lidar as map tiles, shaded on the graphics card.
    relief: { type: 'raster-dem', tileSize: 512, encoding: 'terrarium', maxzoom: 15, tiles: [`${TC.MAPTERHORN}/{z}/{x}/{y}.webp`] },
  },
  layers: [
    { id: 'plain', type: 'background', paint: { 'background-color': '#0f1418' } },
    { id: 'imagery', type: 'raster', source: 'imagery', paint: { 'raster-saturation': -0.15, 'raster-brightness-max': 0.92 } },
    { id: 'ground', type: 'hillshade', source: 'relief', layout: { visibility: 'none' }, paint: { 'hillshade-illumination-direction': 315, 'hillshade-illumination-anchor': 'map', 'hillshade-exaggeration': .85, ...inks(false) } },
    { id: 'labels', type: 'raster', source: 'labels', paint: { 'raster-opacity': 0.85 } },
  ],
};
// Retry a failed MapLibre script download once before creating the map.
if (!window.maplibregl) {
  await new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.js';
    script.crossOrigin = 'anonymous';
    script.integrity = 'sha384-SYKAG6cglRMN0RVvhNeBY0r3FYKNOJtznwA0v7B5Vp9tr31xAHsZC0DqkQ/pZDmj';
    script.onload = resolve;
    script.onerror = () => {
      $('buildBtn').disabled = true;
      $('buildBtn').textContent = 'Map unavailable. Reload to retry.';
      reject(new Error('MapLibre could not load'));
    };
    document.head.append(script);
  });
}
const frameBounds = () => {
  const r = TC.frameRing(frame, 2), lons = r.map(p => p[0]), lats = r.map(p => p[1]);
  return [[Math.min(...lons), Math.min(...lats)], [Math.max(...lons), Math.max(...lats)]];
};
const framePad = () => innerWidth > 760
  ? { top: 110, bottom: 60, left: 400, right: 80 }
  : { top: 80, bottom: innerHeight * 0.3, left: 46, right: 24 };
const map = new maplibregl.Map({
  container: 'map',
  bounds: frameBounds(), fitBoundsOptions: { padding: framePad(), bearing: gridNorth(frame) },
  maxPitch: 0, dragRotate: false, doubleClickZoom: false,
  attributionControl: false, style, bearing: gridNorth(frame),
});
map.touchZoomRotate.disableRotation(); map.keyboard.disableRotation();
map.addControl(new maplibregl.AttributionControl({ compact: true, customAttribution: 'Elevation © NRCan CanElevation (OGL – Canada; northern 2 m surface from ArcticDEM, Polar Geospatial Center), Contains information licensed under the Government of Saskatchewan Standard Unrestricted Use Data Licence (Version 2.0), and under the Open Government Licence – Ontario · Hydrography © Gouvernement du Québec, GRHQ (CC BY 4.0), Canadian Hydrospatial Network (OGL – Canada) · LidarBC © Province of British Columbia (OGL – BC), USGS 3DEP, GSI Japan DEM1A/5A/10B (processed), swisstopo swissSURFACE3D, PDOK AHN (CC0), Digitaal Vlaanderen DHMV II, Geobasis NRW DOM1 (dl-de/zero-2-0), LGLN Niedersachsen DOM1 (CC BY 4.0), ČÚZK DMP OK (CC BY 4.0), IGN LiDAR HD (Licence Ouverte 2.0), Kartverket NHM (CC BY 4.0), LINZ 1 m DSM (CC BY 4.0), Mapterhorn, Copernicus, Mapzen Terrain Tiles via AWS · Buildings © Overture Maps, NRCan (OGL – Canada) · Objects © OpenStreetMap via OpenFreeMap · Contains information licensed under the Open Government Licence – Edmonton and the Open Government Licence – City of Calgary · Hydrography © Government of Alberta (OGL – Alberta) · Pipelines © Alberta Energy Regulator · Search © OpenStreetMap' }), 'bottom-right');
// Sources start folded behind the ⓘ button. MapLibre opens them until the map is first moved.
for (const el of document.querySelectorAll('.maplibregl-ctrl-attrib')) { el.classList.remove('maplibregl-compact-show'); el.removeAttribute('open'); }
map.addControl(new maplibregl.ScaleControl({ unit: 'metric' }), 'bottom-left');


// ---------- frame on the map ----------
// Sizes stand on the frame's own edges and can be typed there. Photo or Ground is on its top right corner.
const edgeTag = (key, name) => {
  const el = Object.assign(document.createElement('label'), { className: 'sizeTag', innerHTML: `<input type="number" min="500" max="20000" step="50" aria-label="${name} in metres"><span>m</span>` }), input = el.firstChild;
  for (const n of ['mousedown', 'touchstart', 'dblclick', 'wheel']) el.addEventListener(n, e => e.stopPropagation(), { passive: true });
  input.onchange = () => { setFrame({ [key]: +input.value }); fitFrame(); };
  input.onkeydown = e => { if (e.key === 'Enter') input.blur(); };
  return { input, mark: new maplibregl.Marker({ element: el, anchor: 'center' }) };
};
const wTag = edgeTag('width', 'Width'), hTag = edgeTag('height', 'Height'), peekTag = new maplibregl.Marker({ element: $('peek'), anchor: 'right' });
$('peek').addEventListener('mousedown', e => e.stopPropagation()); $('peek').addEventListener('touchstart', e => e.stopPropagation(), { passive: true });
const centre = new maplibregl.Marker({ element: Object.assign(document.createElement('div'), { className: 'centre', title: 'Drag to move' }), draggable: true });

// The frame is drawn over the map in the same step as the map itself, so it never trails behind a drag. It always stands
// straight on the screen: while the map is still turning to the grid of a new place, the frame does not turn with it.
const frameBox = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); frameBox.setAttribute('class', 'frameBox'); frameBox.innerHTML = '<path class="halo"/><path class="rim"/>';
map.getCanvas().after(frameBox);
let ring = [], leaned = 0, ground = true;
const onFrame = (e, n) => { const x = e - frame.e, y = n - frame.n, c = Math.cos(leaned), k = Math.sin(leaned); return TC.fromUTM(frame.zone, frame.e + x * c + y * k, frame.n - x * k + y * c); };
function shapeFrame() {
  leaned = (map.getBearing() - gridNorth(frame)) * Math.PI / 180; if (Math.abs(leaned) < 1e-5) leaned = 0;
  const f = frame, p = [];
  if (f.shape === 'circle') for (let i = 0; i < 96; i++) { const a = i / 48 * Math.PI; p.push([f.e + f.width / 2 * Math.cos(a), f.n + f.width / 2 * Math.sin(a)]); }
  else for (const [a, b, c, d] of [[f.xmin, f.ymax, f.xmax, f.ymax], [f.xmax, f.ymax, f.xmax, f.ymin], [f.xmax, f.ymin, f.xmin, f.ymin], [f.xmin, f.ymin, f.xmin, f.ymax]]) for (let i = 0; i < 4; i++) p.push([a + (c - a) * i / 4, b + (d - b) * i / 4]);
  ring = p.map(q => onFrame(...q));
}
function paintFrame() { const d = ring.map(q => { const p = map.project(q); return `${p.x.toFixed(1)} ${p.y.toFixed(1)}`; }).join('L'); for (const o of frameBox.children) o.setAttribute('d', `M${d}Z`); }
let bore = null;
map.on('move', () => { const b = map.getBearing(); if (b !== bore) { bore = b; drawFrame(); } else paintFrame(); });
map.on('resize', () => paintFrame());
function drawFrame() {
  shapeFrame(); paintFrame(); if (ground) map.triggerRepaint();
  const on = onFrame, round = frame.shape === 'circle';
  for (const [t, v] of [[wTag, frame.width], [hTag, frame.height]]) if (document.activeElement !== t.input) { t.input.value = v; t.input.style.width = `${String(v).length + .4}ch`; }
  wTag.mark.setLngLat(on(round ? frame.e : frame.xmin + frame.width * .27, frame.ymax)); hTag.mark.setLngLat(on(frame.xmin, frame.ymin + frame.height * .3));
  hTag.mark.getElement().hidden = round;
  peekTag.setLngLat(on(round ? frame.e + frame.width * .354 : frame.xmax, round ? frame.n + frame.width * .354 : frame.ymax));
  centre.setLngLat([frame.lon, frame.lat]);
}
const toSize = t => Math.round((500 + 19500 * (t / 100) ** 2.2) / 50) * 50;
const fromSize = v => Math.max(0, Math.min(100, ((Math.max(500, Math.min(20000, v)) - 500) / 19500) ** (1 / 2.2) * 100));
const syncFill = el => { const min = +el.min || 0, max = +el.max || 100; el.style.setProperty('--fill', `${Math.max(0, Math.min(100, (+el.value - min) / (max - min || 1) * 100))}%`); };
function updatePanel() {
  for (const [r, n, v] of [['wRange', 'wNum', frame.width], ['hRange', 'hNum', frame.height]]) { $(r).value = fromSize(v).toFixed(1); syncFill($(r)); $(n).value = v; }
  $('regionalHint').hidden=!regional(frame);
  $('fastSrc').closest('label').classList.toggle('hidden',regional(frame));
  $('hBox').classList.toggle('hidden', frame.shape === 'circle');
  $('wLabel').textContent = frame.shape === 'circle' ? 'Diameter' : 'Width';
  document.querySelectorAll('[data-shape]').forEach(b => b.classList.toggle('on', b.dataset.shape === frame.shape));
  const a = TC.frameArea(frame);
  $('area').textContent = a >= 1e6 ? `${fmt(a / 1e6, 2)} km²` : `${fmt(a / 1e4, 1)} ha`;
  $('ctr').textContent = `${frame.lat.toFixed(5)}, ${frame.lon.toFixed(5)}`;
  $('utm').textContent = `${TC.zoneLabel(frame.zone)} ${fmt(frame.e)} E ${fmt(frame.n)} N`;
  if (typeof gridEstimate === 'function') try { gridEstimate(); } catch {}
}
function setFrame(next, { quiet = false } = {}) {
  frame = TC.makeFrame({ ...frame, ...next });
  drawFrame(); updatePanel(); writeHash();
  if (!quiet) scheduleCoverage();
}

// Frame layers need only the style, not the imagery tiles ('load' waits for those, so a slow tile server held up the frame).
updatePanel();
// isStyleLoaded() is also false while tiles load, long after 'style.load' has fired, so what has happened is kept here.
let styled = map.isStyleLoaded(); if (!styled) map.once('style.load', () => { styled = true; });
const onStyle = fn => styled ? fn() : map.once('style.load', fn);
const merc = ([lon, lat]) => { const m = maplibregl.MercatorCoordinate.fromLngLat([lon, lat]); return [m.x, m.y]; };
const cutGround = groundInFrame({ ring: () => ring.map(merc) });
onStyle(() => {
  map.addLayer(cutGround.cut, 'ground'); map.addLayer(cutGround.clear, 'labels');
  for (const t of [wTag.mark, hTag.mark, peekTag]) t.setLngLat([frame.lon, frame.lat]).addTo(map);
  centre.setLngLat([frame.lon, frame.lat]).addTo(map);
  drawFrame(); updatePanel(); writeHash();
  scheduleCoverage(0);
});

let pipelineFiltersLoaded = false, aerFilters = null, sitePipes = false;
const alberta = f => !regional(f) && TC.frameRing(f, 1).some(([x, y]) => x >= -120.1 && x <= -109.9 && y >= 48.9 && y <= 60.1);
// Outside Alberta the filters list what this site's pipelines have.
addEventListener('pipesready', ({ detail }) => {
  const ab = alberta(V.model.g.frame), panel = document.querySelector('.pipeOptions');
  sitePipes = detail.length > 0;
  panel.hidden = !(ab || sitePipes);
  if (ab) { if (aerFilters) offerPipes(aerFilters); if (aerFilters) $('pipeNote').textContent = detail.some(p => p.src) ? 'Alberta · AER, with others nearby' : 'Alberta · AER'; return; }
  if (!sitePipes) return;
  const has = k => [...new Set(detail.map(p => p[k]).filter(Boolean))].sort(), src = has('src');
  offerPipes({ st: has('st'), sub: has('sub') });
  $('pipeNote').textContent = [src.includes('BCER') && 'BC · BC Energy Regulator', src.includes('SK') && 'Saskatchewan · Energy and Resources', src.includes('OSM') && 'Mainlines · OpenStreetMap, approximate'].filter(Boolean).join('. ');
});
async function addPipelines() {
  try {
    // The archive's own metadata also holds these lists, but it is a 17 MB download (71 MB of text).
    const res = await fetch('./data/pipelines.json?v=5.26.0', { signal: AbortSignal.timeout(12000) });
    if (!res.ok) throw Error('No pipelines manifest');
    aerFilters = (await res.json()).filters; offerPipes(aerFilters);
    $('pipeNote').textContent = 'Alberta · AER';
  } catch (error) {
    pipelineFiltersLoaded=false;
    console.warn(error);
    $('pipeNote').textContent = 'AER pipeline tiles unavailable.';
  }
}

function fitFrame(animate = true) {
  map.fitBounds(frameBounds(),
    { padding: framePad(), animate, duration: document.body.classList.contains('still') ? 0 : 900, essential: true, bearing: gridNorth(frame) });
}
centre.on('drag', () => { const { lng, lat } = centre.getLngLat(); setFrame({ lat, lon: lng }, { quiet: true }); });
centre.on('dragend', () => { scheduleCoverage(); });
let drag = null;
const snap10 = v => Math.round(v / 10) * 10;
const px = (e, n) => map.project(TC.fromUTM(frame.zone, e, n));
const segDist = (p, a, b) => { const dx = b.x - a.x, dy = b.y - a.y, L = dx * dx + dy * dy || 1, t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / L)); return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy); };
// What a press at screen point p would grab: { kind: 'move' | 'rim' | 'edge', sx, sy } or null.
function hitFrame(p, touch) {
  const tol = touch ? 26 : 16;                                      // generous: edges are easy to catch
  if (frame.shape === 'circle') {
    const c = px(frame.e, frame.n), r = Math.hypot(px(frame.xmax, frame.n).x - c.x, px(frame.xmax, frame.n).y - c.y), d = Math.hypot(p.x - c.x, p.y - c.y);
    if (Math.abs(d - r) <= tol) return { kind: 'rim' };
    return d < r ? { kind: 'move' } : null;
  }
  const nw = px(frame.xmin, frame.ymax), ne = px(frame.xmax, frame.ymax), se = px(frame.xmax, frame.ymin), sw = px(frame.xmin, frame.ymin);
  const sx = segDist(p, nw, sw) <= tol ? -1 : segDist(p, ne, se) <= tol ? 1 : 0;   // west / east edge
  const sy = segDist(p, nw, ne) <= tol ? 1 : segDist(p, sw, se) <= tol ? -1 : 0;   // north / south edge
  if (sx || sy) return { kind: 'edge', sx, sy };
  const inside = p.x > Math.min(nw.x, sw.x) && p.x < Math.max(ne.x, se.x) && p.y > Math.min(nw.y, ne.y) && p.y < Math.max(sw.y, se.y);
  return inside ? { kind: 'move' } : null;
}
const CURSOR = h => !h ? '' : h.kind === 'move' ? 'move' : h.kind === 'rim' ? 'ew-resize' : h.sx && h.sy ? (h.sx === h.sy ? 'nesw-resize' : 'nwse-resize') : h.sx ? 'ew-resize' : 'ns-resize';
const startDrag = e => {

  const touch = !!e.originalEvent.touches; if (touch && e.originalEvent.touches.length > 1) return;
  const h = hitFrame(e.point, touch); if (!h) return;
  e.preventDefault();                                               // the map does not pan
  const [pe, pn] = TC.toUTM(frame.zone, e.lngLat.lng, e.lngLat.lat);
  drag = { ...h, zone: frame.zone, pe, pn, f0: { ...frame } };
  map.getCanvas().style.cursor = h.kind === 'move' ? 'grabbing' : CURSOR(h);
};
const moveDrag = e => {
  if (!drag) { if (!e.originalEvent.touches) map.getCanvas().style.cursor = CURSOR(hitFrame(e.point, false)); return; }
  const [pe, pn] = TC.toUTM(drag.zone, e.lngLat.lng, e.lngLat.lat), f0 = drag.f0, sym = e.originalEvent.shiftKey;
  const to = (ce, cn, w, h) => { const [lon, lat] = TC.fromUTM(drag.zone, ce, cn); setFrame({ lat, lon, width: w, height: h }, { quiet: true }); };
  if (drag.kind === 'move') return to(f0.e + pe - drag.pe, f0.n + pn - drag.pn, f0.width, f0.height);
  const clamp = v => Math.min(TC.MAX_SIZE, Math.max(TC.MIN_SIZE, snap10(v)));
  if (drag.kind === 'rim') { const d = clamp(2 * Math.hypot(pe - f0.e, pn - f0.n)); return to(f0.e, f0.n, d, d); }
  let ce = f0.e, cn = f0.n, w = f0.width, h = f0.height;
  if (drag.sx) {                                                    // the opposite edge stays, unless Shift
    const fixed = f0.e - drag.sx * f0.width / 2;
    w = clamp(sym ? 2 * Math.abs(pe - f0.e) : drag.sx * (pe - fixed));
    if (!sym) ce = fixed + drag.sx * w / 2;
  }
  if (drag.sy) {
    const fixed = f0.n - drag.sy * f0.height / 2;
    h = clamp(sym ? 2 * Math.abs(pn - f0.n) : drag.sy * (pn - fixed));
    if (!sym) cn = fixed + drag.sy * h / 2;
  }
  to(ce, cn, w, h);
};
const esc = v => String(v ?? '').replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
const endDrag = () => { if (!drag) return; drag = null; map.getCanvas().style.cursor = ''; scheduleCoverage(); };
map.on('mousedown', startDrag); map.on('touchstart', startDrag);
map.on('mousemove', moveDrag); map.on('touchmove', moveDrag);
map.on('mouseup', endDrag); map.on('touchend', endDrag);
addEventListener('mouseup', endDrag); addEventListener('touchend', endDrag); addEventListener('touchcancel', endDrag);
map.on('dblclick', e => setFrame({ lat: e.lngLat.lat, lon: e.lngLat.lng }));

// Panel controls.
const bindSize = (range, num, key) => {
  $(range).oninput = () => { syncFill($(range)); setFrame({ [key]: toSize(+$(range).value) }, { quiet: true }); };
  $(range).onchange = () => { scheduleCoverage(); fitFrame(); };
  $(num).onchange = () => { setFrame({ [key]: +$(num).value }); fitFrame(); };
};
bindSize('wRange', 'wNum', 'width'); bindSize('hRange', 'hNum', 'height');
addEventListener('input', e => { if (e.target?.type === 'range') syncFill(e.target); });
for (const r of document.querySelectorAll('input[type=range]')) syncFill(r);
$('mapLabels').onchange = () => onStyle(() => map.setLayoutProperty('labels', 'visibility', $('mapLabels').checked ? 'visible' : 'none'));
document.querySelectorAll('[data-shape]').forEach(b => b.onclick = () => setFrame({ shape: b.dataset.shape, height: frame.width }));

// ---------- coverage badge ----------
let covTimer = 0, covToken = 0, lastCov = null;
const frameKey = f => `${f.lat.toFixed(6)},${f.lon.toFixed(6)},${f.width},${f.height},${f.shape}`;
function setBadge(cls, title, sub) { const c = $('cov'); c.className = `badge keep ${cls}`; c.querySelector('b').textContent = title; c.querySelector('span').textContent = sub; }
function scheduleCoverage(delay = 700) {
  clearTimeout(covTimer);
  setBadge('wait', 'Checking…', 'Looking for lidar in this frame');
  covTimer = setTimeout(runCoverage, delay);
}
async function runCoverage() {
  const token = ++covToken, f = frame;
  try {
    const c = await work('coverage', f, { maxCells: maxCellsFor(), surface: V.requestedSurface(), source: $('fastSrc').checked ? 'fast' : 'nrcan' });
    if (token !== covToken || f!==frame || !c) return;
    lastCov = { key: frameKey(f), c }; gridEstimate();
    const pct = Math.round(c.lidarShare * 100);
    const dsmTag = c.dsm ? ' · + DSM' : '';
    const dsmSub = c.dsm ? ` · Building & tree heights from ${c.dsm}` : '';
    if (c.level==='region') setBadge('','Regional terrain','Mapterhorn overview with global terrain fallback');
    else if (c.level==='jp') {
      if (c.lidarShare > 0) setBadge(c.res <= 1 ? 'l1' : 'l2', `Lidar ${c.res} m`, 'GSI Japan airborne lidar');
      else setBadge('','Japan DEM','GSI 10 m where available, global terrain elsewhere');
    }
    else if (c.level === '30m') setBadge('', `30 m only${dsmTag}`, c.dsm ? `No lidar terrain in this frame${dsmSub}.` : 'No lidar in this frame. The model will use 30 m data (MRDEM in Canada, Copernicus elsewhere).');
    else if (c.level === 'sat') setBadge('l2', 'Satellite 2 m', `No lidar here. NRCan surface from satellite images (ArcticDEM, 2017–2021): treetops and roofs are part of the ground.${c.satShare < 0.98 ? ` Covers about ${Math.round(c.satShare * 100)}% of the site, the rest will use 30 m.` : ''}`);
    else if (c.level === 'mt') setBadge(c.res <= 1.2 ? 'l1' : 'l2', `Lidar about ${fmt(c.res, 1)} m${dsmTag}`, `National lidar through Mapterhorn${dsmSub}`);
    else if (c.level === 'us') setBadge('l1', 'Lidar 1 m', `USGS 3DEP${c.newest ? ` · newest: ${c.newest}` : ''}`);
    else if (c.level === 'bc') setBadge(pct >= 98 ? 'l1' : 'part', `Lidar ${fmt(c.res || 1)} m${pct < 98 ? ` · about ${pct}% of site` : ''}${dsmTag}`, `LidarBC (Province of British Columbia)${c.newest ? ` · ${c.newest}` : ''}${pct < 98 ? '. The rest will use 30 m MRDEM.' : ''}`);
    else if (pct >= 98) setBadge(c.level === '1m' ? 'l1' : 'l2', `Lidar ${c.level.replace('m', ' m')}${dsmTag}`, `Full coverage from NRCan HRDEM${dsmSub}`);
    else if (pct >= 10) setBadge('part', `Lidar ${c.level.replace('m', ' m')} · about ${pct}% of site${dsmTag}`, `The rest will use 30 m MRDEM${dsmSub}. Exact share shows after Build.`);
    else setBadge('part', `Lidar ${c.level.replace('m', ' m')} at the edge`, 'Most of this frame will use 30 m MRDEM.');
  } catch (err) {
    if (token !== covToken) return;
    console.error(err);
    setBadge('', 'Could not check coverage', 'The elevation catalogue did not answer. You can still build.');
  }
}

// ---------- Photo or Ground: the shaded ground of the whole map ----------
// The ground lies under the photo as map tiles. Once the photo has settled, the tiles for the same view and a little
// around it are fetched as well, so the switch is only a fade and panning in Ground is as quick as in Photo.
const warmGround = () => { if (map.getLayoutProperty('ground', 'visibility') === 'none') map.setLayoutProperty('ground', 'visibility', 'visible'); };
if (!navigator.connection?.saveData) map.once('idle', () => setTimeout(warmGround, 300));
let groundShown = false;
const revealGround = on => {
  if (groundShown === on) return;
  groundShown = on;
  for (const [k, v] of Object.entries(inks(on))) if (!k.endsWith('transition')) map.setPaintProperty('ground', k, v);
  cutGround.show(on);
};
const groundBusy = () => {
  const ready = styled && map.isSourceLoaded('relief');
  const wait = ground && !ready;
  $('peek').classList.toggle('busy', wait);
  $('peekWait').hidden = !wait || document.body.classList.contains('mode3d');
  if (ground && ready) revealGround(true);
};
for (const n of ['sourcedata', 'movestart', 'moveend', 'idle']) map.on(n, groundBusy);
// The ring of tiles just outside the view, so a pan finds them in the browser's cache.
const fetched = new Set();
map.on('idle', () => {
  if (navigator.connection?.saveData || inModel() || map.getLayoutProperty('ground', 'visibility') === 'none') return;
  const z = Math.max(0, Math.min(15, Math.round(map.getZoom()))), n = 2 ** z, b = map.getBounds(), X = lon => (lon + 180) / 360 * n, Y = lat => (1 - Math.asinh(Math.tan(lat * Math.PI / 180)) / Math.PI) / 2 * n;
  const [x0, x1, y0, y1] = [X(b.getWest()), X(b.getEast()), Y(b.getNorth()), Y(b.getSouth())].map(Math.floor); if ((x1 - x0 + 3) * (y1 - y0 + 3) > 60) return;
  for (let x = x0 - 1; x <= x1 + 1; x++) for (let y = y0 - 1; y <= y1 + 1; y++) {
    if (y < 0 || y >= n || x >= x0 && x <= x1 && y >= y0 && y <= y1) continue;
    const u = `${TC.MAPTERHORN}/${z}/${((x % n) + n) % n}/${y}.webp`; if (fetched.has(u)) continue;
    if (fetched.size >= 500) fetched.delete(fetched.values().next().value);
    fetched.add(u); fetch(u, { priority: 'low' }).then(r => { if (!r.ok) throw 0; return r.blob(); }).catch(() => fetched.delete(u));
  }
});
function showGround() {
  onStyle(() => { warmGround(); if (!ground) revealGround(false); else if (map.isSourceLoaded('relief')) revealGround(true); groundBusy(); });
  for (const b of document.querySelectorAll('[data-peek]')) { const on = (b.dataset.peek === 'ground') === ground; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); }
}
for (const b of document.querySelectorAll('[data-peek]')) b.onclick = () => { ground = b.dataset.peek === 'ground'; showGround(); };
showGround();

// ---------- people's own files ----------
const own = []; let ownId = 0;
const inModel = () => document.body.classList.contains('mode3d');
const say = n => `${fmt(n)} ${n === 1 ? 'place' : 'places'}`;
function listOwn() {
  const inside = V.fileCounts;
  for (const box of document.querySelectorAll('.ownFiles')) {
    box.replaceChildren(...own.map((f, i) => {
      const row = document.createElement('div'); row.className = 'ownRow'; row.innerHTML = '<label><input type="checkbox"><i></i><span><b></b><small></small></span></label><button type="button" class="x" aria-label="Remove file">×</button>';
      const n = inside?.[i], box3d = !!box.closest('#panel'); row.querySelector('i').style.background = f.color; row.querySelector('b').textContent = f.name; row.querySelector('input').checked = f.on;
      row.querySelector('small').textContent = box3d && n !== undefined && n < f.items.length ? (n ? `${fmt(n)} of ${say(f.items.length)} on this model` : 'Not on this model') : say(f.items.length);
      row.querySelector('input').onchange = e => { f.on = e.target.checked; showOwn(); };
      row.querySelector('.x').onclick = () => { own.splice(own.indexOf(f), 1); showOwn(); };
      const go = document.createElement('button'); go.type = 'button'; go.className = 'link'; go.textContent = 'Go to'; if (!box3d || !n) { row.insertBefore(go, row.lastChild); go.onclick = () => { if (inModel()) setMode('map'); frameFile(f); }; }
      if (f.utm) { const z = document.createElement('select'); z.setAttribute('aria-label', 'UTM zone of this file'); for (let k = 7; k <= 22; k++) z.add(new Option(`Zone ${k}N`, k)); if (!(f.zone >= 7 && f.zone <= 22)) z.add(new Option(`Zone ${TC.zoneLabel(f.zone)}`, f.zone)); z.value = f.zone; z.onchange = () => { const prev = f.zone; try { const next = +z.value; f.items = placeTable(f.rows, next).items; f.zone = next; showOwn(); if (!inModel()) frameFile(f); } catch (err) { z.value = prev; toast(`Could not place ${f.name}: ${err.message}`); } }; row.insertBefore(z, row.querySelector('.link') || row.lastChild); }
      return row;
    }));
  }
}
addEventListener('ownplaced', listOwn);
function showOwn() {
  V.setFiles(own.map(({ name, color, items, on }) => ({ name, color, items, on }))); listOwn();
  onStyle(() => {
    const features = own.filter(f => f.on).flatMap(f => f.items.map((it, k) => ({ type: 'Feature', properties: { file: own.indexOf(f), k, color: it.color || f.color, kind: it.kind }, geometry: it.kind === 'point' ? { type: 'Point', coordinates: it.rings[0][0] } : it.kind === 'line' ? { type: 'LineString', coordinates: it.rings[0] } : { type: 'Polygon', coordinates: it.rings } }))), data = { type: 'FeatureCollection', features };
    if (map.getSource('own')) return map.getSource('own').setData(data);
    if (!features.length) return;
    map.addSource('own', { type: 'geojson', data });
    map.addLayer({ id: 'own-area', type: 'fill', source: 'own', filter: ['==', ['get', 'kind'], 'area'], paint: { 'fill-color': ['get', 'color'], 'fill-opacity': .18 } });
    map.addLayer({ id: 'own-line', type: 'line', source: 'own', filter: ['!=', ['get', 'kind'], 'point'], layout: { 'line-join': 'round', 'line-cap': 'round' }, paint: { 'line-color': ['get', 'color'], 'line-width': 3 } });
    map.addLayer({ id: 'own-point', type: 'circle', source: 'own', filter: ['==', ['get', 'kind'], 'point'], paint: { 'circle-color': ['get', 'color'], 'circle-radius': 6, 'circle-stroke-color': '#ffffff', 'circle-stroke-width': 2 } });
    map.on('click', e => {
      const at = [[e.point.x - 6, e.point.y - 6], [e.point.x + 6, e.point.y + 6]], hit = map.queryRenderedFeatures(at, { layers: ['own-point', 'own-line', 'own-area'] })[0]; if (!hit) return;
      const it = own[hit.properties.file]?.items[hit.properties.k]; if (!it) return;
      const box = document.createElement('div'), b = document.createElement('b'), t = document.createElement('div'); b.textContent = it.name || own[hit.properties.file].name; t.textContent = Object.entries(it.data).slice(0, 12).map(([k, v]) => k === 'Notes' ? v.slice(0, 300) : `${k}: ${v}`).join('\n'); box.append(b, t);
      new maplibregl.Popup({ maxWidth: '280px', className: 'ownPop' }).setLngLat(e.lngLat).setDOMContent(box).addTo(map);
    });
  });
}
// The frame goes round the file where one model can hold it. Otherwise it keeps its size, where most places are, and the map shows them all.
function frameFile(f) {
  const [w, s, e, n] = boundsOf(f.items), lat = (s + n) / 2, lon = (w + e) / 2, wide = (e - w) * 111320 * Math.cos(lat * Math.PI / 180), high = (n - s) * 110574, size = v => Math.max(1000, Math.ceil(v * 1.25 / 50) * 50);
  if (f.name) named = [f.name, lat, lon];
  if (Math.max(wide, high) * 1.25 <= 5000) { const W = size(wide), H = size(high); setFrame(frame.shape === 'circle' ? { lat, lon, width: Math.min(5000, Math.max(W, H)) } : { lat, lon, width: W, height: H }); fitFrame(); return; }
  const mid = k => f.items.map(it => it.rings[0][0][k]).sort((a, b) => a - b)[f.items.length >> 1], X = mid(0), Y = mid(1), off = p => Math.hypot((p[0] - X) * Math.cos(Y * Math.PI / 180), p[1] - Y);
  const [x, y] = f.items.map(it => it.rings[0][0]).reduce((a, b) => off(b) < off(a) ? b : a); setFrame({ lat: y, lon: x }); map.fitBounds([[w, s], [e, n]], { padding: phone() ? 40 : { top: 90, bottom: 60, left: 380, right: 80 }, maxZoom: 14, essential: true, bearing: gridNorth(frame) });
}
// Eastings and northings alone do not say which zone they are in. When the file does not either, and no zone puts them
// beside the box, the person says. Nothing is placed until then, so nothing lands in the wrong spot unseen.
const LAND = { 7: 'Yukon', 8: 'Yukon, BC', 9: 'BC', 10: 'BC', 11: 'BC, Alberta', 12: 'Alberta, Saskatchewan', 13: 'Saskatchewan', 14: 'Manitoba', 15: 'Manitoba, Ontario', 16: 'Ontario', 17: 'Ontario', 18: 'Ontario, Quebec', 19: 'Quebec, New Brunswick', 20: 'Maritimes', 21: 'Newfoundland, Labrador', 22: 'Newfoundland' };
let asking = [];
function askZone(files) {
  asking.push(...files); const box = $('askZone'), one = asking.length === 1, z0 = Math.max(8, Math.min(21, frame.zone));
  $('askZoneText').textContent = `Which UTM zone ${one ? `is “${asking[0].name}”` : `are these ${asking.length} files`} in?`;
  const choose = z => { const fs = asking; asking = []; box.hidden = true; const added = []; for (const f of fs) { try { f.zone = z; f.items = placeTable(f.rows, z).items; own.push(f); added.push(f); } catch (err) { toast(`Could not open ${f.name}: ${err.message}`); } } if (!added.length) return; showOwn(); settle(added, added.length === fs.length, V.fileCounts?.at(-1)); };
  $('askZoneList').replaceChildren(...[z0 - 1, z0, z0 + 1].map(z => { const b = document.createElement('button'); b.type = 'button'; b.innerHTML = `<b>Zone ${z}</b><span>${LAND[z]}</span>`; b.onclick = () => choose(z); return b; }));
  const more = $('askZoneMore'); more.replaceChildren(new Option('Another zone', ''), ...Object.keys(LAND).map(z => new Option(`Zone ${z}, ${LAND[z]}`, z))); more.onchange = () => { if (more.value) choose(+more.value); };
  $('askZoneNo').onclick = () => { asking = []; box.hidden = true; };
  box.hidden = false; box.focus({ preventScroll: true });
}
async function addFiles(list) {
  const fresh = [], unsure = []; let n = 0;
  for (const file of list) {
    try {
      const r = await readUserFile(file, frame.zone), f = { id: ++ownId, on: true, color: COLOURS[(ownId - 1) % COLOURS.length], zone: frame.zone, ...r };
      if (f.utm) {
        const z = zoneFor(f.rows, f.name, frame.zone, [frame.lon, frame.lat]);
        if (z.how === 'ask') { unsure.push(f); continue; }
        if (z.zone !== f.zone) { f.zone = z.zone; f.items = placeTable(f.rows, f.zone).items; }
      }
      own.push(f); fresh.push(f); showOwn(); n = V.fileCounts?.[own.length - 1];
    } catch (err) { console.warn(err); toast(`Could not open ${file.name}: ${err.message}`); }
  }
  if (unsure.length) askZone(unsure);
  if (!fresh.length) return;
  settle(fresh, fresh.length + unsure.length === list.length, n);
}
function settle(fresh, clean, n) {
  const all = { name: fresh.length === 1 ? fresh[0].name : '', items: fresh.flatMap(f => f.items) }, what = fresh.length === 1 ? fresh[0].name : `${fresh.length} files`, zone = fresh.length === 1 && fresh[0].utm ? `, UTM zone ${fresh[0].zone}` : '';
  if (!inModel()) { frameFile(all); if (clean) toast(`Added ${say(all.items.length)} from ${what}${zone}`); }
  else { hooks.openTab('layers'); if (clean) toast(fresh.length > 1 || n ? `Added ${what}${zone}` : `${what} is not on this model. Press Go to under Layers`); }
}
$('ownPick').accept = ACCEPT; $('ownPick').onchange = () => { addFiles([...$('ownPick').files]); $('ownPick').value = ''; };
for (const b of document.querySelectorAll('[data-add]')) b.onclick = () => $('ownPick').click();
{
  const files = e => [...e.dataTransfer?.types || []].includes('Files'); let off = 0;
  addEventListener('dragover', e => { if (!files(e)) return; e.preventDefault(); $('drop').hidden = false; clearTimeout(off); off = setTimeout(() => { $('drop').hidden = true; }, 250); });
  addEventListener('drop', e => { if (!files(e)) return; e.preventDefault(); $('drop').hidden = true; addFiles([...e.dataTransfer.files]); });
}

// ---------- search: places in Canada, lat/long, UTM ----------
function parseCoords(s) {
  const t = s.trim();
  // UTM: zone, optional latitude band (C–M south, N–X north), easting, northing
  let m = t.match(/^(\d{1,2})\s*([C-HJ-NP-Xc-hj-np-x])?\s+(\d{5,7}(?:\.\d+)?)\s*[Ee]?\s*[,\s]\s*(\d{6,8}(?:\.\d+)?)\s*[Nn]?$/);
  if (m) {
    const zone = +m[1]; if (zone < 1 || zone > 60) return null;
    const south = !!m[2] && m[2].toUpperCase() < 'N';
    let [lon, lat] = TC.fromUTM(south ? -zone : zone, +m[3], +m[4]);
    if (!south && TC.zoneCode(lon, lat) !== zone) [lon, lat] = TC.fromUTM(zone + 100, +m[3], +m[4]);   // outside North America: WGS84
    return { lat, lon, label: `UTM ${zone}${south ? 'S' : 'N'} ${m[3]} E ${m[4]} N` };
  }
  // latitude, longitude: decimal degrees, signs or N/S and E/W letters
  m = t.match(/^(-?\d{1,3}(?:\.\d+)?)\s*°?\s*([NnSs])?\s*[,\s]\s*(-?\d{1,3}(?:\.\d+)?)\s*°?\s*([EeWw])?$/);
  if (m) {
    let lat = +m[1], lon = +m[3];
    if (/[Ss]/.test(m[2] || '')) lat = -Math.abs(lat);
    if (/[Ww]/.test(m[4] || '')) lon = -Math.abs(lon);
    if (Math.abs(lat) > 90 && Math.abs(lon) <= 90) [lat, lon] = [lon, lat];
    if (lat < TC.MIN_LAT || lat > TC.MAX_LAT || Math.abs(lon) > 180) return null;
    return { lat, lon, label: `${lat.toFixed(5)}, ${lon.toFixed(5)}` };
  }
  return null;
}
// The card names the place when the frame came from a search, or sits on a known one. Otherwise it gives the coordinates.
let named = null;
const PLACES = [['Edmonton river valley', 53.5385, -113.4940], ['Frank Slide', 49.5925, -114.3950], ['Fort McMurray', 56.7267, -111.3810], ['Peace River', 56.2340, -117.2900], ['Drumheller', 51.4640, -112.7100]];   // the landing page's
const nameOf = f => [named, ...PLACES, ...SEARCH_PRESETS].find(p => p && Math.hypot((p[1] - f.lat) * 111320, (p[2] - f.lon) * 111320 * Math.cos(f.lat * Math.PI / 180)) < 250)?.[0] || `${f.lat.toFixed(4)}, ${f.lon.toFixed(4)}`;
function goTo(lat, lon) {
  $('results').classList.add('hidden');
  if(document.body.classList.contains('mode3d')) setMode('map');
  setFrame({ lat, lon });
  fitFrame();
}
const SEARCH_PRESETS = [
  ['Eiffel Tower', 48.85826, 2.29450, 800, 'Paris · Landmark'],
  ['CN Tower', 43.64256, -79.38709, 800, 'Toronto · Landmark'],
  ['ICE District', 53.54592, -113.4968, 640, 'Edmonton · District'],
  ['Stantec Tower', 53.54505, -113.49616, 520, 'Edmonton · Landmark'],
  ['Rogers Place', 53.54679, -113.49779, 510, 'Edmonton · Arena'],
  ['Edmonton City Hall', 53.54565, -113.49004, 520, 'Edmonton · Landmark'],
  ['Muttart Conservatory', 53.53521, -113.47728, 520, 'Edmonton · Landmark'],
  ['Commonwealth Stadium', 53.55965, -113.47625, 650, 'Edmonton · Stadium'],
  ['Walterdale Bridge', 53.52838, -113.50171, 530, 'Edmonton · Bridge'],
  ['Downtown Edmonton', 53.5445, -113.495, 1250, 'Alberta · City'],
  ['Downtown Calgary', 51.046, -114.063, 1050, 'Alberta · City'],
  ['Enbridge Cheecham Terminal', 56.2630, -110.9140, 1400, 'Alberta · Oil terminal'],
  ['TELUS Sky', 51.04680, -114.06357, 520, 'Calgary · Landmark'],
  ['Scotiabank Saddledome', 51.03741, -114.05196, 550, 'Calgary · Arena'],
  ['Peace Bridge', 51.05391, -114.07891, 520, 'Calgary · Bridge'],
  ['Rogers Centre', 43.64166, -79.38920, 650, 'Toronto · Stadium'],
  ['Canada Place', 49.28895, -123.11105, 650, 'Vancouver · Landmark'],
  ['BC Place', 49.27669, -123.11201, 620, 'Vancouver · Stadium'],
  ['Lions Gate Bridge', 49.31504, -123.13895, 950, 'Vancouver · Bridge'],
  ['Olympic Stadium', 45.55780, -73.55165, 700, 'Montreal · Stadium'],
  ['Biosphère', 45.51409, -73.53143, 520, 'Montreal · Landmark'],
  ['Parliament Hill', 45.42479, -75.69964, 560, 'Ottawa · Landmark'],
  ['Château Frontenac', 46.81131, -71.20505, 540, 'Quebec City · Landmark'],
  ['Space Needle', 47.62051, -122.34930, 520, 'Seattle · Landmark'],
  ['Transamerica Pyramid', 37.79519, -122.40279, 540, 'San Francisco · Landmark'],
  ['Golden Gate Bridge', 37.81976, -122.47856, 2200, 'San Francisco · Bridge'],
  ['Cologne', 50.9413, 6.9583, 800, 'Germany · DSM 1 m'],
  ['Cologne Cathedral', 50.94130, 6.95814, 520, 'Germany · DSM 1 m'],
  ['Antwerp', 51.2213, 4.4051, 800, 'Belgium · DSM 1 m'],
  ['Hanover', 52.3759, 9.7320, 800, 'Germany · DSM 1 m'],
  ['New Town Hall Hanover', 52.36722, 9.73735, 520, 'Germany · DSM 1 m'],
  ['Prague', 50.0870, 14.4210, 800, 'Czechia · DSM 0.5 m'],
  ['Oslo Opera House', 59.90752, 10.75268, 550, 'Norway · DSM 1 m'],
  ['Atomium', 50.89517, 4.34165, 520, 'Brussels · DSM 1 m'],
  ['Louvre Pyramid', 48.86099, 2.33584, 520, 'Paris · DSM 0.5 m'],
  ['Arc de Triomphe', 48.87378, 2.29504, 520, 'Paris · DSM 0.5 m'],
  ['Notre-Dame de Paris', 48.85294, 2.35005, 520, 'Paris · DSM 0.5 m'],
  ['Grossmünster', 47.37012, 8.54391, 520, 'Zurich · DSM 0.5 m'],
  ['Sky Tower', -36.84846, 174.76218, 520, 'Auckland · DSM 1 m'],
  ['Sydney Opera House', -33.85720, 151.21512, 560, 'Sydney · Landmark'],
  ['Sydney Harbour Bridge', -33.85212, 151.21078, 960, 'Sydney · Bridge'],
  ['Tokyo Tower', 35.65845, 139.74554, 540, 'Tokyo · Landmark'],
  ['Tokyo Skytree', 35.71005, 139.81071, 620, 'Tokyo · Landmark'],
  ['Big Ben', 51.50069, -0.12457, 560, 'London · Landmark'],
  ['Tower Bridge', 51.50552, -0.07537, 680, 'London · Bridge'],
  ['Statue of Liberty', 40.68925, -74.04455, 520, 'New York · Landmark'],
  ['Universal Studios Japan', 34.6662, 135.433, 920, 'Osaka · Theme park'],
];
const foldSearch = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const matchPresets = q => {
  const f = foldSearch(q).replace(/^usj$/, 'universal studios japan');
  const terms = f.split(/\s+/).filter(Boolean);
  return SEARCH_PRESETS.filter(([name, , , , meta]) => {
    const hay = foldSearch(name + ' ' + meta);
    return terms.every(t => hay.includes(t));
  }).sort((a, b) => {
    const ai = foldSearch(a[0]).indexOf(terms[0]), bi = foldSearch(b[0]).indexOf(terms[0]);
    return (ai < 0 ? 999 : ai) - (bi < 0 ? 999 : bi) || a[0].length - b[0].length;
  });
};
function jumpPreset([name, lat, lon, size]) {
  $('q').value = name;
  $('results').classList.add('hidden');
  setFrame({ lat, lon, width: size, height: size, shape: 'rect' });
  if (document.body.classList.contains('mode3d')) setMode('map');
  fitFrame();
  if (/universal studios/i.test(name)) toast('Universal Studios Japan · Build model to see coaster routes');
}
function wireResultKeys(b) {
  b.onkeydown = ev => {
    if (ev.key === 'ArrowDown') { b.nextElementSibling?.focus(); ev.preventDefault(); }
    if (ev.key === 'ArrowUp') { (b.previousElementSibling || $('q')).focus(); ev.preventDefault(); }
    if (ev.key === 'Escape') { $('results').classList.add('hidden'); $('q').focus(); }
  };
}
let searchTimer = null, searchAbort = null;
async function renderResults(q, fetchRemote) {
  const box = $('results');
  const hits = q ? matchPresets(q).slice(0, 6) : SEARCH_PRESETS.slice(0, 6);
  const drawList = (remote = [], msg = '') => {
    box.innerHTML = '';
    const addRow = (title, sub, onClick) => {
      const b = document.createElement('button'); b.type = 'button';
      b.textContent = title;
      const sm = document.createElement('small'); sm.textContent = sub;
      b.appendChild(sm);
      b.onclick = onClick;
      wireResultKeys(b);
      box.appendChild(b);
    };
    for (const p of hits) addRow(p[0], p[4], () => jumpPreset(p));
    for (const r of remote) {
      const [name, ...rest] = r.display_name.split(', ');
      addRow(name, rest.slice(0, 3).join(', '), () => { $('q').value = name; named = [name, +r.lat, +r.lon]; goTo(+r.lat, +r.lon); });
    }
    if (msg) {
      const sm = document.createElement('small');
      sm.style.cssText = 'padding:8px 10px;display:block;color:' + (/not answering/i.test(msg) ? '#b3402f' : '#5b6469');
      sm.textContent = msg;
      box.appendChild(sm);
    }
    box.classList.remove('hidden');
  };
  if (!fetchRemote || q.length < 3 || parseCoords(q)) { drawList(); return; }
  drawList([], hits.length ? '' : 'Searching…');
  searchAbort?.abort();
  const ac = searchAbort = new AbortController();
  try {
    const res = await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=${Math.max(3, 6 - hits.length)}&q=${encodeURIComponent(q)}`, { headers: { 'Accept-Language': 'en' }, signal: ac.signal });
    const list = await res.json();
    if (ac !== searchAbort) return;
    drawList(list, !hits.length && !list.length ? 'No places found. Try lat/long or UTM.' : '');
  } catch (err) {
    if (err.name === 'AbortError') return;
    drawList([], hits.length ? '' : 'Search is not answering. Try lat/long or UTM.');
  }
}
$('q').addEventListener('input', () => {
  clearTimeout(searchTimer);
  const q = $('q').value.trim();
  renderResults(q, false);
  if (q.length >= 3 && matchPresets(q).length < 5) searchTimer = setTimeout(() => renderResults(q, true), 350);
});
$('q').addEventListener('focus', () => {
  if (!$('results').childElementCount) renderResults($('q').value.trim(), false);
  else $('results').classList.remove('hidden');
});
$('q').addEventListener('keydown', async e => {
  if (e.key === 'Escape') { $('results').classList.add('hidden'); return; }
  if (e.key === 'ArrowDown') { $('results').querySelector('button')?.focus(); e.preventDefault(); return; }
  if (e.key !== 'Enter') return;
  clearTimeout(searchTimer);
  const q = $('q').value.trim(); if (!q) return;
  const f = foldSearch(q).replace(/^usj$/, 'universal studios japan');
  const exact = SEARCH_PRESETS.find(([n]) => foldSearch(n) === f);
  if (exact) { jumpPreset(exact); return; }
  const c = parseCoords(q);
  if (c) { goTo(c.lat, c.lon); toast(`Frame moved to ${c.label}`); return; }
  const hits = matchPresets(q);
  if (hits.length === 1) { jumpPreset(hits[0]); return; }
  await renderResults(q, true);
});
addEventListener('pointerdown', e => { if (!e.target.closest('.search')) $('results').classList.add('hidden'); });

// Detail: Standard reads up to ~1000 cells across (640 on phones), High up to ~2000 (1024 on phones).
let detail = 'standard';
const maxCellsFor = () => (detail === 'high' ? 2048 : 1024) / (innerWidth <= 760 ? 1.6 : 1);
function gridEstimate() {
  if(regional(frame)) {
    const {nx,ny,cell}=regionPlan(frame,maxCellsFor());
    $('gridEst').textContent=fmt(nx)+' × '+fmt(ny)+' at '+cell+' m';
    return;
  }
  const c = lastCov?.key === frameKey(frame) ? lastCov.c : null;
  const native = !c ? 1 : c.level === 'jp' ? 10 : c.level === '2m' || c.level === 'sat' ? 2 : c.level === '30m' ? 30 : c.level === 'mt' ? [1, 2, 4, 8, 16].find(v => v >= c.res * 0.95) || 16 : c.level === 'bc' ? Math.max(1, Math.round(c.res || 1)) : 1;   // 'us': 1 m
  let cell = native; while (Math.max(frame.width, frame.height) / cell > maxCellsFor() * 1.02) cell *= 2;
  const nx = Math.round(frame.width / cell), ny = Math.round(frame.height / cell);
  $('gridEst').textContent = native === 30 ? '30 m data' : `${fmt(nx)} × ${fmt(ny)} at ${cell} m`;
}
document.querySelectorAll('[data-detail]').forEach(b => b.onclick = () => {
  detail = b.dataset.detail; document.querySelectorAll('[data-detail]').forEach(x => x.classList.toggle('on', x === b)); gridEstimate();
});

// Hillshade with a gentle height tint, as an image the size of the grid.
function hillshadeCanvas(g, hs, z) {
  // Most models never display Hillshade or Change. Allocate their canvases on demand.
  let canvas;
  return () => {
    if(!canvas) {
      canvas=paintHillshade(g,hs,z);
      hs=null;
    }
    return canvas;
  };
}

function paintHillshade(g,hs,z) {
  const cv=document.createElement('canvas');
  cv.width = g.nx; cv.height = g.ny;
  const ctx = cv.getContext('2d'), im = ctx.createImageData(g.nx, g.ny);
  for (let k = 0; k < hs.length; k++) {
    const v = hs[k];
    if (Number.isNaN(v)) { im.data[4 * k + 3] = 0; continue; }
    const t = (z[k] - g.zmin) / (g.zmax - g.zmin || 1), s = 40 + 215 * v;  // low ground cooler, high ground warmer
    im.data[4 * k] = s * (0.86 + 0.14 * t); im.data[4 * k + 1] = s * (0.92 + 0.06 * t); im.data[4 * k + 2] = s * (1 - 0.12 * t); im.data[4 * k + 3] = 255;
  }
  ctx.putImageData(im, 0, 0);
  return cv;
}

// ---------- build ----------
let building = false;
function stepUI(id, state, detail) {
  const li = document.querySelector(`#steps li[data-id="${id}"]`); if (!li) return;
  li.classList.remove('run', 'done', 'err'); li.classList.add(state);
  if (detail != null) li.querySelector('small').textContent = detail;
  if (document.body.classList.contains('mode3d') && building) {
    const what = building?.hi ? 'Building at High detail' : 'Preview shown';
    if (id === 'read' && state === 'run') V.status(`${what} · reading terrain… ${detail || ''}`);
    if (id === 'mesh' && state === 'run') V.status(`${what} · building the model…`);
  }
}
// On phones the frame panel folds down to its title, the lidar badge and Build.
const fold = on => { $('framePnl').classList.toggle('min', on); $('foldBtn').setAttribute('aria-expanded', String(!on)); };
$('foldBtn').onclick = () => fold(!$('framePnl').classList.contains('min'));
if (innerWidth <= 760) fold(true);
$('infoBtn').onclick = () => { const open = $('info3d').classList.toggle('hidden') === false; $('infoBtn').setAttribute('aria-expanded', String(open)); };
$('buildClose').onclick = () => $('buildPnl').classList.add('hidden');
const foldBuild = on => { $('buildPnl').classList.toggle('min', on); $('buildFold').setAttribute('aria-expanded', String(!on)); };
$('buildFold').onclick = () => foldBuild(!$('buildPnl').classList.contains('min'));

$('buildBtn').onclick = () => build();
try { $('fastSrc').checked = localStorage.getItem('terraform.fastSource') !== '0'; } catch { $('fastSrc').checked = true; }
$('fastSrc').onchange = () => { try { localStorage.setItem('terraform.fastSource', $('fastSrc').checked ? '1' : '0'); } catch {} };
// keepView: rebuild from the 3D view (High detail) without the preview, keeping the camera.
async function build({ maxCells: forceCells, keepView = false, target=null } = {}) {
  if (building) return;
  const f = target || frame;
  V.diagnostics.record('build');
  building = { frame: f, hi: keepView }; $('buildBtn').disabled = true; $('hiBtn').disabled = true;

  $('buildPnl').classList.remove('hidden'); $('result').classList.add('hidden'); foldBuild(false); $('buildTitle').textContent = 'Building model';
  $('buildSub').textContent = `${f.shape === 'circle' ? `${fmt(f.width)} m across` : `${fmt(f.width)} × ${fmt(f.height)} m`} at ${f.lat.toFixed(4)}, ${f.lon.toFixed(4)}`;
  document.querySelectorAll('#steps li:not(.later)').forEach(li => { li.className = ''; li.querySelector('small').textContent = ''; });
  let current = 'find';
  try {
    const coverage = lastCov && lastCov.key === frameKey(f) ? lastCov.c : undefined;
    const maxCells = forceCells || maxCellsFor();
    let previewShown = false;
    if (keepView) V.status('Building at High detail…');
    const { grid: g, hs, mesh, ponds, savedImagery } = await work('build', f, { coverage, maxCells, surface:V.requestedSurface(), preview: !keepView, source: $('fastSrc').checked ? 'fast' : 'nrcan' }, (id, s, d) => { current = id; stepUI(id, s, d); }, pv => {
      if (building?.frame !== f) return;
      V.diagnostics.record('preview');
      V.setModel(pv.grid, pv.mesh, hillshadeCanvas(pv.grid, pv.hs, pv.grid.z), null, null, null, { preview: true });
      $('info3d').innerHTML = `<b>Preview</b> · ${pv.grid.cell} m cells<br>Loading final terrain…`;
      const b3 = document.querySelector('[data-mode="3d"]'); b3.disabled = false; b3.title = '3D model';
      $('siteName').textContent = nameOf(f);
      previewShown = true; setMode('3d');
    });
    window.terraform = { grid: g, hs, mesh, core: TC, viewer: V };               // handy for testing in the console
    const cv = hillshadeCanvas(g, hs, g.z);
    $('siteName').textContent = nameOf(f);
    $('rSrc').textContent = g.lidarShare >= 0.98 ? g.source : g.lidarShare > 0 ? `${g.source} + ${g.satShare > 0 ? 'satellite 2 m' : '30 m'}` : g.satShare > 0 && g.satShare < 0.98 ? `${g.source} + 30 m` : g.source;
    $('rGrid').textContent = `${fmt(g.nx)} × ${fmt(g.ny)} at ${g.cell} m`;
    $('rElev').textContent = `${fmt(g.zmin, 1)}–${fmt(g.zmax, 1)} m (relief ${fmt(g.zmax - g.zmin, 1)} m)`;
    $('rTime').textContent = g.fromStore ? (g.fromStore === 'field' ? 'Opened from Saved for field' : 'Opened from an earlier build') : `${fmt(g.ms / 1000, 1)} s`;
    $('result').classList.remove('hidden');
    $('buildTitle').textContent = 'Model built'; $('buildPnl').classList.add('hidden');   // done: the panel goes; source and grid are under Model details
    const pj = g.projects || [], newest = pj[0];
    const survey = regional(f) ? 'Regional view' : newest ? `${newest.name}${newest.date ? ` · ${new Date(newest.date + 'T12:00').toLocaleDateString('en-CA', { month: 'short', year: 'numeric' })}` : ''}` : (g.lidarShare > 0 ? (g.tiles?.length ? 'HRDEM (project not listed)' : /GSI/.test(g.via || '') ? 'GSI Japan airborne lidar' : /Mapterhorn/.test(g.via || '') ? 'national lidar via Mapterhorn' : 'lidar') : g.satShare > 0 ? 'satellite images 2017–2021, not lidar' : 'none (30 m only)');
    $('rSurvey').textContent = survey + (pj.length > 1 ? ` (+${pj.length - 1} older)` : '');
    g.ponds = ponds;
    V.setModel(g, mesh, cv, null, null, newest, { keepCamera: previewShown || keepView, savedImagery });
    V.diagnostics.record('terrain');
    V.setExtras(work('extras', f).then(x => ({ ...x, hs30Canvas: x.hs30 ? hillshadeCanvas(g, x.hs30, x.z30) : null })));
    setupCompare(g, f); setupHigh(g, maxCells);
    $('info3d').innerHTML = `<b>${esc($('rSrc').textContent)}</b> · ${esc(survey)}${g.via ? ` · via ${esc(g.via)}` : ''}${ponds?.count ? `<br>${ponds.count} ponds found in ${g.lidarShare > 0 ? 'lidar' : 'the surface'}` : ''}${pj.length > 1 ? `<br>Older surveys: ${pj.slice(1, 4).map(p => esc(p.year)).join(', ')}` : ''}<br>${esc($('rGrid').textContent)}<br>${esc($('rElev').textContent)}`;
    const b3 = document.querySelector('[data-mode="3d"]'); b3.disabled = false; b3.title = '3D model';
    setMode('3d');
    if (pendingView) { V.applyViewState(pendingView); pendingView = null; }
  } catch (err) {
    console.error(err);
    V.diagnostics.record('build failed');
    if (V.model?.preview) {
      V.status('Preview only · final terrain unavailable. Return to Map to retry.');
      $('info3d').textContent='Preview only · final terrain unavailable';
    }
    stepUI(current, 'err', err.message || 'Something went wrong');
    toast('Build failed. Check your connection and try again.');
  } finally {
    building = false; $('buildBtn').disabled = false; $('hiBtn').disabled = false; }
}

// ---------- High detail from the 3D view: shown when the model was built coarser than its lidar allows ----------
const HIGH_CELLS = () => 2048 / (innerWidth <= 760 ? 1.6 : 1);
function setupHigh(g, used) {
  const native = g.bcTiles?.length ? 1 : g.tiles?.length ? (/HRDEM 1/.test(g.source) ? 1 : 2) : g.usTiles?.length ? 1 : /GSI Japan DEM1A/.test(g.source) ? 1 : /GSI Japan DEM5A/.test(g.source) ? 5 : /Mapterhorn/.test(g.source) ? +(g.source.match(/(\d+) m/) || [])[1] || 0 : g.source === TC.SAT_SOURCE ? 2 : 0;
  let cell = native; if (native) while (Math.max(g.frame.width, g.frame.height) / cell > HIGH_CELLS() * 1.02) cell *= 2;
  if (regional(g.frame)) cell=regionPlan(g.frame,HIGH_CELLS()).cell;
  const can = (regional(g.frame) || native) && used < HIGH_CELLS() && cell < g.cell;
  $('hiBtn').classList.toggle('hidden', !can);
  $('hiBtn').title = can ? `Rebuild at High detail: ${cell} m cells instead of ${g.cell} m (about ${Math.round((g.cell / cell) ** 2)}× the data), keeping the view` : '';
}
$('hiBtn').onclick = () => {
  detail = 'high'; document.querySelectorAll('[data-detail]').forEach(x => x.classList.toggle('on', x.dataset.detail === 'high')); gridEstimate();
  build({ maxCells: HIGH_CELLS(), keepView: true, target:V.model.g.frame });
};

// ---------- compare with: the 30 m model or an older lidar survey of the same site ----------
function setupCompare(g, f) {
  const sel = $('cmpWith'), older = (g.projects || []).slice(1).filter(p => p.hrefs?.length);
  sel.replaceChildren(new Option('30 m model', '30m'), ...older.map(p => new Option(`Lidar ${p.year || ''} · ${p.name}`, p.id)));
  sel.disabled=false;
  sel.value = '30m';
  sel.onchange = async () => {
    const id = sel.value;
    if (V.compareWith(id)) return;                                  // already read
    sel.disabled = true; V.status('Reading the older lidar survey…');
    try {
      const r = await work('survey', f, { id });
      if(V.model?.g!==g) return;
      V.addCompareModel(id, r.mesh, hillshadeCanvas(g, r.hs, r.z), `Lidar ${r.survey.year || ''} · ${r.survey.name}`, r.z);
      V.compareWith(id); V.status(null);
    } catch (err) { if(V.model?.g!==g) return; console.error(err); V.status(`Could not read that survey: ${err.message}`, 4000); sel.value = V.compareKey || '30m'; }
    finally { if(V.model?.g===g) sel.disabled = false; }
  };
}



// ---------- 3D viewer ----------
const V = createViewer();
$('focusSite').onclick=()=>{
  if (!V.model || building) return;
  const {lat,lon}=V.focusPoint();
  setMode('map');
  setFrame({lat,lon,width:2000,height:2000,shape:'rect'});
  fitFrame();
};
hooks.extrasProgress = d => V.status(d);

// ---------- the model's card: four tabs, and it folds down to its title ----------
const phone = () => innerWidth <= 760;
function openTab(name) {
  const panel = $('panel'); panel.dataset.open = name || '';
  for (const b of panel.querySelectorAll('[data-tab]')) { const on = b.dataset.tab === name; b.classList.toggle('on', on); b.setAttribute('aria-selected', String(on)); }
  for (const p of panel.querySelectorAll('[data-pane]')) p.hidden = p.dataset.pane !== name;
}
hooks.openTab = name => { foldPanel(false); openTab(name); };
// On a phone the tabs stand along the bottom, and a second press closes the one that is open.
$('panel').querySelector('.tabs').onclick = e => { const t = e.target.closest('[data-tab]')?.dataset.tab; if (t) { $('featureCard').hidden = true; openTab(phone() && $('panel').dataset.open === t ? '' : t); } };
function foldPanel(on) { document.body.classList.toggle('folded', on); $('panelFold').setAttribute('aria-expanded', String(!on)); placePanel(); }
const placePanel = () => { const px = phone() || document.body.classList.contains('folded') ? 0 : 340; document.body.style.setProperty('--pl', `${px}px`); V.setInset(px); };
$('panelFold').onclick = () => foldPanel(!document.body.classList.contains('folded'));
openTab(phone() ? '' : 'view'); placePanel();
matchMedia('(max-width:760px)').addEventListener('change', () => { openTab(phone() ? '' : 'view'); placePanel(); });
function closePanels() { $('featureCard').hidden = true; if (phone()) openTab(''); }
addEventListener('keydown', e => { if (e.key==='Escape') closePanels(); });
const paths = {                                                     // each layer's picture, which is also its switch: plain line drawings, one weight, as in SlopeWalk
  lines:'<path d="M3 17c4-7 7-2 10-6s4-6 8-6M3 11c3-4 5-2 7-5M8 21c4-5 7-2 13-8"/>',
  labels:'<path d="M4 6.5V4.5h16v2M12 4.5v15M9 19.5h6"/>',
  buildings:'<path d="M4 20.5V9l7-4.5v16M11 9.5h9v11M2.5 20.5h19M14.5 13h2M14.5 16.5h2M7 12v.01M7 15.5v.01"/>',
  trees:'<path d="M12 21v-4M12 3l5 6.5h-2.6L18.5 17h-13l4.1-7.5H7z"/>',
  water:'<path d="M12 3.5c3.6 4.3 6 7.4 6 10.6a6 6 0 0 1-12 0c0-3.2 2.4-6.3 6-10.600z"/><path d="M9.3 14.600a2.8 2.8 0 0 0 2.7 2.7"/>',
  roads:'<path d="M8.5 3.5 4.5 20.500M15.5 3.500l4 17M12 4.500v2.500M12 10.500v3M12 17v3"/>',
  rails:'<path d="M8 3.500v17M16 3.500v17M5 7h14M5 12h14M5 17h14"/>',
  tunnels:'<path d="M3.5 20V12.500a8.5 8.5 0 0 1 17 0V20M8 20v-7a4 4 0 0 1 8 0v7M2.5 20h19"/>',
  rides:'<path d="M3 19c3.5 0 4-12 8-12s4 9 7 9 3-3 3-5M7.5 19v-5M11 19V11M15 19v-4.500M3 19.500h18"/>',
  visible:'<path d="M3 9.500h11a4 4 0 0 1 4 4V21M3 14.500h9.500a.5.5 0 0 1 .5.5v6M6.5 7.500v9M11 21h9"/>',
  crossings:'<circle cx="12" cy="12" r="3.2"/><path d="M4 4l5.7 5.700M20 4l-5.7 5.700M4 20l5.7-5.700M20 20l-5.7-5.7"/>',
  power:'<path d="M12 3 7 21M12 3l5 18M9.7 12.500h4.600M8.3 17h7.400M5 8h14M5 8v2.500M19 8v2.5"/>',
  landuse:'<path d="M3.5 6.5 9 4l6 2.500L20.5 4v13.500L15 20l-6-2.500L3.5 20zM9 4v13.500M15 6.500V20"/>',
  rows:'<path d="M9.5 21 14 3M4 20v-3.500M4 9l2.3 7.500H1.700zM20 20v-3.500M20 9l2.3 7.500h-4.600z"/>'
};
for (const input of document.querySelectorAll('.lrow input')) {
  input.insertAdjacentHTML('afterend',`<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${paths[input.dataset.layer || input.name]}</svg>`);
}
// ---------- Map / 3D switch ----------
function setMode(m) {
  const is3d = m !== 'map';
  document.body.classList.toggle('mode3d', is3d);
  for (const id of ['view3d', 'panel', 'compass']) $(id).classList.toggle('hidden', !is3d);
  if (!is3d) $('imgNote').classList.add('hidden');
  if (is3d) {
    const ab=alberta(V.model.g.frame);
    document.querySelector('.pipeOptions').hidden=!(ab || sitePipes);
    if(ab && !pipelineFiltersLoaded) { pipelineFiltersLoaded=true; addPipelines(); }
  }
  if (!is3d) { V.stopCity(); closePanels(); }
  if (is3d) V.wake(); else map.resize();
}
document.querySelectorAll('[data-mode]').forEach(b => b.onclick = () => { if (!b.disabled) setMode(b.dataset.mode); });
addEventListener('keydown', e => {
  if (e.target.closest('input, textarea')) return;
  if (e.key === 'm' || e.key === 'M') setMode('map');
  if ((e.key === '3') && !document.querySelector('[data-mode="3d"]').disabled) setMode('3d');
});

// ---------- 3D viewer (three.js) ----------

addEventListener('hashchange', () => { const s = readHash(); if (Math.abs(s.lat - frame.lat) > 1e-6 || Math.abs(s.lon - frame.lon) > 1e-6 || s.width!==frame.width || s.height!==frame.height || s.shape!==frame.shape) { setFrame(s); fitFrame(); } });

// Layers card: option toggles mirror hidden checkboxes; branches fold
(() => {
  const P = document.getElementById('layersPnl');
  const sync = () => P.querySelectorAll('.seg.mini').forEach(sg => { const v = document.getElementById(sg.dataset.for).checked ? '1' : '0'; sg.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.v === v)); });
  P.querySelectorAll('.seg.mini button').forEach(b => b.onclick = () => {
    const cb = document.getElementById(b.parentElement.dataset.for), on = b.dataset.v === '1';
    if (cb.checked !== on) { cb.checked = on; cb.dispatchEvent(new Event('change')); }
    sync();
  });
  P.querySelectorAll('.exp').forEach(x => x.onclick = () => { const o = x.getAttribute('aria-expanded') !== 'true'; x.setAttribute('aria-expanded', String(o)); x.closest('.lg').classList.toggle('open', o); });
  setTimeout(sync, 0);
})();

$('shareViewBtn').onclick = async () => {
  if (!V.model) return;
  const url = buildShareUrl(location.href, V.model.g.frame, V.getViewState());
  try {
    if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(url);
    else prompt('Copy 3D view link:', url);
    toast('3D view link copied');
  } catch {
    prompt('Copy 3D view link:', url);
  }
};
for (const [id, fmtType] of [['exportStlBtn', 'stl'], ['exportGlbBtn', 'glb'], ['exportDxfBtn', 'dxf']]) {
  $(id).onclick = async () => {
    const btn = $(id); btn.disabled = true;
    try {
      const { filename, bytes } = await V.exportModel(fmtType);
      toast(`Saved ${filename} (${fmt(bytes / 1048576, 1)} MB)`);
    } catch (err) {
      console.error(err);
      toast(err.message || `Could not export ${fmtType.toUpperCase()}.`);
    } finally { btn.disabled = false; }
  };
}

// A shared 3D view, or a link with ?build (the landing page's places), builds at once.
const asked = new URLSearchParams(location.search);
let pendingView = decodeViewState(asked.get('v'));
if (asked.has('build')) history.replaceState(null, '', location.pathname + location.hash);
if(pendingView || asked.has('build')) build();
