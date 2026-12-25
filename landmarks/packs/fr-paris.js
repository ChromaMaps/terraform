import * as THREE from 'three';

const STONE = { r: .54, m: .03 }, GOLD = { r: .22, m: .88 }, GLASS = { r: .16, m: .28 }, METAL = { r: .34, m: .50 };

export function build(key, add) {
  if (key === 'sacre_coeur') {
    const white = 0xf4f2ec, trim = 0xe0ddd4, dark = 0x45433e;
    // Gleaming white travertine basilica nave + triple-arch south portico.
    add(new THREE.BoxGeometry(44, 24, 82), 0, 12, 0, white, STONE);
    for (const ox of [-11, 0, 11]) add(new THREE.BoxGeometry(6.5, 13, 3.0), ox, 6.5, 41.2, dark, STONE);
    // Iconic elongated ovoid central dome (79 m) + 4 flanking ovoid subsidiary domes + 83 m rear campanile!
    const ovoid = (r, h, x, y, z) => {
      add(new THREE.CylinderGeometry(r * 0.96, r, h * 0.34, 20), x, y + h * 0.17, z, trim, STONE);
      const pts = [
        new THREE.Vector2(r * 0.96, 0),
        new THREE.Vector2(r * 0.92, h * 0.22),
        new THREE.Vector2(r * 0.68, h * 0.44),
        new THREE.Vector2(r * 0.28, h * 0.60),
        new THREE.Vector2(0.01, h * 0.66),
      ];
      add(new THREE.LatheGeometry(pts, 20), x, y + h * 0.34, z, white, STONE);
    };
    ovoid(12.2, 54.0, 0, 24, 4);
    for (const [ox, oz] of [[-16, 22], [16, 22], [-16, -12], [16, -12]]) ovoid(6.2, 26.0, ox, 24, oz);
    // Square 83.0 m rear campanile tower (-Z).
    add(new THREE.BoxGeometry(11, 56, 11), 0, 28, -36, white, STONE);
    ovoid(5.4, 27.0, 0, 56, -36);
    return true;
  }

  if (key === 'les_invalides') {
    const stone = 0xdad2c2, gold = 0xe3bf4d, lead = 0x525b62;
    // Classical Baroque square church base (56 m x 56 m x 28 m) with pediments.
    add(new THREE.BoxGeometry(56, 28, 56), 0, 14, 0, stone, STONE);
    add(new THREE.CylinderGeometry(16.5, 17.5, 18, 24), 0, 37, 0, stone, STONE);
    add(new THREE.CylinderGeometry(14.5, 15.2, 12, 24), 0, 52, 0, lead, METAL);
    // Iconic gilded gold Baroque dome (58..88 m) + gilded lantern spire reaching 107.0 m.
    const dome = [
      new THREE.Vector2(14.6, 0),
      new THREE.Vector2(14.2, 8),
      new THREE.Vector2(11.6, 18),
      new THREE.Vector2(6.5, 26),
      new THREE.Vector2(2.6, 30),
    ];
    add(new THREE.LatheGeometry(dome, 24), 0, 58, 0, gold, GOLD);
    add(new THREE.CylinderGeometry(2.4, 2.8, 10, 12), 0, 93, 0, gold, GOLD);
    add(new THREE.ConeGeometry(1.6, 9.0, 10), 0, 102.5, 0, gold, GOLD);
    return true;
  }

  if (key === 'centre_pompidou') {
    const white = 0xebeef0, glass = 0x3a5d70, blue = 0x2060b8, red = 0xd6362c, yellow = 0xe8ba28, green = 0x2c8c4a;
    // 166 m long x 46 m deep x 42 m tall high-tech steel exoskeleton museum.
    add(new THREE.BoxGeometry(44, 40, 162), 0, 20, 0, glass, GLASS);
    for (let z = -76; z <= 76; z += 12.6) {
      add(new THREE.BoxGeometry(48, 42, 1.2), 0, 21, z, white, METAL);
    }
    for (let y = 7; y <= 41; y += 7) add(new THREE.BoxGeometry(48.5, 1.0, 164), 0, y, 0, white, METAL);
    // Signature west-facade diagonal glass caterpillar escalator tube (red trim).
    add(new THREE.BoxGeometry(3.4, 4.2, 132).rotateX(-0.26), -25.2, 21, 0, red, METAL);
    // Signature east-facade colour-coded mechanical ducts (blue air, green water, yellow electric).
    for (let z = -60; z <= 60; z += 24) {
      add(new THREE.CylinderGeometry(1.8, 1.8, 38, 10), 25.0, 21, z, blue, METAL);
      add(new THREE.CylinderGeometry(1.3, 1.3, 36, 8), 25.2, 20, z + 6, green, METAL);
      add(new THREE.CylinderGeometry(1.2, 1.2, 34, 8), 25.2, 19, z + 11, yellow, METAL);
    }
    return true;
  }

  if (key === 'grande_arche') {
    // 110.9 m hollow white Carrara-marble cube rotated ~25° along Paris's Axe Historique.
    const bear = 0.44, cB = Math.cos(bear), sB = Math.sin(bear);
    const put = (g, x, y, z, col, m) => { g.rotateY(bear); add(g, x * cB + z * sB, y, -x * sB + z * cB, col, m); };
    const marble = 0xf2f0ea, glass = 0x8fb0c4, step = 0xd9d5cc;
    // Left & right massive vertical office piers (19 m thick) + upper roof slab + lower podium plinth.
    put(new THREE.BoxGeometry(19, 110.9, 106), -44.5, 55.45, 0, marble, STONE);
    put(new THREE.BoxGeometry(19, 110.9, 106), 44.5, 55.45, 0, marble, STONE);
    put(new THREE.BoxGeometry(108, 17.0, 106), 0, 102.4, 0, marble, STONE);
    put(new THREE.BoxGeometry(108, 9.0, 106), 0, 4.5, 0, step, STONE);
    // Bright gridded glazed curtain walls on the outer side faces & light mullions on inner arch walls.
    put(new THREE.BoxGeometry(0.8, 76, 84), -54.2, 54, 0, glass, GLASS);
    put(new THREE.BoxGeometry(0.8, 76, 84), 54.2, 54, 0, glass, GLASS);
    put(new THREE.BoxGeometry(0.8, 78, 86), -34.8, 52, 0, glass, GLASS);
    put(new THREE.BoxGeometry(0.8, 78, 86), 34.8, 52, 0, glass, GLASS);
    return true;
  }

  return false;
}
