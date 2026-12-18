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

// A flat 8x8 block can share a fan of 32 triangles instead of 128.
// Keep every perimeter sample so adjacent full-resolution blocks meet exactly.
// Bounding residuals against one plane limits the surface difference to 2 m.
export function overviewIndices({nx,ny,z},fullCount) {
  const side=8, simple=new Set();
  let count=fullCount;
  for(let y=0;y+side<ny;y+=side) {
    block: for(let x=0;x+side<nx;x+=side) {
      const k=y*nx+x, h=z[k], dx=(z[k+side]-h)/side, dy=(z[k+side*nx]-h)/side;
      for(let j=0;j<=side;j++) for(let i=0;i<=side;i++)
        if(!(Math.abs(z[k+j*nx+i]-h-dx*i-dy*j)<=1)) continue block;
      simple.add(k);
      count-=3*(2*side*side-4*side);
    }
  }
  if(count>=fullCount*.85) return null;
  const out=new Uint32Array(count);
  let n=0;
  function tri(a,b,c) {out[n++]=a;out[n++]=b;out[n++]=c;}
  for(let y=0;y<ny-1;y+=side) for(let x=0;x<nx-1;x+=side) {
    const k=y*nx+x;
    if(simple.has(k)) {
      const mid=k+side/2*(nx+1);
      for(let i=0;i<side;i++) {
        const top=k+i, bottom=top+side*nx, left=k+i*nx, right=left+side;
        tri(mid,top+1,top); tri(mid,bottom,bottom+1);
        tri(mid,left,left+nx); tri(mid,right+nx,right);
      }
    } else {
      for(let j=y;j<Math.min(y+side,ny-1);j++) for(let i=x;i<Math.min(x+side,nx-1);i++) {
        const a=j*nx+i,b=a+1,c=a+nx,d=c+1;
        if(Number.isFinite(z[a]+z[b]+z[c]+z[d])) {tri(a,c,b);tri(b,c,d);}
      }
    }
  }
  return n===count ? out : null;
}

// Reduce only the moving framebuffer after sustained slow frames. Hold the
// smaller size until the camera settles to avoid repeated buffer allocations.
export function motionScale(pixels,moving,slowFrames,current,verySlow=0) {
  if(!moving) return pixels.still;
  if(slowFrames<2) return Math.min(current,pixels.moving);
  const scale=verySlow>=2 ? .625 : .75;
  return Math.min(current,pixels.moving,Math.max(.5,pixels.moving*scale));
}
