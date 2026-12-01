import * as THREE from 'three';
import { seededRandom } from './glacierTrack.js';
import { groveCover } from './autumnRelief.js';

// Small plants and fallen leaves catch light at the forest floor near the road.
export function buildAutumnUnderstory(track, group, clearings) {
  const random = seededRandom(69315);
  const colors = ['#697849', '#888f53', '#a0985b', '#a79a63', '#4f613c', '#ab542c', '#d28039', '#be8d47']
    .map(c => new THREE.Color(c));
  const material = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, vertexColors: true });
  const patches = new Map();
  function triangles(x, z, points, color) {
    const key = `${Math.floor(x / 165)},${Math.floor(z / 165)}`;
    let patch = patches.get(key);
    if (!patch) { patch = { p: [], c: [] }; patches.set(key, patch); }
    patch.p.push(...points);
    for (let i = 0; i < points.length; i += 3) patch.c.push(color.r, color.g, color.b);
  }
  for (let i = 0; i < track.sampleCount; i += 4) {
    const s = track.S(i);
    if (track.onBridge(s)) continue;
    for (const side of [-1, 1]) {
      for (let j = 0; j < 8; j++) {
        const p = track.surf(s, side * (s.hw + 6.9 + random() ** 1.8 * 31)).addScaledVector(s.tan, random() * 7);
        if (track.nearestXZ(p.x, p.z, 18) < s.hw + 6.3 || clearings.some(([a, r]) => Math.hypot(p.x - a.x, p.z - a.z) < r * .76)) continue;
        const ravine = Math.abs(p.z) < 179 && track.creekDistance(p.x, p.z) < 11;
        p.y = track.heightAt(p.x, p.z);
        if (ravine) continue;
        const cover = groveCover(p.x, p.z);
        const points = [];
        const size = .27 + .88 * random() ** 1.6;
        for (let k = 0; k < 7; k++) {
          const angle = random() * Math.PI * 2;
          const dx = Math.cos(angle), dz = Math.sin(angle);
          const width = .045 + .051 * random(), base = .10 + .33 * random();
          const h = size * (.34 + .87 * random()), lean = h * (.22 + .53 * random());
          const x = p.x + dx * base, z = p.z + dz * base;
          points.push(x - dz * width, p.y - .06, z + dx * width, x + dz * width, p.y - .06, z - dx * width,
            x + dx * lean, p.y + h, z + dz * lean);
        }
        if (cover < .8 || random() < .35) triangles(p.x, p.z, points, colors[Math.floor(random() * 5)]);
        const scatter = [];
        for (let k = 0; k < 5 + cover * 5; k++) {
          const x = p.x + random() * 3.2 - 1.6, z = p.z + random() * 3.2 - 1.6;
          const angle = random() * Math.PI * 2;
          const h = .07 + random() * .14, w = .05 + random() * .12;
          const dx = Math.cos(angle) * w, dz = Math.sin(angle) * w;
          const ex = -Math.sin(angle) * h, ez = Math.cos(angle) * h;
          const low = track.heightAt(x - dx, z - dz) + .043, high = track.heightAt(x + dx, z + dz) + .043;
          const a = track.heightAt(x + ex, z + ez) + .043, b = track.heightAt(x - ex, z - ez) + .043;
          scatter.push(x - dx, low, z - dz, x + ex, a, z + ez, x + dx, high, z + dz,
            x - dx, low, z - dz, x + dx, high, z + dz, x - ex, b, z - ez);
        }
        triangles(p.x, p.z, scatter, colors[5 + Math.floor(random() * 3)]);
      }
    }
  }
  for (const { p, c } of patches.values()) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
    geometry.computeVertexNormals();
    const mesh = new THREE.Mesh(geometry, material);
    mesh.receiveShadow = true;
    mesh.userData.noBatch = true;
    group.add(mesh);
  }
}
