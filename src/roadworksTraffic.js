import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { beam, box, colors as c, cylinder, matte, rndSeed } from './roadworksKit.js';

const eastRoad = { axis: 'z', start: -529, length: 1040, y: 4.755, lanes: [-9.05, -3.05, 3.05, 9.05] };
const northRoad = { axis: 'x', cross: -274, start: -620, length: 1280, y: 13.10, lanes: [-6.65, -2.23, 2.23, 6.65] };
const asphalt = matte('#565e61');
const paint = matte('#d9d8c9');

function buildEastRoad(root, road) {
  const { cross: x0, start, length, y } = road;
  for (let m = 0; m < length; m += 80) {
    const z = start + m + 40;
    box(root, asphalt, x0, y - .455, z, 24.7, .91, 80);
    box(root, c.concrete, x0, 2.2, z, 8.4, 5.0, 2.52);
    for (const x of [x0 - 12.1, x0, x0 + 12.1]) box(root, c.concrete, x, 5.02, z, .46, .69, 80);
    for (const x of [x0 - 6.1, x0 + 6.1]) for (let k = -2; k <= 2; k++) {
      box(root, paint, x, y + .027, z + k * 16, .16, .03, 6.1);
    }
    cylinder(root, c.galvanized, x0, 8.6, z + 9, .12, 7.6);
    beam(root, c.galvanized, [x0 - 3.6, 12.26, z + 9], [x0 + 3.6, 12.26, z + 9], .15);
  }
}

function buildNorthRoad(root, track) {
  const { start, cross, y, length } = northRoad;
  for (let m = 0; m < length; m += 64) {
    const x = start + m + 32;
    box(root, c.cured, x, y - 1.0, cross, 64, 1.72, 18.9);
    box(root, asphalt, x, y - .14, cross, 64, .28, 18.2);
    for (const z of [-9.12, 0, 9.12]) box(root, c.concrete, x, y + .27, cross + z, 64, .54, .32);
    for (const lane of [-4.44, 4.44]) for (const mark of [-24, -8, 8, 24]) {
      box(root, paint, x + mark, y + .011, cross + lane, 6.7, .018, .13);
    }
    for (const dx of [-19, 13]) {
      const pierX = x + dx;
      for (const offset of [-4.25, 4.25]) {
        const z = cross + offset, floor = track.heightAt(pierX, z) - .35, top = y - 2.06;
        box(root, c.concrete, pierX, (floor + top) / 2, z, 1.7, top - floor, 1.9);
      }
      box(root, c.cured, pierX, y - 2.18, cross, 1.92, .87, 13.4);
    }
  }
}

function vehicleGeometry(van) {
  const parts = [];
  const part = (x, y, z, w, h, d, hex) => {
    const geometry = new THREE.BoxGeometry(w, h, d).translate(x, y, z);
    const dark = new THREE.Color(hex);
    const tint = [];
    const normal = geometry.getAttribute('normal');
    for (let i = 0; i < normal.count; i++) {
      const light = .87 + normal.getY(i) * .13 - normal.getX(i) * .07 + normal.getZ(i) * .04;
      tint.push(dark.r * light, dark.g * light, dark.b * light);
    }
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(tint, 3));
    parts.push(geometry);
  };
  const length = van ? 6.35 : 4.58;
  part(0, .54, 0, van ? 2.30 : 1.94, .63, length, '#ffffff');
  part(0, van ? 1.52 : 1.08, van ? -.21 : -.16,
    van ? 2.26 : 1.65, van ? 1.64 : .59, van ? 5.18 : 2.46, '#e6ebed');
  part(0, van ? 1.60 : 1.04, van ? 2.41 : 1.04, van ? 2.00 : 1.51, van ? .48 : .38, .13, '#668088');
  for (const side of [-1, 1]) {
    if (!van) part(side * .823, 1.08, -.09, .047, .31, 1.86, '#668088');
    part(side * .78, .58, length * .5, .34, .15, .033, '#fff2d2');
    part(side * .78, .55, -length * .5, .34, .15, .033, '#bc4534');
    for (const axle of [-1, 1]) part(side * (van ? 1.07 : .91), .25, axle * length * .29, .29, .49, .61, '#343838');
  }
  const result = mergeGeometries(parts);
  for (const geometry of parts) geometry.dispose();
  return result;
}

export function buildRoadworksTraffic(root, track) {
  const east = { ...eastRoad, cross: 552 * track.data.horizontalScale };
  buildEastRoad(root, east);
  buildNorthRoad(root, track);
  const rng = rndSeed(3825);
  const vehicles = [[], []];
  const colors = ['#ecece4', '#d4d8d8', '#b94f47', '#66889f', '#475467', '#e1b05d', '#8e989d'];
  for (const road of [east, northRoad]) {
    road.lanes.forEach((lane, i) => {
      const direction = (i < 2 ? 1 : -1) * (road.axis === 'x' ? -1 : 1);
      const speed = (i === 0 || i === 3 ? 20 : 27) + rng() * 2;
      const start = rng() * 220;
      const turn = (road.axis === 'x' ? Math.PI / 2 : 0) + (direction < 0 ? Math.PI : 0);
      for (let group = 0; group < 4; group++) for (let j = 0; j < 3; j++) {
        const distance = start + group * road.length / 4 + j * (i % 2 ? 34 : 25) + rng() * 7;
        const van = j === 0 && (group + i) % 2 === 0;
        const color = colors[Math.floor(rng() * colors.length)];
        vehicles[+van].push({ road, lane, direction, speed, distance, turn, color });
      }
    });
  }
  const material = new THREE.MeshBasicMaterial({ vertexColors: true });
  const color = new THREE.Color();
  const plates = vehicles.map((list, kind) => {
    const mesh = new THREE.InstancedMesh(vehicleGeometry(kind === 1), material, list.length);
    mesh.name = kind ? 'Public highway vans' : 'Public highway cars';
    mesh.userData.noBatch = true;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 10, -70), 880);
    list.forEach(({ color: tint }, i) => mesh.setColorAt(i, color.set(tint)));
    root.add(mesh);
    return mesh;
  });
  const dummy = new THREE.Object3D();
  const animate = elapsed => {
    vehicles.forEach((list, kind) => {
      const mesh = plates[kind];
      list.forEach(({ road, lane, direction, speed, distance, turn }, i) => {
        const coordinate = road.start + ((distance + elapsed * speed * direction) % road.length + road.length) % road.length;
        const cross = road.cross + lane;
        dummy.position.set(road.axis === 'x' ? coordinate : cross, road.y, road.axis === 'x' ? cross : coordinate);
        dummy.rotation.y = turn;
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
    });
  };
  animate(0);
  return animate;
}
