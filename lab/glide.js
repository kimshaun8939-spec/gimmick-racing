// 둘째 후보 「나란히 달리기」: 플라즈마는 가까이에 밀어 낼 것이 있을 때만 차를 밂. 벽이나 다른 차 옆에 나란히 붙어 달리는 동안 에너지가 빛으로 이어지며 빨라지고, 떨어지면 멈추고 남은 에너지는 그대로
//  드리프트 중·공중·벽에 비비는 중에는 안 됨. 버튼 없음
import * as THREE from 'three';
import { clamp, lerp, spot } from './core.js';
import { FLOW, GLOW } from './gimmicks.js';
import { slam } from './slam.js';

const FAR = 5, FULL = 3.2, COST = 0.2, SOFT = 4.5; // 닿는 거리(차 옆면부터, m), 온전히 미는 거리, 1초에 쓰는 양, 벽으로 가는 각도를 눌러 주기 시작하는 거리
const FILL = 0.55, CAR = 8; // 드리프트로 모으는 배율(늘 가득 차 있지 않게), 옆 차와 이어지는 앞뒤 거리
const ease = (a, b, x) => { const u = clamp((x - a) / (b - a), 0, 1); return u * u * (3 - 2 * u); };
const pull = (gap) => ease(0.02, 0.25, gap) * (1 - ease(FULL, FAR, gap));
const turn = (G, th) => { const s = G.st; return clamp((G.track.curv(s.s + s.v * 0.1) * s.v + (th - s.th) * 3.5) / Math.min(1, 66 / s.v), -1, 1); };

/** 차와 벽(또는 옆 차) 사이를 잇는 빛: 길바닥 한 장 + 벽 한 장 */
class Link {
  constructor(G) {
    const c = new THREE.Color(G.car.color), N = 22; this.N = N; this.o = spot(); this.k = 0;
    this.m = [0, 1].map((w) => {
      const g = new THREE.PlaneGeometry(1, 1, N, 1); g.attributes.position.setUsage(THREE.DynamicDrawUsage);
      const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, ...GLOW, uniforms: { t: { value: 0 }, k: { value: 0 }, c: { value: c } }, vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
        fragmentShader: `varying vec2 v;uniform float t,k;uniform vec3 c;${FLOW}void main(){float n=n2(vec2(v.x*7.+t*5.,v.y*3.)),q=n2(vec2(v.x*15.+t*9.-n*2.,v.y*${w ? '5.' : '3.'}+n*2.)),l=pow(1.-abs(2.*q-1.),6.),e=smoothstep(0.,.25,v.x)*smoothstep(1.,.9,v.x),y=${w ? 'pow(1.-v.y,1.6)' : 'smoothstep(0.,.2,v.y)*(.45+.55*v.y)'};float a=(.28+.4*n+1.5*l)*e*y*k;gl_FragColor=vec4(c*a*1.3+vec3(1.)*l*e*y*k*.5,min(.8,a*.7));}` }));
      m.frustumCulled = false; m.renderOrder = 3; G.scene.add(m); return m;
    });
  }
  draw(G, dt) {
    const s = G.st, t = G.track, near = G.near; this.k += ((near?.on ? 0.55 + 0.45 * near.k : near ? 0.16 * near.k * Math.min(1, G.e * 4) : 0) - this.k) * Math.min(1, dt * 12); if (near) this.at = near; const at = this.at, show = this.k > 0.01 && at;
    for (const [w, m] of this.m.entries()) {
      m.visible = !!show && (!w || at.wall) || G.t < 0.1; m.material.uniforms.t.value = G.t % 1000; m.material.uniforms.k.value = this.k; if (!show) continue;
      const P = m.geometry.attributes.position, L = 9 + 15 * this.k, x1 = at.wall ? at.sg * (t.W - 0.1) : s.x + at.sg * (at.gap + 1.1), x0 = s.x + at.sg * 0.8;
      for (let i = 0; i <= this.N; i++) { const u = i / this.N, q = clamp(s.s + 2.4 - L * (1 - u), 1, t.length - 1); for (const j of [0, 1]) { const o = w ? t.place(q, at.sg * (t.W - 0.12), j ? 0.05 + (0.8 + 0.8 * this.k) * (0.4 + 0.6 * u) : 0.03, this.o) : t.place(q, j ? x1 : lerp(x1, x0, 0.3 + 0.7 * u), 0.08, this.o); const n = j * (this.N + 1) + i; P.setXYZ(n, o.pos.x, o.pos.y, o.pos.z); } }
      P.needsUpdate = true;
    }
  }
}

