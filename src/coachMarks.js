import { legacyIcon } from './ui/icons.js';
import { t } from './i18n.js';
// 코치 마크 안내 (작업 C, 2026-11-15, 설계 .debug/design/upgrade-design.md 8.3)
//   새 기능이 열리면 화면을 어둡게 하고 눌러야 할 버튼만 구멍을 뚫어 빛나게 + 말풍선. 그 버튼만 눌림.
//   단계마다 [건너뛰기](이 안내만 끝) · 작은 '안내 모두 끄기'. Enter = 빛나는 버튼 누르기 / 다음, Esc = 건너뛰기,
//   패드 A/B = gamepad.js가 Enter/Esc를 보냄. 휴대폰 좁은 화면은 말풍선이 화면 아래(또는 위) 시트로.
//   대상은 화면 요소의 data-coach="이름" 이름표로만 찾음 (선택자에 기대지 않게). 이름표 목록 = .debug/agents/coach-contract.md
//   아직 이름표가 없는 다른 사람 화면(partsUI·metaUI·lobby)은 FALLBACK 선택자로 잠시 찾음 → 이름표가 붙으면 그쪽이 먼저
// 쓰는 법 (home.js):
//   const coach = createCoach({ home, goMain, onEnd, onRace })
//   coach.run(id) · coach.queue() (기다리는 안내 하나) · coach.skip() · coach.off(true) · coach.running · lockTip(el, featureId)
import * as gate from './featureGate.js';

function ensureStyle() {
  if (typeof document === 'undefined' || document.querySelector('link[data-coach-css]')) return;
  const ln = document.createElement('link');
  ln.rel = 'stylesheet';
  ln.href = new URL('./coach.css', import.meta.url).href;
  ln.dataset.coachCss = '1';
  document.head.appendChild(ln);
  // 잠긴 작은 기능 숨기기: #home.fg-off-<기능> [data-gate-hide~="<기능>"] (다른 화면도 이 이름표만 붙이면 됨)
  const st = document.createElement('style');
  st.dataset.coachGate = '1';
  st.textContent = gate.FEATURES.map((f) => `#home.fg-off-${f.id} [data-gate-hide~="${f.id}"]`).join(',\n') + '{display:none!important}';
  document.head.appendChild(st);
}

/** 이름표가 아직 없는 곳 (작업 D·Codex 보상 길·lobby가 data-coach를 붙이면 그쪽을 먼저 씀) */
const FALLBACK = {
  'parts.slot.engine': '[data-slot="engine"]',
  'parts.slot.gearbox': '[data-slot="gearbox"]',
  'parts.slot.tire': '[data-slot="tire"]',
  'parts.slot.aero': '[data-slot="aero"]',
  'parts.slot.water': '[data-slot="water"]',
  'parts.card.gear_short': '[data-part="gear_short"]',
  'parts.fit': '.pu-detail [data-fit]',
  'meta.tab.achievements': '[data-mt-tab="achievements"]',
  'meta.tab.path': '[data-mt-tab="path"]',
  'meta.tab.goals': '[data-mt-tab="goals"]',
  'meta.tab.shop': '[data-mt-tab="shop"]',
  'shop.kind.part': '[data-shop-kind="part"]',
  'shop.money': '.mt-shop-intro, .mt-summary',
  'shop.card': '.mt-shop-grid .mt-product-art',
  'goals.daily': '.mt-goal-section',
  'garage.costume': '.mt-costume-box .mt-costume',
  'lobby.create': '#lobby [data-act="create"]',
  'lobby.join': '#lobby [data-act="join"]',
};

