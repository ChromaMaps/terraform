import * as THREE from 'three';

const GLASS = { r: .16, m: .30 }, METAL = { r: .34, m: .52 }, STONE = { r: .64, m: .03 };
const SEA_GRID = 32 * Math.PI / 180;

function oriented(add, rad) {
  const c = Math.cos(rad), s = Math.sin(rad);
  return (geo, x, y, z, color, mat) => {
    geo.rotateY(rad);
    add(geo, x * c + z * s, y, -x * s + z * c, color, mat);
  };
}

export function build(key, add) {
  if (key === 'columbia_center') {
    const put = oriented(add, SEA_GRID);
    const dark = 0x354350, band = 0x67798a;
    // Iconic 3-tier concave/stepped dark-glass monolith (164 m, 224 m, 284.4 m setbacks).
    put(new THREE.BoxGeometry(58, 164, 42), 0, 82, 0, dark, { r: .20, m: .22 });
    put(new THREE.BoxGeometry(44, 224, 34), -4, 112, 2, dark, { r: .20, m: .22 });
    put(new THREE.BoxGeometry(28, 284.4, 26), -10, 142.2, 4, dark, { r: .20, m: .22 });
    for (const [y, w, d, ox, oz] of [[164, 58.8, 42.8, 0, 0], [224, 44.8, 34.8, -4, 2], [283.2, 28.8, 26.8, -10, 4]]) {
      put(new THREE.BoxGeometry(w, 2.8, d), ox, y, oz, band, { r: .28, m: .26 });
    }
    for (let y = 24; y < 276; y += 28) {
      const w = y < 164 ? 58.5 : y < 224 ? 44.5 : 28.5;
      const d = y < 164 ? 42.5 : y < 224 ? 34.5 : 26.5;
      const ox = y < 164 ? 0 : y < 224 ? -4 : -10;
      const oz = y < 164 ? 0 : y < 224 ? 2 : 4;
      put(new THREE.BoxGeometry(w, 1.2, d), ox, y, oz, band, { r: .28, m: .26 });
    }
    return true;
  }

  if (key === 'seattle_library') {
    const put = oriented(add, SEA_GRID);
    const glass = 0x628ea3, steel = 0xd6dfe4;
    // Rem Koolhaas's iconic shifted cantilevered steel-and-glass platforms (56.4 m).
    put(new THREE.BoxGeometry(54, 14, 48), 0, 7, 0, glass, GLASS);
    put(new THREE.BoxGeometry(58, 16, 44).rotateZ(0.14), 5, 22, -2, glass, GLASS);
    put(new THREE.BoxGeometry(52, 16, 46).rotateZ(-0.16), -4, 36, 2, glass, GLASS);
    put(new THREE.BoxGeometry(44, 11.4, 42), 2, 50.7, 0, glass, GLASS);
    // Crisp white steel diagrid frame bands.
    for (const y of [14, 30, 45, 56.0]) put(new THREE.BoxGeometry(46, 0.9, 44), 0, y, 0, steel, METAL);
    return true;
  }

  if (key === 'smith_tower') {
    const white = 0xeee9dd, glass = 0x2f4350, trim = 0xc9c1b0;
    // Lower L-plan granite/terra-cotta office block + slender square tower + steep pyramid cap (149.0 m).
    add(new THREE.BoxGeometry(46, 62, 42), 0, 31, 0, white, STONE);
    add(new THREE.BoxGeometry(22, 62, 22), 0, 93, 0, white, STONE);
    for (const ox of [-6, 0, 6]) add(new THREE.BoxGeometry(2.2, 56, 22.5), ox, 92, 0, glass, GLASS);
    for (const oz of [-6, 0, 6]) add(new THREE.BoxGeometry(22.5, 56, 2.2), 0, 92, oz, glass, GLASS);
    add(new THREE.BoxGeometry(23.5, 2.2, 23.5), 0, 124, 0, trim, STONE);
    // Steep white pyramidal roof + observation lantern ball reaching 149.0 m.
    add(new THREE.ConeGeometry(15.2, 21.0, 4).rotateY(Math.PI / 4), 0, 134.5, 0, white, STONE);
    add(new THREE.SphereGeometry(2.0, 12, 8), 0, 147.0, 0, white, STONE);
    return true;
  }

  return false;
}
