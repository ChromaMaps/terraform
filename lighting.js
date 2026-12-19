// Shadow offset follows the world size of one texel.
const sky = {
  low:  {angle:20, sun:0xffd7a3, intensity:2.85, sky:0xc2defa, ground:0x76797d, fill:.78, haze:0xd6e3ec},
  high: {angle:64, sun:0xfffcf4, intensity:3.00, sky:0xcfe7ff, ground:0x7d7a72, fill:.88, haze:0xc3dcf0},
  warm: {angle:27, sun:0xffd29d, intensity:2.95, sky:0xbcd8f8, ground:0x8f7763, fill:.80, haze:0xe8d9c8}
};
export function daylight(preset, span, resolution) {
  if(!sky[preset]) return {angle:38,sun:0xfff6ea,intensity:2.6,sky:0xeef3f6,ground:0x5f6b72,
    fill:.75, bias:-.0003, normalBias:1.5};
  return {...sky[preset],bias:-.54/resolution,normalBias:Math.max(.06,Math.min(1.5,1.35*span/resolution))};
}
