// Spatial index in model metres. Reject lower-priority footprints that overlap
// the interior of accepted outlines, including duplicates at tile seams.
export class Footprints {
  cells = new Map();
  keys(ring) {
    let l = Infinity, t = Infinity, r = -Infinity, b = -Infinity;
    for (const [x,z] of ring) { l = Math.min(x,l); r = Math.max(x,r); t = Math.min(z,t); b = Math.max(z,b); }
    const keys = [];
    for (let i = Math.floor(l/64); i <= Math.floor(r/64); i++)
      for (let j = Math.floor(t/64); j <= Math.floor(b/64); j++) keys.push(i + ',' + j);
    return keys;
  }
  add(ring, info) {
    const item = { ring, info };
    for (const key of this.keys(ring)) {
      if (!this.cells.has(key)) this.cells.set(key, []);
      this.cells.get(key).push(item);
    }
  }
  match(ring) {
    const candidates = new Set(this.keys(ring).flatMap(k => this.cells.get(k) || []));
    for (const other of candidates) {
      if (overlap(ring, other.ring) || overlap(other.ring, ring)) return other;
    }
  }
  // How much of a ring (0 to 1) lies under outlines already here. Catches one large outline over many small ones.
  share(ring) {
    const near = [...new Set(this.keys(ring).flatMap(k => this.cells.get(k) || []))]; if (!near.length) return 0;
    let l = Infinity, t = Infinity, r = -Infinity, b = -Infinity, n = 0, hit = 0;
    for (const [x,z] of ring) { l = Math.min(x,l); r = Math.max(x,r); t = Math.min(z,t); b = Math.max(z,b); }
    for (let i = 0; i < 12; i++) for (let j = 0; j < 12; j++) {
      const x = l + (r-l)*(i+.5)/12, z = t + (b-t)*(j+.5)/12;
      if (!inside(ring,x,z)) continue;
      n++; if (near.some(o => inside(o.ring,x,z))) hit++;
    }
    return n ? hit/n : 0;
  }
}

export function inside(ring, x, z) {
  let c = false;
  for (let i = 0, j = ring.length-1; i < ring.length; j = i++) {
    const [a,b] = ring[i], [d,e] = ring[j];
    if ((b > z) !== (e > z) && x < (d-a)*(z-b)/(e-b)+a) c = !c;
  }
  return c;
}
function overlap(a,b) {
  let x = 0, z = 0;
  for (const [u,v] of a) { x += u/a.length; z += v/a.length; }
  if (inside(a,x,z) && inside(b,x,z)) return true;
  // Inset probes keep adjoining units with a shared wall separate.
  let n = 0;
  for (const [u,v] of a) {
    const i = u*.92+x*.08, j = v*.92+z*.08;
    if (inside(b,i,j) && inside(a,i,j) && ++n >= Math.ceil(a.length*.25)) return true;
  }
  return false;
}

// Edmonton's open data server sometimes leaves one request hanging while others answer in about a second. Ask a second
// time after `again` ms and take whichever answers first. The repeat skips the browser cache, which would make it queue
// behind the stuck one. A refused request is not repeated.
export async function cityFetch(url, { again = 2000, wait = 5000 } = {}) {
  const stop = new AbortController(), signal = AbortSignal.any([stop.signal, AbortSignal.timeout(wait)]);
  const ask = async init => { const res = await fetch(url, { signal, ...init }); if (!res.ok) throw Error('City data unavailable'); return res.json(); };
  let timer;
  const repeat = new Promise(resolve => { timer = setTimeout(() => ask({ cache: 'no-store' }).then(resolve, () => {}), again); });
  try { return await Promise.race([ask(), repeat]); }
  finally { clearTimeout(timer); stop.abort(); }
}

