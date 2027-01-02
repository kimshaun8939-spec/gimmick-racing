// 「깨어나기」: 평범하게 달리는 것 위에 얹은 규칙. 코너를 부딪히지 않고 돌 때마다 차가 깨어나고(0~3단계), 깨어난 만큼 계속 빠름
//  모았다가 쓰는 버튼이 없음. 크게 부딪히면 한 단계 잠듦. 빨라질수록 코너에서 미끄러져야 돌 수 있어서 저절로 어려워짐. 상대도 똑같은 규칙
import { clamp, lerp, ease } from './core.js';

export const TOP = [0, 13, 26, 40]; // 단계마다 더 오르는 속도
const BEND = 0.2, SLIDE = 0.32, LOSE = 0.09, REST = 1.2; // 코너 1라디안을 돌 때, 드리프트로 모은 에너지 1만큼에, 이보다 세게 부딪히면 한 단계 잠듦, 잠든 뒤 다시 잠들지 않는 시간(초)
/** 깨어난 정도 w(0~3)를 플라즈마가 보이는 양으로: 단계가 바뀌면 모습도 바뀌게 energy.js의 경계(0.2 / 0.5 / 0.8)에 맞춤 */
const glow = (w) => w >= 3 ? 1 : w >= 2 ? 0.5 + 0.28 * (w - 2) : w >= 1 ? 0.2 + 0.28 * (w - 1) : 0.19 * w;

export const awake = (m) => ({
  ...m, key: m.id + '_wake', slam: true, fire: null, base: m, winLabel: '깨어난 횟수', marks: [1 / 3, 2 / 3], keys: ['◀ ▶', '드리프트', '점프'],
  how: [['A D', '조향 (공중에서도 돼요)'], ['Shift', '누른 채 꺾어 드리프트'], ['Space', '점프 (길게 누르면 더 높이)']],
  tip: '코너를 부딪히지 않고 돌 때마다 차가 깨어나고, 깨어난 만큼 계속 빨라져요. 드리프트로 돌면 더 빨리 깨어나요.', note: '크게 부딪히면 한 단계 잠들어요.' + (m.net ? ' 「에너지」라고 적힌 길은 차가 깨어난 뒤에 닿아요.' : ''),
  build(G) {
    for (const t of G.home.net?.roads || [G.home]) { t.rails = []; t.gates = []; t.orbs = []; } // 곧은 길에서 줍는 것은 없음
    m.build.call(this, G); G.e = 0.1; G.fx.up = null;
    const bar = G.bar, cue = G.cue; G.bar = (e, left, min, dt, t) => bar((G.w ?? G.e * 2.4) / 3, 0, 0, dt, t); G.cue = (t) => cue.call(G, t.startsWith('W') ? '' : t);
  },
  /** 부딪힘 (k 세기). 잠든 바로 뒤에는 또 잠들지 않음 */
  guard(G, k) { if (k < LOSE || G.t < (G.rest || 0) || !(G.w >= 1)) return false; G.w -= 1; G.rest = G.t + REST; G.sound.tone(520, 150, 0.4, 0.1, 'triangle'); return false; },
  step(G, dt, c) {
    G.w ??= Math.min(1, G.e * 2.4); const s = G.st, was = Math.floor(G.w), falls = G.falls || 0, s0 = s.s, t = G.track; G.e = 0.5; // 드리프트로 모은 양과 점프에 든 양을 재려고 가운데에서 시작
    m.step.call(this, G, dt, c); const d = G.e - 0.5, n = Math.floor(G.w); if ((G.falls || 0) > falls) G.w = Math.max(0, G.w - 1);
    if (d < 0) G.w = Math.max(n, G.w + d); // 점프는 다음 단계로 가던 것만 조금 쓰고, 깨어난 단계는 그대로
    else if (G.t > (G.rest || 0)) { const k = t.curv(s.s); G.w = Math.min(3, G.w + d * SLIDE + (!G.air && t === G.track && Math.abs(k) > 0.0045 ? Math.abs(k) * Math.max(0, s.s - s0) * BEND : 0)); }
    const now = Math.floor(G.w); if (now > was) { G.wins++; G.boost = Math.max(G.boost, 0.45 + 0.1 * now); G.fx.fire(now / 3); G.fx.flash = 0.3; const f = [0, 440, 554, 659][now]; G.sound.tone(f / 2, f, 0.3, 0.1, 'triangle'); G.sound.tone(f * 1.5, f * 2, 0.45, 0.05); if (G.main && !G.told?.[now]) { (G.told ||= [])[now] = 1; G.say(['', '차가 깨어났어요', '더 깨어났어요', '완전히 깨어났어요'][now], 'good'); } }
    G.e = glow(G.w); G.burn = now === 3 ? (G.burn || { t: 1, T: 1e6, e: 0.4 }) : null; G.player.view.open = now / 3;
  },
  /** 깨어난 만큼의 속도로 저절로 다가감 */
  burst(G, dt) { const s = G.st, T = G.car.tune, n = Math.floor(G.w || 0), top = T.base + TOP[n] * T.top; if (s.v < top) { if (n) s.v += Math.min(13, (top - s.v) * 1.3) * (G.dir ? 0.45 : 1) * dt; } else s.v -= (s.v - top) * 0.7 * dt; },
  auto(G) { const o = m.auto.call(this, G); if (!G.main && o.act && G.skip && G.w < 2) { const i = G.track.turns.findIndex((t) => G.st.s < t.s1 + 20); if (G.track.turns[i]?.R > 110 && G.skip(i + 50)) o.act = false; } return o; }, // 서툰 상대일수록 느릴 때 드리프트를 놓치는 코너가 있음
});
