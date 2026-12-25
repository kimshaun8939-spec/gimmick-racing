import { designIcon } from './ui/icons.js';
import { t } from './i18n.js';
// 터치 조작 (휴대폰·태블릿). input.js가 read()에 섞음 → main.js는 몰라도 됨
//   - 왼쪽: 조향 (끌기 패드 = 처음 닿은 곳에서 옆으로 끈 만큼 아날로그 / 버튼 = ◀ ▶)
//   - 오른쪽: 가속(큰 버튼) · 브레이크 (비행 중에는 상승 · 하강 버튼이 더 생김, 드리프트 버튼은 2026-11-15에 없앰)
//   - 작은 버튼: ↺ 복귀 · ☰ 메뉴 · 그 아래 👁 시점 바꾸기 (2026-11-12, 백미러와 안 겹치게 아래 줄)
//   - 기울여 조향 (DeviceOrientation, 설정에서 켬, 기본 끔). iPhone은 처음 켤 때 허락을 물어봄
//   - 세로 화면으로 달리면 "가로로 돌려 주세요" 안내
//   설정: touchCtl ('auto' | 'on' | 'off'), touchSteer ('buttons' | 'drag' | 'tilt'), touchSize ('s' | 'm' | 'l')
import { settings } from './settings.js';

const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
// 휴대폰·태블릿 = 주 입력이 손가락 (pointer: coarse). 터치 화면 노트북은 마우스가 주 입력이라 아님 →
// 그래도 화면을 손가락으로 실제로 만지면 그때부터 버튼을 보여 줌
let touchSeen = false;
const coarsePointer = matchMedia('(pointer: coarse)');
export const isTouchDevice = () => touchSeen || coarsePointer.matches;
export const touchMode = () => isTouchDevice() || settings.get('touchCtl') === 'on';

export function syncTouchMode() {
  const mobile = touchMode();
  const classes = document.documentElement.classList;
  if (classes.contains('touch-mode') === mobile) return;
  classes.toggle('touch-mode', mobile);
  window.dispatchEvent(new Event('gimmick:control-device'));
}

coarsePointer.addEventListener('change', syncTouchMode);
window.addEventListener('pointerdown', (e) => {
  if (e.pointerType !== 'touch' || touchSeen) return;
  touchSeen = true;
  syncTouchMode();
}, { capture: true, passive: true });

const state = { steer: 0, throttle: 0, brake: 0, climb: false, dive: false, rush: false };
const actionListeners = new Set();
let releaseAll = () => {};
let root = null, mounted = false, lastTouchUse = 0, tiltVal = 0, tiltOn = false, tiltReady = false;

export function touchSteeringCue(side) {
  const choice = settings.get('touchSteer');
  const direction = side === 'left' ? t("left") : t("right_side");
  if (choice === 'tilt') return side ? direction + t("tilt_to") : t("tilt");
  if (choice === 'drag') return side ? direction + t("to_drag_with") : t("drag_the_left_screen");
  return side ? (side === 'left' ? '◀' : '▶') : '◀ ▶';
}

export function touchSteeringHint() {
  const choice = settings.get('touchSteer');
  if (choice === 'tilt') return t("tilt_your_phone_left_and_right");
  if (choice === 'drag') return t("the_left_screen_is_bent_so");
  return t("left_while_pressing_the_button");
}

function vibrate() {
  if (!settings.get('touchVibe') || !navigator.vibrate || navigator.userActivation?.hasBeenActive === false) return;
  try { navigator.vibrate(8); } catch {}
}

// PC에서 한 번 만진 뒤 키보드로 돌아오면 터치 HUD가 계속 남지 않게 함.
// capture로 메뉴가 키를 막기 전에 처리. 휴대폰·태블릿과 강제 켜기 설정은 유지.
window.addEventListener('keydown', (e) => {
  if (!e.isTrusted || e.gmPad || !touchSeen || coarsePointer.matches || e.target.closest?.('input, textarea, select, [contenteditable]')) return;
  touchSeen = false;
  syncTouchMode();
  lastTouchUse = 0;
  releaseAll();
  update();
}, { capture: true });

