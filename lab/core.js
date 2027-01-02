// 주행 방식 체험판의 공통 틀: 코스 만들기, 풍경, 차·카메라, 소리
// 차 위치는 코스 기준 (s 앞으로 간 거리, x 옆 위치 +오른쪽, th 길과 이루는 각 +오른쪽, h 높이)
import * as THREE from 'three';
import { createCarModel } from '../src/carModel.js';
import { createSpeedFx } from '../src/speedFx.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, k) => a + (b - a) * k;
export const ease = (rate, dt) => 1 - Math.exp(-rate * dt);
const V = () => new THREE.Vector3();
export function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), s | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

const DS = 2;
/** pieces: [길이, 꺾는 각도(+오른쪽), 높이 변화, {f, tag, jump}] (넷째는 damCourse.js 설명). plain: 뒤집어 이어 붙이지 않음. arc: 처음부터 끝까지 같은 반지름. hill(s): 더할 높이 */
export function makeTrack({ pieces, arc = false, hill, shape = 'flat', W = 12, flat = 7, rho = 15, bankK = 12, plain = false, y0 = 0 }) {
  // 뒷부분은 앞부분을 좌우로 뒤집어 이어 붙여 길게
  const more = pieces.slice(1, Math.ceil(pieces.length * 0.62)).map(([l, d = 0, y = 0]) => [l, -d, -y]);
  if (!plain) pieces = [...pieces.slice(0, -1), [110], ...more, pieces.at(-1)];
  const K = [], Y = [], turns = [], tags = {}, gaps = [];
  let y = y0, s = 0;
  for (const [len, deg = 0, dy = 0, opt = {}] of pieces) {
    const n = Math.round(len / DS), kap = THREE.MathUtils.degToRad(deg) / (n * DS);
    if (deg) turns.push({ s0: s, s1: s + n * DS, sign: Math.sign(deg), R: 1 / Math.abs(kap) });
    const f = opt.f ?? 0.25, e = s + n * DS; if (opt.tag) { const t = tags[opt.tag] ||= { s0: s }; t.s1 = e; } if (opt.jump) gaps.push({ s0: s, s1: e, rise: opt.jump });
    for (let i = 0; i < n; i++) {
      const u = (i + 0.5) / n;
      K.push(arc ? kap : kap / (1 - f) * Math.min(1, u / f, (1 - u) / f) * (1 + (opt.tight || 0) * (2 * u - 1))); // tight: 들어갈수록 좁아지는 정도
      Y.push(y + dy * (u * u * (3 - 2 * u)));
    }
    y += dy; s += n * DS;
  }
  for (const g of gaps) for (let i = 0; i < Y.length; i++) { const d = i * DS - g.s0; if (d > -42 && d < 50) Y[i] += g.rise * (d < 0 ? 1 + d / 42 : 1 - d / 50) ** 2; } // 도약대
  const N = K.length, length = (N - 1) * DS;
  const P = []; let a = 0; const q = V();
  for (let i = 0; i < N; i++) {
    P.push(V().set(q.x, Y[i] + (hill ? hill(i * DS, length) : 0), q.z));
    a -= K[i] * DS; q.x += Math.sin(a) * DS; q.z += Math.cos(a) * DS;
  }
  return surface(P, K, { W, flat, rho, bankK, shape, turns, tags, gaps });
}
/** 자세 두 개를 반지름 R 원호와 직선으로 잇는 가장 짧은 길. 자세 = {p, a 방향각}. 2 m마다 [x, z] */
function link(A, B, R) {
  const TAU = 2 * Math.PI, mod = (v) => { const m = ((v % TAU) + TAU) % TAU; return m > TAU - 1e-3 ? 0 : m; }, cen = (q, sg) => [q.p.x - sg * R * Math.cos(q.a), q.p.z + sg * R * Math.sin(q.a)]; let best = null; // sg +1 오른쪽
  for (const s0 of [1, -1]) for (const s1 of [1, -1]) {
    const [ax, az] = cen(A, s0), [bx, bz] = cen(B, s1), dx = bx - ax, dz = bz - az, d = Math.hypot(dx, dz), base = Math.atan2(dx, dz); let h = base, L = d;
    if (s0 !== s1) { if (d < 2 * R) continue; L = Math.sqrt(d * d - 4 * R * R); h = base - s0 * Math.atan2(2 * R, L); }
    const t0 = mod(-s0 * (h - A.a)), t1 = mod(-s1 * (B.a - h)), len = (t0 + t1) * R + L; if (!best || len < best.len) best = { len, s0, s1, t0, t1, L };
  }
  const out = [], { s0, s1, t0, L, len } = best, n = Math.max(1, Math.round(len / DS)), h = len / n / 4; let { x, z } = A.p, a = A.a;
  for (let i = 0; i < n * 4; i++) { if (i % 4 === 0) out.push([x, z]); const d = (i + 0.5) * h, k = d < t0 * R ? s0 : d < t0 * R + L ? 0 : s1; a -= k * h / R / 2; x += Math.sin(a) * h; z += Math.cos(a) * h; a -= k * h / R / 2; }
  return out;
}
/** 자세들을 차례로 이은 점들 (갈림길용). 자세 = {p, a, R 여기까지 오는 반지름} */
export function pathThrough(poses) {
  let pts = []; const marks = [0];
  for (let i = 1; i < poses.length; i++) { pts.push(...link(poses[i - 1], poses[i], poses[i].R || 90)); marks.push(pts.length); }
  const e = poses.at(-1).p; pts.push([e.x, e.z]); const n = pts.length, get = (q, i) => i < 0 ? [2 * q[0][0] - q[Math.min(n - 1, -i)][0], 2 * q[0][1] - q[Math.min(n - 1, -i)][1]] : i >= n ? [2 * q[n - 1][0] - q[Math.max(0, 2 * n - 2 - i)][0], 2 * q[n - 1][1] - q[Math.max(0, 2 * n - 2 - i)][1]] : q[i];
  for (let k = 0; k < 2; k++) { const q = pts; pts = q.map((_, i) => { let x = 0, z = 0; for (let j = -9; j <= 9; j++) { const g = get(q, i + j); x += g[0]; z += g[1]; } return [x / 19, z / 19]; }); } // 원호와 직선 사이를 부드럽게
  return pts.map(([x, z], i) => { let j = 0; while (j < marks.length - 2 && i > marks[j + 1]) j++; const flat = j === marks.length - 2 ? 32 : 0, u = clamp((i - marks[j]) / (marks[j + 1] - marks[j] - flat) / (poses[j + 1].up || 1), 0, 1); return V().set(x, lerp(poses[j].p.y, poses[j + 1].p.y, u * u * (3 - 2 * u)), z); });
}
/** 촘촘한 점들을 따라가는 길 */
export function trackThrough(pts, { W = 8, bankK = 10, flat0 = 0, flat1 = 0 }) { // flat0·flat1: 앞·끝에서 기울이지 않는 거리 (다른 길과 겹치는 자리)
  const D = [0]; for (let i = 1; i < pts.length; i++) D.push(D[i - 1] + pts[i].distanceTo(pts[i - 1]));
  const n = Math.round(D.at(-1) / DS), P = []; for (let i = 0, j = 0; i <= n; i++) { const d = D.at(-1) * i / n; while (j < D.length - 2 && D[j + 1] < d) j++; P.push(V().lerpVectors(pts[j], pts[j + 1], (d - D[j]) / (D[j + 1] - D[j]))); }
  const k0 = P.map((p, i) => { const a = P[Math.max(0, i - 2)], b = P[Math.min(n, i + 2)]; if (i < 2 || i > n - 2) return 0; const u = Math.atan2(p.x - a.x, p.z - a.z), v = Math.atan2(b.x - p.x, b.z - p.z); return -Math.atan2(Math.sin(v - u), Math.cos(v - u)) / (DS * 2); });
  const K = k0.map((_, i) => { let t = 0, w = 0; for (let j = -4; j <= 4; j++) if (k0[i + j] !== undefined) { t += k0[i + j]; w++; } return t / w; }), turns = [];
  for (let i = 0, on = null; i <= n; i++) { const g = Math.abs(K[i]) > 0.0035 ? Math.sign(K[i]) : 0; if (on && g !== on.sign) { on.s1 = i * DS; if (on.s1 - on.s0 > 50) turns.push(on); on = null; } if (g && !on) on = { s0: i * DS, sign: g }; }
  return surface(P, K, { W, bankK, turns, even: (i) => clamp(Math.min(flat0 ? i * DS - flat0 : 99, flat1 ? (n - i) * DS - flat1 : 99) / 40, 0, 1) });
}
/** 가운데 선(P)과 휘는 정도(K)로 길 면을 만듦 */
function surface(P, K, { W, flat = 7, rho = 15, bankK = 10, shape = 'flat', turns = [], tags = {}, gaps = [], even }) {
  const N = P.length, length = (N - 1) * DS, T = [], U = [], R = [];
  const up0 = V().set(0, 1, 0);
  for (let i = 0; i < N; i++) {
    const t = V().subVectors(P[Math.min(N - 1, i + 1)], P[Math.max(0, i - 1)]).normalize();
    let k = 0; for (let j = -8; j <= 8; j++) k += K[clamp(i + j, 0, N - 1)] / 17;
    const b = clamp(k * bankK, -0.24, 0.24) * (even ? even(i) : 1);
    const r0 = V().crossVectors(t, up0).normalize(), u0 = V().crossVectors(r0, t);
    T.push(t);
    R.push(r0.clone().multiplyScalar(Math.cos(b)).addScaledVector(u0, -Math.sin(b)));
    U.push(u0.clone().multiplyScalar(Math.cos(b)).addScaledVector(r0, Math.sin(b)));
  }
  const F = { p: V(), t: V(), r: V(), u: V() };
  function frame(s0) {
    const f = clamp(s0 / DS, 0, N - 1.001), i = Math.floor(f), k = f - i;
    F.p.lerpVectors(P[i], P[i + 1], k); F.t.lerpVectors(T[i], T[i + 1], k).normalize();
    F.r.lerpVectors(R[i], R[i + 1], k).normalize(); F.u.lerpVectors(U[i], U[i + 1], k).normalize();
    return F;
  }
  const curv = (s0) => K[clamp(Math.round(s0 / DS), 0, N - 1)];
  const slope = (s0) => (P[clamp(Math.floor(s0 / DS) + 1, 0, N - 1)].y - P[clamp(Math.floor(s0 / DS), 0, N - 2)].y) / DS;
  const height = (s0) => { const f = clamp(s0 / DS, 0, N - 1.001), i = Math.floor(f); return lerp(P[i].y, P[i + 1].y, f - i); };
  /** 길 위의 한 점 → 세계 위치. out = {pos, up, right, fwd} */
  function place(s0, x, h, out) {
    const f = frame(s0);
    out.fwd.copy(f.t);
    if (shape === 'flat') { out.pos.copy(f.p).addScaledVector(f.r, x); out.up.copy(f.u); out.right.copy(f.r); }
    else if (shape === 'u') {
      const sg = Math.sign(x) || 1, ph = Math.max(0, Math.abs(x) - flat) / rho, sn = Math.sin(ph), cs = Math.cos(ph);
      out.pos.copy(f.p).addScaledVector(f.r, ph > 0 ? sg * (flat + rho * sn) : x).addScaledVector(f.u, rho * (1 - cs));
      out.up.copy(f.u).multiplyScalar(cs).addScaledVector(f.r, -sg * sn);
      out.right.copy(f.r).multiplyScalar(cs).addScaledVector(f.u, sg * sn);
    } else {
      const ph = x / rho, sn = Math.sin(ph), cs = Math.cos(ph);
      out.pos.copy(f.p).addScaledVector(f.u, rho * (1 - cs)).addScaledVector(f.r, rho * sn);
      out.up.copy(f.u).multiplyScalar(cs).addScaledVector(f.r, -sn);
      out.right.copy(f.r).multiplyScalar(cs).addScaledVector(f.u, sn);
    }
    out.pos.addScaledVector(out.up, h);
    return out;
  }
  /** 곡선에서 안쪽이 짧은 정도에 쓰는 가로 거리 */
  const across = (x) => shape === 'flat' ? x : shape === 'tube' ? 0 : Math.sign(x) * (Math.min(flat, Math.abs(x)) + rho * Math.sin(Math.max(0, Math.abs(x) - flat) / rho));
  const edge = shape === 'flat' ? W : shape === 'u' ? flat + rho * 1.4 : Math.PI * rho;
  return { length, N, P, T, R, U, turns, tags, gaps, frame, curv, slope, height, place, across, shape, W: edge, rho, flat };
}
/** 공중의 한 점: 길 폭 밖으로 나가도 길의 기울기를 따라 올라가거나 꺼지지 않음. 높이 오를수록 똑바로 섬 */
const YU = V().set(0, 1, 0);
export function airPoint(t, s, x, h, o) {
  const c = clamp(x, -t.W, t.W), l = (t.place(s, c, 0, o), Math.hypot(o.right.x, o.right.z));
  o.pos.x += o.right.x / l * (x - c); o.pos.z += o.right.z / l * (x - c); o.pos.y += h;
  const k = clamp(h / 9, 0, 1); o.up.lerp(YU, k).normalize(); o.right.y *= 1 - k; o.right.normalize(); return o;
}
export const spot = () => ({ pos: V(), up: V(), right: V(), fwd: V() });

