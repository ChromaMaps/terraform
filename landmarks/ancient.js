import * as THREE from 'three';

const STONE = { r: 0.88, m: 0.02 };
const MARBLE = { r: 0.42, m: 0.06 };
const DARK = { r: 0.92, m: 0.0 };
const WATER = { r: 0.16, m: 0.25 };

export function buildAncient(key, add) {
  if (key === 'giza') {
    // Great Pyramid of Giza: 230.4 m square base, 138.8 m tall.
    const lim = 0xd6c39c, cap = 0xefe2c0, shade = 0xbda77f;
    // Slight stepped plinth apron representing surviving base courses.
    add(new THREE.BoxGeometry(236, 2.2, 236), 0, 1.1, 0, shade, STONE);
    // Main limestone core pyramid rotated 45 deg so corners align to N/E/S/W.
    const core = new THREE.ConeGeometry(162.9, 138.8, 4, 1);
    core.rotateY(Math.PI / 4);
    add(core, 0, 69.4, 0, lim, STONE);
    // Subtle recessed course bands for scale reading at medium zoom.
    for (let i = 1; i <= 5; i++) {
      const f = i / 6, w = 230.4 * (1 - f) + 0.8, y = 138.8 * f;
      add(new THREE.BoxGeometry(w, 1.1, w), 0, y, 0, shade, STONE);
    }
    // Bright surviving upper casing mantle near the truncated apex.
    const tip = new THREE.ConeGeometry(28, 22, 4, 1);
    tip.rotateY(Math.PI / 4);
    add(tip, 0, 127.8, 0, cap, STONE);
    // North entrance chevron mark.
    add(new THREE.BoxGeometry(10, 7, 3.2), 0, 16.5, -99.5, 0x5c4f3b, DARK);
    return true;
  }

  if (key === 'chichen_itza') {
    // El Castillo (Temple of Kukulcan): 55.3 m square, 9 stepped talud terraces, 4 axial stairs, upper temple.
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
    // Flavian Amphitheatre: 188 m x 156 m oval, 48.5 m high, 4 tiered travertine facade + sunken arena.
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
    }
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
    // Entablature & triangular pediment.
    add(new THREE.BoxGeometry(34.2, 3.2, 17.0), 0, 17.4, -34.0, stone, STONE);
    const pedShape = new THREE.Shape();
    pedShape.moveTo(-17.4, 0); pedShape.lineTo(17.4, 0); pedShape.lineTo(0, 7.6); pedShape.closePath();
    const ped = new THREE.ExtrudeGeometry(pedShape, { depth: 17.2, bevelEnabled: false });
    add(ped, 0, 19.0, -42.6, stone, STONE);
    return true;
  }

  if (key === 'parthenon') {
    // Parthenon (Athens): 69.5 m x 30.9 m crepidoma, 8x17 Doric peristyle, cella, pediments.
    const marble = 0xeadec4, marbleWarm = 0xd9c7a3, dark = 0x5c5142;
    // 3-stepped stylobate platform.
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
    // Cylindrical drum + iconic bulbous onion dome + golden lotus finial.
    add(new THREE.CylinderGeometry(11.4, 11.8, 12.5, 32), 0, baseY + 30.0, 0, white, MARBLE);
    const dome = new THREE.SphereGeometry(12.2, 32, 20);
    dome.scale(1.0, 1.24, 1.0);
    add(dome, 0, baseY + 42.5, 0, white, MARBLE);
    const tip = new THREE.ConeGeometry(4.2, 8.0, 24);
    add(tip, 0, baseY + 57.5, 0, white, MARBLE);
    add(new THREE.CylinderGeometry(0.28, 0.45, 9.2, 10), 0, baseY + 62.5, 0, gold, { r: 0.25, m: 0.85 });
    // Four corner rooftop chatris (domed kiosks).
    for (const sx of [-17.5, 17.5]) for (const sz of [-17.5, 17.5]) {
      add(new THREE.CylinderGeometry(4.0, 4.2, 6.2, 8), sx, baseY + 27.6, sz, trim, MARBLE);
      add(new THREE.SphereGeometry(4.2, 16, 10), sx, baseY + 31.8, sz, white, MARBLE);
      add(new THREE.CylinderGeometry(0.16, 0.25, 3.2, 8), sx, baseY + 36.2, sz, gold, { r: 0.25, m: 0.85 });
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
    // Pont du Gard (France): 3-tier Roman limestone aqueduct spanning ~275 m across Gardon river.
    const stone = 0xd7be93, dark = 0x5c4c36;
    // Lower tier: 6 wide arches, 142 m wide, 21.8 m tall.
    const t1W = 144, t1H = 21.8, t1Arches = 6;
    add(new THREE.BoxGeometry(t1W, 3.2, 6.4), 0, t1H - 1.6, 0, stone, STONE);
    for (let i = 0; i <= t1Arches; i++) {
      const px = -t1W / 2 + i * (t1W / t1Arches);
      add(new THREE.BoxGeometry(4.6, t1H, 6.6), px, t1H / 2, 0, stone, STONE);
    }
    // Middle tier: 11 arches, 242 m wide, 19.5 m tall (y = 21.8..41.3).
    const t2W = 242, t2H = 19.5, t2Y = t1H, t2Arches = 11;
    add(new THREE.BoxGeometry(t2W, 2.6, 4.6), 0, t2Y + t2H - 1.3, 0, stone, STONE);
    for (let i = 0; i <= t2Arches; i++) {
      const px = -t2W / 2 + i * (t2W / t2Arches);
      add(new THREE.BoxGeometry(3.4, t2H, 4.8), px, t2Y + t2H / 2, 0, stone, STONE);
    }
    // Upper tier: 35 smaller arches + enclosed specus water channel (275 m wide, 7.5 m tall).
    const t3W = 275, t3H = 7.5, t3Y = t1H + t2H, t3Arches = 35;
    add(new THREE.BoxGeometry(t3W, 2.4, 3.2), 0, t3Y + t3H - 1.2, 0, stone, STONE);
    for (let i = 0; i <= t3Arches; i++) {
      const px = -t3W / 2 + i * (t3W / t3Arches);
      add(new THREE.BoxGeometry(1.8, t3H - 1.4, 3.3), px, t3Y + (t3H - 1.4) / 2, 0, stone, STONE);
    }
    // Dark recessed specus slot cap along top.
    add(new THREE.BoxGeometry(t3W, 0.8, 1.5), 0, t3Y + t3H + 0.3, 0, dark, DARK);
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
    // Teotihuacan: Pyramid of the Sun (223 m base, 65.5 m tall) with 5 stepped talud-tablero tiers & west staircase.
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
    // Great Ziggurat of Ur (Iraq): Neo-Sumerian stepped mudbrick platform (64 m x 45 m), triple monumental stairways.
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
    // Machu Picchu (Peru): stepped agricultural terraces (andenes), central plaza, Temple of the Sun & Intihuatana hillock.
    const grass = 0x5c7542, stone = 0x9b988e, roof = 0x766c5a, shade = 0x757268;
    // Lower sweeping stepped agricultural terraces on east/south slope.
    for (let i = 0; i < 6; i++) {
      const y = i * 2.1, w = 135 - i * 8, d = 22;
      add(new THREE.BoxGeometry(w, 2.2, d), 8 + i * 2, y + 1.1, 46 - i * 9.5, i % 2 ? grass : stone, STONE);
      add(new THREE.BoxGeometry(w, 0.7, 1.4), 8 + i * 2, y + 2.0, 56 - i * 9.5, shade, STONE);
    }
    // Central grassy Sacred Plaza terrace.
    add(new THREE.BoxGeometry(72, 2.4, 42), -14, 12.6, -6, grass, STONE);
    // Urban sector stone walls and gabled Inca compound enclosures.
    const huts = [
      [18, 2, 16, 5.2, 8], [18, -12, 18, 5.0, 8], [34, -4, 14, 4.8, 9],
      [-26, -28, 20, 5.6, 8], [-4, -30, 14, 5.4, 9], [-40, -6, 12, 5.2, 12],
      [6, -34, 16, 4.6, 7], [28, -22, 12, 4.8, 8],
    ];
    for (const [hx, hz, w, h, d] of huts) {
      add(new THREE.BoxGeometry(w, h, d), hx, 12.6 + h / 2, hz, stone, STONE);
      // Steep stone gable ridge.
      const r = new THREE.CylinderGeometry(0.4, Math.max(w, d) * 0.56, 2.6, 4);
      r.rotateY(Math.PI / 4);
      r.scale(w / Math.max(w, d), 1, d / Math.max(w, d));
      add(r, hx, 12.6 + h + 1.2, hz, roof, STONE);
    }
    // Temple of the Sun curved masonry bastion (Torreón).
    add(new THREE.CylinderGeometry(6.2, 6.8, 8.2, 16), 24, 16.2, 10, stone, STONE);
    add(new THREE.CylinderGeometry(4.8, 4.8, 2.0, 16), 24, 20.6, 10, shade, STONE);
    // Intihuatana stepped granite hillock & carved ritual pillar.
    add(new THREE.BoxGeometry(22, 5.5, 18), -38, 16.0, -24, shade, STONE);
    add(new THREE.BoxGeometry(12, 4.0, 10), -38, 20.5, -24, stone, STONE);
    add(new THREE.BoxGeometry(1.4, 2.6, 1.4), -38, 23.8, -24, stone, STONE);
    return true;
  }

  return false;
}
