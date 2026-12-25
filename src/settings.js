import { designIcon, legacyIcon, designB } from './ui/icons.js';
import { getLanguage, setLanguage, t } from './i18n.js';
// 설정: 홈 화면과 ESC 메뉴가 같이 쓰는 설정 저장소 + 설정 화면(패널) 만들기
//   - 브라우저(localStorage 'gimmick.settings')에 저장되고, 바꾸면 바로 게임에 적용됨 (onChange로 알림)
//   - 화면은 소리 / 화면·그래픽 / 주행 / 레이스 / 표시 묶음. 마우스 또는 키보드(↑↓ 고르기, ←→ 바꾸기)로 조절
//   - 위쪽 탭: [일반 설정] [조작키] [게임패드] (조작키 = keybinds.js의 createKeybindPanel, 게임패드 = gamepad.js의 createPadPanel)
//   - tab: 'pad'인 설정은 게임패드 탭에 보임. hidden: true는 화면에 안 보이는 설정 (홈의 다른 화면에서 바꿈)
import { setMix } from './audioMix.js';
import { keybinds, PRESETS, createKeybindPanel, codeLabel, actionVisible } from './keybinds.js';
import { pad, createPadPanel } from './gamepad.js';
import { syncTouchMode, touchMode, touchSteeringCue, touchSteeringHint } from './touch.js';
import { openTouchEditor } from './touchEdit.js';
import { enterView, finishViewTransition, tabDirection } from './viewFx.js';

const KEY = 'gimmick.settings';

