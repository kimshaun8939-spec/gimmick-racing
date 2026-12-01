import * as THREE from 'three';
import { canvasTexture, seededRandom } from './glacierTrack.js';
import { computeRacingLine, edgeFraction } from './racingLine.js';
import { autumnGroundBounds, autumnRelief, groundColor } from './autumnRelief.js';
import { autumnGroundMaterial } from './autumnGround.js';
import { autumnRails, autumnRailOffset } from './autumnRoadside.js';

const up = new THREE.Vector3(0, 1, 0);
const { clamp, lerp, smoothstep } = THREE.MathUtils;
const kerb = 0.8;
const shoulder = 5.6;
const railOffset = 2.3;

function surfaceTexture(kind) {
  const random = seededRandom(8104);
  const texture = canvasTexture(256, 256, (g, w, h) => {
    g.fillStyle = kind === 'leaf' ? '#563a2b' : '#53565e';
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 6500; i++) {
      const light = random() > 0.48;
      g.fillStyle = light ? 'rgba(205,184,150,.13)' : 'rgba(24,18,23,.17)';
      g.fillRect(random() * w, random() * h, 0.7 + random() * 2.4, 0.4 + random() * 1.5);
    }
    if (kind !== 'leaf') return;
    const tones = ['#a34427', '#7b331e', '#b0602c', '#d18c3d', '#e0a951', '#b9502b', '#db7633'];
    // Draw seamless repeats along the travel direction and leave the inner edge porous.
    for (let i = 0; i < 3200; i++) {
      const x = w * (1 - random() ** 1.6), y = random() * h;
      const angle = random() * 6.283, size = 1.6 + random() * 6.3;
      const color = tones[Math.floor(random() * tones.length)];
      for (const repeat of (y < 9 ? [0, h] : y > h - 9 ? [0, -h] : [0])) {
        g.setTransform(Math.cos(angle), Math.sin(angle), -Math.sin(angle), Math.cos(angle), x, y + repeat);
        g.fillStyle = color;
        g.beginPath();
        g.moveTo(-size * 0.66, 1);
        g.lineTo(-size * 0.3, -size * 0.43);
        g.lineTo(size * 0.13, -size * 0.3);
        g.lineTo(size * 0.54, -size * 0.52);
        g.lineTo(size * 0.4, -size * 0.05);
        g.lineTo(size * 0.75, size * 0.13);
        g.lineTo(size * 0.17, size * 0.4);
        g.lineTo(-size * 0.41, size * 0.35);
        g.fill();
        g.fillStyle = '#efc27c55';
        g.fillRect(-size * 0.6, 0, size * 1.16, 0.6);
      }
    }
    g.resetTransform();
  });
  texture.wrapS = kind === 'leaf' ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 8;
  return texture;
}

