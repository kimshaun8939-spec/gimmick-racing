import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Harbor scenery is fixed. Combine small pieces within each dock section before
// the general batcher scans the scene. Race lights and custom shaders stay live.
export function batchHarborScenery(root) {
  const body = new THREE.MeshStandardMaterial({ roughness: .78, metalness: .12, vertexColors: true });
  const lights = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
  const chunks = new Map(), position = new THREE.Vector3();
  root.updateMatrixWorld(true);
  root.traverse(object => {
    const { material, geometry } = object;
    if (!object.isMesh || object.userData.noBatch || !geometry.index || !geometry.attributes.normal) return;
    if (!material.color || material.transparent || material.vertexColors || material.side !== THREE.FrontSide) return;
    const mapped = material.map;
    if (!(mapped || material.isMeshStandardMaterial || material.isMeshBasicMaterial)) return;
    if (material.isMeshStandardMaterial && material.roughness < .55) return;
    const target = mapped ? material : material.isMeshBasicMaterial ? lights : body;
    position.setFromMatrixPosition(object.matrixWorld);
    const cell = `${target.id}/${Math.floor(position.x / 175)}/${Math.floor(position.z / 175)}/${+object.receiveShadow}`;
    let chunk = chunks.get(cell);
    if (!chunk) chunks.set(cell, chunk = { target, mapped, objects: [] });
    chunk.objects.push(object);
  });
  for (const { target, mapped, objects } of chunks.values()) {
    if (objects.length < 2) continue;
    const pieces = objects.map(object => {
      const original = object.geometry, geo = new THREE.BufferGeometry();
      geo.setAttribute('position', original.attributes.position.clone());
      geo.setAttribute('normal', original.attributes.normal.clone());
      geo.setIndex(original.index.clone());
      if (mapped) {
        geo.setAttribute('uv', original.attributes.uv.clone());
      } else {
        const tint = object.material.color;
        const rgb = new Float32Array(original.attributes.position.count * 3);
        for (let k = 0; k < rgb.length; k += 3) {
          rgb[k] = tint.r; rgb[k + 1] = tint.g; rgb[k + 2] = tint.b;
        }
        geo.setAttribute('color', new THREE.BufferAttribute(rgb, 3));
      }
      return geo.applyMatrix4(object.matrixWorld);
    });
    const combined = mergeGeometries(pieces);
    for (const geo of pieces) geo.dispose();
    if (!combined) continue;
    const mesh = new THREE.Mesh(combined, target);
    mesh.receiveShadow = objects[0].receiveShadow;
    mesh.userData.noBatch = true;
    for (const object of objects) object.removeFromParent();
    root.add(mesh);
  }
}
