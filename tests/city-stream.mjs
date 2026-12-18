import test from 'node:test';
import assert from 'node:assert/strict';
import {setTimeout as sleep} from 'node:timers/promises';
import {neighbourhood,cityGrid,placeCity,cityQueue,cityExclusions} from '../city-stream.js';

const region={nx:301,ny:301,cell:20,frame:{shape:'rect'}};
test('zoom hysteresis and pan overlap respect terrain boundaries',()=>{
  assert.equal(neighbourhood(region,0,0,1451),null);
  const first=neighbourhood(region,0,0,1450);
  assert.equal(neighbourhood(region,330,0,1800,first),first);
  assert.equal(neighbourhood(region,341,0,1800,first).key,'512,0');
  assert.equal(neighbourhood(region,341,0,1901,first),null);
  assert.equal(neighbourhood(region,2999,0,800).x,2232);
  assert.equal(neighbourhood(region,3001,0,800),null);
  assert.equal(neighbourhood({...region,frame:{shape:'circle'}},2200,2200,800),null);
});

test('working grid follows both terrain triangles, keeps holes and leaves the parent unchanged',()=>{
  const z=new Float32Array(301*301).fill(100), k=150*301+150;
  z[k+302]=120;
  z[k-1]=NaN;
  const before=z.slice();
  const g=cityGrid({...region,z,x0:0,y0:6020,zone:12,zmin:100},{x:0,z:0},(zone,e,n)=>{
    assert.deepEqual([zone,e,n],[12,3010,3010]);
    return [-113,53];
  });
  assert.equal(g.z[192*384+192],100);
  assert.equal(g.z[195*384+195],108);
  assert.ok(Number.isNaN(g.z[192*384+191]));
  assert.deepEqual(before,z);
});

test('offsets align building rings, parameters, city meshes and landmark sites',()=>{
  const local={base:[100],pts:[0,2],params:[3,4],meshes:[{x:5,z:1}],sites:[{x:0,z:0}]};
  const b=structuredClone(local);
  placeCity(b,{x:512,z:-512});
  assert.deepEqual(b.pts,[512,-510]);
  assert.deepEqual(b.params,[515,-508]);
  assert.deepEqual(b.meshes,[{x:517,z:-511}]);
  assert.deepEqual(b.sites,[{x:512,z:-512}]);
  assert.deepEqual(local.pts,[0,2]);
});

test('dense scenes keep nearby buildings and prioritise landmarks',()=>{
  const starts=Array.from({length:1203},(_,i)=>i);
  const b={base:Array(1202),starts,pts:starts.flatMap(i=>[i,0]),type:[],landmark:{1201:true}};
  assert.deepEqual([...cityExclusions(b,true)],[1199,1200]);
  assert.equal(cityExclusions(b,false).size,0);
});

test('only the latest settled request applies, including after cancellation and failure',async()=>{
  const reads=[],events=[];
  let release;
  const request=cityQueue(async key=>{
    reads.push(key);
    if(key==='slow') await new Promise(r=>{release=r;});
    if(key==='bad') throw Error(key);
    return key;
  },key=>events.push(key),err=>events.push(err.message),0);
  request('slow');
  await sleep(10);
  request('skip'); request('next');
  await sleep(10);
  assert.deepEqual(reads,['slow']);
  release();
  await sleep(10);
  request('slow');
  await sleep(10);
  request(null); release();
  await sleep(10);
  request('bad');
  await sleep(10);
  request('retry');
  await sleep(10);
  assert.deepEqual(events,['next','bad','retry']);
});

import {treeVariation,cityTrees} from '../city-stream.js';
test('overlapping neighbourhoods keep tree variation and budget selection independent of input order',()=>{
  const g={nx:384,x0:334000.125,y0:5936000.5,cell:4};
  const adjacent={...g,x0:g.x0+512,y0:g.y0-512};
  const trees=Array.from({length:5000},(_,i)=>{
    const k=(i%200)+Math.floor(i/200)*384;
    const v=treeVariation(adjacent,k);
    assert.equal(v,treeVariation(g,k+128*(384+1)));
    return {v};
  });
  const kept=cityTrees(trees,2000);
  assert.equal(kept.length,2000);
  assert.deepEqual(new Set(kept),new Set(cityTrees(trees.slice().reverse(),2000)));
  assert.ok(kept.some(t=>t.v>.95) && kept.some(t=>t.v<.05));
});
