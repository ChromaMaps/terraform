// Terraform landing page: one 3D stage, driven by scroll.
// Data (landing/): edmonton.bin = 4 m lidar heights, 30 m model, buildings, trees. detail.webp = 2 m surface direction and water.
// Shares with the tool: contour-stack.js (cuts and stacks the contour sheets), sheet-material.js (card look), and for
// Realistic facade-material.js, surface-noise.js and lighting.js. realistic.js is not used: it would load every landmark.
// Explode uses the tool's own spring numbers, so both move the same way. If viewer3d.js changes them, change them here.
// Everything here carries the page's version (?v=, the tool's version number), so a release never mixes old and new files.
const V_ = new URL(import.meta.url).search, here = f => new URL(f + V_, import.meta.url).href;
// Loaded below, after the page itself works: menus, switch and scrolling must not depend on the 3D library arriving.
let sampleSection, steepest, rayToGround, drawSection, readSection;
let THREE, contourSheets, stackHeights, bandColour, sheetUniforms, sheetMaterial, MAX_SHEETS, buildingMaterial, noise, daylight, fogDensity, treeTint;
async function modules() {
  const got = await Promise.all([import('three'), ...['../section.js', '../contour-stack.js', '../sheet-material.js', '../facade-material.js', '../surface-noise.js', '../lighting.js'].map(f => import(here(f)))]);
  THREE = got[0]; ({ sampleSection, steepest, rayToGround, drawSection, readSection, contourSheets, stackHeights, bandColour, sheetUniforms, sheetMaterial, MAX_SHEETS, buildingMaterial, noise, daylight, fogDensity, treeTint } = Object.assign({}, ...got.slice(1)));
}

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
// scrolled: screens scrolled. p: the same without the section view, which holds the model still at SEC_AT while it is open.
// p 0 model, 1.3 compare, 2.6 contours, 3.4 exploded.
const SEC_AT = .25, SEC_LONG = 1.3, END = 4 + SEC_LONG, EXPLODE_AT = 3.05;
let p = 0, scrolled = 0, dirty = true;
const screenful = () => track.offsetHeight / (END + 1);              // not innerHeight: phones change that as their address bar hides
const chaps = [...document.querySelectorAll('[data-from]')], reel = [...$('reel').children];
function onScroll() {
  scrolled = clamp(-track.getBoundingClientRect().top / screenful(), 0, END); p = scrolled < SEC_AT ? scrolled : Math.max(SEC_AT, scrolled - SEC_LONG); dirty = true;
  if (!card.classList.contains('live') && !card.classList.contains('failed')) $('poster').style.opacity = 1 - ease(.1, .45, scrolled);
  for (const c of chaps) { const on = scrolled >= +c.dataset.from && scrolled < +c.dataset.to; if (c.classList.contains('on') !== on) { c.classList.toggle('on', on); c.inert = !on; } }
  const now = scrolled < .5 ? 0 : scrolled < 1.75 ? 1 : p < 2 ? 2 : p < EXPLODE_AT ? 3 : 4;
  reel.forEach((b, i) => { if ((b.getAttribute('aria-current') === 'true') === (i === now)) return; b.setAttribute('aria-current', i === now); if (i === now) $('reel').scrollTo({ left: b.offsetLeft - 40, behavior: 'smooth' }); });
}
addEventListener('scroll', onScroll, { passive: true });
addEventListener('resize', onScroll);
// One steady glide for the view buttons, whatever the distance. Any scroll or touch by the person ends it.
let glide = 0;
function glideTo(y) {
  cancelAnimationFrame(glide); if (still.matches) return scrollTo(0, y);
  const from = scrollY, t0 = performance.now(), T = 700 + 350 * Math.min(3, Math.abs(y - from) / screenful());
  const go = t => { const u = clamp((t - t0) / T); scrollTo({ top: from + (y - from) * ease(0, 1, u), behavior: 'instant' }); if (u < 1) glide = requestAnimationFrame(go); };
  glide = requestAnimationFrame(go);
}
for (const n of ['wheel', 'touchstart', 'keydown']) addEventListener(n, () => cancelAnimationFrame(glide), { passive: true });
for (const b of reel) b.onclick = () => glideTo(track.offsetTop + b.dataset.p * screenful());
onScroll();

{
  const box = $('skipIntro'), KEY = 'tf.skipIntro';                  // read by the script at the top of index.html
  try { box.checked = localStorage.getItem(KEY) === '1'; } catch {}
  box.onchange = () => { try { localStorage.setItem(KEY, box.checked ? '1' : '0'); } catch {} };
}

const press = (group, btn) => { for (const b of group.children) b.setAttribute('aria-pressed', b === btn); };

async function load() {
  const [buf, img] = await Promise.all([
    fetch(here('edmonton.bin')).then(r => { if (!r.ok) throw new Error('data ' + r.status); return r.arrayBuffer(); }),
    new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('detail image')); i.src = here('detail.webp'); }),
    modules(),
  ]);
  const zipped = new Uint8Array(buf, 0, 2);
  const raw = zipped[0] === 0x1f && zipped[1] === 0x8b ? await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : buf;
  const n = new Uint32Array(raw, 0, 1)[0], H = JSON.parse(new TextDecoder().decode(new Uint8Array(raw, 4, n)));
  const sec = (k, T, len) => new T(raw, 4 + n + H.secs[k][0], len);
  // planes: low bytes, high bytes, then zigzag back to signed (see tools/landing-bake.py)
  const signed = (k, len, n = 2) => { const p = sec(k, Uint8Array, len * n), o = new Int32Array(len); for (let i = 0; i < len; i++) { let u = p[i] | p[i + len] << 8; if (n > 2) u |= p[i + 2 * len] << 16; o[i] = u & 1 ? -(u + 1) / 2 : u / 2; } return o; };
  const undo = (src, scale) => { const o = new Float32Array(src.length); let a = 0; for (let i = 0; i < o.length; i++) { a += src[i]; o[i] = a * scale; } return o; };
  const { nx, ny } = H, zi = signed('z', nx * ny), z = new Float32Array(nx * ny);
  for (let j = 0, k = 0; j < ny; j++) for (let i = 0; i < nx; i++, k++) { zi[k] += (i ? zi[k - 1] : 0) + (j ? zi[k - nx] : 0) - (i && j ? zi[k - nx - 1] : 0); z[k] = zi[k] / H.q; }
  const z30 = Float32Array.from(sec('z30', Int16Array, H.n30[0] * H.n30[1]), v => v / H.q);
  const b = { x: undo(signed('bx', H.verts), .1), y: undo(signed('by', H.verts), .1), z: undo(signed('bz', H.verts), .1) };
  const df = signed('bf', H.tris * 3, 3), f = new Uint32Array(df.length); for (let i = 0, a = 0; i < f.length; i++) f[i] = a += df[i];
  const t = { x: undo(signed('tx', H.trees), 2), z: undo(signed('tz', H.trees), 2), h: Float32Array.from(sec('th', Uint8Array, H.trees), v => v / 4) };
  // three grey tiles to one texture: east, south, water
  const w = img.naturalWidth, h = img.naturalHeight / 3, c = document.createElement('canvas'); c.width = w; c.height = h * 3;
  const cx = c.getContext('2d', { willReadFrequently: true }); cx.drawImage(img, 0, 0);
  const px = cx.getImageData(0, 0, w, h * 3).data, tex = new Uint8Array(w * h * 4), N = w * h;
  for (let i = 0; i < N; i++) { tex[4 * i] = px[4 * i]; tex[4 * i + 1] = px[4 * (i + N)]; tex[4 * i + 2] = px[4 * (i + 2 * N)]; tex[4 * i + 3] = 255; }
  const bv = sec('bv', Uint16Array, H.buildings), bk = sec('bk', Uint8Array, H.buildings);
  return { H, z, z30, b, f, t, tex, w, h, bv, bk };
}

