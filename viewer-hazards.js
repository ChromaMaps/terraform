// 3D hazard, instrumentation, and animated traffic controllers extracted from viewer3d.js.
import { $, fmt } from './app-shared.js?v=5.52.0';

export function bindHazards({
  getModel, getEx, things, layers, groundAt, applyClipping, markDirty,
  syncAnalysisUI, loadMod, getMod, getOverlay, siteKey, inAlberta,
}) {
  let eqOn = false, eqToken = 0, damOn = false, damToken = 0, stnOn = false, stnToken = 0, wellOn = false, wellToken = 0;
  let trafficOn = false;

  function disposeHazardGroup(key) {
    const M = getModel(), grp = M?.[key]; if (!grp) return;
    things.remove(grp);
    grp.traverse(o => { o.geometry?.dispose(); o.material?.map?.dispose(); o.material?.dispose(); });
    M[key] = null;
  }
  function placeSeismic() {
    const M = getModel(), ex = getEx(), gh = getMod('geohazards');
    disposeHazardGroup('seismicGrp');
    if (!M?.seismicData || !gh) return;
    M.seismicGrp = gh.buildSeismicGroup(M.seismicData, groundAt, ex, Math.max(M.m.width, M.m.depth));
    M.seismicGrp.userData.ex = ex;
    things.add(M.seismicGrp);
    applyClipping();
    markDirty();
  }
  function placeDams() {
    const M = getModel(), ex = getEx(), gh = getMod('geohazards');
    disposeHazardGroup('damGrp');
    if (!M?.damData || !gh) return;
    M.damGrp = gh.buildDamGroup(M.damData, groundAt, ex, Math.max(M.m.width, M.m.depth));
    M.damGrp.userData.ex = ex;
    things.add(M.damGrp);
    applyClipping();
    markDirty();
  }
  function placeStations() {
    const M = getModel(), ex = getEx(), ins = getMod('instrumentation');
    disposeHazardGroup('stnGrp');
    if (!M?.stnData || !ins) return;
    M.stnGrp = ins.buildStationGroup(M.stnData, groundAt, ex, Math.max(M.m.width, M.m.depth));
    M.stnGrp.userData.ex = ex;
    things.add(M.stnGrp);
    applyClipping();
    markDirty();
  }
  function placeWells() {
    const M = getModel(), ex = getEx(), ins = getMod('instrumentation');
    disposeHazardGroup('wellGrp');
    if (!M?.wellData || !ins) return;
    M.wellGrp = ins.buildWellGroup(M.wellData, groundAt, ex, Math.max(M.m.width, M.m.depth));
    M.wellGrp.userData.ex = ex;
    things.add(M.wellGrp);
    applyClipping();
    markDirty();
  }
  function pickHazard(ray, { compareOn: cmp = false, planeL: pl = null } = {}) {
    if (!things.visible) return null;
    const M = getModel();
    const targets = [
      ...(M?.seismicGrp?.userData.pickTargets || []),
      ...(M?.damGrp?.userData.pickTargets || []),
      ...(M?.stnGrp?.userData.pickTargets || []),
      ...(M?.wellGrp?.userData.pickTargets || []),
    ].filter(o => o?.visible && o.parent?.visible !== false);
    if (!targets.length) return null;
    const hit = ray.intersectObjects(targets, false).find(h => !cmp || !pl || pl.distanceToPoint(h.point) >= 0);
    if (!hit) return null;
    const u = hit.object.userData;
    return [hit.point, u.title, u.detail];
  }
  const lostNote = failed => failed.length ? `Could not load: ${failed.join(', ')}. Turn this off and on to try again. ` : '';

  async function setSeismic(on) {
    const M = getModel();
    eqOn = !!on && !!M;
    $('eqTog').classList.toggle('on', eqOn);
    $('eqNote').classList.toggle('hidden', !eqOn);
    syncAnalysisUI();
    if (!eqOn) { disposeHazardGroup('seismicGrp'); markDirty(); return; }
    const model = M, tok = ++eqToken;
    if (model.seismicData && !model.seismicData.failed.length) { placeSeismic(); return; }
    $('eqNote').textContent = 'Checking earthquakes & bedrock faults…';
    try {
      const gh = await loadMod('geohazards');
      const data = await getOverlay(`seismic|${siteKey(model.g)}`, () => gh.fetchSeismic(model.g, { signal: model.abort.signal }));
      if (getModel() !== model || tok !== eqToken || !eqOn) return;
      model.seismicData = data;
      placeSeismic();
      const qn = data.quakes.length, fn = data.faults.length;
      $('eqNote').textContent = lostNote(data.failed) + ((qn || fn)
        ? `${data.total > qn ? `The ${qn} largest of ${fmt(data.total)} earthquakes` : `${qn} earthquake${qn === 1 ? '' : 's'}`}${fn ? ` · ${fn} fault trace${fn === 1 ? '' : 's'}` : ''}. Click markers for details.`
        : data.failed.length ? '' : `No recorded earthquakes${inAlberta(model.g.frame) ? ' or major faults' : ' (magnitude 1.5 and up)'} in this frame.`);
    } catch (err) {
      if (getModel() !== model || tok !== eqToken || err.name === 'AbortError') return;
      $('eqNote').textContent = `Could not load seismic data: ${err.message || 'request failed'}`;
    }
  }
  async function setDams(on) {
    const M = getModel();
    damOn = !!on && !!M;
    $('damTog').classList.toggle('on', damOn);
    $('damNote').classList.toggle('hidden', !damOn);
    syncAnalysisUI();
    if (!damOn) { disposeHazardGroup('damGrp'); markDirty(); return; }
    const model = M, tok = ++damToken;
    if (model.damData && !model.damData.failed.length) { placeDams(); return; }
    $('damNote').textContent = 'Checking dams & hydro sites…';
    try {
      const gh = await loadMod('geohazards');
      const data = await getOverlay(`dams|${siteKey(model.g)}`, () => gh.fetchDams(model.g, { signal: model.abort.signal }));
      if (getModel() !== model || tok !== damToken || !damOn) return;
      model.damData = data;
      placeDams();
      $('damNote').textContent = lostNote(data.failed) + (data.length
        ? `${data.length} dam${data.length === 1 ? '' : 's'} mapped. Click markers for details.`
        : data.failed.length ? '' : 'No mapped dams in this frame.');
    } catch (err) {
      if (getModel() !== model || tok !== damToken || err.name === 'AbortError') return;
      $('damNote').textContent = `Could not load dams: ${err.message || 'request failed'}`;
    }
  }
  async function setStations(on) {
    const M = getModel();
    stnOn = !!on && !!M;
    $('stnTog').classList.toggle('on', stnOn);
    $('stnNote').classList.toggle('hidden', !stnOn);
    syncAnalysisUI();
    if (!stnOn) { disposeHazardGroup('stnGrp'); markDirty(); return; }
    const model = M, tok = ++stnToken;
    if (model.stnData && !model.stnData.failed.length) { placeStations(); return; }
    $('stnNote').textContent = 'Checking stream gauges, climate stations & piezometers…';
    try {
      const ins = await loadMod('instrumentation');
      const data = await getOverlay(`stations|${siteKey(model.g)}`, () => ins.fetchStations(model.g, { signal: model.abort.signal }));
      if (getModel() !== model || tok !== stnToken || !stnOn) return;
      model.stnData = data;
      placeStations();
      const nh = data.filter(s => s.kind === 'hydro').length;
      const nc = data.filter(s => s.kind === 'climate').length;
      const np = data.filter(s => s.kind === 'piezo').length;
      const parts = [nh && `${nh} stream gauge${nh === 1 ? '' : 's'}`, nc && `${nc} climate`, np && `${np} piezometer${np === 1 ? '' : 's'}`].filter(Boolean);
      $('stnNote').textContent = lostNote(data.failed) + (parts.length ? `${parts.join(' · ')}. Click a station for its record.` : data.failed.length ? '' : 'No monitoring stations in this frame.');
    } catch (err) {
      if (getModel() !== model || tok !== stnToken || err.name === 'AbortError') return;
      $('stnNote').textContent = `Could not load monitoring stations: ${err.message || 'request failed'}`;
    }
  }
  async function setWells(on) {
    const M = getModel();
    wellOn = !!on && !!M && inAlberta(M.g.frame);
    $('wellTog').classList.toggle('on', wellOn);
    $('wellNote').classList.toggle('hidden', !wellOn);
    syncAnalysisUI();
    if (!wellOn) { disposeHazardGroup('wellGrp'); markDirty(); return; }
    const model = M, tok = ++wellToken;
    if (model.wellData && !model.wellData.failed.length) { placeWells(); return; }
    $('wellNote').textContent = 'Checking AER ST37 wells & AGS core boreholes…';
    try {
      const ins = await loadMod('instrumentation');
      const data = await getOverlay(`wells|${siteKey(model.g)}`, () => ins.fetchWells(model.g, { signal: model.abort.signal }));
      if (getModel() !== model || tok !== wellToken || !wellOn) return;
      model.wellData = data;
      placeWells();
      const nc = data.filter(w => w.hasCore).length;
      $('wellNote').textContent = lostNote(data.failed) + (data.length
        ? `${data.total > data.length ? `The ${data.length} wells nearest the middle, of ${data.more ? 'more than ' : ''}${fmt(data.total)}` : `${data.length} well${data.length === 1 ? '' : 's'}`}${nc ? ` (${nc} core-logged)` : ''}. Click a well for its record.`
        : data.failed.length ? '' : 'No mapped wells or boreholes in this frame.');
    } catch (err) {
      if (getModel() !== model || tok !== wellToken || err.name === 'AbortError') return;
      $('wellNote').textContent = `Could not load wells: ${err.message || 'request failed'}`;
    }
  }
  $('eqTog').onclick = () => setSeismic(!eqOn);
  $('damTog').onclick = () => setDams(!damOn);
  $('stnTog').onclick = () => setStations(!stnOn);
  $('wellTog').onclick = () => setWells(!wellOn);

  function disposeTraffic() {
    const M = getModel();
    if (!M?.traffic) return;
    things.remove(M.traffic.mesh);
    M.traffic.dispose();
    M.traffic = null;
  }
  function syncTraffic() {
    disposeTraffic();
    const M = getModel();
    if (!trafficOn || !M?.ctx?.lines || !layers.roads) { markDirty(); return; }
    const model = M, urban = (model.ctx.buildings?.base?.length || 0) >= 8;
    const mount = tr => {
      if (getModel() !== model || !trafficOn || !model.ctx?.lines || !layers.roads) return;
      const t = tr.createTraffic(model.ctx.lines, groundAt, { urban });
      if (!t) { markDirty(); return; }
      t.update(0, getEx());
      model.traffic = t;
      things.add(t.mesh);
      applyClipping();
      markDirty();
    };
    const tr = getMod('traffic');
    if (tr) mount(tr);
    else loadMod('traffic').then(mount).catch(console.warn);
  }
  $('trafficTog').onchange = () => { trafficOn = $('trafficTog').checked; syncTraffic(); };

  function reset() {
    eqOn = false; $('eqTog').classList.remove('on'); $('eqNote').classList.add('hidden');
    damOn = false; $('damTog').classList.remove('on'); $('damNote').classList.add('hidden');
    stnOn = false; $('stnTog').classList.remove('on'); $('stnNote').classList.add('hidden');
    wellOn = false; $('wellTog').classList.remove('on'); $('wellNote').classList.add('hidden');
    disposeHazardGroup('seismicGrp'); disposeHazardGroup('damGrp'); disposeHazardGroup('stnGrp'); disposeHazardGroup('wellGrp');
    disposeTraffic();
  }
  function syncEx() {
    const M = getModel(), ex = getEx();
    if (!M) return;
    if (eqOn && M.seismicData && M.seismicGrp?.userData.ex !== ex) placeSeismic();
    if (damOn && M.damData && M.damGrp?.userData.ex !== ex) placeDams();
    if (stnOn && M.stnData && M.stnGrp?.userData.ex !== ex) placeStations();
    if (wellOn && M.wellData && M.wellGrp?.userData.ex !== ex) placeWells();
  }

  return {
    reset,
    syncEx,
    pickHazard,
    disposeTraffic,
    syncTraffic,
    get trafficOn() { return trafficOn; },
  };
}
