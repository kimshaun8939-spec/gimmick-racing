// 네온 항구: 옆으로 갈라졌다 합쳐지는 길(fork.js)과 도약대 지름길이 있는 맵. 달리기 규칙은 energyMode.js 그대로, 공중에서는 실제 위치로 날다가 아래 있는 길에 내려앉음
import { aimMat } from './fxJump.js';
import * as THREE from 'three';
import { lerp, ease, clamp } from './core.js';
import { energy, arrows, MIN, GRAV, turnRate } from './energyMode.js';
import { cross, guide, settle } from './fork.js';
import { buildNet, rampH } from './portCourse.js';
import { buildPort, SEA } from './portWorld.js';

const D = new THREE.Vector3(), Q = { s: 0, x: 0, h: 0 };
/** 길 위에서 본 세계 위치: s 거리, x 옆, h 높이 */
function locate(t, p) {
  let b = 1e18, i = 0; for (let k = 0; k < t.N; k += 8) { const d = (t.P[k].x - p.x) ** 2 + (t.P[k].z - p.z) ** 2; if (d < b) { b = d; i = k; } }
  let s = i * 2, f; for (let n = 0; n < 3; n++) { f = t.frame(s); D.subVectors(p, f.p); s += D.dot(f.t); } f = t.frame(s); D.subVectors(p, f.p);
  Q.s = s; Q.x = D.dot(f.r); Q.h = D.dot(f.u); return Q;
}
export const port = {
  ...energy, id: 'port', name: '네온 항구', line: '헤어핀을 돌거나 부두·골목·운하·배 위로 갈라지는 코스', world: buildPort, net: () => buildNet().main,
  tip: '길이 둘로 갈라지면 원하는 쪽으로 꺾기만 하면 돼요. 넓은 길은 드리프트하기 좋고, 좁은 길은 짧아요.', arrowColor: '#ff8a5c',
  how: [['A D', '조향 (공중에서도 돼요)'], ['Shift', '누른 채 꺾어 메인 에너지 모으기'], ['W', '누르는 동안 메인 에너지로 가속'], ['E', '서브로 순간 가속 (가득 차면 톡: 레벨 업)'], ['Space', '에너지로 점프 (길게 누르면 더 높이)']],
  build(G) {
    energy.build.call(this, G); G.net = G.home.net; G.e = 0.35; G.air = null; G.ramp = null; G.took = []; G.dist = 0; G.plan = ['dock', 'lift', 'ship'];
    for (const r of G.net.roads.slice(1)) arrows(G, r, this.arrowColor);
    G.aim = new THREE.Mesh(new THREE.RingGeometry(0.6, 2.2, 48, 3).rotateX(-Math.PI / 2), aimMat(G.car.color)); G.aim.position.y = -500; // 처음 한 장에서 셰이더가 준비되게 땅속에 둠
    G.scene.add(G.aim);
  },
  /** 다른 길로 옮겨 타기 */
  board(G, t) { G.track = G.player.track = t; },
  step(G, dt, c) {
    const s = G.st; G.dist += s.v * dt; if (G.air) return this.fly(G, dt, c);
    const t0 = G.track, s0 = s.s; energy.step.call(this, G, dt, c); if (G.air) return; if (G.track === t0) settle(G, s0); const t = G.track; let slope = 0;
    for (const q of t.ramps) {
      const u = (s.s - q.s) / q.len, outer = (s.x - q.x) * Math.sign(q.x) > 0 && Math.abs(q.x) + q.half > t.W - 2.5, side = Math.abs(s.x - q.x) - q.half - (outer ? 2.5 : 0.4); // 벽과 도약대 사이 좁은 틈으로 가면 도약대로 올라감
      if (G.ramp === q && outer) s.x = lerp(s.x, clamp(s.x, q.x - q.half + 0.6, q.x + q.half - 0.6), ease(9, dt));
      if (G.ramp === q) { if (u >= 1 || side > 0.5) { G.ramp = null; return this.launch(G, side > 0.5 ? 0 : q.rise * 1.5 / q.len, rampH(q, Math.min(1, u)), q.cap); } s.h = rampH(q, u); slope = q.rise * 1.5 * Math.sqrt(u) / q.len; }
      else if (u > 0 && u < 1 && side < 0) { if (u < 0.3) G.ramp = q; else { s.x = q.x + Math.sign(s.x - q.x || 1) * (q.half + 0.4); s.th *= 0.9; } }
    }
    s.pitch = lerp(s.pitch || 0, slope, ease(14, dt)); if (t !== G.home && s.s > t.length - 3) { if (t.join) cross(G, 0, true); else if (s.s > t.length - 2) this.launch(G, 0.06, 0, 5, true); }
  },
  leap(G) { const q = G.ramp; this.launch(G, 0, q ? Math.max(0.1, rampH(q, clamp((G.st.s - q.s) / q.len, 0, 1))) : 0.1); G.air.vy = Math.max(0, G.air.vy) + 14; G.ramp = null; },
  hover() {}, // 공중은 fly가 맡음
  launch(G, slope, h, cap = 12, end = false) {
    const s = G.st, t = G.track, o = t.place(s.s, s.x, h, { pos: new THREE.Vector3(), up: new THREE.Vector3(), right: new THREE.Vector3(), fwd: new THREE.Vector3() });
    const v = o.fwd.clone().multiplyScalar(Math.cos(s.th)).addScaledVector(o.right, Math.sin(s.th)), vy = Math.min(cap, (v.y + slope) * s.v); v.y = 0; v.normalize();
    G.air = { p: o.pos, d: v, vy, t: 0, from: t, end, s: t.map(s.s) }; G.air.h0 = new Map(G.net.roads.map((r) => [r, locate(r, o.pos).h])); s.th = 0; G.dir = 0; if (slope) G.sound.tone(260, 620, 0.5, 0.07, 'triangle');
    const up = new THREE.Vector3(0, 1, 0); s.over = (q) => { q.pos.copy(G.air.p); q.fwd.copy(G.air.d); q.right.crossVectors(q.fwd, up); q.up.copy(up); };
  },
  fly(G, dt, c) {
    const s = G.st, a = G.air; this.use(G, dt, c); a.t += dt; if (c.jumpP && !G.leapt && this.spend(G)) a.vy = Math.max(a.vy, 0) + 14; a.vy += (this.thrust(G, dt, c) - GRAV) * dt; const w = -c.steer * 0.8 * dt, x = a.d.x; a.d.x = x * Math.cos(w) + a.d.z * Math.sin(w); a.d.z = a.d.z * Math.cos(w) - x * Math.sin(w);
    a.p.addScaledVector(a.d, s.v * dt); a.p.y += a.vy * dt; s.form = G.burn ? 'accel' : 'normal'; s.latG = 0; s.h = 0; G.load = lerp(G.load, 0, ease(12, dt));
    s.nose = lerp(s.nose, c.steer * 0.1, ease(5, dt)); s.roll = lerp(s.roll, c.steer * 0.14, ease(5, dt)); s.pitch = lerp(s.pitch || 0, clamp(a.vy / s.v, -0.35, 0.35) * 0.75, ease(6, dt));
    a.under = null; let gap = 1e9, out = 1e9, ex = 0, back = 0, side = null;
    for (const r of G.net.roads) {
      if (a.end && r === a.from) continue; // 길 끝에서 뛴 차가 그 길에 다시 붙지 않게
      const q = locate(r, a.p), in_ = Math.abs(q.x) < r.W + 1.2 && q.s > 0 && q.s < r.length - 1, lip = r !== a.from && q.s < 9 && q.h > -2.2 && a.vy < 8; // 길 앞 끝에 살짝 모자라면 올려 줌
      if (in_ && q.h <= 0 && (a.h0.get(r) > 0 || lip)) return this.land(G, r, q); if (r === G.track) { s.s = clamp(q.s, 0, r.length); s.x = q.x; } if (in_ && a.h0.get(r) < -2.2 && q.h > -2.2 && a.vy > 0 && q.s > 9) { a.vy = 0; a.p.y -= q.h + 2.2; q.h = -2.2; } a.h0.set(r, q.h); if (q.s > -70 && q.s < r.length && q.h > -3 && q.h < 45) { const e = Math.abs(q.x) - r.W + 1.5, k = Math.max(0, e) + Math.max(0, -q.s) * 0.04 + (q.h < 0 ? 20 : 0); /* 나보다 높은 길은 나중에 */ if (k < out) { out = k; ex = e; back = -Math.sign(q.x); side = r.frame(Math.max(0, q.s)).r; } } if (in_ && q.h > 0 && q.h < gap) { gap = q.h; a.under = r; a.us = q.s; a.ux = q.x; }
    }
    if (side && ex > 0) { D.set(side.x, 0, side.z).normalize(); a.p.addScaledVector(D, back * Math.min(ex * ease(25, dt), 20 * dt)); // 확 끌려가 보이지 않게 천천히
       const w = a.d.dot(D) * back; if (w < 0) a.d.addScaledVector(D, -back * w * ease(16, dt)).normalize(); } // 길 바깥 허공으로는 나가지 않게
        if (a.p.y < SEA + 1.5 || a.t > 5) { this.board(G, G.home); G.air = null; s.over = null; s.s = clamp(a.s + 30, 20, G.home.length - 300); for (const q of G.home.ramps) if (s.s > q.s - 20 && s.s < q.s + q.len + 10) s.s = q.s + q.len + 12; s.x = s.th = s.nose = s.roll = s.pitch = 0; s.v = 56; G.burn = null; G.leapt = false; G.falls = (G.falls || 0) + 1; G.sound.bad(); G.say('큰길로 돌아왔어요', ''); }
  },
  land(G, r, q) {
    const s = G.st, a = G.air, hit = a.vy, f = r.frame(q.s); s.s = q.s; s.x = clamp(q.x, -r.W + 1.2, r.W - 1.2); const th = Math.atan2(a.d.dot(f.r), a.d.dot(f.t)); s.th = clamp(th, -0.5, 0.5); s.turn = (s.turn || 0) + th - s.th; s.h = 0; s.over = null; G.air = null; this.board(G, r);
    if (r.route && !G.took.includes(r.route.id)) { G.took.push(r.route.id); G.wins++; G.say(r.name, 'good'); G.sound.good(G.took.length); }
    this.touch(G, hit);
  },
  draw(G, dt) {
    energy.draw(G, dt); const a = G.air, m = G.aim; m.visible = !!a?.under; // 내려앉을 자리
    if (m.visible) { const o = a.under.place(a.us, a.ux, 0.1, (this.o ||= { pos: new THREE.Vector3(), up: new THREE.Vector3(), right: new THREE.Vector3(), fwd: new THREE.Vector3() })); m.position.copy(o.pos); m.quaternion.setFromUnitVectors(THREE.Object3D.DEFAULT_UP, o.up); }
    const st = G.st, q = !a && !G.burn && G.e >= MIN && G.track.ramps.find((q) => q.route.need && q.s - st.s > -10 && q.s - st.s < 170 && Math.abs(st.x - q.x) < q.half + 2); if (a) G.cue(''); else if (q) G.cue('W 누른 채 점프'); G.info(G.took.length ? '갈아탄 길 ' + G.took.length : '');
  },
  auto(G) {
    const s = G.st, t = G.track, a = G.air;
    if (a) { const r = G.net.roads.filter((r) => r !== a.from).map((r) => { const q = locate(r, a.p); return { x: q.x, d: q.s > -60 && q.s < r.length - 20 && q.h > -6 ? Math.abs(q.x) + Math.max(0, -q.s) * 0.1 - (r.route && G.plan.includes(r.route.id) ? 12 : 0) : 1e9, r, s: q.s }; }).sort((a, b) => a.d - b.d)[0]; const jump = G.dodge > 0; if (!r || r.d > 60) return { steer: 0, jump }; const f = r.r.frame(r.s + 10), th = Math.atan2(a.d.dot(f.r), a.d.dot(f.t)); return { jump, steer: clamp((-r.x * 0.04 - th) * 3, -1, 1) }; }
    if (guide(G)) return energy.auto(G);
    const q = t.ramps.filter((q) => s.s < q.s + q.len && q.s - s.s < 420), mine = q.find((q) => G.plan.includes(q.route.id));
    const hold = t.ramps.some((r) => r.s > s.s && r.s - s.s < 450 && G.plan.includes(r.route.id) && r.route.need), ride = () => { const o = energy.auto(G); if (hold) o.fire = false; return o; }; if (!q.length) return ride();
    const far = (mine || q[0]).s - s.s, turn = Math.max(Math.abs(t.curv(s.s)), Math.abs(t.curv(s.s + s.v * 0.25))) > 0.0045, o = far > 190 || turn ? ride() : {}; if (mine?.route.need) o.fire = far < 190 && !turn && (G.mainOn || G.e >= MIN);
    const x = mine ? mine.x : 0;
    if (!o.act) o.steer = clamp((t.curv(s.s + s.v * 0.1) * s.v + (clamp((x - s.x) * 0.05, -0.25, 0.25) - s.th) * 3.5) / turnRate(s.v), -1, 1); return o;
  },
};
