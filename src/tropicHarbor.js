import * as THREE from 'three';
import { box, beam, frame, texture, board } from './harborKit.js';
import { randomFrom } from './tropicPalms.js';

const color = (color,roughness=.82)=>new THREE.MeshStandardMaterial({color,roughness});
const vector=(x,y,z)=>new THREE.Vector3(x,y,z);
const wood=color('#80664c'), trim=color('#b09a76'), shade=color('#4c6359');
const plaster=['#f0dfc0','#e8d5b5','#e6b58b','#bed5c4','#d4c394','#e2dddd'].map(c=>color(c));
const roofTones=['#7b5b43','#9f6950','#506e63','#755849','#48878b'].map(c=>color(c));
const panes=color('#3d655f',.4);
const sail=color('#f1ede0');

function cylinder(root,mat,x,y,z,top,bottom,h,segments=10) {
  const m=new THREE.Mesh(new THREE.CylinderGeometry(top,bottom,h,segments),mat);
  m.position.set(x,y,z); m.castShadow=true; m.receiveShadow=true; root.add(m);
  return m;
}

function shelter(parent,x,y,z,angle,w,d,kind,floating=false) {
  const p=frame(parent,x,y,z,angle), side=plaster[kind%plaster.length], roof=roofTones[kind%roofTones.length];
  const h=w*.45, leg=floating?4.7:1.45;
  for(const a of [-1,1]) for(const b of [-1,1]) {
    cylinder(p,wood,a*w*.455,.28-leg*.5,b*d*.455,.29,.34,leg,7);
  }
  box(p,trim,0,.18,0,w+.45,.36,d+2.75);
  box(p,side,0,.4+h*.5,-.36,w,h,d);
  const r=w*.34, half=w*.5+.62, roofHeight=.4+h;
  for(const i of [-1,1]) {
    const slab=box(p,roof,i*half*.5,roofHeight+r*.5,-.36,Math.hypot(half,r),.21,d+1.6);
    slab.rotation.z=-i*Math.atan2(r,half);
    for(let j=0;j<9;j++) {
      const z=-d*.5-.72+(d+1.05)*j/8;
      beam(p,roof,vector(i*half,roofHeight+.01,z),vector(0,roofHeight+r+.09,z),.10,.12);
    }
    box(p,trim,i*half,roofHeight,-.36,.18,.32,d+1.6);
    const vx=i*w*.26;
    box(p,trim,vx,h*.59+.38,d*.5-.28,w*.24,h*.39,.14);
    box(p,panes,vx,h*.59+.38,d*.5-.19,w*.18,h*.31,.08);
    box(p,trim,vx,h*.59+.38,d*.5-.13,.065,h*.31,.06);
    box(p,shade,i*(w*.5+.03),h*.61+.38,-d*.12,.11,h*.35,d*.35);
    box(p,trim,i*(w*.5+.11),h*.54+.38,-d*.12,.16,.10,d*.39);
    for(const z of [-.34,.24]) {
      box(p,trim,i*(w*.5+.07),h*.68+.38,z*d,.16,h*.33,d*.22);
      box(p,panes,i*(w*.5+.16),h*.68+.38,z*d,.06,h*.24,d*.155);
      box(p,trim,i*(w*.5+.20),h*.68+.38,z*d,.07,h*.23,.064);
      box(p,roof,i*(w*.5+.21),h*.85+.38,z*d,.38,.11,d*.28);
    }
    box(p,wood,i*(w*.5+.13),.92,d*.5+.68,.15,1.22,.15);
    box(p,trim,i*(w*.5+.08),1.49,d*.5+.07,.17,.16,1.37);
  }
  box(p,wood,0,h*.43+.38,d*.5-.23,w*.18,h*.86,.15);
  box(p,trim,0,h*.65+.38,d*.5-.14,w*.104,h*.25,.06);
  for(const x of [-w*.26,w*.26]) {
    box(p,roof,x,h*.69+.38,-d*.5-.42,w*.28,h*.33,.16);
    box(p,panes,x,h*.69+.38,-d*.5-.51,w*.21,h*.24,.08);
    for(const offset of [-.065,.065]) box(p,trim,x+w*offset,h*.69+.38,-d*.5-.56,.055,h*.24,.06);
    box(p,trim,x,h*.52+.38,-d*.5-.58,w*.26,.12,.33);
  }
  box(p,roof,0,roofHeight-.34,-d*.5-.53,w*.23,.18,.35);
  for(let i=0;i<3;i++) box(p,trim,0,.162-i*.16,d*.5+1.48+i*.39,2.8,.10,.39);
  for(const side of [-1,1]) {
    box(p,trim,side*w*.31,1.4,d*.5+1.1,w*.34,.12,.16);
    box(p,wood,side*w*.145,.92,d*.5+1.1,.14,.96,.14);
  }
  box(p,wood,0,roofHeight+r+.10,-.36,.19,.19,d+1.63);
  return p;
}

