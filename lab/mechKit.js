// 레벨마다 차체 안에서 나오는 얇은 공력 부품. 부품마다 관절(Bone)이 있어 밀려 나오고, 돌고, 펼쳐지고, 잠김. 그리기 2번(금속 + 빛) + 5레벨 꼬리 줄 1번
//   모두 차체 선을 이어서 뒤로 흐르게, 낮고 얇게: 위로 솟거나 덩어리진 부품은 두지 않음
//   2 뒷날개: 받침이 올라오고 양쪽이 미끄러져 나와 길어지고 끝판이 접혀 내려감 / 3 옆 칼날: 옆구리에서 뒤로 밀려 나오며 벌어짐
//   4 바닥 확산판: 범퍼 밑에서 나오고 누워 있던 날이 차례로 섬, 뒤 모서리 날 / 5 초승달 날개: 옆 칼날 위에서 돌아 나와 한 칸 더 길어짐 + 앞 작은 날개
import * as THREE from 'three';
import { V, clamp, lerp, smooth, dye, grid, merge, tube, trimMat, glow, CARBON, GUN } from './carKit.js';
import { NOISE, BLEND, sizer, patch } from './fxKit.js';

const TIME = 1.5, SIL = '#8790a4';
/** w 뒤 반폭, y 뒷날개 높이, d 뒤 덮개 높이, t 꼬리 끝, h 옆 칼날 높이, f 앞 작은 날개 [x, y, z], curl 휘어 오르는 정도(엠버는 둥글게, 볼트는 곧게) */
const CAR = {
  volt: { w: 1.07, y: 1.24, d: 0.72, t: -2.5, h: 0.62, f: [0.9, 0.36, 2.0], curl: 0.35, line: '#4fd2ff' },
  ember: { w: 1.22, y: 1.33, d: 0.88, t: -2.24, h: 0.7, f: [1.0, 0.4, 1.9], curl: 1, line: '#ffa040' },
};
/** 움직임의 한 토막: q가 a→b인 동안 0→1. 힘차게 나가 아주 살짝 넘쳤다 딱 멈춤 */
const go = (q, a, b) => { const x = clamp((q - a) / (b - a), 0, 1); return x >= 1 ? 1 : 1 - (1 - x) ** 3 + 0.12 * Math.sin(x * Math.PI) * x; };
/** 휘어진 얇은 날: path(u) 가운데 선, width(u) 폭, th 두께, D 폭 방향 */
const side = (path, D) => { const d = V(...D), at = (u) => V(...path(u)); return (u) => { const p = at(u), T = at(Math.min(1, u + 0.02)).sub(at(Math.max(0, u - 0.02))).normalize(), N = T.clone().cross(d).normalize(); return [p, d, N]; }; };
const blade = (path, width, th, D, n = 22) => { const f = side(path, D); return grid(n, 10, (u, v) => { const [p, d, N] = f(u), a = v * 6.2832, w = width(u) / 2, c = Math.cos(a); return [p.x + d.x * c * w + N.x * Math.sin(a) * th * (0.6 + 0.4 * c), p.y + d.y * c * w + N.y * Math.sin(a) * th * (0.6 + 0.4 * c), p.z + d.z * c * w + N.z * Math.sin(a) * th * (0.6 + 0.4 * c)]; }); };
/** 날 가장자리를 따라가는 빛줄 (k ±1 = 어느 쪽 가장자리) */
const edge = (path, width, D, k, r, a = 0.03, b = 0.97) => { const f = side(path, D); return tube(Array.from({ length: 12 }, (_, i) => { const u = lerp(a, b, i / 11), [p, d] = f(u), w = width(u) / 2 * k; return [p.x + d.x * w, p.y + d.y * w + 0.004, p.z + d.z * w]; }), r, 20, 5); };

