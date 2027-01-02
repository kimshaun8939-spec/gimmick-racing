// 에너지 두 가지. 메인(G.e): 드리프트로 모으고 W를 누르는 동안만 쓰며 빨라짐 / 서브(G.sub): 메인을 쓴 만큼 차고, E를 누르는 동안 순간 가속하거나 가득 찼을 때 톡 눌러 레벨을 올림
import { clamp, lerp, ease, ribbon } from './core.js';
import { free, arrowTex, unlit } from './modes.js';
import { Energy } from './energy.js';
import { buildCity } from './cityWorld.js';
import { forked } from './fork.js';

export const GRAV = 34, JUMP = 0.12; // 점프에 드는 에너지 (길게 누르면 JET초 동안 더 씀)
const JET = 0.5;
export const MIN = 0.1; // 이만큼은 모여야 쓰기 시작할 수 있음 (막대의 흰 선)
const MAIN = 2.8, SUB = 1.1, GIVE = 0.85; // 가득 찬 메인·서브를 다 쓰는 데 걸리는 초, 쓴 메인이 서브로 바뀌는 비율
const TAP = 0.2; // 서브가 가득일 때 이보다 짧게 누르면 레벨, 길게 누르면 가속
/** 쓰는 중인 세기를 이펙트 값으로: [차에 두른 양, 세기, 남은 정도] */
export const flame = (G) => { const b = G.burn; if (!b) return [G.e, 0, 0]; const left = b.sub ? 1 : Math.min(1, 0.3 + G.e); return [b.sub ? G.e : 0.35 + 0.65 * G.e, 0.5 + 0.5 * b.e, left]; };
/** 레벨: 가득 찬 서브를 다 써서 올림. 오를 때마다 평소 속도가 STEP씩, 가속 힘이 PUSH씩 세지고 차 모습이 바뀜 → 일찍 올릴수록 이득, 끝이 가까우면 순간 가속이 이득 */
export const TOP = 5; const STEP = 6, PUSH = 0.12;
export const BLOCK = 0.25; // 벽에 부딪힐 때 막는 데 쓰는 에너지 (스치면 덜 씀)
/** 에너지가 방출되며 막는 모습과 소리. k 쓴 정도 0~1 */
export function release(G, k) { G.fx.pulse?.fire(k, Math.abs(G.st.x) > G.track.W - 2 ? -Math.sign(G.st.x) : 0); G.fx.flash = 0.25 + 0.3 * k; G.sound.tone(130, 44, 0.34, 0.1 + 0.12 * k); G.sound.tone(360, 1250, 0.2, 0.03 + 0.05 * k, 'triangle'); }
/** 미끄러지지 않을 때 도는 빠르기: 길을 저절로 따라가거나 방향을 되돌리는 보정은 없음 */
export const turnRate = (v) => Math.min(0.9, 42 / v);
/** 드리프트: 차 머리가 가는 방향보다 안쪽으로 돌아간 각도(G.slip)가 곧 도는 힘. 각도는 무게가 있어서 천천히 생기고, 놓아도 잠깐 남아 미끄러지다 잡힘.
 *  DEEP 안쪽으로 끝까지 꺾은 각도, MID 핸들을 놓은 각도, OPEN 반대로 꺾어 편 각도, FLIP 이보다 펴졌을 때 계속 반대로 꺾으면 꼬리가 반대쪽으로 넘어감 */
const DEEP = 0.92, MID = 0.5, OPEN = 0.1, FLIP = 0.2;
/** 각도가 a일 때 도는 빠르기. 빠를수록 넓게 돎 → 급한 코너에서는 가속을 쉬는 편이 좁게 돎 */
const bite = (a, v, T) => 63 / T.turn * Math.sin(Math.min(a, 1.2)) / Math.sin(DEEP) * (63 / Math.max(v, 10)) ** 0.4;

/** 코너 바깥쪽에 도는 방향 화살표 */
export function arrows(G, track, color) {
  const m = unlit(color, { map: arrowTex(), transparent: true, side: 2 }); for (const t of track.turns) for (let s = t.s0 + 10; s < t.s1 - 20; s += 34) { const r = ribbon(track, s, s + 4, [0, 1], 0, m, 4), q = r.geometry.attributes, W = track.W; const o = { pos: r.position.clone(), up: r.position.clone(), right: r.position.clone(), fwd: r.position.clone() }; for (let i = 0; i < q.position.count; i++) { const h = q.uv.getX(i), f = q.uv.getY(i) - s / 4; track.place(s + f * 4, -t.sign * (W + 0.1), 1.4 + h * 3, o); q.position.setXYZ(i, o.pos.x, o.pos.y, o.pos.z); q.uv.setXY(i, h, f); } G.scene.add(r); }
}

