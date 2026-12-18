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
  for (let i=0; i<index.length;) {
    const start=i, id=who[index[i]], box=new THREE.Box3();
    do {
      box.expandByPoint(point.fromBufferAttribute(pos,index[i++]));
    } while (i<index.length && who[index[i]]===id);
    const center=box.getCenter(new THREE.Vector3());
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
    let count=0,culled=0;
    for(const cell of cells.values()) {
      if(!frustum.intersectsBox(cell.box)) {culled+=cell.parts.length;continue;}
      for(const src of cell.parts) {
        output.set(src,count);
        count+=src.length;
      }
    }
    moving.setDrawRange(0,count);
    moving.index.needsUpdate=true;
    moving.boundingSphere=full.boundingSphere;
    moving.userData={cells:cells.size, simplified:0, culled, triangles:count/3, full:index.length/3};
    return moving;
  }
  return {select,dispose:()=>moving.dispose()};
}