const CACHE = new Map();
function build(id, paint) {
  const key = id + paint; if (CACHE.has(key)) return CACHE.get(key); const C = CAR[id], J = [], S = [], L = [], Z = [0, 0, 1], X = [1, 0, 0], q = C.curl;
  const bone = (parent = -1) => J.push(parent) - 1, part = (b, ...g) => S.push([b, merge(g.flat(9))]), lit = (b, ...g) => L.push([b, merge(g.flat(9))]), two = (fn) => [-1, 1].map(fn), B = {};
  // ---------- 2 뒷날개 ----------
  { const mast = bone(), W = 0.66, mid = (u) => { const x = (u * 2 - 1) * W; return [x, -0.05 * q * (x / W) ** 2 + 0.02, -0.16 * (x / W) ** 2]; }, mw = () => 0.34;
    part(mast, dye(paint, blade(mid, mw, 0.024, Z)), dye(CARBON, two((s) => grid(12, 8, (u, v) => { const a = v * 6.2832, y = lerp(-0.6, -0.005, u), z = lerp(0.42, 0.04, u ** 0.55); return [s * (0.42 + 0.012 * Math.cos(a)), y, z + Math.sin(a) * lerp(0.13, 0.07, u)]; })))); // 백조 목처럼 휜 받침 둘
    lit(mast, edge(mid, mw, Z, -1, 0.011, 0.0, 1));
    B.mast = mast; B.out = two((s) => { const o = bone(mast), p = bone(o), path = (u) => [s * lerp(-0.1, 0.74, u), -0.05 * q + 0.02 - 0.02 * u + 0.16 * q * u * u, -0.16 - 0.34 * u ** 1.5], w = (u) => lerp(0.31, 0.2, smooth(0.2, 1, u));
      part(o, dye(paint, blade(path, w, 0.019, Z))); lit(o, edge(path, w, Z, -1, 0.01));
      const pl = (u) => [0, lerp(0.07, -0.26, u), -0.06 - 0.16 * u], pw = (u) => lerp(0.3, 0.14, u); part(p, dye(CARBON, blade(pl, pw, 0.011, Z, 10))); lit(p, edge(pl, pw, Z, -1, 0.009)); return { s, o, p, tip: path(1) }; }); }
  // ---------- 3 옆 칼날 (한쪽에 위아래 둘) ----------
  B.side = two((s) => { const up = bone(), lo = bone(), a = (u) => [s * (0.02 + 0.2 * u + 0.3 * u * u), 0.02 + 0.1 * u + 0.16 * q * u * u, -2.0 * u], aw = (u) => 0.03 + 0.2 * Math.sin(Math.PI * Math.min(1, 0.12 + 0.86 * u)) ** 0.8, b = (u) => [s * (0.03 + 0.1 * u), 0.03 * u, -0.9 * u], bw = (u) => 0.03 + 0.1 * Math.sin(Math.PI * Math.min(1, 0.2 + 0.78 * u));
    part(up, dye(paint, blade(a, aw, 0.022, X, 30))); lit(up, edge(a, aw, X, s, 0.011)); part(lo, dye(CARBON, blade(b, bw, 0.018, X, 16))); lit(lo, edge(b, bw, X, s, 0.009)); return { s, up, lo }; });
  // ---------- 4 바닥 확산판 + 뒤 모서리 날 ----------
  { const tray = bone(), W = C.w * 0.9, bar = (x, d = 0) => [x, 0.13 + 0.07 * (1 - (x / W) ** 2) + d, -0.02 + 0.2 * (x / W) ** 2];
    part(tray, dye(CARBON, grid(10, 20, (u, v) => { const x = lerp(-W, W, v), e = bar(x); return [x, lerp(0, e[1], u ** 1.6), lerp(0.7, e[2], u)]; }), tube(Array.from({ length: 13 }, (_, i) => bar(lerp(-W, W, i / 12))), 0.02, 24, 6)));
    lit(tray, tube(Array.from({ length: 13 }, (_, i) => bar(lerp(-W, W, i / 12), 0.026)), 0.011, 24, 5));
    B.tray = tray; B.fins = [-0.78, -0.47, -0.16, 0.16, 0.47, 0.78].map((k) => { const b = bone(tray), x = k * W, p = (u) => [0, lerp(-0.1, 0.17, u), lerp(0.1, -0.16, u)]; part(b, dye(GUN, blade(p, (u) => lerp(0.34, 0.08, u), 0.01, Z, 8))); return { b, x, z: bar(x)[2], k }; });
    B.corner = two((s) => { const b = bone(), p = (u) => [s * (0.03 * Math.sin(u * 3.14) + 0.05 * u * q), lerp(-0.32, 0.36, u), -0.06 - 0.34 * u ** 1.6], w = (u) => lerp(0.26, 0.05, u); part(b, dye(paint, blade(p, w, 0.016, Z, 14))); lit(b, edge(p, w, Z, -1, 0.011)); return { s, b }; }); }
  // ---------- 5 초승달 날개, 앞 작은 날개 ----------
  B.moon = two((s) => { const a = bone(), b = bone(a), K = (u) => [s * (0.05 + 0.86 * u), 0.05 * u + (0.1 + 0.22 * q) * u * u, -0.1 - 0.95 * u - 0.5 * u * u], sub = (u0, u1) => (u) => K(lerp(u0, u1, u)), kw = (u) => 0.05 + 0.3 * Math.sin(Math.PI * clamp(0.14 + 0.86 * u, 0, 1)) ** 0.75, sw = (u0, u1, k) => (u) => kw(lerp(u0, u1, u)) * k;
    part(a, dye(CARBON, blade(sub(0, 0.6), sw(0, 0.6, 1), 0.024, X, 20))); lit(a, edge(sub(0, 0.6), sw(0, 0.6, 1), X, s, 0.012)); part(b, dye(paint, blade(sub(0.45, 1), sw(0.45, 1, 0.94), 0.017, X, 18))); lit(b, edge(sub(0.45, 1), sw(0.45, 1, 0.94), X, s, 0.012), edge(sub(0.45, 1), sw(0.45, 1, 0.94), X, -s, 0.007, 0.1)); return { s, a, b, tip: K(1) }; });
  B.nose = two((s) => { const b = bone(), p = (u) => [s * 0.42 * u, 0.1 * u * u * (0.5 + q), -0.24 * u], w = (u) => lerp(0.24, 0.08, u); part(b, dye(CARBON, blade(p, w, 0.013, Z, 10))); lit(b, edge(p, w, Z, -1, 0.009)); return { s, b }; });
  const pack = (list) => { const p = [], n = [], c = [], si = [], sw = [], ix = []; for (const [b, g] of list) { const o = p.length / 3, A = g.attributes; for (const v of A.position.array) p.push(v); for (const v of A.normal.array) n.push(v); for (const v of A.color.array) c.push(v); for (let i = 0; i < A.position.count; i++) { si.push(b, 0, 0, 0); sw.push(1, 0, 0, 0); } for (const i of g.index.array) ix.push(i + o); g.dispose(); } const g = new THREE.BufferGeometry(), F = (k, d, s) => g.setAttribute(k, new THREE.Float32BufferAttribute(d, s)); F('position', p, 3); F('normal', n, 3); F('color', c, 3); g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); F('skinWeight', sw, 4); g.setIndex(ix); return g; };
  const r = { C, J, B, solid: pack(S), light: pack(L) }; CACHE.set(key, r); return r;
}

