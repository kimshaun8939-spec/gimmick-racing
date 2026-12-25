import { t } from './i18n.js';
// 조작키 배치 + 내 설정: gimmick.keyPreset에 배치, gimmick.keys에 커스텀 저장 (예전에 저장된 '드리프트' 키는 2026-11-15부터 읽을 때 무시)
//   - input.js가 이 표를 보고 키를 행동으로 바꿈 (게임 코드는 행동만 봄)
//   - 예전 코드가 input.wasPressed('KeyR')처럼 "기본 키 이름"으로 물어봐도, 그 키의 행동(복귀)으로 바꿔서 답함 (LEGACY)
//   - 설정 화면의 "조작키" 탭(createKeybindPanel)에서 클릭 → 새 키 누르기로 바꿈. 겹치면 경고
//   - 키 이름은 e.code(자판 위치) 기준이라 한글 입력 상태여도 똑같이 동작
//
// 행동 목록을 바꾸려면 ACTIONS만 고치면 됨. ctx: 'ground' = 땅에서만, 'fly' = 비행 중에만 (둘은 같은 키를 써도 안 겹침)

const STORE = 'gimmick.keys';
const PRESET_STORE = 'gimmick.keyPreset';

/** 행동 목록: id, 묶음, 이름, 설명, 기본 키 [기본, 보조], ctx(언제 쓰는지), lock(바꿀 수 없는 칸 번호) */
export const ACTIONS = [
  { group: t("driving_2"), id: 'throttle', label: t("acceleration"), desc: t("press_and_hold_the_pedal_slowly"), def: ['KeyW', 'ArrowUp'] },
  { group: t("driving_2"), id: 'brake', label: t("break_reverse"), desc: t("press_while_standing"), def: ['KeyS', 'ArrowDown'] },
  { group: t("driving_2"), id: 'left', label: t("to_the_left"), desc: t("turn_left_during_flight_and_turn"), def: ['KeyA', 'ArrowLeft'] },
  { group: t("driving_2"), id: 'right', label: t("to_the_right"), desc: t("tilt_to_the_right_during_flight"), def: ['KeyD', 'ArrowRight'] },
  { group: t("driving_2"), id: 'booster', label: t("use_of_items"), desc: t("write_items_in_power_up_races"), def: ['KeyE', null] },
  { group: t("driving_2"), id: 'rush', label: t("rush_use"), desc: t("rush_key_desc"), def: ['Space', null], ctx: 'ground' },
  { group: t("flight_2"), id: 'climb', label: t("takeoff_rise"), desc: t("take_off_at_about_94_km"), def: ['Space', null], ctx: 'fly' },
  { group: t("flight_2"), id: 'dive', label: t("descent_2"), desc: t("the_rider_down"), def: ['ShiftLeft', null], ctx: 'fly' },
  { group: t("shifting"), id: 'gearbox', label: t("auto_manual_shifting"), desc: '', def: ['KeyT', null] },
  { group: t("shifting"), id: 'shiftUp', label: t("gear_raising_manual"), desc: '', def: ['KeyX', null] },
  { group: t("shifting"), id: 'shiftDown', label: t("gear_off_manual"), desc: '', def: ['KeyZ', null] },
  { group: t("race"), id: 'respawn', label: t("return_to_the_road"), desc: t("when_you_get_off_the_road"), def: ['KeyR', null] },
  { group: t("race"), id: 'restart', label: t("race_again"), desc: t("only_on_the_resulting_screen"), def: ['Enter', null] },
  { group: t("race"), id: 'menu', label: t("menu_pause"), desc: t("esc_is_always_on_the_menu"), def: ['Escape', null], lock: [0] },
  { group: t("help_screen_2"), id: 'camView', label: t("change_the_point_of_view"), desc: t("basic_near_chase_far_chase_bonnet_2"), def: ['KeyV', null] },
  { group: t("help_screen_2"), id: 'racingLine', label: t("turning_on_off_the_racing_line"), desc: '', def: ['KeyL', null] },
  { group: t("help_screen_2"), id: 'sound', label: t("turning_off_on_the_sound"), desc: '', def: ['KeyN', null] },
];
const BY_ID = Object.fromEntries(ACTIONS.map((a) => [a.id, a]));

