// 에너지 드리프트: 홈 → 방식 → 맵 → 달리기 → 결과. 달리는 부분은 lab/play.js, 화면 모양은 트랜스폼 레이서를 따름
import * as P from '../lab/play.js';
import { energy } from '../lab/energyMode.js';
import { dam } from '../lab/damMode.js';
import { port } from '../lab/portMode.js';
import { coast } from '../lab/coastMode.js';
import { makeTrack } from '../lab/core.js';
import { CARS, carOf } from '../lab/cars.js';
import { Garage } from '../lab/garage.js';
import { icon } from '../src/ui/icons.js';

const $ = (q, r = document) => r.querySelector(q), ui = $('#ui'), over = $('#over'), hud = $('#hud'), clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const MAPS = [
  { ...of(energy), star: 1, tag: '입문', text: '높은 건물 사이를 달리는 코스예요. 드리프트로 에너지를 모으고 쓰는 법을 익히기 좋아요.' },
  { ...of(coast), star: 2, tag: '보통', text: '등대 언덕에서 흰 마을과 바다 위 다리, 해식 동굴을 지나 해변까지 달려요.' },
  { ...of(port), star: 3, tag: '어려움', text: '컨테이너와 크레인 사이로 길이 여러 번 갈라져요. 내 차에 맞는 길을 찾아보세요.' },
  { ...of(dam), star: 3, tag: '어려움', text: '오로라 아래 댐 위를 길게 미끄러지고, 폭포를 지나 발전소까지 달려요.' },
];
function of(m) { return { m, id: m.id, name: m.name }; }
const WAYS = [
  { id: 'race', name: '레이스', sub: '상대와 순위 경쟁', text: '상대 차와 함께 출발해요. 상대도 같은 규칙으로 에너지를 모으고 써요.', img: 'port', ic: 'flag' },
  { id: 'time', name: '타임 어택', sub: '혼자 기록 도전', text: '다른 차 없이 달려서 내 최고 기록을 줄여요.', img: 'coast', ic: 'clock' },
];
const ACTS = [['l', '왼쪽'], ['r', '오른쪽'], ['act', '드리프트'], ['fire', '메인 에너지'], ['up', '서브 에너지'], ['jump', '점프']];
const DEF = { l: ['KeyA', 'ArrowLeft'], r: ['KeyD', 'ArrowRight'], act: ['ShiftLeft', 'ShiftRight'], fire: ['KeyW', 'ArrowUp'], up: ['KeyE', 'ArrowDown'], jump: ['Space', null] };
const SET = { volume: 0.8, muted: false, quality: 'auto', fps: 60, speedFx: 1, auto: true };

// ---------- 저장 ----------
const read = () => { try { return JSON.parse(localStorage.getItem('energy.save')) || {}; } catch { return {}; } };
const S = Object.assign({ car: 'volt', map: 'energy', way: 'race', rivals: 3, best: {}, seen: false }, read()); S.set = { ...SET, ...S.set }; S.keys = { ...structuredClone(DEF), ...S.keys };
const save = () => { try { localStorage.setItem('energy.save', JSON.stringify(S)); } catch {} };
const map = () => MAPS.find((m) => m.id === S.map) || MAPS[0], way = () => WAYS.find((w) => w.id === S.way) || WAYS[0], car = () => carOf(S.car);
const applyKeys = () => { for (const k in P.KEYS) delete P.KEYS[k]; for (const [a, L] of Object.entries(S.keys)) for (const c of L) if (c) P.KEYS[c] = a; };
const best = (id, c = S.car) => S.best[id]?.[c], bestOf = (id) => Object.entries(S.best[id] || {}).map(([c, r]) => ({ car: c, ...r })).sort((a, b) => a.time - b.time)[0];
const clock = (t) => t == null ? '없음' : `${Math.floor(t / 60)}:${(t % 60).toFixed(2).padStart(5, '0')}`;
applyKeys(); P.setPrefs(S.set);

// ---------- 공용 조각 ----------
const kbd = (t) => `<kbd>${t}</kbd>`, pic = (id) => `lab/img/${id}.jpg`;
const btn = (act, label, { cls = '', ic = '', sub = '', key = '' } = {}) => `<button class="b ${cls}" data-act="${act}">${ic ? icon(ic, 18) : ''}<span><b>${label}</b>${sub ? `<small>${sub}</small>` : ''}</span>${key ? kbd(key) : ''}</button>`;
const top = () => `<header class="top"><button class="logo" data-act="home" aria-label="홈"><i>${icon('bolt', 26)}</i><span><b>에너지 드리프트</b><small>ENERGY DRIFT</small></span></button>
  <nav>${[['settings', 'settings', '설정'], ['controls', 'keyboard', '조작법'], ['mute', S.set.muted ? 'mute' : 'sound', S.set.muted ? '소리 켜기' : '소리 끄기']].map(([a, i, t]) => `<button class="ico" data-act="${a}" title="${t}" aria-label="${t}">${icon(i, 18)}</button>`).join('')}</nav></header>`;
