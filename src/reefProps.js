import * as THREE from 'three';
import { reefTime } from './reefTrack.js';

// scenery.collideCar runs after each player and bot physics step.
const FIXED_DT = 1 / 120;
const smooth = THREE.MathUtils.smoothstep;

function paint(shaderBody, key) {
  const material = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, polygonOffset: true,
    polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
  material.onBeforeCompile = shader => {
    shader.uniforms.reefTime = reefTime;
    shader.vertexShader = 'varying vec2 reefStripe;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\nreefStripe = uv;');
    shader.fragmentShader = 'varying vec2 reefStripe; uniform float reefTime;\n' +
      shader.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n' + shaderBody);
  };
  material.customProgramCacheKey = () => key;
  return material;
}

export function currentStrength(zone, track, near) {
  const { t, lateral } = near;
  if (t < zone.t0 || t > zone.t1 || lateral < zone.min || lateral > zone.max) return 0;
  const front = (t - zone.t0) * track.length, back = (zone.t1 - t) * track.length;
  return smooth(Math.min(front, back), 0, zone.blend) *
    smooth(Math.min(lateral-zone.min, zone.max-lateral), 0, zone.edge);
}

export function buildProps(track, scene) {
  const zone = track.data.belts[0];
  const end = Math.round(zone.t1 * track.sampleCount) * track.length / track.sampleCount;
  const root = new THREE.Group();
  root.name = 'Reef · current markings';
  scene.add(root);
  const currentPaint = paint(`
    float x = reefStripe.x;
    float y = reefStripe.y;
    float w = reefTime;
    float edge = min(x,1.-x);
    float center = abs(x-.5);
    float travel = fract(y/13.-w*.78);
    float arrow = travel-(.75-1.14*center);
    float width = min(.07,fwidth(y/13.));
    float tip = smoothstep(.075,.115,edge);
    float chevron = (1.-smoothstep(.047,.059+width,abs(arrow)))*tip;
    float glow = exp(-12.*abs(arrow))*tip;
    float exit = smoothstep(${(end-48).toFixed(2)},${(end-27).toFixed(2)},y);
    float wave = sin(y*.14-w*3.7+x*16.);
    float thread = pow(max(0.,sin((x+.024*wave)*67.)),11.);
    float rim = 1.-smoothstep(.023,.047,abs(edge-.042));
    // Drifting bubble rings are part of the lane surface, with no particle mesh.
    vec2 water = vec2(x*10.+.13*wave,(y-w*6.)*2.5);
    vec2 cell = floor(water);
    float hash = fract(sin(dot(cell,vec2(12.9898,78.233)))*43758.5453);
    vec2 bubble = fract(water)-vec2(.28+.43*hash,.27+.44*fract(hash*31.));
    float radius = .055+.12*hash;
    float ring = 1.-smoothstep(.024,.068,abs(length(bubble)-radius));
    ring *= step(.59,hash)*smoothstep(.04,.12,edge)*(1.-smoothstep(.18,.8,fwidth(water.y)));
    vec3 c = mix(vec3(.022,.086,.121),vec3(.014,.19,.235),smoothstep(.03,.24,edge));
    c += vec3(.012,.115,.15)*thread*(.45+.32*wave);
    c += vec3(.04,.24,.23)*glow + vec3(.27,.54,.51)*ring;
    c = mix(c,mix(vec3(.10,.61,.60),vec3(.88,.57,.25),exit),rim*.82);
    c = mix(c,vec3(.33,.97,.84),chevron*.95*(1.-exit*.82));
    float z = fract((y-${(end-48).toFixed(2)})/16.);
    float turn = .85-abs(z-.5)*1.52;
    float right = (1.-smoothstep(.073,.104,abs(x-turn))) * smoothstep(.11,.15,z) * (1.-smoothstep(.85,.89,z));
    c = mix(c,vec3(.99,.73,.39),right*exit);
    diffuseColor.rgb = c;
  `, 'reef-current-track');
  track.strip(track.spanList(track.indexAt(zone.t0),track.indexAt(zone.t1)),s=>[[zone.min,.023],[zone.max,.023]],
    currentPaint,{parent:root,chunk:65});

  const check = paint(`
    float cell = mod(floor(reefStripe.x*18.) + floor(reefStripe.y/.9),2.);
    diffuseColor.rgb = mix(vec3(.028,.076,.097),vec3(.78,.90,.86),cell);
  `, 'reef-start-checks');
  track.strip(track.spanList(-1,1),s=>[[-s.hw,.027],[s.hw,.027]],check,{parent:root});

  const kerb = paint(`
    float cell = step(.5,fract(reefStripe.y/5.8));
    vec3 colors = mix(vec3(.86,.90,.82),vec3(.69,.17,.075),cell);
    float margin = 1.-smoothstep(.78,.82,reefStripe.x);
    diffuseColor.rgb = mix(vec3(.17,.25,.28),colors,margin);
  `, 'reef-corner-kerb');
  for (const c of track.data.corners.filter(c=>!['T2','T10'].includes(c.id))) {
    const width = ['T1','T5','T7','T9'].includes(c.id) ? 1.18 : .86;
    const span=track.spanList(track.indexAt(c.t0-.004),track.indexAt(c.t1+.002));
    track.strip(span,s=>[[c.side*(s.hw-width-.19),.030],[c.side*(s.hw-.19),.030]],kerb,
      {parent:root,flip:c.side<0});
  }

  function apply(car, dt = FIXED_DT) {
    const near = car.trackInfo;
    if (!near || !car.grounded || car.speed <= 0 || car.fwd.dot(near.sample.tan) < .5 ||
        car.pos.y > near.sample.pos.y + 2) return 0;
    const strength = currentStrength(zone, track, near);
    if (!strength) return 0;
    car.vel.addScaledVector(near.sample.tan, strength * zone.accel * dt);
    car.setVelocityOnSurface(car.vel);
    return strength;
  }
  track.current = { zone, apply };
  return { group:root, update(){}, animate(){}, reset(){}, props:[], cubes:[], barricades:[], barricade:null };
}
