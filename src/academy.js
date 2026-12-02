import { designIcon, legacyIcon } from './ui/icons.js';
import { t as translateText } from './i18n.js';
// 드라이빙 아카데미 (2026-11-12): 레슨 하나씩 "설명(그림) → 시범 주행 → 따라 하기 → 성적표(동·은·금)" + 라이선스 시험 C → B → A → S
//   주소: ?map=..&car=..&academy=<레슨 id>  ·  시험 ?academy=exam&lic=C&task=0
//   (main.js가 이 파일의 startAcademy(game)을 부름. 아직 연결 전이면 academyStore.js가 주소를 보고 스스로 불러옴)
//   레슨 진행 코드 = academyLessons.js (연습 자리·시범 계획·판정), 목록·저장 = academyStore.js, 그림 = academyArt.js (Codex 담당)
//   시범 주행·코치 화면 = tutorialDemo.js (튜토리얼과 같이 씀). 화면 모양은 튜토리얼과 같은 #tutorial 틀 + academy.css
//   game.tutorial 자리를 같이 씀 → 기록 저장 안 함(main.js realPlay), 시범 중 카메라 고정, 카드에서 패드 = 메뉴 이동, 터치 버튼 숨김, 화산탄 없음
//   아무것도 잠그지 않음. 시험 진행은 sessionStorage 'gimmick.academy.exam' (다른 맵 과제로 넘어갈 때 페이지를 새로 열어서)
import { keybinds, actionsFor, codeLabel } from './keybinds.js';
import { pad, padKbd } from './gamepad.js';
import { settings, uiSound } from './settings.js';
import { raceUrl, homeUrl, setLast } from './gameData.js';
import { touch, touchWanted, touchSteeringCue } from './touch.js';
import { createCoachUI, createDemo, momentText, demoButtonsHtml } from './tutorialDemo.js';
import { coachSpeed } from './brakeNeed.js';
import { LESSON_TEXT, EXAM_TEXT } from './academyText.js';
import { shortCard, shortKeys } from './academyCards.js';
import { kbd as kbdTd } from './tutorialDemo.js';
import { RUN, pickSpots, fmt } from './academyLessons.js';
import { LESSONS, LICENSES, academy, lessonMeta, licenseMeta, scoreRows, medalFor, MEDALS, MEDAL_NAMES } from './academyStore.js';
import { academyArt, licenseBadge } from './academyArt.js';
import { profile } from './profile.js';
import { meta as pitMeta } from './meta.js';
import { rewardChipsHtml } from './metaUI.js'; // 재화 3종 칩 (upgradeD2)
import { paintOf } from './unlocks.js';

const EX_KEY = 'gimmick.academy.exam';
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const academyIcons = (html) => html.replace(/(?:🎓|🐢|🥉|🥈|🥇|▶️?|↺)/gu, (glyph) => legacyIcon(glyph, 'award', 15));
const TOUCH_LBL = { throttle: translateText("throttle"), brake: translateText("brake_2"), climb: translateText("climb"), dive: translateText("descend"), respawn: translateText("reset"), left: '◀', right: '▶' };
const onTouch = () => !pad.usingPad() && touchWanted();
const DRIVE_IDS = new Set(['throttle', 'brake', 'left', 'right']);
const K = (id) => (onTouch() && TOUCH_LBL[id] ? `<kbd>${id === 'left' || id === 'right' ? touchSteeringCue(id) : TOUCH_LBL[id]}</kbd>` : pad.usingPad() && pad.get(id) != null ? pad.html(id) : keybinds.html(id, DRIVE_IDS.has(id) ? 2 : 1));
const MEDAL_CLS = ['none', 'bronze', 'silver', 'gold'];
const ENV_KEYS = ['mode', 'bots', 'drs', 'tow'];

function readExam() {
  try {
    return JSON.parse(sessionStorage.getItem(EX_KEY) || 'null');
  } catch {
    return null;
  }
}
function writeExam(x) {
  try {
    if (x) sessionStorage.setItem(EX_KEY, JSON.stringify(x));
    else sessionStorage.removeItem(EX_KEY);
  } catch {}
}

