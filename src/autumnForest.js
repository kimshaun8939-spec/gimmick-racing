import * as THREE from 'three';
import { autumnField } from './autumnGround.js';
import { canvasTexture, seededRandom } from './glacierTrack.js';
import { groveCover } from './autumnRelief.js';

const tau = Math.PI * 2;
const crownColors = ['#a43d28', '#b4482b', '#cc622c', '#d28239', '#c99b40', '#a38b43', '#747145', '#535f3b'];

function leafAtlas() {
  const random = seededRandom(7324);
  return canvasTexture(256, 256, ctx => {
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, 16, 16);
    // Uneven, overlapping leaf sprays leave small gaps through the crown.
    const clusters = [[146, 136, 33], [92, 132, 30], [116, 85, 29], [151, 51, 34],
      [185, 85, 27], [205, 136, 33], [172, 176, 30], [110, 174, 32], [151, 209, 26]];
    for (const [cx, cy, radius] of clusters) {
      for (let i = 0; i < 66; i++) {
        const a = random() * tau, r = Math.sqrt(random()) * radius;
        const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r;
        const size = 3 + random() * 7;
        const shade = Math.round(157 + 98 * random());
        ctx.setTransform(Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a), x, y);
        ctx.fillStyle = `rgb(${shade},${shade},${shade})`;
        ctx.beginPath();
        ctx.moveTo(0, size * .67);
        ctx.lineTo(-size * .13, size * .27);
        ctx.lineTo(-size * .65, size * .14);
        ctx.lineTo(-size * .42, -size * .14);
        ctx.lineTo(-size * .49, -size * .53);
        ctx.lineTo(-size * .14, -size * .36);
        ctx.lineTo(0, -size);
        ctx.lineTo(size * .19, -size * .39);
        ctx.lineTo(size * .51, -size * .54);
        ctx.lineTo(size * .42, -size * .10);
        ctx.lineTo(size * .65, size * .14);
        ctx.lineTo(size * .17, size * .28);
        ctx.closePath();
        ctx.fill();
      }
    }
    ctx.resetTransform();
  });
}

function mapleGeometry(variant, far) {
  const positions = [], colors = [], uvs = [];
  const white = new THREE.Color(), color = new THREE.Color(), up = new THREE.Vector3(0, 1, 0);
  const random = seededRandom(677 + 17 * variant);
  const vector = (x, y, z) => new THREE.Vector3(x, y, z);
  function vertex(p, uv, tint) {
    positions.push(p.x, p.y, p.z);
    uvs.push(...uv);
    colors.push(tint.r, tint.g, tint.b);
  }
  function branch(a, b, r, tip) {
    const shaft = b.clone().sub(a);
    const ring = new THREE.CylinderGeometry(tip, r, shaft.length(), far ? 3 : 4, 1, true);
    ring.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, shaft.normalize()));
    ring.translate(...a.clone().lerp(b, .5).toArray());
    const p = ring.getAttribute('position');
    for (const index of ring.index.array) vertex(vector().fromBufferAttribute(p, index), [.026, .976], white);
    ring.dispose();
  }
  function spray(centre, angle, tilt, width, length, light) {
    const across = vector(Math.cos(angle), 0, Math.sin(angle));
    const along = vector(-Math.sin(angle) * Math.cos(tilt), Math.sin(tilt), Math.cos(angle) * Math.cos(tilt));
    const p = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) =>
      centre.clone().addScaledVector(across, x * width).addScaledVector(along, y * length));
    const uv = [[.145, .04], [.99, .04], [.99, .97], [.145, .97]];
    color.setScalar(light);
    for (const i of [0, 1, 2, 0, 2, 3]) vertex(p[i], uv[i], color);
  }
  const lean = (variant - 1.5) * .042;
  const foot = vector(0, -.018, 0), fork = vector(lean * .35, .30, -.018), crown = vector(lean, .74, .035);
  if (far) branch(foot, crown, .027, .004);
  else {
    branch(foot, fork, .029, .021);
    branch(fork, crown, .022, .004);
  }
  const limbs = far ? 6 : 9;
  for (let i = 0; i < limbs; i++) {
    const a = i * 2.39996 + variant * .61;
    const h = i / (limbs - 1), reach = (.34 + .1 * random()) * (1 - h * .52);
    const root = fork.clone().lerp(crown, h * .77);
    const elbow = root.clone().add(vector(Math.cos(a) * reach * .53, .14 + .04 * random(), Math.sin(a) * reach * .53));
    const tip = vector(Math.cos(a) * reach + lean, .52 + h * .42 + .07 * random(), Math.sin(a) * reach);
    if (!far) {
      branch(root, elbow, .0115 * (1 - .38 * h), .006);
      branch(elbow, tip, .006, .002);
      const twig = elbow.clone().lerp(tip, .68).add(vector(-Math.sin(a) * .138, .076, Math.cos(a) * .138));
      branch(elbow, twig, .005, .0018);
      spray(twig, a - .64, .57, .137, .141, .74 + h * .18);
    }
    const size = far ? .265 : .206;
    spray(tip, a, (far ? .72 : .54) + random() * .33, size, size * 1.12, .81 + h * .24);
    if (!far) spray(tip, a + 1.35, 1.06, size * .94, size * .86, .73 + h * .25);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  return geo;
}