const foot = (back = true) => `<footer class="foot"><a href="./">트랜스폼 레이서로 가기</a><span>${kbd('↑↓←→')} 고르기 ${kbd('Enter')} 확인${back ? ` ${kbd('Esc')} 뒤로` : ''}</span></footer>`;
const flow = (n) => `<div class="flow">${['방식', '맵', '출발'].map((t, i) => `<button ${i < 2 ? `data-act="${['way', 'map'][i]}"` : 'disabled'} class="${i === n ? 'on' : ''}">${i < n ? icon('check', 13) : i === 2 ? icon('flag', 13) : `<b>${i + 1}</b>`}${t}</button>`).join('<i>›</i>')}</div>`;
const head = (t, sub = '') => `<div class="head"><h2>${t}</h2>${sub ? `<p>${sub}</p>` : ''}</div>`;
const bars = (c) => `<dl class="bars" style="--c:${c.color}">${Object.entries(c.bars).map(([k, v]) => `<dt>${k}</dt><dd>${[1, 2, 3, 4, 5].map((i) => `<i class="${i <= v ? 'on' : ''}"></i>`).join('')}</dd>`).join('')}</dl>`;
const stars = (n) => `<em class="stars">${icon('star', 12)} ${n}</em>`;

// 코스 모양: 길을 한 번만 계산해 두고 그림과 미니맵에 같이 씀
const shapes = {};
function shape(id) {
  if (shapes[id]) return shapes[id]; const q = MAPS.find((m) => m.id === id).m, t = q.net ? q.net() : makeTrack(q.track), L = (t.net?.roads || [t]).map((r) => { const n = Math.ceil(r.length / 14), o = []; for (let i = 0; i <= n; i++) { const p = r.frame(r.length * i / n).p; o.push([p.x, p.z]); } return o; });
  const all = L.flat(), lo = [0, 1].map((k) => Math.min(...all.map((p) => p[k]))), hi = [0, 1].map((k) => Math.max(...all.map((p) => p[k])));
  return shapes[id] = { L, lo, hi, km: t.length / 1000, ways: new Set((t.net?.roads || []).filter((r) => r.route).map((r) => r.route.id)).size };
}
function outline(id) { const { L, lo, hi } = shape(id), w = Math.max(hi[0] - lo[0], hi[1] - lo[1]) * 0.06; return `<svg class="outline" viewBox="${lo[0] - w} ${lo[1] - w} ${hi[0] - lo[0] + 2 * w} ${hi[1] - lo[1] + 2 * w}" aria-hidden="true">${L.map((l, i) => `<polyline class="${i ? 'side' : ''}" points="${l.map((p) => p.map((v) => v.toFixed(0)).join()).join(' ')}"/>`).join('')}<circle cx="${L[0][0][0]}" cy="${L[0][0][1]}" r="${w * 0.45}"/></svg>`; }

