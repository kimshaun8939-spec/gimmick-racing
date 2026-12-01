import * as THREE from 'three';
import { beam, box, frame, ice, ivory, steel, zinc } from './harborKit.js';

const skyline = new THREE.MeshBasicMaterial({ vertexColors: true });
const cube = new THREE.BoxGeometry();
const unitPos = cube.attributes.position;
const unitFaces = cube.index.array;

export function buildHarborSkyline(root) {
  for (const [x, z, angle, seed] of [[745, -80, -Math.PI / 2, 112], [0, -658, 0, 41],
    [-720, -96, Math.PI / 2, 59], [36, 805, Math.PI, 34]]) {
    let state = seed;
    const rnd = () => ((state = (1664525 * state + 1013904223) >>> 0) / 2 ** 32);
    const city = frame(root, x, -2.8, z, angle);
    const pos = [], color = [], faces = [];
    const colors = new Map();
    function vertex(x, y, z, hex) {
      let tint = colors.get(hex);
      if (!tint) colors.set(hex, tint = new THREE.Color(hex));
      pos.push(x, y, z);
      color.push(tint.r, tint.g, tint.b);
    }
    function block(x, y, z, dx, dy, dz, hex) {
      const first = pos.length / 3;
      for (let i = 0; i < unitPos.count; i++) {
        vertex(x + dx * unitPos.getX(i), y + dy * unitPos.getY(i), z + dz * unitPos.getZ(i), hex);
      }
      for (const face of unitFaces) faces.push(first + face);
    }
    function window(x, y, z, hex) {
      const first = pos.length / 3;
      vertex(x - .70, y - .48, z, hex);
      vertex(x + .70, y - .48, z, hex);
      vertex(x + .70, y + .48, z, hex);
      vertex(x - .70, y + .48, z, hex);
      faces.push(first, first + 1, first + 2, first, first + 2, first + 3);
    }
    block(0, 1.25, -25, 740, 2.5, 103, '#253341');
    for (let offset = -353; offset < 350;) {
      const width = 12 + rnd() * 24, depth = 12 + rnd() * 21;
      const landmark = Math.abs(offset - 49) < 38 || Math.abs(offset + 89) < 22;
      const height = 5 + rnd() ** 2 * (landmark ? 60 : 32);
      const line = -5 - rnd() * 39;
      block(offset, 2.5 + height * .5, line, width, height, depth, rnd() > .42 ? '#253444' : '#1c2938');
      if (height > 28) {
        block(offset - width * .1, height + 3.94, line, width * .45, 3, depth * .75, '#273646');
        block(offset - width * .14, height + 6.35, line, 1.28, 1.21, 1.28, '#e37557');
      }
      for (let h = 5.8; h < height + .9; h += 3.5) for (let u = -width * .39; u < width * .39; u += 3.65) {
        const light = rnd();
        if (light < .51) continue;
        window(offset + u, h, line + depth * .5 + .07,
          light > .88 ? '#ffe3ae' : light < .68 ? '#76aabb' : '#c6a473');
      }
      offset += width * .78 + 3 + rnd() * 17;
    }
    for (let offset = -353; offset <= 354; offset += 16) {
      block(offset, 4.12 + rnd() * .28, 27.5, 1.5, .74, .63, rnd() < .7 ? '#e8bd80' : '#93d4e2');
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
    geo.setIndex(faces);
    const mesh = new THREE.Mesh(geo, skyline);
    mesh.userData.noBatch = true;
    city.add(mesh);
  }
}

export function buildHarborCrossing(root) {
  const x = 623, z = 240, base = -2.35;
  const bridge = frame(root, x, base, z, -Math.PI / 2);
  const pier = new THREE.MeshBasicMaterial({ color: '#273745' });
  const cable = new THREE.MeshBasicMaterial({ color: '#7893a0' });
  const beacons = new THREE.MeshBasicMaterial({ color: '#ff754a', toneMapped: false });
  for (const u of [-158, -54, 54, 158]) box(bridge, pier, u, 8.8, 0, 4.2, 17.6, 8.1);
  box(bridge, pier, 0, 18, 0, 438, 3.15, 9.6);
  box(bridge, cable, 0, 19.64, 5.1, 438, .36, .26);
  for (const u of [-68, 68]) {
    for (const s of [-1, 1]) {
      const footing = [u, 17, s * 6.3], crown = [u, 66, s * 3.5];
      beam(bridge, zinc, footing, crown, 2.4, 2.4);
      box(bridge, beacons, u, 67.5, s * 3.5, 1.16, .86, .89);
      for (const direction of [-1, 1]) for (let i = 1; i <= 6; i++) {
        beam(bridge, cable, [u, 66 - i * 2.45, s * 3.8], [u + direction * i * 11.4, 19.7, s * 5.0], .27);
      }
    }
    box(bridge, pier, u, 52, 0, 1.7, 1.6, 9.8);
    box(bridge, ice, u, 53.02, 0, .9, .32, 8.8);
  }
  for (let u = -211; u < 216; u += 13) {
    box(bridge, u % 3 ? ice : ivory, u, 19.9, 5.12, 1.12, .46, .39);
  }
  for (const end of [-1, 1]) {
    const approach = [[end * 218, 0], [end * 244, -12], [end * 264, -40], [end * 265, -89], [end * 249, -130]];
    for (let i = 1; i < approach.length; i++) {
      const [u, v] = approach[i], [prevU, prevV] = approach[i - 1];
      const dx = u - prevU, dz = v - prevV, span = Math.hypot(dx, dz);
      const angle = -Math.atan2(dz, dx);
      const segment = frame(bridge, (u + prevU) / 2, 0, (v + prevV) / 2, angle);
      box(segment, pier, 0, 18, 0, span + 3.15, 3.15, 9.6);
      for (const u of [-span / 3, 0, span / 3]) box(segment, ice, u, 19.83, 4.88, .94, .40, .34);
      box(bridge, pier, u, 8.8, v, 4.2, 17.6, 4.2);
    }
  }
  // Keep the larger shoreline lights in the water shader. The smaller bulbs stay on the deck.
  return [-187, -128, -68, 0, 68, 128, 187].map((u, i) => [x - 5, z + u, 2.5, i % 3 ? .86 : .21, 159]);
}

const bollardBase = new THREE.CylinderGeometry(.36, .46, .16, 10);
const bollardHorn = new THREE.CylinderGeometry(.37, .29, .58, 10);
const rope = new THREE.MeshStandardMaterial({ color: '#b09a72', roughness: .97 });

export function moorHarborShip(root, ship, quayZ, floor) {
  const [x, z, rotation] = ship;
  const alongQuay = Math.cos(rotation);
  const dockSign = Math.sign((quayZ - z) * alongQuay);
  for (const [end, along] of [[-1, -73], [1, 74]]) {
    const shipZ = dockSign * 8.4;
    const tieX = x + along * Math.cos(rotation) + shipZ * Math.sin(rotation);
    const tieZ = z - along * Math.sin(rotation) + shipZ * Math.cos(rotation);
    const quayX = tieX + end * alongQuay * 12.7;
    for (const [geometry, material, offset] of [[bollardBase, zinc, .08], [bollardHorn, steel, .39]]) {
      const bollard = new THREE.Mesh(geometry, material);
      bollard.position.set(quayX, floor + offset, quayZ);
      root.add(bollard);
    }
    for (const offset of [-.30, .35]) {
      let previous = [quayX + offset, floor + .51, quayZ];
      for (let i = 1; i <= 5; i++) {
        const t = i / 5, next = [
          THREE.MathUtils.lerp(quayX + offset, tieX + offset, t),
          THREE.MathUtils.lerp(floor + .51, 3.2, t) - 1.31 * Math.sin(Math.PI * t),
          THREE.MathUtils.lerp(quayZ, tieZ, t),
        ];
        beam(root, rope, previous, next, .08);
        previous = next;
      }
    }
  }
}
