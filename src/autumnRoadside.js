import * as THREE from 'three';
import { seededRandom } from './glacierTrack.js';

export const autumnRailOffset = 3.75;

export function autumnRails(data, length, indexAt) {
  const sections = [
    [0, -6, 23, 1], [1, -13, 28, 1], [2, -19, 25, -1], [3, -4, 20, 1],
    [4, -50, 35, -1], [5, -30, 55, -1], [6, -27, 36, 1], [7, -7, 17, 1],
  ];
  return sections.map(([i, approach, exit, side]) => {
    const c = data.corners[i];
    return { first: indexAt(c.t0 + approach / length), last: indexAt(c.t1 + exit / length), side };
  });
}

export function buildAutumnRoadside(track, group) {
  const random = seededRandom(1425);
  const stops = [], reflectors = [], stones = [], uprights = [];
  const p = new THREE.Vector3(), q = new THREE.Quaternion(), scale = new THREE.Vector3();
  const axis = new THREE.Vector3(0, 1, 0), matrix = new THREE.Matrix4();
  function at(s, side, offset, height, w, h, d, angle = 0) {
    const a = track.surf(s, side * (s.hw + offset), height);
    return [a, Math.atan2(s.tan.x, s.tan.z) + angle, w, h, d];
  }
  function batch(geometry, color, pieces, options = {}) {
    if (!pieces.length) return;
    const material = new THREE.MeshStandardMaterial({ color, roughness: .88, ...options });
    const mesh = new THREE.InstancedMesh(geometry, material, pieces.length);
    for (const [i, [a, angle, w, h, d, tint]] of pieces.entries()) {
      q.setFromAxisAngle(axis, angle);
      mesh.setMatrixAt(i, matrix.compose(a, q, scale.set(w, h, d)));
      if (tint) mesh.setColorAt(i, tint);
    }
    mesh.computeBoundingSphere();
    mesh.receiveShadow = true;
    group.add(mesh);
  }

  const steel = new THREE.MeshStandardMaterial({ color: '#a3a29b', roughness: .58, metalness: .22, side: THREE.DoubleSide });
  // Folded profile of a W-beam, including the short ends that turn away from traffic.
  const fold = [[.04,.34], [-.03,.40], [-.03,.48], [.085,.54], [-.03,.61], [-.03,.71], [.04,.76]];
  for (const { first, last, side } of track.autumnRailSections) {
    const points = [], faces = [];
    for (let i = first; i <= last; i++) {
      const s = track.S(i), tip = Math.min(i - first, last - i);
      const sweep = .92 * (1 - THREE.MathUtils.smoothstep(tip, 0, 4));
      for (const [k, [x, y]] of fold.entries()) {
        track.surf(s, side * (s.hw + autumnRailOffset + x + sweep), y - .39 * sweep, p);
        points.push(p.x, p.y, p.z);
        if (i < last && k + 1 < fold.length) {
          const a = (i - first) * fold.length + k, b = a + fold.length;
          faces.push(a, b, a + 1, a + 1, b, b + 1);
        }
      }
      if (i % 3 === 0 || tip === 0) uprights.push(at(s, side, autumnRailOffset + .22 + sweep, .22, .14, 1.06, .19));
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
    geometry.setIndex(faces);
    geometry.computeVertexNormals();
    const beam = new THREE.Mesh(geometry, steel);
    beam.receiveShadow = true;
    group.add(beam);
  }

  const stoneColors = ['#a49b83', '#8d8474', '#7c7867', '#a09986', '#8e8d77'].map(x => new THREE.Color(x));
  for (let i = 12; i < track.sampleCount; i += 3) {
    const s = track.S(i);
    if (track.onBridge(s)) continue;
    for (const side of [-1, 1]) {
      const rail = track.autumnRailSections.some(r => r.side === side && i >= r.first && i <= r.last);
      if (i % (rail ? 12 : 21) === (side < 0 && rail ? 3 : 0)) {
        const offset = rail ? 3.38 : 1.72;
        stops.push(at(s, side, offset, rail ? .14 : .20, .145, rail ? 1.15 : 1.25, .13));
        reflectors.push(at(s, side, offset, rail ? .59 : .69, .151, .16, .145));
      }
      if (rail || random() > .58) continue;
      const w = .37 + random() * .32, h = .19 + random() * .12, d = .36 + random() * .72;
      const offset = 2.95 + random() * .65;
      stones.push([...at(s, side, offset, -.22 + h * .18, w, h, d, (random() - .5) * .5),
        stoneColors[Math.floor(random() * stoneColors.length)]]);
    }
  }
  const box = new THREE.BoxGeometry();
  batch(box, '#676962', uprights);
  batch(box, '#ded8c2', stops);
  batch(box, '#aa3628', reflectors, { emissive: '#d55025', emissiveIntensity: .2 });
  batch(new THREE.DodecahedronGeometry(.75, 0), '#ffffff', stones);
}