// ---------- 화면 ----------
let page = 'home', room = null, raf = 0, last = 0, pull = 0, grab = null, waiting = null, tab = 0;
const PAGES = {
  home: () => `${top()}<section class="stage hero"><div class="who" style="--c:${car().color}"><em>${car().kind}</em><h1>${car().name}</h1><p>${car().line}</p>
    <button class="play" data-act="way" autofocus><span><b>플레이</b><small>${map().name} · ${way().name}</small></span>${icon('play', 26)}</button></div></section>
    <div class="tiles">${[['garage', 'car', '차고', `${CARS.length}대 · 레벨 미리 보기`], ['map', 'map', '맵', `${MAPS.length}개 코스`], ['records', 'trophy', '내 기록', Object.keys(S.best).length ? `${Object.keys(S.best).length}개 맵 완주` : '아직 기록이 없어요'], ['controls', 'keyboard', '조작법', '두 가지 에너지 쓰는 법'], ['settings', 'settings', '설정', '소리 · 화면 · 조작키']].map(([a, i, t, s]) => `<button data-act="${a}">${icon(i, 20)}<span><b>${t}</b><small>${s}</small></span></button>`).join('')}</div>${foot(false)}`,
  garage: () => `${top()}${head('차고', '고른 차는 바로 저장돼요')}<div class="two garage"><div class="list" role="radiogroup" aria-label="차 고르기">${CARS.map((c) => `<button class="card carcard" role="radio" aria-checked="${c.id === S.car}" data-act="car" data-v="${c.id}" style="--c:${c.color}"><span><em>${c.kind}</em><b>${c.name}</b><small>${c.line}</small></span>${c.id === S.car ? `<i class="tick">${icon('check', 14)}</i>` : ''}</button>`).join('')}<div class="panel">${bars(car())}</div></div>
    <section class="stage"><p class="lvl">레벨 <b id="roomLv">1</b></p></section></div><div class="foot2">${btn('back', '뒤로', { key: 'Esc' })}<span>레벨은 레이스마다 1에서 시작하고, 서브 에너지를 다 채우면 올라가요</span>${btn('way', '플레이', { cls: 'red' })}</div>${foot()}`,
  way: () => `${top()}${flow(0)}${head('레이스 방식', `${icon('car', 14)} ${car().name} · ${map().name}`)}<div class="two"><div class="list ways" role="radiogroup" aria-label="방식">${WAYS.map((w) => `<button class="card pic" role="radio" aria-checked="${w.id === S.way}" data-act="pickWay" data-v="${w.id}"><img src="${pic(w.img)}" alt=""><span><b>${w.name}</b><small>${w.sub}</small></span>${w.id === S.way ? `<i class="tick">${icon('check', 14)}</i>` : ''}</button>`).join('')}</div>
    <section class="panel info"><div class="shot"><img src="${pic(way().img)}" alt=""></div><h3>${way().name}</h3><p>${way().text}</p>${S.way === 'race' ? `<div class="row"><span>상대 차</span>${seg('rivals', [[1, '1대'], [2, '2대'], [3, '3대']], S.rivals)}</div>` : ''}</section></div><div class="foot2">${btn('home', '홈', { key: 'Esc' })}${btn('map', '다음: 맵 고르기', { cls: 'red', key: 'Enter' })}</div>${foot()}`,
  map: () => { const m = map(), s = shape(m.id), b = best(m.id), t = bestOf(m.id); return `${top()}${flow(1)}${head('맵 고르기', `${icon('car', 14)} ${car().name} · ${way().name}`)}<div class="two"><div class="list" role="radiogroup" aria-label="맵">${MAPS.map((q) => `<button class="card pic mapcard" role="radio" aria-checked="${q.id === m.id}" data-act="pickMap" data-v="${q.id}"><img src="${pic(q.id)}" alt=""><span><b>${q.name} ${stars(q.star)}</b><small>${shape(q.id).km.toFixed(1)} km</small><small class="gold">${bestOf(q.id) ? '최고 ' + clock(bestOf(q.id).time) : '첫 기록에 도전'}</small></span></button>`).join('')}</div>
    <section class="panel info"><div class="shot"><img src="${pic(m.id)}" alt=""><em class="chip">${stars(m.star)} ${m.tag}</em>${outline(m.id)}</div><h3>${m.name}</h3><p>${m.text}</p><div class="stats">${[['길이', s.km.toFixed(1) + ' km'], ['갈림길', s.ways ? s.ways + '곳' : '없음'], [`내 기록 · ${car().name}`, clock(b?.time)], ['내 맵 최고', clock(t?.time)]].map(([a, v]) => `<div><small>${a}</small><b class="${v === '없음' ? 'none' : ''}">${v}</b></div>`).join('')}</div></section></div>
    <div class="foot2">${btn('way', '방식', { key: 'Esc' })}<div class="now" style="--c:${car().color}"><span><small>지금 탈 차</small><b>${car().name}</b></span>${btn('garage', '차고에서 바꾸기', { key: 'C' })}</div>${btn('go', '출발!', { cls: 'red', key: 'Enter' })}</div>${foot()}`; },
  records: () => `${top()}<div class="bar2">${head('내 기록')}${btn('back', '뒤로', { key: 'Esc' })}</div><div class="panel grow recs">${MAPS.map((m) => { const L = Object.entries(S.best[m.id] || {}).sort((a, b) => a[1].time - b[1].time); return `<article><div class="shot"><img src="${pic(m.id)}" alt="">${outline(m.id)}</div><h3>${m.name}</h3>${L.length ? L.map(([c, r], i) => `<div class="rec" style="--c:${carOf(c).color}"><b>${carOf(c).name}</b><strong>${clock(r.time)}</strong><small>최고 ${r.top} km/h · 레벨 ${r.lv}${r.wins ? ` · 1등 ${r.wins}번` : ''}</small></div>`).join('') : '<p>아직 이 맵을 달리지 않았어요</p>'}${btn('race', '이 맵 달리기', { ic: 'flag' }).replace('data-act', `data-v="${m.id}" data-act`)}</article>`; }).join('')}</div>${foot()}`,
  controls: () => `${top()}<div class="bar2">${head('조작법')}${btn('back', '뒤로', { key: 'Esc' })}</div><div class="panel grow">${guide()}</div>${foot()}`,
  settings: () => `${top()}<div class="bar2">${head('설정')}${btn('back', '뒤로', { key: 'Esc' })}</div><div class="panel grow">${settings()}</div>${foot()}`,
};
const K = (a) => kbd(P.keyName(a));
const guide = () => `<div class="guide"><div><h4>운전</h4>${[[K('l') + K('r'), '방향 바꾸기', '속도는 저절로 붙어요'], [K('act'), '드리프트', '누른 채 방향을 꺾으면 미끄러져요. 놓으면 다시 바로 잡혀요'], [K('l') + '→' + K('r'), '방향 넘기기', '미끄러지는 중에 반대로 꺾으면 그대로 반대쪽 드리프트로 이어져요'], [K('jump'), '점프', '메인 에너지를 조금 써서 뛰어요. 길게 누르면 더 높이 떠요']].map(how).join('')}</div>
  <div><h4>두 가지 에너지</h4>${[[K('act'), '모으기', '드리프트를 깊게, 오래 할수록 메인 에너지가 많이 차요'], [K('fire'), '메인 에너지', '누르고 있는 동안 가속해요. 쓴 만큼 서브 에너지가 차요'], [K('up'), '서브 에너지', '누르고 있으면 훨씬 세게 가속해요'], [K('up') + '톡', '레벨 업', '서브가 가득 찼을 때 톡 누르면 차가 바뀌고 평소 속도가 올라가요']].map(how).join('')}</div>
  <div><h4>레이스 중</h4>${[[kbd('R'), '처음부터 다시', ''], [kbd('Esc'), '메뉴', '달리던 것이 멈춰요'], [kbd('N'), '소리 켜기 · 끄기', '']].map(how).join('')}${page === 'controls' ? btn('keys', '조작키 바꾸기', { ic: 'keyboard' }) : ''}</div></div>`;
