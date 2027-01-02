// 네온 항구: 큰길 하나 + 점프로 갈아타는 샛길들.
// MAIN 조각 = [길이, 꺾는 각도(+오른쪽), 높이 변화, {tag}]. ROUTES의 점 = [큰길 거리, 옆(+오른쪽), 그 자리 큰길에서의 높이]
import * as THREE from 'three';
import { makeTrack, trackThrough, pathThrough } from './core.js';

// 코너는 미끄러지며 도는 크기에 맞춤: 가운데 반지름 약 70 m (Shift를 누르고 끝까지 꺾으면 50, 손을 떼면 95). 코너 하나가 에너지 약 0.5~1
const bend = (deg, dy = 0, tag, R = 70) => [Math.round(Math.abs(deg) * Math.PI / 180 * R / 0.8 / 2) * 2, deg, dy, { f: 0.2, tag }];
export const MAIN = {
  W: 15, bankK: 10, plain: true, y0: 46,
  pieces: [
    [200],
    bend(95),
    [360, 0, 0, { tag: 'j1' }],
    bend(-165, -4), [50], bend(70, -2), [44], bend(-70, -2), [50], bend(165, -2),
    [520, 0, 0, { tag: 'j2' }],
    bend(-115, 4), [120, 0, 0, { tag: 'mid' }], bend(85, 2), [44], bend(-95, 2), [60], bend(175, 2), [90], bend(-85),
    [460, 0, 0, { tag: 'j3' }],
    bend(130, -6), [44], bend(-90, -4), [44], bend(150, -4), [44], bend(-110, -4),
    [480, 0, 0, { tag: 'j4' }],
    bend(-100), [60], bend(95), [44], bend(-95),
    [340, 0, 0, { tag: 'bridge' }],
  ],
};
/** 이름 붙은 곧은 길의 시작에서 d만큼 간 거리 */
const on = (tag, d) => { let s = 0; for (const p of MAIN.pieces) { if (p[3]?.tag === tag) return s + d; s += p[0]; } };
const LOW = { len: 54, rise: 8.4, half: 4.4, cap: 12 }, HIGH = { len: 36, rise: 5.2, half: 4.4, cap: 16 }; // 누구나 닿는 긴 도약대 / 빨라야 닿는 짧은 도약대
/** from: 갈라져 나오는 길. ramp: 그 길의 도약대. need: 에너지를 터뜨려야 닿음.
 *  via = [길 이름, 거리, 옆(+오른쪽), 그 길에서의 높이, 더 앞으로, 꺾인 각도, 반지름, 높이 변화를 끝내는 지점(0~1)]. cut: 징검다리로 끊는 자리(0~1) */
