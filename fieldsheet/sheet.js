// Terraform field sheet: a second landing page, on the same data as the live one (landing/edmonton.bin, landing/detail.webp).
// One WebGL canvas moves between two places on the page: the model at the top, and the contour sheets further down.
// Shares contour-stack.js, sheet-material.js and landing/sheets-worker.js with the live page and the tool.
const $ = id => document.getElementById(id), at = f => new URL('../' + f, import.meta.url).href;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t;
const ease = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * t * (t * (6 * t - 15) + 10); };
const still = matchMedia('(prefers-reduced-motion: reduce)'), small = matchMedia('(max-width: 760px), (pointer: coarse)').matches;
const LOW = [38, 84, 62], MID = [122, 156, 84], HIGH = [214, 223, 160], WATER = [183, 212, 205];
const SLOPES = [['0 to 5°', '#dfe5cd', 5], ['5 to 15°', '#b9cc7c', 15], ['15 to 25°', '#efc65a', 25], ['25 to 35°', '#dd8a35', 35], ['35 to 45°', '#b93a2a', 45], ['Over 45°', '#661430', 99]];
const press = (g, b) => { for (const c of g.children) c.setAttribute('aria-pressed', c === b); };

// ---------- page ----------
const tabs = [...document.querySelectorAll('nav a')], parts = tabs.map(a => document.querySelector(a.hash === '#top' ? '#hero' : a.hash));
function onScroll() {
  document.querySelector('.top').classList.toggle('on', scrollY > innerHeight * .5);
  let k = 0; parts.forEach((s, i) => { if (s.getBoundingClientRect().top < innerHeight * .45) k = i; });
  tabs.forEach((a, i) => i === k ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current'));
}
addEventListener('scroll', onScroll, { passive: true }); onScroll();
try { const b = $('skipIntro'); b.checked = localStorage.getItem('tf.skipIntro') === '1'; b.onchange = () => { try { localStorage.setItem('tf.skipIntro', b.checked ? '1' : '0'); } catch {} }; } catch {}
$('slopekey').innerHTML = SLOPES.map(s => `<span><i style="background:${s[1]}"></i>${s[0]}</span>`).join('');

// ---------- data: the format is described in tools/landing-bake.py ----------
async function load() {
  const [buf, img] = await Promise.all([
    fetch(at('landing/edmonton.bin')).then(r => { if (!r.ok) throw new Error('data ' + r.status); return r.arrayBuffer(); }),
    new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('detail image')); i.src = at('landing/detail.webp'); })]);
  const two = new Uint8Array(buf, 0, 2), raw = two[0] === 0x1f && two[1] === 0x8b ? await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : buf;
  const n = new Uint32Array(raw, 0, 1)[0], H = JSON.parse(new TextDecoder().decode(new Uint8Array(raw, 4, n)));
  const sec = (k, T, len) => new T(raw, 4 + n + H.secs[k][0], len);
  const signed = (k, len, n = 2) => { const p = sec(k, Uint8Array, len * n), o = new Int32Array(len); for (let i = 0; i < len; i++) { let u = p[i] | p[i + len] << 8; if (n > 2) u |= p[i + 2 * len] << 16; o[i] = u & 1 ? -(u + 1) / 2 : u / 2; } return o; };
  const undo = (s, k) => { const o = new Float32Array(s.length); let a = 0; for (let i = 0; i < o.length; i++) { a += s[i]; o[i] = a * k; } return o; };
  const { nx, ny } = H, zi = signed('z', nx * ny), z = new Float32Array(nx * ny);
  for (let j = 0, k = 0; j < ny; j++) for (let i = 0; i < nx; i++, k++) { zi[k] += (i ? zi[k - 1] : 0) + (j ? zi[k - nx] : 0) - (i && j ? zi[k - nx - 1] : 0); z[k] = zi[k] / H.q; }
  const z30 = Float32Array.from(sec('z30', Int16Array, H.n30[0] * H.n30[1]), v => v / H.q);
  const b = { x: undo(signed('bx', H.verts), .1), y: undo(signed('by', H.verts), .1), z: undo(signed('bz', H.verts), .1) };
  const df = signed('bf', H.tris * 3, 3), f = new Uint32Array(df.length); for (let i = 0, a = 0; i < f.length; i++) f[i] = a += df[i];
  const t = { x: undo(signed('tx', H.trees), 2), z: undo(signed('tz', H.trees), 2), h: Float32Array.from(sec('th', Uint8Array, H.trees), v => v / 4) };
  const w = img.naturalWidth, h = img.naturalHeight / 3, c = document.createElement('canvas'); c.width = w; c.height = h * 3;
  const cx = c.getContext('2d', { willReadFrequently: true }); cx.drawImage(img, 0, 0);
  const px = cx.getImageData(0, 0, w, h * 3).data, N = w * h, tex = new Uint8Array(N * 4);
  for (let i = 0; i < N; i++) { tex[4 * i] = px[4 * i]; tex[4 * i + 1] = px[4 * (i + N)]; tex[4 * i + 2] = px[4 * (i + 2 * N)]; tex[4 * i + 3] = 255; }
  const grid = (g, gx, gy, s) => (x, y) => { const u = clamp((x - H.cell / 2) / s, 0, gx - 1.001), v = clamp((y - H.cell / 2) / s, 0, gy - 1.001), i = u | 0, j = v | 0, a = u - i, k = j * gx + i; return mix(mix(g[k], g[k + 1], a), mix(g[k + gx], g[k + gx + 1], a), v - j); };
  return { H, z, z30, b, f, t, tex, w, h, W: nx * H.cell, D: ny * H.cell, lidar: grid(z, nx, ny, H.cell), coarse: grid(z30, ...H.n30, H.s30 * H.cell) };
}

