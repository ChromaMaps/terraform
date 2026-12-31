// Names on the model: streets, water and places from the map, and the points of people's own files. They are drawn on
// a flat canvas over the 3D view, so they stay sharp and cost the 3D view nothing. A street's name runs along the
// street and shows only where it fits. Names that would touch are left out, and they come and go softly.
import * as THREE from 'three';

const FONT = { road: '500 12px Geologica, system-ui, sans-serif', water: 'italic 500 12.5px Geologica, system-ui, sans-serif', place: '600 13.5px Geologica, system-ui, sans-serif', pin: '600 12.5px Geologica, system-ui, sans-serif' };
const INK = { road: '#1a1f22', water: '#1f5f7d', place: '#14484c', pin: '#1a1f22' }, MOST = 48, MAX_NAMES = 1200;

// Pieces of one street, joined end to end where they meet.
export function joinNamed(list, tol = 2) {
  const groups = new Map(), out = [];
  for (const l of list) { const k = l.kind + '|' + l.name; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(l); }
  for (const pieces of groups.values()) {
    const left = pieces.map(p => ({ ...p, pts: [...p.pts] })), near = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) <= tol;
    while (left.length) {
      const c = left.pop(); let grew = true;
      while (grew) {
        grew = false;
        for (let i = 0; i < left.length; i++) {
          const q = left[i].pts, a = c.pts[0], z = c.pts[c.pts.length - 1];
          if (near(z, q[0])) c.pts.push(...q.slice(1)); else if (near(z, q[q.length - 1])) c.pts.push(...q.slice(0, -1).reverse());
          else if (near(a, q[q.length - 1])) c.pts.unshift(...q.slice(0, -1)); else if (near(a, q[0])) c.pts.unshift(...q.slice(1).reverse()); else continue;
          left.splice(i, 1); grew = true; break;
        }
      }
      out.push(c);
    }
  }
  return out;
}
// Places along a line where its name could stand: { x, z, dx, dz (direction), room (metres of fairly straight line) }
export function anchorsOf(pts, every = 90) {
  const s = [0]; for (let i = 1; i < pts.length; i++) s.push(s[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const L = s[s.length - 1], n = Math.max(1, Math.round(L / every)), out = [];
  const at = d => { d = Math.min(L, Math.max(0, d)); let i = 1; while (i < s.length - 1 && s[i] < d) i++; const t = (d - s[i - 1]) / (s[i] - s[i - 1] || 1); return [pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * t, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * t]; };
  for (let k = 0; k < n; k++) {
    const d = L * (k + .5) / n, [x, z] = at(d); let room = 0, a, b;
    for (const half of [20, 40, 80, 160, 320]) { const h = Math.min(half, d, L - d), p = at(d - h), q = at(d + h), chord = Math.hypot(q[0] - p[0], q[1] - p[1]); if (chord < 2 * h * .985) break; a = p; b = q; room = 2 * h; if (h < half) break; }
    if (a && room) out.push({ x, z, dx: (b[0] - a[0]) / room, dz: (b[1] - a[1]) / room, room });
  }
  return out;
}

export function bindLabels(el, { state, groundAt }) {
  const cv = document.createElement('canvas'), c = cv.getContext('2d'), v = new THREE.Vector3(); cv.className = 'names'; el.append(cv);
  let names = [], pins = [], shown = new Map(), hits = [], w = 0, h = 0, last = 0, ticking = false, empty = true, lastDpr = 0;
  let cachedList = null, cachedNames = [], lastCamSig = '', lastWant = new Set();
  const widths = new Map(), sprites = new Map();
  const wide = (t, f) => { const k = f + t; let n = widths.get(k); if (!n) { if (widths.size > 2000) widths.clear(); c.font = FONT[f]; widths.set(k, n = c.measureText(t).width); } return n; };
  // Pre-render stroked+filled label text once to a tiny offscreen sprite so per-frame draw is a single fast drawImage().
  function spriteOf(t, f, dpr) {
    const k = `${dpr}|${f}|${t}`;
    let sp = sprites.get(k);
    if (sp) { sprites.delete(k); sprites.set(k, sp); return sp; }
    if (sprites.size >= 260) {
      const oldest = sprites.keys().next().value;
      const old = sprites.get(oldest);
      sprites.delete(oldest);
      if (old?.cv) old.cv.width = old.cv.height = 0;
    }
    const tw = wide(t, f), pad = 6, lw = Math.ceil(tw + pad * 2), lh = 22;
    const scv = document.createElement('canvas'); scv.width = Math.ceil(lw * dpr); scv.height = Math.ceil(lh * dpr);
    const sc = scv.getContext('2d');
    sc.setTransform(dpr, 0, 0, dpr, 0, 0);
    sc.textBaseline = 'middle'; sc.textAlign = 'center'; sc.lineJoin = 'round';
    sc.font = FONT[f]; sc.lineWidth = 3.5; sc.strokeStyle = '#ffffffe6'; sc.strokeText(t, lw / 2, lh / 2);
    sc.fillStyle = INK[f]; sc.fillText(t, lw / 2, lh / 2);
    sp = { cv: scv, lw, lh };
    sprites.set(k, sp);
    return sp;
  }
  document.fonts?.ready.then(() => { widths.clear(); for (const sp of sprites.values()) sp.cv.width = sp.cv.height = 0; sprites.clear(); draw(); });

  const RANK = { place: 0, water: 2, road: 3 };
  function setNames(list) {
    shown.clear(); lastCamSig = ''; lastWant = new Set();
    if (!list?.length) { names = []; draw(); return; }
    if (list === cachedList && cachedNames.length) { names = cachedNames; draw(); return; }
    const built = [];
    const S = state(), span = S.M ? Math.max(S.M.m.width, S.M.m.depth) : 1500;
    const every = Math.max(90, Math.min(450, Math.round(span / 24)));
    const lines = joinNamed(list.filter(l => l.pts.length > 1)), dots = list.filter(l => l.pts.length === 1);
    for (const l of lines) for (const [i, a] of anchorsOf(l.pts, every).entries()) built.push({ ...a, key: `${l.kind}|${l.name}|${i}|${a.x | 0}`, name: l.name, kind: l.kind, rank: (RANK[l.kind] ?? 3) + (l.rank || 0) / 20 });
    for (const l of dots) built.push({ x: l.pts[0][0], z: l.pts[0][1], room: 0, key: `${l.kind}|${l.name}`, name: l.name, kind: l.kind, rank: (RANK[l.kind] ?? 3) + (l.rank || 0) / 20 });
    const valid = built.filter(n => { n.y = groundAt(n.x, n.z); return n.y === n.y; });
    valid.sort((a, b) => a.rank - b.rank);
    names = valid.length > MAX_NAMES ? valid.slice(0, MAX_NAMES) : valid;
    cachedList = list; cachedNames = names;
    draw();
  }
  function setPins(list) { pins = list; lastCamSig = ''; draw(); }

  // Is there higher ground between a point and the eye?
  function hidden(p, S, lift) {
    const { M, cam, ex } = S, y0 = p.y * ex, top = (M.g.zmax - M.g.zmin) * ex, dir = cam.isOrthographicCamera ? cam.getWorldDirection(v).negate() : v.set(cam.position.x - p.x, cam.position.y - y0 - lift, cam.position.z - p.z).normalize();
    if (dir.y <= .001) return false;
    const reach = Math.min((top - y0) / dir.y, Math.max(M.m.width, M.m.depth)), dx = dir.x, dy = dir.y, dz = dir.z;
    for (let i = 1; i <= 24; i++) { const t = reach * i / 24, g = groundAt(p.x + dx * t, p.z + dz * t); if (g === g && g * ex > y0 + dy * t + 2) return true; }
    return false;
  }

  function draw() {
    const S = state(), { M, cam, ex, on, off, lift = 0, moving = false } = S, now = performance.now(), dt = Math.min(100, now - last); last = now; hits = [];
    const idle = !M || off || (!on || !names.length) && !pins.length && !shown.size;
    if (idle) { if (!empty) { c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, cv.width, cv.height); empty = true; shown.clear(); lastCamSig = ''; } return; }
    // Drop overlay canvas DPR to 1x while panning/orbiting to cut GPU compositor upload by 4x; restore full DPR at rest.
    const k = moving ? 1 : Math.min(2, devicePixelRatio || 1), W = el.clientWidth, H = el.clientHeight;
    if (W !== w || H !== h || k !== lastDpr || cv.width !== Math.round(W * k)) { w = W; h = H; lastDpr = k; cv.width = Math.round(W * k); cv.height = Math.round(H * k); }
    c.setTransform(k, 0, 0, k, 0, 0); c.clearRect(0, 0, w, h); empty = false;
    const left = S.inset || 0;
    const grid = new Map(), CELL = 32;
    const free = (x, y, r, half, ux, uy) => {
      const n = Math.max(1, Math.ceil(half / r)), mine = [];
      for (let i = -n; i <= n; i++) {
        const ax = x + ux * half * i / n, ay = y + uy * half * i / n;
        const cx = ax / CELL | 0, cy = ay / CELL | 0;
        for (let gx = cx - 1; gx <= cx + 1; gx++) for (let gy = cy - 1; gy <= cy + 1; gy++) {
          const cell = grid.get(gx * 4096 + gy);
          if (cell) for (let j = 0; j < cell.length; j += 3) if (Math.abs(ax - cell[j]) < r + cell[j + 2] && Math.abs(ay - cell[j + 1]) < r + cell[j + 2]) return false;
        }
        mine.push(ax, ay, r);
      }
      for (let i = 0; i < mine.length; i += 3) {
        const key = (mine[i] / CELL | 0) * 4096 + (mine[i + 1] / CELL | 0);
        let cell = grid.get(key); if (!cell) grid.set(key, cell = []);
        cell.push(mine[i], mine[i + 1], mine[i + 2]);
      }
      return true;
    };

    // People's own points come first.
    const check = !moving && pins.length <= 600;
    for (const p of pins) {
      if (!p.shown) continue; v.set(p.x, p.head, p.z).project(cam);
      const qx = (v.x + 1) / 2 * w, qy = (1 - v.y) / 2 * h;
      if (v.z > 1 || qx < left - 20 || qx > w + 20 || qy < -20 || qy > h + 20 || check && hidden(p, S, lift)) continue;
      hits.push([qx, qy, p]); free(qx, qy, 11, 0, 1, 0); free(qx, qy + 16, 7, 0, 1, 0);
    }
    for (const [x, y, p] of hits) { if (!p.name) continue; const t = p.name.length > 40 ? p.name.slice(0, 39) + '…' : p.name, half = wide(t, 'pin') / 2; if (free(x + 23 + half, y, 8, half, 1, 0)) write(t, 'pin', x + 16 + half, y, 0, 1, k); }

    // Fast path while panning/orbiting: stay on lightweight reprojection of currently shown sprites for the entire drag (0 layout spikes).
    if (moving && shown.size > 0) {
      lastCamSig = '';
      for (const [, s] of shown) {
        const n = s.n; v.set(n.x, n.y * ex + lift, n.z).project(cam);
        if (v.z > 1) continue;
        const qx = (v.x + 1) / 2 * w, qy = (1 - v.y) / 2 * h;
        if (qx < left - 60 || qx > w + 60 || qy < -30 || qy > h + 30) continue;
        let ang = s.ang;
        if (n.room) { v.set(n.x + n.dx * n.room / 2, n.y * ex + lift, n.z + n.dz * n.room / 2).project(cam); if (v.z <= 1) { const ex2 = (v.x + 1) / 2 * w, ey2 = (1 - v.y) / 2 * h; ang = Math.atan2(ey2 - qy, ex2 - qx); if (ang > Math.PI / 2) ang -= Math.PI; else if (ang < -Math.PI / 2) ang += Math.PI; } }
        s.x = qx; s.y = qy; s.ang = ang;
        write(n.name, n.kind, qx, qy, ang, s.a, k);
      }
      c.globalAlpha = 1;
      return;
    }

    // Fade-only fast path: if camera & zoom haven't changed since last layout, skip full layout and just advance fade alphas.
    const m = cam.matrixWorldInverse.elements, pm = cam.projectionMatrix.elements;
    const camSig = `${on ? 1 : 0}|${ex}|${lift}|${w}|${h}|${m[0].toFixed(3)},${m[4].toFixed(3)},${m[8].toFixed(3)},${m[12].toFixed(1)},${m[13].toFixed(1)},${m[14].toFixed(1)}|${pm[0].toFixed(3)},${pm[5].toFixed(3)}`;
    let want = lastWant;
    if (camSig !== lastCamSig) {
      lastCamSig = camSig;
      want = new Set(); lastWant = want;
      const said = new Map();
      if (on) {
        const tryPlace = n => {
          if (want.size >= MOST || want.has(n.key)) return;
          v.set(n.x, n.y * ex + lift, n.z).project(cam);
          if (v.z > 1) return;
          const qx = (v.x + 1) / 2 * w, qy = (1 - v.y) / 2 * h;
          if (qx < left || qx > w || qy < 0 || qy > h) return;
          const tw = n._tw ??= wide(n.name, n.kind);
          let ang = 0;
          if (n.room) {
            v.set(n.x + n.dx * n.room / 2, n.y * ex + lift, n.z + n.dz * n.room / 2).project(cam);
            if (v.z > 1) return;
            const ex2 = (v.x + 1) / 2 * w, ey2 = (1 - v.y) / 2 * h;
            if (2 * Math.hypot(ex2 - qx, ey2 - qy) < tw * (shown.has(n.key) ? .95 : 1.1)) return;
            ang = Math.atan2(ey2 - qy, ex2 - qx); if (ang > Math.PI / 2) ang -= Math.PI; else if (ang < -Math.PI / 2) ang += Math.PI;
          }
          const sk = n.kind + n.name, before = said.get(sk);
          if (before && before.some(b => Math.hypot(b[0] - qx, b[1] - qy) < 320)) return;
          if (!free(qx, qy, 8, tw / 2, Math.cos(ang), Math.sin(ang))) return;
          want.add(n.key); if (before) before.push([qx, qy]); else said.set(sk, [[qx, qy]]);
          const s = shown.get(n.key) || { a: 0 }; Object.assign(s, { n, x: qx, y: qy, ang }); shown.set(n.key, s);
        };
        for (const [, s] of shown) tryPlace(s.n);
        for (let i = 0; i < names.length && want.size < MOST; i++) tryPlace(names[i]);
      }
    }
    let changing = false;
    for (const [key, s] of shown) {
      const to = want.has(key) ? 1 : 0; s.a += Math.max(-dt / 160, Math.min(dt / 220, to - s.a)); if (!to && s.a <= .01) { shown.delete(key); continue; }
      if (Math.abs(to - s.a) > .01) changing = true;
      if (!to && camSig !== lastCamSig) { v.set(s.n.x, s.n.y * ex + lift, s.n.z).project(cam); s.x = (v.x + 1) / 2 * w; s.y = (1 - v.y) / 2 * h; }
      write(s.n.name, s.n.kind, s.x, s.y, s.ang, s.a, k);
    }
    c.globalAlpha = 1;
    if (changing && !ticking) { ticking = true; requestAnimationFrame(() => { ticking = false; draw(); }); }
  }
  function write(t, f, x, y, ang, a, dpr = 1) {
    const sp = spriteOf(t, f, dpr);
    c.globalAlpha = a;
    if (ang) { c.save(); c.translate(x, y); c.rotate(ang); c.drawImage(sp.cv, -sp.lw / 2, -sp.lh / 2, sp.lw, sp.lh); c.restore(); }
    else c.drawImage(sp.cv, x - sp.lw / 2, y - sp.lh / 2, sp.lw, sp.lh);
  }
  const pick = (x, y) => { let best = null, d = 16; for (const [a, b, p] of hits) { const q = Math.hypot(a - x, b - y); if (q < d) { d = q; best = p; } } return best; };
  return { setNames, setPins, draw, pick, get count() { return [...shown.values()].filter(s => s.a > .5).length; } };
}
