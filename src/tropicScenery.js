import * as THREE from 'three';
import { box, beam, frame } from './harborKit.js';
import { buildHarbor, panel } from './tropicHarbor.js';
import { buildPalms, randomFrom } from './tropicPalms.js';
import { addBeachReflectors } from './tropicBeach.js';
import { addTideSigns } from './tropicTideSigns.js';
import { batchLocal } from './staticBatch.js';

const V=(x,y,z)=>new THREE.Vector3(x,y,z);
const standard=(color,roughness=.85)=>new THREE.MeshStandardMaterial({color,roughness});
const white=standard('#eee7d4'), dark=standard('#28494a'), teal=standard('#398f84');
const coral=standard('#dc8f67'), rail=standard('#7b8577');
const tau=Math.PI*2;

function sky(scene,root) {
  scene.fog=new THREE.Fog('#add9e6',280,1640);
  scene.background=new THREE.Color('#85c4e3');
  const sun=scene.children.find(c=>c.isDirectionalLight);
  if(sun) {
    sun.color.set('#fff5e4');
    sun.intensity=2.14;
    sun.position.set(-47,74,36);
  }
  const am=scene.children.find(c=>c.isHemisphereLight);
  if(am) {
    am.color.set('#d7eeff');
    am.groundColor.set('#7b8c6a');
    am.intensity=1.55;
  }
  const material=new THREE.ShaderMaterial({
    side:THREE.BackSide,depthWrite:false,
    uniforms:{
      horizon:{value:new THREE.Color('#b8e1e9')}, zenith:{value:new THREE.Color('#479bd8')},
      clouds:{value:new THREE.Color('#fffdf0')},
    },
    vertexShader:`
      varying vec3 direction;
      void main() {
        direction=position;
        gl_Position=projectionMatrix*viewMatrix*vec4(cameraPosition+position,1.);
        gl_Position.z=gl_Position.w;
      }
    `,
    fragmentShader:`
      uniform vec3 horizon,zenith,clouds;
      varying vec3 direction;
      float h(vec2 p) {
        vec3 a=fract(vec3(p.xyx)*.1031);
        a+=dot(a,a.yzx+33.33);
        return fract((a.x+a.y)*a.z);
      }
      float n(vec2 p) {
        vec2 i=floor(p),f=fract(p);
        f=f*f*(3.-2.*f);
        return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);
      }
      void main() {
        vec3 d=normalize(direction), col=mix(horizon,zenith,pow(max(0.,d.y),.70));
        vec2 p=d.xz/(max(d.y,0.)+.12)*2.1;
        float sum=.60*n(p*.76+8.)+.24*n(p*1.9)+.11*n(p*4.7)+.05*n(p*10.);
        float bank=smoothstep(.525,.715,sum)*smoothstep(.015,.11,d.y)*(1.-.42*smoothstep(.35,.78,d.y));
        vec3 cloud=mix(horizon*.91,clouds,smoothstep(.54,.72,sum+.08*n(p*3.)));
        col=mix(col,cloud,bank*.92);
        float disc=dot(d,normalize(vec3(-.46,.69,.38)));
        col=mix(col,clouds,pow(max(disc,0.),28.)*.19+smoothstep(.99955,.9998,disc)*.75);
        gl_FragColor=vec4(col,1.);
        #include <colorspace_fragment>
      }
    `,
  });
  const dome=new THREE.Mesh(new THREE.SphereGeometry(30,28,18),material);
  dome.frustumCulled=false;
  dome.renderOrder=-100;
  dome.userData.noBatch=true;
  root.add(dome);
}

function offshore(parent) {
  function island(cx,cz,xRadius,zRadius,height,volcano) {
    const xyz=[], rgb=[], indices=[];
    const rings=26,slices=59;
    const base=new THREE.Color(volcano?'#536e75':'#66918c'), green=new THREE.Color('#769887');
    const rock=new THREE.Color('#827d75'), capped=new THREE.Color('#99978b'), sand=new THREE.Color('#c6c7b1');
    const c=new THREE.Color();
    for(let r=0;r<=rings;r++) for(let k=0;k<=slices;k++) {
      const t=r/rings,a=k/slices*tau;
      const wiggle=.94+.074*Math.sin(a*5+.1)+.055*Math.cos(a*3)+.03*Math.sin(a*11);
      const z=cz+Math.sin(a)*zRadius*t*wiggle,x=cx+Math.cos(a)*xRadius*t*wiggle;
      const hill=(1-t)**(volcano?1.45:2.3), cr=volcano?.26*Math.exp(-((t/.12)**2)) : 0;
      const ridges=(.105*Math.cos(a*8+t*6)+.074*Math.cos(a*15-t*3)+.07*Math.sin(a*5))*Math.sin(Math.PI*t);
      const h=height*(hill-cr+ridges*(volcano?1:.8))+.9-1.4*t;
      xyz.push(x,h,z);
      c.copy(base).lerp(green,Math.max(0,.44+.25*Math.cos(a*.91+t*30)+1.8*ridges));
      c.lerp(rock,THREE.MathUtils.smoothstep(h,height*.40,height*.72)*.86);
      c.lerp(capped,THREE.MathUtils.smoothstep(h,height*.55,height*.75)*Math.max(0,.22+2.7*ridges));
      c.lerp(sand,1-THREE.MathUtils.smoothstep(h,1,8));
      rgb.push(c.r,c.g,c.b);
      if(r&&k) { const j=r*(slices+1)+k;indices.push(j-slices-2,j-slices-1,j-1,j-slices-1,j,j-1); }
    }
    const geo=new THREE.BufferGeometry();
    geo.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3));
    geo.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3));
    geo.setIndex(indices);geo.computeVertexNormals();
    const m=new THREE.Mesh(geo,new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide,fog:false}));
    m.userData.noBatch=true;parent.add(m);
  }
  island(503,-887,247,177,212,true);
  island(667,-867,159,101,72,false);
  island(-460,-762,160,83,68,false);
  island(114,780,206,119,52,false);
  island(628,509,181,78,36,false);
}

