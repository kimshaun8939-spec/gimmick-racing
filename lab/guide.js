// 코너 예고판: 코너 앞에서 길 위로 팔을 뻗은 화살표 셋. 코너가 1.5초 전에 어느 쪽인지 보이게 함 (네 맵 같이 씀)
const ARM = 13.2, BOARD = 4.4, FAR = [92, 78, 106, 64], NEAR = [50, 36, 22];
const WAYS = [...FAR.map((d) => [d, 1]), ...FAR.map((d) => [d, 0]), ...NEAR.map((d) => [d, 1]), ...NEAR.map((d) => [d, 0]), [120, 1], [134, 1]]; // 1 = 길 위로 뻗음, 0 = 위가 막힌 곳에서 길옆에 낮게
/** tiles = [왼쪽, 오른쪽] 그림 이름(없으면 빛나는 판에 화살표 모양을 직접 그림: 밤 맵), blocked(x, z, r, y0, y1) = 맵이 아는 다른 막힘, skip(s) = 세우지 않을 구간(뛰는 곳 등) */
export function cornerSigns(kit, roads, { tiles, post = '#4a4258', high = 9, blocked = () => false, skip = () => false, kind = 'big' }) {
  const pts = roads.flatMap((t) => Array.from({ length: Math.floor(t.length / 6) }, (_, i) => { const p = t.frame(i * 6).p; return [p.x, p.y, p.z, t, i * 6]; })), out = [];
  const crossed = (t, s, x, z, y, top) => pts.some(([a, b, c, q, u]) => (q !== t || Math.abs(u - s) > 60) && Math.hypot(a - x, c - z) < q.W + 6 && b > y - 3 && b < y + top);
  for (const t of roads) (t.turns || []).forEach((q, i) => {
    const before = i ? t.turns[i - 1].s1 : 0, f0 = t.frame(q.s0).t, a0 = Math.atan2(f0.x, f0.z), f1 = t.frame(q.s1).t; let turn = Math.abs(Math.atan2(f1.x, f1.z) - a0); if (turn > Math.PI) turn = Math.PI * 2 - turn;
    if (q.s1 - q.s0 < 45 || (turn < 0.5 && q.s1 - q.s0 < 200)) return; const from = before - (q.s0 - before < 16 ? 40 : 8); // 바로 이어진 코너는 앞 코너가 끝날 무렵에
    for (const [d, up] of WAYS) for (const k of [-q.sign, q.sign]) {
      const s = q.s0 - d; if (s < from || skip(s) || (t.ramps || []).some((r) => s > r.s - 20 && s < r.s + 150)) continue;
      const f = t.frame(s), l = Math.hypot(f.t.x, f.t.z), at = (x) => [f.p.x - f.t.z / l * x, f.p.z + f.t.x / l * x], x = k * (t.W + 1.7), y = t.height(s) + x * f.r.y, h = up ? high : 2.6, w = ARM / 2, e = up ? -k : k, top = h + BOARD;
      const a = at(x), b = at(x + k * ARM * (up ? -0.6 : 0.6)); if ([a, b].some((p) => crossed(t, s, p[0], p[1], y, top + 2.5) || blocked(p[0], p[1], up ? 2 : 5, y, y + top + 1))) continue;
      kit.at(a[0], y, a[1], Math.atan2(f.t.x, f.t.z) + Math.PI, 1, kind); const c = e * (w - 0.6);
      for (const u of up ? [0] : [0, e * (ARM - 1.4)]) kit.bar([u, -1.4, -0.2], [u, top, -0.2], 0.24, 'white', post, 6); for (const v of [h + 0.4, top - 0.4]) kit.bar([0, v, -0.25], [c + e * w, v, -0.25], 0.11, 'white', post, 4);
      for (let j = -1; j <= 1; j++) { const m = c + j * ARM / 3, r = ARM / 6 - 0.06; if (tiles) { kit.quad([m - r, h, 0], [m + r, h, 0], [m + r, top, 0], [m - r, top, 0], tiles[q.sign > 0 ? 1 : 0]); continue; }
        kit.glow(0.62, () => kit.quad([m - r, h, 0], [m + r, h, 0], [m + r, top, 0], [m - r, top, 0], 'neon', '#d8321c')); const g = q.sign, H = h + BOARD / 2, A = (x, v, z) => [m + g * x, H + v, z]; // 판은 차 쪽(+z)을 보므로 화면 오른쪽 = +x
        kit.glow(1, () => { for (const v of [1, -1]) { const P = [A(-1.3, v * 1.65, 0.08), A(-0.1, v * 1.65, 0.08), A(1.35, 0, 0.08), A(0.15, 0, 0.08)]; kit.quad(...(g * v > 0 ? [P[3], P[2], P[1], P[0]] : P), 'neon', '#fff2dc'); } }); }
      kit.quad([c + w, h, -0.08], [c - w, h, -0.08], [c - w, top, -0.08], [c + w, top, -0.08], 'white', post); out.push((!t.id || t.id === 'main' ? '' : t.id) + (i + 1) + '@' + d + (up ? '' : '낮게') + (k === -q.sign ? '' : '안쪽')); return;
    }
    out.push('없음' + (t.id || '') + (i + 1));
  });
  return out.join(' ');
}
