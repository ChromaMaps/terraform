// Display-only materials. No displacements or edits to sampled terrain.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

import {noise} from './surface-noise.js?v=3.0.0';

// Local horizon occlusion from opposite samples. Ignore missing cells and edges.
export function terrainShade(g) {
  const { z,nx,ny,cell } = g;
  const ao = new Uint8Array(z.length).fill(255);
  for (let y=1; y<ny-1; y++) for (let x=1; x<nx-1; x++) {
    const i = y*nx+x;
    let sum = 0;
    for (let r=1; r<=8 && x>=r && x+r<nx && y>=r && y+r<ny; r*=2) {
      const d = z[i-r]+z[i+r]+z[i-r*nx]+z[i+r*nx]-4*z[i];
      if (d>0) sum += Math.min(.1, .09*d/(cell*r));
    }
    ao[i]=Math.round(255*(1-sum));
  }
  return new THREE.BufferAttribute(ao,1,true);
}

export function groundMaterial() {
  const material = new THREE.MeshStandardMaterial({roughness:.89});
  const uniforms = material.userData.surface = { aerial:{value:null}, usePhoto:{value:false}, cover:{value:null} };
  material.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, uniforms);
    const vary = 'varying vec2 groundUV, photoUV; varying vec3 site; varying float sky, slope;';
    sh.vertexShader = vary + 'attribute vec2 aerialUV; attribute float occlusion;\n' + sh.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      groundUV=uv; photoUV=aerialUV; site=position; sky=occlusion; slope=1.-normal.y;`);
    sh.fragmentShader = vary + 'uniform sampler2D aerial,cover; uniform bool usePhoto;\n' + noise + '\n' + sh.fragmentShader
      .replace('#include <color_fragment>',`
        #include <color_fragment>
        vec4 layer=texture2D(cover,groundUV);
        vec4 orthoPhoto=texture2D(aerial,photoUV);
        vec2 p=site.xz;
        float patches=grain(p*.095);
        float rock=smoothstep(.08,.34,slope+.06*(patches-.5));
        vec3 soil=mix(vec3(.19,.119,.073),vec3(.145,.214,.081),smoothstep(.18,.47,patches));
        soil=mix(soil,vec3(.235,.218,.196),rock);
        if(usePhoto && orthoPhoto.a>.5) soil=mix(soil,orthoPhoto.rgb,.85);
        float wet=step(layer.r+.09,layer.b)*step(layer.g+.015,layer.b)*layer.a;
        float nearMix=1.-smoothstep(300.,1400.,length(vViewPosition));
        float fine=nearMix>0. || wet>0. ? grain(p*1.9) : .5;
        vec3 baseColour=mix(soil,layer.rgb,layer.a);
        baseColour*=sky*(.87+.17*patches+.15*(fine-.5)*nearMix);
        float waves=wet>0. ? grain(vec2(p.x*1.4,p.y*.34)+patches*3.) : .5;
        float fresnel=pow(1.-abs(dot(normalize(cameraPosition-site),vec3(0.,1.,0.))),3.);
        vec3 river=mix(vec3(.027,.125,.146),vec3(.33,.56,.68),.14+.68*fresnel+.14*waves);
        diffuseColor.rgb=mix(baseColour,river,wet);`)
      .replace('#include <roughnessmap_fragment>',`
        #include <roughnessmap_fragment>
        roughnessFactor=mix(roughnessFactor,.19+.12*waves,wet);`)
      .replace('#include <normal_fragment_maps>',`
        #include <normal_fragment_maps>
        vec3 geometric=normalize(cross(dFdx(vViewPosition),dFdy(vViewPosition)));
        normal=normalize(mix(normal,geometric,.17*nearMix)+vec3(waves-.5,fine-.5,0.)*wet*.14);`);
  };
  return material;
}

// Façade coordinates follow each wall in metres. Use derivatives to fade
// subpixel mullions and sills, preventing moiré when viewed from far away.
export {buildingMaterial} from './facade-material.js?v=3.0.0';

// Unit crown bounds match the original instanced meshes (0..1 and 0..2).
export function crownGeometry(conifer) {
  const pieces = [];
  for (let i=0;i<5;i++) {
    const g = conifer ? new THREE.ConeGeometry(1-i*.15,.4,7,1,true).toNonIndexed() : new THREE.IcosahedronGeometry(i===4?.69:.56,0);
    if (!conifer) {
      const p=g.attributes.position, n=g.attributes.normal;
      for (let j=0;j<p.count;j++) {
        const x=p.getX(j), y=p.getY(j), z=p.getZ(j), L=Math.hypot(x,y,z)||1;
        n.setXYZ(j,x/L,y/L,z/L);
      }
    }
    const a=i*1.5708+.3;
    if (conifer) { g.rotateY(i*.7); g.translate(0,.2+.15*i,0); }
    else if (i===4) g.translate(0,1.31,0);
    else g.translate(.42*Math.cos(a),.56+i*.13,.42*Math.sin(a));
    pieces.push(g);
  }
  return mergeGeometries(pieces);
}

// Lightweight landmark details grouped by material. Origins follow the terrain,
// while the dimensions of the architecture remain in metres.
export function landmarkDetail(site) {
  const group = new THREE.Group();
  const batches = new Map();
  const add = (geo, x, y, z, color, matOpts) => {
    const key = matOpts ? `${color}:${matOpts.r}:${matOpts.m}` : String(color);
    if (!batches.has(key)) batches.set(key, { color, matOpts, geos: [] });
    batches.get(key).geos.push((geo.index ? geo.toNonIndexed() : geo).translate(x,y,z));
  };
  const GLASS = { r: 0.18, m: 0.18 }, STEEL = { r: 0.34, m: 0.42 }, TURF = { r: 0.92, m: 0 };
  if(site.key==='globe') {
    // Entrance fountain and globe at OSM sculpture node 4934746243.
    add(new THREE.CylinderGeometry(6,6.5,.9,40),0,.3,0,0x958772);
    add(new THREE.CylinderGeometry(5.7,5.7,.2,40),0,.82,0,0x3595ab);
    add(new THREE.CylinderGeometry(1.5,2,2.5,20),0,1.6,0,0x647787);
    add(new THREE.SphereGeometry(4.7,48,32),0,7,0,0x126593);
    for(let i=0;i<10;i++) add(new THREE.TorusGeometry(4.72,.055,5,48).rotateY(i*Math.PI/10),0,7,0,0xbcd2d5);
    for(let i=-3;i<=3;i++) add(new THREE.TorusGeometry(Math.sqrt(4.72**2-(i*1.15)**2),.06,5,48).rotateX(Math.PI/2),0,7+i*1.15,0,0xbcd2d5);
    add(new THREE.TorusGeometry(4.98,.42,10,60).rotateX(Math.PI/2).rotateZ(.22),0,7,0,0xd6af63);
  } else if (site.key === 'glass') {
    // Muttart Conservatory: axis-aligned pyramids matched to NRCan 1 m lidar & 2019 footprint.
    add(new THREE.BoxGeometry(24,4.4,24),0,2.2,0,0xc6c3b6);
    add(new THREE.BoxGeometry(11,.5,11),0,4.65,0,0x3f7a88,GLASS);
    // Connecting corridors between central pavilion and the four pyramids.
    add(new THREE.BoxGeometry(7,3.8,44),0,1.9,0,0xbcb9ac);
    add(new THREE.BoxGeometry(42,3.8,7),0,1.9,0,0xbcb9ac);
    for (const [x,z,w,h] of [[0,-35,25.5,17.6],[0,35,25.5,17.6],[-32,0,19.5,13.5],[32,0,19.5,13.5]]) {
      const r0 = w * 0.7071;
      add(new THREE.BoxGeometry(w+1.2,1.1,w+1.2),x,.55,z,0xafa99b);
      add(new THREE.ConeGeometry(r0,h,4).rotateY(Math.PI/4),x,h/2+.6,z,0x3c7686,GLASS);
      for (let k=1;k<=7;k++) {
        const rk=r0*k/8;
        add(new THREE.CylinderGeometry(rk,rk+.10,.12,4,true).rotateY(Math.PI/4),x,.6+h*(1-k/8),z,0xd9e1dd,STEEL);
      }
      // Four diagonal structural hip ribs along pyramid edges.
      const ribLen = Math.hypot(w/2, w/2, h);
      for (let c=0;c<4;c++) {
        const sx = c%2 ? 1 : -1, sz = c<2 ? 1 : -1;
        const rib = new THREE.CylinderGeometry(.14,.18,ribLen,4);
        const dir = new THREE.Vector3(-sx*w/2, h, -sz*w/2).normalize();
        rib.applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),dir)));
        add(rib, x + sx*w/4, .6 + h/2, z + sz*w/4, 0xd9e1dd, STEEL);
      }
    }
  } else if (site.key === 'commonwealth') {
    // Commonwealth Stadium: open-air CFL bowl & cantilevered canopies anchored to NRCan 1 m lidar.
    const concrete = 0xbebcb3, darkWall = 0x5d646b, seats = 0x3b6346, gold = 0xc5a84b, canopy = 0xdce1e4, screen = 0x16222c;
    // Sunken open-air playing field with end-zone / 10-yard stripes.
    add(new THREE.BoxGeometry(66,.5,146),0,.25,0,0x35743b,TURF);
    for (let z=-55;z<=55;z+=11) add(new THREE.BoxGeometry(62,.08,.45),0,.52,z,0xe6ebe4);
    // Stepped lower seating bowl (West, East, South horseshoe).
    for (let t=0;t<6;t++) {
      const y=1.5+t*2.15, h=y+1.2, d=4.8, off=36.5+t*4.6;
      add(new THREE.BoxGeometry(d,h,166),-off,h/2,-2,t%2?seats:concrete);
      add(new THREE.BoxGeometry(d,h,166),off,h/2,-2,t%2?seats:concrete);
      add(new THREE.BoxGeometry(off*2+d,h,d),0,h/2,76+t*4.5,t===5?gold:seats);
    }
    // Outer lower-bowl concourse & South end-zone facade.
    add(new THREE.BoxGeometry(142,15.5,6),0,7.75,104,concrete);
    add(new THREE.BoxGeometry(10,16,174),-68,8,-2,concrete);
    add(new THREE.BoxGeometry(10,16,174),68,8,-2,concrete);
    // Upper-deck grandstands (West & East) rising to ~28 m.
    for (let t=0;t<5;t++) {
      const y=16.5+t*2.4, h=y, off=67+t*5.4;
      add(new THREE.BoxGeometry(5.6,h,162),-off,h/2,-2,t===0?gold:seats);
      add(new THREE.BoxGeometry(5.6,h,162),off,h/2,-2,t===0?gold:seats);
    }
    // Exterior upper-deck facade shells & structural stair cores.
    add(new THREE.BoxGeometry(5,28,166),-93,14,-2,concrete);
    add(new THREE.BoxGeometry(5,28,166),93,14,-2,concrete);
    add(new THREE.BoxGeometry(4,12,92),-95.5,21,-2,0x274c5e,GLASS); // West press box glazing
    for (let z=-64;z<=64;z+=32) {
      add(new THREE.BoxGeometry(6,29,7),-96,14.5,z,darkWall);
      add(new THREE.BoxGeometry(6,29,7),96,14.5,z,darkWall);
    }
    // Iconic cantilevered white/silver steel canopies (East peaks ~41 m, West ~34 m).
    add(new THREE.BoxGeometry(42,1.6,164).rotateZ(-.16),78,37.5,-2,canopy,STEEL);
    add(new THREE.BoxGeometry(36,1.5,156).rotateZ(.12),-79,32.5,-2,canopy,STEEL);
    // Sweeping roof truss ribs & cantilever supports.
    for (let z=-70;z<=70;z+=20) {
      add(new THREE.BoxGeometry(44,1.2,.9).rotateZ(-.16),78,38.8,z,0x8b959e,STEEL);
      add(new THREE.BoxGeometry(38,1.1,.9).rotateZ(.12),-79,33.6,z,0x8b959e,STEEL);
      add(new THREE.BoxGeometry(1.4,13,1.4),93,33,z,0x8b959e,STEEL);
      add(new THREE.BoxGeometry(1.4,9,1.4),-93,29,z,0x8b959e,STEEL);
    }
    // North end-zone scoreboard & four stadium floodlight masts.
    add(new THREE.BoxGeometry(34,13,2.5),0,17,-98,screen,GLASS);
    add(new THREE.BoxGeometry(36,14.5,1.8),0,17,-99.5,darkWall);
    for (const sx of [-11,11]) add(new THREE.BoxGeometry(2.2,11,2.2),sx,5.5,-99.5,darkWall);
    for (const [lx,lz] of [[-76,-84],[76,-84],[-76,84],[76,84]]) {
      add(new THREE.CylinderGeometry(.8,1.3,45,6),lx,22.5,lz,0x8b959e,STEEL);
      add(new THREE.BoxGeometry(7,3.5,2),lx,45,lz,canopy,STEEL);
    }
  } else if (site.key === 'leg') {
    const stone=0xd6b988, copper=0x54857a;
    add(new THREE.CylinderGeometry(10,11.6,22,32),0,26,-16,stone);
    for(let i=0;i<20;i++) {
      const a=i*Math.PI/10;
      add(new THREE.CylinderGeometry(.56,.66,12,8),10.5*Math.sin(a),30,-16+10.5*Math.cos(a),0xedd7ae);
    }
    add(new THREE.CylinderGeometry(11.9,11.9,2.5,32),0,37,-16,stone);
    add(new THREE.SphereGeometry(11.3,32,12,0,Math.PI*2,0,Math.PI/2).scale(1,1.25,1),0,38,-16,copper);
    add(new THREE.CylinderGeometry(2,2.6,4,12),0,53,-16,stone);
    add(new THREE.ConeGeometry(2.5,5,12),0,57.5,-16,copper);
  } else return null;
  for (const {color,matOpts,geos} of batches.values()) {
    const m=new THREE.Mesh(mergeGeometries(geos),new THREE.MeshStandardMaterial({
      color, roughness:matOpts?.r ?? .46, metalness:matOpts?.m ?? 0
    }));
    geos.forEach(g=>g.dispose());
    m.castShadow=m.receiveShadow=true;
    group.add(m);
  }
  return group;
}

// Close-range roof plant and balcony slabs are illustrative. Batch boxes into
// one instanced draw call and retain true heights above the local base.
export function fittings(B, hide, inside) {
  const parts=[];
  for (let i=0; i<B.base.length && parts.length<4500; i++) {
    if (B.type[i]!==0 || B.height[i]<9 || B.landmark[i] || hide?.has(i)) continue;
    let x=0,z=0,longest=0,edge;
    const pts=[];
    for (let j=B.starts[i];j<B.starts[i+1];j++) {
      const a=B.pts[j*2], b=B.pts[j*2+1];
      pts.push([a,b]); x+=a; z+=b;
    }
    x/=pts.length; z/=pts.length;
    for (let j=0;j<pts.length;j++) {
      const [a,b]=pts[j], [c,d]=pts[(j+1)%pts.length];
      const len=Math.hypot(c-a,d-b);
      if(len>longest) { longest=len; edge=[(a+c)/2,(b+d)/2,(c-a)/len,(d-b)/len]; }
    }
    if (longest<10) continue;
    const h=B.height[i],base=B.base[i];
    if ([-2,2].every(dx=>[-1,1].every(dz=>inside(pts,x+dx,z+dz)))) {
      parts.push({base,x,z,y:h+.48,w:3.6,d:1.9,t:1,angle:0});
    }
    if (B.styles[i]!==1) continue;
    const [a,b,u,v]=edge, sign=inside(pts,a-v*.25,b+u*.25) ? -1 : 1;
    for(let y=3.15;y<h-2;y+=3.15)
      parts.push({base,x:a-sign*v*.54,z:b+sign*u*.54,y,w:4,d:1.36,t:.21,angle:-Math.atan2(v,u)});
  }
  if (!parts.length) return null;
  const mesh=new THREE.InstancedMesh(new THREE.BoxGeometry(),new THREE.MeshStandardMaterial({color:0xbdbcb4}),parts.length);
  mesh.receiveShadow=true;
  const temp=new THREE.Object3D();
  mesh.userData.place=scale=>{
    parts.forEach(({base,x,z,y,w,d,t,angle},i)=>{
      temp.position.set(x,base*scale+y,z);
      temp.scale.set(w,t,d);
      temp.rotation.y=angle;
      temp.updateMatrix();
      mesh.setMatrixAt(i,temp.matrix);
    });
    mesh.instanceMatrix.needsUpdate=true;
    mesh.computeBoundingSphere();
  };
  return mesh;
}

// Instance transform scales X/Z by trunk radius and Y by branching height.
export function branchGeometry() {
  const trunk = new THREE.CylinderGeometry(.72,1,1,5,1,true).translate(0,.5,0);
  const pieces = [trunk.toNonIndexed()];
  for (let i=0;i<4;i++) {
    const limb = new THREE.CylinderGeometry(.16,.42,1,4,1,true).toNonIndexed();
    const pos=limb.getAttribute('position'), angle=i*2.4;
    for (let j=0;j<pos.count;j++) {
      const t=pos.getY(j)+.5;
      pos.setXYZ(j,pos.getX(j)+Math.cos(angle)*t*3.7,.63+i*.065+t*.44,pos.getZ(j)+Math.sin(angle)*t*3.7);
    }
    limb.computeVertexNormals();
    pieces.push(limb);
  }
  return mergeGeometries(pieces);
}
