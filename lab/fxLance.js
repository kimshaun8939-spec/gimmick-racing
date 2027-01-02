// 순간 가속(E) 전용 모습. 일반 가속의 흐르는 플라즈마와 반대로 모두 곧고 날카로움. 그리기 1번
//   노즐에서 뻗는 가늘고 긴 창 둘(마디마다 밝은 점) + 차 앞에서 갈라져 길 위로 밀려나는 꺾쇠 물결 + 바퀴 뒤 곧은 빛줄 둘 + 켜지는 순간 노즐의 별빛
import * as THREE from 'three';
import { BLEND, ease } from './fxKit.js';

const AT = { volt: [0.17, 0.49, -2.56, 1.0], ember: [0.27, 0.54, -2.36, 1.14] }, CHEV = 4;
export class Lance {
  /** col 창의 색 (차 색 계열의 가장 밝은 쪽) */
  constructor(root, U, id, col) {
    const [x, y, z, w] = AT[id] || AT.volt, P = [], K = [], W = [], I = [];
    const strip = (k, a, n) => { const o = P.length / 3; for (let i = 0; i <= n; i++) for (const v of [-1, 1]) { P.push(...a); K.push(k); W.push(i / n, v); } for (let i = 0; i < n; i++) { const q = o + i * 2; I.push(q, q + 1, q + 2, q + 2, q + 1, q + 3); } };
    for (const s of [-1, 1]) { strip(0, [s * x, y, z], 16); strip(1, [s * w, 0.07, -1.7], 16); strip(3, [s * x, y, z - 0.05], 1); for (let i = 0; i < CHEV; i++) strip(2, [s, i, 0], 6); }
    const g = new THREE.BufferGeometry(), F = (n, d, c) => g.setAttribute(n, new THREE.Float32BufferAttribute(d, c)); F('position', P, 3); F('aK', K, 1); F('aU', W, 2); g.setIndex(I);
    this.k = 0; this.t = 9; this.T = 0; this.was = false; this.u = { uK: { value: 0 }, uS: { value: 9 }, uR: { value: 0 }, uC: { value: new THREE.Color(col) } };
    this.m = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...BLEND, uniforms: { ...U, ...this.u }, vertexShader: `attribute float aK;attribute vec2 aU;varying vec2 vU;varying float vK,vA,vL;uniform float uK,uS,uR,uLen;uniform vec2 uPath;
      vec3 bend(vec3 p){float f=max(0.,-2.-p.z);p.x+=-uPath.x*f+uPath.y*f*f*.5;return p;}
      void main(){vU=aU;vK=aK;vA=uK;vL=0.;vec3 p=position;vec4 m;float grow=1.-exp(-uS*9.);
        if(aK<.5){float L=(6.5+1.2*sin(uR*31.))*grow*uLen;vL=aU.x*L;p.z-=vL;vec4 a=modelViewMatrix*vec4(bend(p),1.),b=modelViewMatrix*vec4(bend(p+vec3(0.,0.,-.2)),1.);vec3 n=normalize(cross(b.xyz-a.xyz,a.xyz)+1e-6);a.xyz+=n*aU.y*.3;m=a;}
        else if(aK<1.5){vL=aU.x*13.*grow*uLen;p.z-=vL;p=bend(p);p.x+=aU.y*.05*(1.+aU.x);m=modelViewMatrix*vec4(p,1.);}
        else if(aK<2.5){float q=fract(uR*1.5+p.y/${CHEV}.),s=p.x;vA*=smoothstep(0.,.12,q)*pow(1.-q,1.4);float bk=aU.x*(2.6+2.*q);p=vec3(s*(.15+aU.x*(1.9+1.7*q)+.35*q),.08,3.9-9.5*q-bk+aU.y*(.05+.1*(1.-aU.x)));m=modelViewMatrix*vec4(bend(p),1.);}
        else{m=modelViewMatrix*vec4(p,1.);m.xy+=vec2(aU.x*2.-1.,aU.y)*.75;m.z+=.3;vA=step(uS,.22)*(1.-uS/.22);}
        if(vA<.004){gl_Position=vec4(2.,2.,2.,1.);return;}gl_Position=projectionMatrix*m;}`,
      fragmentShader: `varying vec2 vU;varying float vK,vA,vL;uniform float uR;uniform vec3 uC;void main(){float y=abs(vU.y),v,h=0.;
        if(vK<.5){float d=fract(vL/.95-uR*1.2),n=exp(-pow((d-.5)*5.,2.)),w=mix(.13,.42,n)*(1.-.7*vU.x);v=exp(-y*y/(w*w*.5))*(.55+.75*n)*pow(1.-vU.x,.7);h=exp(-y*y/(w*w*.06))*(.5+.6*n)*(1.-vU.x);}
        else if(vK<1.5){v=pow(1.-y,1.5)*(1.-vU.x)*(.55+.45*step(.35,fract(vL*.28+uR*5.)));h=v*.3;}
        else if(vK<2.5){v=(1.-y*y)*(1.-.75*vU.x);h=v*.25;}
        else{vec2 q=vec2(vU.x*2.-1.,vU.y);float r=length(q);v=max(0.,1.-r)*(.012/(abs(q.y)+.012)+.5*.012/(abs(q.x)+.012)+.35*max(0.,1.-r*2.));h=v*.6;}
        gl_FragColor=vec4((uC*v*1.5+vec3(h))*vA,min(1.,v*.75+h*.3)*vA);}` }));
    this.m.frustumCulled = false; this.m.renderOrder = 7; root.add(this.m); this.n = 0;
  }
  /** on 순간 가속을 쓰는 중 */
  update(on, dt) { if (on && !this.was) this.t = 0; this.was = on; this.t += dt; this.T = (this.T + dt) % 100; this.k += ((on ? 1 : 0) - this.k) * ease(on ? 30 : 9, dt); this.u.uK.value = this.k; this.u.uS.value = this.t; this.u.uR.value = this.T; this.m.visible = this.n++ < 3 || this.k > 0.01; }
  dispose() { this.m.removeFromParent(); this.m.geometry.dispose(); this.m.material.dispose(); }
}
