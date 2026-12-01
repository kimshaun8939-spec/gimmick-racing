import * as THREE from 'three';

const clamp = THREE.MathUtils.clamp;
const stopped = { throttle: 0, brake: 0, steer: 0 };
const target = new THREE.Vector3();

export function createPitStops(lane, config = {}) {
  const duration = config.seconds ?? 2.65;
  let boxOwner = null;
  const states = new Map();
  const events = [];
  function reset(cars) {
    states.clear();
    events.length = 0;
    boxOwner = null;
    for (const car of cars) {
      const state = { phase: 'road', requested: false, inLane: false, count: 0, time: 0, progress: 0, queued: false };
      states.set(car, state);
      car.pit = state;
    }
  }
  function request(car) {
    const p = states.get(car);
    if (!p || p.phase !== 'road') return false;
    return p.requested = !p.requested;
  }
  function step(car, input, dt, time, automatic = false, tyres) {
    const p = states.get(car);
    if (!p || !car.trackInfo) return input;
    p.queued = false;
    const near = car.trackInfo;
    const s = lane.coord(near.t), speed = Math.abs(car.forwardSpeed);
    if (p.phase === 'road' && (s < lane.entry - 80 || s > lane.entry + 29)) return input;
    const delta = lane.at(s).edge - near.lateral;
    if (p.phase === 'service') {
      p.time = Math.min(duration, p.time + dt + 1e-12);
      p.progress = p.time / duration;
      if (p.time < duration) return null;
      tyres.reset(car);
      p.count++;
      p.phase = 'exit';
      events.push({ type: 'end', time, car, stop: p.count });
    }

    // The gate must be crossed from the road in the driving direction.
    if (p.phase === 'road' && s >= lane.entry + 4 && s <= lane.entry + 29 &&
        Math.abs(delta) < 2.3 && car.grounded && car.forwardSpeed > 1) {
      p.phase = 'lane';
      p.time = p.progress = 0;
      p.requested = false;
      events.push({ type: 'entry', time, car, stop: p.count + 1 });
    }
    if ((p.phase === 'lane' || p.phase === 'exit') &&
        (s < lane.entry - 5 || s > lane.exit + 52 || p.phase === 'lane' && Math.abs(delta) > 5.5)) {
      p.phase = 'road';
      if (boxOwner === car) boxOwner = null;
      events.push({ type: 'exit', time, car, stop: p.count });
    }
    if (p.phase === 'lane' && s > lane.box + 4.5) p.phase = 'exit';
    p.inLane = p.phase === 'lane' || p.phase === 'exit' && s <= lane.exit - 7;
    if (boxOwner === car && s > lane.box + 8) boxOwner = null;
    if (p.phase === 'lane' && Math.abs(s - lane.box) < 3.15 && Math.abs(delta) < 2.30 &&
        speed < .75 && car.grounded && (!boxOwner || boxOwner === car)) {
      boxOwner = car;
      p.phase = 'service';
      p.progress = p.time = 0;
      car.vel.set(0, 0, 0);
      car.forwardSpeed = car.speed = car.yawRate = car.slip = car.thr = 0;
      events.push({ type: 'start', time, car, stop: p.count + 1 });
      return null;
    }
    if (automatic && (p.phase !== 'road' || p.requested && s >= lane.entry - 80 && s < lane.entry + 29)) {
      let stopAt = lane.box + .6;
      if (boxOwner && boxOwner !== car) stopAt = lane.box - 11;
      let queueDistance = Infinity;
      for (const [other, otherState] of states) {
        if (other === car || !(otherState.inLane || otherState.queued) || !other.trackInfo) continue;
        const ahead = lane.coord(other.trackInfo.t);
        if (ahead > s && ahead < lane.box + 9) {
          queueDistance = Math.min(queueDistance, ahead - s);
          stopAt = Math.min(stopAt, ahead - 9);
        }
      }
      const waiting = stopAt < lane.box;
      p.queued = p.phase === 'road' && waiting && queueDistance < 22 && Math.abs(delta) < 4;
      let desired = lane.limit - 1.2;
      if (p.phase === 'lane' || p.queued) {
        const distance = stopAt - s;
        desired = Math.min(desired, Math.sqrt(Math.max(0, 2 * 4.2 * (distance - 1.2))));
        if (!waiting) {
          desired = Math.max(Math.abs(delta) > 1.8 ? 2 : .52, desired);
        }
      }
      if (p.phase === 'exit' && s >= lane.exit - 7) desired = 25;
      const look = s + clamp(4 + speed * .47, 4.2, 16);
      target.copy(lane.guide(look, look)).sub(car.pos);
      const yaw = Math.atan2(target.dot(car.right), target.dot(car.fwd));
      const error = desired - car.forwardSpeed;
      input = { ...stopped,
        steer: clamp(yaw * 2.35, -1, 1),
        throttle: clamp(.08 + error * .16, 0, 1),
        // S reverses below 0.5 m/s. A little throttle holds the stopped car instead.
        brake: speed > .65 ? clamp(-error * .34, 0, 1) : 0 };
      if (desired === 0 && speed <= .65) input = stopped;
    }
    if (p.inLane) {
      const limited = speed >= lane.limit - .35 ? 0 : clamp((lane.limit - speed) * .32, 0, 1);
      input = { ...input, throttle: Math.min(input.throttle, limited), brake: Math.max(input.brake || 0, clamp((speed - lane.limit) * .42, 0, 1)),
        drift: false, booster: false };
    }
    return input;
  }
  return { reset, request, step, events, get boxOwner() { return boxOwner; } };
}
