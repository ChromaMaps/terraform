import * as THREE from 'three';
import { signMesh } from '../helpers.js?v=5.17.1';

const STONE = { r: .64, m: .03 };
const COPPER = { r: .42, m: .34 };
const BRICK = { r: .76, m: .02 };
const GOLD = { r: .24, m: .85 };
const SLATE = { r: .48, m: .22 };

function gable(len, span, rise) {
  const sh = new THREE.Shape();
  sh.moveTo(-span / 2, 0); sh.lineTo(span / 2, 0); sh.lineTo(0, rise); sh.closePath();
  return new THREE.ExtrudeGeometry(sh, { depth: len, bevelEnabled: false }).translate(0, 0, -len / 2);
}

export function build(key, add, extraSigns) {
  if (key === 'bc_parliament') {
    const stone = 0xbab7ae, trim = 0x9b988e, copper = 0x457566, gold = 0xdcb84e;
    // Symmetrical 148 m Neo-Baroque stone waterfront wings + flanking colonnaded pavilions.
    add(new THREE.BoxGeometry(144, 17, 26), 0, 8.5, 0, stone, STONE);
    add(new THREE.BoxGeometry(36, 20, 48), 0, 10, 8, stone, STONE);
    for (const sx of [-62, 62]) {
      add(new THREE.BoxGeometry(24, 19, 34), sx, 9.5, 2, trim, STONE);
      add(new THREE.SphereGeometry(9.5, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.5), sx, 19, 2, copper, COPPER);
    }
    // Iconic central verdigris-copper dome + golden Captain George Vancouver statue (42.0 m).
    add(new THREE.CylinderGeometry(12.5, 13.5, 7.5, 24), 0, 23.75, 2, stone, STONE);
    add(new THREE.SphereGeometry(12.2, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.52), 0, 27.5, 2, copper, COPPER);
    add(new THREE.CylinderGeometry(0.4, 0.7, 2.3, 8), 0, 40.85, 2, gold, GOLD);
    return true;
  }

  if (key === 'empress_hotel') {
    const brick = 0xa96452, stone = 0xd6cdb9, copper = 0x467668;
    // Iconic Inner Harbour U-shaped Châteauesque facade (facing west toward harbour).
    add(new THREE.BoxGeometry(24, 24, 108), 0, 12, 0, brick, BRICK);
    add(new THREE.BoxGeometry(46, 23, 24), 16, 11.5, -42, brick, BRICK);
    add(new THREE.BoxGeometry(46, 23, 24), 16, 11.5, 42, brick, BRICK);
    add(new THREE.BoxGeometry(25, 2.2, 110), 0, 23.2, 0, stone, STONE);
    add(gable(108, 25, 12.5), 0, 24, 0, copper, COPPER);
    add(gable(46, 25, 11.0).rotateY(Math.PI / 2), 16, 23, -42, copper, COPPER);
    add(gable(46, 25, 11.0).rotateY(Math.PI / 2), 16, 23, 42, copper, COPPER);
    // Corner & recessed central château turrets reaching 39.0 m + iconic freestanding "THE EMPRESS" harbour roofline letters.
    for (const [tx, tz] of [[-11, -53], [-4, 0], [-11, 53]]) {
      add(new THREE.CylinderGeometry(4.2, 4.4, 27, 14), tx, 13.5, tz, stone, STONE);
      add(new THREE.ConeGeometry(4.8, 12.0, 14), tx, 33.0, tz, copper, COPPER);
    }
    if (extraSigns) {
      const emp = signMesh('THE EMPRESS', 28.0, 3.4, {
        color: '#f7f1df', font: '700 94px Georgia, "Times New Roman", serif',
        letterSpacing: 12, lit: 0.45, side: THREE.DoubleSide,
      });
      if (emp) { emp.position.set(-12.3, 25.8, 0); emp.rotation.y = -Math.PI / 2; extraSigns.push(emp); }
    }
    return true;
  }

  if (key === 'craigdarroch_castle') {
    const sand = 0xa66f53, slate = 0x3b444c;
    add(new THREE.BoxGeometry(26, 15, 20), 0, 7.5, 0, sand, STONE);
    add(gable(26, 21, 7.5).rotateY(Math.PI / 2), 0, 15, 0, slate, SLATE);
    add(new THREE.CylinderGeometry(3.6, 3.8, 20, 14), 12, 10, 9, sand, STONE);
    add(new THREE.ConeGeometry(4.2, 8.0, 14), 12, 24.0, 9, slate, SLATE);
    add(new THREE.BoxGeometry(7.2, 22, 7.2), -10, 11, -8, sand, STONE);
    add(new THREE.ConeGeometry(5.2, 6.0, 4).rotateY(Math.PI / 4), -10, 25.0, -8, slate, SLATE);
    return true;
  }

  return false;
}
