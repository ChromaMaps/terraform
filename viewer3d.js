import { coasters, removeKit, walterdale, lrtDetails, goldenFrame } from './structures.js?v=1.0.0';
import { profile } from './profiles.js?v=1.0.0';
import { projectRoutes } from './rides.js?v=1.0.0';
import { skywalk } from './infrastructure.js?v=1.0.0';
import { observationWheels, inside, siteLandmarks } from './building-data.js?v=1.0.0';
import { groundMaterial, buildingMaterial, terrainShade, crownGeometry, branchGeometry, landmarkDetail, fittings } from './realistic.js?v=1.0.0';
import { waterAt, groundFeature, matchesPipe, crossingsOf, polyOf, pipeKey } from './map-tools.js?v=1.0.0';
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
import * as TC from './terrain-core.js?v=1.0.0';
import { $, fmt, work } from './app-shared.js?v=1.0.0';

export function createViewer() {
  return (() => {
  const el = $('view3d');
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, innerWidth <= 760 ? 1.5 : 2));   // phones: 1.5 keeps orbiting smooth
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  // The sun is fixed to the model, so shadows change only when the scene does, not when the camera moves:
  // the shadow pass (every triangle again, into a 4096² map) runs only on frames marked dirty.
  renderer.shadowMap.autoUpdate = false;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.AgXToneMapping; renderer.toneMappingExposure = 1.15;
  renderer.localClippingEnabled = true;
  el.appendChild(renderer.domElement);
  const labelR = new CSS2DRenderer(); labelR.domElement.className = 'labels'; el.appendChild(labelR.domElement);

  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xeef3f6, 0x5f6b72, 0.75));
  const sun = new THREE.DirectionalLight(0xfff6ea, 2.6);
  sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096); sun.shadow.bias = -0.0003; sun.shadow.normalBias = 1.5;
  scene.add(sun, sun.target);

  const persp = new THREE.PerspectiveCamera(35, 1, 1, 400000);
  const ortho = new THREE.OrthographicCamera(-1, 1, 1, -1, -400000, 400000);
  const ctlP = new OrbitControls(persp, renderer.domElement), ctlO = new OrbitControls(ortho, renderer.domElement);
  for (const c of [ctlP, ctlO]) { c.enableDamping = true; c.dampingFactor = 0.08; c.maxPolarAngle = Math.PI * 0.495; c.screenSpacePanning = true; c.addEventListener('change', () => cameraDirty = true); }
  ctlO.enabled = false;
  let cam = persp, ctl = ctlP, view = 'persp', look = 'model', dirty = true, halfH = 1000, ex = 1.5;

  const group = new THREE.Group(); scene.add(group);                // terrain: scaled vertically by the exaggeration
  const things = new THREE.Group(); scene.add(things);              // buildings and trees: true height, placed on the exaggerated ground
  const mkMats = () => ({
    model: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, metalness: 0 }),
    imagery: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0 }),
    hillshade: new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }),
    change: new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }),   // newer minus older, on hillshade
  });
  const mats = mkMats(), mats30 = mkMats();
  mats.realistic = groundMaterial();
  const facadeMat = buildingMaterial();
  const surface = mats.realistic.userData.surface;
  const lightweight = innerWidth <= 760 || navigator.hardwareConcurrency <= 4;
  let lastScale = 1.5, realScale = 1, cameraDirty = true;
  const isReal = () => look === 'realistic';
  const wallMat = new THREE.MeshStandardMaterial({ color: 0xcfd6da, roughness: 0.95, side: THREE.DoubleSide });
  const bldMat = new THREE.MeshStandardMaterial({ color: 0xf4f5f6, roughness: 0.85, side: THREE.DoubleSide });
  // Roof colour: an rcol attribute per vertex (white = plain); faces that look up take it, walls a faint tint.
  bldMat.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 rcol; varying vec3 vRc; varying float vUp;')
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nvRc = rcol; vUp = objectNormal.y;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vRc; varying float vUp;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= mix(mix(vec3(1.0), vRc, 0.18), vRc, smoothstep(0.35, 0.6, abs(vUp)));');
  };
  const treeMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, flatShading: true });
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6b5a48, roughness: 1 });
  let M = null;
  const layers = { rides:true, buildings: true, trees: true, rails:true, tunnels:true, crossings:true, corridors:true, roads: true, water: true, rows: true, landuse: true, power: true };

  function dispose() {
    if (!M) return;
    for (const o of [M.mesh, M.walls, M.bottom]) o?.geometry.dispose();
    $('xrayBtn').classList.add('hidden'); const ch = document.querySelector('[data-look="change"]'); if (ch) ch.disabled = true;
    for (const c of Object.values(M.cmpModels || {})) c.mesh.geometry.dispose();
    disposeSel();
    M.grid.traverse(o => { o.geometry?.dispose(); if (o.isCSS2DObject) o.element.remove(); });
    for (const l of M.cmpLabels || []) l.element.remove();
    M.bld?.geometry.dispose(); for (const st of M.treeSets || []) { (st.simple || st.inst.geometry).dispose(); st.rich?.dispose(); st.inst.dispose(); }
    disposePipes(); disposePower(); disposeRails(); clearRides(); removeKit(M.transit); removeKit(M.walter); M.transit=M.walter=null; removeKit(M.suspension); M.suspension=null;
    disposeDetails();
    surface.cover.value?.dispose(); surface.cover.value = null;
    surface.aerial.value = null; surface.usePhoto.value = false;
    for (const b of M.bridges || []) b.geometry.dispose();
    for (const o of M.structs || []) o.traverse(m => m.geometry?.dispose());
    group.clear(); things.clear();
    for (const set of [mats, mats30]) for (const k of ['model', 'imagery', 'hillshade']) { set[k].map?.dispose(); set[k].map = null; set[k].needsUpdate = true; }
    $('featureCard').hidden=true;
    M = null;
  }

  function niceStep(span) { for (const s of [25, 50, 100, 200, 250, 500, 1000, 2000]) if (span / s <= 6) return s; return 5000; }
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

  function placeSun() {
    if (!M) return;
    const real = isReal(), preset = $('daylight').value, quality = $('shadows').value;
    const S = Math.max(M.m.width, M.m.depth);
    const alt = (real ? { low:22, high:67, warm:31 }[preset] : 38) * Math.PI / 180;
    const az = (real ? +$('azimuth').value : 315) * Math.PI / 180;
    sun.color.setHex(real ? { low:0xffdfb2, high:0xfff9ef, warm:0xffe1b9 }[preset] : 0xfff6ea);
    sun.intensity = real ? 2.25 : 2.6;
    sun.castShadow = !real || quality !== 'off';
    const resolution = !real || quality==='high' ? 4096 : quality==='low' || lightweight ? 1024 : 2048;
    if (sun.shadow.mapSize.x !== resolution) {
      sun.shadow.map?.dispose(); sun.shadow.map = null;
      sun.shadow.mapSize.set(resolution,resolution);
    }
    scene.fog = real ? new THREE.FogExp2(0xc5d7e1,.19 / Math.max(S,800)) : null;
    el.classList.toggle('real',real);
    dirty = true;
    const dir = new THREE.Vector3(Math.sin(az) * Math.cos(alt), Math.sin(alt), -Math.cos(az) * Math.cos(alt)).normalize();
    sun.target.position.set(0, 0, 0); sun.position.copy(dir.multiplyScalar(S * 1.5));
    const c = sun.shadow.camera; c.left = c.bottom = -S * 0.8; c.right = c.top = S * 0.8; c.near = 1; c.far = S * 4; c.updateProjectionMatrix();
  }

  const terrainGeo = m => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(m.pos, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(m.nor, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(m.uv, 2));
    geo.setIndex(new THREE.BufferAttribute(m.index, 1));
    geo.computeBoundingSphere(); return geo;
  };
  const canvasTex = (cv, channel = 0) => { const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = renderer.capabilities.getMaxAnisotropy(); t.channel = channel; return t; };

  function setModel(g, m, hsCanvas, m30, hs30Canvas, survey, { preview = false, keepCamera = false, savedImagery = null } = {}) {
    const cam0 = keepCamera && M ? { p: cam.position.clone(), t: ctl.target.clone(), zoom: cam.zoom } : null;
    dispose();
    const mesh = new THREE.Mesh(terrainGeo(m), mats.model); mesh.castShadow = mesh.receiveShadow = true;
    const wg = new THREE.BufferGeometry();
    wg.setAttribute('position', new THREE.BufferAttribute(m.wallPos, 3)); wg.setAttribute('normal', new THREE.BufferAttribute(m.wallNor, 3));
    const walls = new THREE.Mesh(wg, wallMat); walls.receiveShadow = false;   // shadows on the base walls read as smears
    const bg = g.frame.shape === 'circle' ? new THREE.CircleGeometry(m.width / 2, 128) : new THREE.PlaneGeometry(m.width, m.depth);
    bg.rotateX(Math.PI / 2);
    const bottom = new THREE.Mesh(bg, wallMat); bottom.position.y = m.base;
    const grid = makeGrid(m); grid.visible = $('gridBtn').classList.contains('on');
    group.add(mesh, walls, bottom, grid);
    let mesh30 = null;
    if (m30) { mesh30 = new THREE.Mesh(terrainGeo(m30), mats30.model); mesh30.castShadow = mesh30.receiveShadow = true; mesh30.visible = false; group.add(mesh30); }
    let extrasDone; const extrasReady = new Promise(r => extrasDone = r);
    M = { mesh, walls, bottom, grid, mesh30, g, m, imagery: null, survey, ctx: null, hsCanvas, hs30Canvas, overlay: null, bld: null, trees: null, preview, extrasReady, extrasDone, savedImagery };
    composeTextures();
    group.scale.y = ex; placeSun();
    if (cam0) { resize(); cam.position.copy(cam0.p); ctl.target.copy(cam0.t); cam.zoom = cam0.zoom; cam.updateProjectionMatrix(); ctl.update(); dirty = true; }
    else setView(view);
    setLook(look); setCompare(compareOn);
    if (preview) { status('Preview shown · reading full lidar detail…'); return; }
    status(null);
    loadContext();
    loadImagery().catch(() => {});                                // imagery beside context: trees need it, and it no longer waits for them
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
  async function loadContext() {
    const model = M, revision = (M.revision || 0) + 1;
    M.revision = revision; status('Loading buildings, roads and water…');
    // Lidar surface (building and tree heights) only when buildings or trees are shown: 2 m, or 1 m if chosen.
    const surface = layers.buildings || layers.trees ? (fineSurface() ? 1 : 2) : 0;
    try {
      const ctx = await work('context', model.g.frame, { surface, fit: fitBuildings() });
      if (M !== model || revision !== M.revision) return;
      M.g.dsm = ctx.dsm; M.surfaceCell = ctx.surfaceCell; M.surfaceAsked = surface;
      M.ctx = ctx; M.greenChecked = false; M.hideB = null; paintOverlay(); composeTextures(); makeBuildings(); hideGreenStructures(); makePipes(); makeBridges(); makeStructures(); makePower(); makeRails(); makeRides();
      const b = ctx.buildings, w = ctx.lines;
      const bTxt = b.stats ? `${fmt(b.stats.total + b.stats.fromLidar)} buildings (${fmt(b.stats.lidarHeight)} lidar heights, ${fmt(b.stats.osm || 0)} OpenStreetMap footprints, ${fmt(b.stats.gables)} gable roofs, ${fmt(b.stats.tanks)} tanks, ${fmt(b.stats.fromLidar)} found in lidar; ${fmt(b.stats.dropped)} slivers dropped${b.stats.shifted ? `; ${fmt(b.stats.shifted)} outlines moved onto the lidar, ${fmt(b.stats.shiftSum / b.stats.shifted, 1)} m on average` : ''}${b.stats.parts ? `; ${fmt(b.stats.parts)} mapped building parts` : ''}${b.stats.shaped ? `; ${fmt(b.stats.shaped)} mapped roof shapes` : ''})` : 'buildings unavailable';
      const wTxt = w.stats ? `${fmt(w.stats.lines)} roads and streams, ${fmt(w.stats.polys)} water areas${w.stats.abHydro ? ' (Alberta hydrography)' : ''}${w.stats.cutlines ? `, ${fmt(w.stats.cutlines)} cutlines` : ''}${w.stats.pipelines ? `, ${fmt(w.stats.pipelines)} pipeline segments` : ''}` : 'roads and water unavailable';
      M.ctxSummary = `${bTxt}<br>${wTxt}`;
      $('info3d').innerHTML += `<br>${M.ctxSummary}`;
      status(null);
      if (!$('clearFootprints').hidden) $('fileStatus').textContent=`${fmt(b.stats?.imported || 0)} footprints added in this frame. Files stay local to this tab.`;
      if(ctx.survey) $('info3d').innerHTML+='<br>Edmonton 2025 · 1 m relative surface · '+ctx.survey+' tiles';
      if(b.stats?.municipal) $('info3d').innerHTML+='<br>'+b.stats.municipal+' 3D city models · '+(M.g.zone===12?'Edmonton 2019':'Calgary · Jan 2023 edition');
      if(b.stats?.addresses) $('info3d').innerHTML+='<br>'+b.stats.addresses+' Edmonton parcel address matches';
      if(b.stats?.plateau) $('info3d').innerHTML+=`<br>${b.stats.plateau} buildings · © Osaka City 2025 via <a href="https://www.geospatial.jp/ckan/dataset/plateau-27100-osaka-shi-2025" target="_blank" rel="noopener">MLIT PLATEAU</a> · converted · <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>`;
      if (b.stats?.city || b.stats?.cityHeights) $('info3d').innerHTML += `<br>Edmonton rooflines (2019) · ${b.stats.city || 0} added, ${b.stats.cityHeights || 0} matched heights`;
      applyLook();
      if (M === model && layers.trees) loadTrees();
    } catch (err) { console.error(err); status('Could not load buildings, roads and water', 4000); }
  }

  const OV = { water: '#9cc9e6', wetland: '#bcd8c4', stream: '#6fb0dc', road: '#b9c0c5', roadCase: '#8f989e', rail: '#7d868c', cutline: '#e6dcc4', pipeRow: '#ead6b0', pipe: '#c9782c' };
  // Overlay size: up to 4 px per grid cell, at most 4096 px a side.
  function paintOverlay() {
    const { g, ctx } = M; if (!ctx?.lines?.lp) return;
    const k = Math.max(1, Math.min(4, Math.floor(4096 / Math.max(g.nx, g.ny))));
    M.overlay = { w: g.nx * k, h: g.ny * k };
  }

  // Composite textures: plain model and hillshade with the chosen map layers painted on top.
  function composeTextures() {
    if (!M) return;
    const { g } = M, ov = M.overlay;
    const W = ov ? ov.w : g.nx * 2, H = ov ? ov.h : g.ny * 2;
    const draw = (base, into) => {
      const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const c = cv.getContext('2d');
      if (base) { c.imageSmoothingEnabled = true; c.drawImage(base, 0, 0, W, H); } else { c.fillStyle = '#ebeef0'; c.fillRect(0, 0, W, H); }
      if (layers.water && M.g.ponds?.count) c.drawImage(pondCanvas(), 0, 0, W, H);
      if (ov) { c.save(); c.setTransform(W / M.m.width, 0, 0, H / M.m.depth, W / 2, H / 2); paintInto(c, base ? { ...layers, landuse: false } : layers); c.restore(); }   // land use tints in the Model look only
      const old = into.map; into.map = canvasTex(cv); into.needsUpdate = true; old?.dispose(); dirty = true;
    };
    M.coverDirty = true;
    if (isReal()) paintSurface();
    draw(null, mats.model); draw(M.hsCanvas, mats.hillshade);
    if (M.mesh30) { draw(null, mats30.model); if (M.hs30Canvas) draw(M.hs30Canvas, mats30.hillshade); }
  }
  function paintSurface() {
    const geo = M.mesh.geometry;
    if (!geo.hasAttribute('occlusion')) geo.setAttribute('occlusion',terrainShade(M.g));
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
    surface.cover.value?.dispose(); surface.cover.value=canvasTex(cv);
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

  // Paint water, streams and roads (model coordinates) into a 2D context that already has the model-to-pixel transform.
  function paintInto(t, show) {
    const L = M.ctx.lines, sx = t.getTransform().a;
    const ring = (o, n) => { t.moveTo(L.pp[2 * o], L.pp[2 * o + 1]); for (let i = 1; i < n; i++) t.lineTo(L.pp[2 * (o + i)], L.pp[2 * (o + i) + 1]); t.closePath(); };
    const lines = (kinds, color, extra = 0, dash = null) => {
      t.strokeStyle = color; t.lineCap = 'round'; t.lineJoin = 'round'; t.setLineDash(dash ? dash.map(d => d / sx) : []);
      for (let i = 0; i < L.lk.length; i++) {
        if (show.marking && L.lw[i] < 7) continue;
        if (L.lk[i] === 6 && !show.allPipes && !matchesPipe(L.lprops?.[i])) continue;
        if (!kinds.includes(L.lk[i]) || L.lb?.[i]) continue;         // bridges are 3D decks, not paint
        t.lineWidth = show.marking ? Math.max(.19,1/sx) : L.lw[i] + extra; t.beginPath();
        for (let q = L.ls[i]; q < L.ls[i + 1]; q++) q === L.ls[i] ? t.moveTo(L.lp[2 * q], L.lp[2 * q + 1]) : t.lineTo(L.lp[2 * q], L.lp[2 * q + 1]);
        t.stroke();
      }
      t.setLineDash([]);
    };
    if (show.landuse && show.landuse !== 'off') {                   // muted land use tints, under everything else
      const LU = { 26: '#efe9d4', 25: '#e1ead9', 27: '#d9e3d2', 28: '#ece6da', 24: '#dbe7d3', 20: '#e9e4de', 21: '#ebe2dc', 22: '#e3e1e8', 23: '#ece5d6' };
      for (const kind of [26, 25, 27, 28, 24, 20, 21, 22, 23]) {
        t.fillStyle = show.natural ? ({24:'#71875877',25:'#83925977',26:'#ae985966',27:'#415e4277',28:'#a6896f99'}[kind] || '#87847e44') : LU[kind];
        for (let p = 0; p < L.pk.length; p++) {
          if (L.pk[p] !== kind) continue;
          t.beginPath(); for (let r = 0; r < L.rpoly.length; r++) if (L.rpoly[r] === p) ring(L.rs[r], L.rs[r + 1] - L.rs[r]); t.fill('evenodd');
        }
      }
    }
    if (show.water) {
      for (const kind of [11, 10]) {                                // wetlands first, open water on top
        t.fillStyle = kind === 10 ? OV.water : OV.wetland;
        for (let p = 0; p < L.pk.length; p++) {
          if (L.pk[p] !== kind) continue;
          t.beginPath(); for (let r = 0; r < L.rpoly.length; r++) if (L.rpoly[r] === p) ring(L.rs[r], L.rs[r + 1] - L.rs[r]); t.fill('evenodd');
        }
      }
      lines([2], OV.stream); lines([3], OV.stream, 0, [6, 5]);
    }
    if (show.rows) lines([5], show.natural ? '#b9ae8177' : OV.cutline);
    if(show.corridors || show.allPipes) lines([6],show.natural?'#d2bb8544':'#ead6b080');
    lines([6],'#433729',-17.8); lines([6],OV.pipe,-18.6);   // corridors, then the pipe centre line (1.4 m)
    if (show.natural && show.roads) {
      lines([1], '#b6ac95', 1.8); lines([1], '#595d61');
      show.marking=true;
      lines([1], '#ebd99a', 0, [4,6]);
      show.marking=false;
    } else if (show.roads) { lines([1], OV.roadCase, 2.5); lines([1], OV.road); }
    if (show.rails || show.allPipes) {
      lines([4], '#837970', .5);
      lines([4], '#d4c9b8', -1.2, [1, 3]);
    }
  }

  // Ground height at a model point, interpolated between grid points as the terrain mesh is.
  function groundAt(x, z) {
    const { g } = M, fx = x / g.cell + (g.nx - 1) / 2, fz = z / g.cell + (g.ny - 1) / 2;
    if (fx < 0 || fz < 0 || fx > g.nx - 1 || fz > g.ny - 1) return NaN;
    const i = Math.min(g.nx - 2, Math.floor(fx)), j = Math.min(g.ny - 2, Math.floor(fz)), a = fx - i, b = fz - j, k = j * g.nx + i;
    const v00 = g.z[k], v10 = g.z[k + 1], v01 = g.z[k + g.nx], v11 = g.z[k + g.nx + 1];
    const v = (v00 * (1 - a) + v10 * a) * (1 - b) + (v01 * (1 - a) + v11 * a) * b;
    return (v === v ? v : g.z[Math.round(fz) * g.nx + Math.round(fx)]) - g.zmin;
  }

  // Buildings: footprints extruded (flat roofs), gable roofs from lidar, tanks as cylinders, lidar-found structures as boxes.
  // Each vertex keeps its building's base (scaled with the terrain) and its own height above it (true metres).
  // A building part: walls from its base height (minH) to the eaves, then its roof (flat, pyramid, cone or spire, dome,
  // onion, gabled). Heights are offsets above the building's ground, so they follow the vertical exaggeration like the rest.
  function partMesh(B, b, bb, quad, tri, pos, base, top, idx) {
    const P = B.params.subarray(b * 8, b * 8 + 8), [cx, cz, minH, roofH, shape, , , topH] = P, s0 = B.starts[b], s1 = B.starts[b + 1], n = s1 - s0; if (n < 3) return;
    const eave = topH - roofH, ring = []; for (let i = s0; i < s1; i++) ring.push([B.pts[2 * i], B.pts[2 * i + 1]]);
    let A2 = 0; for (let i = 0; i < n; i++) { const [x0, z0] = ring[i], [x1, z1] = ring[(i + 1) % n]; A2 += x0 * z1 - x1 * z0; }
    if (A2 < 0) ring.reverse();                                       // one winding for all
    const cap = (pts, y, down) => { const r0 = pos.length / 3, c2 = pts.map(([x, z]) => new THREE.Vector2(x, z));
      for (const [x, z] of pts) { pos.push(x, 0, z); base.push(bb); top.push(y); }
      for (const tt of THREE.ShapeUtils.triangulateShape(c2, [])) down ? idx.push(r0 + tt[0], r0 + tt[2], r0 + tt[1]) : idx.push(r0 + tt[0], r0 + tt[1], r0 + tt[2]); };
    const P2 = B.params2?.subarray(b * 4, b * 4 + 4);
    if ((shape === 5 || shape === 7) && P2 && roofH > 0) {                             // gabled part: ridge along the long axis of its outline
      const [ux, uz, hl, hw] = P2, at = (u, v, y) => [cx + u * ux - v * uz, cz + u * uz + v * ux, y];
      const A = at(-hl, -hw, minH), Bv = at(hl, -hw, minH), C = at(hl, hw, minH), Dv = at(-hl, hw, minH);
      const Ae = at(-hl, -hw, eave), Be = at(hl, -hw, eave), Ce = at(hl, hw, eave), De = at(-hl, hw, eave), ridge = shape === 7 ? Math.max(0, hl - hw) : hl, R0 = at(-ridge, 0, topH), R1 = at(ridge, 0, topH);
      quad(A, Bv, Be, Ae, bb); quad(C, Dv, De, Ce, bb); quad(Bv, C, Ce, Be, bb); quad(Dv, A, Ae, De, bb);
      tri(Be, Ce, R1, bb); tri(De, Ae, R0, bb); quad(Ae, Be, R1, R0, bb); quad(Ce, De, R0, R1, bb);
      if (minH > 0.5) cap([[A[0], A[1]], [Bv[0], Bv[1]], [C[0], C[1]], [Dv[0], Dv[1]]], minH, true);
      return;
    }
    const wallTop = shape === 0 || shape === 6 || !(roofH > 0) ? topH : eave;
    for (let i = 0; i < n; i++) { const a = ring[i], c = ring[(i + 1) % n]; quad([a[0], a[1], minH], [c[0], c[1], minH], [c[0], c[1], wallTop], [a[0], a[1], wallTop], bb); }
    if (minH > 0.5) cap(ring, minH, true);                           // underside of a raised part
    if (wallTop === topH) { cap(ring, topH); return; }
    if (shape === 1 || shape === 4 || shape === 5) {                  // pyramid, cone, spire (and gabled parts that are not boxes)
      for (let i = 0; i < n; i++) tri([...ring[i], wallTop], [...ring[(i + 1) % n], wallTop], [cx, cz, topH], bb);
      return;
    }
    // dome and onion: rings drawn in toward the centre as they rise
    const prof = shape === 3 ? [[1, 0], [1.12, 0.18], [1.18, 0.35], [1.05, 0.55], [0.72, 0.74], [0.35, 0.9], [0.12, 0.97]]
      : [0.2, 0.4, 0.6, 0.75, 0.88, 0.96].map((f, i) => [Math.cos(f * Math.PI / 2), Math.sin(f * Math.PI / 2)]);
    let prev = ring.map(([x, z]) => [x, z, wallTop]);
    for (const [sc, fy] of prof.slice(shape === 3 ? 1 : 0)) {
      const cur = ring.map(([x, z]) => [cx + (x - cx) * sc, cz + (z - cz) * sc, wallTop + roofH * fy]);
      for (let i = 0; i < n; i++) quad(prev[i], prev[(i + 1) % n], cur[(i + 1) % n], cur[i], bb);
      prev = cur;
    }
    for (let i = 0; i < n; i++) tri(prev[i], prev[(i + 1) % n], [cx, cz, topH], bb);
  }

  // ---------- structures: towers, masts, chimneys, wind turbines, water towers, observation wheels ----------
  // Heights stay true when terrain is exaggerated. Named tower profiles are approximate.
  const structMat = new THREE.MeshStandardMaterial({ color: 0xe9ecee, roughness: 0.7 }), steelMat = new THREE.MeshStandardMaterial({ color: 0x9aa3a9, roughness: 0.5, metalness: 0.4 });
  const cabinMat = new THREE.MeshStandardMaterial({ color: 0xcfd8dc, roughness: 0.4, metalness: 0.2 });
  function bar(a, b, r, mat) {                                       // a thin cylinder from point a to point b
    const d = new THREE.Vector3().subVectors(b, a), L = d.length(), m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, L, 6), mat);
    m.position.copy(a).addScaledVector(d, 0.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); m.castShadow = true; return m;
  }
  const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
  const towerGlass = new THREE.MeshStandardMaterial({ color: 0x394d59, roughness: 0.26 });
  const towerRed = new THREE.MeshStandardMaterial({ color: 0xbb3928 });
  const iron = new THREE.MeshStandardMaterial({color:0x8a6951,roughness:.65,metalness:.35,side:THREE.DoubleSide});
  function eiffel(h) {
    // Approximate curved legs with braced bays. Batch the entire truss in one draw.
    const pieces=[];
    function beam(a,b,r) {
      const m=bar(a,b,r,iron);
      m.updateMatrix();
      pieces.push(m.geometry.toNonIndexed().applyMatrix4(m.matrix));
      m.geometry.dispose();
    }
    const profile=[[0,53,8],[22,45,7],[42,36,6],[57,30,5],[76,25,4],[96,21,4],[116,18,3],[145,13,2.6],[174,10,2],[205,8,1.8],[239,6,1.6],[276,5,1.4]];
    for(const sx of [-1,1]) for(const sz of [-1,1]) {
      for(let i=1;i<profile.length;i++) {
        const [y,w,r]=profile[i-1], [Y,W,R]=profile[i];
        const point=(t,dx=0,dz=0)=>V3(sx*(w+(W-w)*t+dx*(r+(R-r)*t)),y+(Y-y)*t,sz*(w+(W-w)*t+dz*(r+(R-r)*t)));
        for(const a of [-1,1]) for(const b of [-1,1]) beam(point(0,a,b),point(1,a,b),r*.19);
        for(const [dx,dz] of [[1,0],[0,1]]) {
          for(const dir of [-1,1]) beam(point(0,dx*dir,dz*dir),point(1,-dx*dir,-dz*dir),r*.13);
          if(y>=116 && (dx?sx:sz)>0) {
            const mirror=v=>V3(dx?-v.x:v.x,v.y,dz?-v.z:v.z);
            beam(point(0),mirror(point(0)),.62);
            beam(point(0),mirror(point(1)),.52);
            beam(point(1),mirror(point(0)),.52);
          }
        }
      }
      for(let j=0;j<12;j++) {
        const arch=t=>V3(sx*45*Math.cos(t),18+31*Math.sin(t),sz*(45-11*Math.sin(t)));
        const a=arch(j*Math.PI/12),b=arch((j+1)*Math.PI/12);
        if(sx>0) beam(a,b,1.25);
        if(sz>0) beam(V3(a.z,a.y,a.x),V3(b.z,b.y,b.x),1.25);
      }
    }
    for(const [y,w,t] of [[57,72,6],[116,43,5],[276,18,8],[285,13,7]])
      pieces.push(new THREE.BoxGeometry(w,t,w).toNonIndexed().translate(0,y,0));
    beam(V3(0,285,0),V3(0,307,0),2.4);
    beam(V3(0,307,0),V3(0,330,0),.84);
    const mesh=new THREE.Mesh(mergeGeometries(pieces),iron);
    pieces.forEach(p=>p.dispose());
    mesh.rotation.y=Math.PI*.25;
    mesh.scale.y=h/330;
    mesh.castShadow=true;
    return mesh;
  }
  function structModel(st) {
    if(st.profile==='eiffel') return eiffel(st.h);
    const g = new THREE.Group(), h = st.h, add = m => { m.castShadow = true; g.add(m); return m; };
    if (st.profile) {
      // Each tier gives its top elevation and radius in metres and the surface below it.
      const cn = st.profile === 'cn', scale = h / (cn ? 553.3 : 191);
      const tiers = cn ? [
        [330, 8], [337, 20, steelMat], [342, 22], [353, 22, towerGlass], [356, 23],
        [365, 19, steelMat], [369, 7], [442, 5], [445, 8], [448, 8, towerGlass],
        [451, 4], [475, 2], [490, 1.8, towerRed], [515, 1.5], [530, 1, towerRed], [553.3, 0.35],
      ] : [
        [146, 5.5], [153, 12], [155, 12, towerRed], [161, 12, towerGlass],
        [163, 12.5, towerRed], [168, 12.5, towerGlass], [172, 11, towerRed],
        [175, 4, steelMat], [187, 1.8, towerRed], [191, 0.7, steelMat],
      ];
      let y = 0, r = cn ? 28 : 7;
      for (const [top, radius, mat = structMat] of tiers) {
        const geometry = new THREE.CylinderGeometry(radius * scale, r * scale, (top - y) * scale, cn && y === 0 ? 3 : 32);
        add(new THREE.Mesh(geometry, mat)).position.y = (top + y) * scale / 2;
        y = top; r = radius;
      }
    } else if (st.kind === 'lattice' || st.kind === 'tower' && h > 40) {    // lattice tower: four legs, tapering, braced
      const w0 = Math.max(3, h * 0.07), w1 = Math.max(0.8, h * 0.012), lv = Math.max(4, Math.round(h / 12));
      const corner = (k, y) => { const w = w0 + (w1 - w0) * (y / h), s2 = [[-1, -1], [1, -1], [1, 1], [-1, 1]][k]; return V3(s2[0] * w / 2, y, s2[1] * w / 2); };
      for (let k = 0; k < 4; k++) g.add(bar(corner(k, 0), corner(k, h), 0.25, steelMat));
      for (let l = 0; l < lv; l++) { const y0 = l * h / lv, y1 = (l + 1) * h / lv; for (let k = 0; k < 4; k++) g.add(bar(corner(k, y0), corner((k + 1) % 4, y1), 0.12, steelMat)); }
      add(new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, h * 0.12, 6), steelMat)).position.y = h * 1.06;
    } else if (st.kind === 'mast') {                                  // guyed mast: slim pole with stays
      add(new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.6, h, 8), steelMat)).position.y = h / 2;
      for (let k = 0; k < 3; k++) { const a = k / 3 * Math.PI * 2, r = h * 0.45; g.add(bar(V3(Math.cos(a) * r, 0, Math.sin(a) * r), V3(0, h * 0.8, 0), 0.05, steelMat)); }
    } else if (st.kind === 'chimney') {
      const r = Math.max(1.5, (st.d || h * 0.07) / 2);
      add(new THREE.Mesh(new THREE.CylinderGeometry(r * 0.65, r, h, 20), structMat)).position.y = h / 2;
      add(new THREE.Mesh(new THREE.CylinderGeometry(r * 0.7, r * 0.7, h * 0.03, 20), steelMat)).position.y = h * 0.985;
    } else if (st.kind === 'watertower') {                           // tank on legs
      const r = Math.max(4, h * 0.2), leg = h * 0.7;
      for (let k = 0; k < 4; k++) { const a = k / 4 * Math.PI * 2 + Math.PI / 4; g.add(bar(V3(Math.cos(a) * r * 0.9, 0, Math.sin(a) * r * 0.9), V3(Math.cos(a) * r * 0.55, leg, Math.sin(a) * r * 0.55), 0.35, steelMat)); }
      g.add(bar(V3(0, 0, 0), V3(0, leg, 0), 0.8, steelMat));
      const tank = add(new THREE.Mesh(new THREE.SphereGeometry(r, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.62), structMat)); tank.position.y = leg + r * 0.62; tank.scale.y = -1;
      add(new THREE.Mesh(new THREE.CylinderGeometry(r * 0.15, r * 0.8, h - leg - r * 0.6, 24), structMat)).position.y = leg + r * 0.62 + (h - leg - r * 0.6) / 2;
    } else if (st.kind === 'wind') {                                  // tower, nacelle, hub, three blades
      const hub = st.hub || h * 0.62, R = (st.d || h * 0.7) / 2, yaw = ((st.x * 7 + st.z * 13) % 360) * Math.PI / 180;
      add(new THREE.Mesh(new THREE.CylinderGeometry(1.4, 2.4, hub, 16), structMat)).position.y = hub / 2;
      const head = new THREE.Group(); head.position.y = hub; head.rotation.y = yaw; g.add(head);
      const nac = new THREE.Mesh(new THREE.BoxGeometry(3, 3.2, 10), structMat); nac.position.z = -2; nac.castShadow = true; head.add(nac);
      const rot = new THREE.Group(); rot.position.z = 3.5; head.add(rot);
      rot.add(new THREE.Mesh(new THREE.SphereGeometry(1.6, 12, 8), structMat));
      for (let k = 0; k < 3; k++) { const bl = new THREE.Mesh(new THREE.BoxGeometry(1.6, R, 0.4), structMat); bl.geometry.translate(0, R / 2, 0); bl.rotation.z = k / 3 * Math.PI * 2 + 0.3; bl.castShadow = true; rot.add(bl); }
    } else if (st.kind === 'wheel') {                                 // observation wheel: rim, spokes, cabins, A-frame legs
      const R = Math.max(8, (st.d || h * 0.9) / 2), cy = Math.max(R + 3, h - R), w = new THREE.Group(); w.position.y = cy; g.add(w);
      if (st.axis) w.rotation.y = -Math.atan2(st.axis[1], st.axis[0]);
      for (const zo of [-1.2, 1.2]) { const rim = new THREE.Mesh(new THREE.TorusGeometry(R, 0.45, 8, 64), steelMat); rim.position.z = zo; rim.castShadow = true; w.add(rim); }
      const ns = 24; for (let k = 0; k < ns; k++) { const a = k / ns * Math.PI * 2; for (const zo of [-1.2, 1.2]) w.add(bar(V3(0, 0, 0), V3(Math.cos(a) * R, Math.sin(a) * R, zo), 0.08, steelMat)); }
      const nc = st.cabins || Math.max(8, Math.round(R / 2)); for (let k = 0; k < nc; k++) { const a = k / nc * Math.PI * 2, c = new THREE.Mesh(new THREE.CapsuleGeometry(Math.max(0.9, R * (st.wheelKey==='tempozan' ? .025 : .04)), Math.max(1.2, R * (st.wheelKey==='tempozan' ? .024 : .06)), 4, 8), cabinMat); c.rotation.z = Math.PI / 2;
        const radius=st.wheelKey==='tempozan'?R:R+1.2;
        c.position.set(Math.cos(a)*radius,Math.sin(a)*radius-(st.wheelKey==='tempozan'?1.2:0),0); c.castShadow = true; w.add(c); }
      const axle=new THREE.Mesh(new THREE.CylinderGeometry(1.2,1.2,4,12),steelMat);
      axle.rotation.x=Math.PI/2;
      w.add(axle);
      for (const s2 of [-1, 1]) for (const zo of [-1, 1]) g.add(bar(V3(s2 * R * 0.45, 0, zo * R * 0.2), V3(0, cy, zo * 1.5), 0.7, steelMat));
      if (st.axis) { const legs = new THREE.Group(); for (const m of g.children.slice(1)) legs.add(m); legs.rotation.y = w.rotation.y; g.add(legs); }   // legs follow the wheel's plane
      // Two draws per wheel irrespective of the number of cabins and spokes.
      g.updateMatrixWorld(true);
      const batches=new Map();
      g.traverse(m=>{
        if(!m.isMesh) return;
        if(!batches.has(m.material)) batches.set(m.material,[]);
        const geo=m.geometry.index?m.geometry.toNonIndexed():m.geometry.clone();
        batches.get(m.material).push(geo.applyMatrix4(m.matrixWorld));
        m.geometry.dispose();
      });
      g.clear();
      for(const [material,geos] of batches) {
        add(new THREE.Mesh(mergeGeometries(geos),material));
        geos.forEach(geo=>geo.dispose());
      }
    } else {                                                          // other towers: tapered shaft with a cap
      const w = Math.max(3, h * 0.08);
      add(new THREE.Mesh(new THREE.CylinderGeometry(w * 0.35, w * 0.5, h * 0.9, 4), structMat)).position.y = h * 0.45;
      add(new THREE.Mesh(new THREE.ConeGeometry(w * 0.45, h * 0.1, 4), structMat)).position.y = h * 0.95;
    }
    return g;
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
    const W = M?.power; if (!W) return;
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
    const quad = (o, a, b, c, d) => { const q = o.pos.length / 3; o.pos.push(...a, ...b, ...c, ...d); o.idx.push(q, q + 1, q + 2, q, q + 2, q + 3); };
    const G = 0.7175, BED = 0.3;                                      // half the standard gauge; ballast depth
    // one run of track: P points, Y base heights (ground or deck top), slopes = ballast shoulders down to the ground
    const track = (P, Y, slopes) => {
      let run = 0, len0 = 0;
      for (let k = 0; k < P.length - 1; k++) {
        const [x0, z0] = P[k], [x1, z1] = P[k + 1], g0 = Y[k], g1 = Y[k + 1]; if (!(g0 === g0 && g1 === g1)) continue;
        const len = Math.hypot(x1 - x0, z1 - z0) || 1, nx = -(z1 - z0) / len, nz = (x1 - x0) / len; len0 += len;
        const at = (x, z, gv, off, y) => [x + nx * off, gv + y, z + nz * off];
        quad(bed, at(x0, z0, g0, -1.5, BED), at(x1, z1, g1, -1.5, BED), at(x1, z1, g1, 1.5, BED), at(x0, z0, g0, 1.5, BED));   // ballast top, 3 m wide
        const lo = slopes ? 0 : 0.05, out = slopes ? 2.2 : 1.5;        // shoulders to the ground at 2.2 m; on a deck, a low kerb
        quad(bed, at(x0, z0, g0, out, lo), at(x0, z0, g0, 1.5, BED), at(x1, z1, g1, 1.5, BED), at(x1, z1, g1, out, lo));
        quad(bed, at(x1, z1, g1, -out, lo), at(x1, z1, g1, -1.5, BED), at(x0, z0, g0, -1.5, BED), at(x0, z0, g0, -out, lo));
        for (const sx of [-G, G]) {                                   // rail: 7 cm head, 15 cm up from the sleepers
          const y0 = BED + 0.15, y1 = BED + 0.3;
          quad(rails, at(x0, z0, g0, sx - 0.035, y1), at(x1, z1, g1, sx - 0.035, y1), at(x1, z1, g1, sx + 0.035, y1), at(x0, z0, g0, sx + 0.035, y1));
          quad(rails, at(x0, z0, g0, sx + 0.035, y0), at(x0, z0, g0, sx + 0.035, y1), at(x1, z1, g1, sx + 0.035, y1), at(x1, z1, g1, sx + 0.035, y0));
          quad(rails, at(x1, z1, g1, sx - 0.035, y0), at(x1, z1, g1, sx - 0.035, y1), at(x0, z0, g0, sx - 0.035, y1), at(x0, z0, g0, sx - 0.035, y0));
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
      tmpQ.identity(); im.receiveShadow = true; im.visible = layers.roads; group.add(im); parts.push(im);
    }
    M.rails = parts;
    if(tun.pos.length) $('xrayBtn').classList.remove('hidden');
    syncTransport();
    const more = [kmBridge >= 0.05 && `${fmt(kmBridge, 1)} km on bridges`, kmTunnel >= 0.05 && `${fmt(kmTunnel, 1)} km in tunnels, visible through ground in Model`].filter(Boolean);
    $('info3d').innerHTML += km + kmBridge >= 0.05 ? `<br>Railway track: ${fmt(km + kmBridge, 1)} km${more.length ? ` (${more.join('; ')})` : ''} (OpenStreetMap)` : `<br>Railway track: ${fmt(kmTunnel, 1)} km, all in tunnels, visible through ground in Model (OpenStreetMap)`;
    dirty = true;
  }
  function disposeRails() { for (const m of M?.rails || []) { group.remove(m); m.geometry.dispose(); m.dispose?.(); } if (M) M.rails = null; }

  const KIND_NAME = { lattice: 'communication tower', mast: 'mast', chimney: 'chimney', watertower: 'water tower', wind: 'wind turbine', tower: 'tower', wheel: 'observation wheel' };
  function makeStructures() {
    const list = M.ctx?.structs?.list; if (!list?.length) return;
    M.structs = list.map(st => { const o = structModel(st); o.userData = st; o.visible = layers.buildings; things.add(o); return o; });
    const counts = {}; for (const st of list) counts[st.kind] = (counts[st.kind] || 0) + 1;
    $('info3d').innerHTML += `<br>Structures: ${Object.entries(counts).map(([k, v]) => `${v} ${KIND_NAME[k]}${v > 1 ? 's' : ''}`).join(', ')}${list.some(s2 => s2.name) ? ` (${list.filter(s2 => s2.name).slice(0, 3).map(s2 => s2.name).join(', ')})` : ''}`;
    placeThings();
  }
  function disposeStructures() { for (const o of M?.structs || []) { things.remove(o); o.traverse(m => m.geometry?.dispose()); } if (M) M.structs = null; }

  function makeBuildings() {
    const B = M.ctx?.buildings; if (!B?.pts || !B.base.length) return;
    const pos = [], base = [], top = [], idx = [], who = [];
    let cur = 0;
    const quad = (a, b, c, d, bb) => { const q = pos.length / 3; for (const v of [a, b, c, d]) { pos.push(v[0], 0, v[1]); base.push(bb); top.push(v[2]); who.push(cur); } idx.push(q, q + 1, q + 2, q, q + 2, q + 3); };
    const tri = (a, b, c, bb) => { const q = pos.length / 3; for (const v of [a, b, c]) { pos.push(v[0], 0, v[1]); base.push(bb); top.push(v[2]); who.push(cur); } idx.push(q, q + 1, q + 2); };
    for (let b = 0; b < B.base.length; b++) {
      if (M.hideB?.has(b)) continue;
      const key=B.landmark?.[b];
      if ((key==='cn' || key==='calgary' || key==='eiffel') && M.ctx.structs?.list?.some(st=>st.profile===key)) continue;
      if (key==='glass' && isReal()) continue;
      cur = b;
      const t = B.type[b], P = B.params.subarray(b * 8, b * 8 + 8), bb = B.base[b], h = B.height[b];
      if(t===5) {
        const mesh=B.meshes[b],{x,z}=mesh;
        const roof=isReal() && mesh.roof;
        const solids=roof ? (roof.replace?[roof]:[mesh,roof]) : [mesh];
        for(const {p,f} of solids) for(const i of f) {
          const k=i*3;
          idx.push(who.length);
          pos.push(x+p[k]/100,0,z-p[k+1]/100);
          base.push(bb); top.push(p[k+2]/100); who.push(b);
        }
        continue;
      }
      if (t === 2) {                                                // tank: cylinder with a shallow cone roof
        const [cx, cz, r] = P, n = 40;
        for (let i = 0; i < n; i++) {
          const a0 = i / n * Math.PI * 2, a1 = (i + 1) / n * Math.PI * 2;
          const p0 = [cx + r * Math.cos(a0), cz + r * Math.sin(a0)], p1 = [cx + r * Math.cos(a1), cz + r * Math.sin(a1)];
          quad([...p0, 0], [...p1, 0], [...p1, h], [...p0, h], bb);
          tri([...p0, h], [...p1, h], [cx, cz, h + Math.min(2.5, r * 0.08)], bb);
        }
        continue;
      }
      if (t === 1) {                                                // gable: ridge along the long axis
        const [cx, cz, ux, uz, hl, hw, eave, ridge] = P;
        const at = (u, v, y) => [cx + u * ux - v * uz, cz + u * uz + v * ux, y];
        const A = at(-hl, -hw, 0), Bv = at(hl, -hw, 0), C = at(hl, hw, 0), Dv = at(-hl, hw, 0);
        const Ae = at(-hl, -hw, eave), Be = at(hl, -hw, eave), Ce = at(hl, hw, eave), De = at(-hl, hw, eave);
        const R0 = at(-hl, 0, ridge), R1 = at(hl, 0, ridge);
        quad(A, Bv, Be, Ae, bb); quad(C, Dv, De, Ce, bb);             // long walls
        quad(Bv, C, Ce, Be, bb); quad(Dv, A, Ae, De, bb);             // end walls up to the eaves
        tri(Be, Ce, R1, bb); tri(De, Ae, R0, bb);                     // gable ends
        quad(Ae, Be, R1, R0, bb); quad(Ce, De, R0, R1, bb);           // roof planes
        continue;
      }
      if (t === 4) {
        // Cap vertices are added directly, so fill ownership for the entire part.
        const start=pos.length/3;
        partMesh(B, b, bb, quad, tri, pos, base, top, idx);
        who.length=pos.length/3; who.fill(b,start);
        continue;
      }   // building part with its own roof
      const s0 = B.starts[b], s1 = B.starts[b + 1], n = s1 - s0; if (n < 3) continue;   // flat footprint or lidar box
      const contour = []; for (let i = s0; i < s1; i++) contour.push(new THREE.Vector2(B.pts[2 * i], B.pts[2 * i + 1]));
      for (let i = 0; i < n; i++) { const a2 = contour[i], c2 = contour[(i + 1) % n]; quad([a2.x, a2.y, 0], [c2.x, c2.y, 0], [c2.x, c2.y, h], [a2.x, a2.y, h], bb); }
      const r0 = pos.length / 3;
      for (const p2 of contour) { pos.push(p2.x, 0, p2.y); base.push(bb); top.push(h); who.push(b); }
      for (const tt of THREE.ShapeUtils.triangulateShape(contour, [])) idx.push(r0 + tt[0], r0 + tt[1], r0 + tt[2]);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx);
    M.bldBase = new Float32Array(base); M.bldTop = new Float32Array(top); M.bldWho = new Uint32Array(who);
    geo.setAttribute('rcol', new THREE.Float32BufferAttribute(new Float32Array(pos.length).fill(1), 3));
    const details = new Float32Array(3*who.length);
    for (let i=0; i<who.length; i++) {
      details[3*i]=top[i];
      details[3*i+1]=B.type[who[i]]===2 ? 9 : B.styles?.[who[i]] || 0;
      details[3*i+2]=B.info?.[who[i]]?.storey || 0;
    }
    geo.setAttribute('details',new THREE.BufferAttribute(details,3));
    const mesh = new THREE.Mesh(geo, isReal() ? facadeMat : bldMat); mesh.castShadow = mesh.receiveShadow = true;
    M.bld = mesh; things.add(mesh); placeThings(); mesh.visible = layers.buildings;
    paintRoofs();
  }

  // Roof colour from the imagery: median colour of points over each building (switch in Layers, Buildings).
  const roofColour = () => { try { return localStorage.getItem('terraform.roofColour') !== '0'; } catch { return true; } };
  const s2l = v => Math.pow(v / 255, 2.2);
  function roofColourOf(B, b) {
    const t = B.type[b], P = B.params.subarray(b * 8, b * 8 + 8), s0 = B.starts[b], s1 = B.starts[b + 1], pts = [];
    let cx, cz;
    if (t === 2 || t === 4) { cx = P[0]; cz = P[1]; } else if (t === 1 || t === 3) { cx = P[0]; cz = P[1]; }
    else { cx = 0; cz = 0; for (let i = s0; i < s1; i++) { cx += B.pts[2 * i]; cz += B.pts[2 * i + 1]; } cx /= Math.max(1, s1 - s0); cz /= Math.max(1, s1 - s0); }
    pts.push([cx, cz]);
    const stepI = Math.max(1, Math.floor((s1 - s0) / 10));
    for (let i = s0; i < s1; i += stepI) { const x = B.pts[2 * i], z = B.pts[2 * i + 1]; pts.push([cx + (x - cx) * 0.4, cz + (z - cz) * 0.4], [cx + (x - cx) * 0.7, cz + (z - cz) * 0.7]); }
    const cs = pts.map(([x, z]) => imgAt(x, z)).filter(c => c && !(exg(c) > 0.06));   // skip tree crowns over the roof
    if (cs.length < 2) return null;
    const med = k => { const v = cs.map(c => c[k]).sort((a, b) => a - b); return v[v.length >> 1]; };
    let r = med(0), gg = med(1), bl = med(2);
    const m = (r + gg + bl) / 3; r = m + (r - m) * 0.85; gg = m + (gg - m) * 0.85; bl = m + (bl - m) * 0.85;   // a little less saturated
    const lift = v => Math.min(255, v * 1.12 + 8);                     // imagery is darker than the lit model
    return [s2l(lift(r)), s2l(lift(gg)), s2l(lift(bl))];
  }
  function paintRoofs() {
    const B = M?.ctx?.buildings, a = M?.bld?.geometry.attributes.rcol; if (!B || !a) return;
    const on = roofColour() && M.imageryData, cache = new Map();
    for (let i = 0; i < M.bldWho.length; i++) {
      let c = null;
      if (on) { const b = M.bldWho[i]; if (!cache.has(b)) cache.set(b, roofColourOf(B, b)); c = cache.get(b); }
      a.array[3 * i] = c ? c[0] : 1; a.array[3 * i + 1] = c ? c[1] : 1; a.array[3 * i + 2] = c ? c[2] : 1;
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
    list.forEach(({ v, h }, i) => {
      if (palette === 'plain') col.setHex(0xd9dddc);
      else if (palette === 'height') col.setHSL(0.44, 0.48, 0.78 - Math.min(1, h / 30) * 0.58);
      else if (conifer) col.setHSL(0.36 + v * 0.04, 0.30 + v * 0.1, 0.22 + v * 0.07);
      else if (palette === 'autumn') col.setHSL(0.02 + v * 0.11, 0.76, 0.47);
      else col.setHSL(0.24 + v * 0.05, 0.36 + v * 0.1, 0.33 + v * 0.08);
      inst.setColorAt(i, col);
    });
    inst.instanceColor.needsUpdate = true;
  }
  $('treeColour').onchange = $('palette').onchange = () => {
    $('palette').disabled = !$('treeColour').checked;
    M?.treeSets?.forEach(colourTrees);
    dirty = true;
  };
  async function loadTrees() {
    if (!M?.ctx || M.trees || M.treesLoading) return;
    M.treesLoading = true;
    const model = M, g = M.g, revision=M.revision;
    await loadImagery().catch(() => {});
    if (M !== model || revision!==M.revision) return;
    status('Placing trees…');
    await new Promise(r => setTimeout(r, 30));
    if (M !== model || revision!==M.revision) return;
    const N = g.nx * g.ny, img = M.imageryData, uv1 = M.uv1;
    const rgb = k => {
      if (!img || !uv1) return null;
      const px = Math.min(img.width - 1, Math.max(0, Math.floor(uv1[2 * k] * img.width))), py = Math.min(img.height - 1, Math.max(0, Math.floor((1 - uv1[2 * k + 1]) * img.height)));
      const o = (py * img.width + px) * 4; return img.data[o+3] ? [img.data[o], img.data[o + 1], img.data[o + 2]] : null;
    };
    // blocked cells: roads, water, rights-of-way (with a margin) and buildings
    const block = new Uint8Array(N);
    if (M.ctx?.lines?.lp || M.ctx?.buildings?.pts) {
      const t = document.createElement('canvas'); t.width = g.nx; t.height = g.ny; const tc = t.getContext('2d', { willReadFrequently: true });
      tc.setTransform(g.nx / M.m.width, 0, 0, g.ny / M.m.depth, g.nx / 2, g.ny / 2);
      if (M.ctx.lines?.lp) paintInto(tc, { water: true, roads: true, rows: true, allPipes: true });
      const B = M.ctx.buildings;
      if (B?.pts) {                                                 // buildings and tanks with a 3 m margin
        tc.fillStyle = '#000'; tc.strokeStyle = '#000'; tc.lineWidth = 6; tc.lineJoin = 'round';
        for (let b = 0; b < B.base.length; b++) {
          if (M.hideB?.has(b)) continue;
          tc.beginPath();
          if (B.type?.[b] === 2) { const P = B.params.subarray(b * 8, b * 8 + 3); tc.arc(P[0], P[1], P[2], 0, Math.PI * 2); }
          else for (let i = B.starts[b]; i < B.starts[b + 1]; i++) i === B.starts[b] ? tc.moveTo(B.pts[2 * i], B.pts[2 * i + 1]) : tc.lineTo(B.pts[2 * i], B.pts[2 * i + 1]);
          tc.closePath(); tc.fill(); tc.stroke();
        }
        // No lidar surface: trees come from the imagery alone, where tall buildings lean off their footprints and throw
        // long shade. Keep imagery trees clear of buildings over 15 m by half their height (up to 50 m).
        if (!g.dsm) for (let b = 0; b < B.base.length; b++) {
          const h = B.height[b]; if (!(h > 15) || M.hideB?.has(b)) continue;
          tc.lineWidth = 2 * Math.min(0.5 * h, 50); tc.beginPath();
          if (B.type?.[b] === 2) { const P = B.params.subarray(b * 8, b * 8 + 3); tc.arc(P[0], P[1], P[2], 0, Math.PI * 2); }
          else for (let i = B.starts[b]; i < B.starts[b + 1]; i++) i === B.starts[b] ? tc.moveTo(B.pts[2 * i], B.pts[2 * i + 1]) : tc.lineTo(B.pts[2 * i], B.pts[2 * i + 1]);
          tc.closePath(); tc.stroke();
        }
      }
      const bd = tc.getImageData(0, 0, g.nx, g.ny).data; for (let i = 0; i < N; i++) block[i] = bd[4 * i + 3] > 40 ? 1 : 0;
    }
    if (g.ponds) for (let i = 0; i < N; i++) if (g.ponds.mask[i]) block[i] = 1;
    const hash = k => { let x = Math.imul(k ^ 0x9e3779b9, 0x85ebca6b); x ^= x >>> 13; x = Math.imul(x, 0xc2b2ae35); return ((x ^ (x >>> 16)) >>> 0) / 4294967295; };
    const trees = []; let source = 'lidar';
    if (g.dsm) {
      // Structures in the lidar itself (tanks, roofs, stacks): raised and smooth, unlike canopy. Footprints from
      // Overture can sit metres off the real structure, so these are blocked as well, with a 3 m margin.
      const rough = 0.35 + 0.06 * g.cell, struct = new Uint8Array(N), seenS = new Uint8Array(N);
      for (let j = 1; j < g.ny - 1; j++) for (let i = 1; i < g.nx - 1; i++) {
        const k = j * g.nx + i, d = g.dsm, c = d[k] - g.z[k]; if (!(c >= 2)) continue;
        if (Math.abs(4 * d[k] - d[k - 1] - d[k + 1] - d[k - g.nx] - d[k + g.nx]) < rough) struct[k] = 1;
      }
      const minS = Math.max(3, Math.ceil(25 / (g.cell * g.cell))), pad = Math.max(1, Math.round(3 / g.cell));
      for (let k0 = 0; k0 < N; k0++) {                              // keep smooth patches of 25 m² or more, then pad them
        if (!struct[k0] || seenS[k0]) continue;
        const stack = [k0], cells = []; seenS[k0] = 1;
        while (stack.length) { const k = stack.pop(); cells.push(k); for (const dd of [1, -1, g.nx, -g.nx]) { const n = k + dd; if (n >= 0 && n < N && struct[n] && !seenS[n]) { seenS[n] = 1; stack.push(n); } } }
        if (cells.length < minS) continue;
        for (const k of cells) { const ci = k % g.nx, cj = (k / g.nx) | 0;
          for (let b = -pad; b <= pad; b++) for (let a = -pad; a <= pad; a++) { const ii = ci + a, jj = cj + b; if (ii >= 0 && jj >= 0 && ii < g.nx && jj < g.ny) block[jj * g.nx + ii] = 1; } }
      }
      const chm = new Float32Array(N);
      for (let k = 0; k < N; k++) { const c = g.dsm[k] - g.z[k]; chm[k] = c === c && !block[k] ? c : 0; }
      for (let j = 1; j < g.ny - 1; j++) for (let i = 1; i < g.nx - 1; i++) {
        const k = j * g.nx + i, h = chm[k]; if (h < 2.5 || h > 50) continue;
        // canopy, not a pole, stack or tank rim: most neighbours are canopy too, and the imagery is green
        let near = 0; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) if (chm[k + b * g.nx + a] >= 2) near++;
        if (near < 5) continue;
        // imagery must look like canopy: green, or dark like conifer crowns; never bright (roofs, gravel, snow, sand), and
        // never a building's shadow: shade on pavement is dark but grey or blue (blue at or above green), crowns stay green
        const c0 = rgb(k);
        if (c0 && !canopyColour(c0)) continue;
        if (near < 7 && h < 3.5) continue;                          // short and alone: brush pile, post, shrub on a berm
        const r = Math.max(1, Math.min(5, Math.round((0.6 + 0.09 * h) / g.cell)));
        let peak = true;
        for (let b = -r; b <= r && peak; b++) { const jj = j + b; if (jj < 0 || jj >= g.ny) continue;
          for (let a = -r; a <= r; a++) { const ii = i + a; if (ii < 0 || ii >= g.nx || (!a && !b)) continue;
            const v = chm[jj * g.nx + ii]; if (v > h || (v === h && jj * g.nx + ii < k)) { peak = false; break; } } }
        if (!peak) continue;
        // a crown rises above its surroundings; a flat roof or plateau does not
        let ring = 0, nr = 0;
        for (let a = -r; a <= r; a++) for (const [ii, jj] of [[i + a, j - r], [i + a, j + r], [i - r, j + a], [i + r, j + a]]) {
          if (ii >= 0 && jj >= 0 && ii < g.nx && jj < g.ny) { ring += chm[jj * g.nx + ii]; nr++; } }
        if (nr && h - ring / nr < 0.3) continue;
        const c = rgb(k), rnd = hash(k);
        // conifer: dark and blue-green in the imagery; leafy: brighter, yellower
        let conifer = rnd < 0.5;
        if (c) { const bright = (c[0] + c[1] + c[2]) / 3, exg = (2 * c[1] - c[0] - c[2]) / (c[0] + c[1] + c[2] + 1); conifer = bright < 78 || (bright < 100 && exg < 0.08); }
        const crown = Math.min(7, Math.max(1.0, (conifer ? 0.16 : 0.24) * h + 0.4));
        trees.push({ x: (i - (g.nx - 1) / 2) * g.cell, z: (j - (g.ny - 1) / 2) * g.cell, h, r: crown, conifer, v: rnd });
      }
    } else if (img) {
      source = 'imagery';                                           // no lidar surface: stricter imagery detection
      const score = new Float32Array(N), mask = new Uint8Array(N);
      // leaf colour: greener than red and blue together, well over blue, neither dark shade nor bright (dull leaf-off canopy still counts); shadows in
      // city imagery are dark teal and pass a plain greenness test, so they are cut by the brightness floor and the patch test
      const leaf = new Uint8Array(N);
      for (let k = 0; k < N; k++) {
        if (block[k] || Number.isNaN(g.z[k])) continue;
        const c = rgb(k); if (!c) continue;
        const bright = (c[0] + c[1] + c[2]) / 3;
        if (bright >= 32 && bright < 130 && c[1] - c[2] >= 8 && (2 * c[1] - c[0] - c[2]) / (3 * bright + 1) > 0.05) leaf[k] = 1;
      }
      // a crown is a patch: most cells within about 2 m are leaf too (roof edges and speckle are not)
      const pr = Math.max(1, Math.round(2 / g.cell));
      for (let j = pr; j < g.ny - pr; j++) for (let i = pr; i < g.nx - pr; i++) {
        const k = j * g.nx + i; if (!leaf[k]) continue;
        let n = 0, t = 0; for (let b = -pr; b <= pr; b++) for (let a = -pr; a <= pr; a++) { t++; n += leaf[k + b * g.nx + a]; }
        if (n < 0.6 * t) continue;
        const c = rgb(k), sum = c[0] + c[1] + c[2] + 1, bright = sum / 3, exg = (2 * c[1] - c[0] - c[2]) / sum;
        mask[k] = 1; score[k] = (n / t) * exg * (150 - bright);
      }
      const rad = Math.max(1, Math.round(3 / g.cell));
      for (let j = rad; j < g.ny - rad; j++) for (let i = rad; i < g.nx - rad; i++) {
        const k = j * g.nx + i; if (!mask[k]) continue; let best = true;
        for (let b = -rad; b <= rad && best; b++) for (let a = -rad; a <= rad; a++) { if (!a && !b) continue; if (score[k + b * g.nx + a] > score[k]) { best = false; break; } }
        if (best) { const rnd = hash(k), h = 9 + rnd * 9; trees.push({ x: (i - (g.nx - 1) / 2) * g.cell, z: (j - (g.ny - 1) / 2) * g.cell, h, r: 0.2 * h, conifer: rnd < 0.5, v: rnd }); }
      }
    }
    // Prefer mapped trunks over canopy peaks. Clear only nearby synthetic trees.
    const mapped=[], occupied=new Set();
    for(const [x,z,species,diameter] of M.ctx.buildings?.streetTrees||[]) {
      const i=Math.floor(x/g.cell+g.nx/2),j=Math.floor(z/g.cell+g.ny/2);
      if(i<0||j<0||i>=g.nx||j>=g.ny) continue;
      const k=i+j*g.nx;
      if(block[k]===1||!Number.isFinite(g.z[k])||occupied.has(k)) continue;
      const peak=g.dsm?.[k]-g.z[k];
      const h=peak>2&&peak<35?peak:Math.min(22,4+(diameter||18)*.27);
      const conifer=/spruce|pine|fir|cedar|larch/i.test(species||'');
      const r=Math.min(6,h*(conifer?.17:.28));
      mapped.push({x,z,h,r,conifer,v:hash(k)});
      occupied.add(k);
      const margin=Math.ceil(Math.max(3,r)/g.cell);
      for(let a=Math.max(0,i-margin);a<=Math.min(g.nx-1,i+margin);a++)
        for(let b=Math.max(0,j-margin);b<=Math.min(g.ny-1,j+margin);b++) if(!block[b*g.nx+a]) block[b*g.nx+a]=2;
    }
    if(mapped.length) {
      let n=0;
      for(const t of trees) if(block[Math.floor(t.z/g.cell+g.ny/2)*g.nx+Math.floor(t.x/g.cell+g.nx/2)]!==2) trees[n++]=t;
      trees.length=n;
      trees.push(...mapped);
      $('info3d').innerHTML+='<br>'+mapped.length+' city tree locations · sizes estimated';
    }
    const MAX = 120000; const keep = trees.length > MAX ? trees.filter((_, i) => i % Math.ceil(trees.length / MAX) === 0) : trees;
    // two shapes: conifer cone, leafy crown
    const cone = new THREE.ConeGeometry(1, 1, 7); cone.translate(0, 0.5, 0);
    const blob = new THREE.IcosahedronGeometry(1, 1); blob.translate(0, 1, 0);
    const sets = [];
    for (const conifer of [true, false]) {
      const list = keep.filter(t => t.conifer === conifer); if (!list.length) continue;
      const inst = new THREE.InstancedMesh(conifer ? cone : blob, treeMat, list.length);
      inst.castShadow = inst.receiveShadow = true;
      colourTrees({ inst, list, conifer });
      things.add(inst); sets.push({ inst, list, conifer });
    }
    if (keep.length) {                                              // trunks: crowns sit on the ground, not above it
      const cyl = new THREE.CylinderGeometry(0.7, 1, 1, 5); cyl.translate(0, 0.5, 0);
      const inst = new THREE.InstancedMesh(cyl, trunkMat, keep.length); inst.castShadow = true; inst.receiveShadow = false;
      things.add(inst); sets.push({ inst, list: keep, trunk: true });
    }
    M.treeSets = sets; M.trees = sets[0]?.inst || true; placeThings();
    for (const st of sets) st.inst.visible = layers.trees;
    M.treesLoading = false; status(null);
    const nCon = keep.filter(t => t.conifer).length;
    $('info3d').innerHTML += `<br>${fmt(keep.length)} trees from ${source === 'lidar' ? `lidar canopy (${M.surfaceCell} m surface)` : 'imagery'} (${fmt(nCon)} conifer, ${fmt(keep.length - nCon)} leafy)`;
    dirty = true;
  }

  // ---------- bridges: decks and piers for OpenStreetMap road and rail bridges ----------
  // Lidar ground models remove bridges, so roads would dip into the river. Pieces cut at tile edges are joined first.
  // Deck height: the lidar surface where it shows the deck (raised 1.5–60 m, median-filtered and smoothed), otherwise
  // a straight line between the ground at the two ends; never less than 1 m above the ground under it.
  // Built inside the terrain group, so it follows the vertical exaggeration.
  const bridgeMat = new THREE.MeshStandardMaterial({ color: 0xc9ced1, roughness: 0.8 }), railBridgeMat = new THREE.MeshStandardMaterial({ color: 0x8c949a, roughness: 0.7, metalness: 0.2, side:THREE.DoubleSide });
  const skyGlassMat=new THREE.MeshStandardMaterial({color:0x588796,roughness:.2,transparent:true,opacity:.74,side:THREE.DoubleSide});
  function bridgeDetailVisibility(){
    if(M.transit) M.transit.visible=!compareOn && isReal() && layers.rails;
    for(const obj of [M.skyGlass,M.railings,M.suspension,M.walter]) if(obj) obj.visible=!compareOn && isReal() && layers.roads;
  }
  function makeBridges() {
    const L = M.ctx?.lines; if (!L?.lb) return;
    const g = M.g, segs = [];
    M.transit=lrtDetails(M.ctx.buildings?.transit,groundAt);
    if(M.transit) {
      group.add(M.transit);
      $('info3d').innerHTML+='<br>Edmonton LRT · mapped platforms and tracks · estimated overhead wires';
    }
    const project=(lon,lat)=>{
      const [e,n]=TC.toUTM(g.zone,lon,lat);
      return V3(e-g.x0-g.nx*g.cell/2,0,g.y0-g.ny*g.cell/2-n);
    };
    const ends=g.zone===12 && Math.abs(g.frame.lon+113.5017)<.05 && Math.abs(g.frame.lat-53.5284)<.04
      ? [[-113.5022812,53.5272642],[-113.5011394,53.5295048]].map(p=>{const a=project(...p);return [a.x,a.z];}) : null;
    const golden=goldenFrame(g,project,groundAt);
    if(golden?.obj.children.length) {
      M.suspension=golden.obj; group.add(M.suspension);
      $('info3d').innerHTML+='<br>Golden Gate Bridge · estimated deck profile, towers and cables';
    }
    for (let i = 0; i < L.lk.length; i++) if (L.lb[i] === 1) {
      const pts = []; for (let q = L.ls[i]; q < L.ls[i + 1]; q++) pts.push([L.lp[2 * q], L.lp[2 * q + 1]]);
      const {path,level}=L.lprops?.[i] || {};
      segs.push({ pts, w: L.lw[i], rail: L.lk[i] === 4, path, level });
    }
    // join pieces that meet end to end (tile edges)
    const close = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 1.5;
    for (let merged = true; merged;) {
      merged = false;
      for (let a = 0; a < segs.length && !merged; a++) for (let b = 0; b < segs.length && !merged; b++) {
        if (a === b || segs[a].rail !== segs[b].rail || segs[a].path!==segs[b].path || segs[a].level!==segs[b].level || segs[a].w!==segs[b].w) continue;
        const A = segs[a].pts, B = segs[b].pts;
        if (close(A[A.length - 1], B[0])) { segs[a].pts = A.concat(B.slice(1)); segs.splice(b, 1); merged = true; }
        else if (close(A[A.length - 1], B[B.length - 1])) { segs[a].pts = A.concat(B.slice(0, -1).reverse()); segs.splice(b, 1); merged = true; }
      }
    }
    const dsmAt = (x, z) => { if (!g.dsm) return NaN; const i = Math.round(x / g.cell + (g.nx - 1) / 2), j = Math.round(z / g.cell + (g.ny - 1) / 2); return i < 0 || j < 0 || i >= g.nx || j >= g.ny ? NaN : g.dsm[j * g.nx + i] - g.zmin; };
    let walkways=0;
    const out = { glass:{pos:[],idx:[]}, trim:{ pos:[], idx:[] }, road: { pos: [], idx: [] }, rail: { pos: [], idx: [] } }; let count = 0;
    M.railDecks = [];                                               // deck profiles, for the track on rail bridges
    for (const sg of segs) {
      const link=sg.path && skywalk(M.ctx.buildings,sg.pts,sg.level);
      if(link) {sg.pts[0]=link.start; sg.pts[sg.pts.length-1]=link.end;}
      // resample every 2 m, on the model only
      const P = [];
      for (let k = 0; k < sg.pts.length - 1; k++) {
        const [ax, az] = sg.pts[k], [bx, bz] = sg.pts[k + 1], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 2));
        for (let q = 0; q < n; q++) P.push([ax + (bx - ax) * q / n, az + (bz - az) * q / n]);
      }
      P.push(sg.pts[sg.pts.length - 1]);
      const first=P.findIndex(([x,z])=>Number.isFinite(groundAt(x,z)));
      if(first<0) continue;
      const on=[];
      for(let i=first;i<P.length && Number.isFinite(groundAt(...P[i]));i++) on.push(P[i]);
      if(on.length<4) continue;
      const gnd = on.map(([x, z]) => groundAt(x, z)), n = on.length;
      // deck from the lidar surface where it is raised, else from the ends
      let h = on.map(([x, z], k) => { const d = dsmAt(x, z) - gnd[k]; return d > 1.5 && d < 60 ? dsmAt(x, z) : NaN; });
      const med = h.map((_, k) => { const w = h.slice(Math.max(0, k - 3), k + 4).filter(v => v === v).sort((a, b) => a - b); return w.length >= 3 ? w[w.length >> 1] : NaN; });
      const anchors = [[0, gnd[0] + 0.3], ...med.map((v, k) => [k, v]).filter(([, v]) => v === v), [n - 1, gnd[n - 1] + 0.3]];
      h = gnd.map((_, k) => { let a = anchors[0], b = anchors[anchors.length - 1]; for (const an of anchors) { if (an[0] <= k) a = an; if (an[0] >= k) { b = an; break; } } return b[0] === a[0] ? a[1] : a[1] + (b[1] - a[1]) * (k - a[0]) / (b[0] - a[0]); });
      h = h.map((_, k) => { const w = h.slice(Math.max(0, k - 3), k + 4); return w.reduce((s, v) => s + v, 0) / w.length; });
      h = h.map((v, k) => Math.max(v, gnd[k] + 1));
      const arch=!sg.rail && !sg.path && !M.walter && walterdale(on,h,ends);
      if(arch) {
        M.walter=arch; group.add(arch);
        $('info3d').innerHTML+='<br>Walterdale Bridge · illustrative arches on mapped road';
      }
      const suspension=arch || (golden && on.some(p=>golden.contains(...p)));
      if(suspension && golden) h=h.map((y,i)=>golden.contains(...on[i]) && !Number.isFinite(med[i])?golden.height(...on[i],y):y);
      const enclosed=link && !suspension && gnd.every(v=>link.deck-v>2.5);
      if(enclosed) {
        // A raised measured deck takes precedence over an estimated storey.
        const samples=med.slice(Math.floor(n*.25),Math.ceil(n*.75)).filter(Number.isFinite).sort((a,b)=>a-b);
        const level=samples[Math.floor(samples.length/2)];
        if(samples.length<3) h.fill(link.deck);
        else if(level<=link.ceiling && gnd.every(v=>level-v>2.5)) h.fill(level);
        walkways++;
      }
      if (sg.rail) M.railDecks.push({ pts: on, h: h.slice() });
      // deck: a ribbon with sides, 1 m deep; piers every 30 m where the deck is 4 m or more up
      const o = sg.rail ? out.rail : out.road, hw = Math.max(2, sg.w / 2 + (sg.rail ? 0.5 : 1)), T = 1;
      const quad = (a, b, c, d) => { const q = o.pos.length / 3; o.pos.push(...a, ...b, ...c, ...d); o.idx.push(q, q + 1, q + 2, q, q + 2, q + 3); };
      const box = (x, z, y0, y1, r) => { const c = [[-r, -r], [r, -r], [r, r], [-r, r]]; for (let e = 0; e < 4; e++) { const [a1, b1] = c[e], [a2, b2] = c[(e + 1) % 4]; quad([x + a1, y0, z + b1], [x + a2, y0, z + b2], [x + a2, y1, z + b2], [x + a1, y1, z + b1]); } };
      let run = 0;
      for (let k = 0; k < n - 1; k++) {
        const [x0, z0] = on[k], [x1, z1] = on[k + 1], L2 = Math.hypot(x1 - x0, z1 - z0) || 1, px = -(z1 - z0) / L2 * hw, pz = (x1 - x0) / L2 * hw;
        const a = [x0 + px, h[k], z0 + pz], b = [x1 + px, h[k + 1], z1 + pz], c = [x1 - px, h[k + 1], z1 - pz], d = [x0 - px, h[k], z0 - pz];
        quad(d, c, b, a);                                             // deck top
        quad([a[0], a[1] - T, a[2]], [b[0], b[1] - T, b[2]], [c[0], c[1] - T, c[2]], [d[0], d[1] - T, d[2]]);   // underside
        quad([a[0], a[1] - T, a[2]], a, b, [b[0], b[1] - T, b[2]]); quad(c, d, [d[0], d[1] - T, d[2]], [c[0], c[1] - T, c[2]]);   // sides
        if(!sg.rail) {
          const panel=(buf,points)=>{
            const q=buf.pos.length/3;
            for(const p of points) buf.pos.push(...p);
            buf.idx.push(q,q+1,q+2,q,q+2,q+3);
          };
          const lift=(p,dy)=>[p[0],p[1]+dy,p[2]];
          if(enclosed) panel(out.trim,[a,b,c,d].map(p=>lift(p,2.8)));
          for (const [u,v] of [[a,b],[c,d]]) {
            if(enclosed) {
              panel(out.glass,[lift(u,.86),lift(v,.86),lift(v,2.8),lift(u,2.8)]);
              if(k%2===0) {
                const edge=u.map((value,j)=>value+.07*(v[j]-value));
                panel(out.trim,[u,edge,lift(edge,2.82),lift(u,2.82)]);
              }
            }
            if(!suspension) panel(out.trim,[lift(u,-.85),lift(v,-.85),lift(v,-1.42),lift(u,-1.42)]);
            const q=out.trim.pos.length/3;
            out.trim.pos.push(...u,...v,v[0],v[1]+.86,v[2],u[0],u[1]+.86,u[2]);
            out.trim.idx.push(q,q+1,q+2,q,q+2,q+3);
          }
          if (!enclosed && !suspension && (k===0 || k===n-2)) {
            const j=k===0 ? 0 : n-1;
            box(...on[j],gnd[j]-.5,h[j]-.2,hw*.85);
          }
        }
        run += L2;
        if (!enclosed && !suspension && run >= 30 && h[k] - gnd[k] >= 4) { run = 0; box(x0, z0, gnd[k] - 0.5, h[k] - T, 0.8); }
      }
      count++;
    }
    const mk = (o, mat) => { if (!o.pos.length) return null; const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(o.pos, 3)); geo.setIndex(o.idx); geo.computeVertexNormals();
      const m = new THREE.Mesh(geo, mat); m.castShadow = m.receiveShadow = true; m.visible = layers.roads; group.add(m); return m; };
    M.skyGlass=mk(out.glass,skyGlassMat);
    M.railings = mk(out.trim, railBridgeMat);
    M.railBridge=mk(out.rail,railBridgeMat);
    M.bridges=[M.skyGlass,M.railings,mk(out.road,bridgeMat),M.railBridge].filter(Boolean);
    syncTransport();
    if(walkways) $('info3d').innerHTML+=`<br>${walkways} possible building links · estimated deck levels`;
    if (count) $('info3d').innerHTML += `<br>${count} bridge${count > 1 ? 's' : ''} (OpenStreetMap${g.dsm ? ', decks from lidar surface' : ''})`;
    dirty = true;
  }

  // ---------- pipelines: draped on the ground (or at depth of cover, seen through the ground), coloured by substance ----------
  // Click one for its licence, operator, substance, size and status, a ground profile along it with crossings, and
  // chainage every 100 m from where it enters the model. Crossings with roads and streams are marked on the ground.
  const pipeMat = new LineMaterial({ vertexColors: true, linewidth: 3, worldUnits: false, depthTest: true });
  const selMat = new LineMaterial({ color: 0xffd24a, linewidth: 6, worldUnits: false, depthTest: false });
  const COVER = 1.2;                                                // depth of cover, metres (AER minimum is 0.6–1.2 m)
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
    $('info3d').innerHTML = $('info3d').innerHTML.split('<br>').filter(line => !line.includes('pipelines (click')).join('<br>');
    $('xrayBtn').classList.toggle('hidden',!M.rails?.some(o=>o.material===tunnelMat));
    if (xray) setXray(false);
    disposePipes();
    const L = M.ctx?.lines; if (!L?.lk) return;
    const xz = [], col = [], segKey = [], groups = new Map(), c = new THREE.Color();
    for (let i = 0; i < L.lk.length; i++) {
      if (L.lk[i] !== 6 || !matchesPipe(L.lprops?.[i])) continue;
      const pr = L.lprops?.[i] || null, key = pipeKey(pr), live = !pr?.st || /operat/i.test(pr.st);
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
    if (groups.size) $('info3d').innerHTML += `<br>${fmt(groups.size)} pipelines (click one for details)${cross.length ? `; crossings: ${nr} road, ${ns} stream` : ''}`;
    $('xrayBtn').classList.remove('hidden');
    placeThings();
  }
  // Pipelines at depth of cover with the ground made see-through, or draped on the ground.
  function setXray(on) {
    xray = on; $('xrayBtn').classList.toggle('on', on);
    for (const m of [...Object.values(mats), ...Object.values(mats30), wallMat]) { m.transparent = on; m.opacity = on ? 0.38 : 1; m.depthWrite = !on; m.needsUpdate = true; }
    tunnelMat.depthTest=tunnelRailMat.depthTest=isReal() && !on;
    if (on) status('Estimated depths · '+(M.pipes?COVER+' m pipe cover · ':'')+'schematic underground view',3500);
    placeThings();
  }
  const pipeY = (gnd) => (gnd === gnd ? gnd : 0) * ex + (xray ? -COVER : 0.4);

  // ---------- selected pipeline: highlight, chainage, info card with a ground profile ----------
  function disposeSel() {
    if (!M?.sel) return; things.remove(M.sel.line); M.sel.line.geometry.dispose(); M.sel.labels.forEach(l => { l.element.remove(); things.remove(l); });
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
    // chainage every 100 m from where it enters the model
    const labels = []; let s = 0, next = 100;
    for (let k = 0; k < poly.length - 1; k++) {
      const d = Math.hypot(poly[k + 1][0] - poly[k][0], poly[k + 1][1] - poly[k][1]);
      while (s + d >= next && labels.length < 60) { const t = (next - s) / d, x = poly[k][0] + (poly[k + 1][0] - poly[k][0]) * t, z = poly[k][1] + (poly[k + 1][1] - poly[k][1]) * t;
        const el = document.createElement('div'); el.className = 'lbl kp'; el.textContent = `${(next / 1000).toFixed(1)} km`;
        const o = new CSS2DObject(el); o.userData = { x, z }; things.add(o); labels.push(o); next += 100; }
      s += d;
    }
    M.sel = { key, line, xz: new Float32Array(xz), labels, poly, length: s };
    placeThings();
    showPipeInfo(gr.props, poly, crossingsOf(poly, L, key), s);
  }
  const esc = v => String(v ?? '').replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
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
    const marks = cross.map(c => `<g><line x1="${X(c.s)}" x2="${X(c.s)}" y1="10" y2="${H - 16}" stroke="${ck[c.kind][0]}" stroke-dasharray="2 2"/><text x="${X(c.s)}" y="9" text-anchor="middle" font-size="8" fill="${ck[c.kind][0]}">${ck[c.kind][1]}</text><title>${c.kind === 'pipe' ? 'Pipeline ' + esc(c.name) : c.kind} at ${(c.s / 1000).toFixed(2)} km</title></g>`).join('');
    const row = (k, v) => v === undefined || v === null || v === '' ? '' : `<div class="row"><span class="k">${k}</span><b>${esc(v)}</b></div>`;
    const nc = k => cross.filter(c => c.kind === k).length;
    box.innerHTML = `<button class="xbtn" id="pipeClose" type="button" aria-label="Close">✕</button>
      <h3>Licence ${esc(p?.lic)} · line ${esc(p?.line)}</h3><p class="sub">${esc(p?.co || 'Operator not listed')}</p>
      ${row('Substance', p?.sub)}${row('Status', p?.st)}${row('Outside diameter', p?.od ? `${p.od} mm` : '')}${row('Material', p?.mat)}${row('MAOP', p?.maop ? `${fmt(p.maop)} kPa` : '')}${row('H₂S', p?.h2s ? `${p.h2s} mol/kmol` : '')}${row('From – to', p?.from && p?.to ? `${p.from} – ${p.to}` : '')}${row('Licensed length', p?.len ? `${p.len} km` : '')}
      <h4>Profile in this model · ${(len / 1000).toFixed(2)} km</h4>
      <svg viewBox="0 0 ${W} ${H}" class="prof"><path d="${path}" fill="none" stroke="#56636a" stroke-width="1.5"/><path d="${pipe}" fill="none" stroke="${'#' + subColor(p).toString(16).padStart(6, '0')}" stroke-width="2" stroke-dasharray="5 3"/>${marks}
        <text x="${P}" y="${H - 3}" font-size="9" fill="#56636a">0</text><text x="${W - 6}" y="${H - 3}" font-size="9" fill="#56636a" text-anchor="end">${(len / 1000).toFixed(2)} km</text>
        <text x="2" y="${Y(z1) + 8}" font-size="9" fill="#56636a">${z1.toFixed(0)}</text><text x="2" y="${Y(z0)}" font-size="9" fill="#56636a">${z0.toFixed(0)}</text></svg>
      <p class="sub">Ground (grey) and pipe at ${COVER} m cover (dashed). Crossings: ${nc('road')} road, ${nc('stream')} stream, ${nc('pipe')} pipeline. Chainage is from where the line enters this model; the line runs on outside it.</p>`;
    box.classList.remove('hidden');
    $('pipeClose').onclick = disposeSel;
  }
  // click (not drag) on a pipeline
  const ray = new THREE.Raycaster(); ray.params.Line2 = { threshold: 8 };
  const card=$('featureCard'), identify=$('identifyBtn');
  $('closeFeature').onclick=()=>card.hidden=true;
  identify.onclick=()=>{
    const on=identify.classList.toggle('on');
    identify.setAttribute('aria-pressed',String(on));
    renderer.domElement.style.cursor=on?'crosshair':'';
    card.hidden=true;
    if(on) status('Tap a building, road, railway or watercourse',3000);
  };
  function describe(point,title,detail) {
    if(M.sel) disposeSel();
    const g=M.g;
    const [lon,lat]=TC.fromUTM(g.zone,g.x0+g.nx*g.cell/2+point.x,g.y0-g.ny*g.cell/2-point.z);
    card.querySelector('strong').textContent=title;
    card.querySelector('div').textContent=[detail,lat.toFixed(5)+', '+lon.toFixed(5)].filter(Boolean).join(' · ');
    card.hidden=false;
  }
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
  function pickBuilding() {
    if(!layers.buildings) return;
    const targets=[M.bld,...M.structs||[],...M.details||[]].filter(o=>o?.visible);
    const hit=ray.intersectObjects(targets,true).find(h=>!compareOn || planeL.distanceToPoint(h.point)>=0);
    if(!hit) return;
    if(hit.object===M.bld) {
      const B=M.ctx.buildings,i=M.bldWho[hit.face.a],info=B.info?.[i];
      const kind=String(info?.kind || 'Structure').replaceAll('_',' ');
      return [hit.point,info?.name || 'Unnamed '+kind.toLowerCase(),
        [info?.name && kind,info?.address && 'Parcel · '+info.address,fmt(info?.height || B.height[i],1)+' m ('+(info?.basis || 'lidar')+')',info?.source || 'Lidar',info?.nameSource && 'Name · '+info.nameSource,isReal() && B.meshes?.[i]?.roof && 'Illustrative roof · Edmonton 2025 lidar'].filter(Boolean).join(' · ')];
    }
    let root=hit.object;
    while(root.parent && !targets.includes(root)) root=root.parent;
    const st=root.userData;
    return [hit.point,st.name || KIND_NAME[st.kind] || 'Structure',
      [st.h && fmt(st.h,1)+' m ('+st.from+')',st.profile||st.key||st.wheelKey?'Illustrative landmark':st.src].filter(Boolean).join(' · ')];
  }
  let downAt = null;
  renderer.domElement.addEventListener('pointerdown',e=>{downAt=e.isPrimary && !e.button?[e.clientX,e.clientY]:null;});
  renderer.domElement.addEventListener('pointerup', e => {
    if (!downAt || Math.hypot(e.clientX-downAt[0],e.clientY-downAt[1])>5 || !M?.ctx) return;
    downAt=null;
    const r=renderer.domElement.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2((e.clientX-r.left)/r.width*2-1,-(e.clientY-r.top)/r.height*2+1),cam);
    ray.camera=cam;
    card.hidden=true;
    if(identify.classList.contains('on') && M.power?.marks?.visible) {
      const mark=ray.intersectObject(M.power.marks)[0];
      if(mark) {
        const c=M.power.cross[mark.instanceId];
        return describe(mark.point,c.name || 'Watercourse',[c.line.name || 'Power line',c.line.v && c.line.v/1000+' kV','Overhead crossing'].filter(Boolean).join(' · '));
      }
    }
    if(M.rides?.models) {
      const models=M.rides.models.children.filter(o=>o.visible);
      const hit=ray.intersectObjects(models,true)[0];
      if(hit) {
        const st=hit.object.parent.userData;
        return describe(hit.point,st.name,'Illustrative 3D track · Height and banking estimated · OSM way '+st.id);
      }
    }
    if(M.rides?.ink.visible) {
      const hit=ray.intersectObject(M.rides.ink)[0];
      const owner=M.rides.owners[hit?.faceIndex];
      if(owner) {
        const {route,part}=owner;
        const type=part.tunnel?'Tunnel':'Track';
        return describe(hit.pointOnLine || hit.point,route.name,
          `${type} · ${fmt(route.distance)} m of mapped route in frame · Height unknown · OSM way ${part.id}`);
      }
    }
    const building=pickBuilding();
    if(building) return describe(...building);
    const pipe=M.pipes?.line.visible && ray.intersectObject(M.pipes.line)[0];
    if(pipe && pipe.faceIndex!=null) return selectPipe(M.pipes.segKey[pipe.faceIndex]);
    if(M.sel) disposeSel();
    if(!identify.classList.contains('on')) return;
    const hit=ray.intersectObject(M.mesh)[0];
    if(!hit || (compareOn && planeL.distanceToPoint(hit.point)<0)) return;
    const {x,z}=hit.point;
    const feature=groundFeature(M.ctx.lines,x,z,isReal() && !xray?{...layers,tunnels:false}:layers);
    describe(hit.point,...(feature || ['Terrain',fmt(groundAt(x,z)+M.g.zmin,1)+' m elevation']));
  });

  // Imagery colour at a model point (nearest grid vertex), or null before the imagery is in.
  function imgAt(x, z) {
    const g = M.g, img = M.imageryData, uv1 = M.uv1; if (!img || !uv1) return null;
    const i = Math.round(x / g.cell + (g.nx - 1) / 2), j = Math.round(z / g.cell + (g.ny - 1) / 2);
    if (i < 0 || j < 0 || i >= g.nx || j >= g.ny) return null;
    const k = j * g.nx + i, px = Math.min(img.width - 1, Math.max(0, Math.floor(uv1[2 * k] * img.width))), py = Math.min(img.height - 1, Math.max(0, Math.floor((1 - uv1[2 * k + 1]) * img.height)));
    const o = (py * img.width + px) * 4; return [img.data[o], img.data[o + 1], img.data[o + 2]];
  }
  const exg = c => (2 * c[1] - c[0] - c[2]) / (c[0] + c[1] + c[2] + 1);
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
    if (M.bld) { things.remove(M.bld); M.bld.geometry.dispose(); M.bld = null; makeBuildings(); }
    $('info3d').innerHTML = $('info3d').innerHTML.replace(/(\d[\d,]*) found in lidar/, m => `${m}, ${fmt(hide.size)} on canopy hidden`);
  }

  // Put buildings and trees on the exaggerated ground; their own heights stay true.
  // Height of a crown's lowest point: conifers branch almost to the ground; leafy trees and shrubs a little higher.
  const crownBase = t => t.conifer ? t.h * 0.06 : t.h < 6 ? t.h * 0.12 : t.h * 0.25;
  const tmpM = new THREE.Matrix4(), tmpQ = new THREE.Quaternion(), tmpS = new THREE.Vector3(), tmpP = new THREE.Vector3();
  function placeThings() {
    if(M?.rides && M.rides.scale!==ex) rideVisibility();
    if (!M) return;
    if (M.bld) {
      const p = M.bld.geometry.attributes.position;
      for (let i = 0; i < p.count; i++) p.array[3 * i + 1] = M.bldBase[i] * ex + M.bldTop[i];
      p.needsUpdate = true; M.bld.geometry.computeVertexNormals(); M.bld.geometry.computeBoundingSphere();
    }
    for (const o of M.structs || []) { const gnd = groundAt(o.userData.x, o.userData.z); o.position.set(o.userData.x, (gnd === gnd ? gnd : 0) * ex, o.userData.z); }
    placePower();
    if (M.pipes) {                                                  // pipelines 0.4 m above the ground, or at depth of cover in x-ray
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
      for (const o of M.sel.labels) { const gnd = groundAt(o.userData.x, o.userData.z); o.position.set(o.userData.x, (gnd === gnd ? gnd : 0) * ex + 4, o.userData.z); }
    }
    for (const st of M.treeSets || []) {
      st.list.forEach((t, n) => {
        const gnd = groundAt(t.x, t.z), y0 = (gnd === gnd ? gnd : 0) * ex;
        const cb = crownBase(t);
        if (st.trunk) { const w = Math.max(0.12, 0.022 * t.h); tmpP.set(t.x, y0 - 0.6, t.z); tmpS.set(w, cb + 0.9, w); }   // from below the ground into the crown
        else if (st.conifer) { tmpP.set(t.x, y0 + cb, t.z); tmpS.set(t.r, t.h - cb, t.r); }                              // cone from near the ground to the top
        else { tmpP.set(t.x, y0 + cb, t.z); tmpS.set(t.r, (t.h - cb) / 2, t.r); }                                       // crown from its base to the top
        tmpM.compose(tmpP, tmpQ, tmpS); st.inst.setMatrixAt(n, tmpM);
      });
      st.inst.instanceMatrix.needsUpdate = true; st.inst.computeBoundingSphere();
    }
    dirty = true;
  }

  // ---------- imagery: Esri tiles (Web Mercator) mapped with a second set of texture coordinates ----------
  async function loadImagery() {
    if (!M) return; if (M.imagery) return M.imagery;
    const g = M.g;
    const corners = TC.gridCorners(g), lons = corners.map(c => c[0]), lats = corners.map(c => c[1]);
    const lat = (Math.min(...lats) + Math.max(...lats)) / 2, span = Math.max(M.m.width, M.m.depth);
    const target = Math.max(g.cell * 0.7, span / 4096);
    let z = Math.max(10, Math.min(19, Math.floor(Math.log2(156543.034 * Math.cos(lat * Math.PI / 180) / target))));
    const tx = (lon, z) => (lon + 180) / 360 * 2 ** z;
    const ty = (la, z) => { const s = Math.sin(la * Math.PI / 180); return (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * 2 ** z; };
    let x0, x1, y0, y1;
    for (;;) {
      x0 = Math.floor(tx(Math.min(...lons), z)); x1 = Math.floor(tx(Math.max(...lons), z));
      y0 = Math.floor(ty(Math.max(...lats), z)); y1 = Math.floor(ty(Math.min(...lats), z));
      if ((x1 - x0 + 1) * 256 <= 4096 && (y1 - y0 + 1) * 256 <= 4096) break; z--;
    }
    const cv = document.createElement('canvas'); cv.width = (x1 - x0 + 1) * 256; cv.height = (y1 - y0 + 1) * 256;
    const ctx = cv.getContext('2d', { willReadFrequently: true }); let done = 0; const total = (x1 - x0 + 1) * (y1 - y0 + 1);
    status('Loading imagery…');
    const model = M, saved = M.savedImagery;
    if (saved) { z = saved.meta.z; x0 = saved.meta.x0 / 256; y0 = saved.meta.y0 / 256; cv.width = saved.meta.width; cv.height = saved.meta.height; }
    M.imgMeta = { z, x0: x0 * 256, y0: y0 * 256, width: cv.width, height: cv.height }; M.imgCanvas = cv;
    M.imagery = (async () => {
      const jobs = [];
      if (saved) jobs.push(createImageBitmap(saved.blob).then(b => ctx.drawImage(b, 0, 0)).catch(() => {}));   // saved for field: no download
      else
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) jobs.push(new Promise(res => {
        const im = new Image(); im.crossOrigin = 'anonymous';
        im.onload = () => { ctx.drawImage(im, (x - x0) * 256, (y - y0) * 256); res(); status(`Loading imagery… ${++done} of ${total}`); };
        im.onerror = () => res();
        im.src = `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}`;
      }));
      await Promise.all(jobs);
      if (M !== model) return;
      const uv1 = TC.mercatorUV(g, { z, x0: x0 * 256, y0: y0 * 256, width: cv.width, height: cv.height });
      M.uv1 = uv1;
      M.imageryData = ctx.getImageData(0, 0, cv.width, cv.height);
      M.mesh.geometry.setAttribute('uv1', new THREE.BufferAttribute(uv1, 2));
      if (M.mesh30) M.mesh30.geometry.setAttribute('uv1', new THREE.BufferAttribute(uv1, 2));
      const tex = canvasTex(cv, 1);
      mats.imagery.map = tex; mats.imagery.needsUpdate = true; mats30.imagery.map = tex; mats30.imagery.needsUpdate = true;
      status(null);
      applyLook(); dirty = true;
      hideGreenStructures(); paintRoofs();
    })();
    return M.imagery;
  }

  // ---------- comparison models: the 30 m national model or another lidar survey, on the same grid ----------
  function addCompareModel(key, mesh, hsCanvas, label, z) {
    M.cmpModels ??= {};
    if (M.cmpModels[key]) return;
    const m = new THREE.Mesh(terrainGeo(mesh), mats30.model); m.castShadow = m.receiveShadow = true; m.visible = false;
    if (M.uv1) m.geometry.setAttribute('uv1', new THREE.BufferAttribute(M.uv1, 2));
    group.add(m); M.cmpModels[key] = { mesh: m, hsCanvas, label, z };
  }
  function compareWith(key, { open = true } = {}) {
    const c = M?.cmpModels?.[key]; if (!c) return false;
    if (M.mesh30 && M.mesh30 !== c.mesh) M.mesh30.visible = false;
    M.mesh30 = c.mesh; M.hs30Canvas = c.hsCanvas; M.cmpLabel = c.label; M.cmpZ = c.z; M.cmpKey = key;
    $('cmpBtn').disabled = false; document.querySelector('[data-look="change"]').disabled = !c.z;
    composeTextures(); applyLook();
    if (open) setCompare(true); else applyClipping();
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
    const c = cv.getContext('2d'); c.drawImage(M.hsCanvas, 0, 0, g.nx, g.ny);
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

  function applyLook() {
    if (!M) return;
    let key = look === 'imagery' && !mats.imagery.map ? 'model' : look;
    if (key === 'change' && !M.cmpZ) key = 'hillshade';
    if (key === 'change') { const old = mats.change.map; mats.change.map = canvasTex(changeCanvas()); mats.change.needsUpdate = true; old?.dispose(); $('chgTitle').textContent = `Change against ${M.cmpLabel}`; }
    $('chgPnl').classList.toggle('hidden', key !== 'change');
    if (isReal()) paintSurface();
    // Preserve the schematic underground track in the analytical looks only.
    tunnelMat.depthTest = tunnelRailMat.depthTest = isReal() && !xray;
    if (M.bld) M.bld.material = isReal() ? facadeMat : bldMat;
    bridgeDetailVisibility();
    M.mesh.material = mats[key]; if (M.mesh30) M.mesh30.material = mats30[key === 'change' ? 'hillshade' : isReal() ? 'model' : key];
    M.mesh.castShadow = key !== 'hillshade';
    applyClipping(); dirty = true;
  }
  function setLook(l) {
    const switching = isReal() !== (l === 'realistic');
    if (switching) {
      if (isReal()) realScale=ex; else lastScale=ex;
      ex=l==='realistic' ? realScale : lastScale;
      $('vx').value=ex; $('vxVal').textContent=ex;
      group.scale.y=ex;
    }
    look = l;
    $('realNote').classList.toggle('hidden',!isReal());
    $('lightOptions').classList.toggle('hidden',!isReal());
    if (M && switching) {
      placeSun();
      if (M.ctx?.buildings?.landmark?.includes('glass') || M.ctx?.buildings?.meshes?.some(m=>m?.roof)) {
        if (M.bld) { things.remove(M.bld); M.bld.geometry.dispose(); M.bld=null; }
        makeBuildings();
      }
      placeThings();
    }
    document.querySelectorAll('[data-look]').forEach(b => b.classList.toggle('on', b.dataset.look === l));
    if (!M) return;
    if (l === 'imagery' && !mats.imagery.map) loadImagery();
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
    for (const k of ['model', 'imagery', 'hillshade']) { mats[k].clippingPlanes = on ? [planeL] : null; mats30[k].clippingPlanes = on ? [plane30] : null; }
    mats.realistic.clippingPlanes = on ? [planeL] : null;
    wallMat.clippingPlanes = null;
    if (M.mesh30) M.mesh30.visible = on;
    for (const o of M.structs || []) o.traverse(child=>{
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
    applyClipping();
  }

  function aspect() { const w = el.clientWidth || innerWidth, h = el.clientHeight || innerHeight; return w / Math.max(1, h); }   // el is 0 × 0 while hidden
  function setView(v) {
    view = v;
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
      cam = persp; ctl = ctlP; persp.up.set(0, 1, 0); place(persp, wheel?.key==='eye'?-77:wheel?-52:-28, wheel?24:34, S * 1.95 * Math.max(1, 1.2 / aspect()));
      ctlP.enableRotate = true;
    } else {
      cam = ortho; ctl = ctlO; halfH = S * (v === 'plan' ? 0.62 : 0.72) * Math.max(1, 1.1 / aspect()); ortho.zoom = 1;
      if (v === 'plan') { ortho.up.set(0, 0, -1); place(ortho, 0, 89.999, S * 3); ctlO.enableRotate = false; }
      else { ortho.up.set(0, 1, 0); place(ortho, -45, 35.264, S * 3); ctlO.enableRotate = true; }
    }
    ctl.enabled = true; ctl.target.copy(target); cam.lookAt(target);
    resize(); ctl.update(); dirty = true;
  }

  function resize() {
    const w = el.clientWidth, h = el.clientHeight; if (!w || !h) return;
    renderer.setSize(w, h, false); renderer.domElement.style.width = w + 'px'; renderer.domElement.style.height = h + 'px';
    labelR.setSize(w, h);
    persp.aspect = w / h; persp.updateProjectionMatrix(); pipeMat.resolution.set(w, h); selMat.resolution.set(w, h);
    if(M?.rides) for(const obj of [M.rides.edge,M.rides.ink]) obj.material.resolution.set(w,h);
    ortho.left = -halfH * w / h; ortho.right = halfH * w / h; ortho.top = halfH; ortho.bottom = -halfH; ortho.updateProjectionMatrix();
    dirty = true;
  }
  new ResizeObserver(resize).observe(el);

  const compass = $('compass').querySelector('svg');
  function loop() {
    requestAnimationFrame(loop);
    if (el.classList.contains('hidden')) return;
    const moved = ctl.update();
    if (!moved && !dirty && !cameraDirty) return;
    if (M) updateDetail();
    cameraDirty = false;
    renderer.shadowMap.needsUpdate = dirty;
    renderer.render(scene, cam); labelR.render(scene, cam);
    const az = view === 'plan' ? 0 : ctl.getAzimuthalAngle();
    compass.style.transform = `rotate(${az}rad)`;
    dirty = false;
  }
  requestAnimationFrame(loop);

  function status(msg, ms) {
    const n = $('imgNote'); clearTimeout(status.h);
    if (!msg) { n.classList.add('hidden'); return; }
    n.textContent = msg; n.classList.toggle('hidden', !document.body.classList.contains('mode3d'));
    if (ms) status.h = setTimeout(() => n.classList.add('hidden'), ms);
  }

  function disposeDetails() {
    for (const o of M.details || []) {
      things.remove(o);
      o.traverse(child => { child.geometry?.dispose(); child.material?.dispose(); });
    }
    M.details=null;
    if (M.fittings) {
      things.remove(M.fittings);
      M.fittings.geometry.dispose(); M.fittings.material.dispose(); M.fittings.dispose();
    }
    M.fittings=undefined;
  }
  function updateDetail() {
    const range = cam===persp ? cam.position.distanceTo(ctl.target) : 2*halfH/cam.zoom;
    const near = isReal() && range < (M.near ? 1750 : 1600);
    M.near = near;
    for (const st of M.treeSets || []) {
      st.simple ??= st.inst.geometry;
      const limit = lightweight ? (st.conifer ? 2200 : 700) : (st.conifer ? 16000 : 5000);
      const high = near && st.list.length < limit;
      const geo = high ? st.rich ??= (st.trunk ? branchGeometry() : crownGeometry(st.conifer)) : st.simple;
      if (geo!==st.inst.geometry) { st.inst.geometry=geo; st.inst.computeBoundingSphere(); dirty=true; }
    }
    const B=M.ctx?.buildings;
    if (isReal() && B?.sites && !M.details) {
      M.details=[];
      for (const site of B.sites) {
        const y=groundAt(site.x,site.z);
        if (!Number.isFinite(y)) continue;
        const o=landmarkDetail(site);
        if (!o) continue;
        o.userData={...site,y}; M.details.push(o); things.add(o);
      }
      dirty=true;
    }
    if (near && layers.buildings && B?.base && M.fittings===undefined) {
      M.fittings=fittings(B,M.hideB,inside);
      if (M.fittings) things.add(M.fittings);
    }
    if (M.fittings) {
      const m=M.fittings;
      if (m.userData.scale!==ex) { m.userData.place(ex); m.userData.scale=ex; }
      if (m.visible!==(near && layers.buildings)) dirty=true;
      m.visible=near && layers.buildings;
      m.material.clippingPlanes=compareOn ? [planeL] : null;
      m.castShadow=!compareOn;
    }
    for (const o of M.details || []) {
      const st=o.userData;
      o.visible=isReal() && layers.buildings;
      o.position.set(st.x,st.y*ex,st.z);
      for (const m of o.children) {
        m.material.clippingPlanes=compareOn ? [planeL] : null;
        m.castShadow=!compareOn;
      }
    }
  }
  for (const id of ['azimuth','shadows']) $(id).onchange=placeSun;
  $('daylight').onchange=()=>{
    $('azimuth').value = $('daylight').value==='low' ? '135' : '225';
    placeSun();
  };
  // Controls in the 3D bar.
  document.querySelectorAll('[data-look]').forEach(b => b.onclick = () => setLook(b.dataset.look));
  document.querySelectorAll('[data-view]').forEach(b => b.onclick = () => setView(b.dataset.view));
  let exTimer = 0;
  $('vx').oninput = () => {
    ex = +$('vx').value; $('vxVal').textContent = ex.toFixed(2).replace(/0$/, '').replace(/\.$/, ''); group.scale.y = ex;
    clearTimeout(exTimer); exTimer = setTimeout(placeThings, 60); dirty = true;
  };
  $('gridBtn').onclick = () => { const on = !$('gridBtn').classList.contains('on'); $('gridBtn').classList.toggle('on', on); if (M) M.grid.visible = on; dirty = true; };
  $('resetBtn').onclick = () => setView(view);
  $('cmpBtn').onclick = () => setCompare(!compareOn);
  $('xrayBtn').onclick = () => setXray(!xray);
  $('cmpRange').oninput = () => { split = +$('cmpRange').value; applyClipping(); };
  $('layersBtn').onclick = e => { e.stopPropagation(); card.hidden=true; $('layersPnl').classList.toggle('hidden'); $('layersBtn').setAttribute('aria-expanded',String(!$('layersPnl').classList.contains('hidden'))); $('layersBtn').classList.toggle('on', !$('layersPnl').classList.contains('hidden')); };
  addEventListener('pointerdown', e => { if (!e.target.closest('#layersPnl, #layersBtn')) { $('layersPnl').classList.add('hidden'); $('layersBtn').classList.remove('on'); $('layersBtn').setAttribute('aria-expanded','false'); } });
  document.querySelectorAll('#layersPnl input[data-layer]').forEach(cb => cb.onchange = () => {
    layers[cb.dataset.layer] = cb.checked;
    if (!M) return;
    if (['buildings', 'trees'].includes(cb.dataset.layer) && cb.checked && M.ctx && !M.surfaceAsked && M.g.tiles?.length) { reloadContext(); return; }   // surface was skipped
    if (cb.dataset.layer==='rides') syncRides();
    if (cb.dataset.layer === 'buildings' && M.bld) M.bld.visible = cb.checked;
    if (cb.dataset.layer === 'buildings') for (const o of M.structs || []) o.visible = cb.checked;
    card.hidden=true;
    syncTransport();
    if(M.pipes?.crossMesh) M.pipes.crossMesh.visible=layers.crossings;
    if (M.power && ['power', 'water','crossings'].includes(cb.dataset.layer)) showPower();
    if (cb.dataset.layer === 'trees') { if (M.treeSets) M.treeSets.forEach(st => st.inst.visible = cb.checked); else if (cb.checked) loadTrees(); }
    if (['roads','rails','corridors','water','rows','landuse'].includes(cb.dataset.layer)) composeTextures();
    dirty = true;
  });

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

  async function setFootprints(file) {
    $('footprints').disabled=$('clearFootprints').disabled=true;
    try {
      const n=await work('footprints',null,{file});
      $('clearFootprints').hidden=!n;
      $('fileStatus').textContent=n ? `${fmt(n)} local polygons · filling gaps` : 'Local footprints removed.';
      reloadContext();
    } catch (error) {
      $('fileStatus').textContent=error.message + ' Current data unchanged.';
    } finally {
      $('footprints').value='';
      $('footprints').disabled=$('clearFootprints').disabled=false;
    }
  }
  $('footprints').onchange=()=>{ if ($('footprints').files[0]) setFootprints($('footprints').files[0]); };
  $('clearFootprints').onclick=()=>setFootprints(null);

  function reloadContext() {
    if (!M || M.preview) return;
    disposeDetails();
    M.bld && things.remove(M.bld); M.bld?.geometry.dispose(); M.bld = null; disposePipes(); disposeStructures(); disposePower(); disposeRails(); clearRides(); removeKit(M.transit); removeKit(M.walter); M.transit=M.walter=null; removeKit(M.suspension); M.suspension=null;
    for (const b of M.bridges || []) { group.remove(b); b.geometry.dispose(); } M.bridges = null;
    for (const st of M.treeSets || []) { things.remove(st.inst); (st.simple || st.inst.geometry).dispose(); st.rich?.dispose(); st.inst.dispose(); }
    M.treesLoading=false; M.treeSets = null; M.trees = null; M.ctx = null; M.overlay = null;
    $('info3d').innerHTML = $('info3d').innerHTML.split('<br>').filter(l => !/buildings|roads and streams|trees from|bridge|possible building links|Edmonton rooflines|Power lines:|Structures:|pipelines \(/.test(l)).join('<br>');
    loadContext();
  }
  return { setModel, setExtras, status, reloadContext, addCompareModel, compareWith, get compareKey() { return M?.cmpKey; }, wake: () => { resize(); dirty = true; }, get model() { return M; } };
  })();
}
