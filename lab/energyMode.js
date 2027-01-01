// 에너지 드리프트: 미끄러지면 차에 에너지가 차오르고, 버튼을 누르면 모은 만큼 터뜨려 튀어 나감
import { clamp, lerp, ease, ribbon } from './core.js';
import { free, arrowTex, unlit } from './modes.js';
import { Energy } from './energy.js';

const DRAG = 0.15; // 끝까지 꺾고 미끄러질 때 1초에 잃는 속도 비율
export const MIN = 0.2; // 이만큼은 모여야 쓸 수 있음 (바의 흰 선)
/** 미끄러지지 않을 때 도는 빠르기: 길을 저절로 따라가거나 방향을 되돌리는 보정은 없음 */
const turnRate = (v) => Math.min(1, 66 / v);

/** 코너 바깥쪽에 도는 방향 화살표 */
export function arrows(G, track, color) {
  const m = unlit(color, { map: arrowTex(), transparent: true, side: 2 }); for (const t of track.turns) for (let s = t.s0 + 10; s < t.s1 - 20; s += 34) { const r = ribbon(track, s, s + 4, [0, 1], 0, m, 4), q = r.geometry.attributes, W = track.W; const o = { pos: r.position.clone(), up: r.position.clone(), right: r.position.clone(), fwd: r.position.clone() }; for (let i = 0; i < q.position.count; i++) { const h = q.uv.getX(i), f = q.uv.getY(i) - s / 4; track.place(s + f * 4, -t.sign * (W + 0.1), 1.4 + h * 3, o); q.position.setXYZ(i, o.pos.x, o.pos.y, o.pos.z); q.uv.setXY(i, h, f); } G.scene.add(r); }
}

