// 차 만드는 도구: 단면 표 → 매끈한 차체, 판·관·바퀴, 재질, 공통 움직임 (+z 앞, +y 위). carVolt.js·carEmber.js가 씀
import * as THREE from 'three';

export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), lerp = (a, b, k) => a + (b - a) * k, clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
/** 울렁임 없는 부드러운 곡선 (xs는 큰 값부터) */
export function curve(xs, ys) {
  const n = xs.length, d = [], m = []; for (let i = 0; i < n - 1; i++) d.push((ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i]));
  for (let i = 0; i < n; i++) m.push(i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : 2 / (1 / d[i - 1] + 1 / d[i]));
  return (x) => { x = clamp(x, xs[n - 1], xs[0]); let i = 0; while (i < n - 2 && x < xs[i + 1]) i++; const h = xs[i + 1] - xs[i], t = (x - xs[i]) / h, a = t * t, b = a * t; return ys[i] * (2 * b - 3 * a + 1) + m[i] * h * (b - 2 * a + t) + ys[i + 1] * (3 * a - 2 * b) + m[i + 1] * h * (b - a); };
}
/** 칸마다 곧게 잇는 선 (점마다 꺾임, xs는 큰 값부터) */
export const poly = (xs, ys) => (x) => { x = clamp(x, xs.at(-1), xs[0]); let i = 0; while (i < xs.length - 2 && x < xs[i + 1]) i++; return lerp(ys[i], ys[i + 1], (x - xs[i]) / (xs[i + 1] - xs[i])); };
const cr = (p, t) => { const n = p.length - 1, f = clamp(t, 0, 1) * n, i = Math.min(n - 1, Math.floor(f)), u = f - i, g = (j) => p[clamp(j, 0, n)], a = g(i - 1), b = g(i), c = g(i + 1), d = g(i + 2); return [0, 1].map((k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * u + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * u * u + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * u * u * u)); };

/** 꺾인 단면: 점 사이를 거의 곧게 이음 (아주 살짝만 부풂) → 점마다 각선이 섬 */
const fold = (p, t) => { const n = p.length - 1, f = clamp(t, 0, 1) * n, i = Math.min(n - 1, Math.floor(f)), q = cr(p, t); return [0, 1].map((k) => lerp(lerp(p[i][k], p[i + 1][k], f - i), q[k], 0.05)); };

