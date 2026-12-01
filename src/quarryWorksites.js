import * as THREE from 'three';
import { seededRandom } from './glacierTrack.js';

const stoneColors = ['#b1afa7', '#989e9d', '#e0ddd1', '#a2a8a6', '#c9c9bb'];
const material = (color, options = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.84, ...options });

export function addQuarryWorksites(track, root, { box, board, copper, ink, metal, amber }, facing, openGround, high) {
  const rand = seededRandom(49017);
  const belts = [];
  const safety = material('#dfae65'), stone = material('#d3cfbf'), rubber = material('#34313a');
  const groundColor = new THREE.Color();
  const groundPos = [], groundTint = [], wetPos = [], wetTint = [], rockPos = [], rockTint = [];

  function vertex(positions, colors, x, y, z, color) {
    positions.push(x, y, z);
    colors.push(color.r, color.g, color.b);
  }
  function shade(color, amount) {
    return groundColor.set(color).multiplyScalar(amount);
  }
  function polygon(x, z, w, d, angle, color, ripple = false) {
    const positions = ripple ? wetPos : groundPos, colors = ripple ? wetTint : groundTint;
    const lift = ripple ? 0.092 : 0.055;
    const shape = Array.from({ length: 10 }, (_, i) => {
      const a = i * Math.PI / 5, r = 0.77 + rand() * 0.23;
      const u = Math.cos(a) * w * r, v = Math.sin(a) * d * r;
      return [x + u * Math.cos(angle) - v * Math.sin(angle), z + u * Math.sin(angle) + v * Math.cos(angle)];
    });
    for (let i = 0; i < shape.length; i++) {
      const tint = shade(color, ripple ? 0.85 : 0.92 + rand() * 0.14);
      vertex(positions, colors, x, track.heightAt(x, z) + lift, z, tint);
      if (ripple) tint.multiplyScalar(1.24 + 0.23 * Math.sin(i * 0.63));
      for (const [xx, zz] of [shape[(i + 1) % shape.length], shape[i]]) {
        vertex(positions, colors, xx, track.heightAt(xx, zz) + lift, zz, tint);
      }
    }
  }
  function pebble(x, z, size, color) {
    const bottom = track.heightAt(x, z) - size * 0.08;
    const top = [x + size * 0.19, bottom + size * (0.28 + rand() * 0.4), z - size * 0.08];
    const a = rand() * 6.28;
    const points = Array.from({ length: 5 }, (_, i) => {
      const theta = a + i * Math.PI * 0.4, r = size * (0.56 + rand() * 0.39);
      return [x + Math.cos(theta) * r, bottom, z + Math.sin(theta) * r];
    });
    for (let i = 0; i < points.length; i++) {
      const tint = shade(color, 0.79 + rand() * 0.26);
      for (const p of [top, points[(i + 1) % points.length], points[i]]) vertex(rockPos, rockTint, ...p, tint);
    }
  }
  function addSurface(positions, colors, mat) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    root.add(mesh);
  }

  for (let i = 0; i < (high ? 154 : 94); i++) {
    const s = track.sampleAt(rand()), side = i % 2 ? 1 : -1;
    const p = track.surf(s, side * (s.hw + 7 + rand() * 58));
    if (!openGround(p.x, p.z, 5)) continue;
    polygon(p.x, p.z, 2.0 + rand() * 5, 0.8 + rand() * 2.25, rand() * Math.PI,
      i % 3 ? '#9e837b' : '#aa8980');
    for (let j = 0; j < (high ? 16 : 8); j++) {
      const x = p.x + (rand() - 0.5) * 11, z = p.z + (rand() - 0.5) * 8;
      pebble(x, z, 0.12 + rand() ** 2 * 0.88, stoneColors[j % stoneColors.length]);
    }
  }
  for (const [t, offset] of [[0.047, 21], [0.089, 20], [0.125, 20], [0.213, -23], [0.28, -20],
    [0.337, 26], [0.442, 22], [0.469, -24], [0.575, -22], [0.69, 21], [0.824, 22], [0.908, 21], [0.974, -19]]) {
    const s = track.sampleAt(t), p = track.surf(s, offset);
    if (!openGround(p.x, p.z, 6)) continue;
    const a = Math.atan2(s.tan.z, s.tan.x);
    polygon(p.x, p.z, 6.8, 3.7, a, '#957c72');
    polygon(p.x, p.z, 5.45, 2.4, a, '#626679', true);
  }
  for (const [t, side] of [[0.047, 1], [0.098, 1], [0.222, -1], [0.386, 1], [0.566, -1], [0.796, 1], [0.958, -1]]) {
    const s = track.sampleAt(t), along = s.tan.clone().addScaledVector(s.right, side * 0.34).normalize();
    const across = new THREE.Vector3(along.z, 0, -along.x);
    const centre = track.surf(s, side * (s.hw + 16));
    for (const side of [-1, 1]) for (let i = -9; i < 12; i++) {
      const p = centre.clone().addScaledVector(along, i * 1.58).addScaledVector(across, side * 1.32);
      if (!openGround(p.x, p.z, 5.4)) continue;
      const skid = [p.clone().addScaledVector(across, -0.35), p.clone().addScaledVector(across, 0.35)];
      const next = skid.map(v => v.clone().addScaledVector(along, 1.58));
      const tint = shade('#826b63', 0.90 + rand() * 0.16);
      for (const v of [skid[0], skid[1], next[0], skid[1], next[1], next[0]]) {
        vertex(groundPos, groundTint, v.x, track.heightAt(v.x, v.z) + 0.09, v.z, tint);
      }
    }
  }

  function fence(t, side, panels) {
    const s = track.sampleAt(t);
    const holder = facing(t, side * (s.hw + 6.5));
    holder.rotation.y += Math.PI / 2;
    holder.updateMatrixWorld(true);
    const span = 3.2;
    for (let i = 0; i < panels; i++) {
      const x = (i - (panels - 1) / 2) * span;
      const at = holder.localToWorld(new THREE.Vector3(x, 0, 0));
      if (!openGround(at.x, at.z, 4.2)) continue;
      const y = track.heightAt(at.x, at.z) - holder.position.y;
      for (const n of [-1, 1]) {
        box(holder, metal, 0.13, 2.12, 0.14, x + n * 1.53, y + 0.92, 0);
        box(holder, stone, 0.38, 0.23, 0.43, x + n * 1.53, y + 0.06, 0);
      }
      for (const h of [0.34, 1.88]) box(holder, copper, span, 0.09, 0.1, x, y + h, 0);
      for (let j = -3; j <= 3; j++) box(holder, metal, 0.035, 1.55, 0.05, x + j * 0.4, y + 1.105, 0);
      for (const h of [0.74, 1.15, 1.52]) box(holder, metal, span, 0.038, 0.04, x, y + h, 0);
      if (i % 3 === 0) box(holder, safety, 0.6, 0.28, 0.07, x, y + 1.55, 0.11);
    }
  }
  for (const [t, side] of [[0.034, 1], [0.079, 1], [0.115, 1], [0.203, -1], [0.246, 1],
    [0.358, 1], [0.414, 1], [0.47, -1], [0.541, -1], [0.616, -1], [0.777, 1], [0.881, 1], [0.965, -1]]) {
    fence(t, side, 5);
  }

  function beam(group, mat, a, b, thickness) {
    const delta = new THREE.Vector3().subVectors(b, a);
    const p = a.clone().addScaledVector(delta, 0.5);
    const member = box(group, mat, thickness, delta.length(), thickness, p.x, p.y, p.z);
    member.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), delta.normalize());
    return member;
  }
  function machine(t, lat, angle) {
    const yard = facing(t, lat);
    yard.rotation.y += angle;
    yard.updateMatrixWorld(true);
    const a = yard.localToWorld(new THREE.Vector3(-18, 0, 0));
    const b = yard.localToWorld(new THREE.Vector3(18, 0, 0));
    if (![a, b, yard.position].every(p => openGround(p.x, p.z, 9))) {
      root.remove(yard);
      return;
    }
    const ground = x => {
      const p = yard.localToWorld(new THREE.Vector3(x, 0, 0));
      return track.heightAt(p.x, p.z) - yard.position.y;
    };
    const base = ground(15);
    const crusher = box(yard, metal, 9, 6.3, 6.8, 15, base + 3.1, 0);
    crusher.castShadow = true;
    box(yard, copper, 9.8, 0.48, 7.5, 15, base + 6.6, 0);
    box(yard, ink, 5.2, 0.16, 5.4, 15, base + 6.82, 0);
    for (const side of [-1, 1]) {
      box(yard, copper, 4.7, 1.35, 0.26, 15, base + 7.26, side * 2.3).rotation.x = side * 0.39;
      box(yard, metal, 0.24, 1.29, 5.1, 15 + side * 2.2, base + 7.3, 0).rotation.z = -side * 0.38;
      box(yard, stone, 2.3, 1.08, 6.9, 15 + side * 3.35, base + 0.32, 0);
    }
    for (let i = 0; i < 8; i++) box(yard, safety, 0.28, 1.21, 0.1, 12.35 + i * 0.71, base + 2.5, 3.46);
    const y0 = ground(-18) + 2.2, y1 = base + 8.2;
    const belt = beam(yard, rubber, new THREE.Vector3(-18, y0, 0), new THREE.Vector3(12, y1, 0), 0.32);
    belt.scale.z = 2.4;
    belt.castShadow = true;
    const rollers = new THREE.InstancedMesh(new THREE.BoxGeometry(.13,.085,2.33), metal, 15);
    const cleat = new THREE.Object3D();
    cleat.rotation.z = Math.atan2(y1 - y0, 30);
    rollers.frustumCulled = false;
    yard.add(rollers);
    belts.push(time => {
      for (let i = 0; i < 15; i++) {
        const p = ((time * .47 + i * 2) % 30) / 30;
        cleat.position.set(-18 + p * 30, y0 + (y1 - y0) * p + .16, 0);
        cleat.updateMatrix();
        rollers.setMatrixAt(i, cleat.matrix);
      }
      rollers.instanceMatrix.needsUpdate = true;
    });
    for (const side of [-1, 1]) {
      const z = side * 1.29;
      for (const y of [-0.64, 0.25]) {
        beam(yard, copper, new THREE.Vector3(-18, y0 + y, z), new THREE.Vector3(12, y1 + y, z), 0.17);
      }
      for (let i = 0; i < 10; i++) {
        const x = -18 + i * 3, y = y0 + (y1 - y0) * i / 10;
        beam(yard, metal, new THREE.Vector3(x, y - 0.64, z), new THREE.Vector3(x + 3, y + (y1 - y0) / 10 + 0.25, z), 0.12);
      }
      for (const x of [-14, -4, 6]) {
        const top = y0 + (y1 - y0) * (x + 18) / 30 - 0.4, foot = ground(x);
        box(yard, metal, 0.28, top - foot, 0.28, x, (top + foot) / 2, z);
        box(yard, stone, 1.01, 0.46, 1.07, x, foot + 0.1, z);
      }
    }
  }
  machine(0.101, 47, 0.19);
  machine(0.384, 43, -0.32);
  machine(0.588, -44, 0.2);
  machine(0.839, 49, -0.35);

  const cutStone = ['#dbd9d1', '#b9bebc', '#edeae1'].map(c => material(c));
  for (const [t, side] of [[0.068, -1], [0.095, 1], [0.118, 1], [0.203, -1], [0.279, -1],
    [0.363, 1], [0.423, 1], [0.463, 1], [0.588, -1], [0.675, -1], [0.791, 1], [0.919, 1]]) {
    const s = track.sampleAt(t);
    const stack = facing(t, side * (s.hw + 12.5));
    stack.rotation.y += (rand() - 0.5) * 0.9;
    stack.updateMatrixWorld(true);
    for (let i = -2; i <= 2; i++) {
      const x = (rand() - 0.5) * 3.5, z = i * 2.45;
      const p = stack.localToWorld(new THREE.Vector3(x, 0, z));
      if (!openGround(p.x, p.z, 8.3)) continue;
      const y = track.heightAt(p.x, p.z) - stack.position.y;
      const w = 2.2 + rand() * 1.3, h = 0.8 + rand() * 0.62;
      box(stack, cutStone[Math.abs(i)], w, h + 0.14, 2.12, x, y + h / 2 - 0.07, z)
        .rotation.y = (rand() - 0.5) * 0.48;
      if (i % 2 === 0) {
        const top = box(stack, cutStone[(Math.abs(i) + 1) % 3], w * 0.81, h * 0.66, 1.72, x, y + h * 1.28, z);
        top.rotation.y = (rand() - 0.5) * 0.62;
        top.castShadow = true;
      }
    }
  }

  const safetyFaces = new Map();
  for (const [t, side, label] of [[0.043, 1, '작업장'], [0.104, 1, '낙석 주의'], [0.212, -1, '낙석 주의'],
    [0.372, 1, '분쇄장'], [0.446, 1, '낙석 주의'], [0.57, -1, '작업장'], [0.693, 1, '낙석 주의'],
    [0.807, 1, '분쇄장'], [0.929, -1, '낙석 주의']]) {
    const s = track.sampleAt(t), sign = facing(t, side * (s.hw + 4.25));
    box(sign, metal, 0.2, 2.25, 0.2, 0, 0.96, 0);
    box(sign, copper, 2.63, 1.28, 0.24, 0, 1.97, 0);
    if (!safetyFaces.has(label)) safetyFaces.set(label, board(sign, label, '', 2.45, 1.07, 0, 1.97, 0.127));
    else sign.add(safetyFaces.get(label).clone());
    box(sign, amber, 0.31, 0.11, 0.11, 0, 2.66, 0.05);
  }

  addSurface(groundPos, groundTint, material('#ffffff', { vertexColors: true, roughness: 0.8, side: THREE.DoubleSide }));
  addSurface(wetPos, wetTint, material('#ffffff', { vertexColors: true, roughness: 0.31, metalness: 0.15 }));
  addSurface(rockPos, rockTint, material('#ffffff', { vertexColors: true }));
  return time => belts.forEach(move => move(time));
}
