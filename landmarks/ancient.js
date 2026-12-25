import * as THREE from 'three';
import { signMesh } from './helpers.js?v=5.17.0';

const STONE = { r: 0.62, m: 0.03 };
const MARBLE = { r: 0.34, m: 0.08 };
const DARK = { r: 0.85, m: 0.0 };
const WATER = { r: 0.16, m: 0.25 };

// Wrap add() with a compass bearing rotation so landmarks align with real satellite footprints.
function oriented(add, rad) {
  if (!rad) return add;
  const c = Math.cos(rad), s = Math.sin(rad);
  return (geo, x, y, z, color, matOpts) => {
    geo.rotateY(rad);
    add(geo, x * c + z * s, y, -x * s + z * c, color, matOpts);
  };
}

// Extruded solid Roman arcade with true semicircular arch cutouts.
function archedTier(width, height, depth, arches, archW, archH) {
  const s = new THREE.Shape();
  s.moveTo(-width / 2, 0);
  s.lineTo(width / 2, 0);
  s.lineTo(width / 2, height);
  s.lineTo(-width / 2, height);
  s.closePath();
  const r = archW / 2, springY = Math.max(0.5, archH - r), step = width / arches;
  for (let i = 0; i < arches; i++) {
    const cx = -width / 2 + step * (i + 0.5);
    const hole = new THREE.Path();
    hole.moveTo(cx - r, 0);
    hole.lineTo(cx - r, springY);
    hole.absarc(cx, springY, r, Math.PI, 0, true);
    hole.lineTo(cx + r, 0);
    hole.closePath();
    s.holes.push(hole);
  }
  const geo = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 10 });
  geo.translate(0, 0, -depth / 2);
  return geo;
}