/** 메뉴 키처럼 (main.js가 Esc로 메뉴를 엶). input.js는 gmPad 표시가 있는 키를 무시 */
function sendEsc() {
  const ev = new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape', bubbles: true, cancelable: true });
  ev.gmPad = true;
  window.dispatchEvent(ev);
}

/** 켜져야 하나 (설정 + 기기) */
export function touchWanted() {
  return settings.get('touchCtl') !== 'off' && touchMode();
}

/** 화면 위 버튼들을 지금 보여 줘야 하나 (메뉴·결과·확인 창·튜토리얼 설명 중에는 숨김) */
function blocked() {
  const q = (s) => document.querySelector(s);
  if (q('#pauseMenu.on') || q('#results.on') || q('.gm-confirm, .te-dialog[open]') || q('#lobby') || document.body.classList.contains('replaying')) return true;
  const g = window.game;
  if (g && g.tutorial && ['card', 'demo'].includes(g.tutorial.phase)) return true;
  const ld = q('#loading');
  return !!(ld && !ld.classList.contains('out'));
}

export function touchButtons() {
  return `
    <div class="tc-steerbtns"><button type="button" class="tc-btn tc-left" data-touch-key="left" data-hold="left" aria-label="${t("steering_to_the_left")}">${designIcon('arrowLeft', '◀', 19)}</button><button type="button" class="tc-btn tc-right" data-touch-key="right" data-hold="right" aria-label="${t("steering_to_the_right")}">${designIcon('arrowRight', '▶', 19)}</button></div>
    <button type="button" class="tc-btn tc-gas" data-touch-key="throttle" data-hold="throttle" aria-label="${t("acceleration")}"><b>${designIcon('arrowUp', '▲', 20)}</b><small>${t("acceleration")}</small></button>
    <button type="button" class="tc-btn tc-brake" data-touch-key="brake" data-hold="brake" aria-label="${t("brake")}"><b>${designIcon('brake', '▼', 20)}</b><small class="lb">${t("brake")}</small></button>
    <button type="button" class="tc-btn tc-climb" data-touch-key="climb" data-hold="climb" aria-label="${t("rising")}"><b>${designIcon('arrowUp', '⬆', 20)}</b><small>${t("rising")}</small></button>
    <button type="button" class="tc-btn tc-rush" data-hold="rush" aria-label="${t("rush")}"><b>${designIcon('bolt', '⚡', 20)}</b><small>${t("rush")}</small></button>
    <button type="button" class="tc-btn tc-dive" data-touch-key="dive" data-hold="dive" aria-label="${t("descent_2")}"><b>${designIcon('arrowDown', '⬇', 20)}</b><small>${t("descent_2")}</small></button>
    <div class="tc-small"><button type="button" class="tc-btn tc-mini" data-touch-key="respawn" data-tap="respawn" aria-label="${t("return_to_the_road")}">${designIcon('restart', '↺', 16)}<small>${t("comeback")}</small></button><button type="button" class="tc-btn tc-mini tc-cam" data-touch-key="camView" data-tap="camView" aria-label="${t("change_the_point_of_view")}">${designIcon('eye', '👁', 16)}<small>${t("point_of_view")}</small></button></div>
    <button type="button" class="tc-btn tc-mini tc-menu" data-touch-key="menu" data-tap="menu" aria-label="${t("menu_2")}">${designIcon('menu', '☰', 16)}<small>${t("menu_2")}</small></button>`;
}

const layoutKey = 'gimmick.touchLayout';
const buttonGap = 4;
function loadLayout() {
  try {
    const layout = JSON.parse(localStorage.getItem(layoutKey));
    return layout && typeof layout === 'object' && !Array.isArray(layout) ? layout : {};
  } catch { return {}; }
}
let savedLayout = loadLayout();
let layoutVersion = 0;

