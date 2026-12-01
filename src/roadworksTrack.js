import * as THREE from 'three';
import { drawStartingGrid } from './raceSystem.js';
import { computeRacingLine, edgeFraction } from './racingLine.js';
import { workMaterial, earthHeight, buildEarth } from './roadworksGround.js';

const UP = new THREE.Vector3(0, 1, 0);
const { clamp, lerp, smoothstep } = THREE.MathUtils;
const VERGE = 1.18;

export function buildTrack(data, scene) {
  const started = performance.now();
  const group = new THREE.Group();
  group.name = 'Roadworks deck and terrain';
  scene.add(group);

  const curve = new THREE.CatmullRomCurve3(data.points.map(p => new THREE.Vector3(...p)), true, 'centripetal');
  curve.arcLengthDivisions = data.points.length * 10;
  const length = curve.getLength();
  const count = Math.round(length / 1.72);
  const ds = length / count;
  const wrap = i => (i % count + count) % count;
  const indexAt = t => wrap(Math.round(t * count));
  const samples = Array.from({ length: count }, (_, i) => {
    const t = i / count, pos = curve.getPointAt(t), tan3 = curve.getTangentAt(t);
    const tan = tan3.clone().setY(0).normalize(), right = tan.clone().cross(UP);
    const turn = data.corners.find(c => t >= c.t0 && t <= c.t1);
    const blend = turn ? Math.min(20 / length, (turn.t1 - turn.t0) / 2) : 0;
    const bank = turn ? -turn.turn * THREE.MathUtils.degToRad(turn.bank) *
      smoothstep(t, turn.t0, turn.t0 + blend) * (1 - smoothstep(t, turn.t1 - blend, turn.t1)) : 0;
    const rightB = right.clone().multiplyScalar(Math.cos(bank)).addScaledVector(UP, Math.sin(bank));
    const up = rightB.clone().cross(tan3).normalize();
    const w = t * data.widths.length, j = Math.floor(w);
    const viaduct = t >= data.overpass.t0 && t <= data.overpass.t1;
    // The shared automatic recovery ray starts above both decks. Keep its
    // candidate points outside the lower deck's short crossing footprint.
    const gap = Math.abs(t - data.overpass.under) * length < 15;
    return { i, t, dist: i * ds, pos, tan, tan3, right, rightB, up, bank, viaduct, gap,
      hw: lerp(data.widths[j], data.widths[(j + 1) % data.widths.length], w - j) / 2, land: true };
  });
  const S = i => samples[wrap(i)];
  const sampleAt = t => S(indexAt(t));
  const surf = (s, lat, lift = 0, out = new THREE.Vector3()) =>
    out.copy(s.pos).addScaledVector(s.rightB, lat).addScaledVector(s.up, lift);
  const roadYAt = (s, lat) => s.pos.y + lat * Math.tan(s.bank);
  const span = (a, b) => Array.from({ length: b - a + 1 }, (_, j) => {
    const i = a + j;
    return wrap(i) === i ? S(i) : { ...S(i), dist: i * ds };
  });
  const loop = span(0, count);
  loop[count].t = 1;
  const bins = new Map(), cell = 24;
  const key = (x, z) => x * 100003 + z;
  for (const s of samples) {
    const k = key(Math.floor(s.pos.x / cell), Math.floor(s.pos.z / cell));
    if (!bins.has(k)) bins.set(k, []);
    bins.get(k).push(s);
  }
  function nearest(pos, flat = false, localOnly = false) {
    let best = Infinity, match;
    const x = Math.floor(pos.x / cell), z = Math.floor(pos.z / cell);
    const inspect = s => {
      const d = (s.pos.x - pos.x) ** 2 + (s.pos.z - pos.z) ** 2 + (flat ? 0 : 3.8 * (s.pos.y - pos.y) ** 2);
      if (d < best) { best = d; match = s; }
    };
    for (let a = x - 1; a <= x + 1; a++) for (let b = z - 1; b <= z + 1; b++) {
      for (const s of bins.get(key(a, b)) || []) inspect(s);
    }
    if (localOnly && !match) return null;
    if (!match || (!flat && best > cell ** 2)) samples.forEach(inspect);
    const dx = pos.x - match.pos.x, dz = pos.z - match.pos.z;
    return { index: match.i, t: match.t, sample: match, dist: Math.hypot(dx, dz),
      lateral: dx * match.right.x + dz * match.right.z };
  }
  const groundMeshes = [];
  const apron = 3.36;
  function strip(list, profile, material, { surface, chunk = 88, receiveShadow = true, flip = false } = {}) {
    const v = new THREE.Vector3();
    for (let a = 0; a < list.length - 1; a += chunk) {
      const b = Math.min(list.length - 1, a + chunk);
      const pos = [], indices = [], uv = [];
      for (let i = a; i <= b; i++) {
        const s = list[i], cross = profile(s);
        for (let k = 0; k < cross.length; k++) {
          const [lat, y] = cross[k];
          surf(s, lat, y, v);
          pos.push(v.x, v.y, v.z);
          uv.push(k / (cross.length - 1), material.map ? (i - a) / (b - a) : s.dist);
          if (i === b || k === cross.length - 1) continue;
          const j = (i - a) * cross.length + k, n = j + cross.length;
          if (flip) indices.push(j, n, j + 1, j + 1, n, n + 1);
          else indices.push(j, j + 1, n, j + 1, n + 1, n);
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      geo.setIndex(indices);
      geo.computeVertexNormals();
      const mesh = new THREE.Mesh(geo, material);
      mesh.receiveShadow = receiveShadow;
      mesh.userData.noBatch = true;
      if (surface) { mesh.userData.surface = surface; groundMeshes.push(mesh); }
      group.add(mesh);
    }
  }
  const underMeters = data.overpass.under * length;
  const paving = new THREE.Vector2(data.paving.from * length, data.paving.to * length);
  const asphalt = workMaterial('asphalt', underMeters, paving);
  const shoulder = workMaterial('shoulder', underMeters);
  const concrete = workMaterial('concrete');
  const edge = workMaterial('edge');
  const deckMaterial = workMaterial('deck');
  const [deckStart, deckEnd] = [indexAt(data.overpass.t0), indexAt(data.overpass.t1)];
  const roadProfile = s => [[-s.hw, 0], [s.hw, 0]];
  strip(span(0, deckStart), roadProfile, asphalt, { surface: 'road' });
  strip(span(deckStart, deckEnd), roadProfile, deckMaterial, { surface: 'road' });
  strip(span(deckEnd, count), roadProfile, asphalt, { surface: 'road' });
  for (const side of [-1, 1]) {
    const ordered = p => side > 0 ? p : p.reverse();
    strip(loop, s => ordered([[side * s.hw, 0], [side * (s.hw + apron), -.21]]), shoulder, { surface: 'ground' });
    strip(loop, s => ordered([[side * (s.hw - .42), .022], [side * (s.hw - .20), .022]]), edge);
    strip(loop, s => {
      const x = side * (s.hw + apron - .58);
      return ordered([[x, -.16], [x + side * .18, .24], [x + side * .22, .74], [x + side * .51, .74],
        [x + side * .64, .18], [x + side * .92, -.22]]);
    }, concrete);
  }
  const bridge = span(indexAt(data.overpass.t0), indexAt(data.overpass.t1));
  for (const side of [-1, 1]) {
    strip(bridge, s => [[side * (s.hw + apron + .30), -.23], [side * (s.hw + apron - .1), -1.07],
      [side * 8.2, -1.35], [side * 7.55, -2.12]], concrete, { flip: side > 0 });
  }
  strip(bridge, s => [[-8.6, -1.36], [-7.54, -2.12], [7.54, -2.12], [8.6, -1.36]],
    concrete, { flip: true });
  const under = span(indexAt(data.overpass.under - 77 / length), indexAt(data.overpass.under + 66 / length));
  for (const side of [-1, 1]) {
    strip(under, s => {
      const m = s.dist - underMeters;
      const h = -.23 + 2.6 * smoothstep(m, -77, -28) * (1 - smoothstep(m, 25, 66));
      const base = side * (s.hw + apron);
      const profile = [[base, -.23], [base + side * .5, -.23], [base + side * .52, h],
        [base + side * 1.4, h + .05], [base + side * 2.2, -.33]];
      return side < 0 ? profile.reverse() : profile;
    }, concrete, { receiveShadow: false });
  }
  strip(span(-1, 1), s => [[-s.hw, .032], [s.hw, .032]], workMaterial('checkered'), { chunk: 16 });
  drawStartingGrid(group, { length, width: data.width, samples: loop, sampleAt });

  const hatched = workMaterial('hatch');
  const workEdge = workMaterial('workEdge');
  const sideProfile = side => s => {
    const p = [[side * (s.hw - 1.63), .028], [side * (s.hw - .51), .028]];
    return side < 0 ? p.reverse() : p;
  };
  for (const corner of data.corners.filter(c => ['T1', 'T3', 'T4', 'T6', 'T10', 'T11'].includes(c.id))) {
    const from = indexAt(corner.t0 - 32 / length), to = indexAt(corner.t1 + 9 / length);
    strip(span(from, to), sideProfile(-corner.turn), hatched);
    strip(span(indexAt(corner.t0 + 1 / length), indexAt(corner.t1 - 1 / length)), s => {
      const side = corner.turn;
      const p = [[side * (s.hw - .96), .031], [side * (s.hw - .47), .031]];
      return side < 0 ? p.reverse() : p;
    }, workEdge);
  }
  const laneSection = data.lanes;
  const coneApproach = span(indexAt(laneSection.t - 59 / length), indexAt(laneSection.t + 39 / length));
  for (const side of [-1, 1]) strip(coneApproach, () => {
    const a = laneSection.halfCenter;
    const p = [[side * (a - .09), .037], [side * (a + .09), .037]];
    return side < 0 ? p.reverse() : p;
  }, workEdge);

  const query = new THREE.Vector3();
  const heightAt = (x, z) => earthHeight(x, z, nearest(query.set(x, 0, z), true, true));
  const earth = buildEarth(group, heightAt);
  groundMeshes.push(...earth);

  const lanes = data.lanes;
  const racingLine = computeRacingLine(samples, i => {
    const d = (S(i).t - lanes.t) * length;
    const strength = smoothstep(d, -118, lanes.start - 15) * (1 - smoothstep(d, lanes.end + 9, 91));
    return lerp(S(i).hw - 1.55, lanes.halfCenter - 1.95, strength);
  }, length, { bank: samples.map(s => s.bank) });

  const ray = new THREE.Raycaster();
  function castRay(origin, direction, far) {
    ray.set(origin, direction);
    ray.far = far;
    const hit = ray.intersectObjects(groundMeshes, false).find(h => h.distance > .0001);
    if (!hit) return null;
    const normal = hit.normal.clone().normalize();
    if (normal.dot(direction) > 0) normal.negate();
    return { point: hit.point, normal, distance: hit.distance, surface: hit.object.userData.surface };
  }
  function edgeInfo(pos, n = nearest(pos)) {
    return { ...edgeFraction(Math.abs(n.lateral), n.sample.hw, n.sample.hw + VERGE), runoff: false };
  }
  group.updateMatrixWorld(true);
  return {
    data, group, length, width: data.width, samples: loop, sampleCount: count, S, sampleAt, indexAt, span, surf,
    nearest: pos => nearest(pos), nearestXZ: pos => nearest(pos, true), roadYAt, heightAt, groundMeshes, castRay, racingLine, edgeInfo,
    nearestRaw: pos => nearest(pos).dist,
    lineY: (i, offset = 0) => roadYAt(S(i), racingLine.offset[wrap(i)] + offset),
    outline: samples.filter(s => s.i % 6 === 0).map(s => [s.pos.x, s.pos.z]),
    isOnRoad: (pos, n = nearest(pos)) => Math.abs(n.lateral) <= n.sample.hw + VERGE,
    halfWidthAt: i => S(i).hw, kerbAt: () => VERGE, kerbWidth: VERGE, curb: VERGE,
    railLimit: n => n.sample.hw + apron - .62,
    boostPadAt: () => null, animate() {}, isWaterT: () => false, inSea: () => false,
    onAltPath: () => false, altPaths: [], onShortcut: () => false, shortcutDist: () => Infinity,
    inSkyCorridor: () => false, rings: [], skyPath: [], waterRanges: [], buoys: [], grandprix: false, fieldAt: () => 10,
    buildMs: Math.round(performance.now() - started),
    offroadColors: ['#b39878', '#bcb09b', '#948778'], apexColor: '#ffc370',
  };
}
