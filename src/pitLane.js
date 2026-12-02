import * as THREE from 'three';
import { buildPitLaneMesh } from './pitLaneMesh.js';
import { keepPitClear } from './pitLaneClearance.js';

const clamp = THREE.MathUtils.clamp;
const smooth = (a, b, s) => THREE.MathUtils.smoothstep(s, a, b);
const wrap = t => (t % 1 + 1) % 1;
const down = new THREE.Vector3(0, -1, 0);
const HALF = 4;
const TAPER = 56;
const SLOW_APPROACH = {gp: 30, autumn: 32, harbor: 35, roadworks: 34, mirage: 31};

// Signed metres from the finish line. The sign of the side follows track.sampleAt().right.
const layouts = {
  starter: [1, -89, 185],
  glacier: [-1, -89, 180],
  sea: [1, -87, 181],
  jungle: [-1, -126, 139],
  neon: [1, -66, 211],
  quarry: [1, -68, 228],
  autumn: [-1, -77, 148],
  harbor: [-1, -83, 192],
  reef: [1, -86, 181],
  blossom: [1, -85, 186],
  skinight: [-1, -91, 187],
  rally: [-1, -91, 198],
  tropic: [-1, -57, 222],
  castle: [1, -86, 199],
  roadworks: [-1, -94, 191],
  mirage: [-1, -67, 145],
  foundry: [1, -73, 131],
  moon: [1, -95, 194],
  gp: [1, 12, 243],
  volcano: [1, -91, 193],
};

