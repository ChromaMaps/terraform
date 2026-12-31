// Cross-section: a line A to A′ on the model, and the ground along it in a panel. Drag either end and the section redraws.
// With a comparison model loaded (30 m, or another lidar survey) both surfaces are drawn.
import * as THREE from 'three';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { $, fmt } from './app-shared.js?v=5.64.2';
import { sampleSection, steepest, slopeBetween, relief, rayToGround, drawSection, readSection, sectionCsv } from './section.js?v=5.64.2';
import { zoneLabel } from './terrain-core.js?v=5.64.2';
import { exportFilename } from './share-view.js?v=5.64.2';

export function bindSection(el, scene, { state, groundAt, redraw, status, zoomBy }) {
  const box = $('secPnl'), svg = $('secSvg'), btn = $('secTog'), note = $('secNote');
  const over = new LineMaterial({ color: 0xe07b00, linewidth: 4, fog: false, toneMapped: false }), ghost = new LineMaterial({ color: 0xe07b00, linewidth: 4, transparent: true, opacity: .4, depthTest: false, depthWrite: false, fog: false, toneMapped: false });
  const geo = [new LineSegmentsGeometry(), null], root = new THREE.Group(), lines = [new LineSegments2(geo[0], ghost), new LineSegments2(geo[0], over)]; lines.forEach((o, i) => { o.renderOrder = 6 + i; o.frustumCulled = false; root.add(o); }); root.visible = false; scene.add(root);
  const dot = document.createElement('i'); dot.className = 'secDot'; dot.hidden = true; el.append(dot);
  const ends = ['A', 'A′'].map((name, k) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'secEnd'; b.textContent = name; b.hidden = true; b.setAttribute('aria-label', `End ${k ? 'A prime' : 'A'} of the section. Drag it, or use the arrow keys.`); el.append(b); return b; });
  let on = false, P = null, kept = null, s = null, k = null, hover = -1, names = [], queued = 0, span = null, showCmp = false;
  const v = new THREE.Vector3(), ray = new THREE.Raycaster(), ok = p => { const h = groundAt(...p); return h === h; };
  const utm = (g, x, z) => [g.x0 + g.nx * g.cell / 2 + x, g.y0 - g.ny * g.cell / 2 - z];

  // The first line runs through the middle of the site in the direction with the most relief.
  function firstLine() {
    const { M } = state(), half = Math.min(M.m.width, M.m.depth) * .36; let best = null, most = -1;
    for (let i = 0; i < 12; i++) {
      const a = Math.PI * i / 12, d = [Math.cos(a) * half, Math.sin(a) * half], A = [-d[0], -d[1]]; if (!ok(A) || !ok(d)) continue;
      const q = relief(sampleSection(A, d, [groundAt], half / 60).rows[0]); if (q.hi - q.lo > most) { most = q.hi - q.lo; best = [A, d]; }
    }
    return best || [[-half, 0], [half, 0]];
  }
  function compared(M) {                                             // the comparison model is on the same grid
    const g = M.g, z = M.cmpZ; if (!z) return null;
    return (x, y) => { const fx = x / g.cell + (g.nx - 1) / 2, fz = y / g.cell + (g.ny - 1) / 2; if (fx < 0 || fz < 0 || fx > g.nx - 1 || fz > g.ny - 1) return NaN; const i = Math.min(g.nx - 2, fx | 0), j = Math.min(g.ny - 2, fz | 0), a = fx - i, b = fz - j, n = j * g.nx + i; return (z[n] * (1 - a) + z[n + 1] * a) * (1 - b) + (z[n + g.nx] * (1 - a) + z[n + g.nx + 1] * a) * b; };
  }
  const shown = () => s && (!showCmp && s.rows.length > 1 ? { ...s, rows: [s.rows[0]] } : s);
  function drawKey() {
    const el = $('secKey'); el.replaceChildren();
    if (names.length < 2) return;
    const s0 = document.createElement('span'); s0.innerHTML = '<i class="k0"></i>'; s0.append(names[0]);
    const b1 = document.createElement('button'); b1.type = 'button'; b1.className = 'secCmp'; b1.setAttribute('aria-pressed', showCmp);
    b1.title = showCmp ? 'Hide comparison surface' : 'Show comparison surface';
    b1.innerHTML = '<i class="k1"></i>'; b1.append(names[1]);
    b1.onclick = () => { showCmp = !showCmp; drawKey(); k = drawSection(svg, shown()); hover = readSection(svg, shown(), k, null, span); say(); };
    el.append(s0, b1);
  }
  function measure() {
    queued = 0; const { M } = state(); if (!on || !M || !P) return;
    const c = compared(M), zmin = M.g.zmin, len = Math.hypot(P[1][0] - P[0][0], P[1][1] - P[0][1]);
    s = sampleSection(...P, [(x, y) => groundAt(x, y) + zmin, ...c ? [c] : []], Math.max(M.g.cell, len / 1500)); names = ['This model', ...c ? [M.cmpLabel] : []];
    if (c && !s.rows[1].some(q => q === q)) { s.rows.pop(); names.pop(); }
    k = drawSection(svg, shown()); hover = -1; span = null; $('secClear').hidden = true; dot.hidden = true;
    drawKey();
    kept = P.map(p => utm(M.g, ...p)); kept.zone = M.g.zone; say(); place();
  }
  const soon = () => { queued ||= requestAnimationFrame(measure); };
  function say() {
    const { M } = state(), far = v => v >= 2000 ? `${fmt(v / 1000, 2)} km` : `${fmt(v)} m`, cur = shown();
    const m = span && slopeBetween(cur, ...span);
    if (m) {
      const m1 = cur.rows[1] && slopeBetween(cur, ...span, 1);
      note.innerHTML = `<b>${m.deg.toFixed(1)} deg</b> (${Math.abs(m.pct).toFixed(0)}%${m.hv < 50 ? `, ${m.hv.toFixed(1)}H:1V` : ''}) · ${m.run.toFixed(1)} m run, ${Math.abs(m.rise).toFixed(1)} m ${m.rise < 0 ? 'drop' : 'rise'}${m1 ? ` · 30 m: <b>${m1.deg.toFixed(1)} deg</b>` : ''}`; return;
    }
    if (hover >= 0) {
      const [a, b] = cur.rows.map(r => r[hover]), at = `${far(hover * cur.step)} · ${a === a ? `<b>${a.toFixed(1)} m</b>` : 'no data'}`;
      note.innerHTML = b === b && b !== undefined ? `${at} · 30 m: ${b.toFixed(1)} m${a === a ? ` (${a - b >= 0 ? '+' : '−'}${Math.abs(a - b).toFixed(1)} m)` : ''}` : at; return;
    }
    const q = relief(cur.rows[0]), w = Math.max(20, Math.round(M.g.cell * 3)), deg = cur.rows.map(r => steepest(r, cur.step, w));
    note.innerHTML = `Steepest <b>${deg[0] === deg[0] ? Math.round(deg[0]) + ' deg' : '–'}</b>${deg[1] === deg[1] && deg[1] !== undefined ? ` (30 m: ${Math.round(deg[1])} deg)` : ''} · ${far(cur.len)} · ${q.hi >= q.lo ? (q.hi - q.lo).toFixed(1) : '0'} m relief`;
  }
  // The line on the model, lying on the ground at the current vertical scale.
  function place() {
    const { M, ex } = state(); if (!on || !M || !s) return; const pos = [], lift = Math.max(.6, M.g.cell * .3); let was = null;
    for (let i = 0; i <= s.n; i++) { const [x, z] = s.at(i), h = groundAt(x, z), q = h === h ? [x, h * ex + lift, z] : null; if (q && was) pos.push(...was, ...q); was = q; }
    geo[0].dispose(); geo[0] = new LineSegmentsGeometry(); if (pos.length) geo[0].setPositions(pos); for (const o of lines) { o.geometry = geo[0]; o.visible = pos.length > 0; } root.visible = !state().apart; redraw();
  }
  // After every picture: keep A, A′ and the reading dot over their points.
  function track() {
    const { M, cam, ex, view, apart } = state(), show = on && !!M && !!s && !apart; root.visible = show; over.depthTest = view !== 'plan';
    const w = el.clientWidth, h = el.clientHeight; over.resolution.set(w, h); ghost.resolution.set(w, h);
    const put = (o, p) => { const g = groundAt(...p); v.set(p[0], (g === g ? g : 0) * ex, p[1]).project(cam); o.hidden = !show || v.z > 1; o.style.transform = `translate(${((v.x + 1) / 2 * w).toFixed(1)}px,${((1 - v.y) / 2 * h).toFixed(1)}px)`; };
    if (P) ends.forEach((b, i) => put(b, P[i])); else ends.forEach(b => b.hidden = true);
    if (show && hover >= 0) put(dot, s.at(hover)); else dot.hidden = true;
  }
  function move(i, p) { const o = P[1 - i]; if (!ok(p) || Math.hypot(p[0] - o[0], p[1] - o[1]) < state().M.g.cell * 4) return; P[i] = p; soon(); }
  ends.forEach((b, i) => {
    let id = null, off = [0, 0];
    b.addEventListener('pointerdown', e => { if (e.button) return; id = e.pointerId; b.setPointerCapture(id); const r = b.getBoundingClientRect(); off = [e.clientX - r.left - r.width / 2, e.clientY - r.top - r.height / 2]; e.stopPropagation(); });
    b.addEventListener('pointermove', e => {
      if (e.pointerId !== id) return; const { M, cam, ex } = state(), r = el.getBoundingClientRect();
      ray.setFromCamera({ x: (e.clientX - off[0] - r.left) / r.width * 2 - 1, y: 1 - (e.clientY - off[1] - r.top) / r.height * 2 }, cam);
      // start the march just above the model, so its steps are spent on the ground
      const { origin: o, direction: d } = ray.ray, top = (M.m.relief + 5) * ex, t0 = d.y < -1e-6 ? Math.max(cam.isOrthographicCamera ? -1e7 : 0, (top - o.y) / d.y) : 0; o.addScaledVector(d, t0);
      const size = Math.hypot(M.m.width, M.m.depth), far = Math.min(size * 2.5 + o.distanceTo(v.set(0, o.y, 0)), d.y < -1e-6 ? (top + size * .02) / -d.y : 1e9), p = rayToGround(o, d, (x, z) => groundAt(x, z) * ex, far); if (p) move(i, p);
    });
    for (const n of ['pointerup', 'pointercancel']) b.addEventListener(n, () => { id = null; });
    b.addEventListener('keydown', e => { const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (!d || !P || !state().M) return; e.preventDefault(); e.stopPropagation(); const n = Math.max(state().M.g.cell, state().M.m.width / 200); move(i, [P[i][0] + d[0] * n, P[i][1] + d[1] * n]); });
  });
  let held = null, first = 0;
  const at = e => Math.round(Math.min(1, Math.max(0, (e.clientX - svg.getBoundingClientRect().left - k.l) / (k.r - k.l))) * s.n);
  svg.addEventListener('pointerdown', e => { if (!k || e.button) return; held = e.pointerId; first = at(e); span = null; $('secClear').hidden = true; svg.setPointerCapture(held); });
  svg.addEventListener('pointermove', e => {
    if (!k) return;
    if (held === e.pointerId) { const i = at(e); if (span || Math.abs(i - first) * (k.r - k.l) / s.n > 4) { span = [first, i]; $('secClear').hidden = false; } }
    hover = readSection(svg, shown(), k, e.clientX - svg.getBoundingClientRect().left, span); say(); redraw();
  });
  svg.addEventListener('pointerup', () => { held = null; });
  $('secClear').onclick = () => { span = null; $('secClear').hidden = true; hover = readSection(svg, shown(), k, null); say(); redraw(); };
  for (const n of ['pointerleave', 'pointercancel']) svg.addEventListener(n, () => { held = null; if (!k) return; hover = readSection(svg, shown(), k, null, span); say(); redraw(); });
  $('secFlip').onclick = () => { if (!P) return; P.reverse(); measure(); };
  $('secCsv').onclick = async () => {
    const { M } = state(); if (!M || !s) return; const crs = `${M.g.zone > 0 && M.g.zone < 100 ? 'NAD83' : 'WGS84'} UTM zone ${zoneLabel(M.g.zone)}`, { triggerDownload } = await import('./export-model.js?v=5.64.2');
    triggerDownload(new Blob(['\ufeff' + sectionCsv(s, names, (x, z) => utm(M.g, x, z), crs)], { type: 'text/csv' }), exportFilename(M.g.frame, 'csv').replace('terraform-', 'terraform-section-')); status(`Coordinates: ${crs}`, 3500);
  };
  function open(yes) {
    const { M } = state(); on = yes && !!M && !M.preview; if (yes && !on) status('Wait for the final elevation, then try again', 2500);
    const was = el.clientHeight, before = document.body.classList.contains('secOpen');
    btn.classList.toggle('live', on); btn.setAttribute('aria-pressed', on); box.classList.toggle('hidden', !on); document.body.classList.toggle('secOpen', on);
    if (on) document.body.style.setProperty('--secH', box.offsetHeight + 'px');
    if (on !== before && was && el.clientHeight) zoomBy(Math.sqrt(el.clientHeight / was));   // the view got shorter or taller: keep the model about as large
    if (on) { P ||= firstLine(); measure(); } else { hover = -1; redraw(); track(); }
  }
  btn.onclick = () => open(!on); $('secClose').onclick = () => { open(false); btn.focus(); };
  new ResizeObserver(() => { if (on && s) { k = drawSection(svg, shown()); hover = readSection(svg, shown(), k, null, span); say(); } }).observe(svg);
  // The 3D view gives up the space the panel takes, so the model stays in sight.
  new ResizeObserver(() => { document.body.style.setProperty('--secH', box.offsetHeight + 'px'); }).observe(box);
  return {
    track, place, changed: () => { if (on) soon(); },
    // A new model: keep the line if both ends are still on it.
    newModel() {
      const { M } = state(); s = null; P = null; const g = M.g;
      if (kept && kept.zone === g.zone) { const q = kept.map(([e, n]) => [e - g.x0 - g.nx * g.cell / 2, g.y0 - g.ny * g.cell / 2 - n]); if (q.every(ok)) P = q; }
      if (on) { if (M.preview) { root.visible = false; } else { P ||= firstLine(); measure(); } }
    },
  };
}
