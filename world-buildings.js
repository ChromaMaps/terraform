// NYC Building Footprints reports roof height above ground in feet.
// Accept actual outlines only. Omit placeholders and missing heights.
export function nycRecords(features) {
  const buildings=[];
  for(const feature of features) {
    const {properties:p,geometry}=feature || {};
    if(!p || String(p.feature_code)!=='2100' || !['Polygon','MultiPolygon'].includes(geometry?.type)) continue;
    const polys=geometry.type==='Polygon'?[geometry.coordinates]:geometry.coordinates;
    if(!Array.isArray(polys) || !polys.length || !polys.every(poly=>
      Array.isArray(poly?.[0]) && poly[0].length>=4 && poly[0].every(pt=>
        Array.isArray(pt) && Number.isFinite(pt[0]) && Number.isFinite(pt[1]) &&
        pt[0]>-74.3 && pt[0]<-73.6 && pt[1]>40.4 && pt[1]<41))) continue;
    const height=Number(p.height_roof)*.3048;
    if(!(height>=2 && height<=550)) continue;
    buildings.push({properties:{height,class:'building','@geometry_source':'NYC Building Footprints',
      name:typeof p.name==='string'?p.name:''},toGeoJSON:()=>({geometry})});
  }
  return buildings;
}

export async function newYork(g,corners) {
  if(!g.frame || Math.max(g.frame.width,g.frame.height)>2500) return [];
  const x=corners.map(c=>c[0]),y=corners.map(c=>c[1]);
  const bounds=[Math.max(...y),Math.min(...x),Math.min(...y),Math.max(...x)];
  if(bounds[0]<40.49 || bounds[2]>40.92 || bounds[3]<-74.26 || bounds[1]>-73.69) return [];
  try {
    const box=bounds.map(v=>v.toFixed(6)).join(',');
    const r=await fetch('https://data.cityofnewyork.us/resource/5zhs-2jue.geojson?$where=within_box(the_geom,'+box+')&$limit=1500',
      {signal:AbortSignal.timeout(4500)});
    if(!r.ok) throw Error('NYC unavailable');
    const {features}=await r.json();
    const records=nycRecords(features);
    records.truncated=features.length===1500;
    return records;
  } catch {return Object.assign([],{incomplete:true});}
}
