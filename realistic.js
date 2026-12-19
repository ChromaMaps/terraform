// Display-only materials. No displacements or edits to sampled terrain.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

import {noise} from './surface-noise.js?v=4.8.0';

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
  const uniforms = material.userData.surface = {
    aerial:{value:null}, usePhoto:{value:false}, cover:{value:null},
    reflectSky:{value:true},
    horizon:{value:new THREE.Color(0xe8d9c8)},
    sunDir:{value:new THREE.Vector3(-.6,.45,.65).normalize()},
    sunColor:{value:new THREE.Color(0xffd29d)},
  };
  material.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, uniforms);
    const vary = 'varying vec2 groundUV, photoUV; varying vec3 site; varying float sky, slope;';
    sh.vertexShader = vary + 'attribute vec2 aerialUV; attribute float occlusion;\n' + sh.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      groundUV=uv; photoUV=aerialUV; site=position; sky=occlusion; slope=1.-normal.y;`);
    sh.fragmentShader = vary + 'uniform sampler2D aerial,cover; uniform bool usePhoto, reflectSky; uniform vec3 horizon, sunDir, sunColor;\n' + noise + '\n' + sh.fragmentShader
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
        float waterMask=step(layer.r+.09,layer.b)*step(layer.g+.015,layer.b);
        float wet=waterMask*smoothstep(.15,.72,layer.a);
        float bankEdge=waterMask*layer.a*(1.-wet);
        float groundPx=max(length(fwidth(p)),.001);
        float fineAA=1.-smoothstep(.18,.75,groundPx);
        float rippleAA=1.-smoothstep(.25,1.2,groundPx);
        float nearMix=(1.-smoothstep(300.,1400.,length(vViewPosition)))*fineAA;
        float fine=nearMix>0. || (wet>0. && rippleAA>0.) ? grain(p*1.9) : .5;
        vec3 baseColour=mix(soil,layer.rgb,layer.a);
        baseColour*=mix(1.,.76,bankEdge);
        baseColour*=sky*(.87+.17*patches+.08*(fine-.5)*nearMix);
        float waves=wet>0. ? grain(vec2(p.x*1.3,p.y*.38)+patches*2.8) : .5;
        float ripple=wet>0. && rippleAA>0. ? mix(.5,grain(vec2(p.x*3.6-p.y*.8,p.y*2.4+p.x*.6)),rippleAA) : .5;
        vec3 deepWater=mix(vec3(.020,.088,.118),vec3(.048,.165,.205),.35+.45*waves);
        diffuseColor.rgb=mix(baseColour,deepWater,wet);`)
      .replace('#include <roughnessmap_fragment>',`
        #include <roughnessmap_fragment>
        roughnessFactor=mix(roughnessFactor,.10+.10*waves,wet);`)
      .replace('#include <normal_fragment_maps>',`
        #include <normal_fragment_maps>
        normal=normalize(normal+vec3((waves-.5)*.09+(ripple-.5)*.05,(fine-.5)*.05*rippleAA,0.)*wet);`)
      .replace('#include <opaque_fragment>',`
        // Live sky reflection, Schlick Fresnel and directional sun glint on water surfaces.
        if (reflectSky && wet>.01) {
          vec3 eye=isOrthographic ? vec3(0.,0.,1.) : normalize(vViewPosition);
          vec3 rayDir=normalize(inverseTransformDirection(reflect(-eye,normal),viewMatrix));
          float ndotv=clamp(abs(dot(eye,normal)),0.,1.);
          float fresnel=.035+.965*pow(1.-ndotv,4.5);
          vec3 zenith=mix(vec3(.06,.19,.37),horizon,.24);
          vec3 skyBand=mix(horizon*1.02,zenith,smoothstep(-.02,.52,rayDir.y));
          float clouds=grain(rayDir.xz*3.2+p*.006);
          vec3 wRef=skyBand*(.84+.24*clouds);
          float sunAlign=max(dot(rayDir,sunDir),0.);
          float glint=(pow(sunAlign,84.)*1.15+pow(sunAlign,14.)*.22)*smoothstep(-.04,.16,sunDir.y);
          wRef+=sunColor*glint*(.75+.5*ripple);
          outgoingLight=mix(outgoingLight,wRef,clamp(wet*(.16+.72*fresnel),0.,.86));
        }
        #include <opaque_fragment>`);
  };
  return material;
}

