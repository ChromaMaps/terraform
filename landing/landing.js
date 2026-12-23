// Terraform landing page: one 3D stage, driven by scroll.
// Data (landing/): edmonton.bin = 4 m lidar heights, 30 m model, buildings, trees. detail.webp = 2 m surface direction and water.
// Shares two files with the tool: contour-stack.js (cuts and stacks the contour sheets) and sheet-material.js (card look).
// Explode uses the tool's own spring numbers, so both move the same way. If viewer3d.js changes them, change them here.
import * as THREE from 'three';
import { stackHeights, bandColour } from '../contour-stack.js';
import { sheetUniforms, sheetMaterial, MAX_SHEETS } from '../sheet-material.js';

const $ = id => document.getElementById(id);
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const mix = (a, b, t) => a + (b - a) * t;
const smooth = t => { t = clamp(t); return t * t * (3 - 2 * t); };
const ease = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * t * (t * (6 * t - 15) + 10); };   // no jolt at either end
const spring = (s, to, w, damp, dt) => { s.v += (-2 * damp * w * s.v - w * w * (s.x - to)) * dt; s.x += s.v * dt; };
const still = matchMedia('(prefers-reduced-motion: reduce)');
const card = $('card'), canvas = $('gl'), track = $('track');
const small = matchMedia('(max-width: 760px), (pointer: coarse)').matches;

// ---------- page: views follow the scroll position, even before (or without) the 3D ----------
// p: screens scrolled. 0 model, 1.3 compare, 2.6 contours, 3.4 exploded.
const END = 4, EXPLODE_AT = 3.05;
let p = 0, dirty = true;
const chaps = [...document.querySelectorAll('[data-from]')], reel = [...$('reel').children];
function onScroll() {
  p = clamp(-track.getBoundingClientRect().top / innerHeight, 0, END); dirty = true;
  for (const c of chaps) { const on = p >= +c.dataset.from && p < +c.dataset.to; if (c.classList.contains('on') !== on) { c.classList.toggle('on', on); c.inert = !on; } }
  const now = p < .65 ? 0 : p < 2 ? 1 : p < EXPLODE_AT ? 2 : 3;
  reel.forEach((b, i) => { if ((b.getAttribute('aria-current') === 'true') === (i === now)) return; b.setAttribute('aria-current', i === now); if (i === now) $('reel').scrollTo({ left: b.offsetLeft - 40, behavior: 'smooth' }); });
}
addEventListener('scroll', onScroll, { passive: true });
addEventListener('resize', onScroll);
// One steady glide for the view buttons, whatever the distance. Any scroll or touch by the person ends it.
let glide = 0;
function glideTo(y) {
  cancelAnimationFrame(glide); if (still.matches) return scrollTo(0, y);
  const from = scrollY, t0 = performance.now(), T = 700 + 350 * Math.min(3, Math.abs(y - from) / innerHeight);
  const go = t => { const u = clamp((t - t0) / T); scrollTo({ top: from + (y - from) * ease(0, 1, u), behavior: 'instant' }); if (u < 1) glide = requestAnimationFrame(go); };
  glide = requestAnimationFrame(go);
}
for (const n of ['wheel', 'touchstart', 'keydown']) addEventListener(n, () => cancelAnimationFrame(glide), { passive: true });
for (const b of reel) b.onclick = () => glideTo(track.offsetTop + b.dataset.p * innerHeight);
onScroll();

{
  const box = $('skipIntro'), KEY = 'tf.skipIntro';                  // read by the script at the top of index.html
  try { box.checked = localStorage.getItem(KEY) === '1'; } catch {}
  box.onchange = () => { try { localStorage.setItem(KEY, box.checked ? '1' : '0'); } catch {} };
}

const press = (group, btn) => { for (const b of group.children) b.setAttribute('aria-pressed', b === btn); };