/** 설정 항목 정의: key, 묶음, 이름, 쉬운 설명, 종류(slider / toggle / choice), 기본값 */
export const SETTING_DEFS = [
  { group: t("sound"), key: 'masterVol', label: t("full_sound_size"), desc: t("all_sounds_in_the_game"), type: 'slider', def: 1 },
  { group: t("sound"), key: 'engineVol', label: t("engine_sound"), desc: t("bureung_bureung_engine_sound"), type: 'slider', def: 1 },
  { group: t("sound"), key: 'fxVol', label: t("sound_effect"), desc: t("transformation_wind_curb_and_menu_sounds"), type: 'slider', def: 1 },
  { group: t("sound"), key: 'musicVol', label: t("race_music"), desc: t("race_music_help"), type: 'slider', def: 0 }, // 기본 꺼짐: 먼저 들어 보고 켜기 (raceMusic.js)
  { group: t("sound"), key: 'muted', label: t("turn_off_the_sound"), desc: () => t("it_s_the_same_as_the", { v0: keybinds.main('sound') }), type: 'toggle', def: false },

  { group: t("display_graphics"), key: 'quality', label: t("graphic_quality"), desc: t("the_phone_s_automatic_saves_the"), type: 'choice',
    options: [['auto', t("automatic")], ['low', t("lowness")], ['medium', t("normal")], ['high', t("height")]], def: 'auto' },
  { group: t("display_graphics"), key: 'fpsCap', label: t("frame_limit"), desc: t("reduces_heat_and_battery_consumption_when"), type: 'choice',
    options: [[30, '30'], [60, '60'], [0, t("no_restrictions")]], def: 60 }, // 2026-11-12 기본 0 → 60 (사용자 요청: 발열)
  { group: t("display_graphics"), key: 'reducedMotion', label: t("reduce_movement"), desc: t("change_the_menu_move_to_a"), type: 'toggle', def: false },
  { group: t("display_graphics"), key: 'speedFx', label: t("speedy_effect"), desc: t("wind_stem_speed_line_and_field"), type: 'choice',
    options: [[0, t("off")], [0.5, t("weakly")], [1, t("normal")], [1.5, t("strongly")]], def: 1 },
  { group: t("display_graphics"), key: 'shake', label: t("screen_shake"), desc: t("the_camera_shakes_in_collision_landing"), type: 'choice',
    options: [[0, t("off")], [0.5, t("weakly")], [1, t("normal")]], def: 1 },
  { group: t("display_graphics"), key: 'camView', label: t("point_of_view"), desc: () => t("while_running_i_also_change_the", { v0: keybinds.main('camView') }), type: 'choice',
    options: [['chase', t("basic")], ['near', t("closely")], ['far', t("far")], ['bonnet', t("hood")], ['cockpit', t("cockpit")]], def: 'chase' },
  { group: t("display_graphics"), key: 'camFeel', label: t("follow_the_camera"), desc: t("the_car_runs_first_in_the"), type: 'choice', options: [['firm', t("firmly")], ['normal', t("normal")], ['soft', t("softly")]], def: 'normal' },
  { group: t("display_graphics"), key: 'fov', label: t("field_of_view"), desc: t("what_the_camera_sees"), type: 'choice',
    options: [[-6, t("narrowly")], [0, t("normal")], [6, t("widely")]], def: 0 },

  { group: t("driving"), key: 'drivingFeel', label: t("driving_sense"), desc: t("new_it_feels_like_the_front"), type: 'choice',
    options: [['default', t("basic")], ['new', t("new_test")]], def: 'default' },
  { group: t("driving"), key: 'gearbox', label: t("shifting_method"), desc: () => t("also_switch_to_the_key_during", { v0: keybinds.main('gearbox'), v1: keybinds.main('shiftUp'), v2: keybinds.main('shiftDown') }), type: 'choice',
    options: [['auto', t("automatic")], ['manual', t("manual")]], def: 'auto' },
  { group: t("driving"), key: 'racingLine', label: t("racing_line"), desc: () => t("green_acceleration_yellow_speed_reduction_ready", { v0: keybinds.main('racingLine') }), type: 'toggle', def: true },
  { group: t("driving"), key: 'cornerBeat', label: t("corner_beat"), desc: t("corner_beat_desc"), type: 'toggle', def: true },
  { group: t("driving"), key: 'autoPause', label: t("auto_pause"), desc: t("if_you_look_at_other_windows"), type: 'toggle', def: true },

  // 조향 느낌·운전 도움 (input.js·assists.js가 조작 명령에 적용)
  { group: t("steering_assists"), key: 'steerSens', label: t("steering_sensitivity"), desc: t("the_amount_of_the_steering_wheel"), type: 'choice',
    options: [[0.7, t("dullly")], [0.85, '−'], [1, t("normal")], [1.15, '+'], [1.3, t("sensitively")]], def: 1 },
  { group: t("steering_assists"), key: 'steerRamp', label: t("keyboard_and_arrow_steering"), desc: t("gently_when_you_press_the_arrow"), type: 'choice',
    options: [['instant', t("right_away")], ['fast', t("fast")], ['smooth', t("softly")]], def: 'instant' },
  { group: t("steering_assists"), key: 'brakeAssist', label: t("break_help"), desc: t("automatically_breaks_in_front_of_a"), type: 'choice',
    options: [['off', t("off")], ['light', t("weakly")], ['full', t("strongly")]], def: 'off' },
  { group: t("steering_assists"), key: 'steerAssist', label: t("steering_help"), desc: t("turn_the_handle_slightly_towards_the"), type: 'choice',
    options: [['off', t("off")], ['light', t("weakly")], ['full', t("strongly")]], def: 'off' },
  { group: t("steering_assists"), key: 'tcs', label: t("traction_control"), desc: t("reduce_acceleration_if_the_wheels_spin"), type: 'toggle', def: false },

  // 터치 (휴대폰·태블릿, src/touch.js)
  { group: t("touch_controls"), key: 'touchCtl', label: t("touch_button"), desc: t("steering_acceleration_and_brake_buttons_on"), type: 'choice',
    options: [['auto', t("automatic")], ['on', t("on")], ['off', t("off_2")]], def: 'auto' },
  { group: t("touch_controls"), key: 'touchSteer', label: t("steering_method"), desc: t("press_or_drag_the_screen_to"), type: 'choice',
    options: [['buttons', t("arrow_button")], ['drag', t("draft")], ['tilt', t("tilt")]], def: 'buttons' },
  { group: t("touch_controls"), key: 'touchSize', label: t("button_size"), desc: t("steering_acceleration_brake_button_size_on"), type: 'choice',
    options: [['s', t("small")], ['m', t("normal")], ['l', t("large")]], def: 'm' },
  { group: t("touch_controls"), key: 'touchVibe', label: t("touch_vibration"), desc: t("when_you_press_the_steering_break"), type: 'toggle', def: true },

  // 게임패드 (게임패드 탭에 보임)
  { group: t("gamepad"), tab: 'pad', key: 'padDeadzone', label: t("stick_dead_zone"), desc: t("ignore_this_much_in_the_middle"), type: 'choice',
    options: [[0.05, t("very_small")], [0.1, t("small")], [0.15, t("normal")], [0.22, t("large")]], def: 0.1 },
  { group: t("gamepad"), tab: 'pad', key: 'padCurve', label: t("stick_curve"), desc: t("delicacy_in_the_middle_if_you"), type: 'choice',
    options: [[1, t("beeline")], [1.5, t("normal")], [2.2, t("delicate_in_the_middle")]], def: 1.5 },
  { group: t("gamepad"), tab: 'pad', key: 'padVibe', label: t("vibration"), desc: t("pads_tremble_in_curb_grass_and"), type: 'toggle', def: true },

  // 레이스 (main.js·봇·고스트가 settings.values.X ?? 기본값으로 읽음. 키 이름·값은 .debug/agents/contracts.md 약속)
  { group: t("race"), key: 'ghost', label: t("ghost_tea"), desc: t("the_best_of_the_previous_driving"), type: 'choice',
    options: [['off', t("off")], ['best', t("the_best_map_all_cars")], ['car', t("this_tea_is_the_best")], ['bot', t("bot_record")]], def: 'best' },
  { group: t("race"), key: 'bots', label: t("bots_can"), desc: t("a_car_running_together_in_a"), type: 'choice',
    options: [[0, '0'], [1, '1'], [2, '2'], [3, '3'], [4, '4'], [5, '5'], [6, '6'], [7, '7']], def: 3 },
  { group: t("race"), key: 'botLevel', label: t("bot_skills"), desc: t("easy_introductory_normal_required_practice_difficulty"), type: 'choice',
    options: [['easy', t("easy")], ['normal', t("normal")], ['hard', t("hard")], ['master', t("master")]], def: 'easy' },
  // DRS: 꺼 둠 (사용자 요청 2026-11-15 "DRS도 굳이 필요한지 모르겠어"). 화면에 안 보이고, 예전에 저장된 값은 무시 (load()에서 끔).
  //   코드(src/drs.js)·car.json drs는 남아 있음 → 시험할 때만 주소에 &drs=1. 되살리려면 hidden을 빼고 def: true, load()의 강제 끄기를 지울 것
  { group: t("race"), key: 'drs', label: t("drs_experiment"), desc: '', type: 'toggle', hidden: true, def: false },
  { group: t("race"), key: 'tow', label: t("tow_assist"), desc: t("acceleration_helps_if_it_happens_more"), type: 'toggle', def: true },
  { group: t("race"), key: 'sectors', label: t("section_record"), desc: t("divide_one_lap_into_three_sections"), type: 'toggle', def: true },
  // 챔피언십 경기 수 (홈 레이스 방식 화면에서 고름)
  { group: t("race"), key: 'champLen', label: t("number_of_championship_matches"), desc: '', type: 'choice', hidden: true,
    options: [[3, t("3_games")], [5, t("5_games")]], def: 5 },

  { group: t("hud"), key: 'unit', label: t("speed_units"), desc: t("km_h_kilometer_per_hour_mph"), type: 'choice', options: [['kmh', 'km/h'], ['mph', 'mph']], def: 'kmh' },
  { group: t("hud"), key: 'minimap', label: t("minimap"), desc: t("small_map_on_the_right"), type: 'toggle', def: true },
  // 백미러 설정은 없앰 (2026-11-15, 백미러 자체를 없앰). 예전에 저장된 mirror 값은 load()에서 지움
  { group: t("hud"), key: 'showFps', label: t("view_fps"), desc: t("how_many_sheets_do_you_draw"), type: 'toggle', def: false },
];

const LANGUAGE_SETTING = {
  group: SETTING_DEFS[0].group,
  key: 'language',
  label: t('language'),
  desc: t('language_help'),
  type: 'choice',
  options: [['ko', t('language_korean')], ['en', t('language_english')]],
};
const PANEL_SETTINGS = [LANGUAGE_SETTING, ...SETTING_DEFS];
const DEFAULTS = Object.fromEntries(SETTING_DEFS.map((d) => [d.key, d.def]));
// 새 사용자는 직접 바꿀 때까지 쉬운 봇 3대. load()가 저장된 봇 수·실력을 우선하므로 기존 설정은 유지돼요.

