import { t } from './i18n.js';
// 드라이빙 아카데미 레슨 진행 코드 (2026-11-12): 레슨마다 연습 자리 · 시범 주행 계획 · 따라 하기 판정 · 성적표 줄
//   글자·목록은 academyStore.js, 화면·진행은 academy.js, 시범 주행·코치 화면은 tutorialDemo.js를 같이 씀
//   연습 자리는 레이싱 라인·코너 분석(car.cornerInfo)에서 자동으로 고름 (t 값을 적어 두지 않음 → 코스가 바뀌어도 따라감)
//
//   레슨 하나 = {
//     intro(ctx) → 설명 카드 HTML (그림은 academy.js가 academyArt로 위에 붙임)
//     plan(ctx) → P (tutorialDemo cornerPlan + 레슨별 순간·글자·조작)  · 없으면 null = 이 맵에서 못 함
//     place(ctx, P) → 연습 자리로 차(와 필요하면 앞차)를 옮김
//     task(ctx, P) / goals / cue(P, 순간) → 따라 하기 중 왼쪽 판 글자 · 깜빡일 키
//     judge(ctx, P) → { step(dt, seen) → 'end' | null, prog() → [bool], result() → { rows, respawn } }
//     demo: 시범 주행이 되나 }
import { cornerPlan, createDrill, lineDriver } from './tutorialDemo.js';
import { createBotDriver, BOT_LEVELS } from './bots.js';
import { needOf } from './brakeNeed.js';
import { keybinds } from './keybinds.js';

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const kmh = (v) => Math.round(Math.abs(v) * 3.6);
const t1 = (x) => Math.abs(x).toFixed(1);

// ------------------------------------------------------------------ 연습 자리 고르기
export function pickSpots(ctx) {
  const { car, track, line, N, W, M, fwd } = ctx;
  if (!line) return {};
  // 코너 분석의 브레이크 시작점은 앞 코너와 붙어 있으면 너무 늦게 잡힐 때가 있음 (그랑프리 T1: 234 → 142 km/h인데 drop 2)
  //   → 속도 계획에서 에이펙스 앞 가장 빠른 곳(감속이 시작되는 곳)을 다시 찾아 brakeI·vBrake·drop을 고친 사본을 씀
  const prof = car._lineProfile || (car.lineSpeed(0), car._lineProfile);
  const fixBrake = (c) => {
    // 뒤로 걸어가며 가장 빠른 곳을 기억, 그보다 3 m/s 넘게 느려지면(앞 코너) 멈춤 (작은 울퉁불퉁은 넘어감)
    let i = W(c.minI != null ? c.minI : c.apexI), best = i, n = 0;
    while (n < M(600)) {
      const j = W(i - 1);
      if (prof.speed[j] > prof.speed[best]) best = j;
      else if (prof.speed[j] < prof.speed[best] - 3) break;
      i = j;
      n++;
    }
    const vB = prof.speed[best];
    return vB - c.vMin > c.drop + 1 ? { ...c, brakeI: best, vBrake: vB, drop: vB - c.vMin, brakeLen: W(c.apexI - best) * ctx.ds, fixed: true } : c;
  };
  const corners = (car.cornerInfo || { corners: [] }).corners.map(fixBrake);
  ctx.corners = corners;
  const inSpace = (i) => !!(track.dimension && track.dimension.inSpaceT && track.dimension.inSpaceT(i / N));
  const nearRunway = (i) => {
    if (!track.runway) return false;
    const p = track.sampleAt(i / N).pos, r = track.runway.start.pos;
    return Math.hypot(p.x - r.x, p.z - r.z) < 150;
  };
  const water = (i) => !!(track.isWaterT && track.isWaterT(i / N));
  const ground = (c) => !inSpace(c.apexI) && !inSpace(c.brakeI) && !nearRunway(c.apexI) && !water(c.apexI) && !water(c.brakeI);
  const clearAt = (i) => {
    const p = track.sampleAt(W(i) / N).pos;
    for (let j = 0; j < N; j += 3) {
      if (Math.abs(W(j - i)) < M(150) || Math.abs(W(i - j)) < M(150)) continue;
      const q = track.sampleAt(j / N).pos;
      if (Math.hypot(q.x - p.x, q.z - p.z) < 30) return false;
    }
    return true;
  };
  const before = (c) => runUp(ctx, c);
  // 탈출 뒤 160 m 안에 우주 포털이 있으면 안 됨 (그랑프리 T5 뒤 포털 기둥에 박힘)
  const ok = (c) => ground(c) && !inSpace(W(c.exitI + M(160))) && !inSpace(W(c.brakeI - M(before(c)))) && !nearRunway(W(c.brakeI - M(before(c)))) && [c.brakeI - M(before(c)), c.brakeI, c.apexI, c.exitI].every(clearAt);
  const good = corners.filter(ok);
  const used = new Set();
  const take = (c) => (c && used.add(c), c || null);
  const lone = (c) => !c.linkedPrev || c.gapPrev > 150; // 앞 코너와 떨어진 코너 (처음 배우기 좋음)
  const hwAt = (i) => (track.halfWidthAt ? track.halfWidthAt(i) : track.width / 2);
  const onKerb = (c) => line.offset[c.apexI] * c.side >= hwAt(c.apexI) - 0.3; // 레이싱 라인이 에이펙스에서 안쪽 끝(연석)까지 감
  // 이 차로 브레이크가 정말 필요한가 (brakeNeed.js, 사용자 요청 2026-11-13 "잘 꺾이는 차인데 브레이크 안 밟는 게 빠른 곳에서 브레이크를 시킴")
  //   kindOf: 'brake' | 'lift' | 'flat', gainOf: 브레이크로 아끼는 시간(초)
  const needC = (c) => {
    try {
      return needOf(car, track, c);
    } catch {
      return null;
    }
  };
  const kindOf = (c) => (needC(c) || { kind: 'brake' }).kind;
  const gainOf = (c) => (needC(c) || { gain: 1 }).gain;
  const sureBrake = (c) => kindOf(c) === 'brake' && gainOf(c) >= 0.25; // 브레이크 연습 = 확실히 브레이크가 이득인 코너만
  const bigAll = good.filter((c) => c.drop > 8).sort((a, b) => (lone(b) ? 1 : 0) - (lone(a) ? 1 : 0) || b.drop - a.drop);
  const bigBrakes = bigAll.filter(sureBrake).length ? bigAll.filter(sureBrake) : bigAll;
  const S = {};
  S.brake = take(bigBrakes[0] || good.slice().sort((a, b) => gainOf(b) - gainOf(a))[0]);
  S.trail = take(bigBrakes.find((c) => !used.has(c) && lone(c)) || bigBrakes.find((c) => !used.has(c)) || S.brake);
  // 리프트오프: 브레이크가 거의 필요 없는(속도를 조금만 줄이는) 빠른 코너, 앞 코너와 떨어진 곳 우선
  //   (200 km/h 아래만 골라 보니 T23 138 km/h = W만 떼서는 못 줄이는 코너가 걸려 더 나빴음 → 줄이는 양 4 m/s에 가까운 것 그대로)
  S.lift = take(
    good
      .filter((c) => !used.has(c) && c.drop > 1.2 && c.drop <= 9 && c.vMin > 28 && c.apexes.length <= 2)
      // + 이 차로 '가속 떼기'면 충분한 코너 먼저 (브레이크가 확실히 이득인 코너는 뒤로)
      .sort((a, b) => (kindOf(a) === 'lift' ? 0 : kindOf(a) === 'flat' ? 1 : 2) - (kindOf(b) === 'lift' ? 0 : kindOf(b) === 'flat' ? 1 : 2) || (a.linkedPrev && a.gapPrev < 150 ? 1 : 0) - (b.linkedPrev && b.gapPrev < 150 ? 1 : 0) || Math.abs(a.drop - 4) - Math.abs(b.drop - 4))[0] || null,
  );
  // 늦게 꺾고 빨리 가속: 탈출 뒤 긴 직선이 오는 코너 (직선이 길수록, 느린 코너일수록)
  const nextRun = (c) => {
    const n = corners[(c.k + 1) % corners.length];
    return fwd(c.exitI, n.drop > 1.5 ? n.brakeI : n.startI);
  };
  S.late = take(
    good
      .filter((c) => !used.has(c) && c.drop > 3 && !inSpace(W(c.exitI + M(240))))
      .map((c) => ({ c, s: nextRun(c) * (c.vMin < 42 ? 1.25 : 1) * (lone(c) ? 1 : 0.55) * (onKerb(c) ? 1 : 0.7) * (c.apexes.length === 1 ? 1 : 0.8) * (kindOf(c) === 'brake' ? 1 : 0.4) }))
      .sort((a, b) => b.s - a.s)[0]?.c || null,
  );
  if (S.late) S.late.runAfter = nextRun(S.late);
  // 연속 코너: 앞 코너와 이어진 코너 쌍 (둘 다 땅 위, 브레이크가 조금이라도 있는 곳 우선)
  {
    const pairs = [];
    for (const c of corners) {
      const p = corners[(c.k - 1 + corners.length) % corners.length];
      if (!c.linkedPrev || p === c || !ground(c) || !ground(p)) continue;
      if (![p.apexI, c.apexI, c.exitI, p.brakeI].every(clearAt)) continue;
      if (inSpace(W(p.brakeI - M(before(p)))) || nearRunway(W(p.brakeI - M(before(p))))) continue;
      pairs.push([p, c]);
    }
    const score = ([p, c]) => (p.drop > 1.5 ? 2 : 0) + (c.drop > 1.5 ? 2 : 0) + (p.side !== c.side ? 2 : 0) + (c.vMin < 47 ? 1 : 0) - (used.has(p) || used.has(c) ? 3 : 0) - (c.gapPrev > 150 ? 1 : 0);
    S.chain = pairs.sort((a, b) => score(b) - score(a))[0] || null;
  }
  // 연석: 중간 속도 코너 (그랑프리는 코너 연석이 넓음)
  S.kerb = take(
    good
      .filter((c) => !used.has(c) && !(S.chain && S.chain.includes(c)) && c.vMin > 22 && c.vMin < 52 && onKerb(c))
      .sort((a, b) => (a.apexes.length === 1 ? 0 : 1) - (b.apexes.length === 1 ? 0 : 1) || (lone(a) ? 0 : 1) - (lone(b) ? 0 : 1) || Math.abs(a.vMin - 40) - Math.abs(b.vMin - 40))[0] ||
      good.find((c) => !used.has(c)) || null,
  );
  // 슬립스트림: 땅 위에서 가장 긴 직선 (그다음 긴 직선은 DRS 없는 맵에서 대신)
  S.straight = (() => {
    if (!line.curvature) return null;
    let best = null, run = 0, start = 0;
    for (let j = 0; j < N * 2; j++) {
      const i = j % N;
      const flat = Math.abs(line.curvature[i]) < 1 / 700 && !inSpace(i) && !nearRunway(i) && !water(i);
      if (flat) {
        if (!run) start = i;
        run++;
        if (!best || run > best.len) best = { i0: start, len: run };
      } else run = 0;
      if (run > N / 3) break;
    }
    return best && best.len * ctx.ds > 250 ? { i0: best.i0, i1: W(best.i0 + best.len), m: best.len * ctx.ds } : null;
  })();
  // 물 구간 (바닷가): 가장 긴 것
  S.water = (track.waterRanges || []).slice().sort((a, b) => b.length - a.length)[0] || null;
  return S;
}

/** 연습 시작점: 브레이크 지점 몇 m 앞 (앞 코너 탈출이 가까우면 그 탈출 바로 뒤부터) */
function runUp(ctx, c) {
  const corners = ctx.corners || ctx.car.cornerInfo.corners;
  const p = corners[(c.k - 1 + corners.length) % corners.length];
  const gap = p === c ? 330 : ctx.fwd(p.exitI, c.brakeI);
  // 시작 자리: 110~330 m 앞 중 '곧은 곳' (차는 도로 방향으로 놓이므로 도로도 곧고, 라인도 곧고, 라인이 도로를 비스듬히 가로지르지 않는 곳)
  //   예전엔 앞 코너가 멀면 그냥 탈출 뒤에서 시작 → S자 한가운데에 놓여 시작하자마자 핸들을 끝까지 꺾고도 라인을 놓치는 일이 있었음
  const curv = ctx.line.curvature, off = ctx.line.offset, W = ctx.W, M = ctx.M, S = ctx.track.samples, N = ctx.N;
  const roadK = (i) => {
    if (!S || S.length < N) return 0;
    const a = S[W(i - 2)].pos, b = S[W(i)].pos, d = S[W(i + 2)].pos;
    const h1 = Math.atan2(b.z - a.z, b.x - a.x), h2 = Math.atan2(d.z - b.z, d.x - b.x);
    const dh = Math.atan2(Math.sin(h2 - h1), Math.cos(h2 - h1));
    return Math.abs(dh) / Math.max(0.5, Math.hypot(d.x - a.x, d.z - a.z) / 2);
  };
  const lo = 110, hi = Math.max(110, Math.min(330, gap - 10 >= 110 ? gap - 10 : 330));
  let best = clamp(gap - 10, 110, 330), bestCost = Infinity;
  for (let d = lo; d <= hi; d += 10) {
    let k = 0, sl = 0;
    for (let e = -20; e <= 20; e += 5) {
      const i = W(c.brakeI - M(d) + M(e));
      k = Math.max(k, Math.abs(curv[i]), roadK(i));
      sl = Math.max(sl, Math.abs(off[W(i + 1)] - off[W(i - 1)]) / (2 * ctx.ds));
    }
    const cost = k * 1000 + sl * 60 + Math.abs(d - 220) / 400;
    if (cost < bestCost) (bestCost = cost), (best = d);
  }
  return best;
}

