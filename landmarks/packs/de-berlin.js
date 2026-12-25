import * as THREE from 'three';
import { signMesh } from '../helpers.js?v=5.18.0';

const STONE = { r: .64, m: .03 }, GLASS = { r: .16, m: .30 }, METAL = { r: .26, m: .72 }, COPPER = { r: .42, m: .34 };

export function build(key, add, extraSigns) {
  if (key === 'fernsehturm_berlin') {
    const conc = 0xd6d4ce, steel = 0xdbe2e7, glass = 0x263f4f, red = 0xc8372c, white = 0xf0f2f4;
    // Star-pavilion base + tapered concrete shaft (0..250 m).
    add(new THREE.CylinderGeometry(24, 26, 7, 12), 0, 3.5, 0, conc, STONE);
    add(new THREE.CylinderGeometry(4.5, 11.5, 248, 20), 0, 124, 0, conc, STONE);
    // Iconic 32 m faceted stainless-steel sphere centered at y = 212 m + observation window belt.
    add(new THREE.IcosahedronGeometry(16.0, 2), 0, 212, 0, steel, METAL);
    add(new THREE.CylinderGeometry(16.3, 16.3, 3.2, 24), 0, 207, 0, glass, GLASS);
    // Red-and-white striped broadcast mast rising from 250 m to exact 368.0 m.
    for (let i = 0; i < 6; i++) {
      const y0 = 250 + i * 19.66, r0 = 3.2 - i * 0.45, r1 = Math.max(0.3, r0 - 0.45);
      add(new THREE.CylinderGeometry(r1, r0, 19.7, 10), 0, y0 + 9.85, 0, i % 2 ? white : red, METAL);
    }
    return true;
  }

  if (key === 'brandenburg_gate') {
    const sand = 0xd9cbb0, trim = 0xc2b296, bronze = 0x4b6e62;
    // 12 fluted Doric sandstone columns (6 rows x 2 deep, 65.5 m N-S along Z x 11 m E-W along X).
    for (const cz of [-25, -15, -5, 5, 15, 25]) {
      for (const cx of [-4.2, 4.2]) {
        add(new THREE.CylinderGeometry(0.85, 1.0, 14.5, 12), cx, 7.25, cz, sand, STONE);
      }
    }
    // Flanking classical wing pavilions on north & south ends.
    for (const cz of [-31, 31]) add(new THREE.BoxGeometry(11, 13, 8), 0, 6.5, cz, trim, STONE);
    // Entablature + stepped central attic + bronze Quadriga chariot reaching 26.0 m.
    add(new THREE.BoxGeometry(11.6, 3.6, 65.5), 0, 16.3, 0, sand, STONE);
    add(new THREE.BoxGeometry(10.0, 3.4, 28.0), 0, 19.8, 0, trim, STONE);
    add(new THREE.BoxGeometry(6.5, 4.5, 9.5), 0, 23.75, 0, bronze, COPPER);
    return true;
  }

  if (key === 'reichstag_berlin') {
    const stone = 0xd6cfc2, trim = 0xb8b0a2, glass = 0x76a2b8, steel = 0xcfd7dd;
    // Monumental 137 m N-S x 97 m E-W Neo-Renaissance limestone parliament + 4 corner towers (38 m).
    add(new THREE.BoxGeometry(92, 26, 132), 0, 13, 0, stone, STONE);
    for (const sx of [-42, 42]) for (const sz of [-60, 60]) {
      add(new THREE.BoxGeometry(16, 38, 16), sx, 19, sz, trim, STONE);
    }
    // West classical portico (-X) with triangular stone pediment & iconic "DEM DEUTSCHEN VOLKE" bronze architrave inscription.
    for (let z = -15; z <= 15; z += 6) add(new THREE.CylinderGeometry(0.8, 0.9, 18, 10), -49, 12, z, stone, STONE);
    add(new THREE.BoxGeometry(6, 4.5, 36), -49, 23, 0, trim, STONE);
    const pedSh = new THREE.Shape();
    pedSh.moveTo(-18.5, 0); pedSh.lineTo(18.5, 0); pedSh.lineTo(0, 6.8); pedSh.closePath();
    const ped = new THREE.ExtrudeGeometry(pedSh, { depth: 6.2, bevelEnabled: false });
    ped.rotateY(Math.PI / 2);
    add(ped, -52.1, 25.25, 0, trim, STONE);
    if (extraSigns) {
      const dv = signMesh('DEM DEUTSCHEN VOLKE', 30.0, 2.3, {
        color: '#3f372b', font: '700 68px Georgia, "Times New Roman", serif',
        letterSpacing: 5, lit: 0.08,
      });
      if (dv) { dv.position.set(-52.18, 23.0, 0); dv.rotation.y = -Math.PI / 2; extraSigns.push(dv); }
    }
    // Iconic Norman Foster central glass cupola dome (R = 20 m, y = 26..47.0 m).
    const dome = new THREE.SphereGeometry(20.0, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.5);
    dome.scale(1, 1.05, 1);
    add(dome, 0, 26.0, 0, glass, GLASS);
    for (let i = 0; i < 6; i++) {
      add(new THREE.TorusGeometry(20.2, 0.35, 6, 24, Math.PI).rotateY(i * Math.PI / 6), 0, 26.0, 0, steel, METAL);
    }
    return true;
  }

  if (key === 'berliner_dom') {
    const sand = 0xbfb6a4, copper = 0x457567, gold = 0xd9b54e;
    // Neo-Baroque sandstone cathedral body (114 m x 73 m x 32 m).
    add(new THREE.BoxGeometry(72, 30, 112), 0, 15, 0, sand, STONE);
    // Grand central colonnaded drum + massive verdigris-copper dome + golden lantern cross (98.0 m).
    add(new THREE.CylinderGeometry(18.5, 19.5, 20, 24), 0, 40, 0, sand, STONE);
    const dome = new THREE.SphereGeometry(18.2, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.5);
    dome.scale(1, 1.48, 1);
    add(dome, 0, 50.0, 0, copper, COPPER);
    add(new THREE.CylinderGeometry(3.2, 4.0, 14, 12), 0, 83.0, 0, sand, STONE);
    add(new THREE.ConeGeometry(3.0, 6.0, 10), 0, 93.0, 0, copper, COPPER);
    add(new THREE.CylinderGeometry(0.3, 0.4, 2.0, 6), 0, 97.0, 0, gold, METAL);
    // Four symmetrical Neo-Baroque corner dome towers (64 m).
    for (const sx of [-28, 28]) for (const sz of [-36, 36]) {
      add(new THREE.BoxGeometry(13, 46, 13), sx, 23, sz, sand, STONE);
      const sd = new THREE.SphereGeometry(6.2, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.5);
      sd.scale(1, 1.5, 1);
      add(sd, sx, 46, sz, copper, COPPER);
      add(new THREE.ConeGeometry(1.6, 8, 8), sx, 59, sz, copper, COPPER);
    }
    return true;
  }

  return false;
}
