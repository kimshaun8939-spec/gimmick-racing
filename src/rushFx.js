import { t } from './i18n.js';
// 러시 게이지 화면·소리 (2026-12-25). 규칙은 rush.js, 모양은 rush.css
//   PC: 속도계 바로 위 게이지(#slipDock 맨 아래 칸). 휴대폰: 가속 버튼 옆 러시 버튼(touch.js .tc-rush)이 게이지를 겸함
//   글자·막대는 값이 바뀔 때만 고침 (매 프레임 DOM을 안 건드림)
import { designIcon } from './ui/icons.js';
import { keyName } from './input.js';
import { rushLabel } from './rush.js';

const HINT_KEY = 'gimmick.rushHint';
const NOTE_SEC = 1.5;

export function createRushFx(s) {
  const R = s.R;
  const box = document.createElement('div');
  box.id = 'rushBox';
  box.innerHTML = `<div class="ru-note" aria-live="off"></div>
    <div class="ru-row">${designIcon('bolt', '⚡', 15)}<b>${t('rush')}</b><kbd></kbd><em></em></div>
    <div class="ru-bar"><i></i><u style="left:${R.min}%"></u></div>`;
  (document.getElementById('slipDock') || document.body).appendChild(box);
  const note = box.querySelector('.ru-note'), kbd = box.querySelector('kbd'), heat = box.querySelector('em'), fill = box.querySelector('.ru-bar i');
  let btn = null; // 터치 버튼
  const shown = { gauge: -1, mul: 0, key: '', up: -1 };
  const flags = {};
  const flag = (name, on) => {
    if (flags[name] === on) return;
    flags[name] = on;
    box.classList.toggle(name, on);
    if (btn) btn.classList.toggle(name, on);
  };
  let keyAt = 0, noteAt = -9, noteAdd = 0, noteId = '', hitN = 0, hintAt = 0, hintDone = false, wasOn = false, wasFull = false, last = 0;
  try {
    hintDone = !!localStorage.getItem(HINT_KEY);
  } catch {}

  function setNote(text, hint = false) {
    note.textContent = text;
    note.classList.toggle('hint', hint);
    note.classList.toggle('on', !!text);
  }
  /** 처음 한 번: 쓸 만큼 모이면 게이지 옆에 짧게 알려 줌 */
  function hint(now) {
    if (hintDone) return;
    if (!hintAt && s.gauge >= 40 && s.ready) {
      hintAt = now;
      setNote(t(document.body.classList.contains('touch-on') ? 'rush_hint_touch' : 'rush_hint', { v0: keyName('rush') }), true);
    }
    if (hintAt && (s.active || now - hintAt > 9)) {
      hintDone = true;
      setNote('');
      try {
        localStorage.setItem(HINT_KEY, 'seen');
      } catch {}
    }
  }
  function notes(now) {
    if (s.hit && s.hit.n !== hitN) {
      const same = rushLabel(s.hit.id) === rushLabel(noteId) && now - noteAt < NOTE_SEC;
      noteAdd = (same ? noteAdd : 0) + s.hit.add;
      hitN = s.hit.n;
      noteId = s.hit.id;
      noteAt = now;
      const text = rushLabel(noteId);
      if (noteAdd >= 1 && !(hintAt && !hintDone)) setNote(`${text} +${Math.round(noteAdd)}`.trim());
    } else if (noteAt > 0 && now - noteAt > NOTE_SEC) {
      noteAt = -9;
      if (!hintAt || hintDone) setNote('');
    }
  }

  const sound = createRushSound();
  function update(on) {
    if (on !== flags.show) {
      flag('show', on);
      document.body.classList.toggle('rush-on', on);
      btn = document.querySelector('#touchCtl .tc-rush');
    }
    if (!on) {
      sound.hold(false);
      wasOn = false;
      return;
    }
    const now = performance.now() / 1000;
    if (now < last) return;
    last = now;
    const g = Math.floor(s.gauge);
    if (g !== shown.gauge) {
      shown.gauge = g;
      fill.style.transform = `scaleX(${g / 100})`;
      if (btn) btn.style.setProperty('--rush', g / 100);
    }
    if (s.mul !== shown.mul) {
      heat.classList.toggle('down', s.mul < shown.mul);
      shown.mul = s.mul;
      heat.textContent = '×' + s.mul;
      if (btn) btn.querySelector('small').textContent = `${t('rush')} ×${s.mul}`;
      flag('hot', s.level >= 4);
    }
    if (now - keyAt > 0.5) {
      keyAt = now;
      const k = keyName('rush') || '';
      if (k !== shown.key) kbd.textContent = shown.key = k;
      // 속도계 높이는 화면 크기마다 달라서 재서 바로 위에 붙임 (0.5초에 한 번)
      const up = document.getElementById('speedBox')?.offsetHeight || 0;
      if (up !== shown.up) document.body.style.setProperty('--rush-up', (shown.up = up) + 8 + 'px');
      if (!btn) btn = document.querySelector('#touchCtl .tc-rush');
    }
    flag('low', s.gauge < R.min);
    flag('full', s.gauge >= 100);
    flag('use', s.active);
    flag('perfect', s.active && s.boostT > 0);
    flag('open', s.open > 0 && s.gauge >= R.min && s.ready); // 지금 켜면 '완벽한 탈출'
    flag('off', !s.ready && !s.active);
    notes(now);
    hint(now);
    if (s.active && !wasOn) sound.start(s.boostT > 0);
    if (s.gauge >= 100 && !wasFull) sound.full();
    sound.hold(s.active);
    wasOn = s.active;
    wasFull = s.gauge >= 100;
  }
  return { update, box };
}

