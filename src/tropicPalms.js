import * as THREE from 'three';
import { broadleafGeometry } from './gfxTrees.js';
import { bakeBeachShadows } from './tropicBeach.js';

const tau=2*Math.PI;
const vector=(x,y,z)=>new THREE.Vector3(x,y,z);

export function randomFrom(seed) {
  return () => ((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
}

function palmGeometry(variant,small) {
  const random=randomFrom(760+variant*87);
  const points=[], colors=[];
  const tri=(a,b,c,col)=>{
    points.push(a.x,a.y,a.z,b.x,b.y,b.z,c.x,c.y,c.z);
    for(let i=0;i<3;i++) colors.push(col.r,col.g,col.b);
  };
  const ring=(h,a)=>{
    const r=.029-.015*h+.021*Math.exp(-16*h);
    const lean=(.16+variant*.031)*h*h;
    return vector(lean+Math.cos(a)*r,h,Math.sin(a)*r+.045*h*h);
  };
  const bark=new THREE.Color('#81654b');
  const rings=small?8:18;
  for(let i=0;i<rings;i++) for(let j=0;j<6;j++) {
    const a=j/6*tau,b=(j+1)/6*tau;
    const pa=ring(i/rings,a),pb=ring(i/rings,b),qa=ring((i+1)/rings,a),qb=ring((i+1)/rings,b);
    const col=bark.clone().multiplyScalar(.78+.39*random());
    tri(pa,qa,pb,col);tri(pb,qa,qb,col);
  }
  const top=ring(1,0);
  const greens=['#507e3c','#396638','#6f9140','#7f9848'].map(c=>new THREE.Color(c));
  const dried=new THREE.Color('#967347');
  const fronds=small?8:13, leaflets=small?7:17;
  for(let i=0;i<fronds;i++) {
    const a=i*2.399+.34*variant, d=vector(Math.cos(a),0,Math.sin(a)), side=vector(-d.z,0,d.x);
    const layer=i%3, length=(.48+.17*random())*(layer===2?.66:1);
    const drop=layer===0?.28:layer===1?.16:.018;
    const lift=.28-.068*(layer===0?1:0)+.06*random();
    const spine=t=>top.clone().addScaledVector(d,t*length).add(vector(0,Math.sin(Math.PI*t)*lift-drop*t,.024*t*t));
    const col=i===4&&!small?dried:greens[i%greens.length];
    for(let j=0;j<leaflets;j++) {
      const t=.06+j*.88/leaflets, next=t+.88/leaflets;
      const p=spine(t),q=spine(next), hub=spine(t-.027);
      const widen=(.10+.032*random())*(Math.sin(Math.PI*t)**.8)*(.98+(layer===2?-.33:0));
      for(const sign of [-1,1]) {
        const m=p.clone().addScaledVector(d,.055*length).addScaledVector(side,sign*widen*.53);
        const end=p.clone().addScaledVector(d,.14*length*(1-t)+.027).addScaledVector(side,sign*widen).add(vector(0,-.032-.012*t,0));
        const color=col.clone().multiplyScalar(.83+.28*random());
        tri(hub,m,q,color);tri(m,end,q,color.clone().multiplyScalar(.88));
      }
      const a=p.clone().addScaledVector(side,.006*(1-t)), b=q.clone().addScaledVector(side,.005*(1-t));
      tri(p,q,a,greens[3]);tri(a,q,b,greens[3]);
    }
    tri(spine(.92).addScaledVector(side,-.025),spine(1.03),spine(.92).addScaledVector(side,.024),col);
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(points,3));
  g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  g.computeVertexNormals();
  return g;
}

function plantsGeometry() {
  const positions=[], colors=[];
  const tones=['#9ca255','#607742','#778747','#b2a164'].map(c=>new THREE.Color(c));
  const random=randomFrom(381);
  for(let i=0;i<15;i++) {
    const angle=i*2.399, radius=.18+.24*random(), h=.28+.73*random();
    const c=tones[i%4];
    const base=vector(Math.cos(angle)*radius*.12,0,Math.sin(angle)*radius*.12);
    const tip=vector(Math.cos(angle)*radius*1.3,h,Math.sin(angle)*radius*1.3);
    const m=base.clone().lerp(tip,.55);
    const side=vector(-Math.sin(angle)*.038,0,Math.cos(angle)*.038);
    const a=m.clone().add(side), b=m.clone().sub(side);
    positions.push(...base,...a,...b,...a,...tip,...b);
    for(let j=0;j<6;j++) colors.push(c.r,c.g,c.b);
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  g.computeVertexNormals();
  return g;
}

function understoryGeometry() {
  const positions=[], colors=[], random=randomFrom(842);
  const green=['#376b45','#4b8546','#678d3c','#6b9a53'].map(c=>new THREE.Color(c));
  const orange=new THREE.Color('#c76732'), yellow=new THREE.Color('#df9a43');
  const tri=(a,b,c,tint)=>{
    positions.push(...a,...b,...c);
    for(let i=0;i<3;i++) colors.push(tint.r,tint.g,tint.b);
  };
  for (let i=0;i<13;i++) {
    const angle=i*2.399, r=.28+.62*random(), h=.41+.53*random();
    const dir=vector(Math.cos(angle),0,Math.sin(angle));
    const across=vector(-dir.z,0,dir.x);
    const base=dir.clone().multiplyScalar(.07);
    const shoulder=dir.clone().multiplyScalar(r*.58).setY(h);
    const tip=dir.clone().multiplyScalar(r).setY(h*.82);
    const left=shoulder.clone().addScaledVector(across,.16).add(vector(0,-.05,0));
    const right=shoulder.clone().addScaledVector(across,-.16).add(vector(0,-.05,0));
    const tint=green[i%green.length];
    tri(base,left,shoulder,tint);tri(left,tip,shoulder,tint);
    tri(base,shoulder,right,tint.clone().multiplyScalar(.78));
    tri(right,shoulder,tip,tint.clone().multiplyScalar(.78));
    if(i%5!==0) continue;
    const top=dir.clone().multiplyScalar(.43).setY(h+.31);
    const foot=dir.clone().multiplyScalar(.14).setY(.38);
    tri(foot,top,top.clone().addScaledVector(across,.024),green[0]);
    for(let k=0;k<3;k++) {
      const petal=top.clone().add(vector(0,k*.085,0));
      const edge=petal.clone().addScaledVector(across,k%2?.13:-.13).add(vector(0,.11,0));
      tri(petal,edge,petal.clone().add(vector(0,.12,0)),k===2?yellow:orange);
    }
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  geometry.computeVertexNormals();
  return geometry;
}

function clusters(parent,sites,factory,material,chunk=230,casts=false) {
  const groups=new Map(), dummy=new THREE.Object3D();
  for(const s of sites) {
    const key=Math.floor(s.x/chunk)+':'+Math.floor(s.z/chunk)+':'+s.variant;
    if(!groups.has(key)) groups.set(key,[]);
    groups.get(key).push(s);
  }
  const cache=new Map();
  for(const list of groups.values()) {
    const v=list[0].variant;
    if(!cache.has(v)) cache.set(v,factory(v));
    const m=new THREE.InstancedMesh(cache.get(v),material,list.length);
    m.receiveShadow=true;
    m.castShadow=casts;
    list.forEach((s,i)=>{
      dummy.position.set(s.x,s.y,s.z);
      dummy.rotation.set(0,s.angle,0);
      dummy.scale.set(s.size*s.width,s.size,s.size*s.width);
      dummy.updateMatrix();
      m.setMatrixAt(i,dummy.matrix);
    });
    m.computeBoundingSphere();
    parent.add(m);
  }
}

export function buildPalms(track,parent) {
  const random=randomFrom(54721), near=[], far=[], scrub=[], stones=[], shrubs=[], forest=[];
  const palmMaterial=new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,roughness:1});
  const rockMaterial=new THREE.MeshStandardMaterial({color:'#a29072',roughness:.96,flatShading:true});
  const branch=track.branch;
  function clear(x,z,min=4) {
    const s=track.nearestWithin(x,z,24);
    if(s && Math.hypot(x-s.pos.x,z-s.pos.z)<s.hw+min) return false;
    if(x < -163 && x > -316 && z > -67 && z < 94 &&
      branch.some(s=>Math.hypot(x-s.pos.x,z-s.pos.z)<12)) return false;
    // Leave the harbour road and the houses' footpaths open.
    if(x < -360 && z>45 && z<184) return false;
    const y=track.heightAt(x,z);
    return y>1.43 && Math.hypot(track.heightAt(x+2,z)-y,track.heightAt(x,z+2)-y)<1.6;
  }
  const site=(x,z,size,v)=>({x,z,y:track.heightAt(x,z)-.17,size,variant:v,angle:random()*tau,width:.79+random()*.38});
  function palm(x,z,s,farTree=false) {
    if(clear(x,z,6)) (farTree?far:near).push(site(x,z,s,farTree?0:Math.floor(random()*3)));
  }
  for(let i=0;i<track.sampleCount;i+=6) {
    const s=track.S(i), {x,z}=s.pos;
    for(const side of [-1,1]) {
      const beach=z>205 && Math.abs(s.tan.x)>.81;
      const bluff=z<-238 && x<190 && side>0;
      const outside=beach&&side>0;
      const distance=s.hw+7+random()*(beach?31:46);
      const p=track.surf(s,side*distance);
      if(!bluff && random()<(outside?.33:beach?.88:.87)) {
        palm(p.x,p.z,6+12*random());
        if(!outside && random()<.42) palm(p.x-6+random()*12,p.z-8+random()*16,6+9*random());
      }
      const skip=(z>205&&side>0&&random()<.34);
      if(!skip) for(let j=0;j<6;j++) {
        const b=track.surf(s,side*(s.hw+3.7+random()*45));
        b.addScaledVector(s.tan,random()*11-5.5);
        if(clear(b.x,b.z,2.6)) {
          const list=random()<.15?stones:scrub;
          list.push(site(b.x,b.z,list===stones?.5+random()**3*3:.68+random()**1.4*1.62,0));
        }
      }
    }
  }
  for(let i=0;i<1370;i++) {
    const x=-449+random()*875,z=-275+random()*550;
    const s=track.nearestWithin(x,z,68);
    if(s&&Math.hypot(x-s.pos.x,z-s.pos.z)<35) continue;
    const cluster=.5+.26*Math.sin(.032*x+.046*z)+.22*Math.cos(.072*x-.026*z);
    if(random()<cluster) palm(x,z,6+random()*11,true);
  }
  for(let i=5;i<track.sampleCount;i+=7) {
    const s=track.S(i);
    if(s.pos.z>216 || s.pos.z<-244 || s.pos.x < -365 && s.pos.z > -55) continue;
    for(const side of [-1,1]) {
      const p=track.surf(s,side*(s.hw+8+random()*25));
      if(!clear(p.x,p.z,7) || track.heightAt(p.x,p.z)<3.2) continue;
      shrubs.push(site(p.x,p.z,2.5+random()*3.8,0));
      if(random()<.53) shrubs.push(site(p.x+2,p.z+1.7,2+random()*1.8,0));
    }
  }
  for (const [m, offset, size] of [[39,8,15], [147,5.8,16], [205,7.3,17], [280,6.3,14],
    [359,5.5,16], [433,7.1,18], [509,6.5,15], [554,6.2,17]]) {
    const s = track.sampleAt(m/track.length);
    const p = track.surf(s,s.hw+offset);
    if (!near.some(tree=>Math.hypot(tree.x-p.x,tree.z-p.z)<6)) {
      near.push(site(p.x,p.z,size,Math.floor(random()*3)));
    }
  }
  bakeBeachShadows(near,palmGeometry,track);
  // Two denser groves break up the pale hills between the forest bends.
  for (const [corner,side,first,last] of [[2,-1,-13,50],[3,1,-33,44]]) {
    for(let m=first;m<=last;m+=5) {
      const s=track.sampleAt(track.data.corners[corner].t0+m/track.length);
      for(const row of [0,1,2]) {
        const p=track.surf(s,side*(s.hw+6.6+row*4.2+3.0*random()));
        p.addScaledVector(s.tan,(random()-.5)*4.5);
        if(!clear(p.x,p.z,5.5)) continue;
        forest.push(site(p.x,p.z,1.6+1.8*random(),0));
        if(row===2 && m%3===0) shrubs.push(site(p.x,p.z,5.8+2.7*random(),0));
        if(row===1 && m%4===0) stones.push(site(p.x,p.z,2.5+2.6*random(),0));
      }
    }
  }
  clusters(parent,near,v=>palmGeometry(v,false),palmMaterial,250,true);
  clusters(parent,far,()=>palmGeometry(2,true),palmMaterial,310);
  clusters(parent,shrubs,()=>broadleafGeometry(2,false,{leaf:'#5c804b',segments:6,rings:4}),palmMaterial,270);
  clusters(parent,scrub,plantsGeometry,palmMaterial,230);
  clusters(parent,forest,understoryGeometry,palmMaterial,230);
  clusters(parent,stones,()=>new THREE.DodecahedronGeometry(.82,0).scale(1,.53,.77),rockMaterial,230);
}
