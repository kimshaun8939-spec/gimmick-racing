// 에너지 드리프트 전용 차 "아크". 앞뒤로 잘라 본 단면을 매끈하게 이어 차체를 만듦 (+z 앞, +y 위)
import * as THREE from 'three';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), lerp = (a, b, k) => a + (b - a) * k, clamp = (v, a, b) => Math.min(b, Math.max(a, v));
// 앞(2.36)에서 뒤(-2.28)까지 단면 값: w 반폭, c 가운데 높이, v 골, f 바퀴 위 봉긋한 곳, s 옆 모서리, n 옆구리가 들어간 정도
const Z = [2.36, 2.12, 1.75, 1.38, 0.9, 0.35, -0.3, -0.85, -1.32, -1.8, -2.28];
const K = {
  w: [0.5, 0.84, 0.97, 1.0, 0.93, 0.87, 0.93, 1.03, 1.07, 1.05, 0.97],
  c: [0.33, 0.43, 0.54, 0.62, 0.72, 0.8, 0.84, 0.84, 0.82, 0.8, 0.78],
  v: [0.33, 0.42, 0.52, 0.57, 0.58, 0.58, 0.64, 0.7, 0.73, 0.76, 0.77],
  f: [0.34, 0.5, 0.75, 0.85, 0.72, 0.6, 0.71, 0.89, 0.97, 0.94, 0.85],
  s: [0.28, 0.38, 0.62, 0.745, 0.58, 0.47, 0.57, 0.76, 0.84, 0.79, 0.71],
  n: [0.96, 0.96, 0.97, 0.98, 0.9, 0.82, 0.8, 0.92, 0.98, 0.97, 0.93],
};
/** 울렁임 없는 부드러운 곡선 */
function curve(xs, ys) { // xs 내림차순
  const n = xs.length, d = [], m = []; for (let i = 0; i < n - 1; i++) d.push((ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i]));
  for (let i = 0; i < n; i++) m.push(i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : 2 / (1 / d[i - 1] + 1 / d[i]));
  return (x) => { x = clamp(x, xs[n - 1], xs[0]); let i = 0; while (i < n - 2 && x < xs[i + 1]) i++; const h = xs[i + 1] - xs[i], t = (x - xs[i]) / h, a = t * t, b = a * t; return ys[i] * (2 * b - 3 * a + 1) + m[i] * h * (b - 2 * a + t) + ys[i + 1] * (3 * a - 2 * b) + m[i + 1] * h * (b - a); };
}
const F = Object.fromEntries(Object.entries(K).map(([k, a]) => [k, curve(Z, a)]));
const WH = [{ z: 1.38, y: 0.345, r: 0.345, a: 0.385, x: 0.8, t: 0.28 }, { z: -1.32, y: 0.375, r: 0.375, a: 0.42, x: 0.84, t: 0.36 }];
const cr = (p, t) => { const n = p.length - 1, f = clamp(t, 0, 1) * n, i = Math.min(n - 1, Math.floor(f)), u = f - i, g = (j) => p[clamp(j, 0, n)], a = g(i - 1), b = g(i), c = g(i + 1), d = g(i + 2); return [0, 1].map((k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * u + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * u * u + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * u * u * u)); };
const arch = (z) => { for (const w of WH) { const d = Math.abs(z - w.z); if (d < w.a) return w.y + Math.sqrt(w.a * w.a - d * d); } return 0; };
/** 위쪽 면: u 0 가운데 → 1 옆 모서리 */
function top(z, u) { const w = F.w(z), f = F.f(z), s = F.s(z); return cr([[0, F.c(z)], [0.28 * w, lerp(F.c(z), F.v(z), 0.55)], [0.52 * w, F.v(z)], [0.78 * w, f], [0.94 * w, lerp(f, s, 0.45)], [w, s]], u); }
function side(z, u) { const w = F.w(z), s = F.s(z), a = arch(z), [x, y] = cr([[w, s], [lerp(w, w * F.n(z), 0.75), lerp(s, 0.16, 0.42)], [w * F.n(z), lerp(s, 0.16, 0.72)], [w * 0.985, 0.15]], u); return [x, Math.max(y, Math.min(a, s - 0.012))]; }

