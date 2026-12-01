import * as THREE from 'three';
import { seededRandom } from './glacierTrack.js';
import { stoneMaterial, roofMaterial, foliageMaterial } from './castleMaterials.js';

export const V=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);
export const up=V(0,1,0);
const tau=Math.PI*2;

function roofGeometry() {
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute([
    -.5,0,-.5, .5,0,-.5, 0,1,-.5, -.5,0,.5, .5,0,.5, 0,1,.5,
  ],3));
  geometry.setIndex([0,2,1, 3,4,5, 0,3,5,0,5,2, 1,2,5,1,5,4, 0,1,4,0,4,3]);
  const g=geometry.toNonIndexed();
  g.computeVertexNormals();
  return g;
}

function leafSprayGeometry() {
  const positions=[], indices=[];
  for(let i=0;i<11;i++){
    const a=i*2.39996, r=.20+.67*Math.sqrt(i/10);
    const x=Math.cos(a)*r, z=Math.sin(a)*r, y=.57-r*.67+.14*Math.sin(i*3.1);
    const start=positions.length/3;
    const reach=.34+.13*Math.cos(i*4);
    for(const [u,v,w] of [[-.48,0,0],[0,.18,-.8],[.65,0,0],[0,-.14,.78],[0,.30,0]]){
      positions.push(x+reach*(u*Math.cos(a)-w*Math.sin(a)),y+v,z+reach*(u*Math.sin(a)+w*Math.cos(a)));
    }
    for(let j=0;j<4;j++)indices.push(start+j,start+4,start+(j+1)%4);
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  g.setIndex(indices);g.computeVertexNormals();
  return g;
}

function cypressGeometry() {
  const g=new THREE.LatheGeometry([
    [.04,0],[.44,.06],[.73,.19],[.64,.32],[.82,.42],[.67,.53],
    [.61,.66],[.49,.76],[.37,.84],[.20,.94],[0,1],
  ].map(([x,y])=>new THREE.Vector2(x,y)),9);
  const p=g.attributes.position;
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
    const r=1+.12*Math.sin(Math.atan2(z,x)*3+y*13);
    p.setXYZ(i,x*r+.12*y*y,y-.46,z*r);
  }
  g.computeVertexNormals();
  return g;
}

