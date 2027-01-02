// 주행 방식 9가지. 모두 가속은 자동이고 브레이크가 없음.
//   step(G, dt, c): 한 스텝 움직임, auto(G): 시범 운전이 누르는 키
//   G.gain(속도, 글자) = 빨라짐, G.hit(비율, 글자) = 느려짐
import * as THREE from 'three';
import { clamp, lerp, ease, rng, ribbon, spot, Fleet } from './core.js';
import { cross } from './fork.js';

const V = () => new THREE.Vector3();
const near = (a, b, r) => Math.abs(a - b) < r;

// ---------- 공통 움직임 ----------
/** 길을 저절로 따라가고, 핸들은 옆으로 옮기기만 함 */
function rail(G, dt, steer, thMax = 0.24, push = 0) {
  const s = G.st, t = G.track, k = t.curv(s.s);
  s.th += (steer * thMax - s.th) * ease(9, dt);
  s.s += s.v * Math.cos(s.th) / (1 - k * s.x) * dt;
  s.x += (s.v * Math.sin(s.th) - k * s.v * s.v * push) * dt;
  s.latG = k * s.v * s.v * 0.4 + steer * 9;
  const lim = t.W - 1.2;
  if (Math.abs(s.x) > lim) { s.x = Math.sign(s.x) * lim; if (s.th * s.x > 0) s.th = 0; if (!G.auto) s.v -= 5 * dt; }
}
/** 길이 굽어도 차는 곧게 감. omega = 차가 도는 빠르기 (오른쪽 +) */
export function free(G, dt, omega, soft = 0) { // soft: 살짝만 느려지는 쪽 벽 (-1 왼쪽, 1 오른쪽)
  const s = G.st, t = G.track, k = t.curv(s.s), sd = s.v * Math.cos(s.th) / (1 - k * s.x);
  s.s += sd * dt; s.th = clamp(s.th + (omega - k * sd) * dt, -1.4, 1.4); s.x += s.v * Math.sin(s.th) * dt;
  s.latG = clamp(omega * s.v, -30, 30);
  const lim = t.W - 1.2;
  if (Math.abs(s.x) > lim) {
    const sg = Math.sign(s.x), bite = Math.max(0, Math.sin(s.th) * sg); if (t.links?.length && cross(G, sg)) return; // 갈림길에서는 옆 길로 이어 탐
    s.x = sg * lim; if (G.air) { if (bite > 0) s.th = -sg * 0.02; return; } // 떠 있을 때는 길 위로만 붙잡고 아프지 않음
    if (bite > 0.05 && G.mode.wall?.(G, sg, bite)) return;
    if (bite > 0.12 && G.t > (G.wallT || 0)) { G.wallT = G.t + 0.5; sg === soft ? G.hit(0.04, '긁혔어요') : G.hit(Math.min(0.22, 0.05 + bite * 0.4), '벽!'); }
    if (bite > 0) { const th = s.th; s.th = -sg * Math.min(0.1, bite * 0.25); s.turn = (s.turn || 0) + th - s.th; /* 보이는 차는 부드럽게 따라 돎 (core.js pose) */ s.v -= 9 * dt; G.spark('#ffd08a', 2, sg); }
  }
}
/** 바닥 화살표: 밟으면 빨라짐 */
function pads(G, list, color = '#ffd24a', bonus = 3) {
  const mat = new THREE.MeshBasicMaterial({ color, transparent: true, side: THREE.DoubleSide, map: arrowTex() });
  for (const p of list) { p.m = ribbon(G.track, p.s, p.s + 14, [p.x - 2.3, p.x, p.x + 2.3], 0.06, mat, 4.7); p.m.geometry.attributes.uv.needsUpdate = true; G.scene.add(p.m); }
  return () => { for (const p of list) if (!p.used && G.st.s > p.s && G.st.s < p.s + 16 && near(G.st.x, p.x, 2.9) && G.st.h < 1) { p.used = true; p.m.visible = false; G.gain(p.v || bonus, ''); } };
}
let AT; export function arrowTex() {
  if (AT) return AT; const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  g.strokeStyle = '#fff'; g.lineWidth = 24; g.lineJoin = 'miter'; g.beginPath(); g.moveTo(10, 96); g.lineTo(64, 36); g.lineTo(118, 96); g.stroke();
  AT = new THREE.CanvasTexture(c); AT.wrapT = THREE.RepeatWrapping; return AT;
}
export const follow = (G, x, gain = 0.28) => clamp((x - G.st.x) * gain, -1, 1);
export const unlit = (color, o = {}) => new THREE.MeshBasicMaterial({ color, ...o });

