// 노을 해안 땅: 해안선(폴리선)에서 안쪽으로 올라가는 땅 + 길 높이에 맞춰 다듬기. 지도 좌표 E = -x(동쪽), N = z(북쪽)
import * as THREE from 'three';
import { clamp, lerp } from './core.js';
import { AT } from './coastCourse.js';

export const SEA = 0;
export const noise = (() => { const h = (x, y) => { let t = Math.imul(x, 374761393) ^ Math.imul(y, 668265263); t = Math.imul(t ^ (t >>> 13), 1274126177); return ((t ^ (t >>> 16)) >>> 0) / 4294967296; }; return (x, y) => { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v); return lerp(lerp(h(i, j), h(i + 1, j), a), lerp(h(i, j + 1), h(i + 1, j + 1), a), b); }; })();
export const sst = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
/** 기울지 않은 길 기준 위치 */
export const flat = (t, s, x, y = 0, out = new THREE.Vector3()) => { const f = t.frame(s), l = Math.hypot(f.t.x, f.t.z); return out.set(f.p.x - f.t.z / l * x, y, f.p.z + f.t.x / l * x); };
export const yaw = (t, s) => { const f = t.frame(s).t; return Math.atan2(f.x, f.z); };

/** 큰길이 어떤 곳을 지나는지 */
export const ZONE = { br0: AT('br1', 64), br1: AT('mouth', 18), tun0: AT('mouth', 120), tun1: AT('exit', 70), town0: AT('vil', -90), town1: AT('br1', 20), quay: AT('exit', 150), beach: AT('beach', -60) };
export const zone = (s) => s < ZONE.town0 ? 'hill' : s < ZONE.br0 ? 'town' : s < ZONE.br1 ? 'bridge' : s < ZONE.tun0 ? 'cape' : s < ZONE.tun1 ? 'cave' : s < ZONE.quay ? 'cape' : s < ZONE.beach ? 'harbor' : 'beach';

