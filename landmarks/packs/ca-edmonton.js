import * as THREE from 'three';

const STONE = { r: .62, m: .03 };
const COPPER = { r: .42, m: .34 };
const STEEL = { r: .36, m: .52 };
const GLASS = { r: .18, m: .26 };

function gable(len, span, rise) {
  const sh = new THREE.Shape();
  sh.moveTo(-span / 2, 0); sh.lineTo(span / 2, 0); sh.lineTo(0, rise); sh.closePath();
  return new THREE.ExtrudeGeometry(sh, { depth: len, bevelEnabled: false }).translate(0, 0, -len / 2);
}

export function build(key, add) {
  if (key === 'hotel_macdonald') {
    const lime = 0xd9cfb9, trim = 0xb8ad97, copper = 0x457466, dark = 0x2c363e;
    // Main limestone hotel massing + rear terrace wings overlooking river valley.
    add(new THREE.BoxGeometry(62, 34, 24), 0, 17, 0, lime, STONE);
    add(new THREE.BoxGeometry(20, 32, 34), -21, 16, 12, lime, STONE);
    add(new THREE.BoxGeometry(20, 32, 34), 21, 16, 12, lime, STONE);
    // Steep Châteauesque green-copper hipped roof + dormers (34..50 m) + central ridge cresting (56 m).
    add(gable(62, 25, 16).rotateY(Math.PI / 2), 0, 34, 0, copper, COPPER);
    add(gable(34, 21, 13), -21, 32, 12, copper, COPPER);
    add(gable(34, 21, 13), 21, 32, 12, copper, COPPER);
    // Corner cylindrical château turrets reaching 56.0 m.
    for (const [tx, tz, r, h, sp] of [[-31, -12, 3.8, 39, 17], [31, -12, 3.8, 39, 17], [-31, 28, 3.4, 36, 14], [31, 28, 3.4, 36, 14]]) {
      add(new THREE.CylinderGeometry(r, r * 1.04, h, 14), tx, h / 2, tz, trim, STONE);
      add(new THREE.ConeGeometry(r * 1.15, sp, 14), tx, h + sp / 2, tz, copper, COPPER);
    }
    for (let x = -22; x <= 22; x += 7.3) add(new THREE.BoxGeometry(2.4, 24, 24.5), x, 18, 0, dark, GLASS);
    return true;
  }

  if (key === 'high_level_bridge') {
    // 777 m double-deck steel Pratt truss bridge spanning N-S across the North Saskatchewan River (48 m high).
    const steel = 0x2c3338, deck = 0x5c6266, pier = 0x9e9a92;
    const len = 460; // core valley truss span (river piers + upper rail/streetcar + lower road decks)
    // Lower road deck (y = 39 m) and upper streetcar/rail deck (y = 47.2 m).
    add(new THREE.BoxGeometry(11.5, 1.4, len), 0, 39.0, 0, deck, STONE);
    add(new THREE.BoxGeometry(12.2, 1.6, len), 0, 47.2, 0, steel, STEEL);
    // Side steel truss chords & diagonals along both flanks.
    for (const sx of [-5.8, 5.8]) {
      for (let z = -len / 2; z <= len / 2; z += 14) {
        add(new THREE.BoxGeometry(0.9, 8.8, 0.9), sx, 43.2, z, steel, STEEL);
      }
      add(new THREE.BoxGeometry(0.9, 1.1, len), sx, 38.8, 0, steel, STEEL);
      add(new THREE.BoxGeometry(0.9, 1.1, len), sx, 47.4, 0, steel, STEEL);
    }
    // Four monumental braced steel towers atop concrete river piers descending to river level (y = 0).
    for (const pz of [-150, -50, 50, 150]) {
      add(new THREE.BoxGeometry(16, 9, 12), 0, 4.5, pz, pier, STONE);
      for (const sx of [-6.0, 6.0]) {
        add(new THREE.BoxGeometry(1.6, 31, 4.2), sx, 24.0, pz, steel, STEEL);
      }
      add(new THREE.BoxGeometry(12.6, 1.4, 2.2), 0, 24.0, pz, steel, STEEL);
      add(new THREE.BoxGeometry(12.6, 1.4, 2.2), 0, 14.0, pz, steel, STEEL);
    }
    return true;
  }

  if (key === 'twose_edmonton') {
    const white = 0xeeece6, silver = 0xcfd7de, glass = 0x2c4c5e;
    // Douglas Cardinal's sweeping curvilinear white stucco galleries + silver Zeidler planetarium dome (18.5 m).
    for (const [cx, cz, rx, rz, h] of [[0, 0, 36, 22, 10.5], [-28, 12, 24, 16, 9.0], [28, -10, 26, 18, 9.5]]) {
      const g = new THREE.CylinderGeometry(1, 1, h, 24);
      g.scale(rx, 1, rz);
      add(g, cx, h / 2, cz, white, STONE);
    }
    add(new THREE.BoxGeometry(28, 5.2, 8), 0, 4.0, 22, glass, GLASS);
    add(new THREE.SphereGeometry(12.0, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.55), -6, 6.5, -2, silver, STEEL);
    return true;
  }

  if (key === 'wem_waterpark') {
    const conc = 0xc9c4ba, glass = 0x3b6e82, steel = 0xd6dde2;
    // Mall roof base surround + massive vaulted space-frame glass dome over the wave pool (38.0 m peak).
    add(new THREE.BoxGeometry(124, 12, 104), 0, 6, 0, conc, STONE);
    const dome = new THREE.SphereGeometry(1, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.5);
    dome.scale(48, 26.0, 38);
    add(dome, 0, 12.0, 0, glass, GLASS);
    // Exterior steel arch ribs crossing the glass dome.
    for (let i = 0; i < 6; i++) {
      const a = i * Math.PI / 6;
      const rib = new THREE.TorusGeometry(42, 0.7, 6, 24, Math.PI);
      rib.scale(1.0, 0.62, 1.0);
      rib.rotateY(a);
      add(rib, 0, 12.0, 0, steel, STEEL);
    }
    return true;
  }

  return false;
}
