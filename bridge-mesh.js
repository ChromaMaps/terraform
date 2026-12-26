import * as THREE from 'three';
import {V3} from './landmark-mesh.js?v=5.21.0';
import {walterdale,lrtDetails,goldenFrame} from './structures.js?v=5.21.0';
import {skywalk,deckHeights,bridgeOffsets,pierObstacles,deckApproaches} from './infrastructure.js?v=5.21.0';
import * as TC from './terrain-core.js?v=5.21.0';

// ---------- bridges: decks and piers for OpenStreetMap road and rail bridges ----------
// Lidar ground models remove bridges, so roads would dip into the river. Pieces cut at tile edges are joined first.
// Deck height: the lidar surface where it shows the deck (raised 1.5–60 m, median-filtered and smoothed), otherwise
// a straight line between the ground at the two ends; estimated approaches meet mapped surface routes.
// Built inside the terrain group, so it follows the vertical exaggeration.
const bridgeMat = new THREE.MeshStandardMaterial({ color: 0xc9ced1, roughness: 0.8 }), railBridgeMat = new THREE.MeshStandardMaterial({ color: 0x8c949a, roughness: 0.7, metalness: 0.2, side:THREE.DoubleSide });
const skyGlassMat=new THREE.MeshStandardMaterial({color:0x588796,roughness:.2,transparent:true,opacity:.74,side:THREE.DoubleSide});
export function makeBridges(M,group,groundAt,report) {
  const L = M.ctx?.lines; if (!L?.lb) return;
  const g = M.g, segs = [];
  M.transit=lrtDetails(M.ctx.buildings?.transit,groundAt);
  if(M.transit) {
    group.add(M.transit);
    report('<br>Edmonton LRT · mapped platforms and tracks · estimated overhead wires');
  }
  const project=(lon,lat)=>{
    const [e,n]=TC.toUTM(g.zone,lon,lat);
    return V3(e-g.x0-g.nx*g.cell/2,0,g.y0-g.ny*g.cell/2-n);
  };
  const ends=g.zone===12 && Math.abs(g.frame.lon+113.5017)<.05 && Math.abs(g.frame.lat-53.5284)<.04
    ? [[-113.5022812,53.5272642],[-113.5011394,53.5295048]].map(p=>{const a=project(...p);return [a.x,a.z];}) : null;
  const golden=goldenFrame(g,project,groundAt);
  if(golden?.obj.children.length) {
    M.suspension=golden.obj; group.add(M.suspension);
    report('<br>Golden Gate Bridge · estimated deck profile, towers and cables');
  }
  for (let i = 0; i < L.lk.length; i++) if (L.lb[i] === 1) {
    const pts = []; for (let q = L.ls[i]; q < L.ls[i + 1]; q++) pts.push([L.lp[2 * q], L.lp[2 * q + 1]]);
    const {path,level}=L.lprops?.[i] || {};
    segs.push({ pts, w: L.lw[i], rail: L.lk[i] === 4, path, level });
  }
  // join pieces that meet end to end (tile edges)
  const close = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 1.5;
  for (let merged = true; merged;) {
    merged = false;
    for (let a = 0; a < segs.length && !merged; a++) for (let b = 0; b < segs.length && !merged; b++) {
      if (a === b || segs[a].rail !== segs[b].rail || segs[a].path!==segs[b].path || segs[a].level!==segs[b].level || segs[a].w!==segs[b].w) continue;
      const A = segs[a].pts, B = segs[b].pts;
      if (close(A[A.length - 1], B[0])) { segs[a].pts = A.concat(B.slice(1)); segs.splice(b, 1); merged = true; }
      else if (close(A[A.length - 1], B[B.length - 1])) { segs[a].pts = A.concat(B.slice(0, -1).reverse()); segs.splice(b, 1); merged = true; }
      else if (close(A[0], B[0])) { segs[a].pts = B.slice(1).reverse().concat(A); segs.splice(b, 1); merged = true; }
    }
  }
  const dsmAt = (x, z) => { if (!g.dsm) return NaN; const i = Math.round(x / g.cell + (g.nx - 1) / 2), j = Math.round(z / g.cell + (g.ny - 1) / 2); return i < 0 || j < 0 || i >= g.nx || j >= g.ny ? NaN : g.dsm[j * g.nx + i] - g.zmin; };
  let walkways=0;
  const out = { glass:{pos:[],idx:[]}, trim:{ pos:[], idx:[] }, road: { pos: [], idx: [] }, rail: { pos: [], idx: [] } }; let count = 0;
  M.railDecks = [];                                               // deck profiles, for the track on rail bridges
  const obstructed=segs.length && pierObstacles(L);
  const approach=segs.length && deckApproaches(L);
  for (const sg of segs) {
    const link=sg.path && skywalk(M.ctx.buildings,sg.pts,sg.level);
    if(link) {sg.pts[0]=link.start; sg.pts[sg.pts.length-1]=link.end;}
    // resample every 2 m, on the model only
    const P = [];
    for (let k = 0; k < sg.pts.length - 1; k++) {
      const [ax, az] = sg.pts[k], [bx, bz] = sg.pts[k + 1], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 2));
      for (let q = 0; q < n; q++) P.push([ax + (bx - ax) * q / n, az + (bz - az) * q / n]);
    }
    P.push(sg.pts[sg.pts.length - 1]);
    for(let i=P.length-1;i>0;i--)
      if(Math.hypot(P[i][0]-P[i-1][0],P[i][1]-P[i-1][1])<.01) P.splice(i,1);
    const first=P.findIndex(([x,z])=>Number.isFinite(groundAt(x,z)));
    if(first<0) continue;
    const on=[];
    for(let i=first;i<P.length && Number.isFinite(groundAt(...P[i]));i++) on.push(P[i]);
    if(on.length<4) continue;
    const gnd = on.map(([x, z]) => groundAt(x, z)), n = on.length;
    // deck from the lidar surface where it is raised, else from the ends
    let h = on.map(([x, z], k) => { const d = dsmAt(x, z) - gnd[k]; return d > 1.5 && d < 60 ? dsmAt(x, z) : NaN; });
    const med = h.map((_, k) => { const w = h.slice(Math.max(0, k - 3), k + 4).filter(v => v === v).sort((a, b) => a - b); return w.length >= 3 ? w[w.length >> 1] : NaN; });
    const anchors = [[0, gnd[0] + 0.3], ...med.map((v, k) => [k, v]).filter(([, v]) => v === v), [n - 1, gnd[n - 1] + 0.3]];
    h = deckHeights(anchors,n);
    h = h.map((_, k) => { const w = h.slice(Math.max(0, k - 3), k + 4); return w.reduce((s, v) => s + v, 0) / w.length; });
    h = h.map((v, k) => Math.max(v, gnd[k] + 1));
    const arch=!sg.rail && !sg.path && !M.walter && walterdale(on,h,ends);
    if(arch) {
      M.walter=arch; group.add(arch);
      report('<br>Walterdale Bridge · illustrative arches on mapped road');
    }
    const suspension=arch || (golden && on.some(p=>golden.contains(...p)));
    if(suspension && golden) h=h.map((y,i)=>golden.contains(...on[i]) && !Number.isFinite(med[i])?golden.height(...on[i],y):y);
    const enclosed=link && !suspension && gnd.every(v=>link.deck-v>2.5);
    if(enclosed) {
      // A raised measured deck takes precedence over an estimated storey.
      const samples=med.slice(Math.floor(n*.25),Math.ceil(n*.75)).filter(Number.isFinite).sort((a,b)=>a-b);
      const level=samples[Math.floor(samples.length/2)];
      if(samples.length<3) h.fill(link.deck);
      else if(level<=link.ceiling && gnd.every(v=>level-v>2.5)) h.fill(level);
      walkways++;
    }
    if(!suspension && !sg.path) h=approach(on,h,gnd,med,sg.rail);
    if (sg.rail) M.railDecks.push({ pts: on, h: h.slice() });
    // deck: a ribbon with sides, 1 m deep; piers every 30 m where the deck is 4 m or more up
    const o = sg.rail ? out.rail : out.road, hw = Math.max(2, sg.w / 2 + (sg.rail ? 0.5 : 1)), T = 1;
    const quad = (a, b, c, d) => { const q = o.pos.length / 3; o.pos.push(...a, ...b, ...c, ...d); o.idx.push(q, q + 1, q + 2, q, q + 2, q + 3); };
    const offsets=bridgeOffsets(on,hw);
    const edge=(i,sign)=>[on[i][0]+sign*offsets[i][0],h[i],on[i][1]+sign*offsets[i][1]];
    // Local axes follow the deck. Crossheads support the deck above slender columns.
    const box=(i,offset,y0,y1,width,depth)=>{
      if(!(y1>y0)) return;
      const [u,v]=offsets[i],len=Math.hypot(u,v),x=u/len,z=v/len;
      const corners=[[-width,-depth],[width,-depth],[width,depth],[-width,depth]];
      const ring=y=>corners.map(([a,b])=>[on[i][0]+x*(a+offset)+z*b,y,on[i][1]+z*(a+offset)-x*b]);
      const lo=ring(y0),hi=ring(y1);
      quad(...hi); quad(...lo.slice().reverse());
      for(let j=0;j<4;j++) {
        const next=(j+1)%4;
        quad(lo[j],lo[next],hi[next],hi[j]);
      }
    };
    const columns=hw>=5?[-hw*.54,hw*.54]:[0];
    const supportPoint=(i,offset)=>{
      const [u,v]=offsets[i],t=offset/Math.hypot(u,v);
      return [on[i][0]+u*t,on[i][1]+v*t];
    };
    let run = 0;
    for (let k = 0; k < n - 1; k++) {
      const L2=Math.hypot(on[k+1][0]-on[k][0],on[k+1][1]-on[k][1]);
      const a=edge(k,1),b=edge(k+1,1),c=edge(k+1,-1),d=edge(k,-1);
      const lower=p=>[p[0],p[1]-T,p[2]];
      quad(a,b,c,d);
      quad(...[d,c,b,a].map(lower));
      quad(lower(a),lower(b),b,a);
      quad(lower(c),lower(d),d,c);
      if(k===0) quad(lower(d),lower(a),a,d);
      if(k===n-2) quad(lower(b),lower(c),c,b);
      if(sg.rail) {
        // Low edge beams on both sides of the ballast, batched with the rail deck.
        for(const [u,v] of [[a,b],[c,d]]) {
          const up=p=>[p[0],p[1]+.48,p[2]];
          quad(u,v,up(v),up(u));
          quad(lower(u),lower(v),[v[0],v[1]-1.45,v[2]],[u[0],u[1]-1.45,u[2]]);
        }
      } else {
        const panel=(buf,points)=>{
          const q=buf.pos.length/3;
          for(const p of points) buf.pos.push(...p);
          buf.idx.push(q,q+1,q+2,q,q+2,q+3);
        };
        const lift=(p,dy)=>[p[0],p[1]+dy,p[2]];
        if(enclosed) panel(out.trim,[a,b,c,d].map(p=>lift(p,2.8)));
        for (const [u,v] of [[a,b],[c,d]]) {
          if(enclosed) {
            panel(out.glass,[lift(u,.86),lift(v,.86),lift(v,2.8),lift(u,2.8)]);
            if(k%2===0) {
              const edge=u.map((value,j)=>value+.07*(v[j]-value));
              panel(out.trim,[u,edge,lift(edge,2.82),lift(u,2.82)]);
            }
          }
          if(!suspension) panel(out.trim,[lift(u,-.85),lift(v,-.85),lift(v,-1.42),lift(u,-1.42)]);
          const q=out.trim.pos.length/3;
          out.trim.pos.push(...u,...v,v[0],v[1]+.86,v[2],u[0],u[1]+.86,u[2]);
          out.trim.idx.push(q,q+1,q+2,q,q+2,q+3);
        }
        if (!enclosed && !suspension && (k===0 || k===n-2)) {
          const j=k===0 ? 0 : n-1;
          box(j,0,gnd[j]-.5,h[j]-.2,hw*.94,.65);
        }
      }
      if (!enclosed && !suspension && run>=30 && h[k]-gnd[k]>=4 && k<n-3 &&
          columns.every(offset=>!obstructed(...supportPoint(k,offset)))) {
        run=0;
        const top=h[k]-T;
        box(k,0,top-.8,top,hw*.88,1);
        for(const offset of columns) {
          const ground=groundAt(...supportPoint(k,offset));
          box(k,offset,(Number.isFinite(ground)?ground:gnd[k])-.6,top-.8,.65,.72);
        }
      }
      run+=L2;
    }
    count++;
  }
  const mk = (o, mat) => { if (!o.pos.length) return null; const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(o.pos, 3)); geo.setIndex(o.idx); geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, mat); m.castShadow = m.receiveShadow = true; m.visible = false; group.add(m); return m; };
  M.skyGlass=mk(out.glass,skyGlassMat);
  M.railings = mk(out.trim, railBridgeMat);
  M.railBridge=mk(out.rail,railBridgeMat);
  M.bridges=[M.skyGlass,M.railings,mk(out.road,bridgeMat),M.railBridge].filter(Boolean);

  if(walkways) report(`<br>${walkways} possible building links · estimated deck levels`);
  if(count) report(`<br>${count} bridge${count > 1 ? 's' : ''} (OpenStreetMap${g.dsm ? ', lidar-assisted' : ''}) · estimated supports`);

}
