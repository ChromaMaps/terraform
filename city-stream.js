// All offsets are east/south metres in the *existing* regional UTM grid.
// Leave overlap between requests and use different enter/exit thresholds.
export const SIDE=1536, STRIDE=512;
export function neighbourhood(g,x,z,span,previous) {
  if(![x,z,span].every(Number.isFinite) || span>(previous?1900:1450)) return null;
  const halfW=(g.nx-1)*g.cell/2, halfD=(g.ny-1)*g.cell/2;
  if(Math.abs(x)>halfW || Math.abs(z)>halfD ||
     (g.frame.shape==='circle' && Math.hypot(x,z)>halfW)) return null;
  const axis=(v,half)=>Math.sign(v)*Math.min(Math.abs(Math.round(v/STRIDE)*STRIDE),
    Math.max(0,Math.floor((half-SIDE/2)/4)*4));
  const cx=axis(x,halfW), cz=axis(z,halfD);
  if(previous && Math.abs(previous.x-x)<340 && Math.abs(previous.z-z)<340) return previous;
  return {x:cx,z:cz,key:cx+','+cz};
}

// Sample the existing terrain triangles. Never promote the working grid to a new survey.
export function cityGrid(parent,{x,z},fromUTM) {
  const {nx,ny,cell,zone,zmin,zmax}=parent;
  const n=SIDE/4, heights=new Float32Array(n*n).fill(NaN);
  const e=parent.x0+nx*cell/2+x, north=parent.y0-ny*cell/2-z;
  const [lon,lat]=fromUTM(zone,e,north);
  const frame={lat,lon,zone,e,n:north,width:SIDE,height:SIDE,shape:'rect',
    xmin:e-SIDE/2,xmax:e+SIDE/2,ymin:north-SIDE/2,ymax:north+SIDE/2};
  for(let j=0;j<n;j++) {
    const y=(z+(j+.5)*4-SIDE/2)/cell+(ny-1)/2, row=Math.floor(y), b=y-row;
    if(row<0 || row>=ny-1) continue;
    for(let i=0;i<n;i++) {
      const u=(x+(i+.5)*4-SIDE/2)/cell+(nx-1)/2, col=Math.floor(u), a=u-col;
      if(col<0 || col>=nx-1) continue;
      const k=row*nx+col, h=parent.z;
      if(!Number.isFinite(h[k]+h[k+1]+h[k+nx]+h[k+nx+1])) continue;
      heights[j*n+i]=a+b<=1 ? (1-a-b)*h[k]+a*h[k+1]+b*h[k+nx]
        : (a+b-1)*h[k+nx+1]+(1-a)*h[k+nx]+(1-b)*h[k+1];
    }
  }
  return {frame,nx:n,ny:n,cell:4,x0:frame.xmin,y0:frame.ymax,zone,zmin,zmax,z:heights};
}

// Only mutate the delivered copy. Cached worker records stay in neighbourhood coordinates.
export function placeCity(B,{x,z}) {
  for(let i=0;i<B.pts.length;i+=2) { B.pts[i]+=x; B.pts[i+1]+=z; }
  for(let b=0;b<B.base.length;b++) {
    B.params[8*b]+=x; B.params[8*b+1]+=z;
    const mesh=B.meshes?.[b];
    if(mesh) { mesh.x+=x; mesh.z+=z; }
  }
  for(const site of B.sites||[]) { site.x+=x; site.z+=z; }
}

// Queue only the latest settled target. A late response may warm the worker cache
// but cannot replace a newer neighbourhood or restore an unloaded layer.
export function cityQueue(load,apply,fail,delay=180) {
  let wanted=null, running=false, timer, ready=false;
  async function drain() {
    if(running || !wanted || !ready) return;
    const ticket=wanted, current=()=>ticket===wanted;
    running=true;
    ready=false;
    try {
      const result=await load(ticket);
      if(current()) await apply(result,ticket,current);
    } catch(error) {
      if(current()) fail(error);
    } finally {
      running=false;
      if(ready) drain();
    }
  }
  return target=>{
    clearTimeout(timer);
    wanted=target;
    ready=false;
    if(target) timer=setTimeout(()=>{ ready=true; drain(); },delay);
  };
}

// Keep the nearest complete buildings in dense scenes, with one cap on mesh work.
export function cityExclusions(B,small) {
  const ranked=[];
  for(let b=0;b<B.base.length;b++) {
    const i=B.starts[b]*2, d=Math.hypot(B.pts[i],B.pts[i+1]);
    const mesh=B.meshes?.[b];
    const cost=mesh ? (mesh.f.length+(mesh.roof?.f.length||0))/3 :
      B.type[b]===2 ? 120 : (B.starts[b+1]-B.starts[b])*(B.type[b]===4?16:3);
    ranked.push({b,cost,d:B.landmark?.[b]?-1:d});
  }
  ranked.sort((a,b)=>a.d-b.d);
  let remaining=small?70000:150000, slots=small?1200:2600;
  const hide=new Set();
  for(const {b,cost} of ranked) {
    if(!slots || cost>remaining) hide.add(b);
    else { slots--; remaining-=cost; }
  }
  return hide;
}

// A cell keeps the same colour and crown variation in overlapping UTM grids.
export function treeVariation(grid,k) {
  const east=Math.round(grid.x0+(k%grid.nx+.5)*grid.cell);
  const north=Math.round(grid.y0-(Math.floor(k/grid.nx)+.5)*grid.cell);
  let x=Math.imul(east,0x85ebca6b)^Math.imul(north,0xc2b2ae35);
  x=Math.imul(x^(x>>>16),0x7feb352d);
  x=Math.imul(x^(x>>>15),0x846ca68b);
  return ((x^(x>>>16))>>>0)/4294967296;
}

// A separate rank avoids biasing species, size or palette towards low v.
// Only sort the boundary bucket, even when a large forest fills the grid.
export function cityTrees(trees,limit) {
  if(trees.length<=limit) return trees;
  const bins=Array.from({length:256},()=>[]);
  const rank=t=>Math.imul(Math.floor(t.v*4294967296),0x9e3779b1)>>>0;
  for(const t of trees) bins[rank(t)>>>24].push(t);
  const chosen=[];
  for(const bin of bins) {
    if(chosen.length+bin.length>limit) bin.sort((a,b)=>rank(a)-rank(b));
    for(const t of bin) {
      if(chosen.length===limit) return chosen;
      chosen.push(t);
    }
  }
  return chosen;
}
