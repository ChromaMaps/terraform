import * as THREE from 'three';
import { signMesh } from '../helpers.js?v=5.19.0';

const STONE = { r: .64, m: .03 }, GLASS = { r: .14, m: .34 }, METAL = { r: .28, m: .60 }, GOLD = { r: .24, m: .85 };

export function build(key, add, extraSigns) {
  if (key === 'sagrada_familia') {
    const sand = 0xd6c1a2, warm = 0xc2a57e, star = 0xf2d97c;
    // Main cruciform basilica nave & transepts (rotated ~45° to Eixample grid).
    const bear = Math.PI / 4, cB = Math.cos(bear), sB = Math.sin(bear);
    const put = (g, x, y, z, col, m) => { g.rotateY(bear); add(g, x * cB + z * sB, y, -x * sB + z * cB, col, m); };
    put(new THREE.BoxGeometry(58, 42, 92), 0, 21, 0, sand, STONE);
    put(new THREE.BoxGeometry(68, 40, 28), 0, 20, 0, warm, STONE);
    // Helper for Gaudí's signature parabolic tapered lattice spires.
    const spire = (x, z, r, h, col = sand) => {
      const pts = [
        new THREE.Vector2(r, 0),
        new THREE.Vector2(r * 0.86, h * 0.35),
        new THREE.Vector2(r * 0.56, h * 0.70),
        new THREE.Vector2(r * 0.24, h * 0.94),
        new THREE.Vector2(0.01, h),
      ];
      put(new THREE.LatheGeometry(pts, 12), x, 0, z, col, STONE);
    };
    // Central 172.5 m Tower of Jesus Christ + golden cross finial.
    spire(0, 0, 11.5, 165.0, sand);
    put(new THREE.BoxGeometry(3.2, 9.0, 3.2), 0, 168.0, 0, star, GOLD);
    put(new THREE.BoxGeometry(8.5, 2.6, 2.6), 0, 169.5, 0, star, GOLD);
    // Four surrounding Evangelist towers (135 m).
    for (const [ex, ez] of [[-14, -14], [14, -14], [-14, 14], [14, 14]]) spire(ex, ez, 6.2, 135.0, warm);
    // Apse Tower of the Virgin Mary (138 m) crowned by luminous star.
    spire(0, -28, 7.6, 133.0, sand);
    put(new THREE.OctahedronGeometry(3.5, 0), 0, 135.0, -28, star, GOLD);
    // Nativity (east) & Passion (west) twin sets of 4 sculpted bell towers (98–112 m).
    for (const sx of [-32, 32]) {
      for (const [oz, h] of [[-14, 98], [-5, 112], [5, 112], [14, 98]]) spire(sx, oz, 3.6, h, sx > 0 ? sand : warm);
    }
    return true;
  }

  if (key === 'torre_glories') {
    const blue = 0x3b6f9c, red = 0xa83842, crown = 0xb8d6e6;
    // Iconic bullet/geyser LatheGeometry profile (R = 17.5 m -> smoothly domed apex at 144.4 m).
    const prof = [
      new THREE.Vector2(17.5, 0),
      new THREE.Vector2(17.5, 86),
      new THREE.Vector2(16.6, 108),
      new THREE.Vector2(14.0, 126),
      new THREE.Vector2(9.2, 138),
      new THREE.Vector2(3.8, 143.2),
      new THREE.Vector2(0.01, 144.4),
    ];
    add(new THREE.LatheGeometry(prof, 24), 0, 0, 0, blue, GLASS);
    // Warm crimson lower core glazing band & silvery glazed upper cap.
    add(new THREE.CylinderGeometry(17.7, 17.7, 46, 24), 0, 34, 0, red, GLASS);
    add(new THREE.CylinderGeometry(15.2, 17.0, 22, 24), 0, 114, 0, crown, GLASS);
    return true;
  }

  if (key === 'w_barcelona') {
    const silver = 0x9cb8c9, trim = 0xd6dfe4;
    // Iconic billowing sail-shaped hotel profile extruded as a curved vertical wedge (98.8 m tall).
    const sh = new THREE.Shape();
    sh.moveTo(-26, 0);
    sh.lineTo(26, 0);
    sh.quadraticCurveTo(30, 52, 8, 98.8);
    sh.lineTo(-10, 98.8);
    sh.quadraticCurveTo(-28, 48, -26, 0);
    const geo = new THREE.ExtrudeGeometry(sh, { depth: 16, bevelEnabled: false }).translate(0, 0, -8);
    add(geo, 0, 0, 0, silver, GLASS);
    // Low beachfront podium terrace.
    add(new THREE.BoxGeometry(72, 9, 34), 0, 4.5, 0, trim, METAL);
    // Signature luminous white "W" hotel mark near the apex of both broad silver-glass sail faces.
    if (extraSigns) {
      for (const [z, ry] of [[8.14, 0], [-8.14, Math.PI]]) {
        const wLogo = signMesh('W', 13.5, 10.5, {
          color: '#ffffff',
          font: '700 480px "Inter Tight","Segoe UI",sans-serif',
          lit: 0.72,
        });
        if (!wLogo) continue;
        wLogo.position.set(-0.6, 87.2, z);
        wLogo.rotation.y = ry;
        extraSigns.push(wLogo);
      }
    }
    return true;
  }

  return false;
}