export function readTouchLayout() {
  return structuredClone(savedLayout);
}

export function saveTouchLayout(layout) {
  try { localStorage.setItem(layoutKey, JSON.stringify(layout)); } catch { return false; }
  savedLayout = layout;
  layoutVersion++;
  update();
  return true;
}

export function measureTouchButtons(surface) {
  surface.classList.remove('tc-placed');
  surface.classList.add('tc-measure');
  const rect = surface.getBoundingClientRect();
  const width = surface.clientWidth, height = surface.clientHeight;
  const ratio = rect.width / width;
  const css = getComputedStyle(surface);
  const bounds = {
    left: parseFloat(css.paddingLeft), top: parseFloat(css.paddingTop),
    right: width - parseFloat(css.paddingRight), bottom: height - parseFloat(css.paddingBottom),
  };
  const buttons = [...surface.querySelectorAll('[data-touch-key]')].map(el => {
    const box = el.getBoundingClientRect();
    return {
      el, id: el.dataset.touchKey, width: el.offsetWidth, height: el.offsetHeight,
      x: (box.left + box.width / 2 - rect.left) / ratio,
      y: (box.top + box.height / 2 - rect.top) / ratio,
    };
  });
  surface.classList.remove('tc-measure');
  return { width, height, bounds, buttons };
}

export function fitTouchButton(button, x, y, scale, opacity, bounds) {
  const fit = Math.min(scale, (bounds.right - bounds.left) / button.width, (bounds.bottom - bounds.top) / button.height);
  const hw = button.width * fit / 2, hh = button.height * fit / 2;
  return { x: clamp(x, bounds.left + hw, bounds.right - hw), y: clamp(y, bounds.top + hh, bounds.bottom - hh), scale, fit, opacity, hw, hh };
}

export function touchButtonsOverlap(a, b) {
  return Math.abs(a.x - b.x) + 0.01 < a.hw + b.hw + buttonGap
    && Math.abs(a.y - b.y) + 0.01 < a.hh + b.hh + buttonGap;
}

// 화면 비율이 바뀌어서 겹치면 가까운 빈 자리로 옮겨요. 저장한 비율은 유지해요.
function closestFreeSpot(button, placed, bounds) {
  if (!placed.some(other => touchButtonsOverlap(button, other))) return button;
  const xs = [button.x, bounds.left + button.hw, bounds.right - button.hw];
  const ys = [button.y, bounds.top + button.hh, bounds.bottom - button.hh];
  for (const other of placed) {
    xs.push(other.x - other.hw - button.hw - buttonGap, other.x + other.hw + button.hw + buttonGap);
    ys.push(other.y - other.hh - button.hh - buttonGap, other.y + other.hh + button.hh + buttonGap);
  }
  let best, distance = Infinity;
  for (const x of xs) for (const y of ys) {
    if (x < bounds.left + button.hw || x > bounds.right - button.hw || y < bounds.top + button.hh || y > bounds.bottom - button.hh) continue;
    const d = (x - button.x) ** 2 + (y - button.y) ** 2;
    if (d >= distance) continue;
    const spot = { ...button, x, y };
    if (placed.some(other => touchButtonsOverlap(spot, other))) continue;
    best = spot;
    distance = d;
  }
  return best;
}

const numberIn = (value, fallback, min, max) => Number.isFinite(value) ? clamp(value, min, max) : fallback;
export function positionTouchButtons(geometry, layout) {
  const { buttons, bounds, width, height } = geometry;
  const order = [...buttons].sort((a, b) => Number(!!layout[b.id]) - Number(!!layout[a.id]));
  const positions = {};
  for (const button of order) {
    const pref = layout[button.id] || {};
    const scale = numberIn(pref.scale, 1, 0.6, 2.5);
    const opacity = numberIn(pref.opacity, 1, 0.2, 1);
    const x = numberIn(pref.x, button.x / width, 0, 1) * width;
    const y = numberIn(pref.y, button.y / height, 0, 1) * height;
    const placed = Object.values(positions);
    const spot = closestFreeSpot(fitTouchButton(button, x, y, scale, opacity, bounds), placed, bounds);
    if (!spot) return gridTouchButtons(geometry, layout);
    positions[button.id] = { ...spot, scale };
  }
  return positions;
}

