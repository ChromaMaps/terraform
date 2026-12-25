// Display-only materials. No displacements or edits to sampled terrain.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

import {noise} from './surface-noise.js?v=5.15.0';

import { buildLandmark } from './landmarks/index.js?v=5.15.0';
import { signMesh } from './landmarks/helpers.js?v=5.15.0';
import { terrainOcclusion } from './terrain-mesh.js?v=5.15.0';
// Local horizon occlusion from opposite samples. Ignore missing cells and edges.
export function terrainShade(g) {
  return new THREE.BufferAttribute(terrainOcclusion(g), 1, true);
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
export {buildingMaterial} from './facade-material.js?v=5.15.0';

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

// Shared lighting/sky uniforms updated from viewer3d.js so all 156+ custom landmarks reflect live sky, sun and haze.
export const landmarkUniforms = {
  pixelScale: { value: 1 },
  reflectSky: { value: true },
  horizon: { value: new THREE.Color(0xe8d9c8) },
  sunDir: { value: new THREE.Vector3(-.6, .45, .65).normalize() },
  sunColor: { value: new THREE.Color(0xffd29d) },
};

// Classify a landmark batch into shader material family:
// 0 = stone/concrete/marble, 1 = glass, 2 = metal/steel/gold, 3 = copper/lead, 4 = brick/terracotta, 5 = turf/plain.
function classifyLandmarkMat(color, matOpts) {
  const explicit = matOpts?.kind;
  if (explicit === 'stone') return 0;
  if (explicit === 'glass') return 1;
  if (explicit === 'metal') return 2;
  if (explicit === 'copper') return 3;
  if (explicit === 'brick') return 4;
  if (explicit === 'turf' || explicit === 'plain') return 5;
  const r = matOpts?.r ?? .46, m = matOpts?.m ?? 0;
  if (r >= .90 && m < .05) return 5;
  if (r <= .23 && m < .45) return 1;
  if (m >= .45 || (r <= .36 && m >= .24)) return 2;
  if (m >= .18 && r >= .36 && r <= .58) return 3;
  if (r >= .70 && m < .10) {
    const cr = (color >> 16) & 255, cg = (color >> 8) & 255, cb = color & 255;
    if (cr > 130 && cr > cb * 1.45 && cr >= cg * 1.15) return 4;
  }
  return 0;
}

// Procedural architectural shader for custom landmarks: shares one compiled WebGL program across all batches
// while preserving each landmark's curated palette, roughness, metalness and STL/GLB export compatibility.
export function landmarkMaterial(color, matOpts) {
  const r = matOpts?.r ?? .46, m = matOpts?.m ?? 0, wire = !!matOpts?.wire;
  const mat = new THREE.MeshStandardMaterial({ color, roughness: r, metalness: m, wireframe: wire });
  if (wire) return mat;
  const kind = classifyLandmarkMat(color, matOpts);
  mat.userData.lmKind = kind;
  mat.customProgramCacheKey = () => 'landmark-pbr-v1';
  mat.onBeforeCompile = sh => {
    sh.uniforms.pixelScale = landmarkUniforms.pixelScale;
    sh.uniforms.reflectSky = landmarkUniforms.reflectSky;
    sh.uniforms.horizon = landmarkUniforms.horizon;
    sh.uniforms.sunDir = landmarkUniforms.sunDir;
    sh.uniforms.sunColor = landmarkUniforms.sunColor;
    sh.uniforms.lmKind = { value: kind };
    const vary = 'varying vec3 lmPos, lmNorm;\n';
    sh.vertexShader = vary + sh.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      lmPos = position;
      lmNorm = normalize(normal);`);
    sh.fragmentShader = 'uniform float pixelScale, lmKind; uniform bool reflectSky; uniform vec3 horizon, sunDir, sunColor;\n'
      + vary + noise + '\n' + sh.fragmentShader
      .replace('#include <color_fragment>', `
        #include <color_fragment>
        vec3 an = abs(lmNorm);
        float wallAmt = 1. - smoothstep(.62, .84, an.y);
        // Seamless triplanar architectural mineral/surface grain in landmark-local metres.
        vec3 tw = an / max(an.x + an.y + an.z, .001);
        float gMacro = grain(lmPos.xy * .085) * tw.z + grain(lmPos.zy * .085) * tw.x + grain(lmPos.xz * .085) * tw.y;
        float pxM = max(length(fwidth(lmPos)) * pixelScale, .001);
        float fineMix = 1. - smoothstep(.16, 1.35, pxM);
        float gFine = fineMix > .001
          ? (grain(lmPos.xy * .65) * tw.z + grain(lmPos.zy * .65) * tw.x + grain(lmPos.xz * .65) * tw.y)
          : .5;
        vec3 lmBaseRgb = diffuseColor.rgb;
        float lmGridMask = 0.;
        if (lmKind < .5) {
          // Stone / limestone / concrete / marble: subtle ashlar horizontal courses + tonal variation.
          float cy = lmPos.y / 2.2;
          float cyAA = clamp(fwidth(cy) * pixelScale, .012, .45);
          float course = (1. - smoothstep(.015, .045 + cyAA, abs(fract(cy) - .5))) * (1. - smoothstep(.20, .44, cyAA));
          float jointX = (1. - smoothstep(.012, .035 + cyAA, abs(fract((lmPos.x + lmPos.z) * .22) - .5))) * (1. - smoothstep(.18, .42, cyAA));
          float masonry = (course * .065 + jointX * .03) * wallAmt;
          float roofWear = (1. - wallAmt) * (gMacro - .5) * .12;
          diffuseColor.rgb *= .92 + .15 * gMacro + .07 * (gFine - .5) * fineMix - masonry + roofWear;
        } else if (lmKind < 1.5) {
          // Architectural glass: derivative-filtered curtain-wall floor spandrels, slim mullions & bay variation.
          float fy = lmPos.y / 3.8;
          float fyAA = clamp(fwidth(fy) * pixelScale, .012, .45);
          float spandrel = (1. - smoothstep(.03, .09 + fyAA, abs(fract(fy) - .5))) * (1. - smoothstep(.22, .45, fyAA));
          float mx = lmPos.x / 2.8, mz = lmPos.z / 2.8;
          float mxAA = clamp(fwidth(mx) * pixelScale, .012, .45), mzAA = clamp(fwidth(mz) * pixelScale, .012, .45);
          float barX = (1. - smoothstep(.02, .055 + mxAA, abs(fract(mx) - .5))) * (1. - smoothstep(.20, .44, mxAA));
          float barZ = (1. - smoothstep(.02, .055 + mzAA, abs(fract(mz) - .5))) * (1. - smoothstep(.20, .44, mzAA));
          float mull = (barX * tw.z + barZ * tw.x) / max(tw.x + tw.z, .001);
          lmGridMask = clamp(max(spandrel * .85, mull * .55) * wallAmt, 0., 1.);
          float bayTone = grain(vec2((lmPos.x + lmPos.z) * .055, lmPos.y * .065));
          float heightLift = .90 + .22 * smoothstep(0., 140., lmPos.y);
          diffuseColor.rgb *= (.84 + .28 * bayTone) * heightLift * (1. - .34 * lmGridMask);
        } else if (lmKind < 2.5) {
          // Brushed steel / stainless / anodized metal / gold: subtle panel seams & brushed sheen variation.
          float py = lmPos.y / 4.2;
          float pyAA = clamp(fwidth(py) * pixelScale, .012, .45);
          float seam = (1. - smoothstep(.012, .035 + pyAA, abs(fract(py) - .5))) * (1. - smoothstep(.18, .42, pyAA));
          diffuseColor.rgb *= .94 + .12 * gMacro + .05 * (gFine - .5) * fineMix - .05 * seam * wallAmt;
        } else if (lmKind < 3.5) {
          // Patinated copper & lead roofs/domes: organic oxidation patches + standing-seam ribs.
          float rx = (lmPos.x + lmPos.z) / 2.4;
          float rxAA = clamp(fwidth(rx) * pixelScale, .012, .45);
          float rib = (1. - smoothstep(.015, .045 + rxAA, abs(fract(rx) - .5))) * (1. - smoothstep(.18, .42, rxAA));
          diffuseColor.rgb *= .88 + .24 * gMacro + .08 * (gFine - .5) * fineMix - .06 * rib;
        } else if (lmKind < 4.5) {
          // Brick & terracotta: fine horizontal courses + warm kiln shade variation.
          float by = lmPos.y / .95;
          float byAA = clamp(fwidth(by) * pixelScale, .012, .45);
          float bLine = (1. - smoothstep(.02, .06 + byAA, abs(fract(by) - .5))) * (1. - smoothstep(.20, .44, byAA));
          diffuseColor.rgb *= .89 + .22 * gMacro + .09 * (gFine - .5) * fineMix - .08 * bLine * wallAmt;
        } else {
          // Turf / earth / plain: soft organic variation without masonry lines.
          diffuseColor.rgb *= .90 + .20 * gMacro + .06 * (gFine - .5) * fineMix;
        }
        // Universal architectural grounding: ground-contact ambient occlusion + overhang soffit darkening.
        float contactAO = mix(.66, 1., smoothstep(-.3, 1.8, lmPos.y)) * mix(.90, 1., smoothstep(1.2, 6.5, lmPos.y));
        float soffit = mix(1., .76, smoothstep(-.15, -.65, lmNorm.y));
        float crownLift = 1. + .06 * smoothstep(25., 180., lmPos.y);
        diffuseColor.rgb *= contactAO * soffit * crownLift;`)
      .replace('#include <roughnessmap_fragment>', `
        #include <roughnessmap_fragment>
        if (lmKind > .5 && lmKind < 1.5) roughnessFactor = mix(roughnessFactor, .52, lmGridMask);
        else if (lmKind > 2.5 && lmKind < 3.5) roughnessFactor = clamp(roughnessFactor + (gMacro - .5) * .16, .22, .72);`)
      .replace('#include <opaque_fragment>', `
        // Procedural sky/horizon/cloud IBL reflection & sun glint for glass, polished/brushed metals and patinated copper.
        if (reflectSky && lmKind > .5 && lmKind < 3.5) {
          vec3 eye = isOrthographic ? vec3(0., 0., 1.) : normalize(vViewPosition);
          vec3 rayDir = normalize(inverseTransformDirection(reflect(-eye, normal), viewMatrix));
          float ndotv = clamp(abs(dot(eye, normal)), 0., 1.);
          float fresnel = pow(1. - ndotv, 4.);
          float elev = rayDir.y + min(.16, .0012 * max(lmPos.y, 0.));
          vec3 zenith = mix(vec3(.07, .20, .38), horizon, .24);
          vec3 skyBand = mix(horizon * 1.04, zenith, smoothstep(-.04, .58, elev));
          vec3 groundCtx = mix(vec3(.055, .072, .090), horizon * .36, smoothstep(-.55, .02, elev));
          float clouds = grain(rayDir.xz * 3.4 + vec2(lmPos.x + lmPos.z, lmPos.y) * vec2(.012, .016));
          vec3 envRef = mix(groundCtx, skyBand * (.84 + .26 * clouds), smoothstep(-.14, .10, elev));
          float sunAlign = max(dot(rayDir, sunDir), 0.);
          float sunMask = smoothstep(-.05, .18, sunDir.y);
          float baseMute = mix(.65, 1., smoothstep(0., 2.5, lmPos.y));
          if (lmKind < 1.5) {
            // Glass: crisp sky reflection + sharp sun glint, masked along mullions/spandrels.
            float glint = (pow(sunAlign, 54.) * .95 + pow(sunAlign, 10.) * .18) * sunMask;
            vec3 glassRef = envRef + sunColor * glint;
            float amt = (.18 + .54 * fresnel) * (1. - .72 * lmGridMask) * baseMute;
            outgoingLight = mix(outgoingLight, glassRef, clamp(amt, 0., .78));
          } else if (lmKind < 2.5) {
            // Metals & gold: conductor-tinted procedural IBL restores authentic metallic gleam without an envMap.
            vec3 f0 = clamp(lmBaseRgb * 1.18, vec3(.22), vec3(1.));
            vec3 condF = f0 + (vec3(1.) - f0) * fresnel;
            float glint = (pow(sunAlign, 22.) * .68 + pow(sunAlign, 6.) * .18) * sunMask;
            float gloss = 1. - clamp(roughnessFactor, .12, .75);
            float mAmt = mix(.34, 1., smoothstep(.22, .78, metalnessFactor));
            vec3 metalIBL = condF * (envRef * (.46 + .34 * gloss) + sunColor * glint * .65) * mAmt;
            outgoingLight += metalIBL * baseMute * mix(.45, 1., smoothstep(-.3, 2., lmPos.y));
          } else {
            // Patinated copper & lead: soft directional metallic sky sheen.
            float glint = pow(sunAlign, 14.) * .32 * sunMask;
            vec3 sheen = mix(vec3(.08), lmBaseRgb, .55) * (envRef * .32 + sunColor * glint);
            outgoingLight += sheen * (.35 + .65 * fresnel) * baseMute;
          }
        }
        #include <opaque_fragment>`);
  };
  return mat;
}

// Lightweight landmark details grouped by material. Origins follow the terrain,
// while the dimensions of the architecture remain in metres.
export function landmarkDetail(site) {
  const group = new THREE.Group();
  const batches = new Map();
  const add = (geo, x, y, z, color, matOpts) => {
    const key = matOpts ? `${color}:${matOpts.r}:${matOpts.m}:${matOpts.wire?1:0}:${matOpts.kind||''}` : String(color);
    if (!batches.has(key)) batches.set(key, { color, matOpts, geos: [] });
    batches.get(key).geos.push((geo.index ? geo.toNonIndexed() : geo).translate(x,y,z));
  };
  const extraSigns = [];
  if (!buildLandmark(site.key, add, extraSigns)) return null;
  for (const {color,matOpts,geos} of batches.values()) {
    const m=new THREE.Mesh(mergeGeometries(geos),landmarkMaterial(color,matOpts));
    geos.forEach(g=>g.dispose());
    m.castShadow=m.receiveShadow=true;
    group.add(m);
  }
  for (const s of extraSigns) group.add(s);
  return group;
}

// Crisp lit exterior architectural signage for Rogers Place (red Rogers ring emblem + ROGERS PLACE lettering).
export function rogersPlaceSigns(originX, originZ) {
  const group = new THREE.Group();
  // Local coordinates inside edm-28755-1: threeX = originX + x, threeY = base + z, threeZ = originZ - y.
  const placements = [
    [85.5, 32.8, 210.7, 36, 5.6, Math.PI],       // North facade (105 Ave / MacEwan LRT)
    [-0.9, 33.2, 145.0, 34, 5.3, -Math.PI / 2],  // West facade (104 St)
    [34.5, 32.8, 83.2, 30, 4.7, -0.42],          // SW plaza facade (104 Ave)
  ];
  for (const [x, z, y, w, h, rotY] of placements) {
    const m = signMesh('ROGERS PLACE', w, h, {
      color: '#da291c', emblem: 'red-ring',
      font: '800 88px "Inter Tight","Segoe UI",system-ui,sans-serif', lit: 0.22,
    });
    if (!m) continue;
    m.position.set(originX + x, z, originZ - y);
    m.rotation.y = rotY;
    group.add(m);
  }
  return group;
}

// Exact-wall crown architectural channel-letter signage mounted directly onto surveyed Edmonton & Calgary 3D municipal meshes.
// Wall centers (cx, cy, cz) and outward normals (nx, ny) are measured directly from data/ab/*.json mesh faces.
const MUNI_CROWN_SIGNS = {
  stantec: {
    text: 'Stantec', emblem: null, color: '#ffffff', lit: 0.42,
    font: '700 116px "Inter Tight","Segoe UI",system-ui,sans-serif', letterSpacing: 3,
    walls: [
      [57.20, 39.01, 236.5, -0.999, 0.042, 24.0, 4.4],  // West (55.1 m wide)
      [81.41, 35.34, 236.5, 0.999, -0.038, 24.0, 4.4],  // East (47.9 m wide)
      [68.30, 11.33, 236.5, -0.002, -1.000, 17.0, 3.6], // South (24.2 m wide)
      [67.88, 64.24, 236.5, 0.227, 0.974, 14.5, 3.2],   // North (19.2 m wide)
    ],
  },
  jw: {
    text: 'JW MARRIOTT', emblem: null, color: '#f3d98b', lit: 0.36,
    font: '700 88px Georgia, "Times New Roman", serif', letterSpacing: 6,
    walls: [
      [31.40, 46.67, 192.2, -0.998, 0.061, 24.0, 3.6],  // West (43.9 m)
      [62.23, 48.57, 192.2, 1.000, -0.025, 20.5, 3.4],  // East (31.8 m)
      [47.74, 66.55, 192.2, 0.138, 0.990, 19.5, 3.2],   // North (29.8 m)
      [43.52, 24.02, 192.2, -0.070, -0.998, 18.5, 3.2], // South (26.5 m)
    ],
  },
  epcor: {
    text: 'EPCOR', emblem: 'epcor', color: '#ffffff', lit: 0.42,
    font: '800 108px "Inter Tight","Segoe UI",system-ui,sans-serif', letterSpacing: 5,
    walls: [
      [36.55, 45.50, 136.8, -0.053, 0.999, 23.0, 4.4],  // North (48.9 m)
      [37.52, 22.95, 136.8, 0.038, -0.999, 23.0, 4.4],  // South (48.7 m)
      [61.20, 35.29, 136.8, 0.999, 0.038, 15.5, 3.3],   // East (22.8 m)
      [12.43, 33.06, 136.8, -0.999, -0.048, 15.5, 3.3], // West (22.1 m)
    ],
  },
  bell: {
    text: 'Bell', emblem: null, color: '#ffffff', backing: 0x0b4c8c, lit: 0.32,
    font: '700 124px Georgia, "Times New Roman", serif', letterSpacing: 2,
    walls: [
      [26.37, 41.25, 124.2, 0.070, 0.998, 13.5, 4.0],   // North (32.0 m)
      [3.44, 28.63, 124.2, -0.999, 0.050, 12.5, 3.8],   // West (25.1 m)
      [40.67, 15.02, 124.2, 0.999, -0.042, 12.5, 3.8],  // East (24.8 m)
      [14.74, 3.59, 124.2, -0.028, -1.000, 12.5, 3.8],  // South (24.6 m)
    ],
  },
  brook: {
    text: 'BROOKFIELD', emblem: null, color: '#ffffff', lit: 0.40,
    font: '700 88px "Inter Tight","Segoe UI",system-ui,sans-serif', letterSpacing: 7,
    walls: [
      [30.35, 42.36, 223.2, 0.005, 1.000, 27.0, 4.2],   // North (60.0 m)
      [31.29, 0.22, 223.2, -0.009, -1.000, 27.0, 4.2],  // South (59.7 m)
      [64.57, 20.50, 223.2, 1.000, -0.003, 17.5, 3.4],  // East (stepped upper width)
      [0.06, 17.73, 223.2, -1.000, 0.004, 17.5, 3.4],   // West
    ],
  },
  telus: {
    text: 'TELUS', emblem: null, color: '#4b286d', lit: 0.26,
    font: '800 108px "Inter Tight","Segoe UI",system-ui,sans-serif', letterSpacing: 6,
    walls: [
      [0.14, 28.86, 222.2, -1.000, 0.005, 10.5, 2.8],   // West (17.5 m)
      [52.04, 12.50, 220.6, 1.000, -0.004, 10.5, 2.8],  // East (centered on upper 17.7 m flat wall)
    ],
  },
};

export function municipalTowerSigns(key, originX, originZ) {
  const cfg = MUNI_CROWN_SIGNS[key];
  if (!cfg) return null;
  const group = new THREE.Group();
  for (const [cx, cy, cz, nx, ny, w, h] of cfg.walls) {
    const m = signMesh(cfg.text, w, h, {
      color: cfg.color, bg: cfg.bg || null, backing: cfg.backing || null, depth: 0.30,
      emblem: cfg.emblem, font: cfg.font, letterSpacing: cfg.letterSpacing || 0, lit: cfg.lit,
    });
    if (!m) continue;
    // Mount 0.24 m proud (or 0.34 m with cabinet) along exact outward normal so channel letters sit flush on the facade.
    const pad = cfg.backing ? 0.34 : 0.24;
    m.position.set(originX + cx + nx * pad, cz, originZ - cy - ny * pad);
    m.rotation.y = Math.atan2(nx, -ny);
    group.add(m);
  }
  return group.children.length ? group : null;
}

// Realistic industrial storage tanks: bright-white shells, wind-girder collars, helical stairs,
// faceted silver-blue geodesic aluminum domes and recessed open-top floating-roof decks.
export function tankFarmDetail(B, hide, isCheecham = false, extraTanks = []) {
  const tanks = [];
  for (let i = 0; i < B.base.length; i++) {
    if (B.type[i] !== 2 || hide?.has(i)) continue;
    const P = B.params.subarray(i * 8, i * 8 + 8);
    const [cx, cz, r] = P, bb = B.base[i];
    const h = isCheecham ? Math.max(B.height[i], 15.8) : B.height[i];
    if (r >= 8) tanks.push({ i, cx, cz, r, h, bb });
  }
  // Append mapped tanks missing from OSM/lidar (e.g. Cheecham pads inside earthen berms) without duplicating.
  for (const et of extraTanks) {
    if (!tanks.some(t => Math.hypot(t.cx - et.cx, t.cz - et.cz) < 25)) tanks.push(et);
  }
  if (!tanks.length) return null;
  const group = new THREE.Group();
  const addBatch = (entries, color, opts = {}) => {
    if (!entries.length) return;
    const geos = entries.map(e => e.g);
    const merged = mergeGeometries(geos);
    const pos = merged.attributes.position;
    const origY = new Float32Array(pos.count);
    const ranges = [];
    let vOff = 0;
    for (const e of entries) {
      const cnt = e.g.attributes.position.count;
      ranges.push([vOff, vOff + cnt, e.bb]);
      vOff += cnt;
      e.g.dispose();
    }
    for (let i = 0; i < pos.count; i++) origY[i] = pos.array[3 * i + 1];
    const m = new THREE.Mesh(merged, new THREE.MeshStandardMaterial({ color, ...opts }));
    m.userData = { origY, ranges };
    m.castShadow = m.receiveShadow = true;
    group.add(m);
  };
  let built = false;
  const applyScale = scale => {
    for (const m of group.children) {
      const { origY, ranges } = m.userData;
      const arr = m.geometry.attributes.position.array;
      for (let r = 0; r < ranges.length; r++) {
        const [start, end, bb] = ranges[r], dy = bb * scale;
        for (let i = start; i < end; i++) arr[3 * i + 1] = origY[i] + dy;
      }
      m.geometry.attributes.position.needsUpdate = true;
      m.geometry.computeBoundingSphere();
    }
  };
  group.userData.build = scale => {
    if (built) { applyScale(scale); return; }
    built = true;
    const sh = [], tr = [], dk = [], dm = [], vn = [];
    const up = new THREE.Vector3(0, 1, 0), tmpQ = new THREE.Quaternion(), tmpM = new THREE.Matrix4();
    const pushE = (arr, g, bb) => arr.push({ g: g.index ? g.toNonIndexed() : g, bb });
    for (const tk of tanks) {
      const { cx, cz, r, h, bb } = tk;
      const hasDome = tk.dome !== undefined ? tk.dome : isCheecham
        ? (cz < -40 || cx > 130 || (cx < -160 && cz > 50) || h >= 17.5)
        : (r >= 22 && h >= 14.5);
      pushE(sh, new THREE.CylinderGeometry(r, r, h, 36, 1, !hasDome).translate(cx, h / 2, cz), bb);
      pushE(tr, new THREE.CylinderGeometry(r + 0.45, r + 0.45, 0.7, 36, 1, true).translate(cx, h - 0.35, cz), bb);
      pushE(tr, new THREE.CylinderGeometry(r + 0.55, r + 0.85, 0.65, 36).translate(cx, 0.32, cz), bb);
      // Continuous helical steel exterior stairway ramp + outer handrail wrapping up the white tank shell.
      const segs = 16, a0 = 0.55, a1 = 1.95;
      for (let s = 0; s < segs; s++) {
        const t0 = s / segs, t1 = (s + 1) / segs;
        const aa = a0 + (a1 - a0) * t0, ab = a0 + (a1 - a0) * t1;
        const p0 = new THREE.Vector3(cx + Math.cos(aa) * (r + 0.65), t0 * (h - 0.6), cz + Math.sin(aa) * (r + 0.65));
        const p1 = new THREE.Vector3(cx + Math.cos(ab) * (r + 0.65), t1 * (h - 0.6), cz + Math.sin(ab) * (r + 0.65));
        const v = p1.clone().sub(p0), len = v.length();
        const ramp = new THREE.BoxGeometry(0.95, len + 0.25, 0.35);
        tmpQ.setFromUnitVectors(up, v.normalize());
        tmpM.makeRotationFromQuaternion(tmpQ);
        ramp.applyMatrix4(tmpM);
        const mid = p0.add(p1).multiplyScalar(0.5);
        pushE(tr, ramp.translate(mid.x, mid.y, mid.z), bb);
      }
      if (hasDome) {
        const domeH = Math.max(5.5, Math.min(16, r * 0.42));
        const d = new THREE.SphereGeometry(r * 1.015, 22, 6, 0, Math.PI * 2, 0, Math.PI * 0.44);
        d.scale(1, domeH / (r * 1.015 * Math.cos(Math.PI * 0.06)), 1);
        d.translate(cx, h - domeH * 0.22, cz);
        pushE(dm, d, bb);
        for (let v = 0; v < 4; v++) {
          const va = v * Math.PI / 2 + 0.4, vr = r * 0.45;
          pushE(vn, new THREE.BoxGeometry(r * 0.08, 0.9, r * 0.08).rotateY(va).translate(cx + Math.cos(va) * vr, h + domeH * 0.62, cz + Math.sin(va) * vr), bb);
        }
      } else {
        pushE(dk, new THREE.CylinderGeometry(r - 0.35, r - 0.35, 0.5, 36).translate(cx, h - 2.2, cz), bb);
      }
    }
    addBatch(sh, 0xf2f4f5, { roughness: 0.50, metalness: 0.08, side: THREE.DoubleSide });
    addBatch(tr, 0x565e65, { roughness: 0.48, metalness: 0.42, side: THREE.DoubleSide });
    addBatch(dk, 0x52453a, { roughness: 0.86, metalness: 0.12 });
    addBatch(dm, 0xa3c2d9, { roughness: 0.20, metalness: 0.72, flatShading: true });
    addBatch(vn, 0x262d34, { roughness: 0.55, metalness: 0.25 });
    group.position.y = 0;
    applyScale(scale);
  };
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
