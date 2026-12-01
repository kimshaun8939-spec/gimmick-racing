import * as THREE from 'three';
import { drawStartingGrid } from './raceSystem.js';
import { computeRacingLine, edgeFraction } from './racingLine.js';
import { canvasTexture } from './glacierTrack.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);
const { clamp, lerp, smoothstep: smooth, degToRad } = THREE.MathUtils;
const KERB = .8;

function litSurface(snow) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: snow ? .96 : .78 });
  m.customProgramCacheKey = () => `skinight-${snow ? 'powder' : 'asphalt'}`;
  m.onBeforeCompile = shader => {
    const varyings = 'varying vec3 skiWorld;\nvarying float skiAcross;\n';
    shader.vertexShader = varyings + shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nskiWorld = (modelMatrix * vec4(position, 1.)).xyz;\nskiAcross = uv.x;');
    shader.fragmentShader = varyings + shader.fragmentShader.replace('#include <color_fragment>', `
      #include <color_fragment>
      vec2 p = skiWorld.xz;
      float scale = ${snow ? '11.' : '29.'};
      float grain = fract(sin(dot(mod(floor(p*scale),1024.),vec2(127.1,311.7)))*43758.5453);
      float filterWidth = length(fwidth(p));
      float fine = (grain-.5)*(1.-smoothstep(.03,.16,filterWidth));
      float weather = sin(p.x*.41+p.y*.17+sin(p.y*.71)*.65)*cos(p.y*.37-p.x*.19);
      ${snow ? 'diffuseColor.rgb *= .965 + weather*.082 + fine*.18;' : `
        float progress = dot(p,vec2(.83,.56));
        float drift = .007*sin(progress*.052)+.004*sin(progress*.18);
        float tire = abs(abs(skiAcross-.5+drift)-.154);
        float wheel = min(abs(tire-.048),abs(tire+.048));
        float ruts = 1.-smoothstep(.007,.022,wheel);
        float shoulder = smoothstep(.39,.50,abs(skiAcross-.5));
        float grit = .72 + .19*sin(progress*.09+sin(progress*.031)) + .06*weather;
        diffuseColor.rgb *= .995 + weather*.053 + fine*.16 - ruts*.20*grit;
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb*1.09+vec3(.010,.014,.019), shoulder*.64);
      `}
    `);
  };
  return m;
}

