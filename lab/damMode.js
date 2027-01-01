// 오로라 댐: 규칙은 energyMode.js 그대로, 여기에 도약대와 공중 날개를 더함
import { lerp, ease, clamp } from './core.js';
import { energy, MIN } from './energyMode.js';
import { Trail } from './energy.js';
import { COURSE } from './damCourse.js';
import { buildDam } from './damWorld.js';
import { Rings, limits } from './damSky.js';

const GRAV = 34, COST = 0.17, CLIMB = 0.13; // 날개를 편 동안 1초에 쓰는 에너지, 위로 오를 때 더 쓰는 양
export const dam = {
  ...energy, id: 'dam', name: '오로라 댐', line: '에너지를 모아 도약대에서 날개를 펴고, 굽이치는 길을 가로질러 나는 코스',
  how: [['A D', '조향'], ['Shift', '누른 채 꺾으면 에너지가 참, 공중에서는 빨리 내려오기'], ['W', '터뜨리기, 점프 중에는 날개 (누르면 위로)']],
  tip: '에너지가 바의 흰 선을 넘으면 쓸 수 있어요. 점프 중에 쓰면 날개가 펴지고, 빛 고리를 지나면 에너지가 다시 차요.', fire: '터뜨리기',
  track: COURSE, arrowColor: '#5fe9d0', world: buildDam,
  build(G) {
    energy.build.call(this, G); G.air = null; G.lim = limits(G.track); G.rings = new Rings(G.scene, G.track); G.flights = 0;
    G.tips = [new Trail(G.scene, 60, 0.75), new Trail(G.scene, 60, 0.75)]; G.v1 = G.player.view.pos.clone(); G.v2 = G.v1.clone();
  },
  step(G, dt, c) {
    const s = G.st, t = G.track, s0 = s.s, a = G.air;
    if (a?.wing) this.fly(G, dt, c); else energy.step(G, dt, a ? { ...c, act: false, fireP: false } : c);
    const g = t.gaps.find((g) => s0 < g.s0 && s.s >= g.s0);
    if (g && !a) { G.air = { y: t.height(g.s0 - 1), v: Math.max(7.5, s.v * t.slope(g.s0 - 4)), g }; G.sound.tone(260, 620, 0.5, 0.07, 'triangle'); }
    if (G.air) this.airborne(G, dt, c); else s.pitch = lerp(s.pitch || 0, 0, ease(9, dt));
    const r = G.rings.cross(s0, s); if (r && G.air) { r.t = 0; G.e = Math.min(1, G.e + 0.34); s.v += 7; G.boost = Math.min(1, G.boost + 0.45); G.fx.flash = 0.3; G.combo++; G.sound.good(G.combo); }
  },
  airborne(G, dt, c) {
    const s = G.st, t = G.track, a = G.air; s.air = true;
    if (c.fireP && !a.wing) {
      if (G.e >= MIN) { a.wing = true; a.t = G.t; a.v = Math.max(a.v, s.v * t.slope(s.s) + 9); G.burn = null; G.flights++; G.combo = 0; G.fx.fire(0.35); G.boost = 1; G.sound.burst(0.35); G.sound.tone(420, 1250, 0.45, 0.07, 'triangle'); }
      else G.say('날개를 펼 에너지가 모자라요', '');
    }
    if (a.wing) {
      G.e -= (COST + (c.fire ? CLIMB : 0)) * dt; a.v = lerp(a.v, s.v * t.slope(s.s) + (c.act ? -26 : c.fire ? 13 : -5), ease(c.act ? 7 : 3.6, dt));
      if (G.e <= 0) { G.e = 0; a.wing = false; G.sound.tone(700, 240, 0.3, 0.06, 'triangle'); }
    } else a.v -= GRAV * dt;
    a.y += a.v * dt; const road = t.height(s.s), top = G.lim.top(s.s); if (a.y > road + top) { a.y = lerp(a.y, road + top, ease(8, dt)); a.v = Math.min(a.v, s.v * t.slope(s.s)); }
    s.h = a.y - road; s.noShadow = s.s < a.g.s1 || Math.abs(s.x) > t.W;
    s.pitch = lerp(s.pitch || 0, clamp(a.v / s.v - t.slope(s.s), -0.3, 0.3) * (a.wing ? 1 : 0.7), ease(6, dt)); s.camFar = a.wing ? 1.5 : 0; if (!a.wing) s.roll *= 0.98;
    if (s.h > 0) return; s.h = 0; if (s.s < a.g.s1) { a.y = road; return; }
    G.air = null; s.air = false; s.noShadow = false; s.camFar = 0; G.sound.tone(120, 46, 0.3, 0.28); for (const sd of [-1, 1]) G.spark('#ffe0a0', 12, sd);
  },
  /** 날개를 편 동안: 몸을 기울여 돌고, 낮아질수록 길 위로 모임 */
  fly(G, dt, c) {
    const s = G.st, k = G.track.curv(s.s), sd = s.v * Math.cos(s.th) / (1 - k * s.x), w = c.steer * 1.8;
    s.s += sd * dt; s.th = clamp(s.th + (w - k * sd) * dt, -1.2, 1.2); s.x += s.v * Math.sin(s.th) * dt; s.latG = clamp(w * s.v, -30, 30);
    const lim = G.lim.side(s.s, s.h); if (Math.abs(s.x) > lim) { const g = Math.sign(s.x); s.x = lerp(s.x, g * lim, ease(9, dt)); if (s.th * g > 0) s.th = lerp(s.th, 0, ease(6, dt)); }
    if (s.v < 124) s.v += (124 - s.v) * 1.3 * dt; s.v += 1.6 * dt;
    G.dir = 0; G.hop = 0; G.load = lerp(G.load, 0, ease(12, dt)); s.nose = lerp(s.nose, c.steer * 0.08, ease(6, dt)); s.roll = lerp(s.roll, c.steer * 0.62, ease(5, dt)); s.form = 'fly';
  },
  draw(G, dt) {
    const s = G.st, v = G.player.view, a = G.air; v.wingE = G.e; energy.draw(G, dt); G.rings.update(dt, s.s);
    const gap = G.track.gaps.find((g) => g.s0 > s.s && g.s0 - s.s < 130);
    if (a) G.cue(!a.wing && G.e >= MIN ? 'W 날개 펴기' : a.wing && G.flights === 1 && G.t - a.t < 2.5 ? 'W 누르면 위로' : ''); else if (gap && G.e >= MIN && !G.dir) G.cue('점프한 뒤 W로 날개');
    const b = document.querySelector('#touch .a:last-child'), label = a ? '날개' : '터뜨리기'; if (b && b.textContent !== label) b.textContent = label;
    G.v2.crossVectors(v.fwd, v.up).normalize(); [1, -1].forEach((g, i) => { if (a?.wing) G.tips[i].push(G.v1.copy(v.pos).addScaledVector(v.up, 1.25).addScaledVector(v.fwd, -1.35).addScaledVector(G.v2, g * 4), G.v2, 0.09, 0.75, G.fx.tint(1, G.t * 0.9 + i)); G.tips[i].update(dt); });
  },
  auto(G) {
    const s = G.st, t = G.track, a = G.air, n = G.rings.next(s.s), gap = t.gaps.find((g) => g.s0 > s.s);
    if (!a?.wing) { const q = energy.auto(G), save = gap && gap.s0 - s.s < 620 && s.v > 60; if (a) return { steer: 0, fire: !G.noWing && G.e >= MIN && s.h > 3 }; if (save && !G.noWing) q.fire = false; return q; }
    if (!n || n.s - s.s > 260) return { act: true, steer: clamp((t.curv(s.s) * s.v + (clamp(-s.x * 0.03, -0.4, 0.4) - s.th) * 4) / 1.8, -1, 1) };
    const r = n, k = t.curv(s.s), sd = s.v / (1 - k * s.x), want = Math.atan2(r.x - s.x, Math.max(25, r.s - s.s)) * 1.25;
    return { steer: clamp((k * sd + (want - s.th) * 4) / 1.8, -1, 1), fire: s.h < r.h - 1 + 0.05 * (r.s - s.s) };
  },
};
