import * as THREE from 'three';
import { seededRandom, canvasTexture } from './glacierTrack.js';
import { causticMaterial, reefTime } from './reefTrack.js';
import { addRays, addShoals, reefPlants } from './reefLife.js';
import { addLandmarks, addStationWindows } from './reefLandmarks.js';

const UP = new THREE.Vector3(0, 1, 0);
const TAU = Math.PI * 2;
const makeMaterial = (color, extra) => new THREE.MeshStandardMaterial({ color, roughness: .74, ...extra });
const lit = color => new THREE.MeshBasicMaterial({ color });
const p3 = (x, y, z) => new THREE.Vector3(x, y, z);

function instances(parent, geometry, material, placements) {
  const mesh = new THREE.InstancedMesh(geometry, material, placements.length);
  const item = new THREE.Object3D();
  placements.forEach(([p, size, yaw = 0, color, q], i) => {
    item.position.copy(p);
    item.scale.set(...size);
    if (q) item.quaternion.copy(q);
    else item.rotation.set(0, yaw, 0);
    item.updateMatrix();
    mesh.setMatrixAt(i, item.matrix);
    if (color) mesh.setColorAt(i, color);
  });
  parent.add(mesh);
  return mesh;
}

function waterColumn(parent, center) {
  const geometry = new THREE.SphereGeometry(1950, 32, 16);
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, uniforms: { reefTime },
    vertexShader: `
      varying vec3 ray;
      void main() {
        vec4 p = modelMatrix * vec4(position,1.);
        ray = p.xyz - cameraPosition;
        gl_Position = projectionMatrix * viewMatrix * p;
      }`,
    fragmentShader: `
      uniform float reefTime;
      varying vec3 ray;
      void main() {
        vec3 d = normalize(ray);
        float h = max(0.,d.y);
        float bloom = pow(max(0.,dot(d,normalize(vec3(.2,.91,-.3)))),4.);
        vec3 c = mix(vec3(.010,.052,.085),vec3(.065,.37,.42),pow(h,.56));
        vec2 p = d.xz / max(.12,h);
        p *= 5.8;
        float f = sin(p.x*2.3+sin(p.y*2.4+reefTime*.33))*
          cos(p.y*2.16+sin(p.x*1.88-reefTime*.29));
        float r = exp(-8.*abs(f-.57));
        c += vec3(.20,.35,.30)*bloom + vec3(.055,.145,.12)*r*smoothstep(.10,.55,h);
        gl_FragColor = vec4(c,1.);
        #include <colorspace_fragment>
      }`,
  });
  const water = new THREE.Mesh(geometry, material);
  water.position.copy(center);
  water.renderOrder = -10;
  water.userData.noBatch = true;
  parent.add(water);
}

