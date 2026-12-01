import * as THREE from 'three';
import { batchHarborScenery } from './harborBatch.js';
import { buildVisualForest } from './gfxTrees.js';
import { beam, board, box, colors as c, cylinder, frame, matte, rndSeed, roadside, texture, TURN } from './roadworksKit.js';
import { crane, excavator, office, roller, stockpile, truck } from './roadworksEquipment.js';
import { buildConstruction } from './roadworksYards.js';
import { buildRoadworksHorizon, buildRoadworksSky } from './roadworksHorizon.js';
import { buildRoadworksTraffic } from './roadworksTraffic.js';

const world = new THREE.Vector3();
const grey = matte('#5c615f');
const sleeve = matte('#706452');
const guardOrange = matte('#dd773e');

function sky(scene, root) {
  scene.background = new THREE.Color('#b6cbd5');
  scene.fog = new THREE.Fog('#c4cdd0', 230, 1260);
  scene.traverse(o => {
    if (o.isHemisphereLight) {
      o.color.set('#e0edfb');
      o.groundColor.set('#a29179');
      o.intensity = 1.44;
    }
    if (o.isDirectionalLight) {
      o.color.set('#fff0d7');
      o.intensity = 2.38;
    }
  });
  buildRoadworksSky(root);
}

function panel(title, detail, background, ink) {
  return texture(768, 288, (ctx, w, h) => {
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = ink;
    ctx.lineWidth = 6;
    ctx.strokeRect(10, 10, w - 20, h - 20);
    ctx.fillStyle = ink;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `900 ${detail ? 113 : 162}px sans-serif`;
    ctx.fillText(title, w / 2, detail ? 108 : 152, w - 69);
    if (detail) {
      ctx.font = '700 59px sans-serif';
      ctx.fillText(detail, w / 2, 224, w - 69);
    }
  });
}
function sign(root, art, width, y, aspect = 2.66) {
  box(root, c.galvanized, 0, y * .47, -.13, .17, y * 1.04, .19);
  box(root, c.charcoal, 0, y, 0, width + .13, width / aspect + .13, .16);
  board(root, art, 0, y, .095, width, width / aspect);
}
function courseSigns(root, track) {
  const amber = '#ffad41', black = '#252b28';
  const distances = new Map(), chevrons = new Map();
  for (const { t, m, side } of track.data.braking) {
    if (!distances.has(m)) distances.set(m, panel(String(m), '제동 거리', '#2e3433', '#f6ebcd'));
    sign(roadside(track, root, t, side * 12.55), distances.get(m), 3.65, 2.68, 1.65);
  }
  for (const corner of track.data.corners) {
    const { t0, t1, turn, id } = corner;
    const headline = ({
      T1: '고가도로 끝', T2: '임시 차선', T3: '공사 우회', T4: '램프 진입', T6: '급회전', T9: '하부도로',
      T10: '급회전', T11: '하부 헤어핀', T12: '출발선',
    })[id];
    if (!chevrons.has(turn)) chevrons.set(turn, texture(384, 144, (ctx, w, h) => {
      ctx.fillStyle = black;
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = amber;
      ctx.lineWidth = 6;
      ctx.strokeRect(6, 6, w - 12, h - 12);
      ctx.lineWidth = 19;
      for (const x of [100, 192, 284]) {
        ctx.beginPath();
        ctx.moveTo(x - turn * 19, 33);
        ctx.lineTo(x + turn * 19, 72);
        ctx.lineTo(x - turn * 19, 111);
        ctx.stroke();
      }
    }));
    for (let i = 0; i < 3; i++) {
      const t = t0 + (t1 - t0) * (.07 + i * .29);
      const facing = roadside(track, root, t, -turn * 12.25);
      facing.rotation.y -= turn * .26;
      sign(facing, chevrons.get(turn), 5.3, 2.15);
    }
    if (headline) {
      const t = t0 - (id === 'T3' ? 46 : id === 'T2' ? 47 : 66) / track.length;
      sign(roadside(track, root, t, -turn * 12.62),
        panel(headline, turn > 0 ? '우회전 →' : '← 좌회전', amber, black), 7.2, 3.52);
    }
  }
  const gate = roadside(track, root, 4 / track.length);
  box(gate, c.charcoal, 0, 6.43, 0, 25.7, .64, 1.0);
  for (const x of [-12.35, 12.35]) {
    box(gate, c.concrete, x, .38, 0, 2.2, .8, 2.0);
    box(gate, c.galvanized, x, 3.6, 0, .65, 6.0, .80);
    beam(gate, c.galvanized, [x, 4.7, 0], [x * .8, 6.35, 0], .26);
  }
  board(gate, panel('고속도로 공사장', '준공 전 주행 구간', '#20575a', '#f4ead0'), 0, 7.62, .58, 15.1, 3.65);
  const lamps = [];
  const lampOff = new THREE.MeshBasicMaterial({ color: '#3d2325' });
  const lampOn = new THREE.MeshBasicMaterial({ color: '#ff2529', toneMapped: false });
  for (let k = 0; k < 5; k++) {
    const x = (k - 2) * 1.15;
    box(gate, c.charcoal, x, 5.79, .35, .87, .89, .49);
    const lamp = cylinder(gate, lampOff, x, 5.79, .63, .28, .09, 'z');
    lamp.userData.noBatch = true;
    lamps.push(lamp);
  }
  return race => lamps.forEach((lamp, i) => {
    lamp.material = race?.phase === 'countdown' && i < race.lights ? lampOn : lampOff;
  });
}