export const energy = {
  id: 'energy', name: '에너지 드리프트 · 밤 도시', line: '건물 사이를 미끄러져 달리는 연습하기 좋은 코스', hero: true, theme: 'dusk',
  how: [['A D', '조향'], ['Shift', '굽이에서 꺾으면 에너지 (Space도)'], ['W', '모은 에너지 터뜨리기 (↑ 도 돼요)']],
  tip: '에너지가 아래 바의 흰 선을 넘으면 쓸 수 있어요. 파랑, 보라, 금빛 순서로 세지고, 셀수록 더 빨리 오래 튀어 나가요.',
  note: '미끄러지는 동안은 느려지고, 에너지는 굽이를 돌 때만 차요. 보라색부터는 벽에 부딪혀도 에너지가 대신 막아 줘요.', fire: '터뜨리기', act: '미끄럼', post: 'neon',
  track: { W: 15, bankK: 10, pieces: [[230], [170, 105], [70], [176, -110, 6], [124, 75], [40], [130, -80], [40], [250, 160, -6], [150], [152, -95], [40], [146, 90], [262, -170, 8], [130], [146, 90], [40], [124, -75], [200, 125, -8], [290]] },
  arrowColor: '#ffb45a',
  build(G) {
    G.st.v = 58; G.e = 0; G.dir = 0; G.burn = null; G.load = G.fill = 0; G.fx = new Energy(G.scene, G.player); G.fx.up = (lv) => { const f = lv === 3 ? 880 : 590; G.sound.tone(f, f * 1.5, 0.22, 0.07, 'triangle'); };
    arrows(G, G.track, this.arrowColor);
  },
  guard(G, k) { if (k < 0.05) return false; if (G.e < 0.5) { G.e *= 0.6; return false; } G.e = 0.12; G.fx.flash = 0.8; G.say('에너지가 막아 줬어요', ''); G.sound.tone(900, 180, 0.3, 0.12, 'triangle'); G.sparkAt(G.player.view.pos, '#8ff4ff', 34); return true; },
  step(G, dt, c) {
    const s = G.st;
    if (c.act && !G.dir && Math.abs(c.steer) > 0.25) { G.dir = Math.sign(c.steer); G.hop = 1; G.sound.tick(); }
    if (!c.act) G.dir = 0;
    let w; const into = c.steer * G.dir;
    if (G.dir) {
      w = G.dir * s.v / (into > 0 ? lerp(95, 50, into) : lerp(95, 340, -into));
      G.load = lerp(G.load, clamp(0.45 + 0.55 * into, 0.15, 1), ease(8, dt));
      const full = G.e >= 1; G.fill = clamp(G.dir * G.track.curv(s.s) * 90, 0, 1) * G.load; // 굽이 쪽으로 미끄러질 때만 참: 곧은 길에서 흔들면 속도만 잃음
      G.e = Math.min(1, G.e + Math.abs(w) * 0.4 * G.fill * dt); s.v -= s.v * DRAG * G.load * dt;
      if (!full && G.e >= 1) { G.fx.flash = 0.4; G.sound.tone(660, 1320, 0.35, 0.08, 'sine'); }
    } else { w = c.steer * turnRate(s.v); G.load = lerp(G.load, 0, ease(12, dt)); G.fill = 0; }
    this.burst(G, dt, c);
    G.hop = Math.max(0, (G.hop || 0) - dt * 5); s.h = 0.22 * Math.sin(Math.PI * G.hop);
    s.nose = lerp(s.nose, G.dir ? G.dir * (0.42 + 0.26 * into) : c.steer * 0.1, ease(G.dir ? 8 : 6, dt)); s.roll = lerp(s.roll, -G.dir * 0.05, ease(7, dt)); s.form = G.burn ? 'accel' : 'normal';
    free(G, dt, w, G.dir);
  },
  /** 모은 에너지 쓰기 */
  burst(G, dt, c) {
    const s = G.st;
    if (c.fireP) {
      if (G.e >= MIN) { const e = G.e; G.burn = { t: 0, T: 0.7 + 2.3 * e, e }; G.e = 0; G.fx.fire(e); G.boost = 1; G.wins++; s.v += 5 + 17 * e; G.sound.burst(e); G.sparkAt(G.player.view.pos, '#9ff6ff', Math.round(20 + 60 * e)); }
      else if (!G.burn) G.say('흰 선까지 더 모아야 해요', '');
    }
    if (G.burn) { const b = G.burn; b.t += dt; const top = 74 + 46 * b.e; if (s.v < top) s.v += (top - s.v) * 2.6 * dt; s.v += 2 * dt; G.boost = Math.max(G.boost, 0.35 + 0.5 * b.e * (1 - b.t / b.T)); if (b.t > b.T) G.burn = null; }
  },
  draw(G, dt) {
    // 쓰는 동안에는 남은 양이 차에 그대로 보임 (앞코부터 꺼져 가며 뒤로 빠져나감)
    const b = G.burn, left = b ? 1 - b.t / b.T : 0, level = Math.max(G.e, b ? b.e * left : 0);
    G.fx.update(level, G.dir && !b ? G.fill : 0, b ? (0.45 + 0.55 * b.e) * Math.min(1, 0.35 + left) : 0, dt, G.t); G.bar(G.e, b ? b.e * left : 0, MIN); G.sound.charge(level, b ? 0.8 * left : G.dir ? G.fill : 0);
    const t = G.track.turns.find((t) => t.s0 > G.st.s - 5 && t.s0 - G.st.s < 75);
    G.cue(G.t > 25 ? '' : G.e > 0.9 && !G.burn && !G.dir ? 'W 터뜨리기!' : t && !G.dir ? `Shift + ${t.sign > 0 ? 'D ▶' : '◀ A'}` : '');
  },
  auto(G) {
    const s = G.st, t = G.track, ka = t.curv(s.s + s.v * (G.dir ? 0.45 : 0.3)), k = t.curv(s.s), act = Math.abs(ka) > 0.0045 && (!G.dir || Math.sign(ka) === G.dir), d = Math.sign(ka) || 1;
    const fire = G.e > (G.t < 20 ? 0.45 : 0.9) && !act && !G.burn && Math.abs(t.curv(s.s + s.v)) < 0.004;
    if (!act) return { steer: clamp((t.curv(s.s + s.v * 0.1) * s.v + (clamp(-s.x * 0.03, -0.25, 0.25) - s.th) * 3.5) / turnRate(s.v), -1, 1), fire };
    const want = d * 6, w = k * s.v + clamp((want - s.x) * 0.04 - s.th, -1, 1) * 2.4, R = s.v / Math.max(0.05, w * d);
    return { act, steer: G.dir ? d * (R < 95 ? clamp((95 - R) / 45, 0, 1) : -clamp((R - 95) / 245, 0, 1)) : d };
  },
};
