// 엠버의 이펙트 = 붉은 불. 색은 끝까지 붉은빛(검붉은 잉걸 → 주홍 → 주황 불길에 밝은 심)이고 단계는 불의 크기로 구분
//   1단계 차체 속 잉걸과 불씨 / 2단계 바퀴와 배기에서 이는 불길 / 3단계 어깨에서 뒤로 눕는 갈기 같은 큰 불길
//   쓰는 중: 불꽃 깃털이 벗겨져 뒤에서 말리며 식고, 불씨 구름과 넓은 불길 두 줄이 일렁임
import { V, NOISE, ribbons, Trails, Motes } from './fxKit.js';

export const PAL = [['#6e0806', '#c81c0a'], ['#7c0a06', '#d8220c'], ['#d4200a', '#ff4a10', '#f0340c'], ['#ff4c0c', '#ff9440', '#ff6a18']];
const ecol = `
vec3 ecol(float lv,vec3 p){float a=smoothstep(.3,.7,en(p*1.3+vec3(uT*.3,-uT*.8,-uFlow*.6)));
  vec3 c1=mix(vec3(.34,.006,.004),vec3(.85,.05,.01),a),c2=mix(vec3(.8,.045,.006),vec3(1.,.17,.015),a),c3=mix(vec3(1.,.12,.008),vec3(1.,.38,.05),a);
  return mix(mix(c1,c2,smoothstep(1.2,1.8,lv)),c3,smoothstep(2.2,2.8,lv));}
`;
const fns = `float coal(vec3 p){float a=en(p*1.9+vec3(0.,-uT*.12,-uFlow*.25)),b=en(p*4.3+vec3(3.,uT*.2,0.));return 1.-abs(a*1.25+b*.75-1.);}`;
const body = `
  vec3 col=mix(ecol(uLv,vEn),vec3(1.,.13,.01)*(.45+.2*uLv),.5);float k=coal(vEn),low=smoothstep(.95,.2,vEn.y),tame=1.-.5*smoothstep(1.8,3.,uLv),breath=.8+.2*sin(uT*3.1+vEn.z*1.4),cr=pow(k,9.),wide=pow(k,3.);
  e+=tame*fill*breath*(col*(cr*1.25+wide*.16*uE+low*(.08+.2*uE))*(.5+.6*uE)+vec3(1.,.62,.28)*pow(k,26.)*(.15+.6*uE));
  e+=col*rim*fill*(.22*uE+.3*uFull*breath)+col*uFlash*(.2+rim);
  // 쓰는 중: 종이가 타들어 가듯 울퉁불퉁한 경계가 앞코에서 뒤로 지나가고, 지나간 자리는 숯
  float n=en(vEn*vec3(3.4,3.4,2.6)+vec3(0.,-uT*.8,0.)),cut=mix(-3.1,3.2,uLeft)+(n-.5)*1.5,d=vEn.z-cut,rest=smoothstep(.1,-.3,d),ed=exp(-abs(d)*5.5);
  e+=uBurn*(col*(rest*(wide*.1+cr*.5)+ed*.6+rim*.1)+vec3(1.,.85,.5)*ed*ed*.25+vec3(.5,.05,.01)*cr*(1.-rest)*.6);
`;
/** 빨려 드는 모양: 소용돌이치는 불씨와 넓은 열기 띠. 배기관·뒤창 덧살·옆 아가미로 들어감 */
const draw = { grain: 0.66, tail: '.66', w: (g, R) => g ? 0.03 + 0.045 * R() : 0.11 + 0.12 * R(),
  wob: 'float an=u*7.+r*40.+uT*2.;p+=vec3(cos(an),sin(an)*.8,sin(an*.7)*.6)*f*(1.-.6*u)*mix(.2,.42,aS.z);',
  frag: 'if(g>.5){float b=pow(max(0.,1.-length(vec2(r,vU.x*2.-1.))),1.3);gl_FragColor=vec4((col*b*1.9+vec3(1.,.7,.35)*b*b*b*(.7+.6*vP))*vL,b*.6*vL);}else{float n=en(vec3(vU.y*1.8+vS.x*30.,vU.x*3.+uT*3.,vS.x*9.)),b=smoothstep(.95,.1,r+(n-.5)*.9)*(1.-vU.x)*smoothstep(0.,.12,vU.x+.04);gl_FragColor=vec4((col*b*.95+vec3(1.,.6,.25)*pow(b,4.)*.4)*vL,b*.5*vL);}',
  to: (p, s, R) => { const k = R(); return k < 0.45 ? p.set(s * 0.3, 0.56, -2.35) : k < 0.7 ? p.set(s * 0.35 * R(), 1.02, -1.1 + 0.5 * R()) : p.set(s * 0.95, 0.5 + 0.15 * R(), -0.5 + 1.6 * R()); } };
