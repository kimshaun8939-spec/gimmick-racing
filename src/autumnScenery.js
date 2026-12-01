import * as THREE from 'three';
import { buildAutumnForest } from './autumnForest.js';
import { buildAutumnLandmarks } from './autumnLandmarks.js';
import { buildAutumnUnderstory } from './autumnUnderstory.js';
import { extendAutumnRelief } from './autumnRelief.js';
import { buildAutumnHorizon } from './autumnHorizon.js';
import { buildAutumnRoadside } from './autumnRoadside.js';

function sky(scene) {
  scene.background = new THREE.Color('#d4b997');
  scene.fog = new THREE.FogExp2('#d8bc9b', 0.00115);
  for (const light of scene.children) {
    if (light.isHemisphereLight) {
      light.color.set('#fff4e3');
      light.groundColor.set('#a08b73');
      light.intensity = 1.35;
    } else if (light.isDirectionalLight) {
      light.color.set('#ffd8a0');
      light.intensity = 1.02;
    }
  }
  const west = new THREE.DirectionalLight('#ffc07d', 1.48);
  west.position.set(-340, 140, -165);
  scene.add(west);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: {
      horizon: { value: new THREE.Color('#f2c59c') },
      upper: { value: new THREE.Color('#6999be') },
      sunColor: { value: new THREE.Color('#fff0b9') },
      sunDir: { value: new THREE.Vector3(-0.91, 0.29, -0.39).normalize() },
    },
    vertexShader: `varying vec3 direction;
      void main() { direction = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
    fragmentShader: `varying vec3 direction;
      uniform vec3 horizon, upper, sunColor, sunDir;
      void main() {
        vec3 d = normalize(direction);
        float height = max(0.,d.y);
        float sun = max(0.,dot(d,sunDir));
        vec3 col = mix(horizon,upper,pow(smoothstep(0.,.69,height),.55));
        col = mix(col,sunColor,.38*pow(sun,7.)+.38*pow(sun,52.));
        float disk = smoothstep(.99956,.99977,sun);
        vec2 p = d.xz/max(.09,height);
        float wisps = sin(p.y*3.3+sin(p.x*.74+p.y*.38)*1.6)*.47 + sin(p.x*.88+p.y*5.2)*.25;
        float cells = sin(p.x*1.63+p.y*.61+cos(p.y*.73))*.5+.5;
        float cloud = smoothstep(.26,.66,wisps)*smoothstep(.23,.74,cells)*smoothstep(.045,.16,height)*(1.-smoothstep(.42,.71,height));
        col = mix(col,mix(vec3(.88,.65,.53),vec3(1.,.88,.71),pow(sun,6.)),cloud*.34);
        gl_FragColor = vec4(mix(col,sunColor,disk),1.);
        #include <colorspace_fragment>
      }`,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(2500, 36, 20), mat);
  dome.position.set(0, 0, -180);
  dome.userData.noBatch = true;
  dome.renderOrder = -20;
  scene.add(dome);
}

export function buildAutumnScenery(track, scene) {
  const group = new THREE.Group();
  group.name = 'autumn-valley';
  scene.add(group);
  sky(scene);
  buildAutumnHorizon(group);
  extendAutumnRelief(track, group);
  buildAutumnRoadside(track, group);
  const { clearings, animate } = buildAutumnLandmarks(track, group, scene.fog);
  buildAutumnForest(track, group, clearings);
  buildAutumnUnderstory(track, group, clearings);
  return { colliders: [], collidersNear: () => [], addCollider() {}, collideCar() {}, animate };
}
