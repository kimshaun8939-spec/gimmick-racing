import * as THREE from 'three';
import { canvasTexture } from './glacierTrack.js';
import { drawStartingGrid } from './raceSystem.js';
import { computeRacingLine, edgeFraction } from './racingLine.js';
import { creekDepth, groundNoise, naturalHeight, terrainBounds, terrainMaterial, tintTerrain } from './rallyTerrain.js';

const { clamp, lerp, smoothstep } = THREE.MathUtils;
const vertical = new THREE.Vector3(0, 1, 0);
const verge = .55;
const rail = 1.3;

function roadMaterial() {
  const material = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .96 });
  const asphalt = new THREE.Color('#4d4c4d'), clay = new THREE.Color('#a25f43'), gravel = new THREE.Color('#c09870');
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, { rallyAsphalt: { value: asphalt }, rallyClay: { value: clay }, rallyGravel: { value: gravel } });
    shader.vertexShader = 'attribute float dirt; varying vec4 rallyRoad; varying vec2 rallyRoadXZ;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nrallyRoad = vec4(uv, position.y, dirt); rallyRoadXZ = position.xz;');
    shader.fragmentShader = `
      varying vec4 rallyRoad;
      varying vec2 rallyRoadXZ;
      uniform vec3 rallyAsphalt, rallyClay, rallyGravel;
      ${groundNoise}
      float rallyPebble(vec2 p, float footprint) {
        vec2 cell = floor(p);
        vec2 grit = vec2(rallyHash(cell), rallyHash(cell.yx + 17.));
        vec2 local = fract(p) - (.5 + (grit - .5)*.45);
        float stone = 1. - smoothstep(.075, .19, length(local*vec2(1.,1.22)));
        return stone * (grit.x - .29) * (1. - smoothstep(.14,.57,footprint));
      }
      float rallyRut(float u, float center, float gap, float softness) {
        return 1. - smoothstep(softness*.27, softness, abs(abs(u-center)-gap));
      }
    ` + shader.fragmentShader.replace('#include <color_fragment>', `
      #include <color_fragment>
      vec2 p = rallyRoadXZ;
      float u = rallyRoad.x, m = rallyRoad.y;
      float branch = step(2.5, rallyRoad.w);
      float dirtK = clamp(rallyRoad.w, 0., 1.);
      float apronK = clamp(rallyRoad.w-1.,0.,1.)*(1.-branch);
      vec2 q=mat2(.866,.5,-.5,.866)*p;
      float aa=length(fwidth(q));
      float grain=(rallyNoise(q*25.)-.5)*(1.-smoothstep(.018,.10,aa));
      float broad = rallyNoise(q*.32);
      float loose = rallyNoise(q*1.6 + 1.8*broad);
      float drift = .014*(rallyNoise(vec2(m*.035,3.))-.5) + .008*sin(m*.07);
      float wheel = mix(max(rallyRut(u,.31+drift,.043,.039), rallyRut(u,.68+drift,.043,.037)),
        rallyRut(u,.50+drift,.071,.060), branch);
      wheel *= .61 + .39*rallyNoise(vec2(m*.37,u*26.));
      float dusty = rallyNoise(vec2(u*38.+1.6*broad, m*.14));
      float stone = rallyPebble(q*3.6, aa*3.6) + .44*rallyPebble(q*8.1+23.,aa*8.1);
      float edge = smoothstep(.34,.50,abs(u-.5));
      vec3 dirtCol = mix(rallyClay,rallyGravel,.12 + .33*broad + .21*edge + .13*dusty);
      dirtCol *= .87 + .23*loose + .28*grain - .29*wheel
        + stone*(.96 + .30*edge - .60*wheel);
      float wear = sin(m*.029+u*12.)*sin(m*.12-u*17.);
      float repair=step(.994,sin(u*31.+sin(m*.075)*.14))*smoothstep(.8,.98,sin(m*.043+u*13.));
      vec3 pavement = rallyAsphalt*(.91+.32*grain+.12*loose+.064*wear-.058*wheel-.12*repair);
      pavement = mix(pavement, rallyGravel, .06*edge*(.3+.7*loose));
      diffuseColor.rgb *= mix(mix(pavement,dirtCol,dirtK), rallyGravel*(.76+.29*broad+.26*grain),apronK);
    `);
  };
  material.customProgramCacheKey = () => 'rally-road';
  return material;
}