function bridgePiers(root, track) {
  for (let x = -119, n = 0; x < 452; x += 38 + (n++ % 3) * 6) {
    const t = (x + 244) * track.data.horizontalScale / track.length;
    const s = track.sampleAt(t);
    const y = s.pos.y - track.heightAt(s.pos.x, s.pos.z);
    if (Math.abs(s.pos.x - 100 * track.data.horizontalScale) < 19 || y < 3.2) continue;
    const g = frame(root, s.pos.x, track.heightAt(s.pos.x, s.pos.z), s.pos.z, Math.PI / 2);
    box(g, c.concrete, 0, .36, 0, 13.55, .78, 5.75);
    for (const side of [-1, 1]) {
      box(g, n % 3 === 0 ? c.cured : c.concrete, side * 3.77, (y - 2.1) / 2, 0, 2.17, y - 1.86, 2.34);
      box(g, sleeve, side * 3.77, .72, 0, 2.27, .22, 2.47);
    }
    box(g, c.concrete, 0, y - 1.73, 0, 16, 1.17, 2.48);
    box(g, c.charcoal, 0, y - 1.18, 0, 14.2, .27, 1.82);
  }
  // Future connecting spur ends at a clear deck joint above the service yard.
  const stub = frame(root, 212 * track.data.horizontalScale, 0, 44 * track.data.horizontalScale, -.29);
  for (const [z, h] of [[-25, 12.3], [8, 12.5], [41, 12.7]]) {
    box(stub, c.concrete, 0, .34, z, 12.7, .61, 6.1);
    for (const side of [-1, 1]) box(stub, c.cured, side * 3.28, h * .5, z, 1.94, h, 2.24);
    box(stub, c.concrete, 0, h, z, 14.8, 1.52, 2.45);
  }
  for (const z of [-38, -5, 28]) {
    box(stub, c.concrete, 0, 13.7, z, 14.6, 1.5, 32.7);
    box(stub, grey, 0, 14.51, z, 13.47, .16, 32.62);
    for (const x of [-7.12, 7.12]) box(stub, c.concrete, x, 14.99, z, .36, .88, 32.69);
  }
  for (let i = 0; i < 15; i++) {
    beam(stub, c.rust, [-6.4 + i * .91, 13.64, 44.2], [-6.4 + i * .91, 14.37, 46.2], .044);
  }
  // The gap at the end leaves the unfinished ramp on the worksite side of T2.
  const turnIn = track.data.corners[1].t0;
  const extension = roadside(track, root, turnIn - 28 / track.length, -36);
  extension.position.y = track.heightAt(extension.position.x, extension.position.z);
  const ramp = frame(extension, 0, 0, 0, .32);
  for (const z of [-11, 10]) {
    box(ramp, c.concrete, 0, .23, z, 9.7, .57, 4.25);
    for (const x of [-2.78, 2.78]) box(ramp, c.cured, x, 4.8, z, 1.72, 9.24, 1.95);
    box(ramp, c.concrete, 0, 9.30, z, 9.58, 1.08, 2.13);
  }
  box(ramp, c.concrete, 0, 10.46, -4.1, 9.9, 1.32, 33.6);
  for (const x of [-4.73, 4.73]) box(ramp, grey, x, 11.31, -4.1, .23, .49, 33.6);
  for (let k = 0; k < 10; k++) {
    const x = (k - 4.5) * .92;
    beam(ramp, c.rust, [x, 10.52, -20.9], [x, 10.84, -22.7], .046);
  }
  const under = track.data.overpass.under;
  const underpassSign = panel('하부 연결로', '교량 밑 통과', '#365b60', '#f5e9d7');
  const before = roadside(track, root, under - 31 / track.length, 12.42);
  sign(before, underpassSign, 5.8, 2.72);
  const joint = roadside(track, root, under - 13.7 / track.length);
  box(joint, c.concrete, 0, 10.94, -.25, 28.2, 1.15, 2.72);
  const workLight = new THREE.MeshBasicMaterial({ color: '#ffebc4', toneMapped: false });
  for (const side of [-1, 1]) for (const offset of [-22, -12, 0, 12, 22]) {
    const holder = roadside(track, root, under + offset / track.length, side * 13.3);
    box(holder, c.charcoal, 0, 1.05, 0, .6, .53, .19);
    box(holder, workLight, 0, 1.08, .106, .45, .19, .045);
    if (Math.abs(offset) === 22) {
      const post = side * -1.4;
      box(holder, c.charcoal, post, .64, -.12, .17, 1.06, .22);
      for (const y of [.43,.67,.91]) box(holder, c.yellow, post, y, .014, .16, .12, .05);
    }
  }
}

