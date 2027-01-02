// 차에 에너지가 차오르는 모습의 공통 부분: 단계, 빛, 터지는 고리. 차마다 다른 모양은 fxVolt.js(번개)·fxEmber.js(불꽃)
//   모으는 중 → 가득 → 쓰는 중이 각각 다르게 보이고, 단계(0.2 / 0.5 / 0.8)마다 색과 크기가 확 바뀜
import * as THREE from 'three';
import { V, ease, uniforms, NOISE, BLEND, patch, skin } from './fxKit.js';
import { Draw } from './fxDraw.js';
import { VoltFx, style as voltS, PAL as voltP } from './fxVolt.js';
import { EmberFx, style as emberS, PAL as emberP } from './fxEmber.js';
import { COLORS } from './fxStyle.js';
import { Jump } from './fxJump.js';
import { Burst } from './fxBurst.js';
import { plasma } from './fxPlasma.js';
import { Pulse } from './fxPulse.js';
import { Lance } from './fxLance.js';
import { MechKit } from './mechKit.js';
import { motes } from './fxMotes.js';

/** 에너지 단계: 0 아직 못 씀, 1·2·3 */
export const stage = (e) => e >= 0.8 ? 3 : e >= 0.5 ? 2 : e >= 0.2 ? 1 : 0;
/** 에너지가 보이는 모양 후보. 첫째가 기본. id를 new Energy의 넷째 값으로 */
const KINDS = [plasma, motes];
export const EFFECTS = [...KINDS.map(({ id, name, line }) => ({ id, name, line })), { id: 'bolt', name: '번개·불꽃', line: '볼트는 번개, 엠버는 불꽃이 차에 맺혀요.' }];
const KIND = { volt: { Fx: VoltFx, st: voltS, pal: voltP, ring: 1 }, ember: { Fx: EmberFx, st: emberS, pal: emberP, ring: 0 } };
/** 화면의 에너지 바에 쓸 단계별 색 [[앞, 뒤], …] */
export const barColors = (id) => (COLORS[id] || COLORS.volt).pal.slice(1).map((l) => [l[0], l[1]]);

