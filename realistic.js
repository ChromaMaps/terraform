// Display-only materials. No displacements or edits to sampled terrain.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const noise = `
float rand2(vec2 p) {
  vec3 a=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
  a+=dot(a,a.yzx+33.33);
  return fract((a.x+a.y)*a.z);
}
float grain(vec2 p) {
  vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(rand2(i),rand2(i+vec2(1,0)),f.x),mix(rand2(i+vec2(0,1)),rand2(i+1.),f.x),f.y);
}`;

// Local horizon occlusion from opposite samples. Ignore missing cells and edges.
export function terrainShade(g) {
  const { z,nx,ny,cell } = g;
  const ao = new Float32Array(z.length).fill(1);
  for (let y=1; y<ny-1; y++) for (let x=1; x<nx-1; x++) {
    const i = y*nx+x;
    let sum = 0;
    for (let r=1; r<=8 && x>=r && x+r<nx && y>=r && y+r<ny; r*=2) {
      const d = z[i-r]+z[i+r]+z[i-r*nx]+z[i+r*nx]-4*z[i];
      if (d>0) sum += Math.min(.1, .09*d/(cell*r));
    }
    ao[i] -= sum;
  }
  return new THREE.BufferAttribute(ao,1);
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
        float patches=grain(p*.095), fine=grain(p*1.9);
        float rock=smoothstep(.08,.34,slope+.06*(patches-.5));
        vec3 soil=mix(vec3(.19,.119,.073),vec3(.145,.214,.081),smoothstep(.18,.47,patches));
        soil=mix(soil,vec3(.235,.218,.196),rock);
        if(usePhoto && orthoPhoto.a>.5) soil=mix(soil,orthoPhoto.rgb,.85);
        float wet=step(layer.r+.09,layer.b)*step(layer.g+.015,layer.b)*layer.a;
        float nearMix=1.-smoothstep(300.,1400.,length(vViewPosition));
        vec3 baseColour=mix(soil,layer.rgb,layer.a);
        baseColour*=sky*(.87+.17*patches+.15*(fine-.5)*nearMix);
        float waves=grain(vec2(p.x*1.4,p.y*.34)+patches*3.);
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
export function buildingMaterial() {
  const material = new THREE.MeshStandardMaterial({side:THREE.DoubleSide,roughness:.74});
  material.onBeforeCompile = sh => {
    const vary = 'varying vec3 rc, localPos; varying vec2 facadeUV; varying float upFace; flat varying float kind, storey;';
    sh.vertexShader = vary + 'attribute vec3 rcol; attribute vec3 details;\n' + sh.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      rc=rcol; localPos=position; kind=details.y; storey=details.z; upFace=abs(normal.y);
      facadeUV=vec2(dot(position.xz,vec2(normal.z,-normal.x)),details.x);`);
    sh.fragmentShader = vary + noise + '\n' + sh.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec2 p=facadeUV;
      float pixel=length(fwidth(p)), detail=1.-smoothstep(.19,.98,pixel);
      float glass=0.;
      if(upFace>.34) {
        vec2 q=localPos.xz;
        float panel=step(.95,fract(q.x*.64));
        vec3 roof=dot(rc,vec3(.333))>.96?vec3(.32,.29,.265):rc;
        if(kind==8. && upFace<.99) roof=vec3(.11,.29,.24);
        if(kind==7.) roof=vec3(.48,.52,.56);
        diffuseColor.rgb=roof*(.94+.09*grain(q*.6)-panel*.12*detail);
      } else {
        bool curtain=kind==2. || kind==4. || kind==5. || (kind>=10. && kind<=12.);
        float pitch=storey>0.?storey:(curtain?4.2:kind==3.?6.:3.55);
        vec2 size=vec2(curtain?6.4:kind==1.?6.2:5.5,pitch);
        vec2 cell=fract(p/size);
        // Several bays share the same soft reflection. Avoid a noisy checkerboard.
        float rnd=mix(.45,grain(p/vec2(22.,16.)),detail);
        vec3 wall=mix(vec3(.49,.405,.32),vec3(.76,.74,.68),.55);
        vec3 pane=mix(vec3(.088,.153,.19),vec3(.31,.44,.52),.1+.42*rnd+.36*abs(normalize(vViewPosition).y));
        vec2 aa=clamp(fwidth(p/size),vec2(.009),vec2(.22));
        vec2 aperture=1.-smoothstep(vec2(.27,.255)-aa,vec2(.27,.255)+aa,abs(cell-.5));
        float opening=aperture.x*aperture.y;
        if(curtain) {
          opening=smoothstep(.018-aa.x,.018+aa.x,min(cell.x,1.-cell.x))*smoothstep(.05-aa.y,.05+aa.y,min(cell.y,1.-cell.y));
          wall=vec3(.22,.25,.27);
          if(kind==4.) {
            float crossbar=min(abs(fract(p.x/18.+p.y/36.)-.5),abs(fract(p.x/18.-p.y/36.)-.5));
            opening*=smoothstep(.012,.035,crossbar);
          }
          if(kind==5.) pane*=vec3(.8,1.08,1.04);
          // ICE District curtain walls share broad reflections across many bays.
          if(kind==10.) {
            pane*=vec3(.76,1.04,1.16);
            float rib=1.-smoothstep(.01,.04,abs(fract(p.x/12.)-.5));
            wall=vec3(.47,.51,.52);
            opening*=1.-.62*rib;
          }
          if(kind==11.) {
            pane*=vec3(1.18,1.06,.96);
            wall=vec3(.48,.42,.33);
            opening*=smoothstep(.05,.13,cell.y);
          }
          if(kind==12.) {
            pane*=vec3(.73,.88,.99);
            wall=vec3(.62,.64,.64);
            opening*=smoothstep(.03,.12,min(cell.x,1.-cell.x));
          }
        } else if(kind==13.) {
          wall=vec3(.71,.67,.57)*(.96+.04*grain(p*.08));
          opening=1.-smoothstep(2.8,3.1,abs(p.y-4.));
        } else if(kind==1.) {
          wall=mix(vec3(.39,.365,.33),vec3(.58,.56,.52),grain(vec2(p.x*.04,0.)));
          wall*=1.-.12*detail*(1.-smoothstep(.04,.15,cell.y));
        } else if(kind==3.) {
          opening=step(.76,cell.y)*step(.35,cell.x);
          wall=vec3(.36,.39,.4)*(.8+.2*sin(p.x*12.)*detail);
        } else if(kind==6.) {
          vec2 hex=p/vec2(3.,2.);
          hex.x+=mod(floor(hex.y),2.)*.5;
          vec2 a=abs(fract(hex)-.5);
          opening=1.-smoothstep(.38,.45,max(a.x,a.y*.85+a.x*.43));
          wall=vec3(.86,.84,.77);
        } else if(kind==7.) {
          opening=1.-smoothstep(2.2,2.6,abs(p.y-10.-sin(p.x*.035)*2.2));
          pane=vec3(.055,.12,.18);
          wall=vec3(.52,.56,.59);
        } else if(kind==8.) {
          wall=vec3(.71,.566,.39)*(.87+.13*cos(p.x*2.)*detail);
        } else if(kind==9.) { opening=0.; wall=vec3(.68); }
        glass=mix(curtain?.83:kind==9.?0.:.28,opening,detail);
        if(kind==7. || kind==13.) glass=opening;
        if (curtain) {
          // Broad glass and spandrel bands stay legible after mullions fade.
          if(kind==10. || kind==11. || kind==12.) {
            float scale=kind==10.?42.:kind==11.?30.:36.;
            float zone=abs(fract((p.y-22.)/scale)-.5);
            pane*=.80+.19*smoothstep(0.,.12,zone);
            pane+=.045*smoothstep(.28,.5,abs(fract(p.x/28.)-.5));
            if(kind==10.) pane*=mix(vec3(.8,.97,1.),vec3(1.18,1.08,1.0),smoothstep(125.,131.,p.y));
          }
          float band=cos(cell.y*6.283185)*.5+.5;
          pane*=.88+.22*smoothstep(0.,150.,p.y)+.055*band*detail;
          if (kind==4.) {
            vec2 diag=abs(fract(p.x/18.+vec2(p.y,-p.y)/36.)-.5);
            glass*=smoothstep(.005,.06,min(diag.x,diag.y));
            wall=vec3(.51,.56,.61);
          }
        }
        diffuseColor.rgb=mix(wall,pane,glass)*mix(.64,1.,smoothstep(0.,2.,p.y));
      }`).replace('#include <roughnessmap_fragment>',`
        #include <roughnessmap_fragment>
        roughnessFactor=mix(.78,.25,glass);`);
  };
  return material;
}

// Unit crown bounds match the original instanced meshes (0..1 and 0..2).
export function crownGeometry(conifer) {
  const pieces = [];
  for (let i=0;i<5;i++) {
    const g = conifer ? new THREE.ConeGeometry(1-i*.15,.4,9).toNonIndexed() : new THREE.IcosahedronGeometry(i===4?.69:.56,1);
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
  const add = (geo, x, y, z, color) => {
    if (!batches.has(color)) batches.set(color,[]);
    batches.get(color).push((geo.index ? geo.toNonIndexed() : geo).translate(x,y,z));
  };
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
    // Four glazed pyramids around the conservatory's central spine.
    add(new THREE.BoxGeometry(27,5,27),0,2,0,0xb5b6ae);
    for (const [x,z,w,h] of [[0,-27,30,22],[0,27,30,22],[-27,0,22,17],[27,0,22,17]]) {
      add(new THREE.ConeGeometry(w*.707,h,4),x,h/2,z,0x568591);
      for (let k=1;k<=8;k++) {
        const r=.707*w*k/9;
        add(new THREE.CylinderGeometry(r,r+.14,.14,4,true),x,h*(1-k/9),z,0xdde5dc);
      }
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
  for (const [color,geometries] of batches) {
    const m=new THREE.Mesh(mergeGeometries(geometries),new THREE.MeshStandardMaterial({color, roughness:.46}));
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
  const trunk = new THREE.CylinderGeometry(.72,1,1,6).translate(0,.5,0);
  const pieces = [trunk.toNonIndexed()];
  for (let i=0;i<4;i++) {
    const limb = new THREE.CylinderGeometry(.16,.42,1,4).toNonIndexed();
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
