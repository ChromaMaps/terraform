// Ground map overlays (InSAR, Flood, Geology, Wetlands, Permafrost, Slope/TWI, Wildfire) and `maps` API extracted from viewer3d.js.
import { CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import * as TC from './terrain-core.js?v=5.61.0';
import { $ } from './app-shared.js?v=5.61.0';
import { read as readMap, boxOf } from './ground-maps.js?v=5.61.0';

export const inInSAR = f => !!f && TC.nearCanada(f) && f.lat <= 77;
export const inFlood = f => !!f && f.lat > -50 && f.lat < 80;
export const inGeology = f => !!f;
export const inAlberta = f => !!f && f.lat >= 48.95 && f.lat <= 60.05 && f.lon >= -120.05 && f.lon <= -109.95;
export const inSoils = f => !!f && f.lat > -60 && f.lat < 84;
export const inWetlands = f => !!f && f.lat > -50 && f.lat < 80;
export const inPermafrost = f => !!f;
export const inWildfires = f => !!f && (TC.nearCanada(f) || (f.lat >= 18 && f.lat <= 72 && f.lon >= -179 && f.lon <= -65));

export function bindOverlays({
  getModel, getLook, setLook, group, pipeMat, groundAt, applyLook, dissolve, status,
  markDirty, markCameraDirty, loadMod, getMod, getOverlay, siteKey,
}) {
  // ---------- Sentinel-1 InSAR active ground deformation (NRCan pilot 2017–2024, 40 m) ----------
  let insarOn = false, insarMode = 'vertical', insarThr = 3, insarFlip = true, insarToken = 0;
  function updateInSARNote(entry) {
    $('insarThrV').textContent = `±${insarThr.toFixed(1)} mm/yr`;
    if (!entry) { $('insarNote').textContent = 'Reading NRCan Sentinel-1 InSAR (2017–2024)…'; return; }
    if (entry.error) { $('insarNote').textContent = `Could not load InSAR: ${entry.error}`; return; }
    if (entry.data.empty) { $('insarNote').textContent = entry.data.reason; return; }
    const im = getMod('insar');
    const spec = im?.INSAR_MODES?.[insarMode] || im?.INSAR_MODES?.vertical || { neg: 'subsiding', pos: 'uplifting' };
    const { minMm, maxMm } = entry.data;
    const negCol = insarFlip ? '#2f7ec7' : '#c93b2b', posCol = insarFlip ? '#c93b2b' : '#2f7ec7';
    $('insarNote').innerHTML = `Range ${minMm >= 0 ? '+' : ''}${minMm.toFixed(1)} to ${maxMm >= 0 ? '+' : ''}${maxMm.toFixed(1)} mm/yr (2017–2024, 40 m).`
      + ` <span class="leg"><i style="background:${negCol}"></i>${spec.neg} <i style="background:${posCol}"></i>${spec.pos}</span><br>NRCan Sentinel-1 pilot · may contain processing artifacts.`;
  }
  async function loadInSAR() {
    const M = getModel();
    if (!M || !insarOn) return;
    const model = M, mode = insarMode, tok = ++insarToken;
    M.insar ??= {};
    if (M.insar[mode]) { updateInSARNote(M.insar[mode]); applyLook(); return; }
    updateInSARNote(null);
    status('Reading NRCan InSAR ground movement…');
    try {
      await bring(model, 'insar', mode);
      if (getModel() !== model || tok !== insarToken || !insarOn) return;
      updateInSARNote(model.insar[mode]);
      status(null);
      applyLook();
    } catch (err) {
      if (getModel() !== model || tok !== insarToken || err.name === 'AbortError') return;
      console.warn(err);
      updateInSARNote({ error: err.message || 'request failed' });
      status(null);
    }
  }
  function syncAnalysisUI() {
    dispatchEvent(new Event('mapschange'));
  }
  let meetCv = null;                                                 // the menu bar's own map: where the ticked ones meet
  function clearOverlays(except = '') {
    meetCv = null;
    if (except !== 'ana'   && anaOn)   { anaOn = false;   $('anaPnl').classList.add('hidden'); }
    if (except !== 'insar' && insarOn) { insarOn = false; $('insarPnl').classList.add('hidden'); }
    if (except !== 'flood' && floodOn) { floodOn = false; $('floodPnl').classList.add('hidden'); }
    if (except !== 'geo'   && geoOn)   { geoOn = false;   $('geoPnl').classList.add('hidden'); }
    if (except !== 'wet'   && wetOn)   { wetOn = false;   $('wetPnl').classList.add('hidden'); }
    if (except !== 'pf'    && pfOn)    { pfOn = false;    $('pfPnl').classList.add('hidden'); }
    if (except !== 'wf'    && wfOn)    { wfOn = false;    $('wfPnl').classList.add('hidden'); }
    if (except !== 'soil'  && soilOn)  { soilOn = false;  $('soilPnl').classList.add('hidden'); }
    syncAnalysisUI();
  }
  function setInSAR(on) {
    const M = getModel();
    insarOn = !!on && !!M && inInSAR(M.g.frame);
    if (insarOn) clearOverlays('insar');
    $('insarPnl').classList.toggle('hidden', !insarOn);
    syncAnalysisUI();
    if (insarOn) { loadInSAR(); }
    else if (M) applyLook();
  }
  function insarAt(x, z) {
    const M = getModel();
    if (!M) return '';
    const g = M.g, e = g.x0 + g.nx * g.cell / 2 + x, n = g.y0 - g.ny * g.cell / 2 - z;
    if (anaOn && M.ana) {
      const s = M.ana.sampleLocal(x, z);
      if (!s) return '';
      if (anaMode === 'twi') return !(s.twi === s.twi) ? 'Open water' : `TWI ${s.twi.toFixed(1)} · upslope ${s.open ? 'at least ' : ''}${s.areaHa >= 1 ? `${s.areaHa.toFixed(2)} ha` : `${Math.round(s.areaHa * 10000)} m²`}${s.open ? ', more comes from outside the site' : ''} · slope ${s.deg.toFixed(1)} deg`;
      return `Slope ${s.deg.toFixed(1)} deg (${s.pct.toFixed(0)}%, ${s.hv})${s.aspect ? ` facing ${s.aspect}` : ''}, ${M.ana.slope.cell} m grid`;
    }
    const gh = getMod('geohazards');
    if (wfOn && M.wf?.data && !M.wf.data.empty && gh) {
      const hit = gh.wildfireAt(M.wf.data, e, n);
      return hit ? [hit.name, hit.detail].filter(Boolean).join(' · ') : 'No mapped burn at this point';
    }
    if (pfOn && M.pf?.[pfLayer]?.data && !M.pf[pfLayer].data.empty && gh) {
      const hit = gh.permafrostAt(M.pf[pfLayer].data, e, n);
      return hit ? [hit.name, hit.detail].filter(Boolean).join(' · ') : 'No mapped permafrost at this point';
    }
    const gm = getMod('geology');
    if (geoOn && M.geo?.[geoKind]?.data && !M.geo[geoKind].data.empty && gm) {
      const hit = gm.geologyAt(M.geo[geoKind].data, e, n), step = M.geo[geoKind].data.stepAt?.(e, n);
      if (step) return [`Bedrock surface ${gm.stepName(step)} above sea level`, gm.depthRange(groundAt(x, z) + g.zmin, step), hit && [hit.name, hit.detail].filter(Boolean).join(' · '), M.geo[geoKind].data.sourceLabel].filter(Boolean).join(' · ');
      if (hit) return [hit.name, hit.detail, M.geo[geoKind].data.sourceLabel].filter(Boolean).join(' · ');
      const d = M.geo[geoKind].data; if (d.source === 'AGS_LINES') return `${readMap(geoKind, maps.shape(geoKind), boxOf(g), x, z)} · ${d.sourceLabel}`;   // the line within 50 m, or that there is none
      return d.source === 'AGS' || d.source === 'OGS' || d.source === 'SGS' || d.source === 'MACROSTRAT' ? `${geoKind === 'aggregate' ? 'No sand or gravel mapped' : 'Not mapped'} here · ${d.sourceLabel}` : `${d.sourceLabel}, read from its colours`;
    }
    if (soilOn && M.soil?.[soilProp]?.data && !M.soil[soilProp].data.empty) {
      const [lon, lat] = TC.fromUTM(g.zone, e, n);
      const sd = M.soil[soilProp].data, v = sd.sampleLonLat(lon, lat);
      return Number.isFinite(v) ? `Soil ${sd.spec.label.toLowerCase()} (0–5 cm): ${v.toFixed(sd.spec.unit === 'g/cm³' ? 2 : 1)} ${sd.spec.unit} · ${sd.source}` : `No soil data here (${sd.source})`;
    }
    const wm = getMod('wetlands');
    if (wetOn && M.wet?.data && !M.wet.data.empty && wm) {
      const [lon, lat] = TC.fromUTM(g.zone, e, n);
      const cls = M.wet.data.sampleLonLat(lon, lat);
      const from = `${M.wet.data.source}, ${M.wet.data.res} m`; return wm.WETLAND_CLASSES[cls] ? `Wetland: ${wm.WETLAND_CLASSES[cls].name} (${from})` : cls === wm.NO_DATA ? `No wetland data here (${from})` : `Not wetland (${from})`;
    }
    const fm = getMod('flood');
    if (floodOn && M.flood?.[floodMode]?.data && !M.flood[floodMode].data.empty && fm) {
      const [lon, lat] = TC.fromUTM(g.zone, e, n);
      const fd = M.flood[floodMode].data, pct = fd.sampleLonLat(lon, lat);
      const spec = fd.spec || fm.FLOOD_MODES[floodMode] || fm.FLOOD_MODES.historic;
      return Number.isFinite(pct) ? `${fd.crs === 'EPSG:4326' ? 'Surface water occurrence' : `Flood susceptibility (${spec.label})`}: ${Math.round(pct)}%` : '';
    }
    const im = getMod('insar');
    if (!insarOn || !M.insar?.[insarMode]?.data || M.insar[insarMode].data.empty || !im) return '';
    const [lon, lat] = TC.fromUTM(g.zone, e, n);
    const mm = M.insar[insarMode].data.sampleLonLat(lon, lat);
    if (!Number.isFinite(mm)) return 'InSAR: no signal';
    const spec = im.INSAR_MODES[insarMode] || im.INSAR_MODES.vertical;
    const dir = Math.abs(mm) < 0.5 ? 'stable' : mm < 0 ? spec.neg : spec.pos;
    return `InSAR ${spec.label}: ${mm >= 0 ? '+' : ''}${mm.toFixed(1)} mm/yr (${dir})`;
  }
  $('insarMode').onchange = () => { insarMode = $('insarMode').value; if (insarOn) loadInSAR(); };
  $('insarThr').oninput = () => { const M = getModel(); insarThr = +$('insarThr').value; if (insarOn && M?.insar?.[insarMode]) { updateInSARNote(M.insar[insarMode]); applyLook(); } };
  $('insarFlip').onchange = () => { const M = getModel(); insarFlip = $('insarFlip').checked; if (insarOn && M?.insar?.[insarMode]) { updateInSARNote(M.insar[insarMode]); applyLook(); } };

  // ---------- NRCan Flood Susceptibility (30 m) + Historical Flood Archive ----------
  let floodOn = false, floodMode = 'historic', floodThr = 20, floodExt = true, floodToken = 0;
  function updateFloodNote(entry, hist) {
    $('floodThrV').textContent = `${floodThr}%`;
    if (!entry) { $('floodNote').textContent = 'Reading NRCan flood susceptibility and historical archive…'; return; }
    if (entry.error) { $('floodNote').textContent = `Could not load flood data: ${entry.error}`; return; }
    if (entry.data.empty) { $('floodNote').textContent = entry.data.reason; return; }
    if (entry.data.crs === 'EPSG:4326') {
      $('floodNote').innerHTML = `Peak ${Math.round(entry.data.maxPct)}% surface water occurrence (1984–2021, 30 m, JRC Global Surface Water). <span class="leg"><i style="background:#2980d6"></i>water occurrence</span>`;
      return;
    }
    const evs = hist?.events || [];
    const yrs = evs.length ? `Recorded floods nearby: ${evs.slice(0, 6).map(e => e.year).join(', ')}${evs.length > 6 ? ` (+${evs.length - 6})` : ''}.` : hist?.failed?.includes('flood records') ? '' : 'No recorded NRCan flood events near this frame.', lost = hist?.failed?.length ? `Could not load: ${hist.failed.join(' and ')}. Turn Flood off and on to try again.` : '';
    $('floodNote').innerHTML = `Peak ${Math.round(entry.data.maxPct)}% susceptibility (30 m). A national model for regional screening: not a flood chance for one spot.`
      + ` <span class="leg"><i style="background:#2980d6"></i>susceptibility <i style="background:#d646b2"></i>mapped flood</span><br>${[yrs, lost].filter(Boolean).join(' ')}`;
  }
  async function loadFlood() {
    const M = getModel();
    if (!M || !floodOn) return;
    const model = M, mode = floodMode, tok = ++floodToken;
    M.flood ??= {};
    if (M.flood[mode] && M.floodHist && !M.floodHist.failed?.length) { updateFloodNote(M.flood[mode], M.floodHist); applyLook(); return; }
    updateFloodNote(null, null);
    status('Reading NRCan flood susceptibility & historical archive…');
    try {
      await bring(model, 'flood', mode);
      if (getModel() !== model || tok !== floodToken || !floodOn) return;
      updateFloodNote(model.flood[mode], model.floodHist);
      status(null);
      applyLook();
    } catch (err) {
      if (getModel() !== model || tok !== floodToken || err.name === 'AbortError') return;
      console.warn(err);
      updateFloodNote({ error: err.message || 'request failed' }, null);
      status(null);
    }
  }
  function setFlood(on) {
    const M = getModel();
    floodOn = !!on && !!M && inFlood(M.g.frame);
    if (floodOn) clearOverlays('flood');
    $('floodPnl').classList.toggle('hidden', !floodOn);
    syncAnalysisUI();
    if (floodOn) { loadFlood(); }
    else if (M) applyLook();
  }
  $('floodMode').onchange = () => { floodMode = $('floodMode').value; if (floodOn) loadFlood(); };
  $('floodThr').oninput = () => { const M = getModel(); floodThr = +$('floodThr').value; if (floodOn && M?.flood?.[floodMode]) { updateFloodNote(M.flood[floodMode], M.floodHist); applyLook(); } };
  $('floodExt').onchange = () => { const M = getModel(); floodExt = $('floodExt').checked; if (floodOn && M?.flood?.[floodMode]) applyLook(); };

  // ---------- Surficial & Bedrock Geology (AGS in Alberta, NRCan GSC across Canada) ----------
  let geoOn = false, geoKind = 'surficial', geoOp = 0.55, geoToken = 0;
  function updateGeoNote(entry) {
    $('geoOpV').textContent = `${Math.round(geoOp * 100)}%`;
    if (!entry) { $('geoNote').textContent = 'Reading surficial / bedrock geology…'; return; }
    if (entry.error) { $('geoNote').textContent = `Could not load geology: ${entry.error}`; return; }
    if (entry.data.empty) { $('geoNote').textContent = entry.data.reason || 'No geology data in this frame.'; return; }
    const escG = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    const leg = entry.data.legend.slice(0, 6).map(u => `<span class="leg"><i style="background:rgb(${u.rgb.join(',')})"></i>${escG(u.label)}</span>`).join(' ');
    $('geoNote').innerHTML = `${escG(entry.data.sourceLabel)}.${leg ? '<br>' + leg : ''}${['AGS', 'OGS', 'SGS', 'MACROSTRAT'].includes(entry.data.source) ? '<br>Click terrain to read unit &amp; lithology.' : ''}`;
  }
  async function loadGeology() {
    const M = getModel();
    if (!M || !geoOn) return;
    const model = M, kind = geoKind, tok = ++geoToken;
    M.geo ??= {};
    if (M.geo[kind]) { updateGeoNote(M.geo[kind]); applyLook(); return; }
    updateGeoNote(null);
    status('Reading surficial / bedrock geology…');
    try {
      await bring(model, 'geo', kind);
      if (getModel() !== model || tok !== geoToken || !geoOn) return;
      updateGeoNote(model.geo[kind]);
      status(null);
      applyLook();
    } catch (err) {
      if (getModel() !== model || tok !== geoToken || err.name === 'AbortError') return;
      console.warn(err);
      updateGeoNote({ error: err.message || 'request failed' });
      status(null);
    }
  }
  function setGeo(on) {
    const M = getModel();
    geoOn = !!on && !!M && inGeology(M.g.frame);
    if (geoOn) clearOverlays('geo');
    $('geoPnl').classList.toggle('hidden', !geoOn);
    syncAnalysisUI();
    if (geoOn) { loadGeology(); }
    else if (M) applyLook();
  }
  $('geoOp').oninput = () => { const M = getModel(); geoOp = +$('geoOp').value / 100; if (geoOn && M?.geo?.[geoKind]) { updateGeoNote(M.geo[geoKind]); applyLook(); } };

  // ---------- Canadian Wetland Inventory v3A (10 m national COG) ----------
  let wetOn = false, wetOp = 0.65, wetToken = 0;
  const wetClasses = new Set([1, 2, 3, 4, 5]);
  function updateWetNote(entry) {
    const M = getModel();
    $('wetOpV').textContent = `${Math.round(wetOp * 100)}%`;
    if (!entry) { $('wetNote').textContent = M && TC.nearCanada(M.g.frame) ? 'Reading Canadian Wetland Inventory (10 m)…' : 'Reading JRC Global Surface Water wetlands (30 m)…'; return; }
    if (entry.error) { $('wetNote').textContent = `Could not load wetlands: ${entry.error}`; return; }
    if (entry.data.empty) { $('wetNote').textContent = entry.data.reason; return; }
    const shown = [...wetClasses].reduce((s, c) => s + (entry.data.counts?.[c] || 0), 0);
    const pct = entry.data.total ? (shown / entry.data.total * 100).toFixed(1) : '0.0';
    $('wetNote').textContent = `${pct}% shown (${entry.data.source || 'CWI v3A'}, ${entry.data.res} m). Click terrain to identify class.`;
  }
  async function loadWetlands() {
    const M = getModel();
    if (!M || !wetOn) return;
    const model = M, tok = ++wetToken;
    if (M.wet) { updateWetNote(M.wet); applyLook(); return; }
    updateWetNote(null);
    status(TC.nearCanada(M.g.frame) ? 'Reading Canadian Wetland Inventory (10 m)…' : 'Reading JRC Global Surface Water wetlands (30 m)…');
    try {
      await bring(model, 'wet');
      if (getModel() !== model || tok !== wetToken || !wetOn) return;
      updateWetNote(model.wet);
      status(null);
      applyLook();
    } catch (err) {
      if (getModel() !== model || tok !== wetToken || err.name === 'AbortError') return;
      console.warn(err);
      updateWetNote({ error: err.message || 'request failed' });
      status(null);
    }
  }
  function setWet(on) {
    const M = getModel();
    wetOn = !!on && !!M && inWetlands(M.g.frame);
    if (wetOn) clearOverlays('wet');
    $('wetPnl').classList.toggle('hidden', !wetOn);
    syncAnalysisUI();
    if (wetOn) { loadWetlands(); }
    else if (M) applyLook();
  }
  $('wetOp').oninput = () => { const M = getModel(); wetOp = +$('wetOp').value / 100; if (wetOn && M?.wet) { updateWetNote(M.wet); applyLook(); } };
  for (const cb of document.querySelectorAll('[data-wcls]')) cb.onchange = () => {
    const M = getModel(), c = +cb.dataset.wcls;
    if (cb.checked) wetClasses.add(c); else wetClasses.delete(c);
    if (wetOn && M?.wet) { updateWetNote(M.wet); applyLook(); }
  };

  // ---------- Permafrost (Government of Canada / AAFC National Ecological Framework) ----------
  let pfOn = false, pfLayer = 0, pfOp = 0.55, pfToken = 0;
  function updatePfNote(entry) {
    $('pfOpV').textContent = `${Math.round(pfOp * 100)}%`;
    if (!entry) { $('pfNote').textContent = 'Reading permafrost extent & ground ice…'; return; }
    if (entry.error) { $('pfNote').textContent = `Could not load permafrost: ${entry.error}`; return; }
    if (entry.data.empty) { $('pfNote').textContent = entry.data.reason; return; }
    const escP = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    const leg = entry.data.legend.map(u => `<span class="leg"><i style="background:rgb(${u.rgb.join(',')})"></i>${escP(u.label)}</span>`).join(' ');
    const hint = entry.data.source === 'GLIMS Global Glaciers' ? 'Click terrain for glacier name &amp; survey year.' : 'Click terrain for zone &amp; ground ice content.';
    $('pfNote').innerHTML = `${leg}<br>${hint}`;
  }
  async function loadPermafrost() {
    const M = getModel();
    if (!M || !pfOn) return;
    const model = M, layer = pfLayer, tok = ++pfToken;
    M.pf ??= {};
    if (M.pf[layer]) { updatePfNote(M.pf[layer]); applyLook(); return; }
    updatePfNote(null);
    status('Reading permafrost extent & ground ice…');
    try {
      await bring(model, 'pf', layer);
      if (getModel() !== model || tok !== pfToken || !pfOn) return;
      updatePfNote(model.pf[layer]);
      status(null);
      applyLook();
    } catch (err) {
      if (getModel() !== model || tok !== pfToken || err.name === 'AbortError') return;
      console.warn(err);
      updatePfNote({ error: err.message || 'request failed' });
      status(null);
    }
  }
  function setPermafrost(on) {
    const M = getModel();
    pfOn = !!on && !!M && inPermafrost(M.g.frame);
    if (pfOn) clearOverlays('pf');
    $('pfPnl').classList.toggle('hidden', !pfOn);
    syncAnalysisUI();
    if (pfOn) { loadPermafrost(); }
    else if (M) applyLook();
  }
  $('pfOp').oninput = () => { const M = getModel(); pfOp = +$('pfOp').value / 100; if (pfOn && M?.pf?.[pfLayer]) { updatePfNote(M.pf[pfLayer]); applyLook(); } };

  // ---------- Local 1 m Lidar Slope Angle & Drainage / Topographic Wetness Index (TWI) ----------
  let anaOn = false, anaMode = 'slope', anaThr = 5; const anaThrs = { slope: 5, twi: 8 };
  function syncAnaControls() {
    const M = getModel(), sl = $('anaThr');
    if (anaMode === 'twi') { sl.min = '4'; sl.max = '14'; sl.step = '0.5'; sl.value = String(anaThr); $('anaThrV').textContent = `TWI ${anaThr.toFixed(1)}`; }
    else { sl.min = '0'; sl.max = '35'; sl.step = '1'; sl.value = String(anaThr); $('anaThrV').textContent = `${anaThr} deg`; }
    if (!M?.ana) return;
    $('anaNote').innerHTML = anaMode === 'twi'
      ? `D8 drainage / wetness from ${M.ana.wet.cell} m grid. <span class="leg"><i style="background:#4eced0"></i>seepage <i style="background:#183492"></i>channel</span><br>Rain on this site only. Water coming from outside is not counted. Rivers and lakes are left out. Click terrain for TWI &amp; upslope area.`
      : `Steepest ${M.ana.maxSlope.toFixed(0)} deg (${M.ana.slope.cell} m grid). <span class="leg"><i style="background:#7cb062"></i>5–15 <i style="background:#ecc244"></i>15–25 <i style="background:#e47c2e"></i>25–35 <i style="background:#c63026"></i>35–45 <i style="background:#741222"></i>45+</span><br>Click terrain for slope, %, H:V &amp; aspect.`;
  }
  function setAnalysis(on) {
    const M = getModel();
    anaOn = !!on && !!M;
    if (anaOn) clearOverlays('ana');
    $('anaPnl').classList.toggle('hidden', !anaOn);
    syncAnalysisUI();
    if (anaOn) {
      const model = M;
      if (model.ana) { syncAnaControls(); applyLook(); }
      else loadMod('terrain-analysis').then(ta => {
        if (getModel() !== model || !anaOn) return;
        model.ana ??= ta.computeTerrainAnalysis(model.g);
        syncAnaControls();
        applyLook();
      }).catch(console.warn);
    } else if (M) applyLook();
  }
  const setAnaMode = m => { anaMode = m; anaThr = anaThrs[m]; };
  $('anaThr').oninput = () => { anaThrs[anaMode] = anaThr = +$('anaThr').value; syncAnaControls(); if (anaOn) applyLook(); };

  // ---------- Wildfire Burn History (NRCan NBAC) ----------
  let wfOn = false, wfOp = 0.58, wfToken = 0;
  function updateWfNote(entry) {
    $('wfOpV').textContent = `${Math.round(wfOp * 100)}%`;
    if (!entry) { $('wfNote').textContent = 'Reading historical wildfire burn scars…'; return; }
    if (entry.error) { $('wfNote').textContent = `Could not load wildfires: ${entry.error}`; return; }
    if (entry.data.empty) { $('wfNote').textContent = entry.data.reason; return; }
    const yrs = entry.data.years.slice(0, 6).join(', ') + (entry.data.years.length > 6 ? ` (+${entry.data.years.length - 6})` : '');
    $('wfNote').innerHTML = `Burn years: ${yrs}. <span class="leg"><i style="background:#e0522c"></i>2015+ <i style="background:#d99234"></i>2000–14 <i style="background:#a8844c"></i>pre-2000</span><br>Click burn scar for fire year &amp; area.`;
  }
  async function loadWildfires() {
    const M = getModel();
    if (!M || !wfOn) return;
    const model = M, tok = ++wfToken;
    if (M.wf) { updateWfNote(M.wf); applyLook(); return; }
    updateWfNote(null);
    status('Reading historical wildfire burn scars…');
    try {
      await bring(model, 'wf');
      if (getModel() !== model || tok !== wfToken || !wfOn) return;
      updateWfNote(model.wf);
      status(null);
      applyLook();
    } catch (err) {
      if (getModel() !== model || tok !== wfToken || err.name === 'AbortError') return;
      updateWfNote({ error: err.message || 'request failed' });
      status(null);
    }
  }
  function setWildfires(on) {
    const M = getModel();
    wfOn = !!on && !!M && inWildfires(M.g.frame);
    if (wfOn) clearOverlays('wf');
    $('wfPnl').classList.toggle('hidden', !wfOn);
    syncAnalysisUI();
    if (wfOn) { loadWildfires(); }
    else if (M) applyLook();
  }
  $('wfOp').oninput = () => { const M = getModel(); wfOp = +$('wfOp').value / 100; if (wfOn && M?.wf) { updateWfNote(M.wf); applyLook(); } };

  // ---------- Global Soil Properties (ISRIC SoilGrids 250 m) ----------
  let soilOn = false, soilProp = 'clay', soilOp = 0.62, soilToken = 0;
  function updateSoilNote(entry) {
    $('soilOpV').textContent = `${Math.round(soilOp * 100)}%`;
    if (!entry) { $('soilNote').textContent = 'Reading ISRIC SoilGrids 250 m…'; return; }
    if (entry.error) { $('soilNote').textContent = `Could not load soil data: ${entry.error}`; return; }
    if (entry.data.empty) { $('soilNote').textContent = entry.data.reason; return; }
    const { spec, minVal, maxVal } = entry.data, dp = spec.unit === 'g/cm³' ? 2 : 1;
    const c0 = spec.ramp[0].join(','), c1 = spec.ramp[spec.ramp.length - 1].join(',');
    $('soilNote').innerHTML = `${spec.label} (0–5 cm): ${minVal.toFixed(dp)}–${maxVal.toFixed(dp)} ${spec.unit} (ISRIC SoilGrids 250 m).`
      + ` <span class="leg"><i style="background:rgb(${c0})"></i>low <i style="background:rgb(${c1})"></i>high</span><br>Click terrain for value.`;
  }
  async function loadSoil() {
    const M = getModel();
    if (!M || !soilOn) return;
    const model = M, prop = soilProp, tok = ++soilToken;
    M.soil ??= {};
    if (M.soil[prop]) { updateSoilNote(M.soil[prop]); applyLook(); return; }
    updateSoilNote(null);
    status('Reading ISRIC SoilGrids 250 m…');
    try {
      await bring(model, 'soil', prop);
      if (getModel() !== model || tok !== soilToken || !soilOn) return;
      updateSoilNote(model.soil[prop]);
      status(null);
      applyLook();
    } catch (err) {
      if (getModel() !== model || tok !== soilToken || err.name === 'AbortError') return;
      console.warn(err);
      updateSoilNote({ error: err.message || 'request failed' });
      status(null);
    }
  }
  function setSoil(on) {
    const M = getModel();
    soilOn = !!on && !!M && inSoils(M.g.frame);
    if (soilOn) clearOverlays('soil');
    $('soilPnl').classList.toggle('hidden', !soilOn);
    syncAnalysisUI();
    if (soilOn) { loadSoil(); }
    else if (M) applyLook();
  }
  $('soilProp').onchange = () => { soilProp = $('soilProp').value; if (soilOn) loadSoil(); };
  $('soilOp').oninput = () => { const M = getModel(); soilOp = +$('soilOp').value / 100; if (soilOn && M?.soil?.[soilProp]) { updateSoilNote(M.soil[soilProp]); applyLook(); } };

  // ---------- one way in to every ground map, for the menus and the map wall ----------
  const FETCH = {
    insar: async (m, mode) => { const im = await loadMod('insar'); const data = await getOverlay(`insar|${mode}|${siteKey(m.g)}`, () => im.fetchInSAR(m.g.frame, mode, { signal: m.abort.signal })); (m.insar ??= {})[mode] = { data, sampled: data.empty ? null : im.sampleGridInSAR(m.g, data) }; },
    flood: async (m, mode) => {
      const fm = await loadMod('flood'), sk = siteKey(m.g);
      const [data, hist] = await Promise.all([
        getOverlay(`flood|${mode}|${sk}`, () => fm.fetchFloodSusceptibility(m.g.frame, mode, { signal: m.abort.signal })),
        (m.floodHist?.failed?.length ? null : m.floodHist) || (m.floodPast ??= getOverlay(`floodHist|${sk}`, () => fm.fetchHistoricalFloods(m.g, { signal: m.abort.signal })).catch(e => { m.floodPast = null; throw e; })),
      ]);
      m.floodHist = hist; if (hist.failed?.length) { m.floodPast = null; delete m.mapJobs[`flood|${mode}`]; }
      (m.flood ??= {})[mode] = { data, sampled: data.empty ? null : fm.sampleGridFlood(m.g, data) };
    },
    geo: async (m, kind) => { const gm = await loadMod('geology'); const data = await getOverlay(`geo|${kind}|${siteKey(m.g)}`, () => gm.fetchGeology(m.g, kind, { signal: m.abort.signal })); (m.geo ??= {})[kind] = { data }; },
    wet: async m => { const wm = await loadMod('wetlands'); const data = await getOverlay(`wet|${siteKey(m.g)}`, () => wm.fetchWetlands(m.g.frame, { signal: m.abort.signal })); m.wet = { data, sampled: data.empty ? null : wm.sampleGridWetlands(m.g, data) }; },
    pf: async (m, layer) => { const gh = await loadMod('geohazards'); const data = await getOverlay(`pf|${layer}|${siteKey(m.g)}`, () => gh.fetchPermafrost(m.g, layer, { signal: m.abort.signal })); (m.pf ??= {})[layer] = { data }; },
    wf: async m => { const gh = await loadMod('geohazards'); m.wf = { data: await getOverlay(`wf|${siteKey(m.g)}`, () => gh.fetchWildfires(m.g, { signal: m.abort.signal })) }; },
    soil: async (m, prop) => { const sm = await loadMod('soils'); const data = await getOverlay(`soil|${prop}|${siteKey(m.g)}`, () => sm.fetchSoil(m.g.frame, prop, { signal: m.abort.signal })); (m.soil ??= {})[prop] = { data, sampled: data.empty ? null : sm.sampleGridSoil(m.g, data) }; },
    ana: async m => { const ta = await loadMod('terrain-analysis'); m.ana ??= ta.computeTerrainAnalysis(m.g); },
  };
  const bring = (m, what, part) => (m.mapJobs ??= {})[`${what}|${part ?? ''}`] ??= Promise.resolve().then(() => FETCH[what](m, part)).catch(e => { delete m.mapJobs[`${what}|${part ?? ''}`]; throw e; });
  const geoOf = kind => ({ what: 'geo', part: () => kind, pane: 'geoPnl', here: f => inGeology(f) && (['surficial', 'bedrock'].includes(kind) || inAlberta(f)), got: m => m.geo?.[kind], on: () => geoOn && geoKind === kind, set: on => { geoKind = kind; if (on && geoOn) { syncAnalysisUI(); loadGeology(); } else setGeo(on); }, paint: (hs, e) => getMod('geology').paintGeology(getModel().g, hs, e.data, { opacity: geoOp }), sig: () => geoOp });
  const wetOf = m => { const L = m.ctx?.lines, ta = getMod('terrain-analysis'); if (m.ana && L?.rpoly && ta) ta.leaveOutWater(m.ana, L, m.m.width, m.m.depth); return m.ana; };
  const anaOf = mode => ({ what: 'ana', part: () => '', pane: 'anaPnl', here: () => true, got: m => m.ana && { data: mode === 'twi' ? wetOf(m) : m.ana }, on: () => anaOn && anaMode === mode, set: on => { setAnaMode(mode); setAnalysis(on); }, paint: (hs, e) => getMod('terrain-analysis').paintTerrainAnalysis(hs, e.data, { mode, threshold: anaThrs[mode] }), sig: () => mode === 'twi' ? `${anaThrs[mode]} ${!!getModel()?.ana?.water}` : anaThrs[mode] });
  const GROUND = {
    slope: anaOf('slope'), twi: anaOf('twi'),
    insar: { what: 'insar', part: () => insarMode, pane: 'insarPnl', here: inInSAR, got: m => m.insar?.[insarMode], on: () => insarOn, set: on => setInSAR(on), paint: (hs, e) => getMod('insar').paintInSAR(hs, e.sampled, { thresholdMm: insarThr, flip: insarFlip }), sig: () => [insarMode, insarThr, insarFlip] },
    permafrost: { what: 'pf', part: () => pfLayer, pane: 'pfPnl', here: inPermafrost, got: m => m.pf?.[pfLayer], on: () => pfOn, set: on => setPermafrost(on), paint: (hs, e) => getMod('geohazards').paintPermafrost(getModel().g, hs, e.data, { opacity: pfOp }), sig: () => pfOp },
    surficial: geoOf('surficial'), bedrock: geoOf('bedrock'), bedrock_topo: geoOf('bedrock_topo'), aggregate: geoOf('aggregate'), glacial: geoOf('glacial'), structures: geoOf('structures'),
    flood: { what: 'flood', part: () => floodMode, pane: 'floodPnl', here: inFlood, got: m => m.flood?.[floodMode], on: () => floodOn, set: on => setFlood(on), paint: (hs, e) => getMod('flood').paintFlood(hs, e.sampled, getModel().floodHist?.extent, { thresholdPct: floodThr, showExtent: floodExt }), sig: () => [floodMode, floodThr, floodExt, !!getModel()?.floodHist] },
    wetlands: { what: 'wet', part: () => '', pane: 'wetPnl', here: inWetlands, got: m => m.wet, on: () => wetOn, set: on => setWet(on), paint: (hs, e) => getMod('wetlands').paintWetlands(hs, e.sampled, { opacity: wetOp, enabled: wetClasses }), sig: () => [wetOp, ...wetClasses] },
    wildfire: { what: 'wf', part: () => '', pane: 'wfPnl', here: inWildfires, got: m => m.wf, on: () => wfOn, set: on => setWildfires(on), paint: (hs, e) => getMod('geohazards').paintWildfires(getModel().g, hs, e.data, { opacity: wfOp }), sig: () => wfOp },
    soil: { what: 'soil', part: () => soilProp, pane: 'soilPnl', here: inSoils, got: m => m.soil?.[soilProp], on: () => soilOn, set: on => setSoil(on), paint: (hs, e) => getMod('soils').paintSoil(hs, e.sampled, e.data.spec, { opacity: soilOp }), sig: () => [soilProp, soilOp] },
  };
  const ready = () => { const M = getModel(); return !!M && !M.preview; };
  let spot = null, trace = null;
  const clearMarks = () => { maps.mark(null); maps.trace(null); };
  const maps = {
    ids: () => ready() ? Object.keys(GROUND).filter(k => GROUND[k].here(getModel().g.frame)) : [],
    shown: () => meetCv ? 'meet' : Object.keys(GROUND).find(k => GROUND[k].on()) || '',
    pane: id => GROUND[id]?.pane,
    pastFloods: () => !!getModel()?.floodHist?.extent,
    show(id) { if (getModel()) dissolve(() => maps.put(id), 460); },
    soft: change => dissolve(change, 380),
    put(id) { if (id) { if (getLook() === 'change') setLook('model'); GROUND[id].set(true); } else { clearOverlays(); applyLook(); } },
    paint(cv) { if (!getModel()) return; if (!!cv !== !!meetCv) dissolve(() => maps.lay(cv), 460); else maps.lay(cv); },
    lay(cv) { if (getLook() === 'change') setLook('model'); clearOverlays(); meetCv = cv; applyLook(); },
    state(id) { const M = getModel(), e = M && GROUND[id].got(M); return e ? (e.data.empty ? 'none' : 'ok') : M?.mapFail?.[id] ? 'failed' : 'wait'; },
    why: id => { const M = getModel(); return GROUND[id].got(M)?.data.reason || M?.mapFail?.[id] || ''; },
    async load(id) {
      const m = getModel(), G = GROUND[id]; if (!ready() || G.got(m)) return;
      try { await bring(m, G.what, G.part()); if (m.mapFail) delete m.mapFail[id]; } catch (e) { if (e.name === 'AbortError' || getModel() !== m) return; console.warn(e); (m.mapFail ??= {})[id] = e.message || 'request failed'; }
      if (getModel() === m) dispatchEvent(new CustomEvent('mapready', { detail: id }));
    },
    picture(id) {
      const M = getModel();
      if (!ready() || maps.state(id) !== 'ok') return null;
      const e = GROUND[id].got(M), sig = String(GROUND[id].sig()), kept = (M.mapPics ??= {})[id];
      if (kept?.sig === sig && kept.data === e.data) return kept.cv;
      return (M.mapPics[id] = { sig, data: e.data, cv: GROUND[id].paint(maps.bare(), e) }).cv;
    },
    bare() {
      const M = getModel();
      if (M.mapBase) return M.mapBase; const k = Math.min(1, 512 / Math.max(M.g.nx, M.g.ny)), cv = document.createElement('canvas'); cv.width = Math.max(2, Math.round(M.g.nx * k)); cv.height = Math.max(2, Math.round(M.g.ny * k));
      const c = cv.getContext('2d'); c.imageSmoothingQuality = 'high'; c.drawImage(M.hsCanvas(), 0, 0, cv.width, cv.height); const im = c.getImageData(0, 0, cv.width, cv.height), d = im.data;
      for (let i = 0; i < d.length; i += 4) d[i] = d[i + 1] = d[i + 2] = Math.min(252, 78 + .76 * (.3 * d[i] + .59 * d[i + 1] + .11 * d[i + 2]));
      c.putImageData(im, 0, 0); return M.mapBase = cv;
    },
    shape(id) {
      const M = getModel(), e = M && GROUND[id].got(M), d = e?.data; if (!e || d.empty) return null;
      if (id === 'slope' || id === 'twi') return id === 'twi' ? { kind: 'grid', w: d.wet.w, h: d.wet.h, a: d.twi } : { kind: 'grid', w: d.slope.w, h: d.slope.h, a: d.slopeDeg };
      if (e.sampled) return { kind: 'grid', w: e.sampled.cw, h: e.sampled.ch, a: e.sampled.rates || e.sampled.pcts || e.sampled.cls || e.sampled.vals };
      if (d.lines) return { kind: 'lines', lines: d.lines };
      const gm = getMod('geology');
      return d.source === 'GSC' || d.source === 'WMS' || d.source === 'AGS_BTOP' ? { kind: 'image', features: d.features, at: d.stepAt && ((e2, n2) => { const s = d.stepAt(e2, n2); return s && gm ? `Rock at ${gm.stepName(s)}` : ''; }) } : { kind: 'areas', features: d.features };
    },
    legend: id => { const M = getModel(); return M && GROUND[id].got(M)?.data.legend || []; },
    years: () => getModel()?.wf?.data.years || [],
    signs: () => { const s = getMod('insar')?.INSAR_MODES?.[insarMode] || { neg: 'subsiding', pos: 'uplifting' }; return { neg: s.neg, pos: s.pos, flip: insarFlip }; },
    source: id => { const M = getModel(); return ({ slope: `This model, ${M?.ana?.slope.cell} m`, twi: `This model, ${M?.ana?.wet.cell} m`, insar: 'NRCan, 40 m', flood: M?.flood?.[floodMode]?.data.source || 'NRCan, 30 m', wetlands: `${M?.wet?.data.source || 'CWI v3A'}, ${M?.wet?.data.res || 10} m`, permafrost: M?.pf?.[pfLayer]?.data.source || 'Government of Canada', wildfire: M?.wf?.data.source || 'NRCan, burned areas', soil: 'ISRIC SoilGrids, 250 m' })[id] || M?.geo?.[id]?.data.sourceLabel || ''; },
    get model() { return ready() ? getModel() : null; },
    lines: () => { const M = getModel(); return M?.ctx?.lines || M?.lines0 || null; },
    trees: () => (getModel()?.treeSets || []).filter(t => !t.trunk).flatMap(t => t.list),
    mark(at, text = '') {
      const M = getModel();
      if (spot) { group.remove(spot); spot.element.remove(); spot = null; }
      if (at && M) { const y = groundAt(...at); if (y === y) { const d = document.createElement('div'); d.className = 'spot'; d.innerHTML = '<i></i><b></b>'; d.lastChild.textContent = text; spot = new CSS2DObject(d); spot.position.set(at[0], y, at[1]); group.add(spot); } }
      markCameraDirty();
    },
    trace(pieces) {
      const M = getModel();
      if (trace) { group.remove(trace); trace.geometry.dispose(); trace.material.dispose(); trace = null; }
      if (M && pieces?.length) {
        const xyz = [], step = Math.max(M.g.cell * 2, Math.max(M.m.width, M.m.depth) / 300);
        for (const [ax, az, bx, bz] of pieces) { const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / step)); let last = null; for (let k = 0; k <= n; k++) { const x = ax + (bx - ax) * k / n, z = az + (bz - az) * k / n, y = groundAt(x, z), p = y === y ? [x, y + .4, z] : null; if (p && last) xyz.push(...last, ...p); last = p; } }
        if (xyz.length) { const mat = new LineMaterial({ color: 0x111416, linewidth: 2.2, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5, toneMapped: false }); mat.resolution.copy(pipeMat.resolution); trace = new LineSegments2(new LineSegmentsGeometry().setPositions(xyz), mat); trace.renderOrder = 3; trace.frustumCulled = false; group.add(trace); }
      }
      markDirty();
    },
  };

  function activeWear() {
    const M = getModel();
    if (!M) return null;
    if (meetCv) return ['ana', meetCv];
    if (insarOn && M.insar?.[insarMode]?.sampled) return ['insar', maps.picture('insar')];
    if (floodOn && M.flood?.[floodMode]?.sampled) return ['flood', maps.picture('flood')];
    if (geoOn && M.geo?.[geoKind]?.data && !M.geo[geoKind].data.empty) return ['geo', maps.picture(geoKind)];
    if (wetOn && M.wet?.sampled) return ['wet', maps.picture('wetlands')];
    if (pfOn && M.pf?.[pfLayer]?.data && !M.pf[pfLayer].data.empty) return ['pf', maps.picture('permafrost')];
    if (anaOn && M.ana) return ['ana', maps.picture(anaMode)];
    if (wfOn && M.wf?.data && !M.wf.data.empty) return ['wf', maps.picture('wildfire')];
    if (soilOn && M.soil?.[soilProp]?.sampled) return ['soil', maps.picture('soil')];
    return null;
  }

  function reset() {
    $('insarPnl').classList.add('hidden'); insarOn = false;
    $('floodPnl').classList.add('hidden'); floodOn = false;
    $('geoPnl').classList.add('hidden'); geoOn = false;
    $('wetPnl').classList.add('hidden'); wetOn = false;
    $('pfPnl').classList.add('hidden'); pfOn = false;
    $('anaPnl').classList.add('hidden'); anaOn = false;
    $('wfPnl').classList.add('hidden'); wfOn = false;
    $('soilPnl').classList.add('hidden'); soilOn = false;
    meetCv = null;
    clearMarks();
  }

  const resizeTrace = (w, h) => { trace?.material.resolution.set(w, h); };

  return { maps, insarAt, clearOverlays, syncAnalysisUI, activeWear, reset, resizeTrace };
}
