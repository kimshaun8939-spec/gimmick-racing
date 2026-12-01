import * as THREE from 'three';
import { beam, board, box, colors as c, cylinder, frame, roadside, rndSeed, texture } from './roadworksKit.js';
import { coneParts, truck } from './roadworksEquipment.js';
import { batchHarborScenery } from './harborBatch.js';

const { clamp, lerp, smoothstep } = THREE.MathUtils;
const up = new THREE.Vector3(0, 1, 0);
const transition = 1.6;

export function laneState(spec, seconds) {
  const clock = Math.max(0, seconds);
  const cycle = Math.floor(clock / spec.spacing);
  const age = clock - cycle * spec.spacing;
  const remaining = spec.spacing - age;
  const openSide = cycle % 2 ? -1 : 1;
  return { openSide, nextSide: -openSide, age, cycle, remaining,
    warning: remaining <= spec.warning, moving: cycle > 0 && age < transition };
}

function ledPanel() {
  return texture(960, 368, () => {});
}

function drawPanel(map, state, distance) {
  const { width: w, height: h } = map.image, ctx = map.image.getContext('2d');
  const amber = '#ffc578', cool = '#a6f3ce', white = '#f7e4bf';
  ctx.fillStyle = '#181f20'; ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#ec9d30'; ctx.lineWidth = 18; ctx.strokeRect(9, 9, w - 18, h - 18);
  ctx.fillStyle = '#3f433e'; ctx.fillRect(24, 95, w - 48, 4);
  const text = (s, x, y, size, color = white) => {
    ctx.fillStyle = color; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = `800 ${size}px sans-serif`; ctx.fillText(s, x, y, w - 48);
  };
  text(`차선 전환   ${distance} m`, w * .5, 58, 67, amber);
  const middle = w / 2;
  const arrow = (x, y, side, col, length) => {
    ctx.lineWidth = length * .15; ctx.strokeStyle = col; ctx.lineJoin = 'miter';
    ctx.beginPath(); ctx.moveTo(x - side * length * .48, y);
    ctx.lineTo(x + side * length * .42, y); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x - side * length * .04, y - length * .36);
    ctx.lineTo(x + side * length * .45, y); ctx.lineTo(x - side * length * .04, y + length * .36); ctx.stroke();
  };
  if (state.moving) {
    text('↑ 중앙 통과 ↑', middle, 192, 111, white);
    text(`콘 이동 중   ·   다음 ${state.openSide < 0 ? '← 왼쪽' : '오른쪽 →'}`, middle, 301, 65, amber);
  } else {
    const opened = middle + state.openSide * 313, closed = middle - state.openSide * 313;
    arrow(opened, 194, state.openSide, cool, 182);
    text('↑ 중앙', middle, 194, 100, white);
    text('×', closed, 191, 154, amber);
    text(state.warning ? `${Math.ceil(state.remaining)}초 뒤   ${state.nextSide < 0 ? '← 왼쪽' : '오른쪽 →'} 차선 열림` :
      `${state.openSide < 0 ? '왼쪽' : '오른쪽'} 차선 열림`, middle, 300, 68, state.warning ? amber : cool);
  }
  map.needsUpdate = true;
}

function buildDisplays(root, track, spec) {
  const displays = [spec.notice, -57].map((offset, i) => {
    const g = roadside(track, root, spec.t + offset / track.length);
    const w = i ? 13.25 : 17.25, h = i ? 4 : 4.55;
    box(g, c.charcoal, 0, 5.56, 0, 25.3, .49, .62);
    for (const side of [-1, 1]) {
      box(g, c.galvanized, side * 12.16, 2.98, 0, .43, 5.9, .45);
      box(g, c.concrete, side * 12.16, .41, 0, .92, .82, .81);
    }
    box(g, c.charcoal, 0, 5.85 + h / 2, 0, w + .2, h + .22, .32);
    const map = ledPanel();
    board(g, map, 0, 5.85 + h / 2, .174, w, h);
    return { map, distance: Math.round(spec.start - offset) };
  });
  // Trailer-style repeat sign, facing the approach rather than the shoulder.
  const g = roadside(track, root, spec.t - 110 / track.length, 14.6);
  g.rotation.y -= .16;
  const map = ledPanel();
  box(g, c.concrete, 0, .28, 0, 5.1, .55, 1.38);
  for (const x of [-1.87, 1.87]) box(g, c.galvanized, x, 1.64, 0, .24, 3.27, .27);
  box(g, c.hazard, 0, 3.56, 0, 7.68, 3.12, .36);
  board(g, map, 0, 3.56, .19, 7.43, 2.85);
  return [...displays, { map, distance: Math.round(spec.start + 110) }];
}

