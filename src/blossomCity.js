import * as THREE from 'three';
import { reducedGraphics } from './gfxConfig.js';
import { placeInstancedLods } from './lodScenery.js';
import { canvasTexture, seededRandom } from './glacierTrack.js';
import { batch, row, standard } from './blossomWorld.js';

const stone = standard('#c9c6b7'), iron = standard('#526b77', { metalness: .37 });
const concrete = standard('#ffffff');
const cream = standard('#e2dac7');
const tube = new THREE.CylinderGeometry(.5, .5, 1, 7);
const vectorUp = new THREE.Vector3(0,1,0);
const { lerp, smoothstep } = THREE.MathUtils;

function pipes(root, material, lines) {
  if (!lines.length) return;
  const m = new THREE.InstancedMesh(tube, material, lines.length);
  const o = new THREE.Object3D();
  lines.forEach(([a,b,width],i) => {
    o.position.copy(a).lerp(b,.5);
    o.scale.set(width, a.distanceTo(b), width);
    o.quaternion.setFromUnitVectors(vectorUp,b.clone().sub(a).normalize());
    o.updateMatrix(); m.setMatrixAt(i,o.matrix);
  });
  root.add(m);
}
const p = (x,y,z) => new THREE.Vector3(x,y,z);

function clippedBlock() {
  const shape = new THREE.Shape();
  const corners = [[-.30,-.50],[.30,-.50],[.50,-.30],[.50,.30],
    [.30,.50],[-.30,.50],[-.50,.30],[-.50,-.30]];
  shape.moveTo(...corners[0]);
  for (const corner of corners.slice(1)) shape.lineTo(...corner);
  shape.closePath();
  const geometry = new THREE.ExtrudeGeometry(shape, { depth:1, bevelEnabled:false });
  geometry.rotateX(-Math.PI/2).translate(0,-.5,0);
  return geometry;
}

