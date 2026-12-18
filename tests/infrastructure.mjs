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