export const glide = (m) => {
  const base = slam(m); let root;
  return {
    ...base, key: m.id + '_glide', base: m, clash: undefined, release: undefined,
    how: [['A D', '조향 (공중에서도 돼요)'], ['Shift', '누른 채 꺾어 에너지 모으기'], ['벽', '벽 옆에 붙어 나란히 달리면 에너지로 빨라지기'], ['Space', '에너지로 점프 (길게 누르면 더 높이)']],
    tip: '코너에서 모은 에너지는 벽이나 다른 차 옆을 나란히 달릴 때 차를 밀어 줘요. 부딪히면 느려지고, 떨어지면 에너지는 그대로 남아요.', note: '다른 차 옆에 붙어도 돼요.',
    build(G) { root = G; base.build.call(this, G); G.mark.m.visible = false; G.link = new Link(G); },
    /** 에너지가 있으면 벽에 살짝 닿아도 빛이 받아 내서 벽을 따라감 (그만큼 에너지를 씀). 세게 박으면 그대로 부딪힘 */
    wall(G, sg, bite) { const c = bite * 0.5; if (bite > 0.3 || G.e < c || G.air) return false; G.e -= c; const s = G.st; s.nose = clamp(s.nose + s.th, -0.9, 0.9); s.th = -sg * 0.03; G.dir = 0; G.spark(G.car.color, 4, sg); return true; },
    /** 가장 가까운 밀어 낼 것 */
    beside(G) {
      const s = G.st, lim = G.track.W - 1.2, sg = Math.sign(s.x) || 1; let b = { wall: true, sg, gap: lim - Math.abs(s.x), k: 0 }; b.k = pull(b.gap);
      for (const g of root?.rivals?.all || []) if (g !== G && g.track === G.track && !g.air && !g.end && Math.abs(g.st.s - s.s) < CAR && Math.abs(g.st.x - s.x) > 1.9 && Math.abs(g.st.h - s.h) < 1.2) { const d = g.st.x - s.x, gap = Math.abs(d) - 2.05, k = pull(Math.max(0.25, gap)) * (1 - ease(CAR * 0.6, CAR, Math.abs(g.st.s - s.s))); if (k > b.k) b = { wall: false, sg: Math.sign(d), gap: Math.max(0, gap), k }; }
      return b;
    },
    burst(G, dt) {
      const s = G.st, lim = G.track.W - 1.2 - Math.abs(s.x); if (!G.air && G.e > 0.01 && lim < SOFT && s.th * s.x > 0) s.th *= Math.exp(-12 * (1 - lim / SOFT) * dt); // 벽으로 가는 각도만 빛이 미리 눌러 줌. 나가는 방향과 자리는 안 건드림
      const b = !G.air && !G.dir && !G.ramp && this.beside(G), on = !!b && b.k > (G.burn ? 0.05 : 0.15) && G.e > 0.005; G.near = b && b.k > 0.02 ? Object.assign(b, { on }) : null;
      if (on) {
        if (b.wall && s.th * b.sg > 0) s.th *= 1 - Math.min(1, 7 * (1 - ease(0.3, 1.8, b.gap)) * dt); // 가까울수록 벽과 나란해짐 (가운데로 밀지는 않음)
        if (!G.burn) { if (G.t - (G.offT ?? -9) > 0.7) { G.fx.fire(0.35 + 0.5 * G.e); G.sound.tone(210, 520, 0.35, 0.07, 'triangle'); } G.burn = { t: 0, T: 1, e: Math.max(0.55, G.e), on: 0 }; }
        const q = G.burn, T = G.car.tune, top = 74 + 46 * 0.95 * T.top; G.e = Math.max(0, G.e - COST * b.k / T.last * dt); if (s.v < top) s.v += (top - s.v) * 2.8 * b.k * dt; s.v += 1.5 * b.k * dt; q.e = Math.max(q.e, G.e); q.t = 1 - G.e / q.e; q.on = 0.2; G.boost = Math.max(G.boost, 0.3 + 0.3 * b.k); G.slams = (G.slams || 0) + b.k * dt; if (!b.wall) G.pal = (G.pal || 0) + dt;
      } else if (G.burn) { G.burn.on -= dt; if (G.burn.on < 0 || G.e < 0.01) { G.burn = null; G.offT = G.t; } }
    },
    draw(G, dt) {
      const cue = G.cue, s = G.st; let jump = ''; G.cue = (x) => { if (/Space/.test(x || '')) jump = x; }; m.draw.call(this, G, dt); G.cue = cue; G.link.draw(G, dt); const t = G.track.turns.find((t) => t.s0 > s.s - 5 && t.s0 - s.s < 75);
      cue.call(G, jump ? jump : G.air || G.dir || G.t > 50 || G.slams > 4 ? '' : t && G.e < 0.6 ? `Shift + ${t.sign > 0 ? 'D ▶' : '◀ A'}` : G.e > 0.3 && !G.near?.on && !t ? '벽 옆으로 붙기' : '');
    },
    /** 자동 운전: 코너에서는 모으고, 곧은 길에서는 가까운 벽(바깥으로 나온 쪽)에 붙음 */
    auto(G) {
      const o = m.auto.call(this, G), s = G.st, t = G.track; o.fire = false; if (G.air || o.jump || o.act || s.v < 50 || t.ramps?.some((q) => q.s + q.len > s.s && q.s - s.s < 190) || t === G.home && G.net?.roads.some((r) => r.route?.enter > s.s && r.route.enter - s.s < 190)) return o;
      if (G.e < 0.04 || G.style?.mid) { G.wsd = 0; return o; } const k = t.curv(s.s + s.v * 0.5), sg = G.wsd ||= Math.abs(k) > 0.003 ? -Math.sign(k) : Math.sign(s.x) || 1;
      return { ...o, steer: turn(G, clamp((sg * (t.W - 1.2 - (G.style?.gap ?? 1.3)) - s.x) * 0.05, -0.2, 0.2)) };
    },
    step(G, dt, c) { const e = G.e, s = G.st; if (!G.air && Math.abs(s.x) > G.track.W - 1.25 && c.steer * s.x > 0) c = { ...c, act: false }; m.step.call(this, G, dt, c); if (G.dir && G.e > e) G.e = Math.min(1, e + (G.e - e) * FILL); },
  };
};
