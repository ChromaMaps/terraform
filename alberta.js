// City models use NAD83 UTM, in the same zones as the terrain grid.
// Local file indices are compiled from the city extracts by tools/pack-buildings.py.
import {mapLimited} from './regional.js?v=5.13.1';
import {inside} from './building-data.js?v=5.13.1';
import {blocks,surfaces} from './ab-index.js?v=5.13.1';

const landmarks={
  'edm-28755-1':['Rogers Place','arena','stadium'],
  'edm-28755-3':['JW Marriott Edmonton ICE District & Residences','jw','hotel'],
  'edm-40212-0':['Stantec Tower','stantec','mixed use'],
  'edm-47527-0':['EPCOR Tower','epcor','office'],
  'edm-30389-0':['Bell Tower','bell','office'],
  'edm-47670-0':['Edmonton City Hall','hall','civic'],
  'edm-47629-0':['Art Gallery of Alberta','gallery','gallery'],
  'edm-47634-0':['Royal Alberta Museum','museum','museum'],
  'edm-266721-0':['Muttart Conservatory','glass','conservatory'],
  'yyc-361363-0':['The Bow','bow','office'],
  'yyc-169157-0':['Brookfield Place','brook','office'],
  'yyc-451707-0':['Calgary Central Library','library','library'],
  'yyc-318359-0':['TELUS Sky','telus','mixed use']
};
const intersects=(g,x,y,w,h)=>x<g.x0+g.nx*g.cell && x+w>=g.x0 && y>=g.y0-g.ny*g.cell && y-h<g.y0;
export function cityBlocks(g) {
  return blocks.filter(([zone,x,y])=>zone===g.zone && intersects(g,x*512,(y+1)*512,512,512));
}
const file=name=>new URL('./data/ab/'+name+'?v=5.13.1',import.meta.url);
async function request(url,wait=4500) {
  const res=await fetch(url,{signal:AbortSignal.timeout(wait)});
  if(!res.ok) throw Error('City data unavailable');
  return res;
}

export async function municipalMeshes(g) {
  let complete=true;
  const layers=await mapLimited(cityBlocks(g),4,async ([zone,x,y])=>{
    const city=zone===12?'edm':'yyc';
    try {
      const data=await (await request(file(city+'-'+x+'-'+y+'.json'))).json();
      return Object.entries(data).map(([id,b])=>{
        const x=b.o[0]-g.x0-g.cell*g.nx/2,z=g.y0-g.cell*g.ny/2-b.o[1];
        const [name,key,kind]=landmarks[id] || [];
        return {properties:{id,name,key,class:kind,height:b.h/100,
            '@geometry_source':zone===12?'Edmonton 3D 2019':'Calgary 3D · Jan 2023 edition'},
          ring:b.r.map(([a,c])=>[x+a/100,z-c/100]),mesh:{x,z,p:b.p,f:b.f,roof:b.roof}};
      });
    } catch {complete=false;return [];}
  });
  const result=layers.flat();
  if(!complete) result.incomplete=true;
  return result;
}

// Difference of paired full-feature and bare-earth surveys, in centimetres.
// Anchor to the user's local ground. Nodata and cells outside the pilot retain
// their existing DSM. Never mutate a cached federal surface or the terrain.
export async function surveySurface(g,original) {
  const selected=g.zone===12?surfaces.filter(([,x,y,w,h])=>intersects(g,x,y,w,h)):[];
  let dsm=original,count=0;
  const loaded=[];
  await Promise.all(selected.map(async ([name,x,y,w,h])=>{
    try {
      const res=await request(file(name+'.gzbin'));
      const stream=res.body.pipeThrough(new DecompressionStream('gzip'));
      const a=new Uint16Array(await new Response(stream).arrayBuffer());
      if(a.length!==w*h) return;
      const i0=Math.max(0,Math.floor((x-g.x0)/g.cell)),j0=Math.max(0,Math.floor((g.y0-y)/g.cell));
      let used=false;
      for(let j=j0;j<g.ny;j++) {
        const row=Math.floor(y-g.y0+(j+.5)*g.cell);
        if(row>=h) break;
        if(row<0) continue;
        for(let i=i0;i<g.nx;i++) {
          const col=Math.floor(g.x0-x+(i+.5)*g.cell);
          if(col>=w) break;
          const k=j*g.nx+i,v=a[row*w+col];
          if(col<0 || v===65535 || !Number.isFinite(g.z[k])) continue;
          if(dsm===original) dsm=original?.slice() || new Float32Array(g.z.length).fill(NaN);
          dsm[k]=g.z[k]+v/100;
          used=true;
        }
      }
      if(used) {count++;loaded.push(name);}
    } catch { /* The national surface remains usable independently. */ }
  }));
  return {dsm,count,coverage:loaded.sort().join()};
}

export async function edmontonInventory(corners,loc) {
  const xs=corners.map(p=>p[0]),ys=corners.map(p=>p[1]);
  const l=Math.min(...xs),r=Math.max(...xs),s=Math.min(...ys),n=Math.max(...ys);
  if(r< -113.75 || l> -113.24 || n<53.33 || s>53.73) return {};
  let incomplete=false;
  async function rows(id,fields,where,order) {
    const query=new URLSearchParams({$select:'latitude,longitude,'+fields,$where:where,$limit:6000,$order:order});
    try {
      const data=await (await request('https://data.edmonton.ca/resource/'+id+'.json?'+query,9000)).json();   // nothing waits for these: buildings show first
      return data.filter(d=>Number.isFinite(+d.longitude)&&Number.isFinite(+d.latitude))
        .map(d=>[...loc(+d.longitude,+d.latitude),d]);
    } catch {incomplete=true;return [];}
  }
  const lrt=r> -113.51 && l< -113.48 && n>53.542 && s<53.552
    ? request(file('lrt.json')).then(res=>res.json()).then(data=>data.ways.map(w=>({...w,p:w.p.map(pt=>loc(...pt))}))).catch(()=>{incomplete=true;return [];}) : [];
  const [trees,addresses,transit]=await Promise.all([
    rows('eecg-fc54','species,diameter_breast_height','within_box(geometry_point,'+[n,l,s,r]+')','id'),
    rows('ut27-nrpn','house_number,street_name',`latitude between ${s} and ${n} AND longitude between ${l} and ${r} AND status='OFFICIAL' AND object_type='PARCEL'`,'record_id'),lrt
  ]);
  const index=new Map();
  for(const [x,z,d] of addresses) {
    if(!d.house_number||!d.street_name) continue;
    const key=Math.floor(x/64)+','+Math.floor(z/64);
    if(!index.has(key)) index.set(key,[]);
    index.get(key).push([x,z,d.house_number+' '+d.street_name]);
  }
  return {incomplete,transit,trees:trees.map(([x,z,d])=>[x,z,d.species,+d.diameter_breast_height||0]),index};
}

export function parcelAddress(index,keys,ring) {
  if(!index) return;
  const found=new Set();
  for(const key of keys) for(const [x,z,label] of index.get(key)||[]) {
    if(inside(ring,x,z)) found.add(label);
  }
  if(found.size===1) return [...found][0];
}
