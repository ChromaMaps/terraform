// Material for the contour sheets: the chosen look on top, pale card on the cut edges, and soft contact shade where a
// sheet sits under or beside a higher one. The shade is worked out from the contours themselves (a small texture of the
// smoothed ground plus the present height of every sheet), so it is right at every moment of the motion.
export const MAX_SHEETS = 40;

// field: { h, sx, sy, cellX, cellY }. Texture: slope east, slope south, height in contour steps above `first`.
export function sheetUniforms(THREE, { field, first, interval }) {
  const { h, sx, sy, cellX, cellY } = field, half = THREE.DataUtils.toHalfFloat, d = new Uint16Array(sx * sy * 4);
  for (let j = 0; j < sy; j++) for (let i = 0; i < sx; i++) {
    const k = j * sx + i, c = h[k] === h[k] ? h[k] : first;
    const at = (a, b) => { const v = h[Math.max(0, Math.min(sy - 1, b)) * sx + Math.max(0, Math.min(sx - 1, a))]; return v === v ? v : c; };
    d[4 * k] = half((at(i + 1, j) - at(i - 1, j)) / (2 * cellX)); d[4 * k + 1] = half((at(i, j + 1) - at(i, j - 1)) / (2 * cellY));
    d[4 * k + 2] = half(h[k] === h[k] ? (c - first) / interval : -1); d[4 * k + 3] = half(1);
  }
  const tex = new THREE.DataTexture(d, sx, sy, THREE.RGBAFormat, THREE.HalfFloatType);
  tex.minFilter = tex.magFilter = THREE.LinearFilter; tex.needsUpdate = true;
  const W = (sx - 1) * cellX, D = (sy - 1) * cellY;
  return { tField: { value: tex }, uSize: { value: new THREE.Vector4(W, D, sx, sy) }, uTops: { value: new Float32Array(MAX_SHEETS) },
    uCount: { value: 1 }, uApart: { value: 0 }, uEx: { value: 1 }, uReach: { value: Math.max(W, D) * 0.05 } };
}

// printed: `map` is a picture of the ground as the present look draws it, light included, so the tops show it as it is and
// only the shade of the sheets above falls on it. Without it the tops are plain lit card, as on the landing page.
export function sheetMaterial(THREE, uniforms, index, { printed = false } = {}) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0, side: THREE.DoubleSide, transparent: true });
  m.customProgramCacheKey = () => printed ? 'printed-sheet' : 'contour-sheet';
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, uniforms, { uIndex: { value: index } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSheet; varying float vTop; varying float vWorldY;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSheet = position; vTop = normal.y; vWorldY = (modelMatrix * vec4(position, 1.0)).y;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vSheet; varying float vTop; varying float vWorldY;
uniform sampler2D tField; uniform vec4 uSize; uniform float uTops[${MAX_SHEETS}]; uniform float uCount, uApart, uEx, uReach, uIndex;
vec4 fieldTex(vec2 p) { return texture2D(tField, ((p / uSize.xy + 0.5) * (uSize.zw - 1.0) + 0.5) / uSize.zw); }
float contactShade(vec2 p, float y) {
  float occ = 0.0, turn = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 0.8;
  for (int i = 0; i < 14; i++) {
    float f = (float(i) + 0.5) / 14.0, a = float(i) * 2.39996 + turn, r = uReach * (0.04 + f * f);
    vec2 q = p + vec2(cos(a), sin(a)) * r;
    if (abs(q.x) > uSize.x * 0.5 || abs(q.y) > uSize.y * 0.5) continue;
    float hq = fieldTex(q).z; if (hq < 0.0) continue;
    float up = uTops[int(clamp(floor(hq), 0.0, uCount - 1.0))] - y;
    occ += max(0.0, up) / (max(0.0, up) + r);
  }
  return 1.0 - 0.62 * occ / 14.0;
}`)
      .replace('#include <map_fragment>', '#include <map_fragment>\nif (vTop < 0.5) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.95, 0.93, 0.89), 0.8);')
      // Flat on the plan the sheets carry the terrain's own relief shading, so nothing shows as they take over; apart they turn to plain card.
      .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
if (vTop > 0.5) { vec4 fl = fieldTex(vSheet.xz); vec3 nw = normalize(mix(normalize(vec3(-fl.x * uEx, 1.0, -fl.y * uEx)), vec3(0.0, 1.0, 0.0), 0.8 * uApart)); normal = normalize((viewMatrix * vec4(nw, 0.0)).xyz); nonPerturbedNormal = normal; }`)
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>
if (uApart > 0.001) { float sh = mix(1.0, contactShade(vSheet.xz, vWorldY), uApart); reflectedLight.indirectDiffuse *= sh * mix(1.0, sh, 0.5); reflectedLight.directDiffuse *= mix(1.0, sh, 0.45); }`);
    if (printed) s.fragmentShader = s.fragmentShader
      .replace('#include <map_fragment>', '#include <map_fragment>\nvec3 ground = diffuseColor.rgb; float under = 1.0;')
      .replace('vec3(0.95, 0.93, 0.89), 0.8)', 'vec3(0.86, 0.84, 0.79), 0.72)')
      .replace('vec3 nw = normalize(mix(normalize(vec3(-fl.x * uEx, 1.0, -fl.y * uEx)), vec3(0.0, 1.0, 0.0), 0.8 * uApart));', 'vec3 nw = vec3(0.0, 1.0, 0.0);')
      .replace('float sh = mix(1.0, contactShade(vSheet.xz, vWorldY), uApart);', 'float sh = mix(1.0, contactShade(vSheet.xz, vWorldY), uApart); under = sh;')
      .replace('#include <opaque_fragment>', `if (vTop > 0.5) {
  float lit = 1.0;
#if NUM_DIR_LIGHTS > 0
  float full = directionalLights[0].color.r * max(dot(normal, directionalLights[0].direction), 0.05) * RECIPROCAL_PI * max(diffuseColor.r, 0.01) * mix(1.0, under, 0.45);
  lit = clamp(reflectedLight.directDiffuse.r / full, 0.0, 1.0);
#endif
  outgoingLight = ground * mix(1.0, mix(0.62, 1.0, lit) * mix(1.0, under, 0.7), uApart) + totalEmissiveRadiance;
}
#include <opaque_fragment>`);
  };
  return m;
}