function facadeMaterial() {
  const material = standard('#ffffff', { roughness: .49 });
  material.onBeforeCompile = shader => {
    shader.vertexShader = 'varying vec3 worldBuilding; varying vec3 faceBuilding; varying vec2 block; varying float floorHeight;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      worldBuilding=(modelMatrix*instanceMatrix*vec4(position,1.)).xyz;
      faceBuilding=normal; block=instanceMatrix[3].xz;
      floorHeight=(position.y+.5)*instanceMatrix[1].y;`);
    shader.fragmentShader = 'varying vec3 worldBuilding; varying vec3 faceBuilding; varying vec2 block; varying float floorHeight;\n' +
      shader.fragmentShader.replace('#include <color_fragment>', `
      #include <color_fragment>
      vec3 p=worldBuilding;
      bool front=abs(faceBuilding.z)>.5;
      float u=front?p.x-block.x:p.z-block.y;
      float type=floor(fract(sin(dot(floor(block*.32),vec2(29.8,7.23)))*43758.5)*4.);
      vec2 q=vec2(u/(2.15+type*.50)+.5,floorHeight/(3.18+type*.31));
      vec2 f=fract(q);
      float wall=1.-step(.4,abs(faceBuilding.y));
      vec2 aa=max(fwidth(q)*.44,vec2(.016));
      float gap=type==0.?.09:type==1.?.29:.16;
      float vertical=type==2.?.07:.21;
      float edge=smoothstep(gap-aa.x,gap+aa.x,f.x)*(1.-smoothstep(1.-gap-aa.x,1.-gap+aa.x,f.x));
      edge*=smoothstep(vertical-aa.y,vertical+aa.y,f.y)*(1.-smoothstep(.91-aa.y,.91+aa.y,f.y));
      float apart=(1.-smoothstep(.29,.83,length(fwidth(q))))*wall;
      float hash=fract(sin(dot(floor(q),vec2(31.16,117.74)))*43758.5453);
      vec3 glassA=mix(vec3(.04,.105,.144),vec3(.092,.181,.20),type/3.);
      vec3 glassB=mix(vec3(.218,.340,.397),vec3(.25,.33,.34),type/3.);
      vec3 pane=mix(glassA,glassB,clamp(.19+hash*.55+f.y*.42,0.,1.));
      float blind=step(.85,hash)*(1.-smoothstep(.63,.73,f.y));
      pane=mix(pane,vec3(.35,.31,.235),blind*.57);
      float mullion=(1.-smoothstep(.018,.018+aa.x,abs(f.x-.5)))*step(1.5,type);
      pane*=1.-mullion*.63;
      diffuseColor.rgb=mix(diffuseColor.rgb,pane,edge*apart*.96);
      float ledge=1.-smoothstep(.035,.035+aa.y,abs(f.y-.14));
      diffuseColor.rgb*=1.-ledge*apart*.24;
      diffuseColor.rgb*=.96+.08*sin(p.y*.045+u*.027);
    `);
  };
  return material;
}

export function buildings(root, track, terrain) {
  const rand = seededRandom(9140), facades = [], terraces = [], plinths = [], equipment = [], ribs=[], roofRails=[];
  const clipped = [], clippedCaps = [], storefronts = [], awnings = [];
  const colors = ['#7eacb5','#abc9c8','#90a9bf','#aab2b6','#c5c7b4','#b7a8a1','#82aebb','#bbae9a'];
  function building(x,z,w,d,h,style=0,isLocal=false) {
    const floor = terrain(x,z) - 2, tint = colors[Math.floor(rand()*colors.length)];
    const chamfered = style===4 || style===5;
    const faces = chamfered ? clipped : facades;
    const caps = chamfered ? clippedCaps : terraces;
    const base = Math.min(8,h*.29), bottom = floor+base;
    plinths.push(row(x,floor+1,z,w+2.8,2,d+2.8,0,style===1?'#c4bcac':'#9eaaac'));
    facades.push(row(x,floor+(base+1.6)/2,z,w+3.2,base-1.6,d+3.2,0,style===1?'#c4bcac':'#94a3a5'));
    let top=bottom;
    function tier(cx,cz,width,depth,height) {
      faces.push(row(cx,top+height/2,cz,width,height,depth,0,tint));
      if(style===1 || style===3 || style===4) {
        for(let f=9;f<height-2;f+=11.4)caps.push(row(cx,top+f,cz,width+.54,.25,depth+.54));
      } else if(style===2) {
        for(const sign of [-1,1])for(const offset of [-.30,0,.30]){
          ribs.push(row(cx+offset*width,top+height/2,cz+sign*(depth/2+.18),.32,height,.43));
        }
      }
      top+=height;
      caps.push(row(cx,top,cz,width+.9,.49,depth+.9));
    }
    if(style===4){
      tier(x,z,w,d,(h-base)*.76);
      tier(x+w*.06,z,w*.73,d*.78,(h-base)*.24);
    }else if(style===5){
      tier(x,z,w,d,(h-base)*.60);
      tier(x-w*.14,z+d*.10,w*.62,d*.68,(h-base)*.40);
    }else if(style===3){
      tier(x,z,w,d,(h-base)*.54);
      tier(x-w*.09,z+d*.08,w*.76,d*.81,(h-base)*.34);
      tier(x-w*.11,z+d*.11,w*.51,d*.52,(h-base)*.22);
    }else if(style===1){
      tier(x,z,w,d,(h-base)*.72);
      tier(x+w*.08,z-d*.06,w*.75,d*.70,(h-base)*.32);
    }else{
      tier(x,z,w,d,h-base);
    }
    const capW=w*(style===3?.51:style===1?.75:style===4?.73:style===5?.62:1);
    const capD=d*(style===3?.52:style===1?.70:style===4?.78:style===5?.68:1);
    const roofX=x+(style===3?-w*.11:style===1?w*.08:style===4?w*.06:style===5?-w*.14:0);
    const roofZ=z+(style===3?d*.11:style===1?-d*.06:style===5?d*.10:0);
    equipment.push(row(roofX-capW*.09,top+1.18,roofZ-capD*.12,capW*.35,2.36,capD*.31));
    for(const s of [-1,1]) {
      if (!chamfered) roofRails.push(row(roofX,top+.63,roofZ+s*(capD*.5-.22),capW,.76,.20),
        row(roofX+s*(capW*.5-.22),top+.63,roofZ,.20,.76,capD));
      equipment.push(row(roofX+s*capW*.19,top+.68,roofZ+capD*.23,1.75,1.14,2.1));
    }
    if(h>65) {
      const mast=3.5+rand()*7;
      equipment.push(row(roofX,top+mast*.5+1.8,roofZ,.27,mast,.27),
        row(roofX,top+mast*.84+1.8,roofZ,2.9,.17,.19));
    }
    if (isLocal) {
      const nearest=track.nearbyMain(x,z);
      if (!nearest.sample) return;
      const dx=nearest.sample.pos.x-x, dz=nearest.sample.pos.z-z;
      const side=Math.abs(dx/w)>Math.abs(dz/d);
      const yaw=side ? Math.PI/2 : 0;
      const sign=Math.sign(side?dx:dz);
      const front=sign*((side?w:d)/2+1.65);
      const horizontal=side?d:w, entry=Math.min(horizontal*.54,15);
      const at=(u, height, depth, width, thick, span, color) => row(
        side?x+front+sign*depth:x+u,floor+2+height,side?z+u:z+front+sign*depth,
        width,thick,span,yaw,color);
      storefronts.push(at(0,1.85,.06,entry,3.35,.16,'#3e565e'));
      for (const u of [-.46,-.17,.17,.46]) storefronts.push(at(u*entry,1.83,.18,.14,3.36,.16,'#d7c8ad'));
      awnings.push(at(0,3.7,1.12,entry+1.2,.26,2.6,chamfered?'#607f81':'#aa8c70'));
      awnings.push(at(0,.18,.83,entry+1.4,.27,1.9,'#b8b3a5'));
    }
  }
  // T2/T3 street walls, with a plaza between the curve and the tower entrance.
  const local = [
    [615,295,28,31,39,1],[632,346,25,33,60,1],[640,397,34,28,46,0],[579,349,36,29,48,0],
    [532,362,27,34,53,1],[486,367,28,31,37,0],[466,414,25,36,48,1],
    [402,430,28,31,39,0],[383,467,23,24,30,0],[406,247,37,29,22,0],
    [463,249,29,25,34,1],[516,254,24,22,24,0],[607,243,26,25,29,0],
    [286,350,26,40,23,1],[285,401,22,30,28,0],[284,444,25,32,33,1],
    [185,553,32,30,31,1],[232,550,30,24,22,0],[284,544,30,28,36,1],
  ];
  const localProfiles = {0:4, 1:5, 3:4, 6:5, 9:4, 14:5};
  local.forEach((args,i) => building(...args.slice(0,5), localProfiles[i] ?? (i%4===2?2:args[5]), true));
  for(const [x,z,w,d,h,style] of [[-289,285,29,21,27,1],[-232,292,37,25,43,2],[-189,288,24,24,33,0],
    [-101,290,36,24,49,3],[-55,288,28,24,38,1],[4,289,39,27,30,2],[65,294,26,26,54,3],
    [114,290,40,26,34,0],[166,298,31,23,43,1],[210,300,27,23,32,2],[257,282,23,20,33,0]]){
    building(x,z,w,d,h,style);
  }
  for (let layer=0; layer<4; layer++) for (let i=0; i<25; i++) {
    const x = -1160+i*103+rand()*51, z = 613+layer*79+rand()*26;
    const parks = Math.exp(-(((x-12)/365)**2));
    if (rand() < parks*.54) continue;
    const center = Math.exp(-(((x-540)/560)**2));
    const h = 18+rand()*32+center*(15+rand()*69);
    building(x,z,19+rand()*28,18+rand()*27,h,Math.floor(rand()*4));
  }
  for (let layer=0; layer<3; layer++) for (let i=0; i<23; i++) {
    const x=-1060+i*101+rand()*49, z=-228-layer*76-rand()*29;
    if (rand()<.23) continue;
    const h=14+rand()*29+(x>375?rand()*52:0);
    building(x,z,19+rand()*21,19+rand()*23,h,Math.floor(rand()*3));
  }
  building(814,461,42,45,104,3);
  building(716,530,30,37,83,1);
  building(886,529,29,35,77,0);
  building(651,587,29,37,66,0);
  const facade=facadeMaterial(), chamfer=clippedBlock();
  batch(root,facade,facades);
  batch(root,facade,clipped,chamfer);
  batch(root,stone,clippedCaps,chamfer);
  batch(root,concrete,storefronts);
  batch(root,concrete,awnings);
  batch(root,concrete,plinths);
  batch(root,stone,terraces);
  const compact = reducedGraphics();
  for (const [material, rows] of [[stone, roofRails], [concrete, ribs], [iron, equipment]]) {
    const details = batch(root, material, rows);
    if (compact && details) placeInstancedLods(root, details, { cellSize: 195, near: 255 });
  }
}

export function bridges(root, track) {
  const decks = [], beams = [], towers = [], lines = [], steel = [], cables = [];
  for (const [name,za,zb] of [['east',64,252],['west',245,68]]) {
    const east = name === 'east';
    const list = track.samples.filter(s => (east ? s.pos.x > 480 : s.pos.x < -420) &&
      s.pos.z >= Math.min(za,zb) && s.pos.z <= Math.max(za,zb));
    const base = east ? '#b0bbc0' : '#9ba9a8';
    track.strip(list, s => [[-s.hw-1.52,-.12],[-s.hw-1.52,-1.57],[s.hw+1.52,-1.57],[s.hw+1.52,-.12]],
      standard(base, { side: THREE.DoubleSide }), { chunk: 100 });
    for (let i=0;i<list.length;i+=3) {
      const s=list[i], yaw=Math.atan2(s.tan.x,s.tan.z);
      for (const side of [-1,1]) {
        const q=track.surf(s,side*(s.hw+1.25));
        beams.push(row(q.x,q.y+.6,q.z,.1,1.26,.12,yaw));
        if (i+3<list.length) {
          const n=track.surf(list[i+3],side*(s.hw+1.25));
          for (const y of [.94,1.36]) lines.push([q.clone().add(p(0,y,0)),n.clone().add(p(0,y,0)),.085]);
        }
      }
    }
    for (const z of [103,153,196]) {
      const s=list.reduce((best,q)=>Math.abs(q.pos.z-z)<Math.abs(best.pos.z-z)?q:best);
      const { x, y }=s.pos;
      const yaw=Math.atan2(s.tan.x,s.tan.z);
      for (const sign of [-1,1]) {
        const q=track.surf(s,5.7*sign);
        towers.push(row(q.x,y/2-3.9,q.z,2.95,y+5.2,3.45,yaw));
        decks.push(row(q.x,y-2.1,q.z,8,1.45,3.9,yaw));
      }
      towers.push(row(x,-4.2,z,17,1.3,6,yaw));
    }
    const constZ=east?[75,214]:[86,216];
    const sides=[-1,1].map(side=>{
      const rib=[];
      for(let i=0;i<=30;i++){
        const z=lerp(constZ[0],constZ[1],i/30);
        const s=list.reduce((best,q)=>Math.abs(q.pos.z-z)<Math.abs(best.pos.z-z)?q:best);
        const q=track.surf(s,side*(s.hw+1.68));
        q.z=z;
        const lift=Math.sin(Math.PI*i/30)**.87*(east?17.8:12);
        const a=q.clone().add(p(0,lift+.22,0));
        const b=a.clone().addScaledVector(s.right,side*.44).add(p(0,lift*.039+.41,0));
        if(i>0)steel.push([rib[i-1].a,a,east?.66:.73],[rib[i-1].b,b,.39]);
        if(i%2===0)steel.push([a,b,.23]);
        rib.push({a,b,q});
      }
      for(let i=3;i<28;i+=2){
        const {a,q}=rib[i];
        const c=rib[i-2].q.clone();
        cables.push([a,q,east?.105:.13],[a,c,east?.078:.072]);
      }
      for(const i of [0,30]){
        const q=rib[i].q;
        decks.push(row(q.x,q.y-.18,q.z,2.6,1.25,3.8));
      }
      return rib;
    });
    for(let i=5;i<30;i+=5){
      const a=sides[0][i].a, b=sides[1][i].a;
      steel.push([a,b,.31]);
      if(i<25)steel.push([a,sides[1][i+2].a,.17]);
    }
  }
  batch(root,iron,beams);
  batch(root,stone,towers); batch(root,cream,decks);
  pipes(root,standard('#627f89',{metalness:.44,roughness:.48}),lines);
  pipes(root,standard('#678b94',{metalness:.48,roughness:.40}),steel);
  pipes(root,standard('#94a6a5',{metalness:.48,roughness:.46}),cables);
}

function sign(text, subtitle, background = '#23595c') {
  const texture = canvasTexture(512,128,(ctx,w,h)=>{
    ctx.fillStyle=background; ctx.fillRect(0,0,w,h);
    ctx.strokeStyle='#eae4d2'; ctx.lineWidth=3; ctx.strokeRect(7,7,w-14,h-14);
    ctx.textAlign='center'; ctx.fillStyle='#fcf6e7';
    ctx.font=subtitle?'700 44px sans-serif':'700 66px sans-serif';
    ctx.fillText(text,w/2,subtitle?58:86,w-35);
    if (subtitle) {
      ctx.font='600 24px sans-serif'; ctx.fillStyle='#e1e3ce';
      ctx.fillText(subtitle,w/2,99,w-33);
    }
  });
  return new THREE.MeshBasicMaterial({ map:texture, side:THREE.DoubleSide });
}
function routeSign(shortcut) {
  const map=canvasTexture(512,140,(ctx,w,h)=>{
    ctx.fillStyle=shortcut?'#09624e':'#365271';
    ctx.fillRect(0,0,w,h);
    ctx.strokeStyle='#fff5dd'; ctx.lineWidth=5; ctx.strokeRect(7,7,w-14,h-14);
    ctx.fillStyle='#fff5dd';
    ctx.font='800 62px sans-serif';
    ctx.fillText(shortcut?'지하차도':'본선',116,76);
    ctx.font='700 30px sans-serif';
    ctx.fillText(shortcut?'감속 · 한 줄':'도심 광장',119,116);
    ctx.save(); ctx.translate(64,73); ctx.rotate(shortcut?-Math.PI/4:0);
    ctx.beginPath();
    ctx.moveTo(0,-35); ctx.lineTo(26,-7); ctx.lineTo(11,-7);
    ctx.lineTo(11,28); ctx.lineTo(-11,28); ctx.lineTo(-11,-7);
    ctx.lineTo(-26,-7); ctx.closePath(); ctx.fill();
    ctx.restore();
  });
  return new THREE.MeshBasicMaterial({ map, side:THREE.DoubleSide });
}
function board(root, s, x, y, w, h, material) {
  const q=s.pos.clone().addScaledVector(s.right,x).add(p(0,y,0));
  const m=new THREE.Mesh(new THREE.PlaneGeometry(w,h),material);
  m.position.copy(q); m.rotation.y=Math.atan2(-s.tan.x,-s.tan.z);
  root.add(m);
}

export function streets(root, track, terrain) {
  const lamps=[], lampGlass=[], posts=[], planters=[], seats=[], lightLines=[], sidewalk=[], bars=[], slats=[];
  const warm=new THREE.MeshBasicMaterial({color:'#fcf0cf'});
  const teal=standard('#698788'), wood=standard('#8b674c');
  const {data}=track;
  for (const [a,b,step] of [[-.048,.193,22],[.283,.345,25],[.35,.47,29],[.482,.715,32],[.83,.93,30]]) {
    for (let t=a;t<b;t+=step/track.length) {
      const s=track.sampleAt(t), yaw=Math.atan2(s.tan.x,s.tan.z);
      for (const side of [-1,1]) {
        const q=track.surf(s,side*(s.hw+2.6));
        const n=track.nearestBranch(q.x,q.z);
        if (n && n.dist<n.sample.hw+4) continue;
        const floor=terrain(q.x,q.z);
        lamps.push(row(q.x,floor+3.25,q.z,.10,6.5,.10));
        const arm=q.clone().addScaledVector(s.right,-1.2*side);
        lightLines.push([p(q.x,floor+6.46,q.z),p(arm.x,floor+6.46,arm.z),.088]);
        lampGlass.push(row(arm.x,floor+6.39,arm.z,.54,.12,.27,yaw+Math.PI/2));
      }
    }
  }
  for (const spec of data.braking) {
    const s=track.sampleAt(spec.t), q=track.surf(s,spec.side*(s.hw+1.85));
    posts.push(row(q.x,q.y+1,q.z,.11,2,.11));
    board(root,s,spec.side*(s.hw+1.85),2.2,2.6,.85,sign(String(spec.metres),null,'#584b52'));
  }
  const arrows=new Map();
  for(const side of [-1,1]){
    const map=canvasTexture(256,96,(ctx,w,h)=>{
      ctx.fillStyle='#783c53';ctx.fillRect(0,0,w,h);
      ctx.strokeStyle='#fff4e5';ctx.lineWidth=4;ctx.strokeRect(5,5,w-10,h-10);
      ctx.lineWidth=12;ctx.lineJoin='round';
      for(const x of [83,128,173]){
        ctx.beginPath();ctx.moveTo(x-side*9,24);ctx.lineTo(x+side*13,48);
        ctx.lineTo(x-side*9,72);ctx.stroke();
      }
    });
    arrows.set(side,new THREE.MeshBasicMaterial({map,side:THREE.DoubleSide}));
  }
  for(const corner of data.corners.filter(c=>['T1','T2','T7','T9'].includes(c.id))){
    for(const m of [13,29,44]){
      const s=track.sampleAt(corner.t0+m/track.length);
      const x=-corner.side*(s.hw+1.52);
      const foot=track.surf(s,x).addScaledVector(s.tan,.17);
      posts.push(row(foot.x,foot.y+1.12,foot.z,.12,2.24,.13));
      board(root,s,x,2.18,3.15,1.06,arrows.get(corner.side));
    }
  }
  const start=track.sampleAt(0);
  for (const n of [-1,1]) {
    const q=track.surf(start,11.8*n);
    posts.push(row(q.x,q.y+4.18,q.z,1.2,8.36,1.3));
    const r=track.surf(start,14.7*n);
    planters.push(row(r.x,r.y+.39,r.z,4.6,.73,3.3,0,'#9e9e8f'));
  }
  const q=start.pos;
  sidewalk.push(row(q.x,q.y+7.53,q.z,1.2,1.35,24.9));
  bars.push(row(q.x-.68,q.y+8.21,q.z,.13,.09,23.4));
  const startSign=sign('벚꽃 강변','BLOSSOM RIVERSIDE');
  const front={...start,pos:start.pos.clone().addScaledVector(start.tan,-.65)};
  const back={...start,tan:start.tan.clone().negate(),pos:start.pos.clone().addScaledVector(start.tan,.65)};
  board(root,front,0,7.53,14.8,1.45,startSign);
  board(root,back,0,7.53,14.8,1.45,startSign);
  const turn=track.turn, enter=track.sampleAt(turn.t0-105/track.length);
  const upstream={...enter,pos:enter.pos.clone().addScaledVector(enter.tan,-.2)};
  const shortcutSign=routeSign(true);
  board(root,upstream,-4.3,6.29,9.6,2.62,shortcutSign);
  board(root,upstream,5.1,6.29,8.4,2.30,routeSign(false));
  const pole=track.surf(enter,11.6), a=p(pole.x,pole.y,pole.z), b=p(pole.x,pole.y+7.62,pole.z);
  lightLines.push([a,b,.28],[b,track.surf(enter,-9.05,7.62),.26]);
  for (const s of track.branch.portal) {
    if (s.i%5) continue;
    const r=track.surf(s,-s.hw+.26,3.98);
    const f=track.surf(s,s.hw-.26,3.98);
    for(const v of [r,f]) lampGlass.push(row(v.x,v.y,v.z,.16,.085,1.8,Math.atan2(s.tan.x,s.tan.z)));
  }
  const mouth=track.branch.portal[0];
  board(root,mouth,0,4.66,5.7,.85,sign('강변 지하차도',null,'#09624e'));
  const warning=track.branch.samples.find(s=>s.dist>91);
  const markerX=-warning.hw-2.15;
  board(root,warning,markerX,2.70,4.6,1.42,shortcutSign);
  for (const offset of [-1.65,1.65]) {
    const q=track.surf(warning,markerX+offset).addScaledVector(warning.tan,.17);
    const ground=terrain(q.x,q.z), top=warning.pos.y+2.70;
    posts.push(row(q.x,(ground+top)/2,q.z,.12,top-ground,.13));
  }
  const arrowsOnRoad=[];
  for (const distance of [26,47,70,94]) {
    const s=track.branch.samples.find(s=>s.dist>=distance);
    for(const [lateral,forward] of [[-.30,-2.7],[.30,-2.7],[.30,.35],[-.30,-2.7],[.30,.35],
      [-.30,.35],[-.96,.32],[.96,.32],[0,2.6]]){
      arrowsOnRoad.push(...track.surf(s,lateral,.056).addScaledVector(s.tan3,forward));
    }
  }
  const guide=new THREE.BufferGeometry();
  guide.setAttribute('position',new THREE.Float32BufferAttribute(arrowsOnRoad,3));
  root.add(new THREE.Mesh(guide,new THREE.MeshBasicMaterial({color:'#bce0d0',side:THREE.DoubleSide})));
  for (const [x,z,radius] of [[-189,342,6],[68,414,7],[156,438,5],[454,270,5.3],[-350,292,6]]) {
    const y=terrain(x,z);
    planters.push(row(x,y+.21,z,radius*2,.42,6,0,'#b7b7a6'));
    for (const dx of [-1,1]) {
      const n=x+radius*dx;
      seats.push(row(n,y+.52,z-2.8,2.4,.12,.49));
      bars.push(row(n,y+.27,z-2.8,.10,.53,.52),row(n+.89,y+.27,z-2.8,.10,.53,.52));
      slats.push(row(n,y+.85,z-2.98,2.4,.18,.08));
    }
  }
  batch(root,iron,lamps); batch(root,warm,lampGlass);
  batch(root,iron,posts); batch(root,concrete,planters);
  batch(root,wood,seats); batch(root,wood,slats); batch(root,iron,bars);
  batch(root,teal,sidewalk); pipes(root,iron,lightLines);
}
