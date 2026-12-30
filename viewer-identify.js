import * as THREE from 'three';
import { $, fmt } from './app-shared.js?v=5.61.0';
import { fromUTM } from './terrain-core.js?v=5.61.0';
import { groundFeature } from './map-tools.js?v=5.61.0';
import { trackTap } from './pointer-tap.js?v=5.61.0';

export const KIND_NAME = { lattice: 'communication tower', mast: 'mast', chimney: 'chimney', watertower: 'water tower', wind: 'wind turbine', tower: 'tower', wheel: 'observation wheel' };

export function bindIdentify(canvas,{state,layers,isReal,status,groundAt,selectPipe,disposeSel,pickOwn,insarAt,pickHazard}) {
  const ray = new THREE.Raycaster(); ray.params.Line2 = { threshold: 8 };
  const card=$('featureCard');
  $('closeFeature').onclick=()=>card.hidden=true;
  function describe(point,title,detail,sep=' · ') {
    const {M}=state();
    if(M.sel) disposeSel();
    const g=M.g;
    const [lon,lat]=fromUTM(g.zone,g.x0+g.nx*g.cell/2+point.x,g.y0-g.ny*g.cell/2-point.z);
    card.querySelector('strong').textContent=title;
    card.querySelector('div').textContent=[detail,lat.toFixed(5)+', '+lon.toFixed(5)].filter(Boolean).join(sep);
    card.hidden=false;
    dispatchEvent(new CustomEvent('spot',{detail:[point.x,point.z]}));   // the maps beside the model show the same place
  }
  function pickBuilding({M,compareOn,planeL}) {
    if(!layers.buildings || !M.ctx) return;
    const targets=[M.bld,...M.structs||[],...M.details||[],...(M.polyfork?.visible ? M.polyfork.children : [])].filter(o=>o?.visible && o.parent?.visible!==false);
    const hit=ray.intersectObjects(targets,true).find(h=>!compareOn || planeL.distanceToPoint(h.point)>=0);
    if(!hit) return;
    if(hit.object===M.bld) {
      const B=M.ctx.buildings,i=M.bldWho[hit.face.a],info=B.info?.[i];
      const kind=String(info?.kind || 'Structure').replaceAll('_',' ');
      return [hit.point,info?.name || 'Unnamed '+kind.toLowerCase(),
        [info?.name && kind,info?.address && 'Parcel · '+info.address,fmt(info?.height || B.height[i],1)+' m ('+(info?.basis || 'lidar')+')',info?.source || 'Lidar',info?.nameSource && 'Name · '+info.nameSource,isReal() && B.styles?.[i]!==9 && B.type[i]!==2 && 'Estimated façade',isReal() && B.meshes?.[i]?.roof && (B.landmark?.[i]==='arena' ? 'Illustrative roof, glazing & bridge · NRCan HRDEM 1 m & Edmonton 2025 lidar' : 'Illustrative roof · Edmonton 2025 lidar')].filter(Boolean).join(' · ')];
    }
    let root=hit.object;
    while(root.parent && !targets.includes(root)) root=root.parent;
    const st=root.userData;
    if (st.kind === 'wind' && st.src === 'NRCan Wind Turbine Database') {
      const cap = st.kw ? (st.kw >= 1000 ? fmt(st.kw / 1000, 1) + ' MW' : fmt(st.kw) + ' kW') : '';
      return [hit.point, [st.name, st.id].filter(Boolean).join(' · '),
        [st.spec, cap, `${fmt(st.hub)} m hub, ${fmt(st.d)} m rotor`, st.year, st.src].filter(Boolean).join(' · ')];
    }
    return [hit.point,st.name || KIND_NAME[st.kind] || 'Structure',
      [st.h && fmt(st.h,1)+' m ('+st.from+')',st.profile||st.key||st.wheelKey?'Illustrative landmark':st.src].filter(Boolean).join(' · ')];
  }
  const tap=trackTap();
  canvas.addEventListener('pointerdown',tap.start);
  canvas.addEventListener('pointercancel',tap.cancel);
  canvas.addEventListener('pointermove',tap.move);
  canvas.addEventListener('pointerup', e => {
    if (!tap.end(e)) return;
    const current=state(), {M,cam,compareOn,planeL,xray}=current;
    if (!M || M.preview || current.sheets) return;                             // the contour sheets have their own label
    const r=canvas.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2((e.clientX-r.left)/r.width*2-1,-(e.clientY-r.top)/r.height*2+1),cam);
    ray.camera=cam;
    card.hidden=true;
    const own=pickOwn(e.clientX-r.left,e.clientY-r.top,ray);
    if(own) return describe(...own,'\n');
    const haz=pickHazard?.(ray,{compareOn,planeL});
    if(haz) return describe(...haz);
    if(M.power?.marks?.visible) {
      const mark=ray.intersectObject(M.power.marks).find(h=>!compareOn || planeL.distanceToPoint(h.point)>=0);
      if(mark) {
        const c=M.power.cross[mark.instanceId];
        return describe(mark.point,c.name || 'Watercourse',[c.line.name || 'Power line',c.line.v && c.line.v/1000+' kV','Overhead crossing'].filter(Boolean).join(' · '));
      }
    }
    if(M.rides?.models) {
      const models=M.rides.models.children.filter(o=>o.visible);
      const hit=ray.intersectObjects(models,true).find(h=>!compareOn || planeL.distanceToPoint(h.point)>=0);
      if(hit) {
        let root=hit.object;
        while(root.parent && !models.includes(root)) root=root.parent;
        const st=root.userData;
        return describe(hit.point,st.name,'Illustrative 3D track · Height and banking estimated · OSM way '+st.id);
      }
    }
    if(M.rides?.ink.visible) {
      const hit=ray.intersectObject(M.rides.ink)[0];
      const owner=M.rides.owners[hit?.faceIndex];
      if(owner) {
        const {route,part}=owner;
        const type=part.tunnel?'Tunnel':'Track';
        return describe(hit.pointOnLine || hit.point,route.name,
          `${type} · ${fmt(route.distance)} m of mapped route in frame · Height unknown · OSM way ${part.id}`);
      }
    }
    const building=pickBuilding(current);
    if(building) return describe(...building);
    const pipe=M.pipes?.line.visible && ray.intersectObject(M.pipes.line).find(h=>!compareOn || planeL.distanceToPoint(h.point)>=0);
    if(pipe && pipe.faceIndex!=null) return selectPipe(M.pipes.segKey[pipe.faceIndex]);
    if(M.sel) disposeSel();
    const hit=ray.intersectObjects(M.patchMesh?[M.patchMesh,M.mesh]:[M.mesh])[0];
    if(!hit || (compareOn && planeL.distanceToPoint(hit.point)<0)) return;
    const {x,z}=hit.point;
    const feature=M.ctx?.lines ? groundFeature(M.ctx.lines,x,z,isReal() && !xray?{...layers,tunnels:false}:layers) : null;
    const ins=insarAt?.(x,z);
    const [title,detail]=feature || ['Terrain',fmt(groundAt(x,z)+M.g.zmin,1)+' m elevation'];
    describe(hit.point,title,[detail,ins].filter(Boolean).join(' · '));
  });
  return card;
}