const mark = 'float l=length(q*vec2(1.15,.8)),n=en(vec3(q*1.6,uT*3.+seed)),m=en(vec3(q*4.,uT*4.)),R=.7+2.8*K;v=smoothstep(R,R*.55,l+(n-.5)*1.4)*smoothstep(R*.15,R*.7,l+(m-.5)*.6)*(.5+.8*m)*1.2;soot=smoothstep(R,R*.3,l+(n-.5)*1.2)*.5;';
export const style = { id: 'ember', ecol, fns, body, draw, mark };
/** 불꽃 깃털 모양 (vU.x 뿌리→끝, vU.y 좌우): 결이 갈라지고 끝이 해짐 */
const feather = `float fx(vec2 u,float k,out float core){float n=en(vec3(u.y*1.5+k*30.,u.x*3.6-uT*4.5,k*9.)),f=en(vec3(u.y*6.+k*50.,u.x*2.-uT*3.,k*4.));float r=abs(u.y)+(n-.5)*.75*u.x+(f-.5)*.35*u.x;core=smoothstep(.5,0.,r)*smoothstep(.8,.05,u.x);return smoothstep(1.,.2,r+.8*pow(max(0.,1.-u.x*4.5),2.))*smoothstep(1.,.45,u.x+n*.3);}`;

