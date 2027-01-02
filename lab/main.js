// 주행 방식 체험판: 목록 → 설명 → 달리기 → 결과. 주소 #hook 처럼 열면 바로 그 방식, ?auto=1 이면 시범 운전
import * as THREE from 'three';
import { makeTrack, buildWorld, Player, Sparks, sound, envMap, clamp, lerp, ease } from './core.js';
import { MODES as MORE } from './modes.js';
import { energy } from './energyMode.js';
import { dam } from './damMode.js';
import { port } from './portMode.js';
import { coast } from './coastMode.js';
import { CARS, carOf } from './cars.js';
import { Garage } from './garage.js';
import { Rivals, park } from './rivals.js';
import { slam } from './slam.js';
import { glide } from './glide.js';
import { awake } from './awake.js';
import { Reserve } from './reserve.js';
import * as FX from './energy.js';
import { createPostFx } from '../src/postFx.js';

const MODES = [coast, port, dam, energy, ...MORE];
const $ = (q) => document.querySelector(q), hud = $('#hud'), panel = $('#panel'), Q = new URLSearchParams(location.search);
const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const save = (v) => { try { localStorage.setItem('gimmick.lab', JSON.stringify(v)); } catch {} };
const data = load('gimmick.lab', {}), prefs = load('gimmick.settings', {});
let muted = !!prefs.muted; sound.on = !muted;
const coarse = matchMedia('(pointer: coarse)').matches; document.body.classList.toggle('touch', coarse);

const renderer = new THREE.WebGLRenderer({ canvas: $('#game'), antialias: coarse, powerPreference: 'high-performance' });
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
const camera = new THREE.PerspectiveCamera(70, 1, 0.1, 4000);
window.__cam = camera;
let ENV; let pr = Math.min(devicePixelRatio, coarse ? 1.5 : 1.75), G = null, raf = 0, last = 0, cfg;
const size = () => { renderer.setPixelRatio(pr); renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); };
addEventListener('resize', size); size();

