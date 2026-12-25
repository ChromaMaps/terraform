import * as THREE from 'three';
import { signMesh, clockDialMat, flatironMuralMesh } from '../helpers.js?v=5.20.0';

const STONE = { r: .64, m: .03 };
const CONCRETE = { r: .72, m: .02 };
const GLASS = { r: .18, m: .24 };
const METAL = { r: .34, m: .48 };
const COPPER = { r: .44, m: .32 };
const BRICK = { r: .78, m: .02 };

// Downtown Toronto street grid runs ~16.5° west of true north.
const GRID = 16.5 * Math.PI / 180;

function oriented(add, rad) {
  const c = Math.cos(rad), s = Math.sin(rad);
  return (geo, x, y, z, color, mat) => {
    geo.rotateY(rad);
    add(geo, x * c + z * s, y, -x * s + z * c, color, mat);
  };
}

// Extruded curved crescent wall (used for Toronto City Hall's twin towers).
function arcWall(rIn, rOut, a0, a1, h, segs = 24) {
  const sh = new THREE.Shape();
  for (let i = 0; i <= segs; i++) {
    const a = a0 + (a1 - a0) * i / segs;
    const x = Math.cos(a) * rOut, y = Math.sin(a) * rOut;
    if (i === 0) sh.moveTo(x, y); else sh.lineTo(x, y);
  }
  for (let i = segs; i >= 0; i--) {
    const a = a0 + (a1 - a0) * i / segs;
    sh.lineTo(Math.cos(a) * rIn, Math.sin(a) * rIn);
  }
  sh.closePath();
  const geo = new THREE.ExtrudeGeometry(sh, { depth: h, bevelEnabled: false });
  geo.rotateX(-Math.PI / 2);
  return geo;
}

function gablePrism(len, span, rise) {
  const sh = new THREE.Shape();
  sh.moveTo(-span / 2, 0); sh.lineTo(span / 2, 0); sh.lineTo(0, rise); sh.closePath();
  return new THREE.ExtrudeGeometry(sh, { depth: len, bevelEnabled: false }).translate(0, 0, -len / 2);
}