function pier(group,x,z,y,length,angle,wide) {
  const p=frame(group,x,y,z,angle), boards=['#977351','#ad8d68','#8f7558','#a18562','#b19777'].map(c=>color(c));
  const random=randomFrom(431+Math.round(length));
  for(let i=0;i<Math.round(length/.72);i++) {
    box(p,boards[Math.floor(random()*boards.length)],0,-.18,-i*.72,wide+.08*(random()-.5),.29,.69);
  }
  for(let m=0;m<length;m+=5.4) for(const side of [-1,1]) {
    const x=side*(wide*.5-.4);
    cylinder(p,wood,x,-1.75,-m,.28,.33,5.2,7);
    if(m+5.4<length&&(m>9||side<0)) {
      beam(p,trim,vector(x,1,-m),vector(x,1,-m-5.4),.13,.14);
    }
  }
  return p;
}

function boat(root,x,z,rot,tones,size) {
  const p=frame(root,x,.5,z,rot);
  p.scale.setScalar(size);
  p.userData.phase=(x+z)*.21;
  const body=color(tones[0]), upper=color(tones[1]);
  const shells=[
    [[0,4.65],[1.15,2.26],[1.50,-1.05],[1.19,-3.11],[-1.19,-3.11],[-1.50,-1.05],[-1.15,2.26]],
    [[0,3.97],[.91,1.85],[1.14,-1.2],[.89,-2.88],[-.89,-2.88],[-1.14,-1.2],[-.91,1.85]],
  ];
  const points=[], indices=[];
  shells.forEach((loop,j)=>loop.forEach(([x,z],i)=>points.push(x,j?-.54:.32+(i===0?.60:0),z)));
  for(let i=0;i<7;i++) {
    const j=(i+1)%7;
    indices.push(i,j,i+7,j,j+7,i+7);
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(points,3));
  geo.setIndex(indices);geo.computeVertexNormals();
  const mesh=new THREE.Mesh(geo,new THREE.MeshStandardMaterial({color:body.color,side:THREE.DoubleSide,roughness:.73}));
  p.add(mesh);
  for(let i=0;i<7;i++) {
    const j=(i+1)%7, point=k=>vector(shells[0][k][0],.38+(k===0?.61:0),shells[0][k][1]);
    beam(p,upper,point(i),point(j),.11,.15);
  }
  box(p,wood,0,.06,-.31,2.10,.14,4.4);
  box(p,upper,0,.5,-1.66,2.14,.12,.42);
  box(p,upper,0,.48,1.1,2.10,.12,.52);
  box(p,upper,0,1.23,-.35,1.68,1.48,1.74);
  box(p,panes,0,1.56,.54,1.42,.55,.07);
  for(const i of [-1,1]) box(p,panes,i*.856,1.53,-.36,.08,.5,1.29);
  box(p,body,0,2.06,-.32,1.95,.18,1.95);
  cylinder(p,trim,.56,2.67,-1,.027,.036,1.39,6);
  beam(p,trim,vector(-.8,.45,-2.0),vector(-.53,2.77,-.8),.063);
  beam(p,trim,vector(.8,.45,-2.0),vector(.53,2.77,-.8),.063);
  beam(p,trim,vector(-.53,2.77,-.8),vector(.53,2.77,-.8),.056);
  return p;
}