function addSeabed(root, track) {
  const rand = seededRandom(31674);
  const floor = (x,z) => -15.5 + 3.6*Math.sin(x*.009+.4)*Math.cos(z*.013) +
    1.8*Math.sin((x+z)*.031) + .85*Math.sin(x*.069-z*.048);
  const geo = new THREE.PlaneGeometry(1900, 1400, 126, 92).rotateX(-Math.PI/2).translate(280,0,260);
  const positions = geo.attributes.position;
  const vertexColors = [];
  const deep = new THREE.Color('#415f63'), sand = new THREE.Color('#bcb59a');
  const color = new THREE.Color();
  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i), z = positions.getZ(i);
    const y = floor(x,z);
    positions.setY(i,y);
    const bank = .45 + .21*Math.sin(x*.021+Math.cos(z*.031)) + .15*Math.cos(z*.015-x*.007);
    color.copy(deep).lerp(sand,bank+rand()*.11);
    vertexColors.push(color.r,color.g,color.b);
  }
  geo.setAttribute('color',new THREE.Float32BufferAttribute(vertexColors,3));
  geo.computeVertexNormals();
  root.add(new THREE.Mesh(geo, causticMaterial(makeMaterial('#ffffff',{vertexColors:true}), 'sand')));

  const rocks = [], plants = [[],[],[],[]];
  const stoneTints = ['#566463','#3b515b','#7c8b79','#5f686d','#717f7a'].map(c=>new THREE.Color(c));
  const plantTints = [
    ['#eebadf','#ffad91','#f5c2b0'], ['#fff2d3','#f5c5a2','#fff4af'],
    ['#f4bfef','#fdb5bb','#ffcfca'], ['#bebe86','#b2e4a3','#dad994'],
  ].map(list=>list.map(c=>new THREE.Color(c)));
  const rock = (x,y,z,w,h,d) => rocks.push([p3(x,y,z),[w,h,d],rand()*TAU,stoneTints[Math.floor(rand()*stoneTints.length)]]);
  function plant(kind, x, z, bottom, width, height, yaw=rand()*TAU) {
    const c = plantTints[kind][Math.floor(rand()*plantTints[kind].length)];
    plants[kind].push([p3(x,bottom,z),[width,height,width*(.89+rand()*.19)],yaw,c]);
  }
  for (let i=0; i<198; i++) {
    const s=track.sampleAt(rand()), side=rand()<.5?-1:1;
    const p=track.surf(s,side*(17+rand()*Math.min(122,37+i*.8)));
    const w=1.6+rand()*6.4;
    if (track.nearest(p).dist<w+13) continue;
    rock(p.x,floor(p.x,p.z)+w*.11,p.z,w,w*(.33+rand()*.52),w*(.63+rand()*.48));
  }

  // Offset one bank from the other along the S so each bend reveals a different reef.
  const beds = [
    [.022,-1,23],[.061,-1,22],[.093,-1,21],[.128,1,26],[.168,1,21],
    [.256,-1,20],[.318,-1,23],[.381,-1,23],[.399,1,25],[.434,-1,22],
    [.456,1,23],[.470,-1,22],[.487,-1,21],[.508,1,20],[.526,1,20],
    [.539,-1,20],[.553,1,23],[.574,1,20],[.591,-1,20],[.606,1,20],
    [.623,-1,21],[.645,1,24],[.863,1,24],[.904,-1,22],[.956,1,23],[.985,-1,21],
  ];
  for (const [t, side, offset] of beds) {
    const s=track.sampleAt(t), near=track.surf(s,side*offset);
    const facing=Math.atan2(s.tan.x,s.tan.z);
    for (let j=0;j<6;j++) {
      const p=near.clone().addScaledVector(s.tan,(j-2.5)*5.4+(rand()-.5)*4)
        .addScaledVector(s.right,side*((j%3)*3.3+rand()*3.6));
      const y=floor(p.x,p.z), w=3.7+rand()*3.4;
      if (track.nearest(p).dist < w+12.5) continue;
      const rise=Math.max(7,s.pos.y-y)*(.87+rand()*.21);
      rock(p.x,y+rise*.27,p.z,w*1.32,rise*.68,w*1.25);
      rock(p.x,y+rise*.72,p.z+1.2,w*.86,rise*.38,w*.73);
      const top=y+rise*1.04;
      const scale=2.2+rand()*2.2;
      const a=rand()*TAU;
      plant(0,p.x, p.z, top-.55,scale,scale*(1+rand()*.44),facing+(rand()-.5)*1.67);
      plant(1,p.x+Math.cos(a)*2.9,p.z+Math.sin(a)*2.9,top-.8,1.6+rand()*1.2,2.2+rand()*1.34);
      if (j%2===0) plant(2,p.x-Math.cos(a)*2.4,p.z-Math.sin(a)*2.4,top-.55,1.45+rand()*1.05,2.6+rand()*1.5);
      const q=p.clone().addScaledVector(s.right,side*(6+rand()*3));
      plant(3,q.x,q.z,floor(q.x,q.z),3.6+rand()*3.2,15+rand()*11);
      if ((j+1)%3===0) plant(3,p.x-Math.sin(a)*2,p.z-Math.cos(a)*2,top-1.9,2.3,5.1+rand()*2.5);
    }
  }

  const stone = new THREE.IcosahedronGeometry(1,1);
  const verts=stone.attributes.position, stoneColor=[];
  for (let i=0;i<verts.count;i++) {
    const x=verts.getX(i),y=verts.getY(i),z=verts.getZ(i);
    const r=1+.125*Math.sin(x*12+y*17+z*6)+.10*Math.cos(x*6+z*11);
    verts.setXYZ(i,x*r,Math.max(-.74,y*r),z*r);
    const shade=.73+.21*Math.sin(y*5+x*4)*Math.cos(z*5)+.13*y;
    stoneColor.push(shade,shade,shade*.98);
  }
  stone.setAttribute('color',new THREE.Float32BufferAttribute(stoneColor,3));
  stone.computeVertexNormals();
  instances(root,stone,makeMaterial('#ffffff',{vertexColors:true}),rocks);
  reefPlants().forEach(([geometry,material],i)=>instances(root,geometry,material,plants[i]));
  return floor;
}
function addCity(root, track, floor) {
  const metal = makeMaterial('#758576',{metalness:.35}), dark = makeMaterial('#254351',{metalness:.5});
  const glass = makeMaterial('#648d9a',{metalness:.32,roughness:.34,emissive:'#407c88',emissiveIntensity:.75});
  const white = lit('#a6e3d1'), amber = lit('#e4b389');
  const base = [], ring = [], caps = [], windows = [], braces = [], spires = [], bands = [];
  const city = [[.319,38,20,8],[.344,66,34,17],[.368,35,19,11],[.400,47,28,22],[.425,35,16,7],
    [.398,104,28,19],[.360,114,29,15],[.309,98,23,10],
    [.896,-43,25,16],[.94,-40,18,8],[.037,39,20,12],[.104,51,23,14]];
  const tint = new THREE.Color();
  for (const [t,lat,r,podium] of city) {
    const s = track.sampleAt(t), p = track.surf(s,lat);
    const bottom = floor(p.x,p.z)-.3, y = bottom+podium+r*.26;
    base.push([p3(p.x,(bottom+y)/2,p.z),[r*1.04,y-bottom,r*1.04]]);
    ring.push([p3(p.x,y,p.z),[r*1.025,1.32,r*1.025]]);
    caps.push([p3(p.x,y+.40,p.z),[r,r*.51,r],.2]);
    bands.push([p3(p.x,y-2.4,p.z),[r*1.043,.24,r*1.043]]);
    for (let k=0;k<32;k++) {
      const a=k*TAU/32;
      windows.push([p3(p.x+Math.cos(a)*r*1.045,y-1,p.z+Math.sin(a)*r*1.045),
        [r*.100,.74,.16],-a+Math.PI/2,tint.clone().set(k%6===0 ? '#f4ae6c' : '#b8e5df')]);
      if (k%3!==1) windows.push([p3(p.x+Math.cos(a)*r*1.045,y-4,p.z+Math.sin(a)*r*1.045),
        [r*.058,.43,.16],-a+Math.PI/2,tint.clone().set('#76afb1')]);
    }
    for (const a of [0,Math.PI/3,2*Math.PI/3]) {
      const q=new THREE.Quaternion().setFromAxisAngle(UP,a);
      braces.push([p3(p.x,y+.4,p.z),[r*1.005,r*.515,r],0,null,q]);
    }
    if (r>23) spires.push([p3(p.x,y+r*.51+1.7,p.z),[.48,4.4,.48]]);
  }
  const cyl = new THREE.CylinderGeometry(1,1,1,32);
  instances(root,cyl,dark,base);
  instances(root,cyl,metal,ring);
  instances(root,cyl,white,bands);
  instances(root,new THREE.SphereGeometry(1,24,12,0,TAU,0,Math.PI/2),glass,caps);
  instances(root,new THREE.TorusGeometry(1,.009,5,40,Math.PI),dark,braces);
  instances(root,new THREE.BoxGeometry(1,1,1),white,windows);
  instances(root,cyl,amber,spires);

  const pipes = [], joints = [];
  for (let i=0;i<5;i++) {
    const a=base[i][0], b=base[(i+1)%5][0];
    const d=b.clone().sub(a);
    const q=new THREE.Quaternion().setFromUnitVectors(UP,d.clone().normalize());
    const mid=a.clone().lerp(b,.5);
    pipes.push([mid,[2.1,d.length(),2.1],0,null,q]);
    for (const k of [.25,.5,.75]) joints.push([a.clone().lerp(b,k),[2.25,.45,2.25],0,null,q]);
  }
  instances(root,cyl,dark,pipes);
  instances(root,cyl,metal,joints);
}

