import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readRange} from '../read-range.js';
import {ChunkedSource} from '../chunked-source.js';
import {RequestCache} from '../request-cache.js';
import {motionIndices,renderBudget,wideMotion} from '../render-budget.js';
import {deckHeights} from '../infrastructure.js';
import {paintLayers} from '../terrain-paint.js';

test('a slow rejected tile cannot evict a newer replacement',async()=>{
  const cache=new RequestCache(2);
  let fail;
  const old=new Promise((_,reject)=>{fail=reject;});
  const value=Promise.resolve(1);
  cache.set('a',old).set('b',value);
  cache.get('a');
  cache.set('c',value);
  assert.equal(cache.has('b'),false);
  cache.set('a',value);
  fail(Error('offline'));
  await assert.rejects(old);
  assert.equal(cache.get('a'),value);
  cache.set('a',Promise.resolve(null));
  await Promise.resolve();
  assert.equal(cache.has('a'),false);
});

test('moving terrain reaches all frame edges without altering the source',()=>{
  const nx=530,ny=481,z=new Float32Array(nx*ny);
  const idx=motionIndices({nx,ny,z});
  assert.equal(idx[0],0);
  assert.equal(idx.at(-1),z.length-1);
  assert.ok(idx.length<z.length*1.6);
  assert.ok(z.every(v=>v===0));
  z[nx+1]=NaN;
  const gap=motionIndices({nx,ny,z});
  assert.ok(!gap.includes(0));
  assert.ok(!gap.includes(nx+1));
  assert.equal(motionIndices({nx:32,ny:32,z}),null);
});

test('backing buffers use a bounded pixel count',()=>{
  const b=renderBudget(3840,2160,3,8,8192);
  assert.ok(b.moving<b.still && 3840*2160*b.still**2<=5000001);
  assert.equal(renderBudget(390,844,3,8,4096).texture,2048);
  assert.equal(renderBudget(1280,800,1,4,1024).texture,1024);
});

test('streamed 200 response stops after the requested window',async()=>{
  let cancelled=false;
  const stream=new ReadableStream({
    pull(c){c.enqueue(Uint8Array.of(1,2,3));},
    cancel(){cancelled=true;}
  });
  const b=await readRange(new Response(stream),2,3);
  assert.deepEqual([...new Uint8Array(b)],[3,1,2]);
  assert.ok(cancelled);
  await assert.rejects(readRange(new Response('a',{status:206}),2,8),/Incomplete/);
  await assert.rejects(readRange(new Response('abcd',{status:206,headers:{'Content-Range':'bytes 0-3/10'}}),6,4),/offset/);
});

test('pipeline split archive joins partial responses in order',async t=>{
  const data={a:'abcd',b:'efgh'};
  const src=new ChunkedSource('test',Object.keys(data).map(url=>({url,size:4})));
  t.mock.method(globalThis,'fetch',async (url,{headers})=>{
    const [start,end]=headers.Range.slice(6).split('-').map(Number);
    return new Response(data[url].slice(start,end+1),{status:206});
  });
  assert.equal(new TextDecoder().decode((await src.getBytes(2,5)).data),'cdefg');
  assert.equal((await src.getBytes(0,0)).data.byteLength,0);
});

test('one-pass bridge interpolation preserves duplicates at ends',()=>{
  assert.deepEqual(deckHeights([[0,1],[0,4],[2,8],[4,6],[4,1]],5),[1,6,8,7,6]);
});

test('polygon rings remain grouped for even-odd courtyard fill',()=>{
  const calls=[];
  const ctx={getTransform:()=>({a:1}),moveTo:x=>calls.push(x),lineTo(){},beginPath(){},closePath(){},fill:r=>calls.push(r),setLineDash(){}};
  paintLayers(ctx,{water:true},{rpoly:[0,0,1],pk:[10,10],rs:[0,1,2,3],pp:[3,0,4,0,5,0],lk:[]});
  assert.deepEqual(calls,[3,4,'evenodd',5,'evenodd']);
});

test('failed build workers reject outstanding jobs and can be recreated',async t=>{
  const previous=globalThis.Worker;
  t.after(()=>{if(previous) globalThis.Worker=previous;else delete globalThis.Worker;});
  const workers=[];
  globalThis.Worker=class {
    constructor(){workers.push(this);}
    terminate(){this.stopped=true;}
    postMessage(msg){this.job=msg;}
  };
  t.mock.method(console,'error',()=>{});
  const {work}=await import('../app-shared.js');
  const a=work('build',{}),b=work('coverage',{});
  workers[0].onerror(Error('worker failed'));
  await Promise.all([assert.rejects(a,/Rebuild/),assert.rejects(b,/Rebuild/)]);
  assert.ok(workers[0].stopped);
  const c=work('build',{});
  workers[1].onmessage({data:{id:workers[1].job.id,ok:true,result:42}});
  assert.equal(await c,42);
});

