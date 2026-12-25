// 코너 3박자 (2026-12-25): 브레이크 시작점 → 에이펙스 → 탈출 가속. 잘할 때마다 음이 하나씩 올라가고 작은 점이 하나씩 채워짐
//
//   차의 움직임은 전혀 바꾸지 않음: 차 상태를 읽기만 하고, 결과를 car.beatLog(최근 8개 {kind, q, t})에 적을 뿐
//     kind: 'brake' | 'apex' | 'exit' | 'full'(한 코너의 박자를 모두) | 'near'(안 닿고 스침, nearMiss.js), q: 0~1, t: 레이스 시각
//   사람·봇·온라인 모두 같은 규칙. 화면(beatView.js)·소리(beatSound.js)는 내 차만
//   에이펙스·탈출은 car.js가 잰 값(apexWatch·lastCornerInfo)과 기준(car.json kerb·corner)을 그대로 씀. 여기서 새로 재는 것은 브레이크 시작점뿐
//     단, 채석장·단풍 숲처럼 레이싱 라인이 도로 끝에서 1.4 m 넘게 떨어진 맵은 라인대로 돌아도 car.js 기준(끝에서 1.25 m)에 못 닿음
//     → 그런 에이펙스는 '라인만큼 안쪽'이면 인정 (속도 보너스는 car.js 그대로라 물리는 같음)
//
//   브레이크 시작점: 이 차의 속도 계획(최대 브레이크로 코너를 도는 곡선)과 지금 속도가 만나는 곳까지 남은 시간 = 여유
//     여유가 크면 이르고, 0이면 더는 못 미룸. 라인이 빨갛게 켜지는 순간은 보통 여유 −0.1~0.35초라 '빨강을 보고 0.3초 뒤 밟기'까지 인정 (.debug/agents/beat.md 실측)
//     굽은 길을 빠르게 달리면 핸들 때문에 여유 1초쯤에서도 빨개짐 → 내 차는 방금 빨강을 보고 밟았으면 일러도 인정 (lineRed)
//     속도가 실제로 줄어야 인정 → 톡 건드린 것은 셈에서 뺌. 벌점은 없음, 이르거나 늦으면 그냥 소리가 안 남
//   &beat=0 = 만들지 않음 (car.beatLog도 없음)
import { smartProfile } from './brakeNeed.js';
import { createNearMiss } from './nearMiss.js';

const BRAKE = 1, APEX = 2, EXIT = 4;
export const BEAT_CFG = {
  // 여유(초) → 솜씨: [너무 이름, 완벽 시작, 완벽 끝, 너무 늦음]
  window: [0.6, 0.35, -0.2, -0.5],
  red: { ago: 0.5, q: 0.7 }, // 라인이 빨갰던 지 이만큼(초) 안에 밟으면 조금 일러도 이 q
  other: 1.6, // 여유가 이보다 크면 이 코너 때문에 밟은 브레이크가 아님
  edgeQ: 0.45, // 인정 범위 가장자리의 q
  press: 0.2, release: 0.08, // 브레이크를 밟았다/뗐다고 보는 페달 깊이
  realDrop: 2, // 이만큼(m/s) 줄어야 진짜 브레이크
  apexQ: 0.75, // 완벽하지 않은 에이펙스
  apexSlack: 1, // 라인이 연석까지 안 붙는 맵: 라인보다 이만큼(m) 덜 붙어도 인정
  stale: 25, // 이 시간(초) 전에 모은 박자는 다른 바퀴 것
  maxLevel: 3, // 연속으로 다 맞히면 음이 이만큼까지 올라감 (0부터 = 4단계)
};

export function pushBeat(car, kind, q, t) {
  const log = car.beatLog;
  if (log.length >= 8) log.shift();
  log.push({ kind, q: Math.round(q * 100) / 100, t });
}

