// The map behind the frame. It starts on its own, before the 3D tool has loaded, so the site's photo is on screen first.
// Keep this module small: whatever it imports has to arrive before the map can start.
import * as TC from './terrain-core.js?v=5.37.0';

// ---------- state (kept in the URL hash so a site can be shared) ----------
const DEFAULT = { lat: 53.5444, lon: -113.4909, width: 1500, height: 1500, shape: 'rect' };
function readHash() {
  const p = location.hash.slice(1).split(',');
  if (p.length < 5) return { ...DEFAULT };
  const [lat, lon, w, h, shape] = p;
  if (!isFinite(+lat) || !isFinite(+lon)) return { ...DEFAULT };
  return { lat: +lat, lon: +lon, width: +w || 2000, height: +h || 2000, shape: shape === 'circle' ? 'circle' : 'rect' };
}
export const start = TC.makeFrame(readHash());

// ---------- map ----------
// True North stays locked at 0° (Web Mercator, like QGIS over XYZ basemaps), so the map never tilts or wobbles.
// Base map: Esri World Imagery with place labels.
const esri = path => ({ type: 'raster', tileSize: 256, tiles: [`https://server.arcgisonline.com/ArcGIS/rest/services/${path}/MapServer/tile/{z}/{y}/{x}`] });
// The ground's shading, and the same colours clear, to fade between.
export const inks = on => Object.fromEntries([['shadow', '43,53,60'], ['highlight', '251,248,238'], ['accent', '85,98,107']].flatMap(([k, c]) => [[`hillshade-${k}-color`, `rgba(${c},${on ? 1 : 0})`], [`hillshade-${k}-color-transition`, { duration: 260 }]]));
const style = {
  version: 8,
  sources: {
    imagery: { ...esri('World_Imagery'), maxzoom: 19, attribution: 'Imagery © Esri, Maxar, Earthstar Geographics' },
    labels: { ...esri('Reference/World_Boundaries_and_Places'), maxzoom: 19 },
    // Ground: the national lidar as map tiles, shaded on the graphics card.
    relief: { type: 'raster-dem', tileSize: 512, encoding: 'terrarium', maxzoom: 15, tiles: [`${TC.MAPTERHORN}/{z}/{x}/{y}.webp`] },
  },
  layers: [
    { id: 'plain', type: 'background', paint: { 'background-color': '#dde1e0' } },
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
      const b = document.getElementById('buildBtn'); b.disabled = true;
      b.textContent = 'Map unavailable. Reload to retry.';
      reject(new Error('MapLibre could not load'));
    };
    document.head.append(script);
  });
}
export const frameBounds = frame => {
  const r = TC.frameRing(frame, 2), lons = r.map(p => p[0]), lats = r.map(p => p[1]);
  return [[Math.min(...lons), Math.min(...lats)], [Math.max(...lons), Math.max(...lats)]];
};
export const framePad = () => innerWidth > 760
  ? { top: 120, bottom: 130, left: 90, right: 90 }
  : { top: 80, bottom: innerHeight * 0.3, left: 46, right: 24 };
export const map = new maplibregl.Map({
  container: 'map',
  bounds: frameBounds(start), fitBoundsOptions: { padding: framePad() },
  maxPitch: 0, dragRotate: false, doubleClickZoom: false,
  attributionControl: false, style, bearing: 0,
});
// Kept from the first moment: the style can be ready before the rest of the tool has arrived to listen for it.
export const styleReady = new Promise(done => map.once('style.load', done));
