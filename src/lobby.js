import { designB, designIcon, iconLabel } from './ui/icons.js';
import { t as translateText, canonicalCarName, displayCarName, formatNumber } from './i18n.js';
// 온라인 멀티플레이 로비 (방 만들기 · 코드로 참가 · 차/맵 고르기 · 준비 · 채팅 · 출발)
//   openLobby({ map, car, join, room, host, onClose })
//     join: 초대 링크(?join=CODE)로 들어왔을 때 그 코드 → 바로 참가 시도
//     room + host: 레이스가 끝나고 "로비로" 눌렀을 때 같은 방 코드로 다시 열기 (host=true면 방장으로)
//   방장이 "출발"을 누르면 모두 ?map=..&car=..&room=CODE&host=1|0&name=..&mode=race 로 이동 → netRace.js가 이어받음
// 연결 방식 설명은 net.js 위쪽 주석 참고
import { createHub, joinHub, probePeer, racePeerId, lobbyPeerId, makeCode, normCode, validCode, myPid, getNick, setNick, randomNick, cleanNick, saveRoomInfo, inviteUrl, loadPeerLib, NET_VERSION } from './net.js';
import { isCarUnlocked, carUnlockLevel, carPrice, canBuyCar } from './unlocks.js'; // 안 가진 차는 못 고름 (upgradeD2: 가진 차 기준, 🔒 Lv.N · ⬡ 가격)
import { currencyIcon } from './metaUI.js'; // 재화 아이콘 SVG (색이 안에 있음)
import { loadCarThumbs, thumbUrl } from './carThumbs.js'; // 차 고르기 칸의 진짜 차 사진 (홈 화면과 같은 사진, 저장돼 있으면 바로)
import { loadMaps, loadRoster, sampleOutline, drawTrackThumb, getLast, setLast } from './gameData.js';
import { enterView, enterList, shareView, tabDirection } from './viewFx.js';

const MAX_PLAYERS = 8;
const lobbyLabel = (name, key) => {
  const label = translateText(key);
  return designB ? `${designIcon(name, '', 14)} ${iconLabel(label)}` : label;
};
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const lookColors = (look) => {
  if (typeof look === 'string') return [look, '#ffffff'];
  look = look || {};
  return [look.body || '#e8463a', look.accent || look.trim || '#ffffff'];
};
const STYLE_ICON = { f1: '🏎️', gt: '🚘', rally: '🚙', proto: '🏁', rocket: '🚀', buggy: '🛻' };

let current = null; // 한 번에 로비 하나만