const W = 'click', I = 'info';
/** 안내 스크립트 13개 (설계 8.3). t: click = 그 버튼을 눌러야 다음, info = [다음] 버튼 */
export const SCRIPTS = {
  garage: [
    { t: W, target: 'home.garage', title: t("the_garage_is_open"), text: t("it_s_a_place_to_look") },
    { t: W, target: 'garage.card', title: t("choosing_a_car"), text: t("the_car_you_have_can_ride") },
    { t: W, target: 'garage.tab.custom', title: t("change_the_color"), text: t("change_the_color_of_the_car") },
    { t: I, target: 'garage.paint', title: t("choose_your_favorite_color"), text: t("once_you_ve_selected_go_back") },
  ],
  time: [
    { t: W, target: 'home.play', title: t("time_attack_is_open"), text: t("you_can_choose_the_race_method") },
    { t: W, target: 'mode.time', title: t("time_attack"), text: t("click_on_this_card_to_pick") },
    { t: I, target: 'mode.time', title: t("a_match_with_me"), text: t("run_like_my_best_record_ghost") },
  ],
  records: [
    { t: W, target: 'home.records', title: t("my_record_is_open"), text: t("collect_my_best_records_on_each") },
    { t: I, target: 'records.mine', title: t("every_map_is_my_best"), text: t("records_of_the_completion_time_the") },
  ],
  parts: [
    { t: W, target: 'home.garage', title: t("parts_assembly_is_open"), text: t("you_can_replace_parts_in_the") },
    { t: W, target: 'garage.card', title: t("picking_my_car"), text: t("press_the_car_to_insert_the") },
    { t: W, target: 'garage.tab.parts', title: t("build_tab"), text: t("there_are_engines_gears_tires_wings") },
    { t: W, target: 'parts.slot.gearbox', title: t("gear_kan"), text: t("first_choose_the_space_you_want") },
    { t: W, target: 'parts.card.gear_short', title: t("accelerated_gear"), text: t("each_part_has_its_own_good") },
  ],
  shop: [
    { t: W, target: 'home.shop', title: t("shop_unlocked"), text: t("it_is_a_place_where_cars") },
    { t: W, target: 'shop.kind.part', title: t("parts"), text: t("choose_and_take_a_look") },
    { t: I, target: 'shop.money', title: t("feet_pieces"), text: t("race_goal_buy_tea_and_parts") },
    { t: W, target: 'shop.card', title: t("view_products"), text: t("click_on_the_card_to_look") },
  ],
  goals: [
    { t: W, target: 'home.goals', title: t("achievements_goals_unlocked"), text: t("records_that_have_run_so_far") },
    { t: W, target: 'meta.tab.goals', title: t("daily_weekly_goals"), text: t("if_you_break_the_goal_that") },
    { t: W, target: 'meta.tab.path', title: t("reward_road"), text: t("take_a_look_at_what_opens") },
  ],
  custom: [
    { t: W, target: 'home.garage', title: t("liveries_unlocked"), text: t("decorate_your_car_in_the_garage") },
    { t: W, target: 'garage.card', title: t("tea_to_decorate"), text: t("press_the_car") },
    { t: W, target: 'garage.tab.custom', title: t("customize_tab"), text: t("there_is_a_costume_under_the") },
    { t: W, target: 'garage.costume', title: t("liveries"), text: t("click_to_preview_decorate_with_custom") },
  ],
  item: [
    { t: W, target: 'home.play', title: t("power_up_race_unlocked"), text: t("press_play") },
    { t: I, target: 'mode.item', title: t("power_up_race_2"), text: t("pass_through_the_box_and_get") },
  ],
  upgrade: [
    { t: W, target: 'home.garage', title: t("part_upgrades_unlocked"), text: t("you_can_make_the_parts_you") },
    { t: W, target: 'garage.card', title: t("my_car"), text: t("press_the_car") },
    { t: W, target: 'garage.tab.parts', title: t("build_tab"), text: t("the_part_card_has_a_star") },
    { t: I, target: 'parts.star', title: t("upgrade_level"), text: t("reinforcement_increases_the_advantages_and_reduces") },
    { t: W, target: 'parts.upgrade', title: t("upgrade"), text: t("reinforce_with_reinforced_pieces_click_to") },
    { t: I, target: 'upgrade.chance', title: t("probability"), text: t("failed_attempts_keep_your_current_level") },
  ],
  compare: [
    { t: W, target: 'home.garage', title: t("car_comparison_unlocked"), text: t("go_to_the_garage") },
    { t: W, target: 'garage.compare', title: t("compare"), text: t("take_a_look_at_the_performance") },
  ],
  champ: [
    { t: W, target: 'home.play', title: t("the_season_is_open"), text: t("press_play") },
    { t: W, target: 'mode.champ', title: t("grand_prix_season_2"), text: t("run_through_multiple_maps_and_set") },
    { t: W, target: 'mode.next', title: t("next_up"), text: t("i_m_going_to_pick_a") },
    { t: I, target: 'season.kinds', title: t("season_map_composition_2"), text: t("choose_between_basic_season_random_and") },
  ],
  ranking: [
    { t: W, target: 'home.records', title: t("online_leaderboards_are_open"), text: t("compete_with_other_people_s_records") },
    { t: I, target: 'records.board', title: t("world_ranking"), text: t("the_record_of_finishing_running_alone") },
    { t: I, target: 'records.ghost', title: t("race_ghost_2"), text: t("time_attacks_with_the_same_car") },
  ],
  online: [
    { t: W, target: 'home.online', title: t("the_online_room_is_open"), text: t("i_run_with_my_friend") },
    { t: I, target: 'lobby.create', title: t("create_room"), text: t("create_a_room_to_get_a"), lobby: true },
    { t: I, target: 'lobby.join', title: t("share_code"), text: t("if_you_send_a_code_or"), lobby: true },
  ],
};
export const STEP_COUNT = Object.values(SCRIPTS).reduce((n, s) => n + s.length, 0);