// ---------- 1. 자석 훅 ----------
const hook = {
  id: 'hook', name: '자석 훅', line: '기둥에 줄을 걸고 휙 돌아 새총처럼 튀어 나가기', car: 'volt', theme: 'city',
  how: [['A D', '살짝 조향 · 줄을 건 동안엔 줄 당기기'], ['Space', '코너에서 누르고 있으면 기둥에 줄이 걸림']],
  tip: '파란 띠 앞에서 걸고, 노란 띠에서 놓으면 튀어 나가며 빨라져요. 줄도 그때 노랗게 변해요.',
  track: { arc: true, W: 13, bankK: 9, pieces: [[260], [88, 90], [130, 0, 6], [100, -105], [120], [180, 180, -4], [110], [90, -90], [70], [86, 90, 5], [150], [170, -180], [100, 0, -5], [80, 80], [60], [80, -85], [90], [150, 150, 4], [120], [100, -100], [260]] },
  build(G) {
    G.st.v = 58;
    // 길 위 표시: 파란 띠 = 줄이 팽팽해지는 곳, 노란 띠 = 놓는 곳
    const W = G.track.W; for (const t of G.track.turns) { G.scene.add(ribbon(G.track, t.s0 - 2, t.s0 + 2, [-W, 0, W], 0.07, unlit('#5fd8ff', { side: THREE.DoubleSide, transparent: true, opacity: 0.8 }))); G.scene.add(ribbon(G.track, t.s1 - 8, t.s1 + 2, [-W, 0, W], 0.07, unlit('#ffd24a', { side: THREE.DoubleSide, transparent: true, opacity: 0.8 }))); }
    G.posts = G.track.turns.map((t) => {
      const m = (t.s0 + t.s1) / 2, f = G.track.frame(m), flat = f.r.clone().setY(0).normalize();
      const at = f.p.clone().addScaledVector(flat, t.sign * t.R); at.y = f.p.y + 9;
      const g = new THREE.Group(); g.position.copy(at);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 2.6, 40, 10), new THREE.MeshStandardMaterial({ color: '#dfe5ea', roughness: 0.4 })); pole.position.y = -21;
      const orb = new THREE.Mesh(new THREE.SphereGeometry(2.3, 18, 12), unlit('#5fd8ff')); const ring = new THREE.Mesh(new THREE.TorusGeometry(4, 0.4, 8, 32), unlit('#ffffff')); ring.rotation.x = Math.PI / 2;
      g.add(pole, orb, ring); G.scene.add(g); return { ...t, at, orb, ring };
    });
    G.rope = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 1, 6).rotateX(Math.PI / 2).translate(0, 0, 0.5), unlit('#5fd8ff')); G.scene.add(G.rope); G.rope.visible = false;
  },
  /** 다음 길과 이루는 각 (0이면 놓기 딱 좋음) */
  err(G, p) { const s = G.st; return Math.max(0, p.s1 - Math.max(s.s, p.s0)) / p.R - p.sign * s.th; },
  target(G) { const s = G.st; return G.posts.find((p) => s.s < p.s1 + 10 && s.s > p.s0 - 75); },
  step(G, dt, c) {
    const s = G.st, p = this.target(G);
    if (c.actP && p && !G.on && !p.done) { G.on = p; G.sound.tick(); }
    if (G.on && !c.act) {
      const e = this.err(G, G.on), q = Math.abs(e); G.on.done = s.s > G.on.s0;
      if (G.on.done) { if (q < 0.2) { G.combo++; s.th *= 0.3; G.gain(9 + Math.min(4, G.combo), G.combo > 1 ? `딱! ×${G.combo}` : '딱!'); } else if (q < 0.45) { G.combo = 0; G.gain(4, e > 0 ? '조금 빨랐어요' : '조금 늦었어요'); } else { G.combo = 0; G.say(e > 0 ? '너무 일찍 놓음' : '너무 늦게 놓음', 'bad'); } }
      G.on = null;
    }
    let w = c.steer * 0.4 - s.th * 1.3, taut = false;
    if (G.on) {
      const h = G.on, along = s.s < h.s0 ? s.s - h.s0 : Math.max(0, s.s - h.s1), side = h.R - h.sign * s.x, d = Math.hypot(along, side);
      taut = s.s >= h.s0 - 2;
      if (taut) {
        w = h.sign * s.v / d; if (s.s < h.s1) s.th *= 1 - ease(s.th * h.sign < 0 ? 10 : 5, dt); // 줄이 팽팽하면 길과 나란히 돎
        const pull = c.steer * h.sign; s.x += h.sign * pull * 9 * dt * (Math.abs(s.x + h.sign * 0.5) < G.track.W - 2 || pull * h.sign * s.x < 0 ? 1 : 0);
        s.v += (1.5 + 4 * clamp((h.sign * s.x + 2) / 12, 0, 1)) * dt; // 바짝 돌수록 더 빨라짐
        G.spark('#8fe3ff', 1);
      }
    }
    G.taut = taut; s.nose = lerp(s.nose, taut ? G.on.sign * 0.2 : 0, ease(8, dt));
    free(G, dt, w);
  },
  draw(G) {
    const p = this.target(G), h = G.on, good = h && G.taut && Math.abs(this.err(G, h)) < 0.2;
    for (const q of G.posts) { const a = q === p && !q.done; q.orb.material.color.set(q === h && good ? '#ffd24a' : a ? '#5fd8ff' : '#48606f'); q.ring.scale.setScalar(a ? 1.15 + 0.15 * Math.sin(G.t * 9) : 0.8); }
    G.rope.visible = !!h;
    if (h) { const a = G.player.view.pos.clone().addScaledVector(G.player.view.up, 0.9); G.rope.position.copy(a); G.rope.lookAt(h.at); G.rope.scale.set(1, 1, a.distanceTo(h.at)); G.rope.material.color.set(good ? '#ffd24a' : '#5fd8ff'); }
    G.cue(h && good ? '지금 놓기!' : p && !h && !p.done && G.st.s > p.s0 - 45 ? `Space 줄 걸기 ${p.sign > 0 ? '▶' : '◀'}` : '');
  },
  auto(G) { const p = this.target(G), s = G.st; const act = !!p && !p.done && s.s > p.s0 - 30 && !(s.s > p.s0 && this.err(G, p) < 0.04); return { act, steer: act && s.s > p.s0 ? (p.sign * s.x < 8 ? p.sign : 0) : follow(G, p ? p.sign * 4 : 0, 0.2) }; },
};