function lighthouse(parent,track,x,z,cliff=false) {
  const p=frame(parent,x,track.heightAt(x,z),z), white=color('#f2e5c7'), stone=color('#b1a48b');
  const red=color(cliff?'#ba5442':'#a85648'), metal=color('#36554e'), glass=color('#bcdbcb',.23);
  if(cliff) {
    const terrace=frame(parent,x,p.position.y,z,.35);
    const basalt=color('#807870'), mortar=color('#b6a691');
    cylinder(terrace,basalt,0,-.78,0,7.32,8.48,4.2,16);
    cylinder(terrace,mortar,0,1.39,0,7.35,7.48,.24,16);
    for(let step=0;step<5;step++) {
      box(terrace,mortar,0,1.26-step*.245,6.10+step*.52,2.53,.23,.60);
    }
    for(let n=0;n<10;n++) {
      const a=n*Math.PI*.2+.25,b=a+Math.PI*.2;
      const railPoint=t=>vector(6.89*Math.cos(t),2.32,6.89*Math.sin(t));
      const post=railPoint(a);
      box(terrace,metal,post.x,1.92,post.z,.145,.94,.145);
      if(n!==2 && n!==1) beam(terrace,metal,post,railPoint(b),.094);
    }
    p.position.y+=1.47;
    p.scale.y=1.17;
    glass.transparent=true;
    glass.opacity=.33;
    glass.depthWrite=false;
    const lamp = new THREE.MeshBasicMaterial({color:'#fff2bf',toneMapped:false});
    cylinder(p,metal,0,20.40,0,.56,.72,1.25,12);
    cylinder(p,lamp,0,21.06,0,.72,.72,.59,16);
    cylinder(p,metal,0,21.44,0,.36,.78,.20,12);
    const door=frame(p,0,0,0,.35);
    box(door,stone,0,1.88,3.57,1.32,2.67,.28);
    box(door,metal,0,1.8,3.75,1.03,2.35,.17);
  }
  cylinder(p,stone,0,.4,0,4.4,4.9,.8,12);
  for(let i=0;i<6;i++) {
    const a=3.68-i*.23;
    cylinder(p,i===2||i===5?red:white,0,2.13+i*3.05,0,a-.23,a,3.05,16);
  }
  cylinder(p,stone,0,19.06,0,3.29,2.36,.58,20);
  cylinder(p,metal,0,19.49,0,3.32,3.3,.22,20);
  cylinder(p,glass,0,20.81,0,2.26,2.26,2.49,12);
  for(let i=0;i<12;i++) {
    const a=i*Math.PI/6,b=(i+1)*Math.PI/6;
    const xx=Math.cos(a),zz=Math.sin(a);
    cylinder(p,metal,xx*2.32,20.8,zz*2.32,.07,.07,2.65,6);
    cylinder(p,metal,xx*3.18,20,zz*3.18,.066,.066,1.03,6);
    beam(p,metal,vector(xx*3.18,20.5,zz*3.18),vector(Math.cos(b)*3.18,20.5,Math.sin(b)*3.18),.07);
  }
  cylinder(p,red,0,23.54,0,.14,2.68,3.05,16);
  cylinder(p,metal,0,25.38,0,.08,.1,1.02,6);
  for(let i=0;i<5;i++) {
    const a=i*2.51,n=2.92-i*.15;
    const pane=box(p,panes,Math.sin(a)*n,4.85+2.41*i,Math.cos(a)*n,.53,1,.56);
    pane.rotation.y=a;
  }
  shelter(parent,x+11,track.heightAt(x+11,z+6),z+6,.35,7.8,6.9,0);
}

function umbrella(group,x,y,z,angle,mat) {
  const p=frame(group,x,y,z,angle);
  cylinder(p,wood,0,1.41,0,.067,.081,2.9,7);
  cylinder(p,mat,0,2.52,0,.08,2.18,1.03,9);
  box(p,sail,-.88,.39,.12,.77,.15,1.68);
  box(p,trim,.9,.38,.18,.66,.14,1.43);
}

