import * as THREE from 'three';

const center = new THREE.Vector3();
const worldBox = new THREE.Box3();

function clearanceSections(lane) {
  const sections = [];
  function add(from, to, garage = false) {
    for (let s = from; s < to; s += 21) {
      const a = lane.at(s), b = lane.at(Math.min(s + 21, to));
      const a0 = a.point(garage ? a.outer - .25 : Math.max(a.hw + .20, a.inner - .8));
      const b0 = b.point(garage ? b.outer - .25 : Math.max(b.hw + .20, b.inner - .8));
      const a1 = a.point(a.outer + (garage ? 7.4 : .42));
      const b1 = b.point(b.outer + (garage ? 7.4 : .42));
      const axis = b0.clone().sub(a0).setY(0);
      const distance = axis.length();
      axis.divideScalar(distance);
      const lateral = new THREE.Vector3(-axis.z, 0, axis.x);
      if (a1.clone().sub(a0).dot(lateral) < 0) lateral.negate();
      const widthAt = (p, q) => lateral.dot(p.clone().sub(q));
      const bounds = new THREE.Box3().setFromPoints([a0, a1, b0, b1]).expandByScalar(.85);
      const height = 15;
      bounds.max.y += height;
      sections.push({a0, b0, axis, lateral, distance, bounds, height, wa: widthAt(a1, a0), wb: widthAt(b1, b0)});
    }
  }
  add(lane.entry + 3, lane.exit - 3);
  add(lane.box - 27, lane.box + 27, true);
  return sections;
}

function inSection(p, q) {
  const x = p.x - q.a0.x, z = p.z - q.a0.z;
  const along = x * q.axis.x + z * q.axis.z;
  if (along < -.18 || along > q.distance + .18) return false;
  const u = along / q.distance;
  const across = x * q.lateral.x + z * q.lateral.z;
  const above = p.y - THREE.MathUtils.lerp(q.a0.y, q.b0.y, u);
  return across >= -.10 && across <= THREE.MathUtils.lerp(q.wa, q.wb, u) && above > -.065 && above < q.height;
}

function clippingMaterial(original, sections, active) {
  const material = original.clone();
  const vectors = sections.flatMap(q => [
    new THREE.Vector4(q.a0.x, q.a0.z, q.a0.y, q.b0.y),
    new THREE.Vector4(q.axis.x, q.axis.z, q.lateral.x, q.lateral.z),
    new THREE.Vector4(q.distance, q.wa, q.wb, q.height),
  ]);
  material.onBeforeCompile = function(shader, renderer) {
    original.onBeforeCompile.call(original, shader, renderer);
    shader.uniforms.pitActive = active;
    shader.uniforms.pitClearance = {value: vectors};
    shader.vertexShader = 'varying vec3 pitWorld;\n' + shader.vertexShader.replace('#include <project_vertex>', `
      #include <project_vertex>
      vec4 pitVertex = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        pitVertex = instanceMatrix * pitVertex;
      #endif
      pitWorld = (modelMatrix * pitVertex).xyz;
    `);
    shader.fragmentShader = `
      varying vec3 pitWorld;
      uniform bool pitActive;
      uniform vec4 pitClearance[${vectors.length}];
    ` + shader.fragmentShader.replace('#include <clipping_planes_fragment>', `
      #include <clipping_planes_fragment>
      if (pitActive) {
        for (int i = 0; i < ${vectors.length}; i += 3) {
          vec4 origin = pitClearance[i];
          vec4 axis = pitClearance[i + 1];
          vec4 limits = pitClearance[i + 2];
          vec2 delta = pitWorld.xz - origin.xy;
          float along = dot(delta, axis.xy);
          if (along >= -.18 && along <= limits.x + .18) {
            float k = along / limits.x;
            float across = dot(delta, axis.zw);
            float above = pitWorld.y - mix(origin.z, origin.w, k);
            if (across >= -.10 && across <= mix(limits.y, limits.z, k) && above > -.065 && above < limits.w) discard;
          }
        }
      }
    `);
  };
  material.customProgramCacheKey = () => 'pit-clearance-' + vectors.length + original.customProgramCacheKey();
  return material;
}

