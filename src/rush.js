import { t } from './i18n.js';
// 러시 게이지 (2026-12-25, 사용자 요청 "달릴수록 충전되고 사용하면 더 빨라지는 게이지"): 규칙과 봇 판단. 화면·소리는 rushFx.js, 값은 data/car.json "rush"
//   달리면 충전 (잘하면 더 빨리) × 기세(실수 없이 오래 달릴수록 ×1 → ×2). 키를 누르는 동안만 쓰고, 떼거나 브레이크를 밟으면 바로 멈추고 남은 것은 그대로.
//   코너를 빠져나온 직후(exit.window초)에 켜면 '완벽한 탈출': exit.time초 동안 더 세고 덜 닳음.
//   사람·봇 모두 같은 규칙·같은 세기 (봇은 botRush()로 언제 쓸지만 정함).
//   차마다 car.rush에 상태를 둠. car.js는 car.rush가 있을 때만 읽음 → 꺼진 방식에서는 물리가 예전과 똑같음.

const QS = new URLSearchParams((typeof location !== 'undefined' && location.search) || '');
export const RUSH_FORCED = QS.get('rush') === '1'; // 시험용으로 억지로 켬 → 기록은 저장하지 않음 (main.js canSaveRecords)

/** 켤지: 상대가 있는(=기록을 저장하지 않는) 레이스만. &rush=0 끔, &rush=1 억지로 켬 */
export function rushAllowed({ rivals, practice }) {
  return QS.get('rush') !== '0' && (RUSH_FORCED || (rivals && !practice && !QS.has('ghost')));
}

const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));

// ---------------------------------------------------------------- 충전원 표 (값은 car.json rush.rate / rush.hit)
// 계속 차는 것: 이름 → 지금 얼마나(0~1). 충전 = rate[이름] × 이 값 × 기세, %/초
const RATES = {
  drive: (e, s, R) => clamp(Math.abs(e.view.speed) / R.refSpeed),
  slip: (e) => e.draft || 0,
  side: (e, s) => (s.beside ? 1 : 0),
};
// 한 번에 차는 것: 사건 이름 → 세기(0~1). 충전 = hit[이름] × 세기 × 기세, %
//   코너 3박자(car.beatLog)가 있으면 그것을, 없으면 원래 에이펙스·코너 판정을 읽음 (둘 다 세지 않음)
const JUDGED = {
  apex: () => 1,
  apexPerfect: () => 1,
  corner: (c) => (c.clean ? clamp(0.6 + 0.2 * (c.chain - 1)) : c.goodExit ? 0.35 : 0),
};
// 기세가 깎이는 실수: 이름 → 몇 단계
const LOSSES = { bump: 1, off: 1, respawn: Infinity };

const LABEL = { pass: 'rush_src_pass', corner: 'rush_src_corner' };
// 에이펙스·코너 3박자·스침은 가운데 글자(beatView.js·racingLineFx.js)가 이름을 보여 주므로 여기서는 숫자만
export const rushLabel = (id) => (LABEL[id] ? t(LABEL[id]) : '');