// ------------------------------------------------------------------ 공통: 코너 판정 기록
/** createDrill(4줄: 바깥·브레이크·에이펙스·탈출) + 레슨별로 더 재는 값 X */
function cornerRec(ctx, P) {
  const { game, car } = ctx;
  const drill = createDrill(game, P);
  const prof = car._lineProfile || (car.lineSpeed(0), car._lineProfile);
  const X = { brakeT: 0, brakePeak: 0, trailT: 0, hardTurnT: 0, lastBrkD: null, liftT: 0, liftRun: 0, liftMax: 0, brkMax: 0, brkInLift: 0, steerSum: 0, steerN: 0, kerbIn: 0, kerbOut: 0, offT: 0, vEnd: null, vPlan: null, corners: {}, apex2: null, outLat2: null, minV2: Infinity };
  return {
    drill,
    X,
    step(dt, seen) {
      const r = drill.step(dt, seen);
      if (!car.trackInfo) return r;
      const idx = car.trackInfo.index % P.N;
      const m = P.dist(idx), v = Math.abs(car.speed), brk = car.brk, thr = car.thr;
      if (brk > 0.05) {
        X.brakeT += dt;
        if (X.firstBrakeM == null) X.firstBrakeM = m;
      }
      X.brakePeak = Math.max(X.brakePeak, brk);
      const lat = car.trackInfo.lateral * P.side; // + = 안쪽
      const st = (car.steerIn || 0) * P.side; // + = 안쪽으로 꺾음
      // S 톡톡의 누름·뗌 사이도 이어서 합산 (연속으로 밟을 필요 없음).
      if (m > P.dB - 40 && m < P.dA + 3 && brk > 0.04 && brk < 0.8 && st > 0.16) X.trailT += dt;
      if (m > P.dB - 40 && m < P.dA && brk >= 0.8 && st > 0.16) X.hardTurnT += dt;
      if (m > P.dB - 200 && m < P.dX && brk > 0.05) X.lastBrkD = m;
      if (m > P.dB - 200 && m < P.dA) X.brkMax = Math.max(X.brkMax, brk);
      if (brk > 0.6 && m > P.dB - 200 && m < P.dB + 0.35 * (P.dA - P.dB)) (X.steerSum += Math.abs(car.steerIn || 0)), X.steerN++; // 브레이크 앞부분(직선)에서만: 라인 자체가 꺾이기 시작하는 뒷부분은 빼고
      if (m > P.dB - 130 && m < P.dA + 5 && thr < 0.35 && brk < 0.2 && v > 12) (X.liftRun += dt), (X.liftT += dt);
      else (X.liftMax = Math.max(X.liftMax, X.liftRun)), (X.liftRun = 0);
      if (m > P.dB - 130 && m < P.dX && brk > 0.25) X.brkInLift += dt;
      if (Math.abs(m - P.dA) < 25 && (car.kerbK || 0) > 0.12 && lat > 0) X.kerbIn += dt;
      if (m > P.dA + 5 && m < P.dX + 45 && (car.kerbK || 0) > 0.12 && lat < 0) X.kerbOut += dt;
      if (m > P.dB - 20 && m < P.end && (car.offK || 0) > 0.6) X.offT += dt;
      if (P.vCheckD != null && X.vEnd == null && m >= P.vCheckD) (X.vEnd = v), (X.vPlan = prof.speed[idx]);
      // 두 번째 코너 (연속 코너 레슨)
      if (P.c2) {
        if (X.outLat2 == null && m >= P.d2Pre) X.outLat2 = car.trackInfo.lateral * P.c2.side;
        if (m > P.d2B && m < P.d2X) X.minV2 = Math.min(X.minV2, v);
      }
      for (const e of seen) {
        if (e === 'corner' && car.lastCornerInfo) X.corners[car.lastCornerInfo.k] = { ...car.lastCornerInfo };
        if (P.c2 && (e === 'apex' || e === 'apexPerfect') && m > P.d2B - 10 && m < P.d2X + 20 && !X.apex2) X.apex2 = e;
      }
      X.liftMax = Math.max(X.liftMax, X.liftRun);
      return r;
    },
    rows() {
      const res = drill.result();
      const by = Object.fromEntries(res.rows.map((r) => [r.id, r]));
      // 공통 판정이 놓치는 제동 구간 밖의 브레이크도 성적표에 설명.
      if ((!P.brakeKind || P.brakeKind === 'brake') && drill.R.brakeD == null && X.brakeT > 0.1) {
        by.brake = row('brake', 'bad', t("break_point"), X.firstBrakeM >= P.dB ? t("i_missed_the_braking_in_front") : t("i_hit_the_brakes_before_entering"));
      }
      return { res, by };
    },
  };
}
/** 코너 탈출이 왜 좋지 않았는지 */
function exitWhy(ctx, c) {
  const k = ctx.car.cfg.corner || {};
  if (!c) return t("i_couldn_t_get_past_the");
  if (c.noBrake === false) return t("i_hit_the_brakes_behind_the");
  if (c.thrAvg != null && c.thrAvg < (k.exitThrottle ?? 0.75)) return t("after_passing_apex_do_not_let", { v0: ctx.kbd('throttle') });
  if (c.latErr != null && c.latErr > (k.exitTol ?? 2.5)) return t("extremely_wide_from_the_escape_to");
  if (c.ratio != null && c.ratio < (k.exitSpeedRatio ?? 0.8)) return t("it_s_so_slow_release_the");
  return t("i_touched_the_grass");
}
const row = (id, ok, title, text) => ({ id, ok, title, text });

/** 계획 속도(0.25초 앞)보다 빠를 때만 브레이크를 꾹 (튜토리얼 시범은 '브레이크' 순간 내내 0.9로 밟아서
 *  감속 구간이 긴 코너(그랑프리 T15 등)에서 너무 일찍 너무 느려졌음) */
const planBrake = (P) => (c, cur, car) => {
  if (!cur || cur.id !== 'brake' || !car.trackInfo) return;
  if (P.brakeKind && P.brakeKind !== 'brake') return; // 브레이크가 필요 없는 코너: 운전사가 `${keybinds.label('throttle')} 떼기` 계획대로 (brakeNeed.js)
  const vt = car.lineSpeed((car.trackInfo.index + Math.round((Math.abs(car.speed) * 0.25) / P.ds)) % P.N);
  if (car.speed > vt + 0.4) (c.throttle = 0), (c.brake = Math.max(c.brake, 0.85));
};
/** 코너 레슨 기본 계획 (cornerPlan + 계획 속도 브레이크) */
function basePlan(ctx, c, before) {
  const P = cornerPlan(ctx.game, c, before);
  P.demoCtl = planBrake(P);
  // 시범 운전: 고속에서 조금 더 멀리 보고 꺾어요 (기본 0.12는 200 km/h 넘는 S자에서 좌우로 흔들려 잔디로 나갔음)
  if (!P.driver) P.driver = () => lineDriver(ctx.game, { look: DEMO_LOOK });
  return P;
}
let DEMO_LOOK = 0.2;
export function _setDemoLook(v) {
  DEMO_LOOK = v;
}

// ------------------------------------------------------------------ 순간 띠 · 글자 만들기
/** 띠의 '브레이크' 칸 이름: 이 차로 브레이크가 필요 없는 코너면 '가속 떼기' / '그대로' */
const bName = (P) => (!P.brakeKind || P.brakeKind === 'brake' ? t("brake") : P.brakeKind === 'lift' ? t("remove", { v0: keybinds.label('throttle') }) : t("like_that"));
function stripOf(list) {
  return { ids: list.map((x) => x[0]), names: Object.fromEntries(list), alias: { approach: list[0][0] } };
}

// ------------------------------------------------------------------ 레슨들
const DRV_TXT = {
  rwd: () => `${t("this_car")} <b>${t("rear_wheel_driven")}</b>${t("if_you_take_off_the_the", { v0: keybinds.label('throttle') })}`,
  fwd: () => `${t("this_car")} <b>${t("front_wheel_drive")}</b>${t("if_you_step_hard_on_the", { v0: keybinds.label('throttle') })}`,
  awd: () => `${t("this_car")} <b>${t("four_wheel_drive")}</b>${t("it_s_kind_of_calm_when")}`,
};
const drvTxt = (ctx) => (DRV_TXT[ctx.car.cfg.drivetrain || 'rwd'] || DRV_TXT.rwd)();

export const RUN = {};

// 1) 브레이크 포인트 ---------------------------------------------------------
RUN.brake = {
  demo: true,
  spot: (ctx) => ctx.spots.brake,
  intro: (ctx, c) => `
    <p>${t("before_the_corner")} <b>${t("straight_end")}</b>${t("in_2")} <b>${t("hard_at_once")}</b> ${t("step_on_and_slow_down_before")}</p>
    ${steps([['①', t("in_a_straight_line_to_the", { v0: ctx.kbd('throttle') })], ['②', `${t("the_line")} <b style="color:#ff6b5e">${t("if_it_turns_red")}</b> ${t("hold_on_to", { v0: ctx.kbd('brake') })}`], ['③', `${t("the_handle")} <b>${t("straight_up")}</b> ${t("breaking_down_jungle")}`], ['④', t("reduce_only_corner_speed")]])}
    ${why(`${t("when_you_hit_the_brakes_you")} <b>${t("front_wheel")}</b>${t("because_it_is_focused_the_front")} <b>${t("straight_straight")}</b> ${t("when_starting_to_shorten_and_break")}`)}
    <p class="tut-tip">${t("if_you_have_a_habit_of")} <b>${t("later_harder_shorter")}</b> ${t("take_a_look_short_and_slender")} <b>150 · 100 · 50</b> ${t("help_with_signs_too")}</p>`,
  plan: (ctx, c) => {
    const P = basePlan(ctx, c, runUp(ctx, c));
    P.badge = t("demonstration_break_point", { v0: ctx.cname(c) });
    return P;
  },
  task: (ctx, P) => `${t("when_the_line_turns_red", { v0: ctx.cname(P.c), v1: ctx.K('brake') })} <b>${t("straight_straight")}</b> ${t("only_up_to_corner_speed")}`,
  goals: [t("break_point"), t("hard_at_once"), t("corner_speed"), t("escape_acceleration")],
  judge(ctx, P) {
    const R = cornerRec(ctx, P);
    return {
      step: R.step,
      prog: () => [R.drill.R.brakeD != null, R.X.brkMax > 0.8, R.drill.R.minV < Infinity && Math.abs(R.drill.R.minV / P.vMin - 1) < 0.1, !!R.X.corners[P.c.k]],
      result() {
        const { res, by } = R.rows();
        const X = R.X, D = R.drill.R;
        const rows = [by.brake];
        // (핸들 곧게는 판정 안 함: 코너에 따라 레이싱 라인이 브레이크 중에 이미 꺾이기 시작해서 자동 운전도 꺾으며 밟음)
        if (D.brakeD == null) rows.push(row('hard', 'bad', t("hard_at_once"), X.brakeT > 0.1 ? t("the_brakes_were_stepped_on_but", { v0: Math.round(X.brakePeak * 100) }) : t("i_didn_t_hit_the_brake")));
        else if (X.brkMax === 0 && !Number.isFinite(D.minV)) rows.push(row('hard', 'bad', t("hard_at_once"), t("i_couldn_t_go_to_the")));
        else if (X.brkMax < 0.55) rows.push(row('hard', 'bad', t("hard_at_once"), t("i_stepped_on_it_too_gently", { v0: Math.round(X.brkMax * 100) })));
        else if (X.brkMax < 0.8) rows.push(row('hard', 'meh', t("hard_at_once"), t("it_s_a_little_weak_at", { v0: Math.round(X.brkMax * 100) })));
        else rows.push(row('hard', 'ok', t("hard_at_once"), t("okay_i_stepped_on_it_with", { v0: Math.round(X.brkMax * 100) })));
        const ratio = D.minV < Infinity ? D.minV / P.vMin : 0;
        if (!ratio) rows.push(row('speed', 'bad', t("corner_speed"), t("i_couldn_t_get_to_the")));
        else if (D.offT > 0.4 || res.respawn) rows.push(row('speed', 'bad', t("corner_speed"), t("i_went_out_of_the_road", { v0: kmh(D.minV) })));
        else if (ratio < 0.78) rows.push(row('speed', 'bad', t("corner_speed"), t("reduced_too_much_km_h_targeted", { v0: kmh(D.minV), v1: kmh(P.vMin) })));
        else if (ratio < 0.9) rows.push(row('speed', 'meh', t("corner_speed"), t("reduced_a_bit_km_h_target", { v0: kmh(D.minV), v1: kmh(P.vMin) })));
        else if (ratio > 1.15) rows.push(row('speed', 'bad', t("corner_speed"), t("it_s_still_fast_km_h", { v0: kmh(D.minV), v1: kmh(P.vMin) })));
        else rows.push(row('speed', 'ok', t("corner_speed"), t("perfect_fit_km_h_targeted_about", { v0: kmh(D.minV), v1: kmh(P.vMin) })));
        rows.push(by.gas);
        return { rows, respawn: res.respawn };
      },
    };
  },
};