// ---------- 그림 도우미 ----------
export function canvasTex(w, h, draw, repeat) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
/** 길을 따라 까는 띠. xs: 가로 위치들 */
export function ribbon(track, s0, s1, xs, h, mat, vLen = 24) {
  const n = Math.max(1, Math.round((s1 - s0) / DS)), m = xs.length, pos = [], uv = [], nor = [], idx = [], o = spot();
  const x0 = xs[0], x1 = xs[m - 1];
  for (let i = 0; i <= n; i++) {
    const s = lerp(s0, s1, i / n);
    for (let j = 0; j < m; j++) {
      track.place(s, xs[j], h, o);
      pos.push(o.pos.x, o.pos.y, o.pos.z); nor.push(o.up.x, o.up.y, o.up.z); uv.push((xs[j] - x0) / (x1 - x0), s / vLen);
      if (i < n && j < m - 1) { const a = i * m + j, b = a + m; idx.push(a, a + 1, b, b, a + 1, b + 1); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return new THREE.Mesh(g, mat);
}
/** 길 가장자리 세로 벽 */
export function rail(track, x, h0, h1, mat, s0 = 0, s1 = track.length + DS) {
  const n = Math.round((s1 - s0) / DS), pos = [], uv = [], idx = [], o = spot();
  for (let i = 0; i < n; i++) {
    track.place(s0 + i * DS, x, 0, o);
    for (const h of [h0, h1]) pos.push(o.pos.x + o.up.x * h, o.pos.y + o.up.y * h, o.pos.z + o.up.z * h); uv.push(s0 + i * DS, 0, s0 + i * DS, 1);
    if (i < n - 1) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  return new THREE.Mesh(g, mat);
}
export function mergeBoxes(list) { // [w,h,d, x,y,z, color]
  const pos = [], nor = [], col = [], idx = []; const c = new THREE.Color();
  for (const [w, h, d, x, y, z, color, taper = 1] of list) {
    const g = new THREE.BoxGeometry(w, h, d), p = g.attributes.position, b = pos.length / 3; c.set(color);
    for (let i = 0; i < p.count; i++) {
      const k = p.getY(i) > 0 ? taper : 1;
      pos.push(p.getX(i) * k + x, p.getY(i) + y, p.getZ(i) * k + z); nor.push(g.attributes.normal.getX(i), g.attributes.normal.getY(i), g.attributes.normal.getZ(i)); col.push(c.r, c.g, c.b);
    }
    for (const i of g.index.array) idx.push(i + b);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx);
  return g;
}

/** 차체에 비치는 주변 빛 */
export function envMap(renderer) { const g = new THREE.PMREMGenerator(renderer), t = g.fromScene(new RoomEnvironment(), 0.04).texture; g.dispose(); return t; }

// ---------- 풍경 ----------
export const THEMES = {
  city: { top: '#1b2f55', mid: '#e08a62', fog: '#8a6a78', ground: '#2b3040', road: '#2a2e38', line: '#ffcf5a', prop: 'tower', sun: '#ffc79a', light: 1.5, sky: '#8fa2d8' },
  dusk: { top: '#10173a', mid: '#a5503f', fog: '#3d2a44', ground: '#1b2036', road: '#232733', line: '#f2e4cf', prop: 'tower', sun: '#ffb08a', light: 0.9, sky: '#6f7fb8' },
  desert: { top: '#3d86c4', mid: '#f6dcb0', fog: '#e9cfa6', ground: '#d3a268', road: '#51433b', line: '#fff0c8', prop: 'rock', rock: '#b9683f', sun: '#fff0d0', light: 2.4, sky: '#cfe3f5' },
  forest: { top: '#3f8fd6', mid: '#dff0f2', fog: '#c6dfe2', ground: '#6a9a4e', road: '#3c424a', line: '#ffffff', prop: 'tree', sun: '#fff6e0', light: 2.4, sky: '#d8ecff' },
  ice: { top: '#3a6fae', mid: '#e6f2fa', fog: '#d3e5f1', ground: '#eaf3f8', road: '#3a4a5e', line: '#8fe3ff', prop: 'ice', sun: '#ffffff', light: 2.2, sky: '#dcecff' },
  sea: { top: '#1f78c0', mid: '#d2f0f2', fog: '#b4dfe6', ground: '#1d8fae', road: '#414a56', line: '#ffffff', prop: 'isle', sun: '#fff4d8', light: 2.5, sky: '#d4f0ff' },
  lava: { top: '#1c1420', mid: '#a8482c', fog: '#57302c', ground: '#30201f', road: '#2c2a2e', line: '#ff8a3c', prop: 'basalt', rock: '#4a4044', sun: '#ffb48a', light: 1.6, sky: '#a88a92' },
  space: { top: '#0b1030', mid: '#3b4f9a', fog: '#1f2a5c', ground: '#161d44', road: '#2b3357', line: '#7fe9ff', prop: 'tower', sun: '#dfe6ff', light: 1.6, sky: '#8d9be0' },
};
export function roadTexture(th) {
  return canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = th.road; g.fillRect(0, 0, w, h);
    const r = rng(7);
    for (let i = 0; i < 5000; i++) { g.fillStyle = r() < 0.5 ? '#ffffff0b' : '#0000001c'; g.fillRect(r() * w, r() * h, 2, 2 + r() * 5); }
    g.fillStyle = '#ffffff10'; g.fillRect(0, 0, w, h * 0.5); // 가로 띠가 흘러가야 빠르게 느껴짐
    g.fillStyle = th.line;
    g.fillRect(12, 0, 9, h); g.fillRect(w - 21, 0, 9, h);
    g.globalAlpha = 0.75; for (const x of [1 / 3, 2 / 3]) g.fillRect(w * x - 3, h * 0.08, 6, h * 0.42);
  }, true);
}
/** 결승 줄과 결승문 */
export function finishGate(root, track, xs) {
  const W = track.W, o = spot();
  const  fin = track.length - 60;
  const chk = canvasTex(128, 32, (g) => { for (let i = 0; i < 16; i++) for (let j = 0; j < 4; j++) { g.fillStyle = (i + j) % 2 ? '#fff' : '#16181d'; g.fillRect(i * 8, j * 8, 8, 8); } });
  root.add(ribbon(track, fin, fin + 6, xs, 0.04, new THREE.MeshBasicMaterial({ map: chk, side: THREE.DoubleSide }), 1e9));
  if (track.shape !== 'tube') {
    track.place(fin, 0, 0, o);
    const gate = new THREE.Group(), gw = track.across(W) + 2, gh = track.shape === 'u' ? 22 : 11, gm = new THREE.MeshStandardMaterial({ color: '#e9edf1', roughness: 0.5 });
    const beam = new THREE.Mesh(new THREE.BoxGeometry(gw * 2, 3, 1), new THREE.MeshBasicMaterial({ map: canvasTex(1024, 96, (g, w, h) => { g.fillStyle = '#17202b'; g.fillRect(0, 0, w, h); g.fillStyle = '#ffd24a'; g.font = '800 66px Pretendard,"Malgun Gothic",sans-serif'; g.textAlign = 'center'; g.fillText('결승', w / 2, 71); }) }));
    beam.position.y = gh; beam.rotation.y = Math.PI; gate.add(beam);
    for (const sg of [-1, 1]) { const c = new THREE.Mesh(new THREE.BoxGeometry(1.2, gh + 20, 1.2), gm); c.position.set(sg * gw, gh / 2 - 10, 0); gate.add(c); }
    gate.position.copy(o.pos); gate.rotation.y = Math.atan2(o.fwd.x, o.fwd.z); root.add(gate);
  }
}
export function buildWorld(scene, track, themeId, seed, opts = {}) {
  const th = THEMES[themeId], root = new THREE.Group(), rand = rng(seed);
  scene.add(root);
  scene.fog = new THREE.Fog(th.fog, 180, 1150);
  const sky = new THREE.Mesh(new THREE.SphereGeometry(3000, 24, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { a: { value: new THREE.Color(th.top) }, b: { value: new THREE.Color(th.mid) }, f: { value: new THREE.Color(th.fog) } },
    vertexShader: 'varying vec3 v;void main(){v=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'varying vec3 v;uniform vec3 a,b,f;void main(){float y=v.y;vec3 c=mix(b,a,smoothstep(.02,.55,y));c=mix(f,c,smoothstep(-.02,.09,y));gl_FragColor=vec4(c,1.);\n#include <colorspace_fragment>\n}',
  }));
  sky.frustumCulled = false; sky.renderOrder = -10; root.add(sky);
  root.add(new THREE.HemisphereLight(th.sky, th.ground, 1.5));
  const sun = new THREE.DirectionalLight(th.sun, th.light); sun.position.set(60, 90, -40); root.add(sun);
  const lamp = new THREE.DirectionalLight('#ffffff', 1.5); root.add(lamp, lamp.target); // 카메라 쪽에서 비춰 내 차가 늘 보이게

  let low = Infinity; for (const p of track.P) low = Math.min(low, p.y);
  const groundY = low - 16;
  const gTex = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = th.ground; g.fillRect(0, 0, w, h);
    const r = rng(3); for (let i = 0; i < 160; i++) { g.fillStyle = r() < 0.5 ? '#ffffff12' : '#00000014'; const a = 8 + r() * 36; g.beginPath(); g.ellipse(r() * w, r() * h, a, a * 0.5, r() * 3, 0, 7); g.fill(); }
  }, true);
  gTex.repeat.set(90, 90);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(9000, 9000), new THREE.MeshLambertMaterial({ map: gTex }));
  ground.rotation.x = -Math.PI / 2; root.add(ground);
  const mid = track.P[Math.floor(track.N / 2)]; ground.position.set(mid.x, groundY, mid.z);

  // 길
  const W = track.W, tex = roadTexture(th);
  const roadMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.72, metalness: 0.05, side: THREE.DoubleSide });
  const cols = track.shape === 'flat' ? 6 : track.shape === 'u' ? 28 : 40;
  const xs = Array.from({ length: cols + 1 }, (_, i) => -W + 2 * W * i / cols);
  for (const sec of opts.sections || [{ s0: 0, s1: track.length, kind: 'road' }]) {
    if (sec.kind === 'air') continue;
    const mat = sec.kind === 'water' ? new THREE.MeshStandardMaterial({ color: '#2fb4e6', roughness: 0.18, metalness: 0.1, map: canvasTex(128, 256, (g, w, h) => { g.fillStyle = '#d8f4ff'; g.fillRect(0, 0, w, h); const r = rng(5); g.strokeStyle = '#ffffff'; g.lineWidth = 3; for (let i = 0; i < 46; i++) { const y = r() * h, x = r() * w; g.globalAlpha = 0.3 + r() * 0.6; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 12, y - 5, x + 26, y); g.stroke(); } g.globalAlpha = 0.22; g.fillStyle = '#0a6fa8'; for (let i = 0; i < 40; i++) g.fillRect(r() * w, r() * h, 24, 3); }, true) }) : roadMat;
    root.add(ribbon(track, sec.s0, sec.s1, xs, 0, mat));
  }
  const glow = new THREE.MeshBasicMaterial({ color: th.line, side: THREE.DoubleSide }), side = new THREE.MeshStandardMaterial({ color: th.road, roughness: 0.8, side: THREE.DoubleSide });
  if (track.shape !== 'tube' && !opts.sections) for (const sg of [-1, 1]) { root.add(rail(track, sg * (W + 0.25), -1.4, 0.85, side)); root.add(rail(track, sg * (W + 0.22), 0.85, 1.05, glow)); }
  finishGate(root, track, xs); const o = spot();
  // 받침 기둥과 길옆 풍경 (길에서 떨어진 곳에만)
  const mtx = new THREE.Matrix4(), qt = new THREE.Quaternion(), sc = V(), ps = V(), YUP = V().set(0, 1, 0);
  const inst = (geo, mat, arr, colors) => {
    if (!arr.length) return;
    const m = new THREE.InstancedMesh(geo, mat, arr.length);
    arr.forEach((a, i) => { m.setMatrixAt(i, mtx.compose(ps.set(a.x, a.y, a.z), qt.setFromAxisAngle(YUP, a.r || 0), sc.set(a.sx, a.sy, a.sz ?? a.sx))); if (colors) m.setColorAt(i, a.c); });
    m.frustumCulled = false; root.add(m); return m;
  };
  const posts = [];
  for (let s = 20; s < track.length; s += 48) { const p = track.frame(s).p, hh = p.y - groundY - 0.6; posts.push({ x: p.x, y: groundY + hh / 2, z: p.z, sx: 1, sy: hh }); }
  const unitCyl = new THREE.CylinderGeometry(1, 1.3, 1, 8);
  inst(unitCyl, new THREE.MeshLambertMaterial({ color: new THREE.Color(th.road).lerp(new THREE.Color('#ffffff'), 0.25) }), posts);
  const clear = (x, z, r) => { for (let i = 0; i < track.N; i += 6) { const p = track.P[i]; if ((p.x - x) ** 2 + (p.z - z) ** 2 < (r + track.across(W) * (track.shape === 'tube' ? 0 : 1) + 16) ** 2) return false; } return !opts.avoid?.some((a) => (a.x - x) ** 2 + (a.z - z) ** 2 < (a.r + r) ** 2); };
  const spots = [];
  for (let i = 0; i < 1500 && spots.length < 620; i++) {
    const f = track.frame(rand() * track.length), far = 24 + rand() ** 1.7 * 330, sg = rand() < 0.5 ? -1 : 1, size = 0.6 + rand() * 0.9 + far / 260;
    const x = f.p.x + f.r.x * sg * far, z = f.p.z + f.r.z * sg * far;
    if (clear(x, z, 9 * size)) spots.push({ x, z, size, r: rand() * 6.3, k: rand() });
  }
  const C = (hex, v) => new THREE.Color(hex).multiplyScalar(0.75 + v * 0.5);
  if (th.prop === 'tower') {
    const win = canvasTex(128, 256, (g, w, h) => { g.fillStyle = '#3c4560'; g.fillRect(0, 0, w, h); const r = rng(11); for (let y = 6; y < h; y += 14) for (let x = 6; x < w; x += 15) { g.fillStyle = r() < 0.5 ? '#ffd9a0' : '#56617f'; g.fillRect(x, y, 9, 7); } });
    inst(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial({ map: win, emissiveMap: win, emissive: '#ffffff', emissiveIntensity: 0.55 }), spots.map((p) => { const hh = (26 + p.k * 70) * p.size; return { x: p.x, z: p.z, y: groundY + hh / 2, sx: 13 * p.size, sy: hh, r: p.r, c: C('#ffffff', p.k) }; }), true);
  } else if (th.prop === 'tree') {
    inst(new THREE.CylinderGeometry(0.5, 0.8, 1, 6), new THREE.MeshLambertMaterial({ color: '#6b4a33' }), spots.map((p) => ({ x: p.x, z: p.z, y: groundY + 3, sx: p.size, sy: 6 })));
    for (const [y, r, hh] of [[9, 6, 10], [15, 4.6, 9], [21, 3, 8]]) inst(new THREE.ConeGeometry(1, 1, 7), new THREE.MeshLambertMaterial({ color: '#ffffff' }), spots.map((p) => ({ x: p.x, z: p.z, y: groundY + y * p.size, sx: r * p.size, sy: hh * p.size, r: p.r, c: C('#3f7f45', p.k) })), true);
  } else if (th.prop === 'ice') {
    inst(new THREE.ConeGeometry(1, 1, 5), new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.25, flatShading: true }), spots.map((p) => ({ x: p.x, z: p.z, y: groundY + 13 * p.size, sx: (5 + p.k * 7) * p.size, sy: (26 + p.k * 30) * p.size, r: p.r, c: C('#a9d8f2', p.k) })), true);
  } else if (th.prop === 'isle') {
    const isl = spots.filter((p, i) => i % 3 === 0);
    inst(new THREE.SphereGeometry(1, 10, 6), new THREE.MeshLambertMaterial({ color: '#ecd9a4' }), isl.map((p) => ({ x: p.x, z: p.z, y: groundY, sx: 15 * p.size, sy: 2.4 * p.size })));
    inst(new THREE.DodecahedronGeometry(1, 0), new THREE.MeshLambertMaterial({ color: '#ffffff', flatShading: true }), isl.map((p) => ({ x: p.x, z: p.z, y: groundY + 5 * p.size, sx: 7 * p.size, sy: (8 + p.k * 14) * p.size, r: p.r, c: C('#7f9b73', p.k) })), true);
  } else {
    const geo = th.prop === 'basalt' ? new THREE.CylinderGeometry(0.85, 1, 1, 6) : new THREE.DodecahedronGeometry(1, 0);
    inst(geo, new THREE.MeshLambertMaterial({ color: '#ffffff', flatShading: true }), spots.map((p) => { const hh = (18 + p.k * 44) * p.size; return { x: p.x, z: p.z, y: groundY + hh * (th.prop === 'basalt' ? 0.5 : 0.35), sx: (6 + p.k * 7) * p.size, sy: hh * (th.prop === 'basalt' ? 1 : 0.7), r: p.r, c: C(th.rock, p.k) }; }), true);
    if (th.prop === 'basalt') inst(new THREE.CircleGeometry(1, 20).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ff6a24' }), spots.filter((p, i) => i % 2).map((p) => ({ x: p.x + 20, z: p.z + 12, y: groundY + 0.3, sx: 18 * p.size, sy: 1, sz: 10 * p.size })));
  }
  return { root, sky, lamp, th, groundY };
}

