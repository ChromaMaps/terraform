import * as THREE from 'three';
import { clockDialMat } from './helpers.js?v=5.19.0';

const STONE = { r: 0.62, m: 0.03 };
const SLATE = { r: 0.42, m: 0.24 };
const PLASTER = { r: 0.56, m: 0.02 };
const GOLD = { r: 0.24, m: 0.85 };
const DARK = { r: 0.85, m: 0.0 };
const MOSS = { r: 0.88, m: 0.0 };

function oriented(add, rad) {
  if (!rad) return add;
  const c = Math.cos(rad), s = Math.sin(rad);
  return (geo, x, y, z, color, matOpts) => {
    geo.rotateY(rad);
    add(geo, x * c + z * s, y, -x * s + z * c, color, matOpts);
  };
}

export function buildCastles(key, add, extraSigns) {
  if (key === 'neuschwanstein') {
    // Neuschwanstein Castle (Germany): white limestone Romanesque Palas, red-brick gatehouse & tall blue-slate turrets (~65 m).
    add = oriented(add, 0.12);
    const white = 0xeeeae2, slate = 0x3b5068, red = 0xa34739, stone = 0xa9a295, win = 0x283844, gold = 0xd6b454;
    const gable = (len, span, rise) => {
      const sh = new THREE.Shape();
      sh.moveTo(-span / 2, 0); sh.lineTo(span / 2, 0); sh.lineTo(0, rise); sh.closePath();
      return new THREE.ExtrudeGeometry(sh, { depth: len, bevelEnabled: false }).translate(0, 0, -len / 2);
    };
    // Battered stone terrace plinth under footprint (preserves Alpine ridge slope).
    add(new THREE.BoxGeometry(106, 6.5, 44), 0, 2.25, 0, stone, STONE);
    // East red-brick Gatehouse with arched entry, twin corner stair turrets & stepped slate gable roof.
    add(new THREE.BoxGeometry(22, 16.5, 25), 40, 14.0, 0, red, { r: 0.76, m: 0.02 });
    add(gable(22, 26, 7.5).rotateY(Math.PI / 2), 40, 22.25, 0, slate, SLATE);
    add(new THREE.BoxGeometry(1.4, 8.0, 6.5), 51.2, 9.5, 0, 0x3a322d, DARK);
    // Upper courtyard enclosing stone curtain wall (south) & Bower wing (north) + Knights' House.
    add(new THREE.BoxGeometry(44, 12.0, 3.2), 10, 11.5, 16, white, PLASTER);
    add(new THREE.BoxGeometry(38, 19.5, 16), 8, 15.25, -12, white, PLASTER);
    add(gable(38, 17, 7.2).rotateY(Math.PI / 2), 8, 25.0, -12, slate, SLATE);
    for (let x = -6; x <= 22; x += 5.5) {
      add(new THREE.BoxGeometry(2.0, 4.2, 16.5), x, 16.5, -12, win, { r: 0.18, m: 0.24 });
    }
    // Main Palas (west): monumental 5-storey Romanesque limestone palace with twin-tier loggia arches & steep gable roof.
    add(new THREE.BoxGeometry(40, 31.0, 25), -26, 21.0, 0, white, PLASTER);
    for (const wy of [16, 23, 30]) {
      for (let x = -41; x <= -11; x += 5.0) {
        add(new THREE.BoxGeometry(2.2, 3.8, 25.5), x, wy, 0, win, { r: 0.18, m: 0.24 });
      }
    }
    // Two-storey colonnaded Romanesque west balcony loggia facing the Alps.
    add(new THREE.BoxGeometry(4.5, 15.0, 16), -47, 25.0, 0, white, PLASTER);
    add(gable(40.5, 26.2, 13.5).rotateY(Math.PI / 2), -26, 36.5, 0, slate, SLATE);
    add(new THREE.BoxGeometry(39, 1.0, 0.7), -26, 50.2, 0, gold, GOLD);
    // Signature slender cylindrical corner turrets with projecting corbelled galleries & steep blue-slate spires.
    const turret = (x, z, r, h, sp, col = white) => {
      add(new THREE.CylinderGeometry(r, r * 1.05, h, 16), x, 5.5 + h / 2, z, col, PLASTER);
      add(new THREE.CylinderGeometry(r * 1.22, r * 1.12, 3.2, 12), x, 5.5 + h - 1.2, z, white, PLASTER);
      add(new THREE.ConeGeometry(r * 1.32, sp, 14), x, 5.5 + h + sp / 2, z, slate, SLATE);
      add(new THREE.CylinderGeometry(0.15, 0.25, 2.8, 6), x, 5.5 + h + sp + 1.2, z, gold, GOLD);
    };
    turret(-45, 12, 3.8, 37, 19.5);   // Tall SW round tower (~64.5 m)
    turret(-45, -12, 3.0, 34, 15.5);
    turret(-7, -12, 3.3, 41, 16.5);   // Tall North stair turret (~65 m)
    turret(24, 12, 3.2, 28, 13.5);
    turret(49, 12, 2.7, 22, 11.0, red);
    turret(49, -12, 2.4, 20, 9.5, red);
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
    // Mont-Saint-Michel (France): preserve real island terrain; render buttressed La Merveille abbey, Gothic church & soaring 92 m spire.
    const stone = 0xc2b8a8, dark = 0x8e8679, slate = 0x45505c, glass = 0x264152, gold = 0xe3bf54;
    const gable = (len, span, rise) => {
      const sh = new THREE.Shape();
      sh.moveTo(-span / 2, 0); sh.lineTo(span / 2, 0); sh.lineTo(0, rise); sh.closePath();
      return new THREE.ExtrudeGeometry(sh, { depth: len, bevelEnabled: false }).translate(0, 0, -len / 2);
    };
    // Terraced granite abbey retaining platform & stepped cloister ramparts wrapping the summit.
    add(new THREE.CylinderGeometry(28, 34, 12.0, 12), 0, 4.0, 0, dark, STONE);
    // Monumental La Merveille abbey fortress wall (north) with rhythmic vertical Gothic counterfort buttresses.
    add(new THREE.BoxGeometry(44, 24.0, 26), 0, 16.0, -2, stone, STONE);
    for (let x = -19; x <= 19; x += 6.3) {
      add(new THREE.BoxGeometry(1.8, 23.0, 3.4), x, 16.0, -16.2, dark, STONE);
      add(new THREE.BoxGeometry(2.6, 10.5, 0.8), x + 3.1, 20.0, -15.2, glass, { r: 0.18, m: 0.24 });
    }
    // Cruciform Gothic abbey church crowning the mount (y = 28..46 m) with pitched slate roofs & choir flying buttresses.
    add(new THREE.BoxGeometry(38, 14.5, 13.5), 2, 34.25, 0, stone, STONE);
    add(new THREE.BoxGeometry(13.5, 14.5, 29.0), 0, 34.25, 0, stone, STONE);
    add(gable(38.5, 14.2, 6.8).rotateY(Math.PI / 2), 2, 41.5, 0, slate, SLATE);
    add(gable(29.5, 14.2, 6.8), 0, 41.5, 0, slate, SLATE);
    // Polygonal eastern Gothic choir apse + flying buttress pinnacles.
    add(new THREE.CylinderGeometry(7.0, 7.4, 14.5, 8), 22, 34.25, 0, stone, STONE);
    add(new THREE.ConeGeometry(7.5, 6.5, 8), 22, 44.75, 0, slate, SLATE);
    for (let x = -12; x <= 16; x += 7) {
      if (Math.abs(x) < 6) continue;
      for (const sz of [-8.8, 8.8]) {
        add(new THREE.BoxGeometry(1.3, 14.0, 2.6), x, 33.0, sz, dark, STONE);
        add(new THREE.ConeGeometry(0.95, 4.2, 4), x, 42.1, sz, stone, STONE);
      }
    }
    // Tall square Gothic crossing tower + octagonal belfry + soaring ribbed spire + golden Archangel Michael finial (90 m).
    add(new THREE.BoxGeometry(10.2, 13.0, 10.2), 0, 48.0, 0, stone, STONE);
    for (const [ox, oz] of [[-5.1, -5.1], [5.1, -5.1], [-5.1, 5.1], [5.1, 5.1]]) {
      add(new THREE.ConeGeometry(1.1, 5.5, 4), ox, 57.2, oz, stone, STONE);
    }
    add(new THREE.CylinderGeometry(3.8, 4.5, 6.5, 8), 0, 57.5, 0, dark, STONE);
    add(new THREE.ConeGeometry(4.2, 26.0, 8), 0, 73.5, 0, slate, SLATE);
    add(new THREE.CylinderGeometry(0.22, 0.45, 5.5, 6), 0, 89.0, 0, gold, GOLD);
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
    // Naarden (Netherlands): preserve real lidar star-fort earthworks & moat; render detailed Dutch Gothic Grote Kerk.
    const brick = 0xb36446, trim = 0xdcd4c4, slate = 0x434d56, tile = 0xa8553b, win = 0x263844, gold = 0xd8b44c;
    const gable = (len, span, rise) => {
      const sh = new THREE.Shape();
      sh.moveTo(-span / 2, 0); sh.lineTo(span / 2, 0); sh.lineTo(0, rise); sh.closePath();
      return new THREE.ExtrudeGeometry(sh, { depth: len, bevelEnabled: false }).translate(0, 0, -len / 2);
    };
    // Cruciform Dutch Gothic brick basilica nave + wide transept + polygonal apse + side aisles.
    add(new THREE.BoxGeometry(40, 14.5, 14), 4, 7.25, 0, brick, { r: 0.76, m: 0.02 });
    add(new THREE.BoxGeometry(36, 8.5, 22), 2, 4.25, 0, brick, { r: 0.76, m: 0.02 });
    add(new THREE.BoxGeometry(12.5, 14.5, 28), 6, 7.25, 0, brick, { r: 0.76, m: 0.02 });
    add(new THREE.CylinderGeometry(6.8, 7.0, 14.0, 8), 24, 7.0, 0, brick, { r: 0.76, m: 0.02 });
    add(gable(40.4, 14.8, 7.2).rotateY(Math.PI / 2), 4, 14.5, 0, tile, { r: 0.74, m: 0.02 });
    add(gable(28.4, 13.0, 7.0), 6, 14.5, 0, tile, { r: 0.74, m: 0.02 });
    add(new THREE.ConeGeometry(7.2, 6.8, 8), 24, 17.4, 0, tile, { r: 0.74, m: 0.02 });
    // Gothic lancet windows & brick buttresses along flanks.
    for (let x = -10; x <= 18; x += 5.6) {
      if (Math.abs(x - 6) < 5) continue;
      for (const sz of [-7.2, 7.2]) add(new THREE.BoxGeometry(1.8, 6.5, 0.5), x, 9.8, sz, win, { r: 0.18, m: 0.24 });
    }
    // Slender crossing flèche & towering western brick-and-stone bell tower with spire (43 m).
    add(new THREE.ConeGeometry(1.4, 8.5, 8), 6, 25.5, 0, slate, SLATE);
    add(new THREE.BoxGeometry(8.6, 25.0, 8.6), -19, 12.5, 0, brick, { r: 0.76, m: 0.02 });
    for (const cy of [12, 19, 25]) add(new THREE.BoxGeometry(9.2, 1.0, 9.2), -19, cy, 0, trim, STONE);
    add(new THREE.CylinderGeometry(3.4, 4.0, 4.5, 8), -19, 27.25, 0, trim, STONE);
    add(new THREE.ConeGeometry(3.6, 12.5, 8), -19, 35.75, 0, slate, SLATE);
    add(new THREE.CylinderGeometry(0.14, 0.22, 1.8, 6), -19, 42.5, 0, gold, GOLD);
    return true;
  }

  if (key === 'edinburgh_castle') {
    // Edinburgh Castle (Scotland): preserve real volcanic rock plug; render crenellated Half Moon Battery, Crown Square & Great Hall.
    add = oriented(add, 0.08);
    const stone = 0x76726a, light = 0x9c9689, trim = 0xb5afa0, slate = 0x3d4650, win = 0x26323a, gold = 0xd6b454;
    const gable = (len, span, rise) => {
      const sh = new THREE.Shape();
      sh.moveTo(-span / 2, 0); sh.lineTo(span / 2, 0); sh.lineTo(0, rise); sh.closePath();
      return new THREE.ExtrudeGeometry(sh, { depth: len, bevelEnabled: false }).translate(0, 0, -len / 2);
    };
    // Battered castle summit bastion perimeter enclosing open Crown Square.
    add(new THREE.BoxGeometry(86, 10.5, 54), -6, 4.25, 0, stone, STONE);
    // Solid curved Half Moon Battery (east bastion) with parapet battlements & cannon embrasures.
    const sh = new THREE.Shape();
    sh.absarc(0, 0, 21.5, -Math.PI / 2, Math.PI / 2, false);
    sh.closePath();
    const hmb = new THREE.ExtrudeGeometry(sh, { depth: 15.0, bevelEnabled: false });
    hmb.rotateX(-Math.PI / 2);
    add(hmb, 36, -1.0, 0, stone, STONE);
    for (let i = 0; i < 9; i++) {
      const a = -Math.PI * 0.44 + (i / 8) * Math.PI * 0.88;
      add(new THREE.BoxGeometry(2.6, 2.2, 2.6).rotateY(-a), 36 + Math.cos(a) * 20.3, 15.0, Math.sin(a) * 20.3, trim, STONE);
    }
    // Crown Square: Great Hall (south), Royal Palace (east) with crow-stepped gables & pitched slate roofs, War Memorial (north).
    add(new THREE.BoxGeometry(32, 13.5, 12.0), -6, 16.0, 15, light, STONE);
    add(gable(32.5, 12.8, 6.2).rotateY(Math.PI / 2), -6, 22.75, 15, slate, SLATE);
    for (let x = -18; x <= 6; x += 6) add(new THREE.BoxGeometry(2.2, 5.2, 12.4), x, 17.0, 15, win, { r: 0.18, m: 0.24 });
    // Royal Palace (east) + central clock/stair tower reaching ~38 m.
    add(new THREE.BoxGeometry(15.5, 16.5, 27.0), 17, 17.5, 2, light, STONE);
    add(gable(27.5, 16.2, 6.8), 17, 25.75, 2, slate, SLATE);
    add(new THREE.BoxGeometry(7.2, 11.5, 7.2), 18, 29.0, -5, trim, STONE);
    add(new THREE.ConeGeometry(4.8, 6.0, 4).rotateY(Math.PI / 4), 18, 37.0, -5, slate, SLATE);
    // Scottish National War Memorial (north) & Portcullis Gatehouse / Argyle Tower (NE).
    add(new THREE.BoxGeometry(32, 12.5, 12.5), -14, 15.5, -15, light, STONE);
    add(gable(32.5, 13.2, 5.8).rotateY(Math.PI / 2), -14, 21.75, -15, slate, SLATE);
    add(new THREE.BoxGeometry(11, 14.0, 11), 32, 16.0, -16, stone, STONE);
    add(new THREE.ConeGeometry(6.8, 5.5, 4).rotateY(Math.PI / 4), 32, 25.5, -16, slate, SLATE);
    // St. Margaret's Chapel perched on summit crest + tall flagstaff.
    add(new THREE.BoxGeometry(9.5, 6.5, 5.8), 26, 17.5, 14, trim, STONE);
    add(gable(9.8, 6.2, 2.8).rotateY(Math.PI / 2), 26, 20.75, 14, slate, SLATE);
    add(new THREE.CylinderGeometry(0.14, 0.22, 10.0, 6), 44, 19.0, 0, gold, GOLD);
    return true;
  }

  if (key === 'alhambra') {
    // Alhambra (Spain): terracotta Moorish hilltop fortress aligned ENE-WSW (~14°), Alcazaba, Nasrid Palaces & Charles V Palace.
    add = oriented(add, 0.24);
    const clay = 0xc97f5b, pale = 0xe3ba92, marble = 0xeee6d6, roof = 0xab5536, water = 0x2b6e7d, grass = 0x567342;
    const hipRoof = (w, d, h) => {
      const r = new THREE.CylinderGeometry(0.4, Math.max(w, d) * 0.72, h, 4);
      r.rotateY(Math.PI / 4);
      r.scale(w / Math.max(w, d), 1, d / Math.max(w, d));
      return r;
    };
    // Battlemented terracotta fortress ramparts framing the hilltop perimeter (preserving natural hill inside).
    for (const sz of [-31, 31]) add(new THREE.BoxGeometry(188, 9.5, 3.6), 0, 3.75, sz, clay, { r: 0.76, m: 0.02 });
    add(new THREE.BoxGeometry(3.6, 9.5, 64), -92, 3.75, 0, clay, { r: 0.76, m: 0.02 });
    add(new THREE.BoxGeometry(3.6, 9.5, 64), 92, 3.75, 0, clay, { r: 0.76, m: 0.02 });
    // Alcazaba citadel (west): monumental Torre de la Vela (27 m) with bell gable + Torre del Homenaje + Quebrada.
    add(new THREE.BoxGeometry(16.5, 27.0, 16.5), -82, 13.5, 4, pale, STONE);
    add(new THREE.BoxGeometry(17.6, 2.2, 17.6), -82, 26.8, 4, clay, { r: 0.76, m: 0.02 });
    add(new THREE.BoxGeometry(13, 21.0, 13), -66, 10.5, -19, clay, { r: 0.76, m: 0.02 });
    add(new THREE.BoxGeometry(11, 18.0, 11), -58, 9.0, 21, clay, { r: 0.76, m: 0.02 });
    // Palace of Charles V: true hollow square Renaissance stone palace with circular open colonnaded courtyard!
    const sq = new THREE.Shape();
    sq.moveTo(-31.5, -31.5); sq.lineTo(31.5, -31.5); sq.lineTo(31.5, 31.5); sq.lineTo(-31.5, 31.5); sq.closePath();
    const hole = new THREE.Path();
    hole.absarc(0, 0, 16.5, 0, Math.PI * 2, true);
    sq.holes.push(hole);
    const cvWall = new THREE.ExtrudeGeometry(sq, { depth: 17.5, bevelEnabled: false });
    cvWall.rotateX(-Math.PI / 2);
    add(cvWall, 14, 0, 2, 0xd8c3a0, STONE);
    // Circular inner courtyard colonnade (16 columns) + terracotta tiled courtyard cornice ring.
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      add(new THREE.CylinderGeometry(0.6, 0.7, 15.0, 8), 14 + Math.cos(a) * 15.8, 7.5, 2 + Math.sin(a) * 15.8, marble, STONE);
    }
    const ringRoof = new THREE.ExtrudeGeometry(sq, { depth: 2.0, bevelEnabled: false });
    ringRoof.rotateX(-Math.PI / 2);
    add(ringRoof, 14, 17.5, 2, roof, { r: 0.74, m: 0.02 });
    // Nasrid Palaces (north-west of Charles V): Court of the Myrtles reflecting pool, arcaded pavilions & Torre de Comares (31 m).
    add(new THREE.BoxGeometry(52, 9.0, 6.0), -26, 4.5, 2, pale, STONE);
    add(new THREE.BoxGeometry(52, 9.0, 6.0), -26, 4.5, -24, pale, STONE);
    add(new THREE.BoxGeometry(7.0, 9.0, 28.0), -49, 4.5, -11, pale, STONE);
    add(new THREE.BoxGeometry(7.0, 9.0, 28.0), -3, 4.5, -11, pale, STONE);
    add(hipRoof(53, 7, 3.2), -26, 10.6, 2, roof, { r: 0.74, m: 0.02 });
    add(hipRoof(53, 7, 3.2), -26, 10.6, -24, roof, { r: 0.74, m: 0.02 });
    add(new THREE.BoxGeometry(34, 0.8, 12), -26, 0.4, -11, water, { r: 0.14, m: 0.25 });
    // Towering square Torre de Comares & eastern Generalife watchtowers.
    add(new THREE.BoxGeometry(16, 30.5, 16), -26, 15.25, -34, pale, STONE);
    add(hipRoof(17, 17, 3.8), -26, 32.0, -34, roof, { r: 0.74, m: 0.02 });
    add(new THREE.BoxGeometry(12, 20.0, 12), 78, 10.0, -18, clay, { r: 0.76, m: 0.02 });
    add(new THREE.BoxGeometry(26, 1.2, 18), 64, 0.6, 10, grass, MOSS);
    return true;
  }

  if (key === 'chambord') {
    // Château de Chambord (France): rotated ~38° to match real canal & park axis.
    add = oriented(add, 0.66);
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
    // Windsor Castle (UK): crenellated limestone wards, iconic Round Tower on motte hill & Gothic St George's Chapel (36 m).
    const stone = 0xd4ccb9, trim = 0xb5ad9a, slate = 0x454e56, win = 0x263540, grass = 0x5b7546, gold = 0xd8b450;
    const gable = (len, span, rise) => {
      const sh = new THREE.Shape();
      sh.moveTo(-span / 2, 0); sh.lineTo(span / 2, 0); sh.lineTo(0, rise); sh.closePath();
      return new THREE.ExtrudeGeometry(sh, { depth: len, bevelEnabled: false }).translate(0, 0, -len / 2);
    };
    // Middle Ward terraced green motte hill + crenellated iconic Round Tower + watch turret & Royal Standard mast.
    add(new THREE.CylinderGeometry(28, 36, 9.5, 28), 0, 4.75, 0, grass, MOSS);
    add(new THREE.CylinderGeometry(18.5, 19.8, 22.5, 28), 0, 20.75, 0, stone, STONE);
    add(new THREE.CylinderGeometry(19.6, 19.6, 1.8, 28), 0, 32.0, 0, trim, STONE);
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      add(new THREE.BoxGeometry(2.6, 2.2, 1.8).rotateY(-a), Math.cos(a) * 18.8, 33.8, Math.sin(a) * 18.8, stone, STONE);
      if (i % 2 === 0) add(new THREE.BoxGeometry(1.6, 4.5, 1.0).rotateY(-a), Math.cos(a) * 19.0, 24.5, Math.sin(a) * 19.0, win, { r: 0.18, m: 0.24 });
    }
    add(new THREE.BoxGeometry(6.0, 4.2, 6.0), 4, 34.0, -4, stone, STONE);
    add(new THREE.CylinderGeometry(0.15, 0.22, 5.5, 6), 4, 38.8, -4, gold, GOLD);
    // Upper Ward hollow State Apartments quadrangle (east) with corner drum towers & crenellated perimeter.
    add(new THREE.BoxGeometry(88, 1.2, 68), 66, 0.6, 0, grass, MOSS);
    for (const sz of [-29, 29]) add(new THREE.BoxGeometry(86, 16.0, 12.0), 66, 8.0, sz, stone, STONE);
    for (const sx of [27, 105]) add(new THREE.BoxGeometry(12.0, 16.0, 68.0), sx, 8.0, 0, stone, STONE);
    for (const [tx, tz] of [[24, -32], [108, -32], [24, 32], [108, 32], [66, -33], [108, 0]]) {
      add(new THREE.BoxGeometry(12.5, 21.0, 12.5), tx, 10.5, tz, trim, STONE);
    }
    // Lower Ward (west): crenellated curtain walls + Perpendicular Gothic St George's Chapel + Curfew Tower.
    for (const sz of [-24, 24]) add(new THREE.BoxGeometry(92, 9.5, 3.5), -68, 4.75, sz, trim, STONE);
    add(new THREE.BoxGeometry(3.5, 9.5, 48), -112, 4.75, 0, trim, STONE);
    add(new THREE.CylinderGeometry(6.5, 7.0, 17.0, 16), -110, 8.5, -22, stone, STONE);
    add(new THREE.ConeGeometry(7.2, 8.5, 16), -110, 21.25, -22, slate, SLATE);
    // St George's Chapel cruciform nave, pitched roof & Gothic pinnacle buttresses.
    add(new THREE.BoxGeometry(62, 16.5, 18.0), -66, 8.25, -4, stone, STONE);
    add(new THREE.BoxGeometry(14, 16.5, 30.0), -66, 8.25, -4, stone, STONE);
    add(gable(62.5, 18.6, 5.2).rotateY(Math.PI / 2), -66, 16.5, -4, slate, SLATE);
    for (let x = -92; x <= -40; x += 8.5) {
      for (const sz of [-13.6, 5.6]) {
        add(new THREE.BoxGeometry(1.4, 16.0, 2.2), x, 8.0, sz, trim, STONE);
        add(new THREE.ConeGeometry(0.9, 3.8, 4), x, 17.9, sz, stone, STONE);
      }
    }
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
    // Palmanova (Italy): preserve real 9-pointed star-fortress terrain; render hexagonal Piazza Grande, stendardo & Venetian Duomo.
    const stone = 0xe4dccb, trim = 0xc7bea9, roof = 0xb5593c, piazza = 0xd9d1c0, win = 0x2a3942;
    const gable = (len, span, rise) => {
      const sh = new THREE.Shape();
      sh.moveTo(-span / 2, 0); sh.lineTo(span / 2, 0); sh.lineTo(0, rise); sh.closePath();
      return new THREE.ExtrudeGeometry(sh, { depth: len, bevelEnabled: false }).translate(0, 0, -len / 2);
    };
    // Hexagonal Piazza Grande stone pavement + central monumental Istrian-stone stendardo base.
    add(new THREE.CylinderGeometry(35, 36, 0.7, 6), 0, 0.35, 0, piazza, STONE);
    add(new THREE.CylinderGeometry(2.6, 3.6, 2.6, 6), 0, 1.8, 0, stone, STONE);
    add(new THREE.CylinderGeometry(0.22, 0.32, 14.0, 8), 0, 10.0, 0, trim, STONE);
    // Duomo di Palmanova: classical Venetian-Baroque marble facade facing the piazza + pitched terracotta nave roof.
    add(new THREE.BoxGeometry(24, 13.5, 16), 21, 6.75, 0, stone, STONE);
    add(gable(24.5, 16.8, 5.2).rotateY(Math.PI / 2), 21, 13.5, 0, roof, { r: 0.74, m: 0.02 });
    // Sculpted white Istrian-stone front facade (-X = 8.8) with classical pilasters, pediment & rose window.
    add(new THREE.BoxGeometry(2.0, 16.5, 17.5), 8.8, 8.25, 0, 0xf2eee4, PLASTER);
    add(gable(2.6, 17.0, 4.8).rotateY(Math.PI / 2), 8.8, 16.5, 0, 0xf2eee4, PLASTER);
    for (const sz of [-6.5, -2.8, 2.8, 6.5]) add(new THREE.CylinderGeometry(0.45, 0.5, 14.0, 8), 7.7, 7.2, sz, stone, STONE);
    add(new THREE.CylinderGeometry(1.8, 1.8, 0.6, 14).rotateZ(Math.PI / 2), 7.7, 12.2, 0, win, { r: 0.18, m: 0.24 });
    // Slender Venetian campanile with open stone belfry & terracotta conical spire (31 m).
    add(new THREE.BoxGeometry(5.2, 22.0, 5.2), 33, 11.0, 9, stone, STONE);
    add(new THREE.BoxGeometry(5.6, 3.8, 5.6), 33, 23.9, 9, trim, STONE);
    add(new THREE.ConeGeometry(3.5, 6.5, 8), 33, 29.0, 9, roof, { r: 0.74, m: 0.02 });
    return true;
  }

  if (key === 'prague_castle') {
    // Prague Castle (Czechia): aligned ENE-WSW (~10°) with hollow Royal Palace courtyards & richly detailed St. Vitus Cathedral (96.5 m).
    add = oriented(add, 0.18);
    const cream = 0xe3dbc9, darkStone = 0x76726a, slate = 0x3d4650, tile = 0xa9563c, patina = 0x4b786c, gold = 0xdcb94e, win = 0x263844;
    const gable = (len, span, rise) => {
      const sh = new THREE.Shape();
      sh.moveTo(-span / 2, 0); sh.lineTo(span / 2, 0); sh.lineTo(0, rise); sh.closePath();
      return new THREE.ExtrudeGeometry(sh, { depth: len, bevelEnabled: false }).translate(0, 0, -len / 2);
    };
    // Hollow Royal Palace courtyard wings running east-west with pitched terracotta roofs.
    for (const sz of [-22, 22]) {
      add(new THREE.BoxGeometry(196, 17.0, 11.0), 0, 8.5, sz, cream, PLASTER);
      add(gable(196.5, 11.6, 4.4).rotateY(Math.PI / 2), 0, 17.0, sz, tile, { r: 0.74, m: 0.02 });
    }
    for (const sx of [-93, -38, 93]) {
      add(new THREE.BoxGeometry(11.0, 17.0, 54.0), sx, 8.5, 0, cream, PLASTER);
      add(gable(54.5, 11.6, 4.4), sx, 17.0, 0, tile, { r: 0.74, m: 0.02 });
    }
    // St. Vitus Cathedral Gothic nave, transept, polygonal apse & pitched slate gable roofs.
    add(new THREE.BoxGeometry(92, 34.0, 26), 20, 17.0, -1, darkStone, STONE);
    add(new THREE.BoxGeometry(20, 34.0, 44), 16, 17.0, -1, darkStone, STONE);
    add(gable(92.5, 26.8, 12.0).rotateY(Math.PI / 2), 20, 34.0, -1, slate, SLATE);
    add(gable(44.5, 20.6, 11.0), 16, 34.0, -1, slate, SLATE);
    add(new THREE.CylinderGeometry(12.5, 13.0, 33.0, 10), 66, 16.5, -1, darkStone, STONE);
    add(new THREE.ConeGeometry(13.2, 11.5, 10), 66, 38.75, -1, slate, SLATE);
    // West Gothic rose window & flying buttresses marching along north & south flanks.
    add(new THREE.CylinderGeometry(4.2, 4.2, 1.0, 16).rotateZ(Math.PI / 2), -26.4, 24.0, -1, win, { r: 0.16, m: 0.28 });
    for (let bx = -10; bx <= 54; bx += 11) {
      if (Math.abs(bx - 16) < 10) continue;
      for (const bz of [-16.5, 14.5]) {
        add(new THREE.BoxGeometry(2.0, 28.0, 4.2), bx, 14.0, bz, darkStone, STONE);
        add(new THREE.ConeGeometry(1.4, 6.2, 4), bx, 31.1, bz, darkStone, STONE);
      }
    }
    // Twin west neo-Gothic spires (82 m) with corner pinnacles.
    for (const oz of [-9.5, 7.5]) {
      add(new THREE.BoxGeometry(10.5, 52.0, 10.5), -24, 26.0, oz, darkStone, STONE);
      add(new THREE.ConeGeometry(5.8, 30.0, 8), -24, 67.0, oz, slate, SLATE);
      for (const [px, pz] of [[-4.8, -4.8], [4.8, -4.8], [-4.8, 4.8], [4.8, 4.8]]) {
        add(new THREE.ConeGeometry(1.0, 8.0, 4), -24 + px, 56.0, oz + pz, darkStone, STONE);
      }
    }
    // Great South Tower with iconic stacked double black-and-gold Renaissance clocks, Baroque copper onion dome & finial (96.5 m).
    add(new THREE.BoxGeometry(13.5, 62.0, 13.5), 14, 31.0, 16, cream, STONE);
    if (extraSigns) {
      const yaw = 0.18, c = Math.cos(yaw), s = Math.sin(yaw);
      const hrDial = clockDialMat({
        bg: '#15181c', rim: '#dfb84a', ring: '#d4ab40', num: '#f4d36a', hand: '#f8dd7e',
        singleHand: true, handAngle: -2.25, starCenter: true, lit: 0.25, emissiveColor: 0xffe49a,
      });
      const mnDial = clockDialMat({
        bg: '#15181c', rim: '#dfb84a', ring: '#d4ab40', num: '#f4d36a', hand: '#f8dd7e',
        singleHand: true, handAngle: -0.65, starCenter: true, lit: 0.25, emissiveColor: 0xffe49a,
      });
      for (const [ly, rad, mat] of [[53.0, 2.95, hrDial], [44.2, 2.55, mnDial]]) {
        const lx = 14, lz = 22.92;
        const dial = new THREE.Mesh(new THREE.CircleGeometry(rad, 28), mat);
        dial.position.set(lx * c + lz * s, ly, -lx * s + lz * c);
        dial.rotation.y = yaw;
        extraSigns.push(dial);
      }
    }
    add(new THREE.SphereGeometry(7.0, 18, 12), 14, 67.0, 16, patina, SLATE);
    add(new THREE.CylinderGeometry(2.8, 3.6, 8.0, 10), 14, 76.0, 16, cream, STONE);
    add(new THREE.ConeGeometry(3.2, 16.5, 8), 14, 88.25, 16, patina, SLATE);
    return true;
  }

  return false;
}
