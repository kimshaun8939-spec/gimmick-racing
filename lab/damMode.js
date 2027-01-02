// 오로라 댐: 에너지 드리프트 전용 맵. 규칙은 energyMode.js 그대로
import { energy } from './energyMode.js';
import { buildNet } from './damCourse.js';
import { buildDam } from './damWorld.js';

export const dam = {
  ...energy, id: 'dam', name: '오로라 댐', line: '얼음 강 헤어핀과 산허리, 폭포 점프와 다리로 갈라지는 코스',
  net: () => buildNet().main, arrowColor: '#5fe9d0', world: buildDam,
  build(G) { energy.build.call(this, G); G.e = 0.35; },
};
