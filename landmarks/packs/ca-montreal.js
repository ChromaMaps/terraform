import * as THREE from 'three';

const STONE = { r: .64, m: .03 };
const CONCRETE = { r: .72, m: .02 };
const GLASS = { r: .18, m: .24 };
const METAL = { r: .34, m: .48 };
const COPPER = { r: .42, m: .32 };
const MTL_GRID = -34 * Math.PI / 180;

function oriented(add, rad) {
  const c = Math.cos(rad), s = Math.sin(rad);
  return (geo, x, y, z, color, mat) => {
    geo.rotateY(rad);
    add(geo, x * c + z * s, y, -x * s + z * c, color, mat);
  };
}

export function build(key, add) {
  if (key === 'habitat_67') {
    const put = oriented(add, -0.35);
    const conc = 0xd6cfc2, shade = 0xb8b0a2, glass = 0x283e4c;
    // Three stepped pyramid clusters of stacked cantilevered concrete modules (11.7 x 5.3 x 3.0 m) up to 36 m.
    const clusters = [-42, 0, 42];
    for (const cx of clusters) {
      for (let lv = 0; lv < 12; lv++) {
        const y = lv * 3.0 + 1.5;
        const spread = Math.max(0, 14 - lv * 1.15);
        const count = lv < 4 ? 3 : lv < 8 ? 2 : 1;
        for (let i = 0; i < count; i++) {
          const off = count === 1 ? 0 : (i / (count - 1) - 0.5) * 2 * spread;
          const zOff = ((lv + i) % 2 ? 1 : -1) * Math.max(2, spread * 0.45);
          const rot = ((lv + i) % 2) * (Math.PI / 2);
          put(new THREE.BoxGeometry(11.6, 2.95, 5.4).rotateY(rot), cx + off, y, zOff, (lv + i) % 2 ? conc : shade, CONCRETE);
          put(new THREE.BoxGeometry(9.2, 1.5, 5.65).rotateY(rot), cx + off, y + 0.1, zOff, glass, GLASS);
        }
      }
      // Vertical elevator core tower at the spine of each cluster.
      put(new THREE.BoxGeometry(6.5, 34.5, 6.5), cx, 17.25, 0, shade, CONCRETE);
    }
    // Pedestrian skyway streets connecting clusters at levels 5 and 9.
    put(new THREE.BoxGeometry(96, 2.4, 4.2), 0, 15.0, 0, shade, CONCRETE);
    put(new THREE.BoxGeometry(88, 2.4, 4.2), 0, 27.0, 0, shade, CONCRETE);
    return true;
  }

  if (key === 'place_ville_marie') {
    const put = oriented(add, MTL_GRID);
    const alu = 0xcdd4da, glass = 0x263f4e, trim = 0x8f99a1;
    // Wide granite/plaza podium base.
    put(new THREE.BoxGeometry(84, 7.5, 84), 0, 3.75, 0, trim, STONE);
    // Iconic cruciform aluminum-and-glass tower (188 m, 4 wings extending 42 m from center).
    put(new THREE.BoxGeometry(84, 180.5, 25), 0, 97.75, 0, alu, METAL);
    put(new THREE.BoxGeometry(25, 180.5, 84), 0, 97.75, 0, alu, METAL);
    // Horizontal ribbon glazing strips along all 4 cruciform arms.
    for (let y = 16; y <= 178; y += 9) {
      put(new THREE.BoxGeometry(84.6, 3.8, 25.6), 0, y, 0, glass, GLASS);
      put(new THREE.BoxGeometry(25.6, 3.8, 84.6), 0, y, 0, glass, GLASS);
    }
    // Crown mechanical cornice & beacon.
    put(new THREE.BoxGeometry(85, 3.5, 26), 0, 186.25, 0, trim, METAL);
    put(new THREE.BoxGeometry(26, 3.5, 85), 0, 186.25, 0, trim, METAL);
    return true;
  }

  if (key === 'notre_dame_mtl') {
    const put = oriented(add, MTL_GRID);
    const stone = 0x9b968c, dark = 0x6f6b63, roof = 0x45565e, voidCol = 0x2e2a26;
    // Main Gothic Revival stone nave (68 m x 40 m x 28 m) + pitched slate roof.
    put(new THREE.BoxGeometry(40, 27, 64), 0, 13.5, 6, stone, STONE);
    const sh = new THREE.Shape(); sh.moveTo(-20.5, 0); sh.lineTo(20.5, 0); sh.lineTo(0, 11); sh.closePath();
    put(new THREE.ExtrudeGeometry(sh, { depth: 62, bevelEnabled: false }).translate(0, 0, -31), 0, 27, 6, roof, COPPER);
    // Triple pointed entrance arcade on Place d'Armes facade (-Z).
    for (const ox of [-9, 0, 9]) put(new THREE.BoxGeometry(5.5, 13, 2.6), ox, 6.5, -26.5, voidCol, STONE);
    // Iconic twin 69 m square Gothic Revival bell towers (Perseverance & Temperance).
    for (const sx of [-15.5, 15.5]) {
      put(new THREE.BoxGeometry(13.5, 58, 13.5), sx, 29, -22, stone, STONE);
      put(new THREE.BoxGeometry(11.8, 11, 11.8), sx, 63.5, -22, dark, STONE);
      // Four corner Gothic pinnacles on each tower crown (69 m).
      for (const ox of [-5.4, 5.4]) for (const oz of [-5.4, 5.4]) {
        put(new THREE.ConeGeometry(1.15, 5.5, 4), sx + ox, 66.25, -22 + oz, stone, STONE);
      }
      // Dark louvered belfry openings.
      put(new THREE.BoxGeometry(4.2, 9.5, 14.0), sx, 48, -22, voidCol, STONE);
      put(new THREE.BoxGeometry(14.0, 9.5, 4.2), sx, 48, -22, voidCol, STONE);
    }
    return true;
  }

  if (key === 'st_joseph_oratory') {
    const put = oriented(add, 0.45);
    const gran = 0xc8c4bb, trim = 0xaaa59a, copper = 0x4b7769, gold = 0xd4b254, dark = 0x3b3834;
    // Lower monumental stone plinth + grand stepped approach stairs (-Z facing Queen Mary Rd).
    put(new THREE.BoxGeometry(66, 12, 96), 0, 6, 4, trim, STONE);
    put(new THREE.BoxGeometry(36, 7.0, 32), 0, 3.5, -56, gran, STONE);
    // Main classical granite basilica body + front Corinthian portico.
    put(new THREE.BoxGeometry(60, 28, 86), 0, 26, 4, gran, STONE);
    for (let x = -22; x <= 22; x += 8.8) {
      put(new THREE.CylinderGeometry(1.0, 1.15, 22, 10), x, 23, -40, gran, STONE);
    }
    put(new THREE.BoxGeometry(58, 4.5, 8), 0, 36.25, -40, trim, STONE);
    // Colossal octagonal drum + world-famous 39 m verdigris-copper Renaissance dome + lantern (97.0 m).
    put(new THREE.CylinderGeometry(20.5, 21.5, 18.0, 16), 0, 49.0, 6, gran, STONE);
    put(new THREE.CylinderGeometry(19.8, 20.4, 6.0, 16), 0, 61.0, 6, dark, GLASS);
    const dome = [
      new THREE.Vector2(19.6, 0.0),
      new THREE.Vector2(19.2, 6.0),
      new THREE.Vector2(16.2, 13.0),
      new THREE.Vector2(10.5, 18.5),
      new THREE.Vector2(4.2, 21.6),
    ];
    put(new THREE.LatheGeometry(dome, 28), 0, 63.5, 6, copper, COPPER);
    put(new THREE.CylinderGeometry(3.4, 4.0, 7.5, 12), 0, 88.5, 6, gran, STONE);
    put(new THREE.ConeGeometry(2.8, 4.5, 12), 0, 94.0, 6, copper, COPPER);
    put(new THREE.CylinderGeometry(0.25, 0.3, 2.2, 6), 0, 95.9, 6, gold, METAL);
    return true;
  }

  return false;
}