// 아주 작은 창에서도 아홉 개가 들어가도록 빈 자리가 없을 때만 칸으로 나눠요.
function gridTouchButtons({ buttons, bounds }, layout) {
  const w = (bounds.right - bounds.left) / 3;
  const h = (bounds.bottom - bounds.top) / 3;
  return Object.fromEntries(buttons.map((button, i) => {
    const pref = layout[button.id] || {};
    const scale = numberIn(pref.scale, 1, 0.6, 2.5);
    const opacity = numberIn(pref.opacity, 1, 0.2, 1);
    const x = bounds.left + (i % 3 + 0.5) * w;
    const y = bounds.top + (Math.floor(i / 3) + 0.5) * h;
    const fit = Math.min(scale, w * 0.8 / button.width, h * 0.8 / button.height);
    return [button.id, { ...fitTouchButton(button, x, y, fit, opacity, bounds), scale }];
  }));
}

export function drawTouchButtons(surface, geometry, positions) {
  surface.classList.add('tc-placed');
  // 러시 버튼은 상승 버튼과 같은 자리 (땅에서는 러시, 비행 중에는 상승)
  const rush = surface.querySelector('.tc-rush');
  for (const { el: button, id } of geometry.buttons) {
    const { x, y, fit, opacity } = positions[id];
    for (const el of id === 'climb' && rush ? [button, rush] : [button]) {
      el.style.setProperty('--tc-x', `${x}px`);
      el.style.setProperty('--tc-y', `${y}px`);
      el.style.setProperty('--tc-scale', fit);
      el.style.setProperty('--tc-opacity', opacity);
    }
  }
}

