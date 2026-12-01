import * as THREE from 'three';
import { seededRandom } from './glacierTrack.js';
import { V, tree } from './castleKit.js';
import { earthMaterial } from './castleMaterials.js';

const vine = ['#3e5b37','#536c3b','#617b43','#526640','#77814b'];
const rock = ['#8f816b','#a59275','#b6a285','#9e947e'];

export const gateVillageLane=[[274,-10],[270,-2],[259,7],[250,15]];

function laneDistance(p){
  let distance=Infinity;
  for(let i=1;i<gateVillageLane.length;i++){
    const [ax,az]=gateVillageLane[i-1], [bx,bz]=gateVillageLane[i];
    const dx=bx-ax,dz=bz-az;
    const t=THREE.MathUtils.clamp(((p.x-ax)*dx+(p.z-az)*dz)/(dx*dx+dz*dz),0,1);
    distance=Math.min(distance,Math.hypot(p.x-ax-dx*t,p.z-az-dz*t));
  }
  return distance;
}

export function groundPatch(parent,track,bands){
  const position=[], color=[], indices=[];
  for(const {rows,tone} of bands){
    const c=new THREE.Color(tone);
    for(let i=0;i<rows.length;i++){
      const pair=rows[i], k=position.length/3;
      for(const p of pair){
        position.push(p.x,track.heightAt(p.x,p.z)+.035,p.z);
        const shade=.93+.08*Math.sin(p.x*.41+p.z*.77);
        color.push(c.r*shade,c.g*shade,c.b*shade);
      }
      if(i+1<rows.length)indices.push(k,k+1,k+2,k+1,k+3,k+2);
    }
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(position,3));
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(color,3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const material=earthMaterial();
  material.side=THREE.DoubleSide;
  const mesh=new THREE.Mesh(geometry,material);
  mesh.receiveShadow=true;
  parent.add(mesh);
}

function rested(track,p){
  return p.setY(track.heightAt(p.x,p.z));
}

function flowerClump(kit,track,p,rng){
  const {shape,link}=kit;
  for(let i=0;i<5;i++){
    const a=rng()*Math.PI*2, r=.18+rng()*.64;
    const root=rested(track,p.clone().add(V(Math.cos(a)*r,0,Math.sin(a)*r)));
    const tip=root.clone().add(V(.11*Math.cos(a),.18+rng()*.37,.11*Math.sin(a)));
    const green=vine[i%vine.length];
    link(root,tip,.026,green,'box');
    shape('twig',root.clone().lerp(tip,.45),V(.19,.085,.086),green,a);
    if(i%2===0)shape('twig',tip,V(.083,.046,.083),['#d6b856','#dbd3b5','#a2788b'][i/2],a);
  }
}

export function gateFields(kit,parent,track){
  const rng=seededRandom(72817), {shape,link}=kit;
  const {site,samples}=track.cutoff;
  const bands=[];
  const approach=samples.filter(s=>s.dist>site.dist-128&&s.dist<site.dist-26&&s.separation>13);
  for(const side of [-1,1])for(let row=0;row<(side===-1?6:4);row++){
    const previous=[];
    const start=3+row*2+(side===1?8:0), stop=approach.length-row*2;
    for(let i=start;i<stop;i+=3){
      const s=approach[i];
      const p=rested(track,track.surf(s,side*(10.3+row*4.2)+.5*Math.sin(i*.15+row)));
      if(track.clearance(p.x,p.z)<3.9||laneDistance(p)<3.6){
        if(previous.length>1)bands.push({rows:previous.splice(0),tone:'#795e44'});
        previous.length=0;
        continue;
      }
      const heading=Math.atan2(s.tan.x,s.tan.z);
      const height=.77+rng()*.13, width=.54+rng()*.13;
      previous.push([p.clone().addScaledVector(s.right,-.78),p.clone().addScaledVector(s.right,.78)]);
      const post=p.clone().addScaledVector(s.right,side*.57);
      post.y=track.heightAt(post.x,post.z);
      link(p,p.clone().add(V(.07,height,.03)),.08,'#694e37');
      if((i-start)%6===0||i===start)link(post,post.clone().add(V(.045,1.25,.02)),.105,'#71543e','box');
      if(previous.length>1){
        const last=previous.at(-2)[side===1?1:0].clone();
        last.y=track.heightAt(last.x,last.z);
        for(const y of [.59,1.02])link(last.clone().add(V(0,y,0)),post.clone().add(V(0,y,0)),.027,'#785b42','box');
      }
      for(let j=-1;j<=1;j++){
        const leaves=rested(track,p.clone().addScaledVector(s.tan,j*1.35));
        shape('spray',leaves.add(V(0,height+.05*Math.cos(j+i),0)),V(width,.59,1.20),vine[(row+i+j+5)%5],heading+.10*j);
      }
      if((i-start)%9===0){
        const grapes=p.clone().addScaledVector(s.right,-side*.41).add(V(0,.70,.16));
        shape('twig',grapes,V(.13,.16,.13),'#493447',heading);
      }
    }
    if(previous.length>1)bands.push({rows:previous,tone:'#795e44'});
  }
  groundPatch(parent,track,bands);

  for(const [metres,side,offset,size,type] of [[78,-1,8.8,6.8,'oak'],[47,-1,8.6,7.8,'cypress'],
    [39,1,9.8,6.9,'cypress'],[22,1,13.5,7.2,'oak'],[110,1,9.6,8.2,'oak']]){
    const s=approach.find(p=>p.dist>=site.dist-metres);
    if(!s)continue;
    const p=rested(track,track.surf(s,side*offset));
    if(track.clearance(p.x,p.z)>3.7)tree(kit,p,size,72817+metres,type);
  }

  for(const side of [-1,1]){
    let previous;
    for(const [i,s] of approach.entries()){
      if(i%3!==0)continue;
      const p=rested(track,track.surf(s,side*(7.65+.15*Math.sin(i*.3))));
      const wall=(side===-1?i>8&&i<36:i>31&&i<48);
      if(track.clearance(p.x,p.z)<2.4||laneDistance(p)<3.2||i>=approach.length-1||i===24){previous=undefined;continue;}
      if(wall){
        const yaw=Math.atan2(s.tan.x,s.tan.z);
        for(let j=0;j<4;j++){
          const q=rested(track,p.clone().addScaledVector(s.tan,(j-1.5)*1.09));
          const top=.51+rng()*.19;
          shape('box',q.clone().add(V(0,top*.27,0)),V(.66,top*.77,1.13),rock[j%4],yaw,null,'stone');
          shape('box',q.clone().add(V(0,top*.72,0)),V(.78,.30,1.11),rock[(j+2)%4],yaw+.07*(rng()-.5),null,'stone');
        }
        previous=undefined;
      }else{
        const top=p.clone().add(V(0,1.15+rng()*.16,0));
        link(p.clone().add(V(0,-.17,0)),top,.20,'#6f5237','box');
        if(previous)for(const y of [.42,.86])link(previous.clone().add(V(0,y,0)),p.clone().add(V(0,y,0)),.13,'#89694a','box');
        previous=p;
      }
      const flowers=p.clone().addScaledVector(s.right,-side*(.82+rng()*.49));
      if(i%6===0)flowerClump(kit,track,flowers,rng);
    }
  }
}
