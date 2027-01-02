// 네온 항구: 큰길 하나 + 옆으로 갈라졌다 다시 합쳐지는 샛길들 (갈림길이 만들어지는 방식은 fork.js)
// MAIN 조각 = [길이, 꺾는 각도(+오른쪽), 높이 변화, {f 꺾기 시작하는 구간 비율, tag}]
import { makeTrack } from './core.js';
import { weave } from './fork.js';

/** 코너: R = 가장 급한 곳의 가운데 반지름. tight = 들어갈수록 좁아지는 정도 */
export const bend = (deg, R, dy = 0, o = {}) => [Math.round(Math.abs(deg) * Math.PI / 180 * R / 0.86 / 2) * 2, deg, dy, { f: 0.14, ...o }];
export const MAIN = {
  W: 12, bankK: 7, plain: true, y0: 46,
  pieces: [
    [200], bend(90, 44),
    // 첫 갈림길: 큰길은 왼쪽 헤어핀, 오른쪽은 물가로 내려가는 부두 길
    [180, 0, 0, { tag: 'j1' }], bend(-90, 40, -2), [44], bend(172, 36, -2), [64], bend(-82, 46, -2),
    // 둘째: 큰길은 오른쪽으로 네모나게 돌고, 왼쪽은 전광판 골목
    [240, 0, 0, { tag: 'j2' }], bend(96, 42, 2), [44], bend(-96, 38, 2), [20], bend(-90, 44, 2), [84], bend(90, 40, 2),
    // 접힌 헤어핀 둘
    [200, 0, 0, { tag: 'yard' }], bend(168, 34, -1), [110], bend(-168, 34, -1),
    // 컨테이너 사이: 큰길은 위로 크게 돌고, 오른쪽은 좁은 창고 골목
    [240, 0, 0, { tag: 'j5' }], bend(-92, 40), [110], bend(170, 36, -2), [150], bend(-60, 50), [40], bend(80, 38), [60], bend(-98, 44, 2),
    // 셋째: 큰길은 언덕 위 큰 코너, 오른쪽은 다리 밑 운하 길
    [300, 0, 0, { tag: 'j3' }], bend(-95, 42), [250, 0, 0, { tag: 'mid' }], bend(158, 110, -4), [70], bend(-63, 50, -4),
    // 넷째: 연속 코너와 배 위 길
    [300, 0, 0, { tag: 'j4' }], bend(-120, 40, -6, { tight: 0.3 }), [60], bend(75, 46), [20], bend(-80, 44), [70], bend(125, 36),
    // 마지막 물가: 네모 코너, 접힌 헤어핀, 결승 다리
    [196, 0, 0, { tag: 'j6' }], bend(88, 48, 0, { f: 0.2 }), [84], bend(-172, 36), [120], bend(84, 44),
    [360, 0, 0, { tag: 'bridge' }],
  ],
};
/** 이름 붙은 곧은 길의 시작에서 d만큼 간 거리 */
export const on = (tag, d) => { let s = 0; for (const p of MAIN.pieces) { if (p[3]?.tag === tag) return s + d; s += p[0]; } };
const LOW = { len: 54, rise: 8.4, half: 4, cap: 12 }, HIGH = { len: 36, rise: 5.2, half: 4, cap: 16 }; // 누구나 닿는 긴 도약대 / 빨라야 닿는 짧은 도약대
/** fork·join·via는 fork.js의 weave 설명. 도약대(ramp)로 타는 길은 골라 타는 지름길로만 남김: need = 에너지를 터뜨려야 닿음 */
export const ROUTES = [
  { id: 'dock', name: '부두 길', other: { id: 'main', name: '헤어핀 길' }, W: 10, from: 'main', fork: [on('j1', 40), 1], via: [['main', on('j1', 180), 122, -18, 4, 84, 48], ['main', on('j1', 180), 250, -26, 56, 0, 42], ['main', on('j1', 180), 100, -16, 120, -90, 38]], join: ['main', on('j2', 105), 1], R: 46 },
  { id: 'sign', name: '전광판 골목', other: { id: 'main', name: '네모 길' }, W: 9, from: 'main', fork: [on('j2', 125), -1], via: [['main', on('j2', 240), -110, 3, 20, -92, 34], ['main', on('j2', 240), -272, 5, 84, 0, 37], ['main', on('j2', 240), -120, 6, 148, 92, 37]], join: ['main', on('yard', 110), -1], R: 38 },
  { id: 'alley', name: '창고 골목', other: { id: 'main', name: '부두 큰길' }, W: 9, from: 'main', fork: [on('j5', 110), 1], via: [['main', on('j5', 240), 150, -2, 0, 90, 44], ['main', on('j3', 0), 304, -2, -190, 0, 44], ['main', on('j3', 0), 160, -2, -104, -96, 42]], join: ['main', on('j3', 125), 1], R: 44 },
  { id: 'canal', name: '운하 길', other: { id: 'main', name: '언덕 길' }, W: 10, from: 'main', fork: [on('j3', 160), 1], via: [['main', on('j3', 300), 180, -30, 60, 0, 50], ['main', on('j4', -60), 150, -26, 0, -70, 50]], join: ['main', on('j4', 105), 1], R: 50 },
  { id: 'ship', name: '배 위 길', other: { id: 'main', name: '연속 코너 길' }, W: 10, from: 'main', fork: [on('j4', 185), 1], via: [['main', on('j4', 300), 150, -5, 64, 0, 52], ['main', on('j4', 300), -40, -6, 134, -92, 36], ['main', on('j4', 300), -124, -6, 126, -92, 40]], join: ['main', on('j6', 176), 1], R: 70 },
  { id: 'lift', name: '송전탑 길', need: true, W: 9, from: 'main', ramp: { s: on('mid', 60), x: 7, ...HIGH }, via: [['main', on('mid', 156), 7, 8], ['main', on('mid', 236), 7, 10], ['main', on('j4', -140), 0, 5.5, 0, 0, 80]] },
];
export const rampH = (r, u) => r.rise * u ** 1.5;
export const buildNet = () => weave(makeTrack(MAIN), ROUTES);
