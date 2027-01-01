// 오로라 댐의 하늘길: 도약대에서 날개를 펴면 굽은 길을 가로질러 날 수 있음. 빛 고리를 지나면 에너지가 다시 차서 더 오래 낢
import * as THREE from 'three';
import { clamp, airPoint, spot } from './core.js';

/** 날 수 있는 범위: 높이 오를수록 옆으로 넓게, 내려오면 저절로 길 위로 모임 */
export function limits(t) {
  const T = t.tags, W = t.W - 1.6, fin = t.length - 60;
  const ramp = (s, a, b, d) => clamp(Math.max(a - s, s - b) / d, 0, 1); // 구간 안 0 → 밖 1
  return {
    top(s) { return Math.min(44, T.spiral && s > T.spiral.s0 - 40 && s < T.spiral.s1 ? 32 : 44, s < T.hall.s1 ? 8 + Math.max(0, T.hall.s0 - 10 - s) * 0.22 : 44, 4 + Math.max(0, fin - s) * 0.2); },
    side(s, h) { return W + clamp((h - 7.5) * 1.3, 0, 27) * ramp(s, T.hall.s0 - 20, T.hall.s1 + 10, 90) * ramp(s, T.bridge.s0, 1e9, 90); },
  };
}
/** 고리 자리 [s, x, h]: 굽이 안쪽을 질러가는 선 */
export function ringSpots(t) {
  const T = t.tags, [a, b, c] = t.gaps, out = [[a.s0 + 125, 0, 12]], mid = (q) => (q.s0 + q.s1) / 2;
  const river = t.turns.filter((q) => q.s0 >= T.river.s0 - 2 && q.s1 <= T.river.s1); river.slice(0, 2).forEach((q) => out.push([mid(q), q.sign * 24, 20]));
  out.push([b.s0 + 125, 0, 13]); const sg = Math.sign(t.curv(mid(T.spiral))); for (let s = T.spiral.s0 + 50, i = 0; i < 4; i++, s += 125) out.push([s, sg * [9, 18, 24, 22][i], [16, 18, 18, 16][i]]);
  out.push([c.s0 + 120, 0, 13]); for (const q of t.turns.filter((q) => q.s0 > c.s1)) out.push([mid(q), q.sign * 22, 19]);
  return out;
}
const PAL = 'vec3 pal(float x){x=fract(x)*4.;vec3 a=vec3(.06,.4,1.),b=vec3(.05,.95,.95),c=vec3(.55,.18,1.),d=vec3(1.,.2,.6);return x<1.?mix(a,b,x):x<2.?mix(b,c,x-1.):x<3.?mix(c,d,x-2.):mix(d,a,x-3.);}';
export class Rings {
  constructor(scene, track) {
    const o = spot(), M = new THREE.Matrix4(); this.R = 8; this.time = { value: 0 };
    const tor = new THREE.TorusGeometry(this.R, 0.2, 8, 72), disc = new THREE.RingGeometry(this.R * 0.62, this.R, 72, 1);
    this.list = ringSpots(track).map(([s, x, h], i) => {
      const u = { uT: this.time, k: { value: 1 }, p: { value: 0 } }, g = new THREE.Group(); airPoint(track, s, x, h, o); g.position.copy(o.pos); g.quaternion.setFromRotationMatrix(M.lookAt(new THREE.Vector3(), o.fwd, o.up));
      const mat = (frag) => new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, vertexShader: 'varying vec3 P;void main(){P=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec3 P;uniform float uT,k,p;' + PAL + 'void main(){float a=atan(P.y,P.x)/6.2832;' + frag + '}' });
      g.add(new THREE.Mesh(tor, mat('float s=.65+.35*sin(a*25.13-uT*5.);gl_FragColor=vec4(pal(a+uT*.25)*(1.1+.9*s+p*2.)*k,1.);')), new THREE.Mesh(disc, mat('float r=length(P.xy)/8.;gl_FragColor=vec4(pal(a+uT*.25)*pow((r-.62)/.38,2.6)*(.3+p)*k,1.);')));
      scene.add(g); return { s, x, h, g, u, t: -1 };
    });
  }
  /** 차가 지난 고리를 돌려줌 */
  cross(s0, s) { return this.list.find((r) => s0 < r.s && s.s >= r.s && Math.hypot(s.x - r.x, s.h + 0.6 - r.h) < this.R + 2.5); }
  next(s) { return this.list.find((r) => r.s > s + 6); }
  update(dt, s) { this.time.value = (this.time.value + dt) % 1000; for (const r of this.list) { if (r.t >= 0) { r.t += dt; const q = Math.min(1, r.t / 0.55); r.u.p.value = 1 - q; r.u.k.value = 1 - q; r.g.scale.setScalar(1 + q * 0.7); } r.g.visible = r.t < 0.55 && r.s > s - 30 && r.s < s + 900; } }
}
