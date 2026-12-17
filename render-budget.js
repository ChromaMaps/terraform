// Cap backing pixels and overlay size independently of the elevation grid.
export function renderBudget(w,h,dpr,cores,maxTextureSize) {
  const small=w<=760 || cores<=4;
  const pixels=Math.max(1,w*h);
  const still=Math.min(dpr,small?1.5:2,Math.sqrt((small?2000000:5000000)/pixels));
  return {still,moving:Math.min(still,.8,Math.sqrt(900000/pixels)),
    texture:Math.min(maxTextureSize,small?2048:4096)};
}

// Reuse existing positions, normals and UVs. Skip the entire coarse quad
// when it contains a gap, including gaps not touching its four corners.
export function motionIndices({nx,ny,z}) {
  const step=Math.ceil(Math.sqrt((nx-1)*(ny-1)/65000));
  if(step<2) return null;
  const idx=new Uint32Array(6*Math.ceil((nx-1)/step)*Math.ceil((ny-1)/step));
  let n=0;
  for(let y=0;y<ny-1;y+=step) {
    const endY=Math.min(ny-1,y+step);
    column: for(let x=0;x<nx-1;x+=step) {
      const endX=Math.min(nx-1,x+step);
      for(let j=y;j<=endY;j++) for(let i=x;i<=endX;i++)
        if(!Number.isFinite(z[j*nx+i])) continue column;
      const a=y*nx+x,b=y*nx+endX,c=endY*nx+x,d=endY*nx+endX;
      idx[n++]=a;idx[n++]=c;idx[n++]=b;
      idx[n++]=b;idx[n++]=c;idx[n++]=d;
    }
  }
  return n?idx.subarray(0,n):null;
}