// ---------- 2. 벽 타기 ----------
const wall = {
  id: 'wall', name: '벽 타기', line: '코너 벽으로 올라타고, 반대편 벽으로 뛰어 넘기', car: 'razor', theme: 'desert',
  how: [['A D', '벽 오르기 · 내려오기'], ['Space', '반대편 벽으로 뛰기']],
  tip: '벽 위의 노란 띠를 타는 동안 계속 빨라져요. 너무 높이 오르면 밖으로 넘어가요.',
  track: { shape: 'u', flat: 7, rho: 15, bankK: 5, pieces: [[220], [230, 85], [120, 0, 8], [240, -100], [200, 75, -6], [220, -80], [110], [280, 130, 8], [210, -85], [190, 80, -8], [230, -110], [120], [220, 95], [260]] },
  build(G) {
    const X = 20, t = G.track; G.strips = [];
    for (const c of t.turns) G.strips.push({ s0: c.s0 + 25, s1: c.s1 - 30, x: -c.sign * X });
    for (let i = 0; i + 1 < t.turns.length; i++) { const a = t.turns[i], b = t.turns[i + 1], g = b.s0 - a.s1; if (g > 80) G.strips.push({ s0: a.s1 + 15, s1: a.s1 + g * 0.75, x: a.sign * X }); }
    G.strips.sort((a, b) => a.s0 - b.s0);
    const m = new THREE.MeshBasicMaterial({ color: '#ffd24a', side: THREE.DoubleSide, map: arrowTex(), transparent: true }), base = new THREE.MeshBasicMaterial({ color: '#8a5a12', side: THREE.DoubleSide });
    for (const q of G.strips) { const xs = [-3.2, -1.6, 0, 1.6, 3.2].map((d) => q.x + d); G.scene.add(ribbon(t, q.s0, q.s1, xs, 0.05, base)); G.scene.add(ribbon(t, q.s0, q.s1, xs, 0.1, m, 9)); }
  },
  step(G, dt, c) {
    const s = G.st, t = G.track, k = t.curv(s.s), ph = Math.max(0, Math.abs(s.x) - t.flat) / t.rho, sg = Math.sign(s.x) || 1;
    s.camUp = 7;
    if (G.jump) {
      const j = G.jump; j.k += dt / 0.55; s.s += s.v * dt;
      if (j.k >= 1) { s.x = j.to; s.over = null; G.jump = null; G.justLand = G.t; s.vx = 0; const q = G.strips.find((q) => s.s > q.s0 - 12 && s.s < q.s1 && near(s.x, q.x, 4.5)); if (q) { G.combo++; G.gain(6 + Math.min(5, G.combo), G.combo > 1 ? `벽 건너기 ×${G.combo}` : '벽 건너기!'); } else { G.combo = 0; G.sound.tick(); } }
      return;
    }
    if (c.actP) {
      const from = spot(), to = spot(), x0 = s.x, x1 = near(s.x, 0, 7) ? (c.steer || 1) * 19 : -sg * 20;
      G.jump = { k: 0, to: x1 }; s.th = 0; G.sound.tone(260, 620, 0.25, 0.1);
      s.over = (o) => { const q = clamp(G.jump ? G.jump.k : 1, 0, 1); t.place(s.s, x0, 0, from); t.place(s.s, x1, 0, to); const e = q * q * (3 - 2 * q); o.pos.lerpVectors(from.pos, to.pos, e).addScaledVector(t.frame(s.s).u, Math.sin(q * Math.PI) * 2.5); o.up.lerpVectors(from.up, to.up, e).addScaledVector(t.frame(s.s).u, Math.sin(q * Math.PI)).normalize(); o.right.crossVectors(o.fwd, o.up).normalize(); };
      return;
    }
    const cent = -k * s.v * s.v * Math.cos(Math.min(ph, 1.3)) * 0.4, grav = -sg * Math.sin(ph) * 26;
    s.vx = (s.vx || 0) + (c.steer * 62 + cent + grav - s.vx * 2.6) * dt; s.x += s.vx * dt; s.th = Math.atan2(s.vx, s.v); s.latG = s.vx;
    s.s += s.v * Math.cos(s.th) / (1 - k * t.across(s.x)) * dt;
    const q = G.strips.find((q) => s.s > q.s0 && s.s < q.s1 && near(s.x, q.x, 3.6)); G.gold = !!q;
    if (q) { s.v += 7.5 * dt; G.boost = Math.max(G.boost, 0.35); if (Math.random() < 0.5) G.spark('#ffd24a', 1); }
    if (Math.abs(s.x) > t.W) { s.x = sg * (t.W - 6); s.vx = -sg * 10; G.combo = 0; G.hit(0.18, '너무 높이 올라갔어요'); }
  },
  draw(G) { const s = G.st, q = G.strips.find((q) => s.s < q.s1 - 30); G.cue(q && q.s0 - s.s < 60 && Math.sign(q.x) !== Math.sign(s.x) && Math.abs(s.x) > 10 && !G.jump ? 'Space 반대편 벽으로!' : ''); },
  auto(G) {
    const s = G.st, q = G.strips.find((q) => s.s < q.s1 - 12); if (!q || G.jump) return { steer: 0 };
    const other = Math.abs(s.x) > 9 && Math.sign(q.x) !== Math.sign(s.x);
    if (other && q.s0 - s.s < s.v * 0.5) return { steer: 0, act: true };
    return { steer: other ? 0 : clamp((q.x - s.x) * 0.5 - (s.vx || 0) * 0.09 + Math.sign(q.x) * 0.25, -1, 1) };
  },
};

