// Shared by the map and model. Use the archive's actual categories, including uncommon substances.
export const pipes = { visible: true, st: '', sub: '' };
export const matchesPipe = p => pipes.visible && (!pipes.st || p?.st === pipes.st) && (!pipes.sub || p?.sub === pipes.sub);
export function pipeFilter() {
  const filter = ['all', ['==', ['geometry-type'], 'LineString']];
  for (const field of ['st', 'sub']) if (pipes[field]) filter.push(['==', ['get', field], pipes[field]]);
  return filter;
}

export function bindPipes(map, meta) {
  const panels = document.querySelectorAll('.pipeOptions');
  const attrs = meta.tilestats?.layers?.[0]?.attributes || [];
  const ids = meta.vector_layers.flatMap(l => ['pipes-' + l.id, 'pipes-case-' + l.id]);
  function sync() {
    for (const id of ids) {
      map.setFilter(id, pipeFilter());
      map.setLayoutProperty(id, 'visibility', pipes.visible ? 'visible' : 'none');
    }
    for (const panel of panels) {
      panel.querySelector('input').checked = pipes.visible;
      for (const select of panel.querySelectorAll('select')) {
        select.value = pipes[select.name];
        select.disabled = !pipes.visible;
      }
    }
  }
  for (const panel of panels) {
    for (const select of panel.querySelectorAll('select')) {
      const values = attrs.find(a => a.attribute === select.name)?.values || [];
      for (const value of values) select.add(new Option(value, value));
    }
    panel.onchange = ({ target }) => {
      pipes[target.name] = target.name === 'visible' ? target.checked : target.value;
      sync();
      window.dispatchEvent(new Event('pipeschange'));
    };
  }
  sync();
}

const hydroURL = 'https://geospatial.alberta.ca/titan/rest/services/environment/base_water_feature/MapServer';
const empty = { type: 'FeatureCollection', features: [] };
export function setupIdentify(map) {
  const toggle = document.getElementById('identify');
  let popup, request;
  const clear = () => {
    request?.abort();
    map.getSource('hydroHit').setData(empty);
  };
  map.addSource('hydroHit', { type: 'geojson', data: empty });
  map.addLayer({ id: 'hydroHit', source: 'hydroHit', type: 'line', paint: { 'line-color': '#40d7ff', 'line-width': 4 } });
  map.addSource('spans', { type: 'geojson', data: empty });
  map.addLayer({ id: 'spans', source: 'spans', type: 'line', filter: ['==', ['geometry-type'], 'LineString'], paint: { 'line-color': '#ffe258', 'line-width': 2 } });
  map.addLayer({ id: 'crossings', source: 'spans', type: 'circle', filter: ['==', ['geometry-type'], 'Point'], paint: { 'circle-color': '#ffe258', 'circle-radius': 5, 'circle-stroke-color': '#25343a', 'circle-stroke-width': 2 } });
  window.addEventListener('spanschange', e => map.getSource('spans').setData({ ...empty, features: e.detail }));
  window.addEventListener('pipeschange', () => popup?.remove());
  // The imagery is raster. Load queryable OSM geometry only on demand.
  toggle.onchange = () => {
    popup?.remove();
    if (!toggle.checked || map.getSource('objects')) return;
    map.addSource('objects', { type: 'vector', url: 'https://tiles.openfreemap.org/planet' });
    for (const [layer, type] of Object.entries({ building: 'fill', transportation: 'line', waterway: 'line', water: 'fill', poi: 'circle' })) {
      map.addLayer({ id: 'object-' + layer, source: 'objects', 'source-layer': layer, type, minzoom: 10,
        paint: { [type + '-color']: layer.startsWith('water') ? '#51ceff' : '#fff', [type + '-opacity']: layer.startsWith('water') ? 0.7 : 0.18 } }, 'frame-shade');
    }
  };
  toggle.addEventListener('change', () => {
    for (const layer of map.getStyle().layers) if (layer.source === 'objects')
      map.setLayoutProperty(layer.id, 'visibility', toggle.checked ? 'visible' : 'none');
  });
  map.on('click', async ({ point: { x, y }, lngLat }) => {
    if (!toggle.checked) return;
    popup?.remove();
    const box = [[x - 5, y - 5], [x + 5, y + 5]];
    const noHits = () => map.isSourceLoaded('objects') ? 'No mapped objects found here.' : 'Map features are loading. Click again shortly.';
    const root = document.createElement('div');
    root.className = 'identifyCard';
    const rows = new Set();
    function add(title, ...fields) {
      const detail = fields.filter(Boolean).join(' · ');
      if (rows.has(title + detail)) return;
      rows.add(title + detail);
      const heading = document.createElement('strong');
      heading.textContent = title;
      root.append(heading, document.createTextNode(detail));
    }
    for (const hit of map.queryRenderedFeatures(box)) {
      const p = hit.properties;
      if (hit.source === 'pipes') add('Pipeline ' + [p.lic, p.line].join('–'), p.co, p.st, p.sub, p.od && p.od + ' mm');
      if (hit.source === 'objects') add(p.name || p['name:en'] || hit.sourceLayer, p.class || hit.sourceLayer, p.subclass, p.ref, p.render_height && 'Model height ' + p.render_height + ' m');
      if (hit.source === 'spans') add(hit.layer.id === 'crossings' ? 'Power line over watercourse' : 'Power line', p.name, p.voltage, p.stream);
    }
    const note = document.createElement('p');
    root.append(note);
    popup = new maplibregl.Popup({ maxWidth: '280px' }).setLngLat(lngLat).setDOMContent(root).addTo(map).on('close', clear);
    const { lng, lat } = lngLat;
    note.textContent = rows.size ? '' : noHits();
    if (lng < -120.1 || lng > -109.9 || lat < 48.9 || lat > 60.1) return;
    if (map.getZoom() < 10) { note.textContent = 'Zoom in to identify Alberta watercourses.'; return; }
    note.textContent = 'Checking Alberta hydrography…';
    request = new AbortController();
    const { signal } = request;
    const bounds = box.map(p => map.unproject(p));
    const env = [bounds[0].lng, bounds[1].lat, bounds[1].lng, bounds[0].lat].join(',');
    const results = await Promise.allSettled([107, 108, 72, 77].map(async id => {
      const params = new URLSearchParams({ geometry: env, geometryType: 'esriGeometryEnvelope', inSR: 4326, outSR: 4326,
        spatialRel: 'esriSpatialRelIntersects', outFields: 'FEATURE_TYPE,NAME', returnGeometry: true, f: 'geojson' });
      const r = await fetch(hydroURL + '/' + id + '/query?' + params, { signal: AbortSignal.any([signal, AbortSignal.timeout(9000)]) });
      const data = await r.json();
      if (!Array.isArray(data.features)) throw Error('Hydrography unavailable');
      return data.features;
    }));
    if (signal.aborted) return;
    const features = results.flatMap(r => r.value || []);
    for (const { properties: p } of features) add(p.NAME || 'Alberta water feature', p.FEATURE_TYPE, 'Alberta hydrography');
    map.getSource('hydroHit').setData({ ...empty, features });
    note.textContent = results.some(r => r.status === 'rejected') ? 'Some Alberta hydrography layers unavailable.' : rows.size ? '' : noHits();
    root.append(note);
  });
}

