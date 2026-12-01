import * as THREE from 'three';
import { seededRandom } from './glacierTrack.js';
import { batch, row, standard } from './blossomWorld.js';

const wood = standard('#a18165');
const limestone = standard('#d0c9b6');
const copper = standard('#6c8987',{ metalness:.28 });
const pale = standard('#f1e9d5');
const slate = standard('#647980');
const plank = new THREE.CylinderGeometry(1,1,1,10);

function pathGeometry(curve,width,terrain) {
  const n=Math.ceil(curve.getLength()/3), pos=[], rgb=[], indices=[];
  for(let i=0;i<=n;i++){
    const p=curve.getPointAt(i/n), t=curve.getTangentAt(i/n), right=new THREE.Vector3(-t.z,0,t.x);
    for(const [u,tint] of [[-1,'#a69c89'],[-.83,'#beb4a1'],[.83,'#c1b7a3'],[1,'#9e9785']]){
      const x=p.x+right.x*u*width/2,z=p.z+right.z*u*width/2;
      pos.push(x,terrain(x,z)+.11,z);
      const c=new THREE.Color(tint).multiplyScalar(.94+.065*Math.sin(p.x*.6+p.z*.4));
      rgb.push(...c);
    }
    if(i<n)for(let j=0;j<3;j++){
      const a=i*4+j,b=a+4;
      indices.push(a,a+1,b,a+1,b+1,b);
    }
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  g.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3));
  g.setIndex(indices);g.computeVertexNormals();
  return g;
}