// ---------- 3. 순간 변신 ----------
const KIND = { road: ['accel', '차', '1'], water: ['boat', '배', '2'], air: ['fly', '비행', '3'] };
const morph = {
  id: 'morph', name: '순간 변신', line: '길·물·하늘이 바뀌는 순간에 맞춰 변신하기', car: 'f1', theme: 'sea',
  how: [['A D', '옆으로 움직이기'], ['J K L', '차 · 배 · 비행으로 변신 (1 2 3도 돼요)']],
  tip: '땅이 바뀌기 바로 직전에 변신하면 크게 빨라져요. 늦거나 틀리면 느려져요.',
  buttons: ['차', '배', '비행'],
  track: { W: 12, pieces: [[240], [180, 50], [200, -40, 4], [160], [200, 60], [180, -70, -4], [200, 30], [220, -60, 5], [160, 40], [200, 45], [220, -65, -5], [180, 40], [200], [240]] },
  sections(len) { const r = rng(4), out = [{ s0: 0, s1: 250, kind: 'road' }]; let s = 250, k = 'road'; while (s < len - 330) { const c = ['road', 'water', 'air'].filter((x) => x !== k); k = c[Math.floor(r() * 2)]; const L = lerp(190, 135, s / len) + r() * 40; out.push({ s0: s, s1: s + L, kind: k }); s += L; } out.push({ s0: s, s1: len, kind: k === 'road' ? 'water' : 'road' }); return out.map((q) => ({ ...q, s0: Math.round(q.s0 / 2) * 2, s1: Math.round(q.s1 / 2) * 2 })); },
  build(G) {
    const r = rng(8), o = spot(); G.items = [];
    for (const q of G.sections) for (let s = q.s0 + 48; s < q.s1 - 25; s += 62) G.items.push({ s, x: (r() - 0.5) * 15, kind: q.kind });
    G.pick = pads(G, G.items.filter((i) => i.kind !== 'air'), '#ffd24a', 2);
    G.rings = G.items.filter((i) => i.kind === 'air').map((i) => { const m = new THREE.Mesh(new THREE.TorusGeometry(3.6, 0.35, 8, 36), unlit('#ffd24a')); G.track.place(i.s, i.x, 6, o); m.position.copy(o.pos); m.lookAt(o.pos.clone().add(o.fwd)); G.scene.add(m); return { ...i, m }; });
    const col = { road: '#ffffff', water: '#35c3ff', air: '#ffd24a' };
    for (const q of G.sections.slice(1)) for (const sg of [-1, 1]) { G.track.place(q.s0, sg * 13, 4, o); const m = new THREE.Mesh(new THREE.BoxGeometry(1, 11, 1), unlit(col[q.kind])); m.position.copy(o.pos); m.quaternion.setFromUnitVectors(V().set(0, 1, 0), o.up); G.scene.add(m); }
    G.st.form = 'accel'; G.late = 0;
  },
  step(G, dt, c) {
    const s = G.st, i = G.sections.findIndex((q) => s.s < q.s1), q = G.sections[i], nx = G.sections[i + 1], left = nx ? (nx.s0 - s.s) / s.v : 9;
    const want = ['road', 'water', 'air'][c.m - 1];
    if (c.m && KIND[want][0] !== s.form) {
      s.form = KIND[want][0]; G.sound.tone(200, 480, 0.18, 0.12, 'triangle');
      if (nx && want === nx.kind && left < 0.5) { G.combo++; G.gain(8 + Math.min(5, G.combo), G.combo > 1 ? `딱 맞춰 변신 ×${G.combo}` : '딱 맞춰 변신!'); G.ready = nx; }
      else if (want === q.kind) G.say('늦었어요', 'bad'); else { G.say('아직 일러요', 'bad'); }
    }
    const ok = KIND[q.kind][0] === s.form || (G.ready === nx && nx);
    if (ok) { G.late = 0; s.v += 1.2 * dt; } else { G.late += dt; G.combo = 0; s.v -= 22 * dt; if (G.late > 0.9) { s.form = KIND[q.kind][0]; G.say('대신 변신했어요', 'bad'); } }
    const fly = s.form === 'fly', H = q.kind === 'air' || fly ? (fly ? 6 : -3) : 0;
    s.h = lerp(s.h, H, ease(fly ? 4.5 : 6, dt)); s.roll = lerp(s.roll, fly ? c.steer * 0.5 : 0, ease(6, dt)); s.noShadow = q.kind === 'air';
    rail(G, dt, c.steer); G.pick();
    for (const r of G.rings) if (!r.used && s.s > r.s) { r.used = true; if (near(s.x, r.x, 4) && fly) { G.gain(3, ''); r.m.visible = false; } }
    G.left = left; G.nx = nx;
  },
  draw(G) { const n = G.nx; G.cue(n && G.left < 1.7 && G.ready !== n ? `${'●'.repeat(clamp(Math.ceil(G.left / 0.45), 0, 4))} 다음은 ${KIND[n.kind][1]} (${'JKL'[+KIND[n.kind][2] - 1]})` : ''); },
  auto(G) { const s = G.st, it = G.items.find((i) => i.s > s.s + 4); return { steer: it ? follow(G, it.x) : 0, m: G.nx && G.left < 0.22 && G.ready !== G.nx ? +KIND[G.nx.kind][2] : 0 }; },
};

// ---------- 4. 칼날 드리프트 ----------
const drift = {
  id: 'drift', name: '칼날 드리프트', line: '미끄러지며 안쪽 벽에 바짝 붙을수록 빨라지기', car: 'midnight', theme: 'forest',
  how: [['A D', '조향'], ['Space', '누른 채 꺾으면 미끄러짐']],
  tip: '게이지도 부스터도 없어요. 미끄러지는 동안 안쪽 벽에 가까울수록 바로 빨라져요.',
  track: { W: 12, bankK: 10, pieces: [[240], [190, 110], [70], [190, -115, 6], [150, 80], [150, -85], [230, 150, -6], [90], [170, -95], [160, 90], [240, -165, 8], [80], [170, 95], [150, -80], [200, 120, -8], [260]] },
  build(G) { G.st.v = 58; G.dir = 0; },
  step(G, dt, c) {
    const s = G.st, k = G.track.curv(s.s);
    if (c.act && !G.dir && Math.abs(c.steer) > 0.3) { G.dir = Math.sign(c.steer); G.sound.tick(); if (G.t - (G.endT ?? -9) < 0.8 && G.dir !== G.last) { G.combo++; G.gain(2 + Math.min(4, G.combo), `이어 돌기 ×${G.combo + 1}`); } else G.combo = 0; }
    if (!c.act && G.dir) { G.last = G.dir; G.dir = 0; G.endT = G.t; }
    let w;
    G.close = 0;
    if (G.dir) {
      const turn = c.steer * G.dir, r = turn > 0 ? lerp(92, 52, turn) : lerp(92, 320, -turn);
      w = G.dir * s.v / r;
      const inside = G.track.W - 1.2 - G.dir * s.x; // 안쪽 벽까지 거리
      if (k * G.dir > 0.004) { G.close = clamp(1 - inside / 9, 0, 1); s.v += (2 + 20 * G.close ** 2) * dt; G.boost = Math.max(G.boost, G.close * 0.5); } else s.v -= 3 * dt;
      G.spark(G.close > 0.6 ? '#ffd24a' : '#ffffff', G.close > 0.3 ? 2 : 1, G.dir);
    } else w = clamp(k * s.v, -0.55, 0.55) + c.steer * 0.55 - s.th * 1.2;
    s.nose = lerp(s.nose, G.dir * 0.52, ease(G.dir ? 7 : 5, dt));
    free(G, dt, w, G.dir);
  },
  draw(G) { G.info(G.close > 0.65 ? '칼날!' : G.close > 0.25 ? '안쪽으로 더' : ''); const t = G.track.turns.find((t) => t.s0 > G.st.s - 10 && t.s0 - G.st.s < 70); G.cue(t && !G.dir ? `Space + ${t.sign > 0 ? 'D ▶' : '◀ A'}` : ''); },
  auto(G) {
    const s = G.st, t = G.track, ka = t.curv(s.s + s.v * (G.dir ? 0.5 : 0.35)), k = t.curv(s.s), act = Math.abs(ka) > 0.0055 && (!G.dir || Math.sign(ka) === G.dir), d = Math.sign(ka) || 1;
    if (!act) return { act: false, steer: follow(G, 0, 0.12) };
    const want = d * 7.8, w = k * s.v + clamp((want - s.x) * 0.045 - s.th, -1, 1) * 2.6, R = s.v / Math.max(0.05, w * d);
    return { act, steer: G.dir ? d * (R < 92 ? clamp((92 - R) / 40, 0, 1) : -clamp((R - 92) / 228, 0, 1)) : d };
  },
};