async function load() {
  const [buf, img] = await Promise.all([
    fetch(new URL('edmonton.bin', import.meta.url)).then(r => { if (!r.ok) throw new Error('data ' + r.status); return r.arrayBuffer(); }),
    new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('detail image')); i.src = new URL('detail.webp', import.meta.url); }),
  ]);
  const zipped = new Uint8Array(buf, 0, 2);
  const raw = zipped[0] === 0x1f && zipped[1] === 0x8b ? await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : buf;
  const n = new Uint32Array(raw, 0, 1)[0], H = JSON.parse(new TextDecoder().decode(new Uint8Array(raw, 4, n)));
  const sec = (k, T, len) => new T(raw, 4 + n + H.secs[k][0], len);
  const undo = (src, scale) => { const o = new Float32Array(src.length); let a = 0; for (let i = 0; i < o.length; i++) { a += src[i]; o[i] = a * scale; } return o; };
  const { nx, ny } = H, dz = sec('z', Int16Array, nx * ny), z = new Float32Array(nx * ny);
  for (let j = 0, first = 0; j < ny; j++) { first += dz[j * nx]; let a = first; z[j * nx] = a / H.q; for (let i = 1; i < nx; i++) { a += dz[j * nx + i]; z[j * nx + i] = a / H.q; } }
  const z30 = Float32Array.from(sec('z30', Int16Array, H.n30[0] * H.n30[1]), v => v / H.q);
  const b = { x: undo(sec('bx', Int16Array, H.verts), .1), y: undo(sec('by', Int16Array, H.verts), .1), z: undo(sec('bz', Int16Array, H.verts), .1) };
  const df = sec('bf', Int32Array, H.tris * 3), f = new Uint32Array(df.length); for (let i = 0, a = 0; i < f.length; i++) f[i] = a += df[i];
  const t = { x: undo(sec('tx', Int16Array, H.trees), 2), z: undo(sec('tz', Int16Array, H.trees), 2), h: Float32Array.from(sec('th', Uint8Array, H.trees), v => v / 4) };
  // three grey tiles to one texture: east, south, water
  const w = img.naturalWidth, h = img.naturalHeight / 3, c = document.createElement('canvas'); c.width = w; c.height = h * 3;
  const cx = c.getContext('2d', { willReadFrequently: true }); cx.drawImage(img, 0, 0);
  const px = cx.getImageData(0, 0, w, h * 3).data, tex = new Uint8Array(w * h * 4), N = w * h;
  for (let i = 0; i < N; i++) { tex[4 * i] = px[4 * i]; tex[4 * i + 1] = px[4 * (i + N)]; tex[4 * i + 2] = px[4 * (i + 2 * N)]; tex[4 * i + 3] = 255; }
  return { H, z, z30, b, f, t, tex, w, h };
}

