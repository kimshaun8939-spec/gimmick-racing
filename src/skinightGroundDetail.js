import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { box, palette as M, site } from './skinightStructures.js';

const TAU=Math.PI*2;
const ice=new THREE.MeshLambertMaterial({color:'#263c54',emissive:'#172c45',emissiveIntensity:.24});
const nativeRock=new THREE.MeshLambertMaterial({vertexColors:true});
const net=new THREE.MeshBasicMaterial({color:'#e97532',side:THREE.DoubleSide,transparent:true,depthWrite:false});

function rocks(track,root,random,clearings){
  const geo=new THREE.IcosahedronGeometry(1,1);
  const p=geo.attributes.position, colors=new Float32Array(p.count*3), c=new THREE.Color();
  for(let i=0;i<p.count;i++){
    const y=p.getY(i),x=p.getX(i),z=p.getZ(i);
    const s=.91+.15*Math.sin(x*8+z*12+y*5);
    p.setXYZ(i,x*s,y*(.84+.12*Math.sin(x*3+z*4)),z*s);
    c.set(y>.32+.22*Math.sin(x*6+z*4)?'#b7cada':'#48556b').multiplyScalar(.89+.14*Math.cos(z*12+x*9));
    c.toArray(colors,i*3);
  }
  geo.setAttribute('color',new THREE.BufferAttribute(colors,3));geo.computeVertexNormals();
  const sets=new Map(), nearJump=track.jump;
  function place(x,z,s,height=1){
    const d=track.nearestXZ(x,z,65);
    if(d<15.3 || clearings.some(([a,b,rx,rz])=>((x-a)/rx)**2+((z-b)/rz)**2<1)) return;
    const q=nearJump.x0-x;
    if(q>46&&q<nearJump.run-109&&Math.abs(nearJump.z-z)<nearJump.laneHalf(q)+6) return;
    const g=track.creek(x,z);
    if(Math.abs(g.along)<6&&g.weight>.6) return;
    const k=`${Math.floor((x+800)/200)}/${Math.floor((z+700)/200)}`;
    if(!sets.has(k))sets.set(k,[]);
    const y=track.heightAt(x,z), grade=Math.hypot(y-track.heightAt(x+2,z),y-track.heightAt(x,z+2))*.5;
    sets.get(k).push({x,z,y:y-s*(.18+Math.min(.57,grade*.51)),s,height,yaw:random()*TAU,tint:.68+random()*.47});
  }
  for (const [t0,t1,side,depth,size] of [[.13,.19,1,22,1.8],[.214,.277,-1,29,2.7],[.35,.46,1,22,4.4],
    [.42,.46,-1,29,2.6],[.56,.627,1,28,3.3],[.66,.694,-1,20,2.7],[.76,.823,1,19,1.8],[.86,.89,-1,18,1.3]]) {
    for(let t=t0;t<t1;t+=(3+random()*6)/track.length){
      const s=track.sampleAt(t), lat=side*(s.hw+7+random()*depth), a=track.surf(s,lat);
      if(random()>.15) place(a.x,a.z,size*(.56+random()*.93),.61+random()*.5);
      for(let n=0;n<4;n++){const r=2.5+random()*5,b=random()*TAU;place(a.x+Math.sin(b)*r,a.z+Math.cos(b)*r,.36+random()*1.09,.55+random()*.68);}
    }
  }
  for(let i=0;i<150;i++) {
    const x=-558+random()*980,z=-480+random()*690;
    if(z< -45 && z> -322 && Math.abs(x-(55-z*.64))<42) continue;
    place(x,z,.41+random()**1.7*3.3);
  }
  const o=new THREE.Object3D(), tint=new THREE.Color();
  for(const list of sets.values()){
    const m=new THREE.InstancedMesh(geo,nativeRock,list.length);
    list.forEach(({x,y,z,s,height,yaw,tint:l},i)=>{
      o.position.set(x,y,z);o.rotation.set(.10*Math.sin(x),yaw,.17*Math.cos(z));o.scale.set(s,s*height,s*.63);o.updateMatrix();
      m.setMatrixAt(i,o.matrix);m.setColorAt(i,tint.setRGB(l,l,l));
    });
    m.computeBoundingSphere();m.userData.noBatch=true;root.add(m);
  }
}

