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
    // Stepped bedrock plinth.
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
      add(new THREE.BoxGeometry(w + 4.8, 1.35, d + 4.8), 0, y + 0.5, 0, tile, SLATE);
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
      // Iconic green copper-patina overhanging eaves.
      add(new THREE.BoxGeometry(w + 5.6, 1.5, w + 5.6), 0, y + 0.6, 0, green, SLATE);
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
    // Lower fortified island ring & clustered village terraces.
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
    // Six-pointed bastion geometry (outer radius ~180 m).
    const outerR = 165, innerR = 112, h = 8.0;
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

  return false;
}
