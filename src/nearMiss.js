// 아슬아슬 스침 (2026-12-25): 빠르게 달리며 다른 차나 벽·레일을 안 닿고 아주 가깝게 지나갔는지 봄. 차 상태는 읽기만 함
//
//   간격 = 충돌에 쓰는 실제 외형(carHitbox 외곽)끼리의 거리. hitboxFor를 부르면 충돌 외곽 캐시가 바뀔 수 있어서
//          이번 스텝에 물리가 이미 만들어 둔 car._hitboxState.box를 읽기만 함
//   차: 뒤에서 따라잡아 완전히 앞지르는(또는 마주 지나가는) 한 번의 지나침 → 지나친 차만 인정. 나란히 붙어 달리는 것은 제외
//   벽·레일: 가까워졌다가 다시 멀어지면 한 번. 오래 붙어 달리면 제외
//   둘 다 지나간 뒤 잠깐 동안 아무것에도 안 닿았을 때 확정하고, 같은 차·같은 쪽 벽은 한동안 다시 안 셈
import * as THREE from 'three';

export const NEAR_CFG = {
  speed: 120 / 3.6,
  car: { gap: 0.8, closing: 4, again: 8 }, // 간격 m, 앞지르는 평균 속도 차 m/s, 같은 차 다시 세기까지 초
  wall: { gap: 0.5, away: 1, hug: 1.5, again: 5 }, // 간격 m, 멀어졌다고 보는 간격 m, 이보다 오래면 붙어 달린 것(초)
  best: 0.12, // 이만큼 가까우면 q = 1
  touch: 0.05, // 이보다 가까우면 닿은 것 (차끼리 떼어 놓는 여유가 0.02 m)
  confirm: 0.25, // 지나간 뒤 이 시간 동안 안 닿아야 인정 (초)
};
const LOW = 0.45;
const quality = (gap, max) => 1 - (1 - LOW) * Math.min(1, Math.max(0, gap - NEAR_CFG.best) / (max - NEAR_CFG.best));

const boxOf = (c) => c._hitboxState && c._hitboxState.box;
const _a = [], _b = []; // 외곽 점 작업 배열 [x, z, x, z …]

/** 외곽(차 기준 x·z)을 a 차 기준 평면으로 옮김. (rx, rz)/(fx, fz) = b의 x·z축이 a의 x·z축으로 얼마나 */
function place(out, hull, ox, oz, rx, rz, fx, fz) {
  out.length = hull.length * 2;
  for (let i = 0; i < hull.length; i++) {
    const [x, z] = hull[i];
    out[i * 2] = ox + x * rx + z * fx;
    out[i * 2 + 1] = oz + x * rz + z * fz;
  }
}
/** 점들 P에서 다각형 Q의 변까지 가장 짧은 거리² */
function pointsToEdges(P, Q) {
  let best = Infinity;
  for (let j = 0, k = Q.length - 2; j < Q.length; k = j, j += 2) {
    const x0 = Q[k], z0 = Q[k + 1], ex = Q[j] - x0, ez = Q[j + 1] - z0, l2 = ex * ex + ez * ez || 1;
    for (let i = 0; i < P.length; i += 2) {
      const px = P[i] - x0, pz = P[i + 1] - z0, u = Math.min(1, Math.max(0, (px * ex + pz * ez) / l2));
      const dx = px - ex * u, dz = pz - ez * u;
      best = Math.min(best, dx * dx + dz * dz);
    }
  }
  return best;
}

