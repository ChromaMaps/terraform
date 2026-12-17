// Shadow offset follows the world size of one texel.
const sky = {
  low:  {angle:22, sun:0xffdbab, intensity:2.45, sky:0xd3e6ff, ground:0x969184, fill:1.05, haze:0xd7e2e9},
  high: {angle:67, sun:0xfffaf0, intensity:2.65, sky:0xdeefff, ground:0x928b80, fill:1.14, haze:0xc0d9ee},
  warm: {angle:31, sun:0xffdfbc, intensity:2.5, sky:0xd2e5ff, ground:0xa58c78, fill:1.08, haze:0xe6ddd2}
};
export function daylight(preset, span, resolution) {
  if(!sky[preset]) return {angle:38,sun:0xfff6ea,intensity:2.6,sky:0xeef3f6,ground:0x5f6b72,
    fill:.75, bias:-.0003, normalBias:1.5};
  return {...sky[preset],bias:-.54/resolution,normalBias:Math.max(.06,Math.min(1.5,1.45*span/resolution))};
}
