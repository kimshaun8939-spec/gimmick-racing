// 상대 차: 내 차와 똑같은 규칙(mode.step)으로 달리고, 숨은 도움은 없음
import * as THREE from 'three';
import { Body, clamp, ease, lerp, spot } from './core.js';
import { CARS } from './cars.js';
import { flame } from './energyMode.js';
import * as FX from './energy.js';
import { beside } from './fork.js';

const mute = Object.fromEntries(['tone', 'good', 'bad', 'tick', 'burst', 'leap', 'charge', 'sip'].map((k) => [k, () => {}]));
const NAMES = ['제트', '노바', '카이'];
const PAINT = [['#e8edf2', '#7fd8ff'], ['#f2b632', '#ffc24a'], ['#2f8f6b', '#7dffb0']];
const prog = (g) => g.track.map?.(g.st.s) ?? g.st.s;
const high = (g) => g.air ? (g.air.p ? g.air.p.y - g.track.height(g.st.s) : g.st.h) : g.st.h;

/** 상대 차 가벼운 불빛 (EnergyLite가 없을 때) */
class Glow {
  constructor(scene, player, id, color) {
    this.u = { e: { value: 0 }, b: { value: 0 }, t: { value: 0 }, c: { value: new THREE.Color(color) } };
    const g = new THREE.ConeGeometry(0.34, 1, 12, 6, true).rotateX(-Math.PI / 2).translate(0, 0, -0.5);
    this.m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: this.u, vertexShader: 'varying float z;void main(){z=-position.z;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying float z;uniform vec3 c;void main(){gl_FragColor=vec4(mix(vec3(1.),c,smoothstep(0.,.3,z))*pow(1.-z,1.5),1.);}' }));
    this.m.position.set(0, 0.6, -2.2); player.model.root.add(this.m);
  }
  update(e, d, b) { this.m.visible = b > 0; this.m.scale.set(1 + b, 1 + b, 2 + 5 * b); }
  fire() {} jump() {} land() {}
}

