// Use the archive's actual categories, including uncommon substances.
export const pipes = { visible: true, st: '', sub: '' };
export const matchesPipe = p => pipes.visible && (!pipes.st || p?.st === pipes.st) && (!pipes.sub || p?.sub === pipes.sub);
export function pipeFilter() {
  const filter = ['all', ['==', ['geometry-type'], 'LineString']];
  for (const field of ['st', 'sub']) if (pipes[field]) filter.push(['==', ['get', field], pipes[field]]);
  return filter;
}

export function bindPipes(meta) {
  const attrs = meta.tilestats?.layers?.[0]?.attributes || [];
  offerPipes(Object.fromEntries(['st', 'sub'].map(k => [k, attrs.find(a => a.attribute === k)?.values || []])));
}
// Fill the filter lists with these statuses and substances. A choice the new site does not have goes back to All.
export function offerPipes(lists) {
  const panels = document.querySelectorAll('.pipeOptions');
  let reset = false;
  for (const k of ['st', 'sub']) if (pipes[k] && !lists[k].includes(pipes[k])) { pipes[k] = ''; reset = true; }
  function sync() {
    for (const panel of panels) {
      panel.querySelector('input').checked = pipes.visible;
      for (const select of panel.querySelectorAll('select')) {
        select.value = pipes[select.name];
        select.disabled = !pipes.visible;
      }
    }
  }
  for (const panel of panels) {
    for (const select of panel.querySelectorAll('select')) {
      select.length = 1;                                             // keep "All"
      for (const value of lists[select.name]) select.add(new Option(value, value));
    }
    panel.onchange = ({ target }) => {
      if (!target.name) return;
      pipes[target.name] = target.name === 'visible' ? target.checked : target.value;
      sync();
      window.dispatchEvent(new Event('pipeschange'));
    };
  }
  sync();
  if (reset) window.dispatchEvent(new Event('pipeschange'));
}

export const pipeKey = p => !p ? '?' : p.src === 'OSM' ? `${p.name || p.co || 'Pipeline'} (${p.line})` : `${p.lic || '?'}-${p.line || '?'}`;
export const PIPE_SOURCE = { BCER: 'BC Energy Regulator', SK: 'Saskatchewan Ministry of Energy and Resources', OSM: 'OpenStreetMap contributors' };
const segHit = (a, b, c, d) => { const r = [b[0] - a[0], b[1] - a[1]], s2 = [d[0] - c[0], d[1] - c[1]], den = r[0] * s2[1] - r[1] * s2[0]; if (Math.abs(den) < 1e-9) return null;
  const t = ((c[0] - a[0]) * s2[1] - (c[1] - a[1]) * s2[0]) / den, u = ((c[0] - a[0]) * r[1] - (c[1] - a[1]) * r[0]) / den; return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? t : null; };
export const polyOf = (L, i) => { const p = []; for (let q = L.ls[i]; q < L.ls[i + 1]; q++) p.push([L.lp[2 * q], L.lp[2 * q + 1]]); return p; };
// Crossings of a polyline with roads, streams and other pipelines: [{ s (m along), kind: 'road'|'stream'|'pipe', x, z, name }]
// A null pipeline key selects watercourses alone for overhead spans.
export function crossingsOf(poly, L, selfKey) {
  const out = [], bb = p => { let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity; for (const [x, z] of p) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; } return [x0, z0, x1, z1]; };
  const B = bb(poly);
  for (let i = 0; i < L.lk.length; i++) {
    const k = L.lk[i], kind = k === 1 || k === 4 ? 'road' : k === 2 || k === 3 ? 'stream' : k === 6 ? 'pipe' : null; if (!kind) continue;
    if (selfKey === null && kind !== 'stream') continue;
    if (kind === 'pipe' && (!matchesPipe(L.lprops?.[i]) || pipeKey(L.lprops?.[i]) === selfKey)) continue;
    const q = polyOf(L, i), C = bb(q); if (C[0] > B[2] || C[2] < B[0] || C[1] > B[3] || C[3] < B[1]) continue;
    let s0 = 0;
    for (let a = 0; a < poly.length - 1; a++) {
      const len = Math.hypot(poly[a + 1][0] - poly[a][0], poly[a + 1][1] - poly[a][1]);
      for (let c = 0; c < q.length - 1; c++) { const t = segHit(poly[a], poly[a + 1], q[c], q[c + 1]);
        if (t !== null) out.push({ s: s0 + t * len, kind, x: poly[a][0] + (poly[a + 1][0] - poly[a][0]) * t, z: poly[a][1] + (poly[a + 1][1] - poly[a][1]) * t, name: kind === 'pipe' ? `${pipeKey(L.lprops?.[i])} ${L.lprops?.[i]?.sub || ''}` : L.lprops?.[i]?.name || '' }); }
      s0 += len;
    }
  }
  // one crossing per feature and place (pieces of one road can repeat it)
  return out.sort((a, b) => a.s - b.s).filter((c, n, arr) => !arr.slice(0, n).some(d => d.kind === c.kind && d.name === c.name && Math.abs(d.s - c.s) < (c.kind === 'road' ? 3 : 0.1)));
}

// Pick from the same packed geometry as the ground texture, only on a tap.
export function groundFeature(L,x,z,show) {
  if (!L?.lk) return;
  const visible = [false,show.roads,show.water,show.water,show.rails,show.rows];
  const labels = ['', 'Road', 'Watercourse', 'Seasonal stream', 'Railway', 'Trail / cutline'];
  let nearest=Infinity, result;
  for(let i=0;i<L.lk.length;i++) {
    const kind=L.lk[i], tunnel=L.lb[i]===2;
    if(!visible[kind] || (tunnel && !show.tunnels)) continue;
    for(let j=L.ls[i]*2+2;j<L.ls[i+1]*2;j+=2) {
      const a=L.lp[j-2], b=L.lp[j-1], u=L.lp[j]-a, v=L.lp[j+1]-b;
      const t=Math.max(0,Math.min(1,((x-a)*u+(z-b)*v)/(u*u+v*v||1)));
      const d=Math.hypot(x-a-u*t,z-b-v*t);
      if(d>=nearest || d>Math.max(3,L.lw[i]/2+1)) continue;
      nearest=d;
      const p=L.lprops[i], label=labels[kind]+(tunnel?' · tunnel':L.lb[i]?' · bridge':'');
      result=[p?.name || label,[p?.name && label,p?.kind,tunnel && 'Estimated depth'].filter(Boolean).join(' · ')];
    }
  }
  if(result || !show.water) return result;
  return waterAt(L,x,z);
}

export function waterAt(L,x,z) {
  if(!L?.rpoly) return;
  for(let i=0;i<L.rpoly.length;) {
    const k=L.rpoly[i], kind=L.pk[k];
    let hit=false;
    do {
      if(kind===10 || kind===11) {
        for(let j=L.rs[i],q=L.rs[i+1]-1;j<L.rs[i+1];q=j++) {
          const a=L.pp[2*j],b=L.pp[2*j+1],c=L.pp[2*q],d=L.pp[2*q+1];
          if((b>z)!==(d>z) && x<(c-a)*(z-b)/(d-b)+a) hit=!hit;
        }
      }
    } while(L.rpoly[++i]===k);
    if(hit) return [L.names?.[k] || 'Water',kind===11?'Wetland':'Water body'];
  }
}