function directionPaint(root, track, spec) {
  const shapes = [-1, 0, 1].map(side => {
    const shape = new THREE.Shape();
    shape.moveTo(-.27, -2.6);
    shape.lineTo(.27, -2.6);
    shape.lineTo(.27, .72);
    shape.lineTo(.94, .72);
    shape.lineTo(0, 2.6);
    shape.lineTo(-.94, .72);
    shape.lineTo(-.27, .72);
    shape.closePath();
    const positions = [], indices = [];
    const arrow = new THREE.ShapeGeometry(shape);
    const vertices = arrow.getAttribute('position');
    for (const offset of [-48, -29]) {
      const first = positions.length / 3;
      for (let i = 0; i < vertices.count; i++) {
        const along = vertices.getY(i);
        const sample = track.sampleAt(spec.t + offset / track.length);
        const point = track.surf(sample, side * (2.78 + along * .26) + vertices.getX(i), .04)
          .addScaledVector(sample.tan3, along);
        positions.push(point.x, point.y, point.z);
      }
      for (let i = 0; i < arrow.index.count; i++) indices.push(first + arrow.index.getX(i));
    }
    arrow.dispose();
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setIndex(indices);
    const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ color: '#f0b92e', side: THREE.DoubleSide }));
    root.add(mesh);
    return { side, mesh };
  });
  return state => {
    for (const { side, mesh } of shapes) mesh.visible = side === 0 || (!state.moving && side === state.openSide);
  };
}

function cones(root, track, spec) {
  const list = [];
  for (let i = 0; i <= 8; i++) {
    const m = lerp(spec.start, spec.end, i / 8);
    const row = i < 3 ? [0] : i % 3 === 0 ? [0, 2.55, 4.6] : [0, 4.6];
    for (const offset of row) {
      const s = track.sampleAt(spec.t + m / track.length);
      const lead = 1 - smoothstep(m, spec.start, spec.start + 17);
      list.push({ s, lat: spec.halfCenter + .24 + offset + lead * 4.75, delay: i * .05 });
    }
  }
  const meshes = coneParts.map(([geo, material]) => {
    const mesh = new THREE.InstancedMesh(geo, material, list.length);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.boundingSphere = new THREE.Sphere(track.sampleAt(spec.t).pos.clone(), 51);
    root.add(mesh);
    return mesh;
  });
  const pose = new THREE.Object3D();
  return state => {
    for (const [i, { s, lat, delay }] of list.entries()) {
      const f = clamp((state.age - delay) / (transition - .34), 0, 1);
      const old = state.moving && f < .5;
      const side = old ? state.openSide : -state.openSide;
      const reveal = state.moving ? smoothstep(Math.abs(f - .5) * 2, .17, 1) : 1;
      pose.position.copy(track.surf(s, side * lerp(13.75, lat, reveal), .024));
      pose.scale.setScalar(lerp(.001, 1, reveal));
      pose.updateMatrix();
      meshes.forEach(mesh => mesh.setMatrixAt(i, pose.matrix));
    }
    meshes.forEach(mesh => { mesh.instanceMatrix.needsUpdate = true; });
  };
}

