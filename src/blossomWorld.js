import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { canvasTexture, seededRandom } from './glacierTrack.js';

const { lerp, smoothstep } = THREE.MathUtils;
const white = new THREE.Color('#ffffff');
const box = new THREE.BoxGeometry();
const item = new THREE.Object3D();
export const standard = (color, options) => new THREE.MeshStandardMaterial({ color, roughness: .83, ...options });
export const row = (x, y, z, w, h, d, yaw = 0, tint) => ({ x, y, z, w, h, d, yaw, tint });

export function batch(root, material, rows, geometry = box) {
  if (!rows.length) return null;
  const mesh = new THREE.InstancedMesh(geometry, material, rows.length);
  rows.forEach(({ x, y, z, w, h, d, yaw, tint }, i) => {
    item.position.set(x, y, z);
    item.scale.set(w, h, d);
    item.rotation.set(0, yaw, 0);
    item.updateMatrix();
    mesh.setMatrixAt(i, item.matrix);
    if (tint) mesh.setColorAt(i, tint.isColor ? tint : new THREE.Color(tint));
    else if (mesh.instanceColor) mesh.setColorAt(i, white);
  });
  mesh.computeBoundingSphere();
  // The small street fixtures cost less as one batch than as dozens of 400 m cells.
  const triangles = (geometry.index?.count || geometry.attributes.position.count) / 3;
  if (triangles * rows.length < 30000) mesh.userData.noBatch = true;
  root.add(mesh);
  return mesh;
}

export const sunDirection = new THREE.Vector3(-.44, .69, -.57).normalize();
const noiseGL = `
  float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
  float noise(vec2 p){
    vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
    return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
  }`;