// 2) 트레일 브레이킹 -------------------------------------------------------
RUN.trail = {
  demo: true,
  spot: (ctx) => ctx.spots.trail,
  intro: (ctx, c) => `
    <p>${t("the_speed_is")} <b>${t("almost_everything_in_a_straight_line")}</b> ${t("reduce_and_turn_the_brake_key")} <b>${t("tok_tok_short_many_times")}</b> ${t("press_and_release_before_apex_this")}</p>
    ${steps([['①', t("in_a_straight_line_hard", { v0: ctx.kbd('brake') })], ['②', `${t("while_bending", { v0: ctx.kbd('brake') })} <b>${t("tok_tok_short_many_times")}</b>`], ['③', t("remove_everything_before_apex")], ['④', t("hold_on_to_after_apex", { v0: ctx.kbd('throttle') })]])}
    ${why(`${t("the_weight_of_the_front_wheels")} <b>${t("the_handle_is_less_lifted")}</b>${t("conversely_if_you_press_the_brake")} <b>${t("go_back_better")}</b>${t("instead_of_breaking_it")} <b>${t("harder")}</b> ${t("when_you_step_on_it_the")}`)}
    <p class="tut-tip">${t("if_the_car_is_pushed_outside")} <b>${t("short_about_0_1_seconds_one")}</b> ${t("try_pressing_it_since_the_keyboard")}</p>`,
  plan: (ctx, c) => {
    const P = cornerPlan(ctx.game, c, runUp(ctx, c));
    P.driver = () => lineDriver(ctx.game, { look: 0.15 }); // 넓은 연석 위 에이펙스: 너무 멀리 보면 안쪽 잔디까지 깎음
    const bEnd = P.dB + Math.max(8, 0.22 * (P.dA - P.dB));
    P.badge = t("demonstration_trail_breaking", { v0: ctx.cname(c) });
    P.moments = [
      { id: 'straight', a: -1e9, b: P.dB - 0.3 * P.vB, ts: 1 },
      { id: 'brake', a: P.dB - 0.3 * P.vB, b: bEnd, ts: 1, pulse: { ts: 0.3, sec: 1.1 } },
      { id: 'trail', a: bEnd, b: P.dA - 6, ts: 1, pulse: { ts: 0.25, sec: 1.5 } },
      { id: 'apex', a: P.dA - 6, b: P.dA + 8, ts: 1 },
      { id: 'gas', a: P.dA + 8, b: 1e9, ts: 1 },
    ];
    P.momentAt = (m) => P.moments.find((x) => m >= x.a && m < x.b) || P.moments[0];
    P.strip = stripOf([['straight', t("beeline")], ['brake', t("harder")], ['trail', t("break_tok_tok")], ['apex', t("apex")], ['gas', t("acceleration")]]);
    const B = ctx.kbd('brake'), S = ctx.kbd(P.turnKey), T = ctx.kbd('throttle');
    P.texts = (id, coach) =>
      coach
        ? { straight: [t("hold_on_to", { v0: T }), ''], brake: [t("hard_2", { v0: B }), t("straight_up")], trail: [t("label", { v0: S, v1: B }), t("short_press_and_release")], apex: [t("remove_all_brakes"), t("attaching_inside")], gas: [t("hold_on_to_2", { v0: T }), ''] }[id]
        : {
            straight: [t("in_a_straight_line_hold_down", { v0: T }), `${t("corner")} <b>${t("outside_2", { v0: P.outName })}</b>${t("ready_to_get_in")}`],
            brake: [t("first_hard_in_straight_lines", { v0: B }), t("the_speed_is_almost_all_slow")],
            trail: [`${t("while_bending", { v0: B })} <b>${t("tok_tok_short_many_times")}</b>`, t("the_front_wheels_are_pressed_so")],
            apex: [t("remove_all_brakes_before_apex"), t("swipe_the_curb", { v0: P.inName })],
            gas: [t("now_hold_on_to", { v0: T }), t("while_loosening_the_handle")],
          }[id];
    // 시범: 직선에서는 세게, 꺾을 때는 S를 0.1초 누르고 0.22초 떼는 톡톡 입력.
    let trailStart = null;
    P.demoCtl = (c, cur, car) => {
      if (!cur) return;
      const v = car.speed;
      if (cur.id !== 'trail') trailStart = null;
      if (cur.id === 'brake') {
        // 계획 속도보다 빠를 때만 세게 (예전엔 꼭짓점 속도까지 다 줄여서 에이펙스가 느렸음)
        const va = car.lineSpeed((car.trackInfo.index + Math.round((v * 0.3) / P.ds)) % P.N);
        if (v > va + 0.4 && v > P.vMin + 2) (c.throttle = 0), (c.brake = Math.max(c.brake, 0.9));
      }
      if (cur.id === 'trail') {
        if (trailStart == null) trailStart = ctx.race.time;
        const tap = (ctx.race.time - trailStart) % 0.32 < 0.1; // 물리 시간: 슬로 모션에서도 같은 운전
        const vt = car.lineSpeed((car.trackInfo.index + Math.round((v * 0.25) / P.ds)) % P.N);
        // 계획보다 느려지면 브레이크를 떼고 가속 키를 눌러 속도를 회복. 키 그림도 이 0/1 입력을 그대로 보여 줌.
        c.throttle = v < vt - 1 ? 1 : 0;
        c.brake = v >= vt - 1 && tap ? 1 : 0;
      }
      if (cur.id === 'apex') c.brake = 0;
    };
    return P;
  },
  task: (ctx, P) => `${t("in_a_straight_line_while_bending", { v0: ctx.cname(P.c), v1: ctx.K('brake'), v2: ctx.K('brake') })} <b>${t("tok_tok")}</b> ${t("remove_before_apex")}`,
  goals: [t("break_point"), t("break_it_and_tap_the_break"), t("take_it_off_before_apex"), t("apex")],
  cue: (P, id) => ({ straight: 'throttle', brake: 'brake', trail: P.turnKey, apex: null, gas: 'throttle' })[id],
  judge(ctx, P) {
    const R = cornerRec(ctx, P);
    return {
      step: R.step,
      prog: () => [R.drill.R.brakeD != null, R.X.trailT >= 0.24 && R.X.hardTurnT < 0.35, R.X.lastBrkD != null && R.drill.R.passApexT != null && R.X.lastBrkD <= P.dA + 2, !!R.drill.R.apex],
      result() {
        const { res, by } = R.rows();
        const X = R.X;
        const rows = [by.brake];
        // 약 0.1초씩 두 번 누르면 페달 상승·하강을 합쳐 약 0.28~0.3초. 프레임 오차를 허용해 0.24초부터 ✓.
        if (X.trailT >= 0.24 && X.hardTurnT < 0.35) rows.push(row('trail', 'ok', t("break_it_and_tap_the_break"), t("okay_i_broke_and_wrote_the", { v0: t1(X.trailT) })));
        else if (X.hardTurnT >= 0.35) rows.push(row('trail', 'meh', t("break_it_and_tap_the_break"), t("i_stepped_on_it_too_hard", { v0: ctx.kbd('brake') })));
        else if (X.trailT >= 0.1) rows.push(row('trail', 'meh', t("break_it_and_tap_the_break"), t("i_don_t_have_enough_time", { v0: t1(X.trailT), v1: ctx.kbd('brake') })));
        else rows.push(row('trail', 'bad', t("break_it_and_tap_the_break"), t("i_don_t_have_enough_time_2", { v0: ctx.kbd('brake') })));
        const passed = R.drill.R.passApexT != null;
        if (!passed) rows.push(row('release', 'bad', t("take_it_off_before_apex"), t("i_couldn_t_even_go_to")));
        else if (X.lastBrkD != null && X.lastBrkD > P.dA + 2) rows.push(row('release', 'bad', t("take_it_off_before_apex"), t("i_even_stepped_on_it_after")));
        else rows.push(row('release', 'ok', t("take_it_off_before_apex"), t("i_took_it_off_cleanly_before")));
        rows.push(by.apex);
        return { rows, respawn: res.respawn };
      },
    };
  },
};

// 3) 리프트오프 -------------------------------------------------------------
RUN.lift = {
  demo: true,
  spot: (ctx) => ctx.spots.lift,
  intro: (ctx, c) => `
    <p>${t("you_don_t_even_need_a")} <b>${t("fast_corner")}</b>${t("in_3", { v0: ctx.kbd('throttle') })} <b>${t("just_take_it_off_for_a")}</b> ${t("yet_the_car_s_head_is", { v1: ctx.kbd('throttle') })}</p>
    ${steps([['①', t("tap_in_front_of_the_corner", { v0: ctx.kbd('throttle') })], ['②', t("bending_without_brake", { v0: ctx.kbd(c.side > 0 ? 'right' : 'left') })], ['③', t("if_your_head_goes_inward")], ['④', t("hold_on_to_again", { v0: ctx.kbd('throttle') })]])}
    ${why(`${t("when_the_is_removed_the_weight", { v0: ctx.kbd('throttle') })} <b>${t("forward_2")}</b> ${t("the_front_wheel_is_pulled_and")} <b>${t("go_back_better")}</b>${t("if_you_step_on_it_you")} <b>${t("sure")}</b> ${t("if_you_take_it_off_the")} <b>${t("the_tail_is_slightly")}</b> ${t("go_back_lift_off", { v1: drvTxt(ctx) })}`)}
    <p class="tut-tip">${t("label_2", { v4: ctx.kbd('throttle') })} <b>${t("often")}</b> ${t("if_you_have_to_take_it")}</p>`,
  plan: (ctx, c) => {
    const P = cornerPlan(ctx.game, c, runUp(ctx, c));
    P.driver = () => lineDriver(ctx.game, { look: 0.14 }); // 아주 빠른 스위퍼: 멀리 보면 안쪽을 깎아 잔디로 (0.2 → 동, 0.12~0.14 → 은)
    P.badge = t("demonstration_liftoff", { v0: ctx.cname(c) });
    const liftA = P.dB - 0.35 * P.vB;
    const liftB = Math.max(liftA + 10, Math.min(P.dA - 12, liftA + 0.9 * P.vB)); // 떼는 시간은 약 0.9초 (짧게 톡)
    P.moments = [
      { id: 'straight', a: -1e9, b: liftA, ts: 1 },
      { id: 'lift', a: liftA, b: liftB, ts: 1, pulse: { ts: 0.3, sec: 1.2 } },
      { id: 'apex', a: liftB, b: P.dA + 6, ts: 1 },
      { id: 'gas', a: P.dA + 6, b: 1e9, ts: 1, pulse: { ts: 0.4, sec: 0.9 } },
    ];
    P.momentAt = (m) => P.moments.find((x) => m >= x.a && m < x.b) || P.moments[0];
    P.strip = stripOf([['straight', t("beeline")], ['lift', t("remove", { v0: keybinds.label('throttle') })], ['apex', t("apex")], ['gas', t("hold_on_again")]]);
    const T = ctx.kbd('throttle'), S = ctx.kbd(P.turnKey);
    P.texts = (id, coach) =>
      coach
        ? { straight: [t("hold_on_to", { v0: T }), ''], lift: [t("tap", { v0: T, v1: S }), t("without_brake")], apex: [t("attaching_inside"), ''], gas: [t("hold_on_to_again_2", { v0: T }), ''] }[id]
        : {
            straight: [t("hook_outward", { v0: T, v1: P.outName }), t("it_s_a_fast_corner_that")],
            lift: [t("just_remove_the_and_break_the", { v0: T, v1: S }), t("the_front_is_pressed_and_the")],
            apex: [t("when_the_head_comes_in_stick"), t("i_never_hit_the_brakes")],
            gas: [t("hold_on_to_again_2", { v0: T }), t("while_loosening_the_handle_till_the")],
          }[id];
    P.demoCtl = (c, cur, car) => {
      // 브레이크 대신 액셀만 뗌
      const wantSlow = c.brake > 0;
      c.brake = 0;
      if (!cur) return;
      if (cur.id === 'lift') c.throttle = car.speed > P.vMin - 1 || wantSlow ? 0 : 0.2;
      else if (wantSlow) c.throttle = 0;
    };
    return P;
  },
  task: (ctx, P) => `${t("only_without_brake", { v0: ctx.cname(P.c), v1: ctx.K('throttle') })} <b>${t("tap_it_off")}</b> ${t("turn_around_and_hold_back_after")}`,
  goals: [t("accelerate_off_without_brake"), t("take_it_short"), t("on_the_road"), t("accelerate_again")],
  cue: (P, id) => ({ straight: 'throttle', lift: P.turnKey, apex: null, gas: 'throttle' })[id],
  judge(ctx, P) {
    const R = cornerRec(ctx, P);
    return {
      step: R.step,
      prog: () => [R.X.liftT > 0.12 && R.X.brkInLift < 0.15, R.X.liftMax > 0.12 && R.X.liftMax < 1.6, R.X.offT < 0.3 && R.drill.R.passApexT != null, !!R.X.corners[P.c.k]],
      result() {
        const { res, by } = R.rows();
        const X = R.X;
        const rows = [];
        if (X.liftT >= 0.12 && X.brkInLift < 0.15) rows.push(row('lift', 'ok', t("remove_the_without_brake", { v0: keybinds.label('throttle') }), t("okay_i_just_took_off_the", { v0: keybinds.label('throttle') })));
        else if (X.liftT >= 0.12) rows.push(row('lift', 'meh', t("remove_the_without_brake", { v0: keybinds.label('throttle') }), t("the_was_removed_but_the_brakes", { v0: ctx.kbd('throttle'), v1: t1(X.brkInLift) })));
        else if (X.brkInLift >= 0.15) rows.push(row('lift', 'meh', t("remove_the_without_brake", { v0: keybinds.label('throttle') }), t("i_turned_on_the_brakes_just", { v0: ctx.kbd('throttle') })));
        else rows.push(row('lift', 'bad', t("remove_the_without_brake", { v0: keybinds.label('throttle') }), t("i_kept_stepping_on_it_take", { v0: ctx.kbd('throttle') })));
        if (X.liftMax <= 0) rows.push(row('short', 'bad', t("take_it_short"), t("i_didn_t_take_it_off")));
        else if (X.liftMax > 1.6) rows.push(row('short', 'meh', t("take_it_short"), t("i_took_it_off_in_seconds", { v0: t1(X.liftMax) })));
        else rows.push(row('short', 'ok', t("take_it_short"), t("i_only_took_seconds_short", { v0: t1(X.liftMax) })));
        if (res.respawn || X.offT > 0.6) rows.push(row('stay', 'bad', t("on_the_road"), t("i_went_out_take_the_a", { v0: keybinds.label('throttle') })));
        else if (X.offT > 0.15) rows.push(row('stay', 'meh', t("on_the_road"), t("the_wheels_lightly_touched_the_grass")));
        else rows.push(row('stay', 'ok', t("on_the_road"), t("it_went_well_inside_the_line")));
        rows.push(by.gas);
        return { rows, respawn: res.respawn };
      },
    };
  },
};