function foundations(root, track, floor) {
  const concrete = makeMaterial('#41565e'), braces = [], piles = [];
  for (let i=0;i<track.sampleCount;i+=24) {
    const s = track.S(i), yaw = Math.atan2(-s.tan.x,-s.tan.z);
    const y = s.pos.y-2.4;
    braces.push([p3(s.pos.x,y,s.pos.z),[20.8,1.1,3.5],yaw]);
    for (const offset of [-8.9,8.9]) {
      const p=track.surf(s,offset), bottom=floor(p.x,p.z)-1;
      piles.push([p3(p.x,(bottom+y)/2,p.z),[1.7,y-bottom,2.0],yaw]);
    }
  }
  const box = new THREE.BoxGeometry(1,1,1);
  instances(root,box,concrete,braces);
  instances(root,box,concrete,piles);
}

function tunnel(root, track) {
  const { data, S, indexAt, spanList, strip, sampleCount:N } = track;
  const base = data.districts.base.map(indexAt);
  const metal = makeMaterial('#4b6f77',{metalness:.30,roughness:.42,emissive:'#234950',emissiveIntensity:.28});
  const strong = makeMaterial('#7b9b9c',{metalness:.44,roughness:.39,emissive:'#2f545d',emissiveIntensity:.30});
  const panels = makeMaterial('#3a525c',{metalness:.19,roughness:.64,emissive:'#303d40',emissiveIntensity:.64});
  panels.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec2 reefHull;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>','#include <begin_vertex>\nreefHull=uv;');
    shader.fragmentShader='varying vec2 reefHull;\n'+shader.fragmentShader.replace(
      '#include <emissivemap_fragment>',`#include <emissivemap_fragment>
      float trim = min(reefHull.x,1.-reefHull.x);
      float line = smoothstep(.036,.041,trim)*(1.-smoothstep(.050,.054,trim));
      float narrow = smoothstep(.222,.229,trim)*(1.-smoothstep(.235,.24,trim));
      float seam = smoothstep(.018,.025,fract(reefHull.y/12.));
      totalEmissiveRadiance *= .59+.66*seam;
      totalEmissiveRadiance += vec3(.19,.10,.042)*line*(.5+.5*seam);
      totalEmissiveRadiance += vec3(.056,.124,.13)*narrow*seam;
      `);
  };
  panels.customProgramCacheKey=()=> 'reef-station-panels';
  const seam = makeMaterial('#122c3b',{metalness:.35});
  const biolight = lit('#80e7de'), cold = lit('#599aac'), amber = lit('#e5a968');
  const archProfile = (s, count) => Array.from({length:count+1},(_,i) => {
    const a = Math.PI*i/count;
    return [(s.hw+2.05)*Math.cos(a),1.13+8.65*Math.sin(a)];
  });
  const glass = new THREE.MeshStandardMaterial({ color:'#59b8cd', metalness:.23, roughness:.21,
    transparent:true, opacity:.15, depthWrite:false, side:THREE.DoubleSide, emissive:'#194e60',emissiveIntensity:.32 });
  glass.forceSinglePass=true;
  glass.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec2 reefPanel;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>','#include <begin_vertex>\nreefPanel=uv;');
    shader.fragmentShader='varying vec2 reefPanel;\n'+shader.fragmentShader.replace(
      '#include <color_fragment>',`#include <color_fragment>
      float pane = min(reefPanel.x,1.-reefPanel.x);
      float seams = 1.-smoothstep(.008,.027,abs(fract(reefPanel.x*6.+.5)-.5));
      float reflection = pow(.5+.5*sin(reefPanel.x*21.+reefPanel.y*.016),7.);
      diffuseColor.a = .065 + .17*seams + .15*reflection + .11*(1.-smoothstep(.05,.23,pane));
      diffuseColor.rgb += vec3(.036,.12,.15)*(seams+reflection);
      `);
  };
  glass.customProgramCacheKey=()=> 'reef-pressure-glass';
  strip(spanList(base[1],N+base[0],3),s=>archProfile(s,14),glass,{parent:root,chunk:25});
  strip(spanList(...base,3),s=>archProfile(s,16),panels,{parent:root,chunk:24});
  const ribs=[], collars=[], station=[], luminaires=[], circuits=[], guards=[], vents=[];
  const orientation = new THREE.Matrix4();
  const frame = s => new THREE.Quaternion().setFromRotationMatrix(
    orientation.makeBasis(s.rightB,s.up,s.tan3.clone().negate()));
  for (let i=0;i<N;i+=11) {
    const s=S(i), inBase=i>=base[0]&&i<=base[1], q=frame(s);
    const thick = i%55===0;
    const y=track.surf(s,0,1.13);
    if (inBase) station.push([y,[s.hw+1.73,8.46,1.59],0,null,q]);
    else (thick?collars:ribs).push([y,[s.hw+2.13,8.72,thick?1.45:.82],0,null,q]);
    if (i%22===0 || inBase) {
      for (const side of [-1,1]) {
        const p=track.surf(s,side*(s.hw+.92),2.50);
        luminaires.push([p,[.23,.20,2.65],0,null,q]);
        guards.push([track.surf(s,side*(s.hw+1.80),1.85),[.20,1.48,.28],0,null,q]);
        if (inBase) vents.push([track.surf(s,side*5.35,7.95),[2.12,.33,6.9],0,null,q]);
      }
    }
    if (inBase || thick) {
      circuits.push([track.surf(s,0,inBase?8.47:9.42),[inBase?6.1:3.4,.22,.49],0,null,q]);
    }
  }
  for (const i of base) {
    const s=S(i), q=frame(s);
    for (const d of [-2,0,2]) collars.push([s.pos.clone().addScaledVector(s.tan,d).addScaledVector(s.up,1.13),
      [s.hw+2.22,8.8,1.64],0,null,q]);
  }
  const box = new THREE.BoxGeometry(1,1,1);
  instances(root,new THREE.TorusGeometry(1,.022,5,22,Math.PI),metal,ribs);
  instances(root,new THREE.TorusGeometry(1,.045,6,26,Math.PI),strong,collars);
  instances(root,new THREE.TorusGeometry(1,.033,6,26,Math.PI),strong,station);
  instances(root,box,biolight,luminaires);
  instances(root,box,cold,circuits);
  instances(root,box,seam,guards);
  instances(root,box,strong,vents);
  const all=spanList(0,N,4);
  for (const side of [-1,1]) {
    strip(all,s=>[[side*(s.hw+1.60),1.58],[side*(s.hw+1.65),1.78],
      [side*(s.hw+1.90),1.78],[side*(s.hw+1.96),1.58]],metal,{parent:root,chunk:32,flip:side<0});
    strip(all,s=>[[side*(s.hw+1.58),1.60],[side*(s.hw+1.58),1.67]],cold,{parent:root,chunk:42,flip:side<0});
    const baseSpan=spanList(...base,3);
    strip(baseSpan,s=>[[side*7.15,7.56],[side*6.90,7.56]],amber,{parent:root,chunk:40,flip:side<0});
  }
}

