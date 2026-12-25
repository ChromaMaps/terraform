import * as THREE from 'three';

const STONE = { r: .64, m: .03 };
const GLASS = { r: .16, m: .28 };
const STEEL = { r: .34, m: .52 };
const COPPER = { r: .42, m: .34 };
const GOLD = { r: .24, m: .86 };

export function build(key, add) {
  if (key === 'cmhr_winnipeg') {
    const basalt = 0x56595d, stone = 0xc9c2b2, glass = 0x457b94, steel = 0xd6dde3;
    // Four angular dark-basalt "roots" & limestone mountain core.
    add(new THREE.BoxGeometry(88, 12, 62), 0, 6, 0, basalt, STONE);
    add(new THREE.BoxGeometry(62, 28, 42), -6, 18, 4, stone, STONE);
    // Swooping crystalline curved "Cloud" glazing wrapping south/east faces.
    const cloud = new THREE.SphereGeometry(1, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.52);
    cloud.scale(46, 32, 34);
    add(cloud, 6, 6, 4, glass, GLASS);
    // Iconic tapered glazed Tower of Hope needle rising to exact 100.0 m.
    add(new THREE.CylinderGeometry(3.2, 8.8, 72.0, 6), 4, 48.0, -4, glass, GLASS);
    add(new THREE.ConeGeometry(3.4, 16.0, 6), 4, 92.0, -4, steel, STEEL);
    return true;
  }

  if (key === 'mb_legislature') {
    const stone = 0xdad2be, trim = 0xbdb49e, copper = 0x4a7768, gold = 0xdfb94c;
    // Beaux-Arts Tyndall stone H-plan legislative building (100 m x 100 m x 24 m).
    add(new THREE.BoxGeometry(100, 22, 30), 0, 11, 0, stone, STONE);
    add(new THREE.BoxGeometry(26, 22, 96), -37, 11, 0, stone, STONE);
    add(new THREE.BoxGeometry(26, 22, 96), 37, 11, 0, stone, STONE);
    // North portico pediment + columns.
    for (let x = -12; x <= 12; x += 4.8) add(new THREE.CylinderGeometry(0.7, 0.85, 16, 10), x, 10, -18, stone, STONE);
    add(new THREE.BoxGeometry(30, 3.2, 7), 0, 19.6, -18, trim, STONE);
    // Square lantern base + colonnaded drum + copper dome + Golden Boy finial (77.0 m).
    add(new THREE.BoxGeometry(24, 16, 24), 0, 30, 0, stone, STONE);
    add(new THREE.CylinderGeometry(11.5, 12.2, 14, 24), 0, 45, 0, trim, STONE);
    const dome = new THREE.SphereGeometry(11.4, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.5);
    dome.scale(1, 1.35, 1);
    add(dome, 0, 52, 0, copper, COPPER);
    add(new THREE.CylinderGeometry(1.6, 2.2, 4.5, 10), 0, 69.5, 0, stone, STONE);
    add(new THREE.CylinderGeometry(0.45, 0.7, 5.25, 8), 0, 74.375, 0, gold, GOLD);
    return true;
  }

  if (key === 'esplanade_riel') {
    const white = 0xe8ecee, deck = 0x9aa2a8, glass = 0x3a6478, cable = 0xc5cdd2;
    // 250 m pedestrian bridge deck spanning Red River (~E-W) with central semicircular restaurant drum.
    add(new THREE.BoxGeometry(240, 2.2, 7.5), 0, 9.5, 0, deck, STONE);
    const halfDisc = (r, h) => {
      const sh = new THREE.Shape();
      sh.absarc(0, 0, r, 0, Math.PI, false);
      sh.closePath();
      const g = new THREE.ExtrudeGeometry(sh, { depth: h, bevelEnabled: false });
      g.rotateX(-Math.PI / 2);
      return g;
    };
    add(halfDisc(12, 6.0), 0, 10.0, 0, glass, GLASS);
    add(halfDisc(12.6, 1.2), 0, 16.0, 0, white, STONE);
    // Dramatic single 57 m concrete pylon tower with diamond portal cutout.
    add(new THREE.BoxGeometry(4.2, 57.0, 4.8), 0, 28.5, -5.5, white, STONE);
    add(new THREE.BoxGeometry(4.2, 57.0, 4.8), 0, 28.5, 5.5, white, STONE);
    add(new THREE.BoxGeometry(4.4, 6.0, 15.8), 0, 54.0, 0, white, STONE);
    // Fan of angled steel stay cables down to both spans.
    for (const sx of [-1, 1]) {
      for (let i = 1; i <= 5; i++) {
        const ax = sx * (i * 20), ay = 10.5, bx = 0, by = 52 - i * 2.5;
        const len = Math.hypot(ax - bx, ay - by);
        const c = new THREE.CylinderGeometry(0.18, 0.18, len, 6);
        c.rotateZ(Math.atan2(ax - bx, by - ay));
        add(c, (ax + bx) / 2, (ay + by) / 2, 0, cable, STEEL);
      }
    }
    return true;
  }

  return false;
}
