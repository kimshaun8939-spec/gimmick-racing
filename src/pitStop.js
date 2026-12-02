import * as THREE from 'three';

const clamp = THREE.MathUtils.clamp;
const MERGE_START = 4;
const MERGE_END = 14;

export function createPitStops(lane, config = {}) {
  const duration = config.seconds ?? 2.65;
  const handoff = lane.exit - 10;
  const target = new THREE.Vector3();
  const states = new Map();
  const events = [];
  function reset(cars) {
    states.clear();
    events.length = 0;
    cars.forEach((car, i) => {
      const state = {phase: 'road', requested: false, inLane: false, count: 0, time: 0, progress: 0,
        box: lane.boxes[i], serve: false, distance: 0, merging: false, contact: 1,
        clearance: new Map(), ignored: new Set(), held: new Set()};
      states.set(car, state);
      car.pit = state;
    });
  }
  function request(car) {
    const p = states.get(car);
    if (!p || p.phase !== 'road') return false;
    return p.requested = !p.requested;
  }
  function inCorridor(car, s) {
    return car.grounded && lane.contains(s, car.trackInfo.lateral) && Math.abs(car.pos.y - lane.at(s).p.y) < 1.6;
  }
  function entering(car, s) {
    return s < lane.wallStart && car.forwardSpeed > 0 && inCorridor(car, s);
  }
  function updateContact(car) {
    const p = car.pit;
    if (!p || !car.trackInfo) return;
    if (p.phase !== 'road') {
      p.contact = 0;
    } else if (p.merging) {
      const s = lane.project(car.trackInfo, car.pos);
      if (s < handoff - 12 || s >= lane.exit + MERGE_END || car.events.includes('respawn')) {
        p.merging = false;
        p.contact = 1;
      } else {
        p.contact = THREE.MathUtils.smoothstep(s - lane.exit, MERGE_START, MERGE_END);
      }
    } else {
      const near = lane.coord(car.trackInfo.t);
      // Check the lane position after movement, including the first step across either opening.
      p.contact = near >= lane.entry - 5 && near <= lane.exit + 5 &&
        inCorridor(car, lane.project(car.trackInfo, car.pos)) ? 0 : 1;
    }
  }
  function step(car, input, dt, time, approachAutomatically, tyres) {
    const p = states.get(car), near = car.trackInfo;
    if (!p || !near) return input;
    const s = lane.project(near, car.pos);
    const entered = p.phase === 'road' && entering(car, s);
    if (p.contact < 1 || entered) {
      car.draft = car.draftTrain = car.assistDraft = car.tow = car.slingT = car.drs = 0;
    }
    if (p.phase === 'road' && (s < lane.approach || s > lane.exit)) return input;
    const speed = car.forwardSpeed, absSpeed = Math.abs(speed);
    const at = lane.at(s);
    const boxDelta = near.lateral - (at.center + 1.52) * lane.side;
    if (p.phase === 'service') {
      p.time = Math.min(duration, p.time + dt + 1e-12);
      p.progress = p.time / duration;
      if (p.time < duration) return null;
      tyres.reset(car);
      p.count++;
      p.serve = false;
      p.phase = 'exit';
      events.push({type: 'end', time, car, stop: p.count});
    }
    if (entered) {
      p.phase = 'lane';
      p.serve = true;
      p.requested = false;
      p.time = p.progress = 0;
      p.contact = 0;
      car.cNudge?.set(0, 0, 0);
      events.push({type: 'entry', time, car, stop: p.count + 1});
    }
    if (p.phase !== 'road' && (s < lane.entry - 9 || s >= handoff ||
        (s > lane.wallStart + 9 && s < lane.wallEnd - 1 && !inCorridor(car, s) && !lane.contains(s, near.lateral, 1.05)))) {
      p.merging = s >= handoff && s <= lane.exit + MERGE_END;
      p.requested = approachAutomatically && p.serve;
      p.phase = 'road';
      p.inLane = p.serve = false;
      events.push({type: 'exit', time, car, stop: p.count});
      return input;
    }
    if (p.phase === 'lane' && (s > p.box + 3.4 || !p.serve && s > lane.wallEnd)) {
      p.serve = false;
      p.phase = 'exit';
    }
    p.inLane = p.phase !== 'road' && s <= lane.endLimit;
    p.distance = Math.max(0, (p.serve ? p.box : handoff) - s);
    if (p.phase === 'lane' && p.serve && Math.abs(s - p.box) < 2.6 && Math.abs(boxDelta) < 1.48 &&
        absSpeed < .76 && car.grounded) {
      p.phase = 'service';
      p.progress = p.time = 0;
      car.vel.set(0, 0, 0);
      car.forwardSpeed = car.speed = car.yawRate = car.slip = car.thr = 0;
      car.fitGear();
      events.push({type: 'start', time, car, stop: p.count + 1});
      return null;
    }

    const requestedApproach = approachAutomatically && p.phase === 'road' && p.requested && s < lane.wallStart - 6;
    if (requestedApproach || p.phase !== 'road') {
      let desired = s < lane.startLimit
        ? Math.min(lane.approachSpeed, Math.sqrt(lane.limit ** 2 + 15 * Math.max(0, lane.startLimit - s - 5)))
        : s > lane.endLimit ? Math.min(lane.mergeSpeed, 24 + (s - lane.endLimit) * .52) : lane.limit - .22;
      const serviceBox = p.serve ? p.box : null;
      if (serviceBox != null) {
        const distance = serviceBox + .5 - s;
        desired = Math.min(desired, Math.max(Math.abs(boxDelta) > .98 && s < serviceBox - 3 ? 1.25 : .48,
          Math.sqrt(Math.max(0, 10.0 * (distance - 1.05)))));
      }
      const look = s + clamp(4.8 + absSpeed * .43, 4.8, 16);
      target.copy(lane.guide(look, serviceBox)).sub(car.pos);
      const yaw = Math.atan2(target.dot(car.right), target.dot(car.fwd));
      const error = desired - speed;
      input = {
        steer: requestedApproach && s < lane.entry - 56 ? input.steer : clamp(yaw * 2.65, -1, 1),
        throttle: clamp(.10 + error * .23, 0, 1),
        brake: absSpeed > .64 ? clamp(-error * .33, 0, 1) : 0,
      };
      if (car.manual && car.shiftTimer <= 0) {
        const gears = car.gearSpeeds(), engine = car.cfg.engine;
        if (car.gear < gears.length && car.rpm > engine.redline * engine.autoUp && input.throttle > .2) {
          input.shiftUp = true;
        } else if (car.gear > 1 && absSpeed / gears[car.gear - 1] < engine.autoDown && absSpeed / gears[car.gear - 2] < .9) {
          input.shiftDown = true;
        }
      }
    }
    if (p.inLane) {
      const cap = s < lane.startLimit
        ? Math.sqrt(lane.limit ** 2 + 12 * (lane.startLimit - s)) : lane.limit;
      const limited = absSpeed >= cap - .12 ? 0 : clamp((cap - absSpeed) * .92, 0, 1);
      if (s >= lane.startLimit && absSpeed > cap) {
        const factor = cap / absSpeed;
        car.forwardSpeed *= factor;
        car.speed *= factor;
        car.vel.multiplyScalar(factor);
      }
      input = {...input, throttle: Math.min(input.throttle, limited),
        brake: Math.max(input.brake || 0, clamp((absSpeed - cap) * .38, 0, 1)), drift: false, booster: false};
    }
    return input;
  }
  return {reset, request, step, updateContact, events};
}
