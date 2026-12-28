// Soft changes on the model. Two kinds: buildings and trees grow out of the ground and sink back into it, and everything
// else (looks, painted layers, lines, views) dissolves from the old picture into the new one.
import * as THREE from 'three';

// Motion here shows what changed, so it runs also where the system asks for less of it. The Smooth motion switch on the
// View tab turns it all off.
export const motion = { still: false, always: false };   // always: fade even on a slow device (for the tests)
const calm = () => motion.still;

// ---------- dissolve ----------
// The present picture is kept on a flat canvas over the 3D view, the change is made under it, and the canvas fades out.
// It costs one picture, whatever changed. Turning the model hurries it along, so no old picture trails behind.
export function makeDissolve(el, renderer, picture) {
  let veil = null, busy = false, timer = 0, start = null, slow = 0;
  const end = () => { clearTimeout(timer); veil?.remove(); veil = start = null; };
  function dissolve(change, ms = 520) {
    // Taking the picture costs one more drawing. A device that needs long for that changes at once from then on.
    const t0 = performance.now(); if (busy || slow > 1 && !motion.always || calm() || document.hidden || !picture()) return change();
    busy = true;
    try {
      const from = renderer.domElement;
      if (!from.width || !from.height) return change();
      const next = document.createElement('canvas'), c = next.getContext('2d'), sky = getComputedStyle(el);
      if (!c) return change();
      next.className = 'veil'; next.width = from.width; next.height = from.height;
      next.style.width = `${from.clientWidth}px`; next.style.height = `${from.clientHeight}px`;   // its own size: the view may change size under it
      next.style.backgroundColor = sky.backgroundColor; next.style.backgroundImage = sky.backgroundImage;
      c.drawImage(from, 0, 0);
      if (veil) { c.globalAlpha = +getComputedStyle(veil).opacity; c.drawImage(veil, 0, 0, next.width, next.height); }   // a change in the middle of a change
      slow = performance.now() - t0 > 120 ? slow + 1 : 0;
      end(); veil = next; from.after(next);
      change();
      // The old picture stays whole until the new one has been drawn, however long that takes. Only then does it fade.
      const go = start = () => { if (veil !== next || start !== go) return; start = null; clearTimeout(timer); next.style.transition = `opacity ${ms}ms cubic-bezier(.4, 0, .3, 1)`; next.style.opacity = 0; timer = setTimeout(() => { if (veil === next) end(); }, ms + 80); };
      requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(go))); timer = setTimeout(go, 1500);
    } finally { busy = false; }
  }
  dissolve.hurry = () => { if (!veil) return; start = null; veil.style.transition = 'opacity 90ms linear'; veil.style.opacity = 0; clearTimeout(timer); timer = setTimeout(end, 110); };
  dissolve.end = end;
  return dissolve;
}

// ---------- rise and sink ----------
// One spring each for buildings and trees: 0 in the ground, 1 at full height, a little over 1 as it lands.
export function makeRise(wake) {
  const kinds = {}, uBase = { value: 1 }; let frame = 0, last = 0;
  for (const k of ['buildings', 'trees']) kinds[k] = { x: 1, v: 0, to: 1, u: { value: 1 }, done: null };
  function tick(now) {
    frame = 0; const dt = Math.min(.034, Math.max(0, now - last) / 1000); last = now; let on = false;
    for (const s of Object.values(kinds)) {
      if (s.x === s.to && !s.v) continue;
      const w = s.to ? 6.2 : 7.5, damp = s.to ? .66 : 1;
      for (let i = 0; i < 4; i++) { s.v += (-2 * damp * w * s.v - w * w * (s.x - s.to)) * dt / 4; s.x += s.v * dt / 4; }
      if (!s.to && s.x < .004 || Math.abs(s.x - s.to) < .0015 && Math.abs(s.v) < .02) { s.x = s.to; s.v = 0; const f = s.done; s.done = null; f?.(); } else on = true;
      s.u.value = Math.max(0, s.x);
    }
    wake(); if (on) go();
  }
  const go = () => { if (!frame) { last = performance.now(); frame = requestAnimationFrame(tick); } };
  return {
    base: uBase,
    // up: true or false. from: where to start, if not from where it is. done runs once it has settled.
    move(k, up, { from, done = null } = {}) { const s = kinds[k]; if (from !== undefined) { s.x = from; s.v = 0; } s.to = up ? 1 : 0; s.done = done; if (calm()) { s.x = s.to; s.v = 0; } s.u.value = s.x; if (s.x === s.to) { s.done = null; done?.(); wake(); } else go(); },
    set(k, x) { Object.assign(kinds[k], { x, v: 0, to: x ? 1 : 0, done: null }); kinds[k].u.value = x; },
    up: k => kinds[k].x > .004, whole: k => kinds[k].to === 1 && kinds[k].x > .97, level: k => Math.max(0, kinds[k].x), get moving() { return !!frame; },
    // Buildings: each corner knows the ground under its own building, so every one grows from its own foot.
    buildings(m) { patch(m, 'grow-b', 'attribute float foot; uniform float uGrow, uFoot;', 'float ft = foot * uFoot; transformed.y = ft + (transformed.y - ft) * uGrow - max(0.0, 1.0 - uGrow) * 3.0;', { uGrow: kinds.buildings.u, uFoot: uBase }); return m; },
    trees(m) { patch(m, 'grow-t', 'uniform float uGrow;', 'transformed *= uGrow;', { uGrow: kinds.trees.u }); return m; },
  };
}
function patch(m, key, head, body, uniforms) {
  const before = m.onBeforeCompile, name = m.customProgramCacheKey.bind(m), was = name();
  m.onBeforeCompile = (s, r) => { before?.call(m, s, r); Object.assign(s.uniforms, uniforms); s.vertexShader = head + '\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + body); };
  m.customProgramCacheKey = () => `${key}|${m.type}|${was.length}|${was.slice(0, 200)}`;
}
export const shadowOf = () => new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide });
