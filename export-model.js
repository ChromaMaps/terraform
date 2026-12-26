// Lazy-loaded 3D model exporters (STL for 3D printing, GLB for Blender and 3D viewers).
import * as THREE from 'three';

function floatGeometry(src) {
  const g = new THREE.BufferGeometry();
  const pos = src.attributes.position;
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos.array), 3));
  if (src.attributes.normal) {
    const n = src.attributes.normal;
    if (n.array instanceof Float32Array) {
      g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n.array), 3));
    } else {
      const out = new Float32Array(n.count * 3);
      for (let i = 0; i < n.count; i++) { out[3 * i] = n.getX(i); out[3 * i + 1] = n.getY(i); out[3 * i + 2] = n.getZ(i); }
      g.setAttribute('normal', new THREE.BufferAttribute(out, 3));
    }
  }
  for (const attr of ['uv', 'uv1']) {
    if (src.attributes[attr]) {
      const u = src.attributes[attr];
      if (u.array instanceof Float32Array) {
        g.setAttribute(attr, new THREE.BufferAttribute(new Float32Array(u.array), 2));
      } else {
        const out = new Float32Array(u.count * 2);
        for (let i = 0; i < u.count; i++) { out[2 * i] = u.getX(i); out[2 * i + 1] = u.getY(i); }
        g.setAttribute(attr, new THREE.BufferAttribute(out, 2));
      }
    }
  }
  if (src.attributes.color) {
    const c = src.attributes.color;
    const out = new Float32Array(c.count * 3);
    for (let i = 0; i < c.count; i++) { out[3 * i] = c.getX(i); out[3 * i + 1] = c.getY(i); out[3 * i + 2] = c.getZ(i); }
    g.setAttribute('color', new THREE.BufferAttribute(out, 3));
  }
  if (src.index) {
    const a = src.index.array;
    g.setIndex(new THREE.BufferAttribute(a instanceof Uint32Array ? new Uint32Array(a) : new Uint16Array(a), 1));
  }
  return g;
}

