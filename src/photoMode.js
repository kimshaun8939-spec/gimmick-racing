import { designIcon } from './ui/icons.js';
import { t, displayCarName } from './i18n.js';
import * as THREE from 'three';
import { enterView } from './viewFx.js';
import { createCameraCollision } from './replayCam.js';
import { createPhotoGrade, PHOTO_FILTERS } from './photoGrade.js';

const { clamp, degToRad } = THREE.MathUtils;
const UP = new THREE.Vector3(0, 1, 0);
const MAX_RANGE = 145;
const LENS = [
  ['fov', t("viewing_angle"), 23, 105, 1, 55, '°'], ['roll', t("inclination"), -35, 35, 1, 0, '°'],
  ['focus', t("focal_length"), 2, 100, 1, 12, ' m'], ['blur', t("background_front_blur"), 0, 18, 1, 0, ''],
];
const COLOR = [
  ['exposure', t("exposure"), -2, 2, .1, 0, ' EV'], ['saturation', t("saturation"), 0, 2, .05, 1, ''],
  ['contrast', t("prepare"), .5, 1.65, .05, 1, ''], ['vignette', t("edge_dark"), 0, .9, .05, .14, ''],
];
const style = document.createElement('link');
style.rel = 'stylesheet';
style.href = new URL('./photoMode.css', import.meta.url).href;
document.head.appendChild(style);

function slider([key, name, min, max, step, value]) {
  return `<label class="ph-slider" data-row="${key}"><span>${name}</span><output></output>
    <input type="range" data-set="${key}" min="${min}" max="${max}" step="${step}" value="${value}"></label>`;
}

