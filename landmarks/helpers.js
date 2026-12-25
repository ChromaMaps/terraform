import * as THREE from 'three';

export const GLASS = { r: 0.18, m: 0.18 };
export const STEEL = { r: 0.34, m: 0.42 };
export const TURF = { r: 0.92, m: 0 };

// Build a curved cylindrical strip centered at local (0, 0, 0) whose front face points +Z
// and curves smoothly backward along a drum of radius R so stadium/tower signs sit flush.
function curvedSignGeo(w, h, R, segs = 20) {
  const arc = w / R, pos = [], norm = [], uv = [], idx = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs, a = (t - 0.5) * arc;
    const x = Math.sin(a) * R, z = Math.cos(a) * R - R;
    const nx = Math.sin(a), nz = Math.cos(a);
    pos.push(x, -h / 2, z, x, h / 2, z);
    norm.push(nx, 0, nz, nx, 0, nz);
    uv.push(t, 0, t, 1);
  }
  for (let i = 0; i < segs; i++) {
    const b = i * 2;
    idx.push(b, b + 2, b + 1, b + 2, b + 3, b + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

// Crisp architectural vector emblems drawn onto high-DPI signage canvases.
function drawEmblem(c, emblem, color, cx, cy, sz) {
  c.save();
  c.translate(cx, cy);
  if (emblem === 'red-ring') {
    c.strokeStyle = color; c.lineCap = 'round';
    c.lineWidth = sz * 0.22;
    c.beginPath(); c.arc(-sz * 0.06, 0, sz * 0.52, -0.55, 2.55); c.stroke();
    c.beginPath(); c.arc(sz * 0.06, 0, sz * 0.52, 2.6, 5.75); c.stroke();
    c.lineWidth = sz * 0.13;
    c.beginPath(); c.arc(0, 0, sz * 0.30, -0.9, 1.9); c.stroke();
    c.beginPath(); c.arc(0, 0, sz * 0.30, 2.25, 5.1); c.stroke();
  } else if (emblem === 'scotia-s') {
    c.strokeStyle = color; c.lineWidth = sz * 0.14; c.lineCap = 'round';
    c.beginPath(); c.arc(0, 0, sz * 0.44, 0, Math.PI * 2); c.stroke();
    c.fillStyle = color;
    c.font = `900 ${Math.round(sz * 0.92)}px Georgia, serif`;
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText('S', 0, sz * 0.05);
  } else if (emblem === 'bmo') {
    c.fillStyle = '#e02424';
    c.beginPath(); c.arc(0, 0, sz * 0.56, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#ffffff';
    c.font = `900 ${Math.round(sz * 0.72)}px "Inter Tight","Segoe UI",sans-serif`;
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText('M', 0, sz * 0.03);
    c.fillRect(-sz * 0.34, sz * 0.32, sz * 0.68, sz * 0.09);
  } else if (emblem === 'usbank') {
    c.fillStyle = '#d42027';
    c.beginPath();
    c.moveTo(-sz * 0.45, -sz * 0.48); c.lineTo(sz * 0.45, -sz * 0.48);
    c.lineTo(sz * 0.45, sz * 0.10); c.quadraticCurveTo(0, sz * 0.62, 0, sz * 0.62);
    c.quadraticCurveTo(0, sz * 0.62, -sz * 0.45, sz * 0.10);
    c.closePath(); c.fill();
    c.strokeStyle = '#ffffff'; c.lineWidth = sz * 0.10;
    c.strokeRect(-sz * 0.24, -sz * 0.26, sz * 0.48, sz * 0.40);
  } else if (emblem === 'stantec') {
    c.strokeStyle = color; c.lineWidth = sz * 0.14; c.lineCap = 'round'; c.lineJoin = 'round';
    c.beginPath();
    c.moveTo(-sz * 0.38, -sz * 0.36); c.lineTo(sz * 0.36, -sz * 0.36);
    c.moveTo(-sz * 0.36, 0); c.lineTo(sz * 0.36, 0);
    c.moveTo(-sz * 0.36, sz * 0.36); c.lineTo(sz * 0.38, sz * 0.36);
    c.stroke();
  } else if (emblem === 'epcor') {
    c.strokeStyle = '#3aa0df'; c.lineWidth = sz * 0.15; c.lineCap = 'round';
    for (const dy of [-0.26, 0, 0.26]) {
      c.beginPath();
      c.moveTo(-sz * 0.45, sz * dy);
      c.quadraticCurveTo(-sz * 0.15, sz * (dy - 0.18), 0, sz * dy);
      c.quadraticCurveTo(sz * 0.15, sz * (dy + 0.18), sz * 0.45, sz * dy);
      c.stroke();
    }
  }
  c.restore();
}

// Lit architectural sign mesh (MeshStandardMaterial with subtle self-illumination + polygonOffset).
// Supports curved cylindrical mounting (`curveRadius`) and slim 3D metallic fascia backing (`backing`).
// Returns null cleanly in headless Node.js test environments where `document` is undefined.
export const signMesh = (text, w, h, {
  color = '#ffffff', bg = null, border = null,
  font = '800 76px "Inter Tight","Segoe UI",system-ui,sans-serif',
  emblem = null, emblemSide = 'left', sub = null, side = THREE.FrontSide,
  curveRadius = 0, backing = null, depth = 0.28, lit = 0.16,
  letterSpacing = 0,
} = {}) => {
  if (typeof document === 'undefined') return null;
  const scale = 2; // High-DPI crisp architectural lettering (2048 px wide)
  const cw = 1024 * scale;
  const ch = Math.max(128, Math.round(1024 * h / w)) * scale;
  const cv = document.createElement('canvas');
  cv.width = cw; cv.height = ch;
  const c = cv.getContext('2d');
  c.scale(scale, scale);
  const logicalW = 1024, logicalH = ch / scale;
  if (bg) {
    c.fillStyle = bg; c.fillRect(0, 0, logicalW, logicalH);
    if (border) { c.strokeStyle = border; c.lineWidth = 8; c.strokeRect(4, 4, logicalW - 8, logicalH - 8); }
  } else {
    // Crisp architectural drop-shadow depth behind individual channel letters mounted on glass or stone.
    c.shadowColor = 'rgba(10,16,22,0.55)'; c.shadowBlur = 8; c.shadowOffsetY = 3;
  }
  c.font = font;
  if (letterSpacing && 'letterSpacing' in c) c.letterSpacing = `${letterSpacing}px`;
  c.textBaseline = 'middle';
  const cy = sub ? logicalH * 0.39 : logicalH * 0.52;
  const embSz = Math.min(logicalH * 0.72, 128);
  let textW = c.measureText(text).width;
  // Auto-scale font cleanly if long inscriptions exceed the logical canvas width so first/last letters never clip.
  const maxTextW = emblem ? (logicalW - embSz * 1.32 - 48) : (logicalW - 48);
  if (textW > maxTextW) {
    const ratio = maxTextW / textW;
    c.font = font.replace(/(\d+(?:\.\d+)?)px/, (_, px) => `${Math.max(18, Math.floor(+px * ratio))}px`);
    if (letterSpacing && 'letterSpacing' in c) c.letterSpacing = `${(letterSpacing * ratio).toFixed(1)}px`;
    textW = c.measureText(text).width;
  }
  if (emblem) {
    const gap = embSz * 0.28;
    const totalW = embSz + gap + textW;
    const x0 = Math.max(20, (logicalW - totalW) / 2);
    if (emblemSide === 'right') {
      c.fillStyle = color; c.textAlign = 'left';
      c.fillText(text, x0, cy);
      drawEmblem(c, emblem, color, x0 + textW + gap + embSz * 0.5, cy, embSz);
      if (sub) {
        c.font = '700 42px "Inter Tight","Segoe UI",system-ui,sans-serif';
        c.globalAlpha = 0.92;
        c.fillText(sub, x0, logicalH * 0.75);
      }
    } else {
      drawEmblem(c, emblem, color, x0 + embSz * 0.5, cy, embSz);
      c.fillStyle = color; c.textAlign = 'left';
      c.fillText(text, x0 + embSz + gap, cy);
      if (sub) {
        c.font = '700 42px "Inter Tight","Segoe UI",system-ui,sans-serif';
        c.globalAlpha = 0.92;
        c.fillText(sub, x0 + embSz + gap, logicalH * 0.75);
      }
    }
  } else {
    c.fillStyle = color; c.textAlign = 'center';
    c.fillText(text, logicalW / 2, cy);
    if (sub) {
      c.font = '700 42px "Inter Tight","Segoe UI",system-ui,sans-serif';
      c.globalAlpha = 0.92;
      c.fillText(sub, logicalW / 2, logicalH * 0.75);
    }
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const mat = new THREE.MeshStandardMaterial({
    map: tex,
    emissive: new THREE.Color(0xffffff),
    emissiveMap: tex,
    emissiveIntensity: lit,
    roughness: 0.36,
    metalness: 0.14,
    transparent: !bg,
    alphaTest: bg ? 0 : 0.12,
    side,
    depthWrite: !!bg,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const faceGeo = curveRadius > 0 ? curvedSignGeo(w, h, curveRadius) : new THREE.PlaneGeometry(w, h);
  const face = new THREE.Mesh(faceGeo, mat);
  face.renderOrder = 3;
  if (!backing) return face;

  // Optional slim extruded metallic fascia cabinet so parapet signs have real physical depth and shadows.
  const grp = new THREE.Group();
  const backGeo = curveRadius > 0
    ? curvedSignGeo(w + 0.6, h + 0.45, curveRadius - 0.08)
    : new THREE.BoxGeometry(w + 0.6, h + 0.45, depth);
  const backMat = new THREE.MeshStandardMaterial({ color: backing, roughness: 0.42, metalness: 0.38 });
  const back = new THREE.Mesh(backGeo, backMat);
  back.castShadow = back.receiveShadow = true;
  if (curveRadius > 0) {
    back.position.z = -0.08;
    face.position.z = 0.02;
  } else {
    back.position.z = -depth / 2;
    face.position.z = 0.04;
  }
  grp.add(back, face);
  return grp;
};

export const clockDialMat = () => {
  if (typeof document === 'undefined') return new THREE.MeshStandardMaterial({ color: 0xf5eedb, roughness: 0.45 });
  const cv = document.createElement('canvas'); cv.width = cv.height = 256;
  const c = cv.getContext('2d');
  c.fillStyle = '#f5eedb'; c.beginPath(); c.arc(128, 128, 122, 0, Math.PI * 2); c.fill();
  c.strokeStyle = '#c89f3f'; c.lineWidth = 10; c.stroke();
  c.strokeStyle = '#262b30'; c.lineWidth = 3; c.beginPath(); c.arc(128, 128, 96, 0, Math.PI * 2); c.stroke();
  c.fillStyle = '#1f252a'; c.font = '700 22px Georgia, serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
  const rom = ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
  for (let i = 0; i < 12; i++) {
    const a = -Math.PI / 2 + i * Math.PI / 6;
    c.fillText(rom[i], 128 + Math.cos(a) * 80, 128 + Math.sin(a) * 80);
  }
  c.strokeStyle = '#181c20'; c.lineCap = 'round';
  c.lineWidth = 9; c.beginPath(); c.moveTo(128, 128); c.lineTo(128 - 34, 128 - 28); c.stroke();
  c.lineWidth = 6; c.beginPath(); c.moveTo(128, 128); c.lineTo(128 + 48, 128 - 38); c.stroke();
  c.fillStyle = '#c89f3f'; c.beginPath(); c.arc(128, 128, 8, 0, Math.PI * 2); c.fill();
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  return new THREE.MeshStandardMaterial({
    map: tex,
    emissive: new THREE.Color(0xfff6dc),
    emissiveMap: tex,
    emissiveIntensity: 0.14,
    roughness: 0.42,
    metalness: 0.08,
    side: THREE.DoubleSide,
  });
};

// Derek Besant's iconic 1980 trompe-l'oeil Flatiron Mural on Toronto's Gooderham Building west wall.
export const flatironMuralMesh = (w, h) => {
  if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 768;
  const c = cv.getContext('2d');
  // Underlying warm red brick perimeter showing around pinned edges.
  c.fillStyle = '#9c4532'; c.fillRect(0, 0, 1024, 768);
  // Cast drop shadow behind the billowing trompe-l'oeil painted canvas sheet.
  c.fillStyle = 'rgba(20,16,14,0.48)';
  c.beginPath();
  c.moveTo(64, 52); c.quadraticCurveTo(512, 86, 972, 48);
  c.quadraticCurveTo(936, 400, 964, 728);
  c.quadraticCurveTo(512, 686, 72, 726);
  c.quadraticCurveTo(106, 390, 64, 52);
  c.fill();
  // Painted Perkins Building trompe-l'oeil facade canvas (warm sandstone arches & shadowed windows).
  c.save();
  c.beginPath();
  c.moveTo(48, 38); c.quadraticCurveTo(512, 70, 962, 34);
  c.quadraticCurveTo(924, 384, 952, 708);
  c.quadraticCurveTo(512, 668, 56, 710);
  c.quadraticCurveTo(92, 378, 48, 38);
  c.closePath();
  c.clip();
  const grad = c.createLinearGradient(0, 0, 1024, 768);
  grad.addColorStop(0, '#ddd3be'); grad.addColorStop(0.5, '#cbbca2'); grad.addColorStop(1, '#b8a68b');
  c.fillStyle = grad; c.fillRect(0, 0, 1024, 768);
  // Classical arched window grid of the trompe-l'oeil Perkins Building.
  for (let row = 0; row < 4; row++) {
    const ry = 108 + row * 148;
    c.fillStyle = '#a39278'; c.fillRect(60, ry + 114, 904, 14);
    for (let col = 0; col < 5; col++) {
      const rx = 128 + col * 172;
      c.fillStyle = '#2d3740';
      c.beginPath();
      c.arc(rx + 42, ry + 36, 38, Math.PI, 0);
      c.lineTo(rx + 80, ry + 106); c.lineTo(rx + 4, ry + 106);
      c.closePath(); c.fill();
      c.strokeStyle = '#efe7d6'; c.lineWidth = 4; c.stroke();
    }
  }
  c.restore();
  // Crisp metallic corner pins holding the illusion canvas onto the brick wall.
  for (const [px, py] of [[56, 46], [954, 42], [66, 700], [944, 698]]) {
    c.fillStyle = '#383d42'; c.beginPath(); c.arc(px, py, 10, 0, Math.PI * 2); c.fill();
  }
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const mat = new THREE.MeshStandardMaterial({
    map: tex, roughness: 0.72, metalness: 0.04,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  m.renderOrder = 3;
  return m;
};
