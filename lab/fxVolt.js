// 볼트의 이펙트 = 푸른 번개. 색은 끝까지 푸른빛(짙은 파랑 → 하늘빛 → 거의 흰 하늘빛)이고 단계는 모양으로 구분
//   1단계 이음새를 흐르는 가는 금 / 2단계 차체를 타는 가지 번개 / 3단계 굵은 줄기, 바닥으로 떨어지는 번개, 날개 끝의 고리 방전 / 가득: 날개 끝끼리 이어짐
//   쓰는 중: 번개가 뒤로 꺾이며 쏘아지고, 곧은 빛줄기 두 줄이 길게 남음
import * as THREE from 'three';
import { V, NOISE, BLEND, ribbons, Trails, Motes } from './fxKit.js';

export const PAL = [['#0c36d8', '#1a78ff'], ['#0f3fe6', '#1a78ff'], ['#1673ff', '#2fd2ff', '#3a8bff'], ['#55d4ff', '#dff8ff', '#7cc4ff']];
const ecol = `
vec3 ecol(float lv,vec3 p){float a=step(.5,en(p*2.3+vec3(floor(uT*9.)*.7,0.,-uFlow*1.6)));
  vec3 c1=mix(vec3(.005,.08,.9),vec3(.01,.3,1.),a),c2=mix(vec3(.02,.3,1.),vec3(.04,.78,1.),a),c3=mix(vec3(.14,.58,1.),vec3(.6,.92,1.),a);c2+=vec3(.12,-.06,0.)*step(.8,en(p*1.7+4.));
  return mix(mix(c1,c2,smoothstep(1.3,1.7,lv)),c3,smoothstep(2.3,2.7,lv));}
`;
const fns = `
vec2 vh(vec2 p){p=vec2(dot(p,vec2(127.1,311.7)),dot(p,vec2(269.5,183.3)));return fract(sin(p)*43758.5453);}
// 금 간 무늬: 칸 사이 경계까지의 거리와 칸 번호
vec3 crack(vec2 x){vec2 n=floor(x),f=fract(x),mr,mg;float md=8.;for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){vec2 g=vec2(i,j),r=g+vh(n+g)-f;float d=dot(r,r);if(d<md){md=d;mr=r;mg=g;}}
  md=8.;for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){vec2 g=mg+vec2(i,j),r=g+vh(n+g)-f;if(dot(mr-r,mr-r)>1e-4)md=min(md,dot(.5*(mr+r),normalize(r-mr)));}return vec3(md,vh(n+mg));}
`;
const body = `
  vec2 cq=vec2(vEn.z*1.5,(abs(vEn.x)+vEn.y*1.15)*2.1);vec3 ck=crack(cq);vec3 col=ecol(uLv,vEn);
  float tick=floor(uT*11.),on=step(.62-.42*uE-.2*uFull-.15*uHold,fract(ck.y*7.+tick*.37+ck.z*3.)),w=.014+.012*uLv-.016*uFull,ln=smoothstep(w,w*.25,ck.x),gl=exp(-ck.x*13.)*(1.-.55*uFull);
  float pulse=mix(.2,.6,smoothstep(1.,2.,uLv))+1.1*pow(.5+.5*sin(vEn.z*3.2-uFlow*9.),6.);
  e+=fill*(col*(ln*1.5*pulse+gl*.34)*(.25+.75*on)*(.4+.25*uLv)*(1.-.35*uFull)+vec3(.85,.93,1.)*ln*on*pulse*(.1+.2*uLv)*(1.-.4*uFull));
  e+=col*rim*fill*(.1*uE+.3*uFull)+col*uFlash*(.25+rim);
  // 가득: 앞뒤로 계속 달리는 얇은 빛 띠
  float ring=exp(-pow((fract(vEn.z*.17-uT*1.5)-.5)*16.,2.));e+=mix(col,vec3(1.),.5)*ring*uFull*.55*fill;
  // 쓰는 중: 곧은 줄이 계단처럼 꺾여 뒤로 달리고, 번개 금이 앞코부터 꺼짐
  float cut=mix(-2.9,2.9,uLeft),rest=step(vEn.z,cut),ed=exp(-abs(vEn.z-cut)*5.),st=step(.72,eh(vec3(floor(vEn.x*9.),floor(vEn.y*9.),floor(vEn.z*1.3+uT*15.))));
  e+=uBurn*(col*(rest*(ln*1.3+st*.3)+ed*.8+rim*.22)+vec3(1.)*ed*ed*.4);
`;
/** 빨려 드는 모양: 각지게 꺾이는 가닥과 반짝이는 조각. 등지느러미와 옆 이음새로 들어감 */
const draw = { grain: 0.45, tail: '.62', w: (g, R) => g ? 0.05 + 0.05 * R() : 0.055 + 0.045 * R(),
  wob: 'float k=floor(uT*14.+r*9.),s=u*(13.+5.*r);p+=vec3(zz(s+r*40.,k),zz(s*1.1+r*70.,k+5.)*.7,zz(s*.9+r*20.,k+9.))*f*mix(.2,.1,aS.z);',
  frag: 'float core=smoothstep(.34,.08,r),halo=pow(1.-r,2.),fa=1.-.75*vU.x,tw=mix(1.,.55+.45*step(.4,fract(uT*9.+vS.x*7.)),g);if(g>.5){halo*=1.-abs(vU.x*2.-1.);core*=1.-abs(vU.x*2.-1.);}gl_FragColor=vec4((col*halo*1.25+vec3(.85,.95,1.)*core*(.45+.55*vP))*fa*tw*vL,(halo*.55+core*.35)*fa*vL);',
  to: (p, s, R) => R() < 0.4 ? p.set(s * 0.05, 1.02 + 0.08 * R(), -0.5 - 1.5 * R()) : p.set(s * (0.86 + 0.08 * R()), 0.45 + 0.3 * R(), -2 + 2.4 * R()) };