/** 모양의 정밀도 (1 = 내 차, 작을수록 거침). carLite.js가 상대 차를 만들 때만 잠깐 낮춤 */
let Q = 1; export const setQuality = (q) => { Q = q; }; const few = (n, lo) => Q === 1 ? n : Math.min(n, Math.max(lo, Math.round(n * Q)));
export function grid(nu, nv, fn, keep) { // fn(i/nu, j/nv) → [x,y,z]
  nu = few(nu, 2); nv = few(nv, 2);
  const pos = [], uv = [], idx = []; for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { pos.push(...fn(i / nu, j / nv)); uv.push(i / nu, j / nv); }
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { if (keep && !keep((i + 0.5) / nu, (j + 0.5) / nv)) continue; const a = i * (nv + 1) + j; idx.push(a, a + 1, a + nv + 1, a + 1, a + nv + 2, a + nv + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
export const mirror = (g) => { const m = g.clone(); m.userData = g.userData; m.scale(-1, 1, 1); if (!m.index) m.setIndex([...Array(m.attributes.position.count).keys()]); const a = m.index.array; for (let i = 0; i < a.length; i += 3) { const t = a[i]; a[i] = a[i + 1]; a[i + 1] = t; } return m; };
export const both = (g) => [g].flat(9).flatMap((q) => [q, mirror(q)]);
/** 색을 묻힌 모양 (같은 재질 하나로 여러 색 부품을 합칠 때) */
export const dye = (c, ...list) => { const k = new THREE.Color(c); return list.flat(9).map((g) => { g.userData = { dye: k }; return g; }); };
const WHITE = new THREE.Color('#fff');
/** 모양들을 하나로. tint(x,y,z,color) 가 있으면 꼭짓점 색을 정함 */
export function merge(list, tint) {
  const pos = [], nor = [], col = [], idx = [], c = new THREE.Color(); for (const g of [list].flat(9)) {
    if (!g.attributes.normal) g.computeVertexNormals(); const b = pos.length / 3, p = g.attributes.position, n = g.attributes.normal;
    for (let i = 0; i < p.count; i++) { pos.push(p.getX(i), p.getY(i), p.getZ(i)); nor.push(n.getX(i), n.getY(i), n.getZ(i)); c.copy(g.userData.dye || WHITE); tint?.(p.getX(i), p.getY(i), p.getZ(i), c); col.push(c.r, c.g, c.b); }
    if (g.index) for (const i of g.index.array) idx.push(i + b); else for (let i = 0; i < p.count; i++) idx.push(i + b); g.dispose();
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); return g;
}
/** 접힌 모양 → 펼친 모양을 한 덩어리로 (그리기 한 번). make(0|1) → 모양들. 펼친 정도 = mesh.morphTargetInfluences[0] */
export function morph(make, mat, tint) { const a = merge(make(0), tint), b = merge(make(1)); a.morphAttributes.position = [b.attributes.position]; return new THREE.Mesh(a, mat); }
/** 모양을 돌리고 옮김 */
export const pose = (g, p, rot = [0, 0, 0], k = 1) => g.applyMatrix4(new THREE.Matrix4().compose(V(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), V(k, k, k)));
export const box = (w, h, d, x, y, z, rx = 0, ry = 0, rz = 0) => new THREE.BoxGeometry(w, h, d).applyMatrix4(new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), V(1, 1, 1)));
export const tube = (pts, r, n = 40, k = 6) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => p.isVector3 ? p : V(...p))), few(n, 4), r, few(k, 3));
/** 꺾인 선 (모서리가 살아 있는 관) */
export const wire = (pts, r, k = 5) => pts.slice(1).map((b, i) => { const a = V(...pts[i]), c = V(...b), d = c.clone().sub(a), l = d.length(); return new THREE.CylinderGeometry(r, r, l + r, few(k, 3)).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.divideScalar(l))).translate((a.x + c.x) / 2, (a.y + c.y) / 2, (a.z + c.z) / 2); });
const ext = (pts, t, bevel, seg, m) => new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y))), { depth: t, bevelEnabled: bevel > 0 && Q === 1, bevelSize: bevel, bevelThickness: bevel, bevelSegments: seg, curveSegments: 6 }).applyMatrix4(m);
/** 위에서 본 모양 [[x,z]…], 두께 t */
export const plate = (pts, y, t, bevel = 0.012) => ext(pts, t, bevel, 2, new THREE.Matrix4().makeBasis(V(1, 0, 0), V(0, 0, 1), V(0, -1, 0))).translate(0, y + t, 0);
/** 옆에서 본 모양 [[z,y]…]을 x 쪽으로 두껍게 */
export const slab = (pts, x, t, bevel = 0.008) => ext(pts, t, bevel, 1, new THREE.Matrix4().makeBasis(V(0, 0, 1), V(0, 1, 0), V(-1, 0, 0))).translate(x + t / 2, 0, 0);

