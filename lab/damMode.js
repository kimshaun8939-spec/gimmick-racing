// 오로라 댐: 에너지 드리프트 전용 맵. 규칙은 energyMode.js 그대로
import { energy } from './energyMode.js';
import { COURSE } from './damCourse.js';
import { buildDam } from './damWorld.js';

export const dam = {
  ...energy, id: 'dam', name: '오로라 댐', line: '댐 위를 길게 미끄러져 에너지를 모으고, 폭포를 뛰어넘어 발전소를 지나는 코스',
  track: COURSE, arrowColor: '#5fe9d0', world: buildDam,
};