const mark = 'vec3 c=crack(q*1.5+seed);float l=length(q*vec2(1.2,.75)),R=.6+3.4*K;v=(smoothstep(.07,.01,c.x)*1.3+exp(-c.x*9.)*.25)*smoothstep(R,R*.6,l)*step(.25,fract(c.y*9.+seed));';
export const style = { id: 'volt', ecol, fns, body, draw, mark, markFns: fns };

/** 번개 가닥들. 자리: 겉면(0~9) / 바퀴에서 땅으로(10~13) / 날개 끝의 고리(14~17) / 가득 찼을 때 날개 사이(18·19) */
class Bolts {
  constructor(g) {
    this.src = g; this.n = 20; this.len = 13; this.a = Array.from({ length: this.n }, () => ({ t: 0, k: 0 })); const c = this.n * this.len * 2, q = this.g = new THREE.BufferGeometry(), I = [];
    for (const k of ['position', 'aT', 'aQ', 'color']) q.setAttribute(k, new THREE.BufferAttribute(new Float32Array(c * 3), 3)); for (let i = 0; i < this.n; i++) for (let j = 0; j < this.len - 1; j++) { const o = (i * this.len + j) * 2; I.push(o, o + 1, o + 2, o + 2, o + 1, o + 3); } q.setIndex(I);
    this.m = new THREE.Mesh(q, new THREE.ShaderMaterial({ ...BLEND, vertexColors: true,
      vertexShader: 'attribute vec3 aT,aQ;varying vec3 vC;varying vec2 vQ;void main(){vC=color;vQ=aQ.xz;vec4 a=modelViewMatrix*vec4(position,1.);vec3 d=(modelViewMatrix*vec4(aT,0.)).xyz;a.xyz+=normalize(cross(d,a.xyz)+1e-5)*aQ.x*aQ.y;a.z+=.03;gl_Position=projectionMatrix*a;}',
      fragmentShader: 'varying vec3 vC;varying vec2 vQ;void main(){float r=abs(vQ.x),core=smoothstep(.26,.1,r),halo=pow(1.-r,2.2);gl_FragColor=vec4((vC*halo*.95+vec3(.95,.97,1.)*core)*vQ.y,(halo*.5+core*.4)*vQ.y);}' }));
    this.m.frustumCulled = false; this.m.renderOrder = 7;
  }
  at(u, v, h) { const { NA, NZ, attributes: { position: P, normal: N } } = this.src, o = Math.round(Math.min(NZ - 2, Math.max(1, u))) * NA + ((Math.round(v) % NA) + NA) % NA; return [P.getX(o) + N.getX(o) * h, P.getY(o) + N.getY(o) * h, P.getZ(o) + N.getZ(o) * h, N.getX(o), N.getY(o)]; }
  strike(i, tint, lv, hold, full) {
    const A = this.a[i], R = Math.random, L = this.len, NZ = this.src.NZ, p = []; let w = 0.03 + 0.014 * lv; A.t = 0.045 + R() * 0.08; A.k = 0.6 + 0.4 * R();
    const zig = (a, b, amp) => { for (let j = 0; j < L; j++) { const u = j / (L - 1), e = Math.sin(Math.PI * Math.min(1, u * 1.6 + 0.1)) ** 0.5 * amp; p.push([a[0] + (b[0] - a[0]) * u + (R() - 0.5) * e, Math.max(0.05, a[1] + (b[1] - a[1]) * u + (R() - 0.5) * e), a[2] + (b[2] - a[2]) * u + (R() - 0.5) * e]); } };
    if (i < 10) { const big = lv > 2; if (big) w *= 1.55; let u = NZ * (0.06 + (big ? 0.25 : 0.7) * R()), v = R() * 36, du = big ? 3 + 2 * R() : (R() < 0.5 ? -1 : 1) * (1.4 + 2.2 * R()), dv = (R() - 0.5) * 4; for (let j = 0; j < L; j++) { p.push(this.at(u, v, 0.03 + 0.08 * R())); u += du + (R() - 0.5) * 4; v += dv + (R() - 0.5) * 4.5; } } // 겉면
    else if (i < 14) { const s = i % 2 ? 1 : -1, a = [s * 0.98, 0.3 + 0.25 * R(), -1.4 - 0.5 * R()]; zig(a, [s * (1.5 + (0.5 + 0.5 * hold + 0.2 * lv) * R()), 0.05, a[2] - 0.3 - 1.4 * R()], 0.34); w *= 1.5; } // 바퀴 → 땅
    else if (i < 18) { const s = i % 2 ? 1 : -1, r0 = (i > 15 ? 0.2 : 0.33) + 0.05 * R() + 0.06 * hold, h = R() * 6.3; for (let j = 0; j < L; j++) { const q = h + j / (L - 1) * 5.6, r = r0 * (1 + (R() - 0.5) * 0.42); p.push([s * 1.06 + Math.cos(q) * r, 0.94 + Math.sin(q) * r, -2.3 + Math.sin(q + s) * 0.1]); } w *= 0.95; } // 날개 끝을 감는 고리
    else { const k = i === 18 ? 0.14 : 0.3; zig([-1.02, 0.98, -2.3], [1.02, 0.98, -2.3], k); p.forEach((q, j) => { q[1] += Math.sin(j / (L - 1) * Math.PI) * k * 1.1; }); w *= 1.25; } // 가득: 날개 끝끼리
    const g = this.g.attributes; p.forEach((q, j) => { const a = p[Math.max(0, j - 1)], b = p[Math.min(L - 1, j + 1)], k = w * 1.9 * Math.sin(Math.PI * (j + 0.7) / (L + 0.2)) ** 0.5; for (let e = 0; e < 2; e++) { const o = (i * L + j) * 2 + e; g.position.setXYZ(o, q[0], q[1], q[2]); g.aT.setXYZ(o, b[0] - a[0], b[1] - a[1], b[2] - a[2]); g.aQ.setXYZ(o, e ? 1 : -1, k, 1); g.color.setXYZ(o, tint.r, tint.g, tint.b); } });
  }
  update(S, dt) {
    const g = this.g.attributes, { lv, E, drift, burn, hold, full } = S, on = burn <= 0 && E > 0.03, N = [0, 0, 7, 4][lv] * (1 - 0.75 * full) + 2 * hold * (lv > 1); this.m.visible = S.warm || on || this.was; this.was = on;
    this.a.forEach((A, i) => { const act = on && (i < 10 ? i < N : i < 14 ? lv > 2 && (drift > 0.02 || i < 12) : i < 18 ? lv > 2 && (full < 0.5 || i < 16) : full > 0.4); A.t -= dt; if (A.t <= 0 && act && Math.random() < dt * (8 + 9 * lv + 12 * hold + (i > 13 ? 16 : 0))) this.strike(i, S.tint(i * 0.7 + S.t * 2), lv, hold, full); const f = A.t > 0 && act ? A.k * (0.6 + 0.4 * Math.random()) : 0; for (let o = i * this.len * 2; o < (i + 1) * this.len * 2; o++) g.aQ.setZ(o, f); });
    for (const n of ['position', 'aT', 'aQ', 'color']) g[n].needsUpdate = true;
  }
}

