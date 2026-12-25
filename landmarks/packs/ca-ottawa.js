import * as THREE from 'three';

const STONE = { r: .64, m: .03 };
const GLASS = { r: .18, m: .26 };
const METAL = { r: .30, m: .56 };
const COPPER = { r: .42, m: .34 };

function oriented(add, rad) {
  const c = Math.cos(rad), s = Math.sin(rad);
  return (geo, x, y, z, color, mat) => {
    geo.rotateY(rad);
    add(geo, x * c + z * s, y, -x * s + z * c, color, mat);
  };
}

function gable(len, span, rise) {
  const sh = new THREE.Shape();
  sh.moveTo(-span / 2, 0); sh.lineTo(span / 2, 0); sh.lineTo(0, rise); sh.closePath();
  return new THREE.ExtrudeGeometry(sh, { depth: len, bevelEnabled: false }).translate(0, 0, -len / 2);
}

export function build(key, add) {
  if (key === 'chateau_laurier') {
    const put = oriented(add, 0.36);
    const lime = 0xd6cdb8, trim = 0xb5ab96, copper = 0x467668, dark = 0x2f3b44;
    // U-shaped limestone château blocks (88 x 58 m x 27 m) with steep verdigris-copper hipped roofs & turrets.
    put(new THREE.BoxGeometry(88, 27, 22), 0, 13.5, 16, lime, STONE);
    put(new THREE.BoxGeometry(24, 27, 56), -32, 13.5, -2, lime, STONE);
    put(new THREE.BoxGeometry(24, 27, 56), 32, 13.5, -2, lime, STONE);
    put(gable(88, 23, 10.5).rotateY(Math.PI / 2), 0, 27, 16, copper, COPPER);
    put(gable(56, 25, 10.5), -32, 27, -2, copper, COPPER);
    put(gable(56, 25, 10.5), 32, 27, -2, copper, COPPER);
    // Corner cylindrical French-Château turrets with steep conical copper spires reaching 46.0 m.
    for (const [tx, tz, r, h, sp] of [
      [-43, 26, 4.6, 31, 15.0], [43, 26, 4.6, 31, 15.0],
      [-43, -29, 4.2, 29, 13.0], [43, -29, 4.2, 29, 13.0],
      [0, 27, 5.2, 32, 14.0],
    ]) {
      put(new THREE.CylinderGeometry(r, r * 1.04, h, 14), tx, h / 2, tz, trim, STONE);
      put(new THREE.ConeGeometry(r * 1.15, sp, 14), tx, h + sp / 2, tz, copper, COPPER);
    }
    for (let x = -34; x <= 34; x += 8.5) put(new THREE.BoxGeometry(2.6, 17, 22.5), x, 14, 16, dark, GLASS);
    return true;
  }

  if (key === 'national_gallery_ca') {
    const put = oriented(add, 0.34);
    const gran = 0xd2b8a3, glass = 0x3b697d, steel = 0xcfd6db;
    // Pink-granite museum blocks + signature glazed Colonnade ramp descending toward Sussex Dr.
    put(new THREE.BoxGeometry(74, 14, 48), 16, 7, -6, gran, STONE);
    put(new THREE.BoxGeometry(58, 12, 12), -24, 6, 18, glass, GLASS);
    // Iconic octagonal faceted glass-and-steel Great Hall cupola prism (43.0 m, echoing Library of Parliament).
    put(new THREE.CylinderGeometry(16, 17.5, 22, 8), -18, 11, -12, glass, GLASS);
    put(new THREE.CylinderGeometry(16.8, 18.2, 2.0, 8), -18, 22.5, -12, steel, METAL);
    put(new THREE.ConeGeometry(16.8, 19.5, 8), -18, 33.25, -12, glass, GLASS);
    // Steel ribs climbing the 8 facets of the glass cupola.
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4;
      put(new THREE.BoxGeometry(0.7, 24, 0.7), -18 + Math.cos(a) * 16.5, 12, -12 + Math.sin(a) * 16.5, steel, METAL);
    }
    return true;
  }

  if (key === 'museum_of_history') {
    const put = oriented(add, 0.55);
    const stone = 0xd6cab3, copper = 0x4b786a, glass = 0x2c4d5e;
    // Douglas Cardinal's sweeping undulating curvilinear Tyndall-stone pavilions (stepped oval tiers).
    for (const [cx, cz, rx, rz, h] of [[-26, 0, 32, 18, 18], [24, 6, 36, 20, 16], [0, -14, 24, 15, 14]]) {
      for (let t = 0; t < 3; t++) {
        const g = new THREE.CylinderGeometry(1, 1, h / 3, 24);
        g.scale(rx * (1 - t * 0.14), 1, rz * (1 - t * 0.14));
        put(g, cx, (t + 0.5) * h / 3, cz, stone, STONE);
      }
    }
    // Iconic curved glass curtain wall & sweeping copper-ribbed Grand Hall dome reaching 31.0 m.
    const hall = new THREE.CylinderGeometry(1, 1, 19, 24);
    hall.scale(20, 1, 13);
    put(hall, 22, 9.5, 10, glass, GLASS);
    const dome = new THREE.SphereGeometry(1, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.52);
    dome.scale(21, 12.0, 14);
    put(dome, 22, 19.0, 10, copper, COPPER);
    return true;
  }

  if (key === 'notre_dame_ott') {
    const put = oriented(add, 0.34);
    const stone = 0x9b9890, silver = 0xd8dfe4, dark = 0x35393d;
    // Neo-Gothic grey stone nave (56 m x 24 m x 19 m) + gabled tin roof.
    put(new THREE.BoxGeometry(24, 19, 54), 0, 9.5, 4, stone, STONE);
    put(gable(54, 25, 8.5), 0, 19, 4, silver, METAL);
    // Twin gleaming tin-clad pointed silver spires rising to 55.0 m.
    for (const sx of [-8.8, 8.8]) {
      put(new THREE.BoxGeometry(7.6, 30, 7.6), sx, 15, -22, stone, STONE);
      put(new THREE.ConeGeometry(4.4, 25.0, 8), sx, 42.5, -22, silver, METAL);
    }
    put(new THREE.BoxGeometry(6.5, 11, 2.0), 0, 5.5, -23.5, dark, STONE);
    return true;
  }

  return false;
}