function place(root, track, x, z, yaw = 0) {
  x *= track.data.horizontalScale;
  z *= track.data.horizontalScale;
  return frame(root, x, track.heightAt(x, z) - .08, z, yaw);
}

function worksites(root, track) {
  const rng = rndSeed(7482);
  const areas = [
    { x: 385, z: 79, yaw: -2.38, label: '동쪽 교량 작업반', reach: 52, height: 41 },
    { x: -24, z: 79, yaw: -.85, label: '교각 자재 창고', reach: 63, height: 45 },
    { x: -216, z: -172, yaw: 2.21, label: '서쪽 포장 작업반', reach: 44, height: 32 },
    { x: -305, z: 233, yaw: .08, label: '현장 사무실', reach: 36, height: 29 },
  ];
  const rampTurn = track.data.corners[3].t0;
  const tower = roadside(track, root, rampTurn + 5 / track.length, 31);
  tower.position.y = track.heightAt(tower.position.x, tower.position.z);
  crane(frame(tower, 0, 0, 0, .68), 31, 38);
  for (const [i, area] of areas.entries()) {
    const { x, z, yaw, label, reach, height } = area;
    const pad = place(root, track, x, z, yaw);
    box(pad, sleeve, 0, -.25, 0, 63, .34, 46);
    box(pad, grey, 0, -.05, -12, 56, .11, 8.9);
    crane(frame(pad, i % 2 ? -10.6 : 10.6, .03, -9.8, i % 2 ? -.62 : .62), height, reach);
    office(frame(pad, -16, .02, 12, .07), label);
    excavator(frame(pad, 2.0, .18, 14.2, -.64 + i * .52), i % 2 === 0);
    truck(frame(pad, 17.8, .16, 8.4, -.81 + i * .18), i % 2 ? 'raised' : 'dump', i % 2 ? c.yellow : c.orange);
    roller(frame(pad, 4.8, .10, -19.3, -.14 + i * .51));
    for (let p = 0; p < 4; p++) {
      stockpile(frame(pad, 23 + rng() * 12, .33 + rng() * .62, -19 + p * 9, p * 1.2),
        4.1 + rng() * 4.7, 2.2 + rng() * 2.7, i * 4 + p);
    }
    for (let k = 0; k < 7; k++) {
      const x2 = -26 + k * 4.2, z2 = -17.6 + (k % 3) * 2.5;
      box(pad, c.concrete, x2, .54, z2, 3.76, 1.18, 1.72);
      if (k % 2 === 0) box(pad, c.cured, x2, 1.65, z2, 3.7, 1.04, 1.62);
    }
    for (const side of [-1, 1]) {
      const z2 = side * 20.6;
      for (let j = 0; j < 11; j++) {
        box(pad, c.galvanized, -31 + j * 4.6, .91, z2, .12, 2.16, .13);
        if (j === 10) continue;
        for (const h of [.59, 1.45]) beam(pad, c.galvanized,
          [-31 + j * 4.6, h, z2], [-26.4 + j * 4.6, h, z2], .054);
        if ((i + j) % 3 === 0) box(pad, j % 2 ? c.green : grey,
          -28.7 + j * 4.6, 1.04, z2, 4.4, 1.51, .10);
      }
    }
  }
  for (const [x, z, yaw, type] of [
    [101, -203, -.94, 'roller'], [195, -208, -.60, 'excavator'], [392, -119, 1.2, 'truck'],
    [141, 217, -2.5, 'truck'], [-387, 265, 1.0, 'excavator'], [-338, -227, .51, 'truck'],
    [184, -287, 1.46, 'truck'], [316, -251, .55, 'roller'],
  ]) {
    const g = place(root, track, x, z, yaw);
    if (type === 'roller') roller(g);
    else if (type === 'truck') truck(g, 'dump', c.yellow);
    else excavator(g, true);
  }
  for (let i = 0; i < 80; i++) {
    const s = track.sampleAt((i + rng()) / 80);
    const side = i % 2 ? -1 : 1;
    const g = roadside(track, root, s.t, side * (12.1 + rng() * .42), true, .53);
    box(g, c.charcoal, 0, .14, 0, .36, .48, .13);
    box(g, i % 3 ? c.white : guardOrange, 0, .18, .081, .32, .34, .06);
    if (i % 7 === 0) box(g, guardOrange, 0, .82, 0, .17, .93, .14);
  }
  // Close activity pockets put recognisable equipment in the driver's view
  // during braking, while the larger staging yards remain in the background.
  const yards = [
    ['T1', -1, -33, 'formwork'], ['T2', 1, 24, 'dump'],
    ['T3', -1, 12, 'excavator'], ['T4', 1, 8, 'roller'],
    ['T5', -1, 29, 'formwork'], ['T6', 1, 27, 'excavator'],
    ['T7', -1, 4, 'dump'], ['T8', 1, 42, 'formwork'],
    ['T10', -1, 15, 'dump'], ['T11', 1, 18, 'excavator'],
  ];
  for (const [id, side, offset, kind] of yards) {
    const corner = track.data.corners.find(c => c.id === id);
    const s = track.sampleAt(corner.t0 + offset / track.length);
    const g = roadside(track, root, s.t, side * (18 + rng() * 4));
    if (track.nearestXZ(g.position).dist < 16) { g.removeFromParent(); continue; }
    g.position.y = track.heightAt(g.position.x, g.position.z) + .01;
    const onEarth = Math.abs(s.pos.y - g.position.y) < 4;
    if (!onEarth) { g.removeFromParent(); continue; }
    const bend = side * (.7 + rng() * .6);
    box(g, sleeve, side * 4.3, -.11, -.15, 14.1, .26, 23);
    box(g, grey, side * 1.1, -.005, -1.5, 4.24, .14, 21.2);
    for (let k = 0; k < 9; k++) {
      const z = (k - 4) * 2.1;
      box(g, c.galvanized, -side * 3.28, .69, z, .092, 1.53, .092);
      if (k === 8) continue;
      box(g, k % 2 ? c.green : c.concrete, -side * 3.28, .64, z + 1.05, .08, .64, 2.06);
    }
    for (const z of [-8.5, -.45, 7.5]) {
      box(g, c.concrete, side * 7.35, .52, z, 2.25, .95, 3.72);
      box(g, c.cured, side * 7.35, .99, z, 1.93, .26, 3.64);
    }
    const machine = frame(g, side * 2.4, .07, .7, bend);
    if (kind === 'excavator') excavator(machine, true);
    if (kind === 'roller') roller(machine);
    if (kind === 'dump') truck(machine, 'raised', c.orange, .95);
    if (kind === 'formwork') {
      for (let k = 0; k < 5; k++) {
        const x = (k - 2) * .63;
        box(machine, c.rust, x, 1.17, 0, .23, 2.23, 4.2);
        beam(machine, c.galvanized, [x, .27, 2.12], [x, 2.27, 1.74], .12);
      }
      stockpile(frame(g, side * 7.7, .08, 5.2), 3.7, 2.3, offset);
    }
  }
  // Stored beams and drainage pipes give the wide loop a close foreground
  // against the low industrial skyline seen from the chase camera.
  for (const [id, side, meters] of [['T7', 1, 35], ['T8', -1, -37], ['T9', 1, -56]]) {
    const corner = track.data.corners.find(c => c.id === id);
    const g = roadside(track, root, corner.t0 + meters / track.length, side * 27.0);
    if (track.nearestXZ(g.position).dist < 20) { g.removeFromParent(); continue; }
    g.position.y = track.heightAt(g.position.x, g.position.z);
    box(g, grey, side * 4.9, -.18, 0, 18.8, .33, 30.3);
    for (let j = 0; j < 8; j++) {
      const x = side * (j % 4) * 1.29, y = .74 + (j > 3 ? 1.14 : 0);
      cylinder(g, c.cured, x, y, 1.94, .61, 3.28, 'z', .61, 12);
      cylinder(g, c.charcoal, x, y, 3.61, .44, .032, 'z', .44, 12);
    }
    for (let j = 0; j < 4; j++) {
      const x = side * (5.2 + j * 1.58);
      box(g, c.brown, x, .22, -5.9, .85, .44, 5.13);
      box(g, c.concrete, x, .66, -5.9, .84, .46, 8.51);
      box(g, c.cured, x, 1.09, -5.9, 1.12, .31, 8.51);
    }
  }
}