function addSigns(root, track) {
  const boxGeo = new THREE.BoxGeometry(1,1,1);
  const steel=makeMaterial('#284651',{metalness:.45});
  const white=lit('#d5e9e4'), red=lit('#fc5b5e'), dark=lit('#2c4149');
  const lights=[];
  const faces=new Map();
  function box(group,x,y,z,sx,sy,sz,mat) {
    const mesh=new THREE.Mesh(boxGeo,mat);
    mesh.position.set(x,y,z); mesh.scale.set(sx,sy,sz);
    group.add(mesh);
    return mesh;
  }
  function sign(t,lat,y,width,height,title,subtitle,accent='#74e7d7',type='district') {
    const s=track.sampleAt(t);
    const group=new THREE.Group();
    group.position.copy(track.surf(s,lat,y));
    group.rotation.y=Math.atan2(-s.tan.x,-s.tan.z);
    root.add(group);
    box(group,0,0,0,width+.26,height+.22,.32,steel);
    const key=[type,title,subtitle,accent].join('|');
    if(!faces.has(key)) {
      const tex=canvasTexture(1024,256,(g,w,h)=>{
        g.fillStyle=type==='distance'?'#f5d9a4':'#0b202c'; g.fillRect(0,0,w,h);
        g.textAlign='center'; g.textBaseline='middle';
        if(type==='distance') {
          g.strokeStyle='#4f443d'; g.lineWidth=12; g.strokeRect(19,16,w-38,h-32);
          g.fillStyle='#111a22'; g.font='900 184px Arial, sans-serif';
          g.fillText(title,455,126,640);
          g.font='bold 84px Arial, sans-serif'; g.fillText('m',808,157);
        } else if(type==='chevron') {
          const dir=title==='right'?1:-1;
          g.strokeStyle=accent; g.lineWidth=37; g.lineJoin='round';
          for(const x of [243,512,781]) {
            g.beginPath(); g.moveTo(x-dir*91,39); g.lineTo(x+dir*80,128); g.lineTo(x-dir*91,217); g.stroke();
          }
        } else {
          g.fillStyle=accent; g.fillRect(0,0,w,9); g.fillRect(0,0,23,h);
          g.font=`bold ${type==='lane'?114:89}px Malgun Gothic, sans-serif`;
          g.fillStyle='#e6f5f1'; g.fillText(title,w/2,98,w-88);
          g.font='bold 47px Malgun Gothic, sans-serif'; g.fillStyle=accent;
          g.fillText(subtitle,w/2,193,w-97);
        }
      });
      faces.set(key,new THREE.MeshBasicMaterial({map:tex}));
    }
    const face=new THREE.Mesh(new THREE.PlaneGeometry(width,height),faces.get(key));
    face.position.z=.171;
    group.add(face);
    return group;
  }
  const gantry=sign(0,0,6.1,12.6,2.03,'산호 해저 터널','REEF CIRCUIT   /   DEEP CITY');
  box(gantry,0,1.22,0,20.4,.26,.47,steel);
  for (const side of [-1,1]) {
    box(gantry,side*9.92,-3.15,0,.3,6.3,.38,steel);
    box(gantry,side*9.92,-.41,.21,.18,1.26,.11,white);
  }
  for (let i=0;i<5;i++) lights.push(box(gantry,(i-2)*.64,-1.48,.18,.38,.30,.25,dark));
  sign(track.data.belts[0].t0-53/track.length,-3.8,4.40,10.2,1.74,'←  해류 레인','왼쪽에서 가속','#87ffdc','lane');
  sign(track.data.belts[0].t1-54/track.length,-3.95,4.25,10.1,1.74,'해류 끝  →','차선 복귀 · 앞 우회전','#ffd49f','lane');
  sign(.293,0,5.3,10.8,1.82,'돔 광장','DOME DISTRICT');
  sign(track.data.districts.canyon,0,4.72,10.2,1.84,'산호 협곡','우 → 좌 → 우','#f8ad9b');
  sign(track.data.districts.base[0]+.012,0,4.90,11.1,1.87,'우측 헤어핀  →','해저 기지','#ffc18a');
  for (const {corner,metres,t,side} of track.data.braking) {
    const s=track.sampleAt(t);
    const edges=corner==='T9'?[side]:[side,-side];
    for(const edge of edges) {
      const frame=sign(t,edge*(s.hw+.76),2.31,3.24,1.29,`${metres}`,'','#f5d9a4','distance');
      const approach=track.sampleAt(t-43/track.length).pos;
      frame.rotation.y=Math.atan2(approach.x-frame.position.x,approach.z-frame.position.z);
      box(frame,0,-1.09,0,.17,1.85,.18,steel);
    }
  }
  for (const c of track.data.corners.filter(c=>!['T2','T10'].includes(c.id))) {
    const decisive=['T1','T4','T5','T6','T7','T8','T9'].includes(c.id);
    for (const k of decisive?[-.36,.12,.51,.85]:[.16,.67]) {
      const t=THREE.MathUtils.lerp(c.t0,c.t1,k), s=track.sampleAt(t);
      const board=sign(t,-c.side*(s.hw+.88),2.22,decisive?3.95:3.00,decisive?1.16:.88,
        c.side>0?'right':'left','',decisive?'#ffd09a':'#a5d9d6','chevron');
      const approach=track.sampleAt(t-(k<0?65:40)/track.length).pos;
      board.rotation.y=Math.atan2(approach.x-board.position.x,approach.z-board.position.z);
    }
  }
  return count => lights.forEach((m,i) => {m.material=i<count?red:dark;});
}