function routeFrame(parent,track,s,lat) {
  const p=track.surf(s,lat);
  const y=Math.max(track.heightAt(p.x,p.z),p.y-.7);
  return frame(parent,p.x,y,p.z,Math.atan2(-s.tan.x,-s.tan.z));
}

function signPost(parent,track,s,lat,w,title,sub,accent,raise=0) {
  const p=routeFrame(parent,track,s,lat);
  for(const side of [-1,1]) box(p,dark,side*w*.34,1.27+raise*.5,0,.16,2.54+raise,.167);
  box(p,dark,0,2.37+raise,0,w+.17,sub?1.74:1.58,.19);
  return { root:p, face:panel(p,0,2.39+raise,.105,w,sub?1.67:1.51,title,sub,accent) };
}

function laneArrows(parent,track) {
  const shape=new THREE.Shape();
  shape.moveTo(0,1.67);shape.lineTo(-.63,.46);shape.lineTo(-.22,.46);
  shape.lineTo(-.22,-1.48);shape.lineTo(.22,-1.48);shape.lineTo(.22,.46);
  shape.lineTo(.63,.46);shape.closePath();
  const geo=new THREE.ShapeGeometry(shape);
  geo.rotateX(-Math.PI/2);
  const tealPaint=new THREE.MeshBasicMaterial({color:'#a5f2cf'});
  const whitePaint=new THREE.MeshBasicMaterial({color:'#e6e6cd'});
  const shortcutMarks=[];
  for(const offset of [-51,-25,-5,15]) {
    const s=track.sampleAt(track.data.tide.t0+offset/track.length);
    const yaw=Math.atan2(-s.tan.x,-s.tan.z);
    for(const cut of [false,true]) {
      const mark=new THREE.Mesh(geo,cut?tealPaint:whitePaint);
      mark.position.copy(track.surf(s,cut?5.4:-2.6,.056));
      mark.rotation.y=yaw-(cut?.64:0);
      mark.scale.set(1.26,1,1.52);
      if(cut) {
        mark.userData.noBatch=true;
        shortcutMarks.push(mark);
      }
      parent.add(mark);
    }
  }
  return state => { for(const mark of shortcutMarks) mark.visible=state===0; };
}

