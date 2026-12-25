// 상황 따라 바뀌는 레이스 음악 (feelFx 6). 음원 파일 없이 여기 적힌 악보를 WebAudio로 직접 연주해 만든 곡 3개.
//   처음 켤 때 층(드럼·베이스·리듬·멜로디·몰아치기)마다 16마디를 OfflineAudioContext로 한 번 구워 둠(게임과 다른 스레드)
//   → 달리는 동안은 소리 5개를 같이 돌리며 크기만 바꾸므로 CPU를 거의 안 씀.
//   층은 마디가 바뀌는 순간에만 들어오고 나감. 기본은 꺼짐: 설정 '레이스 음악' 음량 0. 주소 &music=1 이면 켜짐(저장 안 함).
import { audioLevel, createAudioBus } from './audioMix.js';

export const LAYERS = ['beat', 'bass', 'rhythm', 'lead', 'drive'];
const RATE = 32000, BARS = 16;
const midi = (n) => 440 * 2 ** ((n - 69) / 12);

// 악보: chords = 마디마다 [근음에서 반음, 화음 모양], lead = 마디마다 [16분음표 자리, 길이, 음계 몇 번째]
const MAJ = [0, 4, 7], MIN = [0, 3, 7], SUS = [0, 5, 7], ADD9 = [0, 4, 7, 14], MIN7 = [0, 3, 7, 10], SUS2 = [0, 2, 7];
export const SONGS = {
  // 밝은 낮 코스: 열린 화음, 통통 튀는 리듬
  horizon: {
    bpm: 126, root: 50, scale: [0, 2, 4, 5, 7, 9, 11],
    chords: [[0, ADD9], [4, MIN], [5, MAJ], [2, MIN7], [9, MIN], [5, ADD9], [2, MIN], [7, SUS]],
    bass: [[0, 3, 0], [3, 2, 0], [6, 2, 12], [10, 2, 0], [12, 2, 7], [14, 2, 0]], bassWave: 'triangle', cut: 620,
    kick: [0, 6, 8, 14], snare: [4, 12], hat: [2, 6, 10, 14], comb: [0, 3, 6, 11, 14], wave: 'triangle',
    lead: [
      [[0, 4, 4], [5, 2, 6], [8, 6, 8]], [[0, 3, 6], [4, 2, 5], [8, 3, 4], [12, 3, 1]], [[2, 4, 3], [7, 2, 5], [10, 5, 7]], [[0, 2, 8], [3, 2, 7], [6, 6, 5]],
      [[0, 4, 5], [5, 2, 7], [8, 4, 9], [13, 2, 8]], [[0, 6, 7], [8, 2, 5], [11, 4, 3]], [[0, 3, 1], [4, 3, 3], [8, 3, 5], [12, 3, 6]], [[0, 10, 4]],
      [[0, 4, 8], [5, 2, 6], [8, 3, 4], [12, 3, 6]], [[0, 6, 8], [8, 2, 9], [11, 4, 6]], [[2, 2, 7], [5, 2, 5], [8, 6, 3]], [[0, 3, 5], [4, 3, 8], [8, 6, 7]],
      [[0, 4, 9], [5, 2, 11], [8, 6, 9]], [[0, 3, 7], [4, 2, 9], [8, 6, 5]], [[0, 2, 3], [3, 2, 5], [6, 2, 8], [10, 5, 6]], [[0, 12, 7]],
    ],
  },
  // 밤·도시·우주: 어두운 화음, 고른 8분 베이스
  nightline: {
    bpm: 118, root: 45, scale: [0, 2, 3, 5, 7, 8, 10],
    chords: [[0, MIN7], [0, SUS2], [8, MAJ], [5, MIN], [0, MIN7], [3, MAJ], [10, SUS], [7, MIN]],
    bass: [[0, 1.6, 0], [2, 1.4, 0], [4, 1.6, 0], [6, 1.4, 12], [8, 1.6, 0], [10, 1.4, 0], [12, 1.6, 7], [14, 1.4, 10]], bassWave: 'sawtooth', cut: 430,
    kick: [0, 4, 8, 12], snare: [4, 12], hat: [2, 6, 10, 14, 15], comb: [0, 2, 5, 7, 10, 13], wave: 'sawtooth',
    lead: [
      [[0, 7, 4], [10, 5, 2]], [[2, 4, 3], [8, 7, 1]], [[0, 5, 5], [6, 2, 4], [10, 5, 2]], [[0, 10, 3]],
      [[0, 4, 7], [6, 3, 6], [10, 5, 4]], [[0, 5, 2], [6, 3, 4], [10, 5, 6]], [[0, 6, 6], [8, 6, 3]], [[0, 4, 4], [5, 2, 3], [8, 6, 1]],
      [[0, 3, 7], [4, 3, 8], [8, 6, 9]], [[0, 7, 8], [9, 5, 4]], [[0, 4, 7], [5, 4, 5], [10, 5, 9]], [[0, 6, 7], [8, 6, 3]],
      [[0, 4, 9], [5, 2, 11], [8, 6, 8]], [[0, 6, 6], [8, 3, 4], [12, 3, 2]], [[0, 3, 3], [4, 3, 6], [8, 6, 5]], [[0, 12, 4]],
    ],
  },
  // 화산·밀림·흙길: 빠르고 거친 북, 반음 위로 긴장
  redrock: {
    bpm: 138, root: 40, scale: [0, 2, 3, 5, 7, 9, 10],
    chords: [[0, MIN], [0, SUS], [5, MAJ], [3, SUS2], [0, MIN], [10, MAJ], [5, MAJ], [7, MIN]],
    bass: [[0, 2, 0], [3, 1, 0], [4, 2, 12], [7, 1, 10], [8, 2, 0], [11, 1, 0], [12, 1.6, 7], [14, 1.6, 3]], bassWave: 'square', cut: 520,
    kick: [0, 3, 8, 11], snare: [4, 12, 15], hat: [0, 2, 4, 6, 8, 10, 12, 14], comb: [0, 4, 7, 10, 12], wave: 'square',
    lead: [
      [[0, 2, 0], [3, 2, 2], [6, 2, 4], [10, 5, 3]], [[0, 2, 4], [3, 2, 3], [6, 6, 1]], [[2, 2, 5], [5, 2, 3], [8, 6, 5]], [[0, 3, 2], [4, 3, 4], [8, 6, 6]],
      [[0, 2, 7], [3, 2, 6], [6, 2, 4], [10, 5, 2]], [[0, 6, 6], [8, 6, 3]], [[0, 2, 3], [3, 2, 5], [6, 2, 7], [10, 5, 8]], [[0, 10, 4]],
      [[0, 4, 7], [6, 2, 9], [10, 5, 7]], [[0, 2, 8], [3, 2, 7], [6, 6, 4]], [[0, 4, 5], [6, 2, 7], [10, 5, 10]], [[0, 3, 9], [4, 3, 8], [8, 6, 6]],
      [[0, 2, 7], [3, 2, 9], [6, 2, 11], [10, 5, 9]], [[0, 6, 10], [8, 6, 6]], [[0, 2, 5], [3, 2, 7], [6, 6, 3]], [[0, 12, 1]],
    ],
  },
};
const SONG_OF = {
  neon: 'nightline', moon: 'nightline', skinight: 'nightline', harbor: 'nightline', glacier: 'nightline', foundry: 'nightline',
  volcano: 'redrock', jungle: 'redrock', rally: 'redrock', quarry: 'redrock', mirage: 'redrock', roadworks: 'redrock',
};
export const songOf = (map) => SONG_OF[map] || 'horizon';

