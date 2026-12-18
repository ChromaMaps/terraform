import {test} from 'node:test';
import assert from 'node:assert/strict';
import {regional,regionPlan,gsiHeight,mapLimited} from '../regional.js';
import {evictions} from '../site-store.js';

test('regional boundary keeps the original city mode through 5 km',()=>{
  assert.equal(regional({width:5000,height:5000}),false);
  assert.equal(regional({width:500,height:5001}),true);
});
test('regional high, standard, mobile and preview grids stay inside budget',()=>{
  for (const lat of [-80,0,53.54,84]) for (const max of [640,1024,1280,2048]) {
    const f={lat,width:20000,height:20000};
    const a=regionPlan(f,max), preview=regionPlan(f,max,true);
    assert.ok(a.nx<=Math.min(max,1600) && a.ny===a.nx);
    assert.ok(preview.nx<=160 && a.nx>preview.nx);
    assert.ok(2**a.zoom*20000/(40075017*Math.cos(lat*Math.PI/180))<=4);
  }
});
test('GSI signed centimetres preserve sea level, negative heights and missing samples',()=>{
  assert.equal(gsiHeight(0,0,0),0);
  assert.equal(gsiHeight(0,1,0),2.56);
  assert.equal(gsiHeight(255,255,255),-.01);
  assert.ok(Number.isNaN(gsiHeight(128,0,0)));
});
test('tile queue preserves result order while limiting concurrent work',async()=>{
  let active=0,peak=0;
  const results=await mapLimited([4,1,3,2],2,async n=>{
    peak=Math.max(peak,++active);
    await new Promise(resolve=>setTimeout(resolve,n));
    active--;
    return n*2;
  });
  assert.equal(peak,2);
  assert.deepEqual(results,[8,2,6,4]);
});
test('recent site eviction respects pins, byte budget and newest oversized site',()=>{
  const rows=Array.from({length:11},(_,key)=>({key,usedAt:key,bytes:12,pinned:key===0}));
  assert.deepEqual(evictions(rows),[2,1]);
  assert.deepEqual(evictions(rows,24),[8,7,6,5,4,3,2,1]);
  assert.deepEqual(evictions(rows,1),[9,8,7,6,5,4,3,2,1]);
});

import {overviewIndices} from '../render-budget.js';
import {meshArrays} from '../terrain-mesh.js';
test('regional display simplifies slopes with complete seams and upward faces',()=>{
  const nx=17,ny=9,z=Float32Array.from({length:nx*ny},(_,i)=>i%nx+Math.floor(i/nx));
  const idx=overviewIndices({nx,ny,z},16*8*6);
  assert.equal(idx.length,64*3);
  let area=0;
  for(let i=0;i<idx.length;i+=3) {
    const [a,b,c]=idx.slice(i,i+3);
    const dx=k=>k%nx-a%nx,dy=k=>Math.floor(k/nx)-Math.floor(a/nx);
    const cross=dy(b)*dx(c)-dx(b)*dy(c);
    assert.ok(cross>0);
    area+=cross/2;
  }
  assert.equal(area,128);
  for(let j=0;j<ny;j++) assert.ok(idx.includes(j*nx+8));
});

test('rough blocks and holes retain their original triangles',()=>{
  const g={nx:25,ny:9,cell:20,zmin:0,zmax:40,z:new Float32Array(225)};
  g.z[28]=40;
  g.z[37]=NaN;
  const before=g.z.slice(),full=meshArrays(g).index;
  const idx=overviewIndices(g,full.length);
  assert.ok(idx.includes(28) && !idx.includes(37));
  assert.equal(full.length-idx.length,288);
  assert.deepEqual(g.z,before);
  assert.equal(overviewIndices({nx:4,ny:4,z:new Float32Array(16)},54),null);
});
