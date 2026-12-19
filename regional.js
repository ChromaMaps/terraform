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
// Geographic guards for direct open government lidar DSMs (zero requests outside coverage).
export const inCH=f=>f.lat>=45.8 && f.lat<=47.9 && f.lon>=5.9 && f.lon<=10.6;
export const inNZ=f=>f.lat>=-47.5 && f.lat<=-34.0 && f.lon>=166.3 && f.lon<=179.0;
export const inNL=f=>f.lat>=50.7 && f.lat<=53.6 && f.lon>=3.3 && f.lon<=7.3 && !(f.lat<51.38 && f.lon<5.55) && !(f.lat<51.85 && f.lon>6.2);
export const inBE=f=>f.lat>=50.65 && f.lat<=51.55 && f.lon>=2.5 && f.lon<=5.95;
export const inNRW=f=>f.lat>=50.3 && f.lat<=52.55 && f.lon>=5.85 && f.lon<=9.5;
export const inNI=f=>f.lat>=51.3 && f.lat<=53.9 && f.lon>=6.65 && f.lon<=11.6;
export const inFR=f=>f.lat>=41.3 && f.lat<=51.1 && f.lon>=-5.2 && f.lon<=9.6;
export const inNO=f=>f.lat>=57.9 && f.lat<=71.2 && f.lon>=4.5 && f.lon<=31.2;
export const inCZ=f=>f.lat>=48.55 && f.lat<=51.06 && f.lon>=12.09 && f.lon<=18.87;
// Ordered DSM provider keys for a frame; smaller national/state extents come before France so border sites try them first.
export function dsmCandidates(f) {
  if(!f) return [];
  const out=[];
  if(inCH(f)) out.push('ch');
  if(inNL(f)) out.push('nl');
  if(inBE(f)) out.push('be');
  if(inNI(f) && (f.lat>52.5 || f.lon>9.4)) out.push('de_ni');
  if(inNRW(f)) out.push('de_nrw');
  if(inNI(f) && !out.includes('de_ni')) out.push('de_ni');
  if(inCZ(f)) out.push('cz');
  if(inFR(f)) out.push('fr');
  if(inNO(f)) out.push('no');
  if(inNZ(f)) out.push('nz');
  return out;
}
export const DSM_LABELS={
  ch:'swisstopo swissSURFACE3D',
  nl:'PDOK AHN 0.5 m DSM',
  be:'Digitaal Vlaanderen DHMV II',
  de_nrw:'Geobasis NRW DOM1',
  de_ni:'LGLN Niedersachsen DOM1',
  cz:'ČÚZK DMP OK 0.5 m',
  fr:'IGN LiDAR HD MNS',
  no:'Kartverket NHM DOM',
  nz:'LINZ 1 m DSM',
};
export const DSM_RES={ch:0.5,nl:0.5,be:1,de_nrw:1,de_ni:1,cz:0.5,fr:0.5,no:1,nz:1};
export function dsmCoverage(f,hasNRCan=false) {
  if(hasNRCan) return {dsm:'NRCan HRDEM',dsmRes:null};
  const c=dsmCandidates(f);
  return c.length ? {dsm:DSM_LABELS[c[0]],dsmRes:DSM_RES[c[0]]} : {dsm:'',dsmRes:null};
}
export function wcsDsmUrl(kind,box,w,h) {
  const [x0,y0,x1,y1]=box.map(v=>+v.toFixed(kind==='fr_hi'?6:1));
  if(kind==='nl')
    return `https://service.pdok.nl/rws/actueel-hoogtebestand-nederland/wcs/v1_0?service=WCS&version=2.0.1&request=GetCoverage&coverageId=dsm_05m&subset=X(${x0},${x1})&subset=Y(${y0},${y1})&scaleSize=X(${w}),Y(${h})&format=image/tiff`;
  if(kind==='be')
    return `https://geo.api.vlaanderen.be/DHMV/wcs?service=WCS&version=1.0.0&request=GetCoverage&coverage=DHMVII_DSM_1m&crs=EPSG:31370&bbox=${x0},${y0},${x1},${y1}&width=${w}&height=${h}&format=GeoTIFF`;
  if(kind==='de_nrw')
    return `https://www.wcs.nrw.de/geobasis/wcs_nw_dom?SERVICE=WCS&VERSION=2.0.1&REQUEST=GetCoverage&COVERAGEID=nw_dom&FORMAT=image/tiff&SUBSET=x(${x0},${x1})&SUBSET=y(${y0},${y1})&SCALESIZE=x(${w}),y(${h})`;
  if(kind==='de_ni')
    return `https://opendata.geoservices.lgln.niedersachsen.de/dom_wcs?SERVICE=WCS&VERSION=2.0.1&REQUEST=GetCoverage&COVERAGEID=ni_dom1&FORMAT=image/tiff&SUBSET=x(${x0},${x1})&SUBSET=y(${y0},${y1})&SCALESIZE=x(${w}),y(${h})`;
  if(kind==='cz')
    return `https://ags.cuzk.gov.cz/arcgis2/rest/services/dmp/ImageServer/exportImage?bbox=${x0},${y0},${x1},${y1}&bboxSR=3857&imageSR=3857&size=${w},${h}&format=tiff&pixelType=F32&f=image`;
  if(kind==='cz_1g')
    return `https://ags.cuzk.gov.cz/arcgis2/rest/services/dmp1g/ImageServer/exportImage?bbox=${x0},${y0},${x1},${y1}&bboxSR=3857&imageSR=3857&size=${w},${h}&format=tiff&pixelType=F32&f=image`;
  if(kind==='fr')
    return `https://data.geopf.fr/wms-r/wms?service=WMS&version=1.3.0&request=GetMap&layers=IGNF_LIDAR-HD_MNS_ELEVATION.ELEVATIONGRIDCOVERAGE.LAMB93&styles=&crs=EPSG:2154&bbox=${x0},${y0},${x1},${y1}&width=${w}&height=${h}&format=image/geotiff`;
  if(kind==='fr_hi')
    return `https://data.geopf.fr/wms-r/wms?service=WMS&version=1.3.0&request=GetMap&layers=ELEVATION.ELEVATIONGRIDCOVERAGE.HIGHRES.MNS&styles=&crs=EPSG:4326&bbox=${y0},${x0},${y1},${x1}&width=${w}&height=${h}&format=image/geotiff`;
  if(kind==='no')
    return `https://wcs.geonorge.no/skwms1/wcs.hoyde-dom-nhm-25833?service=WCS&version=1.0.0&request=GetCoverage&coverage=nhm_dom_topo_25833&crs=EPSG:25833&bbox=${x0},${y0},${x1},${y1}&width=${w}&height=${h}&format=GeoTIFF`;
  return null;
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
