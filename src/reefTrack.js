import * as THREE from 'three';
import { computeRacingLine, edgeFraction } from './racingLine.js';

const UP = new THREE.Vector3(0, 1, 0);
const smooth = THREE.MathUtils.smoothstep;
const SERVICE = 1.35;

export const reefTime = { value: 0 };

// World-space light patterns cross the deck and seabed continuously.
export function causticMaterial(material, kind, station) {
  material.onBeforeCompile = shader => {
    shader.uniforms.reefTime = reefTime;
    if (station) shader.uniforms.reefStation = { value: station };
    shader.vertexShader = 'varying vec3 reefWorld; varying vec2 reefUV;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      reefWorld = (modelMatrix * vec4(position, 1.)).xyz;
      reefUV = uv;`);
    const road = kind === 'road';
    shader.fragmentShader = 'uniform float reefTime; uniform vec2 reefStation; varying vec3 reefWorld; varying vec2 reefUV;\n' +
      shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      vec2 p = reefWorld.xz * .19;
      float t = reefTime;
      vec2 warp = vec2(sin(p.y * 1.7 + t*.52), cos(p.x * 1.42 - t*.43)) * .7;
      p += warp;
      float a = sin(p.x*2.1 + .8*cos(p.y*2.6) + t*.43);
      float b = cos(p.y*2.3 + 1.1*sin(p.x*1.5) - t*.37);
      float rip = exp(-11.*abs(a*b-.37)) * (.58 + .42*sin(p.x+p.y+t*.26));
      float grain = fract(sin(dot(floor(reefWorld.xz * 39.),vec2(127.1,311.7))) * 43758.5453);
      float detail = 1.-smoothstep(.05,.31,max(length(dFdx(reefWorld.xz)),length(dFdy(reefWorld.xz))));
      diffuseColor.rgb *= .985 + (grain-.5)*${road ? '.052' : '.13'}*detail + rip*${road ? '.40' : '.76'};
      diffuseColor.rgb += vec3(.012,.035,.036)*rip;
      ${road ? `
      float edge = min(reefUV.x,1.-reefUV.x);
      float station = smoothstep(reefStation.x-10.,reefStation.x+5.,reefUV.y) *
        (1.-smoothstep(reefStation.y-5.,reefStation.y+10.,reefUV.y));
      // The panes run with the track, so their joints stay square on a banked curve.
      vec2 panel = vec2(reefUV.x*4.,reefUV.y/12.);
      vec2 joints = abs(fract(panel+.5)-.5);
      vec2 filterWidth = max(fwidth(panel),vec2(.002));
      vec2 lines = 1.-smoothstep(vec2(.008,.006),vec2(.017,.011)+filterWidth,joints);
      lines *= 1.-smoothstep(vec2(.05),vec2(.28),filterWidth);
      float seam = max(lines.x,lines.y);
      float paneVariation = .975 + .045*sin(dot(floor(panel),vec2(12.7,4.13)));
      float sheen = pow(1.-abs(normalize(cameraPosition-reefWorld).y),5.);
      vec3 tint = mix(vec3(.008,.058,.069),vec3(.015,.023,.025),station);
      diffuseColor.rgb = (diffuseColor.rgb+tint*(.68+.32*sheen))*paneVariation;
      diffuseColor.rgb = mix(diffuseColor.rgb,diffuseColor.rgb*.51+vec3(.012,.026,.029),seam*.7);
      float lip = 1.-smoothstep(.006,.016+filterWidth.y,abs(joints.y-.019));
      diffuseColor.rgb += tint*.44*lip*(1.-smoothstep(.04,.19,filterWidth.y));
      float paint = smoothstep(.068,.072,edge)*(1.-smoothstep(.081,.085,edge));
      float shoulder = 1.-smoothstep(.057,.064,edge);
      float marker = smoothstep(.055,.058,edge)*(1.-smoothstep(.062,.065,edge)) *
        (1.-smoothstep(.14,.18,fract(reefUV.y/8.)));
      vec3 stripe = mix(vec3(.23,.52,.53),vec3(.69,.39,.15),station);
      diffuseColor.rgb = mix(diffuseColor.rgb,stripe,paint*.74);
      diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.072,.144,.164),shoulder*.74);
      diffuseColor.rgb = mix(diffuseColor.rgb,stripe,marker*.75);
      ` : `
      float sandRidge = .5+.5*sin(dot(reefWorld.xz,vec2(.91,.54)) +
        1.14*sin(reefWorld.z*.218+reefWorld.x*.081));
      diffuseColor.rgb *= .92+.16*sandRidge;
      `}
      `);
  };
  material.customProgramCacheKey = () => 'reef-caustics-' + kind;
  return material;
}

