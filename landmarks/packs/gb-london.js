import * as THREE from 'three';
import { clockDialMat } from '../helpers.js?v=5.19.0';

const GLASS = { r: .14, m: .34 }, METAL = { r: .30, m: .56 }, STONE = { r: .64, m: .03 }, GOLD = { r: .24, m: .85 };

export function build(key, add, extraSigns) {
  if (key === 'the_shard') {
    const glass = 0x8bb6cc, bright = 0xb9d8e6, rib = 0xdbe4ea;
    // Steep tapering irregular octagonal glass crystal pyramid (base R=29 m -> open fractured apex 309.6 m).
    add(new THREE.CylinderGeometry(3.2, 29.0, 294, 8), 0, 147, 0, glass, GLASS);
    // Signature protruding uneven spire shards rising around the open crown to exact 309.6 m.
    const peaks = [309.6, 304.0, 307.5, 298.0, 306.0, 301.0, 308.5, 299.5];
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4, h = peaks[i];
      const sh = new THREE.BoxGeometry(6.5, h - 180, 1.4).rotateY(-a);
      add(sh, Math.cos(a) * 5.2, 180 + (h - 180) / 2, Math.sin(a) * 5.2, i % 2 ? bright : rib, GLASS);
    }
    return true;
  }

  if (key === 'gherkin_london') {
    const glass = 0x678da3, spiral = 0x2c4252, rib = 0xdbe3e8, cap = 0xe4ecef;
    const radAt = y => {
      if (y <= 76) return 24.5 + Math.sin((y / 76) * Math.PI * 0.5) * 3.7;
      const t = (y - 76) / 104;
      return Math.max(0.01, 28.2 * Math.cos(t * Math.PI * 0.5) * (1 + 0.16 * (1 - t) * t));
    };
    // Iconic tapered cigar/egg LatheGeometry profile (R = 24.5 m base -> 28.2 m mid -> rounded lens dome at 180.0 m).
    const prof = [];
    for (let i = 0; i <= 18; i++) {
      const y = (i / 18) * 180.0;
      prof.push(new THREE.Vector2(radAt(y), y));
    }
    add(new THREE.LatheGeometry(prof, 32), 0, 0, 0, glass, { r: .18, m: .22 });
    // Signature counter-rotating diagonal spiral dark-glazing bands & silver diagrid struts.
    for (const dir of [-1, 1]) {
      for (let s = 0; s < 6; s++) {
        const aBase = (s / 6) * Math.PI * 2;
        for (let lv = 0; lv < 10; lv++) {
          const y0 = lv * 16.5, y1 = (lv + 1) * 16.5;
          const a0 = aBase + dir * lv * 0.34, a1 = aBase + dir * (lv + 1) * 0.34;
          const r0 = radAt(y0) + 0.35, r1 = radAt(y1) + 0.35;
          const p0 = new THREE.Vector3(Math.cos(a0) * r0, y0, Math.sin(a0) * r0);
          const p1 = new THREE.Vector3(Math.cos(a1) * r1, y1, Math.sin(a1) * r1);
          const v = p1.clone().sub(p0);
          const cyl = new THREE.CylinderGeometry(0.55, 0.55, v.length(), 5);
          cyl.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.clone().normalize()));
          const mid = p0.add(p1).multiplyScalar(0.5);
          add(cyl, mid.x, mid.y, mid.z, dir > 0 ? spiral : rib, { r: .28, m: .30 });
        }
      }
    }
    add(new THREE.CylinderGeometry(3.8, 5.2, 2.0, 16), 0, 178.5, 0, cap, GLASS);
    return true;
  }

  if (key === 'st_pauls_london') {
    const stone = 0xddd7cb, trim = 0xbab3a6, lead = 0x576168, gold = 0xdcb84e;
    // Cruciform Portland limestone nave (152 m E-W) & transepts (76 m N-S).
    add(new THREE.BoxGeometry(150, 32, 34), 0, 16, 0, stone, STONE);
    add(new THREE.BoxGeometry(36, 32, 74), 4, 16, 0, stone, STONE);
    // Twin Baroque west bell towers (67 m) flanking the west portico (-X).
    for (const sz of [-19, 19]) {
      add(new THREE.BoxGeometry(12, 46, 12), -72, 23, sz, stone, STONE);
      add(new THREE.CylinderGeometry(4.4, 5.0, 14, 12), -72, 53, sz, trim, STONE);
      add(new THREE.ConeGeometry(4.6, 8, 12), -72, 64, sz, lead, METAL);
    }
    // Iconic black-and-gold Smith of Derby gilded clock faces on the South-West bell tower (W, S, and E faces).
    if (extraSigns) {
      const spDial = clockDialMat({
        bg: '#15181c', rim: '#dfb84a', ring: '#d4ab40', num: '#f2d06b', hand: '#f6da7c',
        four: 'IIII', lit: 0.24, emissiveColor: 0xffe498,
      });
      for (const [ox, oz, ry] of [[-78.16, 19, -Math.PI / 2], [-72, 25.16, 0], [-65.84, 19, Math.PI / 2]]) {
        const dial = new THREE.Mesh(new THREE.CircleGeometry(2.9, 28), spDial);
        dial.position.set(ox, 37.5, oz);
        dial.rotation.y = ry;
        extraSigns.push(dial);
      }
    }
    // Colossal Wren peristyle colonnaded drum + triple-shell lead dome + golden ball & cross (111.3 m).
    add(new THREE.CylinderGeometry(17.5, 18.5, 22, 28), 4, 43, 0, stone, STONE);
    add(new THREE.CylinderGeometry(16.2, 16.8, 8, 28), 4, 58, 0, trim, STONE);
    const dome = [
      new THREE.Vector2(16.4, 0),
      new THREE.Vector2(16.0, 7.5),
      new THREE.Vector2(13.8, 15.5),
      new THREE.Vector2(9.2, 22.5),
      new THREE.Vector2(4.2, 26.5),
    ];
    add(new THREE.LatheGeometry(dome, 28), 4, 62.0, 0, lead, METAL);
    add(new THREE.CylinderGeometry(3.4, 4.0, 14.0, 12), 4, 95.5, 0, stone, STONE);
    add(new THREE.ConeGeometry(3.2, 5.5, 12), 4, 105.25, 0, lead, METAL);
    add(new THREE.CylinderGeometry(0.3, 0.5, 3.5, 8), 4, 109.55, 0, gold, GOLD);
    return true;
  }

  if (key === 'walkie_talkie') {
    const glass = 0x567c90, fin = 0xd6dce0, dark = 0x2c3c46;
    // Unmistakable top-heavy flaring curved-facade Sky Garden tower (160.0 m).
    const slices = 16, h = 152 / slices;
    for (let i = 0; i < slices; i++) {
      const t = i / (slices - 1);
      const flare = 1 + 0.36 * Math.pow(t, 1.35);
      const w = 36 * flare, d = 32 * (1 + 0.22 * t);
      add(new THREE.BoxGeometry(w, h + 0.3, d), 0, (i + 0.5) * h, t * 4.5, glass, GLASS);
      if (i % 2 === 0) add(new THREE.BoxGeometry(w + 0.8, 1.2, d + 0.8), 0, (i + 0.5) * h, t * 4.5, fin, METAL);
    }
    // Curved overhanging Sky Garden glass crown cap reaching exact 160.0 m.
    add(new THREE.BoxGeometry(50, 8.0, 40), 0, 156.0, 4.8, dark, GLASS);
    add(new THREE.BoxGeometry(51, 1.4, 41), 0, 159.3, 4.8, fin, METAL);
    return true;
  }

  return false;
}
