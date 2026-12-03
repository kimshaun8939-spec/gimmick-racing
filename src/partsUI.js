import { designIcon, designB } from './ui/icons.js';
import { t as translateText, formatNumber } from './i18n.js';
// 차고 🔧 조립 탭 (partsui·partdesign·partcard·swapanim·garage2) + 부품 강화 (upgradeD1, 2026-11-15)
//   강화: 부품 카드 별 ★(gate 'upgrade' 열렸을 때), 고른 부품 칸의 [◆ 강화] → 가운데 강화 창(확률·천장·비용·능력치 전/후)
//   → partUpgrade.roll()로 결과를 먼저 정해 저장 → upgradeFx 연출(2초, Enter/클릭 = 바로 결과) → 결과 창(한 번 더·닫기)
//   능력치는 내 강화 단계 기준(buildStats … {levels:'mine'}), 미리 보기 조립에도 숨은 levels(withLv)를 붙여 3D가 단계 모양을 그림
import { partThumb } from './partThumbs.js';
import { prepareGarageSwap } from './garageLift.js';
import * as parts from './parts.js';
import * as up from './partUpgrade.js';
import { buildStats, STAT_KEYS, METRIC_KEYS } from './carStats.js';
import { meta } from './meta.js';
import { confirmDialog, uiSound } from './settings.js';
import { gate } from './featureGate.js';
import { playUpgradeFx, upgradeSound } from './upgradeFx.js';
import { warmLevelShaders } from './carParts3d.js';
import { enterView, enterList, tabDirection } from './viewFx.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (n) => formatNumber(Math.floor(Number(n) || 0));
const bal = (k) => { try { return Number(meta.balance?.(k) ?? (k === 'pit' ? meta.get().coins : 0)) || 0; } catch { return 0; } };
const upOpen = () => { try { return gate.isOpen('upgrade'); } catch { return true; } };
const upLock = () => { try { return 'Lv.' + gate.levelOf('upgrade') + translateText("reinforced_open"); } catch { return translateText("enhanced_locked"); } };
/** 조립 객체에 내 강화 단계(숨은 levels)를 붙임 — {...build}로 펼치면 사라지므로 미리 보기에 넘길 때마다 */
export function withLv(b, override) {
  const out = { ...(b || {}) };
  const lv = { ...parts.myLevels(), ...(override || {}) };
  try { Object.defineProperty(out, 'levels', { value: lv, enumerable: false, writable: true, configurable: true }); } catch {}
  return out;
}
export function ensurePartsStyle() { if (document.querySelector('#partsStyle')) return; const l = document.createElement('link'); l.id = 'partsStyle'; l.rel = 'stylesheet'; l.href = new URL('./parts.css', import.meta.url).href; document.head.append(l); }
const STAR = (lv, max = 5) => designB ? `${designIcon('star', '', 13)} ${lv}/${max}` : '★'.repeat(lv) + '☆'.repeat(Math.max(0, max - lv));
const starsHtml = (lv, cls = '', coach = '') => `<span class="pu-stars lv${lv} ${cls}"${coach ? ` data-coach="${coach}"` : ''} aria-label="${translateText("enhanced_stage", { v3: lv })}">${STAR(lv)}</span>`;
const STAT_NAME = Object.fromEntries(STAT_KEYS);
const METRIC = Object.fromEntries(METRIC_KEYS.map(([k, n, u, good]) => [k, { n, u, good }]));
const num1 = (v, d = 1) => { const r = Math.round(v * 10 ** d) / 10 ** d; return (r > 0 ? '+' : r < 0 ? '−' : '±') + Math.abs(r).toFixed(d).replace(/\.0+$/, ''); };

/**
 * 강화로 바뀌는 숫자 줄: from/to = buildStats (순정 대비 diff)
 *   [{ key, name, a, b, unit, good: 'pro'|'con', text }] — 장점은 커지고(▲) 단점은 줄어듦(▼)
 */
function changeRows(from, to, limit = 6) {
  const rows = [];
  if (!from || !to) return rows;
  for (const [k, m] of Object.entries(METRIC)) {
    if (k === 'downforce') continue;
    const a = from.diff.metrics[k] ?? 0, b = to.diff.metrics[k] ?? 0;
    if (Math.abs(a) < 0.005 && Math.abs(b) < 0.005) continue;
    if (Math.abs(b - a) < 0.005) continue;
    const better = m.good ? a > 0 : a < 0; // Lv 지금 값이 좋은 쪽이면 장점
    const d = k === 'topKmh' || k === 'boatKmh' || k === 'offroadKeep' ? 0 : k.endsWith('Sec') || k === 'turboLag' ? 2 : 1;
    rows.push({ key: k, name: m.n, a, b, unit: m.u, good: better ? 'pro' : 'con', d, w: Math.abs(b - a) / (Math.abs(a) + 1e-3) });
  }
  for (const [k, n] of Object.entries(STAT_NAME)) {
    const a = from.diff.score100[k] ?? 0, b = to.diff.score100[k] ?? 0;
    if (Math.abs(a) < 0.3 && Math.abs(b) < 0.3) continue;
    if (Math.abs(b - a) < 0.15) continue;
    rows.push({ key: 's.' + k, name: n + ` ${translateText("score")}`, a, b, unit: translateText("point_2"), good: a >= 0 ? 'pro' : 'con', d: 1, score: true, w: 0.01 });
  }
  rows.sort((x, y) => (x.score ? 1 : 0) - (y.score ? 1 : 0) || (x.good === y.good ? 0 : x.good === 'pro' ? -1 : 1));
  return rows.slice(0, limit);
}
const rowHtml = (r) => `<li class="pu-up-row ${r.good}"><span>${esc(r.name)}</span><em>${num1(r.a, r.d)}</em><i>→</i><strong>${num1(r.b, r.d)}</strong><small>${esc(r.unit)}</small><b>${r.good === 'pro' ? translateText("advantages") : translateText("disadvantages_reduced")}</b></li>`;

