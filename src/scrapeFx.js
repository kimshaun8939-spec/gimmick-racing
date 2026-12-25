// 긁힘 불꽃 + 쇳소리 + 쾅 (feelFx 2)
//   벽·레일: car.js가 남겨 두는 마지막 벽 방향(_wallNormal)·시각(_wallAt), 옆 차 비비기: raceSystem이 남기는 _rubNormal·_rubAt 을 읽기만 함.
//   닿은 자리 = 그 방향으로 가장 튀어나온 차 모서리(나란하면 옆면을 따라 고르게).
import * as THREE from 'three';
import { follow } from './fxAudio.js';
import { rnd } from './fxParticles.js';

const HOT = [1, 1, 1], COOL = [0.55, 0.75, 1.25];
const _s = new THREE.Vector3(), _p = new THREE.Vector3(), _v = new THREE.Vector3();
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));

export function createScrapeFx({ sparks, audio, power }) {
  let loop = null, level = 0, acc = 0;
  const prev = new THREE.Vector3(), prevUp = new THREE.Vector3(0, 1, 0);
  let had = false, wasTouch = false, thudAt = -9, touchAt = -9, time = 0, wasGround = true, fall = 0, press = 0, bottomAt = -9, airT = 0;

  function initLoop() {
    const c = audio.ctx, out = audio.gain(0, audio.out), pan = c.createStereoPanner();
    pan.connect(out);
    const mix = audio.gain(1, pan);
    // 쇠가 갈리는 소리: 서로 안 맞는 높이의 좁은 울림 4개 + 거친 바닥 잡음
    const rings = [[1240, 9, 0.5], [2130, 12, 0.42], [3370, 14, 0.3], [4910, 10, 0.16]].map(([hz, q, k]) => ({ hz, f: audio.filter('bandpass', hz, q, audio.gain(k * 2.2, mix)) }));
    const rough = audio.filter('bandpass', 700, 0.8, audio.gain(0.34, mix));
    const chop = audio.gain(0.72, rough);
    for (const r of rings) chop.connect(r.f);
    const lfo = c.createOscillator(); lfo.type = 'triangle'; lfo.frequency.value = 23; lfo.connect(audio.gain(0.26, chop.gain)); lfo.start();
    audio.loop(chop, 0.4);
    loop = { out, pan, rings, rough, lfo };
  }
  /** 쾅: 약하면 '툭', 세면 낮은 '쿵' + 찌그러지는 쇳소리. k 0~1 */
  function thud(k, side = 0, metal = 1) {
    if (!audio.ready()) return;
    const pan0 = clamp(side * 0.55, -0.6, 0.6);
    audio.shot({ type: 'sine', f0: 118 + 40 * k, f1: 40, dur: 0.12 + 0.2 * k, peak: 0.1 + 0.34 * k, attack: 0.004, pan0 });
    audio.shot({ type: 'noise', filter: 'lowpass', f0: 700 + 1500 * k, f1: 160, q: 0.6, dur: 0.08 + 0.18 * k, peak: 0.08 + 0.3 * k, attack: 0.002, pan0 });
    if (metal && k > 0.22) {
      audio.shot({ type: 'triangle', f0: 610, f1: 540, dur: 0.12 + 0.16 * k, peak: 0.05 * k, attack: 0.002, pan0 });
      audio.shot({ type: 'noise', f0: 3100, f1: 1700, q: 3.2, dur: 0.1 + 0.2 * k, peak: 0.2 * k, attack: 0.002, pan0 });
    }
  }
  /** n = 벽 → 차 방향. 닿은 자리 하나를 _p에 */
  function touchPoint(view, box, n, up) {
    _s.crossVectors(view.up, view.fwd).normalize();
    const along = -n.dot(view.fwd), across = -n.dot(_s), sg = Math.sign(across) || 1;
    const flat = Math.abs(along) < 0.12;
    const z = flat ? -box.back + rnd() * (box.front + box.back) : along > 0 ? box.front - rnd() * 0.25 : -box.back + rnd() * 0.25;
    const x = Math.abs(across) < 0.25 ? (rnd() * 2 - 1) * box.half : sg * box.half;
    _p.copy(view.pos).addScaledVector(view.fwd, z).addScaledVector(_s, x).addScaledVector(view.up, up);
    return -sg; // 소리 좌우: 모델 +x = 운전자 왼쪽
  }
  function spray(view, vel, n, count, speed, life, tint) {
    const k = power();
    if (k <= 0) return;
    for (let i = 0; i < count; i++) {
      const drag = 0.25 + rnd() * 0.5, out = 1 + rnd() * 3.5;
      // 차보다 느리게 날아가 뒤로 흘러 보임 + 벽에서 바깥쪽으로 조금 + 위로
      sparks.add(_p.x + (rnd() - 0.5) * 0.12, _p.y + (rnd() - 0.5) * 0.2, _p.z + (rnd() - 0.5) * 0.12,
        vel.x * drag + n.x * out + (rnd() - 0.5) * 3, vel.y * drag + 0.8 + rnd() * (2.2 + speed * 0.035), vel.z * drag + n.z * out + (rnd() - 0.5) * 3,
        life * (0.45 + rnd() * 0.75), 0.012 + rnd() * 0.01, view.pos.y + 0.03, 0.7 + rnd() * 0.8, tint, 0.022 + rnd() * 0.016);
    }
  }
  function contactOf(car) {
    // _wallNormal은 벽 바로 옆(18 cm 안)을 벗어나면 car.js가 지움. 핸들로 떨어져 나가는 중이면 안 긁힘
    const wall = car._wallNormal && car.simT > 0 && (car.simT - car._wallAt < 0.06 || car.vel.dot(car._wallNormal) < 0.25) ? car._wallNormal : null;
    const rub = !wall && car._rubNormal && car.simT - car._rubAt < 0.09 ? car._rubNormal : null;
    return wall || rub;
  }

  return {
    thud, contactOf,
    /** box = 차 앞·뒤·반폭 (모델에서 읽은 값: 물리용 외곽은 안 건드림). events = 이번 프레임에 난 car.events 이름 (Set) */
    update(dt, car, view, box, others, n, events, tint = HOT, rear = false) {
      time += dt;
      _v.copy(car.vel).sub(prev);
      const jump = had ? _v.length() : 0, speed = car.vel.length();
      const wet = car.surface === 'water' || car.mode === 'boat';
      const respawned = events.has('respawn');
      const nrm = respawned ? null : contactOf(car), touching = !!nrm && speed > 3 && !car.flying;
      let side = 0;
      if (touching && box) {
        const k = clamp((speed - 5) / 45);
        side = touchPoint(view, box, nrm, 0.28 + rnd() * 0.25);
        if (!wet) {
          acc += dt * (30 + 170 * k) * (speed > 7 ? 1 : 0);
          const c = Math.min(9, Math.floor(acc));
          acc -= c;
          for (let i = 0; i < c; i++) { touchPoint(view, box, nrm, 0.22 + rnd() * 0.4); spray(view, car.vel, nrm, 1, speed, 0.5, tint); }
        }
      } else acc = 0;
      // 부딪힌 순간: 속도가 한 번에 바뀐 크기로 세기를 정함 (물리 값은 읽기만)
      const hit = !respawned && had && (events.has('bump') || (jump > 1 && (events.has('smash') || events.has('barricade'))) || (touching && !wasTouch && jump > 1.2));
      if (hit && time - thudAt > 0.16) {
        const k = clamp((jump - 0.8) / 17, events.has('bump') ? 0.18 : 0.05);
        thudAt = time;
        if (!rear) thud(k, side, wet ? 0 : 1); // 앞뒤로 차끼리 박는 소리는 raceSystem(playRearBump)에 이미 있음
        if (touching && !wet && k > 0.12) { touchPoint(view, box, nrm, 0.35); spray(view, car.vel, nrm, Math.round(8 + 34 * k), speed, 0.7, tint); }
      }
      wasTouch = touching;

      // 긁는 소리: 닿아 있는 동안만, 빠를수록 크고 높게. 떼면 0.1초 안에 사라짐
      const want = touching && !wet ? clamp((speed - 4) / 30) : 0;
      level += (want - level) * (1 - Math.exp(-(want > level ? 28 : 16) * dt));
      if ((level > 0.01 || loop) && audio.ready()) {
        if (!loop) initLoop();
        const t = audio.ctx.currentTime, k = clamp(speed / 70);
        follow(loop.out.gain, level < 0.01 ? 0 : 0.34 * level * (0.45 + 0.55 * k), t, 0.025);
        follow(loop.pan.pan, clamp(side * 0.5, -0.5, 0.5), t, 0.05);
        for (const r of loop.rings) follow(r.f.frequency, r.hz * (0.72 + 0.5 * k), t, 0.06);
        follow(loop.rough.frequency, 420 + 900 * k, t, 0.06);
        follow(loop.lfo.frequency, 14 + 30 * k, t, 0.08);
      }

      // 착지: 떨어진 속도로 세기. 큰 눌림(움푹한 길을 빠르게): 위 방향이 바뀌는 빠르기 × 속도
      if (!car.grounded) { fall = Math.max(0, -car.vel.y); airT += dt; }
      else {
        if (!wasGround && airT > 0.25 && had && !respawned && !wet) {
          const k = clamp((fall - 3) / 15);
          if (k > 0.02) {
            if (time - thudAt > 0.16) { thudAt = time; thud(0.12 + 0.55 * k, 0, k > 0.45 ? 1 : 0); }
            if (box) bottom(view, car, box, Math.round(6 + 34 * k), speed, tint);
          }
        }
        airT = 0;
        const pitch = had && !respawned && dt > 0 && wasGround ? -(car.up.x - prevUp.x) * car.fwd.x - (car.up.y - prevUp.y) * car.fwd.y - (car.up.z - prevUp.z) * car.fwd.z : 0;
        press += ((pitch / Math.max(dt, 0.004)) * speed - press) * (1 - Math.exp(-9 * dt));
        if (press > 17 && speed > 42 && !wet && box && time - bottomAt > 1.1 && !car.magnet) {
          bottomAt = time;
          bottom(view, car, box, 12 + Math.round(clamp((press - 17) / 20) * 16), speed, tint);
          if (audio.ready()) audio.shot({ type: 'noise', f0: 2400, f1: 900, q: 1.6, dur: 0.16, peak: 0.07, attack: 0.004 });
        }
      }
      wasGround = car.grounded;
      // 가까운 상대가 벽·다른 차를 긁을 때는 불꽃만 (소리는 내 것만 = 시끄럽지 않게)
      for (let i = 0; i < n; i++) {
        const o = others[i], on = contactOf(o.car), v = o.car.vel.length();
        if (!on || v < 9 || !o.box || o.car.mode === 'boat' || rnd() > dt * 45) continue;
        touchPoint(o.view, o.box, on, 0.25 + rnd() * 0.3);
        spray(o.view, o.car.vel, on, 2, v, 0.45, tint);
      }
      prev.copy(car.vel); prevUp.copy(car.up); had = true;
      if (respawned) { press = 0; fall = 0; }
    },
    reset() { had = false; wasTouch = false; level = 0; press = fall = airT = 0; wasGround = true; if (loop) { loop.out.gain.cancelScheduledValues(0); loop.out.gain.setTargetAtTime(0, audio.ctx.currentTime, 0.01); } },
    get level() { return level; },
  };

  function bottom(view, car, box, count, speed, tint) {
    if (power() <= 0) return;
    _s.crossVectors(view.up, view.fwd).normalize();
    _v.copy(view.up);
    for (let i = 0; i < count; i++) {
      _p.copy(view.pos).addScaledVector(view.fwd, -box.back * (0.35 + rnd() * 0.55)).addScaledVector(_s, (rnd() * 2 - 1) * box.half * 0.6).addScaledVector(view.up, 0.07);
      const drag = 0.3 + rnd() * 0.45;
      sparks.add(_p.x, _p.y, _p.z, car.vel.x * drag + _s.x * (rnd() - 0.5) * 5, Math.max(0, car.vel.y) * drag + 0.6 + rnd() * 2.6, car.vel.z * drag + _s.z * (rnd() - 0.5) * 5,
        0.25 + rnd() * 0.45, 0.011 + rnd() * 0.009, view.pos.y + 0.02, 0.8 + rnd() * 0.7, tint, 0.024);
    }
  }
}
export { HOT, COOL };
