import * as THREE from 'three';

// The source is built in its parent's coordinates. Put instances into camera-culled
// cells and keep the same transforms and colours at both detail levels.
export function placeInstancedLods(parent, source, { cellSize, near, farGeometry = null }) {
  const matrix = new THREE.Matrix4();
  const cells = new Map();
  for (let i = 0; i < source.count; i++) {
    source.getMatrixAt(i, matrix);
    const x = matrix.elements[12], y = matrix.elements[13], z = matrix.elements[14];
    const key = `${Math.floor(x / cellSize)}:${Math.floor(z / cellSize)}`;
    let cell = cells.get(key);
    if (!cell) cells.set(key, cell = { indices: [], x: 0, y: 0, z: 0 });
    cell.indices.push(i);
    cell.x += x;
    cell.y += y;
    cell.z += z;
  }

  const colour = new THREE.Color();
  for (const { indices, x, y, z } of cells.values()) {
    const count = indices.length;
    const lod = new THREE.LOD();
    lod.name = source.name;
    lod.userData.noBatch = true;
    lod.position.set(x / count, y / count, z / count);
    function instance(geometry, shadow) {
      const mesh = new THREE.InstancedMesh(geometry, source.material, count);
      for (const [slot, index] of indices.entries()) {
        source.getMatrixAt(index, matrix);
        matrix.elements[12] -= lod.position.x;
        matrix.elements[13] -= lod.position.y;
        matrix.elements[14] -= lod.position.z;
        mesh.setMatrixAt(slot, matrix);
        if (source.instanceColor) {
          source.getColorAt(index, colour);
          mesh.setColorAt(slot, colour);
        }
      }
      mesh.castShadow = shadow && source.castShadow;
      mesh.receiveShadow = source.receiveShadow;
      mesh.renderOrder = source.renderOrder;
      mesh.layers.mask = source.layers.mask;
      mesh.userData.noBatch = true;
      mesh.computeBoundingSphere();
      return mesh;
    }
    lod.addLevel(instance(source.geometry, true), 0);
    lod.addLevel(farGeometry ? instance(farGeometry, false) : new THREE.Group(), near, .08);
    parent.add(lod);
  }
  source.removeFromParent();
  source.dispose();
}
