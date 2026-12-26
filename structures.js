import * as THREE from 'three';
import {profile,rise} from './profiles.js?v=5.21.0';
import {groundFeature,waterAt} from './map-tools.js?v=5.21.0';
import {inside} from './building-data.js?v=5.21.0';

const v=(x,y,z)=>new THREE.Vector3(x,y,z);
const up=v(0,1,0);

// One draw per material and cross section. Instanced parts share unit meshes.
function kit() {
  const bins=new Map();
  function beam(a,b,w,color,depth=0) {
    const axis=b.clone().sub(a),len=axis.length();
    if(!Number.isFinite(len)||len<.01) return;
    const key=color+':'+!!depth;
    if(!bins.has(key)) bins.set(key,{color,depth,matrices:[]});
    bins.get(key).matrices.push(new THREE.Matrix4().compose(
      a.clone().lerp(b,.5),new THREE.Quaternion().setFromUnitVectors(up,axis.normalize()),v(w,len,depth||w)));
  }
  function finish() {
    const group=new THREE.Group();
    for(const {color,depth,matrices} of bins.values()) {
      const geometry=depth?new THREE.BoxGeometry():new THREE.CylinderGeometry(.5,.5,1,7);
      const material=new THREE.MeshStandardMaterial({color,roughness:.52,metalness:.18});
      const mesh=new THREE.InstancedMesh(geometry,material,matrices.length);
      matrices.forEach((m,i)=>mesh.setMatrixAt(i,m));
      mesh.instanceMatrix.needsUpdate=true;
      mesh.computeBoundingSphere();
      mesh.castShadow=mesh.receiveShadow=true;
      group.add(mesh);
    }
    return group;
  }
  return {beam,finish};
}

export function removeKit(group) {
  if(!group) return;
  group.removeFromParent();
  group.traverse(m=>{m.geometry?.dispose();m.material?.dispose();m.dispose?.();});
}

function exclusions(ctx) {
  const B=ctx.buildings, rings=[];
  for(let i=0;i<(B?.height?.length||0);i++) {
    const points=[];
    for(let j=B.starts[i];j<B.starts[i+1];j++) points.push([B.pts[j*2],B.pts[j*2+1]]);
    const x=points.map(a=>a[0]),z=points.map(a=>a[1]);
    rings.push({points,l:Math.min(...x),r:Math.max(...x),t:Math.min(...z),b:Math.max(...z)});
  }
  return (x,z)=>rings.some(q=>x>=q.l&&x<=q.r&&z>=q.t&&z<=q.b&&inside(q.points,x,z))
    ||waterAt(ctx.lines,x,z)||groundFeature(ctx.lines,x,z,{roads:true,rails:true,water:true});
}

