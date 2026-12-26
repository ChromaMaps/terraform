// Two small additions to the terrain materials: contour lines drawn on the ground, and Hillshade lit on the graphics
// card, so turning its light costs nothing. Both read values the terrain mesh already has, plus one height per vertex
// (`cline`, metres above the lowest ground) taken from the same smoothed ground as the pulled-apart contour sheets.
import * as THREE from 'three';

export const lineUniforms = { uIv: { value: 5 }, uBase: { value: 0 }, uLines: { value: 0 }, uPx: { value: 1 }, uInk: { value: new THREE.Color(0x5d4a38) } };

// Lines keep the same width on screen. They fade where they would run together, and every fifth one is stronger.
export function withContourLines(material, { strength = 1, key } = {}) {
  const before = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    before?.call(material, shader, renderer);
    Object.assign(shader.uniforms, lineUniforms, { uStrength: { value: strength } });
    shader.vertexShader = 'attribute float cline; varying float vCline;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvCline = cline;');
    shader.fragmentShader = `varying float vCline; uniform float uIv, uBase, uLines, uPx, uStrength; uniform vec3 uInk;
float contourAt(float f, float width) { float w = fwidth(f); if (w < 1e-7) return 0.0; return (1.0 - smoothstep(width - 0.5, width + 0.5, abs(fract(f - 0.5) - 0.5) / w)) * (1.0 - smoothstep(0.22, 0.55, w)); }
` + shader.fragmentShader.replace('#include <opaque_fragment>', `if (uLines > 0.0) {
  float f = (vCline + uBase) / uIv;
  outgoingLight = mix(outgoingLight, uInk, uLines * uStrength * max(0.5 * contourAt(f, 0.55 * uPx), 0.85 * contourAt(f / 5.0, 0.95 * uPx)));
}
#include <opaque_fragment>`);
  };
  material.customProgramCacheKey = () => `lines-${key}`;
  return material;
}

// Hillshade: the same sums and tint as the raster in terrain-mesh.js and app.js, with the map layers laid over it.
// `map` holds only the layers, clear elsewhere, in display colours with their opacity multiplied in.
export const shadeUniforms = { uSun: { value: [0, 1, 2, 3].map(() => new THREE.Vector3(-0.5, 0.7071, -0.5)) }, uSuns: { value: 1 }, uRelief: { value: 1 } };
export function setShade(az, alt, many) {
  const a = alt * Math.PI / 180;
  (many ? [-90, -45, 0, 45] : [0, 0, 0, 0]).forEach((turn, i) => { const d = (az + turn) * Math.PI / 180; shadeUniforms.uSun.value[i].set(Math.sin(d) * Math.cos(a), Math.sin(a), -Math.cos(d) * Math.cos(a)); });
  shadeUniforms.uSuns.value = many ? 4 : 1;
}
export function hillshadeMaterial() {
  const m = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
  m.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, shadeUniforms);
    shader.vertexShader = 'varying vec3 vGround; varying float vUp;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvGround = vec3(normal.x * 2.2, normal.y, normal.z * 2.2); vUp = position.y;');
    shader.fragmentShader = 'varying vec3 vGround; varying float vUp; uniform vec3 uSun[4]; uniform int uSuns; uniform float uRelief;\n' + shader.fragmentShader.replace('#include <map_fragment>', `
vec3 gn = normalize(vGround); float lit = 0.0;
for (int i = 0; i < 4; i++) if (i < uSuns) lit += max(0.0, dot(gn, uSun[i]));
lit /= float(uSuns);
float up = clamp(vUp / uRelief, 0.0, 1.0);
vec3 shade = (18.0 + 224.0 * pow(lit, 1.45)) / 255.0 * vec3(0.86 + 0.14 * up, 0.92 + 0.06 * up, 1.0 - 0.12 * up);
#ifdef USE_MAP
  vec4 over = texture2D(map, vMapUv); shade = shade * (1.0 - over.a) + over.rgb;
#endif
diffuseColor.rgb = sRGBTransferEOTF(vec4(shade, 1.0)).rgb;`);
  };
  return m;
}