export class MechKit {
  /** color 차체 색, st 차의 에너지 모양(색 GLSL 포함), glowC 빛 색 */
  constructor(root, U, id, color, st, glowC) {
    const ecol = st.ecol;
    const K = this.K = build(CAR[id] ? id : 'volt', color), C = K.C; this.q = [1, 1, 0, 0, 0, 0]; this.n = 0; this.burn = 0; this.hit = 0; this.top = new THREE.Group(); root.add(this.top);
    this.J = K.J.map(() => new THREE.Bone()); K.J.forEach((p, i) => (p < 0 ? this.top : this.J[p]).add(this.J[i])); const sk = this.sk = new THREE.Skeleton(this.J, this.J.map(() => new THREE.Matrix4())), I = new THREE.Matrix4();
    this.base = new THREE.Color(glowC || C.line); this.solid = new THREE.SkinnedMesh(K.solid.clone(), trimMat()); this.light = new THREE.SkinnedMesh(K.light.clone(), glow(this.base)); patch(this.solid.material, U, st); for (const m of [this.solid, this.light]) { m.frustumCulled = false; this.top.add(m); m.bind(sk, I); }
    // 날개 끝에서 길게 흐르는 줄 (5레벨)
    const P = [], A = [], ix = []; for (const s of [-1, 1]) for (let i = 0; i <= 30; i++) for (let j = 0; j <= 2; j++) { const b = P.length / 3; const T = K.B.moon[s < 0 ? 0 : 1].tip; P.push(s * (C.w + 0.04) + T[0], C.h + 0.1 + T[1], -1.15 + T[2]); A.push(i / 30, j / 2); if (i < 30 && j < 2) ix.push(b, b + 3, b + 1, b + 1, b + 3, b + 4); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aU', new THREE.Float32BufferAttribute(A, 2)); g.setIndex(ix); this.on = { value: 0 };
    this.tail = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...BLEND, uniforms: { ...U, uOn: this.on }, vertexShader: 'attribute vec2 aU;varying vec2 vU;varying vec3 vP;uniform float uLen,uBurn;uniform vec2 uPath;void main(){vU=aU;float far=aU.x*(2.+7.*uLen*(1.+.5*uBurn));vec3 p=position;p.y+=(aU.y-.5)*.07;p.z-=far;p.x+=-uPath.x*far+uPath.y*far*far*.5;vP=p;gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}',
      fragmentShader: `varying vec2 vU;varying vec3 vP;uniform float uOn;${NOISE}${ecol}void main(){vec3 c=ecol(2.6,vP*.6);float y=abs(vU.y*2.-1.),v=(1.-y*y)*pow(1.-vU.x,1.3)*smoothstep(0.,.03,vU.x)*.8*uOn;gl_FragColor=vec4(c*v*1.2+HOT*v*v*.2,v*.6);}` })); sizer(this.tail, U); this.tail.frustumCulled = false; this.tail.renderOrder = 5; root.add(this.tail); this.pose();
  }
  /** lv 지금 레벨. 낮은 레벨 것부터 차례로 움직임. hit = 이번 프레임에 잠긴 부품이 있으면 1(작은 것)·2(마지막) */
  update(lv, dt, burn = 0) {
    this.hit = 0; let moving = false; const q = this.q;
    if (lv < 2 && q[2] > 0 && dt < 0.5) for (let l = 2; l < 6; l++) q[l] = Math.max(0, q[l] - dt * 2);
    else for (let l = 2; l <= lv && !moving; l++) if (q[l] < 1) { moving = true; const a = q[l], b = q[l] = Math.min(1, a + dt / TIME); for (const k of [0.3, 0.62]) if (a < k && b >= k) this.hit = 1; if (b >= 1) this.hit = 2; }
    this.burn += (burn - this.burn) * (1 - Math.exp(-7 * dt)); this.moving = moving;
    const show = this.n++ < 3 || q[2] > 0; this.top.visible = show; if (show) this.pose(); this.on.value = q[5]; this.tail.visible = this.n < 4 || q[5] > 0.5;
    this.light.material.color.copy(this.base).multiplyScalar(0.85 + 0.7 * this.burn + (moving ? 0.5 : 0));
  }
  pose() {
    const { K: { B, C }, J, q, burn } = this, put = (i, x, y, z, rx = 0, ry = 0, rz = 0, k = 1) => { const b = J[i]; b.position.set(x, y, z); b.rotation.set(rx, ry, rz); b.scale.setScalar(Math.max(0.001, k)); }, on = (x) => x > 0 ? 1 : 0, [, , a, w, j, f] = q;
    // 받침이 올라옴 → 양쪽이 미끄러져 나옴 → 끝판이 접혀 내려감. 에너지를 쓰면 날개가 눕고 낮아짐
    put(B.mast, 0, lerp(C.d - 0.1, C.y - 0.05 * burn, go(a, 0, 0.42)), C.t + 0.2 - 0.12 * go(a, 0.1, 0.5), 0.1 * (1 - burn) * go(a, 0.3, 0.6), 0, 0, on(a));
    for (const t of B.out) { put(t.o, t.s * lerp(0.0, 0.62, go(a, 0.38, 0.74)), 0, lerp(0.14, 0, go(a, 0.38, 0.74))); put(t.p, t.tip[0], t.tip[1], t.tip[2], 0, 0, t.s * -1.5 * (1 - go(a, 0.72, 1)), on(a)); }
    for (const t of B.side) { // 옆구리 안에 접혀 있다가 뒤로 밀려 나오며 벌어짐
      put(t.up, t.s * lerp(C.w - 0.3, C.w - 0.02, go(w, 0, 0.35)), C.h, lerp(0.1, -0.62, go(w, 0, 0.5)), 0, t.s * (0.24 * (1 - go(w, 0.42, 0.78)) + 0.05 * burn), 0, on(w)); put(t.lo, t.s * lerp(C.w - 0.3, C.w - 0.05, go(w, 0.5, 0.8)), 0.4, lerp(-1.5, -1.9, go(w, 0.5, 0.85)), 0, t.s * 0.4 * (1 - go(w, 0.7, 1)), 0, on(w)); }
    // 판이 밀려 나옴 → 누워 있던 날이 바깥부터 차례로 섬 → 모서리 날이 뒤로 나옴
    put(B.tray, 0, 0.1, C.t - 0.12 - 0.3 * go(j, 0, 0.36) + 0.3, 0, 0, 0, on(j)); for (const t of B.fins) { const o = 0.3 + 0.1 * (1 - Math.abs(t.k)); put(t.b, t.x, 0.1, t.z + 0.12, 0, 0, Math.sign(t.k) * 1.45 * (1 - go(j, o, o + 0.3))); }
    for (const t of B.corner) put(t.b, t.s * (C.w - 0.07), lerp(0.5, 0.66, go(j, 0.6, 1)), C.t + lerp(0.42, 0.02, go(j, 0.6, 1)), 0, 0, 0, on(j));
    for (const t of B.moon) { // 옆 칼날 위에서 돌아 나옴 → 속 날이 미끄러져 길어짐 → 살짝 들림
      const s = go(f, 0.44, 0.8); put(t.a, t.s * lerp(C.w - 0.3, C.w + 0.04, go(f, 0, 0.3)), C.h + 0.1, -1.15, 0, t.s * (0.62 * (1 - go(f, 0.2, 0.55)) + 0.22 * burn), t.s * 0.12 * go(f, 0.75, 1), on(f)); put(t.b, t.s * -0.34 * (1 - s), -0.06 * (1 - s), 0.56 * (1 - s)); }
    for (const t of B.nose) put(t.b, t.s * lerp(C.f[0] - 0.35, C.f[0], go(f, 0.5, 0.8)), C.f[1], C.f[2], 0, t.s * 0.5 * (1 - go(f, 0.7, 1)), 0, on(f));
  }
  dispose() { this.top.removeFromParent(); this.tail.removeFromParent(); this.sk.dispose(); for (const m of [this.solid, this.light, this.tail]) { m.geometry.dispose(); m.material.dispose(); } }
}