export function park(root,terrain,bankAt) {
  const pathways=standard('#ffffff',{vertexColors:true,side:THREE.DoubleSide});
  const paths=[
    [[-375,-13],[-307,-22],[-237,-16],[-172,-37],[-93,-45],[-12,-31],[77,-21],[151,-32],[227,-30],[353,-28],[453,-39],[526,-22]],
    [[-344,344],[-301,327],[-224,323],[-171,333],[-94,328],[-37,317],[26,328],[63,356],[119,374],[195,411],[266,425]],
    [[-393,331],[-403,287],[-369,256],[-286,249],[-199,254],[-118,265],[-43,254],[45,255],[140,249],[237,260]],
    [[-211,350],[-148,360],[-83,371],[-33,399],[14,424],[41,451],[74,466],[163,464],[231,467],[290,470]],
    [[-311,460],[-248,452],[-178,479],[-81,487],[-23,527],[58,535],[151,528],[253,518]],
    [[-675,236],[-625,240],[-571,248],[-550,269],[-559,304],[-572,334],[-551,361],[-502,378]],
  ];
  const routes=paths.map(points=>new THREE.CatmullRomCurve3(points.map(([x,z])=>new THREE.Vector3(x,0,z))));
  for(const route of routes) {
    const m=new THREE.Mesh(pathGeometry(route,4.5,terrain),pathways);
    m.receiveShadow=true; root.add(m);
  }
  const tiles=[], stonework=[], uprights=[], timber=[], canopy=[], markings=[], soil=[], fields=[], water=[], frames=[];
  const rand=seededRandom(96621);
  const ground = (x,z)=>terrain(x,z);
  for(const [x,z,w,d] of [[-270,-23,27,15],[108,-30,29,14],[366,-27,28,16],[-333,310,31,17],
    [-122,344,31,21],[54,406,33,20],[224,440,32,18],[458,274,42,12],[573,323,30,16],[-554,300,23,17]]) {
    const y=ground(x,z)+.18;
    stonework.push(row(x,y-.08,z,w,.24,d));
    for(let i=0;i<Math.round(w/3);i++)for(let j=0;j<Math.round(d/2.5);j++){
      tiles.push(row(x-w/2+(i+.5)*3,y+.06,z-d/2+(j+.5)*2.5,2.96,.07,2.44,0,
        ['#c3b9a6','#b3b4a7','#d1c7b3','#b9ac9f'][Math.floor(rand()*4)]));
    }
    for(const side of [-1,1]) {
      const zz=z+side*(d/2-1.5);
      soil.push(row(x,y+.20,zz,w*.80,.31,1.5,0,'#77875c'));
      timber.push(row(x+w*.32,y+.6,zz-1.02,3.45,.14,.57));
      timber.push(row(x+w*.32,y+.91,zz-1.28,3.45,.13,.15));
      for(const dx of [-1.3,1.3])uprights.push(row(x+w*.32+dx,y+.34,zz-1.02,.13,.64,.46));
    }
  }
  for(const [x,z,w,d,style] of [[-275,-23,15,8,0],[109,-30,14,7,1],[371,-27,17,8,0],
    [-340,311,16,9,1],[-127,343,18,10,0],[55,405,21,9,0],[218,442,15,8,1]]) {
    const y=ground(x,z)+.28, h=style?3.4:3.0;
    for(const side of [-1,1])for(const end of [-1,1]) {
      uprights.push(row(x+side*(w*.44),y+h/2,z+end*(d*.41),.2,h,.21));
      stonework.push(row(x+side*(w*.44),y+.14,z+end*(d*.41),.56,.28,.58));
    }
    for(const sign of [-1,1])timber.push(row(x,y+h-.13,z+sign*d*.41,w,.25,.19));
    if(style){
      canopy.push(row(x,y+h+.19,z,w+1.3,.28,d+1.2));
      for(let i=0;i<7;i++)timber.push(row(x-w*.44+i*w*.146,y+h+.14,z,.085,.14,d+1.06));
    }else {
      for(let i=0;i<Math.round(w/.45);i++)timber.push(row(x-w/2+i*.46,y+h+.08,z,.12,.19,d+1.3));
      for(const s of [-1,1])canopy.push(row(x+s*w*.29,y+h+.27,z,w*.24,.09,d+.86));
    }
  }
  for(const x of [-393,-102,174,420]) {
    const edge=bankAt(x,false), y=.23;
    stonework.push(row(x,y-.32,edge-.7,14,.61,4.8));
    timber.push(row(x,y,edge-.7,14.1,.055,4.75));
    for(let i=0;i<18;i++)markings.push(row(x-6.8+i*.8,y+.033,edge-.7,.032,.012,4.70));
    for(const n of [-1,1]) {
      uprights.push(row(x+n*6.94,y+.41,edge+1.62,.075,.81,.078));
      frames.push(row(x+n*6.94,y+.80,edge-.7,.076,.05,4.67));
    }
    frames.push(row(x,y+.81,edge+1.61,14,.067,.060),row(x,y+.49,edge+1.61,14,.05,.046));
  }
  for(const [x,z,w,d] of [[-61,408,38,21],[143,438,27,14],[-187,289,20,14]]) {
    const y=ground(x,z);
    stonework.push(row(x,y+.10,z,w,.32,d,0));
    water.push(row(x,y+.28,z,w-1.26,.091,d-1.20));
    const halo=(w+d)*.10;
    fields.push(row(x,y+.35,z,halo,.19,halo));
    uprightFountain(x,y,z,halo);
  }
  function uprightFountain(x,y,z,r) {
    for(const angle of [-1,0,1])uprights.push(row(x+angle*r*.26,y+.52,z,.09,.56,.09));
  }
  // A low botanical hall and its terraces give the fast park bend a landmark.
  const hx=31,hz=446,hy=ground(hx,hz);
  stonework.push(row(hx,hy+.09,hz,56,.66,27),row(hx,hy+.45,hz,48,.29,22));
  const glazing=standard('#789d9e',{metalness:.23,roughness:.38});
  batch(root,glazing,[row(hx,hy+2.25,hz+2.8,39,3.44,12.1)]);
  const roof=standard('#76918a',{metalness:.43,roughness:.47});
  const panels=[];
  for(let j=0;j<34;j++){
    const x=hx-23.6+j*1.43;
    const lift=5.1+2.35*Math.sin(Math.PI*j/33);
    panels.push(row(x,hy+lift,hz+1.2,1.49,.21,18.4));
    timber.push(row(x,hy+lift-.19,hz+1.2,.095,.12,19.35));
    if(j%3===0){
      for(const sign of [-1,1])uprights.push(row(x,hy+lift/2,hz+1.2+sign*7.9,.17,lift,.17));
    }
  }
  for(let j=0;j<4;j++)stonework.push(row(hx,hy+.51-j*.16,hz+11.3+j*.61,43.8,.16,.67));
  batch(root,roof,panels);
  batch(root,standard('#ffffff'),tiles);
  batch(root,limestone,stonework);
  batch(root,wood,timber);batch(root,copper,uprights);
  batch(root,limestone,canopy);batch(root,slate,markings);
  batch(root,copper,frames);batch(root,standard('#ffffff'),soil);
  batch(root,standard('#70a09d',{roughness:.19,metalness:.42}),water);
  batch(root,pale,fields,plank);
  return routes;
}
