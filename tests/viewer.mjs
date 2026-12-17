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