export function keepPitClear(lane, scenery, scene, {group, collision}, playerModel) {
  const sections = clearanceSections(lane);
  const bounds = new THREE.Box3();
  for (const q of sections) bounds.union(q.bounds);
  group.visible = false;
  const active = {value: false}, candidates = new Map();
  let cutMeshes = [];
  scene.updateMatrixWorld(true);
  scene.traverse(object => {
    for (let parent = object; parent && parent !== scene; parent = parent.parent) {
      if (parent === group || parent === playerModel) return;
    }
    if (!object.isMesh || !object.material || object.isSkinnedMesh ||
        object.userData.surface === 'road' || object.userData.surface === 'water' ||
        object.userData.surface === 'magnet') return;
    if (object.isInstancedMesh) {
      if (!object.boundingBox) object.computeBoundingBox();
      worldBox.copy(object.boundingBox);
    } else {
      if (!object.geometry.boundingBox) object.geometry.computeBoundingBox();
      worldBox.copy(object.geometry.boundingBox);
    }
    worldBox.applyMatrix4(object.matrixWorld);
    if (!bounds.intersectsBox(worldBox) || object.geometry.type === 'SphereGeometry' && worldBox.getSize(center).lengthSq() > 14400) return;
    const touching = sections.filter(q => q.bounds.intersectsBox(worldBox));
    if (!touching.length) return;
    candidates.set(object, touching);
  });
  const clears = p => bounds.containsPoint(p) && sections.some(q => inSection(p, q));
  const ray = new THREE.Raycaster();
  const collisionBounds = new THREE.Box3();
  for (const {mesh} of collision) collisionBounds.union(mesh.geometry.boundingBox);
  const wrappers = new WeakMap();
  lane.collisionTrack = base => {
    if (wrappers.has(base)) return wrappers.get(base);
    const wrapped = Object.create(base);
    wrapped.railLimit = near => {
      const s = lane.coord(near.t);
      if (active.value && near.lateral * lane.side > 0 &&
          (lane.opening(s) || lane.contains(s, near.lateral, .65))) return null;
      return base.railLimit?.(near);
    };
    wrapped.castRay = (origin, dir, far) => {
      const hit = base.castRay(origin, dir, far);
      if (!active.value) return hit;
      ray.set(origin, dir);
      ray.far = far;
      const intersects = box => {
        const p = ray.ray.intersectBox(box, center);
        return p && (box.containsPoint(origin) || p.distanceToSquared(origin) <= far * far);
      };
      const hidden = hit && hit.surface !== 'road' && hit.surface !== 'water' && clears(hit.point);
      if (!intersects(collisionBounds)) return hidden ? null : hit;
      let best = hidden ? null : hit;
      for (const {mesh, surface} of collision) {
        if ((surface === 'asphalt' && dir.y > -.18) || !intersects(mesh.geometry.boundingBox)) continue;
        const h = ray.intersectObject(mesh, false).find(h => h.distance > .0001);
        if (!h || best && h.distance >= best.distance) continue;
        best = {point: h.point, normal: h.face.normal.clone(), surface, distance: h.distance};
        if (best.normal.dot(dir) > 0) best.normal.negate();
      }
      return best;
    };
    wrappers.set(base, wrapped);
    wrappers.set(wrapped, wrapped);
    return wrapped;
  };
  const collide = scenery.collideCar;
  scenery.collideCar = function(car) {
    if (active.value && car.trackInfo && car.grounded &&
        lane.contains(lane.project(car.trackInfo, car.pos), car.trackInfo.lateral, .42) &&
        Math.abs(car.pos.y - car.trackInfo.sample.pos.y) < 1.6) return 0;
    return collide.call(this, car);
  };
  return on => {
    if (active.value === on) return;
    group.visible = active.value = on;
    if (!on) {
      for (const [object, original, clipped] of cutMeshes) {
        if (object.material === clipped) object.material = original;
        for (const material of [].concat(clipped)) {
          if (![].concat(original).includes(material)) material.dispose();
        }
      }
      cutMeshes = [];
      return;
    }
    function clip(object, touching) {
      const original = object.material;
      const wrap = mat => mat.isShaderMaterial ? mat : clippingMaterial(mat, touching, active);
      const clipped = Array.isArray(original) ? original.map(wrap) : wrap(original);
      if (clipped === original) return;
      object.material = clipped;
      cutMeshes.push([object, original, clipped]);
    }
    // Keep the game's static batches intact. A merged mesh uses world-space
    // clearance just like the source meshes that made up the batch.
    for (const batch of window.game?.batcher?.batches || []) {
      if (batch.undone || !batch.merged.parent) continue;
      const touching = new Set();
      for (const {o} of batch.items) {
        for (const section of candidates.get(o) || []) touching.add(section);
      }
      if (touching.size) clip(batch.merged, [...touching]);
    }
    for (const [object, touching] of candidates) if (object.parent) clip(object, touching);
  };
}
