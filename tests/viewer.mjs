import {test} from 'node:test';
import assert from 'node:assert/strict';
import {trackTap} from '../pointer-tap.js';
import {roofColourOf} from '../roof-colour.js';

const down={isPrimary:true,pointerId:1,clientX:3,clientY:4,button:0};
test('tap allows five pixels of drift and consumes the click once',()=>{
  const t=trackTap();
  t.start(down);
  assert.equal(t.end({...down,clientX:6,clientY:8}),true);
  assert.equal(t.end(down),false);
});
test('returning drags, pinch gestures and cancelled touches cannot identify',()=>{
  const t=trackTap();
  for(const action of [()=>t.move({...down,clientX:99}), t.cancel,
    ()=>t.start({...down,pointerId:2,isPrimary:false}), ()=>t.start({...down,button:2})]) {
    t.start(down);
    action();
    assert.equal(t.end(down),false);
  }
});
test('roof sampling ignores trees and preserves neutral imagery',()=>{
  const B={type:[5],starts:[0,4],params:new Float32Array(8),pts:[0,0,10,0,10,10,0,10]};
  assert.equal(roofColourOf(B,0,()=>null),null);
  assert.equal(roofColourOf(B,0,()=>[0,210,0]),null);
  const colour=roofColourOf(B,0,(x)=>x===5?[0,200,0]:[100,100,100]);
  assert.deepEqual(colour,Array(3).fill(Math.pow((100*1.12+8)/255,2.2)));
});

import {daylight,fogDensity,treeTint} from '../lighting.js';
test('shadow bias scales with model size and shadow resolution',()=>{
  const small=daylight('warm',640,2048);
  assert.equal(small.normalBias*2,daylight('warm',1280,2048).normalBias);
  assert.equal(small.normalBias,daylight('warm',1280,4096).normalBias);
  assert.equal(daylight('warm',5000,1024).normalBias,1.5);
  assert.equal(daylight(null,640,2048).normalBias,1.5);
});
test('daylight changes sky and direct light without affecting model lighting',()=>{
  const light=['low','high','warm'].map(p=>daylight(p,1000,2048));
  for(const key of ['sky','sun','angle','haze']) assert.equal(new Set(light.map(l=>l[key])).size,3);
  assert.equal(daylight(null,640,1024).sun,0xfff6ea);
});
test('atmospheric fog scales cleanly by site span and biome trees shift by latitude and elevation',()=>{
  assert.ok(fogDensity(600,false)>0 && fogDensity(2000,false)<fogDensity(600,false));
  assert.ok(fogDensity(10000,true)>fogDensity(10000,false));
  const warmCon=treeTint(true,.5,12,35,100), coldCon=treeTint(true,.5,12,60,1400);
  const warmLeaf=treeTint(false,.5,12,35,100), coldLeaf=treeTint(false,.5,12,60,1400);
  assert.ok(coldCon[0]>warmCon[0] && coldCon[2]<warmCon[2]);
  assert.ok(coldLeaf[0]>warmLeaf[0] && coldLeaf[1]<warmLeaf[1]);
});

import {motionScale} from '../render-budget.js';
test('slow motion scales down once and returns to full resolution at rest',()=>{
  const p={still:1.5,moving:.8};
  assert.equal(motionScale(p,true,1,1.5),.8);
  const reduced=motionScale(p,true,2,.8);
  assert.ok(Math.abs(reduced-.6)<1e-6);
  assert.equal(motionScale(p,true,0,reduced),reduced);
  assert.equal(motionScale(p,false,0,reduced),1.5);
  assert.equal(motionScale({...p,moving:.4},true,5,.4),.4);
});

test('prolonged stalls trim moving pixels without oscillating or reducing still detail',()=>{
  const p={still:2,moving:.8};
  const low=motionScale(p,true,2,.8,2);
  assert.equal(low,.5);
  assert.equal(motionScale(p,true,3,low,0),low);
  assert.equal(motionScale(p,false,0,low,0),2);
});
