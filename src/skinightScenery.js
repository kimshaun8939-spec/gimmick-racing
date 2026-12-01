import * as THREE from 'three';
import { canvasTexture, seededRandom } from './glacierTrack.js';
import { batchHarborScenery } from './harborBatch.js';
import { batchLocal } from './staticBatch.js';
import { box, cableLink, chalet, floodlight, groomer, palette as M, pole, sign, site, strut } from './skinightStructures.js';
import { buildGroundDetail } from './skinightGroundDetail.js';
import { buildFloodlightHaze, buildSkiers, buildWindowSpill, slopeLight } from './skinightResortDetail.js';

const V = (x,y,z) => new THREE.Vector3(x,y,z);
const TAU = Math.PI * 2, { lerp, smoothstep: smooth } = THREE.MathUtils;
const toward = (a,b) => Math.atan2(b.x-a.x,b.z-a.z);
const base = (tr,x,z) => tr.heightAt(x,z);
const skiCenter = z => 55 - z * .64 + 14 * Math.sin(-z*.017);
const skiHalf = z => 35 + 11 * Math.sin(-z*.012 + 1);

function sky(scene, root, random) {
  scene.background = new THREE.Color('#172744');
  scene.fog = new THREE.FogExp2('#253d57', .00155);
  const hemisphere = scene.children.find(c => c.isHemisphereLight);
  const moonLight = scene.children.find(c => c.isDirectionalLight);
  hemisphere.color.set('#b7d4ff'); hemisphere.groundColor.set('#667793'); hemisphere.intensity = 1.31;
  moonLight.color.set('#b9d3ff'); moonLight.intensity = 1.19; moonLight.position.set(-100,115,-150);
  const moon = V(-.36,.23,-.88).normalize();
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1840,36,20), new THREE.ShaderMaterial({
    side:THREE.BackSide, depthWrite:false, fog:false, uniforms:{ moon:{value:moon} },
    vertexShader:`varying vec3 dir;
      void main(){dir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`uniform vec3 moon; varying vec3 dir;
      float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453123);}
      float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
      void main(){vec3 d=normalize(dir); float h=max(d.y,0.);
        vec3 col=mix(vec3(.155,.249,.355),vec3(.033,.065,.143),smoothstep(-.04,.68,d.y));
        float cloud=noise(d.xz*5.+vec2(h*2.,h*18.))+.41*noise(d.xz*12.+vec2(0,h*34.));
        float haze=smoothstep(.54,.92,cloud)*(1.-smoothstep(.1,.55,h));
        col=mix(col,vec3(.215,.29,.39),haze*.36);
        float angle=acos(clamp(dot(moon,d),-1.,1.));
        col+=vec3(.32,.44,.58)*exp(-13.*angle)*.44;
        float disc=1.-smoothstep(.012,.014,angle);
        vec2 crater=vec2(dot(d,normalize(cross(moon,vec3(0,1,0)))),d.y-moon.y)*208.;
        vec3 lunar=vec3(.87,.92,.98)*(.88+.18*noise(crater)+.08*noise(crater*2.));
        gl_FragColor=vec4(mix(col,lunar,disc),1.);
      }`,
  }));
  dome.userData.noBatch = true; dome.renderOrder = -20; root.add(dome);
  const points=[], colors=[];
  for (let i=0;i<520;i++) {
    const a=random()*TAU, h=.12+random()*.88, r=Math.sqrt(1-h*h), light=.2+random()**3*.63;
    points.push(1760*r*Math.cos(a),1760*h,1760*r*Math.sin(a));
    colors.push(light*.65,light*.79,light);
  }
  const stars=new THREE.BufferGeometry();
  stars.setAttribute('position',new THREE.Float32BufferAttribute(points,3));
  stars.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  const starsMesh=new THREE.Points(stars,new THREE.PointsMaterial({ size:2.8, vertexColors:true, transparent:true,
    opacity:.74, fog:false, toneMapped:false, depthWrite:false }));
  starsMesh.renderOrder=-19; root.add(starsMesh);

  for (let row=0;row<3;row++) {
    const p=[], rgb=[], indices=[], radius=1420-row*216, count=156;
    const dark=new THREE.Color(['#304968','#263e5b','#23384f'][row]), pale=new THREE.Color(['#7992ab','#687e99','#687b94'][row]);
    for (let i=0;i<=count;i++) {
      const a=i/count*TAU;
      const profile=.43+.21*Math.sin(a*5.0+row*2)+.16*Math.sin(a*11.0-row*1.12)+.12*Math.cos(a*21.0+row*1.36);
      const y=(238-row*24)*(profile+.26*Math.max(0,Math.cos(a+1.65)))+26+9*Math.sin(a*43+row)+5*Math.cos(a*67-row);
      const x=Math.cos(a)*radius,z=Math.sin(a)*radius, off=24+18*(1+Math.sin(a*13.0+row));
      p.push(x,-45,z,Math.cos(a)*(radius-off),y*.56,Math.sin(a)*(radius-off),x,y,z);
      rgb.push(dark.r,dark.g,dark.b,dark.r*.8,dark.g*.85,dark.b*.9);
      const c=dark.clone().lerp(pale,.27+Math.max(0,Math.sin(a*9.0+row))*.45); rgb.push(c.r,c.g,c.b);
      if(i<count){const n=i*3;indices.push(n,n+1,n+3,n+1,n+4,n+3,n+1,n+2,n+4,n+2,n+5,n+4);}
    }
    const g=new THREE.BufferGeometry(); g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
    g.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3));g.setIndex(indices);
    root.add(new THREE.Mesh(g,new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide,fog:false})));
  }
}

function firGeometry(seed, distant=false) {
  const random=seededRandom(seed*831+19), p=[], rgb=[];
  const wood=new THREE.Color('#584e50'), green=new THREE.Color('#29433f'), frost=new THREE.Color('#b0c4d5');
  const tri=(a,b,c,color)=>{p.push(...a,...b,...c);for(let i=0;i<3;i++)rgb.push(color.r,color.g,color.b);};
  for(let i=0;i<5;i++){
    const a=i*TAU/5,b=(i+1)*TAU/5;
    const stem=(t,y)=>[Math.cos(t)*(.027-y*.021)+y*y*.026,y,Math.sin(t)*(.027-y*.021)];
    tri(stem(a,0),stem(b,0),stem(a,.95),wood);tri(stem(b,0),stem(b,.95),stem(a,.95),wood);
  }
  const levels=(distant?4:7)+seed%2;
  for(let tier=0;tier<levels;tier++){
    const u=tier/levels, y=.21+u*.75, n=(distant?4:5)+(tier+seed)%3;
    for(let k=0;k<n;k++){
      const a=(k+random()*.24)*TAU/n+tier*2.39, reach=(1-u)**.91*(.31+random()*.22);
      const spread=.15-.075*u, lift=reach*(.04+random()*.26);
      const v=(t,d,h)=>[Math.cos(a)*t-Math.sin(a)*d+y*y*.026,y+h,Math.sin(a)*t+Math.cos(a)*d];
      const root=v(.005,0,0), end=v(reach,0,-lift), top=v(reach*.37,0,.044), center=v(reach*.70,0,.022-lift*.48);
      for(const side of [-1,1]) {
        const shoulder=v(reach*.29,side*spread*.65,-lift*.26), elbow=v(reach*.51,side*spread,-lift*.55);
        const split=v(reach*.63,side*spread*.62,-lift*.50), tip=v(reach*.85,side*spread*.56,-lift*.86);
        const dark=green.clone().multiplyScalar(.82+random()*.41);
        const snow=frost.clone().multiplyScalar(.69+random()*.32);
        tri(root,shoulder,top,dark);tri(shoulder,elbow,top,snow);tri(elbow,split,center,dark);
        tri(top,elbow,center,snow);tri(center,tip,end,snow);tri(center,split,tip,dark);
        if(!distant) tri(root,end,elbow,dark);
      }
    }
  }
  const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3));geometry.computeVertexNormals();return geometry;
}

function forest(track, root, random, clearings) {
  const group = new THREE.Group(); group.name = 'Spruce, fir and larch'; root.add(group);
  const geo = Array.from({length:3},(_,i)=>[firGeometry(i),firGeometry(i,true)]);
  const material = new THREE.MeshLambertMaterial({ vertexColors:true, side:THREE.DoubleSide, emissive:'#132237', emissiveIntensity:.21 });
  const bunches = new Map(), occupied = new Set(), bounds = geo.map(()=>[]);
  function pine(x,z,h,w) {
    if (track.nearestXZ(x,z) < 16.5 || clearings.some(([a,b,rx,rz])=>((x-a)/rx)**2+((z-b)/rz)**2<1)) return;
    if (z < -32 && z > -322 && Math.abs(x-skiCenter(z)) < skiHalf(z)) return;
    const j=track.jump, q=j.x0-x;
    if (q>37 && q<j.run-96 && Math.abs(z-j.z)<j.laneHalf(q)+11) return;
    if (Math.abs(track.creek(x,z).along)<12 && track.creek(x,z).weight>.3) return;
    const key=`${Math.round(x/5)}/${Math.round(z/5)}`;
    if (occupied.has(key)) return;
    occupied.add(key);
    const k=Math.floor(random()*geo.length), bx=Math.floor((x+850)/435), bz=Math.floor((z+745)/435);
    const far=track.nearestXZ(x,z,60)>55, id=`${bx}/${bz}/${far}`;
    if(!bunches.has(id)) bunches.set(id,geo.map(()=>[]));
    const yaw=random()*TAU, y=base(track,x,z)-.16, tint=.74+random()*.43;
    bunches.get(id)[k].push({x,y,z,h,w,yaw,tint});
    if (track.nearestXZ(x,z,28)<24 && random()<.28) bounds[k].push({x,y,z,h,w,yaw,tint});
  }
  for (let c=0;c<166;c++) {
    const x=-740+random()*1355,z=-644+random()*822,r=11+random()*55;
    if (z>75 && random()<.42) continue;
    const n=7+random()*21;
    for (let i=0;i<n;i++) {
      const a=random()*TAU,d=r*Math.sqrt(random()), h=5.0+12.9*random()**1.27;
      pine(x+d*Math.cos(a),z+d*Math.sin(a),h,h*(.49+random()*.31));
    }
  }
  const matrix=new THREE.Matrix4(), quaternion=new THREE.Quaternion(), axis=V(0,1,0), scale=V(0,0,0), position=V(0,0,0), tint=new THREE.Color();
  for (const [id,sets] of bunches) for (const [i,list] of sets.entries()) {
    if (!list.length) continue;
    const mesh=new THREE.InstancedMesh(geo[i][id.endsWith('/true')?1:0],material,list.length);
    list.forEach(({x,y,z,h,w,yaw,tint:l},j)=>{
      quaternion.setFromAxisAngle(axis,yaw);
      matrix.compose(position.set(x,y,z),quaternion,scale.set(w,h,w)); mesh.setMatrixAt(j,matrix);
      mesh.setColorAt(j,tint.setRGB(l*.87,l*.95,l));
    });
    mesh.computeBoundingSphere();mesh.userData.noBatch=true;group.add(mesh);
  }
  for (const list of bounds) for (const tree of list) {
    const {x,y,z,h,w,yaw}=tree, g=site(root,x,y,z,yaw);
    for (let k=0;k<7;k++) {
      const a=2.399*k, low=h*(.17+k*.077), r=w*(.23-k*.018);
      strut(g,M.beam,V(0,low,0),V(Math.cos(a)*r,low+h*.013,Math.sin(a)*r),Math.max(.026,h*.006));
    }
  }
}

function piste(track,root,random,towers) {
  const points=[], colors=[], indices=[], n=154, cols=20;
  const gray=new THREE.Color('#829cbd'), lit=new THREE.Color('#f9e5bc'), color=new THREE.Color();
  for(let i=0;i<=n;i++) {
    const z=-30-i*1.88, mid=skiCenter(z), w=skiHalf(z)*.93;
    for(let j=0;j<=cols;j++) {
      const u=j/cols*2-1,x=mid+w*u,y=base(track,x,z)+.10;
      points.push(x,y,z);
      const stripe = .46 + .38 * Math.cos(j*Math.PI*.92+z*.013), pass=.47+.37*Math.sin(z*.055+u);
      const light=slopeLight(towers,x,z)*(1-.50*smooth(Math.abs(u),.64,1));
      color.copy(gray).multiplyScalar(.92+.09*stripe+.04*pass).lerp(lit,light*.92);
      colors.push(color.r,color.g,color.b);
      if(i<n && j<cols){const k=i*(cols+1)+j,b=k+cols+1;indices.push(k,k+1,b,k+1,b+1,b);}
    }
  }
  const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(points,3));
  geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));geo.setIndex(indices);geo.computeVertexNormals();
  const mat=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.94,polygonOffset:true,polygonOffsetFactor:-1});
  const snow=new THREE.Mesh(geo,mat);snow.userData.noBatch=true;root.add(snow);
  for(let z=-54;z>-312;z-=34+random()*13) for(const side of [-1,1]) {
    const x=skiCenter(z)+side*skiHalf(z)*.75, p=site(root,x,base(track,x,z),z);
    box(p,M.steel,0,.95,0,.065,1.95,.065);
    box(p,side>0?M.redLight:M.ice,.27,1.69,0,.57,.34,.04).rotation.y=z*.12;
  }
}

function lift(track, root) {
  const x0=69,z0=-44, x1=304,z1=-468;
  const nodes=Array.from({length:8},(_,i)=>{
    const t=i/7,x=lerp(x0,x1,t),z=lerp(z0,z1,t), h=i===0?12:i===7?15:21+i%2*3;
    return {x,z,y:base(track,x,z),h};
  });
  const g=site(root,0,0,0), cables=[[],[]], carriers=[];
  const yaw=toward(V(x0,0,z0),V(x1,0,z1));
  const right=V(Math.cos(yaw),0,-Math.sin(yaw));
  for(const [i,n] of nodes.entries()){
    const s=site(g,n.x,n.y,n.z,yaw);
    if(i===0 || i===nodes.length-1) {
      chalet(root,n.x-8,n.y,n.z+1,yaw+(i?Math.PI:0),{w:14,d:13,h:5.7,station:true,label:i?'SUMMIT STATION':'GONDOLA'});
      box(s,M.stone,0,.5,0,11,1,17);
      box(s,M.steel,0,n.h-1.81,0,11,1.21,10);
      box(s,M.snow,0,n.h-1.15,.11,11.2,.18,9.6);
      for(const side of [-1,1]) for(const k of [-1,1]) box(s,M.steel,side*4.8,(n.h-1.5)*.5,k*4.2,.36,n.h-1.5,.36);
    } else {
      box(s,M.stone,0,.35,0,2.4,1.25,2.05);
      pole(s,M.steel,V(0,.15,0),V(0,n.h,0),1.46);
      box(s,M.steel,0,n.h-.42,0,10.8,.5,.54);
      for(const side of [-1,1]) {
        strut(s,M.steel,V(0,n.h-3.75,0),V(side*4.9,n.h-.28,0),.37);
        box(s,M.black,side*4.3,n.h-.04,0,1.23,.56,4.2);
        box(s,M.ice,side*4.92,n.h-.05,.5,.075,.20,.45);
      }
    }
    if(i>0) for(let side=0;side<2;side++) {
      const before=nodes[i-1], dx=(side?1:-1)*4.3;
      const a=V(before.x,before.y+before.h,before.z).addScaledVector(right,dx);
      const b=V(n.x,n.y+n.h,n.z).addScaledVector(right,dx);
      cables[side].push(cableLink(g,a,b,5.1));
    }
  }
  const forward=V(Math.sin(yaw),0,Math.cos(yaw));
  const route=new THREE.CurvePath();
  for(const span of cables[0]) route.add(span);
  const end0=cables[0].at(-1).getPoint(1),end1=cables[1].at(-1).getPoint(1);
  const turn=(a,b,sign)=>new THREE.QuadraticBezierCurve3(a,a.clone().lerp(b,.5).addScaledVector(forward,6*sign),b);
  route.add(turn(end0,end1,1));
  for(const span of [...cables[1]].reverse()) route.add(new THREE.QuadraticBezierCurve3(span.v2,span.v1,span.v0));
  route.add(turn(cables[1][0].getPoint(0),cables[0][0].getPoint(0),-1));
  const length=route.getLength();
  for(let i=0;i<13;i++) {
    const s=site(root,0,0,0);
    s.name=`Gondola cabin ${i+1}`;
    const special=i%4===3;
    pole(s,M.steel,V(.25,0,0),V(0,-1.43,0),.15);
    box(s,M.black,0,-1.31,0,1.37,.17,1.76);
    box(s,special?M.steel:M.red,0,-3.12,0,2.22,.73,2.72);
    box(s,M.black,0,-2.38,0,2.19,1.12,2.62);
    box(s,M.snow,0,-1.78,0,2.24,.17,2.65);
    for(const h of [-1,1]) {
      box(s,M.glass,0,-2.32,h*1.34,1.93,.78,.04);
      box(s,special?M.ice:M.softGold,h*1.11,-2.34,0,.037,.61,1.99);
      box(s,M.black,h*1.15,-2.29,0,.034,.72,.086);
    }
    batchLocal(s,{pbr:true});
    s.traverse(o=>{o.userData.noBatch=true;});
    carriers.push({mesh:s,phase:i/13});
  }
  function animate(seconds) {
    for(const {mesh,phase} of carriers) {
      const progress=(phase+seconds*5.4/length)%1;
      mesh.position.copy(route.getPoint(progress));
      const ahead=route.getPoint((progress+.001)%1), behind=route.getPoint((progress+.999)%1);
      mesh.rotation.y=Math.atan2(ahead.x-behind.x,ahead.z-behind.z);
      mesh.rotation.z=.032*Math.sin(seconds*1.08+phase*16);
    }
  }
  animate(0);
  return animate;
}

export function buildScenery(track, scene) {
  const root=new THREE.Group();root.name='Skinight resort at blue hour';scene.add(root);
  const random=seededRandom(5258);
  sky(scene,root,random);
  const facing=(t,lateral,height=0)=>{
    const s=track.sampleAt(t), p=track.surf(s,lateral,height);
    return site(root,p.x,p.y,p.z,Math.atan2(-s.tan.x,-s.tan.z));
  };
  const onGround=(x,z)=>base(track,x,z);
  for(const {s,lat,warm} of track.roadLamps){const p=track.surf(s,lat);floodlight(root,p.x,onGround(p.x,p.z),p.z,toward(p,s.pos),{warm,high:8.1+(s.i%5)*.53});}
  const towers=track.fieldLights.map(([litX,aimZ,spread,strength],i)=>{
    const mid=skiCenter(aimZ), onPiste=i<5;
    const x=onPiste?mid+skiHalf(aimZ)*(i%2?1:-1)*1.06:litX+(i%2?12:-13),z=aimZ+12;
    const aimX=onPiste?lerp(litX,mid,.74):litX;
    const high=14+i%4,warm=i%3!==1,y=onGround(x,z);
    floodlight(root,x,y,z,Math.atan2(aimX-x,aimZ-z),{high,warm,triple:true});
    return {x,y,z,high,warm,aimX,aimZ,spread,strength};
  });
  buildFloodlightHaze(track,root,towers.slice(0,5));
  const lodgeSites=[
    [12,-30,-.23,{w:25,d:13,h:6.6,label:'ALPINE LODGE'}],
    [42,-24,.16,{w:14,d:10,h:4.25,label:'SKI SCHOOL'}],[-24,-32,-.31,{w:15,d:12,h:4.2,label:'RENTALS'}],
    [-58,-28,-.31,{w:10,d:9,h:3.2}], [102,-29,.26,{w:11,d:9,h:3.8}],
    [216,-309,.26,{w:14,d:9,h:4.6,label:'PATROL'}],[-43,-316,Math.PI,{w:15,d:8,h:4.1,deck:false,label:'JUMP CONTROL'}],
    [-441,-93,1.6,{w:14,d:10,h:4.0,label:'WEST PATROL'}],[-523,-118,-.17,{w:9,d:8,h:3.2}],
    [392,-121,-1.2,{w:10,d:9,h:3.4,label:'LIFT MAINT.'}], [-557,-188,-1.2,{w:13,d:8,h:4.0,label:'WEST SHELTER'}],
  ];
  const clearings = [[64,-43,29,25],[306,-468,24,24],[88,-70,56,37],[-272,63,94,35],[-432,-85,51,37]];
  for(const [x,z,yaw,opts] of lodgeSites){
    chalet(root,x,onGround(x,z),z,yaw,{...opts,rng:random});clearings.push([x,z,opts.w*.68+7,opts.d*.66+8]);
  }
  for(let i=0;i<21;i++) {
    const row=Math.floor(i/8),x=-365+(i%8)*26+random()*15+row*37,z=60+row*39+random()*16;
    const yaw=Math.PI+random()*.8-.4,w=7.1+random()*6.3,d=6.6+random()*4.7,h=2.8+random()*1.5;
    chalet(root,x,onGround(x,z),z,yaw,{w,d,h,deck:i%4===0,rng:random});clearings.push([x,z,w*.66+3,d*.7+4]);
  }
  for(const [x,z,yaw] of [[91,-27,.2],[147,-93,2.2],[253,-319,1.5],[-424,-80,-.9],[-552,-213,-1.2]]) groomer(root,x,onGround(x,z),z,yaw);
  piste(track,root,random,towers);
  buildWindowSpill(track,root,lodgeSites);
  const animateSkiers=buildSkiers(track,root,skiCenter,skiHalf);
  animateSkiers(0);
  forest(track,root,random,clearings);
  buildGroundDetail(track,root,random,skiCenter,skiHalf,clearings);
  const animateLift=lift(track,root);

  const gate=facing(0,0), y=6.35;
  for(const side of [-1,1]) {
    box(gate,M.stone,side*11.8,.59,0,1.94,1.20,2.08);
    box(gate,M.beam,side*11.8,y*.5,0,.63,y,1.15);
    strut(gate,M.plank,V(side*11.8,4.48,.12),V(side*9.5,6.29,.12),.29);
    box(gate,M.softGold,side*11.8,4.75,.59,.18,2.01,.11);
  }
  box(gate,M.beam,0,y,0,24.8,.57,1.22);
  box(gate,M.snow,0,y+.34,0,24.9,.13,1.31);
  sign(gate,'ALPINE NIGHT','야간 스키 리조트',0,7.82,.18,16,2.64);
  const lamps=[];
  for(let i=0;i<5;i++) {
    const x=(2-i)*1.14;
    box(gate,M.black,x,y-.67,.05,.91,.56,.6);
    const lamp=box(gate,M.rubber,x,y-.64,.36,.53,.24,.046);lamp.userData.noBatch=true;lamps.push(lamp);
  }
  for(const {id,m,t} of track.data.braking) {
    const s=track.sampleAt(t),g=facing(t,s.hw+2.2);
    box(g,M.steel,0,1.04,0,.115,2.15,.12);sign(g,String(m),id,0,2.27,0,2.01,1.04,'#daeaf2');
  }
  for(const c of track.data.corners) for(let i=0;i<3;i++){
    const t=c.t0+(12+i*10)/track.length, s=track.sampleAt(t),g=facing(t,c.turn*(s.hw+2.2));
    box(g,M.steel,0,.72,0,.105,1.65,.12);
    sign(g,c.turn>0?'‹‹':'››',i===0?c.id:'',0,1.65,0,2.46,.83,'#ffc275');
  }
  const hairpin=track.data.corners.find(c=>c.id==='T5');
  for(const metres of [40,21,4]) {
    const t=hairpin.t0-metres/track.length,s=track.sampleAt(t),g=facing(t,hairpin.turn*(s.hw+2.8));
    box(g,M.steel,0,1.06,0,.13,2.18,.15);
    sign(g,'‹‹‹',metres===40?'헤어핀':'',0,2.36,0,3.15,1.17,'#ffbd72');
  }
  for(const t of [.431,.449,.467,.485,.503,.521]) {
    const s=track.sampleAt(t), marker=facing(t,s.hw+2.05);
    box(marker,M.steel,0,.74,0,.13,1.54,.13);
    box(marker,M.gold,0,1.38,0,.18,.27,.18);
    box(marker,M.snow,0,1.14,0,.16,.13,.16);
  }
  const bridge=track.data.bridge;
  for(let t=bridge.t0+.002;t<bridge.t1;t+=.0026) {
    const s=track.sampleAt(t);
    for(const side of [-1,1]) {
      const loc=track.surf(s,side*(s.hw+1.79));
      const post=site(root,loc.x,loc.y,loc.z,Math.atan2(s.tan.x,s.tan.z));
      box(post,M.steel,0,.21,0,.15,1.30,.19);
      box(post,M.ice,0,.78,0,.18,.11,.30);
      if(Math.round(t/.0026)%3===0) {
        const bottom=onGround(loc.x,loc.z);
        box(post,M.stone,0,(bottom-loc.y-1.2)*.5,0,1.1,Math.max(1.4,loc.y-bottom-1.2),1.51);
      }
    }
  }
  batchHarborScenery(root);
  return {
    colliders:[], collidersNear:()=>[], addCollider(){},
    collideCar(car){track.jumpLogic?.step(car);},
    animate(seconds){
      animateLift(seconds);
      animateSkiers(seconds);
      const race=globalThis.game?.race;
      for(let i=0;i<lamps.length;i++) lamps[i].material=race?.phase==='countdown'&&i<race.lights ? M.redLight : M.rubber;
    },
  };
}