// ---------- 다른 차들 (한 번에 그림) ----------
const CAR_BOXES = [[1.9, 0.5, 4.4, 0, 0.55, 0, '#ffffff'], [1.55, 0.55, 2.2, 0, 1.02, -0.25, '#28323e', 0.8], [1.3, 0.06, 1.5, 0, 1.31, -0.25, '#ffffff'], [1.7, 0.14, 0.08, 0, 0.66, -2.22, '#ff4a3a'], [1.6, 0.12, 0.08, 0, 0.62, 2.22, '#fff6d8'],
  ...[-0.88, 0.88].flatMap((x) => [-1.35, 1.35].map((z) => [0.3, 0.66, 0.66, x, 0.33, z, '#15181d']))];
const TRUCK_BOXES = [[2.5, 2.5, 5.6, 0, 1.95, -0.7, '#ffffff'], [2.3, 1.9, 1.5, 0, 1.5, 3, '#c9d0d6', 0.92], [2.0, 0.6, 0.06, 0, 2.0, 3.72, '#28323e'], [2.3, 0.3, 0.08, 0, 0.9, -3.52, '#ffd24a'],
  ...[-1.05, 1.05].flatMap((x) => [-2.4, -1.3, 2.8].map((z) => [0.4, 0.95, 0.95, x, 0.48, z, '#15181d']))];