function safetyNets(track,root,center,half){
  const mat=net.clone();
  const canvas=document.createElement('canvas');canvas.width=canvas.height=64;
  const g=canvas.getContext('2d');g.strokeStyle='#ffffffbb';g.lineWidth=3.5;
  for(const sign of [-1,1]) for(let i=-1;i<=1;i++){
    g.beginPath();g.moveTo(i*64,sign>0?0:64);g.lineTo((i+1)*64,sign>0?64:0);g.stroke();
  }
  mat.map=new THREE.CanvasTexture(canvas);mat.map.wrapS=mat.map.wrapT=THREE.RepeatWrapping;
  const soft=new THREE.MeshStandardMaterial({color:'#d46b39',roughness:.9});
  for(const [start,end,side,bias] of [[-39,-110,-1,1.04],[-139,-206,1,.98],[-246,-308,-1,1.02]]){
    const points=[],uv=[],indices=[];
    let n=0;
    for(let z=start;z>=end;z-=3.2){
      const x=center(z)+side*half(z)*bias,y=track.heightAt(x,z);
      points.push(x,y+.13,z,x,y+1.49,z);uv.push(n*3.8,0,n*3.8,2.5);
      if(n%2===0)box(root,soft,x,y+.8,z,.083,1.67,.092);
      if(n){const k=n*2-2;indices.push(k,k+1,k+2,k+1,k+3,k+2);}
      n++;
    }
    const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(points,3));
    geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));geometry.setIndex(indices);
    const mesh=new THREE.Mesh(geometry,mat);mesh.userData.noBatch=true;root.add(mesh);
  }
}

function retaining(track,root,random){
  const wall=new THREE.MeshStandardMaterial({color:'#5e697a',roughness:1});
  for(const [start,end,side] of [[.379,.401,1],[.425,.444,1],[.612,.639,1],[.737,.763,-1]]){
    for(let t=start;t<end;t+=4.3/track.length){
      const s=track.sampleAt(t),p=track.surf(s,side*(s.hw+5.45));
      const y=track.heightAt(p.x,p.z), yaw=Math.atan2(s.tan.x,s.tan.z), h=.55+random()*.86;
      const g=site(root,p.x,y,p.z,yaw);
      box(g,wall,0,h*.37,0,1.86,h*1.06,4.35);
      box(g,M.snow,.035,h*.93,.03,2.04,.19,4.44);
      box(g,M.stone,.022,h*.14,0,1.91,.16,4.39);
      box(g,M.mortar,.1,h*.45,random()*.9-.45,1.91,.052,2.1);
    }
  }
  for(const [from,to] of [[.10,.14],[.59,.63],[.76,.818],[.886,.907]]) {
    for(let t=from;t<to;t+=(4.8+random()*3.8)/track.length){
      const s=track.sampleAt(t), p=track.surf(s,s.hw+1.94), y=track.heightAt(p.x,p.z)+.11;
      const g=site(root,p.x,y,p.z,Math.atan2(s.tan.x,s.tan.z));
      box(g,M.steel,0,.48,0,.095,1.16,.095);box(g,M.ice,0,1.02,0,.13,.12,.14);
    }
  }
}

function stream(track,root){
  const {bridgeMid:s}=track, p=[],indices=[],color=[];
  const a=new THREE.Color('#2a536d'),b=new THREE.Color('#7691a7'),c=new THREE.Color();
  for(let i=0;i<=72;i++){
    const d=-115+i*3.2;
    for(const u of [-1,-.45,.16,1]){
      const w=4.8+1.8*Math.sin(d*.061), k=8*Math.sin(d*.026)+u*w;
      const x=s.pos.x+s.right.x*d+s.tan.x*k,z=s.pos.z+s.right.z*d+s.tan.z*k;
      p.push(x,track.heightAt(x,z)+.065,z);
      c.copy(a).lerp(b,.26+Math.abs(u)*.58+.13*Math.sin(i*.72));color.push(c.r,c.g,c.b);
    }
    if(i<72)for(let k=0;k<3;k++){const n=i*4+k;indices.push(n,n+4,n+1,n+1,n+4,n+5);}
  }
  const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
  geo.setAttribute('color',new THREE.Float32BufferAttribute(color,3));geo.setIndex(indices);geo.computeVertexNormals();
  const m=ice.clone();m.vertexColors=true;m.side=THREE.DoubleSide;
  const mesh=new THREE.Mesh(geo,m);mesh.userData.noBatch=true;root.add(mesh);
}