function grid(nu, nv, fn) { // fn(i/nu, j/nv) → [x,y,z]
  const pos = [], uv = [], idx = []; for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { pos.push(...fn(i / nu, j / nv)); uv.push(i / nu, j / nv); if (i < nu && j < nv) { const a = i * (nv + 1) + j; idx.push(a, a + 1, a + nv + 1, a + 1, a + nv + 2, a + nv + 1); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
const mirror = (g) => { const m = g.clone(); m.scale(-1, 1, 1); if (m.index) { const a = m.index.array; for (let i = 0; i < a.length; i += 3) { const t = a[i]; a[i] = a[i + 1]; a[i + 1] = t; } } return m; };
function merge(list) { // 모양들을 하나로
  const pos = [], nor = [], idx = []; for (const g0 of list) { const g = g0.attributes.normal ? g0 : (g0.computeVertexNormals(), g0), b = pos.length / 3; pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array); if (g.index) for (const i of g.index.array) idx.push(i + b); else for (let i = 0; i < g.attributes.position.count; i++) idx.push(i + b); g0.dispose(); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx); return g;
}
const both = (g) => [g, mirror(g)];
const box = (w, h, d, x, y, z, rx = 0, ry = 0, rz = 0) => new THREE.BoxGeometry(w, h, d).applyMatrix4(new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), V(1, 1, 1)));
const tube = (pts, r, n = 40, k = 6) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), n, r, k);
/** 납작한 판: 위에서 본 모양 [[x,z]…], 두께 */
const plate = (pts, y, t, bevel = 0.012) => { const s = new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, z))); return new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments: 8 }).applyMatrix4(new THREE.Matrix4().makeBasis(V(1, 0, 0), V(0, 0, 1), V(0, -1, 0))).translate(0, y + t, 0); };
/** 옆에서 본 모양 [[z,y]…]을 x 쪽으로 두껍게 */
const slab = (pts, x, t) => { const s = new THREE.Shape(pts.map(([z, y]) => new THREE.Vector2(z, y))); return new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.008, bevelSegments: 1 }).applyMatrix4(new THREE.Matrix4().makeBasis(V(0, 0, 1), V(0, 1, 0), V(-1, 0, 0))).translate(x + t / 2, 0, 0); };

