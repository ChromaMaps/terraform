import {test} from 'node:test';
import assert from 'node:assert/strict';
import {trackTap} from '../pointer-tap.js';
import {roofColourOf} from '../roof-colour.js';

const down={isPrimary:true,pointerId:1,clientX:3,clientY:4,button:0};
test('tap allows five pixels of drift and consumes the click once',()=>{
  const t=trackTap();
  t.start(down);
  assert.equal(t.end({...down,clientX:6,clientY:8}),true);
  assert.equal(t.end(down),false);
});
test('returning drags, pinch gestures and cancelled touches cannot identify',()=>{
  const t=trackTap();
  for(const action of [()=>t.move({...down,clientX:99}), t.cancel,
    ()=>t.start({...down,pointerId:2,isPrimary:false}), ()=>t.start({...down,button:2})]) {
    t.start(down);
    action();
    assert.equal(t.end(down),false);
  }
});
test('roof sampling ignores trees and preserves neutral imagery',()=>{
  const B={type:[5],starts:[0,4],params:new Float32Array(8),pts:[0,0,10,0,10,10,0,10]};
  assert.equal(roofColourOf(B,0,()=>null),null);
  assert.equal(roofColourOf(B,0,()=>[0,210,0]),null);
  const colour=roofColourOf(B,0,(x)=>x===5?[0,200,0]:[100,100,100]);
  assert.deepEqual(colour,Array(3).fill(Math.pow((100*1.12+8)/255,2.2)));
});

import {daylight,fogDensity,treeTint} from '../lighting.js';
test('shadow bias scales with model size and shadow resolution',()=>{
  const small=daylight('warm',640,2048);
  assert.equal(small.normalBias*2,daylight('warm',1280,2048).normalBias);
  assert.equal(small.normalBias,daylight('warm',1280,4096).normalBias);
  assert.equal(daylight('warm',5000,1024).normalBias,1.5);
  assert.equal(daylight(null,640,2048).normalBias,1.5);
});
test('daylight changes sky and direct light without affecting model lighting',()=>{
  const light=['low','high','warm'].map(p=>daylight(p,1000,2048));
  for(const key of ['sky','sun','angle','haze']) assert.equal(new Set(light.map(l=>l[key])).size,3);
  assert.equal(daylight(null,640,1024).sun,0xfff6ea);
});
test('atmospheric fog scales cleanly by site span and biome trees shift by latitude and elevation',()=>{
  assert.ok(fogDensity(600,false)>0 && fogDensity(2000,false)<fogDensity(600,false));
  assert.ok(fogDensity(10000,true)>fogDensity(10000,false));
  const warmCon=treeTint(true,.5,12,35,100), coldCon=treeTint(true,.5,12,60,1400);
  const warmLeaf=treeTint(false,.5,12,35,100), coldLeaf=treeTint(false,.5,12,60,1400);
  assert.ok(coldCon[0]>warmCon[0] && coldCon[2]<warmCon[2]);
  assert.ok(coldLeaf[0]>warmLeaf[0] && coldLeaf[1]<warmLeaf[1]);
});

import {motionScale} from '../render-budget.js';
test('slow motion scales down once and returns to full resolution at rest',()=>{
  const p={still:1.5,moving:.8};
  assert.equal(motionScale(p,true,1,1.5),.8);
  const reduced=motionScale(p,true,2,.8);
  assert.ok(Math.abs(reduced-.6)<1e-6);
  assert.equal(motionScale(p,true,0,reduced),reduced);
  assert.equal(motionScale(p,false,0,reduced),1.5);
  assert.equal(motionScale({...p,moving:.4},true,5,.4),.4);
});

test('prolonged stalls trim moving pixels without oscillating or reducing still detail',()=>{
  const p={still:2,moving:.8};
  const low=motionScale(p,true,2,.8,2);
  assert.equal(low,.5);
  assert.equal(motionScale(p,true,3,low,0),low);
  assert.equal(motionScale(p,false,0,low,0),2);
});

import {readFileSync} from 'node:fs';
import {paintLayers} from '../terrain-paint.js';
test('paintLayers does not mutate caller show flags when drawing road markings',()=>{
  const ctx={
    getTransform:()=>({a:1}), setLineDash(){}, beginPath(){}, moveTo(){}, lineTo(){},
    closePath(){}, stroke(){}, fill(){}
  };
  const L={lk:[1],lw:[10],lb:[0],ls:[0,2],lp:[0,0,10,0],lprops:[null],rpoly:[],pk:[],rs:[],pp:[]};
  const show=Object.freeze({roads:true,natural:true,roadStyle:'realistic'});
  assert.doesNotThrow(()=>paintLayers(ctx,show,L));
});

