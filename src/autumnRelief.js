import * as THREE from 'three';
import { autumnField, autumnGroundMaterial } from './autumnGround.js';

const { lerp, smoothstep } = THREE.MathUtils;
const hills = [
  [430, -142, 71, 70, 83],
  [257, -194, 62, 48, 93],
  [475, -377, 128, 126, 128],
  [252, -578, 162, 115, 171],
  [18, -626, 146, 167, 198],
  [-240, -580, 150, 155, 173],
  [-544, -380, 109, 197, 136],
  [-580, -75, 89, 143, 105],
  [542, 85, 113, 76, 91],
  [-76, -153, 152, 83, 28],
];

export const autumnGroundBounds = { x0: -610, z0: -650, step: 6, nx: 204, nz: 150 };

export function autumnRelief(x, z) {
  let high = 0, adjoining = 0;
  for (const [cx, cz, rx, rz, height] of hills) {
    const distance = ((x - cx) / rx) ** 2 + ((z - cz) / rz) ** 2;
    if (distance > 8) continue;
    const rise = height * Math.exp(-distance);
    if (rise > high) { adjoining = high; high = rise; }
    else adjoining = Math.max(adjoining, rise);
  }
  const ribs = 5.9 * Math.sin(x * .022 + z * .035) * Math.cos(z * .028 - x * .011) +
    2.6 * Math.sin(x * .078 - z * .051) + 1.2 * Math.cos(x * .139 + z * .103);
  const basin = -71 + 50 * smoothstep(z, -242, -57) * (1 - .30 * smoothstep(z, 30, 220));
  return basin + high + .21 * adjoining + ribs * (.33 + .67 * smoothstep(high, 8, 100));
}

// The same large patches set forest density and tint the ground beneath the canopy.
export function groveCover(x, z) {
  const sweep = autumnField(x + 128, z - 57, 144) * .57 + autumnField(x - 72, z + 82, 46) * .30 + autumnField(x, z, 15) * .13;
  return smoothstep(sweep, .25, .72);
}

export function groundColor(target, x, z, y, slope) {
  const cover = groveCover(x, z);
  const litterBeds = autumnField(x + 78, z + 27, 31) * .56 + autumnField(x, z - 51, 11) * .44;
  const wet = autumnField(x - 80, z + 14, 64);
  const exposed = smoothstep(slope, .38, .89) * (.53 + .38 * autumnField(x - 21, z, 32));
  target.copy(grass).lerp(litter, .24 + .62 * litterBeds)
    .lerp(shade, cover * .44).lerp(slate, exposed)
    .lerp(moss, smoothstep(wet, .32, .78) * (.31 + .19 * (1 - smoothstep(y, 5, 56))));
  return target;
}
const grass = new THREE.Color('#606048'), litter = new THREE.Color('#92623d');
const shade = new THREE.Color('#4c4432'), slate = new THREE.Color('#818077');
const moss = new THREE.Color('#555f35');
const valleyAir = new THREE.Color('#8e735e');

// A coarse extension follows the same ridges outside the driveable terrain.
export function extendAutumnRelief(track, group) {
  const { x0, z0, step, nx, nz } = autumnGroundBounds;
  const x1 = x0 + nx * step, z1 = z0 + nz * step;
  const cx = (x0 + x1) * .5, cz = (z0 + z1) * .5;
  const border = [];
  for (let i = 0; i < nx; i++) border.push([x0 + i * step, z0]);
  for (let i = 0; i < nz; i++) border.push([x1, z0 + i * step]);
  for (let i = 0; i < nx; i++) border.push([x1 - i * step, z1]);
  for (let i = 0; i < nz; i++) border.push([x0, z1 - i * step]);
  const p = [], c = [], indices = [], color = new THREE.Color(), rows = 12;
  for (let j = 0; j <= rows; j++) {
    const t = j / rows, reach = 423 * t;
    for (const [bx, bz] of border) {
      const x = bx + (bx - cx) / (x1 - cx) * reach, z = bz + (bz - cz) / (z1 - cz) * reach;
      const height = j === 0 ? track.heightAt(x, z) : autumnRelief(x, z);
      const y = lerp(height, -112.4, smoothstep(t, .41, 1));
      const slope = j === 0 ? .2 : Math.abs(autumnRelief(x + 4, z + 4) - height) / 5.657;
      groundColor(color, x, z, y, slope);
      color.lerp(valleyAir, .73 * smoothstep(t, .20, .98));
      p.push(x, y - (j === 0 ? .04 : 0), z);
      c.push(color.r, color.g, color.b);
    }
  }
  const n = border.length;
  for (let j = 0; j < rows; j++) for (let i = 0; i < n; i++) {
    const a = j * n + i, b = j * n + (i + 1) % n;
    indices.push(a, b, a + n, b, b + n, a + n);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const terrain = new THREE.Mesh(geo, autumnGroundMaterial());
  terrain.userData.noBatch = true;
  group.add(terrain);
}
