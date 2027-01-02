// 상대 차용 가벼운 에너지: 차체 빛 + 플라즈마 띠 1 + (뒤 꼬리·바닥 빛·점프 추진) 1 = 그리기 2번. 멀리서도 얼마나 찼는지(뒤에서 앞으로 차오름, 바닥 빛)와 쓰는 중(긴 꼬리)이 보이게 크고 단순하게
import * as THREE from 'three';
import { V, ease, uniforms, NOISE, BLEND, patch, skin, sizer } from './fxKit.js';
import { plasma } from './fxPlasma.js';
import { Pulse } from './fxPulse.js';
import { Lance } from './fxLance.js';
import { MechKit } from './mechKit.js';

const SKIN = new Map(); // 같은 차는 겉면을 한 번만 잼
const stage = (e) => e >= 0.8 ? 3 : e >= 0.5 ? 2 : e >= 0.2 ? 1 : 0;
export class EnergyLite {
  constructor(scene, player, carId = 'volt', color = '#7fd8ff', paint = color) {
    const U = this.U = { ...uniforms(), uJump: { value: 0 }, uLift: { value: 0 }, uDraw: { value: 0 } }; this.scene = scene; this.p = player; this.root = player.model.root; this.e = this.burn = this.lvs = this.full = this.flash = this.hs = this.hold = this.lift = this.sip = this.got = this.j = this.n = 0; this.fwd = V(0, 0, 1); this.side = V(); this.tmp = V();
    // 고른 색 하나에서 어두운 색 → 밝은 색 → 흰 심
    const c = new THREE.Color(color), h = c.getHSL({}), v3 = (q) => `vec3(${[q.r, q.g, q.b].map((x) => x.toFixed(3)).join()})`, at = (s, l) => v3(new THREE.Color().setHSL(h.h, s, l)); this.hot = new THREE.Color().setHSL(h.h, 1, 0.66);
    const ecol = `\nconst vec3 HOT=${at(1, 0.9)};\nvec3 ecol(float lv,vec3 p){float a=smoothstep(.25,.75,en(p*1.1+vec3(uT*.2,-uT*.5,-uFlow*.7)));return mix(mix(${at(1, 0.3)},${at(1, 0.45)},a),mix(${at(1, 0.48)},${at(1, 0.7)},a),smoothstep(.8,2.8,lv));}\n`, st = plasma.style(carId, ecol, 'lite-' + carId + c.getHexString()); // 얼마나 찼는지가 멀리서도 보이게 차체 빛을 조금 더함
    // 꼬리부터 앞으로 물드는 양이 곧 게이지: 찬 곳은 차 색이 에너지 색으로, 경계는 밝은 물결 띠
    st.body += 'float gz=vEn.z+.16*(n1-.5),fl2=smoothstep(front+.08,front-.08,gz)*smoothstep(.02,.08,uE)*(1.-smoothstep(0.,.6,uBurn));outgoingLight=mix(outgoingLight,col*(.1+.55*max(outgoingLight.r,max(outgoingLight.g,outgoingLight.b))),fl2*(.5+.25*uFull));e+=(fl2*(.05+.03*uLv)+uBurn*.08)*col*(.6+.8*film)+(col+HOT*.25)*exp(-pow((gz-front)/.09,2.))*smoothstep(.02,.1,uE)*smoothstep(1.,.93,uE)*(1.-uBurn)*.9;';
    this.root.traverse((o) => { for (const m of [].concat(o.material || [])) patch(m, U, st); });
    player.model.sync(player.view, 1, 0); if (!SKIN.has(carId)) SKIN.set(carId, skin(this.root, 0.05)); this.fx = new plasma.Fx(scene, this.root, SKIN.get(carId), U, carId, st, true);
    // 꼬리(세운 판 2 + 눕힌 판 1), 바닥 빛, 네 바퀴 아래 추진을 한 덩어리로. aK: 0 꼬리 1 바닥 2 추진
    const P = [], K = [], W = [], I = [], quad = (k, f, nu = 1) => { const b = P.length / 3; for (let i = 0; i <= nu; i++) for (const y of [-1, 1]) { P.push(...f(i / nu, y)); K.push(k); W.push(i / nu, y); } for (let i = 0; i < nu; i++) { const a = b + i * 2; I.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); } };
    for (const a of [0, 1.05, -1.05]) quad(0, (u, y) => [y * Math.cos(a), 0.62 + y * Math.sin(a) * 0.8, -2 - u], 14); quad(1, (u, y) => [y * 2.7, 0.08, 4.2 - 8.4 * u]); for (const x of [-0.85, 0.85]) for (const z of [1.4, -1.4]) for (const a of [0, 1.57]) quad(2, (u, y) => [x + y * 0.17 * Math.cos(a), 0.3 - u, z + y * 0.17 * Math.sin(a)]);
    for (let i = 0; i < 12; i++) quad(3, () => [i, 0, 0], 9); // 모으는 중: 길에서 휘어 들어오는 줄기
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aK', new THREE.Float32BufferAttribute(K, 1)); g.setAttribute('aU', new THREE.Float32BufferAttribute(W, 2)); g.setIndex(I);
    this.m = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...BLEND, uniforms: U, vertexShader: `attribute float aK;attribute vec2 aU;varying vec2 vU;varying float vK,vN;varying vec3 vP;uniform vec2 uPath;uniform float uBurn,uJump,uLift,uDraw,uT,uPx,uE,uFull;
      vec3 pull(float i,float r,float r2,float u){float sd=mod(i,2.)*2.-1.,f=sin(3.14159*u),an=u*5.+r*40.;float v=min(1.,u/.55),w=max(0.,(u-.55)/.45);vec3 c=vec3(sd*1.08,.4+.35*r,1.1-1.4*r),b=c+vec3(sd*.3,-.2,1.5),a=vec3(sd*(2.+1.4*r2),.08,b.z+1.+1.4*r2);return mix(mix(a,b,v),mix(b,c,v),v)+vec3(cos(an),sin(an)*.5,sin(an))*sin(3.14159*v)*.16+vec3(-sd*.2*w*w,.08*sin(w*6.+r*9.),-w*(c.z+3.2));}
      void main(){vU=aU;vK=aK;vN=1.;vec3 p=position;if(aK>2.5){float i=p.x,r=fract(i*.618+.1),t=uT*(.85+.3*r)+r*7.,q=fract(t),r2=fract(floor(t)*.37+r*3.1),u=clamp(q*1.4-.42*aU.x,0.,1.);vec3 c=pull(i,r,r2,u);vec4 m=modelViewMatrix*vec4(c,1.);vec3 d=mat3(modelViewMatrix)*(pull(i,r,r2,min(1.,u+.03))-pull(i,r,r2,max(0.,u-.03)));float w=.075*(1.-.5*u)*(1.-.7*aU.x),mn=1.6*max(.3,-m.z)/uPx;m.xyz+=normalize(cross(d,m.xyz)+1e-6)*aU.y*max(w,mn);vU.x=clamp(max(uDraw*(2.+10.*uE),uFull*8.)-i,0.,1.)*(1.-uBurn)*clamp(w/mn,.3,1.)*smoothstep(0.,.15,q)*smoothstep(1.,.9,q)*smoothstep(1.,.85,u)*(1.-aU.x)*smoothstep(0.,.08,aU.x+.02);vP=c;gl_Position=max(uDraw,uFull)<.02?vec4(2.,2.,2.,1.):projectionMatrix*m;return;}if(aK<.5){float s=(-2.-p.z)*(5.+13.*uBurn);p.x=p.x*(.75+.12*s*.5)-uPath.x*s+uPath.y*s*s*.5;p.y=max(.06,p.y);p.z=-2.-s;if(uBurn<.02)p=vec3(0.,-9.,0.);}else if(aK>1.5){float j=max(uJump,uLift);p.y=.3-aU.x*(.3+1.5*j);if(j<.02)p=vec3(0.,-9.,0.);}vP=p;gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);vN=aK<.5?.25+.75*smoothstep(2.5,8.,gl_Position.w):1.;}`,
      fragmentShader: `varying vec2 vU;varying float vK,vN;varying vec3 vP;uniform float uJump,uLift;${NOISE}${ecol}
      void main(){float r=abs(vU.y),v,a;vec3 c=ecol(uLv,vP);if(vK>2.5){v=pow(max(0.,1.-r*r),1.5)*vU.x;gl_FragColor=vec4(c*v*1.5+HOT*v*v*.25,v*.7);}
        else if(vK<.5){float x=vU.x,n=en(vec3(vU.y*3.,x*6.-uT*9.,3.)),l=pow(1.-x,mix(2.6,.9,smoothstep(.1,.8,uE)))*uBurn*(.5+.7*smoothstep(.05,.8,uE)),g=0.;for(int i=0;i<4;i++){float fi=float(i),y=vU.y-(.18+.42*x)*sin(x*(8.+2.5*fi)-uT*(11.+2.*fi)+fi*2.1)-(.16*fi-.24)*(.5+x),w=.1+.07*x;g+=exp(-y*y/(w*w));} /* 서로 감기는 띠 넷 */
          v=(g*.75+.22*n)*l*smoothstep(1.,.55,r)*vN;gl_FragColor=vec4(c*v*1.25+HOT*min(1.,g*g*.3)*l*l*.35*vN,min(.85,v*.75));}
        else if(vK<1.5){float sz=mix(.5,1.1,uE);vec2 q=vec2(vU.y,(vU.x*2.-1.)-.5*(1.-uE))/sz;float k=max(smoothstep(.1,1.,uE)*(1.-uBurn)*(.4+.25*uLv+.35*uFull),max(uBurn*.5,uFlash));v=pow(max(0.,1.-length(q)),1.5)*k*(.8+.2*en(vP*1.3+uT));gl_FragColor=vec4(c*v*1.6,v*.5);}
        else{v=smoothstep(1.,0.,r)*pow(1.-vU.x,.8)*max(uJump,uLift);gl_FragColor=vec4(c*v*1.6+HOT*v*v*.6,v*.4);}}` })); sizer(this.m, U); this.m.frustumCulled = false; this.m.renderOrder = 4; this.root.add(this.m); this.pulse = new Pulse(this.root, U, st); this.pulse.quiet = true; this.level = 1; this.sub = false; this.lance = new Lance(this.root, U, carId, new THREE.Color(color).lerp(new THREE.Color('#ffffff'), 0.35)); this.kit = new MechKit(this.root, U, carId, paint, st, color); this.S = { root: this.root, view: player.view };
  }
  fire(e) { this.ft = 0; this.fired = stage(e); this.flash = 0.25 + 0.25 * e; }
  jump(k = 0.6) { this.j = 0.5 + 0.5 * k; }
  land(k = 0.5) { this.j = 0.4 * k; this.flash = Math.max(this.flash, 0.25 * k); }
  wave() {}
  /** Energy.update 와 같은 값 */
  update(e, drift, force, dt, t, left = 1) {
    const burn = this.sub ? 0 : force; this.lance.update(this.sub && force > 0, dt);
    const U = this.U, v = this.p.view, warm = this.n++ < 2; this.e += (e - this.e) * ease(burn > 0 ? 12 : 9, dt); this.burn += (burn - this.burn) * ease(burn > 0 ? 14 : 6, dt); this.flash = Math.max(0, this.flash - dt * 2.5); this.j *= Math.exp(-5 * dt); this.lvs += ((burn > 0 ? Math.min(this.fired || 1, Math.max(0.9, this.e * 3.3)) : stage(e)) - this.lvs) * ease(14, dt); this.full += ((e >= 0.97 && burn <= 0 ? 1 : 0) - this.full) * ease(7, dt); this.flow = (this.flow || 0) + dt * (burn > 0 ? -3.2 : 1);
    if (dt > 0) { this.side.crossVectors(v.up, v.fwd).normalize(); const k = this.tmp.subVectors(v.fwd, this.fwd).dot(this.side) / Math.max(0.2, v.vel.length() * dt), m = ease(6, dt), p = U.uPath.value; this.fwd.copy(v.fwd); p.x += (Math.max(-0.7, Math.min(0.7, v.vel.dot(this.side) / Math.max(20, v.vel.dot(v.fwd)))) - p.x) * m; p.y += (Math.max(-0.02, Math.min(0.02, k)) - p.y) * m; }
    U.uLv.value = this.lvs; U.uE.value = this.e; U.uBurn.value = this.burn; U.uLeft.value = burn > 0 ? left : 0; U.uFull.value = this.full; U.uFlash.value = this.flash; U.uFlow.value = this.flow % 1000; U.uT.value = t % 1000; U.uJump.value = this.j; this.dr = (this.dr || 0) + ((burn > 0 ? 0 : Math.min(1, drift * 1.3)) - (this.dr || 0)) * ease(6, dt); U.uDraw.value = this.dr; U.uLift.value = Math.min(1, this.lift || 0); U.uLen.value = 1; U.uRun.value = (U.uRun.value + dt * (burn > 0 ? 3 : 1.4)) % 1000; U.uFire.value = this.ft = (this.ft ?? 9) + dt; this.hs += ((drift > 0.02 ? Math.min(1, this.hold) : 0) - this.hs) * ease(5, dt); U.uHold.value = this.hs; this.root.updateMatrixWorld(); U.uCarInv.value.copy(this.root.matrixWorld).invert();
    Object.assign(this.S, { E: this.e, b: this.burn, warm }); this.fx.update(this.S, dt); this.pulse.update(dt); this.kit.update(this.level, dt, force); this.m.visible = warm || this.e > 0.1 || this.burn > 0.02 || this.j > 0.02 || this.dr > 0.02 || this.flash > 0.02 || this.lift > 0.02; this.p.model.fire?.(this.hot);
  }
  dispose() { this.pulse.dispose(); this.kit.dispose(); this.lance.dispose(); for (const m of [this.m, this.fx.m]) { m.removeFromParent(); m.geometry.dispose(); m.material.dispose(); } }
}
