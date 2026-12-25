import * as THREE from 'three';

const STEEL = { r: .22, m: .78 }, STONE = { r: .64, m: .03 }, COPPER = { r: .42, m: .34 };

export function build(key, add) {
  if (key === 'gateway_arch') {
    // Exact Saarinen weighted catenary formula: y = 693.8597 - 68.7672 * cosh(0.0100333 * x) in feet, scaled to 192 m.
    // Spans roughly N-S (along Z, rotated ~12 deg along the Mississippi Riverfront).
    const steel = 0xdde3e8, segs = 36, halfSpan = 96.0, H = 192.0;
    const bearing = -0.20, cB = Math.cos(bearing), sB = Math.sin(bearing);
    const cat = z => {
      const f = z / halfSpan; // -1..1
      return H * (1 - (Math.cosh(f * 2.99) - 1) / (Math.cosh(2.99) - 1));
    };
    const pts = [];
    for (let i = 0; i <= segs; i++) {
      const z = -halfSpan + (2 * halfSpan * i) / segs;
      pts.push(new THREE.Vector3(0, cat(z), z));
    }
    const up = new THREE.Vector3(0, 1, 0), tmpQ = new THREE.Quaternion(), tmpM = new THREE.Matrix4();
    for (let i = 0; i < segs; i++) {
      const a = pts[i], b = pts[i + 1], mid = a.clone().add(b).multiplyScalar(0.5);
      const dir = b.clone().sub(a), len = dir.length() + 0.6;
      // Equilateral triangular cross-section tapers from 16.5 m at legs to 5.2 m at 192 m apex!
      const t = 1 - mid.y / H;
      const r = 3.2 + t * 6.4;
      const seg = new THREE.CylinderGeometry(r, r, len, 3);
      tmpQ.setFromUnitVectors(up, dir.normalize());
      tmpM.makeRotationFromQuaternion(tmpQ);
      seg.applyMatrix4(tmpM);
      seg.rotateY(bearing);
      add(seg, mid.x * cB + mid.z * sB, mid.y, -mid.x * sB + mid.z * cB, steel, STEEL);
    }
    return true;
  }

  if (key === 'old_courthouse_stl') {
    const stone = 0xd6cfc0, copper = 0x4b7769, trim = 0xb5ae9e;
    // Cruciform Greek Revival sandstone courthouse (58 m x 58 m) + iconic 58.5 m cast-iron dome.
    add(new THREE.BoxGeometry(58, 16, 22), 0, 8, 0, stone, STONE);
    add(new THREE.BoxGeometry(22, 16, 58), 0, 8, 0, stone, STONE);
    add(new THREE.CylinderGeometry(11.5, 12.2, 14, 20), 0, 23, 0, trim, STONE);
    const dome = new THREE.SphereGeometry(11.2, 22, 12, 0, Math.PI * 2, 0, Math.PI * 0.5);
    dome.scale(1, 1.55, 1);
    add(dome, 0, 30, 0, copper, COPPER);
    add(new THREE.CylinderGeometry(2.6, 3.0, 6.5, 12), 0, 50.5, 0, stone, STONE);
    add(new THREE.ConeGeometry(2.4, 5.0, 12), 0, 56.0, 0, copper, COPPER);
    return true;
  }

  return false;
}