export function sceneryKit(parent,track) {
  const rough=new THREE.MeshStandardMaterial({roughness:.91});
  const stone=stoneMaterial();
  const leaves=foliageMaterial(), tiles=roofMaterial();
  const sprays=foliageMaterial();
  sprays.side=THREE.DoubleSide;
  const archStone=stoneMaterial();
  const geometry={ box:new THREE.BoxGeometry(), beam:new THREE.CylinderGeometry(.43,.52,1,7),
    tower:new THREE.CylinderGeometry(.47,.52,1,14), cylinder:new THREE.CylinderGeometry(.5,.5,1,12),
    crown:new THREE.IcosahedronGeometry(1,1), twig:new THREE.IcosahedronGeometry(1,0),
    spray:leafSprayGeometry(), cypress:cypressGeometry(),
    cone:new THREE.ConeGeometry(.5,1,10), roof:roofGeometry() };
  const buckets=new Map(), cachedColors=new Map(), shadows=[];
  const matrix=new THREE.Matrix4(), q=new THREE.Quaternion();
  const colorFor=tone=>{
    if(!cachedColors.has(tone)) cachedColors.set(tone,new THREE.Color(tone));
    return cachedColors.get(tone);
  };
  function shape(kind,p,size,color,yaw=0,rotation=null,material='plain'){
    const cell=kind==='crown'||kind==='twig'||kind==='spray'||kind==='cypress'?205:250;
    const key=`${kind}/${material}/${Math.floor(p.x/cell)}/${Math.floor(p.z/cell)}`;
    if(!buckets.has(key))buckets.set(key,{kind,material,items:[]});
    q.setFromAxisAngle(up,yaw);
    matrix.compose(p,rotation||q,size);
    buckets.get(key).items.push([matrix.clone(),colorFor(color)]);
  }
  function link(a,b,width,color,kind='beam',material='plain'){
    const d=b.clone().sub(a), size=d.length();
    const q=new THREE.Quaternion().setFromUnitVectors(up,d.divideScalar(size));
    shape(kind,a.clone().lerp(b,.5),V(width,size,width),color,0,q,material);
  }
  function finish(){
    for(const {kind,material,items} of buckets.values()){
      const mat=material==='stone'?stone:material==='tiles'?tiles:kind==='spray'?sprays:
        kind==='crown'||kind==='cypress'?leaves:rough;
      const m=new THREE.InstancedMesh(geometry[kind],mat,items.length);
      items.forEach(([matrix,color],i)=>{m.setMatrixAt(i,matrix);m.setColorAt(i,color);});
      m.receiveShadow=true;
      m.userData.noBatch=true;
      m.computeBoundingSphere();
      parent.add(m);
    }
  }
  function paintShadows(){
    const pos=[],ids=[],colors=[], n=13;
    const vertex=(x,z,alpha)=>{
      const s=track.nearest(V(x,0,z)).sample;
      const side=(x-s.pos.x)*s.right.x+(z-s.pos.z)*s.right.z;
      const y=Math.abs(side)<s.hw+.65
        ?s.pos.y-((x-s.pos.x)*s.up.x+(z-s.pos.z)*s.up.z)/s.up.y
        :track.heightAt(x,z);
      pos.push(x,y+.075,z);colors.push(.087,.070,.035,alpha);
    };
    for(const [p,w,d,a] of shadows){
      if(track.nearestXZ(p.x,p.z,75)>63)continue;
      const k=pos.length/3;
      vertex(p.x,p.z,a);
      for(const scale of [.58,1])for(let i=0;i<n;i++){
        const t=i/n*tau;
        vertex(p.x+w*scale*Math.cos(t),p.z+d*scale*Math.sin(t),scale===1?0:a*.55);
      }
      for(let i=0;i<n;i++){
        const j=(i+1)%n;
        ids.push(k,k+j+1,k+i+1,k+i+1,k+j+1,k+i+1+n,k+j+1,k+j+1+n,k+i+1+n);
      }
    }
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
    g.setAttribute('color',new THREE.Float32BufferAttribute(colors,4));g.setIndex(ids);
    const m=new THREE.Mesh(g,new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide,
      transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-1}));
    m.userData.noBatch=true;parent.add(m);
  }
  return {shape,link,finish,archStone,paintShadows,shadow:(p,r,d,a)=>shadows.push([p,r,d,a])};
}

export function basis(p,yaw){
  const c=Math.cos(yaw),s=Math.sin(yaw);
  return (x,y,z)=>V(p.x+x*c+z*s,p.y+y,p.z-x*s+z*c);
}