export function buildTrack(data, scene) {
  const group = new THREE.Group();
  group.name = 'Skinight road and snowpack';
  scene.add(group);
  const curve = new THREE.CatmullRomCurve3(data.points.map(p => V(...p)), true);
  curve.arcLengthDivisions = data.points.length * 32;
  const length = curve.getLength(), count = Math.round(length / 1.8), ds = length / count;
  const wrap = i => (i % count + count) % count;
  const indexAt = t => wrap(Math.round(t * count));
  const bridge = data.bridge;
  const onBridge = s => s.t > bridge.t0 && s.t < bridge.t1;
  const j = data.jump;
  const samples = Array.from({ length: count + 1 }, (_, i) => {
    const t = i / count, pos = curve.getPointAt(i === count ? 0 : t);
    const tan3 = curve.getTangentAt(i === count ? 0 : t), tan = tan3.clone().setY(0).normalize();
    const right = tan.clone().cross(UP), corner = data.corners.find(c => t >= c.t0 && t <= c.t1);
    const fade = corner ? Math.min(19 / length, (corner.t1 - corner.t0) * .45) : 1;
    const k = corner ? smooth(t, corner.t0, corner.t0 + fade) * (1 - smooth(t, corner.t1 - fade, corner.t1)) : 0;
    const bank = corner ? corner.turn * degToRad(corner.bank) * k : 0;
    const rightB = right.clone().multiplyScalar(Math.cos(bank)).addScaledVector(UP, Math.sin(bank));
    const up = rightB.clone().cross(tan3).normalize();
    const hw = (data.width + ((corner?.width || data.width) - data.width) * k) * .5;
    return { i, t, dist: i * ds, pos, tan, tan3, right, rightB, up, bank, hw, corner, land: true };
  });
  const S = i => samples[wrap(i)], sampleAt = t => S(indexAt(t));
  const surf = (s, lat, y = 0, v = V(0, 0, 0)) => v.copy(s.pos).addScaledVector(s.rightB, lat).addScaledVector(s.up, y);
  const roadYAt = (s, lat) => s.pos.y + lat * Math.tan(s.bank);
  const samplesBetween = (a, b) => Array.from({ length: b - a + 1 }, (_, k) => {
    const i = a + k;
    return samples[i] ?? { ...S(i), dist: i * ds };
  });

  const cell = 24, bins = new Map(), key = (x, z) => x * 1000003 + z;
  for (let i = 0; i < count; i++) {
    const s = S(i), k = key(Math.floor(s.pos.x / cell), Math.floor(s.pos.z / cell));
    if (!bins.has(k)) bins.set(k, []);
    bins.get(k).push(s);
  }
  function closest(x, z, radius, y) {
    let best = Infinity, sample;
    for (let a = Math.floor((x - radius) / cell); a <= Math.floor((x + radius) / cell); a++) {
      for (let b = Math.floor((z - radius) / cell); b <= Math.floor((z + radius) / cell); b++) {
        for (const s of bins.get(key(a, b)) ?? []) {
          const d = (x - s.pos.x) ** 2 + (z - s.pos.z) ** 2 + (y === undefined ? 0 : 2 * (y - s.pos.y) ** 2);
          if (d < best || d === best && s.i < sample.i) { sample = s; best = d; }
        }
      }
    }
    return sample;
  }
  function nearest(pos) {
    let sample = closest(pos.x, pos.z, 36, pos.y);
    if (!sample) {
      let best = Infinity;
      for (let i = 0; i < count; i++) {
        const s = S(i), d = (pos.x - s.pos.x) ** 2 + (pos.z - s.pos.z) ** 2 + 2 * (pos.y - s.pos.y) ** 2;
        if (d < best) { best = d; sample = s; }
      }
    }
    const dx = pos.x - sample.pos.x, dz = pos.z - sample.pos.z;
    return { sample, index: sample.i, t: sample.t, lateral: dx * sample.right.x + dz * sample.right.z, dist: Math.hypot(dx, dz) };
  }
  function nearestXZ(x, z, radius = 65) {
    const s = closest(x, z, radius);
    return s ? Math.hypot(x - s.pos.x, z - s.pos.z) : Infinity;
  }

  const pad = j.lip + j.gap, landingEnd = pad + j.padLength;
  const merge = sampleAt(j.mergeT), run = j.x0 - merge.pos.x;
  const seam = run - 85;
  const lipSlope = .356;
  const returnRoad = samples.filter(s => s.t > j.mergeT-.077 && s.t < j.mergeT+.014);
  function heightAtMerge(x) {
    for(let i=1;i<returnRoad.length;i++) {
      const a=returnRoad[i-1], b=returnRoad[i];
      const at = s => s.pos.y - (j.z-s.pos.z)*s.up.z/s.up.y;
      if(x>b.pos.x) return lerp(at(a),at(b),clamp((x-a.pos.x)/(b.pos.x-a.pos.x),0,1));
    }
    return merge.pos.y;
  }
  function jumpY(q) {
    if (q <= j.lip) {
      const rise = 30 * lipSlope / 2;
      return lerp(sampleAt(j.forkT).pos.y, j.lipY - rise, smooth(q, 0, j.lip - 34)) +
        rise * (Math.max(0, q - (j.lip - 30)) / 30) ** 2;
    }
    if (q < pad) return lerp(j.lipY, j.padY, (q - j.lip) / j.gap);
    const weight = smooth(q, run-203, run-148);
    return lerp(j.padY - .033 * Math.min(q - pad, j.padLength), heightAtMerge(j.x0-q), weight);
  }
  function ramp(q) {
    const a = q >= pad ? Math.max(pad,q-.09) : q-.09;
    const b = q <= j.lip ? Math.min(j.lip,q+.09) : q+.09;
    const y = jumpY(q), slope = (jumpY(b) - jumpY(a)) / (b-a);
    const tan = V(-1, 0, 0), tan3 = V(-1, slope, 0).normalize(), right = V(0, 0, -1);
    return { q, dist: q, pos: V(j.x0 - q, y, j.z), right, rightB: right, tan, tan3, up: right.clone().cross(tan3), hw: j.half };
  }
  const laneHalf = q => q < pad ? j.half : lerp(j.half + 2.4, j.half, smooth(q, pad + 22, landingEnd + 68));
  function jumpNear(pos, margin = 0) {
    const q = j.x0 - pos.x;
    return q >= 0 && q <= run && Math.abs(pos.z - j.z) <= laneHalf(q) + margin ? q : null;
  }
  function onAltPath(pos, margin = 0) {
    const q = jumpNear(pos, margin);
    return q !== null && q > 40 && q < run - 125 && !(q > j.lip && q < pad) && Math.abs(pos.y - jumpY(q)) < 2.4;
  }
  function branchSamples(from, to) {
    const n = Math.ceil((to - from) / 2);
    return Array.from({ length: n + 1 }, (_, i) => ramp(lerp(from, to, i / n)));
  }

  const bridgeMid = sampleAt((bridge.t0 + bridge.t1) * .5);
  const hill = (x, z, a, b, rx, rz, height) => height * Math.exp(-(((x - a) / rx) ** 2 + ((z - b) / rz) ** 2));
  function forms(x, z) {
    return -14 + hill(x, z, 115, -497, 343, 237, 63) + hill(x, z, 255, -257, 165, 166, 23) +
      hill(x, z, -380, -385, 205, 198, 37) + hill(x, z, 651, -292, 200, 390, 75) +
      hill(x, z, -620, -510, 217, 177, 63) + hill(x, z, 125, -702, 730, 202, 123) +
      2.9 * Math.sin(x * .018 + z * .042) + 2.1 * Math.cos(z * .055 - x * .027) +
      .8 * Math.sin(x * .17 + z * .115);
  }
  function creek(x, z) {
    const u = x - bridgeMid.pos.x, v = z - bridgeMid.pos.z;
    const across = u * bridgeMid.right.x + v * bridgeMid.right.z;
    const along = u * bridgeMid.tan.x + v * bridgeMid.tan.z - 8 * Math.sin(across * .026);
    const weight = (1 - smooth(Math.abs(along), 10, 27)) * (1 - smooth(Math.abs(across), 125, 210));
    return { weight, along, across, bottom: bridgeMid.pos.y - bridge.depth - Math.max(0, across) * .06 };
  }
  function terrain(x, z) {
    const gully = creek(x, z), natural = forms(x, z);
    const s = closest(x, z, 57);
    let h = natural;
    if (s) {
      const dx = x - s.pos.x, dz = z - s.pos.z, lat = dx * s.right.x + dz * s.right.z;
      const d = Math.hypot(dx, dz) - s.hw;
      const edge = roadYAt(s, clamp(lat, -s.hw, s.hw));
      h = lerp(edge - .53, natural, smooth(d, 5, 42));
    }
    h = lerp(h, gully.bottom, gully.weight);
    const q = j.x0 - x, lat = Math.abs(z - j.z);
    if (q > 30 && q < run - 60 && lat < 36) {
      const gapWeight = smooth(q, j.lip - 15, j.lip + 16) * (1 - smooth(q, pad - 4, pad + 16));
      const cut = jumpY(q) - 1.6 - 18 * gapWeight;
      const near = (1 - smooth(lat, laneHalf(q) + 1, 34)) * smooth(q, 30, 62) * (1 - smooth(q, run - 100, run - 60));
      h = lerp(h, cut, near);
    }
    return h;
  }

  const asphalt = litSurface(false), snow = litSurface(true);
  const paint = new THREE.MeshBasicMaterial({ color: '#c5d7e5' });
  const amber = new THREE.MeshBasicMaterial({ color: '#eab064' });
  const silver = new THREE.MeshStandardMaterial({ color: '#728094', metalness: .28, roughness: .62 });
  const steel = new THREE.MeshStandardMaterial({ color: '#394a57', roughness: .79 });
  const checker = canvasTexture(128, 24, (g, w, h) => {
    for (let v = 0; v < 2; v++) for (let u = 0; u < 14; u++) {
      g.fillStyle = (u + v) % 2 ? '#d9e0e9' : '#252c3d';
      g.fillRect(u * w / 14, v * h / 2, Math.ceil(w / 14), h / 2);
    }
  });
  const finish = new THREE.MeshBasicMaterial({ map: checker });
  const groundMeshes = [];
  function mesh(positions, indices, material, { uv, colors, normals, surface } = {}) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    if (colors?.length) g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    if (uv?.length) g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(indices);
    if (normals?.length) g.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    else g.computeVertexNormals();
    const object = new THREE.Mesh(g, material);
    if (surface) { object.userData.surface = surface; groundMeshes.push(object); }
    object.userData.noBatch = true;
    group.add(object);
    return object;
  }
  const baseRoad = new THREE.Color('#4a4d5a'), roadPool = new THREE.Color('#bba184');
  const roadPoolCool = new THREE.Color('#9db2ce');
  const baseSnow = new THREE.Color('#899fbc'), snowPool = new THREE.Color('#f4ceb0');
  const rock = new THREE.Color('#3c4b60'), shade = new THREE.Color('#617693');
  const lampPitch = 41;
  const roadLamps = samples.filter(s => s.i < count && Math.floor((s.dist + ds) / lampPitch) > Math.floor(s.dist / lampPitch))
    .map((s, i) => ({ s, lat: (i % 4 < 2 ? -1 : 1) * (s.hw + 4.6), warm: i % 8 < 3 || s.t < .12 || s.t > .89 }))
    .filter(({ s, lat }) => !onBridge(s) && jumpNear(surf(s, lat), 3) === null);
  const fieldLights = [[110,-47,47,1], [167,-100,47,.75], [203,-161,55,.7], [236,-223,54,.74],
    [273,-271,64,.73], [64,-40,44,.8], [-272,64,67,.84], [226,-304,49,.65],
    [105,-359,37,.55], [-44,-356,46,.68], [-417,-82,45,.45]];
  const roadPools = roadLamps.map(({ s, lat, warm }) => ({ s, across: lat * .33, warm }));
  const lights = roadLamps.map(({ s, lat, warm }) => {
    const p = surf(s, lat * .35);
    return [p.x, p.z, 22, warm ? .7 : .34];
  }).concat(fieldLights);
  const color = new THREE.Color();
  function pool(x, z) {
    let light = 0;
    for (const [a, b, r, k] of lights) {
      const d = ((x - a) ** 2 + (z - b) ** 2) / (r * r);
      if (d < 1.4) light = Math.max(light, k * Math.max(0, 1 - d / 1.4) ** 2);
    }
    return light;
  }
  function strip(list, profile, material, { surface, flip = false, chunk = 105, detail = false } = {}) {
    for (let a = 0; a < list.length - 1; a += chunk) {
      const b = Math.min(a + chunk, list.length - 1);
      const positions = [], indices = [], uv = [], normals = [], colors = [];
      const v = V(0, 0, 0);
      for (let i = a; i <= b; i++) {
        const s = list[i], cross = profile(s);
        for (let k = 0; k < cross.length; k++) {
          surf(s, cross[k][0], cross[k][1], v);
          positions.push(v.x, v.y, v.z);
          uv.push(k / (cross.length - 1), (i - a) / (b - a));
          if (!detail) normals.push(s.up.x, s.up.y, s.up.z);
          if (material === asphalt || material === snow) {
            if (material === snow) {
              color.copy(baseSnow).lerp(snowPool, pool(v.x, v.z) * .86);
            } else {
              color.copy(baseRoad);
              for (const {s:lamp, across, warm} of roadPools) {
                const dx = v.x - lamp.pos.x, dz = v.z - lamp.pos.z;
                if (Math.abs(dx) > 33 || Math.abs(dz) > 33) continue;
                const along = (dx*lamp.tan.x + dz*lamp.tan.z)/24;
                const side = (dx*lamp.right.x + dz*lamp.right.z - across)/13;
                const amount = Math.max(0,1-along*along-side*side) ** 2;
                if (amount > 0) color.lerp(warm ? roadPool : roadPoolCool, amount * (warm ? .55 : .48));
              }
            }
            colors.push(color.r, color.g, color.b);
          }
          if (i === b || k === cross.length - 1) continue;
          const u = (i - a) * cross.length + k, n = u + cross.length;
          if (flip) indices.push(u, n, u + 1, u + 1, n, n + 1);
          else indices.push(u, u + 1, n, u + 1, n + 1, n);
        }
      }
      mesh(positions, indices, material, { uv, colors, normals, surface });
    }
  }
  strip(samples, s => [-1,-.65,-.32,0,.32,.65,1].map(k => [s.hw * k, 0]), asphalt, { surface: 'ground' });
  for (const side of [-1, 1]) {
    const opts = { flip: side < 0 };
    strip(samples, s => [[side * s.hw, 0], [side * (s.hw + KERB), -.09],
      [side * (s.hw + (onBridge(s) ? 1.75 : 4.6)), -.53]], snow, { ...opts, surface: 'ground' });
    strip(samples, s => [[side * (s.hw - .40), .032], [side * (s.hw - .23), .032]], paint, opts);
    const deck = samplesBetween(indexAt(bridge.t0), indexAt(bridge.t1));
    strip(deck, s => [[side * (s.hw + 1.18), .04], [side * (s.hw + 1.52), .10],
      [side * (s.hw + 1.54), .8], [side * (s.hw + 1.72), .83]], silver, { ...opts, detail: true });
    strip(deck, s => [[side * (s.hw + 1.76), -1.53], [side * (s.hw + 1.76), -.49]], steel, { ...opts, detail: true });
  }
  strip(samplesBetween(-1, 0), s => [[-s.hw,.042],[s.hw,.042]], finish);
  drawStartingGrid(group, { length, width: data.width, samples, sampleAt }, '#d6e0e8');

  for (const [start, end, paintStart, paintEnd] of [[19, j.lip, 46, j.lip], [pad, seam, pad, seam-40]]) {
    const list = branchSamples(start, end);
    strip(list, s => [-1,-.52,0,.52,1].map(k => [laneHalf(s.q) * k, -.015]), asphalt, { surface: 'ground' });
    for (const side of [-1, 1]) {
      const options = { flip: side < 0 };
      strip(branchSamples(paintStart, paintEnd), s => [[side * (laneHalf(s.q) - .36), .02],
        [side * (laneHalf(s.q) - .16), .02]], amber, options);
      strip(list.filter(s => s.q > 42 && s.q < run - 109), s => [[side * laneHalf(s.q), -.022],
        [side * (laneHalf(s.q) + .57), -.17], [side * (laneHalf(s.q) + .58), -.81]], steel, { ...options, detail: true });
    }
  }

  const x0 = -800, z0 = -690, step = 5, nx = 299, nz = 195, tile = 38;
  const levels = new Float32Array((nx + 1) * (nz + 1));
  const at = (x, z) => z * (nx + 1) + x;
  for (let z = 0; z <= nz; z++) for (let x = 0; x <= nx; x++) levels[at(x, z)] = terrain(x0 + x * step, z0 + z * step);
  function heightAt(x, z) {
    const u = (x - x0) / step, v = (z - z0) / step, i = Math.floor(u), k = Math.floor(v);
    if (i < 0 || k < 0 || i >= nx || k >= nz) return forms(x, z);
    const a = u - i, b = v - k, p = levels[at(i + 1, k)], q = levels[at(i, k + 1)];
    return a + b <= 1 ? levels[at(i, k)] * (1 - a - b) + p * a + q * b :
      levels[at(i + 1, k + 1)] * (a + b - 1) + p * (1 - b) + q * (1 - a);
  }

  const bankBright = new THREE.Color('#a8bed7'), bankShade = new THREE.Color('#60778f');
  const profiles = [[.87,.02],[1.22,.27],[1.71,.85],[2.33,1],[3.22,.58],[4.53,.01]];
  const rows = profiles.length;
  for (let a=0; a<count; a+=126) {
    const positions=[], indices=[], colors=[];
    for (const side of [-1,1]) {
      let previous=-1;
      for (let i=a; i<=Math.min(count,a+126); i++) {
        const s=S(i), edge=surf(s,side*(s.hw+2.3));
        if (onBridge(s) || jumpNear(edge,5)!==null) { previous=-1; continue; }
        const start=positions.length/3;
        const waviness=.80+.20*Math.sin(s.dist*.059+side)+.13*Math.cos(s.dist*.23);
        const height=.73*waviness;
        for (const [offset,mound] of profiles) {
          const p=surf(s,side*(s.hw+offset));
          const shoulder=p.y-lerp(.09,.53,(offset-KERB)/(4.6-KERB));
          p.y=Math.max(shoulder,heightAt(p.x,p.z))-.047+height*mound;
          positions.push(p.x,p.y,p.z);
          color.copy(bankShade).lerp(bankBright,.43+mound*.54).lerp(snowPool,pool(p.x,p.z)*.64);
          colors.push(color.r,color.g,color.b);
        }
        if(previous>=0) for(let k=0;k<rows-1;k++) {
          const u=previous+k,v=start+k;
          indices.push(...(side<0?[u,v,u+1,u+1,v,v+1]:[u,u+1,v,u+1,v+1,v]));
        }
        previous=start;
      }
    }
    if (indices.length) mesh(positions,indices,snow,{colors});
  }
  for (let a = 0; a < nx; a += tile) for (let b = 0; b < nz; b += tile) {
    const w = Math.min(tile, nx - a), h = Math.min(tile, nz - b), positions = [], indices = [], colors = [], normals = [];
    for (let v = 0; v <= h; v++) for (let u = 0; u <= w; u++) {
      const i = a + u, k = b + v, x = x0 + i * step, z = z0 + k * step;
      const dx = (levels[at(Math.min(i + 1, nx), k)] - levels[at(Math.max(i - 1, 0), k)]) / (step * 2);
      const dz = (levels[at(i, Math.min(k + 1, nz))] - levels[at(i, Math.max(k - 1, 0))]) / (step * 2);
      const norm = V(-dx, 1, -dz).normalize();
      normals.push(norm.x, norm.y, norm.z);
      positions.push(x, levels[at(i, k)], z);
      color.copy(baseSnow).lerp(shade, .35 + .23 * Math.sin(x * .045 + z * .025) + .12 * Math.cos(z * .109));
      color.lerp(rock, smooth(Math.hypot(dx, dz) + .105 * Math.cos(x * .21 + z * .08), .34, 1.03));
      color.lerp(snowPool, pool(x, z) * .67);
      colors.push(color.r, color.g, color.b);
      if (u < w && v < h) {
        const n = v * (w + 1) + u, m = n + w + 1;
        indices.push(n, m, n + 1, n + 1, m, m + 1);
      }
    }
    mesh(positions, indices, snow, { normals, colors, surface: 'ground' });
  }

  const ray = new THREE.Raycaster();
  function castRay(origin, dir, far) {
    ray.set(origin, dir);
    ray.far = far;
    const h = ray.intersectObjects(groundMeshes, false).find(hit => hit.distance > .0001);
    return h ? { point: h.point, normal: h.normal.clone().normalize(), surface: h.object.userData.surface, distance: h.distance } : null;
  }
  const racingLine = computeRacingLine(samples, i => S(i).hw - 1.55, length, { bank: samples.map(s => s.bank) });
  const altPaths = [{ samples: [...branchSamples(53, j.lip), ...branchSamples(pad, run - 115)], half: j.half + 1.6, cut: true }];
  const minimapParts = [{ pts: branchSamples(56, run - 117).filter((_, i) => i % 5 === 0).map(s => [s.pos.x, s.pos.z]),
    color: '#ffc377', dash: [5, 4] }];
  const edgeInfo = (pos, n = nearest(pos)) => onAltPath(pos, .15) ? { kerb: 0, off: 0, runoff: false } :
    edgeFraction(Math.abs(n.lateral), n.sample.hw, n.sample.hw + KERB);
  group.updateMatrixWorld(true);
  return {
    data, group, width: data.width, length, samples, sampleCount: count, samplesBetween, S, sampleAt, indexAt, surf, roadYAt,
    heightAt, nearest, nearestXZ, castRay, groundMeshes, racingLine, creek, bridgeMid, onBridge, roadLamps, fieldLights,
    jump: { ...j, run, pad, landingEnd, ramp, laneHalf, jumpNear, jumpY }, altPaths, onAltPath,
    lineY: (i, off = 0) => roadYAt(S(i), racingLine.offset[wrap(i)] + off),
    outline: samples.filter((_, i) => i % 7 === 0).map(s => [s.pos.x, s.pos.z]), minimapParts,
    isOnRoad: (pos, n = nearest(pos)) => onAltPath(pos) || Math.abs(n.lateral) <= n.sample.hw + KERB,
    edgeInfo, halfWidthAt: i => S(i).hw, kerbAt: () => KERB, kerbWidth: KERB, curb: KERB,
    railLimit: n => onBridge(n.sample) ? n.sample.hw + 1.55 : null,
    boostPadAt: () => null, animate() {}, isWaterT: () => false, inSea: () => false,
    onShortcut: pos => {
      const q = jumpNear(pos, 2);
      return q !== null && q > 56 && q < run - 106 && nearestXZ(pos.x,pos.z,22) > data.width * .55;
    },
    shortcutDist: () => Infinity, inSkyCorridor: () => false,
    rings: [], skyPath: [], waterRanges: [], buoys: [], grandprix: false, fieldAt: () => 8,
    offroadColors: ['#9eb8d1', '#788fa9', '#c3d4e2'], apexColor: '#ffcb83',
  };
}
