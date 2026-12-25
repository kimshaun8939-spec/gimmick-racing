// 코너 3박자 소리: 도 → 미 → 솔, 셋 다면 짧은 화음. 연속으로 다 맞히면 전체가 한 음계씩 올라감 (최대 4단계)
//   크기는 설정의 전체·효과음 볼륨과 N 음소거를 그대로 따름 (audioMix.js의 'fx' 버스)
import { audioLevel, createAudioBus } from './audioMix.js';

const ROOT = 523.25; // 도
const NOTE = { brake: 0, apex: 4, exit: 7 }; // 반음
const STEP = [0, 2, 4, 7]; // 연속 단계마다 올리는 반음
const CHORD = [0, 4, 7, 12];
const VOLUME = 0.05;

let ctx = null;

/** 맑은 종소리 하나: 기본음 + 여린 배음, 빠르게 사라짐 */
function bell(semitone, at, volume, length) {
  const t = ctx.currentTime + at, f = ROOT * 2 ** (semitone / 12);
  for (const [mul, vol, len] of [[1, 1, 1], [3, 0.16, 0.45]]) {
    const o = ctx.createOscillator(), g = ctx.createGain(), end = t + length * len;
    o.frequency.value = f * mul;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(volume * vol, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, end);
    o.connect(g).connect(ctx.destination);
    o.start(t);
    o.stop(end + 0.02);
    o.onended = () => { o.disconnect(); g.disconnect(); };
  }
}
function ready() {
  if (!audioLevel('fx')) return false;
  ctx ||= createAudioBus('fx');
  if (ctx?.state === 'suspended') ctx.resume().catch(() => {});
  return !!ctx;
}
export function playBeat(kind, q, level) {
  if (ready()) bell(NOTE[kind] + STEP[level], 0, VOLUME * (0.6 + 0.4 * q), 0.24);
}
/** 탈출 음 바로 뒤에 이어지는 화음 */
export function playFull(level) {
  if (!ready()) return;
  CHORD.forEach((n, i) => bell(n + STEP[level], 0.07 + i * 0.028, VOLUME * 0.62, 0.5));
}