/** 단면 표로 만든 차체 겉면. o: {Z, K, wheels, sweep(x비율, z) → z 이동} */
export function shell({ Z, K, wheels, sweep = () => 0, low = 0.14, lean = 0 }) { // lean: 앞코가 위로 갈수록 앞으로 기움
  const F = Object.fromEntries(Object.entries(K).map(([k, a]) => [k, poly(Z, a)])), z0 = Z[0], z1 = Z.at(-1), SP = 0.66;
  const arch = (z) => { for (const w of wheels) { const d = Math.abs(z - w.z); if (d < w.a) return w.y + Math.sqrt(w.a * w.a - d * d); } return 0; };
  /** 위쪽 면: u 0 가운데 → SP 바퀴 위 능선(살짝 각짐) → 1 옆 모서리 */
  const top = (z, u, up = 0) => { const w = F.w(z), f = F.f(z), s = F.s(z), c = F.c(z), v = F.v(z), p = F.p ? F.p(z) : 0.8; const [x, y] = u <= SP ? fold([[0, c], [0.24 * w, lerp(c, v, 0.45)], [0.5 * w, v], [(0.5 + (p - 0.5) * 0.62) * w, lerp(v, f, 0.62)], [p * w, f]], u / SP) : fold([[p * w, f], [lerp(p, 1, 0.55) * w, lerp(f, s, 0.42)], [w, s]], (u - SP) / (1 - SP)); return [x, y + up, z + sweep(x / w, z)]; };
  /** 옆면: u 0 어깨 모서리 → 1 바닥 */
  const sideAt = (z, u) => { const w = F.w(z), s = F.s(z), n = w * F.n(z); return fold([[w, s], [lerp(w, n, 0.5) - F.t(z), lerp(s, low, 0.36)], [n + 0.005, lerp(s, low, 0.68)], [lerp(w, n, 0.35) - 0.03, low]], u); };
  const back = (z, y) => -lean * Math.max(0, F.s(z) - y) * clamp((z - 1.85) / (z0 - 1.85), 0, 1);
  const side = (z, u, out = 0) => { const [x, y] = sideAt(z, u), a = arch(z); return [x + out, Math.max(y, Math.min(a, F.s(z) - 0.012)), z + sweep(1, z) + back(z, y)]; };
  const sideX = (z, y) => { let b = F.w(z); for (let u = 0; u <= 1; u += 0.04) { const p = sideAt(z, u); b = p[0]; if (p[1] <= y) break; } return b; };
  const topY = (z, x) => { for (let u = 0; u < 1; u += 0.03) { const p = top(z, u); if (p[0] >= x) return p[1]; } return F.s(z); };
  const zAt = (t) => lerp(z0, z1, t), val = (q, i) => typeof q === 'function' ? q(i) : q;
  /** 붙이는 조각의 칸을 각선에 맞춤 (안 맞으면 꺾인 곳이 차체 속으로 묻힘) */
  const snap = (u, C, h) => { h = Math.abs(h) * 0.501; for (const c of C) if (Math.abs(u - c) <= h) return c; return u; }, CT = [SP / 2, SP, (1 + SP) / 2], CS = [1 / 3, 2 / 3];
  const along = (f, pts, out) => Array.from({ length: 6 * (pts.length - 1) + 1 }, (_, n) => { const i = Math.min(pts.length - 2, Math.floor(n / 6)), k = n / 6 - i; return V(...f(lerp(pts[i][0], pts[i + 1][0], k), lerp(pts[i][1], pts[i + 1][1], k), out)); });
  /** 겉면에 붙는 조각: 앞뒤 za→zb, 가운데에서 옆 ua(k)→ub(k) */
  const decal = (za, zb, ua, ub, up = 0.004, nu = 30, nv = 5) => grid(nu, nv, (i, j) => { const a = val(ua, i), b = val(ub, i); return top(snap(lerp(za, zb, i), Z, (za - zb) / few(nu, 2)), snap(lerp(a, b, j), CT, (b - a) / few(nv, 2)), up); });
  const sideDecal = (za, zb, ua, ub, out = 0.005, nu = 24, nv = 6) => grid(nu, nv, (i, j) => { const a = val(ua, i), b = val(ub, i); return side(snap(lerp(za, zb, i), Z, (za - zb) / few(nu, 2)), snap(lerp(a, b, j), CS, (b - a) / few(nv, 2)), out); });
  return {
    F, snap, arch, top, side, sideX, topY, decal, sideDecal, zAt,
    /** hole(z, x) 가 참인 곳은 비움 (운전석) */
    skin(hole) { // 표의 칸마다 따로 만든 평평한 면: 만나는 곳의 빛이 뚝 끊겨 칼로 벤 듯 보임
      const out = []; for (let k = 0; k < Z.length - 1; k++) { const a = Z[k], b = Z[k + 1], d = a - b, n = Math.ceil(d / (hole && a < 1.1 && b > -1.2 ? 0.035 : 0.14)), m = Math.ceil(d / (wheels.some((w) => b < w.z + w.a && a > w.z - w.a) ? 0.028 : 0.14));
        for (const [u, v, q] of [[0, SP / 2, 8], [SP / 2, SP, 7], [SP, 1, 2]]) { const at = (i, j) => top(lerp(a, b, i), lerp(u, v, j)); out.push(grid(n, q, at, hole && u < SP && ((i, j) => { const p = at(i, j); return !hole(p[2], p[0]); }))); }
        for (const c of [0, 1, 2]) out.push(grid(m, 2, (i, j) => side(lerp(a, b, i), (c + j) / 3))); }
      return both(out); },
    /** 앞·뒤 막음: y0 아래 끝, d 안쪽으로 파인 깊이 */
    cap(z, y0, d = 0) { return grid(40, 6, (i, j) => { const u = Math.abs(i * 2 - 1), p = top(z, u); const y = lerp(p[1], y0, j); return [p[0] * Math.sign(i * 2 - 1) * lerp(1, 0.97, j), y, p[2] + back(z, y) + d * Math.sin(j * Math.PI) ** 0.6]; }); },
    /** 바퀴집 안쪽과 테두리 */
    wells: () => wheels.flatMap((w) => both(grid(28, 1, (i, j) => { const a = i * Math.PI, z = w.z + Math.cos(a) * w.a, y = w.y + Math.sin(a) * w.a; const xi = w.x - w.t / 2 - 0.035; return [lerp(sideX(z, y) - 0.012, xi, j), lerp(y, Math.min(y, topY(z, xi) - 0.02), j), z + sweep(1, z)]; }))),
    /** 바퀴집 안쪽 벽 (점프 때 반대편이 비치지 않게) */
    liner: () => wheels.flatMap((w) => both(grid(16, 1, (i, j) => { const a = i * Math.PI, x = w.x - w.t / 2 - 0.035, z = w.z + Math.cos(a) * w.a; return [x, lerp(Math.min(w.y + Math.sin(a) * w.a, topY(z, x) - 0.02), low, j), z + sweep(1, z)]; }))),
    lips: (r = 0.016, out = 0) => wheels.flatMap((w) => both(tube(Array.from({ length: 19 }, (_, i) => { const a = lerp(0.02, 0.98, i / 18) * Math.PI, z = w.z + Math.cos(a) * w.a, y = Math.max(low, w.y + Math.sin(a) * w.a); return V(sideX(z, y) + out, y, z + sweep(1, z)); }), r, 40, 6))),
    flares: (wide, out) => wheels.flatMap((w) => [0, 1, 2, 3, 4].flatMap((n) => both(grid(5, 4, (i, j) => { const k = Math.round(j * 4), A = (n + i) * Math.PI / 5, a = A, r = w.a + [0.0, 0.004, 0.03, wide * 0.8, wide][k] + (k > 1 ? 0.045 * (1 / Math.cos(Math.PI / 10) - 1) / 0.0515 * ((Math.cos(Math.PI / 10) / Math.cos((i - 0.5) * Math.PI / 5)) - 0.951) / 0.049 * 1.0 : 0), z = w.z + Math.cos(a) * r, y = Math.min(F.s(z) + 0.01, Math.max(low, w.y + Math.sin(a) * r)); return [sideX(z, y) + [-0.03, out, out, out * 0.55, -0.004][k], y, z + sweep(1, z)]; })))), // 다섯 칸으로 꺾인 각진 덧판
    /** 겉면을 따라가는 선 [[z,u]…] */
    topLine: (pts, r, up = 0.004, n = 30) => both(tube(along(top, pts, up), r, n, 5)),
    sideLine: (pts, r, out = 0.002, n = 24) => both(tube(along(side, pts, out), r, n, 5)),
  };
}

