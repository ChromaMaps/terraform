// Shareable 3D view URL state and safe export filenames (zero external dependencies).
const LOOKS = new Set(['model', 'realistic', 'imagery', 'hillshade']);
const VIEWS = new Set(['persp', 'axo', 'plan']);
const DAYS = new Set(['low', 'high', 'warm']);
const bearing = v => { const n = Number(v); return v !== '' && Number.isFinite(n) && n >= 0 && n <= 360 ? String(Math.round(n) % 360) : '225'; };
const ROADS = new Set(['auto', 'model', 'realistic']);

const r1 = v => Math.round(v * 10) / 10;
const r2 = v => Math.round(v * 100) / 100;

export function encodeViewState(s) {
  if (!s || !LOOKS.has(s.look) || !VIEWS.has(s.view)) return '';
  const nums = [s.ex, s.px, s.py, s.pz, s.tx, s.ty, s.tz, s.zoom ?? 1];
  if (!nums.every(Number.isFinite)) return '';
  const ex = Math.min(5, Math.max(1, r2(s.ex)));
  const day = DAYS.has(s.day) ? s.day : 'warm';
  const az = bearing(s.az ?? '');
  const out = [
    s.look, s.view, ex, day, az,
    r1(s.px), r1(s.py), r1(s.pz),
    r1(s.tx), r1(s.ty), r1(s.tz),
    r2(Math.max(0.1, Math.min(50, s.zoom ?? 1))),
  ];
  const alt = s.sunMoved && Number.isFinite(s.alt) ? Math.round(s.alt) : null;
  if ((s.roadStyle && s.roadStyle !== 'auto' && ROADS.has(s.roadStyle)) || s.allLookLight || alt !== null) {
    out.push(ROADS.has(s.roadStyle) ? s.roadStyle : 'auto', s.allLookLight ? 1 : 0);
    if (alt !== null) out.push(alt);
  }
  return out.join(',');
}

export function decodeViewState(raw) {
  if (!raw || typeof raw !== 'string') return null;
  const p = raw.split(',');
  if (p.length < 11) return null;
  const [look, view, exS, day, az, pxS, pyS, pzS, txS, tyS, tzS, zoomS, roadS, allLightS, altS] = p;
  if (!LOOKS.has(look) || !VIEWS.has(view)) return null;
  const [ex, px, py, pz, tx, ty, tz] = [exS, pxS, pyS, pzS, txS, tyS, tzS].map(Number);
  const zoom = zoomS !== undefined ? Number(zoomS) : 1;
  if (![ex, px, py, pz, tx, ty, tz, zoom].every(Number.isFinite)) return null;
  if (ex < 1 || ex > 5 || zoom <= 0 || zoom > 50) return null;
  if (Math.hypot(px - tx, py - ty, pz - tz) < 1) return null;
  const out = {
    look, view, ex,
    day: DAYS.has(day) ? day : 'warm',
    az: bearing(az),
    px, py, pz, tx, ty, tz, zoom,
  };
  if (roadS !== undefined && ROADS.has(roadS)) out.roadStyle = roadS;
  if (allLightS !== undefined) out.allLookLight = allLightS === '1';
  if (altS !== undefined && +altS >= 5 && +altS <= 85) { out.alt = +altS; out.sunMoved = true; }
  return out;
}

export function buildShareUrl(baseHref, frame, state, map = '') {
  const url = new URL(baseHref);
  url.searchParams.delete('explore');
  const v = encodeViewState(state);
  if (v) url.searchParams.set('v', v);
  else url.searchParams.delete('v');
  if (/^[a-z_]+$/.test(map) && map !== 'meet') url.searchParams.set('map', map); else url.searchParams.delete('map');   // the map shown on the ground
  url.hash = `#${frame.lat.toFixed(5)},${frame.lon.toFixed(5)},${frame.width},${frame.height},${frame.shape}`;
  return url.href;
}

export function exportFilename(frame, ext) {
  const lat = Number(frame?.lat || 0).toFixed(3);
  const lon = Number(frame?.lon || 0).toFixed(3);
  const span = Math.round(Math.max(frame?.width || 0, frame?.height || 0));
  return `terraform-${lat}_${lon}-${span}m.${ext}`;
}