// 4) 늦게 꺾고 빨리 가속 ---------------------------------------------------
RUN.late = {
  demo: true,
  spot: (ctx) => ctx.spots.late,
  intro: (ctx, c) => `
    <p>${t("behind_the_corner")} <b>${t("long_straight_line_2")}</b>${t("if_approximately_m_even_if_there", { v0: Math.round((c.runAfter || 300) / 10) * 10 })} <b>${t("escape_speed")}</b>${t("it_continues_to_the_end_of")} <b>${t("breaking_up_a_little_late")}</b>${t("after_passing_apex")} <b>${t("just_hold_on")}</b>!</p>
    ${steps([['①', t("be_patient_outside")], ['②', t("late_break_at_once")], ['③', t("apex_behind_the_corner")], ['④', t("just_hold_on_to_straight_line", { v0: ctx.kbd('throttle') })]])}
    ${why(`${t("if_you_go_through_apex_and", { v0: ctx.kbd('throttle') })} <b>${t("good_escape")}</b> ${t("as_a_bonus_it_s_a", { v1: (ctx.car.cfg.drivetrain || 'rwd') === 'fwd' ? t("when_you_step_on_the_front") : t("if_you_step_on_it_too") })}`)}
    <p class="tut-tip">${t("on_the_transcript")} <b>${t("straight_end_speed")}</b>${t("it_s_coming_out_even_if")}</p>`,
  plan: (ctx, c) => {
    const P = basePlan(ctx, c, runUp(ctx, c));
    P.badge = t("demonstration_escape_from", { v0: ctx.cname(c) });
    P.vCheckD = P.dX + Math.min(150, Math.max(60, (c.runAfter || 200) - 40));
    P.end = P.vCheckD + 15;
    P.moments = P.moments.map((x) => (x.id === 'out' ? { ...x, b: P.vCheckD - 30 } : x));
    P.moments.push({ id: 'run', a: P.vCheckD - 30, b: 1e9, ts: 1 });
    P.momentAt = (m) => P.moments.find((x) => m >= x.a && m < x.b) || P.moments[0];
    P.strip = stripOf([['straight', t("beeline")], ['brake', bName(P)], ['turn', t("breaking_late")], ['apex', t("apex")], ['gas', t("just_hold_on")], ['out', t("escape")], ['run', t("straight_speed")]]);
    const T = ctx.kbd('throttle'), S = ctx.kbd(P.turnKey);
    P.texts = (id, coach) =>
      ({
        turn: coach ? [t("late", { v0: S }), ''] : [t("after_a_little_bit_at_once", { v0: S }), t("if_you_break_it_late_you")],
        gas: coach ? [t("just_hold_on_to", { v0: T }), ''] : [t("as_soon_as_apex_passes_hold", { v0: T }), t("the_straight_line_is_faster_as")],
        run: coach ? [t("straight_end_speed_2"), ''] : [t("the_speed_continues_to_the_end"), t("if_the_escape_is_fast_the")],
      })[id] || null;
    return P;
  },
  task: (ctx, P) => `${t("beat_late_after_apex", { v0: ctx.cname(P.c) })} <b>${t("right_away")}</b> ${t("straight_speed_2", { v1: ctx.K('throttle') })}`,
  goals: [t("brake"), t("apex"), t("acceleration_right_away"), t("straight_speed")],
  judge(ctx, P) {
    const R = cornerRec(ctx, P);
    return {
      step: R.step,
      prog: () => [P.brakeKind && P.brakeKind !== 'brake' ? R.drill.R.brakeD == null && R.drill.R.passApexT != null : R.drill.R.brakeD != null, !!R.drill.R.apex, R.drill.R.gasDelay != null && R.drill.R.gasDelay < 0.6, R.X.vEnd != null && R.X.vEnd >= R.X.vPlan * 0.97],
      result() {
        const { res, by } = R.rows();
        const X = R.X, D = R.drill.R;
        const rows = [by.brake, by.apex];
        const c = X.corners[P.c.k];
        if (c && c.goodExit && D.gasDelay != null && D.gasDelay < 0.6) rows.push(row('gas', 'ok', t("acceleration_right_away"), t("good_escape_hold_on_to_seconds", { v0: t1(D.gasDelay) })));
        else if (c && c.goodExit) rows.push(row('gas', 'meh', t("acceleration_right_away"), t("it_s_a_good_escape_but", { v0: D.gasDelay != null ? t1(D.gasDelay) + t("s") : t("long") })));
        else rows.push(row('gas', 'bad', t("acceleration_right_away"), exitWhy(ctx, c)));
        if (X.vEnd == null) rows.push(row('run', 'bad', t("straight_speed"), t("i_couldn_t_get_to_the_2")));
        else {
          const r = X.vEnd / Math.max(1, X.vPlan);
          const txt = t("km_h_target", { v0: kmh(X.vEnd), v1: kmh(X.vPlan) });
          rows.push(r >= 0.93 ? row('run', 'ok', t("straight_speed"), t("it_s_fast", { v0: txt })) : r >= 0.88 ? row('run', 'meh', t("straight_speed"), t("a_little_lacking", { v0: txt })) : row('run', 'bad', t("straight_speed"), t("it_s_slow_hold_on_to", { v0: txt })));
        }
        return { rows, respawn: res.respawn };
      },
    };
  },
};

// 5) 연속 코너 잇기 ---------------------------------------------------------
RUN.chain = {
  demo: true,
  spot: (ctx) => ctx.spots.chain,
  label: (ctx, pair) => `${ctx.cname(pair[0])}→${ctx.cname(pair[1])}`,
  intro: (ctx, pair) => {
    const [a, b] = pair;
    const same = a.side === b.side;
    return `
    <p><b>${ctx.cname(a)}</b> ${t("right_behind")} <b>${ctx.cname(b)}</b>${t("is_attached_there_are_two_corners")} <b>${t("in_one")}</b> ${t("i_think_the_first_corner_escape")} <b>${t("entry_seat")}</b>${t("it_s_okay")}</p>
    ${steps([['①', t("apex_good_escape", { v0: ctx.cname(a) })], ['②', same ? t("don_t_go_out_too_far") : t("secondly_located_outside_the_corner", { v0: b.side > 0 ? t("left") : t("right_side") })], ['③', t("apex_2", { v0: ctx.cname(b) })], ['④', t("both_are_neat_linkage_2")]])}
    ${why(`${t("a_neat_corner_apex_good_escape")} <b>${t("next_4")}</b> ${t("when_you_do_the_linked_n")} <b>${t("the_first_corner_is_a_little")}</b>.`)}
    <p class="tut-tip">${t("if_you_re_pushed_out_of", { v4: ctx.kbd('throttle') })}</p>`;
  },
  plan: (ctx, pair) => {
    const [a, b] = pair;
    const P = basePlan(ctx, a, runUp(ctx, a));
    const d = (i) => ((((Math.round(i) - P.i0) % P.N) + P.N) % P.N) * P.ds;
    P.c2 = b;
    P.d2B = d(b.drop > 1.5 ? b.brakeI : b.apexI - Math.round(60 / P.ds));
    P.d2A = d(b.apexI);
    P.d2X = d(b.exitI);
    P.d2Pre = Math.min(P.d2A - 25, P.d2B - 0.3 * Math.max(20, b.vBrake));
    P.end = P.d2X + 35;
    P.badge = t("demonstration_continuous_corner", { v0: ctx.cname(a), v1: ctx.cname(b) });
    const mid = Math.min(P.dX, P.d2Pre - 5);
    P.moments = [
      { id: 'straight', a: -1e9, b: P.dB - 0.3 * P.vB, ts: 1 },
      { id: 'c1', a: P.dB - 0.3 * P.vB, b: P.dA - 10, ts: 1 },
      { id: 'apex1', a: P.dA - 10, b: Math.max(P.dA + 6, Math.min(mid, P.dA + 30)), ts: 1, pulse: { ts: 0.3, sec: 1.1 } },
      { id: 'link', a: Math.max(P.dA + 6, Math.min(mid, P.dA + 30)), b: P.d2A - 10, ts: 1, pulse: { ts: 0.35, sec: 1.2 } },
      { id: 'apex2', a: P.d2A - 10, b: P.d2A + 6, ts: 1, pulse: { ts: 0.35, sec: 0.9 } },
      { id: 'gas', a: P.d2A + 6, b: 1e9, ts: 1 },
    ];
    P.momentAt = (m) => P.moments.find((x) => m >= x.a && m < x.b) || P.moments[0];
    P.strip = stripOf([['straight', t("beeline")], ['c1', ctx.cname(a)], ['apex1', t("escape")], ['link', t("take_a_seat")], ['apex2', ctx.cname(b)], ['gas', t("acceleration")]]);
    const T = ctx.kbd('throttle'), B = ctx.kbd('brake');
    const out2 = b.side > 0 ? t("left") : t("right_side");
    P.texts = (id, coach) =>
      coach
        ? { straight: [t("hold_on_to", { v0: T }), ''], c1: [`${ctx.cname(a)} · ${P.brakeKind === 'brake' ? B : P.brakeKind === 'lift' ? t("tap_off") : t("like_that")}`, ''], apex1: [t("apex_escape"), ''], link: [a.side === b.side ? t("don_t_go_out_too_much") : t("take_a_seat_in", { v0: out2 }), ''], apex2: [t("apex_3", { v0: ctx.cname(b) }), ''], gas: [t("hold_on_to_2", { v0: T }), ''] }[id]
        : {
            straight: [t("two_corners_at_once"), t("right_after", { v0: ctx.cname(a), v1: ctx.cname(b) })],
            c1: [`${ctx.cname(a)}: ${P.brakeKind === 'brake' ? t("calm_down_with", { v0: B }) : P.brakeKind === 'lift' ? t("take_off_the_for_a_while", { v0: T }) : t("as_it_is_without_break")}`, t("don_t_be_greedy_for_the")],
            apex1: [t("apex_clean_escape"), t("if_you_get_pushed_here_the")],
            link: [a.side === b.side ? t("don_t_go_out_all_the") : t("to_the_next_corner", { v0: out2 }), t("create_a_seat_for", { v0: ctx.cname(b) })],
            apex2: [t("apex_3", { v0: ctx.cname(b) }), t("swipe_the_inner_curb")],
            gas: [t("hold_on_to_linkage_2", { v0: T }), t("if_both_are_neat_a_bonus")],
          }[id];
    return P;
  },
  task: (ctx, P) => `${t("the_first_corner_is_neat_settlement", { v0: ctx.cname(P.c), v1: ctx.cname(P.c2) })} <b>${t("linkage_2")}</b>`,
  goals: [t("first_corner_escape"), t("second_corner_seat"), t("second_corner"), t("linkage_2")],
  cue: (P, id) => ({ straight: 'throttle', c1: P.brakeKind === 'brake' ? 'brake' : P.turnKey, apex1: 'throttle', link: null, apex2: P.c2.side > 0 ? 'right' : 'left', gas: 'throttle' })[id],
  judge(ctx, P) {
    const R = cornerRec(ctx, P);
    const c2line = ctx.line.offset[P.c2.brakeI] * P.c2.side;
    return {
      step: R.step,
      prog: () => {
        const a = R.X.corners[P.c.k], b = R.X.corners[P.c2.k];
        return [!!(a && a.goodExit), R.X.outLat2 != null && R.X.outLat2 <= Math.max(c2line, -4) + 2, !!(b && b.goodExit), !!(b && b.chain >= 2)];
      },
      result() {
        const { res } = R.rows();
        const X = R.X;
        const a = X.corners[P.c.k], b = X.corners[P.c2.k];
        const rows = [];
        rows.push(a && a.clean ? row('c1', 'ok', t("escape_2", { v0: ctx.cname(P.c) }), t("clean_corner")) : a && a.goodExit ? row('c1', 'meh', t("escape_2", { v0: ctx.cname(P.c) }), t("escape_is_good_but_i_missed")) : row('c1', 'bad', t("escape_2", { v0: ctx.cname(P.c) }), exitWhy(ctx, a)));
        if (X.outLat2 == null) rows.push(row('pos', 'bad', t("second_corner_seat"), t("i_couldn_t_get_to_the_3")));
        else {
          const want = Math.max(c2line, -4);
          const e = X.outLat2 - want;
          rows.push(e <= 2 ? row('pos', 'ok', t("second_corner_seat"), t("i_got_in_a_good_seat")) : e <= 4.5 ? row('pos', 'meh', t("second_corner_seat"), t("it_was_a_little_inside_m", { v0: t1(e) })) : row('pos', 'bad', t("second_corner_seat"), t("it_went_inside_too_much_m", { v0: t1(e) })));
        }
        rows.push(b && b.clean ? row('c2', 'ok', `${ctx.cname(P.c2)}`, X.apex2 === 'apexPerfect' ? t("perfect_apex_good_escape") : t("clean_corner")) : b && b.goodExit ? row('c2', 'meh', `${ctx.cname(P.c2)}`, t("escape_is_good_but_i_missed")) : row('c2', 'bad', `${ctx.cname(P.c2)}`, exitWhy(ctx, b)));
        rows.push(b && b.chain >= 2 ? row('chain', 'ok', t("link"), t("linked_the_bonus_has_grown", { v0: b.chain })) : a && b && a.goodExit && b.goodExit ? row('chain', 'meh', t("link"), t("almost_all_of_them_have_arrived")) : row('chain', 'bad', t("link"), t("if_you_go_around_both_corners")));
        return { rows, respawn: res.respawn };
      },
    };
  },
};

