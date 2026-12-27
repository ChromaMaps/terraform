import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// ---------- structures: towers, masts, chimneys, wind turbines, water towers, observation wheels ----------
// Heights stay true when terrain is exaggerated. Named tower profiles are approximate.
const structMat = new THREE.MeshStandardMaterial({ color: 0xe9ecee, roughness: 0.7 }), steelMat = new THREE.MeshStandardMaterial({ color: 0x9aa3a9, roughness: 0.5, metalness: 0.4 });
const cabinMat = new THREE.MeshStandardMaterial({ color: 0xcfd8dc, roughness: 0.4, metalness: 0.2 });
const beaconRedMat = new THREE.MeshStandardMaterial({ color: 0xe53935, emissive: 0xc62828, emissiveIntensity: 0.65, roughness: 0.3 });
function bar(a, b, r, mat) {                                       // a thin cylinder from point a to point b
  const d = new THREE.Vector3().subVectors(b, a), L = d.length(), m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, L, 6), mat);
  m.position.copy(a).addScaledVector(d, 0.5); if (L > 1e-6) m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); m.castShadow = true; return m;
}
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const towerGlass = new THREE.MeshStandardMaterial({ color: 0x394d59, roughness: 0.26 });
const towerRed = new THREE.MeshStandardMaterial({ color: 0xbb3928 });
const iron = new THREE.MeshStandardMaterial({color:0x8a6951,roughness:.65,metalness:.35,side:THREE.DoubleSide});
function eiffel(h) {
  // Approximate curved legs with braced bays. Batch the entire truss in one draw.
  const pieces=[];
  function beam(a,b,r) {
    const m=bar(a,b,r,iron);
    m.updateMatrix();
    pieces.push(m.geometry.toNonIndexed().applyMatrix4(m.matrix));
    m.geometry.dispose();
  }
  const profile=[[0,54.5,8],[22,45,7],[42,36,6],[57.63,30,5],[76,25,4],[96,21,4],[115.73,18,3],[145,13,2.6],[174,10,2],[205,8,1.8],[239,6,1.6],[276.13,5,1.4]];
  for(const sx of [-1,1]) for(const sz of [-1,1]) {
    for(let i=1;i<profile.length;i++) {
      const [y,w,r]=profile[i-1], [Y,W,R]=profile[i];
      const point=(t,dx=0,dz=0)=>V3(sx*(w+(W-w)*t+dx*(r+(R-r)*t)),y+(Y-y)*t,sz*(w+(W-w)*t+dz*(r+(R-r)*t)));
      for(const a of [-1,1]) for(const b of [-1,1]) beam(point(0,a,b),point(1,a,b),r*.19);
      for(const [dx,dz] of [[1,0],[0,1]]) {
        for(const dir of [-1,1]) beam(point(0,dx*dir,dz*dir),point(1,-dx*dir,-dz*dir),r*.13);
        if(y>=115.7 && (dx?sx:sz)>0) {
          const mirror=v=>V3(dx?-v.x:v.x,v.y,dz?-v.z:v.z);
          beam(point(0),mirror(point(0)),.62);
          beam(point(0),mirror(point(1)),.52);
          beam(point(1),mirror(point(0)),.52);
        }
      }
    }
    for(let j=0;j<12;j++) {
      const arch=t=>V3(sx*45*Math.cos(t),18+31*Math.sin(t),sz*(45-11*Math.sin(t)));
      const a=arch(j*Math.PI/12),b=arch((j+1)*Math.PI/12);
      if(sx>0) beam(a,b,1.25);
      if(sz>0) beam(V3(a.z,a.y,a.x),V3(b.z,b.y,b.x),1.25);
    }
  }
  // Observation floors are the tops of the platforms. The two lower
  // decks have an open centre and a perimeter truss beneath the walkway.
  const slab=(x,y,z,w,t,d)=>pieces.push(new THREE.BoxGeometry(w,t,d).toNonIndexed().translate(x,y,z));
  for(const [y,width,depth,bays] of [[57.63,72,10,14],[115.73,43,8,10]]) {
    const r=width/2;
    for(const sign of [-1,1]) {
      slab(0,y-.55,sign*(r-depth/2),width,1.1,depth);
      slab(sign*(r-depth/2),y-.55,0,depth,1.1,width-depth*2);
      for(const side of [0,1]) {
        const at=(i,dy)=>side?V3(sign*r,y+dy,i*width/bays-r):V3(i*width/bays-r,y+dy,sign*r);
        beam(at(0,-4),at(bays,-4),.38);
        beam(at(0,1.3),at(bays,1.3),.12);
        for(let i=0;i<bays;i++) {
          beam(at(i,i%2?-4:-1),at(i+1,i%2?-1:-4),.26);
          beam(at(i,-1),at(i,1.3),.13);
        }
      }
    }
  }
  slab(0,274.13,0,18,4,18);
  slab(0,281,0,13,10,13);
  beam(V3(0,285,0),V3(0,307,0),2.4);
  beam(V3(0,307,0),V3(0,330,0),.84);
  const geo=mergeGeometries(pieces);
  pieces.forEach(p=>p.dispose());
  geo.scale(1,h/330,1);
  const mesh=new THREE.Mesh(geo,iron);
  mesh.rotation.y=Math.PI*.25;
  mesh.castShadow=true;
  return mesh;
}
export function structModel(st) {
  if(st.profile==='eiffel') return eiffel(st.h);
  const g = new THREE.Group(), h = st.h, add = m => { m.castShadow = true; g.add(m); return m; };
  if (st.profile) {
    // Each tier gives its top elevation and radius in metres and the surface below it.
    const cn = st.profile === 'cn', scale = h / (cn ? 553.3 : 191);
    const tiers = cn ? [
      [330, 8], [337, 20, steelMat], [342, 22], [353, 22, towerGlass], [356, 23],
      [365, 19, steelMat], [369, 7], [442, 5], [445, 8], [448, 8, towerGlass],
      [451, 4], [475, 2], [490, 1.8, towerRed], [515, 1.5], [530, 1, towerRed], [553.3, 0.35],
    ] : [
      [146, 5.5], [153, 12], [155, 12, towerRed], [161, 12, towerGlass],
      [163, 12.5, towerRed], [168, 12.5, towerGlass], [172, 11, towerRed],
      [175, 4, steelMat], [187, 1.8, towerRed], [191, 0.7, steelMat],
    ];
    let y = 0, r = cn ? 28 : 7;
    for (const [top, radius, mat = structMat] of tiers) {
      const geometry = new THREE.CylinderGeometry(radius * scale, r * scale, (top - y) * scale, cn && y === 0 ? 3 : 32);
      add(new THREE.Mesh(geometry, mat)).position.y = (top + y) * scale / 2;
      y = top; r = radius;
    }
  } else if (st.kind === 'lattice' || st.kind === 'tower' && h > 40) {    // lattice tower: four legs, tapering, braced
    const w0 = Math.max(3, h * 0.07), w1 = Math.max(0.8, h * 0.012), lv = Math.max(4, Math.round(h / 12));
    const corner = (k, y) => { const w = w0 + (w1 - w0) * (y / h), s2 = [[-1, -1], [1, -1], [1, 1], [-1, 1]][k]; return V3(s2[0] * w / 2, y, s2[1] * w / 2); };
    for (let k = 0; k < 4; k++) g.add(bar(corner(k, 0), corner(k, h), 0.25, steelMat));
    for (let l = 0; l < lv; l++) { const y0 = l * h / lv, y1 = (l + 1) * h / lv; for (let k = 0; k < 4; k++) g.add(bar(corner(k, y0), corner((k + 1) % 4, y1), 0.12, steelMat)); }
    add(new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, h * 0.12, 6), steelMat)).position.y = h * 1.06;
  } else if (st.kind === 'mast') {                                  // guyed mast: slim pole with stays
    add(new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.6, h, 8), steelMat)).position.y = h / 2;
    for (let k = 0; k < 3; k++) { const a = k / 3 * Math.PI * 2, r = h * 0.45; g.add(bar(V3(Math.cos(a) * r, 0, Math.sin(a) * r), V3(0, h * 0.8, 0), 0.05, steelMat)); }
  } else if (st.kind === 'chimney') {
    const r = Math.max(1.5, (st.d || h * 0.07) / 2);
    add(new THREE.Mesh(new THREE.CylinderGeometry(r * 0.65, r, h, 20), structMat)).position.y = h / 2;
    add(new THREE.Mesh(new THREE.CylinderGeometry(r * 0.7, r * 0.7, h * 0.03, 20), steelMat)).position.y = h * 0.985;
  } else if (st.kind === 'watertower') {                           // tank on legs
    const r = Math.max(4, h * 0.2), leg = h * 0.7, capH = Math.max(0.5, h - leg - r * 0.6);
    for (let k = 0; k < 4; k++) { const a = k / 4 * Math.PI * 2 + Math.PI / 4; g.add(bar(V3(Math.cos(a) * r * 0.9, 0, Math.sin(a) * r * 0.9), V3(Math.cos(a) * r * 0.55, leg, Math.sin(a) * r * 0.55), 0.35, steelMat)); }
    g.add(bar(V3(0, 0, 0), V3(0, leg, 0), 0.8, steelMat));
    const tank = add(new THREE.Mesh(new THREE.SphereGeometry(r, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.62), structMat)); tank.position.y = leg + r * 0.62; tank.rotation.x = Math.PI;
    add(new THREE.Mesh(new THREE.CylinderGeometry(r * 0.15, r * 0.8, capH, 24), structMat)).position.y = leg + r * 0.62 + capH / 2;
  } else if (st.kind === 'wind') {                                  // tapered tower, nacelle, nose cone, 3 tapered airfoil blades
    const hub = st.hub || h * 0.62, R = (st.d || h * 0.7) / 2;
    const seed = Math.abs(Math.sin(st.x * 0.137 + st.z * 0.293));
    const yaw = (225 + (seed - 0.5) * 14) * Math.PI / 180;          // prevailing SW wind with subtle per-turbine jitter
    const rTop = Math.max(0.8, hub * 0.017), rBot = Math.max(1.5, hub * 0.032);
    add(new THREE.Mesh(new THREE.CylinderGeometry(rBot * 1.55, rBot * 1.85, 1.4, 8), steelMat)).position.y = 0.7;
    add(new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, hub, 16), structMat)).position.y = hub / 2;
    const head = new THREE.Group(); head.position.y = hub; head.rotation.y = yaw; g.add(head);
    const nacL = Math.max(6, R * 0.22), nacW = Math.max(2.2, rTop * 1.9);
    const nac = new THREE.Mesh(new THREE.BoxGeometry(nacW, nacW * 1.05, nacL), structMat); nac.position.z = -nacL * 0.22; nac.castShadow = true; head.add(nac);
    if (hub >= 80) {
      const bcn = new THREE.Mesh(new THREE.SphereGeometry(Math.max(0.45, nacW * 0.2), 8, 6), beaconRedMat);
      bcn.position.set(0, nacW * 0.68, -nacL * 0.45);
      head.add(bcn);
    }
    const rot = new THREE.Group(); rot.position.z = nacL * 0.32; rot.rotation.z = seed * Math.PI * 2; head.add(rot);
    const nose = new THREE.Mesh(new THREE.SphereGeometry(nacW * 0.58, 12, 8), structMat); nose.scale.set(1, 1, 1.35); rot.add(nose);
    // Tapered blade: wider at root, narrow at tip, realistic pitch angle
    const bladeGeo = new THREE.CylinderGeometry(Math.max(0.18, R * 0.008), Math.max(0.65, R * 0.032), R, 6);
    bladeGeo.scale(1, 1, 0.28); bladeGeo.translate(0, R / 2, 0);
    for (let k = 0; k < 3; k++) {
      const bl = new THREE.Mesh(bladeGeo, structMat);
      bl.rotation.z = k / 3 * Math.PI * 2;
      bl.rotation.y = 0.18;
      bl.castShadow = true;
      rot.add(bl);
    }
    // Larger rotors spin slightly slower (~11–18 RPM)
    const speed = Math.max(0.9, Math.min(2.0, 68 / Math.max(25, R))) * (0.92 + seed * 0.16);
    g.userData.rotor = rot;
    g.userData.rotorSpeed = speed;
  } else if (st.kind === 'wheel') {                                 // observation wheel: rim, spokes, cabins, A-frame legs
    const R = Math.max(8, (st.d || h * 0.9) / 2), cy = Math.max(R + 3, h - R), w = new THREE.Group(); w.position.y = cy; g.add(w);
    if (st.axis) w.rotation.y = -Math.atan2(st.axis[1], st.axis[0]);
    for (const zo of [-1.2, 1.2]) { const rim = new THREE.Mesh(new THREE.TorusGeometry(R, 0.45, 8, 64), steelMat); rim.position.z = zo; rim.castShadow = true; w.add(rim); }
    const ns = 24; for (let k = 0; k < ns; k++) { const a = k / ns * Math.PI * 2; for (const zo of [-1.2, 1.2]) w.add(bar(V3(0, 0, 0), V3(Math.cos(a) * R, Math.sin(a) * R, zo), 0.08, steelMat)); }
    const nc = st.cabins || Math.max(8, Math.round(R / 2)); for (let k = 0; k < nc; k++) { const a = k / nc * Math.PI * 2, c = new THREE.Mesh(new THREE.CapsuleGeometry(Math.max(0.9, R * (st.wheelKey==='tempozan' ? .025 : .04)), Math.max(1.2, R * (st.wheelKey==='tempozan' ? .024 : .06)), 4, 8), cabinMat); c.rotation.z = Math.PI / 2;
      const radius=st.wheelKey==='tempozan'?R:R+1.2;
      c.position.set(Math.cos(a)*radius,Math.sin(a)*radius-(st.wheelKey==='tempozan'?1.2:0),0); c.castShadow = true; w.add(c); }
    const axle=new THREE.Mesh(new THREE.CylinderGeometry(1.2,1.2,4,12),steelMat);
    axle.rotation.x=Math.PI/2;
    w.add(axle);
    for (const s2 of [-1, 1]) for (const zo of [-1, 1]) g.add(bar(V3(s2 * R * 0.45, 0, zo * R * 0.2), V3(0, cy, zo * 1.5), 0.7, steelMat));
    if (st.axis) { const legs = new THREE.Group(); for (const m of g.children.slice(1)) legs.add(m); legs.rotation.y = w.rotation.y; g.add(legs); }   // legs follow the wheel's plane
    // Two draws per wheel irrespective of the number of cabins and spokes.
    g.updateMatrixWorld(true);
    const batches=new Map();
    g.traverse(m=>{
      if(!m.isMesh) return;
      if(!batches.has(m.material)) batches.set(m.material,[]);
      const geo=m.geometry.index?m.geometry.toNonIndexed():m.geometry.clone();
      batches.get(m.material).push(geo.applyMatrix4(m.matrixWorld));
      m.geometry.dispose();
    });
    g.clear();
    for(const [material,geos] of batches) {
      add(new THREE.Mesh(mergeGeometries(geos),material));
      geos.forEach(geo=>geo.dispose());
    }
  } else {                                                          // other towers: tapered shaft with a cap
    const w = Math.max(3, h * 0.08);
    add(new THREE.Mesh(new THREE.CylinderGeometry(w * 0.35, w * 0.5, h * 0.9, 4), structMat)).position.y = h * 0.45;
    add(new THREE.Mesh(new THREE.ConeGeometry(w * 0.45, h * 0.1, 4), structMat)).position.y = h * 0.95;
  }
  return g;
}

export {steelMat,V3};
