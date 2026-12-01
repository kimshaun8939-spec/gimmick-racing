import { playUiSfx } from './uiSfx.js';

const motionPreference = matchMedia('(prefers-reduced-motion: reduce)');
const root = document.documentElement;
const ease = 'cubic-bezier(.22,.72,.25,1)';
const animations = new WeakMap();
const playing = new Set();
let active = null;

export const reducedMotion = () => motionPreference.matches || root.classList.contains('menu-reduce-motion');
const supported = () => typeof document.startViewTransition === 'function';

function animate(el, frames, options) {
  animations.get(el)?.cancel();
  const animation = el.animate(frames, options);
  animations.set(el, animation);
  playing.add(animation);
  const remove = () => playing.delete(animation);
  animation.finished.then(remove, remove);
  return animation;
}

export function enterView(el, direction = 'right', { duration = 236, distance = 18, delay = 0, sound } = {}) {
  if (el && sound) playUiSfx(sound, delay);
  if (!supported() || !el?.isConnected) return;
  const reduced = reducedMotion();
  const offset = { right: [distance, 0], left: [-distance, 0], up: [0, distance], down: [0, -distance] }[direction];
  const from = { opacity: reduced ? .55 : .66 };
  if (!reduced) from.translate = offset.map(n => n + 'px').join(' ');
  animate(el, [from, { opacity: 1, translate: 'none' }], {
    duration: reduced ? 100 : duration, delay: reduced ? 0 : delay, easing: ease, fill: 'backwards',
  });
}

export function enterList(items) {
  if (!supported() || reducedMotion()) return;
  Array.from(items).slice(0, 5).forEach((item, index) =>
    enterView(item, 'up', { distance: 7, duration: 200, delay: index * 22 })
  );
}

export function tabDirection(ids, previous, next) {
  return ids.indexOf(next) < ids.indexOf(previous) ? 'left' : 'right';
}

// Only the matching artwork is captured. The rest of the document stays live.
export function shareView(from, update, to, { direction = 'right', enter, artwork = 'card' } = {}) {
  finishViewTransition();
  if (!supported() || reducedMotion() || document.hidden || !from?.getClientRects().length) {
    update();
    enter?.(direction);
    return;
  }
  const original = from.style.viewTransitionName;
  from.style.viewTransitionName = 'menu-art';
  root.classList.add('menu-sharing');
  root.dataset.menuArtwork = artwork;
  let updated = false;
  let target;
  let targetOriginal;
  const clearNames = () => {
    from.style.viewTransitionName = original;
    if (target) target.style.viewTransitionName = targetOriginal;
    root.classList.remove('menu-sharing');
    delete root.dataset.menuArtwork;
  };
  const apply = (capture) => {
    if (updated) return;
    updated = true;
    from.style.viewTransitionName = original;
    update();
    if (!capture) return;
    target = to();
    if (target) {
      targetOriginal = target.style.viewTransitionName;
      target.style.viewTransitionName = 'menu-art';
    }
  };
  let transition;
  try {
    transition = document.startViewTransition(() => apply(true));
  } catch {
    clearNames();
    apply(false);
    enter?.(direction);
    return;
  }
  const job = active = { transition, apply, clearNames };
  transition.ready.catch(() => {}).then(() => {
    if (active === job) enter?.(direction);
  });
  transition.updateCallbackDone.catch(error => console.error(error));
  const finish = () => {
    if (active !== job) return;
    clearNames();
    active = null;
  };
  transition.finished.then(finish, finish);
}

export function finishViewTransition() {
  for (const animation of playing) animation.finish();
  playing.clear();
  if (!active) return;
  const job = active;
  active = null;
  job.transition.skipTransition();
  job.clearNames();
  // skipTransition still calls the browser's update callback later. Apply it
  // here once so a following key or press already sees the new menu and focus.
  job.apply(false);
}

if (supported()) {
  for (const type of ['pointerdown', 'keydown', 'click']) {
    window.addEventListener(type, finishViewTransition, { capture: true });
  }
  motionPreference.addEventListener('change', finishViewTransition);
}
