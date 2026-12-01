import { t } from './i18n.js';
// 시점 바꾸기 (2026-11-12, 사용자 요청 "시점 변경 추가해줘")
//   V 키(조작키에서 바꿈, 행동 'camView') · 패드 RS · 터치 👁 버튼 → 기본 → 가까운 추격 → 먼 추격 → 보닛 → 운전석
//   - 추격 3개(기본·가까이·멀리)는 main.js의 추격 카메라 그대로, 거리·높이·보는 곳만 배율(dist)로 바꿈 (부드럽게 바뀜)
//   - 1인칭 2개(보닛·운전석)는 차 모델(root)에 딱 붙은 카메라. 바뀔 때 0.45초 동안 자리를 섞음
//   - 내 차 부품 중 앞을 가리는 것은 숨김: 불러올 때 부품마다 "운전석에서 가리나 / 보닛에서 가리나"를 재서 three.js 레이어(5~8)에 나눠 둠
//     → 카메라 레이어만 바꾸면 됨 (부품의 visible을 건드리지 않음 = staticBatch batchLocal 묶음이 안 풀림, 변신 애니메이션 그대로)
//     · 레이어 5 = 늘 보임 · 6 = 운전석에서 숨김 · 7 = 보닛에서 숨김 · 8 = 둘 다 숨김 (batchLocal은 레이어가 같은 것끼리만 묶음)
//   - 리플레이·그리드 소개·결과 화면·튜토리얼 시범·테스트 카메라(cameraOverride)에서는 늘 '기본' 모습 (레이어 모두 보임)
//   - 설정 camView (settings.js)에 저장
import * as THREE from 'three';
import { legacyCockpitEye } from './carBody_cockpit.js';

/** 시점 목록 (순서 = V 키 순서)
 *  back·up·look·lookUp: 추격 카메라 거리 배율 / fov: 기본 시야에 더하는 각도 / fovSpeed: 빠를 때 넓어지는 정도 배율
 *  shake: 부딪힘·연석 흔들림 배율 / buzz: 고속 잔떨림 배율 / fp: 1인칭 */
export const CAM_VIEWS = [
  { id: 'chase', name: t("basic"), icon: '🎥' },
  { id: 'near', name: t("close_chase"), icon: '🎥', back: 0.78, up: 0.9, look: 0.9, lookUp: 0.92, fov: 2 },
  { id: 'far', name: t("far_away_chase"), icon: '🎥', back: 1.6, up: 1.55, look: 1.3, lookUp: 1.2, fov: -5, fovSpeed: 0.9 },
  { id: 'bonnet', name: t("hood"), icon: '🏎️', fp: true, fov: -3, fovSpeed: 0.75, shake: 0.45, buzz: 0.7 },
  { id: 'cockpit', name: t("cockpit"), icon: '🧑‍✈️', fp: true, fovSpeed: 0.24, shake: 0.28, buzz: 0.2 },
];
const BY = Object.fromEntries(CAM_VIEWS.map((v) => [v.id, v]));
const LAYER = { all: 5, noCock: 6, noBon: 7, none: 8 };
const CAR_BITS = (1 << 5) | (1 << 6) | (1 << 7) | (1 << 8);
const HIDE = { cockpit: (1 << 6) | (1 << 8), bonnet: (1 << 7) | (1 << 8) };
const COCKPIT_BIT = 1 << 9; // 완전한 좌우 한 쌍의 1인칭 전용 실내
const BLEND = 0.45; // 1인칭 ↔ 추격 섞는 시간 (초)

const smooth = (x) => x * x * (3 - 2 * x);
const smoothK = (x, a, b) => smooth(THREE.MathUtils.clamp((x - a) / (b - a), 0, 1));
const lerp = THREE.MathUtils.lerp;

/** 삼각형 몇 개만 뽑은 새 지오메트리 (색인 있으면 꼭짓점은 같이 쓰고 색인만 새로, 없으면 꼭짓점 복사 = 원래와 같은 방식 → batchLocal이 그대로 묶음) */
function subsetGeo(g, tris) {
  const out = new THREE.BufferGeometry();
  if (g.index) {
    for (const nm in g.attributes) out.setAttribute(nm, g.attributes[nm]);
    const src = g.index.array, arr = new (src.constructor)(tris.length * 3);
    tris.forEach((t, i) => arr.set([src[t * 3], src[t * 3 + 1], src[t * 3 + 2]], i * 3));
    out.setIndex(new THREE.BufferAttribute(arr, 1));
  } else {
    for (const nm in g.attributes) {
      const a = g.attributes[nm], s = a.itemSize, arr = new (a.array.constructor)(tris.length * 3 * s);
      tris.forEach((t, i) => arr.set(a.array.subarray(t * 3 * s, (t * 3 + 3) * s), i * 3 * s));
      out.setAttribute(nm, new THREE.BufferAttribute(arr, s, a.normalized));
    }
  }
  out.computeBoundingBox();
  out.computeBoundingSphere();
  return out;
}

