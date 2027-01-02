// 엠버: 넓은 어깨와 긴 보닛의 근육질 쿠페. 각진 지붕, 덧댄 펜더, 보닛 위 흡입구, 금빛 휠, 깃털처럼 겹친 꼬리 날개. 뒤창 덧살 밑과 두 노즐 사이의 화로에서 플라즈마가 나옴
// 에너지를 쓰면: 꼬리 날개가 깃털 여섯 장으로 부채처럼 펼쳐지고, 보닛 덮개와 앞바퀴 뒤 아가미가 열려 속이 달아오르고, 뒤 노즐 꽃잎이 벌어짐
import * as THREE from 'three';
import { V, lerp, clamp, smooth, poly, grid, both, dye, merge, box, tube, wire, plate, slab, shell, eave, badge, trimMat, CARBON, DARK, GUN, glow, jetMat, jetGeo, makeWheels, rig, morph, pose, repaint } from './carKit.js';
import { lighten } from './carLite.js';

const Z = [2.42, 2.1, 1.72, 1.2, 0.7, 0.1, -0.5, -0.95, -1.6, -2.0, -2.24]; // 칸 뜻은 carVolt.js와 같음
const K = {
  w: [0.88, 1.02, 1.12, 1.13, 1.01, 0.97, 1, 1.14, 1.26, 1.24, 1.13],
  c: [0.5, 0.575, 0.65, 0.72, 0.78, 0.82, 0.85, 0.87, 0.91, 0.97, 1.05],
  v: [0.46, 0.53, 0.61, 0.68, 0.74, 0.79, 0.82, 0.84, 0.88, 0.94, 1.03],
  f: [0.47, 0.62, 0.8, 0.84, 0.845, 0.875, 0.92, 0.98, 1.04, 1.1, 1.17],
  s: [0.41, 0.56, 0.78, 0.805, 0.77, 0.77, 0.81, 0.88, 0.96, 1.0, 1.03],
  n: [0.98, 0.98, 0.98, 0.98, 0.94, 0.91, 0.91, 0.95, 0.985, 0.975, 0.95],
  t: [0, 0, 0, 0.03, 0.08, 0.11, 0.12, 0.07, 0.02, 0.02, 0.02],
  p: [0.87, 0.87, 0.87, 0.87, 0.87, 0.87, 0.87, 0.87, 0.87, 0.87, 0.87],
};
const WH = [{ z: 1.4, y: 0.37, r: 0.37, a: 0.415, x: 0.935, t: 0.3 }, { z: -1.34, y: 0.4, r: 0.4, a: 0.45, x: 1.01, t: 0.42 }];
const sweep = (q, z) => { const a = Math.abs(q); return -0.4 * a * Math.max(0, (z - 1.6) / 0.82) + 0.12 * a ** 3 * smooth(-1.9, -2.24, z); };

