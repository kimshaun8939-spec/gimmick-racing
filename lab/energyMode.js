// 에너지 드리프트: 미끄러지면 차에 에너지가 차오르고, 버튼을 누르면 모은 만큼 터뜨려 튀어 나감
import { clamp, lerp, ease, ribbon } from './core.js';
import { free, arrowTex, unlit } from './modes.js';
import { Energy } from './energy.js';
import { Gimmicks } from './gimmicks.js';
import { buildCity } from './cityWorld.js';

export const GRAV = 34, JUMP = 0.12; // 점프에 드는 에너지 (길게 누르면 JET초 동안 더 씀)
const JET = 0.5;
export const MIN = 0.2; // 이만큼은 모여야 쓸 수 있음 (바의 흰 선)
/** 변신: 코너를 돌 때마다(미끄러지면 더) 차가 한 부분씩 펼쳐지고, 단계마다 평소 속도가 오름. 에너지와는 따로 */
const UP = [0, 4, 8, 12], BEND = 0.15, SLIDE = 0.25; // 단계마다 오르는 속도, 코너 1라디안에 차는 양(그냥/미끄러지며)
export function grow(G, s0, dt) {
  const s = G.st, k = Math.abs(G.track.curv(s.s)), was = Math.floor(G.w ||= 0); if (!G.air && k > 0.0045) G.w = Math.min(3, G.w + k * clamp(s.s - s0, 0, 2) * (G.dir ? SLIDE : BEND));
  const n = Math.floor(G.w); G.up = lerp(G.up || 0, UP[n], ease(2, dt)); G.player.view.stage = n; if (n <= was) return;
  G.fx.flash = 0.35; const f = [0, 440, 554, 659][n]; G.sound.tone(f / 2, f, 0.3, 0.1, 'triangle'); G.sound.tone(f * 1.5, f * 2, 0.45, 0.05); G.say(['', '차가 변신했어요', '한 번 더 변신했어요', '변신 끝! 가장 빨라요'][n], 'good');
}
export const BLOCK = 0.25; // 벽에 부딪힐 때 막는 데 쓰는 에너지 (스치면 덜 씀)
/** 에너지가 방출되며 막는 모습과 소리. k 쓴 정도 0~1 */
export function release(G, k) { G.fx.pulse?.fire(k, Math.abs(G.st.x) > G.track.W - 2 ? -Math.sign(G.st.x) : 0); G.fx.flash = 0.25 + 0.3 * k; G.sound.tone(130, 44, 0.34, 0.1 + 0.12 * k); G.sound.tone(360, 1250, 0.2, 0.03 + 0.05 * k, 'triangle'); }
/** 미끄러지지 않을 때 도는 빠르기: 길을 저절로 따라가거나 방향을 되돌리는 보정은 없음 */
const turnRate = (v) => Math.min(1, 66 / v);

/** 코너 바깥쪽에 도는 방향 화살표 */
export function arrows(G, track, color) {
  const m = unlit(color, { map: arrowTex(), transparent: true, side: 2 }); for (const t of track.turns) for (let s = t.s0 + 10; s < t.s1 - 20; s += 34) { const r = ribbon(track, s, s + 4, [0, 1], 0, m, 4), q = r.geometry.attributes, W = track.W; const o = { pos: r.position.clone(), up: r.position.clone(), right: r.position.clone(), fwd: r.position.clone() }; for (let i = 0; i < q.position.count; i++) { const h = q.uv.getX(i), f = q.uv.getY(i) - s / 4; track.place(s + f * 4, -t.sign * (W + 0.1), 1.4 + h * 3, o); q.position.setXYZ(i, o.pos.x, o.pos.y, o.pos.z); q.uv.setXY(i, h, f); } G.scene.add(r); }
}