function lamps(track,root){
  const glow=document.createElement('canvas');glow.width=glow.height=64;
  const g=glow.getContext('2d'),r=g.createRadialGradient(32,32,0,32,32,32);
  r.addColorStop(0,'rgba(255,213,166,.19)');r.addColorStop(.26,'rgba(253,170,99,.11)');
  r.addColorStop(.6,'rgba(245,145,67,.035)');r.addColorStop(1,'rgba(245,145,67,0)');g.fillStyle=r;g.fillRect(0,0,64,64);
  const map=new THREE.CanvasTexture(glow);map.colorSpace=THREE.SRGBColorSpace;
  const glows=[];
  for(const {s,lat,warm} of track.roadLamps){
    if(!warm || s.i%5>3)continue;
    const p=track.surf(s,lat), y=track.heightAt(p.x,p.z)+8.1+(s.i%5)*.53;
    glows.push([p.x,y,p.z,8.7,5.7]);
  }
  for(const [x,z] of [[-19,-19],[23,-20],[74,-38],[-282,59],[-449,-86]]){
    const y=track.heightAt(x,z), g=site(root,x,y,z);
    box(g,M.steel,0,1.51,0,.09,3.1,.09);
    box(g,M.gold,0,3.06,0,.31,.35,.31);
    box(g,M.black,0,3.27,0,.44,.11,.45);
    glows.push([x,y+3.08,z,6,4.8]);
  }
  const positions=[], corners=[], uv=[], indices=[];
  for(const [i,[x,y,z,w,h]] of glows.entries()) {
    for(const [u,v] of [[0,0],[1,0],[1,1],[0,1]]) {
      positions.push(x,y,z); corners.push((u-.5)*w,(v-.5)*h); uv.push(u,v);
    }
    const start=i*4;
    indices.push(start,start+1,start+2,start,start+2,start+3);
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute('glowCorner',new THREE.Float32BufferAttribute(corners,2));
  geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geometry.setIndex(indices);
  const material=new THREE.MeshBasicMaterial({map,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,toneMapped:false});
  material.onBeforeCompile=shader=>{
    shader.vertexShader='attribute vec2 glowCorner;\n'+shader.vertexShader.replace('#include <project_vertex>',`
      vec4 mvPosition = modelViewMatrix * vec4(transformed, 1.);
      mvPosition.xy += glowCorner;
      gl_Position = projectionMatrix * mvPosition;
    `);
  };
  const mesh=new THREE.Mesh(geometry,material);mesh.frustumCulled=false;mesh.userData.noBatch=true;root.add(mesh);
}

function roadsideReflectors(track,root){
  const sections=[
    [.105,1.14,.105,0,.57,'#ccdbe6'],
    [.114,.22,.114,0,.93,'#26384b'],
    [.078,.13,.012,-.058,.93,'#ffdc9a'],
    [.078,.13,.012,.058,.93,'#e1f1ff'],
  ];
  const parts=sections.map(([w,h,d,z,y,tint])=>{
    const piece=new THREE.BoxGeometry(w,h,d).translate(0,y,z);
    const rgb=new THREE.Color(tint).toArray();
    const colors=Array.from({length:piece.attributes.position.count},()=>rgb).flat();
    piece.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
    return piece;
  });
  const geometry=mergeGeometries(parts);
  for(const part of parts)part.dispose();
  const material=new THREE.MeshBasicMaterial({vertexColors:true,toneMapped:false});
  const posts=[];
  for(const side of [-1,1]) for(let distance=side>0?10:0;distance<track.length;distance+=17.5) {
    const s=track.sampleAt(distance/track.length), p=track.surf(s,side*(s.hw+1.86));
    if(track.onBridge(s) || track.jump.jumpNear(p,5)!==null) continue;
    p.y=track.heightAt(p.x,p.z)+.05;
    const matrix=new THREE.Matrix4().makeRotationY(Math.atan2(s.tan.x,s.tan.z));
    posts.push(matrix.setPosition(p));
  }
  const mesh=new THREE.InstancedMesh(geometry,material,posts.length);
  posts.forEach((matrix,i)=>mesh.setMatrixAt(i,matrix));
  mesh.computeBoundingSphere();mesh.userData.noBatch=true;root.add(mesh);
}

export function buildGroundDetail(track,root,random,center,half,clearings){
  rocks(track,root,random,clearings);
  safetyNets(track,root,center,half);
  retaining(track,root,random);
  stream(track,root);
  roadsideReflectors(track,root);
  lamps(track,root);
}
