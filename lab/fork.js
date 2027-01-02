// 갈림길: 달리던 길이 넓어지다가 분리대를 사이에 두고 둘로 나뉘고, 다시 옆으로 나란히 붙어 합쳐짐
// 갈라지고 합쳐지는 자리(ZONE m)에서는 두 길이 같은 높이로 겹쳐 있음 → 한 길의 옆끝을 넘어가면 겹친 다른 길로 그대로 이어 탐
import * as THREE from 'three';
import { trackThrough, pathThrough, clamp, lerp } from './core.js';

const R = 260, TURN = 0.36, LEN = R * Math.sin(TURN), OUT = R * (1 - Math.cos(TURN)), EDGE = 1.2, GAP = 26, DROP = 3, D = new THREE.Vector3(), Q = { s: 0, x: 0 }; // GAP·DROP: 징검다리 사이 거리와 내려앉는 높이
export const ZONE = Math.round(LEN);
/** 길 t에서 세계 위치 p의 자리 {s, x}. s0 = 짐작한 거리 */
export function near(t, p, s0) { let s = clamp(s0, 0, t.length), f; for (let i = 0; i < 5; i++) { f = t.frame(s); s = clamp(s + D.subVectors(p, f.p).dot(f.t), 0, t.length); } f = t.frame(s); Q.s = s; Q.x = D.subVectors(p, f.p).dot(f.r); return Q; }

/** 큰길과 샛길을 이어 붙임.
 *  fork: [갈라지기 시작하는 거리, 쪽(+1 오른쪽)], join: [합쳐지는 길, 다 합쳐지는 거리, 쪽]. 둘 다 곧은 길에 둘 것.
 *  도약대로 타는 길은 fork 대신 ramp나 enter, join이 없는 길은 끝에서 아래 길로 내려앉음.
 *  via = [길 이름, 거리, 옆, 그 길에서의 높이, 더 앞으로, 꺾인 각도, 여기까지 오는 반지름, 높이 변화를 끝내는 지점(0~1)] */
