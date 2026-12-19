import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {blocks,surfaces} from '../ab-index.js';
import {cityBlocks,municipalMeshes,surveySurface,edmontonInventory,parcelAddress} from '../alberta.js';
import {skywalk} from '../infrastructure.js';

const raw=file=>readFileSync(new URL('../data/ab/'+file,import.meta.url));
const local=url=>new Response(readFileSync(url));
const ice={zone:12,x0:334330,y0:5936200,nx:550,ny:500,cell:1};
test('downtown city packets have bounded, finite triangle indices and offsets',()=>{
  const counts={11:0,12:0},ids=new Set();
  for(const [zone,x,y] of blocks) {
    const tile=JSON.parse(raw((zone===12?'edm':'yyc')+'-'+x+'-'+y+'.json'));
    for(const [id,b] of Object.entries(tile)) {
      assert.ok(!ids.has(id));
      ids.add(id);
      counts[zone]++;
      assert.ok(b.o.every(Number.isFinite) && b.r.length>=3);
      for(const {p,f} of [b,b.roof].filter(Boolean)) {
        assert.ok(p.length%3===0 && p.every(Number.isFinite));
        assert.ok(f.length%3===0 && f.length>0 && f.every(i=>Number.isInteger(i)&&i>=0&&i<p.length/3));
      }
    }
  }
  assert.deepEqual(counts,{11:2664,12:2320});
});

test('only nearby packets load, failed requests do not remove global fallback',async t=>{
  const mock=t.mock.method(globalThis,'fetch',local);
  assert.deepEqual(cityBlocks({...ice,zone:11}),[]);
  assert.deepEqual(await municipalMeshes({...ice,x0:400000}),[]);
  assert.deepEqual(await edmontonInventory([[135,34],[136,35]],()=>{}),{});
  assert.equal(mock.mock.callCount(),0);
  const list=await municipalMeshes(ice);
  assert.ok(list.some(b=>b.properties.name==='Stantec Tower'&&b.mesh.roof));
  assert.ok(list.some(b=>b.properties.name==='Rogers Place'&&b.mesh.roof.replace));
  assert.ok(mock.mock.callCount()<blocks.length);
  mock.mock.mockImplementation(async()=>{throw Error('unavailable')});
  assert.equal((await municipalMeshes(ice)).incomplete,true);
  const original=new Float32Array(4);
  assert.equal((await surveySurface(ice,original)).dsm,original);
});

test('2025 tiles are centimetre heights and preserve ground, fallback surface and nodata',async t=>{
  t.mock.method(globalThis,'fetch',local);
  for(const [name,x,y,w,h] of surfaces) {
    const bytes=gunzipSync(raw(name+'.gzbin'));
    assert.equal(bytes.length,w*h*2);
    const heights=new Uint16Array(bytes.buffer,bytes.byteOffset,w*h);
    assert.ok(heights.every(v=>v<=32000 || v===65535));
  }
  const z=new Float32Array(ice.nx*ice.ny).fill(660);
  z[12]=NaN;
  const original=new Float32Array(z.length).fill(661);
  const {dsm,count}=await surveySurface({...ice,z},original);
  assert.ok(count>=2 && dsm.some(v=>v>905));
  assert.equal(dsm[12],661);
  assert.ok(original.every(v=>v===661));
  assert.ok(z.every((v,i)=>i===12?Number.isNaN(v):v===660));
});

test('ambiguous parcel addresses stay blank',()=>{
  const ring=[[0,0],[10,0],[10,10],[0,10]];
  const points=[[20,4,'Other'],[4,4,'A']];
  const map=new Map([['0,0',points]]);
  assert.equal(parcelAddress(map,['0,0'],ring),'A');
  points.push([4,6,'B']);
  assert.equal(parcelAddress(map,['0,0'],ring),undefined);
});
test('a second pedway level fits both buildings or falls back to the first',()=>{
  const b={pts:[0,0,10,0,10,10,0,10,30,0,40,0,40,10,30,10],starts:[0,4,8],base:[0,0],height:[17,16],type:[5,5]};
  const points=[[10,5],[30,5]];
  assert.equal(skywalk(b,points,2).deck,8.7);
  b.height[1]=9;
  assert.equal(skywalk(b,points,2).deck,5.3);
});