function collectExportGroup(M, ex, { withTextures = false, includeTrees = false } = {}) {
  const root = new THREE.Group();
  root.name = 'TerraformSite';
  const tempGeos = [], tempMats = [];
  const trackGeo = g => (tempGeos.push(g), g);
  const trackMat = m => (tempMats.push(m), m);

  const terrain = new THREE.Group();
  terrain.name = 'Terrain';
  terrain.scale.y = ex;

  // Terrain surface + solid plinth (walls + bottom).
  const tGeo = trackGeo(floatGeometry(M.mesh.geometry));
  let tMat;
  if (withTextures) {
    const surface = M.mesh.material?.userData?.surface;
    const map = M.mesh.material?.map
      || (surface?.usePhoto?.value ? surface.aerial?.value : null)
      || surface?.cover?.value
      || null;
    tMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, map, roughness: 0.9, metalness: 0 }));
  } else {
    tMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xcccccc, roughness: 0.9 }));
  }
  terrain.add(new THREE.Mesh(tGeo, tMat));

  const plinthMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x3b4046, roughness: 0.95 }));
  if (M.walls) terrain.add(new THREE.Mesh(trackGeo(floatGeometry(M.walls.geometry)), plinthMat));
  if (M.bottom) {
    const bm = new THREE.Mesh(trackGeo(floatGeometry(M.bottom.geometry)), plinthMat);
    bm.position.copy(M.bottom.position);
    terrain.add(bm);
  }
  for (const br of M.bridges || []) {
    if (!br?.visible || !br.geometry) continue;
    const m = new THREE.Mesh(trackGeo(floatGeometry(br.geometry)), trackMat(new THREE.MeshStandardMaterial({ color: 0xbec4c9, roughness: 0.8 })));
    terrain.add(m);
  }
  root.add(terrain);

  // Buildings, landmarks, structures (world-space, already scaled to current ex).
  const addMeshClone = (obj, parent) => {
    if (!obj || !obj.visible) return;
    obj.updateWorldMatrix(true, false);
    if (obj.isMesh && !obj.isInstancedMesh && obj.geometry?.attributes?.position) {
      const g = trackGeo(floatGeometry(obj.geometry));
      const srcM = Array.isArray(obj.material) ? obj.material[0] : obj.material;
      const color = srcM?.color ? srcM.color.clone() : new THREE.Color(0xd2cfc8);
      const mat = trackMat(new THREE.MeshStandardMaterial({
        color,
        roughness: srcM?.roughness ?? 0.72,
        metalness: srcM?.metalness ?? 0,
        vertexColors: !!g.attributes.color && withTextures,
        side: THREE.DoubleSide,
      }));
      const m = new THREE.Mesh(g, mat);
      m.applyMatrix4(obj.matrixWorld);
      parent.add(m);
      return;
    }
    for (const ch of obj.children || []) addMeshClone(ch, parent);
  };

  const bldGroup = new THREE.Group();
  bldGroup.name = 'Buildings';
  if (M.bld?.visible) addMeshClone(M.bld, bldGroup);
  if (M.tanks?.visible) addMeshClone(M.tanks, bldGroup);
  for (const s of M.structs || []) addMeshClone(s, bldGroup);
  for (const d of M.details || []) addMeshClone(d, bldGroup);
  if (bldGroup.children.length) root.add(bldGroup);

  if (includeTrees && M.treeSets?.length) {
    const total = M.treeSets.reduce((sum, st) => sum + (st.inst?.visible ? st.inst.count : 0), 0);
    if (total > 0 && total <= 2500) {
      const treeGroup = new THREE.Group();
      treeGroup.name = 'Trees';
      const mat4 = new THREE.Matrix4(), v = new THREE.Vector3(), n = new THREE.Vector3(), nMat = new THREE.Matrix3();
      for (const st of M.treeSets) {
        const inst = st.inst;
        if (!inst?.visible || !inst.count) continue;
        const src = inst.geometry, sPos = src.attributes.position, sNor = src.attributes.normal;
        const idx = src.index ? src.index.array : null;
        const vCount = sPos.count, iCount = idx ? idx.length : vCount;
        const posOut = new Float32Array(inst.count * vCount * 3);
        const norOut = sNor ? new Float32Array(inst.count * vCount * 3) : null;
        const idxOut = idx ? new Uint32Array(inst.count * iCount) : null;
        for (let k = 0; k < inst.count; k++) {
          inst.getMatrixAt(k, mat4);
          nMat.getNormalMatrix(mat4);
          const vOff = k * vCount;
          for (let j = 0; j < vCount; j++) {
            v.fromBufferAttribute(sPos, j).applyMatrix4(mat4);
            posOut[(vOff + j) * 3] = v.x; posOut[(vOff + j) * 3 + 1] = v.y; posOut[(vOff + j) * 3 + 2] = v.z;
            if (norOut) {
              n.fromBufferAttribute(sNor, j).applyMatrix3(nMat).normalize();
              norOut[(vOff + j) * 3] = n.x; norOut[(vOff + j) * 3 + 1] = n.y; norOut[(vOff + j) * 3 + 2] = n.z;
            }
          }
          if (idxOut) for (let j = 0; j < iCount; j++) idxOut[k * iCount + j] = idx[j] + vOff;
        }
        const g = trackGeo(new THREE.BufferGeometry());
        g.setAttribute('position', new THREE.BufferAttribute(posOut, 3));
        if (norOut) g.setAttribute('normal', new THREE.BufferAttribute(norOut, 3));
        if (idxOut) g.setIndex(new THREE.BufferAttribute(idxOut, 1));
        const col = inst.material?.color ? inst.material.color.clone() : new THREE.Color(0x4b7444);
        const m = new THREE.Mesh(g, trackMat(new THREE.MeshStandardMaterial({ color: col, roughness: 0.9 })));
        treeGroup.add(m);
      }
      if (treeGroup.children.length) root.add(treeGroup);
    }
  }

  return {
    root,
    dispose() {
      tempGeos.forEach(g => g.dispose());
      tempMats.forEach(m => m.dispose());
    },
  };
}

// Binary STL scaled to 150 mm max footprint width, Z-up, plinth bottom at Z = 0 (3D-printer ready).
export async function exportSTL(M, ex, maxMm = 150) {
  const { STLExporter } = await import('three/addons/exporters/STLExporter.js');
  const built = collectExportGroup(M, ex, { withTextures: false, includeTrees: false });
  try {
    const wrap = new THREE.Group();
    const span = Math.max(M.m.width, M.m.depth) || 1;
    const scale = maxMm / span;
    built.root.rotation.x = Math.PI / 2; // Y-up -> Z-up for slicers
    built.root.scale.setScalar(scale);
    built.root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(built.root);
    if (Number.isFinite(box.min.z)) built.root.position.z = -box.min.z;
    wrap.add(built.root);
    wrap.updateMatrixWorld(true);
    const buf = new STLExporter().parse(wrap, { binary: true });
    return new Blob([buf], { type: 'model/stl' });
  } finally {
    built.dispose();
  }
}

// Binary glTF 2.0 (.glb) in real-world metres, Y-up, with terrain texture, buildings, landmarks and trees.
export async function exportGLB(M, ex) {
  const { GLTFExporter } = await import('three/addons/exporters/GLTFExporter.js');
  const built = collectExportGroup(M, ex, { withTextures: true, includeTrees: true });
  try {
    built.root.updateMatrixWorld(true);
    const buf = await new GLTFExporter().parseAsync(built.root, { binary: true });
    return new Blob([buf], { type: 'model/gltf-binary' });
  } finally {
    built.dispose();
  }
}

export function triggerDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement('a'), { href: url, download: filename });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
