import assert from 'node:assert/strict';
import { pipes, matchesPipe, pipeFilter, crossingsOf } from '../map-tools.js';

const lines = {
  lk: [2, 3, 1, 6], lprops: [{ name: 'Bow' }, {}, {}, { st: 'Operating', sub: 'Natural Gas', lic: 42, line: 1 }],
  ls: [0, 2, 4, 6, 8], lp: [0,-4,0,4, 2,-4,2,4, 3,-4,3,4, 4,-4,4,4],
};
const span = [[-5, 0], [0, 0], [5, 0]];
// One stream at a shared vertex, a second stream two metres away.
assert.deepEqual(crossingsOf(span, lines, null).map(h => [h.name, h.s]), [['Bow', 5], ['', 7]]);
assert.equal(crossingsOf(span, lines, '42-1').length, 3);
assert.equal(crossingsOf(span, lines, 'other').length, 4);
Object.assign(pipes, { st: 'Operating', sub: 'Natural Gas' });
assert(matchesPipe(lines.lprops[3]));
assert.deepEqual(pipeFilter().slice(2), [['==', ['get', 'st'], 'Operating'], ['==', ['get', 'sub'], 'Natural Gas']]);
pipes.st = 'Removed';
assert(!matchesPipe(lines.lprops[3]));
assert.equal(crossingsOf(span, lines, 'other').length, 3);
Object.assign(pipes, { visible: false, st: '', sub: '' });
assert(!matchesPipe(lines.lprops[3]));
assert.equal(crossingsOf(span, lines, null).length, 2);

import {groundFeature} from '../map-tools.js';
const scene={
  lk:[2,4],ls:[0,2,4],lp:[-10,0,10,0, -10,20,10,20],lw:[2,3],lb:[0,2],
  lprops:[{name:'Bow River'},{}],pk:[10],rpoly:[0,0],rs:[0,4,8],
  pp:[0,30,20,30,20,50,0,50, 5,35,15,35,15,45,5,45],names:['Lake']
};
assert.equal(groundFeature(scene,0,1,{water:true})[0],'Bow River');
assert.equal(groundFeature(scene,0,1,{water:false}),undefined);
assert.equal(groundFeature(scene,0,20,{rails:true,tunnels:false}),undefined);
assert.match(groundFeature(scene,0,20,{rails:true,tunnels:true})[0],/tunnel/);
assert.equal(groundFeature(scene,1,40,{water:true})[0],'Lake');
assert.equal(groundFeature(scene,10,40,{water:true}),undefined);
