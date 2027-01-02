// 차고: 메뉴 뒤에서 고른 차가 천천히 돌며 레벨 1에서 5까지 바뀌는 모습을 미리 보여 줌
import * as THREE from 'three';
import { lerp, ease, canvasTex, rng } from './core.js';
import { carOf } from './cars.js';
import { Energy } from './energy.js';

const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
/** 모으기 → 레벨 오름을 다섯 번까지 → 터뜨리기 한 번 → 처음으로 */
const STEP = 2.6, LAST = STEP * 4, TL = { fire: LAST + 1.6, burn: LAST + 2.2, end: LAST + 4 };

function hall(scene, tint) {
  const wall = new THREE.Mesh(new THREE.CylinderGeometry(26, 26, 15, 48, 1, true), new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: { c: { value: tint } },
    vertexShader: 'varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec3 p;uniform vec3 c;void main(){float a=atan(p.x,p.z)/6.2831853*26.,y=(p.y+7.5)/15.,f=abs(fract(a)-.5);float rib=smoothstep(.5,.44,f),seam=smoothstep(.012,.0,abs(f-.47));
      vec3 col=mix(vec3(.011,.013,.019),vec3(.034,.039,.053),smoothstep(0.,.55,y))*(.62+.38*rib);col*=1.-seam*.6;
      float panel=step(.1,fract(a*.5+.25))*smoothstep(.006,.0,abs(y-.34));col+=c*panel*.35;col+=c*.035*exp(-pow((y-.3)*5.,2.));gl_FragColor=vec4(col,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}` }));
  wall.position.y = 7.5; scene.add(wall);
  const tex = canvasTex(1024, 1024, (g, w) => { g.fillStyle = '#23262d'; g.fillRect(0, 0, w, w); const r = rng(4); for (let i = 0; i < 26000; i++) { g.fillStyle = r() < 0.5 ? '#ffffff08' : '#00000016'; g.fillRect(r() * w, r() * w, 1 + r() * 2, 1 + r() * 2); } g.strokeStyle = '#0d0f13'; g.lineWidth = 3; for (let i = 0; i <= 8; i++) { const q = i * w / 8; g.beginPath(); g.moveTo(q, 0); g.lineTo(q, w); g.moveTo(0, q); g.lineTo(w, q); g.stroke(); } });
  const floor = new THREE.Mesh(new THREE.CircleGeometry(26, 64).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.62, metalness: 0.2, envMapIntensity: 0.6 })); scene.add(floor);
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(3.7, 3.78, 0.09, 80), new THREE.MeshStandardMaterial({ color: '#1a1d24', roughness: 0.3, metalness: 0.7 })); disc.position.y = 0.045; scene.add(disc);
  const rim = new THREE.Mesh(new THREE.RingGeometry(3.79, 3.85, 96).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: tint })); rim.material.color = tint; rim.position.y = 0.02; scene.add(rim);
  const strip = new THREE.MeshBasicMaterial({ color: '#f4f7ff' }); for (const x of [-4.6, 4.6]) { const m = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.06, 13), strip); m.position.set(x, 9.6, 0); scene.add(m); }
  const sh = shade(3.3, 6); sh.position.y = 0.1; scene.add(sh); return sh;
}
const shade = (w, d) => new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, map: canvasTex(64, 128, (g) => { g.scale(1, 2); const r = g.createRadialGradient(32, 32, 8, 32, 32, 31); r.addColorStop(0, 'rgba(0,0,0,.85)'); r.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); }) }));
/** 회색 스튜디오: 가운데만 밝은 바닥이 배경색으로 스며듦 (새 게임의 홈과 차고) */
function studio(scene) {
  const f = new THREE.Mesh(new THREE.CircleGeometry(17, 64).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, toneMapped: false, map: canvasTex(512, 512, (g) => { const r = g.createRadialGradient(256, 256, 0, 256, 256, 256); r.addColorStop(0, 'rgba(112,118,127,1)'); r.addColorStop(0.3, 'rgba(84,89,97,.95)'); r.addColorStop(0.65, 'rgba(52,56,62,.6)'); r.addColorStop(1, 'rgba(32,35,39,0)'); g.fillStyle = r; g.fillRect(0, 0, 512, 512); }) })); scene.add(f);
  const s = shade(3.5, 6.3); s.position.y = 0.02; scene.add(s); return s;
}
/** 차에 비칠 긴 조명판 */
function lights(renderer) {
  const s = new THREE.Scene(), box = (w, h, d, x, y, z, v) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ color: new THREE.Color(v, v, v * 1.06) })); m.position.set(x, y, z); s.add(m); };
  s.add(new THREE.Mesh(new THREE.SphereGeometry(30, 16, 12), new THREE.MeshBasicMaterial({ color: '#0b0d12', side: THREE.BackSide }))); for (const x of [-5, 0, 5]) box(1.3, 0.1, 16, x, 8, 0, 9); box(0.2, 2.6, 12, -13, 3, 0, 3); box(0.2, 2.6, 12, 13, 3, 0, 2.2); box(9, 1.2, 0.2, 0, 2.4, 14, 2.4);
  const g = new THREE.PMREMGenerator(renderer), t = g.fromScene(s, 0.015).texture; g.dispose(); s.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); }); return t;
}

export class Garage {
  constructor(renderer, id, fx, plain = false) {
    this.plain = plain;
    this.r = renderer; this.cam = new THREE.PerspectiveCamera(31, 1, 0.1, 80); this.env = lights(renderer); this.yaw = 2.5; this.spin = 0.16; this.load(id, fx);
  }
  load(id, fx) {
    this.free(); const car = carOf(id), s = this.scene = new THREE.Scene(); this.id = car.id; s.background = new THREE.Color(this.plain ? '#202327' : '#07090d'); s.environment = this.env;
    this.shadow = this.plain ? studio(s) : hall(s, new THREE.Color(car.color)); if (this.plain) this.yaw = -0.85; s.add(new THREE.HemisphereLight('#aab6d0', '#15171c', 0.5)); const k = new THREE.DirectionalLight('#ffffff', 1.5); k.position.set(3, 8, 5); s.add(k);
    const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), model = car.create(); s.add(model.root);
    this.view = { pos: V(0, this.plain ? 0 : 0.09, 0), up: V(0, 1, 0), fwd: V(0, 0, 1), vel: V(), forwardSpeed: 0, grounded: true, flying: false, mode: 'normal', steerVisual: 0, latG: 0, lonG: 0, thr: 0, brk: 0, load: 0, yawRate: 0, surface: 'road', drs: 0, boostTime: 0, cfg: { feel: {} }, rush: { active: false, k: 0 }, renderSnap: true };
    this.fx = new Energy(s, { model, view: this.view }, car.id, fx); this.model = model; this.t = still ? LAST + 1 : 0.6; this.lv = 1; this.time = 0; this.fired = false;
  }
  /** 차를 보여 줄 화면 칸 [x, y, 폭, 높이] */
  frame(dt, [x, y, w, h], drag) {
    const v = this.view, W = innerWidth, H = innerHeight; this.time += dt; if (!still) this.t = (this.t + dt) % TL.end;
    if (drag) this.yaw += drag * 0.008; else if (this.plain) { if (!still) this.yaw += this.spin * 0.6 * dt; } else if (!still) this.yaw += this.spin * dt;
    const t = this.t, burn = t > TL.fire && t < TL.burn, left = burn ? 1 - (t - TL.fire) / (TL.burn - TL.fire) : 0, grow = t < LAST, e = grow ? (t % STEP) / STEP : burn ? left : 0, lv = Math.min(5, 1 + Math.floor(t / STEP));
    if (lv > this.lv && !still) {  } this.lv = this.fx.level = v.level = lv;
    if (t < 0.3) this.fired = false; if (burn && !this.fired) { this.fired = true; this.fx.fire(1); }
    v.fwd.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)); v.mode = burn ? 'accel' : 'normal'; v.steerVisual = lerp(v.steerVisual, 0.35, ease(3, dt)); this.model.sync(v, dt, this.time); this.shadow.rotation.y = this.yaw;
    this.fx.hold = grow ? e : 0; this.fx.update(e, grow ? 0.7 : 0, burn ? 0.4 + 0.6 * Math.min(1, 0.35 + left) : 0, dt, this.time, left);
    const c = this.cam, D = 11.6; c.fov = 31; c.aspect = W / H; c.position.set(0, 2.35, D); c.lookAt(0, 0.62, 0); // 차(약 6.4 m)가 화면 칸에 꽉 차게
    c.setViewOffset(W, H, W / 2 - (x + w / 2), H / 2 - (y + h * 0.54), W, H); c.zoom = Math.min(w / 6.4, h / 3.1) * 2 * D * Math.tan(c.fov * Math.PI / 360) / H; c.updateProjectionMatrix(); this.r.render(this.scene, c);
  }
  free() { if (!this.scene) return; this.model.dispose?.(); this.scene.traverse((o) => { o.geometry?.dispose(); for (const m of [].concat(o.material || [])) { m.map?.dispose(); m.dispose(); } o.dispose?.(); }); this.scene = null; }
  dispose() { this.free(); this.env.dispose(); }
}