export class Fleet {
  constructor(scene, track, cars) {
    this.track = track; this.cars = cars; this.o = spot();
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.15 });
    this.mesh = { car: new THREE.InstancedMesh(mergeBoxes(CAR_BOXES), mat, 90), truck: new THREE.InstancedMesh(mergeBoxes(TRUCK_BOXES), mat, 50) };
    for (const k in this.mesh) { const m = this.mesh[k]; m.frustumCulled = false; m.setColorAt(0, new THREE.Color('#fff')); scene.add(m); }
    for (const c of cars) { c.col = new THREE.Color(c.color); c.q = new THREE.Quaternion(); c.pos = V(); }
  }
  launch(c, vel, up) { c.fly = { v: vel.clone(), w: V().set(Math.random() * 8 - 4, Math.random() * 6 - 3, Math.random() * 8 - 4), t: 0 }; c.fly.v.addScaledVector(up, 14 + Math.random() * 8); }
  update(dt, s) {
    const n = { car: 0, truck: 0 }, M = new THREE.Matrix4(), X = V(), one = V().set(1, 1, 1), dq = new THREE.Quaternion(), e = new THREE.Euler();
    for (const c of this.cars) {
      if (c.fly) {
        c.fly.t += dt; if (c.fly.t > 2.5) continue;
        c.fly.v.y -= 26 * dt; c.pos.addScaledVector(c.fly.v, dt); c.q.multiply(dq.setFromEuler(e.set(c.fly.w.x * dt, c.fly.w.y * dt, c.fly.w.z * dt)));
      } else {
        c.s += c.v * dt;
        if (c.s < s - 30 || c.s > s + 750 || c.s > this.track.length) continue;
        const o = this.track.place(c.s, c.x, 0, this.o); c.pos.copy(o.pos);
        c.q.setFromRotationMatrix(M.makeBasis(X.crossVectors(o.up, o.fwd).normalize(), o.up, o.fwd));
      }
      const m = this.mesh[c.type || 'car'], i = n[c.type || 'car']++;
      if (i >= m.instanceMatrix.count) continue;
      m.setMatrixAt(i, M.compose(c.pos, c.q, one)); m.setColorAt(i, c.col);
    }
    for (const k in n) { const m = this.mesh[k]; m.count = Math.min(n[k], m.instanceMatrix.count); m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; }
  }
}

