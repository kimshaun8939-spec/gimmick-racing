// 드리프트 말고도 할 일: 전류선(미끄러지지 않고 따라가면 에너지가 참)과 가속 문(에너지를 쓰며 지나가면 더 오래감)
// 자리는 track.rails [{s0,s1,x0,x1}] · track.gates [{s,x}]. 없으면 곧은 길을 찾아 번갈아 놓음
import * as THREE from 'three';
import { clamp, spot, lerp } from './core.js';

const HALF = 1.7, GATE = 3.4, SINK = { x: 0, k: 0 };
const arch = (r, s) => { const u = clamp((s - r.s0) / (r.s1 - r.s0), 0, 1); return 0.3 + (r.up || 0) * Math.pow(4 * u * (1 - u), 0.8); };
const bend = (r, s) => { const u = clamp((s - r.s0) / (r.s1 - r.s0), 0, 1); return lerp(r.x0, r.x1, u * u * (3 - 2 * u)); };

/** 곧은 길 찾기: 점프대와 끊긴 곳 근처는 뺌 */
function layout(t) {
  const no = [...(t.ramps || []).map((q) => [q.s - 50, q.s + q.len + 25]), ...(t.gaps || []).map((g) => [g.s0 - 70, g.s1 + 90]), [0, 60], [t.length - 130, t.length]];
  const ok = (s) => Math.abs(t.curv(s)) < 0.0022 && !no.some(([a, b]) => s > a && s < b), rails = [], gates = []; let a = -1, n = 0;
  for (let s = 0; s <= t.length; s += 4) {
    if (ok(s)) { if (a < 0) a = s; continue; }
    if (a >= 0 && s - a > 84) { const L = s - a, x = Math.min(5.5, t.W * 0.42) * (n % 2 ? -1 : 1), cut = L > 230 ? a + L * 0.55 : n % 2 ? a : s; if (cut > a) rails.push({ s0: a + 8, s1: cut - 8, x0: -x, x1: x }); if (cut < s) for (let q = cut + 24, i = 0; q < s - 8; q += 58, i++) gates.push({ s: q, x: x * (i % 2 ? -0.7 : 0.8) }); n++; }
    a = -1;
  }
  return { rails, gates };
}
/** 공중으로 떠오르는 전류선, 뛰면 지나가는 높이: 이어진 문 묶음을 하나 걸러 바꿔 놓음 (드리프트·전류선·문·점프가 번갈아 나오게) */
function orbits(t, gates) {
  const out = [], sets = []; for (const g of [...gates].sort((p, q) => p.s - q.s)) { const l = sets.at(-1); if (l && g.s - l.at(-1).s < 90) l.push(g); else sets.push([g]); }
  const near = (s) => (t.ramps || []).some((q) => s > q.s - 150 && s < q.s + q.len + 20) || (t.gaps || []).some((g) => s > g.s0 - 130 && s < g.s1 + 60);
  let n = 0; for (const l of sets) { if (near(l[0].s) || n++ % 2) continue; const s = l[0].s - 16; out.push({ s0: s, s1: s + 84, x0: l[0].x, x1: l[0].x, up: 4.4 }); for (const g of l) gates.splice(gates.indexOf(g), 1); }
  return out;
}

/** 길 위를 흐르는 플라즈마: x = 퍼진 몸통, y = 밝은 심. x는 -1~1, y는 길 거리(m) */
export const FLOW = `float h2(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);}float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1.,0.)),f.x),mix(h2(i+vec2(0.,1.)),h2(i+1.),f.x),f.y);}
      vec2 flow(float x,float y,float t){float sway=(n2(vec2(y*.07-t*.8,3.))-.5)*.7,u=x-sway*(1.-x*x);float w=n2(vec2(u*1.3+7.,y*.12-t*1.3));
      float a=n2(vec2(u*3.2+w*2.6,y*.11-t*2.1)),b=n2(vec2(u*6.5-w*3.1,y*.2-t*3.1+9.)),e=exp(-u*u*4.5)*smoothstep(1.,.7,abs(x));
      float r1=pow(1.-abs(2.*a-1.),5.),r2=pow(1.-abs(2.*b-1.),7.);return vec2((.22+.5*a+r1*.65+r2*.3)*e,(pow(r1,2.5)+r2*r1*.8)*exp(-u*u*6.)*smoothstep(1.,.7,abs(x)));}`;
