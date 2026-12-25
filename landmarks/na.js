import * as THREE from 'three';
import { GLASS, STEEL, TURF, signMesh, clockDialMat } from './helpers.js?v=5.15.0';

export function buildNA(key, add, extraSigns) {
  if (key === 'glass') {
    // Muttart Conservatory: axis-aligned pyramids matched to NRCan 1 m lidar & 2019 footprint.
    add(new THREE.BoxGeometry(24,4.4,24),0,2.2,0,0xc6c3b6);
    add(new THREE.BoxGeometry(11,.5,11),0,4.65,0,0x3f7a88,GLASS);
    // Connecting corridors between central pavilion and the four pyramids.
    add(new THREE.BoxGeometry(7,3.8,44),0,1.9,0,0xbcb9ac);
    add(new THREE.BoxGeometry(42,3.8,7),0,1.9,0,0xbcb9ac);
    for (const [x,z,w,h] of [[0,-35,25.5,17.6],[0,35,25.5,17.6],[-32,0,19.5,13.5],[32,0,19.5,13.5]]) {
      const r0 = w * 0.7071;
      add(new THREE.BoxGeometry(w+1.2,1.1,w+1.2),x,.55,z,0xafa99b);
      add(new THREE.ConeGeometry(r0,h,4).rotateY(Math.PI/4),x,h/2+.6,z,0x3c7686,GLASS);
      for (let k=1;k<=7;k++) {
        const rk=r0*k/8;
        add(new THREE.CylinderGeometry(rk,rk+.10,.12,4,true).rotateY(Math.PI/4),x,.6+h*(1-k/8),z,0xd9e1dd,STEEL);
      }
      // Four diagonal structural hip ribs along pyramid edges.
      const ribLen = Math.hypot(w/2, w/2, h);
      for (let c=0;c<4;c++) {
        const sx = c%2 ? 1 : -1, sz = c<2 ? 1 : -1;
        const rib = new THREE.CylinderGeometry(.14,.18,ribLen,4);
        const dir = new THREE.Vector3(-sx*w/2, h, -sz*w/2).normalize();
        rib.applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),dir)));
        add(rib, x + sx*w/4, .6 + h/2, z + sz*w/4, 0xd9e1dd, STEEL);
      }
    }
  } else if (key === 'commonwealth') {
    // Commonwealth Stadium: open-air CFL bowl & cantilevered canopies anchored to NRCan 1 m lidar.
    const concrete = 0xbebcb3, darkWall = 0x5d646b, seats = 0x3b6346, gold = 0xc5a84b, canopy = 0xdce1e4, screen = 0x16222c;
    // Sunken open-air playing field with end-zone / 10-yard stripes.
    add(new THREE.BoxGeometry(66,.5,146),0,.25,0,0x35743b,TURF);
    for (let z=-55;z<=55;z+=11) add(new THREE.BoxGeometry(62,.08,.45),0,.52,z,0xe6ebe4);
    // Stepped lower seating bowl (West, East, South horseshoe).
    for (let t=0;t<6;t++) {
      const y=1.5+t*2.15, h=y+1.2, d=4.8, off=36.5+t*4.6;
      add(new THREE.BoxGeometry(d,h,166),-off,h/2,-2,t%2?seats:concrete);
      add(new THREE.BoxGeometry(d,h,166),off,h/2,-2,t%2?seats:concrete);
      add(new THREE.BoxGeometry(off*2+d,h,d),0,h/2,76+t*4.5,t===5?gold:seats);
    }
    // Outer lower-bowl concourse & South end-zone facade.
    add(new THREE.BoxGeometry(142,15.5,6),0,7.75,104,concrete);
    add(new THREE.BoxGeometry(10,16,174),-68,8,-2,concrete);
    add(new THREE.BoxGeometry(10,16,174),68,8,-2,concrete);
    // Upper-deck grandstands (West & East) rising to ~28 m.
    for (let t=0;t<5;t++) {
      const y=16.5+t*2.4, h=y, off=67+t*5.4;
      add(new THREE.BoxGeometry(5.6,h,162),-off,h/2,-2,t===0?gold:seats);
      add(new THREE.BoxGeometry(5.6,h,162),off,h/2,-2,t===0?gold:seats);
    }
    // Exterior upper-deck facade shells & structural stair cores.
    add(new THREE.BoxGeometry(5,28,166),-93,14,-2,concrete);
    add(new THREE.BoxGeometry(5,28,166),93,14,-2,concrete);
    add(new THREE.BoxGeometry(4,12,92),-95.5,21,-2,0x274c5e,GLASS); // West press box glazing
    for (let z=-64;z<=64;z+=32) {
      add(new THREE.BoxGeometry(6,29,7),-96,14.5,z,darkWall);
      add(new THREE.BoxGeometry(6,29,7),96,14.5,z,darkWall);
    }
    // Iconic cantilevered white/silver steel canopies (East peaks ~41 m, West ~34 m).
    add(new THREE.BoxGeometry(42,1.6,164).rotateZ(-.16),78,37.5,-2,canopy,STEEL);
    add(new THREE.BoxGeometry(36,1.5,156).rotateZ(.12),-79,32.5,-2,canopy,STEEL);
    // Sweeping roof truss ribs & cantilever supports.
    for (let z=-70;z<=70;z+=20) {
      add(new THREE.BoxGeometry(44,1.2,.9).rotateZ(-.16),78,38.8,z,0x8b959e,STEEL);
      add(new THREE.BoxGeometry(38,1.1,.9).rotateZ(.12),-79,33.6,z,0x8b959e,STEEL);
      add(new THREE.BoxGeometry(1.4,13,1.4),93,33,z,0x8b959e,STEEL);
      add(new THREE.BoxGeometry(1.4,9,1.4),-93,29,z,0x8b959e,STEEL);
    }
    // North end-zone scoreboard & four stadium floodlight masts.
    add(new THREE.BoxGeometry(34,13,2.5),0,17,-98,screen,GLASS);
    add(new THREE.BoxGeometry(36,14.5,1.8),0,17,-99.5,darkWall);
    for (const sx of [-11,11]) add(new THREE.BoxGeometry(2.2,11,2.2),sx,5.5,-99.5,darkWall);
    for (const [lx,lz] of [[-76,-84],[76,-84],[-76,84],[76,84]]) {
      add(new THREE.CylinderGeometry(.8,1.3,45,6),lx,22.5,lz,0x8b959e,STEEL);
      add(new THREE.BoxGeometry(7,3.5,2),lx,45,lz,canopy,STEEL);
    }
    // Scoreboard display graphic & turf end-zone lettering (lit architectural signage).
    const sb = signMesh('COMMONWEALTH STADIUM', 32, 11.5, { color: '#f2c94c', bg: '#153a28', border: '#f2c94c', font: '800 58px "Inter Tight","Segoe UI",sans-serif', sub: 'EDMONTON ELKS', lit: 0.35 });
    if (sb) { sb.position.set(0, 17, -96.5); extraSigns.push(sb); }
    for (const [ez, rot] of [[-64, 0], [64, Math.PI]]) {
      const ezSign = signMesh('EDMONTON', 44, 11, { color: '#f2c94c', bg: '#205536', font: '900 112px "Inter Tight","Segoe UI",sans-serif', lit: 0.06 });
      if (ezSign) { ezSign.rotation.x = -Math.PI / 2; ezSign.rotation.z = rot; ezSign.position.set(0, 0.56, ez); extraSigns.push(ezSign); }
    }
  } else if (key === 'leg') {
    // Alberta Legislature Building: Beaux-Arts sandstone drum, colonnade, copper dome, pediment wings & north portico.
    const stone = 0xd6b988, light = 0xedd7ae, dark = 0x9b8662, copper = 0x4f7f73, win = 0x263a47;
    // Beaux-Arts drum colonnade (20 Corinthian columns), cornice & green-copper ribbed dome.
    add(new THREE.CylinderGeometry(10.2, 11.8, 22, 32), 0, 26, -16, stone);
    for (let i = 0; i < 20; i++) {
      const a = i * Math.PI / 10;
      add(new THREE.CylinderGeometry(0.56, 0.66, 12.5, 8), 10.6 * Math.sin(a), 30, -16 + 10.6 * Math.cos(a), light);
      add(new THREE.BoxGeometry(1.1, 4.5, 0.8).rotateY(a), 10.2 * Math.sin(a), 29.5, -16 + 10.2 * Math.cos(a), win, GLASS);
    }
    add(new THREE.CylinderGeometry(12.2, 12.0, 2.6, 32), 0, 37.2, -16, light);
    add(new THREE.SphereGeometry(11.4, 32, 14, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 1.28, 1), 0, 38.2, -16, copper);
    // Subtle raised copper dome ribs.
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4;
      add(new THREE.TorusGeometry(11.45, 0.16, 4, 24, Math.PI).scale(1, 1.28, 1).rotateY(a), 0, 38.2, -16, light);
    }
    add(new THREE.CylinderGeometry(2.1, 2.7, 5, 12), 0, 53.5, -16, light);
    add(new THREE.ConeGeometry(2.6, 5.5, 12), 0, 58.6, -16, copper);
    // Classical north entrance colonnade portico & triangular pediment flanking the central drum.
    add(new THREE.BoxGeometry(22, 18, 6), 0, 9, 4, stone);
    for (let x = -8; x <= 8; x += 3.2) add(new THREE.CylinderGeometry(0.55, 0.65, 14, 8), x, 10, 7.6, light);
    const ped = new THREE.Shape();
    ped.moveTo(-12.5, 0); ped.lineTo(12.5, 0); ped.lineTo(0, 5.5); ped.closePath();
    add(new THREE.ExtrudeGeometry(ped, { depth: 6.5, bevelEnabled: false }).translate(0, 18, 2), 0, 0, 0, light);
    add(new THREE.BoxGeometry(25, 1.2, 7.2), 0, 17.6, 5, dark);
  } else if (key === 'saddledome') {
    // Scotiabank Saddledome: reverse hyperbolic paraboloid concrete shell roof & flared drum wall.
    const concrete = 0xd2d0c8, darkWall = 0x565d64, roofTint = 0xe1e0d9, accent = 0x99342d;
    const R = 67, rings = 16, segs = 48, theta0 = -0.68, thick = 1.5;
    const saddleY = (r, a) => 31.2 + 11.4 * (r / R) ** 2 * Math.cos(2 * (a - theta0));
    const saddleShell = () => {
      const pos = [], idx = [];
      for (let side = 0; side < 2; side++) {
        const base = pos.length / 3;
        for (let ir = 0; ir <= rings; ir++) {
          const r = R * ir / rings;
          for (let is = 0; is <= segs; is++) {
            const a = is / segs * Math.PI * 2;
            pos.push(r * Math.cos(a), saddleY(r, a) - side * thick, r * Math.sin(a));
          }
        }
        const stride = segs + 1;
        for (let ir = 0; ir < rings; ir++) for (let is = 0; is < segs; is++) {
          const a = base + ir * stride + is, b = a + 1, c = a + stride, d = c + 1;
          if (side === 0) idx.push(a, b, c, b, d, c);
          else idx.push(a, c, b, b, c, d);
        }
      }
      // Rim beam fascia closing top & bottom of the saddle shell.
      const rimBase = pos.length / 3;
      for (let is = 0; is <= segs; is++) {
        const a = is / segs * Math.PI * 2, x = R * Math.cos(a), z = R * Math.sin(a), y = saddleY(R, a);
        pos.push(x, y, z, x, y - thick * 1.45, z);
      }
      for (let is = 0; is < segs; is++) {
        const a = rimBase + is * 2, b = a + 1, c = a + 2, d = a + 3;
        idx.push(a, c, b, b, c, d);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setIndex(idx);
      g.computeVertexNormals();
      return g;
    };
    add(saddleShell(), 0, 0, 0, roofTint);
    // Flared drum wall following the saddle underside + dark concourse glazing + structural buttress fins.
    const drumPos = [], drumIdx = [], glassPos = [], glassIdx = [];
    for (let is = 0; is <= segs; is++) {
      const a = is / segs * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
      const yTop = saddleY(R * 0.94, a) - thick * 1.2, rTop = R * 0.94, rMid = 57.5, rBot = 53.5;
      drumPos.push(rBot * ca, 0, rBot * sa, rMid * ca, 10.5, rMid * sa, rTop * ca, yTop, rTop * sa);
      glassPos.push((rMid + 0.5) * ca, 5.2, (rMid + 0.5) * sa, (rMid + 1.1) * ca, 10.4, (rMid + 1.1) * sa);
    }
    for (let is = 0; is < segs; is++) {
      const a = is * 3, b = a + 3;
      drumIdx.push(a, a + 1, b, b, a + 1, b + 1, a + 1, a + 2, b + 1, b + 1, a + 2, b + 2);
      const ga = is * 2, gb = ga + 2;
      glassIdx.push(ga, ga + 1, gb, gb, ga + 1, gb + 1);
    }
    const drumG = new THREE.BufferGeometry();
    drumG.setAttribute('position', new THREE.Float32BufferAttribute(drumPos, 3));
    drumG.setIndex(drumIdx); drumG.computeVertexNormals();
    add(drumG, 0, 0, 0, concrete);
    const glG = new THREE.BufferGeometry();
    glG.setAttribute('position', new THREE.Float32BufferAttribute(glassPos, 3));
    glG.setIndex(glassIdx); glG.computeVertexNormals();
    add(glG, 0, 0, 0, 0x26424f, GLASS);
    // 24 radial precast concrete buttress piers & subtle base plinth.
    for (let k = 0; k < 24; k++) {
      const a = k / 24 * Math.PI * 2, yH = saddleY(R * 0.93, a) - thick;
      const fin = new THREE.BoxGeometry(2.2, yH, 1.3).rotateY(-a);
      add(fin, Math.cos(a) * 58.5, yH / 2, Math.sin(a) * 58.5, darkWall);
    }
    add(new THREE.CylinderGeometry(54.2, 55.2, 1.8, 48), 0, 0.9, 0, accent);
    // Scotiabank Saddledome curved flush concourse signage centered on the exposed concrete drum below the low saddle dip (yTop = 19.3 m).
    for (const a of [-2.25, 0.89]) {
      const s = signMesh('Scotiabank', 32, 5.4, {
        color: '#ff2a32', emblem: 'scotia-s', sub: 'SADDLEDOME',
        font: '800 84px "Inter Tight","Segoe UI",sans-serif',
        curveRadius: 61.5, lit: 0.62,
      });
      if (!s) continue;
      s.position.set(Math.cos(a) * 61.5, 15.2, Math.sin(a) * 61.5);
      s.rotation.y = Math.atan2(Math.cos(a), Math.sin(a));
      extraSigns.push(s);
    }
  } else if (key === 'peace') {
    // Peace Bridge (Santiago Calatrava): 126 m crimson helical steel pedestrian tube across Bow River.
    const red = 0xb82226, white = 0xeceee9, deckCol = 0xc9c7bf, pathCol = 0x99302c;
    const L = 126, half = L / 2, bearing = -0.8347; // NW Sunnyside -> SE Downtown
    const rot = g => g.rotateY(bearing);
    const strut = (ax, ay, az, bx, by, bz, r) => {
      const len = Math.hypot(bx - ax, by - ay, bz - az);
      const g = new THREE.CylinderGeometry(r, r, len, 5);
      const dir = new THREE.Vector3(bx - ax, by - ay, bz - az).normalize();
      g.applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir)));
      return rot(g.translate((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2));
    };
    // Concrete deck, central cycleway stripe, and bank abutments extending down into the riverbanks.
    add(rot(new THREE.BoxGeometry(L, 0.85, 7.6).translate(0, 0.42, 0)), 0, 0, 0, deckCol);
    add(rot(new THREE.BoxGeometry(L - 2, 0.08, 2.2).translate(0, 0.88, 0)), 0, 0, 0, pathCol);
    for (const s of [-1, 1]) add(rot(new THREE.BoxGeometry(7.5, 7.5, 9.2).translate(s * (half + 1.5), -2.9, 0)), 0, 0, 0, deckCol);
    // Longitudinal crimson edge girders & crown spine beam.
    for (const sz of [-3.95, 3.95]) add(rot(new THREE.BoxGeometry(L, 0.65, 0.48).translate(0, 0.55, sz)), 0, 0, 0, red, STEEL);
    add(rot(new THREE.BoxGeometry(L - 2, 0.45, 0.55).translate(0, 5.95, 0)), 0, 0, 0, red, STEEL);
    // Counter-winding helical crimson steel lattice ribs along the elliptical tube.
    const bays = 14, dx = L / bays, arcSteps = 8, rz = 4.05, ry = 5.05;
    for (let b = 0; b < bays; b++) {
      const x0 = -half + b * dx;
      for (const dir of [-1, 1]) {
        for (let k = 0; k < arcSteps; k++) {
          const t0 = k / arcSteps, t1 = (k + 1) / arcSteps;
          const a0 = -Math.PI * 0.06 + t0 * Math.PI * 1.12, a1 = -Math.PI * 0.06 + t1 * Math.PI * 1.12;
          const sx0 = x0 + (dir > 0 ? t0 : 1 - t0) * dx, sx1 = x0 + (dir > 0 ? t1 : 1 - t1) * dx;
          add(strut(sx0, 0.85 + Math.sin(a0) * ry, Math.cos(a0) * rz, sx1, 0.85 + Math.sin(a1) * ry, Math.cos(a1) * rz, 0.24), 0, 0, 0, red, STEEL);
        }
      }
      // Clean white interior stiffening hoops at every bay node.
      for (let k = 0; k < 6; k++) {
        const a0 = k / 6 * Math.PI, a1 = (k + 1) / 6 * Math.PI;
        add(strut(x0, 0.9 + Math.sin(a0) * (ry - 0.35), Math.cos(a0) * (rz - 0.32), x0, 0.9 + Math.sin(a1) * (ry - 0.35), Math.cos(a1) * (rz - 0.32), 0.13), 0, 0, 0, white);
      }
    }
    // Curved glass roof skylight capping the helical tube.
    const canopy = new THREE.CylinderGeometry(3.55, 3.55, L - 4, 12, 1, true, -Math.PI * 0.36, Math.PI * 0.72).rotateZ(Math.PI / 2).scale(1, 0.65, 1).translate(0, 3.65, 0);
    add(rot(canopy), 0, 0, 0, 0x3b6c7d, GLASS);
  } else if (key === 'rogers_to') {
    // Rogers Centre (Toronto): circular concrete stadium drum + 3-tier white retractable spherical dome.
    const concrete = 0xc9c6be, darkWall = 0x5c636a, dome = 0xe9ecee, ribCol = 0xc5cdd2;
    const R = 104, hWall = 33;
    add(new THREE.CylinderGeometry(R, R * 0.96, hWall, 48), 0, hWall / 2, 0, concrete);
    add(new THREE.CylinderGeometry(R + 1.2, R + 1.2, 5.5, 48, 1, true), 0, 14, 0, 0x264454, GLASS);
    for (let k = 0; k < 24; k++) {
      const a = k / 24 * Math.PI * 2;
      add(new THREE.BoxGeometry(3.4, hWall + 2, 2.2).rotateY(-a), Math.cos(a) * (R + 0.6), (hWall + 2) / 2, Math.sin(a) * (R + 0.6), darkWall);
    }
    // North Marriott hotel glass slab integrated into the stadium rim.
    add(new THREE.BoxGeometry(66, 36, 18), 0, 18, -(R - 6), concrete);
    add(new THREE.BoxGeometry(60, 26, 2), 0, 20, -(R + 3.2), 0x284e60, GLASS);
    // Iconic white nested retractable dome shells rising to ~86 m.
    const cap = new THREE.SphereGeometry(R * 0.99, 40, 14, 0, Math.PI * 2, 0, Math.PI * 0.44).scale(1, 0.56, 1);
    add(cap, 0, hWall - 4, 0, dome);
    // Stepped retractable roof arches & structural track ribs along the N-S axis.
    for (const [zOff, sR, sY] of [[-26, 0.92, 0.52], [0, 1.01, 0.57], [28, 0.94, 0.53]]) {
      add(new THREE.TorusGeometry(R * sR, 1.4, 6, 36, Math.PI).scale(1, sY, 1), 0, hWall - 2, zOff, ribCol, STEEL);
    }
    // Curved flush ROGERS CENTRE rim signage on clean architectural concrete fascia band bridging the south buttress piers.
    const rcS = signMesh('ROGERS CENTRE', 54, 7.6, {
      color: '#da291c', emblem: 'red-ring', backing: 0xd8d5cd,
      font: '800 84px "Inter Tight","Segoe UI",sans-serif',
      curveRadius: R + 2.6, lit: 0.34,
    });
    if (rcS) { rcS.position.set(0, 26.2, R + 2.6); extraSigns.push(rcS); }
    const rcN = signMesh('ROGERS CENTRE', 44, 6.4, {
      color: '#da291c', emblem: 'red-ring',
      font: '800 82px "Inter Tight","Segoe UI",sans-serif', lit: 0.30,
    });
    if (rcN) { rcN.position.set(0, 32.2, -(R + 3.4)); rcN.rotation.y = Math.PI; extraSigns.push(rcN); }
  } else if (key === 'canada_place') {
    // Canada Place (Vancouver): pier exhibition base, cruise terminal promenade & 5 curved PTFE sails.
    const pier = 0xbdbbb2, hall = 0xd6d4cc, sail = 0xf2f4f5, mastCol = 0xbac4ca, rail = 0xe4e8eb;
    const bearing = -0.80; // ~46 deg NE into Burrard Inlet (local -Z points NE toward harbour)
    const rot = g => g.rotateY(bearing);
    // Pier deck, white promenade trim, glazed exhibition hall podium & bow prow.
    add(rot(new THREE.BoxGeometry(74, 10, 210).translate(0, 5, 0)), 0, 0, 0, pier);
    add(rot(new THREE.BoxGeometry(76, 1.2, 212).translate(0, 9.8, 0)), 0, 0, 0, rail);
    add(rot(new THREE.BoxGeometry(62, 10, 185).translate(0, 14, -4)), 0, 0, 0, hall);
    add(rot(new THREE.BoxGeometry(63.2, 5.2, 172).translate(0, 14.2, -4)), 0, 0, 0, 0x264c5e, GLASS);
    // Vertical facade mullions framing cruise terminal concourse glass.
    for (let z = -84; z <= 76; z += 16) {
      add(rot(new THREE.BoxGeometry(63.8, 10.2, 1.1).translate(0, 14, z)), 0, 0, 0, rail);
    }
    // Five double-peaked concave tensile PTFE sails with twin angled masts and tension cables.
    const strut = (ax, ay, az, bx, by, bz, r) => {
      const v = new THREE.Vector3(bx - ax, by - ay, bz - az), len = v.length();
      const g = new THREE.CylinderGeometry(r, r * 1.15, len, 5);
      g.applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.normalize())));
      add(rot(g.translate((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2)), 0, 0, 0, mastCol, STEEL);
    };
    for (let i = 0; i < 5; i++) {
      const z0 = -74 + i * 35;
      // Twin-peaked hyperbolic tent panels sloping smoothly from high central ridge to outer tie-downs.
      for (const sx of [-1, 1]) {
        const g = new THREE.ConeGeometry(16, 17, 4).rotateY(Math.PI / 4).scale(0.95, 1, 1.08);
        add(rot(g.translate(sx * 10.5, 27.5, z0)), 0, 0, 0, sail);
        strut(sx * 10.5, 19, z0, sx * 10.5, 37.5, z0, 0.32);
        strut(sx * 10.5, 37.0, z0, sx * 27, 19.5, z0, 0.14);
        strut(sx * 10.5, 37.0, z0, sx * 10.5, 19.5, z0 - 15, 0.12);
        strut(sx * 10.5, 37.0, z0, sx * 10.5, 19.5, z0 + 15, 0.12);
      }
      // High cross-cable linking twin peaks.
      strut(-10.5, 36.8, z0, 10.5, 36.8, z0, 0.18);
    }
    // Cruise terminal CANADA PLACE lit fascia cabinets mounted flush on south entrance & east/west eaves.
    const cpS = signMesh('CANADA PLACE', 34, 4.4, {
      color: '#1b4f82', bg: '#f2f5f7', backing: 0xd0d6dc,
      font: '800 76px "Inter Tight","Segoe UI",sans-serif', letterSpacing: 3, lit: 0.16,
    });
    if (cpS) {
      cpS.position.set(0, 16.5, 89.0).applyAxisAngle(new THREE.Vector3(0, 1, 0), bearing);
      cpS.rotation.y = bearing; extraSigns.push(cpS);
    }
    for (const sx of [-32.4, 32.4]) {
      const cpF = signMesh('CANADA PLACE', 34, 4.0, {
        color: '#f4f7f9', backing: 0x1e3c58,
        font: '800 76px "Inter Tight","Segoe UI",sans-serif', letterSpacing: 3, lit: 0.22,
      });
      if (!cpF) continue;
      cpF.position.set(sx, 17.6, -4).applyAxisAngle(new THREE.Vector3(0, 1, 0), bearing);
      cpF.rotation.y = bearing + (sx > 0 ? Math.PI / 2 : -Math.PI / 2);
      extraSigns.push(cpF);
    }
  } else if (key === 'bc_place') {
    // BC Place (Vancouver): elliptical bowl, 36 inclined white perimeter masts and cable-net retractable roof ring.
    const concrete = 0xc9c8c2, roof = 0xedf0f1, mastCol = 0xe3e7ea, darkWall = 0x454e57;
    const rx = 108, rz = 92, hWall = 30;
    add(new THREE.CylinderGeometry(1, 0.94, hWall, 48).scale(rx, 1, rz), 0, hWall / 2, 0, concrete);
    add(new THREE.CylinderGeometry(1, 1, 8, 48, 1, true).scale(rx + 1.2, 1, rz + 1.2), 0, 22, 0, 0x274d60, GLASS);
    // Annular white PTFE roof ring + central retractable oculus skylight.
    const roofOuter = new THREE.CylinderGeometry(0.98, 1.02, 4.5, 48).scale(rx, 1, rz);
    add(roofOuter, 0, hWall + 2.2, 0, roof);
    add(new THREE.CylinderGeometry(0.56, 0.58, 5.2, 36).scale(rx, 1, rz), 0, hWall + 2.8, 0, 0x355c6e, GLASS);
    // 36 iconic inclined white steel masts (64 m) + radial tension cables meeting the inner cable ring.
    const masts = 36;
    for (let k = 0; k < masts; k++) {
      const a = k / masts * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
      const bx = ca * (rx * 0.98), bz = sa * (rz * 0.98);
      const tx = ca * (rx * 1.12), tz = sa * (rz * 1.12), ty = 64;
      const dx = tx - bx, dy = ty - 6, dz = tz - bz, len = Math.hypot(dx, dy, dz);
      const m = new THREE.CylinderGeometry(0.35, 0.65, len, 5);
      const dir = new THREE.Vector3(dx, dy, dz).normalize();
      m.applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir)));
      add(m, (bx + tx) / 2, (6 + ty) / 2, (bz + tz) / 2, mastCol, STEEL);
      // Tension cable from mast tip to roof inner ring.
      const ix = ca * (rx * 0.56), iz = sa * (rz * 0.56), iy = hWall + 5;
      const cdx = ix - tx, cdy = iy - ty, cdz = iz - tz, clen = Math.hypot(cdx, cdy, cdz);
      const cab = new THREE.CylinderGeometry(0.14, 0.14, clen, 4);
      const cdir = new THREE.Vector3(cdx, cdy, cdz).normalize();
      cab.applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), cdir)));
      add(cab, (tx + ix) / 2, (ty + iy) / 2, (tz + iz) / 2, darkWall, STEEL);
    }
    // Curved flush BC PLACE concourse entrance fascia sitting cleanly outside the lower mast anchors on N & S flanks.
    const bcRad = (rx * rx) / rz;
    for (const [sz, ry] of [[-rz - 2.6, Math.PI], [rz + 2.6, 0]]) {
      const bc = signMesh('BC PLACE', 36, 6.2, {
        color: '#1b5fa7', bg: '#f2f5f7', backing: 0x2a3b4c,
        font: '900 100px "Inter Tight","Segoe UI",sans-serif', letterSpacing: 4,
        curveRadius: bcRad, lit: 0.20,
      });
      if (!bc) continue;
      bc.position.set(0, 11.2, sz); bc.rotation.y = ry; extraSigns.push(bc);
    }
  } else if (key === 'olympic_mtl') {
    // Montreal Olympic Stadium: ribbed elliptical concrete bowl + inclined 165 m Montreal Tower & cables.
    const concrete = 0xcfcac0, darkWall = 0x555c63, roof = 0xe3e5e4, cableCol = 0x6f777f;
    const rx = 106, rz = 82, hWall = 44;
    add(new THREE.CylinderGeometry(1, 0.92, hWall, 40).scale(rx, 1, rz), 0, hWall / 2, 0, concrete);
    add(new THREE.CylinderGeometry(0.76, 0.78, 4.5, 36).scale(rx, 1, rz), 0, hWall + 2, 0, roof);
    add(new THREE.CylinderGeometry(0.42, 0.44, 5.2, 28).scale(rx, 1, rz), 0, hWall + 2.4, 0, 0x3b5868, GLASS);
    for (let k = 0; k < 28; k++) {
      const a = k / 28 * Math.PI * 2;
      add(new THREE.BoxGeometry(3.2, hWall + 5, 2.4).rotateY(-a), Math.cos(a) * (rx * 0.99), (hWall + 5) / 2, Math.sin(a) * (rz * 0.99), darkWall);
    }
    // Soaring 165 m Montreal Tower leaning 45 deg out over the stadium bowl (from south-west base).
    const base = new THREE.Vector3(0, 0, -108), tip = new THREE.Vector3(0, 165, -24);
    const tDir = tip.clone().sub(base).normalize(), tLen = base.distanceTo(tip);
    const tower = new THREE.CylinderGeometry(6.5, 16.5, tLen, 6);
    tower.applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), tDir)));
    const mid = base.clone().add(tip).multiplyScalar(0.5);
    add(tower, mid.x, mid.y, mid.z, concrete);
    add(new THREE.BoxGeometry(20, 12, 16), tip.x, tip.y - 8, tip.z, 0x264b5c, GLASS);
    // Suspension cables fanning from the tower top to the stadium rim.
    for (let k = -4; k <= 4; k++) {
      const a = k * 0.24 + Math.PI * 0.5;
      const dst = new THREE.Vector3(Math.cos(a) * (rx * 0.72), hWall + 4, Math.sin(a) * (rz * 0.72));
      const cVec = dst.clone().sub(tip), cLen = cVec.length();
      const cab = new THREE.CylinderGeometry(0.22, 0.22, cLen, 4);
      cab.applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), cVec.normalize())));
      const cm = tip.clone().add(dst).multiplyScalar(0.5);
      add(cab, cm.x, cm.y, cm.z, cableCol, STEEL);
    }
  } else if (key === 'biosphere') {
    // Montreal Biosphère: 76 m diameter, 62 m tall Buckminster Fuller geodesic dome on Île Sainte-Hélène.
    const steel = 0xcfd6da, deck = 0xc4c0b6;
    const R = 38, cy = 24;
    add(new THREE.CylinderGeometry(31, 33, 5, 32), 0, 2.5, 0, deck);
    // Translucent interior exhibition terraces + geodesic wireframe lattice shell.
    add(new THREE.BoxGeometry(28, 3, 24), 0, 14, 0, deck);
    add(new THREE.BoxGeometry(22, 3, 18), 0, 26, 0, deck);
    add(new THREE.IcosahedronGeometry(R, 3), 0, cy, 0, steel, { r: 0.35, m: 0.45, wire: true });
  } else if (key === 'lions_gate') {
    // Lions Gate Bridge (Vancouver): 3-span green Art Deco suspension bridge across Burrard Inlet.
    const green = 0x5c856d, deckCol = 0x506c5c, road = 0x454a50, cable = 0x3b4e43;
    const bearing = 1.00; // aligned to OSM First Narrows crossing (tower-to-tower along local X)
    const rot = g => g.rotateY(bearing);
    const L = 844, mainHalf = 236, deckY = 61, towerH = 111, hw = 6.2;
    // Steel truss deck + asphalt roadway.
    add(rot(new THREE.BoxGeometry(L, 4.5, hw * 2).translate(0, deckY - 2.2, 0)), 0, 0, 0, deckCol, STEEL);
    add(rot(new THREE.BoxGeometry(L, 0.5, hw * 1.75).translate(0, deckY + 0.25, 0)), 0, 0, 0, road);
    // Twin 111 m Art Deco steel towers with arched cross-beams.
    for (const sx of [-mainHalf, mainHalf]) {
      for (const sz of [-hw - 0.8, hw + 0.8]) {
        add(rot(new THREE.BoxGeometry(5.5, towerH, 4.5).translate(sx, towerH / 2, sz)), 0, 0, 0, green, STEEL);
        add(rot(new THREE.BoxGeometry(8.5, 16, 7.5).translate(sx, 8, sz)), 0, 0, 0, 0xbab7ae); // concrete pier base
      }
      for (const cy of [28, 48, 78, 96, 108]) {
        add(rot(new THREE.BoxGeometry(4.2, cy === 108 ? 4.5 : 2.8, hw * 2 + 2.4).translate(sx, cy, 0)), 0, 0, 0, green, STEEL);
      }
    }
    // Catenary main cables and vertical suspender ropes on both sides.
    const cableY = x => {
      const ax = Math.abs(x);
      if (ax <= mainHalf) return deckY + 6 + (towerH - deckY - 6) * (ax / mainHalf) ** 2;
      const t = Math.min(1, (ax - mainHalf) / (L / 2 - mainHalf));
      return towerH - (towerH - deckY - 1) * t;
    };
    const segs = 28;
    for (const sz of [-hw - 0.8, hw + 0.8]) {
      for (let i = 0; i < segs; i++) {
        const x0 = -L / 2 + i * L / segs, x1 = x0 + L / segs;
        const y0 = cableY(x0), y1 = cableY(x1);
        const len = Math.hypot(x1 - x0, y1 - y0);
        const g = new THREE.CylinderGeometry(0.42, 0.42, len, 5);
        const dir = new THREE.Vector3(x1 - x0, y1 - y0, 0).normalize();
        g.applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir)));
        add(rot(g.translate((x0 + x1) / 2, (y0 + y1) / 2, sz)), 0, 0, 0, cable, STEEL);
        if (i > 0 && i % 2 === 0 && Math.abs(Math.abs(x0) - mainHalf) > 10) {
          const sy = cableY(x0);
          if (sy > deckY + 2) add(rot(new THREE.CylinderGeometry(0.14, 0.14, sy - deckY, 4).translate(x0, (sy + deckY) / 2, sz)), 0, 0, 0, green, STEEL);
        }
      }
    }
  } else if (key === 'parliament_ott') {
    // Parliament Hill Centre Block, Peace Tower (92.2 m) & Library of Parliament (Ottawa).
    const stone = 0xc5bba6, dark = 0x8f887a, copper = 0x4b7b6e, gold = 0xc9ab54, win = 0x263a47, bearing = 0.25;
    const rot = g => g.rotateY(bearing);
    const gable = (len, span, rise) => {
      const sh = new THREE.Shape();
      sh.moveTo(-span / 2, 0); sh.lineTo(span / 2, 0); sh.lineTo(0, rise); sh.closePath();
      return new THREE.ExtrudeGeometry(sh, { depth: len, bevelEnabled: false }).translate(0, 0, -len / 2);
    };
    // Main Centre Block, copper pitched roof & projecting string courses.
    add(rot(new THREE.BoxGeometry(144, 24, 44).translate(0, 12, -22)), 0, 0, 0, stone);
    add(rot(new THREE.BoxGeometry(146, 2.2, 46).translate(0, 23.5, -22)), 0, 0, 0, dark);
    add(rot(gable(144, 46, 13).rotateY(Math.PI / 2).translate(0, 24, -22)), 0, 0, 0, copper);
    // Gothic window arcade rhythm along south & north facades.
    for (let x = -56; x <= 56; x += 9.5) {
      if (Math.abs(x) < 10) continue;
      for (const z of [0.2, -44.2]) {
        add(rot(new THREE.BoxGeometry(3.2, 11.5, 0.6).translate(x, 11.5, z)), 0, 0, 0, win, GLASS);
      }
      // Copper roof dormers.
      for (const z of [-6, -38]) add(rot(new THREE.BoxGeometry(3.6, 4.2, 3.8).translate(x, 26.8, z)), 0, 0, 0, dark);
    }
    // Four corner turret pavilions with copper spire roofs & vertical window strips.
    for (const [cx, cz] of [[-70, -2], [70, -2], [-70, -42], [70, -42]]) {
      add(rot(new THREE.BoxGeometry(14, 30, 14).translate(cx, 15, cz)), 0, 0, 0, stone);
      add(rot(new THREE.BoxGeometry(14.8, 1.8, 14.8).translate(cx, 29.8, cz)), 0, 0, 0, dark);
      add(rot(new THREE.ConeGeometry(10.5, 16, 4).rotateY(Math.PI / 4).translate(cx, 38.5, cz)), 0, 0, 0, copper);
    }
    // Soaring 92.2 m Peace Tower centred on the south facade (local origin) + arched entrance portico.
    add(rot(new THREE.BoxGeometry(15, 62, 15).translate(0, 31, 0)), 0, 0, 0, stone);
    add(rot(new THREE.BoxGeometry(17, 11, 6).translate(0, 5.5, 9.5)), 0, 0, 0, stone);
    add(rot(new THREE.BoxGeometry(5.5, 8.2, 1).translate(0, 4.2, 12.6)), 0, 0, 0, win, GLASS);
    // Vertical lancet window strips & four glowing gold clock faces.
    for (const ox of [-3.2, 3.2]) {
      add(rot(new THREE.BoxGeometry(1.6, 24, 15.6).translate(ox, 33, 0)), 0, 0, 0, win, GLASS);
    }
    add(rot(new THREE.BoxGeometry(15.6, 6.2, 15.6).translate(0, 52, 0)), 0, 0, 0, 0x26323a);
    const ptDial = clockDialMat();
    for (const [ox, oz, ry] of [[0, 8.05, 0], [0, -8.05, Math.PI], [8.05, 0, Math.PI / 2], [-8.05, 0, -Math.PI / 2]]) {
      const face = new THREE.Mesh(new THREE.CircleGeometry(2.25, 24), ptDial);
      face.position.set(ox, 52, oz).applyAxisAngle(new THREE.Vector3(0, 1, 0), bearing);
      face.rotation.y = bearing + ry;
      extraSigns.push(face);
    }
    add(rot(new THREE.BoxGeometry(16.2, 1.8, 16.2).translate(0, 62, 0)), 0, 0, 0, dark);
    add(rot(new THREE.ConeGeometry(10.6, 26, 4).rotateY(Math.PI / 4).translate(0, 75.5, 0)), 0, 0, 0, copper);
    add(rot(new THREE.CylinderGeometry(0.18, 0.35, 10, 6).translate(0, 89, 0)), 0, 0, 0, gold, STEEL);
    // Octagonal Library of Parliament behind Centre Block (-Z) with flying buttress ribs.
    add(rot(new THREE.CylinderGeometry(17, 18, 22, 16).translate(0, 11, -60)), 0, 0, 0, stone);
    for (let k = 0; k < 16; k++) {
      const a = k * Math.PI / 8;
      add(rot(new THREE.BoxGeometry(1.1, 20, 3.2).rotateY(-a).translate(Math.cos(a) * 18.2, 10, -60 + Math.sin(a) * 18.2)), 0, 0, 0, dark);
    }
    add(rot(new THREE.ConeGeometry(18.5, 22, 16).translate(0, 33, -60)), 0, 0, 0, copper);
    add(rot(new THREE.CylinderGeometry(2.2, 2.8, 7, 10).translate(0, 46, -60)), 0, 0, 0, dark);
  } else if (key === 'frontenac') {
    // Château Frontenac (Quebec City): châteauesque brick wings, pitched copper gable roofs, turrets & 80 m tower.
    const brick = 0xb89672, stone = 0xc9c2b2, copper = 0x4f7e71, win = 0x243a47, bearing = -0.62;
    const rot = g => g.rotateY(bearing);
    const gable = (len, span, rise) => {
      const sh = new THREE.Shape();
      sh.moveTo(-span / 2, 0); sh.lineTo(span / 2, 0); sh.lineTo(0, rise); sh.closePath();
      return new THREE.ExtrudeGeometry(sh, { depth: len, bevelEnabled: false }).translate(0, 0, -len / 2);
    };
    // Lower wings framing the courtyard above Dufferin Terrace with pitched copper gable roofs.
    add(rot(new THREE.BoxGeometry(92, 26, 26).translate(0, 13, 0)), 0, 0, 0, brick);
    add(rot(gable(94, 28, 12).rotateY(Math.PI / 2).translate(0, 26, 0)), 0, 0, 0, copper);
    add(rot(new THREE.BoxGeometry(24, 24, 62).translate(-36, 12, -32)), 0, 0, 0, brick);
    add(rot(gable(64, 26, 11).translate(-36, 24, -32)), 0, 0, 0, copper);
    add(rot(new THREE.BoxGeometry(24, 24, 54).translate(36, 12, -28)), 0, 0, 0, brick);
    add(rot(gable(56, 26, 11).translate(36, 24, -28)), 0, 0, 0, copper);
    // Warm limestone string courses & horizontal window bands.
    for (const wy of [8, 14, 20]) {
      add(rot(new THREE.BoxGeometry(92.6, 2.4, 26.6).translate(0, wy, 0)), 0, 0, 0, win, GLASS);
    }
    add(rot(new THREE.BoxGeometry(93.4, 1.4, 27.4).translate(0, 25.5, 0)), 0, 0, 0, stone);
    // Corner conical turrets with stone collar bands.
    for (const [cx, cz, ch] of [[-46, 12, 34], [46, 12, 34], [-46, -62, 32], [46, -54, 32]]) {
      add(rot(new THREE.CylinderGeometry(7.2, 7.6, ch, 16).translate(cx, ch / 2, cz)), 0, 0, 0, stone);
      add(rot(new THREE.CylinderGeometry(8.0, 8.0, 1.8, 16).translate(cx, ch, cz)), 0, 0, 0, brick);
      add(rot(new THREE.ConeGeometry(8.3, 17, 16).translate(cx, ch + 9, cz)), 0, 0, 0, copper);
    }
    // Iconic central 80 m copper-roofed Château tower with window bands & pinnacle.
    add(rot(new THREE.BoxGeometry(22, 60, 22).translate(0, 30, -18)), 0, 0, 0, brick);
    for (let wy = 32; wy <= 56; wy += 6) add(rot(new THREE.BoxGeometry(22.5, 2.2, 22.5).translate(0, wy, -18)), 0, 0, 0, win, GLASS);
    add(rot(new THREE.BoxGeometry(23.5, 2.5, 23.5).translate(0, 60, -18)), 0, 0, 0, stone);
    add(rot(new THREE.ConeGeometry(16.2, 22, 4).rotateY(Math.PI / 4).translate(0, 71.5, -18)), 0, 0, 0, copper);
  } else if (key === 'space_needle') {
    // Seattle Space Needle: 184 m iconic saucer tower with 3 pinched pairs of white steel legs.
    const white = 0xeceded, steel = 0xc5ccd0, glass = 0x2c566a, gold = 0xcfa457;
    add(new THREE.CylinderGeometry(14, 17, 5, 24), 0, 2.5, 0, white);
    // Central elevator core shaft.
    add(new THREE.CylinderGeometry(4.2, 4.8, 152, 12), 0, 76, 0, white, STEEL);
    // Three curved-feeling pinched leg pairs (lower flare + upper flare meeting at waist y = 110 m).
    const strut = (ax, ay, az, bx, by, bz, r) => {
      const v = new THREE.Vector3(bx - ax, by - ay, bz - az), len = v.length();
      const g = new THREE.CylinderGeometry(r, r * 1.15, len, 6);
      g.applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.normalize())));
      add(g, (ax + bx) / 2, (ay + by) / 2, (az + bz) / 2, white, STEEL);
    };
    for (let k = 0; k < 3; k++) {
      const a = k * Math.PI * 2 / 3;
      for (const da of [-0.14, 0.14]) {
        const bx = Math.cos(a + da) * 18, bz = Math.sin(a + da) * 18;
        const wx = Math.cos(a + da * 0.45) * 6.5, wz = Math.sin(a + da * 0.45) * 6.5;
        const tx = Math.cos(a + da * 0.85) * 14, tz = Math.sin(a + da * 0.85) * 14;
        strut(bx, 0, bz, wx, 110, wz, 1.35);
        strut(wx, 110, wz, tx, 152, tz, 1.05);
      }
    }
    // Iconic multi-tier flying-saucer observation/restaurant deck (152–164 m).
    add(new THREE.CylinderGeometry(21, 14, 5.5, 32), 0, 154, 0, white, STEEL);
    add(new THREE.CylinderGeometry(21.4, 21.4, 4.5, 32), 0, 158.5, 0, glass, GLASS);
    add(new THREE.CylinderGeometry(17.5, 22, 4.2, 32), 0, 162.5, 0, gold, STEEL);
    add(new THREE.CylinderGeometry(10.5, 17, 3.2, 32), 0, 166, 0, white, STEEL);
    // Needle spire reaching 184 m.
    add(new THREE.CylinderGeometry(0.22, 1.3, 18, 8), 0, 175, 0, steel, STEEL);
  } else if (key === 'transamerica') {
    // San Francisco Transamerica Pyramid: 260 m tapered white quartz pyramid with flush glass bands & wings.
    const quartz = 0xeaeae6, glass = 0x264b5f, alu = 0xd6dcdf;
    add(new THREE.BoxGeometry(56, 14, 56), 0, 7, 0, quartz);
    // Main tapered 4-sided pyramid core (dark glass) wrapped in crisp horizontal quartz spandrels & corner ribs.
    const y0 = 14, yTop = 230, rBot = 36.8, rTop = 3.2;
    const wAt = y => (rBot + (rTop - rBot) * (y - y0) / (yTop - y0)) * Math.SQRT2;
    add(new THREE.CylinderGeometry(rTop, rBot, yTop - y0, 4).rotateY(Math.PI / 4), 0, (y0 + yTop) / 2, 0, glass, GLASS);
    for (let y = y0; y <= yTop - 6; y += 9) {
      const rB = (wAt(y) + 0.55) / Math.SQRT2, rT = (wAt(y + 4.4) + 0.55) / Math.SQRT2;
      add(new THREE.CylinderGeometry(rT, rB, 4.4, 4).rotateY(Math.PI / 4), 0, y + 2.2, 0, quartz);
    }
    // Four continuous crisp white quartz corner piers running up the full pyramid slope.
    for (let k = 0; k < 4; k++) {
      const a = Math.PI / 4 + k * Math.PI / 2;
      const p0 = new THREE.Vector3(Math.cos(a) * rBot, y0, Math.sin(a) * rBot);
      const p1 = new THREE.Vector3(Math.cos(a) * rTop, yTop, Math.sin(a) * rTop);
      const v = p1.clone().sub(p0), len = v.length();
      const g = new THREE.CylinderGeometry(0.95, 2.35, len, 4);
      g.applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.normalize())));
      const m = p0.add(p1).multiplyScalar(0.5);
      add(g, m.x, m.y, m.z, quartz);
    }
    // East & west projecting elevator/stair wings (96–215 m).
    for (const sx of [-1, 1]) {
      add(new THREE.BoxGeometry(9.5, 118, 12.5), sx * 19.5, 152, 0, quartz);
      add(new THREE.BoxGeometry(10.0, 112, 2.6), sx * 19.5, 152, 6.2, glass, GLASS);
      add(new THREE.BoxGeometry(10.0, 112, 2.6), sx * 19.5, 152, -6.2, glass, GLASS);
    }
    // Luminous brushed-aluminum crown spire (230–260 m).
    add(new THREE.ConeGeometry(4.5, 30, 4).rotateY(Math.PI / 4), 0, 245, 0, alu, STEEL);
  } else if (key === 'statue_liberty') {
    // Statue of Liberty (Liberty Island, NYC): 11-point Fort Wood star bastion, pedestal & 93 m copper statue.
    const granite = 0xbcb5a6, dark = 0x8f887a, copper = 0x6ea394, gold = 0xe3b848;
    // Star-shaped Fort Wood granite bastion (overlapping rotated 5-point/square tiers).
    add(new THREE.BoxGeometry(44, 7.5, 44), 0, 3.75, 0, granite);
    add(new THREE.BoxGeometry(44, 7.5, 44).rotateY(Math.PI / 4), 0, 3.75, 0, granite);
    add(new THREE.BoxGeometry(34, 3.5, 34), 0, 8.8, 0, dark);
    // Classical tapered granite pedestal (9–47 m).
    add(new THREE.BoxGeometry(20, 12, 20), 0, 15.5, 0, granite);
    add(new THREE.CylinderGeometry(8.8, 10.6, 22, 4).rotateY(Math.PI / 4), 0, 32, 0, granite);
    add(new THREE.BoxGeometry(14.6, 3.2, 14.6), 0, 44.5, 0, dark);
    // Verdigris copper draped figure (46–82 m), spiked crown & raised golden torch reaching 93 m.
    add(new THREE.CylinderGeometry(3.2, 5.2, 22, 12), 0, 57, 0, copper);
    add(new THREE.CylinderGeometry(3.8, 3.2, 10, 12), 0, 72.5, 0, copper);
    add(new THREE.SphereGeometry(2.3, 12, 10), 0, 79.5, 0, copper); // head
    // Raised right arm holding golden flame torch at ~93 m.
    const arm = new THREE.CylinderGeometry(0.65, 1.05, 13, 6).rotateZ(-0.24);
    add(arm, 4.2, 82, 0.8, copper);
    add(new THREE.CylinderGeometry(1.15, 0.7, 2.2, 8), 5.6, 89, 0.8, copper);
    add(new THREE.ConeGeometry(1.1, 3.4, 8), 5.6, 91.6, 0.8, gold, STEEL);
    // Tablet held in left arm.
    add(new THREE.BoxGeometry(1.1, 4.2, 2.8).rotateZ(0.28), -3.8, 72, 1.4, copper);
  } else return false;
  return true;
}
