// 모으는 중: 길바닥과 공기의 에너지가 차로 빨려 들어옴. 길에서 떠올라 뒤로 쓸려 갔다가 휘어져 차체에 스며들고, 닿은 자리가 잠깐 밝아짐
//   모양은 차마다: 볼트 = 꺾이며 끌려오는 전기 가닥·조각 / 엠버 = 소용돌이치는 불씨·열기 띠 (style.draw = { wob, frag, to, w, tail })
import * as THREE from 'three';
import { V, NOISE, BLEND, sizer } from './fxKit.js';

const N = 88, SEG = 20, HITS = 6;
export class Draw {
  constructor(root, U, st) {
    this.st = st.draw; this.U = U; this.got = 0; this.acc = 0; this.h = 0; this.q = Array.from({ length: N }, () => ({ t: 9, d: 1, on: false, to: V() }));
    const c = N * (SEG + 1) * 2, g = this.g = new THREE.BufferGeometry(), I = [], u = new Float32Array(c * 2); for (const k of ['position', 'aB', 'aC', 'aS']) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(c * 3), 3)); g.setAttribute('aT', new THREE.BufferAttribute(new Float32Array(c * 3).fill(-99), 3));
    for (let i = 0; i < N; i++) for (let j = 0; j <= SEG; j++) { const o = (i * (SEG + 1) + j) * 2; u.set([j / SEG, -1, j / SEG, 1], o * 2); if (j < SEG) I.push(o, o + 1, o + 2, o + 2, o + 1, o + 3); } g.setAttribute('aU', new THREE.BufferAttribute(u, 2)); g.setIndex(I);
    this.m = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...BLEND, uniforms: U, vertexShader: `attribute vec3 aB,aC,aS,aT;attribute vec2 aU;varying vec2 vU;varying vec3 vS;varying float vL,vP,vR;uniform float uT,uBurn,uFire,uPx;
      float h(float n){return fract(sin(n*12.9898)*43758.5453)*2.-1.;}float zz(float s,float d){float i=floor(s);return mix(h(i+d),h(i+1.+d),s-i);}
      vec3 path(float u){float v=min(1.,u/.58),w=max(0.,(u-.58)/.42),f=sin(3.14159*v)*(1.-.4*v),r=aS.x;vec3 p=mix(mix(position,aB,v),mix(aB,aC,v),v);${this.st.wob}/* 차에 닿은 뒤에는 옆구리를 타고 꼬리 뒤로 빨려 나감 */ p+=vec3(0.,(.5-aC.y)*w*w+.07*sin(w*5.+r*9.),-w*(aC.z+2.9+.8*r));p.x*=1.+.08*sin(w*3.14159)-.22*w*w; /* 쓰는 순간: 모이던 줄기가 옆구리로 모이며 뒤로 쓸려 리본에 섞임 */ float b=smoothstep(0.,.2,uBurn)*step(uFire*.7,uT-aT.x),g=min(uFire,.7)*b;p.xy=mix(p.xy,vec2((aC.x<0.?-1.:1.)*(.75+.4*r),.35+.45*aS.x),smoothstep(0.,.3,g)*.75);p.z-=g*(7.+5.*r)*(.55+.9*(1.-u));p.y=max(p.y,.05);return p;}
      void main(){float q=(uT-aT.x)/aT.y;vU=aU;vS=aS;vR=aT.z;float gone=step(uFire*.7,uT-aT.x)/* 터뜨리기 전에 모이던 것만 쓸려 나가고, 쓰는 동안 새로 모으는 것은 그대로 들어옴 */*smoothstep(0.,.2,uBurn)*smoothstep(.22,.6,uFire);if(q<0.||q>1.4||gone>.99){vL=0.;vP=0.;gl_Position=vec4(2.,2.,2.,1.);return;}
        float e=q*(.45+.55*q),l=mix(${this.st.tail},.06,step(.5,aS.z))*(.55+.6*q),u=clamp(e-l*aU.x,0.,1.);vP=u;
        vec4 a=modelViewMatrix*vec4(path(u),1.),b=modelViewMatrix*vec4(path(min(1.,u+.02)),1.),c=modelViewMatrix*vec4(path(max(0.,u-.02)),1.);vec3 d=b.xyz-c.xyz,n=normalize(cross(d,a.xyz)+1e-5);
        float wd=aS.y*(1.15-.6*u)*(1.-.7*aU.x*step(aS.z,.5)),mn=2.6*max(.3,-a.z)/uPx;a.xyz+=n*aU.y*max(wd,mn);vL=smoothstep(.06,.34,e)*smoothstep(1.4,1.2,q)*smoothstep(1.,.86,u)*(1.-gone)*clamp(wd/mn,.3,1.)*smoothstep(1.,2.8,-a.z)*(.45+.55*smoothstep(0.,.5,u));vL*=smoothstep(.12,.45,length(cross(normalize(d+1e-6),normalize(a.xyz)))); /* 카메라 쪽으로 곧장 뻗은 줄기는 점으로 뭉치므로 옅게 */ gl_Position=projectionMatrix*a;}`,
    fragmentShader: `varying vec2 vU;varying vec3 vS;varying float vL,vP,vR;${NOISE}${st.ecol}void main(){if(vL<.004)discard;vec3 col=mix(ecol(max(uLv,.8),vec3(vS.x*9.,0.,vP*2.)),vec3(.1,1.,.7),vR*(1.-smoothstep(.2,.6,vP)));float r=abs(vU.y),g=vS.z;${this.st.frag}}` }));
    sizer(this.m, U); this.m.frustumCulled = false; this.m.renderOrder = 6; root.add(this.m); this.w = V(); this.a = V(); this.b = V(); this.hit = U.uHit.value;
  }
  born(i, S, sip) {
    const R = Math.random, q = this.q[i], A = this.g.attributes, { a, b, w } = this, hold = S.hold, sd = R() < 0.5 ? -1 : 1, grain = R() < this.st.grain ? 1 : 0; this.st.to(q.to, sd, R);
    // 앞쪽 길바닥에서 일어나 → 차 옆으로 휘어 모이고 → 옆구리를 타고 뒤로. 길은 뒤로 흐르므로 늘 앞에서 옴
    b.set(q.to.x * (1.15 + 0.2 * R()), 0.18 + 0.25 * R(), q.to.z + 1.2 + 0.8 * R());
    if (sip) { a.set(sd * 0.5 * R(), 0.05, b.z + 0.9 + 0.8 * R()); q.d = 0.5 + 0.2 * R(); } // 전류선: 바로 밑의 선에서
    else { a.set(sd * (1.9 + (1 + 1.5 * hold) * R()), 0.05 + 0.25 * R(), b.z); if (this.v > 3) a.addScaledVector(w, 0.8 + (1.6 + hold) * R()); else a.z += 0.3 + 0.8 * R(); q.d = (0.85 + 0.35 * R()) * (1 - 0.25 * hold) * (this.st.slow || 1); }
    q.t = 0; q.on = true; const wd = this.st.w(grain, R) * (1 + (this.st.grow || 0.25) * hold), r = R(); for (let o = i * (SEG + 1) * 2, e = o + (SEG + 1) * 2; o < e; o++) { A.position.setXYZ(o, a.x, a.y, a.z); A.aB.setXYZ(o, b.x, b.y, b.z); A.aC.setXYZ(o, q.to.x, q.to.y, q.to.z); A.aS.setXYZ(o, r, wd, grain); A.aT.setXYZ(o, S.t % 1000, q.d, sip ? 1 : 0); } this.dirty = true;
  }
  /** sip: 전류선을 타는 세기 0~1. 이번 프레임에 차에 닿은 수는 this.got */
  update(S, dt, sip) {
    this.dk = (this.dk || 0) + (S.dir - (this.dk || 0)) * (1 - Math.exp(-(S.dir > 0.02 ? 12 : 7) * dt)); // 놓은 뒤에도 잠깐 더 잦아들며 들어옴
    const v = S.view, D = this.dk > 0.06 ? (this.st.base ?? 34) + 26 * this.dk + (this.st.more ?? 76) * S.hold : 0, P = sip * 70; this.v = v.vel.length(); if (this.v > 3) this.w.copy(v.vel).divideScalar(this.v).transformDirection(this.U.uCarInv.value);
    this.acc = Math.min(8, this.acc + (D + P) * dt); this.got = 0; let any = false;
    this.q.forEach((q, i) => { q.t += dt; if (q.on && q.t >= q.d * 0.72) { q.on = false; { this.got++; const h = this.hit[(this.h + 1) % HITS]; if (h.w < 0.3) { this.h = (this.h + 1) % HITS; h.set(q.to.x, q.to.y, q.to.z, 1); } } } if (q.t >= q.d * 1.4 && this.acc >= 1 && D + P > 0) { this.acc--; this.born(i, S, Math.random() * (D + P) < P); } if (q.t < q.d * 1.4) any = true; });
    for (const h of this.hit) h.w *= Math.exp(-5 * dt); this.m.visible = S.warm || any; if (this.dirty) { for (const k of ['position', 'aB', 'aC', 'aS', 'aT']) this.g.attributes[k].needsUpdate = true; this.dirty = false; }
  }
}