test('viewer3d dispose resets xray and stack state and escapes external structure names',()=>{
  const src=readFileSync(new URL('../viewer3d.js',import.meta.url),'utf8');
  const disposeBody=src.slice(src.indexOf('function dispose()'),src.indexOf('function niceStep('));
  assert.match(disposeBody,/if\s*\(utilities\.xray\)\s*utilities\.setXray\(false,\s*\{\s*place:\s*false\s*\}\)/);
  assert.match(disposeBody,/finishStack\(\)/);
  assert.match(disposeBody,/clearTimeout\(exTimer\)/);
  assert.match(src,/map\(s2\s*=>\s*esc\(s2\.name\)\)/);
  assert.match(src,/<small>\$\{esc\(note\)\}<\/small>/);
});

test('viewer-identify clips power crossings and pipelines in compare mode',()=>{
  const src=readFileSync(new URL('../viewer-identify.js',import.meta.url),'utf8');
  assert.match(src,/intersectObject\(M\.power\.marks\)\.find\(h=>!compareOn \|\| planeL\.distanceToPoint\(h\.point\)>=0\)/);
  assert.match(src,/intersectObject\(M\.pipes\.line\)\.find\(h=>!compareOn \|\| planeL\.distanceToPoint\(h\.point\)>=0\)/);
  assert.match(src,/while\(root\.parent && !models\.includes\(root\)\) root=root\.parent;/);
});

test('export-model preserves uv1 and uses realistic aerial imagery when enabled',()=>{
  const src=readFileSync(new URL('../export-model.js',import.meta.url),'utf8');
  assert.match(src,/for\s*\(const attr of \['uv',\s*'uv1'\]\)/);
  assert.match(src,/surface\?\.usePhoto\?\.value\s*\?\s*surface\.aerial\?\.value/);
  assert.match(src,/M\.tanks\?\.visible/);
});

test('section 4 fixes: instanced bounds, batch attribute isolation, realistic disposal, bridge join, and cache guard',()=>{
  const st=readFileSync(new URL('../structures.js',import.meta.url),'utf8');
  const bb=readFileSync(new URL('../building-batches.js',import.meta.url),'utf8');
  const re=readFileSync(new URL('../realistic.js',import.meta.url),'utf8');
  const br=readFileSync(new URL('../bridge-mesh.js',import.meta.url),'utf8');
  const cb=readFileSync(new URL('../canada-buildings.js',import.meta.url),'utf8');
  assert.match(st,/mesh\.computeBoundingSphere\(\)/);
  assert.match(bb,/moving\.attributes=\{\};moving\.dispose\(\)/);
  assert.match(re,/pieces\.forEach\(g => g\.dispose\(\)\)/);
  assert.match(re,/if \(g !== geo\) geo\.dispose\(\)/);
  assert.match(br,/close\(A\[0\], B\[0\]\)/);
  assert.match(cb,/if \(cache\.get\(key\) === p\) cache\.delete\(key\)/);
});

test('viewer3d section 1 fixes: traffic disposal, compare clipping, hazard pick guard, ex cache, and roads sync',()=>{
  const v3=readFileSync(new URL('../viewer3d.js',import.meta.url),'utf8');
  const vh=readFileSync(new URL('../viewer-hazards.js',import.meta.url),'utf8');
  const vi=readFileSync(new URL('../viewer-identify.js',import.meta.url),'utf8');
  const reloadBody=v3.slice(v3.indexOf('function reloadContext()'),v3.indexOf('let ownFiles = []'));
  assert.match(reloadBody,/hazards\.disposeTraffic\(\)/);
  assert.match(v3,/M\.damGrp,\s*M\.seismicGrp,\s*M\.stnGrp,\s*M\.wellGrp,\s*M\.traffic\?\.mesh/);
  assert.match(vh,/if\s*\(!things\.visible\)\s*return null/);
  assert.match(vh,/M\.seismicGrp\?\.userData\.ex\s*!==\s*ex/);
  assert.match(vh,/M\.damGrp\?\.userData\.ex\s*!==\s*ex/);
  assert.match(v3,/cb\.dataset\.layer\s*===\s*'roads'\s*&&\s*hazards\.trafficOn\)\s*hazards\.syncTraffic\(\)/);
  assert.match(vi,/pickHazard\?\.\(ray,\s*\{compareOn,\s*planeL\}\)/);
});

