import * as THREE from 'three';
import {noise} from './surface-noise.js?v=2.1.0';

export function buildingMaterial() {
  const material = new THREE.MeshStandardMaterial({side:THREE.DoubleSide,roughness:.74});
  const uniforms=material.userData;
  uniforms.pixelScale={value:1};
  uniforms.reflectSky={value:true};
  uniforms.horizon={value:new THREE.Color(0xe6ddd2)};
  material.onBeforeCompile = sh => {
    sh.uniforms.pixelScale=uniforms.pixelScale;
    sh.uniforms.reflectSky=uniforms.reflectSky;
    sh.uniforms.horizon=uniforms.horizon;
    const vary = 'varying vec3 rc, localPos; varying vec2 facadeUV; varying float upFace; flat varying float kind, storey, tone;';
    sh.vertexShader = vary + 'attribute float finishTone; attribute vec3 rcol; attribute vec3 details;\n' + sh.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      tone=finishTone; rc=rcol; localPos=position; kind=details.y; storey=details.z; upFace=abs(normal.y);
      facadeUV=vec2(dot(position.xz,vec2(normal.z,-normal.x)),details.x);`);
    sh.fragmentShader = 'uniform float pixelScale; uniform bool reflectSky; uniform vec3 horizon;'+vary + noise + '\n' + sh.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec2 p=facadeUV;
      float pixel=length(fwidth(p))*pixelScale, detail=1.-smoothstep(.22,1.65,pixel);
      float glass=0.;
      // In metres, with derivative filtering before a panel becomes subpixel.
      vec2 roofGrid=vec2(dot(localPos.xz,vec2(.9973,.073)),dot(localPos.xz,vec2(-.073,.9973)))/2.6;
      vec2 gridAA=clamp(fwidth(roofGrid),vec2(.012),vec2(.45));
      if(upFace>.34) {
        vec2 q=localPos.xz;
        bool sloped=upFace<.975;
        vec2 spacing=sloped ? vec2(.82,4.) : vec2(3.2,6.);
        vec2 tile=q/spacing;
        vec2 footprint=max(fwidth(tile),vec2(.001));
        vec2 edge=abs(fract(tile+.5)-.5);
        vec2 seam=(1.-smoothstep(vec2(.0),footprint,edge))*(1.-smoothstep(.06,.48,footprint));
        float wear=grain(q*.13+tone*10.);
        vec3 roof=dot(rc,vec3(.333))>.96 ? mix(vec3(.18,.19,.205),vec3(.44,.41,.37),tone) : rc;
        if(kind==8. && sloped) roof=vec3(.11,.29,.24);
        if(kind==7.) roof=vec3(.44,.49,.54);
        if(kind==14. && sloped && p.y>18.) {
          vec2 bar=1.-smoothstep(vec2(.0),gridAA+.018,abs(fract(roofGrid+.5)-.5));
          float frame=max(bar.x,bar.y)*(1.-smoothstep(.17,.45,max(gridAA.x,gridAA.y)));
          glass=.86*(1.-frame);
          roof=mix(vec3(.085,.225,.265),vec3(.66,.70,.69),frame);
        }
        if(kind==15. && sloped) roof=vec3(.47,.52,.55);
        diffuseColor.rgb=roof*(.87+.19*wear-.17*max(seam.x,seam.y)+.07*detail*grain(q*1.6));
      } else {
        bool curtain=kind==16. || kind==2. || kind==4. || kind==5. || (kind>=10. && kind<=12.);
        float pitch=storey>0.?storey:(curtain?4.2:kind==3.?6.:3.55);
        vec2 size=vec2(curtain?mix(7.2,10.,tone):kind==1.?7.4:5.5,pitch);
        vec2 cell=fract(p/size);
        // Several bays share the same soft reflection. Avoid a noisy checkerboard.
        float rnd=mix(.45,grain(p/vec2(22.,16.)),detail);
        vec3 wall=mix(vec3(.34,.19,.12),vec3(.68,.66,.59),smoothstep(.1,.88,tone));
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
          if(kind==16.) {
            pane=vec3(.30,.25,.21)*(.82+.32*rnd);
            wall=vec3(.43,.38,.31);
            opening*=smoothstep(.05,.18,min(cell.x,1.-cell.x));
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
          wall*=1.-.1*detail*(1.-smoothstep(.01,.055,abs(fract(p.x/4.)-.5)));
        } else if(kind==14.) {
          wall=vec3(.69,.65,.56);
          pane=vec3(.075,.17,.19);
          opening=smoothstep(.10,.19,min(cell.x,1.-cell.x))*smoothstep(.08,.17,min(cell.y,1.-cell.y));
        } else if(kind==15.) {
          float ribbon=sin(p.x*.096+p.y*.16);
          wall=mix(vec3(.27,.33,.37),vec3(.65,.69,.71),.5+.5*ribbon);
          pane=vec3(.07,.16,.21);
          opening=1.-smoothstep(2.1,2.65,abs(p.y-6.-ribbon*2.));
        } else if(kind==1.) {
          wall=mix(vec3(.12,.185,.235),vec3(.58,.49,.39),tone);
          float bay=abs(fract(p.x/18.+tone)-.5);
          wall*=.78+.24*smoothstep(.07,.15,bay);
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
        glass=mix(curtain?.86:kind==9.?0.:kind==1.?.38:.22,opening,detail);
        if(curtain) {
          pane*=vec3(.38,.62,.81);
          float wide=abs(fract(p.x/24.+tone)-.5);
          pane*=.72+.28*smoothstep(.035,.16,wide);
        }
        if(kind==7. || kind==13. || kind==15.) glass=opening;
        // Recessed reveals, reduced contrast at a distance, and continuous
        // storefronts rather than rows of tiny windows at street level.
        if(kind==0. || kind==1. || curtain) {
          float reveal=smoothstep(.22,.26,cell.y)*(1.-smoothstep(.26,.32,cell.y));
          if(!curtain) wall*=1.-.24*detail*reveal*aperture.x;
          if(curtain) {
            float lobby=(1.-smoothstep(4.,5.2,p.y))*smoothstep(.3,.8,p.y);
            glass=mix(glass,.94,lobby);
            pane*=1.-.28*lobby;
          }
        }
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
        // As individual floors fall below a few pixels, retain broad groupings.
        // Fade even these bands once they would alias at city scale.
        if(curtain || kind==1.) {
          float block=p.y/(pitch*3.);
          float softness=clamp(fwidth(block)*pixelScale,.025,.45);
          float belt=1.-smoothstep(.05,.11+softness,abs(fract(block+.5)-.5));
          belt*=1.-smoothstep(.24,.48,softness);
          glass*=1.-(curtain ? .31 : .58)*belt;
          wall*=1.-.19*belt;
          pane*=1.-.25*belt;
        }
        diffuseColor.rgb=mix(wall,pane,glass)*mix(.56,1.,smoothstep(0.,4.,p.y));
      }`).replace('#include <roughnessmap_fragment>',`
        #include <roughnessmap_fragment>
        roughnessFactor=mix(.84,.23,glass);`).replace('#include <opaque_fragment>',`
        // A procedural environment sampled by world reflection direction.
        if (reflectSky && glass>.01) {
          vec3 eye=isOrthographic ? vec3(0.,0.,1.) : normalize(vViewPosition);
          vec3 rayDir=inverseTransformDirection(reflect(-eye,normal),viewMatrix);
          float rim=pow(clamp(1.-abs(dot(eye,normal)),0.,1.),3.);
          float skyMix=smoothstep(-.62,.32,rayDir.y+.0017*facadeUV.y);
          vec3 skyTint=mix(vec3(.075,.19,.31),horizon,1.-smoothstep(-.35,.62,rayDir.y));
          float streak=grain(rayDir.xz*4.+vec2(localPos.x+localPos.z,localPos.y)*vec2(.012,.018));
          vec3 reflected=mix(vec3(.032,.065,.093),skyTint,skyMix)*(.37+.47*streak);
          outgoingLight=mix(outgoingLight,reflected,glass*(.13+.44*rim));
        }
        #include <opaque_fragment>`);
  };
  return material;
}