export function weave(main, ROUTES) {
  const roads = [main], by = { main }; Object.assign(main, { id: 'main', map: (s) => s, ramps: [], links: [], forks: [] });
  const pose = ([id, s, x, dy, ahead = 0, deg = 0, R = 50, up = 1]) => { const t = by[id], f = t.frame(s), l = Math.hypot(f.t.x, f.t.z), tx = f.t.x / l, tz = f.t.z / l; return { p: new THREE.Vector3(f.p.x - tz * x + tx * ahead, t.height(s) + dy, f.p.z + tx * x + tz * ahead), a: Math.atan2(tx, tz) - deg * Math.PI / 180, R, up }; };
  for (const r of ROUTES) {
    const A = by[r.from], F = r.fork, J = r.join && [by[r.join[0]], r.join[1], r.join[2]], deg = TURN * 180 / Math.PI, poses = (r.via || []).map(pose);
    if (r.ramp) A.ramps.push({ ...r.ramp, route: r });
    if (F) poses.unshift(pose([r.from, F[0], F[1] * (A.W - r.W), 0]), { ...pose([r.from, F[0] + LEN, F[1] * (A.W - r.W + OUT), 0, 0, F[1] * deg, R * 0.97]) });
    if (J) poses.push(pose([r.join[0], J[1] - LEN, J[2] * (J[0].W - r.W + OUT), 0, 0, -J[2] * deg, r.R || 50]), pose([r.join[0], J[1], J[2] * (J[0].W - r.W), 0, 0, 0, R * 0.97]));
    const pts = pathThrough(poses), n = pts.length - 1, level = (road, s0, i0, dir) => { for (let i = i0, s = s0; i >= 0 && i <= n; i += dir) { const d = Math.abs(i - i0) * 2; if (d > ZONE + 40) break; const q = near(road, pts[i], s + dir * 2); s = q.s; const k = clamp((ZONE + 40 - d) / 32, 0, 1); pts[i].y = lerp(pts[i].y, road.height(q.s), k * k * (3 - 2 * k)); } };
    if (F) level(A, F[0], 0, 1); if (J) level(J[0], J[1], n, -1);
    const e = r.via?.at(-1), to = J ? J[0] : by[e[0]], s0 = A.map(F ? F[0] : r.enter ?? r.ramp.s + r.ramp.len), s1 = to.map(J ? J[1] : e[1]), cuts = r.cut || [], g = GAP / 4; r.to = to.id;
    [0, ...cuts].forEach((c, i) => {
      const last = i === cuts.length, a = i ? Math.round(c * n + g) : 0, b = last ? n : Math.round(cuts[i] * n - g), t = trackThrough(pts.slice(a, b + 1).map((p, j) => p.clone().setY(p.y + (last ? 0 : DROP * j / (b - a)))), { W: r.W, bankK: r.bankK ?? 7, flat0: F && !i ? ZONE + 8 : 0, flat1: J && last ? ZONE + 8 : 0 });
      Object.assign(t, { id: r.id + (i || ''), route: r, name: r.name, last, ramps: [], links: [], forks: [], map: (s) => s0 + (s1 - s0) * (a + (b - a) * s / t.length) / n }); t.span = [t.map(0), t.map(t.length)];
      if (F && !i) { t.turns = t.turns.filter((q) => q.s1 > ZONE + 30); for (const q of t.turns) q.s0 = Math.max(q.s0, ZONE); tie(A, t, F[0], F[1], 1); A.forks.push({ s: F[0], x: F[1] * (A.W - r.W), side: F[1], route: r, road: t }); }
      if (J && last) { t.turns = t.turns.filter((q) => q.s0 < t.length - ZONE - 30); for (const q of t.turns) q.s1 = Math.min(q.s1, t.length - ZONE); tie(J[0], t, J[1], J[2], -1); t.join = J[0]; }
      roads.push(t); by[t.id] = t;
    });
  }
  return main.net = { main, roads, by };
}
/** 큰길 p와 샛길 t의 겹치는 자리를 적어 둠. dir 1 = 갈라짐(t의 앞), -1 = 합쳐짐(t의 끝) */
function tie(p, t, at, side, dir) {
  const off = []; let gore = 0, s = at; // off[i] = 샛길 끝에서 2i m 자리가 큰길의 어디인지: s 거리, x 가운데에서 떨어진 정도
  for (let d = 0; d <= ZONE + 50; d += 2) { const q = near(p, t.frame(dir > 0 ? d : t.length - d).p, s + dir * 2); s = q.s; off.push({ s: q.s, x: Math.abs(q.x) }); if (!gore && Math.abs(q.x) > p.W + t.W + 0.6) gore = d; }
  gore ||= ZONE; const g = off[gore / 2], L = { to: t, side, dir, off, gore, a: dir > 0 ? at : g.s, b: dir > 0 ? g.s : at }; p.links.push(L);
  t.links.push({ to: p, side: -side, dir, off, gore, a: dir > 0 ? 0 : t.length - gore, b: dir > 0 ? gore : t.length, end: dir < 0, back: L });
}
const guess = (l, s) => l.back ? l.off[clamp(Math.round((l.dir > 0 ? s : l.b - s) / 2), 0, l.off.length - 1)].s : l.dir > 0 ? s - l.a : l.to.length - (l.b - s);
/** 이 자리 이쪽 옆이 다른 길로 트여 있으면 그 이음 */
export const open = (t, s, sg) => t.links?.find((l) => l.side === sg && s > l.a && s < l.b);
/** 겹쳐 있는 길로 이어 태움 (세계 위치와 방향은 그대로). end = 샛길 끝까지 다 온 때 */
export function cross(G, sg, end) {
  const t = G.track, s = G.st, l = end ? t.links.find((l) => l.end) : open(t, s.s, sg); if (!l) return false;
  const f = t.frame(s.s), p = f.p.clone().addScaledVector(f.r, s.x), v = f.t.clone().multiplyScalar(Math.cos(s.th)).addScaledVector(f.r, Math.sin(s.th)), q = near(l.to, p, guess(l, s.s)); if (!end && Math.abs(q.x) > l.to.W - EDGE) return false;
  const e = l.to.frame(q.s); s.s = q.s; s.x = clamp(q.x, EDGE - l.to.W, l.to.W - EDGE); s.th = Math.atan2(v.dot(e.r), v.dot(e.t)); G.track = G.player.track = l.to; G.ramp = null;
  if (!l.back && l.dir > 0 && G.took && !G.took.includes(l.to.route.id)) { G.took.push(l.to.route.id); G.say(l.to.name, ''); } return true;
}
/** 분리대 바로 앞에서 어느 길에 더 가까운지 보고 정함: 옆끝에 닿지 않았어도 샛길 쪽으로 와 있으면 샛길로 */
export function settle(G, s0) { const t = G.track, s = G.st; for (const l of t.links || []) if (l.dir > 0 && s0 < l.b - 10 && s.s >= l.b - 10 && s.x * l.side > 2) { const f = t.frame(s.s), q = near(l.to, f.p.clone().addScaledVector(f.r, s.x), guess(l, s.s)); if (Math.abs(q.x) < Math.abs(s.x)) return cross(G, l.side); } }
/** 샛길 면이 보이는 가로 범위: 큰길과 겹치는 만큼은 그리지 않음 */
export function shown(t, s) { let a = -t.W, b = t.W; for (const l of t.links || []) if (l.back && s >= l.a && s <= l.b) { const i = clamp((l.dir > 0 ? s : t.length - s) / 2, 0, l.off.length - 1), j = Math.floor(i), x = lerp(l.off[j].x, l.off[Math.min(j + 1, l.off.length - 1)].x, i - j), k = clamp(x - l.to.W, -t.W, t.W); if (l.side < 0) a = Math.max(a, -k); else b = Math.min(b, k); } return [a, b]; }
/** 옆벽을 세울 구간들. 갈라지고 합쳐지는 자리의 트인 쪽은 비움 */
export function walls(t, sg, s0 = 0, s1 = t.length) { const out = []; let a = s0; for (const l of (t.links || []).filter((l) => l.side === sg).sort((x, y) => x.a - y.a)) { const la = l.back ? l.a : l.a + 2, lb = l.b; if (lb <= s0 || la >= s1) continue; if (la - a > 1) out.push([a, la]); a = Math.max(a, lb); } if (s1 - a > 1) out.push([a, s1]); return out; }
/** 샛길의 길 면 (겹친 만큼 잘라 냄) */
export function skin(t, s0 = 0, s1 = t.length, cols = 2, vLen = 24, h = 0) {
  const n = Math.max(1, Math.round((s1 - s0) / 2)), pos = [], uv = [], nor = [], idx = [], o = { pos: new THREE.Vector3(), up: new THREE.Vector3(), right: new THREE.Vector3(), fwd: new THREE.Vector3() };
  for (let i = 0; i <= n; i++) { const s = lerp(s0, s1, i / n), [a, b] = shown(t, s); for (let j = 0; j <= cols; j++) { const x = lerp(a, b, j / cols); t.place(s, x, h, o); pos.push(o.pos.x, o.pos.y, o.pos.z); nor.push(o.up.x, o.up.y, o.up.z); uv.push((x + t.W) / 2 / t.W, s / vLen); if (i && j) { const q = i * (cols + 1) + j, p = q - cols - 1; idx.push(p - 1, p, q - 1, q - 1, p, q); } } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return g;
}
/** 겹친 자리에서 큰길 가장자리 선을 지우고 끊긴 선으로 바꿀 칸들 [s0, s1, x0, x1, 선인지] */
export function dashes(t) { const out = []; for (const l of t.links || []) if (!l.back) { const x = [l.side * (t.W - 2.4), l.side * (t.W + 0.05)]; for (let s = l.a + 2; s < l.b - 2; s += 12) out.push([s, Math.min(l.b, s + 12), ...x, false]); for (let s = l.a + 8; s < l.b - 14; s += 12) out.push([s, s + 5, l.side * (t.W - 0.9), l.side * (t.W - 0.55), true]); } return out; }
/** 바닥 유도선: 갈림길 앞에서 샛길 안쪽까지 이어지는 색 화살표 자리 [길, 거리, 옆] */
export const marks = (f, t) => [...[84, 62, 40, 18].map((d) => [t, f.s - d, f.x + f.side * 1.6]), ...[6, 28, 50, 72, 94].map((d) => [f.road, d, 0])].filter((m) => m[1] > 4);
/** 다른 길과 겹친 자리인지 (받침·등은 한 길에만 세움) */
export const shared = (t, s, m = 0) => t !== undefined && (t.links || []).some((l) => l.back && s > l.a - m && s < l.b + m);
/** 분리대 코: 두 길 사이가 벌어지기 시작하는 곳. {p, a 방향, y} */
export function noses(t) { return (t.links || []).filter((l) => !l.back).map((l) => { const s = l.dir > 0 ? l.b : l.a, x = l.side * (t.W + 0.35), f = t.frame(s), p = f.p.clone().addScaledVector(f.r, x); return { l, s, x, p, a: Math.atan2(f.t.x, f.t.z) }; }); }
/** 갈림길 표지판을 세울 자리. ok(거리) = 그 자리가 비었는지 */
export const signAt = (f, ok) => [118, 104, 132, 90, 146, 78, 160, 66, 52, 40, 30].map((d) => f.s - d).find((s) => s > 12 && ok(s)) ?? null;

/** 자동 운전: 갈림길이 앞에 있으면 {x 갈 자리, a 그 자리의 방향, mine 탈 길인지} */
export function guide(G) {
  const t = G.track, s = G.st; if (!t.forks) return null; const f = t.forks.find((f) => s.s > f.s - 190 && s.s < f.s + ZONE + 10); if (!f) return null;
  const mine = G.plan?.includes(f.route.id); if (!mine) return s.s > f.s - 90 ? { x: -f.side * 3, a: 0 } : null;
  const d = s.s + s.v * 0.15 - f.s; if (d <= 0) return { x: f.x, a: 0, mine }; const l = t.links.find((l) => l.to === f.road && l.dir > 0), i = clamp(Math.round(d / 2), 0, l.off.length - 1); return { x: f.side * l.off[i].x, a: f.side * Math.min(TURN, d / R), mine };
}
/** 달리기 규칙에 갈림길을 얹음: 샛길 끝에서 이어 타기, 자동 운전이 길 고르기 */
export function forked(mode, turnRate) {
  const { hover, auto, build } = mode;
  mode.build = function (G) { build.call(this, G); G.took = []; G.plan = (G.home?.net?.roads || []).filter((r) => r.route).filter((r, i) => i % 2 === 0).map((r) => r.route.id); G.onTrack = null; };
  mode.hover = function (G, dt, c, s0) { const t = G.track; if (!G.air) { settle(G, s0); if (G.track === t && t.join && G.st.s > t.length - 3) cross(G, 0, true); } if (G.track !== G.onTrack) { if (G.onTrack) s0 = G.st.s; G.onTrack = G.track; } return hover.call(this, G, dt, c, s0); };
  mode.auto = function (G) {
    const s = G.st, w = !G.air && guide(G); if (!w || Math.abs(G.track.curv(s.s)) > 0.004) return auto.call(this, G);
    const o = this.choose(G), k = G.track.curv(s.s + s.v * 0.1) * s.v, far = G.track.forks.every((f) => s.s < f.s - 40 || s.s > f.s + 200); return { up: o.up && (!w.mine || s.v < 90), fire: o.fire && far, sub: o.sub && far, steer: clamp((k + (clamp((w.x - s.x) * 0.06, -0.3, 0.3) + w.a - s.th) * 3.5) / turnRate(s.v), -1, 1) };
  };
}
/** 겹친 자리에서 다른 길에 있는 차 b가 a의 길에서는 어디인지 (없으면 null) */
export function beside(a, b) { const l = a.track.links?.find((l) => l.to === b.track && a.st.s > l.a - 12 && a.st.s < l.b + 12); if (!l || b.air || a.air) return null; const t = b.track, f = t.frame(b.st.s), m = t.links.find((k) => k.to === a.track && k.dir === l.dir && b.st.s > k.a - 12 && b.st.s < k.b + 12); return m ? near(a.track, f.p.clone().addScaledVector(f.r, b.st.x), guess(m, b.st.s)) : null; }
