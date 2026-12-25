// Konohana buildings from MLIT PLATEAU CityGML via LoD2 3D Tiles.
// Coordinates are UTM 53N + centimetre offsets, heights relative to each base.
export async function plateauBuildings(g) {
  if(g.zone!==153) return [];
  const f=g.frame;
  if(!f || Math.abs(f.lon-135.433)>.006+f.width/160000 || Math.abs(f.lat-34.666)>.005+f.height/200000) return [];
  try {
    const r=await fetch(new URL('./data/konohana.json?v=5.20.0',import.meta.url),{signal:AbortSignal.timeout(5000)});
    if(!r.ok) return [];
    return Object.entries(await r.json()).flatMap(([id,b])=>{
      const x=b.o[0]-g.x0-g.cell*g.nx/2,z=g.y0-g.cell*g.ny/2-b.o[1];
      if(Math.abs(x)>f.width/2+300 || Math.abs(z)>f.height/2+300) return [];
      return [{properties:{id,height:b.h/100,name:b.name,num_floors:b.levels,'@geometry_source':'MLIT PLATEAU 2025'},
        ring:b.r.map(([a,c])=>[x+a/100,z-c/100]),mesh:{x,z,p:b.p,f:b.f}}];
    });
  } catch {return [];}
}