function load() {
  let saved = {};
  try {
    saved = JSON.parse(localStorage.getItem(KEY) || '{}') || {};
  } catch {}
  const s = { ...DEFAULTS, ...saved };
  // 예전 버전은 다른 설정을 바꿔도 기본값 'pad'를 통째로 저장했어요.
  // 저장된 기울이기와 개별 조향 선택은 이어받고, 묶음에 들어 있던 'pad'는 새 기본값으로 옮겨요.
  if (saved.tilt === true) s.touchSteer = 'tilt';
  else if (saved.touchSteer === 'pad') {
    const savedAsGroup = ['touchCtl', 'touchSize', 'tilt', 'masterVol'].every(key => Object.hasOwn(saved, key));
    s.touchSteer = savedAsGroup ? 'buttons' : 'drag';
  }
  if (!['buttons', 'drag', 'tilt'].includes(s.touchSteer)) s.touchSteer = DEFAULTS.touchSteer;
  delete s.tilt;
  // 프레임 제한 기본값이 '제한 없음'(0)에서 60으로 바뀜 (2026-11-12, 발열): 예전 기본값 0이 저장된 사람도 한 번만 60으로.
  //   그 뒤에 직접 고른 값('제한 없음' 포함)은 그대로 (gimmick.fps60 표시)
  try {
    if (!localStorage.getItem('gimmick.fps60')) {
      localStorage.setItem('gimmick.fps60', '1');
      if (s.fpsCap === 0) {
        s.fpsCap = 60;
        localStorage.setItem(KEY, JSON.stringify(s));
      }
    }
  } catch {}
  // 없앤 설정 (2026-11-15): 백미러(mirror)는 지우고, DRS는 예전에 켜 둔 값이 있어도 끔 (예전 기본값이 켬이라 일부러 켠 건지 알 수 없음)
  delete s.mirror;
  try {
    s.drs = new URLSearchParams(location.search).get('drs') === '1'; // 시험용 &drs=1만 켬
  } catch {
    s.drs = false;
  }
  // 예전부터 쓰던 레이싱 라인 저장값(L 키)을 따름
  try {
    const rl = localStorage.getItem('racingLine');
    if (rl) s.racingLine = rl !== 'off';
  } catch {}
  return s;
}

/** 설정 저장소 (하나만 만들어 같이 씀) */
function createStore() {
  const values = load();
  // 첫 레이스 링크 전용: main.js가 설정에서 읽는 봇 수에도 적용. 다른 레이스에는 영향 없음.
  const firstParams = new URLSearchParams(location.search);
  const firstRace = firstParams.get('rookie') === '1' && firstParams.get('mode') === 'race';
  const temporary = new Map();
  if (firstRace) {
    const preset = { bots: 3, botLevel: 'easy', racingLine: true, gearbox: 'auto', steerRamp: 'smooth', brakeAssist: 'light', steerAssist: 'light', tcs: true, ghost: 'off', sectors: false };
    for (const [k, v] of Object.entries(preset)) {
      temporary.set(k, values[k]); // 프리셋 적용 전 저장값 (저장한 적 없으면 기본값)
      values[k] = v;
    }
  }
  const listeners = new Set();
  const save = () => {
    try {
      const stored = { ...values, ...Object.fromEntries(temporary) };
      localStorage.setItem(KEY, JSON.stringify(stored));
      localStorage.setItem('racingLine', stored.racingLine ? 'on' : 'off');
    } catch {}
  };
  return {
    values,
    get(k) {
      return values[k];
    },
    set(k, v) {
      const wasTemporary = temporary.delete(k); // 직접 고른 키만 첫 레이스 임시 설정에서 제외
      if (values[k] === v && !wasTemporary) return;
      values[k] = v;
      save();
      for (const fn of listeners) fn(k, v, values);
    },
    /** 기본값으로 되돌리기 */
    reset() {
      for (const [k, v] of Object.entries(DEFAULTS)) this.set(k, v);
    },
    onChange(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
  };
}

export const settings = createStore();
// 이 모듈과 touch.js가 서로 설정을 쓰므로 가져오기를 마친 뒤에 적용해요.
queueMicrotask(syncTouchMode);
settings.onChange(key => { if (key === 'touchCtl') syncTouchMode(); });
const syncMenuMotion = () => document.documentElement.classList.toggle('menu-reduce-motion', settings.get('reducedMotion'));
syncMenuMotion();
settings.onChange(key => {
  if (key !== 'reducedMotion') return;
  finishViewTransition();
  syncMenuMotion();
});
// 홈·대기실에서도 공통 출력의 설정을 바로 맞춰요.
function syncSoundMix() {
  const s = settings.values;
  setMix({ master: s.masterVol, engine: s.engineVol, fx: s.fxVol, muted: s.muted });
}
syncSoundMix();
settings.onChange(syncSoundMix);
// 자동 품질의 현재 화면 비용 단계. 저장된 사용자 설정과 구분하며, 물리에는 쓰지 않아요.
export const graphicsBudget = { tier: 0 };
export function graphicsTier() {
  const q = settings.values.quality;
  return q === 'low' ? 2 : q === 'medium' ? 1 : q === 'auto' ? graphicsBudget.tier : 0;
}

/** 아주 작은 메뉴 소리 (효과음 크기·소리 끄기를 따름). kind: move / select / back / toggle */
let uiCtx = null;
export function uiSound(kind = 'move') {
  try {
    if (settings.get('muted') || settings.get('masterVol') <= 0.001 || settings.get('fxVol') <= 0.001) return;
    const v = 1; // 크기 조절은 공통 믹서에서 한 번만
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    if (!uiCtx) uiCtx = new AC();
    if (uiCtx.state === 'suspended') uiCtx.resume();
    const t = uiCtx.currentTime;
    const o = uiCtx.createOscillator();
    const g = uiCtx.createGain();
    const f = { move: [880, 990], select: [660, 1320], back: [700, 440], toggle: [1100, 1100] }[kind] || [880, 880];
    const dur = kind === 'select' ? 0.12 : 0.06;
    o.type = 'triangle';
    o.frequency.setValueAtTime(f[0], t);
    o.frequency.exponentialRampToValueAtTime(f[1], t + dur);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.05 * v, t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0005, t + dur + 0.04);
    o.connect(g).connect(uiCtx.destination);
    o.start(t);
    o.stop(t + dur + 0.06);
  } catch {}
}

// 긴 안내·버튼 배치는 내용을 지우지 않고 묶음별로 펼쳐요.
function compactSectionTabs(host, sections, label) {
  const nav = document.createElement('div'); nav.className = 'gm-section-tabs'; nav.setAttribute('role','tablist'); nav.setAttribute('aria-label',label);
  let selected = 0;
  const select = id => {
    sections.forEach(([, els], i) => els.forEach(el => el.classList.toggle('ns-group-hidden', i !== id)));
    nav.querySelectorAll('button').forEach((b, i) => {
      b.classList.toggle('on', i === id);
      b.setAttribute('aria-selected', String(i === id));
    });
    host.closest('.scroll')?.scrollTo(0, 0);
    if (id !== selected) sections[id][1].forEach(el => enterView(el, id < selected ? 'left' : 'right', { distance: 10 }));
    selected = id;
  };
  sections.forEach(([name],i) => { const b=document.createElement('button'); b.type='button'; b.className='gm-btn small'; b.dataset.nav=''; b.setAttribute('role','tab'); b.textContent=name; b.onclick=()=>{select(i);uiSound('toggle');}; nav.appendChild(b); });
  host.prepend(nav); select(0); return nav;
}

