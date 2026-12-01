import { audioLevel, createAudioBus } from './audioMix.js';

// 색깔 있는 잡음 두 겹, 느린 파동, 멀리 있는 짧은 소리를 맵 ID로 선택한다.
export const AMBIENCE = {
  starter:  { bed: [360, 1550, .038, .044, .32], call: 'songbird', every: 6.8 },
  gp:       { bed: [330, 1480, .043, .039, .26], call: 'stands', every: 7.7 },
  sea:      { bed: [260, 850, .11, .064, .28], call: 'gull', every: 6.9, water: .085 },
  neon:     { bed: [145, 2120, .055, .057, .37], call: 'city', every: 5.8, hum: 57 },
  moon:     { bed: [165, 610, .031, .061, .57], call: 'radio', every: 7.2, hum: 83 },
  jungle:   { bed: [440, 1800, .042, .075, .41], call: 'birds', every: 4.4 },
  volcano:  { bed: [210, 1140, .041, .037, .22], call: 'steam', every: 8.9 },
  glacier:  { bed: [410, 1350, .039, .097, .33], call: 'ice', every: 5.6 },
  quarry:   { bed: [280, 1150, .049, .061, .38], call: 'gravel', every: 7 },
  mirage:   { bed: [265, 1710, .044, .08, .62], call: 'sand', every: 7.1 },
  foundry:  { bed: [245, 960, .03, .045, .24], call: 'steam', every: 10.2 },
  autumn:   { bed: [510, 2230, .046, .073, .49], call: 'leaves', every: 4.9 },
  harbor:   { bed: [210, 780, .082, .055, .24], call: 'horn', every: 9.4, water: .07 },
  reef:     { bed: [315, 1230, .065, .087, .51], call: 'splash', every: 4.1, water: .12 },
  blossom:  { bed: [390, 1730, .036, .047, .31], call: 'songbird', every: 4.6 },
  skinight: { bed: [360, 1160, .043, .093, .44], call: 'lift', every: 7.8, hum: 72 },
  rally:    { bed: [530, 1500, .056, .055, .62], call: 'gravel', every: 5.4 },
};

const calls = {
  stands: [[0, 640, 580, .56, .061, 'noise'], [.08, 1080, 1250, .4, .055, 'noise']],
  gull: [[0, 880, 1560, .28, .018], [.095, 1410, 820, .25, .018]],
  city: [[0, 330, 296, .45, .015, 'triangle'], [.095, 520, 390, .61, .012, 'triangle']],
  radio: [[0, 230, 248, .13, .011], [.2, 413, 413, .091, .009], [.37, 831, 746, .061, .008]],
  birds: [[0, 1070, 1860, .17, .022], [.16, 1690, 1190, .17, .022], [.29, 2220, 1940, .11, .014]],
  steam: [[0, 1300, 780, .83, .12, 'noise']],
  ice: [[0, 156, 88, .19, .015, 'triangle'], [.035, 1360, 570, .52, .095, 'noise']],
  leaves: [[0, 1600, 2150, .47, .12, 'noise'], [.22, 1840, 960, .48, .09, 'noise']],
  horn: [[0, 119, 110, .91, .024, 'triangle'], [.044, 179, 164, .86, .016]],
  splash: [[0, 910, 370, .45, .18, 'noise'], [.16, 1360, 640, .34, .06, 'noise']],
  songbird: [[0, 1570, 1270, .12, .018], [.14, 1360, 1930, .17, .019], [.275, 2080, 1760, .11, .015]],
  lift: [[0, 74, 76, .87, .02, 'triangle'], [.06, 460, 660, .22, .02, 'noise'], [.46, 450, 548, .28, .02, 'noise']],
  gravel: [[0, 950, 450, .42, .15, 'noise'], [.31, 1210, 690, .28, .075, 'noise']],
  sand: [[0, 420, 1060, .57, .10, 'noise'], [.21, 1410, 730, .36, .06, 'noise']],
};

const follow = (param, value, t, time = .19) => param.setTargetAtTime(value, t, time);

