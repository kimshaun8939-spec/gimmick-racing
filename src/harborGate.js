import * as THREE from 'three';
import { amber, board, box, container, dark, frame, gantry, signTexture, steel, texture, zinc } from './harborKit.js';

const { clamp, smoothstep } = THREE.MathUtils;
const colors = { green: '#6ef5b7', yellow: '#ffd362', red: '#ff7469' };

export function harborGateState(spec, raceClock = 0) {
  const p = ((raceClock % spec.period) + spec.period) % spec.period;
  const lift = smoothstep(p, spec.liftAt, spec.openAt) * (1 - smoothstep(p, spec.closeAt, spec.downAt));
  const open = p >= spec.openAt && p < spec.closeAt;
  const color = open ? p < spec.warnAt ? 'green' : 'yellow' : 'red';
  const remaining = open ? spec.closeAt - p : (spec.openAt - p + spec.period) % spec.period;
  return { open, color, remaining, height: lift * spec.clearance };
}

export function buildHarborGate(track, scene) {
  const spec = track.data.gate, s = track.sampleAt(spec.t), lane = s.shortcutLat;
  const floor = track.surf(s, lane), pivot = lane / 2;
  const theta = Math.atan2(-s.tan.x, -s.tan.z);
  const visual = track.surf(s, pivot);
  const holder = frame(track.group, visual.x, visual.y, visual.z, theta);
  gantry(holder, 29, 17.5, 8, true);

  const moving = frame(scene, floor.x, floor.y, floor.z, theta);
  const load = frame(moving, 0, 0, 0);
  container(load, 0, .12, 0, 3, spec.panelWidth);
  box(load, steel, 0, 3.06, 0, spec.panelWidth + .16, .26, 2.79);
  const caution = texture(320, 32, (g, w, h) => {
    g.fillStyle = '#d3a24b'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#202734';
    for (let x = -32; x <= w; x += 42) {
      g.beginPath(); g.moveTo(x, 0); g.lineTo(x + 20, 0); g.lineTo(x + 46, h); g.lineTo(x + 26, h); g.fill();
    }
  });
  board(load, caution, 0, .28, 1.32, spec.panelWidth, .32);
  const trolley = box(holder, dark, lane - pivot, 16.79, 0, 5.5, 1.12, 4.7);
  box(holder, zinc, lane - pivot, trolley.position.y - .36, 0, 7.8, .45, 2.25);
  const ropes = [];
  for (const x of [-3.7, 3.7]) for (const z of [-.92, .92]) {
    ropes.push(box(moving, zinc, x, 0, z, .095, 1, .095));
  }

  const screen = texture(768, 286, () => {});
  const ctx = screen.image.getContext('2d');
  const bulbs = {};
  for (const key of Object.keys(colors)) {
    bulbs[key] = new THREE.MeshBasicMaterial({ color: '#3a454b', toneMapped: false });
  }
  function sign(t, lat, width, height, direction, suspended = false) {
    const p = track.sampleAt(t), loc = track.surf(p, lat);
    const post = frame(track.group, loc.x, loc.y, loc.z, Math.atan2(-p.tan.x, -p.tan.z));
    for (const x of [-width / 2 + .34, width / 2 - .34]) {
      if (suspended) box(post, steel, x, (height + 17.42) / 2, -.17, .19, 17.42 - height, .28);
      else {
        box(post, steel, x, height / 2, 0, .19, height, .24);
        box(post, amber, x, .36, 0, .42, .72, .43);
      }
    }
    box(post, dark, 0, height, 0, width + .28, width * .38 + .21, .2);
    board(post, screen, 0, height, .12, width, width * .372);
    if (direction) board(post, signTexture(direction, '', '#e2e9e5'), 0, height + width * .29, .122, width, width * .20);
    const group = frame(scene, loc.x, loc.y, loc.z, post.rotation.y);
    Object.keys(bulbs).forEach((key, i) => box(group, bulbs[key], (i - 1) * .52, height - width * .235, .19, .36, .18, .16));
  }
  spec.notices.forEach((t, i) => sign(t, -track.sampleAt(t).left - 7.2, 7.2, 3.22, i === 0 ? '143 m' : '82 m'));
  const offset = 3.31 / track.length;
  sign(spec.t - offset, lane + 9.5, 8.8, 7.65, null, true);
  const arrow = frame(track.group, visual.x, visual.y, visual.z, theta);
  for (const x of [-pivot - 3.3, -pivot + 3.3]) box(arrow, zinc, x, 12.5, 3.31, .22, 9.8, .24);
  box(arrow, dark, -pivot, 7.7, 3.31, 8.16, 2.64, .27);
  board(arrow, signTexture('바깥길 ↑', 'MAIN ROUTE · 항상 열림', '#b8e7ee'), -pivot, 7.7, 3.45, 8, 2.5);

  let clock = 0, display = '', encounters = new WeakMap();
  const delta = new THREE.Vector3(), velocity = new THREE.Vector3();
  function draw(seconds = clock) {
    const state = harborGateState(spec, seconds);
    load.position.y = state.height;
    for (const rope of ropes) {
      const lower = state.height + 3.17;
      rope.position.y = (lower + 16.42) / 2;
      rope.scale.y = 16.42 - lower;
    }
    const tenth = (Math.ceil(state.remaining * 10) / 10).toFixed(1), key = state.color + tenth;
    if (display === key) return;
    display = key;
    for (const [signal, material] of Object.entries(bulbs)) material.color.set(signal === state.color ? colors[signal] : '#3a454b');
    const color = colors[state.color];
    const label = state.color === 'green' ? '열림' : state.color === 'yellow' ? '곧 닫힘' : '닫힘';
    ctx.fillStyle = '#132235'; ctx.fillRect(0, 0, 768, 286);
    ctx.fillStyle = color; ctx.fillRect(0, 0, 768, 13);
    ctx.textAlign = 'left'; ctx.font = '700 50px sans-serif'; ctx.fillText('왼쪽 크레인 지름길', 24, 74);
    ctx.font = '800 73px sans-serif'; ctx.fillText(label, 25, 164);
    ctx.textAlign = 'right'; ctx.font = '800 115px monospace'; ctx.fillText(tenth, 657, 173);
    ctx.font = '700 42px sans-serif'; ctx.fillText('초', 726, 170);
    ctx.fillStyle = '#273c51'; ctx.fillRect(0, 204, 768, 82);
    ctx.fillStyle = '#e0ecec'; ctx.textAlign = 'center'; ctx.font = '700 43px sans-serif';
    ctx.fillText('오른쪽 바깥길 항상 열림 →', 384, 259, 711);
    screen.needsUpdate = true;
  }

  function collide(car) {
    if (Math.abs(car.pos.x - floor.x) > 50 || Math.abs(car.pos.z - floor.z) > 21 || car.pos.y > floor.y + 4) {
      encounters.delete(car);
      return;
    }
    delta.copy(car.pos).sub(floor);
    const along = delta.dot(s.tan), lateral = delta.dot(s.right);
    if (along < -43 || along > 5 || !car.grounded) {
      encounters.delete(car);
      return;
    }
    const half = spec.panelWidth / 2 + (car.hitbox?.half ?? 1) + .3;
    const state = harborGateState(spec, clock);
    const fwd = car.vel.dot(s.tan);
    const tail = Math.max(2.15, car.hitbox?.back ?? 2.1) + 1.35;
    const nose = Math.max(2.15, car.hitbox?.front ?? 2.3) + 1.35;
    if (fwd < -.1) {
      if (!state.open && Math.abs(lateral) < half && along > -nose && along < tail) {
        car.pos.addScaledVector(s.tan, tail - along);
        velocity.copy(car.vel).addScaledVector(s.tan, -fwd);
        car.setVelocityOnSurface(velocity);
        car.vel.copy(velocity);
      }
      encounters.delete(car);
      return;
    }
    const arrival = clock + Math.max(0, -along - nose) / Math.max(6, fwd);
    const leave = (nose + tail) / Math.max(6, fwd) + .20;
    const atNose = harborGateState(spec, arrival);
    const committed = encounters.get(car);
    const canPass = atNose.open && atNose.remaining > leave && (along < -nose || state.open);
    if (!committed && (Math.abs(lateral) >= half || canPass || along >= tail)) return;
    encounters.set(car, true);
    if (lateral >= half + .65) return;
    // An angled buffer guides a late car into the wide paved space beside the load.
    // The same clock and car footprint apply to the player and to every bot.
    const speed = car.vel.length(), dt = 1 / 120;
    const brake = Math.min(Math.max(speed - 16, 0), 61 * dt);
    velocity.copy(car.vel).multiplyScalar(1 - brake / Math.max(.01, speed));
    const drift = Math.min(half + .8 - lateral, Math.max(6.7, fwd * .42) * dt);
    car.pos.addScaledVector(s.right, drift);
    if (along > -nose && lateral + drift < half) {
      car.pos.addScaledVector(s.tan, -nose - along);
      velocity.addScaledVector(s.tan, -Math.max(0, velocity.dot(s.tan)));
    }
    car.setVelocityOnSurface(velocity);
    car.vel.copy(velocity);
  }

  draw();
  return { collide, draw, setRaceClock(seconds) { clock = seconds; },
    reset() { clock = 0; encounters = new WeakMap(); draw(); }, get height() { return load.position.y; } };
}
