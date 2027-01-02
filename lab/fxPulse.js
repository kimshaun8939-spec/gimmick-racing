// 에너지가 부딪힘을 받아 내고 방출되는 순간: 차체에서 빛줄기가 사방으로 뻗고, 실핏줄 같은 파동이 퍼지며, 길바닥을 물결이 훑고 지나감. 그리기 1번
import * as THREE from 'three';
import { NOISE, BLEND, sizer } from './fxKit.js';

const RAYS = 64, LIFE = 0.62;
export class Pulse {
  constructor(root, U, st) {
    const P = [], K = [], W = [], I = [], grid = (k, id, nu, nv) => { const o = P.length / 3; for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { P.push(id, 0, 0); K.push(k); W.push(i / nu, j / nv); } for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = o + i * (nv + 1) + j; I.push(a, a + 1, a + nv + 1, a + nv + 1, a + 1, a + nv + 2); } };
    grid(0, 0, 56, 18); grid(1, 0, 64, 10); for (let i = 0; i < RAYS; i++) grid(2, i, 5, 1);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aK', new THREE.Float32BufferAttribute(K, 1)); g.setAttribute('aU', new THREE.Float32BufferAttribute(W, 2)); g.setIndex(I);
    this.t = 9; this.n = 0; this.u = { ...U, pT: { value: 9 }, pS: { value: 1 }, pX: { value: 0 }, pR: { value: 0 } };
    this.m = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...BLEND, uniforms: this.u, vertexShader: `attribute float aK;attribute vec2 aU;varying vec2 vU;varying vec3 vP;varying float vK,vA;uniform float pT,pS,pX,pR,uPx;
      float h(float n){return fract(sin(n*12.9898+pR)*43758.5453);}
      void main(){vU=aU;vK=aK;float t=pT,o=1.-pow(1.-t,3.),sz=.55+.45*pS;vec3 c=vec3(pX*.5*(1.-t),.55,-.2-5.*t*t),p;vec4 m;vA=1.;
        if(aK<.5){float a=aU.x*6.28318,b=aU.y*1.5708,R=mix(.9,4.6,o)*sz;vP=vec3(cos(a)*cos(b),sin(b),sin(a)*cos(b));p=c+vP*vec3(R,R*.62,R*1.25);m=modelViewMatrix*vec4(p,1.);vec3 n=normalize(normalMatrix*vec3(vP.x,vP.y*1.6,vP.z*.8));vA=.35+.3*pow(1.-abs(dot(n,normalize(m.xyz))),1.5);vA*=smoothstep(1.,.35,aU.y);}
        else if(aK<1.5){float a=aU.x*6.28318,R=mix(.5,6.5*sz*(.35+.65*pS),aU.y);vP=vec3(cos(a),aU.y,sin(a));p=vec3(vP.x*R+c.x,.07,vP.z*R*1.15+c.z);m=modelViewMatrix*vec4(p,1.);}
        else{float i=position.x,a=h(i)*6.28318,b=pow(h(i+90.),1.4)*1.15,late=h(i+50.)*.16,q=clamp((t-late)/(1.-late),0.,1.),e=1.-pow(1.-q,2.6),L=(1.1+2.1*h(i+20.))*sz;vec3 d=normalize(vec3(cos(a)*cos(b),sin(b)*.8,sin(a)*cos(b)*1.2));
          float r1=.9+L*e,r0=mix(.7,r1,pow(q,.7)),r=mix(r0,r1,aU.x);p=c+d*r+vec3(0.,0.,-1.6*q*aU.x);m=modelViewMatrix*vec4(p,1.);vec3 v=mat3(modelViewMatrix)*d,n=normalize(cross(v,m.xyz)+1e-5);float w=(.03+.06*h(i+7.))*sz*(1.-q*.6),mn=1.3*max(.3,-m.z)/uPx;m.xyz+=n*(aU.y*2.-1.)*max(w,mn);vA=(1.-q)*step(.001,t)*clamp(w/mn,.3,1.);vP=d;}
        vA*=smoothstep(1.2,3.4,-m.z);gl_Position=projectionMatrix*m;}`,
      fragmentShader: `varying vec2 vU;varying vec3 vP;varying float vK,vA;uniform float pT,pS;${NOISE}${st.ecol}
      void main(){float t=pT,f=(1.-t)*(1.-t);if(t>=1.||vA<.003)discard;vec3 col=ecol(max(uLv,1.6),vP*2.);float v,c;
        if(vK<.5){float n=en(vP*3.4+vec3(0.,t*2.,7.)),n2=en(vP*8.+n*2.4+t*3.),l=pow(1.-abs(2.*n2-1.),7.),l2=pow(1.-abs(2.*n-1.),9.),er=smoothstep(t*.9,t*.9+.25,n*.6+n2*.4+.1);v=(l*1.2+l2*.7)*er*vA*f*2.2*smoothstep(0.,.1,vU.y);c=l*l2*er*f;}
        else if(vK<1.5){float r=vU.y,w=1.-pow(1.-t,2.6),a=atan(vP.z,vP.x),n=en(vec3(vP.xz*3.2,t*3.)),n2=en(vec3(vP.xz*13.+n*2.,r*1.5-t*4.)),s=pow(1.-abs(2.*n2-1.),4.),x=r-w*.94+(n-.5)*.09,front=exp(-x*x*900.),second=exp(-pow(x+.17,2.)*700.)*.5,tail=smoothstep(-.5,0.,x)*step(x,0.)*s;v=(front*(.45+.8*n)+second*n+tail*.55)*(1.-t)*1.3*smoothstep(1.,.86,r);c=front*s*f;}
        else{float y=abs(vU.y*2.-1.);v=(1.-y*y)*smoothstep(0.,.35,vU.x)*vA*1.5;c=pow(1.-y,2.)*smoothstep(.4,1.,vU.x)*vA;}
        v*=pS*.8+.15;gl_FragColor=vec4(col*v*1.6+HOT*c*.75,min(.7,v*.5));}` })); sizer(this.m, U); this.m.frustumCulled = false; this.m.renderOrder = 7; root.add(this.m);
  }
  /** k 쓴 에너지의 세기 0~1, side 부딪힌 쪽 (-1, 0, 1) */
  fire(k, side = 0) { this.t = 0; if (this.quiet) k *= 0.3; // 상대 차의 것은 작고 옅게
    this.u.pS.value = k; this.u.pX.value = -side; this.u.pR.value = Math.random() * 9; }
  update(dt) { this.t += dt; this.u.pT.value = Math.min(1, this.t / LIFE); this.m.visible = this.n++ < 3 || this.t < LIFE; }
  dispose() { this.m.removeFromParent(); this.m.geometry.dispose(); this.m.material.dispose(); }
}
