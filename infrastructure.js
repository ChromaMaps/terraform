// Only consecutive mapped supports on a single overhead way can form a span.
// Unlabelled vertices can describe straight segments, but never cut a bend.
export function supportRuns(points,supports,minor) {
  const runs=[];
  let run=[], start=-1;
  for(let i=0;i<points.length;i++) {
    const p=points[i];
    if(!p || !p.every(Number.isFinite)) {start=-1; run=[]; continue;}
    if(!supports?.[i]) continue;
    if(start>=0) {
      const [x,z]=points[start],dx=p[0]-x,dz=p[1]-z,len=Math.hypot(dx,dz);
      let valid=len>=4 && len<=(minor?150:750);
      for(let j=start+1;valid && j<i;j++) {
        const [a,b]=points[j],t=((a-x)*dx+(b-z)*dz)/(len*len);
        valid=t>=0 && t<=1 && Math.abs((a-x)*dz-(b-z)*dx)<=2*len;
      }
      if(valid) {
        if(!run.length) {run=[points[start]];runs.push(run);}
        run.push(p);
      } else run=[];
    }
    start=i;
  }
  return runs;
}

// Confirm an existing pedestrian bridge actually reaches two distinct façades.
// Permit small tile quantization and lidar registration offsets, never infer a new route.
export function skywalk(B,points,layer=1) {
  if(!B?.starts || points.length<2) return;
  const ends=[points[0],points.at(-1)];
  const length=Math.hypot(ends[0][0]-ends[1][0],ends[0][1]-ends[1][1]);
  if(length<5 || length>100) return;
  const matches=ends.map(([x,z])=>{
    let best=3, result;
    for(let i=0;i<B.height.length;i++) {
      if(B.height[i]<8 || B.type[i]===2 || B.type[i]===3) continue;
      for(let j=B.starts[i],q=B.starts[i+1]-1;j<B.starts[i+1];q=j++) {
        const a=B.pts[2*q],b=B.pts[2*q+1],dx=B.pts[2*j]-a,dz=B.pts[2*j+1]-b;
        const t=Math.max(0,Math.min(1,((x-a)*dx+(z-b)*dz)/(dx*dx+dz*dz||1)));
        const d=Math.hypot(x-a-t*dx,z-b-t*dz);
        if(d<best) {best=d;result={i,point:[a+t*dx,b+t*dz]};}
      }
    }
    return result;
  });
  const [a,b]=matches;
  if(!a || !b || a.i===b.i) return;
  // Layer expresses vertical order. Constrain higher crossings to the
  // available height of both host facades.
  const floor=Math.max(B.base[a.i],B.base[b.i])+5.3;
  const deck=layer>1 && floor+6<=Math.min(B.base[a.i]+B.height[a.i],B.base[b.i]+B.height[b.i])?floor+3.4:floor;
  if(matches.some(({i})=>deck+2.6>B.base[i]+B.height[i])) return;
  return {start:a.point,end:b.point,deck,ceiling:Math.min(...matches.map(({i})=>B.base[i]+B.height[i]))-2.6};
}

// Sorted samples include both abutments. At duplicate endpoints the first
// sample fixes that vertex and the last sample starts the next interval.
export function deckHeights(anchors,count) {
  const out=new Array(count);
  let i=0;
  for(let k=0;k<count;k++) {
    while(anchors[i][0]<k) i++;
    const [end,b]=anchors[i];
    if(end===k) out[k]=b;
    else {
      const [start,a]=anchors[i-1];
      out[k]=a+(b-a)*(k-start)/(end-start);
    }
  }
  return out;
}

// Shared cross-sections close deck seams at bends. Limit the miter at hairpins.
export function bridgeOffsets(points,halfWidth) {
  const normals=[];
  for(let i=1;i<points.length;i++) {
    const dx=points[i][0]-points[i-1][0],dz=points[i][1]-points[i-1][1];
    const length=Math.hypot(dx,dz);
    normals.push(length>1e-6?[-dz/length,dx/length]:null);
  }
  return points.map((_,i)=>{
    const a=normals[i-1] || normals[i] || [0,1], b=normals[i] || a;
    const x=a[0]+b[0],z=a[1]+b[1],len=Math.hypot(x,z);
    if(len<1e-6) return [a[0]*halfWidth,a[1]*halfWidth];
    const scale=halfWidth*Math.min(1.6,2/len)/len;
    return [x*scale,z*scale];
  });
}