// ---------- 튀는 불꽃 ----------
export class Sparks {
  constructor(scene, n = 260) {
    this.n = n; this.i = 0; this.p = Array.from({ length: n }, () => ({ x: V(), v: V(), t: 0 }));
    this.g = new THREE.BufferGeometry(); this.pos = new Float32Array(n * 6); this.col = new Float32Array(n * 6);
    this.g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); this.g.setAttribute('color', new THREE.BufferAttribute(this.col, 3));
    this.m = new THREE.LineSegments(this.g, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); this.m.frustumCulled = false; scene.add(this.m);
  }
  emit(at, vel, color, count, spread = 9) { const c = new THREE.Color(color).multiplyScalar(0.6); for (let k = 0; k < count; k++) { const q = this.p[this.i = (this.i + 1) % this.n]; q.x.copy(at); q.v.copy(vel).add(V().set(Math.random() - 0.5, Math.random() * 0.9, Math.random() - 0.5).multiplyScalar(spread * 2)); q.t = 0.3 + Math.random() * 0.35; q.c = c; } }
  update(dt) {
    this.p.forEach((q, i) => {
      const o = i * 6; if (q.t <= 0) { this.col.fill(0, o, o + 6); return; }
      q.t -= dt; q.v.y -= 20 * dt; q.x.addScaledVector(q.v, dt); q.x.toArray(this.pos, o);
      for (let j = 0; j < 3; j++) this.pos[o + 3 + j] = this.pos[o + j] - q.v.getComponent(j) * 0.01;
      for (let j = 0; j < 2; j++) { const k = j ? 0 : Math.min(1, q.t * 4); this.col[o + j * 3] = q.c.r * k; this.col[o + 1 + j * 3] = q.c.g * k; this.col[o + 2 + j * 3] = q.c.b * k; }
    });
    this.g.attributes.position.needsUpdate = this.g.attributes.color.needsUpdate = true;
  }
}

