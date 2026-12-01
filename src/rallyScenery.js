import * as THREE from 'three';
import { canvasTexture, seededRandom } from './glacierTrack.js';
import { fieldAt, fieldPoint, fields, creekLine } from './rallyTerrain.js';
import { rallyDust } from './rallyDust.js';
import { leafMaterial, leafSpray } from './rallyFoliage.js';
import { rallyRailway } from './rallyRailway.js';

const { lerp, smoothstep } = THREE.MathUtils;
const V = (...xyz) => new THREE.Vector3(...xyz);
const up = V(0, 1, 0);
const tau = Math.PI * 2;

function setupLight(scene) {
  const sun = V(-.65, .47, .58).normalize();
  scene.background = new THREE.Color('#d0b39a');
  scene.fog = new THREE.FogExp2('#c8b2a1', .00073);
  for (const light of scene.children) {
    if (light.isHemisphereLight) {
      light.color.set('#e9efff');
      light.groundColor.set('#b69365');
      light.intensity = 1.7;
    } else if (light.isDirectionalLight) {
      light.color.set('#ffdfa8');
      light.intensity = 2.18;
      light.position.copy(sun).multiplyScalar(230);
    }
  }
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1810, 32, 18), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: {
      sunlight: { value: sun }, zenith: { value: new THREE.Color('#507fac') },
      horizon: { value: new THREE.Color('#d9bba0') }, lit: { value: new THREE.Color('#ffe3b3') },
    },
    vertexShader: `varying vec3 localDir;
      void main() { localDir = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `varying vec3 localDir;
      uniform vec3 sunlight, zenith, horizon, lit;
      float hashCloud(vec2 p) { return fract(sin(dot(p,vec2(127.1,318.9)))*43185.9); }
      float billow(vec2 p){
        vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
        return mix(mix(hashCloud(i),hashCloud(i+vec2(1.,0.)),f.x),
          mix(hashCloud(i+vec2(0.,1.)),hashCloud(i+vec2(1.,1.)),f.x),f.y);
      }
      void main() {
        vec3 d = normalize(localDir);
        float rise = max(d.y, 0.), sd = max(dot(d,sunlight),0.);
        vec3 c = mix(horizon,zenith,pow(smoothstep(0.,.84,rise),.55));
        c = mix(c,lit,.24*pow(sd,8.)+.43*pow(sd,54.));
        vec2 p = (d.xz / max(.10,rise+.07))*vec2(.93,2.53) + vec2(8.3,5.2);
        float n = .56*billow(p)+.27*billow(p*2.1+6.1)+.12*billow(p*4.3+1.8)+.05*billow(p*8.7);
        float mask = smoothstep(.52,.72,n)*smoothstep(.035,.11,rise)*(1.-smoothstep(.56,.94,rise));
        c = mix(c,mix(horizon,lit,.40+sd*.29),mask*.68);
        gl_FragColor = vec4(mix(c,lit,smoothstep(.99957,.99974,sd)),1.);
        #include <colorspace_fragment>
      }`,
  }));
  sky.userData.noBatch = true;
  sky.renderOrder = -5;
  scene.add(sky);
}

function distantHills(group) {
  const floor = new THREE.Mesh(new THREE.CircleGeometry(1775, 96),
    new THREE.MeshStandardMaterial({ color:'#a99b78', roughness:1 }));
  floor.rotation.x = -Math.PI/2;
  floor.position.y = -70;
  group.add(floor);
  const bands=[
    { radius:1030, width:330, height:237, phase:.8, rock:'#947861', grass:'#8e8a5d' },
    { radius:1375, width:315, height:278, phase:3.4, rock:'#a28675', grass:'#a09278' },
  ];
  for(const {radius,width,height,phase,rock,grass} of bands) {
    const p=[], c=[], indices=[], count=180, steps=9;
    const stone=new THREE.Color(rock), meadow=new THREE.Color(grass), color=new THREE.Color();
    for(let row=0;row<=steps;row++) for(let i=0;i<=count;i++) {
      const f=row/steps, a=i/count*tau;
      const crest=.57+.17*Math.sin(a*3+phase)+.14*Math.cos(a*7+phase*2)+.09*Math.sin(a*17+phase);
      const fold=(1-Math.abs(f-.56)/.56)**1.7;
      const bump=1+.09*Math.sin(a*8.0+phase)+.04*Math.sin(a*20-1.4);
      const r=(radius+width*(f-.39))*bump;
      p.push(r*Math.cos(a),-16+height*crest*fold,r*Math.sin(a));
      color.copy(meadow).lerp(stone,smoothstep(f,.14,.84)*(.67+.25*Math.sin(a*9+phase)));
      c.push(color.r,color.g,color.b);
      if(row<steps&&i<count) {
        const k=row*(count+1)+i, n=k+count+1;
        indices.push(k,k+1,n,k+1,n+1,n);
      }
    }
    const geo=new THREE.BufferGeometry();
    geo.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
    geo.setAttribute('color',new THREE.Float32BufferAttribute(c,3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    const mesh=new THREE.Mesh(geo,new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,roughness:1}));
    group.add(mesh);
  }
}

function geometryBuilder() {
  const prim = {
    box: new THREE.BoxGeometry(),
    rock: new THREE.IcosahedronGeometry(1, 0),
    lobe: new THREE.IcosahedronGeometry(1, 1),
    post: new THREE.CylinderGeometry(.30, .5, 1, 6),
    cylinder: new THREE.CylinderGeometry(.5, .5, 1, 12),
    tube: new THREE.CylinderGeometry(.46, .50, 1, 20),
    tuft: tuftGeometry(),
    leaves: leafSpray(3),
  };
  const meshes = new Map();
  const mat = new THREE.MeshStandardMaterial({ roughness: .91 });
  const foliage = leafMaterial(), distantLeaves = leafSpray(2);
  const quat = new THREE.Quaternion(), matrix = new THREE.Matrix4();
  function shape(type, where, scale, color, angle = 0, q = null) {
    const span = type === 'lobe' ? 161 : 245;
    const key = [type, Math.floor(where.x / span), Math.floor(where.z / span)].join('/');
    if (!meshes.has(key)) meshes.set(key, { type, values: [] });
    meshes.get(key).values.push({ where, scale, color, q: q || quat.setFromAxisAngle(up, angle).clone() });
  }
  function bar(a, b, width, color, type = 'box', depth = width) {
    const diff = b.clone().sub(a);
    const q = new THREE.Quaternion().setFromUnitVectors(up, diff.clone().normalize());
    shape(type, a.clone().lerp(b, .5), V(width, diff.length(), depth), color, 0, q);
  }
  function addTo(group) {
    function makeBatch(geometry, values, center, material = mat) {
      const batch = new THREE.InstancedMesh(geometry, material, values.length);
      const rgb = new THREE.Color();
      const local = new THREE.Vector3();
      values.forEach(({ where, scale, color, q }, i) => {
        batch.setMatrixAt(i, matrix.compose(local.subVectors(where, center), q, scale));
        batch.setColorAt(i, rgb.set(color));
      });
      batch.receiveShadow = true;
      batch.computeBoundingSphere();
      return batch;
    }
    for (const { type, values } of meshes.values()) {
      if (type === 'leaves' || (type === 'lobe' && values.length > 10)) {
        const lod = new THREE.LOD();
        const leafy = type === 'leaves', material = leafy ? foliage : mat;
        for (const value of values) lod.position.add(value.where);
        lod.position.divideScalar(values.length);
        lod.addLevel(makeBatch(prim[type], values, lod.position, material), 0);
        lod.addLevel(makeBatch(leafy ? distantLeaves : prim.rock, values, lod.position, material), 315, .1);
        group.add(lod);
      } else {
        group.add(makeBatch(prim[type], values, new THREE.Vector3()));
      }
    }
  }
  return { prim, shape, bar, addTo };
}

function tuftGeometry() {
  const coords=[], normals=[];
  for(let i=0;i<9;i++) {
    const a=i*2.399, r=.16+(i%4)*.079, dx=Math.cos(a), dz=Math.sin(a);
    const h=.40+(i*7%9)*.061, half=.048+(i%3)*.012;
    const base=[dx*r*.32-dz*half,0,dz*r*.32+dx*half];
    const other=[dx*r*.32+dz*half,0,dz*r*.32-dx*half];
    const turn=[dx*r*.69,h*.53,dz*r*.69];
    const tip=[dx*r*1.63,h,dz*r*1.63];
    coords.push(...base,...other,...turn,...turn,...other,...tip,...other,...base,...turn,...other,...turn,...tip);
    for(let j=0;j<12;j++) normals.push(-dx*.21,.92,-dz*.21);
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(coords,3));
  geometry.setAttribute('normal',new THREE.Float32BufferAttribute(normals,3));
  return geometry;
}

function board(group, width, height, make) {
  const tex = canvasTexture(640, Math.max(88, Math.round(640 * height / width)), make);
  tex.anisotropy = 8;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide }));
  group.add(mesh);
  return mesh;
}
function face(mesh, at, toward) {
  mesh.position.copy(at);
  mesh.lookAt(at.clone().add(toward));
}
function paintText(ctx, value, x, y, font, color) {
  ctx.fillStyle = color;
  ctx.font = font;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(value, x, y);
}

function farm(track, model, x, z, yaw, style, size = 1) {
  const { shape, bar } = model, cos = Math.cos(yaw), sin = Math.sin(yaw), y = track.heightAt(x, z);
  const pos = (u, h, v) => V(x + (u * cos + v * sin) * size, y + h * size, z + (v * cos - u * sin) * size);
  const box = (u, h, v, w, ht, d, col) => shape('box', pos(u,h,v), V(w*size,ht*size,d*size), col, yaw);
  const line = (a,b,w,c,type='box') => bar(pos(...a),pos(...b),w*size,c,type);
  const parts = style === 'red' ? ['#853d2c', '#593832', '#d2b397'] : style === 'shed' ?
    ['#78634c', '#837d68', '#b68c5d'] : ['#c2a77e', '#875846', '#e0c6a2'];
  const [wall, roof, trim] = parts, half = style === 'shed' ? 8 : 11, depth = 6.3, height = style === 'shed' ? 4 : 6.3;
  box(0, -.50, 0, half*2 + .7, 2.4, depth*2 + .7, '#8a7563');
  box(0, height / 2, 0, half*2, height, depth*2, wall);
  const pitch = style === 'red' ? .54 : .36;
  for (const side of [-1, 1]) {
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(side*pitch, yaw, 0, 'YXZ'));
    shape('box', pos(0, height + 1.36, side * 3.48), V((half*2+1.4)*size,.23*size,7.94*size), roof, 0, q);
    for (let j = -half; j <= half; j += 1.23) {
      const col = (Math.round(j*3) % 4 === 0) ? '#99907d' : roof;
      line([j,height+3.32,.04],[j,height-.43,side*7.14],.052,col);
    }
    box(0, height * .52, side*(depth+.018), 7.1, height*.76, .25, trim);
    box(0, height * .52, side*(depth+.18), 6.65, height*.70, .15, '#4a3d32');
    line([-3.15,height*.20,side*(depth+.31)],[-.12,height*.87,side*(depth+.31)],.14,trim);
    line([.12,height*.87,side*(depth+.31)],[3.15,height*.20,side*(depth+.31)],.14,trim);
    for (const u of [-half + 2.7, half - 2.7]) {
      box(u, height*.70, side*(depth+.14), 2.1, 1.59, .23, trim);
      box(u, height*.70, side*(depth+.28), 1.86, 1.28, .08, '#3d4640');
      box(u, height*.70, side*(depth+.34), .072, 1.28, .05, trim);
      box(u, height*.70, side*(depth+.34), 1.86, .072, .05, trim);
    }
    for (let u = -half+.36; u < half; u += .63) {
      if (Math.abs(u) >= 3.7) box(u,height*.30,side*(depth+.04),.037,height*.59,.07,'#735441');
    }
  }
  for (const side of [-1,1]) {
    for (let v=-5.9; v<6; v+=.49) {
      const h = 3.12 * (1 - Math.abs(v) / 6.5);
      box(side * (half-.06), height+h/2-.06, v, .26, h+.2, .54, wall);
    }
    box(side*half, .21, 0, .24,.40,depth*2.08,'#8b7861');
  }
  if (style !== 'shed') for (let i=0; i < (style === 'red' ? 2 : 1); i++) {
    const u = half+4.6+i*4.85, c = pos(u,4.6,-2.1);
    shape('tube', c, V(4.6*size,10.7*size,4.6*size), '#9e9c82');
    shape('lobe', pos(u,9.93,-2.1), V(2.23*size,1.47*size,2.23*size), '#776d57');
    for (const h of [1.9, 3.7, 5.5, 7.3, 9.1]) shape('cylinder', pos(u,h,-2.1), V(4.7*size,.11*size,4.7*size), '#6e6b57');
  }
}

function fence(track, model, points, color, double = true) {
  let previous;
  for (const [x, z] of points) {
    const p = V(x, track.heightAt(x,z), z);
    model.bar(p.clone().addScaledVector(up,-.20), p.clone().addScaledVector(up,1.41), .20, color, 'post');
    if (previous) for (const h of (double ? [.45, 1.10] : [.91])) {
      model.bar(previous.clone().addScaledVector(up,h), p.clone().addScaledVector(up,h), .095, color, 'box', .13);
    }
    previous = p;
  }
}
function hayBale(track, model, x, z, radius, yaw, color) {
  const center = V(x,track.heightAt(x,z)+radius*.87,z);
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0,yaw,Math.PI/2,'YXZ'));
  model.shape('cylinder', center, V(radius*2,radius*1.57,radius*2), color, 0, q);
  const axis = V(0,1,0).applyQuaternion(q);
  for (const side of [-1,1]) {
    const end = center.clone().addScaledVector(axis,side*radius*.79);
    for (const [size, shift, shade] of [[1.46,0,'#a17d47'],[1.18,.022,'#c7a05b'],[.47,.038,'#9d7742']]) {
      model.shape('cylinder', end.clone().addScaledVector(axis,side*shift), V(radius*size,.029,radius*size), shade, 0, q);
    }
  }
}
function fieldProps(track, model, rng) {
  for (const [id, f] of fields.entries()) {
    if (id === 0 || id === 1 || id === 4 || id === 6) {
      const edge = (id === 0 ? -1 : 1) * f.d;
      const row = Array.from({ length: Math.floor(f.w / 3.6) }, (_, j) => fieldPoint(f, -f.w + (j+.5)*7.2, edge));
      fence(track, model, row.filter(([x,z]) => track.nearestXZ(x,z) > 16), '#685742', id !== 6);
    }
    if (f.kind !== 'hay') continue;
    for (let i=0; i < 11; i++) {
      const u = (rng()-.5)*f.w*1.78, v = (rng()-.5)*f.d*1.43;
      const [x,z] = fieldPoint(f,u,v);
      if (track.nearestXZ(x,z)<16) continue;
      const radius = 1.0 + rng()*.54;
      const angle = f.angle + Math.PI/2 + (rng()-.5)*.28;
      hayBale(track,model,x,z,radius,angle,['#b4904d','#c6a360','#ac8b50'][i%3]);
    }
  }
}

function roadsideFarm(track, model) {
  farm(track,model,-11,279,.43,'red',1.24);
  const posts = Array.from({length:29},(_,i)=>[22+i*5.3,256+Math.sin(i*.15)*2]);
  fence(track,model,posts,'#725941');
  const backPosts = Array.from({length:14},(_,i)=>[116+i*4.6,289+Math.sin(i*.17)*3.9]);
  fence(track,model,backPosts,'#725941',false);
  for (const [x,z,r,yaw] of [[13,265,1.5,.2],[23,268,1.31,-.4],[35,264,1.44,.48],[42,275,1.21,.7],
    [72,274,1.36,.55],[97,282,1.23,.67],[157,283,1.34,.02],[174,270,1.18,.22]]) {
    hayBale(track,model,x,z,r,yaw,'#c49f5a');
  }
  const herd = [[40,260,.15,1.09],[56,263,-.37,1.18],[73,260,-.24,1.08],[86,275,.81,.91],
    [110,266,2.62,1.12],[123,268,3.38,1.07],[132,278,.13,1],[144,265,-.28,1.04],
    [155,272,2.64,1.01],[163,280,.21,.89]];
  for (const [i,[x,z,yaw,s]] of herd.entries()) {
    const color = i%3===0?'#74503b':'#433c34', white = '#c9bfa6', y=track.heightAt(x,z);
    const point = (u,h,v) => V(x+s*(u*Math.cos(yaw)+v*Math.sin(yaw)), y+s*h, z+s*(v*Math.cos(yaw)-u*Math.sin(yaw)));
    const form = (u,h,v,w,a,d,tint) => model.shape('lobe',point(u,h,v),V(w*s,a*s,d*s),tint,yaw);
    form(0,1.16,0,.99,.48,.43,color);
    if (i%3!==0) {
      form(-.39,1.20,0,.36,.43,.442,white);
      form(.32,1.36,0,.33,.22,.34,white);
    }
    const grazing=i%3!==1, headH=grazing?.56:1.38;
    model.bar(point(.55,1.29,0),point(1.06,headH,0),s*.47,color,'post',s*.34);
    form(1.12,headH,0,.30,.24,.247,color);
    form(1.32,headH-.07,0,.195,.136,.206,i%3===0?'#97715b':'#776c5e');
    form(1.01,headH+.14,-.205,.16,.055,.125,color);
    form(1.01,headH+.14,.205,.16,.055,.125,color);
    for (const u of [-.64,.55]) for (const side of [-1,1]) {
      const foot=point(u+side*.10,0,side*.252);
      foot.y=track.heightAt(foot.x,foot.z)-.07;
      model.bar(foot,point(u,.98,side*.255),s*.15,color,'post');
    }
    model.bar(point(-.88,1.25,0),point(-1.02,.66,.10),s*.068,color,'post');
  }
  for (const [x,z,yaw] of [[94,261,.12],[102,261,-.85],[105,266,.31],[114,259,-.54],[119,263,.70]]) {
    const y=track.heightAt(x,z), wool='#e0d4b8', dark='#665a4e';
    const p=(u,h,v)=>V(x+u*Math.cos(yaw)+v*Math.sin(yaw),y+h,z+v*Math.cos(yaw)-u*Math.sin(yaw));
    model.shape('lobe',p(0,.66,0),V(.54,.30,.31),wool,yaw);
    model.bar(p(.24,.66,0),p(.53,.68,0),.21,dark,'post');
    model.shape('lobe',p(.55,.69,0),V(.20,.153,.146),dark,yaw);
    for (const side of [-1,1]) {
      model.shape('lobe',p(.47,.78,side*.14),V(.07,.037,.11),dark,yaw);
      for (const u of [-.32,.29]) {
        const foot=p(u,0,side*.19);
        foot.y=track.heightAt(foot.x,foot.z)-.05;
        model.bar(foot,p(u,.53,side*.18),.079,dark,'post');
      }
    }
  }
}

function spectators(track, model, rng) {
  const colors=['#c18a4d','#e1c8a0','#6b796b','#486877','#7d3d31','#b3a47f','#535d4f'];
  for(const [corner, sign, back, span] of [[0,1,21,88],[7,-1,-12,73]]) {
    const c=track.data.corners[corner], sample=track.sampleAt(c.t0+back/track.length);
    const at=(along,off)=> {
      const p=track.surf(sample,sign*off).addScaledVector(sample.tan,along);
      p.y=track.heightAt(p.x,p.z);
      return p;
    };
    const points=Array.from({length:Math.ceil(span/3.6)},(_,i)=>{
      const p=at((i+.5)*3.6-span/2, sample.hw+9.5);
      return [p.x,p.z];
    });
    fence(track,model,points,'#8f744a',false);
    const palette=['#e4d4af','#a54c37','#617782'];
    for (const [row, off] of [sample.hw+13,sample.hw+16.5].entries()) {
      const sections=Math.floor(span*.86/3.7);
      for (let j=0; j<sections; j++) {
        if ((j+row)%4===3) continue;
        const along=(j-sections/2)*3.7;
        const a=at(along,off).addScaledVector(up,.40+row*.10);
        const b=at(along+3.7,off).addScaledVector(up,.40+row*.10);
        if (track.nearestXZ(a.x,a.z)<sample.hw+8 || track.nearestXZ(b.x,b.z)<sample.hw+8) continue;
        model.bar(a,b,.53,'#a38265','box',.19);
        model.bar(V(a.x,track.heightAt(a.x,a.z)-.12,a.z),a,.25,'#6e5b49');
      }
    }
    for(let i=0;i<82;i++) {
      const along=(rng()-.5)*span*.94, depth=rng();
      const off=sample.hw+(i%3===0?10.5+depth*1.5:11.2+depth**1.5*14);
      const p=at(along,off);
      if(track.nearestXZ(p.x,p.z)<sample.hw+8) continue;
      const h = 1.46+rng()*.35, col=colors[Math.floor(rng()*colors.length)];
      const a=rng()*tau, spread=V(Math.cos(a),0,Math.sin(a));
      model.shape('post',p.clone().addScaledVector(up,h*.64),V(.51,h*.45,.40),col,a);
      model.shape('lobe',p.clone().addScaledVector(up,h*.91),V(.127,.156,.129),['#b18468','#a47356','#d2a680'][i%3]);
      for(const side of [-1,1]) {
        model.bar(p.clone().addScaledVector(spread,.12*side),p.clone().addScaledVector(up,h*.43).addScaledVector(spread,.08*side),.125,'#57534d','post');
        const arm=p.clone().addScaledVector(up,h*.72).addScaledVector(spread,.18*side);
        const hand=arm.clone().addScaledVector(up,i%8===0?.41:-.42).addScaledVector(spread,.12*side);
        model.bar(arm,hand,.105,col,'post');
      }
      if(i%13===0) {
        model.bar(p,p.clone().addScaledVector(up,3.8+rng()*.9),.091,'#6e6255','post');
        model.shape('box',p.clone().addScaledVector(up,3.67).addScaledVector(spread,.75),V(1.45,.69,.032),palette[i%3],a);
      }
    }
    for(const [n, offset] of [-span*.24, span*.27].entries()) {
      const p=at(offset,sample.hw+23), w=4.1+n*1.6;
      const rot=Math.atan2(-sample.tan.z,sample.tan.x);
      const corners=[];
      for(const u of [-1,1]) for(const v of [-1,1]) {
        const foot=p.clone().addScaledVector(sample.tan,u*w).addScaledVector(sample.right,v*w*.62);
        foot.y=track.heightAt(foot.x,foot.z);
        const tip=foot.clone().addScaledVector(up,3.45);
        corners.push(tip);
        model.bar(foot,tip,.13,'#67574b','post');
      }
      for(const side of [-1,1]) {
        const q=new THREE.Quaternion().setFromEuler(new THREE.Euler(side*.22,rot,0,'YXZ'));
        const center=p.clone().addScaledVector(sample.right,side*w*.32).addScaledVector(up,3.58);
        model.shape('box',center,V(w*2.07,.09,w*.70),palette[n],0,q);
      }
      for(const pair of [[0,1],[1,3],[3,2],[2,0]]) model.bar(corners[pair[0]],corners[pair[1]],.12,palette[n]);
    }
    for(const offset of [-14,16]) {
      const p=at(offset,sample.hw+14);
      model.bar(p.clone().addScaledVector(up,-.22),p.clone().addScaledVector(up,4.6),.14,'#655541','post');
      const rotation=Math.atan2(-sample.tan.z,sample.tan.x);
      for (let band=0;band<3;band++) {
        const mid=p.clone().addScaledVector(up,4.34-band*.40).addScaledVector(sample.tan,1.19);
        model.shape('box',mid,V(2.4,.405,.042),[palette[1],palette[0],palette[1]][band],rotation);
      }
    }
  }
}

function understory(track, model, rng) {
  const tones=['#7a743c','#92924b','#a69b57','#777c48','#9b864e','#606839'];
  const scatter=(s,side,d,i) => {
    const p=track.surf(s,side*(s.hw+d));
    const off=track.nearestXZ(p.x,p.z);
    if(off < 12 || track.onAltPath(p,2.4) || (track.onBridge(s)&&d<7)) return;
    p.y=track.heightAt(p.x,p.z);
    if(p.y<-8.65) return;
    const w=.5+rng()*1.15, h=.37+rng()*.96;
    model.shape('tuft',p,V(w,h,w),tones[i%tones.length],rng()*tau);
  };
  for(let i=0;i<track.sampleCount;i+=3) {
    const s=track.S(i);
    for(const side of [-1,1]) {
      const d=3.0+rng()**2.4*16;
      if(rng()>.13 && Math.sin(s.dist*.091+side)>-.76) scatter(s,side,d,i+Math.floor(rng()*6));
      if(rng()>.65) scatter(s,side,d+2+rng()*5,i+1);
    }
  }
  for(const field of fields.filter(f=>f.kind==='grain')) {
    for(let row=-3;row<=3;row++) for(let i=0;i<38;i++) {
      if(rng()<.22) continue;
      const [x,z]=fieldPoint(field,(i/37-.5)*field.w*1.8,row*field.d*.25+(rng()-.5)*.65);
      if(track.nearestXZ(x,z)<13) continue;
      model.shape('tuft',V(x,track.heightAt(x,z),z),V(2.15,1.1+rng()*.31,1.2+ rng()*.4),
        ['#a89753','#9f8e48','#bba66a'][i%3],field.angle);
    }
  }
}

function brokenShale(track, model, rng) {
  const palette=['#9f7964','#ad9173','#99705d','#887268','#a4866d'];
  for(const [x,z,r,number] of [[70,-297,53,26],[-470,-194,33,17],[-508,125,24,17],[518,105,37,19],[496,-43,20,12]]) {
    for(let i=0;i<number;i++) {
      const dx=(rng()-.5)*r*2.3,dz=(rng()-.5)*r*1.1;
      const a=x+dx,b=z+dz;
      if(track.nearestXZ(a,b)<16 || track.onAltPath(V(a,0,b),4)) continue;
      const width=1.1+rng()**1.9*5.3,h=.34+rng()*.93;
      const heading=rng()*tau;
      const q=new THREE.Quaternion().setFromEuler(new THREE.Euler((rng()-.5)*.3,heading,(rng()-.5)*.26));
      for(let k=0;k<2+i%2;k++) {
        const x=a+k*Math.cos(heading)*width*.72, z=b+k*Math.sin(heading)*width*.72, reach=width*(1-k*.21);
        if(track.nearestXZ(x,z)<15 || track.onAltPath(V(x,0,z),4)) continue;
        const y=track.heightAt(x,z);
        model.shape('rock',V(x,y-reach*.26,z),V(reach,h+reach*.26,reach*(.51+rng()*.18)),palette[(i+k)%palette.length],0,q);
      }
    }
  }
  const grass=['#858451','#707943','#9d9359','#6c7c48'];
  for(const [x,z,rx,rz] of [[48,-310,118,51],[-484,-235,53,85],[-520,118,56,73],[505,53,76,75]]) {
    for(let i=0;i<200;i++) {
      const a=rng()*tau,r=Math.sqrt(rng()), px=x+rx*r*Math.cos(a), pz=z+rz*r*Math.sin(a);
      if(track.nearestXZ(px,pz)<15 || track.onAltPath(V(px,0,pz),4)) continue;
      const y=track.heightAt(px,pz), size=1.1+2.5*rng();
      model.shape('tuft',V(px,y-.07,pz),V(size,size*.69,size),grass[i%4],a);
    }
  }
}

function windpump(group, track, model, x, z, yaw, height) {
  const y = track.heightAt(x,z);
  const cos = Math.cos(yaw), sin = Math.sin(yaw);
  const local = (a,h,b) => V(x+a*cos+b*sin,y+h,z+b*cos-a*sin);
  const metal = '#565f5b', edge = '#898477';
  const legs = [[-2.8,-2.5],[2.8,-2.5],[2.8,2.5],[-2.8,2.5]];
  const at = (i,t) => local(legs[i][0]*lerp(1,.21,t),height*t,legs[i][1]*lerp(1,.21,t));
  for (let i=0; i<4; i++) {
    const j = (i+1)%4;
    model.bar(at(i,0),at(i,1),.22,metal);
    for (let k=0; k<4; k++) {
      const a=k/4,b=(k+1)/4;
      model.bar(at(i,a),at(j,b),.12,edge);
      model.bar(at(j,a),at(i,b),.12,edge);
      model.bar(at(i,b),at(j,b),.14,metal);
    }
  }
  model.bar(local(0,height-.6,-5),local(0,height-.5,1.3),.31,metal);
  model.shape('box',local(0,height+.26,-4.54),V(.12,2.86,2.64),'#c3b29a',yaw);
  const hub = new THREE.Group(), rotor = new THREE.Group();
  hub.position.copy(local(0,height+.3,1.4));
  hub.rotation.y = yaw;
  hub.userData.noBatch = true;
  hub.add(rotor);
  group.add(hub);
  const mat = new THREE.MeshStandardMaterial({ color: '#8d9388', roughness: .77, side: THREE.DoubleSide });
  const rim = new THREE.Mesh(new THREE.RingGeometry(4.91,5.02,36), mat);
  rotor.add(rim);
  const verts = [], idx = [];
  const spokes = new THREE.InstancedMesh(model.prim.box,mat,16);
  const spokeMatrix = new THREE.Matrix4();
  const spoke = new THREE.Object3D();
  for (let i=0;i<16;i++) {
    const a = i*tau/16, p = (r,k,z) => [r*Math.cos(a+k),r*Math.sin(a+k),z];
    const start=verts.length/3;
    verts.push(...p(1.48,-.035,-.28),...p(4.94,-.11,-.26),...p(4.98,.13,.27),...p(1.6,.085,.21));
    idx.push(start,start+1,start+2,start,start+2,start+3);
    spoke.position.set(Math.cos(a)*2.62,Math.sin(a)*2.62,0);
    spoke.rotation.z = a;
    spoke.scale.set(5.1,.069,.075);
    spokeMatrix.compose(spoke.position,spoke.quaternion,spoke.scale);
    spokes.setMatrixAt(i,spokeMatrix);
  }
  spokes.computeBoundingSphere();
  rotor.add(spokes);
  const blades = new THREE.BufferGeometry();
  blades.setAttribute('position',new THREE.Float32BufferAttribute(verts,3));
  blades.setIndex(idx);
  blades.computeVertexNormals();
  rotor.add(new THREE.Mesh(blades,mat));
  const cap = new THREE.Mesh(model.prim.rock,mat);
  cap.scale.set(.71,.71,.47);
  rotor.add(cap);
  return rotor;
}

function bridge(track, model, group) {
  const { data, surf, sampleAt } = track;
  const a = data.bridge.t0, b = data.bridge.t1;
  const p = (u, side, lift) => { const s = sampleAt(lerp(a,b,u)); return surf(s, side*(s.hw+1.47),lift); };
  const rust = '#78513d', steel = '#494842', beam = '#91664a';
  for (const side of [-1,1]) {
    for (let i=0;i<8;i++) {
      const u = i/8, v=(i+1)/8, h0=i===0?2.0:7.7, h1=i===7?2.0:7.7;
      model.bar(p(u,side,-.54),p(v,side,-.54),.48,steel,'box',.66);
      model.bar(p(u,side,1.27),p(v,side,1.27),.32,beam);
      model.bar(p(u,side,h0),p(v,side,h1),.47,rust,'box',.63);
      model.bar(p(u,side,-.47),p(u,side,h0),.34,steel);
      if (i > 0 && i < 7) {
        const f=i%2 ? u:v, g=i%2?v:u;
        model.bar(p(f,side,-.46),p(g,side,h1),.30,beam);
      }
      for (let j=1;j<=4;j++) {
        const at=lerp(u,v,j/5);
        model.bar(p(at,side,-.18),p(at,side,1.24),.10,steel);
      }
    }
    for (const t of [.14,.86]) {
      const q = p(t,side,-3.6), ground=track.heightAt(q.x,q.z);
      model.shape('box',V(q.x,(ground+q.y)*.5,q.z),V(3.2,Math.max(1,q.y-ground)+1,5.7),'#8b7560');
    }
    for (const u of [.005,.995]) {
      model.bar(p(u,side,-.72),p(u,side,2.09),.43,steel,'box',.65);
      model.bar(p(u,side,1.76),p(u,side,2.09),.60,'#b78851','box',.68);
    }
  }
  for (const u of [.125,.375,.625,.875]) {
    model.bar(p(u,-1,7.65),p(u,1,7.65),.36,steel,'box',.49);
    if (u<.85) model.bar(p(u,-1,7.62),p(u+.125,1,7.62),.19,rust);
  }
  for (const u of [.125,.875]) {
    model.bar(p(u,-1,6.98),p(u,1,6.98),.42,rust,'box',.71);
    for(const side of [-1,1]) {
      model.bar(p(u,side,5.57),p(u,-side,7.40).lerp(p(u,side,7.40),.87),.26,steel);
    }
  }
  const vertices = [], indices = [];
  for (let i=0;i<=62;i++) {
    const x=256+i*4.85;
    const z=creekLine(x), w=(3.3+1.6*Math.sin(x*.065)+1.2*Math.cos(x*.109))*smoothstep(x,257,309);
    vertices.push(x,-9.25,z-w,x,-9.25,z+w);
    if(i<62) indices.push(i*2,i*2+1,i*2+2,i*2+1,i*2+3,i*2+2);
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3)); geo.setIndex(indices); geo.computeVertexNormals();
  const material = new THREE.MeshStandardMaterial({ color: '#7e8877', metalness: .17, roughness: .36 });
  group.add(new THREE.Mesh(geo,material));
}

function signs(track, model, group) {
  const makeSign = (s, lat, width, height, label, caption, scheme, dir = 0) => {
    const p = track.surf(s, lat);
    p.y=track.heightAt(p.x,p.z);
    const normal=s.tan.clone().negate();
    const mesh = board(group,width,height,(ctx,w,h)=>{
      ctx.fillStyle=scheme[0];ctx.fillRect(0,0,w,h);
      ctx.strokeStyle=scheme[1];ctx.lineWidth=6;ctx.strokeRect(12,12,w-24,h-24);
      if (dir) {
        ctx.save();ctx.translate(dir<0?104:w-104,h*.50);ctx.scale(dir,1);
        ctx.strokeStyle=scheme[1];ctx.lineWidth=15;ctx.beginPath();
        ctx.moveTo(-48,0);ctx.lineTo(37,0);ctx.lineTo(9,-29);ctx.moveTo(37,0);ctx.lineTo(9,29);ctx.stroke();ctx.restore();
      }
      const x=w*.5-dir*55;
      paintText(ctx,label,x,caption?h*.42:h*.52,`800 ${Math.min(dir?101:119,h*.52)}px Arial`,scheme[1]);
      if(caption) paintText(ctx,caption,x,h*.74,`600 ${h*.17}px Arial`,scheme[1]);
    });
    face(mesh,p.clone().addScaledVector(up,1.46+height*.48),normal);
    for(const offset of [-.32,.32]) {
      const foot=p.clone().addScaledVector(s.right,offset*width).addScaledVector(s.tan,.19);
      model.bar(foot.clone().addScaledVector(up,-.66),foot.clone().addScaledVector(up,height*.66+1.5),.17,'#6d5842');
    }
  };
  const cream = ['#edd2a5','#493526'], rust = ['#773d29','#f5d6a3'], green = ['#415243','#f4e6c4'];
  for (const b of track.data.braking) {
    const s=track.sampleAt(b.t);
    makeSign(s,b.side*(s.hw+3.6),2.55,1.57,String(b.m),b.corner,cream);
  }
  const { dirt, cutoff } = track.data;
  for (const [t, label, caption, scheme, dir] of [
    [dirt.t0-43/track.length,'GRAVEL','LOOSE SURFACE',rust,0],
    [cutoff.notice,'FARM CUT','LEFT / LOOSE DIRT',rust,cutoff.side],
    [cutoff.t0-23/track.length,'FARM CUT','FOLLOW AMBER POSTS',rust,cutoff.side],
    [cutoff.t0-23/track.length,'PAVED','MAIN COURSE',green,-cutoff.side],
    [track.data.bridge.t0-27/track.length,'DRY CREEK','IRON BRIDGE',green,0],
  ]) {
    const s=track.sampleAt(t), side=dir||1;
    makeSign(s,side*(s.hw+4.7),7.8,2.55,label,caption,scheme,dir);
  }
  // Taller amber posts mark both ends of the unpainted line.
  const fork=track.cutoff.samples;
  const distinct=fork.filter(s=>s.separation>11&&s.separation<27);
  for(const s of distinct.filter((_,i)=>i%4===1)) {
    for(const side of [-1,1]) {
      const p=track.surf(s,side*(cutoff.half+1.32));
      if(track.nearestXZ(p.x,p.z)<12) continue;
      p.y=track.heightAt(p.x,p.z);
      model.bar(p.clone().addScaledVector(up,-.23),p.clone().addScaledVector(up,1.53),.135,'#755340');
      model.shape('box',p.clone().addScaledVector(up,1.35),V(.224,.38,.224),'#f0c172');
    }
  }
  for (const c of track.data.corners) {
    const s=track.sampleAt((c.t0+c.t1)*.5);
    if (c.radius > 80) continue;
    makeSign(s,-c.turn*(s.hw+6.4),4.25,1.61,c.id,'',rust,c.turn);
  }
  chevrons(track,model,group);
  const s=track.S(0), a=track.surf(s,-s.hw-2.55), b=track.surf(s,s.hw+2.55);
  for(const p of [a,b]) {
    model.bar(p.clone().addScaledVector(up,-1.8),p.clone().addScaledVector(up,8.56),.46,'#614b38','box',.7);
    model.shape('box',p.clone().addScaledVector(up,.63),V(2.45,1.29,2.7),'#7a6554');
  }
  model.bar(a.clone().addScaledVector(up,8.55),b.clone().addScaledVector(up,8.55),.47,'#635444','box',.7);
  const banner=board(group,b.distanceTo(a)-.6,2.52,(ctx,w,h)=>{
    ctx.fillStyle='#613b2d';ctx.fillRect(0,0,w,h);
    ctx.fillStyle='#d7a978';ctx.fillRect(0,4,w,3);ctx.fillRect(0,h-7,w,3);
    paintText(ctx,'RED VALLEY RALLY',w/2,h*.45,`900 ${h*.54}px Arial`,'#eddfbd');
    paintText(ctx,'FARM ROAD   /   SPECIAL STAGE',w/2,h*.79,`600 ${h*.15}px Arial`,'#e1ad75');
  });
  face(banner,track.surf(s,0,7.2),s.tan.clone().negate());
}

function chevrons(track, model, group) {
  const width=2.45, height=1.10, geometry=new THREE.PlaneGeometry(width,height);
  for (const turn of [-1,1]) {
    const panels=track.data.corners.flatMap((corner,i)=>{
      if(corner.turn!==turn || ![0,2,3,5,7,9].includes(i)) return [];
      const points=[lerp(corner.t0,corner.t1,.18),lerp(corner.t0,corner.t1,.64)];
      if (i===3 || i===9) points.unshift(corner.t0-15/track.length);
      return points.map(t=>track.sampleAt(t));
    });
    const map=canvasTexture(240,108,(ctx,w,h)=>{
      ctx.fillStyle='#46372e';ctx.fillRect(0,0,w,h);
      ctx.strokeStyle='#e9bb71';ctx.lineWidth=5;ctx.strokeRect(4,4,w-8,h-8);
      ctx.translate(w/2,h/2);ctx.scale(turn,1);
      ctx.strokeStyle='#f2d096';ctx.lineWidth=14;
      for (const x of [-45,15,75]) {
        ctx.beginPath();ctx.moveTo(x-28,-27);ctx.lineTo(x+2,0);ctx.lineTo(x-28,27);ctx.stroke();
      }
    });
    const material=new THREE.MeshBasicMaterial({map,side:THREE.DoubleSide});
    const batch=new THREE.InstancedMesh(geometry,material,panels.length);
    const pose=new THREE.Object3D();
    panels.forEach((s,i)=>{
      const foot=track.surf(s,-turn*(s.hw+5.2));
      foot.y=track.heightAt(foot.x,foot.z);
      pose.position.copy(foot).addScaledVector(up,1.63);
      pose.lookAt(pose.position.clone().addScaledVector(s.tan,-1).addScaledVector(s.right,turn*.20));
      pose.updateMatrix();
      batch.setMatrixAt(i,pose.matrix);
      for (const side of [-1,1]) {
        const base=foot.clone().addScaledVector(s.right,side*.84);
        model.bar(base.clone().addScaledVector(up,-.3),base.clone().addScaledVector(up,2.1),.12,'#6a594a');
      }
    });
    batch.computeBoundingSphere();
    group.add(batch);
  }
}

function timberAndBrush(track, model, rng) {
  const pick = list => list[Math.floor(rng()*list.length)];
  const leaves=['#6c8047','#586b3d','#76864d','#879653','#597649','#69864d'];
  const wood=['#68523b','#75624c','#877358'];
  function tree(x,z,h,form) {
    const surface=track.heightAt(x,z);
    const edge=Math.min(track.heightAt(x+1.4,z),track.heightAt(x-1.4,z),track.heightAt(x,z+1.4),track.heightAt(x,z-1.4));
    const base=V(x,surface-.45-Math.min(1.30,surface-edge),z);
    const lean=V((rng()-.5)*.31,0,(rng()-.5)*.28).multiplyScalar(h);
    const stem=V(x,surface,z);
    const fork=stem.clone().addScaledVector(up,h*(form===1?.27:.38)).addScaledVector(lean,.34);
    const leader=stem.clone().addScaledVector(up,h*(form===2?.85:.74)).add(lean);
    const color=pick(wood);
    model.bar(base,fork,h*(form===1?.095:.078),color,'post');
    model.bar(fork,leader,h*.059,color,'post');
    const n=(form===2?7:5)+Math.floor(rng()*3), start=rng()*tau;
    const foliage = (p,r,w,yaw) => model.shape('leaves',p,V(r*w,r*(form===2?.85:.66),r*w*.94),pick(leaves),yaw);
    for(let i=0;i<n;i++) {
      const angle=start+i*2.399, spread=h*(.17+rng()*.23)*(form===1?1.16:form===2?.66:.93);
      const reach=V(Math.cos(angle)*spread,0,Math.sin(angle)*spread);
      const origin=fork.clone().lerp(leader,(i%4)*.14).addScaledVector(up,i===0?-h*.065:0);
      const elbow=origin.clone().addScaledVector(reach,.48).addScaledVector(up,h*(.10+rng()*.10));
      const tip=elbow.clone().addScaledVector(reach,.52).addScaledVector(up,h*(.085+rng()*.10));
      model.bar(origin,elbow,h*(.031+rng()*.018),color,'post');
      model.bar(elbow,tip,h*.023,color,'post');
      const twig=tip.clone().lerp(elbow,.24).add(V(Math.sin(angle)*h*.11,h*.073,-Math.cos(angle)*h*.11));
      model.bar(elbow,twig,h*.013,color,'post');
      if(i<3) {
        const spur=elbow.clone().add(V(-Math.sin(angle)*h*.11,h*.15,Math.cos(angle)*h*.11));
        model.bar(elbow,spur,h*.016,color,'post');
      }
      foliage(tip.clone().addScaledVector(up,h*.041),h*(.16+rng()*.062),1.11,angle);
      foliage(twig,h*(.10+rng()*.06),1,angle+.71);
    }
    foliage(leader.clone().addScaledVector(up,h*.09),h*.23,form===2?.76:1.05,start);
  }
  function shrub(x,z,b,style) {
    const patch = style === 0 ? 4 : style === 1 ? 3 : 5;
    const a=rng()*tau;
    const root=V(x,track.heightAt(x,z)-.12,z);
    for(let k=0;k<patch;k++) {
      const r=b*(k===0?0:.37+rng()*.28), angle=a+k*2.399;
      const px=x+Math.cos(angle)*r, pz=z+Math.sin(angle)*r;
      const h=b*(style===0?.28:style===1?.19:.40)*(.68+rng()*.43);
      const y=track.heightAt(px,pz);
      const center=V(px, y+h*.56, pz), width=b*(.40+rng()*.22);
      model.shape('leaves',center,V(width,h,width*.94),pick(leaves),angle);
      if(style===2 && k<3) model.bar(root,center,h*.085,'#78634b','post');
    }
  }
  const stands=[
    [10,222,57,4,14],[234,212,47,13,25],[406,118,29,42,25],[509,-35,31,70,22],
    [269,-76,36,20,28],[383,-158,37,25,24],[140,-305,109,31,29],[18,-208,78,17,18],
    [-195,-296,78,24,24],[-439,-199,17,48,20],[-292,-90,85,10,23],[-58,-83,25,33,19],
    [-174,14,25,38,20],[-344,85,61,19,23],[-501,177,29,42,22],[-340,272,63,15,22],
    [2,359,82,31,29],[-572,-115,78,126,21],[568,65,72,156,22],
  ];
  for(const [x,z,sx,sz,n] of stands) {
    for(let i=0;i<n;i++) {
      const a=rng()*tau,r=Math.sqrt(rng()), px=x+sx*r*Math.cos(a),pz=z+sz*r*Math.sin(a);
      if(track.nearestXZ(px,pz)<18 || fieldAt(px,pz,3) || (track.onAltPath(V(px,0,pz),4.5))) continue;
      tree(px,pz,5.1+rng()**1.9*9.9,Math.floor(rng()*3));
    }
  }
  const rocks=['#8d6855','#ae826a','#987665','#af9077','#875f50'];
  for(let i=0;i<2300;i++) {
    const x=(rng()-.5)*1370,z=(rng()-.5)*1000;
    const d=track.nearestXZ(x,z,57);
    const near=d<54;
    const cover=.5+.5*Math.sin(x*.047+Math.cos(z*.031)*1.7)*Math.cos(z*.055+x*.017);
    if(d<12 || rng()>(near?.54:.21)+.36*cover || fieldAt(x,z,-2)) continue;
    const y=track.heightAt(x,z);
    if(y<-8.8) continue;
    const b=.95 + rng()**2.4*3.6;
    if(d<11+b || track.onAltPath(V(x,0,z),b+1.5)) continue;
    const slopeX=track.heightAt(x+b,z)-track.heightAt(x-b,z);
    const slopeZ=track.heightAt(x,z+b)-track.heightAt(x,z-b);
    const slope=Math.hypot(slopeX,slopeZ)/(2*b);
    if(i%5!==0 && (slope<.83 || i%3===0)) {
      shrub(x,z,b,i%3);
    } else {
      const rot=new THREE.Quaternion().setFromEuler(new THREE.Euler(-slopeZ/(2*b),rng()*tau,slopeX/(2*b),'YXZ'));
      model.shape('rock',V(x,y-b*(.10+slope*.25),z),V(b,b*(.35+slope*.27),b*(.45+rng()*.54)),pick(rocks),0,rot);
    }
  }
}

export function buildScenery(track, scene) {
  setupLight(scene);
  const group = new THREE.Group();
  group.name = 'rally-valley';
  scene.add(group);
  distantHills(group);
  const model=geometryBuilder(), rng=seededRandom(3791);
  timberAndBrush(track,model,rng);
  fieldProps(track,model,rng);
  understory(track,model,rng);
  brokenShale(track,model,rng);
  spectators(track,model,rng);
  roadsideFarm(track,model);
  farm(track,model,192,206,-.21,'shed',.93);
  farm(track,model,349,-67,-.55,'cream',.98);
  farm(track,model,-156,-74,-.06,'red',.79);
  farm(track,model,-328,-173,.10,'shed',.81);
  farm(track,model,-393,115,.64,'cream',1.25);
  const rotors=[
    windpump(group,track,model,-356,-169,-.91,15.9),
    windpump(group,track,model,72,317,.31,12.0),
  ];
  bridge(track,model,group);
  const animateTrain=rallyRailway(track,model,group);
  signs(track,model,group);
  model.addTo(group);
  const dust=rallyDust(track,group);
  return { colliders: [], collideCar() {}, collidersNear: () => [],
    animate(time,dt,car) {
      rotors.forEach((r,i) => { r.rotation.z = time * (.85+i*.31); });
      animateTrain(time);
      dust(dt,car);
    },
  };
}