const how = ([k, t, s]) => `<div class="how2"><span>${k}</span><div><b>${t}</b>${s ? `<small>${s}</small>` : ''}</div></div>`;
function seg(id, L, now) { return `<div class="seg" role="radiogroup">${L.map(([v, t]) => `<button role="radio" aria-checked="${v === now}" data-act="set" data-k="${id}" data-v='${JSON.stringify(v)}'>${t}</button>`).join('')}</div>`; }
const line = (t, s, c) => `<div class="opt"><div><b>${t}</b><small>${s}</small></div>${c}</div>`, onoff = [[true, '켬'], [false, '끔']];
const settings = () => `<div class="tabs" role="tablist">${['소리 · 화면', '조작키'].map((t, i) => `<button role="tab" aria-selected="${i === tab}" data-act="tab" data-v="${i}">${t}</button>`).join('')}</div>${tab ? `<div class="keys"><p>바꿀 칸을 누르고 새 키를 누르세요. 다른 곳에 쓰던 키면 서로 바뀌어요.</p>${ACTS.map(([a, t]) => `<div class="opt"><b>${t}</b><div>${[0, 1].map((i) => `<button class="key ${waiting?.a === a && waiting.i === i ? 'wait' : ''}" data-act="key" data-v="${a}" data-i="${i}">${waiting?.a === a && waiting.i === i ? '누르세요…' : S.keys[a][i] ? P.codeName(S.keys[a][i]) : '없음'}</button>`).join('')}</div></div>`).join('')}${btn('keyReset', '처음 키로 되돌리기', { ic: 'restart' })}</div>` : `<div class="opts">${[
    line('전체 소리 크기', '게임의 모든 소리', `<label class="range"><input type="range" min="0" max="100" step="5" value="${S.set.volume * 100}" data-range="volume" aria-label="전체 소리 크기"><output>${Math.round(S.set.volume * 100)}%</output></label>`), line('소리', '레이스 중에는 N 키', seg('muted', [[false, '켬'], [true, '끔']], S.set.muted)),
    line('그래픽', '자동은 느려지면 선명도를 조금 낮춰요', seg('quality', [['auto', '자동'], ['low', '낮음'], ['mid', '보통'], ['high', '높음']], S.set.quality)), line('프레임 제한', '낮추면 컴퓨터가 덜 뜨거워져요', seg('fps', [[30, '30'], [60, '60'], [0, '제한 없음']], S.set.fps)),
    line('속도감 효과', '바람 줄기와 화면 번짐 · 다음 레이스부터', seg('speedFx', [[0, '끔'], [0.5, '약하게'], [1, '보통']], S.set.speedFx)), line('자동 일시정지', '다른 창으로 가면 멈춰요', seg('auto', onoff, S.set.auto))].join('')}</div>`}`;