/** 빛을 얹되 진한 곳은 바닥을 가려, 밝은 길에서도 색이 하얗게 타지 않음 (셰이더는 알파에 가리는 정도를 넣음) */
export const GLOW = { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };
const time = { value: 0 }, live = { value: 0 };
function railMesh(list) {
  const P = [], A = [], I = [], o = spot();
  for (const [t, rails] of list) for (const r of rails) { for (const tilt of r.up ? [0, 1] : [0]) { const n = Math.round((r.s1 - r.s0) / 3), b = P.length / 3; for (let i = 0; i <= n; i++) { const s = lerp(r.s0, r.s1, i / n), e = Math.min(i, n - i) * 3; for (const sd of [-1, 1]) { t.place(s, bend(r, s) + (tilt ? 0 : sd * (r.up ? 1.1 : HALF)), r.up ? arch(r, s) + tilt * sd * 0.8 : 0.06, o); P.push(o.pos.x, o.pos.y, o.pos.z); A.push(sd, s, Math.min(1, e / 14), r.id); } if (i < n) { const k = b + i * 2; I.push(k, k + 1, k + 2, k + 2, k + 1, k + 3); } } } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('a', new THREE.Float32BufferAttribute(A, 4)); g.setIndex(I);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, ...GLOW, uniforms: { t: time, on: live, at: { value: 0 }, c: { value: new THREE.Color('#59ffd2') } },
    vertexShader: 'attribute vec4 a;varying vec4 v;varying float near;void main(){v=a;vec4 m=modelViewMatrix*vec4(position,1.);near=smoothstep(2.,8.,length(m.xyz));gl_Position=projectionMatrix*m;}',
    fragmentShader: `varying vec4 v;varying float near;uniform float t,on,at;uniform vec3 c;${FLOW}
      void main(){float x=v.x,y=v.y,me=on*(1.-step(.5,abs(v.w-at)));vec2 q=flow(x/(1.+.35*me),y,t*(1.+.25*me));
      float d=fwidth(x),edge=smoothstep(.04+d,.0,abs(abs(x)-.95))*.35,chev=smoothstep(.62,.7,fract((y-abs(x)*2.2)/9.-t*1.5))*smoothstep(.95,.3,abs(x))*.16;
      gl_FragColor=vec4(c*(q.x*(.8+.25*me)+edge+chev)+mix(c,vec3(1.),.6)*q.y*(.75+.3*me),min(.8,q.x*.85))*v.z*near;}` }));
  m.frustumCulled = false; m.renderOrder = 2; return m;
}
/** 문: 안쪽으로 휘어 오르는 금속 날개 한 쌍. 안쪽 날을 따라 빛줄, 바닥에는 화살 세 개. k: 빛나는 정도(0이면 금속), u: 빛이 흐르는 자리 */
function gateGeo() {
  const P = [], N = [], K = [], V3 = (x, y, z) => new THREE.Vector3(x, y, z), add = (g, k, u) => { g = g.index ? g.toNonIndexed() : g; g.computeVertexNormals(); const p = g.attributes.position, n = g.attributes.normal; for (let i = 0; i < p.count; i++) { P.push(p.getX(i), p.getY(i), p.getZ(i)); N.push(n.getX(i), n.getY(i), n.getZ(i)); K.push(k, u(p.getX(i), p.getY(i), p.getZ(i))); } };
  const blade = (pts, hole) => { const q = new THREE.Shape(); q.moveTo(...pts[0]); for (const c of pts.slice(1)) c.length > 2 ? q.quadraticCurveTo(...c) : q.lineTo(...c); if (hole) { const h = new THREE.Path(); h.moveTo(...hole[0]); for (const c of hole.slice(1)) h.lineTo(...c); q.holes.push(h); } return new THREE.ExtrudeGeometry(q, { depth: 0.34, bevelEnabled: true, bevelSize: 0.07, bevelThickness: 0.07, bevelSegments: 1, curveSegments: 9 }); };
  const main = blade([[0, 0], [0.75, 2.6, -0.85, 4.9], [-0.35, 5], [1.35, 3, 1.15, 0]], [[0.52, 0.7], [0.85, 0.7], [0.72, 2.2], [0.5, 2.6]]), rear = blade([[0.9, 0], [1.3, 1.9, 0.75, 3.2], [1.95, 1.7, 1.85, 0]]);
  for (const sd of [-1, 1]) {
    const put = (g, z, tilt) => { g = g.clone().rotateX(-tilt).translate(GATE, 0, z); if (sd < 0) { g.scale(-1, 1, 1); if (g.index) g = g.toNonIndexed(); const p = g.attributes.position; for (let i = 0; i < p.count; i += 3) { const x = p.getX(i), y = p.getY(i), w = p.getZ(i); p.setXYZ(i, p.getX(i + 1), p.getY(i + 1), p.getZ(i + 1)); p.setXYZ(i + 1, x, y, w); } } return g; };
    add(put(main, -0.2, 0.16), 0, (x, y) => y / 5); add(put(rear, -1.1, 0.26), 0, (x, y) => y / 5);
    const edge = new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(V3(-0.08, 0.05, 0.17), V3(0.68, 2.6, 0.17), V3(-0.9, 4.95, 0.17)), 16, 0.13, 5); add(put(edge, -0.2, 0.16), 1, (x, y) => y / 5);
    const back = new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(V3(1.95, 0.1, 0.17), V3(2.02, 1.7, 0.17), V3(0.8, 3.25, 0.17)), 10, 0.08, 4); add(put(back, -1.1, 0.26), 0.7, (x, y) => y / 5);
  }
  for (let i = 0; i < 3; i++) for (const sd of [-1, 1]) { const z = -1.5 + i * 2.1, g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0.07, z + 1.1, sd * 2.5, 0.07, z - 0.7, sd * 2.5, 0.07, z - 1.5, 0, 0.07, z + 1.1, sd * 2.5, 0.07, z - 1.5, 0, 0.07, z + 0.3], 3)); add(g, 0.8, () => 1 - i * 0.28); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('k', new THREE.Float32BufferAttribute(K, 2)); return g;
}

