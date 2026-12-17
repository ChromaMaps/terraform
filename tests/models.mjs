import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {profile,rise} from '../profiles.js';
import {plateauBuildings} from '../plateau.js';

const read = name=>JSON.parse(readFileSync(new URL('../data/'+name+'.json',import.meta.url)));

test('outdoor sketches join at shared nodes and leave tunnels open',()=>{
  const ends=new Map();
  let count=0;
  for(const way of read('usj-tracks').ways) {
    const a=profile(way);
    if(way.tunnel) assert.equal(a,undefined);
    if(!a) continue;
    count++;
    way.ends.forEach((node,i)=>{
      const h=rise(a,i);
      if(ends.has(node)) assert.equal(h,ends.get(node));
      ends.set(node,h);
    });
  }
  assert.equal(count,21);
});

test('sourced heights take precedence only within their covered interval',()=>{
  const anchors=[[.2,12],[.8,28]],way={id:648952456,anchorSource:'fixture',anchors};
  assert.equal(profile(way),anchors);
  assert.equal(rise(anchors,0),null);
  assert.equal(rise(anchors,1),null);
  assert.ok(Math.abs(rise(anchors,.5)-20)<1e-6);
  for(const invalid of [[null,null],anchors.slice().reverse(),[[0,4],[0,6]],[[0,4],[1,NaN]]])
    assert.equal(profile({...way,anchors:invalid}),undefined);
  assert.equal(profile({...way,anchorSource:''}),undefined);
});

test('Konohana mesh references and heights are consistent',()=>{
  const buildings=Object.values(read('konohana'));
  assert.equal(buildings.length,512);
  for(const {p,f,o,r,h} of buildings) {
    assert.ok(o.every(Number.isFinite) && r.length>=3);
    assert.ok(p.every(Number.isFinite) && p.length%3===0);
    assert.ok(f.length%3===0 && f.every(i=>Number.isInteger(i)&&i>=0&&i<p.length/3));
    const heights=p.filter((_,i)=>i%3===2);
    assert.equal(Math.min(...heights),0);
    assert.equal(Math.max(...heights),h);
  }
});

test('other sites skip the download and unavailable data falls back',async t=>{
  const grid={zone:153,frame:{lat:34.666,lon:135.433,width:900,height:900}};
  const fetch=t.mock.method(globalThis,'fetch',async()=>{throw Error('offline')});
  assert.deepEqual(await plateauBuildings({...grid,zone:10}),[]);
  assert.deepEqual(await plateauBuildings({...grid,frame:{...grid.frame,lat:35}}),[]);
  assert.equal(fetch.mock.callCount(),0);
  assert.deepEqual(await plateauBuildings(grid),[]);
  assert.equal(fetch.mock.callCount(),1);
});