// 6) 연석 쓰기 --------------------------------------------------------------
RUN.kerb = {
  demo: true,
  spot: (ctx) => ctx.spots.kerb,
  intro: (ctx, c) => `
    <p>${t("red_and_white_stripes")} <b>${t("curb")}</b>${t("it_s_also_a_way_to")} <b>${t("less_bending")}</b>${t("if_you_use_from_escape_to")} <b>${t("release_it_faster")}</b>.</p>
    ${steps([['①', t("go_outside")], ['②', `${t("apex_4")} <b>${t("inner_curb")}</b> ${t("step_on")}`], ['③', t("hook_up_to_the_outside_curb", { v0: ctx.kbd('throttle') })], ['④', t("do_not_step_on_the_grass")]])}
    ${why(`${t("the_car_is_on_the_curb")} <b>${t("drooling")}</b> ${t("trembling_and_traction")} <b>${t("little")}</b> ${t("reduce_so_don_t_bend_in")} <b>${t("softly")}</b>${t("if_you_go_beyond_the_curb")}`)}
    <p class="tut-tip">${t("the_apex_judgment_becomes_perfect_apex")}</p>`,
  plan: (ctx, c) => {
    const P = basePlan(ctx, c, runUp(ctx, c));
    P.badge = t("demonstration_curb", { v0: ctx.cname(c) });
    P.strip = stripOf([['straight', t("beeline")], ['brake', bName(P)], ['turn', t("break")], ['apex', t("inner_curb")], ['gas', t("acceleration")], ['out', t("outer_curb")]]);
    P.moments = P.moments.map((x) => (x.id === 'out' ? { ...x, pulse: { ts: 0.35, sec: 1.0 } } : x.id === 'brake' ? { ...x, pulse: null } : x));
    P.texts = (id, coach) =>
      ({
        apex: coach ? [t("stepping_on_the_inner_curb"), ''] : [t("step_on_the_inner_curb"), t("one_wheel_over_red_and_white", { v0: P.inName })],
        out: coach ? [t("to_the_outside_curbs"), ''] : [t("escape_is_wide_to_the_outside"), t("do_not_step_on_the_grass")],
      })[id] || null;
    return P;
  },
  task: (ctx, P) => `${ctx.cname(P.c)}: <b>${t("inner_curb")}</b> → ${ctx.K('throttle')} → <b>${t("outer_curb")}</b>${t("until_don_t_step_on_the")}`,
  goals: [t("inner_curb"), t("apex"), t("outer_curb"), t("don_t_step_on_the_grass")],
  judge(ctx, P) {
    const R = cornerRec(ctx, P);
    return {
      step: R.step,
      prog: () => [R.X.kerbIn > 0.08, !!R.drill.R.apex, R.X.kerbOut > 0.08, R.X.offT < 0.15],
      result() {
        const { res, by } = R.rows();
        const X = R.X;
        const rows = [];
        rows.push(X.kerbIn > 0.08 ? row('kin', 'ok', t("inner_curb"), t("i_stepped_on_the_inner_curb", { v0: t1(X.kerbIn) })) : row('kin', R.drill.R.apexBest > P.hw - 2.5 ? 'meh' : 'bad', t("inner_curb"), R.drill.R.apexBest > -Infinity ? t("not_enough_m_until_the_curb", { v0: t1(Math.max(0, P.hw - 0.6 - R.drill.R.apexBest)), v1: P.inName }) : t("i_couldn_t_even_go_to")));
        rows.push(R.drill.R.apex === 'apexPerfect' ? row('apex', 'ok', t("apex"), t("perfect_apex")) : R.drill.R.apex ? row('apex', 'meh', t("apex"), t("apex_success_perfect_if_you_stick")) : by.apex);
        rows.push(X.kerbOut > 0.08 ? row('kout', 'ok', t("outer_curb"), t("from_escape_to_outside_curbs")) : row('kout', 'meh', t("outer_curb"), t("escape_a_little_wider_you_can")));
        rows.push(res.respawn || X.offT > 0.6 ? row('grass', 'bad', t("don_t_step_on_the_grass"), t("there_was_a_candle_on_the", { v0: t1(X.offT) })) : X.offT > 0.15 ? row('grass', 'meh', t("don_t_step_on_the_grass"), t("it_touched_the_grass_lightly_only")) : row('grass', 'ok', t("don_t_step_on_the_grass"), t("just_clean_up_to_the_curb")));
        return { rows, respawn: res.respawn };
      },
    };
  },
};