// 앞유리 밑을 가로지르는 긴 외판 삼각형에서 운전석에 보여 줄 앞쪽만 뽑는다.
function noseGeometry(source, cuts) {
  const out = new THREE.BufferGeometry();
  for (const [name, attribute] of Object.entries(source.attributes)) {
    const data = new Float32Array(cuts.length * attribute.itemSize);
    for (const [index, [a,b,t]] of cuts.entries()) for (let c = 0; c < attribute.itemSize; c++) {
      data[index * attribute.itemSize + c] = lerp(attribute.getComponent(a,c),attribute.getComponent(b,c),t);
    }
    out.setAttribute(name, new THREE.BufferAttribute(data, attribute.itemSize));
  }
  out.computeBoundingSphere();
  return out;
}

/**
 * @param o { camera, model(내 차 모델), car, sun(그림자 빛), cfg: () => CAM (main.js 속도감 카메라 값) }
 */
export function createCamViews(o) {
  const { camera, model, car } = o;
  const cockpit = model.fp?.cockpit;
  cockpit?.drawInstruments(car, 0, o.unit);
  const eyeC = new THREE.Vector3(0, 1.0, -0.2); // 운전석 눈 (차 기준: x 왼쪽+, y 위, z 앞)
  const eyeB = new THREE.Vector3(0, 0.85, 1.2); // 보닛 카메라
  let bonnetLookDown = 0.7;
  const info = { meshes: 0, hideC: 0, hideB: 0, frontZ: 0, hoodY: 0 };

  // ------------------------------------------------------------------ 불러올 때: 부품 나누기 (batchLocal 전에 불러야 함)
  function tag() {
    const root = model.root;
    root.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
    const legacyEye = legacyCockpitEye(model.fp.A, model.look.style);
    eyeC.copy(cockpit?.eye || legacyEye);
    const list = [];
    const v = new THREE.Vector3(), m4 = new THREE.Matrix4();
    root.traverse((m) => {
      if (!m.isMesh || !m.geometry || !m.geometry.attributes.position || m.userData.fpInterior) return;
      let vis = true, covered = false;
      for (let q = m; q && q !== root; q = q.parent) {
        if (!q.visible) vis = false;
        if (q === model.fp.helmet || q.userData.fpCockpitCovered) covered = true;
      }
      const mats = Array.isArray(m.material) ? m.material : [m.material];
      const fx = mats.some((x) => x && x.transparent && (x.blending === THREE.AdditiveBlending || x.opacity < 0.5 || !x.depthWrite));
      m4.multiplyMatrices(inv, m.matrixWorld);
      const pos = m.geometry.attributes.position;
      const box = new THREE.Box3();
      const step = Math.max(1, Math.floor(pos.count / 4000));
      const pts = [];
      for (let i = 0; i < pos.count; i += step) {
        v.fromBufferAttribute(pos, i).applyMatrix4(m4);
        box.expandByPoint(v);
        pts.push(v.x, v.y, v.z);
      }
      list.push({ m, vis, fx, box, pts, covered });
    });
    // 지붕 있는 차: 눈 앞 대시보드·보닛 끝(카울)이 높으면 눈을 그 위 16 cm로 (낮으면 보닛이 화면 절반을 가림)
    let cowl = -Infinity;
    for (const it of list) {
      if (!it.vis || it.fx) continue;
      const p = it.pts;
      for (let i = 0; i < p.length; i += 3) {
        const x = p[i], y = p[i + 1], z = p[i + 2];
        if (Math.abs(x - eyeC.x) < 0.25 && z > eyeC.z + 0.35 && z < eyeC.z + 0.9 && y < eyeC.y + 0.12 && y > cowl) cowl = y;
      }
    }
    info.cowl = isFinite(cowl) ? +cowl.toFixed(2) : null;
    // 보닛 카메라 기본 자리: 운전석과 앞끝 사이 가운데쯤, 그 자리 차체 꼭대기 + 22 cm
    // 앞끝은 실제 꼭짓점으로 따로 재야 짧은 밴에 가짜 1.5 m 노즈가 생기지 않음.
    let frontZ = -Infinity;
    for (const it of list) if (it.vis && !it.fx) for (let i = 0; i < it.pts.length; i += 3) if (Math.abs(it.pts[i]) < 1.2 && it.pts[i + 2] > frontZ) frontZ = it.pts[i + 2];
    if (!isFinite(frontZ)) frontZ = legacyEye.z + 1.5;
    const noseLength = Math.max(0, frontZ - legacyEye.z);
    const shortNose = 1 - smoothK(noseLength, 1.6, 2.3);
    // 긴 차의 기존 자리는 유지. 짧은 차는 실제 앞끝을 써서 지붕/코가 눈앞에 남도록 뒤로.
    const zb = legacyEye.z + 0.5 * Math.max(1.5, noseLength);
    let hoodY = -Infinity;
    for (const it of list) {
      if (!it.vis || it.fx) continue;
      const p = it.pts;
      for (let i = 0; i < p.length; i += 3) if (Math.abs(p[i]) < 0.5 && Math.abs(p[i + 2] - zb) < 0.4 && p[i + 1] > hoodY) hoodY = p[i + 1];
    }
    if (!isFinite(hoodY)) hoodY = legacyEye.y - 0.35;
    eyeB.set(0, hoodY + 0.22, zb);
    if (shortNose > 0) {
      eyeB.z = legacyEye.z + 0.5 * noseLength - 0.45 * shortNose;
      eyeB.y += 0.03 * shortNose;
      // 뒤로 옮긴 자리의 지붕·핸들·짐 위로 여유 확보 (차 기준 18 cm 반경, 위로 22 cm).
      // 꼭짓점만 재면 큰 지붕 판의 가운데를 놓칠 수 있으므로 실제 면에 아래로 레이를 쏨.
      const solids = list.filter((it) => it.vis && !it.fx).map((it) => it.m);
      const topY = Math.max(eyeB.y, ...list.filter((it) => it.vis && !it.fx).map((it) => it.box.max.y)) + 1;
      const ray = new THREE.Raycaster();
      const down = new THREE.Vector3(0, -1, 0).transformDirection(root.matrixWorld);
      const origin = new THREE.Vector3(), hitLocal = new THREE.Vector3();
      for (const dx of [-0.18, 0, 0.18]) for (const dz of [-0.18, 0, 0.18]) {
        origin.set(eyeB.x + dx, topY, eyeB.z + dz).applyMatrix4(root.matrixWorld);
        ray.set(origin, down);
        const hit = ray.intersectObjects(solids, false)[0];
        if (hit) {
          hitLocal.copy(hit.point).applyMatrix4(inv);
          eyeB.y = Math.max(eyeB.y, hitLocal.y + 0.22);
        }
      }
      // 내려다보는 각도는 최대 약 9도: 짧은 코를 화면 아래에 조금 보이게 하면서 길은 넓게 남김.
      bonnetLookDown = lerp(0.7, 3.1, shortNose);
    }
    info.noseLength = +noseLength.toFixed(2);
    info.shortNose = +shortNose.toFixed(2);
    info.frontZ = +frontZ.toFixed(2);
    info.hoodY = +hoodY.toFixed(2);
    // 삼각형마다: 이 카메라 앞을 가리나 (눈 높이보다 높고 눈보다 앞, 또는 눈 바로 옆)
    //   한 부품 안에서 갈리면(F1 몸통 = 낮은 노즈 + 높은 운전석 테두리) 가리는 삼각형만 떼어 자식 메시로 만들어 다른 레이어에
    const CLASS_LAYER = [LAYER.all, LAYER.noCock, LAYER.noBon, LAYER.none];
    const blocks = (x, y, z, e, top, back, r) => (y > e.y - top && z > e.z - back) || (x - e.x) ** 2 + (y - e.y) ** 2 + (z - e.z) ** 2 < r * r;
    const cockBlock = (x,y,z) => blocks(x,y,z,legacyEye,.23,.25,.32) ||
      (z > legacyEye.z-.4 && z < legacyEye.z+.9 && y > legacyEye.y-.47);
    const triClass = (p, a, b, c, covered, floor, behindCowl) => {
      let hc = covered, hb = false;
      for (const i of [a, b, c]) {
        const x = p[i * 3], y = p[i * 3 + 1], z = p[i * 3 + 2];
        if (!hc && behindCowl === null && cockBlock(x,y,z)) hc = true;
        if (!hb && blocks(x, y, z, eyeB, 0.04, 0.1, 0.18)) hb = true;
      }
      // 차체 바닥의 긴 삼각형은 꼭짓점이 운전실 앞뒤로 멀리 떨어져 있을 수 있다.
      if (!hc && floor && behindCowl === null) {
        const zs = a * 3 + 2, zt = b * 3 + 2, zu = c * 3 + 2;
        const highest = Math.max(p[zs-1], p[zt-1], p[zu-1]);
        hc = highest > eyeC.y - .40 && Math.min(p[zs], p[zt], p[zu]) < eyeC.z + .58 &&
          Math.max(p[zs], p[zt], p[zu]) > eyeC.z - .23;
      }
      return ((behindCowl ?? hc) ? 1 : 0) + (hb ? 2 : 0);
    };
    info.split = 0;
    for (const it of list) {
      const m = it.m, g = m.geometry;
      const { min, max } = it.box;
      // 운전실을 가리는 면을 떼어 낼 때 아래쪽 보닛과 펜더는 함께 잘리지 않게 한다.
      const lowNose = cockpit?.noseRoom != null && !it.covered && it.vis && m.parent === model.fp.body &&
        !m.userData.dynamic && max.y <= eyeC.y - cockpit.noseRoom &&
        min.z < cockpit.cowlZ && max.z > cockpit.cowlZ &&
        max.x - min.x >= .26 && max.z - min.z >= .30;
      // 운전실 바깥에 있는 별도 앞 펜더는 바퀴를 덮는 면을 통째로 살린다.
      const outsideCabin = lowNose && cockpit.keepSidePods && (min.x > .33 || max.x < -.33) &&
        min.z > eyeC.z + .35;
      const floor = cockpit?.cutFloor && max.z - min.z > 2.8 && max.x - min.x > 1.2 &&
        min.z < eyeC.z - .55 && min.y < eyeC.y - .62 && max.y < eyeC.y - .14;
      info.meshes++;
      let cls = null;
      if (it.fx || m.userData.accelMoving) cls = 3; // 전개 뒤 눈앞으로 올라오는 부품은 양쪽 1인칭에서 숨김
      else if (Array.isArray(m.material) || (g.groups && g.groups.length) || g.morphAttributes.position || Object.values(g.attributes).some((a) => a.isInterleavedBufferAttribute)) {
        const b = it.box; // 통째로만
        cls = (it.covered || (b.max.y > legacyEye.y - 0.1 && b.max.z > legacyEye.z - 0.15) ? 1 : 0) +
          (b.max.y > eyeB.y - 0.04 && b.max.z > eyeB.z - 0.1 ? 2 : 0);
      }
      if (cls != null) {
        m.layers.set(CLASS_LAYER[cls]);
        continue;
      }
      // 모든 꼭짓점 (차 기준)
      m4.multiplyMatrices(inv, m.matrixWorld);
      const pa = g.attributes.position, n = pa.count, P = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) {
        v.fromBufferAttribute(pa, i).applyMatrix4(m4);
        P[i * 3] = v.x, P[i * 3 + 1] = v.y, P[i * 3 + 2] = v.z;
      }
      const idx = g.index, triN = idx ? idx.count / 3 : n / 3;
      const tris = [[], [], [], []];
      const cuts = [];
      for (let t = 0; t < triN; t++) {
        const a = idx ? idx.getX(t * 3) : t * 3, b = idx ? idx.getX(t * 3 + 1) : t * 3 + 1, c = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;
        let behindCowl = null;
        if (outsideCabin) behindCowl = false;
        else if (lowNose) {
          const z = [P[a*3+2],P[b*3+2],P[c*3+2]];
          const seam = cockpit.cowlZ;
          behindCowl = z.some(value => value < seam);
          if (behindCowl && z.some(value => value >= seam)) {
            const vertices = [a,b,c], front = [];
            for (let i = 0; i < 3; i++) {
              const j = (i+1) % 3;
              if (z[i] >= seam) front.push([vertices[i],vertices[i],0]);
              if ((z[i] >= seam) !== (z[j] >= seam)) {
                front.push([vertices[i],vertices[j],(seam-z[i])/(z[j]-z[i])]);
              }
            }
            for (let i = 1; i < front.length-1; i++) cuts.push(front[0],front[i],front[i+1]);
          }
        }
        tris[triClass(P, a, b, c, it.covered, floor, behindCowl)].push(t);
      }
      if (cuts.length) {
        const nose = new THREE.Mesh(noseGeometry(g,cuts),m.material);
        nose.position.copy(m.position);
        nose.quaternion.copy(m.quaternion);
        nose.scale.copy(m.scale);
        nose.receiveShadow = m.receiveShadow;
        nose.renderOrder = m.renderOrder;
        nose.layers.set(9);
        nose.userData.fpInterior = true;
        m.parent.add(nose);
      }
      const used = [0, 1, 2, 3].filter((k) => tris[k].length);
      if (used.length <= 1) {
        m.layers.set(CLASS_LAYER[used[0] || 0]);
        continue;
      }
      // 나누기: 가장 많은 쪽은 원래 메시에 남기고, 나머지는 자식 메시 (부품이 움직여도 같이 움직임)
      const main = used.reduce((x, y) => (tris[y].length > tris[x].length ? y : x));
      for (const k of used) {
        const sub = subsetGeo(g, tris[k]);
        if (k === main) {
          m.geometry = sub;
          m.layers.set(CLASS_LAYER[k]);
        } else {
          const child = new THREE.Mesh(sub, m.material);
          child.castShadow = m.castShadow;
          child.receiveShadow = m.receiveShadow;
          child.renderOrder = m.renderOrder;
          child.layers.set(CLASS_LAYER[k]);
          m.add(child);
        }
      }
      info.split++; // (원래 지오메트리는 다른 부품과 같이 쓸 수 있어 dispose 안 함)
    }
    for (const it of list) {
      const L = it.m.layers.mask;
      if (L & HIDE.cockpit) info.hideC++;
      if (L & HIDE.bonnet) info.hideB++;
    }
    camera.layers.mask = (camera.layers.mask | CAR_BITS) & ~COCKPIT_BIT;
    if (o.sun && o.sun.shadow && o.sun.shadow.camera) o.sun.shadow.camera.layers.mask |= CAR_BITS;
  }

  // ------------------------------------------------------------------ 상태
  let sel = 'chase'; // 고른 시점 (설정)
  let eff = 'chase', prev = 'chase', t = BLEND; // 지금 쓰는 시점 (결과 화면 등에서는 기본), 섞기
  const wheelZ = (model.fp?.A?.wheels || []).map(w => w[1]);
  const carScale = wheelZ.length ? THREE.MathUtils.clamp((Math.max(...wheelZ)-Math.min(...wheelZ))/3.1, .78, 1.14) : 1;
  const dist = { back: carScale, up: Math.sqrt(carScale), look: 1, lookUp: 1 }; // main.js cameraTarget이 곱해 씀
  const out = { fovAdd: 0, fovSpeedK: 1, shakeMul: 1, fpK: 0 };
  const pA = { pos: new THREE.Vector3(), look: new THREE.Vector3(), up: new THREE.Vector3() };
  const pB = { pos: new THREE.Vector3(), look: new THREE.Vector3(), up: new THREE.Vector3() };
  const _q = new THREE.Quaternion(), _f = new THREE.Vector3(), _u = new THREE.Vector3(), _e = new THREE.Vector3();
  const head = { side: 0, fore: 0, roll: 0, peek: 0, bump: 0, phase: 0 };
  const clamp = THREE.MathUtils.clamp;
  let buzzT = 0;

  function moveHead(dt, shake, active) {
    const ground = active && car.grounded && !car.flying && car.mode !== 'boat';
    const lat = ground ? clamp((car.latG || 0) / 18, -1, 1) : 0;
    const lon = ground ? clamp((car.lonG || 0) / 15, -1, 1) : 0;
    const speed = Math.abs(car.forwardSpeed || 0);
    const steer = ground && speed > 3 ? (car.steerIn || 0) * .10 + (car.yawRate || 0) * .075 : 0;
    const motion = cockpit?.headMotion ?? 1;
    const k = 1 - Math.exp(-dt * 7);
    head.side = lerp(head.side, .035 * lat * shake, k);
    head.fore = lerp(head.fore, -.046 * lon * shake, k);
    head.roll = lerp(head.roll, .058 * lat * shake * motion, k);
    head.peek = lerp(head.peek, clamp(steer, -.12, .12) * motion, 1 - Math.exp(-dt * 5));
    head.bump = lerp(head.bump, ground ? (.009 * (car.kerbK || 0) + .003 * (car.offK || 0)) * shake : 0, k);
    head.phase = (head.phase + Math.min(32, speed * 2.5) * dt) % 1;
  }

  function setMask(hide) {
    camera.layers.mask = ((camera.layers.mask | CAR_BITS) & ~hide) & ~COCKPIT_BIT;
    if (hide === HIDE.cockpit && eff === 'cockpit') camera.layers.mask |= COCKPIT_BIT;
  }
  /** 1인칭 자세 (차 모델 root에 딱 붙음: 차가 기울고 뱅크하면 같이) */
  function fpPose(id, p) {
    const r = model.root;
    _q.copy(r.quaternion);
    const driving = id === 'cockpit';
    _e.copy(driving ? eyeC : eyeB);
    const body = model.fp?.body;
    if (driving) {
      _e.x += head.side;
      _e.y += (cockpit?.lift || 0) + Math.sin(head.phase * 2 * Math.PI) * head.bump;
      _e.z += head.fore;
      if (body) _e.applyQuaternion(body.quaternion);
    }
    if (body) _e.y += body.position.y;
    p.pos.copy(_e).applyQuaternion(_q).add(r.position);
    _f.set(driving ? -Math.sin(head.peek) : 0, driving ? -(cockpit?.lookDown ?? .073) : 0, driving ? Math.cos(head.peek) : 1).applyQuaternion(_q);
    _u.set(0, 1, 0).applyQuaternion(_q);
    p.up.set(driving ? Math.sin(head.roll) : 0, driving ? Math.cos(head.roll) : 1, 0).applyQuaternion(_q);
    p.look.copy(p.pos).addScaledVector(_f, 20);
    if (!driving) p.look.addScaledVector(_u, -bonnetLookDown);
  }
  function famTarget() {
    return BY[eff].fp ? BY.chase : BY[eff];
  }
  function snapDist() {
    const f = famTarget();
    dist.back = (f.back ?? 1) * carScale;
    dist.up = (f.up ?? 1) * Math.sqrt(carScale);
    dist.look = f.look ?? 1;
    dist.lookUp = f.lookUp ?? 1;
  }

  const api = {
    views: CAM_VIEWS,
    dist,
    out,
    info,
    eyeC,
    eyeB,
    get view() {
      return sel;
    },
    get effective() {
      return eff;
    },
    get firstPerson() {
      return !!BY[eff].fp && t >= BLEND;
    },
    get shakeMul() {
      return out.shakeMul;
    },
    get fovAdd() {
      return out.fovAdd;
    },
    get fovSpeedK() {
      return out.fovSpeedK;
    },
    nameOf: (id) => (BY[id] || BY.chase).name,
    /** 고른 시점 바꾸기 (설정에서) */
    setView(id) {
      sel = BY[id] ? id : 'chase';
    },
    /** 다음 시점 → 그 시점 정보 */
    cycle(dir = 1) {
      const i = CAM_VIEWS.findIndex((v) => v.id === sel);
      sel = CAM_VIEWS[(i + dir + CAM_VIEWS.length) % CAM_VIEWS.length].id;
      return BY[sel];
    },
    /** 섞는 중인 것 없이 바로 (다시 시작·리플레이 끝) */
    snap() {
      prev = eff;
      t = BLEND;
      snapDist();
      head.side = head.fore = head.roll = head.peek = head.bump = 0;
    },
    /** 리플레이·그리드 소개 등: 기본 모습으로, 내 차 부품 모두 보이게 */
    neutral() {
      eff = prev = 'chase';
      t = BLEND;
      snapDist();
      setMask(0);
      Object.assign(out, { fovAdd: 0, fovSpeedK: 1, shakeMul: 1, fpK: 0 });
    },
    /**
     * 매 프레임 main.js updateCamera 끝에서 (추격 카메라가 camera를 정한 뒤)
     * ctx: { lock: true면 기본 모습(그리드 소개·결과·시범), chaseLook: 추격 카메라가 보는 점 }
     */
    apply(dt, ctx) {
      const want = ctx.lock ? 'chase' : sel;
      if (want !== eff) {
        // 섞는 도중에 또 바뀌면: 지금 더 가까운 쪽에서 출발
        prev = t < BLEND * 0.5 ? prev : eff;
        eff = want;
        t = 0;
      }
      t = Math.min(BLEND, t + dt);
      const e = smooth(t / BLEND);
      const P = BY[prev], C = BY[eff];
      const useCockpit = eff === 'cockpit';
      const cockpitFov = cockpit?.fov ?? -5;
      if (useCockpit || prev === 'cockpit') moveHead(dt, ctx.shake ?? 1, useCockpit && !ctx.lock);
      if (useCockpit) cockpit?.drawInstruments(car, dt, ctx.unit);
      // 추격 거리 배율 (기본·가까이·멀리끼리는 이것만 부드럽게 바뀜)
      const f = famTarget(), k = 1 - Math.exp(-6 * dt);
      dist.back = lerp(dist.back, (f.back ?? 1) * carScale, k);
      dist.up = lerp(dist.up, (f.up ?? 1) * Math.sqrt(carScale), k);
      dist.look = lerp(dist.look, f.look ?? 1, k);
      dist.lookUp = lerp(dist.lookUp, f.lookUp ?? 1, k);
      // 시야·흔들림 값 섞기
      out.fovAdd = lerp(prev === 'cockpit' ? cockpitFov : P.fov ?? 0, useCockpit ? cockpitFov : C.fov ?? 0, e);
      out.fovSpeedK = lerp(P.fovSpeed ?? 1, C.fovSpeed ?? 1, e);
      out.shakeMul = lerp(P.shake ?? 1, C.shake ?? 1, e);
      const fpk = lerp(P.fp ? 1 : 0, C.fp ? 1 : 0, e);
      out.fpK = fpk;
      if (!P.fp && !C.fp) {
        setMask(0);
        return;
      }
      // 1인칭 자세 ↔ 추격 자세 섞기
      const chase = (p) => {
        p.pos.copy(camera.position);
        p.look.copy(ctx.chaseLook || camera.position);
        p.up.copy(camera.up);
      };
      if (P.fp) fpPose(prev, pA);
      else chase(pA);
      if (C.fp) fpPose(eff, pB);
      else chase(pB);
      if (e < 1) {
        pB.pos.lerpVectors(pA.pos, pB.pos, e);
        pB.look.lerpVectors(pA.look, pB.look, e);
        pB.up.lerpVectors(pA.up, pB.up, e).normalize();
        // 추격 ↔ 1인칭: 지붕 위로 살짝 넘어가는 길 (차 몸통을 뚫고 지나가 보이지 않게)
        if (P.fp !== C.fp) pB.pos.addScaledVector(pB.up, 0.9 * Math.sin(Math.PI * e));
      }
      camera.position.copy(pB.pos);
      camera.up.copy(pB.up);
      camera.lookAt(pB.look);
      // 고속 잔떨림 (1인칭은 줄여서)
      const cfg = (o.cfg && o.cfg()) || {};
      const vv = car.grounded ? Math.abs(car.forwardSpeed) : car.vel.length();
      const bk = car.grounded && !car.flying && cfg.buzz > 0 ? smoothK(vv * 3.6, cfg.buzzFromKmh ?? 190, (cfg.topKmh ?? 250) + 20) : 0;
      buzzT += dt;
      if (bk > 0 && fpk > 0) {
        const amp = cfg.buzz * bk * fpk * lerp(P.buzz ?? 1, C.buzz ?? 1, e);
        camera.position.addScaledVector(pB.up, amp * (Math.sin(buzzT * 83) * 0.6 + Math.sin(buzzT * 131 + 1.3) * 0.4));
      }
      // 앞을 가리는 내 차 부품 숨기기: 카메라가 차 안으로 충분히 들어왔을 때만 (밖에서 들어오는 동안은 차가 보임)
      //   보닛 ↔ 운전석: 섞는 동안은 두 시점에서 숨기는 부품을 모두 숨김 (차 안을 지나가므로)
      if (P.fp && C.fp) setMask(e < 1 ? HIDE[prev] | HIDE[eff] : HIDE[eff]);
      else {
        const inFp = (C.fp && e > 0.7) || (P.fp && e < 0.3);
        setMask(inFp ? HIDE[C.fp && e > 0.7 ? eff : prev] : 0);
      }
    },
  };
  tag();
  return api;
}
