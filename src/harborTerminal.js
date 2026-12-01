import * as THREE from 'three';
import { amber, beam, board, box, dark, frame, ice, ivory, signTexture, steel, zinc } from './harborKit.js';

const craneBlue = new THREE.MeshStandardMaterial({ color: '#597585', roughness: .76 });
const concrete = new THREE.MeshStandardMaterial({ color: '#656674', roughness: .9 });
const marker = new THREE.MeshBasicMaterial({ color: '#f46a49', toneMapped: false });

// Local +Z is seaward. The trolley travels out over the ship on the long boom.
export function quayCrane(root, x, z, floor, rotation, height, index) {
  const crane = frame(root, x, floor, z, rotation);
  const body = index % 3 === 1 ? craneBlue : amber;
  const back = -39, tip = 56, hinge = 10;
  const boomY = q => height + Math.max(0, q - hinge) * .065;
  for (const side of [-1, 1]) {
    const foot = side * 6.7, rail = side * 4.15;
    for (const q of [0, back]) {
      box(crane, concrete, foot, .17, q, 4.6, .34, 5.2);
      box(crane, steel, foot, .72, q, 2.65, .76, 3.8);
      beam(crane, body, [foot, .9, q], [rail, height, q - 2.4], 1.25, 1.48);
    }
    beam(crane, body, [foot, 9, 0], [foot, 9, back], 1.13, 1.21);
    beam(crane, steel, [foot, 8.7, 0], [rail, 21.5, -13], .5);
    beam(crane, steel, [foot, 8.7, back], [rail, 21.5, -27], .5);
    beam(crane, body, [rail, height, -49], [rail, height, hinge], 1.3, 1.1);
    beam(crane, body, [rail, height, hinge], [rail, boomY(tip), tip], 1.16, .96);
    beam(crane, zinc, [rail, height + 2.7, hinge], [rail, boomY(tip) + 2.1, tip], .52);
    for (let q = hinge; q < tip - 5; q += 7.3) {
      beam(crane, body, [rail, boomY(q), q], [rail, boomY(q + 7.3) + 2.3, q + 7.3], .42);
      beam(crane, body, [rail, boomY(q), q], [rail, boomY(q) + 2.7, q], .34);
    }
    beam(crane, body, [rail, height + 1, 1], [side * 2.35, height + 25, -10], .9);
    beam(crane, body, [rail, height + 1, back + 3], [side * 2.35, height + 25, -10], .85);
    for (const q of [22, 42, tip - 2]) beam(crane, zinc, [side * 2.35, height + 24.5, -10], [rail, boomY(q) + 2.35, q], .14);
    box(crane, ivory, rail, height - .91, -3, .60, .21, 1.30);
    box(crane, ice, rail, boomY(32) - .62, 32, .42, .16, .85);
    box(crane, marker, side * 2.35, height + 25.2, -10, .43, .47, .44);
  }
  for (const q of [-44, -26, -2, hinge, 32, tip]) box(crane, steel, 0, boomY(q) + .28, q, 9.36, .73, 1.13);
  box(crane, steel, 0, 9.04, 0, 13.45, 1.48, .94);
  box(crane, steel, 0, height + 25, -10, 5.35, .62, .96);
  box(crane, body, 0, height + 1.72, -40, 9.6, 3.48, 9.2);
  const trolley = 22 + index % 3 * 9;
  box(crane, steel, 0, boomY(trolley) - .88, trolley, 8.97, 1.47, 3.77);
  box(crane, craneBlue, 3.66, boomY(trolley) - 2.24, trolley - .71, 2.41, 1.9, 2.4);
  box(crane, ice, 3.66, boomY(trolley) - 2.19, trolley + .50, 1.73, .48, .11);
  const loadY = 14 + index % 3 * 2.2;
  for (const a of [-2.4, 2.4]) for (const b of [-.88, .88]) {
    beam(crane, zinc, [a, loadY, trolley + b], [a, boomY(trolley) - 1.65, trolley + b], .086);
  }
  box(crane, body, 0, loadY, trolley, 8.53, .46, 2.62);
  box(crane, marker, 0, boomY(tip) + .92, tip, .42, .45, .45);
  board(crane, signTexture(`STS ${String(index + 1).padStart(2, '0')}`, ''), 0, 9.04, .49, 5.7, 1.45);
}

