// 플라즈마: 에너지가 차체 겉면을 타고 앞에서 뒤로 흐름. 두 층으로 그림
//   1) 차체 재질 안: 얇은 막·실핏줄·본류의 빛이 도장, 바퀴집, 날개, 창 위를 그대로 흐름 (떠 보이지 않고, 가려질 곳은 가려짐)
//   2) 그 위로 솟은 띠: 굵은 본류 6 + 가는 곁가지 7 + 얇은 막 4 + 가득 찼을 때 튀어 올랐다 돌아오는 홍염 5. 쓰면 앞에서부터 벗겨져 긴 리본이 되고, 끝은 흩어짐
//   볼트 = 빠르고 가늘고 곧은 층류, 엠버 = 걸쭉하고 묵직하게 말리는 흐름
import * as THREE from 'three';
import { NOISE, BLEND, Trails, V, sizer } from './fxKit.js';
import { COLORS, colorGLSL, skinTex, SKID } from './fxStyle.js';

const flow = (car) => car === 'ember' ? 'const float WIG=1.15,SPD=.7,WID=1.4,CUR=1.,FRQ=.9,WAV=.8;' : 'const float WIG=.34,SPD=1.9,WID=.74,CUR=.3,FRQ=1.5,WAV=1.9;';
/** 본류 i가 겉면을 지나는 둘레각 (어깨 → 창 둘레 → 옆구리), 단계마다 2·4·6줄 */
const TRUNK = `
float tr(float i,float s){float b=i<.5?.62:i<1.5?2.52:i<2.5?1.2:i<3.5?1.94:i<4.5?.1:3.04;return b+WIG*(.17*sin(s*1.15*FRQ-uRun*1.2*SPD+i*2.1)+.08*sin(s*2.7*FRQ-uRun*2.1*SPD+i*4.3));}
float act(float i){return smoothstep(-.5,.5,2.+2.*smoothstep(1.3,1.7,uLv)+2.*smoothstep(2.3,2.7,uLv)-i-.5);}
`;
export const plasma = {
  id: 'plasma', name: '플라즈마', line: '빛의 물결이 차를 감싸 흐르고, 쓰면 긴 리본으로 풀려요.',
  style: (car, ecol = colorGLSL(car), id = car) => ({ id: 'plasma-' + id, flow: flow(car), ecol, pal: COLORS[car].pal, fns: flow(car) + TRUNK,
    body: `vec3 col=ecol(uLv,vEn),dc=mix(col,ecol(1.6,vEn)*.62,smoothstep(1.8,2.8,uLv));float ps=2.55-vEn.z,an=atan(vEn.y-.5,vEn.x);if(an<-1.5708)an+=6.2832;
      vec3 pq=vec3(vEn.xy*1.7*FRQ,vEn.z*.75)+vec3(0.,0.,uRun*.8*SPD);float n1=en(pq),n2=en(pq*vec3(2.1,2.1,1.7)+vec3(n1*3.*(.4+CUR),n1*2.,uRun*.5*SPD)),film=smoothstep(.38,.8,n1)*(.5+.5*n2),vein=pow(1.-abs(2.*n2-1.),7.)*smoothstep(.25,.6,n1);
      float tk=0.,tc=0.,rd=max(.25,length(vEn.xy-vec2(0.,.5)));for(int i=0;i<6;i++){float fi=float(i),d=abs(an-tr(fi,ps))*rd,w=.13*WID*(1.+.5*uHold);tk+=act(fi)*exp(-d*d/(w*w*1.6));tc+=act(fi)*exp(-d*d/(w*w*.12));}
      float cut=mix(-2.9,2.9,uLeft),amt=fill+smoothstep(0.,.6,uBurn)*smoothstep(cut+.25,cut-.25,vEn.z)*.8,pls=pow(.5+.5*sin(ps*1.6-uRun*3.*SPD),5.);
      float dk=mix(.22,1.,smoothstep(.015,.16,max(diffuseColor.r,max(diffuseColor.g,diffuseColor.b))))*mix(.35,1.,smoothstep(-2.42,-2.1,vEn.z)); // 검은 부품과 뒷면은 어둡게 남겨 차 모양이 보이게
      e+=amt*dk*(dc*(film*(.045+.014*min(uLv,2.))+vein*(.24+.1*uLv)+tk*n2*.3)+col*(rim*(.05+.09*uLv))+HOT*(vein*vein*.05*uLv+tc*n2*(.02+.03*uLv)+tc*pls*.06*uLv));
      float sw=exp(-pow((ps-uFire*15.)/.55,2.));e+=(col*(.55+.9*rim)*(.4+n2)+HOT*.06)*dk*sw*step(uFire,.7)+col*uFlash*rim*.5+uBurn*col*exp(-abs(vEn.z-cut)*5.)*.35;e/=1.+1.1*max(e.r,max(e.g,e.b));`,
    draw: { grain: 0, grow: 0.5, tail: '.5', ...(car === 'ember' ? { base: 8, more: 9, slow: 1.35, w: (g, R) => 0.055 + 0.06 * R() * R(), // 굵고 느리게, 크게 말려 오름
      wob: 'float an=v*(3.5+2.5*r)-uT*2.5+r*40.;p+=vec3(cos(an),.25+.6*sin(an),.8*sin(an))*f*(.22+.2*r);' } : { base: 14, more: 14, slow: 0.9, w: (g, R) => 0.026 + 0.026 * R(), // 가늘고 빠르게, 촘촘히 꼬임
      wob: 'float an=v*(13.+5.*r)-uT*9.+r*40.;p+=vec3(cos(an),sin(an),0.)*f*(.07+.05*r);' }),
      frag: 'float tp=sin(3.14159*pow(vU.x,.45)),f0=fwidth(vU.y),tn=smoothstep(.16,.42,f0/max(.06,tp)),y=vU.y/max(max(.06,tp),min(1.,f0*2.2)),n=en(vec3(y*2.2+vS.x*40.,vU.x*5.+uT*3.,vS.x*9.)),q=y+.5*(n-.5),b=pow(max(0.,1.-abs(y)),1.4)*(.45+.9*n),c=smoothstep(.34,.0,abs(q));{float g=max(0.,1.-y*y);g*=g;b=mix(b,g*.9,tn);c=mix(c,g*.5,tn);}gl_FragColor=vec4((col*b*1.3+HOT*c*c*(.1+.5*vP))*tp*vL,b*tp*.85*vL);',
      to: (p, s, R) => p.set(s * (1.0 + 0.1 * R()), 0.34 + 0.42 * R(), -0.5 + 1.7 * R()) },
    mark: 'float a=atan(q.y,q.x),l=length(q)+(en(vec3(q*1.2,seed))-.5)*1.3,R=.5+3.4*K,n=en(vec3(q*1.6+vec2(cos(l*2.),sin(l*2.)),seed+uT*1.5)),arm=.5+.5*sin(a*3.+l*2.6-uT*7.+n*4.);v=(exp(-pow((l-R)/.5,2.))*(.2+1.2*arm*n)+.5*exp(-pow((l-R*.55)/.4,2.))*n*n)*1.5;' }),
  Fx: class {
    constructor(scene, root, g, U, car, st, lite) {
      const SEG = lite ? 34 : 60, AC = lite ? 2 : 4, KN = lite ? [5, 0, 0, 3] : [6, 7, 4, 5], B = [], W = [], I = [], KD = [], C = AC + 1;
      KN.forEach((n, kind) => { for (let i = 0; i < n; i++) { const o = B.length / 3; for (let j = 0; j <= SEG; j++) for (let k = 0; k <= AC; k++) { B.push(i, (i * 0.618 + 0.2 + kind * 0.37) % 1, (i * 0.381 + 0.17 + kind * 0.23) % 1); W.push(j / SEG, k / AC * 2 - 1); KD.push(kind); } for (let j = 0; j < SEG; j++) for (let k = 0; k < AC; k++) { const q = o + j * C + k; I.push(q, q + 1, q + C, q + C, q + 1, q + C + 1); } } });
      const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(B, 3)); q.setAttribute('aU', new THREE.Float32BufferAttribute(W, 2)); q.setAttribute('aK', new THREE.Float32BufferAttribute(KD, 1)); q.setIndex(I);
      const P = g.attributes.position, L = P.getZ(P.count - 1) - P.getZ(0), map = skinTex(g);
      this.m = new THREE.Mesh(q, new THREE.ShaderMaterial({ ...BLEND, uniforms: { ...U, map: { value: map } }, vertexShader: `attribute vec2 aU;attribute float aK;varying vec2 vU;varying float vS,vI,vA,vK,vF;uniform sampler2D map;uniform float uLen,uPx;uniform vec2 uPath;${NOISE}${st.flow}${TRUNK}
        const float L=${L.toFixed(3)},PI=3.14159;
        float h(float n){return fract(sin(n*12.9898)*43758.5453);}
        vec3 on(float s,float a,float up){vec3 p=texture2D(map,vec2(a/6.2832,clamp(1.-s/L,.035,.97))).xyz;return p+normalize(vec3(p.x,(p.y-.45)*1.15,0.)+1e-4)*up;}
        float i,r1,r2,K,s,a,w,al,up,far,o,k,len,go,ext;
        float fy(float y){float fl=.07+.02*r1;return fl+log(1.+exp(min(30.,(y-fl)*7.)))/7.;}
        /* 띠의 가운데 선. 폭·세기도 같이 정함 (앞뒤 점을 재서 화면에서의 방향을 알아냄) */
        vec3 mid(float u){float head=L*(1.-smoothstep(0.,.95,uE)*(.84+.16*r2)),a0=mix(head,L*(1.-uLeft),go),a1=L*.985+ext;al=1.;up=.028;
          if(K>2.5){ /* 홍염: 겉면에서 솟아 호를 그리고 돌아옴 */
            float c=uT*(.5+.2*r2)+r1*7.,k=fract(c),sd=floor(c)+i*7.3,s0=.5+h(sd)*(L-1.3),b0=.35+h(sd+3.)*2.4,dr=h(sd+5.)<.5?-1.:1.,pw=max(uFull,.0)*(1.-go);
            s=s0+(u-.5)*(1.1+.5*r2);a=b0+(u-.5)*dr*(.3+.3*r1);up=.02+sin(PI*u)*sin(PI*min(1.,k*1.15))*(.15+.17*h(sd+8.));w=(.02+.03*WID)*(.45+.8*sin(PI*u));al=pw*sin(PI*k)*smoothstep(u-.15,u,k*2.2)*smoothstep(0.,.08,u)*smoothstep(1.,.92,u);
          }else{s=mix(a0,a1,u);float th=pow(max(0.,sin(PI*clamp(u*.97+.015,0.,1.))),.6),sw=.75+.25*sin(s*1.9-uRun*2.6*SPD+r1*9.);
            if(K<.5){a=tr(i,min(s,L));w=(.055+.022*uLv+.02*uFull)*(.7+.6*r1)*(1.+.55*uHold)*sw*th*WID;al=act(i);}
            else if(K<1.5){float p=mod(i,6.),ls=1.5+1.3*r1,s0=fract(r2+uRun*.05*SPD)*(L+ls)-ls,x=clamp((min(s,L)-s0)/ls,0.,1.);a=tr(p,min(s,L))+(mod(i,2.)<.5?-1.:1.)*(.3+.3*r1)*sin(PI*x)*(1.-.6*uHold)*(.6+.4*CUR);w=(.012+.012*r1)*th*(.6+.4*WID);al=act(p)*mix(smoothstep(0.,.2,x)*smoothstep(1.,.8,x),1.,go*step(L,s))*.9;}
            else{a=.3+i*.84+.25*sin(s*.7-uRun*.5*SPD+r1*6.)*WIG;w=(.2+.1*r1)*th*(.7+.3*WID);up=.02;al=(.16+.1*uLv)*smoothstep(.8,1.4,uLv)*(1.+1.6*go);}
          }
          float sc=min(s,L-.2);far=max(0.,s-sc);o=K>2.5?0.:max(0.,s-L+.9);k=min(1.,o*.3);if(K>1.5&&K<2.5)al*=1.-smoothstep(.3,3.4,o);
          vec3 c=on(sc,a,up);
          c.z-=far;c.x+=(sin(o*.42-uT*2.6+r1*6.28)*(.08+.18*CUR)+c.x*(.02+.02*CUR)*o)*k-uPath.x*far+uPath.y*far*far*.5;c.y+=(sin(o*.4-uT*2.4+r2*6.28)*(.05+.13*CUR)-.12)*k;
          if(K<2.5){float sd=c.x+uPath.x*far<0.?-1.:1.,q=mod(floor(i*.5),3.)*2.094+K*1.3,ph=o*.95*WAV${lite ? '*.38' : ''}-uT*6.*WAV${lite ? '*.5' : ''}+q,R=k*mix(.11+.026*o,.21+.08*o,step(.5,CUR))*(K<.5?1.:1.25);c.x+=sd*R*cos(ph)+sd*k*mix(.055,.12,step(.5,CUR))*o+.12*k*sin(o*1.6*WAV${lite ? '*.3' : ''}-uT*9.*WAV${lite ? '*.5' : ''});c.y+=R*.75*sin(ph)+.03*o*k;}
          return c;}
        void main(){i=position.x;r1=position.y;r2=position.z;K=aK;float u=aU.x,y=aU.y;vI=r1;vK=K;vU=aU;
          go=smoothstep(0.,.3,uBurn);len=(K<.5?9.:K<1.5?6.:8.)*uLen*(.62+.38*r2)*smoothstep(-.05,.3,uFire)*(.4+.85*smoothstep(.05,.9,uE)+.5*exp(-uFire*3.));ext=max(uBurn*len,uFull*(1.3+1.1*r2)*uLen*step(K,1.5));
          if(uE+uBurn<.03||(K>2.5&&uFull<.01)||(K>1.5&&K<2.5&&uLv<.8)){vA=0.;gl_Position=vec4(2.,2.,2.,1.);return;} /* 통째로 쉴 때만 빼고, 한 띠 안에서는 잘라 내지 않음 */
          vec3 A=mid(max(0.,u-.012)),B=mid(min(1.,u+.012)),c=mid(u);vS=s;vF=far/max(.1,mix(ext,len,go));float hk=K<2.5?w*(K<.5?.6:.45):w,sc=min(s,L-.2);
          vec3 e=on(sc,a+y*w*1.5,up+hk*(1.-y*y))-on(sc,a,up); /* 가운데가 도톰하게 솟음 */
          float gr=(1.+(K>1.5?.12:.3+.06*CUR)*min(o,5.))*(1.-.75*vF*vF),tw=k*(CUR*(1.3*sin(o*.4-uT*1.5+r2*6.28)+.2*o*(r1-.5))+.5*sin(o*.3-uT*2.+r2*6.));e.xy=mat2(cos(tw),sin(tw),-sin(tw),cos(tw))*e.xy*gr;
          ${lite ? 'e.y*=1.-.7*k;' : ''}vec3 p=c+e;p.y=fy(p.y);c.y=fy(c.y);A.y=fy(A.y);B.y=fy(B.y);
          vec4 m=modelViewMatrix*vec4(p,1.);vec3 mc=(modelViewMatrix*vec4(c,1.)).xyz,n=normalize(cross(mat3(modelViewMatrix)*(B-A),mc)+1e-6);
          float wv=w*1.25*gr*(.72+.28*cos(tw)),mn=2.6*max(.3,-mc.z)/uPx;${lite ? 'float g=smoothstep(12.,45.,-mc.z);m.xyz+=(m.xyz-mc)*g*1.6*(1.-k);wv*=1.+.8*g;' : ''}
          /* 차를 벗어나면 카메라를 바라보는 띠로 서서히 바뀌고, 어디서든 반폭이 2.6점 밑으로는 안 내려감. 모자란 폭만큼 옅게 */
          if(K<1.5||K>2.5)m.xyz=mix(m.xyz,mc+n*y*wv,(K>2.5?.75:k*.9));
          float cv=1.;if(abs(y)>.01&&(K<1.5||K>2.5)){float q=dot(m.xyz-mc,n)*sign(y),nd=abs(y)*mn;if(q<nd)m.xyz+=n*sign(y)*(nd-q);}cv=clamp(wv/mn,.3,1.);
          vA=al*cv*smoothstep(.03,.12,uE+uBurn)*mix(1.,smoothstep(1.2,3.8,-m.z),step(.01,far));if(K<2.5){vec3 nv=normalize(normalMatrix*normalize(vec3(c.x,(c.y-.45)*1.15,0.)+1e-4));vA*=mix(smoothstep(.04,.34,abs(dot(nv,normalize(m.xyz)))),1.,min(1.,o*.8));}m.z+=.012;gl_Position=projectionMatrix*m;}`,
        fragmentShader: `varying vec2 vU;varying float vS,vI,vA,vK,vF;${NOISE}${st.flow}${st.ecol}void main(){float y=vU.y,a=abs(y),tn=smoothstep(.16,.42,fwidth(y));if(vA<.006)discard;float sp=uRun*2.1*SPD,sd=vI*31.;
          // 결: 흐름에 밀려 감기는 무늬
          float n1=en(vec3(y*1.6+sd,vS*1.1-sp,sd)),n2=en(vec3(y*(3.+2.*CUR)+n1*3.2*(.35+CUR)+sd,vS*(1.9-.8*CUR)-sp*1.5-n1*1.5,sd+5.)),th=pow(1.-abs(2.*n2-1.),3.);
          vec3 col=ecol(uLv,vec3(vI*7.,y*.8,vS*.5));float soft=pow(max(0.,1.-a),vK>1.5&&vK<2.5?2.2:.8)*smoothstep(1.,.7,a+.5*(n1-.5)),er=smoothstep(vF*1.25-.3,vF*1.25+.05,n2*.75+n1*.25),tail=pow(max(0.,1.-vF),.7);
          float pl=pow(.5+.5*sin(vS*1.5-uRun*3.*SPD+vI*6.),6.),sw=exp(-pow((vS-uFire*15.)/1.2,2.))*step(uFire,1.2),c=smoothstep(.42,.0,abs(y+.55*(n1-.5)));if(vK<1.5||vK>2.5){float g=1.-a*a;g*=g;soft=mix(soft,g,tn);c=mix(c,g*.55,tn);th*=1.-.7*tn;n2=mix(n2,.55,tn*.6);} /* 화면에서 가늘면 결 대신 매끈한 한 줄 */
          vec3 o;float al;if(vK>1.5&&vK<2.5){o=col*col*(.2+.9*n2*n1*1.6+.5*th)*soft;al=mix(.3,.8,min(1.,uBurn+vF*4.))*soft*(.35+.65*n2);}
          else if(vK>2.5){o=col*soft*1.5+HOT*c*c*.7;al=.5*soft;}
          else{o=col*soft*(.28+.75*n2+.55*th)*(1.5-.17*uLv)+mix(HOT,col*1.5+.06,uBurn*.8)*(c*c*(.24+.06*uLv+.1*uFull+pl*.16*uLv+.14*uBurn*tail)+th*c*.25);al=soft*(.3+.1*uLv)*(.6+.6*n2);float ou=smoothstep(.05,.3,vF)*max(uBurn,uFull*.7);al=mix(al,min(.96,soft*(1.5+.4*n2)),ou);o*=mix(vec3(1.),.3+.7*col/max(col.r,max(col.g,col.b)),ou*.8);}
          o+=(col+HOT*.12)*soft*sw*.7;float f=vA*er*tail;gl_FragColor=vec4(o*f,al*f);}` }));
      this.m.material.addEventListener('dispose', () => map.dispose()); sizer(this.m, U); this.m.frustumCulled = false; this.m.renderOrder = 5; root.add(this.m);
      if (!lite) { this.skid = new Trails(scene, 3, 60, 1.2, U, SKID(car)); this.skid.L[2].wide = true; } this.p = V();
    }
    update(S, dt) {
      this.m.visible = S.warm || S.E > 0.02 || S.b > 0.02; if (!this.skid) return;
      // 리본이 지나간 길에 잠깐 남는 잔광
      if (S.b > 0.04 && S.view.grounded !== false) this.skid.push(2, this.p.copy(S.view.pos).addScaledVector(S.view.up, 0.05).addScaledVector(S.view.fwd, -2), S.side, 2.3, 0.5 * S.b, S.tint(S.t), 0.8); else this.skid.L[2].cut = true;
      skids(this, S, dt);
    }
  },
};
/** 미끄러질 때 바퀴 자국 (후보들이 같이 씀) */
export function skids(f, S, dt, w = 1) {
  const v = S.view; f.sk = (f.sk || 0) + ((S.drift > 0.02 ? 1 : 0) - (f.sk || 0)) * (1 - Math.exp(-(S.drift > 0.02 ? 14 : 8) * dt)); if (f.sk < 0.04) f.skid.L[0].cut = f.skid.L[1].cut = true;
  for (const s of [-1, 1]) if (f.sk >= 0.04 && v.grounded !== false) f.skid.push(s > 0 ? 1 : 0, f.p.copy(v.pos).addScaledVector(v.up, 0.06).addScaledVector(v.fwd, -1.48).addScaledVector(S.side, s * 0.95), S.side, (0.12 + 0.035 * S.lv + 0.05 * S.hold) * w, (0.4 + 0.12 * S.lv) * f.sk, S.tint(S.t + s * 0.5));
  f.skid.update(dt);
}
