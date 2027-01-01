// 오로라 댐: 에너지 드리프트 전용 맵. 규칙은 energyMode.js 그대로, 도약대만 더함
import { lerp, ease, clamp } from './core.js';
import { energy } from './energyMode.js';
import { COURSE } from './damCourse.js';
import { buildDam } from './damWorld.js';

const GRAV = 34;
export const dam = {
  ...energy, id: 'dam', name: '오로라 댐', line: '댐 위를 길게 미끄러져 에너지를 모으고, 폭포를 뛰어넘어 발전소를 지나는 코스',
  track: COURSE, arrowColor: '#5fe9d0', world: buildDam,
  build(G) { energy.build.call(this, G); G.air = null; },
  step(G, dt, c) {
    const s = G.st, t = G.track, s0 = s.s;
    energy.step(G, dt, G.air ? { ...c, act: false } : c);
    const g = t.gaps.find((g) => s0 < g.s0 && s.s >= g.s0);
    if (g) { G.air = { y: t.height(g.s0 - 1), v: Math.max(7.5, s.v * t.slope(g.s0 - 4)), g }; G.sound.tone(260, 620, 0.5, 0.07, 'triangle'); }
    const a = G.air; s.air = !!a; s.noShadow = !!a && s.s < a.g.s1;
    if (!a) { s.pitch = lerp(s.pitch || 0, 0, ease(9, dt)); return; }
    a.v -= GRAV * dt; a.y += a.v * dt; s.h = a.y - t.height(s.s); s.roll *= 0.98;
    s.pitch = lerp(s.pitch || 0, clamp(a.v / s.v - t.slope(s.s), -0.3, 0.3) * 0.7, ease(6, dt));
    if (s.h > 0) return;
    if (s.s < a.g.s1) { s.h = 0; return; }
    s.h = 0; G.air = null; s.air = false; G.sound.tone(120, 46, 0.3, 0.28); for (const sd of [-1, 1]) G.spark('#ffe0a0', 12, sd);
  },
};