/** 예전 코드가 쓰던 "기본 키 이름" → 행동 (input.wasPressed('KeyR') → 복귀 키가 눌렸나) */
export const LEGACY = {
  Enter: 'restart', KeyR: 'respawn', KeyT: 'gearbox', KeyN: 'sound', KeyL: 'racingLine',
  KeyE: 'booster', KeyX: 'shiftUp', KeyZ: 'shiftDown', KeyV: 'camView',
};

/** 바꿀 수 없는 키 (메뉴·브라우저용) */
const RESERVED = new Set(['Escape', 'Tab', 'MetaLeft', 'MetaRight', 'ContextMenu', 'F5', 'F11', 'F12', 'PrintScreen']);

// 왼쪽·오른쪽 구분이 있는 키: 한쪽만 정해 두면 반대쪽도 같은 행동 (반대쪽을 따로 정했으면 그쪽을 따름)
const TWIN = {
  ShiftLeft: 'ShiftRight', ShiftRight: 'ShiftLeft', ControlLeft: 'ControlRight', ControlRight: 'ControlLeft',
  AltLeft: 'AltRight', AltRight: 'AltLeft', NumpadEnter: 'Enter',
};

const defaults = () => Object.fromEntries(ACTIONS.map((a) => [a.id, [...a.def]]));