const STAGE = { home: 1, garage: 1 };
function show(p = page, focus = true) {
  const keep = document.activeElement?.dataset, hold = keep?.act && !focus ? `[data-act="${keep.act}"]${keep.v != null ? `[data-v='${keep.v}']` : ''}${keep.k ? `[data-k="${keep.k}"]` : ''}` : '', y = $('.list', ui)?.scrollTop, moved = p !== page; page = p; ui.className = 'p-' + p; ui.innerHTML = PAGES[p](); over.innerHTML = ''; hud.hidden = true; document.title = '에너지 드리프트';
  if (!moved && y) $('.list', ui).scrollTop = y; (hold && $(hold, ui) || $(".play", ui) || $(".red", ui) || $("[data-act=back]", ui))?.focus({ preventScroll: true });
  if (STAGE[p]) { const fresh = !room; room ||= new Garage(P.renderer, S.car, null, true); if (!fresh && room.id !== S.car) room.load(S.car); if (!raf) { last = performance.now(); raf = requestAnimationFrame(loop); } } else leave();
}
function leave() { cancelAnimationFrame(raf); raf = 0; room?.dispose(); room = null; P.renderer.domElement.style.clipPath = 'inset(100%)'; }
function loop(now) {
  raf = requestAnimationFrame(loop); const gap = now - last; if (S.set.fps && gap < 1000 / S.set.fps - 2) return; last = now; const el = $('.stage', ui); if (!el || !room || document.hidden) return; const r = el.getBoundingClientRect(), wide = page === 'home' && r.width > 760;
  const b = wide ? [r.x + r.width * 0.36, r.y, r.width * 0.62, r.height] : page === 'home' ? [r.x, r.y, r.width, r.height * 0.56] : [r.x, r.y, r.width, r.height]; P.renderer.domElement.style.clipPath = `inset(${r.top}px ${innerWidth - r.right}px ${innerHeight - r.bottom}px ${r.left}px round 8px)`;
  if (page === "home") room.t = 0.4; room.frame(Math.min(0.05, gap / 1000), b, pull); pull = 0; const l = $('#roomLv'); if (l && l.textContent != room.lv) l.textContent = room.lv;
}
addEventListener('pointerdown', (e) => { if (e.target.closest('.stage') && !e.target.closest('button')) grab = e.clientX; }); addEventListener('pointermove', (e) => { if (grab != null) { pull += e.clientX - grab; grab = e.clientX; } }); for (const n of ['pointerup', 'pointercancel']) addEventListener(n, () => { grab = null; });