export function coasters(ctx,ground,scale) {
  const result=new THREE.Group(), blocked=exclusions(ctx);
  for(const way of ctx.structs.tracks.ways) {
    const anchors=profile(way);
    if(!anchors) continue;
    const points=way.points.map(([x,z])=>v(x,0,z));
    const curve=new THREE.CatmullRomCurve3(points,false,'centripetal');
    const length=curve.getLength(), n=Math.ceil(length/1.6);
    if(!n || n>2500) continue;
    const {beam,finish}=kit(), ride=ctx.structs.tracks.rides[way.ride];
    const color=[0xe94821,0x098889,0xbb7916][way.ride]||0xe94821;
    // Conceptual lift chain and inspection rail on the two long climbs.
    const lift=!way.anchors && ({648952456:[.25,.625],691092912:[.16,.66]})[way.id];
    let prev=null;
    for(let i=0;i<=n;i++) {
      const t=i/n, p=curve.getPointAt(t), h=rise(anchors,t), y=ground(p.x,p.z);
      if(h===null || !Number.isFinite(y)) {prev=null;continue;}
      p.y=y*scale+h;
      const dir=curve.getTangentAt(t);
      const bend=curve.getTangentAt(Math.max(0,t-4/n)).cross(curve.getTangentAt(Math.min(1,t+4/n))).y;
      const bank=THREE.MathUtils.clamp(bend,-.68,.68)*Math.min(1,i/4,(n-i)/4);
      const across=v(-dir.z,0,dir.x).applyAxisAngle(dir,bank);
      const left=p.clone().addScaledVector(across,-.78), right=p.clone().addScaledVector(across,.78);
      const spine=p.clone().addScaledVector(across.clone().cross(dir),-.65);
      if(prev) {
        beam(prev.left,left,.22,0xe9e6d6);
        beam(prev.right,right,.22,0xe9e6d6);
        beam(prev.spine,spine,.55,color);
      }
      beam(left,spine,.17,color);beam(right,spine,.17,color);
      if(i%9===4 && !blocked(p.x,p.z)) {
        const foot=v(p.x,y*scale-.2,p.z);
        beam(foot,spine,.72,0x667680);
        beam(foot,foot.clone().addScaledVector(up,1.1),1.45,0xb9b3a7);
      }
      let chain,walk,rail;
      if(lift && t>=lift[0] && t<=lift[1]) {
        chain=p.clone().addScaledVector(up,-.18);
        walk=p.clone().addScaledVector(across,1.55).addScaledVector(up,-.36);
        rail=walk.clone().addScaledVector(up,1.1);
        if(prev?.chain) {
          beam(prev.chain,chain,.23,0x667680);
          beam(prev.walk,walk,.42,0x667680);
          beam(prev.rail,rail,.09,0xe9e6d6);
        }
        beam(walk,rail,.085,0xe9e6d6);
        beam(spine,walk,.16,color);
      }
      prev={left,right,spine,chain,walk,rail};
    }
    const obj=finish();
    if(!obj.children.length) continue;
    obj.userData={id:way.id,name:ride.name,source:way.anchorSource};
    result.add(obj);
  }
  return result;
}

// Approximate Golden Gate profile using two mapped pier centres. Do not infer
// suspension cables from generic highway tags or apply them to nearby bridges.
export function goldenFrame(g,project,ground) {
  if(Math.abs(g.frame.lon+122.4786)>.04 || Math.abs(g.frame.lat-37.81976)>.035) return;
  const a=project(-122.47789,37.814016),b=project(-122.47923,37.825505);
  const len=a.distanceTo(b), along=b.clone().sub(a).normalize(), side=v(-along.z,0,along.x);
  const at=(s,h,x=0)=>a.clone().addScaledVector(along,s).addScaledVector(side,x).addScaledVector(up,h);
  const deck=s=>59+9*Math.sin(Math.PI*s/len);
  const sea=-g.zmin;
  const distance=(x,z)=>v(x-a.x,0,z-a.z);
  const contains=(x,z)=>{
    const d=distance(x,z),s=d.dot(along);
    return s>=-470 && s<=len+470 && Math.abs(d.dot(side))<24;
  };
  const {beam,finish}=kit(),red=0xc14426;
  for(const s of [0,len]) {
    const c=at(s,0);
    if(!Number.isFinite(ground(c.x,c.z))) continue;
    for(const x of [-14,14]) beam(at(s,sea,x),at(s,sea+227,x),6,red,6);
    for(const y of [24,51,89,122,155,188,219]) {
      beam(at(s,sea+y,-14),at(s,sea+y,14),4,red,4);
      for(const x of [-14,14])beam(at(s,sea+y,x),at(s,sea+y+7,x/2),1.6,red);
    }
  }
  for(const x of [-14,14]) {
    for(const [start,end] of [[-345,0],[0,len],[len,len+345]]) {
      let prev=null;
      const steps=Math.round((end-start)/15);
      for(let i=0;i<=steps;i++) {
        const t=i/steps,s=start+(end-start)*t;
        const h=start<0?52+175*t*t:end>len?52+175*(1-t)**2:83+144*(2*t-1)**2;
        const c=at(s,sea+h,x),d=at(s,sea+deck(s),x);
        if(!Number.isFinite(ground(c.x,c.z))) {prev=null;continue;}
        if(prev) {
          beam(prev.c,c,1.25,red);
          beam(prev.d,d,1.4,red);
          beam(prev.low,d,.85,red);
          beam(prev.low,at(s,d.y-6,x),1.1,red);
        }
        if(c.y>d.y) beam(d,c,.42,red);
        prev={c,d,low:at(s,d.y-6,x)};
      }
    }
  }
  return {obj:finish(),contains,height:(x,z,existing)=>{
    const s=distance(x,z).dot(along);
    // Ease the side spans into the approach instead of creating a vertical step.
    const blend=THREE.MathUtils.smoothstep(Math.min(s+470,len+470-s),0,125);
    return THREE.MathUtils.lerp(existing,sea+deck(s),blend);
  }};
}