export function buildAutumnForest(track, group, clearings) {
  const random = seededRandom(132371);
  const patches = new Map(), colors = crownColors.map(c => new THREE.Color(c));
  const atlas = leafAtlas();
  atlas.anisotropy = 4;
  const material = new THREE.MeshBasicMaterial({ map: atlas, vertexColors: true, side: THREE.DoubleSide, alphaTest: .42 });
  material.onBeforeCompile = shader => {
    shader.vertexShader = 'varying vec3 treeLocal;\n' + shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\ntreeLocal = position;');
    shader.fragmentShader = 'varying vec3 treeLocal;\n' + shader.fragmentShader.replace('#include <alphatest_fragment>', `
      #include <alphatest_fragment>
      float bark = .74 + .19 * sin(treeLocal.x * 627. + treeLocal.z * 509. + sin(treeLocal.y * 48.) * 2.1);
      vec3 wood = vec3(.122,.076,.036) * bark;
      float crownLight = .59 + .49 * smoothstep(.38,1.02,treeLocal.y);
      diffuseColor.rgb = mix(wood,diffuseColor.rgb * crownLight,step(.10,vMapUv.x));
    `);
  };
  material.customProgramCacheKey = () => 'autumn-maple-sprays';
  const variants = Array.from({ length: 4 }, (_, i) => [mapleGeometry(i, false), mapleGeometry(i, true)]);
  function plant(x, z, height, widen, near) {
    if (track.creekDistance(x, z) < 23 && Math.abs(z + 10) < 180) return;
    if (clearings.some(([p, r]) => Math.hypot(p.x - x, p.z - z) < r)) return;
    const y = track.heightAt(x, z);
    const key = `${Math.floor((x + 49) / 143)},${Math.floor((z + 22) / 143)}`;
    if (!patches.has(key)) patches.set(key, []);
    const field = autumnField(x + 14, z - 39, 79) * .72 + autumnField(x, z, 25) * .28;
    const hue = THREE.MathUtils.clamp(Math.floor((field * .76 + random() * .28) * colors.length), 0, colors.length - 1);
    const color = colors[hue].clone().multiplyScalar(.75 + random() * .45);
    patches.get(key).push({ x, y, z, height, widen, near, color, yaw: random() * tau });
  }
  function valleySide(s, side) {
    const distance = s.hw + 31;
    const x = s.pos.x + side * s.right.x * distance, z = s.pos.z + side * s.right.z * distance;
    return track.heightAt(x, z) < s.pos.y - 9;
  }
  for (let i = 0; i < track.sampleCount; i += 5) {
    const s = track.S(i);
    for (const side of [-1, 1]) {
      const lee = valleySide(s, side);
      const opening = lee && ((s.t > .306 && s.t < .452) || (s.t > .53 && s.t < .825));
      for (const row of [0, 1]) {
        if (random() < (opening ? .91 : row === 0 ? .28 : .16)) continue;
        const p = track.surf(s, side * (s.hw + (row === 0 ? 11.5 : 24) + random() * (row === 0 ? 9 : 13)));
        if (track.nearestXZ(p.x, p.z, 18) < 17.5) continue;
        const stature = 7 + random() ** 1.2 * 14;
        plant(p.x, p.z, opening ? stature * .52 : stature, .68 + random() * .44, true);
      }
    }
  }
  for (let z = -808; z <= 202; z += 9.5) for (let x = -713; x <= 654; x += 9.5) {
    const px = x + random() * 9.5, pz = z + random() * 9.5;
    const density = groveCover(px, pz);
    if (random() > .07 + density * .88) continue;
    const dist = track.nearestXZ(px, pz, 40);
    if (dist < 31) continue;
    const y = track.heightAt(px, pz);
    if (y < -63 && random() < .64) continue;
    const height = 7 + random() ** 1.25 * 14.2;
    plant(px, pz, height, .74 + random() * .44, dist < 40);
  }
  const matrix = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Quaternion(), scale = new THREE.Vector3();
  const axis = new THREE.Vector3(0, 1, 0);
  let variant = 0;
  for (const list of patches.values()) {
    const cx = list.reduce((sum, t) => sum + t.x, 0) / list.length;
    const cz = list.reduce((sum, t) => sum + t.z, 0) / list.length;
    const lod = new THREE.LOD();
    lod.position.set(cx, 0, cz);
    lod.userData.noBatch = true;
    const geo = variants[variant++ % variants.length];
    const roadside = list.some(tree => tree.near);
    for (const detail of roadside ? [0, 1] : [1]) {
      const mesh = new THREE.InstancedMesh(geo[detail], material, list.length);
      for (const [i, t] of list.entries()) {
        p.set(t.x - cx, t.y - .18, t.z - cz);
        q.setFromAxisAngle(axis, t.yaw);
        scale.set(t.height * t.widen, t.height, t.height * t.widen);
        mesh.setMatrixAt(i, matrix.compose(p, q, scale));
        mesh.setColorAt(i, t.color);
      }
      mesh.computeBoundingSphere();
      lod.addLevel(mesh, detail && roadside ? 128 : 0);
    }
    lod.addLevel(new THREE.Group(), 640);
    group.add(lod);
  }
}