// ---------------------------------------------------------------- 소리: 모두 합성음, 공용 믹서(audioMix.js)를 지나므로 볼륨·N·일시정지를 그대로 따름
function createRushSound() {
  let ctx = null, noise = null, loop = null, turbine = null, turbineGain = null, on = false;
  const wake = () => {
    if (ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try {
      ctx = new AC();
      noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const d = noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      // 쓰는 동안: 낮은 바람 (엔진 소리를 덮지 않게 작게)
      const src = ctx.createBufferSource(), bp = ctx.createBiquadFilter();
      src.buffer = noise;
      src.loop = true;
      bp.type = 'bandpass';
      bp.frequency.value = 620;
      bp.Q.value = 0.8;
      loop = ctx.createGain();
      loop.gain.value = 0;
      src.connect(bp).connect(loop).connect(ctx.destination);
      src.start();
      // 터빈: 쓰는 동안 음이 점점 올라감 → 계속 더 빨라지는 느낌
      const soft = ctx.createBiquadFilter();
      soft.type = 'lowpass';
      soft.frequency.value = 900;
      turbineGain = ctx.createGain();
      turbineGain.gain.value = 0;
      soft.connect(turbineGain).connect(ctx.destination);
      turbine = [1, 1.507].map((mul) => {
        const o = ctx.createOscillator();
        o.type = 'sawtooth';
        o.frequency.value = 130 * mul;
        o.connect(soft);
        o.start();
        return { o, mul };
      });
    } catch {
      ctx = null;
    }
  };
  window.addEventListener('keydown', wake);
  window.addEventListener('pointerdown', wake);
  const ready = () => ctx && ctx.state === 'running';
  const env = (peak, at, len) => {
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(peak, at + 0.04);
    g.gain.exponentialRampToValueAtTime(0.0001, at + len);
    g.connect(ctx.destination);
    return g;
  };
  const tone = (type, f0, f1, peak, len, wait = 0) => {
    const at = ctx.currentTime + wait, o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f0, at);
    o.frequency.exponentialRampToValueAtTime(f1, at + len * 0.7);
    o.connect(env(peak, at, len));
    o.start(at);
    o.stop(at + len + 0.02);
  };
  return {
    start(perfect) {
      if (!ready()) return;
      const at = ctx.currentTime, src = ctx.createBufferSource(), bp = ctx.createBiquadFilter();
      src.buffer = noise;
      bp.type = 'bandpass';
      bp.Q.value = 1.6;
      bp.frequency.setValueAtTime(380, at);
      bp.frequency.exponentialRampToValueAtTime(1900, at + 0.32);
      src.connect(bp).connect(env(0.16, at, 0.45));
      src.start(at);
      src.stop(at + 0.5);
      tone('sine', 95, 190, 0.12, 0.35);
      if (perfect) {
        tone('triangle', 784, 784, 0.045, 0.22, 0.03);
        tone('triangle', 1175, 1175, 0.045, 0.3, 0.1);
      }
    },
    full() {
      if (ready()) tone('triangle', 880, 880, 0.03, 0.25);
    },
    hold(want) {
      if (!ctx || want === on) return;
      on = want;
      const now = ctx.currentTime;
      loop.gain.setTargetAtTime(want ? 0.09 : 0, now, want ? 0.12 : 0.06);
      turbineGain.gain.setTargetAtTime(want ? 0.022 : 0, now, want ? 0.15 : 0.12);
      for (const { o, mul } of turbine) {
        o.frequency.cancelScheduledValues(now);
        o.frequency.setTargetAtTime((want ? 330 : 130) * mul, now, want ? 1.3 : 0.2);
      }
    },
  };
}
