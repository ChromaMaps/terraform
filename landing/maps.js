// New landing page: one valley, and the tool's own maps of it. Scroll drives one 3D stage.
// Data: edmonton.bin and detail.webp as on the first landing page. maps.webp holds four grey pictures, one under the other:
// flood chance (0 to 100%), ground movement (128 = still, 20 steps = 1 mm a year), soils (0, 128, 255) and where steep
// ground (15 deg) and flood chance (20%) meet. All four were read from the tool for this same site.
const V = new URL(import.meta.url).search, here = f => new URL(f + V, import.meta.url).href;
const $ = id => document.getElementById(id), clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t;
const ease = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * t * (t * (6 * t - 15) + 10); };
const still = matchMedia('(prefers-reduced-motion: reduce)'), small = matchMedia('(max-width: 760px), (pointer: coarse)').matches;
const track = $('track'), stage = $('stage'), canvas = $('gl'), LAST = 6, VE = 2, BASE = -16;

// ---------- the page: works before, and without, the 3D ----------
let p = 0, dirty = true, step = -1;
const screenful = () => (track.offsetHeight - stage.offsetHeight) / LAST, top = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--top')) || 64;
const says = [...document.querySelectorAll('[data-step]')], jumps = [...document.querySelectorAll('[data-go]')];
function onScroll() {
  p = clamp((top - track.getBoundingClientRect().top) / screenful(), 0, LAST); dirty = true;
  const now = Math.round(p); if (now === step) return; step = now;
  for (const s of says) { const on = +s.dataset.step === now; s.classList.toggle('on', on); s.inert = !on; }
  for (const b of jumps) { const on = +b.dataset.go === now; b.setAttribute('aria-current', on); if (on && innerWidth < 761) $('steps').scrollTo({ left: b.offsetLeft - 40, behavior: 'smooth' }); }
  $('cut').inert = now !== 1; $('site').style.opacity = now === 1 ? 0 : 1;
}
addEventListener('scroll', onScroll, { passive: true }); addEventListener('resize', () => { step = -1; onScroll(); });
let glide = 0;
function glideTo(y) {
  cancelAnimationFrame(glide); if (still.matches) return scrollTo(0, y);
  const from = scrollY, t0 = performance.now(), T = 700 + 300 * Math.min(3, Math.abs(y - from) / screenful());
  const go = t => { const u = clamp((t - t0) / T); scrollTo({ top: from + (y - from) * ease(0, 1, u), behavior: 'instant' }); if (u < 1) glide = requestAnimationFrame(go); }; glide = requestAnimationFrame(go);
}
for (const n of ['wheel', 'touchstart', 'keydown']) addEventListener(n, () => cancelAnimationFrame(glide), { passive: true });
for (const b of jumps) b.onclick = () => glideTo(track.offsetTop - top + b.dataset.go * screenful());
onScroll();
$('find').onsubmit = e => {
  e.preventDefault(); const q = $('q').value.trim(), m = q.match(/^(-?\d+(?:\.\d+)?)\s*[, ]\s*(-?\d+(?:\.\d+)?)$/), ok = m && Math.abs(m[1]) <= 84 && Math.abs(m[2]) <= 180;
  location.href = 'dev.html' + (ok ? `#${(+m[1]).toFixed(5)},${(+m[2]).toFixed(5)},1500,1500,rect` : q ? `?find=${encodeURIComponent(q)}` : '');
};
// the tool's map list (ground-maps.js), so the page cannot name a map that the tool does not have
import(here('../ground-maps.js')).then(({ MAPS, GROUPS, chipOf }) => {
  $('groups').innerHTML = Object.entries(GROUPS).map(([g, n]) => `<div><h3>${n}</h3><ul>${Object.entries(MAPS).filter(([, m]) => m.group === g).map(([k, m]) => `<li><i style="background:${chipOf(k)}"></i><span>${m.name}</span><small>${m.about}</small></li>`).join('')}</ul></div>`).join('');
});