function shafts(root, track) {
  const material=new THREE.ShaderMaterial({
    transparent:true, depthWrite:false, side:THREE.DoubleSide, blending:THREE.AdditiveBlending,
    uniforms:{reefTime},
    vertexShader:`varying vec2 q; varying float viewDepth;
      void main(){q=uv;vec4 p=modelViewMatrix*vec4(position,1.);viewDepth=-p.z;gl_Position=projectionMatrix*p;}`,
    fragmentShader:`uniform float reefTime;varying vec2 q;varying float viewDepth;
      void main() {
        float edge=pow(max(0.,1.-abs(q.x*2.-1.)),2.6);
        float beam=edge*smoothstep(0.,.46,q.y)*(1.-smoothstep(.80,1.,q.y));
        beam*=.42+.3*sin(q.x*14.+q.y*4.+reefTime*.48)+.28*sin(q.x*31.-q.y*7.-reefTime*.39);
        gl_FragColor=vec4(.28,.85,.83,beam*.24*exp(-viewDepth*.0038));
      }`,
  });
  const positions = [], uvs = [];
  const vertex = new THREE.Vector3();
  const beam = new THREE.PlaneGeometry(27,104).toNonIndexed();
  for (const [t,lat] of [[.037,27],[.126,-25],[.218,31],[.338,28],[.418,31],[.510,-21],[.588,27],[.667,-28],[.925,30]]) {
    const s=track.sampleAt(t), p=track.surf(s,lat);
    for (const a of [.7,2.27]) {
      const rotation = new THREE.Euler(.19,a,-.15);
      for (let i=0; i<beam.attributes.position.count; i++) {
        vertex.fromBufferAttribute(beam.attributes.position,i).applyEuler(rotation);
        positions.push(vertex.x+p.x,vertex.y+40,vertex.z+p.z);
        uvs.push(beam.attributes.uv.getX(i),beam.attributes.uv.getY(i));
      }
    }
  }
  beam.dispose();
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));
  const rays = new THREE.Mesh(geometry,material);
  rays.renderOrder=3;
  root.add(rays);
}

