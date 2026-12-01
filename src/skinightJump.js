import * as THREE from 'three';
import { canvasTexture } from './glacierTrack.js';
import { batchHarborScenery } from './harborBatch.js';
import { box, palette as M, sign, site, strut } from './skinightStructures.js';

const V=(x,y,z)=>new THREE.Vector3(x,y,z);

export function buildProps(track,scene) {
  const j=track.jump, root=new THREE.Group();root.name='Terrain park jump lane';scene.add(root);
  const speed=j.speed;
  function mainBoard(metres,side,title,sub,w,accent) {
    const s=track.sampleAt(j.forkT-metres/track.length), p=track.surf(s,side*(s.hw+2.35));
    const g=site(root,p.x,p.y,p.z,Math.atan2(-s.tan.x,-s.tan.z));
    for(const k of [-1,1]) box(g,M.steel,k*(w*.39),1.44,0,.15,3.1,.15);
    sign(g,title,sub,0,3.3,0,w,2.12,accent);
  }
  mainBoard(121,-1,'↖ 스키 점프',`왼쪽 · ${speed} km/h 권장`,7.2,'#ffb764');
  const fork=track.sampleAt(j.forkT-58/track.length), forkPos=track.surf(fork,0);
  const wayfinding=site(root,forkPos.x,forkPos.y,forkPos.z,Math.atan2(-fork.tan.x,-fork.tan.z));
  for(const side of [-1,1]) {
    const x=side*(fork.hw+1.6);
    box(wayfinding,M.steel,x,3.06,0,.32,6.12,.31);
    box(wayfinding,M.stone,x,.42,0,.76,.91,.78);
  }
  box(wayfinding,M.steel,0,6.0,0,2*(fork.hw+1.8),.24,.34);
  sign(wayfinding,'↖ 점프',`${speed} km/h 권장`,-4.1,6.67,.19,6.5,1.94,'#ffb764');
  sign(wayfinding,'본선 ↗','상단 굽이',4.1,6.67,.19,6.5,1.94,'#d8edff');
  function rampSite(q,lat=0) {
    const s=j.ramp(q), p=track.surf(s,lat);
    return site(root,p.x,p.y,p.z,Math.PI/2);
  }
  const gantryQ=j.lip-71, display=rampSite(gantryQ);
  for(const side of [-1,1]) {
    const x=side*(j.half+1.18);
    box(display,M.steel,x,3.68,0,.26,7.36,.31);
    box(display,M.stone,x,.50,0,.71,1.1,.82);
    strut(display,M.steel,V(x,5.77,0),V(x-side*1.36,7.05,0),.16);
    box(display,M.gold,x,4.20,.11,.32,.83,.13);
  }
  box(display,M.steel,0,7.13,0,(j.half+1.3)*2,.30,.31);
  const canvas=document.createElement('canvas');canvas.width=768;canvas.height=290;
  const g=canvas.getContext('2d'), texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;
  const plane=new THREE.Mesh(new THREE.PlaneGeometry(7.9,2.98),new THREE.MeshBasicMaterial({map:texture,toneMapped:false}));
  plane.position.set(0,6.02,.161);plane.userData.noBatch=true;display.add(plane);
  box(display,M.black,0,6.02,.03,8.12,3.16,.24);
  const entry=rampSite(64,-(j.half+1.45));
  box(entry,M.steel,0,1.47,0,.15,2.94,.21);
  sign(entry,'점프대','차를 곧게',0,3.05,0,3.36,1.21);
  const stripes=canvasTexture(256,32,(ctx,w,h)=>{
    ctx.fillStyle='#654b2c';ctx.fillRect(0,0,w,h);
    ctx.fillStyle='#ffcc84';
    for (let i=-1;i<10;i++) {const x=i*26; ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x+14,0);
      ctx.lineTo(x+31,h);ctx.lineTo(x+17,h);ctx.fill();}
  });
  const stripeMat=new THREE.MeshBasicMaterial({map:stripes,toneMapped:false,polygonOffset:true,polygonOffsetFactor:-1});
  const landingStripe=new THREE.MeshBasicMaterial({color:'#a3e8ff',toneMapped:false,polygonOffset:true,polygonOffsetFactor:-1});
  for(const q of [j.lip-2.5,j.pad+1.5]) {
    const s=j.ramp(q), panel = new THREE.Mesh(new THREE.PlaneGeometry(j.laneHalf(q)*1.93,1.05),q>j.lip?landingStripe:stripeMat);
    panel.position.copy(track.surf(s,0,.028));
    panel.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(s.right,s.tan3,s.up));root.add(panel);
  }
  for (const [marks,material] of [[[82,93,104],M.gold],[[j.pad+8,j.pad+15,j.pad+22],M.ice]]) {
    const positions=[],indices=[];
    for(const q of marks) {
      const start=positions.length/3;
      for(const [lat,offset] of [[-1.72,-1.5],[0,1.1],[1.72,-1.5],[-1.72,-2.1],[0,.32],[1.72,-2.1]]) {
        const s=j.ramp(q+offset), p=track.surf(s,lat,.037);
        positions.push(p.x,p.y,p.z);
      }
      indices.push(start,start+3,start+1,start+1,start+3,start+4,start+1,start+4,start+2,start+2,start+4,start+5);
    }
    const geometry=new THREE.BufferGeometry();
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
    geometry.setIndex(indices);geometry.computeVertexNormals();
    root.add(new THREE.Mesh(geometry,material));
  }
  const threshold=rampSite(j.pad+4);
  for(const side of [-1,1]) {
    const x=side*(j.laneHalf(j.pad+4)+.90), top=23;
    for(const leg of [-1,1]) {
      strut(threshold,M.steel,V(x+leg*.62,0,-.36),V(x+leg*.21,top,0),.17);
      box(threshold,M.stone,x+leg*.60,.33,-.35,.41,.75,.66);
    }
    for(let y=1;y<top-1;y+=2.4) {
      strut(threshold,M.steel,V(x-.51,y,-.27),V(x+.48,y+2.1,-.27),.11);
      box(threshold,M.steel,x,y,0,1.04,.13,.18);
    }
    box(threshold,M.black,x,top-.52,0,1.56,1.40,.66);
    box(threshold,M.ice,x,top-.38,.36,1.34,.86,.095);
    box(threshold,M.ice,x,top-2.53,.16,.28,2.10,.10);
  }
  const landing=rampSite(j.pad+52);
  for(const side of [-1,1]) {
    const x=side*(j.laneHalf(j.pad+52)+.64);
    box(landing,M.steel,x,2.98,0,.3,6,.34);
    box(landing,M.ice,x,5.88,0,.63,.24,.53);
  }
  box(landing,M.steel,0,5.79,0,j.laneHalf(j.pad+52)*2.19,.21,.22);
  sign(landing,'착지대','LANDING',0,6.19,.13,4.8,1.24,'#9be9ff');
  for(const q of [66,92,132,j.lip-6,j.pad+2,j.pad+16,j.pad+36,j.pad+54]) {
    const half=j.laneHalf(q);
    for(const side of [-1,1]) {
      const s=rampSite(q,side*(half+.66));
      box(s,M.steel,0,.42,0,.13,.99,.15);
      box(s,q>j.lip?M.ice:M.gold,0,.88,0,.29,.22,.28);
    }
  }
  for(const q of [j.lip-27,j.lip-15,j.lip-3,j.pad+11,j.pad+26,j.pad+42,j.pad+61]) {
    const half=j.laneHalf(q);
    for(const side of [-1,1]) {
      const s=j.ramp(q), top=track.surf(s,side*(half-.84),-.31), bot=track.heightAt(top.x,top.z)-.4;
      const column=site(root,top.x,top.y,top.z);
      box(column,M.steel,0,(bot-top.y)*.5,0,.44,Math.max(.8,top.y-bot),.47);
      if(top.y-bot>2) strut(column,M.steel,V(-2,bot-top.y,0),V(.19,-.12,0),.24);
    }
  }

  let runs=new WeakMap(), lastDisplay=-1;
  const stats={tries:0,landed:0,falls:0};
  function drawSpeed(kmh) {
    if(kmh===lastDisplay) return;
    lastDisplay=kmh; const w=canvas.width,h=canvas.height;
    g.fillStyle='#142533';g.fillRect(0,0,w,h);
    g.fillStyle='#ffbd72';g.fillRect(0,0,13,h);g.fillRect(w-13,0,13,h);
    g.fillRect(47,87,w-94,3);
    g.textAlign='center';g.font='800 48px system-ui, "Malgun Gothic", sans-serif';
    g.fillText(`점프  ·  권장 ${speed} km/h`,w/2,65);
    g.fillStyle=kmh>=speed?'#c4f5dd':'#ffcd8c';
    g.font='700 49px system-ui, "Malgun Gothic", sans-serif';g.fillText('현재',155,223);
    g.font='800 149px system-ui';g.fillText(kmh<0?'—':String(kmh),w/2,244);
    g.font='700 45px system-ui';g.fillText('km/h',w-137,229);texture.needsUpdate=true;
  }
  drawSpeed(-2);
  batchHarborScenery(root);
  function step(car) {
    const q=j.x0-car.pos.x, lat=Math.abs(car.pos.z-j.z), current=runs.get(car);
    const near=q>j.lip-11&&q<j.lip+20&&lat<j.half+.95;
    if(!current && !car.grounded && near) {
      runs.set(car,{ t:0, safe: j.forkT - 10/track.length });
      stats.tries++;
      return;
    }
    if(!current) return;
    current.t+=1/120;
    if(car.grounded && q>=j.pad-.5 && q<j.landingEnd+25 && lat<=j.laneHalf(q)+.3 && car.pos.y>=j.jumpY(q)-.55) {
      runs.delete(car); stats.landed++; return;
    }
    if(q<j.lip-15 || car.pos.y>j.jumpY(q)+38) { runs.delete(car); return; }
    const chord = j.jumpY(THREE.MathUtils.clamp(q,j.lip,j.pad));
    const unsafe = q>j.lip+3 && (car.pos.y<chord-3.0 || lat>j.laneHalf(q)+8.5);
    if(unsafe || current.t>4.2) {
      runs.delete(car);car.lastSafeT=current.safe;
      car.respawn();stats.falls++;
    }
  }
  track.jumpLogic={step,stats};
  return {
    stats,
    reset(){ runs=new WeakMap(); stats.tries=stats.landed=stats.falls=0; },
    animate(){
      const car=globalThis.game?.car;
      if(!car) return;
      const q=j.x0-car.pos.x;
      if(q>12&&q<gantryQ+6&&Math.abs(car.pos.z-j.z)<37) drawSpeed(Math.round(Math.abs(car.speed)*3.6));
      else drawSpeed(-1);
    },
    update(){},
  };
}