function whiteNoise(ctx) {
  const noise = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return noise;
}

export function createAmbience(mapId) {
  const profile = Object.hasOwn(AMBIENCE, mapId) ? AMBIENCE[mapId] : null;
  let ctx, out, noise, next = 0, due = 0, amount, airGain, airFilter;
  const [low, high, body, air, drift] = profile?.bed ?? [];

  function init() {
    ctx = createAudioBus('fx');
    if (!ctx) return;
    out = ctx.createGain();
    out.gain.value = 0;
    out.connect(ctx.destination);
    noise = whiteNoise(ctx);
    function layer(type, frequency, strength, phase) {
      const source = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), gain = ctx.createGain();
      source.buffer = noise;
      source.loop = true;
      filter.type = type;
      filter.frequency.value = frequency;
      filter.Q.value = .72;
      gain.gain.value = strength;
      source.connect(filter).connect(gain).connect(out);
      source.start(0, phase);
      return { gain, filter };
    }
    const bass = layer('lowpass', low, body, 0);
    const upper = layer('bandpass', high, air, 1.42);
    airGain = upper.gain;
    airFilter = upper.filter;
    const lfo = ctx.createOscillator(), depth = ctx.createGain();
    lfo.frequency.value = drift;
    depth.gain.value = body * .45;
    lfo.connect(depth).connect(bass.gain.gain);
    lfo.start();
    if (profile.hum) {
      const hum = ctx.createOscillator(), humGain = ctx.createGain();
      hum.type = 'sine';
      hum.frequency.value = profile.hum;
      humGain.gain.value = mapId === 'moon' ? .008 : .012;
      hum.connect(humGain).connect(out);
      hum.start();
    }
  }

  function distantCall(t) {
    const pan = ctx.createStereoPanner();
    pan.pan.value = Math.random() * 1.35 - .675;
    pan.connect(out);
    let left = calls[profile.call].length;
    for (const [offset, f0, f1, length, strength, type = 'sine'] of calls[profile.call]) {
      const from = t + offset, to = from + length;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(.0001, from);
      gain.gain.exponentialRampToValueAtTime(strength, from + Math.min(.055, length / 3));
      gain.gain.exponentialRampToValueAtTime(.0001, to);
      let source, tone;
      if (type === 'noise') {
        source = ctx.createBufferSource();
        source.buffer = noise;
        tone = ctx.createBiquadFilter();
        tone.type = 'bandpass';
        tone.Q.value = .8;
        source.connect(tone);
      } else {
        source = ctx.createOscillator();
        source.type = type;
        tone = source;
      }
      tone.frequency.setValueAtTime(f0, from);
      tone.frequency.exponentialRampToValueAtTime(f1, to);
      tone.connect(gain).connect(pan);
      if (type === 'noise') source.start(from, Math.random() * 1.7);
      else source.start(from);
      source.stop(to + .015);
      source.onended = () => {
        source.disconnect();
        tone.disconnect();
        gain.disconnect();
        if (--left === 0) pan.disconnect();
      };
    }
  }

  return {
    update(car, active = true) {
      const enabled = profile && active && audioLevel('fx') > 0;
      if (!out && enabled) init();
      if (!out) return;
      const t = ctx.currentTime;
      const wanted = enabled ? 1 : 0;
      if (wanted !== amount) {
        amount = wanted;
        follow(out.gain, amount, t, enabled ? .19 : .045);
        due = t + (enabled ? 1.25 : 0);
      }
      if (!enabled || t < next) return;
      next = t + .1;
      const speed = Math.min(1, Math.abs(car.forwardSpeed ?? car.speed ?? 0) / 75);
      const wet = car.surface === 'water' ? profile.water ?? 0 : 0;
      follow(airGain.gain, air * (1 + .5 * speed) + wet, t);
      follow(airFilter.frequency, high * (1 + .25 * speed - .29 * Number(wet > 0)), t);
      if (t >= due) {
        distantCall(t);
        due = t + profile.every * (.8 + Math.random() * .45);
      }
    },
  };
}