const WINGV = 'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}';
export function createHero({ paint = '#6434ff' } = {}) {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const P = new THREE.MeshPhysicalMaterial({ color: paint, metalness: 0.82, roughness: 0.3, clearcoat: 0.9, clearcoatRoughness: 0.08, iridescence: 0.9, emissive: '#2a0c86', emissiveIntensity: 0.55, iridescenceIOR: 1.7, iridescenceThicknessRange: [260, 420], envMapIntensity: 1.5, side: THREE.DoubleSide });
  const carbon = new THREE.MeshStandardMaterial({ color: '#12151c', metalness: 0.45, roughness: 0.42, envMapIntensity: 1.1, side: THREE.DoubleSide }), dark = new THREE.MeshStandardMaterial({ color: '#050608', metalness: 0.2, roughness: 0.85, side: THREE.DoubleSide });
  const glass = new THREE.MeshPhysicalMaterial({ color: '#04060c', metalness: 0.55, roughness: 0.06, clearcoat: 1, envMapIntensity: 1.9 }), metal = new THREE.MeshStandardMaterial({ color: '#b9c2d4', metalness: 0.95, roughness: 0.24, envMapIntensity: 1.4 }), rubber = new THREE.MeshStandardMaterial({ color: '#0d0e11', roughness: 0.8 });
  const head = new THREE.MeshBasicMaterial({ color: '#dff4ff', toneMapped: false }), tail = new THREE.MeshBasicMaterial({ color: '#ff1f47', toneMapped: false }), line = new THREE.MeshBasicMaterial({ color: '#3ad8ff', toneMapped: false });
  const add = (g, m, parent = body) => { const o = new THREE.Mesh(g, m); parent.add(o); return o; };
  const zAt = (t) => lerp(Z[0], Z.at(-1), t);

  // ---------- 차체 ----------
  add(merge([...both(grid(110, 26, (i, j) => { const z = zAt(i), p = top(z, j); return [p[0], p[1], z]; })), ...both(grid(150, 12, (i, j) => { const z = zAt(i), p = side(z, j); return [p[0], p[1], z]; }))]), P);
  // 바퀴집 안쪽, 바닥, 앞·뒤 막음
  const lip = (w) => grid(28, 1, (i, j) => { const a = i * Math.PI, z = w.z + Math.cos(a) * w.a; return [lerp(F.w(z) - 0.015, 0.5, j), w.y + Math.sin(a) * w.a, z]; });
  add(merge([...WH.flatMap((w) => both(lip(w))), plate([[-0.84, 2.2], [0.84, 2.2], [0.9, -2.1], [-0.9, -2.1]], 0.13, 0.03), ...WH.map((w) => box(1.0, w.z > 0 ? 0.3 : 0.44, 0.9, 0, w.z > 0 ? 0.3 : 0.4, w.z))]), dark);
  const end = (z) => grid(24, 6, (i, j) => { const u = Math.abs(i * 2 - 1), p = top(z, u), s = Math.sign(i * 2 - 1), y0 = z < 0 ? 0.34 : 0.17; return [p[0] * s * lerp(1, 0.97, j), lerp(p[1], y0, j), z]; });
  add(end(2.35), dark); add(merge([end(-2.27), ...both(slab([[-2.24, 0.34], [-2.44, 0.4], [-2.42, 0.62], [-2.24, 0.74]], 0.9, 0.05))]), P);
  add(plate([[-0.74, 0.52], [-0.52, 0.42], [0.52, 0.42], [0.74, 0.52], [0.66, 0.66], [0.3, 0.7], [-0.3, 0.7], [-0.66, 0.66]], 0, 0.01, 0.006).rotateX(-Math.PI / 2).translate(0, 0, -2.285), dark);

  // ---------- 유리 덮개와 지붕 등뼈 ----------
  const gz = [1.02, 0.72, 0.25, -0.25, -0.8, -1.35, -1.72], gw = curve(gz, [0.06, 0.38, 0.56, 0.58, 0.48, 0.3, 0.08]), gt = curve(gz, [0.72, 0.87, 1.07, 1.12, 1.05, 0.93, 0.82]);
  const dome = (z, a, k = 1) => { const w = gw(z) * k, b = F.c(z) - 0.16, h = (gt(z) - b) * k, c = Math.cos(a), s = Math.sin(a); return [Math.sign(c) * Math.abs(c) ** 0.72 * w, b + s ** 0.86 * h, z]; };
  add(grid(50, 30, (i, j) => dome(lerp(gz[0], gz.at(-1), i), j * Math.PI)), glass);
  add(merge([grid(34, 8, (i, j) => dome(lerp(0.12, -1.7, i), Math.PI / 2 + (j - 0.5) * lerp(0.5, 0.95, i), 1.012)), ...both(grid(40, 2, (i, j) => dome(lerp(0.9, -1.4, i), lerp(0.62, 0.72, j) - 0.16 * Math.sin(i * Math.PI), 1.014)))]), P);
  const fin = slab([[-0.75, 1.04], [-1.55, 1.2], [-1.98, 1.18], [-2.02, 0.8], [-1.5, 0.84]], 0, 0.02);

  // ---------- 검은 부품 ----------
  const wingAt = (k) => { const x = k * 2 - 1; return [x * 1.0, 1.13 - 0.05 * x * x - 0.1 * Math.max(0, Math.abs(x) - 0.86) / 0.14, -2.3 + 0.16 * x * x]; };
  const blades = []; for (let i = 0; i < 6; i++) { const z = -0.98 - i * 0.16; blades.push(box(0.62 - i * 0.045, 0.014, 0.1, 0, 0.9 - i * 0.016, z, 0.3)); }
  add(merge([
    plate([[-0.55, 2.52], [0.55, 2.52], [0.9, 2.3], [1.02, 1.92], [0.94, 1.8], [-0.94, 1.8], [-1.02, 1.92], [-0.9, 2.3]], 0.085, 0.022), // 앞 칼날
    ...both(slab([[2.34, 0.1], [2.02, 0.34], [1.86, 0.34], [1.84, 0.1]], 1.0, 0.018)), ...both(box(0.16, 0.012, 0.26, 0.97, 0.3, 2.06, -0.35, 0, 0.25)),
    ...both(plate([[0.84, 0.94], [1.06, 0.62], [1.1, -0.72], [0.9, -0.88]], 0.085, 0.03)), ...both(slab([[-0.42, 0.11], [-0.74, 0.3], [-0.84, 0.3], [-0.84, 0.11]], 1.085, 0.016)), // 옆 치마
    ...[-0.78, -0.52, -0.26, 0, 0.26, 0.52, 0.78].map((x) => slab([[-1.85, 0.1], [-2.56, 0.17], [-2.5, 0.4], [-1.85, 0.3]], x, 0.018)), box(1.72, 0.02, 0.66, 0, 0.32, -2.16, -0.28), // 바닥 바람길
    fin, ...blades, ...both(slab([[-1.95, 0.8], [-2.16, 1.19], [-2.34, 1.19], [-2.2, 0.8]], 0.42, 0.022)), // 날개 받침
    ...both(tube([V(0.6, 0.66, 0.5), V(0.74, 0.84, 0.5), V(0.86, 0.88, 0.47)], 0.014, 12, 5)), ...both(new THREE.SphereGeometry(1, 14, 8).scale(0.13, 0.045, 0.085).translate(0.93, 0.9, 0.46)),
  ]), carbon);
  // 어깨의 공기 구멍, 옆구리 흡입구, 뒤 펜더 살
  const onTop = (z, u, up) => { const p = top(z, u); return [p[0], p[1] + up, z]; };
  add(merge([...both(grid(10, 6, (i, j) => onTop(lerp(1.28, 0.98, i), lerp(0.5, 0.72, j), 0.004))), ...both(grid(10, 6, (i, j) => onTop(lerp(-1.55, -2.0, i), lerp(0.47, 0.72, j), 0.004))), ...both(grid(10, 6, (i, j) => { const z = lerp(-0.22, -0.72, i), p = side(z, lerp(0.14, 0.8 - 0.25 * (1 - i), j)); return [p[0] + 0.006, p[1], z]; }))]), dark);
  add(merge([...[1.22, 1.14, 1.06].flatMap((z) => both(tube([0.52, 0.6, 0.7].map((u) => V(...onTop(z - (u - 0.5) * 0.12, u, 0.016))), 0.011, 8, 5))), ...[-1.6, -1.7, -1.8, -1.9].flatMap((z) => both(tube([0.48, 0.58, 0.71].map((u) => V(...onTop(z - (u - 0.5) * 0.18, u, 0.016))), 0.012, 8, 5)))]), P);

  // ---------- 뒷날개 (빨라지면 올라옴) ----------
  const wing = new THREE.Group(); body.add(wing); wing.position.set(0, 1.16, -2.2);
  const foil = (c, t) => grid(28, 14, (i, j) => { const [x, y, z] = wingAt(i), a = j * 2 * Math.PI, cz = Math.cos(a), n = 0.019 * t * Math.sin(a) * (1 - 0.55 * -cz * 0.5) * 1.4; return [x, y - 1.16 + n + 0.1 * (-cz * 0.5) * c * 0.9, z + 2.2 + cz * 0.5 * c]; });
  add(foil(0.42, 1.2), P, wing); add(merge([foil(0.16, 0.8).translate(0, 0.085, -0.2)]), carbon, wing); add(merge(both(slab([[-0.36, 0.14], [0.24, 0], [0.2, -0.2], [-0.2, -0.28]], 0.995, 0.03))), P, wing);
  add(tube(Array.from({ length: 9 }, (_, i) => { const p = wingAt(0.06 + i * 0.11); return V(p[0], p[1] - 1.16 + 0.055, p[2] + 2.2 - 0.235); }), 0.011, 30), tail, wing);

  // ---------- 불빛 ----------
  const edge = (z) => Array.from({ length: 17 }, (_, i) => { const u = i / 8 - 1, p = top(z, Math.abs(u) * 0.97); return V(p[0] * Math.sign(u || 1), p[1] - 0.075, z - 0.012); });
  const hook = (s) => tube([V(s * 0.9, 0.7, -2.29), V(s * 0.925, 0.62, -2.28), V(s * 0.86, 0.52, -2.29), V(s * 0.62, 0.49, -2.3)], 0.017, 24);
  add(merge([tube(edge(-2.285), 0.02, 70), hook(1), hook(-1), box(0.05, 0.13, 0.02, 0, 0.27, -2.52)]), tail);
  const surf = (z, u, up = 0.012) => V(...onTop(z, u, up));
  const drl = [surf(2.2, 0.5), surf(2.1, 0.66), surf(1.98, 0.8), surf(1.78, 0.9), surf(1.6, 0.955)], drl2 = [surf(2.02, 0.56), surf(1.95, 0.7), surf(1.84, 0.82)];
  add(merge([...both(tube(drl, 0.017, 30)), ...both(tube(drl2, 0.012, 20))]), head);
  add(merge([...both(tube(Array.from({ length: 24 }, (_, i) => { const z = lerp(0.98, -2.2, i / 23); return V(F.w(z) + 0.004, F.s(z) + 0.002, z); }), 0.0085, 90, 5)), tube([V(0, gt(0.1) + 0.022, 0.1), V(0, gt(-0.4) + 0.026, -0.4), V(0, gt(-0.74) + 0.02, -0.74)], 0.008, 20, 5), ...both(tube([V(1.1, 0.12, 0.6), V(1.14, 0.12, -0.1), V(1.13, 0.12, -0.72)], 0.009, 16, 5))]), line);
  // 뒤 추진구
  const noz = []; for (const s of [-1, 1]) noz.push(new THREE.TorusGeometry(0.105, 0.026, 8, 6).translate(s * 0.15, 0.57, -2.3), new THREE.CylinderGeometry(0.1, 0.07, 0.16, 6, 1, true).rotateX(Math.PI / 2).rotateZ(Math.PI / 6).translate(s * 0.15, 0.57, -2.24)); add(merge(noz), metal);
  const flameM = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { k: { value: 0 }, t: { value: 0 } }, vertexShader: 'varying float z;void main(){z=uv.y;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying float z;uniform float k,t;void main(){float d=1.-z;float s=.75+.25*sin(d*26.-t*50.);vec3 c=mix(vec3(1.,.95,1.),mix(vec3(.3,.7,1.),vec3(.7,.2,1.),d),smoothstep(0.,.45,d));gl_FragColor=vec4(c*pow(1.-d,1.5)*s*k*1.5,1.);}' });
  const flames = [-1, 1].map((s) => { const o = add(new THREE.ConeGeometry(0.085, 1, 10, 6, true).rotateX(-Math.PI / 2).translate(0, 0, -0.5), flameM); o.geometry.attributes.uv.array.forEach((_, i, a) => { if (i % 2) a[i] = 1 - a[i]; }); o.position.set(s * 0.15, 0.57, -2.3); return o; });

  // ---------- 바퀴 ----------
  const wheels = WH.flatMap((w) => [-1, 1].map((s) => {
    const hub = new THREE.Group(), spin = new THREE.Group(); hub.position.set(s * w.x, w.y, w.z); hub.add(spin); body.add(hub); const R = w.r, h = w.t / 2, L = (pts) => new THREE.LatheGeometry(pts.map(([r, x]) => new THREE.Vector2(r, x)), 40).rotateZ(Math.PI / 2 * -s);
    add(L([[R * 0.76, -h], [R * 0.95, -h], [R, -h * 0.82], [R, h * 0.82], [R * 0.95, h], [R * 0.76, h]]), rubber, spin);
    const sp = []; for (let i = 0; i < 7; i++) for (const d of [-0.13, 0.13]) { const a = i / 7 * 2 * Math.PI, g = box(0.022, R * 0.62, 0.026, s * h * 0.8, R * 0.42, 0, 0, 0, s * 0.14).applyMatrix4(new THREE.Matrix4().makeRotationX(d)).translate(0, 0, 0); g.applyMatrix4(new THREE.Matrix4().makeRotationX(a)); sp.push(g); }
    sp.push(L([[R * 0.72, h * 0.5], [R * 0.77, h * 0.5], [R * 0.79, h * 1.01], [R * 0.74, h * 1.01], [R * 0.72, h * 0.5]]), new THREE.CylinderGeometry(0.05, 0.06, 0.05, 6).rotateZ(Math.PI / 2).translate(s * h * 0.86, 0, 0)); add(merge(sp), metal, spin);
    add(merge([new THREE.CylinderGeometry(R * 0.72, R * 0.72, 0.02, 32).rotateZ(Math.PI / 2).translate(s * h * 0.1, 0, 0), new THREE.CylinderGeometry(R * 0.5, R * 0.5, 0.03, 28).rotateZ(Math.PI / 2).translate(s * h * 0.4, 0, 0)]), dark, spin);
    add(new THREE.TorusGeometry(R * 0.745, 0.007, 5, 48).rotateY(Math.PI / 2).translate(s * h * 1.03, 0, 0), line, spin);
    return { hub, spin, front: w.z > 0, r: R };
  }));

  // ---------- 에너지 날개: 검은 뼈대가 뻗고 사이를 빛이 채움 ----------
  const wingM = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { k: { value: 0 }, t: { value: 0 }, e: { value: 1 } }, vertexShader: WINGV, fragmentShader: `varying vec2 vUv;uniform float k,t,e;
    vec3 pal(float x){x=fract(x)*4.;vec3 a=vec3(.05,.35,1.),b=vec3(.05,.95,1.),c=vec3(.55,.14,1.),d=vec3(1.,.16,.55);return x<1.?mix(a,b,x):x<2.?mix(b,c,x-1.):x<3.?mix(c,d,x-2.):mix(d,a,x-3.);}
    void main(){float x=vUv.x,y=vUv.y;if(x>k)discard;float w=sin(x*9.-t*7.+y*5.)*.5+.5;float rib=pow(abs(sin(x*15.7)),30.);float ed=pow(abs(y*2.-1.),6.)+pow(x,10.);float tip=exp(-pow((x-k)*14.,2.))*step(k,.99);float cell=pow(abs(sin(y*19.+sin(x*12.)*1.4)),22.);gl_FragColor=vec4(pal(x*.55+y*.25-t*.16)*(.17+.2*w+rib*.5+ed*.75+cell*.28+tip*1.6)*(.45+.75*e),1.);}` });
  const SP = (u, v) => { const x = 0.9 + 3.1 * u, le = 0.35 - 1.25 * u ** 1.15, ch = lerp(1.45, 0.42, u ** 0.8); return [x, 0.62 + 0.42 * u ** 1.7 + 0.05 * Math.sin(v * Math.PI), le - ch * v]; };
  const wings = [1, -1].map((s) => {
    const g = new THREE.Group(); body.add(g); const G = (geo) => (s < 0 ? mirror(geo) : geo);
    add(G(grid(40, 10, (i, j) => SP(i, j))), wingM, g).renderOrder = 7;
    const spar = (v, r) => tube(Array.from({ length: 9 }, (_, i) => V(...SP(i / 8, v))), r, 30, 5);
    const bones = add(G(merge([spar(0, 0.032), spar(0.55, 0.018), slab([[-0.86, 1.0], [-1.1, 1.62], [-1.42, 1.66], [-1.34, 0.98]], 4.0, 0.02)])), carbon, g);
    const tip = add(G(merge([tube([V(4.0, 1.02, -0.86), V(4.0, 1.62, -1.1), V(4.0, 1.67, -1.42)], 0.014, 16, 5), spar(1, 0.01)])), line, g);
    g.visible = false; return { g, bones, tip, s };
  });

  // ---------- 움직임 ----------
  const M = new THREE.Matrix4(), X = V(), q = new THREE.Quaternion(), st = { fly: 0, fast: 0, steer: 0, roll: 0, pitch: 0, spin: 0 }, hue = new THREE.Color();
  return {
    root, line,
    sync(v, dt, time) {
      const e = (r) => 1 - Math.exp(-r * dt), fly = v.mode === 'fly' ? 1 : 0, fast = v.mode === 'accel' || v.mode === 'fly' ? 1 : 0;
      st.fly = clamp(st.fly + (fly ? dt / 0.38 : -dt / 0.28), 0, 1); st.fast = lerp(st.fast, fast, e(7)); st.steer = lerp(st.steer, v.steerVisual || 0, e(14)); st.roll = lerp(st.roll, clamp((v.latG || 0) / 30, -1, 1) * 0.045, e(8)); st.spin += v.forwardSpeed * dt;
      root.position.copy(v.pos); X.crossVectors(v.up, v.fwd).normalize(); root.quaternion.setFromRotationMatrix(M.makeBasis(X, v.up, v.fwd));
      body.rotation.z = st.roll * (1 - st.fly); 
      for (const w of wheels) { w.hub.rotation.y = w.front ? -st.steer * 0.32 : 0; w.spin.rotation.x = (st.spin / w.r) % 6.2832; w.hub.rotation.z = Math.sign(w.hub.position.x) * st.fly * 0.5; }
      wing.position.y = 1.16 + 0.1 * st.fast; wing.rotation.x = -0.16 * st.fast;
      flameM.uniforms.k.value = st.fast * (0.85 + 0.15 * Math.sin(time * 60)); flameM.uniforms.t.value = time; flames.forEach((f, i) => { f.visible = st.fast > 0.03; f.scale.set(1, 1, (1.1 + 1.5 * (v.rush?.k || 0)) * (0.9 + 0.1 * Math.sin(time * 47 + i * 2))); });
      const u = st.fly, op = u * u * (3 - 2 * u); for (const w of wings) { w.g.visible = u > 0.01; w.g.rotation.z = w.s * lerp(0.9, 0.06 + 0.03 * Math.sin(time * 9), op); w.g.scale.set(lerp(0.25, 1, op), 1, 1); } wingM.uniforms.k.value = clamp(op * 1.15 - 0.1, 0, 1); wingM.uniforms.t.value = time; wingM.uniforms.e.value = v.wingE ?? 1;
      hue.setHSL((0.53 + 0.16 * Math.sin(time * 0.7)) % 1, 1, 0.6); line.color.copy(hue).multiplyScalar(0.9 + 0.8 * st.fast);
    },
    dispose() { root.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); }); },
  };
}
