// 밤 도시: 큰길 하나 + 옆으로 갈라졌다 다시 합쳐지는 샛길들 (갈림길이 만들어지는 방식은 fork.js)
// 조각 = [길이, 꺾는 각도(+오른쪽), 높이 변화, { f 휘기 시작하는 구간 비율, tag 풍경이 쓰는 이름, tight 들어갈수록 좁아짐 }]
import { makeTrack } from './core.js';
import { weave } from './fork.js';
import { bend } from './portCourse.js';

const t = (tag, o) => ({ tag, ...o });
export const COURSE = {
  W: 12, bankK: 7, plain: true,
  pieces: [
    [210], bend(94, 46), [50], bend(-86, 40, 3),
    // 첫 갈림길: 큰길은 고가 헤어핀, 왼쪽은 건물 사이 골목으로 내려감
    [330, 0, 0, t('tower')], bend(105, 42), [70], bend(-165, 36), [90], bend(146, 42),
    [230, 0, 0, t('tower2')], bend(-92, 44, 3),
    // 둘째: 오른쪽은 옥상으로 올라가는 길, 큰길은 광장을 감싸는 헤어핀
    [250, 0, 0, t('plaza')], bend(-88, 42), [60], bend(172, 48), [90], bend(-84, 42),
    [190, 0, 0, t('plaza2')],
    // 상가 골목: 좌우로 이어지는 코너
    bend(98, 42, -3, t('shop')), [190, 0, 0, t('shop')], bend(-152, 38, 0, t('shop')), [80, 0, 0, t('shop')], bend(66, 50, 0, t('shop')), [60, 0, 0, t('shop')], bend(88, 42, 0, t('shop', { tight: 0.3 })), [110, 0, 0, t('shop')],
    // 강변 공원과 아치 다리
    [150, 0, 0, t('park')], [130, 0, 0, t('arch')], [120, 0, 0, t('park2')], [290, -125, 0, { f: 0.08, tag: 'park3' }],
    // 셋째: 왼쪽 음악당 뒷길, 큰길은 오른쪽으로 접힘
    [270, 0, 0, t('hall')], bend(150, 41), [90], bend(-100, 42, 0, { tight: 0.3 }),
    [240, 0, 0, t('hall2')], bend(-78, 52, 0, { f: 0.24 }),
    // 넷째: 강이 보이는 넓은 길과 접힌 길
    [250, 0, 0, t('last')], bend(88, 48, 0, { f: 0.22 }), [66], bend(-168, 42, 0, { f: 0.2 }), [96], bend(82, 42),
    [430, 0, -3, t('fin')],
  ],
};
export const on = (tag, d) => { let s = 0; for (const p of COURSE.pieces) { if (p[3]?.tag === tag) return s + d; s += p[0]; } };
export const ROUTES = [
  { id: 'lane', name: '뒷골목', other: { id: 'main', name: '고가 헤어핀' }, W: 9, from: 'main', fork: [on('tower', 190), -1], via: [['main', on('tower', 330), -120, -8, 40, 0, 40], ['main', on('tower2', 0), -112, -8, -50, 30, 54]], join: ['main', on('tower2', 132), -1], R: 52 },
  { id: 'roof', name: '옥상 길', other: { id: 'main', name: '광장 길' }, W: 9, from: 'main', fork: [on('plaza', 110), 1], via: [['main', on('plaza', 250), 190, 8, 62, 0, 44], ['main', on('plaza2', 0), 104, 8, -30, -90, 36]], join: ['main', on('plaza2', 130), 1], R: 40 },
  { id: 'music', name: '음악당 뒷길', other: { id: 'main', name: '접힌 길' }, W: 10, from: 'main', fork: [on('hall', 140), -1], via: [['main', on('hall', 270), -42, -4, 72, -10, 46]], join: ['main', on('hall2', 165), -1], R: 60 },
  { id: 'view', name: '강변 길', other: { id: 'main', name: '빌딩 길' }, W: 10, from: 'main', fork: [on('last', 110), -1], via: [['main', on('last', 250), -170, -6, 62, 0, 46], ['main', on('fin', 0), -104, -4, -30, 90, 40]], join: ['main', on('fin', 125), -1], R: 42 },
];
export const buildNet = () => weave(makeTrack(COURSE), ROUTES);
