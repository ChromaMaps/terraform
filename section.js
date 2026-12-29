// Cross-sections: sample surfaces along a line, measure them, draw the chart. Used by the tool (cross-section.js) and
// the landing page. No three.js here, so tests run it directly. Distances and heights are in metres.

// Heights every `step` metres or closer along a to b. Each surface is (x, z) => height, NaN where there is none.
export function sampleSection(a, b, surfaces, step = 2) {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(2, Math.ceil(len / step)), at = i => [a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n];
  return { a: [...a], b: [...b], len, n, step: len / n, at, rows: surfaces.map(f => Float64Array.from({ length: n + 1 }, (_, i) => f(...at(i)))) };
}
// Steepest slope in degrees over any stretch about `over` metres long.
export function steepest(row, step, over = 20) {
  const k = Math.max(1, Math.round(over / step)); let m = NaN;
  for (let i = k; i < row.length; i++) { const s = Math.abs(row[i] - row[i - k]) / (k * step); if (s === s && !(s <= m)) m = s; }
  return Math.atan(m) * 180 / Math.PI;
}
// Slope of the straight line between two samples of a row: degrees, percent (minus is down) and H:V. Null without ground.
export function slopeBetween(s, i, j, row = 0) {
  if (i > j) [i, j] = [j, i];
  const r = s.rows[row], run = (j - i) * s.step, rise = r ? r[j] - r[i] : NaN; if (!(run > 0) || rise !== rise) return null;
  return { run, rise, deg: Math.atan(Math.abs(rise) / run) * 180 / Math.PI, pct: rise / run * 100, hv: Math.abs(rise) > 1e-6 ? run / Math.abs(rise) : Infinity };
}
// Where the first two rows are furthest apart.
export function widestGap(s) {
  let gap = 0, i = -1; if (s.rows[1]) for (let k = 0; k <= s.n; k++) { const d = Math.abs(s.rows[0][k] - s.rows[1][k]); if (d > gap) { gap = d; i = k; } }
  return { gap, i };
}
export const relief = row => { let lo = Infinity, hi = -Infinity; for (const v of row) if (v === v) { if (v < lo) lo = v; if (v > hi) hi = v; } return { lo, hi }; };

// Where a ray first meets the ground: march to the first point below it, then halve the step. height(x, z) in the ray's units.
export function rayToGround(o, d, height, far, steps = 700) {
  const under = t => { const h = height(o.x + d.x * t, o.z + d.z * t); return h === h && o.y + d.y * t <= h; };
  let was = 0;
  for (let i = 1; i <= steps; i++) {
    const t = far * i / steps;
    if (under(t)) { let lo = was, hi = t; for (let k = 0; k < 18; k++) { const m = (lo + hi) / 2; if (under(m)) hi = m; else lo = m; } return [o.x + d.x * hi, o.z + d.z * hi]; }
    was = t;
  }
  return null;
}