function vegetation(root, track) {
  const rng = rndSeed(621746);
  const trees = [], pebbles = [], tufts = [];
  for (const [cx, cz, rx, rz, n] of [
    [-40, 289, 177, 92, 100], [268, 245, 156, 117, 104],
    [-239, 46, 156, 91, 120], [-450, -6, 125, 209, 100],
    [-145, -327, 276, 111, 121], [304, -364, 246, 126, 100],
    [536, 71, 117, 233, 130], [-58, 433, 425, 76, 130],
  ]) for (let i = 0; i < n; i++) {
    const a = rng() * TURN, r = Math.sqrt(rng());
    const scale = track.data.horizontalScale;
    const x = (cx + Math.cos(a) * rx * r) * scale, z = (cz + Math.sin(a) * rz * r) * scale;
    const d = track.nearestXZ(world.set(x, 0, z)).dist;
    if (d < 17.8 || [[385, 79], [-24, 79], [-216, -172], [-305, 233]].some(([a, b]) =>
      Math.hypot(x - a * scale, z - b * scale) < 39)) continue;
    const y = track.heightAt(x, z) - .14;
    const h = 4.7 + 12 * rng() ** 1.45;
    if (d > 25 && rng() > .26) trees.push({ x, z, y, yaw: rng() * TURN, s: 1, width: h * (.64 + rng() * .3), height: h,
      variant: (rng() * 4) | 0, type: rng() > .77 ? 'pine' : 'leaf' });
    else tufts.push([x, y, z, .8 + rng() * 1.6]);
  }
  for (let i = 0; i < 1450; i++) {
    const s = track.sampleAt(rng());
    const lat = (rng() < .5 ? -1 : 1) * (16.3 + rng() ** 1.85 * 37);
    const p = track.surf(s, lat);
    if (track.nearestXZ(p).dist < 14.7) continue;
    const y = track.heightAt(p.x, p.z);
    const item = [p.x, y, p.z, .16 + rng() ** 2 * 1.13];
    if (i % 3) tufts.push(item);
    else pebbles.push(item);
  }
  buildVisualForest(root, trees, { near: 215, far: 940, snow: false });
  const grass = new THREE.ConeGeometry(1, 1, 6), rocks = new THREE.IcosahedronGeometry(1, 0);
  const paint = color => new THREE.MeshStandardMaterial({ color, roughness: .95 });
  const dummy = new THREE.Object3D(), color = new THREE.Color();
  for (const [list, geo, palette, rock] of [[tufts, grass, ['#727648', '#8a8150', '#5c6a42'], false],
    [pebbles, rocks, ['#a99a7b', '#9f998f', '#bdab8e'], true]]) {
    const bins = new Map();
    for (const p of list) {
      const id = Math.floor(p[0] / 180) + '/' + Math.floor(p[2] / 180);
      if (!bins.has(id)) bins.set(id, []);
      bins.get(id).push(p);
    }
    for (const values of bins.values()) {
      const im = new THREE.InstancedMesh(geo, paint('#ffffff'), values.length);
      values.forEach(([x, y, z, s], i) => {
        dummy.position.set(x, y + s * .20, z);
        dummy.rotation.set(rock ? rng() : -.12, rng() * TURN, rng() * .33);
        dummy.scale.set(s * (rock ? 1.33 : .58), s * (rock ? .37 : .69), s * .68);
        dummy.updateMatrix();
        im.setMatrixAt(i, dummy.matrix);
        im.setColorAt(i, color.set(palette[i % 3]));
      });
      im.computeBoundingSphere();
      im.receiveShadow = true;
      im.userData.noBatch = true;
      root.add(im);
    }
  }
}
export function buildScenery(track, scene) {
  const root = new THREE.Group();
  root.name = 'Roadworks surroundings';
  scene.add(root);
  sky(scene, root);
  const showLights = courseSigns(root, track);
  bridgePiers(root, track);
  worksites(root, track);
  const animateDust = buildConstruction(root, track);
  vegetation(root, track);
  buildCity(root, track);
  buildRoadworksHorizon(root, track);
  const animateTraffic = buildRoadworksTraffic(root, track);
  batchHarborScenery(root);
  return {
    colliders: [], collidersNear: () => [], addCollider() {},
    collideCar(car) { track.roadworksLanes?.collide(car); },
    animate(elapsed) {
      const race = globalThis.game?.race;
      showLights(race);
      animateDust(elapsed ?? 0);
      animateTraffic(elapsed ?? 0);
    },
  };
}

