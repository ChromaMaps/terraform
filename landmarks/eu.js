import * as THREE from 'three';
import { GLASS, STEEL, TURF, signMesh, clockDialMat } from './helpers.js?v=5.10.0';

export function buildEU(key, add, extraSigns) {
  if (key === 'oslo_opera') {
    // Oslo Opera House: sculpted Carrara marble roof wedges descending to Oslofjord + ribbed fly tower.
    const marble = 0xeeeef0, stone = 0xd6d5d0, alu = 0xc5ccd0, dark = 0x7b868e;
    const wedge = (pts, depth) => {
      const sh = new THREE.Shape();
      sh.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) sh.lineTo(pts[i][0], pts[i][1]);
      sh.closePath();
      return new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: false }).translate(0, 0, -depth / 2);
    };
    // Broad marble plinth stepping down into the fjord apron.
    add(new THREE.BoxGeometry(114, 2.2, 94), 0, 1.1, 2, marble);
    add(new THREE.BoxGeometry(108, 2.4, 82), 0, 3.4, -2, stone);
    // Main sloping public marble roof ramp descending eastward to sea level.
    add(wedge([[-38, 2], [44, 2], [44, 4.5], [-18, 21], [-38, 21]], 62), 4, 0, -2, marble);
    // Secondary southern terrace wedge descending toward the forecourt promenade.
    add(wedge([[-32, 2], [28, 2], [28, 12], [-32, 4]], 36).rotateY(Math.PI / 2), -14, 0, 22, marble);
    // Recessed sloped dark curtain-wall foyer glazing + slender vertical mullions.
    add(new THREE.BoxGeometry(62, 13.5, 50), -4, 9.2, -3, 0x24485a, GLASS);
    for (let x = -28; x <= 20; x += 8) add(new THREE.BoxGeometry(0.45, 13.6, 51), x, 9.2, -3, dark, STEEL);
    // Backstage sculpted fly tower clad in white/silver vertical ribbed aluminum.
    add(new THREE.BoxGeometry(36, 38, 34), -24, 19, -18, alu, STEEL);
    for (let z = -32; z <= -4; z += 4) add(new THREE.BoxGeometry(36.8, 36, 0.7), -24, 19, z, marble);
    add(new THREE.BoxGeometry(38.5, 2.2, 36.5), -24, 38.5, -18, stone);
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
    // Cologne Cathedral (Kölner Dom): twin 157 m Gothic west spires, nave, transept, buttresses & crossing flèche.
    const stone = 0x8f8c84, dark = 0x5c5b56, roof = 0x587268, glass = 0x2a4552;
    // Main nave (W–E along X, ~140 m) & crossing transept (~86 m along Z).
    add(new THREE.BoxGeometry(118, 43, 34), 10, 21.5, 0, stone);
    add(new THREE.BoxGeometry(122, 24, 48), 10, 12, 0, dark); // lower side aisles
    add(new THREE.BoxGeometry(30, 43, 84), 18, 21.5, 0, stone); // transept
    // Pitched copper-patina nave and transept roofs (crisp straight gable ridges).
    const gableRoof = (len, span, rise) => {
      const sh = new THREE.Shape();
      sh.moveTo(-span / 2, 0); sh.lineTo(span / 2, 0); sh.lineTo(0, rise); sh.closePath();
      return new THREE.ExtrudeGeometry(sh, { depth: len, bevelEnabled: false }).translate(0, 0, -len / 2);
    };
    add(gableRoof(118, 35, 18).rotateY(Math.PI / 2), 10, 43, 0, roof);
    add(gableRoof(84, 31, 18), 18, 43, 0, roof);
    // East choir apse cylinder & conical roof.
    add(new THREE.CylinderGeometry(16, 17, 43, 12), 68, 21.5, 0, stone);
    add(new THREE.ConeGeometry(17.5, 19, 12), 68, 52.5, 0, roof);
    // Central crossing flèche spire (109 m).
    add(new THREE.CylinderGeometry(1.6, 3.2, 26, 8), 18, 69, 0, dark);
    add(new THREE.ConeGeometry(2.6, 31, 8), 18, 95, 0, roof);
    // Twin iconic 157 m Gothic west facade spires flanking the west portal.
    add(new THREE.BoxGeometry(24, 52, 54), -52, 26, 0, stone);
    add(new THREE.BoxGeometry(2, 28, 12), -64.5, 18, 0, glass, GLASS);
    for (const sz of [-18.5, 18.5]) {
      add(new THREE.BoxGeometry(20, 74, 20), -52, 37, sz, stone);
      add(new THREE.BoxGeometry(16, 22, 16), -52, 85, sz, dark);
      add(new THREE.CylinderGeometry(5.6, 7.6, 18, 8), -52, 105, sz, stone);
      add(new THREE.ConeGeometry(6.8, 46, 8), -52, 134.5, sz, dark);
      // Four corner spirelets around each tower belfry.
      for (const [ox, oz] of [[-8.5,-8.5],[8.5,-8.5],[-8.5,8.5],[8.5,8.5]]) {
        add(new THREE.ConeGeometry(1.6, 16, 5), -52 + ox, 84, sz + oz, stone);
      }
    }
    // Flying buttress pinnacle rhythm along the nave walls.
    for (let x = -34; x <= 56; x += 15) {
      if (Math.abs(x - 18) < 12) continue;
      for (const sz of [-23, 23]) {
        add(new THREE.BoxGeometry(2.4, 34, 4.5), x, 17, sz, dark);
        add(new THREE.ConeGeometry(1.6, 10, 4), x, 39, sz, stone);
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
    // Notre-Dame de Paris: twin 69 m flat-topped Gothic west towers, nave/transept lead roofs & 96 m crossing spire.
    const stone = 0xd2cbb8, dark = 0x9b9484, lead = 0x5d6469, glass = 0x264354, bearing = -0.38;
    const rot = g => g.rotateY(bearing);
    const gable = (len, span, rise) => {
      const sh = new THREE.Shape();
      sh.moveTo(-span / 2, 0); sh.lineTo(span / 2, 0); sh.lineTo(0, rise); sh.closePath();
      return new THREE.ExtrudeGeometry(sh, { depth: len, bevelEnabled: false }).translate(0, 0, -len / 2);
    };
    // Nave (W–E along local X), transept, east choir apse & crisp lead roofs.
    add(rot(new THREE.BoxGeometry(108, 35, 32).translate(10, 17.5, 0)), 0, 0, 0, stone);
    add(rot(new THREE.BoxGeometry(110, 20, 42).translate(10, 10, 0)), 0, 0, 0, dark);
    add(rot(new THREE.BoxGeometry(18, 35, 48).translate(14, 17.5, 0)), 0, 0, 0, stone);
    add(rot(gable(108, 33, 13).rotateY(Math.PI / 2).translate(10, 35, 0)), 0, 0, 0, lead);
    add(rot(gable(48, 19, 12).translate(14, 35, 0)), 0, 0, 0, lead);
    add(rot(new THREE.CylinderGeometry(16, 17, 35, 12).translate(62, 17.5, 0)), 0, 0, 0, stone);
    add(rot(new THREE.ConeGeometry(17.2, 13, 12).translate(62, 41.5, 0)), 0, 0, 0, lead);
    // Twin iconic 69 m flat-topped Gothic west bell towers + rose window.
    add(rot(new THREE.BoxGeometry(20, 42, 42).translate(-48, 21, 0)), 0, 0, 0, stone);
    add(rot(new THREE.CylinderGeometry(5.5, 5.5, 1.5, 16).rotateZ(Math.PI / 2).translate(-58.2, 24, 0)), 0, 0, 0, glass, GLASS);
    for (const sz of [-14, 14]) {
      add(rot(new THREE.BoxGeometry(16, 69, 14).translate(-48, 34.5, sz)), 0, 0, 0, stone);
      add(rot(new THREE.BoxGeometry(16.8, 2.2, 14.8).translate(-48, 69, sz)), 0, 0, 0, dark);
    }
    // Slender reconstructed 96 m central crossing flèche spire.
    add(rot(new THREE.CylinderGeometry(1.4, 2.8, 18, 8).translate(14, 56, 0)), 0, 0, 0, dark);
    add(rot(new THREE.ConeGeometry(2.1, 31, 8).translate(14, 80.5, 0)), 0, 0, 0, lead);
    // Flying buttress pinnacles along nave flanks.
    for (let x = -28; x <= 50; x += 13) {
      if (Math.abs(x - 14) < 10) continue;
      for (const sz of [-20, 20]) {
        add(rot(new THREE.BoxGeometry(1.8, 28, 3.8).translate(x, 14, sz)), 0, 0, 0, dark);
        add(rot(new THREE.ConeGeometry(1.2, 6, 4).translate(x, 31, sz)), 0, 0, 0, stone);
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
    // Elizabeth Tower ("Big Ben", London): 96 m Gothic Revival limestone clock tower with gilded dials & spire.
    const stone = 0xcbb791, dark = 0x8f7e60, roof = 0x3b484e, gold = 0xd4b054, dial = 0xf4ecd6, win = 0x26323a;
    // Main square masonry shaft with vertical Gothic corner pilasters & mullion grooves.
    add(new THREE.BoxGeometry(12.2, 55, 12.2), 0, 27.5, 0, stone);
    for (const [ox, oz] of [[-6.1, -6.1], [6.1, -6.1], [-6.1, 6.1], [6.1, 6.1]]) {
      add(new THREE.BoxGeometry(1.8, 57, 1.8), ox, 28.5, oz, dark);
    }
    for (const o of [-3.2, 0, 3.2]) {
      add(new THREE.BoxGeometry(0.9, 50, 12.6), o, 26, 0, win, GLASS);
      add(new THREE.BoxGeometry(12.6, 0.9, 0.9 + 11.7), 0, 26, o, win, GLASS);
    }
    // Ornate projecting clock-stage box + four glowing Roman-numeral clock faces (55–68 m).
    add(new THREE.BoxGeometry(15.2, 13, 15.2), 0, 61.5, 0, stone);
    add(new THREE.BoxGeometry(15.8, 1.6, 15.8), 0, 55.2, 0, gold, STEEL);
    add(new THREE.BoxGeometry(15.8, 1.6, 15.8), 0, 67.8, 0, gold, STEEL);
    const bbDial = clockDialMat();
    for (const [ox, oz, ry] of [[0, 7.85, 0], [0, -7.85, Math.PI], [7.85, 0, Math.PI / 2], [-7.85, 0, -Math.PI / 2]]) {
      const face = new THREE.Mesh(new THREE.CircleGeometry(3.85, 24), bbDial);
      face.position.set(ox, 61.5, oz); face.rotation.y = ry;
      extraSigns.push(face);
    }
    for (const sz of [-7.7, 7.7]) add(new THREE.TorusGeometry(3.9, 0.35, 6, 24), 0, 61.5, sz + Math.sign(sz) * 0.2, gold, STEEL);
    for (const sx of [-7.7, 7.7]) add(new THREE.TorusGeometry(3.9, 0.35, 6, 24).rotateY(Math.PI / 2), sx + Math.sign(sx) * 0.2, 61.5, 0, gold, STEEL);
    // Open belfry lantern stage + steep Gothic slate/cast-iron spire with gold finial (68–96 m).
    add(new THREE.BoxGeometry(11.6, 7.5, 11.6), 0, 71.5, 0, dark);
    add(new THREE.ConeGeometry(8.8, 18.5, 4).rotateY(Math.PI / 4), 0, 84.5, 0, roof);
    add(new THREE.CylinderGeometry(0.18, 0.35, 5.5, 6), 0, 93.8, 0, gold, STEEL);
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
