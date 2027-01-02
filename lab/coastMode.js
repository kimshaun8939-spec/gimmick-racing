// 노을 해안: 해 질 녘 절벽 해안 도시. 달리기·갈아타기 규칙은 portMode.js 그대로
import { port } from './portMode.js';
import { buildNet } from './coastCourse.js';
import { buildCoast } from './coastWorld.js';

export const coast = {
  ...port, id: 'coast', name: '노을 해안', line: '하얀 골목, 바위섬, 동굴, 부두, 잔교로 길이 갈라지는 해안 코스', world: buildCoast, net: () => buildNet().main, post: 'glacier', arrowColor: '#ffb26a',
  tip: '길이 둘로 갈라지면 원하는 쪽으로 꺾기만 하면 돼요. 바위섬 길은 섬 사이를 뛰어넘어요.',
  build(G) {
    const turns = G.home.net.roads.map((r) => { const t = r.turns; r.turns = []; return t; }); // 코너 화살표 판은 풍경에 이미 있음
    port.build.call(this, G); G.home.net.roads.forEach((r, i) => { r.turns = turns[i]; }); G.plan = ['roof', 'ledge', 'pier'];
  },
};