// ---------- 입력 ----------
// 눌린 키를 하나씩 기억: 같은 행동의 키 두 개(양쪽 Shift·Space) 중 하나만 떼도 안 풀림. 터치 버튼은 행동 이름 그대로 넣음
const keys = new Map(); let pressed = new Set();
const held = { has: (k) => [...keys.values()].includes(k), delete: (k) => keys.delete(k), clear: () => keys.clear() };
// Shift는 한글 입력기에 따라 e.code가 비어 오기도 해서 e.key로도 알아봄
const codeOf = (e) => (e.key === 'Shift' && !/^Shift(Left|Right)$/.test(e.code) ? (e.location === 2 ? 'ShiftRight' : 'ShiftLeft') : e.code);
const shiftUp = () => { keys.delete('ShiftLeft'); keys.delete('ShiftRight'); };
const KEYS = { KeyA: 'l', ArrowLeft: 'l', KeyD: 'r', ArrowRight: 'r', Space: 'jump', ShiftLeft: 'act', ShiftRight: 'act', Digit1: 'm1', Digit2: 'm2', Digit3: 'm3', KeyW: 'fire', ArrowUp: 'fire', KeyE: 'wave', KeyJ: 'm1', KeyK: 'm2', KeyL: 'm3' };
const down = (k, code = k) => { if (!held.has(k)) pressed.add(k); keys.set(code, k); };
addEventListener('keydown', (e) => {
  sound.start();
  if (e.code === 'KeyN') { muted = !muted; sound.mute(muted); G?.player.fx.setMuted(muted); }
  if (!G) return;
  if (e.code === 'Escape') return menu();
  if (e.code === 'KeyR' && !e.repeat) return start(G.mode, { auto: G.auto });
  if (G.state === 'ready' && (e.code === 'Space' || e.code === 'Enter')) { e.preventDefault(); return go(); }
  if (G.state === 'done' && e.code === 'Enter' && document.activeElement?.tagName !== 'BUTTON') return start(G.mode);
  if (e.key !== 'Shift' && !e.shiftKey) shiftUp(); // 뗀 신호를 놓쳤을 때 정리
  const code = codeOf(e), k = KEYS[code] === 'jump' && !G.mode.jumpKey ? 'act' : KEYS[code]; if (k && (G.state === 'run' || G.state === 'grid')) { e.preventDefault(); if (!e.repeat) down(k, code); }
});
addEventListener('keyup', (e) => { keys.delete(codeOf(e)); if (e.key === 'Shift' && !e.shiftKey) shiftUp(); });
addEventListener('blur', () => held.clear());
addEventListener('pointerdown', () => sound.start());
const ACT = { hook: '줄', wall: '뛰기', drift: '미끄럼', near: '순간 이동', tube: '뒤집기', wave: '무겁게', smash: '돌진' };
function touchButtons(mode) {
  const T = $('#touch'); T.innerHTML = '';
  const add = (cls, label, k, right) => { const b = document.createElement('button'); b.className = cls; b.textContent = label; if (right != null) b.style.right = right + 'px'; const off = () => { held.delete(k); b.classList.remove('on'); }; b.onpointerdown = (e) => { e.preventDefault(); down(k); b.classList.add('on'); }; b.onpointerup = b.onpointercancel = b.onpointerleave = off; T.append(b); };
  add('l', '◀', 'l'); add('r', '▶', 'r');
  if (mode.buttons) mode.buttons.forEach((t, i) => add('m', t, 'm' + (i + 1), 20 + (2 - i) * 76)); else if (mode.how[1]) add('a', mode.act || ACT[mode.id], 'act');
  if (mode.fire) { T.lastChild.style.right = '150px'; add('a', mode.fire, 'fire'); } if (mode.jumpKey) { add('a j', mode.jumpKey, 'jump'); T.insertBefore(T.lastChild, T.querySelector('.a')); if (G.rivals && !mode.slam) { add('a j w', '충격파', 'wave'); T.insertBefore(T.lastChild, T.querySelector('.a')); } }
}
// 에너지 바: 모은 양, 쓰는 중 남은 양(흐리게), 흰 선 = 쓸 수 있는 최소
const enBar = document.createElement('div'); enBar.id = 'en'; enBar.innerHTML = '<kbd>W</kbd><div></div>'; hud.append(enBar); const reserve = new Reserve(enBar.lastChild);
function bar(e, left, min, dt, t) { reserve.marks = G.mode.marks; reserve.draw(e, left, min, dt, t); enBar.className = e >= 1 ? 'ok full' : e >= min ? 'ok' : ''; $('#touch .a:last-child')?.classList.toggle('dim', e < min); }
let steer = 0;
function controls(dt) {
  const want = (held.has('r') ? 1 : 0) - (held.has('l') ? 1 : 0); steer += (want - steer) * ease(want ? (G.mode.hero ? lerp(14, 7, clamp((G.st.v - 50) / 60, 0, 1)) : 14) : 20, dt); // 빠를수록 톡 누른 만큼만 조금 꺾임
  const c = { steer, act: held.has('act'), actP: pressed.has('act'), fire: held.has('fire'), fireP: pressed.has('fire'), jump: held.has('jump'), jumpP: pressed.has('jump'), waveP: pressed.has('wave'), m: pressed.has('m1') ? 1 : pressed.has('m2') ? 2 : pressed.has('m3') ? 3 : 0 }; pressed.clear(); return c;
}

