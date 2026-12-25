// 타이어 자국 + 옅은 연기 (feelFx 1)
//   자국: 타이어가 정말 한계일 때(미끄러짐·앞 밀림·헛돎·바퀴 잠김)만 진해짐. 바퀴마다 도로에 레이를 쏴 그 면에 붙이므로 뱅크·언덕에서도 뜨지 않음.
//     한 판 동안 남아서 다음 바퀴에 내 브레이크 자리·코너 자리가 보임. 칸이 다 차면 가장 오래된 것부터 지움. 모든 차 합쳐 그림 호출 1번.
//   맵마다 다름: 마른 길 = 검은 고무, 젖은 네온 길 = 물기가 닦인 옅은 줄(몇 초 뒤 사라짐), 빙하·스키장 = 하얗게 긁힌 줄, 흙길 = 눌린 흙 줄, 물 = 없음
//   물리는 읽기만 함.
import * as THREE from 'three';
import { rnd } from './fxParticles.js';
import { steerLatCap } from './car.js';

const STRIDE = 8; // 위치3 옆(-1~1) 진하기 태어난시각 수명 종류
const DRY = 0, WET = 1, ICE = 2, DIRT = 3;
const KIND_OF_MAP = { neon: WET, glacier: ICE, skinight: ICE };
const LIFE = [330, 9, 150, 45];
const SMOKE = [[0.62, 0.63, 0.65], [0.42, 0.5, 0.6], [0.82, 0.9, 1], [0.62, 0.45, 0.29]];
const NIGHT = { neon: 0.45, moon: 0.7, skinight: 0.5, foundry: 0.55, volcano: 0.6, glacier: 0.55 };

