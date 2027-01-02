// 에너지를 터뜨린 뒤 나가는 모습. 남은 힘(uE)에 따라 모양이 계속 바뀜. 그리기 1번
//   터짐(0~0.5초): 차 둘레에서 불꽃 혀가 사방으로 터져 나와 뒤로 휩쓸림 → 분출: 차 앞에서 갈라진 물결 막이 양옆으로 크게 벌어지고, 꼬리에서 덩어리가 울컥울컥 떨어져 나감
//   → 힘이 빠지면 막이 좁아지고 해지며, 덩어리가 작고 드물어지다가 조각조각 꺼짐
import * as THREE from 'three';
import { NOISE, BLEND, sizer } from './fxKit.js';

const CLUMPS = 18;
export class Burst {
  constructor(root, U, st, car) {
    const P = [], K = [], W = [], I = [], grid = (k, id, nu, nv) => { const o = P.length / 3; for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { P.push(id, 0, 0); K.push(k); W.push(i / nu, j / nv * 2 - 1); } for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = o + i * (nv + 1) + j; I.push(a, a + 1, a + nv + 1, a + nv + 1, a + 1, a + nv + 2); } };
    for (let i = 0; i < 4; i++) grid(0, i, 48, 6); for (let i = 0; i < CLUMPS; i++) grid(1, i, 1, 1); for (let i = 0; i < 2; i++) grid(2, i, 72, 2);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aK', new THREE.Float32BufferAttribute(K, 1)); g.setAttribute('aU', new THREE.Float32BufferAttribute(W, 2)); g.setIndex(I);
    const E = car === 'ember'; // 볼트 = 얇고 곧게 뻗는 막과 길쭉한 덩어리, 엠버 = 두껍게 말려 오르는 막과 둥근 덩어리
    this.m = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...BLEND, uniforms: U, vertexShader: `attribute float aK;attribute vec2 aU;varying vec2 vU;varying float vK,vA,vS,vI,vP;uniform vec2 uPath;uniform float uLen,uE,uBurn,uFire,uLv,uT,uRun;const float CUR=${E ? '1.' : '0.'};
      float h(float n){return fract(sin(n*12.9898)*43758.5453);}
      void main(){vU=aU;vK=aK;float i=position.x;vI=h(i+aK*7.);float pw=smoothstep(.02,.95,uE)*uBurn,kick=exp(-uFire*3.2);vP=pw;vA=uBurn;vec3 p;vec4 m;
        if(aK<.5){float sd=mod(i,2.)*2.-1.,ly=floor(i*.5),L=(3.4+(7.-2.2*ly)*pw+3.*kick*pw)*uLen,z0=1.9-1.7*ly,o=aU.x*L,f=aU.x;vS=o;
          float fl=(.5+(2.6+1.3*ly)*pw+1.6*kick*pw)*pow(f,1.25),hh=(.1+(.3+.28*CUR)*pw)*(.35+.65*smoothstep(0.,.5,f)),wv=sin(o*1.25-uT*15.+ly*2.+sd)*.16*smoothstep(0.,.6,f)*(.4+pw);
          p=vec3(sd*(1.02+.1*ly+fl+wv+aU.y*hh*(.55+.9*CUR*f)),.5+.16*ly+hh*aU.y*(1.-.25*CUR*f)+(.1+.45*CUR)*pw*f*f*(1.+.5*sin(o*.9-uT*9.))-.2*f,z0-o);
          float far=max(0.,-2.-p.z);p.x+=-uPath.x*far+uPath.y*far*far*.5;p.y=max(.06,p.y);m=modelViewMatrix*vec4(p,1.);vA*=smoothstep(0.,.14,f)*smoothstep(.1,.4,uE+.15)*(.55+.45*pw);}
        else if(aK<1.5){float n=${CLUMPS}.,g=floor(i/3.),c=uRun*.62+g/6.+mod(i,3.)*.035,q=fract(c),sd=floor(c)*3.+i,r1=h(sd),r2=h(sd+4.),far=q*(4.+5.*pw)*uLen;vS=sd;
          float sz=(.16+.5*pw*(.6+.6*r1))*(.55+1.1*q);p=vec3((r1-.5)*(1.+2.2*pw*q)*1.5,.5+(r2-.4)*(.3+.8*q*pw)+.25*CUR*q,-2.15-far);p.x+=-uPath.x*far+uPath.y*far*far*.5;m=modelViewMatrix*vec4(p,1.);
          vec2 d=(modelViewMatrix*vec4(0.,0.,-1.,0.)).xy;d=normalize(d+1e-5);float st=mix(1.9,1.15,CUR);vec2 e=vec2(aU.x*2.-1.,aU.y);m.xy+=(d*e.x*st+vec2(-d.y,d.x)*e.y)*sz;vA*=smoothstep(0.,.12,q)*smoothstep(1.,.55,q)*step(r2,.3+.9*pw)*smoothstep(.03,.15,uE);}
        else{float t=clamp((uFire-i*.09)/(.5+.1*i),0.,1.),a=aU.x*6.28318,R=mix(.7,2.3+.7*i,1.-(1.-t)*(1.-t))*(.55+.45*smoothstep(.15,.9,uLv/3.)),w=(.35+1.5*t)*(.7+.6*h(floor(aU.x*24.)+i*31.));vS=a;p=vec3(cos(a)*(R+aU.y*w),.65+sin(a)*(R+aU.y*w)*.62,-.6-3.4*t*uLen-(aU.y+1.)*w*1.3);m=modelViewMatrix*vec4(p,1.);vP=t;vA=step(uFire,.8)*(1.-t)*(1.-t)*step(.001,t)*step(i,uLv-1.4+step(i,.5)*9.)*uBurn*smoothstep(.0,.5,p.y);}
        vA*=smoothstep(1.,3.6,-m.z);if(vA<.004){gl_Position=vec4(2.,2.,2.,1.);return;}gl_Position=projectionMatrix*m;if(aK>.5){vec4 q=projectionMatrix*(m+vec4(0.,0.,min(1.3,-m.z*.3),0.));gl_Position.z=q.z/q.w*gl_Position.w;}}` /* 덩어리가 바닥에서 반듯하게 잘리지 않게 깊이만 조금 앞으로 */,
      fragmentShader: `varying vec2 vU;varying float vK,vA,vS,vI,vP;const float CU=${E ? '1.' : '0.'};${NOISE}${st.ecol}
      void main(){float v,c,a;vec3 col;
        if(vK<.5){float y=vU.y,q=vS*mix(.55,.42,CU)-uRun*mix(3.4,1.9,CU),n1=en(vec3(y*1.3+vI*9.,q,vI*5.)),n2=en(vec3(y*mix(4.5,2.6,CU)+n1*(1.+2.6*CU),q*1.9-n1*1.4,vI*17.)),fil=pow(1.-abs(2.*n2-1.),4.),ed=1.-y*y;
          float th=mix(.62,.16,vP)+.3*vU.x*vU.x,er=smoothstep(th,th+.24,n1*.6+n2*.4);v=ed*er*(.22+.5*n2+.75*fil)*pow(1.-vU.x,.75);c=fil*fil*ed*er*(1.-vU.x);col=ecol(uLv,vec3(y,0.,vS*.5));a=v*.8;
          gl_FragColor=vec4((col*v*1.55+HOT*c*(.12+.3*vP))*vA,a*vA);}
        else if(vK<1.5){vec2 q=vec2(vU.x*2.-1.,vU.y);float n=en(vec3(q*1.7+vS,uT*2.2)),n2=en(vec3(q*4.2+vS*3.+n*2.,uT*3.)),r=length(q)+(n-.5)*.9;float f2=pow(1.-abs(2.*en(vec3(q.x*1.5-uT*2.,q.y*3.6+n*3.,vS*5.))-1.),5.);v=smoothstep(.9,.05,r)*(.12+.35*n2+1.1*f2)*smoothstep(1.,.6,length(q));c=smoothstep(.7,.0,r)*f2*f2*1.4;col=ecol(uLv,vec3(q,vS));
          gl_FragColor=vec4((col*v*1.3+HOT*c*.5*vP)*vA,v*.6*vA);}
        else{float y=vU.y*.5+.5;vec2 d=vec2(cos(vS),sin(vS));float n=en(vec3(d*3.2,y*.8-uFire*4.+vI*9.)),n2=en(vec3(d*11.+n*1.5,y*1.1-uFire*7.)),f2=pow(1.-abs(2.*n2-1.),3.),er=smoothstep(.34+.3*y,.62+.3*y,n);v=er*(.2+1.1*f2)*smoothstep(0.,.25,y)*pow(1.-y,1.2)*1.5;c=er*f2*f2*(1.-y)*smoothstep(0.,.2,y);col=ecol(max(uLv,1.6),vec3(vS,0.,0.));gl_FragColor=vec4((col*v*1.6+HOT*c*.5)*vA,v*.6*vA);}}` }));
    sizer(this.m, U); this.m.frustumCulled = false; this.m.renderOrder = 4; root.add(this.m);
  }
  update(S) { this.m.visible = S.warm || S.b > 0.02; }
}
