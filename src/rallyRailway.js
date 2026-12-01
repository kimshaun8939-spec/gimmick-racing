import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { creekLine } from './rallyTerrain.js';

const { lerp, smoothstep } = THREE.MathUtils;
const vec = (x, y, z) => new THREE.Vector3(x, y, z);

function buildRailCar(material, type) {
  const parts = [];
  function part(geometry, x, y, z, tint) {
    const color = new THREE.Color(tint);
    geometry.translate(x, y, z);
    const colors = new Float32Array(geometry.attributes.position.count * 3);
    for (let i = 0; i < colors.length; i += 3) color.toArray(colors, i);
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    parts.push(geometry);
  }
  function box(x, y, z, w, h, l, tint) {
    part(new THREE.BoxGeometry(w, h, l), x, y, z, tint);
  }
  const engine = type === 0;
  const tint = ['#b45c37', '#66796b', '#b59d75', '#884c39'][type];
  box(0, .96, 0, 3.04, .48, 13.8, '#393c3a');
  for (const z of [-4.45, -3.1, 3.1, 4.45]) {
    box(0, .58, z, 2.08, .33, .40, '#303132');
    for (const side of [-1, 1]) {
      const wheel = new THREE.CylinderGeometry(.47, .47, .20, 10).rotateZ(Math.PI / 2);
      part(wheel, side * 1.02, .46, z, '#2c2d2a');
    }
  }
  for (const end of [-1, 1]) box(0, .79, end * 7.10, .46, .25, .77, '#5d5b51');
  if (engine) {
    box(0, 2.00, .60, 2.48, 1.62, 10.6, tint);
    box(0, 3.06, -3.65, 2.89, 2.57, 3.85, tint);
    box(0, 4.41, -3.65, 3.06, .21, 4.07, '#544942');
    box(0, 2.19, 5.38, 2.58, 1.91, 2.23, tint);
    box(0, 1.62, 6.55, 2.62, .37, .10, '#dcc6a4');
    box(0, 2.65, 6.55, .57, .31, .12, '#ffeac0');
    box(0, 1.04, 6.81, 2.84, .37, .21, '#474642');
    for (const side of [-1, 1]) {
      box(side * 1.45, 3.62, -3.72, .046, .64, 2.37, '#303e40');
      box(side * .72, 3.62, -1.71, .89, .64, .045, '#303e40');
      box(side * 1.26, 2.03, 1.58, .04, .24, 6.9, '#d3bc8d');
    }
    box(.29, 3.01, -.58, .48, .48, .50, '#43423c');
  } else {
    box(0, 2.48, 0, 2.98, 2.49, 12.96, tint);
    box(0, 3.77, 0, 3.09, .18, 13.17, '#6e6254');
    for (const side of [-1, 1]) {
      box(side * 1.50, 2.49, .53, .06, 2.29, 3.89, tint);
      for (const z of [-6.38, -3.96, -1.44, 2.53, 4.48, 6.38]) {
        box(side * 1.52, 2.49, z, .085, 2.44, .095, '#706252');
      }
      box(side * 1.51, 1.47, 0, .06, .12, 12.90, '#887656');
      box(side * 1.53, 3.37, 0, .055, .13, 12.68, '#c8ab7c');
    }
  }
  const geometry = mergeGeometries(parts);
  for (const part of parts) part.dispose();
  return new THREE.Mesh(geometry, material);
}

export function rallyRailway(track, model, group) {
  const bridge = track.data.bridge;
  const middle = track.sampleAt((bridge.t0 + bridge.t1) * .5).pos;
  const x = middle.x + 19.5;
  const z = creekLine(x);
  const railY = middle.y + 4.1;
  const half = 215;
  const inside = 44;
  const ground = (s, side = 0) => track.heightAt(x + side, z - s);
  function height(s) {
    const center = railY + .022 * s;
    const land = (ground(s - 11) + ground(s) * 2 + ground(s + 11)) * .25;
    return lerp(center, Math.max(center, land + .60), smoothstep(Math.abs(s), inside, 112));
  }
  const point = (s, side = 0, lift = 0) => vec(x + side, height(s) + lift, z - s);
  for (let a = -half; a < half; a += 10) {
    const b = Math.min(half, a + 10);
    const steel = Math.abs((a + b) * .5) < inside;
    model.bar(point(a, 0, -.32), point(b, 0, -.32), 4.26,
      steel ? '#69594d' : '#86755d', 'box', steel ? .70 : 1.12);
    for (const side of [-1, 1]) {
      model.bar(point(a, side * .99, .15), point(b, side * .99, .15), .12, '#595a53', 'box', .15);
      if (!steel) continue;
      model.bar(point(a, side * 2.15, -.57), point(b, side * 2.15, -.57), .25, '#78513e', 'box', .31);
      const cap = side < 0 ? 1.16 : 1.52;
      const rising = Math.abs(a % 20) === 5;
      model.bar(point(a, side * 2.15, cap), point(b, side * 2.15, cap), .19, '#9b6b4e');
      model.bar(point(a, side * 2.15, -.57), point(a, side * 2.15, cap), .19, '#78513e');
      model.bar(point(a, side * 2.15, rising ? -.57 : cap),
        point(b, side * 2.15, rising ? cap : -.57), .15, '#946044');
    }
  }
  for (let s = -half + 1; s < half; s += 1.55) {
    model.shape('box', point(s, 0, .015), vec(2.78, .15, .27), '#544943');
  }
  for (let s = -203; s < half; s += 18) {
    const top = height(s) - .53;
    const bottom = ground(s) - .45;
    if (top - bottom < .4) continue;
    model.shape('box', vec(x, (top + bottom) * .5, z - s), vec(2.74, top - bottom, 1.96), '#89766a');
    model.shape('box', vec(x, top - .23, z - s), vec(3.60, .46, 2.30), '#9d8979');
  }
  // The rail and road spans share cross-braces below the driving surface.
  for (const s of [-19, 10, 31]) {
    model.bar(vec(middle.x + 10.4, middle.y - .91, z - s), point(s, -2.14, -.60),
      .38, '#6f5344', 'box', .56);
  }

  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .81, metalness: .08 });
  const cars = Array.from({ length: 4 }, (_, i) => buildRailCar(material, i));
  const train = new THREE.Group();
  train.name = 'rally-freight-train';
  train.userData.dynamic = true;
  train.visible = false;
  train.add(...cars);
  group.add(train);
  return time => {
    const cycle = ((time % 54) + 54) % 54;
    const engine = 208 - (cycle - 8) * 15.8;
    train.visible = engine < half + 8 && engine + 44 > -half - 8;
    if (!train.visible) return;
    for (const [i, car] of cars.entries()) {
      const s = engine + i * 14.6;
      car.position.copy(point(s, 0, .13));
      car.rotation.x = Math.atan2(height(s + 2) - height(s - 2), 4);
      car.visible = Math.abs(s) <= half + 8;
    }
  };
}
