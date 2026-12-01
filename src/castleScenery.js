import * as THREE from 'three';
import { V, sceneryKit, sign, basis, opening } from './castleKit.js';
import { skyAndLight, ridges, countryside } from './castleLandscape.js';
import { bridge, fortress, market } from './castleVillage.js';
import { gateFields } from './castleVerge.js';

function cornerBeacons(kit,track){
  const {shape,link}=kit;
  const bends=[0,3,6,7,10,11];
  for(const i of bends){
    const c=track.data.corners[i];
    for(const m of [8,25]){
      const s=track.sampleAt(c.t0+m/track.length), side=-c.turn;
      const p=track.surf(s,side*(s.hw+2.26));
      if(track.clearance(p.x,p.z)<1.65)continue;
      p.y=track.heightAt(p.x,p.z);
      const face=s.tan.clone().negate().addScaledVector(s.right,-side*.24).normalize();
      const yaw=Math.atan2(face.x,face.z), board=basis(p,yaw);
      for(const x of [-.63,.63])link(board(x,-.19,0),board(x,1.46,0),.115,'#635340','box');
      shape('box',board(0,1.39,0),V(1.75,.88,.16),'#30484b',yaw);
      const x=c.turn;
      for(const y of [1.16,1.63])link(board(-.42*x,y,.105),board(.39*x,1.395,.105),.12,'#f2e2bd','box');
    }
  }
}

function roadside(kit,group,track){
  const {shape,link}=kit, data=track.data, h=track.heightAt;
  function notice(t,side,title,sub,kind='direction',offset=3.45){
    const s=track.sampleAt(t), pos=track.surf(s,side*(s.hw+offset)), face=s.tan.clone().negate();
    pos.y=h(pos.x,pos.z)+(kind==='distance'?1.90:2.82);
    const width=sign(group,pos,face,title,sub,kind);
    for(const a of [-1,1]){
      const foot=pos.clone().addScaledVector(s.right,a*width*.34);
      foot.y=h(foot.x,foot.z)-.15;
      const top=pos.clone().addScaledVector(s.right,a*width*.34).addScaledVector(face,-.095);
      link(foot,top,.16,'#665640','box');
    }
  }
  for(const {t,side,m} of data.braking)notice(t,side,String(m),'','distance',2.93);
  const guides=[['VINEYARD','BRAKE  /  LEFT',0,37],['MOAT BRIDGE','KEEP TO THE STONEWAY',1,62],
    ['MARKET RING','LEFT  •  PASSING SPACE',3,43],['MARKET EXIT','RIGHT  •  MERGE',5,33],
    ['UPPER WALL','BRAKE  /  RIGHT',6,47],['KEEP HAIRPIN','LEFT  /  UPHILL',7,44],
    ['RIDGE DESCENT','LEFT  •  FAST',9,44],['DOWNHILL','HOLD THE WIDE LINE',10,71],['VINE ROW','BRAKE  /  LEFT',11,45]];
  for(const [title,sub,i,m] of guides){
    const c=data.corners[i];
    notice(c.t0-m/track.length,i===7?-c.turn:c.turn,title,sub,'direction',4.4);
  }
  cornerBeacons(kit,track);
  const from=track.sampleAt(data.gate.t0), gate=track.cutoff.site;
  const side=Math.sign(gate.pos.clone().sub(from.pos).dot(from.right));
  const turn=side>0?'RIGHT':'LEFT';
  notice(data.gate.notice-16/track.length,side,'OLD GATE',`${turn}  /  SINGLE FILE`,'gate',5.3);
  notice(data.gate.t0-22/track.length,-side,'MARKET RING','WIDE ROUTE  /  KEEP ROAD','direction',6.2);
  notice(data.gate.t0+16/track.length,side,'OLD GATE',turn+'  /  FOLLOW TEAL LIGHTS','gate',3.55);
  const postAt=track.cutoff.samples.filter(s=>s.separation>9&&s.dist<gate.dist-9).filter((_,i)=>i%8===0);
  for(const s of postAt) for(const side of [-1,1]){
    const p=track.surf(s,side*4.73);
    p.y=Math.min(p.y, h(p.x,p.z)+.17);
    shape('box',p.clone().add(V(0,.57,0)),V(.19,1.18,.19),'#554f41');
    shape('box',p.clone().add(V(0,1.04,0)),V(.24,.24,.24),'#83cdb2');
  }
  const start=track.S(0), yaw=Math.atan2(start.tan.x,start.tan.z);
  const pt=basis(start.pos,yaw);
  const dw=start.hw+2.4;
  opening(group,kit.archStone,start.pos.clone().add(V(0,-.75,0)),yaw,2*dw,7.95,3.80,dw+1.48,13.25,3.7,'#b4a083');
  for(const i of [-1,1]){
    shape('box',pt(i*(dw+1.04),.54,0),V(3.16,1.09,4.38),'#a79477',yaw,null,'stone');
    for(let j=0;j<3;j++)shape('box',pt(i*(dw+1.04),12.55+j*.74,0),V(3.06-j*.21,.49,4.19-j*.15),'#c7b394',yaw,null,'stone');
  }
  for(let i=-7;i<=7;i++)shape('box',pt(i*1.84,12.93,-1.4),V(1.23,1.25,.96),'#c5b192',yaw,null,'stone');
  sign(group,pt(0,10.54,-1.91),start.tan.clone().negate(),'CASTLE VILLAGE','VINEYARD CIRCUIT','gate');
  const lamps=[];
  for(let i=0;i<5;i++){
    const lamp=new THREE.Mesh(new THREE.SphereGeometry(.30,10,7),new THREE.MeshStandardMaterial({color:'#48352d',emissive:'#e52215',emissiveIntensity:0}));
    lamp.position.copy(pt((2-i)*.79,7.62,-2.01));
    group.add(lamp);lamps.push(lamp);
  }
  return lamps;
}

export function buildScenery(track,scene){
  const group=new THREE.Group();group.name='castle-scenery';scene.add(group);
  skyAndLight(scene);ridges(group);
  const kit=sceneryKit(group,track),flags=[];
  countryside(kit,group,track);
  gateFields(kit,group,track);
  bridge(kit,group,track,flags);
  market(kit,group,track,flags);
  fortress(kit,group,track,flags);
  const lamps=roadside(kit,group,track);
  kit.finish();
  kit.paintShadows();
  let lastLights = -1;
  function animate(time){
    const race=globalThis.game?.race;
    const lights=race?.phase==='countdown'?race.lights:0;
    if(lights!==lastLights){setStartLights(lights);lastLights=lights;}
    for(const {mesh,span,base,phase} of flags){
      const p=mesh.geometry.attributes.position;
      for(let i=0;i<p.count;i++){
        const x=base[i*3];
        const wave=(.53*Math.sin(time*2.8+phase-x*3.42)+.21*Math.sin(time*5.16+phase+x*4.17));
        p.setZ(i,span*.22*wave*(x/span)*(.50-base[i*3+1]/span));
      }
      p.needsUpdate=true;
      mesh.geometry.computeVertexNormals();
    }
  }
  function setStartLights(count){
    for(const [i,lamp] of lamps.entries()){
      lamp.material.color.set(i<count?'#ff4a3b':'#48352d');
      lamp.material.emissiveIntensity=i<count?2.5:0;
    }
  }
  return {group,animate,collideCar(){}};
}




