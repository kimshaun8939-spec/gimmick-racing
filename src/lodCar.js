import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Keep car colour, width, ride height and wheel positions readable from mid-distance.
// The detailed model still supplies the collision shape and the close-up animation.
export function compactCarModel(model) {
  const { front, back, half, height, bottom } = model.normalBounds;
  const length = front + back;
  const centre = (front - back) / 2;
  const { style, body, accent, trim, rim } = model.look;
  const openWheel = ['f1', 'junior', 'kart', 'rocket', 'buggy'].includes(style);
  const pieces = [];

  function add(geometry, colour, x, y, z) {
    geometry.translate(x, y, z);
    geometry.deleteAttribute('uv');
    const color = new THREE.Color(colour);
    const values = new Float32Array(geometry.attributes.position.count * 3);
    for (let i = 0; i < values.length; i += 3) color.toArray(values, i);
    geometry.setAttribute('color', new THREE.BufferAttribute(values, 3));
    pieces.push(geometry);
  }
  function bodySection(w, h, l, taper, colour, y, z) {
    const geometry = new THREE.BoxGeometry(w, h, l);
    const pos = geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const top = pos.getY(i) > 0;
      const nose = pos.getZ(i) > 0;
      pos.setX(i, pos.getX(i) * (nose ? taper : 1) * (top ? .84 : 1));
      if (top) pos.setZ(i, pos.getZ(i) * .83);
    }
    geometry.computeVertexNormals();
    add(geometry, colour, 0, bottom + height * y, z);
  }

  bodySection(half * (openWheel ? 1.23 : 1.92), height * .34, length * .94, openWheel ? .60 : .94, body, .36, centre);
  bodySection(half * (openWheel ? .78 : 1.48), height * .32, length * (openWheel ? .30 : .52), .82, trim || '#1c2731', .67, centre - length * .09);
  if (openWheel || style === 'proto') {
    bodySection(half * 1.83, height * .09, length * .10, .98, accent || body, .83, centre - length * .37);
  }

  model.root.updateMatrixWorld(true);
  const position = new THREE.Vector3();
  model.root.traverse(object => {
    const wheel = object.userData.wheelFeel;
    if (!wheel) return;
    model.root.worldToLocal(object.getWorldPosition(position));
    const width = Math.min(wheel.r * .85, half * .38);
    const tire = new THREE.CylinderGeometry(wheel.r, wheel.r, width, 8);
    tire.rotateZ(Math.PI / 2);
    add(tire, '#17191f', position.x, position.y, position.z);
    const hub = new THREE.CylinderGeometry(wheel.r * .59, wheel.r * .59, width * 1.03, 8);
    hub.rotateZ(Math.PI / 2);
    add(hub, rim || '#414754', position.x, position.y, position.z);
  });

  const geometry = mergeGeometries(pieces);
  for (const piece of pieces) piece.dispose();
  const mesh = new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({ vertexColors: true }));
  mesh.visible = false;
  return mesh;
}
