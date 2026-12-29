import {cutPatch,patchHeight} from './detail-terrain.js?v=5.47.5';
import {bridgeOffsets} from './infrastructure.js?v=5.47.5';
import {SIDE,neighbourhood,cityQueue,cityTrees,placeCity,cityExclusions} from './city-stream.js?v=5.47.5';
import {regional} from './regional.js?v=5.47.5';
import {daylight,fogDensity,treeTint} from './lighting.js?v=5.47.5';
import {bindIdentify,KIND_NAME} from './viewer-identify.js?v=5.47.5';
import {roofColourOf,exg} from './roof-colour.js?v=5.47.5';
import {buildingBatches} from './building-batches.js?v=5.47.5';
import {attachDiagnostics,meshBytes} from './diagnostics.js?v=5.47.5';
import {renderBudget,motionScale} from './render-budget.js?v=5.47.5';
import { loadPacks, packModel } from './landmark-packs.js?v=5.47.5';
import {buildingGeometry,REALISTIC_LANDMARKS} from './building-mesh.js?v=5.47.5';
import {structModel,steelMat,V3} from './landmark-mesh.js?v=5.47.5';
import {paintLayers} from './terrain-paint.js?v=5.47.5';
import { coasters, removeKit } from './structures.js?v=5.47.5';
import { profile } from './profiles.js?v=5.47.5';
import { bindSection } from './cross-section.js?v=5.47.5';
import { projectRoutes } from './rides.js?v=5.47.5';
import {makeBridges} from './bridge-mesh.js?v=5.47.5';
import {collectTrees} from './tree-placement.js?v=5.47.5';
import { observationWheels, inside, siteLandmarks, LANDMARK_HEIGHTS } from './building-data.js?v=5.47.5';
import { groundMaterial, buildingMaterial, terrainShade, crownGeometry, branchGeometry, landmarkDetail, landmarkUniforms, fittings, rogersPlaceSigns, tankFarmDetail } from './realistic.js?v=5.47.5';
import { waterAt, matchesPipe, crossingsOf, polyOf, pipeKey, PIPE_SOURCE } from './map-tools.js?v=5.47.5';
import { autoInterval, contourSheets, partSheets, fieldAt, gridUV } from './contour-stack.js?v=5.47.5';
import { sheetUniforms, sheetMaterial, MAX_SHEETS } from './sheet-material.js?v=5.47.5';
import { sheetGrid, slopeRGBA, curvatureRGBA, SLOPE_CLASSES } from './layer-stack.js?v=5.47.5';
import { read as readMap, boxOf } from './ground-maps.js?v=5.47.5';
// Terraform 3D viewer: three.js scene for a built site — terrain, base, looks, views, grid, compare,
// roads / water / rights-of-way painted on the terrain, buildings, trees, ponds.
// createViewer() returns { setModel, setExtras, status, reloadContext, wake, model }.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CSS2DRenderer, CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import * as TC from './terrain-core.js?v=5.47.5';
import { $, fmt, work, hooks, VERSION } from './app-shared.js?v=5.47.5';
import { withContourLines, lineUniforms, hillshadeMaterial, shadeUniforms, setShade } from './look-shaders.js?v=5.47.5';
import { motion, makeDissolve, makeRise, shadowOf } from './smooth.js?v=5.47.5';
import { makePins } from './pins3d.js?v=5.47.5';
import { bindLabels } from './label-layer.js?v=5.47.5';
import { bindHandles, bindDial, sayLight } from './model-handles.js?v=5.47.5';

// Lazy loaders for optional overlays & 3D hazard/instrumentation modules (keeps initial startup lean).
const modP = {}, mod = {};
const loadMod = name => (modP[name] ??= import(`./${name}.js?v=${VERSION}`).then(m => (mod[name] = m)));
const inInSAR = f => !!f && TC.nearCanada(f) && f.lat <= 77;
const inFlood = f => !!f && TC.nearCanada(f);
const inGeology = f => !!f && TC.nearCanada(f);
const inAlberta = f => !!f && f.lat >= 48.95 && f.lat <= 60.05 && f.lon >= -120.05 && f.lon <= -109.95;
const inWetlands = f => !!f && TC.nearCanada(f);
const inPermafrost = f => !!f && TC.nearCanada(f) && f.lat >= 50;
const inWildfires = f => !!f && TC.nearCanada(f);

// Session LRU cache for slow government overlays keyed by (layer, site bbox) so rebuilds & revisits are instant.
const overlayCache = new Map();
const siteKey = g => `${g.frame.lat.toFixed(5)},${g.frame.lon.toFixed(5)},${Math.round(g.frame.width)},${Math.round(g.frame.height)},${g.frame.shape || 'rect'},${g.zone},${Math.round(g.x0)},${Math.round(g.y0)}`;
const getOverlay = (k, load) => {
  if (overlayCache.has(k)) { const v = overlayCache.get(k); overlayCache.delete(k); overlayCache.set(k, v); return Promise.resolve(v); }
  return load().then(v => {
    if (v && !v.failed?.length) {
      if (overlayCache.size >= 64) overlayCache.delete(overlayCache.keys().next().value);
      overlayCache.set(k, v);
    }
    return v;
  });
};