const cladding = new THREE.MeshStandardMaterial({ color: '#697681', roughness: .82 });
const customsWall = new THREE.MeshStandardMaterial({ color: '#78817d', roughness: .8 });
const roof = new THREE.MeshStandardMaterial({ color: '#384955', roughness: .85 });
const glass = new THREE.MeshStandardMaterial({ color: '#3b5a66', roughness: .6 });

export const terminals = [
  { x: -54, z: 40, width: 71, depth: 30, angle: 0, name: '정비고 11' },
  { x: 121, z: 59, width: 80, depth: 25, angle: 0, name: '수출 화물창고' },
  { x: 328, z: 47, width: 61, depth: 29, angle: 0, name: '냉장 화물창고' },
  { x: 356, z: -129, width: 55, depth: 26, angle: 0, name: '항만 세관', customs: true },
  { x: -192, z: -145, width: 39, depth: 25, angle: Math.PI, name: '수로 관제소', customs: true },
  { x: -326, z: -244, width: 60, depth: 27, angle: 0, name: '서부 화물창고' },
];

export function buildHarborTerminals(root, floor) {
  for (const { x, z, width, depth, angle, name, customs } of terminals) {
    const bay = frame(root, x, floor, z, angle);
    const h = customs ? 8.4 : 11.2;
    const front = depth / 2;
    box(bay, concrete, 0, .52, 0, width + .14, 1.04, depth + .3);
    box(bay, customs ? customsWall : cladding, 0, h / 2 + .52, 0, width, h, depth);
    box(bay, roof, 0, h + .72, 0, width + 1.4, .66, depth + 1.15);
    if (!customs) {
      for (const sign of [-1, 1]) {
        const shelter = box(bay, roof, 0, h + 1.8, sign * depth / 4, width + 1.22, .42, depth / 2 + 1.5);
        shelter.rotation.x = sign * .115;
      }
      box(bay, roof, 0, 6.19, front + 2.4, width - 3.8, .42, 5.8);
      for (let u = -width / 2 + 7; u < width / 2 - 4; u += 9.3) {
        box(bay, dark, u, 2.81, front + .05, 6.0, 5.60, .24);
        box(bay, zinc, u, 2.91, front + .17, 5.56, 5.28, .22);
        for (let y = .77; y < 5.34; y += .48) box(bay, steel, u, y, front + .30, 5.45, .046, .04);
        box(bay, ivory, u, 5.88, front + 2.3, 2.06, .14, .23);
        for (const side of [-1, 1]) box(bay, amber, u + side * 3.30, .58, front + 1.15, .21, 1.16, .21);
      }
    } else {
      for (let u = -width / 2 + 4.7; u < width / 2 - 3; u += 4.3) {
        box(bay, glass, u, 2.34, front + .04, 2.99, 1.65, .19);
        box(bay, u % 2 > 0 ? ice : ivory, u, 5.26, front + .19, 2.28, 1.27, .15);
        box(bay, steel, u, 5.25, front + .3, .11, 1.27, .12);
      }
      box(bay, roof, 0, 3.76, front + 2.15, width - 3, .38, 4.33);
      box(bay, zinc, -width / 2 + 6, h + .92, 0, 7.2, 1.43, 3.9);
    }
    board(bay, signTexture(name, customs ? 'PORT CONTROL' : 'HARBOR LOGISTICS', '#d7edf1'),
      0, customs ? 7.3 : 8.78, front + .31, customs ? 9.4 : 11.5, customs ? 2.05 : 2.8);
  }
}