/**
 * 설정 화면 만들기. 돌려주는 element를 아무 곳에나 붙이면 됨.
 * opts.inGame: 게임 중(ESC 메뉴)이면 "다음 시작부터 적용" 같은 안내를 다르게
 */

function overlapLayoutCss() {
 if(document.getElementById('overlapSettingsCss')) return;
 const st=document.createElement('style'); st.id='overlapSettingsCss';
 st.textContent=`
 .gm-settings .gm-set-label small,.gm-controls .gm-ctl-row small { word-break:keep-all; text-wrap:pretty; }
 .gm-pad-panel .pad-txt { min-width:0; flex:1; word-break:keep-all; }
 .gm-pad-panel .pad-status { flex-wrap:wrap; }
 @media(max-width:520px){
  .gm-pad-panel .pad-txt { flex-basis:100%; }
  .gm-pad-panel .pad-txt b { font-size:14px; }
  #home .gm-set-foot:has(.gm-set-help) { display:flex; flex-direction:column; align-items:stretch; }
  #home .gm-set-foot>.gm-set-help { flex:auto; width:100%; box-sizing:border-box; }
  #home .gm-set-foot>.gm-set-help>span { min-width:0; }
  #home .gm-set-foot>.gm-btn { align-self:flex-start; }
 }
 .gm-ctl-row small { word-break:keep-all; text-wrap:pretty; }
 .gm-seg button.fg-optlock { opacity:.55; }
 .fg-set .fg-replayhead { margin:14px 0 4px; }
 .fg-set .fg-list { display:grid; grid-template-columns:repeat(auto-fill,minmax(190px,1fr)); gap:8px; margin:6px 0 4px; }
 .fg-set .fg-item { display:flex; align-items:center; justify-content:space-between; gap:8px; min-height:44px; padding:6px 8px 6px 12px; border-radius:12px; background:rgba(255,255,255,.05); border:1px solid rgba(255,255,255,.1); }
 .fg-set .fg-item span { min-width:0; font-size:13.5px; font-weight:800; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
 .fg-set .fg-item small { display:block; font-size:11.5px; font-weight:600; color:#b2bfd4; }
 .fg-set .fg-item .gm-btn { flex-shrink:0; min-height:36px; }
 .fg-set .fg-note { margin:6px 0 0; font-size:12.5px; color:#b2bfd4; }
 `;
 document.head.appendChild(st);
}

/**
 * 설정 → 안내 (기능 해금 코치 마크, 작업 C 2026-11-15): '안내 모두 끄기' + '안내 다시 보기' 목록.
 *   featureGate.js는 나중에 불러옴 (게임 안 설정도 가볍게). 다시 보기 = 홈이면 바로 (이벤트 'gimmick:coachReplay'), 게임 중이면 홈에 돌아갈 때.
 */
function createCoachSettings(root, opts) {
  const sec = document.createElement('section');
  sec.className = 'gm-set-group fg-set';
  sec.dataset.settingGroup = t("guides");
  sec.dataset.coach = 'settings.coach';
  sec.innerHTML = `<h3>${t("guides")}</h3>
    <div class="gm-set-row" tabindex="0" data-nav data-coach-off><div class="gm-set-label"><b>${t("disable_all_guides")}</b><small>${t("when_a_new_feature_opens_the")}</small></div><div class="gm-set-ctl"><button class="gm-switch" tabindex="-1" aria-label="${t("disable_all_guides")}"><i></i></button></div></div>
    <div class="gm-set-label fg-replayhead"><b>${t("replay_guides")}</b><small>${t("after_reaching_the_level_select_the")}</small></div>
    <div class="fg-list" role="list"></div><p class="fg-note"></p>`;
  root.appendChild(sec);
  let gate = null, alive = true;
  const list = sec.querySelector('.fg-list'), note = sec.querySelector('.fg-note');
  const sw = sec.querySelector('.gm-switch');
  function render() {
    if (!gate || !alive) return;
    sw.classList.toggle('on', gate.coachOff());
    const st = gate.gateState().coach || {};
    list.innerHTML = gate.COACHES.map((c) => {
      const open = gate.isOpen(c.feature), wait = gate.WAITING_COACHES.has(c.id);
      const s = st[c.id] === 'done' ? t("this_guide") : st[c.id] === 'skipped' ? t("skip") : t("haven_t_seen_it_yet");
      return `<div class="fg-item" role="listitem"><span>${legacyIcon(c.icon, 'help', 15)} ${c.name}<small>Lv.${c.level} · ${open ? (wait ? t("preparing_the_screen") : s) : t("still_locked")}</small></span><button class="gm-btn small" data-nav data-coach-replay="${c.id}" ${open && !wait ? '' : 'disabled'}>${open ? (wait ? t("coming_soon") : t("replay_2")) : `🔒 Lv.${c.level}`}</button></div>`;
    }).join('');
    note.textContent = gate.gateActive() ? t("now_lv_when_the_level_goes", { v0: gate.gateLevel() }) : t("all_functions_are_open_now_test");
  }
  sec.addEventListener('click', (e) => {
    if (!gate) return;
    const b = e.target.closest('[data-coach-replay]');
    if (b && !b.disabled) {
      gate.requestReplay(b.dataset.coachReplay);
      uiSound('select');
      if (opts.inGame) note.textContent = t("this_guide_starts_when_you_return");
      try {
        window.dispatchEvent(new CustomEvent('gimmick:coachReplay', { detail: { id: b.dataset.coachReplay } }));
      } catch {}
      render();
    }
  });
  // 줄 아무 데나 누르면 켬/끔 (누르는 사이 초점이 옮겨지며 click이 #home에서 나서 pointerup으로)
  sec.querySelector('[data-coach-off]').addEventListener('pointerup', (e) => {
    if (!gate || e.button > 0) return;
    gate.setCoachOff(!gate.coachOff());
    uiSound('toggle');
    render();
  });
  sec.querySelector('[data-coach-off]').addEventListener('keydown', (e) => {
    if ((e.code === 'Enter' || e.code === 'Space' || e.code === 'ArrowLeft' || e.code === 'ArrowRight') && gate) {
      e.preventDefault();
      e.stopPropagation();
      gate.setCoachOff(!gate.coachOff());
      uiSound('toggle');
      render();
    }
  });
  const onGate = () => render();
  window.addEventListener('gimmick:gate', onGate);
  import('./featureGate.js')
    .then((m) => {
      gate = m;
      render();
    })
    .catch(() => (sec.hidden = true));
  return {
    destroy() {
      alive = false;
      window.removeEventListener('gimmick:gate', onGate);
    },
  };
}

