// Shadow offset follows the world size of one texel.
const sky = {
  low:  {angle:20, sun:0xffd7a3, intensity:2.85, sky:0xc2defa, ground:0x76797d, fill:.78, haze:0xd6e3ec},
  high: {angle:64, sun:0xfffcf4, intensity:3.00, sky:0xcfe7ff, ground:0x7d7a72, fill:.88, haze:0xc3dcf0},
  warm: {angle:27, sun:0xffd29d, intensity:2.95, sky:0xbcd8f8, ground:0x8f7763, fill:.80, haze:0xe8d9c8}
};
export function daylight(preset, span, resolution) {
  if(!sky[preset]) return {angle:38,sun:0xfff6ea,intensity:3.9,sky:0xfbf8ef,ground:0xa39d8d,
    fill:1.55, bias:-.0003, normalBias:1.5};
  return {...sky[preset],bias:-.54/resolution,normalBias:Math.max(.06,Math.min(1.5,1.35*span/resolution))};
}
// Exponential haze density scaled to site span: crisp on close urban blocks, deeper aerial perspective on wide valleys/mountains.
export function fogDensity(span, wide = false) {
  return (wide ? .34 : .24) / Math.max(span || 0, 900);
}
// Biome-aware HSL tint [h, s, l] for natural trees by latitude and elevation (metres).
export function treeTint(conifer, v, height = 10, lat = 50, elev = 200) {
  const cold = Math.min(1, Math.max(0, (Math.abs(lat) - 38) / 24 + Math.max(0, elev - 600) / 1800));
  const mature = Math.min(1, Math.max(0, (height - 4) / 22));
  if (conifer) {
    return [0.335 + cold * 0.055 + v * 0.035, 0.34 - cold * 0.04 + v * 0.10, 0.24 - cold * 0.03 - mature * 0.02 + v * 0.07];
  }
  return [0.232 + cold * 0.042 + v * 0.048, 0.41 - cold * 0.06 + v * 0.09, 0.32 + cold * 0.02 + mature * 0.02 + v * 0.08];
}
