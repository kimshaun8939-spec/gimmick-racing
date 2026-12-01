import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { beam, box, colors as c, cylinder, frame, matte, roadside, rndSeed, texture } from './roadworksKit.js';
import { coneParts, excavator, office, truck } from './roadworksEquipment.js';

const gravel = matte('#746c5b');
const hardstand = matte('#575a55');
const plywood = matte('#9d663e');
const wall = matte('#a3a79d');
const wallDark = matte('#526968');
const tarp = matte('#376c78');

function groundSite(root, track, t, side, setback, depth) {
  const site = roadside(track, root, t, side * setback);
  // Level each pad to the highest corner of its footprint on the embankment.
  let floor = -Infinity;
  const point = new THREE.Vector3();
  for (const x of [-7, 0, 7]) for (const z of [-depth / 2, 0, depth / 2]) {
    point.set(x, 0, z).applyEuler(site.rotation).add(site.position);
    floor = Math.max(floor, track.heightAt(point.x, point.z));
  }
  site.position.y = floor + .06;
  box(site, gravel, 0, -.44, 0, 14.4, .88, depth);
  return site;
}

function pipeStack(root) {
  const pipe = new THREE.Shape();
  pipe.absarc(0, 0, .85, 0, Math.PI * 2, false);
  const opening = new THREE.Path();
  opening.absarc(0, 0, .66, 0, Math.PI * 2, true);
  pipe.holes.push(opening);
  const source = new THREE.ExtrudeGeometry(pipe, { depth: 4.15, bevelEnabled: false, curveSegments: 7 });
  const geometry = mergeVertices(source);
  source.dispose();
  geometry.clearGroups();
  for (const [x, y] of [[-1.76, .92], [0, .92], [1.76, .92], [-.88, 2.41], [.88, 2.41]]) {
    const mesh = new THREE.Mesh(geometry, c.cured);
    mesh.position.set(x, y, -2.08);
    mesh.receiveShadow = true;
    root.add(mesh);
    box(root, c.brown, x, .105, 1.68, 1.42, .21, .29);
  }
}

function rebarBundle(root) {
  for (const z of [-2.4, 0, 2.4]) box(root, c.brown, 0, .18, z, 2.8, .36, .32);
  for (let y = 0; y < 4; y++) for (let x = 0; x < 8; x++) {
    cylinder(root, (x + y) % 3 ? c.rust : c.galvanized,
      (x - 3.5) * .31 + (y % 2) * .1, .415 + y * .14, (x % 3 - 1) * .10, .067, 6.8, 'z', .067, 6);
  }
  for (const z of [-2.4, .4, 2.4]) box(root, c.galvanized, .04, .91, z, 2.48, .06, .14);
}

function formwork(root, height) {
  box(root, c.concrete, 0, .3, 0, 5.8, .6, 4.9);
  box(root, plywood, 0, height / 2 + .3, 0, 2.7, height, 2.55);
  for (const side of [-1, 1]) for (const x of [-1.18, -.4, .4, 1.18]) {
    box(root, c.brown, x, height / 2 + .3, side * 1.31, .12, height, .11);
    cylinder(root, c.rust, x, height + 1.17, side * .95, .054, 1.92);
  }
  for (let y = 1.15; y < height + .2; y += 1.34) {
    for (const side of [-1, 1]) {
      box(root, c.galvanized, 0, y, side * 1.39, 2.98, .13, .15);
      box(root, c.galvanized, side * 1.4, y, 0, .15, .13, 2.91);
    }
  }
  for (const side of [-1, 1]) {
    beam(root, c.galvanized, [side * 2.56, .31, -.96], [side * 1.39, height * .59, -.96], .15);
    beam(root, c.galvanized, [side * 2.56, .31, .96], [side * 1.39, height * .59, .96], .15);
  }
  box(root, c.galvanized, 0, height * .74, 1.59, 3.1, .15, .74);
  beam(root, c.orange, [0, .42, 1.83], [.23, height * .73, 1.83], .15);
}

function soundWall(root, track, start, end, side) {
  const first = track.indexAt(start / track.length), last = track.indexAt(end / track.length);
  const bases = [];
  for (let i = first; i <= last; i += 4) {
    const s = track.S(i);
    bases.push(track.surf(s, side * (s.hw + 3.95), -.19));
  }
  for (let i = 0; i < bases.length - 1; i++) {
    const a = bases[i], b = bases[i + 1];
    const pos = a.clone().lerp(b, .5);
    const segment = frame(root, pos.x, pos.y, pos.z, Math.atan2(a.z - b.z, b.x - a.x));
    segment.rotation.z = Math.atan2(b.y - a.y, Math.hypot(b.x - a.x, b.z - a.z));
    const span = a.distanceTo(b);
    box(segment, c.concrete, 0, .29, 0, span + .04, .58, .53);
    const height = i === 0 || i === bases.length - 2 ? 2.32 : 3.55;
    box(segment, i % 3 ? wall : wallDark, 0, .5 + height * .5, 0, span - .05, height, .22);
    box(segment, wallDark, 0, 1.08, 0, span, .27, .26);
    box(segment, c.galvanized, -span / 2, .54 + height * .5, 0, .17, height + .22, .32);
    for (const z of [-.12, .12]) box(segment, c.galvanized, 0, height + .53, z, span, .11, .045);
  }
}