const VERT = `
attribute vec4 aInfo; attribute float aKind;
uniform float uTime;
varying float vSide, vK, vA, vDepth; varying vec3 vW;
void main(){
  float age=uTime-aInfo.z, life=aInfo.w;
  vSide=aInfo.x; vK=aKind; vW=position;
  vA=aInfo.y*mix(1.,.72,smoothstep(0.,40.,age))*(1.-smoothstep(life*.55,life,age));
  vec4 mv=viewMatrix*vec4(position,1.); vDepth=-mv.z;
  gl_Position=projectionMatrix*mv;
}`;
const FRAG = `
varying float vSide, vK, vA, vDepth; varying vec3 vW;
uniform vec3 fogColor, uWet, uIce, uDirt, uDry;
#ifdef FOG_EXP2
uniform float fogDensity;
float fogK(float d){return 1.-exp(-fogDensity*fogDensity*d*d);}
#else
uniform float fogNear, fogFar;
float fogK(float d){return smoothstep(fogNear,fogFar,d);}
#endif
float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
void main(){
  if(vA<.004)discard;
  float s=abs(vSide), far=smoothstep(25.,70.,vDepth);
  float edge=1.-smoothstep(.72,1.,s);
  float shoulder=mix(.72+.28*smoothstep(.25,.7,s),1.,far);
  float grain=mix(.62+.5*n(vW.xz*9.)+.18*n(vW.xz*31.)-.09,1.,far);
  float a=vA*edge*shoulder*grain;
  vec3 c=vK<.5?uDry:vK<1.5?uWet:vK<2.5?uIce:uDirt;
  a*=vK<.5?.68:vK<1.5?.20:vK<2.5?.42:.5;
  a*=1.-smoothstep(140.,320.,vDepth);
  float fg=fogK(vDepth);
  gl_FragColor=vec4(mix(c,fogColor,fg),min(a,.8));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const smooth = (x, a, b) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** 모델에서 바퀴 자리(차 기준 x·z)와 반폭 읽기: 차마다 한 번 */
export function wheelSpots(model) {
  const out = [], root = model?.root;
  if (!root) return out;
  const p = new THREE.Vector3(), box = new THREE.Box3(), inv = new THREE.Matrix4();
  root.updateWorldMatrix(true, true);
  inv.copy(root.matrixWorld).invert();
  root.traverse((o) => {
    if (!o.userData.wheelFeel) return;
    o.getWorldPosition(p).applyMatrix4(inv);
    let half = 0.15;
    const mesh = o.children.find((c) => c.isMesh && c.geometry);
    if (mesh) { if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox(); box.copy(mesh.geometry.boundingBox); half = Math.min(0.26, Math.max(0.08, (box.max.x - box.min.x) * 0.46)); }
    out.push({ x: p.x, z: p.z, half, front: p.z > 0 });
  });
  return out;
}

export function createTyreFx({ scene, track, mapName, smoke, small }) {
  const kindOfMap = KIND_OF_MAP[mapName] ?? DRY, night = NIGHT[mapName] ?? 1;
  const OWN = small ? 1500 : 4200, OTHER = small ? 200 : 900, TOTAL = OWN + OTHER;
  const data = new Float32Array(TOTAL * 4 * STRIDE);
  const index = new Uint16Array(TOTAL * 6);
  for (let i = 0; i < TOTAL; i++) { const v = i * 4, k = i * 6; index[k] = v; index[k + 1] = v + 1; index[k + 2] = v + 2; index[k + 3] = v + 2; index[k + 4] = v + 1; index[k + 5] = v + 3; }
  for (let i = 0; i < TOTAL * 4; i++) data[i * STRIDE + 6] = 1;
  const buffer = new THREE.InterleavedBuffer(data, STRIDE);
  buffer.setUsage(THREE.DynamicDrawUsage);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.InterleavedBufferAttribute(buffer, 3, 0));
  geo.setAttribute('aInfo', new THREE.InterleavedBufferAttribute(buffer, 4, 3));
  geo.setAttribute('aKind', new THREE.InterleavedBufferAttribute(buffer, 1, 7));
  geo.setIndex(new THREE.BufferAttribute(index, 1));
  const u = {
    uTime: { value: 0 }, fogColor: { value: new THREE.Color() }, fogNear: { value: 1 }, fogFar: { value: 1000 }, fogDensity: { value: 0 }, // 맵에 따라 Fog 또는 FogExp2
   
    uDry: { value: new THREE.Color(0.006, 0.006, 0.007) }, uWet: { value: new THREE.Color(0.32, 0.4, 0.5) },
    uIce: { value: new THREE.Color(0.72, 0.84, 0.95).multiplyScalar(night) }, uDirt: { value: new THREE.Color(0.1, 0.055, 0.03) },
  };
  const material = new THREE.ShaderMaterial({
    uniforms: u, vertexShader: VERT, fragmentShader: FRAG,
    transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: true, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6,
  });
  const mesh = new THREE.Mesh(geo, material);
  mesh.name = 'feel_tyreMarks';
  mesh.frustumCulled = false;
  mesh.renderOrder = 1; // 레이싱 라인(2)보다 아래
  mesh.visible = false;
  scene.add(mesh);

  const rings = [{ from: 0, size: OWN, next: 0, lo: Infinity, hi: -1 }, { from: OWN, size: OTHER, next: 0, lo: Infinity, hi: -1 }];
  let time = 0, any = false, spent = 0;
  const cars = new WeakMap();
  const _p = new THREE.Vector3(), _d = new THREE.Vector3(), _r = new THREE.Vector3(), _down = new THREE.Vector3(), _o = new THREE.Vector3(), _side = new THREE.Vector3(), _c = new THREE.Vector3(), _n = new THREE.Vector3();

  function put(o, x, y, z, side, k, life, kind) {
    data[o] = x; data[o + 1] = y; data[o + 2] = z; data[o + 3] = side; data[o + 4] = k; data[o + 5] = time; data[o + 6] = life; data[o + 7] = kind;
  }
  function segment(ring, w, bx, by, bz, cx, cy, cz, k, kind, life) {
    const i = ring.from + ring.next, o = i * 4 * STRIDE;
    ring.next = (ring.next + 1) % ring.size;
    put(o, w.ax, w.ay, w.az, -1, w.k, life, kind); put(o + STRIDE, w.dx, w.dy, w.dz, 1, w.k, life, kind);
    put(o + STRIDE * 2, bx, by, bz, -1, k, life, kind); put(o + STRIDE * 3, cx, cy, cz, 1, k, life, kind);
    ring.lo = Math.min(ring.lo, i); ring.hi = Math.max(ring.hi, i);
    any = true; spent++;
  }
  function stateOf(car, model) {
    let s = cars.get(car);
    if (!s) {
      const spots = wheelSpots(model);
      if (!spots.length) return null;
      s = { wheels: spots.map((w) => ({ ...w, on: false, k: 0, ax: 0, ay: 0, az: 0, dx: 0, dy: 0, dz: 0, px: 0, py: 0, pz: 0, nx: 0, ny: 1, nz: 0 })), smokeAcc: 0 };
      cars.set(car, s);
    }
    return s;
  }
  /** 앞·뒤 바퀴가 각각 얼마나 한계인지 (0~1) */
  const axle = { front: 0, rear: 0, lock: 0, spin: 0, corner: 0 };
  function slipOf(car) {
    const slide = car.sliding || 0, under = car.understeer || 0, spin = car.wheelspin || 0, brk = car.brk || 0, v = Math.abs(car.speed || 0);
    // 바퀴 잠김은 따로 안 남겨 두므로 타이어 소리 값(tyreSlip = 가장 심한 것)에서 다른 원인을 뺀 나머지로 앎
    const rest = Math.max(slide * 0.95, under * 0.6, spin * 0.85, (car.liftOff || 0) * 0.5);
    const lock = brk > 0.3 && (car.tyreSlip || 0) > rest + 0.02 ? Math.min(1, car.tyreSlip / 0.7) : 0;
    const press = brk > 0.8 && v > 22 ? 0.3 * smooth(v, 22, 45) : 0; // 세게 밟기만 해도 아주 옅게
    // 코너에서 옆 접지를 거의 다 쓰는 중 (핸들 끝까지 꺾은 한계의 84%부터): 바깥쪽 바퀴에 옅은 자국
    axle.corner = v > 12 ? 0.6 * smooth(Math.abs(car.latG || 0) / Math.max(4, steerLatCap(car.cfg, v)), 0.84, 1.02) : 0;
    axle.lock = lock; axle.spin = spin;
    axle.front = Math.max(under * 0.95, lock, press, slide * 0.45);
    axle.rear = Math.max(slide, spin, lock * 0.75, press * 0.6);
    return axle;
  }

  function one(car, view, model, ring, dt, power) {
    const s = stateOf(car, model);
    if (!s) return;
    const v = Math.abs(car.speed || 0);
    const dirt = Math.max(car.trackInfo?.sample?.dirt ?? 0, 0);
    const road = car.grounded && !car.flying && car.surface !== 'water' && car.mode !== 'boat' && (car.offK || 0) < 0.6 && !(car.pit && car.pit.phase !== 'road');
    const kind = dirt > 0.35 ? DIRT : kindOfMap;
    const a = slipOf(car);
    const life = LIFE[kind] * (ring === rings[1] ? 0.16 : 1);
    _r.crossVectors(view.up, view.fwd).normalize(); // 모델 +x
    for (const w of s.wheels) {
      const raw = road && v > (a.spin > 0.3 ? 0.8 : 3.5) ? Math.max(w.front ? a.front : a.rear, a.corner * (w.x * car.latG > 0 ? 1 : 0.4) * (w.front ? 1 : 0.85)) : 0;
      const target = smooth(raw, kind === DRY ? 0.2 : 0.14, 0.85);
      w.want = (w.want || 0) + (target - (w.want || 0)) * (1 - Math.exp(-(target > (w.want || 0) ? 16 : 9) * dt));
      const k = w.want;
      if (k < 0.035 && !w.on) continue;
      _p.copy(view.pos).addScaledVector(_r, w.x).addScaledVector(view.fwd, w.z);
      if (w.on) {
        const gap = (_p.x - w.px) ** 2 + (_p.y - w.py) ** 2 + (_p.z - w.pz) ** 2;
        if (gap > 36) { w.on = false; continue; } // 복귀·순간이동
        const step = Math.min(1.5, Math.max(0.35, v * 0.022));
        if (gap < step * step && k >= 0.035) continue;
      }
      // 이 바퀴 바로 아래 도로 면
      const hit = track.castRay(_o.copy(_p).addScaledVector(view.up, 0.55), _down.copy(view.up).negate(), 1.3);
      if (!hit || hit.surface === 'water' || !road) { w.on = false; continue; }
      _c.copy(hit.point); _n.copy(hit.normal);
      if (_n.dot(view.up) < 0.7) { w.on = false; continue; }
      // 자국 방향 = 바퀴가 실제로 간 방향, 옆으로 미끄러질수록 접지면 길이만큼 넓어짐
      if (w.on) _d.set(_c.x - w.px, _c.y - w.py, _c.z - w.pz); else _d.copy(car.vel);
      _d.addScaledVector(_n, -_d.dot(_n));
      if (_d.lengthSq() < 1e-6) _d.copy(view.fwd);
      _d.normalize();
      const across = Math.abs(_d.dot(_r)), wide = w.half * (0.92 + 0.5 * across);
      _side.crossVectors(_n, _d).normalize().multiplyScalar(wide);
      const lift = 0.018, x = _c.x + _n.x * lift, y = _c.y + _n.y * lift, z = _c.z + _n.z * lift;
      const kk = k < 0.035 ? 0 : k * power;
      if (w.on) segment(ring, w, x - _side.x, y - _side.y, z - _side.z, x + _side.x, y + _side.y, z + _side.z, kk, kind, life);
      w.ax = x - _side.x; w.ay = y - _side.y; w.az = z - _side.z; w.dx = x + _side.x; w.dy = y + _side.y; w.dz = z + _side.z;
      w.k = w.on ? kk : 0;
      w.px = _c.x; w.py = _c.y; w.pz = _c.z;
      w.on = kk > 0;
    }
    // 연기: 뒤가 흐르거나 헛돌 때는 뒷바퀴, 바퀴가 잠기면 앞바퀴. 흙길은 흙먼지(rallyDust)가 따로 있어 안 뿌림
    if (!smoke || !road || kind === DIRT || v < 1.5 && a.spin < 0.4) return;
    const rear = smooth(Math.max(car.sliding || 0, a.spin * 0.95), 0.32, 0.95), front = smooth(a.lock, 0.45, 1);
    const amount = Math.max(rear, front) * power;
    if (amount < 0.03) { s.smokeAcc = 0; return; }
    s.smokeAcc += dt * (kind === WET ? 16 : 26) * amount * smoke.density;
    const tint = SMOKE[kind];
    while (s.smokeAcc >= 1) {
      s.smokeAcc -= 1;
      const useFront = rnd() * (rear + front) < front;
      const list = s.wheels, pick = Math.floor(rnd() * list.length);
      let w = list[pick];
      for (let j = 0; j < list.length && w.front !== useFront; j++) w = list[(pick + j) % list.length];
      const back = rnd() * dt * v; // 프레임 사이가 비지 않게 지난 길 위에 고르게
      _p.copy(view.pos).addScaledVector(_r, w.x).addScaledVector(view.fwd, w.z).addScaledVector(view.up, 0.22).addScaledVector(car.vel, -back / Math.max(1, v));
      const drag = 0.22 + rnd() * 0.12, out = (rnd() - 0.5) * 1.6 + Math.sign(w.x) * 0.5;
      const g = night * (0.9 + rnd() * 0.2);
      _tint[0] = tint[0] * g; _tint[1] = tint[1] * g; _tint[2] = tint[2] * g;
      smoke.add(_p.x, _p.y, _p.z, car.vel.x * drag + _r.x * out, 0.5 + rnd() * 0.7, car.vel.z * drag + _r.z * out,
        (0.75 + rnd() * 0.6) * (0.7 + 0.5 * amount), 0.42 + 0.3 * amount, _p.y - 0.22, (kind === WET ? 0.2 : 0.3) * (0.45 + 0.55 * amount), _tint, 2.3 + rnd());
    }
  }
  const _tint = [0, 0, 0];

  return {
    mesh, slipOf,
    get used() { return { own: rings[0].next, other: rings[1].next, segments: spent }; },
    /** car = 물리 값, view = 화면에 그린 자세. others = [{car, view, model}] 가까운 상대만 */
    update(dt, car, view, model, others, n) {
      time += dt;
      u.uTime.value = time;
      one(car, view, model, rings[0], dt, 1);
      for (let i = 0; i < n; i++) one(others[i].car, others[i].view, others[i].model, rings[1], dt, 0.8);
      // 새로 생긴 칸만 올림 (올린 뒤 비우는 것은 렌더러가 함)
      for (const ring of rings) if (ring.hi >= 0) {
        buffer.addUpdateRange(ring.lo * 4 * STRIDE, (ring.hi - ring.lo + 1) * 4 * STRIDE);
        buffer.needsUpdate = true;
        ring.lo = Infinity; ring.hi = -1;
      }
      mesh.visible = any;
    },
    clear() {
      data.fill(0);
      for (let i = 0; i < TOTAL * 4; i++) data[i * STRIDE + 6] = 1;
      rings[0].next = rings[1].next = 0;
      for (const ring of rings) { ring.lo = Infinity; ring.hi = -1; }
      any = false; spent = 0;
      buffer.clearUpdateRanges(); buffer.addUpdateRange(0, data.length); buffer.needsUpdate = true;
      mesh.visible = false;
    },
    drop(car) { cars.delete(car); },
    dispose() { scene.remove(mesh); geo.dispose(); material.dispose(); },
  };
}
