// Track data is horizontal only. A layer is an ordering hint, never metres.
export function intersectsOsaka(corners) {
  const x=corners.map(p=>p[0]), y=corners.map(p=>p[1]);
  return Math.max(...x)>=135.4296 && Math.min(...x)<=135.4364 &&
         Math.max(...y)>=34.663 && Math.min(...y)<=34.6694;
}

// Match only shared end nodes. Separate crossing ways do not imply a junction.
export function liveRoutes(elements) {
  const ways=[], seen=new Set(), ends=new Map();
  let vertices=0;
  for(const e of elements || []) {
    if(e.type!=='way' || e.tags?.roller_coaster!=='track' || seen.has(e.id) ||
       e.tags.area==='yes' || !e.nodes || e.nodes.length<2 || e.geometry?.length!==e.nodes.length) continue;
    if(e.geometry.some(p=>!Number.isFinite(p?.lon)||!Number.isFinite(p?.lat))) continue;
    if((vertices+=e.nodes.length)>12000) break;
    seen.add(e.id);
    const w={id:e.id, name:e.tags['name:en'] || e.tags.name || '', ends:[e.nodes[0],e.nodes.at(-1)],
      tunnel:['yes','building_passage'].includes(e.tags.tunnel), layer:Number(e.tags.layer)||0,
      points:e.geometry.map(p=>[p.lon,p.lat])};
    ways.push(w);
    for(const id of w.ends) {
      if(!ends.has(id)) ends.set(id,[]);
      ends.get(id).push(w);
    }
  }
  const rides=[];
  for(const w of ways) {
    if(w.ride!=null) continue;
    const stack=[w], names=new Set();
    while(stack.length) {
      const part=stack.pop();
      if(part.ride!=null) continue;
      part.ride=rides.length;
      if(part.name) names.add(part.name);
      for(const id of part.ends) stack.push(...ends.get(id));
    }
    rides.push({name:names.size===1?[...names][0]:'Track group '+(rides.length+1)});
  }
  return {ways,rides};
}

// Sample each way independently. Invalid terrain, a cropped frame or a tunnel
// dash splits the drawing. Never connect the ends of disjoint pieces.
export function projectRoutes(data,loc,ground) {
  const rides=data.rides.map(({name})=>({name,parts:[],distance:0}));
  let budget=35000;
  for(const way of data.ways) {
    const ride=rides[way.ride], segments=[];
    let previous=null, phase=0;
    const points=way.points.map(p=>loc(...p));
    for(let i=1;i<points.length;i++) {
      const [x,z]=points[i-1], dx=points[i][0]-x,dz=points[i][1]-z;
      const length=Math.hypot(dx,dz);
      if(!Number.isFinite(length) || length>1500) {previous=null;continue;}
      const count=Math.ceil(length/1.5);
      for(let j=0;j<=count;j++) {
        if(--budget<0) return rides.filter(r=>r.parts.length);
        const a=x+dx*j/(count||1),b=z+dz*j/(count||1),h=ground(a,b);
        if(!Number.isFinite(h)) {previous=null;continue;}
        const point=[a,h+.35,b];
        if(previous) {
          const size=Math.hypot(a-previous[0],b-previous[2]);
          if(size>.001) {
            ride.distance+=size;
            if(!way.tunnel || phase%12<7) segments.push(...previous,...point);
            phase+=size;
          }
        }
        previous=point;
      }
    }
    if(segments.length) ride.parts.push({id:way.id,tunnel:way.tunnel,layer:way.layer,segments});
  }
  return rides.filter(r=>r.parts.length);
}
