import { designIcon, designB } from './ui/icons.js';
import { t as translateText } from './i18n.js';
// 레이스를 초당 최대 15번 기록하고, 물리를 멈춘 뒤 기록 사이를 이어 재생한다.
import * as THREE from 'three';
import { fakeCar } from './opponents.js';
import { enterView } from './viewFx.js';
import { createBroadcastCamera } from './replayCam.js';
import { createReplayHighlights, HIGHLIGHT_NAMES } from './replayHighlights.js';

const HZ = 15; // 1초에 몇 번 기록
const MAX_FRAMES = HZ * 60 * 15; // 15분
const F = 13; // 차 한 대 값 수: 위치3 · 앞3 · 위3 · 속도 · 핸들 · 상태 비트 · 액셀
const MODES = ['normal', 'accel', 'boat', 'fly'];
const CAMS = ['tv', 'chase', 'onboard'];
const CAM_NAME = { tv: designB ? 'TV' : '📺 TV', chase: translateText("follow_up_2"), onboard: translateText("first_person") };
const SPEEDS = [1, 2, .5, .25];

/**
 * @param o { scene, camera, track, car(내 Car), model(내 차 모델), opponents, hooks: { animate(view, dt), onExit() } }
 */
export function createReplay(o) {
  const { camera, track, car, model, opponents } = o;
  const hooks = o.hooks || {};
  const broadcast = createBroadcastCamera(o);
  const highlights = createReplayHighlights(track);
  // --- 기록 ---
  let frames = []; // { t, d: Float32Array }
  let head = 0;
  const frameAt = i => frames[(head + i) % MAX_FRAMES];
  const progress = o.progress ?? (() => 0);
  let cars = null; // [{ name, color, isPlayer, entry, src }] 기록을 시작할 때 정함
  let nextT = 0, stopAt = Infinity, finishTime = Infinity, recordedBytes = 0;

  function reset() {
    frames = [];
    head = 0;
    cars = null;
    nextT = 0;
    stopAt = finishTime = Infinity;
    recordedBytes = 0;
    highlights.reset();
  }
  function pickCars() {
    cars ??= [{ name: translateText("you"), color: '#ffd23a', isPlayer: true, entry: null, src: car }];
    for (const e of opponents.entries) {
      if (!cars.some(c => c.entry === e) && cars.length < 16) cars.push({ name: e.name, color: e.color, entry: e, src: e.view });
    }
  }
  /** 매 화면(물리 뒤): 레이스 시계 clock 기준 1/15초마다 한 장 */
  function sample(clock, phase) {
    if (active || (phase !== 'racing' && phase !== 'finished') || clock > stopAt || clock + 1e-6 < nextT) return;
    pickCars();
    nextT = (Math.floor((clock + 1e-6) * HZ) + 1) / HZ;
    const d = new Float32Array(cars.length * F);
    cars.forEach((c, k) => {
      const v = c.src, b = k * F;
      c.visible = !!v?.pos && (!c.entry || opponents.entries.includes(c.entry));
      if (!c.visible) return;
      d[b] = v.pos.x; d[b + 1] = v.pos.y; d[b + 2] = v.pos.z;
      d[b + 3] = v.fwd.x; d[b + 4] = v.fwd.y; d[b + 5] = v.fwd.z;
      d[b + 6] = v.up.x; d[b + 7] = v.up.y; d[b + 8] = v.up.z;
      d[b + 9] = v.forwardSpeed ?? v.speed ?? 0;
      d[b + 10] = v.steerVisual || 0;
      d[b + 11] = 128 + Math.max(0, MODES.indexOf(v.mode)) + (v.form === 'spike' ? 8 : 0) + (v.flying ? 32 : 0) + (v.grounded === false ? 0 : 64);
      d[b + 12] = v.thr || 0;
    });
    const entry = { t: clock, d };
    if (frames.length === MAX_FRAMES) {
      recordedBytes -= frames[head].d.byteLength;
      frames[head] = entry;
      head = (head + 1) % MAX_FRAMES;
    } else frames.push(entry);
    recordedBytes += d.byteLength;
    if (phase === 'racing') highlights.sample(clock, cars, progress, frameAt(0).t);
  }
  /** 내가 완주한 시각: 그 뒤 4초까지만 기록 */
  function markFinish(clock) {
    finishTime = clock;
    stopAt = clock + 4;
  }

  // --- 재생 ---
  let active = false, playing = true, speed = 1, t = 0, t0 = 0, t1 = 0, camMode = 'tv', focus = 0;
  let views = [], bar = null, savedFov = 60, shot = '';
  let clips = [], events = [], highlightOnly = false, clipIndex = 0, autoFocus = true;
  let currentPair, pairUntil = 0, lastTime = 0, drawingTime = 0, scrubbing = false;
  let animatedTime = NaN, animatedView = null;
  const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _look = new THREE.Vector3(), _cp = new THREE.Vector3();

  function makeViews() {
    views = cars.map(() => {
      const v = fakeCar();
      v.trackInfo = null;
      return v;
    });
  }
  /** 시각 tt의 상태를 views에 (앞뒤 기록 사이를 이어서) */
  function place(tt) {
    let lo = 0, hi = frames.length - 1;
    while (hi - lo > 1) {
      const m = (lo + hi) >> 1;
      if (frameAt(m).t <= tt) lo = m;
      else hi = m;
    }
    const A = frameAt(lo), B = frameAt(hi);
    const u = B.t > A.t ? Math.min(1, Math.max(0, (tt - A.t) / (B.t - A.t))) : 0;
    views.forEach((v, k) => {
      const b = k * F, a = A.d, c = B.d;
      const inA = !!(a[b + 11] & 128), inB = !!(c[b + 11] & 128);
      v.present = u < .5 ? inA : inB;
      if (!v.present) return;
      const left = inA ? a : c, right = inB ? c : a;
      _a.set(left[b], left[b + 1], left[b + 2]);
      _b.set(right[b], right[b + 1], right[b + 2]);
      const w = _a.distanceToSquared(_b) > 30 ** 2 ? Number(u >= .5) : u;
      const mix = i => THREE.MathUtils.lerp(left[b + i], right[b + i], w);
      v.pos.lerpVectors(_a, _b, w);
      v.fwd.set(mix(3), mix(4), mix(5)).normalize();
      v.up.set(mix(6), mix(7), mix(8)).normalize();
      v.speed = v.forwardSpeed = mix(9);
      v.vel.copy(v.fwd).multiplyScalar(v.speed);
      v.steerVisual = mix(10);
      v.thr = mix(12);
      const fl = (w < 0.5 ? left : right)[b + 11];
      v.mode = MODES[fl & 7] || 'normal';
      v.form = fl & 8 ? 'spike' : null;
      v.flying = !!(fl & 32);
      v.grounded = !!(fl & 64);
    });
  }

  function syncModels(dt, elapsed) {
    views.forEach((v, k) => {
      const c = cars[k];
      if (c.isPlayer) {
        model.root.visible = !(camMode === 'onboard' && k === focus);
        model.sync(v, dt, elapsed);
        return;
      }
      const e = c.entry;
      if (!e || !e.model || opponents.entries.indexOf(e) < 0) return; // 나간 상대
      const d = v.pos.distanceTo(camera.position);
      e.model.root.visible = v.present && d < 450 && !(camMode === 'onboard' && k === focus);
      if (e.proxy) e.proxy.visible = false;
      if (v.present && d < 450) e.model.sync(v, dt, elapsed);
      if (e.tag && e.tag.sprite) {
        const show = v.present && d > 4 && d < 160 && camMode === 'chase';
        e.tag.sprite.visible = show;
        if (show) {
          e.tag.sprite.position.copy(v.pos).addScaledVector(v.up, 2.1 + d * 0.006);
          e.tag.set(c.name, '');
          e.tag.sprite.material.opacity = Math.min(1, (160 - d) / 60);
        }
      }
      e.lod = null; // 나가면 opponents가 다시 정함
    });
  }

  function canWatch(i) {
    return views[i]?.present && (i === 0 || opponents.entries.includes(cars[i].entry));
  }

  function selectTVPair() {
    if (!autoFocus || camMode !== 'tv') return null;
    if (currentPair && t < pairUntil && canWatch(currentPair.a) && canWatch(currentPair.b)) return currentPair;
    currentPair = null;
    if (t < 3.4 || Math.abs(t - finishTime) < 2.5) return null;
    const clip = highlightOnly ? clips[clipIndex] : null;
    const e = clip && canWatch(clip.a) && canWatch(clip.b) ? clip : events.findLast(e =>
      e.a !== e.b && Math.abs(e.time - t) <= 2.2 && canWatch(e.a) && canWatch(e.b));
    if (e) { currentPair = e; pairUntil = (clip === e ? e.to : Math.max(t + 1.8, e.time + 2.4)); }
    return currentPair;
  }

  function updateCam(dt) {
    const selected = selectTVPair();
    const index = selected?.a ?? focus;
    const v = views[canWatch(index) ? index : 0];
    const other = selected && selected.a !== selected.b ? views[selected.b] : null;
    camera.up.set(0, 1, 0);
    if (camMode === 'tv') {
      shot = broadcast.update(v, other, dt, t, finishTime, hooks.worldKey?.());
    } else if (camMode === 'chase') {
      _cp.copy(v.pos).addScaledVector(v.fwd, -7).addScaledVector(v.up, 2.4);
      camera.position.lerp(_cp, 1 - Math.exp(-10 * dt));
      if (camera.position.distanceToSquared(_cp) > 400) camera.position.copy(_cp);
      camera.up.copy(v.up);
      camera.lookAt(_look.copy(v.pos).addScaledVector(v.fwd, 4).addScaledVector(v.up, 0.9));
      camera.fov = 66;
    } else {
      const targetModel = cars[focus].isPlayer ? model : cars[focus].entry?.model;
      const eye = targetModel?.fp?.eye;
      const helmet = targetModel?.fp?.A?.helmet;
      const right = _cp.crossVectors(v.up, v.fwd).normalize();
      // 차마다 눈높이와 앞뒤 자리가 달라요. 보고 있는 차체는 syncModels에서 숨겨 앞길을 확보해요.
      camera.position.copy(v.pos).addScaledVector(v.up, eye?.y ?? ((helmet?.[1] ?? .9) + .1))
        .addScaledVector(v.fwd, eye?.z ?? .1).addScaledVector(right, eye?.x ?? 0);
      camera.up.copy(v.up);
      camera.lookAt(_look.copy(camera.position).addScaledVector(v.fwd, 25).addScaledVector(v.up, -.7));
      camera.fov = 78;
    }
    camera.updateProjectionMatrix();
  }

  // 결과 화면 안에 둬야 공용 패드 이동과 B 버튼을 그대로 쓸 수 있다.
  const fmt = (s) => {
    const tenths = Math.max(0, Math.floor(s * 10));
    return `${Math.floor(tenths / 600)}:${((tenths % 600) / 10).toFixed(1).padStart(4, '0')}`;
  };

  function buildBar() {
    const root = document.getElementById('results');
    bar = document.createElement('div');
    bar.id = 'rpBar';
    bar.innerHTML = `<div class="rp-top"><b>${designIcon('play','',16)}${translateText("replay_3")}</b><span class="rp-car"></span><span class="rp-shot"></span><span class="rp-time"></span></div>
      <div class="rp-btns">
        <button class="gm-btn small" data-rp="back" title="${translateText("5_seconds_back")}">${translateText("5_seconds")}</button>
        <button class="gm-btn small primary" data-rp="play" title="${translateText("play_pause_space")}"></button>
        <button class="gm-btn small" data-rp="fwd" title="${translateText("5_seconds_forward")}">${translateText("5_seconds_2")}</button>
        <button class="gm-btn small" data-rp="speed" title="${translateText("double_speed_f")}">1×</button>
        <button class="gm-btn small" data-rp="cam" title="${translateText("camera_c")}">TV</button>
        <button class="gm-btn small" data-rp="car" title="${translateText("see_other_cars")}">${translateText("choose_your_car")}</button>
        <button class="gm-btn small" data-rp="highlights" aria-pressed="false" title="${translateText("see_only_the_highlights_h")}">${translateText("view_only_highlights")}</button>
        <button class="gm-btn small" data-rp="clipNext" title="${translateText("next_highlight_j")}" hidden>${translateText("next_scene")}</button>
        <button class="gm-btn small" data-rp="photo" title="${translateText("photo_mode_p")}">${translateText("photo_mode")}</button>
        <button class="gm-btn small" data-rp="exit" data-res="home" title="${translateText("return_to_result_esc")}">${translateText("as_a_result")}</button>
      </div>
      <div class="rp-timeline">
        <span class="rp-dots" aria-hidden="true"></span>
        <input class="rp-seek" type="range" min="0" max="1000" value="0" aria-label="${translateText("play_position")}">
        <span class="rp-clip"></span>
      </div>`;
    root.prepend(bar);
    const dots = bar.querySelector('.rp-dots');
    for (const e of events) {
      const dot = document.createElement('i');
      dot.className = 'rp-dot';
      dot.style.left = `${(e.time - t0) / Math.max(.01, t1 - t0) * 100}%`;
      dots.append(dot);
    }
    bar.querySelector('[data-rp="highlights"]').disabled = clips.length === 0;
    bar.querySelector('[data-rp="car"]').disabled = cars.length < 2;
    bar.addEventListener('click', ev => {
      const button = ev.target.closest('[data-rp]');
      if (!button) return;
      ev.preventDefault();
      ev.stopPropagation();
      if (!o.photoActive?.()) act(button.dataset.rp);
    });
    const seek = bar.querySelector('.rp-seek');
    seek.addEventListener('pointerdown', () => { scrubbing = true; });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) seek.addEventListener(type, () => { scrubbing = false; });
    seek.addEventListener('change', () => { scrubbing = false; });
    seek.addEventListener('input', () => {
      highlightOnly = false;
      jumpTo(t0 + (t1 - t0) * Number(seek.value) / 1000);
      refreshBar();
    });
    root.classList.add('rp');
    document.body.classList.add('replaying');
    root.querySelectorAll(':scope > .res').forEach(e => (e.style.display = 'none'));
    enterView(bar, 'up');
  }

  const label = (el, value) => { if (el.textContent !== value) el.textContent = value; };
  function refreshBar() {
    if (!bar) return;
    label(bar.querySelector('.rp-time'), `${fmt(t - t0)} / ${fmt(t1 - t0)}`);
    const watched = currentPair?.a ?? (canWatch(focus) ? focus : 0);
    const c = cars[watched];
    const names = currentPair && currentPair.a !== currentPair.b ? c.name + ' · ' + cars[currentPair.b].name : c.name;
    label(bar.querySelector('.rp-car'), names);
    label(bar.querySelector('.rp-shot'), camMode === 'tv' ? shot : '');
    const seek = bar.querySelector('.rp-seek');
    if (!scrubbing) seek.value = String(Math.round(((t - t0) / Math.max(.01, t1 - t0)) * 1000));
    seek.setAttribute('aria-valuetext', fmt(t - t0));
    const clip = clips[clipIndex];
    label(bar.querySelector('.rp-clip'), highlightOnly && clip ? `${HIGHLIGHT_NAMES[clip.kind]} · ${clipIndex + 1}/${clips.length}` : '');
    label(bar.querySelector('[data-rp="play"]'), playing ? translateText("stoppage") : t >= t1 - .01 ? translateText("from_the_beginning_2") : translateText("play_2"));
    label(bar.querySelector('[data-rp="speed"]'), `${speed}×`);
    label(bar.querySelector('[data-rp="cam"]'), CAM_NAME[camMode]);
    bar.querySelector('[data-rp="highlights"]').setAttribute('aria-pressed', String(highlightOnly));
    bar.querySelector('[data-rp="clipNext"]').hidden = !highlightOnly || clips.length < 2;
  }

  function jumpTo(time) {
    t = THREE.MathUtils.clamp(time, t0, t1);
    currentPair = null;
    shot = '';
    place(t);
    broadcast.reset();
  }

  function playClip(index) {
    clipIndex = index;
    autoFocus = true;
    jumpTo(clips[index].from);
    playing = true;
  }

  function act(a) {
    if (!active || o.photoActive?.()) return;
    if (a === 'play') {
      if (!playing && highlightOnly && t >= clips[clipIndex].to - .01) playClip(0);
      else {
        if (!playing && t >= t1 - .01) jumpTo(t0);
        playing = !playing;
      }
    } else if (a === 'back' || a === 'fwd') {
      highlightOnly = false;
      jumpTo(t + (a === 'back' ? -5 : 5));
    } else if (a === 'speed') speed = SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length];
    else if (a === 'cam') {
      camMode = CAMS[(CAMS.indexOf(camMode) + 1) % CAMS.length];
      if (camMode === 'tv') autoFocus = true;
      currentPair = null;
      broadcast.reset();
    } else if (a === 'car' || a === 'carNext' || a === 'carPrev') {
      autoFocus = false;
      currentPair = null;
      const step = a === 'carPrev' ? -1 : 1;
      do { focus = (focus + step + cars.length) % cars.length; } while (!canWatch(focus) && focus !== 0);
      broadcast.reset();
    } else if (a === 'highlights' && clips.length) {
      highlightOnly = !highlightOnly;
      if (highlightOnly) { camMode = 'tv'; playClip(0); }
    } else if (a === 'clipNext' && highlightOnly) playClip((clipIndex + 1) % clips.length);
    else if (a === 'photo') {
      const wasPlaying = playing;
      place(t);
      syncModels(0, drawingTime);
      if (o.openPhoto?.({
        view: views[currentPair?.a ?? (canWatch(focus) ? focus : 0)], player: views[0], time: t, fromReplay: true,
        hasCar: entry => views[cars.findIndex(c => c.entry === entry)]?.present,
        onClose: () => { playing = wasPlaying; refreshBar(); },
      })) playing = false;
    } else if (a === 'exit') return stop();
    refreshBar();
  }
  // 키보드 (다시 보는 중에만). 잡는 단계(capture)에서 먼저 받아 게임(Enter 다시 시작·Esc 메뉴)으로 가지 않게 막음
  window.addEventListener(
    'keydown',
    (e) => {
      if (!active || o.photoActive?.()) return;
      const inBar = bar && bar.contains(document.activeElement) && document.activeElement.tagName === 'BUTTON';
      const k = e.code;
      let used = true;
      const onSeek = document.activeElement?.matches('#rpBar .rp-seek');
      if (onSeek && ['ArrowLeft', 'ArrowRight', 'Home', 'End', 'PageUp', 'PageDown'].includes(k)) {
        e.stopImmediatePropagation();
        return;
      }
      if (k === 'Escape' || k === 'Backspace') act('exit');
      else if (k === 'Space' || k === 'Enter' || k === 'NumpadEnter') {
        if (inBar) {
          e.stopImmediatePropagation(); // 초점 버튼은 브라우저가 누름 (패드 A도 같은 버튼)
          if (k === 'Enter' || k === 'NumpadEnter') {
            e.preventDefault();
            document.activeElement.click();
          }
          return;
        }
        act('play');
      } else if (k === 'ArrowLeft') act('back');
      else if (k === 'ArrowRight') act('fwd');
      else if (k === 'ArrowUp') act('carPrev');
      else if (k === 'ArrowDown') act('carNext');
      else if (k === 'KeyC') act('cam');
      else if (k === 'KeyF' || k === 'Digit2') act('speed');
      else if (k === 'KeyH') act('highlights');
      else if (k === 'KeyJ') act('clipNext');
      else if (k === 'KeyP') act('photo');
      else used = false;
      if (used) {
        e.preventDefault();
        e.stopImmediatePropagation();
      }
    },
    true,
  );

  function start() {
    if (active || frames.length < 4) return false;
    active = true;
    makeViews();
    t0 = frameAt(0).t;
    t1 = frameAt(frames.length - 1).t;
    t = t0;
    playing = true;
    speed = 1;
    focus = 0;
    camMode = 'tv';
    highlightOnly = scrubbing = false;
    autoFocus = true;
    events = highlights.events.filter(e => e.time >= t0 && e.time <= t1).sort((a, b) => a.time - b.time);
    clips = highlights.clips(t0, t1);
    jumpTo(t0);
    lastTime = t0;
    animatedTime = NaN;
    savedFov = camera.fov;
    if (hooks.onStart) hooks.onStart();
    buildBar();
    refreshBar();
    const pb = bar.querySelector('[data-rp="play"]');
    if (pb) pb.focus({ preventScroll: true }); // 패드 A = 재생/멈춤
    return true;
  }
  function stop() {
    if (!active) return;
    active = false;
    if (bar) bar.remove();
    bar = null;
    const root = document.getElementById('results');
    root.classList.remove('rp');
    document.body.classList.remove('replaying');
    root.querySelectorAll(':scope > .res').forEach((e) => (e.style.display = ''));
    // 상대 모델은 원래대로 (다음 화면에서 opponents가 LOD·이름표를 다시 정함)
    model.root.visible = true;
    for (const c of cars || []) if (c.entry) { c.entry.lod = null; if (c.entry.model) c.entry.model.root.visible = true; }
    camera.fov = savedFov;
    camera.up.set(0, 1, 0);
    camera.updateProjectionMatrix();
    if (hooks.onExit) hooks.onExit();
    // 결과로 돌아오면 Enter 안내와 같은 기본 동작으로. 온라인은 같은 방 버튼을 우선해요.
    const rb = root.querySelector('[data-res="restart"]') || root.querySelector('.ra-main button, .ra-sub button');
    if (rb) rb.focus({ preventScroll: true });
  }
  let barT = 0;
  /** 다시 보는 중 매 화면 (main.js: 물리 대신 이것만) */
  function frame(dt) {
    if (!active) return;
    if (o.photoActive?.()) return;
    if (playing && !scrubbing) {
      t += dt * speed;
      const end = highlightOnly ? clips[clipIndex].to : t1;
      if (t >= end) {
        if (highlightOnly && clipIndex + 1 < clips.length) playClip(clipIndex + 1);
        else { t = end; playing = false; refreshBar(); }
      }
    }
    const motionDt = Math.min(.1, Math.abs(t - lastTime));
    lastTime = t;
    drawingTime = t;
    place(t);
    const directorView = views[currentPair?.a ?? (canWatch(focus) ? focus : 0)];
    if (t !== animatedTime || directorView !== animatedView) {
      hooks.animate?.(directorView, motionDt, t);
      animatedTime = t;
      animatedView = directorView;
    }
    updateCam(dt);
    syncModels(motionDt, drawingTime);
    barT += dt;
    if (barT > 0.1) {
      barT = 0;
      refreshBar();
    }
  }

  return {
    reset,
    sample,
    markFinish,
    start,
    stop,
    frame,
    get active() {
      return active;
    },
    /** 다시 볼 기록이 있는지 */
    has: () => frames.length >= 4,
    get frames() {
      return frames.length;
    },
    get bytes() { return recordedBytes; },
    get highlights() { return clips.map(clip => ({ ...clip })); },
    get duration() {
      return frames.length ? frameAt(frames.length - 1).t - frameAt(0).t : 0;
    },
    /** 테스트용 */
    get state() {
      return { t, t0, t1, playing, speed, camMode, focus, station: broadcast.station, shot, watched: currentPair?.a ?? focus, battle: currentPair?.b ?? null, highlightOnly, clipIndex, cars: cars ? cars.length : 0 };
    },
    act,
    /** 테스트용: 시작 뒤 sec초 위치로 */
    seek(sec) {
      highlightOnly = false; jumpTo(t0 + sec);
    },
  };
}
