import test from 'node:test';
import assert from 'node:assert/strict';
import {hillshade,meshArrays} from '../terrain-mesh.js';

const grid=(nx,ny)=>({nx,ny,cell:1.25,zmin:450,zmax:490,
  z:Float32Array.from({length:nx*ny},(_,i)=>470+Math.sin(i*.7)*15)});

test('compact meshes preserve topology, positions, gap walls and culling bounds',()=>{
  for(const g of [grid(9,5),grid(1,7),grid(256,256)]) {
    for(const gaps of [false,true]) {
      if(gaps) g.z[2]=NaN;
      const full=meshArrays(g), m=meshArrays(g,{compact:true});
      assert.deepEqual(m.pos,full.pos);
      assert.deepEqual(m.wallPos,full.wallPos);
      assert.deepEqual(m.wallNor,full.wallNor);
      assert.deepEqual(new Uint32Array(m.index),full.index);
      assert.equal(m.index.BYTES_PER_ELEMENT,g.z.length>65535?4:2);
      for(let k=0;k<m.nor.length;k++) assert.ok(Math.abs(m.nor[k]/32767-full.nor[k])<.000016);
      for(let k=0;k<m.uv.length;k++) assert.ok(Math.abs(m.uv[k]/65535-full.uv[k])<.000008);
      for(let i=0;i<m.pos.length;i+=3)
        assert.ok(Math.hypot(m.pos[i],m.pos[i+1]-m.bounds.y,m.pos[i+2])<=m.bounds.r);
    }
  }
});

test('compact comparison uses its own vertical bounds and shares only matching masks',()=>{
  const g=grid(5,5),z=g.z.slice();
  z[0]=1000;
  const cmp=()=>meshArrays(g,{z,compact:true,comparison:true});
  assert.equal(cmp().index,null);
  assert.equal(cmp().uv,null);
  assert.ok(cmp().bounds.y+cmp().bounds.r>=550);
  z[7]=NaN;
  assert.deepEqual(cmp().index,meshArrays(g,{z,compact:true}).index);
});

test('hillshade matches Horn slope and aspect across boundaries, holes and light angles',()=>{
  const g=grid(11,7);
  g.z[17]=NaN;
  for(const [azimuth,altitude,exaggeration] of [[315,45,1.5],[80,25,1],[0,90,0],[180,5,2]]) {
    const h=hillshade(g,{azimuth,altitude,exaggeration});
    const az=(450-azimuth)*Math.PI/180,alt=altitude*Math.PI/180;
    for(let j=0;j<g.ny;j++) for(let i=0;i<g.nx;i++) {
      const k=j*g.nx+i;
      if(Number.isNaN(g.z[k])) {assert.ok(Number.isNaN(h[k]));continue;}
      const at=(x,y)=>{
        const z=g.z[Math.min(g.ny-1,Math.max(0,j+y))*g.nx+Math.min(g.nx-1,Math.max(0,i+x))];
        return Number.isNaN(z)?g.z[k]:z;
      };
      const dx=exaggeration*(at(1,-1)+2*at(1,0)+at(1,1)-at(-1,-1)-2*at(-1,0)-at(-1,1))/(8*g.cell);
      const dy=exaggeration*(at(-1,1)+2*at(0,1)+at(1,1)-at(-1,-1)-2*at(0,-1)-at(1,-1))/(8*g.cell);
      const slope=Math.atan(Math.hypot(dx,dy)),aspect=Math.atan2(dy,-dx);
      const expected=Math.max(0,Math.sin(alt)*Math.cos(slope)+Math.cos(alt)*Math.sin(slope)*Math.cos(az-aspect));
      assert.ok(Math.abs(h[k]-expected)<1e-7);
    }
  }
});

test('a circle\'s rim is lit as one curve, not as steps; square models and inner gaps keep straight walls',()=>{
  const n=41,cell=2,make=(shape,hole)=>{ const z=new Float32Array(n*n).fill(5); const c=(n-1)/2;
    for(let j=0;j<n;j++) for(let i=0;i<n;i++) if((shape==='circle' && Math.hypot(i-c,j-c)>c) || (hole && Math.hypot(i-c,j-c)<3)) z[j*n+i]=NaN;
    return meshArrays({nx:n,ny:n,cell,z,zmin:5,zmax:5,frame:{shape}}); };
  const m=make('circle',true); let rim=0,inner=0;
  for(let k=0;k<m.wallPos.length;k+=3) { const x=m.wallPos[k],z=m.wallPos[k+2],r=Math.hypot(x,z),nx=m.wallNor[k],nz=m.wallNor[k+2];
    if(r>30) { rim++; assert.ok(Math.abs((nx*x+nz*z)/r-1)<1e-5); } else { inner++; assert.ok(Math.abs(nx)+Math.abs(nz)===1); } }
  assert.ok(rim>500 && inner>0);
  const sq=make('rect'); for(let k=0;k<sq.wallNor.length;k+=3) assert.equal(Math.abs(sq.wallNor[k])+Math.abs(sq.wallNor[k+2]),1);
});