export function buildTrack(data, scene) {
  const started = performance.now();
  const group = new THREE.Group();
  group.name = 'rally-track';
  scene.add(group);
  const curve = new THREE.CatmullRomCurve3(data.points.map(p => new THREE.Vector3(...p)), true);
  curve.arcLengthDivisions = data.points.length * 9;
  const length = curve.getLength();
  const count = Math.round(length / 2);
  const spacing = length / count;
  const wrap = i => ((i % count) + count) % count;
  const indexAt = t => wrap(Math.round(t * count));
  const rangeWeight = (t, range, metres) => smoothstep((t - range.t0) * length, 0, metres) *
    smoothstep((range.t1 - t) * length, 0, metres);
  const cut = data.cutoff;
  const cutWeight = t => smoothstep(t, cut.t0, cut.fullFrom) * (1 - smoothstep(t, cut.fullTo, cut.t1));
  const samples = Array.from({ length: count }, (_, i) => {
    const t = i / count, pos = curve.getPointAt(t), tan3 = curve.getTangentAt(t);
    const tan = tan3.clone().setY(0).normalize(), right = tan.clone().cross(vertical);
    const c = data.corners.find(c => t >= c.t0 && t <= c.t1);
    const bank = c ? -c.turn * THREE.MathUtils.degToRad(c.bank) * rangeWeight(t, c, 17) : 0;
    const rightB = right.clone().multiplyScalar(Math.cos(bank)).addScaledVector(vertical, Math.sin(bank));
    const up = rightB.clone().cross(tan3).normalize();
    const widthIndex = t * data.widths.length, j = Math.floor(widthIndex);
    const hw = lerp(data.widths[j], data.widths[(j + 1) % data.widths.length], widthIndex - j) / 2;
    return { i, t, pos, tan, tan3, right, rightB, up, bank, hw, dist: i * spacing,
      dirt: rangeWeight(t, data.dirt, 14), land: true };
  });
  const S = i => samples[wrap(i)];
  const sampleAt = t => S(indexAt(t));
  function spanList(a, b) {
    return Array.from({ length: b - a + 1 }, (_, j) => {
      const i = a + j;
      return i >= 0 && i < count ? S(i) : { ...S(i), t: i / count, dist: i * spacing };
    });
  }
  const surf = (s, lat, lift = 0, out = new THREE.Vector3()) => out.copy(s.pos).addScaledVector(s.rightB, lat).addScaledVector(s.up, lift);
  const roadYAt = (s, lat) => s.pos.y + lat * Math.tan(s.bank);
  const onBridge = s => s.t >= data.bridge.t0 && s.t <= data.bridge.t1;
  const hasCut = s => s.t >= cut.t0 && s.t <= cut.t1;
  const apron = (s, side) => onBridge(s) ? rail + .48 : side === cut.side && hasCut(s) ? .7 : 4.6;

  const cell = 25, bins = new Map();
  const key = (x, z) => x * 1000003 + z;
  for (const s of samples) {
    const id = key(Math.floor(s.pos.x / cell), Math.floor(s.pos.z / cell));
    if (!bins.has(id)) bins.set(id, []);
    bins.get(id).push(s);
  }
  function closest(x, z, radius) {
    let best = Infinity, sample;
    for (let i = Math.floor((x - radius) / cell); i <= Math.floor((x + radius) / cell); i++) {
      for (let j = Math.floor((z - radius) / cell); j <= Math.floor((z + radius) / cell); j++) {
        const bucket = bins.get(key(i, j));
        if (!bucket) continue;
        for (const s of bucket) {
          const d = (x - s.pos.x) ** 2 + (z - s.pos.z) ** 2;
          if (d < best) { best = d; sample = s; }
        }
      }
    }
    return sample;
  }
  function nearest(pos) {
    let sample = closest(pos.x, pos.z, 38);
    if (!sample) {
      let best = Infinity;
      for (const s of samples) {
        const d = (pos.x - s.pos.x) ** 2 + (pos.z - s.pos.z) ** 2;
        if (d < best) { sample = s; best = d; }
      }
    }
    const dx = pos.x - sample.pos.x, dz = pos.z - sample.pos.z;
    return { sample, index: sample.i, t: sample.t, dist: Math.hypot(dx, dz), lateral: dx * sample.right.x + dz * sample.right.z };
  }
  function nearestXZ(x, z, radius = 40) {
    const s = closest(x, z, radius);
    return s ? Math.hypot(x - s.pos.x, z - s.pos.z) : Infinity;
  }
  const cutSamples = spanList(indexAt(cut.t0), indexAt(cut.t1)).map(s => {
    const factor = cutWeight(s.t);
    const pos = surf(s, cut.side * cut.offset * factor);
    pos.x += cut.advance * factor;
    const paved = closest(pos.x, pos.z, 34);
    const dist = paved ? Math.hypot(pos.x-paved.pos.x,pos.z-paved.pos.z) : Infinity;
    const fromBase = paved ? roadYAt(paved, (pos.x-paved.pos.x)*paved.right.x+(pos.z-paved.pos.z)*paved.right.z) : pos.y;
    pos.y = lerp(fromBase, pos.y + .18, smoothstep(dist, 8, 25));
    return { ...s, pos, separation: dist, groundY: pos.y };
  });
  for (const [i, s] of cutSamples.entries()) {
    s.tan3 = cutSamples[Math.min(i+1,cutSamples.length-1)].pos.clone()
      .sub(cutSamples[Math.max(0,i-1)].pos).normalize();
    s.tan = s.tan3.clone().setY(0).normalize();
    s.rightB = s.right = s.tan.clone().cross(vertical);
    s.up = s.right.clone().cross(s.tan3).normalize();
  }
  const cutBins = new Map();
  for (const s of cutSamples) {
    const id = key(Math.floor(s.pos.x / cell), Math.floor(s.pos.z / cell));
    if (!cutBins.has(id)) cutBins.set(id, []);
    cutBins.get(id).push(s);
  }
  function nearestCut(x, z, radius = 14) {
    let best = radius ** 2, site;
    for (let i = Math.floor((x-radius)/cell); i <= Math.floor((x+radius)/cell); i++) {
      for (let j = Math.floor((z-radius)/cell); j <= Math.floor((z+radius)/cell); j++) {
        for (const s of cutBins.get(key(i,j)) || []) {
          const d = (x-s.pos.x)**2+(z-s.pos.z)**2;
          if (d < best) { best = d; site = s; }
        }
      }
    }
    return site ? { s:site, distance:Math.sqrt(best) } : null;
  }
  function terrain(x, z) {
    const natural = naturalHeight(x, z);
    const s = closest(x, z, 67);
    const branch = nearestCut(x,z,23);
    if (!s && !branch) return [natural, 99];
    if (!s) return [lerp(branch.s.groundY-.70, natural, smoothstep(branch.distance,cut.half+2,21)),branch.distance-cut.half];
    const dx = x - s.pos.x, dz = z - s.pos.z;
    const lat = dx * s.right.x + dz * s.right.z, side = Math.sign(lat);
    const beyond = Math.hypot(dx, dz) - s.hw;
    const vergeWidth = apron(s, side);
    const roadBed = .32 + .61 * (1 - smoothstep(beyond, 0, 6));
    const edge = roadYAt(s, clamp(lat, -s.hw, s.hw)) - roadBed;
    const far = smoothstep(beyond - vergeWidth, 2, 27);
    const gap = creekDepth(x, z) * (onBridge(s) ? 1 : 0);
    const original = lerp(edge, natural, Math.max(far, gap));
    const grade = branch && beyond > 0 ? (1-smoothstep(branch.distance,cut.half+1,cut.half+13))*smoothstep(beyond,0,4) : 0;
    return [lerp(original, (branch?.s.groundY ?? 0)-.73, grade), Math.min(beyond, (branch?.distance ?? Infinity)-cut.half)];
  }

  const groundMeshes = [];
  function mesh(positions, indices, material, { uv, dirt, normals, colors, surface } = {}) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    if (uv) geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    if (dirt) geometry.setAttribute('dirt', new THREE.Float32BufferAttribute(dirt, 1));
    if (colors) geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geometry.setIndex(indices);
    if (normals) geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    else geometry.computeVertexNormals();
    const object = new THREE.Mesh(geometry, material);
    object.receiveShadow = true;
    if (material === asphalt) object.userData.noBatch = true;
    if (surface) { object.userData.surface = surface; groundMeshes.push(object); }
    group.add(object);
    return object;
  }
  function strip(list, profile, material, { surface, flat = true, flip = false, chunk = 80, adjust } = {}) {
    for (let a = 0; a < list.length - 1; a += chunk) {
      const b = Math.min(list.length - 1, a + chunk);
      const positions = [], uv = [], dirt = [], normals = [], indices = [];
      const point = new THREE.Vector3();
      for (let i = a; i <= b; i++) {
        const s = list[i], row = profile(s);
        for (let j = 0; j < row.length; j++) {
          const [lat, lift = 0, grade = s.dirt] = row[j];
          surf(s, lat, lift, point);
          adjust?.(point);
          positions.push(...point.toArray());
          uv.push(j / (row.length - 1), s.dist);
          dirt.push(grade);
          normals.push(...s.up.toArray());
          const k = (i - a) * row.length + j, n = k + row.length;
          if (i === b || j === row.length - 1) continue;
          if (flip) indices.push(k, n, k + 1, k + 1, n, n + 1);
          else indices.push(k, k + 1, n, k + 1, n + 1, n);
        }
      }
      mesh(positions, indices, material, { surface, uv, dirt, normals: flat ? normals : null });
    }
  }

  const asphalt = roadMaterial();
  const paint = new THREE.MeshBasicMaterial({ color: '#e6dbc3' });
  const railSteel = new THREE.MeshStandardMaterial({ color: '#605b52', roughness: .76, side: THREE.DoubleSide });
  const loop = spanList(0, count);
  strip(loop, s => [[-s.hw], [s.hw]], asphalt, { surface: 'ground' });
  for (const side of [-1, 1]) {
    strip(loop, s => [[side * s.hw, 0, lerp(1.55, 1.18, s.dirt)], [side * (s.hw + apron(s, side)), -.16, 1.86]],
      asphalt, { flip: side < 0, surface: 'ground' });
  }
  function paintRange(from, to, side) {
    if (to <= from) return;
    strip(spanList(from, to), s => [[side * (s.hw - .42), .024], [side * (s.hw - .26), .024]], paint, { flip: side < 0 });
  }
  for (const side of [-1, 1]) {
    const stops = [data.dirt, ...(side === cut.side ? [cut] : [])];
    let current = 0;
    for (const stop of stops) {
      paintRange(current, indexAt(stop.t0), side);
      current = indexAt(stop.t1);
    }
    paintRange(current, count, side);
  }
  // Keep the paved edge marked wherever the dirt lane has fully split away.
  const separated = cutSamples.filter(s => s.separation > 17);
  if (separated.length > 1) paintRange(separated[0].i, separated.at(-1).i, cut.side);
  strip(cutSamples, s => {
    // Keep the inside line visible at the fork, from the paved edge onwards.
    const half = Math.max(0, cut.half * smoothstep(s.separation,3.8,10));
    const hidden = .06 * (1-smoothstep(s.separation,5,13)) - .019;
    return [-1,-.75,-.5,-.25,0,.25,.5,.75,1].map(u=>[u*half,-hidden,3]);
  }, asphalt, { surface: 'ground', flat: false, adjust(p) {
    const s = closest(p.x,p.z,17);
    if (!s) return;
    const dx=p.x-s.pos.x, dz=p.z-s.pos.z, lat=dx*s.right.x+dz*s.right.z;
    const blend=smoothstep(Math.abs(lat)-s.hw,.85,5.1);
    const paved=s.pos.y-(dx*s.up.x+dz*s.up.z)/s.up.y;
    p.y=lerp(paved-.026,p.y,blend);
  } });

  const bridgeSamples = spanList(indexAt(data.bridge.t0), indexAt(data.bridge.t1));
  for (const side of [-1, 1]) {
    strip(bridgeSamples, s => [[side * (s.hw + rail), -.12], [side * (s.hw + rail), 1.25]],
      railSteel, { flip: side < 0, surface: 'wall', flat: false });
  }
  const checker = canvasTexture(144, 24, (ctx, w, h) => {
    for (let y = 0; y < 2; y++) for (let x = 0; x < 14; x++) {
      ctx.fillStyle = (x + y) % 2 ? '#eee3cb' : '#332b2b';
      ctx.fillRect(x * w / 14, y * h / 2, w / 14 + .2, h / 2);
    }
  });
  const line = new THREE.Mesh(new THREE.PlaneGeometry(samples[0].hw * 2, 1.8),
    new THREE.MeshStandardMaterial({ map: checker, roughness: .81 }));
  const start = samples[0];
  line.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(start.rightB, start.tan3.clone().negate(), start.up));
  line.position.copy(surf(start, 0, .043));
  group.add(line);
  drawStartingGrid(group, { length, width: data.width, samples: loop, sampleAt });

  const bounds = terrainBounds, { x, z, step, nx, nz } = bounds;
  const levels = new Float32Array((nx + 1) * (nz + 1)), distances = new Float32Array(levels.length);
  const at = (i, j) => j * (nx + 1) + i;
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
    const [y, d] = terrain(x + i * step, z + j * step);
    levels[at(i, j)] = y; distances[at(i, j)] = d;
  }
  function heightAt(px, pz) {
    const fx = (px - x) / step, fz = (pz - z) / step, i = Math.floor(fx), j = Math.floor(fz);
    if (i < 0 || j < 0 || i >= nx || j >= nz) return naturalHeight(px, pz);
    const u = fx - i, v = fz - j, p = levels[at(i + 1, j)], q = levels[at(i, j + 1)];
    return u + v <= 1 ? levels[at(i, j)] * (1 - u - v) + p * u + q * v :
      levels[at(i+1, j+1)] * (u + v - 1) + p * (1 - v) + q * (1 - u);
  }
  const earth = terrainMaterial(), tint = new THREE.Color(), tile = 33;
  for (let j = 0; j < nz; j += tile) for (let i = 0; i < nx; i += tile) {
    const w = Math.min(tile, nx - i), h = Math.min(tile, nz - j);
    const positions = [], indices = [], colors = [], normals = [];
    for (let v = 0; v <= h; v++) for (let u = 0; u <= w; u++) {
      const a = i + u, b = j + v, k = at(a, b);
      const sx = (levels[at(Math.min(nx, a + 1), b)] - levels[at(Math.max(0, a - 1), b)]) / (2 * step);
      const sz = (levels[at(a, Math.min(nz, b + 1))] - levels[at(a, Math.max(0, b - 1))]) / (2 * step);
      const px = x + a * step, pz = z + b * step;
      positions.push(px, levels[k], pz);
      const n = Math.hypot(sx, 1, sz);
      normals.push(-sx / n, 1 / n, -sz / n);
      tintTerrain(tint, px, levels[k], pz, Math.hypot(sx, sz), distances[k]);
      colors.push(tint.r, tint.g, tint.b);
      if (u < w && v < h) {
        const q = v * (w + 1) + u, r = q + w + 1;
        indices.push(q, r, q + 1, q + 1, r, r + 1);
      }
    }
    const local = x + i * step < 540 && x + (i+w) * step > -550 &&
      z + j * step < 325 && z + (j+h) * step > -337;
    const patch = mesh(positions, indices, earth, { colors, normals, surface: local ? 'ground' : undefined });
    patch.userData.noBatch = true;
  }

  const racingLine = computeRacingLine(samples, i => S(i).hw - 1.65, length, { bank: samples.map(s => s.bank) });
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
    const s = n.sample, d = Math.abs(n.lateral);
    const base = edgeFraction(d, s.hw, s.hw + verge);
    const mainOff = Math.max(base.off, s.dirt * data.dirt.off);
    const match = Math.abs(n.lateral) > s.hw-1.8 ? nearestCut(pos.x,pos.z,cut.half+2) : null;
    const branch = match ? 1-smoothstep(match.distance,cut.half-.9,cut.half+1) : 0;
    const exposure = smoothstep(d,s.hw-1.1,s.hw+.8);
    const off = lerp(mainOff,cut.off,exposure*branch);
    return { kerb:base.kerb*(1-branch), off, runoff:false };
  }
  function onAltPath(pos, margin = .2) {
    const n = nearest(pos);
    return Math.abs(n.lateral) > n.sample.hw &&
      !!nearestCut(pos.x,pos.z,cut.half+margin);
  }
  group.updateMatrixWorld(true);
  return {
    data, group, length, width: data.width, samples: loop, sampleCount: count, samplesBetween: spanList,
    S, sampleAt, indexAt, surf, roadYAt, nearest, nearestXZ, heightAt, onBridge, castRay, groundMeshes, racingLine,
    lineY: (i, offset = 0) => roadYAt(S(i), racingLine.offset[wrap(i)] + offset),
    nearestRaw: pos => nearest(pos).dist,
    outline: loop.filter((_, i) => i % 7 === 0).map(s => [s.pos.x, s.pos.z]),
    cutoff: { samples: cutSamples, nearest: nearestCut },
    isOnRoad: (pos, n = nearest(pos)) => Math.abs(n.lateral) <= n.sample.hw + verge || !!nearestCut(pos.x,pos.z,cut.half),
    edgeInfo, halfWidthAt: i => S(i).hw, kerbAt: () => verge, kerbWidth: verge,
    railLimit: n => onBridge(n.sample) ? n.sample.hw + rail : null,
    onAltPath, altPaths: [{ samples: cutSamples, half: cut.half }],
    onShortcut: pos => onAltPath(pos, .3), shortcutDist: pos => nearestCut(pos.x,pos.z,15)?.distance ?? Infinity,
    boostPadAt: () => null, animate() {}, isWaterT: () => false, inSea: () => false,
    inSkyCorridor: () => false, rings: [], skyPath: [], waterRanges: [], buoys: [],
    fieldAt: () => 9, buildMs: Math.round(performance.now() - started),
    offroadColors: ['#ad6746', '#b77d56', '#be9568'], apexColor: '#f1b869',
  };
}