// ---------- 5. 아슬아슬 질주 ----------
const traffic = {
  id: 'near', name: '아슬아슬 질주', line: '차들 사이를 스치듯 빠져나가기', car: 'hyper', theme: 'city',
  how: [['A D', '옆으로 움직이기'], ['Space', '누르는 쪽으로 옆 칸까지 순간 이동']],
  tip: '다른 차를 아슬아슬하게 스칠수록 빨라져요. 이어서 스치면 더 많이 빨라져요.',
  track: { W: 14, bankK: 8, pieces: [[320], [300, 50], [240, -45, 8], [200], [300, 70], [260, -70, -6], [240, 40], [300, -60, 6], [260, 45], [240, -50], [300]] },
  build(G) {
    const r = rng(21), cars = [], L = [-10.4, -5.2, 0, 5.2, 10.4], cols = ['#d6483c', '#3c76c8', '#e9eef2', '#e0a52f', '#3f9a72', '#39424f']; let open = 2;
    // 도착할 때 자리가 맞도록: 상대 차는 34로 달리고 내 차는 약 85
    for (let s = 120; s < G.track.length * 0.62; s += lerp(30, 23, s / 2000)) { open = clamp(open + Math.floor(r() * 3) - 1, 0, 4); const n = 1 + Math.floor(r() * 2.6), used = new Set([open]); for (let i = 0; i < n; i++) { const l = Math.floor(r() * 5); if (used.has(l)) continue; used.add(l); cars.push({ s: s + r() * 6, x: L[l] + (r() - 0.5), v: 34, type: r() < 0.16 ? 'truck' : 'car', color: cols[Math.floor(r() * 6)] }); } }
    G.fleet = new Fleet(G.scene, G.track, cars);
  },
  step(G, dt, c) {
    const s = G.st;
    if (c.actP && G.t > (G.dashT || 0)) { const d = Math.sign(c.steer) || (s.x > 0 ? -1 : 1); G.dash = { d, k: 0, x0: s.x, x1: clamp(s.x + d * 5.2, -12.6, 12.6) }; G.dashT = G.t + 0.5; G.sound.tone(500, 900, 0.12, 0.1); }
    if (G.dash) { const d = G.dash; d.k += dt / 0.16; s.x = lerp(d.x0, d.x1, Math.min(1, d.k)); s.roll = Math.sin(Math.min(1, d.k) * Math.PI) * d.d * 0.45; if (d.k >= 1) { G.dash = null; s.roll = 0; } }
    rail(G, dt, G.dash ? 0 : c.steer, 0.27); s.v += 1.1 * dt;
    for (const q of G.fleet.cars) {
      if (q.fly) continue; const ds = q.s - s.s, dx = Math.abs(q.x - s.x), big = q.type === 'truck' ? 0.4 : 0;
      if (Math.abs(ds) < 4.5 + big * 2 && dx < 1.85 + big) { G.fleet.launch(q, G.player.view.vel, G.player.view.up); G.combo = 0; G.hit(0.28, '쾅!'); }
      else if (!q.seen && ds < -1) { q.seen = true; if (dx < 3.7 + big) { G.combo++; G.gain(2 + Math.min(3, G.combo * 0.35) + (G.dash ? 1.5 : 0), G.combo > 1 ? `아슬! ×${G.combo}` : '아슬!'); } }
    }
  },
  draw(G) { G.info(G.combo > 1 ? `연속 ${G.combo}` : ''); },
  auto(G) {
    const s = G.st; let best = s.x, bs = -1e9;
    for (let x = -12; x <= 12; x += 0.8) { let sc = -Math.abs(x - s.x) * 1.2; for (const q of G.fleet.cars) { const ds = q.s - s.s; if (q.fly || ds < -5 || ds > 130) continue; const dx = Math.abs(q.x - x), t = ds / Math.max(10, s.v - 34); if (dx < 2.9) sc -= 130 - ds; else if (dx < 3.5 && ds < 70) sc += 9; if (ds < 22 && dx >= 2.5 && (q.x - s.x) * (q.x - x) < 0) sc -= 300; void t; } if (sc > bs) (bs = sc), (best = x); }
    return { steer: follow(G, best, 0.45) };
  },
};

