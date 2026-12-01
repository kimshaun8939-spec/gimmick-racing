import * as THREE from 'three';
import { box, frame } from './harborKit.js';

// The beach runs almost straight east. Project its seaward palms inland, as the sun does.
export function bakeBeachShadows(sites, palmGeometry, track) {
  const canvas = document.createElement('canvas');
  canvas.width = 2048;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const x0 = -400, z0 = 204, width = 830, depth = 65;
  const p = new THREE.Vector3();
  const dummy = new THREE.Object3D();
  const variants = [0, 1, 2].map(variant => palmGeometry(variant, false));
  ctx.fillStyle = '#fff';
  for (const site of sites) {
    if (site.z < 235 || site.z > 269 || site.x < x0 - 10 || site.x > 400) continue;
    const road = track.nearestWithin(site.x, site.z, 46);
    if (!road || road.pos.z < 224 || road.tan.x < .85) continue;
    dummy.position.set(site.x, site.y, site.z);
    dummy.rotation.y = site.angle;
    dummy.scale.set(site.size * site.width, site.size, site.size * site.width);
    dummy.updateMatrix();
    const vertices = variants[site.variant].attributes.position;
    // Draw each palm as a single path so leaflets don't darken the overlap twice.
    ctx.beginPath();
    for (let i = 0; i < vertices.count; i++) {
      p.fromBufferAttribute(vertices, i).applyMatrix4(dummy.matrix);
      const h = Math.max(0, p.y - road.pos.y);
      const x = (p.x + h * .64 - x0) / width * canvas.width;
      const y = (p.z - h * .55 - z0) / depth * canvas.height;
      if (i % 3 === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
      if (i % 3 === 2) ctx.closePath();
    }
    ctx.fill();
  }
  for (const geometry of variants) geometry.dispose();
  const map = new THREE.CanvasTexture(canvas);
  map.flipY = false;
  track.setBeachShadows(map, new THREE.Vector4(x0, z0, width, depth));
}

export function addBeachReflectors(track, parent) {
  const body = new THREE.MeshStandardMaterial({ color: '#e6dfc9', roughness: .75 });
  const label = new THREE.MeshStandardMaterial({ color: '#285958', roughness: .8 });
  const reflector = new THREE.MeshBasicMaterial({ color: '#ffd392' });
  for (let m = 34; m < 557; m += 28) {
    const s = track.sampleAt(m / track.length);
    const yaw = Math.atan2(-s.tan.x, -s.tan.z);
    for (const side of [-1, 1]) {
      const p = track.surf(s, side * (s.hw + 1.88));
      const post = frame(parent, p.x, track.heightAt(p.x, p.z), p.z, yaw);
      box(post, body, 0, .49, 0, .16, 1.06, .20);
      box(post, label, 0, .91, .106, .162, .18, .029);
      box(post, reflector, 0, .927, .127, .084, .085, .022);
    }
  }
}
