import * as THREE from 'three';
import { beam, board, box, colors as c, cylinder, frame, matte, rndSeed, texture, TURN } from './roadworksKit.js';

export const coneParts = [
  [new THREE.BoxGeometry(.86, .096, .86).translate(0, .051, 0), c.rubber],
  [new THREE.CylinderGeometry(.071, .33, 1.02, 10).translate(0, .60, 0), c.orange],
  [new THREE.CylinderGeometry(.167, .237, .28, 10).translate(0, .60, 0), c.white],
];

export function truck(root, kind = 'dump', paint = c.orange, length = 1) {
  const cone = kind === 'service', passenger = kind === 'traffic', y = passenger ? .42 : .65;
  const h = passenger ? .66 : 1.32;
  const f = (m, x, a, z, w, b, d) => box(root, m, x, a, z * length, w, b, d * length);
  f(c.charcoal, 0, y - .1, -.15, 2.03, .30, cone ? 5.25 : 7.1);
  f(paint, 0, y + .45, 2.12, 2.38, .92, 2.45);
  f(paint, 0, y + h + .54, 2.06, 2.42, .18, 2.42);
  for (const side of [-1, 1]) {
    f(c.glass, side * 1.11, y + .91, 2.13, .11, .64, 1.93);
    f(c.charcoal, side * 1.18, y + 1.14, 3.15, .38, .23, .34);
    f(c.white, side * .88, y + .25, 3.39, .38, .24, .13);
    for (const z of (cone ? [1.89, -1.81] : [2.17, -1.66, -2.75])) {
      cylinder(root, c.rubber, side * 1.13, y, z * length, y * .98, .37, 'x', y * .98, passenger ? 7 : 11);
      cylinder(root, c.galvanized, side * 1.33, y, z * length, y * .49, .036, 'x');
    }
  }
  f(c.glass, 0, y + h * .54 + .44, 3.34, 2.19, h * .63, .11);
  f(c.charcoal, 0, y - .10, 3.43, 2.36, .21, .13);
  f(c.charcoal, 0, y + .35, 3.44, 1.12, .37, .09);
  if (cone) {
    f(c.charcoal, 0, y + .39, -1.2, 2.47, .25, 3.65);
    f(c.hazard, 0, y + .73, -2.96, 2.52, .34, .14);
    f(c.yellow, 0, y + h + .76, 2.25, .83, .19, .27);
    for (const x of [-.8, -.28, .28, .8]) cylinder(root, c.orange, x, y + .98, -2.02 * length, .18, .65, 'y', .06);
  } else {
    const bucket = frame(root, 0, y + .6, -.94 * length);
    if (kind === 'raised') bucket.rotation.x = -.42;
    box(bucket, c.brown, 0, 0, 0, 2.53, .31, 4.72 * length);
    box(bucket, c.dirt, 0, .35, -.25, 2.13, .37, 3.9 * length);
    for (const side of [-1, 1]) {
      box(bucket, paint, side * 1.24, .66, 0, .17, 1.42, 4.71 * length);
      for (const z of [-1.76, -.83, .1, 1.03, 1.95]) {
        box(bucket, c.brown, side * 1.35, .58, z * length, .10, 1.21, .12);
      }
    }
    box(bucket, paint, 0, .63, -2.35 * length, 2.59, 1.42, .16);
    box(bucket, paint, 0, .72, 2.31 * length, 2.59, 1.61, .16);
    box(bucket, c.rust, 0, .27, -2.46 * length, 2.64, .12, .11);
  }
  return root;
}

