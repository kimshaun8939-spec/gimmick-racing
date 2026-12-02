import { t as translateText } from './i18n.js';
import { designIcon } from './ui/icons.js';
import { createTyres } from './tyres.js';
import { createPitLane } from './pitLane.js';
import { createPitStops } from './pitStop.js';
import { createPitCrew } from './pitCrew.js';
import { createQualifyingTimer, qualifyingOrder, simulateQualifying, startFlyingLap, QUALIFYING_DT } from './qualifying.js';
import { fmtTime } from './records.js';
import { recKey } from './mapVer.js';

const SECONDS = { short: 180, normal: 360, long: 660 };

export function weekendRules(length, track, profile, baseLaps) {
  length = Object.hasOwn(SECONDS, length) ? length : 'normal';
  const speed = profile?.speed;
  const lapSeconds = speed?.length
    ? speed.reduce((total, v) => total + track.length / speed.length / Math.max(12, v), 0) * 1.12
    : track.length / 42;
  return Object.freeze({ length, laps: Math.max(baseLaps || 1, Math.round(SECONDS[length] / lapSeconds), length === 'short' ? 1 : 2),
    lapSeconds, tyres: length !== 'short', version: 1 });
}

export function weekendRecordKey(map, rules) {
  return recKey(map) + ':weekend-v' + rules.version + ':' + rules.length + ':' + rules.laps;
}

export function createRaceWeekend({rules, track, scenery, scene, car, model, checkpoints, isMuted, setQualifyingClock}) {
  let stage = 'setup', qualifier, botTimes = null, skipped = false, order = [], runId = 0;
  let raceSystem, beginRace, pitArmed = false, padDown = false, hudCache = '';
  const tyreConfig = car.cfg.tyres;
  const lane = rules.tyres ? createPitLane(track, scenery, scene, car.cfg.pit, car.track) : null;
  const pit = lane ? createPitStops(lane, car.cfg.pit) : null;
  const crew = lane ? createPitCrew(lane, model, isMuted, car) : null;
  const tyres = new Map();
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
    if (stage === 'race' && pitArmed) pit?.request(car);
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
    dialog.hidden = true;
    if (lane) {
      lane.group.visible = false;
      crew.update({phase: 'road', progress: 0, count: 0}, null, false);
    }
    if (car.pit) delete car.pit;
    car.tyreBrakeGrip = car.tyreLateralGrip = 1;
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
    if (lane) lane.group.visible = true;
    const cars = [car, ...entries.map(e => e.car)];
    tyres.clear();
    if (rules.tyres) for (const vehicle of cars) {
      const set = createTyres(vehicle.cfg.tyres);
      set.reset(vehicle);
      tyres.set(vehicle, set);
    }
    pit?.reset(cars);
  }
  function strategy(entry, index, lap) {
    if (!pit || !entry.car.pit || entry.car.pit.requested || entry.car.pit.phase !== 'road') return;
    const left = rules.laps - lap + 1;
    if (left <= 1 || entry.finished) return;
    const health = tyres.get(entry.car).health;
    const early = lane.coord(entry.car.trackInfo?.t || 0) < 0 ? 0 : 1;
    const stint = track.length * (left - early) / (tyreConfig?.lifeM ?? 11000);
    const threshold = [.53, .60, .49, .57, .45, .55, .50][index % 7];
    if (health < threshold && stint > .28) pit.request(entry.car);
  }
  function trafficInput(vehicle, input, dt, time, automatic) {
    return pit?.step(vehicle, input, dt, time, automatic, tyres.get(vehicle)) ?? (vehicle.pit?.phase === 'service' ? null : input);
  }
  function afterDrive(vehicle, dt) {
    if (vehicle.pit?.phase !== 'service') tyres.get(vehicle)?.step(vehicle, dt);
  }
  function display(active) {
    pitArmed = active;
    panel.hidden = !(['qualifying','skipping'].includes(stage) || stage === 'race' && rules.tyres && active);
    if (panel.hidden) return;
    let message, buttonText, markup = '';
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
      const w = tyres.get(car).wear;
      const health = Math.round(tyres.get(car).health * 100);
      const distance = p?.requested && car.trackInfo ? lane.entry - lane.coord(car.trackInfo.t) : 0;
      const arrow = lane?.side > 0 ? '→' : '←';
      const arrival = distance > 0 && distance <= 160 ? translateText("feet_m", { v0: arrow, v1: Math.ceil(distance / 10) * 10 }) : translateText("reserve_feet_enter_the_sky_blue");
      const first = p?.phase === 'service' ? translateText("tire_replacement") : p?.phase === 'exit' ? (p.progress === 1 ? translateText("feet_exit_abstract_signal") : translateText("feet_exit"))
        : p?.inLane ? `${translateText("feet")} ` + Math.round(lane.limit * 3.6) + ` ${translateText("km_h_stopped_in_a_white")}`
        : p?.requested ? arrival : lane ? translateText("tire_condition") : translateText("tire_condition_no_pit_lane");
      const wheels = w.map(n => '<i style="--tyre:hsl(' + Math.round((1-n)*116) + ' 80% 56%)"></i>').join('');
      markup = '<div class="rw-tyres"><span aria-hidden="true">' + wheels + '</span><b>' + health + '%</b></div>';
      message = first;
      buttonText = p?.phase === 'road' ? (p.requested ? translateText("reservation_canceled") : translateText("feet_booking")) + (document.body.classList.contains('touch-on') ? '' : ` ${translateText("p_pad")}`) : '';
    }
    const next = message + markup;
    if (hudCache !== next) {
      status.innerHTML = next;
      hudCache = next;
    }
    if (button.textContent !== buttonText) button.textContent = buttonText;
    button.hidden = !buttonText;
    if (stage === 'qualifying') button.title = translateText("if_you_skip_it_you_start");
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
      if ((stage !== 'race' && stage !== 'results') || !car.pit || !crew) return;
      const owner = pit.boxOwner;
      crew.update(owner?.pit || car.pit, owner === car ? camera : null, owner === car);
    },
  };
}