// 고정 배치는 커스텀 저장값을 덮어쓰지 않음. 땅/비행 전용 키 공유만 허용.
export const PRESETS = [
  { id: 'wasd', name: t("wasd_default"), desc: t("i_drive_with_the_familiar_wasd"), overrides: {} },
  { id: 'split', name: t("share_your_hands"), desc: t("steering_with_left_hand_acceleration_and"), overrides: {
    throttle: ['KeyK', 'KeyW'], brake: ['KeyL', 'KeyS'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'],
    racingLine: ['KeyG', null],
  } },
  { id: 'split2', name: t("opposite_of_both_hands"), desc: t("steering_with_the_right_hand_arrow"), overrides: {
    throttle: ['KeyD', null], brake: ['KeyS', null], left: ['ArrowLeft', null], right: ['ArrowRight', null],
  } },
  { id: 'arrows', name: t("arrow_keys"), desc: t("driving_and_flying_with_the_arrow"), overrides: {
    throttle: ['ArrowUp', null], brake: ['ArrowDown', null], left: ['ArrowLeft', null], right: ['ArrowRight', null],
    climb: ['Space', null], dive: ['ControlRight', 'Slash'],
  } },
  { id: 'custom', name: t("my_settings"), desc: t("remember_the_key_you_changed_directly") },
];
const copyBinds = (b) => Object.fromEntries(ACTIONS.map(a => [a.id, [...b[a.id]]]));
const presetBinds = (id) => ({ ...defaults(), ...Object.fromEntries(Object.entries(PRESETS.find(p => p.id === id)?.overrides || {}).map(([a, ks]) => [a, [...ks]])) });

/** 실제 입력 조회와 같은 방식으로 Shift/Ctrl의 반대쪽 보조 동작까지 검사. */
export function bindingConflicts(b) {
  const result = [];
  const codes = new Set([...Object.values(b).flat().filter(Boolean), ...Object.keys(TWIN)]);
  for (const code of codes) {
    let acts = ACTIONS.filter(a => (b[a.id] || []).includes(code));
    if (!acts.length && TWIN[code]) acts = ACTIONS.filter(a => (b[a.id] || []).includes(TWIN[code]));
    for (let i = 0; i < acts.length; i++) for (let j = i + 1; j < acts.length; j++) {
      const a = acts[i], other = acts[j];
      if (overlap(a, other)) result.push({ code, id: a.id, other: other.id });
    }
  }
  return result;
}
export function presetConflicts(id) {
  return bindingConflicts(id === 'custom' ? customBinds : presetBinds(id));
}
for (const p of PRESETS.filter(p => p.id !== 'custom')) {
  if (presetConflicts(p.id).length) throw new Error(`${t("the_placement_of_the_control_keys")} ` + p.id);
}

function load() {
  const b = defaults();
  try {
    const saved = JSON.parse(localStorage.getItem(STORE) || '{}') || {};
    for (const [id, keys] of Object.entries(saved.binds || saved)) {
      if (!BY_ID[id] || !Array.isArray(keys)) continue;
      const a = BY_ID[id];
      b[id] = Array.from({ length: 2 }, (_, i) => i).map((s) => ((a.lock || []).includes(s) ? a.def[s] : typeof keys[s] === 'string' && keys[s] ? keys[s] : null));
    }
    // 러시 키가 생기기 전(2026-12-25)에 저장한 '내 설정': 기본 키를 이미 다른 데 쓰면 빈 키로
    if (!(saved.binds || saved).rush)
      b.rush = [['Space', 'KeyF', 'KeyC', 'KeyB', 'KeyQ'].find((k) => !bindingConflicts({ ...b, rush: [k, null] }).some((c) => c.id === 'rush' || c.other === 'rush')) || null, null];
  } catch {}
  return b;
}

let customBinds = load();
function loadPreset() {
  try {
    const saved = localStorage.getItem(PRESET_STORE);
    if (PRESETS.some(p => p.id === saved)) return saved;
    // 예전 커스텀 사용자는 키를 그대로 이어받음. 새 사용자는 WASD.
    return ACTIONS.some(a => JSON.stringify(customBinds[a.id]) !== JSON.stringify(a.def)) ? 'custom' : 'wasd';
  } catch { return 'wasd'; }
}
let selectedPreset = loadPreset();
let binds = selectedPreset === 'custom' ? copyBinds(customBinds) : presetBinds(selectedPreset);
let lookup = null; // 키 → [행동 id]
const listeners = new Set();

function rebuild() {
  lookup = new Map();
  for (const a of ACTIONS)
    for (const k of binds[a.id]) {
      if (!k) continue;
      if (!lookup.has(k)) lookup.set(k, []);
      if (!lookup.get(k).includes(a.id)) lookup.get(k).push(a.id);
    }
}
rebuild();

function save() {
  try {
    localStorage.setItem(PRESET_STORE, selectedPreset);
    if (selectedPreset === 'custom') localStorage.setItem(STORE, JSON.stringify({ v: 1, binds: customBinds }));
  } catch {}
}
function changed() {
  if (selectedPreset === 'custom') customBinds = copyBinds(binds);
  rebuild();
  save();
  for (const fn of listeners) fn(binds);
}

/**
 * 게임에서 지금 쓰는 기능 (꺼진 기능의 키는 조작법·조작키·불러오는 화면에서 숨김)
 *   booster: data/car.json의 booster.enabled (2026-11-09부터 꺼 둠)
 */
export const features = { booster: false };
export const actionVisible = () => true; // 부스터 키(E)는 아이템전의 '아이템 사용'으로 씀 (2026-11-10) → 늘 보임
try {
  fetch('data/car.json')
    .then((r) => (r.ok ? r.json() : null))
    .then((j) => {
      const on = !!(j && j.booster && j.booster.enabled);
      if (on === features.booster) return;
      features.booster = on;
      for (const fn of listeners) fn(binds); // 화면들이 다시 그림
    })
    .catch(() => {});
} catch {}
// 다른 탭(홈 ↔ 게임)에서 바꿔도 따라감
try {
  window.addEventListener('storage', (e) => {
    if (e.key !== STORE && e.key !== PRESET_STORE && e.key !== null) return;
    customBinds = load();
    selectedPreset = loadPreset();
    binds = selectedPreset === 'custom' ? copyBinds(customBinds) : presetBinds(selectedPreset);
    rebuild();
    for (const fn of listeners) fn(binds);
  });
} catch {}

/** 이 키(e.code)를 누르면 어떤 행동들이 되는지 */
export function actionsFor(code) {
  if (!code) return [];
  const own = lookup.get(code);
  if (own && own.length) return own;
  const twin = TWIN[code];
  return (twin && lookup.get(twin)) || [];
}

/** 키 이름 → 화면에 보이는 짧은 글자 */
export function codeLabel(code) {
  if (!code) return '';
  const m = /^Key([A-Z])$/.exec(code) || /^Digit(\d)$/.exec(code);
  if (m) return m[1];
  const np = /^Numpad(\d)$/.exec(code);
  if (np) return t("the_number_plate", { v0: np[1] });
  const f = /^F(\d+)$/.exec(code);
  if (f) return code;
  return (
    {
      ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Space: 'Space', Enter: 'Enter', NumpadEnter: t("enter"), Escape: 'Esc',
      ShiftLeft: 'Shift', ShiftRight: t("right_shift"), ControlLeft: 'Ctrl', ControlRight: t("right_ctrl"), AltLeft: 'Alt', AltRight: t("right_alt"),
      Backspace: '⌫ Backspace', Delete: 'Delete', Insert: 'Insert', Home: 'Home', End: 'End', PageUp: 'PgUp', PageDown: 'PgDn', CapsLock: 'Caps Lock',
      Backquote: '`', Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Backslash: '\\', Semicolon: ';', Quote: "'",
      Comma: ',', Period: '.', Slash: '/', NumpadAdd: t("number_board"), NumpadSubtract: t("number_board_2"), NumpadMultiply: t("number_plate"), NumpadDivide: t("number_board_3"),
      NumpadDecimal: t("number_plate_2"), Lang1: t("korean_english"), Lang2: t("chinese_character"), IntlBackslash: '\\', IntlRo: 'Ro', IntlYen: '¥',
    }[code] || code
  );
}

const escHtml = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

export const keybinds = {
  ACTIONS,
  preset: () => selectedPreset,
  selectPreset(id) {
    if (!PRESETS.some(p => p.id === id) || (id !== 'custom' && presetConflicts(id).length)) return false;
    selectedPreset = id;
    binds = id === 'custom' ? copyBinds(customBinds) : presetBinds(id);
    changed();
    return true;
  },
  /** 지금 배치를 복사해 내 설정으로 시작 (기존 내 설정은 이때만 교체). */
  customize() {
    selectedPreset = 'custom';
    changed();
  },
  presetConflicts,
  /** 행동의 키 [기본, 보조] (없으면 null) */
  get(id) {
    return binds[id] ? [...binds[id]] : [null, null];
  },
  /** 행동의 키들 (빈 칸 빼고) */
  keys(id) {
    return (binds[id] || []).filter(Boolean);
  },
  /** 키 하나 정하기. slot = 0(기본) / 1(보조). code = null이면 비움 */
  set(id, slot, code) {
    const a = BY_ID[id];
    if (!a || !Number.isInteger(slot) || slot < 0 || slot > 1 || (a.lock || []).includes(slot)) return false;
    if (code && RESERVED.has(code)) return false;
    const cur = binds[id];
    if (code) for (let i = 0; i < cur.length; i++) if (i !== slot && cur[i] === code) cur[i] = null;
    selectedPreset = 'custom';
    cur[slot] = code || null;
    // 대안 키만 남아도 첫 빈 칸으로 당김. 고정된 Esc는 건드리지 않음.
    if (!(a.lock || []).includes(0)) {
      const nonempty = cur.filter(Boolean);
      binds[id] = Array.from({ length: Math.max(2, nonempty.length) }, (_, i) => nonempty[i] || null);
    }
    changed();
    return true;
  },
  /** 한 행동만 기본값으로 */
  resetAction(id) {
    if (!BY_ID[id]) return;
    selectedPreset = 'custom';
    binds[id] = [...BY_ID[id].def];
    changed();
  },
  /** 모두 기본값으로 */
  reset() {
    selectedPreset = 'custom';
    binds = defaults();
    changed();
  },
  /** 기본값과 다른지 */
  isDefault(id) {
    const a = BY_ID[id];
    return !!a && JSON.stringify(a.def.filter(Boolean)) === JSON.stringify(binds[id].filter(Boolean));
  },
  allDefault() {
    return ACTIONS.every((a) => this.isDefault(a.id));
  },
  onChange(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  },
  /** 이 행동과 같은 키를 쓰는(같은 때 쓰여서 겹치는) 다른 행동들: [{ id, label, code }] */
  conflictsOf(id) {
    const a = BY_ID[id];
    if (!a || !actionVisible(id)) return [];
    return bindingConflicts(binds).filter(c => c.id === id || c.other === id).map(c => {
      const other = c.id === id ? c.other : c.id;
      return { id: other, label: BY_ID[other].label, code: c.code };
    });
  },
  /** 이 키를 이미 쓰는 다른 행동 (반대쪽 Shift/Ctrl 포함) */
  whoUses(code, exceptId) {
    const probe = copyBinds(binds);
    probe[exceptId] = [code];
    const ids = bindingConflicts(probe).filter(c => c.id === exceptId || c.other === exceptId).map(c => c.id === exceptId ? c.other : c.id);
    return ACTIONS.filter(a => ids.includes(a.id));
  },
  label(id) {
    return this.keys(id).map(codeLabel).join(' / ');
  },
  /** <kbd> 글자 (조작법 화면용). 키가 없으면 '없음' */
  html(id, max = 3) {
    const ks = this.keys(id).slice(0, max);
    return ks.length ? ks.map((k) => `<kbd>${escHtml(codeLabel(k))}</kbd>`).join('') : `<kbd class="none">${t("none")}</kbd>`;
  },
  /** 첫 번째 키 이름 (안내 글자용, 예: "R") */
  main(id) {
    const k = this.keys(id)[0];
    return k ? codeLabel(k) : '?';
  },
  isReserved: (code) => RESERVED.has(code),
};

/** 두 행동이 같은 때 쓰이는지 (땅 전용과 비행 전용은 같은 키여도 괜찮음) */
function overlap(a, b) {
  const x = a.ctx || 'all', y = b.ctx || 'all';
  return x === 'all' || y === 'all' || x === y;
}

/**
 * 새 키 누르기 창: "가속에 쓸 키를 누르세요" → Promise<code | null(취소) | ''(비우기)>
 *   Esc = 취소, Backspace/Delete = 이 칸 비우기. 확인 창(.gm-confirm)과 같은 모양이라 다른 메뉴는 키를 안 받음
 */
export function captureKey(title, sub = '') {
  return new Promise((resolve) => {
    const prevFocus = document.activeElement;
    const wrap = document.createElement('div');
    wrap.className = 'gm-confirm gm-capture';
    wrap.innerHTML = `<div class="box" role="dialog" aria-modal="true">
      <div class="kb-wave"><i></i><i></i><i></i></div>
      <h3></h3><p class="sub"></p>
      <div class="kb-press">${t("press_the_key_you_want_to")}</div>
      <p class="hint"><kbd>Esc</kbd> ${t("cancel_2")} <kbd>Backspace</kbd> ${t("empty_this_space")}</p>
      <div class="btns"><button class="gm-btn small" data-r="clear">${t("empty")}</button><button class="gm-btn small" data-r="cancel">${t("cancel")}</button></div></div>`;
    wrap.querySelector('h3').textContent = title;
    wrap.querySelector('.sub').textContent = sub;
    let done = false;
    const finish = (r) => {
      if (done) return;
      done = true;
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('keyup', eat, true);
      wrap.remove();
      if (prevFocus && prevFocus.focus) prevFocus.focus({ preventScroll: true });
      resolve(r);
    };
    // Shift는 e.code가 비어 올 때가 있음 (input.js와 같은 방법으로 알아봄)
    const codeOf = (e) => (e.key === 'Shift' && !/^Shift(Left|Right)$/.test(e.code) ? (e.location === 2 ? 'ShiftRight' : 'ShiftLeft') : e.code);
    const onKey = (e) => {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (e.repeat) return;
      const code = codeOf(e);
      if (code === 'Escape') return finish(null);
      if (code === 'Backspace' || code === 'Delete') return finish('');
      if (!code || code === 'Unidentified') {
        wrap.querySelector('.kb-press').textContent = t("this_key_is_unrecognizable_please_press");
        return;
      }
      if (RESERVED.has(code)) {
        wrap.querySelector('.kb-press').textContent = t("the_key_cannot_be_used_for", { v0: codeLabel(code) });
        wrap.querySelector('.kb-press').classList.add('bad');
        return;
      }
      finish(code);
    };
    const eat = (e) => e.stopImmediatePropagation();
    wrap.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (b) finish(b.dataset.r === 'clear' ? '' : null);
      else if (e.target === wrap) finish(null);
    });
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('keyup', eat, true);
    document.body.appendChild(wrap);
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  });
}

