import * as THREE from 'three';

const clamp = THREE.MathUtils.clamp;
const ease = t => t * t * (3 - 2 * t);
const phaseAt = (g, seconds) => (seconds % g.period + g.period) % g.period;

export function quarryGateState(g, seconds) {
  const p = phaseAt(g, seconds);
  const rising = clamp((p - g.opensAt + g.slideTime) / g.slideTime, 0, 1);
  const falling = clamp((p - g.closesAt) / g.slideTime, 0, 1);
  const travel = ease(rising) * (1 - ease(falling));
  const open = p >= g.opensAt && p < g.closesAt;
  const remaining = open ? g.closesAt - p : (g.opensAt - p + g.period) % g.period;
  return { open, remaining, lat: THREE.MathUtils.lerp(g.closedLat, g.openLat, travel) };
}

export function buildQuarryGate(track, scene, { box, metal, copper, ink }) {
  const g = track.data.gate, s = track.sampleAt(g.t);
  const root = new THREE.Group();
  root.name = 'quarryGate';
  root.position.copy(s.pos);
  root.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(
    s.rightB, s.up, s.tan3.clone().negate(),
  ));
  scene.add(root);

  const panel = new THREE.Group();
  root.add(panel);
  const red = new THREE.MeshStandardMaterial({ color: '#a8332e', roughness: 0.65 });
  const steel = new THREE.MeshStandardMaterial({ color: '#a5a0aa', metalness: 0.34, roughness: 0.55 });
  const signal = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false, side: THREE.DoubleSide });
  const barrier = box(panel, red, g.panelWidth, 3.3, 0.53, 0, 1.87, 0);
  barrier.castShadow = true;
  const stripeCanvas = document.createElement('canvas');
  stripeCanvas.width = 512;
  stripeCanvas.height = 192;
  const stripe = stripeCanvas.getContext('2d');
  stripe.fillStyle = '#ba302e';
  stripe.fillRect(0, 0, 512, 192);
  stripe.fillStyle = '#fff3df';
  for (let x = -128; x < 560; x += 122) {
    stripe.beginPath();
    stripe.moveTo(x, 192); stripe.lineTo(x + 56, 192);
    stripe.lineTo(x + 161, 0); stripe.lineTo(x + 105, 0);
    stripe.fill();
  }
  const stripes = new THREE.CanvasTexture(stripeCanvas);
  stripes.colorSpace = THREE.SRGBColorSpace;
  const stripeMat = new THREE.MeshBasicMaterial({ map: stripes, color: '#f8f0ee', toneMapped: false });
  const stripeGeo = new THREE.PlaneGeometry(g.panelWidth - 0.32, 2.91);
  for (const side of [-1, 1]) {
    const face = new THREE.Mesh(stripeGeo, stripeMat);
    face.position.set(0, 1.87, side * 0.269);
    face.rotation.y = side < 0 ? Math.PI : 0;
    panel.add(face);
    for (const x of [-g.panelWidth / 2 + 0.18, g.panelWidth / 2 - 0.18]) {
      box(panel, steel, 0.21, 3.13, 0.1, x, 1.87, side * 0.31);
    }
  }
  for (const x of [-3.25, 3.25]) {
    box(panel, ink, 0.61, 0.19, 0.7, x, 3.59, 0);
    const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.27, 0.36, 12), signal);
    beacon.position.set(x, 3.84, 0);
    panel.add(beacon);
    for (const z of [-0.43, 0.43]) box(panel, metal, 0.62, 0.31, 0.45, x, 0.22, z);
  }
  const railLeft = g.closedLat - g.panelWidth / 2 - 0.22;
  const dock = g.openLat + g.panelWidth / 2 + 0.65;
  const dockPoint = track.surf(s, dock);
  const dockBase = track.heightAt(dockPoint.x, dockPoint.z) - dockPoint.y - 0.3;
  box(root, metal, 1.4, 4.05 - dockBase, 2.3, dock, (4.05 + dockBase) / 2, 0).castShadow = true;
  box(root, copper, 1.65, 0.28, 2.56, dock, 4.05, 0);
  // The rails are inset in the paved lane and continue out to the drive housing.
  const bedStart = s.hw - 0.42;
  for (let x = bedStart; x < dock; x += 0.95) {
    const p = track.surf(s, x);
    const foot = Math.min(-0.12, track.heightAt(p.x, p.z) - p.y - 0.12);
    box(root, metal, 0.95, -foot + 0.025, 1.52, x + 0.45, foot * 0.5, 0);
  }
  for (const z of [-0.49, 0.49]) {
    box(root, ink, dock - railLeft, 0.06, 0.35, (dock + railLeft) / 2, 0.047, z);
    box(root, steel, dock - railLeft, 0.066, 0.13, (dock + railLeft) / 2, 0.059, z);
  }

  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const faceMat = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false });
  for (const [metres, lateral, w, h] of [[150, 0, 11.4, 4.56], [80, 0, 11.4, 4.56], [0, -1.6, 9.4, 3.76]]) {
    const p = track.sampleAt(g.t - metres / track.length);
    const sign = new THREE.Group();
    sign.position.copy(p.pos);
    sign.rotation.y = Math.atan2(-p.tan.x, -p.tan.z);
    scene.add(sign);
    const edge = p.hw + 1.25;
    const y = metres ? 7.65 : 7.15;
    for (const x of [-edge, edge]) {
      const site = track.surf(p, x);
      const bottom = track.heightAt(site.x, site.z) - p.pos.y - 0.55;
      box(sign, copper, 0.47, y - bottom, 0.5, x, (y + bottom) / 2, 0).castShadow = true;
    }
    box(sign, metal, edge * 2 + 0.55, 0.44, 0.65, 0, y - h / 2 - 0.15, 0).castShadow = true;
    box(sign, ink, w + 0.22, h + 0.17, 0.5, lateral, y, 0);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(w, h), faceMat);
    face.position.set(lateral, y, 0.26);
    sign.add(face);
    for (const dx of [-1, 1]) box(sign, signal, 0.30, 1.08, 0.18, lateral + dx * (w / 2 + 0.37), y, 0.32);
    if (metres) {
      const badge = document.createElement('canvas');
      badge.width = 256;
      badge.height = 96;
      const pen = badge.getContext('2d');
      pen.fillStyle = '#9c5c41';
      pen.fillRect(0, 0, 256, 96);
      pen.fillStyle = '#fff0d7';
      pen.font = 'bold 66px sans-serif';
      pen.textAlign = 'center';
      pen.fillText(metres + 'm', 128, 70);
      const badgeTex = new THREE.CanvasTexture(badge);
      badgeTex.colorSpace = THREE.SRGBColorSpace;
      const tag = new THREE.Mesh(new THREE.PlaneGeometry(2.55, 0.96),
        new THREE.MeshBasicMaterial({ map: badgeTex, toneMapped: false }));
      tag.position.set(w / 2 + 1.85, y + 0.8, 0.31);
      box(sign, metal, 1.48, 0.21, 0.24, w / 2 + 0.44, tag.position.y, 0.04);
      box(sign, copper, 2.69, 1.05, 0.39, tag.position.x, tag.position.y, 0.1);
      sign.add(tag);
    }

    const positions = [];
    const t = p.t - (metres ? 4 : 7) / track.length;
    const tile = (x, z, w, d) => {
      const front = track.sampleAt(t + z / track.length), back = track.sampleAt(t + (z + d) / track.length);
      const a = track.surf(front, x - w / 2, 0.08), b = track.surf(front, x + w / 2, 0.08);
      const c = track.surf(back, x - w / 2, 0.08), d0 = track.surf(back, x + w / 2, 0.08);
      for (const v of [a, b, c, b, d0, c]) positions.push(v.x, v.y, v.z);
    };
    const tiles = metres ? 14 : 8;
    const centre = metres ? 0 : 6.75;
    for (let i = 0; i < tiles; i++) for (const z of [-1.52, 0.16]) {
      tile(centre + (i - (tiles - 1) / 2) * 0.88, z, 0.64, 1.02);
    }
    const strip = new THREE.BufferGeometry();
    strip.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    scene.add(new THREE.Mesh(strip, signal));
  }
  const path = (a, b, lat, width, color) => {
    const mat = new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide });
    track.strip(track.spanList(track.indexAt(a), track.indexAt(b)),
      s => [[lat(s) - width / 2, 0.035], [lat(s) + width / 2, 0.035]], mat);
  };
  path(g.notice, g.clearT, () => 0.6, 0.24, '#ddbd84');
  path(g.t - 17 / track.length, g.t + 5 / track.length,
    p => g.closedLat - 1.9 + Math.max(0, (g.t - p.t) * track.length) * 0.08, 7.25, '#60736d');
  path(g.t - 16 / track.length, g.clearT, () => 1.17, 0.24, '#f3e2b7');
  path(g.t - 18 / track.length, g.clearT, p => -p.hw + 0.64, 0.22, '#deece3');

  let now = 0, shown = '', encounters = new WeakMap();
  function draw(seconds = now) {
    const state = quarryGateState(g, seconds);
    panel.position.x = state.lat;
    const warn = state.open && state.remaining <= 0.55;
    const label = state.open ? (warn ? '곧 닫힘' : '열림') : '닫힘';
    const time = (Math.ceil(state.remaining * 10) / 10).toFixed(1);
    const display = label + time;
    if (shown === display) return;
    shown = display;
    const color = warn ? '#ffd050' : state.open ? '#73ffc2' : '#ff6864';
    signal.color.set(color);
    ctx.fillStyle = '#171620';
    ctx.fillRect(0, 0, 640, 256);
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, 640, 12);
    ctx.textAlign = 'left';
    ctx.font = 'bold 44px sans-serif';
    ctx.fillText('오른쪽 지름길', 29, 69);
    ctx.font = 'bold 65px sans-serif';
    ctx.fillText(label, 27, 151);
    ctx.textAlign = 'right';
    ctx.font = 'bold 106px sans-serif';
    ctx.fillText(time, 554, 151);
    ctx.font = 'bold 43px sans-serif';
    ctx.fillText('초', 610, 151);
    ctx.fillStyle = '#31313e';
    ctx.fillRect(0, 177, 640, 79);
    ctx.fillStyle = '#ebf6ef';
    ctx.textAlign = 'center';
    ctx.font = 'bold 47px sans-serif';
    ctx.fillText('← 바깥길 항상 열림', 320, 231, 588);
    tex.needsUpdate = true;
  }

  const v = new THREE.Vector3(), delta = new THREE.Vector3();
  function collide(car) {
    const previous = encounters.get(car);
    if (Math.abs(car.pos.x - s.pos.x) > 25 || Math.abs(car.pos.z - s.pos.z) > 25) {
      if (previous) encounters.delete(car);
      return;
    }
    delta.copy(car.pos).sub(s.pos);
    const along = delta.dot(s.tan), lat = delta.dot(s.right);
    if (along < -19 || along > 8 || !car.grounded || car.vel.dot(s.tan) <= 0) {
      if (previous && (along < -19 || along > 8)) encounters.delete(car);
      return;
    }
    const state = quarryGateState(g, now);
    const prediction = quarryGateState(g, now + Math.max(0, -along) / Math.max(8, car.vel.dot(s.tan)));
    const overlap = (gate) => Math.abs(lat - gate.lat) < g.panelWidth / 2 + 1.04;
    const front = -2.3;
    const blocked = overlap(state);
    const cushion = previous || ((along >= -16 && along <= 1.2 && blocked && (overlap(prediction) || along >= front)) ?
      { speed: Math.abs(car.speed), last: now } : null);
    if (!cushion) return;
    encounters.set(car, cushion);
    const dt = clamp(now - cushion.last, 0, 1 / 30);
    cushion.last = now;
    if (!dt || along > 5) return;
    // The angled, padded approach spends forward speed and guides the car
    // into the paved gap beside the panel. The car's steering stays in charge.
    const speed = car.vel.length();
    const decel = Math.max(0, Math.min(speed - Math.max(14, cushion.speed * 0.60), 38 * dt));
    v.copy(car.vel).multiplyScalar(1 - decel / Math.max(speed, 0.01));
    const slide = Math.min(Math.max(0, lat - g.recoveryLat), Math.max(5, v.dot(s.tan)) * dt * 0.43);
    car.pos.addScaledVector(s.right, -slide);
    if (along >= front && along < 0.7 && lat - slide > state.lat - g.panelWidth / 2 - 1.04 && blocked) {
      car.pos.addScaledVector(s.tan, front - along);
    }
    car.setVelocityOnSurface(v);
    car.vel.copy(v);
  }
  draw();
  return {
    collide, draw,
    setRaceClock(seconds) { now = seconds; },
    reset() { now = 0; encounters = new WeakMap(); draw(); },
    get time() { return now; },
    get position() { return panel.position.x; },
  };
}