export const energy = {
  id: 'energy', name: '밤 도시', line: '건물 사이를 미끄러져 달리는 연습하기 좋은 코스', hero: true, theme: 'dusk',
  how: [['A D', '조향'], ['Shift', '누른 채 꺾어 메인 에너지 모으기'], ['W', '누르는 동안 메인 에너지로 가속'], ['E', '서브로 순간 가속 (가득 차면 톡: 레벨 업)'], ['Space', '에너지로 점프 (길게 누르면 더 높이)']],
  tip: '드리프트로 메인 에너지를 모으고, W를 누르는 동안 써서 빨라져요. 메인을 쓰면 서브 에너지가 차요.',
  note: '서브가 가득 차면 E를 톡 눌러 레벨을 올리거나, 꾹 눌러 순간 가속에 쓸 수 있어요.', fire: '가속', act: '드리프트', jumpKey: '점프', post: 'neon',
  track: { W: 15, bankK: 10, pieces: [[230], [170, 105], [70], [176, -110, 6], [124, 75], [40], [130, -80], [40], [250, 160, -6], [150], [152, -95], [40], [146, 90], [262, -170, 8], [130], [146, 90], [40], [124, -75], [200, 125, -8], [290]] },
  arrowColor: '#ffb45a', world: buildCity,
  build(G) {
    G.st.v = G.auto ? 58 : 0; G.e = 0; G.dir = 0; G.burn = null; G.load = 0; G.slip = 0; G.swing = 0; G.skid = 0; G.air = null; G.jet = 0; G.fx = new Energy(G.scene, G.player, G.car.id, G.fxId); G.hold = 0; G.lv = 1; G.up = 0; G.sub = 0; G.tap = 0; G.rise = 0;
    arrows(G, G.track, this.arrowColor);
  },
  /** 부딪힘(k 세기)을 에너지로 막음: 세게 부딪히면 BLOCK만큼만 쓰고, 모자라면 있는 만큼만 막음 → 막은 비율 0~1 */
  guard(G, k) {
    const need = BLOCK * Math.min(1, k / 0.15), e = Math.min(G.e, need), q = e / need; if (q < 0.05) return 0;
    G.e -= e; release(G, e / BLOCK); if (q >= 1) G.say('에너지로 막았어요', ''); return q;
  },
  step(G, dt, c) {
    const s = G.st, T = G.car.tune, s0 = s.s; G.slip ??= 0; G.swing ??= 0;
    if (c.jumpP && !G.air && this.spend(G)) this.leap(G); if (G.air) c = { ...c, act: false };
    if (c.act && !G.dir && Math.abs(c.steer) > 0.25) { G.dir = Math.sign(c.steer); G.swing += 2.6 * G.dir; G.hold = 0; G.sound.tick(); } // 꼬리를 던지는 첫 힘
    if (!c.act) G.dir = 0;
    const into = c.steer * G.dir, old = G.slip;
    G.back = G.dir && into < -0.55 && G.slip * G.dir < FLIP ? (G.back || 0) + dt : 0;
    if (G.back > 0.14) { G.back = 0; G.dir = -G.dir; G.swing = 2.2 * G.dir; G.hold *= 0.5; G.sound.tick(); } // 좌우로 바로 이어 미끄러지기
    const goal = G.dir ? G.dir * (into > 0 ? lerp(MID, DEEP, into) : lerp(MID, OPEN, -into)) : 0, tail = G.dir ? [46, 9] : [100, 15];
    G.swing += ((goal - G.slip) * tail[0] - G.swing * tail[1]) * dt; G.slip += G.swing * dt;
    const a = Math.abs(G.slip), sg = Math.sign(G.slip), q = clamp(a / 0.22, 0, 1), deep = Math.min(1, a / DEEP), w = lerp(c.steer * turnRate(s.v) * (G.burn ? T.grip : 1), sg * bite(a, s.v, T), q);
    if (G.dir) {
      G.load = lerp(G.load, clamp(deep, 0.15, 1), ease(8, dt));
      const full = G.e >= 1, half = G.e >= MIN; G.e = Math.min(1, G.e + Math.abs(w) * (0.12 + 0.12 * G.load) * (1 + 1.9 * G.hold) * T.fill * dt); G.hold = Math.min(1, G.hold + dt / 1.6); // 많이 꺾을수록, 한 번에 길게 이어 갈수록 빨리 참
      if (!full && G.e >= 1) { G.fx.flash = 0.35; G.sound.tone(660, 1320, 0.35, 0.08, 'sine'); } else if (!half && G.e >= MIN) G.sound.tone(590, 880, 0.2, 0.06, 'triangle');
    } else { G.hold = Math.max(0, G.hold - dt * 3); G.load = lerp(G.load, 0, ease(12, dt)); if (Math.abs(old) > 0.16 && a <= 0.16 && G.slid > 0.5) { G.sound.tone(190, 80, 0.12, 0.1, 'triangle'); } } // 뒷바퀴가 다시 잡힘
    G.slid = a > 0.16 ? (G.slid || 0) + dt : 0; s.v -= s.v * T.drag * deep ** 2 * (s.v / 63) ** 2 * dt; // 옆으로 미끄러질수록, 빠를수록 많이 느려짐 = 브레이크 대신
    G.skid = G.air ? 0 : clamp((a - 0.12) / 0.6, 0, 1);
    this.use(G, dt, c);
    s.nose = G.slip + (G.lean = lerp(G.lean || 0, c.steer * 0.1 * (1 - q), ease(6, dt))); s.look = G.slip * 0.3;
    s.roll = lerp(s.roll, -w * 0.055 - G.swing * 0.02, ease(9, dt)); s.form = G.burn ? 'accel' : 'normal';
    free(G, dt, w, G.dir); this.hover(G, dt, c, s0);
  },
  /** 점프: 한 번 떠 있는 동안 한 번만 */
  spend(G) {
    if (G.leapt) return false; if (G.e < JUMP) { G.say('에너지가 조금 더 있어야 뛰어요', ''); return false; }
    G.e -= JUMP; G.leapt = true; G.jet = JET; G.dir = 0; G.fx.jump?.(0.6); G.sound.leap(); G.spark(G.car.color, 10, -1); G.spark(G.car.color, 10, 1); return true;
  },
  leap(G) { const s = G.st, t = G.track; G.air = { y: t.height(s.s) + 0.1, v: s.v * t.slope(s.s) + 14 }; },
  /** 누르고 있는 동안 에너지를 더 써서 받쳐 올리는 힘 */
  thrust(G, dt, c) { const on = c.jump && G.jet > 0 && G.e > 0; if (on) { G.jet -= dt; G.e = Math.max(0, G.e - 0.3 * dt); } else if (G.leapt) G.jet = 0; G.lift = lerp(G.lift || 0, on ? 1 : 0, ease(14, dt)); return on ? 38 : 0; },
  /** 길 위로 떠 있는 동안 (갈아타는 맵은 portMode.js의 fly) */
  hover(G, dt, c, s0) {
    const s = G.st, t = G.track, g = t.gaps.find((g) => s0 < g.s0 && s.s >= g.s0);
    if (g && !G.air) { G.air = { y: t.height(g.s0 - 1), v: Math.max(7.5, s.v * t.slope(g.s0 - 4)) }; G.sound.tone(260, 620, 0.5, 0.07, 'triangle'); }
    const a = G.air, hole = t.gaps.some((g) => s.s > g.s0 && s.s < g.s1); s.air = !!a; s.noShadow = !!a && hole;
    if (!a) { s.pitch = lerp(s.pitch || 0, 0, ease(9, dt)); return; }
    if (c.jumpP && !G.leapt && this.spend(G)) a.v = Math.max(a.v, 0) + 14;
    a.v += (this.thrust(G, dt, c) - GRAV) * dt; a.y += a.v * dt; s.h = a.y - t.height(s.s); s.roll *= 0.98;
    s.pitch = lerp(s.pitch || 0, clamp(a.v / s.v - t.slope(s.s), -0.3, 0.3) * 0.7, ease(6, dt));
    if (s.h > 0) return; s.h = 0; if (hole) return;
    this.touch(G, a.v - s.v * t.slope(s.s)); G.air = null; s.air = false;
  },
  /** 내려앉음 */
  touch(G, hit) { G.leapt = false; G.lift = 0; G.e = Math.min(1, G.e + clamp((-hit - 12) * 0.008, 0, 0.25)); // 떨어진 힘이 에너지로 돌아옴
    G.sound.tone(120, 46, 0.3, clamp(-hit / 90, 0.06, 0.28)); if (hit < -8) { G.fx.land?.(clamp(-hit / 30, 0.2, 1)); for (const sd of [-1, 1]) G.spark(G.car.color, 6, sd); } },
  /** 누르는 동안만 쓰고 떼면 바로 멈춤. W = 메인, E = 서브. 둘을 같이 쓰면 더 빠름 */
  use(G, dt, c) {
    const s = G.st, T = G.car.tune, lk = 1 + PUSH * (G.lv - 1), was = G.burn, pow = was?.e || 0; let sub = !!c.sub && G.subOn;
    G.spend = c.fire && (c.fireP ? G.e >= MIN : G.mainOn) && G.e > 0; if (c.fireP && !G.spend) G.say('드리프트로 메인 에너지를 모아요', '');
    if (c.subP) { if (G.sub >= 0.995 && G.lv < TOP) G.tap = TAP; else if (G.sub >= MIN) sub = true; else G.say('W로 메인 에너지를 쓰면 서브가 차요', ''); }
    if (G.tap > 0) { if (!c.sub) { G.tap = 0; this.levelUp(G); } else if ((G.tap -= dt) <= 0) sub = true; }
    sub = sub && G.sub > 0; if (c.upP) this.levelUp(G);
    if ((G.spend && !G.mainOn) || (sub && !G.subOn)) if (G.t - (G.lit ?? -9) > (sub && !G.subOn ? 0.5 : 1)) { G.lit = G.t; G.wins++; if (sub) { G.sound.tone(2600, 420, 0.16, 0.07, 'sawtooth'); G.sound.tone(160, 48, 0.28, 0.22); G.sound.tone(900, 1900, 0.7, 0.035, 'sine'); } else { G.fx.fire(0.5); G.sound.burst(0.3); } } // 톡톡 눌러도 이득은 없고, 번쩍임도 반복하지 않음
    G.mainOn = G.spend; G.subOn = sub;
    if (G.spend) { const d = Math.min(G.e, dt / (MAIN * T.last)); G.e -= d; G.sub = Math.min(1, G.sub + d * GIVE); if (G.sub >= 1 && !G.full) G.sound.tone(660, 1320, 0.3, 0.07, 'sine'); }
    if (sub) G.sub = Math.max(0, G.sub - dt / SUB); G.full = G.sub >= 1;
    if (G.spend || sub) { // 메인은 이어 쓸수록 세지고(0.9초), 서브는 처음부터 셈
      const e = Math.min(1, Math.max(pow, 0.2) + dt / 0.9), top = T.base + G.up + (G.spend ? (28 + 16 * e) * T.top : 0) + (sub ? 30 * T.top : 0);
      if (s.v < top) s.v += (top - s.v) * (sub ? 5.5 : 3.2) * lk * dt; else s.v -= (s.v - top) * 0.3 * dt; G.burn = { e: sub ? 1 : e, sub }; G.boost = Math.max(G.boost, sub ? 0.85 : 0.35 + 0.3 * e);
    } else { G.burn = null; if (!G.air) s.v -= Math.max(0, s.v - T.base - G.up) * 0.3 * dt; } // 떼면 평소 속도로 돌아옴
    G.up = lerp(G.up, STEP * (G.lv - 1), ease(4, dt)); if (G.rise > 0 && (G.rise -= dt) <= 0) { s.v += 16; G.fx.fire(0.5); G.boost = 1; G.sound.burst(0.4); } // 부품이 다 잠기면 튀어 나감
  },
  levelUp(G) {
    if (G.sub < 0.995 || G.lv >= TOP) return; G.sub = 0; G.lv++; G.rise = 1.5; G.say(`레벨 ${G.lv} · 평소 속도 ${[2, 1].map((k) => Math.round((G.car.tune.base + STEP * (G.lv - k)) * 3.6 * G.st.pace)).join(' → ')} km/h`, 'good');
    const f = 330 * 2 ** ((G.lv - 2) / 6); [1, 1.26, 1.5].forEach((k, i) => G.sound.tone(f * k, f * k * (1.02 + 0.3 * (i === 2)), 0.22 + 0.16 * i, 0.07, 'triangle'));
  },
  draw(G, dt) {
    const b = G.burn, [level, burn, left] = flame(G);
    G.fx.level = G.player.view.level = G.lv; G.fx.sub = !!b?.sub; G.fx.hold = G.hold; G.fx.lift = G.player.view.lift = G.lift || 0;
    G.fx.update(level, G.dir ? G.load : 0, burn, dt, G.t, left); if (G.fx.got > 0) G.sound.sip(level);
    const hit = G.fx.kit?.hit; if (hit) { G.sound.tone(hit > 1 ? 150 : 230, 70, 0.09, hit > 1 ? 0.13 : 0.08, 'square'); G.sound.tone(hit > 1 ? 1900 : 2500, 1300, 0.05, 0.03, 'triangle'); } // 철컥
    G.sound.skid?.(G.state === 'run' ? G.skid : 0, G.st.v); G.bar(G, MIN, dt); G.sound.charge(G.e, b ? 0.5 : G.dir ? G.load : 0);
    const t = G.track.turns.find((t) => t.s0 > G.st.s - 5 && t.s0 - G.st.s < 75);
    G.cue(G.full && G.lv < 3 && !G.burn?.sub && !G.dir ? 'E 톡 눌러 레벨 업' : G.t > 25 ? '' : t && !G.dir ? `Shift + ${t.sign > 0 ? 'D ▶' : '◀ A'}` : '');
  },
  /** 자동 운전: 남은 길이 길면 서브로 레벨을, 얼마 안 남았으면 순간 가속을. late = 이만큼 남으면 레벨을 그만 올림 (상대마다 다름) */
  choose(G) { const rest = 1 - (G.track.map?.(G.st.s) ?? G.st.s) / G.home.length, grow = G.lv < TOP && rest > (G.late ?? 0.25); return { up: grow && G.full, sub: !grow && G.sub > (G.subOn ? 0 : 0.5), fire: G.e > (G.mainOn ? 0 : rest < 0.08 ? MIN : 0.4) }; },
  auto(G) {
    const s = G.st, t = G.track, T = G.car.tune, hard = turnRate(s.v) / s.v, at = (q) => t.curv(s.s + s.v * q), fast = clamp((s.v - 62) / 45, 0, 1), ahead = Math.max(...[0.2, 0.4, 0.6, 0.85, 1.1].map((q) => Math.abs(at(q)))), ka = at(0.22 + 0.16 * fast), k = at(0.12), d = Math.sign(ka) || 1;
    const o = this.choose(G), act = Math.abs(ka) > hard * 0.72 || (!!G.dir && Math.abs(k) > hard * 0.6), go = ahead < (G.burn ? 0.0095 : hard), push = { fire: o.fire && go, sub: o.sub && go, up: o.up && go };
    const next = at(0.9), lane = Math.abs(next) > 0.01 ? -Math.sign(next) * (t.W - 4) * 0.7 : G.lane || 0; // 코너 앞에서는 바깥쪽에 섬
    if (!act) return { ...push, steer: clamp((at(0.1) * s.v + (clamp((lane - s.x) * 0.03, -0.25, 0.25) - s.th) * 3.5) / turnRate(s.v) / (G.burn ? T.grip : 1), -1, 1) };
    // 필요한 회전 → 필요한 미끄럼 각도 → 핸들
    const want = d * t.W * 0.3, road = k * s.v * Math.cos(s.th) / (1 - k * s.x), soon = s.th + (Math.sign(G.slip) * bite(Math.abs(G.slip), s.v, T) - road) * 0.16, w = (road + (clamp((want - s.x - s.v * Math.sin(s.th) * 0.2) * 0.035, -0.35, 0.35) - soon) * 3.2) * d, a = Math.asin(clamp(w / bite(DEEP, s.v, T) * Math.sin(DEEP), 0, 0.99));
    if (!G.dir && a >= 0.17) return { act, ...push, steer: d };
    if (a < 0.17) return { act: false, ...push, steer: clamp(w * d / turnRate(s.v), -1, 1) };
    return { act, ...push, steer: d * (a > MID ? clamp((a - MID) / (DEEP - MID), 0.02, 1) : clamp((a - MID) / (MID - OPEN), G.slip * d > 0.3 ? -0.9 : -0.5, 0)) };
  },
};
forked(energy, turnRate); // 갈림길에서 옆 길로 이어 타기