export function createSettingsPanel(opts = {}) {
  overlapLayoutCss();
  const wrap = document.createElement('div');
  wrap.className = 'gm-setwrap';
  wrap.innerHTML = `<div class="gm-set-tabs" role="tablist">
      <button class="gm-tab on" data-tab="general" data-nav role="tab">${designIcon('settings', '', 15)}${t("general")}</button>
      <button class="gm-tab" data-tab="keys" data-nav role="tab"><span class="gm-keys-label">${designIcon('keyboard', '', 15)}${t("key_bindings")}</span><span class="badge" hidden>!</span></button>
      <button class="gm-tab" data-tab="pad" data-nav role="tab">${designIcon('pad', '', 15)}${t("gamepad")}<span class="dot" hidden></span></button>
    </div>`;
  const root = document.createElement('div');
  root.className = 'gm-settings';
  wrap.appendChild(root);
  const help = document.createElement('div');
  help.className = 'gm-set-help';
  help.innerHTML = `<span>${t("for_the_first_time_we_recommend")}</span><button class="gm-btn" data-nav>${t("beginner_recommendations_applied")}</button><output class="gm-set-feedback" role="status" aria-live="polite"></output>`;
  root.appendChild(help);
  // 한 번에 읽을 수 있는 크기로 묶음만 나눠요. 설정 키와 값은 그대로예요.
  const settingPages = [
    ['media', t("audio_display"), [t("sound"), t("display_graphics")]],
    ['drive', t("driving_assists"), [t("driving"), t("steering_assists")]],
    ['race', t("race_hud"), [t("race"), t("hud")]],
    ['touch', t("touch"), [t("touch_controls")]],
    ['coach', t("guides"), [t("guides")]], // 기능 해금 안내 (작업 C, 2026-11-15)
  ];
  const categories = document.createElement('div');
  categories.className = 'gm-set-categories';
  categories.setAttribute('role', 'tablist');
  categories.setAttribute('aria-label', t("general_settings_classification"));
  categories.innerHTML = settingPages.map(([id,label],i) => `<button class="gm-btn small${i ? '' : ' on'}" type="button" role="tab" aria-selected="${!i}" data-setting-page="${id}" data-nav>${label}</button>`).join('');
  root.prepend(categories);
  let visibleSettingPage = settingPages[0][0];
  function showSettingPage(id, motion = true) {
    const page = settingPages.find(p => p[0] === id && (id !== 'touch' || touchMode())) || settingPages[0];
    categories.querySelectorAll('button').forEach(b => { const on = b.dataset.settingPage === page[0]; b.classList.toggle('on', on); b.setAttribute('aria-selected', String(on)); });
    root.querySelectorAll('.gm-set-group').forEach(g => { g.hidden = !page[2].includes(g.dataset.settingGroup); });
    root.closest('.scroll')?.scrollTo(0,0);
    if (motion && page[0] !== visibleSettingPage) {
      const direction = tabDirection(settingPages.map(p => p[0]), visibleSettingPage, page[0]);
      root.querySelectorAll('.gm-set-group:not([hidden])').forEach(g => enterView(g, direction, { distance: 10 }));
    }
    visibleSettingPage = page[0];
  }
  categories.addEventListener('click', e => { const b = e.target.closest('[data-setting-page]'); if(b) { showSettingPage(b.dataset.settingPage); uiSound('toggle'); } });
  const feedback = text => { help.querySelector('output').textContent = text; };
  const getValue = key => key === 'language' ? getLanguage() : settings.get(key);
  async function setValue(key, value) {
    if (key !== 'language') return settings.set(key, value);
    if (value === getLanguage()) return;
    if (opts.inGame && !await confirmDialog(t('language'), t('language_reload'))) return;
    if (!setLanguage(value)) return;
    const url = new URL(location.href);
    if (!opts.inGame) url.searchParams.set('menu', 'settings');
    location.replace(url);
  }
  // 레벨로 잠긴 값 (홈만: 봇 '어려움'·'마스터', featureGate). 돌려주는 값 = '🔒 Lv.4' 같은 글 또는 null
  const optLock = (key, v) => { try { return opts.optionLock ? opts.optionLock(key, v) : null; } catch { return null; } };
  help.querySelector('button').addEventListener('click', () => {
    for (const [key, value] of Object.entries({gearbox:'auto',racingLine:true,steerSens:1,steerRamp:'smooth',brakeAssist:'light',steerAssist:'light',tcs:true})) settings.set(key, value);
    feedback(t("recommendation_for_beginners_automatic_shifting_line"));
  });
  const keyPanel = createKeybindPanel({ sound: uiSound });
  keyPanel.el.hidden = true;
  wrap.appendChild(keyPanel.el);
  const touchPanel = document.createElement('div');
  touchPanel.className = 'te-entry';
  touchPanel.hidden = true;
  touchPanel.innerHTML = `<p>${t('touch_edit_entry')}</p><button type="button" class="gm-btn" data-nav data-touch-edit>${designIcon('touch', '', 15)}${t('touch_edit_title')}</button>`;
  touchPanel.querySelector('button').addEventListener('click', openTouchEditor);
  wrap.appendChild(touchPanel);
  const padPanel = createPadPanel({ sound: uiSound });
  padPanel.el.hidden = true;
  wrap.appendChild(padPanel.el);
  // 패드가 연결돼 있으면 탭에 초록 점
  const padDot = () => (wrap.querySelector('.gm-tab .dot').hidden = !pad.connected());
  padDot();
  const offPad = pad.onConnect(padDot);
  let tab = 'general';
  function showTab(name, motion = true) {
    const previous = tab;
    tab = name === 'keys' || name === 'pad' ? name : 'general';
    root.hidden = tab !== 'general';
    const mobile = touchMode();
    keyPanel.el.hidden = tab !== 'keys' || mobile;
    touchPanel.hidden = tab !== 'keys' || !mobile;
    padPanel.el.hidden = tab !== 'pad';
    wrap.querySelectorAll('.gm-tab').forEach((b) => {
      const on = b.dataset.tab === tab;
      b.classList.toggle('on', on);
      b.setAttribute('aria-selected', String(on));
    });
    if (motion && tab !== previous) enterView({ general: root, keys: mobile ? touchPanel : keyPanel.el, pad: padPanel.el }[tab],
      tabDirection(['general', 'keys', 'pad'], previous, tab), { distance: 12 });
  }
  wrap.querySelector('.gm-set-tabs').addEventListener('click', (e) => {
    const b = e.target.closest('.gm-tab');
    if (!b) return;
    if (b.dataset.tab !== tab) uiSound('toggle');
    showTab(b.dataset.tab);
    if (b.dataset.tab === 'keys' && touchMode()) openTouchEditor();
  });
  // 겹치는 키가 있으면 조작키 탭에 빨간 점
  const keyBadge = () => (wrap.querySelector('.gm-tab .badge').hidden = touchMode() || !keybinds.ACTIONS.some((a) => keybinds.conflictsOf(a.id).length));
  keyBadge();
  const offKeys = keybinds.onChange(() => {
    keyBadge();
    if (!touchMode()) refreshDescriptions(false);
  });
  const rows = [];
  let group = null, groupEl = null;
  for (const d of PANEL_SETTINGS) {
    if (d.hidden) continue;
    const host = d.tab === 'pad' ? padPanel.settingsEl : root;
    if (d.group !== group) {
      group = d.group;
      groupEl = document.createElement('section');
      groupEl.className = 'gm-set-group';
      groupEl.dataset.settingGroup = group;
      groupEl.innerHTML = `<h3>${group}</h3>`;
      host.appendChild(groupEl);
    }
    const row = document.createElement('div');
    row.className = 'gm-set-row';
    row.tabIndex = 0;
    row.dataset.nav = '';
    row.dataset.adjust = d.key;
    const desc = typeof d.desc === 'function' ? d.desc() : d.desc; // 함수면 지금 조작키를 넣은 글자
    row.innerHTML = `<div class="gm-set-label"><b>${d.label}</b>${desc ? `<small>${desc}</small>` : ''}</div><div class="gm-set-ctl"></div>`;
    const ctl = row.querySelector('.gm-set-ctl');
    if (d.type === 'slider') {
      ctl.innerHTML = `<input type="range" min="0" max="100" step="5" tabindex="-1"><output></output>`;
      const r = ctl.querySelector('input');
      r.addEventListener('input', () => settings.set(d.key, +r.value / 100));
    } else if (d.type === 'toggle') {
      ctl.innerHTML = `<button class="gm-switch" tabindex="-1" aria-label="${d.label}"><i></i></button>`;
      ctl.querySelector('button').addEventListener('click', () => {
        settings.set(d.key, !settings.get(d.key));
        uiSound('toggle');
      });
    } else {
      ctl.innerHTML = `<div class="gm-seg">${d.options.map(([v, l], i) => `<button tabindex="-1" data-i="${i}">${l}</button>`).join('')}</div>`;
      ctl.querySelectorAll('button').forEach((b) =>
        b.addEventListener('click', () => {
          const lock = optLock(d.key, d.options[+b.dataset.i][0]);
          if (lock) return feedback(t("open_on", { v0: d.label, v1: d.options[+b.dataset.i][1], v2: lock }));
          setValue(d.key, d.options[+b.dataset.i][0]);
          uiSound('toggle');
        }),
      );
    }
    groupEl.appendChild(row);
    rows.push({ d, row, ctl });
  }
  const coachBox = createCoachSettings(root, opts);
  const foot = document.createElement('div');
  foot.className = 'gm-set-foot';
  foot.innerHTML = `<span>${t("it_is_saved_immediately_after_changing")}</span><button class="gm-btn small" data-nav tabindex="0">${t("revert_to_default")}</button>`;
  foot.querySelector('button').addEventListener('click', () => {
    settings.reset();
    feedback(t("the_setting_value_has_been_returned"));
    uiSound('select');
  });
  root.appendChild(foot);
  foot.prepend(help);
  showSettingPage('media');
  const presetToggle = document.createElement('button');
  presetToggle.type='button'; presetToggle.className='gm-btn small ns-presets-toggle'; presetToggle.dataset.nav=''; presetToggle.textContent=t("picking_a_batch_edit_my_keys");
  presetToggle.onclick=()=>keyPanel.el.classList.toggle('ns-presets-open');
  keyPanel.el.prepend(presetToggle);
  keyPanel.el.addEventListener('click',e=>{if(e.target.closest('[data-preset]'))keyPanel.el.classList.remove('ns-presets-open');});
  const editor = keyPanel.el.querySelector('.kb-custom-editor');
  const keyGroups = [...editor.querySelectorAll('.kb-group')];
  compactSectionTabs(editor, [[t("driving_and_flying"),keyGroups.slice(0,2)],[t("shifting_and_lace"),keyGroups.slice(2,4)],[t("help_screen"),keyGroups.slice(4)]], t("bundle_of_control_keys"));
  const padGroups = [...padPanel.el.querySelectorAll('.kb-group')];
  compactSectionTabs(padPanel.el, [[t("sensitivity_and_vibration"),[padPanel.settingsEl]],[t("driving_and_flying"),padGroups.slice(0,2)],[t("shifting_and_lace"),padGroups.slice(2,4)],[t("help_screen"),padGroups.slice(4)]], t("pad_settings_bundle"));

  function refreshDescriptions(mobile) {
    const mobileDescriptions = { racingLine: 'touch_line_help', steerSens: 'touch_steer_help' };
    for (const { d, row } of rows) {
      if (d.key === 'steerRamp') row.hidden = mobile;
      if (typeof d.desc !== 'function' && d.key !== 'steerSens') continue;
      const desc = row.querySelector('.gm-set-label small');
      const normal = typeof d.desc === 'function' ? d.desc() : d.desc;
      const mobileKey = mobileDescriptions[d.key];
      desc.textContent = mobile ? (mobileKey ? t(mobileKey) : '') : normal;
      desc.hidden = !desc.textContent;
    }
  }
  function refreshDevice() {
    const mobile = touchMode();
    categories.querySelector('[data-setting-page="touch"]').hidden = !mobile;
    wrap.querySelector('.gm-keys-label').textContent = t(mobile ? 'touch_edit_title' : 'key_bindings');
    foot.querySelector(':scope > span').textContent = t(mobile ? 'touch_settings_note' : 'it_is_saved_immediately_after_changing');
    keyBadge();
    refreshDescriptions(mobile);
    showSettingPage(visibleSettingPage, false);
    showTab(tab, false);
  }
  refreshDevice();
  window.addEventListener('gimmick:control-device', refreshDevice);

  function refresh() {
    for (const { d, ctl } of rows) {
      const v = getValue(d.key);
      if (d.type === 'slider') {
        const r = ctl.querySelector('input');
        if (document.activeElement !== r) r.value = Math.round(v * 100);
        r.style.setProperty('--p', `${Math.round(v * 100)}%`);
        ctl.querySelector('output').textContent = `${Math.round(v * 100)}%`;
      } else if (d.type === 'toggle') {
        ctl.querySelector('button').classList.toggle('on', !!v);
      } else {
        ctl.querySelectorAll('button').forEach((b) => {
          b.classList.toggle('on', d.options[+b.dataset.i][0] === v);
          if (!opts.optionLock) return;
          const lock = optLock(d.key, d.options[+b.dataset.i][0]);
          b.classList.toggle('fg-optlock', !!lock);
          b.title = lock ? t("open_in", { v0: lock }) : '';
          const l = d.options[+b.dataset.i][1];
          b.textContent = lock && !designB ? `🔒 ${l}` : l;
          if (lock && designB) b.insertAdjacentHTML('afterbegin', designIcon('lock', '', 13));
        });
      }
    }
  }
  refresh();
  const off = settings.onChange(refresh);

  /** 키보드 ←→로 값 바꾸기 (key = 설정 이름, dir = -1 / +1) */
  function adjust(key, dir) {
    const d = PANEL_SETTINGS.find((x) => x.key === key);
    if (!d) return;
    const v = getValue(key);
    if (d.type === 'slider') settings.set(key, Math.max(0, Math.min(1, Math.round((v + dir * 0.1) * 10) / 10)));
    else if (d.type === 'toggle') settings.set(key, !v);
    else {
      const i = d.options.findIndex((o) => o[0] === v);
      let j = Math.max(0, Math.min(d.options.length - 1, (i < 0 ? 0 : i) + dir));
      while (j !== i && j >= 0 && optLock(key, d.options[j][0])) j -= dir; // 잠긴 값은 건너뜀 (레벨 해금)
      if (j < 0 || j >= d.options.length) return;
      setValue(key, d.options[j][0]);
    }
    uiSound('toggle');
  }
  // 클릭한 줄로 포커스 (마우스로 고른 줄도 키보드로 이어서 조절)
  for (const host of [root, padPanel.settingsEl])
    host.addEventListener('pointerdown', (e) => {
      const row = e.target.closest('.gm-set-row');
      if (row) row.focus({ preventScroll: true });
    });
  return {
    el: wrap,
    adjust,
    refresh,
    showTab,
    /** 일반 설정 안 분류 ('media' | 'drive' | 'race' | 'touch' | 'coach') */
    showPage(id) {
      showTab('general');
      showSettingPage(id);
    },
    get tab() {
      return tab;
    },
    destroy() {
      off();
      coachBox.destroy();
      offKeys();
      offPad();
      window.removeEventListener('gimmick:control-device', refreshDevice);
      keyPanel.destroy();
      padPanel.destroy();
    },
  };
}