export async function cityRoofs(corners, loc) {
  const roofs = new Footprints(), features = [];
  const x = corners.map(c=>c[0]), y = corners.map(c=>c[1]);
  const west = Math.min(...x), east = Math.max(...x), north = Math.max(...y), south = Math.min(...y);
  if (east < -113.75 || west > -113.24 || north < 53.33 || south > 53.73) return { roofs, features };
  const params = new URLSearchParams({ $where: `within_box(the_geom,${north},${west},${south},${east})`, $limit: 10000 });
  try {
    for (const f of (await cityFetch('https://data.edmonton.ca/resource/jpxi-a9a5.geojson?' + params)).features) {
      const height = +f.properties.building_height;
      if (!(height > 2 && height < 350)) continue;
      const polys = f.geometry?.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry?.coordinates || [];
      for (const poly of polys) {
        const ring = poly[0].slice(0,-1).map(([lng,lat])=>loc(lng,lat));
        if (ring.length < 3) continue;
        roofs.add(ring, height);
        features.push({ properties: { height, '@geometry_source': 'Edmonton 2019' }, toGeoJSON: () => ({geometry: {type:'Polygon',coordinates:poly}}) });
      }
    }
  } catch { /* optional historic data */ }
  return { roofs, features };
}

// Overture IDs and centres from the 2026-11-18 tiles. Keep the location
// check even for named structures (e.g. Edmonton also has a CN Tower).
export const landmarks = [
  ['globe','USJ entrance globe',135.4352965,34.6679581,null],
  ['eiffel', 'Eiffel Tower', 2.29450, 48.85826, null],
  ['calgary', 'Calgary Tower', -114.06313, 51.04430, '9e1bc769-6235-4acb-afb9-3eb0a9a339cd'],
  ['cn', 'CN Tower', -79.38709, 43.64256, 'f8848705-3eb8-47b3-b30e-52f44e9d1195'],
  ['rogers_to', 'Rogers Centre', -79.38920, 43.64166, null],
  ['canada_place', 'Canada Place', -123.11050, 49.28890, null],
  ['bc_place', 'BC Place', -123.11201, 49.27669, null],
  ['olympic_mtl', 'Olympic Stadium', -73.55165, 45.55780, null],
  ['biosphere', 'Biosphère', -73.53143, 45.51409, null],
  ['oslo_opera', 'Oslo Opera House', 10.75268, 59.90752, null],
  ['atomium', 'Atomium', 4.34165, 50.89517, null],
  ['sky_tower_ak', 'Sky Tower', 174.76218, -36.84846, null],
  ['cologne_dom', 'Cologne Cathedral', 6.95814, 50.94130, null],
  ['lions_gate', 'Lions Gate Bridge', -123.13895, 49.31504, null],
  ['louvre_pyramid', 'Louvre Pyramid', 2.33584, 48.86099, null],
  ['arc_triomphe', 'Arc de Triomphe', 2.29504, 48.87378, null],
  ['notre_dame', 'Notre-Dame de Paris', 2.35005, 48.85294, null],
  ['grossmunster', 'Grossmünster', 8.54391, 47.37012, null],
  ['hanover_rathaus', 'New Town Hall Hanover', 9.73735, 52.36722, null],
  ['parliament_ott', 'Parliament Hill', -75.69964, 45.42479, null],
  ['frontenac', 'Château Frontenac', -71.20505, 46.81131, null],
  ['space_needle', 'Space Needle', -122.34930, 47.62051, null],
  ['transamerica', 'Transamerica Pyramid', -122.40279, 37.79519, null],
  ['sydney_opera', 'Sydney Opera House', 151.21512, -33.85720, null],
  ['sydney_harbour', 'Sydney Harbour Bridge', 151.21078, -33.85212, null],
  ['tokyo_tower', 'Tokyo Tower', 139.74554, 35.65845, null],
  ['tokyo_skytree', 'Tokyo Skytree', 139.81071, 35.71005, null],
  ['big_ben', 'Big Ben & Palace of Westminster', -0.12457, 51.50069, null],
  ['tower_bridge', 'Tower Bridge', -0.07537, 51.50552, null],
  ['statue_liberty', 'Statue of Liberty', -74.04455, 40.68925, null],
  ['bow', 'The Bow', -114.06197, 51.04786, '4a0c62e6-19b1-44dc-ad19-bcf51076781a'],
  ['brook', 'Brookfield Place', -114.06603, 51.04718, 'da351e04-3135-42d2-8f81-0748c6afa0a3'],
  ['library', 'Calgary Central Library', -114.05507, 51.04552, 'cf0da3d3-28b0-429d-a84a-b36b8bae3767'],
  ['telus', 'TELUS Sky', -114.06357, 51.04680, null],
  ['saddledome', 'Scotiabank Saddledome', -114.05196, 51.03741, null],
  ['peace', 'Peace Bridge', -114.07891, 51.05391, null],
  ['leg', 'Alberta Legislature Building', -113.50663, 53.53355, 'df69d9c1-d3de-42e6-a364-5d6332e99692'],
  ['arena', 'Rogers Place', -113.49779, 53.54679, 'e16ef00c-ed50-46a4-8c21-d676cd8aa4da'],
  ['glass', 'Muttart Conservatory', -113.47728, 53.53521, null],
  ['commonwealth', 'Commonwealth Stadium', -113.47625, 53.55965, null],
  ['giza', 'Great Pyramid of Giza', 31.1342, 29.9792, null],
  ['chichen_itza', 'Chichén Itzá (El Castillo)', -88.5678, 20.6843, null],
  ['colosseum', 'Colosseum', 12.4922, 41.8902, null],
  ['pantheon', 'Pantheon', 12.4769, 41.8986, null],
  ['parthenon', 'Parthenon', 23.7267, 37.9715, null],
  ['taj_mahal', 'Taj Mahal', 78.0421, 27.1751, null],
  ['pont_du_gard', 'Pont du Gard', 4.5350, 43.9476, null],
  ['angkor_wat', 'Angkor Wat', 103.8670, 13.4125, null],
  ['teotihuacan', 'Teotihuacan (Pyramid of the Sun)', -98.8435, 19.6923, null],
  ['tikal', 'Tikal (Temple I)', -89.6237, 17.2220, null],
  ['borobudur', 'Borobudur', 110.2038, -7.6079, null],
  ['prambanan', 'Prambanan', 110.4915, -7.7520, null],
  ['ziggurat_ur', 'Great Ziggurat of Ur', 46.1031, 30.9628, null],
  ['machu_picchu', 'Machu Picchu', -72.5450, -13.1631, null],
  ['roman_forum', 'Roman Forum', 12.4853, 41.8925, null],
  ['epidaurus', 'Ancient Theatre of Epidaurus', 23.0792, 37.5960, null],
  ['pompeii', 'Pompeii Amphitheatre', 14.4950, 40.7513, null],
  ['segovia_aqueduct', 'Aqueduct of Segovia', -4.1177, 40.9481, null],
  ['pula_arena', 'Pula Arena', 13.8501, 44.8732, null],
  ['ephesus', 'Library of Celsus (Ephesus)', 27.3409, 37.9390, null],
  ['neuschwanstein', 'Neuschwanstein Castle', 10.7498, 47.5576, null],
  ['himeji_castle', 'Himeji Castle', 134.6939, 34.8394, null],
  ['osaka_castle', 'Osaka Castle', 135.5262, 34.6873, null],
  ['mont_saint_michel', 'Mont-Saint-Michel', -1.5115, 48.6361, null],
  ['tower_of_london', 'Tower of London', -0.0759, 51.5081, null],
  ['castel_sant_angelo', 'Castel Sant\'Angelo', 12.4663, 41.9031, null],
  ['naarden', 'Naarden Star Fort', 5.1620, 52.2952, null],
  ['edinburgh_castle', 'Edinburgh Castle', -3.1999, 55.9486, null],
  ['alhambra', 'Alhambra', -3.5881, 37.1761, null],
  ['chambord', 'Château de Chambord', 1.5172, 47.6161, null],
  ['windsor_castle', 'Windsor Castle', -0.6044, 51.4839, null],
  ['carcassonne', 'Citadel of Carcassonne', 2.3638, 43.2066, null],
  ['palmanova', 'Palmanova Star Fort', 13.3100, 45.9056, null],
  ['prague_castle', 'Prague Castle', 14.4016, 50.0911, null]
];
export const LANDMARK_HEIGHTS = {
  glass: 17.6, commonwealth: 44.5, saddledome: 43.0, peace: 6.2, rogers_to: 86.0, bc_place: 64.0, canada_place: 38.0,
  olympic_mtl: 165.0, biosphere: 62.0, oslo_opera: 38.0, atomium: 102.0, sky_tower_ak: 328.0, cologne_dom: 157.4,
  lions_gate: 111.0, louvre_pyramid: 21.6, arc_triomphe: 50.0, notre_dame: 96.0, grossmunster: 62.0, hanover_rathaus: 97.7,
  parliament_ott: 92.2, frontenac: 80.0, space_needle: 184.0, transamerica: 260.0, sydney_opera: 65.0, sydney_harbour: 134.0,
  tokyo_tower: 333.0, tokyo_skytree: 634.0, big_ben: 96.0, tower_bridge: 65.0, statue_liberty: 93.0, giza: 138.8,
  chichen_itza: 30.0, colosseum: 48.5, pantheon: 43.3, parthenon: 13.7, taj_mahal: 73.0, pont_du_gard: 48.8,
  angkor_wat: 65.0, teotihuacan: 65.5, tikal: 47.0, borobudur: 35.0, prambanan: 47.0, ziggurat_ur: 30.0,
  machu_picchu: 25.0, roman_forum: 26.0, epidaurus: 24.0, pompeii: 16.0, segovia_aqueduct: 28.5, pula_arena: 32.4,
  ephesus: 19.5, neuschwanstein: 65.0, himeji_castle: 46.4, osaka_castle: 54.8, mont_saint_michel: 92.0,
  tower_of_london: 27.4, castel_sant_angelo: 48.0, naarden: 43.0, edinburgh_castle: 38.0, alhambra: 30.0,
  chambord: 56.0, windsor_castle: 36.0, carcassonne: 32.0, palmanova: 34.0, prague_castle: 96.5,
};
export function siteLandmarks(loc, w, d) {
  return landmarks.flatMap(([key,name,lon,lat,id,pack]) => {
    const [x,z] = loc(lon,lat);
    return Math.abs(x) < w && Math.abs(z) < d ? [{ key,name,id,x,z,...pack }] : [];
  });
}
export function facade(p, height, key) {
  const type = (p.class || '') + ' ' + (p.subtype || '');
  if (key === 'bow') return 4;
  if (key === 'brook') return 5;
  if (key === 'library') return 6;
  if (key === 'telus') return 20;
  if (key === 'stantec') return 10;
  if (key === 'jw') return 11;
  if (key === 'epcor') return 12;
  if (key === 'museum') return 13;
  if (key === 'hall') return 14;
  if (key === 'gallery') return 15;
  if (key === 'bell') return 16;
  if (key === 'arena') return 7;
  if (key === 'leg') return 8;
  if (/warehouse|industrial|agricultural|barn|farm|garage|shed|parking/.test(type)) return 3;
  if (/civic|public|government|school|university|college|hospital|church|cathedral|mosque|synagogue|temple|library|museum|courthouse|fire_station/.test(type)) return 18;
  if (/retail|supermarket|shop|mall|kiosk|restaurant/.test(type) && height <= 14) return 19;
  if (/office|commercial|hotel|retail/.test(type)) return 2;
  if (height > 52) return 17;
  return height > 14 ? 1 : 0;
}

