import * as THREE from 'three';
import { computeRacingLine, edgeFraction } from './racingLine.js';
import { applyHarborLight, harborLightMap, harborTowers } from './harborLight.js';

const UP = new THREE.Vector3(0, 1, 0);
const KERB = 0.82;
const APRON = 3.05;
const { clamp, lerp, smoothstep } = THREE.MathUtils;
export const harborShore = { x0: -390, x1: 435, z0: -290, z1: 175, floor: -0.27, water: -2.35 };
export const lampSpacing = 46;

function groundMaterial(light) {
  const material = new THREE.MeshStandardMaterial({ color: '#46474c', roughness: .78 });
  material.onBeforeCompile = shader => {
    applyHarborLight(shader, light);
    shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', `
      #include <color_fragment>
      vec2 paving = harborWorld.xz;
      vec2 grain = floor(paving*20.);
      float speckle = fract(52.9829189*fract(dot(grain,vec2(.06711056,.00583715))));
      float damp = sin(paving.x*.12+paving.y*.33+sin(paving.y*.087))*sin(paving.y*.26+paving.x*.042);
      vec2 tile = abs(fract(paving/vec2(8.,6.))-.5);
      float filtering = max(fwidth(paving.x)/8.,fwidth(paving.y)/6.);
      float seam = mix(1.-smoothstep(.468-filtering,.496+filtering,max(tile.x,tile.y)),.92,smoothstep(.05,.32,filtering));
      float stain = .1*sin(paving.x*.043+sin(paving.y*.126));
      float concrete = 1.-smoothstep(-.28,.10,harborWorld.y);
      vec3 asphaltColor = diffuseColor.rgb*(.92+.075*speckle+.15*damp);
      vec3 slabColor = vec3(.091,.100,.122)*(.66+.34*seam)*(.93+stain+.07*speckle);
      diffuseColor.rgb = mix(asphaltColor,slabColor,concrete);
    `);
  };
  material.customProgramCacheKey = () => 'harbor-surface';
  return material;
}

export function buildHarborTrack(data, scene) {
  const started = performance.now();
  const group = new THREE.Group();
  group.name = 'harborTrack';
  scene.add(group);
  const curve = new THREE.CatmullRomCurve3(data.points.map(p => new THREE.Vector3(...p)), true, 'centripetal');
  curve.arcLengthDivisions = data.points.length * 12;
  const length = curve.getLength(), count = Math.round(length / 1.65), ds = length / count;
  const wrap = i => ((i % count) + count) % count;
  const indexAt = t => wrap(Math.round(t * count));
  const gate = data.gate;
  const samples = Array.from({ length: count }, (_, i) => {
    const t = i / count, dist = i * ds, pos = curve.getPointAt(t), tan3 = curve.getTangentAt(t);
    const tan = tan3.clone().setY(0).normalize(), right = tan.clone().cross(UP);
    const corner = data.corners.find(c => t >= c.t0 && t <= c.t1);
    const fade = corner ? Math.min(20 / length, (corner.t1 - corner.t0) / 2) : 0;
    const bank = corner ? -corner.turn * THREE.MathUtils.degToRad(corner.bank) *
      smoothstep(t, corner.t0, corner.t0 + fade) * (1 - smoothstep(t, corner.t1 - fade, corner.t1)) : 0;
    const rightB = right.clone().multiplyScalar(Math.cos(bank)).addScaledVector(UP, Math.sin(bank));
    const up = rightB.clone().cross(tan3).normalize();
    const j = t * data.widths.length, k = Math.floor(j);
    const hw = lerp(data.widths[k], data.widths[(k + 1) % data.widths.length], j - k) / 2;
    const shortcutLat = t >= gate.entry && t <= gate.exit ? (gate.shortcutZ - pos.z) / right.z : 0;
    return { i, t, dist, pos, tan, tan3, right, rightB, up, hw, bank, land: true, shortcutLat,
      left: Math.max(hw, -shortcutLat + 5.6) };
  });
  const S = i => samples[wrap(i)];
  samples.push({ ...S(0), t: 1, dist: length });
  const sampleAt = t => S(indexAt(t));
  const surf = (s, lat, lift = 0, out = new THREE.Vector3()) =>
    out.copy(s.pos).addScaledVector(s.rightB, lat).addScaledVector(s.up, lift);
  const roadYAt = (s, lat) => s.pos.y + lat * s.rightB.y;
  const span = (start, end) => {
    const a = Math.round(start * count), b = Math.round(end * count);
    return Array.from({ length: b - a + 1 }, (_, n) => ({ ...S(a + n), dist: ds * (a + n) }));
  };
  const groundMeshes = [];
  function mesh(positions, indices, mat, surface, uv) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    if (uv) geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(indices);
    if (surface || !mat.isMeshBasicMaterial) geo.computeVertexNormals();
    const object = new THREE.Mesh(geo, mat);
    object.receiveShadow = true;
    // A generic material clone drops the ground's onBeforeCompile light map.
    if (mat === slab) object.userData.noBatch = true;
    if (surface) {
      object.userData.surface = surface;
      groundMeshes.push(object);
    }
    group.add(object);
    return object;
  }
  function strip(list, profile, material, surface, step = 84, repeat = 8, paintBatch) {
    const v = new THREE.Vector3();
    for (let a = 0; a < list.length - 1; a += step) {
      const b = Math.min(list.length - 1, a + step), pos = [], idx = [], uv = [];
      for (let i = a; i <= b; i++) {
        const s = list[i], cross = profile(s);
        for (let k = 0; k < cross.length; k++) {
          const [lat, height] = cross[k];
          surf(s, lat, height, v);
          pos.push(v.x, v.y, v.z);
          uv.push(lat / s.hw, s.dist / repeat);
          if (i === b || k === cross.length - 1) continue;
          const j = (i - a) * cross.length + k, next = j + cross.length;
          idx.push(j, j + 1, next, j + 1, next + 1, next);
        }
      }
      if (paintBatch) {
        let layers = paintBatch.get(material);
        if (!layers) paintBatch.set(material, layers = { pos: [], idx: [], uv: [] });
        const offset = layers.pos.length / 3;
        layers.pos.push(...pos);
        layers.idx.push(...idx.map(i => i + offset));
        layers.uv.push(...uv);
      } else {
        mesh(pos, idx, material, surface, uv);
      }
    }
  }

  const { x0, x1, z0, z1, floor } = harborShore;
  const channel = data.bridge.channel;
  const towers = harborTowers({ sampleAt, surf, length, data, isLand }, harborShore, lampSpacing);
  const light = harborLightMap(towers);
  const slab = groundMaterial(light);
  const paint = color => new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide });
  const yellow = paint('#e6b64f'), cream = paint('#c8d4d5'), charcoal = paint('#313944');
  const warningAmber = paint('#e7a94c'), warningCream = paint('#e9e2cc');
  const cyan = paint('#54a3b2');
  const curbMat = new THREE.MeshStandardMaterial({ color: '#7a7b7c', roughness: 0.84 });
  const railMat = new THREE.MeshStandardMaterial({ color: '#788492', side: THREE.DoubleSide, metalness: .22, roughness: .58 });
  const left = s => s.left, right = s => s.hw;
  strip(samples, s => [[-s.left, 0], [0, 0], [s.hw, 0]], slab, 'road', 82, lampSpacing);
  for (const side of [-1, 1]) {
    const edge = s => side * (side < 0 ? left(s) : right(s));
    const ordered = p => side < 0 ? p.reverse() : p;
    strip(samples, s => ordered([[edge(s), 0], [edge(s) + side * KERB, -.025]]), curbMat, 'road');
    strip(samples, s => ordered([[edge(s) + side * KERB, -.025], [edge(s) + side * APRON, -.27]]), slab, 'ground');
    strip(samples, s => ordered([[edge(s) - side * .44, .028], [edge(s) - side * .20, .028]]), yellow);
    const rail = s => edge(s) + side * (APRON - .18);
    strip(samples, s => ordered([[rail(s), -.27], [rail(s), .12], [rail(s) + side * .11, .72],
      [rail(s) + side * .26, .78]]), railMat, 'wall');
  }

  for (const c of data.corners) {
    const batch = new Map();
    const marked = ['T3', 'T6', 'T8', 'T9', 'T10'].includes(c.id);
    const color = marked ? [warningCream, warningAmber] : [cream, charcoal];
    const begin = c.t0 + (marked ? -9 : 2) / length;
    for (let t = begin, i = 0; t + 2.25 / length < c.t1; t += 3.1 / length, i++) {
      const edge = s => c.turn * s.hw;
      const width = marked ? .65 : .55;
      strip(span(t, t + 2.25 / length), s => [[edge(s) - width, .038], [edge(s) + width, .031]],
        color[i % 2], undefined, 84, 8, batch);
    }
    for (const [mat, { pos, idx, uv }] of batch) mesh(pos, idx, mat, undefined, uv);
  }
  for (let i = 0; i < 16; i++) {
    const a = -9 + i * 1.125, mat = i % 2 ? cream : charcoal;
    strip(span(-1.8 / length, 0), () => [[a, .033], [a + 1.125, .033]], mat);
    strip(span(0, 1.8 / length), () => [[a, .033], [a + 1.125, .033]], i % 2 ? charcoal : cream);
  }
  const split = span(gate.entry, gate.exit).filter(s => s.shortcutLat < -10);
  const divider = s => Math.max(s.shortcutLat + 5.9, (s.shortcutLat - s.hw) / 2);
  strip(split, s => [[s.shortcutLat + 4.2, .038], [s.shortcutLat + 4.43, .038]], cyan);
  const gatePaint = new Map();
  // Paint the choice once the wide shared apron has opened up before the crane.
  for (const m of [-55, -33]) for (const route of ['branch', 'main']) {
    const start = gate.t + m / length, tip = start + 4.1 / length;
    const lane = s => route === 'branch' ? s.shortcutLat : 0;
    const color = route === 'branch' ? cyan : warningCream;
    strip(span(start, tip), s => [[lane(s) - .17, .043], [lane(s) + .17, .043]], color, undefined, 84, 8, gatePaint);
    const shoulder = tip - 1.9 / length;
    for (const side of [-1, 1]) {
      strip(span(shoulder, tip), s => {
        const lat = lane(s) + side * Math.max(0, (tip - s.dist / length) * length) * .55;
        return [[lat - .18, .044], [lat + .18, .044]];
      }, color, undefined, 84, 8, gatePaint);
    }
  }
  for (let m = -10; m <= 13; m += 5.75) {
    const a = gate.t + m / length, b = a + 2.2 / length;
    strip(span(a, b), s => {
      const lat = s.shortcutLat - 4.4 + (s.dist / length - a) * length * .36;
      return [[lat, .041], [lat + .48, .041]];
    }, yellow, undefined, 84, 8, gatePaint);
    strip(span(a, b), s => {
      const lat = s.shortcutLat + 4.27 - (s.dist / length - a) * length * .36;
      return [[lat, .041], [lat + .48, .041]];
    }, yellow, undefined, 84, 8, gatePaint);
  }
  for (let i = 2; i < split.length - 4; i += 6) {
    strip(split.slice(i, i + 4), s => [[divider(s) - .16, .035], [divider(s) + .16, .035]],
      yellow, undefined, 84, 8, gatePaint);
  }
  for (const [mat, { pos, idx, uv }] of gatePaint) mesh(pos, idx, mat, undefined, uv);

  function yard(xa, xb, za, zb) {
    // Keep small collision triangles in larger visible chunks.
    for (let xc = xa; xc < xb; xc += 162) for (let zc = za; zc < zb; zc += 162) {
      const xEnd = Math.min(xb, xc + 162), zEnd = Math.min(zb, zc + 162);
      const positions = [], indices = [];
      for (let x = xc; x < xEnd; x += 54) for (let z = zc; z < zEnd; z += 54) {
        const xx = Math.min(xEnd, x + 54), zz = Math.min(zEnd, z + 54), i = positions.length / 3;
        positions.push(x, floor, z, xx, floor, z, x, floor, zz, xx, floor, zz);
        indices.push(i, i + 2, i + 1, i + 1, i + 2, i + 3);
      }
      mesh(positions, indices, slab, 'ground');
    }
  }
  yard(channel.x, x1, z0, z1);
  yard(x0, channel.x, z0, channel.z0);
  yard(x0, channel.x, channel.z1, z1);
  function isLand(x, z) {
    return x >= x0 && x <= x1 && z >= z0 && z <= z1 && !(x < channel.x && z > channel.z0 && z < channel.z1);
  }
  // Extra paved collision follows the deck instead of the concrete below it.
  const lineSamples = samples.slice(0, count);
  const options = { bank: lineSamples.map(s => s.bank) };
  const baseLimit = i => S(i).hw - 1.45;
  const racingLine = computeRacingLine(lineSamples, (i) => baseLimit(i), length, options);
  let alternate;
  function shortcutLine() {
    return alternate ??= computeRacingLine(lineSamples, (i, side) => {
      const s = S(i);
      const blend = smoothstep(s.t, gate.entry, gate.entry + 40 / length) *
        (1 - smoothstep(s.t, gate.exit - 45 / length, gate.exit));
      const target = s.shortcutLat;
      return side > 0 ? lerp(baseLimit(i), target + 1.25, blend) : lerp(baseLimit(i), -target + 1.25, blend);
    }, length, options);
  }
  function nearest(pos) {
    let best = Infinity, sample = S(0);
    for (const s of lineSamples) {
      const d = (s.pos.x - pos.x) ** 2 + (s.pos.z - pos.z) ** 2 + 3 * (s.pos.y - pos.y) ** 2;
      if (d < best) { best = d; sample = s; }
    }
    const dx = pos.x - sample.pos.x, dz = pos.z - sample.pos.z;
    return { sample, index: sample.i, t: sample.t, dist: Math.hypot(dx, dz),
      lateral: dx * sample.right.x + dz * sample.right.z };
  }
  const caster = new THREE.Raycaster();
  function castRay(origin, direction, far) {
    caster.set(origin, direction);
    caster.far = far;
    const hit = caster.intersectObjects(groundMeshes, false).find(h => h.distance > .0001);
    if (!hit) return null;
    const normal = hit.normal.clone().normalize();
    return { point: hit.point, normal, surface: hit.object.userData.surface, distance: hit.distance };
  }
  function edgeInfo(pos, near = nearest(pos)) {
    const w = near.lateral < 0 ? near.sample.left : near.sample.hw;
    return { ...edgeFraction(Math.abs(near.lateral), w, w + KERB), runoff: false };
  }
  group.updateMatrixWorld(true);
  return {
    data, group, width: data.width, length, samples, sampleAt, indexAt, S, surf, strip, span, roadYAt, shortcutLine, towers,
    nearest, nearestRaw: pos => nearest(pos).dist, castRay, groundMeshes, racingLine, edgeInfo, isLand,
    lineY: (i, d = 0) => roadYAt(S(i), racingLine.offset[wrap(i)] + d),
    heightAt: (x, z) => isLand(x, z) ? floor : harborShore.water,
    outline: lineSamples.filter((s, i) => i % 6 === 0).map(s => [s.pos.x, s.pos.z]),
    isOnRoad: (pos, near = nearest(pos)) => Math.abs(near.lateral) <= (near.lateral < 0 ? near.sample.left : near.sample.hw) + KERB,
    railLimit: near => near.sample.left === near.sample.hw ? near.sample.hw + APRON - .18 : null,
    halfWidthAt: i => S(i).hw, kerbAt: () => KERB, kerbWidth: KERB, curb: KERB,
    onShortcut: () => false, shortcutDist: () => Infinity, onAltPath: () => false, altPaths: [],
    boostPadAt: () => null, isWaterT: () => false, inSea: () => false, animate() {},
    inSkyCorridor: () => false, rings: [], skyPath: [], waterRanges: [], buoys: [], grandprix: false,
    fieldAt: () => 10, buildMs: Math.round(performance.now() - started), sampleCount: count,
    offroadColors: ['#586472', '#78808a', '#92949a'], apexColor: '#ffbd51',
  };
}