export function build(key, add, extraSigns) {
  if (key === 'toronto_city_hall') {
    const put = oriented(add, GRID);
    const conc = 0xd6d1c6, darkConc = 0xbab4a8, glass = 0x2a4554, trim = 0x6f767c;
    // Two-storey podium deck with recessed dark lobby band.
    put(new THREE.BoxGeometry(102, 2.5, 76), 0, 1.25, 4, darkConc, CONCRETE);
    put(new THREE.BoxGeometry(96, 6.2, 70), 0, 5.6, 4, glass, GLASS);
    put(new THREE.BoxGeometry(104, 2.4, 78), 0, 9.8, 4, conc, CONCRETE);

    // Central saucer Council Chamber on concrete stem rising above the podium.
    put(new THREE.CylinderGeometry(8.5, 10.5, 7.0, 24), 0, 14.0, 2, darkConc, CONCRETE);
    const bowl = [
      new THREE.Vector2(8.2, 0.0),
      new THREE.Vector2(15.5, 1.5),
      new THREE.Vector2(21.2, 4.2),
      new THREE.Vector2(22.4, 5.8),
      new THREE.Vector2(21.5, 6.4),
    ];
    put(new THREE.LatheGeometry(bowl, 32), 0, 15.6, 2, conc, CONCRETE);
    // Clerestory glazing band around saucer waist.
    put(new THREE.CylinderGeometry(20.6, 21.4, 3.0, 32), 0, 22.8, 2, glass, GLASS);
    // Gently domed saucer cap.
    const cap = [
      new THREE.Vector2(22.2, 0.0),
      new THREE.Vector2(21.4, 1.2),
      new THREE.Vector2(16.0, 3.4),
      new THREE.Vector2(8.0, 4.9),
      new THREE.Vector2(0.01, 5.5),
    ];
    put(new THREE.LatheGeometry(cap, 32), 0, 23.6, 2, conc, CONCRETE);

    // East Tower (99.5 m, 27 storeys) — taller outer concrete shell wrapping east/north-east.
    const eH = 99.5;
    put(arcWall(32.5, 41.5, -0.45, 1.48, eH - 1.5), 4, 0, -2, conc, CONCRETE);
    put(arcWall(31.2, 33.2, -0.40, 1.42, eH - 5.0), 4, 3.0, -2, glass, GLASS);
    // Horizontal floor slab ribs across inner glazed concave face.
    for (let y = 16; y < eH - 3; y += 7.5) {
      put(arcWall(30.9, 32.8, -0.42, 1.44, 0.9), 4, y, -2, trim, CONCRETE);
    }
    put(arcWall(32.2, 42.0, -0.46, 1.49, 1.8), 4, eH - 1.8, -2, darkConc, CONCRETE);

    // West Tower (79.4 m, 20 storeys) — shorter curved shell wrapping west/north-west.
    const wH = 79.4;
    put(arcWall(31.0, 39.5, 1.72, 3.55, wH - 1.5), -4, 0, -2, conc, CONCRETE);
    put(arcWall(29.8, 31.8, 1.78, 3.48, wH - 5.0), -4, 3.0, -2, glass, GLASS);
    for (let y = 16; y < wH - 3; y += 7.5) {
      put(arcWall(29.5, 31.4, 1.76, 3.50, 0.9), -4, y, -2, trim, CONCRETE);
    }
    put(arcWall(30.8, 40.0, 1.71, 3.56, 1.8), -4, wH - 1.8, -2, darkConc, CONCRETE);
    return true;
  }

  if (key === 'old_city_hall_to') {
    const put = oriented(add, GRID);
    const sand = 0xb58665, trim = 0x91674a, roof = 0x4b6e62, dark = 0x3b3530, dial = 0xf4ecd8, gold = 0xc59f47;
    // Main Richardsonian Romanesque sandstone quadrangle (92 m x 68 m) around open courtyard.
    put(new THREE.BoxGeometry(92, 23, 15), 0, 11.5, 26.5, sand, STONE);   // South front wing (Queen St)
    put(new THREE.BoxGeometry(92, 22, 14), 0, 11.0, -27.0, sand, STONE);  // North wing
    put(new THREE.BoxGeometry(15, 22, 68), -38.5, 11.0, 0, sand, STONE);  // West wing (Bay St)
    put(new THREE.BoxGeometry(15, 22, 68), 38.5, 11.0, 0, sand, STONE);   // East wing (James St)
    // Pitched copper-patina roofs over the 4 wings.
    put(gablePrism(92, 16, 7.5).rotateY(Math.PI / 2), 0, 23, 26.5, roof, COPPER);
    put(gablePrism(92, 15, 7.0).rotateY(Math.PI / 2), 0, 22, -27.0, roof, COPPER);
    put(gablePrism(68, 16, 7.0), -38.5, 22, 0, roof, COPPER);
    put(gablePrism(68, 16, 7.0), 38.5, 22, 0, roof, COPPER);
    // Four projecting corner pavilions with steep pyramidal roofs.
    for (const sx of [-42, 42]) for (const sz of [-30, 30]) {
      put(new THREE.BoxGeometry(14, 27, 14), sx, 13.5, sz, trim, STONE);
      put(new THREE.ConeGeometry(10.8, 11, 4).rotateY(Math.PI / 4), sx, 32.5, sz, roof, COPPER);
    }
    // Triple Romanesque entrance portal arches & rhythmic window bays on Queen/Bay/James wings.
    for (const ox of [-6, 0, 6]) {
      put(new THREE.BoxGeometry(3.8, 8.5, 2.2), ox, 4.25, 34.2, dark, STONE);
    }
    for (const ox of [-30, -22, -14, 18, 26, 32]) {
      put(new THREE.BoxGeometry(2.4, 5.2, 15.6), ox, 15.0, 26.5, dark, GLASS);
      put(new THREE.BoxGeometry(2.4, 4.2, 15.6), ox, 7.5, 26.5, dark, GLASS);
    }
    for (const oz of [-16, -8, 0, 8, 16]) {
      put(new THREE.BoxGeometry(15.6, 5.2, 2.4), -38.5, 14.5, oz, dark, GLASS);
      put(new THREE.BoxGeometry(15.6, 5.2, 2.4), 38.5, 14.5, oz, dark, GLASS);
    }
    // Iconic 103.6 m square sandstone Clock Tower rising off-center south-east on Queen St facade.
    const tx = 8, tz = 29;
    put(new THREE.BoxGeometry(13.5, 62, 13.5), tx, 31, tz, sand, STONE);
    put(new THREE.BoxGeometry(14.6, 2.2, 14.6), tx, 50, tz, trim, STONE);
    // Belfry arches & clock stage (y = 62..78 m).
    put(new THREE.BoxGeometry(12.2, 16, 12.2), tx, 70, tz, trim, STONE);
    // Four illuminated Roman-numeral 6 m clock dials facing N/S/E/W framed in bronze bezels.
    const cG = Math.cos(GRID), sG = Math.sin(GRID);
    for (const [dx, dz, ry] of [[0, 6.22, 0], [0, -6.22, Math.PI], [6.22, 0, Math.PI / 2], [-6.22, 0, -Math.PI / 2]]) {
      put(new THREE.TorusGeometry(3.05, 0.24, 6, 20).rotateY(ry), tx + dx, 68.5, tz + dz, gold, METAL);
    }
    if (extraSigns && typeof document !== 'undefined') {
      const chDial = clockDialMat();
      for (const [dx, dz, ry] of [[0, 6.24, 0], [0, -6.24, Math.PI], [6.24, 0, Math.PI / 2], [-6.24, 0, -Math.PI / 2]]) {
        const face = new THREE.Mesh(new THREE.CircleGeometry(2.96, 24), chDial);
        const lx = tx + dx, lz = tz + dz;
        face.position.set(lx * cG + lz * sG, 68.5, -lx * sG + lz * cG);
        face.rotation.y = GRID + ry;
        extraSigns.push(face);
      }
    }
    // Corner bartizan spirelets around tower cornice.
    for (const cx of [-6.2, 6.2]) for (const cz of [-6.2, 6.2]) {
      put(new THREE.CylinderGeometry(1.4, 1.5, 10, 8), tx + cx, 77, tz + cz, sand, STONE);
      put(new THREE.ConeGeometry(1.7, 6.5, 8), tx + cx, 85.2, tz + cz, roof, COPPER);
    }
    // Steep pyramidal copper spire reaching 103.6 m.
    put(new THREE.ConeGeometry(8.8, 22.6, 4).rotateY(Math.PI / 4), tx, 89.3, tz, roof, COPPER);
    put(new THREE.CylinderGeometry(0.18, 0.35, 3.0, 8), tx, 102.1, tz, gold, METAL);
    return true;
  }

  if (key === 'first_canadian_place') {
    const put = oriented(add, GRID);
    const white = 0xeff2f4, glass = 0x2f4352, band = 0xcfd6dc, steel = 0xc3cbd1, red = 0xc8372d;
    // Dark recessed lobby base (58 x 55 m x 16 m).
    put(new THREE.BoxGeometry(56, 16, 53), 0, 8, 0, glass, GLASS);
    // Main cruciform/notched-corner white ceramic-glass tower shaft (y = 16..298.1 m).
    // Two overlapping slabs create the signature recessed notched corners of FCP.
    put(new THREE.BoxGeometry(58, 282.1, 45), 0, 157.05, 0, white, STONE);
    put(new THREE.BoxGeometry(48, 282.1, 55), 0, 157.05, 0, white, STONE);
    // Recessed dark vertical window bays along all four primary facades.
    for (let x = -18; x <= 18; x += 6) {
      put(new THREE.BoxGeometry(2.6, 272, 55.5), x, 155, 0, glass, GLASS);
    }
    for (let z = -18; z <= 18; z += 6) {
      put(new THREE.BoxGeometry(58.5, 272, 2.6), 0, 155, z, glass, GLASS);
    }
    // Mechanical louver bands (mid-shaft & upper crown collar).
    for (const y of [146, 289]) {
      put(new THREE.BoxGeometry(58.6, 6.5, 45.6), 0, y, 0, band, METAL);
      put(new THREE.BoxGeometry(48.6, 6.5, 55.6), 0, y, 0, band, METAL);
    }
    // Roof parapet trim at 298.1 m.
    put(new THREE.BoxGeometry(58.8, 2.0, 45.8), 0, 297.1, 0, white, STONE);
    put(new THREE.BoxGeometry(48.8, 2.0, 55.8), 0, 297.1, 0, white, STONE);
    // Iconic 57 m broadcast mast reaching 355.0 m tip.
    put(new THREE.CylinderGeometry(2.4, 3.6, 14.0, 12), 0, 305.1, 0, steel, METAL);
    put(new THREE.CylinderGeometry(1.5, 2.2, 16.0, 12), 0, 320.1, 0, red, METAL);
    put(new THREE.CylinderGeometry(0.85, 1.4, 15.0, 10), 0, 335.6, 0, steel, METAL);
    put(new THREE.CylinderGeometry(0.35, 0.75, 11.9, 8), 0, 349.05, 0, red, METAL);
    // Iconic BMO architectural channel-letter crown signage (blue "BMO" on left, red M-roundel on right) flush on all four white-marble facades (y = 289.0 m).
    if (extraSigns) {
      const c = Math.cos(GRID), s = Math.sin(GRID);
      for (const [lx, lz, ry] of [[0, 27.95, 0], [0, -27.95, Math.PI], [29.45, 0, Math.PI / 2], [-29.45, 0, -Math.PI / 2]]) {
        const bmo = signMesh('BMO', 19.5, 5.4, {
          color: '#0075be', emblem: 'bmo', emblemSide: 'right',
          font: '900 124px "Inter Tight","Segoe UI",sans-serif', letterSpacing: 4, lit: 0.34,
        });
        if (!bmo) continue;
        bmo.position.set(lx * c + lz * s, 289.0, -lx * s + lz * c);
        bmo.rotation.y = GRID + ry;
        extraSigns.push(bmo);
      }
    }
    return true;
  }

  if (key === 'rom_crystal') {
    const put = oriented(add, GRID);
    const stone = 0xcabca4, trim = 0xa8987e, roof = 0x5c7268, alu = 0xdbe2e7, aluShade = 0xbac4cc, glass = 0x203a4a;
    // Heritage 1914 / 1933 limestone H-plan wings (east & west wings + lower south terrace connector).
    put(new THREE.BoxGeometry(24, 19.5, 72), 38, 9.75, 10, stone, STONE);
    put(new THREE.BoxGeometry(24, 19.5, 72), -38, 9.75, 10, stone, STONE);
    put(new THREE.BoxGeometry(56, 15.5, 20), 0, 7.75, 30, trim, STONE);
    put(gablePrism(72, 25, 4.8), 38, 19.5, 10, roof, COPPER);
    put(gablePrism(72, 25, 4.8), -38, 19.5, 10, roof, COPPER);
    // Rhythmic stone windows on east/west heritage facades.
    for (let z = -18; z <= 36; z += 9) {
      put(new THREE.BoxGeometry(24.6, 4.6, 2.6), 38, 12.5, z, glass, GLASS);
      put(new THREE.BoxGeometry(24.6, 4.6, 2.6), -38, 12.5, z, glass, GLASS);
    }

    // Five interlocking deconstructivist Michael Lee-Chin Crystal shards (sharp Libeskind faceted prisms).
    const prism = (r, h, rx, ry, rz, x, y, z, col = alu) => {
      const g = new THREE.ConeGeometry(r, h, 4);
      g.rotateY(ry); g.rotateX(rx); g.rotateZ(rz);
      put(g, x, y, z, col, METAL);
    };
    // Central soaring Spirit House / Bloor crystal reaching exact 37.0 m.
    prism(22, 37.0, 0.0, 0.42, 0.0, 0, 18.5, -10, alu);
    // Four dramatic leaning faceted crystal prows colliding into the heritage wings & jutting north to Bloor St.
    prism(19, 34.5, -0.26, 0.85, -0.24, -22, 16.5, -14, aluShade);
    prism(20, 35.0, -0.24, -0.62, 0.26, 22, 16.8, -12, alu);
    prism(17, 29.0, -0.34, 0.15, -0.14, 2, 13.5, -24, aluShade);
    prism(18, 31.0, 0.22, -0.30, 0.18, -6, 14.5, 6, alu);
    // Signature dark diagonal ribbon-window glass slashes cutting across the aluminum shells.
    const slash = (w, h, d, rx, ry, rz, x, y, z) => {
      const g = new THREE.BoxGeometry(w, h, d);
      g.rotateX(rx); g.rotateY(ry); g.rotateZ(rz);
      put(g, x, y, z, glass, GLASS);
    };
    slash(26, 2.6, 18, -0.22, 0.35, 0.42, -16, 17.5, -14);
    slash(26, 2.6, 18, -0.18, -0.40, -0.38, 17, 18.0, -12);
    slash(22, 2.8, 16, 0.16, 0.10, 0.36, 0, 21.0, -6);
    return true;
  }

  if (key === 'gooderham_building') {
    const put = oriented(add, GRID);
    const brick = 0xa84b36, trim = 0xd9c9ad, roof = 0x4d7367, dark = 0x252d33;
    // Acute red-brick triangular wedge (length 44 m along E-W, base 18 m west -> 2.6 m east nose).
    const wedge = (inset, h) => {
      const sh = new THREE.Shape();
      sh.moveTo(-22 + inset, -9 + inset * 0.6);
      sh.lineTo(-22 + inset, 9 - inset * 0.6);
      sh.lineTo(22 - inset, 1.3 - inset * 0.2);
      sh.lineTo(22 - inset, -1.3 + inset * 0.2);
      sh.closePath();
      const g = new THREE.ExtrudeGeometry(sh, { depth: h, bevelEnabled: false });
      g.rotateX(-Math.PI / 2);
      return g;
    };
    // Ground-floor sandstone base + 4 red-brick upper storeys to 16.5 m cornice.
    put(wedge(0, 3.8), 0, 0, 0, trim, STONE);
    put(wedge(0, 12.7), 0, 3.8, 0, brick, BRICK);
    // Sandstone string-course bands & projecting cornice.
    put(wedge(-0.25, 0.6), 0, 8.2, 0, trim, STONE);
    put(wedge(-0.25, 0.6), 0, 12.4, 0, trim, STONE);
    put(wedge(-0.35, 0.8), 0, 16.2, 0, trim, STONE);
    // Steep verdigris-copper mansard roof (16.6..19.4 m).
    put(wedge(0.7, 2.7), 0, 16.7, 0, roof, COPPER);
    // Multi-storey Romanesque window grid flush along BOTH converging north/south brick walls.
    const wallSlope = Math.atan2(9 - 1.3, 44);
    for (let i = 0; i < 8; i++) {
      const t = (i + 0.6) / 8.5, x = -22 + t * 41, halfZ = 9 - (9 - 1.3) * ((x + 22) / 44) + 0.15;
      for (const s of [-1, 1]) {
        const yaw = s > 0 ? wallSlope : -wallSlope;
        for (const wy of [6.0, 10.3, 14.3]) {
          put(new THREE.BoxGeometry(1.9, 2.4, 0.4).rotateY(yaw), x, wy, s * halfZ, dark, GLASS);
        }
        // Mansard roof dormer boxes.
        if (i % 2 === 0) {
          put(new THREE.BoxGeometry(1.8, 1.8, 1.2).rotateY(yaw), x, 17.8, s * (halfZ - 0.6), brick, BRICK);
        }
      }
    }
    // Derek Besant's iconic Flatiron Trompe-l'oeil Mural covering the flat west brick wall (-22.18).
    if (extraSigns) {
      const mural = flatironMuralMesh(16.4, 12.2);
      if (mural) {
        const cG = Math.cos(GRID), sG = Math.sin(GRID);
        const lx = -22.22, lz = 0;
        mural.position.set(lx * cG + lz * sG, 10.1, -lx * sG + lz * cG);
        mural.rotation.y = GRID - Math.PI / 2;
        extraSigns.push(mural);
      }
    }
    // Iconic round red-brick corner turret at acute east nose (+21.8 m) + conical copper spire to 22.0 m.
    put(new THREE.CylinderGeometry(2.2, 2.3, 17.5, 16), 21.8, 8.75, 0, brick, BRICK);
    put(new THREE.CylinderGeometry(2.45, 2.45, 0.65, 16), 21.8, 17.3, 0, trim, STONE);
    put(new THREE.ConeGeometry(2.4, 4.5, 16), 21.8, 19.75, 0, roof, COPPER);
    return true;
  }

  return false;
}
