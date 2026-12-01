import { audioLevel, createAudioBus } from './audioMix.js';

export const SOUND_DEFAULTS = {
  cyl: 8, fBase: 63, fRange: 164,
  amps: [1, .86, .97, .83, .98, .85, .95, .88],
  offs: [0, .04, -.03, .05, .01, -.04, .03, -.02],
  pulse: 1, saw: .7, sub: .65, grit: 1.6, drive: 1, bright: 1, tex: .65,
  eqFreq: 220, eqGain: 3, turbo: 0, turboMax: .2, whine: .12, whineMul: 3.1,
  pops: .65, boostRoar: 0, electric: 0, volume: 1,
  pipe: 3.5, tail: .23, coast: .7, stage: .6, shift: .52, combustion: 1,
};

const clamp = (value, min = 0, max = 1) => Math.max(min, Math.min(max, value));
const follow = (param, value, t, speed = .045) => param.setTargetAtTime(value, t, speed);

function gain(ctx, value, to) {
  const node = ctx.createGain();
  node.gain.value = value;
  node.connect(to);
  return node;
}

function filter(ctx, type, frequency, q, to) {
  const node = ctx.createBiquadFilter();
  node.type = type;
  node.frequency.value = frequency;
  node.Q.value = q;
  node.connect(to);
  return node;
}

function oscillator(ctx, type, to) {
  const node = ctx.createOscillator();
  node.type = type;
  node.connect(to);
  node.start();
  return node;
}

function noiseBuffer(ctx) {
  const buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return buffer;
}

function noiseLoop(ctx, buffer, to, offset) {
  const node = ctx.createBufferSource();
  node.buffer = buffer;
  node.loop = true;
  node.connect(to);
  node.start(0, offset);
}

function cycle(ctx, p) {
  // 한 사이클 안에서 실린더별 배기 압력의 크기, 간격, 잔향 길이를 다르게 합성.
  const period = ctx.sampleRate / 100;
  const buffer = ctx.createBuffer(1, Math.round(period * p.cyl), ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let c = 0; c < p.cyl; c++) {
    const start = Math.round((c + (p.offs[c % p.offs.length] ?? 0)) * period);
    const strength = p.amps[c % p.amps.length] ?? 1;
    for (let i = 0; i < 1.7 * period; i++) {
      const u = i / period;
      const pressure = u < .38 ? Math.sin(Math.PI * u / .38) ** 2 : 0;
      const ring = Math.sin(2 * Math.PI * p.pipe * u) * Math.exp(-u / p.tail) * Math.min(1, u * 25);
      data[(start + i + data.length) % data.length] += strength * (pressure + .55 * ring);
    }
  }
  const mean = data.reduce((sum, x) => sum + x, 0) / data.length;
  for (let i = 0; i < data.length; i++) data[i] -= mean;
  return buffer;
}

function enginePitch(car, p) {
  const idle = car.cfg?.engine?.idleRpm ?? 4000;
  const red = car.cfg?.engine?.redline ?? 12000;
  const rev = clamp(((car.rpm || idle) - idle) / Math.max(1, red - idle), 0, 1.12);
  return p.fBase + p.fRange * rev;
}

