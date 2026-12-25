import * as THREE from 'three';

const STONE = { r: .62, m: .03 }, METAL = { r: .34, m: .48 }, GLASS = { r: .16, m: .28 };
const TURN = -29 * Math.PI / 180;

function oriented(add, rad) {
  const c = Math.cos(rad), s = Math.sin(rad);
  return (geo, x, y, z, color, mat) => {
    geo.rotateY(rad);
    add(geo, x * c + z * s, y, -x * s + z * c, color, mat);
  };
}

export function build(key, add) {
  if (key === 'empire_state') {
    // Manhattan's grid runs 29 degrees east of north; the long side follows 33rd and 34th Streets.
    const turn = TURN, lime = 0xcdc6b6, shade = 0x8f8b82, steel = 0xb9c0c4;
    const box = (w, h, d, y, color, mat) => add(new THREE.BoxGeometry(w, h, d).rotateY(turn), 0, y + h / 2, 0, color, mat);
    for (const [w, d, y, top] of [[129, 57, 0, 24], [108, 51, 24, 80], [94, 47, 80, 98], [82, 44, 98, 118], [72, 41, 118, 295], [62, 36, 295, 320], [50, 31, 320, 381]]) {
      box(w, top - y, d, y, lime, STONE);
      box(w + .6, 1.4, d + .6, top - 1.4, shade, STONE);
    }
    for (let x = -30; x <= 30; x += 7.5) box2(x, 2.2, 41.5, 122, 292);
    for (let z = -15; z <= 15; z += 7.5) box3(z, 2.2, 72.5, 122, 292);
    for (const [r0, r1, y, top] of [[9, 7.5, 381, 398], [5.4, 5, 398, 420], [5, 2.2, 420, 427], [1, .35, 427, 443.2]])
      add(new THREE.CylinderGeometry(r1, r0, top - y, 16), 0, (y + top) / 2, 0, steel, METAL);
    return true;
    function box2(x, w, d, y, top) { const g = new THREE.BoxGeometry(w, top - y, d); g.translate(x, 0, 0); g.rotateY(turn); add(g, 0, (y + top) / 2, 0, shade, STONE); }
    function box3(z, w, d, y, top) { const g = new THREE.BoxGeometry(d, top - y, w); g.translate(0, 0, z); g.rotateY(turn); add(g, 0, (y + top) / 2, 0, shade, STONE); }
  }

  if (key === 'one_wtc') {
    const put = oriented(add, -0.30);
    const glass = 0x5c8ea6, podium = 0x99a9b5, steel = 0xd4dce2;
    // 61 m square windowless blast-resistant prism base (0..57 m).
    put(new THREE.BoxGeometry(61, 57, 61), 0, 28.5, 0, podium, METAL);
    // Iconic chamfered octagonal-prism glass shaft transitioning 45° from 61 m base to 45 m crown (57..417 m).
    const slices = 16, h = (417 - 57) / slices;
    for (let i = 0; i < slices; i++) {
      const t = (i + 0.5) / slices, y = 57 + (i + 0.5) * h;
      const wA = 61 * (1 - t * 0.42), wB = 45 * (0.58 + t * 0.42);
      put(new THREE.BoxGeometry(wA, h + 0.4, wA), 0, y, 0, glass, GLASS);
      put(new THREE.BoxGeometry(wB, h + 0.4, wB).rotateY(Math.PI / 4), 0, y, 0, glass, GLASS);
    }
    // Parapet ring + cylindrical communication ring + towering 124 m spire reaching 541.3 m.
    put(new THREE.CylinderGeometry(20, 21, 10, 16), 0, 422, 0, steel, METAL);
    put(new THREE.CylinderGeometry(3.2, 5.2, 34, 12), 0, 444, 0, steel, METAL);
    put(new THREE.CylinderGeometry(1.4, 3.0, 46, 10), 0, 484, 0, steel, METAL);
    put(new THREE.CylinderGeometry(0.3, 1.3, 34.3, 8), 0, 524.15, 0, steel, METAL);
    return true;
  }

  if (key === 'chrysler_building') {
    const put = oriented(add, TURN);
    const brick = 0xd9d2c4, dark = 0x3b444c, steel = 0xdbe2e7;
    // Stepped Art Deco masonry base & shaft (0..248 m).
    for (const [w, d, y0, y1] of [[60, 46, 0, 22], [52, 42, 22, 72], [40, 36, 72, 112], [32, 32, 112, 248]]) {
      put(new THREE.BoxGeometry(w, y1 - y0, d), 0, (y0 + y1) / 2, 0, brick, STONE);
    }
    // Signature vertical dark corner & center window piers on main shaft.
    for (const ox of [-9, 0, 9]) put(new THREE.BoxGeometry(2.6, 130, 32.5), ox, 178, 0, dark, GLASS);
    for (const oz of [-9, 0, 9]) put(new THREE.BoxGeometry(32.5, 130, 2.6), 0, 178, oz, dark, GLASS);
    // Iconic 7-tiered stainless-steel sunburst terraced dome (248..282 m) + needle spire to 318.9 m.
    for (let i = 0; i < 6; i++) {
      const f = i / 6, r = 16.5 * (1 - f * 0.72), y = 248 + i * 5.8;
      put(new THREE.CylinderGeometry(r * 0.78, r, 5.8, 16), 0, y + 2.9, 0, steel, METAL);
      put(new THREE.CylinderGeometry(r * 0.88, r * 0.88, 1.4, 12), 0, y + 3.2, 0, dark, GLASS);
    }
    put(new THREE.ConeGeometry(3.8, 36.1, 8), 0, 282.8 + 18.05, 0, steel, METAL);
    return true;
  }

  if (key === 'flatiron_nyc') {
    const put = oriented(add, -0.45);
    const lime = 0xe2d8c5, trim = 0xc4b79e, win = 0x455058;
    // Acute Beaux-Arts triangular wedge: Shape y maps to -Z after rotateX(-PI/2), so y=+29 is north prow (-Z) and y=-29 is wide south base (+Z).
    const wedge = (inset, h) => {
      const sh = new THREE.Shape();
      sh.moveTo(-13 + inset, -29 + inset);
      sh.lineTo(13 - inset, -29 + inset);
      sh.lineTo(1.3 - inset * 0.2, 29 - inset);
      sh.lineTo(-1.3 + inset * 0.2, 29 - inset);
      sh.closePath();
      const g = new THREE.ExtrudeGeometry(sh, { depth: h, bevelEnabled: false });
      g.rotateX(-Math.PI / 2);
      return g;
    };
    put(wedge(0, 84.5), 0, 0, 0, lime, STONE);
    // Projecting classical cornice, rusticated base & floor-grouping string courses (87.0 m).
    put(wedge(-1.0, 2.5), 0, 84.5, 0, trim, STONE);
    for (const ly of [14, 34, 54, 72]) put(wedge(-0.45, 1.3), 0, ly, 0, trim, STONE);
    // Rounded prow nose at 23rd St (-Z = -28.6).
    put(new THREE.CylinderGeometry(1.6, 1.6, 86.5, 12), 0, 43.25, -28.6, lime, STONE);
    // Flush recessed vertical window bays properly aligned along both converging facades.
    const slope = Math.atan2(11.7, 58);
    for (let i = 1; i <= 5; i++) {
      const t = i / 6, z = -29 + t * 58, halfX = 1.3 + t * 11.7;
      for (const s of [-1, 1]) {
        put(new THREE.BoxGeometry(0.5, 56, 2.2).rotateY(s * slope), s * halfX, 43, z, win, GLASS);
      }
    }
    return true;
  }

  if (key === 'brooklyn_bridge') {
    const put = oriented(add, 0.56);
    const gran = 0xb5aba0, dark = 0x3b3834, deck = 0x5d646b, cable = 0xc5cdd2;
    const span = 486, towerX = 243;
    // Timber promenade + steel roadway deck (y = 38 m above East River).
    put(new THREE.BoxGeometry(span + 260, 2.8, 26), 0, 38.0, 0, deck, METAL);
    // Twin iconic 84.3 m Neo-Gothic double-pointed-arch granite towers.
    for (const tx of [-towerX, towerX]) {
      put(new THREE.BoxGeometry(16, 84.3, 42), tx, 42.15, 0, gran, STONE);
      put(new THREE.BoxGeometry(17.5, 2.6, 43.6), tx, 83.0, 0, gran, STONE);
      // Twin dark Neo-Gothic arch portals through each tower.
      for (const oz of [-9.5, 9.5]) put(new THREE.BoxGeometry(17.0, 34, 10), tx, 56, oz, dark, STONE);
    }
    // Four main catenary cables + vertical suspenders across main span.
    for (const cz of [-12, -4, 4, 12]) {
      for (let i = 0; i < 16; i++) {
        const t0 = i / 16, t1 = (i + 1) / 16;
        const x0 = -towerX + t0 * span, x1 = -towerX + t1 * span;
        const y0 = 42 + 40 * Math.pow(2 * t0 - 1, 2), y1 = 42 + 40 * Math.pow(2 * t1 - 1, 2);
        const len = Math.hypot(x1 - x0, y1 - y0);
        const seg = new THREE.CylinderGeometry(0.32, 0.32, len, 6);
        seg.rotateZ(Math.atan2(y1 - y0, x1 - x0) - Math.PI / 2);
        put(seg, (x0 + x1) / 2, (y0 + y1) / 2, cz, cable, METAL);
        if (i > 0 && Math.abs(cz) > 8) put(new THREE.CylinderGeometry(0.14, 0.14, y0 - 38, 4), x0, (y0 + 38) / 2, cz, cable, METAL);
      }
    }
    return true;
  }

  return false;
}
