// 주행 방식 체험판: 목록 → 설명 → 달리기 → 결과. 주소 #hook 처럼 열면 바로 그 방식, ?auto=1 이면 시범 운전. 달리는 부분은 play.js
import * as P from './play.js';
import { MODES as MORE } from './modes.js';
import { energy } from './energyMode.js';
import { dam } from './damMode.js';
import { port } from './portMode.js';
import { coast } from './coastMode.js';
import { CARS, carOf } from './cars.js';
import { Garage } from './garage.js';
const { hooks, coarse, go, renderer, PACE } = P;

/** 기록 이름: 규칙이 바뀐 뒤의 기록은 예전 것과 따로 */
const keyOf = (m) => m.hero ? m.id + '_d2' : m.id;
const MODES = [coast, port, dam, energy, ...MORE];
const $ = (q) => document.querySelector(q), hud = $('#hud'), panel = $('#panel'), Q = new URLSearchParams(location.search);
const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const save = (v) => { try { localStorage.setItem('gimmick.lab', JSON.stringify(v)); } catch {} };
const data = load('gimmick.lab', {}); P.setPrefs({ muted: !!load('gimmick.settings', {}).muted }); let raf = 0, last = 0;
const ACT = { hook: '줄', wall: '뛰기', drift: '미끄럼', near: '순간 이동', tube: '뒤집기', wave: '무겁게', smash: '돌진' };

