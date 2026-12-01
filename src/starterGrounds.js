import * as THREE from 'three';
import { broadleafGeometry } from './gfxTrees.js';
import { gfxEnabled } from './gfxConfig.js';
import { photoMaterial } from './gfxPbr.js';
import { canvasTexture, seededRandom } from './moonTrack.js';
import { STARTER_COLORS as colors } from './starterVisuals.js';

const up = new THREE.Vector3(0, 1, 0);
const point = () => new THREE.Vector3();
const matte = (color) => new THREE.MeshLambertMaterial({ color });

function instanced(group, geometry, material, items) {
  if (!items.length) return;
  const mesh = new THREE.InstancedMesh(geometry, material, items.length);
  const matrix = new THREE.Matrix4(), rotation = new THREE.Quaternion(), scale = point();
  items.forEach(({ p, yaw = 0, sx = 1, sy = 1, sz = 1, color }, index) => {
    rotation.setFromAxisAngle(up, yaw);
    mesh.setMatrixAt(index, matrix.compose(p, rotation, scale.set(sx, sy, sz)));
    if (color) mesh.setColorAt(index, new THREE.Color(color));
  });
  mesh.computeBoundingSphere();
  group.add(mesh);
}

function sign(group, pos, approach, text, color) {
  const panel = new THREE.Group();
  panel.position.copy(pos);
  panel.rotation.y = Math.atan2(-approach.x, -approach.z);
  const box = (geometry, material, x, y, z) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    panel.add(mesh);
  };
  const ink = matte(colors.ink);
  for (const x of [-2.8, 2.8]) {
    box(new THREE.BoxGeometry(.18, 3.2, .22), ink, x, 1.3, 0);
  }
  box(new THREE.BoxGeometry(8.6, 2.45, .26), ink, 0, 3.45, 0);
  const map = canvasTexture(512, 144, (c, w, h) => {
    c.fillStyle = color;
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#f4f6ef';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = 'bold 63px "Malgun Gothic", sans-serif';
    c.fillText(text, w / 2, h / 2 + 3, w - 32);
  }, false);
  box(new THREE.PlaneGeometry(8.32, 2.2), new THREE.MeshBasicMaterial({ map }), 0, 3.45, .14);
  group.add(panel);
}

function addFlightMarkers(track, group, roadClear) {
  const { runway, apron, length } = track;
  if (!runway || !apron) return;
  const start = runway.start.t;
  const s = track.sampleAt(start - 17 / length);
  for (const [side, title, color] of [[-1, '↑  하늘길', colors.flight], [1, '땅길  ↗', colors.ink]]) {
    const p = track.surf(s, side * (s.hw + track.kerbAt(s.i, side) + 8), 0);
    p.y = track.heightAt(p.x, p.z);
    if (roadClear(p.x, p.z) > 6) sign(group, p, s.tan, title, color);
  }
  const markers = [];
  for (let i = 21; i < apron.samples.length - 17; i += 7) {
    const a = apron.samples[i];
    if (a.w < 9) continue;
    const p = a.pos.clone().addScaledVector(a.right, apron.side * (a.w / 2 - .65));
    p.y += .16;
    markers.push({ p, yaw: Math.atan2(a.tan.x, a.tan.z), color: i < 43 ? '#eac47a' : '#9ddfe8' });
  }
  instanced(group, new THREE.BoxGeometry(.48, .24, 1.1), new THREE.MeshBasicMaterial(), markers);
  const a = apron.samples[Math.floor(apron.samples.length * .53)];
  const p = a.pos.clone().addScaledVector(a.right, apron.side * (a.w / 2 + 7));
  p.y = track.heightAt(p.x, p.z);
  if (roadClear(p.x, p.z) > 4.5) sign(group, p, a.tan, '착륙장', colors.flight);
}

function addLagoonMarkers(track, group) {
  const trunks = [], heads = [], bases = [];
  for (const w of track.waterRanges) {
    for (const d of [20, 2]) {
      const s = track.sampleAt(w.t1 - d / track.length);
      for (const side of [-1, 1]) {
        const p = track.surf(s, side * (s.hw + 4.8), 0);
        p.y = track.waterLevel;
        const color = side < 0 ? '#c9694c' : '#128a8b';
        bases.push({ p: p.clone(), color });
        trunks.push({ p: p.clone().addScaledVector(up, 1.25), color });
        heads.push({ p: p.clone().addScaledVector(up, 1.65) });
      }
    }
  }
  instanced(group, new THREE.CylinderGeometry(.8, 1.02, .56, 12), matte('#ffffff'), bases);
  instanced(group, new THREE.CylinderGeometry(.26, .34, 2.4, 8), matte('#ffffff'), trunks);
  instanced(group, new THREE.CylinderGeometry(.27, .29, .54, 8), matte(colors.white), heads);
}

function addAccelMarkings(track, group) {
  const surface = new THREE.MeshLambertMaterial({
    color: '#d2a351', polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
  });
  const rows = track.spanList(track.indexAt(.024), track.indexAt(.099));
  for (const side of [-1, 1]) {
    track.strip(rows, (s) => {
      const one = [side * (s.hw - .78), .033];
      const two = [side * (s.hw - .43), .033];
      return side > 0 ? [one, two] : [two, one];
    }, surface, { parent: group });
  }
}

