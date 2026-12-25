// 순간 연출 (feelFx 5): 마지막 바퀴 시작·추월로 순위 오름·완주에 짧은 관중 함성, 완주 때만 1초 안쪽의 카메라 연출.
//   큰 글자·번쩍임은 안 넣음 (이미 있는 띠 알림과 겹치고 사용자가 싫어함). 물리·기록 시각은 안 건드림.
import * as THREE from 'three';
import { rnd } from './fxParticles.js';

const _o = new THREE.Vector3(), _look = new THREE.Vector3();
const FIN = 1.0; // 완주 카메라 길이(초)

export function createMomentFx({ audio, calm, solo }) {
  let time = 0, lap = null, best = null, stable = 0, shown = null, upAt = -9, phase = null, fin = -1, turn = 0;
  const log = [];

  /** 관중 함성: 사람 목소리 울림 자리(500·1100·2600 Hz)의 잡음을 겹쳐 '와아' + 휘파람 몇 개 */
  function cheer(k, dur, result = false) {
    if (!result && !audio.ready()) return;
    const to = result ? audio.resultOut() : audio.out;
    if (!to) return;
    for (const [f0, f1, q, p] of [[430, 560, 1.6, 0.3], [980, 1240, 2.2, 0.2], [2350, 2800, 2.4, 0.09]])
      for (const side of [-0.6, 0.6]) audio.shot({ type: 'noise', f0: f0 * (1 + 0.06 * side), f1: f1 * (1 + 0.05 * side), curve: 0.4, q, dur: dur * (0.9 + rnd() * 0.2), peak: p * k, attack: dur * 0.22, pan0: side, to, at: side > 0 ? 0.05 : 0 });
    if (dur > 1.2) for (let i = 0; i < 4; i++) {
      const f = 1500 + rnd() * 700, at = 0.15 + rnd() * dur * 0.45;
      audio.shot({ type: 'sine', f0: f, f1: f * 1.45, dur: 0.28 + rnd() * 0.2, peak: 0.018 * k, attack: 0.06, at, pan0: rnd() * 1.4 - 0.7, to });
    }
  }
  /** 순위 오름: 아주 짧은 두 음 '띵-띵' + 작은 환호 */
  function rise() {
    if (!audio.ready()) return;
    audio.shot({ type: 'triangle', f0: 660, dur: 0.16, peak: 0.075, attack: 0.006 });
    audio.shot({ type: 'triangle', f0: 990, dur: 0.26, peak: 0.075, attack: 0.006, at: 0.075 });
    cheer(0.34, 0.75);
  }

  return {
    cheer, rise, log,
    /** st = {phase, lap, laps, position, clock, cars} */
    update(dt, st) {
      time += dt;
      if (st.phase === 'racing') {
        if (lap != null && st.lap > lap && st.lap === st.laps && st.laps > 1) { cheer(0.62, 1.5); log.push(['last', st.clock]); }
        lap = st.lap;
        // 순위: 0.5초 넘게 유지된 것만, 출발 뒤 6초부터, 5초에 한 번만
        if (st.cars > 1) {
          if (st.position !== shown) { shown = st.position; stable = 0; } else stable += dt;
          if (stable > 0.5) {
            if (best != null && shown < best && st.clock > 6 && time - upAt > 5) { upAt = time; rise(); log.push(['up', st.clock, shown]); }
            best = shown;
          }
        }
      }
      if (phase === 'racing' && st.phase === 'finished') {
        cheer(!(st.cars > 1) || st.position <= 3 ? 1 : 0.6, 2.4, true);
        log.push(['finish', st.clock]);
        if (solo && !calm()) { fin = 0; turn = 0; document.getElementById('results')?.classList.add('fx-finish'); }
      }
      phase = st.phase;
      if (fin >= 0) {
        fin += dt;
        if (fin >= FIN) { fin = -1; document.getElementById('results')?.classList.remove('fx-finish'); }
      }
    },
    /** 완주 1초: 카메라가 낮게 옆으로 돌며 차를 비추고 제자리로 (updateCamera 바로 뒤에 부름) */
    camera(camera, view) {
      if (fin < 0) return;
      if (!turn) turn = (view.trackInfo?.lateral ?? 0) > 0 ? -0.95 : 0.95; // 길 안쪽으로 돌기 (끝까지 같은 쪽)
      const u = fin / FIN, k = Math.sin(Math.PI * u) ** 1.2;
      _look.copy(view.pos).addScaledVector(view.up, 0.9);
      _o.copy(camera.position).sub(_look).applyAxisAngle(view.up, turn * k).multiplyScalar(1 - 0.22 * k);
      const h = _o.dot(view.up);
      _o.addScaledVector(view.up, -Math.max(0, h - 0.35) * 0.72 * k);
      camera.getWorldDirection(_dir).multiplyScalar(9).add(camera.position);
      camera.position.copy(_look).add(_o);
      camera.lookAt(_dir.lerp(_look, Math.min(1, k * 1.15)));
    },
    get finishing() { return fin >= 0; },
    reset() { lap = best = shown = phase = null; stable = 0; fin = -1; document.getElementById('results')?.classList.remove('fx-finish'); },
  };
}
const _dir = new THREE.Vector3();
