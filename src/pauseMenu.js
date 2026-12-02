import { designIcon } from './ui/icons.js';
import { t, displayCarName } from './i18n.js';
// ESC 메뉴 (일시정지): 계속하기 / 다시 시작 / 설정 / 조작법 / 차 바꾸기 / 맵 바꾸기 / 홈으로
//   열려 있는 동안 게임은 멈춤 (main.js가 isOpen을 보고 물리·시간·출발 신호를 멈추고 소리를 줄임)
//   ESC를 다시 누르면 계속하기. 설정·조작법은 오른쪽 칸에 열림
import { createSettingsPanel, createControlsPage, spatialMove, uiSound, confirmDialog, dialogOpen } from './settings.js';
import { fmtTime } from './records.js';
import { actionsFor } from './keybinds.js';
import { pad, padKbd } from './gamepad.js';
import { enterView, reducedMotion } from './viewFx.js';
import { touchMode } from './touch.js';
import { openTouchEditor } from './touchEdit.js';

/**
 * @param {object} o
 *  o.getInfo() → { map, car, lapText, time, best, record, phase, lapTimes }
 *  o.onOpen(), o.onClose(), o.onRestart(), o.onHome(page)  (page: undefined | 'car' | 'map')
 *  o.isRacing() → 레이스 중이면 true (홈으로 갈 때 확인 창)
 */
