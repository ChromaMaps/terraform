import assert from 'node:assert/strict';
import test from 'node:test';
import {patchPlan,blendPatch,patchHeight,cutPatch} from '../detail-terrain.js';
import {meshArrays} from '../terrain-mesh.js';
import {newYork,nycRecords} from '../world-buildings.js';

function region() {
  const z=Float32Array.from({length:120*120},(_,i)=>100+i%120+Math.floor(i/120));
  z[0]=NaN;
  return {nx:120,ny:120,z,x0:500000,y0:5900000,cell:20,zmin:100,zmax:338,zone:12};
}
test('fine mesh meets every parent edge, retains finer relief and restores the exact index',()=>{
  const g=region(),before=g.z.slice(),p=patchPlan(g,0,0);
  assert.equal(p.cell,5);
  const patch=blendPatch(g,p,new Float32Array(p.nx*p.ny).fill(231));
  assert.equal(patchHeight(patch,p.x,p.zOffset),231);
  assert.ok(Number.isNaN(patchHeight(patch,900,900)));
  for(let a=0;a<p.nx;a++) {
    for(const [x,z] of [[a,0],[0,a],[a,p.ny-1],[p.nx-1,a]]) {
      const expected=100+p.i+p.j+(x+z)/p.step;
      assert.equal(patch.z[x+z*p.nx],expected);
    }
  }
  const {index}=meshArrays(g),old=index.slice();
  const restore=cutPatch(index,g,p);
  assert.notDeepEqual(index,old);
  restore();
  assert.deepEqual(index,old);
  assert.deepEqual(g.z,before);
});
test('skip incomplete, edge and missing-data patches',()=>{
  const g=region(),p=patchPlan(g,0,0);
  assert.equal(patchPlan(g,800,800),null);
  assert.equal(blendPatch(g,p,new Float32Array(p.nx*p.ny).fill(NaN)),null);
  g.z[60*120+60]=NaN;
  assert.equal(patchPlan(g,0,0),null);
});
test('New York uses roof heights in feet, rejects placeholders and avoids unrelated requests',async t=>{
  const feature=(height_roof,feature_code='2100')=>({properties:{height_roof,feature_code},geometry:{type:'Polygon',coordinates:[[[-74,40.7],[-74,40.701],[-73.999,40.7],[-74,40.7]]]}});
  const list=nycRecords([feature(100),feature(20,'2110'),feature(null),feature(0),null,{properties:{feature_code:2100,height_roof:100},geometry:{type:"Polygon",coordinates:[]}},feature('unknown')]);
  assert.equal(list.length,1);
  assert.equal(list[0].properties.height,30.48);
  const g={frame:{width:1000,height:1000}};
  const mock=t.mock.method(globalThis,'fetch',async()=>{throw Error('offline');});
  assert.deepEqual(await newYork(g,[[2,48],[2.1,48.1]]),[]);
  assert.equal(mock.mock.callCount(),0);
  assert.ok((await newYork(g,[[-74,40.7],[-73.99,40.71]])).incomplete);
});