// ---------- 6. 원통 뒤집기 ----------
const tube = {
  id: 'tube', name: '원통 뒤집기', line: '원통 속을 돌고, 반대편 천장으로 떨어지기', car: 'nova', theme: 'space',
  how: [['A D', '원통을 따라 빙 돌기'], ['Space', '반대편으로 떨어지기']],
  tip: '막힌 쪽을 피해 가요. 벽에 부딪히기 바로 전에 뒤집으면 빨라져요.',
  track: { shape: 'tube', rho: 12, bankK: 0, pieces: [[260], [260, 60], [220, -70, 10], [200, 40, -12], [260, -80], [240, 75, 14], [200, -50], [260, 80, -14], [240, -75], [220, 60], [300]] },
  build(G) {
    const r = rng(33), t = G.track; G.gates = []; G.st.v = 62;
    const mat = new THREE.MeshStandardMaterial({ color: '#ff5a46', emissive: '#a5261b', roughness: 0.5, side: THREE.DoubleSide }), o = spot(), R = t.rho;
    let prev = 0;
    for (let s = 250; s < t.length - 150; s += lerp(112, 84, s / t.length)) {
      const half = lerp(0.75, 1.35, Math.min(1, s / 1700)) + r() * 0.3, mid = prev + (r() < 0.55 ? 0 : (r() - 0.5) * 3); G.gates.push({ s, mid, half }); prev = mid + Math.PI * (r() < 0.5 ? 1 : 0.5);
      const g = new THREE.RingGeometry(R - 5.5, R - 0.1, 24, 1, -half, half * 2), m = new THREE.Mesh(g, mat); t.place(s, mid * R, 0, o);
      m.position.copy(o.pos).addScaledVector(o.up, R); m.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(o.up.clone().negate(), o.right.clone().negate().multiplyScalar(-1), V().crossVectors(o.up.clone().negate(), o.right))); G.scene.add(m);
    }
    for (let s = 40; s < t.length; s += 56) { const f = t.frame(s), m = new THREE.Mesh(G.ringGeo ||= new THREE.TorusGeometry(R - 0.1, 0.22, 6, 48), G.ringMat ||= unlit('#7fe9ff')); m.position.copy(f.p).addScaledVector(f.u, R); m.lookAt(m.position.clone().add(f.t)); G.scene.add(m); }
    G.pick = pads(G, G.gates.flatMap((g) => [{ s: g.s + 34, x: wrapX((g.mid + Math.PI) * R, R) }]), '#ffd24a', 3);
    G.scene.add(new THREE.HemisphereLight('#aebcff', '#5a68b0', 1.6));
  },
  step(G, dt, c) {
    const s = G.st, R = G.track.rho; s.camUp = 7;
    if (c.actP && !G.flip) {
      const g = G.gates.find((g) => g.s > s.s), ttl = g ? (g.s - s.s) / s.v : 9, risky = g && blocked(g, s.x / R);
      G.flip = { k: 0, x0: s.x, close: risky && ttl < 0.62 }; G.sound.tone(520, 240, 0.25, 0.1);
      const f = G.flip;
      s.over = (o) => { const fr = G.track.frame(s.s), k = clamp(f.k, 0, 1), e = k * k * (3 - 2 * k), a = f.x0 / R, d = V().copy(fr.r).multiplyScalar(Math.sin(a)).addScaledVector(fr.u, -Math.cos(a)); o.pos.copy(fr.p).addScaledVector(fr.u, R).addScaledVector(d, R * (1 - 2 * e)); const b = a + Math.PI * e; o.up.copy(fr.u).multiplyScalar(Math.cos(b)).addScaledVector(fr.r, -Math.sin(b)); o.right.copy(fr.r).multiplyScalar(Math.cos(b)).addScaledVector(fr.u, Math.sin(b)); };
    }
    if (G.flip) { G.flip.k += dt / 0.4; s.s += s.v * dt; if (G.flip.k >= 1) { s.x = wrapX(G.flip.x0 + Math.PI * R, R); if (G.flip.close) { G.combo++; G.gain(6 + Math.min(4, G.combo), G.combo > 1 ? `아슬한 뒤집기 ×${G.combo}` : '아슬한 뒤집기!'); } G.flip = null; s.over = null; s.th = 0; } }
    else { s.th += (c.steer * 0.3 - s.th) * ease(9, dt); s.s += s.v * Math.cos(s.th) * dt; s.x = wrapX(s.x + c.steer * 30 * dt, R); s.latG = c.steer * 18; }
    s.v += 1.2 * dt; G.pick();
    for (const g of G.gates) if (!g.done && s.s > g.s) { g.done = true; const k = G.flip ? G.flip.k : 0, a = G.flip ? G.flip.x0 / R + (k > 0.5 ? Math.PI : 0) : s.x / R; const mid = G.flip && near(k, 0.5, 0.27); if (!mid && blocked(g, a)) { G.combo = 0; G.hit(0.26, '쾅!'); } }
  },
  draw(G) { const s = G.st, g = G.gates.find((g) => g.s > s.s), t = g ? (g.s - s.s) / s.v : 9; G.cue(g && t < 1 && blocked(g, s.x / G.track.rho) && !G.flip ? (t < 0.62 ? '지금 Space!' : '앞이 막혔어요') : ''); },
  auto(G) { const s = G.st, R = G.track.rho, g = G.gates.find((g) => g.s > s.s); if (!g || G.flip) return { steer: 0 }; const b = blocked(g, s.x / R), t = (g.s - s.s) / s.v; if (b) return { steer: 0, act: t < 0.45 }; return { steer: 0 }; },
};
const wrapX = (x, R) => { const L = 2 * Math.PI * R; return ((x + L / 2) % L + L) % L - L / 2; };
const blocked = (g, a) => Math.abs(Math.atan2(Math.sin(a - g.mid), Math.cos(a - g.mid))) < g.half + 0.08;

