import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { computeRacingLine, edgeFraction } from './racingLine.js';
import { drawStartingGrid } from './raceSystem.js';
import { canvasTexture, seededRandom } from './glacierTrack.js';

const UP = new THREE.Vector3(0, 1, 0);
const { clamp, lerp, smoothstep } = THREE.MathUtils;
const SHOULDER = 1;
const CELL = 20;
const key = (x, z) => x * 100003 + z;
const mat = (color, options) => new THREE.MeshStandardMaterial({ color, roughness: .89, ...options });

function sampled(points, closed, step) {
  const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)), closed, 'centripetal');
  curve.arcLengthDivisions = points.length * 12;
  const length = curve.getLength(), count = Math.round(length / step);
  const samples = Array.from({ length: count + Number(!closed) }, (_, i) => {
    const t = i / count, pos = curve.getPointAt(t), tan3 = curve.getTangentAt(t);
    const tan = tan3.clone().setY(0).normalize(), right = tan.clone().cross(UP);
    return { i, t, pos, tan3, tan, right, dist: length * t, land: true };
  });
  return { length, samples };
}

export function buildTrack(data, scene) {
  const { length, samples } = sampled(data.points, true, 2);
  const count = samples.length, ds = length / count;
  const group = new THREE.Group(), collision = [];
  group.name = 'Blossom racing roads';
  scene.add(group);
  const wrap = i => (i % count + count) % count;
  const S = i => samples[wrap(i)], indexAt = t => wrap(Math.round(t * count));
  const sampleAt = t => S(indexAt(t));
  const surf = (s, lat = 0, y = 0, out = new THREE.Vector3()) =>
    out.copy(s.pos).addScaledVector(s.rightB, lat).addScaledVector(s.up, y);
  const cells = new Map();
  for (const s of samples) {
    const c = data.corners.find(q => s.t >= q.t0 - .008 && s.t <= q.t1 + .008);
    const envelope = c ? smoothstep(s.t, c.t0 - .008, c.t0 + .005) *
      (1 - smoothstep(s.t, c.t1 - .005, c.t1 + .008)) : 0;
    s.bank = c && c.id !== 'T3' ? -c.side * envelope * (c.radius >= 100 ? .082 : .045) : 0;
    s.hw = data.width / 2 + (c && ['T1', 'T5', 'T9'].includes(c.id) ? envelope * .5 : 0);
    s.corner = c;
    s.rightB = s.right.clone().multiplyScalar(Math.cos(s.bank)).addScaledVector(UP, Math.sin(s.bank));
    s.up = s.rightB.clone().cross(s.tan3).normalize();
    const id = key(Math.floor(s.pos.x / CELL), Math.floor(s.pos.z / CELL));
    if (!cells.has(id)) cells.set(id, []);
    cells.get(id).push(s);
  }
  function nearestMain(pos, search = 1) {
    const x = Math.floor(pos.x / CELL), z = Math.floor(pos.z / CELL);
    let s, best = Infinity;
    function check(p) {
      const d = (p.pos.x - pos.x) ** 2 + (p.pos.z - pos.z) ** 2;
      if (d < best) { s = p; best = d; }
    }
    for (let dx = -search; dx <= search; dx++) for (let dz = -search; dz <= search; dz++) {
      const bucket = cells.get(key(x + dx, z + dz));
      if (bucket) bucket.forEach(check);
    }
    if (!s) for (let i = 0; i < count; i++) check(samples[i]);
    const dx = pos.x - s.pos.x, dz = pos.z - s.pos.z;
    return { index: s.i, t: s.t, sample: s, dist: Math.sqrt(best), lateral: dx * s.right.x + dz * s.right.z };
  }
  function nearbyMain(x, z) {
    const ix = Math.floor(x / CELL), iz = Math.floor(z / CELL);
    let s, d2 = Infinity;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      const bucket = cells.get(key(ix + i, iz + j));
      if (!bucket) continue;
      for (const p of bucket) {
        const d = (p.pos.x - x) ** 2 + (p.pos.z - z) ** 2;
        if (d < d2) { d2 = d; s = p; }
      }
    }
    return { sample: s, dist: Math.sqrt(d2) };
  }

  const branch = sampled(data.underpass.points, false, 1.4);
  const half = data.underpass.width / 2;
  const t3 = data.corners.find(c => c.id === 'T3');
  const split = nearestMain(branch.samples[0].pos).t;
  const merge = nearestMain(branch.samples.at(-1).pos).t;
  for (const s of branch.samples) {
    s.main = nearestMain(s.pos);
    s.progress = lerp(split, merge, s.t);
    s.hw = half + 3.15 * (1 - smoothstep(s.dist, 38, 99) + smoothstep(s.dist, branch.length - 53, branch.length - 8));
    s.rightB = s.right;
    s.up = s.right.clone().cross(s.tan3).normalize();
  }
  function nearestBranch(x, z) {
    if (x < 317 || x > 509 || z < 286 || z > 454) return null;
    let s, best = Infinity;
    for (const p of branch.samples) {
      const d = (p.pos.x - x) ** 2 + (p.pos.z - z) ** 2;
      if (d < best) { best = d; s = p; }
    }
    const dx = x - s.pos.x, dz = z - s.pos.z;
    return { sample: s, index: indexAt(s.progress), t: s.progress, dist: Math.sqrt(best),
      lateral: dx * s.right.x + dz * s.right.z, branch: true };
  }
  function nearest(pos) {
    const main = nearestMain(pos);
    if (main.t < split - .011 || main.t > merge + .011) return main;
    const alt = nearestBranch(pos.x, pos.z);
    if (!alt || alt.sample.main.dist < 3 || alt.dist > alt.sample.hw + 2.4) return main;
    const score = n => n.dist ** 2 + 3 * (n.sample.pos.y - pos.y) ** 2;
    return score(alt) < score(main) ? alt : main;
  }
  const onAltPath = (pos, margin = .5) => {
    const n = nearestBranch(pos.x, pos.z);
    return !!n && n.sample.main.dist > 7 && n.dist < n.sample.hw + margin &&
      Math.abs(pos.y - n.sample.pos.y) < 2;
  };
  // Open the common road edge only where the actual branch reaches it.
  const openings = new Set();
  for (const s of samples) {
    if (s.t < split - .01 || s.t > merge + .01) continue;
    const p = surf(s, -s.hw - SHOULDER);
    const n = nearestBranch(p.x, p.z);
    if (n && n.dist < n.sample.hw + 5.4) openings.add(s.i);
  }
  function spanList(a, b, stride = 1) {
    const out = [];
    for (let i = a; i < b; i += stride) out.push({ ...S(i), dist: i * ds });
    out.push({ ...S(b), dist: b * ds });
    return out;
  }
  function strip(list, profile, material, options = {}) {
    const { surface, flip, normals, collect, chunk = 80, repeat = 14 } = options;
    const v = new THREE.Vector3();
    for (let a = 0; a < list.length - 1; a += chunk) {
      const b = Math.min(a + chunk, list.length - 1);
      const xyz = [], uv = [], ix = [], nn = [];
      for (let i = a; i <= b; i++) {
        const s = list[i], row = profile(s);
        for (let k = 0; k < row.length; k++) {
          surf(s, row[k][0], row[k][1], v);
          xyz.push(...v);
          uv.push(k / (row.length - 1), s.dist / repeat);
          if (normals) nn.push(...s.up);
          if (i === b || k === row.length - 1) continue;
          const h = (i - a) * row.length + k, j = h + row.length;
          if (flip) ix.push(h, j, h + 1, h + 1, j, j + 1);
          else ix.push(h, h + 1, j, h + 1, j + 1, j);
        }
      }
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(xyz, 3));
      geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      geometry.setIndex(ix);
      if (normals) geometry.setAttribute('normal', new THREE.Float32BufferAttribute(nn, 3));
      else geometry.computeVertexNormals();
      if (collect) {
        collect.push(geometry);
        continue;
      }
      const mesh = new THREE.Mesh(geometry, material);
      mesh.userData.noBatch = true;
      if (surface) {
        mesh.userData.surface = surface;
        if (surface === 'road') mesh.receiveShadow = true;
        collision.push(mesh);
      }
      group.add(mesh);
    }
  }
  function runs(list, keep, body) {
    for (let a = 0; a < list.length;) {
      while (a < list.length && !keep(list[a])) a++;
      let b = a;
      while (b < list.length && keep(list[b])) b++;
      if (b - a > 1) body(list.slice(a, b));
      a = b + 1;
    }
  }
  const asphalt = canvasTexture(256, 512, (ctx, w, h) => {
    const rand = seededRandom(140);
    ctx.fillStyle = '#575b60';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 39000; i++) {
      const grey = Math.floor(56 + rand() * 76);
      ctx.fillStyle = `rgba(${grey},${grey},${grey + 3},.22)`;
      ctx.fillRect(rand() * w, rand() * h, .5 + rand() * 2, .6 + rand() * 1.7);
    }
    const tint = ctx.createLinearGradient(0, 0, w, 0);
    tint.addColorStop(0, '#22252c55');
    tint.addColorStop(.17, '#24232a04');
    tint.addColorStop(.5, '#17192030');
    tint.addColorStop(.78, '#24232a04');
    tint.addColorStop(1, '#22252c55');
    ctx.fillStyle = tint;
    ctx.fillRect(0, 0, w, h);
  });
  asphalt.wrapT = THREE.RepeatWrapping;
  const road = mat('#ffffff', { map: asphalt });
  const curbMap = canvasTexture(32, 96, (ctx, w, h) => {
    ctx.fillStyle = '#eee9df'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#a74f64'; ctx.fillRect(0, 0, w, h / 2);
    ctx.fillStyle = '#20233145'; ctx.fillRect(0, 0, w, 2); ctx.fillRect(0, h / 2, w, 2);
  });
  curbMap.wrapT = THREE.RepeatWrapping;
  const curb = mat('#ffffff', { map: curbMap, side: THREE.DoubleSide });
  const shoulder = mat('#9ba6a3'), paint = mat('#eeeae1');
  const rail = mat('#647582', { side: THREE.DoubleSide, metalness: .27 });
  const wall = mat('#b8b7ad', { side: THREE.DoubleSide });
  const panel = mat('#bbb9ad', { side: THREE.DoubleSide });
  panel.onBeforeCompile = shader => {
    shader.vertexShader = 'varying vec2 panelUV;\n' + shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\npanelUV=uv;');
    shader.fragmentShader = 'varying vec2 panelUV;\n' + shader.fragmentShader.replace('#include <color_fragment>', `
      #include <color_fragment>
      float strip=smoothstep(.09,.33,panelUV.x);
      float joint=1.-smoothstep(.006,.020,abs(fract(panelUV.y+.5)-.5));
      float form=.5+.5*cos(panelUV.y*6.28+panelUV.x*.94);
      diffuseColor.rgb*=.77+.22*strip+.079*form-.17*joint;
    `);
  };
  const tunnelStripe = mat('#397c7b', { side: THREE.DoubleSide });
  const all = spanList(0, count);
  strip(all, s => [[-s.hw - SHOULDER, 0], [s.hw + SHOULDER, 0]], road, { surface: 'road', normals: true });
  for (const sign of [-1, 1]) {
    const edge = (s, off = 0) => sign * (s.hw + off);
    strip(all, s => [[edge(s,.2),.012],[edge(s,SHOULDER),.018]], shoulder, { flip: sign < 0, chunk: 240 });
    runs(all, s => sign > 0 || !openings.has(s.i), list => {
      strip(list, s => [[edge(s,-.23),.026],[edge(s,-.09),.026]], paint, { flip: sign < 0, chunk: 320 });
      strip(list, s => [[edge(s,SHOULDER),0],[edge(s,SHOULDER),.72]], wall, { surface: 'wall', chunk: 115 });
      strip(list, s => [[edge(s,SHOULDER-.12),.76],[edge(s,SHOULDER+.14),.76]], rail, { flip: sign < 0, chunk: 320 });
    });
    runs(all, s => s.corner?.side === sign && (sign > 0 || !openings.has(s.i)), list => {
      strip(list, s => [[edge(s,.21),.029],[edge(s,.97),.036]], curb, { repeat: 4.1, flip: sign < 0 });
    });
  }
  const checker = canvasTexture(128, 32, (ctx, w, h) => {
    for (let j = 0; j < 2; j++) for (let i = 0; i < 16; i++) {
      ctx.fillStyle = (i + j) % 2 ? '#f5eee6' : '#28303a';
      ctx.fillRect(i * w / 16, j * h / 2, w / 16, h / 2);
    }
  });
  strip(spanList(-1, 0), s => [[-s.hw, .031], [s.hw, .031]], mat('#ffffff', { map: checker }), { repeat: ds });
  drawStartingGrid(group, { length, width: data.width, samples, sampleAt }, '#f4eee6');

  strip(branch.samples, s => [[-s.hw,.004],[s.hw,.004]], road, { surface: 'road', normals: true });
  const guide = mat('#74a29c');
  const guideApproach = branch.samples.filter(s => s.dist > 13 && s.dist < 92);
  const guideDashes=[];
  for (let i=0;i<guideApproach.length-1;i+=5) {
    strip(guideApproach.slice(i,i+3), s => [[-.19,.035],[.19,.035]], guide, { collect:guideDashes });
  }
  const guideMesh=new THREE.Mesh(mergeGeometries(guideDashes),guide);
  guideMesh.userData.noBatch=true;
  for (const dash of guideDashes) dash.dispose();
  group.add(guideMesh);
  for (const side of [-1, 1]) {
    const edge = (s, off = 0) => side * (s.hw + off);
    runs(branch.samples, s => {
      const near = nearestMain(surf(s, edge(s)));
      return s.main.dist > 17.4 && near.dist > near.sample.hw + 1.35;
    }, list => {
      const h = s => .72 + 3.3 * smoothstep(s.main.sample.pos.y - s.pos.y, 1.4, 5.2);
      strip(list, s => [[edge(s),0],[edge(s),h(s)]], panel, { surface: 'wall', repeat: 6.4 });
      strip(list, s => [[edge(s,-.024),.64],[edge(s,-.024),.84]], tunnelStripe);
      strip(list, s => [[edge(s,-.06),h(s)],[edge(s,.24),h(s)]], rail, { flip: side < 0 });
      strip(list, s => [[edge(s,-.28),.023],[edge(s,-.15),.023]], paint, { flip: side < 0 });
    });
  }
  const portal = branch.samples.filter(s => s.dist > 133 && s.dist < 176);
  const cover = mat('#c2c2b5', { side: THREE.DoubleSide });
  strip(portal, s => [[-s.hw-.36,4.3],[s.hw+.36,4.3]], cover);
  strip(portal, s => [[-s.hw-.42,4.3],[-s.hw-.42,4.62],[s.hw+.42,4.62],[s.hw+.42,4.3]], cover);
  branch.portal = portal;
  const racingLine = computeRacingLine(samples, i => S(i).hw - 1.4, length, { bank: samples.map(s => s.bank) });
  samples.push({ ...S(0), t: 1, dist: length });
  group.updateMatrixWorld(true);
  const ray = new THREE.Raycaster();
  function castRay(origin, dir, far) {
    ray.set(origin, dir); ray.far = far;
    const hit = ray.intersectObjects(collision).find(h => h.distance > .0001);
    if (!hit) return null;
    const normal = (hit.normal || hit.face.normal).clone().normalize();
    if (normal.dot(dir) > 0) normal.negate();
    return { point: hit.point, normal, surface: hit.object.userData.surface, distance: hit.distance };
  }
  return {
    data, group, length, width: data.width, samples, sampleCount: count, S, sampleAt, indexAt, surf, spanList, strip,
    groundMeshes: collision, castRay, racingLine, nearest, nearestMain, nearbyMain, nearestBranch, branch,
    nearestRaw: pos => nearest(pos).dist,
    railLimit: n => n.branch ? (n.sample.main.dist > 17.4 ? n.sample.hw : null)
      : openings.has(n.index) && n.lateral < 0 ? null : n.sample.hw + SHOULDER,
    halfWidthAt: i => S(i).hw, kerbAt: () => SHOULDER, kerbWidth: SHOULDER, curb: SHOULDER,
    lineY: (i, d = 0) => surf(S(i), racingLine.offset[wrap(i)] + d).y,
    isOnRoad: (pos, n = nearest(pos)) => n.dist <= n.sample.hw + SHOULDER || onAltPath(pos),
    edgeInfo: (pos, n = nearest(pos)) => edgeFraction(Math.abs(n.lateral), n.sample.hw, n.sample.hw + SHOULDER),
    outline: samples.filter((_, i) => i % 5 === 0).map(s => [s.pos.x, s.pos.z]),
    onShortcut: onAltPath, onAltPath, shortcutDist: pos => nearestBranch(pos.x, pos.z)?.dist ?? Infinity,
    altPaths: [{ samples: branch.samples, half }], turn: t3,
    fieldAt: () => 10, boostPadAt: () => null, inSkyCorridor: () => false, rings: [], skyPath: [],
    isWaterT: () => false, inSea: () => false, waterRanges: [], buoys: [], animate() {}, grandprix: false,
    apexColor: '#efa3b8', offroadColors: ['#738368', '#aa9b85', '#d1a5a8'],
  };
}
