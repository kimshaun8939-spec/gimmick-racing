import * as THREE from 'three';
import { seededRandom } from './glacierTrack.js';
import { waterMaterial } from './castleMaterials.js';
import { moatZ } from './castleTrack.js';
import { V, basis, opening, sign, tree } from './castleKit.js';
import { gateVillageLane, groundPatch } from './castleVerge.js';

const tanStone=['#b5a183','#bca98c','#9b8f77','#d1bda0','#b2a384'];
const slate=['#546064','#52646a','#74554d','#8d5d50','#665751'];
const cloth=['#943d35','#264d52','#c49351','#d5bb90','#744e51'];
const tau=Math.PI*2;
const wrap=t=>t-Math.floor(t);
const mix=(a,b,t)=>a+(b-a)*t;

function standard(kit,parent,p,yaw,span,height,color,flags){
  const { shape,link }=kit, loc=basis(p,yaw);
  link(loc(0,0,0),loc(0,height+.7,0),.11,'#503a2e');
  shape('cylinder',loc(0,height+.75,0),V(.20,.14,.20),'#cba262');
  link(loc(-.16,height,0),loc(span,height,0),.10,'#4f3c36');
  const n=9,m=5,pos=[],idx=[],colors=[];
  const main=new THREE.Color(color), border=new THREE.Color('#dfb96e');
  for(let j=0;j<=m;j++)for(let i=0;i<=n;i++){
    const f=i/n,g=j/m, tip=Math.max(0,1-Math.abs(f-.5)*2);
    pos.push(f*span,-g*(span*.88+tip*.33),0);
    const badge=(Math.abs(f-.49) + Math.abs(g-.47)*1.04)<.29;
    const c=i===1||i===n-1||j===1||j===m-1||badge?border:main;
    colors.push(c.r,c.g,c.b);
    if(j<m&&i<n){const k=j*(n+1)+i;idx.push(k,k+1,k+n+1,k+1,k+n+2,k+n+1);}
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  g.setIndex(idx);g.computeVertexNormals();
  const mesh=new THREE.Mesh(g,new THREE.MeshStandardMaterial({side:THREE.DoubleSide,vertexColors:true,roughness:.86}));
  mesh.position.copy(loc(0,height,0));mesh.rotation.y=yaw;mesh.userData.noBatch=true;
  parent.add(mesh);flags.push({mesh,span,base:pos,phase:p.x*.11+p.z*.06});
}

function curtain(kit,a,b,y0,y1,height,thick=2.6,battlement=true){
  const {shape,link}=kit;
  const length=Math.hypot(b.x-a.x,b.z-a.z);
  const angle=Math.atan2(b.x-a.x,b.z-a.z);
  const count=Math.ceil(length/9);
  for(let i=0;i<count;i++){
    const d0=i/count,d1=(i+1)/count,f=(d0+d1)/2;
    const loc=a.clone().lerp(b,f);loc.y=mix(y0,y1,f);
    shape('box',loc.clone().add(V(0,height*.46,0)),V(thick,height*1.12,length/count+.025),tanStone[i%tanStone.length],angle,null,'stone');
    shape('box',loc.clone().add(V(0,height,0)),V(thick+.45,.35,length/count+.055),'#d7c6a7',angle,null,'stone');
    if(battlement)for(const fraction of [.18,.69]){
      const q=a.clone().lerp(b,mix(d0,d1,fraction));q.y=mix(y0,y1,mix(d0,d1,fraction))+height+.64;
      shape('box',q,V(thick+.19,1.25,length/count*.27),'#b8a88d',angle,null,'stone');
    }
  }
  if(height<3)link(a.clone().setY(y0+.2),b.clone().setY(y1+.2),.28,'#b9a581','box','stone');
}

function tower(kit,p,r,h,roof=false){
  const {shape}=kit;
  shape('tower',p.clone().add(V(0,-r*.22,0)),V(r*2.12,r*.84,r*2.12),'#a18e70',0,null,'stone');
  shape('tower',p.clone().add(V(0,h*.47,0)),V(r*2,h,r*2),'#b5a687',0,null,'stone');
  shape('cylinder',p.clone().add(V(0,.39,0)),V(r*2.19,1,r*2.19),'#a49275',0,null,'stone');
  shape('cylinder',p.clone().add(V(0,h-1.1,0)),V(r*2.12,.66,r*2.12),'#cdbba0',0,null,'stone');
  shape('cylinder',p.clone().add(V(0,h-.23,0)),V(r*2.20,1.22,r*2.20),'#c5b294',0,null,'stone');
  for(let j=0;j<12;j++){
    const a=j/12*tau, x=Math.sin(a),z=Math.cos(a);
    if(!roof)shape('box',p.clone().add(V(x*r,h+.84,z*r)),V(r*.36,1.64,r*.36),tanStone[j%5],a,null,'stone');
    if(j%2===0){
      shape('box',p.clone().add(V(x*r*.94,h*.65,z*r*.94)),V(.43,1.7,.20),'#3d4038',a);
      shape('box',p.clone().add(V(x*r*.99,h*.65-1,z*r*.99)),V(.82,.15,.51),'#d5c4a4',a);
      shape('box',p.clone().add(V(x*r*.94,h*.82,z*r*.94)),V(.30,1.02,.19),'#434334',a);
    }
  }
  if(roof){
    shape('cone',p.clone().add(V(0,h+r*.70,0)),V(r*2.2,r*1.53,r*2.2),'#5b6870',.12,null,'tiles');
    shape('cylinder',p.clone().add(V(0,h+r*1.48,0)),V(.23,.74,.23),'#bb9d5f');
  }
}

function house(kit,p,yaw,w,d,h,choice){
  const {shape,link}=kit,loc=basis(p,yaw);
  kit.shadow(loc(w*.19,0,-d*.28),w*.80,d*.80,.35);
  const roof=slate[choice%5], beams=choice%2?'#685041':'#55483d';
  const wall=['#d8bea0','#c8ad88','#e0c7ac','#c6b996','#d6c2a3'][choice%5];
  shape('box',loc(0,.78,0),V(w+.32,1.9,d+.32),tanStone[choice%5],yaw,null,'stone');
  shape('box',loc(0,h*.49,0),V(w,h,d),wall,yaw);
  shape('roof',loc(0,h-.06,0),V(w+.76,h*.61,d+1.06),roof,yaw,null,'tiles');
  shape('roof',loc(0,h-.15,0),V(w,h*.55,d-.02),wall,yaw);
  link(loc(0,h*1.60,-d*.51-.45),loc(0,h*1.60,d*.51+.45),.17,roof,'box');
  for(const side of [-1,1]){
    const z=side*d*.505;
    for(const x of [-w*.46,0,w*.46])link(loc(x,0,z),loc(x,h,z),.23,beams,'box');
    for(const y of [h*.20,h*.52,h*.92])shape('box',loc(0,y,z),V(w+.13,.24,.24),beams,yaw);
    for(const k of [-1,1]){
      link(loc(k*w*.46,h*.53,z),loc(k*w*.12,h*.91,z),.16,beams,'box');
      const x=k*w*.25;
      shape('box',loc(x,h*.71,z+side*.08),V(w*.18,h*.26,.20),'#433c33',yaw);
      shape('box',loc(x,h*.71,z+side*.20),V(.10,h*.25,.10),'#b58d5b',yaw);
      shape('box',loc(x,h*.70,z+side*.21),V(w*.165,.11,.10),'#b58d5b',yaw);
      shape('box',loc(x+k*w*.13,h*.71,z+side*.09),V(w*.08,h*.22,.14),roof,yaw);
    }
    shape('box',loc(w*.12,h*.22,z+side*.12),V(w*.17,h*.48,.26),'#4f493c',yaw);
    shape('box',loc(w*.12,.13,z+side*.40),V(w*.26,.26,.89),'#a99778',yaw,null,'stone');
  }
  for(const side of [-1,1]){
    const x=side*w*.507;
    for(const z of [-d*.46,0,d*.46]) link(loc(x,.7,z),loc(x,h-.14,z),.21,beams,'box');
    for(const z of [-d*.26,d*.26]){
      shape('box',loc(x+side*.10,h*.68,z),V(.22,h*.27,d*.16),'#4b4a3e',yaw);
      shape('box',loc(x+side*.19,h*.58,z),V(.29,.14,d*.21),'#c4ab85',yaw);
    }
  }
  shape('box',loc(w*.22,h*1.31,d*.18),V(.89,h*.79,.96),tanStone[choice%5],yaw,null,'stone');
  shape('box',loc(w*.22,h*1.72,d*.18),V(1.15,.24,1.16),'#918475',yaw,null,'stone');
}

function awning(kit,p,yaw,w,d,tone){
  const {shape,link}=kit,loc=basis(p,yaw);
  for(const a of [-1,1])for(const b of [-1,1])link(loc(a*w*.45,0,b*d*.46),loc(a*w*.45,2.72,b*d*.46),.14,'#684b38');
  for(let j=0;j<9;j++){
    const z=d*(j/9-.5)+d/18;
    shape('roof',loc(0,2.64,z),V(w+.32,.87,d/9+.028),j%3===0?'#dcca9e':tone,yaw);
    for(const x of [-1,1])shape('box',loc(x*(w*.5+.12),2.55,z),V(.08,.26,d/9+.02),j%3===0?'#dcca9e':tone,yaw);
  }
  shape('box',loc(.05,.89,.06),V(w*.74,.17,d*.70),'#845f40',yaw);
  shape('box',loc(0,.43,.09),V(w*.65,.86,d*.61),'#9e724b',yaw);
  for(let j=0;j<5;j++){
    shape('box',loc(w*(j/6-.34),1.06,0),V(w*.105,.22,d*.21),'#775740',yaw);
    shape('twig',loc(w*(j/6-.34),1.28,0),V(.33,.18,.35),['#b99550','#9d4838','#7d8250','#bc9f52','#67655d'][j],j);
  }
}

function villageDetails(kit,parent,track){
  const {shape,link}=kit, h=track.heightAt;
  const bands=[];
  const alleys=[[[154,27],[153,35],[158,47]],[[183,24],[184,33],[178,43]],
    [[114,-112],[112,-122],[104,-138]],[[168,-121],[171,-133],[171,-152]],
    [[232,-125],[234,-139],[227,-157]],gateVillageLane];
  for(const path of alleys){
    const rows=[];
    for(let i=1;i<path.length;i++){
      const [ax,az]=path[i-1], [bx,bz]=path[i], length=Math.hypot(bx-ax,bz-az);
      const nx=(bz-az)/length, nz=(ax-bx)/length, steps=Math.ceil(length/1.6);
      for(let j=0;j<=steps;j++){
        const f=j/steps, x=mix(ax,bx,f),z=mix(az,bz,f);
        const width=1.75+.33*Math.sin(x*.24+z*.69);
        if(track.clearance(x,z)<width+1.8){
          if(rows.length>1)bands.push({rows:rows.splice(0),tone:'#9e8a70'});
          rows.length=0;
          continue;
        }
        rows.push([V(x+nx*width,0,z+nz*width),V(x-nx*width,0,z-nz*width)]);
      }
    }
    if(rows.length>1)bands.push({rows,tone:'#9e8a70'});
  }
  groundPatch(parent,track,bands);

  const {site,samples}=track.cutoff;
  const spot=(metres,side,offset)=>{
    const s=samples.find(s=>s.dist>=site.dist-metres);
    const p=track.surf(s,side*offset);
    return p.setY(h(p.x,p.z));
  };
  const well=spot(24,-1,14.1), wy=.9, wl=basis(well,wy);
  if(track.clearance(well.x,well.z)>5.8){
    shape('cylinder',wl(0,.04,0),V(3.25,.27,3.25),'#9f8c73',wy,null,'stone');
    shape('cylinder',wl(0,.26,0),V(2.39,.1,2.39),'#435450');
    for(let i=0;i<12;i++){
      const a=i/12*tau;
      for(const y of [.42,.78])shape('box',wl(Math.sin(a)*1.23,y,Math.cos(a)*1.23),
        V(.67,.31,.44),tanStone[(i+Math.round(y*4))%5],a+wy,null,'stone');
    }
    for(const x of [-1.16,1.16])link(wl(x,.19,0),wl(x,2.76,0),.17,'#63503b','box');
    shape('roof',wl(0,2.59,0),V(3.05,.77,2.78),'#68564b',wy+Math.PI/2,null,'tiles');
    link(wl(-1.15,1.88,0),wl(1.15,1.88,0),.15,'#75604c');
    link(wl(0,.56,0),wl(0,1.9,0),.027,'#ae9573');
    kit.shadow(well.clone().add(V(.64,0,-.74)),2.15,1.62,.28);
  }

  function cart(p,yaw,scale=1){
    if(track.clearance(p.x,p.z)<5.5)return;
    const at=basis(p,yaw), loc=(x,y,z)=>at(x*scale,y*scale,z*scale);
    const piece=(kind,x,y,z,w,h,d,tone,angle=yaw)=>
      shape(kind,loc(x,y,z),V(w*scale,h*scale,d*scale),tone,angle);
    piece('box',0,.79,0,1.53,.18,2.51,'#6c5037');
    for(const side of [-1,1]){
      piece('box',side*.75,1.02,0,.15,.39,2.58,'#9b7350');
      link(loc(side*.68,.68,1.05),loc(side*.95,.44,3.03),.114*scale,'#644d39','box');
      const center=loc(side*.90,.59,-.30);
      const wheel=(a,r)=>loc(side*.90,.59+Math.sin(a)*r,-.30+Math.cos(a)*r);
      for(let i=0;i<12;i++){
        const a=i/12*tau;
        link(wheel(a,.56),wheel(a+tau/12,.56),.115*scale,'#4b4238','box');
        if(i%2===0)link(center,wheel(a,.525),.061*scale,'#956f49','box');
      }
      piece('box',side*.90,.59,-.30,.19,.20,.20,'#665742');
    }
    piece('box',0,1.0,-1.19,1.5,.36,.14,'#9b7350');
    for(let i=0;i<3;i++)piece('twig',(i-1)*.38,1.16,-.49+i*.28,.32,.33,.43,'#bc9e66',yaw+i);
    kit.shadow(p.clone().add(V(.49*scale,0,-.40*scale)),1.85*scale,2.16*scale,.31);
  }
  cart(spot(20,1,15.8),-.57);
  cart(V(178,h(178,-44),-44),.95);
  cart(V(270,h(270,-2),-2),-.57,.74);
  cart(V(178,h(178,42),42),-.59,.79);

  const people=[[110,-49,1],[127,-53,3],[143,-41,.2],[150,-49,2],
    [169,-50,3.2],[175,-45,2.1],[183,-53,.1],[197,-44,-.5],[217,-51,1.2],[202,-63,5],
    [272,-4,1.4],[265,3,2.4],[258,9,-.6],[183,37,1.9],[180,43,-.8],[157,41,.4]];
  for(const [i,[x,z,yaw]] of people.entries()){
    if(track.clearance(x,z)<6.)continue;
    const p=V(x,h(x,z),z), loc=basis(p,yaw), color=cloth[i%cloth.length];
    const height=1.34+(i%4)*.11, stride=i%2?.085:0;
    for(const side of [-1,1]){
      link(loc(side*.095,.12,side*stride),loc(side*.087,height*.47,0),.145,'#544c42');
      link(loc(side*.18,height*.74,0),loc(side*.24,height*.49,side*.07),.105,color);
      shape('box',loc(side*.09,.065,side*stride+.055),V(.14,.13,.24),'#42382f',yaw);
    }
    shape('beam',loc(0,height*.59,0),V(.40,height*.38,.28),color,yaw);
    shape('twig',loc(0,height*.87,.015),V(.119,.153,.116),i%3?'#bd906e':'#947052',yaw);
    shape('cylinder',loc(0,height*.95,0),V(.31,.08,.26),i%3?'#76614c':'#b59b6c',yaw);
    kit.shadow(p.clone().add(V(.21,0,-.28)),.52,.57,.29);
  }
}

export function market(kit,parent,track,flags){
  const farms=[[-345,293,.10],[-92,235,-.12],[86,288,.18],[200,242,.08],[330,296,-.17],[407,226,-.46]];
  for(const [i,[x,z,a]] of farms.entries()){
    const h=track.heightAt(x,z);
    house(kit,V(x,h-.38,z),a,13+i%3*3,11,6.3+i%2*1.2,i);
    house(kit,V(x-19,track.heightAt(x-19,z+4)-.39,z+4),a+.1,7,9,3.8,i+1);
  }
  const {shape}=kit, rng=seededRandom(39271), h=track.heightAt;
  const center=V(158,h(158,-58),-58);
  // Short strips follow the slope between the market stalls instead of cutting through the ground.
  const paving=[];
  for(let ring=0;ring<22;ring++){
    const rows=[];
    for(let j=0;j<=96;j++){
      const a=j/96*tau, edge=1+.048*Math.sin(a*5);
      rows.push([Math.max(.012,ring/22),(ring+1)/22].map(r=>
        V(center.x+Math.cos(a)*44*r*edge,0,center.z+Math.sin(a)*23*r*edge)));
    }
    paving.push({rows,tone:'#b0a18a'});
  }
  groundPatch(parent,track,paving);
  shape('cylinder',center.clone().add(V(0,.22,0)),V(12,.48,12),'#bfad90',0,null,'stone');
  shape('cylinder',center.clone().add(V(0,.61,0)),V(10,.32,10),'#b1a186',0,null,'stone');
  shape('cylinder',center.clone().add(V(0,.78,0)),V(8.8,.08,8.8),'#527a72');
  shape('cylinder',center.clone().add(V(0,1.99,0)),V(1.38,2.77,1.38),'#c7b393',0,null,'stone');
  shape('cylinder',center.clone().add(V(0,3.12,0)),V(3.0,.40,3.0),'#d1c0a3',0,null,'stone');
    shape('tower',center.clone().add(V(0,4.50,0)),V(1.17,3.12,1.17),'#cfba92',0,null,'stone');
  shape('cylinder',center.clone().add(V(0,5.94,0)),V(2.62,.35,2.62),'#cfbd98',0,null,'stone');
  shape('twig',center.clone().add(V(0,6.30,0)),V(.61,.52,.61),'#c6b493');
  const streams=[];
  for(let j=0;j<7;j++){
    const a=j/7*tau;
    for(let i=0;i<=22;i++){
      const f=i/22,r=4.01*f;
      const y=.92+5.17*(1-f*f)+.25*Math.sin(Math.PI*f);
      const p=center.clone().add(V(Math.cos(a)*r,y,Math.sin(a)*r));
      streams.push(p);
    }
  }
  const spray=new THREE.BufferGeometry().setFromPoints(streams);
  parent.add(new THREE.Points(spray,new THREE.PointsMaterial({color:'#c3e6d8',size:.17,opacity:.73,transparent:true,depthWrite:false})));
  for(let i=0;i<15;i++){
    const a=i/15*tau, p=center.clone().add(V(Math.cos(a)*4.55,.91,Math.sin(a)*4.55));
    shape('box',p,V(2.1,.51,.42),'#d0bfa3',Math.PI/2-a,null,'stone');
  }
  const marketTables=[[105,-53,.34],[113,-57,-.42],[118,-49,.11],[130,-57,.23],[145,-43,-.15],[174,-46,.06],[187,-55,-.2],[201,-47,.48],
    [217,-57,.51],[125,-34,-.18],[142,-31,.12],[181,-31,-.4],[228,-65,.61]];
  for(const [i,[x,z,yaw]] of marketTables.entries()){
    if(track.clearance(x,z)<6)continue;
    const p=V(x,h(x,z),z);
    awning(kit,p,yaw,6.1+rng()*2,4.9+rng(),cloth[i%5]);
    if(i%4===1)standard(kit,parent,p.clone().add(V(-4.8,0,1.8)),1.2,1.65,6,cloth[i%5],flags);
  }
  const lots=[[381,30,1.10],[364,14,1.1],[348,-3,.9],[305,-44,.80],[294,-59,.72],[280,-69,.7],
    [260,-105,1.11],[243,-117,.41],[222,-123,.07],[200,-119,-.1],[181,-117,-.16],[161,-115,-.2],
    [139,-111,-.25],[121,-108,-.26],[99,-102,-.36],[82,-93,-.43],[64,-82,-.4],[49,-69,-.49],
    [22,-55,-.5],[6,-47,-.52],[-27,-28,.08],[-50,-27,.06],[-70,-27,.08],[-92,-28,.13],
    [244,-35,.5],[251,-21,.54],[273,-21,.62],[281,-7,.46],[301,0,.44],
    [109,13,.25],[130,19,.31],[151,21,.27],[171,19,.2],[193,16,.22],[213,13,.2],
    [160,-151,.1],[183,-148,.16],[207,-156,.02],[235,-155,-.51],[256,-151,.4],
  ];
  for(const [i,[x,z,angle]] of lots.entries()){
    const w=8+rng()*5,d=8+rng()*4, ht=4.2+rng()*3.4;
    if(track.clearance(x,z)<5.8)continue;
    house(kit,V(x,h(x,z)-.32,z),angle,w,d,ht,i);
  }
  for(let i=0;i<45;i++){
    const x=83+rng()*173,z=-132+rng()*24;
    if(track.clearance(x,z)<8) continue;
    shape('tower',V(x,h(x,z)+.51,z),V(.97,1.10,.97),'#846548',rng()*tau);
    shape('cylinder',V(x,h(x,z)+.63,z),V(1.02,.10,1.02),'#5a5343');
  }
  villageDetails(kit,parent,track);
}

export function fortress(kit,parent,track,flags){
  const h=track.heightAt, {shape}=kit;
  const p=V(-224,h(-224,-207)-.5,-207), loc=basis(p,.12);
  const skyline=[[-54,-37],[27,-35],[43,9],[27,47],[-40,51],[-59,14],[-54,-37]];
  for(let i=0;i<skyline.length-1;i++){
    const a=loc(skyline[i][0],0,skyline[i][1]), b=loc(skyline[i+1][0],0,skyline[i+1][1]);
    curtain(kit,a,b,h(a.x,a.z)-2,h(b.x,b.z)-2,11.4+i%3*.70,4.6);
    a.y=h(a.x,a.z)-1.35;
    const towerHeight=20.4+i%3*2.65;
    tower(kit,a,7.1+i%3*.48,towerHeight,i===1||i===4);
    if(i%3===0)standard(kit,parent,a.clone().add(V(0,towerHeight+.6,0)),.14+i,2.8,5.5,cloth[i%5],flags);
  }
  const yawKeep=.12, base=V(-207,h(-207,-183)+5.6,-183);
  const m=basis(base,yawKeep);
  const ledges=[[45,51,0,-4],[48,54,-4,-10],[51,58,-10,-26]];
  for(const [w,d,top,bottom] of ledges){
    shape('box',m(0,(top+bottom)*.5,0),V(w,top-bottom,d),'#a89779',yawKeep,null,'stone');
    shape('box',m(0,top-.3,0),V(w+.6,.51,d+.6),'#bda98b',yawKeep,null,'stone');
  }
  shape('box',m(0,19.1,0),V(39,39,45),'#c8b99b',yawKeep,null,'stone');
  for(const y of [10.6,26,38.1])shape('box',m(0,y,0),V(40.4,.59,46.6),'#d0bd9d',yawKeep,null,'stone');
  shape('roof',m(0,38,0),V(41.2,15.4,47.3),'#59666a',yawKeep,null,'tiles');
  for(const x of [-19.2,19.2])for(const z of [-22,22])tower(kit,m(x,-.4,z),5.55,41,true);
  for(const normal of [0,Math.PI/2,Math.PI,Math.PI*1.5]){
    const face=basis(base,yawKeep+normal), side=normal%Math.PI!==0;
    const depth=side?19.58:22.58;
    for(const x of [-10.4,0,10.4])for(const y of [12,20,31]){
      shape('box',face(x,y,depth),V(1.32,3.44,.27),'#514f43',yawKeep+normal);
      shape('box',face(x,y-1.80,depth),V(2.16,.27,.82),'#d3c2a4',yawKeep+normal);
    }
    if(normal===0||normal===Math.PI/2)standard(kit,parent,face(-7.2,27.8,depth+.45),yawKeep+normal,3.85,1.9,
      side?'#2f5660':'#8c403a',flags);
  }
  // Retaining wall beside the uphill braking zone.
    const curve=track.data.corners;
  const ridge=track.samples.filter((s,i)=>i%6===0&&s.t>curve[7].t0+.008&&s.t<curve[8].t1+.028);
  for(let i=1;i<ridge.length;i++){
    const u=ridge[i-1],v=ridge[i];
    const a=track.surf(u,-u.hw-4.05),b=track.surf(v,-v.hw-4.05);
    const ya=h(a.x,a.z)-.44,yb=h(b.x,b.z)-.44;
    curtain(kit,a,b,ya,yb,2.9,1.7,i%4!==0);
    if(i%5===1){
      const p=a.clone().setY(ya);
      tower(kit,p,2.0,5.1,i%2===0);
      if(i%10===1)standard(kit,parent,p,.62,1.61,7.9,cloth[i%5],flags);
    }
  }
  const from=track.indexAt(curve[6].t1)+9,to=track.indexAt(curve[7].t0)-5;
  for(let i=from;i<to;i+=7){
    const a=track.surf(track.S(i),-(track.S(i).hw+4.7));
    const b=track.surf(track.S(Math.min(i+7,to)),-(track.S(i).hw+4.7));
    curtain(kit,a,b,h(a.x,a.z),h(b.x,b.z),2.05,1.15,false);
    if((i-from)%28===0) shape('box',a.clone().add(V(0,.94,0)),V(1.8,2.65,1.8),'#b5a17f',0,null,'stone');
  }
  const descent=track.samples.filter((s,i)=>i%5===0&&s.t>curve[9].t1+.011&&s.t<curve[11].t0-.015);
  for(let i=1;i<descent.length;i++){
    const u=descent[i-1],v=descent[i],side=i<descent.length*.52?1:-1;
    if(i%10===9||i%10===0)continue;
    const a=track.surf(u,side*(u.hw+3.45)),b=track.surf(v,side*(v.hw+3.45));
    const ya=h(a.x,a.z)-.16,yb=h(b.x,b.z)-.16;
    curtain(kit,a,b,ya,yb,.96,.78,false);
    if(i%6===2){
      shape('box',a.clone().setY(ya+.65),V(1.23,1.65,1.23),tanStone[1],0,null,'stone');
      if(i%12===2)standard(kit,parent,a.clone().setY(ya),1.8,1.2,4.9,cloth[i%5],flags);
    }
  }
  const {site}=track.cutoff, yaw=Math.atan2(site.tan.x,site.tan.z);
  const w=track.data.gate.clear, q=site.pos.clone(), gl=basis(q,yaw);
  opening(parent,kit.archStone,q.clone().add(V(0,-.47,0)),yaw,w,3.55,1.83,8.8,7.45,6.6,'#c2ae90');
  for(const side of [-1,1]){
    for(let z=-3.3;z<=3.4;z+=6.6){
      for(let i=0;i<13;i++){
        const a=i/12*Math.PI, xx=Math.cos(a)*(w/2+.29), yy=3.08+Math.sin(a)*2.10;
        if(side===1)shape('box',gl(xx,yy,z),V(.56,.43,.40),'#d5bf9c',yaw,
          new THREE.Quaternion().setFromEuler(new THREE.Euler(0,yaw,Math.PI/2-a,'YXZ')),'stone');
      }
      shape('box',gl(side*(w/2+.24),1.56,z),V(.49,3.45,.55),'#d5bf9f',yaw,null,'stone');
      shape('box',gl(side*(w/2-.105),1.21,z-side*.02),V(.12,.76,.14),'#85dcbd',yaw);
      shape('box',gl(side*(w/2-.15),.70,z-side*.02),V(.17,.32,.26),'#493b31',yaw);
    }
    tower(kit,gl(side*7.05,-.5,0),3.15,10.8,true);
    const end=gl(side*22,-.5,2.6);
    curtain(kit,gl(side*8,-.5,0),end,q.y-.63,h(end.x,end.z)-.74,3.8,2.1);
    standard(kit,parent,gl(side*3.55,5.61,-3.6),yaw,.91,1.70,side===1?'#953e39':'#28575a',flags);
  }
  for(let i=-4;i<=4;i++){
    shape('box',gl(i*1.88,7.52,-2.98),V(1.10,1.09,1.0),'#c0aa89',yaw,null,'stone');
    shape('box',gl(i*1.88,7.52,2.98),V(1.10,1.09,1.0),'#c0aa89',yaw,null,'stone');
  }
  sign(parent,gl(0,6.18,-3.39),site.tan.clone().negate(),'OLD GATE','', 'gate');
}

export function bridge(kit,parent,track,flags){
  const {shape}=kit, w=track.data.bridge, {heightAt}=track;
  const mid=track.sampleAt((w.t0+w.t1)/2), p=mid.pos;
  const xs=[294,332,378,428,480,536,591,628];
  const v=[], ids=[];
  for(const x of xs) for(const side of [-1,1]) v.push(x,.12,moatZ(x)+side*21);
  for(let i=0;i<xs.length-1;i++)ids.push(i*2,i*2+1,i*2+2,i*2+1,i*2+3,i*2+2);
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(v,3));
  g.setIndex(ids);g.computeVertexNormals();
  parent.add(new THREE.Mesh(g,waterMaterial()));
  for(const x of [-1,1]){
    const y=mid.pos.y, z=p.z;
    for(const offset of [-21,0,21]){
      const q=V(p.x+x*(mid.hw-.62),-1.4,z+offset);
      opening(parent,kit.archStone,q,Math.PI/2,17.5,2.9,3.2,10.65,y+1.28,2.3,'#b4a487');
    }
    shape('box',V(p.x+x*8.3,y-.88,z),V(3.4,.76,66),'#b3a386',0,null,'stone');
    for(let i=track.indexAt(w.t0);i<=track.indexAt(w.t1);i+=2){
      const s=track.S(i), q=track.surf(s,x*(s.hw+1.23));
      shape('box',q.clone().add(V(0,.40,0)),V(.85,1.11,4.26),'#b7a68b',0,null,'stone');
      shape('box',q.clone().add(V(0,1.02,0)),V(1.14,.25,4.26),'#ccba99',0,null,'stone');
      if(i%8===track.indexAt(w.t0)%8)shape('box',q.clone().add(V(0,.62,0)),V(1.20,1.57,1.21),'#a69378',0,null,'stone');
    }
    for(let i=0;i<2;i++){
      const s=track.sampleAt(i?w.t1:w.t0), foot=track.surf(s,x*(s.hw+2.9));
      foot.y=Math.min(foot.y-.25,heightAt(foot.x,foot.z)+.4);
      tower(kit,foot,1.58,3.41);
      if(x<0 || i===0)standard(kit,parent,foot,.55+.75*i,1.55,7.35,cloth[(i+2+x)%5],flags);
    }
  }
}





