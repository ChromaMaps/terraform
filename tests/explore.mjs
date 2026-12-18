import test from 'node:test';
import assert from 'node:assert/strict';
import {mapPosition,locator} from '../explore.js';

test('north-up locator centres rectangular terrain without stretching',()=>{
  assert.deepEqual(mapPosition(6000,3000,3000,-1500),[1,.25]);
  assert.deepEqual(mapPosition(3000,6000,-1500,3000),[.25,1]);
});

test('locator skips identical draws and refreshes when a request starts',t=>{
  let draws=0;
  const ctx=new Proxy({drawImage(){draws++}}, {get:(o,k)=>o[k] || (()=>{})});
  const canvas={width:360,getContext:()=>ctx};
  globalThis.document={createElement:()=>canvas};
  t.after(()=>delete globalThis.document);
  const draw=locator(canvas,()=>{});
  const m={m:{width:6000,depth:6000},g:{frame:{shape:'rect'}}};
  draw(m,{x:0,z:0});
  draw(m,{x:0,z:0});
  assert.equal(draws,1);
  draw(m,{x:512,z:0});
  m.cityWanted={key:'512,0',x:512,z:0};
  draw(m,{x:512,z:0});
  assert.equal(draws,3);
});