function buildFishMarket(parent,track) {
  const awnings = ['#b65438','#31877c','#ac7933'].map(c=>color(c));
  const cream = color('#edd8af'), paving = color('#ae997b');
  const fishSkin = color('#8baeb2',.48), rope = color('#a38f69'), floats = color('#ab583a');
  const fishShape = new THREE.SphereGeometry(1,7,4).scale(.10,.058,.28);
  const marketX = -429;
  for (const [index,z] of [123,142,173].entries()) {
    const stall = frame(parent,marketX,track.heightAt(marketX,z),z,-Math.PI*.67+.09*index);
    box(stall,paving,0,.06,0,8.2,.22,5.9);
    for (const x of [-3.35,3.35]) for (const end of [-1,1]) {
      const h = end===1 ? 2.93 : 3.47;
      box(stall,wood,x,h/2,1.96*end,.16,h,.17);
    }
    for (let stripe=0;stripe<9;stripe++) {
      const x = (stripe-4)*.82, canvas = stripe%2 ? cream : awnings[index];
      box(stall,canvas,x,3.24,0,.823,.075,4.57).rotation.x=.135;
      box(stall,canvas,x,2.80,2.27,.823,.28,.055);
    }
    box(stall,wood,0,.99,1.12,5.65,.15,1.33);
    box(stall,awnings[index],0,.62,1.10,5.51,.66,1.14);
    for (const x of [-1.8,0,1.8]) {
      box(stall,trim,x,1.11,1.14,1.48,.14,.88);
      for (let n=0;n<5;n++) {
        const fish = new THREE.Mesh(fishShape,fishSkin);
        fish.position.set(x+(n-2)*.235,1.23,1.14);
        fish.rotation.y=.19*(n-2);
        stall.add(fish);
      }
    }
    for (const x of [-2.5,-1.25,1.65]) {
      box(stall,wood,x,.38,-1.18,1.04,.56,.92);
      box(stall,trim,x,.55,-.709,1.02,.09,.06);
    }
  }
  const sign = frame(parent,-426,track.heightAt(-426,115.5),115.5,-Math.PI*.87);
  for (const x of [-2.82,2.82]) box(sign,wood,x,1.44,0,.18,2.88,.18);
  box(sign,wood,0,2.78,0,6.37,1.63,.24);
  panel(sign,0,2.78,.13,6.15,1.44,'어시장','FISH MARKET','#ebd4a4','#285f5b');

  // The rack sits on the seaward side, clear of the outside kerb and existing homes.
  for (const [x,z,yaw] of [[-462,123,1.02],[-460,165,1.07]]) {
    const rack = frame(parent,x,track.heightAt(x,z),z,yaw);
    const knot = (i,j) => vector(i*.48,2.78-j*.37-.40*(1-(i/6)**2),.14*j*(1-(i/7)**2));
    for (const x of [-3.18,3.18]) box(rack,wood,x,1.65,0,.19,3.3,.18);
    beam(rack,wood,vector(-3.36,2.89,0),vector(3.36,2.89,0),.18);
    for(let i=-6;i<=6;i++) {
      for(let j=0;j<5;j++) {
        if(i<6) beam(rack,rope,knot(i,j),knot(i+1,j+1),.035);
        if(i>-6) beam(rack,rope,knot(i,j),knot(i-1,j+1),.035);
      }
      if(i%2===0) {
        const p = knot(i,0);
        cylinder(rack,floats,p.x,p.y,p.z,.13,.13,.26,8);
      }
    }
    for(const x of [-2.35,2.75]) cylinder(rack,trim,x,.49,.74,.43,.35,.79,11);
  }
}