export const ROUTES = [
  { id: 'roof', name: '지붕 길', need: true, W: 10, from: 'main', ramp: { s: on('j1', 88), x: -9, ...HIGH }, via: [['main', on('j1', 184), -11.5, 8], ['main', on('j1', 250), -11.5, 12], ['main', on('j1', 250), -150, 15, 190, 10, 70], ['main', on('j2', 395), 0, 13, 0, 0, 70]] },
  { id: 'canal', name: '운하 길', W: 11, from: 'main', ramp: { s: on('j2', 82), x: 9, ...LOW }, via: [['main', on('j2', 160), 11.5, 6], ['main', on('j2', 508), 11.5, 6, 120], ['main', on('j2', 508), -30, -20, 430, -95, 70], ['main', on('j3', 128), 4, 14, 0, 0, 70]] },
  { id: 'dock', name: '부두 길', W: 11, from: 'main', ramp: { s: on('j1', 82), x: 9, ...LOW }, via: [['main', on('j1', 160), 11.5, 6], ['main', on('j1', 250), 11.5, 7], ['main', on('j1', 250), 110, -18, 230, 35, 70], ['main', on('j1', 250), 130, -26, 520, -50, 70], ['canal', 1260, 0, 6.5, 0, 0, 70, 0.6]] },
  { id: 'sign', name: '전광판 길', need: true, W: 10, from: 'main', ramp: { s: on('j2', 88), x: -9, ...HIGH }, via: [['main', on('j2', 184), -11.5, 8], ['main', on('j2', 500), -11.5, 8, 110], ['main', on('j2', 500), -170, 14, 330, 10, 70], ['main', on('j3', 40), 0, 5.5, 0, 0, 70]] },
  { id: 'lift', name: '송전탑 길', need: true, W: 10, from: 'dock', ramp: { s: 736, x: -4, ...HIGH, half: 3.4 }, via: [['dock', 832, -4, 4], ['dock', 968, -4, 10], ['main', on('mid', 25), 0, 9.5, 0, 0, 70, 0.5]] },
  { id: 'barge', name: '떠 있는 갑판', W: 10, from: 'canal', ramp: { s: 870, x: 4, ...LOW, half: 3.4 }, cut: [0.3, 0.53, 0.77], via: [['canal', 948, 4, 6], ['canal', 1138, 4, 11], ['main', on('j4', 140), 0, 5.5, 0, 0, 70, 0.28]] },
  { id: 'crane', name: '크레인 길', need: true, W: 8, from: 'main', ramp: { s: on('j3', 88), x: -9, ...HIGH }, via: [['main', on('j3', 184), -9, 8], ['main', on('j3', 455), -9, 12, 60], ['main', on('j4', 60), -7, 8, 0, 0, 70]] },
  { id: 'box', name: '컨테이너 길', W: 7.5, from: 'main', ramp: { s: on('j3', 82), x: 9, ...LOW }, cut: [0.36, 0.68, 0.85], via: [['main', on('j3', 160), 9, 6], ['main', on('j3', 370), 9, 6], ['main', on('j4', -35), 7, 7, 0, 0, 70]] },
  { id: 'ship', name: '배 위 길', need: true, W: 11, from: 'main', ramp: { s: on('j4', 88), x: -9, ...HIGH }, via: [['main', on('j4', 184), -9, 8], ['main', on('j4', 400), -9, 9], ['main', on('bridge', 120), 0, 5.5, 0, 0, 70]] },
];
export const rampH = (r, u) => r.rise * u ** 1.5;
const GAP = 26, DROP = 3; // 징검다리 사이 거리와 내려앉는 높이

export function buildNet() {
  const main = makeTrack(MAIN), roads = [main], by = { main }; Object.assign(main, { id: 'main', map: (s) => s, ramps: [] });
  const pose = ([id, s, x, dy, ahead = 0, deg = 0, R = 90, up = 1]) => { const t = by[id], f = t.frame(s), l = Math.hypot(f.t.x, f.t.z), tx = f.t.x / l, tz = f.t.z / l; return { p: new THREE.Vector3(f.p.x - tz * x + tx * ahead, t.height(s) + dy, f.p.z + tx * x + tz * ahead), a: Math.atan2(tx, tz) - deg * Math.PI / 180, R, up }; };
  for (const r of ROUTES) {
    by[r.from].ramps.push({ ...r.ramp, route: r });
    const pts = pathThrough(r.via.map(pose)), n = pts.length - 1, e = r.via.at(-1), s0 = by[r.from].map(r.ramp.s + r.ramp.len), s1 = by[e[0]].map(e[1]), cuts = r.cut || [], g = GAP / 4; r.to = e[0];
    [0, ...cuts].forEach((c, i) => {
      const a = i ? Math.round(c * n + g) : 0, b = i < cuts.length ? Math.round(cuts[i] * n - g) : n, t = trackThrough(pts.slice(a, b + 1).map((p, j) => p.clone().setY(p.y + (i < cuts.length ? DROP * j / (b - a) : 0))), { W: r.W });
      Object.assign(t, { id: r.id + (i || ''), route: r, name: r.name, last: i === cuts.length, ramps: [], map: (s) => s0 + (s1 - s0) * (a + (b - a) * s / t.length) / n }); t.span = [t.map(0), t.map(t.length)]; roads.push(t); by[t.id] = t;
    });
  }
  return { main, roads, by };
}
