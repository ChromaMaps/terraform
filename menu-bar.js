// The bar along the top of the model: menus that open under their button, with the ground maps as pictures, and the map
// wall beside the model or over the whole screen. The viewer (viewer.maps) fetches and paints the maps. This file asks
// for one only when a menu or the wall shows it, so nothing here holds up a build.
import { $, fmt, toast } from './app-shared.js?v=5.37.0';
import { MAPS, GROUPS, SETS, LIMITS, fillSet, boxOf, mask, meet, outline, read, units, sayLimit, advice, measurable } from './ground-maps.js?v=5.37.0';

const esc = v => String(v ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const phone = () => innerWidth <= 760, INK = '#111416';
const chev = '<svg class="chev" viewBox="0 0 20 20" aria-hidden="true"><path d="m5 8 5 5 5-5"/></svg>';
const andList = a => a.join(', ').replace(/, ([^,]*)$/, ' and $1');

export function bindMenus(V) {
  const Q = V.maps, panel = $('panel'), kit = $('mapKit'), wallBox = $('wall');

  // ---------- menus ----------
  let open = '', from = null, slot = '';
  const tabOf = t => document.querySelector(`#menus [data-tab="${t}"]`);
  function place() {
    if (!open || phone()) { panel.style.cssText = ''; return; }
    const b = (from?.isConnected ? from : tabOf(open))?.getBoundingClientRect() || { left: 8, bottom: 56 }, top = Math.max(62, Math.min(b.bottom + 6, innerHeight * .45));
    panel.style.cssText = `left:${Math.max(8, Math.min(innerWidth - panel.offsetWidth - 8, b.left))}px;top:${top}px;max-height:${innerHeight - top - 70}px`;
  }
  function openTab(name = '', at = null) {
    open = name; from = at; panel.dataset.open = name; panel.classList.toggle('hidden', !name);
    for (const b of document.querySelectorAll('#menus [data-tab]')) { b.classList.toggle('on', b.dataset.tab === name); b.setAttribute('aria-expanded', String(b.dataset.tab === name)); }
    for (const p of panel.querySelectorAll('[data-pane]')) p.hidden = p.dataset.pane !== name;
    if (!name) return;
    $('featureCard').hidden = true; panel.scrollTop = 0;
    if (name === 'limits') drawLimits(); if (name === 'swap') drawSwap();
    pictures(); place();
  }
  $('menus').addEventListener('click', e => {
    const t = e.target.closest('[data-tab]')?.dataset.tab; if (!t) return;
    if (open === t) return openTab();
    openTab(t);
    if (t === 'pull' && !$('pullTog').classList.contains('on')) $('pullTog').click();   // the button does what it says; the menu holds how
    if (t === 'compare' && !$('cmpBtn').disabled && !$('cmpBtn').classList.contains('on') && !document.querySelector('[data-look=change]').classList.contains('on')) $('cmpBtn').click();
  });
  panel.addEventListener('click', e => { if (e.target.closest('[data-shut]')) { const b = from?.isConnected ? from : tabOf(open); openTab(); b?.focus(); } });
  // a press on the model or the map closes the menu
  $('view3d').addEventListener('pointerdown', () => { if (open && !['light', 'pull', 'compare'].includes(open)) openTab(); });
  addEventListener('resize', () => { place(); });
  new ResizeObserver(place).observe(panel);
  const live = () => { tabOf('pull').classList.toggle('live', $('pullTog').classList.contains('on')); tabOf('compare').classList.toggle('live', $('cmpBtn').classList.contains('on') || document.querySelector('[data-look=change]').classList.contains('on')); $('cmpName').textContent = $('cmpWith').selectedOptions[0]?.textContent || ''; };
  for (const el of [$('pullTog'), $('cmpBtn'), document.querySelector('[data-look=change]')]) new MutationObserver(live).observe(el, { attributes: true, attributeFilter: ['class'] });
  $('cmpWith').addEventListener('change', live);
  {
    const change = document.querySelector('[data-look=change]'), press = change.onclick; let back = 'model';
    change.onclick = () => { if (change.classList.contains('on')) document.querySelector(`[data-look=${back}]`).click(); else { back = document.querySelector('.looks .on')?.dataset.look || 'model'; press(); } };
  }

  // ---------- pictures ----------
  let model = null, box = null, W = 0, H = 0, land = null;              // the site the pictures belong to
  const busy = new Set(), queue = [];
  function fetchMaps(ids, again = false) {
    for (const k of ids) if (k && k !== 'meet' && Q.state(k) === 'wait' | (again && Q.state(k) === 'failed') && !busy.has(k) && !queue.includes(k)) queue.push(k);
    while (busy.size < 3 && queue.length) { const k = queue.shift(); busy.add(k); setTimeout(() => Q.load(k).finally(() => { busy.delete(k); fetchMaps([]); })); }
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
  // Small ones are cut to one shape, so every menu keeps even rows; the wall shows the whole site.
  function fit(cv, w, whole) { const a = whole ? box.H / box.W : .72, W = Math.round(w * Math.min(2, devicePixelRatio || 1)), H = Math.round(W * a); if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; } const c = cv.getContext('2d'); c.clearRect(0, 0, W, H); if (whole) return [c, W, H]; const k = Math.max(W / box.W, H / box.H), w2 = box.W * k, h2 = box.H * k; c.setTransform(1, 0, 0, 1, (W - w2) / 2, (H - h2) / 2); return [c, w2, h2]; }
  function pale(c, w, h, strong = .45) { c.drawImage(Q.bare(), 0, 0, w, h); c.save(); c.globalCompositeOperation = 'source-atop'; c.globalAlpha = strong; c.fillStyle = '#fff'; c.fillRect(0, 0, w, h); c.restore(); }
  const inner = c => { const t = c.getTransform(); return [t.e, t.f]; };
  function drawMap(cv, id, w, whole) {
    const [c, a, b] = fit(cv, w, whole), [ox, oy] = inner(c);
    const pic = id === 'meet' ? meeting().cv : id ? Q.picture(id) : null;
    c.imageSmoothingQuality = 'high'; if (pic) c.drawImage(pic, 0, 0, a, b); else pale(c, a, b, id ? .6 : 0);
    if (whole) { trace(c, a, b, outlinePieces, Math.max(.9, a / 330)); lines(c, a, b); }
    void ox; void oy;
  }
  const LINE = { roads: [[1], '#5a6264', 1.6], rails: [[4], INK, 1.8], tunnels: [[4], '#8a4a24', 1.8], rows: [[5], '#8a6d1a', 1.6], crossings: [[6], '#8c9698', 1.2], visible: [[6], pipeInk, 2.4], water: [[2, 3], '#2b7bc0', 1.6], rides: [[], INK, 1] };
  function drawThing(cv, k, w) {
    const [c, a, b] = fit(cv, w, false), L = Q.lines(), m = Q.model, X = x => (x / box.W + .5) * a, Y = z => (z / box.H + .5) * b, s = Math.min(2, devicePixelRatio || 1);
    pale(c, a, b, .5); const dot = (x, z, r, colour) => { c.beginPath(); c.arc(X(x), Y(z), r * s, 0, 7); c.fillStyle = colour; c.fill(); c.lineWidth = 1.2 * s; c.strokeStyle = '#fff'; c.stroke(); };
    const poly = (kinds, colour) => { if (!L?.rpoly) return; c.fillStyle = colour; for (let i = 0; i < L.rpoly.length;) { const id = L.rpoly[i], on = kinds.includes(L.pk[id]); if (on) c.beginPath(); do { if (on) for (let q = L.rs[i]; q < L.rs[i + 1]; q++) c[q === L.rs[i] ? 'moveTo' : 'lineTo'](X(L.pp[2 * q]), Y(L.pp[2 * q + 1])); } while (L.rpoly[++i] === id); if (on) c.fill('evenodd'); } };
    poly([10], k === 'water' ? '#4e9fd6' : '#b9d3df'); if (k === 'landuse') { poly([24, 25, 27], '#7fae7299'); poly([20, 21, 22, 23, 28], '#b98bd699'); poly([26], '#dcc36b99'); }
    if (LINE[k] && L?.lk) { const [kinds, colour, width] = LINE[k]; c.lineWidth = width * s; c.lineJoin = c.lineCap = 'round'; for (let i = 0; i < L.lk.length; i++) if (kinds.includes(L.lk[i])) { c.strokeStyle = typeof colour === 'string' ? colour : colour(L.lprops?.[i]); c.beginPath(); for (let q = L.ls[i]; q < L.ls[i + 1]; q++) c[q === L.ls[i] ? 'moveTo' : 'lineTo'](X(L.lp[2 * q]), Y(L.lp[2 * q + 1])); c.stroke(); } }
    if (k === 'buildings') { const B = m.ctx?.buildings; c.fillStyle = '#39424a'; if (B?.pts) for (let i = 0; i < B.base.length; i++) { c.beginPath(); for (let q = B.starts[i]; q < B.starts[i + 1]; q++) c[q === B.starts[i] ? 'moveTo' : 'lineTo'](X(B.pts[2 * q]), Y(B.pts[2 * q + 1])); c.fill(); } }
    if (k === 'trees') { c.fillStyle = '#3f7038'; const T = Q.trees(), n = Math.max(1, Math.ceil(T.length / 4000)); for (let i = 0; i < T.length; i += n) c.fillRect(X(T[i].x) - .8 * s, Y(T[i].z) - .8 * s, 1.6 * s, 1.6 * s); }
    if (k === 'crossings') for (const q of m.pipes?.cross || []) dot(q.x, q.z, 3.6, '#e08a00');
    if (k === 'power') { c.strokeStyle = INK; c.lineWidth = 1.6 * s; c.setLineDash([5 * s, 3 * s]); for (const l of m.power?.lines || []) { c.beginPath(); l.pts.forEach(([x, z], i) => c[i ? 'lineTo' : 'moveTo'](X(x), Y(z))); c.stroke(); } c.setLineDash([]); }
    if (k === 'lines') { const g = m.g, n = 7; c.lineWidth = 1 * s; for (let q = 1; q < n; q++) { const lim = g.zmin + (g.zmax - g.zmin) * q / n, sh = { kind: 'grid', w: W, h: H, a: heights() }; trace(c, a, b, contour(sh, lim), 1 * s, '#4d585b'); } }
    for (const [key, list, colour] of [['wells', m.wellData, '#7a5b2e'], ['stations', m.stnData, '#1b6fb0'], ['dams', m.damData, INK], ['quakes', m.seismicData?.quakes, '#a8327f']]) if (k === key) for (const q of list || []) if (Number.isFinite(q.x)) dot(q.x, q.z, 4, colour);
  }
  // once the site's lines are in, a layer it does not have leaves its menu
  const lacks = k => { const L = Q.lines(), m = Q.model; if (!m?.ctxDone || !L?.lk) return false; const has = (...n) => L.lk.some(v => n.includes(v)); return k === 'rails' || k === 'tunnels' ? !has(4) : k === 'rows' ? !has(5) : k === 'power' ? !m.power?.lines?.length : k === 'landuse' ? !L.pk?.some(v => v >= 20 && v <= 28) : k === 'crossings' ? !m.pipes?.cross?.length : false; };
  let hz = null; const heights = () => { if (hz) return hz; const g = model.g; hz = new Float32Array(W * H); for (let j = 0, k = 0; j < H; j++) for (let i = 0; i < W; i++, k++) hz[k] = g.z[Math.min(g.ny - 1, (j + .5) / H * g.ny | 0) * g.nx + Math.min(g.nx - 1, (i + .5) / W * g.nx | 0)]; return hz; };
  const contour = (s, v) => outline('slope', s, box, { limit: v });

  // ---------- picture menus ----------
  const word = k => { const s = k ? Q.state(k) : 'ok'; return s === 'wait' ? 'Loading' : s === 'failed' ? 'Not loaded, press to try' : s === 'none' ? 'None mapped here' : k ? MAPS[k].about : 'No ground map'; };
  const tile = (k, a) => `<div class="lg"><div class="lrow"><button type="button" class="tile" ${a}="${k}"><span class="pic"><canvas></canvas></span>${k ? MAPS[k].name : 'Bare ground'}<small></small></button></div></div>`;
  function buildTiles() {
    const here = Q.ids();
    for (const el of panel.querySelectorAll('[data-maps]')) { const g = el.dataset.maps, ks = here.filter(k => MAPS[k].group === g); el.innerHTML = (g === 'ground' ? tile('', 'data-map') : '') + ks.map(k => tile(k, 'data-map')).join(''); el.closest('[data-pane]').classList.toggle('few', !ks.length); }
    tabOf('geology').hidden = !here.some(k => MAPS[k].group === 'geology');
  }
  function pictures() {
    if (!open || !model) return;
    for (const r of panel.querySelectorAll('input[type=range]')) r.style.setProperty('--fill', `${(r.value - r.min) / (r.max - r.min || 1) * 100}%`);
    const pane = panel.querySelector(`[data-pane="${open}"]`), shown = Q.shown();
    const maps = [...pane.querySelectorAll('[data-map], [data-put]')]; fetchMaps(maps.map(b => b.dataset.map ?? b.dataset.put));
    for (const b of maps) { const k = b.dataset.map ?? b.dataset.put, st = k ? Q.state(k) : 'ok'; drawMap(b.querySelector('canvas'), k, 160); b.className = `tile ${st}`; if (b.dataset.map !== undefined) { b.classList.toggle('on', shown === k); b.setAttribute('aria-pressed', String(shown === k)); } b.querySelector('small').textContent = b.dataset.put !== undefined && pics.includes(k) && k !== slot ? 'Trade places' : word(k); }
    for (const p of pane.querySelectorAll('.pic[data-thing]')) { const k = p.dataset.thing; p.closest('.lg').classList.toggle('gone', lacks(k)); if (k === 'labels') continue; drawThing(p.querySelector('canvas'), k, 160); p.classList.add('drawn'); }
  }
  panel.addEventListener('click', e => {
    const b = e.target.closest('[data-map]'); if (!b) return; const k = b.dataset.map;
    if (k && Q.state(k) === 'failed') return fetchMaps([k], true);
    Q.show(Q.shown() === k ? '' : k);
  });
  // the settings of the map that is on stand under the pictures of its own menu
  function seatKit() { const k = Q.shown(), id = k && k !== 'meet' && Q.pane(k); for (const el of document.querySelectorAll('.kit')) if (el.id !== id) { el.classList.remove('kit'); kit.append(el); } if (id) { const el = $(id); el.classList.add('kit'); panel.querySelector(`[data-maps="${MAPS[k].group}"]`).after(el); } }

  // ---------- the wall ----------
  const saved = (() => { try { return JSON.parse(localStorage.getItem('terraform.maps')) || {}; } catch { return {}; } })();
  let wall = 'model', set = SETS[saved.set] || saved.set === 'mine' && saved.mine ? saved.set : 'slope', pics = [], ticks = [], lim = {}, unit = {}, line = '', outlinePieces = null, at = null;
  const keep = () => { try { localStorage.setItem('terraform.maps', JSON.stringify({ set, mine: set === 'mine' ? pics : saved.mine })); } catch {} };
  function useSet(k) {
    set = k; const here = Q.ids(), [, want, two] = SETS[k] || ['', saved.mine || SETS.slope[1], (saved.mine || SETS.slope[1]).slice(0, 2)];
    pics = fillSet(want, here); ticks = two.filter(q => pics.includes(q)); for (const q of pics) if (ticks.length < 2 && !ticks.includes(q)) ticks.push(q); keep(); buildWall();
  }
  const usable = k => measurable(Q.shape(k)), used = () => ticks.filter(usable);
  function setWall(w) {
    wall = w; document.body.dataset.wall = w; $('maps').hidden = w === 'model';
    for (const b of $('wallSeg').children) { b.classList.toggle('on', b.dataset.wall === w); b.setAttribute('aria-pressed', String(b.dataset.wall === w)); }
    openTab(); if (w !== 'both') Q.mark(null); seat(); if (w !== 'model') refresh(); else say();
  }
  // The model gives up the left of the screen to the maps.
  const seat = () => { if (wall === 'all') return; const px = wall === 'both' && !phone() ? Math.round(Math.max(340, Math.min(380, innerWidth * .3))) : 0; document.body.style.setProperty('--pl', `${px}px`); };
  $('wallSeg').onclick = e => { const w = e.target.closest('[data-wall]')?.dataset.wall; if (w) setWall(w); };
  addEventListener('resize', () => { seat(); later(); });
  const card = k => k === 'meet' ? `<div class="big" data-k="meet"><div class="bh"><b>Where they meet</b><button type="button" class="link" data-lim>Limits</button></div><button type="button" class="im"><canvas></canvas><i class="cx" hidden></i><em hidden></em></button><div class="kk"></div></div>`
    : `<div class="big" data-k="${k}"><div class="bh"><button type="button" class="tk" aria-pressed="false" aria-label="Use ${MAPS[k].name} in Where they meet"></button><button type="button" class="nm" title="Show another map here"><b><span class="l">${MAPS[k].name}</span><span class="s">${MAPS[k].short || MAPS[k].name}</span></b>${chev}</button></div><button type="button" class="im" aria-label="Show ${MAPS[k].name} on the model"><canvas></canvas><span class="wd"></span><i class="cx" hidden></i><em hidden></em></button><div class="kk"></div></div>`;
  function buildWall() {
    $('mapSet').innerHTML = Object.entries(SETS).map(([k, [n]]) => `<option value="${k}">${n}</option>`).join('') + (saved.mine || set === 'mine' ? '<option value="mine">My set</option>' : ''); $('mapSet').value = set; $('setPick').hidden = Q.ids().length < 4;
    wallBox.innerHTML = [...pics, 'meet'].map(card).join(''); wallBox.dataset.n = pics.length + 1; wallBox.style.setProperty('--a', box.W / box.H);
    if (wall !== 'model') refresh();
  }
  $('mapSet').onchange = () => useSet($('mapSet').value);
  let due = 0; const later = () => { clearTimeout(due); due = setTimeout(refresh, 40); };
  function refresh() {
    if (!model || model !== Q.model) return; pictures(); const shown = Q.shown();
    if (wall !== 'model') {
      fetchMaps(pics);
      for (const b of wallBox.children) {
        const k = b.dataset.k, im = b.querySelector('.im'), st = k === 'meet' ? 'ok' : Q.state(k); b.className = `big ${st} ${shown === k ? 'sel' : ''}`;
        drawMap(b.querySelector('canvas'), k, Math.max(120, im.clientWidth), true); b.querySelector('.kk').innerHTML = k === 'meet' ? meetKey() : st === 'ok' ? legend(k) : '';
        if (k === 'meet') continue; const t = b.querySelector('.tk'), can = st !== 'ok' || usable(k); t.disabled = !can; t.title = can ? 'Use in Where they meet' : 'This map is a picture here, so it cannot be measured'; t.setAttribute('aria-pressed', String(ticks.includes(k) && can));
        b.querySelector('.wd').textContent = st === 'ok' ? '' : word(k);
      }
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
  function spot(p) { at = p; cross(); say(); pin(); }
  function pin() { if (at && wall === 'both' && !markDue) markDue = requestAnimationFrame(() => { markDue = 0; const k = Q.shown(); Q.mark(at, k && k !== 'meet' ? read(k, Q.shape(k), box, ...at) : heightAt(at)); }); }
  const heightAt = p => { const z = model && heights()[Math.min(H - 1, (p[1] / box.H + .5) * H | 0) * W + Math.min(W - 1, (p[0] / box.W + .5) * W | 0)]; return z === z ? `${fmt(z, 0)} m` : ''; };
  function cross() {
    for (const b of wallBox.children) {
      const c = b.querySelector('.cx'), t = b.querySelector('em'), k = b.dataset.k, im = b.querySelector('.im'); let text = '';
      if (at) text = k === 'meet' ? (used().length > 1 ? (n => n === used().length ? 'All meet here' : used().length > 2 && n === used().length - 1 ? 'All but one' : 'Not here')(meeting().count[Math.min(H - 1, (at[1] / box.H + .5) * H | 0) * W + Math.min(W - 1, (at[0] / box.W + .5) * W | 0)]) : '') : Q.state(k) === 'ok' ? read(k, Q.shape(k), box, ...at) : '';
      c.hidden = !at; t.hidden = !text; if (!at) continue;
      const w = im.clientWidth, h = im.clientHeight, x = (at[0] / box.W + .5) * w, y = (at[1] / box.H + .5) * h; c.style.left = `${x}px`; c.style.top = `${y}px`;
      if (text) { t.textContent = text; const a = Math.min(w, t.offsetWidth), d = t.offsetHeight; t.style.left = `${Math.max(0, Math.min(w - a, x > w * .6 ? x - a - 8 : x + 8))}px`; t.style.top = `${y - d - 8 < 0 ? y + 8 : y - d - 8}px`; }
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
    if (k === 'insar') { const s = Q.signs(), cap = t => t[0].toUpperCase() + t.slice(1), warm = '#e8a33a,#c93b2b,#7d141d', cold = '#1c3e80,#2f7ec7,#4fd1c5'; return ramp(cap(s.neg), s.flip ? `${cold},#eee,${warm}` : `${warm.split(',').reverse()},#eee,${cold.split(',').reverse()}`, cap(s.pos)); }
    if (k === 'flood') return ramp('Less likely', '#4cc9da,#2980d6,#302a94', 'More likely') + ($('floodExt').checked ? chip('Past floods', '#d646b2') : '');
    if (k === 'wetlands') return [...document.querySelectorAll('[data-wcls]')].filter(c => c.checked).map(c => chip(c.parentNode.textContent.trim(), c.nextElementSibling.style.background)).join('');
    if (k === 'wildfire') return chip('Since 2015', '#e0522c') + chip('2000 to 2014', '#d99234') + chip('Before 2000', '#a8844c');
    const L = Q.legend(k), n = all ? 6 : 4; if (!L.length) return '<span>Colours as on the source map</span>';
    return L.slice(0, n).map(u => chip(u.label.replace(/^[^:]{1,12}: /, ''), `rgb(${u.rgb})`)).join('') + (L.length > n ? `<span>and ${L.length - n} more</span>` : '');
  }
  function say() {
    if (!model) return; const k = Q.shown(), key = $('mapKey'), meets = wall === 'all' || k === 'meet';
    const html = meets ? `<div class="says">${verdict()}</div>` : k && Q.state(k) === 'ok' ? `<b>${MAPS[k].name}</b><div class="kk">${legend(k, true)}</div><button type="button" class="link" data-kit>Settings</button><button type="button" class="link" data-off>Turn off</button>` : k ? `<b>${MAPS[k].name}</b><span class="soft">${Q.state(k) === 'none' ? esc(Q.why(k)) || 'None mapped here' : Q.state(k) === 'failed' ? 'Could not load. Open its menu to try again.' : 'Loading'}</span><button type="button" class="link" data-off>Turn off</button>` : '';
    if (key.dataset.html !== html) key.innerHTML = key.dataset.html = html;
    $('hov').textContent = wall === 'model' ? '' : at ? heightAt(at) : 'Point at a map to read them all there';
    for (const g of ['ground', 'geology', 'water', 'land', 'built', 'points']) { const u = tabOf(g).querySelector('u'), n = (MAPS[k]?.group === g ? 1 : 0) + panel.querySelectorAll(`[data-pane="${g}"] button[data-thing].on`).length; u.hidden = !n; u.textContent = n; }
  }
  $('mapKey').onclick = e => { if (e.target.closest('[data-off]')) Q.show(''); if (e.target.closest('[data-kit]')) { const g = MAPS[Q.shown()]?.group; if (g) openTab(open === g ? '' : g); } };

  // ---------- things on the model: the same pictures ----------
  for (const i of panel.querySelectorAll('.lrow input, .lrow button[data-thing]')) { const p = i.matches('button') ? i.querySelector('.pic') : i.nextElementSibling; p.dataset.thing = i.dataset.thing || i.dataset.layer || i.name; p.prepend(document.createElement('canvas')); }
  $('info3d').addEventListener('click', e => e.stopPropagation());
  for (const n of ['mapschange', 'lookchange']) addEventListener(n, () => { seatKit(); pin(); later(); });
  addEventListener('mapready', e => { if (e.detail === line) drawOutline(); met = null; delete named[e.detail]; if (Q.shown() === 'meet') Q.paint(meeting().cv); if (open === 'limits') drawLimits(); later(); });
  addEventListener('click', e => { if (e.target.closest('button[data-thing], [data-layer]')) later(); });
  // the notes of these four say when their points are in
  for (const n of ['eqNote', 'damNote', 'stnNote', 'wellNote']) new MutationObserver(later).observe($(n), { childList: true, attributes: true });

  // A new model: new pictures. The preview has none yet.
  function newModel() {
    const m = Q.model; if (!m || m === model) return; model = m; box = boxOf(m.g); const k = 320 / Math.max(m.g.nx, m.g.ny); W = Math.max(2, Math.round(m.g.nx * Math.min(1, k))); H = Math.max(2, Math.round(m.g.ny * Math.min(1, k)));
    land = hz = met = at = null; lim = {}; unit = {}; queue.length = 0; for (const q in named) delete named[q]; line = ''; outlinePieces = null; buildTiles(); outlineList(); useSet(set); seatKit(); say();
  }
  addEventListener('modelready', newModel); addEventListener('contextready', later);
  setWall('model');
  return { openTab, setWall, newModel, close: () => { if (open) openTab(); }, get open() { return open; } };
}