function build() {
  root = document.createElement('div');
  root.id = 'touchCtl';
  root.innerHTML = `
    <div class="tc-zone" data-z="steer"><div class="tc-base"><i class="tc-knob"></i><span class="l">◀</span><span class="r">▶</span></div></div>
    ${touchButtons()}
    <div class="tc-tilt">${t("tilting_steering")}</div>
    <div id="rotateHint"><div class="box"><div class="ph">📱</div><b>${t("please_turn_it_horizontally")}</b><small>${t("the_horizontal_screen_looks_much_better")}</small><button class="gm-btn small" data-rot>${t("i_ll_do_it_vertically")}</button></div></div>`;
  document.body.appendChild(root);

  const held = { left: new Set(), right: new Set(), throttle: new Set(), brake: new Set(), climb: new Set(), dive: new Set(), rush: new Set() };
  const steering = new Map();
  const holdButtons = [...root.querySelectorAll('[data-hold]')];
  const sync = () => {
    state.throttle = held.throttle.size ? 1 : 0;
    state.brake = held.brake.size ? 1 : 0;
    state.dive = held.dive.size > 0;
    state.rush = held.rush.size > 0;
    state.climb = held.climb.size > 0; // 상승 버튼은 비행 중에만 보임
    holdButtons.forEach((b) => b.classList.toggle('on', held[b.dataset.hold].size > 0));
  };
  const cap = (el, id) => {
    try {
      el.setPointerCapture(id);
    } catch {}
  };
  // 누르고 있는 버튼 (여러 손가락 동시에)
  root.querySelectorAll('[data-hold]:not(.tc-left, .tc-right)').forEach((b) => {
    const k = b.dataset.hold;
    b.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      lastTouchUse = performance.now();
      cap(b, e.pointerId);
      held[k].add(e.pointerId);
      sync();
      if (k !== 'throttle') vibrate();
    });
    const up = (e) => {
      held[k].delete(e.pointerId);
      sync();
    };
    b.addEventListener('pointerup', up);
    b.addEventListener('pointercancel', up);
    b.addEventListener('lostpointercapture', up);
    b.addEventListener('contextmenu', (e) => e.preventDefault());
  });
  // 조향 손가락만 따로 잡아요. 버튼 사이의 틈에서는 직전 방향을 유지하고,
  // 반대 버튼에 닿으면 바꿔요. 살짝 벗어나도 유지되지만 멀리 밀면 풀려요.
  const arrows = root.querySelector('.tc-steerbtns');
  const arrowLeft = arrows.querySelector('.tc-left');
  const arrowRight = arrows.querySelector('.tc-right');
  const steerPointer = (id, direction) => {
    const previous = steering.get(id);
    if (previous === direction) return;
    if (previous) held[previous].delete(id);
    if (direction) {
      held[direction].add(id);
      vibrate();
    }
    steering.set(id, direction);
    sync();
  };
  arrows.addEventListener('pointerdown', (e) => {
    const direction = e.target.closest('[data-hold]')?.dataset.hold;
    if (!direction || e.button !== 0) return;
    e.preventDefault();
    lastTouchUse = performance.now();
    cap(e.target.closest('[data-hold]'), e.pointerId);
    steerPointer(e.pointerId, direction);
  });
  arrows.addEventListener('pointermove', (e) => {
    if (!steering.has(e.pointerId)) return;
    const { clientX: x, clientY: y, pointerId: id } = e;
    const near = (box, margin = 0) => x >= box.left - margin && x <= box.right + margin
      && y >= box.top - margin && y <= box.bottom + margin;
    const left = arrowLeft.getBoundingClientRect(), right = arrowRight.getBoundingClientRect();
    if (near(left)) steerPointer(id, 'left');
    else if (near(right)) steerPointer(id, 'right');
    else if (!near(left, 22) && !near(right, 22)) steerPointer(id, null);
  });
  const arrowUp = (e) => {
    if (!steering.has(e.pointerId)) return;
    steerPointer(e.pointerId, null);
    steering.delete(e.pointerId);
  };
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) arrows.addEventListener(type, arrowUp);
  arrows.addEventListener('contextmenu', (e) => e.preventDefault());
  // 메뉴는 클릭이 끝난 뒤 열어요. pointerdown에서 열면 같은 손가락의 click이
  // 새 메뉴의 빈 배경으로 넘어가 창이 곧바로 닫힐 수 있어요.
  root.querySelector('[data-tap="menu"]').addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    lastTouchUse = performance.now();
    sendEsc();
  });
  // 한 번 누르는 버튼
  root.querySelectorAll('[data-tap]:not([data-tap="menu"])').forEach((b) =>
    b.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      lastTouchUse = performance.now();
      for (const fn of actionListeners) fn(b.dataset.tap);
      b.classList.add('on');
      setTimeout(() => b.classList.remove('on'), 140);
    }),
  );
  // 끌기 패드: 닿은 곳이 가운데, 옆으로 RANGE px 끌면 끝까지
  const zone = root.querySelector('.tc-zone'), base = root.querySelector('.tc-base'), knob = root.querySelector('.tc-knob');
  let sp = null; // { id, x0 }
  const RANGE = () => (settings.values.touchSize === 'l' ? 80 : settings.values.touchSize === 's' ? 55 : 68);
  const homeBase = () => {
    base.style.left = '';
    base.style.top = '';
    knob.style.transform = '';
    base.classList.remove('on');
  };
  zone.addEventListener('pointerdown', (e) => {
    if (sp) return;
    e.preventDefault();
    lastTouchUse = performance.now();
    cap(zone, e.pointerId);
    const r = zone.getBoundingClientRect();
    sp = { id: e.pointerId, x0: e.clientX };
    base.style.left = `${e.clientX - r.left}px`;
    base.style.top = `${e.clientY - r.top}px`;
    base.classList.add('on');
    state.steer = 0;
  });
  zone.addEventListener('pointermove', (e) => {
    if (!sp || e.pointerId !== sp.id) return;
    const dx = clamp((e.clientX - sp.x0) / RANGE(), -1, 1);
    // 가운데 조금은 무시 + 살짝 곡선 (작게 끌면 섬세하게)
    const a = Math.abs(dx) < 0.06 ? 0 : Math.sign(dx) * Math.pow((Math.abs(dx) - 0.06) / 0.94, 1.3);
    state.steer = a;
    knob.style.transform = `translateX(${dx * RANGE()}px)`;
  });
  const zoneUp = (e) => {
    if (!sp || e.pointerId !== sp.id) return;
    sp = null;
    state.steer = 0;
    homeBase();
  };
  zone.addEventListener('pointerup', zoneUp);
  zone.addEventListener('pointercancel', zoneUp);
  zone.addEventListener('lostpointercapture', zoneUp);
  // 조향 버튼 모드 → steer는 read()에서 held로 계산
  touch._held = held;
  // 메뉴·결과 화면이 뜨면 누르고 있던 것 모두 놓기 (손가락을 뗀 신호를 못 받을 수 있음)
  releaseAll = () => {
    for (const k in held) held[k].clear();
    steering.clear();
    sp = null;
    state.steer = 0;
    tiltVal = 0;
    homeBase();
    sync();
  };
  root.querySelector('[data-rot]').addEventListener('click', () => {
    try {
      sessionStorage.setItem('gimmick.portraitOk', '1');
    } catch {}
    document.body.classList.add('rotate-ok');
    update();
  });
  try {
    if (sessionStorage.getItem('gimmick.portraitOk')) document.body.classList.add('rotate-ok');
  } catch {}
  // 화면 아무 데나 처음 만질 때: 기울기 허락 받기 (iPhone)
  window.addEventListener('pointerdown', askTilt, { capture: true });
  // 설정에서 기울이기를 켜는 순간 (누른 손가락 = 허락 물어볼 수 있는 때)
  settings.onChange((k, v) => {
    if (k !== 'touchSteer') return;
    releaseAll();
    if (v === 'tilt') {
      tiltAsked = false;
      askTilt();
    }
  });
  // 다른 앱으로 갔다 오면 누르고 있던 것 놓기
  window.addEventListener('blur', () => releaseAll());
  document.addEventListener('visibilitychange', () => document.hidden && releaseAll());
}

