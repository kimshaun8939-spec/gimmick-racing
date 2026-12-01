import * as THREE from 'three';
import { seededRandom } from './glacierTrack.js';
import { reefTime } from './reefTrack.js';

const TAU = Math.PI * 2;
const tint = value => new THREE.Color(value);
const vector = (x, y, z) => new THREE.Vector3(x, y, z);

// A regular grid for curved shells, soft bodies and leaf surfaces.
function surface(rows, cols, sample) {
  const positions = [], colors = [], uv = [], indices = [];
  for (let row = 0; row <= rows; row++) {
    for (let col = 0; col <= cols; col++) {
      const u = col / cols, v = row / rows;
      const [x, y, z, c] = sample(u, v);
      positions.push(x, y, z);
      colors.push(c.r, c.g, c.b);
      uv.push(u, v);
      if (row < rows && col < cols) {
        const i = row * (cols + 1) + col, j = i + cols + 1;
        indices.push(i, i + 1, j, i + 1, j + 1, j);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function combine(parts) {
  const attributes = { position: [], normal: [], color: [], uv: [] };
  const indices = [];
  let start = 0;
  for (const geometry of parts) {
    for (const key of Object.keys(attributes)) {
      for (const value of geometry.attributes[key].array) attributes[key].push(value);
    }
    for (const index of geometry.index.array) indices.push(start + index);
    start += geometry.attributes.position.count;
    geometry.dispose();
  }
  const geometry = new THREE.BufferGeometry();
  for (const [key, array] of Object.entries(attributes)) {
    geometry.setAttribute(key, new THREE.Float32BufferAttribute(array, key === 'uv' ? 2 : 3));
  }
  geometry.setIndex(indices);
  return geometry;
}

function coloredMaterial(extra) {
  return new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: .72, ...extra });
}

function coralFan() {
  const base = tint('#9d5369'), outer = tint('#ffcaca'), vein = tint('#cb7775');
  const sheet = surface(7, 18, (u, v) => {
    const a = (u - .5) * 2.37;
    const rim = 1 + .075 * Math.sin(u * 39) + .038 * Math.cos(u * 82);
    const r = v * rim;
    return [Math.sin(a) * r * 1.36, .12 + Math.cos(a) * r + v * .28,
      .17 * Math.sin(a * 4 + v * 2) * v + v * v * .13, base.clone().lerp(outer, v)];
  });
  const stem = surface(3, 7, (u, v) => {
    const a = TAU * u, r = .10 - .051 * v;
    return [Math.cos(a) * r, v * .41, Math.sin(a) * r, vein];
  });
  return combine([sheet, stem]);
}

function fanMaterial() {
  const material = coloredMaterial({ emissive: '#58334e', emissiveIntensity: .19, alphaTest: .44 });
  material.forceSinglePass = true;
  material.onBeforeCompile = shader => {
    shader.vertexShader = 'varying vec2 fanUV;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nfanUV = uv;');
    shader.fragmentShader = 'varying vec2 fanUV;\n' +
      shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
        vec2 mesh = vec2(fanUV.x*28.+1.6*sin(fanUV.y*8.+fanUV.x*11.),
          fanUV.y*19.+.55*cos(fanUV.x*77.+fanUV.y*5.));
        vec2 edge = abs(fract(mesh+.5)-.5);
        float net = 1.-smoothstep(.05,.22,min(edge.x,edge.y));
        float ribs = 1.-smoothstep(.039,.13,abs(fract(fanUV.x*9.+.22*sin(fanUV.y*5.)+.5)-.5));
        float rim = smoothstep(.94,.99,fanUV.y);
        float near = (1.-smoothstep(.18,.72,max(fwidth(mesh.x),fwidth(mesh.y)))) *
          smoothstep(.15,.51,fanUV.y)*(1.-rim);
        diffuseColor.rgb *= 1.+near*(.34*ribs-.29*net);
        diffuseColor.a *= 1.-near*(1.-max(ribs,net))*.69;
      `);
  };
  material.customProgramCacheKey = () => 'reef-fan';
  return material;
}

function brainCoral() {
  const warm = tint('#d49355'), light = tint('#f9cc8b');
  return surface(9, 16, (u, v) => {
    const a = u * TAU, b = v * Math.PI * .76;
    const r = Math.sin(b) * (1 + .045 * Math.sin(a * 7 + b * 2));
    const x = Math.cos(a) * r, y = Math.cos(b), z = Math.sin(a) * r;
    const groove = .5 + .5 * Math.sin(13 * x + 9 * z + 3.9 * Math.sin(6 * z - y * 4) + 2 * Math.cos(8 * x + y * 2));
    const detail = 1 - .06 * Math.pow(groove, 2);
    return [x * detail, (.52 + y * .48) * detail, z * detail,
      light.clone().lerp(warm, .17 + groove * .76)];
  });
}

function brainMaterial() {
  const mat = coloredMaterial({ emissive: '#523626', emissiveIntensity: .24 });
  mat.onBeforeCompile = shader => {
    shader.vertexShader = 'varying vec3 brainPosition;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nbrainPosition = position;');
    shader.fragmentShader = 'varying vec3 brainPosition;\n' +
      shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
        vec3 p = brainPosition;
        float fold = 24.*p.x+16.*p.z+4.*sin(6.*p.z-9.*p.y)+2.2*cos(9.*p.x+5.*p.y);
        float groove = smoothstep(.67,.96,cos(fold))*(1.-smoothstep(.38,2.5,fwidth(fold)));
        diffuseColor.rgb *= 1.-groove*.49;
      `);
  };
  mat.customProgramCacheKey = () => 'reef-brain';
  return mat;
}