export function buildAncient(key, add, extraSigns) {
  if (key === 'giza') {
    // Great Pyramid of Giza: 230.4 m square base, 138.8 m tall + 3 flanking Queen's pyramids.
    const lim = 0xd6c39c, cap = 0xefe2c0, shade = 0xbda77f;
    // Tight 2.5 m seating base under the pyramid footprint (no protruding oversized slab).
    add(new THREE.BoxGeometry(231, 3.0, 231), 0, -1.2, 0, shade, STONE);
    // Main limestone core pyramid rotated 45 deg so corners align to N/E/S/W.
    const core = new THREE.ConeGeometry(162.9, 138.8, 4, 1);
    core.rotateY(Math.PI / 4);
    add(core, 0, 69.4, 0, lim, STONE);
    // Subtle recessed course bands for scale reading at medium zoom.
    for (let i = 1; i <= 6; i++) {
      const f = i / 7, w = 230.4 * (1 - f) + 0.6, y = 138.8 * f;
      add(new THREE.BoxGeometry(w, 0.95, w), 0, y, 0, shade, STONE);
    }
    // Bright surviving upper casing mantle near the truncated apex.
    const tip = new THREE.ConeGeometry(28, 22, 4, 1);
    tip.rotateY(Math.PI / 4);
    add(tip, 0, 127.8, 0, cap, STONE);
    // North entrance chevron mark.
    add(new THREE.BoxGeometry(10, 7, 3.2), 0, 16.5, -99.5, 0x5c4f3b, DARK);
    // Three flanking Queen's Pyramids along the east edge (G1-a, G1-b, G1-c).
    for (const qz of [-52, 0, 52]) {
      const q = new THREE.ConeGeometry(33.5, 30.0, 4, 1);
      q.rotateY(Math.PI / 4);
      add(q, 148, 15.0, qz, shade, STONE);
    }
    return true;
  }

  if (key === 'chichen_itza') {
    // El Castillo (Temple of Kukulcan): rotated ~18° east of north to match real plaza alignment.
    add = oriented(add, -0.31);
    const stone = 0xcfbda0, trim = 0xb5a182, dark = 0x4b4135;
    const tiers = 9, tierH = 2.65;
    for (let i = 0; i < tiers; i++) {
      const w = 55.3 - i * 4.15;
      add(new THREE.BoxGeometry(w, tierH, w), 0, i * tierH + tierH / 2, 0, i % 2 ? stone : trim, STONE);
    }
    // Four steep axial staircases with side balustrades (alfardas).
    const stairH = tiers * tierH, run = 17.5, stairLen = Math.hypot(stairH, run);
    const tilt = Math.atan2(run, stairH);
    for (let side = 0; side < 4; side++) {
      const a = side * Math.PI / 2;
      const sx = Math.sin(a) * (18.4), sz = Math.cos(a) * (18.4);
      const st = new THREE.BoxGeometry(9.2, stairLen, 1.6);
      st.rotateX(-tilt); st.rotateY(a);
      add(st, sx, stairH / 2 - 0.3, sz, stone, STONE);
      for (const off of [-4.9, 4.9]) {
        const bx = sx + Math.cos(a) * off, bz = sz - Math.sin(a) * off;
        const bal = new THREE.BoxGeometry(0.95, stairLen + 0.5, 2.1);
        bal.rotateX(-tilt); bal.rotateY(a);
        add(bal, bx, stairH / 2, bz, trim, STONE);
      }
    }
    // Upper sanctuary temple (6 m tall) atop platform at 23.85 m.
    const ty = tiers * tierH;
    add(new THREE.BoxGeometry(11.4, 5.2, 11.4), 0, ty + 2.6, 0, stone, STONE);
    add(new THREE.BoxGeometry(12.2, 1.1, 12.2), 0, ty + 5.7, 0, trim, STONE);
    for (const [ox, oz, w, d] of [[0, 5.7, 2.8, 0.8], [0, -5.7, 2.8, 0.8], [5.7, 0, 0.8, 2.8], [-5.7, 0, 0.8, 2.8]]) {
      add(new THREE.BoxGeometry(w, 3.2, d), ox, ty + 1.6, oz, dark, DARK);
    }
    return true;
  }

  if (key === 'colosseum') {
    // Flavian Amphitheatre: 188 m x 156 m oval aligned WNW-ESE (~-22°), 48.5 m high.
    add = oriented(add, -0.38);
    const trav = 0xdac8aa, travDark = 0xb9a484, voidCol = 0x453b31, sand = 0xcbb48c;
    const rx = 94, rz = 78, segs = 40;
    // Arena sand floor.
    const floor = new THREE.CylinderGeometry(1, 1, 1.2, 36);
    floor.scale(43, 1, 27);
    add(floor, 0, 0.6, 0, sand, STONE);
    // Stepped interior seating bowl (cavea).
    for (let t = 0; t < 4; t++) {
      const f = t / 4;
      const ox = 52 + f * 30, oz = 36 + f * 30, h = 6 + f * 24;
      for (let i = 0; i < segs; i++) {
        const a0 = i / segs * Math.PI * 2, a1 = (i + 1) / segs * Math.PI * 2, am = (a0 + a1) / 2;
        const dx = (Math.cos(a1) - Math.cos(a0)) * ox, dz = (Math.sin(a1) - Math.sin(a0)) * oz;
        const segLen = Math.hypot(dx, dz) + 0.8;
        const yaw = -Math.atan2(dz, dx);
        const step = new THREE.BoxGeometry(segLen, h, 8.5);
        step.rotateY(yaw);
        add(step, Math.cos(am) * ox, h / 2, Math.sin(am) * oz, t % 2 ? travDark : trav, STONE);
      }
    }
    // Outer monumental travertine arcaded wall (4 stories, slightly lower on damaged south side).
    for (let i = 0; i < segs; i++) {
      const a0 = i / segs * Math.PI * 2, a1 = (i + 1) / segs * Math.PI * 2, am = (a0 + a1) / 2;
      const dx = (Math.cos(a1) - Math.cos(a0)) * rx, dz = (Math.sin(a1) - Math.sin(a0)) * rz;
      const segLen = Math.hypot(dx, dz) + 0.5;
      const yaw = -Math.atan2(dz, dx);
      // Iconic broken outer ring on south-west sector (~35% of perimeter).
      const damaged = am > 0.7 && am < 2.65;
      const levels = damaged ? 3 : 4;
      for (let lv = 0; lv < levels; lv++) {
        const lh = lv === 3 ? 13.0 : 11.8;
        const ly = lv === 3 ? 35.4 + lh / 2 : lv * 11.8 + lh / 2;
        const pier = new THREE.BoxGeometry(segLen, lh, 5.2);
        pier.rotateY(yaw);
        add(pier, Math.cos(am) * (rx - 2.6), ly, Math.sin(am) * (rz - 2.6), lv % 2 ? trav : travDark, STONE);
        // Dark arch recess on lower 3 stories.
        if (lv < 3) {
          const arch = new THREE.BoxGeometry(segLen * 0.58, lh * 0.62, 5.8);
          arch.rotateY(yaw);
          add(arch, Math.cos(am) * (rx - 2.6), ly - 0.6, Math.sin(am) * (rz - 2.6), voidCol, DARK);
        }
        // Cornice band between tiers.
        const band = new THREE.BoxGeometry(segLen + 0.6, 1.1, 6.2);
        band.rotateY(yaw);
        add(band, Math.cos(am) * (rx - 2.6), ly + lh / 2, Math.sin(am) * (rz - 2.6), trav, STONE);
      }
      // Subtle attic pilasters & velarium mast sockets along intact upper rim.
      if (!damaged && i % 2 === 0) {
        const px = Math.cos(am) * (rx - 0.8), pz = Math.sin(am) * (rz - 0.8);
        const pil = new THREE.BoxGeometry(0.9, 12.8, 1.4);
        pil.rotateY(yaw);
        add(pil, px, 42.0, pz, trav, STONE);
        add(new THREE.CylinderGeometry(0.28, 0.32, 3.2, 6), px, 50.0, pz, 0x6b5c47, STONE);
      }
    }
    // Tight 2.5 m seating ring under the outer perimeter wall only (no oversized slab).
    const skirt = new THREE.CylinderGeometry(1, 1, 2.6, 36);
    skirt.scale(rx, 1, rz);
    add(skirt, 0, -1.3, 0, travDark, STONE);
    return true;
  }

  if (key === 'pantheon') {
    // Pantheon (Rome): 43.3 m dia brick rotunda + coffered dome with oculus + Corinthian portico facing north (-Z).
    const brick = 0xb98d6c, stone = 0xdad0be, roof = 0x8e9397, dark = 0x3b3530;
    // Circular drum (30 m tall, outer radius 26.8 m).
    add(new THREE.CylinderGeometry(26.8, 27.2, 30.0, 40), 0, 15.0, 0, brick, STONE);
    // Horizontal marble cornice belts.
    for (const y of [10.0, 20.5, 29.8]) {
      add(new THREE.CylinderGeometry(27.5, 27.5, 1.1, 40), 0, y, 0, stone, STONE);
    }
    // Stepped Roman dome rings + lead-clad hemisphere + central 8.9 m oculus.
    for (let i = 0; i < 6; i++) {
      const r = 26.6 - i * 1.4, h = 1.65;
      add(new THREE.CylinderGeometry(r - 0.4, r, h, 36), 0, 30.2 + i * 1.45, 0, stone, STONE);
    }
    const dome = new THREE.SphereGeometry(22.2, 36, 14, 0, Math.PI * 2, 0.21, Math.PI * 0.31);
    dome.scale(1, 0.62, 1);
    add(dome, 0, 30.6, 0, roof, { r: 0.62, m: 0.28 });
    // Oculus rim & dark opening.
    add(new THREE.TorusGeometry(4.6, 0.7, 10, 28).rotateX(Math.PI / 2), 0, 43.2, 0, stone, STONE);
    add(new THREE.CylinderGeometry(4.1, 4.1, 0.6, 24), 0, 42.9, 0, dark, DARK);
    // Rectangular transition block + deep portico facing north (-Z).
    add(new THREE.BoxGeometry(34.5, 31.0, 11.5), 0, 15.5, -24.5, brick, STONE);
    add(new THREE.BoxGeometry(35.0, 1.8, 17.5), 0, 0.9, -34.0, stone, STONE);
    // 8 front columns + 2 deeper rows (3 total rows of 8).
    for (let row = 0; row < 3; row++) {
      const cz = -30.5 - row * 5.0;
      for (let col = 0; col < 8; col++) {
        if (row > 0 && (col === 3 || col === 4)) continue; // central doorway aisle
        const cx = -14.7 + col * 4.2;
        add(new THREE.CylinderGeometry(0.75, 0.85, 14.0, 14), cx, 8.8, cz, stone, MARBLE);
      }
    }
    // Entablature & triangular pediment + historic Agrippa bronze frieze inscription ("M·AGRIPPA·L·F·COS·TERTIVM·FECIT").
    add(new THREE.BoxGeometry(34.2, 3.2, 17.0), 0, 17.4, -34.0, stone, STONE);
    const pedShape = new THREE.Shape();
    pedShape.moveTo(-17.4, 0); pedShape.lineTo(17.4, 0); pedShape.lineTo(0, 7.6); pedShape.closePath();
    const ped = new THREE.ExtrudeGeometry(pedShape, { depth: 17.2, bevelEnabled: false });
    add(ped, 0, 19.0, -42.6, stone, STONE);
    if (extraSigns) {
      const inscr = signMesh('M·AGRIPPA·L·F·COS·TERTIVM·FECIT', 30.5, 1.9, {
        color: '#4d3d28', font: '700 50px Georgia, "Times New Roman", serif',
        letterSpacing: 3, lit: 0.08,
      });
      if (inscr) { inscr.position.set(0, 17.4, -42.62); inscr.rotation.y = Math.PI; extraSigns.push(inscr); }
    }
    return true;
  }

  if (key === 'parthenon') {
    // Parthenon (Athens): 69.5 m x 30.9 m crepidoma aligned ~13° ENE-WSW on the Acropolis.
    add = oriented(add, 0.22);
    const marble = 0xeadec4, marbleWarm = 0xd9c7a3, dark = 0x5c5142;
    // Tight 3 m foundation seating directly under the stylobate footprint.
    add(new THREE.BoxGeometry(72.0, 3.0, 33.4), 0, -1.5, 0, marbleWarm, STONE);
    add(new THREE.BoxGeometry(72.0, 1.0, 33.4), 0, 0.5, 0, marbleWarm, STONE);
    add(new THREE.BoxGeometry(70.7, 1.0, 32.1), 0, 1.5, 0, marble, STONE);
    add(new THREE.BoxGeometry(69.5, 1.0, 30.9), 0, 2.5, 0, marble, STONE);
    // Inner cella (ruined partial walls for authentic silhouette).
    add(new THREE.BoxGeometry(46.0, 8.2, 19.2), 0, 7.1, 0, marbleWarm, STONE);
    add(new THREE.BoxGeometry(43.2, 8.4, 16.4), 0, 7.2, 0, dark, DARK);
    // 8 x 17 Doric columns (10.4 m tall).
    const colH = 10.4;
    for (let i = 0; i < 17; i++) {
      const cx = -32.2 + i * (64.4 / 16);
      for (const cz of [-13.4, 13.4]) {
        add(new THREE.CylinderGeometry(0.76, 0.96, colH, 12), cx, 3.0 + colH / 2, cz, marble, MARBLE);
      }
    }
    for (let j = 1; j < 7; j++) {
      const cz = -13.4 + j * (26.8 / 7);
      for (const cx of [-32.2, 32.2]) {
        add(new THREE.CylinderGeometry(0.76, 0.96, colH, 12), cx, 3.0 + colH / 2, cz, marble, MARBLE);
      }
    }
    // Architrave + Doric frieze / cornice beams around perimeter.
    for (const cz of [-13.4, 13.4]) add(new THREE.BoxGeometry(68.2, 2.8, 2.2), 0, 14.8, cz, marble, STONE);
    for (const cx of [-32.2, 32.2]) add(new THREE.BoxGeometry(2.2, 2.8, 29.0), cx, 14.8, 0, marble, STONE);
    // East & west triangular pediments.
    const pShape = new THREE.Shape();
    pShape.moveTo(-14.8, 0); pShape.lineTo(14.8, 0); pShape.lineTo(0, 3.8); pShape.closePath();
    for (const cx of [-32.2, 32.2]) {
      const ped = new THREE.ExtrudeGeometry(pShape, { depth: 1.8, bevelEnabled: false });
      ped.rotateY(Math.PI / 2);
      add(ped, cx - 0.9, 16.2, 0, marble, STONE);
    }
    return true;
  }

  if (key === 'taj_mahal') {
    // Taj Mahal (Agra): 95 m marble plinth, 56 m mausoleum, bulbous onion dome (73 m total), 4 minarets.
    const white = 0xf4efe6, trim = 0xe3dacb, gold = 0xd6b45a, dark = 0x45413c, sand = 0xb8664e;
    // Red sandstone lower base terrace + white marble plinth.
    add(new THREE.BoxGeometry(108, 2.2, 108), 0, 1.1, 0, sand, STONE);
    add(new THREE.BoxGeometry(95, 7.0, 95), 0, 5.7, 0, white, MARBLE);
    // Shallow reflecting pool extending south along formal axis.
    add(new THREE.BoxGeometry(12, 0.8, 72), 0, 0.5, 92, 0x3b768d, WATER);
    // Main chamfered cube mausoleum (56 m x 56 m x 24 m).
    const baseY = 9.2;
    add(new THREE.BoxGeometry(56, 24.5, 56), 0, baseY + 12.25, 0, white, MARBLE);
    // Four deep central pishtaq frames & recessed dark iwan arches.
    for (let s = 0; s < 4; s++) {
      const a = s * Math.PI / 2;
      const fx = Math.sin(a) * 28.4, fz = Math.cos(a) * 28.4;
      const fr = new THREE.BoxGeometry(20, 29.5, 2.2); fr.rotateY(a);
      add(fr, fx, baseY + 14.75, fz, white, MARBLE);
      const iv = new THREE.BoxGeometry(13.5, 21.0, 2.8); iv.rotateY(a);
      add(iv, fx, baseY + 10.5, fz, dark, DARK);
    }
    // Cylindrical drum + iconic lathe-profiled bulbous onion dome + golden lotus finial.
    add(new THREE.CylinderGeometry(11.4, 11.8, 12.5, 32), 0, baseY + 30.0, 0, white, MARBLE);
    add(new THREE.CylinderGeometry(12.2, 12.2, 1.1, 32), 0, baseY + 36.2, 0, trim, MARBLE);
    const domePts = [
      new THREE.Vector2(11.3, 0.0),
      new THREE.Vector2(12.5, 3.8),
      new THREE.Vector2(13.2, 8.4),
      new THREE.Vector2(12.6, 13.0),
      new THREE.Vector2(10.8, 17.5),
      new THREE.Vector2(7.6, 21.8),
      new THREE.Vector2(3.6, 25.4),
      new THREE.Vector2(0.9, 28.4),
      new THREE.Vector2(0.01, 29.5),
    ];
    add(new THREE.LatheGeometry(domePts, 32), 0, baseY + 36.2, 0, white, MARBLE);
    add(new THREE.CylinderGeometry(0.26, 0.45, 9.6, 10), 0, baseY + 69.2, 0, gold, { r: 0.25, m: 0.85 });
    add(new THREE.SphereGeometry(0.85, 10, 8), 0, baseY + 68.5, 0, gold, { r: 0.25, m: 0.85 });
    // Four corner rooftop chatris (domed kiosks with tapered spires).
    const chatriPts = [
      new THREE.Vector2(3.7, 0.0),
      new THREE.Vector2(4.2, 1.5),
      new THREE.Vector2(3.6, 3.4),
      new THREE.Vector2(1.8, 5.2),
      new THREE.Vector2(0.01, 6.2),
    ];
    for (const sx of [-17.5, 17.5]) for (const sz of [-17.5, 17.5]) {
      add(new THREE.CylinderGeometry(4.0, 4.2, 6.2, 8), sx, baseY + 27.6, sz, trim, MARBLE);
      add(new THREE.LatheGeometry(chatriPts, 16), sx, baseY + 30.7, sz, white, MARBLE);
      add(new THREE.CylinderGeometry(0.16, 0.25, 3.2, 8), sx, baseY + 38.0, sz, gold, { r: 0.25, m: 0.85 });
    }
    // Four slender 40 m corner minarets standing on plinth corners.
    for (const sx of [-44, 44]) for (const sz of [-44, 44]) {
      add(new THREE.CylinderGeometry(1.75, 2.9, 36.0, 18), sx, baseY + 18.0, sz, white, MARBLE);
      for (const [by, br] of [[12.5, 3.1], [24.0, 2.7], [35.5, 2.4]]) {
        add(new THREE.CylinderGeometry(br, br, 0.9, 16), sx, baseY + by, sz, trim, MARBLE);
      }
      add(new THREE.SphereGeometry(2.0, 14, 10), sx, baseY + 37.8, sz, white, MARBLE);
    }
    return true;
  }

  if (key === 'pont_du_gard') {
    // Pont du Gard (France): 3-tier Roman limestone aqueduct crossing Gardon gorge (~45° NE-SW).
    add = oriented(add, 0.78);
    const stone = 0xd7be93, trim = 0xc2a87c, dark = 0x5c4c36;
    // Lower tier: 6 wide Roman arches, 144 m wide, 21.8 m tall.
    add(archedTier(144, 21.8, 6.4, 6, 18.2, 18.6), 0, 0, 0, stone, STONE);
    add(new THREE.BoxGeometry(146, 1.2, 7.2), 0, 21.6, 0, trim, STONE);
    // Middle tier: 11 arches, 242 m wide, 19.5 m tall (y = 21.8..41.3).
    add(archedTier(242, 19.5, 4.6, 11, 16.5, 16.6), 0, 21.8, 0, stone, STONE);
    add(new THREE.BoxGeometry(244, 1.1, 5.4), 0, 41.2, 0, trim, STONE);
    // Upper tier: 35 smaller arches + enclosed specus water channel (275 m wide, 7.5 m tall).
    add(archedTier(275, 7.5, 3.2, 35, 4.8, 5.2), 0, 41.3, 0, stone, STONE);
    // Dark recessed specus slot cap along top.
    add(new THREE.BoxGeometry(275, 0.8, 1.5), 0, 49.1, 0, dark, DARK);
    return true;
  }

  if (key === 'angkor_wat') {
    // Angkor Wat (Cambodia): concentric sandstone galleries + 5 lotus-bud prang towers (65 m central spire).
    const sand = 0x8f826f, darkSand = 0x6f6456, moss = 0x636b54;
    // Outer rectangular gallery terrace (215 m x 187 m).
    add(new THREE.BoxGeometry(215, 5.5, 187), 0, 2.75, 0, darkSand, STONE);
    add(new THREE.BoxGeometry(201, 6.2, 173), 0, 3.1, 0, moss, STONE);
    // Middle raised gallery enclosure (115 m x 100 m).
    add(new THREE.BoxGeometry(115, 11.5, 100), 0, 8.5, 0, sand, STONE);
    // Inner sanctuary terrace (60 m x 60 m).
    add(new THREE.BoxGeometry(62, 17.5, 62), 0, 15.5, 0, sand, STONE);
    // Helper for Khmer lotus-bud prang tower.
    const prang = (x, z, baseY, r, h) => {
      add(new THREE.BoxGeometry(r * 2.1, h * 0.32, r * 2.1), x, baseY + h * 0.16, z, sand, STONE);
      for (let i = 0; i < 4; i++) {
        const f = i / 4, sr = r * (0.92 - f * 0.52), sh = h * 0.17;
        add(new THREE.CylinderGeometry(sr * 0.72, sr, sh, 8), x, baseY + h * 0.32 + i * sh + sh * 0.5, z, i % 2 ? sand : darkSand, STONE);
      }
      add(new THREE.ConeGeometry(r * 0.28, h * 0.16, 8), x, baseY + h * 0.98, z, darkSand, STONE);
    };
    // Central 65 m lotus spire + 4 corner 46 m towers.
    prang(0, 0, 24.0, 9.2, 41.0);
    for (const sx of [-24, 24]) for (const sz of [-24, 24]) {
      prang(sx, sz, 22.0, 6.5, 28.0);
    }
    // Cruciform connecting gallery arms between outer & central towers.
    add(new THREE.BoxGeometry(112, 8.2, 12), 0, 21.0, 0, darkSand, STONE);
    add(new THREE.BoxGeometry(12, 8.2, 98), 0, 21.0, 0, darkSand, STONE);
    // West entrance gopura gate tower.
    prang(-104, 0, 5.0, 5.5, 22.0);
    return true;
  }

  if (key === 'teotihuacan') {
    // Teotihuacan: Pyramid of the Sun (223 m base, 65.5 m tall), rotated 15.5° east of north.
    add = oriented(add, -0.27);
    const stone = 0xb9a282, trim = 0x9b8669, dark = 0x4c4237;
    const tiers = [
      [223, 18.0],
      [182, 15.0],
      [144, 12.5],
      [108, 10.5],
      [68, 9.5],
    ];
    let y = 0;
    for (let i = 0; i < tiers.length; i++) {
      const [w, h] = tiers[i];
      add(new THREE.BoxGeometry(w, h, w), 0, y + h / 2, 0, i % 2 ? trim : stone, STONE);
      y += h;
    }
    // Wide west monumental staircase (-X face) with flanking balustrades.
    const stairH = 63.0, run = 38.0, stairLen = Math.hypot(stairH, run), tilt = Math.atan2(run, stairH);
    const st = new THREE.BoxGeometry(16.0, stairLen, 3.2);
    st.rotateX(-tilt); st.rotateY(-Math.PI / 2);
    add(st, -90, stairH / 2 - 1.0, 0, stone, STONE);
    for (const off of [-8.8, 8.8]) {
      const bal = new THREE.BoxGeometry(1.8, stairLen + 1.0, 4.0);
      bal.rotateX(-tilt); bal.rotateY(-Math.PI / 2);
      add(bal, -90, stairH / 2, off, trim, STONE);
    }
    // Lower front platform (Adosada) at west base.
    add(new THREE.BoxGeometry(30, 12, 46), -116, 6, 0, trim, STONE);
    // Flat summit altar cap.
    add(new THREE.BoxGeometry(38, 1.6, 38), 0, y + 0.8, 0, dark, DARK);
    return true;
  }

  if (key === 'tikal') {
    // Tikal Temple I (Great Jaguar): steep 9-tiered limestone pyramid (47 m tall) with soaring roof comb.
    const lim = 0xd6cdb9, shade = 0xb8ae99, dark = 0x454139;
    let y = 0;
    for (let i = 0; i < 9; i++) {
      const w = 38.0 - i * 2.5, d = 32.0 - i * 2.0, h = 3.2;
      add(new THREE.BoxGeometry(w, h, d), 0, y + h / 2, 0, i % 2 ? shade : lim, STONE);
      y += h;
    }
    // Steep west staircase (-X) to summit sanctuary.
    const stairLen = Math.hypot(y, 12.0), tilt = Math.atan2(12.0, y);
    const st = new THREE.BoxGeometry(8.2, stairLen, 1.8);
    st.rotateX(-tilt); st.rotateY(-Math.PI / 2);
    add(st, -13.5, y / 2, 0, lim, STONE);
    // Upper temple sanctuary + recessed doorway.
    add(new THREE.BoxGeometry(10.5, 6.2, 12.0), 0, y + 3.1, 0, lim, STONE);
    add(new THREE.BoxGeometry(1.2, 3.8, 2.8), -5.4, y + 2.0, 0, dark, DARK);
    // Iconic stepped vertical roof comb crowning Temple I to 47 m.
    add(new THREE.BoxGeometry(4.2, 7.2, 10.2), 1.6, y + 9.8, 0, lim, STONE);
    add(new THREE.BoxGeometry(2.8, 4.8, 7.6), 2.0, y + 15.6, 0, shade, STONE);
    return true;
  }

  if (key === 'borobudur') {
    // Borobudur (Indonesia): 123 m stepped square Buddhist mandala + 3 circular terraces + 72 stupas + central stupa (35 m).
    const andes = 0x767470, dark = 0x575551, moss = 0x626956;
    // Broad lower base terrace + 5 receding square balustraded galleries.
    const sq = [123, 106, 91, 78, 66, 56];
    let y = 0;
    for (let i = 0; i < sq.length; i++) {
      const w = sq[i], h = i === 0 ? 4.2 : 3.2;
      add(new THREE.BoxGeometry(w, h, w), 0, y + h / 2, 0, i % 2 ? dark : andes, STONE);
      y += h;
    }
    // 3 concentric circular upper terraces.
    const circ = [[23.0, 2.2, 32], [17.0, 2.2, 24], [11.5, 2.2, 16]];
    for (const [r, h, nStupa] of circ) {
      add(new THREE.CylinderGeometry(r, r + 0.8, h, 36), 0, y + h / 2, 0, moss, STONE);
      y += h;
      // Ring of bell-shaped perforated stupas (reduced count per terrace for crisp rendering).
      const step = Math.max(1, Math.round(nStupa / 12));
      for (let i = 0; i < nStupa; i += step) {
        const a = i / nStupa * Math.PI * 2, sr = r - 1.4;
        add(new THREE.CylinderGeometry(0.75, 1.35, 2.1, 8), Math.cos(a) * sr, y + 1.05, Math.sin(a) * sr, andes, STONE);
        add(new THREE.ConeGeometry(0.32, 1.4, 6), Math.cos(a) * sr, y + 2.75, Math.sin(a) * sr, dark, STONE);
      }
    }
    // Great central crowning stupa reaching ~35 m.
    add(new THREE.CylinderGeometry(4.8, 5.2, 1.8, 24), 0, y + 0.9, 0, andes, STONE);
    add(new THREE.SphereGeometry(4.5, 20, 12), 0, y + 4.0, 0, dark, STONE);
    add(new THREE.ConeGeometry(1.1, 5.2, 12), 0, y + 9.2, 0, andes, STONE);
    return true;
  }

  if (key === 'prambanan') {
    // Prambanan (Indonesia): Trimurti Hindu temple cluster with 47 m Shiva spire flanked by Brahma & Vishnu (33 m).
    const stone = 0x6b665f, trim = 0x857e75, dark = 0x45413b;
    const candi = (x, z, w, h) => {
      add(new THREE.BoxGeometry(w, h * 0.24, w), x, h * 0.12, z, trim, STONE);
      add(new THREE.BoxGeometry(w * 0.72, h * 0.28, w * 0.72), x, h * 0.36, z, stone, STONE);
      // Tapered stepped Dravidian/Javanese spire rings.
      for (let i = 0; i < 6; i++) {
        const f = i / 6, sw = w * (0.64 - f * 0.44), sh = h * 0.08;
        add(new THREE.BoxGeometry(sw, sh, sw), x, h * 0.50 + i * sh + sh * 0.5, z, i % 2 ? trim : stone, STONE);
      }
      add(new THREE.ConeGeometry(w * 0.11, h * 0.11, 8), x, h * 0.99, z, dark, STONE);
    };
    // Raised inner square compound platform.
    add(new THREE.BoxGeometry(110, 2.2, 110), 0, 1.1, 0, dark, STONE);
    // Central Shiva Mahadeva temple (47 m), Brahma (south, 33 m), Vishnu (north, 33 m).
    candi(-10, 0, 28, 47);
    candi(-10, 36, 20, 33);
    candi(-10, -36, 20, 33);
    // Three opposite Vahana temples (Nandi, Angsa, Garuda).
    candi(22, 0, 15, 22);
    candi(22, 34, 13, 18);
    candi(22, -34, 13, 18);
    return true;
  }

  if (key === 'ziggurat_ur') {
    // Great Ziggurat of Ur (Iraq): corners aligned to cardinal directions (45° rotation).
    add = oriented(add, 0.78);
    const brick = 0xc9a574, warm = 0xb48c59, dark = 0x6e5436;
    // Lower main battered terrace (64 m x 45 m x 11 m).
    add(new THREE.BoxGeometry(64, 11.0, 45), 0, 5.5, 0, brick, STONE);
    // Buttress pilasters along the lower terrace walls.
    for (let i = -3; i <= 3; i++) {
      add(new THREE.BoxGeometry(2.2, 11.0, 46.2), i * 8.5, 5.5, 0, warm, STONE);
    }
    // Second terrace (36 m x 26 m x 6.5 m) & upper sanctuary platform (20 m x 14 m x 6 m).
    add(new THREE.BoxGeometry(36, 6.5, 26), 0, 14.25, 0, warm, STONE);
    add(new THREE.BoxGeometry(20, 6.0, 14), 0, 20.5, 0, brick, STONE);
    // Upper shrine cap (nominal reconstruction).
    add(new THREE.BoxGeometry(10, 5.5, 8), 0, 26.25, 0, dark, STONE);
    // Triple monumental stairways on NE facade (-Z): central perpendicular + two lateral ramps.
    const cLen = Math.hypot(11.0, 19.0), cTilt = Math.atan2(19.0, 11.0);
    const cSt = new THREE.BoxGeometry(5.5, cLen, 2.4);
    cSt.rotateX(cTilt);
    add(cSt, 0, 5.5, -31.0, brick, STONE);
    for (const sx of [-18.0, 18.0]) {
      const lSt = new THREE.BoxGeometry(4.6, Math.hypot(11.0, 22.0), 2.2);
      lSt.rotateX(-Math.atan2(22.0, 11.0)); lSt.rotateY(sx < 0 ? Math.PI / 2 : -Math.PI / 2);
      add(lSt, sx, 5.5, -24.5, warm, STONE);
    }
    return true;
  }

  if (key === 'machu_picchu') {
    // Machu Picchu (Peru): stepped green Inca agricultural terraces, curved granite Torreón, Intihuatana pyramid & gabled stone compounds.
    const stone = 0xaba69b, shade = 0x7f7b72, roof = 0x8b7654, grass = 0x567442;
    const gable = (len, span, rise) => {
      const sh = new THREE.Shape();
      sh.moveTo(-span / 2, 0); sh.lineTo(span / 2, 0); sh.lineTo(0, rise); sh.closePath();
      return new THREE.ExtrudeGeometry(sh, { depth: len, bevelEnabled: false }).translate(0, 0, -len / 2);
    };
    // Iconic stepped dry-stone retaining terraces with lush green turf benches climbing from south (+Z) to north (-Z).
    for (let i = 0; i < 6; i++) {
      const w = 104 - i * 6, h = 2.6 + i * 2.1, z = 44 - i * 8.5;
      add(new THREE.BoxGeometry(w, h, 8.2), 6, h / 2 - 1.0, z, stone, STONE);
      add(new THREE.BoxGeometry(w - 1.4, 0.7, 7.2), 6, h - 0.8, z, grass, { r: 0.92, m: 0 });
    }
    // Upper Sacred Plaza green esplanade + terraced Intihuatana sanctuary mound (NW, ~24 m total height).
    add(new THREE.BoxGeometry(74, 13.5, 48), -6, 5.75, -18, stone, STONE);
    add(new THREE.BoxGeometry(70, 0.7, 44), -6, 12.6, -18, grass, { r: 0.92, m: 0 });
    for (let t = 0; t < 3; t++) {
      add(new THREE.BoxGeometry(22 - t * 4.5, 2.8, 18 - t * 3.8), -32, 13.8 + t * 2.8, -22, shade, STONE);
    }
    add(new THREE.BoxGeometry(1.8, 3.2, 1.8), -32, 22.6, -22, stone, STONE);
    // Urban & ceremonial stone Inca compounds with steep gabled thatch roofs around the Sacred Plaza.
    const huts = [
      [16, -2, 16, 5.0, 8.5], [16, -16, 18, 4.8, 8.5], [32, -8, 14, 4.6, 9.5],
      [-12, -32, 18, 5.2, 8.5], [8, -32, 16, 4.6, 8.0], [-28, -4, 14, 4.8, 11.0],
    ];
    for (const [hx, hz, w, h, d] of huts) {
      add(new THREE.BoxGeometry(w, h, d), hx, 12.6 + h / 2, hz, stone, STONE);
      add(gable(w + 0.6, d + 0.8, 3.4).rotateY(Math.PI / 2), hx, 12.6 + h, hz, roof, { r: 0.84, m: 0 });
    }
    // Iconic curved-wall granite Temple of the Sun (Torreón) on the eastern outcrop.
    add(new THREE.CylinderGeometry(7.2, 8.2, 11.0, 20), 26, 16.5, 10, stone, STONE);
    add(new THREE.CylinderGeometry(5.8, 6.2, 2.2, 20), 26, 22.8, 10, shade, STONE);
    return true;
  }

  if (key === 'roman_forum') {
    // Roman Forum cluster: Temple of Saturn (pediment + 8 columns), true curved triple Arch of Septimius Severus, Basilica of Maxentius vaults & Temple of Vesta.
    const trav = 0xd9c9ab, marble = 0xefe7d8, brick = 0xb87e5c, dark = 0x4b4137;
    const gable = (len, span, rise) => {
      const sh = new THREE.Shape();
      sh.moveTo(-span / 2, 0); sh.lineTo(span / 2, 0); sh.lineTo(0, rise); sh.closePath();
      return new THREE.ExtrudeGeometry(sh, { depth: len, bevelEnabled: false }).translate(0, 0, -len / 2);
    };
    // Temple of Saturn (west): high travertine podium, 8 fluted Ionic marble columns (6 front + 2 return) & full classical pediment!
    add(new THREE.BoxGeometry(26, 6.2, 17), -44, 3.1, 10, trav, STONE);
    for (let i = 0; i < 6; i++) add(new THREE.CylinderGeometry(0.62, 0.76, 11.5, 12), -53.5 + i * 3.8, 11.95, 16.2, marble, MARBLE);
    for (const sx of [-53.5, -34.5]) add(new THREE.CylinderGeometry(0.62, 0.76, 11.5, 12), sx, 11.95, 11.5, marble, MARBLE);
    add(new THREE.BoxGeometry(23.5, 2.2, 7.6), -44, 18.8, 14.0, trav, STONE);
    add(gable(7.8, 24.0, 4.4), -44, 19.9, 14.0, marble, MARBLE);
    // Arch of Septimius Severus: true ExtrudeGeometry triple semicircular triumphal arch + 4 flanking detached columns + inscribed attic!
    const archSh = new THREE.Shape();
    archSh.moveTo(-12.0, 0); archSh.lineTo(-12.0, 17.0); archSh.lineTo(12.0, 17.0); archSh.lineTo(12.0, 0);
    archSh.lineTo(9.4, 0); archSh.lineTo(9.4, 6.6); archSh.absarc(7.5, 6.6, 1.9, 0, Math.PI, false); archSh.lineTo(5.6, 0);
    archSh.lineTo(3.2, 0); archSh.lineTo(3.2, 8.8); archSh.absarc(0, 8.8, 3.2, 0, Math.PI, false); archSh.lineTo(-3.2, 0);
    archSh.lineTo(-5.6, 0); archSh.lineTo(-5.6, 6.6); archSh.absarc(-7.5, 6.6, 1.9, 0, Math.PI, false); archSh.lineTo(-9.4, 0);
    archSh.closePath();
    add(new THREE.ExtrudeGeometry(archSh, { depth: 11.2, bevelEnabled: false }).translate(-12, 0, -19.6), 0, 0, 0, marble, MARBLE);
    add(new THREE.BoxGeometry(25.2, 1.4, 12.6), -12, 17.5, -14, trav, STONE);
    add(new THREE.BoxGeometry(24.0, 4.6, 11.8), -12, 20.5, -14, marble, MARBLE);
    for (const ox of [-10.5, -4.4, 4.4, 10.5]) {
      for (const sz of [-7.7, -20.3]) add(new THREE.CylinderGeometry(0.42, 0.5, 14.2, 10), -12 + ox, 7.6, sz, marble, MARBLE);
    }
    // Temple of Vesta (circular white marble Corinthian colonnade ruin) & Column of Phocas.
    add(new THREE.CylinderGeometry(7.2, 7.8, 2.2, 20), 6, 1.1, 16, trav, STONE);
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 1.45;
      add(new THREE.CylinderGeometry(0.38, 0.44, 8.5, 10), 6 + Math.cos(a) * 6.0, 6.45, 16 + Math.sin(a) * 6.0, marble, MARBLE);
    }
    add(new THREE.BoxGeometry(5.2, 4.2, 5.2), 10, 2.1, -2, trav, STONE);
    add(new THREE.CylinderGeometry(0.58, 0.70, 13.6, 14), 10, 11.0, -2, marble, MARBLE);
    // Basilica of Maxentius: true arched triple brick barrel vaults (archedTier)!
    add(archedTier(48, 25.5, 22, 3, 12.2, 21.0), 42, 0, -10, brick, { r: 0.76, m: 0.02 });
    add(new THREE.BoxGeometry(49.2, 2.0, 23.0), 42, 25.6, -10, trav, STONE);
    return true;
  }

  if (key === 'epidaurus') {
    // Ancient Theatre of Epidaurus: semicircular 118 m limestone seating bowl (cavea) + 20 m circular orchestra.
    const stone = 0xd9cfb9, trim = 0xc2b59c, earth = 0x8f826c;
    // Circular orchestra floor.
    add(new THREE.CylinderGeometry(10.2, 10.2, 0.9, 32), 0, 0.45, 0, earth, STONE);
    // Low skene stage building ruins across south edge.
    add(new THREE.BoxGeometry(28, 3.6, 5.2), 0, 1.8, 16.5, trim, STONE);
    // Stepped semicircular cavea tiers rising ~24 m into the hillside (-Z semicircle).
    const tiers = 10, segs = 22;
    for (let t = 0; t < tiers; t++) {
      const rIn = 12.0 + t * 4.7, rMid = rIn + 2.35, h = (t + 1) * 2.35;
      for (let i = 0; i < segs; i++) {
        const a0 = Math.PI + (i / segs) * Math.PI;
        const a1 = Math.PI + ((i + 1) / segs) * Math.PI;
        const am = (a0 + a1) / 2;
        const segLen = Math.hypot((Math.cos(a1) - Math.cos(a0)) * rMid, (Math.sin(a1) - Math.sin(a0)) * rMid) + 0.4;
        const yaw = -Math.atan2(Math.sin(a1) - Math.sin(a0), Math.cos(a1) - Math.cos(a0));
        const b = new THREE.BoxGeometry(segLen, h, 4.9);
        b.rotateY(yaw);
        add(b, Math.cos(am) * rMid, h / 2, Math.sin(am) * rMid, t % 2 ? trim : stone, STONE);
      }
    }
    return true;
  }

  if (key === 'pompeii') {
    // Pompeii Amphitheatre: 135 m x 104 m intact ancient oval arena with outer earthen berm wall & double stairs.
    const stone = 0xcab999, dark = 0xa69374, sand = 0xc2ab84;
    const rx = 67.5, rz = 52.0, segs = 32;
    const floor = new THREE.CylinderGeometry(1, 1, 1.0, 32);
    floor.scale(33.5, 1, 17.5);
    add(floor, 0, 0.5, 0, sand, STONE);
    // Two concentric oval cavea rings.
    for (let t = 0; t < 3; t++) {
      const ox = 38 + t * 12, oz = 22 + t * 12, h = 4.5 + t * 4.8;
      for (let i = 0; i < segs; i++) {
        const a0 = i / segs * Math.PI * 2, a1 = (i + 1) / segs * Math.PI * 2, am = (a0 + a1) / 2;
        const dx = (Math.cos(a1) - Math.cos(a0)) * ox, dz = (Math.sin(a1) - Math.sin(a0)) * oz;
        const segLen = Math.hypot(dx, dz) + 0.7;
        const b = new THREE.BoxGeometry(segLen, h, 9.5);
        b.rotateY(-Math.atan2(dz, dx));
        add(b, Math.cos(am) * ox, h / 2, Math.sin(am) * oz, t % 2 ? dark : stone, STONE);
      }
    }
    // Outer stone facade ring (16 m tall).
    for (let i = 0; i < segs; i++) {
      const a0 = i / segs * Math.PI * 2, a1 = (i + 1) / segs * Math.PI * 2, am = (a0 + a1) / 2;
      const dx = (Math.cos(a1) - Math.cos(a0)) * rx, dz = (Math.sin(a1) - Math.sin(a0)) * rz;
      const segLen = Math.hypot(dx, dz) + 0.6;
      const w = new THREE.BoxGeometry(segLen, 16.0, 3.8);
      w.rotateY(-Math.atan2(dz, dx));
      add(w, Math.cos(am) * (rx - 1.9), 8.0, Math.sin(am) * (rz - 1.9), stone, STONE);
    }
    return true;
  }

  if (key === 'segovia_aqueduct') {
    // Aqueduct of Segovia (Spain): double-tiered granite arcade aligned ~NW-SE (-43°).
    add = oriented(add, -0.75);
    const gran = 0xc2b093, trim = 0x9f8d70, dark = 0x4b4238;
    const span = 220;
    // Lower tier: 22 tall granite arches (16 m tall).
    add(archedTier(span, 16.0, 3.6, 22, 6.4, 13.6), 0, 0, 0, gran, STONE);
    add(new THREE.BoxGeometry(span + 2, 1.2, 4.4), 0, 15.8, 0, trim, STONE);
    // Upper tier: 22 upper granite arches + water channel deck (y = 16..28.5 m).
    add(archedTier(span, 12.5, 2.8, 22, 6.4, 9.8), 0, 16.0, 0, gran, STONE);
    add(new THREE.BoxGeometry(span, 0.8, 1.3), 0, 28.9, 0, dark, DARK);
    return true;
  }

  if (key === 'pula_arena') {
    // Pula Arena (Croatia): intact 132 m x 105 m oval amphitheatre aligned NNE-SSW (~73°).
    add = oriented(add, 1.28);
    const stone = 0xe2dac8, trim = 0xc7bea9, dark = 0x474139, sand = 0xcbb48e;
    const rx = 66, rz = 52.5, segs = 36, h = 32.4;
    const floor = new THREE.CylinderGeometry(1, 1, 1.0, 32);
    floor.scale(34, 1, 20.5);
    add(floor, 0, 0.5, 0, sand, STONE);
    for (let i = 0; i < segs; i++) {
      const a0 = i / segs * Math.PI * 2, a1 = (i + 1) / segs * Math.PI * 2, am = (a0 + a1) / 2;
      const dx = (Math.cos(a1) - Math.cos(a0)) * rx, dz = (Math.sin(a1) - Math.sin(a0)) * rz;
      const segLen = Math.hypot(dx, dz) + 0.5;
      const yaw = -Math.atan2(dz, dx);
      // Outer limestone ring with 2 arched tiers + attic.
      for (let lv = 0; lv < 3; lv++) {
        const lh = lv === 2 ? 7.4 : 12.5, ly = lv === 2 ? 25.0 + lh / 2 : lv * 12.5 + lh / 2;
        const w = new THREE.BoxGeometry(segLen, lh, 3.8);
        w.rotateY(yaw);
        add(w, Math.cos(am) * (rx - 1.9), ly, Math.sin(am) * (rz - 1.9), lv % 2 ? trim : stone, STONE);
        if (lv < 2) {
          const arch = new THREE.BoxGeometry(segLen * 0.55, lh * 0.62, 4.4);
          arch.rotateY(yaw);
          add(arch, Math.cos(am) * (rx - 1.9), ly - 0.5, Math.sin(am) * (rz - 1.9), dark, DARK);
        }
      }
    }
    // Four iconic projecting square stairwell towers.
    for (const a of [0.7, 2.44, -0.7, -2.44]) {
      const tx = Math.cos(a) * (rx + 1.8), tz = Math.sin(a) * (rz + 1.8);
      const tw = new THREE.BoxGeometry(8.5, h + 1.6, 7.5);
      tw.rotateY(-a);
      add(tw, tx, (h + 1.6) / 2, tz, stone, STONE);
    }
    return true;
  }

  if (key === 'ephesus') {
    // Library of Celsus (Ephesus): iconic 21 m x 19.5 m two-tiered Corinthian Roman marble facade facing East (+X) with grand steps & aedicule pediments!
    add = oriented(add, Math.PI / 2); // Orient monumental front columns toward East (+X)
    const marble = 0xf2ead9, warm = 0xd9c7a6, trim = 0xc9b592, dark = 0x453d34;
    const triPed = (w, h, d) => {
      const sh = new THREE.Shape();
      sh.moveTo(-w / 2, 0); sh.lineTo(w / 2, 0); sh.lineTo(0, h); sh.closePath();
      return new THREE.ExtrudeGeometry(sh, { depth: d, bevelEnabled: false }).translate(0, 0, -d / 2);
    };
    // Broad marble forecourt + monumental 9-stepped grand entry stairway.
    add(new THREE.BoxGeometry(34, 0.7, 22), 0, 0.35, 0, warm, STONE);
    for (let s = 0; s < 4; s++) {
      add(new THREE.BoxGeometry(23.2, 0.55, 10.5 - s * 1.4), 0, 0.95 + s * 0.55, -0.5 - s * 0.7, marble, MARBLE);
    }
    // Rear reading-room masonry wall & deep classical recessed doorways + four sculpted statue niches.
    add(new THREE.BoxGeometry(21.6, 16.5, 3.8), 0, 11.0, -3.2, warm, STONE);
    for (const ox of [-5.8, 0, 5.8]) {
      add(new THREE.BoxGeometry(3.2, 6.2, 1.4), ox, 6.0, -1.0, dark, DARK);
      add(new THREE.BoxGeometry(3.0, 4.4, 1.4), ox, 13.8, -1.0, dark, DARK);
    }
    // Lower storey: 4 projecting pairs of tall fluted Corinthian columns (8 columns) + sculpted entablature bays.
    for (const ox of [-8.8, -6.4, -3.2, -1.0, 1.0, 3.2, 6.4, 8.8]) {
      add(new THREE.BoxGeometry(1.1, 1.4, 1.3), ox, 3.4, 0.8, trim, STONE);
      add(new THREE.CylinderGeometry(0.36, 0.43, 6.8, 12), ox, 7.5, 0.8, marble, MARBLE);
    }
    add(new THREE.BoxGeometry(22.6, 1.5, 4.4), 0, 11.6, -0.6, marble, MARBLE);
    // Upper storey: 3 straddling paired-column aedicules crowned by alternating triangular (center) & curved arched (flanking) pediments!
    for (const ox of [-7.6, -5.2, -2.0, 2.0, 5.2, 7.6]) {
      add(new THREE.CylinderGeometry(0.31, 0.37, 5.8, 12), ox, 15.2, 0.8, marble, MARBLE);
    }
    // Central triangular pediment + flanking curved semicircular Roman pediments peaking at ~19.8 m.
    add(new THREE.BoxGeometry(5.6, 0.9, 2.8), 0, 18.4, 0.0, marble, MARBLE);
    add(triPed(5.8, 1.8, 2.6), 0, 18.85, 0.0, marble, MARBLE);
    for (const ox of [-6.4, 6.4]) {
      add(new THREE.BoxGeometry(4.6, 0.9, 2.8), ox, 18.4, 0.0, marble, MARBLE);
      const arch = new THREE.CylinderGeometry(2.2, 2.2, 2.6, 14, 1, false, 0, Math.PI);
      arch.rotateZ(Math.PI / 2);
      arch.rotateY(Math.PI / 2);
      arch.scale(1, 0.72, 1);
      add(arch, ox, 18.75, 0.0, marble, MARBLE);
    }
    return true;
  }

  return false;
}