export class Gimmicks {
  constructor(G, tracks) {
    this.list = tracks.map((t) => { const d = t.rails || t.gates ? { rails: t.rails || [], gates: t.gates || [] } : layout(t); const gates = d.gates.map((g) => ({ ...g, hit: -9 })), orbs = t.orbs || orbits(t, gates); return [t, d.rails, gates, orbs]; });
    let id = 0; for (const [, r] of this.list) for (const q of r) q.id = id++; for (const l of this.list) for (const q of l[3]) q.id = id++;
    this.rail = railMesh(this.list.map(([t, r, , a]) => [t, [...r, ...a]])); G.scene.add(this.rail); this.hue = new THREE.Color(G.car.color);
    const all = this.list.flatMap(([t, , g]) => g.map((q) => [t, q])), m = this.gate = new THREE.InstancedMesh(gateGeo(), new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { t: time, hot: { value: 0 }, c: { value: this.hue } },
      vertexShader: 'attribute vec2 k;attribute float hit;varying vec2 vK;varying float vH;varying vec3 vN,vV;void main(){vK=k;vH=hit;vN=normalize(normalMatrix*mat3(instanceMatrix)*normal);vec3 p=position;p.x*=1.+hit*.14;vec4 q=modelViewMatrix*instanceMatrix*vec4(p,1.);vV=-normalize(q.xyz);gl_Position=projectionMatrix*q;}',
      fragmentShader: 'varying vec2 vK;varying float vH;varying vec3 vN,vV;uniform float t,hot;uniform vec3 c;void main(){vec3 n=normalize(vN);if(!gl_FrontFacing)n=-n;float f=pow(1.-abs(dot(n,vV)),3.),up=n.y*.5+.5,run=smoothstep(.55,1.,fract(vK.y*.9-t*1.6));vec3 m=mix(vec3(.006,.007,.012),vec3(.045,.052,.08),up*up)+vec3(.12,.15,.22)*f+c*(.012+.07*hot)*(.3+vK.y);vec3 e=mix(c*c*1.25,vec3(1.1),clamp(run*.45+hot*.3,0.,.8))*(.85+run*.5+hot*.3);gl_FragColor=vec4(mix(m,e,vK.x)+mix(c,vec3(1.),.4)*vH*(.05+.5*vK.x),1.);\n#include <colorspace_fragment>\n}' }), Math.max(1, all.length));
    m.count = all.length; m.frustumCulled = false; this.hits = new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, all.length)), 1); m.geometry.setAttribute('hit', this.hits); const M = new THREE.Matrix4(), o = spot(); this.all = all.map((a) => a[1]);
    all.forEach(([t, q], i) => { t.place(q.s, q.x, 0, o); m.setMatrixAt(i, M.makeBasis(o.right.negate(), o.up, o.fwd).setPosition(o.pos)); }); G.scene.add(m);
  }
  /** 곧 만날 공중 전류선 */
  orbsAhead(G) { const s = G.st.s; return this.here(G)[3].find((a) => a.s0 > s - 60 && a.s0 - s < 110); }
  here(G) { return this.list.find((l) => l[0] === G.track) || this.list[0]; }
  step(G, s0, dt) {
    const s = G.st, [, rails, gates, orbs] = this.here(G), air = G.air || s.h > 0.5;
    const on = (r) => s.s > r.s0 && s.s < r.s1, r = air ? orbs.find(on) : !G.dir && rails.find(on), near = r ? clamp(HALF + 0.9 + (air ? 0.8 : 0) - Math.abs(s.x - bend(r, s.s)), 0, 1) * (air ? clamp(3.2 - Math.abs(s.h + 0.6 - arch(r, s.s)), 0, 1) : 1) : 0;
    G.sip = near; if (r && G.main) this.rail.material.uniforms.at.value = r.id;
    if (near) { if (!air) G.hold = Math.min(1, G.hold + dt * near * 3.6); // 드리프트처럼 이어 탈수록 빨리 참 (그냥 달리면 3씩 식음)
      G.e = Math.min(1, G.e + (air ? 0.55 : 0.28 * (1 + 1.9 * G.hold)) * near * dt); s.v += 7 * near * dt; G.tick = (G.tick || 0) - dt; if (G.tick < 0) { G.tick = 0.09; G.spark('#8dffe0', 3); } }
    for (const g of gates) if (g.s > s0 && g.s <= s.s && !air && Math.abs(s.x - g.x) < GATE + 0.3) {
      g.hit = G.t; const b = G.burn;
      if (b) { G.chain = G.t - (G.gateT ?? -9) < 3 ? G.chain + 1 : 1; G.gateT = G.t; b.t = Math.max(0, b.t - 0.8); s.v += 3; G.boost = Math.min(1, G.boost + 0.3); G.wins++; G.sound.good(G.chain); G.sparkAt(G.player.view.pos, this.hue, 26); if (G.chain > 1) G.say('가속 문 ×' + G.chain, 'good'); }
      else { G.e = Math.min(1, G.e + 0.05); G.sound.tick(); }
    }
  }
  /** 자동 운전이 노릴 옆 위치 */
  aim(G) {
    const s = G.st, use = (q) => !G.skip?.(q.id ?? q.s), rails = this.here(G)[1].filter(use), gates = this.here(G)[2], g = gates.find((g) => g.s > s.s && g.s - s.s < 90 && use(g)); if (g) { SINK.x = g.x; SINK.k = 1; return SINK; }
    const u = this.orbsAhead(G); if (u) { SINK.x = u.x0; SINK.k = 1; return SINK; }
    const r = rails.find((r) => s.s > r.s0 - 60 && s.s < r.s1 - 6); SINK.x = r ? bend(r, s.s + s.v * 0.25) : 0; SINK.k = r ? 1 : 0; return SINK;
  }
  gatesAhead(G) { return this.here(G)[2].some((g) => g.s > G.st.s && g.s - G.st.s < 130); }
  draw(G, dt) {
    time.value = G.t; live.value = lerp(live.value, G.sip || 0, Math.min(1, dt * 12)); const u = this.gate.material.uniforms.hot; u.value = lerp(u.value, G.burn ? 1 : 0, Math.min(1, dt * 8));
    this.all.forEach((q, i) => { this.hits.array[i] = Math.max(0, 1 - (G.t - q.hit) * 2.2); }); this.hits.needsUpdate = true;
  }
}