test('menu-bar and click audit fixes: fetchMaps precedence, none-tile guard, early terrain pick, Escape pipeInfo, change back fallback',()=>{
  const mb=readFileSync(new URL('../menu-bar.js',import.meta.url),'utf8');
  const vi=readFileSync(new URL('../viewer-identify.js',import.meta.url),'utf8');
  const ap=readFileSync(new URL('../app.js',import.meta.url),'utf8');
  assert.match(mb,/\(Q\.state\(k\)\s*===\s*'wait'\s*\|\|\s*\(again\s*&&\s*Q\.state\(k\)\s*===\s*'failed'\)\)\s*&&\s*!busy\.has\(k\)/);
  assert.match(mb,/if\s*\(Q\.state\(k\)\s*===\s*'none'\)/);
  assert.match(mb,/back !== 'change' \? back : 'model'/);
  assert.match(mb,/wanted = ''; tapped = ''/);
  assert.match(vi,/if \(!M \|\| M\.preview \|\| current\.sheets\) return;/);
  assert.match(vi,/M\.ctx\?\.lines \? groundFeature/);
  assert.match(ap,/\$?\('pipeInfo'\)\.classList\.add\('hidden'\)/);
});

test('sections 2-6 audit fixes: paint-worker bitmap cleanup, site-map early unhook, ground-maps guards, landing idle RAF',()=>{
  const pw=readFileSync(new URL('../paint-worker.js',import.meta.url),'utf8');
  const v3=readFileSync(new URL('../viewer3d.js',import.meta.url),'utf8');
  const sm=readFileSync(new URL('../site-map.js',import.meta.url),'utf8');
  const gm=readFileSync(new URL('../ground-maps.js',import.meta.url),'utf8');
  const lm=readFileSync(new URL('../landing/maps.js',import.meta.url),'utf8');
  assert.match(pw,/if\s*\(!site\)/);
  assert.match(v3,/s\.bitmap\?\.close\?\.\(\)/);
  assert.match(v3,/data\.bitmap\?\.close\?\.\(\)/);
  assert.match(v3,/clearTimeout\(resting\)/);
  assert.match(sm,/revealGround\(true\);\s*first = false;\s*map\.off\('sourcedata', early\)/);
  assert.match(gm,/if\s*\(!ok\)\s*return null/);
  assert.match(lm,/pic\.close\(\)/);
  assert.match(lm,/if \(dirty\) raf = requestAnimationFrame\(frame\)/);
});

test('rendering speed fixes: animDirty shadow bypass, CSS2D scoped render, M.tall cache, compass guard',()=>{
  const v3=readFileSync(new URL('../viewer3d.js',import.meta.url),'utf8');
  const tr=readFileSync(new URL('../traffic.js',import.meta.url),'utf8');
  assert.match(v3,/animDirty\s*=\s*falling\s*\|\|\s*gliding\s*\|\|\s*spinning\s*\|\|\s*driving/);
  assert.match(v3,/labelR\.render\(stack\.visible\s*\?\s*stack\s*:\s*group,\s*cam\)/);
  assert.match(v3,/function maxArr\(a\)/);
  assert.doesNotMatch(v3,/if\s*\(M\.bld\)\s*\{\s*rise\.base\.value\s*=\s*ex;\s*M\.tall\s*=\s*undefined;\s*\}/);
  assert.match(v3,/Math\.abs\(az\s*-\s*lastAz\)\s*>\s*1e-4/);
  assert.match(tr,/bodyMesh\.castShadow\s*=\s*false/);
});

test('memory & cache fixes: bounded RequestCache COGs, canvas release, mesh30/patchMesh dispose, markCameraDirty',()=>{
  const v3=readFileSync(new URL('../viewer3d.js',import.meta.url),'utf8');
  const fl=readFileSync(new URL('../flood.js',import.meta.url),'utf8');
  const wt=readFileSync(new URL('../wetlands.js',import.meta.url),'utf8');
  const ins=readFileSync(new URL('../insar.js',import.meta.url),'utf8');
  assert.match(fl,/const cogs = new RequestCache\(16\)/);
  assert.match(wt,/const cogs = new RequestCache\(16\)/);
  assert.match(ins,/const cogs = new RequestCache\(16\)/);
  assert.match(v3,/\[M\.mesh, M\.walls, M\.bottom, M\.patchMesh\]/);
  assert.match(v3,/cv\.width = cv\.height = 0/);
  assert.match(v3,/markCameraDirty:\s*\(\)\s*=>\s*\{\s*cameraDirty\s*=\s*true;\s*\}/);
});

