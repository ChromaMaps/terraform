// Ambient animated road traffic on paved city streets and highways (2 InstancedMesh draw calls:
// painted vehicle bodies + shared dark glass/tires/headlights/taillights).
// Strictly excludes trails/cutlines (lk=5), pipeline RoW (lk=6), service/tracks (lw < 6.5 m), and bridges (lb=1).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const COLOURS = [
  0xe4e8ec, 0xc4cbd2, 0x869099, 0x454d55, 0x2a3138,
  0x2e5278, 0x923632, 0x436352, 0xc7ba9f, 0x5c6873,
];

function boxPart(w, h, l, x, y, z, rgb = null) {
  const g = new THREE.BoxGeometry(w, h, l).toNonIndexed();
  g.translate(x, y, z);
  if (rgb) {
    const n = g.attributes.position.count, col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { col[3 * i] = rgb[0]; col[3 * i + 1] = rgb[1]; col[3 * i + 2] = rgb[2]; }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  }
  return g;
}

// Sculpted sedan/SUV geometry in unit-normalized coordinates (width ~1, height ~1, length ~1, +Z forward, Y>=0).
function buildCarGeometries() {
  // Painted body: lower chassis + roof cap + hood/trunk profile
  const bodyParts = [
    boxPart(0.96, 0.36, 0.96, 0, 0.34, 0),            // lower body
    boxPart(0.92, 0.08, 0.30, 0, 0.54, 0.31),         // sloped hood
    boxPart(0.92, 0.08, 0.22, 0, 0.54, -0.35),        // rear deck
    boxPart(0.84, 0.10, 0.44, 0, 0.91, -0.04),        // roof panel
  ];
  const body = mergeGeometries(bodyParts, false);
  for (const p of bodyParts) p.dispose();

  // Trim: dark tinted greenhouse, 4 black wheels, warm headlights, red taillights
  const glass = [0.11, 0.15, 0.19], tire = [0.09, 0.09, 0.10], head = [1.0, 0.96, 0.84], tail = [0.88, 0.15, 0.12];
  const trimParts = [
    boxPart(0.82, 0.34, 0.50, 0, 0.69, -0.04, glass), // cabin glass
    boxPart(0.18, 0.28, 0.18, -0.45, 0.14,  0.29, tire),
    boxPart(0.18, 0.28, 0.18,  0.45, 0.14,  0.29, tire),
    boxPart(0.18, 0.28, 0.18, -0.45, 0.14, -0.29, tire),
    boxPart(0.18, 0.28, 0.18,  0.45, 0.14, -0.29, tire),
    boxPart(0.20, 0.10, 0.04, -0.32, 0.38,  0.48, head),
    boxPart(0.20, 0.10, 0.04,  0.32, 0.38,  0.48, head),
    boxPart(0.22, 0.10, 0.04, -0.32, 0.38, -0.48, tail),
    boxPart(0.22, 0.10, 0.04,  0.32, 0.38, -0.48, tail),
  ];
  const trim = mergeGeometries(trimParts, false);
  for (const p of trimParts) p.dispose();

  return { body, trim };
}

export function extractTrafficRoads(L, { urban = true, minLen = 50 } = {}) {
  if (!L?.lk?.length) return [];
  const minW = urban ? 6.5 : 8;
  const roads = [];
  for (let i = 0; i < L.lk.length; i++) {
    if (L.lk[i] !== 1 || L.lb?.[i]) continue;
    const w = L.lw[i];
    if (!(w >= minW)) continue;
    const s0 = L.ls[i], s1 = L.ls[i + 1];
    if (s1 - s0 < 2) continue;
    const pts = [], cum = [0];
    let len = 0;
    for (let q = s0; q < s1; q++) {
      const x = L.lp[2 * q], z = L.lp[2 * q + 1];
      if (pts.length) {
        const prev = pts[pts.length - 1];
        const d = Math.hypot(x - prev[0], z - prev[1]);
        if (d < 0.2) continue;
        len += d;
        cum.push(len);
      }
      pts.push([x, z]);
    }
    if (len < minLen || pts.length < 2) continue;
    const speed = w >= 14 ? 22 : w >= 10 ? 15 : w >= 8 ? 11.5 : 8.5;
    roads.push({ pts, cum, len, w, speed, weight: len * (w >= 10 ? 1.6 : w >= 8 ? 1.2 : 0.7) });
  }
  return roads;
}

