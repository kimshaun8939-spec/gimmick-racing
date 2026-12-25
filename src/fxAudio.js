// feelFx 소리 공통 도우미: 효과음 버스(audioMix) 하나, 잡음 한 벌, 짧은 소리 만들기.
//   일시정지·메뉴·리플레이·결과·음소거(N)는 audioMix 출력단이 막음. 여기서는 새 소리를 아예 안 만드는 것만 챙김.
import { audioLevel, createAudioBus } from './audioMix.js';
import { rnd } from './fxParticles.js';

export const follow = (param, value, t, speed = 0.05) => param.setTargetAtTime(value, t, speed);

export function createFxAudio() {
  let ctx = null, out = null, noise = null, live = 0;
  const lateCtx = {}; // 결과 화면에서도 들려야 하는 소리(완주 함성)용 버스
  function init(cat = 'fx') {
    if (out) return true;
    if (!audioLevel(cat)) return false;
    ctx = createAudioBus('fx');
    if (!ctx) return false;
    out = ctx.createGain();
    out.gain.value = 0.9;
    out.connect(ctx.destination);
    noise = noiseOf(ctx);
    return true;
  }
  const api = {
    /** 지금 소리를 낼 수 있나 (첫 키·터치 전, 음소거, 효과음 0이면 false) */
    ready: () => audioLevel('fx') > 0 && init(),
    get ctx() { return ctx; }, get out() { return out; }, get noise() { return noise; }, get live() { return live; },
    resultOut() {
      if (!lateCtx.out && audioLevel('result') > 0 && init('result')) {
        const c = createAudioBus('result');
        if (c) { lateCtx.out = c.createGain(); lateCtx.out.gain.value = 0.9; lateCtx.out.connect(c.destination); }
      }
      return audioLevel('result') > 0 ? lateCtx.out : null;
    },
    /** 테스트용: OfflineAudioContext로 바꿔 끼움 */
    use(c) { ctx = c; out = c.createGain(); out.gain.value = 0.9; out.connect(c.destination); noise = noiseOf(c); },
    loop(to, offset = 0) {
      const src = ctx.createBufferSource();
      src.buffer = noise; src.loop = true; src.connect(to); src.start(0, offset);
      return src;
    },
    filter(type, hz, q, to) {
      const f = ctx.createBiquadFilter();
      f.type = type; f.frequency.value = hz; f.Q.value = q; f.connect(to);
      return f;
    },
    gain(v, to) {
      const g = ctx.createGain();
      g.gain.value = v; g.connect(to);
      return g;
    },
    /** 한 번 나고 사라지는 소리 조각. o = {type:'noise'|파형, f0, f1, q, filter, peak, at, attack, dur, pan0, pan1, to} */
    shot(o) {
      const t = ctx.currentTime + (o.at || 0), end = t + o.dur, g = ctx.createGain();
      const attack = Math.min(o.attack ?? 0.005, o.dur * 0.6);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, o.peak), t + attack);
      g.gain.exponentialRampToValueAtTime(0.0001, end);
      let src, tone, last = g;
      if (o.type === 'noise') {
        src = ctx.createBufferSource(); src.buffer = noise; src.loop = true;
        tone = ctx.createBiquadFilter(); tone.type = o.filter || 'bandpass'; tone.Q.value = o.q ?? 1;
        src.connect(tone);
      } else { src = tone = ctx.createOscillator(); src.type = o.type || 'sine'; }
      tone.frequency.setValueAtTime(o.f0, t);
      if (o.f1 && o.f1 !== o.f0) tone.frequency.exponentialRampToValueAtTime(o.f1, o.curve ? t + o.dur * o.curve : end);
      tone.connect(g);
      if (o.pan0 != null) {
        last = ctx.createStereoPanner();
        last.pan.setValueAtTime(o.pan0, t); last.pan.linearRampToValueAtTime(o.pan1 ?? o.pan0, end);
        g.connect(last);
      }
      last.connect(o.to || out);
      if (o.type === 'noise') src.start(t, rnd() * 1.5); else src.start(t);
      src.stop(end + 0.02);
      live++;
      src.onended = () => { live--; src.disconnect(); tone.disconnect(); g.disconnect(); if (last !== g) last.disconnect(); };
    },
  };
  return api;
}
function noiseOf(ctx) {
  const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = rnd() * 2 - 1;
  return buf;
}
