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