function anemone() {
  const rand = seededRandom(95);
  const base = tint('#914c66'), mid = tint('#cd6977'), tip = tint('#ffbaaf');
  const cup = surface(5, 14, (u, v) => {
    const a = u * TAU, r = .47 + .25 * Math.sin(v * 2.45);
    return [Math.cos(a) * r, v * .36, Math.sin(a) * r, base.clone().lerp(mid, v)];
  });
  const tentacles = Array.from({ length: 13 }, (_, i) => {
    const a = i * 2.39996, r = .10 + .53 * Math.sqrt(i / 13);
    const h = .39 + .46 * rand(), curl = .33 + .28 * rand(), phase = rand() * TAU;
    return surface(6, 4, (u, v) => {
      const angle = u * TAU;
      const radius = (.054 + .018 * Math.sin(v * Math.PI)) * (1 - .96 * v ** 5);
      const reach = r + Math.sin(v * 1.72) * curl;
      return [Math.cos(a) * reach + Math.cos(angle) * radius + Math.sin(v * 3 + phase) * v * .12,
        .33 + Math.sin(v * 2.48) * h, Math.sin(a) * reach + Math.sin(angle) * radius,
        mid.clone().lerp(tip, v ** .7)];
    });
  });
  return combine([cup, ...tentacles]);
}

function kelp() {
  const rand = seededRandom(715), dark = tint('#215748'), light = tint('#89bb63');
  const leaves = Array.from({ length: 8 }, (_, i) => {
    const a = i * 2.39996, h = .45 + rand() * .55, reach = .25 + rand() * .65;
    const width = .22 + rand() * .23;
    return surface(8, 2, (u, v) => {
      const r = .12 + reach * v * v;
      const twist = a + .32 * Math.sin(v * 5 + i);
      const blade = (u - .5) * width * (Math.sin(v * Math.PI) ** .74) * (1 + .18 * Math.sin(v * 25));
      return [Math.cos(twist) * r - Math.sin(twist) * blade, v * h + .04 * Math.sin(u * Math.PI) * v,
        Math.sin(twist) * r + Math.cos(twist) * blade,
        dark.clone().lerp(light, .14 + v * .59 + .18 * Math.sin(u * Math.PI))];
    });
  });
  return combine(leaves);
}

function movingMaterial(key, motion, extra) {
  const material = coloredMaterial(extra);
  material.onBeforeCompile = shader => {
    shader.uniforms.reefTime = reefTime;
    shader.vertexShader = 'uniform float reefTime;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\n' + motion);
  };
  material.customProgramCacheKey = () => 'reef-life-' + key;
  return material;
}

export function reefPlants() {
  return [
    [coralFan(), fanMaterial()],
    [brainCoral(), brainMaterial()],
    [anemone(), coloredMaterial({ emissive: '#54243f', emissiveIntensity: .24 })],
    [kelp(), movingMaterial('kelp', `
      float phase = reefTime*.86 + instanceMatrix[3].x*.13 + instanceMatrix[3].z*.19;
      transformed.x += transformed.y*transformed.y * sin(phase + transformed.y*2.9)*.21;
      transformed.z += transformed.y * cos(phase + transformed.y*2.)*.13;
    `, { emissive: '#273d24', emissiveIntensity: .20 })],
  ];
}

