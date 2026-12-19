// Dimensions are metres. Preserve city-level detail at and below the old limit.
export const regional=f=>Math.max(f.width,f.height)>5000;
export const japan=f=>f.lat>=24 && f.lat<=46 && f.lon>=122 && f.lon<=146;
export const GSI_LAYERS=[
  {id:'gsi1',path:'dem1a_png',z:17,res:1,lidar:true,label:'GSI Japan DEM1A · 1 m',via:'GSI DEM1A z17'},
  {id:'gsi5',path:'dem5a_png',z:15,res:5,lidar:true,label:'GSI Japan DEM5A · 5 m',via:'GSI DEM5A z15'},
  {id:'gsi',path:'dem_png',z:14,res:10,lidar:false,label:'GSI Japan DEM10B · 10 m',via:'GSI DEM10B z14'},
];
export function gsiTileSpan(f,z) {
  const tileM=40075017*Math.cos(f.lat*Math.PI/180)/2**z;
  return (Math.ceil(f.width/tileM)+1)*(Math.ceil(f.height/tileM)+1);
}
// NZTopo50 1:50,000 sheet IDs intersecting an NZTM2000 (EPSG:2193) box [e0, n0, e1, n1].
// Each sheet is 24 km east x 36 km north; row letters use the 24-letter alphabet without I or O.
const NZ_ALPHA='ABCDEFGHJKLMNPQRSTUVWXYZ';
export function nzTopoSheets(e0,n0,e1,n1) {
  const c0=Math.floor((e0-988000)/24000), c1=Math.floor((e1-988000)/24000);
  const r0=Math.floor((6810000-n1)/36000), r1=Math.floor((6810000-n0)/36000);
  const out=[];
  for(let r=r0;r<=r1;r++) {
    if(r<0 || r>=NZ_ALPHA.length*NZ_ALPHA.length) continue;
    const row=NZ_ALPHA[Math.floor(r/NZ_ALPHA.length)]+NZ_ALPHA[r%NZ_ALPHA.length];
    for(let c=c0;c<=c1;c++) if(c>=0 && c<=99) out.push(row+String(c).padStart(2,'0'));
  }
  return out;
}
export function regionPlan(f,maxCells,preview=false) {
  const span=Math.max(f.width,f.height);
  const limit=preview?160:Math.min(1600,maxCells);
  const cell=Math.max(preview?80:maxCells>1024?10:20,Math.ceil(span/limit));
  const metres=40075017*Math.cos(f.lat*Math.PI/180);
  // Limit the bounding square to roughly four tiles across, including at high latitudes.
  const zoom=Math.min(preview?10:maxCells>1024?13:12,Math.floor(Math.log2(4*metres/span)));
  return {cell,zoom,nx:Math.round(f.width/cell),ny:Math.round(f.height/cell)};
}
export function gsiHeight(r,g,b) {
  const code=r*65536+g*256+b;
  if(code===8388608) return NaN;
  return (code>=8388608 ? code-16777216 : code)/100;
}
export async function mapLimited(items,limit,job) {
  let next=0;
  const result=new Array(items.length);
  await Promise.all(Array.from({length:Math.min(limit,items.length)},async()=>{
    while(next<items.length) {
      const i=next++;
      result[i]=await job(items[i]);
    }
  }));
  return result;
}