const nice = (span, most) => { if (!(span > 0)) return 1; const p = 10 ** Math.floor(Math.log10(span / most)); for (const m of [1, 2, 5, 10]) if (span / (m * p) <= most) return m * p; return 10 * p; };
// Draws into an <svg> that its page sizes. Colours come from the page: .sec-fill .sec-gap .sec-a .sec-b .sec-grid .sec-axis .sec-end .sec-tag
// Returns the scales, for the reading line.
export function drawSection(svg, s, { ends = ['A', 'A′'], gapLabel = true } = {}) {
  const w = svg.clientWidth || 600, h = svg.clientHeight || 220, l = 46, r = w - 16, t = 34, m = h - 26, all = s.rows.map(relief), lo0 = Math.min(...all.map(q => q.lo)), hi0 = Math.max(...all.map(q => q.hi));
  svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
  if (!(hi0 >= lo0) || !(s.len > 0)) { svg.innerHTML = `<text class="sec-tag" x="${w / 2}" y="${h / 2}" text-anchor="middle">No ground under this line</text>`; return null; }
  const pad = Math.max(1, (hi0 - lo0) * .08), dy = nice(hi0 - lo0 + 2 * pad, Math.max(2, (m - t) / 30)), lo = Math.floor((lo0 - pad) / dy) * dy, hi = Math.ceil((hi0 + pad * .4) / dy) * dy;
  const X = i => l + (r - l) * i / s.n, Y = v => m - (m - t) * (v - lo) / (hi - lo), f = v => v.toFixed(1), dp = dy < 1 ? 1 : 0;
  // runs of good heights: gaps in the data stay gaps in the line
  const runs = ok => { const out = []; let q = null; for (let i = 0; i <= s.n; i++) if (ok(i)) (q ??= []).push(i); else { if (q?.length > 1) out.push(q); q = null; } if (q?.length > 1) out.push(q); return out; };
  const line = (row, q) => q.map((i, k) => `${k ? 'L' : 'M'}${f(X(i))} ${f(Y(row[i]))}`).join(''), [A, B] = s.rows, ra = runs(i => A[i] === A[i]); let g = '';
  for (let v = lo; v <= hi + dy * .01; v += dy) g += `<path class="sec-grid" d="M${l} ${f(Y(v))}H${r}"/><text class="sec-axis" x="${l - 8}" y="${f(Y(v) + 4)}" text-anchor="end">${v.toFixed(dp)}</text>`;
  const dx = nice(s.len, Math.max(2, (r - l) / 90)), km = s.len >= 2000; for (let v = 0; X(v / s.step) < r - 12; v += dx) g += `<path class="sec-grid" d="M${f(X(v / s.step))} ${m}v5"/><text class="sec-axis" x="${f(X(v / s.step))}" y="${m + 19}" text-anchor="middle">${v ? (km ? `${+(v / 1000).toFixed(2)} km` : `${v} m`) : '0'}</text>`;
  for (const q of ra) g += `<path class="sec-fill" d="${line(A, q)}L${f(X(q.at(-1)))} ${m}L${f(X(q[0]))} ${m}Z"/>`;
  if (B) { for (const q of runs(i => Math.abs(A[i] - B[i]) >= 0)) g += `<path class="sec-gap" d="${line(A, q)}${line(B, [...q].reverse()).replace('M', 'L')}Z"/>`; for (const q of runs(i => B[i] === B[i])) g += `<path class="sec-b" d="${line(B, q)}"/>`; }
  for (const q of ra) g += `<path class="sec-a" d="${line(A, q)}"/>`;
  const { gap, i } = widestGap(s);
  if (gapLabel && gap > Math.max(.3, (hi0 - lo0) * .02)) {            // the label stands clear of the ground beside it
    const x = X(i), near = Math.ceil(70 / ((r - l) / s.n)); let top = m; for (let k = Math.max(0, i - near); k <= Math.min(s.n, i + near); k++) for (const row of s.rows) if (row[k] === row[k]) top = Math.min(top, Y(row[k]));
    top = Math.max(t - 4, top - 12); g += `<path class="sec-mark" d="M${f(x)} ${f(Y(A[i]))}V${f(Y(B[i]))}"/><path class="sec-lead" d="M${f(x)} ${f(Math.min(Y(A[i]), Y(B[i])) - 3)}V${f(top)}"/><text class="sec-tag" x="${f(Math.min(r - 48, Math.max(l + 48, x)))}" y="${f(top - 5)}" text-anchor="middle">${gap.toFixed(1)} m apart</text>`;
  }
  g += `<text class="sec-end" x="${l}" y="18">${ends[0]}</text><text class="sec-end" x="${r}" y="18" text-anchor="end">${ends[1]}</text><g class="sec-read"></g>`;
  svg.innerHTML = g;
  return { X, Y, l, r, t, m, times: ((m - t) / (hi - lo)) / ((r - l) / s.len) };
}
// Reading line at a screen x inside the svg. Returns the sample's index, or -1 when it is cleared.
// `span` is a stretch [i, j] being measured: it is drawn as a straight line between the two points.
export function readSection(svg, s, k, x, span = null) {
  const g = svg.querySelector('.sec-read'); if (!g || !k) return -1;
  const [p, q] = span || [], y = i => s.rows[0][i], hold = span && y(p) === y(p) && y(q) === y(q) ? `<path class="sec-span" d="M${k.X(p).toFixed(1)} ${k.Y(y(p)).toFixed(1)}L${k.X(q).toFixed(1)} ${k.Y(y(q)).toFixed(1)}"/>${[p, q].map(i => `<circle class="sec-dot0" cx="${k.X(i).toFixed(1)}" cy="${k.Y(y(i)).toFixed(1)}" r="5"/>`).join('')}` : '';
  if (x === null) { g.innerHTML = hold; return -1; }
  const i = Math.round(Math.min(1, Math.max(0, (x - k.l) / (k.r - k.l))) * s.n), px = k.X(i).toFixed(1);
  g.innerHTML = hold + `<path class="sec-mark" d="M${px} ${k.t - 6}V${k.m}"/>` + s.rows.map((row, n) => row[i] === row[i] ? `<circle class="sec-dot${n}" cx="${px}" cy="${k.Y(row[i]).toFixed(1)}" r="4.5"/>` : '').reverse().join('');
  return i;
}
export function sectionCsv(s, names, place, crs = '') {
  const q = v => /[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v, out = [['distance_m', ...['easting_m', 'northing_m'].map(h => crs ? `${h} (${crs})` : h), ...names.map(n => `${n} elevation_m`)].map(q).join(',')];
  for (let i = 0; i <= s.n; i++) { const [e, n] = place(...s.at(i)); out.push([(i * s.step).toFixed(2), e.toFixed(2), n.toFixed(2), ...s.rows.map(r => r[i] === r[i] ? r[i].toFixed(2) : '')].join(',')); }
  return out.join('\r\n') + '\r\n';
}
