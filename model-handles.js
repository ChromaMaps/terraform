// Handles that sit on the model: the sun on its track, the vertical scale on the front corner, Pull apart on the right
// corner, and the cut between two surveys. They follow the model after every
// picture. The viewer owns all the settings; this file only places the handles and reports what the person did.
import * as THREE from 'three';
import { $ } from './app-shared.js?v=5.47.0';

const SUN = '<svg width="40" height="40" viewBox="0 0 40 40" aria-hidden="true"><path d="M20 3v4M20 33v4M3 20h4M33 20h4M8 8l2.8 2.8M29.2 29.2 32 32M32 8l-2.8 2.8M10.8 29.2 8 32"/><circle cx="20" cy="20" r="8.5"/></svg>';
const FROM = ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest'];
export const sayLight = ({ az, alt }) => `From the ${FROM[Math.round(az / 45) % 8]}, ${Math.round(alt)} degrees up`;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), rad = Math.PI / 180;

export function bindHandles(el, { state, light, setLight, setScale, pull, setKind, setSplit }) {
  const make = (tag, cls, html = '') => { const o = document.createElement(tag); o.className = cls; o.innerHTML = html; o.hidden = true; if (tag === 'button') o.type = 'button'; el.append(o); return o; };
  const over = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); over.setAttribute('class', 'over'); el.append(over);
  const sun = make('button', 'sunpuck', SUN), cut = make('button', 'cut', '<i></i>');
  const kind = make('div', 'seg kind', '<button type="button" data-kind="contours">Contours</button><button type="button" data-kind="layers">Map layers</button>');
  const pop = make('div', 'card sunpop', '<b></b><input type="range" min="5" max="85" step="1" aria-label="Height of the light, in degrees">');
  sun.setAttribute('aria-label', 'Light. Drag it round the model, or use the arrow keys.');
  cut.setAttribute('aria-label', 'Move the cut. Drag it, or use the arrow keys.');
  kind.setAttribute('role', 'group'); kind.setAttribute('aria-label', 'Pull apart into');
  const v = new THREE.Vector3(); let w = 1, h = 1, popped = false, drawn = '', seen = 1, seenSun = 1, seenCmp = false;
  const others = [cut, kind];
  // The handles belong to the whole model. Zoomed in to look at the ground, the dotted sun track and puck fade out
  // immediately past the full-block overview so they never cut across close-up views; zooming out brings them back.
  function fade(S) {
    const { M, cam, view, compareOn } = S, span = Math.max(M.m.width, M.m.depth), room = Math.max(80, w - S.inset) / h;
    const half = cam.isOrthographicCamera ? cam.top / cam.zoom : cam.position.distanceTo(S.target) * Math.tan(cam.fov * rad / 2);
    const home = view === 'persp' ? .69 / Math.max(1, 1.3 / room) : (view === 'plan' ? .76 : .57) / Math.max(1, 1.1 / room);
    const zoom = span / (2 * half) / home;
    const ts = clamp((zoom - 0.96) / 0.22, 0, 1);
    const os = S.stacked ? 1 : Math.round((1 - ts * ts * (3 - 2 * ts)) * 50) / 50;
    const t = clamp((zoom - 1.15) / 0.45, 0, 1);
    const o = S.stacked ? 1 : Math.round((1 - t * t * (3 - 2 * t)) * 50) / 50;
    if (o === seen && os === seenSun && compareOn === seenCmp) return;
    seen = o; seenSun = os; seenCmp = compareOn;
    sun.style.opacity = os; sun.classList.toggle('far', os < .35);
    over.style.opacity = compareOn ? 1 : os;
    over.style.visibility = (!compareOn && os <= 0.02) ? 'hidden' : '';
    over.classList.toggle('far', !compareOn && os < .35);
    for (const n of others) { n.style.opacity = o; n.classList.toggle('far', o < .35); }
    if (os < .35) popped = false;
  }
  const P = (cam, x, y, z) => { v.set(x, y, z).project(cam); return [(v.x + 1) / 2 * w, (1 - v.y) / 2 * h, v.z]; };
  const put = (o, x, y) => { o.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`; };
  // Handles belong to a corner or a side of the block. When the view turns past it, they glide to the next one.
  let last = 0, dt = 16, glides = false, frontAt = -1;
  const glide = (o, x, y, spot) => {
    const g = o.glide ??= { spot, x, y, ox: 0, oy: 0 }; if (g.spot !== spot) { g.ox = g.x - x; g.oy = g.y - y; g.spot = spot; }
    const k = Math.exp(-dt / 95); g.ox *= k; g.oy *= k; if (Math.hypot(g.ox, g.oy) < .5) g.ox = g.oy = 0; else glides = true;
    g.x = x + g.ox; g.y = y + g.oy; put(o, g.x, g.y);
  };
  const show = (o, yes) => { if (!yes) o.glide = null; if (o.hidden === yes) o.hidden = !yes; };
  const text = (o, t) => { if (o.textContent !== t) o.textContent = t; };

  // The sun's track runs round the block, a little outside it. az is a compass bearing.
  function track(M, az) {
    const a = az * rad, x = Math.sin(a), z = -Math.cos(a), W = M.m.width / 2, D = M.m.depth / 2, gap = Math.max(W, D) * .3;
    const t = M.g.frame.shape === 'circle' ? W + gap : Math.min((W + gap) / Math.max(1e-6, Math.abs(x)), (D + gap) / Math.max(1e-6, Math.abs(z)));
    return [x * t, z * t];
  }
  const rise = (M, alt) => Math.max(M.m.width, M.m.depth) * .2 * alt / 90;
  function corners(M, yaw) {
    const W = M.m.width / 2, D = M.m.depth / 2;
    if (M.g.frame.shape === 'circle') return [0, 90, 180, 270].map(t => [Math.sin(yaw + t * rad) * W, Math.cos(yaw + t * rad) * W]);
    return [[W, D], [-W, D], [W, -D], [-W, -D]];
  }
  // Does the model stand between a point and the eye? Walks from the point to the eye over the real ground, so a mountain
  // hides what is behind it from any angle.
  function hides({ M, cam, ex, groundAt }) {
    const W = M.m.width / 2, D = M.m.depth / 2, tall = M.m.relief * ex + 1, far = 4 * Math.max(W, D), eye = cam.getWorldDirection(new THREE.Vector3()).negate(), C = cam.position;
    return (x, y, z) => {
      let dx = eye.x, dy = eye.y, dz = eye.z, most = far; if (!cam.isOrthographicCamera) { dx = C.x - x; dy = C.y - y; dz = C.z - z; most = Math.hypot(dx, dy, dz) || 1; dx /= most; dy /= most; dz /= most; }
      let a = 0, b = most; for (const [p, d, half] of [[x, dx, W], [z, dz, D]]) { if (Math.abs(d) < 1e-9) { if (Math.abs(p) > half) return false; continue; } const s = (-half - p) / d, t = (half - p) / d; a = Math.max(a, Math.min(s, t)); b = Math.min(b, Math.max(s, t)); }
      if (dy > 1e-9) b = Math.min(b, (tall - y) / dy); if (a >= b) return false;
      for (let i = 0; i <= 40; i++) { const t = a + (b - a) * (i + .5) / 41; if (y + dy * t < groundAt(x + dx * t, z + dz * t) * ex) return true; }
      return false;
    };
  }
  // Called after every picture.
  function follow() {
    const S = state(), { M, cam, ex, view, compareOn, stacked, sectionOn } = S, ready = !!M && !M.preview, phone = innerWidth <= 760;
    w = el.clientWidth; h = el.clientHeight; if (!w || !h) return false;
    const t0 = performance.now(); dt = Math.min(50, t0 - last); last = t0; glides = false;
    const plan = view === 'plan', L = light(), free = ready && !compareOn && !stacked;
    show(sun, free && !plan && !(phone && sectionOn)); show(cut, ready && compareOn);
    show(kind, ready && stacked); show(pop, popped && !sun.hidden);
    let s = '';
    if (ready) {
      fade(S);
      const yaw = Math.atan2(cam.position.x - S.target.x, cam.position.z - S.target.z), base = M.m.base * ex, left = S.inset, keep = x => clamp(x, left + 44, w - 48);
      const spots = corners(M, plan ? 0 : yaw).map(([x, z]) => ({ x, z, p: P(cam, x, base, z) })), low = spots.reduce((a, b) => b.p[1] > a.p[1] + .5 ? b : a), held = spots[frontAt], front = held && held.p[1] > low.p[1] - 10 ? held : low; frontAt = spots.indexOf(front);
      if (stacked) {
        put(kind, clamp((left + w) / 2 - 110, left + 8, w - 228), phone ? 62 : 20);
        for (const b of kind.children) { const on = b.dataset.kind === S.kind; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }
      }
      const behind = hides(S);
      if (M.grid?.visible) for (const o of M.grid.children) if (o.isCSS2DObject) { const c = !stacked && behind(o.position.x, base, o.position.z) ? '0' : ''; if (o.element.style.opacity !== c) o.element.style.opacity = c; }   // distances on the far side
      if (!sun.hidden) {
        let path = '', pen = false;
        for (let i = 0; i <= 120; i++) { const [x, z] = track(M, i * 3), p = P(cam, x, base, z), gone = p[2] > 1 || behind(x, base, z); if (!gone) path += (pen ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1); pen = !gone; }
        const [x, z] = track(M, L.az), foot = P(cam, x, base, z), t = P(cam, x, base + rise(M, L.alt), z), sx = clamp(t[0], left + 28, w - 28), sy = clamp(t[1], 28, h - 28);
        s = `<path class="track" d="${path}"/>${Math.abs(sx - t[0]) + Math.abs(sy - t[1]) < 2 ? `<path class="stem" d="M${foot[0].toFixed(1)} ${foot[1].toFixed(1)}L${t[0].toFixed(1)} ${t[1].toFixed(1)}"/>` : ''}`;
        // it goes once the model covers its stem up to the middle, unless it is being used
        const gone = !popped && document.activeElement !== sun && behind(x, base + rise(M, L.alt) * .5, z), lost = gone || seenSun < .35; sun.style.opacity = gone ? 0 : seenSun; if (sun.classList.contains('far') !== lost) sun.classList.toggle('far', lost); if (gone) s = `<path class="track" d="${path}"/>`;
        put(sun, sx, sy); if (!pop.hidden) { put(pop, sx + 270 > w ? sx - 270 : sx + 34, clamp(sy - 40, 12, h - 110)); text(pop.firstChild, sayLight(L)); const r = pop.lastChild; if (document.activeElement !== r) r.value = L.alt; }
      }
      if (!cut.hidden) {
        const x = (S.split - .5) * M.m.width, z = (Math.cos(yaw) >= 0 ? 1 : -1) * M.m.depth / 2 * (M.g.frame.shape === 'circle' ? Math.sqrt(Math.max(0, 1 - (2 * S.split - 1) ** 2)) : 1), a = P(cam, x, base, z), b = P(cam, x, base, -z), top = M.m.relief * ex * 1.2;
        const c = plan ? a : P(cam, x, top, z), d = plan ? b : P(cam, x, top, -z);
        s = `<path class="cutline" d="M${a[0]} ${a[1]}L${c[0]} ${c[1]}L${d[0]} ${d[1]}L${b[0]} ${b[1]}"/>`; put(cut, a[0], a[1]);
      }
    }
    if (s !== drawn) { drawn = s; over.innerHTML = s; }
    return glides;
  }

  // One drag for all of them. Moving less than 4 px is a press.
  function grip(o, { start = () => {}, move, press }) {
    let id = null, from = null, moved = false;
    o.addEventListener('pointerdown', e => { if (e.button) return; id = e.pointerId; o.setPointerCapture(id); from = [e.clientX, e.clientY]; moved = false; start(); e.stopPropagation(); e.preventDefault(); o.focus({ preventScroll: true }); });
    o.addEventListener('pointermove', e => { if (e.pointerId !== id) return; const dx = e.clientX - from[0], dy = e.clientY - from[1]; if (!moved && Math.hypot(dx, dy) < 4) return; moved = true; const r = el.getBoundingClientRect(); move(e.clientX - r.left, e.clientY - r.top, dx, dy); });
    o.addEventListener('pointerup', e => { if (e.pointerId !== id) return; id = null; if (!moved) press?.(); });
    o.addEventListener('pointercancel', () => { id = null; });
  }
  const nearest = (n, at, x, y) => { let best = 1e9, k = 0; for (let i = 0; i < n; i++) { const p = at(i), d = Math.hypot(p[0] - x, p[1] - y); if (d < best) { best = d; k = i; } } return k; };
  grip(sun, { start: () => { popped = true; follow(); }, move: (x, y) => { const { M, cam, ex } = state(), L = light(), up = M.m.base * ex + rise(M, L.alt); setLight({ az: nearest(180, i => { const [a, b] = track(M, i * 2); return P(cam, a, up, b); }, x, y) * 2 }); } });
  grip(cut, { move: (x, y) => { const { M, cam, ex } = state(), z = (cam.position.z >= state().target.z ? 1 : -1) * M.m.depth / 2; setSplit(clamp(nearest(201, i => [P(cam, (i / 200 - .5) * M.m.width, M.m.base * ex, z)[0], y], x, y) / 200, .02, .98)); } });
  kind.onclick = e => { const k = e.target.closest('[data-kind]')?.dataset.kind; if (k) setKind(k); };
  pop.lastChild.oninput = () => setLight({ alt: +pop.lastChild.value });
  addEventListener('pointerdown', e => { if (popped && !e.target.closest('.sunpuck,.sunpop')) { popped = false; follow(); } }, true);
  el.addEventListener('keydown', e => {
    const x = { ArrowLeft: -1, ArrowRight: 1 }[e.key] || 0, y = { ArrowUp: 1, ArrowDown: -1 }[e.key] || 0; if (!x && !y) return;
    if (e.target === sun) { const L = light(); popped = true; setLight({ az: (L.az + x * 10 + 360) % 360, alt: clamp(L.alt + y * 5, 5, 85) }); }
    else if (e.target === cut) setSplit(clamp(state().split + (x + y) * .02, .02, .98));
    else return;
    e.preventDefault();
  });
  return { follow };
}

// The dial in the Light tab: the same light as the handle, seen from above. The rim is low, the middle is overhead.
export function bindDial(svg, { light, setLight }) {
  const R = 52, C = 66;
  const draw = () => {
    const L = light(), a = L.az * rad, q = R * (1 - (L.alt - 5) / 85), x = C + Math.sin(a) * q, y = C - Math.cos(a) * q, len = 10 + 26 * (1 - L.alt / 90);
    svg.setAttribute('aria-valuetext', sayLight(L)); svg.setAttribute('aria-valuenow', Math.round(L.az));
    svg.innerHTML = `<circle class="rim" cx="66" cy="66" r="${R}"/><circle class="ring" cx="66" cy="66" r="${R / 2}"/><path class="cast" d="M66 66L${C - Math.sin(a) * len} ${C + Math.cos(a) * len}"/><rect x="59" y="59" width="14" height="14"/>`
      + [['N', 66, 10], ['E', 126, 70], ['S', 66, 131], ['W', 6, 70]].map(([t, u, w]) => `<text x="${u}" y="${w}" text-anchor="middle">${t}</text>`).join('') + `<g transform="translate(${x - 15} ${y - 15}) scale(.75)">${SUN}</g>`;
  };
  let id = null;
  const turn = e => { const b = svg.getBoundingClientRect(), x = e.clientX - b.left - b.width / 2, y = e.clientY - b.top - b.height / 2, r = Math.min(1, Math.hypot(x, y) / (R / 132 * b.width)); setLight({ az: Math.round((Math.atan2(x, -y) / rad + 360) % 360), alt: Math.round(5 + 85 * (1 - r)) }); };
  svg.addEventListener('pointerdown', e => { if (e.button) return; id = e.pointerId; svg.setPointerCapture(id); turn(e); });
  svg.addEventListener('pointermove', e => { if (e.pointerId === id) turn(e); });
  for (const n of ['pointerup', 'pointercancel']) svg.addEventListener(n, () => { id = null; });
  svg.addEventListener('keydown', e => { const x = { ArrowLeft: -10, ArrowRight: 10 }[e.key] || 0, y = { ArrowUp: 5, ArrowDown: -5 }[e.key] || 0; if (!x && !y) return; e.preventDefault(); const L = light(); setLight({ az: (L.az + x + 360) % 360, alt: clamp(L.alt + y, 5, 85) }); });
  return draw;
}
