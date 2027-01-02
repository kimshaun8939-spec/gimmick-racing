// 레벨마다 차 안에서 나오는 기계. 부품마다 관절(Bone)이 있어 밀려 나오고, 돌고, 펼쳐지고, 잠김. 그리기 2번(금속 + 빛) + 5레벨 꼬리 줄 1번
//   2 터빈: 뒤 덮개가 들려 열리고 터빈 두 개가 올라와 돎 / 3 옆 날개: 어깨에서 밀려 나와 꺾이고, 속에서 한 칸 더 나오고, 끝이 접혀 올라감
//   4 추진구: 뒤로 밀려 나오며 반 바퀴 돌아 잠기고 꽃잎이 벌어짐 / 5 꼬리 부채: 팔이 뻗고 겹친 날 일곱 장이 부채처럼 펴지며 톱니가 돎
import * as THREE from 'three';
import { V, clamp, lerp, both, box, dye, grid, merge, plate, slab, tube, wire, trimMat, glow, CARBON, GUN } from './carKit.js';
import { NOISE, BLEND, sizer } from './fxKit.js';

const SIL = '#98a2b6', HP = Math.PI / 2, TIME = 1.7;
/** w 뒤 반폭, d 뒤 덮개 높이, y 날개 높이(타이어 위), t 꼬리 끝, b 추진구 [x, y], tz 터빈 자리, feather 깃 모양 */
const CAR = {
  volt: { w: 1.02, d: 0.84, y: 0.79, t: -2.5, b: [0.58, 0.5], tz: -1.5, tx: 0.56, line: '#4fd2ff' },
  ember: { w: 1.22, d: 0.98, y: 0.92, t: -2.24, b: [0.74, 0.56], tz: -1.5, tx: 0.68, line: '#ffa040', feather: true },
};
/** 움직임의 한 토막: q가 a→b인 동안 0→1. 힘차게 나가 살짝 넘쳤다 딱 멈춤 */
const go = (q, a, b) => { const x = clamp((q - a) / (b - a), 0, 1); return x >= 1 ? 1 : 1 - (1 - x) ** 3 + 0.22 * Math.sin(x * Math.PI) * x; };
const cyl = (r0, r1, l, z = 0, n = 16, open = true) => new THREE.CylinderGeometry(r0, r1, l, n, 1, open).rotateX(-HP).translate(0, 0, z); // r0 뒤쪽, r1 앞쪽
const ring = (r, t, z, n = 24) => new THREE.TorusGeometry(r, t, 6, n).translate(0, 0, z);