export function sky(scene) {
  scene.background = new THREE.Color('#c2dce3');
  scene.fog = new THREE.FogExp2('#cadde0', .00079);
  for (const light of scene.children) {
    if (light.isHemisphereLight) {
      light.color.set('#e4f2ff'); light.groundColor.set('#8e9a77'); light.intensity = 1.62;
    } else if (light.isDirectionalLight) {
      light.color.set('#fff0da'); light.intensity = 2.05;
      light.position.copy(sunDirection).multiplyScalar(140);
    }
  }
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { sun: { value: sunDirection } },
    vertexShader: `varying vec3 d; void main(){d=position;
      gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);}`,
    fragmentShader: `varying vec3 d; uniform vec3 sun;` + noiseGL + `
      void main() {
        vec3 v=normalize(d);
        float h=max(v.y,0.);
        vec3 c=mix(vec3(.56,.73,.82),vec3(.105,.36,.66),1.-exp(-h*3.1));
        float s=max(0.,dot(v,sun));
        c+=vec3(.20,.16,.090)*pow(s,13.)+.65*vec3(1.,.86,.63)*pow(s,510.);
        vec2 q=v.xz/(max(v.y,0.)+.18)*2.45+vec2(1.7,-2.9);
        float cloud=noise(q)*.56+noise(q*2.09)*.26+noise(q*4.13)*.12+noise(q*8.31)*.06;
        cloud=smoothstep(.53,.76,cloud)*smoothstep(.015,.24,h);
        c=mix(c,vec3(.94,.93,.88),cloud*.88);
        gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(2200, 36, 20), material);
  dome.frustumCulled = false;
  dome.renderOrder = -20;
  scene.add(dome);
}

const hill = (x, z, ax, az, wx, wz, h) => h * Math.exp(-(((x - ax) / wx) ** 2 + ((z - az) / wz) ** 2));
const green = ['#77945f', '#6d8d61', '#92a46a', '#a1ae79', '#718661'].map(c => new THREE.Color(c));
const slope = new THREE.Color('#597357');
const plaza = new THREE.Color('#a5a69a');
const sand = new THREE.Color('#a49c84');

export function buildGround(track, root) {
  const { south, north, level, x0, x1 } = track.data.river;
  function bankAt(x, far) {
    if(far) return north+5*Math.sin(x/235)+2.8*Math.sin(x/62);
    const riverside=smoothstep(x,-492,-410)*(1-smoothstep(x,440,520));
    const inlets=.5+.5*Math.sin(x/70+.84);
    return lerp(south,43+5*inlets,riverside)+2.8*Math.sin(x/149);
  }
  function terrain(x, z) {
    const southEdge = bankAt(x, false), northEdge = bankAt(x, true);
    const waterDistance = Math.max(southEdge - z, z - northEdge);
    const hills = hill(x,z,64,910,510,180,126) + hill(x,z,-420,760,305,124,68) +
      hill(x,z,728,1000,365,190,146) + hill(x,z,160,-660,720,270,67) +
      hill(x,z,-740,-390,340,150,47) + hill(x,z,1040,-520,370,250,89);
    const grass = .75 + hills + (.24 * Math.sin(z * .073 + x * .028) + .27 * Math.cos(x * .048 - z * .031)) *
      smoothstep(waterDistance, 8, 24);
    let height = lerp(level - 2.25, grass, smoothstep(waterDistance,-2,11));
    const near = track.nearbyMain(x, z);
    if (near.sample && waterDistance > 5) {
      const p = near.sample;
      const surface = p.pos.y - ((x - p.pos.x) * p.up.x + (z - p.pos.z) * p.up.z) / p.up.y;
      height = lerp(Math.min(surface - .53, height), height, smoothstep(near.dist, 12.5, 24));
    }
    const alt = track.nearestBranch(x, z);
    if (alt) height = lerp(Math.min(height, alt.sample.pos.y - .27), height, smoothstep(alt.dist, alt.sample.hw + 1.1, alt.sample.hw + 4.8));
    if (waterDistance > 22 && z > 236 && x > 255 && x < 646 && z < 520) height = Math.min(height, .68);
    return height;
  }
  function colorAt(x, z, y) {
    const a = .5 + .5 * Math.sin(x * .017 + 1.3 * Math.cos(z * .025));
    const b = .5 + .5 * Math.sin(z * .034 - x * .017);
    const c = green[0].clone().lerp(green[2], a).lerp(green[1], b * .52)
      .lerp(z > 0 ? slope : green[4], smoothstep(y, 7, 118) * .62);
    const bankDiff = Math.min(Math.abs(z - bankAt(x,false)), Math.abs(z - bankAt(x,true)));
    c.lerp(sand, 1 - smoothstep(bankDiff, 2, 19));
    const city = smoothstep(x, 247, 298) * (1 - smoothstep(x, 640, 735)) *
      smoothstep(z, 217, 270) * (1 - smoothstep(z, 510, 565));
    return c.lerp(plaza, city * .92);
  }
  const grass = standard('#ffffff', { vertexColors: true });
  grass.onBeforeCompile = shader => {
    shader.vertexShader = 'varying vec2 terrainXZ;\n' + shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nterrainXZ=position.xz;');
    shader.fragmentShader = 'varying vec2 terrainXZ;\n' + shader.fragmentShader.replace('#include <color_fragment>', `
      #include <color_fragment>
      vec2 q=terrainXZ;
      float detail=1.-smoothstep(.35,2.7,length(fwidth(q)));
      float grain=fract(sin(dot(floor(q*22.),vec2(127.1,311.7)))*43758.5453);
      float tufts=sin(q.x*1.7+cos(q.y*1.92))*cos(q.y*1.42+sin(q.x*1.2));
      float field=.957+.073*sin(q.x*.09+sin(q.y*.075))+.052*cos(q.y*.121-q.x*.095);
      diffuseColor.rgb*=field+detail*(.20*(grain-.5)+.08*tufts);
    `);
  };
  function tile(xa, xb, za, zb, spacing) {
    const n = Math.ceil((xb-xa)/spacing), m = Math.ceil((zb-za)/spacing);
    const pos = [], colors = [], idx = [];
    for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) {
      const x = lerp(xa, xb, i/n), z = lerp(za, zb, j/m), y = terrain(x,z);
      pos.push(x,y,z);
      colors.push(...colorAt(x,z,y));
      if (i < n && j < m) {
        const k = j * (n+1) + i, l = k + n + 1;
        idx.push(k,l,k+1,k+1,l,l+1);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
    g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
    g.setIndex(idx); g.computeVertexNormals();
    return g;
  }
  const xs = [x0,-700,-415,-170,80,300,480,700,1000,x1];
  const zs = [-1150,-340,-100,54,202,278,460,660,1250,1660];
  for (let z = 0; z < zs.length-1; z+=2) for (let x = 0; x < xs.length-1; x+=2) {
    const patches=[];
    for (let j=z; j<Math.min(z+2,zs.length-1); j++) for (let i=x; i<Math.min(x+2,xs.length-1); i++) {
      const core = i === 5 && j === 5;
      const near = i > 0 && i < 8 && j > 1 && j < 7;
      patches.push(tile(xs[i],xs[i+1],zs[j],zs[j+1],core?1.25:near?3.2:20));
    }
    const geometry=patches.length===1?patches[0]:mergeGeometries(patches);
    if (patches.length>1) for (const patch of patches) patch.dispose();
    const mesh=new THREE.Mesh(geometry,grass);
    mesh.receiveShadow=true;
    mesh.userData.noBatch=true;
    root.add(mesh);
  }
  return { terrain, bankAt };
}

export function river(root, track, terrain, bankAt, clock) {
  const { north, level, x0, x1 } = track.data.river;
  const closest=38;
  const g = new THREE.PlaneGeometry(x1-x0,north-closest+24,1,1);
  g.rotateX(-Math.PI/2);
  g.translate((x0+x1)/2,level,(closest+north)/2);
  const material = new THREE.ShaderMaterial({
    fog: true, uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), clock, sun: { value: sunDirection } },
    vertexShader: `
      #include <fog_pars_vertex>
      varying vec3 world;
      void main(){world=position; vec4 mvPosition=modelViewMatrix*vec4(position,1.);
      gl_Position=projectionMatrix*mvPosition;
      #include <fog_vertex>
      }`,
    fragmentShader: `
      #include <fog_pars_fragment>
      varying vec3 world; uniform float clock; uniform vec3 sun;` + noiseGL + `
      void main(){
        vec2 p=world.xz;
        float t=clock*.42;
        float swell=noise(vec2(p.x*.043,p.y*.122)+vec2(-t*.27,t*.06));
        float roll=sin(p.x*.19+p.y*.58+t+swell*4.8);
        float ripple=sin(p.x*.63-p.y*2.65-t*1.6+1.78*sin(p.x*.31+p.y*.13))*.48;
        float crossWave=sin(p.x*.09-p.y*1.39+t*.35+swell*3.8);
        vec3 n=normalize(vec3(.056*roll+.050*ripple,1.,.075*roll+.079*ripple+.054*crossWave));
        vec3 view=normalize(cameraPosition-world);
        float fresnel=pow(1.-max(dot(n,view),0.),3.3);
        float spark=pow(max(0.,dot(reflect(-sun,n),view)),27.);
        float fine=(.5+.5*sin(p.y*3.7+sin(p.x*.96)*1.6+p.x*.16-t*4.));
        fine *= 1.-smoothstep(.65,3.5,length(fwidth(p)));
        vec3 deep=vec3(.028,.18,.20)+vec3(.033,.073,.065)*swell;
        vec3 reflection=vec3(.26,.44,.52)+vec3(.11,.15,.13)*swell;
        vec3 c=mix(deep,reflection,.72*fresnel)+vec3(.16,.20,.18)*fine*.21+vec3(.88,.72,.44)*spark*.58;
        gl_FragColor=vec4(c,1.);
        #include <fog_fragment>
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const water = new THREE.Mesh(g,material); water.userData.noBatch = true; root.add(water);
  const rock = [], coping = [], tiles = [], trail = [], marks = [], rails = [], posts = [];
  const rand = seededRandom(5220);
  const trailBase = (x, edge, side) => Math.max(.16,terrain(x,edge+side*8.5)+.105);
  for (const northBank of [false,true]) {
    const side = northBank ? 1 : -1;
    for (let x = -1310; x < 1430; x += 8) {
      if((x<-465 && x>-580) || (x>520 && x<593))continue;
      const edge = bankAt(x,northBank), yaw = -Math.atan2(bankAt(x+4,northBank)-bankAt(x-4,northBank),8);
      const w = 8.28;
      const walkY=Math.max(.08,terrain(x,edge+side*4.8)+.11);
      const trailY=trailBase(x,edge,side);
      tiles.push(row(x,walkY,edge+side*4.8,w,.16,3.6,yaw,['#bcb3a4','#aba79c','#c2bbae'][Math.floor(rand()*3)]));
      trail.push(row(x,trailY,edge+side*8.5,w,.17,2.55,yaw,northBank?'#6f8d83':'#9c7771'));
      marks.push(row(x,trailY+.091,edge+side*8.5,3.25,.018,.08,yaw));
      coping.push(row(x,.11,edge+side*2.9,w,.26,.43,yaw));
      for (let j = 0; j < 3; j++) {
        const zz = edge+side*(2.6-j*.67);
        rock.push(row(x+(j%2)*.75,-.16-j*.43,zz,w,.43,.92,yaw,
          ['#889592','#9d9b8b','#778987','#aaa393'][Math.floor(rand()*4)]));
      }
      if (x > -730 && x < 730) {
        for (const y of [.51,.86]) rails.push(row(x,y,edge+side*3.,w,.038,.048,yaw));
        for (const dx of [-2,2]) posts.push(row(x+dx,.48,bankAt(x+dx,northBank)+side*3.,.068,.84,.07));
      }
    }
  }
  batch(root,standard('#ffffff'),rock);
  batch(root,standard('#d3c9b7'),coping);
  batch(root,standard('#ffffff'),tiles);
  batch(root,standard('#ffffff'),trail);
  batch(root,standard('#e1dbbb'),marks);
  const iron=standard('#567374',{metalness:.4});
  batch(root,iron,rails); batch(root,iron,posts);
  const bikeMark=canvasTexture(128,128,(ctx)=>{
    ctx.strokeStyle='#ecdcc6';ctx.lineWidth=5;ctx.lineJoin='round';ctx.lineCap='round';
    for(const x of [30,97]){
      ctx.beginPath();ctx.arc(x,83,18,0,Math.PI*2);ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(30,83);ctx.lineTo(51,54);ctx.lineTo(71,83);ctx.closePath();
    ctx.moveTo(51,54);ctx.lineTo(87,57);ctx.lineTo(71,83);
    ctx.moveTo(97,83);ctx.lineTo(84,46);ctx.lineTo(93,43);
    ctx.moveTo(45,51);ctx.lineTo(58,51);ctx.stroke();
  });
  const stencils=[];
  for(const far of [false,true]){
    const side=far?1:-1;
    for(const x of [-392,-57,202,436]){
      const edge=bankAt(x,far);
      stencils.push(row(x,trailBase(x,edge,side)+.10,edge+side*8.5,1.35,1,1.35,side*Math.PI/2));
    }
  }
  batch(root,new THREE.MeshBasicMaterial({map:bikeMark,transparent:true,depthWrite:false}),stencils,
    new THREE.PlaneGeometry(1,1).rotateX(-Math.PI/2));
}