// ---------------------------------------------------------------- 차 한 대의 상태 (car.rush)
class RushState {
  constructor(R) {
    this.R = R;
    this.count = this.perfect = 0;
    this.skill = null; // 봇이면 rush.bot[실력]
    this.reset();
  }
  reset() {
    this.active = false; // 쓰는 중 (fx가 읽음)
    this.k = 0; // 0~1 지금 세기 (켜질 때 짧게 차오름)
    this.gauge = 0; // 0~100
    this.clean = 0; // 실수 없이 달린 시간 (초)
    this.want = false; // 키를 누르고 있음 (브레이크 없이, 액셀을 밟고)
    this.fresh = true; // 다 쓰거나 비행한 뒤에는 키를 한 번 떼야 다시 켜짐
    this.ready = false; // 지금 자리에서 쓸 수 있음 (땅·물, 점프 근처 아님 …)
    this.open = 0; // 완벽한 탈출 창 남은 시간
    this.boostT = 0; // 완벽한 탈출 효과 남은 시간
    this.sinceExit = 99;
    this.beside = false;
    this.offT = this.lossCool = 0;
    this.lastBeat = null;
    this.hit = null; // 화면에 보일 마지막 보너스 { id, add, n }
    this.used = 0;
  }
  /** 기세 단계 0~4 */
  get level() {
    return Math.min(this.R.heat.steps.length - 1, Math.floor(this.clean / this.R.heat.every));
  }
  get mul() {
    return this.R.heat.steps[this.level];
  }
  /** car.update가 매 스텝: 지금 조작. 떼거나 브레이크면 그 자리에서 멈춤 */
  input(c) {
    this.want = !!c.rush && !(c.brake > 0.1) && c.throttle > 0.3;
    if (!c.rush) this.fresh = true;
    if (!this.want) this.stop();
  }
  stop() {
    this.active = false;
    this.k = this.boostT = 0;
  }
  /** 최고 속도 배수 m(슬립스트림·견인 등)에 러시를 더함. 모두 합쳐 topCap을 넘지 않게 (이미 넘었으면 그대로) */
  top(m, other = 1) {
    return Math.max(m, Math.min(m * (1 + this.R.topGain * this.k), this.R.topCap / other));
  }
  /** 속도 f를 dt초 동안 밀어 줌 (max까지) */
  shove(f, max, dt) {
    return this.k > 0 && f < max ? Math.min(max, f + this.push * dt) : f;
  }
  /** 밀어 주는 가속 (m/s²) */
  get push() {
    return this.R.accel * this.k * (this.boostT > 0 ? this.R.exit.power : 1);
  }
}

// ---------------------------------------------------------------- 봇: 언제 쓸지 (이 함수 하나에서만)
/**
 * @param s RushState (s.skill = car.json rush.bot[실력])
 * @param v { room: 이어서 쓸 수 있는 시간(직선이 끝나거나 같은 줄 앞차에 닿을 때까지, 초), straight: 남은 직선(초), ahead: 러시를 안 쓰는 앞차까지(m), exit: 코너를 빠져나온 뒤(초), clear: 앞이 막히지 않음 }
 */
export function botRush(s, v) {
  const B = s.skill;
  if (!B || !v.clear) return false;
  if (s.active) return v.straight > B.stop;
  const chase = v.ahead < B.chase; // 잡을 수 있는 앞차가 있으면 덜 모여도 씀
  return s.gauge >= (chase ? B.needChase : B.need) && v.room >= B.hold && v.exit >= B.react;
}

// ---------------------------------------------------------------- 레이스 전체
/**
 * o = { cfg(car.json rush), me, bots, all(), near(a, b), calm(ti) → 점프·루프 근처인지, level: 봇 실력 이름 }
 */