// ---------- 차 한 대의 몸: 주행 상태를 세계 위치로 ----------
export class Body {
  constructor(scene, track, model) {
    this.track = track; this.model = model; scene.add(model.root);
    const v = this.view = { pos: V(), up: V().set(0, 1, 0), fwd: V().set(0, 0, 1), vel: V(), forwardSpeed: 0, grounded: true, flying: false, mode: 'normal', form: null, steerVisual: 0, latG: 0, lonG: 0, thr: 1, brk: 0, load: 0, yawRate: 0, surface: 'road', drs: 0, boostTime: 0, cfg: {}, rush: { active: false, k: 0 } };
    this.o = spot(); this.prev = null; this.F = V(); this.Up = V().set(0, 1, 0); this.fov = 70; this.first = true;
    this.blob = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 6.2), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, map: canvasTex(64, 128, (g) => { g.scale(1, 2); const r = g.createRadialGradient(32, 32, 6, 32, 32, 31); r.addColorStop(0, 'rgba(0,0,0,.6)'); r.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); }) }));
    scene.add(this.blob); this._m = new THREE.Matrix4(); this._x = V(); this._s = spot();
    v.cfg = { feel: {} };
  }
  /** st: 주행 상태, pulse: 0~1 방금 빨라진 느낌 */
  pose(st, dt, time, pulse) {
    const t = this.track, v = this.view, o = this.o, th = st.th + (st.turn = lerp(st.turn || 0, 0, ease(8, dt))); // turn: 벽에 부딪혀 확 바뀐 방향을 눈에는 이어지게
    if (st.over) { t.place(st.s, st.x, 0, o); st.over(o); } else if (st.air) airPoint(t, st.s, st.x, st.h, o); else { const k = Math.abs(Math.sin(th + st.nose)), m = t.W - Math.max(1.2, 1.15 * Math.sqrt(1 - k * k) + 2.7 * k), free = t.links?.some((l) => l.side * st.x > 0 && st.s > l.a && st.s < l.b); t.place(st.s, free ? st.x : clamp(st.x, -m, m), st.h, o); } // 꺾인 차의 앞코가 벽 속으로 들어가 보이지 않게 (보이는 자리만)
    v.pos.copy(o.pos); v.up.copy(o.up);
    const dir = this._x.copy(o.fwd).multiplyScalar(Math.cos(st.th)).addScaledVector(o.right, Math.sin(st.th));
    v.vel.copy(dir).multiplyScalar(st.v * (st.pace || 1)).addScaledVector(o.up, st.vh || 0);
    const na = th + st.nose;
    v.fwd.copy(o.fwd).multiplyScalar(Math.cos(na)).addScaledVector(o.right, Math.sin(na));
    if (st.pitch) { v.fwd.addScaledVector(o.up, st.pitch).normalize(); v.up.addScaledVector(v.fwd, -v.up.dot(v.fwd)).normalize(); }
    if (st.roll) v.up.applyAxisAngle(v.fwd, st.roll);
    v.forwardSpeed = st.v; v.grounded = st.h < 0.3 && !st.over; v.mode = st.form || 'accel'; v.flying = v.mode === 'fly'; v.surface = v.mode === 'boat' ? 'water' : 'road';
    v.steerVisual = st.steer; v.latG = st.latG || 0; v.yawRate = st.latG ? st.latG / 40 : 0; v.rush.k = pulse; v.rush.active = pulse > 0.25;
    v.renderSnap = true;
    this.model.sync(v, this.first ? 1 : dt, time);
    // 그림자
    const b = this.blob, q = t.place(st.s, st.x, 0.05, this._s); b.visible = !st.noShadow && !st.over; b.position.copy(q.pos);
    b.quaternion.setFromRotationMatrix(this._m.makeBasis(q.right, v.fwd, q.up)); b.material.opacity = clamp(1 - st.h / 16, 0.15, 1);
  }
}

