// ---------- 3D mesh ----------
// Vertex arrays for a three.js model of the grid, in metres: x east, y up (height above zmin), z south.
// Quads with a missing corner are left out (circle edges, gaps). Walls drop from every outer edge to the base.
export function meshArrays(g, { baseDepth, z = g.z, comparison = false, compact = false } = {}) {
  const { nx, ny, cell, zmin, zmax } = g;
  const relief = zmax - zmin, base = -(baseDepth ?? Math.max(8, relief * 0.22));
  const N = nx * ny, cx = (nx - 1) / 2, cz = (ny - 1) / 2;
  // Keep positions at survey precision. Only rendering attributes are packed.
  const pos=new Float32Array(N*3), nor=compact?new Int16Array(N*3):new Float32Array(N*3);
  const uv=comparison?null:compact?new Uint16Array(N*2):new Float32Array(N*2);
  let complete=true,low=0,high=0;
  // Comparison surfaces use the same grid. Reuse connectivity only for identical gap masks.
  let shareIndex = comparison;
  const ok = k => { const v = z[k]; return v === v; };
  const h = (i, j) => { const v = z[j * nx + i]; return v === v ? v - zmin : NaN; };
  for (let j = 0; j < ny; j++) {
    const row = j * nx;
    const ju = j > 0 ? j - 1 : j, jd = j < ny - 1 ? j + 1 : j;
    const rowU = ju * nx, rowD = jd * nx;
    const vUv = compact ? Math.round((ny > 1 ? 1 - j / (ny - 1) : 0) * 65535) : (ny > 1 ? 1 - j / (ny - 1) : 0);
    const pz = (j - cz) * cell;
    for (let i = 0; i < nx; i++) {
      const k = row + i, zv = z[k], isNan = zv !== zv, y = isNan ? 0 : zv - zmin;
      pos[3 * k] = (i - cx) * cell; pos[3 * k + 1] = y; pos[3 * k + 2] = pz;
      if (isNan) complete = false;
      if (y < low) low = y;
      if (y > high) high = y;
      if (shareIndex && isNan !== (g.z[k] !== g.z[k])) shareIndex = false;
      if (uv) {
        const u = nx > 1 ? i / (nx - 1) : 0;
        uv[2 * k] = compact ? Math.round(u * 65535) : u;
        uv[2 * k + 1] = vUv;
      }
      // Central differences, falling back to one side at edges and gaps.
      let il = i > 0 ? i - 1 : i, ir = i < nx - 1 ? i + 1 : i;
      let j0 = ju, j1 = jd;
      let hl = z[row + il], hr = z[row + ir], hu = z[rowU + i], hd = z[rowD + i];
      hl = hl === hl ? hl - zmin : (il = i, y);
      hr = hr === hr ? hr - zmin : (ir = i, y);
      hu = hu === hu ? hu - zmin : (j0 = j, y);
      hd = hd === hd ? hd - zmin : (j1 = j, y);
      const dx = ir > il ? (hr - hl) / ((ir - il) * cell) : 0, dz = j1 > j0 ? (hd - hu) / ((j1 - j0) * cell) : 0;
      const len = Math.sqrt(dx * dx + 1 + dz * dz);
      if (compact) {
        const scale = 32767 / len;
        nor[3 * k] = Math.round(-dx * scale);
        nor[3 * k + 1] = Math.round(scale);
        nor[3 * k + 2] = Math.round(-dz * scale);
        continue;
      }
      nor[3 * k] = -dx / len; nor[3 * k + 1] = 1 / len; nor[3 * k + 2] = -dz / len;
    }
  }
  // Centered regular grids have known horizontal bounds. Avoid scanning the
  // full position array twice on the UI thread to obtain a culling sphere.
  const bounds=compact?{y:(high+low)/2,r:Math.hypot(cx*cell,cz*cell,(high-low)/2)+.01}:undefined;
  if (shareIndex) return { pos, nor, uv, index: null, bounds };
  const quad = (i, j) => i >= 0 && j >= 0 && i < nx - 1 && j < ny - 1 &&
    ok(j * nx + i) && ok(j * nx + i + 1) && ok((j + 1) * nx + i) && ok((j + 1) * nx + i + 1);
  let nq = complete?(nx-1)*(ny-1):0;
  if(!complete) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) if (quad(i, j)) nq++;
  const index = compact && N<=65535 ? new Uint16Array(nq*6) : new Uint32Array(nq*6); let p = 0;
  const wallFloats = complete && !comparison ? 2 * (nx + ny - 2) * 18 : 0;
  const wpArr = wallFloats ? new Float32Array(wallFloats) : null;
  const wnArr = wallFloats ? new Float32Array(wallFloats) : null;
  let wOff = 0;
  const wp = wpArr ? null : [], wn = wnArr ? null : [];
  // A circle's edge is a staircase of cells. Lit square to each step it shows as vertical stripes, so the rim takes the
  // circle's own outward direction. Gaps inside the circle keep their square walls.
  const rim = g.frame?.shape === 'circle' ? Math.max(0, cx * cell - 3 * cell) : Infinity;
  const wall = (ka, kb, nxv, nzv) => {                               // two top vertices, outward normal
    const ax = pos[3 * ka], ay = pos[3 * ka + 1], az = pos[3 * ka + 2], bx = pos[3 * kb], by = pos[3 * kb + 1], bz = pos[3 * kb + 2];
    if (wpArr) {
      wpArr[wOff] = ax; wpArr[wOff + 1] = ay; wpArr[wOff + 2] = az;
      wpArr[wOff + 3] = bx; wpArr[wOff + 4] = by; wpArr[wOff + 5] = bz;
      wpArr[wOff + 6] = bx; wpArr[wOff + 7] = base; wpArr[wOff + 8] = bz;
      wpArr[wOff + 9] = ax; wpArr[wOff + 10] = ay; wpArr[wOff + 11] = az;
      wpArr[wOff + 12] = bx; wpArr[wOff + 13] = base; wpArr[wOff + 14] = bz;
      wpArr[wOff + 15] = ax; wpArr[wOff + 16] = base; wpArr[wOff + 17] = az;
      for (let t = 0; t < 18; t += 3) { wnArr[wOff + t] = nxv; wnArr[wOff + t + 1] = 0; wnArr[wOff + t + 2] = nzv; }
      wOff += 18;
      return;
    }
    wp.push(ax, ay, az, bx, by, bz, bx, base, bz, ax, ay, az, bx, base, bz, ax, base, az);
    const ra = Math.hypot(ax, az), rb = Math.hypot(bx, bz);
    if (Math.min(ra, rb) >= rim) {
      const A = [ax / ra, 0, az / ra], B = [bx / rb, 0, bz / rb];
      wn.push(...A, ...B, ...B, ...A, ...B, ...A);
    } else for (let t = 0; t < 6; t++) wn.push(nxv, 0, nzv);
  };
  for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    if (!complete && !quad(i, j)) continue;
    const a = j * nx + i, b = a + 1, c = a + nx, d = c + 1;
    index[p++] = a; index[p++] = c; index[p++] = b; index[p++] = b; index[p++] = c; index[p++] = d;
    if (comparison) continue;
    if (complete ? j===0 : !quad(i, j - 1)) wall(b, a, 0, -1);
    if (complete ? j===ny-2 : !quad(i, j + 1)) wall(c, d, 0, 1);
    if (complete ? i===0 : !quad(i - 1, j)) wall(a, c, -1, 0);
    if (complete ? i===nx-2 : !quad(i + 1, j)) wall(d, b, 1, 0);
  }
  if (comparison) return { pos, nor, uv, index, bounds };
  return { pos, nor, uv, index, bounds, wallPos: wpArr || new Float32Array(wp), wallNor: wnArr || new Float32Array(wn), base, relief,
    width: (nx - 1) * cell, depth: (ny - 1) * cell };
}