function start({ H, z, z30, b, f, t, tex, w, h, bv, bk }) {
  const { nx, ny, cell } = H, W = nx * cell, D = ny * cell, BASE = -16;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, stencil: false, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = true;
  // Tone mapping is the tool's, for Realistic only: every other material opts out, so switching looks compiles nothing.
  renderer.localClippingEnabled = true;                              // the Section view cuts the ground open
  renderer.toneMapping = THREE.AgXToneMapping; renderer.toneMappingExposure = 1.3;
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(30, 1, 20, 30000), world = new THREE.Group();
  scene.add(world);
  const sun = new THREE.DirectionalLight(), sky = new THREE.HemisphereLight();
  const SUN = new THREE.Vector3(-2600, 1700, -1500); sun.position.copy(SUN); sun.castShadow = true;
  sun.color.set('#fff3df'); sun.intensity = 2.7; sky.color.set('#e6f0f5'); sky.groundColor.set('#a9aea6'); sky.intensity = 1.35; sun.shadow.mapSize.set(small ? 2048 : 4096, small ? 2048 : 4096);
  Object.assign(sun.shadow.camera, { left: -1900, right: 1900, top: 1500, bottom: -1500, near: 300, far: 7000 }); sun.shadow.normalBias = 6; sun.shadow.bias = -.0004;
  scene.add(sun, sky);
  // Realistic: the tool's late afternoon light, with its own sun and shadow so the two looks can fade into each other.
  const LIGHT = daylight('warm', W, small ? 2048 : 4096), sun2 = new THREE.DirectionalLight(LIGHT.sun, LIGHT.intensity), sky2 = new THREE.HemisphereLight(LIGHT.sky, LIGHT.ground, LIGHT.fill);
  const alt2 = LIGHT.angle * Math.PI / 180, dir2 = new THREE.Vector3(Math.sin(225 * Math.PI / 180) * Math.cos(alt2), Math.sin(alt2), -Math.cos(225 * Math.PI / 180) * Math.cos(alt2)).normalize();
  sun2.position.copy(dir2).multiplyScalar(4300); sun2.castShadow = true; sun2.shadow.mapSize.copy(sun.shadow.mapSize); sun2.shadow.bias = LIGHT.bias; sun2.shadow.normalBias = LIGHT.normalBias; sun2.shadow.radius = 2.2;
  Object.assign(sun2.shadow.camera, { left: -1850, right: 1850, top: 1250, bottom: -1250, near: 300, far: 8000 }); sun2.visible = sky2.visible = false; scene.add(sun2, sky2);
  const haze = new THREE.FogExp2(LIGHT.haze, fogDensity(W) * .55);

  const ground = (x, y) => { const fx = clamp(x / cell - .5, 0, nx - 1.001), fy = clamp(y / cell - .5, 0, ny - 1.001), i = fx | 0, j = fy | 0, a = fx - i, c = fy - j, k = j * nx + i; return mix(mix(z[k], z[k + 1], a), mix(z[k + nx], z[k + nx + 1], a), c); };

  // ---------- materials ----------
  const detail = new THREE.DataTexture(tex, w, h); detail.magFilter = THREE.LinearFilter; detail.minFilter = THREE.LinearMipmapLinearFilter; detail.generateMipmaps = true; detail.anisotropy = 8; detail.needsUpdate = true;
  const U = { detail: { value: detail }, ve: { value: 2 }, look: { value: 0 }, lookWas: { value: 0 }, lookT: { value: 1 }, grow: { value: 1 }, plan: { value: 0 }, iv: { value: 5 }, size: { value: new THREE.Vector2(W, D) }, zb: { value: H.zb }, cutP: { value: new THREE.Vector3(0, 1, 1e6) } };
  // Section cut: ground in front of this plane is not drawn; buildings and trees near it or in front of it sink away.
  const cutPlane = new THREE.Plane(new THREE.Vector3(0, 0, -1), 1e6), KEEP = 'uniform vec3 cutP; float kept(vec2 c,float r){return smoothstep(r+4.,r+34.,cutP.z-dot(cutP.xy,c));}\n';
  const RAMP = `const vec3 R[5]=vec3[5](vec3(.20,.36,.31),vec3(.42,.55,.36),vec3(.72,.69,.48),vec3(.78,.63,.47),vec3(.91,.89,.85));
    vec3 ramp(float t){float f=clamp(t,0.,1.)*4.;int i=int(min(floor(f),3.));return mix(R[i],R[i+1],f-float(i));}`;
  const SLOPES = [[.86, .88, .80], [.62, .75, .40], [.95, .78, .30], [.90, .50, .17], [.78, .18, .12], [.40, .06, .10]];
  function terrainMaterial(fine) {
    const m = new THREE.MeshLambertMaterial({ toneMapped: false, color: 0xffffff, clippingPlanes: [cutPlane] });
    m.customProgramCacheKey = () => 'terrain' + fine;
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, U);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vP; varying vec3 vN0;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP=position; vN0=normal;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vP; varying vec3 vN0; uniform sampler2D detail; uniform float ve,look,lookWas,lookT,plan,iv,zb; uniform vec2 size; vec3 gN; vec3 gT; ${RAMP}
        vec3 slopeC(float d){return ${SLOPES.map((c, i) => (i < 5 ? `d<${[5, 15, 25, 35, 45][i]}.?` : '') + `vec3(${c.map(v => v.toFixed(3))})`).join(':')};}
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
  // Realistic ground: the tool's soil, photo and water (realistic.js groundMaterial), on this page's data.
  const blank = new THREE.DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1); blank.needsUpdate = true;
  const RU = { photo: { value: blank }, photoOn: { value: 0 }, horizon: { value: new THREE.Color(LIGHT.haze) }, sunDir: { value: dir2 }, sunColor: { value: new THREE.Color(LIGHT.sun) } };
  const groundReal = new THREE.MeshStandardMaterial({ roughness: .89, clippingPlanes: [cutPlane] });
  groundReal.onBeforeCompile = s => {
    Object.assign(s.uniforms, { detail: U.detail, ve: U.ve, size: U.size }, RU);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP=position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vP; uniform sampler2D detail, photo; uniform float ve, photoOn; uniform vec2 size; uniform vec3 horizon, sunDir, sunColor; vec3 gN; float wet, waves, ripple; ${noise}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec2 guv=(vP.xz+size*.5)/size, p=vP.xz; vec3 gT=texture2D(detail,guv).rgb; vec2 gq=gT.rg*2.-1.; gN=vec3(gq.x,sqrt(max(.02,1.-dot(gq,gq))),gq.y);
        wet=smoothstep(.35,.75,gT.b); float patches=grain(p*.095), rock=smoothstep(.08,.34,1.-gN.y+.06*(patches-.5)), px=max(length(fwidth(p)),.001), rAA=1.-smoothstep(.25,1.2,px);
        vec3 soil=mix(vec3(.19,.119,.073),vec3(.145,.214,.081),smoothstep(.18,.47,patches)); soil=mix(soil,vec3(.235,.218,.196),rock*.7);
        soil=mix(soil,texture2D(photo,guv).rgb,.88*photoOn); soil*=.92+.14*patches;
        waves=grain(vec2(p.x*.05,p.y*.02)+patches*2.); ripple=mix(.5,grain(vec2(p.x*3.6-p.y*.8,p.y*2.4+p.x*.6)),rAA);
        diffuseColor.rgb=mix(soil,mix(vec3(.030,.098,.118),vec3(.060,.165,.185),.35+.45*waves),wet);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.12+.10*waves,wet);')
      .replace('#include <normal_fragment_begin>', `vec3 wN=normalize(mix(vec3(gN.x*ve,gN.y,gN.z*ve),vec3((waves-.5)*.05,1.,(ripple-.5)*.05),wet)); vec3 normal=normalize((viewMatrix*vec4(wN,0.)).xyz); vec3 nonPerturbedNormal=normal;`)
      .replace('#include <opaque_fragment>', `if(wet>.01){
          vec3 eye=normalize(vViewPosition), ray=normalize(inverseTransformDirection(reflect(-eye,normal),viewMatrix));
          float fres=.035+.965*pow(1.-clamp(abs(dot(eye,normal)),0.,1.),4.5); vec3 zen=mix(vec3(.06,.19,.37),horizon,.24);
          vec3 ref=mix(horizon*1.02,zen,smoothstep(-.02,.52,ray.y))*(.84+.24*grain(ray.xz*3.2+p*.006)); float al=max(dot(ray,sunDir),0.);
          ref+=sunColor*(pow(al,84.)*1.15+pow(al,14.)*.22)*(.75+.5*ripple); outgoingLight=mix(outgoingLight,ref,clamp(wet*(.16+.72*fres),0.,.86)); }
        #include <opaque_fragment>`);
  };
  const wallReal = new THREE.MeshStandardMaterial({ color: 0x5b5148, roughness: .95, side: THREE.DoubleSide, clippingPlanes: [cutPlane] });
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
  const wallMat = new THREE.MeshLambertMaterial({ toneMapped: false, color: new THREE.Color().setRGB(.30, .35, .38), side: THREE.DoubleSide, clippingPlanes: [cutPlane] });
  const step = small ? 2 : 1, gx = Math.floor((nx - 1) / step) + 1, gy = Math.floor((ny - 1) / step) + 1;
  const lidar = surface(gx, gy, cell * step, cell * step, (i, j) => z[j * step * nx + i * step], cell / 2, cell / 2, terrainMaterial(true));
  const s3 = H.s30 * cell, coarse = surface(H.n30[0], H.n30[1], s3, s3, (i, j) => z30[j * H.n30[0] + i], cell / 2, cell / 2, terrainMaterial(false));
  lidar.children[0].castShadow = true;
  world.add(lidar);                                                  // the 30 m model joins once the first picture is up

  // ---------- buildings and trees: rise from the ground with U.grow ----------
  // Ground is stretched by the Height slider; buildings and trees keep their true height.
  const cover = new THREE.Group(), plain = [], facades = [], later = []; world.add(cover); let paintRoofs = null;
  const depth = (head, body) => { const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); m.customProgramCacheKey = () => body; m.onBeforeCompile = s => { s.uniforms.ve = U.ve; s.uniforms.cutP = U.cutP; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + KEEP + head).replace('#include <begin_vertex>', body); }; return m; };
  {
    const pos = new Float32Array(H.verts * 3), gy0 = new Float32Array(H.verts), own = new Uint16Array(H.verts), mid = new Float32Array(H.verts * 3);
    for (let k = 0, i = 0; k < H.buildings; k++) {                      // each building's middle and reach, so it sinks as one piece
      let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; const from = i, end = i + bv[k]; for (; i < end; i++) { own[i] = k; x0 = Math.min(x0, b.x[i]); x1 = Math.max(x1, b.x[i]); y0 = Math.min(y0, b.z[i]); y1 = Math.max(y1, b.z[i]); }
      for (let j = from; j < end; j++) { mid[3 * j] = (x0 + x1) / 2 - W / 2; mid[3 * j + 1] = (y0 + y1) / 2 - D / 2; mid[3 * j + 2] = Math.hypot(x1 - x0, y1 - y0) / 2; }
    }
    for (let i = 0; i < H.verts; i++) { pos[3 * i] = b.x[i] - W / 2; pos[3 * i + 1] = b.y[i]; pos[3 * i + 2] = b.z[i] - D / 2; gy0[i] = ground(b.x[i], b.z[i]) - 1.5; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('gy', new THREE.BufferAttribute(gy0, 1)); g.setAttribute('mid', new THREE.BufferAttribute(mid, 3)); g.setIndex(new THREE.BufferAttribute(f, 1));
    const m = new THREE.MeshLambertMaterial({ toneMapped: false, color: new THREE.Color().setRGB(.93, .92, .89), flatShading: true, side: THREE.DoubleSide });
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, U);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float gy; attribute vec3 mid; uniform float grow,ve;\n' + KEEP).replace('#include <begin_vertex>', 'float up=grow*kept(mid.xy,mid.z); vec3 transformed=position; transformed.y=gy+(position.y-gy)*up/ve-(1.-up)*3.; if(up<.002) transformed=vec3(0.,-9e3,0.);');
    };
    const mesh = new THREE.Mesh(g, m); mesh.castShadow = mesh.receiveShadow = true; cover.add(mesh); plain.push(mesh);
    mesh.customDepthMaterial = depth('attribute float gy; attribute vec3 mid; uniform float ve;', 'float up=kept(mid.xy,mid.z); vec3 transformed=position; transformed.y=gy+(position.y-gy)*up/ve-(1.-up)*3.; if(up<.002) transformed=vec3(0.,-9e3,0.);');
    // Realistic: the tool's facades. Flat faces, each with its height above ground, style and tone. Made after the page is up.
    later.push(() => {
    const n = f.length, P3 = new Float32Array(n * 3), N3 = new Float32Array(n * 3), D3 = new Float32Array(n * 3), G1 = new Float32Array(n), T1 = new Uint8Array(n), M3 = new Float32Array(n * 3), low = new Float32Array(H.buildings), v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()], e1 = new THREE.Vector3(), e2 = new THREE.Vector3();
    for (let k = 0, i = 0; k < H.buildings; k++) { let m = 1e9; for (const e = i + bv[k]; i < e; i++) m = Math.min(m, b.y[i]); low[k] = m + 1; }
    for (let i = 0; i < n; i += 3) {
      for (let c = 0; c < 3; c++) v[c].fromArray(pos, 3 * f[i + c]);
      e1.subVectors(v[1], v[0]); e2.subVectors(v[2], v[0]); e1.cross(e2).normalize(); const k = own[f[i]], tone = Math.imul(k + 7, 2654435761) >>> 24;
      for (let c = 0; c < 3; c++) { const q = i + c; v[c].toArray(P3, 3 * q); e1.toArray(N3, 3 * q); D3[3 * q] = v[c].y - low[k]; D3[3 * q + 1] = bk[k]; G1[q] = gy0[f[q]]; T1[q] = tone; for (let h = 0; h < 3; h++) M3[3 * q + h] = mid[3 * f[q] + h]; }
    }
    const rg = new THREE.BufferGeometry(), roof = new THREE.BufferAttribute(new Uint8Array(n * 3).fill(255), 3, true);
    rg.setAttribute('position', new THREE.BufferAttribute(P3, 3)); rg.setAttribute('normal', new THREE.BufferAttribute(N3, 3)); rg.setAttribute('details', new THREE.BufferAttribute(D3, 3)); rg.setAttribute('gy', new THREE.BufferAttribute(G1, 1)); rg.setAttribute('mid', new THREE.BufferAttribute(M3, 3)); rg.setAttribute('finishTone', new THREE.BufferAttribute(T1, 1, true)); rg.setAttribute('rcol', roof);
    const fm = buildingMaterial(), tool = fm.onBeforeCompile; fm.userData.horizon.value.setHex(LIGHT.haze); fm.userData.sunColor.value.setHex(LIGHT.sun); fm.userData.sunDir.value.copy(dir2);
    fm.onBeforeCompile = s => { tool(s); s.uniforms.grow = U.grow; s.uniforms.ve = U.ve; s.uniforms.cutP = U.cutP; s.vertexShader = 'attribute float gy; attribute vec3 mid; uniform float grow,ve;\n' + KEEP + s.vertexShader.replace('#include <begin_vertex>', 'float up=grow*kept(mid.xy,mid.z); vec3 transformed=position; transformed.y=gy+(position.y-gy)*up/ve-(1.-up)*3.; if(up<.002) transformed=vec3(0.,-9e3,0.);'); };
    const rm = new THREE.Mesh(rg, fm); rm.castShadow = rm.receiveShadow = true; rm.visible = false; cover.add(rm); facades.push(rm);
    // roof colours from the photo, one per building, once it has arrived
    paintRoofs = ({ roofs, sw, sh }) => {
      const c = new THREE.Color(), sum = new Float32Array(H.buildings * 4), a = roof.array;
      for (let i = 0; i < H.verts; i++) { const x = clamp(b.x[i] / W * sw | 0, 0, sw - 1), y = clamp(b.z[i] / D * sh | 0, 0, sh - 1), o = 4 * (y * sw + x), k = 4 * own[i]; sum[k] += roofs[o]; sum[k + 1] += roofs[o + 1]; sum[k + 2] += roofs[o + 2]; sum[k + 3]++; }
      for (let i = 0; i < n; i++) { const k = 4 * own[f[i]], m = sum[k + 3] || 1; c.setRGB(sum[k] / m / 255, sum[k + 1] / m / 255, sum[k + 2] / m / 255, THREE.SRGBColorSpace); a[3 * i] = c.r * 255; a[3 * i + 1] = c.g * 255; a[3 * i + 2] = c.b * 255; }
      roof.needsUpdate = true;
    };
    rm.customDepthMaterial = mesh.customDepthMaterial;
    });
  }
  {
    const g = new THREE.IcosahedronGeometry(1, small ? 0 : 1).translate(0, 1.05, 0), m = new THREE.MeshLambertMaterial({ toneMapped: false, color: 0xffffff, flatShading: true });
    m.onBeforeCompile = s => { s.uniforms.grow = U.grow; s.uniforms.ve = U.ve; s.uniforms.cutP = U.cutP; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float grow,ve;\n' + KEEP).replace('#include <begin_vertex>', 'vec3 transformed=position*grow*kept(instanceMatrix[3].xz,5.); transformed.y/=ve;'); };
    const mesh = new THREE.InstancedMesh(g, m, H.trees), M = new THREE.Matrix4(), c = new THREE.Color(), real = new Float32Array(H.trees * 3);
    for (let i = 0; i < H.trees; i++) {
      const x = t.x[i], y = t.z[i], hh = t.h[i], r = clamp(hh * .3, 1.8, 5), v = Math.sin(i * 12.9) * .5 + .5;
      M.makeScale(r, hh * .46, r); M.setPosition(x - W / 2, ground(x, y), y - D / 2); mesh.setMatrixAt(i, M);
      mesh.setColorAt(i, c.setHSL(.27 + v * .06, .2 + v * .1, .27 + v * .1));
      c.setHSL(...treeTint(Math.sin(i * 78.2) > .35, v, hh, 53.5, 640)); c.toArray(real, 3 * i);
    }
    // same trees for Realistic, in the tool's colours; both sets share one shape and one set of positions
    const rm = new THREE.MeshStandardMaterial({ roughness: .95, flatShading: true }); rm.onBeforeCompile = m.onBeforeCompile;
    later.push(() => {
    const twin = new THREE.InstancedMesh(g, rm, H.trees); twin.instanceMatrix = mesh.instanceMatrix; twin.instanceColor = new THREE.InstancedBufferAttribute(real, 3); twin.castShadow = twin.receiveShadow = true; twin.visible = false; cover.add(twin); twin.customDepthMaterial = mesh.customDepthMaterial; facades.push(twin); });
    plain.push(mesh);
    mesh.castShadow = true; mesh.receiveShadow = true; cover.add(mesh);
    mesh.customDepthMaterial = depth('uniform float ve;', 'vec3 transformed=position*kept(instanceMatrix[3].xz,5.); transformed.y/=ve;');
  }

  // ---------- contour sheets: cut in a worker, sent to the graphics card before they are needed ----------
  const stack = new THREE.Group(); scene.add(stack);
  const SIZE = Math.max(W, D), packs = {}; let pack = null, wantIv = 5;
  const worker = new Worker(here('sheets-worker.js'), { type: 'module' });
  worker.postMessage({ g: { z: Float32Array.from(z, v => v + H.zb), nx, ny, cell } });
  const cells = small ? 240 : 360;
  let ask = iv => worker.postMessage({ iv, maxCells: cells });
  worker.onerror = () => {                                            // no worker here: cut them on this thread instead
    if (ask.here) return; const g = { z: Float32Array.from(z, v => v + H.zb), nx, ny, cell };
    ask = iv => setTimeout(() => worker.onmessage({ data: { iv, c: contourSheets(g, { interval: iv, maxCells: cells, maxSheets: 40 }) } })); ask.here = true; if (asked) ask(wantIv);
  };
  let asked = false;
  worker.onmessage = ({ data: { iv, c } }) => {
    const root = new THREE.Group(), n = c.sheets.length, uni = sheetUniforms(THREE, c); uni.uCount.value = n;
    const line = new THREE.LineBasicMaterial({ toneMapped: false, color: 0x24343b, transparent: true });
    const list = c.sheets.map((s, k) => {
      const g = new THREE.Group(), geo = new THREE.BufferGeometry(), lg = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(s.pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(s.nor, 3)); lg.setAttribute('position', new THREE.BufferAttribute(s.lines, 3));
      const mat = sheetMaterial(THREE, uni, k); mat.toneMapped = false; mat.color.setRGB(...bandColour(k, n), THREE.SRGBColorSpace);
      const mesh = new THREE.Mesh(geo, mat), lines = new THREE.LineSegments(lg, line); g.add(mesh, lines); g.frustumCulled = false; root.add(g);
      return { g, mesh, lines, box: s.box, slot: Math.min(MAX_SHEETS - 1, Math.round((s.level - c.first) / c.interval)) };
    });
    // the tool's sizes: card about a hundredth of the model wide, gaps opening to about half the model's width in all
    const wide = smooth((c.edgeShare - .2) / .35), pitch = Math.min(.046, (.5 - .08 * wide) / Math.max(1, n - 1)), thick = Math.min(.0105, pitch * .28);
    packs[iv] = { iv, root, list, n, uni, line, thick: SIZE * thick, gap: x => 2 * x * SIZE * (pitch - thick) };
    stack.add(root); warm(root);
    if (iv === wantIv) use(iv);
    const next = [5, 2, 10].find(v => !packs[v]); if (next) setTimeout(() => ask(next), 400);
  };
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

  // ---------- Realistic: a second set of materials and light. The two looks are both drawn while one fades into the other ----------
  const plainGround = lidar.children[0].material, realShadow = { ve: 0 };
  let realOn = false, realReady = false, realFade = 1, realWanted = false;
  function dress(real) {
    for (const m of plain) m.visible = !real; for (const m of facades) m.visible = real;
    lidar.children[0].material = real ? groundReal : plainGround; lidar.children[1].material = real ? wallReal : wallMat;
    sun.visible = sky.visible = !real; sun2.visible = sky2.visible = real; scene.fog = real ? haze : null;
  }
  const held = new THREE.WebGLRenderTarget(4, 4, { samples: small ? 2 : 4, type: THREE.HalfFloatType });
  const veil = [true, false].map(toneMapped => new THREE.ShaderMaterial({ toneMapped, transparent: true, depthTest: false, depthWrite: false, uniforms: { t: { value: held.texture }, k: { value: 1 } },
    vertexShader: 'varying vec2 u; void main(){ u=uv; gl_Position=vec4(position.xy,0.,1.); }',
    fragmentShader: 'uniform sampler2D t; uniform float k; varying vec2 u; void main(){ vec4 c=texture2D(t,u); gl_FragColor=vec4(c.rgb/max(c.a,.001),c.a*k);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' }));
  const veilScene = new THREE.Scene(), veilMesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), veil[0]), veilCam = new THREE.Camera(); veilMesh.frustumCulled = false; veilScene.add(veilMesh);
  function drawFade() {                                              // old look under a fading veil, new look below it
    renderer.getDrawingBufferSize(sizeOf); if (held.width !== sizeOf.x || held.height !== sizeOf.y) held.setSize(sizeOf.x, sizeOf.y);
    dress(!realOn); renderer.setRenderTarget(held); renderer.clear(); renderer.render(scene, cam); renderer.setRenderTarget(null);
    dress(realOn); renderer.render(scene, cam);
    veilMesh.material = veil[realOn ? 1 : 0]; veilMesh.material.uniforms.k.value = 1 - ease(0, 1, realFade); renderer.autoClear = false; renderer.render(veilScene, veilCam); renderer.autoClear = true;
  }
  const sizeOf = new THREE.Vector2();
  function wantReal(on) { if (on === realOn) return; realOn = on; realFade = still.matches ? 1 : 0; $('sky').classList.toggle('on', on); dress(on); dirty = true; }
  canvas.addEventListener('webglcontextrestored', () => { shownVe = 0; realShadow.ve = 0; renderer.shadowMap.needsUpdate = true; dirty = true; });
  let photoAsked = false, photoTo = 0;
  function askPhoto() {
    if (photoAsked) return; photoAsked = true;
    const w = new Worker(here('photo-worker.js'), { type: 'module' });
    w.onmessage = ({ data }) => {
      w.terminate(); if (data.error) return console.warn('No aerial photo:', data.error);
      const t = new THREE.Texture(data.image); t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.needsUpdate = true;
      renderer.initTexture(t); RU.photo.value = t; paintRoofs(data); photoTo = 1; $('photoNote').hidden = false; dirty = true;
    };
    w.postMessage({ zoom: small ? 15 : 16 });
  }

  // ---------- state: everything that moves is a spring ----------
  const Q = { x: p, v: 0 }, P = { x: 0, v: 0 }, X = { x: .5, v: 0 }, G = { x: 1, v: 0 }, V = { x: 2, v: 0 }, YAW = { x: 0, v: 0 }, TIP = { x: 0, v: 0 };
  let opened = false, gapTo = .5, ve = 2, coverOn = true, cut = .5, yawTo = 0, tipTo = 0, cover3 = 0, touched = false, sway = 0, wasPast = p >= EXPLODE_AT;
  const setOpen = v => { opened = v; $('explodeBtn').setAttribute('aria-pressed', v); $('explodeBtn').textContent = v ? 'Put back' : 'Explode'; dirty = true; };

  // ---------- controls ----------
  for (const btn of $('looks').children) btn.onclick = () => {
    const real = btn.dataset.look === '3', was = realWanted; press($('looks'), btn); realWanted = real; if (real) { askPhoto(); readyRealistic(); }
    if (real !== was) { ve = real ? 1 : 2; $('ve').value = ve; $('veOut').textContent = ve + '×'; }   // Realistic starts at true height, as in the tool
    U.lookWas.value = U.look.value; U.look.value = real ? 0 : +btn.dataset.look; U.lookT.value = was || real ? 1 : 0; $('slopeKey').hidden = btn.dataset.look !== '2'; layout(); };
  // Legend colours are worked out from slopeC() in the terrain shader, so the key always matches the map.
  const key = c => { const k = new THREE.Color().setRGB(...c.map(v => v ** 1.6)); return '#' + k.getHexString(); };
  $('slopeKey').innerHTML = 'Slope, degrees ' + ['0 to 5', '5 to 15', '15 to 25', '25 to 35', '35 to 45', 'Over 45'].map((l, i) => `<span><i style="background:${key(SLOPES[i])}"></i>${l}</span>`).join('');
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

  // ---------- section line: A to A′ lies on the ground in every look, and both surfaces are drawn along it ----------
  const SEC = { x: 0, v: 0 }, ends = [[960, 860], [2520, 1560]], aim = ends.map(e => [...e]), pull = [0, 0, 0, 0], secA = $('secA'), secB = $('secB'), svg = $('secSvg');
  const near30 = (x, y) => { const s = H.s30 * cell, fx = clamp((x - cell / 2) / s, 0, H.n30[0] - 1.001), fy = clamp((y - cell / 2) / s, 0, H.n30[1] - 1.001), i = fx | 0, j = fy | 0, a = fx - i, k = j * H.n30[0] + i, w = H.n30[0]; return mix(mix(z30[k], z30[k + 1], a), mix(z30[k + w], z30[k + w + 1], a), fy - j); };
  let freeFor = null;
  const RIB = 700, ribbon = new THREE.Group(); let cutData = null, chart = null, reading = -1, lineOld = true, grabbed = false;
  const strips = [[small ? 26 : 13, 0xffffff, .85], [small ? 15 : 7, 0xc2257f, 1]].map(([half, color, opacity], n) => {
    const g = new THREE.BufferGeometry(), idx = new Uint16Array((RIB - 1) * 6); for (let i = 0, k = 0; i < RIB - 1; i++) { const a = 2 * i; idx.set([a, a + 1, a + 2, a + 2, a + 1, a + 3], k); k += 6; }
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(RIB * 6), 3)); g.setIndex(new THREE.BufferAttribute(idx, 1));
    const mat = o => new THREE.MeshBasicMaterial({ color, transparent: true, side: THREE.DoubleSide, toneMapped: false, fog: false, depthWrite: false, ...o }), solid = new THREE.Mesh(g, mat({ opacity })), faint = new THREE.Mesh(g, mat({ opacity: n ? .4 : 0, depthTest: false }));
    solid.renderOrder = 3 + n; faint.renderOrder = 2; for (const m of [solid, faint]) { m.frustumCulled = false; m.userData.full = m.material.opacity; if (m.userData.full) ribbon.add(m); } return { g, half };
  });
  world.add(ribbon);
  // The cut face: the ground's own profile, drawn on the model where it is cut open. Between A and A′ it carries the same
  // drawing as the chart: lidar line, dashed 30 m line, the gap between them, and a hairline every 10 m of height.
  const COLS = 900, face = (() => {
    const g = new THREE.BufferGeometry(), idx = new Uint16Array((COLS - 1) * 6); for (let i = 0, k = 0; i < COLS - 1; i++, k += 6) { const a = 2 * i; idx.set([a, a + 1, a + 2, a + 2, a + 1, a + 3], k); }
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(COLS * 6), 3)); g.setAttribute('along', new THREE.BufferAttribute(new Float32Array(COLS * 6), 3)); g.setIndex(new THREE.BufferAttribute(idx, 1));
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ side: THREE.DoubleSide, transparent: true, toneMapped: false, uniforms: { len: { value: 1 }, px: { value: 1 }, zb: U.zb, k: { value: 0 } },
      vertexShader: 'attribute vec3 along; varying vec3 a; varying float y; void main(){ a=along; y=position.y; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `uniform float len,px,zb,k; varying vec3 a; varying float y;
        vec3 c(float r,float g,float b){return pow(vec3(r,g,b)/255.,vec3(2.2));}
        float line(float f,float w){return 1.-smoothstep(w*px*.5-.5,w*px*.5+.5,abs(f)/max(fwidth(f),1e-5));}
        void main(){ float s=a.x,t=a.y,o=a.z, in_=smoothstep(-1.,1.,s)*smoothstep(-1.,1.,len-s)*k; vec3 amber=c(224.,164.,58.);
          if(y>t && in_<.5) discard;
          vec3 body=mix(c(233.,238.,229.),c(176.,192.,180.),clamp((60.-y)/76.,0.,1.));
          float lv=(y+zb)/10.; body=mix(body,c(29.,42.,49.),.16*(1.-smoothstep(px*.4,px*.4+1.,abs(fract(lv+.5)-.5)/max(fwidth(lv),1e-5))));
          if(y<=t && y>o) body=mix(body,amber,.55);
          vec3 col=mix(c(84.,96.,102.),body,in_); float al=y>t?.6*in_:1.; if(y>t) col=amber;
          float v=max(line(s,2.),line(s-len,2.))*step(y,t)*k; col=mix(col,c(194.,37.,127.),v);
          gl_FragColor=vec4(col,al);\n#include <colorspace_fragment>\n}` }));
    m.frustumCulled = false; m.visible = false; m.renderOrder = 1; world.add(m); return m;
  })();
  // Lines on the cut face keep one width on screen: each point is pushed out along the face by w, in the vertex shader.
  const faceLine = (color, width, dash) => {
    const g = new THREE.BufferGeometry(), idx = new Uint16Array((COLS - 1) * 6); for (let i = 0, k = 0; i < COLS - 1; i++, k += 6) { const a = 2 * i; idx.set([a, a + 1, a + 2, a + 2, a + 1, a + 3], k); }
    for (const n of ['position', 'out']) g.setAttribute(n, new THREE.BufferAttribute(new Float32Array(COLS * 6), 3)); g.setIndex(new THREE.BufferAttribute(idx, 1));
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ side: THREE.DoubleSide, transparent: true, depthWrite: false, depthTest: false, toneMapped: false, uniforms: { w: { value: 1 }, ve: U.ve, dir: { value: new THREE.Vector2() }, color: { value: new THREE.Color(color) }, k: { value: 1 }, dash: { value: 1 } },
      vertexShader: 'attribute vec3 out_; uniform float w,ve; uniform vec2 dir; varying float s,e; void main(){ s=out_.z; e=sign(out_.y+1e-6); vec3 p=position; p.xz+=dir*out_.x*w; p.y+=out_.y*w/ve; gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.); }'.replaceAll('out_', 'out0'),
      fragmentShader: `uniform vec3 color; uniform float k,dash; varying float s,e; void main(){ ${dash ? 'if(fract(s/dash)>.62) discard;' : ''} gl_FragColor=vec4(color,k*smoothstep(1.,.55,abs(e)));\n#include <colorspace_fragment>\n}` }));
    g.setAttribute('out0', g.attributes.out); g.deleteAttribute('out'); m.userData.width = width; m.frustumCulled = false; m.visible = false; m.renderOrder = dash ? 8 : 9; world.add(m); return m;
  };
  const line30 = faceLine('#b0691a', 2.6, true), lineTop = faceLine('#c2257f', 4.2, false), soft = new Float32Array(COLS);
  function layLine(m, at, len, ax, az, dx, dz, h) {                  // at(s): height. Slightly smoothed, so 4 m steps do not read as teeth
    const n = COLS, st = len / (n - 1), o = m.geometry.attributes.position.array, u = m.geometry.attributes.out0.array, raw = Float32Array.from({ length: n }, (_, i) => at(i * st)), q = Math.max(1, Math.round(5 / st));
    for (let i = 0; i < n; i++) { let t = 0, c = 0; for (let j = -2 * q; j <= 2 * q; j++) { const g = Math.exp(-.5 * (j / q) ** 2); t += g * raw[clamp(i + j, 0, n - 1)]; c += g; } soft[i] = t / c; }
    for (let i = 0, k = 0; i < n; i++, k += 6) { const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1), ds = (b - a) * st, dy = (soft[b] - soft[a]) * h, l = Math.hypot(ds, dy); for (const e of [0, 3]) { const g = e ? -1 : 1; o[k + e] = ax + dx * i * st; o[k + e + 1] = soft[i]; o[k + e + 2] = az + dz * i * st; u[k + e] = -dy / l * g; u[k + e + 1] = ds / l * g; u[k + e + 2] = i * st; } }
    m.geometry.attributes.position.needsUpdate = m.geometry.attributes.out0.needsUpdate = true; m.material.uniforms.dir.value.set(dx, dz); m.material.uniforms.dash.value = Math.max(18, len / 60);
  }
  const FRONT = [0, 1]; let cutDrawn = '', oldShade = false;   // oldShade: shadows still show buildings the cut has moved
  function openCut(k) {                                              // k 0: whole model, 1: cut along the line. The cut runs in from the front edge
    const [a, b] = ends, len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, dx = (b[0] - a[0]) / len, dz = (b[1] - a[1]) / len, f = [-dz, dx], ax = a[0] - W / 2, az = a[1] - D / 2, at0 = f[0] * ax + f[1] * az;
    const front = Math.abs(f[0]) * W / 2 + Math.abs(f[1]) * D / 2 - at0, off = k <= 0 ? 1e6 : front * 1.01 * (1 - k), key = k <= 0 ? '' : [off.toFixed(1), k > .9, V.x.toFixed(2), ...a, ...b].join(); FRONT[0] = f[0]; FRONT[1] = f[1];
    face.visible = k > 0; const lit = ease(.9, 1, k), unit = views.section.half * 2 / ch; for (const m of [line30, lineTop]) { m.visible = lit > 0; m.material.uniforms.k.value = lit; m.material.uniforms.w.value = m.userData.width / 2 * unit; } face.material.uniforms.k.value = ease(.86, 1, k); face.material.uniforms.px.value = pxr; if (key === cutDrawn) return; cutDrawn = key; oldShade = true;
    cutPlane.normal.set(-f[0], 0, -f[1]); cutPlane.constant = at0 + off; U.cutP.value.set(f[0], f[1], at0 + off); if (k <= 0) return;
    let s0 = -1e5, s1 = 1e5; for (const [p, d, h] of [[ax + f[0] * off, dx, W / 2 - cell / 2], [az + f[1] * off, dz, D / 2 - cell / 2]]) { if (Math.abs(d) < 1e-6) { if (Math.abs(p) > h) s1 = -1e6; continue; } const q = [(-h - p) / d, (h - p) / d].sort((x, y) => x - y); s0 = Math.max(s0, q[0]); s1 = Math.min(s1, q[1]); }
    if (s1 <= s0) { face.visible = false; cutDrawn = 'none'; return; }
    const P_ = face.geometry.attributes.position, A_ = face.geometry.attributes.along, o = P_.array, l = A_.array;
    for (let i = 0, n = 0; i < COLS; i++, n += 6) { const s = mix(s0, s1, i / (COLS - 1)), x = ax + dx * s + f[0] * off, y = az + dz * s + f[1] * off, t = ground(x + W / 2, y + D / 2), c = near30(x + W / 2, y + D / 2); o[n] = o[n + 3] = x; o[n + 2] = o[n + 5] = y; o[n + 1] = Math.max(t, c) + 2.5; o[n + 4] = BASE; l[n] = l[n + 3] = s; l[n + 1] = l[n + 4] = t; l[n + 2] = l[n + 5] = c; }
    P_.needsUpdate = A_.needsUpdate = true; face.material.uniforms.len.value = len;
    if (lit > 0) { const h = V.x, X = s => ax + dx * s + W / 2, Y = s => az + dz * s + D / 2; layLine(line30, s => near30(X(s), Y(s)), len, ax, az, dx, dz, h); layLine(lineTop, s => ground(X(s), Y(s)), len, ax, az, dx, dz, h); }
  }
  // The view faces the cut, with A on the left as in the chart. It turns only after the ends are let go.
  let turnFrom = null, turn = 1;
  function sectionView() {
    const [a, b] = aim, len = Math.hypot(b[0] - a[0], b[1] - a[1]), f = [-(b[1] - a[1]) / len, (b[0] - a[0]) / len], L = f[0] * (a[0] - W / 2) + f[1] * (a[1] - D / 2), w = W / 2, d = D / 2, c = [[-w, -d], [w, -d], [w, d], [-w, d]], keep = [], h = secHeight(), pts = [];
    c.forEach((p, i) => { const q = c[(i + 1) % 4], u = L - f[0] * p[0] - f[1] * p[1], v = L - f[0] * q[0] - f[1] * q[1]; if (u >= 0) keep.push(p); if (u * v < 0) keep.push([mix(p[0], q[0], u / (u - v)), mix(p[1], q[1], u / (u - v))]); });
    for (const [x, y] of keep) pts.push([x, BASE * h, y], [x, 60 * h + 30, y]); const free = freeFor('cS'), box = $('secBox');
    const high = mix(.78, .5, clamp(((free[2] - free[0]) / Math.max(1, box.offsetTop - free[1]) - .9) / .9)), v = fit(pts, [0, 30 * h, 0], Math.atan2(f[0], f[1]), high, 24, [free[0], free[1], free[2], box.offsetTop - 22]); v.oy = mix(v.oy, v.sit, .8); return v;   // the cut sits just above its chart
  }
  const secHeight = () => ve * 1.8;                                  // taller here, so the cut is easy to read
  function faceCut() { if (!views) return; const now = sectionNow(); views.section = sectionView(); while (views.section.a - now.a > Math.PI) views.section.a -= 2 * Math.PI; while (now.a - views.section.a > Math.PI) views.section.a += 2 * Math.PI; turnFrom = now; turn = still.matches ? 1 : 0; dirty = true; }
  const sectionNow = () => turn < 1 && turnFrom ? blend(turnFrom, views.section, ease(0, 1, turn)) : views.section;
  function cutLine() {
    lineOld = false; const [a, b] = ends, len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx_ = -(b[1] - a[1]) / len, ny_ = (b[0] - a[0]) / len;
    strips.forEach(({ g, half }, n) => { const o = g.attributes.position.array; for (let i = 0, k = 0; i < RIB; i++) { const x = mix(a[0], b[0], i / (RIB - 1)), y = mix(a[1], b[1], i / (RIB - 1)); for (const s of [-half, half]) { const X = clamp(x + nx_ * s, 0, W), Y = clamp(y + ny_ * s, 0, D); o[k++] = X - W / 2; o[k++] = ground(X, Y) + 1.6 + n * .5; o[k++] = Y - D / 2; } } g.attributes.position.needsUpdate = true; });
    cutData = sampleSection(a, b, [(x, y) => ground(x, y) + H.zb, (x, y) => near30(x, y) + H.zb]); drawChart();
  }
  function drawChart() {
    if (!cutData || !svg.clientWidth) return; chart = drawSection(svg, cutData); reading = -1; $('secRead').textContent = chart ? `Heights drawn ${chart.times.toFixed(1)}×` : '';
    const [l, c] = cutData.rows.map(r => Math.round(steepest(r, cutData.step))); $('secSay').innerHTML = `Drag A or A′. Steepest 20 m on this line: <b>${l}°</b> in lidar, <b>${c}°</b> in the 30 m model.`;
  }
  new ResizeObserver(drawChart).observe(svg);
  const read = x => { if (!chart) return; reading = readSection(svg, cutData, chart, x); const i = reading, [a, b] = cutData.rows; $('secRead').textContent = i < 0 ? `Heights drawn ${chart.times.toFixed(1)}×` : `At ${Math.round(i * cutData.step)} m: lidar ${a[i].toFixed(1)} m, 30 m model ${b[i].toFixed(1)} m`; dirty = true; };
  svg.addEventListener('pointermove', e => read(e.clientX - svg.getBoundingClientRect().left)); for (const n of ['pointerleave', 'pointercancel']) svg.addEventListener(n, () => read(null));
  const caster = new THREE.Raycaster();
  function takeEnd(i, x, y) { const o = aim[1 - i]; x = clamp(x, 25, W - 25); y = clamp(y, 25, D - 25); if (Math.hypot(x - o[0], y - o[1]) < 120) return; aim[i] = [x, y]; dirty = true; }
  [secA, secB].forEach((el, i) => {
    let off = [0, 0]; el.addEventListener('pointerdown', e => { const r = el.getBoundingClientRect(); off = [e.clientX - r.left - r.width / 2, e.clientY - r.top - r.height / 2]; touched = grabbed = true; });
    drag(el, e => { const r = canvas.getBoundingClientRect(); caster.setFromCamera({ x: (e.clientX - off[0] - r.left) / r.width * 2 - 1, y: 1 - (e.clientY - off[1] - r.top) / r.height * 2 }, cam); const { origin: o, direction: d } = caster.ray, high = 75 * V.x; if (d.y > -.01) return; o.addScaledVector(d, (high - o.y) / d.y);
      const q = rayToGround(o, d, (x, y) => x < -W / 2 || y < -D / 2 || x > W / 2 || y > D / 2 ? 0 : ground(x + W / 2, y + D / 2) * V.x, (high + 90) / -d.y); if (q) takeEnd(i, q[0] + W / 2, q[1] + D / 2); }, () => { grabbed = false; faceCut(); });
    el.addEventListener('keydown', e => { const d = { ArrowLeft: [-20, 0], ArrowRight: [20, 0], ArrowUp: [0, -20], ArrowDown: [0, 20] }[e.key]; if (d) { e.preventDefault(); takeEnd(i, aim[i][0] + d[0], aim[i][1] + d[1]); faceCut(); } });
  });
  const over = (el, x, y, show) => { el.hidden = !show; if (!show) return; fv.set(x - W / 2, (ground(x, y) + 2) * V.x, y - D / 2).project(cam); el.style.transform = `translate(${((fv.x + 1) / 2 * cw).toFixed(1)}px,${((1 - fv.y) / 2 * ch).toFixed(1)}px)`; };
  function showSection(q) {
    const k = 1 - ease(.3, .6, q); ribbon.visible = k > 0; for (const m of ribbon.children) m.material.opacity = m.userData.full * k * (1 - ease(.75, 1, SEC.x)); if (SEC.x > .99) ribbon.visible = false;
    cam.updateMatrixWorld(); [secA, secB].forEach((el, i) => { over(el, ...ends[i], k > 0); el.style.opacity = k; el.inert = k < .5; }); over($('secDot'), ...(reading < 0 ? [0, 0] : cutData.at(reading)), k > 0 && reading >= 0);
  }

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
    return { a, e, half, fov, at, ox: (X0 + X1 - x0 - x1) / 2, oy: (Y0 + Y1 - y0 - y1) / 2, sit: Y0 - y0 };
  }
  function layout() {
    cw = canvas.clientWidth || 1; ch = canvas.clientHeight || 1;
    const box = (x0, z0, x1, z1, y) => [[x0, y, z0], [x1, y, z0], [x0, y, z1], [x1, y, z1]], w = W / 2, d = D / 2, side = (cw > 760 && cw / ch > 1.05) || (ch < 480 && cw / ch > 1.3), low = ch < 480;
    const key = $('slopeKey'), under = id => id === 'c0' && !key.hidden ? key.offsetHeight + 10 : 0;
    const free = (id, more = 0) => { const c = $(id); return side ? [c.offsetLeft + c.offsetWidth + more, low ? 62 : 84, cw - 26, ch - (low ? 16 : 40) - (low ? 0 : under(id) / 2)] : [14, c.offsetTop + c.offsetHeight + 14, cw - 14, ch - 74 - under(id)]; };
    const slab = [...box(-w, -d, w, d, BASE * 2), ...box(-w, -d, w, d, 124)], city = [...slab, [-300, 200, -600], [500, 230, -500]];
    const flat = box(-w, -d, w, d, 0), up = [...flat];
    if (pack) { const { top } = stackHeights(pack.n, 1, pack.thick, pack.gap(gapTo)); pack.list.forEach((s, k) => up.push(...box(...s.box, top[k]))); }
    const mid = up.at(-1)[1] * .4;
    views = [fit(city, [0, 40, 0], -.55, .5, 30, free('c0')), fit(slab, [0, 40, 0], .16, .74, 30, free('c1', -30)), fit(flat, [0, 0, 0], 0, 1.5699, 3, free('c2', 20)), fit(up, [0, mid, 0], .16, 34 * Math.PI / 180, 28, free('c2'))];
    freeFor = free; turn = 1; views.section = sectionView();
    renderer.setPixelRatio(pxr); renderer.setSize(cw, ch, false); dirty = true;
  }
  const blend = (A, B, t) => ({ a: mix(A.a, B.a, t), e: mix(A.e, B.e, t), half: A.half * (B.half / A.half) ** t, fov: mix(A.fov, B.fov, t), at: A.at.map((v, i) => mix(v, B.at[i], t)), ox: mix(A.ox, B.ox, t), oy: mix(A.oy, B.oy, t) });
  const fitAgain = new ResizeObserver(() => layout()); for (const id of ['card', 'c0', 'c1', 'c2', 'cS', 'secBox']) fitAgain.observe($(id));   // text that wraps moves the model too
  document.fonts?.ready.then(layout); layout();

  const SWAY = 1.5 * Math.PI / .22;                                 // ends at the far side of the swing, where it is standing still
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
    let moving = false; const cutTo = ease(.2, .7, scrolled) * (1 - ease(1.6, 2.05, scrolled));
    if (still.matches) { SEC.x = cutTo; SEC.v = 0; } else moving = run(SEC, cutTo, 9, 1, dt) || moving;
    if (still.matches) { Q.x = goal; Q.v = 0; } else moving = run(Q, goal, 9, 1, dt) || moving;
    const q = Q.x, ready = pack && q > 2.42 && cover3 >= .5;
    if (opened ? ready : true) moving = run(P, opened ? 1 : 0, opened ? 6 : p < 2.3 ? 9 : 4.6, opened ? .6 : .9, dt, 8e-4) || moving;
    if (!opened && P.x < .012) P.x = P.v = 0;
    moving = run(X, gapTo, 11, 1, dt) || moving;
    moving = run(G, coverOn && q < .5 && p < .5 ? 1 : 0, coverOn && p < .5 ? 5.5 : 8, coverOn && p < .5 ? .62 : 1, dt) || moving;
    moving = run(V, cutTo > .5 ? secHeight() : ve, 10, .7, dt) || moving; if (turn < 1) { turn = Math.min(1, turn + dt / .9); moving = true; }
    // both ends follow the finger on springs, and a new line settles instead of snapping
    for (let i = 0; i < 4; i++) { const e = ends[i >> 1], to = aim[i >> 1][i & 1], s = { x: e[i & 1], v: pull[i] }; if (s.x === to && !s.v) continue; if (still.matches) { s.x = to; s.v = 0; } else moving = run(s, to, 22, .7, dt, .3) || moving; e[i & 1] = clamp(s.x, 5, (i & 1 ? D : W) - 5); pull[i] = s.v; lineOld = true; }
    if (lineOld) { cutLine(); dirty = true; }
    if (p > .6 && !opened) yawTo = tipTo = 0;
    moving = run(YAW, yawTo, 10, 1, dt) || moving; moving = run(TIP, tipTo, 10, 1, dt) || moving;
    if (U.lookT.value < 1) { U.lookT.value = Math.min(1, U.lookT.value + dt * 3.5); moving = true; }
    const cover3To = pack && (q > 2.42 || P.x > 0) ? 1 : 0; if (cover3 !== cover3To) { cover3 = cover3To ? Math.min(1, cover3 + dt / .12) : Math.max(0, cover3 - dt / .12); moving = true; }
    wantReal(realWanted && realReady && p < .55 && q < .75);
    if (realFade < 1) { realFade = Math.min(1, realFade + dt / .45); moving = true; }
    if (RU.photoOn.value !== photoTo) { RU.photoOn.value = Math.min(1, RU.photoOn.value + dt / .5); moving = true; }
    if (!still.matches && !touched && q < .6 && sway < SWAY) { sway = Math.min(SWAY, sway + dt); moving = true; }   // one slow look round, then rest: an idle page should not run the graphics card
    if (!moving && oldShade) { oldShade = false; renderer.shadowMap.needsUpdate = true; dirty = true; }
    if (!moving && !dirty) { slow = 0; return; } dirty = false;
    // Drop resolution one step if this device misses frames for a while.
    slow = moving && real > 24 && real < 200 ? slow + 1 : Math.max(0, slow - .5); if (slow > 24 && pxr > 1) { pxr = Math.max(1, pxr * .8); slow = 0; layout(); }

    // ---------- camera ----------
    const f = smooth(P.x / .68); let c = q < 1.3 ? blend(views[0], views[1], ease(.25, 1, q)) : blend(views[1], views[2], ease(1.6, 2.4, q));
    if (SEC.x > 0) c = blend(c, sectionNow(), clamp(SEC.x)); if (f > 0) c = blend(c, views[3], f);
    const own = Math.max(1 - ease(.3, .9, q), f), a = c.a + YAW.x * own + Math.sin(sway * .22) * .16 * (1 - ease(.2, .9, q)) * (1 - clamp(SEC.x)), e = clamp(c.e + TIP.x * own, .12, 1.5699), d = c.half / Math.tan(c.fov * Math.PI / 360);
    cam.fov = c.fov; cam.aspect = cw / ch; cam.near = Math.max(5, d - 5000); cam.far = d + 6000; cam.setViewOffset(cw, ch, -c.ox * cw / 2, c.oy * ch / 2, cw, ch); stand(cam, c.at, a, e, d);

    openCut(q < .9 ? clamp(SEC.x) : 0); showSection(q);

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
    else { sun.position.copy(SUN); sun.shadow.intensity = .7 * clamp(grow); sun2.shadow.intensity = clamp(grow); }
    if (lit !== stackLit) { stackLit = lit; const s = lit ? 2300 : 1900; sc.left = -s; sc.right = s; sc.top = lit ? 2300 : 1500; sc.bottom = lit ? -1900 : -1500; sc.updateProjectionMatrix(); shownVe = 0; }
    if (lit ? P.x > 0 : !whole && grow > 0 && shownVe !== V.x && q < 1.7) { if (!lit) { shownVe = V.x; world.scale.y = V.x; } renderer.shadowMap.needsUpdate = true; }
    if (realOn && realShadow.ve !== V.x) { realShadow.ve = V.x; renderer.shadowMap.needsUpdate = true; }

    if (comparing) {
      // The line sweeps in from the left, then back out, so the change of model is never a jump.
      const x = Math.round(cw * cut * ease(.7, 1, q) * (1 - ease(1.6, 1.9, q))), had = cover.visible;
      renderer.setScissorTest(true);
      if (x > 0) { cover.visible = lidar.visible = false; coarse.visible = true; renderer.setScissor(0, 0, x, ch); renderer.render(scene, cam); cover.visible = had; }
      lidar.visible = true; coarse.visible = false; renderer.setScissor(x, 0, cw - x, ch); renderer.render(scene, cam); renderer.setScissorTest(false);
    } else { lidar.visible = true; coarse.visible = false; if (realFade < 1) drawFade(); else renderer.render(scene, cam); }
  }
  // First picture: only the shaders this view needs. The rest follows while the page is already in use, one piece at a
  // time: 30 m model, contour sheets, then Realistic. Asking for Realistic early moves it to the front.
  const quiet = () => new Promise(r => (window.requestIdleCallback || setTimeout)(r, { timeout: 400 }));
  const pixel = () => { renderer.setScissorTest(true); renderer.setScissor(0, 0, 1, 1); renderer.render(scene, cam); renderer.setScissorTest(false); dirty = true; };
  async function readyRealistic() {
    if (readyRealistic.p) return readyRealistic.p;
    return readyRealistic.p = (async () => {
      for (const make of later) { make(); await quiet(); }
      dress(true); const ready = renderer.compileAsync(scene, cam).catch(() => {}); dress(realOn); await ready; await quiet();
      for (const real of [true, false]) { dress(real); renderer.setRenderTarget(held); renderer.render(scene, cam); renderer.setRenderTarget(null); dress(realOn); await quiet(); }
      dress(true); renderer.shadowMap.needsUpdate = true; pixel(); dress(realOn); realReady = true; dirty = true;
    })();
  }
  renderer.compileAsync(scene, cam).catch(() => {}).then(async () => {
    renderer.render(scene, cam); last = performance.now(); requestAnimationFrame(frame);
    card.classList.add('live'); $('state').textContent = '';
    await quiet(); world.add(coarse); coarse.visible = true; const ready = renderer.compileAsync(scene, cam).catch(() => {}); coarse.visible = false; await ready;
    await quiet(); coarse.visible = true; pixel(); coarse.visible = false;
    asked = true; ask(5); await new Promise(r => setTimeout(r, 900)); if (!small) askPhoto(); await readyRealistic();
    if (!navigator.connection?.saveData) setTimeout(readyTool, 1500);
  });
}

// Fetch the tool's files while the person looks around, so START opens it at once.
async function readyTool() {
  const seen = new Set(), get = async (url, deep) => {
    if (seen.has(url)) return; seen.add(url);
    const text = await fetch(url, { priority: 'low' }).then(r => r.ok ? r.text() : ''); if (!deep) return;
    for (const [, u] of text.matchAll(/from\s*'(\.\/[^']+\.js[^']*)'/g)) await get(new URL(u, url).href, true);
  };
  try {
    const page = new URL('../dev.html', import.meta.url).href, html = await fetch(page, { priority: 'low' }).then(r => r.text());
    for (const [, u] of html.matchAll(/(?:src|href)="(\.\/[^"]+\.(?:js|css)[^"]*)"/g)) await get(new URL(u, page).href, /\.js/.test(u));
    await get(new URL(html.match(/['"](\.\/build-worker[^'"]*)/)?.[1] || './build-worker.js', page).href, false);
  } catch { /* only a head start */ }
}

load().then(start).catch(err => { console.error(err); card.classList.add('failed'); $('poster').style.opacity = ''; $('state').textContent = 'The 3D model could not load on this device. Terraform itself is one click away: press START.'; });