const visible = (el) => {
  if (!el || !el.isConnected) return false;
  if (el.closest('[hidden]')) return false;
  const r = el.getBoundingClientRect();
  if (r.width < 2 || r.height < 2) return false;
  const cs = getComputedStyle(el);
  return cs.visibility !== 'hidden' && cs.display !== 'none';
};
/** 이름표로 찾기 (보이는 것 중 첫째) */
export function findTarget(name) {
  for (const el of document.querySelectorAll(`[data-coach="${name}"]`)) if (visible(el)) return el;
  const fb = FALLBACK[name];
  if (fb) for (const el of document.querySelectorAll(fb)) if (visible(el)) return el;
  return null;
}

const reduced = () => {
  try {
    return matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
};
const escH = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

/** 잠긴 기능을 누르면 뜨는 작은 말풍선 (화면 이동 없음, Esc·바깥 클릭으로 닫힘) */
let tipEl = null, tipOff = null;
export function closeLockTip() {
  if (tipOff) tipOff();
  tipOff = null;
  if (tipEl) tipEl.remove();
  tipEl = null;
}
export function lockTip(anchor, featureId, { onRace, host = document.body } = {}) {
  ensureStyle();
  closeLockTip();
  const f = gate.featureOf(featureId);
  if (!f) return;
  const r = gate.racesTo(featureId);
  const el = document.createElement('div');
  el.className = 'cm-tip';
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-label', t("locked", { v0: f.name }));
  el.innerHTML = `<b>${t("open_on_lv", { v0: r.level, v1: r.races ? ` ${t("about_version", { v0: r.races, n: r.races })}` : '' })}</b><p>${legacyIcon(escH(f.icon), 'help', 16)} ${escH(f.name)} · ${escH(f.desc)}</p><div class="cm-tipbtns">${onRace ? `<button class="gm-btn primary small" data-cm="race">${t("lace_now")}</button>` : ''}<button class="gm-btn small" data-cm="close">${t("close")}</button></div>`;
  host.appendChild(el);
  tipEl = el;
  // 자리: 버튼 아래(안 되면 위), 화면 안
  const a = anchor.getBoundingClientRect(), vw = innerWidth, vh = innerHeight;
  const w = Math.min(320, vw - 24);
  el.style.width = w + 'px';
  const h = el.offsetHeight;
  let x = Math.max(12, Math.min(vw - w - 12, a.left + a.width / 2 - w / 2));
  let y = a.bottom + 10;
  if (y + h > vh - 12) y = a.top - h - 10;
  if (y < 12) y = Math.max(12, Math.min(vh - h - 12, a.top + a.height / 2 - h / 2));
  el.style.left = x + 'px';
  el.style.top = y + 'px';
  const back = document.activeElement;
  const done = (race) => {
    closeLockTip();
    if (back && back.focus) back.focus({ preventScroll: true });
    if (race && onRace) onRace();
  };
  const onClick = (e) => {
    const b = e.target.closest('[data-cm]');
    if (b) return done(b.dataset.cm === 'race');
    if (!el.contains(e.target) && !anchor.contains(e.target)) done(false);
  };
  const onKey = (e) => {
    if (e.code === 'Escape' || e.code === 'Backspace') {
      e.preventDefault();
      e.stopImmediatePropagation();
      done(false);
    }
  };
  setTimeout(() => document.addEventListener('click', onClick, true), 0);
  window.addEventListener('keydown', onKey, true);
  tipOff = () => {
    document.removeEventListener('click', onClick, true);
    window.removeEventListener('keydown', onKey, true);
  };
  el.querySelector('.gm-btn').focus({ preventScroll: true });
  clearTimeout(lockTip.t);
  lockTip.t = setTimeout(() => tipEl === el && done(false), 9000);
}

/**
 * 코치 마크 만들기. opts:
 *   home      = #home 요소 (안내가 뜨는 화면)
 *   goMain()  = 안내 시작 전에 홈 첫 화면으로
 *   blocked() = true면 기다림 (레벨 업 창·확인 창 등)
 *   onEnd(id, status) = 끝났을 때 ('done' | 'skipped')
 */
export function createCoach(opts = {}) {
  ensureStyle();
  let cur = null; // { id, steps, i, el, since, scrolled, resolve, missedRun }
  let raf = 0;
  const root = document.createElement('div');
  root.className = 'cm-root';
  root.hidden = true;
  root.innerHTML = `<div class="cm-shade" data-s="t"></div><div class="cm-shade" data-s="b"></div><div class="cm-shade" data-s="l"></div><div class="cm-shade" data-s="r"></div>
    <div class="cm-cover"></div><div class="cm-ring"></div>
    <div class="cm-bubble" role="dialog" aria-modal="true" aria-live="polite">
      <div class="cm-top"><span class="cm-n"></span><button type="button" class="cm-off">${t("disable_all_guides")}</button></div>
      <h4></h4><p></p>
      <div class="cm-btns"><button type="button" class="gm-btn small cm-skip">${t("skip_2")} <kbd>Esc</kbd></button><button type="button" class="gm-btn small primary cm-next">${t("next_2")} <kbd>Enter</kbd></button></div>
      <div class="cm-wait" hidden>${t("wait_a_minute")}</div>
    </div>`;
  document.body.appendChild(root);
  const $ = (s) => root.querySelector(s);
  const bubble = $('.cm-bubble'), ring = $('.cm-ring'), cover = $('.cm-cover');
  bubble.tabIndex = -1;
  const shades = [...root.querySelectorAll('.cm-shade')];

  const pausedNow = () => {
    if (document.querySelector('.gm-confirm')) return true;
    if (opts.blocked && opts.blocked()) return true;
    if (cur && !cur.steps[cur.i].lobby && document.getElementById('lobby')) return true;
    return false;
  };
  function shake() {
    if (reduced()) return;
    bubble.classList.remove('cm-shake');
    void bubble.offsetWidth;
    bubble.classList.add('cm-shake');
  }
  // 어두운 막 = 클릭 막기 (말풍선만 흔들림)
  for (const s of [...shades, cover]) {
    s.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      shake();
    });
    s.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
    });
  }
  $('.cm-skip').addEventListener('click', () => end('skipped'));
  $('.cm-next').addEventListener('click', () => advance());
  $('.cm-off').addEventListener('click', () => {
    gate.setCoachOff(true);
    end('skipped');
    if (opts.toast) opts.toast(t("i_turned_off_all_guides_settings"));
  });

  function place(el) {
    const vw = innerWidth, vh = innerHeight;
    const pad = 6;
    let r = el ? el.getBoundingClientRect() : null;
    const box = r ? { l: Math.max(0, r.left - pad), t: Math.max(0, r.top - pad), r: Math.min(vw, r.right + pad), b: Math.min(vh, r.bottom + pad) } : { l: vw / 2, t: vh / 2, r: vw / 2, b: vh / 2 };
    const [st, sb, sl, sr] = shades;
    st.style.cssText = `left:0;top:0;width:${vw}px;height:${box.t}px`;
    sb.style.cssText = `left:0;top:${box.b}px;width:${vw}px;height:${Math.max(0, vh - box.b)}px`;
    sl.style.cssText = `left:0;top:${box.t}px;width:${box.l}px;height:${Math.max(0, box.b - box.t)}px`;
    sr.style.cssText = `left:${box.r}px;top:${box.t}px;width:${Math.max(0, vw - box.r)}px;height:${Math.max(0, box.b - box.t)}px`;
    ring.style.cssText = `left:${box.l}px;top:${box.t}px;width:${box.r - box.l}px;height:${box.b - box.t}px`;
    ring.hidden = !el;
    const info = !cur || cur.steps[cur.i].t !== W;
    cover.style.cssText = `left:${box.l}px;top:${box.t}px;width:${box.r - box.l}px;height:${box.b - box.t}px`;
    cover.hidden = !el || !info; // 설명 단계는 구멍도 막음 ([다음]으로만)
    // 말풍선 자리
    const narrow = vw < 560;
    bubble.classList.toggle('cm-sheet', narrow);
    const bw = narrow ? vw - 24 : Math.min(340, vw - 24);
    bubble.style.width = bw + 'px';
    const bh = bubble.offsetHeight || 150;
    let x, y;
    if (narrow) {
      x = 12;
      // 화면 아래 시트 (대상이 아래쪽이면 위로)
      const below = vh - bh - 12;
      y = !el || box.b < below - 8 ? below : box.t > bh + 24 ? 12 : below;
    } else {
      const gap = 14;
      const cands = [
        [box.l + (box.r - box.l) / 2 - bw / 2, box.b + gap],
        [box.l + (box.r - box.l) / 2 - bw / 2, box.t - bh - gap],
        [box.r + gap, box.t + (box.b - box.t) / 2 - bh / 2],
        [box.l - bw - gap, box.t + (box.b - box.t) / 2 - bh / 2],
      ];
      const fits = ([cx, cy]) => cy >= 8 && cy + bh <= vh - 8 && cx >= -bw / 2 && cx + bw <= vw + bw / 2;
      [x, y] = (el && cands.find(fits)) || [vw / 2 - bw / 2, el ? (box.b < vh / 2 ? vh - bh - 16 : 16) : vh / 2 - bh / 2];
    }
    x = Math.max(12, Math.min(vw - bw - 12, x));
    y = Math.max(8, Math.min(vh - bh - 8, y));
    bubble.style.left = x + 'px';
    bubble.style.top = y + 'px';
  }

  function showStep() {
    const s = cur.steps[cur.i];
    $('.cm-n').textContent = `${cur.name} · ${cur.i + 1}/${cur.steps.length}`;
    bubble.querySelector('h4').textContent = s.title;
    bubble.querySelector('p').textContent = s.text;
    $('.cm-next').hidden = s.t === W;
    $('.cm-next').innerHTML = cur.i === cur.steps.length - 1 ? `${t("i_know")} <kbd>Enter</kbd>` : `${t("next_2")} <kbd>Enter</kbd>`;
    if (cur.el) cur.el.classList.remove('cm-target');
    for (const e of document.querySelectorAll('.cm-target')) e.classList.remove('cm-target');
    cur.el = null;
    cur.since = performance.now();
    cur.scrolled = false;
  }
  function advance() {
    if (!cur) return;
    cur.missedRun = 0;
    if (cur.i + 1 >= cur.steps.length) return end('done');
    cur.i++;
    showStep();
  }
  function end(status) {
    if (!cur) return;
    const c = cur;
    cur = null;
    cancelAnimationFrame(raf);
    root.hidden = true;
    root.classList.remove('on');
    document.removeEventListener('click', onDocClick, true);
    document.removeEventListener('pointerdown', onDocClick, true);
    document.removeEventListener('pointerup', onDocClick, true);
    window.removeEventListener('keydown', onKey, true);
    if (c.el) c.el.classList.remove('cm-target');
    gate.setCoach(c.id, status);
    c.resolve(status);
    if (opts.onEnd) opts.onEnd(c.id, status);
  }
  function tick() {
    if (!cur) return;
    raf = requestAnimationFrame(tick);
    const s = cur.steps[cur.i];
    if (pausedNow()) {
      root.classList.add('cm-paused');
      cur.since = performance.now(); // 기다리는 동안은 시간을 안 셈
      return;
    }
    root.classList.remove('cm-paused');
    let el = cur.el && visible(cur.el) && cur.el.matches(`[data-coach="${s.target}"]${FALLBACK[s.target] ? ', ' + FALLBACK[s.target] : ''}`) ? cur.el : findTarget(s.target);
    if (el !== cur.el) {
      if (cur.el) cur.el.classList.remove('cm-target');
      cur.el = el;
      cur.scrolled = false;
      if (el) {
        el.classList.add('cm-target');
        // 대상에 초점을 주면 화면 코드가 '고름'으로 받는 곳이 있음(방식 카드 focusin) → 말풍선에 초점, Enter는 onKey가 대상을 누름
        if (s.t === W) bubble.focus({ preventScroll: true });
        else $('.cm-next').focus({ preventScroll: true });
      }
    }
    $('.cm-wait').hidden = !!el;
    if (el) cur.since = performance.now(); // 못 찾은 시간만 셈 (누른 뒤 화면이 바뀌는 사이는 놓침이 아님)
    if (el && !cur.scrolled) {
      cur.scrolled = true;
      const r = el.getBoundingClientRect();
      if (r.top < 0 || r.bottom > innerHeight || r.left < 0 || r.right > innerWidth) el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
    if (!el && performance.now() - cur.since > (cur.i === 0 ? 4000 : 6000)) {
      // 6초 안에 대상이 안 나타나면 그 단계 건너뜀 (두 번 이어지면 안내를 멈춤)
      gate.noteMissed(cur.id, cur.i + 1);
      console.info(t("coach_no_target"), cur.id, cur.i + 1, s.target);
      cur.missedRun = (cur.missedRun || 0) + 1;
      if (cur.missedRun >= 2) return end('skipped');
      if (cur.i + 1 >= cur.steps.length) return end(cur.i > 0 && cur.missedRun < 2 ? 'done' : 'skipped'); // 마지막 설명만 못 찾음 = 본 것으로
      cur.i++;
      showStep();
      return;
    }
    place(el);
  }
  // 빛나는 버튼을 누르면 (원래 동작이 먼저 일어난 뒤) 다음 단계
  function onDocClick(e) {
    if (!cur || pausedNow()) return;
    const s = cur.steps[cur.i];
    if (s.t !== W || !cur.el) return;
    // 화면이 다시 그려져 cur.el이 바뀌었을 수 있음 → 같은 이름표(또는 FALLBACK) 안을 눌렀으면 됨
    const t = e.target && e.target.closest ? e.target : null;
    const hit = cur.el.contains(e.target) || (t && (t.closest(`[data-coach="${s.target}"]`) || (FALLBACK[s.target] && t.closest(FALLBACK[s.target]))));
    if (e.type === 'pointerdown') {
      downAt = hit ? cur.id + ':' + cur.i : null; // 누르는 사이에 화면이 다시 그려지면 click이 대상 밖에서 날 수 있음 → 뗄 때 판단
      return;
    }
    if (hit || (e.type === 'pointerup' && downAt === cur.id + ':' + cur.i)) {
      downAt = null;
      const id = cur.id, i = cur.i;
      setTimeout(() => cur && cur.id === id && cur.i === i && advance(), 0);
    }
  }
  let downAt = null;
  /** 진짜 마우스 클릭처럼 (pointerdown → click) — 화면 코드가 마우스와 키보드를 다르게 다루는 곳이 있어서 */
  function press(el) {
    try {
      el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }));
    } catch {}
    el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1, view: window }));
  }
  function onKey(e) {
    if (!cur) return;
    if (document.querySelector('.gm-confirm')) return; // 확인 창이 키를 받음
    if (pausedNow()) return;
    const k = e.code || e.key;
    const s = cur.steps[cur.i];
    const inBubble = bubble.contains(document.activeElement);
    if (k === 'Escape' || k === 'Backspace') {
      e.preventDefault();
      e.stopImmediatePropagation();
      return end('skipped');
    }
    if (k === 'Enter' || k === 'NumpadEnter' || k === 'Space') {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (inBubble && document.activeElement.tagName === 'BUTTON' && !document.activeElement.hidden) return document.activeElement.click();
      if (s.t === W) {
        if (cur.el) press(cur.el);
      } else advance();
      return;
    }
    if (k === 'Tab') {
      e.preventDefault();
      e.stopImmediatePropagation();
      const list = [...(s.t === W && cur.el ? [cur.el] : []), ...[...bubble.querySelectorAll('button')].filter((b) => !b.hidden)];
      const i = list.indexOf(document.activeElement);
      const n = list[(i + (e.shiftKey ? -1 : 1) + list.length) % list.length];
      if (n) n.focus({ preventScroll: true });
      return;
    }
    // 그 밖의 키(화살표·WASD·Q/E…)는 다른 곳으로 가지 않게 막음
    e.preventDefault();
    e.stopImmediatePropagation();
  }

  function run(id) {
    const steps = SCRIPTS[id];
    if (!steps) return Promise.resolve(null);
    if (cur) end('skipped');
    closeLockTip();
    if (opts.goMain) opts.goMain(id);
    const meta = gate.COACHES.find((c) => c.id === id);
    return new Promise((resolve) => {
      cur = { id, name: meta ? meta.name : id, steps, i: 0, el: null, since: 0, resolve, missedRun: 0 };
      root.hidden = false;
      root.classList.add('on');
      root.classList.toggle('cm-still', reduced());
      showStep();
      document.addEventListener('click', onDocClick, true);
      document.addEventListener('pointerdown', onDocClick, true);
      document.addEventListener('pointerup', onDocClick, true);
      window.addEventListener('keydown', onKey, true);
      raf = requestAnimationFrame(tick);
      if (opts.onStart) opts.onStart(id);
    });
  }
  return {
    run,
    /** 기다리는 안내 하나를 시작 (없으면 null) */
    queue() {
      const next = gate.pendingCoaches()[0];
      return next ? run(next.id) : null;
    },
    skip() {
      end('skipped');
    },
    off(v = true) {
      gate.setCoachOff(v);
      if (v) end('skipped');
    },
    get running() {
      return cur ? cur.id : null;
    },
    get step() {
      return cur ? { id: cur.id, i: cur.i, n: cur.steps.length, t: cur.steps[cur.i].t, target: cur.steps[cur.i].target, found: !!cur.el, paused: root.classList.contains('cm-paused') } : null;
    },
  };
}