export function excavator(root, raised = false) {
  for (const side of [-1, 1]) {
    box(root, c.rubber, side * 1.33, .49, 0, .83, .72, 4.1);
    for (let i = 0; i < 11; i++) {
      box(root, c.charcoal, side * 1.33, .85, (i - 5) * .36, .88, .07, .18);
    }
    for (const z of [-1.65, -.82, 0, .82, 1.65]) cylinder(root, c.brown, side * 1.78, .46, z, .31, .12, 'x');
  }
  cylinder(root, c.charcoal, 0, 1.09, 0, 1.32, .28);
  box(root, c.yellow, 0, 1.57, -.77, 2.82, .96, 2.9);
  box(root, c.orange, 0, 1.62, -2.09, 2.55, .78, .58);
  box(root, c.charcoal, -.75, 2.40, .72, 1.06, 1.08, 1.29);
  box(root, c.glass, -.75, 2.53, 1.40, .89, .79, .05);
  box(root, c.glass, -1.30, 2.53, .70, .05, .79, 1.19);
  box(root, c.yellow, -.75, 2.99, .70, 1.18, .16, 1.43);
  const hinge = [.52, 1.67, .46], knee = [.52, raised ? 6.9 : 5.25, 3.65];
  const elbow = [.52, raised ? 6.1 : 4.25, 5.55], tip = [.52, raised ? 3.45 : .68, 7.22];
  beam(root, c.yellow, hinge, knee, .54, .72);
  beam(root, c.yellow, knee, elbow, .56);
  beam(root, c.orange, elbow, tip, .43);
  beam(root, c.charcoal, [.54, 1.64, 2.0], knee, .22);
  beam(root, c.galvanized, [.54, 3.45, 2.87], knee, .13);
  beam(root, c.charcoal, [.54, knee[1] + .1, 4.01], [.54, tip[1] + .7, tip[2] - .16], .17);
  const scoop = frame(root, tip[0], tip[1], tip[2]);
  scoop.rotation.x = raised ? .8 : .44;
  box(scoop, c.brown, 0, -.18, .34, 1.18, .69, 1.30);
  for (let i = 0; i < 5; i++) box(scoop, c.charcoal, (i - 2) * .25, -.47, 1.06, .15, .11, .35);
  return root;
}

export function roller(root) {
  for (const side of [-1, 1]) cylinder(root, c.rubber, side * .95, .62, -1.39, .59, .42, 'x');
  cylinder(root, c.galvanized, 0, .69, 1.57, .68, 2.16, 'x', .68, 14);
  const shaping = [[-1.16, .93, 1.57], [1.16, .93, 1.57]];
  for (const p of shaping) beam(root, c.yellow, [p[0], 1.32, -.46], p, .26);
  box(root, c.yellow, 0, 1.30, -.62, 2.08, .87, 2.68);
  box(root, c.charcoal, 0, 1.89, -.46, 1.63, .57, 1.48);
  box(root, c.glass, 0, 2.46, -.54, 1.55, .83, 1.35);
  box(root, c.yellow, 0, 2.94, -.55, 1.81, .20, 1.56);
  box(root, c.orange, .62, 3.13, -.39, .29, .22, .27);
}
export function crane(root, height, jib) {
  const panel = 4.6, width = 2.9, reach = jib, steel = c.yellow;
  box(root, c.concrete, 0, .27, 0, 10.4, .61, 10.4);
  for (const x of [-1, 1]) for (const z of [-1, 1]) {
    beam(root, steel, [x * width / 2, .5, z * width / 2], [x * width / 2, height, z * width / 2], .27);
    beam(root, c.galvanized, [x * 4.1, .55, z * 4.1], [x * width / 2, 6.1, z * width / 2], .35);
  }
  for (let y = 1.6, i = 0; y < height - .9; y += panel, i++) {
    for (const o of [-1, 1]) {
      beam(root, steel, [o * width / 2, y, -width / 2], [o * width / 2, y, width / 2], .15);
      beam(root, steel, [-width / 2, y, o * width / 2], [width / 2, y, o * width / 2], .15);
      if (y + panel >= height) continue;
      const a = i % 2 ? -1 : 1;
      beam(root, steel, [o * width / 2, y, a * width / 2], [o * width / 2, y + panel, -a * width / 2], .18);
      beam(root, steel, [a * width / 2, y, o * width / 2], [-a * width / 2, y + panel, o * width / 2], .18);
    }
  }
  const platform = height + .8, apex = [0, platform + 8.8, 0];
  box(root, c.charcoal, 0, height, 0, 4.8, 1.02, 4.8);
  box(root, c.orange, 1.5, height + 1.33, -1.51, 2.18, 2.29, 2.40);
  box(root, c.glass, 2.63, height + 1.47, -1.49, .056, 1.53, 1.98);
  for (const z of [-1, 1]) {
    beam(root, steel, [-reach * .33, platform, z], [reach, platform, z], .22);
    beam(root, steel, [0, platform + 2.9, z * .72], [reach, platform + .26, z * .27], .21);
    beam(root, steel, [0, platform + 2.9, z * .72], [-reach * .33, platform + .87, z * .78], .20);
    beam(root, steel, [0, platform, z], apex, .25);
    for (let x = -reach * .33; x < reach - .2; x += 4.1) {
      const x2 = Math.min(reach, x + 4.1);
      const y2 = platform + 2.9 - (x2 >= 0 ? 2.64 * x2 / reach : -2.03 * x2 / (reach * .33));
      beam(root, steel, [x, platform, z], [x2, y2, z * .83], .14);
    }
  }
  for (const x of [-reach * .30, reach * .34, reach * .78]) {
    beam(root, c.charcoal, apex, [x, platform + 1.0, 0], .074);
  }
  for (let i = 0; i < 3; i++) box(root, c.concrete, -reach * .31 + i * .76, platform - .46, 0, .62, 2.44, 2.15);
  const hook = reach * .62;
  beam(root, c.charcoal, [hook, platform, 0], [hook, height * .52, 0], .084);
  box(root, c.orange, hook, height * .52, 0, .82, .64, .78);
  beam(root, c.charcoal, [hook, height * .52, 0], [hook - .52, height * .43, 0], .06);
  beam(root, c.charcoal, [hook, height * .52, 0], [hook + .52, height * .43, 0], .06);
  box(root, c.concrete, hook, height * .43, 0, 3.6, .68, 1.92);
}
const officeWall = matte('#d0d6cc');
const officeRoof = matte('#3c5b61');
export function office(root, label, width = 12.2) {
  box(root, c.concrete, 0, .22, .22, width + 1, .36, 3.8);
  box(root, officeWall, 0, 1.76, 0, width, 2.82, 3.19);
  box(root, officeRoof, 0, 3.23, 0, width + .40, .18, 3.42);
  box(root, c.green, 0, .80, 1.605, width, .54, .03);
  for (const x of [-width * .35, 0, width * .35]) {
    box(root, c.charcoal, x, 1.93, 1.612, 2.02, 1.09, .09);
    box(root, c.glass, x, 1.93, 1.667, 1.87, .94, .07);
    box(root, c.galvanized, x, 1.94, 1.721, .058, .97, .03);
    box(root, c.galvanized, x, 1.93, 1.723, 1.94, .038, .02);
  }
  const door = width * .18;
  box(root, officeRoof, door, 1.48, 1.64, 1.05, 2.15, .14);
  box(root, c.galvanized, door, .52, 1.93, 1.33, .30, .53);
  box(root, c.charcoal, -width * .38, .68, -1.69, 2.22, .87, .50);
  const sign = texture(512, 96, (g, w, h) => {
    g.fillStyle = '#1b494e'; g.fillRect(0, 0, w, h);
    g.font = 'bold 54px sans-serif'; g.textAlign = 'center'; g.fillStyle = '#f1eddc';
    g.fillText(label, w / 2, 68, w - 38);
  });
  board(root, sign, 0, 2.91, 1.62, width * .64, .68);
}

