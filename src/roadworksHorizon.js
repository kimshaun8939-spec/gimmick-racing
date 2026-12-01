import * as THREE from 'three';
import { rndSeed, TURN } from './roadworksKit.js';

export function buildRoadworksSky(root) {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1500, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, toneMapped: false,
    vertexShader: `varying vec3 direction;
      void main() {
        direction = position;
        gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.);
      }`,
    fragmentShader: `varying vec3 direction;
      float hash(vec2 p) {
        p = fract(p * vec2(.1031, .11369));
        p += dot(p, p.yx + 19.19);
        return fract(p.x * p.y);
      }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3. - 2. * f);
        return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x),
          mix(hash(i + vec2(0., 1.)), hash(i + 1.), f.x), f.y);
      }
      void main() {
        vec3 v = normalize(direction);
        float h = max(v.y, 0.);
        vec3 color = mix(vec3(.58, .68, .75), vec3(.10, .28, .50), 1. - exp(-h * 2.65));
        float sun = max(0., dot(v, normalize(vec3(-.44, .51, -.74))));
        color += vec3(.22, .165, .088) * pow(sun, 19.);
        float cover = 0.;
        if (h > .035) {
          vec2 cloudPoint = v.xz / (h + .24) * vec2(1.28, 1.88) + vec2(14.2, 7.5);
          float cloud = .53 * noise(cloudPoint) + .26 * noise(cloudPoint * 2.13 + 3.1)
            + .14 * noise(cloudPoint * 4.4 - 4.8) + .07 * noise(cloudPoint * 9.1);
          cover = smoothstep(.45, .72, cloud)
            * smoothstep(.035, .16, h) * (1. - .35 * smoothstep(.45, .87, h));
          vec3 cloudColor = mix(vec3(.60, .68, .74), vec3(.91, .91, .87), smoothstep(.46, .74, cloud));
          color = mix(color, cloudColor, cover * .83);
        }
        color += vec3(.74, .65, .50) * smoothstep(.99965, .99982, sun) * (1. - .6 * cover);
        gl_FragColor = vec4(color, 1.);
        #include <colorspace_fragment>
      }`,
  }));
  mesh.name = 'Roadworks sky and high clouds';
  mesh.frustumCulled = false;
  mesh.renderOrder = -100;
  mesh.userData.noBatch = true;
  root.add(mesh);
}

function mountainRange(root, radius, far) {
  const rng = rndSeed(far ? 618 : 2009);
  const count = 168;
  const positions = [], colors = [], indices = [];
  const haze = new THREE.Color(far ? '#b1c1cc' : '#a5b5bc');
  const upper = new THREE.Color(far ? '#778f9f' : '#687f88');
  const face = new THREE.Color();
  for (let i = 0; i <= count; i++) {
    const a = i / count * TURN;
    const variation = i === count ? 0 : rng() - .5;
    const massif = .52 + .23 * Math.cos(a * 3 + .95) + .16 * Math.sin(a * 5 - .5);
    const peaks = .49 + .22 * Math.sin(a * 11 + radius) + .13 * Math.cos(a * 17);
    const ridge = 27 + (far ? 235 : 160) * (massif * .59 + peaks * .41 + variation * .20);
    const foot = radius + 95 * Math.sin(a * 4);
    for (const [r, y, tone] of [[foot - 200, -24, 0], [foot - 104, ridge * .32, .33],
      [foot - 54, ridge * .62, .59], [foot + 21 * Math.cos(a * 13), ridge, .86]]) {
      positions.push(Math.cos(a) * r, y, Math.sin(a) * r);
      face.copy(haze).lerp(upper, tone + variation * tone * .24);
      colors.push(face.r, face.g, face.b);
    }
    if (i === count) continue;
    for (let row = 0; row < 3; row++) {
      const j = i * 4 + row;
      indices.push(j, j + 4, j + 1, j + 1, j + 4, j + 5);
    }
  }
  // The last column shares the same profile as the first at the wraparound.
  positions.splice(-12, 12, ...positions.slice(0, 12));
  colors.splice(-12, 12, ...colors.slice(0, 12));
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({
    vertexColors: true, side: THREE.DoubleSide, fog: false, toneMapped: false,
  }));
  mesh.name = far ? 'Distant mountain ridges' : 'Foothills through haze';
  mesh.userData.noBatch = true;
  root.add(mesh);
}

function distantCity(root, track) {
  const rng = rndSeed(17209);
  const buildings = [];
  const palette = ['#91a3aa', '#a7b1b1', '#879da6', '#9ca9ac', '#adb5b3'].map(value => new THREE.Color(value));
  const air = new THREE.Color('#c4cdd0');
  for (const [heading, count, spread, distance] of [[-1.28, 49, .92, 690], [-2.31, 42, .75, 720],
    [-3.03, 32, .74, 735], [2.28, 37, .78, 760]]) {
    for (let i = 0; i < count; i++) {
      const a = heading + (rng() - .5) * spread, r = distance + rng() * 270;
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      const y = track.heightAt(x, z) - 1.8;
      const w = 10 + rng() * 20, d = 12 + rng() * 21;
      const height = 9 + rng() ** 1.8 * (i % 8 === 0 ? 100 : 56);
      const angle = (rng() - .5) * .45;
      const paint = palette[i % palette.length].clone().lerp(air, .39 + (r - distance) / 1200);
      buildings.push([x, y + height / 2, z, w, height, d, angle, paint]);
      if (height > 40 && i % 3 !== 0) {
        const top = 3 + rng() * 12;
        buildings.push([x, y + height + top / 2, z, w * .66, top, d * .64, angle, paint]);
      }
    }
  }
  const geometry = new THREE.BoxGeometry();
  const normal = geometry.getAttribute('normal');
  const tint = [];
  for (let i = 0; i < normal.count; i++) {
    const value = .86 + .10 * normal.getY(i) - .07 * normal.getX(i) + .06 * normal.getZ(i);
    tint.push(value, value, value);
  }
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(tint, 3));
  const mesh = new THREE.InstancedMesh(geometry, new THREE.MeshBasicMaterial({
    vertexColors: true, fog: false, toneMapped: false,
  }), buildings.length);
  mesh.name = 'Distant city blocks';
  mesh.userData.noBatch = true;
  const dummy = new THREE.Object3D();
  buildings.forEach(([x, y, z, w, h, d, angle, paint], i) => {
    dummy.position.set(x, y, z);
    dummy.scale.set(w, h, d);
    dummy.rotation.y = angle;
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
    mesh.setColorAt(i, paint);
  });
  mesh.computeBoundingSphere();
  root.add(mesh);
}

export function buildRoadworksHorizon(root, track) {
  mountainRange(root, 1875, true);
  mountainRange(root, 1420, false);
  distantCity(root, track);
}
