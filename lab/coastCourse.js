// 노을 해안: 큰길 하나 + 옆으로 갈라졌다 다시 합쳐지는 샛길들 (갈림길이 만들어지는 방식은 fork.js)
// 처음 가는 쪽이 북쪽. 서쪽(오른쪽)에 바다와 해가 있고, 다리와 결승 길은 해를 보고 달림
import { makeTrack } from './core.js';
import { weave } from './fork.js';
import { bend as turn } from './portCourse.js';

const t = (tag, o) => ({ tag, ...o }), bend = (deg, R, dy = 0, tag, o = {}) => turn(deg, R, dy, { ...o, ...(tag && { tag }) });
export const MAIN = {
  W: 12, bankK: 7, plain: true, y0: 68,
  pieces: [
    // 등대 언덕
    [260, 0, 0, t('start')], bend(105, 44, -3), [300, 0, -4, t('hill')], bend(-85, 42, -3), [96], bend(150, 42, -6, '', { f: 0.2 }),
    // 계단식 흰 마을: 큰길은 광장을 감싸는 헤어핀, 왼쪽은 골목
    [172, 0, -3, t('vil')], bend(88, 42, -1), [56], bend(-172, 44, -2), [76], bend(84, 42, -1), [176, 0, -3, t('vil2')],
    bend(95, 46, -4), [300, 0, -4, t('vis')], bend(-150, 38, -5), [104], bend(75, 50, -2), [350, 0, -3, t('low')], bend(75, 44),
    // 바다 위 다리: 왼쪽은 바위섬을 징검다리로 건너뜀
    [480, 0, 4, t('br1')], bend(-95, 100), [330, 0, 0, t('br2')], bend(-75, 46, -2),
    // 해식 동굴
    [250, 0, -12, t('mouth')], bend(85, 44, -4, 'in'), [116, 0, 0, t('in')], bend(-110, 50, 0, 'in', { f: 0.2 }), [330, 0, 0, t('cave')], bend(130, 41, 0, 'out'), [300, 0, -3, t('exit')],
    // 항구와 방파제
    bend(-100, 44, -1), [176, 0, 0, t('quay')], bend(-60, 44, 0, '', { f: 0.2 }), [24], bend(120, 42, 0, '', { f: 0.2 }), [24], bend(-60, 48, 0, '', { f: 0.22 }), [200, 0, 0, t('quay2')], bend(150, 43, 0, '', { f: 0.2 }), [380, 0, 0, t('mole')], bend(-65, 48), [56], bend(80, 50, 0, '', { f: 0.22 }),
    // 해변 대로
    [176, 0, 0, t('beach')], bend(-60, 42), [30], bend(120, 42), [30], bend(-60, 42), [176, 0, 0, t('beach2')], bend(24, 110), [400, 0, 0, t('fin')],
  ],
};
/** 이름 붙은 곳의 시작 거리 (풍경도 이것을 씀) */
export const AT = (tag, d) => { let s = 0; for (const p of MAIN.pieces) { if (p[3]?.tag === tag) return s + d; s += p[0]; } };
const on = AT;
export const ROUTES = [
  { id: 'roof', name: '하얀 골목', other: { id: 'main', name: '광장 길' }, W: 9, from: 'main', fork: [on('vil', 46), -1], via: [['main', on('vil', 172), -168, 3, 62, 0, 44], ['main', on('vil2', 0), -104, 2, -30, 90, 36]], join: ['main', on('vil2', 132), -1], R: 40 },
  { id: 'reef', name: '바위섬 징검다리', other: { id: 'main', name: '바다 다리' }, W: 10, from: 'main', fork: [on('br1', 120), -1], cut: [0.42, 0.56, 0.7], via: [['main', on('br1', 300), -118, -9, 0, -24, 54]], join: ['main', on('br2', 280), -1], R: 60 },
  { id: 'ledge', name: '수정 선반 길', other: { id: 'main', name: '큰 동굴 길' }, W: 9, from: 'main', fork: [on('cave', 60), -1], via: [['main', on('cave', 330), -46, 5, 62, 46, 76]], join: ['main', on('exit', 200), -1], R: 76 },
  { id: 'boat', name: '나무 부두 길', other: { id: 'main', name: '시장 길' }, W: 10, from: 'main', fork: [on('quay', 46), 1], via: [['main', on('quay', 176), 78, 0, 90, 0, 60]], join: ['main', on('quay2', 130), 1], R: 60 },
  { id: 'pier', name: '관람차 잔교', other: { id: 'main', name: '해변 길' }, W: 10, from: 'main', fork: [on('beach', 46), 1], via: [['main', on('beach', 176), 92, 3, 90, 0, 54]], join: ['main', on('beach2', 130), 1], R: 54 },
];
export const buildNet = () => weave(makeTrack(MAIN), ROUTES);