/** 카본 직조 무늬가 가까이서만 보이는 검은 부품 재질 (색은 꼭짓점 색) */
export function trimMat() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.4, roughness: 0.46, envMapIntensity: 1, side: THREE.DoubleSide });
  m.onBeforeCompile = (sh) => { sh.vertexShader = 'varying vec3 vW;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vW=position;'); sh.fragmentShader = 'varying vec3 vW;\n' + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
    {vec3 q=vW*46.;vec2 a=vec2(q.x+q.y*.7,q.z+q.y*.7);float fw=fwidth(a.x)+fwidth(a.y);vec2 c=floor(a);float tw=step(.5,fract((c.x+c.y)*.25));diffuseColor.rgb*=1.+(tw-.5)*.75*smoothstep(1.1,.35,fw)*step(.0045,diffuseColor.b)*step(diffuseColor.r,.05);}`)
      .replace('#include <roughnessmap_fragment>', `float vb=max(vColor.r,max(vColor.g,vColor.b)),mt=smoothstep(.05,.16,vb)*smoothstep(.75,.45,(vb-min(vColor.r,min(vColor.g,vColor.b)))/max(vb,.001)),cb=smoothstep(.0068,.011,vb);float roughnessFactor=mix(mix(.82,.42,cb),.26,mt);`).replace('#include <metalnessmap_fragment>', 'float metalnessFactor=mix(mix(.05,.35,cb),.95,mt);'); };
  m.customProgramCacheKey = () => 'labtrim'; return m;
}
/** 꺾인 선을 따라가는 처마 (램프·구멍 둘레의 입체): pts [[x,y,z]…], dy 선에서 떨어진 높이, out 밖으로, inn 안으로, t 두께 */
export const eave = (pts, dy, out, inn, t) => { const n = pts.length - 1; return grid(n, 3, (i, j) => { const p = pts[Math.round(i * n)], k = Math.round(j * 3); return [p[0], p[1] + dy + (k > 1 ? t : 0), p[2] + (k === 0 || k === 3 ? inn : -out)]; }); };
const ABC = { V: [[0, 1, 0.5, 0], [0.5, 0, 1, 1]], O: [[0, 0, 0, 1], [0, 1, 1, 1], [1, 1, 1, 0], [1, 0, 0, 0]], L: [[0, 1, 0, 0], [0, 0, 1, 0]], T: [[0, 1, 1, 1], [0.5, 1, 0.5, 0]], E: [[0, 0, 0, 1], [0, 1, 1, 1], [0, 0.5, 0.8, 0.5], [0, 0, 1, 0]], M: [[0, 0, 0, 1], [0, 1, 0.5, 0.45], [0.5, 0.45, 1, 1], [1, 1, 1, 0]], B: [[0, 0, 0, 1], [0, 1, 0.9, 1], [0, 0.5, 1, 0.5], [0, 0, 1, 0], [0.95, 1, 0.95, 0]], R: [[0, 0, 0, 1], [0, 1, 1, 1], [1, 1, 1, 0.5], [1, 0.5, 0, 0.5], [0.4, 0.5, 1, 0]] };
/** 뒤에서 읽히는 글자판 (+x가 왼쪽). z(x) 면의 위치 */
export const badge = (text, y, h, gap, z, r = 0.006) => [...text].flatMap((ch, n) => { const w = h * 0.72, x0 = ((text.length - 1) / 2 - n) * gap + w / 2; return ABC[ch].flatMap(([a, b, c, d]) => { const p = (u, v) => { const x = x0 - u * w; return [x, y + v * h, z(x)]; }; return wire([p(a, b), p(c, d)], r, 4); }); });
export const CARBON = '#141820', DARK = '#040507', GUN = '#5c6472';
export const glow = (c) => new THREE.MeshBasicMaterial({ color: c, toneMapped: false });
/** 추진 불길: 원뿔. sharp = 마디가 또렷한 플라스마, 아니면 일렁이는 불 */
export function jetMat(c, sharp) {
  return new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { k: { value: 0 }, t: { value: 0 }, c: { value: new THREE.Color(c) } },
    vertexShader: sharp ? 'varying float z,f;varying vec3 p;uniform float t;void main(){z=-position.z;p=position;vec3 q=position;q.xy+=vec2(sin(z*5.-t*16.),cos(z*4.-t*13.))*.045*z;vec4 m=modelViewMatrix*vec4(q,1.);f=abs(dot(normalize(normalMatrix*vec3(position.xy+1e-5,0.)),normalize(m.xyz)));gl_Position=projectionMatrix*m;}' : 'varying float z;varying vec3 p;void main(){z=-position.z;p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: sharp ? 'varying float z,f;varying vec3 p;uniform float k,t;uniform vec3 c;void main(){vec3 b=c*c*c*vec3(.1,.42,1.);float s=.8+.2*sin(z*9.-t*22.),l=max(0.,1.-z);gl_FragColor=vec4((b*2.6+vec3(.1,.32,.45)*smoothstep(.35,0.,z))*pow(f,1.3)*l*sqrt(l)*s*k,1.);}' : `varying float z;varying vec3 p;uniform float k,t;uniform vec3 c;void main(){float s=${sharp ? '.55+.45*pow(abs(sin(z*15.-t*3.)),3.)' : '.75+.25*sin(z*11.-t*38.+sin(atan(p.y,p.x)*3.+t*9.)*1.6)'};vec3 q=mix(mix(c,vec3(1.,.97,.95),${sharp ? '.3' : '.6'}),c*1.2,smoothstep(0.,${sharp ? '.25' : '.3'},z));gl_FragColor=vec4(q*pow(max(0.,1.-z),1.5)*s*k*1.5,1.);}` });
}
export const jetGeo = (r, sides) => new THREE.CylinderGeometry(r, 0.001, 1, sides, 8, true).rotateX(Math.PI / 2).translate(0, 0, -0.5);

/** 바퀴 한 벌. o: {n 살 수, spoke 바깥쪽 모양 [[r비율, 폭]…], twin, lean 기울기, dish 오목함, rim·rimDark·caliper 색, line, ring, hot} */
export function makeWheels(parent, WH, o) {
  const trim = o.trim, rimM = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.9, roughness: 0.26, envMapIntensity: 1.35, side: THREE.DoubleSide });
  return WH.flatMap((w) => [-1, 1].map((s) => {
    const hub = new THREE.Group(), spin = new THREE.Group(); hub.position.set(s * w.x, w.y, w.z); hub.add(spin); parent.add(hub); const R = w.r, h = w.t / 2, Rr = R * 0.76, L = (pts, n = 44) => new THREE.LatheGeometry(pts.map(([r, x]) => new THREE.Vector2(r, x)), few(n, 8)).rotateZ(-Math.PI / 2 * s);
    const add = (g, m, to) => { const q = new THREE.Mesh(g, m); to.add(q); return q; };
    // 옆면 색 띠, 볼트, 공기 덮개
    const arc = (a0, a1, r0, r1, x, n = 8) => grid(n, 1, (i, j) => { const a = lerp(a0, a1, i), q = lerp(r0, r1, j); return [x, Math.sin(a) * q, Math.cos(a) * q]; });
    const deco = Q === 1 ? [dye(o.mark, [0, 1, 2].map((i) => arc(i * 2.094, i * 2.094 + 0.8, R * 0.835, R * 0.868, s * h * 1.045))), dye('#9aa2b0', Array.from({ length: 10 }, (_, i) => new THREE.CylinderGeometry(0.0085, 0.0085, 0.014, 5).rotateZ(Math.PI / 2).translate(s * h * 1.04, Math.sin(i * 0.6283) * Rr * 0.985, Math.cos(i * 0.6283) * Rr * 0.985))), dye('#3a4260', o.aero ? Array.from({ length: o.n }, (_, i) => { const a = (i + o.aero) / o.n * 6.2832; return arc(a - 0.36, a + 0.36, Rr * 0.66, Rr * 0.9, s * (h * 0.82 - o.dish * 0.12), 6); }) : [])] : [];
    // 고무: 둥근 어깨와 물길 두 줄, 안쪽 어두운 통, 브레이크 원판
    const tread = [[Rr, h * 0.98], [R * 0.8, h * 1.03], [R * 0.93, h * 1.0], [R * 0.985, h * 0.88]]; if (Q === 1) for (const g of [0.36, -0.36]) tread.push([R, h * (g + 0.07)], [R * 0.975, h * (g + 0.06)], [R * 0.975, h * (g - 0.06)], [R, h * (g - 0.07)]); tread.push([R * 0.985, -h * 0.88], [R * 0.93, -h], [Rr, -h]);
    add(merge([deco, dye('#0c0d10', L(tread)), dye('#050608', L([[Rr, -h], [0.02, -h * 0.5]], 24)), dye('#8a909a', L([[R * 0.3, h * 0.1], [R * 0.6, h * 0.1], [R * 0.6, h * 0.0], [R * 0.3, h * 0.0]], 36)), dye('#23262c', Array.from({ length: Q === 1 ? 12 : 0 }, (_, i) => box(0.006, R * 0.2, 0.014, s * h * 0.12, 0, 0, 0.5).translate(0, R * 0.45, 0).applyMatrix4(new THREE.Matrix4().makeRotationX(i / 12 * 6.2832))))]), trim, spin);
    // 휠: 살은 바깥 면 모양을 눌러 오목하게
    const sp = []; for (let i = 0; i < o.n; i++) for (const d of o.twin ? [-o.twin, o.twin] : [0]) {
      const out = o.spoke, pts = [...out.map(([r, q]) => [q * R, r * Rr]), ...[...out].reverse().map(([r, q]) => [-q * R, r * Rr])], g = ext(pts.map(([z, y]) => [z + (o.lean || 0) * (y - 0.3 * Rr), y]), 0.02, 0.006, 1, new THREE.Matrix4().makeBasis(V(0, 0, 1), V(0, 1, 0), V(s, 0, 0)));
      const p = g.attributes.position; for (let j = 0; j < p.count; j++) { const r = Math.min(1, Math.hypot(p.getY(j), p.getZ(j)) / Rr); p.setX(j, p.getX(j) + s * (h * 0.82 - o.dish * (1 - r) ** 1.5)); } g.computeVertexNormals();
      sp.push(g.applyMatrix4(new THREE.Matrix4().makeRotationX(i / o.n * 6.2832 + d)));
    }
    const hx = h * 0.82 - o.dish * 0.75; add(merge([dye(o.rim, sp, L([[Rr * 0.9, h * 0.72], [Rr * 0.96, h * 0.98], [Rr * 1.03, h * 1.05], [Rr * 1.04, h * 0.98], [Rr * 0.97, h * 0.8]])), dye(o.rimDark, L([[Rr * 0.97, h * 0.8], [Rr * 0.9, h * 0.3], [Rr * 0.93, -h * 0.8]]), L([[0.001, hx + 0.045], [R * 0.13, hx + 0.04], [R * 0.17, hx]], 20)), dye(o.caliper, L([[0.001, hx + 0.055], [R * 0.07, hx + 0.052], [R * 0.08, hx + 0.03]], 6))]), rimM, spin);
    if (o.ring) add(new THREE.TorusGeometry(Rr * 1.06, 0.006, 4, 48).rotateY(Math.PI / 2).translate(s * h * 1.03, 0, 0), o.line, spin);
        const a0 = w.z > 0 ? 2.5 : 0.1; add(merge(dye(o.caliper, grid(10, 8, (i, j) => { const a = a0 + i * 0.95, b = j * 6.2832, r = R * 0.55 + Math.cos(b) * R * 0.13; return [s * (h * 0.1 + Math.sign(Math.sin(b)) * Math.abs(Math.sin(b)) ** 0.5 * 0.05), Math.sin(a) * r, Math.cos(a) * r]; }))), trim, hub); // 안 도는 캘리퍼
    return { hub, spin, sg: s, front: w.z > 0, r: R };
  }));
}

/** 차 공통 움직임. 차마다 pose(k 펼친 정도(살짝 넘침), raw 0~1, v, dt, time) 만 다름 */
export function rig({ paint, root, body, wheels, line, jet, jets, pose, hidden = [], jetLen = 1, rise = 9, fall = 5 }) {
  const M = new THREE.Matrix4(), X = V(), st = { lift: 0, idle: 0, fast: 0, steer: 0, roll: 0, spin: 0, n: 0 }, snap = (x) => 1 - (1 - x) ** 3 + 0.3 * Math.sin(x * Math.PI) * x;
  return {
    root, line, parts: { body, wheels, jets, hidden, jet, paint, line }, fire(c) { jet.uniforms.c.value.copy(c); },
    sync(v, dt, time) {
      const e = (r) => 1 - Math.exp(-r * dt), fast = v.mode === 'accel' ? 1 : 0; const L = v.level || 1; st.idle = lerp(st.idle, 0.14 * (L - 1), e(4));
      st.fast = lerp(st.fast, fast, e(fast ? rise : fall)); if (st.fast < 0.001) st.fast = 0; st.steer = lerp(st.steer, v.steerVisual || 0, e(14)); st.roll = lerp(st.roll, clamp((v.latG || 0) / 30, -1, 1) * 0.045, e(8)); st.lift = lerp(st.lift, v.lift || 0, e(11)); st.spin += v.forwardSpeed * dt;
      root.position.copy(v.pos); X.crossVectors(v.up, v.fwd).normalize(); root.quaternion.setFromRotationMatrix(M.makeBasis(X, v.up, v.fwd)); body.rotation.z = st.roll;
      for (const w of wheels) { w.hub.rotation.y = w.front ? -st.steer * 0.32 : 0; w.hub.rotation.z = w.sg * (w.front ? 0.24 : 0.12) * st.lift; w.hub.position.y = w.r - 0.06 * st.lift; w.spin.rotation.x = (st.spin / w.r) % 6.2832; }
      const k = st.fast, warm = st.n++ < 3; // 처음 몇 장은 숨은 부품도 그려서 셰이더를 미리 준비
      for (const h of hidden) h.visible = warm || k > 0.02;
      const f0 = Math.max(k, st.idle); jet.uniforms.k.value = f0 * (0.88 + 0.12 * Math.sin(time * 60)); jet.uniforms.t.value = time; jets.forEach((f, i) => { f.visible = warm || f0 > 0.03; f.scale.set(1, 1, Math.max(0.01, jetLen * f0 * (1.1 + 1.3 * (v.rush?.k || 0)) * (0.9 + 0.1 * Math.sin(time * 47 + i * 2)))); });
      pose(snap(k), k, v, dt, time, [snap(k), snap(k), snap(k)]); // 레벨 부품은 mechKit.js, 여기는 에너지를 쓸 때 펼쳐지는 것
    },
    dispose() { root.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); }); },
  };
}
/** 차체 색 바꾸기: 원래 [앞, 뒤, 아래] 세 색을 고른 색 하나에서 만든 세 색으로 */
export function repaint(paint, list, emissive) { if (!paint) return; const c = new THREE.Color(paint), h = c.getHSL({}); list[0].copy(c); list[1].setHSL((h.h + 0.985) % 1, Math.min(1, h.s * 1.1), h.l * 0.72); list[2].setHSL(h.h, h.s * 0.6, h.l * 0.1); emissive.copy(c).multiplyScalar(0.12); }