export function buildLand(net) {
  const main = net.main, S = (s, x) => { const p = flat(main, s, x); return [-p.x, p.z]; }, on = AT, bm = (tag, len, d) => on(tag, 0) + len + d;
  // 해안선: 북 → 남, 진행 방향의 왼쪽(동쪽)이 땅
  const coast = [[-420, 1700], [-210, 1100], [-150, 620], S(262, -84), S(190, -62), S(120, -72), S(20, -58), [-36, -130], [20, -230], [110, -350], S(bm('vis', 300, 54), 86), S(on('low', -50), 100), S(on('low', 60), 84), S(on('low', 260), 92), S(on('br1', 40), 64), S(on('br1', 74), 0), S(on('br1', 40), -60), S(on('br1', -40), -90), [425, -985], [510, -1112], [410, -1252], [212, -1285], S(on('mouth', 60), -62), S(on('mouth', 14), 0), S(on('mouth', 50), 52), S(on('in', -60), 52), S(on('in', 30), 32), S(on('in', 90), 27), S(on('in', 205), 27), S(on('in', 240), 48), S(on('cave', 20), 60), S(on('cave', 130), 78), S(on('cave', 220), 66), S(on('exit', 100), 66), S(on('exit', 190), 78), S(on('quay', -50), 62), S(on('quay', 10), 23), S(on('quay2', 190), 23), S(on('mole', -62), 52), S(on('mole', -10), 30), S(on('mole', 370), 25), S(on('beach', -150), 30), S(on('beach', -36), 40), S(on('beach', 40), 62), S(on('beach2', 130), 62), S(on('fin', -30), 60), S(on('fin', 200), 58), S(on('fin', 400), 70), S(main.length, 150), [S(main.length, 0)[0] - 190, S(main.length, 0)[1] + 40], [S(main.length, 0)[0] - 170, S(main.length, 0)[1] - 190], [-260, -2900], [-240, -3900]];
  const inside = (x, y) => { let c = false; const q = [...coast, [9000, -3900], [9000, 1700]]; for (let i = 0, j = q.length - 1; i < q.length; j = i++) if ((q[i][1] > y) !== (q[j][1] > y) && x < (q[j][0] - q[i][0]) * (y - q[i][1]) / (q[j][1] - q[i][1]) + q[i][0]) c = !c; return c; };
  // 64 m 칸마다 가까울 수 있는 해안선 토막만 남겨 둠 (답은 전부 재는 것과 같음)
  const segs = new Map(), all = coast.slice(1).map((_, i) => i + 1), cellSegs = (x, y) => { const i = Math.floor(x / 64), j = Math.floor(y / 64), k = (i + 999) * 2000 + j + 999; let l = segs.get(k); if (!l) { const cx = i * 64 + 32, cy = j * 64 + 32, d = all.map((q) => dist(cx, cy, [q])), m = Math.min(...d) + 92; segs.set(k, l = all.filter((_, n) => d[n] <= m)); } return l; };
  const dist = (x, y, list = cellSegs(x, y)) => { let b = 1e18; for (const i of list) { const [ax, ay] = coast[i - 1], [bx, by] = coast[i], dx = bx - ax, dy = by - ay, t = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy), 0, 1), d = (ax + dx * t - x) ** 2 + (ay + dy * t - y) ** 2; if (d < b) b = d; } return Math.sqrt(b); };
  // 위도마다: [N, 절벽 폭, 절벽 높이, 안쪽 기울기]
  const PROF = [[1100, 26, 58, 0.1], [100, 22, 60, 0.07], [-200, 34, 46, 0.1], [-400, 120, 20, 0.17], [-770, 70, 18, 0.17], [-980, 60, 10, 0.2], [-1200, 50, 20, 0.24], [-1320, 26, 52, 0.12], [-1720, 24, 56, 0.1], [-1840, 46, 20, 0.14], [-1980, 20, 5, 0.1], [-2240, 22, 5, 0.08], [-2345, 70, 5, 0.05], [-3900, 80, 6, 0.12]];
  const prof = (n) => { let i = 1; while (i < PROF.length - 1 && PROF[i][0] > n) i++; const a = PROF[i - 1], b = PROF[i], k = clamp((a[0] - n) / (a[0] - b[0]), 0, 1); return [1, 2, 3].map((j) => lerp(a[j], b[j], k)); };
  const base = (e, n) => {
    const d = dist(e, n), land = inside(e, n); if (!land) return -Math.min(26, 0.6 + d * 0.16);
    const [run, H, sl] = prof(n), w = noise(e / 70, n / 70), cliff = H / run > 0.9;
    return H * (cliff ? sst(-2, run * (0.75 + 0.5 * w), d) : clamp(d / run, 0, 1) ** 1.2) + Math.max(0, d - run) * sl + Math.max(0, d - 420) * 0.22 + (noise(e / 130 + 7, n / 130) - 0.5) * Math.min(26, d * 0.12) + (noise(e / 34, n / 34 + 3) - 0.5) * Math.min(5, d * 0.05);
  };
  const close = (p) => { let d = 1e18, s = 0; main.P.forEach((q, i) => { const e = (q.x - p.x) ** 2 + (q.z - p.z) ** 2; if (e < d) { d = e; s = i * 2; } }); return { s, d: Math.sqrt(d) }; };
  // 길 표본: 땅에 붙은 큰길은 땅을 끌어당기고, 모든 길은 땅이 길 위로 올라오지 못하게 함
  const C = 64, hash = new Map(), put = (o) => { const k = Math.floor(o.x / C) + ',' + Math.floor(o.z / C); (hash.get(k) || hash.set(k, []).get(k)).push(o); };
  for (const t of net.roads) for (let s = 0; s <= t.length; s += 8) { const f = t.frame(s), side = t !== main, m = side ? close(f.p) : { s }, z = zone(m.s), g = side ? t.id === 'roof' || t.id === 'ledge' : z !== 'bridge'; if (z === 'cave' || side && !g && m.d < main.W + t.W + 6) continue; put({ x: f.p.x, z: f.p.z, y: t.height(s), W: t.W, g, r: f.r.y * t.W }); }
  const memo = new Map(), near = (x, z, r) => { const key = Math.floor(x / C) * 4096 + Math.floor(z / C), hit = memo.get(key); if (hit) return hit; const o = []; memo.set(key, o); const n = Math.ceil(r / C), i = Math.floor(x / C), j = Math.floor(z / C); for (let a = -n; a <= n; a++) for (let b = -n; b <= n; b++) { const q = hash.get((i + a) + ',' + (j + b)); if (q) o.push(...q); } return o; };
  const CELL = 12, X0 = -1750, X1 = 560, Z0 = -2960, Z1 = 1010, NX = Math.ceil((X1 - X0) / CELL), NZ = Math.ceil((Z1 - Z0) / CELL), H = new Float32Array((NX + 1) * (NZ + 1));
  const shape = (x, z) => {
    let h = base(-x, z), w = 0, y = 0, cap = 1e9, k = 0; const q = near(x, z, 110);
    for (const o of q) { const ux = o.x - x, uz = o.z - z, d2 = ux * ux + uz * uz; if (d2 > 11664) continue; const d = Math.sqrt(d2), e = Math.max(0, d - o.W - 2.5) + Math.max(0, d - 70) * 3; cap = Math.min(cap, o.y - Math.abs(o.r) - (o.g ? 0.9 : 7) + e * (o.g ? 0.62 : 1.4)); if (o.g) { const u = 1 / (1 + (d / 9) ** 4); w += u; y += u * (o.y - 1.1 - Math.abs(o.r)); k = Math.max(k, 1 - sst(o.W + 5, h < 1 ? o.W + 17 : o.W + 62, d)); } }
    if (w) h = lerp(h, y / w, k); return Math.min(h, cap);
  };
  for (let j = 0; j <= NZ; j++) for (let i = 0; i <= NX; i++) H[j * (NX + 1) + i] = shape(X0 + i * CELL, Z0 + j * CELL);
  const gy = (x, z) => { const u = clamp((x - X0) / CELL, 0, NX - 0.001), v = clamp((z - Z0) / CELL, 0, NZ - 0.001), i = Math.floor(u), j = Math.floor(v), a = j * (NX + 1) + i; return lerp(lerp(H[a], H[a + 1], u - i), lerp(H[a + NX + 1], H[a + NX + 2], u - i), v - j); };
  return { gy, H, X0, Z0, X1, Z1, NX, NZ, CELL, coast, base };
}
