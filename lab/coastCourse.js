// 노을 해안: 큰길 하나 + 점프로 갈아타는 샛길들 (적는 법은 portCourse.js와 같음)
// 처음 가는 쪽이 북쪽. 서쪽(왼쪽)에 바다와 해가 있고, 다리와 결승 길은 해를 보고 달림
import * as THREE from 'three';
import { makeTrack, trackThrough, pathThrough } from './core.js';

const bend = (deg, dy = 0, tag, R = 70) => [Math.round(Math.abs(deg) * Math.PI / 180 * R / 0.8 / 2) * 2, deg, dy, { f: 0.2, tag }];
export const MAIN = {
  W: 15, bankK: 9, plain: true, y0: 64,
  pieces: [
    // 등대 언덕
    [320, 0, 0, { tag: 'start' }], bend(105, -3), [270, 0, -3, { tag: 'hill' }], bend(-85, -3), [50], bend(150, -5),
    // 계단식 흰 마을
    [420, 0, -8, { tag: 'vil' }], bend(95, -4), [230, 0, -4, { tag: 'vis' }], bend(-150, -5), [50], bend(75, -2), [300, 0, -3, { tag: 'low' }], bend(75, 0),
    // 바다 위 다리
    [560, 0, 4, { tag: 'br1' }], bend(-95), [330, 0, 0, { tag: 'br2' }], bend(-75, -2),
    // 해식 동굴
    [210, 0, -12, { tag: 'mouth' }], bend(85, -4, 'in'), [60, 0, 0, { tag: 'in' }], bend(-110, 0, 'in'), [300, 0, 0, { tag: 'cave' }], bend(130, 0, 'out'), [190, 0, -3, { tag: 'exit' }],
    // 항구와 방파제
    bend(-100, -1), [400, 0, 0, { tag: 'quay' }], bend(150, 0), [300, 0, 0, { tag: 'mole' }], bend(-65), [60], bend(80),
    // 해변 대로
    [300, 0, 0, { tag: 'beach' }], [280, 24, 0], [420, 0, 0, { tag: 'fin' }],
  ],
};
const on = (tag, d) => { let s = 0; for (const p of MAIN.pieces) { if (p[3]?.tag === tag) return s + d; s += p[0]; } };
/** 이름 붙은 곳의 시작 거리 (풍경도 이것을 씀) */
export const AT = on;
const LOW = { len: 54, rise: 8.4, half: 4.4, cap: 12 }, HIGH = { len: 36, rise: 5.2, half: 4.4, cap: 16 };
export const ROUTES = [
  { id: 'mill', name: '풍차 언덕 길', need: true, W: 9, from: 'main', ramp: { s: on('hill', 92), x: 9, ...HIGH }, via: [['main', on('hill', 188), 9, 8], ['main', on('hill', 256), 9, 10], ['main', on('vil', 50), 0, 5.5, 0, 0, 70]] },
  { id: 'roof', name: '지붕 길', need: true, W: 10, from: 'main', ramp: { s: on('vil', 130), x: 9, ...HIGH }, via: [['main', on('vil', 226), 9, 8], ['main', on('vil', 320), 9, 10], ['main', on('low', 70), 0, 5.5, 0, 0, 70]] },
  { id: 'arch', name: '다리 아치 길', need: true, W: 9, from: 'main', ramp: { s: on('br1', 92), x: 9, ...HIGH }, via: [['main', on('br1', 188), 10.5, 8], ['main', on('br1', 240), 9, 12], ['main', on('br1', 372), 0, 30, 0, 0, 70], ['main', on('br1', 528), 0, 5.5, 0, 0, 70]] },
  { id: 'reef', name: '바위섬 길', W: 11, from: 'main', ramp: { s: on('br1', 92), x: -9, ...LOW }, cut: [0.4, 0.6, 0.8], via: [['main', on('br1', 170), -13, 6], ['main', on('br1', 250), -14, 6], ['main', on('br2', 130), -170, -18, 0, 20, 70], ['main', on('mouth', 50), 0, 5.5, 0, 0, 70]] },
  { id: 'ledge', name: '동굴 선반 길', need: true, W: 9, from: 'main', ramp: { s: on('cave', 62), x: 9, ...HIGH }, via: [['main', on('cave', 158), 9, 8], ['main', on('cave', 236), 9, 10], ['main', on('exit', 60), 0, 5.5, 0, 0, 70]] },
  { id: 'boat', name: '돛단배 길', W: 9, from: 'main', ramp: { s: on('quay', 92), x: 9, ...LOW }, via: [['main', on('quay', 170), 9, 6], ['main', on('quay', 250), 9, 6], ['main', on('mole', 120), 0, 5.5, 0, 0, 70]] },
  // 도약대 없이 Space 점프로만 올라타는 짧은 지름길: 못 올라가면 그 아래 큰길로 그대로 달림
  { id: 'market', name: '시장 지붕 길', need: 'Space 길게 눌러 점프', W: 8, from: 'main', enter: on('mole', 236), via: [['main', on('mole', 236), -9, 6.4], ['main', on('mole', 286), -9, 6.6], ['main', on('beach', 4), 0, 5, 0, 0, 70]] },
  { id: 'pier', name: '관람차 잔교', need: true, W: 10, from: 'main', ramp: { s: on('beach', 92), x: 9, ...HIGH }, via: [['main', on('beach', 188), 9, 8], ['main', on('beach', 262), 9, 9], ['main', on('fin', 130), 0, 5.5, 0, 0, 70]] },
];
const GAP = 26, DROP = 3;

