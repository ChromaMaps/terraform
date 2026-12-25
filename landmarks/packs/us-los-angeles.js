import * as THREE from 'three';
import { signMesh } from '../helpers.js?v=5.20.0';

const STONE = { r: .62, m: .03 }, GLASS = { r: .16, m: .28 }, METAL = { r: .24, m: .72 }, COPPER = { r: .42, m: .34 };

export function build(key, add, extraSigns) {
  if (key === 'us_bank_tower') {
    const gran = 0xd6cfc2, glass = 0x2e4554, crown = 0x3b586d;
    // Iconic stepped cylindrical & notched-square granite/glass tower rising to 310.3 m crown ring.
    for (const [r, y0, y1] of [[28, 0, 170], [23, 170, 236], [18, 236, 286], [14.5, 286, 304]]) {
      add(new THREE.CylinderGeometry(r, r, y1 - y0, 16), 0, (y0 + y1) / 2, 0, gran, STONE);
      add(new THREE.BoxGeometry(r * 1.55, y1 - y0 - 2, r * 1.55), 0, (y0 + y1) / 2, 0, glass, GLASS);
    }
    // Signature cylindrical glass crown parapet ring (304..310.3 m) carrying opposing 75-ft white "us bank" logos.
    add(new THREE.CylinderGeometry(14.8, 14.8, 6.3, 24), 0, 307.15, 0, crown, GLASS);
    if (extraSigns) {
      for (const a of [0, Math.PI]) {
        const ub = signMesh('us bank', 21.0, 4.4, {
          color: '#ffffff', emblem: 'usbank',
          font: '800 96px "Inter Tight","Segoe UI",sans-serif',
          curveRadius: 14.96, lit: 0.58,
        });
        if (!ub) continue;
        ub.position.set(Math.sin(a) * 14.96, 307.15, Math.cos(a) * 14.96);
        ub.rotation.y = a;
        extraSigns.push(ub);
      }
    }
    return true;
  }

  if (key === 'disney_hall') {
    const steel = 0xe8edf2, bright = 0xd4dce3, shade = 0xbec7cf, glass = 0x3f6478;
    const STEEL = { r: .24, m: .26 };
    // Compact inner auditorium core wrapped tightly by bright sweeping brushed stainless-steel sails (42.0 m).
    add(new THREE.BoxGeometry(46, 18, 44), 0, 9, 0, shade, STEEL);
    const makeSail = (r, thick, h, arc) => {
      const sh = new THREE.Shape();
      const segs = 12;
      for (let i = 0; i <= segs; i++) {
        const a = (i / segs) * arc;
        const px = Math.cos(a) * r, py = Math.sin(a) * r;
        if (i === 0) sh.moveTo(px, py); else sh.lineTo(px, py);
      }
      for (let i = segs; i >= 0; i--) {
        const a = (i / segs) * arc;
        sh.lineTo(Math.cos(a) * (r - thick), Math.sin(a) * (r - thick));
      }
      sh.closePath();
      const g = new THREE.ExtrudeGeometry(sh, { depth: h, bevelEnabled: false });
      g.rotateX(-Math.PI / 2);
      g.translate(0, -h / 2, 0);
      return g;
    };
    for (const [x, y, z, r, h, rx, ry, rz, aLen, col] of [
      [-12, 17, 12, 24, 30, -0.15, 0.35, 0.14, 1.9, steel],
      [12, 19, 12, 23, 33, -0.14, -0.85, -0.16, 1.9, bright],
      [-12, 16, -12, 24, 29, 0.15, 2.2, 0.12, 1.9, bright],
      [12, 18, -12, 22, 31, 0.14, -2.4, -0.14, 1.9, steel],
      [0, 23, 0, 18, 34, 0.09, 0.8, 0.10, 2.3, steel],
      [4, 21, 4, 20, 30, -0.11, -2.0, 0.08, 2.0, bright],
    ]) {
      const sail = makeSail(r, 1.8, h, aLen);
      sail.rotateX(rx); sail.rotateY(ry); sail.rotateZ(rz);
      add(sail, x, y, z, col, STEEL);
    }
    add(new THREE.BoxGeometry(24, 12, 6), -12, 6, 26, glass, GLASS);
    return true;
  }

  if (key === 'griffith_observatory') {
    const white = 0xeeece4, copper = 0x457365, dark = 0x3b444b;
    // Broad symmetrical white Art Deco hilltop terrace with three iconic copper domes (21.0 m).
    add(new THREE.BoxGeometry(86, 8.5, 22), 0, 4.25, 0, white, STONE);
    add(new THREE.BoxGeometry(30, 10.5, 42), 0, 5.25, -6, white, STONE);
    // Central planetarium dome (21.0 m) + flanking east/west telescope domes (16.5 m).
    add(new THREE.CylinderGeometry(11.5, 12.0, 2.0, 24), 0, 11.0, -4, dark, STONE);
    add(new THREE.SphereGeometry(11.0, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.5), 0, 10.0, -4, copper, COPPER);
    for (const sx of [-36, 36]) {
      add(new THREE.CylinderGeometry(7.2, 7.6, 10.0, 18), sx, 5.0, 0, white, STONE);
      add(new THREE.SphereGeometry(6.8, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.5), sx, 9.7, 0, copper, COPPER);
    }
    // Carved Art Deco "GRIFFITH OBSERVATORY" frieze lettering flush on the main north entrance parapet (-Z = -27.15).
    if (extraSigns) {
      const go = signMesh('GRIFFITH OBSERVATORY', 24.0, 1.8, {
        color: '#4f4c45', font: '700 66px "Inter Tight","Segoe UI",sans-serif',
        letterSpacing: 6, lit: 0.08,
      });
      if (go) { go.position.set(0, 9.2, -27.16); go.rotation.y = Math.PI; extraSigns.push(go); }
    }
    return true;
  }

  if (key === 'capitol_records') {
    const white = 0xebe7df, glass = 0x2c485a, steel = 0xd4dce0;
    // Rectangular two-storey lobby base + 13-storey circular stacked-vinyl cylinder (34 m) + 12 m needle spire (46.0 m).
    add(new THREE.BoxGeometry(34, 6.5, 34), 0, 3.25, 0, white, STONE);
    add(new THREE.CylinderGeometry(12.2, 12.2, 27.5, 28), 0, 20.25, 0, glass, GLASS);
    for (let y = 9; y <= 33.5; y += 2.6) {
      add(new THREE.CylinderGeometry(13.6, 13.6, 0.75, 28), 0, y, 0, white, STONE);
    }
    add(new THREE.CylinderGeometry(3.2, 4.0, 2.5, 16), 0, 35.25, 0, white, STONE);
    add(new THREE.CylinderGeometry(0.28, 0.75, 9.5, 8), 0, 41.25, 0, steel, METAL);
    return true;
  }

  return false;
}