/** 이 차의 코너 계획: 지점마다 다음에 줄여야 할 코너, 코너마다 브레이크 곡선 */
function cornerPlan(car, track) {
  const ci = car.cornerInfo;
  const smart = ci && smartProfile(car, track);
  if (!smart || !ci.corners.length) return null;
  const { N, ds, corners } = ci, v = car._lineProfile.speed;
  const next = new Int16Array(N);
  const byMin = corners.slice().sort((a, b) => a.minI - b.minI);
  let n = 0;
  for (let i = 0; i < N; i++) {
    while (n < byMin.length && byMin[n].minI < i) n++;
    next[i] = byMin[n % byMin.length].k;
  }
  const steps = Math.max(2, Math.round(20 / ds));
  const plans = corners.map((c) => {
    // 가장 느린 곳에서 거슬러 올라가 가장 빠른 곳 = 브레이크 곡선의 꼭대기. 4 m/s 넘게 다시 느려지면 앞 코너
    let peak = c.minI, i = c.minI;
    for (let n = 0; n < N && v[i] > v[peak] - 4; n++) {
      if (v[i] > v[peak] + 0.3) peak = i; // 평평한 직선에서는 코너에 가까운 쪽
      i = (i + N - 1) % N;
    }
    const a = v[peak], b = v[(peak + steps) % N];
    return { brake: smart.needs.get(c.k).kind === 'brake', peak, top: a, decel: Math.max(4, (a * a - b * b) / (2 * steps * ds)) };
  });
  return { ci, N, ds, v, next, plans };
}

/** 지금 속도로 달려 브레이크 곡선에 닿을 때까지 남은 시간 (초). 이미 넘었으면 음수 */
function brakeMargin(P, c, plan, index, speed) {
  const { N, ds, v } = P;
  let i = plan.peak;
  for (let k = 0; k < N && i !== c.minI && v[i] > speed; k++) i = (i + 1) % N;
  let ahead = (i - index + N) % N;
  if (ahead > N / 2) ahead -= N;
  // 계획 최고 속도보다 빠르면(내리막·슬립스트림) 그만큼 더 일찍 줄여야 함
  const over = Math.max(0, speed * speed - plan.top * plan.top) / (2 * plan.decel);
  return (ahead * ds - over) / speed;
}

export function brakeQuality(margin) {
  const [early, from, to, late] = BEAT_CFG.window;
  if (margin > early || margin < late) return 0;
  const off = margin > from ? (margin - from) / (early - from) : margin < to ? (to - margin) / (to - late) : 0;
  return 1 - off * (1 - BEAT_CFG.edgeQ);
}

/**
 * @param o { car 내 차, track, raceSys, opponents, view 화면·소리 (beatView.js), lineRed() 내 레이싱 라인이 지금 빨간가 }
 */
