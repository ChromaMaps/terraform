import * as THREE from 'three';

const METAL = { r: .28, m: .26 }, GLASS = { r: .18, m: .22 }, STONE = { r: .68, m: .02 };

export function build(key, add) {
  if (key === 'willis_tower') {
    const dark = 0x353e48, band = 0x62707e, white = 0xeef2f5;
    // Exact 3x3 bundled-tube layout (each tube 22.8 m square): heights 206, 272, 366, 442.1 m.
    const grid = [
      [-1, -1, 206], [0, -1, 272], [1, -1, 366],
      [-1,  0, 366], [0,  0, 442.1], [1,  0, 442.1],
      [-1,  1, 272], [0,  1, 366], [1,  1, 206],
    ];
    for (const [gx, gz, h] of grid) {
      add(new THREE.BoxGeometry(22.4, h, 22.4), gx * 22.8, h / 2, gz * 22.8, dark, METAL);
      for (const my of [125, 270, 364]) {
        if (my < h - 4) add(new THREE.BoxGeometry(23.1, 6.0, 23.1), gx * 22.8, my, gz * 22.8, band, METAL);
      }
    }
    // Iconic twin white broadcast antennas rising from the two 442.1 m summit tubes to exact 527.0 m.
    for (const ax of [0, 22.8]) {
      add(new THREE.CylinderGeometry(1.4, 2.8, 36, 10), ax, 442.1 + 18, 0, white, METAL);
      add(new THREE.CylinderGeometry(0.45, 1.3, 48.9, 8), ax, 478.1 + 24.45, 0, white, METAL);
    }
    return true;
  }

  if (key === 'hancock_chicago') {
    const dark = 0x333c46, brace = 0x738190, white = 0xeef2f5;
    // Tapered truncated dark-steel pyramid obelisk (base 78 x 49 m -> top 48 x 30 m, 343.7 m roof).
    const body = new THREE.CylinderGeometry(1, 1.62, 343.7, 4);
    body.rotateY(Math.PI / 4);
    body.scale(34, 1, 22);
    add(body, 0, 171.85, 0, dark, METAL);
    // Signature 5 stacked X-bracing diagonal tiers proud of the tapered facades.
    for (let tier = 0; tier < 5; tier++) {
      const y0 = tier * 68, y1 = y0 + 68, ym = (y0 + y1) / 2;
      const f0 = 1 - (y0 / 343.7) * 0.38, f1 = 1 - (y1 / 343.7) * 0.38;
      const w0 = 38.6 * f0, w1 = 38.6 * f1, d0 = 24.8 * f0, d1 = 24.8 * f1;
      add(new THREE.BoxGeometry(w1 * 2 + 1.4, 3.0, d1 * 2 + 1.4), 0, y1, 0, brace, METAL);
      const diag = (p0, p1) => {
        const v = p1.clone().sub(p0);
        const g = new THREE.BoxGeometry(2.2, v.length(), 2.2);
        g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.clone().normalize()));
        const m = p0.clone().add(p1).multiplyScalar(0.5);
        add(g, m.x, m.y, m.z, brace, METAL);
      };
      for (const sz of [-1, 1]) {
        diag(new THREE.Vector3(-w0, y0, sz * (d0 + 0.6)), new THREE.Vector3(w1, y1, sz * (d1 + 0.6)));
        diag(new THREE.Vector3(w0, y0, sz * (d0 + 0.6)), new THREE.Vector3(-w1, y1, sz * (d1 + 0.6)));
      }
      for (const sx of [-1, 1]) {
        diag(new THREE.Vector3(sx * (w0 + 0.6), y0, -d0), new THREE.Vector3(sx * (w1 + 0.6), y1, d1));
        diag(new THREE.Vector3(sx * (w0 + 0.6), y0, d0), new THREE.Vector3(sx * (w1 + 0.6), y1, -d1));
      }
    }
    // Twin white broadcast spires reaching exact 456.9 m.
    for (const sx of [-11, 11]) {
      add(new THREE.CylinderGeometry(1.2, 2.2, 54, 10), sx, 343.7 + 27, 0, white, METAL);
      add(new THREE.CylinderGeometry(0.35, 1.1, 59.2, 8), sx, 397.7 + 29.6, 0, white, METAL);
    }
    return true;
  }

  if (key === 'marina_city') {
    const conc = 0xcbc6bc, dark = 0x343c44;
    // Twin 179 m cylindrical scalloped "corncob" towers (spiral parking base + 16-petal balconies).
    for (const sx of [-26, 26]) {
      add(new THREE.CylinderGeometry(15.5, 15.5, 172, 16), sx, 86, 0, dark, GLASS);
      for (let y = 8; y <= 168; y += 7.5) {
        add(new THREE.CylinderGeometry(18.5, 18.2, 2.2, 16), sx, y, 0, conc, STONE);
      }
      // Central cylindrical elevator core extending to 179.0 m.
      add(new THREE.CylinderGeometry(5.5, 5.5, 179.0, 14), sx, 89.5, 0, conc, STONE);
    }
    return true;
  }

  if (key === 'pritzker_pavilion') {
    const steel = 0xe8edf2, bright = 0xd6dee6, stage = 0x8a6448, pipe = 0xcfd7de;
    const STEEL = { r: .22, m: .24 };
    // Wood-clad acoustic proscenium box + Frank Gehry's bright curved brushed stainless-steel ribbons (36.6 m).
    add(new THREE.BoxGeometry(36, 18, 20), 0, 9, -24, stage, STONE);
    const makeRibbon = (r, thick, h, arc) => {
      const sh = new THREE.Shape();
      for (let i = 0; i <= 12; i++) {
        const a = (i / 12) * arc;
        const px = Math.cos(a) * r, py = Math.sin(a) * r;
        if (i === 0) sh.moveTo(px, py); else sh.lineTo(px, py);
      }
      for (let i = 12; i >= 0; i--) {
        const a = (i / 12) * arc;
        sh.lineTo(Math.cos(a) * (r - thick), Math.sin(a) * (r - thick));
      }
      sh.closePath();
      const g = new THREE.ExtrudeGeometry(sh, { depth: h, bevelEnabled: false });
      g.rotateX(-Math.PI / 2);
      g.translate(0, -h / 2, 0);
      return g;
    };
    for (const [x, y, z, r, h, rx, ry, rz, arc, col] of [
      [0, 22, -24, 24, 24, -0.25, -2.35, 0, 1.6, steel],
      [-12, 20, -18, 18, 25, -0.22, -1.65, 0.24, 1.5, bright],
      [12, 20, -18, 18, 25, -0.22, -2.95, -0.24, 1.5, bright],
      [0, 24, -22, 16, 22, -0.32, -2.2, 0.1, 1.4, steel],
    ]) {
      const rib = makeRibbon(r, 1.4, h, arc);
      rib.rotateX(rx); rib.rotateY(ry); rib.rotateZ(rz);
      add(rib, x, y, z, col, STEEL);
    }
    // Signature arched brushed-steel pipe trellis spanning the Great Lawn (+Z).
    for (const z of [-4, 16, 36, 56]) {
      const arch = new THREE.TorusGeometry(28, 0.75, 6, 20, Math.PI);
      arch.scale(1, 0.55, 1);
      add(arch, 0, 0, z, pipe, STEEL);
    }
    return true;
  }

  return false;
}
