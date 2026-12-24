import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {unpackIndex,packIndex,candidates,canadaBuildings,looksBuilt} from '../canada-buildings.js';
import {Footprints} from '../building-data.js';

const index=unpackIndex(JSON.parse(readFileSync(new URL('../data/nrcan-buildings-index.json',import.meta.url))));
test('the block index is whole: blocks follow one another inside the file and stay inside Canada',()=>{
  assert.equal(index.groups.length,1272);
  let end=0;
  for(const g of index.groups) {
    for(const k of ['height','geometry','xmin','ymin']) { assert.ok(g[k][0]>=end && g[k][1]>0,k); end=g[k][0]+g[k][1]; }
    assert.ok(g.box[0]>=-139.9 && g.box[2]<=-52.6 && g.box[1]>=41.7 && g.box[3]<=69.5 && g.rows>0);
  }
  assert.ok(end<index.bytes);
  assert.ok(candidates(index,[-71.108,48.395,-71.092,48.405]).length>0 && candidates(index,[-100,41,-99,41.5]).length===0);
});
test('the index can be rebuilt from the file metadata',()=>{
  const c=(p,at,len,min,max)=>({meta_data:{path_in_schema:p.split('.'),dictionary_page_offset:BigInt(at),total_compressed_size:BigInt(len),statistics:{min_value:min,max_value:max}}});
  const m={row_groups:[{num_rows:5n,columns:[c('heightmax',100,10,0,9),c('geometry',120,50),c('geometry_bbox.xmin',170,8,-71.1234,-71),c('geometry_bbox.ymin',180,8,48.1,48.2),c('geometry_bbox.xmax',190,8,-71.1,-70.9),c('geometry_bbox.ymax',200,8,48.1,48.3)]}]};
  const [g]=unpackIndex(packIndex(m,999)).groups;
  assert.deepEqual([g.height,g.geometry,g.xmin,g.ymin,g.rows],[[100,10],[120,50],[170,8],[180,8],5]);
  assert.ok(g.box[0]<=-71.1234 && g.box[2]>=-70.9 && g.box[3]>=48.3);
});
const block=x=>({box:[-72,48,-71,49],rows:2,height:[x,1],geometry:[x+1,1],xmin:[x+2,1],ymin:[x+3,1]});
const sq=(x,y)=>[[x,y],[x+1e-4,y],[x+1e-4,y+1e-4],[x,y+1e-4],[x,y]];
test('only blocks and buildings near the frame are read',async()=>{
  const asked=[],read=async(g,b,cols)=>{ asked.push(cols[0]); return cols[0]==='geometry_bbox'
    ?[{geometry_bbox:{xmin:-71.5,ymin:48.5}},{geometry_bbox:{xmin:-71.9,ymin:48.1}}]
    :[{geometry:{type:'MultiPolygon',coordinates:[[sq(-71.5,48.5)],[sq(-71.499,48.5)]]},heightmax:5},{geometry:{type:'Polygon',coordinates:[sq(-71.9,48.1)]},heightmax:9}]; };
  const got=await canadaBuildings([-71.51,48.49,-71.49,48.51],{index:{bytes:9,groups:[block(1000)]},read});
  assert.deepEqual(got.map(b=>b.height),[5,5]); assert.equal(got.incomplete,undefined);
  const n=asked.length; assert.equal((await canadaBuildings([10,50,10.1,50.1],{read})).length,0); assert.equal(asked.length,n);
});
test('a slow or broken file never holds the model up',async()=>{
  const box=[-71.51,48.49,-71.49,48.51];
  const slow=await canadaBuildings(box,{deadline:20,index:{bytes:9,groups:[block(2000)]},read:()=>new Promise(r=>setTimeout(r,200,[]))});
  assert.ok(slow.incomplete && !slow.length);
  const broken=await canadaBuildings(box,{index:{bytes:9,groups:[block(3000)]},read:async()=>{throw Error('changed')}});
  assert.ok(broken.incomplete && !broken.length);
});
test('one outline over a row of mapped houses is recognised as already there',()=>{
  const f=new Footprints(),r=(x,z,w,d)=>[[x,z],[x+w,z],[x+w,z+d],[x,z+d]];
  for(let i=0;i<4;i++) f.add(r(i*10,0,8,10));
  assert.ok(f.share(r(0,0,38,10))>.7); assert.equal(f.share(r(0,20,38,10)),0); assert.ok(f.share(r(-30,0,32,10))<.2);
});
test('trailers, parked rows and sheds are not taken for buildings',()=>{
  const b=(w,l)=>looksBuilt(w*l,{hw:w/2,hl:l/2});
  assert.ok(b(7,8) && b(8,24) && b(12,34)); assert.ok(!b(2.6,16) && !b(7,30) && !b(4,5) && !b(5,7)); assert.equal(looksBuilt(100,null),false);
});
