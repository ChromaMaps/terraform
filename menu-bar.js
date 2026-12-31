// The list down the left of the model: ground maps and layers in groups that fold, and in their place whatever the bar along
// the top opens. On a phone the list is two menus, Maps and Layers. Also the maps under the model or over the whole screen.
// The viewer (viewer.maps) fetches and paints the maps. This file asks for one only when it is pressed, or when the maps
// are on screen, so nothing here holds up a build.
import { $, fmt, toast } from './app-shared.js?v=5.64.2';
import { MAPS, GROUPS, SETS, LIMITS, chipOf, fillSet, boxOf, mask, meet, outline, read, units, sayLimit, advice, measurable } from './ground-maps.js?v=5.64.2';

const esc = v => String(v ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const phone = () => innerWidth <= 760, INK = '#22272c';
const chev = '<svg class="chev" viewBox="0 0 20 20" aria-hidden="true"><path d="m5 8 5 5 5-5"/></svg>';
const andList = a => a.join(', ').replace(/, ([^,]*)$/, ' and $1');

const PANES = { list: ['look', 'ground', 'geology', 'water', 'land', 'built', 'points'], maps: ['ground', 'geology', 'water', 'land'], layers: ['look', 'water', 'land', 'built', 'points'] };
const LIST_GROUPS = ['ground', 'geology', 'water', 'land', 'built', 'points'];
const POP_PANES = ['pull', 'compare', 'light', 'out', 'limits', 'swap'];
const HOME = { ground: 'maps', geology: 'maps', water: 'maps', land: 'maps', built: 'layers', points: 'layers' };   // where a group is on a phone

export function bindMenus(V) {
  const Q = V.maps, panel = $('panel'), pop = $('toolPop'), kit = $('mapKit'), wallBox = $('wall');

  // ---------- menus ----------
  let open = '', from = null, slot = '';
  const tabOf = t => document.querySelector(`#menus [data-tab="${t}"], #top [data-tab="${t}"]`);
  const paneOf = n => (POP_PANES.includes(n) ? pop : panel).querySelector(`[data-pane="${n}"]`);
  function openTab(name = '', at = null) {
    const group = HOME[name] ? name : '', was = open;
    const isPop = POP_PANES.includes(name);
    if (phone()) {
      name = name === 'list' ? '' : isPop ? name : HOME[name] || name;
      open = name; from = at;
      const showPop = POP_PANES.includes(name);
      panel.dataset.open = showPop ? '' : name;
      panel.classList.toggle('hidden', !name || showPop);
      pop.classList.toggle('hidden', !showPop);
      for (const p of panel.querySelectorAll('[data-pane]')) p.hidden = !(PANES[name] || []).includes(p.dataset.pane);
      for (const p of pop.querySelectorAll('[data-pane]')) p.hidden = p.dataset.pane !== name;
    } else {
      const showPop = isPop;
      open = showPop ? name : 'list'; from = at;
      panel.dataset.open = 'list';
      panel.classList.toggle('hidden', document.body.classList.contains('layersShut'));
      pop.classList.toggle('hidden', !showPop);
      for (const p of panel.querySelectorAll('[data-pane]')) p.hidden = false;
      for (const p of pop.querySelectorAll('[data-pane]')) p.hidden = p.dataset.pane !== name;
      if ((group || name === 'look') && document.body.classList.contains('layersShut')) setLayersOpen(true);
      if (name === 'look' && lookPane) { lookPane.classList.add('open'); $('lookExpBtn')?.setAttribute('aria-expanded', 'true'); }
    }
    for (const b of document.querySelectorAll('#menus [data-tab], #top [data-tab]')) {
      const on = b.dataset.tab === open;
      b.classList.toggle('on', on); b.setAttribute('aria-expanded', String(on));
    }
    if (!open) return;
    if (POP_PANES.includes(open)) { $('featureCard').hidden = true; $('pipeInfo')?.classList.add('hidden'); }
    if (open !== was && POP_PANES.includes(open)) pop.scrollTop = 0;
    if (open === 'limits') drawLimits(); if (open === 'swap') drawSwap();
    pictures();
    if (group) { fold(group, false); paneOf(group).scrollIntoView({ block: 'nearest' }); }
  }
  function setLayersOpen(yes) {
    document.body.classList.toggle('layersShut', !yes);
    panel.classList.toggle('hidden', !yes);
    const rb = $('layersRailBtn');
    if (rb) { rb.classList.toggle('on', yes); rb.setAttribute('aria-pressed', String(yes)); }
    later();
  }
  $('layersRailBtn')?.addEventListener('click', () => setLayersOpen(document.body.classList.contains('layersShut')));
  const lookPane = panel.querySelector('[data-pane="look"]');
  $('lookExpBtn')?.addEventListener('click', () => {
    const on = lookPane.classList.toggle('open');
    $('lookExpBtn').setAttribute('aria-expanded', String(on));
  });
  function filterLayers(raw = '') {
    const q = raw.trim().toLowerCase();
    for (const n of LIST_GROUPS) {
      const p = paneOf(n); let hits = 0;
      for (const el of p.querySelectorAll('.tile[data-map], .lg')) {
        const text = el.textContent.toLowerCase();
        const show = !q || text.includes(q);
        el.classList.toggle('searchHide', !show);
        if (show && !el.classList.contains('gone')) hits++;
      }
      p.classList.toggle('searchEmpty', !!q && !hits);
      if (q && hits) p.classList.remove('shut');
      else if (!q) p.classList.toggle('shut', shut.includes(n));
    }
  }
  $('layerSearch')?.addEventListener('input', e => filterLayers(e.target.value));
  // the groups fold, and stay as the person left them on this device
  let shut = ['land', 'points']; try { shut = JSON.parse(localStorage.getItem('terraform.shut')) || shut; } catch {}
  function fold(n, on) { shut = shut.filter(k => k !== n); if (on) shut.push(n); const p = paneOf(n); p.classList.toggle('shut', on); p.querySelector('.foldH').setAttribute('aria-expanded', String(!on)); }
  for (const n of LIST_GROUPS) { fold(n, shut.includes(n)); paneOf(n).querySelector('.foldH').onclick = () => { if (phone()) return; fold(n, !shut.includes(n)); try { localStorage.setItem('terraform.shut', JSON.stringify(shut)); } catch {} }; }
  const onTabClick = e => {
    const t = e.target.closest('[data-tab]')?.dataset.tab; if (!t) return;
    if (open === t) {                                                // a second press takes back what the first one did, as with Section
      const change = document.querySelector('[data-look=change]');
      if (t === 'pull' && $('pullTog').classList.contains('on')) $('pullTog').click();
      if (t === 'compare') for (const b of [change, $('cmpBtn')]) if (b.classList.contains('on')) b.click();
      return openTab();
    }
    openTab(t);
    if (t === 'pull' && !$('pullTog').classList.contains('on')) $('pullTog').click();   // the button does what it says; the menu holds how
    if (t === 'compare' && !$('cmpBtn').disabled && !$('cmpBtn').classList.contains('on') && !document.querySelector('[data-look=change]').classList.contains('on')) $('cmpBtn').click();
  };
  $('menus').addEventListener('click', onTabClick);
  $('top').addEventListener('click', e => { if (e.target.closest('.topOut[data-tab]')) onTabClick(e); });
  // a phone has room for one thing at the bottom: Section takes the place of an open menu, and of the maps
  $('secTog').addEventListener('click', () => { if (!phone() || !document.body.classList.contains('secOpen')) return; openTab(); if (wall === 'both') setWall('model'); });
  const onShut = e => { if (e.target.closest('[data-shut]')) { const b = from?.isConnected ? from : tabOf(open); openTab(); b?.focus(); } };
  panel.addEventListener('click', onShut);
  pop.addEventListener('click', onShut);
  $('layersAllOff')?.addEventListener('click', () => { if (Q.shown()) Q.show(''); });
  // Draggable floating cards (#secPnl Cross-Section and #toolPop Pull/Light/Compare/Export) on desktop
  function makeDraggable(box, handleSel) {
    if (!box) return;
    let id = null, sx = 0, sy = 0, bx = 0, by = 0;
    box.addEventListener('pointerdown', e => {
      if (phone() || e.button || e.target.closest('button, input, select, a, label')) return;
      if (!e.target.closest(handleSel)) return;
      const r = box.getBoundingClientRect();
      id = e.pointerId; sx = e.clientX; sy = e.clientY; bx = r.left; by = r.top;
      box.setPointerCapture(id); box.classList.add('dragging');
      box.style.left = `${bx}px`; box.style.top = `${by}px`; box.style.right = 'auto'; box.style.bottom = 'auto';
      e.preventDefault();
    });
    box.addEventListener('pointermove', e => {
      if (e.pointerId !== id) return;
      const r = box.getBoundingClientRect(), minTop = 58;
      const nx = Math.max(8, Math.min(innerWidth - r.width - 8, bx + (e.clientX - sx)));
      const ny = Math.max(minTop, Math.min(innerHeight - r.height - 8, by + (e.clientY - sy)));
      box.style.left = `${nx}px`; box.style.top = `${ny}px`;
    });
    const end = e => { if (e.pointerId === id) { id = null; box.classList.remove('dragging'); } };
    box.addEventListener('pointerup', end); box.addEventListener('pointercancel', end);
  }
  makeDraggable($('secPnl'), '.sh');
  makeDraggable(pop, '.cardTop');
  // on a phone a press on the model closes the menu
  $('view3d').addEventListener('pointerdown', () => { if (phone() && open && !['light', 'pull', 'compare'].includes(open)) openTab(); });
  const live = () => { tabOf('pull')?.classList.toggle('live', $('pullTog').classList.contains('on')); tabOf('compare')?.classList.toggle('live', $('cmpBtn').classList.contains('on') || document.querySelector('[data-look=change]').classList.contains('on')); $('cmpName').textContent = $('cmpWith').selectedOptions[0]?.textContent || ''; };
  for (const el of [$('pullTog'), $('cmpBtn'), document.querySelector('[data-look=change]')]) new MutationObserver(live).observe(el, { attributes: true, attributeFilter: ['class'] });
  $('cmpWith').addEventListener('change', live);
  {
    const change = document.querySelector('[data-look=change]'), press = change.onclick; let back = 'model';
    change.onclick = () => {
      if (change.classList.contains('on')) {
        const target = document.querySelector(`[data-look="${back !== 'change' ? back : 'model'}"]`) || document.querySelector('[data-look="model"]');
        target?.click();
      } else {
        const cur = document.querySelector('.looks .on')?.dataset.look;
        back = cur && cur !== 'change' ? cur : 'model';
        press();
      }
    };
  }

  // Switches that do nothing in the present view are grey and say so. They keep their setting for the other views.
  function idle() {
    const [out, why] = V.leftOut();
    for (const el of [...panel.querySelectorAll('.lrow input[data-layer], button[data-thing]'), $('gridBtn')]) {
      const off = out.includes(el.dataset.layer || el.dataset.thing || 'grid'), face = el.matches('input') ? el.parentNode : el; el.disabled = off; face.classList.toggle('idle', off); if (off) face.dataset.why = why;
    }
  }
  addEventListener('viewchange', idle);

  // ---------- pictures ----------
  let model = null, box = null, W = 0, H = 0, land = null;              // the site the pictures belong to
  const busy = new Set(), queue = []; let wanted = '';
  function fetchMaps(ids, again = false) {
    const forModel = model;
    for (const k of ids) if (k && k !== 'meet' && (Q.state(k) === 'wait' || (again && Q.state(k) === 'failed')) && !busy.has(k) && !queue.includes(k)) queue.push(k);
    while (busy.size < 3 && queue.length) { const k = queue.shift(); busy.add(k); setTimeout(() => Q.load(k).finally(() => { if (model === forModel) { busy.delete(k); fetchMaps([]); } })); }
  }
  const pipeInk = p => /gas/i.test(p?.sub || '') ? '#c99a00' : /oil|crude|bitumen/i.test(p?.sub || '') ? '#8a4a24' : /water/i.test(p?.sub || '') ? '#2b7bc0' : INK;
  function lines(c, w, h, { roads = true, pipes = true } = {}) {
    const L = Q.lines(); if (!L?.lp) return;
    c.save(); c.setTransform(w / box.W, 0, 0, h / box.H, w / 2, h / 2); c.lineCap = c.lineJoin = 'round'; const px = box.W / w;
    const draw = (kind, width, colour) => { c.lineWidth = width * px; for (let i = 0; i < L.lk.length; i++) if (L.lk[i] === kind) { c.strokeStyle = typeof colour === 'string' ? colour : colour(L.lprops?.[i]); c.beginPath(); for (let q = L.ls[i]; q < L.ls[i + 1]; q++) c[q === L.ls[i] ? 'moveTo' : 'lineTo'](L.lp[2 * q], L.lp[2 * q + 1]); c.stroke(); } };
    const s = w / 420;
    if (roads && document.querySelector('[data-layer=roads]').checked) draw(1, Math.max(1, 1.6 * s), '#5a6264cc');
    if (pipes && document.querySelector('.pipeOptions [name=visible]').checked) { draw(6, Math.max(2.4, 5 * s), '#ffffff'); draw(6, Math.max(1.4, 2.8 * s), pipeInk); }
    c.restore();
  }
  function trace(c, w, h, pieces, width, colour = INK) { if (!pieces?.length) return; c.save(); c.strokeStyle = colour; c.lineWidth = width; c.lineCap = 'round'; c.beginPath(); for (const [a, b, d, e] of pieces) { c.moveTo((a / box.W + .5) * w, (b / box.H + .5) * h); c.lineTo((d / box.W + .5) * w, (e / box.H + .5) * h); } c.stroke(); c.restore(); }
  function fit(cv, w) { const W = Math.round(w * Math.min(2, devicePixelRatio || 1)), H = Math.round(W * box.H / box.W); if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; } const c = cv.getContext('2d'); c.clearRect(0, 0, W, H); return [c, W, H]; }
  function pale(c, w, h, strong = .45) { c.drawImage(Q.bare(), 0, 0, w, h); c.save(); c.globalCompositeOperation = 'source-atop'; c.globalAlpha = strong; c.fillStyle = '#fff'; c.fillRect(0, 0, w, h); c.restore(); }
  function drawMap(cv, id, w) {
    const pic = id === 'meet' ? meeting().cv : Q.picture(id), roads = document.querySelector('[data-layer=roads]').checked, pipes = document.querySelector('.pipeOptions [name=visible]').checked, sig = [pic, w, box.W / box.H, devicePixelRatio, outlinePieces, Q.lines(), roads, pipes];
    if (cv.drawn?.every((v, i) => v === sig[i])) return; cv.drawn = sig;   // nothing on it has changed
    const [c, a, b] = fit(cv, w);
    c.imageSmoothingQuality = 'high'; if (pic) c.drawImage(pic, 0, 0, a, b); else pale(c, a, b, .6);
    trace(c, a, b, outlinePieces, Math.max(.9, a / 330)); lines(c, a, b);
  }
  // once the site's lines are in, a layer it does not have leaves its menu
  const lacks = k => { const L = Q.lines(), m = Q.model; if (!m?.ctxDone || !L?.lk) return false; const has = (...n) => L.lk.some(v => n.includes(v)); return k === 'rails' || k === 'tunnels' ? !has(4) : k === 'rows' ? !has(5) : k === 'power' ? !m.power?.lines?.length : k === 'landuse' ? !L.pk?.some(v => v >= 20 && v <= 28) : k === 'crossings' ? !m.pipes?.cross?.length : false; };
  let hz = null; const heights = () => { if (hz) return hz; const g = model.g; hz = new Float32Array(W * H); for (let j = 0, k = 0; j < H; j++) for (let i = 0; i < W; i++, k++) hz[k] = g.z[Math.min(g.ny - 1, (j + .5) / H * g.ny | 0) * g.nx + Math.min(g.nx - 1, (i + .5) / W * g.nx | 0)]; return hz; };

  // ---------- the list ----------
  const word = k => { const s = k ? Q.state(k) : 'ok'; return busy.has(k) && k === wanted ? 'Loading' : s === 'wait' ? busy.has(k) ? 'Loading' : '' : s === 'failed' ? 'Try again' : s === 'none' ? 'None here' : ''; };
  const tile = (k, a) => `<button type="button" class="tile" ${a}="${k}" title="${MAPS[k].about}"><i style="background:${chipOf(k)}"></i><span>${MAPS[k].name}</span><small></small></button>`;
  function buildTiles() {
    const here = Q.ids();
    for (const el of panel.querySelectorAll('[data-maps]')) { const g = el.dataset.maps, ks = here.filter(k => MAPS[k].group === g); el.innerHTML = ks.map(k => tile(k, 'data-map')).join(''); el.closest('[data-pane]').classList.toggle('bare', !ks.length); }
  }
  function pictures() {
    if (!model) return;
    for (const r of document.querySelectorAll('#panel input[type=range], #toolPop input[type=range]')) r.style.setProperty('--fill', `${(r.value - r.min) / (r.max - r.min || 1) * 100}%`);
    const shown = Q.shown();
    for (const b of document.querySelectorAll('#panel [data-map], #toolPop [data-put]')) {
      const put = b.dataset.put, k = put ?? b.dataset.map; b.className = `tile ${Q.state(k)}`;
      if (put === undefined) { b.classList.toggle('on', shown === k); b.setAttribute('aria-pressed', String(shown === k)); }
      b.lastChild.textContent = put !== undefined && pics.includes(k) && k !== slot ? 'Trade places' : word(k);
    }
    for (const el of panel.querySelectorAll('.lrow input, button[data-thing]')) el.closest('.lg').classList.toggle('gone', lacks(el.dataset.thing || el.dataset.layer || el.name));
    // beside each group's name: the map that is on, or how many layers are
    for (const n of LIST_GROUPS) {
      const p = paneOf(n), map = MAPS[shown]?.group === n && MAPS[shown].name, on = [...p.querySelectorAll('.lg:not(.gone, [hidden]) > .lrow :is(input, button[data-thing])')].filter(x => x.matches('input') ? x.checked : x.classList.contains('on')).length, all = p.querySelectorAll('[data-map]').length;
      p.querySelector('.foldH em').textContent = map || (on ? `${on} on` : all ? `${all} ${all === 1 ? 'map' : 'maps'}` : '');
    }
  }
  panel.addEventListener('click', e => {
    const b = e.target.closest('[data-map]'); if (!b) return; const k = b.dataset.map;
    if (Q.state(k) === 'none') { toast(`${MAPS[k].name}: ${Q.why(k) || 'none mapped here'}`); return; }
    // not here yet: fetch it, and show it once it has arrived. A second press takes the wish back.
    if (['wait', 'failed'].includes(Q.state(k))) { wanted = wanted === k ? '' : k; if (wanted) fetchMaps([k], true); return pictures(); }
    wanted = ''; Q.show(Q.shown() === k ? '' : k);
  });
  // Pinned bottom Inspector (SlopeWalk style): seats either a layer's .lsub settings (Trees, Buildings, Roads, Pipelines, Contours)
  // OR the active ground map's .kit settings cleanly at the bottom of #panel — zero ugly inline list explosions.
  let seatedSub = null; // { lg, sub, btn }
  function returnSub() {
    if (!seatedSub) return;
    seatedSub.lg.classList.remove('inspOn');
    seatedSub.btn.setAttribute('aria-expanded', 'false');
    seatedSub.lg.append(seatedSub.sub);
    seatedSub = null;
  }
  function openLayerSub(lg, btn) {
    const sub = lg.querySelector('.lsub') || (seatedSub?.lg === lg ? seatedSub.sub : null);
    if (!sub) return;
    const same = seatedSub?.lg === lg;
    returnSub();
    if (same) { seatKit(); return; }
    for (const el of document.querySelectorAll('.kit')) { el.classList.remove('kit'); kit.append(el); }
    const insp = $('layerInspector'), body = $('inspBody'), title = $('inspTitle'), off = $('inspOff');
    seatedSub = { lg, sub, btn };
    lg.classList.add('inspOn');
    btn.setAttribute('aria-expanded', 'true');
    if (title) title.textContent = lg.querySelector('.lrow label')?.textContent?.trim() || 'Settings';
    if (off) off.textContent = 'Close';
    if (body) body.replaceChildren(sub);
    if (insp) insp.hidden = false;
  }
  panel.addEventListener('click', e => {
    const exp = e.target.closest('.exp'); if (!exp) return;
    e.stopPropagation();
    openLayerSub(exp.closest('.lg'), exp);
  });
  $('inspOff')?.addEventListener('click', () => {
    if (seatedSub) { returnSub(); seatKit(); }
    else Q.show('');
  });
  function seatKit() {
    const k = Q.shown(), id = k && k !== 'meet' && Q.pane(k);
    const insp = $('layerInspector'), body = $('inspBody'), title = $('inspTitle'), off = $('inspOff');
    if (id) returnSub();
    for (const el of document.querySelectorAll('.kit')) if (el.id !== id) { el.classList.remove('kit'); kit.append(el); }
    if (id && insp && body) {
      const el = $(id); el.classList.add('kit'); body.replaceChildren(el);
      if (title) title.textContent = MAPS[k]?.name || '';
      if (off) off.textContent = 'Turn off';
      insp.hidden = false;
    } else if (!seatedSub && insp) {
      insp.hidden = true;
    }
  }

  // ---------- the wall ----------
  const saved = (() => { try { return JSON.parse(localStorage.getItem('terraform.maps')) || {}; } catch { return {}; } })();
  let wall = 'model', set = SETS[saved.set] || saved.set === 'mine' && saved.mine ? saved.set : 'slope', pics = [], ticks = [], lim = {}, unit = {}, line = '', outlinePieces = null, at = null;
  const keep = () => { try { localStorage.setItem('terraform.maps', JSON.stringify({ set, mine: set === 'mine' ? pics : saved.mine })); } catch {} };
  function useSet(k) {
    set = k; const here = Q.ids(), [, want, two] = SETS[k] || ['', saved.mine || SETS.slope[1], (saved.mine || SETS.slope[1]).slice(0, 2)];
    pics = fillSet(want, here); ticks = two.filter(q => pics.includes(q)); for (const q of pics) if (ticks.length < 2 && !ticks.includes(q)) ticks.push(q); keep(); buildWall();
  }
  const usable = k => measurable(Q.shape(k)), used = () => ticks.filter(usable);
  function setWall(w) { if (model && wall !== 'all' && w !== 'all' && w !== wall) Q.soft(() => wallTo(w)); else wallTo(w); }
  function wallTo(w) {
    wall = w; document.body.dataset.wall = w; $('maps').hidden = w === 'model';
    for (const b of $('wallSeg').children) { b.classList.toggle('on', b.dataset.wall === w); b.setAttribute('aria-pressed', String(b.dataset.wall === w)); }
    openTab(); if (w !== 'both') Q.mark(null); if (w !== 'model') refresh(true); else say();
  }
  $('wallSeg').onclick = e => { const w = e.target.closest('[data-wall]')?.dataset.wall; if (w) setWall(w); };
  let small = phone(); addEventListener('resize', () => { if (phone() !== small) { small = phone(); openTab(); } later(); });
  const card = k => k === 'meet' ? `<div class="big" data-k="meet"><div class="bh"><b>Where they meet</b><button type="button" class="link" data-lim>Limits</button></div><button type="button" class="im"><canvas></canvas><i class="cx" hidden><i></i></i><em hidden></em></button><div class="kk"></div></div>`
    : `<div class="big" data-k="${k}"><div class="bh"><button type="button" class="tk" aria-pressed="false" aria-label="Use ${MAPS[k].name} in Where they meet"></button><button type="button" class="nm" title="Show another map here"><b><span class="l">${MAPS[k].name}</span><span class="s">${MAPS[k].short || MAPS[k].name}</span></b>${chev}</button></div><button type="button" class="im" aria-label="Show ${MAPS[k].name} on the model"><canvas></canvas><span class="wd"></span><i class="cx" hidden><i></i></i><em hidden></em></button><div class="kk"></div></div>`;
  function buildWall() {
    $('mapSet').innerHTML = Object.entries(SETS).map(([k, [n]]) => `<option value="${k}">${n}</option>`).join('') + (saved.mine || set === 'mine' ? '<option value="mine">My set</option>' : ''); $('mapSet').value = set; $('setPick').hidden = Q.ids().length < 4;
    wallBox.innerHTML = [...pics, 'meet'].map(card).join(''); wallBox.dataset.n = pics.length + 1; wallBox.style.setProperty('--a', box.W / box.H);
    if (wall !== 'model') refresh();
  }
  $('mapSet').onchange = () => useSet($('mapSet').value);
  let due = 0; const later = () => { clearTimeout(due); due = setTimeout(refresh, 40); };
  // fresh: the maps have just been opened. They are drawn one a frame, so opening them never stops the model.
  let turn = 0;
  function refresh(fresh = false) {
    fresh = fresh === true; const mine = ++turn, jobs = [];
    if (!model || model !== Q.model) return; pictures(); const shown = Q.shown();
    if (wall !== 'model') {
      fetchMaps(pics);
      for (const b of wallBox.children) {
        const k = b.dataset.k, im = b.querySelector('.im'), st = k === 'meet' ? 'ok' : Q.state(k); b.className = `big ${st} ${shown === k ? 'sel' : ''} ${fresh ? 'new' : ''}`;
        jobs.push(() => { drawMap(b.querySelector('canvas'), k, Math.max(120, im.clientWidth)); b.classList.remove('new'); }); b.querySelector('.kk').innerHTML = k === 'meet' ? meetKey() : st === 'ok' ? legend(k) : '';
        if (k === 'meet') continue; const t = b.querySelector('.tk'), can = st !== 'ok' || usable(k); t.disabled = !can; t.title = can ? 'Use in Where they meet' : 'This map is a picture here, so it cannot be measured'; t.setAttribute('aria-pressed', String(ticks.includes(k) && can));
        b.querySelector('.wd').textContent = st === 'ok' ? '' : word(k);
      }
      if (fresh) { jobs.push(() => { cross(); say(); }); const next = () => { if (mine !== turn) return; jobs.shift()?.(); if (jobs.length) requestAnimationFrame(next); }; requestAnimationFrame(next); return; }
      for (const j of jobs) j();
      cross();
    }
    say();
  }
  // Every map answers at the same resolution; a cell counts once, however fine the source.
  let met = null;
  function meeting() {
    const ids = used(), sig = JSON.stringify([ids, ids.map(k => [lim[k], unit[k]]), ids.map(k => ({ insar: $('insarMode').value, flood: $('floodMode').value })[k])]); if (met?.sig === sig) return met;
    if (!land) { land = new Uint8Array(W * H); const z = heights(); for (let k = 0; k < land.length; k++) land[k] = z[k] === z[k] ? 1 : 0; }
    const ms = ids.map(k => mask(k, Q.shape(k), box, W, H, { limit: lim[k], unit: unitOf(k) })), r = meet(ms, land), n = ids.length;
    const cv = Object.assign(document.createElement('canvas'), { width: W, height: H }), c = cv.getContext('2d'); pale(c, W, H, .25); const im = c.getImageData(0, 0, W, H), d = im.data;
    if (n > 1) for (let k = 0; k < r.count.length; k++) { const q = r.count[k] === n ? [179, 18, 90, .85] : n > 2 && r.count[k] === n - 1 ? [233, 163, 191, .7] : null; if (q) for (let e = 0; e < 3; e++) d[4 * k + e] += (q[e] - d[4 * k + e]) * q[3]; }
    c.putImageData(im, 0, 0); return met = { sig, cv, ids, ...r, pipe: n > 1 ? pipeIn(r.count, n) : 0 };
  }
  function pipeIn(count, n) { const L = Q.lines(); let m = 0; if (L?.lk) for (let i = 0; i < L.lk.length; i++) if (L.lk[i] === 6) for (let q = L.ls[i]; q < L.ls[i + 1] - 1; q++) { const ax = L.lp[2 * q], az = L.lp[2 * q + 1], bx = L.lp[2 * q + 2], bz = L.lp[2 * q + 3], l = Math.hypot(bx - ax, bz - az), k = Math.max(1, Math.ceil(l / 5)); for (let t = 0; t < k; t++) { const x = ((ax + (bx - ax) * (t + .5) / k) / box.W + .5) * W | 0, y = ((az + (bz - az) * (t + .5) / k) / box.H + .5) * H | 0; if (x >= 0 && y >= 0 && x < W && y < H && count[y * W + x] === n) m += l / k; } } return m; }
  const named = {}, unitsOf = k => (named[k] ??= units(Q.shape(k), box)), unitOf = k => k === 'surficial' || k === 'bedrock' ? unit[k] ?? unitsOf(k).find(u => /colluvi|slump|slide|landslide/i.test(u)) ?? unitsOf(k)[0] : undefined;
  const meetKey = () => { const n = used().length; return n < 2 ? '<span>Tick two or more maps</span>' : `<span><i style="background:#b3125a"></i>All of them</span>${n > 2 ? '<span><i style="background:#e9a3bf"></i>All but one</span>' : ''}`; };
  function verdict() {
    const ids = used(); if (ids.length < 2) return ticks.length > 1 && ticks.some(k => Q.state(k) === 'wait') ? '<p>Loading the ticked maps.</p>' : '<p><b>Tick two or more maps</b> to see where they meet.</p>';
    const r = meeting(), u = Object.fromEntries(ids.map(k => [k, unitOf(k)])), p = Math.round(r.pipe / 10) * 10;
    return `<p><b>${r.all && r.share < .01 ? 'Under 1' : Math.round(r.share * 100)}% of the ground</b> is ${esc(andList(ids.map(k => sayLimit(k, lim[k], u[k]))))}.${p >= 10 ? ` It includes about ${fmt(p)} m of pipeline.` : ''}</p><p>${r.all ? `<b class="chk">Worth checking</b> ${advice(ids, u)}` : 'Nothing meets here. Try fewer maps or lower limits.'}</p>`;
  }
  wallBox.addEventListener('click', e => {
    const b = e.target.closest('.big'); if (!b) return; const k = b.dataset.k;
    if (e.target.closest('[data-lim]')) return open === 'limits' ? openTab() : openTab('limits', e.target);
    if (e.target.closest('.tk')) { ticks = ticks.includes(k) ? ticks.filter(q => q !== k) : [...ticks, k]; retick(); return; }
    const nm = e.target.closest('.nm'); if (nm) { if (open === 'swap' && slot === k) return openTab(); slot = k; return openTab('swap', nm); }
    if (!e.target.closest('.im')) return;
    if (k !== 'meet' && Q.state(k) === 'failed') return fetchMaps([k], true);
    if (touched && tapped !== k) { tapped = k; return; }               // by touch, the first tap reads the spot
    tapped = ''; const off = wall === 'both' && Q.shown() === k; if (wall === 'all') setWall('both');
    if (k === 'meet') Q.paint(off ? null : meeting().cv); else Q.show(off ? '' : k);
  });
  function retick() { if (Q.shown() === 'meet') Q.paint(meeting().cv); refresh(); if (open === 'limits') drawLimits(); }
  // one spot on every map, and on the model beside them
  let touched = false, tapped = '';
  const spotOf = e => { const im = e.target.closest?.('.im'); if (!im) return null; const r = im.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height; return x < 0 || y < 0 || x > 1 || y > 1 ? null : [(x - .5) * box.W, (y - .5) * box.H]; };
  wallBox.addEventListener('pointerdown', e => { touched = e.pointerType !== 'mouse'; const p = spotOf(e); if (p) spot(p); });
  wallBox.addEventListener('pointermove', e => { if (e.pointerType !== 'mouse') return; const p = spotOf(e); if (p) spot(p); });
  addEventListener('spot', e => { if (wall === 'both') spot(e.detail); });
  let markDue = 0;
  let spotDue = 0;
  function spot(p) { at = p; if (!spotDue) spotDue = requestAnimationFrame(() => { spotDue = 0; cross(); say(); pin(); }); }   // once a frame, however fast the mouse is
  function pin() { if (at && wall === 'both' && !markDue) markDue = requestAnimationFrame(() => { markDue = 0; const k = Q.shown(); Q.mark(at, k && k !== 'meet' ? read(k, Q.shape(k), box, ...at) : heightAt(at)); }); }
  const heightAt = p => { const z = model && heights()[Math.min(H - 1, (p[1] / box.H + .5) * H | 0) * W + Math.min(W - 1, (p[0] / box.W + .5) * W | 0)]; return z === z ? `${fmt(z, 0)} m` : ''; };
  function cross() {
    for (const b of wallBox.children) {
      const c = b.querySelector('.cx'), t = b.querySelector('em'), k = b.dataset.k, im = b.querySelector('.im'); let text = '';
      if (at) text = k === 'meet' ? (used().length > 1 ? (n => n === used().length ? 'All meet here' : used().length > 2 && n === used().length - 1 ? 'All but one' : 'Not here')(meeting().count[Math.min(H - 1, (at[1] / box.H + .5) * H | 0) * W + Math.min(W - 1, (at[0] / box.W + .5) * W | 0)]) : '') : Q.state(k) === 'ok' ? read(k, Q.shape(k), box, ...at) : '';
      c.hidden = !at; t.hidden = !text; if (!at) continue;
      const w = im.clientWidth, h = im.clientHeight, x = (at[0] / box.W + .5) * w, y = (at[1] / box.H + .5) * h; c.style.left = `${x}px`; c.style.top = `${y}px`;
      if (text) { t.textContent = text; const a = Math.min(w, t.offsetWidth), d = t.offsetHeight; t.style.left = `${Math.max(0, Math.min(w - a, x > w * .6 ? x - a - 15 : x + 15))}px`; t.style.top = `${y - d - 12 < 0 ? y + 12 : y - d - 12}px`; }
    }
  }

  // ---------- another map in this place ----------
  function drawSwap() { const here = Q.ids(); $('swap').innerHTML = Object.entries(GROUPS).map(([g, n]) => { const ks = here.filter(k => MAPS[k].group === g); return ks.length ? `<h3>${n}</h3><div class="grid">${ks.map(k => tile(k, 'data-put')).join('')}</div>` : ''; }).join(''); }
  $('swap').onclick = e => {
    const k = e.target.closest('[data-put]')?.dataset.put; if (!k) return; const i = pics.indexOf(slot), j = pics.indexOf(k); openTab(); if (i < 0 || i === j) return;
    if (j >= 0) pics[j] = slot; pics[i] = k; ticks = ticks.filter(q => pics.includes(q)); saved.mine = [...pics]; set = 'mine'; keep(); buildWall(); toast('Kept as My set on this device');
  };

  // ---------- limits ----------
  function drawLimits() {
    const ids = used().filter(k => LIMITS[k] || unitsOf(k).length > 0 && unitOf(k) !== undefined);
    $('limits').innerHTML = ids.map(k => { const L = LIMITS[k]; if (!L) return `<label class="line"><span>${MAPS[k].name}</span><select data-unit="${k}">${unitsOf(k).map(u => `<option ${u === unitOf(k) ? 'selected' : ''}>${esc(u)}</option>`).join('')}</select></label>`; const v = lim[k] ?? L.value; return `<div class="line"><span>${L.label}</span><b>${v}${L.unit}</b></div><input type="range" data-lim="${k}" min="${L.min}" max="${L.max}" step="${L.step}" value="${v}" style="--fill:${(v - L.min) / (L.max - L.min) * 100}%" aria-label="${L.label}">`; }).join('') || '<p class="hint">The ticked maps have no limits to set.</p>';
  }
  $('limits').oninput = e => { const k = e.target.dataset.lim; if (!k) return; lim[k] = +e.target.value; e.target.previousElementSibling.lastChild.textContent = `${lim[k]}${LIMITS[k].unit}`; clearTimeout(due); due = setTimeout(retick2, 60); };
  $('limits').onchange = e => { const k = e.target.dataset.unit; if (k) { unit[k] = e.target.value; retick2(); } };
  const retick2 = () => { if (Q.shown() === 'meet') Q.paint(meeting().cv); refresh(); };

  // ---------- the outline of one map over the others ----------
  function outlineList() { const here = Q.ids().filter(k => !['slope', 'twi', 'insar', 'bedrock_topo'].includes(k)); $('mapLines').innerHTML = `<option value="">None</option>${here.map(k => `<option value="${k}">${MAPS[k].name}</option>`).join('')}`; $('mapLines').parentNode.hidden = !here.length; $('mapLines').value = line; }
  $('mapLines').onchange = () => { line = $('mapLines').value; drawOutline(); if (line) fetchMaps([line], true); };
  function drawOutline() {
    const s = line && Q.state(line) === 'ok' ? Q.shape(line) : null; outlinePieces = null;
    if (line && (Q.state(line) === 'none' || s && !measurable(s))) { toast(s ? `${MAPS[line].name} is a picture here, so it has no outlines to draw` : `${MAPS[line].name}: none mapped here`); line = $('mapLines').value = ''; }
    else if (s) outlinePieces = outline(line, s, box, { limit: line === 'flood' ? lim.flood ?? LIMITS.flood.value : undefined });
    Q.trace(outlinePieces); refresh();
  }

  // ---------- what the colours mean ----------
  const ramp = (a, colours, b) => `<span>${a}</span><u style="background:linear-gradient(90deg,${colours})"></u><span>${b}</span>`, chip = (n, c) => `<span><i style="background:${c}"></i>${esc(n)}</span>`;
  function legend(k, all = false) {
    if (k === 'slope') { const lo = +$('anaThr').value, on = $('anaPnl').classList.contains('kit') && Q.shown() === 'slope' ? lo : 5; return [[15, '#7cb062'], [25, '#ecc244'], [35, '#e47c2e'], [45, '#c63026'], [90, '#741222']].map(([top, c], i, A) => top <= on ? '' : chip(top === 90 ? 'Over 45 deg' : `${Math.max(on, i ? A[i - 1][0] : 0)} to ${top}`, c)).join(''); }
    if (k === 'twi') return ramp('Damp', '#4eced0,#2684d6,#183492', 'Channel');
    if (k === 'insar') { const s = Q.signs(), cap = t => t[0].toUpperCase() + t.slice(1), warm = '#e8a33a,#c93b2b,#7d141d', cold = '#1c3e80,#2f7ec7,#4fd1c5'; return ramp(cap(s.neg) + (all ? ' −20' : ''), s.flip ? `${cold},#eee,${warm}` : `${warm.split(',').reverse()},#eee,${cold.split(',').reverse()}`, (all ? '+20 mm/yr' : cap(s.pos))); }
    if (k === 'flood') return ramp(all ? `${$('floodThr').value}%` : 'Less prone', '#4cc9da,#2980d6,#302a94', all ? '100% susceptibility' : 'More prone') + ($('floodExt').checked && Q.pastFloods() ? chip('Past floods', '#d646b2') : '');
    if (k === 'wetlands') return [...document.querySelectorAll('[data-wcls]')].filter(c => c.checked).map(c => chip(c.parentNode.textContent.trim(), c.nextElementSibling.style.background)).join('');
    if (k === 'wildfire') return chip('Since 2015', '#e0522c') + chip('2000 to 2014', '#d99234') + chip('Before 2000', '#a8844c');
    if (k === 'soil') return ramp('Low', '#ece0c6,#daa66c,#ba683e,#7e3022', 'High');
    const L = Q.legend(k), n = all ? 6 : 4; if (!L.length) return '<span>Colours as on the source map</span>';
    return L.slice(0, n).map(u => chip(u.label.replace(/^[^:]{1,12}: /, ''), `rgb(${u.rgb})`)).join('') + (L.length > n ? `<span>and ${L.length - n} more</span>` : '');
  }
  function say() {
    if (!model) return; const k = Q.shown(), key = $('mapKey'), meets = wall === 'all' || k === 'meet';
    const html = meets ? `<div class="says">${verdict()}</div>${k === 'meet' ? '<button type="button" class="link" data-off>Turn off</button>' : ''}` : k && Q.state(k) === 'ok' ? `<b>${MAPS[k].name}</b><div class="kk">${legend(k, true)}</div><button type="button" class="link" data-kit>Settings</button><button type="button" class="link" data-off>Turn off</button>` : k ? `<b>${MAPS[k].name}</b><span class="soft">${Q.state(k) === 'none' ? esc(Q.why(k)) || 'None mapped here' : Q.state(k) === 'failed' ? 'Could not load. Press it in the list to try again.' : 'Loading'}</span><button type="button" class="link" data-off>Turn off</button>` : '';
    if (key.dataset.html !== html) key.innerHTML = key.dataset.html = html;
    $('hov').textContent = wall === 'model' ? '' : at ? heightAt(at) : 'Point at a map to read them all there';
    for (const [t, n] of [['maps', +!!MAPS[k]], ['layers', panel.querySelectorAll('button[data-thing].on').length]]) { const u = tabOf(t).querySelector('u'); u.hidden = !n; u.textContent = n; }
  }
  $('mapKey').onclick = e => {
    if (e.target.closest('[data-off]')) Q.show('');
    if (e.target.closest('[data-kit]')) {
      const g = MAPS[Q.shown()]?.group;
      if (phone()) { if (g) openTab(open === HOME[g] ? '' : g); }
      else { if (document.body.classList.contains('layersShut')) setLayersOpen(true); $('layerInspector')?.scrollIntoView({ block: 'nearest' }); $('layerInspector')?.querySelector('input, select, button')?.focus(); }
    }
  };

  // ---------- keeping up ----------
  $('info3d').addEventListener('click', e => e.stopPropagation());
  for (const n of ['mapschange', 'lookchange']) addEventListener(n, () => { seatKit(); pin(); later(); });
  addEventListener('mapready', e => { if (e.detail === wanted) { wanted = ''; if (Q.state(e.detail) !== 'failed') Q.show(e.detail); } if (e.detail === line) drawOutline(); met = null; delete named[e.detail]; if (Q.shown() === 'meet') Q.paint(meeting().cv); if (open === 'limits') drawLimits(); later(); });
  addEventListener('click', e => { if (e.target.closest('button[data-thing], [data-layer]')) later(); }); addEventListener('layerschange', later);
  // Mirror site name into D3 top bar breadcrumb
  const topSite = $('topSite'), siteName = $('siteName');
  if (topSite && siteName) {
    const syncSite = () => { topSite.textContent = siteName.textContent || 'Model'; };
    new MutationObserver(syncSite).observe(siteName, { childList: true, characterData: true, subtree: true });
    syncSite();
  }
  for (const n of ['eqNote', 'damNote', 'stnNote', 'wellNote']) new MutationObserver(later).observe($(n), { childList: true, attributes: true });

  // A new model: new pictures. The preview has none yet.
  let warmTimer = 0;
  function newModel() {
    const m = Q.model; if (!m || m === model) return; model = m; box = boxOf(m.g); const k = 320 / Math.max(m.g.nx, m.g.ny); W = Math.max(2, Math.round(m.g.nx * Math.min(1, k))); H = Math.max(2, Math.round(m.g.ny * Math.min(1, k)));
    clearTimeout(warmTimer); returnSub();
    wanted = ''; tapped = ''; land = hz = met = at = null; lim = {}; unit = {}; queue.length = 0; busy.clear(); for (const q in named) delete named[q]; line = ''; outlinePieces = null;
    if ($('layerSearch')) { $('layerSearch').value = ''; filterLayers(''); }
    buildTiles(); outlineList(); useSet(set); seatKit(); say();
    // Pre-warm the top 2 maps in the background once the 3D scene settles so clicking Slope / Geology feels instant.
    if (!phone()) warmTimer = setTimeout(() => { if (model === m && pics.length) fetchMaps(pics.slice(0, 2)); }, 700);
  }
  addEventListener('modelready', newModel); addEventListener('contextready', later);
  setWall('model');
  return { openTab, setWall, newModel, close: () => { if (open) openTab(); }, get open() { return open; } };
}
