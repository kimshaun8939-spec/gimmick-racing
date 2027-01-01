// 차가 스스로 뛸 때: 네 바퀴 밑 추진 빛(lift), 뛴 자리의 바닥 자국(mark), 내려앉을 때의 불티(land). 모양은 이펙트마다 mark 셰이더로
import * as THREE from 'three';
import { NOISE, BLEND, V, Motes } from './fxKit.js';

const WH = [[-0.9, 1.5], [0.9, 1.5], [-0.9, -1.45], [0.9, -1.45]];
export class Jump {
  constructor(scene, root, U, st) {
    this.root = root; this.kick = 0; this.l = 0; this.K = { value: 1 }; this.k = { value: 0 }; this.seed = { value: 1 }; this.lift = { value: 0 }; this.n = 0;
    this.mark = new THREE.Mesh(new THREE.PlaneGeometry(9, 9).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ ...BLEND, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, uniforms: { ...U, K: this.K, k: this.k, seed: this.seed }, vertexShader: 'varying vec3 vP;void main(){vP=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `varying vec3 vP;uniform float K,k,seed;${NOISE}${st.ecol}${st.markFns || ''}void main(){vec2 q=vP.xz;float v=0.,soot=0.;${st.mark}float f=(1.-K)*(1.-K)*k*smoothstep(4.5,3.4,length(q));gl_FragColor=vec4(ecol(max(uLv,1.5),vec3(q.x,0.,q.y))*v*f*1.3,min(.85,(v*.45+soot)*f));}` })); this.mark.frustumCulled = false; this.mark.renderOrder = 2; this.mark.visible = false; scene.add(this.mark);
    const P = [], A = [], I = [], S = 14; for (const [x, z] of WH) { const o = P.length / 3; for (let j = 0; j <= 5; j++) for (let i = 0; i <= S; i++) { P.push(x, j / 5, z); A.push(i / S * 6.2832, j / 5); } for (let j = 0; j < 5; j++) for (let i = 0; i < S; i++) { const q = o + j * (S + 1) + i; I.push(q, q + 1, q + S + 1, q + S + 1, q + 1, q + S + 2); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aA', new THREE.Float32BufferAttribute(A, 2)); g.setIndex(I);
    this.jet = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...BLEND, uniforms: { ...U, lift: this.lift }, vertexShader: `attribute vec2 aA;varying vec2 vA;varying vec3 vN,vV;uniform float lift;void main(){vA=aA;float j=aA.y,r=.24*(1.-.8*j)*(.6+.4*lift);vec3 p=vec3(position.x+cos(aA.x)*r,.2-j*(.35+1.35*lift),position.z+sin(aA.x)*r*1.25);vec4 a=modelViewMatrix*vec4(p,1.);vN=normalMatrix*vec3(cos(aA.x),0.,sin(aA.x));vV=-a.xyz;gl_Position=projectionMatrix*a;}`,
      fragmentShader: `varying vec2 vA;varying vec3 vN,vV;uniform float lift;${NOISE}${st.ecol}void main(){float f=abs(dot(normalize(vN),normalize(vV))),j=vA.y,n=en(vec3(vA.x*1.3+j*5.-uT*3.,j*3.-uT*15.,1.)),h=pow(.5+.5*sin(vA.x*2.+j*9.-uT*22.),4.),v=pow(f,1.6)*pow(1.-j,1.1)*(.45+.7*n+.5*h)*lift;gl_FragColor=vec4(ecol(max(uLv,1.8),vec3(j*3.,0.,0.))*v*2.2+vec3(.9)*pow(f,5.)*pow(1.-j,3.)*lift*.7,v*.5);}` })); this.jet.frustumCulled = false; this.jet.renderOrder = 4; root.add(this.jet);
    this.sp = new Motes(scene, 56, 'float r=length(q*vec2(1.,2.6)),b=pow(max(0.,1.-r),1.6);gl_FragColor=vec4((vC*b*1.6+vec3(.9)*b*b*b*.6)*vA.y,b*.5*vA.y);'); this.want = 0;
  }
  burst(k, v, land) { this.pow = k; this.land = land; this.want = Math.round(land ? 14 + 26 * k : 12 + 16 * k); if (!land) this.kick = 0.5 + 0.5 * k; this.K.value = 0; this.k.value = land ? 0.35 + 0.5 * k : 0.6 + 0.6 * k; this.seed.value = Math.random() * 50; this.place = true; }
  update(S, dt, lift) {
    const v = S.view, R = Math.random; this.kick = Math.max(0, this.kick - dt * 3.2); this.lift.value = Math.min(1, Math.max(lift, this.kick)); this.jet.visible = S.warm || this.lift.value > 0.02;
    if (this.place) { this.place = false; this.mark.position.copy(v.pos).addScaledVector(v.up, 0.05); this.mark.quaternion.copy(this.root.quaternion); this.mv = v.vel.clone().multiplyScalar(0.9); }
    this.K.value = Math.min(1, this.K.value + dt / 0.85); this.mark.visible = S.warm || this.K.value < 1; if (this.K.value < 1 && this.mv) { this.mark.position.addScaledVector(this.mv, dt); this.mv.multiplyScalar(Math.exp(-1.2 * dt)); } // 뛴 자리는 금방 뒤로 가므로 조금 끌고 감
    this.sp.acc = this.want; this.want = 0;
    this.sp.update(0, dt, (q) => { const [x, z] = WH[Math.floor(R() * 4)], a = R() * 6.3, s = this.land ? 2 + 5 * R() * this.pow : 1.5 + 3.5 * R(); q.d = 0.28 + 0.34 * R(); q.p.set(x, 0.1, z).applyMatrix4(this.root.matrixWorld); q.v.copy(v.vel).multiplyScalar(this.land ? 0.72 : 0.6).addScaledVector(S.side, Math.cos(a) * s).addScaledVector(v.fwd, Math.sin(a) * s).addScaledVector(v.up, 0.8 + 2.2 * R()); q.z = 0.05 + 0.05 * R(); q.r = a; q.c.copy(S.tint(R() * 4)); },
      (q, dt) => { q.v.y -= 9 * dt; q.p.addScaledVector(q.v, dt); });
  }
}
/** 공중에서 내려앉을 자리 표시에 쓰는 재질 (둥근 판 RingGeometry(0.6, 2.2)에): 딱딱한 선 대신 안으로 감겨 드는 플라즈마 결 */
export const aimMat = (color) => { const t = { value: 0 }, m = new THREE.ShaderMaterial({ ...BLEND, polygonOffset: true, polygonOffsetFactor: -3, uniforms: { t, c: { value: new THREE.Color(color) } }, vertexShader: 'varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: 'varying vec3 p;uniform float t;uniform vec3 c;void main(){float r=length(p),a=atan(p.z,p.x),w=r-1.35+.1*sin(a*3.+t*3.)+.06*sin(a*7.-t*5.),s=.5+.5*sin(a*2.+r*5.+t*5.),v=exp(-w*w*14.)*(.25+.75*s);gl_FragColor=vec4(c*v*.9+v*v*v*.35,v*.4);}' }); m.onBeforeRender = () => { t.value = performance.now() / 1000 % 1000; }; return m; };