export const pipeKey = p => p ? `${p.lic || '?'}-${p.line || '?'}` : '?';
const segHit = (a, b, c, d) => { const r = [b[0] - a[0], b[1] - a[1]], s2 = [d[0] - c[0], d[1] - c[1]], den = r[0] * s2[1] - r[1] * s2[0]; if (Math.abs(den) < 1e-9) return null;
  const t = ((c[0] - a[0]) * s2[1] - (c[1] - a[1]) * s2[0]) / den, u = ((c[0] - a[0]) * r[1] - (c[1] - a[1]) * r[0]) / den; return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? t : null; };
export const polyOf = (L, i) => { const p = []; for (let q = L.ls[i]; q < L.ls[i + 1]; q++) p.push([L.lp[2 * q], L.lp[2 * q + 1]]); return p; };
// Crossings of a polyline with roads, streams and other pipelines: [{ s (m along), kind: 'road'|'stream'|'pipe', x, z, name }]
// A null pipeline key selects watercourses alone for overhead spans.
export function crossingsOf(poly, L, selfKey) {
  const out = [], bb = p => { let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity; for (const [x, z] of p) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; } return [x0, z0, x1, z1]; };
  const B = bb(poly);
  for (let i = 0; i < L.lk.length; i++) {
    const k = L.lk[i], kind = k === 1 || k === 4 ? 'road' : k === 2 || k === 3 ? 'stream' : k === 6 ? 'pipe' : null; if (!kind) continue;
    if (selfKey === null && kind !== 'stream') continue;
    if (kind === 'pipe' && (!matchesPipe(L.lprops?.[i]) || pipeKey(L.lprops?.[i]) === selfKey)) continue;
    const q = polyOf(L, i), C = bb(q); if (C[0] > B[2] || C[2] < B[0] || C[1] > B[3] || C[3] < B[1]) continue;
    let s0 = 0;
    for (let a = 0; a < poly.length - 1; a++) {
      const len = Math.hypot(poly[a + 1][0] - poly[a][0], poly[a + 1][1] - poly[a][1]);
      for (let c = 0; c < q.length - 1; c++) { const t = segHit(poly[a], poly[a + 1], q[c], q[c + 1]);
        if (t !== null) out.push({ s: s0 + t * len, kind, x: poly[a][0] + (poly[a + 1][0] - poly[a][0]) * t, z: poly[a][1] + (poly[a + 1][1] - poly[a][1]) * t, name: kind === 'pipe' ? `${pipeKey(L.lprops?.[i])} ${L.lprops?.[i]?.sub || ''}` : L.lprops?.[i]?.name || '' }); }
      s0 += len;
    }
  }
  // one crossing per feature and place (pieces of one road can repeat it)
  return out.sort((a, b) => a.s - b.s).filter((c, n, arr) => !arr.slice(0, n).some(d => d.kind === c.kind && d.name === c.name && Math.abs(d.s - c.s) < (c.kind === 'road' ? 3 : 0.1)));
}