/** 조작법 화면 (홈·ESC 메뉴 같이 씀). 키 글자는 지금 정한 조작키(keybinds.js)를 따라 바뀜. opts.onEditKeys = "키 바꾸기" 버튼 */
export function createControlsPage(opts = {}) {
  overlapLayoutCss();
  const el = document.createElement('div');
  el.className = 'gm-controls';
  const K = (...ids) => ids.map((id) => keybinds.html(id)).join('');
  const k1 = (id) => keybinds.html(id, 1);
  // 왼쪽·오른쪽 기본 키 먼저, 그다음 보조 키 (A D ← → 순서)
  const slotKeys = (...ids) =>
    [0, 1].flatMap((slot) => ids.map((id) => keybinds.get(id)[slot]).filter(Boolean)).map((c) => `<kbd>${codeLabel(c)}</kbd>`).join('') || `<kbd class="none">${t("none")}</kbd>`;
  const row = (keys, what, sub = '') => `<div class="gm-ctl-row"><div class="gm-keys">${keys}</div><div><b>${what}</b>${sub ? `<small>${sub}</small>` : ''}</div></div>`;
  function render() {
    if (touchMode()) {
      const touchRow = (icon, what, sub) => row(`<span class="te-token">${icon}</span>`, t(what), sub);
      el.innerHTML = `<section class="gm-touchctl"><h3>${t('touch_controls')}</h3>
        ${touchRow(touchSteeringCue(), 'steering', touchSteeringHint())}
        ${touchRow('▲ ▼', 'acceleration_break_2', t('touch_pedal_help'))}
        ${touchRow('⚡', 'rush_use', t('rush_help'))}
        ${touchRow('⬆ ⬇', 'ascending_falling', t('buttons_only_appear_on_airplanes'))}
        ${touchRow('👁 ↺ ☰', 'vision_return_menu', t('touch_quick_help'))}
        ${opts.onEditKeys ? `<button type="button" class="gm-btn small" data-nav data-editkeys>${t('touch_edit_title')}</button>` : ''}
      </section>`;
      el.querySelector('[data-editkeys]')?.addEventListener('click', opts.onEditKeys);
      return;
    }
    el.innerHTML = `
    <section><h3>${t("basic_driving", { v1: PRESETS.find(p => p.id === keybinds.preset())?.name || t("my_settings") })}</h3>
      ${row(K('throttle'), t("acceleration"), t("press_and_hold_the_pedal_slowly"))}
      ${row(K('brake'), t("break_reverse"), t("press_while_standing_to_go_back"))}
      ${row(slotKeys('left', 'right'), t("change_direction"), t("the_faster_the_handle_the_less"))}
      ${row(designIcon('settings', '🧪', 16), t("new_driving_sense_test"), t("setting_driving_helping_the_front_wheel"))}
      ${row(K('rush'), t("rush_use"), t("rush_help"))}
      ${actionVisible('booster') ? row(K('booster'), t("use_of_items"), t("write_items_in_power_up_races")) : ''}
    </section>
    <section><h3>${t("race")}</h3>
      ${row('<span class="gm-lights"><i></i><i></i><i></i><i></i><i></i></span>', t("starting_lights"), t("the_moment_5_red_lights_go", { v0: K('throttle') }))}
      ${row(designIcon('wind', '💨', 16), t("slipstream"), t("if_you_stick_right_behind_the"))}
      ${row(designIcon('magnet', '🧲', 16), t("tow_assist"), t("it_automatically_accelerates_when_the_car"))}
      ${row(K('respawn'), t("return_to_the_road"), t("when_you_get_off_the_road"))}
      ${row(K('restart'), t("redo_on_the_result_screen"))}
      ${row(K('menu'), t("menu_pause"), t("set_up_restart_home"))}
    </section>
    <section><h3>${t("automatic_transformation_mode")}</h3>
      ${row(designIcon('car', '🚗', 16), t("normal_2"), t("normal_mode"))}
      ${row(designIcon('bolt', '🔥', 16), t("acceleration"), t("if_the_steering_wheel_is_over"))}
      ${row(designIcon('boat', '🚤', 16), t("ship"), t("auto_on_water"))}
      ${row(designIcon('plane', '✈️', 16), t("flight_2"), t("automatic_take_off_rise_descending_turning", { v0: K('climb'), v1: K('dive'), v2: slotKeys('left', 'right'), v3: K('throttle') }))}
    </section>
    <section><h3>${t("other_than_that")}</h3>
      ${row(K('gearbox'), t("auto_manual_shifting"), `${t("manual_2")} ` + k1('shiftUp') + ` ${t("raised")} ` + k1('shiftDown') + ` ${t("fall")}`)}
      ${row(K('camView'), t("change_the_point_of_view"), t("basic_near_chase_far_chase_bonnet"))}
      ${row(K('racingLine'), t("turning_on_off_the_racing_line"), t("green_step_yellow_release_red_break"))}
      ${row(K('sound'), t("turning_off_on_the_sound"))}
    </section>
    <section class="gm-padctl${pad.connected() ? ' on' : ''}"><h3>${t("gamepad_2", { v22: pad.connected() ? `<span class="ok">${t("connected")}</span>` : `<small>${t("connect_and_use_immediately_after_pressing")}</small>` })}</h3>
      ${row(`<kbd class="pad">${t("l_stick")}</kbd>`, t("steering"), t("it_bends_as_much_as_it"))}
      ${row(pad.html('throttle') + pad.html('brake'), t("acceleration_break_2"), t("as_much_as_you_step_on"))}
      ${row(pad.html('rush'), t("rush_use"), t("rush_key_desc"))}
      ${row(pad.html('climb'), t("take_off_and_ascend_flying"), t("descent", { v0: pad.html('dive') }))}
      ${actionVisible('booster') ? row(pad.html('booster') + pad.html('respawn'), t("use_of_items_and_return")) : row(pad.html('respawn'), t("return_to_the_road"))}
      ${row(pad.html('shiftDown') + pad.html('shiftUp'), t("gear_down_lifting_manual"), t("auto_manual_racing_line_viewpoint", { v0: pad.html('gearbox'), v1: pad.html('racingLine'), v2: pad.html('camView') }))}
      ${row(pad.html('menu') + pad.html('restart'), t("menu_redo_result_screen"), `${t("select_from_the_menu", { v0: pad.name(0) ? `<kbd class="pad pf pf0">${pad.name(0)}</kbd>` : '' })} <kbd class="pad pf pf1">${pad.name(1)}</kbd> ${t("back")}`)}
    </section>
    <p class="gm-tip">${t("if_you_quickly_rub_the_red")} <b>${t("apex_bonus")}</b>${t("your_car_becomes_a_boat_on", { v29: opts.onEditKeys ? `<button class="gm-btn small" data-nav data-editkeys>${t("change_the_control_key")}</button>` : '', v30: keybinds.preset() === 'custom' ? ` <span class="gm-custom">${t("see_it_in_my_settings")}</span>` : '' })}</p>`;
    const sections = [...el.querySelectorAll(':scope > section')];
    compactSectionTabs(el, [[t("driving_and_race"),sections.slice(0,2)],[t("transformation_and_screen"),sections.slice(2,4)],[t("gamepad"),sections.slice(4)]], t("bundle_of_controls"));
    const b = el.querySelector('[data-editkeys]');
    if (b) b.addEventListener('click', () => opts.onEditKeys());
  }
  render();
  keybinds.onChange(render);
  pad.onChange(render);
  pad.onConnect(render);
  window.addEventListener('gimmick:control-device', render);
  settings.onChange(key => { if (key === 'touchSteer' && touchMode()) render(); });
  return el;
}

