import * as THREE from 'three';
import { veniceReliefMesh } from '../helpers.js?v=5.17.1';

const BRICK = { r: .76, m: .02 }, STONE = { r: .58, m: .04 }, LEAD = { r: .50, m: .24 }, METAL = { r: .24, m: .76 };

export function build(key, add, extraSigns) {
  if (key === 'st_marks_campanile') {
    const brick = 0xb55942, istrian = 0xeee9df, dark = 0x3b3532, roof = 0xc56b4d, gold = 0xe3bf4b;
    // Marble Loggetta pavilion at East base (+X) + tall fluted brick shaft (12 x 12 m, y = 0..49 m).
    add(new THREE.BoxGeometry(4.5, 9, 12.5), 8.2, 4.5, 0, istrian, STONE);
    add(new THREE.BoxGeometry(12.2, 49, 12.2), 0, 24.5, 0, brick, BRICK);
    // White Istrian-stone open belfry with 3 arches per face (y = 49..62 m).
    add(new THREE.BoxGeometry(12.8, 1.8, 12.8), 0, 49.9, 0, istrian, STONE);
    add(new THREE.BoxGeometry(9.4, 11.2, 9.4), 0, 56.4, 0, dark, STONE);
    for (const sx of [-5.4, 5.4]) for (const sz of [-5.4, 0, 5.4]) {
      add(new THREE.BoxGeometry(1.4, 11.5, 1.4), sx, 56.4, sz, istrian, STONE);
    }
    for (const sz of [-5.4, 5.4]) add(new THREE.BoxGeometry(1.4, 11.5, 1.4), 0, 56.4, sz, istrian, STONE);
    // Sculpted brick-and-Istrian-marble attic (y = 62..72 m) + tall pyramidal spire (y = 72..95.2 m) + gilded angel (98.6 m).
    add(new THREE.BoxGeometry(13.2, 1.8, 13.2), 0, 62.9, 0, istrian, STONE);
    add(new THREE.BoxGeometry(12.0, 8.4, 12.0), 0, 68.0, 0, brick, BRICK);
    add(new THREE.BoxGeometry(13.0, 1.2, 13.0), 0, 72.0, 0, istrian, STONE);
    for (const sx of [-5.7, 5.7]) for (const sz of [-5.7, 5.7]) {
      add(new THREE.BoxGeometry(1.1, 8.4, 1.1), sx, 68.0, sz, istrian, STONE);
    }
    // Istrian-stone high-relief panels: Winged Lion of St. Mark on N/S faces, Venice as Justice on E/W faces.
    if (extraSigns) {
      const panels = [
        [0, 67.9, 6.14, 0, 'lion'],
        [0, 67.9, -6.14, Math.PI, 'lion'],
        [6.14, 67.9, 0, Math.PI / 2, 'justice'],
        [-6.14, 67.9, 0, -Math.PI / 2, 'justice'],
      ];
      for (const [px, py, pz, ry, kind] of panels) {
        const panel = veniceReliefMesh(8.2, 6.2, kind);
        if (!panel) continue;
        panel.position.set(px, py, pz);
        panel.rotation.y = ry;
        extraSigns.push(panel);
      }
    }
    add(new THREE.ConeGeometry(8.5, 23.2, 4).rotateY(Math.PI / 4), 0, 83.8, 0, roof, BRICK);
    add(new THREE.CylinderGeometry(0.45, 0.75, 3.4, 8), 0, 96.9, 0, gold, METAL);
    return true;
  }

  if (key === 'st_marks_basilica') {
    const marble = 0xe8e0cf, gold = 0xd9b348, lead = 0x737d82, mosaic = 0xc99f42;
    // Byzantine Greek-cross masonry hall (74 m E-W x 60 m N-S x 18 m).
    add(new THREE.BoxGeometry(74, 18, 34), 0, 9, 0, marble, STONE);
    add(new THREE.BoxGeometry(34, 18, 60), 0, 9, 0, marble, STONE);
    // Ornate five-portal western facade (-X = -37) with gold mosaic tympana & Gothic ogee cresting.
    add(new THREE.BoxGeometry(4, 21, 52), -37, 10.5, 0, marble, STONE);
    for (const pz of [-18, -9, 0, 9, 18]) {
      add(new THREE.CylinderGeometry(3.2, 3.2, 2.0, 12, 1, false, 0, Math.PI).rotateZ(Math.PI / 2), -39, 14, pz, mosaic, METAL);
      add(new THREE.ConeGeometry(3.8, 5.5, 4).rotateY(Math.PI / 4), -37.5, 23.5, pz, marble, STONE);
    }
    // Five bulbous Byzantine lead-covered domes arranged in a Greek cross (central 43.0 m, 4 wings 37 m).
    const domes = [
      [0, 0, 9.6, 1.55, 43.0],
      [-21, 0, 7.6, 1.48, 37.5],
      [21, 0, 7.6, 1.48, 37.5],
      [0, -19, 7.6, 1.48, 37.5],
      [0, 19, 7.6, 1.48, 37.5]
    ];
    for (const [dx, dz, rad, scY, topY] of domes) {
      add(new THREE.CylinderGeometry(rad * 0.92, rad * 0.96, 5.5, 18), dx, 20.75, dz, marble, STONE);
      const bulb = new THREE.SphereGeometry(rad, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.62);
      bulb.scale(1, scY, 1);
      add(bulb, dx, 23.5, dz, lead, LEAD);
      const peakY = 23.5 + rad * scY;
      const lanH = Math.max(2.0, topY - peakY - 1.2);
      add(new THREE.CylinderGeometry(1.1, 1.5, lanH, 10), dx, peakY + lanH / 2, dz, marble, STONE);
      add(new THREE.CylinderGeometry(0.18, 0.22, 1.5, 6), dx, topY - 0.75, dz, gold, METAL);
    }
    return true;
  }

  if (key === 'rialto_bridge') {
    const marble = 0xeeeae0, trim = 0xd8d2c5, roof = 0x9b8f80;
    const yaw = -0.38; // Spans Grand Canal WNW-ESE.
    const place = (geom, lx, ly, lz, col, mat) => {
      geom.rotateY(yaw);
      const c = Math.cos(yaw), s = Math.sin(yaw);
      add(geom, lx * c + lz * s, ly, -lx * s + lz * c, col, mat);
    };
    // Canal bank abutments seated down to y = -4 m (clear: 0).
    for (const lx of [-21, 21]) place(new THREE.BoxGeometry(9, 8.5, 22), lx, 0.25, 0, marble, STONE);
    // Iconic single 28.8 m segmental white Istrian marble stone arch over the Grand Canal.
    const arch = new THREE.TorusGeometry(18.0, 1.8, 6, 20, Math.PI);
    arch.scale(1, 0.44, 1);
    for (const lz of [-9.5, -4.5, 0, 4.5, 9.5]) place(arch.clone(), 0, 0.6, lz, marble, STONE);
    // Ascending V-shaped stepped bridge deck & twin rows of 6 rising arcaded shop bays stopping cleanly at the central portico.
    for (const side of [-1, 1]) {
      const ramp = new THREE.BoxGeometry(22.0, 2.0, 21.5);
      ramp.rotateZ(-side * 0.21);
      place(ramp, side * 10.6, 5.2, 0, marble, STONE);
      for (const lz of [-7.2, 7.2]) {
        const arc = new THREE.BoxGeometry(15.5, 3.2, 3.8);
        arc.rotateZ(-side * 0.21);
        place(arc, side * 12.0, 7.3, lz, trim, STONE);
      }
    }
    // Central double-arch pedimented marble portico crowning the apex at exact 14.5 m.
    place(new THREE.BoxGeometry(8.4, 6.2, 22.4), 0, 9.6, 0, marble, STONE);
    const ped = new THREE.ConeGeometry(6.0, 2.4, 4);
    ped.rotateY(Math.PI / 4);
    ped.scale(0.95, 1, 2.55);
    place(ped, 0, 13.3, 0, roof, STONE);
    return true;
  }

  return false;
}
