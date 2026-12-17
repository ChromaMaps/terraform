export const exg = c => (2 * c[1] - c[0] - c[2]) / (c[0] + c[1] + c[2] + 1);
const s2l = v => Math.pow(v / 255, 2.2);
export function roofColourOf(B, b, imgAt) {
  const t = B.type[b], P = B.params.subarray(b * 8, b * 8 + 8), s0 = B.starts[b], s1 = B.starts[b + 1], pts = [];
  let cx, cz;
  if (t >= 1 && t <= 4) { cx = P[0]; cz = P[1]; }
  else { cx = 0; cz = 0; for (let i = s0; i < s1; i++) { cx += B.pts[2 * i]; cz += B.pts[2 * i + 1]; } cx /= Math.max(1, s1 - s0); cz /= Math.max(1, s1 - s0); }
  pts.push([cx, cz]);
  const stepI = Math.max(1, Math.floor((s1 - s0) / 10));
  for (let i = s0; i < s1; i += stepI) { const x = B.pts[2 * i], z = B.pts[2 * i + 1]; pts.push([cx + (x - cx) * 0.4, cz + (z - cz) * 0.4], [cx + (x - cx) * 0.7, cz + (z - cz) * 0.7]); }
  const cs = pts.map(([x, z]) => imgAt(x, z)).filter(c => c && !(exg(c) > 0.06));   // skip tree crowns over the roof
  if (cs.length < 2) return null;
  const med = k => { const v = cs.map(c => c[k]).sort((a, b) => a - b); return v[v.length >> 1]; };
  let r = med(0), gg = med(1), bl = med(2);
  const m = (r + gg + bl) / 3; r = m + (r - m) * 0.85; gg = m + (gg - m) * 0.85; bl = m + (bl - m) * 0.85;   // a little less saturated
  const lift = v => Math.min(255, v * 1.12 + 8);                     // imagery is darker than the lit model
  return [s2l(lift(r)), s2l(lift(gg)), s2l(lift(bl))];
}
