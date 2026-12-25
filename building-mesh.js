import * as THREE from 'three';
import { packModel } from './landmark-packs.js?v=5.16.0';

// Buildings: footprints extruded (flat roofs), gable roofs from lidar, tanks as cylinders, lidar-found structures as boxes.
// Each vertex keeps its building's base (scaled with the terrain) and its own height above it (true metres).
// A building part: walls from its base height (minH) to the eaves, then its roof (flat, pyramid, cone or spire, dome,
// onion, gabled). Heights are offsets above the building's ground, so they follow the vertical exaggeration like the rest.
function partMesh(B, b, bb, quad, tri, pos, base, top, idx) {
  const P = B.params.subarray(b * 8, b * 8 + 8), [cx, cz, minH, roofH, shape, , , topH] = P, s0 = B.starts[b], s1 = B.starts[b + 1], n = s1 - s0; if (n < 3) return;
  const eave = topH - roofH, ring = []; for (let i = s0; i < s1; i++) ring.push([B.pts[2 * i], B.pts[2 * i + 1]]);
  let A2 = 0; for (let i = 0; i < n; i++) { const [x0, z0] = ring[i], [x1, z1] = ring[(i + 1) % n]; A2 += x0 * z1 - x1 * z0; }
  if (A2 < 0) ring.reverse();                                       // one winding for all
  const cap = (pts, y, down) => { const r0 = pos.length / 3, c2 = pts.map(([x, z]) => new THREE.Vector2(x, z));
    for (const [x, z] of pts) { pos.push(x, 0, z); base.push(bb); top.push(y); }
    for (const tt of THREE.ShapeUtils.triangulateShape(c2, [])) down ? idx.push(r0 + tt[0], r0 + tt[2], r0 + tt[1]) : idx.push(r0 + tt[0], r0 + tt[1], r0 + tt[2]); };
  const P2 = B.params2?.subarray(b * 4, b * 4 + 4);
  if ((shape === 5 || shape === 7) && P2 && roofH > 0) {                             // gabled part: ridge along the long axis of its outline
    const [ux, uz, hl, hw] = P2, at = (u, v, y) => [cx + u * ux - v * uz, cz + u * uz + v * ux, y];
    const A = at(-hl, -hw, minH), Bv = at(hl, -hw, minH), C = at(hl, hw, minH), Dv = at(-hl, hw, minH);
    const Ae = at(-hl, -hw, eave), Be = at(hl, -hw, eave), Ce = at(hl, hw, eave), De = at(-hl, hw, eave), ridge = shape === 7 ? Math.max(0, hl - hw) : hl, R0 = at(-ridge, 0, topH), R1 = at(ridge, 0, topH);
    quad(A, Bv, Be, Ae, bb); quad(C, Dv, De, Ce, bb); quad(Bv, C, Ce, Be, bb); quad(Dv, A, Ae, De, bb);
    tri(Be, Ce, R1, bb); tri(De, Ae, R0, bb); quad(Ae, Be, R1, R0, bb); quad(Ce, De, R0, R1, bb);
    if (minH > 0.5) cap([[A[0], A[1]], [Bv[0], Bv[1]], [C[0], C[1]], [Dv[0], Dv[1]]], minH, true);
    return;
  }
  const wallTop = shape === 0 || shape === 6 || !(roofH > 0) ? topH : eave;
  for (let i = 0; i < n; i++) { const a = ring[i], c = ring[(i + 1) % n]; quad([a[0], a[1], minH], [c[0], c[1], minH], [c[0], c[1], wallTop], [a[0], a[1], wallTop], bb); }
  if (minH > 0.5) cap(ring, minH, true);                           // underside of a raised part
  if (wallTop === topH) { cap(ring, topH); return; }
  if (shape === 1 || shape === 4 || shape === 5) {                  // pyramid, cone, spire (and gabled parts that are not boxes)
    for (let i = 0; i < n; i++) tri([...ring[i], wallTop], [...ring[(i + 1) % n], wallTop], [cx, cz, topH], bb);
    return;
  }
  // dome and onion: rings drawn in toward the centre as they rise
  const prof = shape === 3 ? [[1, 0], [1.12, 0.18], [1.18, 0.35], [1.05, 0.55], [0.72, 0.74], [0.35, 0.9], [0.12, 0.97]]
    : [0.2, 0.4, 0.6, 0.75, 0.88, 0.96].map((f, i) => [Math.cos(f * Math.PI / 2), Math.sin(f * Math.PI / 2)]);
  let prev = ring.map(([x, z]) => [x, z, wallTop]);
  for (const [sc, fy] of prof.slice(shape === 3 ? 1 : 0)) {
    const cur = ring.map(([x, z]) => [cx + (x - cx) * sc, cz + (z - cz) * sc, wallTop + roofH * fy]);
    for (let i = 0; i < n; i++) quad(prev[i], prev[(i + 1) % n], cur[(i + 1) % n], cur[i], bb);
    prev = cur;
  }
  for (let i = 0; i < n; i++) tri(prev[i], prev[(i + 1) % n], [cx, cz, topH], bb);
}