export function createRush(o) {
  const R = o.cfg;
  const local = [o.me, ...o.bots];
  for (const e of local) e.view.rush = e.rush = new RushState(R);
  for (const b of o.bots) b.rush.skill = R.bot[o.level] || R.bot.normal;

  const lose = (s, steps) => {
    if (steps !== Infinity && s.lossCool > 0) return;
    s.lossCool = R.heat.lossCool;
    s.clean = Math.max(0, (s.level - steps) * R.heat.every) || 0;
  };
  const gain = (s, id, k) => {
    const add = Math.min(100 - s.gauge, (R.hit[id] || 0) * k * s.mul);
    if (add <= 0) return;
    s.gauge += add;
    s.hit = { id, add, n: (s.hit?.n || 0) + 1 };
  };
  /** 차 사건 (car.events): 봇은 raceSystem, 나는 main.js handleEvents가 부름 */
  function note(e, events) {
    const s = e.rush;
    if (!s || e.finished) return;
    for (const ev of events) {
      if (LOSSES[ev]) lose(s, LOSSES[ev]);
      if (ev === 'respawn') s.stop();
      if (ev === 'corner') {
        s.open = R.exit.window;
        s.sinceExit = 0;
      }
      if (JUDGED[ev] && !e.view.beatLog && s.ready) gain(s, ev, JUDGED[ev](e.view.lastCornerInfo || {}));
    }
  }
  function readBeats(s, log) {
    const last = log[log.length - 1];
    if (!last || last === s.lastBeat) return;
    for (let i = log.lastIndexOf(s.lastBeat) + 1; i < log.length; i++) gain(s, log[i].kind, clamp(log[i].q));
    s.lastBeat = last;
  }

  /** 땅·물 위, 점프·저중력·루프·자석·피트·코스 밖이 아님 */
  const usable = (e) => {
    const c = e.view, ti = c.trackInfo;
    return !e.finished && !e.offMain && c.grounded && !c.flying && c.mode !== 'fly' && !c.magnet && c.up.y > 0.8 && !c.stalled
      && c.offK < 0.5 && !(c.pit && c.pit.phase !== 'road') && c.gravityScale() > 0.95 && !(ti && o.calm(ti));
  };

  // --- 추월·나란히: 0.1초마다 ---
  let pairT = 0;
  function pairs(time) {
    const list = o.all();
    for (const e of local) e.rush.beside = false;
    for (const e of local) {
      if (e.finished || e.offMain) continue;
      const side = e.rushSide || (e.rushSide = new Map());
      for (const y of list) {
        if (y === e || y.finished || y.offMain) continue;
        const d = o.near(e, y); // + = y가 앞
        const gap = Math.abs((y.lateral || 0) - (e.lateral || 0));
        if (Math.abs(d) < R.side.len && gap > R.side.min && gap < R.side.max && Math.abs(e.view.speed) > 15) e.rush.beside = true;
        const p = side.get(y) || { ahead: 0, d, at: -99 };
        const now = d > R.pass.gap ? 1 : d < -R.pass.gap ? -1 : p.ahead;
        if (p.ahead === 1 && now === -1 && Math.abs(d - p.d) < 12 && time - p.at > R.pass.cool && e.rush.ready) {
          p.at = time;
          gain(e.rush, 'pass', 1);
        }
        p.ahead = now;
        p.d = d;
        side.set(y, p);
      }
    }
  }

  function stepCar(e, dt) {
    const s = e.rush, c = e.view;
    s.ready = usable(e);
    s.open = Math.max(0, s.open - dt);
    s.sinceExit += dt;
    s.lossCool = Math.max(0, s.lossCool - dt);
    // 실수: 잔디에 잠깐 이상
    s.offT = c.grounded && c.offK > 0.5 && !c.runoff ? s.offT + dt : 0;
    if (s.offT > R.heat.offSec) {
      s.offT = 0;
      lose(s, LOSSES.off);
    }
    if (c.mode === 'fly' && s.want) s.fresh = false; // 이륙하려고 누른 키가 착륙 뒤 러시로 이어지지 않게
    if (c.beatLog && s.ready) readBeats(s, c.beatLog);
    // 켜고 끄기
    const on = s.want && s.ready && s.fresh && (s.active || s.gauge >= R.min);
    if (on && !s.active) {
      s.count++;
      s.boostT = s.open > 0 ? R.exit.time : 0;
      if (s.boostT) s.perfect++;
      s.open = 0;
    }
    if (!on) s.stop();
    s.active = on;
    if (on) {
      s.k = Math.min(1, s.k + dt / R.ramp);
      const use = (100 / R.fullSec) * (s.boostT > 0 ? R.exit.drain : 1) * dt;
      s.gauge = Math.max(0, s.gauge - use);
      s.used += use;
      s.boostT = Math.max(0, s.boostT - dt);
      if (s.gauge === 0) {
        s.fresh = false;
        s.stop();
      }
      return;
    }
    if (!s.ready || Math.abs(c.speed) < R.minSpeed) return;
    s.clean += dt;
    let rate = 0;
    for (const id in RATES) rate += R.rate[id] * RATES[id](e, s, R);
    s.gauge = Math.min(100, s.gauge + rate * s.mul * dt);
  }

  return {
    cfg: R,
    me: o.me.rush,
    note,
    reset() {
      for (const e of local) {
        e.rush.reset();
        e.rush.lastBeat = e.view.beatLog?.at(-1) ?? null;
        e.rushSide?.clear();
      }
      pairT = 0;
    },
    step(dt, time, racing) {
      if (!racing) {
        for (const e of local) e.rush.stop();
        return;
      }
      pairT += dt;
      if (pairT >= 0.1) {
        pairT = 0;
        pairs(time);
      }
      for (const e of local) stepCar(e, dt);
    },
    /** 시험용 */
    info: () => local.map((e) => ({ id: e.id, g: +e.rush.gauge.toFixed(1), mul: e.rush.mul, on: e.rush.active, n: e.rush.count, perfect: e.rush.perfect, used: +e.rush.used.toFixed(1) })),
  };
}
