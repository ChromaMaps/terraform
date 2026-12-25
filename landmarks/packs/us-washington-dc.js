import * as THREE from 'three';

const MARBLE = { r: .42, m: .04 }, STONE = { r: .62, m: .03 }, BRONZE = { r: .36, m: .58 };

export function build(key, add) {
  if (key === 'washington_monument') {
    const lower = 0xeee9dc, upper = 0xdcd6c8;
    // Lower marble shaft (0..46 m, 16.8 m square -> 14.9 m) & iconic slightly darker upper quarry shaft (46..152.4 m -> 10.5 m).
    add(new THREE.CylinderGeometry(10.55, 11.88, 46.0, 4).rotateY(Math.PI / 4), 0, 23.0, 0, lower, MARBLE);
    add(new THREE.CylinderGeometry(7.42, 10.55, 106.4, 4).rotateY(Math.PI / 4), 0, 46.0 + 53.2, 0, upper, MARBLE);
    // 16.9 m pyramidal marble apex reaching exact 169.3 m.
    add(new THREE.ConeGeometry(7.42, 16.9, 4).rotateY(Math.PI / 4), 0, 152.4 + 8.45, 0, upper, MARBLE);
    return true;
  }

  if (key === 'us_capitol') {
    const white = 0xf2f0ea, trim = 0xd9d5cc, dark = 0x3b444c, bronze = 0x5c5b53;
    // Grand symmetrical Neoclassical wings running N-S (224 m total length along Z).
    add(new THREE.BoxGeometry(52, 22, 74), 0, 11, 0, white, MARBLE);         // Central rotunda block
    add(new THREE.BoxGeometry(40, 18, 218), 0, 9, 0, white, MARBLE);         // Connecting hyphens
    for (const sz of [-84, 84]) {
      add(new THREE.BoxGeometry(66, 21, 52), 0, 10.5, sz, white, MARBLE);    // Senate (N) & House (S) wings
      add(new THREE.BoxGeometry(68, 2.0, 54), 0, 21.5, sz, trim, STONE);
    }
    // Iconic tiered cast-iron Capitol Dome (22..82 m) + lantern + Statue of Freedom (88.0 m).
    add(new THREE.CylinderGeometry(16.8, 17.6, 12, 28), 0, 28, 0, white, MARBLE);
    add(new THREE.CylinderGeometry(15.2, 16.2, 11, 28), 0, 39.5, 0, trim, STONE);
    add(new THREE.CylinderGeometry(13.8, 14.4, 6.5, 24), 0, 48.25, 0, dark, STONE);
    const dome = [
      new THREE.Vector2(14.0, 0.0),
      new THREE.Vector2(13.6, 5.5),
      new THREE.Vector2(11.4, 12.0),
      new THREE.Vector2(7.6, 17.5),
      new THREE.Vector2(3.8, 21.0),
    ];
    add(new THREE.LatheGeometry(dome, 28), 0, 51.5, 0, white, MARBLE);
    add(new THREE.CylinderGeometry(3.4, 3.8, 9.5, 16), 0, 77.25, 0, white, MARBLE);
    add(new THREE.CylinderGeometry(0.65, 1.0, 6.0, 8), 0, 85.0, 0, bronze, BRONZE);
    return true;
  }

  if (key === 'lincoln_memorial') {
    const marble = 0xf0ece3, trim = 0xd8d2c5, dark = 0x3b3833;
    // Stepped marble stylobate podium + 36-column Greek Doric peristyle (57.8 m N-S x 36.1 m E-W, 30 m tall).
    add(new THREE.BoxGeometry(42, 4.5, 64), 0, 2.25, 0, trim, STONE);
    add(new THREE.BoxGeometry(36.1, 3.5, 57.8), 0, 6.25, 0, marble, MARBLE);
    add(new THREE.BoxGeometry(24, 15, 44), 0, 15.5, 0, dark, STONE);
    for (let i = 0; i < 12; i++) {
      const z = -26.5 + i * (53.0 / 11);
      for (const x of [-16.2, 16.2]) add(new THREE.CylinderGeometry(0.95, 1.15, 13.5, 12), x, 14.75, z, marble, MARBLE);
    }
    for (let i = 1; i < 7; i++) {
      const x = -16.2 + i * (32.4 / 7);
      for (const z of [-26.5, 26.5]) add(new THREE.CylinderGeometry(0.95, 1.15, 13.5, 12), x, 14.75, z, marble, MARBLE);
    }
    add(new THREE.BoxGeometry(35.8, 4.5, 57.4), 0, 23.75, 0, marble, MARBLE);
    add(new THREE.BoxGeometry(28.0, 4.0, 48.0), 0, 28.0, 0, marble, MARBLE);
    return true;
  }

  if (key === 'jefferson_memorial') {
    const marble = 0xf2eee5, trim = 0xd9d2c4, dark = 0x3f3b36;
    // Circular stepped marble stylobate + 26-column Ionic peristyle rotunda + shallow dome (39.3 m).
    add(new THREE.CylinderGeometry(28, 31, 4.5, 32), 0, 2.25, 0, trim, STONE);
    for (let i = 0; i < 20; i++) {
      const a = i * Math.PI * 2 / 20;
      add(new THREE.CylinderGeometry(0.85, 0.95, 14.0, 10), Math.cos(a) * 23.5, 11.5, Math.sin(a) * 23.5, marble, MARBLE);
    }
    add(new THREE.CylinderGeometry(16, 16, 13, 24), 0, 11, 0, dark, STONE);
    add(new THREE.CylinderGeometry(25.0, 25.0, 5.2, 32), 0, 21.1, 0, marble, MARBLE);
    const dome = new THREE.SphereGeometry(22.5, 28, 14, 0, Math.PI * 2, 0, Math.PI * 0.5);
    dome.scale(1, 0.69, 1);
    add(dome, 0, 23.7, 0, marble, MARBLE);
    // North facing classical pedimented Ionic portico (-Z).
    add(new THREE.BoxGeometry(24, 14, 12), 0, 11.5, -24, marble, MARBLE);
    const ped = new THREE.Shape(); ped.moveTo(-12.5, 0); ped.lineTo(12.5, 0); ped.lineTo(0, 4.8); ped.closePath();
    add(new THREE.ExtrudeGeometry(ped, { depth: 12, bevelEnabled: false }).translate(0, 0, -6), 0, 18.5, -24, marble, MARBLE);
    return true;
  }

  return false;
}