test('section 1 terrain & worker fixes: lon wrap, empty circle guard, stale extras/survey abort, border fill30',()=>{
  const tc=readFileSync(new URL('../terrain-core.js',import.meta.url),'utf8');
  const bw=readFileSync(new URL('../build-worker.js',import.meta.url),'utf8');
  assert.match(tc,/lon = \(\(lon \+ 180\) % 360 \+ 360\) % 360 - 180/);
  assert.match(tc,/if \(!Number\.isFinite\(zmin\)\) throw Error/);
  assert.match(tc,/fill30 \? `\$\{fill30\} \+ USGS 10 m` : 'USGS 10 m'/);
  assert.ok((bw.match(/if \(last !== g\) throw new Error\('Replaced by a new build'\)/g) || []).length >= 2);
});

test('section 2 viewer3d & overlay fixes: soil clipping, traffic no-shadow, global wet label, pfLayer pick',()=>{
  const v3=readFileSync(new URL('../viewer3d.js',import.meta.url),'utf8');
  const vo=readFileSync(new URL('../viewer-overlays.js',import.meta.url),'utf8');
  assert.match(v3,/'wf',\s*'soil'\]/);
  assert.match(v3,/if \(child\.isMesh && o !== M\.traffic\?\.mesh\) child\.castShadow=!on/);
  assert.match(vo,/M\.pf\?\.\[pfLayer\]\?\.data/);
  assert.match(vo,/Reading JRC Global Surface Water wetlands \(30 m\)/);
});

test('section 4 export & attribution fixes: M.polyfork included in GLB/STL export and Polyfork CC BY 4.0 credit',()=>{
  const ex=readFileSync(new URL('../export-model.js',import.meta.url),'utf8');
  const ap=readFileSync(new URL('../app.js',import.meta.url),'utf8');
  assert.match(ex,/if \(M\.polyfork\?\.visible\) addMeshClone\(M\.polyfork, bldGroup\)/);
  assert.match(ap,/Polyfork \(CC BY 4\.0\)/);
});

test('provincial geology: OGS Ontario and SGS Saskatchewan vector sources wired with click-identify',()=>{
  const geo=readFileSync(new URL('../geology.js',import.meta.url),'utf8');
  const vo=readFileSync(new URL('../viewer-overlays.js',import.meta.url),'utf8');
  assert.match(geo,/GeologyOntario_Map\/MapServer\/52\/query/);
  assert.match(geo,/GeologyOntario_Map\/MapServer\/57\/query/);
  assert.match(geo,/Million_Scale_Geology\/MapServer\/5\/query/);
  assert.match(geo,/Million_Scale_Geology\/MapServer\/6\/query/);
  assert.match(geo,/isVectorGeo\s*=\s*src\s*=>.*'OGS'.*'SGS'/);
  assert.match(vo,/\['AGS', 'OGS', 'SGS', 'MACROSTRAT'\]/);
});

test('european geology: UK BGS 50k, swisstopo GeoCover 25k, and Norway NGU 50k UTM WMS wired',()=>{
  const geo=readFileSync(new URL('../geology.js',import.meta.url),'utf8');
  const vo=readFileSync(new URL('../viewer-overlays.js',import.meta.url),'utf8');
  assert.match(geo,/BGS\.50k\.Superficial\.deposits/);
  assert.match(geo,/BGS\.50k\.Bedrock/);
  assert.match(geo,/ch\.swisstopo\.geologie-geocover/);
  assert.match(geo,/Losmasse_flate/);
  assert.match(geo,/Berggrunn_nasjonal_hovedbergarter/);
  assert.match(vo,/d\.source === 'GSC' \|\| d\.source === 'WMS'/);
});