export const energy = {
  id: 'energy', name: '밤 도시', line: '건물 사이를 미끄러져 달리는 연습하기 좋은 코스', hero: true, theme: 'dusk',
  how: [['A D', '조향'], ['Shift', '누른 채 꺾어 에너지 모으기'], ['W', '에너지를 터뜨려 튀어 나가기'], ['Space', '에너지로 점프 (길게 누르면 더 높이)'], ['E', '충격파로 앞차 늦추기']],
  tip: '드리프트로 모은 에너지를 터뜨려 달려요. 코너를 부딪히지 않고 돌수록 차가 변신하고, 평소 속도도 올라요.',
  note: '곧은 길에서는 초록 전류선을 따라가면 에너지가 차고, 에너지를 쓰면서 가속 문을 지나면 더 오래가요.', fire: '터뜨리기', act: '드리프트', jumpKey: '점프', post: 'neon',
  track: { W: 15, bankK: 10, pieces: [[230], [170, 105], [70], [176, -110, 6], [124, 75], [40], [130, -80], [40], [250, 160, -6], [150], [152, -95], [40], [146, 90], [262, -170, 8], [130], [146, 90], [40], [124, -75], [200, 125, -8], [290]] },
  arrowColor: '#ffb45a', world: buildCity,
  build(G) {
    G.st.v = G.auto ? 58 : 0; G.e = 0; G.dir = 0; G.burn = null; G.load = 0; G.air = null; G.jet = 0; G.fx = new Energy(G.scene, G.player, G.car.id, G.fxId); G.hold = 0; G.gim = new Gimmicks(G, G.home.net?.roads || [G.home]); G.fx.up = (lv) => { const f = lv === 3 ? 880 : 590; G.sound.tone(f, f * 1.5, 0.22, 0.07, 'triangle'); };
    arrows(G, G.track, this.arrowColor);
  },
  /** 부딪힘(k 세기)을 에너지로 막음: 세게 부딪히면 BLOCK만큼만 쓰고, 모자라면 있는 만큼만 막음 → 막은 비율 0~1 */
  guard(G, k) {
    const need = BLOCK * Math.min(1, k / 0.15), e = Math.min(G.e, need), q = e / need; if (k > 0.09 && G.w) G.w = Math.max(0, G.w - 1 + q); // 못 막은 만큼 변신도 풀림
    if (q < 0.05) return 0;
    G.e -= e; release(G, e / BLOCK); if (q >= 1) G.say('에너지로 막았어요', ''); return q;
  },
  step(G, dt, c) {
    const s = G.st, T = G.car.tune, s0 = s.s;
    if (c.jumpP && !G.air && this.spend(G)) this.leap(G); if (G.air) c = { ...c, act: false };
    if (c.act && !G.dir && Math.abs(c.steer) > 0.25) { G.dir = Math.sign(c.steer); G.hop = 1; G.hold = 0; G.sound.tick(); }
    if (!c.act) G.dir = 0;
    let w; const into = c.steer * G.dir;
    if (G.dir) {
      w = G.dir * s.v / (into > 0 ? lerp(T.r1, T.r0, into) : lerp(T.r1, 340, -into));
      G.load = lerp(G.load, clamp(0.45 + 0.55 * into, 0.15, 1), ease(8, dt));
      const full = G.e >= 1; G.e = Math.min(1, G.e + Math.abs(w) * (0.12 + 0.12 * G.load) * (1 + 1.9 * G.hold) * T.fill * dt); G.hold = Math.min(1, G.hold + dt / 1.6); // 많이 꺾을수록, 한 번에 길게 이어 갈수록 빨리 참
      s.v -= s.v * T.drag * G.load * dt;
      if (!full && G.e >= 1) { G.fx.flash = 0.4; G.sound.tone(660, 1320, 0.35, 0.08, 'sine'); }
    } else { G.hold = Math.max(0, G.hold - dt * 3); w = c.steer * turnRate(s.v) * (G.burn ? T.grip : 1); G.load = lerp(G.load, 0, ease(12, dt)); }
    this.burst(G, dt, c);
    G.hop = Math.max(0, (G.hop || 0) - dt * 5); s.h = 0.22 * Math.sin(Math.PI * G.hop);
    s.nose = lerp(s.nose, G.dir ? G.dir * (0.42 + 0.26 * into) : c.steer * 0.1, ease(G.dir ? 8 : 6, dt)); s.roll = lerp(s.roll, -G.dir * 0.05, ease(7, dt)); s.form = G.burn ? 'accel' : 'normal';
    free(G, dt, w, G.dir); grow(G, s0, dt); this.hover(G, dt, c, s0); G.gim.step(G, s0, dt);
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
  /** 모은 에너지 쓰기 */
  burst(G, dt, c) {
    const s = G.st;
    if (c.fireP) {
      if (G.e >= MIN) { const was = G.e, old = G.burn, e = Math.min(1, G.e + (old ? old.e * (1 - old.t / old.T) : 0)); G.burn = { t: 0, T: (0.7 + 2.3 * e) * G.car.tune.last, e }; G.e = 0; G.fx.fire(e); G.boost = 1; G.wins++; s.v += 5 + 17 * (old ? Math.min(e, was) : e) * G.car.tune.top; G.sound.burst(e); G.sparkAt(G.player.view.pos, G.car.color, Math.round(6 + 14 * e)); }
      else if (!G.burn) G.say('흰 선까지 더 모아야 해요', '');
    }
    if (G.burn) { const b = G.burn; b.t += dt; const top = 74 + 46 * b.e * G.car.tune.top; if (s.v < top) s.v += (top - s.v) * 2.6 * dt; s.v += 2 * dt; G.boost = Math.max(G.boost, 0.35 + 0.5 * b.e * (1 - b.t / b.T)); if (b.t > b.T) G.burn = null; }
  },
  draw(G, dt) {
    // 쓰는 동안에는 남은 양이 차에 그대로 보임 (앞코부터 꺼져 가며 뒤로 빠져나감)
    const b = G.burn, left = b ? 1 - b.t / b.T : 0, level = Math.max(G.e, b ? b.e * left : 0);
    G.fx.hold = G.hold; G.fx.sip = Math.max(G.sip || 0, G.drink || 0); G.fx.lift = G.player.view.lift = G.lift || 0; G.gim.draw(G, dt);
    G.fx.update(level, G.dir ? G.load : 0, b ? (0.45 + 0.55 * b.e) * Math.min(1, 0.35 + left) : 0, dt, G.t, left); if (G.fx.got > 0) G.sound.sip(level); G.bar(G.e, b ? b.e * left : 0, MIN, dt, G.t); G.sound.charge(level, b ? 0.8 * left : G.dir ? G.load : 0);
    const t = G.track.turns.find((t) => t.s0 > G.st.s - 5 && t.s0 - G.st.s < 75);
    G.cue(G.t > 25 ? '' : G.e > 0.9 && !G.burn && !G.dir ? 'W 터뜨리기!' : G.gim.orbsAhead(G)?.s0 > G.st.s && G.e >= JUMP && !G.air ? 'Space 점프' : t && !G.dir ? `Shift + ${t.sign > 0 ? 'D ▶' : '◀ A'}` : '');
  },
  /** 자동 운전: 공중 에너지 앞에서 뜀 */
  orbJump(G) { if (G.dodge > 0) return true; const o = G.gim.orbsAhead(G); return G.air ? (G.jet > JET - 0.16) : !!o && G.e >= JUMP && Math.abs(o.s0 - G.st.s) < G.st.v * 0.12; },
  auto(G) {
    const s = G.st, t = G.track, ka = t.curv(s.s + s.v * (G.dir ? 0.45 : 0.3)), k = t.curv(s.s), act = Math.abs(ka) > 0.0045 && (!G.dir || Math.sign(ka) === G.dir), d = Math.sign(ka) || 1;
    const aim = G.gim.aim(G), fire = G.e > (G.t < 20 || G.gim.gatesAhead(G) ? 0.45 : 0.9) && !act && !G.burn && Math.abs(t.curv(s.s + s.v)) < 0.004;
    const jump = this.orbJump(G); if (!act) return { jump, steer: clamp((t.curv(s.s + s.v * 0.1) * s.v + (clamp(((aim.k ? aim.x : G.lane || 0) - s.x) * (aim.k ? 0.06 : 0.03), -0.25, 0.25) - s.th) * 3.5) / turnRate(s.v) / (G.burn ? G.car.tune.grip : 1), -1, 1), fire };
    const want = d * 6, w = k * s.v + clamp((want - s.x) * 0.04 - s.th, -1, 1) * 2.4, R = s.v / Math.max(0.05, w * d);
    return { act, steer: G.dir ? d * (R < 95 ? clamp((95 - R) / 45, 0, 1) : -clamp((R - 95) / 245, 0, 1)) : d };
  },
};
