import * as THREE from 'three';
export { beam, board, box, frame, texture } from './harborKit.js';

export const matte = color => new THREE.MeshStandardMaterial({ color, roughness: .82 });
export const colors = {
  concrete: matte('#a5a19a'), cured: matte('#c2b9a5'), galvanized: matte('#8e9c9e'),
  brown: matte('#634d3c'), charcoal: matte('#262e30'), rubber: matte('#242422'),
  orange: matte('#e4782b'), yellow: matte('#e3aa32'), hazard: matte('#ee9341'),
  white: matte('#e5ded0'), glass: matte('#486674'), green: matte('#497b7a'),
  dirt: matte('#94744e'), rust: matte('#9b5437'), blue: matte('#42808e'),
};
export const TURN = Math.PI * 2;
export const up = new THREE.Vector3(0, 1, 0);
export const rndSeed = seed => () => {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return seed / 4294967296;
};

export function roadside(track, root, t, lat = 0, faceCars = true, lift = 0) {
  const s = track.sampleAt(t);
  const g = new THREE.Group();
  g.position.copy(track.surf(s, lat, lift));
  const direction = faceCars ? -1 : 1;
  g.rotation.y = Math.atan2(s.tan.x * direction, s.tan.z * direction);
  root.add(g);
  return g;
}

export function cylinder(root, material, x, y, z, radius, height, axis = 'y', top = radius, segments = 9) {
  const geom = new THREE.CylinderGeometry(top, radius, 1, segments);
  const mesh = new THREE.Mesh(geom, material);
  mesh.position.set(x, y, z);
  mesh.scale.y = height;
  if (axis === 'x') mesh.rotation.z = Math.PI / 2;
  if (axis === 'z') mesh.rotation.x = Math.PI / 2;
  mesh.receiveShadow = true;
  root.add(mesh);
  return mesh;
}