export class EmberFx {
  constructor(scene, root, g, U) {
    // 모으는 중의 불꽃. 바퀴와 아래쪽부터 붙고, 어깨의 앞 30개는 3단계에서 뒤로 눕는 갈기
    let wings = 0; this.flame = ribbons(g, 132, 11, 7, (x, y, z, nx, ny, nz, r) => { if (z > 1.9 || nz > 0.5 || y < 0.2) return false; if (wings < 30 && Math.abs(x) > 0.75 && y > 0.5 && y < 1.02 && z > -2.3 && z < -0.5) { wings++; return true; } return wings >= 30 && y < 1.12 && r() < 0.25 + 0.75 * (2 - z) / 4.3; }, U, `attribute vec3 aN,aS;attribute vec2 aU;varying vec2 vU;varying float vK,vL,vH;uniform float uT,uBurn,uLv,uE,uFull,uHold,uFlash;
      vec3 path(float u,float len,float wg){float sx=sign(position.x);vec3 p=position+vec3(aN.x,aN.y*.7,0.)*(.02+(.1+.22*aS.y)*u*(1.3-.55*u));p.z-=len*u;p.y+=.3*u*u*(.3+.7*aS.x)*(1.-wg);p.x+=wg*sx*(.5*sin(u*1.7)*(.35+.65*aS.y));p.y+=wg*(.34*sin(u*2.1)*(aS.x-.1));
        float w=uT*(3.2+2.*aS.z);p.x+=sin(u*4.2+aS.x*40.-w)*.11*u;p.y+=sin(u*3.6+aS.z*40.-w*1.2)*.1*u;p.y=max(p.y,.06);return p;}
      void main(){float id=float(gl_VertexID/24),wg=step(id,29.5)*smoothstep(1.7,2.7,uLv),big=max(0.,uLv-1.)*.5,low=1.-smoothstep(.45,.75,position.y);
        float life=fract(uT*(.75+.7*aS.x)*mix(1.,.55,wg)+aS.y*7.),amt=smoothstep(1.2,1.9,uLv)*(.9*low*step(position.z,-.3)+.25*low+.1*uHold);
        vL=mix(sin(life*3.14159),.72+.28*sin(life*6.283),wg)*step(aS.z,max(amt,wg))*(1.-smoothstep(0.,.2,uBurn));
        float len=mix((.3+.75*aS.x)*(.5+.95*big+.4*uHold)*(.55+.6*life),1.5+1.3*aS.x+.5*uFull+.4*uHold,wg);
        vec4 a=modelViewMatrix*vec4(path(aU.x,len,wg),1.),b=modelViewMatrix*vec4(path(aU.x+.05,len,wg),1.);vec3 d=normalize(b.xyz-a.xyz),s=normalize(cross(d,a.xyz));
        float w=(.07+.1*aS.y)*(.75+.55*big)*mix(1.,1.5,wg)*sin(3.14159*min(1.,pow(aU.x,.62)*.86+.1));a.xyz+=s*w*aU.y;vU=aU;vK=aS.x;vH=wg;gl_Position=projectionMatrix*a;}`,
      `varying vec2 vU;varying float vK,vL,vH;${NOISE}${ecol}${feather}void main(){if(vL<.01)discard;float c,b=fx(vU,vK,c);vec3 hot=ecol(uLv,vec3(vK*9.,0.,0.)),tip=ecol(uLv-1.,vec3(vK*5.,1.,0.)),col=mix(hot,tip,smoothstep(.15,.85,vU.x));gl_FragColor=vec4((col*b*.95+vec3(1.,.66,.28)*c*(.12+.12*uLv))*vL,b*.55*vL);}`); root.add(this.flame);
    // 쓰는 중: 벗겨져 날아가는 큰 깃털. 뒤로 갈수록 느려지고 넓어지며 옆으로 말림, 색이 식음
    this.peel = ribbons(g, 170, 14, 41, (x, y, z, nx, ny, nz) => y > 0.25 && y < 1.1 && nz < 0.6 && Math.abs(x) > 0.35, U, `attribute vec3 aN,aS;attribute vec2 aU;varying vec2 vU;varying float vK,vL,vQ;uniform float uT,uBurn,uLeft;uniform vec2 uPath;
      vec3 path(float s,float q){float o=.05+.95*pow(s/10.,.75)*(.25+.75*aS.y);vec3 p=position+vec3(aN.x*o*1.5,aN.y*o*.25,-s);float w=min(1.,s*.3),ph=aS.x*40.-uT*4.;p.x+=sin(s*.75+ph)*.34*w-uPath.x*s+uPath.y*s*s*.5;p.y+=sin(s*.9+aS.z*40.-uT*3.4)*.2*w-.25*min(1.,s*.12);p.y=max(p.y,.1);return p;}
      void main(){float q=fract(uT*(.95+.6*aS.x)+aS.z*9.),X=11.5*(1.-pow(1.-q,1.9)),L=(1.3+3.1*aS.y)*(.45+.8*q);float s=max(0.,X-L*(1.-aU.x));
        vL=step(position.z,mix(-2.3,2.9,uLeft))*smoothstep(0.,.05,uBurn)*step(aS.x,.45+.7*uBurn)*pow(1.-q,.55)*smoothstep(0.,.08,q)*mix(.22,1.,smoothstep(.4,2.6,s));
        vec4 a=modelViewMatrix*vec4(path(s,q),1.),b=modelViewMatrix*vec4(path(s+.18,q),1.);vec3 d=normalize(b.xyz-a.xyz),n=normalize(cross(d,a.xyz));
        a.xyz+=n*aU.y*(.13+.2*aS.y)*(.8+1.2*q)*sin(3.14159*min(1.,pow(aU.x,.6)*.88+.09));vU=aU;vK=aS.x;vQ=q;vL*=smoothstep(1.2,3.5,-a.z);gl_Position=projectionMatrix*a;}`,
      `varying vec2 vU;varying float vK,vL,vQ;${NOISE}${ecol}${feather}void main(){if(vL<.004)discard;float c,b=fx(vU,vK,c);vec3 col=mix(ecol(uLv,vec3(vK*9.,0.,0.)),vec3(.9,.07,.01),smoothstep(.3,1.15,vQ*.8+vU.x*.5));gl_FragColor=vec4((col*b+vec3(1.,.66,.28)*c*.4*(1.-vQ))*vL,b*.72*vL);}`); root.add(this.peel);
    // 타는 자국: 가장자리부터 식어 가는 불길
    this.skid = new Trails(scene, 2, 64, 1.6, U, `void main(){float u=vQ.y,n=en(vec3(vQ.x*2.2,vQ.z*1.1,uT*2.2)),m=en(vec3(vQ.x*5.,vQ.z*2.7,uT*3.)),r=abs(vQ.x)+(n-.5)*.7,b=smoothstep(.95,.35,r+(1.-u)*.55)*(.55+.7*m);vec3 cool=mix(vec3(.45,.02,.01)*length(vC),vC,smoothstep(.25,.8,u));float f=smoothstep(0.,.35,u);gl_FragColor=vec4(cool*b*f*1.15+vec3(1.,.8,.4)*smoothstep(.5,0.,r)*smoothstep(.8,1.,u)*.35,b*f*.6);}`);
    this.tail = new Trails(scene, 2, 54, 0.75, U, `void main(){float u=vQ.y,w=(en(vec3(vQ.z*.35,uT*2.,0.))-.5)*.9*(1.-u),n=en(vec3((vQ.x-w)*2.4,vQ.z*.7+uT*3.,uT*1.5)),r=abs(vQ.x-w)+(n-.5)*.8,b=smoothstep(.9,.2,r+(1.-u)*.4);vec3 c=mix(vec3(.6,.03,.01)*length(vC),vC,u);gl_FragColor=vec4((c*b*1.2+vec3(1.,.85,.5)*smoothstep(.35,0.,r)*u*u*.5*length(vC))*u,b*.5*u*min(1.,length(vC)*2.));}`);
    this.motes = new Motes(scene, 170, 'float r=length(q*vec2(1.,.8+.5*sin(vA.z*3.))),co=smoothstep(.45,.0,r),h=pow(max(0.,1.-r),2.);gl_FragColor=vec4((vC*h*1.1+vec3(1.,.85,.55)*co*.8)*vA.y,h*.45*vA.y);');
    this.pals = PAL; this.tmp = V();
  }
  static ring = `float n=en(vec3(cos(a)*3.,sin(a)*3.,uT*3.-r*3.)),z1=r-.62-(n-.5)*.55;float v=smoothstep(.34,0.,abs(z1))*(.5+.8*n);`;
  static jet = `float n=en(vec3(normalize(vP.xy)*1.6,z*3.-uT*6.)),s=smoothstep(.35,.8,n);float v=s*.7*smoothstep(0.,.1,z)*pow(1.-z,1.6);`;
  update(S, dt) {
    const { root, view: v, side, E, lv, drift, burn, hold, full, tint, t } = S; this.flame.visible = S.warm || (S.b < 0.25 && E > 0.08); this.peel.visible = S.warm || S.b > 0.02; if (S.dir <= 0.02) this.skid.cut(); if (S.b <= 0.05) this.tail.cut();
    for (const s of [-1, 1]) {
      const l = s > 0 ? 1 : 0; if (drift > 0.02 && v.grounded !== false) this.skid.push(l, this.tmp.copy(v.pos).addScaledVector(v.up, 0.06).addScaledVector(v.fwd, -1.45).addScaledVector(side, s * 0.97), side, 0.13 + 0.09 * lv + 0.1 * hold, 0.55 + 0.15 * lv, tint(l * 0.5 + t * 0.8));
      if (S.b > 0.05) this.tail.push(l, this.tmp.copy(v.pos).addScaledVector(v.up, 0.16).addScaledVector(v.fwd, -2.0).addScaledVector(side, s * 0.95), side, 0.3, S.b * 0.8, tint(l * 0.5 + t), 0.8);
    }
    this.skid.update(dt); this.tail.update(dt);
    const away = burn > 0; // 불씨: 소용돌이치며 떠오르고, 쓸 때는 뒤에 남아 천천히 흩어짐 (모을 때 들어오는 것은 fxDraw.js)
    this.motes.update(away ? 170 * burn : drift <= 0.02 && E > 0.2 ? 5 + 5 * lv + 8 * full : 0, dt, (q) => { const s = Math.random() < 0.5 ? -1 : 1; q.d = away ? 0.5 + Math.random() * 0.6 : 0.45 + Math.random() * 0.5; q.p.set(s * (0.6 + 0.5 * Math.random()), 0.15 + (away ? 0.7 : 0.35) * Math.random(), -2.2 + 1.6 * Math.random()).applyMatrix4(root.matrixWorld); q.v.copy(v.vel).multiplyScalar(away ? 0.35 + 0.35 * Math.random() : 0.84 + 0.1 * Math.random()).addScaledVector(side, s * (1.2 + 2.4 * Math.random())); q.v.y += 0.8 + 2.2 * Math.random(); q.z = (0.05 + 0.09 * Math.random() ** 2) * (away ? 1.3 : 1); q.c.copy(tint(Math.random() * 4)); q.r = Math.random() * 6.3; },
      (q, dt) => { q.r += dt * 5; q.v.x += Math.sin(q.r * 2 + q.p.z) * 9 * dt; q.v.y += Math.cos(q.r * 1.7 + q.p.x) * 6 * dt; q.p.addScaledVector(q.v, dt); if (q.t > q.d * 0.5) { q.c.g *= 1 - 2.2 * dt; q.c.b *= 1 - 4 * dt; } });
  }
}
