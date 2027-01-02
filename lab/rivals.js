// 상대 차와 에너지의 순환. 상대도 내 차와 똑같은 규칙(mode.step)으로 달리고, 숨은 도움은 없음
//  흘린 에너지: 에너지를 쓰며 지나간 자리에 남음 → 다른 차가 따라가면 흡수
//  충격파: 에너지를 써서 앞으로 쏨 → 맞으면 느려지고 에너지를 길에 쏟음. 떠 있으면 피하고, 에너지가 반 넘게 있으면 막음
import * as THREE from 'three';
import { Body, clamp, ease, lerp, spot } from './core.js';
import { CARS } from './cars.js';
import * as FX from './energy.js';
import { FLOW, GLOW } from './gimmicks.js';

const LEN = 5, NODES = 260, LIFE = 5, WAVE = 0.25, REACH = 190;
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
    this.G = G; this.list = []; this.nodes = Array.from({ length: NODES }, () => ({ life: 0 })); this.next = 0; this.waves = []; this.o = spot(); this.M = new THREE.Matrix4(); this.used = 0;
    const routes = (G.net?.roads || []).filter((r) => r.route).map((r) => r.route.id), rand = Math.random;
    for (let i = 0; i < n; i++) {
      const car = CARS[(CARS.indexOf(G.car) + 1 + i) % CARS.length], [paint, color] = PAINT[i], body = new Body(G.scene, G.home, car.create({ lite: true, paint }));
      const R = {
        name: NAMES[i], mode: G.mode, car: { ...car, color }, home: G.home, track: G.home, net: G.net, scene: G.scene, gim: G.gim, sound: mute, player: body, st: { s: 24 + i * 11, x: [-5, 4.5, 0][i], th: 0, h: 0, v: 57, pace: G.st.pace, vx: 0, nose: 0, roll: 0, steer: 0 },
        t: 0, e: 0.15 + 0.1 * i, dir: 0, burn: null, load: 0, air: null, jet: 0, hold: 0, ramp: null, took: [], dist: 0, boost: 0, combo: 0, wins: 0, hits: 0, top: 0, lane: 0, dodge: 0, drink: 0, waveT: 8 + i * 4, skill: [0.62, 0.78, 0.9][i],
        plan: routes.filter(() => rand() < 0.45), say() {}, spark() {}, sparkAt() {}, cue() {}, info() {}, gain(a) { this.st.v += a; }, hit(k) { this.hits++; this.st.v *= 1 - k * (1 - (+this.mode.guard?.(this, k) || 0)); },
      };
      const seed = rand() * 99; R.skip = (id) => Math.abs(Math.sin(id * 12.9 + seed)) > R.skill; // 잘하는 상대일수록 전류선과 문을 더 챙김
      R.fx = new (FX.EnergyLite || Glow)(G.scene, body, car.id, color); this.list.push(R);
    }
    this.all = [G, ...this.list]; this.paint(G.scene);
    this.rank = document.createElement('span'); this.rank.id = 'rank'; document.querySelector('.tl').append(this.rank); this.dots = this.list.map((R) => { const d = document.createElement('b'); d.style.background = R.car.color; document.querySelector('.bar').append(d); return d; });
  }
  paint(scene) {
    const q = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), C = (n, k) => new THREE.InstancedBufferAttribute(new Float32Array(n * k), k).setUsage(THREE.DynamicDrawUsage); q.setAttribute('ic', this.nc = C(NODES, 3)); q.setAttribute('il', this.nl = C(NODES, 2)); this.time = { value: 0 };
    const mat = (vs, fs) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, ...GLOW, polygonOffset: true, polygonOffsetFactor: -5, uniforms: { t: this.time }, vertexShader: `attribute vec3 ic;attribute vec2 il;varying vec3 c;varying vec2 l,u;varying vec3 p;void main(){c=ic;l=il;u=uv;p=position;${vs}}`, fragmentShader: `varying vec3 c;varying vec2 l,u;varying vec3 p;uniform float t;${fs}` });
    const AT = 'gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);';
    this.floor = new THREE.InstancedMesh(q, mat(AT, `${FLOW}void main(){float x=u.x*2.-1.,y=l.y*${LEN}.+u.y*${LEN}.;vec2 q=flow(x,y,t*.55);gl_FragColor=vec4(c*q.x*1.1+mix(c,vec3(1.),.25)*q.y,min(.7,q.x*.8))*l.x;}`), NODES);
    // 충격파: 말려 오르는 물마루(uv.y 0~1) + 뒤에 끌리는 바닥 물결(uv.y 1~2)
    const P = [], U = [], I = [], X = 28, grid = (Y, at) => { const b = P.length / 3; for (let j = 0; j <= Y; j++) for (let i = 0; i <= X; i++) { const a = (i / X - 0.5) * 2; P.push(...at(a, j / Y)); if (i < X && j < Y) { const k = b + j * (X + 1) + i; I.push(k, k + 1, k + X + 1, k + X + 1, k + 1, k + X + 2); } } };
    grid(8, (a, v) => { U.push((a + 1) / 2, v); const h = 2.9 * (1 - a * a * a * a * 0.6), q = v * 2.5; return [a * 4.6, h * Math.sin(Math.min(q, 1.57 + (q - 1.57) * 0.6)), -a * a * 4 - 1.3 + 1.5 * (1 - Math.cos(q)) * 0.8]; });
    grid(5, (a, v) => { U.push((a + 1) / 2, 1.001 + v * 0.998); return [a * 4.6 * (1 - v * 0.25), 0.07, -a * a * 4 - 1.3 - v * 17]; });
    const w = new THREE.BufferGeometry(); w.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); w.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); w.setIndex(I); w.setAttribute('ic', this.wc = C(8, 3)); w.setAttribute('il', this.wl = C(8, 2));
    this.crest = new THREE.InstancedMesh(w, mat(AT, `${FLOW}void main(){float x=u.x*2.-1.,side=smoothstep(1.,.72,abs(x));
      if(u.y>1.){float v=u.y-1.;vec2 q=flow(x*.8,p.z*1.2,t*.4);gl_FragColor=vec4(c*(q.x*1.5+.12)+mix(c,vec3(1.),.5)*q.y,min(.6,q.x))*side*pow(1.-v,1.6)*l.x;return;}
      float lift=u.y,y=lift,w=n2(vec2(x*3.,y*1.5-t*3.)),a=n2(vec2(x*9.+w*3.,y*2.2-t*5.)),b=n2(vec2(x*19.-w*4.,y*3.5-t*8.)),r1=pow(1.-abs(2.*a-1.),4.),r2=pow(1.-abs(2.*b-1.),6.);
      float foot=exp(-lift*7.),body=.34+.4*w+r1*.75+r2*.35;float tip=.38+.62*pow(n2(vec2(x*5.5+3.,t*2.6)),1.2)*(1.-.45*x*x)+.12*a;y=y/max(tip,.2);float cut=smoothstep(1.02,.72,y);
      gl_FragColor=vec4(c*(body*(1.15-.35*y/1.)+foot*.8)+mix(c,vec3(1.),.65)*(r1*r2*1.1+foot*.35),min(.85,body*.8))*side*cut*l.x;}`), 8);
    for (const m of [this.floor, this.crest]) { m.frustumCulled = false; m.count = 0; m.renderOrder = 3; scene.add(m); }
  }
  /** 길에 에너지를 흘림 */
  drop(g, s, x, e, own, a = 1) { const n = this.nodes[this.next = (this.next + 1) % NODES]; if (s < 1 || s > g.track.length - 1) return; for (const o of this.nodes) if (o !== n && o.life > 0 && o.track === g.track && Math.abs(o.s - s) < LEN * 0.8 && Math.abs(o.x - x) < 2) o.gone = 1; Object.assign(n, { life: LIFE, track: g.track, s, x: clamp(x, -g.track.W + 1, g.track.W - 1), e, own, a, col: new THREE.Color(g.car.color), gone: 0 }); g.track.place(n.s, n.x, 0.09, this.o); const at = this.o.pos.clone(), last = own && g.tail, f = this.o.fwd.clone().multiplyScalar(LEN); // 앞 조각 끝에 이어 붙임
    if (last && last.track === g.track && at.distanceTo(last.at) < LEN * 2) f.subVectors(at, last.at); if (own) g.tail = { track: g.track, at };
    n.m = new THREE.Matrix4().makeBasis(this.o.right.clone().multiplyScalar(2.6), this.o.up.clone(), f).setPosition(at.clone().addScaledVector(f, -0.5)); }
  /** 충격파 쏘기 */
  wave(g) {
    if (g.mode.slam) return false; if (g.e < WAVE) { g.say('충격파에는 에너지가 조금 더 필요해요', ''); return false; } if (high(g) > 1.5 || this.waves.length > 7) return false;
    g.e -= WAVE; this.waves.push({ track: g.track, s: g.st.s + 4, x: g.st.x, v: g.st.v + 78, d: 0, own: g, col: new THREE.Color(g.car.color), hit: new Set([g]) }); if (g.main) { this.used++; g.sound.tone(520, 90, 0.35, 0.16, 'sawtooth'); g.sound.tone(120, 48, 0.3, 0.2); } return true;
  }
  struck(g, w) {
    w.hit.add(g); const me = this.G; if (w.own.main) { me.wins++; me.sound.good(2); me.say('명중!', 'good'); }
    if (g.e >= 0.5) { g.e -= 0.25; g.fx.flash = 0.5; if (g.main) { g.say('에너지가 충격파를 막았어요', ''); g.sound.tone(900, 180, 0.3, 0.12, 'triangle'); } return; }
    this.G.sparkAt(g.player.view.pos, w.own.car.color, 26); const lost = Math.min(g.e, 0.25) + 0.08; g.e = Math.max(0, g.e - 0.25); g.st.v *= 0.8; g.burn = null; g.boost = 0; if (g.main) { g.say('충격파! 에너지를 쏟았어요', 'bad'); g.sound.bad(); }
    for (let i = 0; i < 9; i++) this.drop(g, g.st.s + 6 + i * LEN, g.st.x + Math.sin(i * 1.3) * 2.2, lost / 9, null, Math.sin((i + 1) * 0.314));
  }
  step(dt, cruise) {
    this.cruise = cruise;
    for (const R of this.list) {
      if (R.end) { park(R, R.slot, dt); R.burn = null; continue; }
      R.t += dt; const a = this.think(R, dt), act = !!a.act, v0 = R.st.v, c = { steer: clamp(a.steer || 0, -1, 1), act, actP: act && !R.pa, fire: !!a.fire, fireP: !!a.fire && !R.pf, jump: !!a.jump, jumpP: !!a.jump && !R.pj }; R.pa = act; R.pf = !!a.fire; R.pj = !!a.jump;
      R.st.steer = c.steer; R.mode.step(R, dt, c); cruise(R, v0, dt); if (R.track === R.home && R.st.s > R.home.length - 60) { R.end = R.t; R.slot = this.all.filter((g) => g.slot != null).length; }
    }
    for (const g of this.all) { // 쓰면서 흘리고, 남이 흘린 것을 마심
      const on = high(g) < 0.8; g.drink = Math.max(0, (g.drink || 0) - dt * 4);
      if (g.burn && on && !g.end) { g.trail = (g.trail || 0) + g.st.v * dt; if (g.trail > LEN) { g.trail -= LEN; this.drop(g, g.st.s - 3, g.st.x, 0.012, g, clamp(Math.min(g.burn.t, g.burn.T - g.burn.t) * 5, 0.06, 1)); } }
      if (on && !g.mode.slam) for (const n of this.nodes) if (n.life > 0 && !n.gone && n.track === g.track && n.own !== g && Math.abs(n.s - g.st.s) < 3.5 && Math.abs(n.x - g.st.x) < 2.1) { n.gone = 1; g.e = Math.min(1, g.e + n.e); g.drink = 1; }
    }
    for (const n of this.nodes) if (n.life > 0) n.life -= dt * (n.gone ? 22 : 1);
    for (const w of this.waves) { const s0 = w.s; w.s += w.v * dt; w.d += w.v * dt; for (const g of this.all) if (!w.hit.has(g) && !g.end && g.track === w.track && g.st.s > s0 - 2 && g.st.s <= w.s + 2 && Math.abs(g.st.x - w.x) < 4.6 && high(g) < 1.5) this.struck(g, w); }
    this.waves = this.waves.filter((w) => w.d < REACH * 2 && w.s < w.track.length - 5); this.bump(dt);
  }
  /** 겹친 차는 옆으로 밀어 내고, 뒤에서 박은 차만 앞차 속도로. 방향은 건드리지 않음 */
  bump(dt) {
    const L = this.all; for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) {
      const a = L[i], b = L[j]; if (a.track !== b.track || Math.abs(high(a) - high(b)) > 1.2) continue; const ds = b.st.s - a.st.s, dx = b.st.x - a.st.x; if (Math.abs(ds) > 4.5 || Math.abs(dx) > 2.05) continue;
      const hit = this.G.mode.clash?.(a, b, dx), over = 2.05 - Math.abs(dx), k = (Math.sign(dx) || 1) * Math.min(over * 0.5, 5 * dt), W = a.track.W - 1.2; a.st.x = clamp(a.st.x - k, -W, W); b.st.x = clamp(b.st.x + k, -W, W);
      if (!hit && Math.abs(dx) < 1.3 && Math.abs(ds) > 3) { const [back, front] = ds > 0 ? [a, b] : [b, a], d = back.st.v - front.st.v; if (d > 0) { back.st.v -= d * 0.6; front.st.v += d * 0.3; if (d > 3 && (a.main || b.main)) { this.G.sound.tone(130, 60, 0.14, 0.14, 'triangle'); this.G.sparkAt(this.G.player.view.pos, '#ffd6a0', 8); } } }
    }
  }
  think(R, dt) {
    const s = R.st, same = this.all.filter((g) => g !== R && g.track === R.track), ahead = same.filter((g) => g.st.s > s.s && g.st.s - s.s < 26 && Math.abs(g.st.x - s.x) < 2.6)[0];
    const own = Math.sin(R.t * 0.35 + R.skill * 40) * 3, W = R.track.W - 2.2; R.lane = lerp(R.lane, ahead ? clamp(ahead.st.x + (s.x >= ahead.st.x ? 3.6 : -3.6), -W, W) : own, Math.min(1, dt * 3));
    const hot = this.waves.find((w) => !w.hit.has(R) && w.track === R.track && w.s < s.s && (s.s - w.s) / (w.v - s.v) < 0.3 && Math.abs(w.x - s.x) < 4.6); if (hot && hot.ask !== R) { hot.ask = R; R.dodge = Math.random() < R.skill * 0.6 ? 0.25 : 0; } R.dodge = Math.max(0, R.dodge - dt);
    const a = R.mode.auto(R); R.waveT -= dt;
    if (R.waveT < 0 && R.e > 0.45 && !R.dir && !R.air) { const t = same.find((g) => g.st.s - s.s > 14 && g.st.s - s.s < 80 && Math.abs(g.st.x - s.x) < 3.2); R.waveT = t && this.wave(R) ? 12 + Math.random() * 10 : 0.5; }
    return a;
  }
  place() { const G = this.G, me = prog(G); return 1 + this.list.filter((R) => R.end || prog(R) > me).length; }
  draw(dt) {
    const G = this.G; this.time.value = G.t; if (G.state === 'done') this.step(dt * G.st.pace, this.cruise || (() => {}));
    for (const R of this.list) {
      const b = R.player, v = b.view; b.track = R.track; b.pose(R.st, dt, G.t, R.boost); b.first = false; const d = v.pos.distanceTo(G.player.view.pos), near = d < 420; b.model.root.visible = near; if (!near) b.blob.visible = false;
      const q = R.burn, left = q ? 1 - q.t / q.T : 0; R.fx.hold = R.hold; if (near) R.fx.update(Math.max(R.e, q ? q.e * left : 0), R.dir && !q ? R.load : 0, q ? (0.45 + 0.55 * q.e) * Math.min(1, 0.35 + left) : 0, dt, G.t, left);
    }
    let n = 0; for (const q of this.nodes) if (q.life > 0) { this.floor.setMatrixAt(n, q.m); this.nc.setXYZ(n, q.col.r, q.col.g, q.col.b); this.nl.setXY(n, Math.min(1, q.life / 1.4, (LIFE - q.life) * 5 + 0.05) * /* 앞 끝도 서서히 */ (q.gone ? 0.9 : 0.72) * q.a, Math.round(q.s / LEN) % 64); n++; } this.floor.count = n;
    let k = 0; for (const w of this.waves) { w.track.place(w.s, w.x, 0.05, this.o); this.crest.setMatrixAt(k, this.M.makeBasis(this.o.right, this.o.up, this.o.fwd).setPosition(this.o.pos)); this.wc.setXYZ(k, w.col.r, w.col.g, w.col.b); this.wl.setXY(k, clamp(3 - w.d / REACH * 1.5, 0, 1), 0); k++; } this.crest.count = k;
    for (const m of [this.floor, this.crest]) { m.instanceMatrix.needsUpdate = true; } for (const a of [this.nc, this.nl, this.wc, this.wl]) a.needsUpdate = true;
    const t = `${G.state === 'done' ? G.place : this.place()} / ${this.all.length}`; if (this.rank.textContent !== t) this.rank.textContent = t;
    this.list.forEach((R, i) => { this.dots[i].style.left = clamp(prog(R) / (G.home.length - 60) * 100, 0, 100) + '%'; });
    if (G.state === 'done') this.board(); if (G.state !== 'run') return; const s = G.st, foe = this.waves.some((w) => !w.hit.has(G) && w.track === G.track && w.s < s.s && (s.s - w.s) / Math.max(1, w.v - s.v) < 0.9 && Math.abs(w.x - s.x) < 5);
    if (foe) G.cue('Space 뛰어서 피하기'); else if (!G.mode.slam && this.used < 2 && G.t > 3 && G.e >= WAVE && !G.dir && this.list.some((R) => R.track === G.track && R.st.s - s.s > 10 && R.st.s - s.s < 90 && Math.abs(R.st.x - s.x) < 4)) G.cue('E 충격파');
  }
  /** 결과 순위표: 아직 달리는 차는 들어오는 대로 시간이 적힘 */
  board() {
    const box = document.querySelector('#board'); if (!box) return; const G = this.G, all = this.all.slice().sort((a, b) => (a.end ?? 1e6 - prog(a)) - (b.end ?? 1e6 - prog(b))), best = all[0].end;
    const html = all.map((g, i) => `<li${g.main ? ' class="me"' : ''} style="--c:${g.car.color}"><b>${i + 1}</b><span>${g.main ? '나' : g.name}<small>${g.car.name}</small></span><em>${g.end == null ? '달리는 중' : i ? '+' + ((g.end - best) / G.st.pace).toFixed(2) : (g.end / G.st.pace).toFixed(2) + '초'}</em></li>`).join(''); if (html !== this.html || !box.firstChild) box.innerHTML = this.html = html;
  }
  dispose() { this.rank.remove(); for (const d of this.dots) d.remove(); }
}