/** 배치 카드. 색과 글자로 가속/브레이크/조향을 함께 표시. */
export function createPresetPicker(opts = {}) {
  const el = document.createElement('section');
  el.className = 'kb-presets';
  el.innerHTML = `<h3>${t("what_kind_of_layout_would_you_2")}</h3><p>${t("choose_a_comfortable_placement_you_can")}</p><div class="kb-preset-grid"></div>`;
  const cards = el.querySelector('.kb-preset-grid');
  const miniRows = [
    ['KeyQ', 'KeyW', 'KeyE', 'KeyR', 'KeyT', 'KeyY', 'KeyU', 'KeyI', 'KeyO', 'KeyP'],
    ['KeyA', 'KeyS', 'KeyD', 'KeyF', 'KeyG', 'KeyH', 'KeyJ', 'KeyK', 'KeyL'],
    ['ShiftLeft', 'KeyZ', 'KeyX', 'KeyC', 'KeyV', 'KeyB', 'KeyN', 'KeyM', 'Slash', 'ShiftRight'],
    ['Space', 'ControlRight', 'ArrowLeft', 'ArrowUp', 'ArrowDown', 'ArrowRight'],
  ];
  const driving = ['throttle', 'brake', 'left', 'right'];
  const short = { throttle: t("acceleration"), brake: t("brake"), left: t("left"), right: t("right_side") };
  for (const p of PRESETS) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'kb-preset'; b.dataset.preset = p.id; b.dataset.nav = '';
    const diagram = document.createElement('span'); diagram.className = 'kb-mini'; diagram.setAttribute('aria-hidden', 'true');
    const table = p.id === 'custom' ? customBinds : presetBinds(p.id);
    for (const row of miniRows) {
      const line = document.createElement('span'); line.className = 'kb-mini-row';
      for (const code of row) {
        const key = document.createElement('i');
        const a = driving.find(id => table[id].includes(code));
        key.className = a ? 'kb-' + (a === 'left' || a === 'right' ? 'steer' : a) : '';
        key.textContent = code === 'ShiftRight' ? 'R⇧' : code === 'ShiftLeft' ? '⇧' : code === 'ControlRight' ? 'Ctrl' : codeLabel(code);
        key.title = codeLabel(code) + (a ? ': ' + short[a] : '');
        line.appendChild(key);
      }
      diagram.appendChild(line);
    }
    b.innerHTML = '<span class="kb-preset-title"><b>' + escHtml(p.name) + `</b><span class="kb-selected">${t("selected")}</span></span><span class="kb-preset-desc">` + escHtml(p.desc) + '</span>';
    b.appendChild(diagram);
    const summary = document.createElement('span'); summary.className = 'kb-preset-summary';
    summary.innerHTML = ['throttle','brake'].map(id => '<span class="kb-' + id + '">' + short[id] + ' <b>' + escHtml(table[id].filter(Boolean).map(codeLabel).join(' / ') || t("none")) + '</b></span>').join('') + `<span class="kb-steer">${t("steering")} <b>` + escHtml([table.left[0], table.right[0]].filter(Boolean).map(codeLabel).join(' · ')) + '</b></span>';
    b.appendChild(summary);
    b.addEventListener('click', () => { keybinds.selectPreset(p.id); opts.sound?.('toggle'); });
    cards.appendChild(b);
  }
  const refresh = () => {
    for (const b of cards.children) {
      const on = b.dataset.preset === selectedPreset;
      b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on));
    }
    // 커스텀 카드는 다시 만들어 최신 키를 보여 줌 (누른 버튼의 포커스는 유지).
    const custom = cards.querySelector('[data-preset="custom"] .kb-preset-summary');
    custom.innerHTML = ['throttle','brake'].map(id => '<span class="kb-' + id + '">' + short[id] + ' <b>' + escHtml(customBinds[id].filter(Boolean).map(codeLabel).join(' / ') || t("none")) + '</b></span>').join('') + `<span class="kb-steer">${t("steering")} <b>` + escHtml([customBinds.left[0], customBinds.right[0]].filter(Boolean).map(codeLabel).join(' · ')) + '</b></span>';
    const keys = cards.querySelectorAll('[data-preset="custom"] .kb-mini i');
    miniRows.flat().forEach((code, i) => {
      const a = driving.find(id => customBinds[id].includes(code));
      keys[i].className = a ? 'kb-' + (a === 'left' || a === 'right' ? 'steer' : a) : '';
      keys[i].title = codeLabel(code) + (a ? ': ' + short[a] : '');
    });
  };
  refresh();
  const off = keybinds.onChange(refresh);
  return { el, refresh, destroy: off };
}

