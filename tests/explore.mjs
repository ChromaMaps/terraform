import test from 'node:test';
import assert from 'node:assert/strict';
import {selectedArea,mapPosition} from '../explore.js';

const grid={nx:1201,ny:1201,cell:5,frame:{shape:'rect'}};
const first=selectedArea(grid,0,0,960,null,false,false);
test('regional detail stays pinned through pan and zoom',()=>{
  assert.equal(first.key,'0,0');
  for(const span of [350,1600,3000,8000]) {
    assert.equal(selectedArea(grid,700,0,span,first,false,false),first);
    assert.equal(selectedArea(grid,0,0,span,first,true,false),first);
  }
  assert.equal(selectedArea(grid,512,0,3000,null,false,false),null);
});
test('manual selection works at any scale and following respects distance',()=>{
  assert.equal(selectedArea(grid,512,0,3000,first,false,true).key,'512,0');
  assert.equal(selectedArea(grid,512,0,3000,first,true,false),first);
  assert.equal(selectedArea(grid,512,0,960,first,true,false).key,'512,0');
  assert.equal(selectedArea(grid,4000,0,960,first,false,true),first);
});
test('north-up locator centres rectangular terrain without stretching',()=>{
  assert.deepEqual(mapPosition(6000,3000,3000,-1500),[1,.25]);
  assert.deepEqual(mapPosition(3000,6000,-1500,3000),[.25,1]);
});