/** 큰길과 샛길을 이어 붙임 (portMode.js가 읽는 모양) */
export function buildNet() {
  const main = makeTrack(MAIN), roads = [main], by = { main }; Object.assign(main, { id: 'main', map: (s) => s, ramps: [] });
  const pose = ([id, s, x, dy, ahead = 0, deg = 0, R = 70, up = 1]) => { const t = by[id], f = t.frame(s), l = Math.hypot(f.t.x, f.t.z), tx = f.t.x / l, tz = f.t.z / l; return { p: new THREE.Vector3(f.p.x - tz * x + tx * ahead, t.height(s) + dy, f.p.z + tx * x + tz * ahead), a: Math.atan2(tx, tz) - deg * Math.PI / 180, R, up }; };
  for (const r of ROUTES) {
    if (r.ramp) by[r.from].ramps.push({ ...r.ramp, route: r });
    const pts = pathThrough(r.via.map(pose)), n = pts.length - 1, e = r.via.at(-1), s0 = by[r.from].map(r.enter ?? r.ramp.s + r.ramp.len), s1 = by[e[0]].map(e[1]), cuts = r.cut || [], g = GAP / 4; r.to = e[0];
    [0, ...cuts].forEach((c, i) => {
      const a = i ? Math.round(c * n + g) : 0, b = i < cuts.length ? Math.round(cuts[i] * n - g) : n, t = trackThrough(pts.slice(a, b + 1).map((p, j) => p.clone().setY(p.y + (i < cuts.length ? DROP * j / (b - a) : 0))), { W: r.W });
      Object.assign(t, { id: r.id + (i || ''), route: r, name: r.name, last: i === cuts.length, ramps: [], map: (s) => s0 + (s1 - s0) * (a + (b - a) * s / t.length) / n }); t.span = [t.map(0), t.map(t.length)]; roads.push(t); by[t.id] = t;
    });
  }
  // 기믹 자리: 곧은 길의 전류선(x0 → x1)과 가속 문. 그림과 규칙은 gimmicks.js
  const R = (tag, a, b, x0, x1) => ({ s0: on(tag, a), s1: on(tag, b), x0, x1 }), P = (tag, d, x = 0) => ({ s: on(tag, d), x });
  for (const t of roads) { t.rails = []; t.gates = []; }
  main.rails = [R('start', 70, 250, -6, 6), R('hill', 60, 240, -9, -3), R('vil', 210, 400, 7, -6), R('vis', 30, 210, -5, 6), R('low', 50, 270, 7, -7), R('br1', 190, 340, -7, 3), R('br1', 370, 540, 6, -6), R('br2', 40, 300, 7, -7), R('mouth', 40, 190, -6, 5), R('cave', 60, 260, -9, -3), R('exit', 30, 170, 5, -6), R('quay', 120, 360, -9, 4), R('mole', 40, 270, 7, -7), R('beach', 90, 280, -9, -3), R('fin', 30, 220, -6, 6),
    // 도약대 옆 빈 곳: 샛길로 안 가고 큰길에 남아도 할 일이 있게
    { s0: 1152, s1: 1352, x0: -7, x1: -4 }, { s0: 2762, s1: 2934, x0: 0, x1: 0 }, { s0: 5318, s1: 5428, x0: -6, x1: -6 }, { s0: 6932, s1: 7124, x0: 5, x1: -5 }];
  main.gates = [P('start', 290), P('hill', 20, -5), P('vil', 60, 5), P('vis', 225, 5), P('low', 20, -6), P('br1', 350, 6), P('br2', 15, -5), P('mouth', 20, 6), P('in', 30), P('cave', 290), P('exit', 15, -4), P('quay', 110, -8), P('mole', 20, 6), P('beach', 300, 5), P('fin', 10, -6), P('fin', 240, 6)];
  for (const [id, a, b, x] of [['mill', 0.12, 0.6, 4], ['roof', 0.3, 0.85, 5], ['arch', 0.1, 0.45, 3], ['boat', 0.1, 0.4, 4], ['pier', 0.1, 0.5, 5], ['market', 0.2, 0.8, 4]]) { const t = by[id]; t.rails.push({ s0: t.length * a, s1: t.length * b, x0: -x, x1: x }); t.gates.push({ s: t.length * (b + 0.06), x: 0 }); }
  by.pier.gates.push({ s: by.pier.length * 0.8, x: 0 }); by.roof.gates.push({ s: by.roof.length * 0.15, x: 0 });
  return { main, roads, by };
}