// ---------- 달리기 ----------
const race = () => { leave(); P.start(map().m, { car: S.car, race: S.way === 'race', rivals: S.rivals }); };
const quit = (p) => { P.stop(); hud.classList.remove('calm'); show(p); };
let mini = null, tick = 0;
Object.assign(P.hooks, {
  load() { P.renderer.domElement.style.clipPath = ''; hud.hidden = true; over.innerHTML = ''; ui.className = 'p-load'; ui.innerHTML = `<div class="load2" style="background-image:url(${pic(S.map)})"><div><h2>${map().name}</h2><p>${car().name} · ${way().name}</p><i></i><small>코스를 만드는 중이에요</small></div></div>`; },
  ready() {
    ui.innerHTML = ''; ui.className = ''; draw0(); $('#order').hidden = S.way !== 'race'; $('#hBest').textContent = best(S.map) ? `내 최고 ${clock(best(S.map).time)}` : '첫 기록에 도전';
    if (S.seen) return P.go(); over.innerHTML = `<div class="veil"><section class="sheet2 panel"><h2>달리기 전에</h2>${P.coarse ? touchGuide : guide()}<div class="acts">${btn('first', '출발!', { cls: 'red', key: P.coarse ? '' : 'Enter' })}</div></section></div>`; $('[data-act=first]').focus();
  },
  run() { ui.innerHTML = ''; over.innerHTML = ''; document.activeElement?.blur(); }, esc() { if (over.innerHTML && !P.isPaused()) return; P.isPaused() ? resume() : pause(); }, again() { if (P.G && P.G.state !== 'ready') race(); }, done, muted() { S.set.muted = P.prefs.muted; save(); },
  frame(G, dt) { if ((tick += dt) < 0.1) return; tick = 0; drawMini(G); order(G); hud.classList.toggle('calm', !!over.firstChild && !P.isPaused()); },
});
const touchGuide = `<div class="guide"><div>${[['◀ ▶', '방향 바꾸기', '속도는 저절로 붙어요'], ['드리프트', '모으기', '누른 채 방향을 꺾으면 미끄러지며 메인 에너지가 차요'], ['가속', '메인 에너지', '누르는 동안 가속하고, 쓴 만큼 서브가 차요'], ['순간 가속', '서브 에너지', '꾹 누르면 세게 가속, 가득 찼을 때 톡 누르면 레벨 업']].map(([k, ...r]) => how([`<em>${k}</em>`, ...r])).join('')}</div></div>`;
$('#bMenu').innerHTML = `${icon('menu', 18)}<b>메뉴</b>${kbd('Esc')}`; $('#bMenu').onclick = () => P.hooks.esc();
function draw0() { const { L, lo, hi } = shape(S.map), c = document.createElement('canvas'), N = 392, k = (N - 56) / Math.max(hi[0] - lo[0], hi[1] - lo[1]), at = ([x, z]) => [(x - (lo[0] + hi[0]) / 2) * k + N / 2, (z - (lo[1] + hi[1]) / 2) * k + N / 2]; c.width = c.height = N; const g = c.getContext('2d'); g.lineJoin = g.lineCap = 'round'; for (const [w, col] of [[15, '#0f1114'], [8, null]]) L.forEach((l, i) => { g.lineWidth = i ? w * 0.7 : w; g.strokeStyle = col || (i ? '#8b939d' : '#f3f1ee'); g.beginPath(); l.forEach((p) => g.lineTo(...at(p))); g.stroke(); }); mini = { c, at }; }
function drawMini(G) { const g = $('#mini').getContext('2d'); g.clearRect(0, 0, 392, 392); g.drawImage(mini.c, 0, 0); for (const [c, v, r] of [...(G.rivals?.list || []).map((R) => [R.car.color, R.player.view.pos, 9]), ['#e8403c', G.player.view.pos, 13]]) { const [x, y] = mini.at([v.x, v.z]); g.fillStyle = c; g.strokeStyle = '#fff'; g.lineWidth = r > 9 ? 5 : 2; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.stroke(); } }
function order(G) { if (!G.rivals) return; const prog = (g) => g.track.map?.(g.st.s) ?? g.st.s, me = prog(G), h = G.rivals.all.slice().sort((a, b) => (a.end ?? 1e6 - prog(a)) - (b.end ?? 1e6 - prog(b))).map((g, i) => { const d = (prog(g) - me) / Math.max(30, G.st.v) / P.PACE; return `<li class="${g === G ? 'me' : ''}" style="--c:${g.car.color}"><b>${i + 1}</b><span>${g === G ? '나' : g.name}</span><em>Lv.${g.lv}</em><i>${g === G ? '' : g.end ? '도착' : (d > 0 ? '−' : '+') + Math.abs(d).toFixed(1)}</i></li>`; }).join(''), o = $('#order'); if (o.innerHTML !== h) o.innerHTML = h; }

