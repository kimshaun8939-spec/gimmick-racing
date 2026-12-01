import { drawStartingGrid } from './raceSystem.js';
import * as THREE from 'three';
import { canvasTexture, seededRandom } from './glacierTrack.js';
import { computeRacingLine, edgeFraction } from './racingLine.js';
import { gfxSurface } from './gfxTextures.js';

import { quarryFloor, quarryLakeDistance } from './quarryMarble.js';
import { quarryMarkedTurns } from './quarryCourse.js';
import { quarryGravelMaterial } from './quarryGround.js';

const UP = new THREE.Vector3(0, 1, 0);
const KERB = 1.25;
const APRON = 7;
const clamp = THREE.MathUtils.clamp;
const mix = THREE.MathUtils.lerp;
const smooth = THREE.MathUtils.smoothstep;

export function buildQuarryTrack(data, scene) {
  const started = performance.now();
  const group = new THREE.Group();
  group.name = 'quarryTrack';
  scene.add(group);
  const curve = new THREE.CatmullRomCurve3(data.points.map(p => new THREE.Vector3(...p)), true, 'centripetal');
  curve.arcLengthDivisions = data.points.length * 12;
  const length = curve.getLength();
  const N = Math.round(length / 1.52);
  const ds = length / N;
  const wrap = i => (i % N + N) % N;
  const indexAt = t => wrap(Math.round(t * N));
  const samples = Array.from({ length: N }, (_, i) => {
    const t = i / N;
    const pos = curve.getPointAt(t);
    const tan3 = curve.getTangentAt(t);
    const tan = tan3.clone().setY(0).normalize();
    const right = tan.clone().cross(UP);
    const corner = data.corners.find(c => t >= c.t0 && t <= c.t1);
    let bank = 0;
    if (corner) {
      const ramp = Math.min(36 / length, (corner.t1 - corner.t0) / 2);
      bank = -corner.turn * THREE.MathUtils.degToRad(corner.bank) *
        smooth(t, corner.t0, corner.t0 + ramp) * (1 - smooth(t, corner.t1 - ramp, corner.t1));
    }
    const rightB = right.clone().multiplyScalar(Math.cos(bank)).addScaledVector(UP, Math.sin(bank));
    const up = rightB.clone().cross(tan3).normalize();
    const j = t * data.widths.length, k = Math.floor(j);
    const hw = mix(data.widths[k], data.widths[(k + 1) % data.widths.length], j - k) / 2;
    return { i, t, dist: i * ds, pos, tan, tan3, right, rightB, up, hw, bank, land: true };
  });
  const S = i => samples[wrap(i)];
  samples.push({ ...samples[0], t: 1, dist: length });
  const sampleAt = t => S(indexAt(t));
  const surf = (s, lat, lift = 0, out = new THREE.Vector3()) =>
    out.copy(s.pos).addScaledVector(s.rightB, lat).addScaledVector(s.up, lift);
  const roadYAt = (s, lat) => s.pos.y + lat * Math.tan(s.bank);
  const spanList = (a, b) => Array.from({ length: b - a + 1 }, (_, k) => {
    const i = a + k;
    return i === wrap(i) ? S(i) : { ...S(i), dist: ds * i };
  });

  const bins = new Map();
  const cell = 16;
  const key = (x, z) => x * 1000003 + z;
  for (let i = 0; i < N; i++) {
    const { x, z } = samples[i].pos;
    const id = key(Math.floor(x / cell), Math.floor(z / cell));
    if (!bins.has(id)) bins.set(id, []);
    bins.get(id).push(samples[i]);
  }
  function nearby(x, z, radius, visit) {
    for (let a = Math.floor((x - radius) / cell); a <= Math.floor((x + radius) / cell); a++) {
      for (let b = Math.floor((z - radius) / cell); b <= Math.floor((z + radius) / cell); b++) {
        const list = bins.get(key(a, b));
        if (list) for (const s of list) visit(s);
      }
    }
  }
  function nearest(pos) {
    let best = Infinity, bestSample;
    for (let i = 0; i < N; i++) {
      const s = samples[i], p = s.pos;
      const d = (p.x - pos.x) ** 2 + (p.z - pos.z) ** 2 + 3 * (p.y - pos.y) ** 2;
      if (d < best) { best = d; bestSample = s; }
    }
    const dx = pos.x - bestSample.pos.x, dz = pos.z - bestSample.pos.z;
    return { index: bestSample.i, t: bestSample.t, sample: bestSample, dist: Math.hypot(dx, dz),
      lateral: dx * bestSample.right.x + dz * bestSample.right.z };
  }

  // The gravel cut meets the banked apron at its edge. The apron covers the
  // grid's last few metres so ground triangles cannot poke through the road.
  function terrain(x, z) {
    let distance = Infinity, s;
    nearby(x, z, 60, p => {
      const d = (x - p.pos.x) ** 2 + (z - p.pos.z) ** 2;
      if (d < distance) { distance = d; s = p; }
    });
    const lakeDistance = x > 15 && x < 218 && z > 98 && z < 222 ? quarryLakeDistance(x, z) : Infinity;
    const natural = quarryFloor(lakeDistance, 3.2 + 3 * Math.sin(x * 0.013 + 1) * Math.cos(z * 0.011) +
      1.05 * Math.sin(x * 0.041 + z * 0.067));
    if (!s) return natural;
    const dx = x - s.pos.x, dz = z - s.pos.z;
    const lat = dx * s.right.x + dz * s.right.z;
    const outer = s.hw + KERB;
    const edge = roadYAt(s, clamp(lat, -outer, outer)) - 0.43;
    const lakeBank = 1 - smooth(lakeDistance, 0.96, 1.28);
    return mix(edge, natural, smooth(Math.sqrt(distance) - outer, 2, mix(44, 15.5, lakeBank)));
  }
  const road = gfxSurface(new THREE.MeshStandardMaterial({ color: '#5d6468', roughness: 0.96 }), 'asphalt');
  const roadCompile = road.onBeforeCompile;
  const roadKey = road.customProgramCacheKey();
  road.onBeforeCompile = function (shader, renderer) {
    roadCompile.call(this, shader, renderer);
    shader.fragmentShader = shader.fragmentShader.replace(
      'mix(vec3(0.026,0.031,0.039),vec3(0.80,0.85,0.91),edgePaint)',
      'vec3(0.056,0.063,0.071)',
    );
  };
  road.customProgramCacheKey = () => roadKey + ':quarry';
  const shoulder = new THREE.MeshStandardMaterial({ color: '#a4a19a', roughness: 1 });
  const stripe = new THREE.MeshBasicMaterial({ color: '#eceee7', side: THREE.DoubleSide });
  const checker = (colors) => canvasTexture(64, 64, (g, w, h) => {
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
      g.fillStyle = colors[(x + y) % 2];
      g.fillRect(x * w / 4, y * h / 4, w / 4, h / 4);
    }
  });
  const start = new THREE.MeshBasicMaterial({ map: checker(['#ece2d7', '#332737']), side: THREE.DoubleSide });
  const kerbMap = canvasTexture(64, 64, (g, w, h) => {
    g.fillStyle = '#deded6'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#ab8770'; g.fillRect(0, 0, w, h / 2);
  });
  kerbMap.wrapT = THREE.RepeatWrapping;
  const kerb = new THREE.MeshStandardMaterial({ map: kerbMap, roughness: 0.96 });
  const gravel = quarryGravelMaterial();
  const groundMeshes = [];

  function addGeometry(positions, indices, material, surface, options = {}) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    if (options.uv) geo.setAttribute('uv', new THREE.Float32BufferAttribute(options.uv, 2));
    if (options.colors) geo.setAttribute('color', new THREE.Float32BufferAttribute(options.colors, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    if (options.normals) geo.setAttribute('normal', new THREE.Float32BufferAttribute(options.normals, 3));
    const mesh = new THREE.Mesh(geo, material);
    mesh.receiveShadow = !!surface || !!options.receiveShadow;
    if (options.noBatch) mesh.userData.noBatch = true;
    if (surface) { mesh.userData.surface = surface; groundMeshes.push(mesh); }
    (options.parent || group).add(mesh);
    return mesh;
  }
  function strip(list, profile, material, {
    surface, chunk = 80, repeat = 8, parent, roadNormals = false, receiveShadow = false,
    flipWinding = false, noBatch = false,
  } = {}) {
    const v = new THREE.Vector3();
    for (let a = 0; a < list.length - 1; a += chunk) {
      const b = Math.min(list.length - 1, a + chunk);
      const pos = [], indices = [], uv = [], normals = [];
      for (let i = a; i <= b; i++) {
        const s = list[i], cross = profile(s);
        for (let k = 0; k < cross.length; k++) {
          const [lat, y] = cross[k];
          surf(s, lat, y, v);
          pos.push(v.x, v.y, v.z);
          uv.push(k / (cross.length - 1), s.dist / repeat);
          if (roadNormals) normals.push(s.up.x, s.up.y, s.up.z);
          if (i === b || k === cross.length - 1) continue;
          const j = (i - a) * cross.length + k, n = j + cross.length;
          if (flipWinding) indices.push(j, n, j + 1, j + 1, n, n + 1);
          else indices.push(j, j + 1, n, j + 1, n + 1, n);
        }
      }
      addGeometry(pos, indices, material, surface,
        { uv, parent, receiveShadow, noBatch, normals: roadNormals ? normals : null });
    }
  }
  strip(samples, s => [[-s.hw, 0], [s.hw, 0]], road, { surface: 'road', roadNormals: true });
  for (const side of [-1, 1]) {
    const ordered = (p) => side < 0 ? p.reverse() : p;
    strip(samples, s => ordered([[side * s.hw, 0], [side * (s.hw + KERB), -0.04]]),
      kerb, { surface: 'road', repeat: 5, roadNormals: true });
    strip(samples, s => ordered([[side * (s.hw + KERB), -0.04], [side * (s.hw + KERB + APRON), -0.66]]),
      shoulder, { surface: 'ground' });
    strip(samples, s => ordered([[side * (s.hw - 0.27), 0.023], [side * (s.hw - 0.05), 0.023]]),
      stripe, { chunk: 150 });
  }
  const apexPaint = canvasTexture(64, 64, (g, w, h) => {
    g.fillStyle = '#f5f3e9'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#bd5847'; g.fillRect(0, 0, w, h / 2);
  });
  apexPaint.wrapT = THREE.RepeatWrapping;
  const apexKerb = new THREE.MeshStandardMaterial({ map: apexPaint, roughness: 0.92, side: THREE.DoubleSide });
  const runoff = new THREE.MeshStandardMaterial({ color: '#638c89', roughness: 0.95, side: THREE.DoubleSide });
  const runoffPaint = new THREE.MeshStandardMaterial({ roughness:.97, side:THREE.DoubleSide });
  runoffPaint.onBeforeCompile = shader => {
    shader.vertexShader = 'varying vec2 runoffUV;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\nrunoffUV = uv;');
    shader.fragmentShader = 'varying vec2 runoffUV;\n' + shader.fragmentShader.replace('#include <color_fragment>', `
      #include <color_fragment>
      float t = runoffUV.x;
      float dash = fract(runoffUV.y - .82*t);
      float hatch = smoothstep(.04,.069,dash)*(1.-smoothstep(.133,.168,dash));
      hatch *= smoothstep(.19,.31,t)*(1.-smoothstep(.87,.97,t));
      float line = 1.-smoothstep(.034,.059,t);
      vec3 paint = mix(vec3(.087,.285,.258),vec3(.41,.56,.49),hatch*.88);
      diffuseColor.rgb = mix(paint,vec3(.74,.80,.75),line);
    `);
  };
  runoffPaint.customProgramCacheKey = () => 'quarry-runoff-markings';
  const apronHeight = m => mix(-0.04, -0.66, m / APRON) + .052;
  const runoffKerb = new THREE.MeshStandardMaterial({ color: '#6b9590', roughness: .94, side: THREE.DoubleSide });
  const marked = data.corners.filter(c => quarryMarkedTurns.includes(c.id));
  for (const [index,turn] of marked.entries()) {
    const side = turn.turn;
    const apexSpan = spanList(indexAt(turn.t0-4/length), indexAt(turn.t1+4/length));
    const kerbEnd = s => .86 * smooth(s.dist,apexSpan[0].dist,apexSpan[0].dist+9) *
      (1-smooth(s.dist,apexSpan.at(-1).dist-9,apexSpan.at(-1).dist));
    strip(apexSpan, s => [[side*(s.hw-kerbEnd(s)), .046], [side*s.hw, .041],
      [side*(s.hw+KERB), -.005]], apexKerb,
    { repeat:5, roadNormals:true, receiveShadow:true, flipWinding:side<0 });
    const previous = marked[index-1], next = marked[index+1];
    const startLimit = previous?.turn === side ? (previous.t1+turn.t0)/2 : 0;
    const endLimit = next?.turn === side ? (turn.t1+next.t0)/2 : 1;
    const wide = ['T1','T3','T5'].includes(turn.id);
    const outside = spanList(indexAt(Math.max(startLimit,turn.t0-(wide ? 43 : 29)/length)),
      indexAt(Math.min(endLimit,turn.t1+18/length)));
    const influence = s => smooth(s.dist,outside[0].dist,outside[0].dist+25) *
      (1-smooth(s.dist,outside.at(-1).dist-22,outside.at(-1).dist));
    const width = s => 1.05 + 5.75*influence(s);
    const outsideLook = { roadNormals:true, receiveShadow:true, flipWinding:side>0 };
    // Keep the UVs used by the painted hatch shader when batching scenery.
    strip(outside, s => [[-side*(s.hw-.28-(wide ? 3.93 : 1.02)*influence(s)), .047],
      [-side*s.hw,.043]], runoffPaint, { ...outsideLook, repeat:5.4, noBatch:true });
    strip(outside, s => [[-side*s.hw, .041], [-side*(s.hw+KERB), .006]], runoffKerb, outsideLook);
    strip(outside, s => [[-side*(s.hw+KERB+.02), apronHeight(.02)],
      [-side*(s.hw+KERB+width(s)), apronHeight(width(s))]], runoff, outsideLook);
  }
  const line = spanList(-1, 1);
  strip(line, s => [[-s.hw, 0.026], [s.hw, 0.026]], start, { repeat: ds * 2 });
  drawStartingGrid(group, { length, width: data.width, samples, sampleAt }, '#ece2d7');
  const rubber = new THREE.MeshBasicMaterial({
    color: '#1d1921', opacity: 0.23, transparent: true, depthWrite: false, side: THREE.DoubleSide,
  });
  for (const turn of data.corners.filter(c => ['T1', 'T3', 'T5', 'T10'].includes(c.id))) {
    const approach = spanList(indexAt(turn.t0 - 27 / length), indexAt(turn.t0 + 12 / length));
    for (const lane of [-0.28, 0.21]) for (const tire of [-0.72, 0.72]) {
      strip(approach, s => {
        const x = s.hw * lane + tire + Math.max(0, s.t - turn.t0 + 0.01) * turn.turn * 105;
        return [[x - 0.11, 0.048], [x + 0.11, 0.048]];
      }, rubber);
    }
  }

  const tones = ['#aaa398', '#c2b9a9', '#a5a9a7'].map(c => new THREE.Color(c));
  const tint = new THREE.Color();
  const minX = -465, maxX = 515, minZ = -218, maxZ = 590, step = 6, tile = 16;
  const nx = Math.ceil((maxX - minX) / step), nz = Math.ceil((maxZ - minZ) / step);
  for (let a = 0; a < nx; a += tile) for (let b = 0; b < nz; b += tile) {
    const sx = Math.min(tile, nx - a), sz = Math.min(tile, nz - b);
    const pos = [], idx = [], colors = [], uv = [];
    for (let j = 0; j <= sz; j++) for (let i = 0; i <= sx; i++) {
      const x = minX + (a + i) * step, z = minZ + (b + j) * step;
      pos.push(x, terrain(x, z), z);
      uv.push(x / 10, z / 10);
      tint.copy(tones[0]).lerp(tones[1], 0.47 + 0.33 * Math.sin(x * 0.041 + z * 0.031 + Math.cos(z * 0.039)))
        .lerp(tones[2], 0.22 + 0.12 * Math.sin(x * 0.016 - z * 0.027));
      colors.push(tint.r, tint.g, tint.b);
      if (i < sx && j < sz) {
        const k = j * (sx + 1) + i, n = k + sx + 1;
        idx.push(k, n, k + 1, k + 1, n, n + 1);
      }
    }
    addGeometry(pos, idx, gravel, 'ground', { colors, uv });
  }
  // Match the triangulated field height so props touch the visible ground.
  function heightAt(x, z) {
    const a = minX + Math.floor((x - minX) / step) * step;
    const b = minZ + Math.floor((z - minZ) / step) * step;
    const u = (x - a) / step, v = (z - b) / step;
    const p = terrain(a + step, b), q = terrain(a, b + step);
    return u + v <= 1 ? terrain(a, b) * (1 - u - v) + p * u + q * v :
      terrain(a + step, b + step) * (u + v - 1) + p * (1 - v) + q * (1 - u);
  }

  const g = data.gate;
  const baseLimit = i => S(i).hw - 1.25;
  const gateM = i => (S(i).t - g.t) * length;
  const bypassM = i => (S(i).t - (g.bypassT ?? g.t)) * length;
  const blend = (m, a, b, c, d) => smooth(m, a, b) * (1 - smooth(m, c, d));
  const lineSamples = samples.slice(0, N);
  const lineOptions = { bank: lineSamples.map(s => s.bank) };
  const racingLine = computeRacingLine(lineSamples, (i, side) => {
    const m = bypassM(i);
    return side > 0 ? mix(baseLimit(i), g.bypassMax, blend(m, -68, -33, 5, 29)) :
      mix(baseLimit(i), -g.bypassRejoin, blend(m, 3, 39, 42, 74));
  }, length, lineOptions);
  let shortcut;
  function quarryShortcutLine() {
    return shortcut ??= computeRacingLine(lineSamples, (i, side) => {
      const m = gateM(i);
      if (side > 0) return baseLimit(i);
      if (Math.abs(m) < 5) return -g.throughLat;
      return mix(baseLimit(i), -g.insideApex, blend(m, -108, -80, -40, -8));
    }, length, lineOptions);
  }
  const raycaster = new THREE.Raycaster();
  function castRay(origin, dir, far) {
    raycaster.set(origin, dir);
    raycaster.far = far;
    const hit = raycaster.intersectObjects(groundMeshes, false).find(h => h.distance > 0.0001);
    if (!hit) return null;
    return { point: hit.point, normal: hit.normal.clone().normalize(), surface: hit.object.userData.surface,
      distance: hit.distance };
  }
  function edgeInfo(pos, near = nearest(pos)) {
    return { ...edgeFraction(near.dist, near.sample.hw, near.sample.hw + KERB), runoff: false };
  }
  group.updateMatrixWorld(true);
  return {
    data, width: data.width, length, samples, sampleAt, indexAt, S, spanList, surf, strip, nearest, castRay,
    nearestRaw: (pos) => nearest(pos).dist, heightAt, roadYAt, group, groundMeshes, racingLine,
    lineY: (i, d = 0) => roadYAt(S(i), racingLine.offset[wrap(i)] + d),
    outline: samples.filter((s, i) => i % 6 === 0).map(s => [s.pos.x, s.pos.z]),
    isOnRoad: (pos, near = nearest(pos)) => near.dist <= near.sample.hw + KERB, edgeInfo,
    halfWidthAt: i => S(i).hw, kerbAt: () => KERB, kerbWidth: KERB, curb: KERB,
    boostPadAt: () => null, animate() {}, isWaterT: () => false, inSea: () => false,
    onShortcut: () => false, shortcutDist: () => Infinity, quarryShortcutLine,
    onAltPath: () => false, altPaths: [],
    inSkyCorridor: () => false, rings: [], skyPath: [], waterRanges: [], buoys: [], grandprix: false,
    fieldAt: () => 10, buildMs: Math.round(performance.now() - started), sampleCount: N,
    offroadColors: ['#c9c5bb', '#e1ddd4', '#a6aaa7'], apexColor: '#f4ce9d',
  };
}
