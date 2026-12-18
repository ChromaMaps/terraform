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
export function motionIndices({nx,ny,z},budget=65000) {
  const step=Math.ceil(Math.sqrt((nx-1)*(ny-1)/budget));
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

// Coarser wide-orbit terrain only for complete local grids. Measure residuals
// against both triangles so the viewer can reject it when relief is visible.
export function wideMotion(g) {
  const {nx,ny,z,cell}=g;
  const step=Math.ceil(Math.sqrt((nx-1)*(ny-1)/14000));
  if(nx*ny<90000 || step*cell>16 || !z.every(Number.isFinite)) return null;
  let error=0;
  for(let y=0;y<ny-1;y+=step) for(let x=0;x<nx-1;x+=step) {
    const r=Math.min(x+step,nx-1), b=Math.min(y+step,ny-1);
    const a=z[y*nx+x],ne=z[y*nx+r],sw=z[b*nx+x],se=z[b*nx+r];
    for(let j=y;j<=b;j++) for(let i=x;i<=r;i++) {
      const u=(i-x)/(r-x),v=(j-y)/(b-y);
      const h=u+v<=1 ? a+(ne-a)*u+(sw-a)*v : se+(sw-se)*(1-u)+(ne-se)*(1-v);
      error=Math.max(error,Math.abs(z[j*nx+i]-h));
      if(error>12) return null;
    }
  }
  return {index:motionIndices(g,14000),error};
}