// Façade coordinates follow each wall in metres. Use derivatives to fade
// subpixel mullions and sills, preventing moiré when viewed from far away.
export {buildingMaterial} from './facade-material.js?v=4.8.0';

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
    const key = matOpts ? `${color}:${matOpts.r}:${matOpts.m}:${matOpts.wire?1:0}` : String(color);
    if (!batches.has(key)) batches.set(key, { color, matOpts, geos: [] });
    batches.get(key).geos.push((geo.index ? geo.toNonIndexed() : geo).translate(x,y,z));
  };
  const GLASS = { r: 0.18, m: 0.18 }, STEEL = { r: 0.34, m: 0.42 }, TURF = { r: 0.92, m: 0 };
  const signMesh = (text, w, h, { color = '#ffffff', bg = null, border = null, font = '800 76px "Inter Tight","Segoe UI",system-ui,sans-serif', emblem = null, sub = null, side = THREE.DoubleSide } = {}) => {
    const cv = document.createElement('canvas');
    cv.width = 1024; cv.height = Math.max(128, Math.round(1024 * h / w));
    const c = cv.getContext('2d');
    if (bg) {
      c.fillStyle = bg; c.fillRect(0, 0, cv.width, cv.height);
      if (border) { c.strokeStyle = border; c.lineWidth = 10; c.strokeRect(5, 5, cv.width - 10, cv.height - 10); }
    } else {
      c.shadowColor = 'rgba(0,0,0,0.45)'; c.shadowBlur = 10; c.shadowOffsetY = 3;
    }
    c.textAlign = emblem ? 'left' : 'center';
    c.textBaseline = 'middle';
    const cy = sub ? cv.height * 0.40 : cv.height * 0.52;
    if (emblem === 'red-ring') {
      c.strokeStyle = color; c.lineWidth = 16; c.lineCap = 'round';
      c.beginPath(); c.arc(92, cy, 40, -0.5, 2.5); c.stroke();
      c.beginPath(); c.arc(100, cy, 40, 2.6, 5.7); c.stroke();
    }
    c.fillStyle = color; c.font = font;
    c.fillText(text, emblem ? 168 : cv.width / 2, cy);
    if (sub) {
      c.font = '700 44px "Inter Tight","Segoe UI",system-ui,sans-serif';
      c.globalAlpha = 0.92;
      c.fillText(sub, emblem ? 168 : cv.width / 2, cv.height * 0.74);
    }
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({
      map: tex, transparent: !bg, alphaTest: bg ? 0 : 0.08, side, depthWrite: !!bg
    }));
    m.renderOrder = 3;
    return m;
  };
  const clockDialMat = () => {
    const cv = document.createElement('canvas'); cv.width = cv.height = 256;
    const c = cv.getContext('2d');
    c.fillStyle = '#f5eedb'; c.beginPath(); c.arc(128, 128, 122, 0, Math.PI * 2); c.fill();
    c.strokeStyle = '#c89f3f'; c.lineWidth = 10; c.stroke();
    c.strokeStyle = '#262b30'; c.lineWidth = 3; c.beginPath(); c.arc(128, 128, 96, 0, Math.PI * 2); c.stroke();
    c.fillStyle = '#1f252a'; c.font = '700 22px Georgia, serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    const rom = ['XII','I','II','III','IV','V','VI','VII','VIII','IX','X','XI'];
    for (let i = 0; i < 12; i++) {
      const a = -Math.PI / 2 + i * Math.PI / 6;
      c.fillText(rom[i], 128 + Math.cos(a) * 80, 128 + Math.sin(a) * 80);
    }
    c.strokeStyle = '#181c20'; c.lineCap = 'round';
    c.lineWidth = 9; c.beginPath(); c.moveTo(128, 128); c.lineTo(128 - 34, 128 - 28); c.stroke();
    c.lineWidth = 6; c.beginPath(); c.moveTo(128, 128); c.lineTo(128 + 48, 128 - 38); c.stroke();
    c.fillStyle = '#c89f3f'; c.beginPath(); c.arc(128, 128, 8, 0, Math.PI * 2); c.fill();
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    return new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide });
  };
  const extraSigns = [];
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
    // Scoreboard display graphic & turf end-zone lettering.
    const sb = signMesh('COMMONWEALTH STADIUM', 32, 11.5, { color: '#f2c94c', bg: '#153a28', border: '#f2c94c', font: '800 58px "Inter Tight","Segoe UI",sans-serif', sub: 'EDMONTON ELKS' });
    sb.position.set(0, 17, -96.4); extraSigns.push(sb);
    for (const [ez, rot] of [[-64, 0], [64, Math.PI]]) {
      const ezSign = signMesh('EDMONTON', 44, 11, { color: '#f2c94c', bg: '#205536', font: '900 112px "Inter Tight","Segoe UI",sans-serif' });
      ezSign.rotation.x = -Math.PI / 2; ezSign.rotation.z = rot; ezSign.position.set(0, 0.56, ez); extraSigns.push(ezSign);
    }
  } else if (site.key === 'leg') {
    // Alberta Legislature Building: Beaux-Arts sandstone drum, colonnade, copper dome, pediment wings & north portico.
    const stone = 0xd6b988, light = 0xedd7ae, dark = 0x9b8662, copper = 0x4f7f73, win = 0x263a47;
    // Beaux-Arts drum colonnade (20 Corinthian columns), cornice & green-copper ribbed dome.
    add(new THREE.CylinderGeometry(10.2, 11.8, 22, 32), 0, 26, -16, stone);
    for (let i = 0; i < 20; i++) {
      const a = i * Math.PI / 10;
      add(new THREE.CylinderGeometry(0.56, 0.66, 12.5, 8), 10.6 * Math.sin(a), 30, -16 + 10.6 * Math.cos(a), light);
      add(new THREE.BoxGeometry(1.1, 4.5, 0.8).rotateY(a), 10.2 * Math.sin(a), 29.5, -16 + 10.2 * Math.cos(a), win, GLASS);
    }
    add(new THREE.CylinderGeometry(12.2, 12.0, 2.6, 32), 0, 37.2, -16, light);
    add(new THREE.SphereGeometry(11.4, 32, 14, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 1.28, 1), 0, 38.2, -16, copper);
    // Subtle raised copper dome ribs.
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4;
      add(new THREE.TorusGeometry(11.45, 0.16, 4, 24, Math.PI).scale(1, 1.28, 1).rotateY(a), 0, 38.2, -16, light);
    }
    add(new THREE.CylinderGeometry(2.1, 2.7, 5, 12), 0, 53.5, -16, light);
    add(new THREE.ConeGeometry(2.6, 5.5, 12), 0, 58.6, -16, copper);
    // Classical north entrance colonnade portico & triangular pediment flanking the central drum.
    add(new THREE.BoxGeometry(22, 18, 6), 0, 9, 4, stone);
    for (let x = -8; x <= 8; x += 3.2) add(new THREE.CylinderGeometry(0.55, 0.65, 14, 8), x, 10, 7.6, light);
    const ped = new THREE.Shape();
    ped.moveTo(-12.5, 0); ped.lineTo(12.5, 0); ped.lineTo(0, 5.5); ped.closePath();
    add(new THREE.ExtrudeGeometry(ped, { depth: 6.5, bevelEnabled: false }).translate(0, 18, 2), 0, 0, 0, light);
    add(new THREE.BoxGeometry(25, 1.2, 7.2), 0, 17.6, 5, dark);
  } else if (site.key === 'saddledome') {
    // Scotiabank Saddledome: reverse hyperbolic paraboloid concrete shell roof & flared drum wall.
    const concrete = 0xd2d0c8, darkWall = 0x565d64, roofTint = 0xe1e0d9, accent = 0x99342d;
    const R = 67, rings = 16, segs = 48, theta0 = -0.68, thick = 1.5;
    const saddleY = (r, a) => 31.2 + 11.4 * (r / R) ** 2 * Math.cos(2 * (a - theta0));
    const saddleShell = () => {
      const pos = [], idx = [];
      for (let side = 0; side < 2; side++) {
        const base = pos.length / 3;
        for (let ir = 0; ir <= rings; ir++) {
          const r = R * ir / rings;
          for (let is = 0; is <= segs; is++) {
            const a = is / segs * Math.PI * 2;
            pos.push(r * Math.cos(a), saddleY(r, a) - side * thick, r * Math.sin(a));
          }
        }
        const stride = segs + 1;
        for (let ir = 0; ir < rings; ir++) for (let is = 0; is < segs; is++) {
          const a = base + ir * stride + is, b = a + 1, c = a + stride, d = c + 1;
          if (side === 0) idx.push(a, b, c, b, d, c);
          else idx.push(a, c, b, b, c, d);
        }
      }
      // Rim beam fascia closing top & bottom of the saddle shell.
      const rimBase = pos.length / 3;
      for (let is = 0; is <= segs; is++) {
        const a = is / segs * Math.PI * 2, x = R * Math.cos(a), z = R * Math.sin(a), y = saddleY(R, a);
        pos.push(x, y, z, x, y - thick * 1.45, z);
      }
      for (let is = 0; is < segs; is++) {
        const a = rimBase + is * 2, b = a + 1, c = a + 2, d = a + 3;
        idx.push(a, c, b, b, c, d);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setIndex(idx);
      g.computeVertexNormals();
      return g;
    };
    add(saddleShell(), 0, 0, 0, roofTint);
    // Flared drum wall following the saddle underside + dark concourse glazing + structural buttress fins.
    const drumPos = [], drumIdx = [], glassPos = [], glassIdx = [];
    for (let is = 0; is <= segs; is++) {
      const a = is / segs * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
      const yTop = saddleY(R * 0.94, a) - thick * 1.2, rTop = R * 0.94, rMid = 57.5, rBot = 53.5;
      drumPos.push(rBot * ca, 0, rBot * sa, rMid * ca, 10.5, rMid * sa, rTop * ca, yTop, rTop * sa);
      glassPos.push((rMid + 0.5) * ca, 5.2, (rMid + 0.5) * sa, (rMid + 1.1) * ca, 10.4, (rMid + 1.1) * sa);
    }
    for (let is = 0; is < segs; is++) {
      const a = is * 3, b = a + 3;
      drumIdx.push(a, a + 1, b, b, a + 1, b + 1, a + 1, a + 2, b + 1, b + 1, a + 2, b + 2);
      const ga = is * 2, gb = ga + 2;
      glassIdx.push(ga, ga + 1, gb, gb, ga + 1, gb + 1);
    }
    const drumG = new THREE.BufferGeometry();
    drumG.setAttribute('position', new THREE.Float32BufferAttribute(drumPos, 3));
    drumG.setIndex(drumIdx); drumG.computeVertexNormals();
    add(drumG, 0, 0, 0, concrete);
    const glG = new THREE.BufferGeometry();
    glG.setAttribute('position', new THREE.Float32BufferAttribute(glassPos, 3));
    glG.setIndex(glassIdx); glG.computeVertexNormals();
    add(glG, 0, 0, 0, 0x26424f, GLASS);
    // 24 radial precast concrete buttress piers & subtle base plinth.
    for (let k = 0; k < 24; k++) {
      const a = k / 24 * Math.PI * 2, yH = saddleY(R * 0.93, a) - thick;
      const fin = new THREE.BoxGeometry(2.2, yH, 1.3).rotateY(-a);
      add(fin, Math.cos(a) * 58.5, yH / 2, Math.sin(a) * 58.5, darkWall);
    }
    add(new THREE.CylinderGeometry(54.2, 55.2, 1.8, 48), 0, 0.9, 0, accent);
    // Scotiabank Saddledome concourse signage on NW & SE flanks.
    for (const a of [-2.25, 0.89]) {
      const s = signMesh('Scotiabank', 34, 6.2, { color: '#e3262e', font: '800 90px "Inter Tight","Segoe UI",sans-serif', sub: 'SADDLEDOME' });
      s.position.set(Math.cos(a) * 60.2, 18.2, Math.sin(a) * 60.2);
      s.rotation.y = Math.atan2(Math.cos(a), Math.sin(a));
      extraSigns.push(s);
    }
  } else if (site.key === 'peace') {
    // Peace Bridge (Santiago Calatrava): 126 m crimson helical steel pedestrian tube across Bow River.
    const red = 0xb82226, white = 0xeceee9, deckCol = 0xc9c7bf, pathCol = 0x99302c;
    const L = 126, half = L / 2, bearing = -0.8347; // NW Sunnyside -> SE Downtown
    const rot = g => g.rotateY(bearing);
    const strut = (ax, ay, az, bx, by, bz, r) => {
      const len = Math.hypot(bx - ax, by - ay, bz - az);
      const g = new THREE.CylinderGeometry(r, r, len, 5);
      const dir = new THREE.Vector3(bx - ax, by - ay, bz - az).normalize();
      g.applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir)));
      return rot(g.translate((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2));
    };
    // Concrete deck, central cycleway stripe, and bank abutments extending down into the riverbanks.
    add(rot(new THREE.BoxGeometry(L, 0.85, 7.6).translate(0, 0.42, 0)), 0, 0, 0, deckCol);
    add(rot(new THREE.BoxGeometry(L - 2, 0.08, 2.2).translate(0, 0.88, 0)), 0, 0, 0, pathCol);
    for (const s of [-1, 1]) add(rot(new THREE.BoxGeometry(7.5, 7.5, 9.2).translate(s * (half + 1.5), -2.9, 0)), 0, 0, 0, deckCol);
    // Longitudinal crimson edge girders & crown spine beam.
    for (const sz of [-3.95, 3.95]) add(rot(new THREE.BoxGeometry(L, 0.65, 0.48).translate(0, 0.55, sz)), 0, 0, 0, red, STEEL);
    add(rot(new THREE.BoxGeometry(L - 2, 0.45, 0.55).translate(0, 5.95, 0)), 0, 0, 0, red, STEEL);
    // Counter-winding helical crimson steel lattice ribs along the elliptical tube.
    const bays = 14, dx = L / bays, arcSteps = 8, rz = 4.05, ry = 5.05;
    for (let b = 0; b < bays; b++) {
      const x0 = -half + b * dx;
      for (const dir of [-1, 1]) {
        for (let k = 0; k < arcSteps; k++) {
          const t0 = k / arcSteps, t1 = (k + 1) / arcSteps;
          const a0 = -Math.PI * 0.06 + t0 * Math.PI * 1.12, a1 = -Math.PI * 0.06 + t1 * Math.PI * 1.12;
          const sx0 = x0 + (dir > 0 ? t0 : 1 - t0) * dx, sx1 = x0 + (dir > 0 ? t1 : 1 - t1) * dx;
          add(strut(sx0, 0.85 + Math.sin(a0) * ry, Math.cos(a0) * rz, sx1, 0.85 + Math.sin(a1) * ry, Math.cos(a1) * rz, 0.24), 0, 0, 0, red, STEEL);
        }
      }
      // Clean white interior stiffening hoops at every bay node.
      for (let k = 0; k < 6; k++) {
        const a0 = k / 6 * Math.PI, a1 = (k + 1) / 6 * Math.PI;
        add(strut(x0, 0.9 + Math.sin(a0) * (ry - 0.35), Math.cos(a0) * (rz - 0.32), x0, 0.9 + Math.sin(a1) * (ry - 0.35), Math.cos(a1) * (rz - 0.32), 0.13), 0, 0, 0, white);
      }
    }
    // Curved glass roof skylight capping the helical tube.
    const canopy = new THREE.CylinderGeometry(3.55, 3.55, L - 4, 12, 1, true, -Math.PI * 0.36, Math.PI * 0.72).rotateZ(Math.PI / 2).scale(1, 0.65, 1).translate(0, 3.65, 0);
    add(rot(canopy), 0, 0, 0, 0x3b6c7d, GLASS);
  } else if (site.key === 'rogers_to') {
    // Rogers Centre (Toronto): circular concrete stadium drum + 3-tier white retractable spherical dome.
    const concrete = 0xc9c6be, darkWall = 0x5c636a, dome = 0xe9ecee, ribCol = 0xc5cdd2;
    const R = 104, hWall = 33;
    add(new THREE.CylinderGeometry(R, R * 0.96, hWall, 48), 0, hWall / 2, 0, concrete);
    add(new THREE.CylinderGeometry(R + 1.2, R + 1.2, 5.5, 48, 1, true), 0, 14, 0, 0x264454, GLASS);
    for (let k = 0; k < 24; k++) {
      const a = k / 24 * Math.PI * 2;
      add(new THREE.BoxGeometry(3.4, hWall + 2, 2.2).rotateY(-a), Math.cos(a) * (R + 0.6), (hWall + 2) / 2, Math.sin(a) * (R + 0.6), darkWall);
    }
    // North Marriott hotel glass slab integrated into the stadium rim.
    add(new THREE.BoxGeometry(66, 36, 18), 0, 18, -(R - 6), concrete);
    add(new THREE.BoxGeometry(60, 26, 2), 0, 20, -(R + 3.2), 0x284e60, GLASS);
    // Iconic white nested retractable dome shells rising to ~86 m.
    const cap = new THREE.SphereGeometry(R * 0.99, 40, 14, 0, Math.PI * 2, 0, Math.PI * 0.44).scale(1, 0.56, 1);
    add(cap, 0, hWall - 4, 0, dome);
    // Stepped retractable roof arches & structural track ribs along the N-S axis.
    for (const [zOff, sR, sY] of [[-26, 0.92, 0.52], [0, 1.01, 0.57], [28, 0.94, 0.53]]) {
      add(new THREE.TorusGeometry(R * sR, 1.4, 6, 36, Math.PI).scale(1, sY, 1), 0, hWall - 2, zOff, ribCol, STEEL);
    }
    // Bold ROGERS CENTRE rim signage facing south (Bremner Blvd) & north (Front St).
    const rcS = signMesh('ROGERS CENTRE', 52, 8.2, { color: '#da291c', emblem: 'red-ring', font: '800 84px "Inter Tight","Segoe UI",sans-serif' });
    rcS.position.set(0, 26.2, R + 1.8); extraSigns.push(rcS);
    const rcN = signMesh('ROGERS CENTRE', 46, 7.2, { color: '#da291c', emblem: 'red-ring', font: '800 84px "Inter Tight","Segoe UI",sans-serif' });
    rcN.position.set(0, 31.2, -(R + 5.2)); rcN.rotation.y = Math.PI; extraSigns.push(rcN);
  } else if (site.key === 'canada_place') {
    // Canada Place (Vancouver): pier exhibition base, cruise terminal promenade & 5 curved PTFE sails.
    const pier = 0xbdbbb2, hall = 0xd6d4cc, sail = 0xf2f4f5, mastCol = 0xbac4ca, rail = 0xe4e8eb;
    const bearing = -0.80; // ~46 deg NE into Burrard Inlet (local -Z points NE toward harbour)
    const rot = g => g.rotateY(bearing);
    // Pier deck, white promenade trim, glazed exhibition hall podium & bow prow.
    add(rot(new THREE.BoxGeometry(74, 10, 210).translate(0, 5, 0)), 0, 0, 0, pier);
    add(rot(new THREE.BoxGeometry(76, 1.2, 212).translate(0, 9.8, 0)), 0, 0, 0, rail);
    add(rot(new THREE.BoxGeometry(62, 10, 185).translate(0, 14, -4)), 0, 0, 0, hall);
    add(rot(new THREE.BoxGeometry(63.2, 5.2, 172).translate(0, 14.2, -4)), 0, 0, 0, 0x264c5e, GLASS);
    // Vertical facade mullions framing cruise terminal concourse glass.
    for (let z = -84; z <= 76; z += 16) {
      add(rot(new THREE.BoxGeometry(63.8, 10.2, 1.1).translate(0, 14, z)), 0, 0, 0, rail);
    }
    // Five double-peaked concave tensile PTFE sails with twin angled masts and tension cables.
    const strut = (ax, ay, az, bx, by, bz, r) => {
      const v = new THREE.Vector3(bx - ax, by - ay, bz - az), len = v.length();
      const g = new THREE.CylinderGeometry(r, r * 1.15, len, 5);
      g.applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.normalize())));
      add(rot(g.translate((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2)), 0, 0, 0, mastCol, STEEL);
    };
    for (let i = 0; i < 5; i++) {
      const z0 = -74 + i * 35;
      // Twin-peaked hyperbolic tent panels sloping smoothly from high central ridge to outer tie-downs.
      for (const sx of [-1, 1]) {
        const g = new THREE.ConeGeometry(16, 17, 4).rotateY(Math.PI / 4).scale(0.95, 1, 1.08);
        add(rot(g.translate(sx * 10.5, 27.5, z0)), 0, 0, 0, sail);
        strut(sx * 10.5, 19, z0, sx * 10.5, 37.5, z0, 0.32);
        strut(sx * 10.5, 37.0, z0, sx * 27, 19.5, z0, 0.14);
        strut(sx * 10.5, 37.0, z0, sx * 10.5, 19.5, z0 - 15, 0.12);
        strut(sx * 10.5, 37.0, z0, sx * 10.5, 19.5, z0 + 15, 0.12);
      }
      // High cross-cable linking twin peaks.
      strut(-10.5, 36.8, z0, 10.5, 36.8, z0, 0.18);
    }
    // Cruise terminal CANADA PLACE fascia signs on south entrance & east/west flanks.
    const cpS = signMesh('CANADA PLACE', 34, 4.8, { color: '#1b4f82', bg: '#f2f5f7', font: '800 76px "Inter Tight","Segoe UI",sans-serif' });
    cpS.position.set(0, 16.5, 89.2).applyAxisAngle(new THREE.Vector3(0, 1, 0), bearing);
    cpS.rotation.y = bearing; extraSigns.push(cpS);
    for (const sx of [-32.2, 32.2]) {
      const cpF = signMesh('CANADA PLACE', 36, 4.8, { color: '#f4f7f9', font: '800 78px "Inter Tight","Segoe UI",sans-serif' });
      cpF.position.set(sx, 17.5, -4).applyAxisAngle(new THREE.Vector3(0, 1, 0), bearing);
      cpF.rotation.y = bearing + (sx > 0 ? Math.PI / 2 : -Math.PI / 2);
      extraSigns.push(cpF);
    }
  } else if (site.key === 'bc_place') {
    // BC Place (Vancouver): elliptical bowl, 36 inclined white perimeter masts and cable-net retractable roof ring.
    const concrete = 0xc9c8c2, roof = 0xedf0f1, mastCol = 0xe3e7ea, darkWall = 0x454e57;
    const rx = 108, rz = 92, hWall = 30;
    add(new THREE.CylinderGeometry(1, 0.94, hWall, 48).scale(rx, 1, rz), 0, hWall / 2, 0, concrete);
    add(new THREE.CylinderGeometry(1, 1, 8, 48, 1, true).scale(rx + 1.2, 1, rz + 1.2), 0, 22, 0, 0x274d60, GLASS);
    // Annular white PTFE roof ring + central retractable oculus skylight.
    const roofOuter = new THREE.CylinderGeometry(0.98, 1.02, 4.5, 48).scale(rx, 1, rz);
    add(roofOuter, 0, hWall + 2.2, 0, roof);
    add(new THREE.CylinderGeometry(0.56, 0.58, 5.2, 36).scale(rx, 1, rz), 0, hWall + 2.8, 0, 0x355c6e, GLASS);
    // 36 iconic inclined white steel masts (64 m) + radial tension cables meeting the inner cable ring.
    const masts = 36;
    for (let k = 0; k < masts; k++) {
      const a = k / masts * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
      const bx = ca * (rx * 0.98), bz = sa * (rz * 0.98);
      const tx = ca * (rx * 1.12), tz = sa * (rz * 1.12), ty = 64;
      const dx = tx - bx, dy = ty - 6, dz = tz - bz, len = Math.hypot(dx, dy, dz);
      const m = new THREE.CylinderGeometry(0.35, 0.65, len, 5);
      const dir = new THREE.Vector3(dx, dy, dz).normalize();
      m.applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir)));
      add(m, (bx + tx) / 2, (6 + ty) / 2, (bz + tz) / 2, mastCol, STEEL);
      // Tension cable from mast tip to roof inner ring.
      const ix = ca * (rx * 0.56), iz = sa * (rz * 0.56), iy = hWall + 5;
      const cdx = ix - tx, cdy = iy - ty, cdz = iz - tz, clen = Math.hypot(cdx, cdy, cdz);
      const cab = new THREE.CylinderGeometry(0.14, 0.14, clen, 4);
      const cdir = new THREE.Vector3(cdx, cdy, cdz).normalize();
      cab.applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), cdir)));
      add(cab, (tx + ix) / 2, (ty + iy) / 2, (tz + iz) / 2, darkWall, STEEL);
    }
    // BC PLACE signage on north & south concourse flanks.
    for (const [sz, ry] of [[-rz - 1.5, Math.PI], [rz + 1.5, 0]]) {
      const bc = signMesh('BC PLACE', 42, 7.6, { color: '#1b5fa7', bg: '#f2f5f7', font: '900 104px "Inter Tight","Segoe UI",sans-serif' });
      bc.position.set(0, 13.5, sz); bc.rotation.y = ry; extraSigns.push(bc);
    }
  } else if (site.key === 'olympic_mtl') {
    // Montreal Olympic Stadium: ribbed elliptical concrete bowl + inclined 165 m Montreal Tower & cables.
    const concrete = 0xcfcac0, darkWall = 0x555c63, roof = 0xe3e5e4, cableCol = 0x6f777f;
    const rx = 106, rz = 82, hWall = 44;
    add(new THREE.CylinderGeometry(1, 0.92, hWall, 40).scale(rx, 1, rz), 0, hWall / 2, 0, concrete);
    add(new THREE.CylinderGeometry(0.76, 0.78, 4.5, 36).scale(rx, 1, rz), 0, hWall + 2, 0, roof);
    add(new THREE.CylinderGeometry(0.42, 0.44, 5.2, 28).scale(rx, 1, rz), 0, hWall + 2.4, 0, 0x3b5868, GLASS);
    for (let k = 0; k < 28; k++) {
      const a = k / 28 * Math.PI * 2;
      add(new THREE.BoxGeometry(3.2, hWall + 5, 2.4).rotateY(-a), Math.cos(a) * (rx * 0.99), (hWall + 5) / 2, Math.sin(a) * (rz * 0.99), darkWall);
    }
    // Soaring 165 m Montreal Tower leaning 45 deg out over the stadium bowl (from south-west base).
    const base = new THREE.Vector3(0, 0, -108), tip = new THREE.Vector3(0, 165, -24);
    const tDir = tip.clone().sub(base).normalize(), tLen = base.distanceTo(tip);
    const tower = new THREE.CylinderGeometry(6.5, 16.5, tLen, 6);
    tower.applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), tDir)));
    const mid = base.clone().add(tip).multiplyScalar(0.5);
    add(tower, mid.x, mid.y, mid.z, concrete);
    add(new THREE.BoxGeometry(20, 12, 16), tip.x, tip.y - 8, tip.z, 0x264b5c, GLASS);
    // Suspension cables fanning from the tower top to the stadium rim.
    for (let k = -4; k <= 4; k++) {
      const a = k * 0.24 + Math.PI * 0.5;
      const dst = new THREE.Vector3(Math.cos(a) * (rx * 0.72), hWall + 4, Math.sin(a) * (rz * 0.72));
      const cVec = dst.clone().sub(tip), cLen = cVec.length();
      const cab = new THREE.CylinderGeometry(0.22, 0.22, cLen, 4);
      cab.applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), cVec.normalize())));
      const cm = tip.clone().add(dst).multiplyScalar(0.5);
      add(cab, cm.x, cm.y, cm.z, cableCol, STEEL);
    }
  } else if (site.key === 'biosphere') {
    // Montreal Biosphère: 76 m diameter, 62 m tall Buckminster Fuller geodesic dome on Île Sainte-Hélène.
    const steel = 0xcfd6da, deck = 0xc4c0b6;
    const R = 38, cy = 24;
    add(new THREE.CylinderGeometry(31, 33, 5, 32), 0, 2.5, 0, deck);
    // Translucent interior exhibition terraces + geodesic wireframe lattice shell.
    add(new THREE.BoxGeometry(28, 3, 24), 0, 14, 0, deck);
    add(new THREE.BoxGeometry(22, 3, 18), 0, 26, 0, deck);
    add(new THREE.IcosahedronGeometry(R, 3), 0, cy, 0, steel, { r: 0.35, m: 0.45, wire: true });
  } else if (site.key === 'oslo_opera') {
    // Oslo Opera House: sculpted Carrara marble roof wedges descending to Oslofjord + ribbed fly tower.
    const marble = 0xeeeef0, stone = 0xd6d5d0, alu = 0xc5ccd0, dark = 0x7b868e;
    const wedge = (pts, depth) => {
      const sh = new THREE.Shape();
      sh.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) sh.lineTo(pts[i][0], pts[i][1]);
      sh.closePath();
      return new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: false }).translate(0, 0, -depth / 2);
    };
    // Broad marble plinth stepping down into the fjord apron.
    add(new THREE.BoxGeometry(114, 2.2, 94), 0, 1.1, 2, marble);
    add(new THREE.BoxGeometry(108, 2.4, 82), 0, 3.4, -2, stone);
    // Main sloping public marble roof ramp descending eastward to sea level.
    add(wedge([[-38, 2], [44, 2], [44, 4.5], [-18, 21], [-38, 21]], 62), 4, 0, -2, marble);
    // Secondary southern terrace wedge descending toward the forecourt promenade.
    add(wedge([[-32, 2], [28, 2], [28, 12], [-32, 4]], 36).rotateY(Math.PI / 2), -14, 0, 22, marble);
    // Recessed sloped dark curtain-wall foyer glazing + slender vertical mullions.
    add(new THREE.BoxGeometry(62, 13.5, 50), -4, 9.2, -3, 0x24485a, GLASS);
    for (let x = -28; x <= 20; x += 8) add(new THREE.BoxGeometry(0.45, 13.6, 51), x, 9.2, -3, dark, STEEL);
    // Backstage sculpted fly tower clad in white/silver vertical ribbed aluminum.
    add(new THREE.BoxGeometry(36, 38, 34), -24, 19, -18, alu, STEEL);
    for (let z = -32; z <= -4; z += 4) add(new THREE.BoxGeometry(36.8, 36, 0.7), -24, 19, z, marble);
    add(new THREE.BoxGeometry(38.5, 2.2, 36.5), -24, 38.5, -18, stone);
  } else if (site.key === 'atomium') {
    // Atomium (Brussels): 102 m stainless-steel iron crystal with 9 spheres (R = 9 m), connecting tubes & bipods.
    const steel = 0xdce2e6, tube = 0xc4ccd2, baseCol = 0x454d54;
    const S = 29; // half-edge of unit cube -> diagonal ~100 m
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.atan(Math.SQRT1_2), Math.PI / 4, 0, 'YXZ'));
    const pts = [];
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) {
      pts.push(new THREE.Vector3(sx * S, sy * S, sz * S).applyQuaternion(q));
    }
    const minY = Math.min(...pts.map(p => p.y));
    const lift = new THREE.Vector3(0, -minY + 11, 0);
    const center = lift.clone();
    const worldPts = pts.map(p => p.clone().add(lift));
    add(new THREE.CylinderGeometry(16, 18, 4.5, 24), 0, 2.25, 0, baseCol);
    const link = (a, b, r, col) => {
      const v = b.clone().sub(a), len = v.length();
      const g = new THREE.CylinderGeometry(r, r, len, 6);
      g.applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.normalize())));
      const m = a.clone().add(b).multiplyScalar(0.5);
      add(g, m.x, m.y, m.z, col, STEEL);
    };
    // 9 reflective stainless-steel spheres (8 corners + 1 center).
    for (const p of [...worldPts, center]) add(new THREE.SphereGeometry(9, 16, 12), p.x, p.y, p.z, steel, { r: 0.16, m: 0.72 });
    // Connect center to all 8 corners + 12 cube edges.
    for (let i = 0; i < 8; i++) {
      link(center, worldPts[i], 1.5, tube);
      for (let j = i + 1; j < 8; j++) {
        if (Math.abs(worldPts[i].distanceTo(worldPts[j]) - S * 2) < 1) link(worldPts[i], worldPts[j], 1.5, tube);
      }
    }
    // 3 supporting diagonal bipod legs from the lowest middle spheres to ground.
    const low = worldPts.slice().sort((a, b) => a.y - b.y).slice(1, 4);
    for (const p of low) link(p, new THREE.Vector3(p.x * 1.12, 0, p.z * 1.12), 1.4, baseCol);
  } else if (site.key === 'sky_tower_ak') {
    // Auckland Sky Tower: 328 m fluted concrete shaft, 8 flaring base fins, multi-tier sky pods & red/white mast.
    const concrete = 0xd9d8d3, trim = 0xc1c4c7, glassCol = 0x234c60, red = 0xc0392b, white = 0xf0f1f2;
    add(new THREE.CylinderGeometry(16, 20, 10, 24), 0, 5, 0, concrete);
    add(new THREE.CylinderGeometry(5.6, 8.2, 186, 16), 0, 93, 0, concrete);
    // Eight iconic flaring vertical concrete buttress ribs anchoring the shaft base.
    for (let k = 0; k < 8; k++) {
      const a = k * Math.PI / 4;
      const g = new THREE.BoxGeometry(1.9, 54, 6.2).rotateY(-a);
      add(g, Math.cos(a) * 9.8, 27, Math.sin(a) * 9.8, trim);
    }
    // Lower Sky Deck / Orbit 360° restaurant pod (186–205 m) + vertical glass mullions.
    add(new THREE.CylinderGeometry(12.2, 8.4, 5.5, 24), 0, 186.5, 0, concrete);
    add(new THREE.CylinderGeometry(13.0, 12.2, 11.5, 24), 0, 195, 0, glassCol, GLASS);
    for (let k = 0; k < 12; k++) {
      const a = k * Math.PI / 6;
      add(new THREE.BoxGeometry(0.45, 11.8, 0.9).rotateY(-a), Math.cos(a) * 12.8, 195, Math.sin(a) * 12.8, white, STEEL);
    }
    add(new THREE.CylinderGeometry(13.6, 13.6, 2.4, 24), 0, 201.8, 0, white);
    // Upper Sky Tower observation collar & viewing deck (214–224 m).
    add(new THREE.CylinderGeometry(9.2, 10.6, 5.5, 24), 0, 212, 0, glassCol, GLASS);
    add(new THREE.CylinderGeometry(10.8, 11.6, 5.5, 24), 0, 218.5, 0, concrete);
    add(new THREE.CylinderGeometry(7.2, 10.2, 4.5, 24), 0, 223.5, 0, trim);
    // Steel communication mast with alternating white & red aviation bands rising to 328 m.
    add(new THREE.CylinderGeometry(1.1, 2.6, 36, 12), 0, 243, 0, white, STEEL);
    add(new THREE.CylinderGeometry(0.85, 1.1, 22, 10), 0, 272, 0, red, STEEL);
    add(new THREE.CylinderGeometry(0.55, 0.85, 22, 8), 0, 294, 0, white, STEEL);
    add(new THREE.CylinderGeometry(0.32, 0.55, 16, 8), 0, 313, 0, red, STEEL);
    add(new THREE.CylinderGeometry(0.16, 0.32, 11, 6), 0, 326, 0, white, STEEL);
  } else if (site.key === 'cologne_dom') {
    // Cologne Cathedral (Kölner Dom): twin 157 m Gothic west spires, nave, transept, buttresses & crossing flèche.
    const stone = 0x8f8c84, dark = 0x5c5b56, roof = 0x587268, glass = 0x2a4552;
    // Main nave (W–E along X, ~140 m) & crossing transept (~86 m along Z).
    add(new THREE.BoxGeometry(118, 43, 34), 10, 21.5, 0, stone);
    add(new THREE.BoxGeometry(122, 24, 48), 10, 12, 0, dark); // lower side aisles
    add(new THREE.BoxGeometry(30, 43, 84), 18, 21.5, 0, stone); // transept
    // Pitched copper-patina nave and transept roofs (crisp straight gable ridges).
    const gableRoof = (len, span, rise) => {
      const sh = new THREE.Shape();
      sh.moveTo(-span / 2, 0); sh.lineTo(span / 2, 0); sh.lineTo(0, rise); sh.closePath();
      return new THREE.ExtrudeGeometry(sh, { depth: len, bevelEnabled: false }).translate(0, 0, -len / 2);
    };
    add(gableRoof(118, 35, 18).rotateY(Math.PI / 2), 10, 43, 0, roof);
    add(gableRoof(84, 31, 18), 18, 43, 0, roof);
    // East choir apse cylinder & conical roof.
    add(new THREE.CylinderGeometry(16, 17, 43, 12), 68, 21.5, 0, stone);
    add(new THREE.ConeGeometry(17.5, 19, 12), 68, 52.5, 0, roof);
    // Central crossing flèche spire (109 m).
    add(new THREE.CylinderGeometry(1.6, 3.2, 26, 8), 18, 69, 0, dark);
    add(new THREE.ConeGeometry(2.6, 31, 8), 18, 95, 0, roof);
    // Twin iconic 157 m Gothic west facade spires flanking the west portal.
    add(new THREE.BoxGeometry(24, 52, 54), -52, 26, 0, stone);
    add(new THREE.BoxGeometry(2, 28, 12), -64.5, 18, 0, glass, GLASS);
    for (const sz of [-18.5, 18.5]) {
      add(new THREE.BoxGeometry(20, 74, 20), -52, 37, sz, stone);
      add(new THREE.BoxGeometry(16, 22, 16), -52, 85, sz, dark);
      add(new THREE.CylinderGeometry(5.6, 7.6, 18, 8), -52, 105, sz, stone);
      add(new THREE.ConeGeometry(6.8, 46, 8), -52, 134.5, sz, dark);
      // Four corner spirelets around each tower belfry.
      for (const [ox, oz] of [[-8.5,-8.5],[8.5,-8.5],[-8.5,8.5],[8.5,8.5]]) {
        add(new THREE.ConeGeometry(1.6, 16, 5), -52 + ox, 84, sz + oz, stone);
      }
    }
    // Flying buttress pinnacle rhythm along the nave walls.
    for (let x = -34; x <= 56; x += 15) {
      if (Math.abs(x - 18) < 12) continue;
      for (const sz of [-23, 23]) {
        add(new THREE.BoxGeometry(2.4, 34, 4.5), x, 17, sz, dark);
        add(new THREE.ConeGeometry(1.6, 10, 4), x, 39, sz, stone);
      }
    }
  } else if (site.key === 'lions_gate') {
    // Lions Gate Bridge (Vancouver): 3-span green Art Deco suspension bridge across Burrard Inlet.
    const green = 0x5c856d, deckCol = 0x506c5c, road = 0x454a50, cable = 0x3b4e43;
    const bearing = 1.00; // aligned to OSM First Narrows crossing (tower-to-tower along local X)
    const rot = g => g.rotateY(bearing);
    const L = 844, mainHalf = 236, deckY = 61, towerH = 111, hw = 6.2;
    // Steel truss deck + asphalt roadway.
    add(rot(new THREE.BoxGeometry(L, 4.5, hw * 2).translate(0, deckY - 2.2, 0)), 0, 0, 0, deckCol, STEEL);
    add(rot(new THREE.BoxGeometry(L, 0.5, hw * 1.75).translate(0, deckY + 0.25, 0)), 0, 0, 0, road);
    // Twin 111 m Art Deco steel towers with arched cross-beams.
    for (const sx of [-mainHalf, mainHalf]) {
      for (const sz of [-hw - 0.8, hw + 0.8]) {
        add(rot(new THREE.BoxGeometry(5.5, towerH, 4.5).translate(sx, towerH / 2, sz)), 0, 0, 0, green, STEEL);
        add(rot(new THREE.BoxGeometry(8.5, 16, 7.5).translate(sx, 8, sz)), 0, 0, 0, 0xbab7ae); // concrete pier base
      }
      for (const cy of [28, 48, 78, 96, 108]) {
        add(rot(new THREE.BoxGeometry(4.2, cy === 108 ? 4.5 : 2.8, hw * 2 + 2.4).translate(sx, cy, 0)), 0, 0, 0, green, STEEL);
      }
    }
    // Catenary main cables and vertical suspender ropes on both sides.
    const cableY = x => {
      const ax = Math.abs(x);
      if (ax <= mainHalf) return deckY + 6 + (towerH - deckY - 6) * (ax / mainHalf) ** 2;
      const t = Math.min(1, (ax - mainHalf) / (L / 2 - mainHalf));
      return towerH - (towerH - deckY - 1) * t;
    };
    const segs = 28;
    for (const sz of [-hw - 0.8, hw + 0.8]) {
      for (let i = 0; i < segs; i++) {
        const x0 = -L / 2 + i * L / segs, x1 = x0 + L / segs;
        const y0 = cableY(x0), y1 = cableY(x1);
        const len = Math.hypot(x1 - x0, y1 - y0);
        const g = new THREE.CylinderGeometry(0.42, 0.42, len, 5);
        const dir = new THREE.Vector3(x1 - x0, y1 - y0, 0).normalize();
        g.applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir)));
        add(rot(g.translate((x0 + x1) / 2, (y0 + y1) / 2, sz)), 0, 0, 0, cable, STEEL);
        if (i > 0 && i % 2 === 0 && Math.abs(Math.abs(x0) - mainHalf) > 10) {
          const sy = cableY(x0);
          if (sy > deckY + 2) add(rot(new THREE.CylinderGeometry(0.14, 0.14, sy - deckY, 4).translate(x0, (sy + deckY) / 2, sz)), 0, 0, 0, green, STEEL);
        }
      }
    }
  } else if (site.key === 'louvre_pyramid') {
    // Louvre Pyramid (Cour Napoléon): main 35.4 m × 21.6 m glass pyramid + 3 flanking pyramids & reflecting pool.
    const bearing = -0.43; // Cour Napoléon axis
    const rot = g => g.rotateY(bearing);
    const addPyr = (px, pz, w, h) => {
      const r0 = w * 0.7071;
      add(rot(new THREE.ConeGeometry(r0, h, 4).rotateY(Math.PI / 4).translate(px, h / 2, pz)), 0, 0, 0, 0x457c90, GLASS);
      const ribLen = Math.hypot(w / 2, w / 2, h);
      for (let c = 0; c < 4; c++) {
        const sx = c % 2 ? 1 : -1, sz = c < 2 ? 1 : -1;
        const rib = new THREE.CylinderGeometry(0.13, 0.17, ribLen, 4);
        const dir = new THREE.Vector3(-sx * w / 2, h, -sz * w / 2).normalize();
        rib.applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir)));
        add(rot(rib.translate(px + sx * w / 4, h / 2, pz + sz * w / 4)), 0, 0, 0, 0xd4dbdf, STEEL);
      }
      for (let k = 1; k <= (w > 20 ? 5 : 2); k++) {
        const rk = r0 * k / (w > 20 ? 6 : 3);
        add(rot(new THREE.CylinderGeometry(rk, rk + 0.08, 0.1, 4, true).rotateY(Math.PI / 4).translate(px, h * (1 - k / (w > 20 ? 6 : 3)), pz)), 0, 0, 0, 0xd4dbdf, STEEL);
      }
    };
    add(rot(new THREE.BoxGeometry(54, 0.4, 54).translate(0, 0.2, 0)), 0, 0, 0, 0x2b6275, GLASS);
    add(rot(new THREE.BoxGeometry(36.8, 0.6, 36.8).translate(0, 0.3, 0)), 0, 0, 0, 0xd5d0c6);
    addPyr(0, 0, 35.4, 21.6);
    for (const [qx, qz] of [[-24, 24], [24, 24], [0, -28]]) addPyr(qx, qz, 9.5, 5.8);
  } else if (site.key === 'arc_triomphe') {
    // Arc de Triomphe (Paris): 50 m × 45 m × 22 m limestone arch with piers, relief bands & vaulted openings.
    const stone = 0xd8d1c1, dark = 0xa9a18e, cream = 0xe3dccb, bearing = -0.46;
    const rot = g => g.rotateY(bearing);
    // Stepped circular granite plinth.
    add(rot(new THREE.CylinderGeometry(28, 29, 0.7, 32).translate(0, 0.35, 0)), 0, 0, 0, dark);
    // Four piers framing central vault (14.6 m) and projecting pedestal reliefs.
    for (const sx of [-14.8, 14.8]) {
      add(rot(new THREE.BoxGeometry(15.2, 31, 22).translate(sx, 15.5, 0)), 0, 0, 0, stone);
      add(rot(new THREE.BoxGeometry(16.4, 3.2, 23.4).translate(sx, 1.6, 0)), 0, 0, 0, dark);
      // High-relief sculptural group blocks (La Marseillaise etc.) on front & back piers.
      for (const sz of [-11.5, 11.5]) {
        add(rot(new THREE.BoxGeometry(5.6, 11.5, 1.6).translate(sx, 12.5, sz)), 0, 0, 0, cream);
        add(rot(new THREE.BoxGeometry(8.5, 1.4, 1.2).translate(sx, 18.8, sz)), 0, 0, 0, dark);
      }
      // Subtle recessed side-arch niche along E/W faces.
      add(rot(new THREE.BoxGeometry(15.6, 16, 8.2).translate(sx, 10, 0)), 0, 0, 0, 0x3b3831);
    }
    // Arch spandrel wall + closed curved barrel vault opening.
    const archShape = new THREE.Shape();
    archShape.moveTo(-22.5, 22); archShape.lineTo(-22.5, 34); archShape.lineTo(22.5, 34); archShape.lineTo(22.5, 22);
    archShape.lineTo(7.4, 22);
    archShape.absarc(0, 22, 7.4, 0, Math.PI, false);
    archShape.closePath();
    add(rot(new THREE.ExtrudeGeometry(archShape, { depth: 22, bevelEnabled: false }).translate(0, 0, -11)), 0, 0, 0, stone);
    // Grand sculpted frieze, projecting cornice, attic parapet & crown moulding (34–50 m).
    add(rot(new THREE.BoxGeometry(45.8, 3.8, 22.8).translate(0, 35.9, 0)), 0, 0, 0, cream);
    add(rot(new THREE.BoxGeometry(48.0, 2.4, 25.0).translate(0, 39.0, 0)), 0, 0, 0, dark);
    add(rot(new THREE.BoxGeometry(45.8, 8.2, 22.8).translate(0, 44.3, 0)), 0, 0, 0, stone);
    for (let x = -18; x <= 18; x += 6) {
      for (const sz of [-11.6, 11.6]) add(rot(new THREE.BoxGeometry(2.6, 2.6, 0.5).translate(x, 44.5, sz)), 0, 0, 0, cream);
    }
    add(rot(new THREE.BoxGeometry(47.4, 1.5, 24.4).translate(0, 49.2, 0)), 0, 0, 0, dark);
  } else if (site.key === 'notre_dame') {
    // Notre-Dame de Paris: twin 69 m flat-topped Gothic west towers, nave/transept lead roofs & 96 m crossing spire.
    const stone = 0xd2cbb8, dark = 0x9b9484, lead = 0x5d6469, glass = 0x264354, bearing = -0.38;
    const rot = g => g.rotateY(bearing);
    const gable = (len, span, rise) => {
      const sh = new THREE.Shape();
      sh.moveTo(-span / 2, 0); sh.lineTo(span / 2, 0); sh.lineTo(0, rise); sh.closePath();
      return new THREE.ExtrudeGeometry(sh, { depth: len, bevelEnabled: false }).translate(0, 0, -len / 2);
    };
    // Nave (W–E along local X), transept, east choir apse & crisp lead roofs.
    add(rot(new THREE.BoxGeometry(108, 35, 32).translate(10, 17.5, 0)), 0, 0, 0, stone);
    add(rot(new THREE.BoxGeometry(110, 20, 42).translate(10, 10, 0)), 0, 0, 0, dark);
    add(rot(new THREE.BoxGeometry(18, 35, 48).translate(14, 17.5, 0)), 0, 0, 0, stone);
    add(rot(gable(108, 33, 13).rotateY(Math.PI / 2).translate(10, 35, 0)), 0, 0, 0, lead);
    add(rot(gable(48, 19, 12).translate(14, 35, 0)), 0, 0, 0, lead);
    add(rot(new THREE.CylinderGeometry(16, 17, 35, 12).translate(62, 17.5, 0)), 0, 0, 0, stone);
    add(rot(new THREE.ConeGeometry(17.2, 13, 12).translate(62, 41.5, 0)), 0, 0, 0, lead);
    // Twin iconic 69 m flat-topped Gothic west bell towers + rose window.
    add(rot(new THREE.BoxGeometry(20, 42, 42).translate(-48, 21, 0)), 0, 0, 0, stone);
    add(rot(new THREE.CylinderGeometry(5.5, 5.5, 1.5, 16).rotateZ(Math.PI / 2).translate(-58.2, 24, 0)), 0, 0, 0, glass, GLASS);
    for (const sz of [-14, 14]) {
      add(rot(new THREE.BoxGeometry(16, 69, 14).translate(-48, 34.5, sz)), 0, 0, 0, stone);
      add(rot(new THREE.BoxGeometry(16.8, 2.2, 14.8).translate(-48, 69, sz)), 0, 0, 0, dark);
    }
    // Slender reconstructed 96 m central crossing flèche spire.
    add(rot(new THREE.CylinderGeometry(1.4, 2.8, 18, 8).translate(14, 56, 0)), 0, 0, 0, dark);
    add(rot(new THREE.ConeGeometry(2.1, 31, 8).translate(14, 80.5, 0)), 0, 0, 0, lead);
    // Flying buttress pinnacles along nave flanks.
    for (let x = -28; x <= 50; x += 13) {
      if (Math.abs(x - 14) < 10) continue;
      for (const sz of [-20, 20]) {
        add(rot(new THREE.BoxGeometry(1.8, 28, 3.8).translate(x, 14, sz)), 0, 0, 0, dark);
        add(rot(new THREE.ConeGeometry(1.2, 6, 4).translate(x, 31, sz)), 0, 0, 0, stone);
      }
    }
  } else if (site.key === 'grossmunster') {
    // Grossmünster (Zurich): twin 62 m neo-Romanesque limestone towers with copper domes, arcades & buttresses.
    const stone = 0xc9c3b4, dark = 0x9c9688, copper = 0x567f73, roof = 0x7d4c3f, win = 0x273944;
    const gable = (len, span, rise) => {
      const sh = new THREE.Shape();
      sh.moveTo(-span / 2, 0); sh.lineTo(span / 2, 0); sh.lineTo(0, rise); sh.closePath();
      return new THREE.ExtrudeGeometry(sh, { depth: len, bevelEnabled: false }).translate(0, 0, -len / 2);
    };
    const bearing = -0.35;
    const rot = g => g.rotateY(bearing);
    add(rot(new THREE.BoxGeometry(58, 28, 28).translate(10, 14, 0)), 0, 0, 0, stone);
    add(rot(gable(58, 29, 13).rotateY(Math.PI / 2).translate(10, 28, 0)), 0, 0, 0, roof);
    add(rot(new THREE.BoxGeometry(20, 18, 24).translate(42, 9, 0)), 0, 0, 0, stone);
    add(rot(new THREE.ConeGeometry(13.5, 9, 8).translate(42, 22.5, 0)), 0, 0, 0, roof);
    // Clerestory Romanesque window rhythm & buttress pilasters along nave flanks.
    for (let x = -12; x <= 32; x += 8.8) {
      for (const sz of [-14.2, 14.2]) {
        add(rot(new THREE.BoxGeometry(2.2, 8.5, 0.6).translate(x, 18, sz)), 0, 0, 0, win, GLASS);
        add(rot(new THREE.BoxGeometry(1.4, 26, 1.8).translate(x + 4.4, 13, sz)), 0, 0, 0, dark);
      }
    }
    // Twin Karlsturm & Glockenturm towers (62 m) with arched belfry windows & stone cornice tiers.
    for (const sz of [-11, 11]) {
      add(rot(new THREE.BoxGeometry(11.5, 44, 11.5).translate(-22, 22, sz)), 0, 0, 0, stone);
      for (const cy of [18, 30, 44]) {
        add(rot(new THREE.BoxGeometry(12.3, 1.4, 12.3).translate(-22, cy, sz)), 0, 0, 0, dark);
      }
      add(rot(new THREE.BoxGeometry(11.9, 5.2, 4.2).translate(-22, 36, sz)), 0, 0, 0, win, GLASS);
      add(rot(new THREE.BoxGeometry(4.2, 5.2, 11.9).translate(-22, 36, sz)), 0, 0, 0, win, GLASS);
      add(rot(new THREE.CylinderGeometry(4.5, 5.3, 10, 8).translate(-22, 50, sz)), 0, 0, 0, stone);
      add(rot(new THREE.SphereGeometry(4.7, 10, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 1.35, 1).translate(-22, 55, sz)), 0, 0, 0, copper);
      add(rot(new THREE.ConeGeometry(0.95, 5.5, 8).translate(-22, 62, sz)), 0, 0, 0, copper);
    }
  } else if (site.key === 'hanover_rathaus') {
    // New Town Hall (Hanover): eclectic Wilhelmine sandstone palace with pitched mansard roofs, portico & 97.7 m dome.
    const stone = 0xcfc7b6, light = 0xe1dacb, dark = 0x5c6268, copper = 0x4f7d70, gold = 0xc8a951, win = 0x263946;
    const gable = (len, span, rise) => {
      const sh = new THREE.Shape();
      sh.moveTo(-span / 2, 0); sh.lineTo(span / 2, 0); sh.lineTo(0, rise); sh.closePath();
      return new THREE.ExtrudeGeometry(sh, { depth: len, bevelEnabled: false }).translate(0, 0, -len / 2);
    };
    // Main palace wings with pitched slate mansard roof, string courses & arched window bays.
    add(new THREE.BoxGeometry(112, 26, 46), 0, 13, 0, stone);
    add(new THREE.BoxGeometry(114, 1.6, 48), 0, 26, 0, light);
    add(gable(112, 48, 12).rotateY(Math.PI / 2), 0, 26, 0, dark);
    for (let x = -44; x <= 44; x += 8) {
      if (Math.abs(x) < 18) continue;
      for (const sz of [-23.2, 23.2]) {
        add(new THREE.BoxGeometry(2.8, 10.5, 0.5), x, 13.5, sz, win, GLASS);
        add(new THREE.BoxGeometry(2.4, 3.8, 2.8), x, 28.5, sz * 0.85, light);
      }
    }
    // Corner pavilions with hipped slate spires.
    for (const [cx, cz] of [[-54, -22], [54, -22], [-54, 22], [54, 22]]) {
      add(new THREE.BoxGeometry(14, 34, 14), cx, 17, cz, stone);
      add(new THREE.BoxGeometry(14.8, 1.6, 14.8), cx, 33.8, cz, light);
      add(new THREE.ConeGeometry(10.5, 14.5, 4).rotateY(Math.PI / 4), cx, 41.2, cz, dark);
    }
    // South & north entrance portico pediments framing the central rotunda.
    for (const sz of [-25, 25]) {
      add(new THREE.BoxGeometry(28, 18, 5), 0, 9, sz, light);
      for (const ox of [-10, -5, 0, 5, 10]) add(new THREE.CylinderGeometry(0.65, 0.72, 14, 8), ox, 10, sz + Math.sign(sz) * 2.8, stone);
      add(gable(6.5, 30, 6), 0, 18, sz, light);
    }
    // Central grand rotunda drum, colonnade, ribbed green-copper dome & golden cupola lantern (97.7 m).
    add(new THREE.BoxGeometry(36, 42, 36), 0, 21, 0, stone);
    add(new THREE.CylinderGeometry(16.2, 17.8, 18, 24), 0, 51, 0, stone);
    for (let k = 0; k < 16; k++) {
      const a = k * Math.PI / 8;
      add(new THREE.CylinderGeometry(0.6, 0.7, 13, 6), Math.cos(a) * 16.9, 51, Math.sin(a) * 16.9, light);
    }
    add(new THREE.CylinderGeometry(17.8, 17.8, 2.2, 24), 0, 59.8, 0, light);
    add(new THREE.SphereGeometry(16.2, 24, 14, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 1.48, 1), 0, 60.5, 0, copper);
    for (let k = 0; k < 8; k++) {
      add(new THREE.TorusGeometry(16.3, 0.22, 4, 24, Math.PI).scale(1, 1.48, 1).rotateY(k * Math.PI / 4), 0, 60.5, 0, light);
    }
    add(new THREE.CylinderGeometry(3.2, 4.0, 9, 12), 0, 86.5, 0, stone);
    add(new THREE.ConeGeometry(3.4, 8.2, 12), 0, 94.6, 0, gold, STEEL);
  } else if (site.key === 'parliament_ott') {
    // Parliament Hill Centre Block, Peace Tower (92.2 m) & Library of Parliament (Ottawa).
    const stone = 0xc5bba6, dark = 0x8f887a, copper = 0x4b7b6e, gold = 0xc9ab54, win = 0x263a47, bearing = 0.25;
    const rot = g => g.rotateY(bearing);
    const gable = (len, span, rise) => {
      const sh = new THREE.Shape();
      sh.moveTo(-span / 2, 0); sh.lineTo(span / 2, 0); sh.lineTo(0, rise); sh.closePath();
      return new THREE.ExtrudeGeometry(sh, { depth: len, bevelEnabled: false }).translate(0, 0, -len / 2);
    };
    // Main Centre Block, copper pitched roof & projecting string courses.
    add(rot(new THREE.BoxGeometry(144, 24, 44).translate(0, 12, -22)), 0, 0, 0, stone);
    add(rot(new THREE.BoxGeometry(146, 2.2, 46).translate(0, 23.5, -22)), 0, 0, 0, dark);
    add(rot(gable(144, 46, 13).rotateY(Math.PI / 2).translate(0, 24, -22)), 0, 0, 0, copper);
    // Gothic window arcade rhythm along south & north facades.
    for (let x = -56; x <= 56; x += 9.5) {
      if (Math.abs(x) < 10) continue;
      for (const z of [0.2, -44.2]) {
        add(rot(new THREE.BoxGeometry(3.2, 11.5, 0.6).translate(x, 11.5, z)), 0, 0, 0, win, GLASS);
      }
      // Copper roof dormers.
      for (const z of [-6, -38]) add(rot(new THREE.BoxGeometry(3.6, 4.2, 3.8).translate(x, 26.8, z)), 0, 0, 0, dark);
    }
    // Four corner turret pavilions with copper spire roofs & vertical window strips.
    for (const [cx, cz] of [[-70, -2], [70, -2], [-70, -42], [70, -42]]) {
      add(rot(new THREE.BoxGeometry(14, 30, 14).translate(cx, 15, cz)), 0, 0, 0, stone);
      add(rot(new THREE.BoxGeometry(14.8, 1.8, 14.8).translate(cx, 29.8, cz)), 0, 0, 0, dark);
      add(rot(new THREE.ConeGeometry(10.5, 16, 4).rotateY(Math.PI / 4).translate(cx, 38.5, cz)), 0, 0, 0, copper);
    }
    // Soaring 92.2 m Peace Tower centred on the south facade (local origin) + arched entrance portico.
    add(rot(new THREE.BoxGeometry(15, 62, 15).translate(0, 31, 0)), 0, 0, 0, stone);
    add(rot(new THREE.BoxGeometry(17, 11, 6).translate(0, 5.5, 9.5)), 0, 0, 0, stone);
    add(rot(new THREE.BoxGeometry(5.5, 8.2, 1).translate(0, 4.2, 12.6)), 0, 0, 0, win, GLASS);
    // Vertical lancet window strips & four glowing gold clock faces.
    for (const ox of [-3.2, 3.2]) {
      add(rot(new THREE.BoxGeometry(1.6, 24, 15.6).translate(ox, 33, 0)), 0, 0, 0, win, GLASS);
    }
    add(rot(new THREE.BoxGeometry(15.6, 6.2, 15.6).translate(0, 52, 0)), 0, 0, 0, 0x26323a);
    const ptDial = clockDialMat();
    for (const [ox, oz, ry] of [[0, 8.05, 0], [0, -8.05, Math.PI], [8.05, 0, Math.PI / 2], [-8.05, 0, -Math.PI / 2]]) {
      const face = new THREE.Mesh(new THREE.CircleGeometry(2.25, 24), ptDial);
      face.position.set(ox, 52, oz).applyAxisAngle(new THREE.Vector3(0, 1, 0), bearing);
      face.rotation.y = bearing + ry;
      extraSigns.push(face);
    }
    add(rot(new THREE.BoxGeometry(16.2, 1.8, 16.2).translate(0, 62, 0)), 0, 0, 0, dark);
    add(rot(new THREE.ConeGeometry(10.6, 26, 4).rotateY(Math.PI / 4).translate(0, 75.5, 0)), 0, 0, 0, copper);
    add(rot(new THREE.CylinderGeometry(0.18, 0.35, 10, 6).translate(0, 89, 0)), 0, 0, 0, gold, STEEL);
    // Octagonal Library of Parliament behind Centre Block (-Z) with flying buttress ribs.
    add(rot(new THREE.CylinderGeometry(17, 18, 22, 16).translate(0, 11, -60)), 0, 0, 0, stone);
    for (let k = 0; k < 16; k++) {
      const a = k * Math.PI / 8;
      add(rot(new THREE.BoxGeometry(1.1, 20, 3.2).rotateY(-a).translate(Math.cos(a) * 18.2, 10, -60 + Math.sin(a) * 18.2)), 0, 0, 0, dark);
    }
    add(rot(new THREE.ConeGeometry(18.5, 22, 16).translate(0, 33, -60)), 0, 0, 0, copper);
    add(rot(new THREE.CylinderGeometry(2.2, 2.8, 7, 10).translate(0, 46, -60)), 0, 0, 0, dark);
  } else if (site.key === 'frontenac') {
    // Château Frontenac (Quebec City): châteauesque brick wings, pitched copper gable roofs, turrets & 80 m tower.
    const brick = 0xb89672, stone = 0xc9c2b2, copper = 0x4f7e71, win = 0x243a47, bearing = -0.62;
    const rot = g => g.rotateY(bearing);
    const gable = (len, span, rise) => {
      const sh = new THREE.Shape();
      sh.moveTo(-span / 2, 0); sh.lineTo(span / 2, 0); sh.lineTo(0, rise); sh.closePath();
      return new THREE.ExtrudeGeometry(sh, { depth: len, bevelEnabled: false }).translate(0, 0, -len / 2);
    };
    // Lower wings framing the courtyard above Dufferin Terrace with pitched copper gable roofs.
    add(rot(new THREE.BoxGeometry(92, 26, 26).translate(0, 13, 0)), 0, 0, 0, brick);
    add(rot(gable(94, 28, 12).rotateY(Math.PI / 2).translate(0, 26, 0)), 0, 0, 0, copper);
    add(rot(new THREE.BoxGeometry(24, 24, 62).translate(-36, 12, -32)), 0, 0, 0, brick);
    add(rot(gable(64, 26, 11).translate(-36, 24, -32)), 0, 0, 0, copper);
    add(rot(new THREE.BoxGeometry(24, 24, 54).translate(36, 12, -28)), 0, 0, 0, brick);
    add(rot(gable(56, 26, 11).translate(36, 24, -28)), 0, 0, 0, copper);
    // Warm limestone string courses & horizontal window bands.
    for (const wy of [8, 14, 20]) {
      add(rot(new THREE.BoxGeometry(92.6, 2.4, 26.6).translate(0, wy, 0)), 0, 0, 0, win, GLASS);
    }
    add(rot(new THREE.BoxGeometry(93.4, 1.4, 27.4).translate(0, 25.5, 0)), 0, 0, 0, stone);
    // Corner conical turrets with stone collar bands.
    for (const [cx, cz, ch] of [[-46, 12, 34], [46, 12, 34], [-46, -62, 32], [46, -54, 32]]) {
      add(rot(new THREE.CylinderGeometry(7.2, 7.6, ch, 16).translate(cx, ch / 2, cz)), 0, 0, 0, stone);
      add(rot(new THREE.CylinderGeometry(8.0, 8.0, 1.8, 16).translate(cx, ch, cz)), 0, 0, 0, brick);
      add(rot(new THREE.ConeGeometry(8.3, 17, 16).translate(cx, ch + 9, cz)), 0, 0, 0, copper);
    }
    // Iconic central 80 m copper-roofed Château tower with window bands & pinnacle.
    add(rot(new THREE.BoxGeometry(22, 60, 22).translate(0, 30, -18)), 0, 0, 0, brick);
    for (let wy = 32; wy <= 56; wy += 6) add(rot(new THREE.BoxGeometry(22.5, 2.2, 22.5).translate(0, wy, -18)), 0, 0, 0, win, GLASS);
    add(rot(new THREE.BoxGeometry(23.5, 2.5, 23.5).translate(0, 60, -18)), 0, 0, 0, stone);
    add(rot(new THREE.ConeGeometry(16.2, 22, 4).rotateY(Math.PI / 4).translate(0, 71.5, -18)), 0, 0, 0, copper);
  } else if (site.key === 'space_needle') {
    // Seattle Space Needle: 184 m iconic saucer tower with 3 pinched pairs of white steel legs.
    const white = 0xeceded, steel = 0xc5ccd0, glass = 0x2c566a, gold = 0xcfa457;
    add(new THREE.CylinderGeometry(14, 17, 5, 24), 0, 2.5, 0, white);
    // Central elevator core shaft.
    add(new THREE.CylinderGeometry(4.2, 4.8, 152, 12), 0, 76, 0, white, STEEL);
    // Three curved-feeling pinched leg pairs (lower flare + upper flare meeting at waist y = 110 m).
    const strut = (ax, ay, az, bx, by, bz, r) => {
      const v = new THREE.Vector3(bx - ax, by - ay, bz - az), len = v.length();
      const g = new THREE.CylinderGeometry(r, r * 1.15, len, 6);
      g.applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.normalize())));
      add(g, (ax + bx) / 2, (ay + by) / 2, (az + bz) / 2, white, STEEL);
    };
    for (let k = 0; k < 3; k++) {
      const a = k * Math.PI * 2 / 3;
      for (const da of [-0.14, 0.14]) {
        const bx = Math.cos(a + da) * 18, bz = Math.sin(a + da) * 18;
        const wx = Math.cos(a + da * 0.45) * 6.5, wz = Math.sin(a + da * 0.45) * 6.5;
        const tx = Math.cos(a + da * 0.85) * 14, tz = Math.sin(a + da * 0.85) * 14;
        strut(bx, 0, bz, wx, 110, wz, 1.35);
        strut(wx, 110, wz, tx, 152, tz, 1.05);
      }
    }
    // Iconic multi-tier flying-saucer observation/restaurant deck (152–164 m).
    add(new THREE.CylinderGeometry(21, 14, 5.5, 32), 0, 154, 0, white, STEEL);
    add(new THREE.CylinderGeometry(21.4, 21.4, 4.5, 32), 0, 158.5, 0, glass, GLASS);
    add(new THREE.CylinderGeometry(17.5, 22, 4.2, 32), 0, 162.5, 0, gold, STEEL);
    add(new THREE.CylinderGeometry(10.5, 17, 3.2, 32), 0, 166, 0, white, STEEL);
    // Needle spire reaching 184 m.
    add(new THREE.CylinderGeometry(0.22, 1.3, 18, 8), 0, 175, 0, steel, STEEL);
  } else if (site.key === 'transamerica') {
    // San Francisco Transamerica Pyramid: 260 m tapered white quartz pyramid with flush glass bands & wings.
    const quartz = 0xeaeae6, glass = 0x264b5f, alu = 0xd6dcdf;
    add(new THREE.BoxGeometry(56, 14, 56), 0, 7, 0, quartz);
    // Main tapered 4-sided pyramid core (dark glass) wrapped in crisp horizontal quartz spandrels & corner ribs.
    const y0 = 14, yTop = 230, rBot = 36.8, rTop = 3.2;
    const wAt = y => (rBot + (rTop - rBot) * (y - y0) / (yTop - y0)) * Math.SQRT2;
    add(new THREE.CylinderGeometry(rTop, rBot, yTop - y0, 4).rotateY(Math.PI / 4), 0, (y0 + yTop) / 2, 0, glass, GLASS);
    for (let y = y0; y <= yTop - 6; y += 9) {
      const rB = (wAt(y) + 0.55) / Math.SQRT2, rT = (wAt(y + 4.4) + 0.55) / Math.SQRT2;
      add(new THREE.CylinderGeometry(rT, rB, 4.4, 4).rotateY(Math.PI / 4), 0, y + 2.2, 0, quartz);
    }
    // Four continuous crisp white quartz corner piers running up the full pyramid slope.
    for (let k = 0; k < 4; k++) {
      const a = Math.PI / 4 + k * Math.PI / 2;
      const p0 = new THREE.Vector3(Math.cos(a) * rBot, y0, Math.sin(a) * rBot);
      const p1 = new THREE.Vector3(Math.cos(a) * rTop, yTop, Math.sin(a) * rTop);
      const v = p1.clone().sub(p0), len = v.length();
      const g = new THREE.CylinderGeometry(0.95, 2.35, len, 4);
      g.applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.normalize())));
      const m = p0.add(p1).multiplyScalar(0.5);
      add(g, m.x, m.y, m.z, quartz);
    }
    // East & west projecting elevator/stair wings (96–215 m).
    for (const sx of [-1, 1]) {
      add(new THREE.BoxGeometry(9.5, 118, 12.5), sx * 19.5, 152, 0, quartz);
      add(new THREE.BoxGeometry(10.0, 112, 2.6), sx * 19.5, 152, 6.2, glass, GLASS);
      add(new THREE.BoxGeometry(10.0, 112, 2.6), sx * 19.5, 152, -6.2, glass, GLASS);
    }
    // Luminous brushed-aluminum crown spire (230–260 m).
    add(new THREE.ConeGeometry(4.5, 30, 4).rotateY(Math.PI / 4), 0, 245, 0, alu, STEEL);
  } else if (site.key === 'sydney_opera') {
    // Sydney Opera House: stepped pink-granite Bennelong Point podium & sharp-ridged Utzon sail vaults.
    const granite = 0xc9b4a0, step = 0xbba48e, shell = 0xf2eee6, rib = 0xd9d2c5, glass = 0x223845, bearing = -0.18;
    const rot = g => g.rotateY(bearing);
    // Multi-tiered granite Bennelong Point podium & monumental south forecourt stairs.
    add(rot(new THREE.BoxGeometry(108, 9, 146).translate(0, 4.5, -2)), 0, 0, 0, granite);
    add(rot(new THREE.BoxGeometry(114, 5, 26).translate(0, 2.5, 76)), 0, 0, 0, step);
    add(rot(new THREE.BoxGeometry(100, 7, 16).translate(0, 3.5, 68)), 0, 0, 0, granite);
    add(rot(new THREE.BoxGeometry(96, 9, 10).translate(0, 4.5, 61)), 0, 0, 0, step);
    // Sharp-ridged Utzon sail vault (arched triangular shell curving forward to a pointed peak).
    const sail = (w, h, d, sx, sy, sz, flip = 1) => {
      const segs = 12, rows = 8, pos = [], idx = [];
      for (let side of [-1, 1]) {
        const base = pos.length / 3;
        for (let r = 0; r <= rows; r++) {
          const v = r / rows; // 0 = rear/base spine, 1 = high front arch edge
          for (let i = 0; i <= segs; i++) {
            const u = -1 + 2 * i / segs; // -1..1 across shell width
            const au = Math.abs(u);
            const widthFactor = 1 - 0.88 * Math.pow(v, 1.35);
            const x = u * (w * 0.5) * (0.28 + 0.72 * (1 - v * 0.55));
            const ridge = Math.pow(1 - au, 0.72); // crisp pointed keel along center u=0
            const y = h * (Math.pow(v, 0.78) * ridge + 0.14 * v * widthFactor);
            const z = flip * d * (v - 0.55 * Math.pow(au, 1.3) * (1 - 0.45 * v));
            pos.push(x, y, z + (side < 0 ? -0.45 * flip : 0));
          }
        }
        const stride = segs + 1;
        for (let r = 0; r < rows; r++) for (let i = 0; i < segs; i++) {
          const a = base + r * stride + i, b = a + 1, c = a + stride, dd = c + 1;
          if (side > 0) idx.push(a, b, c, b, dd, c);
          else idx.push(a, c, b, b, c, dd);
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setIndex(idx);
      g.computeVertexNormals();
      return g.translate(sx, sy, sz);
    };
    const addHall = (cx, clusters) => {
      for (const [w, h, d, z, flip] of clusters) {
        add(rot(sail(w, h, d, cx, 9, z, flip)), 0, 0, 0, shell);
        // Dark angled bronze-glass curtain wall nestled under each sail mouth.
        add(rot(new THREE.BoxGeometry(w * 0.62, h * 0.34, 2.2).rotateX(flip * -0.35).translate(cx, 9 + h * 0.15, z + flip * d * 0.34)), 0, 0, 0, glass, GLASS);
        add(rot(new THREE.BoxGeometry(0.9, h * 0.36, 2.6).rotateX(flip * -0.35).translate(cx, 9 + h * 0.16, z + flip * d * 0.36)), 0, 0, 0, rib);
      }
    };
    // Concert Hall (west, peak ~65 m) — four nested forward sails + counter-shell rear sail.
    addHall(-22, [[42, 56, 28, -28, -1], [38, 48, 26, -6, -1], [32, 36, 22, 16, -1], [24, 24, 18, 36, -1], [34, 34, 22, -46, 1]]);
    // Joan Sutherland Theatre (east, peak ~55 m) — slightly smaller nested sails.
    addHall(24, [[36, 48, 25, -24, -1], [33, 40, 23, -3, -1], [28, 30, 19, 17, -1], [21, 20, 16, 35, -1], [30, 28, 20, -40, 1]]);
    // Bennelong Restaurant twin sails (SW forecourt).
    add(rot(sail(22, 22, 16, -34, 9, 52, 1)), 0, 0, 0, shell);
    add(rot(sail(16, 16, 12, -26, 9, 58, 1)), 0, 0, 0, shell);
  } else if (site.key === 'sydney_harbour') {
    // Sydney Harbour Bridge: iconic 503 m steel through-arch, twin granite pylons (89 m) & deck (134 m peak).
    const steel = 0x6f7a82, stone = 0xb8b2a6, deckCol = 0x4b5156, bearing = -0.33;
    const rot = g => g.rotateY(bearing);
    const span = 500, deckY = 49, archRise = 85, halfW = 24;
    // Main road/rail deck running along local Z.
    add(rot(new THREE.BoxGeometry(halfW * 2, 4.5, span + 140).translate(0, deckY, 0)), 0, 0, 0, deckCol, STEEL);
    // Four iconic grey granite pylons framing the main arch.
    for (const sz of [-1, 1]) {
      for (const sx of [-1, 1]) {
        add(rot(new THREE.BoxGeometry(16, 89, 26).translate(sx * (halfW + 3), 44.5, sz * (span / 2 + 12))), 0, 0, 0, stone);
      }
      add(rot(new THREE.BoxGeometry(halfW * 2 + 22, 12, 22).translate(0, deckY + 12, sz * (span / 2 + 12))), 0, 0, 0, stone);
    }
    // Parabolic lower & upper steel arch chords + cross-bracing + vertical deck hangers.
    const strut = (ax, ay, az, bx, by, bz, r, c) => {
      const v = new THREE.Vector3(bx - ax, by - ay, bz - az), len = v.length();
      const g = new THREE.CylinderGeometry(r, r, len, 6);
      g.applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.normalize())));
      add(rot(g.translate((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2)), 0, 0, 0, c, STEEL);
    };
    const N = 16;
    for (const sx of [-1, 1]) {
      const x = sx * (halfW - 1.5);
      for (let i = 0; i < N; i++) {
        const t0 = -1 + 2 * i / N, t1 = -1 + 2 * (i + 1) / N;
        const z0 = t0 * (span / 2), z1 = t1 * (span / 2);
        const y0 = 14 + (archRise + deckY - 14 - 22) * (1 - t0 * t0);
        const y1 = 14 + (archRise + deckY - 14 - 22) * (1 - t1 * t1);
        const d0 = 26 - 12 * (1 - t0 * t0), d1 = 26 - 12 * (1 - t1 * t1);
        strut(x, y0, z0, x, y1, z1, 1.9, steel);
        strut(x, y0 + d0, z0, x, y1 + d1, z1, 1.9, steel);
        strut(x, y0, z0, x, y0 + d0, z0, 1.2, steel);
        strut(x, y0, z0, x, y1 + d1, z1, 1.0, steel);
        if (y0 > deckY + 2 && i > 0 && i < N) strut(x, deckY + 2, z0, x, y0, z0, 0.7, steel);
      }
    }
    // Cross braces between the two arch ribs.
    for (let i = 1; i < N; i++) {
      const t = -1 + 2 * i / N, z = t * (span / 2);
      const y = 14 + (archRise + deckY - 14 - 22) * (1 - t * t);
      const d = 26 - 12 * (1 - t * t);
      if (y + d > deckY + 14) strut(-halfW + 1.5, y + d, z, halfW - 1.5, y + d, z, 1.0, steel);
    }
  } else if (site.key === 'tokyo_tower') {
    // Tokyo Tower: 333 m international-orange & white tapered lattice tower with Main & Top Decks.
    const orange = 0xd94326, white = 0xf0f1f0, glass = 0x26485c;
    // FootTown 4-storey base podium.
    add(new THREE.BoxGeometry(58, 18, 58), 0, 9, 0, white);
    // Alternating orange & white tapered 4-leg truss bands up to 285 m.
    const bands = [[0, 48, 46, 30, white], [48, 98, 30, 20, orange], [98, 146, 20, 13.5, white],
      [146, 198, 13.5, 9.5, orange], [198, 246, 9.5, 6.2, white], [246, 285, 6.2, 3.6, orange]];
    const strut = (ax, ay, az, bx, by, bz, r, c) => {
      const v = new THREE.Vector3(bx - ax, by - ay, bz - az), len = v.length();
      const g = new THREE.CylinderGeometry(r, r * 1.05, len, 6);
      g.applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.normalize())));
      add(g, (ax + bx) / 2, (ay + by) / 2, (az + bz) / 2, c, STEEL);
    };
    for (const [y0, y1, r0, r1, col] of bands) {
      for (let k = 0; k < 4; k++) {
        const a = Math.PI / 4 + k * Math.PI / 2, na = Math.PI / 4 + ((k + 1) % 4) * Math.PI / 2;
        const ax = Math.cos(a) * r0, az = Math.sin(a) * r0;
        const bx = Math.cos(a) * r1, bz = Math.sin(a) * r1;
        const nx0 = Math.cos(na) * r0, nz0 = Math.sin(na) * r0;
        const nx1 = Math.cos(na) * r1, nz1 = Math.sin(na) * r1;
        strut(ax, y0, az, bx, y1, bz, y0 < 150 ? 1.5 : 0.9, col);
        strut(bx, y1, bz, nx1, y1, nz1, 0.8, col);
        strut(ax, y0, az, nx1, y1, nz1, 0.65, col);
        strut(nx0, y0, nz0, bx, y1, bz, 0.65, col);
      }
    }
    // Central elevator core.
    add(new THREE.CylinderGeometry(3.2, 4.2, 150, 8), 0, 75, 0, orange, STEEL);
    // Main Deck (150 m) & Top Deck (250 m).
    add(new THREE.BoxGeometry(26, 12, 26), 0, 150, 0, white);
    add(new THREE.BoxGeometry(27, 5, 27), 0, 150, 0, glass, GLASS);
    add(new THREE.BoxGeometry(15, 10, 15), 0, 250, 0, white);
    add(new THREE.BoxGeometry(15.6, 4.2, 15.6), 0, 250, 0, glass, GLASS);
    // Upper antenna spire (285–333 m).
    add(new THREE.CylinderGeometry(0.45, 2.2, 48, 8), 0, 309, 0, white, STEEL);
    add(new THREE.CylinderGeometry(0.4, 1.3, 18, 8), 0, 322, 0, orange, STEEL);
  } else if (site.key === 'tokyo_skytree') {
    // Tokyo Skytree: 634 m open-lattice white/pale-blue diagrid exoskeleton wrapping a slim concrete core.
    const white = 0xe8eff4, steel = 0xbecfd9, core = 0xd2dbe2, glass = 0x224a5e;
    const strut = (ax, ay, az, bx, by, bz, r, c) => {
      const v = new THREE.Vector3(bx - ax, by - ay, bz - az), len = v.length();
      const g = new THREE.CylinderGeometry(r, r * 1.04, len, 5);
      g.applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.normalize())));
      add(g, (ax + bx) / 2, (ay + by) / 2, (az + bz) / 2, c, STEEL);
    };
    // Slim central seismic-damping concrete shaft running full structural height.
    add(new THREE.CylinderGeometry(5.2, 8.5, 495, 16), 0, 247.5, 0, core);
    // Open triangular-to-circular diagrid steel exoskeleton (12 ribs smoothly morphing triangle -> circle).
    const levels = [0, 48, 102, 160, 222, 285, 340, 395, 445, 495];
    const radAt = y => {
      const t = y / 495;
      return 34 * Math.pow(1 - t, 1.38) + 12.2 * (1 - Math.pow(1 - t, 1.38));
    };
    const ringPt = (k, y) => {
      const a = k / 12 * Math.PI * 2;
      const triWeight = Math.pow(Math.max(0, 1 - y / 330), 1.4);
      const tri = 1 + 0.19 * Math.cos(3 * a); // rounded equilateral triangle at base -> circle above 330 m
      const r = radAt(y) * (1 - triWeight + triWeight * tri);
      return [Math.cos(a) * r, y, Math.sin(a) * r];
    };
    for (let li = 0; li < levels.length - 1; li++) {
      const y0 = levels[li], y1 = levels[li + 1];
      const thick = li < 3 ? 1.15 : li < 6 ? 0.85 : 0.65;
      const brace = thick * 0.55;
      for (let k = 0; k < 12; k++) {
        const nk = (k + 1) % 12;
        const p0 = ringPt(k, y0), p1 = ringPt(k, y1);
        const q0 = ringPt(nk, y0), q1 = ringPt(nk, y1);
        strut(p0[0], p0[1], p0[2], p1[0], p1[1], p1[2], thick, white);
        strut(p1[0], p1[1], p1[2], q1[0], q1[1], q1[2], brace * 1.1, steel);
        strut(p0[0], p0[1], p0[2], q1[0], q1[1], q1[2], brace, white);
        if (li < 7) strut(q0[0], q0[1], q0[2], p1[0], p1[1], p1[2], brace * 0.85, steel);
      }
    }
    // Iconic 3-tier Tembo Deck (340–362 m) with wrap-around glass & structural collar.
    add(new THREE.CylinderGeometry(24.5, 16.5, 8, 28), 0, 342, 0, white, STEEL);
    add(new THREE.CylinderGeometry(25.2, 24.5, 11, 28), 0, 351.5, 0, glass, GLASS);
    for (let k = 0; k < 12; k++) {
      const a = k / 12 * Math.PI * 2;
      add(new THREE.BoxGeometry(0.55, 11.4, 1.0).rotateY(-a), Math.cos(a) * 25.0, 351.5, Math.sin(a) * 25.0, white, STEEL);
    }
    add(new THREE.CylinderGeometry(16.8, 24.6, 8, 28), 0, 361, 0, steel, STEEL);
    // Helical glass Tembo Galleria tube (445–456 m).
    add(new THREE.CylinderGeometry(17.8, 15.8, 10, 28), 0, 449, 0, glass, GLASS);
    add(new THREE.CylinderGeometry(15.2, 18.2, 4.5, 28), 0, 456, 0, white, STEEL);
    // Slender stepped steel gain-tower broadcasting spire (495–634 m).
    add(new THREE.CylinderGeometry(5.2, 7.6, 48, 16), 0, 519, 0, steel, STEEL);
    add(new THREE.CylinderGeometry(3.2, 5.2, 46, 12), 0, 566, 0, white, STEEL);
    add(new THREE.CylinderGeometry(1.1, 3.0, 45, 10), 0, 611.5, 0, white, STEEL);
  } else if (site.key === 'big_ben') {
    // Elizabeth Tower ("Big Ben", London): 96 m Gothic Revival limestone clock tower with gilded dials & spire.
    const stone = 0xcbb791, dark = 0x8f7e60, roof = 0x3b484e, gold = 0xd4b054, dial = 0xf4ecd6, win = 0x26323a;
    // Main square masonry shaft with vertical Gothic corner pilasters & mullion grooves.
    add(new THREE.BoxGeometry(12.2, 55, 12.2), 0, 27.5, 0, stone);
    for (const [ox, oz] of [[-6.1, -6.1], [6.1, -6.1], [-6.1, 6.1], [6.1, 6.1]]) {
      add(new THREE.BoxGeometry(1.8, 57, 1.8), ox, 28.5, oz, dark);
    }
    for (const o of [-3.2, 0, 3.2]) {
      add(new THREE.BoxGeometry(0.9, 50, 12.6), o, 26, 0, win, GLASS);
      add(new THREE.BoxGeometry(12.6, 0.9, 0.9 + 11.7), 0, 26, o, win, GLASS);
    }
    // Ornate projecting clock-stage box + four glowing Roman-numeral clock faces (55–68 m).
    add(new THREE.BoxGeometry(15.2, 13, 15.2), 0, 61.5, 0, stone);
    add(new THREE.BoxGeometry(15.8, 1.6, 15.8), 0, 55.2, 0, gold, STEEL);
    add(new THREE.BoxGeometry(15.8, 1.6, 15.8), 0, 67.8, 0, gold, STEEL);
    const bbDial = clockDialMat();
    for (const [ox, oz, ry] of [[0, 7.85, 0], [0, -7.85, Math.PI], [7.85, 0, Math.PI / 2], [-7.85, 0, -Math.PI / 2]]) {
      const face = new THREE.Mesh(new THREE.CircleGeometry(3.85, 24), bbDial);
      face.position.set(ox, 61.5, oz); face.rotation.y = ry;
      extraSigns.push(face);
    }
    for (const sz of [-7.7, 7.7]) add(new THREE.TorusGeometry(3.9, 0.35, 6, 24), 0, 61.5, sz + Math.sign(sz) * 0.2, gold, STEEL);
    for (const sx of [-7.7, 7.7]) add(new THREE.TorusGeometry(3.9, 0.35, 6, 24).rotateY(Math.PI / 2), sx + Math.sign(sx) * 0.2, 61.5, 0, gold, STEEL);
    // Open belfry lantern stage + steep Gothic slate/cast-iron spire with gold finial (68–96 m).
    add(new THREE.BoxGeometry(11.6, 7.5, 11.6), 0, 71.5, 0, dark);
    add(new THREE.ConeGeometry(8.8, 18.5, 4).rotateY(Math.PI / 4), 0, 84.5, 0, roof);
    add(new THREE.CylinderGeometry(0.18, 0.35, 5.5, 6), 0, 93.8, 0, gold, STEEL);
  } else if (site.key === 'tower_bridge') {
    // Tower Bridge (London): 244 m twin neo-Gothic limestone towers (65 m), high-level walkways & blue suspension chains.
    const stone = 0xc9bfa8, roof = 0x42515a, blue = 0x2f6a99, white = 0xe8ebee, deckCol = 0x484f55, bearing = 1.19;
    const rot = g => g.rotateY(bearing);
    // Roadway / bascule deck crossing the Thames along local X.
    add(rot(new THREE.BoxGeometry(244, 2.8, 18).translate(0, 10, 0)), 0, 0, 0, deckCol, STEEL);
    add(rot(new THREE.BoxGeometry(244, 0.8, 19.2).translate(0, 11.4, 0)), 0, 0, 0, blue, STEEL);
    // Twin granite river piers & neo-Gothic towers with corner turrets & steep slate roofs.
    for (const sx of [-38, 38]) {
      add(rot(new THREE.BoxGeometry(22, 16, 26).translate(sx, 5, 0)), 0, 0, 0, stone);
      add(rot(new THREE.BoxGeometry(14, 44, 18).translate(sx, 34, 0)), 0, 0, 0, stone);
      // Four octagonal Gothic corner turrets + spires per tower.
      for (const [ox, oz] of [[-7.2, -9.2], [7.2, -9.2], [-7.2, 9.2], [7.2, 9.2]]) {
        add(rot(new THREE.CylinderGeometry(2.2, 2.4, 52, 8).translate(sx + ox, 34, oz)), 0, 0, 0, stone);
        add(rot(new THREE.ConeGeometry(2.5, 9, 8).translate(sx + ox, 63.5, oz)), 0, 0, 0, roof);
      }
      // Steep central hipped slate tower roof.
      add(rot(new THREE.ConeGeometry(10.8, 13, 4).rotateY(Math.PI / 4).translate(sx, 60.5, 0)), 0, 0, 0, roof);
    }
    // Iconic twin high-level blue/white steel pedestrian walkways (43 m above river).
    for (const sz of [-5.8, 5.8]) {
      add(rot(new THREE.BoxGeometry(66, 4.2, 3.6).translate(0, 44, sz)), 0, 0, 0, blue, STEEL);
      add(rot(new THREE.BoxGeometry(66, 1.4, 3.8).translate(0, 46.2, sz)), 0, 0, 0, white);
    }
    // Sweeping blue suspension chains from tower tops down to riverside anchorages.
    const strut = (ax, ay, az, bx, by, bz, r, c) => {
      const v = new THREE.Vector3(bx - ax, by - ay, bz - az), len = v.length();
      const g = new THREE.CylinderGeometry(r, r, len, 5);
      g.applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.normalize())));
      add(rot(g.translate((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2)), 0, 0, 0, c, STEEL);
    };
    for (const side of [-1, 1]) {
      for (const sz of [-8.8, 8.8]) {
        const steps = 8;
        for (let i = 0; i < steps; i++) {
          const t0 = i / steps, t1 = (i + 1) / steps;
          const x0 = side * (38 + t0 * 84), x1 = side * (38 + t1 * 84);
          const y0 = 12 + 34 * Math.pow(1 - t0, 1.7), y1 = 12 + 34 * Math.pow(1 - t1, 1.7);
          strut(x0, y0, sz, x1, y1, sz, 0.55, blue);
          if (i > 0) strut(x0, 11.4, sz, x0, y0, sz, 0.22, blue);
        }
      }
    }
  } else if (site.key === 'statue_liberty') {
    // Statue of Liberty (Liberty Island, NYC): 11-point Fort Wood star bastion, pedestal & 93 m copper statue.
    const granite = 0xbcb5a6, dark = 0x8f887a, copper = 0x6ea394, gold = 0xe3b848;
    // Star-shaped Fort Wood granite bastion (overlapping rotated 5-point/square tiers).
    add(new THREE.BoxGeometry(44, 7.5, 44), 0, 3.75, 0, granite);
    add(new THREE.BoxGeometry(44, 7.5, 44).rotateY(Math.PI / 4), 0, 3.75, 0, granite);
    add(new THREE.BoxGeometry(34, 3.5, 34), 0, 8.8, 0, dark);
    // Classical tapered granite pedestal (9–47 m).
    add(new THREE.BoxGeometry(20, 12, 20), 0, 15.5, 0, granite);
    add(new THREE.CylinderGeometry(8.8, 10.6, 22, 4).rotateY(Math.PI / 4), 0, 32, 0, granite);
    add(new THREE.BoxGeometry(14.6, 3.2, 14.6), 0, 44.5, 0, dark);
    // Verdigris copper draped figure (46–82 m), spiked crown & raised golden torch reaching 93 m.
    add(new THREE.CylinderGeometry(3.2, 5.2, 22, 12), 0, 57, 0, copper);
    add(new THREE.CylinderGeometry(3.8, 3.2, 10, 12), 0, 72.5, 0, copper);
    add(new THREE.SphereGeometry(2.3, 12, 10), 0, 79.5, 0, copper); // head
    // Raised right arm holding golden flame torch at ~93 m.
    const arm = new THREE.CylinderGeometry(0.65, 1.05, 13, 6).rotateZ(-0.24);
    add(arm, 4.2, 82, 0.8, copper);
    add(new THREE.CylinderGeometry(1.15, 0.7, 2.2, 8), 5.6, 89, 0.8, copper);
    add(new THREE.ConeGeometry(1.1, 3.4, 8), 5.6, 91.6, 0.8, gold, STEEL);
    // Tablet held in left arm.
    add(new THREE.BoxGeometry(1.1, 4.2, 2.8).rotateZ(0.28), -3.8, 72, 1.4, copper);
  } else return null;
  for (const {color,matOpts,geos} of batches.values()) {
    const m=new THREE.Mesh(mergeGeometries(geos),new THREE.MeshStandardMaterial({
      color, roughness:matOpts?.r ?? .46, metalness:matOpts?.m ?? 0, wireframe:!!matOpts?.wire
    }));
    geos.forEach(g=>g.dispose());
    m.castShadow=m.receiveShadow=true;
    group.add(m);
  }
  for (const s of extraSigns) group.add(s);
  return group;
}