/**
 * 화살표 키로 가까운 버튼/줄로 이동 (격자·목록 모두). container 안의 [data-nav] 중에서 고름
 * @returns 이동했으면 true
 */
export function spatialMove(container, dir) {
  const items = [...container.querySelectorAll('[data-nav]')].filter((e) => e.offsetParent !== null && !e.disabled);
  if (!items.length) return false;
  const cur = document.activeElement;
  if (!items.includes(cur)) {
    items[0].focus();
    return true;
  }
  const a = cur.getBoundingClientRect();
  const ax = a.left + a.width / 2, ay = a.top + a.height / 2;
  let best = null, bestScore = Infinity;
  for (const e of items) {
    if (e === cur) continue;
    const b = e.getBoundingClientRect();
    const bx = b.left + b.width / 2, by = b.top + b.height / 2;
    const dx = bx - ax, dy = by - ay;
    let main, side;
    if (dir === 'up') (main = -dy), (side = Math.abs(dx));
    else if (dir === 'down') (main = dy), (side = Math.abs(dx));
    else if (dir === 'left') (main = -dx), (side = Math.abs(dy));
    else (main = dx), (side = Math.abs(dy));
    if (main <= 4) continue;
    // 옆으로(←→)는 같은 줄에 있는 것만 (조작키 칸에서 ←를 누르면 엉뚱하게 위쪽 탭으로 튀지 않게)
    if ((dir === 'left' || dir === 'right') && (b.bottom < a.top + 4 || b.top > a.bottom - 4)) continue;
    const score = main + side * 2.2;
    if (score < bestScore) (bestScore = score), (best = e);
  }
  if (!best) return false;
  best.focus();
  best.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  return true;
}