export function createNearMiss({ track, opponents, onNear }) {
  const states = new Map();
  let tick = 0;
  // left = up × fwd = 차 외곽(hull) x축. +z가 앞이라 운전자에게는 왼쪽
  const left = new THREE.Vector3(), org = new THREE.Vector3(), dir = new THREE.Vector3(), normal = new THREE.Vector3();

  function stateOf(car) {
    let s = states.get(car);
    if (!s) states.set(car, (s = { car, touch: -9, pairs: new Map(), wall: [wallState(-1), wallState(1)], wait: null }));
    return s;
  }
  const wallState = (side) => ({ side, on: false, t0: 0, min: Infinity, last: -99 });
  const pairState = () => ({ on: false, ahead: 0, z: 0, t0: 0, min: Infinity, side: 1, last: -99 });

  /** 지나감이 끝남 → 잠깐 기다렸다 확정 (기다리는 사이 더 아슬아슬한 것이 있으면 그것만) */
  function propose(s, ep, max, what) {
    const q = quality(ep.min, max);
    if (s.wait && s.wait.q >= q) return;
    s.wait = { q, gap: ep.min, side: ep.side, what, t0: ep.t0, at: s.car.simT + NEAR_CFG.confirm, ep };
  }

  function stepPair(s, other, view) {
    const a = s.car, now = a.simT;
    let ep = s.pairs.get(other);
    const dx = view.pos.x - a.pos.x, dy = view.pos.y - a.pos.y, dz = view.pos.z - a.pos.z;
    const ha = boxOf(a), hb = boxOf(view);
    if (dx * dx + dy * dy + dz * dz > 100 || !ha || !hb) {
      if (ep) ep.on = false;
      return;
    }
    const u = a.up, f = a.fwd, bf = view.fwd, bu = view.up || u;
    if (Math.abs(dx * u.x + dy * u.y + dz * u.z) > 1.5) return;
    const rx = left.x, ry = left.y, rz = left.z;
    const x = dx * rx + dy * ry + dz * rz, z = dx * f.x + dy * f.y + dz * f.z;
    // b의 외곽 x축 = up × fwd
    const bx = bu.y * bf.z - bu.z * bf.y, by = bu.z * bf.x - bu.x * bf.z, bz = bu.x * bf.y - bu.y * bf.x;
    const cos = bf.x * f.x + bf.y * f.y + bf.z * f.z;
    const reach = Math.max(hb.front, hb.back); // 앞뒤로 겹치는 구간의 시작·끝 (두 차 길이의 절반쯤)
    const beside = z < ha.front + reach && z > -ha.back - reach;
    if (!beside) {
      if (ep && ep.on) {
        ep.on = false;
        const passed = ep.ahead > 0 && z < 0, dur = now - ep.t0;
        if (passed && ep.min <= NEAR_CFG.car.gap && (ep.z - z) / Math.max(dur, 0.01) >= NEAR_CFG.car.closing && now - ep.last > NEAR_CFG.car.again)
          propose(s, ep, NEAR_CFG.car.gap, 'car');
      }
      return;
    }
    if (!ep) s.pairs.set(other, (ep = pairState()));
    if (!ep.on) {
      ep.on = true;
      ep.ahead = ep.z = z;
      ep.t0 = now;
      ep.min = Infinity;
    }
    if (Math.abs(x) > ha.half + hb.half + 1.5 && Math.abs(cos) > 0.9) return; // 옆으로 멀면 자세히 안 잼
    place(_a, ha.hull, 0, 0, 1, 0, 0, 1);
    place(_b, hb.hull, x, z, bx * rx + by * ry + bz * rz, bx * f.x + by * f.y + bz * f.z, bf.x * rx + bf.y * ry + bf.z * rz, cos);
    const gap = Math.sqrt(Math.min(pointsToEdges(_a, _b), pointsToEdges(_b, _a)));
    if (gap < NEAR_CFG.touch) s.touch = now;
    if (gap < ep.min && a.speed > NEAR_CFG.speed) {
      ep.min = gap;
      ep.side = x < 0 ? 1 : -1; // +1 = 운전자 오른쪽
    }
  }

  /** 차 외곽에서 벽 평면(점 p, 차 쪽을 보는 법선 n)까지 가장 짧은 거리 */
  function planeGap(car, box, d, n) {
    const f = car.fwd, nl = left.x * n.x + left.y * n.y + left.z * n.z, nf = f.x * n.x + f.y * n.y + f.z * n.z;
    let min = Infinity;
    for (const [x, z] of box.hull) min = Math.min(min, x * nl + z * nf);
    return d + min;
  }
  /** side(+1 운전자 오른쪽, −1 왼쪽) 벽·레일까지 간격 */
  function wallGap(car, side) {
    const box = boxOf(car);
    if (!box) return Infinity;
    let gap = Infinity;
    const ti = car.trackInfo, lim = track.railLimit ? track.railLimit(ti) : null, r = ti.sample.right;
    const railSide = Math.sign(ti.lateral) || 1;
    if (lim != null && Math.abs(ti.lateral) < lim + 1 && -Math.sign(left.dot(r)) * side === railSide) {
      normal.copy(r).multiplyScalar(-railSide);
      gap = planeGap(car, box, lim - Math.abs(ti.lateral), normal);
    }
    org.copy(car.pos).addScaledVector(car.up, 0.6);
    dir.copy(left).multiplyScalar(-side);
    const hit = car.track.castRay(org, dir, box.half + NEAR_CFG.wall.away + 0.3);
    if (hit && hit.normal.dot(car.up) < 0.5 && hit.surface !== 'water') {
      const facing = -hit.normal.dot(dir);
      if (facing > 0.5) gap = Math.min(gap, planeGap(car, box, hit.distance * facing, hit.normal));
    }
    return gap;
  }
  function stepWall(s, w) {
    const car = s.car, now = car.simT, C = NEAR_CFG.wall;
    const gap = car.grounded && !car.flying && car.trackInfo && car.speed > NEAR_CFG.speed ? wallGap(car, w.side) : Infinity;
    if (gap < NEAR_CFG.touch) s.touch = now;
    if (!w.on) {
      if (gap > C.gap) return;
      w.on = true;
      w.t0 = now;
      w.min = gap;
      return;
    }
    w.min = Math.min(w.min, gap);
    if (gap < C.away) return;
    w.on = false;
    if (car.speed > NEAR_CFG.speed && now - w.t0 < C.hug && now - w.last > C.again) propose(s, w, C.gap, 'wall');
    else w.last = now; // 붙어 달리다 떨어진 것은 다시 세는 시간도 새로
  }

  function stepCar(s, bots, player, turn) {
    const car = s.car;
    if (car.pit && car.pit.phase !== 'road') return;
    if (car._wallAt > s.touch) s.touch = car._wallAt;
    const w = s.wait;
    if (w && (s.touch >= w.t0 || car.simT >= w.at)) {
      s.wait = null;
      w.ep.last = car.simT;
      if (s.touch < w.t0) onNear(car, w);
    }
    if (car.speed < NEAR_CFG.speed * 0.8 && !s.wait) return; // 느린 차는 볼 것이 없음
    left.crossVectors(car.up, car.fwd);
    if (player !== car) stepPair(s, player, player);
    for (const b of bots) if (b.car !== car && !b.finished) stepPair(s, b.car, b.car);
    for (const e of opponents.entries) if (e.remote) stepPair(s, e, e.view);
    // 벽 레이는 스텝마다 한쪽만 번갈아, 그것도 두 스텝에 한 번 (차마다 1초 60개)
    if (turn % 2 === 0) stepWall(s, s.wall[(turn >> 1) & 1]);
  }

  return {
    reset() {
      states.clear();
    },
    step(player, bots) {
      tick++;
      stepCar(stateOf(player), bots, player, tick);
      for (let i = 0; i < bots.length; i++) if (!bots[i].finished) stepCar(stateOf(bots[i].car), bots, player, tick + i + 1);
    },
  };
}
