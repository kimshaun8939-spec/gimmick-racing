import { designB, designIcon, legacyIcon } from './ui/icons.js';
import { t as translateText } from './i18n.js';
// 튜토리얼: 처음 하는 사람이 "운전하는 법 → 빠르게 달리는 법 → 변신 → 메뉴·레이스 방식"을 차례로 배움
//   주소 ?map=gp&tutorial=1 (main.js가 이 파일의 startTutorial(game)을 부름)
//   ?tutorial=boat 는 바닷가(sea) 맵에서 배 모드만 따로 연습 (그랑프리에는 물이 없어서)
//   ?tstep=<단계 id> 이면 그 단계부터 (바닷가 연습에서 돌아올 때)
//
// 단계마다
//   card  : 설명 카드 (게임은 멈춤, game.paused). Enter = 시작/다음
//   setup : 연습 자리로 차를 옮김 (game.car.placeAt + 굴러가는 속도)
//   goal  : 매 프레임 차 상태(game.car)·이벤트(car.events)를 보고 성공/실패 판정. 실패하면 잠깐 뒤 다시 그 자리로
// 코너 자리는 레이싱 라인·코너 분석(car.cornerInfo)에서 자동으로 고름 → 코스를 바꿔도 따라감
//
// 2026-11-12 (튜토리얼 2): 처음 하는 사람용으로 단계를 잘게 나눔 + '시범 주행'(자동 운전·슬로 모션·누르는 키, src/tutorialDemo.js)
//   + '따라 하기'(같은 코너를 직접 달리고 성적표: 바깥 진입·브레이크 시점·에이펙스·탈출 가속). 슬로 모션 = main.js game.timeScale
//   실패하면 이유 + 도움말을 보여 주고 그 자리로 자동으로 돌아감, 어려운 미션은 🐢 천천히(timeScale 0.5~0.6) 버튼
import * as THREE from 'three';
import { keybinds, actionsFor, codeLabel } from './keybinds.js';
import { pad, padKbd } from './gamepad.js';
import { settings, uiSound } from './settings.js';
import { raceUrl, homeUrl, setLast } from './gameData.js';
import { touch, touchWanted, touchSteeringCue } from './touch.js';
import { cornerPlan, createCoachUI, createDemo, createDrill, momentText, kbd as kbdTd, demoButtonsHtml } from './tutorialDemo.js';
import { needOf, smartProfile, coachSpeed } from './brakeNeed.js';
import { TUTORIAL_TEXT } from './academyText.js';
import { shortCard, shortKeys } from './academyCards.js';

const TUT_KEY = 'gimmick.tutorial';
const DOWN = new THREE.Vector3(0, -1, 0);
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
// 지금 정한 키 (<kbd>). 패드를 쓰는 중이면 패드 버튼
// 휴대폰(터치 버튼)이면 화면 버튼 이름으로
const TOUCH_LBL = { menu: translateText("menu_3"), camView: translateText("point_of_view_3"), throttle: translateText("throttle"), brake: translateText("brake_2"), climb: translateText("climb"), dive: translateText("descend"), respawn: translateText("reset"), left: '◀', right: '▶' };
const onTouch = () => !pad.usingPad() && touchWanted();
const TK = (id) => (onTouch() && TOUCH_LBL[id] ? `<kbd>${id === 'left' || id === 'right' ? touchSteeringCue(id) : TOUCH_LBL[id]}</kbd>` : null);
// 운전 키(가속·브레이크·좌우)는 W와 ↑처럼 기본·보조 키를 같이 보여 줌 (방향키로 하는 사람도 있어서)
const DRIVE_IDS = new Set(['throttle', 'brake', 'left', 'right']);
const K = (id) => TK(id) || (pad.usingPad() && pad.get(id) != null ? pad.html(id) : keybinds.html(id, DRIVE_IDS.has(id) ? 2 : 1));
const KK = (id) => TK(id) || (pad.usingPad() && pad.get(id) != null ? pad.html(id) : keybinds.html(id, 2));
/** 조향 안내는 현재 쓰는 입력 방식에 맞춰요. */
const STEER = () => (pad.usingPad() ? `<kbd class="pad">${translateText("l_stick")}</kbd>` : onTouch() ? `<kbd>${touchSteeringCue()}</kbd>` : [0, 1].flatMap((s) => [keybinds.keys('left')[s], keybinds.keys('right')[s]]).filter(Boolean).map((c) => `<kbd>${esc(codeLabel(c))}</kbd>`).join('') || `${K('left')}${K('right')}`);