function start(mode, { auto = false, pick = false, race = !auto && data.race !== false } = {}) { return P.start(mode, { auto, race, pick, car: data.car, fx: Q.get('fx') }); }
Object.assign(hooks, {
  load() { cancelAnimationFrame(raf); room?.dispose(); room = null; panel.innerHTML = '<div class="load">코스를 만드는 중…</div>'; },
  ready(mode, { auto, pick }) { history.replaceState(null, '', location.pathname + location.search + '#' + mode.id); panel.innerHTML = ''; if (auto || (!pick && data.car && data[keyOf(mode)]?.best)) go(); else intro(mode); },
  run() { panel.innerHTML = ''; }, esc: menu, again() { const G = P.G; start(G.mode, { auto: G.state !== 'done' && G.auto }); }, frame() { hud.classList.toggle('calm', !!panel.firstChild); }, done,
});
function intro(mode) {
  const k = coarse ? mode.how.map(([a, t], i) => [['◀ ▶', mode.act || ACT[mode.id] || '오른쪽 버튼', mode.fire || '벽', '순간 가속', mode.jumpKey][i], t.replace(/ \((?:(?:1 2 3|↑ )도 돼요|Space도)\)/, '')]) : mode.how;
  panel.innerHTML = `<div class="sheet"><div class="box"><h2>${mode.name}</h2><p>${mode.tip}</p><div class="how">${k.map(([a, t]) => `<div><span>${(coarse ? [a] : a.split(' ')).map((x) => `<kbd>${x}</kbd>`).join('')}</span><span>${t}</span></div>`).join('')}</div><p style="margin:-6px 0 18px">가속은 자동이고 브레이크는 없어요. ${mode.note || ''}</p>${mode.hero ? `<div class="spec small">${spec(P.G.car)}</div>${picks()}` : ''}<div class="btns"><button class="main" data-a="go">달리기</button><button data-a="demo">시범 보기</button><button data-a="menu">목록</button></div></div></div>`;
}
function done(G) {
  const m = G.mode, d = data[keyOf(m)] ||= {}, auto = G.auto, r = G.result, old = d.best && d.best / PACE; if (!auto) { d.plays = (d.plays || 0) + 1; if (!d.best || G.end < d.best) d.best = +G.end.toFixed(2); save(data); }
  const g = G, L = MODES.filter((q) => !!q.hero === !!m.hero), nx = L[(L.indexOf(m) + 1) % L.length];
    panel.innerHTML = `<div class="sheet end"><div class="box"><h2>${auto ? '시범 끝' : old && r.time < old ? '최고 기록!' : '도착!'}</h2><p>${g.rivals ? `<b class="place">${g.place}등</b> / ${g.rivals.list.length + 1}대 · ` : ''}${m.name}${r.lv ? ` · 차 레벨 ${r.lv}` : ''}${!auto && old ? ` · 내 최고 ${Math.min(old, r.time).toFixed(1)}초` : ''}</p>${g.rivals ? '<ol id="board"></ol>' : ''}<div class="nums"><div><b>${r.time.toFixed(1)}초</b><span>시간</span></div><div><b>${r.avg}</b><span>평균 km/h</span></div><div><b>${r.top}</b><span>최고 km/h</span></div><div><b>${r.wins}번</b><span>${m.hero ? '가속한 횟수' : '빨라진 횟수'}</span></div></div>${auto || m.hero ? '' : `<div class="rate"><span>재미있었나요?</span>${[1, 2, 3, 4, 5].map((n) => `<button data-star="${n}" class="${n <= (d.star || 0) ? 'on' : ''}" aria-label="${n}점">★</button>`).join('')}</div>`}<div class="btns"><button class="main" data-a="again">${auto ? '직접 달리기' : '한 번 더'}</button><button data-a="next" data-id="${nx.id}">다음: ${nx.name}</button><button data-a="menu">목록</button></div></div></div>`;
}
/** 차 고르기: 메뉴에서는 차고 아래 줄, 설명 창에서는 작은 줄 */
const picks = () => { const now = carOf(data.car).id; return `<div class="picks" role="radiogroup" aria-label="차 고르기">${CARS.map((c) => `<button class="pick" role="radio" aria-checked="${c.id === now}" data-car="${c.id}" style="--c:${c.color}"><b>${c.name}</b><span>${c.kind}</span></button>`).join('')}</div>`; };
const spec = (c) => `<h2 style="--c:${c.color}">${c.name}<small>${c.kind}</small></h2><p>${c.line}</p><dl style="--c:${c.color}">${Object.entries(c.bars).map(([k, v]) => `<dt>${k}</dt><dd style="--v:${v / 5}"></dd>`).join('')}</dl>`;
let room = null, pull = 0, grab = null;
function roomLoop(now) { raf = requestAnimationFrame(roomLoop); const dt = (now - last) / 1000; if (!room || document.hidden || dt < 0.021) return; last = now; const q = $('.stage .view')?.getBoundingClientRect(); if (!q || q.bottom < 0) return; room.frame(Math.min(0.05, dt), [q.x, q.y, q.width, q.height], grab ? pull || 1e-9 : 0); pull = 0; }
function menu() {
  P.stop(); hud.hidden = true; history.replaceState(null, '', location.pathname + location.search); const mine = MODES.filter((m) => m.hero), old = MODES.filter((m) => !m.hero);
  const card = (m, i) => { const d = data[keyOf(m)] || {}; return `<button class="map${i ? '' : ' lead'}" data-id="${m.id}"><img src="lab/img/${m.id}.jpg" alt="" ${i > 3 ? 'loading="lazy"' : ''}><div><b>${m.name}</b><p>${m.line}</p><small>${d.best ? `내 최고 ${(d.best / (m.hero ? PACE : 1)).toFixed(1)}초` : ''}</small></div></button>`; };
  panel.innerHTML = `<div class="lobby"><section class="stage"><header><h1>에너지 드리프트</h1><a href="./">원래 게임으로</a></header><div class="view" title="끌어서 돌려 보기"></div><div class="spec">${spec(carOf(data.car))}</div>${picks()}</section><section class="maps"><h2>맵을 고르면 바로 달려요</h2><div class="vs" role="radiogroup" aria-label="달리는 방식">${[['1', '상대 3대와'], ['0', '혼자 기록 재기']].map(([v, t]) => `<button role="radio" data-race="${v}" aria-checked="${(data.race !== false) === (v === '1')}">${t}</button>`).join('')}</div>${mine.map(card).join('')}<details><summary>먼저 만든 다른 주행 방식 ${old.length}가지</summary><div>${old.map((m) => card(m, 9)).join('')}</div></details></section></div>`;
  room ||= new Garage(renderer, data.car, Q.get('fx')); last = performance.now(); raf = requestAnimationFrame(roomLoop);
}
panel.addEventListener('pointerdown', (e) => { if (e.target.closest('.view')) grab = e.clientX; }); addEventListener('pointermove', (e) => { if (grab != null) { pull += e.clientX - grab; grab = e.clientX; } }); for (const k of ['pointerup', 'pointercancel']) addEventListener(k, () => { grab = null; });
panel.addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.star) { data[P.G.mode.id].star = +b.dataset.star; save(data); panel.querySelectorAll('[data-star]').forEach((x) => x.classList.toggle('on', +x.dataset.star <= +b.dataset.star)); return; }
  if (b.dataset.car) { const same = b.dataset.car === carOf(data.car).id; data.car = b.dataset.car; save(data); if (P.G?.state === 'ready') return same ? 0 : start(P.G.mode, { pick: true }); if (!same) { room?.load(data.car, Q.get('fx')); $('.spec').innerHTML = spec(carOf(data.car)); } panel.querySelectorAll('[data-car]').forEach((x) => x.setAttribute('aria-checked', x === b)); return; }
  if (b.dataset.race) { data.race = b.dataset.race === '1'; save(data); panel.querySelectorAll('[data-race]').forEach((x) => x.setAttribute('aria-checked', x === b)); return; }
  const a = b.dataset.a, id = b.dataset.id;
  if (id) return start(MODES.find((m) => m.id === id));
  if (a === 'go') { b.blur(); go(); } if (a === 'demo') start(P.G.mode, { auto: true }); if (a === 'menu') menu(); if (a === 'again') { start(P.G.mode); }
});
$('#bMenu').onclick = menu;
/** 시험용 */
window.lab = { get room() { return room; }, garageFrame(t, yaw) { room.t = t; room.yaw = yaw ?? room.yaw; roomLoop(performance.now()); }, mem: () => renderer.info.memory.geometries + ' ' + renderer.info.memory.textures, MODES, start, menu, frame: P.frame, get G() { return P.G; }, run: P.run };
const first = MODES.find((m) => '#' + m.id === location.hash);
if (first) start(first, { auto: Q.get('auto') === '1' }); else menu();
