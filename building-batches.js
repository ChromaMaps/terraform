import * as THREE from 'three';

// One moving draw, grouped by ground cell. Shared vertices stay in place for picking.
// Bounds include every vertex of each building, even across cell boundaries.
export function buildingBatches(full, who) {
  const index = full.index.array;
  const cells = new Map(), point = new THREE.Vector3();
  const pos = full.attributes.position;
  const moving = new THREE.BufferGeometry();
  moving.attributes = full.attributes;
  const output = new index.constructor(index.length);
  moving.setIndex(new THREE.BufferAttribute(output,1).setUsage(THREE.DynamicDrawUsage));
  const frustum = new THREE.Frustum(), matrix = new THREE.Matrix4();
  const box = new THREE.Box3(), center = new THREE.Vector3();
  for (let i=0; i<index.length;) {
    const start=i, id=who[index[i]];
    box.makeEmpty();
    do {
      box.expandByPoint(point.fromBufferAttribute(pos,index[i++]));
    } while (i<index.length && who[index[i]]===id);
    box.getCenter(center);
    const key=Math.floor(center.x/160)+','+Math.floor(center.z/160);
    if (!cells.has(key)) cells.set(key,{box:new THREE.Box3(),parts:[]});
    const cell=cells.get(key);
    cell.box.union(box);
    cell.parts.push(index.subarray(start,i));
  }
  function select(camera) {
    camera.updateMatrixWorld();
    matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(matrix);
    // Discard off-screen cells only. In-view buildings always use their original triangles.
    let changed=false,culled=0;
    for(const cell of cells.values()) {
      const visible=frustum.intersectsBox(cell.box);
      if(visible!==cell.visible) changed=true;
      cell.visible=visible;
      if(!visible) culled+=cell.parts.length;
    }
    // An unchanged visibility mask needs neither a CPU copy nor a GPU upload.
    if(!changed) return moving;
    let count=0;
    for(const cell of cells.values()) {
      if(!cell.visible) continue;
      for(const src of cell.parts) {
        output.set(src,count);
        count+=src.length;
      }
    }
    moving.setDrawRange(0,count);
    if(count) {
      moving.index.clearUpdateRanges();
      moving.index.addUpdateRange(0,count);
      moving.index.needsUpdate=true;
    }
    moving.boundingSphere=full.boundingSphere;
    moving.userData={cells:cells.size, simplified:0, culled, triangles:count/3, full:index.length/3};
    return moving;
  }
  return {select,dispose:()=>{moving.attributes={};moving.dispose();}};
}