// ------------------------------------------------------------------ 기울여 조향
let tiltAsked = false, tiltListening = false;
function onOrient(e) {
  if (!touchWanted() || settings.get('touchSteer') !== 'tilt') return;
  const ang = (screen.orientation && screen.orientation.angle) ?? window.orientation ?? 0;
  // 가로(90): 앞뒤 기울기(beta)가 핸들, 반대 가로(270/-90): 반대로, 세로: 좌우 기울기(gamma)
  let v = ang === 90 ? e.beta : ang === 270 || ang === -90 ? -e.beta : e.gamma;
  if (!Number.isFinite(v)) return;
  tiltReady = true;
  v = clamp(v / 28, -1, 1);
  tiltVal = Math.abs(v) < 0.08 ? 0 : v;
}
function listenTilt() {
  if (tiltListening) return;
  tiltListening = true;
  window.addEventListener('deviceorientation', onOrient);
}
function askTilt() {
  if (settings.get('touchSteer') !== 'tilt' || tiltAsked) return;
  tiltAsked = true;
  const D = window.DeviceOrientationEvent;
  if (D && typeof D.requestPermission === 'function') {
    D.requestPermission()
      .then((r) => r === 'granted' && listenTilt())
      .catch(() => {});
  } else if (D) listenTilt();
}

