// Ambient animated road traffic on paved city streets and highways (1 InstancedMesh draw call).
// Strictly excludes trails/cutlines (lk=5), pipeline RoW (lk=6), service/tracks (lw < 6.5 m), and bridges (lb=1).
import * as THREE from 'three';

const COLOURS = [
  0xd8dde2, 0xb6bec6, 0x7e8891, 0x3f474e, 0x262d33,
  0x325274, 0x8a3a35, 0x4b6355, 0xc2b69e, 0xe8ecf0,
];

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
    const truck = rand() < 0.14;
    cars.push({
      road, dir,
      s: rand() * road.len,
      speed: road.speed * (0.82 + rand() * 0.34),
      lane: Math.max(1.5, road.w * 0.23),
      sx: truck ? 2.4 : 1.9,
      sy: truck ? 2.5 : 1.5,
      sz: truck ? 6.8 : 4.5,
      color: COLOURS[Math.floor(rand() * COLOURS.length)],
    });
  }

  const geo = new THREE.BoxGeometry(1, 1, 1);
  geo.translate(0, 0.5, 0);
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.45, metalness: 0.2 });
  const mesh = new THREE.InstancedMesh(geo, mat, cars.length);
  mesh.castShadow = true;
  mesh.receiveShadow = false;
  mesh.frustumCulled = false;
  const col = new THREE.Color();
  cars.forEach((c, i) => mesh.setColorAt(i, col.setHex(c.color)));
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;

  const dummy = new THREE.Object3D();
  const up = new THREE.Vector3(0, 1, 0), fwd = new THREE.Vector3(), right = new THREE.Vector3(), m4 = new THREE.Matrix4();

  function update(dt, ex) {
    for (let i = 0; i < cars.length; i++) {
      const c = cars[i];
      if (dt > 0) c.s = ((c.s + c.dir * c.speed * dt) % c.road.len + c.road.len) % c.road.len;
      const p = sampleRoad(c.road, c.s);
      const vx = p.tx * c.dir, vz = p.tz * c.dir;
      // Right-hand lane offset: perpendicular to travel direction (right of +v in XZ is (-vz, vx))
      const rx = -vz, rz = vx;
      const x = p.x + rx * c.lane, z = p.z + rz * c.lane;
      const y0 = groundAt(x, z);
      if (!Number.isFinite(y0)) {
        dummy.scale.set(0, 0, 0); dummy.updateMatrix(); mesh.setMatrixAt(i, dummy.matrix); continue;
      }
      const y1 = groundAt(x + vx * 3.5, z + vz * 3.5);
      const dy = Number.isFinite(y1) ? (y1 - y0) * ex : 0;
      fwd.set(vx * 3.5, dy, vz * 3.5).normalize();
      right.crossVectors(up, fwd).normalize();
      const locUp = new THREE.Vector3().crossVectors(fwd, right).normalize();
      m4.makeBasis(right.multiplyScalar(c.sx), locUp.multiplyScalar(c.sy), fwd.multiplyScalar(c.sz));
      m4.setPosition(x, y0 * ex + 0.15, z);
      mesh.setMatrixAt(i, m4);
    }
    mesh.instanceMatrix.needsUpdate = true;
  }

  update(0, 1);
  return {
    mesh, count: cars.length, update,
    dispose() { geo.dispose(); mat.dispose(); },
  };
}
