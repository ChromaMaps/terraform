import assert from 'node:assert/strict';
import test from 'node:test';
import {supportRuns, skywalk} from '../infrastructure.js';
import {observationWheels} from '../building-data.js';

test('power spans need mapped supports and follow bends and site boundaries',()=>{
  const line=[[0,0],[50,1],[100,0]];
  assert.deepEqual(supportRuns(line,null,false),[]);
  assert.deepEqual(supportRuns(line,[true,false,true],false),[[line[0],line[2]]]);
  for(const gap of [null,[50,12],[NaN,0],[150,0]]) {
    assert.deepEqual(supportRuns([line[0],gap,line[2]],[true,false,true],false),[]);
  }
  assert.deepEqual(supportRuns([[0,0],[200,0]],[true,true],true),[]);
  assert.deepEqual(supportRuns([[0,0],[900,0]],[true,true],false),[]);
});

test('pedestrian links require two distinct buildings with room above the deck',()=>{
  const B={pts:[0,0,10,0,10,10,0,10, 30,0,40,0,40,10,30,10],starts:[0,4,8],base:[0,0],height:[20,12],type:[0,0]};
  const path=[[11,5],[29,5]];
  assert.deepEqual(skywalk(B,path),{start:[10,5],end:[30,5],deck:5.3,ceiling:9.4});
  assert.equal(skywalk(B,[[11,5],[26,5]]),undefined);
  assert.equal(skywalk(B,[[0,5],[10,5]]),undefined);
  B.height[1]=5;
  assert.equal(skywalk(B,path),undefined);
});

test('observation wheels have distinct mapped axes and nominal cabin layouts',()=>{
  assert.deepEqual(observationWheels.map(w=>w.cabins),[60,32]);
  for(const w of observationWheels) {
    assert.ok(w.height>w.diameter);
    assert.notDeepEqual(w.center,w.end);
  }
});

import {bridgeOffsets} from '../infrastructure.js';
test('curved decks share corners with bounded offsets at sharp bends',()=>{
  const [start,corner,end]=bridgeOffsets([[0,0],[20,0],[20,15]],4);
  assert.deepEqual(start,[-0,4]);
  assert.ok(Math.abs(corner[0]+4)<1e-8 && Math.abs(corner[1]-4)<1e-8);
  assert.deepEqual(end,[-4,0]);
  const turn=bridgeOffsets([[0,0],[0,0],[3,0],[0,.02],[3,0]],5);
  assert.ok(turn.every(v=>Math.hypot(...v)<=8.00001));
});

import {pierObstacles,deckApproaches} from '../infrastructure.js';
const corridors={lk:[1,4,4,1],lw:[8,3,3,7],lb:[0,0,2,1],ls:[0,2,4,6,8],
  lp:[-96,-96,96,96, 0,0,-20,0, 0,30,100,30, 0,60,100,60]};
test('pier footprint checks road and rail widths and skips tunnels and decks',()=>{
  const blocked=pierObstacles(corridors);
  assert.ok(blocked(-32,-36) && blocked(-10,3));
  assert.ok(!blocked(-10,4) && !blocked(5,30) && !blocked(5,60));
  assert.ok(!blocked(110,110));
});
test('estimated approach meets the connecting rail and protects measured or clipped spans',()=>{
  const approach=deckApproaches(corridors);
  const p=Array.from({length:20},(_,i)=>[2*i,0]);
  const h=p.map(()=>11),g=p.map(()=>10),survey=p.map(()=>NaN);
  const grade=approach(p,h,g,survey,true);
  assert.equal(grade[0],10);
  assert.ok(grade[6]>10 && grade[6]<11);
  assert.equal(grade[15],11);
  assert.deepEqual(approach(p,h,g,survey,false),h);
  survey[0]=13;
  assert.deepEqual(approach(p,h,g,survey,true),h);
  assert.deepEqual(approach(p.slice(1),h.slice(1),g.slice(1),survey.slice(1),true),h.slice(1));
});
