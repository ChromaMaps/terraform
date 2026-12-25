import * as THREE from 'three';
import { GLASS, STEEL, TURF, signMesh, clockDialMat } from './helpers.js?v=5.17.0';

export function buildAPAC(key, add, extraSigns) {
  if (key === 'globe') {
    // Entrance fountain and Universal Studios globe at OSM sculpture node 4934746243.
    add(new THREE.CylinderGeometry(6,6.5,.9,40),0,.3,0,0x958772);
    add(new THREE.CylinderGeometry(5.7,5.7,.2,40),0,.82,0,0x3595ab);
    add(new THREE.CylinderGeometry(1.5,2,2.5,20),0,1.6,0,0x647787);
    add(new THREE.SphereGeometry(4.7,48,32),0,7,0,0x126593);
    for(let i=0;i<10;i++) add(new THREE.TorusGeometry(4.72,.055,5,48).rotateY(i*Math.PI/10),0,7,0,0xbcd2d5);
    for(let i=-3;i<=3;i++) add(new THREE.TorusGeometry(Math.sqrt(4.72**2-(i*1.15)**2),.06,5,48).rotateX(Math.PI/2),0,7+i*1.15,0,0xbcd2d5);
    add(new THREE.TorusGeometry(4.98,.42,10,60).rotateX(Math.PI/2).rotateZ(.22),0,7,0,0xd6af63, { r: 0.28, m: 0.65 });
    // Iconic orbiting golden "UNIVERSAL" curved lettering tilted along the equatorial band.
    if (extraSigns) {
      const grp = new THREE.Group();
      grp.position.set(0, 7, 0);
      grp.rotation.z = 0.22;
      for (const a of [0, Math.PI]) {
        const u = signMesh('UNIVERSAL', 11.4, 1.45, {
          color: '#f6d978', font: '900 112px Georgia, "Times New Roman", serif',
          letterSpacing: 14, curveRadius: 5.55, lit: 0.42,
        });
        if (!u) continue;
        u.position.set(Math.sin(a) * 5.55, 0, Math.cos(a) * 5.55);
        u.rotation.y = a;
        grp.add(u);
      }
      if (grp.children.length) extraSigns.push(grp);
    }
  } else if (key === 'sky_tower_ak') {
    // Auckland Sky Tower: 328 m fluted concrete shaft, 8 flaring base fins, multi-tier sky pods & red/white mast.
    const concrete = 0xd9d8d3, trim = 0xc1c4c7, glassCol = 0x234c60, red = 0xc0392b, white = 0xf0f1f2;
    add(new THREE.CylinderGeometry(16, 20, 10, 24), 0, 5, 0, concrete);
    add(new THREE.CylinderGeometry(5.6, 8.2, 186, 16), 0, 93, 0, concrete);
    // Eight iconic flaring vertical concrete buttress ribs anchoring the shaft base.
    for (let k = 0; k < 8; k++) {
      const a = k * Math.PI / 4;
      const g = new THREE.BoxGeometry(1.9, 54, 6.2).rotateY(-a);
      add(g, Math.cos(a) * 9.8, 27, Math.sin(a) * 9.8, trim);
    }
    // Lower Sky Deck / Orbit 360° restaurant pod (186–205 m) + vertical glass mullions.
    add(new THREE.CylinderGeometry(12.2, 8.4, 5.5, 24), 0, 186.5, 0, concrete);
    add(new THREE.CylinderGeometry(13.0, 12.2, 11.5, 24), 0, 195, 0, glassCol, GLASS);
    for (let k = 0; k < 12; k++) {
      const a = k * Math.PI / 6;
      add(new THREE.BoxGeometry(0.45, 11.8, 0.9).rotateY(-a), Math.cos(a) * 12.8, 195, Math.sin(a) * 12.8, white, STEEL);
    }
    add(new THREE.CylinderGeometry(13.6, 13.6, 2.4, 24), 0, 201.8, 0, white);
    // Upper Sky Tower observation collar & viewing deck (214–224 m).
    add(new THREE.CylinderGeometry(9.2, 10.6, 5.5, 24), 0, 212, 0, glassCol, GLASS);
    add(new THREE.CylinderGeometry(10.8, 11.6, 5.5, 24), 0, 218.5, 0, concrete);
    add(new THREE.CylinderGeometry(7.2, 10.2, 4.5, 24), 0, 223.5, 0, trim);
    // Steel communication mast with alternating white & red aviation bands rising to 328 m.
    add(new THREE.CylinderGeometry(1.1, 2.6, 36, 12), 0, 243, 0, white, STEEL);
    add(new THREE.CylinderGeometry(0.85, 1.1, 22, 10), 0, 272, 0, red, STEEL);
    add(new THREE.CylinderGeometry(0.55, 0.85, 22, 8), 0, 294, 0, white, STEEL);
    add(new THREE.CylinderGeometry(0.32, 0.55, 16, 8), 0, 313, 0, red, STEEL);
    add(new THREE.CylinderGeometry(0.16, 0.32, 11, 6), 0, 326, 0, white, STEEL);
  } else if (key === 'sydney_opera') {
    // Sydney Opera House: stepped pink-granite Bennelong Point podium & sweeping spherical Utzon vaulted ceramic shells (65 m).
    const granite = 0xcbb49e, step = 0xbaa28c, shell = 0xf6f3ec, bronze = 0x3b4852, bearing = -0.18;
    const rot = g => g.rotateY(bearing);
    // Multi-tiered pink-granite Bennelong Point podium & monumental south forecourt stairs.
    add(rot(new THREE.BoxGeometry(108, 9, 148).translate(0, 4.5, -2)), 0, 0, 0, granite, { r: 0.66, m: 0.03 });
    add(rot(new THREE.BoxGeometry(114, 4.5, 28).translate(0, 2.25, 78)), 0, 0, 0, step, { r: 0.68, m: 0.03 });
    add(rot(new THREE.BoxGeometry(102, 6.8, 16).translate(0, 3.4, 68)), 0, 0, 0, granite, { r: 0.66, m: 0.03 });
    add(rot(new THREE.BoxGeometry(96, 9.0, 10).translate(0, 4.5, 61)), 0, 0, 0, step, { r: 0.68, m: 0.03 });
    // Doubly-curved spherical Utzon vault shell: wide vaulted arch billowing upward along a true spherical curve to a crisp crest.
    const sail = (w, h, d, sx, sy, sz, flip = 1) => {
      const segs = 14, rows = 10, pos = [], idx = [];
      for (const wall of [0, 1]) {
        const base = pos.length / 3;
        const inset = wall === 0 ? 1.0 : 0.92;
        for (let r = 0; r <= rows; r++) {
          const v = r / rows; // 0 = rear base pin, 1 = billowing front vault edge
          const archSweep = Math.sin(v * Math.PI * 0.52); // spherical rise curve
          const fwd = Math.sin(v * Math.PI * 0.5) * d * flip;
          for (let i = 0; i <= segs; i++) {
            const u = -1 + 2 * i / segs; // -1..1 across arch mouth
            const au = Math.abs(u);
            // Smooth pointed-arch cross section (broad bell vault rising to a clean gothic ridge crest).
            const halfSpan = (w * 0.5) * (0.20 + 0.80 * Math.pow(v, 0.55)) * inset;
            const x = u * halfSpan;
            const archProfile = Math.cos(au * Math.PI * 0.48) * (1 - 0.14 * au);
            const y = h * archSweep * Math.pow(Math.max(0.001, archProfile), 0.78) * inset;
            const z = fwd - flip * d * 0.32 * Math.pow(au, 1.6) * v + (wall === 1 ? -0.9 * flip : 0);
            pos.push(x, y, z);
          }
        }
        const stride = segs + 1;
        for (let r = 0; r < rows; r++) for (let i = 0; i < segs; i++) {
          const a = base + r * stride + i, b = a + 1, c = a + stride, dd = c + 1;
          if (wall === 0) idx.push(a, b, c, b, dd, c);
          else idx.push(a, c, b, b, c, dd);
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setIndex(idx);
      g.computeVertexNormals();
      return g.translate(sx, sy, sz);
    };
    const addHall = (cx, clusters) => {
      for (const [w, h, d, z, flip] of clusters) {
        add(rot(sail(w, h, d, cx, 9, z, flip)), 0, 0, 0, shell, { r: 0.34, m: 0.06 });
        // Recessed arched bronze-glass curtain mouth tucked cleanly inside the open shell front (always above podium y=9).
        const sh = new THREE.Shape();
        sh.absarc(0, 0, 1, 0, Math.PI, false);
        sh.closePath();
        const mouth = new THREE.ExtrudeGeometry(sh, { depth: 1.6, bevelEnabled: false });
        mouth.translate(0, 0, -0.8);
        mouth.scale(w * 0.36, h * 0.44, 1);
        add(rot(mouth.translate(cx, 9, z + flip * d * 0.68)), 0, 0, 0, bronze, GLASS);
      }
    };
    // Concert Hall (west, peak ~65 m) — four nested billowing harbor-facing shells + counter-shell rear vaults.
    addHall(-23, [[42, 56, 30, -28, -1], [38, 46, 28, -4, -1], [32, 35, 24, 18, -1], [24, 24, 19, 36, -1], [36, 36, 24, -42, 1]]);
    // Joan Sutherland Theatre (east, peak ~55 m) — four nested shells + counter-shell rear vault.
    addHall(24, [[36, 48, 27, -24, -1], [33, 40, 25, -2, -1], [28, 30, 21, 18, -1], [21, 21, 17, 34, -1], [31, 30, 22, -38, 1]]);
    // Bennelong Restaurant twin foreground shells (SW terrace).
    add(rot(sail(22, 21, 17, -34, 9, 48, 1)), 0, 0, 0, shell, { r: 0.34, m: 0.06 });
    add(rot(sail(16, 15, 13, -24, 9, 56, 1)), 0, 0, 0, shell, { r: 0.34, m: 0.06 });
  } else if (key === 'sydney_harbour') {
    // Sydney Harbour Bridge: iconic 503 m steel through-arch, twin granite pylons (89 m) & deck (134 m peak).
    const steel = 0x6f7a82, stone = 0xb8b2a6, deckCol = 0x4b5156, bearing = -0.33;
    const rot = g => g.rotateY(bearing);
    const span = 500, deckY = 49, archRise = 85, halfW = 24;
    // Main road/rail deck running along local Z.
    add(rot(new THREE.BoxGeometry(halfW * 2, 4.5, span + 140).translate(0, deckY, 0)), 0, 0, 0, deckCol, STEEL);
    // Four iconic grey granite pylons framing the main arch.
    for (const sz of [-1, 1]) {
      for (const sx of [-1, 1]) {
        add(rot(new THREE.BoxGeometry(16, 89, 26).translate(sx * (halfW + 3), 44.5, sz * (span / 2 + 12))), 0, 0, 0, stone);
      }
      add(rot(new THREE.BoxGeometry(halfW * 2 + 22, 12, 22).translate(0, deckY + 12, sz * (span / 2 + 12))), 0, 0, 0, stone);
    }
    // Parabolic lower & upper steel arch chords + cross-bracing + vertical deck hangers.
    const strut = (ax, ay, az, bx, by, bz, r, c) => {
      const v = new THREE.Vector3(bx - ax, by - ay, bz - az), len = v.length();
      const g = new THREE.CylinderGeometry(r, r, len, 6);
      g.applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.normalize())));
      add(rot(g.translate((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2)), 0, 0, 0, c, STEEL);
    };
    const N = 16;
    for (const sx of [-1, 1]) {
      const x = sx * (halfW - 1.5);
      for (let i = 0; i < N; i++) {
        const t0 = -1 + 2 * i / N, t1 = -1 + 2 * (i + 1) / N;
        const z0 = t0 * (span / 2), z1 = t1 * (span / 2);
        const y0 = 14 + (archRise + deckY - 14 - 22) * (1 - t0 * t0);
        const y1 = 14 + (archRise + deckY - 14 - 22) * (1 - t1 * t1);
        const d0 = 26 - 12 * (1 - t0 * t0), d1 = 26 - 12 * (1 - t1 * t1);
        strut(x, y0, z0, x, y1, z1, 1.9, steel);
        strut(x, y0 + d0, z0, x, y1 + d1, z1, 1.9, steel);
        strut(x, y0, z0, x, y0 + d0, z0, 1.2, steel);
        strut(x, y0, z0, x, y1 + d1, z1, 1.0, steel);
        if (y0 > deckY + 2 && i > 0 && i < N) strut(x, deckY + 2, z0, x, y0, z0, 0.7, steel);
      }
    }
    // Cross braces between the two arch ribs.
    for (let i = 1; i < N; i++) {
      const t = -1 + 2 * i / N, z = t * (span / 2);
      const y = 14 + (archRise + deckY - 14 - 22) * (1 - t * t);
      const d = 26 - 12 * (1 - t * t);
      if (y + d > deckY + 14) strut(-halfW + 1.5, y + d, z, halfW - 1.5, y + d, z, 1.0, steel);
    }
  } else if (key === 'tokyo_tower') {
    // Tokyo Tower: 333 m international-orange & white tapered lattice tower with Main & Top Decks.
    const orange = 0xd94326, white = 0xf0f1f0, glass = 0x26485c;
    // FootTown 4-storey base podium.
    add(new THREE.BoxGeometry(58, 18, 58), 0, 9, 0, white);
    // Alternating orange & white tapered 4-leg truss bands up to 285 m.
    const bands = [[0, 48, 46, 30, white], [48, 98, 30, 20, orange], [98, 146, 20, 13.5, white],
      [146, 198, 13.5, 9.5, orange], [198, 246, 9.5, 6.2, white], [246, 285, 6.2, 3.6, orange]];
    const strut = (ax, ay, az, bx, by, bz, r, c) => {
      const v = new THREE.Vector3(bx - ax, by - ay, bz - az), len = v.length();
      const g = new THREE.CylinderGeometry(r, r * 1.05, len, 6);
      g.applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.normalize())));
      add(g, (ax + bx) / 2, (ay + by) / 2, (az + bz) / 2, c, STEEL);
    };
    for (const [y0, y1, r0, r1, col] of bands) {
      for (let k = 0; k < 4; k++) {
        const a = Math.PI / 4 + k * Math.PI / 2, na = Math.PI / 4 + ((k + 1) % 4) * Math.PI / 2;
        const ax = Math.cos(a) * r0, az = Math.sin(a) * r0;
        const bx = Math.cos(a) * r1, bz = Math.sin(a) * r1;
        const nx0 = Math.cos(na) * r0, nz0 = Math.sin(na) * r0;
        const nx1 = Math.cos(na) * r1, nz1 = Math.sin(na) * r1;
        strut(ax, y0, az, bx, y1, bz, y0 < 150 ? 1.5 : 0.9, col);
        strut(bx, y1, bz, nx1, y1, nz1, 0.8, col);
        strut(ax, y0, az, nx1, y1, nz1, 0.65, col);
        strut(nx0, y0, nz0, bx, y1, bz, 0.65, col);
      }
    }
    // Central elevator core.
    add(new THREE.CylinderGeometry(3.2, 4.2, 150, 8), 0, 75, 0, orange, STEEL);
    // Main Deck (150 m) & Top Deck (250 m).
    add(new THREE.BoxGeometry(26, 12, 26), 0, 150, 0, white);
    add(new THREE.BoxGeometry(27, 5, 27), 0, 150, 0, glass, GLASS);
    add(new THREE.BoxGeometry(15, 10, 15), 0, 250, 0, white);
    add(new THREE.BoxGeometry(15.6, 4.2, 15.6), 0, 250, 0, glass, GLASS);
    // Upper antenna spire (285–333 m).
    add(new THREE.CylinderGeometry(0.45, 2.2, 48, 8), 0, 309, 0, white, STEEL);
    add(new THREE.CylinderGeometry(0.4, 1.3, 18, 8), 0, 322, 0, orange, STEEL);
  } else if (key === 'tokyo_skytree') {
    // Tokyo Skytree: 634 m open-lattice white/pale-blue diagrid exoskeleton wrapping a slim concrete core.
    const white = 0xe8eff4, steel = 0xbecfd9, core = 0xd2dbe2, glass = 0x224a5e;
    const strut = (ax, ay, az, bx, by, bz, r, c) => {
      const v = new THREE.Vector3(bx - ax, by - ay, bz - az), len = v.length();
      const g = new THREE.CylinderGeometry(r, r * 1.04, len, 5);
      g.applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.normalize())));
      add(g, (ax + bx) / 2, (ay + by) / 2, (az + bz) / 2, c, STEEL);
    };
    // Slim central seismic-damping concrete shaft running full structural height.
    add(new THREE.CylinderGeometry(5.2, 8.5, 495, 16), 0, 247.5, 0, core);
    // Open triangular-to-circular diagrid steel exoskeleton (12 ribs smoothly morphing triangle -> circle).
    const levels = [0, 48, 102, 160, 222, 285, 340, 395, 445, 495];
    const radAt = y => {
      const t = y / 495;
      return 34 * Math.pow(1 - t, 1.38) + 12.2 * (1 - Math.pow(1 - t, 1.38));
    };
    const ringPt = (k, y) => {
      const a = k / 12 * Math.PI * 2;
      const triWeight = Math.pow(Math.max(0, 1 - y / 330), 1.4);
      const tri = 1 + 0.19 * Math.cos(3 * a); // rounded equilateral triangle at base -> circle above 330 m
      const r = radAt(y) * (1 - triWeight + triWeight * tri);
      return [Math.cos(a) * r, y, Math.sin(a) * r];
    };
    for (let li = 0; li < levels.length - 1; li++) {
      const y0 = levels[li], y1 = levels[li + 1];
      const thick = li < 3 ? 1.15 : li < 6 ? 0.85 : 0.65;
      const brace = thick * 0.55;
      for (let k = 0; k < 12; k++) {
        const nk = (k + 1) % 12;
        const p0 = ringPt(k, y0), p1 = ringPt(k, y1);
        const q0 = ringPt(nk, y0), q1 = ringPt(nk, y1);
        strut(p0[0], p0[1], p0[2], p1[0], p1[1], p1[2], thick, white);
        strut(p1[0], p1[1], p1[2], q1[0], q1[1], q1[2], brace * 1.1, steel);
        strut(p0[0], p0[1], p0[2], q1[0], q1[1], q1[2], brace, white);
        if (li < 7) strut(q0[0], q0[1], q0[2], p1[0], p1[1], p1[2], brace * 0.85, steel);
      }
    }
    // Iconic 3-tier Tembo Deck (340–362 m) with wrap-around glass & structural collar.
    add(new THREE.CylinderGeometry(24.5, 16.5, 8, 28), 0, 342, 0, white, STEEL);
    add(new THREE.CylinderGeometry(25.2, 24.5, 11, 28), 0, 351.5, 0, glass, GLASS);
    for (let k = 0; k < 12; k++) {
      const a = k / 12 * Math.PI * 2;
      add(new THREE.BoxGeometry(0.55, 11.4, 1.0).rotateY(-a), Math.cos(a) * 25.0, 351.5, Math.sin(a) * 25.0, white, STEEL);
    }
    add(new THREE.CylinderGeometry(16.8, 24.6, 8, 28), 0, 361, 0, steel, STEEL);
    // Helical glass Tembo Galleria tube (445–456 m).
    add(new THREE.CylinderGeometry(17.8, 15.8, 10, 28), 0, 449, 0, glass, GLASS);
    add(new THREE.CylinderGeometry(15.2, 18.2, 4.5, 28), 0, 456, 0, white, STEEL);
    // Slender stepped steel gain-tower broadcasting spire (495–634 m).
    add(new THREE.CylinderGeometry(5.2, 7.6, 48, 16), 0, 519, 0, steel, STEEL);
    add(new THREE.CylinderGeometry(3.2, 5.2, 46, 12), 0, 566, 0, white, STEEL);
    add(new THREE.CylinderGeometry(1.1, 3.0, 45, 10), 0, 611.5, 0, white, STEEL);
  } else return false;
  return true;
}