export class Energy {
  constructor(scene, player, carId = 'volt', fxId) {
    if (!KIND[carId]) carId = 'volt'; const alt = KINDS.find((k) => k.id === (fxId || EFFECTS[0].id)); let K = KIND[carId]; if (alt) { const st = alt.style(carId); K = { st, pal: st.pal, Fx: alt.Fx, smooth: true }; } this.K = K; const U = this.U = uniforms(); this.id = K.st.id; this.p = player; this.root = player.model.root; this.flash = 0; this.burn = 0; this.e = 0; this.lv = 0; this.lvs = 0; this.full = 0; this.hold = 0; this.sip = 0; this.got = 0; this.up = null; this.n = 0;
    this.pal = K.pal.map((l) => l.map((c) => new THREE.Color(c))); this.tc = new THREE.Color(); this.col = new THREE.Color(); this.side = V(); this.fwd = V(0, 0, 1); this.tmp = V();
    this.root.traverse((o) => { for (const m of [].concat(o.material || [])) patch(m, U, K.st); });
    player.model.sync(player.view, 1, 0); const g = skin(this.root, 0.04); this.fx = new K.Fx(scene, this.root, g, U, carId, K.st); this.jp = new Jump(scene, this.root, U, K.st); this.lift = 0; if (K.smooth) this.out = new Burst(this.root, U, K.st, carId); g.dispose(); this.draw = new Draw(this.root, U, K.st); this.pulse = new Pulse(this.root, U, K.st); this.level = 1; this.sub = false; this.lance = new Lance(this.root, U, carId, carId === 'ember' ? '#ffc23a' : '#58f0ff'); this.kit = new MechKit(this.root, U, carId, carId === 'ember' ? '#b3200c' : '#2336c8', K.st);
    const mat = (frag) => new THREE.ShaderMaterial({ ...BLEND, uniforms: { ...U, k: { value: 0 } }, vertexShader: 'varying vec3 vP;void main(){vP=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec3 vP;uniform float k;' + NOISE + K.st.ecol + 'void main(){' + frag + '}' });
    if (!K.smooth) {
    // 터지는 고리: 볼트는 뒤쪽에 선 각진 별, 엠버는 길바닥에 번지는 불길
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.3, 1, 72, 1), mat(`float r=(length(vP.xy)-.3)/.7,a=atan(vP.y,vP.x);${K.Fx.ring}v*=smoothstep(1.,.86,r)*smoothstep(0.,.12,r);gl_FragColor=vec4((ecol(uLv,vec3(vP.xy*3.,0.))*v+vec3(1.,.95,.9)*v*v*.25)*k,v*.4*min(1.,k));`)); this.ring.frustumCulled = false; this.ring.renderOrder = 4; this.ring.t = 9; this.ring.v = V(); scene.add(this.ring);
    // 차 바로 뒤의 분사
    this.jet = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.3, 1, 28, 10, true).rotateX(Math.PI / 2).translate(0, 0, -0.5), mat(`float z=-vP.z;${K.Fx.jet}gl_FragColor=vec4(ecol(uLv,vec3(vP.xy*1.5,vP.z*4.))*v*k,v*.3*k);`)); this.jet.position.set(0, 0.55, -2.1); this.jet.frustumCulled = false; this.jet.renderOrder = 4; this.root.add(this.jet);
    }
    this.light = new THREE.PointLight('#fff', 0, 26, 1.6); this.light.position.set(0, 1.6, -0.4); this.root.add(this.light);
    // 바닥 불빛: 볼트는 갈라진 번개 무늬, 엠버는 둥글게 일렁이는 빛
    this.pool = new THREE.Mesh(new THREE.PlaneGeometry(7, 10).rotateX(-Math.PI / 2), mat(carId === 'ember' || K.smooth ? 'vec2 q=vP.xz/vec2(3.3,4.8);float n=en(vec3(vP.xz*1.1,uT*1.6)),r=length(q)*1.12+(n-.5)*.5+.18*(en(vec3(vP.xz*2.6,uT*2.3))-.5),v=pow(smoothstep(1.,.1,r),1.6)*(.6+.6*n);gl_FragColor=vec4(ecol(uLv,vec3(vP.x,0.,vP.z))*v*k,v*.5*min(1.,k));'
      : 'vec2 q=vP.xz/vec2(3.3,4.8);float r=length(q),a=atan(q.y,q.x),tk=floor(uT*13.),s=0.;for(int i=0;i<7;i++){float fi=float(i),b=6.2832*eh(vec3(fi,tk,1.))-3.1416,w=(en(vec3(r*9.,fi*7.,tk))-.5)*.55,d=abs(mod(a-b-w+3.1416,6.2832)-3.1416)*r;s+=smoothstep(.035,.004,d)*step(.25,eh(vec3(fi,tk,5.)));}float g=pow(max(0.,1.-r),2.);gl_FragColor=vec4((ecol(uLv,vec3(vP.x,0.,vP.z))*(g*.6+s*pow(max(0.,1.-r),.8)*1.5))*k,(g*.15+s*.3*max(0.,1.-r))*min(1.,k));')); this.pool.position.y = 0.07; this.pool.renderOrder = 2; this.pool.frustumCulled = false; this.root.add(this.pool);
    this.S = { root: this.root, view: player.view, side: this.side, tint: (x) => this.tint(x) };
  }
  /** 지금 단계의 색 가운데 하나 */
  tint(x) { const P = this.pal[this.lv], n = P.length, q = ((x % n) + n) % n, i = Math.floor(q); return this.tc.copy(P[i]).lerp(P[(i + 1) % n], q - i); }
  /** 터뜨리는 순간 */
  fire(e) { this.ft = 0; this.flash = 0.15 + 0.2 * e; this.wave(0.6 + 0.8 * e); }
  /** 뛰는 순간 / 내려앉는 순간 (k 0~1) */
  jump(k = 0.6) { this.jp.burst(k, this.p.view, false); }
  land(k = 0.5) { this.jp.burst(k, this.p.view, true); }
  /** 퍼지는 고리 */
  wave(k) { if (this.K.smooth) return; const v = this.p.view, R = this.ring; R.t = 0; R.k0 = k; R.position.copy(v.pos); if (this.K.ring) R.position.addScaledVector(v.up, 0.7).addScaledVector(v.fwd, -1.2); else R.position.addScaledVector(v.up, 0.1); R.quaternion.copy(this.root.quaternion); if (!this.K.ring) R.rotateX(-Math.PI / 2); R.v.copy(v.vel).multiplyScalar(0.94); }
  /** e 모인 양 0~1, drift 모으는 세기 0~1, burn 쓰는 세기 0~1, left 쓰고 남은 비율 1→0. 밖에서 넣는 값: hold(0~1) 길게 미끄러질수록 세짐, sip(0~1) 전류선을 타는 세기, lift(0~1) 점프 추진을 누르는 중. 내보내는 값: got 이번 프레임에 차가 빨아들인 알갱이 수 */
  update(e, drift, force, dt, t, left = 1) {
    const burn = this.sub ? 0 : force; this.lance.update(this.sub && force > 0, dt); // 순간 가속은 플라즈마 대신 창(fxLance.js)만
    const U = this.U, S = this.S, v = this.p.view, warm = this.n++ < 2;
    this.e += (e - this.e) * ease(burn > 0 ? 12 : 9, dt); this.burn += (burn - this.burn) * ease(burn > 0 ? 11 : 6, dt); this.flash = Math.max(0, this.flash - dt * 3.2); this.hs = (this.hs || 0) + (Math.min(1, this.hold || 0) * (drift > 0.02 ? 1 : 0) - (this.hs || 0)) * ease(5, dt);
    const E = this.e, lv = this.lv = Math.ceil((this.level + 1) / 2); this.lvs += (0.5 + 0.5 * this.level - this.lvs) * ease(6, dt); // 색과 결의 진하기는 차 레벨, 차에 물드는 넓이는 모은 양
    this.full += ((e >= 0.97 && burn <= 0 ? 1 : 0) - this.full) * ease(7, dt); const pw = (0.12 + 0.1 * this.level) * (1 + 0.35 * this.hs), beat = this.K.smooth ? 0.92 + 0.08 * Math.sin(t * 6) : this.id === 'ember' ? 0.85 + 0.15 * Math.sin(t * 9) * Math.sin(t * 5.3) : 0.8 + 0.2 * (Math.sin(Math.floor(t * 17) * 12.9) > 0 ? 1 : 0);
    if (dt > 0) this.side.crossVectors(v.up, v.fwd).normalize();
    this.flow = (this.flow || 0) + dt * (burn > 0 ? -3.2 : 1); U.uLv.value = this.lvs; U.uE.value = E; U.uBurn.value = this.burn; U.uLeft.value = burn > 0 ? left : 0; U.uFull.value = this.full; U.uHold.value = this.hs; U.uFlash.value = this.flash; U.uFlow.value = this.flow % 1000; U.uT.value = t % 1000;
    U.uRun.value = (U.uRun.value + dt * (burn > 0 ? 3 : [0.7, 1, 1.5, 2.1][lv])) % 1000; U.uFire.value = this.ft = (this.ft ?? 9) + dt; // 흐르는 빠르기는 단계마다, 터뜨린 뒤 지난 시간
    U.uLen.value = 0.38 + 0.62 * Math.min(1, v.vel.length() / 25); // 차고에서는 뒤로 날아가는 길이를 짧게
    this.root.updateMatrixWorld(); U.uCarInv.value.copy(this.root.matrixWorld).invert();
    if (dt > 0) { // 쓸 때 뒤로 날아가는 것들이 달려온 길을 따라 휘게: 차 기준으로 본 진행 방향(x)과 길의 굽이(y)
      const sp = v.vel.length(), p = U.uPath.value, d = this.tmp; if (sp > 3) { d.copy(v.vel).divideScalar(sp); const k = this.dir ? (d.dot(this.side) - this.dir.dot(this.side)) / (sp * dt) : 0; (this.dir ||= V()).copy(d); d.transformDirection(U.uCarInv.value); p.x += (Math.max(-1, Math.min(1, d.x / Math.max(0.3, d.z))) - p.x) * ease(18, dt); p.y += (Math.max(-0.035, Math.min(0.035, k)) - p.y) * ease(9, dt); } else p.multiplyScalar(1 - ease(6, dt));
    }
    Object.assign(S, { E, lv, drift: burn > 0 ? 0 : drift, dir: drift, burn, b: this.burn, hold: this.hs, full: this.full, t, warm }); this.fx.update(S, dt); this.out?.update(S); this.draw.update(S, dt, 0); this.got = this.draw.got; this.pulse.update(dt); this.jp.update(S, dt, Math.min(1, this.lift || 0));
    this.col.copy(this.tint(t * 0.6)); this.light.color.copy(this.K.smooth ? this.tc.copy(this.pal[Math.min(2, this.lv)][1]) : this.col); this.p.model.fire?.(this.tint(0.3)); const on = (E > 0.03 || this.level > 1) && burn <= 0; this.kit.update(this.level, dt, force);
    this.lk = (this.lk || 0) + ((on ? pw : 0) - (this.lk || 0)) * (this.K.smooth ? ease(9, dt) : 1); this.light.position.z = -0.4 - 3 * Math.min(1, this.burn * 1.3); this.light.intensity = this.lk * (this.K.smooth ? 8 : 16) * beat + (this.K.smooth ? this.burn * 4 + this.flash * 12 : this.burn * 6 + this.flash * 50);
    this.pool.material.uniforms.k.value = this.lk * 0.85 * beat + this.burn * 0.3 + this.flash * 0.5; this.pool.visible = warm || this.pool.material.uniforms.k.value > 0.01;
    if (this.K.smooth) return; this.jet.visible = warm || this.burn > 0.03; this.jet.material.uniforms.k.value = this.burn * 0.8; this.jet.scale.set(1.1, 0.6, 2.6 + 3.2 * this.burn);
    const R = this.ring, T = this.K.ring ? 0.4 : 0.6; R.t += dt; R.visible = warm || R.t < T; if (R.t < T) { const q = R.t / T; R.position.addScaledVector(R.v, dt); R.scale.setScalar(1.2 + (this.K.ring ? 4.2 : 4.6) * (1 - (1 - q) ** 2)); R.material.uniforms.k.value = R.k0 * (1 - q) ** 1.4; } else R.material.uniforms.k.value = 0;
  }
}
export { EnergyLite } from './fxLite.js';