// Crisp curved exterior signage decal for Rogers Place (red Rogers emblem + ROGERS PLACE lettering).
export function rogersPlaceSigns(originX, originZ) {
  const cv = document.createElement('canvas');
  cv.width = 1024; cv.height = 160;
  const c = cv.getContext('2d');
  c.clearRect(0, 0, cv.width, cv.height);
  // Subtle dark shadow for legibility against brushed silver cladding.
  c.shadowColor = 'rgba(0,0,0,0.42)';
  c.shadowBlur = 8;
  c.shadowOffsetY = 3;
  // Stylized Rogers ring emblem (two intersecting crescents).
  const rx = 86, ry = 80;
  c.strokeStyle = '#da291c';
  c.lineWidth = 17;
  c.lineCap = 'round';
  c.beginPath(); c.arc(rx - 4, ry, 42, -0.55, 2.55); c.stroke();
  c.beginPath(); c.arc(rx + 4, ry, 42, 2.6, 5.75); c.stroke();
  c.lineWidth = 10;
  c.beginPath(); c.arc(rx, ry, 25, -0.9, 1.9); c.stroke();
  c.beginPath(); c.arc(rx, ry, 25, 2.25, 5.1); c.stroke();
  // Bold ROGERS PLACE wordmark.
  c.fillStyle = '#da291c';
  c.font = '800 92px "Inter Tight", "Segoe UI", system-ui, sans-serif';
  c.textBaseline = 'middle';
  c.fillText('ROGERS PLACE', 162, 84);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, alphaTest: 0.08, side: THREE.DoubleSide, depthWrite: false });
  const group = new THREE.Group();
  // Local coordinates inside edm-28755-1: threeX = originX + x, threeY = base + z, threeZ = originZ - y.
  const placements = [
    [85.5, 32.8, 210.7, 36, 5.6, Math.PI],       // North facade (105 Ave / MacEwan LRT)
    [-0.9, 33.2, 145.0, 34, 5.3, -Math.PI / 2], // West facade (104 St)
    [34.5, 32.8, 83.2, 30, 4.7, -0.42],         // SW plaza facade (104 Ave)
  ];
  for (const [x, z, y, w, h, rotY] of placements) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    m.position.set(originX + x, z, originZ - y);
    m.rotation.y = rotY;
    m.renderOrder = 3;
    group.add(m);
  }
  return group;
}

// Close-range balcony slabs are illustrative. Batch boxes into
// one instanced draw call and retain true heights above the local base.
export function fittings(B, hide, inside) {
  const parts=[];
  for (let i=0; i<B.base.length && parts.length<4500; i++) {
    if (B.type[i]!==0 || B.styles[i]!==1 || B.height[i]<9 || B.landmark[i] || hide?.has(i)) continue;
    let longest=0,edge;
    const pts=[];
    for (let j=B.starts[i];j<B.starts[i+1];j++) pts.push([B.pts[j*2],B.pts[j*2+1]]);
    for (let j=0;j<pts.length;j++) {
      const [a,b]=pts[j], [c,d]=pts[(j+1)%pts.length];
      const len=Math.hypot(c-a,d-b);
      if(len>longest) { longest=len; edge=[(a+c)/2,(b+d)/2,(c-a)/len,(d-b)/len]; }
    }
    if (longest<10) continue;
    const h=B.height[i],base=B.base[i];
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
