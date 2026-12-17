// Dimensions are metres. Preserve city-level detail at and below the old limit.
export const regional=f=>Math.max(f.width,f.height)>5000;
export const japan=f=>f.lat>=24 && f.lat<=46 && f.lon>=122 && f.lon<=146;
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
