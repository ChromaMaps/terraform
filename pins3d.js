// Pins for the points of people's own files: real pins that stand in the model. They keep about the same size on the
// screen at any zoom, drop in one after another when they are placed, and show faintly through what is in front of them.
import * as THREE from 'three';

const TALL = 42;                                                     // pixels from tip to top
const HEAD = .74, R = .26;                                           // of the pin's height: centre and radius of the round head

export function pinGeometry() {
  const pts = [[0, 0]], a0 = -.62;                                   // the head runs down into the point, tangent to the ball
  for (let i = 0; i <= 6; i++) { const t = i / 6, r = Math.cos(a0) * R, y = HEAD + Math.sin(a0) * R; pts.push([.012 + (r - .012) * t ** 1.18, .01 + (y - .01) * t]); }
  for (let i = 1; i <= 14; i++) { const a = a0 + (Math.PI / 2 - a0) * i / 14; pts.push([Math.max(0, Math.cos(a) * R), HEAD + Math.sin(a) * R]); }
  return new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(...p)), 28);
}

export function makePins(scene) {
  const geo = pinGeometry(), body = new THREE.MeshStandardMaterial({ roughness: .38, metalness: 0, toneMapped: false, transparent: true });   // in the same pass as the faint copy, after it
  const ghost = new THREE.MeshBasicMaterial({ transparent: true, opacity: .28, depthFunc: THREE.GreaterDepth, depthWrite: false, toneMapped: false });
  const m = new THREE.Matrix4(), c = new THREE.Color(), v = new THREE.Vector3(), tmp = new THREE.Vector3(), eye = new THREE.Vector3(), look = new THREE.Vector3();
  let front = null, back = null, list = [], born = 0, known = new Set();
  function drop() { for (const o of [front, back]) if (o) { scene.remove(o); o.dispose(); } front = back = null; }
  // pins: { x, z, y (ground, metres), color, key }. Pins that were there before stay put; new ones fall in.
  function set(pins, fall = true) {
    drop(); const next = new Set(), old = known; let n = 0; born = performance.now();
    list = pins; for (const p of pins) { next.add(p.key); p.wait = !fall || old.has(p.key) ? -1e9 : n++; }
    for (const p of pins) if (p.wait >= 0) p.wait *= Math.min(45, 700 / n);
    known = next; if (!pins.length) return;
    front = new THREE.InstancedMesh(geo, body, pins.length); back = new THREE.InstancedMesh(geo, ghost, pins.length); back.instanceMatrix = front.instanceMatrix;
    pins.forEach((p, i) => { c.set(p.color); front.setColorAt(i, c); }); back.instanceColor = front.instanceColor;
    for (const o of [front, back]) { o.frustumCulled = false; scene.add(o); } back.renderOrder = 5; front.renderOrder = 6;
  }
  // Before every picture. Returns true while pins are still falling.
  function place({ cam, ex, lift, height, span, on }) {
    if (!front) return false;
    front.visible = back.visible = on; if (!on) return false;
    const flat = cam.isOrthographicCamera, now = performance.now() - born; let busy = false;
    cam.getWorldDirection(look); eye.copy(cam.position);
    const per = flat ? (cam.top - cam.bottom) / cam.zoom / height : 2 * Math.tan(cam.fov * Math.PI / 360) / height;   // metres a pixel, at one metre away
    list.forEach((p, i) => {
      v.set(p.x, p.y * ex + lift, p.z);
      const away = flat ? 1 : Math.max(1, tmp.subVectors(v, eye).dot(look)), s = Math.min(TALL * per * away, span * .14), t = (now - p.wait) / 1000;
      // A fall, then one small bounce that dies out.
      let up = 0; if (t < 0) up = 1e3; else if (t < .8) { const q = t / .36; up = q < 1 ? 5 * (1 - q * q) : Math.max(0, .5 * Math.sin((t - .36) / .24 * Math.PI)) * (t < .6 ? 1 : 0); }
      if (t < .8) busy = true;
      p.size = s; p.head = v.y + (Math.min(up, 6) + HEAD) * s; p.shown = t >= .2;
      m.makeScale(up > 100 ? 0 : s, up > 100 ? 0 : s, up > 100 ? 0 : s).setPosition(v.x, v.y + Math.min(up, 6) * s, v.z); front.setMatrixAt(i, m);
    });
    front.instanceMatrix.needsUpdate = true;
    return busy;
  }
  return { set, place, forget: () => { known = new Set(); }, get count() { return list.length; } };
}