function trackFurniture(track,parent) {
  addBeachReflectors(track,parent);
  for(const {t,m,side} of track.data.braking) {
    const s=track.sampleAt(t);
    signPost(parent,track,s,side*(s.hw+3.2),2.58,String(m),'','#f5e7ca');
  }
  track.data.corners.forEach(c=>{
    const s=track.sampleAt(c.t0-24/track.length);
    signPost(parent,track,s,-c.turn*(s.hw+3.2),4.35,c.turn>0?'▶':'◀',c.id,'#f7d4a6');
    for(const m of [9,23,38]) {
      const b=track.sampleAt(c.t0+m/track.length);
      if(b.t>c.t1+.004) continue;
      signPost(parent,track,b,-c.turn*(b.hw+3.15),2.34,c.turn>0?'▶':'◀','','#f5d59c');
    }
  });
  const cliff=track.data.corners[4];
  const warningCliff=track.sampleAt(cliff.t0-57/track.length);
  signPost(parent,track,warningCliff,-cliff.turn*(warningCliff.hw+3.6),5.45,cliff.turn>0?'▶':'◀','절벽 굽이','#f4d29e');
  for (const [i, metres, label, lift] of [[0,78,'해변 끝',.74],[6,57,'내리막 굽이',1.34],[11,51,'마지막 굽이',.90]]) {
    const corner=track.data.corners[i];
    const s=track.sampleAt(corner.t0-metres/track.length);
    signPost(parent,track,s,-corner.turn*(s.hw+3.75),5.15,corner.turn>0?'▶':'◀',label,'#f4d29e',lift);
  }
  for(let i=0;i<track.sampleCount;i+=4) {
    const s=track.S(i),n=track.S(i+4);
    if(!track.guard(s)||!track.guard(n)) continue;
    const p=track.surf(s,s.hw+1.66),q=track.surf(n,n.hw+1.66);
    box(parent,white,p.x,p.y+.48,p.z,.24,1.12,.24);
    for(const y of [.45,.97]) beam(parent,rail,p.clone().add(V(0,y,0)),q.clone().add(V(0,y,0)),.14,.19);
  }
  const start=routeFrame(parent,track,track.S(0),0), width=track.width*.5+2.85;
  for(const side of [-1,1]) {
    box(start,dark,width*side,3.26,0,.61,6.6,1.02);
    box(start,teal,width*side,1.18,.54,.55,2.26,.12);
    box(start,white,width*side,4.78,.53,.55,2.36,.12);
  }
  box(start,dark,0,5.77,0,width*2+.77,1.92,.8);
  panel(start,0,5.77,.419,14.8,1.68,'TROPIC LAGOON','ISLAND CIRCUIT');
  for(const side of [-1,1]) {
    box(start,teal,side*9.94,5.77,.44,3.22,1.55,.12);
    box(start,white,side*9.94,5.76,.53,2.55,.074,.08);
  }
  const signs=addTideSigns(track,parent,routeFrame);
  const sandPost=standard('#a9d6c7'), ring=standard('#f1f4db');
  const entry=track.sampleAt(track.data.tide.t0+32/track.length);
  signPost(parent,track,entry,entry.hw+11.5,3.3,'▶','모래톱','#9aecd8');
  const paintRoute=laneArrows(parent,track);
  for(let i=18;i<track.branch.length-17;i+=7) {
    const s=track.branch[i];
    for(const side of [-1,1]) {
      const p=s.pos.clone().addScaledVector(s.right,side*(track.data.tide.half+.64));
      box(parent,sandPost,p.x,.99,p.z,.17,1.83,.17);
      box(parent,ring,p.x,1.79,p.z,.23,.21,.23);
      box(parent,side===1?coral:teal,p.x,1.51,p.z,.21,.21,.21);
    }
  }
  return time => paintRoute(signs(time));
}

function seabirds(parent) {
  const random=randomFrom(55689);
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute([
    0,0,.30,-.56,.12,.1,-1.10,-.053,-.37, 0,0,.30,-1.10,-.053,-.37,0,0,-.17,
    0,0,.30,0,0,-.17,1.10,-.053,-.37, 0,0,.30,1.10,-.053,-.37,.56,.12,.1,
  ],3));
  geo.computeVertexNormals();
  const material = new THREE.MeshBasicMaterial({color:'#f8f1dd',side:THREE.DoubleSide});
  const birds=Array.from({length:14},(_,i)=>{
    const m=new THREE.Mesh(geo,material);
    m.userData.noBatch=true;
    m.scale.setScalar(.83+random()*.8);
    parent.add(m);
    return {m,i,phase:random()*tau};
  });
  return t=>{
    for(const {m,i,phase} of birds) {
      const a=t*.10+phase,r=33+i*4;
      m.position.set((i<7?378:-245)+r*Math.cos(a),21+2.6*i+2*Math.sin(a*2.1), (i<7?256:14)+r*.72*Math.sin(a));
      m.rotation.set(.03*Math.sin(t+phase),-a+.3,.18*Math.sin(t*1.2+phase));
    }
  };
}

export function buildScenery(track,scene) {
  const root=new THREE.Group();
  root.name='tropic-island';
  scene.add(root);
  sky(scene,root);
  offshore(root);
  buildPalms(track,root);
  const live=new THREE.Group();
  live.userData.noBatch=true;
  root.add(live);
  const places=new THREE.Group();
  root.add(places);
  const boats=buildHarbor(track,places);
  for(const boat of boats) {
    batchLocal(boat,{pbr:true});
    boat.traverse(m=>{ m.userData.noBatch=true; });
    live.add(boat);
  }
  const signs=trackFurniture(track,root);
  const birds=seabirds(live);
  signs(0);
  function moveBoats(time) {
    for(const boat of boats) {
      const phase=boat.userData.phase;
      boat.position.y=track.tideLevel()+.027*Math.sin(phase+time*1.63);
      boat.rotation.z=.064*Math.sin(phase+time*.91);
      boat.rotation.x=.029*Math.cos(phase+time*1.57);
    }
  }
  track.drawTide = (clock,replay=false) => {
    signs(clock);
    if(replay) {
      track.animate(clock);
      moveBoats(clock);
    }
  };
  return {
    colliders:[],collidersNear:()=>[],collideCar(){},
    drawTide(clock,elapsed=clock) { track.animate(elapsed); signs(clock); },
    animate(time) {
      birds(time);
      moveBoats(time);
    },
  };
}