// ---------- section drawing: plan map, two ends, two surfaces. Works without WebGL ----------
const LINES = [['South bank', [1370, 1500], [2300, 2010]], ['North wall', [1840, 230], [2090, 740]], ['Legislature', [620, 1060], [905, 1690]]];
let line = null;                                                      // {a, b} in metres from the north-west corner; the 3D model draws the same line
const lineMoved = [];
function sections(S) {
  const { H, W, D, lidar, coarse, tex, w, h } = S, zmin = H.zmin - H.zb, zmax = H.zmax - H.zb;
  { // plan: relief colour, 2 m hillshade, 5 m contours
    const cv = $('planCanvas'), cx = cv.getContext('2d'), im = cx.createImageData(w, h), o = im.data, row = new Float32Array(w), old = new Float32Array(w); cv.width = w; cv.height = h;
    for (let j = 0, k = 0; j < h; j++) { for (let i = 0; i < w; i++) row[i] = lidar((i + .5) * W / w, (j + .5) * D / h) + H.zb;
      for (let i = 0; i < w; i++, k += 4) {
        const nx = tex[k] / 127.5 - 1, nz = tex[k + 1] / 127.5 - 1, ny = Math.sqrt(Math.max(.02, 1 - nx * nx - nz * nz)), q = tex[k + 2] / 255, l = Math.hypot(nx * 2, ny, nz * 2);
        const sh = clamp((-nx - nz + .7071 * ny) / l * 1.05 + .27, .25, 1.12), t = (row[i] - H.zb - zmin) / (zmax - zmin), e = Math.floor(row[i] / 5);
        const cut = q < .5 && ((i && Math.floor(row[i - 1] / 5) !== e) || (j && Math.floor(old[i] / 5) !== e)) ? .62 : 1;
        for (let c = 0; c < 3; c++) { const r = t < .5 ? mix(LOW[c], MID[c], t * 2) : mix(MID[c], HIGH[c], t * 2 - 1); o[k + c] = mix(r * sh, WATER[c], q) * cut; } o[k + 3] = 255;
      } old.set(row); }
    cx.putImageData(im, 0, 0);
  }
  const cut = $('cut'), eA = $('eA'), eB = $('eB'), at0 = { a: [...LINES[0][1]], b: [...LINES[0][2]] }; line = at0;
  let P = null, to = null, vel = [0, 0, 0, 0], raf = 0, hover = null;
  const steep = (s, d) => { const k = Math.max(1, Math.round(20 / d)); let m = 0; for (let i = k; i < s.length; i++) m = Math.max(m, Math.abs(s[i] - s[i - k]) / (k * d)); return Math.round(Math.atan(m) * 180 / Math.PI); };
  function draw() {
    const { a, b } = line, len = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(12, Math.round(len / 2)), step = len / n, L = [], C = []; let gap = 0, gi = 0;
    for (let i = 0; i <= n; i++) { const x = mix(a[0], b[0], i / n), y = mix(a[1], b[1], i / n); L.push(lidar(x, y) + H.zb); C.push(coarse(x, y) + H.zb); const g = Math.abs(L[i] - C[i]); if (g > gap) { gap = g; gi = i; } }
    for (const [el, p] of [[eA, a], [eB, b]]) { el.style.left = p[0] / W * 100 + '%'; el.style.top = p[1] / D * 100 + '%'; }
    const d = `M${a}L${b}`; $('planLine').setAttribute('d', d); $('planHalo').setAttribute('d', d);
    const w = cut.clientWidth, h = cut.clientHeight, l = 58, r = w - 26, t = 54, m = h - 44, lo = Math.floor((Math.min(...L, ...C) - 6) / 10) * 10, hi = Math.max(lo + 40, Math.ceil((Math.max(...L, ...C) + 3) / 10) * 10);
    const X = i => l + (r - l) * i / n, Y = e => m - (m - t) * (e - lo) / (hi - lo), path = s => s.map((e, i) => (i ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(e).toFixed(1)).join('');
    let g = ''; for (let e = lo; e <= hi; e += 10) g += `<path d="M${l} ${Y(e)}H${r}" stroke="#16382c" stroke-opacity="${e === lo ? 1 : .16}"/><text x="${l - 10}" y="${Y(e) + 5}" text-anchor="end">${e}</text>`;
    const ds = len > 700 ? 200 : len > 260 ? 100 : 50; for (let s = 0; s < len - ds * .35; s += ds) g += `<path d="M${X(s / step)} ${m}v7" stroke="#16382c"/><text x="${X(s / step)}" y="${m + 24}" text-anchor="middle">${s ? s + ' m' : '0'}</text>`;
    const gx = X(gi), right = gx > w * .72, near = Math.ceil(100 / ((r - l) / n)); let top = Y(L[gi]); for (let i = Math.max(0, gi - near); i <= Math.min(n, gi + near); i++) top = Math.min(top, Y(L[i]), Y(C[i])); top = Math.max(58, top - 12);
    g += `<path d="${path(L)}L${r} ${m}L${l} ${m}Z" fill="#c9d873" fill-opacity=".55"/><path d="${path(L)}${path([...C]).replace('M', 'L').split('L').slice(1).reverse().map(q => 'L' + q).join('')}Z" fill="#a5620c" fill-opacity=".28"/>`;
    g += `<path d="${path(C)}" fill="none" stroke="#a5620c" stroke-width="2.5" stroke-dasharray="8 6"/><path d="${path(L)}" fill="none" stroke="#16382c" stroke-width="3" stroke-linejoin="round"/>`;
    if (gap > .8) g += `<path d="M${gx} ${Y(L[gi])}V${Y(C[gi])}" stroke="#ad1f73" stroke-width="2.5"/><path d="M${gx} ${Math.min(Y(L[gi]), Y(C[gi])) - 4}V${top}" stroke="#16382c" stroke-opacity=".55"/><text class="lab" x="${gx + (right ? 4 : -4)}" y="${top - 6}" text-anchor="${right ? 'end' : gx < 180 ? 'start' : 'middle'}">${gap.toFixed(1)} m apart here</text>`;
    g += `<text class="AA" x="${l}" y="30">A</text><text class="AA" x="${r}" y="30" text-anchor="end">A′</text><g id="cur"></g>`;
    cut.setAttribute('viewBox', `0 0 ${w} ${h}`); cut.innerHTML = g;
    $('exag').textContent = `Heights drawn ${(((m - t) / (hi - lo)) / ((r - l) / len)).toFixed(1)} times`;
    P = { L, C, n, len, X, Y, l, r, m, t, steepL: steep(L, step), steepC: steep(C, step) };
    for (const f of lineMoved) f(); point(hover);
  }
  // The heading is the finding: it follows the line, a few times a second.
  let sayT = 0; const say = () => { if (sayT) return; sayT = setTimeout(() => { sayT = 0; const { steepL: a, steepC: b } = P; $('s-t').textContent = a - b >= 2 ? `The 30 m model reads ${b}° here. Lidar reads ${a}°.` : b - a >= 2 ? `Lidar reads ${a}° here. The 30 m model reads ${b}°.` : `Both surfaces read about ${a}° here.`; rest(); }, 180); };
  const rest = () => { if (hover === null) $('read').innerHTML = `Steepest 20 m stretch: <b>${P.steepL}°</b> in lidar, <b>${P.steepC}°</b> in the 30 m model.`; };
  function point(x) {
    const g = $('cur'); if (!g || !P) return; $('planDot').toggleAttribute('hidden', x === null); if (x === null) { g.innerHTML = ''; return rest(); }
    const u = clamp((x - P.l) / (P.r - P.l)), i = Math.round(u * P.n), px = P.X(i), dl = P.L[i] - P.C[i];
    g.innerHTML = `<path d="M${px} ${P.t - 14}V${P.m}" stroke="#ad1f73"/><circle cx="${px}" cy="${P.Y(P.C[i])}" r="5" fill="#edf0e4" stroke="#a5620c" stroke-width="2.5"/><circle cx="${px}" cy="${P.Y(P.L[i])}" r="6" fill="#ad1f73" stroke="#fff" stroke-width="2"/>`;
    $('planDot').setAttribute('cx', mix(line.a[0], line.b[0], u)); $('planDot').setAttribute('cy', mix(line.a[1], line.b[1], u));
    $('read').innerHTML = `At ${Math.round(u * P.len)} m: lidar <b>${P.L[i].toFixed(1)} m</b>, 30 m model <b>${P.C[i].toFixed(1)} m</b>, ${Math.abs(dl) < .05 ? 'no difference' : `lidar ${Math.abs(dl).toFixed(1)} m ${dl > 0 ? 'higher' : 'lower'}`}.`;
  }
  cut.addEventListener('pointermove', e => { hover = e.clientX - cut.getBoundingClientRect().left; point(hover); });
  for (const n of ['pointerleave', 'pointercancel']) cut.addEventListener(n, () => { hover = null; point(null); });
  // Both ends hang on springs, so a drag or a new line settles instead of snapping.
  let last = 0; const go = () => { if (!raf) { last = performance.now(); raf = requestAnimationFrame(tick); } };
  function tick(t) {
    const dt = Math.min(.034, (t - last) / 1000) / 4; last = t; const s = [...line.a, ...line.b]; let busy = false;
    for (let i = 0; i < 4; i++) { if (still.matches) s[i] = to[i]; else for (let k = 0; k < 4; k++) { vel[i] += (-2 * .62 * 17 * vel[i] - 289 * (s[i] - to[i])) * dt; s[i] += vel[i] * dt; } if (Math.abs(s[i] - to[i]) > .4 || Math.abs(vel[i]) > 3) busy = true; else { s[i] = to[i]; vel[i] = 0; } }
    line.a = [clamp(s[0], 0, W), clamp(s[1], 0, D)]; line.b = [clamp(s[2], 0, W), clamp(s[3], 0, D)]; draw(); raf = busy ? requestAnimationFrame(tick) : 0; say();
  }
  const aim = (k, x, y) => {                                          // k: 0 for A, 2 for A′. Never shorter than 120 m
    x = clamp(x, 30, W - 30); y = clamp(y, 30, D - 30); const o = 2 - k, dx = x - to[o], dy = y - to[o + 1], d = Math.hypot(dx, dy); if (d < 120) return;
    to[k] = x; to[k + 1] = y; press($('lines'), null); go(); };
  to = [...line.a, ...line.b];
  [eA, eB].forEach((el, i) => {
    let id = null; const k = i * 2;
    el.addEventListener('pointerdown', e => { id = e.pointerId; el.setPointerCapture(id); });
    el.addEventListener('pointermove', e => { if (e.pointerId !== id) return; const r = $('map').getBoundingClientRect(); aim(k, (e.clientX - r.left) / r.width * W, (e.clientY - r.top) / r.height * D); });
    for (const n of ['pointerup', 'pointercancel']) el.addEventListener(n, () => { id = null; });
    el.addEventListener('keydown', e => { const m = { ArrowLeft: [-20, 0], ArrowRight: [20, 0], ArrowUp: [0, -20], ArrowDown: [0, 20] }[e.key]; if (m) { e.preventDefault(); aim(k, to[k] + m[0], to[k + 1] + m[1]); } });
  });
  LINES.forEach(([name, a, b], i) => { const el = document.createElement('button'); el.type = 'button'; el.textContent = name; el.setAttribute('aria-pressed', !i); el.onclick = () => { to = [...a, ...b]; press($('lines'), el); go(); }; $('lines').append(el); });
  new ResizeObserver(draw).observe(cut); draw(); say();

  // ---------- margin line: the south bank turned on its side, from the top of the bank down to the river at the foot of the page ----------
  const rail = $('rail'), [, , r1] = LINES[0], hs = []; for (let i = 0; i <= 260; i++) hs.push(lidar(mix(r1[0], 1790, i / 260), mix(r1[1], 1730, i / 260)) + H.zb); hs.splice(0, hs.indexOf(Math.max(...hs)));
  let RH = 0; const N = hs.length - 1; const lo = Math.min(...hs), hi = Math.max(...hs), RX = e => 52 + 92 * (e - lo) / (hi - lo);
  function railDraw() {
    RH = $('body').offsetHeight; const pt = hs.map((e, i) => `${RX(e).toFixed(1)} ${(i / N * RH).toFixed(1)}`), d = 'M' + pt.join('L'); let ticks = '';
    for (let e = Math.floor(hi / 10) * 10; e > lo; e -= 10) { const i = hs.findIndex((v, k) => k && hs[k - 1] >= e && v < e); if (i > 0) ticks += `<path class="t" d="M${RX(e) + 8} ${i / N * RH}H164"/><text x="164" y="${i / N * RH - 6}" text-anchor="end">${e} m</text>`; }
    rail.innerHTML = `<path class="g" d="${d}"/>${ticks}<path class="d" id="rd" d="${d}" pathLength="1" stroke-dasharray="1 1"/><g id="rn"><circle r="7" fill="#ad1f73" stroke="#fff" stroke-width="2"/><text class="now" x="-14" y="5" text-anchor="end"></text></g>`;
    let L = 0; railLen = [0]; for (let i = 1; i <= N; i++) railLen.push(L += Math.hypot(RX(hs[i]) - RX(hs[i - 1]), RH / N)); railMove();
  }
  let railLen = [];
  function railMove() {
    if (!rail.clientWidth || !railLen.length) return; const y = clamp(innerHeight * .55 - $('body').getBoundingClientRect().top, 0, RH), f = y / RH * N, i = Math.min(259, f | 0), e = mix(hs[i], hs[i + 1], f - i);
    $('rd').setAttribute('stroke-dashoffset', 1 - mix(railLen[i], railLen[i + 1], f - i) / railLen[N]); $('rn').setAttribute('transform', `translate(${RX(e)} ${y})`); $('rn').lastChild.textContent = Math.round(e) + ' m'; $('rn').lastChild.setAttribute('y', y > RH - 20 ? -12 : 5);
  }
  addEventListener('scroll', railMove, { passive: true }); new ResizeObserver(railDraw).observe($('body')); railDraw();
}

// ---------- 3D ----------
function three3D(S, THREE, { contourSheets, stackHeights }, { sheetUniforms, sheetMaterial, MAX_SHEETS }) {
  const { H, z, b, f, t, tex, w, h, W, D, lidar } = S, { nx, ny, cell } = H, BASE = -22, VE = 2, SIZE = W;
  const canvas = document.createElement('canvas'); canvas.setAttribute('role', 'img');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, stencil: false, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = true;
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(), world = new THREE.Group(), stack = new THREE.Group(); world.scale.y = VE; scene.add(world, stack);
  const sun = new THREE.DirectionalLight('#fff6e2', 2.7), sky = new THREE.HemisphereLight('#eef5ee', '#9db0a0', 1.4), res = small ? 2048 : 4096; sun.position.set(-2600, 1900, -1700); sun.castShadow = true; sun.shadow.mapSize.set(res, res); sun.shadow.normalBias = 6; sun.shadow.bias = -.0004; sun.shadow.intensity = .62;
  const setSun = r => { Object.assign(sun.shadow.camera, { left: -r, right: r, top: r * .85, bottom: -r * .8, near: 300, far: 8000 }); sun.shadow.camera.updateProjectionMatrix(); }; setSun(1900); scene.add(sun, sky);
  const lin = c => { const k = new THREE.Color(Array.isArray(c) ? `rgb(${c})` : c); return `vec3(${[k.r, k.g, k.b].map(v => v.toFixed(4))})`; };
  const detail = new THREE.DataTexture(tex, w, h); detail.magFilter = THREE.LinearFilter; detail.minFilter = THREE.LinearMipmapLinearFilter; detail.generateMipmaps = true; detail.anisotropy = 8; detail.needsUpdate = true;
  const U = { detail: { value: detail }, size: { value: new THREE.Vector2(W, D) }, wash: { value: -.1 }, slope: { value: 0 }, grow: { value: 0 }, la: { value: new THREE.Vector2() }, lb: { value: new THREE.Vector2() } };
  const lift = (extra, body) => s => { Object.assign(s.uniforms, U); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float grow;' + extra).replace('#include <begin_vertex>', body); };

  // Ground: contours on bare paper first, then colour washes across it from the west.
  const gm = new THREE.MeshLambertMaterial(); gm.onBeforeCompile = s => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP=position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vP; uniform sampler2D detail; uniform vec2 size,la,lb; uniform float wash,slope; vec3 gN; float on;
      float lines(float e,float wide){float g=max(fwidth(e),1e-5);return (1.-smoothstep(wide*.5,wide,min(fract(e),1.-fract(e))/g))*(1.-smoothstep(.22,.5,g));}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec2 uv0=(vP.xz+size*.5)/size; vec3 gT=texture2D(detail,uv0).rgb; vec2 q=gT.rg*2.-1.; gN=vec3(q.x,sqrt(max(.02,1.-dot(q,q))),q.y); on=smoothstep(0.,.09,wash-uv0.x-.02*sin(uv0.y*17.));
        float t=clamp((vP.y-${(H.zmin - H.zb).toFixed(2)})/${(H.zmax - H.zmin).toFixed(2)},0.,1.), st=degrees(acos(clamp(gN.y,0.,1.)));
        vec3 rel=t<.5?mix(${lin(LOW)},${lin(MID)},t*2.):mix(${lin(MID)},${lin(HIGH)},t*2.-1.);
        vec3 slo=${SLOPES.map(s => (s[2] < 90 ? `st<${s[2]}.?` : '') + lin(s[1])).join(':')};
        vec3 c=mix(mix(rel,slo,slope),${lin(WATER)},gT.b);
        float e=vP.y+${H.zb.toFixed(3)}, ln=max(lines(e/5.,1.3)*.5,lines(e/25.,2.2)*.8)*(1.-gT.b*.9);
        c=mix(mix(${lin('#e4e9d8')},${lin('#d3e2dc')},gT.b),c,on); c=mix(c,${lin('#16382c')},ln*mix(1.,.55,on));
        vec2 ab=lb-la; float s=clamp(dot(vP.xz-la,ab)/dot(ab,ab),0.,1.), d=distance(vP.xz,la+ab*s), wd=max(5.,1.7*length(fwidth(vP.xz)));
        c=mix(mix(c,${lin('#edf0e4')},(1.-smoothstep(wd*1.6,wd*2.1,d))*.8),${lin('#ad1f73')},1.-smoothstep(wd*.8,wd*1.15,d)); diffuseColor.rgb=c;`)
      .replace('#include <normal_fragment_begin>', `vec3 wN=normalize(vec3(gN.x*${VE}.,gN.y,gN.z*${VE}.)); wN=normalize(mix(vec3(0.,1.,0.),wN,on)); vec3 normal=normalize((viewMatrix*vec4(wN,0.)).xyz); vec3 nonPerturbedNormal=normal;`);
  };
  const step = small ? 2 : 1, gx = Math.floor((nx - 1) / step) + 1, gy = Math.floor((ny - 1) / step) + 1, pos = new Float32Array(gx * gy * 3), idx = new Uint32Array((gx - 1) * (gy - 1) * 6);
  for (let j = 0, k = 0; j < gy; j++) for (let i = 0; i < gx; i++) { pos[k++] = i * cell * step + cell / 2 - W / 2; pos[k++] = z[j * step * nx + i * step]; pos[k++] = j * cell * step + cell / 2 - D / 2; }
  for (let j = 0, k = 0; j < gy - 1; j++) for (let i = 0; i < gx - 1; i++) { const a = j * gx + i, c = a + gx; idx[k++] = a; idx[k++] = c; idx[k++] = a + 1; idx[k++] = a + 1; idx[k++] = c; idx[k++] = c + 1; }
  const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); gg.setIndex(new THREE.BufferAttribute(idx, 1)); gg.computeVertexNormals();
  const ground = new THREE.Mesh(gg, gm); ground.castShadow = ground.receiveShadow = true;
  const run = [], q3 = (i, j) => { const k = 3 * (j * gx + i); return [pos[k], pos[k + 1], pos[k + 2]]; }, e = [];
  for (let i = 0; i < gx; i++) run.push(q3(i, 0)); for (let j = 1; j < gy; j++) run.push(q3(gx - 1, j)); for (let i = gx - 2; i >= 0; i--) run.push(q3(i, gy - 1)); for (let j = gy - 2; j >= 0; j--) run.push(q3(0, j));
  for (let i = 0; i + 1 < run.length; i++) { const a = run[i], c = run[i + 1]; e.push(...a, ...c, a[0], BASE, a[2], ...c, c[0], BASE, c[2], a[0], BASE, a[2]); }
  const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(e, 3)); wg.computeVertexNormals();
  world.add(ground, new THREE.Mesh(wg, new THREE.MeshLambertMaterial({ color: '#7d9484', side: THREE.DoubleSide })));

  const cover = new THREE.Group(); world.add(cover);
  const depth = (extra, body) => { const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); m.customProgramCacheKey = () => body; m.onBeforeCompile = lift(extra, body); return m; };
  {
    const p = new Float32Array(H.verts * 3), base = new Float32Array(H.verts); for (let i = 0; i < H.verts; i++) { p[3 * i] = b.x[i] - W / 2; p[3 * i + 1] = b.y[i]; p[3 * i + 2] = b.z[i] - D / 2; base[i] = lidar(b.x[i], b.z[i]) - 1.5; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('gy', new THREE.BufferAttribute(base, 1)); g.setIndex(new THREE.BufferAttribute(f, 1));
    const m = new THREE.MeshLambertMaterial({ color: '#f4f5ea', flatShading: true, side: THREE.DoubleSide }); m.onBeforeCompile = lift('attribute float gy;', `vec3 transformed=position; transformed.y=gy+(position.y-gy)*grow/${VE}.-(1.-grow)*3.;`);
    const mesh = new THREE.Mesh(g, m); mesh.castShadow = mesh.receiveShadow = true; mesh.customDepthMaterial = depth('attribute float gy;', `vec3 transformed=position; transformed.y=gy+(position.y-gy)/${VE}.;`); cover.add(mesh);
    const tg = new THREE.IcosahedronGeometry(1, small ? 0 : 1).translate(0, 1.05, 0), tm = new THREE.MeshLambertMaterial({ color: '#4d7a55', flatShading: true }); tm.onBeforeCompile = lift('', `vec3 transformed=position*grow; transformed.y/=${VE}.;`);
    const trees = new THREE.InstancedMesh(tg, tm, H.trees), M = new THREE.Matrix4(), c = new THREE.Color();
    for (let i = 0; i < H.trees; i++) { const x = t.x[i], y = t.z[i], hh = t.h[i], r = clamp(hh * .3, 1.8, 5), v = Math.sin(i * 12.9) * .5 + .5; M.makeScale(r, hh * .46, r); M.setPosition(x - W / 2, lidar(x, y), y - D / 2); trees.setMatrixAt(i, M); trees.setColorAt(i, c.setScalar(.8 + v * .45)); }
    trees.castShadow = trees.receiveShadow = true; trees.customDepthMaterial = depth('', `vec3 transformed=position; transformed.y/=${VE}.;`); cover.add(trees);
  }

  // ---------- sheets ----------
  const packs = {}; let pack = null, wantIv = 5, lost = false; const field = () => ({ z: Float32Array.from(z, v => v + H.zb), nx, ny, cell }), cells = small ? 240 : 360;
  const worker = new Worker(at('landing/sheets-worker.js'), { type: 'module' }); worker.postMessage({ g: field() });
  const ask = iv => lost ? setTimeout(() => made(iv, contourSheets(field(), { interval: iv, maxCells: cells, maxSheets: 40 }))) : worker.postMessage({ iv, maxCells: cells });
  worker.onmessage = ({ data }) => made(data.iv, data.c); worker.onerror = () => { if (!lost) { lost = true; ask(wantIv); } };
  const ramp = t => { const o = [0, 1, 2].map(c => t < .5 ? mix(LOW[c], MID[c], t * 2) : mix(MID[c], HIGH[c], t * 2 - 1)); return new THREE.Color(`rgb(${o.map(Math.round)})`); };
  function made(iv, c) {
    const root = new THREE.Group(), n = c.sheets.length, uni = sheetUniforms(THREE, c), ink = new THREE.LineBasicMaterial({ color: '#16382c', transparent: true, opacity: .6 }); uni.uCount.value = n; uni.uEx.value = 1;
    const list = c.sheets.map((s, k) => {
      const g = new THREE.Group(), geo = new THREE.BufferGeometry(), lg = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(s.pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(s.nor, 3)); lg.setAttribute('position', new THREE.BufferAttribute(s.lines, 3));
      const mat = sheetMaterial(THREE, uni, k); mat.color.copy(ramp(n > 1 ? k / (n - 1) : 0)); mat.opacity = 1; const mesh = new THREE.Mesh(geo, mat); mesh.castShadow = mesh.receiveShadow = true; const lines = new THREE.LineSegments(lg, ink); lines.position.y = .02; g.add(mesh, lines); root.add(g);
      return { g, box: s.box, slot: Math.min(MAX_SHEETS - 1, Math.round((s.level - c.first) / c.interval)) }; });
    const pitch = Math.min(.046, .46 / Math.max(1, n - 1)), thick = Math.min(.0105, pitch * .28);
    packs[iv] = { iv, root, list, n, uni, thick: SIZE * thick, gap: x => 2 * x * SIZE * (pitch - thick) }; stack.add(root); if (iv === wantIv) use(iv); else root.visible = false;
    const next = [5, 2, 10].find(v => !packs[v]); if (next) setTimeout(() => ask(next), 500);
  }
  function use(iv) { wantIv = iv; if (!packs[iv]) return ask(iv); pack = packs[iv]; for (const c of stack.children) c.visible = c === pack.root; $('ivNote').textContent = `${pack.n} sheets, from ${H.zmin.toFixed(0)} to ${H.zmax.toFixed(0)} m above sea level.`; if (P.x > .3) { P.x *= .7; } refit(); }

  // ---------- where the canvas is, and what fits there ----------
  const A = $('slotA'), B = $('slotB'); let slot = A, cw = 1, ch = 1, view = {}, dirty = true, pxr = Math.min(devicePixelRatio, small ? 1.5 : 1.75);
  A.append(canvas);
  const box = (x0, z0, x1, z1, y) => [[x0, y, z0], [x1, y, z0], [x0, y, z1], [x1, y, z1]], fc = new THREE.PerspectiveCamera(), fv = new THREE.Vector3();
  const stand = (c, t, a, e, d) => { c.position.set(t[0] + Math.sin(a) * Math.cos(e) * d, t[1] + Math.sin(e) * d, t[2] + Math.cos(a) * Math.cos(e) * d); c.lookAt(...t); };
  function fit(pts, to, a, e, fov, [l, t, r, b]) {
    let half = SIZE, x0, x1, y0, y1; const X0 = 2 * l / cw - 1, X1 = 2 * r / cw - 1, Y1 = 1 - 2 * t / ch, Y0 = 1 - 2 * b / ch; Object.assign(fc, { fov, aspect: cw / ch, near: 1, far: 1e7 }); fc.updateProjectionMatrix();
    for (let i = 0; i < 6; i++) { stand(fc, to, a, e, half / Math.tan(fov * Math.PI / 360)); fc.updateMatrixWorld(); x0 = y0 = 9; x1 = y1 = -9; for (const q of pts) { fv.set(...q).project(fc); x0 = Math.min(x0, fv.x); x1 = Math.max(x1, fv.x); y0 = Math.min(y0, fv.y); y1 = Math.max(y1, fv.y); } if (i < 5) half *= Math.max((x1 - x0) / (X1 - X0), (y1 - y0) / (Y1 - Y0)); }
    return { a, e, half, fov, at: to, ox: (X0 + X1 - x0 - x1) / 2, oy: (Y0 + Y1 - y0 - y1) / 2 };
  }
  const slab = [...box(-W / 2, -D / 2, W / 2, D / 2, BASE * VE), ...box(-W / 2, -D / 2, W / 2, D / 2, 124)], flat = box(-W / 2, -D / 2, W / 2, D / 2, 0);
  function refit() {
    cw = slot.clientWidth || 1; ch = slot.clientHeight || 1; const wide = cw > 1000, pad = wide ? cw * .035 : 14, hb = $('head').offsetTop + $('head').offsetHeight, bt = $('base').offsetTop, tall = $('head').firstElementChild.offsetHeight;
    const room = [pad, wide ? $('head').offsetTop + tall * .78 : hb + 12, cw - pad, wide ? ch - 40 : bt - 12];
    view = { low: fit(slab, [0, 40, 0], small ? -.3 : -.36, wide ? .4 : .62, 26, room), plan: fit(flat, [0, 0, 0], 0, 1.569, 8, [pad, 84, cw - pad, bt - 20]) };
    if (pack) { const { top } = stackHeights(pack.n, 1, pack.thick, pack.gap(.66)), up = [...flat]; pack.list.forEach((s, k) => up.push(...box(...s.box, top[k]))); const lt = document.querySelector('.lt'), rail = cw - $('uses').offsetWidth; view.stack = fit(up, [0, up.at(-1)[1] * .4, 0], .42, .56, 26, cw > 860 ? [lt.offsetLeft + lt.offsetWidth - 40, 60, cw - rail - 96, ch - 50] : [10, lt.offsetTop + lt.offsetHeight + 10, cw - 58, ch - 16]); }
    { const v = room, i = $('poster'); i.style.cssText += `;left:${v[0]}px;top:${v[1]}px;width:${v[2] - v[0]}px;height:${v[3] - v[1]}px`; }
    renderer.setPixelRatio(pxr); renderer.setSize(cw, ch, false); dirty = true;
  }
  const ro = new ResizeObserver(refit); for (const el of [A, B, $('head')]) ro.observe(el); document.fonts?.ready.then(refit);

  // ---------- motion ----------
  const spring = (s, to, w, damp, dt, tiny = 5e-4) => { if (Math.abs(s.x - to) < tiny && Math.abs(s.v) < tiny * 10) { s.x = to; s.v = 0; return false; } if (still.matches) { s.x = to; s.v = 0; return true; } for (let n = 0; n < 4; n++) { s.v += (-2 * damp * w * s.v - w * w * (s.x - to)) * dt / 4; s.x += s.v * dt / 4; } return true; };
  const T = { x: 0, v: 0 }, G = { x: 0, v: 0 }, P = { x: 0, v: 0 }, YAW = { x: 0, v: 0 }, YAW2 = { x: 0, v: 0 }, SL = { x: 0, v: 0 }; let hold = false, yaw = [0, 0], pull = 0, city = true, slope = 0, born = 0, seen = false, last = 0, slow = 0, lit = '';
  const setPull = v => { pull = v; $('pull').value = v * 100; const o = v > .04; $('explode').setAttribute('aria-pressed', o); $('explode').textContent = o ? 'Put back' : 'Explode'; dirty = true; };
  $('explode').onclick = () => setPull(pull > .04 ? 0 : .65); $('pull').oninput = e => { const v = e.target.value / 100; setPull(v); };
  for (const x of $('ivs').children) x.onclick = () => { press($('ivs'), x); use(+x.dataset.iv); };
  for (const x of $('looks').children) x.onclick = () => { press($('looks'), x); slope = +x.dataset.look; $('slopekey').hidden = !slope; dirty = true; };
  $('city').onclick = e => { city = !city; e.currentTarget.setAttribute('aria-pressed', city); dirty = true; };
  { let id = null, x = 0; canvas.addEventListener('pointerdown', e => { if (e.button) return; id = e.pointerId; x = e.clientX; canvas.setPointerCapture(id); }); canvas.addEventListener('pointermove', e => { if (e.pointerId !== id) return; yaw[slot === A ? 0 : 1] -= (e.clientX - x) * .005; x = e.clientX; dirty = true; }); for (const n of ['pointerup', 'pointercancel']) canvas.addEventListener(n, () => { id = null; }); }
  lineMoved.push(() => { U.la.value.set(line.a[0] - W / 2, line.a[1] - D / 2); U.lb.value.set(line.b[0] - W / 2, line.b[1] - D / 2); dirty = true; }); lineMoved.at(-1)();
  canvas.addEventListener('webglcontextrestored', () => { renderer.shadowMap.needsUpdate = true; dirty = true; });
  addEventListener('scroll', () => { dirty = true; }, { passive: true });
  const marks = [[$('mA'), 'a'], [$('mB'), 'b']], hero = $('hero');
  function frame(now) {
    requestAnimationFrame(frame); const real = now - last, dt = Math.min(.034, Math.max(0, real / 1000)); last = now; if (document.hidden || hold) return;
    const rb = B.getBoundingClientRect(), inB = rb.top < innerHeight && rb.bottom > 0, inA = hero.getBoundingClientRect().bottom > 0; if (!inA && !inB) return;
    const want = inA ? A : B; if (want !== slot) { slot = want; slot.append(canvas); refit(); }
    let busy = false; const p = still.matches ? (scrollY > innerHeight * .4 ? 1 : 0) : clamp(-hero.getBoundingClientRect().top / Math.max(1, hero.offsetHeight - innerHeight));
    if (slot === A) {
      if (born < 1) { born = still.matches ? 1 : Math.min(1, born + dt / 2.1); busy = true; } U.wash.value = mix(-.1, 1.2, ease(0, 1, born));
      busy = spring(T, p, 9, 1, dt) || busy; busy = spring(G, city && born > .62 && p < .55 ? 1 : 0, 6, city ? .62 : 1, dt) || busy; busy = spring(YAW, yaw[0], 10, 1, dt) || busy; busy = spring(SL, slope, 8, 1, dt) || busy;
    } else {
      if (!seen && pack && rb.top < innerHeight * .45) { seen = true; setPull(.65); }                     // opens once, by itself
      busy = spring(P, pull, 6, pull > .04 ? .6 : .9, dt) || busy; busy = spring(YAW2, yaw[1], 10, 1, dt) || busy;
    }
    if (!busy && !dirty) { slow = 0; return; } dirty = false;
    slow = busy && real > 24 && real < 200 ? slow + 1 : Math.max(0, slow - .5); if (slow > 24 && pxr > 1) { pxr = Math.max(1, pxr * .8); slow = 0; refit(); dirty = false; }
    draw();
  }
  function draw() {
    const inHero = slot === A; world.visible = inHero; stack.visible = !inHero && !!pack; let c, yw;
    if (inHero) {
      const k = ease(.05, .85, T.x), a = view.low, q = view.plan; c = { a: mix(a.a, q.a, k), e: mix(a.e, q.e, k), half: a.half * (q.half / a.half) ** k, fov: mix(a.fov, q.fov, k), at: a.at.map((v, i) => mix(v, q.at[i], k)), ox: mix(a.ox, q.ox, k), oy: mix(a.oy, q.oy, k) }; yw = YAW.x * (1 - k);
      U.grow.value = Math.max(0, G.x); U.slope.value = clamp(SL.x); cover.visible = G.x > .004; sun.shadow.intensity = .62 * clamp(G.x, 0, 1);
      $('head').style.opacity = 1 - ease(.12, .5, T.x); $('head').style.transform = `translateY(${-T.x * 60}px)`; $('head').inert = T.x > .5;
      if (lit !== 'hero') { lit = 'hero'; setSun(1900); const g = U.grow.value; cover.visible = true; renderer.shadowMap.needsUpdate = true; U.grow.value = g; }
    } else {
      if (!pack || !view.stack) { renderer.clear(); return; } c = view.stack; yw = YAW2.x; const open = ease(0, .4, P.x), up = SIZE * 2e-4, { top, th } = stackHeights(pack.n, clamp(P.x / .6, 0, 1.12), pack.thick, pack.gap(Math.max(.4, P.x * .68)));
      pack.uni.uApart.value = open; pack.list.forEach((s, k) => { const y = top[k] + k * up, hh = Math.max(up * .5, th[k]); s.g.scale.y = hh; s.g.position.y = y - hh + 2; pack.uni.uTops.value[s.slot] = y; });
      if (lit !== 'stack') { lit = 'stack'; setSun(2500); } sun.shadow.intensity = .7; renderer.shadowMap.needsUpdate = true;
    }
    const d = c.half / Math.tan(c.fov * Math.PI / 360), a = c.a + yw; Object.assign(cam, { fov: c.fov, aspect: cw / ch, near: Math.max(5, d - 5000), far: d + 6000 }); cam.setViewOffset(cw, ch, -c.ox * cw / 2, c.oy * ch / 2, cw, ch); stand(cam, c.at, a, c.e, d); renderer.render(scene, cam);
    for (const [el, k] of marks) { el.hidden = !inHero; if (inHero) { const [x, y] = line[k]; fv.set(x - W / 2, lidar(x, y) * VE + 12, y - D / 2).project(cam); el.style.transform = `translate(${((fv.x + 1) / 2 * cw).toFixed(1)}px,${((1 - fv.y) / 2 * ch).toFixed(1)}px) translate(-50%,-115%)`; el.style.opacity = ease(.3, .6, born); } }
    canvas.setAttribute('aria-label', inHero ? '3D terrain model of the Edmonton river valley, made from public lidar' : 'Contour sheets of the Edmonton river valley');
  }
  refit();
  renderer.compileAsync(scene, cam).catch(() => {}).then(() => { draw(); $('poster').style.opacity = 0; last = performance.now(); requestAnimationFrame(frame); setTimeout(() => ask(5), 1800); });
  window.sheet = { set(o) { hold = !!o.hold; if ('born' in o) born = o.born; if ('grow' in o) G.x = o.grow; if ('wash' in o) U.wash.value = o.wash; if (o.line === false) U.lb.value.copy(U.la.value.set(1e5, 1e5)).addScalar(9); draw(); }, get pack() { return pack; } };   // for tests and the poster
}

load().then(async S => {
  sections(S);
  const [T, cs, sm] = await Promise.all([import('three'), import('../contour-stack.js'), import('../sheet-material.js')]); three3D(S, T, cs, sm);
}).catch(e => { console.error(e); $('state').textContent = line ? 'The 3D model could not load on this device. The section below still works.' : 'The model could not load. Terraform itself is one click away.'; });