// 7) 슬립스트림 (앞차 = 봇 1대를 아카데미가 '페이스 카'로 몰아요) -------------
function paceCar(ctx) {
  const rs = ctx.game.raceSys;
  return rs && rs.bots && rs.bots[0] ? rs.bots[0] : null;
}
/** 봇 차를 라인 위 i에 놓고 속도 v */
function placeBot(ctx, b, i, v) {
  const { track, N, W } = ctx;
  i = W(i);
  const t = i / N;
  const bc = b.car;
  bc.placeAt(t, ctx.line.offset[i] || 0);
  if (bc.mode !== 'normal' && bc.setMode) bc.setMode('normal', true);
  bc.speed = bc.forwardSpeed = v;
  bc.vel.copy(bc.fwd).multiplyScalar(v);
  if (bc.gearSpeeds) {
    const G = bc.gearSpeeds();
    const g = G.findIndex((x) => x >= v * 1.15);
    bc.gear = g < 0 ? G.length : Math.max(1, g + 1);
  }
  bc.trackInfo = track.nearest(bc.pos);
  bc.events.length = 0;
  bc.draft = bc.slingT = bc.tow = bc.assistDraft = 0;
  Object.assign(b, { lastT: t, progress: t, chkProg: t, chkT: 0, slowT: 0, offT: 0, wrongT: 0, grace: 3 });
  if (b.driver && b.driver.reset) b.driver.reset();
}
/** 페이스 카: 라인을 따라 플레이어 계획 속도의 mul배로 (액셀을 조절해 속도 유지) */
function drivePace(ctx, b, mulFn, keepFn) {
  const car = b.car, L = ctx.line, N = L.N, ds = ctx.ds;
  const pprof = ctx.car._lineProfile || (ctx.car.lineSpeed(0), ctx.car._lineProfile);
  if (!b._origControls) b._origControls = b.driver.controls;
  b.driver.controls = () => {
    const c = { throttle: 1, brake: 0, steer: 0, climb: false, dive: false, booster: false, mode: null, shiftUp: false, shiftDown: false };
    if (!car.trackInfo) return c;
    const i0 = car.trackInfo.index % N, v = Math.max(8, Math.abs(car.speed));
    const j = (i0 + Math.round((6 + v * 0.12) / ds)) % N;
    let dx = L.x[j] - car.pos.x, dz = L.z[j] - car.pos.z;
    const l = Math.hypot(dx, dz) || 1;
    dx /= l;
    dz /= l;
    const fx = car.fwd.x, fz = car.fwd.z, fl = Math.hypot(fx, fz) || 1;
    const cross = (fx * dz - fz * dx) / fl, dot = (fx * dx + fz * dz) / fl;
    const jf = (i0 + Math.round((v * 0.18) / ds)) % N;
    c.steer = clamp((-L.curvature[jf] * v * v) / 24 + 3 * Math.atan2(cross, dot), -1, 1);
    const lead = (i0 + Math.round((v * 0.25) / ds)) % N;
    let target = Math.min((car._lineProfile || pprof).speed[lead], pprof.speed[lead] * mulFn());
    // keepFn() = 플레이어와 지킬 간격(m): 봇 차가 가속이 더 좋아도 너무 멀리 달아나지 않게 (null이면 안 봄)
    const keep = keepFn ? keepFn() : null;
    if (keep != null && ctx.car.trackInfo) {
      let gm = ctx.W(car.trackInfo.index - ctx.car.trackInfo.index) * ds;
      if (gm > ctx.track.length / 2) gm -= ctx.track.length;
      target = Math.min(target, Math.max(8, Math.abs(ctx.car.speed) + (keep - gm) * 0.35));
    }
    const e = target - car.speed;
    if (e < -1.5) (c.throttle = 0), (c.brake = Math.min(1, -e / 4));
    else c.throttle = clamp(0.35 + e * 0.5, 0, 1);
    return c;
  };
}
function releasePace(b) {
  if (b && b._origControls) {
    b.driver.controls = b._origControls;
    b._origControls = null;
  }
}
RUN.slip = {
  // 슬립스트림 (2026-11-13 바뀐 규칙: 슬링샷·충전 게이지 없음. 앞차 바로 뒤에 붙으면 그 자리에서 바로 빨라짐 → 따라잡아서 옆으로 나가 추월)
  //   예전 '슬립스트림 · 슬링샷' 레슨은 .debug/academyLessons.before-slip2.js
  demo: true,
  needsBot: true,
  spot: (ctx) => (ctx.spots.straight && paceCar(ctx) ? ctx.spots.straight : null),
  intro: (ctx) => `
    <p>${t("limber")} <b>${t("right_behind_it")}</b>${t("the_air_resistance_is_reduced_due")}<b>${t("slipstream")}</b> ${t("while_it_s_stuck")} <b>${t("it_got_faster_right_away")}</b> ${t("catch_up_on_the_car_in")}</p>
    ${steps([['①', t("close_to_the_back_of_the")], ['②', t("hold_on_to_3", { v0: ctx.kbd('throttle') })], ['③', t("when_you_barely_touch_it_lightly", { v0: ctx.kbd('left'), v1: ctx.kbd('right') })], ['④', t("side_by_side_overtake")]])}
    ${why(`${t("you_can_get_it_in_the")} <b>${t("the_closer_you_are_the_more")}</b>${t("even_if_it_falls_to_the")} <b>${t("continuing_for_a_moment")}</b> ${t("help_me_overtake_on_the_car")} <b>${t("i_got_close_to_it")}</b> ${t("go_out_to_the_side_if")} <b>${t("straight_middle")}</b>${t("eh")}`)}
    <p class="tut-tip">${t("in_this_lesson_the_car_in")}</p>`,
  plan(ctx, S) {
    const { N, ds } = ctx;
    const P = {
      c: { num: 0, side: 1 }, N, ds, i0: ctx.W(S.i0 - Math.round(40 / ds)), vMin: 0, side: 1, turnKey: 'right', outKey: 'left',
      badge: t("demonstration_sleep_stream"),
    };
    P.dist = (idx) => {
      const m = ctx.W(idx - P.i0) * ds;
      return m > ctx.track.length / 2 ? m - ctx.track.length : m;
    };
    P.end = Math.min(S.m + 20, 900);
    const rs = ctx.game.raceSys;
    const me = () => (rs && rs.me) || {};
    const draftNow = () => Math.max(car(ctx).draft || 0, me().draft || 0);
    P.gap = () => {
      const b = paceCar(ctx);
      return b && b.car.trackInfo && ctx.car.trackInfo ? P.dist(ctx.car.trackInfo.index) - P.dist(b.car.trackInfo.index) : -99; // + = 내가 앞
    };
    let out = false; // 시범·화면: 옆으로 나갔나
    P.state = () => {
      const g = P.gap();
      if (g > 2) return 'pass';
      if (out || g > -7) return 'out';
      if (draftNow() > 0.15) return 'draft';
      return 'chase';
    };
    P.moments = [{ id: 'chase', a: -1e9, b: 1e9, ts: 1 }];
    P._mo = { chase: { id: 'chase', ts: 1 }, draft: { id: 'draft', ts: 1, pulse: { ts: 0.4, sec: 1.0 } }, out: { id: 'out', ts: 1, pulse: { ts: 0.35, sec: 1.2 } }, pass: { id: 'pass', ts: 1 } };
    P.momentAt = () => P._mo[P.state()];
    P.strip = stripOf([['chase', t("attach_to_the_back")], ['draft', t("faster")], ['out', t("sideways_2")], ['pass', t("overtaken")]]);
    const T = ctx.kbd('throttle'), Lk = ctx.kbd('left'), Rk = ctx.kbd('right');
    P.texts = (id, coach) =>
      coach
        ? { chase: [t("behind_the_front_car_hold_the", { v0: T }), ''], draft: [t("it_s_stuck"), t("it_s_getting_faster")], out: [t("right_now"), t("or_light", { v0: Lk, v1: Rk })], pass: [t("overtaking"), t("hold_on_to", { v0: T })] }[id]
        : {
            chase: [t("right_behind_the_car_in_front", { v0: T }), t("if_you_hit_the_same_line")],
            draft: [t("slipstream_getting_faster_right_away"), t("as_much_as_they_are_attached")],
            out: [t("if_you_ve_barely_touched_it"), t("lightly_next_to_the_car_in", { v0: Lk })],
            pass: [t("overtaking"), t("moving_forward_as_fast")],
          }[id];
    // 시범: 라인 따라 앞차 뒤에 붙어 있다가 6 m까지 따라잡으면 옆(왼쪽 3.4 m)으로
    P.driver = () =>
      lineDriver(ctx.game, {
        offset: () => {
          const g = P.gap();
          if (!out && g > -6 && g < 0) out = true;
          if (out && g > 14) out = false;
          return out ? -3.4 : 0;
        },
      });
    P.demoCtl = (c) => {
      c.brake = 0;
      c.throttle = 1;
    };
    P.place = () => (out = false);
    return P;
  },
  place(ctx, P) {
    const b = paceCar(ctx);
    const i = ctx.W(P.i0);
    const v = 0.82 * ctx.car.lineSpeed(i);
    ctx.placeRolling(i, 0, v);
    if (b) {
      placeBot(ctx, b, i + Math.round(15 / ctx.ds), v); // 15 m 앞
      drivePace(ctx, b, () => 0.93);
    }
    if (P.place) P.place();
  },
  cleanup: (ctx) => releasePace(paceCar(ctx)),
  task: (ctx) => `${t("it_sticks_close_to_the_back")} <b>${t("overtaking")}</b>`,
  goals: [t("stick_to_the_back"), t("catch_up"), t("overtaken")],
  cue: (P, id) => ({ chase: 'throttle', draft: 'throttle', out: 'left', pass: 'throttle' })[id],
  judge(ctx, P) {
    const rs = ctx.game.raceSys, me = () => (rs && rs.me) || {};
    const X = { draftT: 0, maxDraft: 0, closest: null, gap0: null, ahead: null, respawn: false };
    return {
      step(dt, seen) {
        if (seen.includes('respawn') || seen.includes('fall')) return (X.respawn = true), 'end';
        const d = Math.max(ctx.car.draft || 0, me().draft || 0);
        if (d > 0.15) X.draftT += dt;
        X.maxDraft = Math.max(X.maxDraft, d);
        if (!ctx.car.trackInfo) return null;
        const g = P.gap();
        X.ahead = g;
        if (X.gap0 == null && g > -90) X.gap0 = g;
        if (g < 0) X.closest = X.closest == null ? g : Math.max(X.closest, g);
        if (P.dist(ctx.car.trackInfo.index) > P.end || g > 25) return 'end';
        return null;
      },
      prog: () => [X.draftT > 1.2, X.closest != null && X.closest > -8, X.ahead != null && X.ahead > 2],
      result() {
        const rows = [];
        rows.push(X.draftT >= 1.2 ? row('draft', 'ok', t("stick_to_the_back"), t("i_received_a_slipstream_for_seconds", { v0: t1(X.draftT) })) : X.draftT > 0.3 ? row('draft', 'meh', t("stick_to_the_back"), t("i_only_got_seconds_leave_the", { v0: t1(X.draftT) })) : row('draft', 'bad', t("stick_to_the_back"), t("just_behind_the_front_car_go")));
        const cl = X.ahead != null && X.ahead > 0 ? 0 : X.closest;
        rows.push(cl != null && cl > -8 ? row('close', 'ok', t("catch_up"), t("i_caught_up_right_behind_the")) : cl != null && cl > -16 ? row('close', 'meh', t("catch_up"), t("i_ve_reached_the_m_it", { v0: Math.round(-cl) })) : row('close', 'bad', t("catch_up"), t("the_distance_from_the_car_in")));
        rows.push(X.ahead != null && X.ahead > 2 ? row('pass', 'ok', t("overtaken"), t("in_front_of_the_car_in", { v0: Math.round(X.ahead) })) : X.ahead != null && X.ahead > -8 ? row('pass', 'meh', t("overtaken"), t("it_came_to_the_side_by")) : row('pass', 'bad', t("overtaken"), t("i_couldn_t_pass_it")));
        return { rows, respawn: X.respawn };
      },
    };
  },
};
const car = (ctx) => ctx.car;

// 8) DRS -------------------------------------------------------------------
RUN.drs = {
  demo: true,
  needsBot: true,
  spot: (ctx) => {
    const rs = ctx.game.raceSys;
    const info = rs && rs.drsInfo ? rs.drsInfo() : null;
    const z = info && info.zones && info.zones.slice().sort((a, b) => (b.len || 0) - (a.len || 0))[0];
    return z && paceCar(ctx) ? z : null;
  },
  intro: (ctx) => `
    <p>${t("on_the_road_2")} <b>DRS DETECTION</b> ${t("when_passing_the_dotted_line")} <b>${t("in_less_than_1_second")}</b>${t("if_this_is_the_case_then")} <b>DRS ZONE</b> ${t("in_a_straight_line_my_car")} <b>${t("it_opens_automatically")}</b> ${t("the_air_resistance_is_reduced_and")}</p>
    ${steps([['①', t("before_the_detection_line_the_vehicle")], ['②', t("check_the_drs_possible_chip")], ['③', t("squeeze_in_drs_zone_wing_opens", { v0: ctx.kbd('throttle') })], ['④', t("it_closes_when_you_step_on", { v0: ctx.kbd('brake') })]])}
    ${why(`${t("the_open_wings_receive_less_wind")} <b>${t("to_the_break_point")}</b> ${t("hold_on_if_you_get_it")}`)}
    <p class="tut-tip">${t("drs_only_works_when_there_is")}</p>`,
  plan(ctx, z) {
    const { N, ds, W } = ctx;
    const det = W(Math.round(z.detT * N)), zs = W(Math.round(z.startT * N)), ze = W(Math.round(z.endT * N));
    const P = { c: { num: 0, side: 1 }, N, ds, i0: W(det - Math.round(260 / ds)), vMin: 0, side: 1, turnKey: 'right', outKey: 'left', badge: t("demonstration_drs") };
    P.dist = (idx) => {
      const m = W(idx - P.i0) * ds;
      return m > ctx.track.length / 2 ? m - ctx.track.length : m;
    };
    P.dDet = P.dist(det);
    P.dZs = P.dist(zs);
    P.dZe = P.dist(ze);
    // 날개 열림과 따라잡기를 익힌 뒤 끝냄. 직선 뒤 굽이까지 억지로 가속하게 하지 않아요.
    P.end = Math.min(P.dZe - 100, P.dZs + 320);
    const rs = ctx.game.raceSys;
    P.moments = [
      { id: 'close', a: -1e9, b: P.dDet - 20, ts: 1 },
      { id: 'detect', a: P.dDet - 20, b: P.dDet + 15, ts: 1, pulse: { ts: 0.3, sec: 1.1 } },
      { id: 'wait', a: P.dDet + 15, b: P.dZs, ts: 1 },
      { id: 'open', a: P.dZs, b: P.dZs + 60, ts: 1, pulse: { ts: 0.35, sec: 1.1 } },
      { id: 'zone', a: P.dZs + 60, b: 1e9, ts: 1 },
    ];
    P.momentAt = (m) => P.moments.find((x) => m >= x.a && m < x.b) || P.moments[0];
    P.strip = stripOf([['close', t("within_1_second")], ['detect', t("sense_line")], ['wait', t("drs_possible")], ['open', t("wing_open")], ['zone', t("hold_on_to_the_end")]]);
    const T = ctx.kbd('throttle'), B = ctx.kbd('brake');
    P.texts = (id, coach) =>
      coach
        ? { close: [t("attached_to_the_car_in_front", { v0: T }), ''], detect: [t("sensation_line"), t("not_in_1_second")], wait: [t("drs_possible"), ''], open: [t("wings_open"), t("hold_on_to", { v0: T })], zone: [t("do_not_step_on", { v0: B }), ''] }[id]
        : {
            close: [t("within_1_second_with_the_car"), t("follow_closely_to_the_detection_line")],
            detect: [t("drs_detection_dotted_line"), t("drs_is_possible_within_1_second")],
            wait: [t("drs_possible_wait_for_a_straight"), t("wings_open_spontaneously_in_the_drs")],
            open: [t("drs_zone_wings_open"), t("hold_on_to_catch_up_with", { v0: T })],
            zone: [t("it_closes_when_you_step_on", { v0: B }), t("hold_the_straight_end_to_the")],
          }[id];
    P.driver = () => lineDriver(ctx.game, { edge: 4, offset: () => (P._side || 0) });
    P.demoCtl = (c, cur, car) => {
      const b = paceCar(ctx);
      if (b && b.car.trackInfo && car.trackInfo && cur && cur.id === 'zone') {
        const g = P.dist(b.car.trackInfo.index) - P.dist(car.trackInfo.index);
        // 라인이 가장자리에 붙어 있어도 도로 중앙 쪽으로 추월. 한 번 정한 쪽을 유지해 깜빡이지 않게.
        if (!P._passSide && g < 30 && g > -10) P._passSide = ctx.line.offset[car.trackInfo.index % N] < 0 ? 3.4 : -3.4;
        if (P._passSide && g < -18) P._passed = true;
        const want = P._passed ? 0 : P._passSide || 0;
        P._side += clamp(want - P._side, -0.04, 0.04);
      }
    };
    return P;
  },
  place(ctx, P) {
    const b = paceCar(ctx);
    const i = ctx.W(P.i0);
    const v = 0.85 * ctx.car.lineSpeed(i);
    // 시범 → 따라 하기 → 재시도마다 감지선을 새로 판정해요.
    const rs = ctx.game.raceSys;
    if (rs && rs.drs) {
      rs.drs.reset();
      for (const e of [rs.me, ...rs.bots]) e.drsIn = false;
    }
    // DRS는 레이스 출발 뒤 15초부터 → 연습에선 레이스 시계를 그 뒤로
    if (ctx.race.time < 20) ctx.race.time = 20;
    if (ctx.race.clock != null && ctx.race.clock < 20) ctx.race.clock = 20;
    ctx.placeRolling(i, 0, v);
    P._side = 0;
    P._passSide = 0;
    P._passed = false;
    if (b) {
      placeBot(ctx, b, i + Math.round(Math.max(20, v * 0.55) / ctx.ds), v);
      // 감지선까지는 플레이어 앞 약 0.55초를 지켜 줌 (봇 차 가속이 더 좋으면 1초 밖으로 달아났음) → DRS ZONE부터는 계획 속도 ×0.95로 그냥 달림
      drivePace(ctx, b, () => 0.95, () => (ctx.car.trackInfo && P.dist(ctx.car.trackInfo.index) < P.dDet + 10 ? Math.max(14, Math.abs(ctx.car.speed) * 0.55) : null));
    }
  },
  cleanup: (ctx) => releasePace(paceCar(ctx)),
  task: () => `${t("from_the_detecting_line_the_vehicle")} <b>${t("in_less_than_1_second")}</b> ${t("open_the_wings_in_the_drs")}`,
  goals: [t("within_1_second_drs_possible"), t("wing_open"), t("do_not_close_with_a_brake"), t("catch_up")],
  cue: (P, id) => ({ close: 'throttle', detect: 'throttle', wait: 'throttle', open: 'throttle', zone: 'throttle' })[id],
  judge(ctx, P) {
    const rs = ctx.game.raceSys;
    const X = { armed: false, open: false, closedByBrake: false, gap0: null, gap1: null, respawn: false };
    const b = paceCar(ctx);
    const gap = () => (b && b.car.trackInfo && ctx.car.trackInfo ? P.dist(ctx.car.trackInfo.index) - P.dist(b.car.trackInfo.index) : null);
    return {
      step(dt, seen) {
        if (seen.includes('respawn') || seen.includes('fall')) return (X.respawn = true), 'end';
        if (!ctx.car.trackInfo) return null;
        const m = P.dist(ctx.car.trackInfo.index);
        const info = rs && rs.drsInfo ? rs.drsInfo() : null;
        if (info && info.me && info.me.armed) X.armed = true;
        if ((ctx.car.drs || 0) > 0.5) X.open = true;
        if (m > P.dZs && m < P.dZe - 60 && ctx.car.brk > 0.3) X.closedByBrake = true;
        if (X.gap0 == null && m >= P.dZs) X.gap0 = gap();
        X.gap1 = gap();
        if (m > P.end) return 'end';
        return null;
      },
      prog: () => [X.armed, X.open, X.open && !X.closedByBrake, X.gap0 != null && X.gap1 != null && X.gap1 > X.gap0 + 5],
      result() {
        const rows = [];
        rows.push(X.armed ? row('arm', 'ok', t("within_1_second_drs_possible"), t("it_was_less_than_1_second")) : row('arm', 'bad', t("within_1_second_drs_possible"), t("it_was_farther_from_the_vehicle")));
        rows.push(X.open ? row('open', 'ok', t("wing_open"), t("drs_is_open")) : row('open', X.armed ? 'meh' : 'bad', t("wing_open"), X.armed ? t("i_step_on_the_ground_until") : t("first_within_1_second_from_the")));
        rows.push(X.open && !X.closedByBrake ? row('keep', 'ok', t("do_not_close_with_a_brake"), t("i_opened_it_to_the_end")) : X.closedByBrake ? row('keep', 'bad', t("do_not_close_with_a_brake"), t("i_hit_the_brake_in_a")) : row('keep', 'meh', t("do_not_close_with_a_brake"), t("you_can_only_see_it_when")));
        const g = X.gap0 != null && X.gap1 != null ? X.gap1 - X.gap0 : null;
        rows.push(g != null && X.gap1 > 2 ? row('pass', 'ok', t("catch_up"), t("overtaking_catch_up_with_m", { v0: Math.round(g) })) : g != null && g > 5 ? row('pass', 'ok', t("catch_up"), t("i_caught_up_with_m", { v0: Math.round(g) })) : g != null && g > 0 ? row('pass', 'meh', t("catch_up"), t("i_only_caught_up_with_the", { v0: Math.round(g) })) : row('pass', 'bad', t("catch_up"), t("i_couldn_t_reduce_the_distance")));
        return { rows, respawn: X.respawn };
      },
    };
  },
};