export function startAcademy(game) {
  if (!game || !game.car) return null;
  if (game.tutorial && game.tutorial.el) return game.tutorial; // 두 번 부르지 않게 (튜토리얼과도 같이 안 켬)
  if (game.__academyOn) return game.tutorial; // main.js 연결과 academyStore.js 자동 시작이 둘 다 불러도 한 번만
  game.__academyOn = true;
  const stylesReady = [];
  for (const [id, f] of [['tut2css', './tutorial2.css'], ['acadcss', './academy.css']]) {
    let l = document.getElementById(id);
    if (l) {
      if (!l.sheet) stylesReady.push(new Promise((resolve) => l.addEventListener('load', resolve, { once: true })));
      continue;
    }
    l = document.createElement('link');
    l.id = id;
    l.rel = 'stylesheet';
    l.href = new URL(f, import.meta.url).href;
    stylesReady.push(new Promise((resolve) => l.addEventListener('load', resolve, { once: true })));
    document.head.appendChild(l);
  }
  const params = new URLSearchParams(location.search);
  const car = game.car, track = game.track, race = game.race;
  const carId = game.carId || params.get('car') || 'f1';
  const mapId = params.get('map') || game.mapName || 'gp';
  const line = track.racingLine || (game.lineFx && game.lineFx.line) || null;
  const N = line ? line.N : 1;
  const ds = track.length / N;
  const W = (i) => ((Math.round(i) % N) + N) % N;
  const M = (m) => Math.max(1, Math.round(m / ds));
  const fwd = (a, b) => W(b - a) * ds;
  const idxNow = () => (car.trackInfo ? car.trackInfo.index % N : 0);

  // ------------------------------------------------------------------ 차 옮기기 (tutorial.js와 같은 방식)
  const seen = [];
  function hookEvents() {
    const arr = car.events;
    if (arr.__tut) return;
    const push = arr.push;
    arr.push = function (...ev) {
      seen.push(...ev);
      return push.apply(this, ev);
    };
    arr.__tut = true;
  }
  hookEvents();
  function setSpeed(v) {
    car.speed = v;
    car.forwardSpeed = v;
    car.vel.copy(car.fwd).multiplyScalar(v);
    if (v > 0 && car.gearSpeeds) {
      const G = car.gearSpeeds();
      const g = G.findIndex((x) => x >= v * 1.15);
      car.gear = g < 0 ? G.length : Math.max(1, g + 1);
    }
  }
  function afterTeleport(t) {
    car.lastSafeT = t;
    race.lastT = t;
    race.nextCp = 0;
    race.wrongWay = 0;
    car.events.length = 0;
    seen.length = 0;
    try {
      game.renderOnce && game.renderOnce();
    } catch {}
  }
  function placeRolling(i, factor = 0.85, minSpeed = 0) {
    i = W(i);
    const t = i / N;
    car.placeAt(t, line ? line.offset[i] || 0 : 0);
    if (car.mode !== 'normal' && car.setMode) car.setMode('normal', true);
    let v = 0;
    try {
      v = line ? factor * car.lineSpeed(i) : 0;
    } catch {}
    setSpeed(Math.max(v, minSpeed));
    afterTeleport(t);
  }

  const ctx = { game, car, track, race, line, N, ds, W, M, fwd, placeRolling, kbd: kbdTd, K, cname: (c) => (c && c.num ? `T${c.num}` : translateText("corner")) };
  try {
    ctx.spots = pickSpots(ctx);
  } catch (e) {
    console.warn(translateText("the_academy_practice_failed_to_find"), e);
    ctx.spots = {};
  }

  // ------------------------------------------------------------------ 무엇을 하나 (레슨 / 시험)
  let exam = null;
  let lessonId = params.get('academy');
  if (lessonId === 'exam') {
    const lic = licenseMeta(params.get('lic')) || LICENSES[0];
    exam = readExam();
    const ti = Math.max(0, Math.min(lic.tasks.length - 1, Number(params.get('task')) || 0));
    if (!exam || exam.lic !== lic.id) exam = { lic: lic.id, i: ti, tries: 0, results: [] };
    if (exam.i !== ti) (exam.i = ti), (exam.tries = 0);
    writeExam(exam);
    lessonId = lic.tasks[exam.i];
  }
  if (!RUN[lessonId]) lessonId = LESSONS[0].id;
  const lic = () => exam && licenseMeta(exam.lic);

  // ------------------------------------------------------------------ 화면
  const root = document.createElement('div');
  // 외부 CSS가 늦게 와도 꾸밈 없는 코치 글자가 먼저 나타나지 않게.
  root.style.visibility = 'hidden';
  Promise.all(stylesReady).then(() => root.style.removeProperty('visibility'));
  root.id = 'tutorial';
  root.className = 'acad';
  root.innerHTML = `
    <div class="tut-card-wrap"><div class="tut-card ac-card">
      <div class="tut-top"><span class="tut-chip"></span><div class="ac-crumb"></div><button class="tut-x" data-t="home" title="${translateText("to_the_academy")}">✕</button></div>
      <div class="tut-hero"><div class="tut-ic"></div><h2></h2></div>
      <div class="tut-body"></div>
      <div class="tut-btns"></div>
    </div></div>
    <div class="tut-panel ac-panel">
      <div class="tut-ph"><span class="tut-chip"></span><span class="tut-pt"></span></div>
      <div class="tut-pb"></div>
      <div class="tut-goals"></div>
      <div class="tut-hint"></div>
      <div class="tut-pbtns"><button class="gm-btn small" data-t="retry">${translateText("retry")} <span class="k"></span></button><button class="gm-btn small" data-t="demo">${translateText("demo")}</button><button class="gm-btn small" data-t="slow">${translateText("slow_motion")}</button><button class="gm-btn small" data-t="card">${translateText("briefing")}</button><button class="gm-btn small" data-t="home">${translateText("exit")}</button></div>
    </div>
    <div class="tut-burst"><div class="ok">✓</div><div class="tx"></div><div class="sub"></div></div>`;
  document.body.appendChild(root);
  const $ = (s) => root.querySelector(s);
  const cardWrap = $('.tut-card-wrap'), panel = $('.tut-panel'), burst = $('.tut-burst');
  const coach = createCoachUI(root);

  // ------------------------------------------------------------------ 상태
  let phase = 'card', ended = false;
  let L = null, meta = null, spot = null, P = null, judge = null, demo = null, st = null, target = null;
  let slow = false, ts = 1, waitT = 0, tries = 0, lastRes = null, stopReason = null;

  function pause(on) {
    game.paused = on;
    if (!on && game.input) game.input.clear && game.input.clear();
  }
  function setTS(x) {
    ts = x;
    game.timeScale = x;
  }
  function stopAuto() {
    if (demo) demo.stop();
    demo = null;
    if (game.controlsOverride) game.controlsOverride = null;
    setTS(1);
  }
  function cleanupLesson() {
    try {
      L && L.cleanup && L.cleanup(ctx);
    } catch {}
  }
  const isCorner = () => P && P.dB != null && P.dX != null;
  const label = () => (L && L.label ? L.label(ctx, spot) : spot && spot.num ? ctx.cname(spot) : '');

  /** 레슨 준비 (같은 페이지 안에서 다음 레슨으로 갈 때도) */
  function setup(id) {
    cleanupLesson();
    lessonId = id;
    L = RUN[id];
    meta = lessonMeta(id);
    tries = 0;
    slow = false;
    lastRes = null;
    spot = null;
    P = null;
    try {
      spot = L.spot(ctx);
      target = L.target ? L.target(ctx) : null;
      P = spot ? L.plan(ctx, spot) : null;
      if (P && target != null) P.target = target;
    } catch (e) {
      console.warn(translateText("academy_preparation_failed"), id, e);
      P = null;
    }
  }

  // ------------------------------------------------------------------ 카드
  function frame(chip, icon, title) {
    phase = 'card';
    stopAuto();
    pause(true);
    try {
      game.renderOnce && game.renderOnce();
    } catch {}
    panel.classList.remove('on');
    coach.hide();
    burst.classList.remove('on');
    $('.tut-card .tut-chip').innerHTML = academyIcons(chip);
    $('.tut-card .tut-ic').innerHTML = legacyIcon(icon, 'academy', 28);
    $('.tut-card h2').textContent = title;
    $('.ac-crumb').innerHTML = crumb();
    $('.tut-card').classList.remove('tdr', 'ac-rep', 'ac-final', 'ac-short-frame', 'ac-sumcard');
  }
  function crumb() {
    if (exam) {
      const m = lic();
      return `<span class="ac-exam">${translateText("exam", { v0: licenseBadge(m.id, { size: 22 }), v1: esc(m.name) })}</span>` + m.tasks.map((t, j) => {
        const r = exam.results[j];
        const cls = j === exam.i ? 'cur' : r ? (r.medal >= m.need ? 'ok' : 'bad') : '';
        return `<i class="${cls}" title="${esc(lessonMeta(t).name)}">${r ? MEDALS[r.medal] || '✗' : j + 1}</i>`;
      }).join('');
    }
    const best = academy.medalOf(lessonId);
    return `<span class="ac-best">${translateText("my_best", { v0: best ? `${MEDALS[best]} ${MEDAL_NAMES[best]}` : translateText("no_record_yet_2") })}</span>`;
  }
  function chipText() {
    if (exam) {
      const m = lic();
      return translateText("task", { v0: esc(m.name), v1: exam.i + 1, v2: m.tasks.length });
    }
    const j = LESSONS.findIndex((x) => x.id === lessonId);
    return translateText("driving_academy_lesson", { v0: j + 1, v1: LESSONS.length });
  }
  function open(focusSel) {
    cardWrap.classList.remove('on');
    void cardWrap.offsetWidth;
    cardWrap.classList.add('on');
    const f = focusSel && $(focusSel);
    f && f.focus({ preventScroll: true });
    const body = $('.tut-card');
    if (body) body.scrollTop = 0;
  }
  const btn = (t, html, cls = '') => `<button class="gm-btn ${cls}" data-t="${t}">${academyIcons(html)}</button>`;
  const enterK = '<kbd>Enter</kbd>';

  function showIntro() {
    if (!P) return showBlocked();
    frame(chipText(), meta.icon, `${meta.name}${label() ? ` · ${label()}` : ''}`);
    const text = Object.hasOwn(LESSON_TEXT, lessonId) ? LESSON_TEXT[lessonId] : null;
    const examText = exam && Object.hasOwn(EXAM_TEXT, exam.lic) ? EXAM_TEXT[exam.lic] : null;
    $('.tut-card').classList.toggle('ac-short-frame', !!text);
    if (text) {
      const rule = examText ? '\n\n' + examText.title + '\n' + examText.more : '';
      const badge = exam ? MEDAL_NAMES[lic().need] + ` ${translateText("ideal_opportunity")} ` + Math.max(1, 2 - exam.tries) + translateText("attempts") : '';
      $('.tut-card .tut-body').innerHTML = shortCard({
        ...text, title: text.title + (label() ? ' · ' + label() : ''), badge,
        tip: examText ? examText.tip : text.tip, more: text.more + rule,
        keyHtml: (key) => shortKeys(key, K),
      });
    } else {
      const goals = (L.goals || []).map((g) => `<span>${esc(g)}</span>`).join('');
      const ex = exam ? `<div class="ac-examnote">${licenseBadge(exam.lic, { size: 26 })}<span>${translateText("criteria_for_acceptance_this_assignment")} <b>${MEDALS[lic().need]} ${MEDAL_NAMES[lic().need]}</b> ${translateText("ideal_opportunity")} <b>${translateText("number", { v3: Math.max(1, 2 - exam.tries) })}</b> ${translateText("remaining_record_on_the_good_side")}</span></div>` : '';
      $('.tut-card .tut-body').innerHTML = `
        ${ex}
        <div class="ac-intro"><div class="ac-art">${academyArt(meta.art)}</div><div class="ac-txt">${L.intro(ctx, spot, target)}</div></div>
        <div class="ac-goalrow"><b>${translateText("scorecard_criteria")}</b>${goals}<em>${translateText("all_75_50")}</em></div>`;
    }
    $('.tut-card .tut-body').insertAdjacentHTML('beforeend', medalRules());
    const demoOk = L.demo !== false;
    $('.tut-card .tut-btns').innerHTML =
      btn('home', exam ? translateText("leave_test") : translateText("academy_3")) + '<span class="sp"></span>' +
      (demoOk ? btn('go', translateText("just_run")) + btn('demo', translateText("watch_demo", { v0: enterK }), 'primary') : btn('go', `${L.standing ? translateText("ready_to_start") : translateText("start_3")} ${enterK}`, 'primary'));
    open('.tut-card .primary');
  }
  function showBlocked() {
    frame(chipText(), '🚧', meta ? meta.name : translateText("lesson_2"));
    const where = meta && meta.map !== mapId;
    $('.tut-card .tut-body').innerHTML = `<p>${where ? translateText("this_lesson_is_done_on_other") : translateText("i_couldn_t_find_a_place")}</p>`;
    $('.tut-card .tut-btns').innerHTML = btn('home', translateText("academy_3")) + '<span class="sp"></span>' + (where ? btn('goMap', translateText("with_that_map", { v0: enterK }), 'primary') : '');
    open('.tut-card .tut-btns button:last-child');
  }

  // ------------------------------------------------------------------ 시범 주행
  function startDemo() {
    if (!P) return;
    phase = 'demo';
    cardWrap.classList.remove('on');
    panel.classList.remove('on');
    burst.classList.remove('on');
    pause(false);
    readyRace();
    const place = () => (L.place ? L.place(ctx, P) : placeRolling(P.i0, L.factor || 0.95));
    try {
      demo = createDemo(game, P, coach, place);
      demo.start();
    } catch (e) {
      console.warn(translateText("trial_driving_error"), e);
      return startLive();
    }
    // 시범 조작 (2026-11-15): ⏸ 멈춤/▶ 계속(Space·P) · ↺ 처음부터(R) · 🐢 천천히/보통 + 직접 해 보기 · 설명
    coach.buttons(`${demoButtonsHtml(keybinds.main('respawn'))}<button class="gm-btn small" data-t="demoSkip">${translateText("try_it_2")}</button><button class="gm-btn small" data-t="card">${translateText("explanation_exit")}</button>`);
  }
  function demoDone(skipped) {
    const sum = !skipped && demo && demo.summaryHtml ? demo.summaryHtml() : '';
    stopAuto();
    coach.hide();
    if (skipped) return startLive();
    if (sum.includes('<li')) return showDemoSummary(sum);
    phase = 'between';
    waitT = 1.5;
    burst.querySelector('.ok').innerHTML = designIcon('play','🎬',28);
    burst.querySelector('.tx').textContent = translateText("demo_complete");
    burst.querySelector('.sub').textContent = translateText("try_it_yourself_this_time");
    burst.classList.remove('on');
    void burst.offsetWidth;
    burst.classList.add('on');
    chime(true);
  }

  /** 요점 카드: 시범이 끝나면 방금 자막들을 순서대로 모아서 → [다시 보기] / [따라 하기 ›] (2026-11-15) */
  function showDemoSummary(sum) {
    frame(chipText(), '🎬', translateText("demonstration_point", { v0: meta.name }));
    $('.tut-card').classList.add('ac-sumcard');
    $('.tut-card .tut-body').innerHTML = `<p class="td-sum-lead">${translateText("this_is_the_order_i_just")}</p>${sum}`;
    $('.tut-card .tut-btns').innerHTML = btn('card', translateText("briefing_2")) + '<span class="sp"></span>' + btn('demoAgain', translateText("replay")) + btn('go', translateText("follow", { v0: enterK }), 'primary');
    open('.tut-card .primary');
    chime(true);
  }
  /** 시범 속도 바꾸기 (천천히 ↔ 보통, 기억함) */
  function demoSpeedToggle() {
    if (!demo) return;
    demo.speed = demo.speed === 'slow' ? 'normal' : 'slow';
  }

  // ------------------------------------------------------------------ 따라 하기
  /** 결과 화면·출발 신호가 남아 있으면 바로 달릴 수 있게 */
  function readyRace() {
    if (race.phase === 'finished' || race.phase === 'countdown') {
      game.resetRace();
      race.phase = 'racing';
      race.lights = 0;
    }
  }
  function startLive() {
    if (!P) return showBlocked();
    stopAuto();
    phase = 'live';
    cardWrap.classList.remove('on');
    burst.classList.remove('on');
    seen.length = 0;
    stopReason = null;
    st = { age: 0, far: null, stuck: 0, off: 0, mo: null };
    pause(false);
    if (L.standing) {
      game.resetRace(); // 출발 신호부터 (한 바퀴 시험)
    } else {
      readyRace();
      try {
        if (L.place) L.place(ctx, P);
        else placeRolling(P.i0, L.factor || 0.95);
      } catch (e) {
        console.warn(translateText("failed_to_move_to_academy"), e);
      }
    }
    seen.length = 0;
    judge = L.judge(ctx, P);
    renderPanel();
    panel.classList.add('on');
    coach.buttons('');
    coach.show('follow');
    coach.badge(`${designIcon('car','🏎️',16)} ${exam ? translateText("test_2") : translateText("try_it")} · ${esc(meta.name)}${slow ? ` ${translateText("slow_motion_2")}` : ''}`);
    coach.caption('', '');
    coach.clearStrip();
    coach.slow(1);
    coach.cue(null);
  }
  function renderPanel() {
    const tl = document.getElementById('topLeft');
    const r = tl && tl.getBoundingClientRect();
    if (r && r.height && innerWidth > 720) panel.style.top = `${Math.round(Math.min(innerHeight * 0.45, r.bottom + 14))}px`;
    $('.tut-panel .tut-chip').textContent = exam ? translateText("test_3", { v0: lic().id, v1: exam.i + 1, v2: lic().tasks.length }) : translateText("academy");
    $('.tut-panel .tut-pt').innerHTML = `${legacyIcon(esc(meta.icon), 'academy', 16)} ${esc(meta.name)}`;
    $('.tut-panel .tut-pb').innerHTML = L.task ? L.task(ctx, P) : '';
    $('.tut-panel [data-t="retry"] .k').innerHTML = K('restart');
    $('.tut-panel [data-t="demo"]').style.display = L.demo !== false ? '' : 'none';
    const sb = $('.tut-panel [data-t="slow"]');
    sb.style.display = !exam && isCorner() ? '' : 'none';
    sb.textContent = slow ? translateText("slow_motion_on") : translateText("slow_motion");
    sb.classList.toggle('primary', slow);
    renderGoals();
    setHint(slow ? translateText("slow_motion_is_capped_at_silver") : '');
  }
  function renderGoals() {
    let prog = [];
    try {
      prog = judge && judge.prog ? judge.prog() : [];
    } catch {}
    $('.tut-panel .tut-goals').innerHTML = (L.goals || []).map((g, j) => `<div class="g ${prog[j] ? 'ok' : ''}"><i>${prog[j] ? '✓' : ''}</i><span>${esc(g)}</span></div>`).join('') + (L.standing ? lapInfo() : '');
  }
  function lapInfo() {
    const t = race.phase === 'racing' ? race.time - (race.lapStart || 0) : 0;
    const over = P.target != null && t > P.target;
    return `<div class="ac-lapclock ${over ? 'over' : ''}"><span>${translateText("current")}</span><b>${fmt(t)}</b><span>${translateText("goals")}</span><b>${fmt(P.target)}</b></div>`;
  }
  function setHint(t, bad) {
    const h = $('.tut-panel .tut-hint');
    h.innerHTML = t || '';
    h.classList.toggle('on', !!t);
    h.classList.toggle('bad', !!bad);
  }

  // ------------------------------------------------------------------ 성적표
  function showReport() {
    const rewardBefore = { xp: profile.get().xp, wallet: pitMeta.wallet() };
    let res;
    try {
      res = judge.result();
    } catch (e) {
      console.warn(translateText("academy_judgment_error"), e);
      res = { rows: [{ id: 'x', ok: 'bad', title: translateText("judgment"), text: translateText("there_was_a_problem_during_the") }], respawn: false };
    }
    stopAuto();
    cleanupLesson();
    tries++;
    let pts = scoreRows(res.rows, res.respawn);
    if (slow) pts = Math.min(pts, 0.99); // 🐢 천천히 = 은메달까지
    const medal = medalFor(pts);
    lastRes = { res, pts, medal };
    let saved = null, xpRes = null;
    if (exam) {
      const prev = exam.results[exam.i];
      if (!prev || pts > prev.pts) exam.results[exam.i] = { task: lessonId, pts, medal };
      exam.tries++;
      writeExam(exam);
    } else {
      saved = academy.saveLesson(lessonId, pts);
      if (saved.xp) {
        try {
          xpRes = profile.bonus(saved.xp);
        } catch {}
      }
    }
    const ok = res.rows.filter((r) => r.ok === 'ok').length;
    const head = stopReason === 'stuck' ? translateText("you_stopped") : stopReason === 'off' ? translateText("you_left_the_track") : res.respawn ? translateText("resetting_ended_the_practice") : medal === 3 ? translateText("perfect_gold") : medal === 2 ? translateText("silver_almost_there") : medal === 1 ? translateText("bronze_you_re_getting_the_hang") : translateText("okay_one_more_time");
    frame(translateText("scorecard", { v0: chipText() }), MEDALS[medal] || '🏁', head);
    $('.tut-card').classList.add('tdr', 'ac-rep');
    const worst = res.rows.find((r) => r.ok === 'bad') || res.rows.find((r) => r.ok === 'meh');
    const tip = stopReason === 'stuck' ? translateText("press_to_accelerate_into_the_next", { v0: K('throttle') }) : stopReason === 'off' ? translateText("release_the_acceleration_before_the_corner") : worst ? translateText("next_time_only_this", { v0: retryTip(worst) }) : translateText("just_like_this_feeling_even_in");
    let footer = '';
    if (exam) {
      const m = lic();
      const best = exam.results[exam.i];
      const okT = best.medal >= m.need;
      footer = `<div class="ac-examres ${okT ? 'ok' : 'bad'}">${okT ? translateText("pass_this_project_record", { v0: MEDALS[best.medal], v1: MEDAL_NAMES[best.medal] }) : translateText("to_pass_or_higher", { v0: MEDALS[m.need], v1: MEDAL_NAMES[m.need], v2: exam.tries < 2 ? ` ${translateText("attempts_left", { v0: 2 - exam.tries })}` : ` ${translateText("no_attempts_left")}` })}</div>`;
    } else if (saved) {
      footer = `<div class="ac-save">${saved.improved ? `${translateText("new_medal")} <b>${MEDALS[saved.best]} ${MEDAL_NAMES[saved.best]}</b>${saved.xp ? ` · <span class="xp">+${saved.xp} XP</span>` : ''}` : translateText("my_best", { v0: saved.best ? `${MEDALS[saved.best]} ${MEDAL_NAMES[saved.best]}` : '—' })}${slow ? ` ${translateText("i_ran_slowly")}` : ''}</div>`;
    }
    if (!exam) footer += rewardSummary(rewardBefore);
    $('.tut-card .tut-body').innerHTML = `
      <div class="ac-medal ${MEDAL_CLS[medal]}"><div class="disc"><span>${medal ? designIcon('award', MEDALS[medal], 34) : designIcon('flag', '🏁', 34)}</span></div><div class="lbl">${MEDAL_NAMES[medal]}<small>${translateText("point_3", { v3: Math.round(pts * 100), v4: ok, v5: res.rows.length })}</small>${medalRules(true)}</div></div>
      <div class="tdr-rows">${res.rows.map((r) => `<div class="tdr-row ${r.ok}"><span class="ic">${r.ok === 'ok' ? '✓' : r.ok === 'meh' ? '△' : '✗'}</span><b>${esc(r.title)}</b><span>${r.text}</span></div>`).join('')}</div>
      <div class="tdr-tip">${designIcon('bulb','💡',16)} ${tip}</div>
      ${footer}`;
    $('.tut-card .tut-btns').innerHTML = reportButtons(medal);
    chime(medal >= 2);
    quietRewards();
    open('.tut-card .tut-btns .primary');
  }
  function medalRules(compact = false) {
    if (compact) return `<span class="ac-medal-limits">${academyIcons(translateText("50_75_100_points"))}</span>`;
    return `<p class="ac-score-rule">${translateText("50_points_75_points_100_points")}<small>${translateText("perfect_score_for_one_item_it")}<br>${translateText("no_medals_when_returning_leaving_the")}` + (slow ? ` ${translateText("until_the_silver_medal")}` : '') + '</small></p>';
  }
  function retryTip(r) {
    const hints = {
      'brake:hard': translateText("when_the_red_line_starts_press"),
      'kerb:kin': translateText("continue_to_go_around_the_corner"),
      'kerb:apex': translateText("it_runs_along_the_green_line"),
      'drs:pass': translateText("continue_to_press_acceleration_in_the"),
      'slip:pass': translateText("keep_the_acceleration_right_behind_the"),
      'fly:zone': translateText("after_passing_the_last_ring_place"),
      'fly:land': translateText("behind_the_last_ring_place_the"),
      'boat:time': translateText("keep_pressing_the_acceleration_and_bend"),
    };
    return hints[lessonId + ':' + r.id] || r.text;
  }
  function rewardSummary(before) {
    // 재화 3종 (upgradeD2): 이 화면 전후 지갑 차이 = 레슨·라이선스·업적·목표에서 받은 조각
    const w = pitMeta.wallet(), b = before.wallet || {}, got = {};
    for (const k of ['pit', 'up', 'custom']) got[k] = Math.max(0, (w[k] || 0) - (b[k] || 0));
    const xp = Math.max(0,profile.get().xp-before.xp), chips = rewardChipsHtml(got, { size: 15 });
    return xp || chips ? `<div class="ac-save">${translateText("total_of_this_reward")} <b>+`+xp+' XP</b>'+(chips?' · <span style="display:inline-flex;gap:8px;align-items:center;flex-wrap:wrap;vertical-align:middle">'+chips+'</span>':'')+`<small style="display:block;margin-top:4px">${translateText("lessons_achievements_and_target_rewards_are")}</small></div>` : '';
  }
  function quietRewards() {
    document.getElementById('xpPill')?.remove();
    window.dispatchEvent(new CustomEvent('gimmick:resultsOpen'));
  }
  function reportButtons(medal) {
    if (exam) {
      const m = lic();
      const best = exam.results[exam.i];
      const passed = best && best.medal >= m.need;
      const last = exam.i >= m.tasks.length - 1;
      if (passed) return btn('quitExam', translateText("leave_test_2")) + '<span class="sp"></span>' + (exam.tries < 2 && medal < 3 ? btn('again', translateText("retry_keep_best")) : '') + btn('nextTask', `${last ? translateText("view_the_results") : translateText("next_task")} › ${enterK}`, 'primary');
      if (exam.tries < 2) return btn('quitExam', translateText("leave_test_2")) + '<span class="sp"></span>' + (L.demo !== false ? btn('demo', translateText("watch_demo_2")) : '') + btn('again', translateText("second_chance", { v0: enterK }), 'primary');
      return btn('quitExam', translateText("leave_test_2")) + '<span class="sp"></span>' + btn('nextTask', `${last ? translateText("view_the_results") : translateText("next_task")} › ${enterK}`, 'primary');
    }
    const nx = nextLesson();
    const good = medal >= 2;
    return (
      btn('home', translateText("academy_4")) + '<span class="sp"></span>' +
      (L.demo !== false ? btn('demo', translateText("demonstration_again")) : '') +
      (isCorner() ? btn('slowTog', slow ? translateText("at_real_speed") : translateText("slow_motion")) : '') +
      btn('again', translateText("again", { v0: good ? '' : ` ${enterK}` }), good ? '' : 'primary') +
      (nx ? btn('nextLesson', translateText("next_lesson", { v0: good ? ` ${enterK}` : '' }), good ? 'primary' : '') : '')
    );
  }
  function nextLesson() {
    const j = LESSONS.findIndex((x) => x.id === lessonId);
    return j >= 0 && j < LESSONS.length - 1 ? LESSONS[j + 1] : null;
  }

  // ------------------------------------------------------------------ 시험 결과
  async function showExamFinal() {
    const rewardBefore = { xp: profile.get().xp, wallet: pitMeta.wallet() };
    const m = lic();
    const res = m.tasks.map((t, j) => exam.results[j] || { task: t, pts: 0, medal: 0 });
    const pass = res.every((r) => r.medal >= m.need);
    let grant = null, xpRes = null;
    if (pass) {
      grant = academy.grantLicense(m.id, carId);
      if (grant) {
        try {
          xpRes = profile.bonus(grant.xp);
        } catch {}
      }
      // 온라인 순위표 배지 (계정이 없거나 서버 준비 전이면 조용히 넘어감)
      import('./online.js')
        .then((o) => (o.online && o.online.setLicense ? o.online.setLicense(academy.top() || m.id) : null))
        .catch(() => {});
    }
    writeExam(null);
    frame(translateText("test_results", { v0: esc(m.name) }), pass ? '🎉' : '📋', pass ? translateText("passed", { v0: m.name }) : translateText("unfortunately_it_was_rejected"));
    $('.tut-card').classList.add('ac-final');
    const rows = res
      .map((r, j) => {
        const lm = lessonMeta(m.tasks[j]);
        return `<div class="tdr-row ${r.medal >= m.need ? 'ok' : 'bad'}"><span class="ic">${r.medal >= m.need ? '✓' : '✗'}</span><b>${lm.icon} ${esc(lm.name)}</b><span>${translateText("point_4", { v4: r.medal ? `${MEDALS[r.medal]} ${MEDAL_NAMES[r.medal]}` : translateText("no_medals"), v5: Math.round(r.pts * 100) })}</span></div>`;
      })
      .join('');
    const paint = paintOf(m.paint);
    const nextLic = LICENSES[LICENSES.findIndex((x) => x.id === m.id) + 1];
    $('.tut-card .tut-body').innerHTML = pass
      ? `<div class="ac-licwin"><div class="ac-licbig">${licenseBadge(m.id, { size: 132 })}<i class="shine"></i></div>
          <div class="ac-lictx"><b>${esc(m.name)} · ${esc(m.sub)}</b><span>${esc(m.desc)}</span>
          <ul class="ac-rew">${grant ? `<li>${translateText("badge_home_result_screen_show_on")}</li><li>${translateText("new_car_color")} <b style="color:${paint.body || '#fff'}">${esc(paint.name)}</b> ${translateText("choose_tea_color")}</li><li class="xp">+${grant.xp} XP</li>` : `<li>${translateText("it_s_a_license_you_already")}</li>`}</ul></div></div>
         <div class="tdr-rows">${rows}</div>`
      : `<p>${translateText("in_all_assignments")} <b>${MEDALS[m.need]} ${MEDAL_NAMES[m.need]}</b> ${translateText("if_it_s_more_than_that")}</p><div class="tdr-rows">${rows}</div>`;
    if (pass) $('.tut-card .tut-body').insertAdjacentHTML('beforeend', rewardSummary(rewardBefore));
    $('.tut-card .tut-btns').innerHTML =
      btn('home', translateText("to_the_academy_2")) + '<span class="sp"></span>' +
      (pass ? (nextLic ? btn('nextExam', translateText("test_4", { v0: esc(nextLic.name) })) : '') + (grant ? btn('paint', translateText("go_to_change_color")) : '') : btn('examAgain', translateText("test_again", { v0: enterK }), 'primary'));
    if (pass) $('.tut-card .tut-btns .gm-btn:last-child').classList.add('primary');
    chime(pass);
    quietRewards();
    open('.tut-card .tut-btns .primary');
  }

  // ------------------------------------------------------------------ 이동
  const urlFor = (id, extra = {}) => {
    const lm = lessonMeta(id);
    return raceUrl(lm.map, carId, { academy: id, ...(lm.extra || {}), ...extra });
  };
  const examUrl = (lv, i) => {
    const t = licenseMeta(lv).tasks[i];
    const lm = lessonMeta(t);
    return raceUrl(lm.map, carId, { academy: 'exam', lic: lv, task: i, ...(lm.extra || {}) });
  };
  /** 지금 페이지에서 바로 할 수 있나 (같은 맵, 같은 봇·DRS 설정) */
  function sameEnv(id) {
    const lm = lessonMeta(id);
    if (!lm || lm.map !== mapId) return false;
    const ex = lm.extra || {};
    return ENV_KEYS.every((k) => String(ex[k] ?? '') === String(params.get(k) ?? ''));
  }
  function go(url) {
    stopAuto();
    setLast({ map: mapId, car: carId });
    location.href = url;
  }
  function goLesson(id) {
    if (sameEnv(id)) {
      setup(id);
      history.replaceState(null, '', urlFor(id));
      return showIntro();
    }
    go(urlFor(id));
  }
  function goTask(i) {
    exam.i = i;
    exam.tries = 0;
    writeExam(exam);
    const t = lic().tasks[i];
    if (sameEnv(t)) {
      setup(t);
      history.replaceState(null, '', examUrl(exam.lic, i));
      return showIntro();
    }
    go(examUrl(exam.lic, i));
  }
  function startExam(lv) {
    exam = { lic: lv, i: 0, tries: 0, results: [] };
    writeExam(exam);
    goTask(0);
  }

  // ------------------------------------------------------------------ 매 프레임
  function update(dt) {
    if (ended) return;
    hookEvents();
    if (game.menu && game.menu.isOpen) return;
    if (phase === 'demo') {
      if (race.phase === 'countdown') return startDemo(); // Esc 메뉴 '다시 시작'
      let r = null;
      try {
        r = demo ? demo.update(dt) : 'done';
      } catch (e) {
        console.warn(translateText("trial_driving_error"), e);
        r = 'done';
      }
      seen.length = 0;
      if (r === 'done') demoDone(false);
      return;
    }
    if (phase === 'between') {
      waitT -= dt;
      if (waitT <= 0) startLive();
      return;
    }
    if (phase !== 'live') return;
    if (!L.standing && race.phase === 'countdown') return startLive();
    st.age += dt;
    coach.keys(car.thr, car.brk, car.steerIn, dt);
    coach.pedals(car.thr, car.brk, car.speed, car.trackInfo && line ? coachSpeed(car, track, idxNow()) : null);
    if (st.age < 0.25 || !car.trackInfo) {
      seen.length = 0;
      return;
    }
    let r = null;
    if (!L.standing && race.phase === 'racing') {
      // 막힘: 6초 동안 앞으로 못 가면 · 도로 밖에 오래 있으면 → 성적표 (길을 벗어남)
      const d = fwd(P.i0, idxNow());
      const dd = d < track.length / 2 ? d : 0;
      if (st.far == null || dd > st.far + 5) (st.far = dd), (st.stuck = 0);
      else st.stuck += dt;
      if (car.offK > 0.85 && car.grounded && car.mode !== 'boat' && car.mode !== 'fly' && !car.flying) st.off += dt;
      else st.off = Math.max(0, st.off - dt * 2);
      if (st.stuck > 6 || st.off > 3) {
        stopReason = st.off > 3 ? 'off' : 'stuck';
        r = 'out';
      }
    }
    // 순간 글자 · 깜빡일 키
    if (P.momentAt && !L.standing) {
      const m = P.dist(idxNow());
      const mo = P.momentAt(m);
      if (mo && mo.id !== st.mo) {
        st.mo = mo.id;
        const txt = momentText(P, mo.id, true) || ['', ''];
        coach.caption(txt[0], txt[1], mo.id);
        coach.strip(mo.id, P.strip);
        const cue = L.cue ? L.cue(P, mo.id) : { straight: 'throttle', approach: null, brake: 'brake', turn: P.turnKey, apex: null, gas: 'throttle', out: 'throttle', run: 'throttle' }[mo.id];
        coach.cue(cue || null);
      }
      if (isCorner()) {
        const want = slow && m > P.dB - 120 && m < (P.c2 ? P.d2X : P.dX) + 20 ? 0.5 : 1;
        setTS(ts + (want - ts) * Math.min(1, dt * 5));
        coach.slow(ts);
      }
    } else if (L.standing) {
      coach.caption(race.phase === 'countdown' ? translateText("start_when_the_lights_go_out") : '', '', 'straight');
    }
    try {
      if (!r) r = judge.step(dt, seen);
    } catch (e) {
      console.warn(translateText("academy_judgment_error"), e);
    }
    seen.length = 0;
    if (r === 'out') {
      // 따라 하기 판정에 '길을 벗어남' 표시
      try {
        const res0 = judge.result;
        judge.result = () => {
          const x = res0();
          return { ...x, respawn: true };
        };
      } catch {}
      r = 'end';
    }
    renderGoals();
    if (r === 'end') showReport();
  }
  let last = performance.now();
  function loop(now) {
    if (ended) return;
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    update(dt);
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);

  // ------------------------------------------------------------------ 입력 (키보드 · 패드 · 터치)
  const cardLike = () => phase === 'card';
  function onKey(e) {
    if (ended || document.querySelector('.gm-confirm')) return;
    if (game.menu && game.menu.isOpen) return;
    const acts = actionsFor(e.code);
    if (cardLike()) {
      if (e.code === 'Escape') return; // 메뉴는 그대로
      if (e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Space') {
        e.preventDefault();
        e.stopImmediatePropagation();
        const a = document.activeElement;
        if (a && a.matches('.ac-short-summary')) return a.click();
        if (a && a.closest && a.closest('.tut-card button') && e.code !== 'Space') return a.click();
        const p = $('.tut-card .tut-btns .primary');
        p && p.click();
        return;
      }
      if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Tab'].includes(e.code)) {
        e.preventDefault();
        e.stopImmediatePropagation();
        const bs = [...root.querySelectorAll('.tut-card button, .tut-card .ac-short-summary')].filter((b) => b.offsetParent !== null);
        const i = bs.indexOf(document.activeElement);
        const back = e.code === 'ArrowLeft' || e.code === 'ArrowUp' || (e.code === 'Tab' && e.shiftKey);
        const j = i < 0 ? bs.length - 1 : (i + (back ? -1 : 1) + bs.length) % bs.length;
        bs[j] && bs[j].focus({ preventScroll: false });
        uiSound('move');
        return;
      }
      if (e.code === 'Backspace') {
        e.preventDefault();
        e.stopImmediatePropagation();
        return act('home');
      }
      if (acts.length) e.stopImmediatePropagation();
      return;
    }
    if (phase === 'demo' || phase === 'between') {
      // 시범: Space·P = 멈춤/계속, Enter = (멈춰 있으면) 계속, R(복귀 키) = 처음부터 (Enter는 이제 '계속'이라 처음부터로 안 씀)
      if (phase === 'demo' && demo && (e.code === 'Enter' || e.code === 'NumpadEnter') && !demo.paused) {
        e.preventDefault();
        e.stopImmediatePropagation();
        return;
      }
      if (acts.includes('respawn') || (acts.includes('restart') && !(e.code === 'Enter' || e.code === 'NumpadEnter'))) {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (e.repeat) return;
        return phase === 'demo' ? (uiSound('back'), startDemo()) : null;
      }
      if (phase === 'demo' && demo && (e.code === 'Space' || e.code === 'KeyP' || ((e.code === 'Enter' || e.code === 'NumpadEnter') && demo.paused))) {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (e.repeat) return;
        uiSound(demo.paused ? 'select' : 'move');
        return e.code === 'Enter' || e.code === 'NumpadEnter' ? demo.resume() : demo.toggle();
      }
      if (acts.length && !acts.includes('menu') && !acts.includes('sound')) e.stopImmediatePropagation();
      return;
    }
    if (acts.includes('restart')) {
      e.preventDefault();
      e.stopImmediatePropagation();
      return retry();
    }
    if (acts.includes('map')) {
      e.stopImmediatePropagation();
      setHint(translateText("you_can_t_change_the_map"));
    }
  }
  window.addEventListener('keydown', onKey, true);
  pad.setActionFilter((id) => {
    if (ended || cardLike()) return true;
    if (id === 'restart') return phase === 'demo' ? startDemo() : retry(), false;
    if (id === 'map') return setHint(translateText("you_can_t_change_the_map")), false;
    if (phase === 'demo' && demo && id === 'climb') return uiSound('select'), demo.toggle(), false; // 패드 A = 멈춤/계속
    if (phase === 'demo' && demo && id === 'respawn') return uiSound('back'), startDemo(), false; // 패드 Y = 처음부터
    if (phase === 'demo' && demo && id === 'booster') return uiSound('move'), demoSpeedToggle(), false; // 패드 X = 천천히/보통
    if (phase === 'demo' || phase === 'between') return id === 'menu';
    return true;
  });
  const offTouch = touch.onAction(() => {});

  function retry() {
    uiSound('back');
    stopAuto();
    cleanupLesson();
    startLive();
  }
  function act(t) {
    switch (t) {
      case 'demo':
        uiSound('select');
        return startDemo();
      case 'go':
      case 'again':
        uiSound('select');
        return startLive();
      case 'demoAgain':
        return uiSound('back'), startDemo();
      case 'demoSkip':
        return uiSound('select'), demoDone(true);
      case 'demoGo':
        return uiSound('select'), demo && demo.resume();
      case 'demoPause':
        return uiSound('move'), demo && demo.toggle();
      case 'demoSpeed':
        return uiSound('move'), demoSpeedToggle();
      case 'retry':
        return retry();
      case 'card':
        uiSound('back');
        stopAuto();
        cleanupLesson();
        return showIntro();
      case 'slow':
        slow = !slow;
        uiSound('move');
        return retry();
      case 'slowTog':
        slow = !slow;
        uiSound('move');
        return startLive();
      case 'nextLesson': {
        const nx = nextLesson();
        uiSound('select');
        return nx ? goLesson(nx.id) : go(homeUrl('academy'));
      }
      case 'nextTask': {
        uiSound('select');
        const m = lic();
        if (exam.i >= m.tasks.length - 1) return showExamFinal();
        return goTask(exam.i + 1);
      }
      case 'quitExam':
        writeExam(null);
        uiSound('back');
        return go(homeUrl('academy'));
      case 'examAgain':
        uiSound('select');
        return startExam(exam ? exam.lic : params.get('lic') || 'C');
      case 'nextExam': {
        uiSound('select');
        const j = LICENSES.findIndex((x) => x.id === ((exam && exam.lic) || params.get('lic') || 'C'));
        return startExam(LICENSES[Math.min(LICENSES.length - 1, j + 1)].id);
      }
      case 'paint':
        uiSound('select');
        return go(homeUrl('car'));
      case 'goMap':
        return go(exam ? examUrl(exam.lic, exam.i) : urlFor(lessonId));
      case 'home':
        uiSound('back');
        if (exam) writeExam(null);
        return go(homeUrl('academy'));
    }
  }
  root.addEventListener('click', (e) => {
    const b = e.target.closest('[data-t]');
    if (!b) return;
    b.blur();
    act(b.dataset.t);
  });

  // ------------------------------------------------------------------ 소리 (딩동 / 뚱)
  let actx = null;
  function chime(ok) {
    try {
      const v = settings.get('muted') ? 0 : settings.get('masterVol') * settings.get('fxVol');
      if (v <= 0.001) return;
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      actx = actx || new AC();
      if (actx.state === 'suspended') actx.resume();
      const t0 = actx.currentTime;
      const notes = ok ? [784, 988, 1319] : [330, 262];
      notes.forEach((f, j) => {
        const o = actx.createOscillator(), g = actx.createGain();
        o.type = ok ? 'triangle' : 'sine';
        o.frequency.value = f;
        const t = t0 + j * (ok ? 0.09 : 0.12);
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(0.09 * v, t + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0005, t + (ok ? 0.35 : 0.25));
        o.connect(g).connect(actx.destination);
        o.start(t);
        o.stop(t + 0.4);
      });
    } catch {}
  }
  keybinds.onChange(() => {
    if (phase === 'live') renderPanel();
    coach.labels();
  });

  function end() {
    ended = true;
    stopAuto();
    cleanupLesson();
    root.remove();
    pause(false);
    window.removeEventListener('keydown', onKey, true);
    pad.setActionFilter(null);
    if (typeof offTouch === 'function') offTouch();
    if (game.tutorial === api) game.tutorial = null;
  }

  // game.tutorial 자리 (main.js·gamepad.js·touch.js가 phase를 봄: 카드·성적표 = 'card')
  const api = {
    el: root,
    academy: true,
    get phase() {
      return phase === 'card' ? 'card' : phase === 'demo' ? 'demo' : phase === 'between' ? 'success' : 'live';
    },
    get stage() {
      return phase;
    },
    get lesson() {
      return lessonId;
    },
    get plan() {
      return P;
    },
    get judge() {
      return judge;
    },
    get demo() {
      return demo;
    },
    get exam() {
      return exam;
    },
    get last() {
      return lastRes;
    },
    spots: ctx.spots,
    ctx,
    coach,
    update,
    act,
    setup: (id) => (setup(id), showIntro()),
    startDemo,
    startLive,
    showReport,
    end,
  };
  game.tutorial = api;
  setup(lessonId);
  showIntro();
  return api;
}

void padKbd;
void codeLabel;
