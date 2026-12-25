import * as THREE from 'three';
import { GLASS, STEEL, TURF, signMesh, clockDialMat } from './helpers.js?v=5.17.0';

export function buildEU(key, add, extraSigns) {
  if (key === 'oslo_opera') {
    // Oslo Opera House: Snøhetta's sculptural Carrara-marble roof ramps dipping to fjord level, curved oak foyer & ribbed aluminum fly tower.
    const marble = 0xf2f2f0, stone = 0xd9d8d3, alu = 0xd2d8dd, oak = 0x9c6e42, dark = 0x62707a;
    const wedge = (pts, depth) => {
      const sh = new THREE.Shape();
      sh.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) sh.lineTo(pts[i][0], pts[i][1]);
      sh.closePath();
      return new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: false }).translate(0, 0, -depth / 2);
    };
    // Broad marble fjord plinth dipping cleanly to water level.
    add(new THREE.BoxGeometry(118, 1.4, 96), 0, 0.7, 2, marble, { r: 0.56, m: 0.03 });
    // Sweeping dramatic main white Carrara marble roof ramp descending from west fly-tower edge down to east water edge!
    add(wedge([[-42, 0.5], [56, 0.5], [56, 1.6], [-10, 22.5], [-42, 22.5]], 64), 0, 0, -2, marble, { r: 0.54, m: 0.03 });
    // Sweeping angled south-facing public walkway ramp dipping smoothly to the forecourt plaza.
    add(wedge([[-38, 0.5], [46, 0.5], [46, 1.8], [6, 15.5], [-38, 15.5]], 34).rotateY(Math.PI / 2), 6, 0, 22, marble, { r: 0.54, m: 0.03 });
    // Crisp angled secondary roof plane bridging the north-west terrace.
    add(wedge([[-42, 1.4], [14, 1.4], [14, 16.5], [-42, 24.5]], 26), -6, 0, -30, stone, { r: 0.58, m: 0.03 });
    // Cantilevered glass lobby curtain wall wrapping the sunlit south & east sides + warm curved oak auditorium wave visible inside!
    add(new THREE.BoxGeometry(58, 13.5, 48), -4, 7.5, -2, 0x2c566c, GLASS);
    add(new THREE.CylinderGeometry(18, 18, 12.2, 20), -8, 6.8, -4, oak, { r: 0.62, m: 0.02 });
    for (let x = -30; x <= 22; x += 6.5) add(new THREE.BoxGeometry(0.45, 13.8, 49.0), x, 7.6, -2, dark, STEEL);
    // Signature vertical ribbed brushed-aluminum fly-tower cube (38 m).
    add(new THREE.BoxGeometry(36, 38, 34), -24, 19, -14, alu, { r: 0.28, m: 0.56 });
    for (let z = -30; z <= 2; z += 3.2) add(new THREE.BoxGeometry(37.0, 36.5, 0.65), -24, 19, z, marble, { r: 0.34, m: 0.44 });
    add(new THREE.BoxGeometry(38.2, 2.0, 36.2), -24, 38.0, -14, stone, { r: 0.56, m: 0.04 });
  } else if (key === 'atomium') {
    // Atomium (Brussels): 102 m stainless-steel iron crystal with 9 spheres (R = 9 m), connecting tubes & bipods.
    const steel = 0xdce2e6, tube = 0xc4ccd2, baseCol = 0x454d54;
    const S = 29; // half-edge of unit cube -> diagonal ~100 m
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.atan(Math.SQRT1_2), Math.PI / 4, 0, 'YXZ'));
    const pts = [];
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) {
      pts.push(new THREE.Vector3(sx * S, sy * S, sz * S).applyQuaternion(q));
    }
    const minY = Math.min(...pts.map(p => p.y));
    const lift = new THREE.Vector3(0, -minY + 11, 0);
    const center = lift.clone();
    const worldPts = pts.map(p => p.clone().add(lift));
    add(new THREE.CylinderGeometry(16, 18, 4.5, 24), 0, 2.25, 0, baseCol);
    const link = (a, b, r, col) => {
      const v = b.clone().sub(a), len = v.length();
      const g = new THREE.CylinderGeometry(r, r, len, 6);
      g.applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.normalize())));
      const m = a.clone().add(b).multiplyScalar(0.5);
      add(g, m.x, m.y, m.z, col, STEEL);
    };
    // 9 reflective stainless-steel spheres (8 corners + 1 center).
    for (const p of [...worldPts, center]) add(new THREE.SphereGeometry(9, 16, 12), p.x, p.y, p.z, steel, { r: 0.16, m: 0.72 });
    // Connect center to all 8 corners + 12 cube edges.
    for (let i = 0; i < 8; i++) {
      link(center, worldPts[i], 1.5, tube);
      for (let j = i + 1; j < 8; j++) {
        if (Math.abs(worldPts[i].distanceTo(worldPts[j]) - S * 2) < 1) link(worldPts[i], worldPts[j], 1.5, tube);
      }
    }
    // 3 supporting diagonal bipod legs from the lowest middle spheres to ground.
    const low = worldPts.slice().sort((a, b) => a.y - b.y).slice(1, 4);
    for (const p of low) link(p, new THREE.Vector3(p.x * 1.12, 0, p.z * 1.12), 1.4, baseCol);
  } else if (key === 'cologne_dom') {
    // Cologne Cathedral (Kölner Dom): twin 157.4 m openwork Gothic west spires, angled flying buttresses, nave, transept & crossing flèche.
    const stone = 0x9b968d, dark = 0x63605a, trim = 0xb5afa3, roof = 0x52766b, glass = 0x264454;
    const gableRoof = (len, span, rise) => {
      const sh = new THREE.Shape();
      sh.moveTo(-span / 2, 0); sh.lineTo(span / 2, 0); sh.lineTo(0, rise); sh.closePath();
      return new THREE.ExtrudeGeometry(sh, { depth: len, bevelEnabled: false }).translate(0, 0, -len / 2);
    };
    const strut = (ax, ay, az, bx, by, bz, r, c) => {
      const v = new THREE.Vector3(bx - ax, by - ay, bz - az), len = v.length();
      const g = new THREE.BoxGeometry(r * 1.4, len, r * 2.0);
      g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.normalize()));
      add(g, (ax + bx) / 2, (ay + by) / 2, (az + bz) / 2, c, { r: 0.64, m: 0.03 });
    };
    // Main nave (W–E along X, ~140 m), lower side aisles & crossing transept (~86 m along Z).
    add(new THREE.BoxGeometry(118, 43, 30), 10, 21.5, 0, stone, { r: 0.66, m: 0.03 });
    add(new THREE.BoxGeometry(122, 22, 48), 10, 11, 0, dark, { r: 0.68, m: 0.03 });
    add(new THREE.BoxGeometry(30, 43, 86), 18, 21.5, 0, stone, { r: 0.66, m: 0.03 });
    // Pitched patinated-copper nave & transept roofs + ornate gable peaks on transept ends.
    add(gableRoof(118, 31.2, 18.5).rotateY(Math.PI / 2), 10, 43, 0, roof, { r: 0.44, m: 0.32 });
    add(gableRoof(86, 31.2, 18.5), 18, 43, 0, roof, { r: 0.44, m: 0.32 });
    for (const sz of [-43.3, 43.3]) {
      add(new THREE.BoxGeometry(12, 24, 1.0), 18, 24, sz, glass, GLASS);
      add(new THREE.ConeGeometry(2.0, 12, 4), 18, 66, sz, trim, { r: 0.64, m: 0.03 });
    }
    // East polygonal choir apse & tall clerestory lancets.
    add(new THREE.CylinderGeometry(15.5, 16.5, 43, 12), 68, 21.5, 0, stone, { r: 0.66, m: 0.03 });
    add(new THREE.ConeGeometry(16.8, 18.5, 12), 68, 52.25, 0, roof, { r: 0.44, m: 0.32 });
    // Slender central crossing flèche spire (109 m).
    add(new THREE.CylinderGeometry(1.5, 3.0, 24, 8), 18, 70, 0, dark, { r: 0.50, m: 0.24 });
    add(new THREE.ConeGeometry(2.4, 30, 8), 18, 95, 0, roof, { r: 0.44, m: 0.32 });
    // Twin iconic 157.4 m multi-tiered openwork Gothic west spires flanking the west portal gable.
    add(new THREE.BoxGeometry(24, 48, 56), -52, 24, 0, stone, { r: 0.66, m: 0.03 });
    add(gableRoof(4, 24, 18).rotateY(Math.PI / 2), -64.5, 40, 0, trim, { r: 0.64, m: 0.03 });
    add(new THREE.BoxGeometry(1.6, 26, 11), -64.5, 22, 0, glass, GLASS);
    for (const sz of [-18.5, 18.5]) {
      // Lower buttressed tower shaft + tall Gothic belfry lancets.
      add(new THREE.BoxGeometry(20, 74, 20), -52, 37, sz, stone, { r: 0.66, m: 0.03 });
      for (const wy of [26, 52]) {
        add(new THREE.BoxGeometry(20.6, 16, 6.5), -52, wy, sz, glass, GLASS);
        add(new THREE.BoxGeometry(6.5, 16, 20.6), -52, wy, sz, glass, GLASS);
      }
      // Corner buttress piers & upper Gothic lantern stages tapering smoothly to 157.4 m.
      for (const [ox, oz] of [[-9.2, -9.2], [9.2, -9.2], [-9.2, 9.2], [9.2, 9.2]]) {
        add(new THREE.BoxGeometry(3.4, 86, 3.4), -52 + ox, 43, sz + oz, dark, { r: 0.68, m: 0.03 });
        add(new THREE.ConeGeometry(2.0, 18, 4), -52 + ox, 95, sz + oz, trim, { r: 0.64, m: 0.03 });
      }
      add(new THREE.BoxGeometry(15.5, 22, 15.5), -52, 85, sz, dark, { r: 0.68, m: 0.03 });
      add(new THREE.CylinderGeometry(6.2, 8.2, 18, 8), -52, 105, sz, stone, { r: 0.66, m: 0.03 });
      add(new THREE.ConeGeometry(7.2, 43.4, 8), -52, 135.7, sz, dark, { r: 0.66, m: 0.03 });
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2;
        add(new THREE.ConeGeometry(1.3, 12, 4), -52 + Math.cos(a) * 7.6, 114, sz + Math.sin(a) * 7.6, trim, { r: 0.64, m: 0.03 });
      }
    }
    // Rhythmic outer piers, pinnacles & true angled flying-buttress flyers along nave walls.
    for (let x = -34; x <= 56; x += 12) {
      if (Math.abs(x - 18) < 13) continue;
      for (const side of [-1, 1]) {
        add(new THREE.BoxGeometry(2.4, 33, 4.2), x, 16.5, side * 24.5, dark, { r: 0.68, m: 0.03 });
        add(new THREE.ConeGeometry(1.6, 11, 4), x, 38.5, side * 24.5, trim, { r: 0.64, m: 0.03 });
        strut(x, 26, side * 23.0, x, 37, side * 15.0, 0.9, trim);
        strut(x, 20, side * 23.0, x, 30, side * 15.0, 0.9, dark);
        add(new THREE.BoxGeometry(3.8, 12, 0.6), x, 32, side * 15.2, glass, GLASS);
      }
    }
  } else if (key === 'louvre_pyramid') {
    // Louvre Pyramid (Cour Napoléon): main 35.4 m × 21.6 m glass pyramid + 3 flanking pyramids & reflecting pool.
    const bearing = -0.43; // Cour Napoléon axis
    const rot = g => g.rotateY(bearing);
    const addPyr = (px, pz, w, h) => {
      const r0 = w * 0.7071;
      add(rot(new THREE.ConeGeometry(r0, h, 4).rotateY(Math.PI / 4).translate(px, h / 2, pz)), 0, 0, 0, 0x457c90, GLASS);
      const ribLen = Math.hypot(w / 2, w / 2, h);
      for (let c = 0; c < 4; c++) {
        const sx = c % 2 ? 1 : -1, sz = c < 2 ? 1 : -1;
        const rib = new THREE.CylinderGeometry(0.13, 0.17, ribLen, 4);
        const dir = new THREE.Vector3(-sx * w / 2, h, -sz * w / 2).normalize();
        rib.applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir)));
        add(rot(rib.translate(px + sx * w / 4, h / 2, pz + sz * w / 4)), 0, 0, 0, 0xd4dbdf, STEEL);
      }
      for (let k = 1; k <= (w > 20 ? 5 : 2); k++) {
        const rk = r0 * k / (w > 20 ? 6 : 3);
        add(rot(new THREE.CylinderGeometry(rk, rk + 0.08, 0.1, 4, true).rotateY(Math.PI / 4).translate(px, h * (1 - k / (w > 20 ? 6 : 3)), pz)), 0, 0, 0, 0xd4dbdf, STEEL);
      }
    };
    add(rot(new THREE.BoxGeometry(54, 0.4, 54).translate(0, 0.2, 0)), 0, 0, 0, 0x2b6275, GLASS);
    add(rot(new THREE.BoxGeometry(36.8, 0.6, 36.8).translate(0, 0.3, 0)), 0, 0, 0, 0xd5d0c6);
    addPyr(0, 0, 35.4, 21.6);
    for (const [qx, qz] of [[-24, 24], [24, 24], [0, -28]]) addPyr(qx, qz, 9.5, 5.8);
  } else if (key === 'arc_triomphe') {
    // Arc de Triomphe (Paris): 50 m × 45 m × 22 m limestone arch with piers, relief bands & vaulted openings.
    const stone = 0xd8d1c1, dark = 0xa9a18e, cream = 0xe3dccb, bearing = -0.46;
    const rot = g => g.rotateY(bearing);
    // Stepped circular granite plinth.
    add(rot(new THREE.CylinderGeometry(28, 29, 0.7, 32).translate(0, 0.35, 0)), 0, 0, 0, dark);
    // Four piers framing central vault (14.6 m) and projecting pedestal reliefs.
    for (const sx of [-14.8, 14.8]) {
      add(rot(new THREE.BoxGeometry(15.2, 31, 22).translate(sx, 15.5, 0)), 0, 0, 0, stone);
      add(rot(new THREE.BoxGeometry(16.4, 3.2, 23.4).translate(sx, 1.6, 0)), 0, 0, 0, dark);
      // High-relief sculptural group blocks (La Marseillaise etc.) on front & back piers.
      for (const sz of [-11.5, 11.5]) {
        add(rot(new THREE.BoxGeometry(5.6, 11.5, 1.6).translate(sx, 12.5, sz)), 0, 0, 0, cream);
        add(rot(new THREE.BoxGeometry(8.5, 1.4, 1.2).translate(sx, 18.8, sz)), 0, 0, 0, dark);
      }
      // Subtle recessed side-arch niche along E/W faces.
      add(rot(new THREE.BoxGeometry(15.6, 16, 8.2).translate(sx, 10, 0)), 0, 0, 0, 0x3b3831);
    }
    // Arch spandrel wall + closed curved barrel vault opening.
    const archShape = new THREE.Shape();
    archShape.moveTo(-22.5, 22); archShape.lineTo(-22.5, 34); archShape.lineTo(22.5, 34); archShape.lineTo(22.5, 22);
    archShape.lineTo(7.4, 22);
    archShape.absarc(0, 22, 7.4, 0, Math.PI, false);
    archShape.closePath();
    add(rot(new THREE.ExtrudeGeometry(archShape, { depth: 22, bevelEnabled: false }).translate(0, 0, -11)), 0, 0, 0, stone);
    // Grand sculpted frieze, projecting cornice, attic parapet & crown moulding (34–50 m).
    add(rot(new THREE.BoxGeometry(45.8, 3.8, 22.8).translate(0, 35.9, 0)), 0, 0, 0, cream);
    add(rot(new THREE.BoxGeometry(48.0, 2.4, 25.0).translate(0, 39.0, 0)), 0, 0, 0, dark);
    add(rot(new THREE.BoxGeometry(45.8, 8.2, 22.8).translate(0, 44.3, 0)), 0, 0, 0, stone);
    for (let x = -18; x <= 18; x += 6) {
      for (const sz of [-11.6, 11.6]) add(rot(new THREE.BoxGeometry(2.6, 2.6, 0.5).translate(x, 44.5, sz)), 0, 0, 0, cream);
    }
    add(rot(new THREE.BoxGeometry(47.4, 1.5, 24.4).translate(0, 49.2, 0)), 0, 0, 0, dark);
  } else if (key === 'notre_dame') {
    // Notre-Dame de Paris: sculpted West triple-portal facade, rose windows, twin 69 m Gothic towers, angled flying buttresses & 96 m flèche.
    const stone = 0xd9d1be, trim = 0xe6dfd0, dark = 0x9b9484, lead = 0x5c646b, glass = 0x28475a, gold = 0xd8b44c, bearing = -0.38;
    const rot = g => g.rotateY(bearing);
    const gable = (len, span, rise) => {
      const sh = new THREE.Shape();
      sh.moveTo(-span / 2, 0); sh.lineTo(span / 2, 0); sh.lineTo(0, rise); sh.closePath();
      return new THREE.ExtrudeGeometry(sh, { depth: len, bevelEnabled: false }).translate(0, 0, -len / 2);
    };
    const flyer = (ax, ay, az, bx, by, bz) => {
      const v = new THREE.Vector3(bx - ax, by - ay, bz - az), len = v.length();
      const g = new THREE.BoxGeometry(1.4, len, 1.8);
      g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.normalize()));
      add(rot(g.translate((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2)), 0, 0, 0, trim, { r: 0.62, m: 0.03 });
    };
    // Nave, lower side aisles, transept, semicircular choir apse & crisp lead gable roofs.
    add(rot(new THREE.BoxGeometry(108, 35, 28).translate(10, 17.5, 0)), 0, 0, 0, stone, { r: 0.64, m: 0.03 });
    add(rot(new THREE.BoxGeometry(110, 18, 42).translate(10, 9, 0)), 0, 0, 0, dark, { r: 0.66, m: 0.03 });
    add(rot(new THREE.BoxGeometry(18, 35, 50).translate(14, 17.5, 0)), 0, 0, 0, stone, { r: 0.64, m: 0.03 });
    add(rot(gable(108, 29.2, 13.5).rotateY(Math.PI / 2).translate(10, 35, 0)), 0, 0, 0, lead, { r: 0.48, m: 0.24 });
    add(rot(gable(50, 19.2, 12.5).translate(14, 35, 0)), 0, 0, 0, lead, { r: 0.48, m: 0.24 });
    add(rot(new THREE.CylinderGeometry(14.5, 15.5, 35, 14).translate(62, 17.5, 0)), 0, 0, 0, stone, { r: 0.64, m: 0.03 });
    add(rot(new THREE.ConeGeometry(15.6, 13.5, 14).translate(62, 41.75, 0)), 0, 0, 0, lead, { r: 0.48, m: 0.24 });
    // North & South transept grand rose windows + Gothic gables.
    for (const sz of [-25.3, 25.3]) {
      add(rot(new THREE.CylinderGeometry(5.6, 5.6, 0.8, 18).rotateX(Math.PI / 2).translate(14, 24, sz)), 0, 0, 0, glass, GLASS);
      add(rot(new THREE.TorusGeometry(5.7, 0.45, 6, 18).translate(14, 24, sz)), 0, 0, 0, trim, { r: 0.62, m: 0.03 });
    }
    // Sculpted West Facade: triple recessed portals, Gallery of Kings band, West Rose Window & open arcade gallery.
    add(rot(new THREE.BoxGeometry(20, 44, 43).translate(-48, 22, 0)), 0, 0, 0, stone, { r: 0.64, m: 0.03 });
    for (const pz of [-13.5, 0, 13.5]) {
      add(rot(new THREE.BoxGeometry(2.8, 12.5, 7.6).translate(-57.6, 6.25, pz)), 0, 0, 0, 0x3b3832, { r: 0.82, m: 0.0 });
      add(rot(new THREE.ConeGeometry(5.2, 5.5, 4).rotateY(Math.PI / 4).translate(-58.0, 14.5, pz)), 0, 0, 0, trim, { r: 0.62, m: 0.03 });
    }
    add(rot(new THREE.BoxGeometry(21.0, 2.2, 44.2).translate(-48, 18.2, 0)), 0, 0, 0, trim, { r: 0.62, m: 0.03 });
    add(rot(new THREE.BoxGeometry(21.0, 2.2, 44.2).translate(-48, 34.0, 0)), 0, 0, 0, trim, { r: 0.62, m: 0.03 });
    add(rot(new THREE.CylinderGeometry(5.2, 5.2, 1.2, 18).rotateZ(Math.PI / 2).translate(-58.3, 26.2, 0)), 0, 0, 0, glass, GLASS);
    add(rot(new THREE.TorusGeometry(5.3, 0.45, 6, 18).rotateY(Math.PI / 2).translate(-58.5, 26.2, 0)), 0, 0, 0, trim, { r: 0.62, m: 0.03 });
    // Twin iconic 69 m flat-topped Gothic west bell towers with tall louvered twin belfry lancets.
    for (const sz of [-14.2, 14.2]) {
      add(rot(new THREE.BoxGeometry(16, 69, 14.5).translate(-48, 34.5, sz)), 0, 0, 0, stone, { r: 0.64, m: 0.03 });
      for (const lz of [-2.8, 2.8]) {
        add(rot(new THREE.BoxGeometry(16.6, 16.5, 2.8).translate(-48, 54.5, sz + lz)), 0, 0, 0, 0x35393e, { r: 0.68, m: 0.05 });
      }
      add(rot(new THREE.BoxGeometry(17.2, 2.2, 15.6).translate(-48, 68.5, sz)), 0, 0, 0, trim, { r: 0.62, m: 0.03 });
    }
    // Slender reconstructed 96 m central crossing flèche spire + golden rooster finial.
    add(rot(new THREE.CylinderGeometry(1.8, 3.2, 16, 8).translate(14, 54, 0)), 0, 0, 0, dark, { r: 0.50, m: 0.24 });
    add(rot(new THREE.ConeGeometry(2.1, 31, 8).translate(14, 77.5, 0)), 0, 0, 0, lead, { r: 0.46, m: 0.28 });
    add(rot(new THREE.CylinderGeometry(0.15, 0.25, 3.5, 6).translate(14, 94.5, 0)), 0, 0, 0, gold, { r: 0.24, m: 0.85 });
    // True angled flying-buttress arches leaping from outer pinnacle piers to nave clerestory.
    for (let x = -28; x <= 52; x += 11) {
      if (Math.abs(x - 14) < 11) continue;
      for (const side of [-1, 1]) {
        add(rot(new THREE.BoxGeometry(2.0, 26, 3.8).translate(x, 13, side * 22.0)), 0, 0, 0, dark, { r: 0.66, m: 0.03 });
        add(rot(new THREE.ConeGeometry(1.2, 6.2, 4).translate(x, 29.1, side * 22.0)), 0, 0, 0, trim, { r: 0.62, m: 0.03 });
        flyer(x, 23, side * 20.8, x, 33, side * 13.8);
        add(rot(new THREE.BoxGeometry(3.5, 10, 0.6).translate(x, 27, side * 14.2)), 0, 0, 0, glass, GLASS);
      }
    }
  } else if (key === 'grossmunster') {
    // Grossmünster (Zurich): twin 62 m neo-Romanesque limestone towers with copper domes, arcades & buttresses.
    const stone = 0xc9c3b4, dark = 0x9c9688, copper = 0x567f73, roof = 0x7d4c3f, win = 0x273944;
    const gable = (len, span, rise) => {
      const sh = new THREE.Shape();
      sh.moveTo(-span / 2, 0); sh.lineTo(span / 2, 0); sh.lineTo(0, rise); sh.closePath();
      return new THREE.ExtrudeGeometry(sh, { depth: len, bevelEnabled: false }).translate(0, 0, -len / 2);
    };
    const bearing = -0.35;
    const rot = g => g.rotateY(bearing);
    add(rot(new THREE.BoxGeometry(58, 28, 28).translate(10, 14, 0)), 0, 0, 0, stone);
    add(rot(gable(58, 29, 13).rotateY(Math.PI / 2).translate(10, 28, 0)), 0, 0, 0, roof);
    add(rot(new THREE.BoxGeometry(20, 18, 24).translate(42, 9, 0)), 0, 0, 0, stone);
    add(rot(new THREE.ConeGeometry(13.5, 9, 8).translate(42, 22.5, 0)), 0, 0, 0, roof);
    // Clerestory Romanesque window rhythm & buttress pilasters along nave flanks.
    for (let x = -12; x <= 32; x += 8.8) {
      for (const sz of [-14.2, 14.2]) {
        add(rot(new THREE.BoxGeometry(2.2, 8.5, 0.6).translate(x, 18, sz)), 0, 0, 0, win, GLASS);
        add(rot(new THREE.BoxGeometry(1.4, 26, 1.8).translate(x + 4.4, 13, sz)), 0, 0, 0, dark);
      }
    }
    // Twin Karlsturm & Glockenturm towers (62 m) with arched belfry windows & stone cornice tiers.
    for (const sz of [-11, 11]) {
      add(rot(new THREE.BoxGeometry(11.5, 44, 11.5).translate(-22, 22, sz)), 0, 0, 0, stone);
      for (const cy of [18, 30, 44]) {
        add(rot(new THREE.BoxGeometry(12.3, 1.4, 12.3).translate(-22, cy, sz)), 0, 0, 0, dark);
      }
      add(rot(new THREE.BoxGeometry(11.9, 5.2, 4.2).translate(-22, 36, sz)), 0, 0, 0, win, GLASS);
      add(rot(new THREE.BoxGeometry(4.2, 5.2, 11.9).translate(-22, 36, sz)), 0, 0, 0, win, GLASS);
      add(rot(new THREE.CylinderGeometry(4.5, 5.3, 10, 8).translate(-22, 50, sz)), 0, 0, 0, stone);
      add(rot(new THREE.SphereGeometry(4.7, 10, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 1.35, 1).translate(-22, 55, sz)), 0, 0, 0, copper);
      add(rot(new THREE.ConeGeometry(0.95, 5.5, 8).translate(-22, 62, sz)), 0, 0, 0, copper);
    }
  } else if (key === 'hanover_rathaus') {
    // New Town Hall (Hanover): eclectic Wilhelmine sandstone palace with pitched mansard roofs, portico & 97.7 m dome.
    const stone = 0xcfc7b6, light = 0xe1dacb, dark = 0x5c6268, copper = 0x4f7d70, gold = 0xc8a951, win = 0x263946;
    const gable = (len, span, rise) => {
      const sh = new THREE.Shape();
      sh.moveTo(-span / 2, 0); sh.lineTo(span / 2, 0); sh.lineTo(0, rise); sh.closePath();
      return new THREE.ExtrudeGeometry(sh, { depth: len, bevelEnabled: false }).translate(0, 0, -len / 2);
    };
    // Main palace wings with pitched slate mansard roof, string courses & arched window bays.
    add(new THREE.BoxGeometry(112, 26, 46), 0, 13, 0, stone);
    add(new THREE.BoxGeometry(114, 1.6, 48), 0, 26, 0, light);
    add(gable(112, 48, 12).rotateY(Math.PI / 2), 0, 26, 0, dark);
    for (let x = -44; x <= 44; x += 8) {
      if (Math.abs(x) < 18) continue;
      for (const sz of [-23.2, 23.2]) {
        add(new THREE.BoxGeometry(2.8, 10.5, 0.5), x, 13.5, sz, win, GLASS);
        add(new THREE.BoxGeometry(2.4, 3.8, 2.8), x, 28.5, sz * 0.85, light);
      }
    }
    // Corner pavilions with hipped slate spires.
    for (const [cx, cz] of [[-54, -22], [54, -22], [-54, 22], [54, 22]]) {
      add(new THREE.BoxGeometry(14, 34, 14), cx, 17, cz, stone);
      add(new THREE.BoxGeometry(14.8, 1.6, 14.8), cx, 33.8, cz, light);
      add(new THREE.ConeGeometry(10.5, 14.5, 4).rotateY(Math.PI / 4), cx, 41.2, cz, dark);
    }
    // South & north entrance portico pediments framing the central rotunda.
    for (const sz of [-25, 25]) {
      add(new THREE.BoxGeometry(28, 18, 5), 0, 9, sz, light);
      for (const ox of [-10, -5, 0, 5, 10]) add(new THREE.CylinderGeometry(0.65, 0.72, 14, 8), ox, 10, sz + Math.sign(sz) * 2.8, stone);
      add(gable(6.5, 30, 6), 0, 18, sz, light);
    }
    // Central grand rotunda drum, colonnade, ribbed green-copper dome & golden cupola lantern (97.7 m).
    add(new THREE.BoxGeometry(36, 42, 36), 0, 21, 0, stone);
    add(new THREE.CylinderGeometry(16.2, 17.8, 18, 24), 0, 51, 0, stone);
    for (let k = 0; k < 16; k++) {
      const a = k * Math.PI / 8;
      add(new THREE.CylinderGeometry(0.6, 0.7, 13, 6), Math.cos(a) * 16.9, 51, Math.sin(a) * 16.9, light);
    }
    add(new THREE.CylinderGeometry(17.8, 17.8, 2.2, 24), 0, 59.8, 0, light);
    add(new THREE.SphereGeometry(16.2, 24, 14, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 1.48, 1), 0, 60.5, 0, copper);
    for (let k = 0; k < 8; k++) {
      add(new THREE.TorusGeometry(16.3, 0.22, 4, 24, Math.PI).scale(1, 1.48, 1).rotateY(k * Math.PI / 4), 0, 60.5, 0, light);
    }
    add(new THREE.CylinderGeometry(3.2, 4.0, 9, 12), 0, 86.5, 0, stone);
    add(new THREE.ConeGeometry(3.4, 8.2, 12), 0, 94.6, 0, gold, STEEL);
  } else if (key === 'big_ben') {
    // Elizabeth Tower ("Big Ben", London): 96 m Gothic Revival limestone clock tower with vertical tracery, gilded dials & spire.
    const stone = 0xd2be96, dark = 0x968566, roof = 0x3b4850, gold = 0xdcb852, win = 0x26343e;
    // Main square masonry shaft with vertical Gothic corner pilasters, tracery mullions & string courses.
    add(new THREE.BoxGeometry(12.2, 55, 12.2), 0, 27.5, 0, stone, { r: 0.64, m: 0.03 });
    for (const [ox, oz] of [[-6.1, -6.1], [6.1, -6.1], [-6.1, 6.1], [6.1, 6.1]]) {
      add(new THREE.BoxGeometry(1.8, 57, 1.8), ox, 28.5, oz, dark, { r: 0.66, m: 0.03 });
    }
    for (const o of [-3.2, 0, 3.2]) {
      add(new THREE.BoxGeometry(0.95, 50, 12.6), o, 26, 0, win, GLASS);
      add(new THREE.BoxGeometry(12.6, 50, 0.95), 0, 26, o, win, GLASS);
    }
    for (const sy of [16, 32, 48]) add(new THREE.BoxGeometry(13.0, 1.1, 13.0), 0, sy, 0, dark, { r: 0.64, m: 0.03 });
    // Ornate projecting clock-stage box + four Roman-numeral clock faces + corner spirelets (55–68 m).
    add(new THREE.BoxGeometry(15.2, 13, 15.2), 0, 61.5, 0, stone, { r: 0.64, m: 0.03 });
    add(new THREE.BoxGeometry(15.8, 1.5, 15.8), 0, 55.2, 0, gold, { r: 0.26, m: 0.78 });
    add(new THREE.BoxGeometry(15.8, 1.5, 15.8), 0, 67.8, 0, gold, { r: 0.26, m: 0.78 });
    for (const [ox, oz] of [[-7.2, -7.2], [7.2, -7.2], [-7.2, 7.2], [7.2, 7.2]]) {
      add(new THREE.ConeGeometry(1.2, 6.5, 4), ox, 71.2, oz, gold, { r: 0.26, m: 0.78 });
    }
    const bbDial = clockDialMat();
    for (const [ox, oz, ry] of [[0, 7.85, 0], [0, -7.85, Math.PI], [7.85, 0, Math.PI / 2], [-7.85, 0, -Math.PI / 2]]) {
      const face = new THREE.Mesh(new THREE.CircleGeometry(3.85, 24), bbDial);
      face.position.set(ox, 61.5, oz); face.rotation.y = ry;
      extraSigns.push(face);
    }
    for (const sz of [-7.7, 7.7]) add(new THREE.TorusGeometry(3.9, 0.35, 6, 24), 0, 61.5, sz + Math.sign(sz) * 0.2, gold, { r: 0.26, m: 0.78 });
    for (const sx of [-7.7, 7.7]) add(new THREE.TorusGeometry(3.9, 0.35, 6, 24).rotateY(Math.PI / 2), sx + Math.sign(sx) * 0.2, 61.5, 0, gold, { r: 0.26, m: 0.78 });
    // Open belfry lantern stage + steep Gothic cast-iron/slate spire + Ayrton Light & golden orb finial (68–96 m).
    add(new THREE.BoxGeometry(11.4, 7.5, 11.4), 0, 71.5, 0, dark, { r: 0.60, m: 0.10 });
    add(new THREE.ConeGeometry(8.8, 17.0, 4).rotateY(Math.PI / 4), 0, 83.8, 0, roof, { r: 0.44, m: 0.28 });
    add(new THREE.CylinderGeometry(1.4, 1.8, 2.6, 8), 0, 91.5, 0, gold, { r: 0.24, m: 0.85 });
    add(new THREE.CylinderGeometry(0.18, 0.35, 4.2, 6), 0, 94.3, 0, gold, { r: 0.24, m: 0.85 });
  } else if (key === 'tower_bridge') {
    // Tower Bridge (London): 244 m twin neo-Gothic limestone towers (65 m), high-level walkways & blue suspension chains.
    const stone = 0xc9bfa8, roof = 0x42515a, blue = 0x2f6a99, white = 0xe8ebee, deckCol = 0x484f55, bearing = 1.19;
    const rot = g => g.rotateY(bearing);
    // Roadway / bascule deck crossing the Thames along local X.
    add(rot(new THREE.BoxGeometry(244, 2.8, 18).translate(0, 10, 0)), 0, 0, 0, deckCol, STEEL);
    add(rot(new THREE.BoxGeometry(244, 0.8, 19.2).translate(0, 11.4, 0)), 0, 0, 0, blue, STEEL);
    // Twin granite river piers & neo-Gothic towers with corner turrets & steep slate roofs.
    for (const sx of [-38, 38]) {
      add(rot(new THREE.BoxGeometry(22, 16, 26).translate(sx, 5, 0)), 0, 0, 0, stone);
      add(rot(new THREE.BoxGeometry(14, 44, 18).translate(sx, 34, 0)), 0, 0, 0, stone);
      // Four octagonal Gothic corner turrets + spires per tower.
      for (const [ox, oz] of [[-7.2, -9.2], [7.2, -9.2], [-7.2, 9.2], [7.2, 9.2]]) {
        add(rot(new THREE.CylinderGeometry(2.2, 2.4, 52, 8).translate(sx + ox, 34, oz)), 0, 0, 0, stone);
        add(rot(new THREE.ConeGeometry(2.5, 9, 8).translate(sx + ox, 63.5, oz)), 0, 0, 0, roof);
      }
      // Steep central hipped slate tower roof.
      add(rot(new THREE.ConeGeometry(10.8, 13, 4).rotateY(Math.PI / 4).translate(sx, 60.5, 0)), 0, 0, 0, roof);
    }
    // Iconic twin high-level blue/white steel pedestrian walkways (43 m above river).
    for (const sz of [-5.8, 5.8]) {
      add(rot(new THREE.BoxGeometry(66, 4.2, 3.6).translate(0, 44, sz)), 0, 0, 0, blue, STEEL);
      add(rot(new THREE.BoxGeometry(66, 1.4, 3.8).translate(0, 46.2, sz)), 0, 0, 0, white);
    }
    // Sweeping blue suspension chains from tower tops down to riverside anchorages.
    const strut = (ax, ay, az, bx, by, bz, r, c) => {
      const v = new THREE.Vector3(bx - ax, by - ay, bz - az), len = v.length();
      const g = new THREE.CylinderGeometry(r, r, len, 5);
      g.applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.normalize())));
      add(rot(g.translate((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2)), 0, 0, 0, c, STEEL);
    };
    for (const side of [-1, 1]) {
      for (const sz of [-8.8, 8.8]) {
        const steps = 8;
        for (let i = 0; i < steps; i++) {
          const t0 = i / steps, t1 = (i + 1) / steps;
          const x0 = side * (38 + t0 * 84), x1 = side * (38 + t1 * 84);
          const y0 = 12 + 34 * Math.pow(1 - t0, 1.7), y1 = 12 + 34 * Math.pow(1 - t1, 1.7);
          strut(x0, y0, sz, x1, y1, sz, 0.55, blue);
          if (i > 0) strut(x0, 11.4, sz, x0, y0, sz, 0.22, blue);
        }
      }
    }
  } else return false;
  return true;
}