/**
 * 조작키 설정 화면. { el, refresh, destroy }
 *   줄마다 [기본 키] [보조 키] [↺] 버튼. 클릭(또는 Enter) → 새 키 누르기. 겹치면 줄이 빨개지고 아래에 알림 + "겹친 쪽에서 빼기"
 *   opts.sound(kind): 메뉴 소리 (settings.js의 uiSound)
 */
export function createKeybindPanel(opts = {}) {
  const sound = opts.sound || (() => {});
  const root = document.createElement('div');
  root.className = 'gm-keys-panel';
  const picker = createPresetPicker({ sound });
  root.appendChild(picker.el);
  const start = document.createElement('div'); start.className = 'kb-preset-start';
  start.innerHTML = `<p class="kb-preset-help"></p><button class="gm-btn small" data-nav data-customize>${t("start_with_this_batch_and_fix")}</button>`;
  root.appendChild(start);
  start.querySelector('button').title = t("change_the_existing_settings_to_the");
  const editor = document.createElement('div'); editor.className = 'kb-custom-editor';
  root.appendChild(editor);
  const note = document.createElement('div');
  note.className = 'kb-note';
  editor.appendChild(note);
  const rows = [];
  let group = null, groupEl = null;
  for (const a of ACTIONS) {
    if (a.group !== group) {
      group = a.group;
      groupEl = document.createElement('section');
      groupEl.className = 'gm-set-group kb-group';
      groupEl.innerHTML = `<h3>${escHtml(group)}</h3>`;
      editor.appendChild(groupEl);
    }
    const row = document.createElement('div');
    row.className = 'gm-set-row kb-row';
    row.dataset.action = a.id;
    row.innerHTML = `<div class="gm-set-label"><b>${escHtml(a.label)}</b><small class="kb-desc">${escHtml(a.desc || '')}</small></div>
      <div class="kb-slots">
        <button class="kb-slot" data-nav data-slot="0" title="${t("primary_key")}"></button>
        <button class="kb-slot alt" data-nav data-slot="1" title="${t("auxiliary_key")}"></button>
        <button class="kb-reset" data-nav data-reset title="${t("only_this_line_is_the_default")}">↺</button>
      </div>`;
    groupEl.appendChild(row);
    rows.push({ a, row });
  }
  const foot = document.createElement('div');
  foot.className = 'gm-set-foot';
  foot.innerHTML = `<span>${t("if_you_press_the_new_key")}</span><button class="gm-btn small" data-nav data-resetall>${t("all_keys_by_default")}</button>`;
  editor.appendChild(foot);

  let lastMsg = null; // { id, code, others: [id] }
  function refresh() {
    const custom = selectedPreset === 'custom';
    editor.hidden = !custom;
    start.querySelector('button').hidden = custom;
    start.querySelector('.kb-preset-help').textContent = custom ? t("i_change_my_settings_primary_and") :
      (selectedPreset === 'arrows' ? t("if_the_arrow_key_right_shift") :
      selectedPreset === 'split' ? t("k_and_l_are_pressed_with") : t("it_is_applied_immediately_after_selection"));
    for (const { a, row } of rows) {
      row.hidden = !actionVisible(a.id);
      const ks = binds[a.id];
      row.querySelectorAll('.kb-slot').forEach((b) => {
        const s = +b.dataset.slot;
        const locked = (a.lock || []).includes(s);
        b.innerHTML = ks[s] ? `<kbd>${escHtml(codeLabel(ks[s]))}</kbd>${locked ? '<span class="lock">🔒</span>' : ''}` : `<span class="empty">${t("added")}</span>`;
        b.classList.toggle('locked', locked);
        b.disabled = locked;
      });
      const c = keybinds.conflictsOf(a.id);
      row.classList.toggle('conflict', c.length > 0);
      row.classList.toggle('custom', !keybinds.isDefault(a.id));
      row.querySelector('.kb-reset').style.visibility = keybinds.isDefault(a.id) ? 'hidden' : '';
      const d = row.querySelector('.kb-desc');
      d.innerHTML = c.length ? `⚠ ${c.map((o) => `<b>${escHtml(codeLabel(o.code))}</b> ${t("the_height_overlaps_with", { v1: escHtml(o.label) })}`).join(' · ')}` : escHtml(a.desc || '');
    }
    const all = ACTIONS.filter((a) => keybinds.conflictsOf(a.id).length).length;
    // 줄이 다 숨겨진 묶음은 제목도 숨김
    root.querySelectorAll('.kb-group').forEach((g) => (g.hidden = ![...g.querySelectorAll('.kb-row')].some((r) => !r.hidden)));
    if (lastMsg) {
      const { id, code, others } = lastMsg;
      const still = others.filter((o) => binds[o].includes(code));
      if (still.length && binds[id].includes(code)) {
        note.className = 'kb-note warn on';
        note.innerHTML = `<span>⚠ <kbd>${escHtml(codeLabel(code))}</kbd> ${t("the_keys_are_and_it_can", { v1: escHtml(BY_ID[id].label), v2: still.map((o) => escHtml(BY_ID[o].label)).join("', '") })}</span><button class="gm-btn small" data-nav data-unbind>${t("subtract_from", { v3: escHtml(BY_ID[still[0]].label) })}</button>`;
        return;
      }
      lastMsg = null;
    }
    if (all) {
      note.className = 'kb-note warn on';
      note.innerHTML = `<span>${t("there_are_overlapping_keys_red_line", { v0: all })}</span>`;
    } else {
      note.className = 'kb-note on';
      note.innerHTML = `<span>${t("click_the_field_or")} <kbd>Enter</kbd>${t("determine_a_new_key_front_column")}</span>`;
    }
  }

  async function edit(id, slot) {
    const a = BY_ID[id];
    if ((a.lock || []).includes(slot)) return;
    sound('select');
    const code = await captureKey(t("key", { v0: a.label, v1: slot ? t("assistant") : t("basic") }), t("now", { v0: binds[id][slot] ? codeLabel(binds[id][slot]) : t("none") }));
    if (code === null) return sound('back');
    if (code === '') {
      keybinds.set(id, slot, null);
      lastMsg = null;
      sound('toggle');
      return;
    }
    const others = keybinds.whoUses(code, id).map((b) => b.id);
    keybinds.set(id, slot, code);
    lastMsg = others.length ? { id, code, others } : null;
    sound(others.length ? 'back' : 'toggle');
    refresh();
    const row = root.querySelector(`.kb-row[data-action="${id}"]`);
    if (row) {
      row.classList.remove('flash');
      void row.offsetWidth;
      row.classList.add('flash');
    }
  }

  root.addEventListener('click', async (e) => {
    const b = e.target.closest('button');
    if (!b || !root.contains(b)) return;
    if (b.hasAttribute('data-customize')) {
      keybinds.customize();
      lastMsg = null;
      sound('select');
      editor.querySelector('.kb-slot:not(:disabled)')?.focus();
      return;
    }
    if (b.hasAttribute('data-resetall')) {
      keybinds.reset();
      lastMsg = null;
      sound('select');
      return;
    }
    if (b.hasAttribute('data-unbind') && lastMsg) {
      const { code, others } = lastMsg;
      const o = others.find((x) => binds[x].includes(code));
      if (o) keybinds.set(o, binds[o].indexOf(code), null);
      lastMsg = null;
      sound('toggle');
      return;
    }
    const row = b.closest('.kb-row');
    if (!row) return;
    if (b.hasAttribute('data-reset')) {
      keybinds.resetAction(row.dataset.action);
      sound('toggle');
      return;
    }
    if (b.dataset.slot != null) edit(row.dataset.action, +b.dataset.slot);
  });
  refresh();
  const off = keybinds.onChange(refresh);
  return { el: root, refresh, destroy() { off(); picker.destroy(); } };
}
