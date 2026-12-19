import * as THREE from 'three';

export const GLASS = { r: 0.18, m: 0.18 };
export const STEEL = { r: 0.34, m: 0.42 };
export const TURF = { r: 0.92, m: 0 };

export const signMesh = (text, w, h, { color = '#ffffff', bg = null, border = null, font = '800 76px "Inter Tight","Segoe UI",system-ui,sans-serif', emblem = null, sub = null, side = THREE.DoubleSide } = {}) => {
    const cv = document.createElement('canvas');
    cv.width = 1024; cv.height = Math.max(128, Math.round(1024 * h / w));
    const c = cv.getContext('2d');
    if (bg) {
      c.fillStyle = bg; c.fillRect(0, 0, cv.width, cv.height);
      if (border) { c.strokeStyle = border; c.lineWidth = 10; c.strokeRect(5, 5, cv.width - 10, cv.height - 10); }
    } else {
      c.shadowColor = 'rgba(0,0,0,0.45)'; c.shadowBlur = 10; c.shadowOffsetY = 3;
    }
    c.textAlign = emblem ? 'left' : 'center';
    c.textBaseline = 'middle';
    const cy = sub ? cv.height * 0.40 : cv.height * 0.52;
    if (emblem === 'red-ring') {
      c.strokeStyle = color; c.lineWidth = 16; c.lineCap = 'round';
      c.beginPath(); c.arc(92, cy, 40, -0.5, 2.5); c.stroke();
      c.beginPath(); c.arc(100, cy, 40, 2.6, 5.7); c.stroke();
    }
    c.fillStyle = color; c.font = font;
    c.fillText(text, emblem ? 168 : cv.width / 2, cy);
    if (sub) {
      c.font = '700 44px "Inter Tight","Segoe UI",system-ui,sans-serif';
      c.globalAlpha = 0.92;
      c.fillText(sub, emblem ? 168 : cv.width / 2, cv.height * 0.74);
    }
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({
      map: tex, transparent: !bg, alphaTest: bg ? 0 : 0.08, side, depthWrite: !!bg
    }));
    m.renderOrder = 3;
    return m;
  };
export const clockDialMat = () => {
    const cv = document.createElement('canvas'); cv.width = cv.height = 256;
    const c = cv.getContext('2d');
    c.fillStyle = '#f5eedb'; c.beginPath(); c.arc(128, 128, 122, 0, Math.PI * 2); c.fill();
    c.strokeStyle = '#c89f3f'; c.lineWidth = 10; c.stroke();
    c.strokeStyle = '#262b30'; c.lineWidth = 3; c.beginPath(); c.arc(128, 128, 96, 0, Math.PI * 2); c.stroke();
    c.fillStyle = '#1f252a'; c.font = '700 22px Georgia, serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    const rom = ['XII','I','II','III','IV','V','VI','VII','VIII','IX','X','XI'];
    for (let i = 0; i < 12; i++) {
      const a = -Math.PI / 2 + i * Math.PI / 6;
      c.fillText(rom[i], 128 + Math.cos(a) * 80, 128 + Math.sin(a) * 80);
    }
    c.strokeStyle = '#181c20'; c.lineCap = 'round';
    c.lineWidth = 9; c.beginPath(); c.moveTo(128, 128); c.lineTo(128 - 34, 128 - 28); c.stroke();
    c.lineWidth = 6; c.beginPath(); c.moveTo(128, 128); c.lineTo(128 + 48, 128 - 38); c.stroke();
    c.fillStyle = '#c89f3f'; c.beginPath(); c.arc(128, 128, 8, 0, Math.PI * 2); c.fill();
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    return new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide });
  };
  const extraSigns = [];