export function createPauseMenu(o) {
  const root = document.createElement('div');
  root.id = 'pauseMenu';
  root.innerHTML = `
    <div class="pm-wrap">
      <div class="pm-side">
        <div class="pm-head"><div><h2>${t("pause")}</h2><small></small></div></div>
        <div class="h-panel pm-info"></div>
        <div class="pm-welcome"></div>
        <div class="pm-list">
          <button class="gm-btn primary" data-act="resume" data-nav><span class="pm-icon" aria-hidden="true">${designIcon('play', '▶', 18)}</span><span class="pm-label">${t("resume")}<small>${t("back_to_the_race")}</small></span><kbd>Esc</kbd></button>
          <button class="gm-btn" data-act="restart" data-nav><span class="pm-icon" aria-hidden="true">${designIcon('restart', '↻', 18)}</span><span class="pm-label">${t("restart")}<small>${t("new_from_the_starting_line")}</small></span></button>
          <button class="gm-btn" data-act="photo" data-nav hidden><span class="pm-icon" aria-hidden="true">${designIcon('camera', '◉', 18)}</span><span class="pm-label">${t("photo_mode")}<small>${t("a_picture_of_the_stopped_scene")}</small></span></button>
          
          <button class="gm-btn" data-act="settings" data-nav><span class="pm-icon" aria-hidden="true">${designIcon('settings', '⚙', 18)}</span><span class="pm-label">${t("settings")}<small>${t("sound_screen_driving_help")}</small></span></button>
          <button class="gm-btn" data-act="keys" data-nav><span class="pm-icon" aria-hidden="true">${designIcon('keyboard', '⌨', 18)}</span><span class="pm-label"><span>${t("changing_the_control_key")}</span><small>${t("keyboard_gamepad")}</small></span></button>
          <button class="gm-btn" data-act="controls" data-nav><span class="pm-icon" aria-hidden="true">${designIcon('help', '?', 18)}</span><span class="pm-label">${t("controls")}<small>${t("learn_to_drive_and_transform")}</small></span></button>
          
          <button class="gm-btn" data-act="car" data-nav><span class="pm-icon" aria-hidden="true">${designIcon('car', '🏎', 18)}</span><span class="pm-label">${t("change_the_car")}<small>${t("depart_by_another_car")}</small></span></button>
          <button class="gm-btn" data-act="map" data-nav><span class="pm-icon" aria-hidden="true">${designIcon('map', '◈', 18)}</span><span class="pm-label">${t("change_the_map")}<small>${t("choose_a_new_course")}</small></span></button>
          <button class="gm-btn danger" data-act="home" data-nav><span class="pm-icon" aria-hidden="true">${designIcon('home', '⌂', 18)}</span><span class="pm-label">${t("home_4")}<small>${t("getting_out_of_the_race")}</small></span></button>
        </div>
      </div>
      <div class="h-panel pm-page">
        <div class="head"><h3></h3><button class="gm-btn small" data-act="closePage" data-nav style="display:none">${t("to_the_menu")}</button></div>
        <div class="scroll"></div>
      </div>
    </div>`;
  document.body.appendChild(root);
  const side = root.querySelector('.pm-side');
  const pageEl = root.querySelector('.pm-page');
  const pageTitle = pageEl.querySelector('h3');
  const pageBody = pageEl.querySelector('.scroll');
  const closePageBtn = pageEl.querySelector('[data-act="closePage"]');
  const setPanel = createSettingsPanel({ inGame: true });
  const controls = createControlsPage({ onEditKeys: () => act('keys') });
  let open = false, page = null;
  let closeTimer;

  function renderKeysShortcut() {
    const mobile = touchMode();
    const shortcut = root.querySelector('[data-act="keys"]');
    shortcut.querySelector('.pm-icon').innerHTML = mobile ? designIcon('touch', '✥', 18) : designIcon('keyboard', '⌨', 18);
    shortcut.querySelector('.pm-label > span').textContent = t(mobile ? 'touch_edit_title' : 'changing_the_control_key');
    shortcut.querySelector('small').textContent = t(mobile ? 'touch' : 'keyboard_gamepad');
  }
  window.addEventListener('gimmick:control-device', renderKeysShortcut);

  function renderInfo() {
    renderKeysShortcut();
    const i = o.getInfo();
    root.classList.toggle('pm-online', !!i.online);
    const resumeKey = root.querySelector('[data-act="resume"] kbd');
    if (resumeKey) resumeKey.outerHTML = pad.usingPad() ? padKbd(1) : '<kbd>Esc</kbd>';
    root.querySelector('.pm-head h2').textContent = i.online ? t("online_menu") : t("pause");
    root.querySelector('.pm-head small').textContent = i.online ? t("the_online_game_continues_my_car") : '';
    root.querySelector('[data-act="restart"]').style.display = i.online ? 'none' : '';
    root.querySelector('[data-act="photo"]').style.display = i.online || !o.onPhoto ? 'none' : '';
    root.querySelector('[data-act="photo"]').hidden = i.online || !o.onPhoto;
    root.querySelector('.pm-info').innerHTML = [
      [t("map"), i.map],
      [t("car"), displayCarName(i.car)],
      i.free ? null : [t("laps_2"), i.lapText],
      [t("time"), fmtTime(i.time)],
      i.free ? null : [t("session_best_lap"), fmtTime(i.best)],
      i.free ? null : [t("my_best_record"), i.record ? fmtTime(i.record) : t("none")],
    ]
      .filter(Boolean)
      .map(([a, b]) => `<div class="r"><span>${a}</span><span>${String(b).replace(/</g, '&lt;')}</span></div>`)
      .join('');
    const context = root.querySelector('.pm-welcome');
    const laps = (i.lapTimes || []).map((t, k) => `<span>LAP ${k + 1} · ${fmtTime(t)}</span>`).join('');
    context.innerHTML = `${i.phase === 'countdown' && !i.online ? `<span>${t("the_start_signal_is_stopped")}</span>` : ''}${laps ? `<div class="laps">${laps}</div>` : ''}`;
    context.hidden = !context.textContent;
    return i;
  }
  function showPage(name) {
    const changed = page !== name;
    page = name;
    root.classList.toggle('pm-detail', !!name);
    pageBody.innerHTML = '';
    side.querySelectorAll('[data-act]').forEach((b) => b.classList.toggle('cur', b.dataset.act === name));
    closePageBtn.style.display = name ? '' : 'none';
    if (name === 'settings' || name === 'keys') {
      pageTitle.textContent = t(name === 'keys' ? touchMode() ? 'touch_edit_title' : 'operation_key' : 'settings');
      setPanel.showTab(name === 'keys' ? (!touchMode() && pad.usingPad() ? 'pad' : 'keys') : 'general', false);
      pageBody.appendChild(setPanel.el);
      setPanel.refresh();
    } else if (name === 'controls') {
      pageTitle.textContent = t("controls");
      pageBody.appendChild(controls);
    } else {
      pageTitle.textContent = '';
    }
    if (open && changed && root.classList.contains('on')) enterView(name ? pageEl : side, name ? 'right' : 'left', { distance: 12 });
  }

  function doOpen() {
    if (open) return;
    open = true;
    clearTimeout(closeTimer);
    root.classList.remove('menu-closing');
    renderInfo();
    showPage(null);
    root.classList.add('on');
    o.onOpen && o.onOpen();
    uiSound('select');
    root.querySelector('[data-act="resume"]').focus({ preventScroll: true });
  }
  function doClose(animate = true) {
    if (!open) return;
    open = false;
    root.classList.remove('on');
    if (animate) {
      root.classList.add('menu-closing');
      closeTimer = setTimeout(() => root.classList.remove('menu-closing'), reducedMotion() ? 100 : 205);
    }
    if (document.activeElement && root.contains(document.activeElement)) document.activeElement.blur();
    uiSound('back');
    o.onClose && o.onClose();
  }

  async function leave(pageName) {
    if (o.isRacing() && !(await confirmDialog(pageName === undefined ? t("shall_we_go_home") : pageName === 'car' ? t("should_i_change_the_car") : t("should_i_change_the_map"),
      t("if_you_move_the_race_you"), pageName === undefined ? t("home_4") : t("go_to_change")))) return;
    o.onHome(pageName);
  }

  async function act(name) {
    if (name === 'resume') doClose();
    else if (name === 'photo' && !o.getInfo().online) o.onPhoto?.();
    else if (name === 'restart') {
      if (o.getInfo().online) return;
      doClose(false);
      o.onRestart();
    } else if (name === 'settings' || name === 'controls' || name === 'keys') {
      showPage(page === name ? null : name);
      uiSound('select');
      const first = pageBody.querySelector('[data-nav]');
      if (first && page) first.focus({ preventScroll: true });
      if (name === 'keys' && page === name && touchMode()) openTouchEditor();
    } else if (name === 'closePage') {
      const back = side.querySelector(`[data-act="${page}"]`);
      showPage(null);
      uiSound('back');
      if (back) back.focus({ preventScroll: true });
    } else if (name === 'car') leave('car');
    else if (name === 'map') leave('map');
    else if (name === 'home') leave(undefined);
  }
  root.addEventListener('click', (e) => {
    const b = e.target.closest('[data-act]');
    if (b && root.contains(b)) act(b.dataset.act);
    else if (e.target === root) doClose(); // 바깥 빈 곳을 누르면 계속하기
  });
  root.addEventListener('pointermove', (e) => {
    const b = e.target.closest('.pm-list .gm-btn');
    if (b && document.activeElement !== b) b.focus({ preventScroll: true });
  });

  // 메뉴가 열려 있을 때 키보드: 게임 입력보다 먼저 받음 (capture)
  window.addEventListener(
    'keydown',
    (e) => {
      if (!open || dialogOpen()) return;
      e.stopImmediatePropagation(); // 메뉴가 열려 있으면 게임(input.js·main.js)에는 키를 안 보냄
      const k = e.code;
      const a = document.activeElement;
      const inPage = a && pageEl.contains(a);
      // Esc, 또는 메뉴 보조 키(조작키에서 정한 키)
      if (k === 'Escape' || (!inPage || !(a && a.closest('.gm-keys-panel'))) && actionsFor(k).includes('menu')) {
        e.preventDefault();
        if (page && inPage) act('closePage');
        else doClose();
        return;
      }
      // 설정 화면: PageUp / PageDown (패드 LB / RB) = 탭 넘기기
      if ((k === 'PageUp' || k === 'PageDown') && (page === 'settings' || page === 'keys')) {
        e.preventDefault();
        const tabs = ['general', 'keys', 'pad'];
        const next = tabs[(tabs.indexOf(setPanel.tab) + (k === 'PageUp' ? 2 : 1)) % 3];
        setPanel.showTab(next);
        uiSound('toggle');
        const f = pageBody.querySelector(`.gm-tab[data-tab="${next}"]`);
        if (f) f.focus({ preventScroll: true });
        return;
      }
      const dir = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', KeyW: 'up', KeyS: 'down', KeyA: 'left', KeyD: 'right' }[k];
      if (dir) {
        e.preventDefault();
        if (inPage && a.dataset && a.dataset.adjust && (dir === 'left' || dir === 'right')) {
          setPanel.adjust(a.dataset.adjust, dir === 'left' ? -1 : 1);
          return;
        }
        // 메뉴 목록 → 오른쪽 칸으로 (설정이 열려 있으면)
        if (!inPage && dir === 'right' && page) {
          const first = pageBody.querySelector('[data-nav]');
          if (first) (first.focus({ preventScroll: true }), uiSound('move'));
          return;
        }
        if (inPage && dir === 'left' && !(a.dataset && a.dataset.adjust)) {
          // 조작키 칸처럼 옆에 버튼이 더 있으면 그쪽으로, 없으면 왼쪽 메뉴로
          if (spatialMove(pageEl, 'left')) return uiSound('move');
          const back = side.querySelector(`[data-act="${page}"]`);
          if (back) (back.focus({ preventScroll: true }), uiSound('move'));
          return;
        }
        if (spatialMove(inPage ? pageEl : side.querySelector('.pm-list'), dir)) uiSound('move');
        return;
      }
      if ((k === 'Enter' || k === 'NumpadEnter' || k === 'Space') && a && a.dataset && a.dataset.adjust) {
        e.preventDefault();
        setPanel.adjust(a.dataset.adjust, 1);
        return;
      }
      if ((k === 'Enter' || k === 'NumpadEnter') && (!a || a === document.body)) {
        e.preventDefault();
        doClose();
      }
    },
    true,
  );

  return {
    get isOpen() {
      return open;
    },
    open: doOpen,
    close: () => doClose(false),
    toggle() {
      open ? doClose() : doOpen();
    },
    refreshInfo: renderInfo,
    el: root,
  };
}
