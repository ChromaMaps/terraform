import * as THREE from 'three';

export const GLASS = { r: 0.18, m: 0.18 };
export const STEEL = { r: 0.34, m: 0.42 };
export const TURF = { r: 0.92, m: 0 };

export function oriented(add, rad) {
  const c = Math.cos(rad), s = Math.sin(rad);
  return (geo, x, y, z, color, mat) => {
    geo.rotateY(rad);
    add(geo, x * c + z * s, y, -x * s + z * c, color, mat);
  };
}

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
  if (typeof document === 'undefined' || !(w > 0 && h > 0)) return null;
  const aspect = w / h;
  const logicalW = aspect > 8 ? Math.min(4096, Math.round(128 * aspect)) : 1024;
  const logicalH = aspect > 8 ? 128 : Math.max(128, Math.round(1024 / aspect));
  const scale = logicalW <= 2048 ? 2 : 1; // High-DPI crisp architectural lettering without squishing wide friezes
  const cw = logicalW * scale;
  const ch = logicalH * scale;
  const cv = document.createElement('canvas');
  cv.width = cw; cv.height = ch;
  const c = cv.getContext('2d');
  if (!c) return null;
  c.scale(scale, scale);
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
    ? curvedSignGeo(w + 0.6, h + 0.45, Math.max(0.1, curveRadius - 0.08))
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