function addGardens(track, group, clear, free) {
  const rand = seededRandom(58803);
  const trees = [], meadow = [];
  const T1 = track.data.sections.T1;
  const T4 = track.data.sections.T4;
  const zones = [
    [T1[0] + .012, -1, 31, 9],
    [T4[0] + .021, -1, 31, 12],
    [T4[0] + .03, 1, 43, 12],
    [.688, -1, 48, 13],
    [.793, -1, 42, 10],
    [.94, 1, 44, 11],
  ];
  for (const [t, side, back, count] of zones) {
    const s = track.sampleAt(t);
    const center = track.surf(s, side * (s.hw + back), 0);
    for (let i = 0; i < count * 3 && i < 55; i++) {
      const x = center.x + (rand() - .5) * 43, z = center.z + (rand() - .5) * 39;
      if (clear(x, z) < 11 || !free(x, z, 2) || track.inWater(x, z, 3)) continue;
      const y = track.heightAt(x, z);
      if (y < .2) continue;
      const p = point().set(x, y, z);
      if (i % 3 === 0 && track.skyLineDist(x, z).d > 28 && trees.every((item) => item.p.distanceToSquared(p) > 18)) {
        const h = 5 + rand() * 6;
        trees.push({ p: p.addScaledVector(up, -.22), yaw: rand() * Math.PI, sx: h, sy: h, sz: h });
      } else {
        const sz = 1.4 + rand() * 2.5;
        meadow.push({ p: p.addScaledVector(up, -.24), sx: sz, sy: .5 + rand() * .52, sz: sz * .62, color: ['#7f9757', '#5c874d', '#627e4a', '#a7a76d'][i % 4] });
      }
    }
  }
  instanced(group, broadleafGeometry(2, true), new THREE.MeshLambertMaterial({ vertexColors: true }), trees);
  instanced(group, new THREE.IcosahedronGeometry(.78, 0), matte('#ffffff'), meadow);
}

function addPavilion(track, group, center, ferris, clear, free) {
  const height = (x, z) => track.heightAt(x, z);
  const sites = [[38, 45], [58, -21], [-55, -30], [70, 32], [-43, 58], [25, -52]];
  for (const [dx, dz] of sites) {
    const x = center.x + dx, z = center.z + dz;
    if (clear(x, z) < 42 || !free(x, z, 25) || track.skyLineDist(x, z).d < 36) continue;
    const y = height(x, z);
    const edges = [[20, 10], [20, -10], [-20, 10], [-20, -10]].map(([a, b]) => height(x + a, z + b));
    if (Math.min(y, ...edges) < .4 || Math.max(y, ...edges) - Math.min(y, ...edges) > 7) continue;
    const hall = new THREE.Group();
    hall.name = 'starterPavilion';
    hall.position.set(x, Math.max(y, ...edges) + .45, z);
    const stone = gfxEnabled() ? photoMaterial('concrete_floor', { scale: 4, color: '#eee6cb' }) : matte('#b3b3a3');
    const cream = matte('#e0dfd1'), metal = matte('#365660'), glass = matte('#3f6f79');
    const add = (w, h, d, localX, localY, localZ, mat) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      mesh.position.set(localX, localY, localZ);
      hall.add(mesh);
      return mesh;
    };
    add(39, 7, 20, 0, -3.5, 0, stone);
    add(30, 4.8, 10, -2.4, 2.4, -2, cream);
    add(31, .35, 11, -2.4, 4.9, -2, metal);
    add(28, 2.6, .22, -2.4, 2.35, 3.02, glass);
    add(32, .45, 6.5, -2.4, 4, 5.5, cream).rotation.x = -.04;
    for (const localX of [-17, -10, -3, 4, 11]) {
      add(.17, 2.65, .25, localX, 2.35, 3.14, metal);
      add(.26, 3.92, .29, localX, 1.96, 8.3, metal);
    }
    add(4, .24, 2.3, 0, .13, 10.2, stone);
    if (ferris) {
      const end = new THREE.Vector3(ferris[0], 0, ferris[1]);
      const start = point().set(x, 0, z + Math.sign(end.z - z) * 10.5);
      const dir = end.clone().sub(start);
      const len = dir.length();
      dir.normalize();
      const side = point().crossVectors(dir, up);
      const verts = [];
      const edge = (d, sign) => {
        const p = start.clone().addScaledVector(dir, d).addScaledVector(side, sign * 1.5);
        p.y = height(p.x, p.z) + .17;
        return p;
      };
      for (let d = 0; d < len - 8; d += 2) {
        const [a, b, c, e] = [edge(d, -1), edge(d, 1), edge(d + 2, -1), edge(d + 2, 1)];
        if ([a, b, c, e].some((p) => clear(p.x, p.z) < 14 || p.y < .6)) continue;
        verts.push(...a, ...b, ...c, ...b, ...e, ...c);
      }
      if (verts.length) {
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
        geo.computeVertexNormals();
        const path = matte('#bbaf88');
        path.side = THREE.DoubleSide;
        group.add(new THREE.Mesh(geo, path));
      }
    }
    group.add(hall);
    break;
  }
}

export function addStarterGrounds(track, group, roadClear, free, center, ferris) {
  addAccelMarkings(track, group);
  addFlightMarkers(track, group, roadClear);
  addLagoonMarkers(track, group);
  addGardens(track, group, roadClear, free);
  addPavilion(track, group, center, ferris, roadClear, free);
  // 먼 능선과 기존 지형 사이를 채우는, 물 밑보다 낮은 배경.
  const backdrop = new THREE.Mesh(new THREE.PlaneGeometry(4200, 4200), matte('#7b9773'));
  backdrop.rotation.x = -Math.PI / 2;
  backdrop.position.y = -19;
  backdrop.name = 'starterBackdrop';
  group.add(backdrop);
}
