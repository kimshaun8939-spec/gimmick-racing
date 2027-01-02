// 노을 해안: 해 질 녘 절벽 해안 도시. 점프·갈아타기 규칙은 portMode.js 그대로
import { port } from './portMode.js';
import { buildNet } from './coastCourse.js';
import { buildCoast } from './coastWorld.js';

const NEED = 0.27, shelf = (G) => G.track === G.home ? G.net.roads.find((r) => r.route?.enter).span[0] - G.st.s : 1e9; // 점프로 올라타는 길까지 남은 거리
export const coast = {
  ...port, id: 'coast', name: '노을 해안', line: '등대 언덕에서 흰 마을, 바다 위 다리, 해식 동굴, 항구를 지나 해변까지 달리는 코스', world: buildCoast, net: () => { const n = buildNet(); n.main.net = n; return n.main; }, post: 'glacier', arrowColor: '#ffb26a',
  tip: '도약대를 타면 다른 길로 넘어가요. 「에너지로 점프」라고 적힌 길은 도약대 바로 앞에서 순간 가속해야 닿아요. 바위섬 길은 섬 사이를 이어서 뛰어넘어요.',
  build(G) {
    const turns = G.home.net.roads.map((r) => { const t = r.turns; r.turns = []; return t; }); // 코너 화살표 판은 풍경에 이미 있음
    port.build.call(this, G); G.home.net.roads.forEach((r, i) => { r.turns = turns[i]; }); G.plan = ['roof', 'reef', 'ledge', 'market', 'pier'];
  },
  draw(G, dt) { port.draw.call(this, G, dt); const d = shelf(G); if (d > G.st.v * 0.45 && d < G.st.v * 2 && !G.air && G.e >= NEED) G.cue('Space 길게 눌러 점프'); },
  auto(G) { const o = port.auto.call(this, G), d = shelf(G), v = G.st.v; if (d > 0 && d < 700 && G.plan.includes('market')) o.fire = o.up = false; if (d > -80 && d < 225 && G.plan.includes('market')) { if (G.air) o.jump ||= G.leapt; else if (d > 0) { o.fire = o.act = false; o.steer = Math.max(-1, Math.min(1, (G.track.curv(G.st.s + v * 0.1) * v + (Math.max(-0.25, Math.min(0.25, (-9 - G.st.x) * 0.05)) - G.st.th) * 3.5) / Math.min(1, 66 / v))); o.jump = d < v * 0.95 && d > v * 0.5 && G.e >= NEED; } }
    if (o.fire && !G.air && Math.abs(G.track.curv(G.st.s)) > 0.003) o.fire = false; return o; }, // 코너를 다 돈 뒤에 터뜨림
};