function coneTruck(root, heading, side) {
  const base = new THREE.Group();
  truck(base, 'service', c.orange, .91);
  box(base, c.charcoal, 0, 1.68, -1.50, 1.84, .36, 1.05);
  batchHarborScenery(base);
  const mast = frame(base, -side * .78, 1.55, -1.22);
  cylinder(mast, c.charcoal, 0, .43, 0, .18, .94);
  const arm = frame(mast, 0, .67, 0);
  beam(arm, c.yellow, [0, 0, 0], [side * .71, 1.34, -.25], .21);
  beam(arm, c.yellow, [side * .71, 1.34, -.25], [side * 1.56, .80, -.27], .17);
  beam(arm, c.galvanized, [0, .04, .1], [side * 1.15, 1.06, -.25], .086);
  cylinder(arm, c.rubber, side * 1.53, .712, -.27, .095, .20);
  cylinder(arm, c.orange, side * 1.53, .43, -.27, .20, .47, 'y', .065);
  const lamps = [-.42, .42].map(x => cylinder(base, new THREE.MeshBasicMaterial({ color: '#ffc463', toneMapped: false }),
    x, 2.99, 2.01, .16, .12));
  base.rotation.y = heading;
  root.add(base);
  return { base, arm, lamps, side };
}

function traffic(root, scale) {
  const rng = rndSeed(9188), count = 65;
  const values = Array.from({ length: count }, (_, i) => ({
    truck: i % 8 === 0, rotation: i % 4 < 2 ? 0 : Math.PI,
    x: 552 * scale + [-9.1, -2.8, 2.7, 9.1][i % 4], z: (i >> 2) * 65 + rng() * 36,
    speed: (i % 4 < 2 ? 1 : -1) * (16 + rng() * 11), color: i % 8,
  }));
  const cube = new THREE.BoxGeometry(1, 1, 1);
  const tires = new THREE.CylinderGeometry(1, 1, 1, 7);
  tires.rotateZ(Math.PI / 2);
  const colors = ['#ddd8c5', '#8f4340', '#486e7c', '#c3c3b6', '#464847', '#c4a657', '#878882', '#dededa'];
  const descriptor = [
    { geometry: cube, color: '#fff', dims: [1.92, .55, 4.20], big: [2.34, .95, 7.65], y: .61, bigY: .88, paint: true },
    { geometry: cube, color: '#3c595f', dims: [1.71, .50, 2.24], big: [2.19, 1.13, 2.28], y: 1.05, bigY: 1.74, bigZ: 2.60 },
    { geometry: cube, color: '#fff', dims: [1.70, .13, 1.73], big: [2.30, .21, 2.34], y: 1.32, bigY: 2.32, bigZ: 2.6, paint: true },
    { geometry: cube, color: '#e3ded3', dims: [1.73, .04, .57], big: [2.31, 2.33, 4.79], y: .86, bigY: 2.08, bigZ: -1.16 },
    ...[-1, 1].flatMap(x => [-1, 1].map(z => ({ geometry: tires, color: '#262929',
      dims: [.18, .35, .35], big: [.28, .49, .49], y: .34, bigY: .49, x: x * .89, bigX: x * 1.06, z: z * 1.29, bigZ: z * 2.57 }))),
  ];
  const pose = new THREE.Object3D(), color = new THREE.Color();
  const items = descriptor.map(d => {
    const mesh = new THREE.InstancedMesh(d.geometry, new THREE.MeshStandardMaterial({ color: d.color, roughness: .76 }), count);
    mesh.frustumCulled = false;
    mesh.userData.noBatch = true;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    if (d.paint) values.forEach(({ color: i }, j) => mesh.setColorAt(j, color.set(colors[i])));
    root.add(mesh);
    return { d, mesh };
  });
  return clock => {
    for (const { d, mesh } of items) {
      values.forEach((v, i) => {
        const sign = v.rotation ? -1 : 1;
        const z = ((v.z + clock * v.speed) % 1040 + 1040) % 1040 - 529;
        pose.position.set(v.x + sign * (v.truck ? d.bigX ?? 0 : d.x ?? 0),
          4.76 + (v.truck ? d.bigY : d.y), z + sign * (v.truck ? d.bigZ ?? 0 : d.z ?? 0));
        pose.rotation.y = v.rotation;
        pose.scale.set(...(v.truck ? d.big : d.dims));
        pose.updateMatrix();
        mesh.setMatrixAt(i, pose.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
    }
  };
}

export function buildProps(track, scene) {
  const root = new THREE.Group();
  root.name = 'Roadworks live lane control';
  scene.add(root);
  const spec = track.data.lanes, anchor = track.sampleAt(spec.t);
  const frames = new THREE.Group();
  root.add(frames);
  const displays = buildDisplays(frames, track, spec);
  batchHarborScenery(frames);
  const showArrows = directionPaint(root, track, spec);
  const placeCones = cones(root, track, spec);
  const heading = Math.atan2(anchor.tan.x, anchor.tan.z);
  const workers = [-1, 1].map(side => coneTruck(root, heading, side));
  const updateTraffic = traffic(root, track.data.horizontalScale);
  const move = new THREE.Vector3(), velocity = new THREE.Vector3();
  let clock = 0, painted = '', animationKey = null;

  function draw() {
    if (animationKey === clock) return;
    animationKey = clock;
    const state = laneState(spec, clock);
    const key = `${state.openSide}/${state.moving}/${state.warning ? Math.ceil(state.remaining) : 0}`;
    if (painted !== key) {
      for (const { map, distance } of displays) drawPanel(map, state, distance);
      showArrows(state);
      painted = key;
    }
    placeCones(state);
    for (const { base, arm, lamps, side } of workers) {
      const run = state.moving ? smoothstep(state.age, 0, transition) : 1;
      const active = side === -state.openSide;
      const slide = (active ? run : 1 - run) * 19 - 7;
      const s = track.sampleAt(spec.t + slide / track.length);
      base.position.copy(track.surf(s, side * 15.48, -.53));
      base.position.y = track.heightAt(base.position.x, base.position.z);
      const swing = state.moving ? Math.sin(Math.PI * run) : 0;
      arm.rotation.z = side * (.18 + .66 * swing);
      arm.rotation.y = side * (.45 - 1.45 * swing);
      for (const [i, bulb] of lamps.entries()) {
        bulb.material.color.set(state.moving || (state.warning && active) ?
          ((Math.floor(clock * 8) + i) % 2 ? '#ffd97d' : '#c76423') : '#b76c34');
      }
    }
    updateTraffic(clock);
  }

  function collide(car) {
    const p = car.pos;
    if (!car.grounded || Math.abs(p.x - anchor.pos.x) > 51 ||
        Math.abs(p.z - anchor.pos.z) > 27 || Math.abs(p.y - anchor.pos.y) > 3) return;
    const state = laneState(spec, clock);
    const closed = -state.openSide;
    move.copy(p).sub(anchor.pos);
    const distance = move.dot(anchor.tan), lateral = move.dot(anchor.right);
    const nose = car.hitbox?.front ?? 2.2;
    if (distance < spec.start - nose || distance > spec.end + 1.6) return;
    const progress = distance + nose;
    const taper = 4.75 * (1 - smoothstep(progress, spec.start, spec.start + 17));
    const penetration = lateral * closed + (car.hitbox?.half ?? 1) + .07 - spec.halfCenter - taper;
    if (penetration <= 0) return;
    // During the cone transfer the same clearance window applies to every car.
    if (state.moving) return;
    const influence = clamp(penetration / 1.07, 0, 1);
    const speed = car.vel.length(), dt = 1 / 120;
    const scrub = Math.min(Math.max(0, speed - 11), 28 * dt * influence);
    const correction = Math.min(penetration, 7.1 * dt * influence);
    const outward = car.vel.dot(anchor.right) * closed;
    velocity.copy(car.vel).multiplyScalar(1 - scrub / Math.max(.01, speed));
    if (outward > 0) velocity.addScaledVector(anchor.right, -closed * outward * .11 * influence);
    car.pos.addScaledVector(anchor.right, -closed * correction);
    car.setVelocityOnSurface(velocity);
    car.vel.copy(velocity);
  }

  function setClock(seconds) { clock = seconds; }
  track.roadworksLanes = { collide, spec, anchor, state: () => laneState(spec, clock) };
  draw();
  return {
    reset() { clock = 0; draw(); },
    setRaceClock: setClock,
    setReplayClock: setClock,
    animate: draw,
    update() {},
  };
}