/** 결승선을 지난 차: 들어온 순서대로 자리를 나눠 비스듬히 섬 */
export function park(g, i, dt) { const s = g.st, left = g.home.length - 7 - i * 5.2 - s.s, x = [0, -5, 5, -1][i % 4]; s.v = Math.min(s.v, Math.max(0, left * 2.2)); s.s += s.v * dt; s.x = lerp(s.x, x, ease(2.2, dt)); s.h = lerp(s.h, 0, ease(6, dt)); s.th *= 0.94; s.steer = 0; s.nose = lerp(s.nose, [0.5, -0.4, 0.4, 0.3][i % 4], ease(2, dt)); }
export class Rivals {
  constructor(G, n) {
    this.G = G; this.list = []; 
    const routes = (G.net?.roads || []).filter((r) => r.route).map((r) => r.route.id), rand = Math.random;
    for (let i = 0; i < n; i++) {
      const car = CARS[(CARS.indexOf(G.car) + 1 + i) % CARS.length], [paint, color] = PAINT[i], body = new Body(G.scene, G.home, car.create({ lite: true, paint }));
      const R = {
        name: NAMES[i], mode: G.mode, car: { ...car, color }, home: G.home, track: G.home, net: G.net, scene: G.scene, sound: mute, player: body, st: { s: 24 + i * 11, x: [-5, 4.5, 0][i], th: 0, h: 0, v: 57, pace: G.st.pace, vx: 0, nose: 0, roll: 0, steer: 0 },
        t: 0, e: 0.15 + 0.1 * i, dir: 0, sub: 0, tap: 0, rise: 0, burn: null, load: 0, air: null, jet: 0, hold: 0, ramp: null, took: [], dist: 0, boost: 0, combo: 0, wins: 0, hits: 0, top: 0, lane: 0, dodge: 0, lv: 1, up: 0, late: [0.55, 0.3, 0.2][i], skill: [0.62, 0.78, 0.9][i],
        plan: routes.filter(() => rand() < 0.45), say() {}, spark() {}, sparkAt() {}, cue() {}, info() {}, gain(a) { this.st.v += a; }, hit(k) { this.hits++; this.st.v *= 1 - k * (1 - (+this.mode.guard?.(this, k) || 0)); },
      };
      R.fx = new (FX.EnergyLite || Glow)(G.scene, body, car.id, color, paint); this.list.push(R);
    }
    this.all = [G, ...this.list];
    this.rank = document.createElement('span'); this.rank.id = 'rank'; document.querySelector('.tl').append(this.rank); this.dots = this.list.map((R) => { const d = document.createElement('b'); d.style.background = R.car.color; document.querySelector('.bar').append(d); return d; });
  }
  step(dt, cruise) {
    this.cruise = cruise;
    for (const R of this.list) {
      if (R.end) { park(R, R.slot, dt); R.burn = null; continue; }
      R.t += dt; const a = this.think(R, dt), act = !!a.act, v0 = R.st.v, c = { steer: clamp(a.steer || 0, -1, 1), act, actP: act && !R.pa, fire: !!a.fire, fireP: !!a.fire && !R.pf, sub: !!a.sub, subP: !!a.sub && !R.ps, upP: !!a.up, jump: !!a.jump, jumpP: !!a.jump && !R.pj }; R.pa = act; R.pf = !!a.fire; R.ps = !!a.sub; R.pj = !!a.jump;
      R.st.steer = c.steer; R.mode.step(R, dt, c); cruise(R, v0, dt); if (R.track === R.home && R.st.s > R.home.length - 60) { R.end = R.t; R.slot = this.all.filter((g) => g.slot != null).length; }
    }
    this.bump(dt);
  }
  /** 겹친 차는 옆으로 밀어 내고, 뒤에서 박은 차만 앞차 속도로. 방향은 건드리지 않음 */
  bump(dt) {
    const L = this.all; for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) {
      const a = L[i], b = L[j]; const q = a.track === b.track ? b.st : a.track.links && beside(a, b); if (!q || Math.abs(high(a) - high(b)) > 1.2) continue; const ds = q.s - a.st.s, dx = q.x - a.st.x; if (Math.abs(ds) > 4.5 || Math.abs(dx) > 2.05) continue;
      const over = 2.05 - Math.abs(dx), k = (Math.sign(dx) || 1) * Math.min(over * 0.5, 5 * dt), W = a.track.W - 1.2, Wb = b.track.W - 1.2; a.st.x = clamp(a.st.x - k, -W, W); b.st.x = clamp(b.st.x + k, -Wb, Wb);
      if (Math.abs(dx) < 1.3 && Math.abs(ds) > 3) { const [back, front] = ds > 0 ? [a, b] : [b, a], d = back.st.v - front.st.v; if (d > 0) { back.st.v -= d * 0.6; front.st.v += d * 0.3; if (d > 3 && (a.main || b.main)) { this.G.sound.tone(130, 60, 0.14, 0.14, 'triangle'); this.G.sparkAt(this.G.player.view.pos, '#ffd6a0', 8); } } }
    }
  }
  think(R, dt) {
    const s = R.st, same = this.all.filter((g) => g !== R && g.track === R.track), ahead = same.filter((g) => g.st.s > s.s && g.st.s - s.s < 26 && Math.abs(g.st.x - s.x) < 2.6)[0];
    const own = Math.sin(R.t * 0.35 + R.skill * 40) * 3, W = R.track.W - 2.2; R.lane = lerp(R.lane, ahead ? clamp(ahead.st.x + (s.x >= ahead.st.x ? 3.6 : -3.6), -W, W) : own, Math.min(1, dt * 3));
    return R.mode.auto(R);
  }
  place() { const G = this.G, me = prog(G); return 1 + this.list.filter((R) => R.end || prog(R) > me).length; }
  draw(dt) {
    const G = this.G; if (G.state === 'done') this.step(dt * G.st.pace, this.cruise || (() => {}));
    for (const R of this.list) {
      const b = R.player, v = b.view; b.track = R.track; b.pose(R.st, dt, G.t, R.boost); b.first = false; const d = v.pos.distanceTo(G.player.view.pos), near = d < 420 && v.pos.distanceTo(G.cam.position) > 6.5; /* 카메라 바로 앞을 막는 차는 안 그림 */ b.model.root.visible = near; if (!near) b.blob.visible = false;
      const [e, burn, left] = flame(R); R.fx.level = v.level = R.lv; R.fx.sub = !!R.burn?.sub; if (near) R.fx.update(burn ? e : e * 0.3, 0, burn, dt, G.t, left);
    }
    const t = `${G.state === 'done' ? G.place : this.place()} / ${this.all.length}`; if (this.rank.textContent !== t) this.rank.textContent = t;
    this.list.forEach((R, i) => { this.dots[i].style.left = clamp(prog(R) / (G.home.length - 60) * 100, 0, 100) + '%'; });
    if (G.state === 'done') this.board();
  }
  /** 결과 순위표: 아직 달리는 차는 들어오는 대로 시간이 적힘 */
  board() {
    const box = document.querySelector('#board'); if (!box) return; const G = this.G, all = this.all.slice().sort((a, b) => (a.end ?? 1e6 - prog(a)) - (b.end ?? 1e6 - prog(b))), best = all[0].end;
    const html = all.map((g, i) => `<li${g.main ? ' class="me"' : ''} style="--c:${g.car.color}"><b>${i + 1}</b><span>${g.main ? '나' : g.name}<small>${g.car.name}</small></span><em>${g.end == null ? '달리는 중' : i ? '+' + ((g.end - best) / G.st.pace).toFixed(2) : (g.end / G.st.pace).toFixed(2) + '초'}</em></li>`).join(''); if (html !== this.html || !box.firstChild) box.innerHTML = this.html = html;
  }
  dispose() { this.rank.remove(); for (const d of this.dots) d.remove(); }
}
