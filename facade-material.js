import * as THREE from 'three';
import {noise} from './surface-noise.js?v=5.17.0';

export function buildingMaterial() {
  const material = new THREE.MeshStandardMaterial({side:THREE.DoubleSide,roughness:.74});
  const uniforms=material.userData;
  uniforms.pixelScale={value:1};
  uniforms.reflectSky={value:true};
  uniforms.horizon={value:new THREE.Color(0xe8d9c8)};
  uniforms.sunDir={value:new THREE.Vector3(-.6,.45,.65).normalize()};
  uniforms.sunColor={value:new THREE.Color(0xffd29d)};
  uniforms.arenaOrigin={value:new THREE.Vector2()};
  material.onBeforeCompile = sh => {
    sh.uniforms.pixelScale=uniforms.pixelScale;
    sh.uniforms.reflectSky=uniforms.reflectSky;
    sh.uniforms.horizon=uniforms.horizon;
    sh.uniforms.sunDir=uniforms.sunDir;
    sh.uniforms.sunColor=uniforms.sunColor;
    sh.uniforms.arenaOrigin=uniforms.arenaOrigin;
    const vary = 'varying vec3 rc, localPos, surfNormal; varying vec2 facadeUV; flat varying float kind, storey, tone;';
    sh.vertexShader = vary + 'attribute float finishTone; attribute vec3 rcol; attribute vec3 details;\n' + sh.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      tone=finishTone; rc=rcol; localPos=position; surfNormal=normal; kind=details.y; storey=details.z;
      facadeUV=vec2(dot(position.xz,vec2(normal.z,-normal.x)),details.x);`);
    sh.fragmentShader = 'uniform float pixelScale; uniform bool reflectSky; uniform vec3 horizon, sunDir, sunColor; uniform vec2 arenaOrigin;'+vary + noise + '\n' + sh.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec2 p=facadeUV;
      float upFace=abs(surfNormal.y);
      float pixel=length(fwidth(p))*pixelScale, detail=1.-smoothstep(.22,1.65,pixel);
      float glass=0., arenaMetal=0., arenaRough=-1.;
      // In metres, with derivative filtering before a panel becomes subpixel.
      vec2 roofGrid=vec2(dot(localPos.xz,vec2(.9973,.073)),dot(localPos.xz,vec2(-.073,.9973)))/2.6;
      vec2 gridAA=clamp(fwidth(roofGrid),vec2(.012),vec2(.45));
      if(upFace>.34) {
        vec2 q=localPos.xz;
        bool sloped=upFace<.975;
        vec2 spacing=sloped ? vec2(.82,4.) : vec2(3.2,6.);
        vec2 tile=q/spacing;
        vec2 footprint=max(fwidth(tile)*pixelScale,vec2(.001));
        vec2 edge=abs(fract(tile+.5)-.5);
        vec2 seam=(1.-smoothstep(vec2(.0),footprint,edge))*(1.-smoothstep(.06,.48,footprint));
        // Roofs have constant facadeUV, so filter roof grain from world XZ derivatives.
        float roofPx=length(fwidth(q))*pixelScale;
        float roofDetail=1.-smoothstep(.22,1.45,roofPx);
        float wear=grain(q*.13+tone*10.);
        vec3 roof=dot(rc,vec3(.333))>.96 ? mix(vec3(.18,.19,.205),vec3(.44,.41,.37),tone) : rc;
        if(kind==8. && sloped) roof=vec3(.11,.29,.24);
        if(kind==7.) {
          vec2 ap=vec2(localPos.x-arenaOrigin.x,arenaOrigin.y-localPos.z);
          if(surfNormal.y<-.34) {
            // Ford Hall elevated bridge soffit over 104 Avenue.
            float ribY=abs(fract(ap.y/3.5+.5)-.5);
            float ribAA=clamp(fwidth(ap.y/3.5)*pixelScale,.01,.4);
            float rib=(1.-smoothstep(.02,.04+ribAA,ribY))*(1.-smoothstep(.18,.42,ribAA));
            float glow=1.-smoothstep(.08,.18,abs(fract(ap.x/11.+.5)-.5));
            diffuseColor.rgb=mix(vec3(.45,.48,.51),vec3(.33,.36,.39),rib*.55)+vec3(.11,.10,.07)*glow*.35;
            arenaMetal=.18; arenaRough=.56;
          } else {
            // Sweeping stainless-steel & silver-membrane arena dome and Ford Hall shell.
            vec2 ribs=vec2(ap.x/6.5,ap.y/11.);
            vec2 rAA=clamp(fwidth(ribs)*pixelScale,vec2(.008),vec2(.42));
            vec2 rLine=(1.-smoothstep(vec2(.012),vec2(.028)+rAA,abs(fract(ribs+.5)-.5)))*(1.-smoothstep(.15,.44,rAA));
            float crown=smoothstep(34.,44.2,p.y);
            float rimShade=smoothstep(.96,.72,surfNormal.y);
            vec3 silver=mix(vec3(.61,.65,.69),vec3(.74,.77,.80),crown*.65+.22*wear);
            silver=mix(silver,vec3(.53,.57,.62),rimShade*.35);
            diffuseColor.rgb=silver*(1.-.09*rLine.x-.06*rLine.y);
            arenaMetal=.32; arenaRough=mix(.44,.34,crown);
          }
        } else {
          if(kind==14. && sloped && p.y>12.5) {
            vec2 cg=roofGrid*1.15;
            vec2 cgAA=clamp(fwidth(cg)*pixelScale,vec2(.01),vec2(.44));
            vec2 bar=1.-smoothstep(vec2(.008),vec2(.022)+cgAA,abs(fract(cg+.5)-.5));
            float frame=max(bar.x,bar.y)*(1.-smoothstep(.16,.42,max(cgAA.x,cgAA.y)));
            glass=.88*(1.-frame);
            roof=mix(vec3(.07,.24,.28),vec3(.74,.78,.77),frame*.75);
            arenaRough=mix(.16,.45,frame);
          }
          if(kind==15. && sloped) roof=vec3(.47,.52,.55);
          float gravel=!sloped ? (grain(q*.46)-.5)*.06*roofDetail : 0.;
          diffuseColor.rgb=roof*(.87+.19*wear-.17*max(seam.x,seam.y)+.06*roofDetail*grain(q*1.6)+gravel);
        }
      } else {
        bool curtain=kind==16. || kind==2. || kind==4. || kind==5. || (kind>=10. && kind<=12.) || kind==17. || kind==20.;
        float pitch=storey>0.?storey:(curtain?mix(3.7,4.4,tone):kind==3.?6.:kind==18.?4.4:kind==19.?4.6:mix(3.2,3.8,tone));
        vec2 size=vec2(curtain?mix(6.4,10.2,tone):kind==1.?mix(5.2,9.2,tone):kind==18.?6.4:kind==19.?5.8:mix(4.6,6.6,tone),pitch);
        vec2 cell=fract(p/size);
        // Several bays share the same soft reflection. Avoid a noisy checkerboard.
        float rnd=mix(.45,grain(p/vec2(22.,16.)),detail);
        vec3 wall=mix(vec3(.42,.27,.20),vec3(.70,.67,.60),smoothstep(.08,.90,tone));
        vec3 pane=mix(vec3(.088,.153,.19),vec3(.31,.44,.52),.1+.42*rnd+.36*abs(normalize(vViewPosition).y));
        vec2 aa=clamp(fwidth(p/size),vec2(.009),vec2(.22));
        vec2 aperture=1.-smoothstep(vec2(.27,.255)-aa,vec2(.27,.255)+aa,abs(cell-.5));
        float opening=aperture.x*aperture.y;
        if(curtain) {
          opening=smoothstep(.018-aa.x,.018+aa.x,min(cell.x,1.-cell.x))*smoothstep(.05-aa.y,.05+aa.y,min(cell.y,1.-cell.y));
          wall=vec3(.22,.25,.27);
          // Reusable skyscraper archetypes for office (2) and untagged downtown towers (17).
          if(kind==2. || kind==17.) {
            float mech=smoothstep(.45,.48,abs(fract((p.y+tone*18.)/36.)-.5));
            if(tone<.25) {
              // Cool blue-silver flush curtain wall with slim vertical fins.
              pane*=vec3(.78,1.03,1.16);
              wall=vec3(.46,.50,.53);
              float fin=1.-smoothstep(.01,.036,abs(fract(p.x/8.5)-.5));
              opening*=1.-.52*fin;
            } else if(tone<.50) {
              // Precast limestone/granite horizontal ribbon-window corporate tower.
              wall=mix(vec3(.65,.62,.56),vec3(.56,.54,.50),fract(tone*9.));
              pane*=vec3(.70,.86,.95);
              opening=smoothstep(.22-aa.y,.22+aa.y,cell.y)*(1.-smoothstep(.76-aa.y,.76+aa.y,cell.y));
              float pier=1.-smoothstep(.03,.085,abs(fract(p.x/14.)-.5));
              opening*=1.-.85*pier;
            } else if(tone<.75) {
              // Dark bronze/charcoal vertical-pilaster office tower.
              wall=vec3(.27,.26,.25);
              pane*=vec3(1.06,.95,.84);
              opening*=smoothstep(.07,.16,min(cell.x,1.-cell.x));
            } else {
              // Modern silver-concrete residential/mixed high-rise with horizontal balcony bands.
              wall=vec3(.70,.71,.70);
              pane*=vec3(.82,1.02,1.08);
              float slab=1.-smoothstep(.04,.11+aa.y,min(cell.y,1.-cell.y));
              float shear=1.-smoothstep(.04,.09,abs(fract(p.x/16.+tone)-.5));
              opening=(1.-slab*.9)*(1.-shear*.92);
            }
            opening=mix(opening,.18,mech*.85);
            wall=mix(wall,vec3(.24,.27,.29),mech*.5);
          }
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
          if(kind==20.) {
            // TELUS Sky: crisp cool white-silver office lower shaft transitioning to pixelated residential balconies.
            float upper=smoothstep(92.,106.,p.y);
            vec2 pix=vec2(p.x/5.2,p.y/3.4);
            float stagger=mod(floor(pix.y),2.)*.5;
            vec2 pc=fract(vec2(pix.x+stagger,pix.y));
            float frameX=1.-smoothstep(.05,.12,min(pc.x,1.-pc.x));
            float frameY=1.-smoothstep(.08,.17,min(pc.y,1.-pc.y));
            float pixFrame=max(frameX,frameY);
            wall=mix(vec3(.74,.77,.80),vec3(.88,.89,.88),upper);
            pane=mix(pane*vec3(.78,1.02,1.15),pane*vec3(.65,.94,1.08),upper);
            opening=mix(opening*(1.-.42*(1.-smoothstep(.01,.035,abs(fract(p.x/6.5)-.5)))),1.-pixFrame*.88,upper);
            // Subtle vertical Northern Lights accent mullions on upper pixelated bays.
            float strip=(1.-smoothstep(.01,.028,abs(fract(p.x/5.2)-.5)))*upper*detail;
            wall+=vec3(.04,.11,.13)*strip;
            arenaRough=mix(.20,.16,upper);
          }
          // ICE District curtain walls share broad reflections across many bays.
          if(kind==10.) {
            pane*=vec3(.74,1.04,1.18);
            float fin=1.-smoothstep(.008,.032,abs(fract(p.x/9.)-.5));
            wall=vec3(.52,.56,.58);
            opening*=1.-.55*fin;
            // Mechanical sky-break at 125-131 m separating office & Sky Residences, plus bright glass crown > 240 m.
            float mech=smoothstep(124.5,125.5,p.y)*(1.-smoothstep(130.5,131.5,p.y));
            float crown=smoothstep(239.5,241.,p.y);
            opening=mix(opening,.18,mech);
            wall=mix(wall,vec3(.20,.24,.27),mech);
            pane=mix(pane,vec3(.42,.56,.66),crown*.55);
            opening=mix(opening,.92,crown);
            arenaRough=mix(.22,.14,crown);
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
          // Edmonton City Hall: warm Tyndall limestone civic colonnade + Friendship Tower (solid > 22 m).
          float stoneBand=1.-smoothstep(.012,.04,abs(fract(p.y/3.8)-.5));
          wall=vec3(.74,.70,.61)*(.95+.05*grain(p*.09)-.07*detail*stoneBand);
          pane=vec3(.065,.19,.22);
          float tower=smoothstep(21.5,22.5,p.y);
          float ribbon=smoothstep(.16,.24,cell.y)*(1.-smoothstep(.76,.84,cell.y))*smoothstep(.08,.14,min(cell.x,1.-cell.x));
          float belfry=smoothstep(38.,39.,p.y)*(1.-smoothstep(43.,43.8,p.y))*smoothstep(.25,.35,abs(fract(p.x/2.2)-.5));
          opening=mix(ribbon*(1.-smoothstep(19.5,21.,p.y)),belfry*.45,tower);
          wall*=1.-.12*tower*(1.-smoothstep(.04,.12,abs(fract(p.x/2.6)-.5)));
        } else if(kind==15.) {
          float ribbon=sin(p.x*.096+p.y*.16);
          wall=mix(vec3(.27,.33,.37),vec3(.65,.69,.71),.5+.5*ribbon);
          pane=vec3(.07,.16,.21);
          opening=1.-smoothstep(2.1,2.65,abs(p.y-6.-ribbon*2.));
        } else if(kind==1.) {
          // Reusable mid-rise archetypes (14-52 m): break up repetitive punched grids.
          float storefront=(1.-smoothstep(4.0,4.8,p.y))*smoothstep(.35,.8,p.y);
          if(tone<.25) {
            // Warm brick loft/warehouse-style mid-rise with tall grouped openings & cornice.
            wall=mix(vec3(.48,.27,.20),vec3(.58,.42,.31),fract(tone*13.));
            float bay=smoothstep(.10,.16,min(cell.x,1.-cell.x));
            opening=bay*smoothstep(.14,.20,cell.y)*(1.-smoothstep(.82,.88,cell.y));
            wall*=1.-.14*detail*(1.-smoothstep(.03,.10,abs(fract(p.y/(pitch*3.))-.5)));
          } else if(tone<.50) {
            // Precast concrete with continuous horizontal ribbon glazing (no punched boxes).
            wall=vec3(.64,.63,.59);
            opening=smoothstep(.24-aa.y,.24+aa.y,cell.y)*(1.-smoothstep(.74-aa.y,.74+aa.y,cell.y));
            float pilaster=1.-smoothstep(.03,.08,abs(fract(p.x/16.+tone)-.5));
            opening*=1.-.85*pilaster;
          } else if(tone<.75) {
            // Contemporary balcony-band residential mid-rise with pale slab edges.
            wall=mix(vec3(.26,.30,.34),vec3(.66,.65,.62),smoothstep(.50,.75,tone));
            float slab=1.-smoothstep(.05,.13+aa.y,min(cell.y,1.-cell.y));
            float shear=1.-smoothstep(.04,.09,abs(fract(p.x/15.+tone)-.5));
            opening=(1.-slab)*(1.-shear*.9)*.82;
          } else {
            // Warm stone/stucco mixed-use with wide paired bays and vertical piers.
            wall=vec3(.66,.61,.53);
            float pier=1.-smoothstep(.05,.11,abs(fract(p.x/12.+tone)-.5));
            opening=smoothstep(.18,.24,cell.y)*(1.-smoothstep(.78,.84,cell.y))*(1.-.88*pier);
          }
          opening=mix(opening,.88,storefront*.85);
          wall=mix(wall,vec3(.22,.24,.26),storefront*.45);
        } else if(kind==3.) {
          // Industrial / warehouse / parkade: corrugated cladding or precast tilt-up + clerestory.
          if(tone<.5) {
            wall=mix(vec3(.42,.45,.47),vec3(.56,.58,.59),tone*2.)*(.91+.09*sin(p.x*10.)*detail);
            opening=smoothstep(.74,.80,cell.y)*smoothstep(.15,.22,min(cell.x,1.-cell.x));
          } else {
            wall=vec3(.58,.57,.54)*(1.-.08*detail*(1.-smoothstep(.02,.07,abs(fract(p.x/8.)-.5))));
            opening=smoothstep(.72,.78,cell.y)*(1.-smoothstep(.88,.93,cell.y));
          }
        } else if(kind==18.) {
          // Civic / institutional / school / hospital: pale limestone or warm brick + vertical rhythm.
          wall=tone<.5 ? vec3(.72,.69,.62) : vec3(.58,.39,.31);
          float col=1.-smoothstep(.05,.12,abs(fract(p.x/6.4)-.5));
          float plinth=1.-smoothstep(1.8,2.4,p.y);
          opening=smoothstep(.18,.24,cell.y)*(1.-smoothstep(.80,.86,cell.y))*(1.-.85*col)*(1.-plinth);
          wall=mix(wall,wall*.78,plinth);
        } else if(kind==19.) {
          // Low-rise commercial storefront: generous continuous street glazing + parapet fascia.
          wall=mix(vec3(.58,.54,.48),vec3(.34,.38,.42),tone);
          float shop=smoothstep(.5,.9,p.y)*(1.-smoothstep(3.8,4.3,p.y));
          float mull=1.-smoothstep(.02,.05,abs(fract(p.x/4.2)-.5));
          opening=shop*(1.-.65*mull*detail);
          wall*=1.-.12*(1.-smoothstep(4.2,4.7,p.y))*smoothstep(3.8,4.2,p.y);
        } else if(kind==6.) {
          vec2 hex=p/vec2(3.,2.);
          hex.x+=mod(floor(hex.y),2.)*.5;
          vec2 a=abs(fract(hex)-.5);
          opening=1.-smoothstep(.38,.45,max(a.x,a.y*.85+a.x*.43));
          wall=vec3(.86,.84,.77);
        } else if(kind==7.) {
          // Rogers Place: continuous curved unpainted stainless steel & cold-bent glazing.
          // Uses arena-local coordinates so cladding and glass never break at facet corners.
          vec2 ap=vec2(localPos.x-arenaOrigin.x,arenaOrigin.y-localPos.z);
          float ford=1.-smoothstep(70.,82.,ap.y);
          // Point atan branch cut due east into the Community Arena junction so public curves stay seamless.
          float bowlArc=atan(ap.y-142.,85.-ap.x)*78.;
          float fordArc=ap.y+(ap.x-136.)*.55;
          float arc=mix(bowlArc,fordArc,ford);
          float sheen=grain(vec2(arc*.035,p.y*.05));
          vec3 silver=mix(vec3(.64,.68,.72),vec3(.77,.80,.84),.35+.45*smoothstep(4.,34.,p.y)+.18*(sheen-.5));
          // Continuous horizontal stainless-steel courses and subtle vertical panel seams.
          float hCourse=p.y/2.6, vJoint=arc/6.5, apStep=length(fwidth(ap))*pixelScale;
          float hAA=clamp(fwidth(hCourse)*pixelScale,.01,.44), vAA=clamp(apStep/6.5,.01,.44);
          float hSeam=(1.-smoothstep(.018,.045+hAA,abs(fract(hCourse)-.5)))*(1.-smoothstep(.18,.44,hAA));
          float vSeam=(1.-smoothstep(.012,.03+vAA,abs(fract(vJoint)-.5)))*(1.-smoothstep(.16,.42,vAA));
          wall=silver*(1.-.11*hSeam-.06*vSeam);
          // Dark architectural plinth at street level.
          float plinth=1.-smoothstep(1.8,2.4,p.y);
          wall=mix(wall,vec3(.23,.26,.29),plinth*(1.-ford*.5));
          // Continuous glazing bands: Ford Hall Winter Garden + public arena concourses.
          float fhRoof=19.2+clamp(ap.y,0.,78.)*.215;
          float bridgeSpan=smoothstep(50.5,52.8,ap.y)*(1.-smoothstep(68.5,71.0,ap.y));
          float fhBot=mix(1.3,8.1,bridgeSpan);
          float fhTop=fhRoof-3.4;
          float fhGlass=smoothstep(fhBot-.3,fhBot+.3,p.y)*(1.-smoothstep(fhTop-.4,fhTop+.4,p.y));
          // Main arena public concourses (SW/W plaza & 104 Ave/104 St) + N MacEwan entrance.
          float swPublic=smoothstep(134.,96.,ap.x)*smoothstep(192.,154.,ap.y);
          float lowerTop=11.4+smoothstep(60.,106.,ap.x)*smoothstep(104.,78.,ap.y)*2.8;
          float arenaLow=smoothstep(2.3,2.9,p.y)*(1.-smoothstep(lowerTop-.4,lowerTop+.4,p.y))*swPublic;
          float upperBand=smoothstep(21.0,21.6,p.y)*(1.-smoothstep(25.2,25.8,p.y))
            *smoothstep(116.,82.,ap.x)*smoothstep(186.,148.,ap.y);
          float northEntry=smoothstep(188.,202.,ap.y)*smoothstep(24.,48.,ap.x)*smoothstep(140.,116.,ap.x)
            *smoothstep(2.3,2.9,p.y)*(1.-smoothstep(8.8,9.4,p.y));
          float band=clamp(mix(max(max(arenaLow,upperBand),northEntry),fhGlass,ford),0.,1.);
          // Sleek structural mullions (subtle lines on continuous glass, never boxy grids).
          float mX=arc/7.5, mY=p.y/5.6;
          float mxAA=clamp(apStep/7.5,.008,.40), myAA=clamp(fwidth(mY)*pixelScale,.008,.40);
          float mullX=(1.-smoothstep(.012,.028+mxAA,abs(fract(mX)-.5)))*(1.-smoothstep(.14,.36,mxAA));
          float mullY=(1.-smoothstep(.010,.024+myAA,abs(fract(mY)-.5)))*(1.-smoothstep(.14,.36,myAA))*ford;
          float frame=max(mullX*.55,mullY*.45);
          opening=band*(1.-frame*.62);
          // Subtle recessed shadow reveal bordering glazing bands.
          float reveal=(band>0.01 && band<0.99) ? .18 : 0.;
          wall*=1.-reveal;
          pane=mix(vec3(.045,.11,.175),vec3(.19,.32,.43),.14+.34*rnd+.38*abs(normalize(vViewPosition).y));
          pane=mix(pane,vec3(.56,.61,.65),frame*.38);
          arenaMetal=mix(.44,.08,opening);
          arenaRough=mix(.35,.15,opening);
        } else if(kind==8.) {
          wall=vec3(.71,.566,.39)*(.87+.13*cos(p.x*2.)*detail);
        } else if(kind==9.) { opening=0.; wall=vec3(.68); }
        glass=mix(curtain?.86:kind==9.?0.:kind==1.?.38:.22,opening,detail);
        if(curtain) {
          pane*=vec3(.38,.62,.81);
          float wide=abs(fract(p.x/24.+tone)-.5);
          pane*=.72+.28*smoothstep(.035,.16,wide);
        }
        if(kind==7. || kind==13. || kind==14. || kind==15. || kind==19.) glass=opening;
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
        // Two-stage ground-contact occlusion: tight 0-1.4 m base seam + 1.4-5.5 m street ambient falloff.
        float contactAO=mix(kind==7.?.80:.54,1.,smoothstep(0.,1.4,p.y))*mix(kind==7.?.92:.84,1.,smoothstep(1.2,5.5,p.y));
        diffuseColor.rgb=mix(wall,pane,glass)*contactAO;
      }`).replace('#include <roughnessmap_fragment>',`
        #include <roughnessmap_fragment>
        roughnessFactor=arenaRough>=0. ? arenaRough : mix(.84,.23,glass);`).replace('#include <metalnessmap_fragment>',`
        #include <metalnessmap_fragment>
        metalnessFactor=max(metalnessFactor,arenaMetal);`).replace('#include <opaque_fragment>',`
        // Procedural sky, horizon, urban bounce and directional sun glint reflections.
        float sheenRef=kind==7. ? max(glass,arenaMetal*.45) : glass;
        if (reflectSky && sheenRef>.01) {
          vec3 eye=isOrthographic ? vec3(0.,0.,1.) : normalize(vViewPosition);
          vec3 rayDir=normalize(inverseTransformDirection(reflect(-eye,normal),viewMatrix));
          float ndotv=clamp(abs(dot(eye,normal)),0.,1.);
          float fresnel=pow(1.-ndotv,4.);
          float elev=rayDir.y+min(.18,.0014*facadeUV.y);
          // Zenith blue -> bright horizon glow -> darker ground/city silhouette below horizon.
          vec3 zenith=mix(vec3(.07,.20,.38),horizon,.24);
          vec3 skyBand=mix(horizon*1.04,zenith,smoothstep(-.04,.58,elev));
          vec3 groundCtx=mix(vec3(.038,.055,.075),horizon*.32,smoothstep(-.55,.02,elev));
          float clouds=grain(rayDir.xz*3.6+vec2(localPos.x+localPos.z,localPos.y)*vec2(.010,.014));
          vec3 reflected=mix(groundCtx,skyBand*(.82+.28*clouds),smoothstep(-.14,.10,elev));
          // Crisp sun glint on glass, broader brushed-metal highlight on Rogers Place silver panels.
          float sunAlign=max(dot(rayDir,sunDir),0.);
          float glint=glass>.01 ? pow(sunAlign,52.)*.95+pow(sunAlign,10.)*.18 : pow(sunAlign,14.)*.34;
          reflected+=sunColor*glint*smoothstep(-.05,.18,sunDir.y);
          float baseMute=mix(.65,1.,smoothstep(0.,2.2,facadeUV.y));
          float amt=(glass>.01 ? glass*(.16+.56*fresnel) : arenaMetal*(.10+.28*fresnel))*baseMute;
          outgoingLight=mix(outgoingLight,reflected,clamp(amt,0.,.82));
        }
        #include <opaque_fragment>`);
  };
  return material;
}