const CACHE = new Map();
/** 관절과 모양. 모양은 자기 관절 기준 자리로 만듦 */
function build(id, paint) {
  const key = id + paint; if (CACHE.has(key)) return CACHE.get(key); const C = CAR[id], J = [], S = [], L = [];
  const bone = (parent = -1) => J.push(parent) - 1, add = (to, b, ...g) => to.push([b, merge(g)]), part = (b, ...g) => add(S, b, g), lit = (b, ...g) => add(L, b, g), two = (fn) => [-1, 1].map(fn), B = {};
  // ---------- 2 터빈 ----------
  B.turbine = two((s) => {
    const lid = bone(), pod = bone(), fan = bone(pod);
    part(lid, dye(paint, plate([[0, 0.34], [-s * 0.4, 0.28], [-s * 0.4, -0.3], [0, -0.36]], 0, 0.03, 0.01)), dye(CARBON, plate([[-s * 0.02, 0.3], [-s * 0.36, 0.24], [-s * 0.36, -0.26], [-s * 0.02, -0.32]], -0.03, 0.025, 0.006)), dye(SIL, [0.2, -0.2].map((z) => tube([[0, 0, z + 0.05], [0, 0, z - 0.05]], 0.03, 2, 8)), [0.16, -0.16].map((z) => wire([[-s * 0.3, -0.03, z], [-s * 0.14, -0.2, z]], 0.014))));
    lit(lid, wire([[-s * 0.37, 0.036, 0.24], [-s * 0.37, 0.036, -0.26]], 0.01));
    part(pod, dye(paint, grid(20, 6, (i, j) => { const a = i * 6.2832, r = [0.17, 0.215, 0.23, 0.225, 0.215, 0.2, 0.185][Math.round(j * 6)]; return [Math.cos(a) * r, Math.sin(a) * r, 0.34 - 0.62 * j]; })), dye(SIL, ring(0.19, 0.024, 0.34), ring(0.2, 0.022, -0.3), ring(0.235, 0.014, 0.05)), dye(CARBON, cyl(0.17, 0.15, 0.6, 0.02)), dye(GUN, [0.18, -0.14].map((z) => tube([[0, -0.2, z], [0, -0.62, z]], 0.035, 2, 8)), box(0.16, 0.07, 0.5, 0, -0.25, 0), [0, 1, 2, 3].map((i) => box(0.02, 0.05, 0.42, Math.cos(0.6 + i * 0.65) * 0.235, Math.sin(0.6 + i * 0.65) * 0.235, 0.0))));
    lit(pod, ring(0.168, 0.016, -0.3), new THREE.CircleGeometry(0.15, 20).rotateY(Math.PI).translate(0, 0, -0.02));
    part(fan, dye(SIL, Array.from({ length: 9 }, (_, i) => { const a = i / 9 * 6.2832; return grid(3, 2, (u, v) => { const r = lerp(0.05, 0.165, u), q = a + (v - 0.5) * 0.42 + u * 0.25; return [Math.cos(q) * r, Math.sin(q) * r, -0.2 - (v - 0.5) * 0.09]; }); }), new THREE.ConeGeometry(0.055, 0.13, 12).rotateX(-HP).translate(0, 0, -0.25)));
    return { s, lid, pod, fan };
  });
  // ---------- 3 옆 날개 ----------
  B.wing = two((s) => {
    const rail = bone(), arm = bone(rail), mid = bone(arm), tip = bone(mid), f = C.feather;
    part(rail, dye(GUN, box(0.34, 0.07, 0.2, -s * 0.14, 0, 0), both(box(0.03, 0.03, 0.26, 0.05, 0, 0))), dye(SIL, new THREE.CylinderGeometry(0.095, 0.095, 0.11, 14), new THREE.CylinderGeometry(0.05, 0.05, 0.15, 8)));
    // 날개는 뒤(-z)로 뻗은 모양으로 만들고 어깨 관절이 바깥으로 돌림
    const blade = (a, b, w0, w1, y, t, sw = 0) => plate(f ? [[s * w0 * 0.45, a], [s * w0 * 0.6, (a + b) / 2], [s * w1 * 0.35, b], [-s * w1 * 0.25, b + 0.06], [-s * w0 * 0.6, (a * 2 + b) / 3]] : [[s * w0 * 0.5, a], [s * (w1 * 0.5 + sw), b], [-s * w1 * 0.5, b + 0.14], [-s * w0 * 0.5, a]], y, t, 0.008);
    part(arm, dye(paint, blade(-0.04, -0.78, 0.38, 0.32, 0.005, 0.04)), dye(CARBON, blade(0, -0.76, 0.3, 0.26, -0.04, 0.035)), dye(SIL, wire([[-s * 0.12, -0.05, -0.02], [-s * 0.1, -0.05, -0.4]], 0.03, 8)), dye(GUN, wire([[-s * 0.1, -0.05, -0.38], [-s * 0.08, -0.05, -0.66]], 0.017, 8), [0.2, 0.45].map((z) => box(0.26, 0.015, 0.03, 0, 0.05, -z))));
    lit(arm, wire([[s * 0.19, 0.03, -0.08], [s * 0.165, 0.03, -0.74]], 0.014));
    part(mid, dye(CARBON, blade(0.1, -0.56, 0.27, 0.2, -0.018, 0.03)), dye(SIL, both(box(0.022, 0.03, 0.6, 0.1, -0.012, -0.2))), dye(paint, blade(-0.16, -0.56, 0.22, 0.18, 0.012, 0.014)));
    lit(mid, wire([[s * 0.13, 0.012, -0.02], [s * 0.1, 0.012, -0.55]], 0.012));
    part(tip, dye(paint, blade(0.02, -0.46, 0.2, 0.05, -0.014, 0.028, f ? 0 : 0.03)), dye(SIL, new THREE.CylinderGeometry(0.03, 0.03, 0.22, 8).rotateZ(HP)));
    lit(tip, wire([[s * 0.1, 0, 0], [s * 0.05, 0, -0.45]], 0.014));
    return { s, rail, arm, mid, tip };
  });
  // ---------- 4 추진구 ----------
  B.jet = two((s) => {
    const slide = bone(), roll = bone(slide), petals = Array.from({ length: 8 }, () => bone(roll));
    part(slide, dye(SIL, [0.25, 2.3, 4.2].map((a) => tube([[Math.cos(a) * 0.14, Math.sin(a) * 0.14, 0.7], [Math.cos(a) * 0.14, Math.sin(a) * 0.14, 0.1]], 0.02, 2, 8))), dye(GUN, cyl(0.17, 0.15, 0.12, 0.3), ring(0.17, 0.02, 0.24)));
    part(roll, dye(paint, cyl(0.205, 0.19, 0.3, 0.06, 20)), dye(CARBON, cyl(0.16, 0.13, 0.4, 0.05)), dye(SIL, ring(0.205, 0.02, 0.2), ring(0.208, 0.024, -0.1), [0, 1, 2, 3].map((i) => box(0.05, 0.03, 0.2, 0, 0.215, 0.05).applyMatrix4(new THREE.Matrix4().makeRotationZ(i * HP + 0.78)))));
    lit(roll, ring(0.15, 0.022, -0.08), new THREE.CircleGeometry(0.1, 18).rotateY(Math.PI).translate(0, 0, 0.0), [0, 1].map((i) => box(0.03, 0.012, 0.16, 0, i ? 0.212 : -0.212, 0.05)));
    for (const p of petals) { part(p, dye(GUN, grid(4, 3, (u, v) => { const a = HP + (v - 0.5) * 0.7, r = 0.2 - 0.02 * u; return [Math.cos(a) * r, Math.sin(a) * r - 0.2, -0.24 * u]; })), dye(SIL, box(0.06, 0.02, 0.05, 0, 0.005, -0.01))); lit(p, wire([[-0.05, -0.03, -0.235], [0.05, -0.03, -0.235]], 0.009)); }
    return { s, slide, roll, petals };
  });
  // ---------- 5 꼬리 부채 ----------
  { const boom = bone(), hub = bone(boom), gear = bone(hub), fans = Array.from({ length: 7 }, () => bone(hub));
    part(boom, dye(GUN, both(slab([[0.62, -0.2], [0.05, -0.03], [-0.04, 0.05], [0.0, 0.08], [0.62, -0.08]], 0.1, 0.035))), dye(SIL, both(tube([[0.17, -0.15, 0.62], [0.17, 0, 0.06]], 0.018, 2, 8))));
    part(hub, dye(CARBON, cyl(0.15, 0.15, 0.12, 0, 20, false)), dye(SIL, ring(0.155, 0.018, -0.06)));
    part(gear, dye(SIL, cyl(0.2, 0.2, 0.05, -0.02, 24), Array.from({ length: 12 }, (_, i) => box(0.05, 0.06, 0.05, 0, 0.215, -0.02).applyMatrix4(new THREE.Matrix4().makeRotationZ(i / 12 * 6.2832)))));
    lit(gear, new THREE.CircleGeometry(0.075, 6).rotateY(Math.PI).translate(0, 0, -0.068), [0, 1, 2].map((i) => box(0.022, 0.09, 0.01, 0, 0.13, -0.05).applyMatrix4(new THREE.Matrix4().makeRotationZ(i * 2.094))));
    fans.forEach((b, i) => { const l = 0.86 - 0.05 * Math.abs(i - 3), z = (i - 3) * 0.012, sh = C.feather ? [[0.03, 0.2], [0.1, 0.5], [0.075, 0.76 * l + 0.1], [0, l + 0.08], [-0.05, 0.7 * l], [-0.04, 0.2]] : [[0.035, 0.2], [0.085, 0.45], [0.06, l], [-0.02, l + 0.1], [-0.05, 0.45], [-0.035, 0.2]], up = (g) => g.rotateX(-HP); // 위(+y)로 선 날
      part(b, dye(paint, up(plate(sh, 0, 0.022, 0.006)).translate(0, 0, z)), dye(SIL, box(0.05, 0.14, 0.04, 0, 0.2, z))); lit(b, wire(sh.slice(1, 4).map(([x, y]) => [x, y, z - 0.034]), 0.016)); });
    Object.assign(B, { boom, hub, gear, fans }); }
  const pack = (list) => { const p = [], n = [], c = [], si = [], sw = [], ix = []; for (const [b, g] of list) { const o = p.length / 3, A = g.attributes; for (const v of A.position.array) p.push(v); for (const v of A.normal.array) n.push(v); for (const v of A.color.array) c.push(v); for (let i = 0; i < A.position.count; i++) { si.push(b, 0, 0, 0); sw.push(1, 0, 0, 0); } for (const i of g.index.array) ix.push(i + o); g.dispose(); } const g = new THREE.BufferGeometry(), F = (k, d, s) => g.setAttribute(k, new THREE.Float32BufferAttribute(d, s)); F('position', p, 3); F('normal', n, 3); F('color', c, 3); g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); F('skinWeight', sw, 4); g.setIndex(ix); return g; };
  const r = { C, J, B, solid: pack(S), light: pack(L) }; CACHE.set(key, r); return r;
}