// ------------------------------------------------------------------ 매 프레임: 보이기·숨기기
function frame() {
  requestAnimationFrame(frame);
  update();
}
// 창이 숨겨져 rAF가 멈춰도 (game.tick) read()에서 같이 부름
const setText = (el, t) => {
  if (el.textContent !== t) el.textContent = t;
};
let placedLayout = '';
function update() {
  if (!root) return;
  const want = touchWanted();
  const show = want && !blocked();
  document.body.classList.toggle('touch-on', want);
  if (!show && root.classList.contains('show')) releaseAll();
  root.classList.toggle('show', show);
  const choice = settings.get('touchSteer');
  root.classList.toggle('btnsteer', choice !== 'drag');
  root.dataset.size = settings.values.touchSize || 'm';
  const nextTilt = want && choice === 'tilt' && tiltReady;
  if (nextTilt && !tiltOn) {
    const angle = tiltVal;
    releaseAll();
    tiltVal = angle;
  }
  tiltOn = nextTilt;
  root.classList.toggle('tilt', tiltOn);
  if (want && choice === 'tilt' && typeof window.DeviceOrientationEvent?.requestPermission !== 'function') askTilt();
  const g = window.game, car = g && g.car;
  const fly = !!(car && car.mode === 'fly');
  root.classList.toggle('fly', fly);
  if (show) {
    const key = `${innerWidth}:${innerHeight}:${root.dataset.size}:${layoutVersion}`;
    if (placedLayout !== key) {
      releaseAll();
      const geometry = measureTouchButtons(root);
      if (geometry.buttons.some(button => !button.width || !button.height)) return;
      drawTouchButtons(root, geometry, positionTouchButtons(geometry, savedLayout));
      placedLayout = key;
    }
  }
  setText(root.querySelector('.tc-brake .lb'), fly ? t("deceleration") : t("brake"));
  // 레이스 중 세로 화면 → 돌려 달라는 안내
  root.classList.toggle('racing', !!(g && g.race && !blocked()));
}

export const touch = {
  /** 게임 화면에 버튼 만들기 (input.js가 부름, 한 번만) */
  mount() {
    if (mounted || typeof document === 'undefined') return;
    mounted = true;
    const go = () => {
      build();
      requestAnimationFrame(frame);
    };
    if (document.body) go();
    else document.addEventListener('DOMContentLoaded', go, { once: true });
  },
  /** 회전 안내가 실제로 보일 때만 멈춰요. */
  get rotationHold() {
    update();
    const hold = !!root && root.classList.contains('show') && root.classList.contains('racing')
      && !document.body.classList.contains('rotate-ok') && matchMedia('(orientation: portrait)').matches;
    if (hold) releaseAll();
    return hold;
  },
  /** 지금 터치 입력 (메뉴가 떠 있거나 꺼져 있으면 0) */
  read() {
    const out = { steer: 0, steerButton: 0, throttle: 0, brake: 0, climb: false, dive: false, rush: false };
    update();
    if (!root || !root.classList.contains('show')) return out;
    out.steer = tiltOn ? tiltVal : state.steer;
    if (root.classList.contains('btnsteer') && !tiltOn && touch._held) {
      out.steerButton = Number(touch._held.right.size > 0) - Number(touch._held.left.size > 0);
    }
    out.throttle = state.throttle;
    out.brake = state.brake;
    out.climb = state.climb;
    out.dive = state.dive;
    out.rush = state.rush;
    return out;
  },
  /** 마지막에 쓴 게 터치인가 */
  usingTouch: () => !!root && root.classList.contains('show') && lastTouchUse > 0,
  lastUse: () => lastTouchUse,
  /** 한 번 누르는 버튼 (복귀) → input.js가 "이번 프레임에 눌림"으로 */
  onAction(fn) {
    actionListeners.add(fn);
    return () => actionListeners.delete(fn);
  },
  get el() {
    return root;
  },
};