const pileMaterials = ['#9e8a70', '#796f60', '#bba988', '#92928a'].map(matte);
const sharedStone = new THREE.IcosahedronGeometry(1, 0);
export function stockpile(root, radius, h, index) {
  const rng = rndSeed(572 + index * 193);
  const segments = 26, rings = 7;
  const pos = [], colors = [], ids = [];
  const base = pileMaterials[index % pileMaterials.length].color;
  for (let j = 0; j <= rings; j++) for (let i = 0; i <= segments; i++) {
    const a = i % segments / segments * TURN, u = j / rings;
    const r = radius * u * (1 + Math.sin(a * 3 + index) * .13 + Math.cos(a * 7) * .04);
    const y = h * (1 - u ** 1.1) * (.89 + rng() * .21);
    pos.push(Math.cos(a) * r, y - .11, Math.sin(a) * r * (.64 + index % 4 * .10));
    const tint = base.clone().multiplyScalar(.68 + rng() * .44);
    colors.push(tint.r, tint.g, tint.b);
    if (j < rings && i < segments) {
      const k = j * (segments + 1) + i, n = k + segments + 1;
      ids.push(k, k + 1, n, k + 1, n + 1, n);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  g.setIndex(ids);
  g.computeVertexNormals();
  const pile = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide }));
  pile.receiveShadow = true;
  root.add(pile);
  for (let i = 0; i < 9; i++) {
    const a = rng() * TURN, r = radius * (.78 + rng() * .58), size = .20 + rng() * .83;
    const stone = new THREE.Mesh(sharedStone, pileMaterials[(index + i) % pileMaterials.length]);
    stone.position.set(Math.cos(a) * r, size * .35, Math.sin(a) * r * .8);
    stone.scale.set(size * 1.46, size * .64, size);
    root.add(stone);
  }
}