function sampleRoad(road, s) {
  const { pts, cum, len } = road;
  const d = Math.max(0, Math.min(len, s));
  let lo = 0, hi = cum.length - 2;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (cum[mid + 1] < d) lo = mid + 1; else hi = mid;
  }
  const a = pts[lo], b = pts[lo + 1];
  const seg = cum[lo + 1] - cum[lo] || 1;
  const t = (d - cum[lo]) / seg;
  const dx = b[0] - a[0], dz = b[1] - a[1], inv = 1 / (Math.hypot(dx, dz) || 1);
  return { x: a[0] + dx * t, z: a[1] + dz * t, tx: dx * inv, tz: dz * inv };
}

export function createTraffic(L, groundAt, { urban = true, maxCars = 260 } = {}) {
  const roads = extractTrafficRoads(L, { urban });
  if (!roads.length) return null;
  const totalW = roads.reduce((a, r) => a + r.weight, 0);
  const target = Math.min(maxCars, Math.max(12, Math.round(totalW / 140)));

  const cars = [];
  let seed = 1337;
  const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };

  for (let i = 0; i < target; i++) {
    let pick = rand() * totalW, road = roads[roads.length - 1];
    for (const r of roads) { pick -= r.weight; if (pick <= 0) { road = r; break; } }
    const dir = rand() < 0.5 ? 1 : -1;
    const roll = rand();
    const kind = roll < 0.14 ? 'truck' : roll < 0.45 ? 'suv' : 'sedan';
    cars.push({
      road, dir,
      s: rand() * road.len,
      speed: road.speed * (0.82 + rand() * 0.34),
      lane: Math.max(1.5, road.w * 0.23),
      sx: kind === 'truck' ? 2.35 : kind === 'suv' ? 2.05 : 1.85,
      sy: kind === 'truck' ? 2.65 : kind === 'suv' ? 1.85 : 1.48,
      sz: kind === 'truck' ? 6.6  : kind === 'suv' ? 4.9  : 4.5,
      color: COLOURS[Math.floor(rand() * COLOURS.length)],
    });
  }

  const { body, trim } = buildCarGeometries();
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.38, metalness: 0.28 });
  const trimMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.15 });
  const bodyMesh = new THREE.InstancedMesh(body, bodyMat, cars.length);
  const trimMesh = new THREE.InstancedMesh(trim, trimMat, cars.length);
  bodyMesh.castShadow = false;
  bodyMesh.receiveShadow = trimMesh.receiveShadow = false;
  bodyMesh.frustumCulled = trimMesh.frustumCulled = false;

  const col = new THREE.Color();
  cars.forEach((c, i) => bodyMesh.setColorAt(i, col.setHex(c.color)));
  if (bodyMesh.instanceColor) bodyMesh.instanceColor.needsUpdate = true;

  const group = new THREE.Group();
  group.add(bodyMesh, trimMesh);

  const dummy = new THREE.Object3D();
  const up = new THREE.Vector3(0, 1, 0), fwd = new THREE.Vector3(), right = new THREE.Vector3(), locUp = new THREE.Vector3(), m4 = new THREE.Matrix4();

  function update(dt, ex) {
    for (let i = 0; i < cars.length; i++) {
      const c = cars[i];
      if (dt > 0) c.s = ((c.s + c.dir * c.speed * dt) % c.road.len + c.road.len) % c.road.len;
      const p = sampleRoad(c.road, c.s);
      const vx = p.tx * c.dir, vz = p.tz * c.dir;
      const rx = -vz, rz = vx;
      const x = p.x + rx * c.lane, z = p.z + rz * c.lane;
      const y0 = groundAt(x, z);
      if (!Number.isFinite(y0)) {
        dummy.scale.set(0, 0, 0); dummy.updateMatrix();
        bodyMesh.setMatrixAt(i, dummy.matrix);
        trimMesh.setMatrixAt(i, dummy.matrix);
        continue;
      }
      const y1 = groundAt(x + vx * 3.5, z + vz * 3.5);
      const dy = Number.isFinite(y1) ? (y1 - y0) * ex : 0;
      fwd.set(vx * 3.5, dy, vz * 3.5).normalize();
      right.crossVectors(up, fwd).normalize();
      locUp.crossVectors(fwd, right).normalize();
      m4.makeBasis(right.multiplyScalar(c.sx), locUp.multiplyScalar(c.sy), fwd.multiplyScalar(c.sz));
      m4.setPosition(x, y0 * ex + 0.08, z);
      bodyMesh.setMatrixAt(i, m4);
      trimMesh.setMatrixAt(i, m4);
    }
    bodyMesh.instanceMatrix.needsUpdate = true;
    trimMesh.instanceMatrix.needsUpdate = true;
  }

  update(0, 1);
  return {
    mesh: group, count: cars.length, update,
    dispose() { body.dispose(); trim.dispose(); bodyMat.dispose(); trimMat.dispose(); },
  };
}
