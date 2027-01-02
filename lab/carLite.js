// 상대용 가벼운 차: 낮은 정밀도로 만든 차를 접힌 자세·펼친 자세 두 번 재서 한 덩어리로 구움 (차체 1 + 바퀴 4 + 추진 불길 1 = 그리기 6번)
import * as THREE from 'three';
import { V, lerp, clamp, setQuality } from './carKit.js';

/** make() 로 만든 차(rig)를 가볍게. make 안에서는 정밀도가 낮아짐 */
export function lighten(make) {
  setQuality(0.365); let m; try { m = make(); } finally { setQuality(1); }
  const { body, wheels, jets, hidden, jet, paint: P, line } = m.parts, root = m.root, v = { pos: V(), up: V(0, 1, 0), fwd: V(0, 0, 1), vel: V(), forwardSpeed: 0, mode: 'normal', steerVisual: 0, rush: { k: 0 } };
  const skip = new Set(jets), hid = new Set(hidden), wheelSet = new Set(wheels.map((w) => w.hub)), list = [];
  const walk = (o, h) => { if (skip.has(o) || wheelSet.has(o)) return; h = h || hid.has(o); if (o.isMesh) list.push([o, h]); o.children.forEach((c) => walk(c, h)); }; walk(body, false);
  // 재질 → [금속, 거침, 빛남, 종류(1 차체 2 선빛)]
  const kind = (a) => a === P ? [0.5, 0.26, 0, 1] : a === line ? [0, 1, 1, 2] : a.isMeshBasicMaterial ? [0, 1, 1, 0] : a.transparent ? [0.5, 0.08, 0, 0] : [a.metalness, a.roughness, 0, 0];
  const a = V(), n = V(), c = new THREE.Color(), N3 = new THREE.Matrix3();
  /** 지금 자세의 점들 */
  const points = (o, out) => { const g = o.geometry, p = g.attributes.position, q = g.morphAttributes.position?.[0], k = q ? o.morphTargetInfluences[0] : 0, M = o.matrixWorld; for (let i = 0; i < p.count; i++) { a.fromBufferAttribute(p, i); if (q) a.lerp(n.fromBufferAttribute(q, i), k); a.applyMatrix4(M); out.push(a.x, a.y, a.z); } };
  const bake = (items) => { // 색·법선·재질 값
    const nor = [], col = [], mat = [], idx = []; let b = 0; for (const [o] of items) { const g = o.geometry, p = g.attributes.position, q = g.attributes.normal, K = g.attributes.color, t = kind(o.material); N3.getNormalMatrix(o.matrixWorld);
      for (let i = 0; i < p.count; i++) { n.fromBufferAttribute(q, i).applyMatrix3(N3).normalize(); nor.push(n.x, n.y, n.z); if (t[3]) c.set('#fff'); else c.copy(o.material.color); if (K && o.material.vertexColors) { c.r *= K.getX(i); c.g *= K.getY(i); c.b *= K.getZ(i); } col.push(c.r, c.g, c.b); mat.push(...t); }
      if (g.index) for (const i of g.index.array) idx.push(i + b); else for (let i = 0; i < p.count; i++) idx.push(i + b); b += p.count; }
    return { nor, col, mat, idx };
  };
  const geo = (pos, B) => { const g = new THREE.BufferGeometry(), f = (k, d, s) => g.setAttribute(k, new THREE.Float32BufferAttribute(d, s)); f('position', pos, 3); f('normal', B.nor, 3); f('color', B.col, 3); f('aM', B.mat, 4); g.setIndex(B.idx); return g; };
  const settle = (mode) => { v.mode = mode; for (let i = 0; i < 60; i++) m.sync(v, 0.1, 0); root.updateMatrixWorld(true); };
  settle('normal'); const lineC = line.color.clone(), B = bake(list), p0 = []; for (const [o, h] of list) { const s = p0.length; points(o, p0); if (h) { let x = 0, y = 0, z = 0; const e = (p0.length - s) / 3; for (let i = s; i < p0.length; i += 3) { x += p0[i]; y += p0[i + 1]; z += p0[i + 2]; } for (let i = s; i < p0.length; i += 3) { p0[i] = x / e; p0[i + 1] = y / e - 0.2; p0[i + 2] = z / e + 0.3; } } } // 접혔을 때 숨는 부품은 한 점으로
  const wg = wheels.map((w) => { const it = []; w.spin.traverse((o) => o.isMesh && it.push([o])); const W = bake(it), q = []; for (const [o] of it) points(o, q); w.hub.getWorldPosition(a); for (let i = 0; i < q.length; i += 3) { q[i] -= a.x; q[i + 1] -= a.y; q[i + 2] -= a.z; } return geo(q, W); });
  settle('accel'); const p1 = []; for (const [o] of list) points(o, p1);
  const G = geo(p0, B); G.morphAttributes.position = [new THREE.Float32BufferAttribute(p1, 3)];
  // 추진 불길을 한 덩어리로
  const jp = [], jo = [], ji = []; for (const o of jets.slice(0, 4)) { const p = o.geometry.attributes.position, b = jp.length / 3; o.getWorldPosition(a); if (Math.abs(a.x) > 1) continue; for (let i = 0; i < p.count; i++) { jp.push(p.getX(i), p.getY(i), p.getZ(i)); jo.push(a.x, a.y, a.z); } for (const i of o.geometry.index.array) ji.push(i + b); }
  const JG = new THREE.BufferGeometry(); JG.setAttribute('position', new THREE.Float32BufferAttribute(jp, 3)); JG.setAttribute('aO', new THREE.Float32BufferAttribute(jo, 3)); JG.setIndex(ji);
  const em = P.emissive.clone(), lo = root.clone(false), hubs = wheels.map((w) => ({ f: w.front, r: w.r, s: w.sg, p: w.hub.position.clone() })); m.dispose();

  const U = { uK: { value: 0 }, uLine: { value: lineC.clone() }, uEm: { value: em } }, mat = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 1, roughness: 1, envMapIntensity: 1.1, side: THREE.DoubleSide });
  mat.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, U);
    sh.vertexShader = 'attribute vec4 aM;varying vec4 vM;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vM=aM;');
    sh.fragmentShader = 'varying vec4 vM;uniform float uK;uniform vec3 uLine,uEm;\n' + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n float pt=step(.5,vM.w)*step(vM.w,1.5),ln=step(1.5,vM.w);vec3 gl=vColor*mix(vec3(1.),uLine,ln)*step(.5,vM.z);diffuseColor.rgb*=(1.-step(.5,vM.z))*mix(1.,.62,pt*uK);')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=vM.y;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=vM.x;').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=gl+uEm*vColor*pt*2.*(1.-uK);'); };
  mat.customProgramCacheKey = () => 'lablite';
  const r = lo, bd = new THREE.Group(); r.add(bd); const add = (g, q) => { const o = new THREE.Mesh(g, q); bd.add(o); return o; }, car = add(G, mat), W = wg.map((g, i) => { const o = add(g, mat); o.position.copy(hubs[i].p); o.rotation.order = 'YXZ'; return o; });
  const J = { k: { value: 0 }, t: { value: 0 }, l: { value: 1 }, c: jet.uniforms.c }, jm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: J, vertexShader: 'attribute vec3 aO;varying float z;uniform float l;void main(){z=-position.z;gl_Position=projectionMatrix*modelViewMatrix*vec4(aO+position*vec3(1.,1.,l),1.);}', fragmentShader: 'varying float z;uniform float k,t;uniform vec3 c;void main(){gl_FragColor=vec4(mix(mix(c,vec3(1.),.25),c*c*1.3,smoothstep(0.,.3,z))*pow(max(0.,1.-z),1.5)*(.8+.2*sin(z*12.-t*30.))*k*1.1,1.);}' }), jt = add(JG, jm); jt.frustumCulled = false; car.morphTargetInfluences = [0];
  const M = new THREE.Matrix4(), X = V(), st = { fast: 0, steer: 0, roll: 0, lift: 0, spin: 0, n: 0 }, snap = (x) => 1 - (1 - x) ** 3 + 0.3 * Math.sin(x * Math.PI) * x;
  return { root: r, line: null, lite: true, fire(q) { J.c.value.copy(q); },
    sync(v, dt, time) {
      const e = (q) => 1 - Math.exp(-q * dt), f = v.mode === 'accel' ? 1 : 0; const L = v.level || 1; st.open = lerp(st.open || 0, (L - 1) / 4, e(6)); st.idle = lerp(st.idle || 0, 0.14 * (L - 1), e(4)); st.fast = lerp(st.fast, f, e(f ? 8 : 4.5)); if (st.fast < 0.001) st.fast = 0; st.steer = lerp(st.steer, v.steerVisual || 0, e(14)); st.roll = lerp(st.roll, clamp((v.latG || 0) / 30, -1, 1) * 0.045, e(8)); st.lift = lerp(st.lift, v.lift || 0, e(11)); st.spin += v.forwardSpeed * dt;
      r.position.copy(v.pos); X.crossVectors(v.up, v.fwd).normalize(); r.quaternion.setFromRotationMatrix(M.makeBasis(X, v.up, v.fwd)); bd.rotation.z = st.roll;
      W.forEach((w, i) => { const h = hubs[i]; w.rotation.set((st.spin / h.r) % 6.2832, h.f ? -st.steer * 0.32 : 0, h.s * (h.f ? 0.24 : 0.12) * st.lift); w.position.y = h.r - 0.06 * st.lift; });
      const k = st.fast; car.morphTargetInfluences[0] = Math.max(snap(k), snap(st.open)); U.uK.value = k; U.uLine.value.copy(lineC).lerp(J.c.value, k).multiplyScalar(0.95 + k); const f0 = Math.max(k, st.idle); J.k.value = f0 * (0.88 + 0.12 * Math.sin(time * 60)); J.t.value = time; J.l.value = Math.max(0.01, f0 * (1.3 + 1.3 * (v.rush?.k || 0))); jt.visible = st.n++ < 3 || f0 > 0.03;
    },
    dispose() { r.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); }); } };
}