export function createViewer() {
  return (() => {
  const el = $('view3d');
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  const diagnostics = attachDiagnostics(renderer, VERSION, () => ({
    reflections:$('reflections').checked, view:look, shadows:$('shadows').value, daylight:$('daylight').value,
    compare:compareOn, buildingBatches:!!M?.batches,
    terrainBytes:meshBytes(M?.m),lastOrbit: M?.orbitStats, city:M?.cityStats,
    regional:M ? regional(M.g.frame) : false, cache:M?.g.fromStore || 'network',
    grid: M ? [M.g.nx,M.g.ny] : null, buildings: M?.ctx?.buildings?.base?.length ?? 0
  }));
  hooks.workerFailed = () => diagnostics.record('worker failed');
  let inMotion=false, interacting=false, lost=false;
  const budget=()=>renderBudget(el.clientWidth || innerWidth,el.clientHeight || innerHeight,devicePixelRatio,navigator.hardwareConcurrency,renderer.capabilities.maxTextureSize);
  let pixels=budget();
  renderer.setPixelRatio(pixels.still);
  renderer.domElement.addEventListener('webglcontextlost',event=>{
    event.preventDefault();
    diagnostics.record('graphics lost');
    diagnostics.frame(false);
    lost=true;
    status('3D graphics paused. Waiting for the browser to restore the display…');
  });
  renderer.domElement.addEventListener('webglcontextrestored',()=>{
    diagnostics.record('graphics restored');
    lost=false;
    renderer.shadowMap.autoUpdate=false;
    sun.shadow.map?.dispose();
    sun.shadow.map=null;
    status(null);
    resize();
    if (M && !M.preview) composeTextures();                          // a picture handed over in strips is not kept on the page
    dirty=true;
  });
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  // The sun is fixed to the model, so shadows change only when the scene does, not when the camera moves:
  // the shadow pass (every triangle again, into a 4096² map) runs only on frames marked dirty.
  renderer.shadowMap.autoUpdate = false;
  // Asking for shader errors makes the first use of each one wait for the graphics card. Only the tests need the answer.
  renderer.debug.checkShaderErrors = !!navigator.webdriver;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.AgXToneMapping; renderer.toneMappingExposure = 1.15;
  renderer.localClippingEnabled = true;
  el.appendChild(renderer.domElement);
  const labelR = new CSS2DRenderer(); labelR.domElement.className = 'labels'; el.appendChild(labelR.domElement);

  const scene = new THREE.Scene();
  const skyLight=new THREE.HemisphereLight(0xeef3f6, 0x5f6b72, 0.75);
  scene.add(skyLight);
  const sun = new THREE.DirectionalLight(0xfff6ea, 2.6);
  sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096); sun.shadow.bias = -0.0003; sun.shadow.normalBias = 1.5;
  scene.add(sun, sun.target);

  const persp = new THREE.PerspectiveCamera(35, 1, 1, 400000);
  const ortho = new THREE.OrthographicCamera(-1, 1, 1, -1, -400000, 400000);
  const ctlP = new OrbitControls(persp, renderer.domElement), ctlO = new OrbitControls(ortho, renderer.domElement);
  for (const c of [ctlP, ctlO]) { c.enableDamping = true; c.dampingFactor = 0.08; c.maxPolarAngle = Math.PI * 0.495; c.screenSpacePanning = true; c.addEventListener('change', () => cameraDirty = true); }
  for(const controls of [ctlP,ctlO]) {
    controls.addEventListener('start',()=>{interacting=true; dissolve.hurry(); if(controls===ctlP) seatPivot();});
    controls.addEventListener('end',()=>{
      interacting=false;
    });
  }
  // A drag up or down moves the camera over the ground, not up into the air, and as fast as the ground passes on screen.
  ctlP.screenSpacePanning=false;
  const panUp=ctlP._panUp;
  ctlP._panUp=function(distance,matrix) { panUp.call(this,this.screenSpacePanning ? distance : distance/Math.max(.3,Math.abs(matrix.elements[9])),matrix); };
  // The point the camera turns round and zooms to: the ground in the middle of the view. Without this it drifts into the
  // air or under a hill after a few pans, and the model then swings round nothing. Moving it along the line of sight
  // changes nothing on screen.
  const sight=new THREE.Vector3();
  function seatPivot() {
    if(!M || stackCam || cam!==persp) return;
    const p=persp.position, S=Math.max(M.m.width,M.m.depth); sight.subVectors(ctlP.target,p); const now=sight.length(); if(now<1e-3) return; sight.divideScalar(now);
    const gap=t=>{ const g=groundAt(p.x+sight.x*t,p.z+sight.z*t); return g===g ? p.y+sight.y*t-g*ex : NaN; };
    let hit=0,before=0; const end=Math.min(now*6,now+S*3), n=240;
    for(let i=1;i<=n;i++) { const t=end*(i/n)**1.5, q=gap(t); if(q<=0) { let a=before,b=t; for(let k=0;k<14;k++) { const c=(a+b)/2; if(gap(c)<=0) b=c; else a=c; } hit=b; break; } before=t; }
    if(!hit && sight.y<-.08) { const t=(M.m.relief*.5*ex-p.y)/sight.y; if(t>0 && t<now*3) hit=t; }   // beside the model: its middle height
    if(hit>2) ctlP.target.copy(p).addScaledVector(sight,hit);
  }
  // Keep the model within reach and the camera out of the ground.
  function keepNear() {
    if(!M || stackCam) return;
    const t=ctl.target, W=M.m.width*.6, D=M.m.depth*.6, dx=Math.max(-W,Math.min(W,t.x))-t.x, dz=Math.max(-D,Math.min(D,t.z))-t.z;
    if(dx || dz) { t.x+=dx; t.z+=dz; cam.position.x+=dx; cam.position.z+=dz; }
    if(cam!==persp) return;
    const g=groundAt(persp.position.x,persp.position.z), low=g*ex+Math.max(2,Math.min(12,persp.position.distanceTo(t)*.03));
    if(persp.position.y<low) { persp.position.y=low; persp.lookAt(t); }
  }
  // The depth range hugs the model. One that reaches from a metre to 400 km cannot tell a road from the ground under it a
  // few kilometres away, and the two flicker as the view turns.
  function fitDepth() {
    if(!M || stackCam || cam!==persp) return;
    const p=persp.position, S=Math.max(M.m.width,M.m.depth), out=(v,h)=>Math.max(0,Math.abs(v)-h), top=M.m.relief*ex+(M.tall ??= M.bldTop ? M.bldTop.reduce((a,b)=>Math.max(a,b),0)+60 : 0);
    const away=Math.hypot(out(p.x,M.m.width/2),out(p.z,M.m.depth/2),Math.max(0,p.y-top,M.m.base*ex-p.y)), g=groundAt(p.x,p.z);
    const near=Math.max(1,Math.min(400,away>0 ? away*.7 : 1, S), away>0 ? 0 : g===g ? Math.min(8,(p.y-g*ex)*.05) : 1), far=p.length()+S*3;
    if(near>persp.near*1.15 || near<persp.near*.98 || far>persp.far || far<persp.far*.5) { persp.near=near; persp.far=far*1.2; persp.updateProjectionMatrix(); }
  }
  // OrbitControls fires both start and end synchronously for each wheel tick.
  // Hold the motion budget through the burst without drawing idle frames.
  let wheelPending=false,wheelUntil=0;
  renderer.domElement.addEventListener('wheel',event=>{
    if(!ctl.enabled || !ctl.enableZoom || !event.deltaY) return;
    wheelPending=true;
    wheelUntil=performance.now()+150;
  },{passive:true});
  ctlO.enabled = false;
  let cam = persp, ctl = ctlP, view = 'persp', look = 'model', dirty = true, halfH = 1000, ex = 1.5;

  const group = new THREE.Group(); scene.add(group);                // terrain: scaled vertically by the exaggeration
  const things = new THREE.Group(); scene.add(things);              // buildings and trees: true height, placed on the exaggerated ground
  const stack = new THREE.Group(); stack.visible = false; scene.add(stack);   // exploded contour model: one sheet per band, shown in place of group and things
  const mkMats = () => ({
    model: painted(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, metalness: 0 })),
    imagery: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0 }),
    hillshade: hillshadeMaterial(),
    change: new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }),   // newer minus older, on hillshade
    insar: new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }),    // Sentinel-1 ground movement, on hillshade
    flood: new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }),    // NRCan flood susceptibility + archive extents, on hillshade
    geo: new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }),      // AGS / GSC surficial & bedrock geology, on hillshade
    wet: new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }),      // Canadian Wetland Inventory v3A (10 m), on hillshade
    pf: new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }),       // NRCan Permafrost Atlas, on hillshade
    ana: new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }),      // Local lidar slope angle / TWI, on hillshade
    wf: new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }),       // NRCan NBAC wildfire burn history, on hillshade
  });
  // The painted ground is a plain texture, and its colours are converted here. A colour-corrected (sRGB) texture says the
  // same, but some graphics drivers take five times as long to build its smaller sizes, which showed as a pause at every layer switch.
  const paintedTex = cv => { const t = canvasTex(cv); t.colorSpace = THREE.NoColorSpace; return t; };
  const painted = m => { m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', '#ifdef USE_MAP\n diffuseColor *= sRGBTransferEOTF(texture2D(map, vMapUv));\n#endif'); }; return m; };
  const mats = mkMats(), mats30 = mkMats();
  mats.realistic = groundMaterial();
  for (const set of [mats, mats30]) for (const [key, m] of Object.entries(set)) withContourLines(m, { key, strength: key === 'realistic' || key === 'imagery' ? 0.6 : 1 });
  const facadeMat = buildingMaterial();
  const surface = mats.realistic.userData.surface;
  const lightweight = innerWidth <= 760 || navigator.hardwareConcurrency <= 4;
  let lastScale = 1.5, realScale = 1, cameraDirty = true;
  const isReal = () => look === 'realistic';
  // Base walls: matt, so the sun's grazing edge stays soft on a round model. Their triangles wind inwards, so seen from
  // outside the normal is always turned; doing that for every pixel keeps specks off the steps of a circle's rim.
  const wallMat = new THREE.MeshLambertMaterial({ color: 0xc6c2b8, side: THREE.DoubleSide });
  wallMat.onBeforeCompile = sh => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '- 1.0'));
  };
  wallMat.customProgramCacheKey = () => 'base-walls';
  const bldMat = new THREE.MeshStandardMaterial({ color: 0xfbf9f4, roughness: 0.85, side: THREE.DoubleSide });
  // Roof colour: an rcol attribute per vertex (white = plain); faces that look up take it, walls a faint tint.
  bldMat.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 rcol; varying vec3 vRc; varying float vUp;')
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nvRc = rcol; vUp = objectNormal.y;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vRc; varying float vUp;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= mix(mix(vec3(1.0), vRc, 0.18), vRc, smoothstep(0.35, 0.6, abs(vUp)));');
  };
  const treeMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, flatShading: true });
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6b5a48, roughness: 1 });
  // Buildings and trees grow from the ground. Their shadows need the same change of shape.
  const rise = makeRise(() => { growThings(); forceShadow ||= brisk; shadowPending = dirty = true; }), bldShadow = rise.buildings(shadowOf()), treeShadow = rise.trees(shadowOf());
  for (const m of [bldMat, facadeMat]) rise.buildings(m); for (const m of [treeMat, trunkMat]) rise.trees(m);
  let M = null;
  const layers = { lines:true, labels:false, rides:true, buildings: true, trees: true, rails:true, tunnels:true, crossings:true, corridors:true, roads: true, roadStyle: 'auto', water: true, rows: true, landuse: true, power: true };

  const esc = v => String(v ?? '').replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
  function dispose() {
    if (!M) return;
    stopCity();
    clearTimeout(M.finishTimer);
    clearTimeout(exTimer); exTimer = 0;
    clearTimeout(resting); resting = 0;
    clearInterval(loadTick); clearTimeout(loadHide);
    wheelPending=false;
    wheelUntil=0;
    if (xray) setXray(false, { place: false });
    if (stackCam || animFrame || M.stack) finishStack();
    disposeStack();                                                  // finishStack keeps the contour sheets for this model; they go with it
    M.motionGeo?.dispose();
    M.wideGeo?.dispose();
    M.overviewGeo?.dispose();
    M.abort.abort();
    for (const o of [M.mesh, M.walls, M.bottom]) o?.geometry.dispose();
    $('xrayBtn').classList.add('hidden'); const ch = document.querySelector('[data-look="change"]'); if (ch) ch.disabled = true; $('insarPnl').classList.add('hidden'); insarOn = false; $('floodPnl').classList.add('hidden'); floodOn = false; $('geoPnl').classList.add('hidden'); geoOn = false; $('wetPnl').classList.add('hidden'); wetOn = false; $('pfPnl').classList.add('hidden'); pfOn = false;
    $('anaPnl').classList.add('hidden'); anaOn = false; $('wfPnl').classList.add('hidden'); wfOn = false;
    eqOn = false; $('eqTog').classList.remove('on'); $('eqNote').classList.add('hidden');
    damOn = false; $('damTog').classList.remove('on'); $('damNote').classList.add('hidden');
    stnOn = false; $('stnTog').classList.remove('on'); $('stnNote').classList.add('hidden');
    wellOn = false; $('wellTog').classList.remove('on'); $('wellNote').classList.add('hidden');
    syncAnalysisUI();
    disposeHazardGroup('seismicGrp'); disposeHazardGroup('damGrp'); disposeHazardGroup('stnGrp'); disposeHazardGroup('wellGrp');
    clearMarks();
    disposeTraffic();
    M.floodHist?.extent?.close?.();
    for (const entry of Object.values(M.geo || {})) { entry.data?.image?.close?.(); for (const bm of entry.data?.tileGrid?.bitmaps || []) bm?.close?.(); }
    for (const entry of Object.values(M.pf || {})) entry.data?.image?.close?.();
    for (const c of Object.values(M.cmpModels || {})) c.mesh.geometry.dispose();
    disposeSel();
    M.grid.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); if (o.isCSS2DObject) o.element.remove(); });
    for (const l of M.cmpLabels || []) l.element.remove();
    disposeBuildings(); disposeTrees();
    disposePipes(); disposePower(); disposeRails(); clearRides(); removeKit(M.transit); removeKit(M.walter); M.transit=M.walter=null; removeKit(M.suspension); M.suspension=null;
    disposeDetails();
    if (M.ownLines) { group.remove(M.ownLines); M.ownLines.geometry.dispose(); M.ownLines.material.dispose(); M.ownLines = null; }
    dissolve.end();
    surface.cover.value?.dispose(); surface.cover.value = null;
    surface.aerial.value = null; surface.usePhoto.value = false;
    for (const b of M.bridges || []) b.geometry.dispose();
    for (const o of M.structs || []) o.traverse(m => m.geometry?.dispose());
    group.clear(); things.clear();
    const maps=new Set();
    for(const mat of [...Object.values(mats),...Object.values(mats30)]) {
      if(mat.map) maps.add(mat.map);
      mat.map=null; mat.needsUpdate=true;
    }
    for(const map of maps) map.dispose();
    $('featureCard').hidden=true;
    M = null;
  }

  function niceStep(span) { for (const s of [25, 50, 100, 200, 250, 500, 1000, 2000]) if (span / s <= 6) return s; return 5000; }
  // A soft shadow under the block, so the model sits on something. One picture for a square site, one for a round one.
  const seats = {};
  function seatShadow(m, round) {
    const S = seats[round] ??= (() => {
      const c = Object.assign(document.createElement('canvas'), { width: 256, height: 256 }), x = c.getContext('2d');
      for (const [blur, dy, a] of [[46, 6, .55], [14, 2, .5]]) { x.shadowColor = `rgba(8,20,28,${a})`; x.shadowBlur = blur; x.shadowOffsetX = 1000; x.shadowOffsetY = dy; x.fillStyle = '#000'; x.beginPath(); if (round) x.arc(128 - 1000, 128, 78, 0, 7); else x.rect(50 - 1000, 50, 156, 156); x.fill(); }
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
      return { geo: new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), mat: new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, toneMapped: false, fog: false }) };
    })();
    const o = new THREE.Mesh(S.geo, S.mat), k = 256 / 156; o.scale.set(m.width * k, 1, m.depth * k); o.position.y = -Math.max(m.width, m.depth) * .002; o.renderOrder = -5; o.raycast = () => {}; return o;
  }
  function makeGrid(m) {
    const gr = new THREE.Group(), W = m.width, D = m.depth, step = niceStep(Math.max(W, D)), pad = step * 0.35;
    const pts = [], x0 = -W / 2, z1 = D / 2, y = m.base;
    for (let d = 0; d <= W + 1e-6; d += step) pts.push(x0 + d, y, -D / 2 - pad, x0 + d, y, z1 + pad);
    for (let d = 0; d <= D + 1e-6; d += step) pts.push(-W / 2 - pad, y, z1 - d, W / 2 + pad, y, z1 - d);
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    gr.add(new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: 0x7d8a91, transparent: true, opacity: 0.5 })));
    const label = (text, px, pz) => { const d = document.createElement('div'); d.className = 'lbl'; d.textContent = text; const o = new CSS2DObject(d); o.position.set(px, y, pz); gr.add(o); };
    const fmtD = d => d === 0 ? '0' : d >= 1000 ? `${fmt(d / 1000, d % 1000 ? 1 : 0)} km` : `${d} m`;
    for (let d = 0; d <= W + 1e-6; d += step) label(fmtD(d), x0 + d, z1 + pad * 1.6);
    for (let d = step; d <= D + 1e-6; d += step) label(fmtD(d), -W / 2 - pad * 1.9, z1 - d);
    return gr;
  }

  const sunAt = new THREE.Vector3();
  // Where the light comes from. Hillshade has its own, northwest and 45 degrees up as on printed maps. The other looks
  // share the sun; until the person moves it, Model keeps the map's northwest light and Realistic a late afternoon.
  const hsLight = { az: 315, alt: 45 }; let sunMoved = false;
  const coloured = () => isReal() || $('allLookLight').checked;
  const light = () => look === 'hillshade' ? { ...hsLight } : sunMoved || coloured() ? { az: +$('azimuth').value, alt: +$('sunAlt').value } : { az: 315, alt: 32 };
  function setLight(o) {
    const L = { ...light(), ...o };
    if (look === 'hillshade') { Object.assign(hsLight, L); if (o.az !== undefined) $('hsMany').checked = false; }
    else { sunMoved = true; $('azimuth').value = L.az; $('sunAlt').value = L.alt; $('daylight').value = o.day || (L.alt >= 45 ? 'high' : L.az < 180 ? 'low' : 'warm'); }
    placeSun();
  }
  const drawDial = bindDial($('dial'), { light, setLight });
  function sayLighting() {
    const hs = look === 'hillshade';
    for (const o of document.querySelectorAll('[data-light]')) o.hidden = (o.dataset.light === 'shade') !== hs;
    $('lightWhat').textContent = hs ? 'Hillshade light' : 'Sun'; $('lightPos').textContent = sayLight(light()); drawDial();
  }
  function placeSun() {
    setShade(hsLight.az, hsLight.alt, $('hsMany').checked); sayLighting();
    if (!M) return;
    const real = isReal(), useLight = coloured(), preset = $('daylight').value, quality = $('shadows').value;
    const S = Math.max(M.m.width, M.m.depth);
    const from = light(), az = from.az * Math.PI / 180;
    sun.castShadow = !useLight || quality !== 'off';
    const resolution=Math.min(renderer.capabilities.maxTextureSize,
      useLight && quality==='high' ? 4096 : quality==='low' || lightweight || M.preview ? 1024 : 2048);
    const tone=daylight(useLight ? preset : null,S,resolution);
    const alt=from.alt*Math.PI/180;
    sun.color.setHex(tone.sun);
    sun.intensity=tone.intensity;
    skyLight.color.setHex(tone.sky);
    skyLight.groundColor.setHex(tone.ground);
    skyLight.intensity=tone.fill;
    sun.shadow.bias=tone.bias;
    sun.shadow.normalBias=tone.normalBias;
    sun.shadow.radius=real ? 2.2 : 1;
    facadeMat.userData.reflectSky.value=$('reflections').checked;
    surface.reflectSky.value=$('reflections').checked;
    landmarkUniforms.reflectSky.value=$('reflections').checked;
    facadeMat.userData.horizon.value.setHex(tone.haze ?? 0xffffff);
    facadeMat.userData.sunColor.value.setHex(tone.sun);
    surface.horizon.value.setHex(tone.haze ?? 0xffffff);
    surface.sunColor.value.setHex(tone.sun);
    landmarkUniforms.horizon.value.setHex(tone.haze ?? 0xffffff);
    landmarkUniforms.sunColor.value.setHex(tone.sun);
    if (sun.shadow.mapSize.x !== resolution) {
      sun.shadow.map?.dispose(); sun.shadow.map = null;
      sun.shadow.mapSize.set(resolution,resolution);
    }
    scene.fog = real ? new THREE.FogExp2(tone.haze, fogDensity(S, regional(M.g.frame))) : null;
    el.classList.toggle('real',real);
    if (real) el.dataset.sky = preset; else delete el.dataset.sky;
    dirty = true;
    const dir = new THREE.Vector3(Math.sin(az) * Math.cos(alt), Math.sin(alt), -Math.cos(az) * Math.cos(alt)).normalize();
    facadeMat.userData.sunDir.value.copy(dir);
    surface.sunDir.value.copy(dir);
    landmarkUniforms.sunDir.value.copy(dir);
    sun.target.position.set(0, 0, 0); sun.position.copy(dir.multiplyScalar(S * 1.5)); sunAt.copy(sun.position);
    staleTop();
    const c = sun.shadow.camera, half = S * (stackCam ? 1 : 0.72); c.left = c.bottom = -half; c.right = c.top = half; c.near = 1; c.far = S * 4; c.updateProjectionMatrix();   // room for raised sheets
    if (stackCam) {                                                    // look or light changed while the model is apart
      restoreFog();
      if (scene.fog) { fogHeld.fog = scene.fog; fogHeld.base = scene.fog.density; scene.fog.density *= 1 - smooth(P / 0.68); }
      placeStack();
    }
  }

  const terrainGeo = m => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(m.pos, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(m.nor, 3, m.nor instanceof Int16Array));
    geo.setAttribute('uv', m.uv ? new THREE.BufferAttribute(m.uv, 2, m.uv instanceof Uint16Array) : M.mesh.geometry.attributes.uv);
    geo.setIndex(m.index ? new THREE.BufferAttribute(m.index, 1) : M.mesh.geometry.index);
    if(m.bounds) geo.boundingSphere=new THREE.Sphere(new THREE.Vector3(0,m.bounds.y,0),m.bounds.r);
    else geo.computeBoundingSphere();
    return geo;
  };
  // Contour lines on the model. Their heights come from the smoothed ground the sheets are cut from, so both agree.
  function showLines() {
    const c = M?.cutSheets, on = !!c && !M.preview && layers.lines;
    lineUniforms.uLines.value = on ? 1 : 0; dirty = true;
    if (!c) return;
    const iv = stackIv || autoInterval(M.g.zmax - M.g.zmin, 28);      // twice as many as there are sheets, at most
    lineUniforms.uIv.value = iv; lineUniforms.uBase.value = M.g.zmin % (iv * 5);
    $('stackIvVal').textContent = `${iv} m`;
  }
  function lineHeights(field) {
    const pos = M.m.pos, n = pos.length / 3, h = new Float32Array(n), zmin = M.g.zmin;
    for (let k = 0; k < n; k++) { const v = fieldAt(field, pos[3 * k], pos[3 * k + 2]); h[k] = v === v ? v - zmin : pos[3 * k + 1]; }
    M.mesh.geometry.setAttribute('cline', new THREE.BufferAttribute(h, 1));
  }
  const ownHeights = pos => { const h = new Float32Array(pos.length / 3); for (let k = 0; k < h.length; k++) h[k] = pos[3 * k + 1]; return new THREE.BufferAttribute(h, 1); };
  const canvasTex = (cv, channel = 0) => { const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = Math.min(8,renderer.capabilities.getMaxAnisotropy()); t.channel = channel; return t; };

  // Build progress: a small card over the model listing the real steps, each with its state and, when done,
  // what it made (counts, cell size) or, while running, how long it has been going. No made-up percentages:
  // the bar is the share of steps finished. The model stays visible and usable underneath.
  const LOAD_STEPS = [['terrain', 'Terrain'], ['imagery', 'Imagery'], ['roads', 'Roads & water'], ['buildings', 'Buildings'], ['trees', 'Trees'], ['ready', 'Getting ready']];
  let loadState = null, loadTick = 0, loadHide = 0, loadClosed = false;
  function startLoad(withTrees, regionalSite) {
    clearTimeout(loadHide); loadClosed = false;
    loadState = Object.fromEntries(LOAD_STEPS.map(([k]) => [k, { state: 'wait', detail: '', t0: 0 }]));
    if (!withTrees) loadState.trees.state = loadState.ready.state = 'off';
    if (regionalSite) loadState.buildings.state = loadState.ready.state = 'off';
    renderLoad();
  }
  function stepLoad(key, state, detail = '') {
    if (!loadState?.[key] || loadState[key].state === 'off') return;
    const st = loadState[key];
    if (state === 'run' && st.state !== 'run') st.t0 = performance.now();
    if ((state === 'done' || state === 'err') && st.t0) st.ms = performance.now() - st.t0;
    st.state = state; st.detail = detail;
    if (key === 'trees' && state === 'err') loadState.ready.state = 'off';
    renderLoad();
  }
  function renderLoad() {
    const el = $('loadScreen'); if (!el || !loadState) return;
    const steps = LOAD_STEPS.filter(([k]) => loadState[k].state !== 'off');
    const done = steps.filter(([k]) => ['done', 'err'].includes(loadState[k].state)).length, all = done === steps.length;
    $('lsSteps').innerHTML = steps.map(([k, label]) => {
      const st = loadState[k], secs = st.state === 'run' ? Math.floor((performance.now() - st.t0) / 1000) : 0;
      const took = st.state === 'done' && st.ms >= 1000 ? `${st.detail ? ' · ' : ''}${(st.ms / 1000).toFixed(1)} s` : '';
      const note = st.state === 'run' ? (st.detail || '') + (secs >= 2 ? `${st.detail ? ' · ' : ''}${secs} s` : '') : st.detail + took;
      return `<li class="${st.state}"><i></i><span>${label}</span><small>${esc(note)}</small></li>`;
    }).join('');
    $('lsFill').style.width = `${Math.round(done / steps.length * 100)}%`;
    $('lsTitle').textContent = all ? 'Model ready' : 'Building model';
    clearInterval(loadTick);
    const missed = steps.some(([k]) => loadState[k].state === 'err');
    if (all) { if (M && !M.shotsReady) { const model = M; setTimeout(() => { if (M === model) { M.shotsReady = true; dirty = true; } }, 200); } clearTimeout(loadHide); loadHide = setTimeout(hideLoad, missed ? 4500 : 1200); }   // longer when something is missing
    else loadTick = setInterval(renderLoad, 1000);
    if (!loadClosed && !all) el.classList.remove('hidden', 'fade');
  }
  function hideLoad() {
    clearInterval(loadTick); clearTimeout(loadHide);
    const el = $('loadScreen'); if (!el || el.classList.contains('hidden')) return;
    el.classList.add('fade');
    setTimeout(() => el.classList.add('hidden'), 360);
  }
  $('lsDismiss')?.addEventListener('click', () => { loadClosed = true; hideLoad(); });

  function setModel(g, m, hsCanvas, m30, hs30Canvas, survey, { preview = false, keepCamera = false, savedImagery = null } = {}) {
    const cam0 = keepCamera && M ? { p: cam.position.clone(), t: ctl.target.clone(), zoom: cam.zoom } : null;
    dispose();
    const mesh = new THREE.Mesh(terrainGeo(m), mats.model); mesh.castShadow = mesh.receiveShadow = true;
    const wg = new THREE.BufferGeometry();
    wg.setAttribute('position', new THREE.BufferAttribute(m.wallPos, 3)); wg.setAttribute('normal', new THREE.BufferAttribute(m.wallNor, 3));
    const walls = new THREE.Mesh(wg, wallMat); walls.receiveShadow = false;   // shadows on the base walls read as smears
    const bg = g.frame.shape === 'circle' ? new THREE.CircleGeometry(m.width / 2, 128) : new THREE.PlaneGeometry(m.width, m.depth);
    bg.rotateX(Math.PI / 2);
    const bottom = new THREE.Mesh(bg, wallMat); bottom.position.y = m.base; bottom.add(seatShadow(m, g.frame.shape === 'circle'));
    const grid = makeGrid(m); grid.visible = $('gridBtn').classList.contains('on');
    group.add(mesh, walls, bottom, grid);
    let mesh30 = null;
    if (m30) { mesh30 = new THREE.Mesh(terrainGeo(m30), mats30.model); mesh30.castShadow = mesh30.receiveShadow = true; mesh30.visible = false; group.add(mesh30); }
    let extrasDone; const extrasReady = new Promise(r => extrasDone = r);
    M = { abort:new AbortController(), mesh, walls, bottom, grid, mesh30, g, m, imagery: null, survey, ctx: null, hsCanvas, hs30Canvas, overlay: null, bld: null, trees: null, preview, extrasReady, extrasDone, savedImagery, quick: keepCamera };
    // Draw a lightweight terrain pass while local layers are on their way.
    // A slow or failed source must never strand a model at preview quality.
    if(!preview && m.motion && !regional(g.frame)) {
      const model=M;
      M.starting=true;
      M.finishTimer=setTimeout(()=>{if(M===model) finishStartup();},1200);
    }
    composeTextures();
    shadeUniforms.uRelief.value = Math.max(1e-3, g.zmax - g.zmin);
    group.scale.y = ex; placeSun();
    if (cam0) { resize(); cam.position.copy(cam0.p); ctl.target.copy(cam0.t); cam.zoom = cam0.zoom; cam.updateProjectionMatrix(); ctl.update(); dirty = true; }
    else setView(view);
    setLook(look); setCompare(compareOn);
    const wide=regional(g.frame);
    for (const el of document.querySelectorAll('[data-layer]')) {
      if (!['roads','water','landuse','rides','corridors','buildings','trees'].includes(el.dataset.layer)) el.closest('.lg').hidden=wide;
    }
    $('regionalLayers').hidden=!wide;
    $('panel').classList.toggle('regional',wide);
    $('cityTools').hidden=!wide || preview;
    $('fineRow').hidden=!wide || preview;
    $('cityHere').hidden=true;
    $('navPad').hidden=preview;
    $('cityZoom').textContent='Zoom to city';
    $('cityState').textContent='';
    
    $('focusSite').classList.toggle('hidden',!wide || preview);
    $('wellTog').classList.toggle('hidden', preview || !inAlberta(g.frame));
    if (!preview && !wide) {
      const model = M;
      loadMod('wind-turbines').then(wt => getOverlay(`wind|${siteKey(g)}`, () => wt.fetchWindTurbines(g, { signal: model.abort.signal }))).then(list => {
        if (M !== model || !list.length) return;
        model.nrcanWind = list;
        if (model.ctx) { disposeStructures(); makeStructures(); dirty = true; }
      }).catch(() => {});
    }
    if (stackMode) buildStack();
    section.newModel(); lineUniforms.uLines.value = 0; names.setNames([]); placeFiles();
    if (!preview) { $('fArea').textContent = `${fmt((g.frame.shape === 'circle' ? Math.PI / 4 : 1) * g.frame.width * g.frame.height / 1e6, 2)} km²`; $('fGrid').textContent = `${g.cell} m`; $('fRelief').textContent = `${fmt(g.zmax - g.zmin)} m`; warmSheets(M); }
    if (preview) {
      status('Terrain preview · loading final elevation…');
      startLoad(!wide && layers.trees, wide); stepLoad('terrain', 'run', 'preview shown, refining');
      return;
    }
    status(null);
    if (!loadState || loadState.terrain.state === 'done') startLoad(!wide && layers.trees, wide);
    stepLoad('terrain', 'done', `${fmt(g.nx)} × ${fmt(g.ny)} at ${g.cell} m`);
    loadContext();
    const model = M;
    stepLoad('imagery', 'run'); const imgT0 = performance.now();
    loadImagery().finally(() => { if (M === model) M.times = { ...M.times, imagery: performance.now() - imgT0 }; }).then(() => { if (M === model) stepLoad('imagery', mats.imagery.map ? 'done' : 'err', mats.imagery.map ? '' : 'unavailable'); })
      .catch(() => { if (M === model) stepLoad('imagery', 'err', 'unavailable'); });
  }

  // Lidar surface model and the 30 m comparison model, which arrive after the ground model.
  async function setExtras(promise) {
    const model = M;
    try {
      const x = await promise;
      if (M !== model) return;
      M.g.z30 = x.z30;
      if (x.mesh30) {
        const label = M.g.usTiles?.length || TC.inUS(M.g.frame) ? 'USGS 30 m (national)' : TC.nearCanada(M.g.frame) ? 'MRDEM 30 m (national)' : 'Copernicus 30 m (global)';
        addCompareModel('30m', x.mesh30, x.hs30Canvas, label, x.z30);
        if (!M.cmpKey) compareWith('30m', { open: false });
      }
      $('cmpBtn').disabled = !M.mesh30;
    } catch (err) { console.warn('Extras failed', err); }
    finally { if (M === model) { M.extrasDone(); if (/surface/.test($('imgNote').textContent)) status(null); } }
  }

  // ---------- roads, water, streams painted on the terrain; buildings as blocks ----------
  const requestedSurface=()=>layers.buildings || layers.trees ? (fineSurface()?1:2) : 0;
  function finishStartup() {
    if(!M?.starting) return;
    clearTimeout(M.finishTimer);
    M.starting=false;
    dirty=true;
  }
  async function loadContext() {
    const model = M, revision = (M.revision || 0) + 1;
    const wide=regional(model.g.frame);
    M.revision = revision; M.allLines = 0; status(wide?'Loading regional roads and water…':'Loading buildings, roads and water…');
    stepLoad('roads', 'run'); stepLoad('buildings', 'run');
    // Lidar surface (building and tree heights) only when buildings or trees are shown: 2 m, or 1 m if chosen.
    const surface = wide ? 0 : requestedSurface();
    let packsIn = false;                                             // city landmark models, if this frame has any; never waits long
    const packs = Promise.race([loadPacks(model.g.frame, { models: true }), new Promise(r => setTimeout(r, 6000))]).then(() => { packsIn = true; });
    try {
      // Roads and water arrive ahead of the buildings: paint them as soon as they come.
      // Ahead of the full result: OpenStreetMap roads (stage 'osm'), then all roads and water ('full'), and the
      // buildings once fitted. Towers, power lines and rides come with the full result.
      const ctx = await work('context', model.g.frame, { surface, fit: fitBuildings() }, null, part => {
        if (M !== model || revision !== M.revision || (M.ctx && !M.ctx.early)) return;
        if (part.lines?.lp) {
          M.lines0 = part.lines; if (M.ctx?.early) M.ctx.lines = part.lines;
          M.allLines = part.stage === 'full' ? part.lines.lk.length : 0;
          paintOverlay(); composeTextures(); applyLook();
          if (part.stage === 'full') stepLoad('roads', 'done', `${fmt(part.lines.stats?.lines || 0)} roads & streams`);
          else stepLoad('roads', 'run', 'roads shown');
        }
        if (part.buildings?.pts && packsIn && part.provisional) {          // mapped outlines and heights, until the lidar surface lands
          if (M.ctx?.provisional) disposeBuildings();
          M.ctx = { lines: M.lines0, buildings: part.buildings, structs: { list: [], power: [], tracks: { ways: [], rides: [] } }, early: true, provisional: true };
          M.hideB = null; makeBuildings(); applyLook();
          stepLoad('buildings', 'run', part.fitted ? `adding ${part.fitted}` : 'outlines shown, reading lidar heights');
          return;
        }
        if (part.buildings?.pts && packsIn) {
          if (M.ctx?.provisional) disposeBuildings();
          M.ctx = { lines: M.lines0, buildings: part.buildings, structs: { list: [], power: [], tracks: { ways: [], rides: [] } }, early: true };
          if (part.dsm) M.g.dsm = part.dsm;
          M.surfaceCell = part.surfaceCell; M.hideB = null; M.greenChecked = false;
          hideGreenStructures(); makeBuildings(); applyLook();
          stepLoad('buildings', 'done', fmt(part.buildings.stats ? part.buildings.stats.total + part.buildings.stats.fromLidar : part.buildings.base.length));
          if (layers.trees) loadTrees();
        }
      });
      await packs;
      if (M !== model || revision !== M.revision) return;
      finishStartup();
      M.g.dsm = ctx.dsm; M.g.surfaceProvider = ctx.surfaceProvider || ''; M.surfaceCell = ctx.surfaceCell; M.surfaceAsked = surface;
      if (wide) {
        M.ctx=ctx;
        paintOverlay(); composeTextures(); applyLook();
        const w=ctx.lines.stats;
        $('info3d').innerHTML+='<br>Regional · '+fmt(w.lines)+' lines · '+fmt(w.polys)+' areas · OpenStreetMap'+(ctx.lines.partial?' (partial coverage)':'');
        diagnostics.record('context');
        status(null);
        stepLoad('roads', 'done', `${fmt(w.lines)} lines · ${fmt(w.polys)} areas`);
        return;
      }
      // The early buildings stay unless a mapped structure (a named tower, say) takes one over.
      const keep = M.ctx?.early && !M.ctx.provisional && M.bld && M.ctx.buildings.base.length === ctx.buildings?.base?.length && !ctx.structs?.list?.some(s => s.profile);
      if (M.ctx?.early && !keep) disposeBuildings();
      M.ctx = ctx; M.lines0 = null; M.ctxDone = true; dispatchEvent(new Event('contextready'));
      if (layers.labels) names.setNames(ctx.lines?.labels);
      if (!keep) { M.greenChecked = false; M.hideB = null; }
      // One piece per frame, so the view keeps moving while the model fills in.
      const pause = () => new Promise(r => setTimeout(r)), gone = () => M !== model || revision !== M.revision;
      const meshT0 = performance.now();
      if (!M.allLines || M.allLines !== ctx.lines?.lk?.length) { paintOverlay(); composeTextures(); await pause(); if (gone()) return; }   // else already painted
      hideGreenStructures(); if (!M.bld) makeBuildings(); await pause(); if (gone()) return;
      makePipes(); await pause(); if (gone()) return;
      makeBridges(M,group,groundAt,html=>{ $('info3d').innerHTML+=html; });
      syncTransport(); await pause(); if (gone()) return;
      makeStructures(); if (trafficOn) syncTraffic(); makePower(); await pause(); if (gone()) return;
      window.dispatchEvent(new CustomEvent('pipesready', { detail: (ctx.lines?.lprops || []).filter((p, i) => ctx.lines.lk[i] === 6 && p) }));
      makeRails(); makeRides();
      const b = ctx.buildings, w = ctx.lines;
      const dsmTag = M.surfaceCell && TC.dsmProvider(M.g) && !M.g.tiles?.length ? ` · ${TC.dsmProvider(M.g)} (${M.surfaceCell} m)` : '';
      const bTxt = b.stats ? `${fmt(b.stats.total + b.stats.fromLidar)} buildings (${fmt(b.stats.lidarHeight)} lidar heights${dsmTag}, ${fmt(b.stats.osm || 0)} OpenStreetMap footprints, ${b.stats.nrcan ? `${fmt(b.stats.nrcan)} NRCan lidar outlines, ` : ''}${fmt(b.stats.gables)} gable roofs, ${fmt(b.stats.tanks)} tanks, ${fmt(b.stats.fromLidar)} found in lidar; ${fmt(b.stats.dropped)} slivers dropped${b.stats.shifted ? `; ${fmt(b.stats.shifted)} outlines moved onto the lidar, ${fmt(b.stats.shiftSum / b.stats.shifted, 1)} m on average` : ''}${b.stats.parts ? `; ${fmt(b.stats.parts)} mapped building parts` : ''}${b.stats.shaped ? `; ${fmt(b.stats.shaped)} mapped roof shapes` : ''})` : 'buildings unavailable';
      const hydroTag = w.stats?.abHydro && w.stats?.bcHydro ? ' (Alberta & BC hydrography)' : w.stats?.abHydro ? ' (Alberta hydrography)' : w.stats?.bcHydro ? ' (BC Freshwater Atlas)' : w.stats?.waterFrom?.length ? ` (${w.stats.waterFrom.join(', ')})` : '';
      const pipeFrom = [w.stats?.bcPipelines && 'BCER', w.stats?.skPipelines && 'Saskatchewan', w.stats?.osmPipelines && `${fmt(w.stats.osmPipelines)} OpenStreetMap`].filter(Boolean).join(', ');
      const wTxt = w.stats ? `${fmt(w.stats.lines)} roads and streams, ${fmt(w.stats.polys)} water areas${hydroTag}${w.stats.cutlines ? `, ${fmt(w.stats.cutlines)} cutlines` : ''}${w.stats.pipelines ? `, ${fmt(w.stats.pipelines)} pipeline segments${pipeFrom ? ` (${pipeFrom})` : ''}` : ''}` : 'roads and water unavailable';
      M.ctxSummary = `${bTxt}<br>${wTxt}`;
      $('info3d').innerHTML += `<br>${M.ctxSummary}`;
      status(null);
      if(ctx.survey) $('info3d').innerHTML+='<br>Edmonton 2025 · 1 m relative surface · '+ctx.survey+' tiles';
      $('info3d').innerHTML+=sourceCredits(b);
      if(b.stats?.municipal) $('info3d').innerHTML+='<br>'+b.stats.municipal+' 3D city models · '+(M.g.zone===12?'Edmonton 2019':'Calgary · Jan 2023 edition');
      if(b.stats?.addresses) $('info3d').innerHTML+='<br>'+b.stats.addresses+' Edmonton parcel address matches';
      if(b.stats?.plateau) $('info3d').innerHTML+=plateauCredit(b.stats.plateau);
      if (b.stats?.city || b.stats?.cityHeights) $('info3d').innerHTML += `<br>Edmonton rooflines (2019) · ${b.stats.city || 0} added, ${b.stats.cityHeights || 0} matched heights`;
      applyLook();
      diagnostics.record('context');
      M.times = { ...M.times, ...ctx.times, sources: ctx.lines?.stats?.timing, meshes: performance.now() - meshT0 };
      if (loadState?.roads.state !== 'done') stepLoad('roads', w.stats ? 'done' : 'err', w.stats ? `${fmt(w.stats.lines)} roads & streams` : 'unavailable');
      if (loadState?.buildings.state !== 'done') stepLoad('buildings', b.stats ? 'done' : 'err', b.stats ? `${fmt(b.stats.total + b.stats.fromLidar)}` : 'unavailable');
      if (M === model && layers.trees) loadTrees();
      reportTimes();
    } catch (err) { if(M!==model || revision!==M.revision) return; console.error(err); status('Could not load buildings, roads and water', 4000); stepLoad('roads', M.lines0 ? 'done' : 'err', M.lines0 ? '' : 'unavailable'); stepLoad('buildings', 'err', 'unavailable'); stepLoad('trees', 'err', 'skipped'); }
  }

  // Overlay size: up to 4 px per grid cell, at most 4096 px a side.
  function paintOverlay() {
    const { g } = M, lines = M.ctx?.lines ?? M.lines0; if (!lines?.lp) return;
    const k = Math.max(1, Math.min(4, Math.floor(budget().texture / Math.max(g.nx, g.ny))));
    M.overlay = { w: g.nx * k, h: g.ny * k };
  }

  // Composite textures: plain model and hillshade with the chosen map layers painted on top.
  function composeTextures(done = null) {
    if (!M) return;
    for(const map of new Set([mats.model.map,mats.hillshade.map,mats30.hillshade.map])) map?.dispose();
    mats.model.map=mats30.model.map=mats.hillshade.map=mats30.hillshade.map=null;
    M.coverDirty=true;
    if (done?.key === 'realistic') { surface.cover.value?.dispose(); surface.cover.value = done.tex; M.coverDirty = false; }
    else if (done) mats[done.key].map = mats30[done.key].map = done.tex;
    ensureTextures();
    queueLayers(); staleTop();
  }
  // The same picture made in the background: painted by paint-worker.js and handed to the graphics card a strip a frame.
  // Gives null where that is not possible, and the caller paints it here at once.
  let painter = null, paintJob = 0; const painting = new Map();
  function paintAway(show, key) {
    const { g, m, overlay: ov } = M, lines = M.ctx?.lines; if (painter === false || !ov || !lines?.lp || typeof OffscreenCanvas === 'undefined' || !['model', 'hillshade', 'realistic'].includes(key)) return null;
    if (!painter) {
      const quit = () => { painter = false; for (const f of painting.values()) f(null); painting.clear(); };
      try { painter = new Worker('./paint-worker.js?v=5.47.5', { type: 'module' }); painter.onerror = quit; painter.onmessage = ({ data }) => { const fn = painting.get(data.job); if (fn) fn(data); else data.bitmap?.close?.(); }; } catch { quit(); return null; }
    }
    if (painter.site !== lines) { painter.site = lines; const { lp, ls, lk, lw, lb, pp, pk, rs, rpoly } = lines; painter.postMessage({ id: M.revision ?? 0, site: { lines: { lp, ls, lk, lw, lb, pp, pk, rs, rpoly }, ponds: g.ponds?.count ? { mask: g.ponds.mask, nx: g.nx, ny: g.ny } : null } }); painter.id = M.revision ?? 0; }
    const job = ++paintJob, W = ov.w, H = ov.h, gl = renderer.getContext();
    const tex = new THREE.DataTexture(null, W, H); Object.assign(tex, { magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: false, flipY: false, anisotropy: Math.min(8, renderer.capabilities.getMaxAnisotropy()), premultiplyAlpha: false }); tex.source.dataReady = false; tex.needsUpdate = true;
    painter.postMessage({ id: painter.id, job, W, H, width: m.width, depth: m.depth, base: key === 'model' ? '#d8d4cb' : '', show: { ...show, landuse: key === 'hillshade' ? false : show.landuse, natural: key === 'realistic' }, premultiply: key === 'hillshade',
      pipes: Uint8Array.from(lines.lk, (k, i) => k === 6 && matchesPipe(lines.lprops?.[i]) ? 1 : 0), strips: Math.max(1, Math.ceil(W * H / 5e5)) });
    return new Promise(done => {
      const queue = []; let going = false, ready = false; const end = v => { painting.delete(job); for (const s of queue) s.bitmap?.close?.(); queue.length = 0; if (!v) tex.dispose(); done(v); };
      const next = () => {
        if (!painting.has(job)) return; const s = queue.shift(); if (!s) { going = false; return; } if (lost) return end(null);
        if (!ready) { renderer.initTexture(tex); ready = true; }
        const t = renderer.properties.get(tex).__webglTexture; renderer.state.bindTexture(gl.TEXTURE_2D, t);
        for (const [k, v] of [[gl.UNPACK_FLIP_Y_WEBGL, false], [gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false], [gl.UNPACK_ALIGNMENT, 4], [gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE]]) gl.pixelStorei(k, v);
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, s.y, gl.RGBA, gl.UNSIGNED_BYTE, s.bitmap); s.bitmap.close(); if (s.last) gl.generateMipmap(gl.TEXTURE_2D);
        renderer.state.unbindTexture(); if (s.last) return end(tex); requestAnimationFrame(next);
      };
      painting.set(job, d => { if (!d || d.error) return end(null); queue.push(d); if (!going) { going = true; requestAnimationFrame(next); } });
    });
  }
  function ensureTextures(only) {
    const { g } = M, ov = M.overlay;
    const k=Math.min(2,budget().texture/Math.max(g.nx,g.ny));
    const W=ov?.w || Math.ceil(g.nx*k), H=ov?.h || Math.ceil(g.ny*k);
    const draw = (base, into) => {
      const blank=!base && !ov && !(layers.water && g.ponds?.count);
      const cv=document.createElement('canvas');
      cv.width=blank?1:W; cv.height=blank?1:H;
      const c=cv.getContext('2d');
      if (base) { c.imageSmoothingEnabled = true; c.drawImage(base, 0, 0, W, H); } else { c.fillStyle = '#d8d4cb'; c.fillRect(0, 0, W, H); }
      if (layers.water && M.g.ponds?.count) c.drawImage(pondCanvas(), 0, 0, W, H);
      if (ov) { c.save(); c.setTransform(W / M.m.width, 0, 0, H / M.m.depth, W / 2, H / 2); paintInto(c, base ? { ...layers, landuse: false } : layers); c.restore(); }   // land use tints in the Model look only
      const old = into.map; into.map = paintedTex(cv); into.needsUpdate = true; old?.dispose(); dirty = true;
    };
    const key=only ? only : look==='imagery' && !mats.imagery.map ? 'model' : look==='change' && !M.cmpZ ? 'hillshade' : look;
    if(key==='realistic') paintSurface();
    if(key==='model' || (compareOn && key==='realistic')) {
      if(!mats.model.map) draw(null,mats.model);
      if(mats30.model.map!==mats.model.map) {
        mats30.model.map=mats.model.map;
        mats30.model.needsUpdate=true;
      }
    }
    if(key==='hillshade' || compareOn && key==='change') {
      // The shading itself is worked out on the graphics card (look-shaders.js); this is only what lies on it.
      if(!mats.hillshade.map) {
        const blank=!ov && !(layers.water && g.ponds?.count), cv=document.createElement('canvas');
        cv.width=blank?1:W; cv.height=blank?1:H;
        const c=cv.getContext('2d');
        if (layers.water && g.ponds?.count) c.drawImage(pondCanvas(), 0, 0, W, H);
        if (ov) { c.setTransform(W / M.m.width, 0, 0, H / M.m.depth, W / 2, H / 2); paintInto(c, { ...layers, landuse: false }); }
        const t=canvasTex(cv); t.colorSpace=THREE.NoColorSpace; t.premultiplyAlpha=true;
        mats.hillshade.map=t; mats.hillshade.needsUpdate=true; dirty=true;
      }
      if(mats30.hillshade.map!==mats.hillshade.map) { mats30.hillshade.map=mats.hillshade.map; mats30.hillshade.needsUpdate=true; }
    }
  }
  function paintSurface() {
    const geo = M.mesh.geometry;
    if (!geo.hasAttribute('occlusion')) geo.setAttribute('occlusion', M.m.occlusion ? new THREE.BufferAttribute(M.m.occlusion, 1, true) : terrainShade(M.g));
    geo.setAttribute('aerialUV',geo.attributes.uv1 || geo.attributes.uv);
    surface.aerial.value = mats.imagery.map;
    surface.usePhoto.value = !!(mats.imagery.map && geo.attributes.uv1);
    if (!M.coverDirty) return;
    const cv = document.createElement('canvas'), {g,overlay:ov} = M;
    cv.width = ov?.w || g.nx; cv.height = ov?.h || g.ny;
    const c=cv.getContext('2d');
    if (layers.water && g.ponds?.count) c.drawImage(pondCanvas(),0,0,cv.width,cv.height);
    if (ov) {
      c.setTransform(cv.width/M.m.width,0,0,cv.height/M.m.depth,cv.width/2,cv.height/2);
      paintInto(c,{ ...layers, natural:true });
    }
    surface.cover.value?.dispose(); surface.cover.value=paintedTex(cv);
    M.coverDirty=false;
  }
  // Ponds found in the lidar, as an image the size of the grid.
  function pondCanvas() {
    if (M.pondCv) return M.pondCv;
    const { g } = M, cv = document.createElement('canvas'); cv.width = g.nx; cv.height = g.ny;
    const c = cv.getContext('2d'), im = c.createImageData(g.nx, g.ny), m = g.ponds.mask;
    for (let k = 0; k < m.length; k++) if (m[k]) { im.data[4 * k] = 0x8f; im.data[4 * k + 1] = 0xc2; im.data[4 * k + 2] = 0xe4; im.data[4 * k + 3] = 255; }
    c.putImageData(im, 0, 0); return (M.pondCv = cv);
  }

  function paintInto(ctx,show) { paintLayers(ctx,show,M.ctx?.lines ?? M.lines0); }

  // Where the load time went, in Model details (and the console), to find what to speed up next.
  // Worker parts run side by side and count from the start of the roads-and-buildings step.
  function reportTimes() {
    const t = M?.times; if (!t || M.timesShown || !M.ctxDone || M.treesLoading) return;
    M.timesShown = true;
    const s = ms => ms == null ? null : `${(ms / 1000).toFixed(1)} s`;
    const parts = t.saved ? [['roads, water & buildings', 'saved with the site']] : [['lidar surface', s(t.surface)], ['roads & water', s(t.roads)], ['footprints', s(t.footprints)], ['building fit', s(t.buildings)], ['structures', s(t.structures)]];
    parts.push(['3D meshes', s(t.meshes)], ['imagery', s(t.imagery)], ['trees', s(t.trees)]);
    const text = parts.filter(p => p[1]).map(([k, v]) => `${k} ${v}`).join(' · ');
    $('info3d').innerHTML += `<br><span class="loadTimes">Load times · ${text}</span>`;
    // Roads and water by source, from when their download started (often during the terrain build).
    const SRC = { roads: 'OpenStreetMap', abHydro: 'Alberta hydrography', bcHydro: 'BC hydrography', cutlines: 'cutlines', pipelines: 'pipelines', bcPipelines: 'BC pipelines', caWater: 'provincial water', skPipelines: 'Saskatchewan pipelines', osmPipelines: 'mapped mainlines' };
    const src = Object.entries(t.sources || {}).filter(e => e[1] > 50).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${SRC[k] || k} ${s(v)}`).join(' · ');
    if (src) $('info3d').innerHTML += `<br><span class="loadTimes">Roads & water sources · ${src}</span>`;
    console.info('Terraform load times (ms)', t);
  }

  // Ground height at a model point, interpolated between grid points as the terrain mesh is.
  function groundAt(x, z) {
    const local=patchHeight(M.patch,x,z);
    if(Number.isFinite(local)) return local-M.g.zmin;
    const { g } = M, fx = x / g.cell + (g.nx - 1) / 2, fz = z / g.cell + (g.ny - 1) / 2;
    if (fx < 0 || fz < 0 || fx > g.nx - 1 || fz > g.ny - 1) return NaN;
    const i = Math.min(g.nx - 2, Math.floor(fx)), j = Math.min(g.ny - 2, Math.floor(fz)), a = fx - i, b = fz - j, k = j * g.nx + i;
    const v00 = g.z[k], v10 = g.z[k + 1], v01 = g.z[k + g.nx], v11 = g.z[k + g.nx + 1];
    const v = (v00 * (1 - a) + v10 * a) * (1 - b) + (v01 * (1 - a) + v11 * a) * b;
    return (v === v ? v : g.z[Math.round(fz) * g.nx + Math.round(fx)]) - g.zmin;
  }

  // ---------- power lines: towers or poles at each mapped support, wires sagging between them ----------
  // Unit models (1 m tall, arms along x); instances are scaled to the line's height and turned across the line.
  const barGeo = (a, b, r) => { const d = new THREE.Vector3().subVectors(b, a), L = d.length(), geo = new THREE.CylinderGeometry(r, r, L, 5, 1, true);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize()); geo.applyQuaternion(q); geo.translate(...a.clone().addScaledVector(d, 0.5).toArray()); return geo; };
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
    const P=[];
    for(const line of M.ctx?.structs?.power || []) {
      let pts=[];
      // Discard supports in mapped water bodies and split instead of joining across them.
      for(const [x,z] of line.pts) {
        if(!Number.isFinite(groundAt(x,z)) || waterAt(M.ctx.lines,x,z)?.[1]==='Water body') { pts=[]; continue; }
        pts.push([x,z]);
        if(pts.length===2) P.push({...line,pts});
      }
    }
    if(!P.length) {
      if(!M.ctx?.structs?.overpass) $('info3d').innerHTML+='<br>Power lines: live support data unavailable. No confirmed spans in the fallback data.';
      return;
    }
    const sup = [];                                                  // supports: x, z, h, across (unit), minor
    for (const l of P) l.pts.forEach(([x, z], i) => {
      const a = l.pts[Math.max(0, i - 1)], b = l.pts[Math.min(l.pts.length - 1, i + 1)];
      let dx = b[0] - a[0], dz = b[1] - a[1]; const L = Math.hypot(dx, dz) || 1; dx /= L; dz /= L;
      l.sup ??= []; l.sup[i] = sup.length; sup.push({ x, z, h: l.h, ax: -dz, az: dx, minor: l.minor });
    });
    const mk = (geo, mat, list) => { if (!list.length) return null; const im = new THREE.InstancedMesh(geo, mat, list.length); im.castShadow = true; im.userData.list = list; im.visible = layers.power; things.add(im); return im; };
    const towers = sup.filter(s2 => !s2.minor), poles = sup.filter(s2 => s2.minor);
    const wires = new THREE.LineSegments(new THREE.BufferGeometry(), wireMat); wires.visible = layers.power; things.add(wires);
    M.power = { lines: P, sup, inst: [mk(unitPylon(), steelMat, towers), mk(unitPole(), poleMat, poles)].filter(Boolean), wires };
    const cross=[];
    for(const l of P) {
      if (!M.ctx.lines?.lk) continue;
      for (const hit of crossingsOf(l.pts,M.ctx.lines,null)) {
        if (Number.isFinite(groundAt(hit.x,hit.z))) cross.push({...hit,line:l});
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
    const W = M.power;
    for (const im of W.inst) im.visible = layers.power;
    W.wires.visible = layers.power;
    if (W.marks) W.marks.visible = layers.power && layers.water && layers.crossings;
  }
  function placePower() {
    const W = M?.power; if (!W || W.placedAt===ex) return;
    W.placedAt=ex;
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
    dirty = true;
  }
  function disposePower() {
    const W = M?.power; if (!W) return;
    if (W.marks) { things.remove(W.marks); W.marks.geometry.dispose(); W.marks.material.dispose(); W.marks.dispose(); }
    for (const im of W.inst) { things.remove(im); im.dispose(); } things.remove(W.wires); W.wires.geometry.dispose(); M.power = null; }

  // ---------- railway tracks: ballast bed, sleepers and two rails on mapped rail lines ----------
  // On the ground the ballast slopes down to it; on bridges the track sits on the deck; in tunnels it runs below ground on a
  // straight grade between the portals and is drawn see-through, so it shows under the hill or street.
  const ballastMat = new THREE.MeshStandardMaterial({ color: 0x9b958c, roughness: 1 }), sleeperMat = new THREE.MeshStandardMaterial({ color: 0x6d5d4f, roughness: 0.9 });
  const railMat = new THREE.MeshStandardMaterial({ color: 0x8d969c, roughness: 0.35, metalness: 0.6 });
  const tunnelMat = new THREE.MeshBasicMaterial({ color: 0x3d4f5c, transparent: true, opacity: 0.45, depthTest: false, depthWrite: false, side: THREE.DoubleSide });
  const tunnelRailMat = new THREE.LineBasicMaterial({ color: 0x1d2a31, transparent: true, opacity: 0.7, depthTest: false, depthWrite: false });
  const resample = (pts, step) => {
    const P = [];
    for (let k = 0; k < pts.length - 1; k++) {
      const [ax, az] = pts[k], [bx, bz] = pts[k + 1], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / step));
      for (let q = 0; q < n; q++) P.push([ax + (bx - ax) * q / n, az + (bz - az) * q / n]);
    }
    P.push(pts[pts.length - 1]); return P;
  };
  const linePts = (L, i) => { const pts = []; for (let q = L.ls[i]; q < L.ls[i + 1]; q++) pts.push([L.lp[2 * q], L.lp[2 * q + 1]]); return pts; };
  function syncTransport() {
    for(const b of M.bridges || []) b.visible=b===M.railBridge?layers.rails:layers.roads;
    bridgeDetailVisibility();
    for(const b of M.rails || []) b.visible=layers.rails && (layers.tunnels || ![tunnelMat,tunnelRailMat].includes(b.material));
  }
  function makeRails() {
    const L = M.ctx?.lines; if (!L?.lk) return;
    const bed = { pos: [], idx: [] }, rails = { pos: [], idx: [] }, tun = { pos: [], idx: [] }, tunRails = [], sl = []; let km = 0, kmBridge = 0, kmTunnel = 0;
    const quad = (o, a, b, c, d) => { const q = o.pos.length / 3; o.pos.push(...d, ...c, ...b, ...a); o.idx.push(q, q + 1, q + 2, q, q + 2, q + 3); };
    const G = 0.7175, BED = 0.3;                                      // half the standard gauge; ballast depth
    // one run of track: P points, Y base heights (ground or deck top), slopes = ballast shoulders down to the ground
    const track = (P, Y, slopes) => {
      const offsets=bridgeOffsets(P,1);
      let run = 0, len0 = 0;
      for (let k = 0; k < P.length - 1; k++) {
        const [x0, z0] = P[k], [x1, z1] = P[k + 1], g0 = Y[k], g1 = Y[k + 1]; if (!(g0 === g0 && g1 === g1)) continue;
        const len = Math.hypot(x1-x0,z1-z0);
        if(len<.001) continue;
        len0+=len;
        const at=(i,off,y)=>[P[i][0]+offsets[i][0]*off,Y[i]+y,P[i][1]+offsets[i][1]*off];
        quad(bed, at(k, -1.5, BED), at(k+1, -1.5, BED), at(k+1, 1.5, BED), at(k, 1.5, BED));   // ballast top, 3 m wide
        const lo = slopes ? 0 : 0.05, out = slopes ? 2.2 : 1.5;        // shoulders to the ground at 2.2 m; on a deck, a low kerb
        quad(bed, at(k, out, lo), at(k, 1.5, BED), at(k+1, 1.5, BED), at(k+1, out, lo));
        quad(bed, at(k+1, -out, lo), at(k+1, -1.5, BED), at(k, -1.5, BED), at(k, -out, lo));
        for (const sx of [-G, G]) {                                   // rail: 7 cm head, 15 cm up from the sleepers
          const y0 = BED + 0.15, y1 = BED + 0.3;
          quad(rails, at(k, sx - 0.035, y1), at(k+1, sx - 0.035, y1), at(k+1, sx + 0.035, y1), at(k, sx + 0.035, y1));
          quad(rails, at(k, sx + 0.035, y0), at(k, sx + 0.035, y1), at(k+1, sx + 0.035, y1), at(k+1, sx + 0.035, y0));
          quad(rails, at(k+1, sx - 0.035, y0), at(k+1, sx - 0.035, y1), at(k, sx - 0.035, y1), at(k, sx - 0.035, y0));
        }
        for (run += len; run >= 0.65 && sl.length < 160000; run -= 0.65) {   // sleepers every 65 cm (40,000 at most)
          const t = Math.max(0, 1 - run / len), x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t;
          sl.push(x, g0 + (g1 - g0) * t + BED + 0.075, z, Math.atan2(-(z1 - z0), x1 - x0));
        }
      }
      return len0 / 1000;
    };
    for (let i = 0; i < L.lk.length; i++) {
      if (L.lk[i] !== 4) continue;
      const P = resample(linePts(L, i), 2);
      if (!L.lb[i]) km += track(P, P.map(([x, z]) => groundAt(x, z)), true);
      else if (L.lb[i] === 2) {                                       // tunnel: straight grade between its ends, kept 1 m or more below ground
        const on = P.filter(([x, z]) => groundAt(x, z) === groundAt(x, z)); if (on.length < 2) continue;
        const gnd = on.map(([x, z]) => groundAt(x, z)), d = [0]; for (let k = 1; k < on.length; k++) d.push(d[k - 1] + Math.hypot(on[k][0] - on[k - 1][0], on[k][1] - on[k - 1][1]));
        const D = d[d.length - 1] || 1, y = gnd.map((v, k) => Math.min(gnd[0] + (gnd[gnd.length - 1] - gnd[0]) * d[k] / D, k && k < on.length - 1 ? v - 1 : v));
        for (let k = 0; k < on.length - 1; k++) {
          const [x0, z0] = on[k], [x1, z1] = on[k + 1], len = Math.hypot(x1 - x0, z1 - z0) || 1, nx = -(z1 - z0) / len * 2.4, nz = (x1 - x0) / len * 2.4;
          quad(tun, [x0 - nx, y[k], z0 - nz], [x1 - nx, y[k + 1], z1 - nz], [x1 + nx, y[k + 1], z1 + nz], [x0 + nx, y[k], z0 + nz]);   // tunnel floor, 4.8 m
          for (const f of [-G / 2.4, G / 2.4]) tunRails.push(x0 + nx * f, y[k] + 0.4, z0 + nz * f, x1 + nx * f, y[k + 1] + 0.4, z1 + nz * f);
        }
        kmTunnel += D / 1000;
      }
    }
    for (const dk of M.railDecks || []) kmBridge += track(dk.pts, dk.h, false);   // on rail bridge decks
    if (!bed.pos.length && !tun.pos.length) return;
    const mk = (o, mat) => { const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(o.pos, 3)); geo.setIndex(o.idx); geo.computeVertexNormals();
      const m = new THREE.Mesh(geo, mat); m.receiveShadow = true; m.castShadow = mat === railMat; m.visible = layers.roads; group.add(m); return m; };
    const parts = [];
    if (bed.pos.length) parts.push(mk(bed, ballastMat), mk(rails, railMat));
    if (tun.pos.length) {
      const t = mk(tun, tunnelMat); t.receiveShadow = false; t.renderOrder = 3; parts.push(t);
      const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(tunRails, 3));
      const ln = new THREE.LineSegments(lg, tunnelRailMat); ln.renderOrder = 4; ln.visible = layers.roads; group.add(ln); parts.push(ln);
    }
    if (sl.length) {
      const im = new THREE.InstancedMesh(new THREE.BoxGeometry(0.25, 0.15, 2.6), sleeperMat, sl.length / 4);
      for (let n = 0; n < sl.length / 4; n++) { tmpP.set(sl[4 * n], sl[4 * n + 1], sl[4 * n + 2]); tmpQ.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, sl[4 * n + 3]); tmpS.set(1, 1, 1); tmpM.compose(tmpP, tmpQ, tmpS); im.setMatrixAt(n, tmpM); }
      // During a wide orbit the sides of each sleeper are subpixel.
      // Its top retains the exact position, dimensions, colour and orientation.
      M.sleepers=im;
      M.sleeperTop=new THREE.PlaneGeometry(.25,2.6).rotateX(-Math.PI/2).translate(0,.075,0);
      tmpQ.identity(); im.receiveShadow = true; im.visible = layers.roads; group.add(im); parts.push(im);
    }
    M.rails = parts;
    if(tun.pos.length) $('xrayBtn').classList.remove('hidden');
    syncTransport();
    const more = [kmBridge >= 0.05 && `${fmt(kmBridge, 1)} km on bridges`, kmTunnel >= 0.05 && `${fmt(kmTunnel, 1)} km in tunnels, visible through ground in Model`].filter(Boolean);
    $('info3d').innerHTML += km + kmBridge >= 0.05 ? `<br>Railway track: ${fmt(km + kmBridge, 1)} km${more.length ? ` (${more.join('; ')})` : ''} (OpenStreetMap)` : `<br>Railway track: ${fmt(kmTunnel, 1)} km, all in tunnels, visible through ground in Model (OpenStreetMap)`;
    dirty = true;
  }
  function disposeRails() {
    if(M) {
      M.sleeperTop?.dispose();
      M.sleepers=M.sleeperTop=null;
    }
    for(const m of M?.rails || []) {
      group.remove(m);
      m.geometry.dispose();
      m.dispose?.();
    }
    if(M) M.rails=null;
  }

  function makeStructures() {
    const base = M.ctx?.structs?.list || [];
    const list = M.nrcanWind?.length && mod['wind-turbines'] ? mod['wind-turbines'].mergeWindTurbines(base, M.nrcanWind) : base;
    if (!list.length) return;
    M.windRotors = [];
    M.structs = list.map(st => {
      const o = structModel(st);
      Object.assign(o.userData, st);
      if (o.userData.rotor) M.windRotors.push({ rot: o.userData.rotor, speed: o.userData.rotorSpeed || 1.3 });
      o.visible = rise.up('buildings'); o.scale.y = Math.max(.001, rise.level('buildings'));
      things.add(o);
      return o;
    });
    const counts = {}; for (const st of list) counts[st.kind] = (counts[st.kind] || 0) + 1;
    $('info3d').innerHTML += `<br>Structures: ${Object.entries(counts).map(([k, v]) => `${v} ${KIND_NAME[k]}${v > 1 ? 's' : ''}`).join(', ')}${list.some(s2 => s2.name) ? ` (${list.filter(s2 => s2.name).slice(0, 3).map(s2 => esc(s2.name)).join(', ')})` : ''}`;
    placeThings();
  }
  function disposeStructures() { for (const o of M?.structs || []) { things.remove(o); o.traverse(m => m.geometry?.dispose()); } if (M) { M.structs = null; M.windRotors = null; } }

  function disposeBuildings() {
    M.bldSpare?.mesh.geometry.dispose(); M.bldSpare = null;
    if (!M.bld) return;
    things.remove(M.bld);
    M.batches?.dispose();
    M.bld.geometry.dispose();
    M.bld=M.bldBase=M.bldTop=M.bldWho=M.batches=M.orbitStats=null;
  }

  const footed = (mesh, base) => { mesh.geometry.setAttribute('foot', new THREE.BufferAttribute(base, 1)); mesh.customDepthMaterial = bldShadow; };
  // The first buildings or trees of a model grow into it. Later ones, from fuller data, just take their place.
  function firstUp(kind) {
    const up = layers[kind], seen = (M.risen ??= {})[kind]; M.risen[kind] = true;
    if (!seen && up && !M.cityActive && !M.quick) rise.move(kind, true, { from: 0 }); else if (!seen || !rise.moving) rise.set(kind, up ? 1 : 0);
  }
  // What stands with the buildings but is not in their mesh: masts and towers grow too, small roof parts wait for the end.
  function growThings() {
    if (!M) return; const g = rise.level('buildings'), up = rise.up('buildings');
    if (M.bld) M.bld.visible = up;
    for (const o of M.structs || []) { o.visible = up; o.scale.y = Math.max(.001, g); }
    for (const o of M.details || []) o.scale.y = Math.max(.001, g);
    for (const st of M.treeSets || []) st.inst.visible = rise.up('trees');
  }
  // Switched on or off by the person.
  function raiseLayer(kind) { M.risen ??= {}; M.risen[kind] = true; if (M.cityActive || M.preview) { rise.set(kind, layers[kind] ? 1 : 0); growThings(); } else rise.move(kind, layers[kind], { from: layers[kind] && !rise.up(kind) ? 0 : undefined }); }

  function makeBuildings(prepared) {
    const B = M.ctx?.buildings; if (!B?.pts || !B.base.length) return;
    const arenaIdx=B.landmark?.indexOf('arena') ?? -1;
    if (M.arenaSign) { things.remove(M.arenaSign); M.arenaSign.traverse(c => { if (c.geometry) c.geometry.dispose(); if (c.material) { c.material.map?.dispose(); c.material.dispose(); } }); M.arenaSign = null; }
    if (arenaIdx>=0) {
      const am=B.meshes?.[arenaIdx];
      if (am) {
        facadeMat.userData.arenaOrigin.value.set(am.x,am.z);
        const sign = rogersPlaceSigns(am.x, am.z);
        sign.userData = { base: B.base[arenaIdx] || 0 };
        sign.visible = isReal() && layers.buildings;
        M.arenaSign = sign;
        things.add(sign);
      }
      else {
        let minX=Infinity,maxZ=-Infinity;
        for(let j=B.starts[arenaIdx];j<B.starts[arenaIdx+1];j++) {
          minX=Math.min(minX,B.pts[2*j]); maxZ=Math.max(maxZ,B.pts[2*j+1]);
        }
        if(Number.isFinite(minX)) facadeMat.userData.arenaOrigin.value.set(minX,maxZ);
      }
    }
    const {geo,base,top,who}=prepared ?? buildingGeometry(B,M.hideB,M.ctx.structs?.list,isReal());
    M.bldBase=base; M.bldTop=top; M.bldWho=who; M.bldPacks=packsUsed(B);
    const mesh = new THREE.Mesh(geo, isReal() ? facadeMat : bldMat); mesh.castShadow = mesh.receiveShadow = true; footed(mesh, base);
    M.bld = mesh; things.add(mesh); placeThings(); firstUp('buildings'); mesh.visible = rise.up('buildings');
    paintRoofs();
  }

  // Realistic swaps some buildings for detailed ones, so it needs its own mesh. The other look's mesh is kept as a spare,
  // so changing look does not build one. Anything that changes the buildings calls disposeBuildings, which drops both.
  const packsUsed = B => B.landmark?.reduce((n, k) => n + (k && packModel(k) ? 1 : 0), 0) || 0;
  const ownRealMesh = B => !!(B?.landmark?.some(k => k && (REALISTIC_LANDMARKS.has(k) || packModel(k))) || B?.meshes?.some(m => m?.roof) || B?.type?.some(t => t === 2));
  function swapBuildings() {
    const B = M.ctx.buildings, old = M.bld && { real: !isReal(), mesh: M.bld, base: M.bldBase, top: M.bldTop, who: M.bldWho, packs: M.bldPacks }, spare = M.bldSpare;
    M.bldSpare = null;
    if (old) { things.remove(M.bld); M.batches?.dispose(); M.bld = M.bldBase = M.bldTop = M.bldWho = M.batches = M.orbitStats = null; }
    if (spare?.real === isReal() && spare.packs === packsUsed(B)) {
      M.bld = spare.mesh; M.bldBase = spare.base; M.bldTop = spare.top; M.bldWho = spare.who; M.bldPacks = spare.packs;
      things.add(M.bld); M.bld.visible = rise.up('buildings');
      if (M.arenaSign) M.arenaSign.visible = isReal() && layers.buildings;
      paintRoofs();
    } else { spare?.mesh.geometry.dispose(); makeBuildings(); }
    M.bldSpare = old || null;
  }
  // The Realistic mesh, made ahead of the first switch: shape, then heights, then roof colours, one step per call.
  function spareSteps(model) {
    let spare = null;
    const ready = () => M === model && M.bld && !isReal() && !M.bldSpare && ownRealMesh(M.ctx?.buildings);
    return [
      () => { if (!ready()) return; const B = M.ctx.buildings, { geo, base, top, who } = buildingGeometry(B, M.hideB, M.ctx.structs?.list, true);
        const mesh = new THREE.Mesh(geo, facadeMat); mesh.castShadow = mesh.receiveShadow = true; footed(mesh, base); spare = { real: true, mesh, base, top, who, packs: packsUsed(B), from: M.bld }; },
      () => { if (spare) raise(spare.mesh, spare.base, spare.top, realScale); },
      () => { if (!spare) return; if (!ready() || M.bld !== spare.from) { spare.mesh.geometry.dispose(); return; }
        paintRoofs(spare.mesh, spare.who); delete spare.from; M.bldSpare = spare; },
    ];
  }

  // Roof colour from the imagery: median colour of points over each building (switch in Layers, Buildings).
  const roofColour = () => { try { return localStorage.getItem('terraform.roofColour') !== '0'; } catch { return true; } };
  function paintRoofs(mesh = M?.bld, who = M?.bldWho) {
    const B = M?.ctx?.buildings, a = mesh?.geometry.attributes.rcol; if (!B || !a) return;
    const on=roofColour() && !!M.imageryData;
    if(!!a.painted===on) return;
    a.painted=on;
    const cache=new Map();
    for (let i = 0; i < who.length; i++) {
      let c = null;
      if (on) { const b = who[i]; if (!cache.has(b)) cache.set(b, roofColourOf(B, b, imgAt)); c = cache.get(b); }
      a.setXYZ(i,c?c[0]:1,c?c[1]:1,c?c[2]:1);
    }
    a.needsUpdate = true; dirty = true;
  }

  // ---------- trees: lidar canopy where there is a surface model, imagery otherwise ----------
  // Lidar: a tree only where the surface stands >= 2.5 m above ground; crowns are local height peaks in a window that
  // grows with height; crown width follows height. Imagery (when loaded) sets conifer or leafy. Trees stay off roads,
  // water, buildings and rights-of-way.
  function colourTrees({ inst, list, conifer, trunk }) {
    if (trunk) return;
    const col = new THREE.Color(), palette = $('treeColour').checked ? $('palette').value : 'plain';
    const lat = M?.g?.frame?.lat ?? 50, zmin = M?.g?.zmin ?? 0;
    list.forEach(({ v, h, y }, i) => {
      if (palette === 'plain') col.setHex(0xd9dddc);
      else if (palette === 'height') col.setHSL(0.44, 0.48, 0.78 - Math.min(1, h / 30) * 0.58);
      else if (palette === 'autumn' && !conifer) col.setHSL(0.02 + v * 0.11, 0.76, 0.47);
      else { const [H, S, L] = treeTint(conifer, v, h, lat, zmin + (y || 0)); col.setHSL(H, S, L); }
      inst.setColorAt(i, col);
    });
    inst.instanceColor.needsUpdate = true;
  }
  $('treeColour').onchange = $('palette').onchange = () => {
    $('palette').disabled = !$('treeColour').checked;
    M?.treeSets?.forEach(colourTrees);
    dirty = true;
  };
  function installTrees(keep) {
    // two shapes: conifer cone, leafy crown
    // Clear trees inside the cleared Enbridge Cheecham Terminal facility pad (keep surrounding boreal forest).
    const gf = M.g?.frame;
    if (gf && Math.abs(gf.lat - 56.263) < 0.04 && Math.abs(gf.lon - (-110.914)) < 0.06) {
      const [ce, cn] = TC.toUTM(M.g.zone, -110.9140, 56.2630);
      const ox = ce - M.g.x0 - M.g.cell / 2 - (M.g.nx - 1) * M.g.cell / 2;
      const oz = M.g.y0 - M.g.cell / 2 - cn - (M.g.ny - 1) * M.g.cell / 2;
      keep = keep.filter(t => !(t.x > ox - 460 && t.x < ox + 360 && t.z > oz - 270 && t.z < oz + 270));
    }
    const cone = new THREE.ConeGeometry(1, 1, 7); cone.translate(0, 0.5, 0);
    const blob = new THREE.IcosahedronGeometry(1, 1); blob.translate(0, 1, 0);
    const sets = [];
    for (const conifer of [true, false]) {
      const list = keep.filter(t => t.conifer === conifer); if (!list.length) continue;
      const inst = new THREE.InstancedMesh(conifer ? cone : blob, treeMat, list.length);
      inst.castShadow = inst.receiveShadow = true; inst.customDepthMaterial = treeShadow;
      colourTrees({ inst, list, conifer });
      things.add(inst); sets.push({ inst, list, conifer });
    }
    if (keep.length) {                                              // trunks: crowns sit on the ground, not above it
      const cyl = new THREE.CylinderGeometry(0.7, 1, 1, 5); cyl.translate(0, 0.5, 0);
      const inst = new THREE.InstancedMesh(cyl, trunkMat, keep.length); inst.castShadow = true; inst.receiveShadow = false; inst.customDepthMaterial = treeShadow;
      things.add(inst); sets.push({ inst, list: keep, trunk: true });
    }
    M.treeSets = sets; M.trees = sets[0]?.inst || true; placeThings();
    firstUp('trees'); for (const st of sets) st.inst.visible = rise.up('trees');
  }
  async function loadTrees() {
    if (!M?.ctx || M.ctx.provisional || regional(M.g.frame) || M.trees || M.treesLoading) return;   // early buildings are enough to place trees
    M.treesLoading = true;
    const model = M, revision=M.revision;
    // Satellite surfaces hold the treetops already, and guessing trees from imagery covers bare tundra with a false forest.
    if (M.g.satShare > 0.5) {
      installTrees([]); M.treesLoading = false; stepLoad('trees', 'done', 'part of the satellite surface'); reportTimes();
      $('info3d').innerHTML += '<br>Trees are not drawn: the satellite surface already includes them'; dirty = true; warmRealistic(model); return;
    }
    await loadImagery().catch(() => {});
    if (M !== model || revision!==M.revision) return;
    status('Placing trees…'); stepLoad('trees', 'run'); const treeT0 = performance.now();
    await new Promise(r => setTimeout(r, 30));
    if (M !== model || revision!==M.revision) return;
    const current=()=>M===model && revision===M.revision;
    let result;
    try { result=await collectTrees(model,canopyColour,current); }
    catch(error) {
      if(current()) { M.treesLoading=false; status('Tree placement failed',3000); stepLoad('trees', 'err', 'failed'); reportTimes(); }
      console.error(error);
      return;
    }
    if(!current() || !result) return;
    const {keep,source,mapped}=result;
    if(mapped) $('info3d').innerHTML+='<br>'+mapped+' city tree locations · sizes estimated';
    installTrees(keep);
    M.treesLoading = false; status(null); stepLoad('trees', 'done', `${fmt(keep.length)} from ${source === 'lidar' ? 'lidar' : 'imagery'}`);
    M.times = { ...M.times, trees: performance.now() - treeT0 }; reportTimes();
    const nCon = keep.filter(t => t.conifer).length;
    const dsmCredit = source === 'lidar' && TC.dsmProvider(M.g) && !M.g.tiles?.length ? ` · ${TC.dsmProvider(M.g)}` : '';
    $('info3d').innerHTML += `<br>${fmt(keep.length)} trees from ${source === 'lidar' ? `lidar canopy (${M.surfaceCell} m surface${dsmCredit})` : 'imagery'} (${fmt(nCon)} conifer, ${fmt(keep.length - nCon)} leafy)`;
    dirty = true;
    warmRealistic(model);
  }

  function bridgeDetailVisibility(){
    if(M.transit) M.transit.visible=!compareOn && isReal() && layers.rails;
    for(const obj of [M.skyGlass,M.railings,M.suspension,M.walter]) if(obj) obj.visible=!compareOn && isReal() && layers.roads;
  }
  // ---------- pipelines: draped on the ground (or at depth of cover, seen through the ground), coloured by substance ----------
  // Click one for its licence, operator, substance, size and status, and a ground profile along it with
  // crossings. Crossings with roads and streams are marked on the ground.
  const pipeMat = new LineMaterial({ vertexColors: true, linewidth: 3, worldUnits: false, depthTest: true });
  const selMat = new LineMaterial({ color: 0xffd24a, linewidth: 6, worldUnits: false, depthTest: false });
  const COVER = 1.2;                                                // assumed depth of cover, metres: no source used here publishes the real depth
  let xray = false;
  const SUB_COL = [[/sour/i, 0xb07a10], [/natural gas|fuel gas|misc.*gas|gas/i, 0xe8c547], [/crude|oil$|^oil/i, 0x5b3a29], [/effluent|multi/i, 0x8e5aa8],
    [/salt water|produced water/i, 0x2f6f8f], [/water/i, 0x3a8fd6], [/hvp|lvp|ngl|condensate|product/i, 0xd9622b]];
  const subColor = p => { for (const [re, c] of SUB_COL) if (re.test(p?.sub || '')) return c; return 0xe8793a; };
  function disposePipes() {
    if (!M?.pipes) return; things.remove(M.pipes.line); M.pipes.line.geometry.dispose();
    if (M.pipes.crossMesh) { things.remove(M.pipes.crossMesh); M.pipes.crossMesh.geometry.dispose(); M.pipes.crossMesh.material.dispose(); M.pipes.crossMesh.dispose(); }
    disposeSel(); M.pipes = null;
  }
  // Join polylines that meet end to end (pieces cut at tile edges).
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
  // Where segment a–b meets c–d: fraction along a–b, or null.
  window.addEventListener('pipeschange', () => {
    if (!M?.ctx) return;
    composeTextures();
    makePipes();
    dirty = true;
  });
  function makePipes() {
    $('info3d').innerHTML = $('info3d').innerHTML.split('<br>').filter(line => !/pipelines? \(click/.test(line)).join('<br>');
    $('xrayBtn').classList.toggle('hidden',!M.rails?.some(o=>o.material===tunnelMat));
    if (xray) setXray(false);
    disposePipes();
    const L = M.ctx?.lines; if (!L?.lk) return;
    const xz = [], col = [], segKey = [], groups = new Map(), c = new THREE.Color();
    for (let i = 0; i < L.lk.length; i++) {
      if (L.lk[i] !== 6 || !matchesPipe(L.lprops?.[i])) continue;
      const pr = L.lprops?.[i] || null, key = pipeKey(pr), live = !pr?.st || /operat|active/i.test(pr.st);
      if (!groups.has(key)) groups.set(key, { props: pr, pieces: [] });
      groups.get(key).pieces.push(polyOf(L, i));
      c.setHex(subColor(pr)); if (!live) c.lerp(new THREE.Color(0xffffff), 0.55);   // abandoned, discontinued: paler
      for (let q = L.ls[i]; q < L.ls[i + 1] - 1; q++) {             // segments in about 2 m steps, so they follow the ground
        const ax = L.lp[2 * q], az = L.lp[2 * q + 1], bx = L.lp[2 * q + 2], bz = L.lp[2 * q + 3], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 2));
        for (let k = 0; k < n; k++) {
          const x0 = ax + (bx - ax) * k / n, z0 = az + (bz - az) * k / n, x1 = ax + (bx - ax) * (k + 1) / n, z1 = az + (bz - az) * (k + 1) / n;
          if (groundAt(x0, z0) !== groundAt(x0, z0) || groundAt(x1, z1) !== groundAt(x1, z1)) continue;   // on the model only
          xz.push(x0, z0, x1, z1); col.push(c.r, c.g, c.b, c.r, c.g, c.b); segKey.push(key);
        }
      }
    }
    if (!xz.length) return;
    const geo = new LineSegmentsGeometry(); const line = new LineSegments2(geo, pipeMat); line.renderOrder = 3;
    // crossings with roads and streams, as small discs on the ground
    const cross = []; for (const [key, gr] of groups) for (const poly of joinLines(gr.pieces)) for (const x of crossingsOf(poly, L, key)) if (x.kind !== 'pipe' && groundAt(x.x, x.z) === groundAt(x.x, x.z)) cross.push(x);
    let crossMesh = null;
    if (cross.length) {
      const disc = new THREE.CylinderGeometry(2.2, 2.2, 0.5, 16); disc.translate(0, 0.25, 0);
      crossMesh = new THREE.InstancedMesh(disc, new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }), cross.length);
      cross.forEach((x, n) => crossMesh.setColorAt(n, new THREE.Color(x.kind === 'road' ? 0x4f5a62 : 0x3a8fd6)));
      crossMesh.visible=layers.crossings; things.add(crossMesh);
    }
    M.pipes = { line, xz: new Float32Array(xz), col: new Float32Array(col), segKey, groups, cross, crossMesh };
    things.add(line);
    const nr = cross.filter(x => x.kind === 'road').length, ns = cross.length - nr;
    if (groups.size) $('info3d').innerHTML += `<br>${fmt(groups.size)} ${groups.size === 1 ? 'pipeline (click it' : 'pipelines (click one'} for details)${cross.length ? `; crossings: ${nr} road, ${ns} stream` : ''}`;
    $('xrayBtn').classList.remove('hidden');
    placeThings();
  }
  // Pipelines at depth of cover with the ground made see-through, or draped on the ground.
  function setXray(on, { place = true } = {}) {
    xray = on; $('xrayBtn').classList.toggle('on', on);
    for (const m of [...Object.values(mats), ...Object.values(mats30), wallMat]) { m.transparent = on; m.opacity = on ? 0.38 : 1; m.depthWrite = !on; m.needsUpdate = true; }
    tunnelMat.depthTest=tunnelRailMat.depthTest=isReal() && !on;
    if (on) status('Assumed depths · '+(M.pipes?COVER+' m pipe cover · ':'')+'schematic underground view',3500);
    if (place) placeThings();
  }
  const pipeY = (gnd) => (gnd === gnd ? gnd : 0) * ex + (xray ? -COVER : 0.4);

  // ---------- selected pipeline: highlight, info card with a ground profile ----------
  function disposeSel() {
    if (!M?.sel) return; things.remove(M.sel.line); M.sel.line.geometry.dispose();
    M.sel = null; $('pipeInfo').classList.add('hidden');
  }
  function selectPipe(key) {
    disposeSel(); if (!M?.pipes) return;
    const gr = M.pipes.groups.get(key); if (!gr) return;
    const L = M.ctx.lines, polys = joinLines(gr.pieces).map(p => {     // the parts of the line on the model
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
    const box = $('pipeInfo'), g = M.g;
    // ground profile every 2 m along the line (true heights), pipe at depth of cover, crossings marked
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
  const card=bindIdentify(renderer.domElement, {
    pickOwn, insarAt, pickHazard,
    state:()=>({M,cam,compareOn,planeL,xray,sheets:stackMode==='contours'}),layers,isReal,status,groundAt,selectPipe,disposeSel
  });

  const section = bindSection(el, scene, {
    state: () => ({ M, cam, ex, view, apart: !!stackMode && (opened || P > 0.01) }), groundAt, status, redraw: () => { cameraDirty = true; },
    zoomBy: f => { if (stackCam) return; if (cam === persp) persp.position.lerp(ctl.target, 1 - f); else { cam.zoom /= f; cam.updateProjectionMatrix(); } cameraDirty = true; }
  });

  // A cased plan overlay, drawn above roofs and vegetation. No guessed track elevations.
  const rideColors=['#ff9853','#43ddd9','#ffe068','#f1a5f8'];
  const rideMenu=$('rideMenu');
  function clearRides() {
    $('rideLayer').hidden=$('rideKey').hidden=true;
    rideMenu.replaceChildren();
    if(!M?.rides) return;
    removeKit(M.rides.models);
    const {ink,edge}=M.rides;
    group.remove(ink,edge);
    ink.geometry.dispose();
    ink.material.dispose();
    edge.material.dispose();
    M.rides=null;
  }
  function rideVisibility() {
    if(!M?.rides) return;
    const r=M.rides, selected=rideMenu.value;
    const show=layers.rides && !compareOn;
    const eligible=r.routes.filter((route,i)=>selected==='' || i===+selected);
    const ids=new Set(eligible.flatMap(route=>route.parts.map(part=>part.id)));
    const available=isReal() && M.ctx.structs.tracks.ways.some(w=>ids.has(w.id) && profile(w));
    $('trackOption').hidden=!available;
    const use3d=available && $('track3d').checked;
    if(use3d && show && r.scale!==ex) {
      removeKit(r.models);
      r.models=coasters(M.ctx,groundAt,ex);
      things.add(r.models);
      r.scale=ex;
    }
    if(r.models) for(const o of r.models.children) o.visible=show && use3d && ids.has(o.userData.id);
    $('rideKey').hidden=!show;
    r.edge.visible=r.ink.visible=show && !use3d;
    $('trackNote').textContent=use3d?'Estimated heights and banking · Outdoor sections only':'Plan overlay · Heights unknown · Dashes mark tunnels';
    dirty=true;
  }
  $('track3d').onchange=()=>{card.hidden=true;rideVisibility();};
  function syncRides() {
    if(!M?.rides) return;
    const {ink,edge,routes}=M.rides;
    const selected=rideMenu.value;
    rideVisibility();
    const positions=[],colors=[],owners=[];
    for(const [i,route] of routes.entries()) {
      if(selected!=='' && i!==+selected) continue;
      const color=new THREE.Color(rideColors[i%rideColors.length]);
      for(const part of route.parts) {
        for(let k=0;k<part.segments.length;k+=6) {
          for(let j=0;j<6;j++) positions.push(part.segments[k+j]);
          colors.push(color.r,color.g,color.b,color.r,color.g,color.b);
          owners.push({route,part});
        }
      }
    }
    const geometry=new LineSegmentsGeometry();
    geometry.setPositions(positions);
    geometry.setColors(colors);
    ink.geometry.dispose();
    edge.geometry=ink.geometry=geometry;
    M.rides.owners=owners;
    $('rideKey').style.setProperty('--route',selected===''?'#d5e9e9':rideColors[+selected%rideColors.length]);
    dirty=true;
  }
  function makeRides() {
    const data=M.ctx.structs?.tracks;
    if(!data?.ways.length) return;
    const routes=projectRoutes(data,(x,z)=>[x,z],groundAt);
    if(!routes.length) return;
    const geometry=new LineSegmentsGeometry();
    const line=(width,order,options)=>{
      const material=new LineMaterial({linewidth:width,depthTest:false,depthWrite:false,toneMapped:false,...options});
      material.resolution.copy(pipeMat.resolution);
      const obj=new LineSegments2(geometry,material);
      obj.renderOrder=order;
      group.add(obj);
      return obj;
    };
    M.rides={routes,edge:line(6,10,{color:0x142b36}),ink:line(3,11,{vertexColors:true})};
    rideMenu.add(new Option('All coaster routes',''));
    routes.forEach((route,i)=>rideMenu.add(new Option(route.name,String(i))));
    $('rideLayer').hidden=false;
    syncRides();
  }
  $('fitRide').onclick=()=>{
    if(!M?.rides) return;
    card.hidden=true;
    setView('plan');
    const geometry=M.rides.ink.geometry;
    geometry.computeBoundingBox();
    const box=geometry.boundingBox;
    const size=box.getSize(new THREE.Vector3());
    const centre=box.getCenter(new THREE.Vector3());
    centre.y*=ex;
    // Leave space for the toolbar, header and mobile route selector.
    const height=el.clientHeight;
    const menu=$('rideKey').getBoundingClientRect();
    const mobile=innerWidth<=650;
    const top=mobile ? 140 : menu.bottom+16;
    const bottom=mobile ? height-menu.top+54 : 130;
    const visible=Math.max(.30,1-(top+bottom)/height);
    halfH=Math.max(35,size.x/(1.6*aspect()),size.z/(2*visible));
    centre.z+=halfH*(bottom-top)/height;
    ortho.position.add(centre.clone().sub(ctl.target));
    ctl.target.copy(centre);
    resize();
    ctl.update();
  };
  rideMenu.onchange=()=>{ card.hidden=true; syncRides(); };
  $('hideRides').onclick=()=>{
    const toggle=$('rideToggle');
    toggle.checked=false;
    toggle.dispatchEvent(new Event('change'));
  };
  // Imagery colour at a model point (nearest grid vertex), or null before the imagery is in.
  function imgAt(x, z) {
    const g = M.g, img = M.imageryData, uv1 = M.uv1; if (!img || !uv1) return null;
    const i = Math.round(x / g.cell + (g.nx - 1) / 2), j = Math.round(z / g.cell + (g.ny - 1) / 2);
    if (i < 0 || j < 0 || i >= g.nx || j >= g.ny) return null;
    const k = j * g.nx + i, px = Math.min(img.width - 1, Math.max(0, Math.floor(uv1[2 * k] * img.width))), py = Math.min(img.height - 1, Math.max(0, Math.floor((1 - uv1[2 * k + 1]) * img.height)));
    const o = (py * img.width + px) * 4; return [img.data[o], img.data[o + 1], img.data[o + 2]];
  }
  // Shade: dark with no green lead over blue (building shadow on roads, lots and roofs). Canopy: green, or dark and still
  // green-leaning (conifer crowns); never bright, never shade.
  const shade = c => { const br = (c[0] + c[1] + c[2]) / 3; return br < 30 || (br < 95 && c[1] - c[2] < 6); };
  const canopyColour = c => { const br = (c[0] + c[1] + c[2]) / 3, e = exg(c); return br <= 165 && !shade(c) && (e > 0.01 || (br < 75 && e > -0.03)); };
  // Structures found only in the lidar (no footprint) that sit on green in the imagery are tree clumps: hide them.
  function hideGreenStructures() {
    const B = M?.ctx?.buildings; if (!B?.pts || !M.imageryData || M.greenChecked) return;
    M.greenChecked = true; const hide = new Set();
    for (let b = 0; b < B.base.length; b++) {
      if (B.type[b] !== 3) continue;
      const P = B.params.subarray(b * 8, b * 8 + 8), [cx, cz, ux, uz, hl, hw] = P; let green = 0, n = 0;
      for (const [u, v] of [[0, 0], [0.5, 0.5], [-0.5, 0.5], [0.5, -0.5], [-0.5, -0.5]]) {
        const c = imgAt(cx + u * hl * ux - v * hw * uz, cz + u * hl * uz + v * hw * ux); if (!c) continue; n++;
        if (exg(c) > 0.03 || ((c[0] + c[1] + c[2]) / 3 < 55 && !shade(c))) green++;   // green, or dark like conifer crowns (not shadow)
      }
      if (n && green / n >= 0.6) hide.add(b);
    }
    if (!hide.size) return;
    M.hideB = hide; disposeDetails();
    if (M.bld) { disposeBuildings(); makeBuildings(); }
    $('info3d').innerHTML = $('info3d').innerHTML.replace(/(\d[\d,]*) found in lidar/, m => `${m}, ${fmt(hide.size)} on canopy hidden`);
  }

  // Put buildings and trees on the exaggerated ground; their own heights stay true.
  // Height of a crown's lowest point: conifers branch almost to the ground; leafy trees and shrubs a little higher.
  const crownBase = t => t.conifer ? t.h * 0.06 : t.h < 6 ? t.h * 0.12 : t.h * 0.25;
  const tmpM = new THREE.Matrix4(), tmpQ = new THREE.Quaternion(), tmpS = new THREE.Vector3(), tmpP = new THREE.Vector3();
  // All vertices on a building move by the same amount when exaggeration changes, so its normals stay.
  function raise(mesh, base, top, scale) {
    mesh.userData.ex = scale;
    const geo = mesh.geometry, p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) p.array[3 * i + 1] = base[i] * scale + top[i];
    p.needsUpdate = true;
    if (!geo.attributes.normal) geo.computeVertexNormals();
    geo.computeBoundingSphere();
  }
  function placeThings() {
    if(M?.rides && M.rides.scale!==ex) rideVisibility();
    if (!M) return;
    if (M.bld) { rise.base.value = ex; M.tall = undefined; }
    if (M.bld && M.bld.userData.ex!==ex) {
      M.batches?.dispose();
      M.batches=null;
      raise(M.bld, M.bldBase, M.bldTop, ex);
    }
    for (const o of M.structs || []) { const gnd = groundAt(o.userData.x, o.userData.z); o.position.set(o.userData.x, (gnd === gnd ? gnd : 0) * ex, o.userData.z); }
    if (eqOn && M.seismicData && M.seismicGrp?.userData.ex !== ex) placeSeismic();
    if (damOn && M.damData && M.damGrp?.userData.ex !== ex) placeDams();
    if (stnOn && M.stnData && M.stnGrp?.userData.ex !== ex) placeStations();
    if (wellOn && M.wellData && M.wellGrp?.userData.ex !== ex) placeWells();
    if (M.traffic) M.traffic.update(0, ex);
    placePower(); section.place();
    if (M.pipes && (M.pipes.ex!==ex || M.pipes.xray!==xray)) {
      M.pipes.ex=ex; M.pipes.xray=xray;
      // pipelines 0.4 m above the ground, or at depth of cover in x-ray
      const xz = M.pipes.xz, pts = new Float32Array(xz.length / 2 * 3);
      for (let i = 0; i < xz.length / 2; i++) { pts[3 * i] = xz[2 * i]; pts[3 * i + 1] = pipeY(groundAt(xz[2 * i], xz[2 * i + 1])); pts[3 * i + 2] = xz[2 * i + 1]; }
      M.pipes.line.geometry.setPositions(pts); M.pipes.line.geometry.setColors(M.pipes.col);
      if (M.pipes.crossMesh) M.pipes.cross.forEach((x, n) => { const gnd = groundAt(x.x, x.z); tmpP.set(x.x, (gnd === gnd ? gnd : 0) * ex, x.z); tmpS.set(1, 1, 1); tmpM.compose(tmpP, tmpQ, tmpS); M.pipes.crossMesh.setMatrixAt(n, tmpM); });
      if (M.pipes.crossMesh) M.pipes.crossMesh.instanceMatrix.needsUpdate = true;
    }
    if (M.sel) {
      const xz = M.sel.xz, pts = new Float32Array(xz.length / 2 * 3);
      for (let i = 0; i < xz.length / 2; i++) { pts[3 * i] = xz[2 * i]; pts[3 * i + 1] = pipeY(groundAt(xz[2 * i], xz[2 * i + 1])) + 0.1; pts[3 * i + 2] = xz[2 * i + 1]; }
      M.sel.line.geometry.setPositions(pts);
    }
    for (const st of M.treeSets || []) {
      if(st.placedAt===ex && st.patch===M.patch) continue;
      st.placedAt=ex;
      st.patch=M.patch;
      st.list.forEach((t, n) => {
        const gnd = groundAt(t.x, t.z), y0 = (gnd === gnd ? gnd : 0) * ex;
        const cb = crownBase(t);
        if (st.trunk) { const w = Math.max(0.12, 0.022 * t.h); tmpP.set(t.x, y0 - 0.6, t.z); tmpS.set(w, cb + 0.9, w); }   // from below the ground into the crown
        else if (st.conifer) { tmpP.set(t.x, y0 + cb, t.z); tmpS.set(t.r, t.h - cb, t.r); }                              // cone from near the ground to the top
        else { tmpP.set(t.x, y0 + cb, t.z); tmpS.set(t.r, (t.h - cb) / 2, t.r); }                                       // crown from its base to the top
        tmpM.compose(tmpP, tmpQ, tmpS); st.inst.setMatrixAt(n, tmpM);
      });
      st.inst.instanceMatrix.needsUpdate = true;
      st.inst.computeBoundingSphere();
      st.bounds=new Map([[st.inst.geometry,st.inst.boundingSphere.clone()]]);
    }
    dirty = true;
  }

  // ---------- imagery: Esri tiles (Web Mercator) mapped with a second set of texture coordinates ----------
  async function loadImagery() {
    if (!M) return; if (M.imagery) return M.imagery;
    const g = M.g;
    const corners = TC.gridCorners(g), lons = corners.map(c => c[0]), lats = corners.map(c => c[1]);
    const lat = (Math.min(...lats) + Math.max(...lats)) / 2, span = Math.max(M.m.width, M.m.depth);
    const limit=budget().texture;
    const target = Math.max(g.cell * 0.7, span / (regional(g.frame) ? Math.min(limit,2048) : limit));
    let z = Math.max(10, Math.min(19, Math.floor(Math.log2(156543.034 * Math.cos(lat * Math.PI / 180) / target))));
    const tx = (lon, z) => (lon + 180) / 360 * 2 ** z;
    const ty = (la, z) => { const s = Math.sin(la * Math.PI / 180); return (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * 2 ** z; };
    let x0, x1, y0, y1;
    for (;;) {
      x0 = Math.floor(tx(Math.min(...lons), z)); x1 = Math.floor(tx(Math.max(...lons), z));
      y0 = Math.floor(ty(Math.max(...lats), z)); y1 = Math.floor(ty(Math.min(...lats), z));
      if ((x1 - x0 + 1) * 256 <= limit && (y1 - y0 + 1) * 256 <= limit) break; z--;
    }
    const cv = document.createElement('canvas'); cv.width = (x1 - x0 + 1) * 256; cv.height = (y1 - y0 + 1) * 256;
    const ctx = cv.getContext('2d', { willReadFrequently: true }); let done = 0; const total = (x1 - x0 + 1) * (y1 - y0 + 1);
    status('Loading imagery…');
    const model = M, saved = M.savedImagery, signal=M.abort.signal;
    if (saved) { z = saved.meta.z; x0 = saved.meta.x0 / 256; y0 = saved.meta.y0 / 256; cv.width = saved.meta.width; cv.height = saved.meta.height; }
    M.imgMeta = { z, x0: x0 * 256, y0: y0 * 256, width: cv.width, height: cv.height }; M.imgCanvas = cv;
    M.imagery = (async () => {
      const jobs = [];
      if (saved) jobs.push(createImageBitmap(saved.blob).then(b => { if(!signal.aborted) ctx.drawImage(b,0,0); b.close(); }).catch(() => {}));   // saved for field: no download
      else
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) jobs.push(new Promise(res => {
        const im = new Image(); im.crossOrigin = 'anonymous';
        const cancel=()=>{im.removeAttribute('src');finish();};
        const timeout=setTimeout(cancel,15000);
        function finish() {
          clearTimeout(timeout);
          signal.removeEventListener('abort',cancel);
          im.onerror=im.onload=null;
          res();
        }
        signal.addEventListener('abort',cancel,{once:true});
        im.onload=()=>{
          if(M===model) {
            ctx.drawImage(im,(x-x0)*256,(y-y0)*256);
            status(`Loading imagery… ${++done} of ${total}`);
          }
          finish();
        };
        im.onerror=finish;
        im.src = `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}`;
      }));
      await Promise.all(jobs);
      if (M !== model) return;
      const uv1 = TC.mercatorUV(g, { z, x0: x0 * 256, y0: y0 * 256, width: cv.width, height: cv.height });
      M.uv1 = uv1;
      M.imageryData = ctx.getImageData(0, 0, cv.width, cv.height);
      M.mesh.geometry.setAttribute('uv1', new THREE.BufferAttribute(uv1, 2));
      for (const c of Object.values(M.cmpModels || {})) c.mesh.geometry.setAttribute('uv1', M.mesh.geometry.attributes.uv1);
      const tex = canvasTex(cv, 1);
      mats.imagery.map = tex; mats.imagery.needsUpdate = true; mats30.imagery.map = tex; mats30.imagery.needsUpdate = true;
      status(null);
      if(isReal() || look==='imagery') applyLook();
      hideGreenStructures(); paintRoofs();
    })();
    return M.imagery;
  }

  // ---------- comparison models: the 30 m national model or another lidar survey, on the same grid ----------
  function addCompareModel(key, mesh, hsCanvas, label, z) {
    M.cmpModels ??= {};
    if (M.cmpModels[key]) return;
    const m = new THREE.Mesh(terrainGeo(mesh), mats30.model); m.castShadow = m.receiveShadow = true; m.visible = false;
    if (M.uv1) m.geometry.setAttribute('uv1', M.mesh.geometry.attributes.uv1);
    m.geometry.setAttribute('cline', ownHeights(mesh.pos));
    group.add(m); M.cmpModels[key] = { mesh: m, hsCanvas, label, z };
  }
  function compareWith(key, { open = true } = {}) {
    const c = M?.cmpModels?.[key]; if (!c) return false;
    if (M.mesh30 && M.mesh30 !== c.mesh) M.mesh30.visible = false;
    M.mesh30 = c.mesh; M.hs30Canvas = c.hsCanvas; M.cmpLabel = c.label; M.cmpZ = c.z; M.cmpKey = key; section.changed();
    $('cmpBtn').disabled = false; document.querySelector('[data-look="change"]').disabled = !c.z;
    // The comparison arriving in the background leaves the visible scene alone.
    if(!open && !compareOn && look!=='change') return true;
    if(open) setCompare(true); else applyLook();
    return true;
  }
  // ---------- Change: main model minus the comparison model (newer minus older), on the hillshade ----------
  // Offset check: two surveys can differ by a constant (vertical datum, calibration). The median difference on ground
  // that should not have changed — roads, and open flat ground (slope under 5 %, no canopy or roof in the lidar surface,
  // no ponds) — is taken as that offset and removed (switch: Correct survey offset). The spread of those differences
  // (1.4826 × median absolute deviation) is the noise; the threshold defaults to 2.5 × noise, 0.15–1 m, unless set.
  const chg = (() => { let thr = null, fix = true; try { thr = +localStorage.getItem('terraform.chgThr') || null; fix = localStorage.getItem('terraform.chgFix') !== '0'; } catch {} return { thr, fix }; })();
  function stableStats() {
    M.chgStats ??= {}; if (M.chgStats[M.cmpKey]) return M.chgStats[M.cmpKey];
    const g = M.g, z2 = M.cmpZ, nx = g.nx, ny = g.ny, N = g.z.length, road = new Uint8Array(N), L = M.ctx?.lines;
    if (L?.lk) for (let i = 0; i < L.lk.length; i++) {               // roads and rail: the cells under them
      if ((L.lk[i] !== 1 && L.lk[i] !== 4) || L.lb?.[i]) continue;
      const r = Math.max(0, Math.floor(L.lw[i] / 2 / g.cell) - 1);  // keep off the shoulders and ditches
      for (let q = L.ls[i]; q < L.ls[i + 1] - 1; q++) {
        const ax = L.lp[2 * q], az = L.lp[2 * q + 1], bx = L.lp[2 * q + 2], bz = L.lp[2 * q + 3], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / (g.cell / 2)));
        for (let t = 0; t <= n; t++) {
          const ci = Math.round((ax + (bx - ax) * t / n) / g.cell + (nx - 1) / 2), cj = Math.round((az + (bz - az) * t / n) / g.cell + (ny - 1) / 2);
          for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) { const ii = ci + a, jj = cj + b; if (ii >= 0 && jj >= 0 && ii < nx && jj < ny) road[jj * nx + ii] = 1; }
        }
      }
    }
    const hist = new Uint32Array(601), histR = new Uint32Array(601); let n = 0, nRoad = 0;   // differences −3…+3 m in 1 cm bins
    for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
      const k = j * nx + i, d = g.z[k] - z2[k]; if (!(d === d) || Math.abs(d) > 3 || g.ponds?.mask?.[k]) continue;
      let ok = road[k];
      if (!ok) {
        const sx = (g.z[k + 1] - g.z[k - 1]) / (2 * g.cell), sz = (g.z[k + nx] - g.z[k - nx]) / (2 * g.cell);
        ok = Math.hypot(sx, sz) < 0.05 && (!g.dsm || g.dsm[k] - g.z[k] < 0.5);
      }
      if (!ok) continue;
      const b = Math.round((d + 3) * 100); hist[b]++; n++; if (road[k]) { histR[b]++; nRoad++; }
    }
    const medOf = (h, total, lo) => { let c = 0; for (let b = 0; b < h.length; b++) { c += h[b]; if (c >= total / 2) return lo + b / 100; } return 0; };
    // Roads change least (open flat ground includes pads built or levelled between surveys): use them when there are
    // 300 or more road cells. Noise from differences within 0.75 m of the offset, so real change does not count as noise.
    let st = { n, nRoad, med: 0, noise: 0, from: 'none' };
    if (n >= 500) {
      const useR = nRoad >= 300, h = useR ? histR : hist, m = useR ? nRoad : n, med = medOf(h, m, -3), mh = new Uint32Array(601); let mm = 0;
      for (let b = 0; b < 601; b++) { if (!h[b]) continue; const dev = Math.abs(-3 + b / 100 - med); if (dev <= 0.75) { mh[Math.round(dev * 100)] += h[b]; mm += h[b]; } }
      st = { n, nRoad, med, noise: 1.4826 * medOf(mh, mm, 0), from: useR ? 'roads' : 'roads and open flat ground' };
    }
    return M.chgStats[M.cmpKey] = st;
  }
  const autoThr = st => st.n >= 500 ? Math.min(1, Math.max(0.15, Math.ceil(2.5 * st.noise * 20) / 20)) : 0.3;
  function changeCanvas() {
    const { g } = M, z2 = M.cmpZ, st = stableStats(), off = chg.fix && st.n >= 500 ? st.med : 0, thr = chg.thr ?? autoThr(st);
    const cv = document.createElement('canvas'); cv.width = g.nx; cv.height = g.ny;
    const c = cv.getContext('2d'); c.drawImage(M.hsCanvas(), 0, 0, g.nx, g.ny);
    const im = c.getImageData(0, 0, g.nx, g.ny), d = im.data;
    for (let k = 0; k < g.z.length; k++) {
      const dz = g.z[k] - z2[k] - off; if (!(dz === dz) || Math.abs(dz) < thr) continue;
      const a = Math.min(1, 0.35 + 0.65 * (Math.abs(dz) - thr) / 1.5) * 0.85, col = dz > 0 ? [59, 127, 196] : [194, 73, 61];
      for (let q = 0; q < 3; q++) d[4 * k + q] = d[4 * k + q] * (1 - a) + col[q] * a;
    }
    c.putImageData(im, 0, 0);
    // the panel: threshold, offset, noise
    $('chgThr').value = thr; $('chgThrV').textContent = `${thr.toFixed(2)} m${chg.thr == null ? ' (auto)' : ''}`; $('chgFix').checked = chg.fix;
    $('chgNote').innerHTML = st.n < 500 ? `Not enough stable ground (roads, open flat ground) to check the offset between the surveys.`
      : `${chg.fix ? `Offset corrected: ${off >= 0 ? '+' : ''}${off.toFixed(2)} m` : `Offset not corrected (measured ${st.med >= 0 ? '+' : ''}${st.med.toFixed(2)} m)`}, from ${st.from === 'roads' ? `${fmt(st.nRoad)} cells on roads` : `${fmt(st.n)} cells on roads and open flat ground`}. Noise about ±${st.noise.toFixed(2)} m.`
        + ` <span class="leg"><i style="background:#3b7fc4"></i>higher now <i style="background:#c2493d"></i>lower now</span>`;
    return cv;
  }
  const redrawChange = () => { if (look === 'change' && M?.cmpZ) applyLook(); };
  $('chgThr').oninput = () => { chg.thr = +$('chgThr').value; try { localStorage.setItem('terraform.chgThr', chg.thr); } catch {} redrawChange(); };
  $('chgAuto').onclick = () => { chg.thr = null; try { localStorage.removeItem('terraform.chgThr'); } catch {} redrawChange(); };
  $('chgFix').onchange = () => { chg.fix = $('chgFix').checked; try { localStorage.setItem('terraform.chgFix', chg.fix ? '1' : '0'); } catch {} redrawChange(); };

  // ---------- Sentinel-1 InSAR active ground deformation (NRCan pilot 2017–2024, 40 m) ----------
  let insarOn = false, insarMode = 'vertical', insarThr = 3, insarFlip = true, insarToken = 0;
  function updateInSARNote(entry) {
    $('insarThrV').textContent = `±${insarThr.toFixed(1)} mm/yr`;
    if (!entry) { $('insarNote').textContent = 'Reading NRCan Sentinel-1 InSAR (2017–2024)…'; return; }
    if (entry.error) { $('insarNote').textContent = `Could not load InSAR: ${entry.error}`; return; }
    if (entry.data.empty) { $('insarNote').textContent = entry.data.reason; return; }
    const spec = mod.insar?.INSAR_MODES?.[insarMode] || mod.insar?.INSAR_MODES?.vertical || { neg: 'subsiding', pos: 'uplifting' };
    const { minMm, maxMm } = entry.data;
    const negCol = insarFlip ? '#2f7ec7' : '#c93b2b', posCol = insarFlip ? '#c93b2b' : '#2f7ec7';
    $('insarNote').innerHTML = `Range ${minMm >= 0 ? '+' : ''}${minMm.toFixed(1)} to ${maxMm >= 0 ? '+' : ''}${maxMm.toFixed(1)} mm/yr (2017–2024, 40 m).`
      + ` <span class="leg"><i style="background:${negCol}"></i>${spec.neg} <i style="background:${posCol}"></i>${spec.pos}</span><br>NRCan Sentinel-1 pilot · may contain processing artifacts.`;
  }
  async function loadInSAR() {
    if (!M || !insarOn) return;
    const model = M, mode = insarMode, tok = ++insarToken;
    M.insar ??= {};
    if (M.insar[mode]) { updateInSARNote(M.insar[mode]); applyLook(); return; }
    updateInSARNote(null);
    status('Reading NRCan InSAR ground movement…');
    try {
      await bring(model, 'insar', mode);
      if (M !== model || tok !== insarToken || !insarOn) return;
      updateInSARNote(model.insar[mode]);
      status(null);
      applyLook();
    } catch (err) {
      if (M !== model || tok !== insarToken || err.name === 'AbortError') return;
      console.warn(err);
      updateInSARNote({ error: err.message || 'request failed' });
      status(null);
    }
  }
  function syncAnalysisUI() {
    dispatchEvent(new Event('mapschange'));
  }
  let meetCv = null;                                                 // the menu bar's own map: where the ticked ones meet
  function clearOverlays(except = '') {
    meetCv = null;
    if (except !== 'ana'   && anaOn)   { anaOn = false;   $('anaPnl').classList.add('hidden'); }
    if (except !== 'insar' && insarOn) { insarOn = false; $('insarPnl').classList.add('hidden'); }
    if (except !== 'flood' && floodOn) { floodOn = false; $('floodPnl').classList.add('hidden'); }
    if (except !== 'geo'   && geoOn)   { geoOn = false;   $('geoPnl').classList.add('hidden'); }
    if (except !== 'wet'   && wetOn)   { wetOn = false;   $('wetPnl').classList.add('hidden'); }
    if (except !== 'pf'    && pfOn)    { pfOn = false;    $('pfPnl').classList.add('hidden'); }
    if (except !== 'wf'    && wfOn)    { wfOn = false;    $('wfPnl').classList.add('hidden'); }
    syncAnalysisUI();
  }
  function setInSAR(on) {
    insarOn = !!on && !!M && inInSAR(M.g.frame);
    if (insarOn) clearOverlays('insar');
    $('insarPnl').classList.toggle('hidden', !insarOn);
    syncAnalysisUI();
    if (insarOn) { loadInSAR(); }
    else if (M) applyLook();
  }
  function insarAt(x, z) {
    if (!M) return '';
    const g = M.g, e = g.x0 + g.nx * g.cell / 2 + x, n = g.y0 - g.ny * g.cell / 2 - z;
    if (anaOn && M.ana) {
      const s = M.ana.sampleLocal(x, z);
      if (!s) return '';
      if (anaMode === 'twi') return !(s.twi === s.twi) ? 'Open water' : `TWI ${s.twi.toFixed(1)} · upslope ${s.open ? 'at least ' : ''}${s.areaHa >= 1 ? `${s.areaHa.toFixed(2)} ha` : `${Math.round(s.areaHa * 10000)} m²`}${s.open ? ', more comes from outside the site' : ''} · slope ${s.deg.toFixed(1)} deg`;
      return `Slope ${s.deg.toFixed(1)} deg (${s.pct.toFixed(0)}%, ${s.hv})${s.aspect ? ` facing ${s.aspect}` : ''}, ${M.ana.slope.cell} m grid`;
    }
    if (wfOn && M.wf?.data && !M.wf.data.empty && mod.geohazards) {
      const hit = mod.geohazards.wildfireAt(M.wf.data, e, n);
      return hit ? [hit.name, hit.detail].filter(Boolean).join(' · ') : 'No mapped burn at this point';
    }
    if (pfOn && M.pf?.[0]?.data && !M.pf[0].data.empty && mod.geohazards) {
      const hit = mod.geohazards.permafrostAt(M.pf[0].data, e, n);
      return hit ? [hit.name, hit.detail].filter(Boolean).join(' · ') : 'No mapped permafrost at this point';
    }
    if (geoOn && M.geo?.[geoKind]?.data && !M.geo[geoKind].data.empty && mod.geology) {
      const hit = mod.geology.geologyAt(M.geo[geoKind].data, e, n), step = M.geo[geoKind].data.stepAt?.(e, n);
      if (step) return [`Bedrock surface ${mod.geology.stepName(step)} above sea level`, mod.geology.depthRange(groundAt(x, z) + g.zmin, step), hit && [hit.name, hit.detail].filter(Boolean).join(' · '), M.geo[geoKind].data.sourceLabel].filter(Boolean).join(' · ');
      if (hit) return [hit.name, hit.detail, M.geo[geoKind].data.sourceLabel].filter(Boolean).join(' · ');
      const d = M.geo[geoKind].data; if (d.source === 'AGS_LINES') return `${readMap(geoKind, maps.shape(geoKind), boxOf(g), x, z)} · ${d.sourceLabel}`;   // the line within 50 m, or that there is none
      return d.source === 'AGS' ? `${geoKind === 'aggregate' ? 'No sand or gravel mapped' : 'Not mapped'} here · ${d.sourceLabel}` : `${d.sourceLabel}, read from its colours`;
    }
    if (wetOn && M.wet?.data && !M.wet.data.empty && mod.wetlands) {
      const [lon, lat] = TC.fromUTM(g.zone, e, n);
      const cls = M.wet.data.sampleLonLat(lon, lat);
      const from = `${M.wet.data.source}, ${M.wet.data.res} m`; return mod.wetlands.WETLAND_CLASSES[cls] ? `Wetland: ${mod.wetlands.WETLAND_CLASSES[cls].name} (${from})` : cls === mod.wetlands.NO_DATA ? `No wetland data here (${from})` : `Not wetland (${from})`;
    }
    if (floodOn && M.flood?.[floodMode]?.data && !M.flood[floodMode].data.empty && mod.flood) {
      const [lon, lat] = TC.fromUTM(g.zone, e, n);
      const pct = M.flood[floodMode].data.sampleLonLat(lon, lat);
      const spec = mod.flood.FLOOD_MODES[floodMode] || mod.flood.FLOOD_MODES.historic;
      return Number.isFinite(pct) ? `Flood susceptibility (${spec.label}): ${Math.round(pct)}%` : '';
    }
    if (!insarOn || !M.insar?.[insarMode]?.data || M.insar[insarMode].data.empty || !mod.insar) return '';
    const [lon, lat] = TC.fromUTM(g.zone, e, n);
    const mm = M.insar[insarMode].data.sampleLonLat(lon, lat);
    if (!Number.isFinite(mm)) return 'InSAR: no signal';
    const spec = mod.insar.INSAR_MODES[insarMode] || mod.insar.INSAR_MODES.vertical;
    const dir = Math.abs(mm) < 0.5 ? 'stable' : mm < 0 ? spec.neg : spec.pos;
    return `InSAR ${spec.label}: ${mm >= 0 ? '+' : ''}${mm.toFixed(1)} mm/yr (${dir})`;
  }
  $('insarMode').onchange = () => { insarMode = $('insarMode').value; if (insarOn) loadInSAR(); };
  $('insarThr').oninput = () => { insarThr = +$('insarThr').value; if (insarOn && M?.insar?.[insarMode]) { updateInSARNote(M.insar[insarMode]); applyLook(); } };
  $('insarFlip').onchange = () => { insarFlip = $('insarFlip').checked; if (insarOn && M?.insar?.[insarMode]) { updateInSARNote(M.insar[insarMode]); applyLook(); } };

  // ---------- NRCan Flood Susceptibility (30 m) + Historical Flood Archive ----------
  let floodOn = false, floodMode = 'historic', floodThr = 20, floodExt = true, floodToken = 0;
  function updateFloodNote(entry, hist) {
    $('floodThrV').textContent = `${floodThr}%`;
    if (!entry) { $('floodNote').textContent = 'Reading NRCan flood susceptibility and historical archive…'; return; }
    if (entry.error) { $('floodNote').textContent = `Could not load flood data: ${entry.error}`; return; }
    if (entry.data.empty) { $('floodNote').textContent = entry.data.reason; return; }
    const evs = hist?.events || [];
    const yrs = evs.length ? `Recorded floods nearby: ${evs.slice(0, 6).map(e => e.year).join(', ')}${evs.length > 6 ? ` (+${evs.length - 6})` : ''}.` : hist?.failed?.includes('flood records') ? '' : 'No recorded NRCan flood events near this frame.', lost = hist?.failed?.length ? `Could not load: ${hist.failed.join(' and ')}. Turn Flood off and on to try again.` : '';
    $('floodNote').innerHTML = `Peak ${Math.round(entry.data.maxPct)}% susceptibility (30 m). A national model for regional screening: not a flood chance for one spot.`
      + ` <span class="leg"><i style="background:#2980d6"></i>susceptibility <i style="background:#d646b2"></i>mapped flood</span><br>${[yrs, lost].filter(Boolean).join(' ')}`;
  }
  async function loadFlood() {
    if (!M || !floodOn) return;
    const model = M, mode = floodMode, tok = ++floodToken;
    M.flood ??= {};
    if (M.flood[mode] && M.floodHist && !M.floodHist.failed?.length) { updateFloodNote(M.flood[mode], M.floodHist); applyLook(); return; }
    updateFloodNote(null, null);
    status('Reading NRCan flood susceptibility & historical archive…');
    try {
      await bring(model, 'flood', mode);
      if (M !== model || tok !== floodToken || !floodOn) return;
      updateFloodNote(model.flood[mode], model.floodHist);
      status(null);
      applyLook();
    } catch (err) {
      if (M !== model || tok !== floodToken || err.name === 'AbortError') return;
      console.warn(err);
      updateFloodNote({ error: err.message || 'request failed' }, null);
      status(null);
    }
  }
  function setFlood(on) {
    floodOn = !!on && !!M && inFlood(M.g.frame);
    if (floodOn) clearOverlays('flood');
    $('floodPnl').classList.toggle('hidden', !floodOn);
    syncAnalysisUI();
    if (floodOn) { loadFlood(); }
    else if (M) applyLook();
  }
  $('floodMode').onchange = () => { floodMode = $('floodMode').value; if (floodOn) loadFlood(); };
  $('floodThr').oninput = () => { floodThr = +$('floodThr').value; if (floodOn && M?.flood?.[floodMode]) { updateFloodNote(M.flood[floodMode], M.floodHist); applyLook(); } };
  $('floodExt').onchange = () => { floodExt = $('floodExt').checked; if (floodOn && M?.flood?.[floodMode]) applyLook(); };

  // ---------- Surficial & Bedrock Geology (AGS in Alberta, NRCan GSC across Canada) ----------
  let geoOn = false, geoKind = 'surficial', geoOp = 0.55, geoToken = 0;
  function updateGeoNote(entry) {
    $('geoOpV').textContent = `${Math.round(geoOp * 100)}%`;
    if (!entry) { $('geoNote').textContent = 'Reading surficial / bedrock geology…'; return; }
    if (entry.error) { $('geoNote').textContent = `Could not load geology: ${entry.error}`; return; }
    if (entry.data.empty) { $('geoNote').textContent = entry.data.reason || 'No geology data in this frame.'; return; }
    const escG = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    const leg = entry.data.legend.slice(0, 6).map(u => `<span class="leg"><i style="background:rgb(${u.rgb.join(',')})"></i>${escG(u.label)}</span>`).join(' ');
    $('geoNote').innerHTML = `${escG(entry.data.sourceLabel)}.${leg ? '<br>' + leg : ''}${entry.data.source === 'AGS' ? '<br>Click terrain to read unit &amp; lithology.' : ''}`;
  }
  async function loadGeology() {
    if (!M || !geoOn) return;
    const model = M, kind = geoKind, tok = ++geoToken;
    M.geo ??= {};
    if (M.geo[kind]) { updateGeoNote(M.geo[kind]); applyLook(); return; }
    updateGeoNote(null);
    status('Reading surficial / bedrock geology…');
    try {
      await bring(model, 'geo', kind);
      if (M !== model || tok !== geoToken || !geoOn) return;
      updateGeoNote(model.geo[kind]);
      status(null);
      applyLook();
    } catch (err) {
      if (M !== model || tok !== geoToken || err.name === 'AbortError') return;
      console.warn(err);
      updateGeoNote({ error: err.message || 'request failed' });
      status(null);
    }
  }
  function setGeo(on) {
    geoOn = !!on && !!M && inGeology(M.g.frame);
    if (geoOn) clearOverlays('geo');
    $('geoPnl').classList.toggle('hidden', !geoOn);
    syncAnalysisUI();
    if (geoOn) { loadGeology(); }
    else if (M) applyLook();
  }
  $('geoOp').oninput = () => { geoOp = +$('geoOp').value / 100; if (geoOn && M?.geo?.[geoKind]) { updateGeoNote(M.geo[geoKind]); applyLook(); } };

  // ---------- Canadian Wetland Inventory v3A (10 m national COG) ----------
  let wetOn = false, wetOp = 0.65, wetToken = 0;
  const wetClasses = new Set([1, 2, 3, 4, 5]);
  function updateWetNote(entry) {
    $('wetOpV').textContent = `${Math.round(wetOp * 100)}%`;
    if (!entry) { $('wetNote').textContent = 'Reading Canadian Wetland Inventory (10 m)…'; return; }
    if (entry.error) { $('wetNote').textContent = `Could not load wetlands: ${entry.error}`; return; }
    if (entry.data.empty) { $('wetNote').textContent = entry.data.reason; return; }
    const shown = [...wetClasses].reduce((s, c) => s + (entry.data.counts?.[c] || 0), 0);
    const pct = entry.data.total ? (shown / entry.data.total * 100).toFixed(1) : '0.0';
    $('wetNote').textContent = `${pct}% shown (${entry.data.source || 'CWI v3A'}, ${entry.data.res} m). Click terrain to identify class.`;
  }
  async function loadWetlands() {
    if (!M || !wetOn) return;
    const model = M, tok = ++wetToken;
    if (M.wet) { updateWetNote(M.wet); applyLook(); return; }
    updateWetNote(null);
    status('Reading Canadian Wetland Inventory (10 m)…');
    try {
      await bring(model, 'wet');
      if (M !== model || tok !== wetToken || !wetOn) return;
      updateWetNote(model.wet);
      status(null);
      applyLook();
    } catch (err) {
      if (M !== model || tok !== wetToken || err.name === 'AbortError') return;
      console.warn(err);
      updateWetNote({ error: err.message || 'request failed' });
      status(null);
    }
  }
  function setWet(on) {
    wetOn = !!on && !!M && inWetlands(M.g.frame);
    if (wetOn) clearOverlays('wet');
    $('wetPnl').classList.toggle('hidden', !wetOn);
    syncAnalysisUI();
    if (wetOn) { loadWetlands(); }
    else if (M) applyLook();
  }
  $('wetOp').oninput = () => { wetOp = +$('wetOp').value / 100; if (wetOn && M?.wet) { updateWetNote(M.wet); applyLook(); } };
  for (const cb of document.querySelectorAll('[data-wcls]')) cb.onchange = () => {
    const c = +cb.dataset.wcls;
    if (cb.checked) wetClasses.add(c); else wetClasses.delete(c);
    if (wetOn && M?.wet) { updateWetNote(M.wet); applyLook(); }
  };

  // ---------- Permafrost (Government of Canada / AAFC National Ecological Framework) ----------
  let pfOn = false, pfLayer = 0, pfOp = 0.55, pfToken = 0;
  function updatePfNote(entry) {
    $('pfOpV').textContent = `${Math.round(pfOp * 100)}%`;
    if (!entry) { $('pfNote').textContent = 'Reading permafrost extent & ground ice…'; return; }
    if (entry.error) { $('pfNote').textContent = `Could not load permafrost: ${entry.error}`; return; }
    if (entry.data.empty) { $('pfNote').textContent = entry.data.reason; return; }
    const escP = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    const leg = entry.data.legend.map(u => `<span class="leg"><i style="background:rgb(${u.rgb.join(',')})"></i>${escP(u.label)}</span>`).join(' ');
    $('pfNote').innerHTML = `${leg}<br>Click terrain for zone &amp; ground ice content.`;
  }
  async function loadPermafrost() {
    if (!M || !pfOn) return;
    const model = M, layer = pfLayer, tok = ++pfToken;
    M.pf ??= {};
    if (M.pf[layer]) { updatePfNote(M.pf[layer]); applyLook(); return; }
    updatePfNote(null);
    status('Reading permafrost extent & ground ice…');
    try {
      await bring(model, 'pf', layer);
      if (M !== model || tok !== pfToken || !pfOn) return;
      updatePfNote(model.pf[layer]);
      status(null);
      applyLook();
    } catch (err) {
      if (M !== model || tok !== pfToken || err.name === 'AbortError') return;
      console.warn(err);
      updatePfNote({ error: err.message || 'request failed' });
      status(null);
    }
  }
  function setPermafrost(on) {
    pfOn = !!on && !!M && inPermafrost(M.g.frame);
    if (pfOn) clearOverlays('pf');
    $('pfPnl').classList.toggle('hidden', !pfOn);
    syncAnalysisUI();
    if (pfOn) { loadPermafrost(); }
    else if (M) applyLook();
  }
  $('pfOp').oninput = () => { pfOp = +$('pfOp').value / 100; if (pfOn && M?.pf?.[pfLayer]) { updatePfNote(M.pf[pfLayer]); applyLook(); } };

  // ---------- Local 1 m Lidar Slope Angle & Drainage / Topographic Wetness Index (TWI) ----------
  let anaOn = false, anaMode = 'slope', anaThr = 5; const anaThrs = { slope: 5, twi: 8 };
  function syncAnaControls() {
    const sl = $('anaThr');
    if (anaMode === 'twi') { sl.min = '4'; sl.max = '14'; sl.step = '0.5'; sl.value = String(anaThr); $('anaThrV').textContent = `TWI ${anaThr.toFixed(1)}`; }
    else { sl.min = '0'; sl.max = '35'; sl.step = '1'; sl.value = String(anaThr); $('anaThrV').textContent = `${anaThr} deg`; }
    if (!M?.ana) return;
    $('anaNote').innerHTML = anaMode === 'twi'
      ? `D8 drainage / wetness from ${M.ana.wet.cell} m grid. <span class="leg"><i style="background:#4eced0"></i>seepage <i style="background:#183492"></i>channel</span><br>Rain on this site only. Water coming from outside is not counted. Rivers and lakes are left out. Click terrain for TWI &amp; upslope area.`
      : `Steepest ${M.ana.maxSlope.toFixed(0)} deg (${M.ana.slope.cell} m grid). <span class="leg"><i style="background:#7cb062"></i>5–15 <i style="background:#ecc244"></i>15–25 <i style="background:#e47c2e"></i>25–35 <i style="background:#c63026"></i>35–45 <i style="background:#741222"></i>45+</span><br>Click terrain for slope, %, H:V &amp; aspect.`;
  }
  function setAnalysis(on) {
    anaOn = !!on && !!M;
    if (anaOn) clearOverlays('ana');
    $('anaPnl').classList.toggle('hidden', !anaOn);
    syncAnalysisUI();
    if (anaOn) {
      const model = M;
      if (model.ana) { syncAnaControls(); applyLook(); }
      else loadMod('terrain-analysis').then(ta => {
        if (M !== model || !anaOn) return;
        model.ana ??= ta.computeTerrainAnalysis(model.g);
        syncAnaControls();
        applyLook();
      }).catch(console.warn);
    } else if (M) applyLook();
  }
  const setAnaMode = m => { anaMode = m; anaThr = anaThrs[m]; };
  $('anaThr').oninput = () => { anaThrs[anaMode] = anaThr = +$('anaThr').value; syncAnaControls(); if (anaOn) applyLook(); };

  // ---------- Wildfire Burn History (NRCan NBAC) ----------
  let wfOn = false, wfOp = 0.58, wfToken = 0;
  function updateWfNote(entry) {
    $('wfOpV').textContent = `${Math.round(wfOp * 100)}%`;
    if (!entry) { $('wfNote').textContent = 'Reading historical wildfire burn scars…'; return; }
    if (entry.error) { $('wfNote').textContent = `Could not load wildfires: ${entry.error}`; return; }
    if (entry.data.empty) { $('wfNote').textContent = entry.data.reason; return; }
    const yrs = entry.data.years.slice(0, 6).join(', ') + (entry.data.years.length > 6 ? ` (+${entry.data.years.length - 6})` : '');
    $('wfNote').innerHTML = `Burn years: ${yrs}. <span class="leg"><i style="background:#e0522c"></i>2015+ <i style="background:#d99234"></i>2000–14 <i style="background:#a8844c"></i>pre-2000</span><br>Click burn scar for fire year &amp; area.`;
  }
  async function loadWildfires() {
    if (!M || !wfOn) return;
    const model = M, tok = ++wfToken;
    if (M.wf) { updateWfNote(M.wf); applyLook(); return; }
    updateWfNote(null);
    status('Reading historical wildfire burn scars…');
    try {
      await bring(model, 'wf');
      if (M !== model || tok !== wfToken || !wfOn) return;
      updateWfNote(model.wf);
      status(null);
      applyLook();
    } catch (err) {
      if (M !== model || tok !== wfToken || err.name === 'AbortError') return;
      updateWfNote({ error: err.message || 'request failed' });
      status(null);
    }
  }
  function setWildfires(on) {
    wfOn = !!on && !!M && inWildfires(M.g.frame);
    if (wfOn) clearOverlays('wf');
    $('wfPnl').classList.toggle('hidden', !wfOn);
    syncAnalysisUI();
    if (wfOn) { loadWildfires(); }
    else if (M) applyLook();
  }
  $('wfOp').oninput = () => { wfOp = +$('wfOp').value / 100; if (wfOn && M?.wf) { updateWfNote(M.wf); applyLook(); } };

  // ---------- one way in to every ground map, for the menus and the map wall ----------
  // Each map is fetched once per model, whoever asks first. A failed one can be asked for again.
  const FETCH = {
    insar: async (m, mode) => { const im = await loadMod('insar'); const data = await getOverlay(`insar|${mode}|${siteKey(m.g)}`, () => im.fetchInSAR(m.g.frame, mode, { signal: m.abort.signal })); (m.insar ??= {})[mode] = { data, sampled: data.empty ? null : im.sampleGridInSAR(m.g, data) }; },
    flood: async (m, mode) => {
      const fm = await loadMod('flood'), sk = siteKey(m.g);
      const [data, hist] = await Promise.all([
        getOverlay(`flood|${mode}|${sk}`, () => fm.fetchFloodSusceptibility(m.g.frame, mode, { signal: m.abort.signal })),
        (m.floodHist?.failed?.length ? null : m.floodHist) || (m.floodPast ??= getOverlay(`floodHist|${sk}`, () => fm.fetchHistoricalFloods(m.g, { signal: m.abort.signal })).catch(e => { m.floodPast = null; throw e; })),
      ]);
      m.floodHist = hist; if (hist.failed?.length) { m.floodPast = null; delete m.mapJobs[`flood|${mode}`]; }   // the next time Flood is turned on it asks again
      (m.flood ??= {})[mode] = { data, sampled: data.empty ? null : fm.sampleGridFlood(m.g, data) };
    },
    geo: async (m, kind) => { const gm = await loadMod('geology'); const data = await getOverlay(`geo|${kind}|${siteKey(m.g)}`, () => gm.fetchGeology(m.g, kind, { signal: m.abort.signal })); (m.geo ??= {})[kind] = { data }; },
    wet: async m => { const wm = await loadMod('wetlands'); const data = await getOverlay(`wet|${siteKey(m.g)}`, () => wm.fetchWetlands(m.g.frame, { signal: m.abort.signal })); m.wet = { data, sampled: data.empty ? null : wm.sampleGridWetlands(m.g, data) }; },
    pf: async (m, layer) => { const gh = await loadMod('geohazards'); const data = await getOverlay(`pf|${layer}|${siteKey(m.g)}`, () => gh.fetchPermafrost(m.g, layer, { signal: m.abort.signal })); (m.pf ??= {})[layer] = { data }; },
    wf: async m => { const gh = await loadMod('geohazards'); m.wf = { data: await getOverlay(`wf|${siteKey(m.g)}`, () => gh.fetchWildfires(m.g, { signal: m.abort.signal })) }; },
    ana: async m => { const ta = await loadMod('terrain-analysis'); m.ana ??= ta.computeTerrainAnalysis(m.g); },
  };
  const bring = (m, what, part) => (m.mapJobs ??= {})[`${what}|${part ?? ''}`] ??= Promise.resolve().then(() => FETCH[what](m, part)).catch(e => { delete m.mapJobs[`${what}|${part ?? ''}`]; throw e; });
  const geoOf = kind => ({ what: 'geo', part: () => kind, pane: 'geoPnl', here: f => inGeology(f) && (['surficial', 'bedrock'].includes(kind) || inAlberta(f)), got: m => m.geo?.[kind], on: () => geoOn && geoKind === kind, set: on => { geoKind = kind; if (on && geoOn) { syncAnalysisUI(); loadGeology(); } else setGeo(on); }, paint: (hs, e) => mod.geology.paintGeology(M.g, hs, e.data, { opacity: geoOp }), sig: () => geoOp });
  const wetOf = m => { const L = m.ctx?.lines; if (m.ana && L?.rpoly && mod['terrain-analysis']) mod['terrain-analysis'].leaveOutWater(m.ana, L, m.m.width, m.m.depth); return m.ana; };
  const anaOf = mode => ({ what: 'ana', part: () => '', pane: 'anaPnl', here: () => true, got: m => m.ana && { data: mode === 'twi' ? wetOf(m) : m.ana }, on: () => anaOn && anaMode === mode, set: on => { setAnaMode(mode); setAnalysis(on); }, paint: (hs, e) => mod['terrain-analysis'].paintTerrainAnalysis(hs, e.data, { mode, threshold: anaThrs[mode] }), sig: () => mode === 'twi' ? `${anaThrs[mode]} ${!!M?.ana?.water}` : anaThrs[mode] });
  const GROUND = {
    slope: anaOf('slope'), twi: anaOf('twi'),
    insar: { what: 'insar', part: () => insarMode, pane: 'insarPnl', here: inInSAR, got: m => m.insar?.[insarMode], on: () => insarOn, set: on => setInSAR(on), paint: (hs, e) => mod.insar.paintInSAR(hs, e.sampled, { thresholdMm: insarThr, flip: insarFlip }), sig: () => [insarMode, insarThr, insarFlip] },
    permafrost: { what: 'pf', part: () => pfLayer, pane: 'pfPnl', here: inPermafrost, got: m => m.pf?.[pfLayer], on: () => pfOn, set: on => setPermafrost(on), paint: (hs, e) => mod.geohazards.paintPermafrost(M.g, hs, e.data, { opacity: pfOp }), sig: () => pfOp },
    surficial: geoOf('surficial'), bedrock: geoOf('bedrock'), bedrock_topo: geoOf('bedrock_topo'), aggregate: geoOf('aggregate'), glacial: geoOf('glacial'), structures: geoOf('structures'),
    flood: { what: 'flood', part: () => floodMode, pane: 'floodPnl', here: inFlood, got: m => m.flood?.[floodMode], on: () => floodOn, set: on => setFlood(on), paint: (hs, e) => mod.flood.paintFlood(hs, e.sampled, M.floodHist?.extent, { thresholdPct: floodThr, showExtent: floodExt }), sig: () => [floodMode, floodThr, floodExt, !!M.floodHist] },
    wetlands: { what: 'wet', part: () => '', pane: 'wetPnl', here: inWetlands, got: m => m.wet, on: () => wetOn, set: on => setWet(on), paint: (hs, e) => mod.wetlands.paintWetlands(hs, e.sampled, { opacity: wetOp, enabled: wetClasses }), sig: () => [wetOp, ...wetClasses] },
    wildfire: { what: 'wf', part: () => '', pane: 'wfPnl', here: inWildfires, got: m => m.wf, on: () => wfOn, set: on => setWildfires(on), paint: (hs, e) => mod.geohazards.paintWildfires(M.g, hs, e.data, { opacity: wfOp }), sig: () => wfOp },
  };
  const ready = () => !!M && !M.preview;
  let spot = null, trace = null;
  const clearMarks = () => { maps.mark(null); maps.trace(null); };
  const maps = {
    ids: () => ready() ? Object.keys(GROUND).filter(k => GROUND[k].here(M.g.frame)) : [],
    shown: () => meetCv ? 'meet' : Object.keys(GROUND).find(k => GROUND[k].on()) || '',
    pane: id => GROUND[id]?.pane,
    pastFloods: () => !!M?.floodHist?.extent,
    show(id) { if (M) dissolve(() => maps.put(id), 460); },
    // Both and the plain model: the picture changes size, so that fades as well
    soft: change => dissolve(change, 380),
    put(id) { if (id) { if (look === 'change') setLook('model'); GROUND[id].set(true); } else { clearOverlays(); applyLook(); } },
    paint(cv) { if (!M) return; if (!!cv !== !!meetCv) dissolve(() => maps.lay(cv), 460); else maps.lay(cv); },   // while a limit is dragged it follows at once
    lay(cv) { if (look === 'change') setLook('model'); clearOverlays(); meetCv = cv; applyLook(); },
    // 'wait' until it is here, then 'ok', 'none' (nothing mapped at this site) or 'failed'
    state(id) { const e = M && GROUND[id].got(M); return e ? (e.data.empty ? 'none' : 'ok') : M?.mapFail?.[id] ? 'failed' : 'wait'; },
    why: id => GROUND[id].got(M)?.data.reason || M?.mapFail?.[id] || '',
    async load(id) {
      const m = M, G = GROUND[id]; if (!ready() || G.got(m)) return;
      try { await bring(m, G.what, G.part()); if (m.mapFail) delete m.mapFail[id]; } catch (e) { if (e.name === 'AbortError' || M !== m) return; console.warn(e); (m.mapFail ??= {})[id] = e.message || 'request failed'; }
      if (M === m) dispatchEvent(new CustomEvent('mapready', { detail: id }));
    },
    // the map as the model shows it, at most 512 cells across; kept until one of its settings changes
    picture(id) {
      if (!ready() || maps.state(id) !== 'ok') return null;
      const e = GROUND[id].got(M), sig = String(GROUND[id].sig()), kept = (M.mapPics ??= {})[id];
      if (kept?.sig === sig && kept.data === e.data) return kept.cv;
      return (M.mapPics[id] = { sig, data: e.data, cv: GROUND[id].paint(maps.bare(), e) }).cv;
    },
    // Hillshade in light grey, small: on it the colours of a map read true. The model keeps its own, deeper one.
    bare() {
      if (M.mapBase) return M.mapBase; const k = Math.min(1, 512 / Math.max(M.g.nx, M.g.ny)), cv = document.createElement('canvas'); cv.width = Math.max(2, Math.round(M.g.nx * k)); cv.height = Math.max(2, Math.round(M.g.ny * k));
      const c = cv.getContext('2d'); c.imageSmoothingQuality = 'high'; c.drawImage(M.hsCanvas(), 0, 0, cv.width, cv.height); const im = c.getImageData(0, 0, cv.width, cv.height), d = im.data;
      for (let i = 0; i < d.length; i += 4) d[i] = d[i + 1] = d[i + 2] = Math.min(252, 78 + .76 * (.3 * d[i] + .59 * d[i + 1] + .11 * d[i + 2]));
      c.putImageData(im, 0, 0); return M.mapBase = cv;
    },
    shape(id) {
      const e = M && GROUND[id].got(M), d = e?.data; if (!e || d.empty) return null;
      if (id === 'slope' || id === 'twi') return id === 'twi' ? { kind: 'grid', w: d.wet.w, h: d.wet.h, a: d.twi } : { kind: 'grid', w: d.slope.w, h: d.slope.h, a: d.slopeDeg };
      if (e.sampled) return { kind: 'grid', w: e.sampled.cw, h: e.sampled.ch, a: e.sampled.rates || e.sampled.pcts || e.sampled.cls };
      if (d.lines) return { kind: 'lines', lines: d.lines };
      return d.source === 'GSC' || d.source === 'AGS_BTOP' ? { kind: 'image', features: d.features, at: d.stepAt && ((e, n) => { const s = d.stepAt(e, n); return s && mod.geology ? `Rock at ${mod.geology.stepName(s)}` : ''; }) } : { kind: 'areas', features: d.features };
    },
    legend: id => M && GROUND[id].got(M)?.data.legend || [],
    years: () => M?.wf?.data.years || [],
    signs: () => { const s = mod.insar?.INSAR_MODES?.[insarMode] || { neg: 'subsiding', pos: 'uplifting' }; return { neg: s.neg, pos: s.pos, flip: insarFlip }; },
    source: id => ({ slope: `This model, ${M?.ana?.slope.cell} m`, twi: `This model, ${M?.ana?.wet.cell} m`, insar: 'NRCan, 40 m', flood: 'NRCan, 30 m', wetlands: `${M?.wet?.data.source || 'CWI v3A'}, ${M?.wet?.data.res || 10} m`, permafrost: 'Government of Canada', wildfire: 'NRCan, burned areas' })[id] || M?.geo?.[id]?.data.sourceLabel || '',
    get model() { return ready() ? M : null; },
    lines: () => M?.ctx?.lines || M?.lines0 || null,
    trees: () => (M?.treeSets || []).filter(t => !t.trunk).flatMap(t => t.list),
    // one place marked on the model, and the outline of a map laid on it
    mark(at, text = '') {
      if (spot) { group.remove(spot); spot.element.remove(); spot = null; }
      if (at && M) { const y = groundAt(...at); if (y === y) { const d = document.createElement('div'); d.className = 'spot'; d.innerHTML = '<i></i><b></b>'; d.lastChild.textContent = text; spot = new CSS2DObject(d); spot.position.set(at[0], y, at[1]); group.add(spot); } }
      cameraDirty = dirty = true;
    },
    trace(pieces) {
      if (trace) { group.remove(trace); trace.geometry.dispose(); trace.material.dispose(); trace = null; }
      if (M && pieces?.length) {
        const xyz = [], step = Math.max(M.g.cell * 2, Math.max(M.m.width, M.m.depth) / 300);
        for (const [ax, az, bx, bz] of pieces) { const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / step)); let last = null; for (let k = 0; k <= n; k++) { const x = ax + (bx - ax) * k / n, z = az + (bz - az) * k / n, y = groundAt(x, z), p = y === y ? [x, y + .4, z] : null; if (p && last) xyz.push(...last, ...p); last = p; } }
        if (xyz.length) { const mat = new LineMaterial({ color: 0x111416, linewidth: 2.2, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5, toneMapped: false }); mat.resolution.copy(pipeMat.resolution); trace = new LineSegments2(new LineSegmentsGeometry().setPositions(xyz), mat); trace.renderOrder = 3; trace.frustumCulled = false; group.add(trace); }
      }
      dirty = true;
    },
  };

  // ---------- Earthquakes & Faults (AGS AB + USGS) + Dams (NRCan + ON + OSM) ----------
  let eqOn = false, eqToken = 0, damOn = false, damToken = 0, stnOn = false, stnToken = 0, wellOn = false, wellToken = 0;
  function disposeHazardGroup(key) {
    const grp = M?.[key]; if (!grp) return;
    things.remove(grp);
    grp.traverse(o => { o.geometry?.dispose(); o.material?.map?.dispose(); o.material?.dispose(); });
    M[key] = null;
  }
  function placeSeismic() {
    disposeHazardGroup('seismicGrp');
    if (!M?.seismicData || !mod.geohazards) return;
    M.seismicGrp = mod.geohazards.buildSeismicGroup(M.seismicData, groundAt, ex, Math.max(M.m.width, M.m.depth));
    M.seismicGrp.userData.ex = ex;
    things.add(M.seismicGrp);
    applyClipping();
    dirty = true;
  }
  function placeDams() {
    disposeHazardGroup('damGrp');
    if (!M?.damData || !mod.geohazards) return;
    M.damGrp = mod.geohazards.buildDamGroup(M.damData, groundAt, ex, Math.max(M.m.width, M.m.depth));
    M.damGrp.userData.ex = ex;
    things.add(M.damGrp);
    applyClipping();
    dirty = true;
  }
  function placeStations() {
    disposeHazardGroup('stnGrp');
    if (!M?.stnData || !mod.instrumentation) return;
    M.stnGrp = mod.instrumentation.buildStationGroup(M.stnData, groundAt, ex, Math.max(M.m.width, M.m.depth));
    M.stnGrp.userData.ex = ex;
    things.add(M.stnGrp);
    applyClipping();
    dirty = true;
  }
  function placeWells() {
    disposeHazardGroup('wellGrp');
    if (!M?.wellData || !mod.instrumentation) return;
    M.wellGrp = mod.instrumentation.buildWellGroup(M.wellData, groundAt, ex, Math.max(M.m.width, M.m.depth));
    M.wellGrp.userData.ex = ex;
    things.add(M.wellGrp);
    applyClipping();
    dirty = true;
  }
  function pickHazard(ray, { compareOn: cmp = false, planeL: pl = null } = {}) {
    if (!things.visible) return null;
    const targets = [
      ...(M?.seismicGrp?.userData.pickTargets || []),
      ...(M?.damGrp?.userData.pickTargets || []),
      ...(M?.stnGrp?.userData.pickTargets || []),
      ...(M?.wellGrp?.userData.pickTargets || []),
    ].filter(o => o?.visible && o.parent?.visible !== false);
    if (!targets.length) return null;
    const hit = ray.intersectObjects(targets, false).find(h => !cmp || !pl || pl.distanceToPoint(h.point) >= 0);
    if (!hit) return null;
    const u = hit.object.userData;
    return [hit.point, u.title, u.detail];
  }
  const lostNote = failed => failed.length ? `Could not load: ${failed.join(', ')}. Turn this off and on to try again. ` : '';
  async function setSeismic(on) {
    eqOn = !!on && !!M;
    $('eqTog').classList.toggle('on', eqOn);
    $('eqNote').classList.toggle('hidden', !eqOn);
    syncAnalysisUI();
    if (!eqOn) { disposeHazardGroup('seismicGrp'); dirty = true; return; }
    const model = M, tok = ++eqToken;
    if (model.seismicData && !model.seismicData.failed.length) { placeSeismic(); return; }
    $('eqNote').textContent = 'Checking earthquakes & bedrock faults…';
    try {
      const gh = await loadMod('geohazards');
      const data = await getOverlay(`seismic|${siteKey(model.g)}`, () => gh.fetchSeismic(model.g, { signal: model.abort.signal }));
      if (M !== model || tok !== eqToken || !eqOn) return;
      model.seismicData = data;
      placeSeismic();
      const qn = data.quakes.length, fn = data.faults.length;
      $('eqNote').textContent = lostNote(data.failed) + ((qn || fn)
        ? `${data.total > qn ? `The ${qn} largest of ${fmt(data.total)} earthquakes` : `${qn} earthquake${qn === 1 ? '' : 's'}`}${fn ? ` · ${fn} fault trace${fn === 1 ? '' : 's'}` : ''}. Click markers for details.`
        : data.failed.length ? '' : `No recorded earthquakes${inAlberta(model.g.frame) ? ' or major faults' : ' (magnitude 1.5 and up)'} in this frame.`);
    } catch (err) {
      if (M !== model || tok !== eqToken || err.name === 'AbortError') return;
      $('eqNote').textContent = `Could not load seismic data: ${err.message || 'request failed'}`;
    }
  }
  async function setDams(on) {
    damOn = !!on && !!M;
    $('damTog').classList.toggle('on', damOn);
    $('damNote').classList.toggle('hidden', !damOn);
    syncAnalysisUI();
    if (!damOn) { disposeHazardGroup('damGrp'); dirty = true; return; }
    const model = M, tok = ++damToken;
    if (model.damData && !model.damData.failed.length) { placeDams(); return; }
    $('damNote').textContent = 'Checking dams & hydro sites…';
    try {
      const gh = await loadMod('geohazards');
      const data = await getOverlay(`dams|${siteKey(model.g)}`, () => gh.fetchDams(model.g, { signal: model.abort.signal }));
      if (M !== model || tok !== damToken || !damOn) return;
      model.damData = data;
      placeDams();
      $('damNote').textContent = lostNote(data.failed) + (data.length
        ? `${data.length} dam${data.length === 1 ? '' : 's'} mapped. Click markers for details.`
        : data.failed.length ? '' : 'No mapped dams in this frame.');
    } catch (err) {
      if (M !== model || tok !== damToken || err.name === 'AbortError') return;
      $('damNote').textContent = `Could not load dams: ${err.message || 'request failed'}`;
    }
  }
  async function setStations(on) {
    stnOn = !!on && !!M;
    $('stnTog').classList.toggle('on', stnOn);
    $('stnNote').classList.toggle('hidden', !stnOn);
    syncAnalysisUI();
    if (!stnOn) { disposeHazardGroup('stnGrp'); dirty = true; return; }
    const model = M, tok = ++stnToken;
    if (model.stnData && !model.stnData.failed.length) { placeStations(); return; }
    $('stnNote').textContent = 'Checking stream gauges, climate stations & piezometers…';
    try {
      const ins = await loadMod('instrumentation');
      const data = await getOverlay(`stations|${siteKey(model.g)}`, () => ins.fetchStations(model.g, { signal: model.abort.signal }));
      if (M !== model || tok !== stnToken || !stnOn) return;
      model.stnData = data;
      placeStations();
      const nh = data.filter(s => s.kind === 'hydro').length;
      const nc = data.filter(s => s.kind === 'climate').length;
      const np = data.filter(s => s.kind === 'piezo').length;
      const parts = [nh && `${nh} stream gauge${nh === 1 ? '' : 's'}`, nc && `${nc} climate`, np && `${np} piezometer${np === 1 ? '' : 's'}`].filter(Boolean);
      $('stnNote').textContent = lostNote(data.failed) + (parts.length ? `${parts.join(' · ')}. Click a station for its record.` : data.failed.length ? '' : 'No monitoring stations in this frame.');
    } catch (err) {
      if (M !== model || tok !== stnToken || err.name === 'AbortError') return;
      $('stnNote').textContent = `Could not load monitoring stations: ${err.message || 'request failed'}`;
    }
  }
  async function setWells(on) {
    wellOn = !!on && !!M && inAlberta(M.g.frame);
    $('wellTog').classList.toggle('on', wellOn);
    $('wellNote').classList.toggle('hidden', !wellOn);
    syncAnalysisUI();
    if (!wellOn) { disposeHazardGroup('wellGrp'); dirty = true; return; }
    const model = M, tok = ++wellToken;
    if (model.wellData && !model.wellData.failed.length) { placeWells(); return; }
    $('wellNote').textContent = 'Checking AER ST37 wells & AGS core boreholes…';
    try {
      const ins = await loadMod('instrumentation');
      const data = await getOverlay(`wells|${siteKey(model.g)}`, () => ins.fetchWells(model.g, { signal: model.abort.signal }));
      if (M !== model || tok !== wellToken || !wellOn) return;
      model.wellData = data;
      placeWells();
      const nc = data.filter(w => w.hasCore).length;
      $('wellNote').textContent = lostNote(data.failed) + (data.length
        ? `${data.total > data.length ? `The ${data.length} wells nearest the middle, of ${data.more ? 'more than ' : ''}${fmt(data.total)}` : `${data.length} well${data.length === 1 ? '' : 's'}`}${nc ? ` (${nc} core-logged)` : ''}. Click a well for its record.`
        : data.failed.length ? '' : 'No mapped wells or boreholes in this frame.');
    } catch (err) {
      if (M !== model || tok !== wellToken || err.name === 'AbortError') return;
      $('wellNote').textContent = `Could not load wells: ${err.message || 'request failed'}`;
    }
  }
  $('eqTog').onclick = () => setSeismic(!eqOn);
  $('damTog').onclick = () => setDams(!damOn);
  $('stnTog').onclick = () => setStations(!stnOn);
  $('wellTog').onclick = () => setWells(!wellOn);

  // ---------- Animated city road traffic ----------
  let trafficOn = false;
  function disposeTraffic() {
    if (!M?.traffic) return;
    things.remove(M.traffic.mesh);
    M.traffic.dispose();
    M.traffic = null;
  }
  function syncTraffic() {
    disposeTraffic();
    if (!trafficOn || !M?.ctx?.lines || !layers.roads) { dirty = true; return; }
    const model = M, urban = (model.ctx.buildings?.base?.length || 0) >= 8;
    const mount = tr => {
      if (M !== model || !trafficOn || !model.ctx?.lines || !layers.roads) return;
      const t = tr.createTraffic(model.ctx.lines, groundAt, { urban });
      if (!t) { dirty = true; return; }
      t.update(0, ex);
      model.traffic = t;
      things.add(t.mesh);
      applyClipping();
      dirty = true;
    };
    if (mod.traffic) mount(mod.traffic);
    else loadMod('traffic').then(mount).catch(console.warn);
  }
  $('trafficTog').onchange = () => { trafficOn = $('trafficTog').checked; syncTraffic(); };

  // ---------- exploded views, shown in place of the terrain, buildings and trees ----------
  // 'contours': the ground as solid card sheets, one per contour. 'layers': the model lifts off the ground drawn once
  // per map layer: curvature, slope, hillshade, imagery.
  // Both pull apart vertically with the Explode slider.
  let stackMode = null, explode = 0.5, stackIv = 0, stackTimer = 0;   // explode: slider value; the view eases to it
  function disposeStack() {
    clearTimeout(stackTimer); stackTimer = 0;
    clearTimeout(warmTimer); warmTimer = 0; warm = false;
    cancelAnimationFrame(hoverFrame); hoverFrame = 0;
    cancelAnimationFrame(glowFrame); glowFrame = 0;
    hovered = null; hoverTip.hidden = true;
    stack.traverse(o => { o.geometry?.dispose(); if (o.material?.userData.ownMap) o.material.map?.dispose(); o.material?.dispose(); if (o.isCSS2DObject) o.element.remove(); });
    stack.clear();
    if (M) { M.stack?.uni?.tField.value.dispose(); M.stack?.print?.dispose(); M.stack = null; }
  }
  const sheetCut = () => ({ interval: stackIv, maxCells: lightweight ? 200 : 340, maxSheets: MAX_SHEETS });
  // Cut the sheets in the worker while nothing is waiting for them, so Contours opens without a freeze.
  function warmSheets(model) {
    const cut = sheetCut(), { g } = model;
    work('contours', g.frame, { nx: g.nx, ny: g.ny, cut }).catch(() => M === model ? contourSheets(g, cut) : null).then(r => {
      if (M !== model || !r || cut.interval !== stackIv) return;
      if (!model.cutSheets) lineHeights(r.field);
      model.cutSheets = { interval: cut.interval, r }; showLines(); if (!model.preview) readyStack(model);
    });
  }
  function buildStack() {
    if (!M) return;
    disposeStack();
    if (stackMode === 'layers') return buildLayers();
    const cut = sheetCut(), r = M.cutSheets?.interval === cut.interval ? M.cutSheets.r : contourSheets(M.g, cut);
    if (!r.sheets.length) return;
    const uni = sheetUniforms(THREE, r);
    r.sheets.forEach((b, k) => {
      const sheet = new THREE.Group(); Object.assign(sheet.userData, { k, level: b.level, box: b.box });
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(b.pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(b.nor, 3));
      geo.setAttribute('uv', new THREE.BufferAttribute(gridUV(b.pos, M.g), 2));
      const mat = sheetMaterial(THREE, uni, b.index, { printed: true });
      const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false;
      sheet.add(mesh);
      stack.add(sheet);
    });
    uni.uCount.value = r.sheets.at(-1).index + 1;
    M.stack = { mode: 'contours', interval: r.interval, first: r.first, count: r.sheets.length, edgeShare: r.edgeShare, field: r.field, uni, asked: stackIv, stale: true };
    warmStack();
    $('stackIvVal').textContent = `${r.interval} m`;
    placeStack();
  }
  // The sheets carry the ground as the present look draws it: its picture is taken from straight above, light and map
  // layers included, without buildings or trees. It is taken again when the look, the light or a layer changes.
  const topCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 10); topCam.up.set(0, 0, -1);
  let printTimer = 0;
  function staleTop() {
    if (M?.stack?.mode !== 'contours') return;
    M.stack.stale = true; dirty = true;
    clearTimeout(printTimer); if (!stackCam) printTimer = setTimeout(function rest() { if (inMotion || interacting) printTimer = setTimeout(rest, 400); else if (M?.stack?.stale) printTop(); }, 700);
  }
  function printTop() {
    const st = M?.stack; if (st?.mode !== 'contours' || lost) return;
    st.stale = false; clearTimeout(printTimer);
    const { g } = M, W = (g.nx - 1) * g.cell, D = (g.ny - 1) * g.cell, most = Math.min(lightweight ? 1024 : 2048, renderer.capabilities.maxTextureSize), k = most / Math.max(W, D);
    st.print ??= new THREE.WebGLRenderTarget(Math.max(2, Math.round(W * k)), Math.max(2, Math.round(D * k)), { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: Math.min(8, renderer.capabilities.getMaxAnisotropy()) });
    const high = Math.max(1, M.m.relief) * ex + 100; Object.assign(topCam, { left: -W / 2, right: W / 2, top: D / 2, bottom: -D / 2, near: 1, far: high * 2 + 1000 }); topCam.position.set(0, high, 0); topCam.lookAt(0, 0, 0); topCam.updateProjectionMatrix();
    // Only the ground is in the picture. Everything is put back as it was before the next frame.
    const kept = [...scene.children, ...group.children].map(o => [o, o.visible]), fog = scene.fog?.density, shade = sun.shadow.intensity, planes = M.mesh.material.clippingPlanes, clear = new THREE.Color(), alpha = renderer.getClearAlpha(), px = lineUniforms.uPx.value, y = group.scale.y;
    renderer.getClearColor(clear);
    for (const [o] of kept) if (!o.isLight && o !== sun.target) o.visible = o === group || o === M.mesh;
    if (scene.fog) scene.fog.density = 0; sun.shadow.intensity = 1; M.mesh.material.clippingPlanes = null; group.scale.y = ex; lineUniforms.uPx.value = 1.3;
    renderer.shadowMap.needsUpdate = true; renderer.setClearColor(0xb9b5aa, 1);
    renderer.setRenderTarget(st.print);
    try { renderer.clear(); renderer.render(scene, topCam); }
    finally {
      renderer.setRenderTarget(null); renderer.setClearColor(clear, alpha);
      for (const [o, v] of kept) o.visible = v;
      if (scene.fog) scene.fog.density = fog; sun.shadow.intensity = shade; M.mesh.material.clippingPlanes = planes; group.scale.y = y; lineUniforms.uPx.value = px;
      forceShadow = dirty = true;
    }
    const tone = M.mesh.material.toneMapped;
    for (const sheet of stack.children) { const m = sheetMesh(sheet).material; if (m.map !== st.print.texture || m.toneMapped !== tone) { m.map = st.print.texture; m.toneMapped = tone; m.needsUpdate = true; } }
    if (!stackCam) warmStack();
  }
  // Once the model is finished and nothing is moving, the sheets are made and drawn once out of sight, so pulling the
  // model apart starts at once.
  function readyStack(model) {
    if (lightweight || regional(model.g.frame)) return;
    const look = () => {
      if (M !== model || M.stack) return;
      if (!M.shotsReady || M.starting || inMotion || interacting || compareOn || stackMode) return setTimeout(look, 600);
      buildStack(); if (M.stack) printTop();
    };
    setTimeout(look, 600);
  }

  // Raster (RGBA per grid cell, row 0 north) to a texture on the sheet's grid UVs.
  function rasterTex(rgba) {
    const { nx, ny } = M.g, cv = document.createElement('canvas'); cv.width = nx; cv.height = ny;
    cv.getContext('2d').putImageData(new ImageData(rgba, nx, ny), 0, 0);
    return canvasTex(cv);
  }
  function buildLayers() {
    const { g } = M, sg = sheetGrid(g, lightweight ? 160 : 256);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(sg.pos, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(sg.uv, 2));
    if (M.uv1) { const u = new Float32Array(sg.src.length * 2); sg.src.forEach((k, v) => { u[2 * v] = M.uv1[2 * k]; u[2 * v + 1] = M.uv1[2 * k + 1]; }); geo.setAttribute('uv1', new THREE.BufferAttribute(u, 2)); }
    geo.setIndex(new THREE.BufferAttribute(sg.index, 1)); geo.computeVertexNormals(); geo.computeBoundingSphere();
    const own = m => { m.userData.ownMap = true; return m; };
    const lit = map => own(new THREE.MeshStandardMaterial({ map, roughness: 0.95, metalness: 0, side: THREE.DoubleSide, transparent: true }));
    const flat = map => own(new THREE.MeshBasicMaterial({ map, toneMapped: false, side: THREE.DoubleSide, transparent: true }));
    // Bottom to top, under the model itself. Imagery only when it has loaded; it rebuilds the stack when it arrives.
    const sheets = [];
    if (mats.imagery.map && geo.attributes.uv1) { const t = mats.imagery.map.clone(); t.needsUpdate = true; sheets.push(['Imagery', lit(t)]); }
    sheets.push(['Hillshade', flat(canvasTex(M.hsCanvas()))]);
    sheets.push(['Slope', lit(rasterTex(slopeRGBA(g)))]);
    sheets.push(['Curvature', lit(rasterTex(curvatureRGBA(g)))]);
    const corner = groundAt(-M.m.width / 2 + g.cell, M.m.depth / 2 - g.cell);
    sheets.forEach(([label, mat], k) => {
      const sheet = new THREE.Group(); sheet.userData.k = k;
      const mesh = new THREE.Mesh(geo, mat); mat.transparent = false;
      const d = document.createElement('div'); d.className = 'lbl cmp'; d.textContent = label;
      const tag = new CSS2DObject(d); g.frame.shape === 'circle' ? tag.position.set(-M.m.width / 2, 0, 0) : tag.position.set(-M.m.width / 2, Number.isFinite(corner) ? corner : 0, M.m.depth / 2);
      sheet.add(mesh, tag); stack.add(sheet);
    });
    M.stack = { mode: 'layers', count: sheets.length };
    warmStack();
    if (!mats.imagery.map && !M.stackImgWait) { M.stackImgWait = true; loadImagery().then(() => queueLayers()).catch(() => {}); }
    placeStack();
  }
  function queueLayers() { if (stackMode !== 'layers' || !M) return; clearTimeout(stackTimer); stackTimer = setTimeout(() => { if (stackMode === 'layers' && M) buildStack(); }, 80); }
  // Pulling apart. State: stackMode (which sheets), opened (wanted apart or together).
  //   cover  sheets faded in over the terrain, 0 to 1
  //   P      progress, 0 together to 1 apart           X      Explode value being drawn
  // P runs on one lightly bouncing spring and everything follows from it: camera, thickness, gaps, shade, backdrop.
  // A change of mind half way turns round without a jump.
  // Explode moves even where the system asks for less motion: it is the point of the button. "Animate" under More turns it off.
  const still = false;
  motion.still = false; document.body.classList.remove('still');
  const SPEED = 6.5, DAMP = 0.72;
  let home = null, opened = false, stackCam = false, cover = 0, P = 0, vP = 0, X = 0.5, vX = 0;
  let animFrame = 0, lastTick = 0, tilt = null, warm = false, warmTimer = 0, stackSlow = false;
  const clamp01 = t => Math.max(0, Math.min(1, t)), smooth = t => { t = clamp01(t); return t * t * (3 - 2 * t); };
  const toward = (x, to, step) => x < to ? Math.min(to, x + step) : Math.max(to, x - step);
  function spring(x, v, to, w, dt, damp = 1) { v += (-2 * damp * w * v - w * w * (x - to)) * dt; return [x + v * dt, v]; }
  function animateStack() { if (!animFrame) { lastTick = performance.now(); animFrame = requestAnimationFrame(tickStack); } }
  // Draw new sheets once, fully clear, so buffers and shaders are on the graphics card before anything moves.
  function warmStack() { warm = true; clearTimeout(warmTimer); warmTimer = setTimeout(() => { warm = false; placeStack(); }, 200); }
  function tickStack(now) {
    animFrame = 0;
    const dt = Math.min(0.034, Math.max(0, now - lastTick) / 1000); lastTick = now;   // a slow frame delays the motion, never skips it
    const want = opened ? 1 : 0;
    if (still) { P = want; X = explode; vP = vX = 0; }
    else {
      for (let n = 0; n < 4; n++) {
        if (!opened || cover >= 0.5 || M?.stack?.mode === 'layers') [P, vP] = spring(P, vP, want, opened ? SPEED : 4.6, dt / 4, opened ? DAMP : 0.9);   // the sheets cover the terrain before they stir
        [X, vX] = spring(X, vX, explode, 11, dt / 4);
      }
    }
    if (!opened && P < 0.012) P = vP = 0;                                // landed on the plan
    const moved = Math.abs(P - want) > 0.0008 || Math.abs(vP) > 0.008, gapping = Math.abs(X - explode) > 0.0008 || Math.abs(vX) > 0.008;
    if (!moved) { P = want; vP = 0; }
    if (!gapping) { X = explode; vX = 0; }
    const coverTo = opened || P > 0 ? 1 : 0;                              // the terrain comes back once the sheets are flat again
    cover = still ? coverTo : toward(cover, coverTo, dt / 0.12);
    placeStack(); tiltCamera();
    if (!opened && P === 0 && stackCam) toHomeCamera();
    const settled = !moved && !gapping && cover === coverTo;
    if (settled && !stackMode) return finishStack();
    if (!settled) animFrame = requestAnimationFrame(tickStack);
    else dirty = true;
  }
  // Sizes at Explode value x. Contours: how far each sheet stands from its true height (contour-stack.js, partSheets).
  // Layers: each sheet clears the relief below it, plus up to a fifth of the model's width.
  function stackSizes(x) {
    const S = Math.max(M.m.width, M.m.depth), relief = (M.g.zmax - M.g.zmin) * ex;
    return { S, gap: x * (relief * 1.1 + S * 0.2), relief };
  }
  // Card about a hundredth of the model wide. Ground that mostly runs out to the edges (a plateau cut by a valley) opens
  // less, so it reads as land and not as shelving.
  function sheetsAt(p, x) {
    const S = Math.max(M.m.width, M.m.depth), n = M.stack.count, wide = smooth((M.stack.edgeShare - 0.2) / 0.35), pitch = Math.min(0.046, (0.5 - 0.08 * wide) / Math.max(1, n - 1)), step = M.stack.interval * ex;
    return partSheets(stack.children.map((s, k) => k ? (s.userData.level - M.g.zmin) * ex : 0), p, x, { step, foot: Math.max(S * 2e-4, -M.m.base * ex), card: S * 0.0105, room: 1.25 * S * pitch });
  }
  const backdrop = document.createElement('div'); backdrop.className = 'backdrop'; el.prepend(backdrop);
  // A table for the lowest sheet to rest its shadow on.
  const table = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ opacity: 0, color: 0x05080c })); table.receiveShadow = true; table.visible = false; scene.add(table);
  function placeStack() {
    if (!M) return;
    const layered = M.stack?.mode === 'layers', n = M.stack?.count || 0, z = M.stack && stackSizes(X);
    const c = M.stack && !layered ? smooth(cover) : 0, whole = c >= 1, open = smooth(P / 0.8);
    if (M.stack && !layered && !stackCam && !P && !cover) return restStack();
    group.visible = !whole; things.visible = !whole && (view !== 'plan' || layered && P > 0.25);
    // Map layers: sheet k rises by its share of the gaps, which open from the top down. The model rides on top.
    const riseOf = k => k * z.gap * (smooth((P - 0.3 * (1 - k / n)) / 0.7) + Math.max(0, P - 1)), solid = !layered || P < 0.02;
    group.position.y = things.position.y = layered ? riseOf(n) : 0;
    if (M.walls.visible !== solid) { M.walls.visible = M.bottom.visible = solid; M.grid.visible = solid && $('gridBtn').classList.contains('on'); }
    stack.visible = !!M.stack && (c > 0 || warm || layered && P > 0);
    if (!whole) group.scale.y = ex;
    // Shadows between the sheets grow as they part, redrawn with every step; the terrain keeps its own until covered.
    sun.shadow.intensity = whole ? 0.85 * smooth(P / 0.5) : 1;
    if (whole || M.stack?.whole) forceShadow = true;
    if (layered) {                                                   // the sun rises with the model, so its shadows stay as drawn and cost nothing
      const up = things.position.y; sun.position.copy(sunAt).y += up; sun.target.position.y = up;
      sun.updateMatrixWorld(); sun.target.updateMatrixWorld(); sun.shadow.updateMatrices(sun);
    }
    if (M.stack) M.stack.whole = whole;
    backdrop.style.opacity = open;
    $('explodeVal').textContent = `${Math.round(explode * 100)}%`;
    dirty = true;
    if (!M.stack) { table.visible = false; return; }
    const lift = z.S * 2e-4;
    stack.scale.y = layered ? ex : 1;
    table.visible = whole && open > 0; table.scale.setScalar(z.S * 6); table.material.opacity = 0.16 * open;
    const at = layered ? null : sheetsAt(P, X); table.position.y = layered ? Math.min(0, M.m.base * ex) : at.top[0] - at.th[0] - lift;
    const uni = M.stack.uni;
    if (uni) { uni.uApart.value = open; uni.uEx.value = ex; }
    for (const sheet of stack.children) {
      const k = sheet.userData.k;
      if (layered) {
        sheet.position.y = (sheet.userData.y = riseOf(k)) / ex;
        sheet.visible = riseOf(k + 1) - sheet.userData.y > z.S * 0.004;      // hidden until it is clear of the sheet above
      } else {
        const top = at.top[k] + k * lift, th = at.th[k];
        sheet.scale.y = th; sheet.position.y = top - th; sheet.userData.y = uni.uTops.value[Math.min(MAX_SHEETS - 1, Math.round((sheet.userData.level - M.stack.first) / M.stack.interval))] = top;
      }
      for (const o of sheet.children) {
        if (o.isMesh) {                                                 // while fading: painted lowest first, no shadows
          if (layered) continue;
          o.visible = c > 0 || warm; o.material.opacity = c;
          o.material.depthTest = o.material.depthWrite = whole; o.renderOrder = whole ? -1 - k : k;   // apart: top sheet first, so hidden ground is skipped, not shaded
          o.castShadow = o.receiveShadow = whole;
        } else if (o.isCSS2DObject) o.element.style.opacity = smooth(P * 2);
      }
    }
  }
  // Made but not in use: out of sight, or for a moment drawn fully clear.
  function restStack() {
    stack.visible = warm; dirty = true;
    for (const sheet of stack.children) { const o = sheetMesh(sheet); o.visible = warm; o.material.opacity = 0; o.material.depthTest = o.material.depthWrite = false; o.castShadow = o.receiveShadow = false; sheet.scale.y = 1; }
  }
  // Exploded views open from Plan view only. The plan's orthographic camera hands over to a perspective camera
  // straight overhead with the same framing, which then tilts down and turns a little as the sheets pull apart.
  // Closing swings back to overhead from wherever the camera is, then hands back to the plan camera as it was.
  // Overhead, the perspective camera starts almost orthographic (a 2 degree lens from far away, framed like the plan),
  // so the hand-over from the plan shows no jump; the lens widens to the normal 35 degrees as it tilts down.
  // The end pose is fitted to the window, and refitted as the gap changes, until the person takes the camera by drag or zoom.
  const OVER = 89.95 * Math.PI / 180, FOV0 = 2, FOV1 = 35, APART = 28;
  // Apart, the camera keeps facing the way it did and only steps back and tips to a good height.
  let endA = 0.16, endE = 34 * Math.PI / 180;
  const halfOf = (d, fov) => d * Math.tan(fov * Math.PI / 360);
  function sphereOf(c, target) {
    const off = c.position.clone().sub(target), d = off.length();
    return { a: Math.atan2(off.x, off.z), e: Math.asin(Math.max(-1, Math.min(1, off.y / d))), half: halfOf(d, c.fov) };
  }
  // Where to stand to see the whole stack at Explode value x, clear of the bars: { a, e, half, at }.
  const fitCam = new THREE.PerspectiveCamera(), fitV = new THREE.Vector3();
  function fitPose(x) {
    const z = stackSizes(x), w = M.m.width / 2, d = M.m.depth / 2, pts = [], n = M.stack.count;
    const box = (x0, z0, x1, z1, y) => pts.push([x0, y, z0], [x1, y, z0], [x0, y, z1], [x1, y, z1]);
    if (M.stack.mode === 'layers') { box(-w, -d, w, d, 0); box(-w, -d, w, d, n * z.gap + z.relief); }
    else { const { top } = sheetsAt(1, x); box(-w, -d, w, d, 0); for (const s of stack.children) box(...s.userData.box, top[s.userData.k]); }
    const H = Math.max(1, el.clientHeight), hi = 1 - 2 * Math.min(0.2, 92 / H), lo = -1 + 2 * Math.min(0.25, 104 / H);
    const at = new THREE.Vector3(0, pts.at(-1)[1] * 0.4, 0); let half = Math.max(w, d) * 1.2;
    fitCam.fov = APART; fitCam.aspect = aspect(); fitCam.near = 1; fitCam.far = 1e7; fitCam.updateProjectionMatrix();
    for (let i = 0; i < 7; i++) {
      standAt(fitCam, at, endA, endE, half / Math.tan(APART * Math.PI / 360)); fitCam.updateMatrixWorld();
      let x0 = 9, x1 = -9, y0 = 9, y1 = -9;
      for (const p of pts) { fitV.set(...p).project(fitCam); x0 = Math.min(x0, fitV.x); x1 = Math.max(x1, fitV.x); y0 = Math.min(y0, fitV.y); y1 = Math.max(y1, fitV.y); }
      const e = fitCam.matrixWorld.elements;
      at.addScaledVector(fitV.set(e[0], e[1], e[2]), (x0 + x1) / 2 * half * fitCam.aspect).addScaledVector(fitV.set(e[4], e[5], e[6]), ((y0 + y1) - (hi + lo)) / 2 * half);
      half *= Math.max((x1 - x0) / 1.88, (y1 - y0) / (hi - lo));
    }
    return { a: endA, e: endE, half, at };
  }
  function standAt(c, t, a, e, d) { c.position.set(t.x + Math.sin(a) * Math.cos(e) * d, t.y + Math.sin(e) * d, t.z + Math.cos(a) * Math.cos(e) * d); c.lookAt(t); }
  // Where the camera was before the model came apart, and where it goes back to.
  const homePose = () => ({ ...home.pose, at: home.pose.at.clone() });
  function toExplodedCamera() {
    const target = ctl.target.clone(), off = cam.position.clone().sub(target), d = off.length();
    const pose = { a: view === 'plan' ? 0 : Math.atan2(off.x, off.z), e: view === 'plan' ? OVER : Math.asin(Math.max(-1, Math.min(1, off.y / d))), half: cam === persp ? halfOf(d, FOV1) : halfH / ortho.zoom, at: target, fov: cam === persp ? FOV1 : FOV0 };
    home = { pose, pos: cam.position.clone(), d };
    endA = view === 'plan' ? 0.16 : pose.a; endE = view === 'plan' ? 34 * Math.PI / 180 : Math.max(24 * Math.PI / 180, Math.min(42 * Math.PI / 180, pose.e));
    cam = persp; ctl = ctlP; ctlO.enabled = false; ctlP.enabled = false; ctlP.enableRotate = true;
    persp.up.set(0, 1, 0); ctlP.target.copy(target);
    tilt = { from: homePose(), to: fitPose(explode), auto: true, last: new THREE.Vector3() };
    stackCam = true; placeSun(); tiltCamera();
  }
  function tiltCamera() {
    if (!tilt || cam !== persp) return;
    if (opened && P === 1 && !vP && X === explode && tilt.done) return;
    if (tilt.auto && opened) tilt.to = fitPose(X);
    const f = smooth(P / (tilt.span || 0.68)), { from, to } = tilt;
    let da = to.a - from.a; da = Math.atan2(Math.sin(da), Math.cos(da));
    const a = from.a + da * f, e = from.e + (to.e - from.e) * f, half = from.half + (to.half - from.half) * f;
    const fov = from.fov + (APART - from.fov) * f, d = half / Math.tan(fov * Math.PI / 360), t = ctl.target.lerpVectors(from.at, to.at, f);
    // Depth range hugs the model while the lens is far away, so close sheets do not flicker.
    const reach = 4 * Math.max(M.m.width, M.m.depth);
    persp.fov = fov; persp.near = Math.max(1, d - reach); persp.far = Math.max(400000, d + reach); persp.updateProjectionMatrix();
    // Realistic haze: matches the plan at first, clears as the model comes apart.
    if (scene.fog?.isFogExp2) {
      if (fogHeld.fog !== scene.fog) { restoreFog(); fogHeld.fog = scene.fog; fogHeld.base = scene.fog.density; }
      scene.fog.density = fogHeld.base * home.d / d * (1 - f);
    }
    standAt(cam, t, a, e, d); cameraDirty = dirty = true;
    tilt.last.copy(cam.position);
    tilt.done = opened && P === 1;
    if (tilt.done) { ctlP.enabled = true; ctlP.update(); tilt.last.copy(cam.position); }
  }
  // After a drag, pan or zoom the camera is the person's: the fitted pose no longer steers it.
  function letGo() { if (tilt?.done && tilt.last.distanceToSquared(persp.position) > 1e-6) tilt = null; }
  const fogHeld = { fog: null, base: 0 };
  function restoreFog() { if (fogHeld.fog) fogHeld.fog.density = fogHeld.base; fogHeld.fog = null; }
  function freeLens() { persp.fov = FOV1; persp.near = 1; persp.far = 400000; persp.updateProjectionMatrix(); restoreFog(); }
  function toHomeCamera() {
    tilt = null; stackCam = false;
    freeLens();
    ctlP.enabled = true;
    if (view === 'persp') { persp.position.copy(home.pos); ctlP.target.copy(home.pose.at); ctlP.update(); }
    else { cam = ortho; ctl = ctlO; ctlO.enabled = true; }
    placeSun(); resize(); dirty = cameraDirty = true;
  }
  // While the model is apart, the mouse wheel pulls it: scrolling down narrows the gaps and then puts it back together,
  // from any camera angle. Together, the wheel zooms as usual. Ctrl or Cmd + wheel, and trackpad pinch, always zoom.
  let wheelHeld = 0;
  el.addEventListener('wheel', e => {
    if (!M || e.ctrlKey || e.metaKey) return;
    const now = performance.now(), going = stackCam && !opened;
    if (!opened && !going && now - wheelHeld > 250) return;            // on the plan the wheel zooms, once the scroll that closed the model has run out
    e.preventDefault(); e.stopPropagation(); wheelHeld = now;
    if (!e.deltaY) return;
    if (!opened) return;
    if (e.deltaY < 0 && P < 0.9) return;                               // the rest of the scroll that opened it does not also widen the gaps
    letGo(); explode = clamp01(explode - e.deltaY * (e.deltaMode === 1 ? 0.04 : 0.0012));
    if (e.deltaY > 0 && explode < 0.06) { explode = 0; setStack(null, false); }
    $('explode').value = Math.round(explode * 100); animateStack();
  }, { capture: true, passive: false });

  // Hover a contour sheet: it lights up warm and a tag gives its elevation range. Fades in and out.
  const hoverTip = document.createElement('div'); hoverTip.className = 'lbl cmp stackTip'; hoverTip.hidden = true; el.appendChild(hoverTip);
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), GLOW = new THREE.Color(0xb4eddb);
  let hovered = null, hoverAt = null, hoverFrame = 0, glowFrame = 0, glowLast = 0;
  function sheetMesh(sheet) { return sheet.children.find(o => o.isMesh); }
  // Sheets are flat on top, so no triangle tests: from the highest sheet down, meet the sheet's plane and keep the
  // first sheet that reaches that far. Cut edges are not picked.
  function sheetUnder(r) {
    if (Math.abs(r.direction.y) < 1e-6) return null;
    for (let i = stack.children.length - 1; i >= 0; i--) {
      const sheet = stack.children[i], t = (sheet.userData.y - r.origin.y) / r.direction.y; if (t <= 0) continue;
      const h = fieldAt(M.stack.field, r.origin.x + t * r.direction.x, r.origin.z + t * r.direction.z);
      if (h >= sheet.userData.level || (i === 0 && h === h)) return sheet;
    }
    return null;
  }
  function pickSheet() {
    hoverFrame = 0;
    if (stackMode !== 'contours' || !M?.stack || (P > 0 && P < 0.97) || !hoverAt || interacting) return setHover(null);   // on the plan: the tag alone
    const r = renderer.domElement.getBoundingClientRect();
    ndc.set((hoverAt.x - r.left) / r.width * 2 - 1, -(hoverAt.y - r.top) / r.height * 2 + 1);
    ray.setFromCamera(ndc, cam);
    setHover(sheetUnder(ray.ray));
    if (hovered) {
      const lo = hovered.userData.level, hi = lo + M.stack.interval;
      hoverTip.textContent = `${fmt(lo)} – ${fmt(hi)} m`;
      hoverTip.style.left = `${hoverAt.x - r.left + 14}px`; hoverTip.style.top = `${hoverAt.y - r.top + 14}px`;
    }
    hoverTip.hidden = !hovered;
  }
  function setHover(sheet) {
    if (sheet === hovered) return;
    hovered = sheet;
    if (!sheet) hoverTip.hidden = true;
    if (!glowFrame) { glowLast = performance.now(); glowFrame = requestAnimationFrame(glowTick); }
  }
  // Each sheet's glow eases toward 1 when hovered, 0 when not (about 0.12 s time constant).
  function glowTick(now) {
    glowFrame = 0;
    const k = 1 - Math.exp(-Math.min(64, now - glowLast) / 120); glowLast = now;
    let busy = false;
    for (const sheet of stack.children) {
      const mesh = sheetMesh(sheet); if (!mesh?.material.emissive) continue;
      const g0 = sheet.userData.glow || 0, to = sheet === hovered ? 1 : 0;
      let g1 = g0 + (to - g0) * k; if (Math.abs(to - g1) < 0.01) g1 = to;
      if (g1 !== g0) { sheet.userData.glow = g1; mesh.material.emissive.copy(GLOW).multiplyScalar(0.3 * g1); busy = true; }
      if (g1 !== to) busy = true;
    }
    dirty = true;
    if (busy) glowFrame = requestAnimationFrame(glowTick);
  }
  el.addEventListener('pointermove', e => {
    if (e.pointerType === 'touch' || stackMode !== 'contours') return;
    hoverAt = { x: e.clientX, y: e.clientY };
    if (!hoverFrame) hoverFrame = requestAnimationFrame(pickSheet);
  });
  el.addEventListener('pointerleave', () => { hoverAt = null; setHover(null); });

  function finishStack() {
    if (stackCam) toHomeCamera();
    group.position.y = things.position.y = 0;
    if (M) { M.walls.visible = M.bottom.visible = true; M.grid.visible = $('gridBtn').classList.contains('on'); }
    cancelAnimationFrame(animFrame); animFrame = 0;
    opened = stackSlow = false; cover = P = vP = vX = 0; X = explode; backdrop.style.opacity = 0; table.visible = false;
    if (lightweight || M?.stack?.mode !== 'contours') disposeStack(); else { setHover(null); restStack(); }   // kept for next time
    group.scale.y = ex; group.visible = true; things.visible = view !== 'plan'; stack.visible = false;
    sun.shadow.intensity = 1; forceShadow = true;                        // redraw shadows now, without the sheets
    dirty = true;
  }
  const finishStackNow = () => { stackMode = null; finishStack(); stackButtons(); };
  // mode: 'contours', 'layers' or null (none). open: apart or together. Works from any view.
  function setStack(mode, open) {
    if (!M || M.preview) mode = null;
    if (mode) { pullKind = mode; if (compareOn) setCompare(false); }
    stackMode = mode; opened = !!mode && open;
    if (mode && (M.stack?.mode !== mode || M.stack.asked !== (mode === 'contours' ? stackIv : undefined))) {
      buildStack();
      if (stackCam && M.stack) { placeSun(); P = Math.min(P, 0.3); vP = 0; if (tilt) tilt.done = false; else tilt = { from: homePose(), to: null, auto: true, last: new THREE.Vector3() }; }   // new sheets part from together
    }
    if (mode && !M.stack) { stackMode = null; opened = false; status('This site is too flat for contours', 2600); }
    if (opened && explode < 0.02) { explode = 0.5; $('explode').value = 50; }
    if (opened && mode === 'contours' && M.stack.stale) printTop();
    if (opened && !stackCam) { X = explode; toExplodedCamera(); }
    if (!opened && stackCam) {
      // Once the person has moved the camera, go back from where it is; otherwise the same path runs backwards.
      if (!tilt || (tilt.done && tilt.last.distanceToSquared(persp.position) > 1e-6)) tilt = { from: homePose(), to: { ...sphereOf(persp, ctlP.target), at: ctlP.target.clone(), fov: persp.fov }, last: new THREE.Vector3() };
      if (P > 0.98) tilt.span = 1;                                     // on the way back the camera turns through the whole motion, not its last part
      tilt.done = false;
      ctlP.enabled = false;
    }
    stackButtons();
    if (M) animateStack();
  }
  // What the present view leaves out, so that the menus can say which switches do nothing in it: [layers, why].
  const STANDING = ['trees', 'crossings', 'buildings', 'power', 'stations', 'dams', 'quakes', 'wells'];
  function leftOut() {
    if (opened && stackMode === 'contours') return [[...STANDING, 'lines', 'labels', 'grid'], 'Not when apart'];
    if (opened && stackMode === 'layers') return [['grid'], 'Not when apart'];
    if (view === 'plan') return [STANDING, 'Not in Plan'];
    return compareOn ? [['labels'], 'Not in Compare'] : [[], ''];
  }
  function stackButtons() {
    dispatchEvent(new Event('viewchange'));
    $('stackRow').classList.toggle('hidden', !stackMode); $('pullTog').classList.toggle('on', opened);
    $('slopeKey').classList.toggle('hidden', stackMode !== 'layers');
  }
  // Pull apart: with a value from 0 (together) to 1, sets how far; without one, says how far it is now.
  let pullKind = 'contours';
  function pull(v) {
    if (v === undefined) return opened ? explode : 0;
    if (!M || M.preview) return;
    if (v < 0.05) { if (opened) setStack(null, false); return; }
    letGo(); explode = v; $('explode').value = Math.round(v * 100);
    if (opened) animateStack(); else setStack(pullKind, true);
  }

  // Get Realistic ready while nothing is moving, so the first switch to it does not freeze: ground cover, roof
  // fittings, tree crowns and shaders. One piece at a time, and never while the person is moving the view.
  function warmRealistic(model) {
    const revision = model.revision, B = model.ctx?.buildings;
    const load = t => { if (t?.image) renderer.initTexture(t); };
    const jobs = [
      // The ground maps: their paper, and one shader for each, so the first press of any map does not wait for one.
      () => { maps.bare(); },
      () => model.ana ? undefined : loadMod('terrain-analysis').then(ta => { if (M === model) model.ana ??= ta.computeTerrainAnalysis(model.g); }).catch(() => {}),
      ...['ana', 'insar', 'flood', 'geo', 'wet', 'pf', 'wf'].map(k => () => {
        const m = mats[k]; if (!m.map) { m.map = canvasTex(Object.assign(document.createElement('canvas'), { width: 2, height: 2 })); m.needsUpdate = true; }
        const ground = model.mesh.material; model.mesh.material = m; const ready = renderer.compileAsync(model.mesh, cam, scene); model.mesh.material = ground; return ready.catch(() => {});
      }),
      // Pictures for the other looks go to the graphics card ahead of the first switch, one at a time.
      () => { if (look !== 'hillshade') { ensureTextures('hillshade'); load(mats.hillshade.map); } },
      () => { const ground = model.mesh.material; model.mesh.material = mats.hillshade; const ready = renderer.compileAsync(scene, cam); model.mesh.material = ground; return ready.catch(() => {}); },
      () => paintSurface(),
      () => load(surface.cover.value),
      () => load(mats.imagery.map),
      () => { if (B?.base && layers.buildings && model.fittings === undefined) { model.fittings = fittings(B, model.hideB, inside); if (model.fittings) { model.fittings.visible = false; things.add(model.fittings); } } },
      () => { for (const st of model.treeSets || []) st.rich ??= st.trunk ? branchGeometry() : crownGeometry(st.conifer); },
      ...spareSteps(model),
      () => {
        const ground = model.mesh.material, walls = model.bld?.material, fog = scene.fog;
        model.mesh.material = mats.realistic; if (model.bld) model.bld.material = facadeMat; scene.fog = new THREE.FogExp2(0xe8d9c8, fogDensity(Math.max(model.m.width, model.m.depth)));
        const ready = renderer.compileAsync(scene, cam);                 // shaders start building here; the swap back is before the next frame
        model.mesh.material = ground; if (model.bld) model.bld.material = walls; scene.fog = fog;
        return built = ready.catch(() => {});
      },
      // Then each look is put on for one single point of the picture, and taken off before the next frame. That finds
      // every shader and picture it needs. Only while the card is up, so a slow device never waits for it.
      () => rehearse('hillshade'),
      () => rehearse('realistic'),
    ];
    let built = null;
    const rehearse = l => built?.then(() => {
      if (M !== model || model.revision !== revision || look !== 'model' || maps.shown() || stackMode || stackCam || compareOn || lost || view !== 'persp' || !busy()) return;
      const was = renderer.shadowMap.needsUpdate;
      try {
        setLook(l); updateDetail();
        renderer.setScissorTest(true); renderer.setScissor(0, 0, 1, 1); renderer.shadowMap.needsUpdate = true; renderer.render(scene, cam);
      } finally { renderer.setScissorTest(false); setLook('model'); updateDetail(); renderer.shadowMap.needsUpdate = was; forceShadow = true; dirty = true; }
    });
    // While the card is up this runs without breaks, as its last step. Whatever is left after four seconds goes on quietly.
    const t0 = performance.now(), busy = () => loadState?.ready.state === 'run', finish = () => { if (busy()) stepLoad('ready', 'done'); };
    const next = () => {
      if (M !== model || model.revision !== revision) return; if (isReal() || !jobs.length) return finish(); if (busy() && performance.now() - t0 > 4000) finish();
      if (inMotion || interacting || animFrame || compareOn) return setTimeout(next, 500);
      let after = null; try { after = jobs.length <= 2 ? jobs.shift()() : void jobs.shift()(); } catch (error) { console.warn('Realistic preparation skipped:', error); return finish(); }
      if (after) after.catch(error => console.warn('Look preparation skipped:', error)).then(() => setTimeout(next, 16)); else setTimeout(next, busy() ? 16 : 120);
    };
    if (!regional(model.g.frame)) { stepLoad('ready', 'run'); setTimeout(next, busy() ? 60 : 900); }
  }

  function applyLook() {
    if (!M) return;
    let key = look === 'imagery' && !mats.imagery.map ? 'model' : look;
    // The map is painted once and kept (maps.picture), so putting it on again is only a change of texture.
    const wear = (k, cv) => { const m = mats[k], old = m.map; key = k; if (!cv || old?.image === cv) return; m.map = canvasTex(cv); if (!old) m.needsUpdate = true; old?.dispose(); };
    if (meetCv) wear('ana', meetCv);
    else if (insarOn && M.insar?.[insarMode]?.sampled) wear('insar', maps.picture('insar'));
    else if (floodOn && M.flood?.[floodMode]?.sampled) wear('flood', maps.picture('flood'));
    else if (geoOn && M.geo?.[geoKind]?.data && !M.geo[geoKind].data.empty) wear('geo', maps.picture(geoKind));
    else if (wetOn && M.wet?.sampled) wear('wet', maps.picture('wetlands'));
    else if (pfOn && M.pf?.[pfLayer]?.data && !M.pf[pfLayer].data.empty) wear('pf', maps.picture('permafrost'));
    else if (anaOn && M.ana) wear('ana', maps.picture(anaMode));
    else if (wfOn && M.wf?.data && !M.wf.data.empty) wear('wf', maps.picture('wildfire'));
    if (key === 'change' && !M.cmpZ) key = 'hillshade';
    if (key === 'change') { const old = mats.change.map; mats.change.map = canvasTex(changeCanvas()); mats.change.needsUpdate = true; old?.dispose(); $('chgTitle').textContent = `Change against ${M.cmpLabel}`; }
    $('chgPnl').classList.toggle('hidden', key !== 'change');
    ensureTextures();
    // Preserve the schematic underground track in the analytical looks only.
    tunnelMat.depthTest = tunnelRailMat.depthTest = isReal() && !xray;
    if (M.bld) M.bld.material = isReal() ? facadeMat : bldMat;
    bridgeDetailVisibility();
    M.mesh.material = mats[key]; if (M.mesh30) M.mesh30.material = mats30[key === 'change' || key === 'insar' || key === 'flood' || key === 'geo' || key === 'wet' || key === 'pf' || key === 'ana' || key === 'wf' ? 'hillshade' : isReal() ? 'model' : key];
    if(M.patchMesh) M.patchMesh.material=M.mesh.material;
    M.mesh.castShadow = key !== 'hillshade';
    staleTop();
    applyClipping(); dirty = true;
    dispatchEvent(new Event('lookchange'));
  }
  function setLook(l) {
    if (l === 'imagery') l = 'realistic';                             // links from before Imagery was taken out
    clearOverlays();
    const switching = isReal() !== (l === 'realistic');
    if (switching) {
      if (isReal()) realScale=ex; else lastScale=ex;
      ex=l==='realistic' ? realScale : lastScale;
      $('vx').value=ex; $('vxVal').textContent=ex;
      group.scale.y=ex;
    }
    look = l;
    if (!switching) placeSun();                                      // Hillshade has a light of its own
    if (M && switching) {
      placeSun();
      if (ownRealMesh(M.ctx?.buildings)) swapBuildings();
      placeThings();
    }
    document.querySelectorAll('[data-look]').forEach(b => b.classList.toggle('on', b.dataset.look === l));
    if (!M) return;
    applyLook();
  }

  // ---------- before / after: national 30 m model against lidar, split by a moving cut ----------
  let compareOn = false, split = 0.5;
  const planeL = new THREE.Plane(new THREE.Vector3(1, 0, 0), 0), plane30 = new THREE.Plane(new THREE.Vector3(-1, 0, 0), 0);
  function applyClipping() {
    if (!M) return;
    bridgeDetailVisibility();
    const W = M.m.width, sx = -W / 2 + split * W;
    planeL.constant = -sx; plane30.constant = sx;
    const on = compareOn && !!M.mesh30;
    rideVisibility();
    for (const k of ['model', 'imagery', 'hillshade', 'change', 'insar', 'flood', 'geo', 'wet', 'pf', 'ana', 'wf']) { mats[k].clippingPlanes = on ? [planeL] : null; mats30[k].clippingPlanes = on ? [plane30] : null; }
    mats.realistic.clippingPlanes = on ? [planeL] : null;
    wallMat.clippingPlanes = null;
    if (M.mesh30) M.mesh30.visible = on;
    for (const o of [...(M.structs || []), M.damGrp, M.seismicGrp, M.stnGrp, M.wellGrp, M.traffic?.mesh].filter(Boolean)) o.traverse(child=>{
      if (child.isMesh) child.castShadow=!on;
      if (child.material) child.material.clippingPlanes=on ? [planeL] : null;
    });
    if (M.bld) { M.bld.material.clippingPlanes = on ? [planeL] : null; M.bld.castShadow = !on; }
    treeMat.clippingPlanes = trunkMat.clippingPlanes = on ? [planeL] : null;
    for (const st of M.treeSets || []) st.inst.castShadow = !on;     // shadow maps ignore the cut: no stray shadows on the 30 m side
    if (on) {
      if (!M.cmpLabels) {
        const mk = () => { const d = document.createElement('div'); d.className = 'lbl cmp'; const o = new CSS2DObject(d); group.add(o); return o; };
        M.cmpLabels = [mk(), mk()];
      }
      const [a, b] = M.cmpLabels, y = M.m.relief * 1.05 + 10, D = M.m.depth;
      a.element.textContent = M.cmpLabel || '30 m model';
      b.element.textContent = `${M.g.source.startsWith('HRDEM') ? `Lidar ${M.g.source.replace('HRDEM ', '')}` : M.g.source}${M.survey ? ` · ${M.survey.name}` : ''}`;
      a.position.set((-W / 2 + sx) / 2, y, -D / 2); b.position.set((sx + W / 2) / 2, y, -D / 2);
      a.visible = split > 0.12; b.visible = split < 0.88;
    } else if (M.cmpLabels) M.cmpLabels.forEach(o => o.visible = false);
    dirty = true;
  }
  function setCompare(on) {
    $('cmpBtn').disabled = !M?.mesh30;
    compareOn = on && !!M?.mesh30;
    $('cmpBtn').classList.toggle('on', compareOn); $('cmpBar').classList.toggle('hidden', !compareOn);
    if(compareOn) applyLook(); else applyClipping();
    dispatchEvent(new Event('viewchange'));
  }

  function aspect() { const w = el.clientWidth || innerWidth, h = el.clientHeight || innerHeight; return Math.max(80, w - inset) / Math.max(1, h); }   // el is 0 × 0 while hidden
  // The card covers the left of the view, so the model is centred in what is left. Folding the card slides it across.
  let inset = 0, insetTo = 0;
  function frameLens() { const w = el.clientWidth, h = el.clientHeight; if (w && h) for (const c of [persp, ortho]) inset ? c.setViewOffset(w, h, -inset / 2, 0, w, h) : c.clearViewOffset(); cameraDirty = true; }
  function setInset(px) {
    const start = insetTo === inset; insetTo = px; if (!M || el.classList.contains('hidden')) { inset = px; frameLens(); return; }
    if (start && inset !== px) requestAnimationFrame(function step() { inset += (insetTo - inset) * 0.22; if (Math.abs(insetTo - inset) < 0.5) inset = insetTo; frameLens(); if (inset !== insetTo) requestAnimationFrame(step); });
  }
  function setView(v) {
    if (stackCam || stackMode) { stackMode = null; finishStack(); }
    view = v; things.visible = v !== 'plan';                // Plan view is a map: no buildings, trees or pipes standing up in it
    stackButtons();
    document.querySelectorAll('[data-view]').forEach(b => b.classList.toggle('on', b.dataset.view === v));
    if (!M) return;
    const S = Math.max(M.m.width, M.m.depth), target = new THREE.Vector3(0, M.m.relief * 0.3 * ex, 0);
    // Frame tall landmarks before asynchronous context loads. Keep the
    // user's camera untouched when switching looks or rebuilding in place.
    const {g,m}=M;
    const peaks = siteLandmarks((lon,lat)=>{
      const [e,n]=TC.toUTM(g.zone,lon,lat);
      return [e-g.x0-g.cell*g.nx/2,g.y0-g.cell*g.ny/2-n];
    },m.width/2,m.depth/2).map(({key,x,z})=>new THREE.Vector3(x,
      (groundAt(x,z)||0)*ex+({cn:553.3,eiffel:330,calgary:191,bow:236,brook:247}[key]||0),z));
    const wheel=observationWheels.find(({center})=>{
      const [e,n]=TC.toUTM(g.zone,...center);
      return Math.hypot(e-g.frame.e,n-g.frame.n)<S*.2;
    });
    const tallest=Math.max(0,...peaks.map(p=>p.y));
    if (v!=='plan' && tallest>S*.35) target.y=Math.max(target.y,(tallest-S*.28)*.46);
    const place = (camera, az, el2, dist) => {
      const a = az * Math.PI / 180, e = el2 * Math.PI / 180;
      if (v!=='plan' && peaks.length) {
        const back = new THREE.Vector3(Math.sin(a)*Math.cos(e),Math.sin(e),Math.cos(a)*Math.cos(e));
        const right = new THREE.Vector3(Math.cos(a),0,-Math.sin(a));
        const up = new THREE.Vector3().crossVectors(back,right);
        const points=[...peaks];
        for (const x of [-m.width/2,m.width/2]) for (const z of [-m.depth/2,m.depth/2])
          points.push(new THREE.Vector3(x,m.base*ex,z));
        for (const point of points) {
          const delta=point.clone().sub(target);
          const span=Math.max(Math.abs(delta.dot(up))/.77,Math.abs(delta.dot(right))/.94/aspect());
          if (camera===persp) dist=Math.max(dist,delta.dot(back)+span/Math.tan(persp.fov*Math.PI/360));
          else halfH=Math.max(halfH,span);
        }
      }
      camera.position.set(target.x + Math.sin(a) * Math.cos(e) * dist, target.y + Math.sin(e) * dist, target.z + Math.cos(a) * Math.cos(e) * dist);
    };
    ctl.enabled = false;
    if (v === 'persp') {
      cam = persp; ctl = ctlP; persp.up.set(0, 1, 0); place(persp, wheel?.key==='eye'?-77:wheel?-52:-28, wheel?24:34, S * 2.3 * Math.max(1, 1.3 / aspect()));
      ctlP.enableRotate = true;
    } else {
      cam = ortho; ctl = ctlO; halfH = S * (v === 'plan' ? 0.66 : 0.88) * Math.max(1, 1.1 / aspect()); ortho.zoom = 1;
      if (v === 'plan') { ortho.up.set(0, 0, -1); place(ortho, 0, 89.999, S * 3); ctlO.enableRotate = false; }
      else { ortho.up.set(0, 1, 0); place(ortho, -45, 35.264, S * 3); ctlO.enableRotate = true; }
    }
    ctl.enabled = true; ctl.target.copy(target); cam.lookAt(target);
    resize(); ctl.update(); dirty = true;
  }

  let shape = 0;                                                     // the view's last width over height
  function resize() {
    const w = el.clientWidth, h = el.clientHeight; if (!w || !h) return;
    // In a view narrower than the model, opening the section or the maps must not shrink the model: come as much closer.
    const now = w / h, was = shape; shape = now;
    if (M && was && was !== now && !stackCam) {
      const k = n => Math.max(1, n / now) / Math.max(1, n / was);
      if (k(1.3) !== 1) persp.position.sub(ctlP.target).multiplyScalar(k(1.3)).add(ctlP.target);
      halfH *= k(1.1); cameraDirty = true;
    }
    pixels=budget();
    const ratio=inMotion?pixels.moving:pixels.still;
    if(renderer.getPixelRatio()!==ratio) renderer.setPixelRatio(ratio);
    renderer.setSize(w, h, false); renderer.domElement.style.width = w + 'px'; renderer.domElement.style.height = h + 'px';
    labelR.setSize(w, h);
    persp.aspect = w / h; persp.updateProjectionMatrix(); pipeMat.resolution.set(w, h); selMat.resolution.set(w, h); trace?.material.resolution.set(w, h); M?.ownLines?.material.resolution.set(w, h);
    if(M?.rides) for(const obj of [M.rides.edge,M.rides.ink]) obj.material.resolution.set(w,h);
    ortho.left = -halfH * w / h; ortho.right = halfH * w / h; ortho.top = halfH; ortho.bottom = -halfH; ortho.updateProjectionMatrix(); frameLens();
    dirty = true;
  }
  new ResizeObserver(resize).observe(el);

  const compass = $('compass').querySelector('svg');
  // Pressing the north arrow turns the view until north is up. The tilt and the distance stay.
  let turning = 0;
  $('compass').onclick = () => {
    if (!M || view === 'plan') return;
    letGo(); cancelAnimationFrame(turning);
    const c = cam, at = ctl.target, off = new THREE.Spherical().setFromVector3(c.position.clone().sub(at)), from = Math.atan2(Math.sin(off.theta), Math.cos(off.theta)), t0 = performance.now(), ms = still ? 1 : 250 + 350 * Math.abs(from) / Math.PI;
    const step = now => {
      if (cam !== c || interacting) return;
      const t = Math.min(1, (now - t0) / ms), e = 1 - Math.pow(1 - t, 3); off.theta = from * (1 - e);
      c.position.setFromSpherical(off).add(at); c.lookAt(at); if (tilt) tilt = null; cameraDirty = dirty = true;
      if (t < 1) turning = requestAnimationFrame(step);
    };
    turning = requestAnimationFrame(step);
  };
  // Motion meshes share the survey attributes. Picking and analysis use the full index.
  function movingGeometry(wide) {
    const key=wide?'wideGeo':'motionGeo';
    const indices=wide?M.m.wideMotion:M.m.motion;
    if(!indices) return null;
    const geo=M[key] ??= new THREE.BufferGeometry().setIndex(new THREE.BufferAttribute(indices,1));
    geo.attributes=M.mesh.geometry.attributes;
    geo.boundingSphere=M.mesh.geometry.boundingSphere;
    return geo;
  }
  let previousFrame=0,slowFrames=0,brisk=!lightweight,coarse=lightweight,late=0,shadowPending=false,forceShadow=false,damping=false,verySlow=0;
  function loop(now) {
    requestAnimationFrame(loop);
    if (lost || document.hidden || el.classList.contains('hidden') || document.body.dataset.wall === 'all') return;   // All maps covers the model: draw nothing under it
    if(!dirty && !cameraDirty && !inMotion && !damping && !interacting && !wheelPending) return;
    const wheelActive=wheelPending || now<wheelUntil;
    wheelPending=false;
    const elapsed=now-previousFrame;
    // Bound the damping tail on devices that miss frames.
    ctl.dampingFactor=interacting ? .12 : 1-Math.pow(.92,Math.max(1,Math.min(96,(now-previousFrame)/16.67)));
    ctlP.screenSpacePanning=stackCam;
    const moved = ctl.update();
    keepNear(); fitDepth();
    damping=moved;
    previousFrame=now;
    if(M?.starting && (interacting || wheelActive || compareOn || look!=='model')) finishStartup();
    const startup=M?.starting || M?.preview;
    const moving=!!M && !compareOn && !M.preview && (wheelActive || animFrame!==0 || ((moved || cameraDirty) && (interacting || inMotion)));   // a take-apart in progress renders like a drag
    if (!moved && !dirty && !cameraDirty && moving===inMotion) return;
    diagnostics.frame(moving, now);
    slowFrames=moving && inMotion && elapsed>50 ? slowFrames+1 : 0;
    verySlow=moving && inMotion && elapsed>100 ? verySlow+1 : 0;
    // Keep full sharpness while moving on devices that keep up. A run of late frames ends that for the session.
    if(moving && inMotion && elapsed<400) { late=elapsed>30 ? late+1 : Math.max(0,late-.5); if(late>=10) { late=0; if(brisk) brisk=false; else coarse=true; } }
    // The sheets are light to draw: keep full sharpness while they move, unless this device proves too slow for it.
    if(cover>0 && slowFrames>=6) stackSlow=true;
    const ratio=startup?pixels.moving:(cover>0 && !stackSlow) || brisk?pixels.still:motionScale(pixels,moving,slowFrames,renderer.getPixelRatio(),verySlow);
    if(renderer.getPixelRatio()!==ratio) renderer.setPixelRatio(ratio);
    inMotion=moving;
    if (M?.stack?.stale && stackCam) printTop();
    if (M) updateDetail();
    cameraDirty = false;
    facadeMat.userData.pixelScale.value=ratio/pixels.still;
    lineUniforms.uPx.value=ratio;
    landmarkUniforms.pixelScale.value=ratio/pixels.still;
    // Preserve scene invalidations during drags. Orbit alone doesn't change sunlight.
    shadowPending ||= dirty;
    renderer.shadowMap.needsUpdate = forceShadow || (!moving && !startup && shadowPending); forceShadow = false;
    if(!moving && !startup) shadowPending=false;
    const full=M?.mesh.geometry;
    let reduced;
    if(M?.m.overview && M.useOverview) {
      M.overviewGeo ??= new THREE.BufferGeometry().setIndex(new THREE.BufferAttribute(M.m.overview,1));
      M.overviewGeo.attributes=full.attributes;
      M.overviewGeo.boundingSphere=full.boundingSphere;
      reduced=M.overviewGeo;
    }
    // The ground keeps its full shape while the view moves, unless this device cannot keep up: a coarser one makes hills jump
    // and roads and buildings float at every touch.
    if((moving && coarse || startup) && !M.cityActive && (!reduced || reduced.index.count>390000))
      reduced=movingGeometry(moving && M.m.wideMotion && M.m.wideError*ex<=M.metresPerPixel*1.5) || reduced;
    if(reduced) M.mesh.geometry=reduced;
    const buildings=moving && M.bld?.visible && M.bld.geometry.index.count>3000 && M.bld.geometry;
    if (buildings) {
      M.batches ??= buildingBatches(buildings,M.bldWho);
      M.bld.geometry=M.batches.select(cam);
      M.orbitStats=M.bld.geometry.userData;
    }
    const sleepers=moving && M.sleepers?.visible && M.metresPerPixel>.75 ? M.sleepers : null;
    const boxes=sleepers?.geometry;
    if(sleepers) sleepers.geometry=M.sleeperTop;
    const falling = pins3d.place({ cam, ex, lift: things.position.y, height: Math.max(1, el.clientHeight), span: M ? Math.max(M.m.width, M.m.depth) : 1, on: !!M && !M.preview && !compareOn && !contoursApart() });
    const spinning = !document.hidden && !document.body.classList.contains('still') && !!M?.windRotors?.length && layers.buildings && !contoursApart() && !M.preview;
    if (spinning) {
      const dt = Math.min(0.05, Math.max(0, (now - (M.windTick || now)) / 1000));
      for (const w of M.windRotors) w.rot.rotation.z -= w.speed * dt;
    }
    if (M) M.windTick = now;
    const driving = !document.hidden && !document.body.classList.contains('still') && !!M?.traffic && layers.roads && !contoursApart() && !M.preview;
    if (M?.traffic) M.traffic.mesh.visible = layers.roads && !contoursApart();
    if (driving) {
      const dt = Math.min(0.05, Math.max(0, (now - (M.trafficTick || now)) / 1000));
      M.traffic.update(dt, ex);
    }
    if (M) M.trafficTick = now;
    const cast=sun.castShadow;
    if(startup) sun.castShadow=false;
    try { renderer.render(scene,cam); }
    finally {
      sun.castShadow=cast;
      if(sleepers) sleepers.geometry=boxes;
      if(reduced) M.mesh.geometry=full;
      if(buildings) M.bld.geometry=buildings;
    }
    labelR.render(scene,cam);
    section.track(); names.draw(); const gliding=handles.follow();
    const az = view === 'plan' ? 0 : ctl.getAzimuthalAngle();
    compass.style.transform = `rotate(${az}rad)`;
    dirty = falling || gliding || spinning || driving;
  }
  requestAnimationFrame(loop);
  // The present picture, drawn again because the browser does not keep the last one.
  const dissolve = makeDissolve(el, renderer, () => { if (!M || M.preview || lost || el.classList.contains('hidden') || stackCam && P < 1) return false; renderer.render(scene, cam); return true; });

  function status(msg, ms) {
    const n = $('imgNote'); clearTimeout(status.h);
    if (!msg) { n.classList.add('hidden'); return; }
    n.textContent = msg; n.classList.toggle('hidden', !document.body.classList.contains('mode3d'));
    if (ms) status.h = setTimeout(() => n.classList.add('hidden'), ms);
  }

  function disposeDetails() {
    for (const o of M.details || []) {
      things.remove(o);
      o.traverse(child => { child.geometry?.dispose(); if (child.material) { child.material.map?.dispose(); child.material.dispose(); } });
    }
    if (M.arenaSign) {
      things.remove(M.arenaSign);
      M.arenaSign.traverse(c => { c.geometry?.dispose(); if (c.material) { c.material.map?.dispose(); c.material.dispose(); } });
      M.arenaSign = null;
    }
    M.details=null;
    if (M.fittings) {
      things.remove(M.fittings);
      M.fittings.geometry.dispose(); M.fittings.material.dispose(); M.fittings.dispose();
    }
    if (M.tanks) {
      things.remove(M.tanks);
      M.tanks.traverse(c => { c.geometry?.dispose(); c.material?.dispose(); });
      M.tanks = undefined;
    }
    M.fittings=undefined;
  }
  function plateauCredit(count) {
    return `<br>${count} buildings · © Osaka City 2025 via <a href="https://www.geospatial.jp/ckan/dataset/plateau-27100-osaka-shi-2025" target="_blank" rel="noopener">MLIT PLATEAU</a> · converted · <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>`;
  }
  // One shared queue prevents expensive city requests from piling up as the camera moves.
  function installPatch(p) {
    const g=M.g, m=TC.meshArrays(p);
    for(let k=0;k<p.z.length;k++) {
      const x=m.pos[3*k]+=p.x, z=m.pos[3*k+2]+=p.zOffset;
      m.uv[2*k]=.5+x/M.m.width;
      m.uv[2*k+1]=.5-z/M.m.depth;
    }
    const geo=terrainGeo(m);
    const uv=M.imgMeta?new THREE.BufferAttribute(TC.mercatorUV(p,M.imgMeta),2):geo.attributes.uv;
    geo.setAttribute('uv1',uv);
    geo.setAttribute('aerialUV',uv);
    geo.setAttribute('occlusion',terrainShade(p));
    const index=M.mesh.geometry.index;
    M.restoreTerrain=cutPatch(index.array,g,p,(offset,count)=>index.addUpdateRange(offset,count));
    index.needsUpdate=true;
    M.patch=p;
    M.patchMesh=new THREE.Mesh(geo,M.mesh.material);
    M.patchMesh.receiveShadow=M.patchMesh.castShadow=true;
    group.add(M.patchMesh);
  }
  function sourceCredits(b) {
    const sources=b.stats?.sources || {};
    let html='';
    if(sources['NYC Building Footprints']) html+='<br>'+sources['NYC Building Footprints']+' outlines · <a href="https://data.cityofnewyork.us/d/5zhs-2jue" target="_blank" rel="noopener">NYC Building Footprints</a>';
    if(b.nycTruncated) html+=' · NYC result limit reached';
    if(sources['OpenStreetMap via VersaTiles']) html+='<br>© OpenStreetMap contributors via VersaTiles';
    if(sources['NRCan lidar buildings']) html+='<br>'+fmt(sources['NRCan lidar buildings'])+' outlines drawn from lidar · <a href="https://open.canada.ca/data/en/dataset/7a5cda52-c7df-427f-9ced-26f19a8a64d6" target="_blank" rel="noopener">NRCan</a> (Open Government Licence – Canada)';
    return html;
  }
  function clearNeighbourhood() {
    if(!M?.cityActive) return;
    disposeDetails();
    disposeBuildings();
    disposeTrees();
    if(M.patchMesh) {
      M.restoreTerrain();
      M.mesh.geometry.index.needsUpdate=true;
      group.remove(M.patchMesh);
      M.patchMesh.geometry.dispose();
      M.patchMesh=M.patch=M.restoreTerrain=null;
    }
    disposeStructures();
    M.ctx.structs.list=[];
    M.ctx.buildings={};
    M.hideB=null;
    M.cityActive=null;
    M.cityLoaded=null;
    M.cityStats=null;
    $('cityInfo')?.remove();
    card.hidden=true;
    dirty=true;
  }
  function disposeTrees() {
    for(const st of M.treeSets || []) {
      things.remove(st.inst);
      (st.simple || st.inst.geometry).dispose();
      st.rich?.dispose();
      st.inst.dispose();
    }
    M.treeSets=null;
    M.trees=null;
  }
  const cityRequest=cityQueue(
    ({model,x,z,fine})=>work('city',model.g.frame,{x,z,fine}),
    async ({grid,buildings,lines,patch},ticket,current)=>{
      const {model,x,z}=ticket;
      // Local imagery coordinates keep the vegetation mask aligned with the parent map.
      let keep=[], mapped=0;
      if(ticket.trees && lines?.lp) {
        if(!grid.dsm) await model.imagery?.catch(()=>{});
        if(!current()) return;
        const local={streaming:true,g:grid, m:{width:SIDE-4,depth:SIDE-4},ctx:{buildings,lines},
          imageryData:model.imageryData, uv1:model.imgMeta && TC.mercatorUV(grid,model.imgMeta)};
        const result=await collectTrees(local,canopyColour,current);
        if(!current() || !result) return;
        const limit=lightweight?2000:4000;
        for(const t of cityTrees(result.keep,limit)) {
          if(Number.isFinite(groundAt(x+t.x,z+t.z))) keep.push({...t,x:x+t.x,z:z+t.z});
        }
        mapped=result.mapped;
      }
      if(!current() || M!==model) return;
      // Let a short drag finish before triangulating a replacement. A reversal
      // can cancel this work without ever taking down the visible buildings.
      if(M.cityActive && inMotion) {
        const deadline=performance.now()+450;
        while(current() && inMotion && performance.now()<deadline)
          await new Promise(resolve=>setTimeout(resolve,35));
        if(!current() || M!==model) return;
      }
      const hidden=cityExclusions(buildings,lightweight);
      placeCity(buildings,ticket);
      // Prepare the incoming mesh while the previous neighbourhood is still usable.
      const heights={eiffel:330,cn:553.3,calgary:191};
      const towers=(buildings.sites||[]).filter(s=>Object.hasOwn(heights,s.key) && Number.isFinite(groundAt(s.x,s.z)))
        .map(s=>({...s,profile:s.key,kind:'tower',h:heights[s.key],from:'nominal'}));
      const prepared=layers.buildings && buildings.base.length
        ? buildingGeometry(buildings,hidden,towers,isReal()) : null;
      clearNeighbourhood();
      M.cityActive=ticket.key;
      M.cityLoaded={key:ticket.key,x,z};
      M.cityTrees=ticket.trees;
      M.cityFine=ticket.fine;
      if(patch) installPatch(patch);
      M.ctx.structs.list=towers;
      M.structs=towers.map(st=>{
        const o=structModel(st);
        o.userData=st; o.visible=layers.buildings;
        things.add(o);
        return o;
      });
      if(towers.length) placeThings();
      M.ctx.buildings=buildings;
      M.greenChecked=true;
      M.hideB=hidden;
      if(prepared) makeBuildings(prepared);
      if(keep.length) installTrees(keep);
      const count=buildings.base.length-M.hideB.size;
      M.cityStats={terrainCell:patch?.cell||M.g.cell,towers:towers.length,buildings:count,trees:keep.length,mapped,partial:!!(buildings.nycTruncated || lines?.partial || buildings.retryCity || !lines)};
      const credits=document.createElement('span');
      credits.id='cityInfo';
      credits.innerHTML='<br>Nearby detail · OpenStreetMap and Overture · heights may be estimated';
      credits.innerHTML+=sourceCredits(buildings);
      if(patch) credits.innerHTML+='<br>Local terrain · Mapterhorn z'+patch.zoom+' · '+fmt(patch.cell,1)+' m grid · blended perimeter';
      if(buildings.stats?.municipal) credits.innerHTML+=M.g.zone===12?' · Edmonton 2019':' · Calgary 2023';
      if(buildings.stats?.plateau) credits.innerHTML+=plateauCredit(buildings.stats.plateau);
      if(keep.length) credits.innerHTML+='<br>Tree sizes estimated · '+(grid.dsm?'Edmonton 2025 surface':'imagery')+(mapped?' and city tree inventory':'');
      $('info3d').append(credits);
      $('cityState').textContent=citySummary();
      diagnostics.record('city ready');
      dirty=true;
    },
    error=>{
      console.warn('Nearby detail unavailable',error);
      diagnostics.record('city unavailable');
      $('cityState').textContent=M.cityActive?'Update failed · previous area shown':'Detail unavailable';
      $('cityZoom').textContent='Retry';
      M.cityFailed=true;
    });
  function citySummary() {
    const s=M.cityStats;
    if(!s) return '';
    const parts=[];
    if(layers.buildings) parts.push(fmt(s.buildings)+' buildings');
    if(layers.trees) parts.push(fmt(s.trees)+' trees');
    parts.push(M.patch?fmt(s.terrainCell,1)+' m grid':'Regional terrain');
    if(s.partial) parts.push('partial coverage');
    return parts.join(' · ');
  }
  function stopCity() {
    cityRequest(null);
    if(!M) return;
    M.cityWanted=M.loadHere=null;
    M.cityFailed=false;
    clearNeighbourhood();
  }
  function updateCity() {
    if(!M.ctx || M.preview || !regional(M.g.frame)) return;
    const enabled=layers.trees || layers.buildings;
    const next=enabled && (M.loadHere || M.cityWanted);
    M.loadHere=null;
    const hideHere=!next || next.key===neighbourhood(M.g,ctl.target.x,ctl.target.z)?.key;
    if($('cityHere').hidden!==hideHere) $('cityHere').hidden=hideHere;
    if(!next) {
      if(M.cityWanted) stopCity();
      if($('cityZoom').textContent!=='Zoom to city') $('cityZoom').textContent='Zoom to city';
      const state=enabled?'':'Enable buildings or trees in Layers';
      if($('cityState').textContent!==state) $('cityState').textContent=state;
      return;
    }
    const fine=$('fineTerrain').checked;
    // Hiding trees only changes visibility. Reuse the loaded instances and
    // terrain when trees return, even after a quick off/on toggle.
    if(M.cityWanted?.key===next.key && (!layers.trees || M.cityWanted.trees) && M.cityWanted.fine===fine) return;
    M.cityFailed=false;
    M.cityWanted={x:next.x,z:next.z,key:next.key,trees:layers.trees,fine};
    $('cityZoom').textContent='Overview';
    if(M.cityActive===next.key && (!layers.trees || M.cityTrees) && M.cityFine===fine) {
      cityRequest(null);
      $('cityState').textContent=citySummary();
      return;
    }
    $('cityState').textContent=M.cityActive?'Updating nearby detail…':'Loading nearby detail…';
    diagnostics.record('city requested');
    cityRequest({...M.cityWanted,model:M});
  }
  $('fineTerrain').onchange=()=>{dirty=true;};
  $('home3d').onclick=()=>dissolve(()=>setView(view));
  $('cityHere').onclick=()=>{
    if(!M || M.preview) return;
    if(!regional(M.g.frame) || !Number.isFinite(groundAt(ctl.target.x,ctl.target.z))) { status('Move back over the terrain to load detail',2400); return; }
    if(!layers.buildings && !layers.trees) { hooks.openTab?.('layers'); return; }
    M.loadHere=neighbourhood(M.g,ctl.target.x,ctl.target.z);
    if(M.cityFailed) M.cityWanted=null;
    dirty=true;
  };
  $('navPad').onclick=e=>{
    const scale=Number(e.target.closest('button')?.dataset.scale);
    if(!M || M.preview || !scale) return;
    if(cam===persp) cam.position.sub(ctl.target).multiplyScalar(1/scale).add(ctl.target);
    else {
      cam.zoom=THREE.MathUtils.clamp(cam.zoom*scale,.25,500);
      cam.updateProjectionMatrix();
    }
    ctl.update(); dirty=true;
  };
  $('cityZoom').onclick=()=>{
    if(!M || !regional(M.g.frame)) return;
    if(M.cityFailed) { M.cityFailed=false; M.loadHere=M.cityWanted; M.cityWanted=null; dirty=true; return; }
    if(M.cityWanted) { stopCity(); setView(view); return; }
    if(!layers.buildings && !layers.trees) { hooks.openTab?.('layers'); return; }
    const back=cam.position.clone().sub(ctl.target).normalize();
    if(!Number.isFinite(groundAt(ctl.target.x,ctl.target.z))) ctl.target.set(0,0,0);
    ctl.target.y=groundAt(ctl.target.x,ctl.target.z)*ex+30;
    if(cam===persp) {
      const g=M.g;
      const nearby=siteLandmarks((lon,lat)=>{
        const [e,n]=TC.toUTM(g.zone,lon,lat);
        return [e-g.x0-g.nx*g.cell/2-ctl.target.x,g.y0-g.ny*g.cell/2-n-ctl.target.z];
      },150,150);
      const tower=nearby.find(s=>['eiffel','cn','calgary'].includes(s.key));
      if(tower) ctl.target.y+=({eiffel:330,cn:553.3,calgary:191}[tower.key])*.38;
    }
    const span=960/Math.max(1,aspect());
    if(cam===persp) cam.position.copy(ctl.target).addScaledVector(back,span/(2*Math.tan(cam.fov*Math.PI/360)));
    else {
      cam.position.copy(ctl.target).addScaledVector(back,3*Math.max(M.m.width,M.m.depth));
      cam.zoom=2*halfH/span;
      cam.updateProjectionMatrix();
    }
    M.loadHere=neighbourhood(M.g,ctl.target.x,ctl.target.z);
    ctl.update();
    dirty=true;
  };
  function focusPoint() {
    const g=M.g;
    if(!Number.isFinite(groundAt(ctl.target.x,ctl.target.z))) return g.frame;
    const [lon,lat]=TC.fromUTM(g.zone,g.x0+g.nx*g.cell/2+ctl.target.x,g.y0-g.ny*g.cell/2-ctl.target.z);
    return {lat,lon};
  }

  function updateDetail() {
    const range = cam===persp ? cam.position.distanceTo(ctl.target) : 2*halfH/cam.zoom;
    const extent=cam===persp?2*range*Math.tan(cam.fov*Math.PI/360):range;
    const span=extent*Math.max(1,persp.aspect);
    M.metresPerPixel=extent/Math.max(1,renderer.domElement.height);
    updateCity();
    M.useOverview=!M.cityActive && !!M.m.overview && span>(M.useOverview?2100:2500);
    // Keep tree silhouettes stable through panning, orbiting and zooming.
    for (const st of M.treeSets || []) {
      if(!st.inst.visible) continue;
      st.simple ??= st.inst.geometry;
      const limit = lightweight ? (st.conifer ? 2200 : 700) : (st.conifer ? 16000 : 5000);
      const high = isReal() && st.list.length < (M.cityActive ? Math.min(limit,700) : limit);
      const geo = high ? st.rich ??= (st.trunk ? branchGeometry() : crownGeometry(st.conifer)) : st.simple;
      if (geo!==st.inst.geometry) {
        st.inst.geometry=geo;
        if(st.bounds.has(geo)) st.inst.boundingSphere.copy(st.bounds.get(geo));
        else {
          st.inst.computeBoundingSphere();
          st.bounds.set(geo,st.inst.boundingSphere.clone());
        }
        dirty=true;
      }
    }
    const B=M.ctx?.buildings;
    if (isReal() && B?.sites && !M.details) {
      M.details=[];
      for (const site of B.sites) {
        let y=groundAt(site.x,site.z);
        if (site.key==='peace') {
          const yA=groundAt(site.x-42,site.z-46), yB=groundAt(site.x+42,site.z+46);
          const banks=[yA,yB].filter(Number.isFinite);
          if (banks.length) y=Math.max(...banks, Number.isFinite(y) ? y+4.2 : -Infinity);
        }
        if (!Number.isFinite(y)) continue;
        const o=landmarkDetail(site);
        if (!o) continue;
        const h=LANDMARK_HEIGHTS[site.key] ?? site.height;
        o.userData={...site,y,...(h?{h,from:'nominal'}:{})}; M.details.push(o); things.add(o);
      }
      dirty=true;
    }
    if (isReal() && layers.buildings && B?.type && M.tanks===undefined) {
      const f = M.g?.frame;
      const isCheecham = !!(f && Math.abs(f.lat - 56.263) < 0.04 && Math.abs(f.lon - (-110.914)) < 0.06);
      const extraTanks = [];
      if (isCheecham) {
        const g = M.g, cx0 = (g.nx - 1) / 2, cz0 = (g.ny - 1) / 2;
        const loc = (lon, lat) => {
          const [e, n] = TC.toUTM(g.zone, lon, lat);
          return [e - g.x0 - g.cell / 2 - cx0 * g.cell, g.y0 - g.cell / 2 - n - cz0 * g.cell];
        };
        // Fill the 3 Cheecham tank pads missing from OSM/lidar heights (left-mid, SW, bottom-mid).
        for (const [lon, lat, r, h, dome] of [
          [-110.91726, 56.26283, 35, 16.2, false],
          [-110.91726, 56.26146, 35, 16.2, true],
          [-110.91488, 56.26150, 35, 16.2, false],
        ]) {
          const [tx, tz] = loc(lon, lat);
          const bb = groundAt(tx, tz);
          if (Number.isFinite(bb)) extraTanks.push({ cx: tx, cz: tz, r, h, bb, dome });
        }
      }
      M.tanks = tankFarmDetail(B, M.hideB, isCheecham, extraTanks);
      if (M.tanks) { M.tanks.userData.build(ex); M.tanks.userData.scale = ex; things.add(M.tanks); }
      else M.tanks = null;
    }
    if (M.tanks) {
      const rebuilt = M.tanks.userData.scale !== ex;
      if (rebuilt) { M.tanks.userData.build(ex); M.tanks.userData.scale = ex; }
      M.tanks.visible = isReal() && layers.buildings && rise.whole('buildings');
      if (rebuilt || M.tanks.userData.clipOn !== compareOn) {
        M.tanks.userData.clipOn = compareOn;
        const wantClip = compareOn ? [planeL] : null, wantShadow = !compareOn;
        for (const m of M.tanks.children) { m.material.clippingPlanes = wantClip; m.castShadow = wantShadow; }
      }
    }
    if (isReal() && layers.buildings && B?.base && M.fittings===undefined) {
      M.fittings=fittings(B,M.hideB,inside);
      if (M.fittings) things.add(M.fittings);
    }
    if (M.fittings) {
      const m=M.fittings;
      if (m.userData.scale!==ex) { m.userData.place(ex); m.userData.scale=ex; }
      const showFit = isReal() && layers.buildings && rise.whole('buildings');
      if (m.visible!==showFit) { m.visible=showFit; dirty=true; }
      if (m.userData.clipOn !== compareOn) {
        m.userData.clipOn = compareOn;
        m.material.clippingPlanes=compareOn ? [planeL] : null;
        m.castShadow=!compareOn;
      }
    }
    for (const o of M.details || []) {
      const st=o.userData;
      o.visible=isReal() && rise.up('buildings');
      if (st.posEx !== ex) { st.posEx = ex; o.position.set(st.x,st.y*ex,st.z); }
      const wantClip = compareOn ? [planeL] : null, wantShadow = !compareOn;
      if (st.clipOn !== compareOn) {
        st.clipOn = compareOn;
        o.traverse(m => {
          if (m.material) {
            m.material.clippingPlanes = wantClip;
            if (m.isMesh) m.castShadow = wantShadow;
          }
        });
      }
    }
    if (M.arenaSign) {
      M.arenaSign.visible = isReal() && layers.buildings && rise.whole('buildings');
      if (M.arenaSign.userData.posEx !== ex) { M.arenaSign.userData.posEx = ex; M.arenaSign.position.y = M.arenaSign.userData.base * ex; }
      if (M.arenaSign.userData.clipOn !== compareOn) {
        M.arenaSign.userData.clipOn = compareOn;
        const wantClip = compareOn ? [planeL] : null;
        M.arenaSign.traverse(c => { if (c.material) c.material.clippingPlanes = wantClip; });
      }
    }
  }
  for (const id of ['shadows','reflections','allLookLight','hsMany']) $(id).onchange=placeSun;
  for (const b of document.querySelectorAll('[data-day]')) b.onclick=()=>{
    const day=b.dataset.day;
    setLight({ day, az:day==='low'?135:day==='high'?180:225, alt:daylight(day,1,1).angle });
  };
  $('hsReset').onclick=()=>{ $('hsMany').checked=false; setLight({ az:315, alt:45 }); };
  $('roadStyle').onchange=()=>{ layers.roadStyle=$('roadStyle').value; composeTextures(); dirty=true; };
  // Controls in the card.
  let nextLook = null;                                                // pressed, and not on yet: the last press counts, however fast they follow
  document.querySelectorAll('[data-look]').forEach(b => b.onclick = () => { const l = b.dataset.look; if (l === (nextLook ?? look)) return; nextLook = l; document.querySelectorAll('[data-look]').forEach(o => o.classList.toggle('on', o === b)); soon(() => { if (nextLook !== l) return; nextLook = null; if (l !== look) dissolve(() => setLook(l), 700); }); });
  document.querySelectorAll('[data-view]').forEach(b => b.onclick = () => {
    if (b.dataset.view === view && opened) return setStack(null, false);   // back together smoothly
    dissolve(() => setView(b.dataset.view));
  });
  let exTimer = 0;
  $('vx').oninput = () => {
    ex = +$('vx').value; $('vxVal').textContent = ex.toFixed(2).replace(/0$/, '').replace(/\.$/, ''); group.scale.y = ex; placeStack(); staleTop();
    clearTimeout(exTimer); exTimer = setTimeout(placeThings, 60); dirty = true;
  };
  $('slopeKey').innerHTML = 'Slope, degrees ' + SLOPE_CLASSES.map(([top, c], i) => `<span><i style="background:rgb(${c})"></i>${i ? SLOPE_CLASSES[i - 1][0] : 0}${top > 90 ? '+' : '–' + top}</span>`).join('')
    + '<br>Curvature <span><i style="background:rgb(40,92,168)"></i>hollow</span><span><i style="background:rgb(196,52,40)"></i>crest</span>';
  $('explode').oninput = () => { letGo(); explode = +$('explode').value / 100; animateStack(); };
  $('stackIv').onchange = () => { stackIv = +$('stackIv').value; if (stackMode === 'contours') buildStack(); else if (M?.stack && !stackCam) disposeStack(); showLines(); if (M && !M.preview) warmSheets(M); };
  const handles = bindHandles(el, {
    state: () => ({ M, cam, ex, view, split, compareOn, inset, target: ctl.target, groundAt, stacked: stackCam, kind: stackMode || pullKind, sectionOn: document.body.classList.contains('secOpen') }),
    light, setLight, pull, setKind: k => { if (stackCam && stackMode !== k) setStack(k, true); },
    setScale: v => { if (v === ex) return; $('vx').value = v; $('vx').oninput(); },
    setSplit: v => { split = v; $('cmpRange').value = v; applyClipping(); },
  });
  $('gridBtn').onclick = () => dissolve(() => { const on = !$('gridBtn').classList.contains('on'); $('gridBtn').classList.toggle('on', on); if (M) M.grid.visible = on; dirty = true; });
  $('cmpBtn').onclick = () => { if (!compareOn && stackCam) finishStackNow(); dissolve(() => setCompare(!compareOn)); };
  $('xrayBtn').onclick = () => setXray(!xray);
  $('pullTog').onclick = () => pull(opened ? 0 : .5);
  $('cmpRange').oninput = () => { split = +$('cmpRange').value; applyClipping(); };
  // The switch itself answers first. What it changes follows once the browser has shown that.
  const soon = f => requestAnimationFrame(() => setTimeout(f));
  const setAllLayers = on => {
    document.querySelectorAll('input[data-layer], .pipeOptions input[name="visible"]').forEach(cb => {
      if (cb.closest('.lg')?.hidden) return;
      if (cb.checked !== on) { cb.checked = on; if (cb.dataset.layer) cb.onchange?.(); else cb.dispatchEvent(new Event('change', { bubbles: true })); }   // the pipelines' own menu listens for theirs
    });
    dispatchEvent(new Event('layerschange'));
  };
  const PAINTED = ['roads', 'rails', 'corridors', 'water', 'rows', 'landuse'];
  let together = false, unpainted = false;                           // together: several switches at once, painted once at the end
  const asOne = f => { together = true; unpainted = false; try { f(); } finally { together = false; } return unpainted; };
  const all = on => soon(() => dissolve(() => { if (asOne(() => setAllLayers(on))) composeTextures(); }));
  // A painted layer: the new picture is made in the background first, then everything the switch changes comes in with one fade.
  const waiting = new Set(); let ask = 0;
  async function repaint(cb) {
    waiting.add(cb); const mine = ++ask, model = M, revision = M?.revision, key = look, show = { ...layers }; for (const c of waiting) show[c.dataset.layer] = c.checked;
    const tex = model && !model.preview && !compareOn && !model.cityActive && !stackCam && !motion.still ? await paintAway(show, key) : null;
    if (mine !== ask) { tex?.dispose(); return; }                    // another switch followed: its picture has this one in it
    const good = tex && M === model && M.revision === revision && look === key && !compareOn; if (!good) tex?.dispose();
    const list = [...waiting]; waiting.clear(); dissolve(() => { if (asOne(() => { for (const c of list) switched(c); })) composeTextures(good ? { key, tex } : null); });
    clearTimeout(resting); resting = setTimeout(freshen, 900);
  }
  // The other looks keep a picture of the ground too. After a switch those are out of date: they are made again in the
  // background, once things are quiet, so that the next change of look finds them ready.
  let resting = 0;
  async function freshen() {
    const mine = ask, model = M, revision = M?.revision; if (!model || model.preview || compareOn || model.cityActive) return;
    if (inMotion || interacting || animFrame) { resting = setTimeout(freshen, 600); return; }
    for (const key of ['hillshade', 'realistic', 'model']) {
      const has = () => key === 'realistic' ? !M.coverDirty : !!mats[key].map; if (key === look || has()) continue;
      const tex = await paintAway({ ...layers }, key); if (!tex) return;
      if (mine !== ask || M !== model || M.revision !== revision || has()) { tex.dispose(); if (mine !== ask) return; continue; }
      if (key === 'realistic') { surface.cover.value?.dispose(); surface.cover.value = tex; M.coverDirty = false; }
      else { mats[key].map = mats30[key].map = tex; mats[key].needsUpdate = mats30[key].needsUpdate = true; }
    }
  }
  $('layersAllOn').onclick = () => all(true);
  $('layersAllOff').onclick = () => all(false);
  document.querySelectorAll('input[data-layer]').forEach(cb => cb.onchange = () => together || ['buildings', 'trees', 'labels'].includes(cb.dataset.layer) ? switched(cb) : PAINTED.includes(cb.dataset.layer) ? soon(() => repaint(cb)) : soon(() => dissolve(() => switched(cb))));
  function switched(cb) {
    layers[cb.dataset.layer] = cb.checked;
    if (!M) return;
    if (cb.dataset.layer === 'lines') return showLines();
    if (cb.dataset.layer === 'labels') { names.setNames(cb.checked ? M.ctx?.lines?.labels : []); if (cb.checked && M.ctxDone && !M.ctx?.lines?.labels?.length) status('The map has no names here.', 4000); return; }
    if (['buildings', 'trees'].includes(cb.dataset.layer) && cb.checked && M.ctx && !regional(M.g.frame) && !M.surfaceAsked && TC.hasSurface(M.g)) { reloadContext(); return; }   // surface was skipped
    if (cb.dataset.layer==='rides') syncRides();
    if (cb.dataset.layer==='buildings' && layers.buildings && M.cityActive && !M.bld) makeBuildings();
    if (cb.dataset.layer === 'buildings') raiseLayer('buildings');
    if(M.cityActive && !M.cityFailed) $('cityState').textContent=citySummary();
    card.hidden=true;
    syncTransport();
    if(M.pipes?.crossMesh) M.pipes.crossMesh.visible=layers.crossings;
    if (M.power && ['power', 'water','crossings'].includes(cb.dataset.layer)) showPower();
    if (cb.dataset.layer === 'trees') { if (M.treeSets) raiseLayer('trees'); else if (cb.checked) loadTrees(); }
    if (cb.dataset.layer === 'roads' && trafficOn) syncTraffic();
    if (PAINTED.includes(cb.dataset.layer)) { if (together) unpainted = true; else composeTextures(); }
    dirty = true;
  }

  // Lidar-fitted outlines: footprints slid (up to 4 m) onto the building the lidar shows; off to compare.
  const fitBuildings = () => { try { return localStorage.getItem('terraform.fitBuildings') !== '0'; } catch { return true; } };
  $('fitBld').checked = fitBuildings();
  $('fitBld').onchange = () => { try { localStorage.setItem('terraform.fitBuildings', $('fitBld').checked ? '1' : '0'); } catch {} if (M && !M.preview) reloadContext(); };

  $('roofCol').checked = roofColour();
  $('roofCol').onchange = () => { try { localStorage.setItem('terraform.roofColour', $('roofCol').checked ? '1' : '0'); } catch {} if (M) paintRoofs(); };

  // Surface model at 1 m (the grid's own cell) instead of 2 m: finer crowns and roofs, about 4× the download.
  const fineSurface = () => { try { return localStorage.getItem('terraform.surface1m') === '1'; } catch { return false; } };
  $('surface1m').checked = fineSurface();
  $('surface1m').onchange = () => {
    try { localStorage.setItem('terraform.surface1m', $('surface1m').checked ? '1' : '0'); } catch {}
    if (M && !M.preview && M.g.cell < 2) reloadContext();
  };

  function reloadContext() {
    // Building fit applies to site models only.
    if (!M || M.preview || regional(M.g.frame)) return;
    disposeDetails();
    disposeTraffic();
    disposeBuildings(); disposePipes(); disposeStructures(); disposePower(); disposeRails(); clearRides(); removeKit(M.transit); removeKit(M.walter); M.transit=M.walter=null; removeKit(M.suspension); M.suspension=null;
    for (const b of M.bridges || []) { group.remove(b); b.geometry.dispose(); } M.bridges = M.skyGlass = M.railings = M.railBridge = M.railDecks = null;
    disposeTrees();
    M.treesLoading=false; M.treeSets = null; M.trees = null; M.ctx = null; M.overlay = null;
    $('info3d').innerHTML = $('info3d').innerHTML.split('<br>').filter(l => !/buildings|roads and streams|trees from|bridge|possible building links|Edmonton rooflines|Power lines:|Structures:|pipelines? \(|Trees are not drawn/.test(l)).join('<br>');
    loadContext();
  }
  // ---------- people's own files: points as pins with their names, lines and outlines laid on the ground ----------
  let ownFiles = [];
  const pins3d = makePins(scene), contoursApart = () => stackCam && M.stack?.mode === 'contours';
  const names = bindLabels(el, { groundAt: (x, z) => M ? groundAt(x, z) : NaN, state: () => ({ M, cam, ex, on: layers.labels, off: !M || M.preview || compareOn || contoursApart(), lift: things.position.y, inset }) });
  function setFiles(list) { ownFiles = list; placeFiles(); return M && !M.preview ? M.files.map(f => f.inside) : null; }
  function placeFiles() {
    if (!M) return;
    if (M.ownLines) { group.remove(M.ownLines); M.ownLines.geometry.dispose(); M.ownLines.material.dispose(); M.ownLines = null; }
    const { g } = M, e0 = g.x0 + g.nx * g.cell / 2, n0 = g.y0 - g.ny * g.cell / 2, pins = [], xyz = [], col = [], owner = [], c = new THREE.Color(), step = Math.max(g.cell * 2, 4), W = M.m.width / 2, D = M.m.depth / 2;
    M.files = ownFiles.map(f => {
      let inside = 0; c.set(f.color);
      const items = f.items.map(it => ({ ...it, pts: it.rings.map(r => r.map(([lon, lat]) => { const [e, n] = TC.toUTM(g.zone, lon, lat); return [e - e0, n0 - n]; })) }));
      for (const it of items) {
        let on = false;
        if (it.kind === 'point') { if (!it.pts?.[0]?.[0]) continue; const [x, z] = it.pts[0][0]; on = Math.abs(x) <= W && Math.abs(z) <= D && groundAt(x, z) === groundAt(x, z); if (on && f.on) pins.push({ x, z, name: it.name, color: it.color || f.color, it, file: f.name }); }
        else {
          c.set(it.color || f.color);
          for (const r of it.pts) for (let i = 0; i < r.length - 1; i++) {
            let [ax, az] = r[i], [bx, bz] = r[i + 1], t0 = 0, t1 = 1; const dx = bx - ax, dz = bz - az;
            for (const [p, q] of [[-dx, ax + W], [dx, W - ax], [-dz, az + D], [dz, D - az]]) { if (!p) { if (q < 0) t0 = 2; } else { const t = q / p; if (p < 0) t0 = Math.max(t0, t); else t1 = Math.min(t1, t); } }
            if (t0 >= t1) continue;                                  // cut to the model first: a line can be far longer than the site
            bx = ax + dx * t1; bz = az + dz * t1; ax += dx * t0; az += dz * t0;
            const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / step)); let last = null;
            for (let k = 0; k <= n; k++) { const x = ax + (bx - ax) * k / n, z = az + (bz - az) * k / n, y = groundAt(x, z), p = y === y ? [x, y + .4, z] : null; if (p && last) { xyz.push(...last, ...p); col.push(c.r, c.g, c.b, c.r, c.g, c.b); owner.push([it, f.name]); on = true; } last = p; }
          }
          if (!f.on && on) { const n = owner.length; let k = n; while (k && owner[k - 1][0] === it) k--; owner.length = k; xyz.length = col.length = k * 6; }
        }
        if (on) inside++;
      }
      return { name: f.name, color: f.color, on: f.on, items, inside };
    });
    if (xyz.length) {
      const geo = new LineSegmentsGeometry().setPositions(xyz).setColors(col), mat = new LineMaterial({ vertexColors: true, linewidth: 3.5, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6, toneMapped: false });
      mat.resolution.copy(pipeMat.resolution); M.ownLines = new LineSegments2(geo, mat); M.ownLines.renderOrder = 4; M.ownLines.frustumCulled = false; M.ownOwner = owner; group.add(M.ownLines);
    }
    for (const p of pins) { p.y = groundAt(p.x, p.z); p.key = `${p.file}|${p.x.toFixed(1)}|${p.z.toFixed(1)}|${p.name}`; }
    if (!M.preview) { if (M.pinned !== true) { pins3d.forget(); M.pinned = true; } pins3d.set(pins); }
    names.setPins(pins); dirty = true; dispatchEvent(new Event('ownplaced'));
  }
  function pickOwn(x, y, ray) {
    const pin = names.pick(x, y); let it = pin?.it, file = pin?.file, point = pin && new THREE.Vector3(pin.x, 0, pin.z);
    if (!it && M.ownLines) { const hit = ray.intersectObject(M.ownLines)[0], own = hit && M.ownOwner[hit.faceIndex]; if (own) { [it, file] = own; point = hit.pointOnLine || hit.point; } }
    if (!it) return null;
    const elev = groundAt(point.x, point.z);
    return [point, it.name || file, [...(Number.isFinite(elev) ? [`Elevation ${fmt(elev + M.g.zmin, 1)} m`] : []), ...Object.entries(it.data || {}).filter(([, v]) => v).slice(0, 40).map(([k, v]) => k === 'Notes' ? v : `${k}: ${v}`)].join('\n')];
  }

  function getViewState() {
    return {
      look, view, ex,
      day: $('daylight').value,
      az: $('azimuth').value,
      alt: +$('sunAlt').value, sunMoved,
      px: cam.position.x, py: cam.position.y, pz: cam.position.z,
      tx: ctl.target.x, ty: ctl.target.y, tz: ctl.target.z,
      zoom: cam.zoom,
      roadStyle: layers.roadStyle,
      allLookLight: $('allLookLight').checked,
    };
  }
  function applyViewState(s) {
    if (!s || !M) return;
    $('daylight').value = s.day;
    $('azimuth').value = s.az; $('sunAlt').value = s.alt ?? daylight(s.day,1,1).angle; sunMoved = !!s.sunMoved;
    $('allLookLight').checked = !!s.allLookLight;
    layers.roadStyle = s.roadStyle || 'auto';
    $('roadStyle').value = layers.roadStyle;
    setLook(s.look);
    composeTextures();
    ex = s.ex;
    $('vx').value = ex; $('vxVal').textContent = ex.toFixed(2).replace(/0$/, '').replace(/\.$/, '');
    group.scale.y = ex;
    setView(s.view);
    cam.position.set(s.px, s.py, s.pz);
    ctl.target.set(s.tx, s.ty, s.tz);
    cam.zoom = s.zoom || 1;
    cam.updateProjectionMatrix();
    ctl.update();
    placeSun(); placeThings();
    dirty = true;
  }
  async function exportDXF() {
    const { siteDXF } = await import('./cad-export.js?v=5.47.5'); await new Promise(r => setTimeout(r, 30));
    return siteDXF(M, { interval: lineUniforms.uIv.value || autoInterval(M.g.zmax - M.g.zmin, 28), groundAt, files: M.files?.filter(f => f.on) || [],
      show: { buildings: layers.buildings, roads: layers.roads, water: layers.water, rails: layers.rails, rows: layers.rows, power: layers.power, labels: layers.labels, pipes: true, pipe: matchesPipe },
      names: (M.ctx?.lines?.labels || []).map(l => { const p = l.pts[l.pts.length >> 1]; return { name: l.name, x: p[0], z: p[1] }; }) }).blob;
  }
  async function exportModel(format = 'stl') {
    if (!M || M.preview) throw Error('Wait for the 3D model to finish building first.');
    const ext = ['glb', 'dxf'].includes(format) ? format : 'stl';
    status(`Exporting ${ext.toUpperCase()}…`);
    try {
      if (ext === 'glb' && M.mesh.material.map?.isDataTexture) composeTextures();   // the file needs the picture on the page
      const [{ exportSTL, exportGLB, triggerDownload }, { exportFilename }] = await Promise.all([
        import('./export-model.js?v=5.47.5'),
        import('./share-view.js?v=5.47.5'),
      ]);
      const blob = ext === 'dxf' ? await exportDXF() : ext === 'glb' ? await exportGLB(M, ex) : await exportSTL(M, ex);
      const filename = exportFilename(M.g.frame, ext);
      triggerDownload(blob, filename);
      status(null);
      return { filename, bytes: blob.size };
    } catch (err) {
      status(null);
      throw err;
    }
  }
  // Build the shaders every model needs while the person is still choosing a site.
  setTimeout(() => {
    if (M) return;
    const geo = new THREE.BoxGeometry(), n = geo.attributes.position.count, group0 = new THREE.Group(), blankMap = canvasTex(Object.assign(document.createElement('canvas'), { width: 1, height: 1 }));
    for (const [name, size] of [['rcol', 3], ['details', 3], ['finishTone', 1], ['aerialUV', 2], ['occlusion', 1], ['foot', 1]]) geo.setAttribute(name, new THREE.BufferAttribute(new Float32Array(n * size), size));
    const insts = [];
    const add = (mat, inst, colour) => { const o = inst ? new THREE.InstancedMesh(geo, mat, 1) : new THREE.Mesh(geo, mat); if (inst) insts.push(o); if (colour) o.setColorAt(0, new THREE.Color()); o.castShadow = o.receiveShadow = true; group0.add(o); };
    mats.model.map = blankMap; add(mats.model); add(wallMat); add(bldMat); add(treeMat, true, true); add(trunkMat, true);
    renderer.compileAsync(group0, persp, scene).catch(() => {}).then(() => { insts.forEach(o => o.dispose()); geo.dispose(); blankMap.dispose(); });
    if (mats.model.map === blankMap) mats.model.map = null;
  }, 60);

  return { diagnostics, requestedSurface, stopCity, focusPoint, setModel, setExtras, status, reloadContext, addCompareModel, compareWith, getViewState, applyViewState, exportModel, setFiles, get fileCounts() { return M?.files?.map(f => f.inside) || null; }, names, maps, leftOut, get compareKey() { return M?.cmpKey; }, setInset, wake: () => { resize(); dirty = true; }, get model() { return M; } };
  })();
}