// Horn hillshade. The dot product with the unit light vector is equivalent
// to the slope/aspect formula without per-sample trigonometry.
export function hillshade(g,{azimuth=315,altitude=45,exaggeration=1,z=g.z}={}) {
  const {nx,ny,cell}=g, out=new Float32Array(nx*ny);
  const az=(450-azimuth)*Math.PI/180, alt=altitude*Math.PI/180;
  const up=Math.sin(alt), east=-Math.cos(alt)*Math.cos(az), south=Math.cos(alt)*Math.sin(az);
  const sample=(k,c)=>Number.isNaN(z[k])?c:z[k];
  for(let j=0;j<ny;j++) {
    const row=j*nx, above=Math.max(0,row-nx), below=Math.min((ny-1)*nx,row+nx);
    for(let i=0;i<nx;i++) {
      const k=row+i, c=z[k];
      if(Number.isNaN(c)) {out[k]=NaN;continue;}
      const l=Math.max(0,i-1), r=Math.min(nx-1,i+1);
      const a=sample(above+l,c), b=sample(above+i,c), ne=sample(above+r,c);
      const d=sample(row+l,c), e=sample(row+r,c);
      const sw=sample(below+l,c), s=sample(below+i,c), se=sample(below+r,c);
      const dx=exaggeration*((ne+2*e+se)-(a+2*d+sw))/(8*cell);
      const dy=exaggeration*((sw+2*s+se)-(a+2*b+ne))/(8*cell);
      out[k]=Math.max(0,(up+east*dx+south*dy)/Math.sqrt(1+dx*dx+dy*dy));
    }
  }
  return out;
}

// Local horizon occlusion from opposite samples. Ignore missing cells and edges.
export function terrainOcclusion(g) {
  const { z, nx, ny, cell } = g;
  const ao = new Uint8Array(z.length).fill(255);
  for (let y = 1; y < ny - 1; y++) for (let x = 1; x < nx - 1; x++) {
    const i = y * nx + x;
    let sum = 0;
    for (let r = 1; r <= 8 && x >= r && x + r < nx && y >= r && y + r < ny; r *= 2) {
      const d = z[i - r] + z[i + r] + z[i - r * nx] + z[i + r * nx] - 4 * z[i];
      if (d > 0) sum += Math.min(.1, .09 * d / (cell * r));
    }
    ao[i] = Math.round(255 * (1 - sum));
  }
  return ao;
}
