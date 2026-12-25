// 스치는 소리 (feelFx 4)
//   1) 다른 차를 지나치거나 지나쳐질 때 '슈웅': 옆을 지나는 순간에 맞춰, 거리·상대 속도만큼 크기·길이·음높이(도플러), 왼쪽/오른쪽
//   2) 터널 들어가고 나올 때·다리 시작/끝·출발 게이트 밑: 짧은 바람 압력음 '훕'
//   3) 난간·벽 바로 옆을 빠르게 달릴 때: 그쪽 귀에 낮게 끊기는 바람 소리 (닿으면 긁는 소리가 대신함)
import * as THREE from 'three';
import { follow } from './fxAudio.js';

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const _d = new THREE.Vector3(), _r = new THREE.Vector3();

export function createPassFx({ track, audio }) {
  const memory = new WeakMap();
  let time = 0, loop = null, near = 0, lastT = null, gateAt = -9, busyUntil = -9;
  // 압력음이 날 자리 (코스 위치 t): 있는 맵만
  const gates = [{ t: 0, k: 0.55 }];
  const add = (list, k) => { for (const r of list || []) { const a = r.t0 ?? r.from ?? r[0], b = r.t1 ?? r.to ?? r[1]; if (Number.isFinite(a)) gates.push({ t: a % 1, k }); if (Number.isFinite(b)) gates.push({ t: b % 1, k: k * 0.8 }); } };
  add(track.tunnels, 1);
  if (Array.isArray(track.bridges)) add(track.bridges, 0.5);
  if (track.tube && !Array.isArray(track.tube)) add([track.tube], 0.9);

  function pressure(k) {
    if (!audio.ready()) return;
    audio.shot({ type: 'noise', filter: 'lowpass', f0: 210, f1: 620, q: 0.9, dur: 0.24, peak: 0.36 * k, attack: 0.07 });
    audio.shot({ type: 'noise', f0: 900, f1: 420, q: 0.8, dur: 0.3, peak: 0.07 * k, attack: 0.05, at: 0.03 });
  }
  /** side: -1 왼쪽 ~ 1 오른쪽, rel: 상대 속도(m/s, + = 내가 지나침), gap: 옆 거리(m) */
  function whoosh(side, rel, gap, hz = 150) {
    if (!audio.ready() || time < busyUntil) return false;
    const s = Math.abs(rel), k = clamp((s - 2) / 26) ** 0.7 * clamp(1.25 - gap / 9), dur = clamp(9 / Math.max(6, s), 0.28, 0.85);
    if (k < 0.04) return false;
    busyUntil = time + 0.12;
    // 실제 도플러 비율(소리 속도 343 m/s)을 조금 과장
    const up = 1 + (s / 343) * 2.2, down = 1 - (s / 343) * 2.2, a = side * 0.45, b = side * 0.85;
    audio.shot({ type: 'noise', f0: 1150 * up + 260 * k, f1: 430 * down, q: 0.9, dur, peak: 0.42 * k, attack: dur * 0.36, pan0: a, pan1: b });
    audio.shot({ type: 'noise', filter: 'lowpass', f0: 380 * up, f1: 170 * down, q: 0.7, dur: dur * 1.1, peak: 0.26 * k, attack: dur * 0.4, pan0: a, pan1: b });
    audio.shot({ type: 'triangle', f0: hz * up * 1.06, f1: hz * down * 0.94, dur, peak: 0.075 * k, attack: dur * 0.35, pan0: a, pan1: b });
    return true;
  }

  return {
    whoosh, pressure, gates,
    /** all = 모든 상대 [{pos, vel, car}] (봇·온라인) */
    update(dt, car, all, n, touching, active) {
      time += dt;
      const speed = car.vel.length();
      _r.crossVectors(car.fwd, car.up).normalize(); // 운전자 오른쪽
      if (active) for (let i = 0; i < n; i++) {
        const o = all[i];
        _d.copy(o.pos).sub(car.pos);
        if (_d.lengthSq() > 900) { memory.delete(o.key); continue; }
        const along = _d.dot(car.fwd), side = _d.dot(_r), high = _d.dot(car.up);
        let m = memory.get(o.key);
        if (!m) { memory.set(o.key, (m = { along, at: -9 })); continue; }
        const rel = car.vel.dot(car.fwd) - o.vel.dot(car.fwd); // + = 내가 더 빠름
        const eta = Math.abs(rel) > 0.5 ? along / rel : 99; // 나란해질 때까지(초)
        const crossed = along * m.along < 0;
        // 소리의 가장 큰 순간이 나란한 순간과 맞도록 조금 먼저 시작
        if (time - m.at > 1.6 && Math.abs(rel) > 2.2 && speed + o.vel.length() > 14 && Math.abs(side) < 9 && Math.abs(high) < 3 && (crossed || (eta > 0 && eta < 0.16)))
          if (whoosh(clamp(side / 2.2, -1, 1), rel, Math.max(0, Math.abs(side) - 1.9), 105 + Math.abs(o.vel.length()) * 1.5)) m.at = time;
        m.along = along;
      }
      // 터널·다리·게이트
      const ti = car.trackInfo;
      if (ti && active) {
        if (lastT != null && speed > 28 && car.grounded) for (const g of gates) {
          let a = g.t - lastT, b = g.t - ti.t;
          a -= Math.round(a); b -= Math.round(b);
          if (a > 0 && b <= 0 && a < 0.05 && time - gateAt > 0.5) { gateAt = time; pressure(g.k * clamp((speed - 24) / 40, 0.2, 1)); }
        }
        lastT = ti.t;
      }
      // 난간 옆
      const lim = ti && track.railLimit ? track.railLimit(ti) : null;
      const room = lim == null ? 99 : lim - Math.abs(ti.lateral) - 1.0;
      const want = active && !touching && car.grounded && room < 2.2 ? clamp(1 - room / 2.2) * clamp((speed - 34) / 34) : 0;
      near += (want - near) * (1 - Math.exp(-10 * dt));
      if ((near > 0.02 || loop) && audio.ready()) {
        if (!loop) {
          const out = audio.gain(0, audio.out), pan = audio.ctx.createStereoPanner(); pan.connect(out);
          const f = audio.filter('bandpass', 420, 0.8, pan), am = audio.gain(0.6, f);
          const lfo = audio.ctx.createOscillator(); lfo.frequency.value = 12; lfo.connect(audio.gain(0.38, am.gain)); lfo.start();
          audio.loop(am, 1.3);
          loop = { out, pan, f, lfo };
        }
        const t = audio.ctx.currentTime, across = ti ? Math.sign(ti.lateral) * Math.sign(ti.sample.right.dot(_r) || 1) : 0;
        follow(loop.out.gain, near < 0.02 ? 0 : 0.13 * near, t, 0.05);
        follow(loop.pan.pan, across * 0.6, t, 0.08);
        follow(loop.f.frequency, 260 + 6 * speed, t, 0.08);
        follow(loop.lfo.frequency, clamp(speed / 4.5, 5, 18), t, 0.08);
      }
    },
    reset() { lastT = null; near = 0; if (loop) follow(loop.out.gain, 0, audio.ctx.currentTime, 0.01); },
  };
}