export const clockDialMat = ({
  bg = '#f5eedb',
  rim = '#c89f3f',
  ring = '#262b30',
  num = '#1f252a',
  hand = '#181c20',
  four = 'IV',
  singleHand = false,
  handAngle = -2.35,
  starCenter = false,
  lit = 0.14,
  emissiveColor = 0xfff6dc,
} = {}) => {
  if (typeof document === 'undefined') return new THREE.MeshStandardMaterial({ color: bg || 0xf5eedb, roughness: 0.45 });
  const cv = document.createElement('canvas'); cv.width = cv.height = 512;
  const c = cv.getContext('2d');
  if (!c) return new THREE.MeshStandardMaterial({ color: bg || 0xf5eedb, roughness: 0.45 });
  c.scale(2, 2);
  if (bg) {
    c.fillStyle = bg; c.beginPath(); c.arc(128, 128, 122, 0, Math.PI * 2); c.fill();
  }
  c.strokeStyle = rim; c.lineWidth = 10; c.beginPath(); c.arc(128, 128, 120, 0, Math.PI * 2); c.stroke();
  c.strokeStyle = ring; c.lineWidth = 3; c.beginPath(); c.arc(128, 128, 98, 0, Math.PI * 2); c.stroke();
  c.beginPath(); c.arc(128, 128, 63, 0, Math.PI * 2); c.stroke();
  if (starCenter) {
    c.fillStyle = rim;
    c.beginPath();
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2 - Math.PI / 2;
      const r = i % 2 === 0 ? 34 : 13;
      const px = 128 + Math.cos(a) * r, py = 128 + Math.sin(a) * r;
      if (i === 0) c.moveTo(px, py); else c.lineTo(px, py);
    }
    c.closePath(); c.fill();
  }
  c.fillStyle = num; c.font = '700 22px Georgia, serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
  const rom = ['XII', 'I', 'II', 'III', four, 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
  for (let i = 0; i < 12; i++) {
    const a = -Math.PI / 2 + i * Math.PI / 6;
    c.fillText(rom[i], 128 + Math.cos(a) * 80, 128 + Math.sin(a) * 80);
  }
  c.strokeStyle = hand; c.lineCap = 'round';
  if (singleHand) {
    c.lineWidth = 8;
    c.beginPath();
    c.moveTo(128 - Math.cos(handAngle) * 24, 128 - Math.sin(handAngle) * 24);
    c.lineTo(128 + Math.cos(handAngle) * 76, 128 + Math.sin(handAngle) * 76);
    c.stroke();
  } else {
    c.lineWidth = 9; c.beginPath(); c.moveTo(128, 128); c.lineTo(128 - 34, 128 - 28); c.stroke();
    c.lineWidth = 6; c.beginPath(); c.moveTo(128, 128); c.lineTo(128 + 48, 128 - 38); c.stroke();
  }
  c.fillStyle = rim; c.beginPath(); c.arc(128, 128, 8, 0, Math.PI * 2); c.fill();
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  return new THREE.MeshStandardMaterial({
    map: tex,
    emissive: new THREE.Color(emissiveColor),
    emissiveMap: tex,
    emissiveIntensity: lit,
    roughness: 0.40,
    metalness: 0.14,
    transparent: !bg,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
};

// High-relief Istrian marble sculptural panels on St. Mark's Campanile attic (Venice):
// 'lion' (Winged Lion of Saint Mark on N/S faces) and 'justice' (Venice as Justice on E/W faces).
export const veniceReliefMesh = (w, h, kind = 'lion') => {
  if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 384;
  const c = cv.getContext('2d');
  if (!c) return null;
  // Recessed weathered Venetian brick field framed by carved white Istrian marble molding.
  c.fillStyle = '#a85540'; c.fillRect(0, 0, 512, 384);
  c.strokeStyle = '#efeae0'; c.lineWidth = 20; c.strokeRect(10, 10, 492, 364);
  c.strokeStyle = '#bfb6a5'; c.lineWidth = 4; c.strokeRect(22, 22, 468, 340);
  // Recessed inner stone cornice trim.
  c.strokeStyle = 'rgba(42,20,14,0.28)'; c.lineWidth = 5; c.strokeRect(27, 27, 458, 330);
  // Sculpted high-relief shadow behind carved Istrian marble figures.
  c.shadowColor = 'rgba(32,16,12,0.52)'; c.shadowBlur = 10; c.shadowOffsetX = 4; c.shadowOffsetY = 5;
  c.fillStyle = '#f2ede3';
  c.strokeStyle = '#cfc5b4';
  c.lineWidth = 2.5;
  if (kind === 'lion') {
    // Classical stepped stone plinth ledge.
    c.fillRect(54, 294, 404, 16);
    // Layered feathered baroque wings arcing gracefully behind lion's back.
    for (const [topX, topY, midX, midY] of [[84, 68, 152, 130], [66, 106, 138, 156], [76, 146, 146, 182]]) {
      c.beginPath();
      c.moveTo(222, 184);
      c.quadraticCurveTo(midX, midY - 26, topX, topY);
      c.quadraticCurveTo(midX - 10, midY + 12, 198, 206);
      c.closePath(); c.fill(); c.stroke();
    }
    // Sculpted arched feline tail.
    c.strokeStyle = '#f2ede3'; c.lineWidth = 9; c.lineCap = 'round';
    c.beginPath(); c.moveTo(118, 222); c.bezierCurveTo(64, 212, 68, 148, 102, 146); c.stroke();
    c.strokeStyle = '#cfc5b4'; c.lineWidth = 2.5;
    // Muscular feline body, haunches, curved hind leg & striding forelegs.
    c.beginPath();
    c.moveTo(112, 232); c.quadraticCurveTo(132, 186, 196, 184);
    c.quadraticCurveTo(258, 184, 298, 154); c.quadraticCurveTo(334, 168, 326, 214);
    c.quadraticCurveTo(298, 240, 232, 238); c.quadraticCurveTo(176, 238, 148, 266);
    c.lineTo(138, 294); c.lineTo(112, 294); c.quadraticCurveTo(106, 262, 112, 232);
    c.closePath(); c.fill(); c.stroke();
    // Curved stride legs + paw resting on open Gospel book.
    c.beginPath();
    c.moveTo(164, 236); c.quadraticCurveTo(182, 264, 174, 294); c.lineTo(194, 294);
    c.quadraticCurveTo(202, 260, 188, 232); c.closePath(); c.fill(); c.stroke();
    c.beginPath();
    c.moveTo(266, 222); c.quadraticCurveTo(260, 260, 250, 294); c.lineTo(272, 294);
    c.quadraticCurveTo(286, 258, 290, 220); c.closePath(); c.fill(); c.stroke();
    c.beginPath();
    c.moveTo(308, 198); c.quadraticCurveTo(336, 216, 358, 226); c.lineTo(352, 244);
    c.quadraticCurveTo(322, 236, 296, 216); c.closePath(); c.fill(); c.stroke();
    // Golden halo ring behind carved mane & lion head profile.
    c.save(); c.shadowColor = 'transparent';
    c.strokeStyle = '#e5c158'; c.lineWidth = 6;
    c.beginPath(); c.arc(316, 140, 34, 0, Math.PI * 2); c.stroke();
    c.restore();
    // Carved lion mane tufts & regal head profile facing right.
    c.beginPath();
    c.arc(312, 152, 30, 0, Math.PI * 2); c.fill(); c.stroke();
    c.beginPath();
    c.moveTo(324, 128); c.lineTo(352, 136); c.lineTo(356, 154); c.lineTo(338, 162); c.lineTo(318, 158);
    c.closePath(); c.fill(); c.stroke();
    // Open marble Gospel book with subtle carved Latin rule lines.
    c.fillStyle = '#f8f4eb'; c.fillRect(352, 182, 82, 112);
    c.strokeStyle = '#c8a244'; c.lineWidth = 3.5; c.strokeRect(352, 182, 82, 112);
    c.beginPath(); c.moveTo(393, 182); c.lineTo(393, 294); c.stroke();
    c.save(); c.shadowColor = 'transparent'; c.strokeStyle = '#a89a82'; c.lineWidth = 2;
    for (let ly = 202; ly <= 274; ly += 14) {
      c.beginPath(); c.moveTo(360, ly); c.lineTo(386, ly); c.moveTo(400, ly); c.lineTo(426, ly); c.stroke();
    }
    c.restore();
  } else {
    // Classical Venetian Justice enthroned on sculpted lion plinth with draped robe, raised sword & gilded scales.
    c.fillRect(142, 294, 228, 16);
    c.fillRect(166, 236, 180, 58);
    // Draped classical figure.
    c.beginPath();
    c.moveTo(256, 118); c.quadraticCurveTo(294, 152, 306, 294);
    c.lineTo(206, 294); c.quadraticCurveTo(218, 152, 256, 118);
    c.closePath(); c.fill(); c.stroke();
    // Head & Venetian Doge crown.
    c.beginPath(); c.arc(256, 102, 20, 0, Math.PI * 2); c.fill(); c.stroke();
    c.fillStyle = '#e5c158';
    c.beginPath(); c.moveTo(238, 86); c.lineTo(246, 68); c.lineTo(256, 78); c.lineTo(266, 68); c.lineTo(274, 86); c.closePath(); c.fill();
    // Raised sword (left) & balanced gilded scales (right).
    c.strokeStyle = '#e5c158'; c.lineWidth = 5; c.lineCap = 'round';
    c.beginPath(); c.moveTo(220, 168); c.lineTo(154, 96); c.stroke();
    c.beginPath(); c.moveTo(190, 152); c.lineTo(212, 134); c.stroke();
    c.beginPath(); c.moveTo(292, 168); c.lineTo(356, 146); c.stroke();
    c.beginPath(); c.moveTo(332, 146); c.lineTo(380, 146); c.stroke();
    c.fillStyle = '#e5c158';
    c.beginPath(); c.arc(332, 182, 14, 0, Math.PI); c.fill();
    c.beginPath(); c.arc(380, 182, 14, 0, Math.PI); c.fill();
  }
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const mat = new THREE.MeshStandardMaterial({
    map: tex, roughness: 0.56, metalness: 0.08,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  m.renderOrder = 3;
  return m;
};

// Derek Besant's iconic 1980 trompe-l'oeil Flatiron Mural on Toronto's Gooderham Building west wall.
export const flatironMuralMesh = (w, h) => {
  if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 768;
  const c = cv.getContext('2d');
  if (!c) return null;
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