export function tree(kit,p,size,seed,type='oak'){
  const rng=seededRandom(seed), {shape,link}=kit;
  const cypress=type==='cypress';
  const tones=['#4c5a36','#647342','#737747','#536646','#85804a','#757d4e'];
  const bark=cypress?'#6d5a47':'#776550';
  kit.shadow(p.clone().add(V(size*.35,0,-size*.42)),size*.43,size*.56,.23);
  const yaw=rng()*tau;
  if(cypress){
    const trunk=p.clone().add(V(.018*size,.43*size,0));
    link(p,trunk,size*.063,bark);
    shape('cypress',p.clone().add(V(0,size*.53,0)),V(size*.17,size*.89,size*.16),'#455b3a',yaw);
    shape('cypress',p.clone().add(V(size*.045,size*.43,-size*.028)),V(size*.115,size*.58,size*.125),'#536443',yaw+1.4);
    return;
  }
  const lean=V((rng()-.5)*size*.19, size*.42,(rng()-.5)*size*.18);
  const crotch=p.clone().add(lean), bend=p.clone().addScaledVector(lean,.53);
  link(p,bend,size*.125,bark);link(bend,crotch,size*.090,bark);
  for(let j=0;j<5;j++){
    const a=yaw+j*2.399+rng()*.49, reach=size*(.17+.13*rng());
    const out=(angle,rise,distance)=>V(Math.cos(angle)*distance,rise,Math.sin(angle)*distance);
    const anchor=crotch.clone().lerp(bend,.36*rng());
    const elbow=anchor.clone().add(out(a,size*(.14+.13*rng()),reach*.63));
    link(anchor,elbow,size*(.042+.017*rng()),bark);
    for(const side of [-1,1]){
      const tip=elbow.clone().add(out(a+side*.62,size*(.09+.09*rng()),reach*.72));
      link(elbow,tip,size*.023,bark);
      const leaf=size*(.24+rng()*.14);
      shape('spray',tip.clone().add(V(0,size*.047,0)),V(leaf,leaf*.90,leaf*.88),tones[(j+(side+1)*2)%5],a+side);
    }
  }
  const top=crotch.clone().add(V(size*.046,size*.43,-size*.043));
  link(crotch,top,size*.044,bark);
  shape('spray',top,V(size*.38,size*.34,size*.36),tones[5],yaw);
}

export function opening(parent,mat,p,yaw,width,spring,rise,outer,height,depth,tone){
  const arch=new THREE.Shape(), h=width/2;
  arch.moveTo(-outer,0); arch.lineTo(-h,0); arch.lineTo(-h,spring);
  for(let i=1;i<=18;i++){
    const a=Math.PI*(1-i/18);
    arch.lineTo(h*Math.cos(a),spring+rise*Math.sin(a));
  }
  arch.lineTo(h,0); arch.lineTo(outer,0); arch.lineTo(outer,height); arch.lineTo(-outer,height); arch.closePath();
  const g=new THREE.ExtrudeGeometry(arch,{depth,bevelEnabled:false,curveSegments:14});
  g.translate(0,0,-depth/2);
  const m=new THREE.Mesh(g,mat);
  m.material=mat.clone();
  m.material.onBeforeCompile=mat.onBeforeCompile;
  m.material.customProgramCacheKey=mat.customProgramCacheKey;
  m.material.color.set(tone);
  m.position.copy(p);m.rotation.y=yaw;m.receiveShadow=true;m.userData.noBatch=true;
  parent.add(m);
}

export function sign(parent,p,face,headline,foot='',kind='direction'){
  const { canvas, ctx }=(() => {const c=document.createElement('canvas');c.width=512;c.height=192;return {canvas:c,ctx:c.getContext('2d')};})();
  const small=kind==='distance';
  ctx.fillStyle=kind==='gate'?'#173f3d':'#30382e';ctx.fillRect(0,0,512,192);
  ctx.strokeStyle=kind==='gate'?'#9be5cd':'#c6a574';ctx.lineWidth=5;ctx.strokeRect(10,10,492,172);
  ctx.strokeStyle='#e4cea16e';ctx.lineWidth=1.5;ctx.strokeRect(19,19,474,154);
  ctx.fillStyle='#f8ecd8';ctx.textAlign='center';ctx.textBaseline='middle';
  ctx.font=`bold ${small?106:foot?56:73}px Georgia`;
  ctx.fillText(headline,256,foot?81:101,458);
  if(foot){ctx.fillStyle=kind==='gate'?'#a7e4cc':'#d5bc97';ctx.font='bold 31px Arial';ctx.fillText(foot,256,141,470);}
  const tex=new THREE.CanvasTexture(canvas);tex.colorSpace=THREE.SRGBColorSpace;tex.anisotropy=4;
  const w=small?2.85:kind==='gate'?8.3:6.6;
  const m=new THREE.Mesh(new THREE.PlaneGeometry(w,w*192/512),new THREE.MeshBasicMaterial({map:tex,side:THREE.DoubleSide}));
  m.position.copy(p);m.rotation.y=Math.atan2(face.x,face.z);parent.add(m);
  return w;
}