export function createPartsUI(box, o) {
  ensurePartsStyle();
  let car, open = true, slot = 'engine', chosen = 'stock', token = 0, busy = false, statsFrom = null;
  const mapNames = { gp: translateText("grand_prix"), sea: translateText("beach"), neon: translateText("neon"), moon: translateText("month"), jungle: translateText("jungle"), volcano: translateText("volcano_2"), glacier: translateText("glacier"), foundry: translateText("the_tooth_factory"), cloud: translateText("cloud_island"), mirage: translateText("mirage") };
  const names = { speed: translateText("speed_2"), accel: translateText("acceleration"), handling: translateText("handling"), grip: translateText("grounding"), brake: translateText("braking"), offroad: translateText("grass"), boat: translateText("ship") };
  const preview = (b, ov) => o.preview?.(withLv(b, ov));
  // partslock 2026-11-15: 칸의 (순정 아닌) 부품이 모두 레벨 부족이면 칸 잠금 = 가장 먼저 열리는 레벨, 아니면 0
  let picked = false;
  const slotLockLv = (sid) => { if (!car) return 0; const ps = parts.listParts(sid, { carId: car.id }); if (!ps.length || ps.some((x) => !x.locked)) return 0; return Math.min(...ps.map((x) => x.level || 0)) || 0; };
  const slotLockMsg = (sid, lk) => { const n = parts.slotOf(sid)?.name || ''; return (/부품$/.test(n) ? n : n + ` ${translateText("part")}`) + translateText("silver_lv") + lk + translateText("open_to"); };
  /** 조립 탭을 열 때 처음 고르는 칸: 장착한 칸 → 가진 부품이 있는 칸 → 쓸 수 있는 부품(보유·선물·지금 레벨에 열린 것)이 있는 첫 칸 */
  function firstSlot() {
    const ids = parts.listSlots().map((s) => s.id), build = parts.getBuild(car.id);
    const has = (sid, f) => parts.listParts(sid, { carId: car.id }).some(f);
    return ids.find((sid) => build[sid] && build[sid] !== 'stock') || ids.find((sid) => has(sid, (x) => x.owned)) || ids.find((sid) => has(sid, (x) => !x.locked)) || ids[0] || 'engine';
  }

  function render() {
    if (!car || box.hidden || !box.closest('.h-view.on')) return;
    const build = parts.getBuild(car.id), all = parts.listParts(slot, { stock: true, carId: car.id });
    const p = all.find((p) => p.id === chosen) || all[0];
    chosen = p.id;
    const pit = bal('pit'), short = !p.owned && p.canBuy ? Math.max(0, (p.price || 0) - pit) : 0;
    const showLv = upOpen();
    const pst = p.id !== 'stock' && p.owned && showLv ? up.state(p.id) : null;
    const lvOfSlot = (id) => (id && id !== 'stock' ? parts.partLevel(id) : 1);
    let upBtn = '';
    if (p.id !== 'stock' && p.owned) {
      if (!showLv) upBtn = `<button data-nav type="button" class="gm-btn pu-upbtn locked" disabled>${designIcon('lock','🔒',14)} ${esc(upLock())}</button>`;
      else if (pst.isMax) upBtn = `<button data-nav type="button" class="gm-btn pu-upbtn max" data-up="${p.id}" data-coach="parts.upgrade">MAX ★${pst.max}</button>`;
      else upBtn = `<button data-nav type="button" class="gm-btn pu-upbtn${pst.canAfford ? '' : ' poor'}" data-up="${p.id}" data-coach="parts.upgrade">${translateText("upgrade")} <small>◆${fmt(pst.cost)} · ${Math.round(pst.chance * 100)}%</small></button>`;
    }
    box.innerHTML = `<div class="pu-head"><b>${translateText("your_own_assembly")}</b><span>${designIcon('pit','⬡',15)} ${fmt(pit)}${showLv ? ` · <i class="pu-upbal">${designIcon('up','◆',15)} ${fmt(bal('up'))}</i>` : ''}</span></div>${!open ? `<p class="pu-lock">${translateText("locked_cars_can_only_be_previewed")}</p>` : ''}<div class="pu-slots">${parts.listSlots().map((s) => { const id = build[s.id], lv = lvOfSlot(id), lk = slotLockLv(s.id); if (lk) return `<button type="button" data-slot="${s.id}" class="pu-slotlock" aria-disabled="true" title="${esc(slotLockMsg(s.id, lk))}"><span>${s.icon} ${s.name}</span><small>🔒 Lv.${lk}</small></button>`; return `<button data-nav data-slot="${s.id}" class="${slot === s.id ? 'on' : ''}" aria-pressed="${slot === s.id}"><span>${s.icon} ${s.name}${parts.listParts(s.id, { carId: car.id }).some((x) => x.owned && !x.equipped) ? `<i class="pu-new" title="${translateText("parts_that_haven_t_been_inserted")}">●</i>` : ''}</span><small>${esc(parts.partOf(id)?.short || translateText("stock"))}${showLv && lv > 1 ? `<b class="pu-slotlv lv${lv}">★${lv}</b>` : ''}</small></button>`; }).join('')}</div><p class="pu-slotmsg" role="status" hidden></p><div class="pu-cards">${all.map((x) => { const lv = x.id !== 'stock' && x.owned && showLv ? parts.partLevel(x.id) : 0; const cs = lv ? up.state(x.id) : null; return `<button data-nav data-part="${x.id}" class="${chosen === x.id ? 'on' : ''}${lv === 5 ? ' lvmax' : ''}"><span class="pu-art"><img data-thumb="${x.id}" alt="${translateText("the_appearance_of_the_parts", { v4: esc(x.name) })}" hidden><span>${designIcon('settings','⚙',23)}</span>${lv ? starsHtml(lv, 'pu-cardstars', chosen === x.id ? 'parts.star' : '') : ''}</span><b>${esc(x.short || x.name)}</b><span class="pu-cardtrade">${esc((x.pros || [])[0] || translateText("original_performance"))}<em>${esc((x.cons || [])[0] || '')}</em></span><small>${x.equipped ? translateText("equipped") : x.owned ? translateText("owned") : x.locked ? '🔒 Lv.' + x.level : '⬡ ' + x.price}${cs && !cs.isMax ? `<i class="pu-cardup${cs.canAfford ? ' can' : ''}">◆${fmt(cs.cost)}</i>` : cs?.isMax ? '<i class="pu-cardup max">MAX</i>' : ''}</small></button>`; }).join('')}</div><article class="pu-detail"><b>${esc(p.name)}${pst ? ' ' + starsHtml(pst.lv, 'pu-detstars') : ''}</b><p>${esc(p.desc)}</p><div class="pu-trades">${(p.pros || []).map((t) => '<span class="plus">+ ' + esc(t) + '</span>').join('')}${(p.cons || []).map((t) => '<span class="minus">− ' + esc(t) + '</span>').join('')}</div>${pst && pst.lv > 1 ? '<small class="pu-lvfx" aria-live="polite"></small>' : ''}${p.shines && (p.shines.text?.length || p.shines.maps?.length) ? `<small>${translateText("a_place_that_shines")} ` + esc([...(p.shines.text || []), ...(p.shines.maps || []).map((id) => mapNames[id] || id)].join(' · ')) + '</small>' : ''}${!p.owned ? '<small>' + esc(p.lockReason || '⬡ ' + p.price + ` ${translateText("used_in_all_cars_after_purchase")}`) + (p.altText ? `<br>${translateText("another_way")} ` + esc(p.altText) : '') + '</small>' : ''}<div class="pu-acts"><button data-nav class="gm-btn primary" data-fit ${!open || p.equipped || (!p.owned && !p.canBuy) ? 'disabled' : ''}>${p.equipped ? translateText("during_installation") : p.owned ? translateText("inserting_this_part") : short ? '⬡ ' + fmt(short) + ` ${translateText("lack_of_price_2")} ` + p.price : '⬡ ' + p.price + ` ${translateText("purchase_and_insert")}`}</button>${upBtn}</div></article><div class="pu-stats" aria-label="${translateText("estimated_performance_compared_to_pure")}"></div><div class="pu-tools"><button data-nav class="gm-btn" data-reset ${!open ? 'disabled' : ''}>${translateText("purely")}</button>${parts.listPresets(car.id).map((p, i) => `<button data-nav class="gm-btn" data-preset="${i}" ${!open ? 'disabled' : ''}>${p ? esc(p.name) : `${translateText("storage")} ` + (i + 1)}</button>${p ? '<button data-nav class="pu-preset-save" data-save-preset="' + i + `${translateText("aria_label_preset")} ` + (i + 1) + ` ${translateText("overwrite")} ` + (!open ? 'disabled' : '') + '>↥</button>' : ''}`).join('')}</div><p class="pu-feedback" role="status"></p>`;
    // menuP3b: 설명·강화와 비교·프리셋을 펼친 작업대에 함께 배치.
    // 코치 마크 이름표: 고른 부품에 강화 버튼이 없으면(순정을 고름) 첫 별 딱지가 대신 (별을 누르면 그 부품 강화 창)
    if (showLv) {
      const firstStars = box.querySelector('.pu-cardstars');
      if (firstStars && !box.querySelector('[data-coach="parts.star"]')) firstStars.dataset.coach = 'parts.star';
      const firstUp = box.querySelector('.pu-cardup');
      if (firstUp && !box.querySelector('[data-coach="parts.upgrade"]')) firstUp.dataset.coach = 'parts.upgrade';
    }
    const t = ++token;
    for (const img of box.querySelectorAll('[data-thumb]')) {
      partThumb(img.dataset.thumb, { carId: car.id, slot, size: 320, priority: true, isRelevant: () => t === token && img.isConnected && !!box.offsetParent }).then((url) => { if (!url || t !== token || !img.isConnected) return; img.src = url; img.hidden = false; img.nextElementSibling.hidden = true; }).catch(() => {});
    }
    buildStats(car.id, { ...build, [slot]: chosen }, { levels: 'mine' }).then((s) => {
      if (t !== token) return;
      box.querySelector('.pu-stats').innerHTML = `<small>${translateText("selected_assembly_expected_to_match")}` + (showLv && Object.keys(parts.myLevels()).length ? ` ${translateText("reflecting_my_reinforcement_steps")}` : '') + '</small>' + Object.entries(names).map(([k, n]) => `<div><span>${n}</span><i><em style="width:${s.built.score100[k]}%"></em><b style="left:${s.stock.score100[k]}%"></b></i><strong class="${s.diff.score100[k] >= 0 ? 'plus' : 'minus'}">${s.diff.score100[k] > 0 ? '+' : ''}${s.diff.score100[k].toFixed(1)}</strong></div>`).join('') + '<small>' + Object.entries(s.diff.pct).filter(([, v]) => Math.abs(v) > 0.05).slice(0, 4).map(([k, v]) => esc(names[k] || k) + ' ' + (v > 0 ? '+' : '') + v.toFixed(1) + '%').join(' · ') + '</small>';
      if (statsFrom) {
        const from = statsFrom; statsFrom = null;
        const bars = [...box.querySelectorAll('.pu-stats em')], targets = bars.map((e) => e.style.width);
        bars.forEach((e, i) => { e.style.transition = 'none'; e.style.width = from[Object.keys(names)[i]] + '%'; });
        requestAnimationFrame(() => { if (t !== token) return; bars.forEach((e, i) => { e.style.transition = ''; e.style.width = targets[i]; }); });
      }
    }).catch(() => {});
    // 단계 효과 한 줄: Lv1 숫자(지움선) → 지금 단계 숫자
    const fx = box.querySelector('.pu-lvfx');
    if (fx && pst) up.preview(car.id, p.id, { from: 1, to: pst.lv }).then((pv) => {
      if (t !== token || !fx.isConnected || !pv?.to) return;
      const all = changeRows(pv.from, pv.to, 6), rows = (all.some((r) => !r.score) ? all.filter((r) => !r.score) : all).slice(0, 3);
      fx.innerHTML = rows.length ? `<b class="lv${pst.lv}">★${pst.lv}</b> ` + rows.map((r) => `${esc(r.name)} <s>${num1(r.a, r.d)}</s> <em class="${r.good}">${num1(r.b, r.d)}</em>${esc(r.unit)}`).join(' · ') : '';
    }).catch(() => {});
  }

  async function animate(build, before = {}) {
    busy = true;
    const oldStats = await buildStats(car.id, before, { levels: 'mine' }).catch(() => null);
    if (oldStats) box.querySelectorAll('.pu-stats em').forEach((e, i) => (e.style.width = oldStats.built.score100[Object.keys(names)[i]] + '%'));
    const changed = parts.listSlots().map((s) => s.id).filter((id) => (before[id] || 'stock') !== (build[id] || 'stock'));
    let current = { ...before }, skipAll = false;
    preview(current);
    try {
      for (const id of changed) {
        const next = { ...current, [id]: build[id] || 'stock' };
        o.viewSlot?.(id);
        prepareGarageSwap({ car, before: current, after: next, slot: id, duration: changed.length > 1 ? 2800 / changed.length : 2400, preview: window.home?.preview, onSkip: () => { skipAll = true; } });
        await o.animate?.(withLv(next), id);
        current = next;
        if (skipAll) { preview(build); break; }
      }
    } finally {
      busy = false; chosen = parts.getBuild(car.id)[slot] || 'stock'; statsFrom = oldStats?.built.score100; render();
      const label = box.querySelector('.pu-feedback');
      if (label && changed.length) label.textContent = changed.length === 1 ? (parts.partOf(build[changed[0]])?.name || `${translateText("stock")} ` + parts.slotOf(changed[0]).name) + ` ${translateText("equipped_2")}` : translateText("parts_equipped_count", { n: changed.length });
    }
  }

  // ───────── 강화 창 ─────────
  let modal = null;
  function closeModal() {
    if (!modal) return;
    const m = modal; modal = null;
    window.removeEventListener('keydown', m.onKey, true);
    m.el.remove();
    uiSound('back');
    render();
    box.querySelector(`[data-up="${m.partId}"]`)?.focus({ preventScroll: true }) || box.querySelector(`[data-part="${m.partId}"]`)?.focus({ preventScroll: true });
  }
  function tableHtml() {
    const t = up.table();
    return `<table><thead><tr><th>${translateText("step")}</th><th>${translateText("cost")}</th><th>${translateText("basic")}</th><th>${translateText("every_failure")}</th><th>${translateText("ceiling")}</th><th>${translateText("average")}</th></tr></thead><tbody>${t.rows.map((r) => `<tr><td>★${r.from}→★${r.to}</td><td>◆${r.cost}</td><td>${Math.round(r.chance * 100)}%</td><td>${r.pity ? '+' + Math.round(r.pity * 100) + '%' : '—'}</td><td>${r.ceiling ? r.ceiling + translateText("100_after_failure") : '—'}</td><td>◆${Math.round(r.avgCost)}</td></tr>`).join('')}</tbody><tfoot><tr><td colspan="6">${translateText("1_5_on_average_at_most", { v1: Math.round(t.total.avgCost), v2: fmt(t.total.worstCost) })}</td></tr></tfoot></table>`;
  }
  function oddsHtml(st) {
    const base = Math.round(st.baseChance * 100), add = Math.round(st.pityAdd * 100), pct = Math.round(st.chance * 100);
    const cells = st.ceiling ? Array.from({ length: st.ceiling }, (_, i) => `<i class="${i < st.fails ? 'on' : ''}"></i>`).join('') : '';
    const ceilTxt = !st.ceiling ? translateText("the_first_reinforcement_is_always_successful") : pct >= 100 ? translateText("ceiling_100_success_this_time") : st.failsLeft > 0 ? translateText("if_more_fails_then_100", { v0: st.failsLeft }) : '';
    return `<div class="pu-up-pct"><strong>${pct}%</strong><small>${translateText("chance_of_success")}</small></div><div class="pu-up-oddtxt"><span>${translateText("default", { v1: base, v2: st.fails ? ` ${translateText("failed", { v0: st.fails, v1: add })}` : '' })}</span>${add ? `<span>${translateText("each_time_it_fails_the_next", { v0: add })}</span>` : ''}${cells ? `<div class="pu-up-ceil" aria-label="${translateText("to_the_ceiling", { v0: st.failsLeft })}">${cells}<em>100%</em></div>` : ''}<span class="pu-up-ceiltxt">${ceilTxt}</span><span class="pu-up-safe">${translateText("even_if_i_fail_the_stage")}</span></div>`;
  }
  function costHtml(st) {
    const after = st.balance - st.cost;
    return st.canAfford ? `<span>${translateText("cost")} <b>◆ ${fmt(st.cost)}</b></span><span>${translateText("holding", { v1: fmt(st.balance) })} <b>${fmt(after)}</b></span>` : `<span>${translateText("cost")} <b>◆ ${fmt(st.cost)}</b> ${translateText("hold_2", { v1: fmt(st.balance) })}</span><span class="pu-up-poor">${translateText("lack_of_completed_and_collected_from", { v2: fmt(st.missing) })}</span>`;
  }
  async function openUpgrade(partId) {
    if (modal || busy) return;
    const p = parts.partOf(partId); if (!p) return;
    const el = document.createElement('div');
    el.className = 'pu-up';
    el.innerHTML = `<div class="pu-up-box" role="dialog" aria-modal="true" aria-labelledby="puUpTitle"><header class="pu-up-head"><b id="puUpTitle">${translateText("reinforcement_of_parts")}</b><span class="pu-up-bal"></span></header><div class="pu-up-body"></div><footer class="pu-up-btns"></footer><details class="pu-up-table"><summary>${translateText("view_the_probability_table")}</summary>${tableHtml()}</details></div>`;
    document.body.append(el);
    const m = { el, partId, slot: p.slot, phase: 'ask', thumbs: {}, onKey: null };
    modal = m;
    const focusables = () => [...el.querySelectorAll('.pu-up-btns button:not([disabled]), .pu-up-table summary')];
    m.onKey = (e) => {
      if (m.phase === 'fx') return; // 연출 중엔 upgradeFx가 받음
      if (document.querySelector('.cm-root:not([hidden])')) return; // 코치 마크 안내 중엔 안내가 키를 받음 (Enter로 강화되지 않게)
      e.stopImmediatePropagation();
      const k = e.code || e.key;
      if (k === 'Escape' || e.key === 'Escape' || k === 'Backspace') { e.preventDefault(); closeModal(); }
      else if (k === 'Enter' || k === 'NumpadEnter' || e.key === 'Enter') {
        e.preventDefault();
        const a = document.activeElement;
        if (a && el.contains(a) && (a.tagName === 'BUTTON' || a.tagName === 'SUMMARY')) a.click();
        else el.querySelector('[data-up-go]:not([disabled])')?.click() || el.querySelector('[data-up-close]')?.click();
      } else if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Tab'].includes(k)) {
        e.preventDefault();
        const f = focusables(); if (!f.length) return;
        const i = f.indexOf(document.activeElement), back = k === 'ArrowLeft' || k === 'ArrowUp' || (k === 'Tab' && e.shiftKey);
        f[(i < 0 ? (back ? f.length - 1 : 0) : (i + (back ? -1 : 1) + f.length) % f.length)].focus(); uiSound('move');
      }
    };
    window.addEventListener('keydown', m.onKey, true);
    el.addEventListener('click', (e) => {
      if (m.phase === 'fx') return;
      if (e.target === el) { closeModal(); return; }
      const b = e.target.closest('button'); if (!b) return;
      if (b.hasAttribute('data-up-close')) closeModal();
      else if (b.hasAttribute('data-up-go')) go();
    });
    const pv = window.home?.preview;
    if (pv) warmLevelShaders(pv.renderer, pv.scene, pv.camera).catch(() => {});
    uiSound('select');
    await ask();

    async function thumbs(st) {
      const want = [st.lv, Math.min(st.max, st.lv + 1)];
      const urls = await Promise.all(want.map((lv) => partThumb(partId, { carId: car.id, slot: p.slot, size: 360, lv, priority: true }).catch(() => '')));
      return { from: urls[0], to: urls[1] };
    }
    async function ask() {
      m.phase = 'ask';
      const st = up.state(partId), nextLv = Math.min(st.max, st.lv + 1);
      el.querySelector('.pu-up-bal').textContent = `${translateText("retained_2")} ` + fmt(st.balance);
      el.classList.toggle('ismax', st.isMax);
      const body = el.querySelector('.pu-up-body');
      body.innerHTML = `<section class="pu-up-hero"><figure class="pu-up-art now lv${st.lv}"><img alt="${esc(p.name)} ★${st.lv}" hidden><span>${designIcon('settings','⚙',23)}</span><figcaption>★${st.lv}</figcaption></figure>${st.isMax ? '' : `<span class="pu-up-arrow" aria-hidden="true">➜</span><figure class="pu-up-art next lv${nextLv}"><img alt="${esc(p.name)} ★${nextLv}" hidden><span>${designIcon('settings','⚙',23)}</span><figcaption>★${nextLv}</figcaption></figure>`}<div class="pu-up-name"><b>${esc(p.name)}</b><span>${starsHtml(st.lv)}${st.isMax ? ` ${translateText("top_stage")}` : ` <i>→</i> ${starsHtml(nextLv, 'next')}`}</span></div></section><section class="pu-up-stats"><h4>${st.isMax ? translateText("ability_now_compared_to_pure") : translateText("what_changes_when_strengthened", { v0: st.lv, v1: nextLv })}</h4><ul><li class="pu-up-wait">${translateText("calculating")}</li></ul></section>${st.isMax ? `<section class="pu-up-odds max"><div class="pu-up-pct"><strong>★${st.max}</strong><small>${translateText("top_stage")}</small></div><div class="pu-up-oddtxt"><span>${translateText("this_part_cannot_be_further_enhanced")}</span><span class="pu-up-safe">${translateText("advantages_disadvantages", { v1: up.factors(st.lv).pro, v2: up.factors(st.lv).con })}</span></div></section>` : `<section class="pu-up-odds" data-coach="upgrade.chance">${oddsHtml(st)}</section><section class="pu-up-cost">${costHtml(st)}</section>`}`;
      const goLabel = st.isMax ? '' : st.canUpgrade ? `${translateText("enhancement")} <kbd>Enter</kbd>` : st.owned ? translateText("lack", { v0: fmt(st.missing) }) : esc(st.reason);
      el.querySelector('.pu-up-btns').innerHTML = `<button type="button" class="gm-btn" data-up-close>${translateText("close")} <kbd>Esc</kbd></button>${st.isMax ? '' : `<button type="button" class="gm-btn primary" data-up-go ${st.canUpgrade ? '' : 'disabled'}>${goLabel}</button>`}`;
      (el.querySelector('[data-up-go]:not([disabled])') || el.querySelector('[data-up-close]')).focus({ preventScroll: true });
      // 그림·능력치 (늦게 와도 됨)
      thumbs(st).then((u) => { if (modal !== m || m.phase !== 'ask') return; m.thumbs = u; const imgs = el.querySelectorAll('.pu-up-art img'); [u.from, u.to].forEach((src, i) => { const img = imgs[i]; if (img && src) { img.src = src; img.hidden = false; img.nextElementSibling.hidden = true; } }); });
      const pvs = await up.preview(car.id, partId, st.isMax ? { from: st.lv, to: st.lv } : {}).catch(() => null);
      if (modal !== m || m.phase !== 'ask') return;
      const list = el.querySelector('.pu-up-stats ul');
      let rows = st.isMax ? changeRows({ diff: { metrics: {}, score100: {} } }, pvs?.from, 6) : changeRows(pvs?.from, pvs?.to, 6);
      if (st.isMax) rows = rows.map((r) => ({ ...r, good: (r.score || METRIC[r.key]?.good ? r.b >= 0 : r.b <= 0) ? 'pro' : 'con' }));
      list.innerHTML = rows.length ? rows.map(st.isMax ? (r) => `<li class="pu-up-row ${r.good}"><span>${esc(r.name)}</span><strong>${num1(r.b, r.d)}</strong><small>${esc(r.unit)}</small></li>` : rowHtml).join('') : `<li class="pu-up-wait">${translateText("small_changes_that_appear_in_numbers")}</li>`;
    }
    async function go() {
      if (m.phase !== 'ask') return;
      const before = up.state(partId);
      if (!before.canUpgrade) return;
      if (!m.thumbs.from) m.thumbs = await thumbs(before).catch(() => ({}));
      const res = up.roll(partId); // 결과 먼저 정하고 저장 (되돌릴 수 없음)
      if (!res.ok) { el.querySelector('.pu-up-cost').innerHTML = `<span class="pu-up-poor">${esc(res.message)}</span>`; return; }
      m.phase = 'fx';
      el.classList.add('fx');
      const equipped = parts.getBuild(car.id)[p.slot] === partId;
      const stage = document.querySelector('.h-carstage');
      await playUpgradeFx({
        res, slot: p.slot, equipped, preview: window.home?.preview, stage, thumbs: m.thumbs,
        setLevel: (lv) => preview(parts.getBuild(car.id), { [partId]: lv }),
      });
      preview(parts.getBuild(car.id));
      if (modal !== m) return;
      el.classList.remove('fx');
      await result(res, before);
    }
    async function result(res, before) {
      m.phase = 'result';
      const st = up.state(partId), ok = res.success;
      el.querySelector('.pu-up-bal').textContent = `${translateText("retained_2")} ` + fmt(st.balance);
      const nextPct = Math.round(st.chance * 100), add = Math.round((st.chance - res.chance) * 100);
      const body = el.querySelector('.pu-up-body');
      body.innerHTML = `<section class="pu-up-result ${ok ? 'ok' : 'no'}"><figure class="pu-up-art big lv${st.lv}"><img alt="" hidden><span>${designIcon('settings','⚙',23)}</span></figure><div><b>${ok ? translateText("lv_enhancement_success", { v0: res.to }) : translateText("it_s_a_waste")}</b><span>${esc(p.name)} ${starsHtml(st.lv)}</span>${ok ? `<small>${translateText("advantages_disadvantages_2", { v0: up.factors(st.lv).pro, v1: up.factors(st.lv).con })}</small>` : `<small>${translateText("the_steps_are_the_same", { v0: st.isMax ? '' : nextPct >= 100 ? translateText("the_next_enhancement_is_100_successful") : `${translateText("next_probability")} <em>${nextPct}%</em>${add > 0 ? ` (+${add}%)` : ''}` })}</small>`}</div></section>${ok ? `<section class="pu-up-stats"><h4>${translateText("what_has_changed", { v0: res.from, v1: res.to })}</h4><ul><li class="pu-up-wait">${translateText("calculating")}</li></ul></section>` : `<section class="pu-up-odds">${oddsHtml(st)}</section>`}${st.isMax ? `<section class="pu-up-cost"><span>${translateText("the_best_stage_there_s_nothing")}</span></section>` : `<section class="pu-up-cost">${costHtml(st)}</section>`}`;
      const img = body.querySelector('.pu-up-art img');
      if (ok) body.querySelector('.pu-up-result > div').insertAdjacentHTML('beforeend', `<small>${st.isMax ? 'MAX' : translateText("next_enhanced", { v0: nextPct, v1: fmt(st.cost) })}</small>`);
      partThumb(partId, { carId: car.id, slot: p.slot, size: 360, lv: st.lv, priority: true }).then((u) => { if (u && img.isConnected) { img.src = u; img.hidden = false; img.nextElementSibling.hidden = true; } }).catch(() => {});
      el.querySelector('.pu-up-btns').innerHTML = `<button type="button" class="gm-btn" data-up-close>${translateText("close")} <kbd>Esc</kbd></button>${st.isMax ? '' : `<button type="button" class="gm-btn primary" data-up-again ${st.canUpgrade ? '' : 'disabled'}>${st.canUpgrade ? `${translateText("one_more_time", { v0: fmt(st.cost) })} <kbd>Enter</kbd>` : st.owned ? translateText("lack", { v0: fmt(st.missing) }) : esc(st.reason)}</button>`}`;
      el.querySelector('[data-up-again]')?.addEventListener('click', () => { m.thumbs = {}; ask(); });
      (el.querySelector('[data-up-again]:not([disabled])') || el.querySelector('[data-up-close]')).focus({ preventScroll: true });
      if (ok) {
        upgradeSound.ding();
        const pvs = await up.preview(car.id, partId, { from: res.from, to: res.to }).catch(() => null);
        if (modal !== m || m.phase !== 'result') return;
        const rows = changeRows(pvs?.from, pvs?.to, 5);
        const list = el.querySelector('.pu-up-stats ul');
        if (list) list.innerHTML = rows.length ? rows.map(rowHtml).join('') : `<li class="pu-up-wait">${translateText("small_changes_that_appear_in_numbers")}</li>`;
      }
    }
  }

  box.addEventListener('click', async (e) => {
    const b = e.target.closest('button');
    if (!b || busy || modal) return;
    if (b.dataset.up) { openUpgrade(b.dataset.up); return; }
    if (b.dataset.part && e.target.closest('.pu-cardstars, .pu-cardup') && upOpen()) { chosen = b.dataset.part; render(); preview({ ...parts.getBuild(car.id), [slot]: chosen }); openUpgrade(chosen); return; }
    if (b.dataset.slot && b.classList.contains('pu-slotlock')) { const lk = slotLockLv(b.dataset.slot), m = box.querySelector('.pu-slotmsg'); uiSound('back'); if (m && lk) { const sl = box.querySelector('.pu-slots'); m.textContent = '🔒 ' + slotLockMsg(b.dataset.slot, lk); m.hidden = false; if (sl) m.style.top = sl.offsetTop + sl.offsetHeight + 4 + 'px'; clearTimeout(m._t); m._t = setTimeout(() => { m.hidden = true; }, 2600); } return; }
    if (b.dataset.slot) {
      const slots = Array.from(box.querySelectorAll('[data-slot]'), button => button.dataset.slot);
      const previous = slot;
      slot = b.dataset.slot; picked = true; o.viewSlot?.(slot); chosen = parts.getBuild(car.id)[slot]; render();
      box.querySelector('[data-slot="' + slot + '"]')?.focus({ preventScroll: true });
      if (previous !== slot) {
        enterView(box.querySelector('.pu-cards'), tabDirection(slots, previous, slot), { distance: 12 });
        enterList(box.querySelectorAll('.pu-cards [data-part]'));
      }
    }
    else if (b.dataset.part) {
      chosen = b.dataset.part; render(); box.querySelector('[data-part="' + chosen + '"]')?.focus({ preventScroll: true });
      preview({ ...parts.getBuild(car.id), [slot]: chosen });
      const detail = box.querySelector('.pu-detail'), scroller = box.closest('.ct-body');
      if (detail && scroller) { const d = detail.getBoundingClientRect(), s = scroller.getBoundingClientRect(); if (d.bottom > s.bottom) scroller.scrollTop += d.bottom - s.bottom + 6; }
      enterView(detail, 'up', { distance: 9 });
    } else if (b.hasAttribute('data-fit') && open) {
      const p = parts.listParts(slot, { stock: true, carId: car.id }).find((p) => p.id === chosen);
      if (!p.owned) {
        const need = (p.price || 0) - bal('pit');
        if (need > 0) { box.querySelector('.pu-feedback').textContent = '⬡ ' + fmt(need) + ` ${translateText("i_need_more_feet_piece_take")}`; return; }
        if (!(await confirmDialog(p.name, '⬡ ' + p.price + ` ${translateText("should_i_buy_it_in_feet")}`, translateText("buying")))) return;
        const r = await parts.buyPart(p.id);
        if (!r.ok) { box.querySelector('.pu-feedback').textContent = r.message; return; }
        const hc = box.querySelector('.pu-head span'); if (hc) hc.textContent = '⬡ ' + fmt(bal('pit'));
      }
      const before = parts.getBuild(car.id), r = parts.setPart(car.id, slot, chosen);
      if (r.ok) { const fb = box.querySelector('[data-fit]'); if (fb) { fb.disabled = true; fb.textContent = translateText("replacement"); } await animate(r.build, before); }
      else box.querySelector('.pu-feedback').textContent = r.message;
    } else if (b.hasAttribute('data-reset') && open) { const before = parts.getBuild(car.id); parts.resetBuild(car.id); await animate(parts.getBuild(car.id), before); }
    else if (b.dataset.savePreset !== undefined && open) { const i = +b.dataset.savePreset; parts.savePreset(car.id, i, `${translateText("build")} ` + (i + 1)); render(); }
    else if (b.dataset.preset !== undefined && open) { const i = +b.dataset.preset, p = parts.listPresets(car.id)[i]; if (p) { const before = parts.getBuild(car.id); parts.usePreset(car.id, i); await animate(parts.getBuild(car.id), before); } else { parts.savePreset(car.id, i, `${translateText("build")} ` + (i + 1)); render(); } }
  });
  // 다른 곳에서 단계·지갑이 바뀌면 다시 그림 (상점 구매·보상)
  for (const ev of ['gimmick:wallet', 'gimmick:partLv']) window.addEventListener(ev, () => { if (car && !busy && !modal && box.isConnected && box.offsetParent) render(); });
  // thumbfast 2026-12-03: 차 상세를 열면 조립 탭을 누르기 전에 처음 보일 칸의 부품 그림을 미리 찍어 둠 (다른 칸까지 미리 찍으면 느린 컴퓨터에서 칸을 바꿀 때 오히려 늦어져서 첫 칸만)
  //   조립 탭이 보이면 render()가 같은 그림을 요청 → 이미 찍은 것은 바로 나옴. 차를 바꾸거나 차고를 떠나면 남은 미리 찍기는 건너뜀
  let preTimer = 0, preToken = 0;
  function prefetch() {
    clearTimeout(preTimer);
    const c = car, t = ++preToken;
    if (!c) return;
    const still = () => t === preToken && car === c && !document.hidden && !!box.closest('.h-view.on') && !!box.closest('.g2-detail');
    const want = (sid) => parts.listParts(sid, { stock: true, carId: c.id }).map((x) => x.id);
    preTimer = setTimeout(() => {
      if (!still()) return;
      const first = slot;
      for (const id of want(first)) partThumb(id, { carId: c.id, slot: first, size: 320, isRelevant: still }).catch(() => '');
    }, 350);
  }
  return {
    prefetch,
    show(c, unlocked) { if (!car || car.id !== c.id) picked = false; car = c; open = unlocked; if (!picked || slotLockLv(slot)) slot = firstSlot(); chosen = parts.getBuild(c.id)[slot]; render(); prefetch(); },
    activate() { meta.claimPartsBox?.(); render(); o.preview?.(parts.getBuild(car.id)); const pv = window.home?.preview; if (pv && upOpen()) setTimeout(async () => { if (!box.offsetParent || document.hidden) return; const release = pv.hold?.(); try { await warmLevelShaders(pv.renderer, pv.scene, pv.camera); } catch {} finally { release?.(); } }, 400); },
    openUpgrade,
    get upgradeOpen() { return !!modal; },
  };
}
