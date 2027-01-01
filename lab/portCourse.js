// 네온 항구: 큰길 하나 + 점프로 갈아타는 샛길들.
// MAIN 조각 = [길이, 꺾는 각도(+오른쪽), 높이 변화, {tag}]. ROUTES의 점 = [큰길 거리, 옆(+오른쪽), 그 자리 큰길에서의 높이]
import * as THREE from 'three';
import { makeTrack, trackThrough, pathThrough } from './core.js';

export const MAIN = {
  W: 15, bankK: 10, plain: true, y0: 46,
  pieces: [
    [200],
    [250, 100, 0],
    [360, 0, 0, { tag: 'j1' }],
    [280, -165, -4],
    [230, 0, -4],
    [270, 165, -2],
    [520, 0, 0, { tag: 'j2' }],
    [300, -110, 4],
    [170, 0, 4],
    [330, 150, 2],
    [170, 0, 0],
    [200, -75, 0],
    [460, 0, 0, { tag: 'j3' }],
    [300, 130, -6],
    [180, -80, -4],
    [300, 150, -4],
    [200, -100, -4],
    [480, 0, 0, { tag: 'j4' }],
    [330, -100, 0, { tag: 'last' }],
    [420, 0, 0, { tag: 'bridge' }],
  ],
};
const LOW = { len: 54, rise: 8.4, half: 4.4, cap: 12 }, HIGH = { len: 36, rise: 5.2, half: 4.4, cap: 16 }; // 누구나 닿는 긴 도약대 / 빨라야 닿는 짧은 도약대
/** from: 갈라져 나오는 길. ramp: 그 길의 도약대. need: 에너지를 터뜨려야 닿음.
 *  via = [길 이름, 거리, 옆(+오른쪽), 그 길에서의 높이, 더 앞으로, 꺾인 각도, 반지름, 높이 변화를 끝내는 지점(0~1)]. cut: 징검다리로 끊는 자리(0~1) */
export const ROUTES = [
  { id: 'roof', name: '지붕 길', need: true, W: 8, from: 'main', ramp: { s: 480, x: -9, ...HIGH }, via: [['main', 576, -9, 8], ['main', 700, -9, 12], ['main', 1985, 0, 5.5, 0, 0, 85]] },
  { id: 'canal', name: '운하 길', W: 9, from: 'main', ramp: { s: 2040, x: 9, ...LOW }, via: [['main', 2118, 9, 6], ['main', 2118, 9, 6, 120], ['main', 2118, -30, -20, 430, -95, 85], ['main', 3430, 2, 5.5, 0, 0, 80]] },
  { id: 'dock', name: '부두 길', W: 9, from: 'main', ramp: { s: 480, x: 9, ...LOW }, via: [['main', 558, 9, 6], ['main', 700, 9, 7], ['main', 700, 110, -18, 230, 35, 85], ['main', 700, 130, -26, 520, -50, 85], ['canal', 400, 0, 6.5, 0, 0, 90, 0.6]] },
  { id: 'sign', name: '전광판 길', need: true, W: 8, from: 'main', ramp: { s: 2040, x: -9, ...HIGH }, via: [['main', 2110, -9, 8, 26], ['main', 2110, -9, 8, 110], ['main', 3200, 0, 5.5, 0, 0, 100]] },
  { id: 'lift', name: '송전탑 길', need: true, W: 8, from: 'dock', ramp: { s: 800, x: -4, ...HIGH, half: 3.4 }, via: [['dock', 896, -4, 8], ['dock', 940, -4, 10], ['main', 2580, 7, 5.5, 0, 0, 120, 0.5]] },
  { id: 'barge', name: '떠 있는 갑판', W: 8, from: 'canal', ramp: { s: 560, x: 4, ...LOW, half: 3.4 }, cut: [0.25, 0.5, 0.75], via: [['canal', 638, 4, 6], ['canal', 715, 4, 9], ['main', 4860, 7, 5.5, 0, 0, 130, 0.35]] },
  { id: 'crane', name: '크레인 길', need: true, W: 8, from: 'main', ramp: { s: 3500, x: -9, ...HIGH }, via: [['main', 3596, -9, 8], ['main', 3740, -9, 12, 60], ['main', 4720, -7, 8, 0, 0, 90]] },
  { id: 'box', name: '컨테이너 길', W: 7.5, from: 'main', ramp: { s: 3500, x: 9, ...LOW }, cut: [0.2, 0.4, 0.6, 0.8], via: [['main', 3578, 9, 6], ['main', 3650, 9, 6], ['main', 4680, 7, 7, 0, 0, 110]] },
  { id: 'ship', name: '배 위 길', need: true, W: 9, from: 'main', ramp: { s: 4980, x: -9, ...HIGH }, via: [['main', 5076, -9, 8], ['main', 5140, -9, 9], ['main', 5600, 0, 5.5, 0, 0, 130]] },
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
