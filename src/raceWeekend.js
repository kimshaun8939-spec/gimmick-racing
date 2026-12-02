import { t as translateText, getLanguage } from './i18n.js';
import { designIcon } from './ui/icons.js';
import { createTyres } from './tyres.js';
import { createPitLane } from './pitLane.js';
import { createPitStops } from './pitStop.js';
import { createPitCrew } from './pitCrew.js';
import { createQualifyingTimer, qualifyingOrder, simulateQualifying, startFlyingLap, QUALIFYING_DT } from './qualifying.js';
import { fmtTime } from './records.js';
import { recKey } from './mapVer.js';

const SECONDS = { short: 180, normal: 360, long: 660 };
const pitText = (ko, en) => getLanguage() === 'ko' ? ko : en;
const BOT_STINTS = [3, 2, 4, 3, 4, 2, 3];

function pitPlan(laps, tyres, pitLoss, preferred) {
  const stintLoss = [0];
  for (let n = 1; n <= laps; n++) stintLoss[n] = stintLoss[n - 1] + tyres.lapLoss(n - 1);
  const shortRace = laps <= 4;
  const best = [{ cost: 0, length: 0 }];
  const candidates = [];
  for (let left = 1; left <= laps; left++) {
    let option = { cost: stintLoss[left], length: left };
    const shortest = shortRace ? 1 : 2;
    for (let n = shortest; n <= Math.min(4, left - 1); n++) {
      const rest = shortRace ? stintLoss[left - n] : best[left - n].cost;
      const candidate = { cost: stintLoss[n] + pitLoss + rest, length: n };
      if (left === laps) candidates.push(candidate);
      if (candidate.cost < option.cost) option = candidate;
    }
    best.push(option);
  }
  const fastest = best[laps];
  if (fastest.length === laps) return [];
  // 손해가 작으면 봇마다 첫 교체 시점을 다르게 잡는다.
  const margin = shortRace ? .6 : pitLoss * .45;
  const preferredStart = candidates.find(option => option.length === preferred && option.cost <= fastest.cost + margin);
  const first = (preferredStart ?? fastest).length;
  const stops = [first];
  if (!shortRace) {
    for (let left = laps - first; best[left].length < left;) {
      left -= best[left].length;
      stops.push(laps - left);
    }
  }
  return stops;
}

function pitAppearance(model, proxy) {
  const sync = model.sync;
  const materials = new Map();
  const copies = new WeakMap();
  const setOpacity = (root, opacity) => {
    if (opacity === 1 && !materials.size) return;
    root.traverse(mesh => {
      if (!mesh.isMesh) return;
      const current = mesh.material;
      let original = materials.get(mesh);
      if (original && current !== copies.get(original)) {
        materials.delete(mesh);
        original = null;
      }
      if (opacity === 1) {
        if (original) mesh.material = original;
        materials.delete(mesh);
        return;
      }
      original ||= current;
      if (!original || original.transparent || Array.isArray(original) || original.isShaderMaterial) return;
      let faded = copies.get(original);
      if (!faded) {
        faded = original.clone();
        faded.transparent = true;
        faded.depthWrite = false;
        copies.set(original, faded);
      }
      faded.color?.copy(original.color);
      faded.emissive?.copy(original.emissive);
      faded.emissiveIntensity = original.emissiveIntensity;
      faded.opacity = original.opacity * opacity;
      materials.set(mesh, original);
      mesh.material = faded;
    });
  };
  let opacity = 1;
  model.sync = function (view, dt, time) {
    let pose = view;
    if (view._hitboxState && (view.pit?.contact < 1 || view.pit?.held.size)) {
      // The physical overlap is intentional, so skip the render-only separation too.
      pose = Object.create(view);
      pose._hitboxState = { ...view._hitboxState, display: null };
    }
    sync.call(this, pose, dt, time);
    setOpacity(model.root, opacity);
    if (proxy) setOpacity(proxy, opacity);
  };
  return {
    fade(next) {
      if (next === opacity && next === 1) return;
      opacity = next;
      setOpacity(model.root, next);
      if (proxy) setOpacity(proxy, next);
    },
  };
}