// ---------- 일시정지와 결과 ----------
const info = (L) => `<div class="stats">${L.map(([a, v]) => `<div><small>${a}</small><b>${v}</b></div>`).join('')}</div>`;
function pause() {
  const G = P.G; if (!G || G.state === 'done' || G.state === 'ready') return; P.pause(true); const now = (G.t / P.PACE);
  over.innerHTML = `<div class="veil"><section class="sheet2 panel"><h2>일시정지</h2>${info([['맵', G.mode.name], ['차', G.car.name], ['레벨', G.lv], ['시간', G.state === 'grid' ? '출발 전' : clock(now)], [G.rivals ? '순위' : '방식', G.rivals ? `${G.rivals.place()} / ${G.rivals.all.length}` : '타임 어택'], ['내 최고 기록', clock(best(S.map)?.time)]])}
    <div class="menu2">${btn('resume', '계속하기', { cls: 'red wide', ic: 'play', sub: '레이스로 돌아가기', key: 'Esc' })}${[['restart', 'restart', '다시 시작', '출발선부터 새로'], ['pSettings', 'settings', '설정', '소리 · 화면 · 조작키'], ['pControls', 'help', '조작법', '에너지 쓰는 법'], ['garage', 'car', '차 바꾸기', '다른 차로 달리기'], ['map', 'map', '맵 바꾸기', '다른 코스 고르기'], ['home', 'home', '홈으로', '레이스 나가기']].map(([a, i, t, s]) => btn(a, t, { ic: i, sub: s })).join('')}</div></section></div>`; $('[data-act=resume]').focus();
}
function resume() { over.innerHTML = ''; waiting = null; P.pause(false); }
function sub(kind, focus = true) { const a = document.activeElement?.dataset, hold = a?.act && !focus ? `#over [data-act="${a.act}"]${a.v != null ? `[data-v='${a.v}']` : ''}${a.k ? `[data-k="${a.k}"]` : ''}${a.i ? `[data-i="${a.i}"]` : ''}` : ''; over.innerHTML = `<div class="veil"><section class="sheet2 panel" data-sub="${kind}"><div class="bar2"><h2>${kind === 'settings' ? '설정' : '조작법'}</h2>${btn('pause', '뒤로', { key: 'Esc' })}</div>${kind === 'settings' ? settings() : P.coarse ? touchGuide : guide()}</section></div>`; (hold && $(hold) || $('[data-act=pause]')).focus(); }
function done(G) {
  const r = G.result, old = best(S.map), rec = !old || r.time < old.time, b = (S.best[S.map] ||= {}), won = (old?.wins || 0) + (G.rivals && r.place === 1 ? 1 : 0); b[S.car] = rec ? { time: r.time, top: r.top, lv: r.lv, wins: won } : { ...old, wins: won }; save();
  const nx = MAPS[(MAPS.indexOf(map()) + 1) % MAPS.length], d = old && r.time - old.time;
  over.innerHTML = `<div class="veil end"><section class="sheet2 panel res"><header><small>${map().name} · ${car().name}</small><h2>${G.rivals ? `${r.place}등` : rec && old ? '새 기록!' : '완주!'}</h2></header>
    <div class="time ${rec && old ? 'new' : ''}"><b>${clock(r.time)}</b><span>${!old ? '이 차의 첫 기록이에요' : rec ? `최고 기록을 ${(-d).toFixed(2)}초 줄였어요` : `최고 기록 ${clock(old.time)}보다 ${d.toFixed(2)}초 늦어요`}</span></div>${G.rivals ? '<ol id="board"></ol>' : ''}
    ${info([['평균 속도', r.avg + ' km/h'], ['최고 속도', r.top + ' km/h'], ['차 레벨', r.lv], ['벽에 닿음', r.hits + '번']])}<div class="acts">${btn('restart', '다시 하기', { cls: 'red', ic: 'restart', key: 'Enter' })}${btn('next', `다음 맵: ${nx.name}`, { ic: 'arrowRight' })}</div><div class="acts small">${btn('garage', '차 바꾸기', { ic: 'car' })}${btn('map', '맵 고르기', { ic: 'map' })}${btn('home', '홈으로', { ic: 'home' })}</div></section></div>`; if (G.rivals) G.rivals.html = ''; $('[data-act=restart]').focus({ preventScroll: true });
}