// ---------- 7. 언덕 타기 ----------
const wave = {
  id: 'wave', name: '언덕 타기', line: '내리막에 쏟아지고 오르막에서 날아오르기', car: 'scorpion', theme: 'ice',
  how: [['A D', '옆으로 움직이기'], ['Space', '누르고 있으면 차가 무거워짐']],
  tip: '내리막에서 누르고, 오르막이 시작되면 놓아요. 내리막에 매끈하게 내려앉으면 빨라져요.',
  track: { W: 13, bankK: 4, pieces: [[300], [360, 50], [320, -60], [300, 45], [360, -55], [340, 60], [300, -40], [360, 50], [300, -45], [300]], hill: (s, L) => { const a = clamp((s - 90) / 160, 0, 1) * clamp((L - 130 - s) / 120, 0, 1); return a * (13 * Math.sin(s / 27) + 3.5 * Math.sin(s / 61 + 1)); } },
  build(G) { G.y = G.track.height(G.st.s); G.vy = 0; G.ground = true; G.st.v = 55; const r = rng(6), l = []; for (let s = 330; s < G.track.length - 200; s += 120) l.push({ s, x: (r() - 0.5) * 16 }); G.padList = l; G.pick = pads(G, l); },
  step(G, dt, c) {
    const s = G.st, t = G.track, g = c.act ? 62 : 19; G.heavy = c.act;
    rail(G, dt, c.steer, 0.22);
    const y = t.height(s.s), m = t.slope(s.s);
    if (G.ground) {
      s.v -= g * m / (1 + m * m) * dt; G.vy = s.v * m;
      const next = t.slope(s.s + s.v * 0.05) * s.v; // 땅이 차보다 빨리 꺼지면 떠오름
      if (next < G.vy - g * 0.05 - 0.6 && G.vy > 4) { G.ground = false; G.airT = 0; G.y = y; }
      else G.y = y;
      if (c.act && m < -0.12) { G.boost = Math.max(G.boost, 0.45); if (Math.random() < 0.6) G.spark('#dff6ff', 2); }
    } else {
      G.airT += dt; G.vy -= g * dt; G.y += G.vy * dt;
      if (G.y <= y) {
        const bad = m - G.vy / s.v; G.y = y; G.ground = true;
        if (G.airT > 0.35) { if (bad < 0.16) { G.combo++; G.gain(5 + Math.min(5, G.combo), G.combo > 1 ? `매끈한 착지 ×${G.combo}` : '매끈한 착지!'); } else if (bad > 0.5) { G.combo = 0; G.hit(Math.min(0.2, (bad - 0.4) * 0.3), '쿵!'); } else G.combo = 0; }
      }
    }
    s.h = Math.max(0, G.y - y); s.vh = 0; s.pitch = lerp(s.pitch || 0, G.ground ? 0 : clamp(G.vy / s.v - m, -0.5, 0.6), ease(9, dt)); G.pick();
  },
  draw(G) { const m = G.track.slope(G.st.s + G.st.v * 0.12); G.cue(G.ground && m < -0.15 && !G.heavy ? 'Space 누르기!' : G.ground && m > 0.1 && G.heavy ? '놓기!' : ''); },
  auto(G) { const s = G.st, t = G.track, p = G.padList.find((p) => p.s > s.s); const steer = p ? follow(G, p.x) : 0; if (G.ground) return { steer, act: t.slope(s.s + s.v * 0.05) < -0.02 }; /* 공중: 무겁게 떨어지면 내리막에 닿는지 미리 계산 */ let y = G.y, vy = G.vy, x = s.s; for (let i = 0; i < 90; i++) { vy -= 62 / 60; y += vy / 60; x += s.v / 60; if (y <= t.height(x)) break; } return { steer, act: t.slope(x) < -0.2 }; },
};

// ---------- 8. 들이받기 ----------
const smash = {
  id: 'smash', name: '들이받기', line: '앞차를 날려 버리며 더 빨라지기', car: 'muscle', theme: 'lava',
  how: [['A D', '옆으로 움직이기'], ['Space', '돌진 (큰 트럭도 날릴 수 있음)']],
  tip: '승용차는 그냥 박아도 날아가요. 빨간 트럭은 돌진할 때만 박아야 해요.',
  track: { W: 13, bankK: 9, pieces: [[300], [260, 60], [220, -65, 6], [200, 50], [260, -70, -6], [240, 80], [180], [260, -60, 8], [240, 65], [260, -75, -8], [300]] },
  build(G) {
    const r = rng(17), cars = [], cols = ['#e9eef2', '#4f86d0', '#e0b23a', '#5aa877']; let x = 0;
    for (let s = 130; s < G.track.length * 0.56; s += 27) { x = clamp(x + (r() - 0.5) * 15, -10.5, 10.5); const truck = s > 260 && r() < 0.24; cars.push({ s, x, v: 36, type: truck ? 'truck' : 'car', color: truck ? '#d23a2c' : cols[Math.floor(r() * 4)] }); if (r() < 0.35) cars.push({ s: s + 9, x: clamp(-x + (r() - 0.5) * 5, -10.5, 10.5), v: 36, type: 'car', color: cols[Math.floor(r() * 4)] }); }
    G.fleet = new Fleet(G.scene, G.track, cars); G.charge = 1;
  },
  step(G, dt, c) {
    const s = G.st; G.charge = Math.min(1, G.charge + dt / 2.6); if (G.t > (G.comboT || 0)) G.combo = 0;
    if (c.actP && G.charge >= 1) { G.ram = 0.6; G.charge = 0; G.sound.tone(120, 420, 0.4, 0.2, 'triangle'); }
    G.ram = Math.max(0, (G.ram || 0) - dt); const extra = G.ram > 0 ? 30 : 0; if (extra) { G.boost = 1; G.spark('#ff9a4a', 3); }
    s.v += extra; rail(G, dt, c.steer, 0.27); s.v -= extra; s.v += 0.8 * dt;
    for (const q of G.fleet.cars) {
      if (q.fly) continue; const big = q.type === 'truck', ds = q.s - s.s; if (ds > 5 + (big ? 2 : 0) || ds < -4 || Math.abs(q.x - s.x) > 2.2 + (big ? 0.35 : 0)) continue;
      G.fleet.launch(q, G.player.view.vel.clone().multiplyScalar(1.15), G.player.view.up); G.sparkAt(q.pos, '#ffc27a', 22);
      if (big && !G.ram) { G.combo = 0; G.hit(0.28, '트럭은 돌진으로!'); } else { G.combo++; G.comboT = G.t + 2.2; G.charge = Math.min(1, G.charge + 0.3); G.sound.tone(190, 60, 0.2, 0.25, 'triangle'); G.gain((big ? 6 : 3) + Math.min(3, G.combo * 0.3), `${big ? '트럭 날림' : '날림'} ×${G.combo}`); }
    }
  },
  draw(G) { G.info(G.ram ? '돌진!' : G.charge >= 1 ? '돌진 준비됨' : `돌진 ${Math.floor(G.charge * 100)}%`); },
  auto(G) { const s = G.st; let b = null, bs = -1e9; for (const q of G.fleet.cars) { const d = q.s - s.s; if (q.fly || d < 3 || d > 110) continue; const t = d / (s.v - 36), reach = Math.abs(q.x - s.x) / 17; if (reach > t) continue; const bad = q.type === 'truck' && G.charge < 1 && !G.ram; const sc = -d - (bad ? 400 : 0); if (sc > bs) (bs = sc), (b = q); } let steer = b ? follow(G, b.x, 0.5) : 0; if (b && b.type === 'truck') { const ready = G.ram || G.charge >= 1; if (!ready) steer = b.x > s.x ? -1 : 1; else if (!G.ram && b.s - s.s < 20 && near(b.x, s.x, 2)) return { steer, act: !G.pa }; } return { steer }; },
};

