import * as THREE from 'three';
import { signMesh, clockDialMat } from '../helpers.js?v=5.17.1';

const STONE = { r: .64, m: .03 }, LEAD = { r: .54, m: .22 }, METAL = { r: .26, m: .72 }, BRONZE = { r: .38, m: .48 };

export function build(key, add, extraSigns) {
  if (key === 'st_peters_basilica') {
    const trav = 0xdfd3be, trim = 0xc9bba3, lead = 0x737a80, gold = 0xd9b34a;
    // Monumental Latin-cross nave (E-W along X, facade facing +X East) + transept + western apse.
    add(new THREE.BoxGeometry(172, 38, 72), 0, 19, 0, trav, STONE);
    add(new THREE.BoxGeometry(64, 38, 134), -8, 19, 0, trav, STONE);
    add(new THREE.CylinderGeometry(32, 32, 36, 18), -78, 18, 0, trim, STONE);
    // Maderno's monumental eastern Corinthian facade (+X = 86, 114 m wide N-S x 45.5 m tall).
    add(new THREE.BoxGeometry(16, 44, 114), 86, 22, 0, trav, STONE);
    for (let z = -44; z <= 44; z += 11) {
      add(new THREE.CylinderGeometry(1.3, 1.4, 32, 8), 94.5, 16, z, trim, STONE);
    }
    // Classical triangular pediment crowning the central east Corinthian portico (y = 36.2..45.2, cleanly above the frieze).
    const pedSh = new THREE.Shape();
    pedSh.moveTo(-22, 0); pedSh.lineTo(22, 0); pedSh.lineTo(0, 9.0); pedSh.closePath();
    const ped = new THREE.ExtrudeGeometry(pedSh, { depth: 3.0, bevelEnabled: false });
    ped.rotateY(Math.PI / 2);
    add(ped, 92.6, 36.2, 0, trim, STONE);
    // Projecting entablature frieze band carrying Carlo Maderno's monumental 1612 Latin inscription.
    add(new THREE.BoxGeometry(1.6, 4.0, 114.6), 94.0, 34.0, 0, trim, STONE);
    // Twin Giuseppe Valadier travertine clock pavilions crowning north & south extremities of the east facade attic.
    for (const sz of [-46, 46]) {
      add(new THREE.BoxGeometry(4.6, 8.0, 9.6), 92.4, 48.0, sz, trav, STONE);
      add(new THREE.BoxGeometry(5.2, 1.4, 10.6), 92.4, 52.3, sz, trim, STONE);
      add(new THREE.SphereGeometry(0.95, 10, 8), 92.4, 53.7, sz, gold, METAL);
    }
    if (extraSigns) {
      const frieze = signMesh(
        'IN HONOREM PRINCIPIS APOST \u00B7 PAVLVS V BVRGHESIVS ROMANVS PONT \u00B7 MAX \u00B7 AN \u00B7 MDCXII \u00B7 PONT \u00B7 VII',
        104.0, 3.2, {
          color: '#2c231a',
          font: '700 84px Georgia,"Times New Roman",serif',
          lit: 0.06,
        }
      );
      if (frieze) {
        frieze.position.set(94.92, 34.0, 0);
        frieze.rotation.y = Math.PI / 2;
        extraSigns.push(frieze);
      }
      // North clock (Orologio Italiano, single hand) & South clock (Oltremontano, two hands).
      const itDial = clockDialMat({ bg: '#ece4d0', rim: '#c49635', ring: '#223654', num: '#161f2c', hand: '#9e721a', singleHand: true, handAngle: -0.95, starCenter: true });
      const frDial = clockDialMat({ bg: '#ece4d0', rim: '#c49635', ring: '#223654', num: '#161f2c', hand: '#19202a', starCenter: true });
      for (const [sz, mat] of [[-46, itDial], [46, frDial]]) {
        const dial = new THREE.Mesh(new THREE.CircleGeometry(2.75, 28), mat);
        dial.position.set(94.86, 47.9, sz);
        dial.rotation.y = Math.PI / 2;
        extraSigns.push(dial);
      }
    }
    // Flanking minor cupolas on east crossing corners.
    for (const sz of [-34, 34]) {
      add(new THREE.CylinderGeometry(8.5, 9.0, 14, 16), 34, 45, sz, trav, STONE);
      const sd = new THREE.SphereGeometry(8.5, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.5);
      sd.scale(1, 1.35, 1);
      add(sd, 34, 52, sz, lead, LEAD);
      add(new THREE.CylinderGeometry(1.6, 2.0, 7, 8), 34, 66.5, sz, trav, STONE);
    }
    // Michelangelo's grand double-shell dome centered at x = -8, y = 38..136.6 m.
    add(new THREE.CylinderGeometry(22.5, 23.5, 8, 24), -8, 42, 0, trim, STONE);
    add(new THREE.CylinderGeometry(20.8, 21.5, 25, 24), -8, 58.5, 0, trav, STONE);
    // 16 paired drum buttresses around the colonnaded drum.
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      add(new THREE.BoxGeometry(3.2, 23, 2.6).rotateY(-a), -8 + Math.cos(a) * 21.8, 58, Math.sin(a) * 21.8, trim, STONE);
    }
    const dome = new THREE.SphereGeometry(20.6, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.5);
    dome.scale(1, 1.85, 1);
    add(dome, -8, 71.0, 0, lead, LEAD);
    // Stone ribs arching up the dome.
    for (let i = 0; i < 8; i++) {
      const rib = new THREE.TorusGeometry(20.8, 0.45, 6, 24, Math.PI);
      rib.scale(1, 1.85, 1);
      rib.rotateY((i / 8) * Math.PI);
      add(rib, -8, 71.0, 0, trav, STONE);
    }
    // Tall colonnaded lantern + spire + gilded orb + cross reaching 136.6 m.
    add(new THREE.CylinderGeometry(4.8, 5.4, 17, 16), -8, 117.5, 0, trav, STONE);
    add(new THREE.ConeGeometry(4.4, 6.2, 12), -8, 129.1, 0, lead, LEAD);
    add(new THREE.SphereGeometry(1.3, 10, 8), -8, 132.4, 0, gold, METAL);
    add(new THREE.CylinderGeometry(0.25, 0.3, 3.6, 6), -8, 134.8, 0, gold, METAL);
    add(new THREE.BoxGeometry(2.4, 0.35, 0.35), -8, 135.4, 0, gold, METAL);
    return true;
  }

  if (key === 'vittoriano_rome') {
    const marble = 0xf4f2ec, trim = 0xe3dfd5, bronze = 0x5c513e, gold = 0xc8a54a;
    // Stepped white Botticino marble monumental base facing North (-Z).
    add(new THREE.BoxGeometry(132, 10, 92), 0, 5, 4, marble, STONE);
    add(new THREE.BoxGeometry(118, 10, 74), 0, 15, 10, marble, STONE);
    add(new THREE.BoxGeometry(108, 10, 56), 0, 25, 18, trim, STONE);
    // Grand front stair approach + Altare della Patria central shrine + equestrian plinth.
    add(new THREE.BoxGeometry(44, 12, 24), 0, 6, -42, marble, STONE);
    add(new THREE.BoxGeometry(30, 14, 18), 0, 17, -26, trim, STONE);
    add(new THREE.BoxGeometry(7, 10, 12), 0, 29, -20, bronze, BRONZE);
    // Sweeping curved Corinthian colonnade along the south upper terrace (y = 30..52 m), columns clearly proud in front (-Z).
    const arcR = 44;
    for (let i = 0; i < 16; i++) {
      const a = -0.35 * Math.PI + (i / 15) * 0.70 * Math.PI;
      const cx = Math.sin(a) * arcR, cz = 8 + Math.cos(a) * (arcR * 0.60);
      add(new THREE.CylinderGeometry(1.0, 1.15, 19.5, 10), cx, 39.75, cz, marble, STONE);
    }
    // Curved rear wall and entablature behind (+Z of) the colonnade (true curved arc, no center pie wedge).
    const makeArcWall = (rOuter, thick, h, scaleZ) => {
      const sh = new THREE.Shape();
      const segs = 20, a0 = -0.37 * Math.PI, a1 = 0.37 * Math.PI;
      for (let i = 0; i <= segs; i++) {
        const a = a0 + (i / segs) * (a1 - a0);
        const px = Math.sin(a) * rOuter, py = -Math.cos(a) * rOuter * scaleZ;
        if (i === 0) sh.moveTo(px, py); else sh.lineTo(px, py);
      }
      for (let i = segs; i >= 0; i--) {
        const a = a0 + (i / segs) * (a1 - a0);
        sh.lineTo(Math.sin(a) * (rOuter - thick), -Math.cos(a) * (rOuter - thick) * scaleZ);
      }
      sh.closePath();
      const g = new THREE.ExtrudeGeometry(sh, { depth: h, bevelEnabled: false });
      g.rotateX(-Math.PI / 2);
      return g;
    };
    add(makeArcWall(51, 3.8, 21, 0.65), 0, 30, 8, trim, STONE);
    add(makeArcWall(52.5, 9.5, 5.2, 0.65), 0, 50, 8, marble, STONE);
    // Two monumental corner propylaea pavilions topped by winged bronze Victory quadrigas (70.0 m).
    for (const sx of [-48, 48]) {
      add(new THREE.BoxGeometry(22, 24, 24), sx, 42, 16, marble, STONE);
      add(new THREE.BoxGeometry(24, 4, 26), sx, 56, 16, trim, STONE);
      add(new THREE.BoxGeometry(11, 5, 12), sx, 60.5, 16, trim, STONE);
      // Bronze quadriga + winged Victory crown reaching exact 70.0 m.
      add(new THREE.BoxGeometry(10, 7.0, 12), sx, 66.5, 16, gold, BRONZE);
    }
    // Twin Risorgimento Latin inscriptions carved across the north-facing (-Z) propylaea entablatures:
    // PATRIAE VNITATI on the viewer's left (+X) and CIVIVM LIBERTATI on the viewer's right (-X) from Piazza Venezia.
    if (extraSigns) {
      for (const [sx, txt] of [[48, 'PATRIAE VNITATI'], [-48, 'CIVIVM LIBERTATI']]) {
        const insc = signMesh(txt, 21.5, 2.7, {
          color: '#463f35',
          font: '700 72px Georgia,"Times New Roman",serif',
          letterSpacing: 4,
          lit: 0.06,
        });
        if (!insc) continue;
        insc.position.set(sx, 56.0, 2.86);
        insc.rotation.y = Math.PI;
        extraSigns.push(insc);
      }
    }
    return true;
  }

  return false;
}