/** 층 하나를 구워서 Float32Array로 (끝에서 남은 울림은 처음에 더해 이음매가 안 들리게) */
async function bake(song, layer) {
  const S = SONGS[song], step = 60 / S.bpm / 4, bar = step * 16, len = Math.round(bar * BARS * RATE), tail = RATE * 1.5;
  const ctx = new OfflineAudioContext(1, len + tail, RATE), out = ctx.createGain();
  out.connect(ctx.destination);
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const nb = ctx.createBuffer(1, RATE, RATE), nd = nb.getChannelData(0);
  for (let i = 0; i < nd.length; i++) nd[i] = rnd() * 2 - 1;
  function env(t, a, peak, d) {
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.setTargetAtTime(0, t + a, d);
    return g;
  }
  function osc(type, f, t, stop, to, det = 0) {
    const o = ctx.createOscillator(); o.type = type; o.frequency.value = f; o.detune.value = det; o.connect(to); o.start(t); o.stop(stop);
    return o;
  }
  function hiss(t, d, peak, type, hz, q = 0.7) {
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = env(t, 0.001, peak, d); s.buffer = nb; s.loop = true;
    f.type = type; f.frequency.value = hz; f.Q.value = q; s.connect(f).connect(g).connect(out); s.start(t, rnd() * 0.8); s.stop(t + d * 7);
  }
  function drum(t, f0, f1, peak, d) { const g = env(t, 0.002, peak, d), o = osc('sine', f0, t, t + d * 7, g); o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + 0.07); g.connect(out); }
  const degree = (n) => S.scale[((n % 7) + 7) % 7] + 12 * Math.floor(n / 7);
  // 멜로디·리듬에 얇은 메아리 (점8분음표)
  let bus = out;
  if (layer === 'lead' || layer === 'rhythm') {
    bus = ctx.createGain(); bus.connect(out);
    const dl = ctx.createDelay(1), fb = ctx.createGain(), wet = ctx.createGain(), lp = ctx.createBiquadFilter();
    dl.delayTime.value = step * 3; fb.gain.value = 0.3; wet.gain.value = layer === 'lead' ? 0.28 : 0.18; lp.type = 'lowpass'; lp.frequency.value = 2200;
    bus.connect(dl).connect(lp).connect(wet).connect(out); lp.connect(fb).connect(dl);
  }
  for (let b = 0; b < BARS; b++) {
    const t0 = b * bar, [shift, shape] = S.chords[b % 8], root = S.root + (shift > 7 ? shift - 12 : shift), fill = b % 8 === 7;
    if (layer === 'beat') {
      for (const s of S.kick) drum(t0 + s * step, 145, 46, 0.95, 0.075);
      for (const s of S.snare) { hiss(t0 + s * step, 0.045, 0.42, 'bandpass', 1900, 0.6); drum(t0 + s * step, 230, 165, 0.3, 0.035); }
      for (const s of S.hat) hiss(t0 + s * step, s % 4 === 2 ? 0.03 : 0.016, 0.13, 'highpass', 7600);
      if (fill) for (const [s, f] of [[12, 190], [13, 160], [14, 130], [15, 105]]) drum(t0 + s * step, f, f * 0.6, 0.45, 0.06);
    } else if (layer === 'bass') {
      for (const [s, l, n] of S.bass) {
        const t = t0 + s * step, end = t + l * step, f = midi(root + n), lp = ctx.createBiquadFilter(), g = ctx.createGain();
        lp.type = 'lowpass'; lp.Q.value = 2.2; lp.frequency.setValueAtTime(S.cut * 2.1, t); lp.frequency.setTargetAtTime(S.cut, t, 0.05);
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.5, t + 0.006); g.gain.setValueAtTime(0.5, end - 0.02); g.gain.linearRampToValueAtTime(0, end + 0.01);
        osc(S.bassWave, f, t, end + 0.03, lp); osc('sine', f, t, end + 0.03, lp); lp.connect(g).connect(out);
      }
    } else if (layer === 'rhythm') {
      for (const s of S.comb) {
        const t = t0 + s * step;
        shape.forEach((n, i) => {
          const g = env(t, 0.004, 0.16, 0.085), lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(2600, t); lp.frequency.setTargetAtTime(700, t, 0.07);
          const f = midi(root + 24 + n - (n > 9 ? 12 : 0));
          osc(S.wave, f, t, t + 0.6, lp, i * 4 - 4); osc(S.wave, f, t, t + 0.6, lp, 5 - i * 3); lp.connect(g).connect(bus);
        });
      }
    } else if (layer === 'lead') {
      for (const [s, l, n] of S.lead[b]) {
        const t = t0 + s * step, end = t + l * step * 0.94, f = midi(S.root + 24 + degree(n)), g = ctx.createGain(), lp = ctx.createBiquadFilter();
        lp.type = 'lowpass'; lp.frequency.setValueAtTime(3000, t); lp.frequency.setTargetAtTime(1700, t, 0.15);
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.3, t + 0.014); g.gain.setTargetAtTime(0.19, t + 0.02, 0.12); g.gain.setTargetAtTime(0, end, 0.045);
        const vib = ctx.createOscillator(), vg = ctx.createGain(); vib.frequency.value = 5.4; vg.gain.setValueAtTime(0, t); vg.gain.linearRampToValueAtTime(l > 3 ? 9 : 0, t + 0.3); vib.connect(vg); vib.start(t); vib.stop(end + 0.4);
        for (const [w, d] of [['sawtooth', -5], ['triangle', 0], ['square', 6]]) vg.connect(osc(w, f, t, end + 0.4, lp, d).detune);
        lp.connect(g).connect(bus);
      }
    } else {
      // 몰아치기: 16분 셰이커 + 화음 구성음 아르페지오
      for (let s = 0; s < 16; s++) {
        hiss(t0 + s * step, 0.012, s % 4 === 0 ? 0.14 : 0.075, 'highpass', 5200);
        const n = shape[[0, 1, 2, 1][s % 4]] + (s % 8 > 3 ? 12 : 0), t = t0 + s * step, g = env(t, 0.003, 0.17, 0.045);
        osc('triangle', midi(root + 36 + n), t, t + 0.35, g); g.connect(out);
      }
      if (fill) for (let s = 8; s < 16; s++) hiss(t0 + s * step, 0.03, 0.04 + 0.03 * (s - 8), 'bandpass', 2400, 0.8);
    }
  }
  const full = (await ctx.startRendering()).getChannelData(0), data = full.slice(0, len);
  for (let i = 0; i < tail; i++) data[i] += full[len + i];
  // 층마다 평균 크기를 맞춰 두면 곡이 달라도 음량이 같음
  let sum = 0, peak = 0;
  for (let i = 0; i < len; i++) { sum += data[i] * data[i]; peak = Math.max(peak, Math.abs(data[i])); }
  const goal = { beat: 0.1, bass: 0.095, rhythm: 0.055, lead: 0.06, drive: 0.032 }[layer], k = Math.min(goal / Math.sqrt(sum / len), 0.62 / peak);
  for (let i = 0; i < len; i++) data[i] *= k;
  return data;
}
export { bake };

