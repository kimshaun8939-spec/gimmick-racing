// 볼트: 낮고 길고 날 선 롱테일. 물방울 조종석, 등지느러미, 꺾쇠 모양 불빛. 조종석 뒤 양옆의 에너지 통 → 뒷판 위 분출구로 플라즈마가 나옴
// 에너지를 쓰면: 꼬리가 뒤로 길어지고, 등지느러미가 둘로 갈라져 눕고, 어깨 뒤 칼날 세 쌍이 옆으로 펼쳐지고, 뒷날개가 납작해짐
import * as THREE from 'three';
import { V, lerp, smooth, poly, grid, both, dye, merge, box, tube, wire, plate, slab, shell, eave, trimMat, CARBON, DARK, GUN, glow, jetMat, jetGeo, makeWheels, rig, morph, pose, repaint } from './carKit.js';
import { lighten } from './carLite.js';

const Z = [2.85, 2.25, 1.68, 1.25, 0.8, 0.2, -0.5, -1.1, -1.6, -2.1, -2.5]; // 줄마다 꺾이는 곳. w 반폭, c 가운데, v 골, f 능선, s 어깨, n 아래 폭 비율, t 옆면이 패인 깊이, p 능선 자리
const K = {
  w: [0.5, 0.84, 1, 1.02, 0.97, 0.92, 0.94, 1.07, 1.08, 1.05, 0.95],
  c: [0.2, 0.34, 0.46, 0.565, 0.64, 0.69, 0.74, 0.76, 0.75, 0.71, 0.67],
  v: [0.19, 0.31, 0.41, 0.49, 0.55, 0.58, 0.6, 0.62, 0.64, 0.65, 0.65],
  f: [0.195, 0.46, 0.665, 0.73, 0.72, 0.72, 0.78, 0.86, 0.91, 0.96, 1.01],
  s: [0.165, 0.43, 0.65, 0.722, 0.68, 0.63, 0.68, 0.8, 0.83, 0.82, 0.79],
  n: [0.98, 0.98, 0.98, 0.98, 0.93, 0.9, 0.9, 0.96, 0.98, 0.97, 0.95],
  t: [0, 0, 0, 0.02, 0.09, 0.15, 0.19, 0.09, 0.02, 0.02, 0.02],
  p: [0.8, 0.8, 0.82, 0.84, 0.84, 0.84, 0.84, 0.85, 0.87, 0.91, 0.96],
};
const WH = [{ z: 1.45, y: 0.335, r: 0.335, a: 0.376, x: 0.83, t: 0.27 }, { z: -1.4, y: 0.365, r: 0.365, a: 0.41, x: 0.86, t: 0.35 }];
const sweep = (q, z) => { const a = Math.abs(q); return -0.6 * a * Math.max(0, (z - 1.68) / 1.17) + 0.2 * a ** 2.4 * smooth(-1.95, -2.5, z); };