export class VoltFx {
  constructor(scene, root, g, U) {
    this.bolts = new Bolts(g); root.add(this.bolts.m);
    // 쓰는 중: 겉면에서 뒤로 쏘아지는 꺾인 번개. 마디마다 방향이 확 바뀌고 0.05초마다 모양이 튐
    this.shot = ribbons(g, 90, 22, 99, (x, y, z, nx, ny, nz, r) => y > 0.28 && y < 1.05 && Math.abs(x) > 0.25 && nz < 0.5, U, `attribute vec3 aN,aS;attribute vec2 aU;varying vec2 vU;varying float vL,vK;uniform float uT,uBurn,uLeft;uniform vec2 uPath;
      float h(float n){return fract(sin(n*12.9898)*43758.5453)*2.-1.;}float zz(float s,float d){float i=floor(s);return mix(h(i+d),h(i+1.+d),s-i);}
      vec3 path(float s,float tk){float a=min(1.,s*.5)*(.2+.28*aS.y),o=.06+.3*pow(s/10.,.8)*(.2+aS.y);vec3 p=position+vec3(aN.x*o*1.6,aN.y*o*.35,-s);p.x+=zz(s*1.5+aS.x*50.,tk+aS.z*90.)*a-uPath.x*s+uPath.y*s*s*.5;p.y+=zz(s*1.7+aS.z*50.,tk*1.7+aS.x*70.)*a*.55;p.y=max(p.y,.09);return p;}
      void main(){float q=fract(uT*(2.1+1.3*aS.x)+aS.z*9.),X=19.*q,L=2.5+6.*aS.y;float s=max(0.,X-L*aU.x),tk=floor(uT*16.+aS.x*16.);
        vL=step(position.z,mix(-2.4,2.9,uLeft))*smoothstep(0.,.05,uBurn)*step(aS.x,.3+.75*uBurn)*(1.-q*q)*smoothstep(0.,.05,q)*(.6+.4*fract(tk*.37+aS.y*5.));
        vec4 a=modelViewMatrix*vec4(path(s,tk),1.),b=modelViewMatrix*vec4(path(s+.12,tk),1.);vec3 d=normalize(b.xyz-a.xyz),n=normalize(cross(d,a.xyz));
        a.xyz+=n*aU.y*(.05+.075*aS.y)*(1.-.75*aU.x);vU=aU;vK=aS.x;vL*=smoothstep(1.2,3.5,-a.z);gl_Position=projectionMatrix*a;}`,
      `varying vec2 vU;varying float vL,vK;${NOISE}${ecol}void main(){if(vL<.004)discard;float r=abs(vU.y),halo=pow(1.-r,2.),core=smoothstep(.32,.1,r)*(1.-.6*vU.x);vec3 c=ecol(uLv,vec3(vK*9.,0.,vU.x*3.));gl_FragColor=vec4((c*halo*1.1+vec3(.95,.97,1.)*core*.9)*vL,(halo*.5+core*.3)*vL);}`); root.add(this.shot);
    // 바퀴 자국: 땅 위의 꺾인 번개 두 겹
    this.skid = new Trails(scene, 2, 60, 1.1, U, `float h(float n){return fract(sin(n*12.9898)*43758.5453)*2.-1.;}float zz(float s,float d){float i=floor(s);return mix(h(i+d),h(i+1.+d),s-i);}
      void main(){float u=vQ.y,tk=floor(uT*10.+vQ.z*.15),a=abs(vQ.x-zz(vQ.z*.9,3.)*.62),b=abs(vQ.x-zz(vQ.z*1.3,tk)*.8),l=smoothstep(.16,.03,a)+.7*smoothstep(.1,.02,b)*step(.45,fract(tk*.31+floor(vQ.z*.4)*.77)),g=exp(-a*5.);float f=u*u;gl_FragColor=vec4(vC*(l*1.5+g*.5)*f+vec3(.9,.95,1.)*smoothstep(.07,.02,a)*f*f*length(vC)*.8,(l*.35+g*.3)*f*min(1.,length(vC)*1.5));}`);
    // 쓸 때: 곧고 얇은 빛줄기 두 줄
    this.tail = new Trails(scene, 2, 60, 0.6, U, `void main(){float u=vQ.y,r=abs(vQ.x),c=smoothstep(.22,.05,r),g=pow(1.-r,2.5),d=.65+.35*step(.35,fract(vQ.z*.22));gl_FragColor=vec4((vC*g*1.1+vec3(1.)*c*length(vC)*.45)*u*d,g*.35*u*min(1.,length(vC)*2.));}`);
    this.motes = new Motes(scene, 130, 'float l=smoothstep(.2,.0,abs(q.y-.35*(abs(fract(q.x*1.2+.25)*2.-1.)-.5)))*(1.-abs(q.x));gl_FragColor=vec4((vC*l*1.3+vec3(.9,.95,1.)*l*l*.6)*vA.y,l*.5*vA.y);');
    this.pals = PAL; this.tmp = V(); this.lp = V();
  }
  /** 터뜨리는 순간의 고리 모양 (r 0~1 안→밖, a 각도) */
  static ring = `float k6=abs(fract(a*6./6.2832*1.5)-.5)*2.;float w=.55+.45*k6*k6*k6;float z1=abs(r-w*.8-.1*(en(vec3(a*6.,uT*20.,0.))-.5));float v=(smoothstep(.07,.0,z1)+.35*smoothstep(.3,0.,z1));`;
  static jet = `float q=abs(sin(atan(vP.y,vP.x)*2.));float s=pow(1.-q,5.)*.9*step(.25,fract(z*2.6-uT*7.))+.0;float v=s*smoothstep(0.,.08,z)*pow(1.-z,1.3);`;
  update(S, dt) {
    const { root, view: v, side, E, lv, drift, burn, hold, full, tint, t } = S; this.bolts.update(S, dt); this.shot.visible = S.warm || S.b > 0.02; if (S.dir <= 0.02) this.skid.cut(); if (S.b <= 0.05) this.tail.cut();
    for (const s of [-1, 1]) {
      const l = s > 0 ? 1 : 0; if (drift > 0.02 && v.grounded !== false) this.skid.push(l, this.tmp.copy(v.pos).addScaledVector(v.up, 0.06).addScaledVector(v.fwd, -1.5).addScaledVector(side, s * 0.9), side, 0.12 + 0.11 * lv + 0.12 * hold, 0.5 + 0.2 * lv, tint(l * 0.5 + t * 1.5));
      if (S.b > 0.05) this.tail.push(l, this.tmp.copy(v.pos).addScaledVector(v.up, 0.5).addScaledVector(v.fwd, -2.75).addScaledVector(side, s * 0.58), side, 0.075, S.b * 0.9, tint(l * 0.5 + t), 1);
    }
    this.skid.update(dt); this.tail.update(dt);
    const away = true; // 쓸 때 뒤로 흩어지는 조각. 움직임은 뚝뚝 끊김 (모을 때 들어오는 것은 fxDraw.js)
    this.motes.update(burn > 0 ? 120 * burn : 0, dt, (q) => { const s = Math.random() < 0.5 ? -1 : 1; q.away = away; q.d = away ? 0.3 + Math.random() * 0.3 : 0.24 + Math.random() * 0.2; q.l = away ? V(s * (0.5 + 0.5 * Math.random()), 0.3 + 0.6 * Math.random(), -2 + 2 * Math.random()) : V(s * (1.3 + 1.5 * Math.random()), 0.1 + 0.9 * Math.random(), -2.6 + 2 * Math.random()); q.to = away ? V(q.l.x * (1.2 + Math.random()), q.l.y + 0.2, -9 - 8 * Math.random()) : V(s * 0.8, 0.5 + 0.3 * Math.random(), -1.6 + 3.2 * Math.random() * Math.max(0.3, E)); q.z = (away ? 0.13 : 0.1) + 0.1 * Math.random(); q.c.copy(tint(Math.random() * 4)); q.j = 0; },
      (q) => { const k = Math.floor(q.t / q.d * 6) / 6 + 0.02; if (q.j !== k) { q.j = k; q.r = Math.random() * 6.3; q.jx = (Math.random() - 0.5) * 0.35; q.jy = (Math.random() - 0.5) * 0.3; } q.p.copy(q.l).lerp(q.to, q.away ? q.t / q.d : k); q.p.x += q.jx; q.p.y = Math.max(0.08, q.p.y + q.jy); q.p.applyMatrix4(root.matrixWorld); });
  }
}
