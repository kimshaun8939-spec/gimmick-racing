// 새 규칙 「벽차기」: W가 없음. 에너지를 품고 벽이나 다른 차에 제대로 부딪히면 부딪힌 세기만큼 터지며 튕겨 나감
//  스치면(벽 쪽 속도 HARD보다 느리면) 그냥 긁히고, 에너지가 모자라면 그만큼 아픔. 달리기·드리프트·점프는 원래 방식 그대로
import * as THREE from 'three';
import { clamp, lerp, spot } from './core.js';
import { MIN, JUMP } from './energyMode.js';
import { FLOW, GLOW } from './gimmicks.js';

export const HARD = 18;
const FILL = 1.35, LAST = 1.6; // 곧은 길에서 줍는 것과 가속 문이 없는 만큼 드리프트로 더 모이고 더 오래감
/** 벽 쪽 속도 u로 부딪힐 때 다 받아 내는 데 드는 에너지 */
const need = (u) => clamp((u - 6) / 36, MIN, 1);
const turn = (G, th, x = 0) => { const s = G.st; return clamp((G.track.curv(s.s + s.v * 0.1) * s.v + (th + x - s.th) * 3.5) / Math.min(1, 66 / s.v), -1, 1); };

/** 벽에 비치는 에너지: 부딪힐 자리에 미리 모이고, 부딪히면 벽을 타고 퍼짐 */
class Mark {
  constructor(G) {
    this.u = { t: { value: 0 }, k: { value: 0 }, f: { value: 9 }, c: { value: new THREE.Color(G.car.color) } }; this.o = spot(); this.M = new THREE.Matrix4(); this.f = 9; this.k = 0;
    this.m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 1, 1).translate(0, 0.5, 0), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, ...GLOW, uniforms: this.u, vertexShader: 'varying vec2 v;void main(){v=vec2(uv.x*2.-1.,uv.y);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `varying vec2 v;uniform float t,k,f;uniform vec3 c;${FLOW}void main(){float hit=step(f,1.),r=length(vec2(v.x,v.y*.8)),n=n2(vec2(v.x*5.+t,v.y*3.-t*2.)),m=n2(vec2(v.x*13.-n*3.,v.y*6.-t*4.)),l=pow(1.-abs(2.*m-1.),5.);
        float pre=smoothstep(1.,.1,r+(n-.5)*.5)*(.35+.5*n+l)*k,w=f*1.15,ring=exp(-pow((r-w+(n-.5)*.35)/(.1+.16*f),2.))*(.5+l*1.3)*pow(1.-min(f,1.),1.3)*hit;float a=(pre+ring*1.5)*smoothstep(1.,.75,abs(v.x))*smoothstep(1.,.6,v.y);gl_FragColor=vec4(c*a*1.25+vec3(1.)*l*a*.35,min(.85,a*.8));}` }));
    this.m.matrixAutoUpdate = false; this.m.frustumCulled = false; this.m.renderOrder = 3; G.scene.add(this.m);
  }
  place(t, s, sg, w, h) { const o = t.place(clamp(s, 1, t.length - 1), sg * (t.W - 0.12), 0.05, this.o); this.M.makeBasis(o.fwd.clone().multiplyScalar(w), o.up.clone().multiplyScalar(h), o.right.clone()).setPosition(o.pos); this.m.matrix.copy(this.M); this.m.matrixWorldNeedsUpdate = true; }
  hit(G, sg, e) { this.f = 0; this.k = 0; this.sg = sg; this.e = e; }
  draw(G, dt) {
    this.f += dt * 1.7; const s = G.st, u = this.u; u.t.value = G.t % 1000; u.f.value = this.f; if (this.f < 0.9) { u.k.value = 0; this.m.visible = true; this.place(G.track, s.s + 1.5 - 20 * this.f * this.f, this.sg, 12 + 12 * this.e, 1.7 + 1.1 * this.e); return; } // 잠깐 차 옆을 따라오다 뒤로 빠짐
    const sg = Math.sign(s.th) || 1, side = Math.sin(s.th) * s.v, T = Math.abs(side) > 1 ? (sg * (G.track.W - 1.2) - s.x) / side : 9, ok = !G.air && T < 0.75 && G.t + T > (G.calm || 0) && Math.abs(side) > HARD && G.e >= MIN;
    this.k = lerp(this.k, ok ? clamp(Math.min(G.e, need(Math.abs(side))) * 1.3, 0.3, 1) * clamp((0.75 - T) * 4, 0, 1) : 0, Math.min(1, dt * 14)); u.k.value = this.k; this.m.visible = this.k > 0.01 || G.t < 0.1; if (ok) this.place(G.track, s.s + s.v * Math.cos(s.th) * Math.max(0, T) + 2, sg, 9 + 7 * this.k, 1.5 + 0.8 * this.k);
  }
}

export const slam = (m) => ({
  ...m, key: m.id + '_slam', slam: true, fire: null, base: m,
  how: [['A D', '조향 (공중에서도 돼요)'], ['Shift', '누른 채 꺾어 에너지 모으기'], ['벽', '에너지를 모은 채 세게 차면 튕겨 나가기'], ['Space', '에너지로 점프 (길게 누르면 더 높이)']],
  tip: '드리프트로 에너지를 모으고, 벽을 세게 차서 튀어 나가요. 스치기만 하거나 에너지가 모자라면 느려져요.', note: '다른 차에 부딪혀도 터져요.',
  build(G) {
    for (const t of G.home.net?.roads || [G.home]) { t.rails = []; t.gates = []; t.orbs = []; } // 곧은 길에서 줍는 것은 없음
    m.build.call(this, G); G.e = 0.4; G.mark = new Mark(G);
  },
  guard: () => false,
  /** 터뜨림: 쓴 만큼 빨라지고, 그 뒤는 원래 분출과 같음 */
  release(G, e) {
    const old = G.burn; m.burst.call(this, Object.assign(G, { e }), 0, { fireP: true }); G.burn.T = 3 * e * G.car.tune.last * LAST; G.st.v = Math.min(140, G.st.v); // 오래가는 시간은 쓴 만큼만 (잘게 나눠 차도 이득 없음)
    if (old && old.T - old.t > G.burn.T) G.burn = old;
  },
  step(G, dt, c) { const e = G.e, s = G.st; if (!G.air && Math.abs(s.x) > G.track.W - 1.25 && c.steer * s.x > 0) c = { ...c, act: false }; m.step.call(this, G, dt, c); if (G.dir && G.e > e) G.e = Math.min(1, e + (G.e - e) * FILL); },
  burst(G, dt) { m.burst.call(this, G, dt, {}); },
  /** 벽(sg 쪽)에 부딪힘. 터졌으면 true, 아니면 원래대로 긁힘 */
  wall(G, sg, bite) {
    const s = G.st, u = s.v * bite; if (G.t < (G.calm || 0)) { s.th = -sg * 0.05; return true; } if (u < HARD || G.e < MIN || G.air) return false;
    const full = need(u), e = Math.min(G.e, full), rest = G.e - e, q = e / full, th = s.th; this.release(G, e); G.e = rest;
    s.th = -sg * Math.min(0.34, Math.asin(bite) * 0.62) * (0.35 + 0.65 * q); s.nose = clamp(s.nose + th - s.th, -0.9, 0.9); s.v *= 1 - 0.4 * (1 - q); G.dir = 0; s.soft = 1; G.slams = (G.slams || 0) + 1; G.calm = G.t + 0.45; G.wallT = G.t + 0.3;
    G.mark?.hit(G, sg, e); G.sound.tone(96, 64, 0.16, 0.2); G.sound.tone(190, 640, 0.34, 0.08, 'triangle'); // 둔탁한 사고 소리 말고 튕기는 소리
    G.spark(G.car.color, Math.round(8 + 14 * e), sg); return true;
  },
  /** 두 차가 옆으로 세게 부딪힘: 에너지가 있는 차는 터지며 튕기고, 없는 차는 밀려남 */
  clash(a, b, dx) {
    const sd = Math.sign(dx) || 1, u = (a.st.v * Math.sin(a.st.th) - b.st.v * Math.sin(b.st.th)) * sd; if (a.t < (a.calm || 0) || b.t < (b.calm || 0)) return true; if (u < HARD) return false;
    for (const [g, side] of [[a, sd], [b, -sd]]) {
      const s = g.st, e = Math.min(g.e, need(u)), rest = g.e - e; g.calm = g.t + 0.45; if (e < MIN) { s.th = clamp(s.th - side * 0.16, -0.5, 0.5); s.v *= 0.95; if (g.main) g.say('에너지가 없어 밀렸어요', 'bad'); continue; }
      this.release(g, e); g.e = rest; const th = s.th; s.th = clamp(-side * Math.max(0.08, Math.abs(th) * 0.62), -0.34, 0.34); s.nose = clamp(s.nose + th - s.th, -0.9, 0.9); g.dir = 0; s.soft = 1; if (g.main) { g.say('들이받기!', 'good'); g.slams = (g.slams || 0) + 1; }
    }
    return true;
  },
  draw(G, dt) {
    const cue = G.cue, s = G.st; G.cue = () => {}; m.draw.call(this, G, dt); G.cue = cue; G.mark.draw(G, dt); s.soft = Math.max(0, (s.soft || 0) - dt * 2.2);
    const t = G.track.turns.find((t) => t.s0 > s.s - 5 && t.s0 - s.s < 75), r = G.track.ramps?.find((q) => q.route?.need && q.s - s.s > 0 && q.s - s.s < 60 && Math.abs(s.x - q.x) < q.half + 2);
    const side = -Math.sign(s.x) || 1, f = G.track.ramps?.find((q) => q.s - s.s > 75 && q.s - s.s < 230 && Math.sign(q.x) === side); // 이 벽을 차면 들어가는 길
    cue.call(G, G.air || G.dir ? '' : r && G.e >= JUMP ? 'Space 길게 점프' : G.slams > 5 ? '' : f && G.e >= 0.4 && !G.burn ? (side > 0 ? `왼쪽 벽을 차면 ${f.route.name}` : `오른쪽 벽을 차면 ${f.route.name}`) : G.t > 40 || G.slams > 2 ? '' : G.e >= 0.7 && !G.burn && !t ? (s.x > 0 ? '오른쪽 벽 차기 ▶' : '◀ 왼쪽 벽 차기') : t && G.e < 0.5 ? `Shift + ${t.sign > 0 ? 'D ▶' : '◀ A'}` : '');
  },
  /** 자동 운전: 코너마다 돌면서 모을지, 바깥 벽에 부딪혀 꺾을지 고름. 곧은 길이 길면 가까운 벽을 씀 */
  auto(G) {
    const o = m.auto.call(this, G), s = G.st, t = G.track; o.fire = false; if (G.air || o.jump || s.v < 50) { if (!G.air && s.v < 50) o.act = false; return o; }
    if (t.ramps?.some((q) => q.s + q.len > s.s && q.s - s.s < 190) || t.length - s.s < 160 && t !== G.home) return o;
    const ready = G.e > (G.style?.min ?? 0.7) && G.t > (G.calm || 0) + 0.3 && !(G.burn && G.burn.t < 0.5); if (G.dir ? G.e < 0.97 || Math.abs(t.curv(s.s + s.v * 0.5)) > 0.004 : !ready) return o;
    const k = t.curv(s.s + s.v * 0.55), on = Math.abs(t.curv(s.s)) > 0.0045, b = t.turns.find((q) => q.s0 > s.s);
    if (Math.abs(k) > 0.0045 && !on) { if (((b?.s0 | 0) * 7 % 10) / 10 < (G.style?.slam ?? 0.6)) G.go = -Math.sign(k); }
    else if (!on && (!b || b.s0 - s.s > s.v * 2.2)) G.go = s.x > 0 ? 1 : -1; else if (!G.dir && !G.go) return o;
    if (!G.go || !ready) { G.go = 0; return o; } return { ...o, act: false, steer: turn(G, G.go * 0.4) };
  },
});
