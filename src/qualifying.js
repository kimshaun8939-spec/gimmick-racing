import { t } from './i18n.js';
export const QUALIFYING_LAPS = 2;
export const QUALIFYING_DT = 1 / 120;
const wrap = t => (t % 1 + 1) % 1;

export function startFlyingLap(car, track) {
  const t = wrap(-Math.min(.065, 90 / track.length));
  car.placeAt(t, 0);
  car.mode = 'normal';
  car.trackInfo = track.nearest(car.pos);
  car.speed = car.forwardSpeed = 22;
  car.vel.copy(car.fwd).multiplyScalar(car.speed);
  car.fitGear();
  car.events.length = 0;
  return t;
}

export function createQualifyingTimer(startT, checkpoints) {
  let start = null, lastT = startT, cp = 0, invalid = false;
  const laps = [], attempts = [];
  return {
    laps, attempts,
    get started() { return start != null; },
    get left() { return QUALIFYING_LAPS - attempts.length; },
    get best() { return laps.length ? Math.min(...laps) : null; },
    step(car, track, time, reset) {
      if (!this.left || !car.trackInfo || track.onShortcut?.(car.pos)) return;
      if (reset && start != null) invalid = true;
      const t = car.trackInfo.t;
      const crossed = lastT > .9 && t < .1 && car.forwardSpeed > 0 && !reset;
      lastT = t;
      if (start == null) {
        if (crossed) start = time;
        return;
      }
      const next = checkpoints[cp];
      if (next != null && t >= next && t < next + .1) cp++;
      if (!crossed) return;
      const lap = invalid || cp !== checkpoints.length ? null : time - start;
      attempts.push(lap);
      if (lap != null) laps.push(lap);
      start = time;
      cp = 0;
      invalid = false;
    },
  };
}

export function qualifyingOrder(bots, playerTime, skipped = false) {
  const ranked = bots.map(b => ({ ...b }));
  ranked.push({ id: 'me', name: t("you"), time: skipped ? null : playerTime });
  ranked.sort((a, b) => (a.time ?? Infinity) - (b.time ?? Infinity)
    || Number(a.id === 'me') - Number(b.id === 'me') || a.id.localeCompare(b.id));
  return ranked.map((row, index) => ({ ...row, position: index + 1 }));
}

// Each job owns a separate Car and driver, with the same step and timing rules as the player.
export async function simulateQualifying(jobs, track, checkpoints, stepCar, cancelled = () => false, budget = () => 7) {
  const timeout = Math.max(220, track.length / 12 * 3);
  const active = jobs.map(job => ({ ...job, timer: createQualifyingTimer(startFlyingLap(job.car, track), checkpoints), steps: 0 }));
  const complete = [];
  while (active.length && !cancelled()) {
    const deadline = performance.now() + budget();
    do {
      for (let i = active.length - 1; i >= 0; i--) {
        const q = active[i];
        const time = ++q.steps * QUALIFYING_DT;
        // Car uses Math.random for kerb jitter and limiter RPM. Each car gets its own
        // seeded sequence for this synchronous step, independent of rendering and batching.
        const random = Math.random;
        Math.random = q.random;
        try {
          const controls = q.driver.controls({ since: time + 5, dt: QUALIFYING_DT,
            me: { progM: 0, lat: q.car.trackInfo?.lateral || 0 }, others: [], finished: false });
          stepCar(q.car, controls, time);
        } finally { Math.random = random; }
        const reset = q.car.events.includes('respawn');
        if (reset) q.driver.reset();
        q.timer.step(q.car, track, time, reset);
        q.car.events.length = 0;
        if (!q.timer.left || time >= timeout) {
          complete.push({ id: q.id, name: q.name, time: q.timer.best, laps: q.timer.attempts.slice() });
          active.splice(i, 1);
        }
      }
    } while (active.length && performance.now() < deadline);
    if (active.length) await new Promise(resolve => setTimeout(resolve, 0));
  }
  return complete;
}
