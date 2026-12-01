import * as THREE from 'three';
import { amber, beam, box, container, dark, frame, ice, ivory, steel, zinc } from './harborKit.js';

const glass = new THREE.MeshStandardMaterial({ color: '#345568', roughness: .34, metalness: .3 });
const red = new THREE.MeshStandardMaterial({ color: '#a94b36', roughness: .68 });
const cream = new THREE.MeshStandardMaterial({ color: '#b7b7a9', roughness: .67 });
const blue = new THREE.MeshStandardMaterial({ color: '#4b7888', roughness: .71 });
const tailLamp = new THREE.MeshBasicMaterial({ color: '#ef6d51', toneMapped: false });
const rubber = new THREE.CylinderGeometry(1, 1, 1, 10);

function wheel(root, x, y, z, radius, width) {
  const tyre = new THREE.Mesh(rubber, dark);
  tyre.rotation.x = Math.PI / 2;
  tyre.position.set(x, y, z);
  tyre.scale.set(radius, width, radius);
  root.add(tyre);
  const hub = new THREE.Mesh(rubber, zinc);
  hub.rotation.x = Math.PI / 2;
  hub.position.set(x, y, z);
  hub.scale.set(radius * .45, width * 1.10, radius * .45);
  root.add(hub);
}

function cab(root, body, x, base, z, width, height, depth) {
  box(root, body, x, base + .19, z, width, .38, depth);
  box(root, glass, x, base + height * .52, z, width * .94, height * .7, depth * .94);
  box(root, body, x, base + height, z, width * 1.08, .16, depth * 1.06);
  for (const dx of [-1, 1]) for (const dz of [-1, 1]) {
    box(root, body, x + dx * width * .48, base + height * .5, z + dz * depth * .48, .09, height, .09);
  }
  box(root, ivory, x + width * .53, base + height - .1, z, .09, .12, .28);
}

function forklift(root) {
  box(root, amber, -.57, .65, 0, 2.46, 1.12, 1.67);
  box(root, steel, -1.67, 1.03, 0, .32, .83, 1.54);
  cab(root, amber, -.36, 1.15, 0, 1.27, 1.48, 1.35);
  for (const side of [-1, 1]) {
    wheel(root, .61, .49, side * .76, .49, .34);
    wheel(root, -1.27, .38, side * .74, .38, .30);
    box(root, dark, 1.13, 1.49, side * .43, .18, 2.89, .18);
    box(root, steel, 1.82, .14, side * .39, 1.57, .13, .13);
  }
  box(root, zinc, 1.21, .47, 0, .14, .62, 1.32);
}

function stacker(root, lifting) {
  box(root, amber, -.83, 1.30, 0, 7.25, 1.41, 3.61);
  box(root, red, -3.94, 1.82, 0, 1.30, 1.58, 3.44);
  cab(root, cream, .97, 2.01, 1.08, 2.13, 1.95, 1.46);
  for (const side of [-1, 1]) {
    wheel(root, 2.17, .91, side * 1.78, .91, .88);
    wheel(root, -2.98, .80, side * 1.68, .80, .64);
    box(root, ivory, 2.79, 1.48, side * 1.43, .14, .25, .47);
  }
  const head = [lifting ? 6.45 : 5.25, lifting ? 8.10 : 4.12, 0];
  beam(root, amber, [-2.78, 2.8, 0], [head[0] - 1.4, head[1] - .5, 0], .90, 1.12);
  beam(root, zinc, [-.94, 1.81, 0], head, .41, .49);
  box(root, steel, head[0], head[1] - .16, 0, 1.20, .37, lifting ? 6.40 : 3.52);
  if (lifting) {
    container(root, head[0], head[1] - 2.97, 0, 2, 6.06).rotation.y = Math.PI / 2;
    for (const side of [-1, 1]) box(root, amber, head[0], head[1] - .31, side * 2.76, 1.99, .28, .37);
  }
}

function chassis(root, loaded, cargo = 4) {
  for (const side of [-1, 1]) {
    box(root, red, -2.8, .96, side * .76, 11.87, .30, .21);
    for (const x of [-6.3, -5.05]) wheel(root, x, .51, side * 1.04, .51, .42);
    box(root, steel, 1.73, .45, side * .80, .19, .88, .22);
    box(root, zinc, 1.73, .066, side * .8, .41, .13, .47);
    box(root, tailLamp, -8.74, .86, side * .93, .09, .17, .27);
  }
  for (const x of [-8.44, -2.35, 2.8]) box(root, red, x, .97, 0, .31, .28, 2.50);
  if (loaded) container(root, -2.75, 1.12, 0, cargo, 11.8);
}

function truck(root, body, cargo) {
  chassis(root, true, cargo);
  box(root, dark, 4.1, .71, 0, 4.07, .52, 2.51);
  box(root, body, 5.94, 1.42, 0, 2.64, .85, 2.63);
  cab(root, body, 5.81, 1.78, 0, 2.31, 1.19, 2.52);
  box(root, zinc, 7.28, 1.24, 0, .11, .37, 1.81);
  for (const side of [-1, 1]) {
    box(root, ice, 7.29, 1.24, side * 1.12, .09, .23, .31);
    for (const x of [3.05, 4.17, 6.37]) wheel(root, x, .55, side * 1.12, .55, .41);
  }
}