export function weekendRules(length, track, profile, baseLaps) {
  length = Object.hasOwn(SECONDS, length) ? length : 'normal';
  const speed = profile?.speed;
  const lapSeconds = speed?.length
    ? speed.reduce((total, v) => total + track.length / speed.length / Math.max(12, v), 0) * 1.12
    : track.length / 42;
  return Object.freeze({ length, laps: Math.max(baseLaps || 1, Math.round(SECONDS[length] / lapSeconds), length === 'short' ? 1 : 2),
    lapSeconds, tyres: length !== 'short', version: length === 'short' ? 1 : 3 });
}

export function weekendRecordKey(map, rules) {
  return recKey(map) + ':weekend-v' + rules.version + ':' + rules.length + ':' + rules.laps;
}

export function createRaceWeekend({rules, track, scenery, scene, car, model, checkpoints, isMuted, setQualifyingClock}) {
  let stage = 'setup', qualifier, botTimes = null, skipped = false, order = [], runId = 0;
  let raceSystem, beginRace, pitArmed = false, guideOn = false, padDown = false, hudCache = '';
  const lane = rules.tyres ? createPitLane(track, scenery, scene, car.cfg.pit, car.track, new URLSearchParams(location.search).get('map'), model.root) : null;
  const pit = lane ? createPitStops(lane, car.cfg.pit) : null;
  // 제한 구간 190m를 기준으로 본선과 피트 통과 시간 차이를 추정한다.
  const pitLoss = lane ? (car.cfg.pit?.seconds ?? 2.65) + 10.35 + (lane.endLimit - lane.startLimit - 190) * .035 : 0;
  const crews = new Map();
  const tyres = new Map();
  const botStops = new Map();
  const css = document.createElement('link');
  css.rel = 'stylesheet';
  css.href = new URL('./raceWeekend.css', import.meta.url).href;
  document.head.append(css);
  const panel = document.createElement('section');
  panel.className = 'rw-hud';
  panel.innerHTML = '<div class="rw-status"></div><button type="button" class="rw-action"></button>';
  document.body.append(panel);
  const status = panel.querySelector('.rw-status');
  const button = panel.querySelector('button');
  const dialog = document.createElement('section');
  dialog.className = 'rw-dialog';
  dialog.hidden = true;
  dialog.innerHTML = `<div class="rw-score"><h2>${designIcon('clock','',19)}${translateText("preliminary_results")}</h2><p></p><ol></ol><button type="button" class="gm-btn primary">${translateText("go_to_the_grid")}</button></div>`;
  document.body.append(dialog);
  const heading = dialog.querySelector('p');
  const list = dialog.querySelector('ol');
  const go = dialog.querySelector('button');

  function proceed() {
    if (!botTimes || stage !== 'qualifyingResults' && stage !== 'skipping') return;
    order = qualifyingOrder(botTimes, qualifier.best, skipped);
    stage = 'race';
    dialog.hidden = true;
    beginRace(order);
  }
  const skip = () => {
    if (stage !== 'qualifying') return;
    skipped = true;
    stage = 'skipping';
    if (botTimes) proceed();
  };
  const requestPit = () => {
    if (stage === 'race' && pitArmed && car.pit?.phase === 'road') guideOn = !guideOn;
  };
  button.addEventListener('click', () => stage === 'qualifying' ? skip() : requestPit());
  go.addEventListener('click', proceed);

  function showTable() {
    heading.textContent = botTimes ? translateText("my_position_is_the_starting_position") : translateText("we_are_counting_the_qualifier_records");
    go.disabled = !botTimes;
    list.replaceChildren();
    if (!botTimes) return;
    order = qualifyingOrder(botTimes, qualifier.best);
    for (const r of order) {
      const li = document.createElement('li');
      li.classList.toggle('me', r.id === 'me');
      const name = document.createElement('b');
      const time = document.createElement('span');
      name.textContent = `${translateText('qualifying_position', { v0: r.position })} · ${r.name}`;
      time.textContent = r.time == null ? translateText("no_valid_record") : fmtTime(r.time);
      li.append(name, time);
      list.append(li);
    }
    go.focus({preventScroll: true});
  }
  function prepareQualifying() {
    stage = 'qualifying';
    skipped = false;
    order = [];
    botTimes = null;
    pitArmed = false;
    guideOn = false;
    dialog.hidden = true;
    if (lane) {
      lane.setActive(false);
      for (const { crew, appearance } of crews.values()) {
        crew.update({phase: 'road', progress: 0}, null, false);
        appearance.fade(1);
      }
    }
    if (car.pit) delete car.pit;
    car.tyreBrakeGrip = car.tyreLateralGrip = car.tyreTractionGrip = car.tyreDriveGrip = car.tyreSquealGain = 1;
    const start = startFlyingLap(car, track);
    qualifier = createQualifyingTimer(start, checkpoints);
    display(false);
    const id = ++runId;
    const jobs = raceSystem.qualifyingJobs();
    if (!jobs.length) botTimes = [];
    else void simulateQualifying(jobs, track, checkpoints, (bot, controls, time) => {
      setQualifyingClock(time);
      try {
        bot.update(QUALIFYING_DT, controls);
        scenery.collideCar(bot);
      } finally { setQualifyingClock(); }
    }, () => id !== runId, () => stage === 'qualifying' ? 7 : 20).then(times => {
      if (id !== runId) return;
      botTimes = times;
      if (stage === 'skipping') proceed();
      if (stage === 'qualifyingResults') showTable();
    });
    return start;
  }
  function qualifyingStep(time) {
    if (stage !== 'qualifying') return;
    qualifier.step(car, track, time, car.events.includes('respawn'));
    if (!qualifier.left) {
      stage = 'qualifyingResults';
      dialog.hidden = false;
      showTable();
    }
  }
  function prepareRace(entries) {
    pitArmed = false;
    guideOn = false;
    const cars = [car, ...entries.map(e => e.car)];
    if (lane) {
      lane.setActive(true);
      for (const vehicle of cars) {
        vehicle.track = lane.collisionTrack(vehicle.track);
      }
    }
    tyres.clear();
    botStops.clear();
    if (rules.tyres) for (const vehicle of cars) {
      const set = createTyres(vehicle.cfg.tyres, track.length, rules.lapSeconds);
      set.reset(vehicle);
      tyres.set(vehicle, set);
    }
    pit?.reset(cars);
    if (lane) {
      const addCrew = (vehicle, rig, proxy) => {
        if (!crews.has(vehicle)) crews.set(vehicle, {
          crew: createPitCrew(lane, rig, isMuted, vehicle, vehicle.pit.box),
          appearance: pitAppearance(rig, proxy),
        });
      };
      addCrew(car, model);
      for (const entry of entries) addCrew(entry.car, entry.model, entry.proxy);
      entries.forEach(({ car: vehicle }, i) => {
        const stops = pitPlan(rules.laps, tyres.get(vehicle), pitLoss, BOT_STINTS[i % BOT_STINTS.length]);
        botStops.set(vehicle, { stops, completed: 0 });
      });
    }
  }
  function strategy(entry) {
    const vehicle = entry.car, p = vehicle.pit;
    const plan = botStops.get(vehicle);
    if (!p || !plan || entry.finished || !vehicle.trackInfo) return;
    const nearLine = lane.coord(vehicle.trackInfo.t);
    if (p.count !== plan.completed) {
      plan.completed = p.count;
      const actual = Math.round(entry.progress - nearLine / track.length);
      if (actual === plan.stops[0]) plan.stops.shift();
      else {
        // 박스를 지나쳐 다음 바퀴에 교체했다면 남은 경기만 다시 계산한다.
        const left = Math.max(0, rules.laps - actual);
        plan.stops = rules.laps <= 4 ? [] : pitPlan(left, tyres.get(vehicle), pitLoss, 3).map(lap => lap + actual);
      }
    }
    const target = plan.stops[0];
    if (target == null || p.phase !== 'road') return;
    if (nearLine < lane.approach - 8 || nearLine > lane.wallStart + 8) return;
    const s = lane.project(vehicle.trackInfo, vehicle.pos);
    if (s < lane.approach || s >= lane.wallStart) return;
    // 그랑프리는 진입로가 결승선 앞에서 시작해 결승선 뒤에 열린다.
    const stopLap = Math.round(entry.progress - s / track.length);
    if (p.requested && stopLap >= rules.laps) pit.request(vehicle);
    else if (!p.requested && stopLap >= target && stopLap < rules.laps && s < lane.entry) pit.request(vehicle);
  }
  function trafficInput(vehicle, input, dt, time, automatic) {
    if (!pit) return input;
    const controls = pit.step(vehicle, input, dt, time, automatic, tyres.get(vehicle));
    if (vehicle === car && car.pit?.phase !== 'road') guideOn = false;
    return controls;
  }
  function afterDrive(vehicle, dt) {
    pit?.updateContact(vehicle);
    tyres.get(vehicle)?.step(vehicle, dt);
  }
  function display(active) {
    pitArmed = active;
    panel.hidden = !(['qualifying','skipping'].includes(stage) || stage === 'race' && rules.tyres && active);
    if (panel.hidden) return;
    panel.classList.toggle('rw-race', stage === 'race');
    let message, buttonText = '', markup = '';
    if (stage === 'qualifying' || stage === 'skipping') {
      const rank = qualifyingOrder(botTimes || [], qualifier.best);
      const leader = botTimes && rank[0].time;
      const gap = qualifier.best == null || leader == null ? '' : qualifier.best === leader ? ` ${translateText("leading_2")}` : ` ${translateText("leading_3")}` + (qualifier.best - leader).toFixed(3) + translateText("s");
      const position = botTimes && qualifier.best != null ? ` · ${translateText('qualifying_position', { v0: rank.find(r => r.id === 'me').position })}` : '';
      const attempts = qualifier.attempts.map(t => t == null ? translateText("invalidity") : fmtTime(t)).join(' / ');
      message = stage === 'skipping' ? translateText("preparing_for_the_grid_skipping_and") :
        (qualifier.started ? translateText('qualifying_laps_left', { v0: qualifier.left }) : translateText('measurement_begins_after_passing_the_qualifying'))
        + (botTimes ? '' : ` ${translateText("calculating_bot_records")}`) + (attempts ? `<br>${translateText("my_records")} ` + attempts + position + gap : '');
      buttonText = stage === 'qualifying' ? translateText("skip_the_qualifying_round") : '';
    } else {
      const p = car.pit;
      const set = tyres.get(car);
      message = '';
      if (p && p.phase !== 'road') {
        const m = Math.ceil(p.distance);
        message = p.phase === 'service' ? pitText('자동 피트 · 타이어 교체 중', 'Auto pit · Changing tyres')
          : p.phase === 'exit' ? pitText(`자동 피트 · 출구까지 ${m} m`, `Auto pit · Exit in ${m} m`)
          : pitText(`자동 피트 · 박스까지 ${m} m`, `Auto pit · Box in ${m} m`);
      } else {
        if (guideOn && car.trackInfo) {
          const m = Math.ceil(lane.distToEntry(car.trackInfo.t));
          const arrow = lane.side > 0 ? '→' : '←';
          message = translateText('feet_m', { v0: arrow, v1: m });
        }
        const labels = pitText(['앞 왼쪽', '앞 오른쪽', '뒤 왼쪽', '뒤 오른쪽'], ['Front left', 'Front right', 'Rear left', 'Rear right']);
        const wheels = set.wear.map((wear, i) => {
          const health = 1 - wear;
          return `<span title="${labels[i]}" style="--tyre:hsl(${Math.round(health * 116)} 90% 68%)">${Math.round(health * 100)}%</span>`;
        }).join('');
        const age = Math.floor(set.age) + 1;
        const gain = (Math.round(set.changeGain * 2) / 2).toFixed(1);
        const hint = pitText(`타이어 ${age}바퀴째 · 교체 시 약 ${gain}초/랩 단축`,
          `Tyres · Lap ${age} · Change gains ~${gain}s/lap`);
        const tyreMarkup = `<div class="rw-tyres" aria-label="${translateText('tire_condition')}">${wheels}</div>`;
        markup = message ? `<div class="rw-line"><span>${message}</span>${tyreMarkup}</div>` : tyreMarkup;
        message = '';
        markup += set.worn ? `<div class="rw-worn">${hint}</div>` : `<div>${hint}</div>`;
        if (p) buttonText = guideOn ? pitText('피트 안내 끄기', 'Turn pit guide off') : pitText('피트 안내 켜기', 'Turn pit guide on');
      }
    }
    const next = message + markup;
    if (hudCache !== next) {
      status.innerHTML = next;
      hudCache = next;
    }
    if (button.textContent !== buttonText) button.textContent = buttonText;
    button.hidden = !buttonText;
    if (stage === 'race' && buttonText) button.setAttribute('aria-pressed', String(guideOn));
    else button.removeAttribute('aria-pressed');
    if (stage === 'qualifying') button.title = translateText("if_you_skip_it_you_start");
    else if (buttonText) button.title = 'P / ↓';
    else button.removeAttribute('title');
  }
  function handlePad() {
    const held = Array.from(navigator.getGamepads?.() || []).some(p => p?.buttons[13]?.pressed);
    if (held && !padDown) {
      if (stage === 'qualifyingResults') proceed();
      else if (stage === 'qualifying') skip();
      else requestPit();
    }
    padDown = held;
  }
  return {
    rules, lane, pit, tyres, skip, proceed, requestPit, prepareQualifying, qualifyingStep, prepareRace,
    strategy, trafficInput, afterDrive, display, handlePad,
    finish() { stage = 'results'; },
    bind(system, onGrid) { raceSystem = system; beginRace = onGrid; },
    get stage() { return stage; },
    get guideOn() { return guideOn; },
    get order() { return order; },
    get qualifyingBest() { return qualifier?.best ?? null; },
    get qualifying() { return { attempts: qualifier?.attempts.slice() || [], best: qualifier?.best ?? null, skipped, bots: botTimes }; },
    get summary() { return { qualifyingPosition: skipped || qualifier?.best == null ? null : order.find(r => r.id === 'me')?.position, skipped,
      gridPosition: order.find(r => r.id === 'me')?.position, stops: car.pit?.count || 0 }; },
    get pitEvents() {
      return (pit?.events || []).map(({type, time, car: vehicle, stop}) => ({
        type, time, stop, id: vehicle === car ? 'me' : raceSystem.bots.find(e => e.car === vehicle)?.id,
      }));
    },
    render(camera) {
      if ((stage !== 'race' && stage !== 'results') || !car.pit) return;
      for (const [vehicle, { crew, appearance }] of crews) {
        const p = vehicle.pit;
        if (!p) continue;
        crew.update(p, vehicle === car ? camera : null, vehicle === car);
        const nearby = p.contact < 1 && [...crews.keys()].some(other =>
          other !== vehicle && vehicle.pos.distanceToSquared(other.pos) < 49);
        appearance.fade(p.held.size ? .48 : nearby ? .48 + .52 * p.contact : 1);
      }
    },
  };
}
