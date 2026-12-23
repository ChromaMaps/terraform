// Terraform landing page: one 3D stage, driven by scroll.
// Data (landing/): edmonton.bin = 4 m lidar heights, 30 m model, buildings, trees. detail.webp = 2 m surface direction and water.
// Shares one file with the tool: contour-stack.js, which cuts the contour sheets.
import * as THREE from 'three';
import { contourSheets, stackHeights, bandColour } from '../contour-stack.js';

const $ = id => document.getElementById(id);
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const mix = (a, b, t) => a + (b - a) * t;
const ease = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const still = matchMedia('(prefers-reduced-motion: reduce)');
const card = $('card'), canvas = $('gl'), track = $('track');
const small = matchMedia('(max-width: 760px), (pointer: coarse)').matches;

// ---------- page: views follow the scroll position, even before (or without) the 3D ----------
let p = 0, dirty = true;                                             // p: screens scrolled, 0 hero to 5.3 exploded
const chaps = [...document.querySelectorAll('[data-from]')], reel = [...$('reel').children];
function onScroll() {
  p = clamp(-track.getBoundingClientRect().top / innerHeight, 0, 5.3); dirty = true;
  for (const c of chaps) { const on = p >= +c.dataset.from && p < +c.dataset.to; c.classList.toggle('on', on); c.inert = !on; }
  card.classList.toggle('day', p > .65);
  card.classList.toggle('grab', p > .45);
  $('scrim').style.opacity = 1 - ease(.2, .7, p); $('dusk').style.opacity = 1 - ease(.35, 1, p);
  const now = p < .6 ? 0 : p < 2.05 ? 1 : p < 3.45 ? 2 : p < 4.3 ? 3 : 4;
  reel.forEach((b, i) => { if ((b.getAttribute('aria-current') === 'true') === (i === now)) return; b.setAttribute('aria-current', i === now); if (i === now) $('reel').scrollTo({ left: b.offsetLeft - 40 }); });
}
addEventListener('scroll', onScroll, { passive: true });
addEventListener('resize', onScroll);
for (const b of reel) b.onclick = () => scrollTo({ top: track.offsetTop + b.dataset.p * innerHeight, behavior: still.matches ? 'auto' : 'smooth' });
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
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = true;
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(30, 1, 20, 30000), world = new THREE.Group();
  scene.add(world); scene.fog = new THREE.Fog(0, 1, 2);
  const sun = new THREE.DirectionalLight(), sky = new THREE.HemisphereLight();
  sun.position.set(-2600, 1700, -1500); sun.castShadow = true; sun.shadow.mapSize.set(small ? 2048 : 4096, small ? 2048 : 4096);
  Object.assign(sun.shadow.camera, { left: -1900, right: 1900, top: 1500, bottom: -1500, near: 300, far: 7000 }); sun.shadow.normalBias = 6; sun.shadow.bias = -.0004;
  scene.add(sun, sky);

  const ground = (x, y) => { const fx = clamp(x / cell - .5, 0, nx - 1.001), fy = clamp(y / cell - .5, 0, ny - 1.001), i = fx | 0, j = fy | 0, a = fx - i, c = fy - j, k = j * nx + i; return mix(mix(z[k], z[k + 1], a), mix(z[k + nx], z[k + nx + 1], a), c); };

  // ---------- materials ----------
  const detail = new THREE.DataTexture(tex, w, h); detail.magFilter = THREE.LinearFilter; detail.minFilter = THREE.LinearMipmapLinearFilter; detail.generateMipmaps = true; detail.anisotropy = 8; detail.needsUpdate = true;
  const U = { detail: { value: detail }, ve: { value: 2 }, look: { value: 0 }, lookWas: { value: 0 }, lookT: { value: 1 }, day: { value: 0 }, grow: { value: 1 }, plan: { value: 0 }, iv: { value: 5 }, size: { value: new THREE.Vector2(W, D) }, zb: { value: H.zb } };
  const RAMP = `const vec3 R[5]=vec3[5](vec3(.20,.36,.31),vec3(.42,.55,.36),vec3(.72,.69,.48),vec3(.78,.63,.47),vec3(.91,.89,.85));
    vec3 ramp(float t){float f=clamp(t,0.,1.)*4.;int i=int(min(floor(f),3.));return mix(R[i],R[i+1],f-float(i));}`;
  function terrainMaterial(fine) {
    const m = new THREE.MeshLambertMaterial({ color: 0xffffff });
    m.customProgramCacheKey = () => 'terrain' + fine;
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, U);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vP; varying vec3 vN0;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP=position; vN0=normal;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vP; varying vec3 vN0; uniform sampler2D detail; uniform float ve,look,lookWas,lookT,day,plan,iv,zb; uniform vec2 size; vec3 gN; vec3 gT; ${RAMP}
        vec3 slopeC(float d){return d<5.?vec3(.86,.88,.80):d<15.?vec3(.62,.75,.40):d<25.?vec3(.95,.78,.30):d<35.?vec3(.90,.50,.17):d<45.?vec3(.78,.18,.12):vec3(.40,.06,.10);}
        vec3 albedo(float k){
          vec3 land=mix(vec3(.62,.68,.66),vec3(.80,.81,.78),day);
          float st=degrees(acos(clamp(gN.y,0.,1.)));
          land=mix(land,mix(vec3(.36,.42,.37),vec3(.60,.62,.53),day),smoothstep(6.,26.,st));
          if(k>1.5) land=pow(slopeC(st),vec3(1.6));
          return k>.5&&k<1.5?vec3(.8):mix(land,k>1.5?vec3(.62,.72,.76):mix(vec3(.24,.44,.56),vec3(.36,.52,.58),day),gT.b);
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
  const wallMat = new THREE.MeshLambertMaterial({ color: 0x8b979c, side: THREE.DoubleSide });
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
    const m = new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true, side: THREE.DoubleSide });
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, U);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float gy; uniform float grow,ve; varying vec3 vP; varying float vH;').replace('#include <begin_vertex>', 'vec3 transformed=position; vP=position; vH=position.y-gy; transformed.y=gy+(position.y-gy)*grow/ve-(1.-grow)*3.;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vP; varying float vH; uniform float day,grow; float hash(vec2 v){return fract(sin(dot(v,vec2(127.1,311.7)))*43758.5453);}`)
        .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb=mix(vec3(.34,.40,.44),vec3(.93,.92,.89),day);')
        .replace('#include <emissivemap_fragment>', `vec3 fn=normalize(cross(dFdx(vP),dFdy(vP)));
          if(abs(fn.y)<.4&&day<.98){ float a=abs(fn.x)>abs(fn.z)?vP.z:vP.x; vec2 c=vec2(a/5.,vH/4.), i=floor(c), u=fract(c); float px=max(fwidth(c.x),fwidth(c.y));
            float lit=step(.62,hash(i+floor(vP.xz/60.)))*step(.2,u.x)*step(u.x,.8)*step(.3,u.y)*step(u.y,.75);
            totalEmissiveRadiance+=vec3(1.,.70,.36)*mix(lit,.12,smoothstep(.35,.9,px))*(1.-day)*step(3.,vH)*1.1; }`);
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

  // ---------- contour sheets ----------
  const stack = new THREE.Group(); scene.add(stack); let sheets = [], stackIv = 0;
  const lineMat = new THREE.LineBasicMaterial({ color: 0x24343b, transparent: true, opacity: .75 });
  const zAbs = Float32Array.from(z, v => v + H.zb);
  function buildSheets(iv) {
    if (stackIv === iv) return; stackIv = iv;
    for (const o of sheets) { stack.remove(o.g); o.g.traverse(m => { m.geometry?.dispose(); if (m.isMesh) m.material.dispose(); }); }
    const c = contourSheets({ z: zAbs, nx, ny, cell }, { interval: iv, maxCells: small ? 240 : 360, maxSheets: 60 });
    sheets = c.sheets.map((s, k) => {
      const g = new THREE.Group(), geo = new THREE.BufferGeometry(), lg = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(s.pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(s.nor, 3)); lg.setAttribute('position', new THREE.BufferAttribute(s.lines, 3));
      const [r, gg, bb] = bandColour(k, c.sheets.length);
      g.add(new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color: new THREE.Color().setRGB(r, gg, bb, THREE.SRGBColorSpace), side: THREE.DoubleSide })), new THREE.LineSegments(lg, lineMat));
      stack.add(g); return { g };
    });
    U.iv.value = iv; $('ivNote').textContent = `${sheets.length} sheets, ${H.zmin.toFixed(0)} to ${H.zmax.toFixed(0)} m elevation`; dirty = true;
  }

  // ---------- controls ----------
  let ve = 2, veNow = 2, coverOn = true, coverNow = 1, cut = .5, yaw = 0, pitch = 0, yawT = 0, pitchT = 0, lookAt = 0;
  for (const btn of $('looks').children) btn.onclick = () => { press($('looks'), btn); U.lookWas.value = U.look.value; U.look.value = +btn.dataset.look; U.lookT.value = still.matches ? 1 : 0; $('slopeKey').hidden = btn.dataset.look !== '2'; dirty = true; };
  $('slopeKey').innerHTML = 'Slope, degrees ' + [['0 to 5', '#eef0e6'], ['5 to 15', '#cfe0a9'], ['15 to 25', '#fbe395'], ['25 to 35', '#f4bb70'], ['35 to 45', '#e47660'], ['Over 45', '#a84450']].map(([l, c]) => `<span><i style="background:${c}"></i>${l}</span>`).join('');
  $('cover').onclick = e => { coverOn = !coverOn; e.currentTarget.setAttribute('aria-pressed', coverOn); dirty = true; };
  $('ve').oninput = e => { ve = +e.target.value; $('veOut').textContent = ve + '×'; dirty = true; };
  for (const btn of $('ivs').children) btn.onclick = () => { press($('ivs'), btn); buildSheets(+btn.dataset.iv); };
  const setCut = v => { cut = clamp(v, .04, .96); $('cut').style.setProperty('--x', cut * 100 + '%'); $('cutBtn').setAttribute('aria-valuenow', Math.round(cut * 100)); dirty = true; };
  const drag = (el, move) => {
    let id = null, x = 0, y = 0;
    el.addEventListener('pointerdown', e => { if (e.button) return; id = e.pointerId; x = e.clientX; y = e.clientY; el.setPointerCapture(id); });
    el.addEventListener('pointermove', e => { if (e.pointerId !== id) return; move(e, e.clientX - x, e.clientY - y); x = e.clientX; y = e.clientY; });
    for (const n of ['pointerup', 'pointercancel']) el.addEventListener(n, () => { id = null; });
  };
  drag($('cutBtn'), e => { const r = card.getBoundingClientRect(); setCut((e.clientX - r.left) / r.width); });
  $('cutBtn').onkeydown = e => { const d = { ArrowLeft: -.03, ArrowDown: -.03, ArrowRight: .03, ArrowUp: .03, Home: -1, End: 1 }[e.key]; if (d) { e.preventDefault(); setCut(cut + d); } };
  drag(canvas, (e, dx, dy) => { if (p < .45) return; yawT -= dx * .005; if (e.pointerType === 'mouse') pitchT = clamp(pitchT + dy * .004, -.5, .7); dirty = true; });
  setCut(.5);

  // ---------- camera and light by scroll ----------
  // [scroll, turn, height angle, distance, target x, y, z]
  const KEYS = [[0, .5, .235, 2350, 60, 95, -120], [1, .16, .72, 4900, 0, 0, -190], [1.75, .16, .72, 4900, 0, 0, -190], [2.45, -.55, .5, 5200, 0, 0, -120], [3.1, -.55, .5, 5200, 0, 0, -120], [3.8, 0, 1.555, 5000, 0, 0, -60], [4.05, 0, 1.555, 5000, 0, 0, -60], [5.1, -.62, .5, 6100, 0, 250, -60], [9, -.62, .5, 6100, 0, 250, -60]];
  const pose = q => { let i = 0; while (i < KEYS.length - 2 && q > KEYS[i + 1][0]) i++; const a = KEYS[i], c = KEYS[i + 1], u = ease(a[0], c[0], q); return a.map((v, k) => mix(v, c[k], u)); };
  const night = { bg: new THREE.Color('#6d6a68'), sun: new THREE.Color('#ffb676'), sky: new THREE.Color('#6f94b5'), gnd: new THREE.Color('#1a2730') };
  const noon = { bg: new THREE.Color('#dfe7e8'), sun: new THREE.Color('#fff3df'), sky: new THREE.Color('#e6f0f5'), gnd: new THREE.Color('#a9aea6') };
  let cw = 0, ch = 0, shownVe = 0, spin = 0, last = performance.now(), visible = true, pNow = p;
  new IntersectionObserver(es => { visible = es[0].isIntersecting; dirty = true; }).observe(card);

  function frame(t) {
    requestAnimationFrame(frame);
    const dt = Math.min(.05, (t - last) / 1000); last = t;
    if (!visible || document.hidden) return;
    const k = still.matches ? 1 : 1 - Math.exp(-dt * 9), near = (a, c) => { const v = mix(a, c, k); if (Math.abs(v - c) < 1e-3) return c; dirty = true; return v; };
    pNow = near(pNow, p); veNow = near(veNow, ve);
    if (p < .45) yawT = pitchT = 0;
    yaw = near(yaw, yawT); pitch = near(pitch, pitchT);
    if (U.lookT.value < 1) { U.lookT.value = Math.min(1, U.lookT.value + dt * 3); dirty = true; }
    const q = pNow, comparing = q > .6 && q < 2.15;
    if (q < .9 && !still.matches) { spin += dt; dirty = true; }
    if (q > 2.3 && !stackIv) buildSheets(5);
    if (!dirty) return; dirty = false;

    if (canvas.clientWidth !== cw || canvas.clientHeight !== ch) { cw = canvas.clientWidth; ch = canvas.clientHeight; renderer.setPixelRatio(Math.min(devicePixelRatio, small ? 1.5 : 1.75)); renderer.setSize(cw, ch, false); cam.aspect = cw / ch; cam.updateProjectionMatrix(); }
    const day = ease(.35, 1, q), grow = q < 1 ? 1 - ease(.4, .9, q) : ease(1.95, 2.5, q) * (1 - ease(3.15, 3.6, q)) * (coverNow = coverOn ? 1 : 0), flat = ease(3.2, 3.8, q), apart = ease(4.05, 5.15, q), useStack = q > 3.8 && sheets.length > 0;
    U.day.value = day; U.grow.value = grow; U.plan.value = flat;
    if (flat > 0) { U.lookWas.value = U.look.value; }
    const height = mix(veNow, .02, ease(3.35, 3.8, q)); world.scale.y = height; U.ve.value = veNow;
    scene.fog.color.lerpColors(night.bg, noon.bg, day);
    sun.color.lerpColors(night.sun, noon.sun, day); sun.intensity = mix(2.6, 2.7, day); sky.color.lerpColors(night.sky, noon.sky, day); sky.groundColor.lerpColors(night.gnd, noon.gnd, day); sky.intensity = mix(1.5, 1.35, day);
    wallMat.color.setRGB(mix(.10, .30, day), mix(.14, .35, day), mix(.17, .38, day));
    sun.shadow.intensity = useStack ? 0 : grow * mix(.75, .7, day);
    if (grow > 0 && shownVe !== height && q < 3.2) { shownVe = height; renderer.shadowMap.needsUpdate = true; }

    // camera
    const [, th0, ph0, d0, tx, ty, tz] = pose(q), own = ease(.45, .8, q) * (1 - ease(3.2, 3.7, q) * (1 - ease(4.3, 4.8, q)));
    const th = th0 + Math.sin(spin * .09) * .28 * (1 - ease(.2, .9, q)) + yaw * own, ph = clamp(ph0 + pitch * own, .12, 1.56), fit = Math.max(1, mix(.95, 1.62, ease(.2, .9, q)) / cam.aspect) , d = d0 * (cam.aspect < 1.5 ? Math.min(fit, 2.6) : 1);
    cam.position.set(tx + d * Math.cos(ph) * Math.sin(th), ty + d * Math.sin(ph), tz + d * Math.cos(ph) * Math.cos(th)); cam.up.set(0, 1, 0); cam.lookAt(tx, ty, tz);
    const side = cam.aspect > 1.25 ? .095 * ease(.5, .95, q) : 0, drop = cam.aspect > 1.25 ? 0 : .1 * ease(.5, .95, q);
    cam.setViewOffset(cw, ch, -cw * side, -ch * drop, cw, ch);
    scene.fog.near = d * mix(.85, 1.4, day); scene.fog.far = d * mix(2.3, 4, day);

    world.visible = !useStack; stack.visible = useStack;
    if (useStack) {
      const { top, th: thick } = stackHeights(sheets.length, apart, U.iv.value * 2, 640 / sheets.length);
      sheets.forEach((s, i) => { s.g.scale.y = Math.max(.05, thick[i]); s.g.position.y = top[i] - s.g.scale.y + i * .6; });
    }
    cover.visible = grow > .01;
    renderer.setScissorTest(false);
    if (comparing) {
      const x = Math.round(cw * mix(q < 1 ? 0 : 1, cut, q < 1 ? ease(.7, 1, q) : 1 - ease(1.8, 2.1, q)));
      const cutX = q > 1.8 ? Math.round(cw * cut * (1 - ease(1.8, 2.1, q))) : x;
      renderer.setScissorTest(true);
      if (cutX > 0) { cover.visible = false; lidar.visible = false; coarse.visible = true; renderer.setScissor(0, 0, cutX, ch); renderer.render(scene, cam); cover.visible = grow > .01; }
      lidar.visible = true; coarse.visible = false; renderer.setScissor(cutX, 0, cw - cutX, ch); renderer.render(scene, cam);
      renderer.setScissorTest(false);
    } else { lidar.visible = true; coarse.visible = false; renderer.render(scene, cam); }
  }
  requestAnimationFrame(frame);
  $('state').textContent = '';
}

load().then(start).catch(err => { console.error(err); $('state').textContent = 'The 3D model could not load on this device. Terraform itself is one click away: press START.'; });