// Optional, site-sized exports from Statistics Canada or Microsoft. Only
// geometry and numeric height travel into the model, never file attributes.
export function readFootprints(data) {
  if (data?.type!=='FeatureCollection' || !Array.isArray(data.features))
    throw Error('Choose a WGS84 GeoJSON FeatureCollection.');
  const out=[];
  for (const f of data.features) {
    const g=f?.geometry, p=f?.properties || {};
    const polys=g?.type==='Polygon' ? [g.coordinates] : g?.type==='MultiPolygon' ? g.coordinates : [];
    for (const poly of polys || []) {
      const ring=poly?.[0];
      if (!Array.isArray(ring) || ring.length<4 || !ring.every(v=>Array.isArray(v) && Number.isFinite(v[0]) && Math.abs(v[0])<=180 && Number.isFinite(v[1]) && Math.abs(v[1])<=90)) continue;
      const [x,y]=ring[0];
      if (ring.some(([a,b])=>Math.abs(x-a)>.1 || Math.abs(y-b)>.1)) continue;
      const height=Number(p.height ?? p.Height ?? p.building_height);
      out.push({ ring, height:height>0 && height<1000 ? height : null });
    }
  }
  if (!out.length) throw Error('No valid WGS84 building polygons in this file.');
  return out;
}

// Centre and major axis from OSM ways 382746499 and 204068874, © OSM contributors.
// Nominal wheel dimensions are display defaults, overridden by source tags.
export const observationWheels = [
  {key:'tempozan', name:'Tempozan Ferris Wheel', center:[135.430971,34.656203], end:[135.431345,34.655853], height:112.5, diameter:100, cabins:60},
  {key:'eye', name:'London Eye', center:[-.1196765,51.5033416], end:[-.119553,51.503943], height:135, diameter:120, cabins:32}
];