// ---------- 9. 바람 갈아타기 ----------
const wind = {
  id: 'wind', name: '바람 갈아타기', line: '앞차 바람에 숨었다가 옆으로 튀어 나가기', car: 'proto', theme: 'forest',
  how: [['A D', '옆으로 움직이기']],
  tip: '앞차 뒤의 하늘색 바람에 붙으면 힘이 모여요. 부딪히기 전에 옆으로 빠지면 튀어 나가요.',
  track: { W: 13, bankK: 8, pieces: [[320], [280, 55], [240, -60, 6], [200], [280, 70], [260, -65, -6], [240, 50], [280, -70, 8], [260, 60], [240, -40, -8], [300]] },
  build(G) {
    const r = rng(41), cars = [], cols = ['#e0453a', '#2f6fd0', '#f0c03a', '#f2f4f6', '#7a55c0']; let x = 0;
    for (let s = 110; s < G.track.length * 0.5; s += 46) { let n; do n = (r() - 0.5) * 20; while (Math.abs(n - x) < 5); x = n; cars.push({ s, x, v: 43 + r() * 1.5, type: 'car', color: cols[Math.floor(r() * 5)] }); }
    G.fleet = new Fleet(G.scene, G.track, cars); G.power = 0;
    const c = document.createElement('canvas'); c.width = 64; c.height = 256; const g = c.getContext('2d'), rr = rng(2); for (let i = 0; i < 46; i++) { const xx = rr() * 62, y = rr() * 200, L = 30 + rr() * 90; const q = g.createLinearGradient(0, y, 0, y + L); q.addColorStop(0, '#fff0'); q.addColorStop(0.5, '#ffff'); q.addColorStop(1, '#fff0'); g.fillStyle = q; g.fillRect(xx, y, 1.6, L); }
    const tex = new THREE.CanvasTexture(c); tex.wrapT = THREE.RepeatWrapping; G.windTex = tex;
    const geo = new THREE.BufferGeometry(), P = [], U = [], I = []; for (const [x0, y0, x1, y1] of [[-1.5, 0.15, 1.5, 0.15], [-1.6, 0.15, -1.6, 1.9], [1.6, 0.15, 1.6, 1.9]]) { const b = P.length / 3; P.push(x0, y0, -3, x1, y1, -3, x0 * 1.3, y0, -40, x1 * 1.3, y1, -40); U.push(0, 0, 1, 0, 0, 1, 1, 1); I.push(b, b + 1, b + 2, b + 2, b + 1, b + 3); }
    geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); geo.setIndex(I);
    G.wakes = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ map: tex, color: '#7fe0ff', transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false }), 24); G.wakes.frustumCulled = false; G.scene.add(G.wakes);
  },
  step(G, dt, c) {
    const s = G.st; rail(G, dt, c.steer, 0.27); s.v += 0.6 * dt;
    const q = G.fleet.cars.find((q) => !q.fly && q.s - s.s > 3 && q.s - s.s < 42 && near(q.x, s.x, 2)); G.behind = q;
    if (q) { G.power = Math.min(1, G.power + dt / 0.55); s.v += 7 * dt; G.left = 0; G.boost = Math.max(G.boost, 0.3); }
    else if (G.power > 0) { G.left = (G.left || 0) + dt; if (G.left > 0.06) { if (G.power > 0.45) { G.combo = G.t - (G.slT ?? -9) < 2.6 ? G.combo + 1 : 1; G.slT = G.t; G.gain(3 + 5 * G.power + Math.min(4, G.combo * 0.6), G.combo > 1 ? `튀어 나가기 ×${G.combo}` : '튀어 나가기!'); } G.power = 0; } }
    for (const k of G.fleet.cars) if (!k.fly && Math.abs(k.s - s.s) < 4.6 && near(k.x, s.x, 1.85)) { G.fleet.launch(k, G.player.view.vel, G.player.view.up); G.power = 0; G.combo = 0; G.hit(0.26, '쾅!'); }
    G.windTex.offset.y -= dt * 3;
  },
  draw(G) {
    G.info(G.behind ? `바람 ${Math.round(G.power * 100)}%` : ''); const s = G.st, M = new THREE.Matrix4(), one = V().set(1, 1, 1); let n = 0; for (const q of G.fleet.cars) if (!q.fly && q.s > s.s - 5 && q.s < s.s + 420 && n < 24) G.wakes.setMatrixAt(n++, M.compose(q.pos, q.q, one)); G.wakes.count = n; G.wakes.instanceMatrix.needsUpdate = true;
    const d = G.behind ? (G.behind.s - s.s - 4.5) / Math.max(5, s.v - G.behind.v) : 9; G.cue(d < 0.55 ? '옆으로!' : '');
  },
  auto(G) { const s = G.st, L = G.fleet.cars.filter((q) => !q.fly && q.s > s.s + 2); const a = L[0], b = L[1]; if (!a) return { steer: 0 }; const d = a.s - s.s, t = (d - 5) / Math.max(8, s.v - a.v), bx = b ? b.x : 0; if (t < 0.34 + 0.1 && near(a.x, s.x, 2.6)) return { steer: Math.sign(bx - s.x) || 1 }; if (d < 9) return { steer: near(a.x, s.x, 2.7) ? Math.sign(s.x - a.x) : Math.sign(bx - a.x) === Math.sign(s.x - a.x) ? follow(G, bx, 0.4) : 0 }; return { steer: follow(G, a.x, 0.5) }; },
};

export const MODES = [hook, wall, morph, drift, traffic, tube, wave, smash, wind];
