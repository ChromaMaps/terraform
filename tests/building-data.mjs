import test from 'node:test';
import assert from 'node:assert/strict';
import {Footprints, cityFetch, cityRoofs, facade, siteLandmarks} from '../building-data.js';

test('lower priority layers do not stack on existing buildings', () => {
  const footprints=new Footprints();
  const box=(x,w=10)=>[[x,0],[x+w,0],[x+w,10],[x,10]];
  footprints.add(box(59), 'primary');
  assert.equal(footprints.match(box(59)).info,'primary');
  assert.equal(footprints.match(box(61)).info,'primary');
  assert.equal(footprints.match(box(64,2)).info,'primary');
  assert.equal(footprints.match(box(69)),undefined);
});
test('location distinguishes Edmonton and Toronto CN Towers', () => {
  const near=(lon,lat)=>siteLandmarks((x,y)=>[(x-lon)*70000,(y-lat)*111000],250,250);
  assert.deepEqual(near(-113.4914,53.547),[]);
  assert.equal(near(-79.3871,43.64255)[0].key,'cn');
  assert.equal(near(-114.0631,51.0443)[0].key,'calgary');
  assert.equal(near(2.2945,48.85826)[0].key,'eiffel');
  assert.notEqual(facade({},200,'bow'),facade({},200,'brook'));
  assert.equal(facade({class:'warehouse'},8),3);
});
test('Edmonton service is local, optional, and filters invalid heights', async t => {
  const fetch=t.mock.method(globalThis,'fetch',async()=>({ok:true,json:async()=>({
    features:[-5,11].map(building_height=>({properties:{building_height},geometry:{type:'Polygon',coordinates:[[[0,0],[1,0],[1,1],[0,1],[0,0]]]}}))
  })}));
  const loc=(x,y)=>[x,y];
  await cityRoofs([[-114,51]],loc);
  assert.equal(fetch.mock.callCount(),0);
  const frame=[[-113.5,53.5],[-113.51,53.51]];
  const data=await cityRoofs(frame,loc);
  assert.equal(data.features.length,1);
  assert.equal(data.features[0].properties.height,11);
  fetch.mock.mockImplementation(async()=>{throw Error('offline')});
  assert.equal((await cityRoofs(frame,loc)).features.length,0);
});

import { readFootprints } from '../building-data.js';
test('local footprint imports accept valid geometry and ignore unsupported fields', () => {
  const ring=[[-114,51],[-114.001,51],[-114,51.001],[-114,51]];
  const feature={geometry:{type:'MultiPolygon',coordinates:[[ring]]},properties:{height:17,other:'unused'}};
  assert.deepEqual(readFootprints({type:'FeatureCollection',features:[feature]}),[{ring,height:17}]);
  assert.throws(()=>readFootprints({type:'FeatureCollection',features:[]}));
  assert.throws(()=>readFootprints({type:'FeatureCollection',features:[{geometry:{type:'Polygon',coordinates:[[[0,0],[1,1],[5,6],[0,0]]]}}]}));
});

test('Edmonton civic buildings and Bell Tower use distinct finishes',()=>{
  assert.deepEqual(['museum','hall','gallery','bell'].map(key=>facade({},30,key)),[13,14,15,16]);
  assert.equal(siteLandmarks((x,y)=>[(x+113.47625)*70000,(y-53.55965)*111000],250,250)[0]?.key,'commonwealth');
  assert.equal(facade({class:'hospital'},28),18);
  assert.equal(facade({class:'retail'},8),19);
  assert.equal(facade({},80),17);
  assert.equal(facade({},25),1);
  assert.equal(facade({},10),0);
});

test('a stuck city request is asked again, a refused one is not',async t=>{
  let calls=0;
  const mock=t.mock.method(globalThis,'fetch',(url,{signal})=>++calls===1
    ? new Promise((_,no)=>signal.addEventListener('abort',()=>no(Error('aborted')))) : Promise.resolve(new Response('[7]')));
  assert.deepEqual(await cityFetch('x',{again:20}),[7]); assert.equal(calls,2);
  mock.mock.mockImplementation(async()=>{ calls++; return new Response('',{status:500}); });
  await assert.rejects(cityFetch('x',{again:20})); assert.equal(calls,3);
});