function fishGeometry() {
  const silver = tint('#b7dad0'), back = tint('#427a91'), gold = tint('#cbbb74'), dark = tint('#305160');
  const body = surface(6, 7, (u, v) => {
    const a = TAU * u, x = v * 1.76 - .86;
    const r = (Math.sin(Math.PI * v) ** .79) * (.40 + .73 * v);
    const y = Math.cos(a) * r * .39, z = Math.sin(a) * r * .20;
    const stripe = THREE.MathUtils.smoothstep(y, .035, .13);
    const c = silver.clone().lerp(back, stripe).lerp(gold, Math.exp(-80 * Math.abs(y - .035)) * .57);
    return [x, y, z, c];
  });
  const tail = surface(1, 6, (u, v) => {
    const y = (u - .5) * 2;
    return [-.72 - v * (.35 + .22 * Math.abs(y)), y * (.036 + v * .32), 0,
      back.clone().lerp(gold, v * .78)];
  });
  const fins = [-1, 1].map(side => surface(1, 2, (u, v) =>
    [.27 - u * .58 - v * .55, -.026 - v * .17, side * (.103 + v * .32 * Math.sin(u * Math.PI)), dark]));
  return combine([body, tail, ...fins]);
}

export function addShoals(root, track) {
  const rand = seededRandom(9012);
  const schools = [
    [.043,-23,11,42,1.22], [.105,-26,9,56,1.22], [.128,29,15,33,.92],
    [.30,29,12,39,1.18], [.377,-24,15,50,1.02], [.414,25,9,32,.91],
    [.486,-23,9,52,1.12], [.540,24,13,63,1.22], [.612,-25,8,45,1.02],
    [.674,27,12,32,.95], [.916,-25,13,57,1.12], [.965,22,9,33,1.02],
  ];
  const geometry = fishGeometry();
  const material = movingMaterial('fish', `
    float phase = reefTime*6. + instanceMatrix[3].x*.38 + instanceMatrix[3].z*.22;
    transformed.z += pow(max(0.,.18-transformed.x),1.6)*sin(phase+transformed.x*2.9)*.16;
  `, { metalness: .17, roughness: .43, emissive: '#4b8291', emissiveIntensity: .27 });
  const item = new THREE.Object3D();
  const shoals = schools.map(([t, lat, height, count, size], j) => {
    const sample = track.sampleAt(t);
    const center = track.surf(sample, lat, height);
    const angle = Math.atan2(-sample.tan.z, sample.tan.x);
    const color = tint(j % 3 === 0 ? '#edcf9e' : '#b3eadf');
    const fish = Array.from({ length: count }, () => {
      const a = rand() * TAU, b = rand() * TAU, r = Math.cbrt(rand());
      return { x: Math.cos(a) * r * 14, y: Math.sin(a) * Math.sin(b) * r * 4.4,
        z: Math.sin(a) * Math.cos(b) * r * 4.7, size: size * (.66 + rand() * .7), phase: rand() * TAU };
    });
    return { fish, center, angle, color, phase: j * .91 };
  });
  // One draw for the straight, one for the dome district, and one for the reef.
  const regions = [shoals.slice(0,3).concat(shoals.slice(10)),
    shoals.slice(3,6), shoals.slice(6,10)].map(list => {
    const mesh = new THREE.InstancedMesh(geometry, material, list.reduce((sum, s) => sum + s.fish.length, 0));
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    const bounds = new THREE.Box3().setFromPoints(list.map(s => s.center)).expandByScalar(32);
    mesh.boundingSphere = bounds.getBoundingSphere(new THREE.Sphere());
    root.add(mesh);
    let index = 0;
    for (const { fish, color } of list) {
      for (let i = 0; i < fish.length; i++) mesh.setColorAt(index++, color);
    }
    return { mesh, list };
  });
  return time => {
    for (const { mesh, list } of regions) {
      let index = 0;
      for (const { fish, center, angle, phase } of list) {
        const a = time * .18 + phase, dx = -13 * Math.sin(a), dz = 6 * Math.cos(a);
        const yaw = Math.atan2(-dz, dx) + angle;
        const c = Math.cos(yaw), s = Math.sin(yaw);
        const along = 13 * Math.cos(a), across = 6 * Math.sin(a);
        const x = center.x + Math.cos(angle) * along + Math.sin(angle) * across;
        const z = center.z - Math.sin(angle) * along + Math.cos(angle) * across;
        for (const f of fish) {
          const bob = Math.sin(time * 1.09 + f.phase);
          item.position.set(x + c * f.x + s * f.z, center.y + f.y + bob * .50, z - s * f.x + c * f.z);
          item.rotation.set(.07 * bob, yaw + .13 * bob, .058 * Math.sin(a + f.phase));
          item.scale.setScalar(f.size);
          item.updateMatrix();
          mesh.setMatrixAt(index++, item.matrix);
        }
      }
      mesh.instanceMatrix.needsUpdate = true;
    }
  };
}

