import * as THREE from 'three';
import { canvasTexture } from './glacierTrack.js';
import { addQuarryMarble, addQuarryLake } from './quarryMarble.js';
import { addQuarryCourse, addQuarryPit } from './quarryCourse.js';
import { gfxEnabled } from './gfxConfig.js';
import { addQuarryWorksites } from './quarryWorksites.js';
import { addQuarryGroundDetail } from './quarryGround.js';
import { addQuarryInfield } from './quarryInfield.js';

const cube = new THREE.BoxGeometry(1, 1, 1);
const standard = (color, more = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.86, ...more });

export function quarryMaterials() {
  const metal = standard('#4a4653'), copper = standard('#b67251'), ink = standard('#282139');
  const amber = standard('#ffc699', { emissive: '#bc6833', emissiveIntensity: 0.42 });
  function box(parent, material, w, h, d, x, y, z) {
    const mesh = new THREE.Mesh(cube, material);
    mesh.scale.set(w, h, d);
    mesh.position.set(x, y, z);
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }
  function board(parent, title, sub, w, h, x, y, z) {
    const tex = canvasTexture(512, 224, (ctx, cw, ch) => {
      ctx.fillStyle = '#282033'; ctx.fillRect(0, 0, cw, ch);
      ctx.fillStyle = '#c98e61'; ctx.fillRect(0, 0, cw, 12);
      ctx.fillRect(0, ch - 12, cw, 12);
      ctx.fillStyle = '#fff0d6'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = 'bold 94px sans-serif';
      ctx.fillText(title, cw / 2, sub ? 88 : ch / 2 + 3, cw - 46);
      if (sub) {
        ctx.fillStyle = '#eec4a2'; ctx.font = 'bold 42px sans-serif';
        ctx.fillText(sub, cw / 2, 171, cw - 46);
      }
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  }
  return { box, board, metal, copper, ink, amber };
}

export function buildQuarryScenery(track, scene) {
  const { box, board, metal, copper, ink, amber } = quarryMaterials();
  const root = new THREE.Group();
  root.name = 'quarryScenery';
  scene.add(root);
  scene.fog = new THREE.Fog('#c4ccce', 185, 1130);
  const sunOffset = new THREE.Vector3(87, 27, 63);
  const sunDirection = sunOffset.clone().normalize();
  let sun;
  scene.traverse(o => {
    if (o.isHemisphereLight) {
      o.color.set('#c0d8f7'); o.groundColor.set('#77879a'); o.intensity = 1.49;
    } else if (o.isDirectionalLight) {
      sun = o;
      o.color.set('#ffdbad'); o.intensity = 2.48;
    }
  });
  if (sun) {
    const beforeRender = scene.onBeforeRender;
    // The main camera follows the car with its shadow light. Keep that target
    // and align the map's light and visible sun before Three draws the shadows.
    scene.onBeforeRender = function (...args) {
      beforeRender.apply(this, args);
      sun.position.copy(sun.target.position).add(sunOffset);
      sun.updateMatrixWorld(true);
    };
  }
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1270, 28, 14), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: {
      horizon: { value: new THREE.Color('#ebd5b8') }, zenith: { value: new THREE.Color('#387db9') },
      glow: { value: new THREE.Color('#ffd08b') }, haze: { value: new THREE.Color('#e5c6a5') },
      sun: { value: sunDirection },
    },
    vertexShader: `varying vec3 direction;
      void main() {
        direction = position;
        gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0);
      }`,
    fragmentShader: `uniform vec3 horizon, zenith, glow, haze, sun; varying vec3 direction;
      void main() {
        vec3 d = normalize(direction);
        float k = pow(clamp((d.y+.03)/.51,0.,1.),.62);
        vec3 c = mix(horizon, zenith, k);
        float angle = max(0.0, dot(d, sun));
        c = mix(c, glow, pow(angle, 20.0) * 0.59);
        float lift = 0.083 + 0.024*sin(d.x*3.9+d.z*3.2);
        float fibres = sin(d.y*113.0 + sin(d.x*26.3)*0.6 + sin(d.z*15.2)*0.5);
        float layer = exp(-pow((d.y-lift)*9.0,2.0));
        c = mix(c, haze, layer * (0.10 + fibres*0.017) * (0.78 + 0.22*sin(d.x*12.7+d.z*9.6)));
        c = mix(c, haze, exp(-pow((d.y-0.31)*12.,2.)) * 0.04);
        c += glow * smoothstep(0.99983, 0.99991, angle) * 2.2;
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  sky.frustumCulled = false;
  sky.renderOrder = -100;
  sky.userData.noBatch = true;
  root.add(sky);

  const hi = gfxEnabled('quarry');
  const samplePoints = track.samples.filter((_, i) => i % 6 === 0);
  const openGround = (x, z, pad) => samplePoints.every(s =>
    (s.pos.x - x) ** 2 + (s.pos.z - z) ** 2 > (s.hw + pad) ** 2);
  addQuarryMarble(track, root, openGround, hi);
  addQuarryGroundDetail(track, root, openGround);
  addQuarryInfield(track, root, openGround);
  const animateLake = addQuarryLake(root);
  const materials = { box, board, metal, copper, ink, amber };

  function facing(t, lat, onGround = true) {
    const s = track.sampleAt(t), p = track.surf(s, lat);
    if (onGround) p.y = track.heightAt(p.x, p.z);
    const holder = new THREE.Group();
    holder.position.copy(p);
    holder.rotation.y = Math.atan2(-s.tan.x, -s.tan.z);
    root.add(holder);
    return holder;
  }
  const animateYard = addQuarryWorksites(track, root, materials, facing, openGround, hi);
  addQuarryCourse(track, root, materials, facing);
  const animatePit = addQuarryPit(track, root, materials, facing);
  const brakeFaces = new Map();
  for (const b of track.data.braking) {
    const s = track.sampleAt(b.t);
    const y = facing(b.t, b.side * (s.hw + 2.05));
    y.position.y = track.surf(s, b.side * (s.hw + 2.05), -0.28).y;
    const turn = ['T3', 'T4'].includes(b.corner) ? b.corner : '';
    const key = b.m + turn;
    box(y, metal, 0.15, 1.08, 0.17, 0, 0.43, 0);
    box(y, copper, 2.24, 1.25, 0.22, 0, 1.48, 0);
    if (!brakeFaces.has(key)) brakeFaces.set(key, board(y, String(b.m), turn, 2.06, 1.14, 0, 1.48, 0.117));
    else y.add(brakeFaces.get(key).clone());
  }
  const entry = facing(0, 0, false), hw = track.sampleAt(0).hw + 1.55;
  for (const x of [-hw, hw]) {
    box(entry, copper, 0.85, 8.7, 0.98, x, 3.9, 0);
    box(entry, metal, 1.28, 1.8, 1.4, x, 0.51, 0);
  }
  box(entry, metal, hw * 2 + 1, 0.66, 1.25, 0, 6.2, 0);
  box(entry, ink, 15, 4.04, 0.8, 0, 8.22, 0);
  board(entry, '설화석 채석장', 'QUARRY CIRCUIT', 14.7, 3.88, 0, 8.22, 0.42);
  const startLights = [];
  const startDark = new THREE.MeshBasicMaterial({ color: '#5d404d' });
  const startRed = new THREE.MeshBasicMaterial({ color: '#ff584e', toneMapped: false });
  for (let i = 0; i < 5; i++) {
    const x = (i - 2) * 1.03;
    box(entry, ink, 0.85, 0.64, 0.55, x, 5.59, 0.29);
    const bulb = box(entry, startDark, 0.56, 0.23, 0.12, x, 5.58, 0.6);
    startLights.unshift(bulb);
    bulb.userData.noBatch = true;
  }

  const tire = standard('#352e3a'), glass = standard('#66838a', { metalness: 0.45, roughness: 0.24 });
  const block = standard('#dad8ce');
  function truck(t, x) {
    const truck = facing(t, x);
    truck.rotation.y += 0.27;
    box(truck, metal, 3.8, 0.75, 7.6, 0, 1.04, 0).castShadow = true;
    box(truck, copper, 3.35, 2.12, 2.5, 0, 2.35, 2.36);
    box(truck, glass, 2.84, 0.82, 0.08, 0, 2.72, 3.65);
    box(truck, metal, 3.48, 0.41, 4.25, 0, 1.75, -1.54);
    box(truck, block, 2.75, 1.05, 2.72, -0.13, 2.42, -1.79);
    for (const side of [-1, 1]) {
      box(truck, glass, 0.075, 0.7, 1.45, side * 1.68, 2.75, 2.45);
      box(truck, copper, 0.21, 0.46, 4.35, side * 1.67, 2.0, -1.52);
      box(truck, amber, 0.32, 0.2, 0.12, side * 1.25, 1.7, 3.7);
      for (const z of [-2.6, -1.18, 2.5]) {
        const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.69, 0.69, 0.51, 9), tire);
        wheel.position.set(side * 1.7, 0.65, z);
        wheel.rotation.z = Math.PI / 2;
        truck.add(wheel);
      }
    }
  }
  function crane(t, x) {
    const gantry = facing(t, x);
    gantry.updateMatrixWorld(true);
    for (const side of [-1, 1]) {
      const foot = gantry.localToWorld(new THREE.Vector3(side * 8.4, 0, 0));
      const floor = track.heightAt(foot.x, foot.z) - gantry.position.y - 0.65;
      box(gantry, metal, 4.4, Math.max(0.4, 0.94 - floor), 3.7, side * 8.4, (0.94 + floor) / 2, 0);
      for (const z of [-1.35, 1.35]) box(gantry, copper, 0.52, 17, 0.54, side * 8.4, 8.05, z);
      for (const sign of [-1, 1]) box(gantry, metal, 0.31, 15.8, 0.3, side * 8.4, 8.55, 0).rotation.x = sign * 0.17;
    }
    for (const z of [-1.35, 1.35]) {
      box(gantry, copper, 19.8, 0.47, 0.43, 0, 16.4, z);
      box(gantry, metal, 19.8, 0.29, 0.33, 0, 17.66, z);
      for (let i = -3; i <= 3; i++) box(gantry, copper, 0.22, 2.72, 0.23, i * 2.42, 17.03, z).rotation.z = i % 2 ? -1.08 : 1.08;
    }
    box(gantry, ink, 2.5, 1.56, 2.7, -1.5, 16.08, 0);
    box(gantry, metal, 0.12, 8.1, 0.13, -1.5, 11.62, 0);
    box(gantry, block, 3.9, 1.36, 2.6, -1.5, 6.95, 0);
    box(gantry, metal, 3.05, 0.25, 0.31, -1.5, 7.73, 0);
    for (const x of [-2.8, -0.2]) box(gantry, metal, 0.11, 1, 0.14, x, 7.9, 0).rotation.z = x < -1.5 ? -0.76 : 0.76;
  }
  crane(0.083, 30);
  crane(0.66, -33);
  for (const t of [0.048, 0.056, 0.064, 0.072, 0.108]) truck(t, 29);
  for (const t of [0.391, 0.399, 0.407]) truck(t, 27);
  truck(0.67, -27);
  for (const [t, lat] of [[0.035, 17], [0.077, 19], [0.125, 18], [0.25, -18], [0.30, 19],
    [0.36, -17], [0.398, 23], [0.54, 18], [0.59, -25], [0.66, -20], [0.71, -19], [0.82, 24],
    [0.9, 18], [0.965, -17]]) {
    const post = facing(t, lat);
    box(post, metal, 0.76, 0.5, 0.76, 0, 0.14, 0);
    box(post, metal, 0.23, 9.7, 0.23, 0, 4.78, 0).castShadow = true;
    for (const side of [-1, 1]) {
      box(post, copper, 0.12, 8.85, 0.13, side * 0.29, 4.37, 0).rotation.z = side * 0.037;
    }
    box(post, copper, 2.65, 0.26, 0.34, 0, 9.39, 0);
    for (const x of [-0.78, 0.78]) {
      box(post, ink, 0.84, 0.43, 0.49, x, 9.12, 0);
      box(post, amber, 0.68, 0.27, 0.07, x, 9.12, 0.26);
    }
  }
  return {
    colliders: [], collidersNear: () => [], addCollider() {},
    animate(time = 0) {
      animateLake(time);
      animatePit(time);
      animateYard(time);
      const race = globalThis.game?.race;
      const n = race?.phase === 'countdown' ? race.lights : 0;
      startLights.forEach((light, i) => { light.material = i < n ? startRed : startDark; });
    },
    collideCar(car) { track.quarryGate?.collide(car); },
  };
}