function pavingCones(root, track) {
  const start = track.data.paving.from * track.length;
  const end = track.data.paving.to * track.length;
  for (let section = start; section < end; section += 115) {
    const side = Math.floor((section - start) / 115 + .5) % 2 ? 1 : -1;
    for (let m = section + 8; m < Math.min(section + 80, end); m += 9.5) {
      const sample = track.sampleAt(m / track.length);
      const g = roadside(track, root, m / track.length, side * (sample.hw + .85), true, -.064);
      g.scale.setScalar(.88);
      for (const [geometry, material] of coneParts) g.add(new THREE.Mesh(geometry, material));
    }
  }
}

function addDust(root, track, sources) {
  const map = texture(128, 96, (ctx, w, h) => {
    const rng = rndSeed(527);
    for (let i = 0; i < 24; i++) {
      const x = w * (.24 + .52 * rng()), y = h * (.29 + .40 * rng());
      const r = 11 + rng() * 17;
      const cloud = ctx.createRadialGradient(x, y, 0, x, y, r);
      cloud.addColorStop(0, i % 3 ? '#c6ae83a0' : '#e6cfa6b0');
      cloud.addColorStop(.54, '#c9af8350');
      cloud.addColorStop(1, '#c9af8300');
      ctx.fillStyle = cloud;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
  });
  const rng = rndSeed(1848);
  const clouds = sources.flatMap(source => {
    const origin = source.getWorldPosition(new THREE.Vector3());
    const away = origin.clone().sub(track.nearestXZ(origin).sample.pos).setY(0).normalize();
    return Array.from({ length: 3 }, (_, i) => {
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, depthWrite: false }));
      sprite.name = 'Dust over earthworks';
      root.add(sprite);
      return { sprite, origin, away, offset: (i + rng() * .5) / 3, drift: rng() - .5 };
    });
  });
  return clock => {
    for (const { sprite, origin, away, offset, drift } of clouds) {
      const age = (clock * .17 + offset) % 1;
      sprite.position.copy(origin).addScaledVector(away, age * 13);
      sprite.position.y += 1.0 + age * 4.6;
      sprite.position.x += -away.z * drift * (2 + age * 11);
      sprite.position.z += away.x * drift * (2 + age * 11);
      sprite.scale.set(5 + age * 24, 2.6 + age * 9.8, 1);
      sprite.material.opacity = Math.sin(Math.PI * age) * .48;
    }
  };
}

export function buildConstruction(root, track) {
  const [t1, t2, t3, , t5, , , t8, t9, t10] = track.data.corners;
  const yard = (corner, meters, side, setback, depth) =>
    groundSite(root, track, corner.t0 + meters / track.length, side, setback, depth);

  const staging = yard(t2, 10, 1, 27, 49);
  box(staging, hardstand, 1.9, .017, 0, 8, .09, 47);
  office(frame(staging, -4.2, 0, -13.5, -Math.PI / 2), '공사 현장 사무실', 14.1);
  pipeStack(frame(staging, -3.25, 0, -1.5, -.8));
  rebarBundle(frame(staging, -3.9, 0, 8.2, .35));
  for (const [i, z] of [-15.3, -5.25, 4.9, 15.1].entries()) {
    truck(frame(staging, 2.9, .08, z, Math.PI), 'dump', [c.orange, c.yellow, c.green, c.orange][i], 1.1);
    box(staging, c.yellow, 5.34, .078, z, .11, .025, 5.3);
  }
  box(staging, tarp, -3.6, .56, 17, 3.6, 1.12, 4.1);

  const pier = yard(t2, 7, -1, 25.2, 27);
  formwork(frame(pier, -1.6, 0, -5, -.24), 8.7);
  formwork(frame(pier, -.7, 0, 7.8, .33), 6.35);
  excavator(frame(pier, 4.4, 0, 6, -.59), true);

  const supply = yard(t3, -19, 1, 23, 27);
  rebarBundle(frame(supply, -1.8, 0, 9.1, Math.PI / 2));
  pipeStack(frame(supply, -1.15, 0, 2.8, .47));
  formwork(frame(supply, .66, 0, -7.2, .3), 7.8);
  const ramp = yard(t5, 85, 1, 25, 25);
  pipeStack(frame(ramp, 0, 0, 4, .42));
  truck(frame(ramp, -2.6, 0, -5, 1.1), 'raised', c.orange);

  const east = yard(t8, -41, -1, 26.3, 27);
  box(east, hardstand, 0, .017, 0, 12, .09, 25);
  office(frame(east, 0, .055, -7.65, Math.PI * .43), '자재 반입 사무실');
  truck(frame(east, 2.8, .05, 5.2, .82), 'raised', c.yellow);

  const lower = yard(t10, 261, -1, 25, 35);
  box(lower, hardstand, .29, .017, 0, 9.6, .09, 34);
  rebarBundle(frame(lower, -4, 0, -8.4, .2));
  pipeStack(frame(lower, -2.53, 0, 4.4, -.4));
  for (const z of [-10.8, .4, 11]) truck(frame(lower, 3, .06, z, .08), 'dump', c.orange);

  soundWall(root, track, t1.t0 * track.length - 210, t1.t0 * track.length - 101, -1);
  soundWall(root, track, t9.t1 * track.length + 4, track.data.overpass.under * track.length - 72, -1);
  soundWall(root, track, t10.t1 * track.length + 35, t10.t1 * track.length + 100, 1);
  pavingCones(root, track);

  const animate = addDust(root, track, [frame(pier, 3.6, .1, 6), frame(staging, 4, .1, -17),
    frame(supply, -1.7, .1, 1.8), frame(ramp, .2, .1, -8.1), frame(lower, 4.5, .1, 12.7)]);
  animate(0);
  return animate;
}
