import * as THREE from 'three';
import { addQuarryRelief, addQuarryRidges } from './quarryRelief.js';

const { cos, sin, PI, hypot } = Math;
const basinX = 117, basinZ = 162;
const waterY = 6.2;

function basinRadius(angle) {
  return 1 + 0.12 * cos(3 * angle + 0.8) + 0.08 * sin(5 * angle) + 0.045 * cos(9 * angle);
}

export function quarryLakeDistance(x, z) {
  const u = (x - basinX) / 62, v = (z - basinZ) / 34;
  return hypot(u, v) / basinRadius(Math.atan2(v, u));
}

export function quarryFloor(r, ground) {
  if (r >= 1.37) return ground;
  const bottom = waterY - 4.6 + r * r * 5.2;
  const shore = Math.max(ground, bottom);
  const pit = r < .94 ? bottom : THREE.MathUtils.lerp(bottom, shore, THREE.MathUtils.smoothstep(r, .94, 1.1));
  return THREE.MathUtils.lerp(pit, ground, THREE.MathUtils.smoothstep(r, 1.08, 1.37));
}

function cutMaterial(high) {
  const map = high ? new THREE.TextureLoader().load(new URL('./art/tex/concrete_floor/diff.webp', import.meta.url).href) : null;
  if (map) {
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 4;
  }
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.91, map });
  m.onBeforeCompile = shader => {
    shader.vertexShader = 'varying vec2 cutUV; varying vec3 cutWorld;\n' + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      cutUV = uv;
      cutWorld = (modelMatrix * vec4(position, 1.0)).xyz;
    `);
    shader.fragmentShader = `
      varying vec2 cutUV;
      varying vec3 cutWorld;
      float grain(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f*f*(3.-2.*f);
        vec4 h = fract(sin(vec4(dot(i, vec2(29.4, 79.3))) + vec4(0., 29.4, 79.3, 108.7)) * 15431.94);
        return mix(mix(h.x,h.y,f.x),mix(h.z,h.w,f.x),f.y);
      }
    ` + shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', '').replace('#include <color_fragment>', `
      #include <color_fragment>
      float nearCut = 1.0 - smoothstep(45., 125., length(cameraPosition - cutWorld));
      vec2 p = vec2(cutWorld.x*.75 + cutWorld.z*.66, cutWorld.y + cutWorld.z*.34 - cutWorld.x*.14);
      vec2 flow = p * vec2(.092,.16);
      float fold = (grain(flow*.47)-.5)*3.2 + grain(flow*1.24)*.94;
      float band = flow.y + fold + (grain(flow*3.9)-.5)*.11;
      float seam = abs(fract(band+.5)-.5);
      float exposed = smoothstep(.35,.73,grain(flow*.68 + 8.1));
      float broad = (1. - smoothstep(.015,.14,seam)) * exposed;
      float thread = 1. - smoothstep(.01,.041,abs(fract(band+.30+grain(flow*1.6)*.31)-.5));
      float cross = grain(vec2(flow.x*.8 + flow.y*.4, flow.y*.67) + 17.);
      float veins = broad*.38 + thread*smoothstep(.34,.68,cross)*.19;
      float cloud = grain(flow*.52+2.);
      #ifdef USE_MAP
        float aggregate = texture2D(map, p*.34).g;
        diffuseColor.rgb *= 1. + (aggregate-.3)*.09*nearCut;
      #endif
      float workingFace = step(0.,cutUV.y);
      float run = cutUV.x * .29 + (grain(vec2(cutUV.x*.055,3.))- .5)*.61;
      float slot = abs(fract(run+.5)-.5);
      float saw = (1. - smoothstep(.012, .073 + fwidth(run), slot));
      saw *= .34 + .66 * grain(vec2(floor(run+.5), cutWorld.y*.28));
      float tool = sin(cutUV.x*36.) * (1.-smoothstep(.10,.32,fwidth(cutUV.x))) * nearCut;
      float settlingDust = (1.-smoothstep(.015,.24+cloud*.12,cutUV.y)) * (.09 + .10*cloud);
      diffuseColor.rgb *= .96 + .11*cloud - workingFace*(.092*saw + .018*tool + settlingDust);
      diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb*vec3(.55,.62,.68), veins*mix(1.34,1.19,workingFace));
    `);
    shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_end>', `
      #include <lights_fragment_end>
      // Direct light brings out fresh stone without brightening the blue shade.
      reflectedLight.directDiffuse *= mix(vec3(1.),vec3(1.13,1.24,1.44),step(0.,cutUV.y));
    `);
  };
  m.customProgramCacheKey = () => 'quarry-cut-marble';
  return m;
}

export function addQuarryMarble(track, root, openGround, high) {
  addQuarryRelief(track, root, openGround, cutMaterial(high));
  addQuarryRidges(root);
}
export function addQuarryLake(root) {
  const p = [basinX,waterY,basinZ], uv=[0,0], idx=[];
  const n = 72;
  for (let i = 0; i < n; i++) {
    const a = i*2*PI/n, r = basinRadius(a)*1.06;
    const x = cos(a)*r, z = sin(a)*r;
    p.push(basinX + x*62,waterY,basinZ + z*34);
    uv.push(x,z);
    idx.push(0,1+(i+1)%n,1+i);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
  geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geo.setIndex(idx);
  const material = new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { clock: { value: 0 } }]), fog: true,
    vertexShader: `
      varying vec2 lakeUV;
      varying vec3 world;
      #include <fog_pars_vertex>
      void main(){
        lakeUV=uv;
        world=(modelMatrix*vec4(position,1.)).xyz;
        vec4 mvPosition=modelViewMatrix*vec4(position,1.);
        gl_Position=projectionMatrix*mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `
      uniform float clock;
      varying vec2 lakeUV;
      varying vec3 world;
      #include <fog_pars_fragment>
      void main(){
        float a=atan(lakeUV.y,lakeUV.x);
        float edge=length(lakeUV)/(1.+.12*cos(3.*a+.8)+.08*sin(5.*a)+.045*cos(9.*a));
        float ripple=sin(world.x*.54+world.z*.88+clock*1.5+1.7*sin(world.z*.36-clock))*.5+.5;
        float crossWave=sin(world.x*1.4-world.z*.52+clock*.62+sin(world.x*.17))*.5+.5;
        float depths=.5+.5*sin(world.x*.099+cos(world.z*.19)*.7);
        float shore=smoothstep(.52,.97,edge);
        float reflectSky=1.-max(0.,normalize(cameraPosition-world).y);
        vec3 deep=mix(vec3(.012,.16,.19),vec3(.031,.26,.27),depths);
        vec3 shallow=vec3(.11,.47,.38);
        vec3 c=mix(deep,shallow,shore);
        c=mix(c,vec3(.30,.41,.44),pow(reflectSky,5.)*.32);
        c+=vec3(.38,.48,.47)*pow(ripple*crossWave,6.)*(.13+.13*depths);
        c=mix(c,vec3(.51,.57,.47),smoothstep(.91,1.02,edge)*.43);
        gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(geo,material);
  mesh.name = 'quarryLake';
  root.add(mesh);
  return (time) => { material.uniforms.clock.value = time || 0; };
}
