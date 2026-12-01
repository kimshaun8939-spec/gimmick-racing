import { t } from './i18n.js';
export const HIGHLIGHT_NAMES = { pass: t("overtaken"), battle: t("close_battle"), jump: t("jump"), shortcut: t("shortcut_2"), pit: t("feet") };
const PRIORITY = { battle: 1, jump: 2, shortcut: 3, pit: 4, pass: 5 };

export function createReplayHighlights(track) {
  const events = [];
  const states = [];
  const pairs = new Map();
  let lastT = 0;

  function add(kind, time, a, b = a) {
    for (let i = events.length - 1; i >= 0 && time - events[i].time < 7; i--) {
      const e = events[i];
      if (e.kind === kind && ((e.a === a && e.b === b) || (e.a === b && e.b === a))) return;
    }
    events.push({ kind, time, a, b });
  }

  function sample(time, cars, playerProgress, firstFrame) {
    const dt = Math.min(.2, Math.max(0, time - lastT));
    lastT = time;
    cars.forEach(({ src: car, entry, visible }, i) => {
      if (!visible) return;
      const s = states[i] ??= { air: 0, shortcut: 0, latched: false, pit: false, jump: false };
      s.progress = entry ? entry.progress : playerProgress();
      s.speed = Math.abs(car.forwardSpeed ?? car.speed ?? 0);
      const jumping = !car.grounded && !car.flying && car.mode !== 'boat' && s.speed > 9;
      s.air = jumping ? s.air + dt : 0;
      if (s.air >= .38 && !s.jump) { s.jump = true; add('jump', time - s.air / 2, i); }
      if (!jumping) s.jump = false;

      const shortcut = !car.flying && (track.onShortcut?.(car.pos) || track.onAltPath?.(car.pos));
      s.shortcut = shortcut ? s.shortcut + dt : 0;
      if (s.shortcut >= .5 && !s.latched) { s.latched = true; add('shortcut', time - s.shortcut / 2, i); }
      if (!shortcut) s.latched = false;
      const pit = !!track.onPitLane?.(car.pos) || ['lane', 'entry', 'approach', 'service', 'exit'].includes(car.pit?.phase);
      if (pit && !s.pit) add('pit', time, i);
      s.pit = pit;
    });

    if (time >= 2) for (let a = 0; a < cars.length; a++) {
      const available = cars[a].visible && states[a].speed >= 6 && !cars[a].entry?.finished;
      for (let b = a + 1; b < cars.length; b++) {
        const key = a + ':' + b;
        const pair = pairs.get(key);
        const close = available && cars[b].visible && !cars[b].entry?.finished && states[b].speed >= 6 &&
          cars[a].src.pos.distanceToSquared(cars[b].src.pos) < 15 ** 2 &&
          cars[a].src.fwd.dot(cars[b].src.fwd) > .55;
        if (!close) { if (pair) pairs.delete(key); continue; }
        const delta = (states[a].progress - states[b].progress) * track.length;
        if (!Number.isFinite(delta) || Math.abs(delta) > 40) { pairs.delete(key); continue; }
        const ahead = Math.abs(delta) > 2 ? Math.sign(delta) : 0;
        const p = pair ?? { ahead, time, battle: false };
        if (!pair) pairs.set(key, p);
        if (ahead && p.ahead && ahead !== p.ahead) add('pass', time, ahead > 0 ? a : b, ahead > 0 ? b : a);
        if (ahead) p.ahead = ahead;
        if (!p.battle && time - p.time >= .7) { p.battle = true; add('battle', time, a, b); }
      }
    }
    while (events.length && events[0].time < firstFrame) events.shift();
  }

  function clips(start, end) {
    const out = [];
    for (const e of [...events].sort((a, b) => a.time - b.time || PRIORITY[b.kind] - PRIORITY[a.kind])) {
      const prior = out.at(-1);
      if (prior && e.time - prior.time < (e.kind === prior.kind ? 9 : 3)) {
        if (PRIORITY[e.kind] <= PRIORITY[prior.kind]) continue;
        out.pop();
      }
      const from = Math.max(start, Math.min(e.time - 4, end - 9));
      out.push({ ...e, from, to: Math.min(end, from + 9) });
    }
    return out;
  }

  return { sample, clips, events, reset() { events.length = states.length = lastT = 0; pairs.clear(); } };
}
