import * as THREE from 'three';
import { signMesh } from '../helpers.js?v=5.16.0';

const STONE = { r: .64, m: .03 };
const GLASS = { r: .18, m: .26 };
const SLATE = { r: .46, m: .22 };

export function build(key, add, extraSigns) {
  if (key === 'halifax_citadel') {
    const stone = 0x9b9588, grass = 0x5c7545, roof = 0x3c444c;
    // Star-shaped outer granite curtain ramparts + 4 projecting diamond bastions.
    for (const [x, z, w, d] of [[0, -56, 84, 7], [0, 56, 84, 7], [-44, 0, 7, 108], [44, 0, 7, 108]]) {
      add(new THREE.BoxGeometry(w, 8.5, d), x, 4.25, z, stone, STONE);
      add(new THREE.BoxGeometry(w * 0.9, 1.4, d * 0.9), x, 9.0, z, grass, STONE);
    }
    for (const [bx, bz] of [[-48, -56], [48, -56], [-48, 56], [48, 56]]) {
      add(new THREE.BoxGeometry(24, 9.0, 24).rotateY(Math.PI / 4), bx, 4.5, bz, stone, STONE);
    }
    // Iconic central two-storey granite Cavalier barracks (16.0 m).
    add(new THREE.BoxGeometry(16, 12.0, 56), -8, 6.0, 0, stone, STONE);
    add(new THREE.BoxGeometry(17.2, 4.0, 57.2), -8, 14.0, 0, roof, SLATE);
    return true;
  }

  if (key === 'halifax_library') {
    const glass = 0x3b677c, frame = 0xd6dce0, dark = 0x2c3840;
    // Signature stacked cantilevered glass-and-frame "books" rotated slightly per storey (25.0 m).
    add(new THREE.BoxGeometry(46, 5.0, 32), 0, 2.5, 0, dark, GLASS);
    add(new THREE.BoxGeometry(50, 5.5, 34).rotateY(0.06), 2, 7.75, 0, glass, GLASS);
    add(new THREE.BoxGeometry(48, 5.5, 34).rotateY(-0.08), -2, 13.25, 2, glass, GLASS);
    add(new THREE.BoxGeometry(52, 4.5, 30).rotateY(0.04), 0, 18.25, 0, frame, STONE);
    // Bold cantilevered top sky-lit Living Room box jutting toward Spring Garden Rd (25.0 m).
    add(new THREE.BoxGeometry(54, 4.8, 24).rotateY(-0.14), 8, 22.6, -4, glass, GLASS);
    add(new THREE.BoxGeometry(54.8, 0.9, 24.8).rotateY(-0.14), 8, 24.55, -4, frame, STONE);
    return true;
  }

  if (key === 'purdys_wharf') {
    const stone = 0xc5ccd2, glass = 0x2c4b5e, trim = 0x89949c;
    // Waterfront pier podium deck.
    add(new THREE.BoxGeometry(74, 9, 44), 0, 4.5, 0, trim, STONE);
    // Tower II (88.0 m) & Tower I (74.0 m) stepped postmodern waterfront office towers.
    const tower = (x, z, h) => {
      add(new THREE.BoxGeometry(28, h * 0.72, 28), x, h * 0.36, z, stone, STONE);
      add(new THREE.BoxGeometry(22, h * 0.18, 22), x, h * 0.81, z, glass, GLASS);
      add(new THREE.BoxGeometry(16, h * 0.10, 16), x, h * 0.95, z, stone, STONE);
      for (let y = 14; y < h * 0.70; y += 7.5) add(new THREE.BoxGeometry(28.5, 3.0, 28.5), x, y, z, glass, GLASS);
    };
    tower(-18, -4, 88.0);
    tower(18, 6, 74.0);
    // Authentic dark channel-letter "McInnes Cooper" signage atop Tower II (McInnes Cooper Tower – Purdy's Wharf).
    if (extraSigns) {
      for (const [ox, ry] of [[8.14, Math.PI / 2], [-8.14, -Math.PI / 2]]) {
        const mc = signMesh('McInnes Cooper', 14.8, 2.4, {
          color: '#181e24',
          font: '700 88px "Inter Tight","Segoe UI",sans-serif',
          lit: 0.08,
        });
        if (!mc) continue;
        mc.position.set(-18 + ox, 83.8, -4);
        mc.rotation.y = ry;
        extraSigns.push(mc);
      }
    }
    return true;
  }

  return false;
}