const vehicleLots = [
  { x: 224, z: -106, a: -.24, type: 'stacker', lifting: true },
  { x: 258, z: -59, a: .27, type: 'stacker', lifting: true },
  { x: 232, z: -62, a: .06, type: 'truck' },
  { x: 230, z: -82, a: -.27, type: 'forklift' },
  { x: 199, z: -90, a: .02, type: 'chassis' },
  { x: 310, z: -111, a: .36, type: 'truck' },
  { x: 290, z: -125, a: -1.81, type: 'forklift' },
  { x: 334, z: -139, a: .02, type: 'chassis' },
  { x: 172, z: -152, a: -.06, type: 'truck' },
  { x: 154, z: -152, a: -.03, type: 'chassis' },
  { x: 174, z: -174, a: 2.82, type: 'stacker' },
  { x: 150, z: -173, a: 1.28, type: 'forklift' },
  { x: -41, z: -108, a: -.04, type: 'truck' },
  { x: -27, z: -124, a: -.01, type: 'chassis' },
  { x: -207, z: 52, a: -.4, type: 'truck' },
  { x: -191, z: 66, a: .14, type: 'forklift' },
  { x: 177, z: 138, a: -.04, type: 'stacker', lifting: true },
  { x: 152, z: 135, a: .05, type: 'chassis' },
  { x: 383, z: 35, a: Math.PI / 2, type: 'forklift' },
];

export function buildHarborAprons(root, track, floor) {
  for (const { x, z, a, type, lifting } of vehicleLots) {
    const near = track.nearest({ x, y: floor, z });
    if (near.dist < (near.lateral < 0 ? near.sample.left : near.sample.hw) + 9) continue;
    const bay = frame(root, x, floor, z, a);
    if (type === 'forklift') forklift(bay);
    if (type === 'stacker') stacker(bay, lifting);
    if (type === 'chassis') chassis(bay, false);
    if (type === 'truck') truck(bay, x > 0 ? cream : red);
  }

  for (const [n, x] of [302, 319, 336, 353, 370].entries()) {
    truck(frame(root, x, floor, -163, Math.PI), [cream, red, blue][n % 3], (n * 3 + 1) % 10);
  }
  for (const [n, x] of [-76, -57, -38].entries()) {
    truck(frame(root, x, floor, 68, -Math.PI / 2), [blue, cream, red][n], n + 2);
  }
  for (const [n, x] of [106, 127, 148, 169].entries()) {
    truck(frame(root, x, floor, 112, 0), [cream, blue, red][n % 3], (n * 2 + 1) % 10);
  }

  const paint = new THREE.MeshBasicMaterial({ vertexColors: true });
  const safety = new THREE.Color('#d4a545'), stripe = new THREE.Color('#929a9a');
  for (const [x, z, angle, count, aisle] of [[248, -56, .04, 4, 42], [217, -100, -.08, 4, 36], [322, -116, .02, 5, 42],
    [152, -149, 0, 7, 49], [-45, -108, 0, 6, 47], [-208, 54, -.10, 4, 28], [163, 133, 0, 6, 48],
    [336, -163, 0, 5, 87], [-57, 68, 0, 3, 57], [139, 112, 0, 4, 87]]) {
    const pos = [], colors = [];
    function line(x0, z0, x1, z1, w, color) {
      const dx = x1 - x0, dz = z1 - z0, scale = w / (2 * Math.hypot(dx, dz));
      const px = -dz * scale, pz = dx * scale;
      for (const [a, b] of [[x0 - px, z0 - pz], [x1 + px, z1 + pz], [x1 - px, z1 - pz],
        [x0 - px, z0 - pz], [x0 + px, z0 + pz], [x1 + px, z1 + pz]]) {
        pos.push(x + a * Math.cos(angle) + b * Math.sin(angle), floor + .018,
          z - a * Math.sin(angle) + b * Math.cos(angle));
        colors.push(color.r, color.g, color.b);
      }
    }
    for (const side of [-1, 1]) line(-aisle / 2, side * 7.1, aisle / 2, side * 7.1, .18, safety);
    for (let u = -aisle / 2; u < aisle / 2 - 1; u += 4.7) line(u, 2.3, u + 2.2, 2.3, .15, stripe);
    for (let i = 0; i <= count; i++) {
      const u = (i / count - .5) * (aisle - 4);
      line(u, -7.15, u, -2.22, .15, safety);
      line(u, 7.15, u - 1.9, 4.55, .14, safety);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    root.add(new THREE.Mesh(geo, paint));
  }
}

const dockPaint = new THREE.MeshBasicMaterial({ color: '#a99663' });

export function buildHarborQuayWork(root, start, end, floor, edge) {
  const center = (start + end) / 2, width = end - start;
  for (const z of [edge - 31.3, edge - 25.6]) {
    box(root, dockPaint, center, floor + .022, z, width - 16, .041, .19);
  }
  for (let x = start + 12; x < end - 12; x += 14) {
    box(root, dockPaint, x, floor + .026, edge - 28.45, 2.15, .041, .15);
  }
  for (const [i, offset] of [-.29, -.14, .17, .32].entries()) {
    const vehicle = frame(root, center + width * offset, floor, edge - (i % 2 ? 17 : 28), i % 2 ? Math.PI : 0);
    if (i === 0) stacker(vehicle, false);
    else if (i === 2) chassis(vehicle, false);
    else truck(vehicle, i === 1 ? blue : cream, i + 1);
  }
}
