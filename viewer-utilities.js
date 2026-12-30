// Power lines (towers, poles, sagging wires, crossings) and pipelines (draped/x-ray, crossings, info card) extracted from viewer3d.js.
import * as THREE from 'three';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { $, fmt } from './app-shared.js?v=5.63.0';
import { steelMat, V3 } from './landmark-mesh.js?v=5.63.0';
import { waterAt, matchesPipe, crossingsOf, polyOf, pipeKey, PIPE_SOURCE } from './map-tools.js?v=5.63.0';

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export function bindUtilities({
  getModel, getEx, things, layers, groundAt, isReal, status, placeThings, composeTextures,
  mats, mats30, wallMat, tunnelMat, tunnelRailMat, markDirty,
}) {
  const tmpM = new THREE.Matrix4(), tmpP = new THREE.Vector3(), tmpQ = new THREE.Quaternion(), tmpS = new THREE.Vector3();

  // ---------- power lines: towers or poles at each mapped support, wires sagging between them ----------
  const barGeo = (a, b, r) => {
    const d = new THREE.Vector3().subVectors(b, a), L = d.length(), geo = new THREE.CylinderGeometry(r, r, L, 5, 1, true);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize());
    geo.applyQuaternion(q); geo.translate(...a.clone().addScaledVector(d, 0.5).toArray()); return geo;
  };
  const PYLON_ATT = [[-0.2, 0.7], [0.2, 0.7], [-0.2, 0.84], [0.2, 0.84], [0, 1]], POLE_ATT = [[-0.11, 0.93], [0, 1], [0.11, 0.93]];
  let pylonGeo = null, poleGeo = null;
  function unitPylon() {
    if (pylonGeo) return pylonGeo;
    const gs = [], c = (k, y) => { const w = 0.11 + (0.025 - 0.11) * y, s2 = [[-1, -1], [1, -1], [1, 1], [-1, 1]][k]; return V3(s2[0] * w, y, s2[1] * w * 0.8); };
    for (let k = 0; k < 4; k++) gs.push(barGeo(c(k, 0), c(k, 1), 0.006));
    for (let l = 0; l < 6; l++) { const y0 = l / 6, y1 = (l + 1) / 6; for (let k = 0; k < 4; k++) gs.push(barGeo(c(k, y0), c((k + 1) % 4, y1), 0.003)); }
    for (const y of [0.7, 0.84]) { gs.push(barGeo(V3(-0.22, y, 0), V3(0.22, y, 0), 0.006)); for (const sx of [-1, 1]) gs.push(barGeo(V3(sx * 0.22, y, 0), V3(sx * 0.04, y + 0.06, 0), 0.003)); }
    return pylonGeo = mergeGeometries(gs.map(g2 => g2.toNonIndexed()));
  }
  function unitPole() {
    if (poleGeo) return poleGeo;
    const shaft = new THREE.CylinderGeometry(0.011, 0.016, 1, 8); shaft.translate(0, 0.5, 0);
    const arm = new THREE.BoxGeometry(0.26, 0.012, 0.012); arm.translate(0, 0.93, 0);
    return poleGeo = mergeGeometries([shaft.toNonIndexed(), arm.toNonIndexed()]);
  }
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x7a6552, roughness: 0.9 }), wireMat = new THREE.LineBasicMaterial({ color: 0x3a4248 });

  function makePower() {
    const M = getModel();
    const P = [];
    for (const line of M.ctx?.structs?.power || []) {
      let pts = [];
      for (const [x, z] of line.pts) {
        if (!Number.isFinite(groundAt(x, z)) || waterAt(M.ctx.lines, x, z)?.[1] === 'Water body') { pts = []; continue; }
        pts.push([x, z]);
        if (pts.length === 2) P.push({ ...line, pts });
      }
    }
    if (!P.length) {
      if (!M.ctx?.structs?.overpass) $('info3d').innerHTML += '<br>Power lines: live support data unavailable. No confirmed spans in the fallback data.';
      return;
    }
    const sup = [];
    for (const l of P) l.pts.forEach(([x, z], i) => {
      const a = l.pts[Math.max(0, i - 1)], b = l.pts[Math.min(l.pts.length - 1, i + 1)];
      let dx = b[0] - a[0], dz = b[1] - a[1]; const L = Math.hypot(dx, dz) || 1; dx /= L; dz /= L;
      l.sup ??= []; l.sup[i] = sup.length; sup.push({ x, z, h: l.h, ax: -dz, az: dx, minor: l.minor });
    });
    const mk = (geo, mat, list) => { if (!list.length) return null; const im = new THREE.InstancedMesh(geo, mat, list.length); im.castShadow = true; im.userData.list = list; im.visible = layers.power; things.add(im); return im; };
    const towers = sup.filter(s2 => !s2.minor), poles = sup.filter(s2 => s2.minor);
    const wires = new THREE.LineSegments(new THREE.BufferGeometry(), wireMat); wires.visible = layers.power; things.add(wires);
    M.power = { lines: P, sup, inst: [mk(unitPylon(), steelMat, towers), mk(unitPole(), poleMat, poles)].filter(Boolean), wires };
    const cross = [];
    for (const l of P) {
      if (!M.ctx.lines?.lk) continue;
      for (const hit of crossingsOf(l.pts, M.ctx.lines, null)) {
        if (Number.isFinite(groundAt(hit.x, hit.z))) cross.push({ ...hit, line: l });
      }
    }
    if (cross.length) {
      const marks = new THREE.InstancedMesh(new THREE.CylinderGeometry(3, 3, 0.7, 16),
        new THREE.MeshBasicMaterial({ color: 0xffdf42, toneMapped: false }), cross.length);
      things.add(marks);
      Object.assign(M.power, { cross, marks });
    }
    showPower();
    placePower();
    const nT = towers.length, nP = poles.length;
    $('info3d').innerHTML += `<br>Power lines: ${P.length} (${[nT && `${fmt(nT)} towers`, nP && `${fmt(nP)} poles`].filter(Boolean).join(', ')}; OpenStreetMap) · ${cross.length} watercourse crossings (yellow)`;
  }
  function showPower() {
    const W = getModel()?.power; if (!W) return;
    for (const im of W.inst) im.visible = layers.power;
    W.wires.visible = layers.power;
    if (W.marks) W.marks.visible = layers.power && layers.water && layers.crossings;
  }
  function placePower() {
    const M = getModel(), ex = getEx(), W = M?.power; if (!W || W.placedAt === ex) return;
    W.placedAt = ex;
    if (W.marks) {
      W.cross.forEach(({ x, z }, i) => W.marks.setMatrixAt(i, tmpM.makeTranslation(x, groundAt(x, z) * ex + 0.5, z)));
      W.marks.instanceMatrix.needsUpdate = true;
      W.marks.computeBoundingSphere();
    }
    const yOf = s2 => { const gnd = groundAt(s2.x, s2.z); return (gnd === gnd ? gnd : 0) * ex; };
    for (const im of W.inst) {
      im.userData.list.forEach((s2, n) => { tmpP.set(s2.x, yOf(s2), s2.z); tmpQ.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, Math.atan2(-s2.az, s2.ax)); tmpS.setScalar(s2.h); tmpM.compose(tmpP, tmpQ, tmpS); im.setMatrixAt(n, tmpM); });
      im.instanceMatrix.needsUpdate = true; im.computeBoundingSphere();
    }
    tmpQ.identity();
    const v = [], SEG = 10;
    for (const l of W.lines) for (let i = 0; i < l.pts.length - 1; i++) {
      const A = W.sup[l.sup[i]], B = W.sup[l.sup[i + 1]], ya = yOf(A), yb = yOf(B), span = Math.hypot(B.x - A.x, B.z - A.z), sag = Math.min(8, span * 0.025);
      for (const [ox, oy] of l.minor ? POLE_ATT : PYLON_ATT) {
        let px = A.x + A.ax * ox * A.h, pz = A.z + A.az * ox * A.h, py = ya + oy * A.h;
        for (let k = 1; k <= SEG; k++) {
          const t = k / SEG, x = A.x + A.ax * ox * A.h + (B.x + B.ax * ox * B.h - A.x - A.ax * ox * A.h) * t, z = A.z + A.az * ox * A.h + (B.z + B.az * ox * B.h - A.z - A.az * ox * A.h) * t;
          const y = ya + oy * A.h + (yb + oy * B.h - ya - oy * A.h) * t - 4 * sag * t * (1 - t);
          v.push(px, py, pz, x, y, z); px = x; py = y; pz = z;
        }
      }
    }
    W.wires.geometry.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); W.wires.geometry.computeBoundingSphere();
    markDirty();
  }
  function disposePower() {
    const M = getModel(), W = M?.power; if (!W) return;
    if (W.marks) { things.remove(W.marks); W.marks.geometry.dispose(); W.marks.material.dispose(); W.marks.dispose(); }
    for (const im of W.inst) { things.remove(im); im.dispose(); } things.remove(W.wires); W.wires.geometry.dispose(); M.power = null;
  }

  // ---------- pipelines: draped on the ground (or at depth of cover, seen through the ground), coloured by substance ----------
  const pipeMat = new LineMaterial({ vertexColors: true, linewidth: 3, worldUnits: false, depthTest: true });
  const selMat = new LineMaterial({ color: 0xffd24a, linewidth: 6, worldUnits: false, depthTest: false });
  const COVER = 1.2;
  let xray = false;
  const SUB_COL = [[/sour/i, 0xb07a10], [/natural gas|fuel gas|misc.*gas|gas/i, 0xe8c547], [/crude|oil$|^oil/i, 0x5b3a29], [/effluent|multi/i, 0x8e5aa8],
    [/salt water|produced water/i, 0x2f6f8f], [/water/i, 0x3a8fd6], [/hvp|lvp|ngl|condensate|product/i, 0xd9622b]];
  const subColor = p => { for (const [re, c] of SUB_COL) if (re.test(p?.sub || '')) return c; return 0xe8793a; };

  function disposePipes() {
    const M = getModel();
    if (!M?.pipes) return; things.remove(M.pipes.line); M.pipes.line.geometry.dispose();
    if (M.pipes.crossMesh) { things.remove(M.pipes.crossMesh); M.pipes.crossMesh.geometry.dispose(); M.pipes.crossMesh.material.dispose(); M.pipes.crossMesh.dispose(); }
    disposeSel(); M.pipes = null;
  }
  function joinLines(list) {
    const close = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 1.5, out = list.map(p => p.slice());
    for (let merged = true; merged;) {
      merged = false;
      for (let a = 0; a < out.length && !merged; a++) for (let b = 0; b < out.length && !merged; b++) {
        if (a === b) continue; const A = out[a], B = out[b];
        if (close(A[A.length - 1], B[0])) { out[a] = A.concat(B.slice(1)); out.splice(b, 1); merged = true; }
        else if (close(A[A.length - 1], B[B.length - 1])) { out[a] = A.concat(B.slice(0, -1).reverse()); out.splice(b, 1); merged = true; }
        else if (close(A[0], B[0])) { out[a] = B.slice(1).reverse().concat(A); out.splice(b, 1); merged = true; }
      }
    }
    return out;
  }
  window.addEventListener('pipeschange', () => {
    if (!getModel()?.ctx) return;
    composeTextures();
    makePipes();
    markDirty();
  });
  function makePipes() {
    const M = getModel();
    $('info3d').innerHTML = $('info3d').innerHTML.split('<br>').filter(line => !/pipelines? \(click/.test(line)).join('<br>');
    $('xrayBtn').classList.toggle('hidden', !M.rails?.some(o => o.material === tunnelMat));
    if (xray) setXray(false);
    disposePipes();
    const L = M.ctx?.lines; if (!L?.lk) return;
    const xz = [], col = [], segKey = [], groups = new Map(), c = new THREE.Color();
    for (let i = 0; i < L.lk.length; i++) {
      if (L.lk[i] !== 6 || !matchesPipe(L.lprops?.[i])) continue;
      const pr = L.lprops?.[i] || null, key = pipeKey(pr), live = !pr?.st || /operat|active/i.test(pr.st);
      if (!groups.has(key)) groups.set(key, { props: pr, pieces: [] });
      groups.get(key).pieces.push(polyOf(L, i));
      c.setHex(subColor(pr)); if (!live) c.lerp(new THREE.Color(0xffffff), 0.55);
      for (let q = L.ls[i]; q < L.ls[i + 1] - 1; q++) {
        const ax = L.lp[2 * q], az = L.lp[2 * q + 1], bx = L.lp[2 * q + 2], bz = L.lp[2 * q + 3], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 2));
        for (let k = 0; k < n; k++) {
          const x0 = ax + (bx - ax) * k / n, z0 = az + (bz - az) * k / n, x1 = ax + (bx - ax) * (k + 1) / n, z1 = az + (bz - az) * (k + 1) / n;
          if (groundAt(x0, z0) !== groundAt(x0, z0) || groundAt(x1, z1) !== groundAt(x1, z1)) continue;
          xz.push(x0, z0, x1, z1); col.push(c.r, c.g, c.b, c.r, c.g, c.b); segKey.push(key);
        }
      }
    }
    if (!xz.length) return;
    const geo = new LineSegmentsGeometry(); const line = new LineSegments2(geo, pipeMat); line.renderOrder = 3;
    const cross = []; for (const [key, gr] of groups) for (const poly of joinLines(gr.pieces)) for (const x of crossingsOf(poly, L, key)) if (x.kind !== 'pipe' && groundAt(x.x, x.z) === groundAt(x.x, x.z)) cross.push(x);
    let crossMesh = null;
    if (cross.length) {
      const disc = new THREE.CylinderGeometry(2.2, 2.2, 0.5, 16); disc.translate(0, 0.25, 0);
      crossMesh = new THREE.InstancedMesh(disc, new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }), cross.length);
      cross.forEach((x, n) => crossMesh.setColorAt(n, new THREE.Color(x.kind === 'road' ? 0x4f5a62 : 0x3a8fd6)));
      crossMesh.visible = layers.crossings; things.add(crossMesh);
    }
    M.pipes = { line, xz: new Float32Array(xz), col: new Float32Array(col), segKey, groups, cross, crossMesh };
    things.add(line);
    const nr = cross.filter(x => x.kind === 'road').length, ns = cross.length - nr;
    if (groups.size) $('info3d').innerHTML += `<br>${fmt(groups.size)} ${groups.size === 1 ? 'pipeline (click it' : 'pipelines (click one'} for details)${cross.length ? `; crossings: ${nr} road, ${ns} stream` : ''}`;
    $('xrayBtn').classList.remove('hidden');
    placeThings();
  }
  function setXray(on, { place = true } = {}) {
    const M = getModel();
    xray = on; $('xrayBtn').classList.toggle('on', on);
    for (const m of [...Object.values(mats), ...Object.values(mats30), wallMat]) { m.transparent = on; m.opacity = on ? 0.38 : 1; m.depthWrite = !on; m.needsUpdate = true; }
    tunnelMat.depthTest = tunnelRailMat.depthTest = isReal() && !on;
    if (on) status('Assumed depths · ' + (M?.pipes ? COVER + ' m pipe cover · ' : '') + 'schematic underground view', 3500);
    if (place) placeThings();
  }
  const pipeY = gnd => (gnd === gnd ? gnd : 0) * getEx() + (xray ? -COVER : 0.4);

  // ---------- selected pipeline: highlight, info card with a ground profile ----------
  function disposeSel() {
    const M = getModel();
    if (!M?.sel) return; things.remove(M.sel.line); M.sel.line.geometry.dispose();
    M.sel = null; $('pipeInfo').classList.add('hidden');
  }
  function selectPipe(key) {
    const M = getModel();
    disposeSel(); if (!M?.pipes) return;
    const gr = M.pipes.groups.get(key); if (!gr) return;
    const L = M.ctx.lines, polys = joinLines(gr.pieces).map(p => {
      const on = []; for (let k = 0; k < p.length - 1; k++) { const [ax, az] = p[k], [bx, bz] = p[k + 1], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 2));
        for (let q = 0; q < n; q++) { const x = ax + (bx - ax) * q / n, z = az + (bz - az) * q / n; if (groundAt(x, z) === groundAt(x, z)) on.push([x, z]); } }
      return on; }).filter(p => p.length > 2).sort((a, b) => b.length - a.length);
    if (!polys.length) return;
    const poly = polys[0], xz = [];
    for (let k = 0; k < poly.length - 1; k++) xz.push(...poly[k], ...poly[k + 1]);
    const line = new LineSegments2(new LineSegmentsGeometry(), selMat); line.renderOrder = 4; things.add(line);
    let s = 0; for (let k = 0; k < poly.length - 1; k++) s += Math.hypot(poly[k + 1][0] - poly[k][0], poly[k + 1][1] - poly[k][1]);
    M.sel = { key, line, xz: new Float32Array(xz), poly, length: s };
    placeThings();
    showPipeInfo(gr.props, poly, crossingsOf(poly, L, key), s);
  }
  function showPipeInfo(p, poly, cross, len) {
    const M = getModel(), box = $('pipeInfo'), g = M.g;
    const prof = []; let s = 0;
    for (let k = 0; k < poly.length; k++) { if (k) s += Math.hypot(poly[k][0] - poly[k - 1][0], poly[k][1] - poly[k - 1][1]); const h = groundAt(poly[k][0], poly[k][1]); if (h === h) prof.push([s, h + g.zmin]); }
    const W = 360, H = 120, P = 26, zs = prof.map(q => q[1]), z0 = Math.min(...zs) - COVER - 1, z1 = Math.max(...zs) + 1;
    const X = v => P + (v / Math.max(1, len)) * (W - P - 6), Y = v => H - 16 - (v - z0) / Math.max(1, z1 - z0) * (H - 26);
    const path = prof.map(([a, b], n) => `${n ? 'L' : 'M'}${X(a).toFixed(1)},${Y(b).toFixed(1)}`).join('');
    const pipe = prof.map(([a, b], n) => `${n ? 'L' : 'M'}${X(a).toFixed(1)},${Y(b - COVER).toFixed(1)}`).join('');
    const ck = { road: ['#4f5a62', 'R'], stream: ['#3a8fd6', 'S'], pipe: ['#d9622b', 'P'] };
    const marks = cross.map(c => `<g><line x1="${X(c.s)}" x2="${X(c.s)}" y1="10" y2="${H - 16}" stroke="${ck[c.kind][0]}" stroke-dasharray="2 2"/><text x="${X(c.s)}" y="9" text-anchor="middle" font-size="8" fill="${ck[c.kind][0]}">${ck[c.kind][1]}</text><title>${c.kind === 'pipe' ? 'Pipeline ' + esc(c.name) : c.kind}</title></g>`).join('');
    const row = (k, v) => v === undefined || v === null || v === '' ? '' : `<div class="row"><span class="k">${k}</span><b>${esc(v)}</b></div>`;
    const nc = k => cross.filter(c => c.kind === k).length;
    box.innerHTML = `<button class="x" id="pipeClose" type="button" aria-label="Close">×</button>
      <h3>${p?.src === 'OSM' ? esc(p.name || p.co || 'Pipeline') : `Licence ${esc(p?.lic)} · line ${esc(p?.line)}`}</h3><p class="sub">${esc(p?.co || 'Operator not listed')}</p>
      ${p?.src === 'OSM' ? '<p class="sub"><b>Mapped by volunteers.</b> Position is approximate and lines can be missing. Not for locating a pipe.</p>' : ''}${row('Name', p?.src === 'OSM' ? '' : p?.name)}
      ${row('Substance', p?.qual ? `${p.sub} (${p.qual})` : p?.sub)}${row('Status', p?.st)}${row('Outside diameter', p?.od ? `${p.od} mm` : '')}${row('Diameter', p?.dia)}${row('Built', p?.built)}${row('Material', p?.mat)}${row('MAOP', p?.maop ? `${fmt(p.maop)} kPa` : '')}${row('H₂S', p?.h2s ? `${p.h2s} mol/kmol` : '')}${row('From – to', p?.from && p?.to ? `${p.from} – ${p.to}` : '')}${row('Licensed length', p?.len ? `${p.len} km` : '')}${row('Source', PIPE_SOURCE[p?.src] || (p?.lic ? 'Alberta Energy Regulator' : ''))}
      <h4>Profile in this model · ${(len / 1000).toFixed(2)} km</h4>
      <svg viewBox="0 0 ${W} ${H}" class="prof"><path d="${path}" fill="none" stroke="#56636a" stroke-width="1.5"/><path d="${pipe}" fill="none" stroke="${'#' + subColor(p).toString(16).padStart(6, '0')}" stroke-width="2" stroke-dasharray="5 3"/>${marks}
        <text x="${P}" y="${H - 3}" font-size="9" fill="#56636a">0</text><text x="${W - 6}" y="${H - 3}" font-size="9" fill="#56636a" text-anchor="end">${(len / 1000).toFixed(2)} km</text>
        <text x="2" y="${Y(z1) + 8}" font-size="9" fill="#56636a">${z1.toFixed(0)}</text><text x="2" y="${Y(z0)}" font-size="9" fill="#56636a">${z0.toFixed(0)}</text></svg>
      <p class="sub">Ground (grey). Dashed line assumes ${COVER} m of cover everywhere; the real depth is not in the public data. Crossings: ${nc('road')} road, ${nc('stream')} stream, ${nc('pipe')} pipeline.</p>`;
    box.classList.remove('hidden');
    $('pipeClose').onclick = disposeSel;
  }

  return {
    pipeMat, selMat, pipeY,
    get xray() { return xray; },
    makePower, showPower, placePower, disposePower,
    makePipes, disposePipes, setXray, disposeSel, selectPipe,
  };
}
