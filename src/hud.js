import { t as translateText, displayCarName, displayMessage, getLanguage, formatGridSubtitle, formatPosition, formatTime } from './i18n.js';
import { designB, designIcon, icon, iconLabel, iconMessage } from './ui/icons.js';
import { keybinds } from './keybinds.js';
import { playUiSfx } from './uiSfx.js';
import { touchWanted } from './touch.js';
import { pad as gamepad, padKbd } from './gamepad.js';
import { metaResultsHtml, playMetaCelebration } from './metaUI.js';
import { prepareRewards, rewardBandHtml, levelUpHtml, rewardDetailsHtml, mountRewards } from './rewardBand.js'; // 결과 화면 보상 띠·레벨 업 카드 (rewards1, 2026-11-15)
// 화면 위 정보 표시 (랩, 시간, 속도, 미니맵, 안내 문구)
import { academy, licenseChip } from './academyStore.js'; // 결과 화면 라이선스 배지 (드라이빙 아카데미, 2026-11-12)
import { enterView, reducedMotion } from './viewFx.js';
function resultNotice(html, itemRace) {
  if (!html) return html;
  const rivals = /^(봇과|온라인 상대와) 함께 달린 기록은 내 기록·고스트(·온라인 순위표)?에 안 남아요$/.exec(html);
  if (itemRace && rivals) return translateText('power_up_race_records_do_not');
  if (getLanguage() === 'ko') return html;
  if (rivals) return translateText(rivals[2] ? 'no_rival_records_online' : 'no_rival_records');
  const fixedNotices = {
    '🌐 온라인 순위표에 올리는 중…': 'online_sending',
    '🌐 홈 오른쪽 위 👤에서 이름과 비밀번호 4자리를 정하면 온라인 순위표에 올라가요': 'online_pin_needed',
    '🌐 온라인 순위표에 못 올렸어요 (인터넷 확인)': 'online_upload_error',
    '🧪 새 운전 감각(시험)': 'new_driving_trial',
  };
  if (Object.hasOwn(fixedNotices, html)) return translateText(fixedNotices[html]);
  return html
    .replace(/^🌐 온라인 순위표에 올렸어요 · 이 맵 /, () => translateText('online_posted'))
    .replace(/^🌐 순정 기록을 올렸어요/, () => translateText('online_posted_stock'))
    .replace(/^🌐 온라인 내 최고 /, () => translateText('online_personal_best'))
    .replace(/ · 내 최고 /g, ' · Personal Best ')
    .replace(/(?:\(이 맵 |이 맵 )(?=<b>)/g, m => m.startsWith('(') ? '(Track ' : 'Track ')
    .replace(/ · 순정만 /g, ' · Stock ')
    .replace(/ · 🔧 조립 기록/g, ' · 🔧 Custom Build')
    .replace(/<b>(\d+)위<\/b>\s*\/\s*(\d+)명/g, '<b>#$1</b> / $2 drivers');
}

const $ = (id) => document.getElementById(id);
// 표시 값이 같으면 DOM을 다시 만들지 않음. 다른 코드가 바꾼 값도 실제 DOM으로 확인.
const writeText = (node, value) => { value = String(value); if (node.textContent !== value) node.textContent = value; };
const writeClass = (node, name, on) => { on = !!on; if (node.classList.contains(name) !== on) node.classList.toggle(name, on); };
const styleValues = new WeakMap();
const writeStyle = (node, key, value) => {
  value = String(value);
  let values = styleValues.get(node);
  if (!values) styleValues.set(node, (values = Object.create(null)));
  let saved = values[key];
  const current = node.style[key];
  // CSS가 색을 rgb나 소수 자리로 정규화해도 같은 입력은 다시 쓰지 않음.
  // 다른 코드가 값을 바꾸면 실제 속성 비교로 알아채 다시 적용한다.
  if (saved && saved.value === value && saved.actual === current) return;
  if (current !== value) node.style[key] = value;
  if (!saved) saved = values[key] = {};
  saved.value = value; saved.actual = node.style[key];
};


export const fmtTime = formatTime;

/** 결과표 순위 줄들 (rows = raceSystem.results) */
function standRows(rows) {
  const esc = (x) => String(x ?? '').replace(/</g, '&lt;');
  const lead = rows[0].total;
  return (
    `<tr class="hd"><td>${translateText("ranking")}</td><td>${translateText("name")}</td><td>${translateText("best_lap_3")}</td><td>${translateText("record")}</td></tr>` +
    rows
      .map((r, i) => {
        const time = i === 0 ? fmtTime(r.total) : `+${(r.total - lead).toFixed(3)}`;
        return `<tr class="${r.isPlayer ? 'me' : ''}"><td>${r.pos}</td><td class="nm"><i style="background:${esc(r.color)}"></i>${esc(r.name)}<small>${esc(displayCarName(r.carName || ''))}</small></td><td>${r.bestLap ? fmtTime(r.bestLap) : '-'}</td><td>${r.projected ? `<span class="proj" title="${translateText("still_running_prospect_record")}">≈${time}</span>` : time}</td></tr>`;
      })
      .join('')
  );
}

/** 시상대 (1·2·3위): rows = [{ name, color, carName, sub }] (1위부터) */
/** 코너 분석 (cornerReport.summary): 개선할 코너 TOP 3 + 한 줄 팁, 코너마다 기준 대비 ± */
function cornerHtml(c) {
  if (!c || !c.rows || !c.rows.length) return '';
  const esc = (x) => String(x ?? '').replace(/</g, '&lt;');
  const sgn = (d) => (d >= 0 ? '+' : '−') + Math.abs(d).toFixed(2);
  const refName = c.refKind === 'bot' ? translateText("the_fastest_bot") : c.refKind === 'me' ? translateText("my_old_best") : '';
  const top = c.top.length
    ? c.top.slice(0, 2).map((r) => `<div class="ct"><b>T${esc(r.num)}</b>${r.delta != null && r.delta > 0 ? `<span class="lost">${translateText("seconds", { v0: sgn(r.delta) })}</span>` : ''}<span class="tip">${esc(r.tip.text)}</span></div>`).join('')
      : `<div class="ct ok">${translateText("all_corners_are_neat")}</div>`;
  const chips = c.rows
    .map((r) => {
      const cls = r.delta == null ? '' : r.delta > 0.05 ? ' slow' : r.delta < -0.02 ? ' fast' : '';
      return `<span class="cc${cls}" title="${esc(r.tip.text)}">T${esc(r.num)}${r.delta != null ? ` ${sgn(r.delta)}` : ''}</span>`;
    })
    .join('');
  return `<section class="cana res-corners" id="resultCorners" aria-labelledby="resultCornersTitle" hidden><div class="corner-head"><div class="hd" id="resultCornersTitle">${translateText("corner_analysis", { v0: refName ? ` <small>${translateText("criteria", { v0: refName, v1: c.lost > 0.05 ? ` ${translateText("total_seconds_are_slow", { v0: c.lost.toFixed(2) })}` : '' })}</small>` : '' })}</div><button class="gm-btn sub corner-close" data-res="corners-close">${translateText("close")}</button></div>
    <div class="ctop">${top}</div><details class="res-detail"><summary>${translateText("detailed_records_for_each_corner")}</summary><div class="cchips">${chips}</div></details></section>`;
}

function podiumHtml(rows, cls = '') {
  const esc = (x) => String(x ?? '').replace(/</g, '&lt;');
  if (!rows || rows.length < 2) return '';
  const order = [1, 0, 2].filter((i) => rows[i]); // 2위 · 1위 · 3위 순서로 놓음
  return `<div class="podium ${cls}">${order
    .map((i) => {
      const r = rows[i];
      return `<div class="pd p${i + 1}${r.isPlayer ? ' me' : ''}"><div class="who"><i style="background:${esc(r.color)}"></i>${esc(r.name)}</div><small>${esc(r.sub || displayCarName(r.carName || ''))}</small><div class="blk">${i + 1}</div></div>`;
    })
    .join('')}</div>`;
}
/** 챔피언십 순위표: table = [{ pos, name, color, points, gained, isPlayer, wins }] */
function champHtml(c) {
  const esc = (x) => String(x ?? '').replace(/</g, '&lt;');
  const dots = c.maps
    .map((m, i) => `<span class="${i < c.no ? 'done' : ''}${i === c.no - 1 ? ' now' : ''}">${esc(m)}</span>`)
    .join('');
  return `<div class="champ"><div class="ct">${translateText("season", { v0: c.final ? translateText("final_ranking") : translateText("after_match_ranking", { v0: c.no, v1: c.total }) })}</div><div class="cmaps">${dots}</div>
    <table class="cst"><tr class="hd"><td>${translateText("ranking")}</td><td>${translateText("name")}</td><td>${translateText("this_match")}</td><td>${translateText("sum")}</td></tr>${c.table
      .map((r) => `<tr class="${r.isPlayer ? 'me' : ''}"><td>${r.pos}</td><td class="nm"><i style="background:${esc(r.color)}"></i>${esc(r.name)}${r.wins ? ` <small>🏆×${r.wins}</small>` : ''}</td><td class="gain">${r.gained ? '+' + r.gained : '-'}</td><td><b>${r.points}</b></td></tr>`)
      .join('')}</table><p class="res-rule">${translateText("1st_to_8th_place_25_18")}<br>${translateText("if_you_tie_the_score_you")}</p></div>`;
}
/** 꽃가루 (우승·시즌 우승) */
function confetti(box, n = 70) {
  const cols = ['#ffd23a', '#ff5a6e', '#5cff8a', '#4fc3ff', '#c98bff', '#ffffff'];
  const wrap = document.createElement('div');
  wrap.className = 'confetti';
  for (let i = 0; i < n; i++) {
    const p = document.createElement('i');
    p.style.left = `${Math.random() * 100}%`;
    p.style.background = cols[i % cols.length];
    p.style.animationDelay = `${Math.random() * 1.6}s`;
    p.style.animationDuration = `${2.4 + Math.random() * 2}s`;
    p.style.setProperty('--dx', `${(Math.random() - 0.5) * 160}px`);
    p.style.setProperty('--rot', `${Math.random() * 900 - 450}deg`);
    wrap.appendChild(p);
  }
  box.appendChild(wrap);
  setTimeout(() => wrap.remove(), 6200);
}

// 믹서의 효과음 버스를 사용하므로 음소거·전체/효과음 크기가 실시간으로 적용됨.
let stopRecordCue, stopLevelCue;
const reducedResultsMotion = reducedMotion;
function stopRecordSound() {
  stopRecordCue?.();
  stopLevelCue?.();
  stopRecordCue = stopLevelCue = undefined;
}
function recordCelebration(box, full) {
  stopRecordSound();
  if (!reducedResultsMotion()) {
    const particles = document.createElement('div');
    particles.className = 'record-particles';
    particles.setAttribute('aria-hidden', 'true');
    particles.innerHTML = Array.from({ length: full ? 30 : 10 }, (_, i) => '<i style="--x:' + (i * 37 % 100) + '%;--dx:' + ((i % 7 - 3) * 22) + 'px;--delay:' + (i % 5 * .08) + 's;--turn:' + (i * 43) + 'deg"></i>').join('');
    box.appendChild(particles);
    setTimeout(() => particles.remove(), 2500);
  }
  stopRecordCue = playUiSfx(full ? 'record' : 'lap', 30);
}

export function createHud(track, mobile = false) {
  const route = new URLSearchParams(location.search);
  if (designB && !route.has('tutorial') && !route.has('academy')) {
    const labels = {
      '#modeNormal .top': 'car', '#modeAccel .top': 'bolt', '#modeBoat .top': 'boat',
      '#modeFly .top': 'plane', '#boosterBtn .top [data-i18n]': 'rocket', '#sinkWarn': 'boat',
      '#slingFlash b': 'bolt',
    };
    for (const [selector, name] of Object.entries(labels)) {
      const label = document.querySelector(selector);
      const text = iconLabel(label.textContent);
      label.replaceChildren();
      label.insertAdjacentHTML('afterbegin', icon(name, 16) + ' ');
      label.append(text);
    }
    for (const [selector, name] of Object.entries({
      '#menuBtn [aria-hidden]': 'menu', '#draftBox .sl-ico': 'wind', '#towBox .tw-ico': 'magnet',
    })) document.querySelector(selector).innerHTML = icon(name, 16);
  }
  let firstReady = false, firstComplete = false;
  try { firstReady = localStorage.getItem('gimmick.firstRun') === 'ready'; firstComplete = !!localStorage.getItem('gimmick.firstComplete'); } catch {}
  const rookie = !route.has('tutorial') && !route.has('academy') && !firstComplete && (route.get('rookie') === '1' || firstReady);
  const rookieHint = rookie ? document.createElement('div') : null;
  if (rookieHint) { rookieHint.className = 'nr-hints'; rookieHint.hidden = true; rookieHint.setAttribute('aria-live', 'polite'); document.body.appendChild(rookieHint); }
  let rookieText = '';
  const rookieKey = (id) => gamepad.usingPad() && gamepad.get(id) != null ? gamepad.html(id) : touchWanted() ? ({ throttle: translateText("throttle"), brake: translateText("brake_2"), respawn: translateText("reset") })[id] : keybinds.html(id, 1);
  function firstHints(s) {
    if (!rookieHint) return;
    if (firstComplete) { rookieHint.hidden = true; return; }
    const active = !document.getElementById('results')?.classList.contains('on');
    const show = active && (s.countdown || s.time < 24) && toastTimer <= 0 && bigTimer <= 0 && bannerTimer <= 0 && !document.querySelector('.mt-notice:not(.out)');
    rookieHint.hidden = !show;
    if (!show) return;
    const text = s.countdown ? `<b>${translateText("when_all_the_lights_go_out")}</b>${translateText("now_let_s_get_out_of")}`
      : s.time < 10 ? `<b>${translateText("learn_to_accelerate_and_steer_slowly")}</b>` + rookieKey('throttle') + ` ${translateText("acceleration_the_handle_is_briefly_tapped")}`
      : `<b>${translateText("the_color_of_the_road_is")}</b>${translateText("acceleration_acceleration")} ` + rookieKey('brake') + ` ${translateText("brake")}`;
    if (text !== rookieText) { rookieHint.innerHTML = text; rookieText = text; }
  }

  const el = {
    lap: $('lap'), time: $('time'), best: $('best'), speed: $('speed'),
    big: $('bigText'), toast: $('toast'),
    results: $('results'), speedUnit: $('speedUnit'),
    gear: $('gear'), tach: $('tach'), tachFill: $('tachFill'), tachRed: $('tachRed'), tachGreen: $('tachGreen'),
    gearMode: $('gearMode'), tireState: $('tireState'), shiftPerfect: $('shiftPerfect'),
    modes: { normal: $('modeNormal'), accel: $('modeAccel'), boat: $('modeBoat'), fly: $('modeFly') }, sinkWarn: $('sinkWarn'),
  };
  let shiftPerfectTimer = 0;
  // 구간·고스트·레이스 순위 (raceSystem·sectors·ghost)
  el.sectorRow = $('sectorRow');
  el.ghostDelta = $('ghostDelta');
  el.raceBox = $('raceBox');
  el.racePos = $('racePos');
  el.raceGaps = $('raceGaps');
  el.tower = $('tower');
  el.lapSum = $('lapSum');
  const secBoxes = [...el.sectorRow.children].map((div) => ({ div, span: div.querySelector('span') }));
  let secOn = false, ghostOn = false, raceOn = false, lastPos = 0, lapSumTimer = 0;
  let racePositionHtml, raceGapsHtml, towerHtml;
  // 2라운드: 배너(남은 바퀴·최고 랩), 순위 변화, 슬립스트림, 출발 그리드 소개
  el.banner = $('banner');
  el.posFlash = $('posFlash');
  el.draft = $('draftBox');
  el.draftLines = $('draftLines');
  el.intro = $('introBox');
  let bannerTimer = 0, draftShown = -1, introKey = '';
  const escH = (x) => String(x ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  // 속도 단위 (설정): km/h 또는 mph
  let unit = 'kmh';
  const KMH_TO_MPH = 0.621371;
  const spd = (kmh) => (unit === 'mph' ? kmh * KMH_TO_MPH : kmh);
  const unitName = () => (unit === 'mph' ? 'mph' : 'km/h');
  let bigTimer = 0, toastTimer = 0, shakeAmt = 0, persistentToast = '';
  const booster = { el: $('boosterBtn'), fill: $('boosterBtn').querySelector('.fill') };
  el.flightInfo = $('flightInfo');

  // 미니맵 준비
  const mm = $('minimap');
  const g = mm.getContext('2d');
  const xs = track.outline.map((p) => p[0]), zs = track.outline.map((p) => p[1]);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minZ = Math.min(...zs), maxZ = Math.max(...zs);
  // 코스 그림은 한 번 저장하고 차 주변만 잘라 사용한다. 북쪽 고정.
  const radius = Math.max(250, Math.min(400, Math.max(maxX-minX,maxZ-minZ)*.18));
  const scale = (mm.width-16)/(radius*2);
  const cacheScale = Math.min(scale*2,4096/Math.max(maxX-minX+40,maxZ-minZ+40));
  let centerX=0, centerZ=0, paintingCache=true;
  const toMap=(x,z)=>paintingCache ? [(maxX+20-x)*cacheScale,(maxZ+20-z)*cacheScale] :
    [mm.width/2-(x-centerX)*scale,mm.height/2-(z-centerZ)*scale];
  const trackLayer=document.createElement('canvas');
  trackLayer.width=Math.ceil((maxX-minX+40)*cacheScale);
  trackLayer.height=Math.ceil((maxZ-minZ+40)*cacheScale);
  drawTrackLayer(trackLayer.getContext('2d'));
  paintingCache=false;
  let lastMapDraw = -Infinity, pitOutline, pitPath;
  function drawPitLane() {
    const weekend = window.game?.raceWeekend, lane = weekend?.lane;
    if (!lane?.visible) return;
    if (pitOutline !== lane.outline) {
      pitOutline = lane.outline;
      pitPath = new Path2D();
      pitOutline.forEach(({x, z}, i) => i ? pitPath.lineTo(x, z) : pitPath.moveTo(x, z));
    }
    g.save();
    g.setTransform(-scale, 0, 0, -scale, mm.width / 2 + centerX * scale, mm.height / 2 + centerZ * scale);
    g.strokeStyle = 'rgba(145,220,244,.64)';
    g.lineWidth = 1.15 / scale;
    g.setLineDash([5, 4]);
    g.stroke(pitPath);
    g.restore();
    if (!weekend.guideOn || lane.distToEntry(window.game.car.trackInfo?.t ?? 0) > 170) return;
    const [a, b] = lane.entryArrow.map(p => toMap(p.x, p.z));
    g.save();
    g.translate(b[0], b[1]);
    g.rotate(Math.atan2(b[1] - a[1], b[0] - a[0]));
    g.fillStyle = '#ffcf69';
    g.strokeStyle = '#18212e';
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(5, 0);
    g.lineTo(-4, 4);
    g.lineTo(-4, -4);
    g.closePath();
    g.fill();
    g.stroke();
    g.restore();
  }
  function drawMinimap(pos,yaw,readOthers) {
    if(document.body.classList.contains('noMinimap')) return;
    if (mobile) {
      const now = performance.now();
      const hz = window.game?.net ? 20 : 30;
      if (now >= lastMapDraw && now - lastMapDraw < 1000 / hz - 1) return;
      lastMapDraw = now;
    }
    centerX=pos.x+Math.sin(yaw)*65;
    centerZ=pos.z+Math.cos(yaw)*65;
    g.clearRect(0,0,mm.width,mm.height);
    const sourceWidth=mm.width*cacheScale/scale, sourceHeight=mm.height*cacheScale/scale;
    const sourceX=(maxX+20-centerX)*cacheScale-sourceWidth/2;
    const sourceY=(maxZ+20-centerZ)*cacheScale-sourceHeight/2;
    g.drawImage(trackLayer,sourceX,sourceY,sourceWidth,sourceHeight,0,0,mm.width,mm.height);
    drawPitLane();
    drawCars(pos,yaw,readOthers());
  }
  function drawTrackLayer(g) {
    g.lineJoin = 'round';
    g.beginPath();
    track.outline.forEach(([x, z], i) => {
      const [u, v] = toMap(x, z);
      i ? g.lineTo(u, v) : g.moveTo(u, v);
    });
    g.closePath();
    if (track.pad) {
      // 테스트 맵 시험장 바닥
      const [a, b] = toMap(track.pad.x0, track.pad.z0), [c, d] = toMap(track.pad.x1, track.pad.z1);
      g.fillStyle = 'rgba(255,255,255,0.18)';
      g.fillRect(Math.min(a, c), Math.min(b, d), Math.abs(c - a), Math.abs(d - b));
    }
    g.strokeStyle = 'rgba(255,255,255,0.25)';
    g.lineWidth = 9 * cacheScale / scale;
    g.stroke();
    g.strokeStyle = 'rgba(255,255,255,0.85)';
    g.lineWidth = 3 * cacheScale / scale;
    g.stroke();
    // 다른 차원 구간 (정글 지하 세계 등, track.minimapParts가 있을 때만): 본 코스 위에 겹쳐 보이지 않게 어둡게 지우고 색 점선으로
    if (track.minimapParts)
      for (const part of track.minimapParts) {
        if (!part.pts || part.pts.length < 2) continue;
        g.beginPath();
        part.pts.forEach(([x, z], i) => {
          const [a, b] = toMap(x, z);
          i ? g.lineTo(a, b) : g.moveTo(a, b);
        });
        g.setLineDash([]);
        g.strokeStyle = 'rgba(8,10,18,0.85)';
        g.lineWidth = 6 * cacheScale / scale;
        g.stroke();
        g.setLineDash((part.dash || [5, 4]).map(n => n * cacheScale / scale));
        g.strokeStyle = part.color || '#b98cff';
        g.lineWidth = 4 * cacheScale / scale;
        g.stroke();
        g.setLineDash([]);
      }
  }
  function drawCars(pos, yaw, others) {
    // 상대 차 (봇·온라인): 차 색 점
    if (others)
      for (const o of others) {
        const [a, b] = toMap(o.x, o.z);
        g.fillStyle = '#0009';
        g.beginPath();
        g.arc(a, b, 4.2, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = o.color || '#4fc3ff';
        g.beginPath();
        g.arc(a, b, 3.2, 0, Math.PI * 2);
        g.fill();
      }
    const [u, v] = toMap(pos.x, pos.z);
    g.save();
    g.translate(u, v);
    g.rotate(Math.PI - yaw); // 맵 좌표계에 맞춘 회전 (위쪽 = +z)
    g.fillStyle = '#ff4b3a';
    g.beginPath();
    g.moveTo(0, 7);
    g.lineTo(5, -5);
    g.lineTo(-5, -5);
    g.closePath();
    g.fill();
    g.restore();
  }

  return {
    update(s) {
      const compactSectors = s.sectors && innerHeight <= 380 && innerWidth > innerHeight && touchWanted();
      firstHints(s);
      const usePad = gamepad.usingPad();
      const menuLabel = `${translateText("menu")} ` + (usePad ? gamepad.label('menu') : keybinds.label('menu'));
      const menuButton = document.getElementById('menuBtn');
      if (menuButton && menuButton.dataset.label !== menuLabel) {
        menuButton.dataset.label = menuLabel;
        menuButton.replaceChildren();
        const icon = document.createElement('span'); icon.textContent = '☰'; icon.setAttribute('aria-hidden','true');
        const key = document.createElement('kbd'); key.textContent = usePad ? gamepad.label('menu') : keybinds.label('menu');
        menuButton.append(icon, document.createTextNode(` ${translateText("menu_2")} `), key);
      }
      writeText(el.lap, s.label || `LAP ${s.lap}/${s.laps}`);
      writeText(el.time, fmtTime(s.time));
      // 내 최고 기록 = 완주 시간 (여러 바퀴면 합). 아직 없으면 이번 레이스 최고 랩
      const bestTxt = s.record ? translateText("best_time", { v0: fmtTime(s.record), v1: s.recordNote ? ` · ${s.recordNote}` : '' }) : translateText("best_lap_2", { v0: fmtTime(s.best) });
      if (bestTxt !== el.best._t) { el.best.textContent = el.best._t = bestTxt; el.best.title = bestTxt; }
      writeText(el.speed, Math.round(spd(s.speed)));
      // 속도감: 200 km/h 넘으면 숫자가 따뜻하게 빛나고, 부스터 중에는 초록빛
      const fastNow = s.speed >= 200;
      if (fastNow !== el.speed._fast) el.speed.classList.toggle('fast', (el.speed._fast = fastNow));
      const boostNow = s.form === 'spike';
      if (boostNow !== el.speed._boost) el.speed.classList.toggle('boost', (el.speed._boost = boostNow));

      // 회전수계: 0 ~ 한계 회전수. 빨간 구간 = 레드라인 이상, 초록 = 출발 구간(카운트다운 중)
      const e = s.cfg.engine;
      const top = e.limiter + 500;
      writeStyle(el.tachFill, 'width', `${Math.min(1, s.rpm / top) * 100}%`);
      writeStyle(el.tachRed, 'width', `${(1 - e.redline / top) * 100}%`);
      writeStyle(el.tachGreen, 'display', 'none'); // 예전 회전수 맞추기 출발 구간 (F1식 출발로 바뀌어 안 씀)
      writeStyle(el.tachGreen, 'left', `${((e.launchWindow[0] * e.redline) / top) * 100}%`);
      writeStyle(el.tachGreen, 'width', `${(((e.launchWindow[1] - e.launchWindow[0]) * e.redline) / top) * 100}%`);
      writeClass(el.tach, 'shiftNow', s.manual && s.gear >= 1 && s.gear < s.cfg.gears.length && s.rpm >= e.redline * e.perfectShift);
      writeClass(el.tach, 'limiter', s.limiter);
      writeText(el.gear, s.gear < 1 ? 'R' : String(s.gear));
      writeClass(el.gear, 'shifting', s.shifting);
      const gearKey = id => usePad ? gamepad.label(id) : keybinds.label(id);
      writeText(el.gearMode, s.manual ? translateText("manual_3", { v0: gearKey('shiftUp'), v1: gearKey('shiftDown') }) : translateText("auto", { v0: gearKey('gearbox') }));
      // 주행 모드 표시, 가라앉는 중 경고
      for (const name in el.modes) writeClass(el.modes[name], 'on', (s.mode || 'normal') === name);
      writeStyle(el.sinkWarn, 'opacity', s.sink > 0 ? Math.min(1, 0.4 + s.sink).toFixed(2) : 0);
      // 타이어 상태: 가장 심한 것 하나만
      const tire = s.wheelspin > 0.3 ? 'wheel_spin' : s.sliding > 0.25 ? 'slip' : s.understeer > 0.6 ? 'understeer' : '';
      writeText(el.tireState, tire && translateText(tire));
      writeStyle(el.tireState, 'color', tire === 'wheel_spin' ? '#ff9a2e' : tire === 'slip' ? '#ff4b3a' : tire ? '#ffcf3f' : '');
      if (shiftPerfectTimer > 0) {
        shiftPerfectTimer -= 1 / 60;
        if (shiftPerfectTimer <= 0) el.shiftPerfect.style.opacity = 0;
      }

      if (bigTimer > 0) {
        bigTimer -= 1 / 60;
        if (bigTimer <= 0) el.big.textContent = '';
      }
      if (lapSumTimer > 0) {
        lapSumTimer -= 1 / 60;
        if (lapSumTimer <= 0) el.lapSum.style.opacity = 0;
      }
      if (toastTimer > 0) {
        toastTimer -= 1 / 60;
        if (toastTimer <= 0) el.toast.style.opacity = 0;
      }
      const warn = s.wrongWay ? translateText("on_the_reverse") : '';
      if (warn !== persistentToast) {
        persistentToast = warn;
        if (warn) {
          el.toast.textContent = warn;
          el.toast.style.opacity = 1;
          toastTimer = 0;
        } else if (toastTimer <= 0) el.toast.style.opacity = 0;
      }
      // 큰 안내를 읽는 동안 코너 칭찬은 겹치지 않게 잠깐 숨겨요.
      const courseWarning = ['foundryToast', 'mirageToast'].some(id => Number(document.getElementById(id)?.style.opacity) > 0);
      writeClass(document.body, 'hud-message', !!persistentToast || toastTimer > 0 || bannerTimer > 0 || bigTimer > 0 || courseWarning);
      const drivingView = window.game?.camViews?.effective || 'chase';
      if (document.body.dataset.drivingView !== drivingView) document.body.dataset.drivingView = drivingView;
      drawMinimap(s.carPos, s.carYaw, s.readOthers);
      // 슬립스트림·견인 칩(#draftBox·#towBox)과 바람 줄(#draftLines)은 2026-11-12부터 src/slipFx.js가 그림 (raceSystem.update)
      if (bannerTimer > 0) {
        bannerTimer -= 1 / 60;
        if (bannerTimer <= 0) el.banner.classList.remove('on');
      }
      // 구간 기록 칸 (S1 S2 S3)
      if (s.sectors !== undefined) {
        const on = !!s.sectors;
        if (on !== secOn) el.sectorRow.classList.toggle('on', (secOn = on));
        if (on)
          s.sectors.forEach((c, i) => {
            const box = secBoxes[i];
            const txt = c.time == null ? '-' : c.time.toFixed(c.color === 'live' || compactSectors ? 1 : 3);
            if (box._t !== txt) box.span.textContent = box._t = txt;
            if (box._c !== c.color) {
              box.div.className = 'sec ' + c.color + (c.color !== 'live' && c.color !== 'none' ? ' flash' : '');
              box._c = c.color;
            }
          });
      }
      // 고스트와 시간 차이
      const gd = s.ghostDelta;
      const gOn = gd != null && isFinite(gd);
      if (gOn !== ghostOn) el.ghostDelta.classList.toggle('on', (ghostOn = gOn));
      if (gOn) {
        const txt = `<small>👻 ${s.ghostLabel || translateText("ghost")}</small>${gd < 0 ? '−' : '+'}${Math.abs(gd).toFixed(2)}`;
        if (txt !== el.ghostDelta._t) {
          el.ghostDelta.innerHTML = el.ghostDelta._t = txt;
          el.ghostDelta.style.color = gd < 0 ? '#7dff6a' : '#ff8a7e';
        }
      }

      // 부스터: 사용 중이면 남은 시간
      const on = s.form === 'spike';
      writeClass(booster.el, 'active', on);
      writeStyle(booster.fill, 'width', `${on ? Math.max(0, s.formTime / s.cfg.booster.duration) * 100 : 0}%`);
      // 비행 정보: 날고 있을 때 높이와 실속 경고
      if (s.mode === 'fly') {
        writeStyle(el.flightInfo, 'display', 'block');
        const flightLabel = (id, touchLabel, suffix) => {
          const padLabel = usePad && gamepad.label(id);
          if (!padLabel && touchWanted()) return touchLabel;
          return (padLabel || keybinds.label(id)) + suffix;
        };
        writeText(el.flightInfo, s.flying
          ? translateText("height_m", { v0: Math.max(0, s.altitude).toFixed(0), v1: s.speed / 3.6 < s.cfg.modes.fly.minSpeed ? ` ${translateText("realistic_get_down_the_rider", { v0: flightLabel('dive', translateText("with_the_descent_button"), translateText("in")) })}` : '' })
          : s.speed / 3.6 >= s.cfg.modes.fly.takeoffSpeed ? translateText("take_off_by_pressing", { v0: flightLabel('climb', translateText("click_the_rise_button"), '를') }) : translateText("acceleration_to_take_off_speed", { v0: spd(s.cfg.modes.fly.takeoffSpeed * 3.6).toFixed(0), v1: unitName() }));
      } else writeStyle(el.flightInfo, 'display', 'none');
    },
    /**
     * 레이스 순위 패널 (raceSystem.hudInfo). null이면 숨김
     * info = { pos, total, ahead: { name, gap }, behind: { name, gap }, tower: [{ pos, name, color, gap, isPlayer, finished }] }
     */
    race(info) {
      const on = !!info;
      if (on !== raceOn) el.raceBox.classList.toggle('on', (raceOn = on));
      if (!on) return;
      const position = `P${info.pos}<small>/${info.total}</small>`;
      if (position !== racePositionHtml) el.racePos.innerHTML = racePositionHtml = position;
      if (lastPos && info.pos !== lastPos) {
        el.racePos.classList.remove('up', 'down');
        void el.racePos.offsetWidth;
        el.racePos.classList.add(info.pos < lastPos ? 'up' : 'down');
        // 순위가 바뀌면 옆에 ▲2 / ▼1 이 잠깐 떴다 사라짐
        if (el.posFlash && !info.quiet) {
          const d = lastPos - info.pos;
          el.posFlash.textContent = d > 0 ? `▲${d}` : `▼${-d}`;
          el.posFlash.className = d > 0 ? 'up' : 'down';
          void el.posFlash.offsetWidth;
          el.posFlash.classList.add('go');
        }
      }
      lastPos = info.pos;
      const g = (x) => (!x ? '' : x.laps ? translateText("wrap", { v0: x.laps }) : translateText("seconds", { v0: Math.max(0, x.sec).toFixed(1) }));
      const gaps =
        (info.ahead ? `<div class="a">▲ ${escH(info.ahead.name)}${info.ahead.gap ? ` ${translateText("in_front_of", { v0: g(info.ahead.gap) })}` : ''}</div>` : `<div class="a">${translateText("leading")}</div>`) +
        (info.behind ? `<div class="b">▼ ${escH(info.behind.name)}${info.behind.gap ? ` ${translateText("after", { v0: g(info.behind.gap) })}` : ''}</div>` : '');
      // 순위가 막 바뀐 순간 계산 쪽에서 '+-0.025' 같은 값이 와도 이중 부호를 보이지 않게 해요.
      const towerGap = x => /^\+[-−]\d+(?:\.\d+)?$/.test(String(x)) ? '+0.000' : x;
      const tower = info.tower
        .map((r) => `<div class="tw${r.isPlayer ? ' me' : ''}${r.finished ? ' done' : ''}"><b>${r.pos}</b><i style="background:${escH(r.color)}"></i><span>${escH(r.name)}${r.remote ? ' 🌐' : ''}</span><em>${escH(towerGap(r.gap))}</em></div>`)
        .join('');
      if (gaps !== raceGapsHtml) el.raceGaps.innerHTML = raceGapsHtml = gaps;
      if (tower !== towerHtml) el.tower.innerHTML = towerHtml = tower;
    },
    /** 화면 위 띠 알림: 남은 바퀴·마지막 바퀴·최고 랩 (kind = 'final' | 'laps' | 'fastest' | 'champ') */
    banner(text, sub = '', kind = 'laps', seconds = 2.4) {
      if (!el.banner) return;
      el.banner.innerHTML = `<b>${escH(text)}</b>${sub ? `<span>${escH(sub)}</span>` : ''}`;
      el.banner.className = 'hud ' + kind;
      void el.banner.offsetWidth;
      el.banner.classList.add('on');
      bannerTimer = seconds;
    },
    /**
     * 출발 그리드 소개 (카메라가 그리드를 훑는 동안). null이면 숨김
     * info = { title, sub, card: { pos, name, carName, color, isPlayer }, hint }
     */
    intro(info) {
      if (!el.intro) return;
      if (!info) {
        if (introKey) el.intro.classList.remove('on');
        introKey = '';
        return;
      }
      const c = info.card;
      const key = info.title + '|' + (c ? c.pos + c.name : '');
      if (key === introKey) return;
      introKey = key;
      el.intro.innerHTML = `<div class="it"><b>${escH(info.title)}</b><span>${escH(formatGridSubtitle(info.sub || ""))}</span></div>${
        c
          ? `<div class="ic${c.isPlayer ? ' me' : ''}" style="--c:${escH(c.color)}"><em>P${c.pos}</em><div><b>${escH(c.name)}${c.isPlayer ? ` ${translateText("you_2")}` : ''}</b><small>${escH(displayCarName(c.carName || ''))}</small></div></div>`
          : ''
      }<div class="ih">${escH(displayMessage(info.hint || ""))}</div>`;
      el.intro.classList.add('on');
    },
    /** 바퀴 끝 요약: LAP 2 1:05.123 + 구간 색 칸 */
    lapSummary(lapNum, lapTime, splits) {
      if (!splits) return;
      el.lapSum.innerHTML =
        `<span>LAP ${lapNum} ${fmtTime(lapTime)}</span>` +
        splits.map((sp, i) => (sp ? `<span class="sx ${sp.color}">S${i + 1} ${sp.time.toFixed(2)}</span>` : `<span class="sx">S${i + 1} -</span>`)).join('');
      el.lapSum.style.opacity = 1;
      lapSumTimer = 3.2;
    },
    /** 모드가 바뀔 때 아래 모드 버튼이 살짝 커졌다 돌아옴 */
    modePulse(mode) {
      const box = el.modes[mode];
      if (!box) return;
      box.classList.remove('pulse');
      void box.offsetWidth;
      box.classList.add('pulse');
    },
    /** 출발 신호등: n = 켜진 빨간불 개수 (0~5), -1이면 숨김 */
    startLights(n) {
      const box = $('startLights');
      if (!box) return;
      writeStyle(box, 'display', n < 0 ? 'none' : 'flex');
      if (n < 0) return;
      [...box.children].forEach((d, i) => d.classList.toggle('on', i < n));
    },
    big(text, seconds = 0) {
      el.big.textContent = text;
      bigTimer = seconds;
    },
    toast(text) {
      iconMessage(el.toast, text);
      el.toast.style.opacity = 1;
      toastTimer = 1.8;
    },
    /** 화면 가장자리가 색으로 번쩍임 (변신 순간 등) */
    flash(color = '#ffffff', seconds = 0.6) {
      const f = $('flash');
      f.style.setProperty('--flash', color);
      f.style.transition = 'none';
      f.style.opacity = 1;
      void f.offsetWidth; // 다시 그리기 강제
      f.style.transition = `opacity ${seconds}s ease-out`;
      f.style.opacity = 0;
    },
    /** 완벽한 변속 표시 */
    shiftFlash() {
      el.shiftPerfect.style.opacity = 1;
      shiftPerfectTimer = 0.8;
    },
    shake(amount) {
      shakeAmt = Math.max(shakeAmt, amount);
    },
    shakeCamera(camera, dt) {
      if (shakeAmt <= 0.001) return;
      camera.position.x += (Math.random() - 0.5) * shakeAmt;
      camera.position.y += (Math.random() - 0.5) * shakeAmt;
      shakeAmt *= Math.exp(-8 * dt);
    },
    /** 속도 단위 바꾸기 ('kmh' | 'mph') */
    setUnit(u) {
      unit = u === 'mph' ? 'mph' : 'kmh';
      if (el.speedUnit) el.speedUnit.textContent = unitName();
    },
    /** 결과 화면의 온라인 순위표 한 줄 (html, 빈 문자열이면 숨김) */
    setOnline(html) {
      html = resultNotice(html, route.get('mode') === 'item');
      const o = el.results.querySelector('[data-online]');
      if (o) {
        o.innerHTML = html || '';
        o.style.display = html ? '' : 'none';
      }
    },
    /**
     * 완주 결과 화면
     * info = { map, car, newLap, newRace, prevRace, hasNext, onAction(name) }  (name: restart | next (챔피언십) | replay | home | car)
     */
    showResults(lapTimes, best, info = {}) {
      el.results._resultKeys?.abort();
      if (rookieHint) rookieHint.hidden = true;
      let firstNext = '';
      if (rookie && !firstComplete) {
        firstComplete = true;
        try { localStorage.setItem('gimmick.firstComplete', '1'); localStorage.setItem('gimmick.firstRun', 'done'); } catch {}
        firstNext = `<div class="nr-next"><b>${translateText("the_first_completion_i_did_it")}</b></div>`;
      }
      const nextBtn = (o) => '<button class="gm-btn primary next" data-res="next">' + escH(o.nextLabel || translateText("next_match")) + '</button>';
      const total = lapTimes.reduce((a, b) => a + b, 0);
      const esc = (x) => String(x ?? '').replace(/</g, '&lt;');
      const badges = [];
      const canCompare = !route.has('room') && route.get('mode') !== 'item' && !(info.standings?.length > 1);
      const modeName = route.has('room') ? (route.get('mode') === 'item' ? translateText("online_power_up_race") : translateText("online_race")) : info.weekend ? translateText("race_weekend") : info.champ ? translateText("season_2") : route.get('mode') === 'item' ? translateText("power_up_race") : route.get('mode') === 'time' ? translateText("time_trial") : info.standings?.length > 1 ? translateText("race_vs_ai") : translateText("running_alone");
      // 최고 기록 = 완주 시간 (여러 바퀴면 모든 바퀴 합)으로 판단 (사용자 요청 2026-11-10)
      const diff = info.prevRace ? total - info.prevRace : 0;
      const diffTxt = translateText("s_2", { v0: diff >= 0 ? '+' : '−', v1: Math.abs(diff).toFixed(3) });
      if (canCompare && info.newRace) {
        const label = translateText("new_best_record");
        const text = designB ? `${designIcon('trophy', '', 14)} ${iconLabel(label)}` : label;
        badges.push(`<span class="badge record-chip">${text}</span>`);
      }
      // 부품 조립 (부품 조립 1차 ⑤): 같은 맵 기록이면 조립과 상관없이 비교, 비교 기록의 조립이 이번과 다르면 그 조립(또는 '순정')을 같이 적음
      const bld = info.build && !info.build.stock ? info.build : null;
      const prevB = info.prevBuild && info.build && info.prevBuild.sig !== info.build.sig ? ` · ${info.prevBuild.stock ? translateText("stock") : '🔧 ' + esc(info.prevBuild.label || info.prevBuild.short)}` : '';
      const pn = (info.prevNote ? ` · ${esc(info.prevNote)}` : '') + prevB; // 다른 차로 낸 기록이면 그 차 이름
      if (canCompare && info.newRace && info.prevRace) badges.push(`<span class="badge gray">${translateText("previous_2", { v0: fmtTime(info.prevRace), v1: pn })} <strong class="record-delta">${diffTxt}</strong></span>`);
      if (canCompare && !info.newRace && info.prevRace) badges.push(`<span class="badge gray">${translateText("best_record_2", { v0: fmtTime(info.prevRace), v1: pn, v2: diffTxt })}</span>`);
      if (canCompare && info.carRecord) badges.push(`<span class="badge">${translateText("this_car_s_best_record")}</span>`);
      if (canCompare && info.newLap && lapTimes.length > 1) badges.push(`<span class="badge gray">${translateText("the_best_lap_update")}</span>`);
      else if (canCompare && info.newLap && !info.newRace) badges.push(`<span class="badge">${translateText("new_super_rap")}</span>`);
      if (info.assist) badges.push(`<span class="badge gray" title="${translateText("records_running_after_turning_on_break")}">${translateText("help_on")}</span>`);
      // 레이스(봇·온라인): 순위 결과표, 구간 기록표
      const SC = { purple: '#c98bff', green: '#5cff8a', yellow: '#ffd23a' };
      const standHtml = info.standings && info.standings.length > 1 ? `<table class="stand">${standRows(info.standings)}</table>${info.standings.some(r => r.projected) ? `<p class="res-rule res-projected">${translateText("is_the_expected_record_for_a")}</p>` : ''}` : '';
      // 랩·섹터를 한 표로 묶고 긴 경주만 펼쳐 보기.
      const hasSectors = !!info.sectorLaps?.length;
      const lapRow = (t, i) => '<tr class="' + (t === best ? 'best' : '') + '"><td>L' + (i + 1) + (t === best ? ' ★' : '') + '</td><td>' + fmtTime(t) + '</td>' + (hasSectors ? [0,1,2].map(k => { const sp = info.sectorLaps[i]?.[k]; return '<td style="color:' + (SC[sp?.color] || '#bccbdf') + '">' + (sp ? sp.time.toFixed(3) : '—') + '</td>'; }).join('') : '') + '</tr>';
      const tableHead = `<tr class="hd"><td>${translateText("lab")}</td><td>${translateText("time")}</td>` + (hasSectors ? '<td>S1</td><td>S2</td><td>S3</td>' : '') + '</tr>';
      const lapHtml = '<table class="laps res-times">' + tableHead + lapTimes.slice(0,4).map(lapRow).join('') + '</table>' + (lapTimes.length > 4 ? `<details class="res-detail"><summary>${translateText("whole")} ` + lapTimes.length + `${translateText("view_wheels")}</summary><table class="res-times">` + tableHead + lapTimes.slice(4).map((t,i) => lapRow(t,i+4)).join('') + '</table></details>' : '') + (info.theoretical ? `<div class="res-theory">${translateText("theoretically_the_best_rap_2")} <b>` + fmtTime(info.theoretical) + '</b></div>' : '');
      const ch = info.champ;
      const champMe = ch?.table.find(r => r.isPlayer);
      const champRank = champMe?.pos ? (getLanguage() === "en" ? formatPosition(champMe.pos) : champMe.pos) : '—';
      // 순위는 아래 순위표와 같은 standings에서 (온라인: 먼저 들어온 상대가 늦게 알려져도 표·제목·시상대가 같게)
      const myRow = info.standings && info.standings.find((r) => r.isPlayer);
      if (myRow && myRow.pos) info.position = myRow.pos;
      el.results._pos = info.position;
      el.results._seasonFinal = !!(ch && ch.final);
      let title = info.position ? (info.position === 1 ? translateText("win") : formatPosition(info.position)) : translateText("completion");
      if (ch && ch.final) title = ch.table[0] && ch.table[0].isPlayer ? translateText("season_champion") : translateText("season_3", { v0: champMe?.pos ? champRank : '-' });
      // 시상대: 시즌이 끝났으면 시즌 순위, 아니면 이번 경기 순위
      const podRows = ch && ch.final
        ? ch.table.slice(0, 3).map((r) => ({ ...r, sub: translateText("point", { v0: r.points }) }))
        : info.standings && info.standings.length > 2
          ? info.standings.slice(0, 3)
          : null;
      // 시즌 점수 합계는 접지 않고 따로 보이는 칸으로 (사용자 요청 2026-11-17: 그 라운드까지 모두의 점수 합)
      const champBlock = '';
      const seasonPanel = ch ? `<section class="res-panel res-season"><h3>${translateText("season_rankings")}<small>` + (ch.final ? translateText("final") : translateText("season_after_round", { n: ch.no, total: ch.total })) + " " + translateText("season_player_result", { rank: champRank, points: champMe?.points || 0 }) + "</small></h3>" + champHtml(ch) + '</section>' : '';
      // 보상 띠 (rewards1): 완주 시간 아래 XP·코인·다음 보상, 레벨이 오르면 스크롤 맨 위에 레벨 업 카드. 못 만들면 예전 칸 그대로
      let rw = null;
      try { rw = info.meta ? prepareRewards(info.meta, { carId: route.get('car') || 'f1', room: route.has('room') }) : null; } catch (err) { console.warn(translateText("reward_band"), err); }
      el.results.innerHTML = `<div class="res res-dashboard${standHtml || ch ? ' wide has-rivals' : ''}${ch && ch.final ? ' final' : ''}${info.newRace ? ' new-record' : info.newLap ? ' new-lap' : ''}">
        <div class="res-head">
        <div class="res-identity"><div class="res-title"><span class="flag">${info.position === 1 || (ch && ch.final) ? designIcon('trophy', '🏆', 30) : designIcon('flag', '🏁', 30)}</span><h2>${title}</h2></div><div class="who">${esc(info.map || '')}${info.car ? ' · ' + esc(displayCarName(info.car)) : ''} · ${modeName}${bld ? ` <span class="res-build" title="${translateText("parts_assembly_2", { v0: esc(bld.summary).replace(/"/g, '&quot;') })}" style="display:inline-block;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;vertical-align:bottom;margin-left:4px;padding:0 8px;border-radius:999px;font-size:.86em;line-height:1.6;background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.16)">${designIcon('wrench', '🔧', 14)} ${esc(bld.label || bld.short)}</span>` : ''}${academy.top() ? licenseChip(academy.top(), 20) : ''}</div></div>
        <div class="res-clock"><small>${translateText("finish_time")}</small><div class="total">${fmtTime(total)}</div></div>
        <div class="badges">${badges.join('')}</div>
        <div class="online" data-online>${route.get('mode') === 'item' ? translateText("power_up_race_records_do_not") : ''}</div>
        </div>
        <div class="res-scroll">
        ${rw ? levelUpHtml(rw) : ''}
        <div class="res-grid">
          ${seasonPanel}
          <section class="res-panel res-records"><h3>${translateText("lap_times")} <small>${getLanguage() === "en" ? translateText("result_laps", { n: lapTimes.length }) : lapTimes.length + " LAP"}</small></h3>${info.weekend ? `<p class="rw-result">${translateText("preliminary_grid_feet_top_rap", { v0: info.weekend.skipped ? translateText("qualifying_skipped") : info.weekend.qualifyingPosition ? formatPosition(info.weekend.qualifyingPosition) : translateText("no_valid_record"), v1: info.weekend.gridPosition, v2: info.weekend.stops, v3: fmtTime(best) })}</p>` : ''}${lapHtml}${firstNext}</section>
          ${info.meta ? '<section class="res-panel res-rewards"><h3>' + (rw ? translateText("achievements_and_goals") : translateText("experience_points_and_rewards")) + '</h3>' + (rw ? rewardDetailsHtml(info.meta) : metaResultsHtml(info.meta)) + '</section>' : ''}
          ${standHtml || ch ? `<section class="res-panel res-rank"><h3>${translateText("race_results")}` + (info.position ? '<small>' + translateText("result_position", { n: info.position, rank: formatPosition(info.position), total: info.standings?.length || "" }) + '</small>' : '') + '</h3>' + (podRows ? podiumHtml(podRows, ch?.final ? 'season' : '') : '') + standHtml + champBlock + '</section>' : ''}
          ${cornerHtml(info.corners)}
        </div>
        </div>
        ${rw ? '<div class="rc-result-rewards">' + rewardBandHtml(rw) + '</div>' : ''}
        <div class="btns">
          <div class="ra-main">
            ${info.noRestart ? '' : `<button class="gm-btn primary" data-res="restart">${translateText("race_again")} <kbd>Enter</kbd></button>`}
            ${ch && (info.hasNext || ch.final) ? nextBtn(info) : ''}
          </div>
          <div class="ra-sub">
            ${info.replay ? `<button class="gm-btn sub" data-res="replay" title="${translateText("tv_broadcast_highlight_photo_mode")}"><span class="ic">${designIcon('play', '▶', 15)}</span>${translateText("replay_3")}</button>` : ''}
            ${info.corners?.rows?.length ? `<button class="gm-btn sub corner-toggle" data-res="corners" aria-controls="resultCorners" aria-expanded="false">${translateText("corner_analysis_2")}</button>` : ''}
            <button class="gm-btn sub" data-res="car">${route.has('room') ? translateText("leaving_the_room") : translateText("changing_the_car_and_map")}</button>
            <button class="gm-btn sub" data-res="home">${translateText("home_4")}</button>
          </div>
        </div></div>`;
      if (gamepad.connected()) {
        const restartKey = el.results.querySelector('[data-res="restart"] kbd');
        if (restartKey) restartKey.outerHTML = padKbd(0);
        el.results.querySelector('[data-res="home"]')?.insertAdjacentHTML('beforeend', padKbd(1));
      }
      const cornerPanel = el.results.querySelector('.res-corners');
      const cornerToggle = el.results.querySelector('[data-res="corners"]');
      const setCorners = (open) => {
        if (!cornerPanel) return;
        cornerPanel.hidden = !open;
        cornerToggle.setAttribute('aria-expanded', String(open));
        if (open) {
          enterView(cornerPanel, 'up', { distance: 10 });
          cornerPanel.scrollIntoView({ block: 'nearest' });
          cornerPanel.querySelector('button').focus({ preventScroll: true });
        } else cornerToggle.focus({ preventScroll: true });
      };
      const resultKeys = el.results._resultKeys = new AbortController();
      window.addEventListener('keydown', (ev) => {
        if (!el.results.classList.contains('on') || document.body.classList.contains('replaying') || document.querySelector('#pauseMenu.on, .gm-confirm, #lobby')) return;
        const key = ev.code || ev.key;
        if (key === 'Escape' && cornerPanel && !cornerPanel.hidden) {
          ev.preventDefault(); ev.stopImmediatePropagation(); setCorners(false);
          return;
        }
        // 온라인에서 뒤에 추가한 로비·순위 버튼도 같은 이동 흐름에 포함.
        const buttons = [...el.results.querySelectorAll('button')].filter(b => b.offsetParent !== null);
        const active = document.activeElement;
        if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(key) && (!active?.closest('details') || active.tagName === 'BUTTON')) {
          ev.preventDefault(); ev.stopImmediatePropagation();
          const i = buttons.indexOf(active), back = key === 'ArrowLeft' || key === 'ArrowUp';
          const next = buttons[Math.max(0, Math.min(buttons.length - 1, i < 0 ? 0 : i + (back ? -1 : 1)))];
          if (next && next !== active) playUiSfx('move');
          next?.focus();
        } else if (key === 'Enter' && active?.matches('#results button:not([data-res="restart"])')) {
          ev.preventDefault(); ev.stopImmediatePropagation();
          if (!ev.repeat) active.click();
        }
      }, { capture: true, signal: resultKeys.signal });
      el.results.querySelectorAll('[data-res]').forEach((b) =>
        b.addEventListener('click', (ev) => {
          ev.preventDefault();
          playUiSfx(b.dataset.res === 'corners-close' ? 'back' : 'select');
          if (b.dataset.res === 'corners' || b.dataset.res === 'corners-close') {
            setCorners(b.dataset.res === 'corners' && cornerPanel.hidden);
            return;
          }
          b.blur();
          info.onAction && info.onAction(b.dataset.res);
        }),
      );
      el.results.classList.add('on');
      const sections = ['.res-head', '.rw-levelup', '.res-rank', '.res-records', '.res-season', '.res-rewards',
        '.rc-result-rewards', '.res-dashboard > .btns'].map(selector => el.results.querySelector(selector)).filter(Boolean);
      if (reducedResultsMotion()) enterView(el.results.querySelector('.res'));
      else sections.forEach((section, index) =>
        enterView(section, 'up', { duration: 228, distance: 12, delay: Math.min(index * 20, 120) })
      );
      if (rw) try { mountRewards(el.results, rw); } catch (err) { console.warn(translateText("reward_band"), err); }
      // 완주 보상은 결과 표에서 합계를 보여 줌. 별도의 XP·업적 알림은 겹치지 않게 정리.
      document.getElementById('xpPill')?.remove();
      window.dispatchEvent(new CustomEvent('gimmick:resultsOpen'));
      if (info.meta && !info.newRace && !info.newLap && !reducedResultsMotion()) {
        playMetaCelebration(el.results.querySelector('.res'), info.meta.celebration);
      }
      if (info.newRace || info.newLap) recordCelebration(el.results.querySelector('.res'), !!info.newRace);
      else if (!reducedResultsMotion() && (!info.meta?.celebration || info.meta.celebration.id === 'stock') && (info.position === 1 || (ch?.final && ch.table[0]?.isPlayer))) confetti(el.results.querySelector('.res'), ch?.final ? 60 : 36);
      if (rw?.levelUp) stopLevelCue = playUiSfx('level', info.newRace || info.newLap ? 530 : 70);
      // 결과 화면 위에 남은 안내 글자는 지움
      el.toast.style.opacity = 0;
      toastTimer = 0;
      el.big.textContent = '';
    },
    /** 결과표의 순위 부분만 다시 (봇이 계속 들어오는 중) */
    updateStandings(rows) {
      const t = el.results.querySelector('table.stand');
      if (t && rows) {
        t.innerHTML = standRows(rows);
        const projected = rows.some(r => r.projected);
        let note = el.results.querySelector('.res-projected');
        if (projected && !note) {
          t.insertAdjacentHTML('afterend', `<p class="res-rule res-projected">${translateText("is_the_expected_record_for_a")}</p>`);
          note = el.results.querySelector('.res-projected');
        }
        if (note) note.hidden = !projected;
      }
      const positionNote = el.results.querySelector('.res-rank h3 > small');
      const playerRow = rows?.find(r => r.isPlayer);
      if (positionNote && playerRow) positionNote.textContent = translateText("result_position", { n: playerRow.pos, rank: formatPosition(playerRow.pos), total: rows.length });
      // 내 순위가 바뀌었으면(온라인 상대의 완주가 늦게 도착) 제목·깃발·시상대도 같이 고침. 시즌 끝 화면은 시즌 순위라 그대로
      const me = rows && rows.find((r) => r.isPlayer);
      if (!me || !me.pos || me.pos === el.results._pos || el.results._seasonFinal) return;
      el.results._pos = me.pos;
      const h = el.results.querySelector('.res h2'), f = el.results.querySelector('.res .flag');
      if (h) h.textContent = me.pos === 1 ? translateText("win") : formatPosition(me.pos);
      if (f) f.innerHTML = me.pos === 1 ? designIcon('trophy', '🏆', 30) : designIcon('flag', '🏁', 30);
      const pd = el.results.querySelector('.res .podium');
      if (pd && rows.length > 2) pd.outerHTML = podiumHtml(rows.slice(0, 3));
    },
    hideResults() {
      el.results._resultKeys?.abort();
      stopRecordSound();
      el.results.classList.remove('on');
      el.results.innerHTML = '';
    },
    get resultsOpen() {
      return el.results.classList.contains('on');
    },
  };
}
