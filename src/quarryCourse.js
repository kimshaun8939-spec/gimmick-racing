import * as THREE from 'three';
import { seededRandom } from './glacierTrack.js';

export const quarryMarkedTurns = ['T1', 'T3', 'T4', 'T5', 'T10', 'T11'];

function chevronFace(direction) {
  const position = [], colors = [];
  const border = new THREE.Color('#cfad71'), dark = new THREE.Color('#182629');
  const white = new THREE.Color('#f5efd8');
  function triangle(a,b,c,z,color) {
    for (const [x,y] of [a,b,c]) {
      position.push(x,y,z);
      colors.push(color.r,color.g,color.b);
    }
  }
  for (const [x,y,z,tint] of [[2.47,1.03,0,border],[2.37,.93,.01,dark]]) {
    triangle([-x,-y],[x,-y],[x,y],z,tint);
    triangle([-x,-y],[x,y],[-x,y],z,tint);
  }
  for (const centre of [-.82,.82]) {
    const pts = [[-.7,-.66],[-.15,-.66],[.62,0],[-.15,.66],[-.7,.66],[.04,0]]
      .map(([x,y]) => [centre+direction*x,y]);
    for (const [a,b,c] of [[0,1,2],[0,2,5],[5,2,3],[5,3,4]]) {
      triangle(pts[a],pts[b],pts[c],.02,white);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(position,3));
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  geometry.computeVertexNormals();
  return geometry;
}

export function addQuarryCourse(track, root, { box, board, metal }, facing) {
  const rubber = new THREE.MeshStandardMaterial({ color: '#292e31', roughness: 1 });
  const strap = new THREE.MeshStandardMaterial({ color: '#75818a', roughness: .82 });
  const tire = new THREE.TorusGeometry(.34,.12,6,12);
  const taperedTurns = track.data.corners.filter(c => quarryMarkedTurns.includes(c.id));
  const tireCount = taperedTurns.length*72;
  const tires = new THREE.InstancedMesh(tire,rubber,tireCount);
  const mat = new THREE.Object3D();
  mat.rotation.x = -Math.PI/2;
  let k = 0;
  const chevronMat = new THREE.MeshBasicMaterial({ vertexColors:true, side:THREE.DoubleSide, toneMapped:false });
  const chevrons = new Map([-1,1].map(side => [side,chevronFace(side)]));
  for (const turn of taperedTurns) {
    const outside = -turn.turn;
    const mark = track.sampleAt(turn.t0 + 2 / track.length);
    const sign = facing(mark.t,outside*(mark.hw+4.8));
    box(sign,metal,.17,2.44,.17,0,1.19,0);
    board(sign,turn.id,turn.turn === 1 ? '→' : '←',3.32,2.04,0,2.83,.12);
    const apex = track.sampleAt((turn.t0 + turn.t1)*.5);

    for (const fraction of [.18,.38,.59,.80]) {
      const s = track.sampleAt(THREE.MathUtils.lerp(turn.t0,turn.t1,fraction));
      const arrow = facing(s.t,outside*(s.hw+10.2));
      const approach = track.sampleAt(s.t-26/track.length).pos;
      arrow.rotation.y = Math.atan2(approach.x-arrow.position.x,approach.z-arrow.position.z);
      box(arrow,metal,.15,2.36,.15,-1.64,1.15,0);
      box(arrow,metal,.15,2.36,.15,1.64,1.15,0);
      box(arrow,metal,4.94,2.06,.22,0,2.34,0);
      const face = new THREE.Mesh(chevrons.get(turn.turn),chevronMat);
      face.position.set(0,2.34,.12);
      arrow.add(face);
    }
    for (let i = 0; i < 24; i++) {
      const s = track.sampleAt(apex.t + (i-11.5) * 1.29 / track.length);
      const p = track.surf(s,outside*(s.hw+8.4));
      const y = track.heightAt(p.x,p.z);
      for (let level = 0; level < 3; level++) {
        mat.position.set(p.x,y+.11+level*.218,p.z);
        mat.updateMatrix();
        tires.setMatrixAt(k++,mat.matrix);
      }
      if (i % 4 === 1) {
        const post = facing(s.t,outside*(s.hw+8.4));
        box(post,strap,.16,.68,.94,0,.31,0);
      }
    }
  }
  tires.receiveShadow = true;
  tires.computeBoundingSphere();
  root.add(tires);
}

export function addQuarryPit(track, root, { box, board, metal, ink, copper }, facing) {
  const material = (color, options = {}) => new THREE.MeshStandardMaterial({ color, roughness:.86, ...options });
  const shell = material('#c6c9c7'), fascia = material('#486568'), roofing = material('#5b6669');
  const glazing = material('#39545c', { metalness:.3, roughness:.32 });
  const slab = material('#a7adb0'), wall = material('#e3e1d9'), paint = material('#e3dba5');
  const rand = seededRandom(38510);
  const pit = facing(.030,29);
  box(pit,slab,17,1.3,74,0,-.49,1.5);
  box(pit,shell,12.6,5.0,61,1.4,2.42,-2.2).castShadow = true;
  box(pit,roofing,14.8,.41,62.2,.9,5.06,-2.2).castShadow = true;
  box(pit,fascia,13,1.16,61.25,1.2,4.53,-2.2);
  box(pit,metal,2.16,.28,60.3,-6.04,4.15,-2.2).castShadow = true;
  for (let i=0;i<8;i++) {
    const z=24.5-i*7.55;
    box(pit,glazing,.082,.86,5.65,-4.95,3.25,z);
    box(pit,roofing,.14,2.58,5.65,-4.96,1.34,z);
    box(pit,slab,.165,.09,5.65,-5.02,2.58,z);
    box(pit,shell,.25,3.42,.19,-5.20,1.71,z-3.28);
    box(pit,paint,2.75,.025,.115,-6.85,.073,z-3.45);
  }
  board(pit,'PIT','SERVICE',5.6,1.76,-.9,4.15,28.46);

  const stand=facing(.012,-27.2);
  box(stand,slab,13,1.05,32,0,-.41,0);
  const seating = [material('#526c70'),material('#bdab86'),material('#789195')];
  for (let row=0;row<5;row++) {
    const x=-3.1-row*1.21, y=.69+row*.61;
    box(stand,slab,1.28,y+.1,30,x,y/2,0);
    for (const section of [-9.75,0,9.75]) {
      box(stand,seating[(row+1)%3],.63,.2,8.6,x-.11,y+.18,section);
      box(stand,seating[(row+1)%3],.12,.41,8.6,x-.4,y+.34,section);
    }
  }
  for (const z of [-14.6,-5,5,14.6]) {
    box(stand,metal,.14,6.2,.14,-8.05,3.1,z);
    box(stand,metal,10,.20,.19,-3.2,6.12,z);
  }
  box(stand,roofing,9.3,.26,31.3,-3.8,6.23,0).rotation.z = -.047;
  board(stand,'GRANDSTAND','',7.3,1.02,-3.6,5.11,15.15);

  const crowdColors = ['#425461','#944c43','#bfaf8c','#547778','#d5cbc0','#626055','#7b8ca4'];
  const skinColors = ['#ad8367','#91634d','#d29f79','#715141'];
  const crowdSize = 77;
  const clothing = new THREE.InstancedMesh(new THREE.CapsuleGeometry(.19,.30,2,5),material('#ffffff'),crowdSize);
  const heads = new THREE.InstancedMesh(new THREE.SphereGeometry(.115,6,4),material('#ffffff'),crowdSize);
  const person = new THREE.Object3D(), color = new THREE.Color();
  for (let i=0;i<crowdSize;i++) {
    const row=i%5, seat=Math.floor(i/5), z=(seat-7.5)*1.65+(rand()-.5)*.44;
    const x=-3.1-row*1.21, y=.69+row*.61;
    const scale=.87+rand()*.23;
    person.scale.set(.86,scale,1);
    person.rotation.z=-.15+(rand()-.5)*.2;
    person.position.set(x,y+.47,z);
    person.updateMatrix();
    clothing.setMatrixAt(i,person.matrix);
    clothing.setColorAt(i,color.set(crowdColors[Math.floor(rand()*crowdColors.length)]));
    person.position.set(x+.03,y+.48+.38*scale,z);
    person.updateMatrix();
    heads.setMatrixAt(i,person.matrix);
    heads.setColorAt(i,color.set(skinColors[Math.floor(rand()*skinColors.length)]));
  }
  clothing.receiveShadow = heads.receiveShadow = true;
  stand.add(clothing,heads);

  const service = new THREE.Group();
  service.position.set(-6.94,.18,-14.4);
  service.rotation.y = .07;
  pit.add(service);
  box(service,shell,1.74,1.35,2.64,0,1.15,-.35);
  box(service,fascia,1.78,.18,3.92,0,.77,0);
  box(service,shell,1.68,.92,1.21,0,.99,1.38);
  box(service,glazing,1.56,.43,.25,0,1.56,1.04).rotation.x = -.27;
  box(service,glazing,1.72,.35,.63,0,1.54,.76);
  box(service,roofing,1.66,.19,.11,0,.85,2);
  box(service,paint,.46,.11,.25,0,1.88,.23);
  const wheel = new THREE.CylinderGeometry(.36,.36,.22,12);
  const tireRubber = material('#2e3335');
  for (const x of [-.84,.84]) for (const z of [-1.20,1.19]) {
    const mesh = new THREE.Mesh(wheel,tireRubber);
    mesh.position.set(x,.36,z);
    mesh.rotation.z = Math.PI/2;
    service.add(mesh);
  }
  for (const [z,levels] of [[-18.2,4],[-19.04,3],[-19.82,4]]) {
    for (let i=0;i<levels;i++) {
      const tire = new THREE.Mesh(wheel,tireRubber);
      tire.position.set(-6.64,.29+i*.19,z);
      pit.add(tire);
    }
  }

  for (const [t, lat] of [[.055,24],[.063,25]]) {
    const unit=facing(t,lat);
    box(unit,slab,4.55,.37,9.2,0,.05,0);
    box(unit,fascia,3.2,2.75,7.9,0,1.53,0);
    for (let z=-3.74;z<3.8;z+=.32) box(unit,roofing,.10,2.5,.065,1.627,1.54,z);
    box(unit,shell,3.44,.21,8.08,0,2.96,0);
    box(unit,metal,1.08,2.05,.12,.54,1.2,4.0);
    box(unit,glazing,1.21,.74,.12,-.68,1.88,4);
    box(unit,glazing,.087,.79,2.08,-1.64,1.86,.59);
    if (t === .055) board(unit,'SITE OFFICE','',2.25,.45,-.36,2.55,4.07);
  }

  const flags=[];
  const cloth = [ink,fascia,copper].map(m=>new THREE.MeshStandardMaterial({
    color:m.color, roughness:1, side:THREE.DoubleSide,
  }));
  for (const [i,t] of [.982,.991,.001,.038,.048].entries()) {
    const sign = facing(t,t>.97 ? -20 : 20);
    box(sign,metal,.094,6.8,.094,0,3.33,0);
    const geom = new THREE.PlaneGeometry(1.9,.93,8,3);
    const flag = new THREE.Mesh(geom,cloth[i%3]);
    flag.position.set(.98,6.15,0);
    flag.userData.noBatch = true;
    sign.add(flag);
    flags.push(geom);
  }
  for (const [t,side,span] of [[.017,-1,23],[.03,1,51],[.064,1,18]]) {
    const barrier=facing(t,side*21);
    box(barrier,wall,.66,.62,span,0,.25,0);
    box(barrier,metal,.09,.11,span,0,1.36,0);
    for (let z=-span/2+.5;z<span/2;z+=2.7) box(barrier,metal,.09,1.02,.09,0,.86,z);
  }
  return time => {
    for (const [i,geom] of flags.entries()) {
      const p = geom.attributes.position;
      for (let j=0;j<p.count;j++) {
        const x = p.getX(j)+.95;
        p.setZ(j,Math.sin(time*3.6+i+x*3.1)*x*.17);
      }
      p.needsUpdate=true;
      geom.computeVertexNormals();
    }
  };
}