export function createCornerBeat({ car, track, raceSys, opponents, view, lineRed }) {
  if (!track.racingLine) return null;
  const states = new Map(); // 차 → 판정 상태
  const near = createNearMiss({ track, opponents, onNear });
  let clock = -1, redAt = -99, trace = null;

  function stateOf(c) {
    let s = states.get(c);
    if (!s) {
      const plan = cornerPlan(c, track), n = plan ? plan.ci.corners.length : 0;
      s = { car: c, plan, bits: new Uint8Array(n), sum: new Float32Array(n), at: new Float32Array(n), decided: new Float32Array(n), watch: null, exit: null, foot: false, from: 0, margin: 0, red: false, k: -1, level: 0 };
      states.set(c, s);
      clear(s);
    }
    return s;
  }
  function clear(s) {
    s.car.beatLog = [];
    s.watch = null;
    s.exit = s.car.lastCornerInfo;
    s.bits.fill(0);
    s.decided.fill(-99);
    s.foot = false;
    s.level = 0;
  }
  const cars = () => [car, ...raceSys.bots.map((b) => b.car)];
  for (const c of cars()) stateOf(c); // 불러오는 동안 코너 계획까지 (레이스 중에 몰리지 않게)

  function onNear(c, info) {
    pushBeat(c, 'near', info.q, clock);
    trace?.(c, 'near', info);
    if (c === car) view.near(info);
  }
  function add(s, k, bit, kind, q) {
    if (clock - s.at[k] > BEAT_CFG.stale) s.bits[k] = 0;
    if (s.bits[k] === 0) s.sum[k] = 0;
    s.at[k] = clock;
    if (s.bits[k] & bit) return;
    s.bits[k] |= bit;
    s.sum[k] += q;
    pushBeat(s.car, kind, q, clock);
    trace?.(s.car, kind, { k, q });
    if (s.car === car) view.beat(corner(s, k), kind, q, s.level);
  }
  /** 화면용: 이 코너의 박자 수와 지금까지 채운 것 */
  const corner = (s, k) => ({ num: s.plan.ci.corners[k].num, brake: s.plan.plans[k].brake, bits: s.bits[k] });

  function stepBrake(s) {
    const { car: c, plan: P } = s;
    if (!s.foot) {
      if (c.brk < BEAT_CFG.press) return;
      s.foot = true;
      s.k = -1;
      const index = c.trackInfo.index % P.N, k = P.next[index];
      if (!P.plans[k].brake || clock - s.decided[k] < 8 || c.speed < 12 || !c.grounded || c.flying || c.mode === 'boat') return;
      s.from = c.speed;
      s.margin = brakeMargin(P, P.ci.corners[k], P.plans[k], index, c.speed);
      s.red = c === car && clock - redAt < BEAT_CFG.red.ago;
      if (s.margin < BEAT_CFG.other) s.k = k;
      return;
    }
    if (c.brk < BEAT_CFG.release) s.foot = false;
    if (s.k < 0 || s.from - c.speed < BEAT_CFG.realDrop) return;
    const k = s.k, q = s.margin > BEAT_CFG.window[0] && s.red ? BEAT_CFG.red.q : brakeQuality(s.margin);
    s.k = -1;
    s.decided[k] = clock; // 한 코너에 한 번: 일찍 밟고 다시 밟아 맞히는 것은 안 셈
    trace?.(c, 'press', { k, margin: s.margin, q });
    if (q > 0) add(s, k, BRAKE, 'brake', q);
  }
  function judgeApex(s, w) {
    const c = s.car, line = track.racingLine, ap = line.apexes[w.n], K = c.cfg.kerb;
    const half = track.halfWidthAt ? track.halfWidthAt(ap.i) : track.width / 2;
    const need = Math.min(half - K.apexReach, line.offset[ap.i] * ap.side - BEAT_CFG.apexSlack);
    const pace = w.speed / c.lineSpeed(ap.i), at = s.plan.ci.apexCorner.get(w.n);
    if (w.skip || !at || w.best < need || pace < K.apexSpeedRatio) return;
    add(s, at.k, APEX, 'apex', pace >= 0.97 ? 1 : BEAT_CFG.apexQ);
  }
  function stepExit(s) {
    const info = s.car.lastCornerInfo;
    if (info === s.exit) return;
    s.exit = info;
    if (!info) return;
    const k = info.k, tol = s.car.cfg.corner.exitTol;
    if (info.goodExit) add(s, k, EXIT, 'exit', 1 - 0.4 * Math.min(1, info.latErr / tol) - 0.4 * (1 - Math.min(1, info.thrAvg)));
    const need = s.plan.plans[k].brake ? BRAKE | APEX | EXIT : APEX | EXIT;
    const full = clock - s.at[k] < BEAT_CFG.stale && (s.bits[k] & need) === need;
    if (full) {
      pushBeat(s.car, 'full', s.sum[k] / (need & BRAKE ? 3 : 2), clock);
      if (s.car === car) view.full(corner(s, k), s.level);
      s.level = Math.min(BEAT_CFG.maxLevel, s.level + 1);
    } else s.level = 0;
    trace?.(s.car, 'corner', { k, full, bits: s.bits[k], need });
    s.bits[k] = 0;
  }
  function stepCar(s) {
    const c = s.car;
    if (!s.plan || !c.trackInfo) return;
    stepBrake(s);
    if (c.apexWatch !== s.watch) {
      if (s.watch) judgeApex(s, s.watch); // 에이펙스 구간을 막 벗어남
      s.watch = c.apexWatch;
    }
    stepExit(s);
  }

  return {
    near,
    /** 물리 한 스텝 뒤 (main.js stepWorld 끝) */
    step(phase, time) {
      if (phase === 'finished') return view.hide();
      if (phase === 'countdown' || time < clock) {
        if (clock < 0) return;
        clock = redAt = -1;
        for (const s of states.values()) clear(s);
        near.reset();
        view.hide();
        return;
      }
      clock = time;
      if (lineRed()) redAt = time;
      stepCar(stateOf(car));
      for (const b of raceSys.bots) if (!b.finished) stepCar(stateOf(b.car));
      near.step(car, raceSys.bots);
      view.tick(car.simT);
    },
    /** 코너 탈출 글자(연계·내 최고와 차이). 이 화면에서 보여 줬으면 true → 예전 글자는 안 띄움 */
    exitText: (info, delta) => view.exit(info, delta),
    /** 예전 에이펙스 글자 대신 이 화면이 맡고 있나 */
    get shown() {
      return view.shown;
    },
    view,
    /** 시험용: 다음 브레이크 코너와 지금 여유(초). 브레이크 코너가 아니면 null */
    marginOf(c) {
      const P = stateOf(c).plan, index = c.trackInfo.index % P.N, k = P.next[index];
      return P.plans[k].brake ? { k, margin: brakeMargin(P, P.ci.corners[k], P.plans[k], index, Math.max(1, c.speed)) } : null;
    },
    /** 시험용: 판정마다 fn(차, 종류, 값) */
    set trace(fn) {
      trace = fn;
    },
  };
}
