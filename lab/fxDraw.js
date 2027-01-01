// 모으는 중: 길바닥과 공기의 에너지가 차로 빨려 들어옴. 길에서 떠올라 뒤로 쓸려 갔다가 휘어져 차체에 스며들고, 닿은 자리가 잠깐 밝아짐
//   모양은 차마다: 볼트 = 꺾이며 끌려오는 전기 가닥·조각 / 엠버 = 소용돌이치는 불씨·열기 띠 (style.draw = { wob, frag, to, w, tail })
import * as THREE from 'three';
import { V, NOISE, BLEND, sizer } from './fxKit.js';

const N = 120, SEG = 15, HITS = 6;
export class Draw {
  constructor(root, U, st) {
    this.st = st.draw; this.U = U; this.got = 0; this.acc = 0; this.h = 0; this.q = Array.from({ length: N }, () => ({ t: 9, d: 1, on: false, to: V() }));
    const c = N * (SEG + 1) * 2, g = this.g = new THREE.BufferGeometry(), I = [], u = new Float32Array(c * 2); for (const k of ['position', 'aB', 'aC', 'aS']) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(c * 3), 3)); g.setAttribute('aT', new THREE.BufferAttribute(new Float32Array(c * 3).fill(-99), 3));
    for (let i = 0; i < N; i++) for (let j = 0; j <= SEG; j++) { const o = (i * (SEG + 1) + j) * 2; u.set([j / SEG, -1, j / SEG, 1], o * 2); if (j < SEG) I.push(o, o + 1, o + 2, o + 2, o + 1, o + 3); } g.setAttribute('aU', new THREE.BufferAttribute(u, 2)); g.setIndex(I);
    this.m = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...BLEND, uniforms: U, vertexShader: `attribute vec3 aB,aC,aS,aT;attribute vec2 aU;varying vec2 vU;varying vec3 vS;varying float vL,vP,vR;uniform float uT,uBurn,uFire,uPx;
      float h(float n){return fract(sin(n*12.9898)*43758.5453)*2.-1.;}float zz(float s,float d){float i=floor(s);return mix(h(i+d),h(i+1.+d),s-i);}
      vec3 path(float u){vec3 p=mix(mix(position,aB,u),mix(aB,aC,u),u);float f=sin(3.14159*min(1.,u*.94+.03)),r=aS.x;${this.st.wob}/* 쓰는 순간: 모이던 줄기가 옆구리로 모이며 뒤로 쓸려 리본에 섞임 */ float b=smoothstep(0.,.2,uBurn),g=min(uFire,.7)*b;p.xy=mix(p.xy,vec2((aC.x<0.?-1.:1.)*(.75+.4*r),.35+.45*aS.x),smoothstep(0.,.3,g)*.75);p.z-=g*(7.+5.*r)*(.55+.9*(1.-u));p.y=max(p.y,.05);return p;}
      void main(){float q=(uT-aT.x)/aT.y;vU=aU;vS=aS;vR=aT.z;float gone=smoothstep(0.,.2,uBurn)*smoothstep(.22,.6,uFire);if(q<0.||q>1.4||gone>.99){vL=0.;vP=0.;gl_Position=vec4(2.,2.,2.,1.);return;}
        float e=q*(.45+.55*q),l=mix(${this.st.tail},.06,step(.5,aS.z))*(.55+.6*q),u=clamp(e-l*aU.x,0.,1.);vP=u;
        vec4 a=modelViewMatrix*vec4(path(u),1.),b=modelViewMatrix*vec4(path(min(1.,u+.02)),1.),c=modelViewMatrix*vec4(path(max(0.,u-.02)),1.);vec3 d=b.xyz-c.xyz,n=normalize(cross(d,a.xyz)+1e-5);
        float wd=aS.y*(1.15-.6*u)*(1.-.7*aU.x*step(aS.z,.5)),mn=2.6*max(.3,-a.z)/uPx;a.xyz+=n*aU.y*max(wd,mn);vL=smoothstep(0.,.14,q)*smoothstep(1.4,1.15,q)*(1.-gone)*clamp(wd/mn,.3,1.)*smoothstep(1.,2.8,-a.z)*(.3+.7*smoothstep(0.,.55,u));vL*=smoothstep(.12,.45,length(cross(normalize(d+1e-6),normalize(a.xyz)))); /* 카메라 쪽으로 곧장 뻗은 줄기는 점으로 뭉치므로 옅게 */ gl_Position=projectionMatrix*a;}`,
    fragmentShader: `varying vec2 vU;varying vec3 vS;varying float vL,vP,vR;${NOISE}${st.ecol}void main(){if(vL<.004)discard;vec3 col=mix(ecol(max(uLv,.8),vec3(vS.x*9.,0.,vP*2.)),vec3(.1,1.,.7),vR*(1.-smoothstep(.35,.95,vP)));float r=abs(vU.y),g=vS.z;${this.st.frag}}` }));
    sizer(this.m, U); this.m.frustumCulled = false; this.m.renderOrder = 6; root.add(this.m); this.w = V(); this.a = V(); this.b = V(); this.hit = U.uHit.value;
  }
  born(i, S, sip) {
    const R = Math.random, q = this.q[i], A = this.g.attributes, { a, b, w } = this, hold = S.hold, sd = R() < 0.5 ? -1 : 1, grain = R() < this.st.grain ? 1 : 0; this.st.to(q.to, sd, R);
    if (sip) { a.set(sd * 0.5 * R(), 0.05, 1.2 + 2.6 * R()); b.set(sd * (1.5 + 0.9 * R()), 0.15 + 0.5 * R(), a.z - 2.6 - 1.5 * R()); q.d = 0.34 + 0.16 * R(); } // 전류선: 바로 밑의 선에서 옆구리를 타고 올라옴
    else if (this.v > 3 && R() < 0.5) { const k = 1 + (2.2 + 1.6 * hold) * R(); a.set(sd * (0.95 + 0.25 * R()), 0.04, -1.3).addScaledVector(w, -k); b.copy(a).addScaledVector(w, k * 0.35); b.x += sd * (0.5 + (0.6 + 0.9 * hold) * R()); b.y = 0.7 + 0.8 * R(); q.d = (0.5 + 0.22 * R()) * (1 - 0.3 * hold); } // 바퀴가 긁은 자국에서 벗겨져 올라와 쫓아옴
    else {
      const far = 1.5 + (1.3 + 2.2 * hold) * R() ** 0.8; a.set(sd * far, R() < 0.6 ? 0.05 : 0.2 + (0.5 + 1.1 * hold) * R(), 1.2 - 3.6 * R());
      if (this.v > 3) b.copy(a).addScaledVector(w, -(1.6 + 1.9 * R())); else { const c = 0.9 + 0.5 * R(); b.set(a.x * Math.cos(c) + a.z * Math.sin(c), a.y, a.z * Math.cos(c) - a.x * Math.sin(c)); } // 길은 뒤로 흘러가고, 차고에서는 둘레를 돎
      b.y += 0.25 + 0.55 * R(); q.d = (0.62 + 0.3 * R()) * (1 - 0.32 * hold);
    }
    q.t = 0; q.on = true; const wd = this.st.w(grain, R) * (1 + (this.st.grow || 0.25) * hold), r = R(); for (let o = i * (SEG + 1) * 2, e = o + (SEG + 1) * 2; o < e; o++) { A.position.setXYZ(o, a.x, a.y, a.z); A.aB.setXYZ(o, b.x, b.y, b.z); A.aC.setXYZ(o, q.to.x, q.to.y, q.to.z); A.aS.setXYZ(o, r, wd, grain); A.aT.setXYZ(o, S.t % 1000, q.d, sip ? 1 : 0); } this.dirty = true;
  }
  /** sip: 전류선을 타는 세기 0~1. 이번 프레임에 차에 닿은 수는 this.got */
  update(S, dt, sip) {
    const go = S.burn <= 0, v = S.view, D = go && S.drift > 0.02 ? (this.st.base ?? 34) + 40 * S.drift + (this.st.more ?? 76) * S.hold : 0, P = go ? sip * 70 : 0; this.v = v.vel.length(); if (this.v > 3) this.w.copy(v.vel).divideScalar(this.v).transformDirection(this.U.uCarInv.value);
    this.acc = Math.min(8, this.acc + (D + P) * dt); this.got = 0; let any = false;
    this.q.forEach((q, i) => { q.t += dt; if (q.on && q.t >= q.d * 0.94) { q.on = false; if (go) { this.got++; const h = this.hit[(this.h + 1) % HITS]; if (h.w < 0.3) { this.h = (this.h + 1) % HITS; h.set(q.to.x, q.to.y, q.to.z, 1); } } } if (q.t >= q.d * 1.4 && this.acc >= 1 && D + P > 0) { this.acc--; this.born(i, S, Math.random() * (D + P) < P); } if (q.t < q.d * 1.4) any = true; });
    for (const h of this.hit) h.w *= Math.exp(-5 * dt); this.m.visible = S.warm || any; if (this.dirty) { for (const k of ['position', 'aB', 'aC', 'aS', 'aT']) this.g.attributes[k].needsUpdate = true; this.dirty = false; }
  }
}