export async function openLobby(opts = {}) {
  if (current) return current;
  injectCss();
  const api = { close };
  current = api;

  // ------------------------------------------------------------------ 데이터
  const [maps, roster] = await Promise.all([loadMaps(), loadRoster()]);
  let cars = [];
  try {
    cars = await roster.listCars();
  } catch {}
  if (!cars.length) cars = [{ id: 'f1', name: translateText("blaze"), tag: translateText("race_car_all_rounder"), look: '#e8463a' }];
  const carOf = (id) => cars.find((c) => c.id === id) || cars[0];
  let classes = [];
  try {
    classes = roster.listClasses ? await roster.listClasses() : [];
  } catch {}
  const classOf = (id) => classes.find((k) => k.id === id) || null;
  // 보여 줄 순서: A 레전드 → B 스포츠 → C 루키 (등급 없으면 원래 순서)
  const rank = (c) => { const i = classes.findIndex((k) => k.id === c.class); return i < 0 ? -1 : classes.length - i; };
  const carsShown = cars.slice().sort((a, b) => rank(b) - rank(a));
  const mapOf = (id) => maps.find((m) => m.id === id) || maps[0];
  const last = getLast();
  let carId = carOf(opts.car || last.car).id;
  let mapId = mapOf(opts.map || last.map).id;
  let nick = cleanNick(opts.name || getNick()) || ''; // (레이스에서 돌아올 땐 그때 쓰던 이름)
  const pid = myPid();
  const mapPts = {};
  maps.forEach((m) =>
    fetch(m.file)
      .then((r) => r.json())
      .then((d) => {
        mapPts[m.id] = { pts: sampleOutline(d, 8), laps: d.laps || 1 };
        renderMapThumbs();
      })
      .catch(() => {}),
  );

  // ------------------------------------------------------------------ 화면 틀
  const el = document.createElement('div');
  el.id = 'lobby';
  el.innerHTML = `
    <div class="lb-bg"></div>
    <div class="lb-top">
      <div class="lb-title"><span class="globe">${designIcon('globe', '🌐', 26)}</span><div><b>${translateText("online_multiplayer")}</b><small>${opts.room ? translateText("one_more_plate_in_the_same") : translateText("create_a_room_share_an_invitation")}</small></div></div>
      <button class="gm-btn small" data-act="close">${translateText("close_2")} <kbd>Esc</kbd></button>
    </div>
    <div class="lb-view" data-view="entry"></div>
    <div class="lb-view" data-view="busy"></div>
    <div class="lb-view" data-view="room"></div>
    <div class="lb-go"><div class="n"></div><small></small></div>`;
  const $ = (s, root = el) => root.querySelector(s);
  const views = Object.fromEntries([...el.querySelectorAll('.lb-view')].map((v) => [v.dataset.view, v]));
  let view = '';
  const show = (name) => {
    const previous = view;
    view = name;
    for (const [k, v] of Object.entries(views)) v.classList.toggle('on', k === name);
    if (previous && name !== previous) {
      enterView(views[name], tabDirection(['entry', 'busy', 'room'], previous, name), { distance: 16 });
      if (name === 'room') enterList(views.room.querySelectorAll('.lb-card'));
    }
  };
  // 게임 화면 위에 열렸으면 게임을 멈춤 (테스트용 paused와 같은 방식)
  const game = window.game && window.game.car ? window.game : null; // (홈 화면에선 window.game이 <canvas id=game>이라 car로 구분)
  const wasPaused = game && game.paused;
  if (game) game.paused = true;

  // ------------------------------------------------------------------ 1) 입장 화면
  views.entry.innerHTML = `
    <div class="lb-entry">
      <section class="lb-card lb-me">
        <h3>${translateText("my_info")}</h3>
        <label class="lb-field"><span>${translateText("nickname")}</span><input id="lbNick" maxlength="12" placeholder="${translateText("nickname_up_to_12_characters")}" autocomplete="off" spellcheck="false"></label>
        <div class="lb-field"><span>${translateText("my_car")}</span><div class="lb-cars" id="lbCars"></div></div>
      </section>
      <section class="lb-card lb-big create">
        <div class="ic">${designIcon('flag', '🏁', 26)}</div>
        <h3>${translateText("create_room")}</h3>
        <p>${translateText("there_is_a_room_code_send")}</p>
        <button class="gm-btn primary" data-act="create" data-coach="lobby.create">${translateText("create_room")} <kbd>Enter</kbd></button>
      </section>
      <section class="lb-card lb-big join">
        <div class="ic">${designIcon('key', '🔑', 26)}</div>
        <h3>${translateText("join_with_code")}</h3>
        <p>${translateText("enter_the_4_digit_room_code")}</p>
        <div class="lb-code-in"><input id="lbCode" maxlength="6" placeholder="K7Q2" autocomplete="off" spellcheck="false"><button class="gm-btn" data-act="join" data-coach="lobby.join">${translateText("join")}</button></div>
      </section>
      <p class="lb-err" id="lbErr"></p>
      <p class="lb-note">${translateText("even_if_it_s_not_the")}</p>
    </div>`;
  const nickIn = $('#lbNick');
  const codeIn = $('#lbCode');
  nickIn.value = nick;
  nickIn.addEventListener('input', () => {
    nick = cleanNick(nickIn.value);
    setNick(nick);
  });
  codeIn.addEventListener('input', () => (codeIn.value = normCode(codeIn.value)));
  codeIn.addEventListener('keydown', (e) => e.key === 'Enter' && (e.preventDefault(), startJoin(codeIn.value)));
  if (opts.join) codeIn.value = normCode(opts.join);

  // 차 사진 (2026-11-10 사용자 요청 "내 차도 좀 더 괜찮게"): 색 동그라미 대신 홈 화면과 같은 진짜 차 사진 카드
  const picHtml = (id) => {
    const url = thumbUrl(id);
    return url ? `<img src="${url}" alt="" draggable="false" data-pic="${esc(id)}">` : `<span class="ph" data-pic="${esc(id)}"></span>`;
  };
  // 안 가진 차 (unlocks.js isCarUnlocked = isCarOwned): 흐리게 + "🔒 Lv.N · ⬡ 가격"(레벨 전) 또는 "🔒 ⬡ 가격"(살 수 있음), 눌러도 안 골라짐
  const lockInfo = (id) => {
    let lv = 0, price = 0, buy = false;
    try { lv = carUnlockLevel(id) || 0; price = carPrice(id) || 0; buy = canBuyCar(id); } catch {}
    return { lv, price, buy, tip: buy ? translateText("you_can_buy_in_the_store", { v0: formatNumber(price) }) : lv ? translateText("you_can_buy_from_level_with", { v0: lv, v1: formatNumber(price) }) : translateText("it_s_a_car_that_doesn") };
  };
  const unlocked = (id) => {
    try {
      return isCarUnlocked(id) !== false;
    } catch {
      return true;
    }
  };
  const lockLv = (id) => {
    try {
      return carUnlockLevel(id) || 0;
    } catch {
      return 0;
    }
  };
  if (!unlocked(carId)) {
    const ok = carsShown.find((c) => unlocked(c.id)) || cars.find((c) => c.id === 'f1');
    if (ok) carId = ok.id;
  }
  function renderCarChips(box) {
    box.innerHTML = carsShown
      .map((c) => {
        const k = classOf(c.class);
        const tag = String(c.tag || '').split('·').pop().trim();
        if (!unlocked(c.id)) {
          const L = lockInfo(c.id);
          const price = L.price ? `${currencyIcon('pit', 12)} ${formatNumber(L.price)}` : '';
          return `<button class="lb-car locked" data-lockcar="${esc(c.id)}" aria-disabled="true" title="${esc(L.tip)}" aria-label="${esc(c.name + ' · ' + L.tip)}" style="--cc:${esc((k && k.color) || '#ffcf3f')};opacity:${L.buy ? '.72' : '.5'};cursor:not-allowed"><span class="pic" style="filter:grayscale(1) brightness(.6)">${picHtml(c.id)}${k ? `<i class="cl">${esc(k.id)}</i>` : ''}</span><b>${esc(c.name)}</b><small style="color:${L.buy ? '#ffc98a' : '#ffd27a'};display:inline-flex;align-items:center;gap:3px;white-space:nowrap">${designIcon('lock', '🔒', 13)} ${L.buy ? price || translateText("locked_3") : L.lv ? 'Lv.' + L.lv + (price ? ' · ' + price : '') : translateText("locked_3")}</small></button>`;
        }
        return `<button class="lb-car${c.id === carId ? ' on' : ''}" data-car="${esc(c.id)}" title="${esc(c.desc || c.tag || '')}" style="--cc:${esc((k && k.color) || '#ffcf3f')}"><span class="pic">${picHtml(c.id)}${k ? `<i class="cl">${esc(k.id)}</i>` : ''}<span class="chk">✓</span></span><b>${esc(c.name)}</b><small>${esc(tag)}</small></button>`;
      })
      .join('');
  }
  renderCarChips($('#lbCars'));
  // 사진이 준비되면 자리(반짝이는 칸)를 사진으로 바꿈
  const thumbJob = loadCarThumbs(cars, {
    first: carId,
    onThumb: (id, url) => {
      el.querySelectorAll(`[data-pic="${CSS.escape(id)}"]`).forEach((n) => {
        if (n.tagName === 'IMG') return void (n.src = url);
        const img = document.createElement('img');
        img.src = url;
        img.alt = '';
        img.draggable = false;
        img.dataset.pic = id;
        img.className = 'in';
        n.replaceWith(img);
      });
    },
  });
  thumbJob.done.catch((e) => console.warn(translateText("car_image"), e));
  el.addEventListener('click', (e) => {
    const lockedChip = e.target.closest('[data-lockcar]');
    if (lockedChip) {
      toastIn('🔒 ' + lockInfo(lockedChip.dataset.lockcar).tip);
      return;
    }
    const chip = e.target.closest('[data-car]');
    if (chip && unlocked(chip.dataset.car)) {
      carId = chip.dataset.car;
      setLast({ car: carId });
      el.querySelectorAll('[data-car]').forEach((b) => b.classList.toggle('on', b.dataset.car === carId));
      if (session) session.setMe({ car: carId });
      click();
    }
    const mp = e.target.closest('[data-map]');
    if (mp && session && session.isHost) {
      mapId = mp.dataset.map;
      session.setMap(mapId);
      click();
    }
    const act = e.target.closest('[data-act]');
    if (!act) return;
    const a = act.dataset.act;
    if (a === 'close') leaveOrClose();
    else if (a === 'create') startCreate();
    else if (a === 'join') startJoin(codeIn.value);
    else if (a === 'cancel') cancelBusy();
    else if (a === 'copyLink') copy(inviteUrl(session.code), act, translateText("link_copied"));
    else if (a === 'copyCode') copy(session.code, act, translateText("copied"));
    else if (a === 'share') shareLink();
    else if (a === 'ready') session && session.setMe({ ready: !session.me().ready });
    else if (a === 'go') session && session.go();
    else if (a === 'leave') leaveRoom();
    else if (a === 'bots') session && session.setBots(+act.dataset.n);
    else if (a === 'mode') session && session.setMode && session.setMode(act.dataset.m);
    else if (a === 'rename') renameMe();
    else if (a === 'kick') session && session.kick(act.dataset.pid);
  });

  // ------------------------------------------------------------------ 2) 연결 중 화면
  function busy(title, sub) {
    views.busy.innerHTML = `<div class="lb-busy"><div class="spin"></div><h2>${esc(title)}</h2><p id="lbBusySub">${esc(sub || '')}</p><button class="gm-btn" data-act="cancel">${translateText("cancel")}</button></div>`;
    show('busy');
  }
  const busySub = (t) => {
    const s = $('#lbBusySub');
    if (s) s.textContent = t;
  };
  let abort = null;
  function cancelBusy() {
    if (abort) abort.abort();
    abort = null;
    if (session) session.leave();
    session = null;
    show('entry');
  }
  const err = (t) => {
    show('entry');
    $('#lbErr').textContent = t || '';
  };
  const needNick = () => {
    if (!nick) {
      nick = randomNick();
      nickIn.value = nick;
      setNick(nick);
    }
  };

  // ------------------------------------------------------------------ 방 (방장 / 참가자 공통 인터페이스)
  let session = null;

  async function startCreate(fixedCode) {
    needNick();
    busy(translateText("making_a_room"), translateText("connecting_to_the_connected_server"));
    abort = new AbortController();
    const signal = abort.signal;
    try {
      await loadPeerLib();
      let s = null;
      for (let i = 0; i < 4 && !s; i++) {
        const code = fixedCode || makeCode();
        try {
          s = await hostSession(code, signal);
        } catch (e) {
          if (signal.aborted) return;
          if (fixedCode || e.type !== 'unavailable-id') throw e; // 우연히 같은 코드가 있으면 다른 코드로
        }
      }
      if (signal.aborted) return s && s.leave();
      session = s;
      enterRoom();
    } catch (e) {
      if (!signal.aborted) err(e.message || String(e));
    }
  }
  async function startJoin(raw, patient = false) {
    const code = normCode(raw);
    if (!validCode(code)) return err(translateText("the_room_code_is_4_digits"));
    needNick();
    if (!patient || view !== 'busy') busy(translateText("on_entering_the_room", { v0: code }), translateText("connecting_to_the_connected_server"));
    abort = new AbortController();
    const signal = abort.signal;
    try {
      const s = await clientSession(code, signal, patient);
      if (signal.aborted) return s.leave();
      session = s;
      enterRoom();
    } catch (e) {
      if (signal.aborted) return;
      // 방이 없으면: 혹시 레이스 중인지 확인 → 레이스 중이면 끝나고 로비가 다시 열릴 때까지 기다림
      if (e.type === 'not-found' && !patient) {
        busySub(translateText("i_m_checking_if_i_m"));
        if ((await probePeer(racePeerId(code))) && !signal.aborted) {
          busy(translateText("the_room_is_in_the_race", { v0: code }), translateText("after_the_race_is_over_the"));
          return startJoin(code, true);
        }
        if (signal.aborted) return;
      }
      err(e.message || String(e));
    }
  }

  // ---------- 방장
  async function hostSession(code, signal) {
    const players = new Map(); // pid → 선수 정보
    let bots = 0;
    let rematchLevel = null;
    if (opts.room && opts.host) {
      try {
        const saved = JSON.parse(sessionStorage.getItem('gimmick.lobbyRematch') || 'null');
        if (saved?.code === code) { bots = Math.max(0, Math.min(5, Number(saved.bots) || 0)); rematchLevel = saved.botLevel; }
      } catch {}
    }
    let mode = 'race'; // 'race' 스피드전 / 'item' 아이템전 (방장이 고름, 마지막 선택 기억)
    try {
      if (localStorage.getItem('gimmick.lobbyMode') === 'item') mode = 'item';
    } catch {}
    const chat = [];
    let going = false;
    const meInfo = () => ({ pid, name: nick, car: carId, carName: canonicalCarName(carOf(carId).name), look: carOf(carId).look, ready: true, host: true, ping: 0 });
    players.set(pid, meInfo());
    const s = {
      code,
      isHost: true,
      me: () => players.get(pid),
      players: () => [...players.values()],
      map: () => mapId,
      bots: () => bots,
      mode: () => mode,
      chat,
    };
    const state = () => ({ t: 'state', players: s.players(), map: mapId, bots, mode, code });
    const push = () => {
      hub.broadcast(state());
      renderRoom();
    };
    const sys = (text) => addChat({ sys: true, text });
    function addChat(m) {
      chat.push(m);
      if (chat.length > 60) chat.shift();
      hub.broadcast({ t: 'chat', ...m });
      renderChat();
    }
    const hub = await createHub(
      lobbyPeerId(code),
      {
        onJoin(p, link) {
          const h = link.hello || {};
          if (h.v !== NET_VERSION) return hub.kick(p, { t: 'reject', reason: translateText("the_game_version_is_different_please") });
          if (going) return hub.kick(p, { t: 'reject', reason: translateText("it_s_a_room_that_has") });
          if (!players.has(p) && players.size >= MAX_PLAYERS) return hub.kick(p, { t: 'reject', reason: translateText("the_room_is_full_up_to", { v0: MAX_PLAYERS }) });
          const c = carOf(h.car);
          const isNew = !players.has(p);
          players.set(p, { pid: p, name: cleanNick(h.name) || '손님', car: c.id, carName: canonicalCarName(c.name), look: c.look, ready: false, host: false, ping: 0, joinedAt: Date.now() });
          hub.send(p, { t: 'welcome', you: p, chat: chat.slice(-30) });
          if (isNew) sys(translateText("came_in", { v0: players.get(p).name })), joinSound();
          push();
        },
        onMessage(p, m) {
          const pl = players.get(p);
          if (!pl) return;
          if (m.t === 'set') {
            if (m.name != null) pl.name = cleanNick(m.name) || pl.name;
            if (m.car != null) {
              const c = carOf(m.car);
              Object.assign(pl, { car: c.id, carName: canonicalCarName(c.name), look: c.look });
            }
            if (m.ready != null) pl.ready = !!m.ready;
            if (m.ping != null) pl.ping = Math.round(+m.ping) || 0;
            push();
          } else if (m.t === 'chat') {
            const text = String(m.text || '').slice(0, 80).trim();
            if (text) addChat({ from: pl.name, pid: p, text });
          }
        },
        onLeave(p) {
          const pl = players.get(p);
          if (!pl || going) return;
          players.delete(p);
          sys(translateText("is_out", { v0: pl.name }));
          push();
        },
      },
      { signal, tries: 1 },
    );
    const keep = setInterval(() => !going && hub.broadcast(state()), 3000); // 핑 숫자 갱신
    Object.assign(s, {
      setMe(v) {
        Object.assign(players.get(pid), v.car ? { car: v.car, carName: canonicalCarName(carOf(v.car).name), look: carOf(v.car).look } : {}, v.name ? { name: v.name } : {});
        push();
      },
      setMap(id) {
        mapId = id;
        setLast({ map: id });
        for (const pl of players.values()) if (!pl.host) pl.ready = false; // 맵이 바뀌면 다시 준비
        sys(translateText("map_3", { v0: mapOf(id).title }));
        push();
      },
      setBots(n) {
        bots = Math.max(0, Math.min(7, n | 0));
        push();
      },
      setMode(m) {
        const next = m === 'item' ? 'item' : 'race';
        if (next === mode) return;
        mode = next;
        try {
          localStorage.setItem('gimmick.lobbyMode', mode);
        } catch {}
        sys(mode === 'item' ? translateText("race_method_power_up_lace") : translateText("race_method_classic_lace"));
        push();
      },
      kick(p) {
        const pl = players.get(p);
        if (!pl || pl.host) return;
        hub.kick(p, { t: 'reject', reason: translateText("the_manager_sent_it_out") });
        players.delete(p);
        sys(translateText("i_sent_out", { v0: pl.name }));
        push();
      },
      sendChat(text) {
        addChat({ from: nick, pid, text });
      },
      allReady: () => s.players().every((p) => p.ready),
      go() {
        if (going) return;
        if (!s.allReady()) {
          toastIn(translateText("all_you_have_to_do_to"));
          return;
        }
        going = true;
        const list = s.players().sort((a, b) => (a.host ? -1 : b.host ? 1 : (a.joinedAt || 0) - (b.joinedAt || 0)));
        list.forEach((p, i) => (p.slot = i));
        // 봇 실력도 방장 설정으로 통일 (사람마다 다르면 봇 움직임이 달라짐)
        let botLevel = 'normal';
        try {
          botLevel = (JSON.parse(localStorage.getItem('gimmick.settings') || '{}') || {}).botLevel || 'normal';
        } catch {}
        botLevel = rematchLevel || botLevel;
        const msg = { t: 'go', map: mapId, bots, botLevel, mode, players: list, code };
        hub.broadcast(msg);
        launch(msg, true);
        setTimeout(() => hub.close(), 2600); // 참가자가 'go'를 받을 시간을 주고 정리
      },
      leave() {
        clearInterval(keep);
        hub.close();
      },
    });
    return s;
  }

  // ---------- 참가자
  async function clientSession(code, signal, patient) {
    let st = { players: [], map: mapId, bots: 0 };
    const chat = [];
    let myPing = 0;
    let gone = false;
    const s = {
      code,
      isHost: false,
      me: () => st.players.find((p) => p.pid === pid) || { ready: false },
      players: () => st.players,
      map: () => st.map,
      bots: () => st.bots,
      mode: () => (st.mode === 'item' ? 'item' : 'race'),
      chat,
    };
    let rejected = null;
    const link = await joinHub(
      lobbyPeerId(code),
      { pid, name: nick, car: carId },
      {
        onMessage(m) {
          if (m.t === 'state') {
            st = m;
            mapId = m.map;
            renderRoom();
          } else if (m.t === 'welcome') {
            chat.splice(0, chat.length, ...(m.chat || []));
            renderChat();
          } else if (m.t === 'chat') {
            chat.push(m);
            if (chat.length > 60) chat.shift();
            renderChat();
            if (!m.sys && m.pid !== pid) chatSound();
          } else if (m.t === 'reject') {
            rejected = m.reason;
          } else if (m.t === 'go') {
            gone = true;
            launch(m, false);
          }
        },
        onPing(rtt) {
          myPing = rtt;
        },
        onClose() {
          if (gone || !session || session !== s) return;
          session = null;
          err(rejected || translateText("the_room_manager_has_closed_the"));
          codeIn.value = code;
        },
      },
      {
        signal,
        tries: patient ? 300 : 2, // (없는 방은 PeerJS 서버가 약 5초 뒤에 알려 줌 → 2번이면 약 13초)
        delay: patient ? 2500 : 1500,
        onStatus: (t, i) => busySub(patient ? translateText("waiting_for_the_manager_to_open", { v0: i }) : translateText("looking_for_a_room", { v0: i })),
      },
    );
    const pinger = setInterval(() => link.open && link.send({ t: 'set', ping: myPing }), 2500);
    Object.assign(s, {
      setMe(v) {
        link.send({ t: 'set', ...v });
      },
      setMap() {},
      setBots() {},
      kick() {},
      sendChat(text) {
        link.send({ t: 'chat', text });
      },
      allReady: () => false,
      go() {},
      leave() {
        clearInterval(pinger);
        link.close();
      },
      ping: () => myPing,
    });
    // 처음 상태를 받을 때까지 잠깐 기다림 (거절되면 바로 알림)
    for (let i = 0; i < 40 && !st.code && !rejected && link.open; i++) await new Promise((r) => setTimeout(r, 100));
    if (rejected || !link.open) {
      s.leave();
      throw new Error(rejected || translateText("i_couldn_t_get_into_the"));
    }
    return s;
  }

  // ------------------------------------------------------------------ 3) 방 화면
  function enterRoom() {
    abort = null;
    views.room.innerHTML = `
      <div class="lb-room"><div class="lb-room-content">
        <section class="lb-card lb-codecard">
          <div class="lbl">${translateText("room_code")}</div>
          <div class="code" data-act="copyCode" title="${translateText("press_to_copy")}"></div>
          <div class="link"><input readonly id="lbLink"><button class="gm-btn small primary" data-act="copyLink">${lobbyLabel('link', 'copy_the_invitation_link')}</button></div>
          <div class="share-row"><button class="gm-btn small" data-act="share" id="lbShare">${lobbyLabel('share', 'share')}</button><small>${translateText("the_friend_who_received_the_link")}</small></div>
        </section>
        <section class="lb-card lb-players"><h3>${translateText("player")} <span id="lbCount"></span></h3><div class="list" id="lbPlayers"></div></section>
        <section class="lb-card lb-maps"><h3 id="lbMapTitle">${translateText("map")}</h3><div class="grid" id="lbMaps"></div><div class="lb-bots" id="lbMode"></div><p class="lb-modehelp" id="lbModeHelp"></p><div class="lb-bots" id="lbBots"></div></section>
        <section class="lb-card lb-mycar"><h3>${translateText("my_car")} <button class="gm-btn small" data-act="rename">${lobbyLabel('user', 'change_your_name_3')}</button></h3><div class="lb-cars" id="lbCars2"></div></section>
        <section class="lb-card lb-chat"><h3>${translateText("chatting")}</h3><div class="log" id="lbChat"></div><form id="lbChatForm"><input id="lbChatIn" maxlength="80" placeholder="${translateText("enter_after_entering_the_message")}" autocomplete="off"><button class="gm-btn small">${translateText("send")}</button></form></section>
        </div><div class="lb-bar"><button class="gm-btn danger" data-act="leave">${translateText("leave_the_room")}</button><span class="status" id="lbStatus"></span><button class="gm-btn primary" id="lbMain"></button></div>
      </div>`;
    $('#lbLink').value = inviteUrl(session.code);
    if (!navigator.share) $('#lbShare').style.display = 'none';
    renderCarChips($('#lbCars2'));
    $('#lbChatForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const i = $('#lbChatIn');
      const t = i.value.trim();
      if (t && session) session.sendChat(t);
      i.value = '';
    });
    $('#lbMain').addEventListener('click', () => {
      if (!session) return;
      if (session.isHost) session.go();
      else session.setMe({ ready: !session.me().ready });
    });
    show('room');
    renderRoom();
    renderChat();
  }

  let mapsBuiltFor = null;
  function renderRoom() {
    if (!session || view !== 'room') return;
    const s = session;
    $('.lb-codecard .code').textContent = s.code;
    const list = s.players();
    $('#lbCount').textContent = `${list.length} / ${MAX_PLAYERS}`;
    $('#lbPlayers').innerHTML =
      list
        .map((p, i) => {
          const [a, b] = lookColors(p.look);
          const me = p.pid === pid;
          const ping = p.host ? '' : p.ping ? `${p.ping} ms` : '…';
          const pingCls = p.host ? '' : p.ping > 180 ? 'bad' : p.ping > 90 ? 'mid' : 'good';
          return `<div class="lb-pl${me ? ' me' : ''}" style="animation-delay:${i * 0.04}s">
            <span class="sw" style="--a:${esc(a)};--b:${esc(b)}">${picHtml(p.car)}</span>
            <div class="who"><b>${p.host ? designIcon('crown', '👑', 14) + ' ' : ''}${esc(p.name)}${me ? ` <em>${translateText("you_2")}</em>` : ''}</b><small>${esc(displayCarName(p.carName || p.car))}</small></div>
            <span class="ping ${pingCls}">${ping}</span>
            <span class="rd ${p.ready ? 'on' : ''}">${p.host ? translateText("the_boss") : p.ready ? translateText("ready") : translateText("coming_soon")}</span>
            ${s.isHost && !p.host ? `<button class="gm-btn small kick" data-act="kick" data-pid="${esc(p.pid)}" title="${translateText("export")}">✕</button>` : ''}
          </div>`;
        })
        .join('') + (list.length < 2 ? `<div class="lb-empty">${translateText("waiting_for_a_friend_please_send")} <span class="dots"><i></i><i></i><i></i></span></div>` : '');
    // 맵
    const mid = s.map();
    if (mapsBuiltFor !== s.isHost) {
      mapsBuiltFor = s.isHost;
      $('#lbMaps').innerHTML = maps
        .map((m) => `<button class="lb-map" data-map="${esc(m.id)}" ${s.isHost ? '' : 'disabled'}><canvas width="240" height="120" data-thumb="${esc(m.id)}"></canvas><b>${esc(m.title)}</b><small>${esc(m.subtitle || '')}</small></button>`)
        .join('');
      renderMapThumbs();
    }
    el.querySelectorAll('.lb-map').forEach((b) => b.classList.toggle('on', b.dataset.map === mid));
    const mm = mapOf(mid);
    const laps = mapPts[mid] ? ` ${translateText("wheels_2", { v0: mapPts[mid].laps, n: mapPts[mid].laps })}` : '';
    $('#lbMapTitle').innerHTML = `${translateText("map")} <span class="sub">${esc(mm.title)}${laps}${s.isHost ? '' : ` ${translateText("choose_the_manager")}`}</span>`;
    // 레이스 방식: 방장이 고르고 참가자는 보기만
    const rmode = s.mode ? s.mode() : 'race';
    const MODES = [['race', translateText("classic_race")], ['item', translateText("power_up_race_2")]];
    const modeBox = $('#lbMode');
    if (modeBox)
      modeBox.innerHTML = `<span>${translateText("race_method")}</span>${s.isHost
          ? `<div class="gm-seg">${MODES.map(([m, t]) => `<button data-act="mode" data-m="${m}" class="${m === rmode ? 'on' : ''}">${t}</button>`).join('')}</div>`
          : `<b>${rmode === 'item' ? translateText("power_up_race_2") : translateText("classic_race")}</b>`}`;
    $('#lbModeHelp').textContent = rmode === 'item'
      ? translateText("go_past_the_box_to_get")
      : translateText("complete_the_fixed_wheel_first_and");
    const bots = s.bots();
    $('#lbBots').innerHTML = `<span>${translateText("computer_car")}</span>${s.isHost
        ? `<div class="gm-seg">${[0, 1, 3, 5].map((n) => `<button data-act="bots" data-n="${n}" class="${n === bots ? 'on' : ''}">${n ? n + translateText("cars_4") : translateText("none")}</button>`).join('')}</div>`
        : `<b>${bots ? bots + translateText("cars_4") : translateText("none")}</b>`}`;
    el.querySelectorAll('#lbCars2 [data-car]').forEach((b) => b.classList.toggle('on', b.dataset.car === (s.me().car || carId)));
    // 아래 버튼
    const main = $('#lbMain');
    const status = $('#lbStatus');
    if (s.isHost) {
      const waiting = list.filter((p) => !p.ready).length;
      main.textContent = list.length < 2 ? translateText("departing_alone") : translateText("let_s_go");
      main.disabled = waiting > 0;
      status.textContent = waiting ? translateText("unprepared_person", { v0: waiting }) : list.length < 2 ? translateText("you_can_practice_on_your_own") : translateText("everyone_is_ready");
    } else {
      const r = s.me().ready;
      main.textContent = r ? translateText("cancel_preparation") : translateText("ready_2");
      main.classList.toggle('primary', !r);
      main.disabled = false;
      status.textContent = r ? translateText("waiting_for_the_head_of_the") : translateText("when_ready_please_click");
    }
  }
  function renderMapThumbs() {
    el.querySelectorAll('canvas[data-thumb]').forEach((c) => {
      const id = c.dataset.thumb;
      if (c._drawn || !mapPts[id]) return;
      c._drawn = true;
      drawTrackThumb(c, mapPts[id].pts, mapOf(id).theme, { pad: 12 });
    });
  }
  function renderChat() {
    const box = $('#lbChat');
    if (!box || !session) return;
    box.innerHTML = session.chat.map((m) => (m.sys ? `<p class="sys">${esc(m.text)}</p>` : `<p><b>${esc(m.from)}</b> ${esc(m.text)}</p>`)).join('');
    box.scrollTop = box.scrollHeight;
  }
  function renameMe() {
    const n = cleanNick(prompt(translateText("new_nickname_up_to_12_characters"), nick) || '');
    if (!n) return;
    nick = n;
    setNick(n);
    nickIn.value = n;
    if (session) session.setMe({ name: n });
  }

  // ------------------------------------------------------------------ 출발!
  function launch(msg, asHost) {
    if (asHost) try { sessionStorage.setItem('gimmick.lobbyRematch', JSON.stringify({ code: session.code, bots: msg.bots, botLevel: msg.botLevel })); } catch {}
    const me = (msg.players || []).find((p) => p.pid === pid);
    saveRoomInfo({ code: session.code, host: asHost, pid, hostPid: (msg.players.find((p) => p.host) || {}).pid, players: msg.players, map: msg.map, bots: msg.bots, at: Date.now() });
    const u = new URL(location.href);
    u.search = '';
    u.hash = '';
    const q = u.searchParams;
    q.set('map', msg.map);
    q.set('car', (me && me.car) || carId);
    q.set('room', session.code);
    q.set('host', asHost ? '1' : '0');
    q.set('name', nick);
    q.set('mode', msg.mode === 'item' ? 'item' : 'race'); // 아이템전이면 mode=item (main.js·items.js)
    q.set('bots', String(msg.bots || 0));
    if (msg.bots && msg.botLevel) q.set('botLevel', msg.botLevel);
    if (me && me.slot != null) q.set('slot', String(me.slot));
    if (new URLSearchParams(location.search).get('net') === 'local') q.set('net', 'local');
    setLast({ map: msg.map, car: (me && me.car) || carId });
    // 3·2·1 화면 → 이동
    const go = $('.lb-go');
    go.classList.add('on');
    $('small', go).textContent = translateText("people", { v0: mapOf(msg.map).title, v1: msg.players.length });
    let n = 3;
    const step = () => {
      $('.n', go).textContent = n > 0 ? n : 'GO!';
      $('.n', go).style.animation = 'none';
      void go.offsetWidth;
      $('.n', go).style.animation = '';
      beep(n > 0 ? 520 : 880);
      if (n-- > 0) setTimeout(step, 600);
      else setTimeout(() => (location.href = u.toString()), asHost ? 700 : 350);
    };
    step();
  }

  // ------------------------------------------------------------------ 기타
  function leaveRoom() {
    if (session) session.leave();
    session = null;
    show('entry');
    $('#lbErr').textContent = '';
  }
  function leaveOrClose() {
    if (view === 'busy') return cancelBusy();
    if (view === 'room') return leaveRoom();
    close();
  }
  function close() {
    if (current !== api) return;
    thumbJob.cancel();
    if (session) session.leave();
    session = null;
    if (abort) abort.abort();
    removeEventListener('keydown', onKey, true);
    removeEventListener('keyup', onKeyUp, true);
    const remove = () => {
      el.remove();
      if (game) game.paused = wasPaused;
      current = null;
      if (!game && /[?&]join=/.test(location.search)) history.replaceState(null, '', location.pathname);
      if (opts.onClose) opts.onClose();
    };
    if (opts.source?.isConnected) shareView($('.lb-title b'), remove, () => opts.source, { direction: 'left' });
    else remove();
  }
  function onKey(e) {
    // 로비가 열려 있는 동안 키는 로비만 씀 (뒤의 홈 화면·게임이 반응하지 않게)
    e.stopImmediatePropagation();
    const typing = e.target && /INPUT|TEXTAREA/.test(e.target.tagName);
    if (e.key === 'Escape') {
      e.preventDefault();
      if (typing && e.target.id === 'lbChatIn') return e.target.blur();
      leaveOrClose();
    } else if (e.key === 'Enter' && view === 'entry' && !typing) {
      e.preventDefault();
      startCreate();
    } else if (e.key === 'Enter' && view === 'entry' && e.target === nickIn) {
      e.preventDefault();
      codeIn.value ? startJoin(codeIn.value) : startCreate();
    }
  }
  function onKeyUp(e) {
    if (current === api) e.stopImmediatePropagation();
  }
  addEventListener('keydown', onKey, true);
  addEventListener('keyup', onKeyUp, true);

  function copy(text, btn, done) {
    const ok = () => {
      const old = btn.textContent;
      btn.textContent = '✓ ' + done;
      setTimeout(() => (btn.textContent = old), 1400);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(ok, () => fallbackCopy(text) && ok());
    else fallbackCopy(text) && ok();
  }
  function fallbackCopy(text) {
    const t = document.createElement('textarea');
    t.value = text;
    document.body.appendChild(t);
    t.select();
    let r = false;
    try {
      r = document.execCommand('copy');
    } catch {}
    t.remove();
    return r;
  }
  function shareLink() {
    navigator.share({ title: translateText("let_s_play_transform_racer_together"), text: translateText("room_code_2", { v0: session.code }), url: inviteUrl(session.code) }).catch(() => {});
  }
  function toastIn(t) {
    const s = $('#lbStatus');
    if (!s) return;
    s.textContent = t;
    s.classList.remove('flash');
    void s.offsetWidth;
    s.classList.add('flash');
  }
  let ac = null;
  function beep(f, dur = 0.12, vol = 0.05) {
    try {
      ac ||= new (window.AudioContext || window.webkitAudioContext)();
      const t = ac.currentTime;
      const o = ac.createOscillator();
      const g = ac.createGain();
      o.type = 'triangle';
      o.frequency.value = f;
      g.gain.setValueAtTime(vol, t);
      g.gain.exponentialRampToValueAtTime(0.0005, t + dur);
      o.connect(g).connect(ac.destination);
      o.start(t);
      o.stop(t + dur + 0.02);
    } catch {}
  }
  const click = () => beep(990, 0.05, 0.03);
  const joinSound = () => (beep(660, 0.1), setTimeout(() => beep(990, 0.12), 90));
  const chatSound = () => beep(1250, 0.06, 0.025);

  // ------------------------------------------------------------------ 시작
  show('entry');
  const mount = () => document.body.appendChild(el);
  if (opts.source) shareView(opts.source, mount, () => $('.lb-title b'), { enter: () => enterView(views.entry) });
  else { mount(); enterView(views.entry); }
  if (opts.room && opts.host) startCreate(normCode(opts.room)); // 레이스 뒤 같은 코드로 다시 방 열기
  else if (opts.join || opts.room) startJoin(opts.join || opts.room, !!opts.room);
  else setTimeout(() => (nick ? $('[data-act=create]') : nickIn).focus(), 50);
  return api;
}