test('expanded downtown extracts load at most four municipal tiles at once',async t=>{
  let active=0,peak=0;
  t.mock.method(globalThis,'fetch',async url=>{
    peak=Math.max(peak,++active);
    await new Promise(resolve=>setTimeout(resolve,1));
    active--;
    return local(url);
  });
  for(const [zone,total] of [[11,2664],[12,2320]]) {
    const tiles=blocks.filter(b=>b[0]===zone);
    const x0=Math.min(...tiles.map(b=>b[1]))*512;
    const y0=(1+Math.max(...tiles.map(b=>b[2])))*512;
    const list=await municipalMeshes({zone,x0,y0,cell:1,nx:5000,ny:5000});
    assert.equal(list.length,total);
    assert.ok(!list.incomplete);
  }
  assert.equal(peak,4);
});

test('Rogers Place Realistic roof preserves surveyed dome, Ford Hall sweep and bridge passage',()=>{
  const tile=JSON.parse(raw('edm-653-11593.json'));
  const arena=tile['edm-28755-1'];
  assert.ok(arena && arena.roof?.replace && arena.roof?.smooth);
  // Original 2019 solid remains intact for Model view.
  const origZs=[];
  for(let i=2;i<arena.p.length;i+=3) origZs.push(arena.p[i]/100);
  assert.equal(Math.min(...origZs),0);
  assert.equal(Math.max(...origZs),46);
  const {p,f}=arena.roof;
  let up=0,down=0,wall=0,arenaMin=Infinity,arenaMax=-Infinity,fordMin=Infinity,fordMax=-Infinity;
  for(let t=0;t<f.length;t+=3) {
    const a=f[t]*3,b=f[t+1]*3,c=f[t+2]*3;
    const ux=p[b]-p[a],uy=p[b+1]-p[a+1],uz=p[b+2]-p[a+2];
    const vx=p[c]-p[a],vy=p[c+1]-p[a+1],vz=p[c+2]-p[a+2];
    const nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx;
    const len=Math.hypot(nx,ny,nz)||1,nzn=nz/len;
    if(nzn>0.34) {
      up++;
      for(const k of [a,b,c]) {
        const y=p[k+1]/100,z=p[k+2]/100;
        if(y>=82) { arenaMin=Math.min(arenaMin,z); arenaMax=Math.max(arenaMax,z); }
        else { fordMin=Math.min(fordMin,z); fordMax=Math.max(fordMax,z); }
      }
    } else if(nzn<-0.34) {
      down++;
      // Bridge soffit over 104 Avenue sits at ~6.8 m clearance.
      for(const k of [a,b,c]) assert.ok(p[k+2]/100>=6.0 && p[k+2]/100<=8.0);
    } else wall++;
  }
  assert.ok(up>400 && wall>150 && down>=4);
  assert.ok(arenaMin>=34 && arenaMax>=43 && arenaMax<=46, `arena range ${arenaMin}..${arenaMax}`);
  assert.ok(fordMin>=18 && fordMin<=22 && fordMax>=34, `ford range ${fordMin}..${fordMax}`);
  assert.ok(f.length/3<1500, 'arena mesh stays compact for mobile');
});

test('Stantec crown stays compact and Muttart municipal record is labelled',()=>{
  const iceTile=JSON.parse(raw('edm-653-11593.json'));
  const st=iceTile['edm-40212-0'];
  assert.ok(st.roof && !st.roof.replace && st.roof.f.length/3<=60);
  const rzs=[];
  for(let i=2;i<st.roof.p.length;i+=3) rzs.push(st.roof.p[i]/100);
  assert.ok(Math.min(...rzs)>=242 && Math.max(...rzs)>=249 && Math.max(...rzs)<=251);
  const muttartTile=JSON.parse(raw('edm-655-11591.json'));
  assert.ok(muttartTile['edm-266721-0']);
});

import {facade,landmarks} from '../building-data.js';
test('Calgary landmark records register TELUS Sky, Saddledome and Peace Bridge',()=>{
  const yycTile=JSON.parse(raw('yyc-1378-11052.json'));
  const telus=yycTile['yyc-318359-0'];
  assert.ok(telus && telus.h>=22000 && telus.h<=23500);
  const keys=new Set(landmarks.map(l=>l[0]));
  for(const k of ['telus','saddledome','peace','rogers_to','canada_place','bc_place','olympic_mtl','biosphere','oslo_opera','atomium','sky_tower_ak','cologne_dom','lions_gate','louvre_pyramid','arc_triomphe','notre_dame','grossmunster','hanover_rathaus','parliament_ott','frontenac','space_needle','transamerica','sydney_opera','sydney_harbour','tokyo_tower','tokyo_skytree','big_ben','tower_bridge','statue_liberty']) assert.ok(keys.has(k), `missing ${k}`);
  assert.equal(facade({},228,'telus'),20);
});