function buildCity(root, track) {
  const rand = rndSeed(9271);
  const skyline = ['#a7abad', '#a4afb0', '#879ba3', '#b5b5aa', '#8599a1'].map(matte);
  const roofs = ['#73828a', '#a4a7a0', '#7b8b91'].map(matte);
  const facade = texture(512, 256, (g, w, h) => {
    g.fillStyle = '#acb6b7'; g.fillRect(0, 0, w, h);
    for (let y = 0; y < 11; y++) for (let x = 0; x < 17; x++) {
      g.fillStyle = ['#5d747d', '#768d95', '#7f939b', '#9aadaa'][(x * 7 + y * 3) % 4];
      g.fillRect(4 + x * 30, 4 + y * 23, 20, 12);
    }
  });
  const windows = new THREE.MeshStandardMaterial({ map: facade, roughness: .88, color: '#d2dedb' });
  for (let i = 0; i < 91; i++) {
    const a = i < 55, row = i % 4;
    const x = a ? 593 + rand() * 225 : -540 + rand() * 1100;
    const z = a ? -490 + i * 20 + rand() * 26 : 480 + rand() * 205;
    const h = 12 + rand() ** 1.62 * (row ? 69 : 118);
    const w = 13 + rand() * 19, d = 15 + rand() * 21;
    const g = place(root, track, x, z, rand() * .15);
    box(g, i % 3 === 0 ? windows : skyline[i % 5], 0, h * .49, 0, w, h, d);
    if (row === 0) box(g, skyline[(i + 3) % 5], -w * .58, h * .31, 0, w * .48, h * .63, d * .78);
    if (i % 4 < 2) box(g, roofs[i % 3], w * .1, h + 2.1, d * .04, w * .58, 4.7, d * .61);
    if (i % 10 === 0) beam(g, c.galvanized, [0, h + 3.9, 0], [0, h + 12, 0], .23);
  }
  const warehouse = matte('#b0aaa0'), roof = matte('#52656a');
  for (const [x, z, w, d, name] of [
    [-205, 407, 55, 24, '고속도로 자재센터'], [39, 370, 51, 28, '공사 차량 정비'], [-460, 198, 44, 29, '서쪽 장비 차고'],
    [-306, -334, 58, 29, '아스팔트 적재장'],
  ]) {
    const g = place(root, track, x, z, -.05 + rand() * .22);
    box(g, grey, 0, -.24, d * .45, w + 12, .36, d * 1.84);
    box(g, warehouse, 0, 5.15, 0, w, 10.4, d);
    box(g, roof, 0, 10.51, 0, w + 1.6, .58, d + 1.16);
    for (let k = -2; k <= 2; k++) {
      const p = k * w / 6;
      box(g, c.charcoal, p, 2.82, d * .5 + .06, 4.81, 5.56, .11);
      box(g, c.galvanized, p, 2.96, d * .5 + .135, 4.49, 4.98, .085);
      box(g, c.glass, p, 8.37, d * .5 + .10, 5.91, 1.22, .11);
    }
    board(g, panel(name, '', '#36545a', '#f0e9da'), 0, 6.88, d * .5 + .18, w * .52, 2.66);
  }
}
