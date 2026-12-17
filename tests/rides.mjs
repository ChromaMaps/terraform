import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {intersectsOsaka, liveRoutes, projectRoutes} from '../rides.js';

const data=JSON.parse(readFileSync(new URL('../data/usj-tracks.json',import.meta.url)));
const xy=(x,y)=>[x,y];
test('USJ site package is local and preserves the mapped segments',()=>{
  assert(intersectsOsaka([[135.429,34.663],[135.437,34.67]]));
  assert(!intersectsOsaka([[-114,51],[-113,52]]));
  assert.equal(new Set(data.ways.map(w=>w.id)).size,33);
  const nodes=new Map();
  for(const w of data.ways) w.ends.forEach((id,i)=>{
    const pt=w.points.at(-i);
    if(nodes.has(id)) assert.deepEqual(nodes.get(id),pt);
    nodes.set(id,pt);
  });
  const routes=projectRoutes(data,(lon,lat)=>[(lon-135.43)*91500,(lat-34.66)*111000],()=>5);
  assert.deepEqual(routes.map(r=>r.parts.length),[5,17,5,6]);
  assert(routes.every(r=>r.distance>50));
  assert(routes[0].parts.some(p=>p.tunnel));
});
test('branch endpoints are shared, geometric crossings stay separate',()=>{
  const way=(id,nodes,coords,name)=>({type:'way',tags:{roller_coaster:'track',name},id,nodes,
    geometry:coords.map(([lon,lat])=>({lon,lat}))});
  const first=way(7,[1,2],[[0,0],[10,0]],'Coaster');
  const d=liveRoutes([first,first,way(8,[2,3],[[10,0],[10,10]]),way(9,[4,5],[[5,-5],[5,5]]),
    way(10,[2,6],[[10,0],[20,0]]),way(11,[6,7],[[20,0],[NaN,7]])]);
  assert.deepEqual(d.ways.map(w=>w.ride),[0,0,1,0]);
  assert.equal(d.rides[0].name,'Coaster');
});
test('crop and gaps never produce chords, tunnel dashes preserve mapped length',()=>{
  const d={rides:[{name:'Test'}],ways:[{ride:0,points:[[0,0],[30,0]],layer:3}]};
  const [cut]=projectRoutes(d,xy,x=>x>10 && x<20?NaN:1);
  assert.equal(cut.distance,18);
  assert.equal(projectRoutes(d,xy,()=>NaN).length,0);
  d.ways[0].tunnel=true;
  const [route]=projectRoutes(d,xy,()=>1);
  assert.equal(route.distance,30);
  assert(route.parts[0].segments.length<120);
  assert.equal(route.parts[0].segments[1],1.35);
});