export function createPitLane(track, scenery, scene, config = {}, collisionTrack = track, map = 'gp', playerModel) {
  const length = track.length;
  if (!length || !track.racingLine) return null;
  const limit = (config.limitKmh ?? 80) / 3.6;
  map = Object.hasOwn(layouts, map) ? map : 'gp';
  const [side, entry, exit] = layouts[map];
  const startLimit = entry + 39, endLimit = exit - 38;
  const wallStart = entry + TAPER + 3, wallEnd = exit - TAPER - 3;
  const box = Math.round((wallStart + wallEnd) / 2);
  const coord = t => (wrap(t + .5) - .5) * length;
  const distToEntry = t => wrap((entry - coord(t)) / length) * length;
  const samples = track.samples;
  const count = samples.length - 1;
  const width = (s, i) => s.hw ?? track.halfWidthAt?.(i) ?? track.width / 2;

  // Interpolate the existing road frames without changing its sampling or geometry.
  function road(s) {
    const f = wrap(s / length) * count, i = Math.floor(f);
    const a = samples[i], b = samples[i + 1];
    const k = f - i;
    const hw = THREE.MathUtils.lerp(width(a, i), width(b, i + 1), k);
    const pos = a.pos.clone().lerp(b.pos, k);
    const right = a.right.clone().lerp(b.right, k).setY(0).normalize();
    const tan = a.tan.clone().lerp(b.tan, k).setY(0).normalize();
    const bankRight = a.rightB?.clone().lerp(b.rightB, k) ?? right;
    return { pos, right, tan, hw, bank: bankRight.y * side };
  }
  const reference = road(box);
  const info = track.nearest(reference.pos);
  const rail = track.railLimit?.({ ...info, lateral: side * reference.hw });
  const normalGap = rail == null ? 1.65 : Math.max(1.65, rail - reference.hw + .55);
  const n = Math.ceil((exit - entry) / 2);
  const step = (exit - entry) / n;
  const nodes = [];
  for (let i = 0; i <= n; i++) {
    const s = entry + i * step;
    const f = road(s);
    const split = smooth(entry, entry + TAPER, s) * (1 - smooth(exit - TAPER, exit, s));
    const center = f.hw - 2.2 + (normalGap + HALF + 2.2) * split;
    const inner = Math.max(f.hw - .03, center - HALF);
    const outer = THREE.MathUtils.lerp(f.hw, center + HALF, smooth(entry, entry + 13, s) * (1 - smooth(exit - 13, exit, s)));
    const edgePoint = f.pos.clone().addScaledVector(f.right, side * (f.hw - .2));
    const hit = collisionTrack.castRay(edgePoint.clone().setY(edgePoint.y + 2), down, 4);
    const roadY = hit && hit.normal.y > .6 && Math.abs(hit.point.y - f.pos.y) < 1.6 ? hit.point.y : f.pos.y + (f.hw - .2) * f.bank;
    nodes.push({ ...f, s, center, inner, outer, roadY });
  }

  function at(s) {
    const f = clamp((s - entry) / step, 0, n);
    const i = Math.min(n - 1, Math.floor(f)), k = f - i;
    const a = nodes[i], b = nodes[i + 1];
    const mix = key => THREE.MathUtils.lerp(a[key], b[key], k);
    const pos = a.pos.clone().lerp(b.pos, k);
    const right = a.right.clone().lerp(b.right, k).normalize();
    const tan = a.tan.clone().lerp(b.tan, k).normalize();
    const center = mix('center'), hw = mix('hw'), bank = mix('bank'), roadY = mix('roadY');
    function point(x, height = 0) {
      const p = pos.clone().addScaledVector(right, side * x);
      const offset = x - hw;
      p.y = roadY + clamp(offset, -2.2, 2.2) * bank + clamp(offset / 2.2, 0, 1) * .095 + height;
      return p;
    }
    return { p: point(center), point, edge: center * side, hw, tan, right, center, inner: mix('inner'), outer: mix('outer') };
  }
  function project(near, pos) {
    const delta = pos.clone().sub(near.sample.pos);
    return coord(near.t) + delta.dot(near.sample.tan) / Math.max(.75, near.sample.tan.lengthSq());
  }
  function lineOffset(s) {
    const line = track.racingLine.offset;
    const f = wrap(s / length) * line.length;
    return THREE.MathUtils.lerp(line[Math.floor(f)], line[(Math.floor(f) + 1) % line.length], f % 1);
  }
  const approachSpeed = SLOW_APPROACH[map] ?? 53;
  const approach = entry - (approachSpeed < 40 ? 119 : 89);
  const mergeSpeed = map === 'foundry' ? 28 : 52;
  const merged = exit + 47;
  function guide(s, serviceBox = null) {
    if (s >= entry && s <= exit) {
      const f = at(s);
      // The stopping car pulls towards the garages, leaving the inner half clear.
      const boxOffset = serviceBox != null ? -.95 + 2.47 * smooth(serviceBox - 26, serviceBox - 5, s) * (1 - smooth(serviceBox + 4, serviceBox + 27, s)) : -.95;
      const join = smooth(entry + 10, wallStart, s) * (1 - smooth(wallEnd, exit - 9, s));
      return f.point(f.center + join * boxOffset);
    }
    const f = road(s);
    const k = s < entry ? smooth(entry - 52, entry, s) : 1 - smooth(exit, merged, s);
    return f.pos.addScaledVector(f.right, THREE.MathUtils.lerp(lineOffset(s), side * (f.hw - 2.2), k));
  }
  const baySpacing = Math.min(10.5, (wallEnd - wallStart - 13) / 7);
  const frame = at(box);
  const lane = { limit, length: exit - entry, entry, exit, startLimit, endLimit, wallStart, wallEnd, box, side, nodes, step, at, coord,
    distToEntry, approach, approachSpeed, merged, mergeSpeed, project, guide, normalGap, forward: frame.tan, right: frame.right, baySpacing, boxes: [0, -1, 1, -2, 2, -3, 3, 4].map(i => box + i * baySpacing), boxPoint: guide(box, box),
    get visible() { return this.group.visible; },
    contains(s, lateral, padding = 0) {
      if (s < entry || s > exit) return false;
      const f = at(s), x = lateral * side;
      return x >= Math.max(f.hw + .25, f.inner - padding) && x <= f.outer + padding;
    },
    opening(s) { return s >= entry && s < wallStart + 1 || s > wallEnd - 1 && s <= exit - 7; },
  };
  lane.outline = nodes.filter((_, i) => i % 3 === 0 || i === n).map(f => at(f.s).p);
  lane.length = lane.outline.reduce((total, p, i, points) => total + (i ? p.distanceTo(points[i - 1]) : 0), 0);
  lane.entryArrow = [entry + 29, entry + 48].map(s => guide(s));
  const mesh = buildPitLaneMesh(lane, scene);
  lane.group = mesh.group;
  lane.setActive = keepPitClear(lane, scenery, scene, mesh, playerModel);
  lane.setActive(false);
  return lane;
}