export function buildAutumnTrack(data, scene) {
  const start = performance.now();
  const group = new THREE.Group();
  group.name = 'autumn-road';
  scene.add(group);
  const curve = new THREE.CatmullRomCurve3(data.points.map(p => new THREE.Vector3(...p)), true);
  curve.arcLengthDivisions = data.points.length * 10;
  const length = curve.getLength();
  const count = Math.round(length / 1.8);
  const spacing = length / count;
  const wrap = i => (i % count + count) % count;
  const indexAt = t => wrap(Math.round(t * count));
  const autumnRailSections = autumnRails(data, length, indexAt);
  const railSides = new Int8Array(count);
  for (const { first, last, side } of autumnRailSections) railSides.fill(side, first + 4, last - 3);
  const samples = Array.from({ length: count }, (_, i) => {
    const t = i / count, pos = curve.getPointAt(t), tan3 = curve.getTangentAt(t);
    const tan = tan3.clone().setY(0).normalize(), right = tan.clone().cross(up);
    const corner = data.corners.find(c => t >= c.t0 && t <= c.t1);
    const fade = 14 / length;
    const bank = corner ? -corner.turn * THREE.MathUtils.degToRad(corner.bank) *
      smoothstep(t, corner.t0, corner.t0 + fade) * (1 - smoothstep(t, corner.t1 - fade, corner.t1)) : 0;
    const rightB = right.clone().multiplyScalar(Math.cos(bank)).addScaledVector(up, Math.sin(bank));
    const normal = rightB.clone().cross(tan3).normalize();
    const w = t * data.widths.length, j = Math.floor(w);
    const hw = lerp(data.widths[j], data.widths[(j + 1) % data.widths.length], w - j) / 2;
    return { i, t, dist: i * spacing, pos, tan, tan3, right, rightB, up: normal, bank, hw, land: true };
  });
  const S = i => samples[wrap(i)];
  const sampleAt = t => S(indexAt(t));
  const spanList = (a, b) => Array.from({ length: b - a + 1 }, (_, k) => {
    const i = a + k;
    return (i >= 0 && i < count) ? S(i) : { ...S(i), dist: i * spacing };
  });
  const surf = (s, lat, lift = 0, out = new THREE.Vector3()) =>
    out.copy(s.pos).addScaledVector(s.rightB, lat).addScaledVector(s.up, lift);
  const roadYAt = (s, lat) => s.pos.y + lat * Math.tan(s.bank);
  const courseY = y => data.elevation.base + (y - data.elevation.reference) * data.elevation.scale;
  const onBridge = s => s.t >= data.bridge.t0 && s.t <= data.bridge.t1;
  const creekCentre = z => data.bridge.creekX + 16 * Math.sin(z * 0.017) + 8 * Math.sin(z * 0.041);
  const creekDistance = (x, z) => Math.abs(x - creekCentre(z));

  // Spatial buckets are used by the height field and by the on-track car queries.
  const cell = 24, bins = new Map();
  const key = (x, z) => x * 1000003 + z;
  for (const s of samples) {
    const id = key(Math.floor(s.pos.x / cell), Math.floor(s.pos.z / cell));
    if (!bins.has(id)) bins.set(id, []);
    bins.get(id).push(s);
  }
  function closest(x, z, radius, y) {
    let best = Infinity, nearest;
    for (let i = Math.floor((x - radius) / cell); i <= Math.floor((x + radius) / cell); i++) {
      for (let j = Math.floor((z - radius) / cell); j <= Math.floor((z + radius) / cell); j++) {
        const bucket = bins.get(key(i, j));
        if (!bucket) continue;
        for (const s of bucket) {
          const d = (x - s.pos.x) ** 2 + (z - s.pos.z) ** 2 + (y === undefined ? 0 : 2 * (y - s.pos.y) ** 2);
          if (d < best) { nearest = s; best = d; }
        }
      }
    }
    return nearest;
  }
  function nearest(pos) {
    let sample = closest(pos.x, pos.z, 33, pos.y);
    if (!sample) {
      let best = Infinity;
      for (const s of samples) {
        const d = (pos.x - s.pos.x) ** 2 + (pos.z - s.pos.z) ** 2 + 2 * (pos.y - s.pos.y) ** 2;
        if (d < best) { sample = s; best = d; }
      }
    }
    const dx = pos.x - sample.pos.x, dz = pos.z - sample.pos.z;
    return { sample, index: sample.i, t: sample.t, dist: Math.hypot(dx, dz), lateral: dx * sample.right.x + dz * sample.right.z };
  }
  function nearestXZ(x, z, radius) {
    const s = closest(x, z, radius);
    return s ? Math.hypot(x - s.pos.x, z - s.pos.z) : Infinity;
  }

  function leafWidth(s, area) {
    const d = (s.t - area.t0) * length, end = (area.t1 - area.t0) * length;
    return area.width * smoothstep(d, 0, 15) * (1 - smoothstep(d, end - 18, end)) *
      (0.91 + 0.06 * Math.sin(s.dist * 0.16) + 0.03 * Math.cos(s.dist * 0.46));
  }
  const hill = (x, z, a, b, rx, rz, y) => y * Math.exp(-(((x - a) / rx) ** 2 + ((z - b) / rz) ** 2));
  function originalBank(x, z, ravine) {
    const gullies = 2.1 * Math.sin(x * 0.044 + z * 0.026) + 1.4 * Math.cos(z * 0.063 - x * 0.019);
    const natural = courseY(6 + hill(x, z, 75, -470, 315, 170, 84) + hill(x, z, 325, -250, 188, 152, 41) +
      hill(x, z, -350, -257, 172, 170, 32) + hill(x, z, -84, -204, 164, 145, 23) + gullies);
    const creekFloor = courseY(-4.4 + 0.006 * z);
    return lerp(natural, creekFloor, ravine);
  }
  function terrain(x, z) {
    const s = closest(x, z, 58);
    const creek = creekDistance(x, z), fromBridge = Math.abs(z + 10);
    const ravine = (1 - smoothstep(creek, 7, 30)) * (1 - smoothstep(fromBridge, 105, 190));
    const creekBanks = (1 - smoothstep(creek, 21, 47)) * (1 - smoothstep(fromBridge, 133, 188));
    if (!s) {
      const relief = autumnRelief(x, z);
      return creekBanks > 0 ? lerp(relief, originalBank(x, z, ravine), creekBanks) : relief;
    }
    const dx = x - s.pos.x, dz = z - s.pos.z, lat = dx * s.right.x + dz * s.right.z;
    const outer = s.hw + kerb;
    const edge = roadYAt(s, clamp(lat, -outer, outer)) - 0.55;
    const distance = Math.hypot(dx, dz) - outer;
    const bridge = onBridge(s) ? smoothstep(Math.abs(x - data.bridge.creekX), 34, 65) : 1;
    const blend = smoothstep(distance, 10, 24) * bridge;
    if (blend === 1 && creekBanks === 0) return lerp(edge, autumnRelief(x, z), smoothstep(distance, 10, 45));
    const bank = originalBank(x, z, ravine);
    const cut = lerp(edge, bank, smoothstep(distance, 4, 33));
    const beneathBridge = ravine * (1 - smoothstep(Math.abs(x - data.bridge.creekX), 17, 31));
    const nearRoad = lerp(cut, bank, beneathBridge);
    if (blend === 0) return nearRoad;
    const backdrop = lerp(autumnRelief(x, z), bank, creekBanks);
    const cutSlope = lerp(edge, backdrop, smoothstep(distance, 10, 45));
    return lerp(nearRoad, cutSlope, blend);
  }

  const asphalt = new THREE.MeshStandardMaterial({ map: surfaceTexture('road'), roughness: 0.94 });
  const leaves = new THREE.MeshStandardMaterial({ map: surfaceTexture('leaf'), roughness: 1 });
  const shoulderCollision = new THREE.MeshBasicMaterial({ visible: false });
  const shoulderSurface = autumnGroundMaterial(true);
  const paint = new THREE.MeshStandardMaterial({ color: '#e9dfcc', roughness: 0.9 });
  const checker = canvasTexture(64, 64, (g, w, h) => {
    for (let z = 0; z < 2; z++) for (let x = 0; x < 12; x++) {
      g.fillStyle = (x + z) % 2 ? '#e9dfcc' : '#343434';
      g.fillRect(x * w / 12, z * h / 2, w / 12, h / 2);
    }
  });
  const startLine = new THREE.MeshStandardMaterial({ map: checker, roughness: 0.94 });
  const ground = autumnGroundMaterial();
  const kerbMap = canvasTexture(24, 96, (ctx, w, h) => {
    ctx.fillStyle = '#ded8bf'; ctx.fillRect(0, 0, w, h / 2);
    ctx.fillStyle = '#9d432d'; ctx.fillRect(0, h / 2, w, h / 2);
    ctx.fillStyle = '#45443f';
    ctx.fillRect(0, 0, w, 2); ctx.fillRect(0, h / 2, w, 2);
    ctx.fillRect(w - 2, 0, 2, h);
  });
  kerbMap.wrapT = THREE.RepeatWrapping;
  kerbMap.anisotropy = 8;
  const kerbMaterial = new THREE.MeshStandardMaterial({ map: kerbMap, roughness: .84 });
  const groundMeshes = [];
  function mesh(positions, indices, material, { collision = false, uv, normals, colors } = {}) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    if (uv) geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    if (colors) geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.setIndex(indices);
    if (normals) geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    else geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, material);
    m.receiveShadow = true;
    // The ditch shader reads the cross-section UV even without a texture.
    if (material === shoulderSurface || material === shoulderCollision) m.userData.noBatch = true;
    if (collision) {
      m.userData.surface = 'ground';
      groundMeshes.push(m);
    }
    group.add(m);
    return m;
  }
  function strip(list, profile, material, { collision = false, repeat = 5, reverse = false, smooth = true, chunk = 104, uRepeat = 1 } = {}) {
    for (let a = 0; a + 1 < list.length; a += chunk) {
      const b = Math.min(list.length - 1, a + chunk);
      const positions = [], indices = [], uv = [], normals = [];
      const point = new THREE.Vector3();
      for (let i = a; i <= b; i++) {
        const s = list[i], cross = profile(s);
        for (let k = 0; k < cross.length; k++) {
          surf(s, cross[k][0], cross[k][1], point);
          positions.push(point.x, point.y, point.z);
          uv.push(k / (cross.length - 1) * uRepeat, (s.dist - list[0].dist) / repeat);
          normals.push(s.up.x, s.up.y, s.up.z);
          if (i === b || k === cross.length - 1) continue;
          const j = (i - a) * cross.length + k, n = j + cross.length;
          if (reverse) indices.push(j, n, j + 1, j + 1, n, n + 1);
          else indices.push(j, j + 1, n, j + 1, n + 1, n);
        }
      }
      mesh(positions, indices, material, { collision, uv, normals: smooth ? normals : null });
    }
  }

  const loop = spanList(0, count);
  strip(loop, s => [[-s.hw, 0], [s.hw, 0]], asphalt, { collision: true, uRepeat: 4 });
  for (const side of [-1, 1]) {
    const rev = side < 0;
    const outer = s => s.hw + kerb + (onBridge(s) ? railOffset : shoulder);
    strip(loop, s => [[side * s.hw, 0], [side * (s.hw + kerb), -0.055], [side * outer(s), -0.48]], shoulderCollision,
    { collision: true, reverse: rev });
    strip(loop, s => {
      const bridge = onBridge(s);
      return [[side * s.hw, 0], [side * (s.hw + kerb), -.055], [side * (s.hw + 1.12), bridge ? -.09 : -.14],
        [side * (s.hw + 1.88), bridge ? -.19 : -.24], [side * (s.hw + 2.49), -.23],
        [side * (s.hw + (bridge ? 2.82 : 4.2)), bridge ? -.40 : -.32], [side * outer(s), -.48]];
    }, shoulderSurface, { reverse: rev, chunk: 130 });
    strip(loop, s => [[side * (s.hw - 0.39), 0.028], [side * (s.hw - 0.23), 0.028]], paint, { reverse: rev });
  }
  for (const turn of data.corners) {
    const side = turn.turn;
    const start = indexAt(turn.t0 + (turn.t1 - turn.t0) * .12);
    const end = indexAt(turn.t1 - (turn.t1 - turn.t0) * .13);
    strip(spanList(start, end), s => [[side * (s.hw - .19), .032], [side * (s.hw + .58), -.002]],
      kerbMaterial, { reverse: side < 0, repeat: 6.7 });
  }
  for (const area of data.leaves) {
    strip(spanList(indexAt(area.t0), indexAt(area.t1)), s => {
      const width = leafWidth(s, area);
      return [[area.side * (s.hw - 0.45 - width), 0.021], [area.side * (s.hw - 0.45), 0.021]];
    }, leaves, { reverse: area.side < 0, repeat: 4.7 });
  }
  strip(spanList(-1, 0), s => [[-s.hw, 0.031], [s.hw, 0.031]], startLine, { repeat: spacing });

  const { x0, z0, step, nx, nz } = autumnGroundBounds, tile = 25;
  const levels = new Float32Array((nx + 1) * (nz + 1));
  const at = (ix, iz) => iz * (nx + 1) + ix;
  for (let iz = 0; iz <= nz; iz++) for (let ix = 0; ix <= nx; ix++) {
    levels[at(ix, iz)] = terrain(x0 + ix * step, z0 + iz * step);
  }
  function heightAt(x, z) {
    const u = (x - x0) / step, v = (z - z0) / step, i = Math.floor(u), j = Math.floor(v);
    if (i < 0 || i >= nx || j < 0 || j >= nz) return terrain(x, z);
    const a = u - i, b = v - j, p = levels[at(i + 1, j)], q = levels[at(i, j + 1)];
    return a + b <= 1 ? levels[at(i, j)] * (1 - a - b) + p * a + q * b :
      levels[at(i + 1, j + 1)] * (a + b - 1) + p * (1 - b) + q * (1 - a);
  }
  const tint = new THREE.Color();
  for (let a = 0; a < nx; a += tile) for (let b = 0; b < nz; b += tile) {
    const w = Math.min(tile, nx - a), h = Math.min(tile, nz - b);
    const positions = [], indices = [], colors = [], normals = [];
    for (let j = 0; j <= h; j++) for (let i = 0; i <= w; i++) {
      const x = x0 + (a + i) * step, z = z0 + (b + j) * step;
      const ix = a + i, iz = b + j, y = levels[at(ix, iz)];
      const sx = (levels[at(Math.min(nx, ix + 1), iz)] - levels[at(Math.max(0, ix - 1), iz)]) / (2 * step);
      const sz = (levels[at(ix, Math.min(nz, iz + 1))] - levels[at(ix, Math.max(0, iz - 1))]) / (2 * step);
      positions.push(x, y, z);
      const normalY = 1 / Math.hypot(sx, 1, sz);
      normals.push(-sx * normalY, normalY, -sz * normalY);
      groundColor(tint, x, z, y, Math.hypot(sx, sz));
      colors.push(tint.r, tint.g, tint.b);
      if (i < w && j < h) {
        const k = j * (w + 1) + i, n = k + w + 1;
        indices.push(k, n, k + 1, k + 1, n, n + 1);
      }
    }
    const m = mesh(positions, indices, ground, { collision: true, colors, normals });
    m.userData.noBatch = true;
  }

  const areas = samples.map(s => data.leaves.find(a => s.t >= a.t0 && s.t <= a.t1));
  const leafWidths = samples.map((s, i) => areas[i] ? leafWidth(s, areas[i]) : 0);
  const racingLine = computeRacingLine(samples, (i, side) => {
    const s = S(i), width = s.hw - 1.45;
    return areas[i]?.side === side ? Math.min(width, s.hw - 2.1 - leafWidths[i]) : width;
  }, length, { bank: samples.map(s => s.bank) });

  const ray = new THREE.Raycaster();
  function castRay(origin, dir, far) {
    ray.set(origin, dir);
    ray.far = far;
    const hit = ray.intersectObjects(groundMeshes, false).find(h => h.distance > 0.0001);
    return hit ? { point: hit.point, normal: hit.normal.clone().normalize(), surface: hit.object.userData.surface,
      distance: hit.distance } : null;
  }
  function edgeInfo(pos, n = nearest(pos)) {
    const s = n.sample, d = Math.abs(n.lateral);
    const edge = edgeFraction(d, s.hw, s.hw + kerb);
    const area = areas[s.i], width = leafWidths[s.i];
    if (width < 0.05 || Math.sign(n.lateral) !== area.side || d >= s.hw + kerb) return { ...edge, runoff: false };
    const overlap = Math.max(0, Math.min(d + 1, s.hw - 0.45) - Math.max(d - 1, s.hw - 0.45 - width)) / 2;
    return { kerb: edge.kerb, off: Math.max(edge.off, overlap * 0.68), runoff: edge.off < 0.04 && overlap > 0 };
  }
  group.updateMatrixWorld(true);
  return {
    data, group, width: data.width, length, samples: loop, sampleCount: count, samplesBetween: spanList, S, indexAt, sampleAt,
    surf, roadYAt, courseY, heightAt, creekCentre, creekDistance, onBridge, nearest, nearestXZ, castRay, groundMeshes, racingLine,
    nearestRaw: pos => nearest(pos).dist,
    lineY: (i, offset = 0) => roadYAt(S(i), racingLine.offset[wrap(i)] + offset),
    outline: loop.filter((_, i) => i % 6 === 0).map(s => [s.pos.x, s.pos.z]),
    isOnRoad: (pos, n = nearest(pos)) => Math.abs(n.lateral) <= n.sample.hw + kerb,
    edgeInfo, halfWidthAt: i => S(i).hw, kerbAt: () => kerb, kerbWidth: kerb, curb: kerb,
    autumnRailSections,
    railLimit: n => onBridge(n.sample) ? n.sample.hw + railOffset :
      railSides[n.index] && Math.sign(n.lateral) === railSides[n.index] ? n.sample.hw + autumnRailOffset - .03 : null,
    boostPadAt: () => null, animate() {}, isWaterT: () => false, inSea: () => false,
    onShortcut: () => false, shortcutDist: () => Infinity, onAltPath: () => false, altPaths: [],
    inSkyCorridor: () => false, rings: [], skyPath: [], waterRanges: [], buoys: [], grandprix: false,
    fieldAt: () => 9, buildMs: Math.round(performance.now() - start),
    offroadColors: ['#8d512f', '#9f6b3a', '#be8239'], apexColor: '#f1c978',
  };
}
