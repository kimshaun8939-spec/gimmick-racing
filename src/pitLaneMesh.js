import * as THREE from 'three';

const color = new THREE.Color();

function surfaceBuffer() {
  const positions = [], colors = [];
  const triangle = (a, b, c, tint) => {
    color.set(tint);
    for (const p of [a, b, c]) {
      positions.push(p.x, p.y, p.z);
      colors.push(color.r, color.g, color.b);
    }
  };
  function mesh(material) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geometry.computeVertexNormals();
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
    return new THREE.Mesh(geometry, material);
  }
  return { triangle, mesh, quad(a, b, c, d, tint) {
    triangle(a, b, c, tint);
    triangle(a, c, d, tint);
  } };
}

export function buildPitLaneMesh(lane, scene) {
  const group = new THREE.Group();
  group.name = 'weekend-pit-lane';
  scene.add(group);
  const {entry, exit, box, wallStart, wallEnd, startLimit, endLimit, at} = lane;
  const asphalt = surfaceBuffer(), paint = surfaceBuffer(), concrete = surfaceBuffer(), fixtures = surfaceBuffer();
  const white = '#f7f5ef', amber = '#ffca5d';
  const material = new THREE.MeshStandardMaterial({vertexColors: true, roughness: .94, side: THREE.DoubleSide});
  const litPaint = new THREE.MeshBasicMaterial({vertexColors: true, side: THREE.DoubleSide, toneMapped: false});
  const collision = [];
  function strip(buffer, from, to, x0, x1, height, tint, interval = 2) {
    for (let s = from; s < to; s += interval) {
      const end = Math.min(to, s + interval);
      const a = at(s), b = at(end);
      buffer.quad(a.point(x0(a), height), b.point(x0(b), height), b.point(x1(b), height), a.point(x1(a), height), tint);
    }
  }
  const inner = f => f.inner, outer = f => f.outer;
  for (let s = entry; s < exit; s += 14) {
    const chunk = surfaceBuffer();
    const end = Math.min(exit, s + 14);
    strip(chunk, s, end, inner, outer, 0, '#343840', 1.75);
    const mesh = chunk.mesh(material);
    collision.push({mesh, surface: 'asphalt'});
  }
  strip(asphalt, entry, exit, inner, outer, 0, '#343840', 1.75);
  strip(asphalt, entry + 1, exit - 1, outer, f => f.outer + .27, -.035, '#56585b');
  strip(paint, entry + 5, exit - 5, f => f.outer - .19, f => f.outer - .04, .023, white);
  for (const [a, b] of [[entry + 17, wallStart], [wallEnd, exit - 16]]) {
    strip(paint, a, b, f => Math.max(f.hw + .035, f.center - .76), f => Math.max(f.hw + .035, f.center - .76) + .16, .025, white);
  }
  strip(paint, wallStart, wallEnd, f => f.inner + .12, f => f.inner + .27, .024, white);
  for (let s = wallStart + 6; s < wallEnd - 8; s += 8) {
    strip(paint, s, s + 2.9, f => f.center + .17, f => f.center + .28, .024, '#9a9da0');
  }
  for (const s of [startLimit, endLimit]) {
    strip(paint, s - .16, s + .16, f => f.inner + .13, f => f.outer - .12, .027, white);
    strip(paint, s + .45, s + .63, f => f.inner + .13, f => f.outer - .12, .027, amber);
  }
  for (const s of [entry + 22, entry + 34, exit - 33, exit - 22]) {
    const a = at(s - 1.5), b = at(s), c = at(s + 1.7);
    const x = f => Math.max(f.center + .6, f.hw + .68);
    paint.quad(a.point(x(a) - .18, .032), b.point(x(b) - .18, .032), b.point(x(b) + .18, .032), a.point(x(a) + .18, .032), white);
    paint.triangle(b.point(x(b) - .7, .032), c.point(x(c), .032), b.point(x(b) + .7, .032), white);
  }
  function wall(from, to, edge, h, thick, tint) {
    for (let s = from; s < to; s += 8) {
      const a = at(s), b = at(Math.min(to, s + 8)), p = edge(a), q = edge(b);
      const face = surfaceBuffer();
      for (const v of [0, thick]) {
        const points = [a.point(p + v, -.26), b.point(q + v, -.26), b.point(q + v, h), a.point(p + v, h)];
        face.quad(...points, tint);
        concrete.quad(...points, tint);
      }
      concrete.quad(a.point(p, h), b.point(q, h), b.point(q + thick, h), a.point(p + thick, h), white);
      if (s === from) face.quad(a.point(p, -.26), a.point(p + thick, -.26), a.point(p + thick, h), a.point(p, h), tint);
      if (s + 8 >= to) face.quad(b.point(q, -.26), b.point(q + thick, -.26), b.point(q + thick, h), b.point(q, h), tint);
      collision.push({mesh: face.mesh(material), surface: 'wall'});
    }
  }
  wall(wallStart, wallEnd, f => f.inner - .48, .84, .38, '#aeb4bb');
  wall(entry + 15, exit - 15, f => f.outer + .03, .55, .23, '#737f8b');

  function block(s, x, y, w, h, d, tint, faceTint = tint) {
    const a = at(s - d / 2), b = at(s + d / 2);
    const p = a.point(x - w / 2, y), q = a.point(x + w / 2, y);
    const r = b.point(x + w / 2, y), u = b.point(x - w / 2, y);
    const top = v => v.clone().add(new THREE.Vector3(0, h, 0));
    fixtures.quad(top(p), top(q), top(r), top(u), tint);
    fixtures.quad(p, q, top(q), top(p), tint);
    fixtures.quad(q, r, top(r), top(q), tint);
    fixtures.quad(r, u, top(u), top(r), tint);
    fixtures.quad(u, p, top(p), top(u), faceTint);
  }
  const teams = ['#e6a44c', '#66a4df', '#df505b', '#51be94', '#8c77c7', '#72adb8', '#bd825e', '#aa9cce'];
  for (let i = 0; i < teams.length; i++) {
    const s = lane.boxes[i], tint = teams[i], x = at(s).outer;
    block(s, x + 3.55, -.36, 5.9, 3.7, lane.baySpacing - .12, '#474f5d', '#232832');
    block(s, x + 2.98, 3.27, 7.25, .24, lane.baySpacing - .04, '#777e89');
    block(s, x + .56, 2.93, .16, .32, lane.baySpacing - 1.1, tint);
    block(s, x + .52, .04, .10, 2.68, lane.baySpacing - 2.5, '#252b33');
    for (let j = 0; j < 5; j++) block(s, x + .46, .48 + j * .44, .023, .037, lane.baySpacing - 2.55, '#4a5360');
    const stripe = f => f.center + 1.52;
    const width = i === 0 ? 1.68 : 1.48;
    const edgeTint = i === 0 ? amber : white;
    for (const edge of [-width, width]) strip(paint, s - 3.55, s + 3.55, f => stripe(f) + edge, f => stripe(f) + edge + .12, .031, edgeTint);
    for (const end of [s - 3.55, s + 3.43]) strip(paint, end, end + .12, f => stripe(f) - width, f => stripe(f) + width, .031, edgeTint);
  }
  for (const [s, lights] of [[startLimit, '#82efb0'], [endLimit, '#82efb0']]) {
    const x = at(s).outer + .55;
    block(s, x, -.25, .14, 2.94, .14, '#636d7a');
    block(s - .17, x, 2.07, .65, .48, .22, '#222731');
    block(s - .31, x - .14, 2.22, .12, .15, .067, lights);
    block(s - .31, x + .14, 2.22, .12, .15, .067, '#5b2526');
  }
  group.add(asphalt.mesh(material), concrete.mesh(material), fixtures.mesh(material), paint.mesh(litPaint));

  const canvas = document.createElement('canvas');
  canvas.width = 768; canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const labels = [['PIT IN', '80 km/h'], ['BOX', '03'], ['PIT OUT', '80 END']];
  labels.forEach(([title, text], i) => {
    const x = i * 256;
    ctx.fillStyle = '#18212c'; ctx.fillRect(x + 1, 1, 254, 126);
    ctx.strokeStyle = '#faf9f3'; ctx.lineWidth = 4; ctx.strokeRect(x + 5, 5, 246, 118);
    ctx.textAlign = 'center'; ctx.fillStyle = '#fff';
    ctx.font = 'bold 45px sans-serif'; ctx.fillText(title, x + 128, 56);
    ctx.fillStyle = amber; ctx.font = 'bold 34px sans-serif'; ctx.fillText(text, x + 128, 103);
  });
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const geometry = new THREE.BufferGeometry(), positions = [], uv = [];
  [startLimit, box + 4.1, endLimit].forEach((s, i) => {
    const f = at(s), x = i === 1 ? f.outer + .86 : f.outer + .51;
    const a = f.point(x, 1.18).addScaledVector(f.tan, -.4);
    const left = f.right.clone().multiplyScalar(-1.31), right = f.right.clone().multiplyScalar(1.31);
    const ll = a.clone().add(left), lr = a.clone().add(right);
    const ul = ll.clone().add(new THREE.Vector3(0, 1.31, 0)), ur = lr.clone().add(new THREE.Vector3(0, 1.31, 0));
    for (const p of [ll, lr, ur, ll, ur, ul]) positions.push(...p);
    const u0 = (i + .008) / 3, u1 = (i + .992) / 3;
    uv.push(u0,0, u1,0, u1,1, u0,0, u1,1, u0,1);
  });
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  group.add(new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({map: texture, side: THREE.DoubleSide, toneMapped: false})));
  return {group, collision};
}
