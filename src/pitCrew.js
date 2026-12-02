import * as THREE from 'three';

const clamp = THREE.MathUtils.clamp;
const smooth = (a, b, x) => THREE.MathUtils.smoothstep(x, a, b);
const point = new THREE.Vector3(), aim = new THREE.Vector3(), originalAim = new THREE.Vector3();

export function createPitCrew(lane, model, isMuted, car, bay = lane.box) {
  const group = new THREE.Group();
  lane.group.add(group);
  const frame = lane.at(bay);
  const boxPoint = lane.guide(bay, bay);
  group.position.copy(boxPoint);
  const across = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), frame.tan).normalize();
  const up = new THREE.Vector3().crossVectors(frame.tan, across).normalize();
  const visualSide = Math.sign(across.dot(frame.right)) * lane.side;
  group.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(across, up, frame.tan));
  const mat = (color, metalness = .15) => new THREE.MeshStandardMaterial({ color, metalness, roughness: .43 });
  const navy = mat('#13253e'), orange = mat('#ff6b37'), white = mat('#e7ecff');
  const visor = mat('#1a5367', .62), steel = mat('#67849a', .67), rubber = mat('#141822');
  const red = new THREE.MeshBasicMaterial({ color: '#ff4932' });
  const green = new THREE.MeshBasicMaterial({ color: '#48ff8c' });
  const box = new THREE.BoxGeometry(1, 1, 1);
  const ball = new THREE.SphereGeometry(1, 14, 9);
  const tyreGeo = new THREE.TorusGeometry(.30, .115, 10, 22);
  const sparkGeo = new THREE.SphereGeometry(.019, 5, 3);
  const sparkMat = new THREE.MeshBasicMaterial({ color: '#ffd267' });
  function shape(parent, geo, material, x, y, z, sx, sy, sz) {
    const mesh = new THREE.Mesh(geo, material);
    mesh.position.set(x,y,z);
    mesh.scale.set(sx,sy,sz);
    parent.add(mesh);
    return mesh;
  }
  const work = new THREE.Group();
  group.add(work);
  const mechanics = [];
  const bounds = model.normalBounds;
  const wheelPivots = (model.fp.A.wheels || []).flatMap(([x, z, , r]) => {
    const pivot = model.root.children.find(o => o.isGroup && Math.abs(o.position.x - x) < .15
      && Math.abs(o.position.y - r) < .2 && Math.abs(o.position.z - z) < .05);
    return pivot ? [{pivot, visible: pivot.visible}] : [];
  });
  for (const side of [-1, 1]) for (const row of [-1, 1]) {
    const z = row < 0 ? -bounds.back * .62 : bounds.front * .60;
    const person = new THREE.Group();
    work.add(person);
    person.rotation.y = -side * Math.PI / 2;
    shape(person, box, navy, -.17, .25, .08, .22, .42, .23);
    shape(person, box, navy, .17, .25, .08, .22, .42, .23);
    shape(person, box, orange, 0, .66, 0, .52, .52, .34);
    shape(person, box, white, 0, .72, .173, .51, .06, .015);
    shape(person, ball, white, 0, 1.06, .02, .215, .23, .21);
    shape(person, ball, visor, 0, 1.07, .155, .184, .105, .11);
    const arm = shape(person, box, orange, -.29, .68, .23, .18, .16, .48);
    shape(person, box, steel, -.29, .68, .50, .14, .14, .29);
    const wheel = shape(work, tyreGeo, rubber, side * bounds.half, .44, z, 1,1,1);
    wheel.rotation.y = Math.PI / 2;
    const sparks = Array.from({length: 13}, (_, i) => ({
      mesh: shape(work, sparkGeo, sparkMat, 0,0,0,1,1,1),
      angle: i * 2.39996, delay: i * .022,
    }));
    mechanics.push({ person, arm, wheel, sparks, side, z });
  }
  const jack = shape(work, box, steel, 0, .12, bounds.front + .48, .75, .21, 1.45);
  const jackHandle = shape(work, box, orange, 0, .51, bounds.front + .95, .10, .96, .13);
  const jackOperator = new THREE.Group();
  work.add(jackOperator);
  jackOperator.rotation.y = Math.PI;
  shape(jackOperator, box, navy, -.14, .27, 0, .21, .47, .22);
  shape(jackOperator, box, navy, .14, .27, 0, .21, .47, .22);
  shape(jackOperator, box, orange, 0, .69, 0, .48, .49, .32);
  shape(jackOperator, ball, white, 0, 1.05, .04, .202, .225, .20);
  shape(jackOperator, ball, visor, 0, 1.06, .17, .18, .095, .10);
  const grip = shape(jackOperator, box, orange, 0, .65, .33, .44, .14, .43);
  const sign = new THREE.Group();
  group.add(sign);
  sign.position.set(visualSide * 2.45, 0, 2.8);
  shape(sign, box, navy, 0, .9, 0, .13, 1.8, .15);
  shape(sign, box, navy, 0, 1.93, 0, .57, .38, .21);
  const lamp = shape(sign, ball, red, 0, 1.93, -.13, .14, .14, .06);
  const lampBack = shape(sign, ball, red, 0, 1.93, .13, .14, .14, .06);
  let context, lastCue = 0;
  function toolSound(isJack = false) {
    if (isMuted()) return;
    try {
      context ||= AudioContext.__mixed ? new AudioContext('fx') : new AudioContext();
      if (context.state === 'suspended') void context.resume().catch(() => {});
      const t = context.currentTime;
      const duration = isJack ? .16 : .24;
      const hz = context.sampleRate;
      const data = context.createBuffer(1, Math.ceil(hz * duration), hz);
      const samples = data.getChannelData(0);
      for (let i = 0; i < samples.length; i++) {
        const k = i / samples.length;
        const pulsed = isJack ? 1 : (Math.sin(i * 420 / hz * 6.283) > .12 ? 1 : .1);
        samples[i] = (Math.random() * 2 - 1) * pulsed * (1 - k) ** 2;
      }
      const src = context.createBufferSource(), filter = context.createBiquadFilter(), gain = context.createGain();
      src.buffer = data;
      filter.type = 'bandpass';
      filter.frequency.value = isJack ? 600 : 2400;
      gain.gain.value = .27;
      src.connect(filter).connect(gain).connect(context.destination);
      src.start(t);
    } catch {} // Audio may be unavailable before the first user gesture.
  }
  let hiddenWheels = false;
  function update(state, camera, player) {
    const servicing = state.phase === 'service';
    const active = servicing || state.phase === 'exit';
    const k = state.progress;
    work.visible = servicing;
    const lampColor = state.phase === 'exit' && k === 1 ? green : red;
    lamp.material = lampBack.material = lampColor;
    const swapping = servicing && player && k >= .38 && k < .64;
    if (swapping !== hiddenWheels) {
      for (const wheel of wheelPivots) {
        if (swapping) wheel.visible = wheel.pivot.visible;
        wheel.pivot.visible = swapping ? false : wheel.visible;
      }
      hiddenWheels = swapping;
    }
    if (swapping) for (const wheel of wheelPivots) wheel.pivot.visible = false;
    work.position.set(0, 0, 0);
    if (!servicing) { lastCue = 0; return false; }
    if (player && lastCue === 0 && k >= .12) { lastCue = 1; toolSound(true); }
    if (player && lastCue === 1 && k >= .33) { lastCue = 2; toolSound(); }
    if (player && lastCue === 2 && k >= .56) { lastCue = 3; toolSound(); }
    const reach = smooth(.02, .24, k) - smooth(.74, .97, k);
    const lift = (smooth(.12, .28, k) - smooth(.73, .91, k)) * .28;
    jack.position.y = .12 + lift * .5;
    jackHandle.rotation.x = -.7 + reach * 1.04;
    jackOperator.position.set(0, 0, bounds.front + 2 - reach * .55);
    jackOperator.rotation.x = reach * .20;
    grip.rotation.x = -.5 + lift * 2;
    if (player) model.root.position.addScaledVector(car.up, lift);
    for (const m of mechanics) {
      m.person.position.set(m.side * (bounds.half + 1.22 - .58 * reach), .05 - .13 * reach, m.z);
      m.arm.rotation.x = -.48 + .74 * reach;
      const swap = smooth(.31, .43, k) - smooth(.50, .64, k);
      m.wheel.position.set(m.side * (bounds.half + .12 + swap * .65), .35 + lift + .09 * swap, m.z);
      m.wheel.visible = k >= .29 && k < .72;
      m.wheel.rotation.x = k * 7 * m.side;
      for (const s of m.sparks) {
        const age = k - (k < .51 ? .32 : .56) - s.delay * .45;
        s.mesh.visible = age >= 0 && age < .075;
        s.mesh.position.set(m.side * (bounds.half + .24 + age * 10), .39 + lift + Math.cos(s.angle) * age * 6, m.z + Math.sin(s.angle) * age * 8);
      }
    }
    if (camera && active) {
      const blend = (smooth(0, .15, k) - smooth(.89, 1, k));
      point.copy(boxPoint).addScaledVector(frame.right, -lane.side * (7.2 - k))
        .addScaledVector(frame.tan, -5.3 + k * 3.3);
      point.y += 2.45;
      aim.copy(boxPoint);
      aim.y += .69;
      camera.getWorldDirection(originalAim).multiplyScalar(camera.position.distanceTo(aim)).add(camera.position);
      camera.position.lerp(point, blend);
      camera.lookAt(originalAim.lerp(aim, blend));
      camera.fov = THREE.MathUtils.lerp(camera.fov, 51, clamp(blend, 0, 1));
      camera.updateProjectionMatrix();
    }
    return true;
  }
  work.visible = false;
  return { update };
}
