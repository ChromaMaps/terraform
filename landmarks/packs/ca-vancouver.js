import * as THREE from 'three';

const STONE = { r: .64, m: .03 };
const GLASS = { r: .18, m: .26 };
const METAL = { r: .30, m: .58 };
const COPPER = { r: .42, m: .34 };
const VAN_GRID = 36 * Math.PI / 180;

function oriented(add, rad) {
  const c = Math.cos(rad), s = Math.sin(rad);
  return (geo, x, y, z, color, mat) => {
    geo.rotateY(rad);
    add(geo, x * c + z * s, y, -x * s + z * c, color, mat);
  };
}

export function build(key, add) {
  if (key === 'science_world') {
    const conc = 0xd6d2c9, glass = 0x2a4d60, steel = 0xcfd7dd, trim = 0x5c6870;
    // Waterfront exhibition podium & curved promenade collar.
    add(new THREE.CylinderGeometry(31, 34, 9.5, 24), 0, 4.75, 0, conc, STONE);
    add(new THREE.CylinderGeometry(28, 29, 5.2, 24), 0, 12.1, 0, glass, GLASS);
    add(new THREE.BoxGeometry(58, 9.0, 24), 14, 4.5, 0, conc, STONE);
    add(new THREE.BoxGeometry(48, 4.2, 24.6), 14, 6.2, 0, glass, GLASS);
    // Iconic 47 m faceted geodesic aluminum-and-glass sphere (R = 17.5 m, center y = 29.5 m -> top 47.0 m).
    add(new THREE.IcosahedronGeometry(17.5, 2), 0, 29.5, 0, steel, { r: .26, m: .65 });
    add(new THREE.CylinderGeometry(16.2, 19.5, 4.0, 18), 0, 14.5, 0, trim, METAL);
    return true;
  }

  if (key === 'harbour_centre') {
    const put = oriented(add, VAN_GRID);
    const conc = 0xc9c2b6, dark = 0x354856, rim = 0xe8e5dd, steel = 0xc6ced4, red = 0xc93b2e;
    // Lower Spencer department store heritage base + rectangular concrete shaft (y = 0..140 m).
    put(new THREE.BoxGeometry(46, 22, 42), 0, 11, 0, conc, STONE);
    put(new THREE.BoxGeometry(36, 118, 32), 0, 81, 0, conc, STONE);
    for (let x = -12; x <= 12; x += 6) put(new THREE.BoxGeometry(3.2, 114, 32.5), x, 80, 0, dark, GLASS);
    for (let z = -10; z <= 10; z += 5) put(new THREE.BoxGeometry(36.5, 114, 2.6), 0, 80, z, dark, GLASS);
    // Circular core drum & iconic cantilevered revolving UFO Lookout deck (y = 140..153 m).
    put(new THREE.CylinderGeometry(9.5, 10.5, 7.0, 20), 0, 143.5, 0, conc, STONE);
    const saucer = [
      new THREE.Vector2(9.2, 0.0),
      new THREE.Vector2(21.0, 2.2),
      new THREE.Vector2(22.2, 4.2),
      new THREE.Vector2(21.0, 6.6),
      new THREE.Vector2(11.0, 8.2),
      new THREE.Vector2(6.0, 8.6),
    ];
    put(new THREE.LatheGeometry(saucer, 28), 0, 145.0, 0, rim, STONE);
    put(new THREE.CylinderGeometry(21.4, 22.0, 2.5, 28), 0, 149.2, 0, dark, GLASS);
    // Slender broadcast spire reaching exact 177.0 m.
    put(new THREE.CylinderGeometry(1.1, 2.2, 12.0, 12), 0, 159.0, 0, steel, METAL);
    put(new THREE.CylinderGeometry(0.32, 0.95, 12.0, 10), 0, 171.0, 0, red, METAL);
    return true;
  }

  if (key === 'vancouver_house') {
    const white = 0xebedf0, glass = 0x2c485a, shade = 0xbac3ca;
    // Signature twisting/cantilevering slices morphing from compact triangular base to wide rectangular crown (150.3 m).
    add(new THREE.BoxGeometry(19, 3.0, 19).rotateY(0.42), 0, 1.5, 0, white, STONE);
    const slices = 18, h = 150.3 / slices;
    for (let i = 0; i < slices; i++) {
      const t = i / (slices - 1);
      const w = 18 + t * 24;
      const d = 18 + t * 14;
      const shiftX = t * 7.5;
      const yaw = (1 - t) * 0.42;
      const y = i * h + h / 2;
      add(new THREE.BoxGeometry(w, h * 0.94, d).rotateY(yaw), shiftX, y, 0, i % 2 ? white : shade, STONE);
      add(new THREE.BoxGeometry(w * 0.92, h * 0.72, d + 0.5).rotateY(yaw), shiftX, y, 0, glass, GLASS);
    }
    add(new THREE.BoxGeometry(42.5, 1.8, 32.5), 7.5, 149.4, 0, white, STONE);
    return true;
  }

  if (key === 'marine_building') {
    const put = oriented(add, VAN_GRID);
    const terra = 0xd6c7ae, trim = 0xb8a68a, glass = 0x2d434e, copper = 0x4c7a6c;
    // Art Deco wedding-cake stepped terracotta tiers rising to 97.8 m green-copper prow pinnacle.
    for (const [w, d, y0, y1] of [[38, 34, 0, 24], [30, 27, 24, 52], [22, 20, 52, 74], [15, 14, 74, 88]]) {
      put(new THREE.BoxGeometry(w, y1 - y0, d), 0, (y0 + y1) / 2, 0, terra, STONE);
      put(new THREE.BoxGeometry(w + 0.6, 1.2, d + 0.6), 0, y1 - 0.6, 0, trim, STONE);
      for (let x = -w / 2 + 3.5; x <= w / 2 - 3.5; x += 4.5) {
        put(new THREE.BoxGeometry(1.7, (y1 - y0) - 3, d + 0.4), x, (y0 + y1) / 2, 0, glass, GLASS);
      }
    }
    put(new THREE.ConeGeometry(9.6, 9.8, 4).rotateY(Math.PI / 4), 0, 92.9, 0, copper, COPPER);
    return true;
  }

  return false;
}