// ---------- 내 차 + 카메라 ----------
export class Player extends Body {
  constructor(scene, track, look, speedCfg, camCfg) { super(scene, track, look.create ? look.create() : createCarModel(look)); this.cam = camCfg; this.fx = this.hear(() => createSpeedFx(scene, speedCfg)); }
  /** speedFx가 창에 거는 듣기를 기억했다가 끝낼 때 지움 (안 지우면 다시 시작할 때마다 맵이 메모리에 남음) */
  hear(make) { const old = EventTarget.prototype.addEventListener, off = this.off = []; EventTarget.prototype.addEventListener = function (...a) { off.push(() => (this || window).removeEventListener(...a)); return old.apply(this || window, a); }; try { return make(); } finally { EventTarget.prototype.addEventListener = old; } }
  update(st, dt, time, camera, pulse) {
    const v = this.view, o = this.o; this.pose(st, dt, time, pulse);
    // 카메라: 가는 방향과 길 방향의 사이
    const seen = (st.th + st.turn) * 0.75 + (st.look || 0), want = o.fwd.clone().multiplyScalar(Math.cos(seen)).addScaledVector(o.right, Math.sin(seen)).normalize();
    if (this.first) { this.F.copy(want); this.Up.copy(o.up); } else { this.F.lerp(want, ease(9 - 5.5 * (st.soft || 0), dt)).normalize(); this.Up.lerp(o.up, ease(st.camUp || 6, dt)).normalize(); }
    const fast = clamp((st.v - 45) / 75, 0, 1), dist = 7.4 - 1.0 * fast + 1.2 * pulse + (st.calm ? 0.7 : 0) + (this.far = lerp(this.far || 0, st.camFar || 0, ease(3, dt))), hi = 2.75 + (st.calm ? 0.4 : 0) - 0.55 * fast + 0.16 * this.far;
    camera.position.copy(v.pos).addScaledVector(this.F, -dist).addScaledVector(this.Up, hi);
    camera.up.copy(this.Up);
    camera.lookAt(this._x.copy(v.pos).addScaledVector(this.F, 16).addScaledVector(this.Up, 1.1));
    this.fov = lerp(this.fov, 70 + 24 * fast + 9 * pulse, ease(6, dt)); camera.fov = this.fov; camera.updateProjectionMatrix(); camera.updateMatrixWorld();
    this.fx.update(v, camera, Math.max(dt, 1e-4)); this.first = false;
  }
  dispose() { for (const f of this.off) f(); this.fx.hide(); this.fx.overlay.remove(); this.fx.setMuted(true); this.model.dispose?.(); }
}