export class MechKit {
  /** color 차체 색, ecol 차의 에너지 색(GLSL), glowC 빛 색 */
  constructor(root, U, id, color, ecol, glowC) {
    const K = this.K = build(CAR[id] ? id : 'volt', color), C = K.C; this.q = [1, 1, 0, 0, 0, 0]; this.n = 0; this.turn = 0; this.burn = 0; this.hit = 0; this.top = new THREE.Group(); root.add(this.top);
    this.J = K.J.map(() => new THREE.Bone()); K.J.forEach((p, i) => (p < 0 ? this.top : this.J[p]).add(this.J[i])); const sk = this.sk = new THREE.Skeleton(this.J, this.J.map(() => new THREE.Matrix4())), I = new THREE.Matrix4();
    this.base = new THREE.Color(glowC || C.line); this.solid = new THREE.SkinnedMesh(K.solid.clone(), trimMat()); this.light = new THREE.SkinnedMesh(K.light.clone(), glow(this.base)); for (const m of [this.solid, this.light]) { m.frustumCulled = false; this.top.add(m); m.bind(sk, I); }
    // 날개 끝에서 길게 흐르는 줄 (5레벨)
    const P = [], A = [], ix = []; for (const s of [-1, 1]) for (let i = 0; i <= 30; i++) for (let j = 0; j <= 2; j++) { const b = P.length / 3; P.push(s * (C.w + 1.28), C.y + 0.1, C.tz - 0.38); A.push(i / 30, j / 2); if (i < 30 && j < 2) ix.push(b, b + 3, b + 1, b + 1, b + 3, b + 4); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aU', new THREE.Float32BufferAttribute(A, 2)); g.setIndex(ix); this.on = { value: 0 };
    this.tail = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...BLEND, uniforms: { ...U, uOn: this.on }, vertexShader: 'attribute vec2 aU;varying vec2 vU;varying vec3 vP;uniform float uLen,uBurn;uniform vec2 uPath;void main(){vU=aU;float far=aU.x*(2.+7.*uLen*(1.+.5*uBurn));vec3 p=position;p.y+=(aU.y-.5)*.07;p.z-=far;p.x+=-uPath.x*far+uPath.y*far*far*.5;vP=p;gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}',
      fragmentShader: `varying vec2 vU;varying vec3 vP;uniform float uOn;${NOISE}${ecol}void main(){vec3 c=ecol(2.6,vP*.6);float y=abs(vU.y*2.-1.),v=(1.-y*y)*pow(1.-vU.x,1.3)*smoothstep(0.,.03,vU.x)*.8*uOn;gl_FragColor=vec4(c*v*1.2+HOT*v*v*.2,v*.6);}` })); sizer(this.tail, U); this.tail.frustumCulled = false; this.tail.renderOrder = 5; root.add(this.tail); this.pose();
  }
  /** lv 지금 레벨. 낮은 레벨 것부터 차례로 움직임. hit = 이번 프레임에 잠긴 부품이 있으면 1(작은 것)·2(마지막) */
  update(lv, dt, burn = 0) {
    this.hit = 0; let moving = false; const q = this.q;
    if (lv < 2 && q[2] > 0 && dt < 0.5) for (let l = 2; l < 6; l++) q[l] = Math.max(0, q[l] - dt * 2);
    else for (let l = 2; l <= lv && !moving; l++) if (q[l] < 1) { moving = true; const a = q[l], b = q[l] = Math.min(1, a + dt / TIME); for (const k of [0.3, 0.62]) if (a < k && b >= k) this.hit = 1; if (b >= 1) this.hit = 2; }
    this.burn += (burn - this.burn) * (1 - Math.exp(-7 * dt)); this.turn += dt * (7 + 16 * this.burn); this.moving = moving;
    const show = this.n++ < 3 || q[2] > 0; this.top.visible = show; if (show) this.pose(); this.on.value = q[5]; this.tail.visible = this.n < 4 || q[5] > 0.5;
    this.light.material.color.copy(this.base).multiplyScalar(0.85 + 0.7 * this.burn + (moving ? 0.5 : 0));
  }
  pose() {
    const { K: { B, C }, J, q, burn } = this, put = (i, x, y, z, rx = 0, ry = 0, rz = 0, k = 1) => { const b = J[i]; b.position.set(x, y, z); b.rotation.set(rx, ry, rz); b.scale.setScalar(Math.max(0.001, k)); }, on = (x) => x > 0 ? 1 : 0, [, , a, w, j, f] = q;
    for (const t of B.turbine) { // 덮개가 떠오름 → 바깥으로 젖혀짐 → 터빈이 올라옴 → 돌기 시작
      put(t.lid, t.s * (C.tx + 0.28), C.d - 0.12 + 0.13 * go(a, 0, 0.22), C.tz, 0, 0, -t.s * 1.85 * go(a, 0.18, 0.5), on(a)); put(t.pod, t.s * C.tx, C.d - 0.3 + 0.46 * go(a, 0.34, 0.78), C.tz - 0.12 * go(a, 0.7, 1), 0.05 * go(a, 0.7, 1), 0, 0, 1.18 * on(a)); put(t.fan, 0, 0, 0, 0, 0, t.s * this.turn * 1.6 * clamp((a - 0.6) * 2.5, 0, 1)); }
    for (const t of B.wing) { // 옆으로 밀려 나옴 → 어깨가 꺾임 → 속 날이 미끄러져 나옴 → 끝이 접혀 올라감
      put(t.rail, t.s * (C.w - 0.5 + 0.5 * go(w, 0, 0.3)), C.y, C.tz + 0.75, 0, 0, 0, on(w)); put(t.arm, 0, 0, 0, 0, -t.s * (1.02 - 0.3 * burn) * go(w, 0.26, 0.6), t.s * 0.1 * go(w, 0.5, 0.7)); put(t.mid, 0, 0, -0.16 - 0.52 * go(w, 0.56, 0.82)); put(t.tip, 0, 0, -0.5, 1.05 * go(w, 0.78, 1), 0, 0, 0.3 + 0.7 * go(w, 0.7, 0.85)); }
    for (const t of B.jet) { // 뒤로 밀려 나옴 → 반 바퀴 돌아 잠김 → 꽃잎이 벌어짐
      put(t.slide, t.s * C.b[0], C.b[1], C.t + 0.5 - 0.72 * go(j, 0, 0.36), 0, 0, 0, on(j)); put(t.roll, 0, 0, 0, 0, 0, t.s * Math.PI * go(j, 0.34, 0.68)); t.petals.forEach((p, i) => { const r = i / 8 * 6.2832; put(p, Math.cos(r + HP) * 0.2, Math.sin(r + HP) * 0.2, -0.1, 0, 0, r); J[p].rotateX(-0.3 + (0.85 + 0.25 * burn) * go(j, 0.64, 1)); }); }
    // 팔이 뻗음 → 축이 일어섬 → 겹친 날이 부채로 펴짐
    put(B.boom, 0, C.d - 0.16 + 0.12 * go(f, 0.2, 0.4), C.t + 0.5 - 0.86 * go(f, 0, 0.3), 0, 0, 0, on(f)); put(B.hub, 0, 0.04, 0, 0.32 - 0.5 * (1 - go(f, 0.26, 0.5)), 0, 0); put(B.gear, 0, 0, 0, 0, 0, this.turn * 0.5 * clamp((f - 0.5) * 2, 0, 1));
    B.fans.forEach((b, i) => put(b, 0, -0.32 * (1 - go(f, 0.3, 0.55)), 0, 0, 0, -(i - 3) * (0.5 + 0.05 * burn) * go(f, 0.5, 0.9 + 0.033 * Math.abs(i - 3)), 0.25 + 0.75 * go(f, 0.3, 0.55)));
  }
  dispose() { this.top.removeFromParent(); this.tail.removeFromParent(); this.sk.dispose(); for (const m of [this.solid, this.light, this.tail]) { m.geometry.dispose(); m.material.dispose(); } }
}