/** paint: 차체 색 (없으면 원래 색), lite: 상대용 가벼운 판 (carLite.js) */
export const createVolt = ({ paint, lite } = {}) => lite ? lighten(() => build(paint, true)) : build(paint, false);
function build(paint, lite) {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const P = new THREE.MeshPhysicalMaterial({ color: '#ffffff', vertexColors: true, metalness: 0.62, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.06, iridescence: 0.35, iridescenceIOR: 1.6, iridescenceThicknessRange: [240, 420], emissive: '#1a0c6e', emissiveIntensity: 0.5, envMapIntensity: 0.8, side: THREE.DoubleSide });
  const trim = trimMat(), glass = new THREE.MeshPhysicalMaterial({ color: '#070b18', metalness: 0.3, roughness: 0.04, clearcoat: 1, envMapIntensity: 1.5, transparent: true, opacity: 0.6, depthWrite: false, side: THREE.DoubleSide });
  const head = glow('#e6f6ff'), tail = glow('#ff2450'); tail.vertexColors = true; const line = glow('#3ad8ff'), SIL = '#8d97aa', R0 = '#4a0614';
  const add = (g, m, to = body) => { const o = new THREE.Mesh(Array.isArray(g) ? merge(g) : g, m); to.add(o); return o; };
  const S = shell({ Z, K, wheels: WH, sweep, low: 0.13 }), F = S.F;
  // 도장: 앞은 전기 파랑, 뒤로 갈수록 보라, 아래는 어둡게
  const A = new THREE.Color('#0f4dff'), B = new THREE.Color('#6a1cf0'), D = new THREE.Color('#0a0a2c'), q = new THREE.Color(); repaint(paint, [A, B, D], P.emissive); const few = (...l) => lite ? [] : l; // 가벼운 판에서는 뺄 작은 부품
  const tint = (x, y, z, c) => { q.copy(A).lerp(B, smooth(1.9, -1.7, z + Math.abs(x) * 0.3)).lerp(D, 0.75 * smooth(0.46, 0.16, y)); c.multiply(q); };
  const painted = (l, to) => { const o = new THREE.Mesh(merge(l, tint), P); (to || body).add(o); return o; };

  // ---------- 조종석 ----------
  const gz = [1.6, 1.0, 0.4, -0.2, -0.8, -1.4, -2.0], gw = poly(gz, [0.05, 0.33, 0.49, 0.53, 0.45, 0.28, 0.05]), gt = poly(gz, [0.52, 0.77, 0.885, 0.97, 0.93, 0.84, 0.74]); // 앞코에서 지붕까지 한 줄로 이어지는 낮은 유리
  const HP = Math.PI / 2, dome = (z, a, k = 1) => { const w = gw(z) * k, b = F.c(z) - 0.2, h = (gt(z) - b) * k, c = Math.sign(HP - a), t = 1 - Math.abs(a / HP - 1), f = t < 0.56 ? t / 0.56 : (t - 0.56) / 0.44; return [c * w * (t < 0.56 ? lerp(1, 0.64, f) : lerp(0.64, 0, f)), b + h * (t < 0.56 ? 0.84 * f : lerp(0.84, 1, f)), z]; }; // 옆 유리와 지붕이 꺾이는 각진 조종석
  const CELL = (k) => { const z = lerp(-1.14, -1.98, k), u = 0.322; const p = S.top(z, u, 0.028); return [p[0], p[1], z]; };
  const gA = (z) => lerp(0.24, 0.42, smooth(-0.1, -1.2, z)); // 지붕 등뼈 반각
  add([grid(44, 30, (i, j) => dome(lerp(1.58, -0.95, i), j * Math.PI))], glass);
  painted([
    ...S.skin((z, x) => z < 0.72 && z > -0.8 && Math.abs(x) < gw(z) * 0.8),
    grid(30, 20, (i, j) => dome(lerp(-0.93, -1.88, i), j * Math.PI, 1.004)), // 조종석 뒤 덮개
    grid(36, 8, (i, j) => { const z = lerp(0.3, -1.0, i); return dome(z, HP + (j * 2 - 1) * gA(z) * smooth(0.3, 0.0, z), 1.014); }), // 지붕 등뼈
    ...both(grid(40, 2, (i, j) => dome(lerp(1.5, -1.0, i), lerp(0.56, 0.7, j) - 0.1 * Math.sin(i * Math.PI), 1.012))), // 옆 기둥
    S.cap(2.845, 0.13), ...both(grid(8, 2, (i, j) => { const p = S.top(-2.5, S.snap(lerp(0.4, 1, i), [0.66], 0.08)); return [p[0], lerp(p[1], Math.min(p[1], 0.7), j), p[2] - 0.004]; })), ...both(slab([[-1.5, 0.85], [-2.1, 0.985], [-2.5, 1.06], [-3.0, 1.25], [-2.74, 0.97], [-2.5, 0.74], [-2.0, 0.8]], 0.93, 0.018, 0.008)), both(slab([[-2.34, 0.3], [-2.47, 0.33], [-2.66, 0.66], [-2.34, 0.75]], lite ? 0.905 : 0.89, lite ? 0.04 : 0.06, 0.012)), ...both(grid(14, 3, (i, j) => { const x = lerp(0.2, 0.9, i); return [x, lerp(0.3, 0.335, j), -2.5 + 0.2 * (x / 0.92) ** 2.4 - 0.02]; })),
  ]);
  const T = (x, y, d = 0) => [x, y, -2.535 + 0.2 * (Math.abs(x) / 0.92) ** 2.4 + d], LP = [T(0, 0.632), T(0.44, 0.632), T(0.6, 0.67), T(0.87, 0.67)];
  // 실내: 통, 의자, 운전자, 핸들, 계기
  add([
    ...(lite ? [] : [
    dye('#0a0c12', grid(20, 10, (i, j) => { const a = Math.PI * (1 + j), z = lerp(0.7, -0.8, i); return [Math.cos(a) * gw(z) * 0.9, F.v(z) + 0.02 + Math.sin(a) * 0.3, z]; })),
    dye('#1b2030', box(0.36, 0.5, 0.1, 0, 0.62, -0.42, -0.3), box(0.38, 0.08, 0.42, 0, 0.4, -0.14), box(0.2, 0.14, 0.09, 0, 0.9, -0.52, -0.2)), dye('#11131a', box(0.58, 0.1, 0.2, 0, 0.64, 0.42, 0.4)),
    dye('#242c44', new THREE.SphereGeometry(0.17, 12, 8).scale(1.05, 1.1, 0.75).translate(0, 0.62, -0.28)), dye('#dfe6f5', new THREE.SphereGeometry(0.115, 18, 12).scale(1, 1.06, 1.15).translate(0, 0.825, -0.3)), dye('#0a0c14', new THREE.SphereGeometry(0.118, 14, 6, 0, Math.PI, 1.25, 0.6).scale(1, 1.05, 1.15).translate(0, 0.825, -0.298)),
    dye('#242c44', both(tube([[0.17, 0.68, -0.24], [0.25, 0.58, -0.06], [0.13, 0.66, 0.16]], 0.04, 10, 6))), dye('#0b0c10', new THREE.TorusGeometry(0.12, 0.018, 6, 20).rotateX(-0.35).translate(0, 0.67, 0.2)),
    ]),
    // ---------- 카본: 앞 칼날, 옆 치마, 바람길, 날개 받침, 거울 ----------
    dye(CARBON,
      plate([[0, 2.97], [0.5, 2.46], [0.88, 2.06], [1.08, 1.84], [0.98, 1.82], [-0.98, 1.82], [-1.08, 1.84], [-0.88, 2.06], [-0.5, 2.46]], 0.075, 0.012, 0.004), both(slab([[2.02, 0.09], [1.86, 0.34], [1.8, 0.36], [1.82, 0.09]], 1.055, 0.014)), both(plate([[0.84, 2.1], [1.04, 1.98], [1.05, 1.86], [0.9, 1.9]], 0.27, 0.01, 0.004)),
      both(plate([[0.8, 1.0], [0.98, 0.72], [1.09, -0.5], [1.12, -0.86], [0.86, -0.92]], 0.075, 0.03)), both(slab([[-0.5, 0.1], [-0.8, 0.3], [-0.92, 0.3], [-0.9, 0.1]], 1.09, 0.016)),
      few(S.lips(0.014, -0.002)), plate([[-0.84, 2.2], [0.84, 2.2], [0.84, -2.0], [-0.84, -2.0]], 0.1, 0.03, 0.01),
      // 디퓨저: 위로 말려 오르는 바닥 + 바닥에 붙은 날 + 아래를 잇는 가로 날
      [-0.8, -0.54, -0.28, 0.28, 0.54, 0.8].map((x) => { const e = Math.abs(x) * 0.13; return slab([[-1.95, 0.1], [-2.48 + e, 0.115], [-2.64 + e, 0.21], [-2.61 + e, 0.35], [-1.95, 0.2]], x, 0.016); }), grid(6, 12, (i, j) => { const x = lerp(-0.9, 0.9, j); return [x, lerp(0.12, 0.35, i ** 1.4), lerp(-1.9, -2.6, i) + 0.13 * Math.abs(x) * i]; }),
      few(both(grid(10, 3, (i, j) => { const x = 0.83 * i, k = Math.round(j * 3); return [x, 0.17 + (k > 1 ? 0.014 : 0) + 0.03 * i * i, -2.6 + 0.13 * x + (k === 0 || k === 3 ? 0.1 : 0)]; })), slab([[-2.3, 0.14], [-2.6, 0.15], [-2.66, 0.2], [-2.66, 0.34], [-2.3, 0.34]], 0, 0.075, 0.01),
        eave(LP, 0.026, 0.05, 0.1, 0.012), eave(LP.map((p) => [-p[0], p[1], p[2]]), 0.026, 0.05, 0.1, 0.012), eave(LP.slice(0, 3), -0.036, 0.035, 0.1, 0.01), eave(LP.slice(0, 3).map((p) => [-p[0], p[1], p[2]]), -0.036, 0.035, 0.1, 0.01)),
      both(slab([[-1.92, 0.68], [-2.14, 0.95], [-2.3, 0.955], [-2.2, 0.66]], 0.46, 0.02)), both(wire([[0.52, 0.6, 0.6], [0.66, 0.77, 0.56], [0.8, 0.79, 0.52]], 0.011, 4)), both(plate([[0.74, 0.6], [1.03, 0.44], [1.0, 0.4], [0.76, 0.47]], 0.782, 0.018, 0.005)),
      both(grid(40, 2, (i, j) => dome(lerp(1.48, -0.95, i), lerp(0.7, 0.735, j) - 0.1 * Math.sin(i * Math.PI), 1.011))),
      few(both(S.decal(2.82, 1.34, 0, (i) => 0.03 + 0.1 * i * i, 0.004, 26, 2)), both(grid(10, 3, (i, j) => { const z = lerp(0.0, -0.66, i); return dome(z, lerp(0.02, 0.16, j), 1.016); }))),
      []),
    dye(DARK, S.wells(), few(S.liner()), S.cap(2.83, 0.13, -0.1), S.cap(-2.48, 0.32, 0.1), box(1.2, 0.28, 0.8, 0, 0.27, 1.45), box(1.3, 0.42, 0.86, 0, 0.36, -1.4), both(S.sideDecal(0.98, -0.78, (i) => 0.34 - 0.2 * i * i, (i) => 0.36 + 0.5 * i ** 1.3, 0.006, 30, 7)), both(S.decal(1.2, 0.86, 0.34, 0.5)), few(both(S.decal(2.16, 1.8, (i) => 0.11 + 0.07 * i, (i) => 0.24 + 0.2 * i, 0.003, 12, 6))), both(S.sideDecal(-1.92, -2.3, (i) => 0.2 + 0.1 * i, 0.72, 0.004)), both(lite ? S.decal(-1.62, -2.12, 0.32, (i) => 0.5 - 0.08 * i) : S.decal(-1.0, -2.2, (i) => 0.235 + 0.02 * i, (i) => 0.4 - 0.01 * i, 0.003))),
    lite ? [] : dye('#232838', both(S.decal(1.02, 0.99, 0.0, 0.62, 0.003, 2, 14)), S.topLine([[0.98, 0.64], [0.4, 0.62], [-0.3, 0.63], [-0.84, 0.62]], 0.0035, 0.001), S.sideLine([[0.56, 0.02], [0.48, 0.3], [0.5, 0.62], [0.34, 0.85]], 0.0035, 0), S.topLine([[-0.95, 0.02], [-0.95, 0.3], [-0.98, 0.62]], 0.0035, 0.001)),
    lite ? [] : dye(GUN, [0, 1, 2].flatMap((i) => S.sideLine([[-1.95, 0.34 + i * 0.13], [-2.12, 0.36 + i * 0.12], [-2.28, 0.4 + i * 0.11]], 0.009, 0.012, 8)), [1.16, 1.08, 1.0, 0.92].flatMap((z) => S.topLine([[z + 0.02, 0.35], [z, 0.42], [z - 0.02, 0.49]], 0.009, 0.01, 8)), S.topLine([[-0.98, 0.24], [-1.6, 0.245], [-2.2, 0.255]], 0.007, 0.004), S.topLine([[-0.98, 0.4], [-1.6, 0.395], [-2.2, 0.39]], 0.007, 0.004),
      S.topLine([[2.18, 0.1], [2.02, 0.3], [1.86, 0.42]], 0.009, 0.008, 10), S.topLine([[1.98, 0.13], [1.84, 0.3], [1.72, 0.42]], 0.009, 0.01, 10)),
    // 뒤 추진구: 육각 나팔 두 겹, 둘레 틀, 가운데 잇는 관
    dye(SIL, both([new THREE.TorusGeometry(0.094, lite ? 0.02 : 0.013, 6, 6).translate(0.17, 0.49, -2.53), new THREE.CylinderGeometry(0.1, 0.06, 0.18, 6, 1, true).rotateX(HP).rotateZ(HP / 3).translate(0.17, 0.49, -2.44)])),
    few(dye(GUN, wire([[0.33, 0.49, -2.52], [0.25, 0.595, -2.53], [-0.25, 0.595, -2.53], [-0.33, 0.49, -2.52], [-0.25, 0.385, -2.53], [0.25, 0.385, -2.53], [0.33, 0.49, -2.52]], 0.011, 6), both([new THREE.TorusGeometry(0.068, 0.007, 5, 6).translate(0.17, 0.49, -2.47), [0, 1, 2].map((i) => tube([[0.36, 0.41 + i * 0.045, -2.47], [0.6, 0.41 + i * 0.045, -2.44], [0.84, 0.42 + i * 0.045, -2.34]], 0.005, 8, 4))])),
      dye('#0e1119', both(new THREE.CylinderGeometry(0.125, 0.115, 0.1, 6, 1, true).rotateX(HP).rotateZ(HP / 3).translate(0.17, 0.49, -2.47)))),
    // 에너지 통: 등뼈 양옆 홈에 누운 관, 은빛 띠, 뒷판 분출구, 뒷모서리 세로 분출구
    few(dye(SIL, both([0, 1, 2, 3, 4].map((i) => { const p = CELL(i / 4); return new THREE.TorusGeometry(0.05, 0.0105, 5, 10).translate(...p); })), both([0, 1].map((i) => new THREE.SphereGeometry(0.05, 10, 6).scale(1, 1, 0.9).translate(...CELL(i * 1.06 - 0.03)))), both(wire([[0.3, 0.655, -2.5], [0.44, 0.655, -2.5], [0.42, 0.7, -2.48], [0.32, 0.7, -2.48], [0.3, 0.655, -2.5]].map(([x, y, z]) => [x, y + 0.012, z - 0.02]), 0.008, 5)), both(wire([[0.89, 0.43, -2.59], [0.89, 0.61, -2.585]], 0.02, 6))),
      dye(GUN, both(tube([CELL(1.05), [0.37, 0.715, -2.14], [0.37, 0.69, -2.3], [0.37, 0.69, -2.47]], 0.022, 12, 6)))),
  ], trim);
  // 어깨의 은빛 번개 무늬
  add([...both(S.decal(-1.02, -1.3, (i) => 0.5 + 0.12 * i, (i) => 0.8 + 0.12 * i, 0.004, 10, 12)), ...both(S.decal(-1.36, -1.44, (i) => 0.5 + 0.04 * i, (i) => 0.84 + 0.04 * i, 0.004, 4, 12))], new THREE.MeshStandardMaterial({ color: '#6f8cff', metalness: 0.7, roughness: 0.25, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1 }));

  // ---------- 등지느러미 (쓸 때 둘로 갈라짐), 뒷날개 ----------
  const finG = [-1, 1].map((s) => { const g = new THREE.Group(); g.position.set(0, 0.815, 0); body.add(g); const sh = [[-0.9, 0.06], [-1.5, 0.1], [-2.16, 0.15], [-2.2, 0.02], [-2.0, -0.14], [-1.2, -0.02]]; add([...dye(CARBON, slab(sh, s * 0.007, 0.008, 0.003))], trim, g); add([tube([[0, 0.072, -0.9], [0, 0.112, -1.5], [0, 0.162, -2.16]], 0.007, 18, 5)], line, g); return g; });
  const wing = new THREE.Group(); body.add(wing); wing.position.set(0, 1.0, -2.24);
  const wAt = (k) => { const x = k * 2 - 1, a = Math.abs(x); return [x * 0.86, -0.03 * x * x - 0.07 * Math.max(0, a - 0.5) / 0.5, 0.3 * a ** 1.3 - 0.1]; };
  const foil = (c, t, dy = 0, dz = 0) => grid(32, 12, (i, j) => { const [x, y, z] = wAt(i), a = j * 2 * Math.PI, cz = Math.cos(a); return [x, y + dy + 0.022 * t * Math.sin(a) * (1 + 0.3 * cz) - 0.045 * cz * c, z + dz + cz * 0.5 * c]; });
  painted([foil(0.36, 1.1)], wing); add([...dye(CARBON, foil(0.13, 0.7, 0.07, -0.19))], trim, wing);
  add([...wire(Array.from({ length: 9 }, (_, i) => { const p = wAt(0.08 + i * 0.105); return [p[0], p[1] + 0.022, p[2] - 0.19]; }), 0.009)], tail, wing);

  // ---------- 불빛: 앞은 두 줄 빗금, 뒤는 번개처럼 꺾인 한 줄 ----------
  add([...both(wire([...LP, T(0.875, 0.6), T(0.835, 0.45), ...few(T(0.6, 0.405))], 0.0135)), ...few(both(wire([T(0.46, 0.59, 0.03), T(0.6, 0.62, 0.03), T(0.8, 0.62, 0.03)], 0.008))).flat(2),
    ...few(...dye(R0, both(Array.from({ length: 9 }, (_, i) => { const x = 0.46 + i * 0.041; return box(0.007, 0.12 + 0.004 * i, 0.05, ...T(x, 0.52, 0.05)); }))), [0, 1, 2].map((i) => box(0.036, 0.022, 0.012, 0, 0.2 + i * 0.045, -2.672))), ...(lite ? [box(0.05, 0.11, 0.02, 0, 0.24, -2.62)] : [])], tail);
  const su = (z, u) => S.top(z, u, 0.013);
  add([...both(wire([su(2.34, 0.44), su(2.2, 0.62), su(2.04, 0.8), su(1.78, 0.93), su(1.56, 0.985)], 0.0115)), ...both(wire([su(2.16, 0.5), su(2.06, 0.64), su(1.94, 0.78)], 0.011)), ...both([0, 1, 2].map((i) => new THREE.SphereGeometry(0.02, 8, 6).translate(...su(2.2 - i * 0.07, 0.72 + i * 0.045))))], head);
  add([...both(tube(Array.from({ length: 26 }, (_, i) => { const p = S.side(lerp(1.02, -2.3, i / 25), 0, 0.004); return p; }), 0.0065, 90, 5)), tube([[0, gt(0.2) + 0.016, 0.2], [0, gt(-0.3) + 0.018, -0.3], [0, gt(-0.68) + 0.016, -0.68]], 0.007, 20, 5), ...both(tube([[1.0, 0.115, 0.68], [1.1, 0.115, -0.4], [1.135, 0.115, -0.84]], 0.008, 16, 5)), box(0.16, 0.05, 0.006, 0, 0.71, 0.34, -0.5), ...few(...both([tube([0, 0.25, 0.5, 0.75, 1].map((k) => CELL(k)), 0.031, 16, 8), box(0.1, 0.018, 0.006, 0.37, 0.69, -2.515), box(0.013, 0.16, 0.008, 0.89, 0.52, -2.61)]), box(0.075, 0.008, 0.006, 0, 0.53, -2.545)), ...both(grid(4, 3, (i, j) => { const p = S.side(lerp(-0.1, -0.66, i), lerp(0.2, 0.26, j), 0.012); return p; }))], line);

  // ---------- 쓸 때 펼쳐지는 칼날 ----------
  const jm = jetMat('#4db8ff', true), jets = [-1, 1].map((s) => { const o = add(jetGeo(0.085, 9), jm); o.position.set(s * 0.17, 0.49, -2.48); return o; });
  const bladeAt = (k, i, s, l) => pose(l, [s * (0.84 - i * 0.07 + 0.1 * k), 0.79 - i * 0.03, -1.72 - i * 0.2 - 0.12 * k], [0.1 * k, -s * (0.42 + 0.27 * i) * k, s * (0.3 - 0.12 * i) * k], 0.3 + 1.15 * k), six = (fn) => [-1, 1].flatMap((s) => [0, 1, 2].map((i) => fn(s, i, 0.78 - i * 0.12)));
  const blades = [morph((k) => dye(CARBON, six((s, i, L) => bladeAt(k, i, s, plate([[0, 0.14], [s * 0.1, 0.08], [s * 0.055, -L], [0, -L + 0.16]], 0, 0.012, 0.005)))), trim), morph((k) => six((s, i, L) => wire([[s * 0.1, 0.008, 0.09], [s * 0.058, 0.008, -L]], 0.007).map((g) => bladeAt(k, i, s, g))), line)]; body.add(...blades);
  const ext = new THREE.Group(); ext.position.set(0, 0, 0); body.add(ext);
  add([...dye(CARBON, both(slab([[-2.2, 0.38], [-2.5, 0.4], [-2.72, 0.52], [-2.5, 0.62], [-2.2, 0.64]], 0.8, 0.03)), box(1.56, 0.02, 0.2, 0, 0.385, -2.42)), ...dye('#8d97aa', both([new THREE.CylinderGeometry(0.085, 0.07, 0.3, lite ? 4 : 6, 1, true).rotateX(HP).translate(0.58, 0.5, -2.42), ...few(new THREE.TorusGeometry(0.085, 0.011, 5, 6).rotateZ(HP / 3).translate(0.58, 0.5, -2.57))]))], trim, ext);
  for (const s of [-1, 1]) { const o = add(jetGeo(0.07, 9), jm, ext); o.position.set(s * 0.58, 0.5, -2.56); jets.push(o); }

  const wheels = makeWheels(body, WH, { trim, line, ring: true, n: 5, twin: 0.2, lean: 0.35, dish: 0.07, spoke: [[0.1, 0.045], [0.5, 0.032], [0.98, 0.05]], rim: '#aeb9d6', rimDark: '#1a1e2c', caliper: '#2fd0ff', mark: '#2fa8ff', aero: 0.72 });
  const C0 = P.color.clone(), C1 = new THREE.Color('#b4b0ee'), hue = new THREE.Color();
  return rig({
    paint: P, root, body, wheels, line, jet: jm, jets, jetLen: 1.7, hidden: [...blades, ext],
    pose(o, k, v, dt, t, [a, b, c]) { // a 칼날, b 꼬리와 등지느러미, c 뒷날개와 낮아지는 차체
      body.position.y = -0.04 * c; ext.position.z = -0.34 * b + 0.3 * (1 - Math.min(1, b)); finG.forEach((g, i) => { g.rotation.z = (i ? -1 : 1) * 0.62 * b; g.position.x = (i ? 1 : -1) * 0.05 * b; });
      wing.rotation.x = 0.1 * c; wing.position.set(0, 1.0 - 0.05 * c, -2.24 - 0.3 * c); // 낮고 납작하게 뒤로
      for (const q of blades) q.morphTargetInfluences[0] = a;
      P.color.lerpColors(C0, C1, k); P.emissiveIntensity = 0.5 * (1 - 0.4 * k); hue.setHSL((0.55 + 0.09 * Math.sin(t * 0.8)) % 1, 1, 0.62); line.color.copy(hue).lerp(jm.uniforms.c.value, k).multiplyScalar(0.95 + 1.1 * k);
    },
  });
}
