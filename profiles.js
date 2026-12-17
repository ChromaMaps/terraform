// Illustrative metres above ground at evenly spaced fractions of a way.
// These are artistic choices, not surveyed heights or conversions of OSM layers.
// Adjacent way endpoints use the same heights. Tunnels and unknown branches stay open.
const sketches = {
  648952456:[6,9,14,25,39,43,19,10,17],
  310628268:[17,24,19,13,25,32,12,9,14],
  648952460:[14,8,16,21,13,9,6],
  691092912:[6,9,19,32,44,25,13],
  702353874:[13,16,22,15,7],
  1289790636:[7,14,20],
  1289790635:[20,9,13],
  547224797:[13,18,10,23,14],
  1289790633:[14,12],
  1289790634:[12,17,10,16],
  648952447:[16,10,8],
  1289790632:[8,6],
  691092725:[6,10,6],
  1289790631:[6,5],
  648952448:[5,6],
  547224799:[6,5],
  691092914:[5,5],
  702352543:[4,7,13,7],
  702352540:[7,10,5],
  702352544:[5,9,7,4,6],
  702352541:[6,5,4]
};
export function profile(way) {
  if(way.tunnel) return;
  // Explicit checked anchors are [fraction of horizontal length, metres AGL].
  const refs=way.anchors;
  if(typeof way.anchorSource==='string' && way.anchorSource.trim() && Array.isArray(refs) && refs.length>=2 &&
    refs.every(a=>Array.isArray(a) && a.length===2) &&
    refs.every(([u,h],i)=>Number.isFinite(u)&&u>=0&&u<=1&&Number.isFinite(h)&&h>0&&h<250&&(!i||refs[i-1][0]<u))) return refs;
  if(refs!=null) return;
  const values=sketches[way.id];
  return values?.map((h,i)=>[i/(values.length-1),h]);
}
export function rise(anchors,t) {
  if(t<anchors[0][0] || t>anchors.at(-1)[0]) return null;
  const i=anchors.findIndex(([u])=>u>=t);
  if(i===0) return anchors[0][1];
  const [a,h]=anchors[i-1],[b,k]=anchors[i];
  return h+(k-h)*(.5-.5*Math.cos(Math.PI*(t-a)/(b-a)));
}