// ---------- the 3D ----------
const get = (f, as) => fetch(here(f)).then(r => { if (!r.ok) throw Error(`${f} ${r.status}`); return r[as](); });
async function data() {
  const [buf, detail, maps] = await Promise.all([get('edmonton.bin', 'arrayBuffer'), get('detail.webp', 'blob'), get('maps.webp', 'blob')]);
  const pic = await createImageBitmap(maps), w = pic.width, h = pic.height / 4, c = Object.assign(document.createElement('canvas'), { width: w, height: 4 * h }), x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(pic, 0, 0);
  const g = x.getImageData(0, 0, w, 4 * h).data, layers = new Uint8Array(4 * w * h); for (let k = 0; k < w * h; k++) for (let n = 0; n < 4; n++) layers[4 * k + n] = g[4 * (k + n * w * h)];
  const model = await new Promise((ok, no) => {
    const wk = new Worker(here('model-worker.js'), { type: 'module' }); wk.onerror = () => no(Error('worker'));
    wk.onmessage = ({ data: d }) => { if (d.model) { ok(d.model); wk.terminate(); } else no(Error(d.error)); }; wk.postMessage({ buf, picture: detail, small });
  }).catch(async () => (await import(here('model-data.js'))).build(buf, detail, small));
  return { ...model, layers, lw: w, lh: h };
}

const COLOUR = `
  uniform sampler2D detail, layers; uniform vec2 size;
  vec3 hex(int c){ return vec3(float(c>>16&255),float(c>>8&255),float(c&255))/255.; }
  // kind 0 slope, 1 soils, 2 movement, 3 flood, 4 where they meet. rgb and how strongly it covers.
  vec4 mapAt(int kind, vec2 uv){
    vec4 L=texture(layers,uv);
    if(kind==0){ vec2 q=textureLod(detail,uv,2.2).rg*2.-1.; float s=degrees(asin(clamp(length(q),0.,1.)));
      return s<5.?vec4(1.,1.,1.,0.):vec4(s<15.?hex(0x7cb062):s<25.?hex(0xecc244):s<35.?hex(0xe47c2e):s<45.?hex(0xc63026):hex(0x74101f),.92); }
    if(kind==1) return vec4(L.b>.75?hex(0xc9764b):L.b>.25?hex(0xe8c66a):hex(0x8fa7c9),.86);
    if(kind==2){ float v=clamp((L.g*255.-128.)/20./6.,-1.,1.), a=abs(v); vec3 far=v<0.?hex(0x1c3e80):hex(0xa5241d), near=v<0.?hex(0x4fd1c5):hex(0xe8a33a); return vec4(a<.5?mix(vec3(.957),near,a*2.):mix(near,far,a*2.-1.),.9); }
    if(kind==3){ float f=L.r; vec3 c=f<.45?mix(hex(0x4cc9da),hex(0x2980d6),f/.45):mix(hex(0x2980d6),hex(0x302a94),(f-.45)/.4); return vec4(c,.9*smoothstep(.06,.22,f)); }
    return vec4(hex(0xb3125a),smoothstep(.3,.6,L.a));
  }
  float shade(vec2 uv){ vec2 q=texture(detail,uv).rg*2.-1.; vec3 n=normalize(vec3(q.x*1.9,sqrt(max(.03,1.-dot(q,q))),q.y*1.9)); return clamp(dot(n,normalize(vec3(-.55,.72,-.42))),0.,1.)/.72; }`;