export const REALISTIC_LANDMARKS = new Set([
  'glass', 'commonwealth', 'saddledome', 'rogers_to', 'bc_place', 'canada_place', 'olympic_mtl',
  'biosphere', 'oslo_opera', 'atomium', 'sky_tower_ak', 'cologne_dom', 'louvre_pyramid',
  'arc_triomphe', 'notre_dame', 'grossmunster', 'hanover_rathaus', 'parliament_ott', 'frontenac',
  'space_needle', 'transamerica', 'sydney_opera', 'tokyo_tower', 'tokyo_skytree', 'big_ben',
  'statue_liberty',
  'giza', 'chichen_itza', 'colosseum', 'pantheon', 'parthenon', 'taj_mahal', 'pont_du_gard', 'angkor_wat',
  'teotihuacan', 'tikal', 'borobudur', 'prambanan', 'ziggurat_ur', 'machu_picchu',
  'roman_forum', 'epidaurus', 'pompeii', 'segovia_aqueduct', 'pula_arena', 'ephesus',
  'neuschwanstein', 'himeji_castle', 'osaka_castle', 'mont_saint_michel', 'tower_of_london', 'castel_sant_angelo', 'naarden',
  'edinburgh_castle', 'alhambra', 'chambord', 'windsor_castle', 'carcassonne', 'palmanova', 'prague_castle',
]);