function rayGeometry() {
  const top = tint('#294550'), highlight = tint('#759292'), belly = tint('#c3cec0');
  const wings = [1, -1].map(side => surface(12, 20, (u, v) => {
    const spread = Math.sin(Math.PI * u) ** .63;
    const a = Math.PI * (v - .5);
    const x = 3 - u * (4.75 + 2.45 * Math.abs(Math.sin(a)) ** 1.84);
    const z = 7.5 * Math.sin(a) * spread;
    const thickness = Math.sin(Math.PI * u) ** .82 * Math.max(.02, 1 - (z / 7.5) ** 2) ** 2;
    const y = side * .57 * thickness * Math.abs(Math.cos(a)) - .11 * u * u;
    const spot = Math.exp(-75 * Math.abs(Math.sin(x * 3.8 + z * 1.1) * Math.cos(z * 4.27 - x * .8) - .73));
    const color = side > 0 ? top.clone().lerp(highlight, .24 + .53 * spot + .17 * Math.abs(z) / 7.5) : belly;
    return [x, y, z, color];
  }));
  const tail = surface(13, 7, (u, v) => {
    const a = u * TAU, r = .17 * (1 - v) ** 1.6 + .013;
    return [-1.34 - v * 8.3, -.13 - .43 * Math.sin(v * 2.6) + Math.sin(a) * r,
      Math.cos(a) * r + v * v * .48, top];
  });
  const head = surface(7, 14, (u, v) => {
    const a = u * TAU, r = Math.sin(v * Math.PI) ** .63;
    const y = Math.cos(a) * r * .48, z = Math.sin(a) * r * 1.16;
    const eyes = Math.exp(-62 * ((Math.abs(z) - .73) ** 2 + (v - .71) ** 2 + (y - .24) ** 2));
    const color = (y > 0 ? top : belly).clone().lerp(tint('#20333c'), eyes * .86);
    return [.82 + v * 2.58, y, z, color];
  });
  return combine([...wings, tail, head]);
}

export function addRays(root, track) {
  const geo = rayGeometry();
  const mat = movingMaterial('ray', `
    float phase = reefTime*1.58 - transformed.x*.33;
    float span = clamp(abs(transformed.z)/7.5,0.,1.);
    transformed.y += pow(span,1.6)*sin(phase)*1.88;
    transformed.z *= 1.-.04*sin(phase)*span;
    transformed.z += .23*sin(phase+transformed.x*.24)*smoothstep(.0,6.,-transformed.x);
  `, { emissive: '#325867', emissiveIntensity: .40 });
  const rays = [[.102, 17, 14, .94, 1.22], [.573, 17, 13, 1.02, 2.7]].map(([t, lat, y, size, phase]) => {
    const sample = track.sampleAt(t);
    const p = track.surf(sample, lat, y);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.scale.setScalar(size);
    root.add(mesh);
    return { sample, p, mesh, phase };
  });
  return time => {
    for (const { sample, p, mesh, phase } of rays) {
      const a = time * .095 + phase;
      const velocity = sample.tan.clone().multiplyScalar(-26 * Math.sin(a)).addScaledVector(sample.right, 9 * Math.cos(a));
      mesh.position.copy(p).addScaledVector(sample.tan, 26 * Math.cos(a)).addScaledVector(sample.right, 9 * Math.sin(a));
      mesh.position.y += Math.sin(a + .8) * 2.2;
      mesh.rotation.set(.16 * Math.cos(a), Math.atan2(-velocity.z, velocity.x), .11 * Math.cos(a + .3));
    }
  };
}