export function createEngineAudio(sound) {
  const p = { ...SOUND_DEFAULTS, ...sound };
  let ctx, n, noise, muted = false, last = 0, spool = 0, stage = 0;
  let loaded = false, gear, lastShift = false, shiftAt = -10, nextPop = Infinity, popsLeft = 0;

  function init() {
    if (n || (!audioLevel('engine') && !audioLevel('fx'))) return;
    ctx = createAudioBus('engine');
    if (!ctx) return;
    const fx = createAudioBus('fx');
    noise = noiseBuffer(ctx);

    const out = gain(ctx, 0, ctx.destination);
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18;
    comp.knee.value = 8;
    comp.ratio.value = 3;
    comp.attack.value = .004;
    comp.release.value = .12;
    comp.connect(out);
    const air = filter(ctx, 'lowpass', 5000, .65, comp);
    const echoGain = gain(ctx, 0, comp);
    const reflection = filter(ctx, 'lowpass', 1800, .65, echoGain);
    const delay = ctx.createDelay(.1);
    delay.delayTime.value = .043;
    air.connect(delay).connect(reflection);

    const body = gain(ctx, 0, air);
    const lp = filter(ctx, 'lowpass', 950, .7, body);
    const eq = filter(ctx, 'peaking', p.eqFreq, .8, lp);
    eq.gain.value = p.eqGain;
    const dc = filter(ctx, 'highpass', 31, .7, eq);
    const shaper = ctx.createWaveShaper();
    shaper.curve = Float32Array.from({ length: 1025 }, (_, i) => Math.tanh((i / 512 - 1) * p.grit) / Math.tanh(p.grit));
    shaper.oversample = '2x';
    shaper.connect(dc);
    const drive = gain(ctx, .42, shaper);
    const pulse = ctx.createBufferSource();
    pulse.buffer = cycle(ctx, p);
    pulse.loop = true;
    pulse.connect(gain(ctx, .72 * p.pulse * p.combustion, drive));
    pulse.start();
    const harmonic = oscillator(ctx, 'triangle', gain(ctx, .21 * p.saw * p.combustion, drive));
    const bass = oscillator(ctx, 'sine', gain(ctx, .24 * p.sub * p.combustion, eq));

    const intakeGain = gain(ctx, 0, air);
    const intake = filter(ctx, 'bandpass', 950, .9, intakeGain);
    const turboGain = gain(ctx, 0, air), motorGain = gain(ctx, 0, air);
    const turbo = oscillator(ctx, 'sine', turboGain);
    const motor = oscillator(ctx, 'triangle', motorGain);
    const gearGain = gain(ctx, 0, air);
    const gearTone = oscillator(ctx, 'triangle', gearGain);
    const jetGain = gain(ctx, 0, air);
    const jet = filter(ctx, 'lowpass', 640, .7, jetGain);
    noiseLoop(ctx, noise, intake, .27);
    noiseLoop(ctx, noise, jet, 1.14);

    // 타이어와 물은 효과 볼륨, 배기·팝·엔진 반사는 엔진 볼륨에 연결.
    const fxOut = gain(fx, 0, fx.destination);
    const waterGain = gain(fx, 0, fxOut);
    const waterLP = filter(fx, 'lowpass', 610, .65, waterGain);
    const swell = gain(fx, .73, waterLP);
    oscillator(fx, 'sine', gain(fx, .22, swell.gain)).frequency.value = .67;
    noiseLoop(fx, noise, swell, .81);
    const squealGain = gain(fx, 0, fxOut);
    const squeal = oscillator(fx, 'triangle', squealGain);
    oscillator(fx, 'sine', gain(fx, 22 * (p.squealVib ?? 1), squeal.frequency)).frequency.value = 8;
    const scrubGain = gain(fx, 0, fxOut);
    const scrub = filter(fx, 'bandpass', 1900, 1.15, scrubGain);
    noiseLoop(fx, noise, scrub, 1.51);

    n = { out, air, echoGain, body, lp, drive, pulse, harmonic, bass,
      intake, intakeGain, turbo, turboGain, motor, motorGain, gearTone, gearGain, jet, jetGain,
      fxOut, waterGain, squeal, squealGain, scrub, scrubGain };
    last = ctx.currentTime;
  }

  function burst(t, amplitude, hz, duration, airRelease = false) {
    if (amplitude <= 0.001) return;
    const envelope = gain(ctx, 0, n.air);
    envelope.gain.setValueAtTime(0, t);
    envelope.gain.linearRampToValueAtTime(amplitude, t + .005);
    envelope.gain.exponentialRampToValueAtTime(.0001, t + duration);
    const bp = filter(ctx, 'bandpass', hz, airRelease ? .85 : 1.05, envelope);
    if (airRelease) bp.frequency.exponentialRampToValueAtTime(hz * .46, t + duration);
    const src = ctx.createBufferSource();
    src.buffer = noise;
    src.connect(bp);
    src.start(t, Math.random(), duration + .015);
    src.onended = () => { src.disconnect(); bp.disconnect(); envelope.disconnect(); };
  }

  return {
    toggleMute() { return muted = !muted; },
    update(car, reflection = 0) {
      if (!n && !muted) init();
      if (!n) return;
      const t = ctx.currentTime;
      const dt = clamp(t - last, 0, .1);
      if (!dt && t > 0) return;
      last = t;
      const silent = muted || !!window.game?.paused;
      const audible = !silent && audioLevel('engine') > 0;
      const thr = clamp(car.thr || 0);
      const speed = Math.abs(car.forwardSpeed ?? car.speed ?? 0);
      const load = thr * (car.grounded === false ? .6 : 1);
      const boat = car.mode === 'boat' && car.surface === 'water' && car.grounded !== false;
      const sink = clamp(car.sink || 0);
      const accel = car.mode === 'accel';
      const speedN = clamp(speed / 68);
      const f = enginePitch(car, p) * (boat ? .78 : 1);
      const rpmN = clamp((f - p.fBase) / p.fRange);
      const coast = (1 - thr) * clamp(speed / 12) * rpmN * p.coast * p.combustion;
      const shifting = car.shiftTimer > 0;
      const shiftEdge = shifting && (!lastShift || gear !== car.gear);
      const up = car.gear == null || gear == null || car.gear > gear;
      if (shiftEdge) {
        shiftAt = t;
        if (audible && up && thr > .55 && speed > 7) burst(t, .15 * p.shift * p.pops, 390 + p.pipe * 115, .081);
      }
      const cut = shifting ? 1 - .28 * p.shift * Math.exp(-Math.max(0, t - shiftAt) * 12) : 1;
      gear = car.gear;
      lastShift = shifting;
      stage += ((accel ? 1 : 0) - stage) * (1 - Math.exp(-dt / (accel ? .42 : .3)));
      const physicalTurbo = car.cfg?.engine?.turbo;
      const wanted = (boat ? 0 : physicalTurbo ? clamp(car.spool || 0) : rpmN * load) *
        (p.turbo + stage * p.turboMax);
      spool += (wanted - spool) * (1 - Math.exp(-dt / (wanted > spool ? .27 : .18)));
      if (thr > .61) loaded = true;
      if (loaded && thr < .26) {
        loaded = false;
        if (audible && speed > 12 && rpmN > .26 && !boat) {
          if (spool > .17) burst(t, .12 * spool, 1560 + 540 * spool, .29, true);
          popsLeft = Math.round(p.pops * (2 + stage));
          nextPop = t + .035;
        }
      }
      if (!audible || thr > .33 || speed < 8) popsLeft = 0;
      if (popsLeft && t >= nextPop) {
        burst(t, .14 * p.pops * (.68 + .32 * Math.random()), 260 + 120 * p.pipe, .12 + .035 * p.tail);
        popsLeft--;
        nextPop = t + .081 + Math.random() * .07;
      }

      const pitchLag = shifting ? .027 : .035;
      follow(n.pulse.playbackRate, f / 100, t, pitchLag);
      follow(n.harmonic.frequency, f * 2, t, pitchLag);
      follow(n.bass.frequency, f * .5, t, pitchLag);
      follow(n.drive.gain, (.43 + .42 * load + .17 * coast) * p.drive, t);
      const limiter = car.limiter ? .9 + .1 * Math.cos(t * Math.PI * 26) : 1;
      follow(n.body.gain, (.17 + .44 * load + .19 * coast) * p.volume * cut * limiter, t, .035);
      follow(n.lp.frequency, clamp((400 + f * (2 + 5 * load) + 470 * coast) * p.bright, 180, 3250), t);
      follow(n.intake.frequency, 480 + f * 4, t);
      follow(n.intakeGain.gain, (.09 * load + .105 * coast + .11 * stage * load) * p.tex * p.combustion, t);
      follow(n.turbo.frequency, 860 + 1550 * clamp(spool) + 150 * rpmN, t);
      follow(n.turboGain.gain, .034 * spool * spool, t);
      follow(n.motor.frequency, 135 + (p.motorPitch ?? 1300) * Math.pow(speedN, .75), t);
      follow(n.motorGain.gain, .09 * p.electric * speedN * (.24 + .53 * load + .18 * stage), t);
      follow(n.gearTone.frequency, clamp(f * p.whineMul, 85, 1900), t);
      follow(n.gearGain.gain, (.019 * p.whine * rpmN + .065 * stage * p.stage * speedN) * (.25 + .75 * load), t);
      follow(n.jet.frequency, 230 + 750 * speedN, t);
      follow(n.jetGain.gain, p.boostRoar * (.18 * stage * load + (car.boostTime > 0 ? .36 : 0)), t);

      follow(n.air.frequency, (boat ? 1450 : 4700) * (1 - .88 * sink), t, .09);
      follow(n.echoGain.gain, clamp(reflection) * .24 * (boat ? 0 : 1), t, .14);
      follow(n.out.gain, silent ? 0 : .23 * (1 - .58 * sink), t);
      const slip = clamp(car.tyreSlip || 0);
      const tyre = clamp((slip - .12) / .88) ** 1.25 * (p.squeal ?? 1);
      follow(n.squeal.frequency, (730 + 340 * slip + 75 * speedN) * (p.squealPitch ?? 1), t);
      follow(n.squealGain.gain, .035 * tyre, t);
      follow(n.scrub.frequency, 1400 + 750 * slip, t);
      follow(n.scrubGain.gain, .13 * tyre * (p.squealNoise ?? 1), t);
      follow(n.waterGain.gain, (boat ? .09 + .23 * clamp(speed / 40) : 0) + .22 * sink, t, .12);
      follow(n.fxOut.gain, silent ? 0 : .43, t);
    },
  };
}