export function buildingGeometry(B,hidden,structures,realistic) {
// Triangulate each part and retain picking IDs.
  const pos = [], base = [], top = [], idx = [], who = [];
  let cur = 0;
  const quad = (a, b, c, d, bb) => { const q = pos.length / 3; for (const v of [a, b, c, d]) { pos.push(v[0], 0, v[1]); base.push(bb); top.push(v[2]); who.push(cur); } idx.push(q, q + 1, q + 2, q, q + 2, q + 3); };
  const tri = (a, b, c, bb) => { const q = pos.length / 3; for (const v of [a, b, c]) { pos.push(v[0], 0, v[1]); base.push(bb); top.push(v[2]); who.push(cur); } idx.push(q, q + 1, q + 2); };
  for (let b = 0; b < B.base.length; b++) {
    if (hidden?.has(b)) continue;
    const key=B.landmark?.[b];
    if ((key==='cn' || key==='calgary' || key==='eiffel') && structures?.some(st=>st.profile===key)) continue;
    if (realistic && key && (REALISTIC_LANDMARKS.has(key) || packModel(key))) continue;
    cur = b;
    const t = B.type[b], P = B.params.subarray(b * 8, b * 8 + 8), bb = B.base[b], h = B.height[b];
    if(t===5) {
      const mesh=B.meshes[b],{x,z}=mesh;
      const roof=realistic && mesh.roof;
      const solids=roof ? (roof.replace?[roof]:[mesh,roof]) : [mesh];
      // Share adjacent coplanar corners within a solid only. A crease,
      // reversed face or separate roof still gets its own flat normals.
      // Smooth landmark roofs share vertices across gentle curves (< ~44°)
      // while keeping hard creases at parapets and bridge soffits.
      for(const {p,f,smooth} of solids) {
        const last=smooth ? null : new Int32Array(p.length/3).fill(-1);
        const planes=smooth ? null : new Float64Array(p.length);
        const groups=smooth ? Array.from({length:p.length/3},()=>[]) : null;
        for(let t=0;t<f.length;t+=3) {
          const a=f[t]*3,second=f[t+1]*3,c=f[t+2]*3;
          const ux=p[second]-p[a],uy=p[second+1]-p[a+1],uz=p[second+2]-p[a+2];
          const vx=p[c]-p[a],vy=p[c+1]-p[a+1],vz=p[c+2]-p[a+2];
          const nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx;
          const scale=(smooth ? Math.hypot(nx,ny,nz) : Math.max(Math.abs(nx),Math.abs(ny),Math.abs(nz))) || 1;
          const dx=nx/scale,dy=ny/scale,dz=nz/scale;
          for(let q=t;q<t+3;q++) {
            const i=f[q],k=i*3;
            let v;
            if(smooth) {
              const found=groups[i].find(g=>g[1]*dx+g[2]*dy+g[3]*dz>.72);
              if(found) v=found[0];
              else {
                v=who.length;
                groups[i].push([v,dx,dy,dz]);
                pos.push(x+p[k]/100,0,z-p[k+1]/100);
                base.push(bb); top.push(p[k+2]/100); who.push(b);
              }
            } else {
              if(last[i]<0 || planes[k]!==dx || planes[k+1]!==dy || planes[k+2]!==dz) {
                planes[k]=dx; planes[k+1]=dy; planes[k+2]=dz;
                last[i]=who.length;
                pos.push(x+p[k]/100,0,z-p[k+1]/100);
                base.push(bb); top.push(p[k+2]/100); who.push(b);
              }
              v=last[i];
            }
            idx.push(v);
          }
        }
      }
      continue;
    }
    if (t === 2) {                                                // tank: cylinder with a shallow cone roof
      const [cx, cz, r] = P, n = 40;
      if (realistic && r >= 8) continue;                          // Realistic view renders tankFarmDetail shells & domes
      for (let i = 0; i < n; i++) {
        const a0 = i / n * Math.PI * 2, a1 = (i + 1) / n * Math.PI * 2;
        const p0 = [cx + r * Math.cos(a0), cz + r * Math.sin(a0)], p1 = [cx + r * Math.cos(a1), cz + r * Math.sin(a1)];
        quad([...p0, 0], [...p1, 0], [...p1, h], [...p0, h], bb);
        tri([...p0, h], [...p1, h], [cx, cz, h + Math.min(2.5, r * 0.08)], bb);
      }
      continue;
    }
    if (t === 1) {                                                // gable: ridge along the long axis
      const [cx, cz, ux, uz, hl, hw, eave, ridge] = P;
      const at = (u, v, y) => [cx + u * ux - v * uz, cz + u * uz + v * ux, y];
      const A = at(-hl, -hw, 0), Bv = at(hl, -hw, 0), C = at(hl, hw, 0), Dv = at(-hl, hw, 0);
      const Ae = at(-hl, -hw, eave), Be = at(hl, -hw, eave), Ce = at(hl, hw, eave), De = at(-hl, hw, eave);
      const R0 = at(-hl, 0, ridge), R1 = at(hl, 0, ridge);
      quad(A, Bv, Be, Ae, bb); quad(C, Dv, De, Ce, bb);             // long walls
      quad(Bv, C, Ce, Be, bb); quad(Dv, A, Ae, De, bb);             // end walls up to the eaves
      tri(Be, Ce, R1, bb); tri(De, Ae, R0, bb);                     // gable ends
      quad(Ae, Be, R1, R0, bb); quad(Ce, De, R0, R1, bb);           // roof planes
      continue;
    }
    if (t === 4) {
      // Cap vertices are added directly, so fill ownership for the entire part.
      const start=pos.length/3;
      partMesh(B, b, bb, quad, tri, pos, base, top, idx);
      who.length=pos.length/3; who.fill(b,start);
      continue;
    }   // building part with its own roof
    const s0 = B.starts[b], s1 = B.starts[b + 1], n = s1 - s0; if (n < 3) continue;   // flat footprint or lidar box
    const contour = []; for (let i = s0; i < s1; i++) contour.push(new THREE.Vector2(B.pts[2 * i], B.pts[2 * i + 1]));
    for (let i = 0; i < n; i++) { const a2 = contour[i], c2 = contour[(i + 1) % n]; quad([a2.x, a2.y, 0], [c2.x, c2.y, 0], [c2.x, c2.y, h], [a2.x, a2.y, h], bb); }
    const r0 = pos.length / 3;
    for (const p2 of contour) { pos.push(p2.x, 0, p2.y); base.push(bb); top.push(h); who.push(b); }
    for (const tt of THREE.ShapeUtils.triangulateShape(contour, [])) idx.push(r0 + tt[0], r0 + tt[1], r0 + tt[2]);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  const Index=who.length>65535 ? Uint32Array : Uint16Array;
  geo.setIndex(new THREE.BufferAttribute(new Index(idx),1));

  geo.setAttribute('rcol', new THREE.BufferAttribute(new Uint16Array(pos.length).fill(65535), 3, true));
  // One byte per vertex. Keep finishes stable during movement and layer changes.
  const finish=new Uint8Array(who.length);
  const bCount=B.base.length, tones=new Uint8Array(bCount);
  for (let b=0; b<bCount; b++) {
    const info=B.info?.[b], name=info?.name || info?.address;
    let hash=0;
    if (name) {
      const id=String(name);
      for (let j=0; j<id.length; j++) hash=Math.imul(hash^id.charCodeAt(j),16777619);
    } else {
      const s=2*B.starts[b];
      const id=Math.round(B.pts[s])+','+Math.round(B.pts[s+1]);
      for (let j=0; j<id.length; j++) hash=Math.imul(hash^id.charCodeAt(j),16777619);
    }
    tones[b]=(hash^(hash>>>8))&255;
  }
  const details = new Float32Array(3*who.length);
  for (let i=0; i<who.length; i++) {
    finish[i]=tones[who[i]];
    details[3*i]=top[i];
    details[3*i+1]=B.type[who[i]]===2 ? 9 : B.styles?.[who[i]] || 0;
    details[3*i+2]=B.info?.[who[i]]?.storey || 0;
  }
  geo.setAttribute('finishTone',new THREE.BufferAttribute(finish,1,true));
  geo.setAttribute('details',new THREE.BufferAttribute(details,3));
  return {geo,base:new Float32Array(base),top:new Float32Array(top),who:B.base.length<=65536?new Uint16Array(who):new Uint32Array(who)};
}
