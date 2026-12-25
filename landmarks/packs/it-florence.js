import * as THREE from 'three';
import { clockDialMat } from '../helpers.js?v=5.17.0';

const STONE = { r: .66, m: .03 }, TILE = { r: .76, m: .02 }, METAL = { r: .26, m: .72 };

export function build(key, add, extraSigns) {
  if (key === 'florence_duomo') {
    const marble = 0xeee9dd, green = 0x4b6355, terra = 0xc25b38, gold = 0xdcb84e;
    // Polychrome white/green marble Gothic nave (West -X facade to East +X crossing).
    add(new THREE.BoxGeometry(88, 34, 40), -18, 17, 0, marble, STONE);
    add(new THREE.BoxGeometry(88, 3.2, 41), -18, 12, 0, green, STONE);
    add(new THREE.BoxGeometry(88, 3.2, 41), -18, 26, 0, green, STONE);
    // Pitched nave terracotta roof.
    const nRoof = new THREE.ConeGeometry(28.5, 9, 4);
    nRoof.rotateY(Math.PI / 4);
    nRoof.scale(2.15, 1, 0.72);
    add(nRoof, -18, 38.5, 0, terra, TILE);
    // Western Gothic polychrome facade (-62).
    add(new THREE.BoxGeometry(4, 41, 42), -62, 20.5, 0, marble, STONE);
    // Three radiating polygonal apse tribunes around the eastern crossing (x = +34).
    for (const [ax, az] of [[34, -26], [34, 26], [60, 0]]) {
      add(new THREE.CylinderGeometry(18, 18.5, 32, 8), ax, 16, az, marble, STONE);
      add(new THREE.ConeGeometry(18.5, 9, 8), ax, 36.5, az, terra, TILE);
    }
    // Brunelleschi's iconic octagonal drum + ribbed terracotta dome (x = +34, y = 34..114.5 m).
    add(new THREE.CylinderGeometry(24.0, 24.5, 22, 8), 34, 45, 0, marble, STONE);
    add(new THREE.CylinderGeometry(24.6, 24.6, 3.0, 8), 34, 54, 0, green, STONE);
    // Multi-tiered pointed octagonal terracotta dome curve (y = 56..91 m).
    const domeTiers = [
      [24.0, 21.8, 56, 65],
      [21.8, 18.0, 65, 74],
      [18.0, 12.6, 74, 83],
      [12.6, 6.2, 83, 91]
    ];
    for (const [r0, r1, y0, y1] of domeTiers) {
      add(new THREE.CylinderGeometry(r1, r0, y1 - y0, 8), 34, (y0 + y1) / 2, 0, terra, TILE);
    }
    // 8 white marble vertex ribs climbing the dome corners.
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
      const rib = new THREE.BoxGeometry(1.4, 37, 2.2);
      rib.rotateZ(0.46);
      rib.rotateY(-a);
      add(rib, 34 + Math.cos(a) * 15.2, 73.5, Math.sin(a) * 15.2, marble, STONE);
    }
    // White marble lantern + conical spire + gilded copper orb & cross reaching 114.5 m.
    add(new THREE.CylinderGeometry(4.4, 5.2, 16, 8), 34, 99, 0, marble, STONE);
    add(new THREE.ConeGeometry(4.2, 5.0, 8), 34, 109.5, 0, marble, STONE);
    add(new THREE.SphereGeometry(1.3, 10, 8), 34, 112.5, 0, gold, METAL);
    add(new THREE.CylinderGeometry(0.2, 0.25, 1.5, 6), 34, 113.75, 0, gold, METAL);
    // Giotto's Campanile at SW corner (-52, 0, +34), height 84.7 m.
    add(new THREE.BoxGeometry(14.5, 81, 14.5), -52, 40.5, 34, marble, STONE);
    for (const by of [18, 36, 54, 72]) {
      add(new THREE.BoxGeometry(15.2, 2.4, 15.2), -52, by, 34, green, STONE);
    }
    add(new THREE.BoxGeometry(16.2, 3.7, 16.2), -52, 82.85, 34, marble, STONE);
    return true;
  }

  if (key === 'palazzo_vecchio') {
    const stone = 0xc9b392, dark = 0x9c876a, roof = 0xa85538, gold = 0xd9b34a;
    // Rusticated medieval fortress-palace massing (56 m N-S x 42 m E-W x 34 m).
    add(new THREE.BoxGeometry(42, 34, 56), 0, 17, 0, stone, STONE);
    // Projecting corbeled machicolation gallery and Guelph battlements (y = 34..39.5 m).
    add(new THREE.BoxGeometry(45.5, 3.6, 59.5), 0, 35.8, 0, dark, STONE);
    add(new THREE.BoxGeometry(46.0, 2.2, 60.0), 0, 38.7, 0, stone, STONE);
    // Iconic slender off-center Torre di Arnolfo rising from front western cornice (-19, y = 34..94.0 m).
    add(new THREE.BoxGeometry(9.2, 44, 9.2), -19, 56, -8, stone, STONE);
    // Historic single-hand Torre di Arnolfo clock dial mounted on the western front facing Piazza della Signoria (-X).
    if (extraSigns) {
      const pvDial = clockDialMat({
        bg: '#e8e0ce', rim: '#8f7548', ring: '#3d3326', num: '#1d1812', hand: '#9e721b',
        singleHand: true, handAngle: -0.78, starCenter: true, lit: 0.08,
      });
      const dial = new THREE.Mesh(new THREE.CircleGeometry(2.45, 28), pvDial);
      dial.position.set(-23.76, 61.5, -8);
      dial.rotation.y = -Math.PI / 2;
      extraSigns.push(dial);
    }
    // Corbeled Ghibelline watch gallery (y = 78..85 m).
    add(new THREE.BoxGeometry(12.2, 4.5, 12.2), -19, 80.25, -8, dark, STONE);
    add(new THREE.BoxGeometry(12.6, 2.5, 12.6), -19, 83.75, -8, stone, STONE);
    // Open four-column belfry + pyramid roof + weathervane reaching exact 94.0 m.
    for (const sx of [-3.0, 3.0]) for (const sz of [-3.0, 3.0]) {
      add(new THREE.CylinderGeometry(0.55, 0.65, 5.5, 8), -19 + sx, 87.75, -8 + sz, stone, STONE);
    }
    add(new THREE.ConeGeometry(5.6, 3.5, 4).rotateY(Math.PI / 4), -19, 92.25, -8, roof, TILE);
    return true;
  }

  if (key === 'ponte_vecchio') {
    const stone = 0xc9bca4, ochre = 0xdba96b, cream = 0xe8ddc6, terra = 0xb8593a, roof = 0xa34c32;
    const yaw = -0.30; // Spans Arno NNE-SSW.
    const place = (geom, lx, ly, lz, col, mat) => {
      geom.rotateY(yaw);
      const c = Math.cos(yaw), s = Math.sin(yaw);
      add(geom, lx * c + lz * s, ly, -lx * s + lz * c, col, mat);
    };
    // Two river piers + abutments grounded down to y = -5 m (clear: 0).
    for (const lz of [-41, -15, 15, 41]) {
      place(new THREE.BoxGeometry(20, 12, 5.5), 0, 1.0, lz, stone, STONE);
    }
    // Three wide flat segmental stone arches + bridge deck slab (84 m long x 20 m wide).
    for (const lz of [-28, 0, 28]) {
      const arch = new THREE.TorusGeometry(13.0, 1.6, 6, 16, Math.PI);
      arch.scale(1, 0.44, 1);
      arch.rotateY(Math.PI / 2);
      for (const lx of [-8.2, 0, 8.2]) place(arch.clone(), lx, 1.5, lz, stone, STONE);
    }
    place(new THREE.BoxGeometry(21, 2.2, 86), 0, 7.6, 0, stone, STONE);
    // Overhanging pastel goldsmith shop houses lining East (+X) and West (-X) edges.
    const cols = [ochre, cream, terra, ochre, cream, terra];
    for (let i = 0; i < 6; i++) {
      const lz = -30 + i * 12;
      if (i === 2 || i === 3) {
        // Open central viewing piazza loggia at mid-span on west side, Vasari Corridor arches on east.
        place(new THREE.BoxGeometry(5.5, 4.6, 11.2), 9.2, 11.0, lz, cream, STONE);
        place(new THREE.BoxGeometry(6.4, 1.8, 11.8), 9.2, 14.2, lz, roof, TILE);
      } else {
        for (const side of [-9.2, 9.2]) {
          place(new THREE.BoxGeometry(6.4, 5.4, 11.2), side, 11.4, lz, cols[(i + (side > 0 ? 1 : 0)) % cols.length], STONE);
          place(new THREE.BoxGeometry(7.2, 1.8, 11.8), side, 15.0, lz, roof, TILE);
        }
      }
    }
    // Upper Vasari Corridor roofline along east side (+X) reaching 16.0 m.
    place(new THREE.BoxGeometry(5.2, 2.6, 84), 9.2, 14.7, 0, ochre, STONE);
    return true;
  }

  return false;
}