export function createPhotoMode(o) {
  const { camera, renderer, scene, track, scenery, model, opponents } = o;
  const grade = createPhotoGrade(renderer, scene, camera);
  const collision = createCameraCollision(track, scenery);
  const root = document.createElement('div');
  root.id = 'photoMode';
  root.hidden = true;
  root.innerHTML = `
    <div class="ph-view" aria-label="${t("filming_screen")}"></div>
    <canvas class="ph-hud" hidden></canvas>
    <section class="ph-panel" aria-label="${t("set_photo_mode")}">
      <header><h2>${designIcon('camera','',19)}${t("photo_mode")}</h2><button class="gm-btn small" data-ph="exit">${t("go_out")}</button></header>
      <div class="ph-tabs" role="group" aria-label="${t("shooting_settings")}">
        <button class="gm-btn small" data-tab="camera">${t("camera")}</button>
        <button class="gm-btn small" data-tab="color">${t("color_4")}</button>
        <button class="gm-btn small" data-tab="save">${t("storage")}</button>
      </div>
      <div class="ph-settings">
        <div data-pane="camera">
          <div class="ph-modes" role="group" aria-label="${t("camera_method")}">
            <button class="gm-btn small" data-ph="orbit">${t("around_the_car")}</button><button class="gm-btn small" data-ph="free">${t("free_flight")}</button>
          </div>
          ${LENS.map(slider).join('')}
          <p class="ph-depth" hidden>${t("it_turns_off_the_blur_at")}</p>
          <label data-sky hidden>${t("slot")} <select data-set="sky"></select></label>
        </div>
        <div data-pane="color" hidden>
          <label>${t("filter")} <select data-set="filter">${Object.entries(PHOTO_FILTERS).map(([id, f]) => `<option value="${id}">${f.label}</option>`).join('')}</select></label>
          ${COLOR.map(slider).join('')}
        </div>
        <div data-pane="save" hidden>
          <label><input type="checkbox" data-set="hud"> ${t("display_driving_information")}</label>
          <label><input type="checkbox" data-set="solo"> ${t("just_look_at_my_car")}</label>
          <label><input type="checkbox" data-set="caption"> ${t("put_the_name_of_the_game")}</label>
          <label>${t("size")} <select data-set="scale"><option value="1">${t("screen_size")}</option><option value="2">${t("double_the_screen")}</option></select></label>
        </div>
      </div>
      <footer>
        <button class="gm-btn small" data-ph="reset">${t("reset_2")}</button>
        <button class="gm-btn small" data-ph="share" hidden>${t("share_2")}</button>
        <button class="gm-btn small primary" data-ph="capture">${t("save_png")}</button>
      </footer>
      <p class="ph-status" role="status" hidden></p>
    </section>
    <div class="ph-shortcuts">
      <button class="gm-btn small" data-ph="panel" aria-expanded="true">${t("hide_settings")}</button>
      <span class="ph-mouse">${t("drag_rotation_wasd_direction_key_shift")}</span>
      <span class="ph-touch">${t("one_finger_rotation_two_fingers_zoom")}</span>
      <span class="ph-pad" hidden>${t("two_sticks_move_rotate_lt_rt")}</span>
    </div>`;
  document.body.appendChild(root);
  const panel = root.querySelector('.ph-panel');
  const view = root.querySelector('.ph-view');
  const hud = root.querySelector('.ph-hud');
  const status = root.querySelector('.ph-status');
  const share = root.querySelector('[data-ph="share"]');
  const fields = [...root.querySelectorAll('[data-set]')];
  const optics = [...LENS, ...COLOR];
  const keys = new Set(), pointers = new Map(), hiddenNodes = new Map();
  const anchor = new THREE.Vector3(), target = new THREE.Vector3(), position = new THREE.Vector3();
  const direction = new THREE.Vector3(), right = new THREE.Vector3(), forward = new THREE.Vector3();
  const desired = new THREE.Vector3(), displacement = new THREE.Vector3(), before = new THREE.Vector3();
  const worldY = new THREE.Vector3();
  const rendererSize = new THREE.Vector2();
  let active = false, dirty = false, source, saved, mode, yaw, pitch, distance, state, lastFocus, padButtons;
  let allowBlur, skyApi, captureId = 0;

  function textStatus(message = '') {
    status.hidden = !message;
    status.textContent = message;
  }

  function defaults() {
    const values = Object.fromEntries(optics.map(([key, , , , , value]) => [key, value]));
    return { ...values, filter: 'plain', hud: false, solo: false, caption: false, scale: 2, sky: skyApi?.saved };
  }

  function syncInputs() {
    for (const field of fields) {
      const key = field.dataset.set;
      if (field.type === 'checkbox') field.checked = state[key];
      else if (state[key] != null) field.value = state[key];
      if (field.type === 'range') field.previousElementSibling.value = state[key] + optics.find(row => row[0] === key)[6];
    }
    for (const x of ['orbit', 'free']) root.querySelector(`[data-ph="${x}"]`).setAttribute('aria-pressed', String(mode === x));
    hud.hidden = !state.hud;
  }

  function setTab(tab, animate = true) {
    for (const button of root.querySelectorAll('[data-tab]')) button.setAttribute('aria-pressed', String(button.dataset.tab === tab));
    for (const pane of root.querySelectorAll('[data-pane]')) pane.hidden = pane.dataset.pane !== tab;
    root.querySelector('.ph-settings').scrollTop = 0;
    if (animate) enterView(root.querySelector(`[data-pane="${tab}"]`), tab === 'camera' ? 'left' : 'right', { distance: 8 });
  }

  function setAngles(dir) {
    yaw = Math.atan2(dir.x, dir.z);
    pitch = Math.asin(clamp(dir.y, -.99, .99));
  }

  function resetRig() {
    target.copy(anchor);
    const car = source.view;
    direction.copy(car.fwd).negate().addScaledVector(car.up, .26);
    right.crossVectors(car.up, car.fwd).normalize();
    direction.addScaledVector(right, .66).normalize();
    direction.negate();
    setAngles(direction);
    distance = 9;
    mode = 'orbit';
    position.copy(anchor);
  }

  function frameSubject(useRaceCar, restoreReplayAngle = false) {
    const subject = useRaceCar ? source.player ?? source.view : source.view;
    anchor.copy(subject.pos).addScaledVector(subject.up, 1.04);
    resetRig();
    if (!restoreReplayAngle) return;
    direction.subVectors(anchor, saved.pos);
    const length = direction.length();
    if (length < 2 || length > 90) return;
    setAngles(direction.normalize());
    distance = length;
  }

  function visible(object, show) {
    if (!object) return;
    if (!hiddenNodes.has(object)) hiddenNodes.set(object, object.visible);
    object.visible = show;
  }

  function setCars() {
    visible(model.root, true);
    for (const e of opponents.entries) {
      const present = source.hasCar?.(e) ?? true;
      if (e.model?.root) visible(e.model.root, present && !state.solo);
      if (e.proxy) visible(e.proxy, false);
      visible(e.tag?.sprite, false);
    }
    for (const object of o.extraCars?.() ?? []) {
      if (object) visible(object, !state.solo && (hiddenNodes.get(object) ?? object.visible));
    }
  }

  function open(replaySource) {
    if (active) return false;
    source = replaySource ?? o.fromRace();
    if (!source) return false;
    active = true;
    saved = { pos: camera.position.clone(), quat: camera.quaternion.clone(), up: camera.up.clone(), fov: camera.fov, layers: camera.layers.mask };
    lastFocus = document.activeElement;
    o.showCar();
    collision.reset();
    frameSubject(false, source.fromReplay);
    allowBlur = o.quality() !== 'low' && grade.depthSupported;
    for (const key of ['focus', 'blur']) root.querySelector(`[data-row="${key}"]`).hidden = !allowBlur;
    const depth = root.querySelector('.ph-depth');
    depth.hidden = allowBlur;
    depth.textContent = grade.depthSupported ? t("it_turns_off_the_blur_at") : t("blur_is_not_available_on_this");
    const skyField = root.querySelector('[data-sky]');
    skyApi = scenery.photoTimeOfDay;
    skyField.hidden = !skyApi;
    if (skyApi) {
      skyApi = { ...skyApi, saved: skyApi.get() };
      skyField.lastElementChild.replaceChildren(...skyApi.options.map(({ id, name }) => new Option(name, id)));
    }
    state = defaults();
    setCars();
    setTab('camera', false);
    syncInputs();
    textStatus();
    padButtons = readPad()?.buttons.map(button => button.pressed) ?? [];
    share.hidden = !navigator.share || !navigator.canShare?.({ files: [new File([''], 'photo.png', { type: 'image/png' })] });
    panel.hidden = false;
    root.querySelector('[data-ph="panel"]').setAttribute('aria-expanded', 'true');
    root.querySelector('[data-ph="panel"]').textContent = t("hide_settings");
    root.hidden = false;
    document.body.classList.add('photo-active');
    root.querySelector('[data-tab="camera"]').focus({ preventScroll: true });
    enterView(panel, 'right');
    dirty = true;
    return true;
  }

  function close() {
    if (!active) return;
    active = false;
    captureId++;
    root.hidden = true;
    document.body.classList.remove('photo-active');
    keys.clear();
    pointers.clear();
    for (const [object, was] of hiddenNodes) object.visible = was;
    hiddenNodes.clear();
    if (skyApi) skyApi.set(skyApi.saved);
    grade.release();
    camera.position.copy(saved.pos);
    camera.quaternion.copy(saved.quat);
    camera.up.copy(saved.up);
    camera.fov = saved.fov;
    camera.layers.mask = saved.layers;
    camera.updateProjectionMatrix();
    source.onClose?.();
    if (lastFocus?.isConnected) lastFocus.focus({ preventScroll: true });
    o.onClose();
  }

  function basis() {
    direction.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
    forward.set(direction.x, 0, direction.z).normalize();
    right.crossVectors(forward, UP);
  }

  function rotate(dx, dy) {
    yaw -= dx;
    pitch = clamp(pitch - dy, -1.49, 1.49);
    dirty = true;
  }

  function move(x, y, z) {
    basis();
    displacement.copy(right).multiplyScalar(x).addScaledVector(forward, z).addScaledVector(UP, y);
    const point = mode === 'orbit' ? target : position;
    desired.copy(point).add(displacement).sub(anchor).clampLength(0, mode === 'orbit' ? 36 : MAX_RANGE).add(anchor);
    if (mode === 'orbit') {
      before.copy(target);
      collision.move(target, desired, target);
      // Keep the orbit pivot accessible from the car when panning around a corner.
      collision.sweep(anchor, target, target);
      if (before.distanceToSquared(target) < 1e-8) return;
    } else collision.move(position, desired, position);
    dirty = true;
  }

  function zoom(amount) {
    if (mode === 'orbit') distance = clamp(distance * Math.exp(amount), 1.8, 90);
    else move(0, 0, -amount * 12);
    dirty = true;
  }

  function updateCamera() {
    basis();
    if (mode === 'orbit') {
      desired.copy(target).addScaledVector(direction, -distance);
      collision.move(target, desired, position);
      direction.subVectors(target, position).normalize();
    }
    camera.position.copy(position);
    camera.up.copy(UP);
    camera.lookAt(worldY.copy(position).add(direction));
    camera.rotateZ(degToRad(state.roll));
    camera.fov = state.fov;
    camera.updateProjectionMatrix();
  }

  function setMode(next) {
    if (mode === next) return;
    updateCamera();
    if (next === 'orbit') resetRig();
    else { camera.getWorldDirection(direction); setAngles(direction); }
    mode = next;
    syncInputs();
    dirty = true;
  }

  function paintHud(canvas, width, height, caption = false) {
    const ctx = canvas.getContext('2d');
    const scale = Math.min(width / 1150, height / 560);
    ctx.save();
    ctx.scale(scale, scale);
    const w = width / scale, h = height / scale;
    if (state.hud) {
      const kph = Math.round(Math.abs(source.view.forwardSpeed ?? source.view.speed ?? 0) * 3.6);
      const time = Math.max(0, source.time ?? 0);
      const clock = Math.floor(time / 60) + ':' + (time % 60).toFixed(1).padStart(4, '0');
      ctx.fillStyle = '#101116de';
      ctx.fillRect(18, 18, 162, 32);
      ctx.fillStyle = '#ff4e59';
      ctx.fillRect(18, 18, 3, 32);
      ctx.font = 'bold 15px "Pretendard", "Malgun Gothic", sans-serif';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#f8f7fa';
      ctx.fillText(clock + '  ·  ' + kph + ' km/h', 29, 34, 145);
    }
    if (caption) {
      const text = `${t("gimmick_racing")}  ` + o.mapName + '  /  ' + displayCarName(o.carName);
      ctx.font = 'bold 15px "Pretendard", "Malgun Gothic", sans-serif';
      const box = Math.min(w - 32, ctx.measureText(text).width + 28);
      ctx.fillStyle = '#101116df';
      ctx.fillRect(16, h - 48, box, 30);
      ctx.fillStyle = '#ff4e59';
      ctx.fillRect(16, h - 48, 3, 30);
      ctx.fillStyle = '#fff';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, 29, h - 33, box - 24);
    }
    ctx.restore();
  }

  function draw() {
    updateCamera();
    grade.draw(state, allowBlur);
    if (state.hud) {
      hud.width = root.clientWidth;
      hud.height = root.clientHeight;
      paintHud(hud, hud.width, hud.height);
    }
    dirty = false;
  }

  function capture() {
    updateCamera();
    renderer.getSize(rendererSize);
    const ratio = renderer.getPixelRatio();
    const w = rendererSize.x, h = rendererSize.y;
    // Limit by the framebuffer, viewport and a mobile-friendly pixel budget.
    const gl = renderer.getContext();
    const viewport = gl.getParameter(gl.MAX_VIEWPORT_DIMS);
    const edge = Math.min(renderer.capabilities.maxTextureSize, gl.getParameter(gl.MAX_RENDERBUFFER_SIZE));
    const scale = Math.min(state.scale, edge / w, edge / h, viewport[0] / w, viewport[1] / h, Math.sqrt(8_400_000 / (w * h)));
    const output = document.createElement('canvas');
    output.width = Math.max(1, Math.floor(w * scale));
    output.height = Math.max(1, Math.floor(h * scale));
    try {
      renderer.setPixelRatio(1);
      renderer.setSize(output.width, output.height, false);
      grade.draw(state, allowBlur);
      output.getContext('2d').drawImage(renderer.domElement, 0, 0);
      paintHud(output, output.width, output.height, state.caption);
    } finally {
      renderer.setPixelRatio(ratio);
      renderer.setSize(w, h, false);
      draw();
    }
    return output;
  }

  function save(useShare) {
    const id = ++captureId;
    try {
      const output = capture();
      textStatus(t("preparing_for_a_picture"));
      output.toBlob(async (blob) => {
        if (!active || id !== captureId) return;
        if (!blob) { textStatus(t("i_can_t_make_a_picture")); return; }
        const name = `gimmick-racing-${Date.now()}.png`;
        const file = new File([blob], name, { type: 'image/png' });
        if (useShare && navigator.canShare?.({ files: [file] })) {
          try {
            await navigator.share({ files: [file], title: t("gimmick_racing_2") });
            if (active && id === captureId) textStatus(t("i_shared_a_picture"));
            return;
          } catch (error) {
            if (!active || id !== captureId) return;
            if (error.name === 'AbortError') { textStatus(); return; }
          }
        }
        const link = document.createElement('a');
        const url = URL.createObjectURL(blob);
        link.href = url;
        link.download = name;
        root.append(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 4000);
        textStatus(t("i_downloaded_the_picture_of", { v0: output.width, v1: output.height }));
      }, 'image/png');
    } catch {
      textStatus(t("can_t_save_photos_please_try"));
    }
  }

  function action(action) {
    if (action === 'exit') close();
    else if (action === 'capture' || action === 'share') save(action === 'share');
    else if (action === 'orbit' || action === 'free') setMode(action);
    else if (action === 'reset') {
      state = defaults();
      if (skyApi) skyApi.set(skyApi.saved);
      frameSubject(false, source.fromReplay);
      setCars();
      syncInputs();
      textStatus();
      dirty = true;
    } else if (action === 'panel') {
      panel.hidden = !panel.hidden;
      const b = root.querySelector('[data-ph="panel"]');
      b.setAttribute('aria-expanded', String(!panel.hidden));
      b.textContent = panel.hidden ? t("open_settings") : t("hide_settings");
      if (panel.hidden) b.focus();
      else { root.querySelector('[data-tab][aria-pressed="true"]').focus(); enterView(panel, 'right'); }
    }
  }

  root.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (b?.dataset.tab) setTab(b.dataset.tab);
    if (b?.dataset.ph) action(b.dataset.ph);
  });
  root.addEventListener('input', e => {
    const field = e.target, key = field.dataset.set;
    if (!key) return;
    state[key] = field.type === 'checkbox' ? field.checked : ['range', 'number'].includes(field.type) || key === 'scale' ? Number(field.value) : field.value;
    if (key === 'sky') skyApi?.set(state.sky);
    if (key === 'solo') {
      setCars();
      if (source.player && source.player !== source.view) frameSubject(state.solo, !state.solo);
    }
    syncInputs();
    dirty = true;
  });

  view.addEventListener('pointerdown', e => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (pointers.size >= 2) return;
    document.activeElement?.blur();
    pointers.set(e.pointerId, [e.clientX, e.clientY]);
    view.setPointerCapture(e.pointerId);
    e.preventDefault();
  });
  view.addEventListener('pointermove', e => {
    const old = pointers.get(e.pointerId);
    if (!old) return;
    const [x, y] = old;
    const dx = e.clientX - x, dy = e.clientY - y;
    pointers.set(e.pointerId, [e.clientX, e.clientY]);
    if (pointers.size === 1) rotate(dx * .006, dy * .006);
    else {
      const [ox, oy] = [...pointers].find(([id]) => id !== e.pointerId)[1];
      const a = Math.max(12, Math.hypot(x - ox, y - oy));
      const b = Math.max(12, Math.hypot(e.clientX - ox, e.clientY - oy));
      zoom(Math.log(a / b));
      const pan = mode === 'orbit' ? distance * .0016 : .033;
      move(-dx * pan, dy * pan, 0);
    }
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) view.addEventListener(type, e => pointers.delete(e.pointerId));
  view.addEventListener('wheel', e => {
    e.preventDefault();
    zoom(clamp(e.deltaY * (e.deltaMode === 1 ? .025 : .002), -.55, .55));
  }, { passive: false });

  const moves = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyQ', 'KeyE']);
  window.addEventListener('keydown', e => {
    if (!active) return;
    e.stopImmediatePropagation();
    if (e.gmPad) { e.preventDefault(); return; }
    if (e.code === 'Escape') { e.preventDefault(); close(); }
    else if (moves.has(e.code) && !(e.code.startsWith('Arrow') && document.activeElement?.matches('input, select'))) {
      e.preventDefault();
      keys.add(e.code);
    } else if (e.code === 'Tab') {
      const list = focusable();
      const index = list.indexOf(document.activeElement);
      e.preventDefault();
      list[(index < 0 ? (e.shiftKey ? list.length - 1 : 0) : (index + (e.shiftKey ? -1 : 1) + list.length) % list.length)]?.focus();
    } else if (e.code === 'KeyP' && !e.repeat) { e.preventDefault(); save(false); }
  }, true);
  window.addEventListener('keyup', e => { if (active && moves.has(e.code)) { keys.delete(e.code); e.stopImmediatePropagation(); } }, true);
  window.addEventListener('blur', () => { keys.clear(); pointers.clear(); });
  window.addEventListener('resize', () => { dirty = true; });

  function readPad() {
    try { return Array.from(navigator.getGamepads?.() ?? []).find(g => g?.connected && (g.mapping === 'standard' || g.axes.length >= 4)); }
    catch { return null; }
  }

  function focusable() { return [...root.querySelectorAll('button, input, select')].filter(el => el.offsetParent && !el.disabled); }
  function padFrame(dt) {
    const gp = readPad();
    root.querySelector('.ph-pad').hidden = !gp;
    if (!gp) { padButtons = []; return; }
    const press = i => gp.buttons[i]?.pressed && !padButtons[i];
    const axis = i => Math.abs(gp.axes[i] ?? 0) > .15 ? gp.axes[i] : 0;
    const moving = axis(0) || axis(1) || gp.buttons[6]?.value || gp.buttons[7]?.value;
    if (moving) move(axis(0) * dt * 12, ((gp.buttons[7]?.value ?? 0) - (gp.buttons[6]?.value ?? 0)) * dt * 10, -axis(1) * dt * 12);
    if (axis(2) || axis(3)) rotate(axis(2) * dt * 2, axis(3) * dt * 1.5);
    if (press(12) || press(13)) {
      const list = focusable(), index = list.indexOf(document.activeElement);
      list[(index < 0 ? 0 : (index + (press(12) ? -1 : 1) + list.length) % list.length)]?.focus();
    }
    if (press(14) || press(15)) {
      const f = document.activeElement, sign = press(14) ? -1 : 1;
      if (f?.type === 'range') (sign < 0 ? f.stepDown() : f.stepUp());
      else if (f?.tagName === 'SELECT') f.selectedIndex = clamp(f.selectedIndex + sign, 0, f.options.length - 1);
      if (f?.type === 'range' || f?.tagName === 'SELECT') f.dispatchEvent(new Event('input', { bubbles: true }));
    }
    if (press(0)) document.activeElement?.click();
    if (press(2) && active) save(false);
    if (press(3)) setMode(mode === 'orbit' ? 'free' : 'orbit');
    if (press(1) || press(9)) close();
    padButtons = gp.buttons.map(button => button.pressed);
  }

  function frame(dt) {
    if (!active) return;
    padFrame(dt);
    if (!active) return;
    const axis = (positive, otherPositive, negative, otherNegative) =>
      Number(keys.has(positive) || keys.has(otherPositive)) - Number(keys.has(negative) || keys.has(otherNegative));
    if (keys.size) {
      const step = dt * (mode === 'orbit' ? Math.max(5, distance * .65) : 15);
      move(axis('KeyD', 'ArrowRight', 'KeyA', 'ArrowLeft') * step, axis('KeyE', null, 'KeyQ', null) * step,
        axis('KeyW', 'ArrowUp', 'KeyS', 'ArrowDown') * step);
    }
    if (dirty) draw();
  }

  return { open, close, frame, get active() { return active; } };
}
