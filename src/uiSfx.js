import { audioLevel, audioUnlocked, createAudioBus } from './audioMix.js';

// 같은 음계와 짧은 타격음으로 메뉴와 보상 소리를 맞춘다.
const cues = {
  move:    [[0, 392, .065, .028]],
  select:  [[0, 523.25, .10, .041], [.045, 783.99, .105, .028]],
  back:    [[0, 523.25, .075, .035], [.038, 392, .079, .023]],
  toggle:  [[0, 659.25, .078, .03], [.025, 783.99, .071, .018]],
  tab:     [[0, 587.33, .08, .033], [.039, 880, .095, .019]],
  buy:     [[0, 523.25, .11, .038], [.057, 659.25, .11, .032], [.11, 1046.5, .21, .025]],
  success: [[0, 392, .09, .041], [.061, 659.25, .12, .035], [.119, 783.99, .17, .032], [.165, 1046.5, .19, .025]],
  fail:    [[0, 349.23, .10, .031], [.079, 261.63, .17, .025]],
  level:   [[0, 392, .145, .034], [.067, 523.25, .16, .034], [.133, 783.99, .18, .03], [.201, 1046.5, .23, .027]],
  record:  [[0, 523.25, .17, .041], [.079, 659.25, .17, .037], [.153, 783.99, .19, .033], [.236, 1046.5, .26, .028]],
  lap:     [[0, 659.25, .12, .029], [.075, 783.99, .155, .025]],
};

function scheduleUiCue(ctx, kind, at) {
  const oscillators = [];
  for (const [offset, frequency, duration, volume] of cues[kind] ?? cues.move) {
    const t = at + offset, end = t + duration;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = offset === 0 ? 'triangle' : 'sine';
    o.frequency.value = frequency;
    g.gain.setValueAtTime(.0001, t);
    g.gain.exponentialRampToValueAtTime(volume, t + .009);
    g.gain.exponentialRampToValueAtTime(.0001, end);
    o.connect(g).connect(ctx.destination);
    o.start(t);
    o.stop(end + .012);
    o.onended = () => { o.disconnect(); g.disconnect(); };
    oscillators.push(o);
  }
  return () => { for (const o of oscillators) try { o.stop(); } catch {} };
}

let ctx, lastKind, lastAt = -10;
export function playUiSfx(kind = 'move', delayMs = 0) {
  if (!audioLevel('ui') || !audioUnlocked()) return;
  try {
    ctx ||= createAudioBus('ui');
    if (!ctx) return;
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    const t = ctx.currentTime;
    if (kind === lastKind && t - lastAt < (kind === 'move' ? .048 : .095)) return;
    lastAt = t;
    lastKind = kind;
    return scheduleUiCue(ctx, kind, t + Math.max(0, Math.min(1500, delayMs)) / 1000);
  } catch { /* 일부 기기에서는 소리를 사용할 수 없다. */ }
}
