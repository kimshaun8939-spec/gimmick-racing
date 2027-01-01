// 노을 해안: 해 질 녘 절벽 해안 도시. 점프·갈아타기 규칙은 portMode.js 그대로
import { port } from './portMode.js';
import { buildNet } from './coastCourse.js';
import { buildCoast } from './coastWorld.js';

export const coast = {
  ...port, id: 'coast', name: '노을 해안', line: '등대 언덕에서 흰 마을, 바다 위 다리, 해식 동굴, 항구를 지나 해변까지 달리는 코스', world: buildCoast, net: () => { const n = buildNet(); n.main.net = n; return n.main; }, post: 'glacier', arrowColor: '#ffb26a',
  tip: '도약대를 타면 다른 길로 넘어가요. 「에너지로 점프」라고 적힌 길은 에너지를 터뜨리며 뛰어야 닿아요. 바위섬 길은 섬 사이를 이어서 뛰어넘어요.',
  build(G) {
    const turns = G.home.net.roads.map((r) => { const t = r.turns; r.turns = []; return t; }); // 코너 화살표 판은 풍경에 이미 있음
    port.build.call(this, G); G.home.net.roads.forEach((r, i) => { r.turns = turns[i]; }); G.plan = ['roof', 'reef', 'ledge', 'pier'];
  },
  auto(G) { const o = port.auto.call(this, G); if (o.fire && !G.air && Math.abs(G.track.curv(G.st.s)) > 0.003) o.fire = false; return o; }, // 코너를 다 돈 뒤에 터뜨림
};
