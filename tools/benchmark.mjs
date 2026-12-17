import {readFileSync} from 'node:fs';
import {surveySurface,municipalMeshes} from '../alberta.js';
let size=0;
global.fetch=async url=>{const d=readFileSync(url); size+=d.length;return new Response(d)};
for(const [zone,x0,y0,n] of [[12,334255.36,5936222.34,640],[11,705490.43,5659420.07,750],[153,538930,3837400,920]]) {
  const g={zone,x0,y0,nx:n,ny:n,cell:1,z:new Float32Array(n*n)};
  const times=[];
  for(let i=0;i<7;i++) {
    size=0;
    const start=performance.now();
    await Promise.all([surveySurface(g,null),municipalMeshes(g)]);
    times.push(performance.now()-start);
  }
  console.log(zone,size,times.sort((a,b)=>a-b)[3].toFixed(1)+' ms');
}
