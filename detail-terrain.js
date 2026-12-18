// Align the fine mesh to complete parent triangles. Skip gaps and the
// circular boundary rather than introducing ground outside the survey.
export function patchPlan(parent,x,z) {
  const {nx,ny,cell}=parent, step=Math.ceil(cell/5);
  if(step<2) return null;
  const radius=Math.floor(640/cell), w=2*radius;
  const i=Math.round((nx-1)/2+x/cell)-radius;
  const j=Math.round((ny-1)/2+z/cell)-radius;
  if(radius<4 || i<0 || j<0 || i+w>=nx || j+w>=ny) return null;
  for(let row=j;row<=j+w;row++) for(let col=i;col<=i+w;col++)
    if(!Number.isFinite(parent.z[row*nx+col])) return null;
  const size=cell/step,n=w*step+1;
  return {i,j,w,step,nx:n,ny:n,cell:size,zone:parent.zone,zmin:parent.zmin,zmax:parent.zmax,
    x0:parent.x0+(i+.5)*cell-size/2,y0:parent.y0-(j+.5)*cell+size/2,
    x:(i+radius-(nx-1)/2)*cell,zOffset:(j+radius-(ny-1)/2)*cell};
}

export function blendPatch(g,p,samples) {
  const {nx:n,step,w}=p;
  if(samples.length!==n*n || !samples.every(Number.isFinite)) return null;
  for(let y=0;y<n;y++) for(let x=0;x<n;x++) {
    const col=Math.min(w-1,Math.floor(x/step)),row=Math.min(w-1,Math.floor(y/step));
    const a=x/step-col,b=y/step-row,k=(p.j+row)*g.nx+p.i+col,h=g.z;
    const old=a+b<=1?(1-a-b)*h[k]+a*h[k+1]+b*h[k+g.nx]:
      (a+b-1)*h[k+g.nx+1]+(1-a)*h[k+g.nx]+(1-b)*h[k+1];
    const t=Math.min(1,Math.min(x,y,n-1-x,n-1-y)*p.cell/100);
    const q=y*n+x;
    samples[q]=old+(samples[q]-old)*t*t*(3-2*t);
  }
  return {...p,z:samples};
}

export function patchHeight(p,x,z) {
  if(!p) return NaN;
  const n=p.nx,u=(x-p.x)/p.cell+(n-1)/2,v=(z-p.zOffset)/p.cell+(n-1)/2;
  if(u<0 || v<0 || u>n-1 || v>n-1) return NaN;
  const i=Math.min(n-2,Math.floor(u)),j=Math.min(n-2,Math.floor(v));
  const k=j*n+i,a=u-i,b=v-j,h=p.z;
  return a+b<=1?(1-a-b)*h[k]+a*h[k+1]+b*h[k+n]:
    (a+b-1)*h[k+n+1]+(1-a)*h[k+n]+(1-b)*h[k+1];
}

// Terrain indices are ordered by the top-left vertex of each valid quad.
// Save only the affected rows, including when earlier rows contain holes.
export function cutPatch(index,g,p,changed=()=>{}) {
  const rows=[];
  for(let j=0;j<p.w;j++) {
    const key=(p.j+j)*g.nx+p.i;
    let lo=0,hi=index.length/6;
    while(lo<hi) {
      const m=(lo+hi)>>>1;
      if(index[6*m]<key) lo=m+1; else hi=m;
    }
    const start=lo*6,end=start+p.w*6;
    if(index[start]!==key || index[end-6]!==key+p.w-1) throw Error('Invalid terrain seam');
    rows.push([start,index.slice(start,end)]);
  }
  for(const [start,values] of rows) {index.fill(values[0],start,start+values.length); changed(start,values.length);}
  return ()=>{for(const [start,values] of rows) {index.set(values,start); changed(start,values.length);}};
}