function start(T, { H, z, tex, w, h, lidar, coarse, bld, trees, layers, lw, lh }) {
  const { nx, ny, cell } = H, W = nx * cell, D = ny * cell;
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, stencil: false }); renderer.outputColorSpace = T.LinearSRGBColorSpace; renderer.sortObjects = true;
  const scene = new T.Scene(), cam = new T.PerspectiveCamera(26, 1, 50, 40000), turn = new T.Group(); scene.add(turn);
  const picture = (a, w, h, mips) => { const t = new T.DataTexture(a, w, h); t.magFilter = T.LinearFilter; t.minFilter = mips ? T.LinearMipmapLinearFilter : T.LinearFilter; t.generateMipmaps = mips; t.anisotropy = 4; t.needsUpdate = true; return t; };
  const U = { detail: { value: picture(tex, w, h, true) }, layers: { value: picture(layers, lw, lh, false) }, size: { value: new T.Vector2(W, D) }, ve: { value: VE }, cutX: { value: -1 }, a: { value: 0 }, b: { value: 0 }, t: { value: 1 }, grow: { value: 0 } };
  const FAR = new T.Sphere(new T.Vector3(), 6000), geo = (list, idx) => { const g = new T.BufferGeometry(); for (const [k, a, n] of list) g.setAttribute(k, new T.BufferAttribute(a, n)); if (idx) g.setIndex(new T.BufferAttribute(idx, 1)); g.boundingSphere = FAR; return g; };
  const mat = (vs, fs, more = {}) => new T.ShaderMaterial({ glslVersion: T.GLSL3, uniforms: { ...U, ...more.uniforms }, vertexShader: vs, fragmentShader: `precision highp float; out vec4 o; ${fs}`, side: more.side ?? T.FrontSide, transparent: !!more.transparent, depthWrite: more.depthWrite ?? true });
  const SPLIT = s => `uniform float cutX; void split(){ if(cutX>=0. && gl_FragCoord.x${s}cutX) discard; }`;
  const groundVS = 'uniform float ve; out vec3 vP; out vec3 vN; void main(){ vP=position; vN=normal; gl_Position=projectionMatrix*modelViewMatrix*vec4(position.x,position.y*ve,position.z,1.); }';
  const paper = `vec3 land(vec2 uv, float s){ vec3 c=mix(vec3(.875,.875,.86),vec3(.60,.70,.76),texture(detail,uv).b); return c*mix(.52,1.06,s); }`;
  const fine = mat(groundVS, `in vec3 vP; in vec3 vN; uniform int a,b; uniform float t; ${SPLIT('<')} ${COLOUR} ${paper}
    vec3 look(int k, vec2 uv, float s){ if(k<0) return land(uv,s); vec4 m=mapAt(k,uv); return mix(vec3(.95)*mix(.66,1.04,s), m.rgb*mix(.62,1.05,s), m.a); }
    // the new colours wash over the valley with a front so wide that it reads as one fade
    void main(){ split(); vec2 uv=(vP.xz+size*.5)/size; float s=shade(uv), w=smoothstep(0.,1.,clamp(t*1.7-.7*(uv.x*.7+uv.y*.3),0.,1.)); o=vec4(a==b?look(a,uv,s):mix(look(a,uv,s),look(b,uv,s),w),1.); }`);
  const rough = mat(groundVS, `in vec3 vP; in vec3 vN; ${SPLIT('>=')} void main(){ if(cutX<0.) discard; split(); vec3 n=normalize(vec3(vN.x*1.9,vN.y,vN.z*1.9)); float s=clamp(dot(n,normalize(vec3(-.55,.72,-.42))),0.,1.)/.72; o=vec4(vec3(.80,.80,.785)*mix(.52,1.06,s),1.); }`);
  const wall = s => mat(groundVS, `in vec3 vP; in vec3 vN; ${SPLIT(s)} void main(){ ${s === '>=' ? 'if(cutX<0.) discard;' : ''} split(); o=vec4(vec3(.52,.50,.465)*(abs(vN.x)>.5?.78:1.),1.); }`, { side: T.DoubleSide });
  for (const [d, m, s] of [[lidar, fine, '<'], [coarse, rough, '>=']]) turn.add(new T.Mesh(geo([['position', d.pos, 3], ['normal', d.nor, 3]], d.idx), m), new T.Mesh(geo([['position', d.wpos, 3], ['normal', d.wnor, 3]]), wall(s)));

  // Buildings and trees keep their true height on the doubled ground. They rise in a wave: grow goes from 0 to 1, and each
  // one starts a little later the further it is along the wave.
  const RISE = 'uniform float grow; float rise(vec2 at, float own){ float d=.62*((at.x/size.x+.5)*.55+(at.y/size.y+.5)*.35+own*.10), k=clamp((grow-d)/.38,0.,1.); return 1.-pow(1.-k,3.)*(1.+k*.6); }';
  const mid = new Float32Array(bld.pos.length); { const n = H.buildings, m = new Float32Array(n * 3); for (let i = 0; i < bld.own.length; i++) { const k = 3 * bld.own[i]; m[k] += bld.pos[3 * i]; m[k + 1] += bld.pos[3 * i + 2]; m[k + 2]++; } for (let i = 0; i < bld.own.length; i++) { const k = 3 * bld.own[i]; mid[3 * i] = m[k] / m[k + 2]; mid[3 * i + 1] = m[k + 1] / m[k + 2]; mid[3 * i + 2] = Math.sin(bld.own[i] * 78.2) * .5 + .5; } }
  turn.add(new T.Mesh(geo([['position', bld.pos, 3], ['gy', bld.gy0, 1], ['mid', mid, 3]], bld.f), mat(`in float gy; in vec3 mid; uniform float ve; uniform vec2 size; ${RISE} out vec3 vW; void main(){ float g=rise(mid.xy,mid.z); vec3 q=vec3(position.x,gy*ve+(position.y-gy)*g-(1.-g)*6.,position.z); vW=q; gl_Position=projectionMatrix*modelViewMatrix*vec4(q,1.); }`, `in vec3 vW; ${SPLIT('<')} void main(){ split(); vec3 n=normalize(cross(dFdx(vW),dFdy(vW))); n.y=abs(n.y); float s=n.y>.6?1.:mix(.60,.80,step(abs(n.x),abs(n.z))); o=vec4(vec3(.985,.98,.965)*s,1.); }`, { side: T.DoubleSide })));
  if (!small) {
    const m = new T.InstancedMesh(new T.ConeGeometry(1.15, 2.1, 5).translate(0, 1.05, 0), mat(`uniform float ve; uniform vec2 size; ${RISE} out float vS; void main(){ vec4 c=instanceMatrix*vec4(0.,0.,0.,1.); vec3 q=(instanceMatrix*vec4(position,0.)).xyz*rise(c.xz,fract(sin(c.x*12.9+c.z*4.1)*43.7)); vS=.80+.22*step(0.,-normal.x)-.12*step(.9,-normal.y); gl_Position=projectionMatrix*modelViewMatrix*vec4(c.x+q.x,c.y*ve+q.y,c.z+q.z,1.); }`, `in float vS; ${SPLIT('<')} void main(){ split(); o=vec4(vec3(.47,.56,.45)*vS,1.); }`), H.trees);
    m.instanceMatrix = new T.InstancedBufferAttribute(trees.mat, 16); m.boundingSphere = FAR; turn.add(m);
  }
  // soft shadow on the white under the block
  { const s = new T.Mesh(new T.PlaneGeometry(W * 1.3, D * 1.36).rotateX(-Math.PI / 2), mat('out vec2 q; void main(){ q=uv*2.-1.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', 'in vec2 q; void main(){ vec2 d=max(abs(q)-vec2(.66,.62),0.)/vec2(.34,.38); float a=1.-smoothstep(0.,1.,length(d)); o=vec4(.13,.15,.17,.27*a*a); }', { transparent: true, depthWrite: false })); s.position.set(20, BASE * VE - 2, 60); s.renderOrder = -1; turn.add(s); }

  // ---------- the four maps, as sheets with the shape of the ground (first view only) ----------
  const q = small ? 8 : 5, sx = Math.floor((nx - 1) / q) + 1, sy = Math.floor((ny - 1) / q) + 1, pos = new Float32Array(3 * sx * sy), idx = new Uint32Array(6 * (sx - 1) * (sy - 1)), rim = [];
  for (let j = 0, k = 0; j < sy; j++) for (let i = 0; i < sx; i++, k += 3) { pos[k] = i / (sx - 1) * W - W / 2; pos[k + 1] = z[Math.min(ny - 1, j * q) * nx + Math.min(nx - 1, i * q)]; pos[k + 2] = j / (sy - 1) * D - D / 2; }
  for (let j = 0, k = 0; j < sy - 1; j++) for (let i = 0; i < sx - 1; i++) { const a = j * sx + i; idx.set([a, a + sx, a + 1, a + 1, a + sx, a + sx + 1], k); k += 6; }
  const at = (i, j) => rim.push(...pos.subarray(3 * (j * sx + i), 3 * (j * sx + i) + 3)); for (let i = 0; i < sx; i++) at(i, 0); for (let j = 1; j < sy; j++) at(sx - 1, j); for (let i = sx - 2; i >= 0; i--) at(i, sy - 1); for (let j = sy - 2; j >= 0; j--) at(0, j);
  const sheetGeo = geo([['position', pos, 3]], idx), rimGeo = geo([['position', new Float32Array(rim), 3]]), NAMES = ['Slope angle', 'Surface geology', 'Ground movement', 'Flood'];
  const sheets = NAMES.map((name, k) => {
    const own = { up: { value: 0 }, alpha: { value: 1 }, kind: { value: k } }, vs = 'uniform float ve,up; out vec3 vP; void main(){ vP=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position.x,position.y*ve+up,position.z,1.); }';
    const m = new T.Mesh(sheetGeo, mat(vs, `in vec3 vP; uniform float alpha; uniform int kind; ${COLOUR} void main(){ vec2 uv=(vP.xz+size*.5)/size; vec4 c=mapAt(kind,uv); float s=shade(uv); vec3 g=mix(vec3(.965)*mix(.74,1.03,s),c.rgb*mix(.68,1.04,s),c.a); o=vec4(gl_FrontFacing?g:g*.8,alpha); }`, { uniforms: own, transparent: true, side: T.DoubleSide }));
    const l = new T.LineLoop(rimGeo, mat(vs, 'in vec3 vP; uniform float alpha; void main(){ o=vec4(.133,.153,.173,.55*alpha); }', { uniforms: own, transparent: true })); m.renderOrder = 2 * k + 2; l.renderOrder = 2 * k + 3; turn.add(m, l);
    const tag = document.createElement('span'); tag.textContent = name; $('tags').append(tag); return { own, m, l, tag };
  });

  // ---------- camera: fits the block, or the block with its sheets, in the space the words leave ----------
  let turned = -.62, wide = 0, high = 0, views = null;
  const EL = .46, GAP = 430, LIFT = 380, TOPY = 62 * VE + 60, HALF = Math.tan(13 * Math.PI / 180);
  function fit(topY) {
    const phone = wide <= 760 || wide <= high, pad = phone ? 16 : Math.max(18, wide * .034), text = says[0], [l, t, r, b] = phone ? [pad, step0() + 18, wide - pad, high - 78] : [Math.min(wide * .35, 480) + pad + 44, 34, wide - pad - (topY > TOPY ? (phone ? 0 : 158) : 0), high - 34];
    let d = 9000, cx = 0, cy = 0; const pts = []; for (const y of [BASE * VE, topY]) for (const x of [-W / 2, W / 2]) for (const s of [-D / 2, D / 2]) pts.push([x, y, s]);
    const sa = Math.sin(-.62), ca = Math.cos(-.62), se = Math.sin(EL), ce = Math.cos(EL), mid = topY / 2; let ox = 0, oy = 0;
    for (let i = 0; i < 9; i++) {
      let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const [x, y, s] of pts) { const X = x * ca - s * sa, Z = x * sa + s * ca, Y = y - mid, depth = d - (Y * se + Z * ce), u = X / depth / HALF, v = (Y * ce - Z * se) / depth / HALF; x0 = Math.min(x0, u); x1 = Math.max(x1, u); y0 = Math.min(y0, v); y1 = Math.max(y1, v); }
      const k = Math.max((x1 - x0) * high / 2 / (r - l), (y1 - y0) * high / 2 / (b - t)); if (i < 8) d *= k;
      ox = (l + r) / 2 - wide / 2 - (x0 + x1) / 2 * high / 2; oy = (t + b) / 2 - high / 2 + (y0 + y1) / 2 * high / 2;
    }
    return { d, ox, oy, mid };
  }
  const step0 = () => Math.max(...[...says].map(s => s.offsetHeight)) + 22;
  function size() { wide = stage.clientWidth; high = stage.clientHeight; renderer.setPixelRatio(Math.min(small ? 1.75 : 2, devicePixelRatio || 1)); renderer.setSize(wide, high, false); cam.aspect = wide / high; $('cut').style.top = wide <= 760 || wide <= high ? `${step0()}px` : ''; views = [fit(TOPY), fit(TOPY + LIFT + 3 * GAP)]; cutAt(share); dirty = true; }
  let share = .55, cutPx = -1;
  const leftOf = () => wide > 760 && wide > high ? Math.min(wide * .35, 480) + wide * .034 + 44 : 0;
  function cutAt(v) { share = clamp(v, .04, .96); $('cutBtn').setAttribute('aria-valuenow', Math.round(share * 100)); dirty = true; }
  // It comes in from the left edge of the model and leaves the same way, so nothing jumps.
  function drawCut() { const inn = ease(.45, .95, v), out = ease(1.2, 1.62, v), k = inn * (1 - out), l = leftOf(); cutPx = k > .002 ? mix(l, l + (wide - l) * share, k) : -1; $('cut').style.transform = `translateX(${Math.max(0, cutPx)}px)`; $('cut').style.opacity = clamp(k * 3); $('cut').style.visibility = k > .01 ? 'visible' : 'hidden'; }
  $('cutBtn').onpointerdown = e => { e.preventDefault(); $('cutBtn').setPointerCapture(e.pointerId); const l = leftOf(); $('cutBtn').onpointermove = m => cutAt((m.clientX - l) / (wide - l)); $('cutBtn').onpointerup = $('cutBtn').onpointercancel = () => { $('cutBtn').onpointermove = null; }; };
  $('cutBtn').onkeydown = e => { const d = { ArrowLeft: -.04, ArrowRight: .04, Home: -1, End: 1 }[e.key]; if (d) { e.preventDefault(); cutAt(share + d); } };
  // drag to turn; it eases back to face the front as the page scrolls on
  let pull = 0, held = null; canvas.onpointerdown = e => { held = { x: e.clientX, from: pull }; canvas.setPointerCapture(e.pointerId); }; canvas.onpointermove = e => { if (held) { pull = clamp(held.from + (e.clientX - held.x) / wide * 3, -1.4, 1.4); dirty = true; } }; canvas.onpointerup = canvas.onpointercancel = () => { held = null; };
  addEventListener('scroll', () => { if (!held && pull) { pull *= .9; if (Math.abs(pull) < .004) pull = 0; } }, { passive: true });

  const corner = new T.Vector3(); let born = performance.now();
  // v follows the scroll position p with a short glide, so the steps of a mouse wheel do not show
  let v = p, last = 0;
  function pose(now) {
    const dt = Math.min(60, now - last || 16); last = now; v += (p - v) * (still.matches ? 1 : 1 - Math.exp(-dt / 150)); if (Math.abs(p - v) < .0004) v = p;
    const intro = still.matches ? 1 : ease(0, 1, (now - born) / 1800), opened = 1 - ease(.06, .9, v), open = opened * intro;
    U.grow.value = clamp((v - 1.28) / .92);                          // the ground comes first, bare, beside the 30 m model
    const c = Object.fromEntries(['d', 'ox', 'oy', 'mid'].map(k => [k, mix(views[0][k], views[1][k], opened)]));
    cam.position.set(0, c.mid + Math.sin(EL) * c.d, Math.cos(EL) * c.d); cam.lookAt(0, c.mid, 0); cam.setViewOffset(wide, high, -c.ox, -c.oy, wide, high); cam.updateProjectionMatrix(); turn.rotation.y = .62 + pull; turn.updateMatrixWorld(true);
    // from one map to the next: most of each screen of scrolling is the change, with a short rest on the map itself
    const i = clamp(Math.floor(v), 1, LAST - 1); U.a.value = i - 2; U.b.value = i - 1; U.t.value = clamp((v - i - .14) / .72);
    drawCut(); U.cutX.value = cutPx < 0 ? -1 : cutPx * renderer.getPixelRatio();
    sheets.forEach((s, k) => {
      const up = (LIFT + k * GAP) * open + 6, a = still.matches ? +(open > .5) : clamp((now - born) / 500) * ease(.04, .8, opened);
      s.own.up.value = up; s.own.alpha.value = a; s.m.visible = s.l.visible = a > .003; s.m.material.depthWrite = a > .98;
      const show = opened > .8 && intro > .8; s.tag.style.opacity = show ? 1 : 0; if (!show) return;
      let best = -9, bx = 0, by = 0; for (const [cx, cz, n] of [[-W / 2, -D / 2, 0], [W / 2, -D / 2, sx - 1], [-W / 2, D / 2, (sy - 1) * sx], [W / 2, D / 2, sy * sx - 1]]) { turn.localToWorld(corner.set(cx, pos[3 * n + 1] * VE + up, cz)).project(cam); if (corner.x > best) { best = corner.x; bx = corner.x; by = corner.y; } } corner.set(bx, by, 0); let X = (corner.x + 1) / 2 * wide, Y = (1 - corner.y) / 2 * high; if (X > wide - s.tag.offsetWidth - 4) X = wide - s.tag.offsetWidth - 4; s.tag.style.transform = `translate(${(X + 3).toFixed(1)}px,${(Y - 13).toFixed(1)}px)`;
    });
    return intro < 1 || v !== p;
  }
  size(); new ResizeObserver(size).observe(stage);
  let shown = true; new IntersectionObserver(([e]) => { shown = e.isIntersecting; dirty = true; }).observe(stage);
  const frame = now => { requestAnimationFrame(frame); if (!dirty || !shown) return; dirty = pose(now); renderer.render(scene, cam); };
  born = performance.now(); document.body.classList.add('live'); requestAnimationFrame(frame);
  $('siteSay').textContent = 'Edmonton river valley, 2.9 by 2.0 km. Drag to turn it.'; window.stageReady = true;
}
Promise.all([import('three'), data()]).then(([T, d]) => start(T, d)).catch(e => { console.error(e); document.body.classList.add('failed'); for (const s of says) s.inert = false; });