test('US & global Macrostrat geology: z14 high-res zoom + Surficial vs Bedrock classification',()=>{
  const geo=readFileSync(new URL('../geology.js',import.meta.url),'utf8');
  assert.match(geo,/Math\.min\(14,/);
  assert.match(geo,/export const isSurficialUnit/);
  assert.match(geo,/Macrostrat Surficial \/ Quaternary/);
  assert.match(geo,/Exposed bedrock/);
});

test('Section C Canada provinces: non-AB/SK/ON bedrock prefers Macrostrat vector over 1:5M GSC raster',()=>{
  const geo=readFileSync(new URL('../geology.js',import.meta.url),'utf8');
  assert.match(geo,/if \(kind === 'bedrock'\)\s*\{\s*try\s*\{\s*const mc = await fetchMacrostrat/);
});

test('D3 3D workspace & Site Framer audit fixes: toolPop left anchor, mobile close selector, search reset, bottom inspector, map ctrl bottom',()=>{
  const css=readFileSync(new URL('../styles.css',import.meta.url),'utf8');
  const mb=readFileSync(new URL('../menu-bar.js',import.meta.url),'utf8');
  const html=readFileSync(new URL('../dev.html',import.meta.url),'utf8');
  assert.match(css,/#toolPop \{[^}]*left:calc\(var\(--pl\) \+ 12px\)/);
  assert.match(css,/#toolPop:has\(\[data-pane=out\]:not\(\[hidden\]\)\)/);
  assert.match(css,/#panel\[data-open=maps\] \[data-pane=ground\] \.cardTop \.x/);
  assert.match(css,/\.maplibregl-ctrl-bottom-left, \.maplibregl-ctrl-bottom-right \{ bottom:calc\(14px \+ var\(--sb\)\); \}/);
  assert.match(mb,/filterLayers\(''\)/);
  assert.match(mb,/pipeInfo'\)\?\.classList\.add\('hidden'\)/);
  assert.match(mb,/layerInspector'\)\?\.scrollIntoView/);
  assert.match(mb,/name === 'look' && lookPane/);
  assert.match(html,/id="layerSearch"/);
  assert.match(html,/id="layersAllOff"/);
  assert.match(html,/id="layerInspector"/);
});

test('large-map panning, LOD, and Names (label-layer) speed optimizations',()=>{
  const v3=readFileSync(new URL('../viewer3d.js',import.meta.url),'utf8');
  const ll=readFileSync(new URL('../label-layer.js',import.meta.url),'utf8');
  assert.match(v3,/const largeScene = !!M && \(\(full\?\.index\?\.count \|\| 0\) > 900000/);
  assert.match(v3,/const panBoost = \(\) => \(shiftHeld \? 2\.5/);
  assert.match(v3,/now-lastPivot>120/);
  assert.match(v3,/if \(moving && now - lastDetailAt < 200\) return;/);
  assert.match(v3,/moving: inMotion/);
  assert.match(ll,/function spriteOf\(t, f, dpr\)/);
  assert.match(ll,/if \(moving && shown\.size > 0\)/);
  assert.match(ll,/if \(camSig !== lastCamSig\)/);
  assert.match(ll,/const grid = new Map\(\), CELL = 32;/);
  assert.match(ll,/valid\.sort\(\(a, b\) => a\.rank - b\.rank\);/);
});

test('v5.65.0 instant eyeball toggles, LRU paintCache, Bottom Inspector layer settings, Grid eye icon, draggable cards',()=>{
  const v3=readFileSync(new URL('../viewer3d.js',import.meta.url),'utf8');
  const mb=readFileSync(new URL('../menu-bar.js',import.meta.url),'utf8');
  const css=readFileSync(new URL('../styles.css',import.meta.url),'utf8');
  const html=readFileSync(new URL('../dev.html',import.meta.url),'utf8');
  assert.match(v3,/const paintCache = new Map\(\);/);
  assert.match(v3,/clearPaintCache\(\);/);
  assert.match(v3,/if \(\['buildings', 'trees', 'rides'\]\.includes\(cb\.dataset\.layer\)\) dirty = true; else animDirty = true;/);
  assert.match(mb,/function openLayerSub\(lg, btn\)/);
  assert.match(mb,/function makeDraggable\(box, handleSel\)/);
  assert.match(mb,/makeDraggable\(\$\('secPnl'\), '\.sh'\);/);
  assert.match(mb,/makeDraggable\(pop, '\.cardTop'\);/);
  assert.match(mb,/fetchMaps\(pics\.slice\(0, 2\)\)/);
  assert.match(css,/#gridBtn::after/);
  assert.match(css,/#inspBody \.lsub/);
  assert.match(html,/id="gridBtn" class="tile on"/);
});