import {meshArrays} from '../terrain-mesh.js';
test('comparison reuses connectivity only across identical coverage',()=>{
  const g={nx:3,ny:3,cell:1,zmin:0,zmax:5,z:new Float32Array([NaN,1,2,3,2,2,3,4,5])};
  const z=g.z.map(v=>v+1);
  for(const gap of [0,8]){
    z[0]=1;
    z[gap]=NaN;
    const full=meshArrays(g,{z}), cmp=meshArrays(g,{z,comparison:true});
    assert.deepEqual(cmp.pos,full.pos);
    assert.deepEqual(cmp.nor,full.nor);
    assert.equal(cmp.uv,null);
    assert.equal(cmp.index===null,gap===0);
    assert.deepEqual(cmp.index??meshArrays(g).index,full.index);
  }
});

import {monitor,meshBytes} from '../diagnostics.js';
test('mesh memory counts shared storage once and first layer timing resets per build',()=>{
  const a=new Float32Array(24);
  assert.equal(meshBytes({a,uv:a.subarray(3),index:new Uint16Array(6),bounds:{}}),108);
  let now=0;
  const log=monitor(()=>now);
  log.record('build');
  now=100;
  log.record('context');
  now=200;
  log.record('context');
  assert.equal(log.snapshot().contextMs,100);
  log.record('build');
  assert.equal(log.snapshot().contextMs,null);
});
test('performance counters exclude pauses and bound event history',()=>{
  let now=0;
  const log=monitor(()=>now);
  log.record('build');
  now=60;
  log.record('terrain');
  for(let i=0;i<130;i++) log.frame(true,i*15);
  log.frame(false,2000);
  log.frame(true,50000);
  for(let i=0;i<30;i++) log.record('graphics lost');
  const s=log.snapshot();
  assert.deepEqual([s.builds,s.terrainMs,s.losses,s.events.length,s.samples,s.p95Ms],[1,60,30,24,120,15]);
  log.record('build');
  log.record('build failed');
  assert.equal(log.snapshot().p95Ms,null);
  assert.equal(log.snapshot().failures,1);
});

test('wide terrain uses fewer triangles while preserving edges and the source',()=>{
  const nx=402,ny=324,cell=2;
  const z=Float32Array.from({length:nx*ny},(_,k)=>Math.floor(k/nx)*.25+(k%nx)*.5);
  const g={nx,ny,cell,z}, old=z.slice(), wide=wideMotion(g);
  assert.ok(wide.index.length<motionIndices(g).length);
  assert.equal(wide.index[0],0);
  assert.equal(wide.index.at(-1),z.length-1);
  assert.ok(wide.error<1e-6);
  assert.deepEqual(z,old);
  assert.equal(wideMotion({...g,cell:20}),null);
  z[nx+1]+=2;
  assert.ok(Math.abs(wideMotion(g).error-2)<1e-6);
  z[nx+1]+=20;
  assert.equal(wideMotion(g),null);
  z[nx+1]=NaN;
  assert.equal(wideMotion(g),null);
});

import {encodeViewState,decodeViewState,buildShareUrl,exportFilename} from '../share-view.js';
test('shareable 3D view state encodes, validates and builds URLs cleanly',()=>{
  const s={look:'realistic',view:'persp',ex:1.5,day:'low',az:'135',px:180.24,py:145.67,pz:210.04,tx:12.34,ty:8.56,tz:-4.12,zoom:1.25};
  const enc=encodeViewState(s);
  assert.equal(enc,'realistic,persp,1.5,low,135,180.2,145.7,210,12.3,8.6,-4.1,1.25');
  assert.deepEqual(decodeViewState(enc),{
    look:'realistic',view:'persp',ex:1.5,day:'low',az:'135',
    px:180.2,py:145.7,pz:210,tx:12.3,ty:8.6,tz:-4.1,zoom:1.25
  });
  assert.equal(decodeViewState(''),null);
  assert.equal(decodeViewState('change,persp,1.5,warm,225,10,10,10,0,0,0'),null);
  assert.equal(decodeViewState('realistic,persp,9,warm,225,10,10,10,0,0,0'),null);
  assert.equal(decodeViewState('realistic,persp,1.5,warm,225,5,5,5,5,5,5'),null);
  const url=buildShareUrl('https://chromamaps.github.io/terraform/dev.html?explore=1#0,0,500,500,rect',{lat:51.05391,lon:-114.07891,width:520,height:520,shape:'rect'},s);
  assert.ok(!url.includes('explore=1') && url.includes('v=realistic') && url.endsWith('#51.05391,-114.07891,520,520,rect'));
  const at={lat:51.05391,lon:-114.07891,width:520,height:520,shape:'rect'};
  assert.equal(new URL(buildShareUrl(url,at,s,'flood')).searchParams.get('map'),'flood');
  for(const none of ['','meet','<b>'])assert.equal(new URL(buildShareUrl(url+'',at,s,none)).searchParams.has('map'),false);
  assert.equal(exportFilename({lat:51.05391,lon:-114.07891,width:520,height:520},'stl'),'terraform-51.054_-114.079-520m.stl');
  assert.equal(exportFilename({lat:48.8584,lon:2.2945,width:800,height:600},'glb'),'terraform-48.858_2.295-800m.glb');
});
