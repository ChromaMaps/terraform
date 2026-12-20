import * as THREE from 'three';

const STONE = { r: 0.86, m: 0.02 };
const SLATE = { r: 0.48, m: 0.22 };
const PLASTER = { r: 0.72, m: 0.02 };
const GOLD = { r: 0.26, m: 0.82 };
const DARK = { r: 0.90, m: 0.0 };
const MOSS = { r: 0.92, m: 0.0 };

export function buildCastles(key, add) {
  if (key === 'neuschwanstein') {
    // Neuschwanstein Castle (Germany): white limestone palace wings, red gatehouse, steep blue slate turrets (~65 m).
    const white = 0xebe8e0, slate = 0x3b4d63, red = 0x9b4638, stone = 0xa9a295;
    // Stepped bedrock plinth with buried Alpine-spur skirt.
    add(new THREE.BoxGeometry(110, 14.0, 48), 0, -7.0, 0, stone, STONE);
    add(new THREE.BoxGeometry(106, 6.0, 44), 0, 3.0, 0, stone, STONE);
    // Gatehouse (east, red brick) & flanking wing.
    add(new THREE.BoxGeometry(22, 16.0, 24), 40, 14.0, 0, red, STONE);
    add(new THREE.BoxGeometry(23.2, 1.8, 25.2), 40, 22.8, 0, slate, SLATE);
    // Central courtyard & Knights' House (north).
    add(new THREE.BoxGeometry(36, 18.0, 18), 8, 15.0, -11, white, PLASTER);
    // Main Palas (west): tall 5-story limestone hall with steep pitched slate roof.
    add(new THREE.BoxGeometry(38, 30.0, 24), -26, 21.0, 0, white, PLASTER);
    const roof = new THREE.CylinderGeometry(0.6, 18.5, 13.0, 4);
    roof.rotateY(Math.PI / 4); roof.scale(1.55, 1, 0.95);
    add(roof, -26, 42.5, 0, slate, SLATE);
    // Signature slender cylindrical corner turrets with conical slate spires.
    const turret = (x, z, r, h, sp) => {
      add(new THREE.CylinderGeometry(r, r * 1.04, h, 14), x, 6 + h / 2, z, white, PLASTER);
      add(new THREE.ConeGeometry(r * 1.25, sp, 14), x, 6 + h + sp / 2, z, slate, SLATE);
    };
    turret(-44, 11, 3.8, 38, 20);  // Tall SW main tower (~64 m)
    turret(-44, -11, 3.0, 34, 16);
    turret(-9, -12, 3.2, 42, 17);  // Square-ish north stair spire
    turret(24, 11, 3.2, 28, 14);
    turret(48, 11, 2.8, 22, 11);
    return true;
  }

  if (key === 'himeji_castle') {
    // Himeji Castle (Japan): battered grey stone base + brilliant white 5-tier keep with upturned tiled eaves (46.4 m).
    const stone = 0x7a7770, white = 0xf2f0eb, tile = 0x454b52, gold = 0xcfb059;
    // Battered ishigaki stone foundation.
    const base = new THREE.CylinderGeometry(18, 26, 14.8, 4);
    base.rotateY(Math.PI / 4); base.scale(1.18, 1, 0.95);
    add(base, 0, 7.4, 0, stone, STONE);
    // 5 diminishing white plaster tiers with wide overhanging tiled roofs.
    const tiers = [
      [25, 20, 6.2],
      [21, 17, 5.4],
      [17, 13.5, 4.8],
      [13.5, 10.5, 4.4],
      [9.5, 7.5, 4.2],
    ];
    let y = 14.8;
    for (const [w, d, h] of tiers) {
      add(new THREE.BoxGeometry(w, h, d), 0, y + h / 2, 0, white, PLASTER);
      const eave = new THREE.CylinderGeometry((w * 0.72), (w * 0.86), 1.85, 4);
      eave.rotateY(Math.PI / 4); eave.scale(1, 1, d / w);
      add(eave, 0, y + 0.65, 0, tile, SLATE);
      y += h;
    }
    // Top gabled roof + golden shachihoko ridge ornaments.
    const top = new THREE.CylinderGeometry(0.5, 7.8, 4.8, 4);
    top.rotateY(Math.PI / 4); top.scale(1.25, 1, 0.9);
    add(top, 0, y + 2.4, 0, tile, SLATE);
    for (const ox of [-4.2, 4.2]) add(new THREE.BoxGeometry(0.8, 1.6, 0.8), ox, y + 5.0, 0, gold, GOLD);
    // Flanking smaller sub-keeps (ko-tenshu) on white base wall.
    for (const [ox, oz, w, h] of [[-22, 6, 12, 11], [20, 8, 11, 10]]) {
      add(new THREE.BoxGeometry(w, 8.0, w * 0.9), ox, 4.0, oz, stone, STONE);
      add(new THREE.BoxGeometry(w - 1.5, h, w * 0.78), ox, 8.0 + h / 2, oz, white, PLASTER);
      add(new THREE.BoxGeometry(w + 2.2, 1.4, w * 0.9 + 2.2), ox, 8.0 + h + 0.6, oz, tile, SLATE);
    }
    return true;
  }

  if (key === 'osaka_castle') {
    // Osaka Castle (Japan): high battered granite walls + white keep with emerald-patina roofs & gold trim (54.8 m).
    const stone = 0x76746e, white = 0xf0eee8, green = 0x3b6e64, gold = 0xd6b14d;
    const base = new THREE.CylinderGeometry(20, 29, 17.5, 4);
    base.rotateY(Math.PI / 4);
    add(base, 0, 8.75, 0, stone, STONE);
    const tiers = [
      [27, 7.0], [23, 6.2], [19, 5.6], [15, 5.2], [11.5, 6.2],
    ];
    let y = 17.5;
    for (let i = 0; i < tiers.length; i++) {
      const [w, h] = tiers[i];
      add(new THREE.BoxGeometry(w, h, w), 0, y + h / 2, 0, white, PLASTER);
      // Iconic green copper-patina flared overhanging eaves.
      const eave = new THREE.CylinderGeometry(w * 0.72, w * 0.90, 2.0, 4);
      eave.rotateY(Math.PI / 4);
      add(eave, 0, y + 0.75, 0, green, SLATE);
      if (i === 4) add(new THREE.BoxGeometry(w + 0.5, 1.8, w + 0.5), 0, y + h - 1.0, 0, 0x26292c, DARK);
      y += h;
    }
    // Swept emerald top roof + gold ridge caps.
    const cap = new THREE.CylinderGeometry(0.5, 9.8, 5.8, 4);
    cap.rotateY(Math.PI / 4);
    add(cap, 0, y + 2.9, 0, green, SLATE);
    add(new THREE.BoxGeometry(8.2, 0.9, 1.1), 0, y + 6.0, 0, gold, GOLD);
    return true;
  }

  if (key === 'mont_saint_michel') {
    // Mont-Saint-Michel (France): tiered granite ramparts, abbey complex & soaring neo-Gothic spire (92 m).
    const rock = 0x77736a, stone = 0xb9b0a1, slate = 0x454e59, gold = 0xdcbf5f;
    // Lower fortified island ring & clustered village terraces (+ tidal skirt).
    add(new THREE.CylinderGeometry(56, 62, 10.0, 20), 0, -5.0, 0, rock, STONE);
    add(new THREE.CylinderGeometry(46, 56, 12.0, 20), 0, 6.0, 0, rock, STONE);
    add(new THREE.CylinderGeometry(32, 42, 16.0, 18), 0, 20.0, 0, stone, STONE);
    // Massive abbey fortress block (La Merveille).
    add(new THREE.BoxGeometry(36, 18.0, 26), 0, 36.0, 0, stone, STONE);
    add(new THREE.BoxGeometry(38, 2.2, 28), 0, 45.8, 0, slate, SLATE);
    // Abbey church nave + transepts.
    add(new THREE.BoxGeometry(30, 13.0, 12), 0, 52.0, 0, stone, STONE);
    add(new THREE.BoxGeometry(12, 13.0, 24), 0, 52.0, 0, stone, STONE);
    // Crossing lantern tower + soaring needle spire + golden Archangel Michael finial.
    add(new THREE.BoxGeometry(8.5, 11.0, 8.5), 0, 63.0, 0, stone, STONE);
    add(new THREE.ConeGeometry(4.4, 24.0, 8), 0, 80.0, 0, slate, SLATE);
    add(new THREE.ConeGeometry(0.9, 4.2, 6), 0, 93.0, 0, gold, GOLD);
    return true;
  }

  if (key === 'tower_of_london') {
    // Tower of London (UK): concentric stone curtain walls + corner bastions + central White Tower (27.4 m).
    const stone = 0xc2b9a5, trim = 0x9b9280, lead = 0x4c545b, grass = 0x5c7246;
    // Outer defensive lawn/ward & curtain walls.
    add(new THREE.BoxGeometry(126, 2.0, 108), 0, 1.0, 0, grass, MOSS);
    for (const sz of [-54, 54]) add(new THREE.BoxGeometry(126, 10.5, 4.2), 0, 6.2, sz, trim, STONE);
    for (const sx of [-63, 63]) add(new THREE.BoxGeometry(4.2, 10.5, 108), sx, 6.2, 0, trim, STONE);
    // Corner & gatehouse drum towers.
    for (const sx of [-62, 0, 62]) for (const sz of [-53, 53]) {
      add(new THREE.CylinderGeometry(5.6, 6.0, 14.5, 14), sx, 8.2, sz, stone, STONE);
    }
    // Inner square White Tower keep (36 m x 32 m x 27.4 m).
    add(new THREE.BoxGeometry(36, 25.0, 32), 0, 13.5, 0, stone, STONE);
    // Four iconic corner turrets with dark ogee lead cupolas.
    for (const [tx, tz, r] of [[-18, -16, 4.2], [18, -16, 4.2], [-18, 16, 4.2], [18, 16, 5.2]]) {
      add(new THREE.CylinderGeometry(r, r, 29.0, 14), tx, 15.5, tz, stone, STONE);
      add(new THREE.ConeGeometry(r * 1.08, 6.2, 14), tx, 33.1, tz, lead, SLATE);
    }
    return true;
  }

  if (key === 'castel_sant_angelo') {
    // Castel Sant'Angelo (Rome): massive cylindrical Roman mausoleum inside pentagonal star bastion (48 m).
    const brick = 0xb58667, trav = 0xd6c7ab, dark = 0x564c42;
    // Square Roman base + pentagonal corner bastion ramparts.
    add(new THREE.BoxGeometry(88, 14.0, 88), 0, 7.0, 0, brick, STONE);
    for (const [sx, sz] of [[-46, -46], [46, -46], [-46, 46], [46, 46]]) {
      const b = new THREE.BoxGeometry(24, 14.5, 24);
      b.rotateY(Math.PI / 4);
      add(b, sx, 7.25, sz, trav, STONE);
    }
    // Iconic cylindrical Hadrian drum (64 m dia, 21 m above base).
    add(new THREE.CylinderGeometry(32.0, 32.5, 22.0, 36), 0, 24.5, 0, brick, STONE);
    add(new THREE.CylinderGeometry(33.2, 33.2, 1.8, 36), 0, 35.4, 0, trav, STONE);
    // Upper Renaissance papal loggia & terrace crown.
    add(new THREE.BoxGeometry(24, 9.5, 20), 0, 39.8, 0, trav, STONE);
    add(new THREE.BoxGeometry(11, 5.5, 11), 0, 46.2, 0, dark, DARK);
    return true;
  }

  if (key === 'naarden') {
    // Naarden (Netherlands): textbook 6-pointed geometric star fort with brick ramparts & wide outer moat.
    const grass = 0x5b7a44, brick = 0xa66348, roof = 0xb05c43, white = 0xe8e4dc;
    // Six-pointed bastion geometry (outer radius ~180 m) surrounded by wide dark-teal water moat.
    const outerR = 165, innerR = 112, h = 8.0;
    add(new THREE.CylinderGeometry(196, 198, 1.2, 12), 0, 0.6, 0, 0x2c6478, { r: 0.14, m: 0.28 });
    // Inner fortified town earthworks platform.
    add(new THREE.CylinderGeometry(innerR, innerR + 6, h, 12), 0, h / 2, 0, grass, MOSS);
    // Six projecting arrowhead bastions with brick revetments.
    for (let i = 0; i < 6; i++) {
      const a = i * Math.PI / 3;
      const tip = new THREE.ConeGeometry(42, h, 4);
      tip.scale(1.0, 1.0, 1.45);
      tip.rotateY(a + Math.PI / 2);
      add(tip, Math.cos(a) * (innerR + 18), h / 2, Math.sin(a) * (innerR + 18), brick, STONE);
      const top = new THREE.ConeGeometry(37, 1.2, 4);
      top.scale(1.0, 1.0, 1.45);
      top.rotateY(a + Math.PI / 2);
      add(top, Math.cos(a) * (innerR + 18), h + 0.3, Math.sin(a) * (innerR + 18), grass, MOSS);
    }
    // Central Grote Kerk steeple rising cleanly at town core.
    add(new THREE.BoxGeometry(22, 11.0, 14), 0, h + 5.5, 0, brick, STONE);
    add(new THREE.BoxGeometry(23, 3.0, 15), 0, h + 12.2, 0, roof, SLATE);
    add(new THREE.BoxGeometry(6.2, 22.0, 6.2), -14, h + 11.0, 0, white, PLASTER);
    add(new THREE.ConeGeometry(4.0, 14.0, 8), -14, h + 29.0, 0, 0x3f474f, SLATE);
    return true;
  }

  if (key === 'edinburgh_castle') {
    // Edinburgh Castle (Scotland): fortified dark stone complex atop volcanic plug (Crown Square + Half Moon Battery).
    const stone = 0x6f6c66, light = 0x8f8b82, slate = 0x3d444a, red = 0x8c453a;
    // Steep stepped volcanic rock skirt + upper esplanade wall (+ buried plug skirt).
    add(new THREE.CylinderGeometry(72, 82, 12.0, 12), 0, -6.0, 0, 0x57544d, STONE);
    add(new THREE.CylinderGeometry(58, 72, 10.0, 12), 0, 5.0, 0, 0x57544d, STONE);
    add(new THREE.BoxGeometry(92, 10.0, 58), -6, 15.0, 0, stone, STONE);
    // Iconic curved Half Moon Battery (east).
    add(new THREE.CylinderGeometry(20, 22, 14.0, 20, 1, false, -Math.PI / 2, Math.PI), 42, 14.0, 0, stone, STONE);
    // Great Hall & Royal Palace around Crown Square.
    add(new THREE.BoxGeometry(28, 12.0, 11.0), -8, 26.0, 14, light, STONE);
    add(new THREE.BoxGeometry(29, 2.2, 12.0), -8, 33.0, 14, slate, SLATE);
    add(new THREE.BoxGeometry(16, 14.0, 24.0), 14, 27.0, 4, light, STONE);
    add(new THREE.BoxGeometry(17, 2.4, 25.0), 14, 35.0, 4, slate, SLATE);
    // Hospital Square & Scottish National War Memorial wing.
    add(new THREE.BoxGeometry(30, 10.0, 12.0), -22, 25.0, -14, stone, STONE);
    add(new THREE.BoxGeometry(31, 2.0, 13.0), -22, 31.0, -14, red, SLATE);
    return true;
  }

  if (key === 'alhambra') {
    // Alhambra (Spain): terracotta Moorish hilltop fortress, Alcazaba watchtowers & Nasrid palace courtyards.
    const clay = 0xc27b5b, pale = 0xd9a882, roof = 0x9b5438, grass = 0x587243;
    // Long defensive ridge platform & perimeter ramparts (+ buried hill skirt).
    add(new THREE.BoxGeometry(190, 12.0, 66), 0, -6.0, 0, clay, STONE);
    add(new THREE.BoxGeometry(186, 8.0, 62), 0, 4.0, 0, clay, STONE);
    for (const sz of [-30, 30]) add(new THREE.BoxGeometry(186, 10.0, 3.6), 0, 9.0, sz, clay, STONE);
    // Alcazaba citadel watchtowers (west): Torre de la Vela (26.8 m).
    add(new THREE.BoxGeometry(16, 26.8, 16), -82, 13.4, 4, pale, STONE);
    add(new THREE.BoxGeometry(12, 19.0, 12), -68, 9.5, -20, clay, STONE);
    add(new THREE.BoxGeometry(10, 16.0, 10), -58, 8.0, 22, clay, STONE);
    // Palace of Charles V (distinct Renaissance square enclosing circular courtyard).
    add(new THREE.BoxGeometry(63, 17.5, 63), 12, 12.8, 0, 0xcbb692, STONE);
    add(new THREE.CylinderGeometry(18, 18, 18.2, 28), 12, 12.8, 0, 0x453d34, DARK);
    // Nasrid courtyard gardens (north) + Torre de Comares.
    add(new THREE.BoxGeometry(58, 10.0, 32), -24, 11.0, -12, pale, STONE);
    add(new THREE.BoxGeometry(40, 1.2, 18), -24, 16.2, -12, grass, MOSS);
    add(new THREE.BoxGeometry(16, 29.0, 16), -22, 18.5, -34, pale, STONE);
    // Generalife-side eastern perimeter tower.
    add(new THREE.BoxGeometry(11, 18.0, 11), 78, 13.0, -18, roof, STONE);
    return true;
  }

  if (key === 'chambord') {
    // Château de Chambord (France): symmetrical white tuffeau keep, 4 huge drum towers, dense slate roofline (56 m).
    const white = 0xf0ece2, slate = 0x38434e, gold = 0xcfb15a;
    // Main rectangular Renaissance enclosure (156 m x 117 m).
    add(new THREE.BoxGeometry(156, 16.0, 117), 0, 8.0, 0, white, PLASTER);
    add(new THREE.BoxGeometry(158, 2.2, 119), 0, 16.8, 0, slate, SLATE);
    // Central square keep (donjon) rising above main wing.
    add(new THREE.BoxGeometry(44, 28.0, 44), 0, 14.0, -24, white, PLASTER);
    // Four massive corner drum towers with conical slate roofs.
    for (const [tx, tz, r, h] of [
      [-24, -46, 10.2, 30], [24, -46, 10.2, 30], [-24, -2, 10.2, 30], [24, -2, 10.2, 30],
      [-76, -56, 9.5, 20], [76, -56, 9.5, 20], [-76, 56, 9.5, 20], [76, 56, 9.5, 20],
    ]) {
      add(new THREE.CylinderGeometry(r, r, h, 20), tx, h / 2, tz, white, PLASTER);
      add(new THREE.ConeGeometry(r * 1.06, r * 1.5, 20), tx, h + r * 0.75, tz, slate, SLATE);
    }
    // Signature central double-helix lantern tower reaching 56 m.
    add(new THREE.CylinderGeometry(5.5, 6.2, 16.0, 14), 0, 36.0, -24, white, PLASTER);
    add(new THREE.ConeGeometry(4.8, 10.0, 12), 0, 49.0, -24, slate, SLATE);
    add(new THREE.CylinderGeometry(0.4, 0.7, 3.8, 8), 0, 55.2, -24, gold, GOLD);
    // Cluster of ornate rooftop chimneys/dormers across keep.
    for (const ox of [-14, -6, 6, 14]) for (const oz of [-36, -12]) {
      add(new THREE.BoxGeometry(2.6, 8.5, 2.6), ox, 31.5, oz, white, PLASTER);
      add(new THREE.ConeGeometry(1.9, 3.5, 4), ox, 37.5, oz, slate, SLATE);
    }
    return true;
  }

  if (key === 'windsor_castle') {
    // Windsor Castle (UK): long fortified limestone ridge anchored by iconic Round Tower (36 m).
    const stone = 0xcfc7b5, dark = 0x5c5b57, slate = 0x434a52, grass = 0x5d7546;
    // Middle Ward motte hill + central Round Tower.
    add(new THREE.CylinderGeometry(28, 36, 10.0, 24), 0, 5.0, 0, grass, MOSS);
    add(new THREE.CylinderGeometry(18.5, 19.5, 24.0, 28), 0, 22.0, 0, stone, STONE);
    add(new THREE.CylinderGeometry(19.6, 19.6, 1.8, 28), 0, 33.8, 0, dark, DARK);
    // Upper Ward quadrangle (east) — State Apartments.
    add(new THREE.BoxGeometry(88, 16.0, 68), 64, 8.0, 0, stone, STONE);
    add(new THREE.BoxGeometry(44, 17.0, 32), 64, 8.5, 0, grass, MOSS);
    // Lower Ward (west) — St George's Chapel nave & walls.
    add(new THREE.BoxGeometry(92, 11.0, 48), -66, 5.5, 0, stone, STONE);
    add(new THREE.BoxGeometry(58, 16.0, 18), -66, 11.5, -8, stone, STONE);
    add(new THREE.BoxGeometry(60, 2.2, 20), -66, 20.4, -8, slate, SLATE);
    return true;
  }

  if (key === 'carcassonne') {
    // Citadel of Carcassonne (France): double-ringed medieval hilltop walls, conical slate towers & cathedral.
    const stone = 0xcbbca0, slate = 0x47505a, tile = 0xa86446;
    // Outer & inner elliptical curtain walls.
    const segs = 26, rx = 128, rz = 78;
    for (let i = 0; i < segs; i++) {
      const a0 = i / segs * Math.PI * 2, a1 = (i + 1) / segs * Math.PI * 2, am = (a0 + a1) / 2;
      const dx = (Math.cos(a1) - Math.cos(a0)) * rx, dz = (Math.sin(a1) - Math.sin(a0)) * rz;
      const w = new THREE.BoxGeometry(Math.hypot(dx, dz) + 0.6, 11.5, 3.8);
      w.rotateY(-Math.atan2(dz, dx));
      add(w, Math.cos(am) * rx, 5.75, Math.sin(am) * rz, stone, STONE);
      // Iconic medieval watchtowers with pointed slate roofs every 2nd segment.
      if (i % 2 === 0) {
        const tx = Math.cos(am) * rx, tz = Math.sin(am) * rz;
        add(new THREE.CylinderGeometry(4.8, 5.2, 16.0, 12), tx, 8.0, tz, stone, STONE);
        add(new THREE.ConeGeometry(5.6, 9.5, 12), tx, 20.8, tz, slate, SLATE);
      }
    }
    // Inner Château Comtal keep.
    add(new THREE.BoxGeometry(46, 15.0, 34), -36, 7.5, -14, stone, STONE);
    add(new THREE.BoxGeometry(48, 2.4, 36), -36, 16.0, -14, tile, SLATE);
    // Basilica of Saints Nazarius and Celsus.
    add(new THREE.BoxGeometry(42, 17.0, 16), 28, 8.5, 14, stone, STONE);
    add(new THREE.BoxGeometry(43, 2.2, 17), 28, 17.8, 14, slate, SLATE);
    return true;
  }

  if (key === 'palmanova') {
    // Palmanova (Italy): iconic 9-pointed Venetian star fortress city with radial plaza core.
    const grass = 0x5c7a45, stone = 0xc9beaa, roof = 0xa95b40, piazza = 0xd8d0c0;
    const innerR = 128, h = 7.5;
    add(new THREE.CylinderGeometry(192, 194, 1.2, 18), 0, 0.6, 0, 0x2f687a, { r: 0.14, m: 0.28 });
    add(new THREE.CylinderGeometry(innerR, innerR + 6, h, 18), 0, h / 2, 0, grass, MOSS);
    // 9 symmetrical projecting arrowhead bastions.
    for (let i = 0; i < 9; i++) {
      const a = i * Math.PI * 2 / 9;
      const b = new THREE.ConeGeometry(34, h, 4);
      b.scale(1.0, 1.0, 1.4); b.rotateY(a + Math.PI / 2);
      add(b, Math.cos(a) * (innerR + 14), h / 2, Math.sin(a) * (innerR + 14), stone, STONE);
      const top = new THREE.ConeGeometry(29, 1.1, 4);
      top.scale(1.0, 1.0, 1.4); top.rotateY(a + Math.PI / 2);
      add(top, Math.cos(a) * (innerR + 14), h + 0.3, Math.sin(a) * (innerR + 14), grass, MOSS);
    }
    // Central hexagonal Piazza Grande + Duomo bell tower.
    add(new THREE.CylinderGeometry(36, 36, 0.8, 6), 0, h + 0.4, 0, piazza, STONE);
    add(new THREE.BoxGeometry(20, 10.0, 14), 22, h + 5.0, 0, roof, SLATE);
    add(new THREE.BoxGeometry(4.8, 20.0, 4.8), 32, h + 10.0, 8, stone, STONE);
    add(new THREE.ConeGeometry(3.2, 6.0, 8), 32, h + 23.0, 8, roof, SLATE);
    return true;
  }

  if (key === 'prague_castle') {
    // Prague Castle (Czechia): sprawling palace wings flanking soaring Gothic St. Vitus Cathedral (96.5 m).
    const cream = 0xded6c4, darkStone = 0x6f6b64, slate = 0x3b444c, patina = 0x4b756a;
    // Main Royal Palace courtyard wings running east-west (+ buried Hradčany ridge skirt).
    add(new THREE.BoxGeometry(200, 12.0, 52), 0, -6.0, 0, darkStone, STONE);
    add(new THREE.BoxGeometry(196, 17.0, 48), 0, 8.5, 0, cream, PLASTER);
    add(new THREE.BoxGeometry(198, 2.2, 50), 0, 17.8, 0, 0x9b543f, SLATE);
    // Cutout central courtyard feel (raised terrace rim).
    add(new THREE.BoxGeometry(58, 17.4, 24), -36, 8.7, 0, 0xc9c0ad, STONE);
    // St. Vitus Cathedral Gothic nave & choir rising at core.
    add(new THREE.BoxGeometry(92, 34.0, 32), 18, 17.0, -2, darkStone, STONE);
    add(new THREE.BoxGeometry(94, 5.5, 22), 18, 36.5, -2, slate, SLATE);
    // Flying buttress piers along north & south flanks of St. Vitus.
    for (let bx = -12; bx <= 52; bx += 12) {
      for (const bz of [-19.2, 15.2]) {
        add(new THREE.BoxGeometry(2.2, 27.0, 4.4), bx, 18.0, bz, darkStone, STONE);
        add(new THREE.ConeGeometry(1.5, 6.2, 4), bx, 34.6, bz, darkStone, STONE);
      }
    }
    // Twin west neo-Gothic spires (82 m).
    for (const oz of [-10, 6]) {
      add(new THREE.BoxGeometry(10.5, 52.0, 10.5), -24, 26.0, oz, darkStone, STONE);
      add(new THREE.ConeGeometry(5.8, 30.0, 8), -24, 67.0, oz, slate, SLATE);
    }
    // Great South Tower with iconic green Renaissance onion dome (96.5 m).
    add(new THREE.BoxGeometry(13.5, 62.0, 13.5), 14, 31.0, 14, cream, STONE);
    add(new THREE.SphereGeometry(7.2, 16, 10), 14, 67.0, 14, patina, SLATE);
    add(new THREE.ConeGeometry(3.4, 24.0, 8), 14, 83.5, 14, patina, SLATE);
    return true;
  }

  return false;
}