// 10) 비행 루트 (그랑프리) ---------------------------------------------------
function botDemoDriver(ctx) {
  const { car, track, game } = ctx;
  const prof = car._lineProfile || (car.lineSpeed(0), car._lineProfile);
  let d = null, since = 30;
  return () => {
    if (!d) d = createBotDriver(car, track, prof, BOT_LEVELS.hard, 7, { pack: false });
    since += 1 / 60;
    return d.controls({ since, dt: 1 / 60, me: { progM: 0, lat: car.trackInfo ? car.trackInfo.lateral : 0 }, others: [], finished: false });
  };
}
RUN.fly = {
  demo: true,
  spot: (ctx) => (ctx.track.runway ? ctx.track.runway : null),
  intro: (ctx) => `
    <p>${t("grand_prix")} <b>${t("airstrip")}</b>${t("flight_mode_when_climbing_up")} <b>${t("about_94_km_h")}</b>${t("if_it_exceeds_take_off_to", { v0: ctx.K('climb') })} <b>${t("4_hooks")}</b>${t("after_passing_by")} <b>${t("landing_site")}</b>${t("get_off_on")}</p>
    ${steps([['①', t("hold_down_on_the_runway", { v0: ctx.kbd('throttle') })], ['②', t("take_off", { v0: ctx.K('climb') })], ['③', t("in_the_middle_of_the_hook", { v0: ctx.K('climb'), v1: ctx.K('dive') })], ['④', t("gently_on_the_landing_site")]])}
    ${why(`${t("in_flight_tilt_their_wings", { v0: ctx.kbd('left'), v1: ctx.kbd('right') })} <b>${t("large")}</b> ${t("turn_around_not_bending_right_away")} <b>${t("already")}</b> ${t("look_and_tilt_if_you_deviate")}`)}
    <p class="tut-tip">${t("if_you_aim_for_the_middle")}</p>`,
  plan(ctx) {
    const { N, ds, track, car } = ctx;
    const iRun = track.nearest(track.runway.start.pos).index % N;
    const P = { c: { num: 0, side: 1 }, N, ds, i0: ctx.W(iRun - Math.round(260 / ds)), vMin: 0, side: 1, turnKey: 'right', outKey: 'left', badge: t("demonstration_flight_route") };
    P.dist = (idx) => {
      const m = ctx.W(idx - P.i0) * ds;
      return m > track.length / 2 ? m - track.length : m;
    };
    P.st = { flown: false, landedT: 0 };
    const mo = (id, pulse) => ({ id, ts: 1, pulse });
    const M = { drive: mo('drive'), runway: mo('runway'), takeoff: mo('takeoff', { ts: 0.3, sec: 1.2 }), rings: mo('rings'), land: mo('land', { ts: 0.4, sec: 0.9 }) };
    P.momentAt = () => {
      if (car.flying) {
        P.st.flown = true;
        P.st.takeoffY ??= car.pos.y;
        // 착륙장 반경 220 m는 이륙 지점까지 포함했다. 마지막 고리를 지난 뒤에만 착륙 안내.
        const path = track.skyPath || [];
        const last = path[path.length - 2], end = path[path.length - 1];
        const pastRings = last && end && (car.pos.x - last.x) * (end.x - last.x) + (car.pos.z - last.z) * (end.z - last.z) > 0;
        const demo = ctx.game.tutorial?.stage === 'demo';
        // 자막 읽기 대기 중에도 물리는 조금 흐른다. 짧은 이륙 순간을 건너뛰지 않게 순서를 지킨다.
        if (demo && !P.st.takeoffShown) return M.takeoff;
        if (demo && !P.st.ringsShown) return M.rings;
        return pastRings ? M.land : car.pos.y > P.st.takeoffY + 2 || P.st.ring || P.st.ringsShown ? M.rings : M.takeoff;
      }
      if (P.st.flown) return M.land;
      return car.mode === 'fly' ? M.runway : M.drive;
    };
    P.strip = stripOf([['drive', t("on_the_runway")], ['runway', t("acceleration")], ['takeoff', t("take_off_2")], ['rings', t("4_hooks")], ['land', t("landing")]]);
    const T = ctx.kbd('throttle'), C = ctx.K('climb'), Dv = ctx.K('dive');
    P.texts = (id, coach) =>
      coach
        ? { drive: [t("towards_the_runway"), ''], runway: [t("hold_on_to", { v0: T }), t("if_it_is_over_94_km")], takeoff: [t("take_off_3", { v0: C }), ''], rings: [t("in_the_middle_of_the_ring"), t("above_below", { v0: C, v1: Dv })], land: [t("gently_on_the_landing_site"), ''] }[id]
        : {
            drive: [t("to_the_runway_entrance"), t("it_splits_on_this_road")],
            runway: [t("runway_flight_mode_hold_on", { v0: T }), t("it_can_fly_by_over_94")],
            takeoff: [t("take_off_3", { v0: C }), t("lift_the_rider")],
            rings: [t("in_the_middle_of_the_ring"), t("look_ahead_to_the_next_ring", { v0: C, v1: Dv })],
            land: [t("get_off_at_the_landing_site"), t("when_it_touches_the_ground_it")],
          }[id];
    P.driver = () => botDemoDriver(ctx);
    P.demoCtl = (c, cur) => {
      // 운전사는 물리 시간 1/60초마다 호출됨. 최소 이륙 구간을 유지해야
      // 시범 엔진의 읽기·멈춤(실제 시간 0.6초)이 다음 자막으로 취소되지 않는다.
      if (cur?.id === 'takeoff') P.st.takeoffShown = (P.st.takeoffT = (P.st.takeoffT || 0) + 1 / 60) >= 0.8;
      if (cur?.id === 'rings') P.st.ringsShown = true;
    };
    P.done = (m, dt) => P.st.flown && !car.flying && car.grounded && (P.st.landedT += dt || 1 / 60) > 0.6;
    P.end = 1e9;
    return P;
  },
  place(ctx, P) {
    P.st = { flown: false, landedT: 0, ring: 0 };
    ctx.placeRolling(P.i0, 0.9);
    P.st.y0 = ctx.car.pos.y;
  },
  task: (ctx) => `${t("take_off_from_the_runway", { v0: ctx.K('climb') })} <b>${t("4_hooks")}</b> ${t("landing_site_2")}`,
  goals: [t("take_off_2"), t("4_hooks"), t("in_the_sky_road"), t("landing")],
  cue: (P, id) => ({ drive: 'throttle', runway: 'throttle', takeoff: 'climb', rings: null, land: null })[id],
  judge(ctx, P) {
    const car = ctx.car;
    const nRings = (ctx.track.rings || []).length || 4;
    const X = { took: false, rings: 0, forced: false, landed: false, landT: 0, flewT: 0, groundT: 0, respawn: false };
    return {
      step(dt, seen) {
        if (seen.includes('respawn') || seen.includes('fall')) return (X.respawn = true), 'end';
        if (seen.includes('takeoff') || car.flying) X.took = true;
        for (const e of seen) if (e === 'ring') (X.rings++), (P.st.ring = X.rings);
        if (seen.includes('forceLand')) X.forced = true;
        if (car.flying) X.flewT += dt;
        if (X.took && !car.flying && car.grounded) {
          X.landT += dt;
          if (X.landT > 1.2) return (X.landed = true), 'end';
        } else X.landT = 0;
        if (!X.took) {
          X.groundT += dt;
          if (X.groundT > 22) return 'end';
        }
        return null;
      },
      prog: () => [X.took, X.rings >= nRings, X.took && !X.forced, X.landed],
      result() {
        const rows = [];
        rows.push(X.took ? row('take', 'ok', t("take_off_2"), t("takeoff_success")) : row('take', 'bad', t("take_off_2"), t("take_off_on_the_runway_by", { v0: ctx.K('climb') })));
        rows.push(X.rings >= nRings ? row('ring', 'ok', t("gory", { v0: nRings }), t("all_passed", { v0: X.rings })) : X.rings >= Math.ceil(nRings / 2) ? row('ring', 'meh', t("gory", { v0: nRings }), t("preview_the_next_ring_and_tilt", { v0: X.rings, v1: nRings })) : row('ring', 'bad', t("gory", { v0: nRings }), t("label_3", { v0: X.rings, v1: nRings })));
        rows.push(!X.took ? row('zone', 'bad', t("in_the_sky_road"), t("you_can_only_see_it_when_2")) : X.forced ? row('zone', 'bad', t("in_the_sky_road"), t("i_took_off_the_sky_and")) : row('zone', 'ok', t("in_the_sky_road"), t("i_followed_the_sky_well")));
        rows.push(X.landed && !X.forced ? row('land', 'ok', t("landing"), t("landing_smoothly")) : X.landed ? row('land', 'meh', t("landing"), t("i_got_off_forced_landing")) : row('land', 'bad', t("landing"), t("couldn_t_land")));
        return { rows, respawn: X.respawn };
      },
    };
  },
};

