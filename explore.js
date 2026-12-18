import {neighbourhood,SIDE} from './city-stream.js?v=2.1.0';
import {paintLayers} from './terrain-paint.js?v=2.1.0';

// A zoom or orbit alone must never clear a loaded neighbourhood. Only an
// explicit request or enabled following can replace the selected area.
export function selectedArea(grid,x,z,span,wanted,follow,loadHere) {
  if(wanted && !follow && !loadHere) return wanted;
  return neighbourhood(grid,x,z,loadHere?960:span,loadHere?null:wanted) || wanted;
}

export function mapPosition(width,depth,x,z) {
  const size=Math.max(width,depth);
  return [.5+x/size,.5+z/size];
}

// A north-up inset rendered from the same map data as the 3D view.
// Cache the background. Camera changes only redraw the two indicators.
export function locator(canvas,move) {
  const ctx=canvas.getContext('2d'), size=canvas.width;
  const base=document.createElement('canvas');
  base.width=base.height=size;
  let current=null, span=0;
  canvas.onclick=e=>{
    if(!span) return;
    const r=canvas.getBoundingClientRect();
    move(((e.clientX-r.left)/r.width-.5)*span,((e.clientY-r.top)/r.height-.5)*span);
  };
  function border(area,colour,dash) {
    if(!area) return;
    const side=SIDE*size/span;
    ctx.strokeStyle=colour;
    ctx.lineWidth=4;
    ctx.setLineDash(dash);
    ctx.strokeRect(size/2+area.x*size/span-side/2,size/2+area.z*size/span-side/2,side,side);
  }
  return (model,target)=>{
    if(!model) {current=null;span=0;return;}
    const {width,depth}=model.m, lines=model.ctx?.lines;
    span=Math.max(width,depth);
    if(current!==lines) {
      current=lines;
      const c=base.getContext('2d'),k=size/span;
      c.save();
      c.fillStyle='#ced8da';c.fillRect(0,0,size,size);
      c.setTransform(k,0,0,k,size/2,size/2);
      c.beginPath();
      if(model.g.frame.shape==='circle') c.arc(0,0,width/2,0,Math.PI*2);
      else c.rect(-width/2,-depth/2,width,depth);
      c.clip();
      c.fillStyle='#f4f3e9';c.fillRect(-width/2,-depth/2,width,depth);
      if(lines?.lp) paintLayers(c,{water:true,landuse:true,roads:true},lines);
      c.restore();
    }
    ctx.drawImage(base,0,0);
    ctx.save();
    border(model.cityLoaded,'#00665b',[]);
    if(model.cityWanted?.key!==model.cityActive) border(model.cityWanted,'#b26008',[9,5]);
    ctx.setLineDash([]);
    const [u,v]=mapPosition(width,depth,target.x,target.z);
    const at=a=>Math.min(size-8,Math.max(8,a*size));
    ctx.beginPath();ctx.arc(at(u),at(v),8,0,Math.PI*2);
    ctx.fillStyle='#182939';ctx.fill();ctx.strokeStyle='white';ctx.lineWidth=3;ctx.stroke();
    ctx.restore();
  };
}