/**
 * 확인 창: "정말 홈으로 갈까요?" → 예/아니오. Enter = 예, Esc = 아니오
 * @returns Promise<boolean>
 */
export function confirmDialog(title, text, okLabel = t("confirmation"), cancelLabel = t("cancel")) {
  return new Promise((resolve) => {
    const prevFocus = document.activeElement;
    const wrap = document.createElement('div');
    wrap.className = 'gm-confirm';
    wrap.innerHTML = `<div class="box" role="dialog" aria-modal="true"><h3></h3><p></p><div class="btns"><button class="gm-btn" data-r="0"></button><button class="gm-btn primary" data-r="1"></button></div></div>`;
    wrap.querySelector('h3').textContent = title;
    wrap.querySelector('p').textContent = text;
    wrap.querySelector('[data-r="0"]').textContent = cancelLabel;
    wrap.querySelector('[data-r="1"]').innerHTML = `${okLabel}<kbd>Enter</kbd>`;
    const done = (r) => {
      window.removeEventListener('keydown', onKey, true);
      wrap.remove();
      uiSound(r ? 'select' : 'back');
      if (prevFocus && prevFocus.focus) prevFocus.focus({ preventScroll: true });
      resolve(r);
    };
    const onKey = (e) => {
      e.stopImmediatePropagation();
      if (e.code === 'Escape') (e.preventDefault(), done(false));
      else if (e.code === 'Enter' || e.code === 'NumpadEnter') {
        e.preventDefault();
        done(document.activeElement && document.activeElement.dataset.r === '0' ? false : true);
      } else if (['ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code)) {
        e.preventDefault();
        const bs = wrap.querySelectorAll('button');
        (document.activeElement === bs[1] ? bs[0] : bs[1]).focus();
        uiSound('move');
      }
    };
    wrap.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (b) done(b.dataset.r === '1');
      else if (e.target === wrap) done(false);
    });
    window.addEventListener('keydown', onKey, true);
    document.body.appendChild(wrap);
    wrap.querySelector('[data-r="1"]').focus();
  });
}

/** 지금 이 창이 입력을 받는 확인 창을 띄우고 있는지 */
export function dialogOpen() {
  return !!document.querySelector('.gm-confirm, .te-dialog[open]');
}
