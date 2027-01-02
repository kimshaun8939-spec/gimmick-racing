// 오로라 댐: 큰길 하나 + 옆으로 갈라졌다 다시 합쳐지는 샛길들 (갈림길이 만들어지는 방식은 fork.js)
// 조각 = [길이, 꺾는 각도(+오른쪽), 높이 변화, { f 휘기 시작하는 구간 비율, tag 풍경이 쓰는 이름, jump 도약대 높이 }]
import { makeTrack } from './core.js';
import { weave } from './fork.js';
import { bend } from './portCourse.js';

const t = (tag, o) => ({ tag, ...o });
export const COURSE = {
  W: 12, bankK: 7, plain: true, y0: 130,
  pieces: [
    [170],
    [310, 96, 0, { f: 0.08, tag: 'crest' }], [60], bend(-82, 42, -2), [36], bend(112, 38, -2),
    // 첫 갈림길: 큰길은 얼어붙은 강 위 헤어핀, 오른쪽은 산허리 길
    [150, 0, -8, t('slope')], [170, 0, -6, t('slope')],
    bend(-105, 42, -3, t('river')), [70, 0, 0, t('river')], bend(165, 36, -3, t('river')), [90, 0, 0, t('river')], bend(-146, 42, -2, t('river')),
    // 둘째: 그대로 폭포를 뛰어넘거나, 왼쪽 다리로 돌아서 내려감
    [220, 0, 0, t('lip')], bend(84, 42, 0, t('river')), [50, 0, 0, t('river')], bend(-84, 42, 0, t('river')),
    [200, 0, 0, t('river')],
    [52, 0, -20, t('falls', { jump: 0.01 })],
    [310, 0, -4, t('pool')],
    [500, 440, -64, { f: 0.05, tag: 'spiral' }],
    [60],
    [340, 0, 0, t('hall')], bend(-100, 46, 0, t('hall')), [110, 0, 0, t('hall')],
    // 셋째: 큰길은 불 켜진 마을을 감싸는 헤어핀, 왼쪽은 전나무 숲길
    [250, 0, 0, t('wood')], bend(88, 42), [60], bend(-172, 50, 2, t('vil')), [90], bend(84, 42, 2),
    [170, 0, 0, t('back')], bend(96, 47, 1), [110], bend(-60, 46, 1),
    // 넷째: 호수로 내려가는 길. 큰길은 왼쪽으로 접히고, 오른쪽은 얼음 호수 길
    [224, 0, -12, t('gap')], bend(-150, 50, 0, { f: 0.26 }), [70], bend(100, 40, 0, { tight: 0.3 }),
    [230, 0, 0, t('land')],
    [460, 0, 0, t('bridge')],
  ],
};
export const on = (tag, d) => { let s = 0; for (const p of COURSE.pieces) { if (p[3]?.tag === tag) return s + d; s += p[0]; } };
const LIP = on('lip', 0), OVER = on('falls', -200);
export const ROUTES = [
  { id: 'ridge', name: '산허리 길', other: { id: 'main', name: '얼음 강 길' }, W: 9, from: 'main', fork: [on('slope', 186), 1], via: [['main', on('slope', 320), 120, 2, 40, 0, 40], ['main', LIP, 116, 4, -60, -40, 46]], join: ['main', LIP + 125, 1], R: 44 },
  { id: 'arch', name: '폭포 다리', other: { id: 'main', name: '폭포 점프' }, W: 10, from: 'main', fork: [OVER + 46, -1], via: [['main', on('falls', 46), -66, 6, 0, 0, 40], ['main', on('pool', 70), -58, 2, 0, 24, 60]], join: ['main', on('pool', 250), -1], R: 44 },
  { id: 'forest', name: '전나무 숲길', other: { id: 'main', name: '마을 길' }, W: 9, from: 'main', fork: [on('wood', 110), -1], via: [['main', on('wood', 250), -190, 3, 70, 0, 48], ['main', on('back', 0), -104, 4, -30, 90, 40]], join: ['main', on('back', 125), -1], R: 40 },
  { id: 'lake', name: '얼음 호수 길', other: { id: 'main', name: '접힌 길' }, W: 10, from: 'main', fork: [on('gap', 104), 1], via: [['main', on('gap', 224), 44, -4, 100, 14, 46]], join: ['main', on('land', 160), 1], R: 60 },
];
export const buildNet = () => weave(makeTrack(COURSE), ROUTES);