// ---------- 소리 (모두 작게 합성) ----------
export const sound = {
  ctx: null, on: true, vol: 1,
  start() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const A = window.AudioContext || window.webkitAudioContext; if (!A) return;
    const c = this.ctx = new A(); this.out = c.createGain(); this.out.gain.value = this.on ? 0.5 * this.vol : 0; this.out.connect(c.destination);
    this.eng = c.createGain(); this.eng.gain.value = 0; const lp = this.lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 500; lp.connect(this.eng); this.eng.connect(this.out);
    this.osc = [1, 1.5, 2.01].map((k, i) => { const o = c.createOscillator(); o.type = i ? 'triangle' : 'sawtooth'; const g = c.createGain(); g.gain.value = [0.5, 0.35, 0.2][i]; o.connect(g); g.connect(lp); o.start(); o.k = k; return o; });
  },
  engine(v, run) { if (!this.ctx) return; const t = this.ctx.currentTime; for (const o of this.osc) o.frequency.setTargetAtTime((48 + v * 1.15) * o.k, t, 0.06); this.lp.frequency.setTargetAtTime(350 + v * 9, t, 0.1); this.eng.gain.setTargetAtTime(run ? 0.1 : 0, t, 0.1); },
  tone(f, f2, len, vol = 0.12, type = 'sine') { if (!this.ctx) return; const c = this.ctx, t = c.currentTime, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f2, t + len); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.001, t + len); o.connect(g); g.connect(this.out); o.start(); o.stop(t + len + 0.02); },
  /** 에너지가 차는 소리: 찰수록 높아지는 낮은 웅웅거림 */
  charge(e, load) { if (!this.ctx) return; if (!this.ch) { const c = this.ctx, g = this.chG = c.createGain(); g.gain.value = 0; g.connect(this.out); this.ch = [1, 1.498, 2.005].map((k) => { const o = c.createOscillator(); o.type = 'sine'; o.k = k; o.connect(g); o.start(); return o; }); } const t = this.ctx.currentTime; for (const o of this.ch) o.frequency.setTargetAtTime((110 + 250 * e) * o.k, t, 0.05); this.chG.gain.setTargetAtTime(load > 0.02 ? 0.03 + 0.035 * e : e * 0.012, t, 0.08); },
  burst(e) { if (!this.ctx) return; const c = this.ctx, t = c.currentTime, L = 0.5 + e * 0.9, b = c.createBuffer(1, c.sampleRate * L, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = b; f.type = 'bandpass'; f.Q.value = 0.9; f.frequency.setValueAtTime(300, t); f.frequency.exponentialRampToValueAtTime(2600, t + 0.16); f.frequency.exponentialRampToValueAtTime(500, t + L); g.gain.setValueAtTime(0.001, t); g.gain.exponentialRampToValueAtTime(0.16 + 0.16 * e, t + 0.05); g.gain.exponentialRampToValueAtTime(0.001, t + L); s.connect(f); f.connect(g); g.connect(this.out); s.start(); this.tone(70 + 50 * e, 38, 0.4, 0.3); this.tone(300, 1100 + 500 * e, 0.3, 0.08); },
  /** 에너지 알갱이가 차에 닿는 소리: 많이 모일수록 높게, 너무 잦지 않게 */
  sip(e) { const t = this.ctx?.currentTime; if (!t || t < (this.sipT || 0)) return; this.sipT = t + 0.07; const f = 420 + 700 * e + Math.random() * 60; this.tone(f, f * 1.35, 0.09, 0.022); },
  leap() { this.tone(170, 620, 0.26, 0.12, 'triangle'); this.tone(90, 50, 0.22, 0.2); },
  good(n = 0) { const f = 440 * 2 ** (Math.min(n, 9) * 2 / 12); this.tone(f, f * 1.5, 0.22, 0.13, 'triangle'); },
  bad() { this.tone(150, 55, 0.28, 0.25, 'triangle'); },
  /** 타이어가 미끄러지는 소리: 각도가 클수록 크고 높게 */
  skid(k, v = 60) { const c = this.ctx; if (!c) return; if (!this.sk) { if (k < 0.02) return; const L = c.sampleRate * 2, b = c.createBuffer(1, L, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < L; i++) d[i] = Math.random() * 2 - 1; const s = c.createBufferSource(); s.buffer = b; s.loop = true; const g = c.createGain(); g.gain.value = 0; this.sk = [[950, 7, 1], [1900, 9, 0.35], [420, 1.2, 0.5]].map(([f, Q, a]) => { const q = c.createBiquadFilter(), h = c.createGain(); q.type = 'bandpass'; q.frequency.value = f; q.Q.value = Q; h.gain.value = a; s.connect(q); q.connect(h); h.connect(g); q.base = f; return q; }); g.connect(this.out); s.start(); this.skG = g; } const t = c.currentTime; this.skG.gain.setTargetAtTime(0.16 * k, t, 0.04); for (const q of this.sk) q.frequency.setTargetAtTime(q.base * (0.82 + 0.2 * k + 0.1 * Math.min(1, v / 90)), t, 0.05); },
  tick() { this.tone(300, 520, 0.09, 0.09); },
  mute(m) { this.on = !m; if (this.ctx) this.out.gain.setTargetAtTime(m ? 0 : 0.5 * this.vol, this.ctx.currentTime, 0.03); },
};