function start({ H, z, z30, b, f, t, tex, w, h }) {
  const { nx, ny, cell } = H, W = nx * cell, D = ny * cell, BASE = -16;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, stencil: false, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = true;
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(30, 1, 20, 30000), world = new THREE.Group();
  scene.add(world);
  const sun = new THREE.DirectionalLight(), sky = new THREE.HemisphereLight();
  const SUN = new THREE.Vector3(-2600, 1700, -1500); sun.position.copy(SUN); sun.castShadow = true;
  sun.color.set('#fff3df'); sun.intensity = 2.7; sky.color.set('#e6f0f5'); sky.groundColor.set('#a9aea6'); sky.intensity = 1.35; sun.shadow.mapSize.set(small ? 2048 : 4096, small ? 2048 : 4096);
  Object.assign(sun.shadow.camera, { left: -1900, right: 1900, top: 1500, bottom: -1500, near: 300, far: 7000 }); sun.shadow.normalBias = 6; sun.shadow.bias = -.0004;
  scene.add(sun, sky);

  const ground = (x, y) => { const fx = clamp(x / cell - .5, 0, nx - 1.001), fy = clamp(y / cell - .5, 0, ny - 1.001), i = fx | 0, j = fy | 0, a = fx - i, c = fy - j, k = j * nx + i; return mix(mix(z[k], z[k + 1], a), mix(z[k + nx], z[k + nx + 1], a), c); };

  // ---------- materials ----------
  const detail = new THREE.DataTexture(tex, w, h); detail.magFilter = THREE.LinearFilter; detail.minFilter = THREE.LinearMipmapLinearFilter; detail.generateMipmaps = true; detail.anisotropy = 8; detail.needsUpdate = true;
  const U = { detail: { value: detail }, ve: { value: 2 }, look: { value: 0 }, lookWas: { value: 0 }, lookT: { value: 1 }, grow: { value: 1 }, plan: { value: 0 }, iv: { value: 5 }, size: { value: new THREE.Vector2(W, D) }, zb: { value: H.zb } };
  const RAMP = `const vec3 R[5]=vec3[5](vec3(.20,.36,.31),vec3(.42,.55,.36),vec3(.72,.69,.48),vec3(.78,.63,.47),vec3(.91,.89,.85));
    vec3 ramp(float t){float f=clamp(t,0.,1.)*4.;int i=int(min(floor(f),3.));return mix(R[i],R[i+1],f-float(i));}`;
  function terrainMaterial(fine) {
    const m = new THREE.MeshLambertMaterial({ color: 0xffffff });
    m.customProgramCacheKey = () => 'terrain' + fine;
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, U);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vP; varying vec3 vN0;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP=position; vN0=normal;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vP; varying vec3 vN0; uniform sampler2D detail; uniform float ve,look,lookWas,lookT,plan,iv,zb; uniform vec2 size; vec3 gN; vec3 gT; ${RAMP}
        vec3 slopeC(float d){return d<5.?vec3(.86,.88,.80):d<15.?vec3(.62,.75,.40):d<25.?vec3(.95,.78,.30):d<35.?vec3(.90,.50,.17):d<45.?vec3(.78,.18,.12):vec3(.40,.06,.10);}
        vec3 albedo(float k){
          vec3 land=vec3(.80,.81,.78);
          float st=degrees(acos(clamp(gN.y,0.,1.)));
          land=mix(land,vec3(.60,.62,.53),smoothstep(6.,26.,st));
          if(k>1.5) land=pow(slopeC(st),vec3(1.6));
          return k>.5&&k<1.5?vec3(.8):mix(land,k>1.5?vec3(.62,.72,.76):vec3(.36,.52,.58),gT.b);
        }`)
        .replace('#include <color_fragment>', `#include <color_fragment>
          gT=texture2D(detail,(vP.xz+size*.5)/size).rgb;
          ${fine ? 'vec2 q=gT.rg*2.-1.; gN=vec3(q.x,sqrt(max(.02,1.-dot(q,q))),q.y);' : 'gN=normalize(vN0);'}
          diffuseColor.rgb=mix(albedo(lookWas),albedo(look),lookT);
          if(plan>0.){ float e=(vP.y+zb)/iv, b=floor(e), lo=floor(${(H.zmin).toFixed(2)}/iv), n=floor(${(H.zmax).toFixed(2)}/iv)-lo; diffuseColor.rgb=mix(diffuseColor.rgb,pow(ramp((b-lo)/max(n,1.)),vec3(1.6)),plan);
            float g=fwidth(e), l=1.-smoothstep(.6,1.7,min(fract(e),1.-fract(e))/max(g,1e-5)); diffuseColor.rgb*=1.-.6*plan*l*(1.-smoothstep(.25,.6,g)); }`)
        .replace('#include <normal_fragment_begin>', `vec3 wN=normalize(vec3(gN.x*ve,gN.y,gN.z*ve)); wN=normalize(mix(wN,vec3(0.,1.,0.),plan*.85)); vec3 normal=normalize((viewMatrix*vec4(wN,0.)).xyz); vec3 nonPerturbedNormal=normal;`)
        .replace('#include <opaque_fragment>', `float hs=mix(lookWas==1.?1.:0.,look==1.?1.:0.,lookT)*(1.-plan);
          outgoingLight=mix(outgoingLight,vec3(pow(clamp(dot(wN,normalize(vec3(-.5,.7071,-.5))),0.,1.),1.7)*1.35),hs);
          #include <opaque_fragment>`);
    };
    return m;
  }
  const surface = (gx, gy, dx, dz, at, x0, z0, mat) => {
    const pos = new Float32Array(gx * gy * 3), idx = new Uint32Array((gx - 1) * (gy - 1) * 6);
    for (let j = 0, k = 0; j < gy; j++) for (let i = 0; i < gx; i++) { pos[k++] = Math.min(W, x0 + i * dx) - W / 2; pos[k++] = at(i, j); pos[k++] = Math.min(D, z0 + j * dz) - D / 2; }
    for (let j = 0, k = 0; j < gy - 1; j++) for (let i = 0; i < gx - 1; i++) { const a = j * gx + i, c = a + gx; idx[k++] = a; idx[k++] = c; idx[k++] = a + 1; idx[k++] = a + 1; idx[k++] = c; idx[k++] = c + 1; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(new THREE.BufferAttribute(idx, 1)); g.computeVertexNormals();
    const m = new THREE.Mesh(g, mat); m.receiveShadow = true;
    // cut faces down to a flat base
    const e = [], q = (i, j) => { const k = 3 * (j * gx + i); return [pos[k], pos[k + 1], pos[k + 2]]; }, run = [];
    for (let i = 0; i < gx; i++) run.push(q(i, 0)); for (let j = 1; j < gy; j++) run.push(q(gx - 1, j)); for (let i = gx - 2; i >= 0; i--) run.push(q(i, gy - 1)); for (let j = gy - 2; j >= 0; j--) run.push(q(0, j));
    for (let i = 0; i + 1 < run.length; i++) { const [a, c] = [run[i], run[i + 1]]; e.push(...a, ...c, a[0], BASE, a[2], ...c, c[0], BASE, c[2], a[0], BASE, a[2]); }
    const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(e, 3)); wg.computeVertexNormals();
    const group = new THREE.Group(); group.add(m, new THREE.Mesh(wg, wallMat)); return group;
  };
  const wallMat = new THREE.MeshLambertMaterial({ color: new THREE.Color().setRGB(.30, .35, .38), side: THREE.DoubleSide });
  const step = small ? 2 : 1, gx = Math.floor((nx - 1) / step) + 1, gy = Math.floor((ny - 1) / step) + 1;
  const lidar = surface(gx, gy, cell * step, cell * step, (i, j) => z[j * step * nx + i * step], cell / 2, cell / 2, terrainMaterial(true));
  const s3 = H.s30 * cell, coarse = surface(H.n30[0], H.n30[1], s3, s3, (i, j) => z30[j * H.n30[0] + i], cell / 2, cell / 2, terrainMaterial(false));
  lidar.children[0].castShadow = true;
  world.add(lidar, coarse);

  // ---------- buildings and trees: rise from the ground with U.grow ----------
  // Ground is stretched by the Height slider; buildings and trees keep their true height.
  const cover = new THREE.Group(); world.add(cover);
  const depth = (head, body) => { const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); m.customProgramCacheKey = () => body; m.onBeforeCompile = s => { s.uniforms.ve = U.ve; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + head).replace('#include <begin_vertex>', body); }; return m; };
  {
    const pos = new Float32Array(H.verts * 3), gy0 = new Float32Array(H.verts);
    for (let i = 0; i < H.verts; i++) { pos[3 * i] = b.x[i] - W / 2; pos[3 * i + 1] = b.y[i]; pos[3 * i + 2] = b.z[i] - D / 2; gy0[i] = ground(b.x[i], b.z[i]) - 1.5; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('gy', new THREE.BufferAttribute(gy0, 1)); g.setIndex(new THREE.BufferAttribute(f, 1));
    const m = new THREE.MeshLambertMaterial({ color: new THREE.Color().setRGB(.93, .92, .89), flatShading: true, side: THREE.DoubleSide });
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, U);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float gy; uniform float grow,ve; ').replace('#include <begin_vertex>', 'vec3 transformed=position; transformed.y=gy+(position.y-gy)*grow/ve-(1.-grow)*3.;');
    };
    const mesh = new THREE.Mesh(g, m); mesh.castShadow = mesh.receiveShadow = true; cover.add(mesh);
    mesh.customDepthMaterial = depth('attribute float gy; uniform float ve;', 'vec3 transformed=position; transformed.y=gy+(position.y-gy)/ve;');
  }
  {
    const g = new THREE.IcosahedronGeometry(1, small ? 0 : 1).translate(0, 1.05, 0), m = new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true });
    m.onBeforeCompile = s => { s.uniforms.grow = U.grow; s.uniforms.ve = U.ve; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float grow,ve;').replace('#include <begin_vertex>', 'vec3 transformed=position*grow; transformed.y/=ve;'); };
    const mesh = new THREE.InstancedMesh(g, m, H.trees), M = new THREE.Matrix4(), c = new THREE.Color();
    for (let i = 0; i < H.trees; i++) {
      const x = t.x[i], y = t.z[i], hh = t.h[i], r = clamp(hh * .3, 1.8, 5), v = Math.sin(i * 12.9) * .5 + .5;
      M.makeScale(r, hh * .46, r); M.setPosition(x - W / 2, ground(x, y), y - D / 2); mesh.setMatrixAt(i, M);
      mesh.setColorAt(i, c.setHSL(.27 + v * .06, .2 + v * .1, .27 + v * .1));
    }
    mesh.castShadow = true; mesh.receiveShadow = true; cover.add(mesh);
    mesh.customDepthMaterial = depth('uniform float ve;', 'vec3 transformed=position; transformed.y/=ve;');
  }

  // ---------- contour sheets: cut in a worker, sent to the graphics card before they are needed ----------
  const stack = new THREE.Group(); scene.add(stack);
  const SIZE = Math.max(W, D), packs = {}; let pack = null, wantIv = 5;
  const worker = new Worker(new URL('sheets-worker.js', import.meta.url), { type: 'module' });
  worker.postMessage({ g: { z: Float32Array.from(z, v => v + H.zb), nx, ny, cell } });
  const ask = iv => worker.postMessage({ iv, maxCells: small ? 240 : 360 });
  worker.onmessage = ({ data: { iv, c } }) => {
    const root = new THREE.Group(), n = c.sheets.length, uni = sheetUniforms(THREE, c); uni.uCount.value = n;
    const line = new THREE.LineBasicMaterial({ color: 0x24343b, transparent: true });
    const list = c.sheets.map((s, k) => {
      const g = new THREE.Group(), geo = new THREE.BufferGeometry(), lg = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(s.pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(s.nor, 3)); lg.setAttribute('position', new THREE.BufferAttribute(s.lines, 3));
      const mat = sheetMaterial(THREE, uni, k); mat.color.setRGB(...bandColour(k, n), THREE.SRGBColorSpace);
      const mesh = new THREE.Mesh(geo, mat), lines = new THREE.LineSegments(lg, line); g.add(mesh, lines); g.frustumCulled = false; root.add(g);
      return { g, mesh, lines, box: s.box, slot: Math.min(MAX_SHEETS - 1, Math.round((s.level - c.first) / c.interval)) };
    });
    // the tool's sizes: card about a hundredth of the model wide, gaps opening to about half the model's width in all
    const wide = smooth((c.edgeShare - .2) / .35), pitch = Math.min(.046, (.5 - .08 * wide) / Math.max(1, n - 1)), thick = Math.min(.0105, pitch * .28);
    packs[iv] = { iv, root, list, n, uni, line, thick: SIZE * thick, gap: x => 2 * x * SIZE * (pitch - thick) };
    stack.add(root); warm(root);
    if (iv === wantIv) use(iv);
    const next = [5, 2, 10].find(v => !packs[v]); if (next) setTimeout(ask, 400, next);
  };
  ask(5);
  function warm(root) {                                              // draw once into a single pixel: buffers and shaders are ready before anything moves
    const was = stack.visible; stack.visible = true; for (const c of stack.children) c.visible = c === root;
    renderer.setScissorTest(true); renderer.setScissor(0, 0, 1, 1); renderer.render(scene, cam); renderer.setScissorTest(false);
    stack.visible = was; for (const c of stack.children) c.visible = c === pack?.root; dirty = true;
  }
  function use(iv) {
    wantIv = iv; if (!packs[iv]) return ask(iv);
    if (pack && pack.iv !== iv && P.x > .5) { P.x = .72; P.v = 0; }     // a new set of sheets springs open again
    pack = packs[iv]; for (const c of stack.children) c.visible = c === pack.root;
    U.iv.value = iv; layout(); $('ivNote').textContent = `${pack.n} sheets, ${H.zmin.toFixed(0)} to ${H.zmax.toFixed(0)} m elevation`; dirty = true;
  }

  // ---------- state: everything that moves is a spring ----------
  const Q = { x: p, v: 0 }, P = { x: 0, v: 0 }, X = { x: .5, v: 0 }, G = { x: still.matches ? 1 : 0, v: 0 }, V = { x: 2, v: 0 }, YAW = { x: 0, v: 0 }, TIP = { x: 0, v: 0 };
  let opened = false, gapTo = .5, ve = 2, coverOn = true, cut = .5, yawTo = 0, tipTo = 0, cover3 = 0, touched = false, sway = 0, wasPast = p >= EXPLODE_AT;
  const setOpen = v => { opened = v; $('explodeBtn').setAttribute('aria-pressed', v); $('explodeBtn').textContent = v ? 'Put back' : 'Explode'; dirty = true; };

  // ---------- controls ----------
  for (const btn of $('looks').children) btn.onclick = () => { press($('looks'), btn); U.lookWas.value = U.look.value; U.look.value = +btn.dataset.look; U.lookT.value = 0; $('slopeKey').hidden = btn.dataset.look !== '2'; layout(); };
  $('slopeKey').innerHTML = 'Slope, degrees ' + [['0 to 5', '#eef0e6'], ['5 to 15', '#cfe0a9'], ['15 to 25', '#fbe395'], ['25 to 35', '#f4bb70'], ['35 to 45', '#e47660'], ['Over 45', '#a84450']].map(([l, c]) => `<span><i style="background:${c}"></i>${l}</span>`).join('');
  $('cover').onclick = e => { coverOn = !coverOn; e.currentTarget.setAttribute('aria-pressed', coverOn); dirty = true; };
  $('ve').oninput = e => { ve = +e.target.value; $('veOut').textContent = ve + '×'; dirty = true; };
  for (const btn of $('ivs').children) btn.onclick = () => { press($('ivs'), btn); use(+btn.dataset.iv); };
  $('explodeBtn').onclick = () => setOpen(!opened);
  $('gap').oninput = e => { gapTo = e.target.value / 100; if (!opened) setOpen(true); layout(); };
  const setCut = v => { cut = clamp(v, .04, .96); $('cut').style.setProperty('--x', cut * 100 + '%'); $('cutBtn').setAttribute('aria-valuenow', Math.round(cut * 100)); dirty = true; };
  const drag = (el, move, end) => {
    let id = null, x = 0, y = 0;
    el.addEventListener('pointerdown', e => { if (e.button) return; id = e.pointerId; x = e.clientX; y = e.clientY; el.setPointerCapture(id); });
    el.addEventListener('pointermove', e => { if (e.pointerId !== id) return; move(e, e.clientX - x, e.clientY - y); x = e.clientX; y = e.clientY; });
    for (const n of ['pointerup', 'pointercancel']) el.addEventListener(n, () => { if (id !== null) end?.(); id = null; });
  };
  drag($('cutBtn'), e => { const r = card.getBoundingClientRect(); setCut((e.clientX - r.left) / r.width); });
  $('cutBtn').onkeydown = e => { const d = { ArrowLeft: -.03, ArrowDown: -.03, ArrowRight: .03, ArrowUp: .03, Home: -1, End: 1 }[e.key]; if (d) { e.preventDefault(); setCut(cut + d); } };
  let flick = 0, flickAt = 0;
  drag(canvas, (e, dx, dy) => {
    if (p > .5 && !opened) return; touched = true;
    yawTo -= dx * .0055; flick = flick * .6 - dx * .0055 * .4; flickAt = performance.now(); if (e.pointerType === 'mouse') tipTo = clamp(tipTo + dy * .004, -.35, .7); dirty = true;
  }, () => { if (performance.now() - flickAt < 60) yawTo += flick * 9; flick = 0; dirty = true; });
  setCut(.5);

  // ---------- camera: four views, each fitted to the space its text leaves free ----------
  // a turn, e height angle, half: half the height of the picture at the model, fov lens, ox oy: shift of the picture
  let cw = 1, ch = 1, views = null, pxr = Math.min(devicePixelRatio, small ? 1.5 : 1.75);
  const fitCam = new THREE.PerspectiveCamera(), fv = new THREE.Vector3();
  const stand = (c, t, a, e, d) => { c.position.set(t[0] + Math.sin(a) * Math.cos(e) * d, t[1] + Math.sin(e) * d, t[2] + Math.cos(a) * Math.cos(e) * d); c.lookAt(t[0], t[1], t[2]); };
  function fit(pts, at, a, e, fov, [l, t, r, b]) {
    let half = SIZE, x0, x1, y0, y1; const X0 = 2 * l / cw - 1, X1 = 2 * r / cw - 1, Y1 = 1 - 2 * t / ch, Y0 = 1 - 2 * b / ch;
    fitCam.fov = fov; fitCam.aspect = cw / ch; fitCam.near = 1; fitCam.far = 1e7; fitCam.updateProjectionMatrix();
    for (let i = 0; i < 6; i++) {
      stand(fitCam, at, a, e, half / Math.tan(fov * Math.PI / 360)); fitCam.updateMatrixWorld(); x0 = y0 = 9; x1 = y1 = -9;
      for (const q of pts) { fv.set(...q).project(fitCam); x0 = Math.min(x0, fv.x); x1 = Math.max(x1, fv.x); y0 = Math.min(y0, fv.y); y1 = Math.max(y1, fv.y); }
      if (i < 5) half *= Math.max((x1 - x0) / (X1 - X0), (y1 - y0) / (Y1 - Y0));
    }
    return { a, e, half, fov, at, ox: (X0 + X1 - x0 - x1) / 2, oy: (Y0 + Y1 - y0 - y1) / 2 };
  }
  function layout() {
    cw = canvas.clientWidth || 1; ch = canvas.clientHeight || 1;
    const box = (x0, z0, x1, z1, y) => [[x0, y, z0], [x1, y, z0], [x0, y, z1], [x1, y, z1]], w = W / 2, d = D / 2, side = cw > 760 && cw / ch > 1.05;
    const free = (id, left) => { const c = $(id); return side ? [c.offsetLeft + left, 84, cw - 26, ch - 40] : [14, c.offsetTop + c.offsetHeight + 14, cw - 14, ch - 74]; };
    const slab = [...box(-w, -d, w, d, BASE * 2), ...box(-w, -d, w, d, 124)], city = [...slab, [-300, 200, -600], [500, 230, -500]];
    const flat = box(-w, -d, w, d, 0), up = [...flat];
    if (pack) { const { top } = stackHeights(pack.n, 1, pack.thick, pack.gap(gapTo)); pack.list.forEach((s, k) => up.push(...box(...s.box, top[k]))); }
    const mid = up.at(-1)[1] * .4;
    views = [fit(city, [0, 40, 0], -.55, .5, 30, free('c0', 330)), fit(slab, [0, 40, 0], .16, .74, 30, free('c1', 300)), fit(flat, [0, 0, 0], 0, 1.5699, 3, free('c2', 350)), fit(up, [0, mid, 0], .16, 34 * Math.PI / 180, 28, free('c2', 330))];
    renderer.setPixelRatio(pxr); renderer.setSize(cw, ch, false); dirty = true;
  }
  const blend = (A, B, t) => ({ a: mix(A.a, B.a, t), e: mix(A.e, B.e, t), half: A.half * (B.half / A.half) ** t, fov: mix(A.fov, B.fov, t), at: A.at.map((v, i) => mix(v, B.at[i], t)), ox: mix(A.ox, B.ox, t), oy: mix(A.oy, B.oy, t) });
  new ResizeObserver(layout).observe(card); document.fonts?.ready.then(layout); layout();

  let last = performance.now(), visible = true, shownVe = 0, stackLit = false, slow = 0;
  new IntersectionObserver(es => { visible = es[0].isIntersecting; dirty = true; }).observe(card);
  const run = (s, to, w, damp, dt, tiny = 4e-4) => {                   // true while it is still moving
    if (Math.abs(s.x - to) < tiny && Math.abs(s.v) < tiny * 10) { s.x = to; s.v = 0; return false; }
    for (let n = 0; n < 4; n++) spring(s, to, w, damp, dt / 4); return true;
  };

  function frame(t) {
    requestAnimationFrame(frame);
    const real = t - last, dt = Math.min(.034, Math.max(0, real / 1000)); last = t;    // a slow frame delays the motion, never skips it
    if (!visible || document.hidden || !views) return;
    // Explode opens and closes by itself as the scroll passes its mark; the button does the same.
    const past = p >= EXPLODE_AT; if (past !== wasPast) { wasPast = past; setOpen(past); } if (p < 2.2 && opened) setOpen(false);
    const holding = P.x > .02, goal = holding ? Math.max(p, 2.5) : p;     // the sheets close before the view moves on
    let moving = false;
    if (still.matches) { Q.x = goal; Q.v = 0; } else moving = run(Q, goal, 9, 1, dt) || moving;
    const q = Q.x, ready = pack && q > 2.42 && cover3 >= .5;
    if (opened ? ready : true) moving = run(P, opened ? 1 : 0, opened ? 6 : p < 2.3 ? 9 : 4.6, opened ? .6 : .9, dt, 8e-4) || moving;
    if (!opened && P.x < .012) P.x = P.v = 0;
    moving = run(X, gapTo, 11, 1, dt) || moving;
    moving = run(G, coverOn && q < .5 && p < .5 ? 1 : 0, coverOn && p < .5 ? 5.5 : 8, coverOn && p < .5 ? .62 : 1, dt) || moving;
    moving = run(V, ve, 10, .7, dt) || moving;
    if (p > .6 && !opened) yawTo = tipTo = 0;
    moving = run(YAW, yawTo, 10, 1, dt) || moving; moving = run(TIP, tipTo, 10, 1, dt) || moving;
    if (U.lookT.value < 1) { U.lookT.value = Math.min(1, U.lookT.value + dt * 3.5); moving = true; }
    const cover3To = pack && (q > 2.42 || P.x > 0) ? 1 : 0; if (cover3 !== cover3To) { cover3 = cover3To ? Math.min(1, cover3 + dt / .12) : Math.max(0, cover3 - dt / .12); moving = true; }
    if (!still.matches && !touched && q < .6) { sway += dt; moving = true; }
    if (!moving && !dirty) { slow = 0; return; } dirty = false;
    // Drop resolution one step if this device misses frames for a while.
    slow = moving && real > 24 && real < 200 ? slow + 1 : Math.max(0, slow - .5); if (slow > 24 && pxr > 1) { pxr = Math.max(1, pxr * .8); slow = 0; layout(); }

    // ---------- camera ----------
    const f = smooth(P.x / .68); let c = q < 1.3 ? blend(views[0], views[1], ease(.25, 1, q)) : blend(views[1], views[2], ease(1.6, 2.4, q));
    if (f > 0) c = blend(c, views[3], f);
    const own = Math.max(1 - ease(.3, .9, q), f), a = c.a + YAW.x * own + Math.sin(sway * .22) * .16 * (1 - ease(.2, .9, q)), e = clamp(c.e + TIP.x * own, .12, 1.5699), d = c.half / Math.tan(c.fov * Math.PI / 360);
    cam.fov = c.fov; cam.aspect = cw / ch; cam.near = Math.max(5, d - 5000); cam.far = d + 6000; cam.setViewOffset(cw, ch, -c.ox * cw / 2, c.oy * ch / 2, cw, ch); stand(cam, c.at, a, e, d);

    // ---------- terrain ----------
    const fade = smooth(cover3), whole = fade >= 1, grow = Math.max(0, G.x), comparing = q > .6 && q < 1.95;
    U.grow.value = grow; U.plan.value = ease(1.75, 2.4, q); if (U.plan.value > 0) U.lookWas.value = U.look.value;
    const height = mix(V.x, .02, ease(1.8, 2.4, q)); world.scale.y = height; U.ve.value = V.x; world.visible = !whole;
    cover.visible = grow > .004;

    // ---------- sheets: the tool's motion ----------
    stack.visible = fade > 0; const open = smooth(P.x / .8);
    if (pack && fade > 0) {
      const lift = SIZE * 2e-4, { top, th } = stackHeights(pack.n, P.x, pack.thick, pack.gap(X.x)); pack.uni.uApart.value = open; pack.uni.uEx.value = 1;
      pack.list.forEach((s, k) => {
        const y = top[k] + k * lift, h = Math.max(lift * .5, th[k]); s.g.scale.y = h; s.g.position.y = y - h + 2; pack.uni.uTops.value[s.slot] = y;
        const m = s.mesh.material; m.opacity = fade; m.depthTest = m.depthWrite = whole; s.mesh.renderOrder = whole ? -1 - k : k; s.mesh.castShadow = s.mesh.receiveShadow = whole && !small;
        s.lines.renderOrder = whole ? 0 : 1000; s.lines.position.y = whole ? .02 : 0;
      });
      pack.line.depthTest = whole && P.x > .12; pack.line.opacity = .75 * fade * (1 - open); pack.line.visible = pack.line.opacity > .003;
    }
    // Light swings round to the cut edges as the sheets part.
    const sc = sun.shadow.camera, lit = whole && !small;
    if (whole) { const az = -2.1 + 1.45 * open, alt = mix(.62, .85, open); sun.position.set(Math.sin(az) * Math.cos(alt), Math.sin(alt), -Math.cos(az) * Math.cos(alt)).multiplyScalar(3500); sun.shadow.intensity = lit ? .85 * smooth(P.x / .5) : 0; }
    else { sun.position.copy(SUN); sun.shadow.intensity = .7 * clamp(grow); }
    if (lit !== stackLit) { stackLit = lit; const s = lit ? 2300 : 1900; sc.left = -s; sc.right = s; sc.top = lit ? 2300 : 1500; sc.bottom = lit ? -1900 : -1500; sc.updateProjectionMatrix(); shownVe = 0; }
    if (lit ? P.x > 0 : !whole && grow > 0 && shownVe !== V.x && q < 1.7) { if (!lit) { shownVe = V.x; world.scale.y = V.x; } renderer.shadowMap.needsUpdate = true; }

    if (comparing) {
      // The line sweeps in from the left, then back out, so the change of model is never a jump.
      const x = Math.round(cw * cut * ease(.7, 1, q) * (1 - ease(1.6, 1.9, q))), had = cover.visible;
      renderer.setScissorTest(true);
      if (x > 0) { cover.visible = lidar.visible = false; coarse.visible = true; renderer.setScissor(0, 0, x, ch); renderer.render(scene, cam); cover.visible = had; }
      lidar.visible = true; coarse.visible = false; renderer.setScissor(x, 0, cw - x, ch); renderer.render(scene, cam); renderer.setScissorTest(false);
    } else { lidar.visible = true; coarse.visible = false; renderer.render(scene, cam); }
  }
  // Compile and draw once before showing anything, then let the city spring up.
  coarse.visible = true; renderer.compileAsync(scene, cam).catch(() => {}).then(() => {
    renderer.render(scene, cam); coarse.visible = false; last = performance.now(); requestAnimationFrame(frame);
    canvas.classList.add('in'); $('state').textContent = '';
  });
}

load().then(start).catch(err => { console.error(err); $('state').textContent = 'The 3D model could not load on this device. Terraform itself is one click away: press START.'; });