// ------------------------------------------------------------------ 스타일 (menu.css 색·버튼을 그대로 씀)
function injectCss() {
  if (document.getElementById('lobbyCss')) return;
  const st = document.createElement('style');
  st.id = 'lobbyCss';
  st.textContent = `
#lobby { position: fixed; inset: 0; z-index: 80; color: var(--gm-text, #f3f6fb); font-family: "Pretendard", "Segoe UI", "Malgun Gothic", sans-serif; overflow: hidden; }
#lobby .lb-bg { position: absolute; inset: 0; background: radial-gradient(1100px 700px at 75% 20%, rgba(80, 120, 255, .28), transparent 70%), radial-gradient(900px 600px at 10% 90%, rgba(255, 140, 50, .18), transparent 70%), rgba(5, 8, 18, .93); backdrop-filter: blur(10px); }
#lobby .lb-bg::after { content: ""; position: absolute; inset: 0; opacity: .5; background-image: radial-gradient(rgba(255,255,255,.07) 1px, transparent 1px); background-size: 22px 22px; }
#lobby .lb-top { position: absolute; left: 0; right: 0; top: 0; display: flex; justify-content: space-between; align-items: center; padding: 20px 30px; z-index: 2; }
#lobby .lb-title { display: flex; gap: 14px; align-items: center; }
#lobby .lb-title .globe { width: 48px; height: 48px; border-radius: 14px; display: grid; place-items: center; font-size: 26px; background: conic-gradient(from 160deg, #3a7bff, #7d5cff, #29d3ff, #3a7bff); box-shadow: 0 6px 22px rgba(70, 120, 255, .45); }
#lobby .lb-title b { display: block; font-family: var(--gm-title, sans-serif); font-size: 28px; font-weight: 400; font-style: italic; letter-spacing: .02em; }
#lobby .lb-title small { color: var(--gm-dim, #95a2bb); font-size: 12.5px; font-weight: 700; }
#lobby .lb-view { position: absolute; inset: 92px 30px 24px; display: none; z-index: 2; overflow: auto; }
#lobby .lb-view.on { display: block; }
#lobby .lb-card { background: var(--gm-panel, rgba(13,19,36,.82)); border: 1px solid var(--gm-line, rgba(255,255,255,.09)); border-radius: 18px; padding: 18px 20px; }
#lobby .lb-card h3 { margin: 0 0 12px; font-size: 13px; letter-spacing: .08em; color: var(--gm-accent, #ffcf3f); font-weight: 800; display: flex; align-items: center; justify-content: space-between; gap: 10px; }
#lobby .lb-card h3 .sub { color: var(--gm-text, #fff); letter-spacing: 0; font-size: 14px; margin-left: 6px; flex: 1; }
#lobby input { font: inherit; font-weight: 700; color: var(--gm-text, #fff); background: rgba(0,0,0,.35); border: 1px solid var(--gm-line2, rgba(255,255,255,.18)); border-radius: 11px; padding: 11px 14px; outline: none; min-width: 0; }
#lobby input:focus { border-color: var(--gm-accent, #ffcf3f); box-shadow: 0 0 0 3px rgba(255, 207, 63, .18); }
#lobby .gm-btn:disabled { opacity: .45; cursor: not-allowed; filter: grayscale(.4); }
/* 입장 */
#lobby .lb-big p { word-break:keep-all; text-wrap:pretty; }
#lobby .lb-car .pic:has(.cl) .ph { margin-left:24px; margin-right:24px; }
#lobby .lb-entry { max-width: 980px; margin: 0 auto; display: grid; grid-template-columns: 1fr 1fr; gap: 18px; }
#lobby .lb-me { grid-column: 1 / -1; display: grid; gap: 14px; }
#lobby .lb-field { display: grid; grid-template-columns: 80px 1fr; gap: 12px; align-items: center; }
#lobby .lb-field > span { color: var(--gm-dim, #95a2bb); font-weight: 800; font-size: 13px; }
#lobby .lb-cars { display: flex; flex-wrap: wrap; gap: 8px; }
#lobby .lb-chip { appearance: none; display: flex; align-items: center; gap: 8px; border: 1px solid var(--gm-line2, rgba(255,255,255,.18)); background: rgba(255,255,255,.04); color: inherit; font: inherit; font-size: 13px; font-weight: 800; padding: 7px 12px 7px 8px; border-radius: 30px; cursor: pointer; transition: .15s; }
#lobby .lb-chip i { width: 20px; height: 20px; border-radius: 50%; box-shadow: inset 0 0 0 2px rgba(255,255,255,.25); }
#lobby .lb-chip:hover { border-color: var(--gm-accent, #ffcf3f); }
#lobby .lb-chip.on { background: rgba(255, 207, 63, .16); border-color: var(--gm-accent, #ffcf3f); box-shadow: 0 0 0 2px rgba(255,207,63,.35); }
#lobby .lb-big { display: flex; flex-direction: column; align-items: flex-start; gap: 10px; padding: 26px 26px 24px; position: relative; overflow: hidden; }
#lobby .lb-big .ic { font-size: 40px; filter: drop-shadow(0 6px 14px rgba(0,0,0,.4)); }
#lobby .lb-big h3 { font-size: 24px; color: var(--gm-text, #fff); letter-spacing: 0; margin: 0; font-family: var(--gm-title, sans-serif); font-weight: 400; font-style: italic; }
#lobby .lb-big p { margin: 0 0 6px; color: var(--gm-dim, #95a2bb); font-size: 13.5px; line-height: 1.5; }
#lobby .lb-big.create { background: linear-gradient(150deg, rgba(255, 154, 46, .2), rgba(13,19,36,.85) 60%); }
#lobby .lb-big.join { background: linear-gradient(150deg, rgba(70, 130, 255, .22), rgba(13,19,36,.85) 60%); }
#lobby .lb-big::after { content: ""; position: absolute; right: -40px; top: -40px; width: 160px; height: 160px; border-radius: 50%; background: radial-gradient(rgba(255,255,255,.08), transparent 70%); }
#lobby .lb-code-in { display: flex; gap: 8px; width: 100%; }
#lobby .lb-code-in input { flex: 1; font-size: 22px; letter-spacing: .3em; text-transform: uppercase; text-align: center; font-weight: 900; }
#lobby .lb-err { grid-column: 1 / -1; margin: 0; min-height: 20px; color: #ff8a7a; font-weight: 800; text-align: center; }
#lobby .lb-note { grid-column: 1 / -1; margin: 0; color: var(--gm-dim, #95a2bb); font-size: 12px; text-align: center; }
/* 연결 중 */
#lobby .lb-busy { height: 100%; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 10px; text-align: center; }
#lobby .lb-busy h2 { margin: 10px 0 0; font-size: 24px; }
#lobby .lb-busy p { margin: 0 0 12px; color: var(--gm-dim, #95a2bb); font-weight: 700; min-height: 20px; }
#lobby .spin { width: 58px; height: 58px; border-radius: 50%; border: 5px solid rgba(255,255,255,.1); border-top-color: var(--gm-accent, #ffcf3f); border-right-color: var(--gm-accent2, #ff9a2e); animation: lbSpin .8s linear infinite; }
@keyframes lbSpin { to { transform: rotate(360deg); } }
/* 방 */
#lobby .lb-room { display:flex; flex-direction:column; height:100%; min-height:0; }
#lobby .lb-room-content > .lb-card { min-height:0; overflow:auto; }
@media(min-width:821px){body #lobby .lb-room-content { grid-template-columns:minmax(300px,.9fr) minmax(360px,1.3fr);grid-template-rows:auto auto minmax(0,1fr) auto;grid-template-areas: "code maps" "players maps" "players car" "chat car"; }}
@media(max-width:820px){body #lobby .lb-room-content{grid-template-rows:none;grid-auto-rows:max-content;align-content:start;}body #lobby .lb-room-content>.lb-card{overflow:visible;min-height:auto;}}

#lobby .lb-room-content { flex:1; overflow:auto; min-height:0; display: grid; grid-template-columns: minmax(300px, 1fr) minmax(320px, 1.25fr); grid-template-rows: auto 1fr auto auto; grid-template-areas: "code maps" "players maps" "players car" "chat chat" "bar bar"; gap: 14px; }
#lobby .lb-codecard { grid-area: code; display: grid; gap: 8px; background: linear-gradient(140deg, rgba(255, 207, 63, .16), rgba(13,19,36,.85) 55%); }
#lobby .lb-codecard .lbl { font-size: 12px; font-weight: 800; color: var(--gm-dim, #95a2bb); letter-spacing: .12em; }
#lobby .lb-codecard .code { font-family: "Consolas", "Pretendard", monospace; font-size: 54px; font-weight: 900; letter-spacing: .22em; line-height: 1; cursor: pointer; color: #fff; text-shadow: 0 0 24px rgba(255, 207, 63, .45); }
#lobby .lb-codecard .link { display: flex; gap: 8px; }
#lobby .lb-codecard .link input { flex: 1; font-size: 12px; padding: 8px 10px; color: #c6cfdf; }
#lobby .share-row { display: flex; gap: 10px; align-items: center; color: var(--gm-dim, #95a2bb); font-size: 12px; }
#lobby .lb-players { grid-area: players; display: flex; flex-direction: column; }
#lobby .lb-players .list { display: grid; gap: 8px; align-content: start; }
#lobby .lb-pl { display: grid; grid-template-columns: 76px 1fr auto auto auto; gap: 12px; align-items: center; padding: 10px 12px; border-radius: 13px; background: rgba(255,255,255,.04); border: 1px solid var(--gm-line, rgba(255,255,255,.09)); }
#lobby .lb-pl.me { border-color: rgba(255, 207, 63, .45); background: rgba(255, 207, 63, .07); }
#lobby .lb-pl .sw { width: 76px; height: 48px; border-radius: 12px; position: relative; overflow: hidden; flex: none; background: radial-gradient(ellipse 70% 60% at 50% 70%, color-mix(in srgb, var(--a) 45%, transparent), transparent 75%), linear-gradient(160deg, rgba(255,255,255,.07), rgba(255,255,255,.01)); box-shadow: inset 0 0 0 1px rgba(255,255,255,.12); }
#lobby .lb-pl .sw img, #lobby .lb-pl .sw .ph { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: contain; }
#lobby .lb-pl .sw .ph { background: linear-gradient(135deg, var(--a) 55%, var(--b) 56%); border-radius: 50%; inset: 12px 26px; width: auto; height: auto; opacity: .7; }
/* 내 차 고르기: 사진 카드 */
#lobby .lb-cars { display: grid; grid-template-columns: repeat(auto-fill, minmax(124px, 1fr)); gap: 10px; }
#lobby .lb-car { appearance: none; position: relative; display: flex; flex-direction: column; align-items: stretch; gap: 1px; padding: 0 0 8px; border-radius: 14px; border: 1px solid rgba(255,255,255,.12); background: linear-gradient(170deg, rgba(255,255,255,.06), rgba(255,255,255,.015)); color: inherit; font: inherit; text-align: left; cursor: pointer; overflow: hidden; transition: transform .15s, border-color .15s, box-shadow .15s, background .15s; }
#lobby .lb-car .pic { position: relative; display: block; height: 74px; background: radial-gradient(ellipse 65% 55% at 50% 68%, color-mix(in srgb, var(--cc) 34%, transparent), transparent 72%); }
#lobby .lb-car .pic img { position: absolute; inset: 2px 4px 0; width: calc(100% - 8px); height: calc(100% - 2px); object-fit: contain; transition: transform .2s; filter: drop-shadow(0 6px 8px rgba(0,0,0,.35)); }
#lobby .lb-car .pic img.in { animation: lbPicIn .35s ease-out; }
@keyframes lbPicIn { from { opacity: 0; transform: translateY(4px) scale(.96); } }
#lobby .lb-car .pic .ph, #lobby .lb-pl .sw .ph.sh { position: absolute; inset: 18px 22px; border-radius: 10px; background: linear-gradient(100deg, rgba(255,255,255,.04) 30%, rgba(255,255,255,.14) 50%, rgba(255,255,255,.04) 70%); background-size: 300% 100%; animation: lbShim 1.2s linear infinite; }
@keyframes lbShim { from { background-position: 100% 0; } to { background-position: -100% 0; } }
#lobby .lb-car .cl { position: absolute; left: 7px; top: 7px; width: 19px; height: 19px; border-radius: 6px; display: grid; place-items: center; font-style: normal; font-size: 11px; font-weight: 900; color: #10131c; background: var(--cc); box-shadow: 0 2px 6px rgba(0,0,0,.35); }
#lobby .lb-car .chk { position: absolute; right: 7px; top: 7px; width: 20px; height: 20px; border-radius: 50%; display: grid; place-items: center; font-size: 12px; font-weight: 900; color: #10131c; background: var(--gm-accent, #ffcf3f); opacity: 0; transform: scale(.5); transition: .15s; }
#lobby .lb-car b { padding: 0 10px; font-size: 13.5px; font-weight: 900; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
#lobby .lb-car small { padding: 0 10px; font-size: 11px; font-weight: 700; color: color-mix(in srgb, var(--cc) 70%, #cfd6e6); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
#lobby .lb-car:hover { transform: translateY(-2px); border-color: color-mix(in srgb, var(--cc) 60%, transparent); }
#lobby .lb-car:hover .pic img { transform: scale(1.06); }
#lobby .lb-car.on { border-color: var(--gm-accent, #ffcf3f); background: linear-gradient(170deg, rgba(255,207,63,.16), rgba(255,207,63,.03)); box-shadow: 0 0 0 2px rgba(255,207,63,.35), 0 8px 22px rgba(0,0,0,.3); }
#lobby .lb-car.on .chk { opacity: 1; transform: none; }
#lobby .lb-car:focus-visible { outline: 2px solid #fff; outline-offset: 2px; }
@media (max-width: 520px) { #lobby .lb-cars { grid-template-columns: repeat(auto-fill, minmax(104px, 1fr)); gap: 8px; } #lobby .lb-car .pic { height: 60px; } }
#lobby .lb-pl .who b { display: block; font-size: 15px; }
#lobby .lb-pl .who em { font-style: normal; color: var(--gm-accent, #ffcf3f); font-size: 12px; }
#lobby .lb-pl .who small { color: var(--gm-dim, #95a2bb); font-size: 12px; font-weight: 700; }
#lobby .lb-pl .ping { font-size: 11px; font-weight: 800; color: var(--gm-dim, #95a2bb); font-variant-numeric: tabular-nums; }
#lobby .lb-pl .ping.good { color: #7dff6a; } #lobby .lb-pl .ping.mid { color: #ffcf3f; } #lobby .lb-pl .ping.bad { color: #ff6a5a; }
#lobby .lb-pl .rd { font-size: 12px; font-weight: 900; padding: 5px 10px; border-radius: 20px; background: rgba(255,255,255,.08); color: var(--gm-dim, #95a2bb); }
#lobby .lb-pl .rd.on { background: rgba(125, 255, 106, .16); color: #7dff6a; box-shadow: 0 0 0 1px rgba(125,255,106,.4); }
#lobby .lb-pl .kick { padding: 4px 9px; }
#lobby .lb-empty { margin-top: 6px; padding: 16px; border-radius: 13px; border: 1px dashed var(--gm-line2, rgba(255,255,255,.18)); color: var(--gm-dim, #95a2bb); font-weight: 700; font-size: 13px; text-align: center; }
#lobby .dots i { display: inline-block; width: 5px; height: 5px; margin: 0 2px; border-radius: 50%; background: currentColor; animation: lbDot 1.2s infinite; }
#lobby .dots i:nth-child(2) { animation-delay: .2s; } #lobby .dots i:nth-child(3) { animation-delay: .4s; }
@keyframes lbDot { 50% { opacity: .2; } }
#lobby .lb-maps { grid-area: maps; }
#lobby .lb-maps .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 10px; }
#lobby .lb-map { appearance: none; text-align: left; font: inherit; color: inherit; padding: 0 0 10px; border-radius: 13px; overflow: hidden; border: 1px solid var(--gm-line2, rgba(255,255,255,.18)); background: rgba(255,255,255,.03); cursor: pointer; transition: .15s; }
#lobby .lb-map canvas { width: 100%; aspect-ratio: 2 / 1; display: block; }
#lobby .lb-map b { display: block; padding: 8px 10px 0; font-size: 14px; }
#lobby .lb-map small { display: block; padding: 2px 10px 0; color: var(--gm-dim, #95a2bb); font-size: 11.5px; font-weight: 700; }
#lobby .lb-map:not(:disabled):hover { transform: translateY(-2px); border-color: var(--gm-accent, #ffcf3f); }
#lobby .lb-map:disabled { cursor: default; opacity: .55; }
#lobby .lb-map.on { opacity: 1; border-color: var(--gm-accent, #ffcf3f); box-shadow: 0 0 0 2px var(--gm-accent, #ffcf3f), 0 10px 26px rgba(255, 207, 63, .2); }
#lobby .lb-bots { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-top: 12px; padding-top: 12px; border-top: 1px solid var(--gm-line, rgba(255,255,255,.09)); font-weight: 800; font-size: 13px; }
#lobby .lb-mycar { grid-area: car; }
#lobby .lb-chat { grid-area: chat; display: grid; grid-template-columns: 1fr; }
#lobby .lb-chat .log { height: 92px; overflow: auto; font-size: 13px; line-height: 1.55; padding-right: 6px; }
#lobby .lb-chat .log p { margin: 0; }
#lobby .lb-chat .log b { color: var(--gm-accent, #ffcf3f); margin-right: 4px; }
#lobby .lb-chat .log .sys { color: var(--gm-dim, #95a2bb); font-size: 12px; }
#lobby .lb-chat form { display: flex; gap: 8px; margin-top: 8px; }
#lobby .lb-chat form input { flex: 1; padding: 8px 12px; }
#lobby .lb-bar { flex-shrink:0; display: flex; align-items: center; gap: 14px; position: relative; bottom: auto; padding: 18px 0 2px; background: linear-gradient(rgba(6, 9, 20, 0), rgba(6, 9, 20, .96) 40%); }
#lobby .lb-bar .status { flex: 1; text-align: right; color: var(--gm-dim, #95a2bb); font-weight: 800; font-size: 14px; }
#lobby .lb-bar .status.flash { animation: lbFlash .6s; color: #ff8a7a; }
@keyframes lbFlash { 30% { transform: translateX(-6px); } 60% { transform: translateX(4px); } }
#lobby #lbMain { min-width: 190px; font-size: 18px; padding: 14px 24px; }
/* 출발 3·2·1 */
#lobby .lb-go { position: absolute; inset: 0; z-index: 5; display: none; flex-direction: column; align-items: center; justify-content: center; background: rgba(0,0,0,.6); }
#lobby .lb-go.on { display: flex; }
#lobby .lb-go .n { font-family: var(--gm-title, sans-serif); font-size: 160px; font-style: italic; color: #fff; text-shadow: 0 0 40px rgba(255, 154, 46, .8); animation: lbPop .5s ease-out; }
#lobby .lb-go small { color: var(--gm-dim, #95a2bb); font-weight: 800; font-size: 16px; }
@keyframes lbPop { from { transform: scale(1.6); opacity: 0; } }
@media (max-width: 820px) {
  #lobby .lb-top { padding: 14px 16px; } #lobby .lb-title small { display: none; }
  #lobby .lb-view { inset: 78px 16px 16px; }
  #lobby .lb-entry { grid-template-columns: 1fr; }
  #lobby .lb-room-content { grid-template-columns: 1fr; grid-template-areas: "code" "players" "maps" "car" "chat" "bar"; }
  #lobby .lb-codecard .code { font-size: 42px; }
  #lobby .lb-field { grid-template-columns: 1fr; gap: 6px; }
}
/* launchqa: 휴대폰 제목과 준비 상태가 한 글자씩 꺾이지 않게 */
@media (max-width:520px) {
 #lobby .lb-top { gap:10px; }
 #lobby .lb-title { min-width:0; flex:1; gap:8px; }
 #lobby .lb-title .globe { flex:none; width:36px; height:36px; font-size:22px; }
 #lobby .lb-title b { font-size:21px; line-height:1.2; word-break:keep-all; }
 #lobby .lb-top > button { flex:none; }
 #lobby .lb-bar { display:grid; grid-template-columns:auto minmax(0,1fr); gap:8px; }
 #lobby .lb-bar .status { grid-column:1 / -1; grid-row:1; text-align:center; font-size:12px; word-break:keep-all; }
 #lobby .lb-bar > button { grid-row:2; }
 #lobby #lbMain { min-width:0; width:100%; }
}`;
  document.head.appendChild(st);
}