export function buildScenery(track, scene) {
  const root=new THREE.Group();
  root.name='Reef · Deep City';
  scene.add(root);
  const fog='#245b70';
  scene.background=new THREE.Color(fog);
  scene.fog=new THREE.FogExp2(fog,.00305);
  scene.traverse(o=>{
    if (o.isHemisphereLight) {
      o.color.set('#d3fff8'); o.groundColor.set('#4e607f'); o.intensity=1.45;
    } else if (o.isDirectionalLight) {
      o.color.set('#c7f0ec'); o.intensity=1.65;
    }
  });
  waterColumn(root,p3(275,20,270));
  const floor=addSeabed(root,track);
  addCity(root,track,floor);
  foundations(root,track,floor);
  tunnel(root,track);
  addStationWindows(root,track);
  const drift=addLandmarks(root,track,floor);
  shafts(root,track);
  const swim=addShoals(root,track);
  const glide=addRays(root,track);
  const setLights=addSigns(root,track);
  const plankton = addPlankton(root,track);
  return {
    colliders:[], collidersNear:()=>[], addCollider(){},
    collideCar(car) { track.current?.apply(car); },
    animate(time=0) {
      reefTime.value=time;
      swim(time);
      glide(time);
      drift(time);
      plankton.position.y=.65*Math.sin(time*.24);
      const race=globalThis.game?.race;
      setLights(race?.phase==='countdown'?race.lights:0);
    },
  };
}

function addPlankton(root, track) {
  const rand=seededRandom(445);
  const positions=[];
  for (let i=0;i<980;i++) {
    const t=rand(), s=track.sampleAt(t);
    const p=track.surf(s,(rand()<.5?-1:1)*(13+rand()*74),-6+rand()*36);
    positions.push(p.x,p.y,p.z);
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  const texture=canvasTexture(32,32,(g,w,h)=>{
    const grad=g.createRadialGradient(w/2,h/2,0,w/2,h/2,w/2);
    grad.addColorStop(0,'rgba(224,255,240,0.9)');
    grad.addColorStop(.25,'rgba(157,231,215,0.48)');
    grad.addColorStop(1,'rgba(127,200,194,0)');
    g.fillStyle=grad;g.fillRect(0,0,w,h);
  });
  const points=new THREE.Points(geo,new THREE.PointsMaterial({map:texture,size:.29,transparent:true,
    depthWrite:false,opacity:.70,color:'#8bd0ce'}));
  points.renderOrder=2;
  root.add(points);
  return points;
}