// The mapped road deck fixes both ends of the Walterdale arches. Require a
// continuous, nearly complete span, even for a cropped river-valley frame.
export function walterdale(points,heights,ends) {
  if(!ends) return;
  const nearest=([x,z])=>{
    let d=10,idx=-1;
    points.forEach(([a,b],i)=>{const r=Math.hypot(a-x,b-z);if(r<d){d=r;idx=i;}});
    return idx;
  };
  const [i,j]=ends.map(nearest);
  if(i<0||j<0||Math.abs(j-i)<90) return;
  const {beam,finish}=kit(), ivory=0xe9eeef;
  const point=k=>v(points[k][0],heights[k],points[k][1]);
  const dir=point(j).sub(point(i));dir.y=0;dir.normalize();
  const side=v(-dir.z,0,dir.x);
  for(const sign of [-1,1]) {
    let last=null;
    for(let k=0;k<=48;k++) {
      const t=k/48,deck=point(Math.round(i+(j-i)*t));
      const rise=4*t*(1-t);
      const arch=deck.clone().addScaledVector(side,sign*(12-4*rise)).addScaledVector(up,43*rise-2);
      const foot=deck.clone().addScaledVector(side,sign*8);
      if(last) {
        beam(last.arch,arch,2.6,ivory);
        beam(last.foot,foot,.95,ivory);
      }
      if(k%2===0 && k && k<48) beam(arch,foot,.16,0x798991);
      if(k%4===0) beam(foot,deck,.9,ivory);
      last={foot,arch};
    }
  }
  return finish();
}

// Only the mapped surface Metro and Valley Line ways are eligible. Never
// span a missing sample, a tunnel or a gap between separate ways.
export function lrtDetails(ways,ground) {
  if(!ways?.length) return;
  const platforms=[];
  const {beam,finish}=kit();
  for(const way of ways) {
    const path=way.p.map(([x,z])=>v(x,ground(x,z),z));
    if(way.platform) {
      if(!path.every(p=>Number.isFinite(p.y))) continue;
      const shape=new THREE.Shape(path.map(p=>new THREE.Vector2(p.x,-p.z)));
      const deck=new THREE.ExtrudeGeometry(shape,{depth:.65,bevelEnabled:false});
      deck.rotateX(-Math.PI/2);
      deck.translate(0,Math.min(...path.map(p=>p.y))-.12,0);
      const m=new THREE.Mesh(deck,new THREE.MeshStandardMaterial({color:0xa1a59f}));
      platforms.push(m);
      continue;
    }
    for(let i=1;i<path.length;i++) {
      const a=path[i-1],b=path[i],d=b.clone().sub(a);d.y=0;
      const steps=Math.ceil(d.length()/34);
      if(!steps || steps>100) continue;
      const aside=v(-d.z,0,d.x).normalize();
      let last=null;
      for(let j=0;j<=steps;j++) {
        const p=a.clone().lerp(b,j/steps);
        p.y=ground(p.x,p.z);
        if(!Number.isFinite(p.y)) {last=null;continue;}
        const wire=p.clone().addScaledVector(up,5.9);
        if(last && Math.abs(last.y-wire.y)<5) beam(last,wire,.075,0x454e53);
        if(j<steps && (j || i===1 || d.length()>14)) {
          const pole=p.clone().addScaledVector(aside,3.1),top=pole.clone().addScaledVector(up,6.6);
          beam(pole,top,.21,0x647580);
          beam(top,wire,.12,0x647580);
        }
        last=wire;
      }
    }
  }
  const obj=finish();if(platforms.length) obj.add(...platforms);
  return obj.children.length?obj:undefined;
}
