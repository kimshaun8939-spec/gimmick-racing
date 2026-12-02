import { t } from './i18n.js';
import { settings } from './settings.js';
import {
  drawTouchButtons, fitTouchButton, measureTouchButtons, positionTouchButtons,
  readTouchLayout, saveTouchLayout, touchButtons, touchButtonsOverlap,
} from './touch.js';

const css = document.createElement('link');
css.rel = 'stylesheet';
css.href = new URL('./touchEdit.css', import.meta.url).href;
document.head.appendChild(css);

export function openTouchEditor() {
  if (document.querySelector('.te-dialog[open]')) return;
  const dialog = document.createElement('dialog');
  dialog.className = 'te-dialog';
  dialog.setAttribute('aria-labelledby', 'te-title');
  dialog.innerHTML = `
    <div class="te-shell">
      <header><h2 id="te-title">${t('touch_edit_title')}</h2><p>${t('touch_edit_hint')}</p></header>
      <div class="te-stage"><div class="te-frame"><div class="te-preview fly btnsteer">${touchButtons()}</div></div></div>
      <div class="te-tools">
        <strong class="te-selection"></strong>
        <label>${t('button_size')} <output for="te-size"></output><input id="te-size" type="range" min="60" max="160" step="1"></label>
        <label>${t('touch_edit_opacity')} <output for="te-opacity"></output><input id="te-opacity" type="range" min="20" max="100" step="1"></label>
        <p class="te-status" role="status"></p>
        <footer>
          <button type="button" class="gm-btn small" data-te="reset">${t('touch_edit_reset')}</button>
          <button type="button" class="gm-btn small" data-te="cancel">${t('cancel')}</button>
          <button type="button" class="gm-btn small primary" data-te="save">${t('storage')}</button>
        </footer>
      </div>
    </div>`;
  const stage = dialog.querySelector('.te-stage');
  const frame = dialog.querySelector('.te-frame');
  const preview = dialog.querySelector('.te-preview');
  const size = dialog.querySelector('#te-size');
  const opacity = dialog.querySelector('#te-opacity');
  const status = dialog.querySelector('.te-status');
  const selection = dialog.querySelector('.te-selection');
  const save = dialog.querySelector('[data-te="save"]');
  let draft = readTouchLayout();
  let selected = 'throttle';
  let geometry, positions, drag, invalid;

  const buttonFor = id => geometry.buttons.find(button => button.id === id);
  function render() {
    const placed = invalid ? { ...positions, [selected]: invalid } : positions;
    drawTouchButtons(preview, geometry, placed);
    for (const { el, id } of geometry.buttons) {
      const active = id === selected;
      el.setAttribute('aria-pressed', String(active));
      el.classList.toggle('te-conflict', !!invalid && (active || touchButtonsOverlap(invalid, positions[id])));
    }
    selection.textContent = buttonFor(selected).el.getAttribute('aria-label');
    size.value = Math.round(placed[selected].scale * 100);
    opacity.value = Math.round(placed[selected].opacity * 100);
    size.previousElementSibling.value = `${size.value}%`;
    opacity.previousElementSibling.value = `${opacity.value}%`;
    status.textContent = invalid ? t('touch_edit_conflict') : '';
    save.disabled = !!invalid;
  }

  function reflow() {
    const width = document.documentElement.clientWidth, height = document.documentElement.clientHeight;
    if (!width || !height || !stage.clientWidth || !stage.clientHeight) return;
    const ratio = Math.min(stage.clientWidth / width, stage.clientHeight / height, 1);
    frame.style.width = `${width * ratio}px`;
    frame.style.height = `${height * ratio}px`;
    preview.style.width = `${width}px`;
    preview.style.height = `${height}px`;
    preview.style.transform = `scale(${ratio})`;
    preview.dataset.size = settings.get('touchSize');
    geometry = measureTouchButtons(preview);
    positions = positionTouchButtons(geometry, draft);
    drag = invalid = null;
    render();
  }

  function change(x, y, scale, alpha) {
    const next = fitTouchButton(buttonFor(selected), x, y, scale, alpha, geometry.bounds);
    invalid = Object.entries(positions).some(([id, other]) => id !== selected && touchButtonsOverlap(next, other)) ? next : null;
    if (!invalid) {
      positions[selected] = next;
      draft[selected] = { x: next.x / geometry.width, y: next.y / geometry.height, scale, opacity: alpha };
    }
    render();
  }

  function release() {
    drag = invalid = null;
    render();
  }
  function pointerPosition(e) {
    const rect = preview.getBoundingClientRect();
    const ratio = rect.width / geometry.width;
    return { x: (e.clientX - rect.left) / ratio, y: (e.clientY - rect.top) / ratio };
  }
  preview.addEventListener('pointerdown', e => {
    const el = e.target.closest('[data-touch-key]');
    if (!el || e.button !== 0 || drag) return;
    e.preventDefault();
    el.focus({ preventScroll: true });
    el.setPointerCapture(e.pointerId);
    selected = el.dataset.touchKey;
    const pointer = pointerPosition(e);
    const { x, y } = positions[selected];
    drag = { id: e.pointerId, dx: pointer.x - x, dy: pointer.y - y };
    invalid = null;
    render();
  });
  preview.addEventListener('pointermove', e => {
    if (drag?.id !== e.pointerId) return;
    const { x, y } = pointerPosition(e);
    const { scale, opacity } = positions[selected];
    change(x - drag.dx, y - drag.dy, scale, opacity);
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    preview.addEventListener(type, e => { if (drag?.id === e.pointerId) release(); });
  }
  preview.addEventListener('click', e => {
    const el = e.target.closest('[data-touch-key]');
    if (!el || drag) return;
    selected = el.dataset.touchKey;
    release();
  });
  preview.addEventListener('keydown', e => {
    const el = e.target.closest('[data-touch-key]');
    const delta = { ArrowLeft: [-4, 0], ArrowRight: [4, 0], ArrowUp: [0, -4], ArrowDown: [0, 4] }[e.key];
    if (!el || !delta) return;
    e.preventDefault();
    selected = el.dataset.touchKey;
    const { x, y, scale, opacity } = positions[selected];
    change(x + delta[0], y + delta[1], scale, opacity);
  });
  preview.addEventListener('focusout', () => { if (invalid && !drag) release(); });
  size.addEventListener('input', () => {
    const { x, y, opacity } = positions[selected];
    change(x, y, Number(size.value) / 100, opacity);
  });
  size.addEventListener('change', release);
  opacity.addEventListener('input', () => {
    positions[selected].opacity = Number(opacity.value) / 100;
    draft[selected] = { ...draft[selected], opacity: positions[selected].opacity };
    render();
  });
  dialog.querySelector('[data-te="reset"]').onclick = () => { draft = {}; reflow(); };
  dialog.querySelector('[data-te="cancel"]').onclick = () => dialog.close();
  save.onclick = () => {
    if (saveTouchLayout(draft)) dialog.close();
    else status.textContent = t('touch_edit_save_error');
  };

  document.body.appendChild(dialog);
  dialog.showModal();
  reflow();
  const resize = new ResizeObserver(reflow);
  resize.observe(stage);
  window.addEventListener('resize', reflow);
  dialog.addEventListener('close', () => {
    resize.disconnect();
    window.removeEventListener('resize', reflow);
    dialog.remove();
  }, { once: true });
}
