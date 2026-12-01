import * as THREE from 'three';
import { canvasTexture, seededRandom } from './glacierTrack.js';

const TAU = Math.PI * 2;

export function leafMaterial() {
  const texture = canvasTexture(192, 192, (ctx, w, h) => {
    const rng = seededRandom(705);
    const colors = ['#a0a492', '#d9dcc7', '#c4c9ae', '#f2f2e1', '#b1b69b', '#e2e5c9'];
    ctx.clearRect(0, 0, w, h);
    for (let cluster = 0; cluster < 18; cluster++) {
      const direction = cluster * 2.399;
      const radius = 9 + Math.sqrt(cluster / 18) * 65;
      const x = w * .50 + Math.cos(direction) * radius;
      const y = h * .50 + Math.sin(direction) * radius * .94;
      for (let i = 0; i < 37; i++) {
        const a = rng() * TAU, r = Math.sqrt(rng()) * (15 + 10 * rng());
        const px = x + Math.cos(a) * r, py = y + Math.sin(a) * r;
        const length = 2.5 + rng() * 4.2;
        ctx.beginPath();
        ctx.ellipse(px, py, length, length * (.35 + .2 * rng()), direction + a * .43, 0, TAU);
        ctx.fillStyle = colors[Math.floor(rng() * colors.length)];
        ctx.fill();
      }
    }
  });
  texture.anisotropy = 4;
  return new THREE.MeshStandardMaterial({
    map: texture, roughness: 1, alphaTest: .35, side: THREE.DoubleSide,
    emissive: '#222815', emissiveIntensity: .44,
  });
}

export function leafSpray(planes) {
  const positions = [], uv = [], indices = [];
  for (let i = 0; i < planes; i++) {
    const yaw = i * Math.PI / planes;
    const right = new THREE.Vector3(Math.cos(yaw), 0, Math.sin(yaw));
    const rise = new THREE.Vector3(-Math.sin(yaw) * .43, .90, Math.cos(yaw) * .43);
    const origin = new THREE.Vector3(Math.sin(yaw) * .12, (i - 1) * .16, -Math.cos(yaw) * .12);
    for (const [u, v] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      positions.push(...origin.clone().addScaledVector(right, u).addScaledVector(rise, v).toArray());
      uv.push((u + 1) * .5, (v + 1) * .5);
    }
    const start = i * 4;
    indices.push(start, start + 1, start + 2, start + 2, start + 1, start + 3);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}
