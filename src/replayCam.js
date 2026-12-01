import { t } from './i18n.js';
import * as THREE from 'three';

const { clamp, euclideanModulo: wrap, radToDeg } = THREE.MathUtils;
const UP = new THREE.Vector3(0, 1, 0);
const DOWN = new THREE.Vector3(0, -1, 0);
const CLEARANCE = .34;

export function createCameraCollision(track, scenery) {
  const direction = new THREE.Vector3(), origin = new THREE.Vector3();
  const floor = new THREE.Vector3(), mid = new THREE.Vector3();
  let nearby = null;
  const cached = new THREE.Vector3();

  function sweep(from, to, out) {
    direction.subVectors(to, from);
    const len = direction.length();
    if (len < 1e-4) return out.copy(to);
    direction.multiplyScalar(1 / len);
    const ray = track.castRay?.(from, direction, len + CLEARANCE);
    let safe = ray ? Math.min(len, Math.max(0, ray.distance - CLEARANCE)) : len;

    mid.lerpVectors(from, to, .5);
    const range = len / 2 + 3;
    if (scenery?.collidersNear && (nearby === null || cached.distanceTo(mid) + range > 45)) {
      nearby = scenery.collidersNear(mid.x, mid.z, Math.max(45, range));
      cached.copy(mid);
    }
    const horizontal = direction.x ** 2 + direction.z ** 2;
    if (horizontal > 1e-7) for (const c of nearby ?? []) {
      const x = from.x - c.x, z = from.z - c.z;
      const side = direction.x * x + direction.z * z;
      const disc = side * side - horizontal * (x * x + z * z - (c.r + CLEARANCE) ** 2);
      if (disc <= 0) continue;
      const t = (-side - Math.sqrt(disc)) / horizontal;
      if (t < 0 || t > safe) continue;
      const y = from.y + direction.y * t;
      if (y >= (c.yMin ?? c.y0 ?? -Infinity) && y <= (c.yMax ?? c.y1 ?? Infinity)) safe = Math.max(0, t - .03);
    }
    return out.copy(from).addScaledVector(direction, safe);
  }

  function move(from, to, out) {
    sweep(from, to, out);
    const ground = track.castRay?.(origin.copy(out).addScaledVector(UP, CLEARANCE), DOWN, CLEARANCE * 2);
    if (ground?.normal.y > .35) {
      floor.copy(out);
      floor.y = Math.max(out.y, ground.point.y + CLEARANCE);
      sweep(out, floor, origin);
      out.copy(origin);
    }
    return out;
  }

  return { move, sweep, reset() { nearby = null; } };
}

export function createBroadcastCamera({ track, scenery, camera }) {
  const L = track.length;
  const S = track.samples;
  const line = track.racingLine;
  const stations = (line?.apexes ?? []).map(({ i, side }) => ({ m: i * L / line.N, side: -side, kind: 'corner' }));
  for (let m = 50, side = 1; m < L; m += 105, side *= -1) {
    if (stations.every(s => Math.abs(s.m - m) > 49)) stations.push({ m, side, kind: 'straight' });
  }
  stations.sort((a, b) => a.m - b.m);
  const start = { m: 16, side: -1, kind: 'start' };
  const finish = { m: 24, side: 1, kind: 'finish' };
  const collision = createCameraCollision(track, scenery);
  const target = new THREE.Vector3(), aim = new THREE.Vector3(), wanted = new THREE.Vector3();
  const road = new THREE.Vector3(), tested = new THREE.Vector3(), home = new THREE.Vector3();
  const subject = new THREE.Vector3(), sightline = new THREE.Vector3();
  let obstructed = false, probeIn = 0;
  let current = null, age = 0, lens = 50, initial = true, key;

  function position(station) {
    if (station.pos) return station.pos;
    const s = S[Math.round(station.m / L * S.length) % S.length];
    const half = s.hw ?? (track.width ?? 14) / 2;
    road.copy(s.pos).addScaledVector(s.up ?? UP, 1);
    let best = null, farthest = 0;
    for (const side of [station.side, -station.side]) {
      home.copy(road).addScaledVector(s.right, side * (half + 5)).addScaledVector(UP, station.kind === 'start' ? 4 : 6);
      collision.move(road, home, tested);
      const d = tested.distanceToSquared(road);
      if (d > farthest) { farthest = d; best = tested.clone(); }
      if (tested.distanceToSquared(home) < .1) break;
    }
    return station.pos = best ?? road.clone().addScaledVector(UP, 3);
  }

  function update(v, other, dt, time, finishTime, worldKey) {
    if (key !== worldKey) {
      key = worldKey;
      for (const s of [...stations, start, finish]) s.pos = null;
      reset();
    }
    target.copy(v.pos).addScaledVector(v.up, .9).addScaledVector(v.fwd, clamp(v.speed * .13, 1, 8));
    if (other) target.lerp(other.pos, .43).addScaledVector(UP, .3);
    const ti = track.nearest(v.pos);
    const m = ti.t * L;
    const air = v.flying || v.pos.distanceToSquared(ti.sample?.pos ?? v.pos) > 40 ** 2;
    const special = time < 3.4 ? start : time >= finishTime - 2.4 && time <= finishTime + 3 ? finish : null;
    age += dt;
    let station = special;
    if (!station && !air) {
      const passed = current ? wrap(m - current.m + L / 2, L) - L / 2 : Infinity;
      if (current && current !== start && current !== finish && (age < 1.9 || (passed < 28 && passed > -105))) station = current;
      else station = stations.find(s => s.m >= m + 10) ?? stations[0] ?? start;
    }
    const changed = station !== current;
    if (changed) { current = station; age = 0; }
    if (station && !air) wanted.copy(position(station));
    else {
      wanted.copy(v.pos).addScaledVector(v.fwd, -17).addScaledVector(UP, 8);
      tested.crossVectors(v.up, v.fwd).normalize();
      wanted.addScaledVector(tested, 11);
      subject.copy(v.pos).addScaledVector(v.up, 1.1);
      collision.move(subject, wanted, wanted);
    }
    const distance = wanted.distanceTo(target);
    const framing = other ? 11 + v.pos.distanceTo(other.pos) * .28 : special ? 12 : 9;
    const fov = clamp(radToDeg(2 * Math.atan(framing / Math.max(1, distance))), 14, 71);
    // Distant stations cut once. Nearby positions, aim and zoom ease into the next shot.
    if (initial || (changed && camera.position.distanceToSquared(wanted) > 27 ** 2)) {
      camera.position.copy(wanted);
      aim.copy(target);
      lens = fov;
      initial = false;
    } else {
      camera.position.lerp(wanted, 1 - Math.exp(-6 * dt));
      aim.lerp(target, 1 - Math.exp(-7 * dt));
      lens = THREE.MathUtils.lerp(lens, fov, 1 - Math.exp(-3 * dt));
    }
    camera.up.copy(UP);
    camera.lookAt(aim);
    camera.fov = lens;
    return air ? t("air_relay") : special === start ? t("starting_line") : special === finish ? t("goal_line") : other ? t("closed_relay") : t("next_to_the_track");
  }

  function reset() { initial = true; current = null; age = probeIn = 0; obstructed = false; collision.reset(); }
  return { update, reset, get station() { return current ? stations.indexOf(current) : -1; } };
}
