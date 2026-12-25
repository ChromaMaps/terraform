import * as THREE from 'three';

const STONE = { r: .64, m: .03 }, GLASS = { r: .16, m: .28 }, METAL = { r: .32, m: .54 };

function oriented(add, rad) {
  const c = Math.cos(rad), s = Math.sin(rad);
  return (geo, x, y, z, color, mat) => {
    geo.rotateY(rad);
    add(geo, x * c + z * s, y, -x * s + z * c, color, mat);
  };
}

export function build(key, add) {
  if (key === 'salesforce_tower') {
    const glass = 0x7ba4ba, silver = 0xd6dee4, crown = 0xe6edf2;
    // Sleek smoothly tapering curved-corner glass obelisk (24 m radius base -> 16 m crown, 326.1 m).
    const prof = [
      new THREE.Vector2(25.5, 0),
      new THREE.Vector2(25.5, 60),
      new THREE.Vector2(24.0, 160),
      new THREE.Vector2(21.0, 250),
      new THREE.Vector2(17.5, 300),
      new THREE.Vector2(15.2, 326.1),
      new THREE.Vector2(0.01, 326.1),
    ];
    add(new THREE.LatheGeometry(prof, 16), 0, 0, 0, glass, GLASS);
    // Horizontal brushed-aluminum sunshade bands & bright perforated upper crown.
    for (let y = 24; y < 292; y += 22) {
      const r = 25.8 - Math.max(0, y - 60) / 266 * 8.8;
      add(new THREE.CylinderGeometry(r, r, 1.3, 16), 0, y, 0, silver, METAL);
    }
    add(new THREE.CylinderGeometry(15.4, 17.8, 28, 16), 0, 312.1, 0, crown, METAL);
    return true;
  }

  if (key === 'coit_tower') {
    const white = 0xe8e4db, dark = 0x384148;
    // Square observation plaza base + fluted Art Deco white concrete cylinder (64.0 m).
    add(new THREE.BoxGeometry(22, 6, 22), 0, 3, 0, white, STONE);
    add(new THREE.CylinderGeometry(5.6, 6.6, 48, 20), 0, 30, 0, white, STONE);
    add(new THREE.CylinderGeometry(4.8, 5.2, 6.5, 16), 0, 57.25, 0, dark, GLASS);
    add(new THREE.CylinderGeometry(5.5, 5.6, 3.5, 20), 0, 62.25, 0, white, STONE);
    return true;
  }

  if (key === 'sf_ferry_building') {
    const put = oriented(add, 0.72); // Embarcadero shoreline bearing
    const sand = 0xd6ceb9, trim = 0xb5ac97, dark = 0x3b444c, dial = 0xf4efe2;
    // Long 200 m Beaux-Arts arcade nave facing Market Street.
    put(new THREE.BoxGeometry(24, 19, 196), 0, 9.5, 0, sand, STONE);
    put(new THREE.BoxGeometry(25.2, 2.2, 198), 0, 19.6, 0, trim, STONE);
    // 74.7 m central Giralda-inspired clock tower + lantern + finial.
    put(new THREE.BoxGeometry(11.5, 54, 11.5), 0, 27, 0, sand, STONE);
    for (const [dx, dz, ry] of [[5.9, 0, Math.PI / 2], [-5.9, 0, -Math.PI / 2], [0, 5.9, 0], [0, -5.9, Math.PI]]) {
      put(new THREE.CylinderGeometry(3.2, 3.2, 0.3, 18).rotateX(Math.PI / 2).rotateY(ry), dx, 46, dz, dial, STONE);
    }
    put(new THREE.BoxGeometry(9.2, 12, 9.2), 0, 60, 0, trim, STONE);
    put(new THREE.CylinderGeometry(3.2, 4.4, 5.5, 12), 0, 68.75, 0, sand, STONE);
    put(new THREE.ConeGeometry(2.8, 3.2, 12), 0, 73.1, 0, dark, METAL);
    return true;
  }

  if (key === 'palace_fine_arts') {
    const ochre = 0xd6ad84, terra = 0xba8460, dark = 0x4b4036;
    // Monumental 49.4 m classical ochre rotunda with 8 double Corinthian piers + hemisphere dome.
    add(new THREE.CylinderGeometry(18.5, 19.8, 2.5, 24), 0, 1.25, 0, ochre, STONE);
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4;
      add(new THREE.CylinderGeometry(1.4, 1.6, 26, 10), Math.cos(a) * 16.5, 15.5, Math.sin(a) * 16.5, ochre, STONE);
    }
    add(new THREE.CylinderGeometry(18.8, 18.8, 5.5, 24), 0, 31.25, 0, terra, STONE);
    const dome = new THREE.SphereGeometry(16.8, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.5);
    dome.scale(1, 0.92, 1);
    add(dome, 0, 34.0, 0, ochre, STONE);
    add(new THREE.BoxGeometry(10, 8, 10), 0, 5.2, 0, dark, STONE);
    // Flanking curved classical semicircular pergola colonnade with continuous entablature behind the rotunda.
    const rCol = 36, segs = 14, a0 = -0.52 * Math.PI, a1 = 0.52 * Math.PI;
    for (let i = 0; i <= segs; i++) {
      const a = a0 + (i / segs) * (a1 - a0);
      add(new THREE.CylinderGeometry(1.05, 1.2, 17, 10), Math.sin(a) * rCol, 8.5, -Math.cos(a) * rCol, ochre, STONE);
    }
    const sh = new THREE.Shape();
    for (let i = 0; i <= 20; i++) {
      const a = a0 + (i / 20) * (a1 - a0);
      const px = Math.sin(a) * (rCol + 2.2), py = Math.cos(a) * (rCol + 2.2);
      if (i === 0) sh.moveTo(px, py); else sh.lineTo(px, py);
    }
    for (let i = 20; i >= 0; i--) {
      const a = a0 + (i / 20) * (a1 - a0);
      sh.lineTo(Math.sin(a) * (rCol - 2.2), Math.cos(a) * (rCol - 2.2));
    }
    sh.closePath();
    const beam = new THREE.ExtrudeGeometry(sh, { depth: 3.4, bevelEnabled: false });
    beam.rotateX(-Math.PI / 2);
    add(beam, 0, 17.0, 0, terra, STONE);
    return true;
  }

  return false;
}
