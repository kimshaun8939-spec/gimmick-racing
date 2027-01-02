// 에너지 드리프트: 미끄러지면 에너지가 모이고, 모은 것을 터뜨려 달리거나(W) 차 레벨 올리기(E)에 골라 씀
import { clamp, lerp, ease, ribbon } from './core.js';
import { free, arrowTex, unlit } from './modes.js';
import { Energy } from './energy.js';
import { buildCity } from './cityWorld.js';

export const GRAV = 34, JUMP = 0.12; // 점프에 드는 에너지 (길게 누르면 JET초 동안 더 씀)
const JET = 0.5;
export const MIN = 0.2; // 이만큼은 모여야 터뜨릴 수 있음 (막대의 흰 선)
/** 레벨: 가득 모은 에너지를 다 써서 올림. 오를 때마다 평소 속도가 STEP씩 빨라지고 차 모습이 바뀜 → 일찍 올릴수록 이득, 끝이 가까우면 터뜨리는 것이 이득 */
export const TOP = 5; const STEP = 3;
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
  how: [['A D', '조향'], ['Shift', '누른 채 꺾어 에너지 모으기'], ['W', '모은 에너지를 터뜨려 달리기'], ['E', '레벨 올리기 (에너지 가득)'], ['Space', '에너지로 점프 (길게 누르면 더 높이)']],
  tip: '드리프트로 에너지를 모아요. 모은 만큼 터뜨려 오래 빠르게 달리거나, 가득 모아 차 레벨을 올려 끝까지 더 빠르게 달릴 수 있어요.',
  note: '레벨은 일찍 올릴수록 이득이고, 터뜨리기는 추월할 때와 결승선 앞에서 좋아요.', fire: '터뜨리기', act: '드리프트', jumpKey: '점프', post: 'neon',
  track: { W: 15, bankK: 10, pieces: [[230], [170, 105], [70], [176, -110, 6], [124, 75], [40], [130, -80], [40], [250, 160, -6], [150], [152, -95], [40], [146, 90], [262, -170, 8], [130], [146, 90], [40], [124, -75], [200, 125, -8], [290]] },
  arrowColor: '#ffb45a', world: buildCity,
  build(G) {
    G.st.v = G.auto ? 58 : 0; G.e = 0; G.dir = 0; G.burn = null; G.load = 0; G.air = null; G.jet = 0; G.fx = new Energy(G.scene, G.player, G.car.id, G.fxId); G.hold = 0; G.lv = 1; G.up = 0;
    arrows(G, G.track, this.arrowColor);
  },
  /** 부딪힘(k 세기)을 에너지로 막음: 세게 부딪히면 BLOCK만큼만 쓰고, 모자라면 있는 만큼만 막음 → 막은 비율 0~1 */
  guard(G, k) {
    const need = BLOCK * Math.min(1, k / 0.15), e = Math.min(G.e, need), q = e / need; if (q < 0.05) return 0;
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
      const full = G.e >= 1, half = G.e >= MIN; G.e = Math.min(1, G.e + Math.abs(w) * (0.12 + 0.12 * G.load) * (1 + 1.9 * G.hold) * T.fill * dt); G.hold = Math.min(1, G.hold + dt / 1.6); // 많이 꺾을수록, 한 번에 길게 이어 갈수록 빨리 참
      s.v -= s.v * T.drag * G.load * dt;
      if (!full && G.e >= 1) { G.fx.flash = 0.35; G.sound.tone(660, 1320, 0.35, 0.08, 'sine'); } else if (!half && G.e >= MIN) G.sound.tone(590, 880, 0.2, 0.06, 'triangle');
    } else { G.hold = Math.max(0, G.hold - dt * 3); w = c.steer * turnRate(s.v) * (G.burn ? T.grip : 1); G.load = lerp(G.load, 0, ease(12, dt)); }
    this.burst(G, dt, c); this.raise(G, dt, c);
    G.hop = Math.max(0, (G.hop || 0) - dt * 5); s.h = 0.22 * Math.sin(Math.PI * G.hop);
    s.nose = lerp(s.nose, G.dir ? G.dir * (0.42 + 0.26 * into) : c.steer * 0.1, ease(G.dir ? 8 : 6, dt)); s.roll = lerp(s.roll, -G.dir * 0.05, ease(7, dt)); s.form = G.burn ? 'accel' : 'normal';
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
  /** 모은 에너지를 다 터뜨림: 많이 모을수록 오래, 더 빠르게. 쓰는 중에 또 터뜨리면 남은 것과 합쳐짐 */
  burst(G, dt, c) {
    const s = G.st, T = G.car.tune;
    if (c.fireP) { if (G.e >= MIN) { const e = G.e; G.e = 0; this.ignite(G, e); G.wins++; } else if (!G.burn) G.say('흰 선까지 더 모아야 해요', ''); }
    if (G.burn) { const b = G.burn; b.t += dt; const top = Math.max(74 + 46 * b.e * T.top, T.base + G.up + 10); if (s.v < top) s.v += (top - s.v) * 2.6 * dt; s.v += 2 * dt; G.boost = Math.max(G.boost, 0.35 + 0.5 * b.e * (1 - b.t / b.T)); if (b.t > b.T) G.burn = null; }
    else if (!G.air) s.v -= Math.max(0, s.v - T.base - G.up) * 0.16 * dt; // 다 쓰면 몇 초에 걸쳐 평소 속도로
  },
  ignite(G, k) { const T = G.car.tune, old = G.burn, e = Math.min(1, k + (old ? old.e * (1 - old.t / old.T) : 0)); G.burn = { t: 0, T: (0.7 + 2.3 * e) * T.last, e }; G.fx.fire(e); G.boost = 1; G.st.v += 5 + 17 * k * T.top; G.sound.burst(e); },
  /** 레벨 올리기 */
  raise(G, dt, c) {
    G.up = lerp(G.up, STEP * (G.lv - 1), ease(4, dt)); if (G.rise > 0 && (G.rise -= dt) <= 0) this.ignite(G, 0.3); // 부품이 다 잠기면 튀어 나감
    if (!c.upP) return;
    if (G.lv >= TOP) return G.say('가장 높은 레벨이에요', ''); if (G.e < 0.995) return G.say('에너지를 가득 채우면 레벨을 올릴 수 있어요', '');
    G.e = 0; G.lv++; G.rise = 1.7; G.say('레벨 ' + G.lv, 'good'); const f = 330 * 2 ** ((G.lv - 2) / 6); [1, 1.26, 1.5].forEach((k, i) => G.sound.tone(f * k, f * k * (1.02 + 0.3 * (i === 2)), 0.22 + 0.16 * i, 0.07, 'triangle'));
  },
  draw(G, dt) {
    const b = G.burn, left = b ? 1 - b.t / b.T : 0, level = Math.max(G.e, b ? b.e * left : 0);
    G.fx.level = G.player.view.level = G.lv; G.fx.hold = G.hold; G.fx.lift = G.player.view.lift = G.lift || 0;
    G.fx.update(level, G.dir ? G.load : 0, b ? (0.45 + 0.55 * b.e) * Math.min(1, 0.35 + left) : 0, dt, G.t, left); if (G.fx.got > 0) G.sound.sip(level);
    const hit = G.fx.kit?.hit; if (hit) { G.sound.tone(hit > 1 ? 150 : 230, 70, 0.09, hit > 1 ? 0.13 : 0.08, 'square'); G.sound.tone(hit > 1 ? 1900 : 2500, 1300, 0.05, 0.03, 'triangle'); } // 철컥
    G.bar(G.e, b ? b.e * left : 0, MIN, dt, G.t, G.lv); G.sound.charge(level, b ? 0.8 * left : G.dir ? G.load : 0);
    const t = G.track.turns.find((t) => t.s0 > G.st.s - 5 && t.s0 - G.st.s < 75);
    G.cue(G.e >= 0.995 && G.lv < TOP && G.lv < 3 && !G.dir ? 'E 레벨 올리기' : G.t > 25 ? '' : t && !G.dir ? `Shift + ${t.sign > 0 ? 'D ▶' : '◀ A'}` : '');
  },
  /** 자동 운전: 남은 길이 길면 가득 모아 레벨을, 얼마 안 남았으면 터뜨리기를. late = 이만큼 남으면 레벨을 그만 올림 (상대마다 다름) */
  choose(G) { const rest = 1 - (G.track.map?.(G.st.s) ?? G.st.s) / G.home.length, grow = G.lv < TOP && rest > (G.late ?? 0.25); return { up: grow && G.e >= 0.995, fire: !grow && G.e > (rest < 0.08 ? MIN : 0.5) && !G.burn }; },
  auto(G) {
    const s = G.st, t = G.track, ka = t.curv(s.s + s.v * (G.dir ? 0.45 : 0.3)), k = t.curv(s.s), act = Math.abs(ka) > 0.0045 && (!G.dir || Math.sign(ka) === G.dir), d = Math.sign(ka) || 1;
    const o = this.choose(G), open = !act && Math.abs(t.curv(s.s + s.v * 0.9)) < 0.004, up = o.up && open; if (!act) return { up, fire: o.fire && open, steer: clamp((t.curv(s.s + s.v * 0.1) * s.v + (clamp(((G.lane || 0) - s.x) * 0.03, -0.25, 0.25) - s.th) * 3.5) / turnRate(s.v) / (G.burn ? G.car.tune.grip : 1), -1, 1) };
    const want = d * 6, w = k * s.v + clamp((want - s.x) * 0.04 - s.th, -1, 1) * 2.4, R = s.v / Math.max(0.05, w * d);
    return { act, steer: G.dir ? d * (R < 95 ? clamp((95 - R) / 45, 0, 1) : -clamp((R - 95) / 245, 0, 1)) : d };
  },
};
