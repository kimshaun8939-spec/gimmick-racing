// 차 레벨(1~5)마다 붙는 날개와 빛. 레벨이 오르면 부품이 하나씩 튀어나와 자리 잡음. 그리기 2번(단단한 날 + 빛)
//   2 뒤 지느러미 / 3 옆 날개 / 4 위 날개와 지느러미를 잇는 빛 고리 / 5 아래 날개와 날개 끝에서 길게 흐르는 두 줄
//   볼트 = 곧고 날카로운 날, 엠버 = 휘어 오르는 불꽃 깃
import * as THREE from 'three';
import { NOISE, BLEND, sizer } from './fxKit.js';

/** [레벨, 뿌리, 휘는 점, 끝, 뿌리 폭, 끝 폭 비율, 뒤로 흐르는 빛 길이] */
const SHAPE = {
  volt: [[2, [0.84, 0.8, -1.5], [0.9, 1.05, -1.9], [1.02, 1.3, -2.5], 0.78, 0.25, 0.25], [3, [0.98, 0.62, -1.55], [1.45, 0.66, -1.85], [1.95, 0.8, -2.45], 0.62, 0.2, 0.55], [4, [0.92, 0.82, -1.75], [1.5, 0.98, -2.1], [2.2, 1.3, -2.85], 0.5, 0.18, 0.8], [5, [0.98, 0.45, -1.7], [1.5, 0.4, -2.1], [2.1, 0.36, -2.8], 0.56, 0.2, 0.9]],
  ember: [[2, [0.8, 0.86, -1.5], [1.0, 1.2, -1.75], [0.84, 1.42, -2.35], 0.66, 0.12, 0.35], [3, [1.02, 0.66, -1.35], [1.75, 0.6, -1.8], [1.9, 1.02, -2.4], 0.7, 0.12, 0.6], [4, [0.96, 0.84, -1.6], [1.7, 1.0, -1.9], [1.75, 1.5, -2.6], 0.6, 0.1, 0.75], [5, [1.0, 0.42, -1.45], [1.95, 0.3, -2.0], [2.25, 0.62, -2.7], 0.66, 0.1, 0.9]],
};
const CACHE = new Map(), Z = new THREE.Vector3(0, 0, 1);
function build(id) {
  if (CACHE.has(id)) return CACHE.get(id); const V = (a) => new THREE.Vector3(...a), solid = { P: [], V: [], L: [], I: [] }, light = { P: [], V: [], L: [], K: [], U: [], I: [] };
  const grid = (o, nu, nv, pivot, lv, fn, kind) => { const b = o.P.length / 3; for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { const p = fn(i / nu, j / nv); o.P.push(p.x, p.y, p.z); o.V.push(pivot.x, pivot.y, pivot.z); o.L.push(lv); if (kind != null) { o.K.push(kind); o.U.push(i / nu, j / nv); } } for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = b + i * (nv + 1) + j; o.I.push(a, a + nv + 1, a + 1, a + 1, a + nv + 1, a + nv + 2); } };
  for (const [lv, a, c, t, w, tip, back] of SHAPE[id] || SHAPE.volt) for (const s of [-1, 1]) {
    const m = (q) => V([q[0] * s, q[1], q[2]]), curve = new THREE.QuadraticBezierCurve3(m(a), m(c), m(t)), root = m(a), wide = (u) => w * (1 - (1 - tip) * u ** 0.8), nor = (u) => curve.getTangent(u).cross(Z).normalize(), edge = (u, k) => curve.getPoint(u).addScaledVector(Z, k * wide(u) / 2);
    grid(solid, 14, 8, root, lv, (u, v) => { const q = v * 6.2832; return edge(u, Math.cos(q)).addScaledVector(nor(u), Math.sin(q) * 0.032 * (1 - 0.6 * u)); });
    for (const [k, r] of [[-1, 0.02], [1, 0.011]]) grid(light, 14, 4, root, lv, (u, v) => { const q = v * 6.2832; return edge(u, k).add(new THREE.Vector3(0, Math.sin(q) * r, Math.cos(q) * r)); }, 0); // 날 가장자리의 빛
    grid(light, 10, 6, root, lv, (u, v) => edge(u, -1).add(new THREE.Vector3(0, 0, -v * back * (0.45 + 0.55 * Math.sin(3.14 * (0.15 + 0.7 * u))))), 1); // 날 뒤로 흐르는 얇은 막
    if (lv === 4) grid(light, 30, 2, V([t[0] * s, t[1], t[2]]), 5, (u, v) => V([t[0] * s, t[1] + (v - 0.5) * 0.07, t[2] - u]), 2); // 날개 끝의 긴 줄 (길이는 셰이더에서)
  }
  const f = (SHAPE[id] || SHAPE.volt)[0][3], arc = (r) => (u, v) => { const x = u * 2 - 1, q = v * 6.2832; return V([x * f[0], f[1] + 0.16 * (1 - x * x) + Math.sin(q) * r, f[2] + 0.1 * x * x + Math.cos(q) * r]); }; grid(light, 24, 4, V([0, f[1] - 0.2, f[2]]), 4, arc(0.016), 0); // 두 지느러미를 잇는 고리
  const geo = (o) => { const g = new THREE.BufferGeometry(), A = (k, d, n) => g.setAttribute(k, new THREE.Float32BufferAttribute(d, n)); A('position', o.P, 3); A('aV', o.V, 3); A('aL', o.L, 1); if (o.K) { A('aK', o.K, 1); A('aU', o.U, 2); } g.setIndex(o.I); if (!o.K) g.computeVertexNormals(); return g; };
  const r = [geo(solid), geo(light)]; CACHE.set(id, r); return r;
}
/** 부품이 제자리까지 튀어나오는 정도: 살짝 넘쳤다 돌아옴 */
const POP = 'float pop(float l){float x=clamp(uUp-l+1.,0.,1.);return x<=0.?0.:1.-pow(1.-x,3.)+.35*sin(x*3.14159)*x;}';
export class LevelKit {
  /** color 단단한 날의 색, ecol 차의 에너지 색(GLSL) */
  constructor(root, U, id, color, ecol) {
    const [a, b] = build(id).map((g) => g.clone()), up = this.up = { value: 1 }; this.n = 0;
    const mat = new THREE.MeshStandardMaterial({ color, metalness: 0.55, roughness: 0.3, side: THREE.DoubleSide, envMapIntensity: 1.2 });
    mat.onBeforeCompile = (sh) => { sh.uniforms.uUp = up; sh.vertexShader = 'attribute vec3 aV;attribute float aL;uniform float uUp;' + POP + '\n' + sh.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed=aV+(position-aV)*pop(aL);'); }; mat.customProgramCacheKey = () => 'levelkit';
    this.solid = new THREE.Mesh(a, mat);
    this.light = new THREE.Mesh(b, new THREE.ShaderMaterial({ ...BLEND, uniforms: { ...U, uUp: up }, vertexShader: `attribute vec3 aV;attribute float aL,aK;attribute vec2 aU;varying vec2 vU;varying float vK,vA,vL;varying vec3 vP;uniform float uUp,uLen,uBurn,uPx;uniform vec2 uPath;${POP}
      void main(){vU=aU;vK=aK;vL=aL;float g=pop(aL);vec3 p=position;vA=step(.02,g);
        if(aK>1.5){float far=aU.x*(2.+7.*uLen*(1.+.5*uBurn));p.z=aV.z-far;p.x+=-uPath.x*far+uPath.y*far*far*.5;vA*=clamp(uUp-aL+1.,0.,1.);}else if(aK>.5)p.z=aV.z+(p.z-aV.z)*(1.+.7*uBurn*aU.y*.4),p=aV+(p-aV)*g;else p=aV+(p-aV)*g;
        vP=p;vec4 m=modelViewMatrix*vec4(p,1.);vA*=smoothstep(.8,2.6,-m.z);gl_Position=projectionMatrix*m;}`,
      fragmentShader: `varying vec2 vU;varying float vK,vA,vL;varying vec3 vP;${NOISE}${ecol}
      void main(){if(vA<.01)discard;vec3 c=ecol(2.6,vP*.6);
        if(vK<.5){gl_FragColor=vec4((c*1.25+HOT*.22)*vA,.9*vA);}
        else if(vK<1.5){float n=en(vec3(vP.xy*2.6,vP.z*1.5+uT*3.2)),s=pow(1.-abs(2.*en(vec3(vP.xy*5.+n,vP.z*1.1+uT*4.5))-1.),3.),v=pow(1.-vU.y,1.5)*(.3+.45*n+.6*s)*(.75+.5*uBurn);gl_FragColor=vec4(c*v*vA,v*.55*vA);}
        else{float y=abs(vU.y*2.-1.),v=(1.-y*y)*pow(1.-vU.x,1.3)*smoothstep(0.,.03,vU.x)*.8;gl_FragColor=vec4((c*v*1.2+HOT*v*v*.2)*vA,v*.6*vA);}}` })); sizer(this.light, U);
    for (const m of [this.solid, this.light]) { m.frustumCulled = false; root.add(m); } this.light.renderOrder = 5;
  }
  /** lv 지금 레벨. 바뀌면 부품이 하나씩 펴짐 */
  update(lv, dt) { const d = lv - this.up.value; this.up.value += Math.sign(d) * Math.min(Math.abs(d), dt * 2.4); const on = this.n++ < 3 || this.up.value > 1.01; this.solid.visible = this.light.visible = on; }
  dispose() { for (const m of [this.solid, this.light]) { m.removeFromParent(); m.geometry.dispose(); m.material.dispose(); } }
}
