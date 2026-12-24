import {treeVariation} from './city-stream.js?v=5.11.0';
import {paintLayers} from './terrain-paint.js?v=5.11.0';

// Region growing and canopy scans can touch millions of cells. Yield between
// slices so that map navigation and cancelling a superseded model stay usable.
export async function collectTrees(M,canopyColour,current) {
  let slice=performance.now();
  async function pause() {
    if(globalThis.scheduler?.yield) await globalThis.scheduler.yield();
    else await new Promise(resolve=>setTimeout(resolve,0));
    slice=performance.now();
  }
  const g=M.g;
  const N = g.nx * g.ny, img = M.imageryData, uv1 = M.uv1;
  const rgb = k => {
    if (!img || !uv1) return null;
    const px = Math.min(img.width - 1, Math.max(0, Math.floor(uv1[2 * k] * img.width))), py = Math.min(img.height - 1, Math.max(0, Math.floor((1 - uv1[2 * k + 1]) * img.height)));
    const o = (py * img.width + px) * 4; return img.data[o+3] ? [img.data[o], img.data[o + 1], img.data[o + 2]] : null;
  };
  // blocked cells: roads, water, rights-of-way (with a margin) and buildings
  const block = new Uint8Array(N);
  if (M.ctx?.lines?.lp || M.ctx?.buildings?.pts) {
    const t = document.createElement('canvas'); t.width = g.nx; t.height = g.ny; const tc = t.getContext('2d', { willReadFrequently: true });
    tc.setTransform(g.nx / M.m.width, 0, 0, g.ny / M.m.depth, g.nx / 2, g.ny / 2);
    if (M.ctx.lines?.lp) paintLayers(tc, { water: true, roads: true, rows: true, allPipes: true },M.ctx.lines);
    const B = M.ctx.buildings;
    if (B?.pts) {                                                 // buildings and tanks with a 3 m margin
      tc.fillStyle = '#000'; tc.strokeStyle = '#000'; tc.lineWidth = 6; tc.lineJoin = 'round';
      for (let b = 0; b < B.base.length; b++) {
        if (M.hideB?.has(b)) continue;
        tc.beginPath();
        if (B.type?.[b] === 2) { const P = B.params.subarray(b * 8, b * 8 + 3); tc.arc(P[0], P[1], P[2], 0, Math.PI * 2); }
        else for (let i = B.starts[b]; i < B.starts[b + 1]; i++) i === B.starts[b] ? tc.moveTo(B.pts[2 * i], B.pts[2 * i + 1]) : tc.lineTo(B.pts[2 * i], B.pts[2 * i + 1]);
        tc.closePath(); tc.fill(); tc.stroke();
      }
      // No lidar surface: trees come from the imagery alone, where tall buildings lean off their footprints and throw
      // long shade. Keep imagery trees clear of buildings over 15 m by half their height (up to 50 m).
      if (!g.dsm) for (let b = 0; b < B.base.length; b++) {
        const h = B.height[b]; if (!(h > 15) || M.hideB?.has(b)) continue;
        tc.lineWidth = 2 * Math.min(0.5 * h, 50); tc.beginPath();
        if (B.type?.[b] === 2) { const P = B.params.subarray(b * 8, b * 8 + 3); tc.arc(P[0], P[1], P[2], 0, Math.PI * 2); }
        else for (let i = B.starts[b]; i < B.starts[b + 1]; i++) i === B.starts[b] ? tc.moveTo(B.pts[2 * i], B.pts[2 * i + 1]) : tc.lineTo(B.pts[2 * i], B.pts[2 * i + 1]);
        tc.closePath(); tc.stroke();
      }
    }
    const bd = tc.getImageData(0, 0, g.nx, g.ny).data; for (let i = 0; i < N; i++) block[i] = bd[4 * i + 3] > 40 ? 1 : 0;
  }
  if (g.ponds) for (let i = 0; i < N; i++) if (g.ponds.mask[i]) block[i] = 1;
  const hash = M.streaming ? k=>treeVariation(g,k) : k => { let x = Math.imul(k ^ 0x9e3779b9, 0x85ebca6b); x ^= x >>> 13; x = Math.imul(x, 0xc2b2ae35); return ((x ^ (x >>> 16)) >>> 0) / 4294967295; };
  const trees = []; let source = 'lidar';
  if (g.dsm) {
    // Structures in the lidar itself (tanks, roofs, stacks): raised and smooth, unlike canopy. Footprints from
    // Overture can sit metres off the real structure, so these are blocked as well, with a 3 m margin.
    const rough = 0.35 + 0.06 * g.cell, struct = new Uint8Array(N), seenS = new Uint8Array(N);
    for (let j = 1; j < g.ny - 1; j++) for (let i = 1; i < g.nx - 1; i++) {
      if(i<=3 && !(j%32) && performance.now()-slice>10) {
        await pause();
        if(!current()) return;
      }
      const k = j * g.nx + i, d = g.dsm, c = d[k] - g.z[k]; if (!(c >= 2)) continue;
      if (Math.abs(4 * d[k] - d[k - 1] - d[k + 1] - d[k - g.nx] - d[k + g.nx]) < rough) struct[k] = 1;
    }
    const minS = Math.max(3, Math.ceil(25 / (g.cell * g.cell))), pad = Math.max(1, Math.round(3 / g.cell)), nx = g.nx;
    for (let k0 = 0; k0 < N; k0++) {                              // keep smooth patches of 25 m² or more, then pad them
      if(!(k0%16384) && performance.now()-slice>10) {
        await pause();
        if(!current()) return;
      }
      if (!struct[k0] || seenS[k0]) continue;
      const stack = [k0], cells = []; seenS[k0] = 1;
      while (stack.length) {
        const k = stack.pop(); cells.push(k);
        const n0 = k + 1, n1 = k - 1, n2 = k + nx, n3 = k - nx;
        if (n0 < N && struct[n0] && !seenS[n0]) { seenS[n0] = 1; stack.push(n0); }
        if (n1 >= 0 && struct[n1] && !seenS[n1]) { seenS[n1] = 1; stack.push(n1); }
        if (n2 < N && struct[n2] && !seenS[n2]) { seenS[n2] = 1; stack.push(n2); }
        if (n3 >= 0 && struct[n3] && !seenS[n3]) { seenS[n3] = 1; stack.push(n3); }
      }
      if (cells.length < minS) continue;
      for (const k of cells) { const ci = k % nx, cj = (k / nx) | 0;
        for (let b = -pad; b <= pad; b++) { const jj = cj + b; if (jj < 0 || jj >= g.ny) continue;
          for (let a = -pad; a <= pad; a++) { const ii = ci + a; if (ii >= 0 && ii < nx) block[jj * nx + ii] = 1; } } }
    }
    const chm = new Float32Array(N);
    for (let k = 0; k < N; k++) { const c = g.dsm[k] - g.z[k]; chm[k] = c === c && !block[k] ? c : 0; }
    for (let j = 1; j < g.ny - 1; j++) for (let i = 1; i < g.nx - 1; i++) {
      if(i<=3 && !(j%32) && performance.now()-slice>10) {
        await pause();
        if(!current()) return;
      }
      const k = j * g.nx + i, h = chm[k]; if (h < 2.5 || h > 50) continue;
      // canopy, not a pole, stack or tank rim: most neighbours are canopy too, and the imagery is green
      let near = 0; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) if (chm[k + b * g.nx + a] >= 2) near++;
      if (near < 5) continue;
      // imagery must look like canopy: green, or dark like conifer crowns; never bright (roofs, gravel, snow, sand), and
      // never a building's shadow: shade on pavement is dark but grey or blue (blue at or above green), crowns stay green
      const c0 = rgb(k);
      if (c0 && !canopyColour(c0)) continue;
      if (near < 7 && h < 3.5) continue;                          // short and alone: brush pile, post, shrub on a berm
      const r = Math.max(1, Math.min(5, Math.round((0.6 + 0.09 * h) / g.cell)));
      let peak = true;
      for (let b = -r; b <= r && peak; b++) { const jj = j + b; if (jj < 0 || jj >= g.ny) continue;
        for (let a = -r; a <= r; a++) { const ii = i + a; if (ii < 0 || ii >= g.nx || (!a && !b)) continue;
          const v = chm[jj * g.nx + ii]; if (v > h || (v === h && jj * g.nx + ii < k)) { peak = false; break; } } }
      if (!peak) continue;
      // a crown rises above its surroundings; a flat roof or plateau does not
      let ring = 0, nr = 0;
      const ny1 = g.ny, nx1 = g.nx;
      for (let a = -r; a <= r; a++) {
        const ia = i + a, ja = j + a;
        if (ia >= 0 && ia < nx1) {
          if (j - r >= 0) { ring += chm[(j - r) * nx1 + ia]; nr++; }
          if (j + r < ny1) { ring += chm[(j + r) * nx1 + ia]; nr++; }
        }
        if (ja >= 0 && ja < ny1) {
          if (i - r >= 0) { ring += chm[ja * nx1 + (i - r)]; nr++; }
          if (i + r < nx1) { ring += chm[ja * nx1 + (i + r)]; nr++; }
        }
      }
      if (nr && h - ring / nr < 0.3) continue;
      const c = rgb(k), rnd = hash(k);
      // conifer: dark and blue-green in the imagery; leafy: brighter, yellower
      let conifer = rnd < 0.5;
      if (c) { const bright = (c[0] + c[1] + c[2]) / 3, exg = (2 * c[1] - c[0] - c[2]) / (c[0] + c[1] + c[2] + 1); conifer = bright < 78 || (bright < 100 && exg < 0.08); }
      const crown = Math.min(7, Math.max(1.0, (conifer ? 0.16 : 0.24) * h + 0.4));
      trees.push({ x: (i - (g.nx - 1) / 2) * g.cell, z: (j - (g.ny - 1) / 2) * g.cell, h, r: crown, conifer, v: rnd });
    }
  } else if (img) {
    source = 'imagery';                                           // no lidar surface: stricter imagery detection
    const score = new Float32Array(N), mask = new Uint8Array(N);
    // leaf colour: greener than red and blue together, well over blue, neither dark shade nor bright (dull leaf-off canopy still counts); shadows in
    // city imagery are dark teal and pass a plain greenness test, so they are cut by the brightness floor and the patch test
    const leaf = new Uint8Array(N);
    for (let k = 0; k < N; k++) {
      if (block[k] || Number.isNaN(g.z[k])) continue;
      const c = rgb(k); if (!c) continue;
      const bright = (c[0] + c[1] + c[2]) / 3;
      if (bright >= 32 && bright < 130 && c[1] - c[2] >= 8 && (2 * c[1] - c[0] - c[2]) / (3 * bright + 1) > 0.05) leaf[k] = 1;
    }
    // a crown is a patch: most cells within about 2 m are leaf too (roof edges and speckle are not)
    const pr = Math.max(1, Math.round(2 / g.cell));
    for (let j = pr; j < g.ny - pr; j++) for (let i = pr; i < g.nx - pr; i++) {
      if(i<=3 && !(j%32) && performance.now()-slice>10) {
        await pause();
        if(!current()) return;
      }
      const k = j * g.nx + i; if (!leaf[k]) continue;
      let n = 0, t = 0; for (let b = -pr; b <= pr; b++) for (let a = -pr; a <= pr; a++) { t++; n += leaf[k + b * g.nx + a]; }
      if (n < 0.6 * t) continue;
      const c = rgb(k), sum = c[0] + c[1] + c[2] + 1, bright = sum / 3, exg = (2 * c[1] - c[0] - c[2]) / sum;
      mask[k] = 1; score[k] = (n / t) * exg * (150 - bright);
    }
    const rad = Math.max(1, Math.round(3 / g.cell));
    for (let j = rad; j < g.ny - rad; j++) for (let i = rad; i < g.nx - rad; i++) {
      if(i<=3 && !(j%32) && performance.now()-slice>10) {
        await pause();
        if(!current()) return;
      }
      const k = j * g.nx + i; if (!mask[k]) continue; let best = true;
      for (let b = -rad; b <= rad && best; b++) for (let a = -rad; a <= rad; a++) { if (!a && !b) continue; if (score[k + b * g.nx + a] > score[k]) { best = false; break; } }
      if (best) { const rnd = hash(k), h = 9 + rnd * 9; trees.push({ x: (i - (g.nx - 1) / 2) * g.cell, z: (j - (g.ny - 1) / 2) * g.cell, h, r: 0.2 * h, conifer: rnd < 0.5, v: rnd }); }
    }
  }
  // Prefer mapped trunks over canopy peaks. Clear only nearby synthetic trees.
  const mapped=[], occupied=new Set();
  for(const [x,z,species,diameter] of M.ctx.buildings?.streetTrees||[]) {
    const i=Math.floor(x/g.cell+g.nx/2),j=Math.floor(z/g.cell+g.ny/2);
    if(i<0||j<0||i>=g.nx||j>=g.ny) continue;
    const k=i+j*g.nx;
    if(block[k]===1||!Number.isFinite(g.z[k])||occupied.has(k)) continue;
    const peak=g.dsm?.[k]-g.z[k];
    const h=peak>2&&peak<35?peak:Math.min(22,4+(diameter||18)*.27);
    const conifer=/spruce|pine|fir|cedar|larch/i.test(species||'');
    const r=Math.min(6,h*(conifer?.17:.28));
    mapped.push({x,z,h,r,conifer,v:hash(k)});
    occupied.add(k);
    const margin=Math.ceil(Math.max(3,r)/g.cell);
    for(let a=Math.max(0,i-margin);a<=Math.min(g.nx-1,i+margin);a++)
      for(let b=Math.max(0,j-margin);b<=Math.min(g.ny-1,j+margin);b++) if(!block[b*g.nx+a]) block[b*g.nx+a]=2;
  }
  if(mapped.length) {
    let n=0;
    for(const t of trees) if(block[Math.floor(t.z/g.cell+g.ny/2)*g.nx+Math.floor(t.x/g.cell+g.nx/2)]!==2) trees[n++]=t;
    trees.length=n;
    trees.push(...mapped);
  }
  const MAX = 120000; const keep = trees.length > MAX ? trees.filter((_, i) => i % Math.ceil(trees.length / MAX) === 0) : trees;
  return {keep,source,mapped:mapped.length};
}