export function startTutorial(game) {
  if (!game || !game.car) return;
  if (game.tutorial && game.tutorial.el) return game.tutorial; // 두 번 부르지 않게
  for (const [id, file] of [['tut2css', './tutorial2.css'], ['acadcss', './academy.css']]) {
    if (document.getElementById(id)) continue;
    const l = document.createElement('link');
    l.id = id;
    l.rel = 'stylesheet';
    l.href = new URL(file, import.meta.url).href;
    document.head.appendChild(l);
  }
  const params = new URLSearchParams(location.search);
  const boatOnly = params.get('tutorial') === 'boat';
  const quick = !boatOnly && params.get('quick') !== '0';
  const car = game.car, track = game.track, race = game.race;
  const line = track.racingLine || (game.lineFx && game.lineFx.line) || null;
  const N = line ? line.N : 1;
  const ds = track.length / N;
  const W = (i) => ((Math.round(i) % N) + N) % N;
  const M = (m) => Math.max(1, Math.round(m / ds)); // m → 라인 지점 수
  const fwd = (a, b) => W(b - a) * ds; // a에서 앞으로 b까지 (m)
  const inSpace = (i) => !!(track.dimension && track.dimension.inSpaceT && track.dimension.inSpaceT(i / N));
  const ci = (() => {
    try {
      return car.cornerInfo;
    } catch {
      return null;
    }
  })();
  const corners = ci ? ci.corners : [];

  // ------------------------------------------------------------------ 연습 자리 고르기 (자동)
  const nearRunway = (i) => {
    if (!track.runway) return false;
    const p = track.sampleAt(i / N).pos, r = track.runway.start.pos;
    return Math.hypot(p.x - r.x, p.z - r.z) < 150;
  };
  const groundCorner = (c) => !inSpace(c.apexI) && !inSpace(c.brakeI) && !nearRunway(c.apexI);
  // 제동: 땅 위에서 속도를 가장 많이 줄이는 코너 (직선 끝 큰 제동)
  const brakeC = corners.filter((c) => groundCorner(c) && c.drop > 8).sort((a, b) => b.drop - a.drop)[0] || corners[0] || null;
  // 에이펙스·탈출: 혼자 있는 중간 속도(90~170 km/h) 코너 (제동 코너와 다른 곳). 없으면 제동 코너
  const apexC = corners.find((c) => c !== brakeC && groundCorner(c) && c.drop > 1.5 && c.vMin > 25 && c.vMin < 47 && !c.linkedPrev) || brakeC;
  // 고가도로·다리 밑처럼 도로가 겹치는 곳은 차를 놓을 때 위아래가 헷갈릴 수 있어서 피함
  const clearAt = (i) => {
    const p = track.sampleAt(W(i) / N).pos;
    for (let j = 0; j < N; j += 3) {
      if (Math.abs(W(j - i)) < M(150) || Math.abs(W(i - j)) < M(150)) continue;
      const q = track.sampleAt(j / N).pos;
      if (Math.hypot(q.x - p.x, q.z - p.z) < 30) return false;
    }
    return true;
  };
  const drillOk = (c) => groundCorner(c) && !inSpace(W(c.brakeI - M(330))) && !nearRunway(W(c.brakeI - M(330))) && [c.brakeI - M(330), c.brakeI - M(160), c.brakeI, c.apexI, c.exitI].every(clearAt);
  // 크게 제동하는 땅 위 코너들 (제동이 클수록 앞): 시범·따라 하기·라인 색 연습 자리
  //   + 이 차로 브레이크가 확실히 이득인 코너만 (brakeNeed.js: W만 떼는 것보다 0.25초 넘게 빠름). 잘 꺾이는 차로 '브레이크 필요 없는 코너'에서 브레이크를 시키지 않게
  //     (사용자 요청 2026-11-13). 그런 코너가 하나도 없으면 예전처럼 제동이 큰 코너
  const brakeGain = (c) => {
    try {
      const n = needOf(car, track, c);
      return n ? (n.kind === 'brake' ? n.gain : -1) : 1;
    } catch {
      return 1;
    }
  };
  const bigAll = corners.filter((c) => c.drop > 8 && drillOk(c)).sort((a, b) => b.drop - a.drop);
  const bigSure = bigAll.filter((c) => brakeGain(c) >= 0.25);
  const bigBrakes = bigSure.length ? bigSure : bigAll;
  const SPOT = {
    brake: brakeC,
    demo: bigBrakes[0] || null,
    lineC: bigBrakes[0] || null, // 라인 색 연습도 시범과 같은 코너 (그랑프리는 다른 큰 제동 코너들이 S자 안이라 처음 하는 사람에게 어려움)
    drill2: bigBrakes.find((c, j) => j >= 1 && c.side !== (bigBrakes[0] || {}).side) || bigBrakes[1] || null,
    apex: apexC,
    // 연계: 앞 코너와 이어진 코너 (둘 다 땅 위, 둘 다 브레이크가 조금이라도 있는 곳 우선, 위 두 코너와 겹치지 않게)
    linked: (() => {
      const pairs = [];
      for (const c of corners) {
        const p = corners[(c.k - 1 + corners.length) % corners.length];
        if (c.linkedPrev && p !== c && groundCorner(c) && groundCorner(p)) pairs.push([p, c]);
      }
      const score = ([p, c]) => (p.drop > 1.5 ? 2 : 0) + (c.drop > 1.5 ? 2 : 0) + (p === brakeC || c === brakeC || p === apexC || c === apexC ? -3 : 0) + (c.vMin < 47 ? 1 : 0);
      return pairs.sort((a, b) => score(b) - score(a))[0] || null;
    })(),
    // 가속 모드: 땅 위에서 가장 긴 직선
    straight: (() => {
      if (!line || !line.curvature) return null;
      let best = null, run = 0, start = 0;
      for (let j = 0; j < N * 2; j++) {
        const i = j % N;
        const ok = Math.abs(line.curvature[i]) < 1 / 700 && !inSpace(i) && !nearRunway(i);
        if (ok) {
          if (!run) start = i;
          run++;
          if (!best || run > best.len) best = { i0: start, len: run };
        } else run = 0;
        if (run > N / 3) break;
      }
      return best && best.len * ds > 250 ? { i0: best.i0, i1: W(best.i0 + best.len), m: best.len * ds } : null;
    })(),
  };
  // 그랑프리 코너 번호 이름 (T1 등)
  const cname = (c) => (c ? `T${c.num}` : translateText("corner"));

  // ------------------------------------------------------------------ 차 옮기기
  /** 라인 지점 i에 차를 놓고, 레이싱 라인 속도의 factor 배로 굴러가게 */
  function placeRolling(i, factor = 0.85, minSpeed = 0) {
    i = W(i);
    const t = i / N;
    car.placeAt(t, line ? line.offset[i] || 0 : 0);
    if (car.mode !== 'normal' && car.setMode) car.setMode('normal', true);
    let v = 0;
    try {
      v = line ? factor * car.lineSpeed(i) : 0;
    } catch {}
    v = Math.max(v, minSpeed);
    setSpeed(v);
    afterTeleport(t);
  }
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
    race.nextCp = 0; // 순간이동으로 한 바퀴가 끝나 버리지 않게
    race.wrongWay = 0;
    car.events.length = 0;
    seen.length = 0;
    try {
      game.renderOnce && game.renderOnce(); // 카메라를 차 뒤로 바로 옮김
    } catch {}
  }
  const idxNow = () => (car.trackInfo ? car.trackInfo.index % N : 0);

  // ------------------------------------------------------------------ 차 이벤트 엿보기 (main.js가 매 프레임 비우기 전에)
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

  // ------------------------------------------------------------------ 화면 만들기
  const root = document.createElement('div');
  root.id = 'tutorial';
  root.innerHTML = `
    <div class="tut-card-wrap"><div class="tut-card">
      <div class="tut-top"><span class="tut-chip"></span><div class="tut-dots"></div><button class="tut-x" data-t="quit" title="${translateText("finishing_the_tutorial")}">✕</button></div>
      <div class="tut-hero"><div class="tut-ic"></div><h2></h2></div>
      <div class="tut-body"></div>
      <div class="tut-btns"><button class="gm-btn" data-t="prev">${translateText("previous")}</button><span class="sp"></span><button class="gm-btn" data-t="skip">${translateText("skip_2")}</button><button class="gm-btn primary" data-t="go"></button></div>
    </div></div>
    <div class="tut-panel">
      <div class="tut-mission"><div class="tut-ph"><span class="tut-chip"></span><span class="tut-pt"></span></div>
      <div class="tut-pb"></div>
      <div class="tut-goals"></div>
      <div class="tut-hint"></div></div>
      <div class="tut-pbtns"><button class="gm-btn small" data-t="retry">${translateText("retry")} <span class="k"></span></button><button class="gm-btn small" data-t="demo">${translateText("demo")}</button><button class="gm-btn small" data-t="slow">${translateText("slow_motion")}</button><button class="gm-btn small" data-t="card">${translateText("briefing")}</button><button class="gm-btn small" data-t="skip">${translateText("skip_3")}</button></div>
    </div>
    <div class="tut-burst"><div class="ok">✓</div><div class="tx"></div><div class="sub"></div></div>`;
  document.body.appendChild(root);
  const $ = (s) => root.querySelector(s);
  const cardWrap = $('.tut-card-wrap'), panel = $('.tut-panel'), burst = $('.tut-burst');
  const coach = createCoachUI(root); // 시범·따라 하기 화면 (키·페달·큰 글자)

  // ------------------------------------------------------------------ 그림들 (SVG)
  const SVG = {
    lights: `<div class="tut-lights"><i></i><i></i><i></i><i></i><i></i></div><div class="tut-arrow">${translateText("5_red_lights_all")} <b>${translateText("the_moment_you_turn_it_off")}</b> ${translateText("start_race")}</div>`,
    lineColors: `<div class="tut-swatch"><span style="--c:#4dff7a">${translateText("green")}</span><em>${translateText("under_the_planning_speed_you_can")}</em></div>
      <div class="tut-swatch"><span style="--c:#ffd23a">${translateText("yellow")}</span><em>${translateText("a_little_faster_take_off_the")}</em></div>
      <div class="tut-swatch"><span style="--c:#ff4b3a">${translateText("red")}</span><em>${translateText("so_fast_break")}</em></div>`,
    // 아웃-인-아웃: 바깥에서 들어가 안쪽 연석(에이펙스)을 스치고 다시 바깥으로
    outInOut: `<svg class="tut-svg" viewBox="0 0 420 210" aria-hidden="true">
      <defs><pattern id="tutKerb" width="10" height="10" patternUnits="userSpaceOnUse"><rect width="5" height="10" fill="#ff4b3a"/><rect x="5" width="5" height="10" fill="#fff"/></pattern></defs>
      <path d="M90 230 L90 110 Q90 50 150 50 L440 50" fill="none" stroke="#4a5062" stroke-width="72"/>
      <path d="M54 230 L54 108 Q54 14 148 14 L440 14" fill="none" stroke="#ffffffaa" stroke-width="2"/>
      <path d="M127 230 L127 112 Q127 87 152 87 L440 87" fill="none" stroke="url(#tutKerb)" stroke-width="6"/>
      <rect x="56" y="150" width="69" height="34" fill="#ff4b3a40" stroke="#ff6b5e" stroke-dasharray="5 4"/>
      <text x="90" y="171" class="s" text-anchor="middle">${translateText("braking_right")}</text>
      <path d="M62 230 L62 150 Q64 100 122 90 Q190 80 250 34 Q275 20 440 20" fill="none" stroke="#4dff7a" stroke-width="5" stroke-linecap="round"/>
      <circle cx="123" cy="90" r="8" fill="#ffd23a" stroke="#000" stroke-width="2"/>
      <text x="64" y="204" class="b">${translateText("outside_3")}</text>
      <text x="142" y="118" class="b">${translateText("apex_5")}</text><text x="142" y="134" class="s">${translateText("pass_through_the_inner_curb")}</text>
      <text x="268" y="74" class="b">${translateText("outside_hold_the_accelerator")}</text>
    </svg>`,
    // 왼쪽으로 도는 코너용 (위 그림을 좌우로 뒤집음, 글자는 그대로 읽히게)
    outInOutL: `<svg class="tut-svg" viewBox="0 0 420 210" aria-hidden="true">
      <defs><pattern id="tutKerbL" width="10" height="10" patternUnits="userSpaceOnUse"><rect width="5" height="10" fill="#ff4b3a"/><rect x="5" width="5" height="10" fill="#fff"/></pattern></defs>
      <g transform="translate(420 0) scale(-1 1)">
      <path d="M90 230 L90 110 Q90 50 150 50 L440 50" fill="none" stroke="#4a5062" stroke-width="72"/>
      <path d="M54 230 L54 108 Q54 14 148 14 L440 14" fill="none" stroke="#ffffffaa" stroke-width="2"/>
      <path d="M127 230 L127 112 Q127 87 152 87 L440 87" fill="none" stroke="url(#tutKerbL)" stroke-width="6"/>
      <rect x="56" y="150" width="69" height="34" fill="#ff4b3a40" stroke="#ff6b5e" stroke-dasharray="5 4"/>
      <path d="M62 230 L62 150 Q64 100 122 90 Q190 80 250 34 Q275 20 440 20" fill="none" stroke="#4dff7a" stroke-width="5" stroke-linecap="round"/>
      <circle cx="123" cy="90" r="8" fill="#ffd23a" stroke="#000" stroke-width="2"/>
      </g>
      <text x="330" y="171" class="s" text-anchor="middle">${translateText("braking_right")}</text>
      <text x="356" y="204" class="b" text-anchor="end">${translateText("outside_3")}</text>
      <text x="278" y="118" class="b" text-anchor="end">${translateText("apex_5")}</text><text x="278" y="134" class="s" text-anchor="end">${translateText("pass_through_the_inner_curb")}</text>
      <text x="152" y="74" class="b" text-anchor="end">${translateText("outside_hold_the_accelerator")}</text>
    </svg>`,
    // 직선에서 브레이크 → 코너 (속도 그래프)
    brakeGraph: `<svg class="tut-svg" viewBox="0 0 420 150" aria-hidden="true">
      <line x1="20" y1="130" x2="410" y2="130" stroke="#ffffff33"/>
      <path d="M20 30 L210 30 L270 92 L300 92 L410 40" fill="none" stroke="#ffd23a" stroke-width="4" stroke-linejoin="round"/>
      <rect x="210" y="22" width="60" height="108" fill="#ff4b3a22"/>
      <text x="110" y="22" class="s" text-anchor="middle">${translateText("straight_step_to_the_end")}</text>
      <text x="240" y="145" class="b" text-anchor="middle">${translateText("hold_it_straight_braking")}</text>
      <text x="285" y="112" class="s" text-anchor="middle">${translateText("corner")}</text>
      <text x="360" y="30" class="s" text-anchor="middle">${translateText("accelerate_early")}</text>
      <g class="sign"><rect x="150" y="96" width="24" height="18" rx="3"/><text x="162" y="109">150</text><rect x="180" y="96" width="24" height="18" rx="3"/><text x="192" y="109">100</text><rect x="210" y="96" width="24" height="18" rx="3"/><text x="222" y="109">50</text></g>
    </svg>`,
    // 이어진 코너 (S자)
    linked: `<svg class="tut-svg" viewBox="0 0 420 150" aria-hidden="true">
      <path d="M0 120 C90 120 110 30 210 30 S330 120 420 120" fill="none" stroke="#3a4154" stroke-width="54"/>
      <path d="M0 136 C95 136 112 52 210 52 S335 104 420 104" fill="none" stroke="#4dff7a" stroke-width="4" stroke-dasharray="10 6"/>
      <text x="110" y="140" class="b" text-anchor="middle">${translateText("if_you_escape_the_t1_well")}</text>
      <text x="320" y="24" class="b" text-anchor="middle">${translateText("t2_also_quickly_linked_2")}</text>
    </svg>`,
    forms: `<div class="tut-forms"><div><span>${designIcon('car','🚗',24)}</span>→<span>${designIcon('bolt','🔥',24)}</span><b>${translateText("acceleration")}</b><small>${translateText("150_km_h_straighten_the_handle")}</small></div><div><span>${designIcon('car','🚗',24)}</span>→<span>${designIcon('boat','🚤',24)}</span><b>${translateText("ship")}</b><small>${translateText("if_it_comes_in_contact_with")}</small></div><div><span>${designIcon('car','🚗',24)}</span>→<span>${designIcon('plane','✈️',24)}</span><b>${translateText("flight_2")}</b><small>${translateText("when_you_go_up_on_the")}</small></div></div>`,
    modes: `<div class="tut-modes"><div><span>${designIcon('flag','🏁',24)}</span><b>${translateText("race_vs_ai")}</b><small>${translateText("ranked_with_the_same_rank_bots")}</small></div><div><span>${designIcon('clock','⏱️',24)}</span><b>${translateText("time_trial")}</b><small>${translateText("ghost_translucent_car_and_my_best")}</small></div><div><span>${designIcon('target','🟪',24)}</span><b>${translateText("section_record")}</b><small>${translateText("one_lap_3_sections_green_faster")}</small></div><div><span>${designIcon('globe','🌐',24)}</span><b>${translateText("multiplayer")}</b><small>${translateText("with_the_room_code_with_friends")}</small></div></div>`,
  };

  // ------------------------------------------------------------------ 단계들
  /**
   * 단계: { id, ic, chip, title, card() → html, go(버튼 글자), task() → html, goals: [글자], setup(s), update(dt, s) → 'done' | 'fail:이유' | null,
   *         after: 성공 글자, info: 카드만, kind: 'demo'(시범 주행) | 'drill'(따라 하기 → 성적표), keys: 화면 아래 키·페달 보이기,
   *         slowable: 🐢 천천히 버튼, hint(fails) → 실패 뒤 도움말 }
   * s = 단계별 상태 객체 (setup마다 새로)
   */
  const STEPS = [];
  const add = (st) => STEPS.push(st);
  const mem = {}; // 단계별 다시 하기 자리 (같은 자리로 돌아가게)
  const prof = () => car._lineProfile || (car.lineSpeed(0), car._lineProfile);
  /** 차 바로 앞 라인 색 (racingLineFx와 같은 계산: 브레이크가 필요 없는 코너는 노랑까지만): 'red' | 'yellow' | 'green' */
  function lineColorNear() {
    const P = prof();
    if (!P || !car.trackInfo) return 'green';
    let sp = null;
    try {
      sp = smartProfile(car, track);
    } catch {}
    const ref = sp ? sp.speed : P.speed;
    const idx = idxNow(), v = Math.abs(car.speed);
    let worst = -9;
    for (let k = 0, n = Math.round((v * 0.35 + 4) / ds); k <= n; k++) {
      const i = W(idx + k);
      worst = Math.max(worst, sp && sp.noBrake[i] ? Math.min(2.2, v - ref[i]) : v - ref[i]);
    }
    return worst > 3.5 ? 'red' : worst > 0.8 ? 'yellow' : 'green';
  }
  const COLOR_TXT = { red: [translateText("red"), translateText("break_2"), '#ff5a48'], yellow: [translateText("yellow"), translateText("remove_the_accelerator"), '#ffd23a'], green: [translateText("green"), translateText("you_can_step_on_it"), '#4dff7a'] };
  const colorChip = () => {
    const c = COLOR_TXT[lineColorNear()];
    return `<div class="tut-gauge on" style="border-color:${c[2]}"><div class="gt"><span>${translateText("the_front_line_of_the_car")}</span><b style="color:${c[2]}">${c[0]}</b></div><div class="gs">${c[1]}</div></div>`;
  };

  if (boatOnly) {
    // ---------------- 바닷가: 배 모드 연습만
    const wr = (track.waterRanges || [])[0];
    add({
      id: 'boatIntro', ic: '🚤', chip: translateText("ship_mode"), title: translateText("transform_from_the_sea_to_a"), info: true,
      card: () => `<p>${translateText("on_this_course")} <b>${translateText("sea_section")}</b>${translateText("there_is_this_when_it_comes")} <b>${translateText("automatically_ship")}</b>${translateText("transform_into_a_and_when_you")}</p>
        ${SVG.forms}<p class="tut-tip">${translateText("the_boat_slides_slightly_in_the")}</p>`,
      go: translateText("go_to_practice"),
    });
    add({
      id: 'boat', ic: '🌊', chip: translateText("ship_mode"), title: translateText("crossing_the_water"),
      card: null,
      task: () => translateText("run_to_the_sea_with_turn", { v0: K('throttle') }),
      goals: [translateText("it_comes_in_contact_with_water"), translateText("get_to_the_other_side_of")],
      keys: true,
      setup(s) {
        if (!wr || !line) {
          s.noWater = true;
          return;
        }
        const i0 = W(wr.t0 * N - M(160));
        placeRolling(i0, 0.75, 18);
        s.i0 = i0;
        s.iEnd = W(wr.t1 * N + M(30));
      },
      update(dt, s) {
        if (s.noWater) return 'done';
        if (seen.includes('autoBoat') || car.mode === 'boat') s.g0 = true;
        if (s.g0 && car.mode !== 'boat' && car.grounded) s.g1 = true;
        if (seen.includes('sink')) return translateText("fail_it_has_settled_continue_to");
        if (seen.includes('fall') || car.pos.y < -15) return translateText("fail_it_s_gone_try_again");
        if (s.g0 && s.g1) return 'done';
        const d = fwd(s.i0, idxNow());
        if (d > fwd(s.i0, s.iEnd) + 120 && d < track.length / 2) return s.g0 ? 'done' : translateText("fail_i_passed_the_water");
        return null;
      },
      progress: (s) => [s.g0, s.g1],
      after: translateText("ship_transformation_complete"),
    });
    add({
      id: 'boatDone', ic: '🎉', chip: translateText("ship_mode"), title: translateText("the_boat_mode_is_over"), info: true,
      card: () => `<p>${translateText("boat_in_water_tea_on_the")} <b>${translateText("automatic")}</b>${translateText("you_just_need_to_worry_about")}</p>
        <div class="tut-choices"><button class="gm-btn primary" data-goto="gp">${translateText("continuing_the_grand_prix_tutorial_2")}</button><button class="gm-btn" data-goto="home">${translateText("home_5")}</button></div>`,
      go: translateText("back_to_the_grand_prix"),
      onGo: () => goTo('gp'),
    });
  } else {
    // ---------------- 그랑프리: 처음 하는 사람용 전체 과정 (2026-11-12 다시 만듦: 작은 단계 + 시범 주행 + 따라 하기)
    add({
      id: 'welcome', ic: '🏁', chip: translateText("start_3"), title: translateText("first_off_let_s_do_it"), info: true,
      card: () => `<p>${translateText("about")} <b>${translateText("7_minutes")}</b> ${translateText("from_how_to_drive_while")} <b>${translateText("how_to_turn_corners_like_a")}</b>${translateText("try_doing_it_one_by_one")}</p>
        <ul class="tut-list"><li>${translateText("start_acceleration_handle_break")}</li><li>${translateText("read_line_color")}</li><li>${translateText("trial_driving_slow_motion")}</li><li>${translateText("follow_up_transcript")}</li><li>${translateText("automatic_transformation")}</li><li>${translateText("return_menu")}</li></ul>
        <p class="tut-tip">${translateText("it_s_okay_to_get_stuck")} <b>${translateText("automatically_return_to_the_place")}</b>${translateText("the_help_pops_up_every_mission")} <b>${translateText("skip_2")}</b>${translateText("there_is_also_that_mission_again", { v0: K('restart') })}</p>
        ${pad.connected()
          ? `<p class="tut-tip tut-pad">${translateText("gamepad_ok_acceleration_brake", { v0: pad.html('throttle'), v1: pad.html('brake') })} <kbd class="pad">${translateText("l_stick")}</kbd> ${translateText("steering_and_explanatory_cards_are_transferred", { v2: padKbd(0) })}</p>`
          : `<p class="tut-tip tut-pad">${translateText("gamepad_too_if_you_connect_and")}</p>`}`,
      go: translateText("getting_started"),
    });
    add({
      id: 'start', ic: '🚦', chip: translateText("start"), title: translateText("racing_start_signal"),
      card: () => `${SVG.lights}<p>${translateText("after_the_red_lights_are_on")} <b>${translateText("the_moment_it_turns_off_all")}</b> ${translateText("step_on_2", { v1: K('throttle') })}</p>
        <p>${translateText("if_you_step_on_it_before")} <b>${translateText("negative_departure")}</b> ${translateText("the_engine_is_off_so_it")} <b>${translateText("the_perfect_start")}</b>!</p>
        <p class="tut-tip">${translateText("i_took_my_hand_off_the")} <b>${translateText("when_they_all_disappear")}</b> ${translateText("hold_on")}</p>`,
      go: translateText("as_the_starting_line"),
      task: () => `${translateText("the_fire_is")} <b>${translateText("when_everything_is_turned_off")}</b> ${translateText("before_that_i_took_my_hands", { v0: K('throttle') })}`,
      goals: [translateText("start_without_a_negative_start")],
      keys: true,
      setup(s) {
        game.resetRace();
        car.events.length = 0;
        seen.length = 0;
      },
      update(dt, s) {
        if (seen.includes('jumpStart')) { s.jump = true; return translateText("fail_derogation_starts_release_your_hands"); }
        coach.cue(race.phase === 'racing' ? 'throttle' : null);
        if (race.phase === 'racing' && car.forwardSpeed > 4) {
          if (s.jump) return translateText("fail_derogation_starts_i_step_on");
          const r = race.reaction;
          s.after = r != null ? (r <= (car.cfg.engine.perfectReaction ?? 0.3) ? translateText("the_perfect_start_reaction_seconds", { v0: r.toFixed(2) }) : translateText("let_s_go_reaction_seconds", { v0: r.toFixed(2) })) : translateText("start_race");
          return 'done';
        }
        return null;
      },
      progress: (s) => [race.phase === 'racing' && !s.jump],
      hint: () => translateText("while_the_lights_are_on_do"),
    });
    add({
      id: 'gas', ic: '🟢', chip: translateText("acceleration"), title: translateText("acceleration"),
      card: null,
      task: () => `${translateText("label_4", { v0: K('throttle') })} <b>${translateText("if_you_hold_down_and_hold")}</b> ${translateText("it_gets_faster")} <b>100 km/h</b>${translateText("until")}`,
      goals: [translateText("over_100_km_h")],
      keys: true,
      setup(s) {
        // 가속만 배우는 동안은 조향이 필요 없는 기존 직선 연습 자리를 써요.
        if (SPOT.straight) placeRolling(SPOT.straight.i0, 0);
        else if (race.phase !== 'racing') game.resetRace();
      },
      update(dt, s) {
        coach.cue('throttle');
        s.p = Math.min(1, (car.forwardSpeed * 3.6) / 100);
        return car.forwardSpeed * 3.6 >= 100 ? 'done' : null;
      },
      bar: (s) => s.p || 0,
      after: translateText("okay_now_try_using_the_handle"),
    });
    add({
      id: 'steer', ic: '↔️', chip: translateText("handle"), title: translateText("run_along_the_road"),
      card: null,
      task: () => `${translateText("change_direction_to", { v0: STEER() })} <b>${translateText("on_the_road_3")}</b> ${translateText("run_200_m_key")} <b>${translateText("tok_briefly")}</b> ${translateText("when_you_press_it_it_breaks")}`,
      goals: [translateText("200m_running_on_the_road")],
      keys: true,
      setup(s) {
        // 입문 첫 핸들 연습은 출발 직후 급한 굽이를 피해 넓고 완만한 구간에서.
        if (quick && SPOT.straight) placeRolling(SPOT.straight.i0, 0, 22);
        else if (again && mem.steer != null) placeRolling(mem.steer, 0, 22);
        else if (race.phase !== 'racing') game.resetRace();
        // placeAt 직후 trackInfo는 한 물리 스텝 동안 예전 자리일 수 있어 연습 시작 인덱스를 직접 사용.
        s.i0 = mem.steer = quick && SPOT.straight ? SPOT.straight.i0 : again && mem.steer != null ? mem.steer : idxNow();
        s.off = 0;
      },
      update(dt, s) {
        const d = fwd(s.i0, idxNow());
        if (car.offK > 0.6) s.off += dt;
        if (s.off > 1.5) return translateText("fail_i_went_out_of_the");
        s.p = d < track.length / 2 ? Math.min(1, d / 200) : 0;
        return s.p >= 1 ? 'done' : null;
      },
      bar: (s) => s.p || 0,
      after: translateText("handle_ok_the_faster_you_turn"),
      hint: () => translateText("the_left_side_is_the_right", { v0: K('left'), v1: K('right') }),
    });
    const S = SPOT.straight;
    add({
      id: 'stop', ic: '🛑', chip: translateText("brake"), title: translateText("brake"),
      card: null,
      task: () => `${translateText("hold_down", { v0: K('brake') })} <b>${translateText("50_km_h_below")}</b>${translateText("reduced_to_and_back_to", { v1: K('throttle') })} <b>80 km/h</b>!`,
      goals: [translateText("50_km_h_down_by", { v0: keybinds.main('brake') }), translateText("80_km_h_back_to", { v0: keybinds.main('throttle') })],
      keys: true,
      setup(s) {
        const i = S ? S.i0 : W(0.97 * N);
        if (again || car.forwardSpeed < 24) placeRolling(i, 0, 34);
        s.i0 = idxNow();
      },
      update(dt, s) {
        const k = car.forwardSpeed * 3.6;
        if (!s.g0 && k < 50 && car.brk > 0.3) s.g0 = true;
        if (s.g0 && k >= 80) s.g1 = true;
        coach.cue(s.g0 ? 'throttle' : 'brake');
        return s.g0 && s.g1 ? 'done' : null;
      },
      progress: (s) => [s.g0, s.g1],
      after: translateText("okay_the_brakes_are_hard_and"),
      hint: () => translateText("do_not_release_the_and_hold", { v0: K('brake') }),
    });
    const LC = SPOT.lineC;
    if (LC && line) {
      add({
        id: 'line', ic: '🟩', chip: translateText("line_color"), title: translateText("color_band_on_the_road_racing"),
        card: () => `<p>${translateText("the_belt_on_the_road")} <b>${translateText("the_fastest_way")}</b>${translateText("yeah_the_color_is")} <b>${translateText("i_wonder_if_the_speed_is")}</b> ${translateText("let_me_know")}</p>${SVG.lineColors}
          <p>${translateText("green_corner_in_a_straight_line")} <b style="color:#ff6b5e">${translateText("red")}</b>${translateText("it_turns_into_when_red_comes", { v1: K('brake'), v2: K('throttle') })}</p>
          <p class="tut-tip">${translateText("you_can_turn_it_on_and", { v3: K('racingLine') })}</p>`,
        go: translateText("to_the_corner", { v0: cname(LC) }),
        task: () => `${translateText("the_line")} <b style="color:#ff6b5e">${translateText("red")}</b>${translateText("if_it_s", { v0: K('brake') })} <b style="color:#4dff7a">${translateText("green")}</b>${translateText("when_this_happens_again", { v1: K('throttle') })}`,
        goals: [translateText("break_when_it_s_red"), translateText("when_it_s_green_it_accelerates")],
        keys: true,
        slowable: true,
        setup(s) {
          if (game.lineFx && !game.lineFx.visible && game.lineFx.line) {
            game.lineFx.toggle();
            settings.set('racingLine', true);
          }
          s.P = cornerPlan(game, LC, 300);
          placeRolling(s.P.i0, 0.95);
          s.i0 = s.P.i0;
        },
        update(dt, s) {
          const P = s.P, m = P.dist(idxNow());
          const col = lineColorNear();
          if (!s.g0 && col !== 'green' && car.brk > 0.4 && m > P.dB - 200) s.g0 = true;
          if (s.g0 && !s.g1 && col === 'green' && car.thr > 0.6 && m > P.dB) s.g1 = true;
          coach.cue(col === 'red' ? 'brake' : col === 'green' ? 'throttle' : null);
          if (seen.includes('respawn')) return translateText("fail_you_re_out_of_the");
          if (s.g0 && s.g1) return 'done';
          if (m > P.dX + 60) return s.g0 ? 'done' : translateText("fail_i_didn_t_hit_the");
          return null;
        },
        progress: (s) => [s.g0, s.g1],
        gauge: () => colorChip(),
        after: translateText("read_the_line_ok"),
        hint: (f) => (f >= 2 ? translateText("if_it_s_difficult_try_pressing") : translateText("the_moment_the_line_right_in")),
      });
    }
    // 시범 주행 + 따라 하기 (가장 크게 제동하는 땅 위 코너)
    const DC = SPOT.demo;
    if (DC && line) {
      add({
        id: 'demo', ic: '🎬', chip: translateText("trial_run"), title: translateText("connor_is_like_this_trial_run"),
        kind: 'demo',
        card: () => `${DC.side > 0 ? SVG.outInOut : SVG.outInOutL}<p>${translateText("it_s_the_order_in_which")} <b>${translateText("corner_2", { v1: cname(DC) })}</b>${translateText("i_ll_show_you_the_automatic")} <b>${translateText("slow_motion_3")}</b>${translateText("i_stop_with_it")}</p>
          ${steps4(DC)}
          <p class="tut-tip">${translateText("the_key_below_the_screen")} <b>${translateText("the_key_you_are_pressing_now")}</b>${translateText("yeah_the_right_bar_shows_how")}</p>`,
        go: translateText("watch_demo_2"),
        after: translateText("now_let_s_follow_along_shall"),
      });
      add({
        id: 'follow', ic: '🏎️', chip: translateText("try_it"), title: translateText("follow_me_now"),
        kind: 'drill', corner: DC, slowDefault: false, // 사용자 요청 2026-11-12: 슬로 모션은 🐢 천천히를 직접 고를 때만
        card: () => `<p>${translateText("i_just_saw_it")} <b>${translateText("corner_3", { v0: cname(DC) })}</b>${translateText("try_running_directly_start_in_the")}</p>${steps4(DC)}
          <p class="tut-tip">${translateText("at_first_it_was_near_the")} <b>${translateText("slow_motion")}</b> ${translateText("it_s_flowing_the_letters_on")} <b>${translateText("blinking_key")}</b>${translateText("please_follow_when_you_re_done")} <b>${translateText("grade_card")}</b>${translateText("it_s_coming_out")}</p>`,
        go: translateText("start_to_follow"),
        task: () => translateText("outside_apex", { v0: cname(DC), v1: K('brake'), v2: STEER(), v3: K('throttle') }),
        goals: [translateText("go_outside"), translateText("brake"), translateText("apex"), translateText("acceleration_after_apex")],
        keys: true,
        slowable: true,
      });
    }
    const D2 = SPOT.drill2;
    if (D2 && line) {
      add({
        id: 'follow2', ic: '🔁', chip: translateText("try_again"), title: translateText("one_more_time_in_another_corner", { v0: D2.side > 0 ? translateText("right_side") : translateText("left") }),
        kind: 'drill', corner: D2, slowDefault: false, before: 170, factor: 0.9,
        card: () => `<p>${translateText("this_time")} <b>${cname(D2)}</b>${translateText("it_s_a_corner_that_turns", { v1: D2.side > 0 ? translateText("right_side") : translateText("left") })}</p>${steps4(D2)}
          <p class="tut-tip">${translateText("this_time_it_s_really_fast")}</p>`,
        go: translateText("run"),
        task: () => translateText("outside_apex", { v0: cname(D2), v1: K('brake'), v2: STEER(), v3: K('throttle') }),
        goals: [translateText("go_outside"), translateText("brake"), translateText("apex"), translateText("acceleration_after_apex")],
        keys: true,
        slowable: true,
        hard: true,
      });
    }
    add({
      id: 'forms', ic: '🔄', chip: translateText("automatic_transformation_2"), title: translateText("the_car_transforms_on_its_own"), info: true,
      card: () => `${SVG.forms}<p>${translateText("all_transformations")} <b>${translateText("automatic")}</b>${translateText("yeah_all_you_have_to_do")}</p>
        <p class="tut-tip">${translateText("there_is_no_sea_in_the")} <b>${translateText("beach_course")}</b>${translateText("you_can_try_it_in")}
        <button class="gm-btn small" data-goto="boat">${translateText("practice_boat_on_the_beach")}</button></p>`,
      go: translateText("try_acceleration_mode"),
    });
    add({
      id: 'accel', ic: '🔥', chip: translateText("acceleration_mode"), title: translateText("accelerated_mode_in_long_straight_lines"),
      card: null,
      task: () => `${translateText("it_s_a_long_straight_line", { v0: K('throttle') })} <b>${translateText("straight_up")}</b> ${translateText("automatically_transforms_when_it_exceeds_150")}`,
      goals: [translateText("transform_into_acceleration_mode")],
      keys: true,
      setup(s) {
        if (S) {
          s.i0 = S.i0;
          placeRolling(S.i0, 0, 36);
          s.dEnd = S.m;
        } else {
          placeRolling(W(0.97 * N), 0, 36);
          s.dEnd = 600;
          s.i0 = W(0.97 * N);
        }
      },
      update(dt, s) {
        coach.cue('throttle');
        if (car.mode === 'accel') return 'done';
        const d = fwd(s.i0, idxNow());
        if (d < track.length / 2 && d > s.dEnd + 80) return translateText("fail_keep_the_handle_straight_and");
        return null;
      },
      bar: () => Math.min(1, (car.forwardSpeed * 3.6) / 150),
      after: translateText("accelerate_mode_it_s_fast_but"),
    });
    if (track.runway) {
      add({
        id: 'fly', ic: '✈️', chip: translateText("flight_2"), title: translateText("runway_transformed_into_an_airplane"),
        card: () => `<p>${translateText("automatically_on_the_runway_of_the")} <b>${translateText("flight_mode")}</b>${translateText("if_it_exceeds_about_94_km", { v0: K('climb') })}</p>
          <div class="tut-rules"><span>${translateText("rises", { v1: K('climb') })}</span><span>${translateText("descending", { v2: K('dive') })}</span><span>${translateText("turning", { v3: STEER() })}</span><span>${translateText("thrust", { v4: K('throttle') })}</span></div>
          <p class="tut-tip">${translateText("you_can_only_fly_in_the")} <b>${translateText("2_seconds")}</b>${translateText("success_if_only_fly")}</p>`,
        go: translateText("on_the_runway"),
        task: () => `${translateText("speed_up_with_and_take_off", { v0: K('throttle'), v1: K('climb') })} <b>${translateText("2_seconds")}</b> ${translateText("fly")}`,
        goals: [translateText("take_off_2"), translateText("fly_for_2_seconds")],
        setup(s) {
          const rw = track.runway;
          const smp = rw.samples.find((x) => x.dist >= 60) || rw.samples[Math.floor(rw.samples.length / 3)];
          if (car.mode !== 'normal' && car.setMode) car.setMode('normal', true);
          const t = track.nearest ? track.nearest(rw.start.pos).t : 0;
          car.placeAt(t, 0);
          car.pos.copy(smp.pos);
          car.fwd.copy(smp.tan);
          car.up.set(0, 1, 0);
          car.surface = 'road';
          setSpeed(22);
          afterTeleport(t);
          s.air = 0;
        },
        update(dt, s) {
          if (car.flying) (s.took = true), (s.air += dt);
          s.p = Math.min(1, s.air / 2);
          if (s.air >= 2) return 'done';
          if (seen.includes('respawn') || seen.includes('fall')) return translateText("fail_it_s_gone_fly_while");
          if (!car.flying && car.mode !== 'fly' && (s.t = (s.t || 0) + dt) > 4) return translateText("fail_take_off_from_the_runway");
          if (!car.flying && (s.g = (s.g || 0) + dt) > 9) return translateText("fail_then_press", { v0: keybinds.main('throttle'), v1: keybinds.main('climb') });
          return null;
        },
        progress: (s) => [s.took, s.air >= 2],
        bar: (s) => s.p || 0,
        after: translateText("flying_success_in_the_race_fly"),
      });
    }
    add({
      id: 'respawn', ic: '↩️', chip: translateText("comeback"), title: translateText("return_if_you_get_off_the"),
      card: null,
      task: () => translateText("i_m_out_of_the_road", { v0: K('respawn') }),
      goals: [pad.usingPad() && pad.get('respawn') != null ? translateText("return_to_the_button", { v0: pad.label('respawn') }) : onTouch() ? translateText("return_to_the_return_button") : translateText("return_to_the_key", { v0: keybinds.main('respawn') })],
      setup(s) {
        // 도로 옆 땅 위 (떨어지지 않는 평평한 곳)를 찾음
        const half = track.width / 2;
        let spot = null;
        for (let k = 0; k < 60 && !spot; k++) {
          const i = W((0.02 + k * 0.013) * N);
          if (inSpace(i) || nearRunway(i)) continue;
          for (const side of [1, -1]) {
            const smp = track.sampleAt(i / N);
            const p = smp.pos.clone().addScaledVector(smp.right, side * (half + 9));
            const hit = track.castRay(p.clone().setY(smp.pos.y + 6), DOWN, 14);
            if (hit && hit.normal && hit.normal.y > 0.9 && Math.abs(hit.point.y - smp.pos.y) < 2) {
              spot = { i, lat: side * (half + 9) };
              break;
            }
          }
        }
        const i = spot ? spot.i : W(0.03 * N);
        car.placeAt(i / N, spot ? spot.lat : track.width / 2 + 4);
        setSpeed(0);
        afterTeleport(car.lastSafeT);
        car.lastSafeT = i / N + 40 / track.length;
        s.keyed = false;
        s.noOffFail = true;
      },
      update(dt, s) {
        if (s.keyed && seen.includes('respawn')) return 'done';
        return null;
      },
      after: translateText("come_back_start_over_at_a"),
    });
    add({
      id: 'menu', ic: '⏸', chip: translateText("menu_2"), title: translateText("menu_pause"),
      card: null,
      task: () => `${translateText("try_opening_the_menu_with_there", { v0: K('menu') })} <b>${translateText("resume")}</b>.`,
      goals: [translateText("open_the_menu"), translateText("resume")],
      setup(s) {
        setSpeed(0); // 메뉴 안내를 읽는 동안 차가 저절로 도로 밖으로 가지 않게
        s.noOffFail = true;
      },
      update(dt, s) {
        if (game.menu && game.menu.isOpen) s.opened = true;
        if (s.opened && game.menu && !game.menu.isOpen) s.closed = true;
        return s.opened && s.closed ? 'done' : null;
      },
      progress: (s) => [s.opened, s.closed],
      after: translateText("automatically_stops_when_you_leave_the"),
    });
    add({
      id: 'modes', ic: '🏆', chip: translateText("race_mode_2"), title: translateText("now_the_real_race"), info: true,
      card: () => `${SVG.modes}<p>${translateText("at_home")} <b>${translateText("start_race_2")}</b>${translateText("press_to_choose_a_method_you")}</p>
        <p class="tut-tip">${translateText("the_order_of_reducing_the_record")}</p>
        <p class="tut-tip">${translateText("you_can_change_the_viewpoint_with", { v1: K('camView') })}</p>
        <p class="tut-tip">${translateText("if_you_fall_behind_in_the")}</p>`,
      go: translateText("next_2"),
    });
    add({
      id: 'done', ic: '🎉', chip: translateText("end"), title: translateText("the_tutorial_is_complete"), info: true, final: true,
      card: () => `<div class="tut-summary">${STEPS.filter((x) => !x.info).map((x) => `<span class="${doneSet.has(x.id) ? 'ok' : 'skip'}">${doneSet.has(x.id) ? '✓' : '–'} ${esc(x.chip)}</span>`).join('')}</div>
        <p>${translateText("run_to_your_heart_s_content")} <b>${translateText("bot_skills_easy")}</b>${translateText("i_like_this_anytime_at_home")} <b>${translateText("tutorial_2")}</b>${translateText("you_can_see_it_again_with")}</p>
        <button class="gm-btn tut-next-ac" data-goto="academy"><span class="ic">${designIcon('academy','🎓',20)}</span><span><b>${translateText("next_up_is_the_driving_academy")}</b><small>${translateText("break_point_trail_breaking_curb_slipstream")}</small></span><i>›</i></button>
        <div class="tut-choices"><button class="gm-btn" data-goto="time">${translateText("time_attack")}</button><button class="gm-btn" data-goto="free">${translateText("free_practice_2")}</button><button class="gm-btn" data-goto="home">${translateText("home_5")}</button></div>`,
      go: translateText("start_bot_race"),
      onGo: () => goTo('race'),
    });
  }

  // 입문 코스: 기본 조작·메뉴·레이스의 자동 도움까지 (드리프트 단계는 2026-11-15에 없앰). 정교한 코너는 아카데미에서 이어 해요.
  if (quick) {
    const keep = new Set(['welcome', 'start', 'gas', 'steer', 'stop', 'line', 'forms', 'accel', 'fly', 'respawn', 'menu', 'modes', 'done']);
    for (let i = STEPS.length - 1; i >= 0; i--) if (!keep.has(STEPS[i].id)) STEPS.splice(i, 1);
    const intro = STEPS.find((x) => x.id === 'welcome');
    if (intro) intro.card = () => `<p>${translateText("just_what_you_need")} <b>${translateText("about_3_5_minutes")}</b> ${translateText("let_s_run_together")}</p><div class="nq-roadmap"><span>${translateText("start_when_the_light_is_off")}</span><span>${translateText("the_handle_is_briefly_tapped")}</span><span>${translateText("red_is_the_break")}</span><span>${translateText("the_car_transforms_itself")}</span></div><p class="tut-tip">${translateText("if_you_get_stuck_you_can_2")}</p>`;
    const endStep = STEPS.find((x) => x.id === 'done');
    if (endStep) {
      endStep.title = translateText("now_ready_to_start");
      endStep.go = translateText("the_first_race_begins");
      endStep.card = () => `<div class="nq-finish">${designIcon('flag','🏁',20)}<b>${translateText("next_destination_transformation_practice")}</b><span>${translateText("ship_flight_jump_in_one_wheel")}</span></div><p>${translateText("rather_than_ranking")} <b>${translateText("fun_to_complete_corners_one_by")}</b>${translateText("from_accelerate_if_green_break_if")}</p><div class="tut-choices"><button class="gm-btn" data-goto="academy">${translateText("take_a_tour_of_the_academy")}</button><button class="gm-btn" data-goto="home">${translateText("home_4")}</button></div>`;
    }
  }

  /** 코너 요령 4칸 (바깥 → 브레이크 → 꺾기·에이펙스 → 가속) */
  function steps4(c) {
    const out = c.side > 0 ? translateText("left") : translateText("right_side"), turn = c.side > 0 ? 'right' : 'left';
    return `<div class="td-steps4"><div><span>①</span>${translateText("before_the_corner")}<br>${translateText("outside_4", { v0: out })}</div><div><span>②</span>${translateText("in_a_straight_line")}<br>${translateText("hold_on_to_4", { v1: kbdTd('brake') })}</div><div><span>③</span>${translateText("turn_off_the", { v2: kbdTd(turn) })}<br>${translateText("inner_apex")}</div><div><span>④</span>${translateText("after_2")}<br>${translateText("hold_on_to_5", { v3: kbdTd('throttle') })}</div></div>`;
  }

  function exitReason(c) {
    const k = car.cfg.corner || {};
    if (c.noBrake === false) return translateText("i_hit_the_brakes_behind_the");
    if (c.thrAvg != null && c.thrAvg < (k.exitThrottle ?? 0.75)) return translateText("from_the_escape_i_press_the");
    if (c.latErr != null && c.latErr > (k.exitTol ?? 2.5)) return translateText("go_out_wide_to_the_outside");
    if (c.ratio != null && c.ratio < (k.exitSpeedRatio ?? 0.8)) return translateText("it_s_so_slow_release_the");
    return translateText("i_touched_the_grass");
  }

  // ------------------------------------------------------------------ 진행
  const doneSet = new Set();
  let cur = 0, phase = 'card', st = null, fails = 0, waitT = 0, ended = false, lastReason = '';
  let again = false; // 지금 setup이 다시 하기인지 (단계 setup에서 봄)
  let retrying = false;
  let returnTo = null; // 따라 하기에서 '시범 다시 보기'를 누르면 시범이 끝난 뒤 돌아갈 단계
  let demo = null, drill = null, ts = 1;
  const slowPref = {}; // 단계별 🐢 천천히 (따라 하기 첫 번째는 켜고 시작)
  const startId = params.get('tstep');
  if (startId) {
    const j = STEPS.findIndex((x) => x.id === startId);
    if (j >= 0) cur = j;
  }
  // 이어서 하기: 바닷가에서 돌아왔으면 앞 단계들은 한 것으로
  if (cur > 0) for (let j = 0; j < cur; j++) if (!STEPS[j].info) doneSet.add(STEPS[j].id);

  function pause(on) {
    game.paused = on;
    if (!on && game.input) game.input.clear(); // 카드에서 누른 키가 게임으로 새지 않게
  }
  function setTS(x) {
    ts = x;
    game.timeScale = x;
  }
  /** 시범·자동 운전을 멈추고 보통으로 */
  function stopAuto() {
    if (demo) demo.stop();
    demo = null;
    if (game.controlsOverride) game.controlsOverride = null;
    setTS(1);
  }
  const slowOn = (s) => (s.id in slowPref ? slowPref[s.id] : !!s.slowDefault);

  function dots() {
    return STEPS.map((x, j) => `<i class="${j === cur ? 'cur' : doneSet.has(x.id) ? 'ok' : j < cur ? 'past' : ''}" title="${esc(x.chip)}"></i>`).join('');
  }

  function cardFrame(s, chip) {
    phase = 'card';
    $('.tut-card').classList.remove('ac-short-frame', 'td-sumcard');
    stopAuto();
    pause(true);
    try {
      game.renderOnce && game.renderOnce();
    } catch {}
    panel.classList.remove('on');
    coach.hide();
    $('.tut-card .tut-chip').textContent = chip || `${cur + 1} / ${STEPS.length} · ${s.chip}`;
    $('.tut-card .tut-dots').innerHTML = dots();
    $('.tut-card .tut-ic').innerHTML = legacyIcon(esc(s.ic), 'target', 28);
  }
  function showCard() {
    const s = STEPS[cur];
    cardFrame(s);
    $('.tut-card').classList.remove('tdr');
    $('.tut-card h2').textContent = s.title;
    const text = !(quick && ['welcome', 'done', 'forms'].includes(s.id)) && Object.hasOwn(TUTORIAL_TEXT, s.id) ? TUTORIAL_TEXT[s.id] : null;
    $('.tut-card').classList.toggle('ac-short-frame', !!text);
    if (text) {
      // 예전 카드 안의 이동 버튼도 보존 (완료·배 연습·아카데미 등). 긴 글은 넣지 않음.
      const choices = document.createElement('template');
      choices.innerHTML = s.card ? s.card() : '';
      const buttons = [...choices.content.querySelectorAll('[data-goto]')].map((b) => b.outerHTML).join('');
      $('.tut-card .tut-body').innerHTML = shortCard({
        ...text, buttons, keyHtml: (key) => shortKeys(key, K),
      });
    } else {
      $('.tut-card .tut-body').innerHTML = s.card ? s.card() : `<p>${s.task ? s.task() : ''}</p>`;
    }
    $('.tut-card .tut-btns').style.display = '';
    $('.tut-card [data-t="go"]').innerHTML = `${esc(s.go || (s.info ? translateText("next_2") : translateText("start_3")))}${onTouch() ? '' : pad.usingPad() ? ' <kbd>A</kbd>' : ' <kbd>Enter</kbd>'}`;
    $('.tut-card [data-t="prev"]').style.visibility = cur > 0 ? '' : 'hidden';
    $('.tut-card [data-t="skip"]').style.display = s.final ? 'none' : '';
    $('.tut-card [data-t="skip"]').textContent = s.info ? translateText("finishing_the_tutorial") : s.kind === 'demo' ? translateText("skip_the_demonstration") : translateText("skip_this_mission");
    openCard($('.tut-card [data-t="go"]'));
  }
  function openCard(focusEl) {
    cardWrap.classList.remove('on');
    void cardWrap.offsetWidth;
    cardWrap.classList.add('on');
    focusEl && focusEl.focus({ preventScroll: true });
  }

  function startLive() {
    const s = STEPS[cur];
    again = phase === 'fail' || phase === 'report' || retrying;
    retrying = false;
    stopAuto();
    phase = 'live';
    cardWrap.classList.remove('on');
    burst.classList.remove('on');
    st = { after: null };
    if (!again) (fails = 0), (lastReason = '');
    seen.length = 0;
    pause(false);
    if (race.phase === 'finished' || (race.phase === 'countdown' && s.id !== 'start')) {
      // 결과 화면·출발 신호가 남아 있으면 바로 달릴 수 있게
      game.resetRace();
      race.phase = 'racing';
      race.lights = 0;
    }
    drill = null;
    if (s.kind === 'demo') return startDemo(s);
    if (s.kind === 'drill') {
      st.P = cornerPlan(game, s.corner, s.before || 330);
      st.i0 = st.P.i0;
      placeRolling(st.P.i0, s.factor || 0.95);
      drill = createDrill(game, st.P);
      drill.R.slow = slowOn(s);
    } else {
      try {
        s.setup && s.setup(st);
      } catch (e) {
        console.warn(translateText("tutorial_preparation_failed"), e);
      }
    }
    renderPanel();
    if (again && lastReason) setHint(translateText("again_last_time", { v0: lastReason, v1: s.hint ? ' · ' : '', v2: s.hint ? s.hint(fails) : '' }), false, true);
    panel.classList.add('on');
    coach.buttons('');
    if (s.keys) {
      coach.show('follow');
      coach.badge(s.kind === 'drill' ? translateText("follow_up", { v0: cname(s.corner), v1: slowOn(s) ? ` ${translateText("slow_motion_2")}` : '' }) : '');
      coach.caption('', '');
      coach.clearStrip();
      coach.slow(1);
      coach.cue(null);
    } else coach.hide();
  }

  // ---------------- 시범 주행
  function startDemo(s) {
    phase = 'demo';
    panel.classList.remove('on');
    const P = cornerPlan(game, SPOT.demo, 330);
    demo = createDemo(game, P, coach, () => placeRolling(P.i0, 0.95));
    demo.start();
    // 시범 조작 (2026-11-15, 아카데미와 같은 엔진): ⏸ 멈춤/▶ 계속(Space·P) · ↺ 처음부터(R) · 🐢 천천히/보통
    coach.buttons(`${demoButtonsHtml(keybinds.main('respawn'))}<button class="gm-btn small" data-t="demoSkip">${returnTo != null ? translateText("back_4") : translateText("skip_3")}</button>`);
  }
  function demoDone(skipped) {
    const sum = !skipped && demo && demo.summaryHtml ? demo.summaryHtml() : '';
    stopAuto();
    coach.hide();
    const s = STEPS[cur];
    if (!skipped) doneSet.add(s.id);
    if (sum.includes('<li')) return showDemoSummary(s, sum);
    if (returnTo != null) {
      cur = returnTo;
      returnTo = null;
      return showCard();
    }
    if (skipped) return next();
    phase = 'success';
    waitT = 1.4;
    burst.querySelector('.tx').textContent = s.after || translateText("demo_complete");
    burst.querySelector('.sub').textContent = translateText("try_it_yourself_this_time");
    burst.classList.remove('on');
    void burst.offsetWidth;
    burst.classList.add('on');
    chime(true);
  }
  /** 요점 카드: 방금 시범의 자막들을 순서대로 → [다시 보기] / [따라 하기 ›] (2026-11-15) */
  function showDemoSummary(s, sum) {
    cardFrame(s, translateText("pilot_points", { v0: cur + 1, v1: STEPS.length }));
    phase = 'report'; // 성적표처럼: Enter = 따라 하기, ↺ = 다시 보기
    $('.tut-card').classList.remove('tdr');
    $('.tut-card').classList.add('td-sumcard');
    $('.tut-card h2').textContent = translateText("the_pilot_point");
    $('.tut-card .tut-body').innerHTML = `<p class="td-sum-lead">${translateText("this_is_the_order_i_just")}</p>${sum}
      <div class="tdr-btns"><button class="gm-btn" data-t="demoAgain">${translateText("replay")}</button><span class="sp"></span><button class="gm-btn primary" data-t="sumNext">${returnTo != null ? translateText("back_4") : translateText("follow_2")}${onTouch() ? '' : ' <kbd>Enter</kbd>'}</button></div>`;
    $('.tut-card .tut-btns').style.display = 'none';
    chime(true);
    openCard($('.tut-card [data-t="sumNext"]'));
  }
  function watchDemo() {
    const j = STEPS.findIndex((x) => x.kind === 'demo');
    if (j < 0) return;
    uiSound('select');
    if (STEPS[cur].kind !== 'demo') returnTo = cur;
    cur = j;
    startLive();
  }

  // ---------------- 따라 하기 성적표
  function showReport() {
    const s = STEPS[cur];
    const res = drill.result();
    if (res.pass) doneSet.add(s.id);
    else fails++;
    lastReason = '';
    const P = st.P;
    cardFrame(s, translateText("transcript", { v0: cur + 1, v1: STEPS.length }));
    phase = 'report';
    const stars = res.rows.filter((r) => r.ok === 'ok').length;
    $('.tut-card h2').textContent = res.respawn ? translateText("you_left_the_track") : stars === 4 ? translateText("perfect_a_real_racer") : res.pass ? translateText("well_done") : stars >= 2 ? translateText("almost_everything_is_here") : translateText("okay_one_more_time");
    const worst = res.rows.find((r) => r.ok === 'bad') || res.rows.find((r) => r.ok === 'meh');
    const tip = res.respawn ? translateText("try_breaking_the_brakes_earlier") : worst ? translateText("next_time_only_this", { v0: worst.text }) : translateText("just_like_this_feeling_even_in");
    const slow = slowOn(s);
    $('.tut-card .tut-body').innerHTML = `
      <div class="tdr-stars">${designB ? designIcon('star','',17) + ' ' + stars + '/4' : [0, 1, 2, 3].map((j) => `<i class="${j < stars ? 'on' : ''}" style="animation-delay:${0.15 * j}s">★</i>`).join('')}</div>
      <div class="tdr-rows">${res.rows.map((r) => `<div class="tdr-row ${r.ok}"><span class="ic">${r.ok === 'ok' ? '✓' : r.ok === 'meh' ? '△' : '✗'}</span><b>${esc(r.title)}</b><span>${r.text}</span></div>`).join('')}</div>
      <div class="tdr-tip">${designIcon('bulb','💡',16)} ${tip}${res.slow ? ` ${translateText("i_ran_slowly_2")}` : ''}</div>
      <div class="tdr-btns">
        <button class="gm-btn ${res.pass ? '' : 'primary'}" data-t="again">${translateText("try_again_2")}</button>
        <button class="gm-btn" data-t="demo">${translateText("demonstration_replay")}</button>
        <button class="gm-btn" data-t="slowTog">${slow ? translateText("at_real_speed") : translateText("try_it_slowly")}</button>
        <span class="sp"></span>
        <button class="gm-btn ${res.pass ? 'primary' : ''}" data-t="next">${translateText("next_5")}</button>
      </div>
      ${!res.pass && fails >= 2 ? `<p class="tut-tip">${translateText("if_it_s_difficult")} <b>${translateText("next_5")}</b>${translateText("it_s_okay_to_move_on")}</p>` : ''}`;
    $('.tut-card .tut-btns').style.display = 'none';
    $('.tut-card').classList.add('tdr');
    void P;
    chime(res.pass);
    openCard($(`.tut-card [data-t="${res.pass ? 'next' : 'again'}"]`));
  }

  function renderPanel() {
    const s = STEPS[cur];
    // 왼쪽 위 기록판(#topLeft) 바로 아래에 놓음 (기록판 크기가 바뀌어도 겹치지 않게)
    const tl = document.getElementById('topLeft');
    const r = tl && tl.getBoundingClientRect();
    if (r && r.height && innerWidth > 720) panel.style.top = `${Math.round(Math.min(innerHeight * 0.45, r.bottom + 14))}px`;
    $('.tut-panel .tut-chip').textContent = translateText("mission", { v0: cur + 1, v1: STEPS.length });
    $('.tut-panel .tut-pt').innerHTML = `${legacyIcon(esc(s.ic), 'target', 16)} ${esc(s.chip)}`;
    $('.tut-panel .tut-pb').innerHTML = s.task ? s.task() : '';
    $('.tut-panel [data-t="retry"] .k').innerHTML = K('restart');
    $('.tut-panel [data-t="card"]').style.display = s.card ? '' : 'none';
    panel.classList.toggle('tdc', s.kind === 'drill');
    $('.tut-panel [data-t="demo"]').style.display = s.kind === 'drill' ? '' : 'none';
    const sb = $('.tut-panel [data-t="slow"]');
    sb.style.display = s.slowable ? '' : 'none';
    sb.textContent = slowOn(s) ? translateText("slow_motion_on") : translateText("slow_motion");
    sb.classList.toggle('primary', slowOn(s));
    renderGoals();
    setHint(s.hard && fails >= 2 ? translateText("if_it_s_difficult_it_s") : '');
  }
  function renderGoals() {
    const s = STEPS[cur];
    const prog = s.kind === 'drill' && drill ? drillProg() : s.progress ? s.progress(st) : [];
    const bar = s.bar ? s.bar(st) : null;
    if (s.goals?.length === 1 && bar != null) prog[0] = bar >= 1;
    $('.tut-panel .tut-goals').innerHTML = (s.goals || [])
      .map((g, j) => `<div class="g ${prog[j] ? 'ok' : ''}"><i>${prog[j] ? '✓' : ''}</i><span>${esc(g)}</span></div>`)
      .join('') + (bar != null ? `<div class="tut-bar"><b style="width:${Math.round(bar * 100)}%"></b></div>` : '') + (s.gauge && phase !== 'card' ? s.gauge(st) : '');
  }
  function drillProg() {
    const R = drill.R, P = st.P;
    return [R.outLat != null && R.outLat <= Math.max(P.outLine, -P.hw * 0.25) + 1.5, R.brakeD != null, !!R.apex, R.gasDelay != null && R.gasDelay < 1.2];
  }
  function setHint(t, bad, html) {
    const h = $('.tut-panel .tut-hint');
    if (html) h.innerHTML = t || '';
    else h.textContent = t || '';
    h.classList.toggle('on', !!t);
    h.classList.toggle('bad', !!bad);
  }

  function success() {
    const s = STEPS[cur];
    doneSet.add(s.id);
    phase = 'success';
    waitT = 1.6;
    setTS(1);
    coach.cue(null);
    renderGoals();
    burst.querySelector('.tx').textContent = (st && st.after) || s.after || translateText("success");
    burst.querySelector('.sub').textContent = translateText("well_done");
    burst.classList.remove('on');
    void burst.offsetWidth;
    burst.classList.add('on');
    chime(true);
  }
  function fail(reason) {
    fails++;
    lastReason = reason;
    phase = 'fail';
    waitT = 1.6;
    setTS(1);
    const s = STEPS[cur];
    const extra = s.hint && fails >= 1 ? ` <br>💡 ${s.hint(fails)}` : '';
    const skipTip = fails >= 3 ? ` ${translateText("if_you_re_having_trouble_it")}` : '';
    setHint(`✗ ${esc(reason)}${skipTip}${extra}<br><small>${translateText("let_s_go_back_to_that")}</small>`, true, true);
    chime(false);
  }

  function next() {
    burst.classList.remove('on');
    stopAuto();
    if (cur >= STEPS.length - 1) return finish();
    cur++;
    const s = STEPS[cur];
    if (s.card) showCard();
    else startLive();
  }
  function prev() {
    if (cur <= 0) return;
    cur--;
    showCard();
  }
  function retry() {
    if (phase === 'demo') return uiSound('back'), startLive();
    if (phase !== 'live' && phase !== 'fail' && phase !== 'report') return;
    uiSound('back');
    retrying = true;
    startLive();
  }
  function skip() {
    uiSound('back');
    if (STEPS[cur].info) return quit();
    if (phase === 'demo') return demoDone(true);
    next();
  }
  function finish() {
    try {
      localStorage.setItem(TUT_KEY, 'done');
    } catch {}
    goTo('home');
  }
  async function quit() {
    try {
      localStorage.setItem(TUT_KEY, localStorage.getItem(TUT_KEY) || 'asked');
    } catch {}
    end();
  }
  /** 튜토리얼을 닫고 자유 주행으로 */
  function end() {
    ended = true;
    stopAuto();
    root.remove();
    pause(false);
    window.removeEventListener('keydown', onKey, true);
    pad.setActionFilter(null);
    if (typeof offTouch === 'function') offTouch();
  }
  function goTo(where) {
    const carId = game.carId || 'f1';
    stopAuto();
    if (['race', 'time', 'free', 'home', 'academy'].includes(where)) {
      try {
        localStorage.setItem(TUT_KEY, 'done');
      } catch {}
    }
    if (where === 'race') { settings.set('racingLine', true); settings.set('gearbox', 'auto'); }
    setLast({ map: where === 'race' ? 'starter' : 'gp', car: where === 'race' ? 'f1' : carId });
    const url =
      where === 'boat' ? raceUrl('sea', carId, { tutorial: 'boat', tret: STEPS[cur + 1] ? STEPS[cur + 1].id : 'accel' })
      : where === 'gp' ? raceUrl('gp', carId, { tutorial: 1, tstep: params.get('tret') || 'accel' })
      : where === 'race' || where === 'time' ? raceUrl(where === 'race' ? 'starter' : 'gp', where === 'race' ? 'f1' : carId, { mode: where, botLevel: where === 'race' ? 'easy' : null, bots: where === 'race' ? 3 : 0, rookie: where === 'race' ? 1 : null, intro: 0 })
      : where === 'free' ? raceUrl('gp', carId)
      : where === 'academy' ? homeUrl('academy') // 드라이빙 아카데미 (2026-11-12)
      : homeUrl();
    location.href = url;
  }

  // ------------------------------------------------------------------ 매 프레임
  let last = performance.now();
  function update(dt) {
    if (ended) return;
    hookEvents();
    const s = STEPS[cur];
    if (game.menu && game.menu.isOpen && s.id !== 'menu') return; // 메뉴가 열려 있으면 기다림
    // Esc 메뉴의 "다시 시작" 등으로 레이스가 처음으로 돌아가면 이 미션 자리로 다시 옮김
    if ((phase === 'live' || phase === 'demo') && s.id !== 'start' && race.phase === 'countdown') return startLive();
    if (phase === 'demo') {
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
    if (phase === 'live') {
      // 순간이동 직후에는 차의 코스 위치(trackInfo)가 아직 옛 자리라서 잠깐(0.25초) 판정을 쉼
      st._age = (st._age || 0) + dt;
      if (s.keys) {
        coach.keys(car.thr, car.brk, car.steerIn, dt);
        // 기초 연습은 미션의 목표 속도만 표시 (도로 권장 속도와 혼동하지 않게).
        const target = s.id === 'gas' ? 100 / 3.6 : s.id === 'stop' ? (st.g0 ? 80 : 50) / 3.6 : s.id === 'accel' ? 150 / 3.6 : (s.id === 'line' || s.kind === 'drill') && car.trackInfo && line ? coachSpeed(car, track, idxNow()) : null;
        coach.pedals(car.thr, car.brk, car.speed, target, s.id === 'gas' || s.id === 'accel' || (s.id === 'stop' && !!st.g0));
      }
      if (st._age < 0.25 || !car.trackInfo) {
        // 자리 이동 직후 누른 복귀도 인정: 이벤트를 버리면 이미 복귀했는데 미션이 멈춰요.
        if (s.id === 'respawn' && st.keyed && seen.includes('respawn')) { seen.length = 0; success(); return; }
        seen.length = 0;
        return;
      }
      let r = null;
      // 막힘 감지: 연습 자리(i0)가 있는 미션에서 6초 동안 앞으로 못 가면 (벽에 박힘·거꾸로) 다시
      if (st.i0 != null) {
        const d = fwd(st.i0, idxNow());
        const dd = d < track.length / 2 ? d : 0;
        if (st._far == null || dd > st._far + 5) (st._far = dd), (st._stuck = 0);
        else st._stuck = (st._stuck || 0) + dt;
        if (st._stuck > 6) r = translateText("fail_i_stopped_i_ll_do");
      }
      // 도로 밖에 오래 있으면 자동으로 연습 자리로 (복귀 미션은 빼고)
      if (!st.noOffFail && car.offK > 0.85 && car.grounded && car.mode !== 'boat' && car.mode !== 'fly' && !car.flying) st._off = (st._off || 0) + dt;
      else st._off = Math.max(0, (st._off || 0) - dt * 2);
      if (!r && st._off > 3) r = translateText("fail_i_ve_been_on_the");
      try {
        if (!r) r = s.kind === 'drill' ? drillUpdate(dt, s) : s.update(dt, st);
      } catch (e) {
        console.warn(translateText("tutorial_judgment_error"), e);
      }
      // 따라 하기에서 도로 밖·멈춤으로 끝나면 그냥 다시 하지 않고 성적표로 (무엇이 문제였는지 알려 줌)
      if (s.kind === 'drill' && drill && r && r.startsWith('fail:')) {
        drill.R.respawn = true;
        r = 'report';
      }
      // 🐢 천천히 (따라 하기는 코너 근처만, 다른 미션은 내내)
      if (s.slowable && s.kind !== 'drill') {
        const want = slowOn(s) ? 0.6 : 1;
        setTS(ts + (want - ts) * Math.min(1, dt * 5));
      }
      renderGoals();
      seen.length = 0;
      if (r === 'done') success();
      else if (r === 'report') showReport();
      else if (r && r.startsWith('fail:')) fail(r.slice(5));
    } else if (phase === 'success' || phase === 'fail') {
      if (phase === 'fail') seen.length = 0;
      waitT -= dt;
      if (waitT <= 0) {
        if (phase === 'success') next();
        else startLive();
      }
    }
  }
  /** 따라 하기: 판정 + 순간마다 짧은 신호 글자 + 다음 키 깜빡임 + 코너 근처 슬로 모션 */
  function drillUpdate(dt, s) {
    const P = st.P;
    const m = P.dist(idxNow());
    const mo = P.momentAt(m);
    if (mo.id !== st._mo) {
      st._mo = mo.id;
      const [t, sub] = momentText(P, mo.id, true);
      coach.caption(t, sub, mo.id);
      coach.strip(mo.id);
      coach.cue({ straight: 'throttle', approach: null, brake: 'brake', turn: P.turnKey, apex: null, gas: 'throttle', out: 'throttle' }[mo.id]);
    }
    const slowZone = slowOn(s) && m > P.dB - 120 && m < P.dX + 20;
    const want = slowZone ? 0.5 : 1;
    setTS(ts + (want - ts) * Math.min(1, dt * 5));
    coach.slow(ts);
    const r = drill.step(dt, seen);
    if (r === 'end') return 'report';
    return null;
  }
  function loop(now) {
    if (ended) return;
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    update(dt);
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);

  // ------------------------------------------------------------------ 입력
  function onKey(e) {
    if (ended || document.querySelector('.gm-confirm')) return;
    if (game.menu && game.menu.isOpen) return;
    const acts = actionsFor(e.code);
    if (phase === 'card' || phase === 'report') {
      if (e.code === 'Escape') return; // 메뉴는 그대로
      if (e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Space') {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (document.activeElement && document.activeElement.matches('.ac-short-summary')) return document.activeElement.click();
        if (document.activeElement && document.activeElement.closest && document.activeElement.closest('.tut-card button') && e.code !== 'Space') {
          document.activeElement.click();
          return;
        }
        const go = phase === 'report' ? $('.tut-card .tdr-btns .primary') : $('.tut-card [data-t="go"]');
        go && go.click();
        return;
      }
      if (e.code === 'ArrowLeft' || e.code === 'ArrowRight' || e.code === 'ArrowUp' || e.code === 'ArrowDown' || e.code === 'Tab') {
        e.preventDefault();
        e.stopImmediatePropagation();
        const bs = [...root.querySelectorAll('.tut-card button, .tut-card .ac-short-summary')].filter((b) => b.offsetParent !== null);
        const i = bs.indexOf(document.activeElement);
        const j = (i + (e.code === 'ArrowLeft' || e.code === 'ArrowUp' || (e.code === 'Tab' && e.shiftKey) ? -1 : 1) + bs.length) % bs.length;
        bs[j] && bs[j].focus({ preventScroll: true });
        uiSound('move');
        return;
      }
      // 카드가 떠 있을 때는 운전 키를 게임에 안 보냄
      if (acts.length) e.stopImmediatePropagation();
      return;
    }
    // 시범 주행 중: "처음부터 다시" 키 = 시범 처음부터, 다른 운전 키는 게임에 안 보냄 (메뉴는 그대로)
    if (phase === 'demo') {
      // Space·P = 멈춤/계속, Enter = (멈춰 있으면) 계속, R(복귀 키) = 처음부터 (Enter는 이제 '계속'이라 처음부터로 안 씀)
      if (demo && (e.code === 'Enter' || e.code === 'NumpadEnter') && !demo.paused) {
        e.preventDefault();
        e.stopImmediatePropagation();
        return;
      }
      if (acts.includes('respawn') || (acts.includes('restart') && !(e.code === 'Enter' || e.code === 'NumpadEnter'))) {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (!e.repeat) retry();
        return;
      }
      if (demo && (e.code === 'Space' || e.code === 'KeyP' || ((e.code === 'Enter' || e.code === 'NumpadEnter') && demo.paused))) {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (e.repeat) return;
        uiSound(demo.paused ? 'select' : 'move');
        if (e.code === 'Enter' || e.code === 'NumpadEnter') demo.resume();
        else demo.toggle();
        return;
      }
      if (acts.length && !acts.includes('menu') && !acts.includes('sound')) e.stopImmediatePropagation();
      return;
    }
    // 달리는 중: "처음부터 다시" 키 = 이 미션 다시, "다음 맵" 키 = 막음 (튜토리얼이 끊기지 않게)
    if (acts.includes('restart')) {
      e.preventDefault();
      e.stopImmediatePropagation();
      retry();
      return;
    }
    if (acts.includes('map')) {
      e.stopImmediatePropagation();
      setHint(translateText("you_can_t_change_the_map_2"));
      return;
    }
    if (acts.includes('respawn') && st) st.keyed = true;
  }
  window.addEventListener('keydown', onKey, true);
  // 게임패드 버튼도 키와 똑같이: "처음부터 다시" = 이 미션 다시, "다음 맵" = 막음, 복귀 = 기록
  pad.setActionFilter((id) => {
    if (ended || phase === 'card' || phase === 'report') return true;
    if (id === 'restart') return retry(), false;
    if (id === 'map') return setHint(translateText("you_can_t_change_the_map_2")), false;
    if (phase === 'demo' && demo && id === 'climb') return uiSound('select'), demo.toggle(), false; // 패드 A = 멈춤/계속
    if (phase === 'demo' && demo && id === 'respawn') return retry(), false; // 패드 Y = 처음부터
    if (phase === 'demo' && demo && id === 'booster') return uiSound('move'), (demo.speed = demo.speed === 'slow' ? 'normal' : 'slow'), false; // 패드 X = 천천히/보통
    if (phase === 'demo') return id === 'menu';
    if (id === 'respawn' && st) st.keyed = true;
    return true;
  });
  // 터치 ↺ 복귀 버튼도 기록
  var offTouch = touch.onAction((id) => {
    if (!ended && phase !== 'card' && id === 'respawn' && st) st.keyed = true;
  });

  root.addEventListener('click', (e) => {
    const g = e.target.closest('[data-goto]');
    if (g) {
      uiSound('select');
      return goTo(g.dataset.goto);
    }
    const b = e.target.closest('[data-t]');
    if (!b) return;
    const t = b.dataset.t;
    b.blur();
    const s = STEPS[cur];
    if (t === 'go') {
      uiSound('select');
      if (s.onGo) return s.onGo();
      if (s.info) next();
      else startLive();
    } else if (t === 'prev') (uiSound('back'), prev());
    else if (t === 'skip') skip();
    else if (t === 'quit') quit();
    else if (t === 'retry' || t === 'again' || t === 'demoAgain') retry();
    else if (t === 'card') showCard();
    else if (t === 'demo') watchDemo();
    else if (t === 'demoSkip') (uiSound('back'), demoDone(true));
    else if (t === 'demoGo') (uiSound('select'), demo && demo.resume());
    else if (t === 'demoPause') (uiSound('move'), demo && demo.toggle());
    else if (t === 'demoSpeed') (uiSound('move'), demo && (demo.speed = demo.speed === 'slow' ? 'normal' : 'slow'));
    else if (t === 'sumNext') {
      uiSound('select');
      if (returnTo != null) {
        cur = returnTo;
        returnTo = null;
        showCard();
      } else next();
    }
    else if (t === 'next') (uiSound('select'), next());
    else if (t === 'slow' || t === 'slowTog') {
      uiSound('move');
      slowPref[s.id] = !slowOn(s);
      if (t === 'slowTog') retry();
      else {
        if (drill) drill.R.slow = drill.R.slow || slowPref[s.id];
        renderPanel();
        if (s.kind === 'drill') coach.badge(translateText("follow_up", { v0: cname(s.corner), v1: slowOn(s) ? ` ${translateText("slow_motion_2")}` : '' }));
      }
    }
  });

  // ------------------------------------------------------------------ 소리 (성공 딩동 / 실패 뚱)
  let ctx = null;
  function chime(ok) {
    try {
      const v = settings.get('muted') ? 0 : settings.get('masterVol') * settings.get('fxVol');
      if (v <= 0.001) return;
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ctx = ctx || new AC();
      if (ctx.state === 'suspended') ctx.resume();
      const t0 = ctx.currentTime;
      const notes = ok ? [784, 988, 1319] : [330, 262];
      notes.forEach((f, j) => {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.type = ok ? 'triangle' : 'sine';
        o.frequency.value = f;
        const t = t0 + j * (ok ? 0.09 : 0.12);
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(0.09 * v, t + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0005, t + (ok ? 0.35 : 0.25));
        o.connect(g).connect(ctx.destination);
        o.start(t);
        o.stop(t + 0.4);
      });
    } catch {}
  }

  // 키를 바꾸면 안내 글자도 바뀜
  keybinds.onChange(() => {
    if (phase === 'card') showCard();
    else if (phase === 'live') renderPanel();
    coach.labels();
  });

  game.tutorial = {
    el: root,
    steps: STEPS.map((x) => x.id),
    spots: SPOT,
    get step() {
      return STEPS[cur] && STEPS[cur].id;
    },
    get phase() {
      return phase;
    },
    get state() {
      return st;
    },
    /** 테스트용: 창이 숨겨져 rAF가 멈췄을 때 직접 판정을 돌림 */
    update,
    go(id) {
      const j = STEPS.findIndex((x) => x.id === id);
      if (j < 0) return false;
      cur = j;
      returnTo = null;
      STEPS[cur].card ? showCard() : startLive();
      return true;
    },
    start: () => startLive(),
    next,
    end,
    skip,
    retry,
    watchDemo,
    placeRolling,
    /** 테스트용: 따라 하기 판정 중간 값 · 시범 진행 */
    get drill() {
      return drill;
    },
    get demo() {
      return demo;
    },
    coach,
  };
  showCard();
  return game.tutorial;
}

