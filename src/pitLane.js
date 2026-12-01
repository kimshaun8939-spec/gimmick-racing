import * as THREE from 'three';

const down = new THREE.Vector3(0, -1, 0);
const smooth = x => x * x * (3 - 2 * x);
const wrap = t => (t % 1 + 1) % 1;
const signed = t => wrap(t + .5) - .5;

export function createPitLane(track, scenery, scene, config = {}, collisionTrack = track) {
  const limit = (config.limitKmh ?? 80) / 3.6;
  const length = track.length;
  if (!length || !track.racingLine) return null;
  const coord = t => signed(t) * length;
  const width = (s, i) => s.hw ?? track.halfWidthAt?.(i) ?? (track.width || 16) / 2;
  function point(s, lateral) {
    const sample = track.sampleAt(wrap(s / length));
    const p = sample.pos.clone().addScaledVector(sample.right, lateral);
    const hit = collisionTrack.castRay(p.clone().addScaledVector(down, -3.5), down, 7);
    if (!hit || Math.abs(hit.point.y - p.y) > .65 || !['road', 'asphalt', 'runoff', 'kerb', 'ground'].includes(hit.surface)) return null;
    if (hit.surface === 'ground' && !track.isOnRoad(p, track.nearest(p))) return null;
    p.y = hit.point.y + .028;
    return p;
  }

  const candidates = [];
  const garages = [];
  scene.traverse(o => {
    if (o.name === 'pitBuilding') garages.push(o.getWorldPosition(new THREE.Vector3()));
  });
  // Search around the start, favoring straight, wide sections away from the grid.
  const nearStart = [25, 65, 105, 145, -170, -215, -260, 185, 225, 265];
  const additional = Array.from({length: 40}, (_, i) => (i % 2 ? -1 : 1) * (24 + Math.floor(i / 2) * 23));
  for (const start of [...nearStart, ...additional]) {
    for (const side of [1, -1]) {
      for (const [offset, span] of [[2.2, 114], [-2.25, 114], [-2.55, 88], [-3.1, 82]]) {
        const outside = offset > 0;
        const entry = start, box = start + Math.round(span * .49), exit = start + span;
        const nodes = [];
        let penalty = 0;
        const first = track.sampleAt(wrap(entry / length));
        const base = first.tan;
        for (let s = entry; s <= exit; s += 2) {
          const t = wrap(s / length);
          const sample = track.sampleAt(t);
          const n = track.samples?.length || 1;
          const i = Math.min(n - 1, Math.floor(t * n));
          const hw = width(sample, i);
          const edge = side * (hw + offset);
          const near = { lateral: edge, sample, index: i, t };
          const rail = track.railLimit?.(near);
          const heading = sample.tan.dot(base);
          if (hw < 6.4 || heading < .925 || Math.abs(sample.tan.y) > .15 ||
              track.isWaterT?.(t) || sample.gap || sample.roll ||
              typeof rail === 'number' && Math.abs(edge) + 2 > Math.abs(rail)) break;
          const p = point(s, edge), left = point(s, edge - 1.75), right = point(s, edge + 1.75);
          if (!p || !left || !right || track.onShortcut?.(p)) break;
          if (scenery.collidersNear?.(p.x, p.z, 2.6)?.some(c => {
            if (!Number.isFinite(c.x) || !Number.isFinite(c.z)) return false;
            return Math.hypot(p.x - c.x, p.z - c.z) < 2.5 + (c.r || c.radius || 0)
              && (c.y == null || Math.abs(c.y - p.y) < 7);
          })) break;
          const line = track.racingLine;
          const li = Math.min(line.offset.length - 1, Math.floor(t * line.offset.length));
          const room = side * (edge - line.offset[li]);
          if (room < 3.6) break;
          penalty += (1 - heading) * 12 + Math.max(0, 6 - room);
          nodes.push({ s, edge, p, left, right });
        }
        if (nodes.length !== span / 2 + 1) continue;
        const score = penalty + Math.abs(start) * .14 + (outside ? 0 : 22) + (114 - span) * .85;
        candidates.push({ entry, box, exit, nodes, side, outside, score });
      }
    }
  }
  candidates.sort((a, b) => a.score - b.score);
  const byGarage = lane => garages.some(p => p.distanceTo(lane.nodes[Math.round(lane.nodes.length / 2)].p) < 120);
  const lane = candidates.find(byGarage) || candidates[0];
  if (!lane) return null;
  const { entry, box, exit, nodes, side } = lane;
  function at(s) {
    const index = THREE.MathUtils.clamp((s - entry) / 2, 0, nodes.length - 1);
    const a = nodes[Math.floor(index)], b = nodes[Math.min(nodes.length - 1, Math.floor(index) + 1)];
    return { p: a.p.clone().lerp(b.p, index % 1), edge: THREE.MathUtils.lerp(a.edge, b.edge, index % 1) };
  }
  const group = new THREE.Group();
  group.name = 'weekend-pit-lane';
  scene.add(group);
  const blue = new THREE.MeshBasicMaterial({ color: '#39dfff', side: THREE.DoubleSide });
  const white = new THREE.MeshBasicMaterial({ color: '#f5f7ff', side: THREE.DoubleSide });
  const paint = new THREE.MeshBasicMaterial({ color: '#106082', transparent: true, opacity: .70, side: THREE.DoubleSide, depthWrite: false });
  function stripe(s0, s1, x0, x1, material) {
    const positions = [];
    for (let s = s0; s < s1; s += 2) {
      const end = Math.min(s + 2, s1);
      const a = point(s, at(s).edge + x0), b = point(s, at(s).edge + x1);
      const c = point(end, at(end).edge + x0), d = point(end, at(end).edge + x1);
      if (a && b && c && d) for (const v of [a, c, b, b, c, d]) positions.push(v.x, v.y + (material === paint ? .004 : .016), v.z);
    }
    if (!positions.length) return;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    const mesh = new THREE.Mesh(geo, material);
    if (material === paint) mesh.renderOrder = 1;
    group.add(mesh);
  }
  stripe(entry + 1, exit - 1, -1.7, 1.7, paint);
  stripe(entry + 7, exit, 1.62, 1.75, blue);
  stripe(entry + 7, exit, -1.75, -1.62, blue);
  for (const s of [entry + 7, exit - 7]) stripe(s, s + .35, -1.75, 1.75, white);
  for (const s of [box - 3.7, box + 3.4]) stripe(s, s + .28, -1.55, 1.55, white);
  for (let s = entry + 15; s < exit - 8; s += 15) stripe(s, s + 2.2, -.12, .12, white);
  function marker(s, title, sub, lat) {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 138;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#071b2c';
    ctx.fillRect(0, 0, 256, 138);
    ctx.strokeStyle = '#38ddff';
    ctx.lineWidth = 8;
    ctx.strokeRect(4, 4, 248, 130);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#edfcff';
    ctx.font = '800 52px sans-serif';
    ctx.fillText(title, 128, 62);
    ctx.fillStyle = '#63e7ff';
    ctx.font = '700 35px sans-serif';
    ctx.fillText(sub, 128, 110);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2.7, 1.45),
      new THREE.MeshBasicMaterial({map: texture, side: THREE.DoubleSide}));
    const sample = track.sampleAt(wrap(s / length));
    mesh.position.copy(at(s).p).addScaledVector(sample.right, lat);
    mesh.position.y += 2;
    mesh.lookAt(mesh.position.clone().sub(sample.tan));
    group.add(mesh);
  }
  marker(entry + 10, 'PIT', side > 0 ? Math.round(limit * 3.6) + ' →' : '← ' + Math.round(limit * 3.6), side * .45);
  marker(box + 5, 'BOX', 'STOP', side * 1.3);
  const sBox = track.sampleAt(wrap(box / length));
  return Object.assign(lane, { limit, coord, at, group,
    boxPoint: at(box).p, forward: sBox.tan.clone().normalize(), right: sBox.right.clone().normalize(),
    get visible() { return group.visible; },
    guide(t, s) {
      const center = track.sampleAt(wrap(t / length));
      const blend = s < entry ? smooth(THREE.MathUtils.clamp((s - entry + 80) / 80, 0, 1))
        : s > exit ? 1 - smooth(THREE.MathUtils.clamp((s - exit) / 55, 0, 1)) : 1;
      return center.pos.clone().lerp(at(Math.max(entry, Math.min(exit, t))).p
        .add(center.pos).sub(track.sampleAt(wrap(Math.max(entry, Math.min(exit, t)) / length)).pos), blend);
    },
  });
}