export function buildTrack(data, scene) {
  const curve = new THREE.CatmullRomCurve3(data.points.map(p => new THREE.Vector3(...p)), true, 'centripetal');
  curve.arcLengthDivisions = data.points.length * 12;
  const length = curve.getLength();
  const N = Math.round(length / 2);
  const ds = length / N;
  const wrap = i => (i % N + N) % N;
  const samples = Array.from({ length: N }, (_, i) => {
    const t = i / N, pos = curve.getPointAt(t), tan3 = curve.getTangentAt(t);
    const tan = tan3.clone().setY(0).normalize(), right = tan.clone().cross(UP);
    const corner = data.corners.find(c => t >= c.t0 - .012 && t <= c.t1 + .012);
    const envelope = corner ? smooth(t, corner.t0 - .012, corner.t0 + .008) *
      (1 - smooth(t, corner.t1 - .008, corner.t1 + .012)) : 0;
    const bank = corner ? -corner.side * envelope * (['T2', 'T3'].includes(corner.id) ? .085 : .045) : 0;
    const rightB = right.clone().multiplyScalar(Math.cos(bank)).addScaledVector(UP, Math.sin(bank));
    const up = rightB.clone().cross(tan3).normalize();
    const passing = data.passingWidths?.find(section => t >= section.from && t <= section.to);
    const passingBlend = passing ? smooth(t, passing.from, passing.start) * (1-smooth(t, passing.end, passing.to)) : 0;
    const cornerBlend = corner && ['T1', 'T3', 'T7'].includes(corner.id) ? envelope : 0;
    const hw = data.width / 2 + .5 * Math.max(passingBlend, cornerBlend);
    return { i, t, dist: i * ds, pos, tan, tan3, right, rightB, up, hw, bank, land: true };
  });
  const S = i => samples[wrap(i)];
  const indexAt = t => wrap(Math.round(t * N));
  const sampleAt = t => S(indexAt(t));
  const surf = (s, lat, y = 0, v = new THREE.Vector3()) => v.copy(s.pos).addScaledVector(s.rightB, lat).addScaledVector(s.up, y);
  const spanList = (a, b, stride = 1) => {
    const list = [];
    for (let i = a; i < b; i += stride) list.push({ ...S(i), dist: i * ds });
    list.push({ ...S(b), dist: b * ds });
    return list;
  };
  const group = new THREE.Group();
  group.name = 'Reef pressure tunnel deck';
  scene.add(group);
  const groundMeshes = [];
  function strip(list, profile, material, { parent = group, surface, chunk = 90, flip = false, roadNormals = false } = {}) {
    for (let a = 0; a < list.length - 1; a += chunk) {
      const b = Math.min(a + chunk, list.length - 1);
      const positions = [], uvs = [], indices = [], normals = [];
      const v = new THREE.Vector3();
      for (let i = a; i <= b; i++) {
        const s = list[i], cross = profile(s);
        for (let k = 0; k < cross.length; k++) {
          surf(s, ...cross[k], v);
          positions.push(v.x, v.y, v.z);
          uvs.push(k / (cross.length - 1), s.dist);
          if (roadNormals) normals.push(s.up.x, s.up.y, s.up.z);
          if (i === b || k === cross.length - 1) continue;
          const u = (i - a) * cross.length + k, n = u + cross.length;
          if (flip) indices.push(u, n, u + 1, u + 1, n, n + 1);
          else indices.push(u, u + 1, n, u + 1, n + 1, n);
        }
      }
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      geometry.setIndex(indices);
      if (roadNormals) geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
      else geometry.computeVertexNormals();
      const mesh = new THREE.Mesh(geometry, material);
      mesh.userData.noBatch = true;
      if (surface) {
        mesh.userData.surface = surface;
        groundMeshes.push(mesh);
        mesh.receiveShadow = surface === 'road';
      }
      parent.add(mesh);
    }
  }
  const station = new THREE.Vector2(...data.districts.base.map(t => t * length));
  const road = causticMaterial(new THREE.MeshStandardMaterial({
    color: '#345261', roughness: .52, metalness: .18,
  }), 'road', station);
  const hull = new THREE.MeshStandardMaterial({ color: '#3f5a65', metalness: .22, roughness: .66,
    emissive: '#29434b', emissiveIntensity: .14 });
  const rail = new THREE.MeshBasicMaterial({ color: '#66b9b9' });
  const all = spanList(0, N);
  strip(all, s => [[-s.hw-SERVICE, 0], [s.hw+SERVICE, 0]], road, { surface: 'road', roadNormals: true });
  for (const sign of [-1, 1]) {
    const wall = (s, shift = 0) => (s.hw + SERVICE + shift) * sign;
    strip(all, s => [[wall(s), 0], [wall(s), 1.12]], hull, { surface: 'wall', flip: sign < 0 });
    strip(all, s => [[wall(s, -.07), 1.12], [wall(s, .25), 1.12]], rail, { flip: sign < 0, chunk: 150 });
    strip(spanList(0, N, 3), s => [[wall(s, .25), 1.12], [wall(s, .45), -2.45]], hull, { flip: sign > 0, chunk: 86 });
  }

  const racingLine = computeRacingLine(samples, i => S(i).hw - 1.48, length, { bank: samples.map(s => s.bank) });
  samples.push({ ...samples[0], t: 1, dist: length });
  function nearest(pos) {
    let index = 0, best = Infinity;
    for (let i = 0; i < N; i++) {
      const p = samples[i].pos;
      const d = (p.x - pos.x) ** 2 + (p.z - pos.z) ** 2 + 3 * (p.y - pos.y) ** 2;
      if (d < best) { best = d; index = i; }
    }
    const sample = S(index), dx = pos.x - sample.pos.x, dz = pos.z - sample.pos.z;
    return { index, t: sample.t, sample, dist: Math.hypot(dx, dz), lateral: dx * sample.right.x + dz * sample.right.z };
  }
  const ray = new THREE.Raycaster();
  function castRay(origin, direction, far) {
    ray.set(origin, direction);
    ray.far = far;
    const hit = ray.intersectObjects(groundMeshes).find(h => h.distance > .0001);
    return hit ? { point: hit.point, normal: hit.normal.clone().normalize(), surface: hit.object.userData.surface,
      distance: hit.distance } : null;
  }
  group.updateMatrixWorld(true);
  return {
    data, group, length, width: data.width, samples, sampleCount: N, indexAt, sampleAt, S, surf, spanList, strip,
    nearest, nearestRaw: pos => nearest(pos).dist, castRay, groundMeshes, racingLine,
    railLimit: near => near.sample.hw + SERVICE,
    lineY: (i, d = 0) => surf(S(i), racingLine.offset[wrap(i)] + d).y,
    halfWidthAt: i => S(i).hw, kerbAt: () => SERVICE, curb: SERVICE, kerbWidth: SERVICE,
    isOnRoad: (pos, near = nearest(pos)) => near.dist <= near.sample.hw + SERVICE,
    edgeInfo: (pos, near = nearest(pos)) => edgeFraction(near.dist, near.sample.hw, near.sample.hw + SERVICE),
    outline: samples.filter((s, i) => i % 5 === 0).map(s => [s.pos.x, s.pos.z]),
    boostPadAt: () => null, onShortcut: () => false, shortcutDist: () => Infinity,
    onAltPath: () => false, altPaths: [], inSkyCorridor: () => false, rings: [], skyPath: [],
    isWaterT: () => false, inSea: () => false, waterRanges: [], buoys: [],
    fieldAt: () => 10, animate() {}, grandprix: false,
    apexColor: '#b4ffed', offroadColors: ['#486e78', '#588596', '#7aafad'],
  };
}