// 11) 배 물길 (바닷가, 카빙은 2026-11-15에 없앰) --------------------------------------------------------
RUN.boat = {
  demo: true,
  spot: (ctx) => ctx.spots.water,
  intro: (ctx) => `
    <p>${t("when_it_comes_in_contact_with_2")} <b>${t("ship")}</b>${t("it_s_okay_the_belly_glides")} <b>${t("large")}</b> ${t("go_back_so_the_curved_waterway")} <b>${t("before_entering")}</b> ${t("it_breaks_little_by_little")}</p>
    ${steps([['①', t("up_to_water_with", { v0: ctx.kbd('throttle') })], ['②', t("transformation_into_a_boat_automatic")], ['③', t("pre_break_before_baking")], ['④', t("straight_water_to_the_end_of", { v0: ctx.kbd('throttle') })]])}
    ${why(t("even_if_you_turn_the_steering"))}
    <p class="tut-tip">${t("a_place_where_the_water_swing")}</p>`,
  plan(ctx, wr) {
    const { N, ds, W, track, car } = ctx;
    const iw0 = W(Math.round(wr.t0 * N)), iw1 = W(Math.round(wr.t1 * N));
    const P = { c: { num: 0, side: 1 }, N, ds, i0: W(iw0 - Math.round(150 / ds)), vMin: 0, side: 1, turnKey: 'right', outKey: 'left', badge: t("demonstration_boat_waterway") };
    P.dist = (idx) => {
      const m = W(idx - P.i0) * ds;
      return m > track.length / 2 ? m - track.length : m;
    };
    P.dW0 = P.dist(iw0);
    P.dW1 = P.dist(iw1);
    P.end = P.dW1 + 50;
    // 물 구간 목표 시간: 배 속도 계획 합 × 1.1
    const prof = car._lineProfile || (car.lineSpeed(0), car._lineProfile);
    let tt = 0;
    for (let i = iw0, n = 0; n < W(iw1 - iw0); i = W(i + 1), n++) tt += ds / Math.max(5, prof.speed[i]);
    // 계획은 배 최고 속도로 바로 들어간다고 보지만 실제로는 물에 들어가며 속도가 붙어야 해서 ×1.2 + 1초 (시범 운전 16.7초 / 계획 13.5초)
    P.waterTarget = tt * 1.25 + 1; // 카빙을 없애며 1.2 → 1.25 (2026-11-15)
    const curv = ctx.line.curvature;
    // '굽은 곳' 기준: 이 물 구간에서 가장 많이 휜 곳의 45% 이상 (바닷가 물길은 반지름 90 m보다 완만함)
    let kMax = 0;
    for (let i = iw0, n = 0; n < W(iw1 - iw0); i = W(i + 1), n++) kMax = Math.max(kMax, Math.abs(curv[i]));
    const kTurn = Math.max(1 / 600, kMax * 0.45);
    const turning = () => {
      if (!car.trackInfo) return false;
      const i = car.trackInfo.index % N;
      for (let k = 0; k < Math.round(40 / ds); k++) if (Math.abs(curv[W(i + k)]) > kTurn) return true;
      return false;
    };
    const mo = (id, pulse) => ({ id, ts: 1, pulse });
    const MO = { shore: mo('shore'), splash: mo('splash', { ts: 0.35, sec: 1.0 }), straight: mo('straight'), turn: mo('turn', { ts: 0.35, sec: 1.1 }), out: mo('out') };
    P.momentAt = (m) => {
      if (m < P.dW0 - 15) return MO.shore;
      if (m > P.dW1) return MO.out;
      if (m < P.dW0 + 25) return MO.splash;
      return turning() ? MO.turn : MO.straight;
    };
    P.strip = stripOf([['shore', t("to_the_water")], ['splash', t("pear_transformation_2")], ['straight', t("straight_water")], ['turn', t("breaking_in_advance")], ['out', t("to_the_ground")]]);
    const T = ctx.kbd('throttle');
    P.texts = (id, coach) =>
      coach
        ? { shore: [t("hold_on_to", { v0: T }), ''], splash: [t("transform_into_a_boat"), t("continue_with", { v0: T })], straight: [t("straight_water_2"), ''], turn: [t("breaking_in_advance"), ''], out: [t("to_the_land"), ''] }[id]
        : {
            shore: [t("hold_on_to_the_sea", { v0: T }), t("when_it_comes_in_contact_with_3")],
            splash: [t("transform_into_a_boat"), t("do_not_remove_the_accelerator_from")],
            straight: [t("straight_water_to_the_end", { v0: T }), t("the_handle_is_straight")],
            turn: [t("bend_pre_break"), t("the_boat_slides_sideways_and_turns")],
            out: [t("when_you_get_to_the_ground"), ''],
          }[id];
    P.driver = () => lineDriver(ctx.game, { look: 0.16 });
    P.demoCtl = (c, cur) => {
      c.brake = 0;
      c.throttle = 1;
    };
    return P;
  },
  place(ctx, P) {
    ctx.placeRolling(P.i0, 0.8, 18);
  },
  task: () => t("cut_the_curved_water_in_advance"),
  goals: [t("transformed_into_a_ship"), t("water_section_time"), t("don_t_sink")],
  cue: (P, id) => ({ shore: 'throttle', splash: 'throttle', straight: 'throttle', turn: 'throttle', out: 'throttle' })[id],
  judge(ctx, P) {
    const car = ctx.car;
    const X = { boat: false, tIn: null, tOut: null, t: 0, sink: false, respawn: false };
    return {
      step(dt, seen) {
        X.t += dt;
        if (seen.includes('sink')) X.sink = true;
        if (seen.includes('respawn') || seen.includes('fall')) return (X.respawn = true), 'end';
        if (car.mode === 'boat' || seen.includes('autoBoat')) {
          X.boat = true;
          if (X.tIn == null) X.tIn = X.t;
        }
        if (X.boat && X.tOut == null && car.mode !== 'boat' && car.grounded) X.tOut = X.t;
        if (!car.trackInfo) return null;
        const m = P.dist(car.trackInfo.index % P.N);
        if (m > P.end) return 'end';
        return null;
      },
      prog: () => [X.boat, X.tOut != null && X.tOut - X.tIn <= P.waterTarget, X.boat && !X.sink],
      result() {
        const rows = [];
        rows.push(X.boat ? row('boat', 'ok', t("transformed_into_a_ship"), t("i_m_hungry_in_the_water")) : row('boat', 'bad', t("transformed_into_a_ship"), t("i_couldn_t_even_get_to")));
        const wt = X.tIn != null && X.tOut != null ? X.tOut - X.tIn : null;
        rows.push(wt == null ? row('time', 'bad', t("water_section_time"), t("i_couldn_t_cross_the_water")) : wt <= P.waterTarget ? row('time', 'ok', t("water_section_time"), t("seconds_target", { v0: t1(wt), v1: t1(P.waterTarget) })) : wt <= P.waterTarget * 1.12 ? row('time', 'meh', t("water_section_time"), t("seconds_target_before_baking_cut", { v0: t1(wt), v1: t1(P.waterTarget) })) : row('time', 'bad', t("water_section_time"), t("seconds_target", { v0: t1(wt), v1: t1(P.waterTarget) })));
        rows.push(!X.boat ? row('sink', 'bad', t("don_t_sink"), t("i_couldn_t_even_get_to")) : X.sink || X.respawn ? row('sink', 'bad', t("don_t_sink"), t("it_has_subsided_continue_the_accelerator")) : row('sink', 'ok', t("don_t_sink"), t("i_crossed_over_to_the_end")));
        return { rows, respawn: X.respawn };
      },
    };
  },
};

// 시험 전용: 깔끔한 한 바퀴 (S 라이선스) ------------------------------------------
RUN.lap = {
  demo: false,
  standing: true,
  spot: (ctx) => (ctx.line ? { lap: true } : null),
  intro: (ctx, s, target) => `
    <p>${t("from_the_starting_signal")} <b>${t("one_lap")}</b>${t("without_a_return_the_lawn_is", { v0: ctx.K('respawn') })} <b>${fmt(target)}</b> ${t("if_you_get_inside_you_pass")}</p>
    ${steps([['①', t("start_when_the_lights_go_out_2")], ['②', t("everything_i_learned_break_apex_escape")], ['③', t("no_lawn_or_return")], ['④', t("goal", { v0: fmt(target) })]])}
    <p class="tut-tip">${t("after_one_lap_the_report_card")}</p>`,
  target(ctx) {
    // 목표 = 이 차 레이싱 라인 속도 계획 시간 × 1.06 + 출발 3초 (계획 시간은 '완벽한 운전'이라 사람에게는 빡빡함)
    const prof = ctx.car._lineProfile || (ctx.car.lineSpeed(0), ctx.car._lineProfile);
    let t = 0;
    for (let i = 0; i < ctx.N; i++) t += ctx.ds / Math.max(5, prof.speed[i]);
    return Math.round((t * 1.06 + 3) * 10) / 10;
  },
  plan: (ctx) => ({ lap: true, end: 1e9, N: ctx.N, ds: ctx.ds, i0: 0, dist: () => 0, c: { num: 0, side: 1 }, side: 1 }),
  task: (ctx, P) => `${t("a_clean_round_goal")} <b>${fmt(P.target)}</b>`,
  goals: [t("completion_2"), t("without_a_comeback"), t("without_grass"), t("target_time")],
  judge(ctx, P) {
    const car = ctx.car, race = ctx.race;
    const X = { respawns: 0, offT: 0, time: null };
    return {
      step(dt, seen) {
        if (seen.includes('respawn') || seen.includes('fall')) X.respawns++;
        if (race.phase === 'racing' && (car.offK || 0) > 0.6 && car.grounded) X.offT += dt;
        if (race.lapTimes && race.lapTimes.length >= 1) return (X.time = race.lapTimes[0]), 'end';
        return null;
      },
      prog: () => [X.time != null, X.respawns === 0, X.offT < 1, X.time != null && X.time <= P.target],
      result() {
        const rows = [];
        rows.push(X.time != null ? row('done', 'ok', t("completion_2"), t("one_lap_2", { v0: fmt(X.time) })) : row('done', 'bad', t("completion_2"), t("i_couldn_t_finish_one_lap")));
        rows.push(X.respawns === 0 ? row('resp', 'ok', t("without_a_comeback"), t("i_ran_without_a_comeback")) : row('resp', 'bad', t("without_a_comeback"), t("return", { v0: X.respawns })));
        rows.push(X.offT < 1 ? row('off', 'ok', t("without_grass"), t("grass_seconds", { v0: t1(X.offT) })) : X.offT < 3 ? row('off', 'meh', t("without_grass"), t("grass_seconds_in_1_second", { v0: t1(X.offT) })) : row('off', 'bad', t("without_grass"), t("grass_seconds", { v0: t1(X.offT) })));
        rows.push(X.time == null ? row('time', 'bad', t("target_time"), '—') : X.time <= P.target ? row('time', 'ok', t("target_time"), `${fmt(X.time)} ≤ ${fmt(P.target)}`) : X.time <= P.target * 1.03 ? row('time', 'meh', t("target_time"), t("target_is_not_enough", { v0: fmt(X.time), v1: fmt(P.target), v2: t1(X.time - P.target) })) : row('time', 'bad', t("target_time"), t("target", { v0: fmt(X.time), v1: fmt(P.target) })));
        return { rows, respawn: false };
      },
    };
  },
};

// ------------------------------------------------------------------ 작은 도우미 (HTML)
export function fmt(t) {
  if (t == null || !isFinite(t)) return '—';
  const m = Math.floor(t / 60), s = t - m * 60;
  return `${m}:${s.toFixed(2).padStart(5, '0')}`;
}
function steps(list) {
  return `<div class="ac-steps">${list.map(([n, t]) => `<div><span>${n}</span><em>${t}</em></div>`).join('')}</div>`;
}
function why(html) {
  return `<div class="ac-why"><b>${t("the_car_moves_like_this")}</b><p>${html}</p></div>`;
}