// 합성 소리 3개만 재생해 최대 7대 중 가까운 차의 위치와 거리만 반영.
export function createOpponentAudio() {
  let ctx, voices, next = 0, scanAt = 0;
  const nearest = [null, null, null], distance = [6400, 6400, 6400], profiles = new WeakMap();
  return {
    update(player, bots, active) {
      if (!active || !bots.length || !audioLevel('engine')) {
        if (voices) for (const voice of voices) if (voice.car) {
          follow(voice.g.gain, 0, ctx.currentTime, .045);
          voice.car = null;
        }
        return;
      }
      if (!ctx) {
        ctx = createAudioBus('engine');
        if (!ctx) return;
        voices = nearest.map(() => {
          const pan = ctx.createStereoPanner();
          pan.connect(ctx.destination);
          const g = gain(ctx, 0, pan);
          const lp = filter(ctx, 'lowpass', 800, .7, g);
          return { pan, g, lp, tone: oscillator(ctx, 'triangle', lp), car: null };
        });
      }
      const t = ctx.currentTime;
      if (t < next) return;
      next = t + 1 / 30;
      if (t >= scanAt) {
        scanAt = t + .12;
        nearest.fill(null);
        distance.fill(6400);
        for (const bot of bots) {
          const car = bot.car;
          if (!car || bot.finishTime != null) continue;
          const d = player.pos.distanceToSquared(car.pos);
          for (let i = 0; i < 3; i++) if (d < distance[i]) {
            for (let j = 2; j > i; j--) {
              nearest[j] = nearest[j - 1];
              distance[j] = distance[j - 1];
            }
            nearest[i] = car;
            distance[i] = d;
            break;
          }
        }
        for (const voice of voices) if (!nearest.includes(voice.car)) voice.car = null;
        for (const car of nearest) if (car && !voices.some(v => v.car === car)) {
          voices.find(v => !v.car).car = car;
        }
      }
      for (const { car, tone, lp, g, pan } of voices) {
        if (car) {
          const dx = car.pos.x - player.pos.x, dy = car.pos.y - player.pos.y, dz = car.pos.z - player.pos.z;
          const d = Math.hypot(dx, dy, dz);
          const ahead = (dx * player.fwd.x + dz * player.fwd.z) / Math.max(1, d);
          const side = (-dx * player.fwd.z + dz * player.fwd.x) / Math.max(1, d);
          const relative = ((car.vel?.x ?? 0) - (player.vel?.x ?? 0)) * dx + ((car.vel?.z ?? 0) - (player.vel?.z ?? 0)) * dz;
          let p = profiles.get(car);
          if (!p) { p = { ...SOUND_DEFAULTS, ...car.cfg?.sound }; profiles.set(car, p); }
          const hz = p.combustion < .1 ? 95 + Math.abs(car.speed || 0) * 5 : enginePitch(car, p);
          follow(tone.frequency, hz * clamp(1 - relative / (343 * Math.max(1, d)), .88, 1.12), t, .055);
          follow(lp.frequency, 380 + 980 / (1 + d / 15) + 170 * ahead, t, .08);
          follow(pan.pan, clamp(side * .85, -.85, .85), t, .09);
          follow(g.gain, .064 * clamp(1 - d / 80) / (1 + (d / 14) ** 2) * (.42 + .58 * clamp(car.thr || 0)) * (ahead < 0 ? .82 : 1), t, .08);
        } else follow(g.gain, 0, t, .065);
      }
    },
  };
}

export function createEngineReflection(track) {
  return (car) => {
    const near = car.trackInfo;
    if (!near || car.grounded === false || car.surface === 'water') return 0;
    const tube = track.tubeK?.[near.index] ?? 0;
    if (tube > 0) return tube * .82;
    if (track.jungle && near.sample?.space) return .74;
    const rail = track.railLimit?.(near);
    const wall = car.simT - car._wallAt < .23 ? .36 : 0;
    return rail == null ? wall : Math.max(wall, .36 * clamp(1 - Math.abs(rail - Math.abs(near.lateral)) / 3.2));
  };
}