// ---------- 달리기 ----------
async function start(mode, { auto = false, pick = false, race = !auto && data.race !== false } = {}) {
  mode = mode.base || mode; if (mode.hero && RULES[rule()]) mode = RULES[rule()](mode);
  stop(); room?.dispose(); room = null; held.clear(); pressed.clear(); steer = 0;
  panel.innerHTML = '<div class="load">코스를 만드는 중…</div>'; await new Promise((r) => setTimeout(r, 30));
  cfg ||= await Promise.all(['cars', 'car'].map((f) => fetch(`data/${f}.json`).then((r) => r.json())));
  const scene = new THREE.Scene(); scene.environment = ENV ||= envMap(renderer);
  const track = mode.net ? mode.net() : makeTrack(mode.track), sections = mode.sections?.(track.length);
  const world = mode.world ? mode.world(scene, track) : buildWorld(scene, track, mode.theme, mode.id.length * 97 + mode.id.charCodeAt(0), { sections, avoid: mode.track.arc && track.turns.map((t) => { const f = track.frame((t.s0 + t.s1) / 2), k = t.sign * t.R / Math.hypot(f.r.x, f.r.z); return { x: f.p.x + f.r.x * k, z: f.p.z + f.r.z * k, r: t.R }; }) });
  const car = carOf(data.car), look = mode.hero ? { create: car.create } : cfg[0].cars.find((c) => c.id === mode.car).look;
  const player = new Player(scene, track, look, cfg[1].speedFx, cfg[1].camera); player.fx.setMuted(muted);
  G = {
    main: true, mode, car, fxId: Q.get('fx'), scene, track, home: track, world, sections, player, sound, auto, state: 'ready', t: 0, boost: 0, combo: 0, wins: 0, hits: 0, top: 0, frames: [],
    st: { s: 12, x: 0, th: 0, h: 0, v: mode.hero ? 0 : 55, pace: mode.hero ? PACE : 1, vx: 0, nose: 0, roll: 0, steer: 0 }, sparks: new Sparks(scene),
    gain(a, text) { this.st.v += a; this.boost = Math.min(1, this.boost + 0.35 + a * 0.06); this.wins++; sound.good(this.combo); if (text) this.say(text, 'good'); },
    hit(k, text) { this.hits++; if (mode.guard?.(this, k)) return; this.st.v *= 1 - k; this.boost = 0; sound.bad(); this.say(text, 'bad'); this.sparkAt(player.view.pos, '#ffb27a', 16); },
    say(text, cls = '') { const p = $('#pill'); p.textContent = text; p.className = 'on ' + cls; this.sayT = this.t + 0.9; },
    cue(t) { if (coarse) t = t.replace('Space', mode.jumpKey || ACT[mode.id]).replace('Shift', mode.act || ACT[mode.id]).replace('W ', '').replace(/ \([JKL]\)/, ''); const c = $('#cue'); if (c.textContent !== t) c.textContent = t; }, info(t) { const c = $('#hInfo'); if (c.textContent !== t) c.textContent = t; },
    bar,
    sparkAt(p, col, n) { this.sparks.emit(p, player.view.vel.clone().multiplyScalar(0.7), col, n); },
    spark(col, n, side = 0) { const v = player.view, p = v.pos.clone().addScaledVector(v.up, 0.2).addScaledVector(v.fwd, -1.8); if (side) p.addScaledVector(new THREE.Vector3().crossVectors(v.fwd, v.up), side * 0.9); this.sparks.emit(p, v.vel.clone().multiplyScalar(0.75), col, n, 3); },
  };
  window.game = G; G.post = createPostFx(renderer, scene, camera, () => coarse ? 'low' : 'high', mode.post || 'lab');
  mode.build(G); if (mode.hero && race) G.rivals = new Rivals(G, 3); $('#hName').textContent = mode.name; $('#pill').className = ''; G.cue(''); G.info('');
  $('#keys').innerHTML = mode.how.map(([k, t]) => `<div>${k.split(' ').map((x) => `<kbd>${x}</kbd>`).join('')}${t}</div>`).join('') + '<div><kbd>R</kbd>처음부터 <kbd style="margin-left:8px">Esc</kbd>목록</div>';
  touchButtons(mode); enBar.hidden = !mode.fire && !mode.slam; enBar.firstChild.hidden = !!mode.slam; { const c = FX.barColors(car.id); reserve.colors = [c[0][0], c.at(-1)[0], c.at(-1)[1]]; } hud.hidden = false;
  scene.onBeforeRender(renderer); try { await renderer.compileAsync(scene, camera); } catch {} frame(0.001); { const gl = renderer.getContext(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); } // 셰이더를 먼저 나눠 만들고 첫 장이 다 그려질 때까지 '만드는 중'에 머묾 (출발할 때 안 멈칫하게)
  history.replaceState(null, '', location.pathname + location.search + '#' + mode.id);
  panel.innerHTML = ''; last = performance.now(); raf = requestAnimationFrame(loop);
  if (auto || (!pick && data.car && data[mode.key || mode.id]?.best)) go(); else intro(mode);
}
function intro(mode) {
  const k = coarse ? mode.how.map(([a, t], i) => [mode.keys ? mode.keys[i] : ['◀ ▶', mode.act || ACT[mode.id] || '오른쪽 버튼', mode.fire || '벽', mode.jumpKey, '충격파'][i], t.replace(/ \((?:(?:1 2 3|↑ )도 돼요|Space도)\)/, '')]) : mode.how;
  panel.innerHTML = `<div class="sheet"><div class="box"><h2>${mode.name}</h2><p>${mode.tip}</p><div class="how">${k.map(([a, t]) => `<div><span>${(coarse ? [a] : a.split(' ')).map((x) => `<kbd>${x}</kbd>`).join('')}</span><span>${t}</span></div>`).join('')}</div><p style="margin:-6px 0 18px">가속은 자동이고 브레이크는 없어요. ${mode.note || ''}</p>${mode.hero ? `<div class="spec small">${spec(G.car)}</div>${picks()}` : ''}<div class="btns"><button class="main" data-a="go">달리기</button><button data-a="demo">시범 보기</button><button data-a="menu">목록</button></div></div></div>`;
}
function go() { if (!G) return; panel.innerHTML = ''; held.clear(); pressed.clear(); if (G.mode.hero && !G.auto) return grid(); G.state = 'run'; sound.tone(300, 600, 0.3, 0.12); if (G.auto) G.say('시범 운전'); }
/** 출발 신호: 세 개의 불이 켜졌다 꺼지면 출발. 기다리는 동안 드리프트 버튼으로 에너지를 모으고, 꺼지기 전에 놓아야 그대로 남음 */
const LIGHT = 0.8, lights = document.createElement('div'); lights.id = 'lights'; lights.innerHTML = '<i></i><i></i><i></i>'; hud.append(lights);
function grid() { G.state = 'grid'; G.wait = 0; G.st.v = 0; G.held = 0; for (const R of G.rivals?.list || []) { R.st.v = 0; R.grid = Math.random() < R.skill; } lights.className = 'on'; }
function gridStep(dt) {
  const on = held.has('act'), n = Math.floor(G.wait / LIGHT); G.wait += dt; const m = Math.floor(G.wait / LIGHT); if (m !== n && m < 3) sound.tone(330, 330, 0.16, 0.1, 'triangle');
  for (const g of [G, ...(G.rivals?.list || [])]) { const go = g === G ? on : g.grid && G.wait < LIGHT * 3 - 0.2; g.dir = go ? 1 : 0; g.load = go ? 0.9 : 0; g.hold = go ? Math.min(1, (g.hold || 0) + dt * 0.5) : 0; if (go) g.e = Math.min(0.5, g.e + 0.15 * dt); }
  [...lights.children].forEach((d, i) => { d.className = m >= i ? 'on' : ''; }); if (G.wait < LIGHT * 3) return;
  lights.className = ''; G.cue(''); G.state = 'run'; G.dir = 0; G.hold = 0; pressed.clear(); sound.tone(300, 700, 0.35, 0.14); for (const R of G.rivals?.list || []) { R.dir = 0; R.hold = 0; }
  if (on) { G.e *= 0.5; held.delete('act'); G.say('너무 오래 눌러 에너지가 흩어졌어요', 'bad'); } else G.say(G.e >= 0.4 ? '에너지 가득 출발!' : '출발!', G.e >= 0.4 ? 'good' : '');
}
function stop() { cancelAnimationFrame(raf); lights.className = ''; if (!G) return; G.player.dispose(); G.rivals?.dispose(); G.scene.traverse((o) => { o.geometry?.dispose(); for (const m of [].concat(o.material || [])) { m.map?.dispose(); m.dispose(); } o.dispose?.(); }); G.post.dispose?.(); G = null; window.game = null; sound.engine(0, false); sound.charge(0, 0); }
const BASE = 62, H = 1 / 120, PACE = 0.72; // 달리는 시간이 흐르는 빠르기: 점프 거리와 길은 그대로 두고 반응할 시간만 늘림. 화면의 속도와 시간은 실제 값으로 바꿔 보여 줌
function step(dt) {
  const s = G.st, c = G.auto ? autoControls() : controls(dt);
  G.t += dt; s.steer = c.steer; const v0 = s.v;
  if (c.waveP) G.rivals?.wave(G); G.mode.step(G, dt, c);
  cruise(G, v0, dt); G.top = Math.max(G.top, s.v); G.rivals?.step(dt, cruise);
  if (G.track === G.home && s.s > G.track.length - 60) finish();
}
/** 저절로 붙는 속도: 잘하면 쌓이고 쉬면 천천히 식음 (상대 차도 같음) */
function cruise(G, v0, dt) {
  const s = G.st, base = G.mode.hero ? G.car.tune.base : BASE; if (s.v > base) s.v -= (0.5 + (s.v - base) * 0.04) * dt; else if (!G.dir) s.v += 9 * dt;
  s.v = clamp(s.v, Math.min(42, G.t * 90), 140); G.boost = Math.max(0, G.boost - dt * 1.1); G.acc = lerp(G.acc || 0, (s.v - v0) / dt, 0.05);
}
function autoControls() { const a = G.mode.auto(G), act = !!a.act, c = { steer: a.steer || 0, act, actP: act && !G.pa, fire: !!a.fire, fireP: !!a.fire && !G.pf, jump: !!a.jump, jumpP: !!a.jump && !G.pj, m: a.m || 0 }; G.pa = act; G.pf = !!a.fire; G.pj = !!a.jump; return c; }
/** 도착한 뒤: 뒤에서 옆을 돌아 앞쪽으로 가서 차를 보여 줌. 넓은 화면에서는 결과 창이 오른쪽이라 차를 왼쪽에 둠 */
const eye = new THREE.Vector3(), gaze = new THREE.Vector3(), turnTo = new THREE.Quaternion(), look = new THREE.Matrix4();
function finale(t) {
  const v = G.player.view, u = clamp((t - 0.35) / 2, 0, 1), k = u * u * (3 - 2 * u), a = lerp(Math.PI, 0.75, k) - 0.05 * Math.max(0, t - 2), r = innerWidth > 1100 ? 2.1 : 0; camera.updateMatrixWorld();
  eye.crossVectors(v.fwd, v.up).multiplyScalar(-Math.sin(a) * 7.4).addScaledVector(v.fwd, Math.cos(a) * 7.4).addScaledVector(v.up, 2.1 - 0.5 * k).add(v.pos); gaze.subVectors(v.pos, eye).cross(v.up).normalize().multiplyScalar(r).add(v.pos).addScaledVector(v.up, 0.7);
  turnTo.setFromRotationMatrix(look.lookAt(eye, gaze, v.up)); const on = clamp(k * 3, 0, 1); camera.position.lerp(eye, on); camera.quaternion.slerp(turnTo, on); camera.fov = lerp(camera.fov, 52, k); camera.updateProjectionMatrix(); camera.updateMatrixWorld();
}
let acc = 0;
function frame(dt) {
  if (G.state === 'run') { acc += dt * G.st.pace; while (acc >= H && G.state === 'run') { step(H); acc -= H; } }
  else if (G.state === 'grid') gridStep(dt);
  else if (G.state === 'done') { G.t += dt; park(G, G.slot, dt * G.st.pace); }
  G.fleet?.update(G.state === 'run' ? dt : 0, G.st.s);
  G.player.update(G.st, dt, G.t, camera, G.boost); if (G.state === 'done') finale(G.t - G.end); if (G.state !== 'done') G.mode.draw(G, dt); G.rivals?.draw(dt); if (G.state === 'grid') G.cue(coarse ? '드리프트를 눌러 모으고, 불이 꺼지기 전에 놓기' : 'Shift로 모으고, 불이 꺼지기 전에 놓기'); G.sparks.update(dt); G.world.update?.(G, dt);
  G.world.sky.position.copy(camera.position); G.world.lamp.position.copy(camera.position).addScaledVector(camera.up, 12); G.world.lamp.target.position.copy(G.player.view.pos);
  hud.classList.toggle('calm', !!panel.firstChild); const f = G.player.fx.state; G.post.setSpeedBlur(matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : f.blurK, f.fx, f.fy); G.post.render();
  sound.engine(G.st.v, G.state === 'run');
  $('#hSpd').textContent = Math.round(G.st.v * 3.6 * G.st.pace); $('.spd').className = 'spd ' + (G.boost > 0.3 ? 'up' : ''); $('#hTime').textContent = ((G.end ?? G.t) / G.st.pace).toFixed(1); $('.bar i').style.width = clamp((G.track.map?.(G.st.s) ?? G.st.s) / (G.home.length - 60) * 100, 0, 100) + '%';
  $('#keys').style.opacity = G.state === 'run' && G.t > 12 ? 0 : 1;
  if (G.sayT && G.t > G.sayT) { $('#pill').className = $('#pill').className.replace('on', ''); G.sayT = 0; }
}
function loop(now) {
  raf = requestAnimationFrame(loop); if (!G) return; const dt = clamp((now - last) / 1000, 0, 0.05); last = now; if (document.hidden) return;
  // 느린 컴퓨터면 해상도를 조금 낮춤
  if (G.state === 'run') { G.frames.push(dt); if (G.frames.length > 90) { const m = [...G.frames].sort((a, b) => a - b)[45]; G.frames = []; if (m > 0.021 && pr > 0.8) { pr = Math.max(0.8, pr * 0.85); size(); } } }
  frame(dt);
}
function finish() {
  G.state = 'done'; G.end = G.t; G.place = G.rivals?.place() || 1; G.slot = G.place - 1; G.burn = null; sound.charge(0, 0); G.cue(''); held.clear(); sound.good(5); const m = G.mode, d = data[m.key || m.id] ||= {}, auto = G.auto, k = G.st.pace; G.result = { time: +(G.t / k).toFixed(2), avg: Math.round((G.dist ?? G.home.length) / G.t * 3.6 * k), top: Math.round(G.top * 3.6 * k), wins: G.wins, hits: G.hits };
  const old = d.best && d.best / k; if (!auto) { d.plays = (d.plays || 0) + 1; if (!d.best || G.t < d.best) d.best = +G.t.toFixed(2); save(data); }
  const g = G, L = MODES.filter((q) => !!q.hero === !!m.hero), nx = L[(L.indexOf(m.base || m) + 1) % L.length];
  setTimeout(() => { if (G !== g) return; const r = G.result;
    panel.innerHTML = `<div class="sheet end"><div class="box"><h2>${auto ? '시범 끝' : old && r.time < old ? '최고 기록!' : '도착!'}</h2><p>${g.rivals ? `<b class="place">${g.place}등</b> / ${g.rivals.list.length + 1}대 · ` : ''}${m.name}${!auto && old ? ` · 내 최고 ${Math.min(old, r.time).toFixed(1)}초` : ''}</p>${g.rivals ? '<ol id="board"></ol>' : ''}<div class="nums"><div><b>${r.time.toFixed(1)}초</b><span>시간</span></div><div><b>${r.avg}</b><span>평균 km/h</span></div><div><b>${r.top}</b><span>최고 km/h</span></div><div><b>${r.wins}번</b><span>${m.winLabel || '빨라진 횟수'}</span></div></div>${auto || m.hero ? '' : `<div class="rate"><span>재미있었나요?</span>${[1, 2, 3, 4, 5].map((n) => `<button data-star="${n}" class="${n <= (d.star || 0) ? 'on' : ''}" aria-label="${n}점">★</button>`).join('')}</div>`}<div class="btns"><button class="main" data-a="again">${auto ? '직접 달리기' : '한 번 더'}</button><button data-a="next" data-id="${nx.id}">다음: ${nx.name}</button><button data-a="menu">목록</button></div></div></div>`; }, 900);
}
/** 차 고르기: 메뉴에서는 차고 아래 줄, 설명 창에서는 작은 줄 */
const picks = () => { const now = carOf(data.car).id; return `<div class="picks" role="radiogroup" aria-label="차 고르기">${CARS.map((c) => `<button class="pick" role="radio" aria-checked="${c.id === now}" data-car="${c.id}" style="--c:${c.color}"><b>${c.name}</b><span>${c.kind}</span></button>`).join('')}</div>`; };
const spec = (c) => { const [line, bars] = rule() === 'wake' ? c.wake : [c.line, c.bars]; return `<h2 style="--c:${c.color}">${c.name}<small>${c.kind}</small></h2><p>${line}</p><dl style="--c:${c.color}">${Object.entries(bars).map(([k, v]) => `<dt>${k}</dt><dd style="--v:${v / 5}"></dd>`).join('')}</dl>`; };
const RULES = { wake: awake, slam, glide }; // 벽을 쓰는 두 방식은 뺌 (사용자: 정상적인 주행을 기본으로). 주소에 ?rule=slam|glide 를 붙일 때만
const rule = () => Q.get('rule') || (data.rule === 'burst' ? 'burst' : 'wake');
let room = null, pull = 0, grab = null;
function roomLoop(now) { raf = requestAnimationFrame(roomLoop); const dt = (now - last) / 1000; if (!room || document.hidden || dt < 0.021) return; last = now; const q = $('.stage .view')?.getBoundingClientRect(); if (!q || q.bottom < 0) return; room.frame(Math.min(0.05, dt), [q.x, q.y, q.width, q.height], grab ? pull || 1e-9 : 0); pull = 0; }
function menu() {
  stop(); hud.hidden = true; history.replaceState(null, '', location.pathname + location.search); const mine = MODES.filter((m) => m.hero), old = MODES.filter((m) => !m.hero);
  const card = (m, i) => { const d = data[m.hero && RULES[rule()] ? m.id + '_' + rule() : m.id] || {}; return `<button class="map${i ? '' : ' lead'}" data-id="${m.id}"><img src="lab/img/${m.id}.jpg" alt="" ${i > 3 ? 'loading="lazy"' : ''}><div><b>${m.name}</b><p>${m.line}</p><small>${d.best ? `내 최고 ${(d.best / (m.hero ? PACE : 1)).toFixed(1)}초` : ''}</small></div></button>`; };
  panel.innerHTML = `<div class="lobby"><section class="stage"><header><h1>에너지 드리프트</h1><a href="./">원래 게임으로</a></header><div class="view" title="끌어서 돌려 보기"></div><div class="spec">${spec(carOf(data.car))}</div>${picks()}</section><section class="maps"><h2>맵을 고르면 바로 달려요</h2><div class="vs" role="radiogroup" aria-label="달리는 방식">${[['1', '상대 3대와'], ['0', '혼자 기록 재기']].map(([v, t]) => `<button role="radio" data-race="${v}" aria-checked="${(data.race !== false) === (v === '1')}">${t}</button>`).join('')}</div><div class="vs" role="radiogroup" aria-label="빨라지는 방식">${[['wake', '차가 깨어나기'], ['burst', '원래 방식 (W)']].map(([v, t]) => `<button role="radio" data-rule="${v}" aria-checked="${rule() === v}">${t}</button>`).join('')}</div>${mine.map(card).join('')}<details><summary>먼저 만든 다른 주행 방식 ${old.length}가지</summary><div>${old.map((m) => card(m, 9)).join('')}</div></details></section></div>`;
  room ||= new Garage(renderer, data.car, Q.get('fx')); last = performance.now(); raf = requestAnimationFrame(roomLoop);
}
panel.addEventListener('pointerdown', (e) => { if (e.target.closest('.view')) grab = e.clientX; }); addEventListener('pointermove', (e) => { if (grab != null) { pull += e.clientX - grab; grab = e.clientX; } }); for (const k of ['pointerup', 'pointercancel']) addEventListener(k, () => { grab = null; });
panel.addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.star) { data[G.mode.id].star = +b.dataset.star; save(data); panel.querySelectorAll('[data-star]').forEach((x) => x.classList.toggle('on', +x.dataset.star <= +b.dataset.star)); return; }
  if (b.dataset.car) { const same = b.dataset.car === carOf(data.car).id; data.car = b.dataset.car; save(data); if (G?.state === 'ready') return same ? 0 : start(G.mode, { pick: true }); if (!same) { room?.load(data.car, Q.get('fx')); $('.spec').innerHTML = spec(carOf(data.car)); } panel.querySelectorAll('[data-car]').forEach((x) => x.setAttribute('aria-checked', x === b)); return; }
  if (b.dataset.race) { data.race = b.dataset.race === '1'; save(data); panel.querySelectorAll('[data-race]').forEach((x) => x.setAttribute('aria-checked', x === b)); return; }
  if (b.dataset.rule) { data.rule = b.dataset.rule; save(data); return menu(); }
  const a = b.dataset.a, id = b.dataset.id;
  if (id) return start(MODES.find((m) => m.id === id));
  if (a === 'go') { b.blur(); go(); } if (a === 'demo') start(G.mode, { auto: true }); if (a === 'menu') menu(); if (a === 'again') { const m = G.mode; start(m); }
});
$('#bMenu').onclick = menu;
/** 시험용: 화면 없이 끝까지 자동 운전 */
window.lab = { get room() { return room; }, garageFrame(t, yaw) { room.t = t; room.yaw = yaw ?? room.yaw; roomLoop(performance.now()); }, mem: () => renderer.info.memory.geometries + " " + renderer.info.memory.textures, MODES, start, menu, frame, get G() { return G; }, run(sec, draw) { cancelAnimationFrame(raf); for (let t = 0; t < sec && G.state === 'run'; t += 1 / 60) { for (let i = 0; i < 2 && G.state === 'run'; i++) step(H); G.fleet?.update(1 / 60, G.st.s); if (draw) frame(0); } return { s: Math.round(G.st.s), L: G.track.length, v: Math.round(G.st.v * 3.6), ...(G.result || { t: +G.t.toFixed(1), wins: G.wins, hits: G.hits }) }; } };
const first = MODES.find((m) => '#' + m.id === location.hash);
if (first) start(first, { auto: Q.get('auto') === '1' }); else menu();
