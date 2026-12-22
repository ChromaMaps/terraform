import * as THREE from 'three';

const STONE = { r: .62, m: .03 }, METAL = { r: .34, m: .42 };

export function build(key, add) {
  if (key === 'empire_state') {
    // Manhattan's grid runs 29 degrees east of north; the long side follows 33rd and 34th Streets.
    const turn = -29 * Math.PI / 180, lime = 0xcdc6b6, shade = 0x8f8b82, steel = 0xb9c0c4;
    const box = (w, h, d, y, color, mat) => add(new THREE.BoxGeometry(w, h, d).rotateY(turn), 0, y + h / 2, 0, color, mat);
    // Setbacks from the street wall to the crown: width, depth, bottom, top.
    for (const [w, d, y, top] of [[129, 57, 0, 24], [108, 51, 24, 80], [94, 47, 80, 98], [82, 44, 98, 118], [72, 41, 118, 295], [62, 36, 295, 320], [50, 31, 320, 381]]) {
      box(w, top - y, d, y, lime, STONE);
      box(w + .6, 1.4, d + .6, top - 1.4, shade, STONE);
    }
    // Recessed window bays read as dark vertical bands on the tower.
    for (let x = -30; x <= 30; x += 7.5) box2(x, 2.2, 41.5, 122, 292);
    for (let z = -15; z <= 15; z += 7.5) box3(z, 2.2, 72.5, 122, 292);
    // Mooring mast and antenna.
    for (const [r0, r1, y, top] of [[9, 7.5, 381, 398], [5.4, 5, 398, 420], [5, 2.2, 420, 427], [1, .35, 427, 443.2]])
      add(new THREE.CylinderGeometry(r1, r0, top - y, 16), 0, (y + top) / 2, 0, steel, METAL);
    return true;
    function box2(x, w, d, y, top) { const g = new THREE.BoxGeometry(w, top - y, d); g.translate(x, 0, 0); g.rotateY(turn); add(g, 0, (y + top) / 2, 0, shade, STONE); }
    function box3(z, w, d, y, top) { const g = new THREE.BoxGeometry(d, top - y, w); g.translate(0, 0, z); g.rotateY(turn); add(g, 0, (y + top) / 2, 0, shade, STONE); }
  }
  return false;
}
