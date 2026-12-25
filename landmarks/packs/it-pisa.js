import * as THREE from 'three';

const STONE = { r: .58, m: .04 }, LEAD = { r: .52, m: .22 }, TILE = { r: .76, m: .02 }, METAL = { r: .28, m: .72 };

export function build(key, add) {
  if (key === 'leaning_tower_pisa') {
    const marble = 0xeee8da, shade = 0xd6cebc, dark = 0x706a5e;
    const tilt = 0.069; // Authentic 3.97 deg lean toward South (+Z).
    const c = Math.cos(tilt), s = Math.sin(tilt);
    const lean = (geom, lx, ly, lz, col, mat) => {
      geom.rotateX(tilt);
      add(geom, lx, ly * c - lz * s, ly * s + lz * c, col, mat);
    };
    // Solid blind-arcaded marble ground drum (R = 7.7 m, y = -1.0..11.0 m so tilted rim stays grounded).
    lean(new THREE.CylinderGeometry(7.7, 7.8, 12.0, 24), 0, 5.0, 0, marble, STONE);
    lean(new THREE.CylinderGeometry(8.0, 8.0, 1.0, 24), 0, 11.0, 0, shade, STONE);
    // Six colonnaded open loggia stories (y = 11.5..47.5 m, 6 m each).
    for (let st = 0; st < 6; st++) {
      const y0 = 11.5 + st * 6.0;
      lean(new THREE.CylinderGeometry(6.3, 6.3, 5.4, 20), 0, y0 + 2.7, 0, dark, STONE);
      lean(new THREE.CylinderGeometry(7.85, 7.85, 0.7, 24), 0, y0 + 5.7, 0, marble, STONE);
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        lean(new THREE.CylinderGeometry(0.28, 0.30, 5.2, 6), Math.cos(a) * 7.35, y0 + 2.7, Math.sin(a) * 7.35, marble, STONE);
      }
    }
    // Narrower recessed top belfry (y = 47.5..56.5 m -> tilted north rim peaks at ~56.7 m).
    lean(new THREE.CylinderGeometry(5.5, 5.6, 8.2, 20), 0, 51.6, 0, marble, STONE);
    lean(new THREE.CylinderGeometry(5.9, 5.9, 0.8, 20), 0, 56.1, 0, shade, STONE);
    return true;
  }

  if (key === 'pisa_baptistery') {
    const marble = 0xeee9dd, trim = 0xd9d1c0, lead = 0x737b80, terra = 0xc26340, bronze = 0x564c3a;
    // Lower Romanesque marble cylinder (R = 17.7 m, y = 0..17 m) + Gothic upper gallery (17..28 m).
    add(new THREE.CylinderGeometry(17.7, 17.9, 17, 28), 0, 8.5, 0, marble, STONE);
    add(new THREE.CylinderGeometry(18.1, 18.1, 1.4, 28), 0, 17.2, 0, trim, STONE);
    add(new THREE.CylinderGeometry(17.1, 17.4, 10.5, 28), 0, 22.8, 0, marble, STONE);
    // Iconic hemispherical lower roof (grey lead on East +X, terracotta tiles on West -X).
    const eastDome = new THREE.SphereGeometry(17.2, 18, 12, -Math.PI / 2, Math.PI, 0, Math.PI * 0.44);
    eastDome.scale(1, 1.12, 1);
    add(eastDome, 0, 28.0, 0, lead, LEAD);
    const westDome = new THREE.SphereGeometry(17.2, 18, 12, Math.PI / 2, Math.PI, 0, Math.PI * 0.44);
    westDome.scale(1, 1.12, 1);
    add(westDome, 0, 28.0, 0, terra, TILE);
    // Iconic central truncated conical dome rising to 52.0 m + bronze statue of St. John (54.9 m).
    add(new THREE.CylinderGeometry(3.2, 9.2, 15.0, 20), 0, 44.5, 0, lead, LEAD);
    add(new THREE.CylinderGeometry(3.5, 3.6, 1.2, 16), 0, 52.0, 0, marble, STONE);
    add(new THREE.CylinderGeometry(0.65, 0.85, 2.8, 8), 0, 53.5, 0, bronze, METAL);
    return true;
  }

  if (key === 'pisa_cathedral') {
    const marble = 0xeee8da, stripe = 0xbab3a2, lead = 0x767e84, terra = 0xc1603c;
    // Pisan Romanesque marble nave (E-W along X, 94 m long x 32 m wide) + transept (72 m N-S).
    add(new THREE.BoxGeometry(92, 24, 32), 0, 12, 0, marble, STONE);
    add(new THREE.BoxGeometry(28, 23, 72), 18, 11.5, 0, marble, STONE);
    // Decorative horizontal grey-marble stripe bands.
    for (const sy of [6, 14, 21]) add(new THREE.BoxGeometry(92.6, 1.0, 32.6), 0, sy, 0, stripe, STONE);
    // Stepped four-tier open arcaded western facade (-X = -46).
    add(new THREE.BoxGeometry(3.5, 31, 33), -46, 15.5, 0, marble, STONE);
    add(new THREE.BoxGeometry(3.8, 7, 17), -46, 33.5, 0, marble, STONE);
    // Pitched terracotta roofs.
    const nRoof = new THREE.ConeGeometry(23, 7, 4);
    nRoof.rotateY(Math.PI / 4);
    nRoof.scale(2.8, 1, 0.72);
    add(nRoof, 0, 27.5, 0, terra, TILE);
    // Elliptical crossing cupola at x = +18 rising to exact 48.0 m.
    add(new THREE.CylinderGeometry(8.5, 8.8, 7, 16), 18, 27.5, 0, marble, STONE);
    const dome = new THREE.SphereGeometry(8.4, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.5);
    dome.scale(1.12, 1.9, 0.92);
    add(dome, 18, 31.0, 0, lead, LEAD);
    add(new THREE.ConeGeometry(1.4, 2.2, 8), 18, 46.9, 0, marble, STONE);
    return true;
  }

  return false;
}