export function buildHarbor(track,parent) {
  const random=randomFrom(867), boats=[], paleCanvas=color('#eae5c6'), jadeCanvas=color('#5ca199');
  lighthouse(parent,track,-311,-302,true);
  lighthouse(parent,track,437,140);
  const huts=[
    [-428,-17,.74,9.8,7.5],[-449,1,1.08,7.4,6.7],[-456,30,1.38,12.2,8.1],
    [-374,96,.2,11.8,7.9],[-399,100,.5,9.6,6.6],[-421,108,1.15,7.6,7.2],
    [-469,111,-1.22,9.1,7.3],[-473,140,-1.57,11.5,7.8],[-420,142,1.86,10.4,8.1],
    [-466,169,-1.65,12.1,7.7],[-413,172,1.66,7.8,6.9],[-388,194,1.16,11.1,8.3],
    [-255,99,-.12,9.2,7.4],[-206,96,.17,10.7,7.5],[-181,100,.43,8.2,7.9],
    [301,202,-.37,9.5,7.5],[328,186,-.2,8.6,6.4],[341,159,-.2,7.7,6.9],
    [-181,262,-.2,8.8,6.9],[37,256,2.8,9.7,7.4],[177,255,2.42,8.4,6.5],
  ];
  huts.forEach(([x,z,a,w,d],i)=>shelter(parent,x,track.heightAt(x,z)+.35,z,a,w,d,i));
  shelter(parent,-421,track.heightAt(-421,149)+.25,149,1.25,7.5,6.3,2);
  shelter(parent,-469,track.heightAt(-469,155)+.25,155,-1.15,7.9,6.9,3);
  buildFishMarket(parent,track);
  for(const [x,z,a,l] of [[-296,-34,Math.PI,24],[-315,-30,Math.PI,20],[-256,55,.14,17],[-288,54,-.09,21],
    [-308,55,-.18,19],[-157,24,1.51,15],[-496,139,1.55,28]]) {
    pier(parent,x,z,2.48,l,a,3.4);
    const bx=x+Math.sin(a)*(-l+3),bz=z+Math.cos(a)*(-l+3);
    shelter(parent,bx,2.53,bz,a,6.6+random()*2.2,5.4+random()*2.5,2+Math.floor(random()*5),true);
  }
  pier(parent,398,188,2.7,45,-Math.PI*.54,4.6);
  pier(parent,-414,-50,2.3,31,1.54,4.0);
  pier(parent,-490,124,2.48,22,1.49,3.7);
  // Seen from the road and from the shoal. Keep the stilt deck clear of both driving lines.
  shelter(parent,-247,2.61,-17,2.43,9.4,7.3,4,true);
  pier(parent,-263,-20,2.53,13,-Math.PI*.68,2.65);
  for(const [x,z,r,s] of [[-291,15,.23,1],[-173,36,-.66,.78],[-273,22,.67,.64],[-312,12,.51,.78],
    [-514,167,1.65,1.27],[-521,146,1.62,1.05],[453,196,.1,1.23],[460,175,.5,.79],[460,257,-.66,.77],
    [132,305,.5,1.04],[-20,304,.42,.7],[-230,313,-.46,.84]]) {
    boats.push(boat(parent,x,z,r,[['#317776','#bf6b4f','#498ca2'][boats.length%3],'#e4d6b1'],s));
  }
  boats.push(boat(parent,-232,-14,.35,['#bf6249','#f2e6be'],1.31));
  boats.push(boat(parent,-150,24,-.24,['#307c91','#f6ecd3'],1.15));
  boats.push(boat(parent,431,111,.44,['#ae654a','#f4e6c9'],1.31));
  boats.push(boat(parent,-511,119,1.02,['#a85d3f','#e9dabe'],1.21));
  for(let i=0;i<49;i++) {
    const x=-385+random()*693,z=249+random()*42,y=track.heightAt(x,z);
    if(y<1.37||y>4.5||Math.abs(z-233)<16) continue;
    umbrella(parent,x,y,z,random()*.7,i%3===0?jadeCanvas:paleCanvas);
  }
  for(const [x,z] of [[-411,94],[-397,92],[-473,129],[-430,154],[-421,-25],[308,213],[-178,251],[39,250]]) {
    const y=track.heightAt(x,z);
    for(let j=0;j<4;j++) {
      const a=frame(parent,x+j*1.28,y+.59,z+(j%2)*.91,random()*.9);
      box(a,wood,0,0,0,1.12,.96,1.08);
      for(const side of [-1,1]) {
        box(a,trim,0,.02,side*.556,1.15,.13,.055);
        box(a,trim,side*.574,.33,0,.07,.13,1.11);
      }
      if(j%2===0) cylinder(parent,j===0?jadeCanvas:wood,x+j*1.28,y+1.38,z+(j%2)*.91,.36,.39,.69,10);
    }
  }
  const fishingNet=color('#546f62');
  for(const [x,z,rot] of [[-427,119,1.52],[-463,151,-.9],[-313,-17,.16]]) {
    const p=frame(parent,x,track.heightAt(x,z),z,rot);
    for(const side of [-1,1]) box(p,wood,side*1.53,1.15,0,.14,2.34,.14);
    box(p,trim,0,2.19,0,3.32,.16,.15);
    for(let k=-3;k<=3;k++) {
      beam(p,fishingNet,vector(-1.43,k*.16+1.37,.025),vector(1.43,k*.16+1.22,.025),.026);
      beam(p,fishingNet,vector(k*.36,2.04,.025),vector(k*.36+.16,.68,.025),.022);
    }
  }
  return boats;
}

export function panel(parent,x,y,z,w,h,title,sub='',accent='#90e9d0',bg='#123f44') {
  const t=texture(640,256,(ctx,bw,bh)=>{
    ctx.fillStyle=bg;ctx.fillRect(0,0,bw,bh);
    ctx.strokeStyle=accent;ctx.lineWidth=9;ctx.strokeRect(9,9,bw-18,bh-18);
    ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.fillStyle='#fffae7';
    const turn = title === '▶' ? 1 : title === '◀' ? -1 : 0;
    if (turn) {
      const y = bh * (sub ? .376 : .52);
      ctx.lineWidth = sub ? 21 : 27;
      ctx.lineCap = 'square';
      ctx.strokeStyle = '#fffae7';
      for (const x of [bw*.40, bw*.60]) {
        ctx.beginPath();
        ctx.moveTo(x-turn*32,y-31);
        ctx.lineTo(x+turn*32,y);
        ctx.lineTo(x-turn*32,y+31);
        ctx.stroke();
      }
    } else {
      ctx.font=`800 ${sub?77:154}px system-ui`;
      ctx.fillText(title,bw/2,bh*(sub?.365:.52),bw*.85);
    }
    if(sub) {ctx.fillStyle=accent;ctx.font='700 44px system-ui';ctx.fillText(sub,bw/2,bh*.742,bw*.86);}
  });
  return board(parent,t,x,y,z,w,h);
}