export function createRaceMusic({ mapName, volume }) {
  const song = songOf(mapName), S = SONGS[song], bar = (60 / S.bpm) * 4;
  let ctx = null, master = null, tone = null, nodes = null, state = 'off', startAt = 0, buffers = null;
  const want = Object.fromEntries(LAYERS.map((l) => [l, 0])), now = { ...want }, since = { ...want };
  let bars = 0, silentT = 0;

  async function prepare() {
    state = 'baking';
    try {
      const list = [];
      for (const l of LAYERS) list.push(await bake(song, l)); // 하나씩: 여러 스레드가 한꺼번에 뜨거워지지 않게
      ctx = createAudioBus('music');
      if (!ctx) { state = 'off'; return; }
      buffers = list.map((d) => { const b = ctx.createBuffer(1, d.length, RATE); b.copyToChannel(d, 0); return b; });
      state = 'ready';
    } catch (err) { console.warn('레이스 음악을 만들지 못했어요', err); state = 'failed'; }
  }
  function start() {
    master = ctx.createGain(); master.gain.value = 0;
    tone = ctx.createBiquadFilter(); tone.type = 'lowpass'; tone.frequency.value = 5200; tone.Q.value = 0.5;
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 52;
    // 엔진 목소리 자리(300~600 Hz)를 조금 비움
    const dip = ctx.createBiquadFilter(); dip.type = 'peaking'; dip.frequency.value = 430; dip.Q.value = 0.8; dip.gain.value = -4;
    tone.connect(hp).connect(dip).connect(master); master.connect(ctx.destination);
    startAt = ctx.currentTime + 0.08; bars = 0;
    nodes = LAYERS.map((l, i) => {
      const src = ctx.createBufferSource(), g = ctx.createGain();
      src.buffer = buffers[i]; src.loop = true; g.gain.value = 0; now[l] = 0; since[l] = -9;
      src.connect(g).connect(tone); src.start(startAt);
      return { src, g };
    });
    state = 'playing';
  }
  function stop(fade = 0.25) {
    if (state !== 'playing') return;
    const t = ctx.currentTime;
    master.gain.setTargetAtTime(0, t, fade / 3);
    for (const n of nodes) n.src.stop(t + fade * 2);
    const old = master, oldTone = tone;
    nodes[0].src.onended = () => { old.disconnect(); oldTone.disconnect(); };
    nodes = null; state = 'ready';
  }

  return {
    song, get state() { return state; }, get mix() { return { ...now }; }, get bars() { return bars; }, bake: (l) => bake(song, l),
    /** st = {phase, speed(m/s), gap(가장 가까운 상대까지 초, 없으면 99), last(마지막 바퀴), rush} */
    update(dt, st) {
      const vol = volume(), on = vol > 0.001 && audioLevel('music') > 0 && st.phase !== 'finished';
      if (!on) {
        silentT += dt;
        if (state === 'playing' && (silentT > 0.1 || st.phase === 'finished')) stop(st.phase === 'finished' ? 0.9 : 0.2);
        return;
      }
      silentT = 0;
      if (state === 'off') { prepare(); return; }
      if (state === 'ready') start();
      if (state !== 'playing') return;
      const t = ctx.currentTime, racing = st.phase === 'racing', fast = st.speed > 38, close = st.gap < 1.1;
      want.bass = racing ? 1 : 0.55;
      want.beat = racing ? 1 : 0;
      want.rhythm = racing && (fast || close || st.last || st.rush) ? 1 : 0.35;
      want.lead = racing && (close || st.last || st.rush) ? 1 : 0;
      want.drive = racing && (st.last || st.rush || (close && st.speed > 55)) ? 1 : 0;
      master.gain.setTargetAtTime(vol * 0.62 * (st.phase === 'countdown' ? 0.6 : 1), t, 0.15);
      tone.frequency.setTargetAtTime(st.rush ? 9000 : 3800 + 1500 * Math.min(1, st.speed / 60), t, 0.2);
      // 마디가 바뀌기 직전에 다음 마디의 층을 정함. 한 번 바뀐 층은 두 마디는 그대로 (들락날락하지 않게)
      const pos = (t - startAt) / bar, nextBar = Math.ceil(pos);
      if (nextBar > bars && nextBar - pos < 0.12) {
        bars = nextBar;
        const at = startAt + nextBar * bar;
        LAYERS.forEach((l, i) => {
          if (now[l] === want[l] || nextBar - since[l] < 2) return;
          const p = nodes[i].g.gain;
          p.setTargetAtTime(want[l], Math.max(t, at - 0.02), want[l] > now[l] ? 0.05 : 0.22);
          now[l] = want[l]; since[l] = nextBar;
        });
      }
    },
    reset() { stop(0.15); },
  };
}