/** paint: 차체 색 (없으면 원래 색), lite: 상대용 가벼운 판 (carLite.js) */
export const createEmber = ({ paint, lite } = {}) => lite ? lighten(() => build(paint, true)) : build(paint, false);
function build(paint, lite) {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const P = new THREE.MeshPhysicalMaterial({ color: '#ffffff', vertexColors: true, metalness: 0.5, roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.05, emissive: '#5a0206', emissiveIntensity: 0.45, envMapIntensity: 0.8, side: THREE.DoubleSide });
  const trim = trimMat(), glass = new THREE.MeshPhysicalMaterial({ color: '#120a08', metalness: 0.3, roughness: 0.05, clearcoat: 1, envMapIntensity: 1.4, transparent: true, opacity: 0.68, depthWrite: false, side: THREE.DoubleSide });
  const head = glow('#fff1d6'), tail = glow('#ff2a12'), line = glow('#ff9a2e'), hot = glow('#ff6a14'), MET = '#a3907c', R0 = '#4a0a04'; tail.vertexColors = hot.vertexColors = true;
  const add = (g, m, to = body) => { const o = new THREE.Mesh(Array.isArray(g) ? merge(g) : g, m); to.add(o); return o; };
  const S = shell({ Z, K, wheels: WH, sweep, low: 0.17, lean: 0.75 }), F = S.F, HP = Math.PI / 2;
  const A = new THREE.Color('#c20a16'), B = new THREE.Color('#ff4a0c'), D = new THREE.Color('#2a0206'), q = new THREE.Color(); repaint(paint, [A, B, D], P.emissive); const few = (...l) => lite ? [] : l; // 가벼운 판에서는 뺄 작은 부품
  const tint = (x, y, z, c) => { q.copy(A).lerp(B, 0.85 * smooth(-1.1, -2.2, z - Math.abs(x) * 0.25 + 0.2)).lerp(D, 0.8 * smooth(0.52, 0.18, y)); c.multiply(q); };
  const painted = (l, to) => { const o = new THREE.Mesh(merge(l, tint), P); (to || body).add(o); return o; };

  // ---------- 지붕과 창 (t 0 창턱 → 0.5 지붕 모서리 → 1 가운데) ----------
  const gz = [0.8, 0.3, -0.2, -0.6, -1.1, -1.6, -2.0], gy = poly(gz, [0.8, 0.965, 1.115, 1.12, 1.075, 1.035, 0.995]), gb = poly(gz, [0.62, 0.76, 0.8, 0.79, 0.72, 0.62, 0.5]), gr = poly(gz, [0.52, 0.57, 0.58, 0.56, 0.5, 0.44, 0.38]);
  const cab = (z, t, k = 0) => { const b = F.c(z) - 0.09, h = gy(z) - b, wb = gb(z), wr = gr(z); let x, y; if (t < 0.5) { const u = t * 2; x = lerp(wb, wr, u) + 0.008 * Math.sin(u * Math.PI); y = b + h * 0.86 * u; } else { const u = (t - 0.5) * 2; x = wr * (1 - u); y = b + h * (0.86 + 0.14 * (u < 0.38 ? u / 0.38 * 0.86 : lerp(0.86, 1, (u - 0.38) / 0.62))); } return [x + k * (t < 0.55 ? 1 : 0.2), y + k, z]; };
  const sheet = (z0, z1, t0, t1, k = 0, n = 24, m = 8) => both(grid(n, m, (i, j) => { const f = (v) => typeof v === 'function' ? v(i) : v; return cab(lerp(z0, z1, i), lerp(f(t0), f(t1), j), k); }));
  const winTop = (i) => 0.44 - 0.3 * Math.max(0, (i - 0.72) / 0.28) ** 1.6, sill = (i) => 0.13 + 0.0 * i;
  add([...sheet(0.77, -0.05, 0.555, 1, 0, 20, 8), ...sheet(0.5, -0.98, sill, winTop, 0, 30, 5), ...sheet(-0.76, -1.5, 0.56, 1, 0, 18, 8)], glass);
  painted([
    ...S.skin((z, x) => z < 0.5 && z > -0.95 && Math.abs(x) < gb(z) * 0.9),
    ...sheet(0.79, -1.98, 0.44, 0.56, 0.004, 50, 4), ...sheet(-0.05, -0.76, 0.555, 1, 0.003, 16, 8), ...sheet(-1.5, -1.98, 0.55, 1, 0.002, 8, 8), ...sheet(0.79, -1.98, 0, 0.135, 0.003, 50, 2),
    ...both(grid(16, 6, (i, j) => cab(lerp(-0.7, -1.98, i), lerp(i < 0.24 ? winTop((lerp(-0.7, -1.98, i) - 0.5) / -1.48) : 0.13, 0.45, j), 0.003))), // 뒤 기둥
    ...both(grid(18, 5, (i, j) => { const u = i, p = S.top(2.415, u); return [p[0], p[1] - lerp(0.03, 0.075, smooth(0.25, 0.6, u)) * j, p[2] + 0.004]; })), S.cap(-2.23, 0.78, 0.0), // 앞 눈썹, 꼬리 위판
    ...both(grid(10, 6, (i, j) => { const p = S.side(lerp(2.415, 2.1, i), lerp(0.55, 1, j), 0.0); return [p[0], p[1], p[2]]; })),
  ]);
  const BL = (n) => (n ? [[-2.26, 0.0], [-2.72, 0.145]] : [[-1.86, -0.01], [-2.3, 0.045], [-2.72, 0.155]]).flatMap((p, k, l) => k ? [-1, -0.5, 0.5].map((a, m) => grid(6, 1, (i, j) => { const x = lerp(a, [-0.5, 0.5, 1][m], i) * 1.06, q = l[k - 1], e = Math.max(0, Math.abs(x) - 0.53); return [x, lerp(topAt(Math.abs(x)), topAt(0.85), 0.825) + lerp(q[1], p[1], j) + e * 0.06, lerp(q[0], p[0], j) + 0.3 * e * j * (k === l.length - 1 ? 1 : 0)]; })) : []); // 꼬리 끝 칼날: 윗면 두 장과 아랫면, 만나는 곳이 날
  const claw = (x, r = 0.02, d = 0, y0 = 0.5) => wire([tail3(x - 0.02, 0.775, d), tail3(x + 0.06, 0.655, d), tail3(x - 0.05, y0, d)], r, 5), claws = (r, d) => [0.62, 0.78, 0.94].map((x) => claw(x + 0.012, r, -d, 0.48, 10));
  const face = (x, y, d = 0) => { const a = Math.abs(x) / 0.88; return [x, y, 2.42 - 0.4 * a - 0.75 * (0.42 - y) + d]; }, tail3 = (x, y, d = 0) => [x, y, -2.24 + 0.12 * (Math.abs(x) / 1.08) ** 3 - d];
  const topAt = (x) => S.topY(-2.1, x), WALL = (x, y, d = 0) => { const a = Math.abs(x), t = topAt(a) + 0.097 * (1 - Math.min(1, a / 1.05) ** 5); return [x, y, lerp(-2.3, -2.235, clamp((t - y) / (t - 0.8), 0, 1)) + 0.1 * (a / 1.08) ** 3 - d]; };
  add([
    // 실내
    ...(lite ? [] : [
    dye('#100c0c', grid(20, 10, (i, j) => { const a = Math.PI * (1 + j), z = lerp(0.62, -0.95, i); return [Math.cos(a) * gb(z) * 0.95, F.v(z) + 0.03 + Math.sin(a) * 0.42, z]; })), dye('#17100f', box(1.3, 0.12, 0.3, 0, 0.79, 0.4, 0.35)),
    dye('#7a1016', both([box(0.4, 0.56, 0.1, 0.33, 0.78, -0.42, -0.22), box(0.42, 0.09, 0.42, 0.33, 0.53, -0.14), box(0.2, 0.15, 0.08, 0.33, 1.03, -0.5, -0.15)])),
    dye('#2a2020', new THREE.SphereGeometry(0.18, 12, 8).scale(1.05, 1.15, 0.75).translate(-0.33, 0.78, -0.28)), dye('#ffb52e', new THREE.SphereGeometry(0.118, 18, 12).scale(1, 1.05, 1.12).translate(-0.33, 0.925, -0.29)), dye('#0a0606', new THREE.SphereGeometry(0.121, 14, 6, 0, Math.PI, 1.25, 0.6).scale(1, 1.05, 1.12).translate(-0.33, 0.925, -0.288)), dye('#0c0a0a', new THREE.TorusGeometry(0.14, 0.019, 6, 20).rotateX(-0.35).translate(-0.33, 0.83, 0.16)),
    dye('#2a2020', tube([[-0.16, 0.86, -0.25], [-0.1, 0.74, -0.06], [-0.22, 0.84, 0.13]], 0.042, 10, 6), tube([[-0.5, 0.86, -0.25], [-0.57, 0.74, -0.06], [-0.44, 0.84, 0.13]], 0.042, 10, 6)),
    ]),
    // 카본: 앞판, 옆 치마, 바람길, 바퀴 테두리, 거울, 창틀, 뒤창 덧살
    dye(CARBON,
      plate([[0, 2.5], [0.7, 2.2], [1.0, 2.02], [1.17, 1.86], [1.1, 1.82], [-1.1, 1.82], [-1.17, 1.86], [-1.0, 2.02], [-0.7, 2.2]], 0.085, 0.016, 0.006), both(slab([[2.02, 0.1], [1.88, 0.33], [1.82, 0.35], [1.83, 0.1]], 1.12, 0.016)), both(plate([[0.98, 0.94], [1.12, 0.7], [1.16, -0.7], [1.2, -0.84], [0.9, -0.84]], 0.085, 0.055)),
      few(S.flares(0.1, 0.05)), BL(1),
      plate([[-0.9, 2.1], [0.9, 2.1], [0.9, -1.9], [-0.9, -1.9]], 0.12, 0.03, 0.01), grid(6, 10, (i, j) => [lerp(-1.0, 1.0, j), lerp(0.14, 0.36, i ** 1.3), lerp(-1.85, -2.38, i)]),
      [-0.9, -0.56, 0.56, 0.9].map((x) => slab([[-1.9, 0.11], [-2.34, 0.125], [-2.43, 0.2], [-2.41, 0.37], [-1.9, 0.2]], x, 0.03)),
      few(both(slab([[-1.95, 0.11], [-2.34, 0.125], [-2.42, 0.2], [-2.4, 0.36], [-1.95, 0.2]], 0.22, 0.024)), both(grid(8, 3, (i, j) => { const k = Math.round(j * 3); return [1.02 * i, 0.155 + (k > 1 ? 0.018 : 0), -2.4 + 0.05 * i * i + (k === 0 || k === 3 ? 0.1 : 0)]; })),
        // 램프 처마와 뒷판 가로 홈 둘레
        eave(Array.from({ length: 15 }, (_, i) => tail3((i / 7 - 1) * 1.02, 0.8)), 0.022, 0.06, 0.06, 0.014), both(claws(0.03, 0.028))),
      few(box(0.3, 0.05, 0.12, 0, 0.265, -2.35)), // 안개등 받침
      // 보닛 위 흡입구
      few(slab([[1.36, 0.69], [1.3, 0.785], [1.24, 0.805], [0.94, 0.83], [0.74, 0.815], [0.74, 0.74]], 0, 0.33, 0.014)),
      both(tube(Array.from({ length: 14 }, (_, i) => V(...cab(lerp(0.5, -0.98, i / 13), winTop(i / 13), 0.004))), 0.008, 40, 5)), both(tube(Array.from({ length: 14 }, (_, i) => V(...cab(lerp(0.54, -0.98, i / 13), 0.13, 0.004))), 0.008, 40, 5)),
      [0, 1, 2, 3].map((i) => { const z = -0.9 - i * 0.16, w = gr(z) * 0.9; return box(w * 2, 0.014, 0.13, 0, gy(z) + 0.022, z, 0.02); }),
      plate([[-0.22, 0.2], [0.22, 0.2], [0.17, -0.24], [-0.17, -0.24]], 0, 0.0, 0.004).translate(0, 1.0, 1.0).scale(1, 0.0001, 1).translate(0, 0.2, 0)),
    dye(DARK, S.wells(), few(S.liner()), S.cap(2.4, 0.16, -0.12), S.cap(-2.2, 0.3, 0.14), box(1.36, 0.36, 0.86, 0, 0.35, 1.4), box(1.4, 0.54, 0.9, 0, 0.46, -1.34), both(S.decal(1.28, 0.92, 0.3, 0.52, 0.002)), both(S.sideDecal(0.86, 0.44, 0.16, 0.66, 0.002)), both(S.sideDecal(-1.82, -2.13, (i) => 0.24 + 0.1 * i, 0.7, 0.004)), both(S.sideDecal(-0.3, -0.82, (i) => 0.5 - 0.3 * i, 0.72, 0.004))),
    few(dye(DARK, box(0.27, 0.075, 0.02, 0, 0.745, 1.345), both(grid(10, 2, (i, j) => WALL(0.62 * i, lerp(0.985, 0.885, j), 0.006)))),
      dye(GUN, wire([[0.145, 0.71, 1.372], [0.145, 0.785, 1.325], [-0.145, 0.785, 1.325], [-0.145, 0.71, 1.372]], 0.008, 5), both(wire([WALL(0, 0.992, 0.012), WALL(0.3, 0.992, 0.012), WALL(0.63, 0.992, 0.012), WALL(0.6, 0.878, 0.012), WALL(0.3, 0.878, 0.012), WALL(0, 0.878, 0.012)], 0.006, 5)), both(S.sideLine([[-0.3, 0.5], [-0.56, 0.34], [-0.82, 0.19]], 0.011, 0.01, 10)), both(S.sideLine([[-0.44, 0.1], [-0.52, 0.1], [-0.6, 0.1]], 0.009, 0.014, 5)), [1.4, -1.34].flatMap((z, n) => both(Array.from({ length: 7 }, (_, i) => { const w = WH[n], a = 0.35 + i * 0.4, r = w.a + 0.05, y = w.y + Math.sin(a) * r, q = z + Math.cos(a) * r; return new THREE.SphereGeometry(0.011, 6, 4).translate(S.sideX(q, Math.min(y, F.s(q))) + 0.045, Math.min(y, F.s(q)), q); })))),
      // 두 노즐 사이 화로: 금속 테, 세로 살, 양쪽 노즐로 가는 굵은 관, 둘레 틀
      dye(MET, badge('EMBER', 0.907, 0.05, 0.1, (x) => WALL(x, 0.93, 0.014)[2], 0.007), new THREE.TorusGeometry(0.082, 0.014, 6, 20).translate(0, 0.54, -2.25), both([new THREE.TorusGeometry(0.122, 0.011, 6, 20).translate(0.27, 0.54, -2.23), tube([[0.07, 0.6, -2.16], [0.13, 0.66, -2.14], [0.22, 0.65, -2.1]], 0.026, 8, 7), tube([[0.07, 0.48, -2.16], [0.13, 0.42, -2.14], [0.22, 0.43, -2.1]], 0.026, 8, 7)])),
      dye('#5d6fa8', both(new THREE.CylinderGeometry(0.128, 0.127, 0.03, 20, 1, true).rotateX(HP).translate(0.27, 0.54, -2.285))),
      dye('#0e1014', [-0.045, -0.015, 0.015, 0.045].map((x) => box(0.008, 0.15, 0.012, x, 0.54, -2.25)), tube([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16].map((i) => { const a = i / 16 * 6.2832, c = Math.cos(a), q = Math.sin(a); return tail3(Math.sign(c) * Math.abs(c) ** 0.55 * 0.47, 0.545 + Math.sign(q) * Math.abs(q) ** 0.7 * 0.17, -0.02); }), 0.02, 48, 6)),
      // 어깨 도랑의 쇠 마디와 끝 분출구
      dye(MET, both([0, 1, 2, 3].map((i) => S.decal(-0.96 - i * 0.32, -1.0 - i * 0.32, 0.455, 0.535, 0.016, 1, 2))), both(wire([[0.5, 0.004], [0.5, 0.05], [0.68, 0.05], [0.68, 0.004], [0.5, 0.004]].map(([x, y]) => WALL(x, 1.03 + y, 0.014)), 0.009, 5))), dye(DARK, both(S.decal(-0.92, -2.06, 0.46, 0.53, 0.004, 24, 1)))),
    // 줄무늬: 보닛·지붕·꼬리
    dye('#0b0a0c', both(S.decal(2.4, 0.8, 0.05, 0.19, 0.003, 30, 3)), both(grid(16, 3, (i, j) => cab(lerp(0.0, -0.76, i), lerp(0.97, 0.845, j), 0.007))), both(S.decal(-1.84, -2.23, 0.05, 0.19, 0.005, 8, 3))),
    dye('#f0a42c', both(S.decal(2.4, 0.8, 0.205, 0.222, 0.0035, 30, 1)), both(grid(16, 1, (i, j) => cab(lerp(0.0, -0.76, i), lerp(0.83, 0.815, j), 0.0075))), both(S.decal(-1.84, -2.23, 0.205, 0.222, 0.0055, 8, 1))),
    lite ? [] : dye('#1c1214', S.sideLine([[0.42, 0.02], [0.36, 0.35], [0.38, 0.8]], 0.0045, 0.003), S.sideLine([[-0.62, 0.02], [-0.66, 0.3], [-0.4, 0.8]], 0.0045, 0.003), S.topLine([[0.84, 0.03], [0.84, 0.3], [0.9, 0.62]], 0.004, 0.001)),
    // 앞 그물과 아래 바람 구멍
    lite ? [] : dye('#24262c', [0.21, 0.26, 0.31, 0.36, 0.41].map((y) => tube([-0.62, -0.3, 0, 0.3, 0.62].map((x) => V(...face(x, y, -0.07))), 0.007, 16, 4)), [-0.45, -0.3, -0.15, 0, 0.15, 0.3, 0.45].map((x) => box(0.008, 0.24, 0.008, x, 0.31, face(x, 0)[2] - 0.07))),
    dye('#6e6a66', both([0.58, 0.74].map((x) => new THREE.CylinderGeometry(0.058, 0.066, 0.1, 6, 1, true).rotateX(HP).scale(1, 0.52, 1).translate(...face(x, 0.355, -0.03))))), few(0, 1, 2).flatMap((i) => dye(GUN, S.sideLine([[-1.84, 0.36 + i * 0.12], [-1.97, 0.38 + i * 0.11], [-2.1, 0.42 + i * 0.1]], 0.011, 0.014, 8))),
    dye('#8d8478', both([0, 1].map((i) => new THREE.CylinderGeometry(0.045, 0.045, 0.3, 14, 1, true).rotateX(HP).rotateY(0.5).translate(1.06, 0.215, -0.56 - i * 0.14)))), // 옆 배기관
    dye(MET, both(new THREE.CylinderGeometry(0.125, 0.095, 0.24, 20, 1, true).rotateX(HP).translate(0.27, 0.54, -2.18))),
  ], trim);

  // ---------- 불빛: 앞은 깊게 박힌 각진 눈, 뒤는 불꽃 갈기 세 줄 ----------
  add([...both(wire([face(0.42, 0.395, 0.0), face(0.62, 0.45, 0.0), face(0.88, 0.445, 0.0)], 0.0125)), ...both(wire([face(0.88, 0.42, 0.004), face(0.84, 0.31, 0.004), face(0.72, 0.24, 0.004)], 0.01)), ...both([0.58, 0.74].map((x) => new THREE.CylinderGeometry(0.044, 0.044, 0.03, 6).rotateX(HP).scale(1, 0.5, 1).translate(...face(x, 0.355, -0.018)))), ...both(wire([face(0.88, 0.445, 0.0), S.top(2.02, 0.97, 0.01), S.side(1.92, 0.0, 0.012)], 0.014))], head);
  add([...both([claw(0.62, 0.017, 0.006), claw(0.78, 0.017, 0.006), claw(0.94, 0.017, 0.006)]), tube([-0.58, -0.3, 0, 0.3, 0.58].map((x) => V(...tail3(x, 0.785, 0.008))), 0.011, 24, 5), box(0.24, 0.022, 0.012, 0, 0.265, lite ? -2.25 : -2.415),
    ...few(...dye(R0, both([0.7, 0.86].map((x) => claw(x + 0.01, 0.012, -0.05, 0.5, 10)))))], tail);
  add([...both(tube(Array.from({ length: 14 }, (_, i) => S.side(lerp(-0.34, -0.8, i / 13), lerp(0.49, 0.2, i / 13), 0.007)), 0.007, 24, 5)), ...both(tube([[1.1, 0.125, 0.72], [1.17, 0.125, -0.7]], 0.008, 8, 5)), ...both(new THREE.TorusGeometry(0.118, 0.009, 5, 28).translate(0.27, 0.54, -2.305)), box(0.3, 0.05, 0.006, -0.33, 0.885, 0.3, -0.45), ...few(...S.topLine([[-0.94, 0.495], [-1.5, 0.495], [-2.05, 0.495]], 0.0085, 0.008, 24), ...both(box(0.14, 0.014, 0.006, ...WALL(0.59, 1.057, 0.014))))], line);

  // ---------- 달아오르는 속: 보닛 구멍, 아가미, 브레이크 ----------
  // 뒤창 덧살 밑은 숯불처럼 얼룩지고 가장자리로 갈수록 어둡게
  const ash = (x, y, z, c) => { if (y < 0.64) return; c.multiplyScalar(z > 0.5 ? 0.25 + 0.75 * Math.max(0, 1 - (Math.abs(z - 1.08) / 0.19) ** 2) * (0.6 + 0.4 * Math.sin(x * 40 + z * 30)) : 0.06 + 0.5 * Math.max(0, 1 - (x / 0.52) ** 2) * (0.45 + 0.55 * Math.sin(x * 19 + z * 13) * Math.sin(x * 7 - z * 23)) ** 2); };
  const core = add(merge([...both(S.decal(1.26, 0.94, 0.32, 0.5, 0.006, 8, 4)), ...both(S.sideDecal(0.84, 0.46, 0.18, 0.64, 0.005, 8, 4)), ...few(grid(16, 20, (i, j) => { const z = lerp(-0.86, -1.44, i), w = gr(z) * 0.84; return [lerp(-w, w, j), gy(z) + 0.01, z]; }), new THREE.CircleGeometry(0.08, 18).rotateY(Math.PI).translate(0, 0.54, -2.235), box(0.24, 0.012, 0.006, 0, 0.732, 1.37))], ash), hot);
  const open = morph((k) => [-1, 1].flatMap((s) => [
    (() => { const a = S.top(1.27, 0.41); return pose(grid(6, 6, (i, j) => { const p = S.top(lerp(1.28, 0.92, i), lerp(0.295, 0.525, j), 0.012); return [s * (p[0] - a[0]), p[1] - a[1] - 0.012, p[2] - 1.28]; }), [s * a[0], a[1] + 0.012, 1.28], [0.5 * k, 0, 0]); })(),
    ...[0, 1, 2].map((n) => { const z = 0.86 - n * 0.14, a = S.side(z, 0.4); return pose(grid(6, 6, (i, j) => { const p = S.side(z - 0.135 * i, S.snap(lerp(0.13, 0.69, j), [1 / 3, 2 / 3], 0.1), 0.014); return [s * (p[0] - a[0]), p[1], p[2] - z]; }), [s * a[0], 0, z], [0, -s * 0.62 * k, 0]); })]), P, tint); body.add(open);

  // ---------- 꼬리 날개 = 겹친 깃털 (한쪽 세 장) ----------
  add([...dye(CARBON, ...(lite ? [plate([[-0.42, -1.98], [0.42, -1.98], [0.47, -2.34], [-0.47, -2.34]], 1.085, 0.06, 0.016)] : [grid(14, 12, (i, j) => { const x = lerp(-0.5, 0.5, i), a = j * 6.2832, c = Math.cos(a); return [x, 1.115 - 0.02 * c + 0.018 * Math.sin(a) * (1 + 0.5 * c) + 0.02 * Math.abs(x), -2.16 + 0.19 * c]; })]), both(slab([[-1.86, 0.96], [-2.06, 1.1], [-2.24, 1.11], [-2.16, 0.96]], 0.27, 0.022))), ...few(...dye(GUN, both(new THREE.CylinderGeometry(0.038, 0.044, 0.075, 12).translate(0.37, 1.125, -2.13)), box(0.94, 0.03, 0.008, 0, 1.147, -2.345)))], trim);
  const feather = (s, L, w) => grid(18, 5, (i, j) => { const c = (j - 0.5) * w * (1 - 0.72 * i ** 2.2) * (i < 0.06 ? 0.7 : 1); return [s * L * i, 0.05 * Math.sin(i * 2.4) - 0.03 * i + 0.012 * Math.cos((j - 0.5) * 3) - (lite ? 0 : 0.034 * smooth(0.75, 1, j) * (1 - i * 0.6)), -c - 0.16 * i * i]; });
  const fan = (k, s, i, g) => pose(g, [s * 0.34, 1.15 + i * 0.016, -2.12 - i * 0.015], [0, s * (0.1 + (0.2 + 0.4 * i) * k), s * (0.06 + (0.2 + 0.11 * (2 - i)) * k)], 1 + 0.12 * k), six = (fn) => [-1, 1].flatMap((s) => [0, 1, 2].map((i) => fn(s, i, 0.86 - i * 0.1, 0.3 - i * 0.03)));
  const feathers = [morph((k) => six((s, i, L, w) => fan(k, s, i, feather(s, L, w))), P, tint), morph((k) => six((s, i, L, w) => fan(k, s, i, tube(Array.from({ length: 10 }, (_, n) => { const u = n / 9, c = -0.5 * w * (1 - 0.72 * u ** 2.2); return V(s * L * u, 0.05 * Math.sin(u * 2.4) - 0.03 * u + 0.006, c - 0.16 * u * u); }), 0.0065, 18, 5))), line)]; body.add(...feathers);
  // 꼬리 끝이 위로 말린 차체
  painted([...BL(0), grid(44, 5, (i, j) => { const x = lerp(-1.02, 1.02, i), e = 1 - Math.abs(i * 2 - 1) ** 5, z = lerp(-1.93, -2.3, j), y = topAt(Math.abs(x)); return [x, y + (0.012 + 0.085 * j ** 1.6) * e, z + 0.1 * (Math.abs(x) / 1.08) ** 3]; }), grid(44, 2, (i, j) => { const x = lerp(-1.02, 1.02, i), e = 1 - Math.abs(i * 2 - 1) ** 5; return [x, lerp(topAt(Math.abs(x)) + 0.097 * e, 0.8, j), lerp(-2.3, -2.235, j) + 0.1 * (Math.abs(x) / 1.08) ** 3]; })]);
  // ---------- 뒤 노즐 꽃잎 ----------
  const petalG = new THREE.Group(); petalG.position.set(0, 0.54, -2.29); body.add(petalG); add([...dye('#4a423c', both(Array.from({ length: 10 }, (_, i) => grid(4, 2, (u, v) => { const a = (i + 0.08 + v * 0.84) / 10 * 6.2832, r = 0.118 + 0.05 * u; return [0.27 + Math.cos(a) * r, Math.sin(a) * r, -0.17 * u]; }))))], trim, petalG);
  const jm = jetMat('#ffab2e', false), jets = [-1, 1].map((s) => { const o = add(jetGeo(0.105, 16), jm); o.position.set(s * 0.27, 0.54, -2.28); return o; });
  for (const s of [-1, 1]) { const o = add(jetGeo(0.04, 10), jm); o.position.set(s * 1.1, 0.215, -0.74); o.rotation.y = -s * 0.5 + Math.PI * 0; jets.push(o); }

  const wheels = makeWheels(body, WH, { trim, line, n: 6, lean: 0, dish: 0.13, spoke: [[0.1, 0.1], [0.42, 0.055], [0.7, 0.07], [0.98, 0.15]], rim: '#d8952c', rimDark: '#1c1512', caliper: '#e01a1a', mark: '#ff6a1c' });
  const C0 = P.color.clone(), C1 = new THREE.Color('#d8a49a'), H0 = new THREE.Color('#3a0c04'), c = new THREE.Color();
  return rig({
    paint: P, root, body, wheels, line, jet: jm, jets, jetLen: 0.85, rise: 7, fall: 4,
    pose(o, k, v, dt, t, [a, b, d]) { // a 깃털 날개, b 열리는 덮개와 노즐 꽃잎, d 낮아지는 차체
      body.position.y = -0.02 * d; body.rotation.x = -0.012 * d;
      for (const m of feathers) m.morphTargetInfluences[0] = a; open.morphTargetInfluences[0] = b; petalG.scale.z = 0.55 + 0.55 * b;
      hot.color.copy(H0).lerp(jm.uniforms.c.value, k).multiplyScalar(1 + (0.5 + 0.15 * Math.sin(t * 23)) * k); P.color.lerpColors(C0, C1, k); P.emissiveIntensity = 0.45 * (1 - 0.4 * k);
      line.color.copy(c.setHSL(0.065 + 0.015 * Math.sin(t * 2.1), 1, 0.55)).lerp(jm.uniforms.c.value, k).multiplyScalar(0.95 + 0.8 * k);
    },
  });
}