// ---------- 누르기 ----------
const inRace = () => !!P.G;
const go = (p) => { from = page; inRace() ? quit(p) : show(p); }; let from = 'home';
const DO = {
  home: () => go('home'), garage: () => go('garage'), way: () => go('way'), map: () => go('map'), records: () => go('records'), controls: () => go('controls'), settings: () => { tab = 0; go('settings'); }, keys: () => { tab = 1; go('settings'); },
  back: () => show(page === 'garage' && from === 'map' ? 'map' : page === 'map' ? 'way' : 'home'), go: race, race: (v) => { S.map = v; save(); show('way'); }, first: () => { S.seen = true; save(); P.go(); }, resume, pause, restart: race, next: () => { S.map = MAPS[(MAPS.indexOf(map()) + 1) % MAPS.length].id; save(); race(); },
  pSettings: () => { tab = 0; sub('settings'); }, pControls: () => sub('controls'), mute: () => { S.set.muted = !S.set.muted; change(); },
  car: (v) => { S.car = v; save(); show(page, false); }, pickWay: (v) => { if (S.way === v) return show('map'); S.way = v; save(); show(page, false); }, pickMap: (v) => { if (S.map === v) return race(); S.map = v; save(); show(page, false); },
  set: (v, e) => { const k = e.dataset.k; v = JSON.parse(v); if (k === 'rivals') { S.rivals = v; save(); return show(page, false); } S.set[k] = v; change(); }, tab: (v) => { tab = +v; waiting = null; again(); }, key: (v, e) => { waiting = { a: v, i: +e.dataset.i }; again(); }, keyReset: () => { S.keys = structuredClone(DEF); applyKeys(); save(); again(); },
};
const again = () => { const k = $('[data-sub]', over)?.dataset.sub; k ? sub(k, false) : show(page, false); };
const change = () => { P.setPrefs(S.set); save(); again(); };
document.addEventListener('click', (e) => { const b = e.target.closest('[data-act]'); if (b && !b.disabled) DO[b.dataset.act]?.(b.dataset.v, b); });
document.addEventListener('input', (e) => { const k = e.target.dataset.range; if (!k) return; S.set[k] = e.target.value / 100; e.target.nextElementSibling.textContent = e.target.value + '%'; P.setPrefs(S.set); save(); });
document.addEventListener('keydown', (e) => {
  if (waiting) { e.preventDefault(); e.stopImmediatePropagation(); if (e.code !== 'Escape' && !['KeyR', 'KeyN', 'Enter'].includes(e.code)) { const { a, i } = waiting, c = e.code || (e.key === 'Shift' ? 'ShiftLeft' : ''); if (!c) return; for (const L of Object.values(S.keys)) { const j = L.indexOf(c); if (j >= 0) L[j] = S.keys[a][i]; } S.keys[a][i] = c; applyKeys(); save(); } waiting = null; return again(); }
  const root = over.firstChild ? over : ui; if (!root.firstChild || (inRace() && !over.firstChild)) return;
  if (e.code === 'Escape' && $('[data-sub]', over)) { e.stopImmediatePropagation(); return pause(); }
  if (!inRace()) { if (e.code === 'Escape' || (e.code === 'Backspace' && !/INPUT/.test(e.target.tagName))) { e.preventDefault(); return page !== 'home' && DO.back(); } if (e.code === 'KeyC' && page === 'map') return DO.garage(); if (e.code === 'KeyN') return DO.mute(); }
  if (e.target.type === 'range' && /Left|Right/.test(e.code)) return; const way = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.code];
  if (way) { e.preventDefault(); move(root, way); } else if (e.code === 'Enter' && !document.activeElement?.closest?.('button,a')) { e.preventDefault(); $('.red', root)?.click(); } else if (e.code === 'Enter') e.stopImmediatePropagation();
}, true);
/** 화살표: 그 방향에서 가장 가까운 것으로. 고르는 카드는 지나가면 바로 골라짐 */
function move(root, [dx, dy]) {
  const L = [...root.querySelectorAll('button:not(:disabled),input,a')].filter((b) => b.offsetParent), now = L.includes(document.activeElement) ? document.activeElement : null; if (!now) return L[0]?.focus(); const c = (b) => { const r = b.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2, r]; }, [x, y, r] = c(now);
  const to = L.filter((b) => b !== now).map((b) => { const [u, v, q] = c(b), a = dx ? (u - x) * dx : (v - y) * dy, s = dx ? Math.max(0, q.top - r.bottom, r.top - q.bottom) : Math.max(0, q.left - r.right, r.left - q.right); return { b, a, d: a + s * 4 + (dx ? Math.abs(v - y) : Math.abs(u - x)) * 0.3 }; }).filter((q) => q.a > 6).sort((a, b) => a.d - b.d)[0]?.b; if (!to) return; to.focus(); if (/^(car|pickWay|pickMap)$/.test(to.dataset.act) && to.getAttribute('aria-checked') !== 'true') to.click();
}
addEventListener('blur', () => { if (S.set.auto && P.G && !P.isPaused() && !P.G.auto) pause(); });
addEventListener('resize', () => { if (P.coarse) document.body.classList.toggle('tall', innerHeight > innerWidth); }); document.body.classList.toggle('hand', P.coarse);

/** 시험용 */
window.lab = { MODES: MAPS.map((m) => m.m), start: P.start, frame: P.frame, run: P.run, get G() { return P.G; }, get room() { return room; } }; window.app = { S, show, DO, P, get page() { return page; } };
show('home');
