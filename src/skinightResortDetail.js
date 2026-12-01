import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const { clamp, lerp, smoothstep } = THREE.MathUtils;

export function slopeLight(towers,x,z) {
  let light=0;
  for (const {aimX,aimZ,x:sourceX,z:sourceZ,spread,strength} of towers) {
    const dx=aimX-sourceX,dz=aimZ-sourceZ,reach=Math.hypot(dx,dz);
    const vx=x-sourceX,vz=z-sourceZ;
    const down=(vx*dx+vz*dz)/reach,side=(vx*dz-vz*dx)/reach;
    const along=(down-reach*1.45)/(spread*.63);
    const across=side/(spread*(.28+clamp(down/reach,0,2.3)*.23));
    const feather=smoothstep(down,0,reach*.75);
    light+=strength*feather*Math.exp(-1.9*(along*along+across*across));
  }
  return 1-Math.exp(-light*1.65);
}

export function buildFloodlightHaze(track,root,towers) {
  const positions=[],uvs=[],colors=[],indices=[];
  const tint=new THREE.Color();
  for(const {x,y,z,high,aimX,aimZ,spread,warm} of towers) {
    const dx=aimX-x,dz=aimZ-z,reach=Math.hypot(dx,dz);
    const source=new THREE.Vector3(x+dx/reach*.65,y+high-.22,z+dz/reach*.65);
    const target=new THREE.Vector3(aimX+dx*.42,0,aimZ+dz*.42);
    target.y=track.heightAt(target.x,target.z)+1.5;
    const direction=target.clone().sub(source).normalize();
    const horizontal=new THREE.Vector3(-dz/reach,0,dx/reach);
    const vertical=new THREE.Vector3().crossVectors(horizontal,direction).normalize();
    tint.set(warm?'#ffce8c':'#a9d4ff');
    for(const axis of [horizontal,vertical]) {
      const first=positions.length/3;
      for(const [center,width,v] of [[source,.95,0],[target,spread*.22,1]]) {
        for(const side of [-1,1]) {
          const point=center.clone().addScaledVector(axis,width*side);
          positions.push(point.x,point.y,point.z);
          uvs.push(side,v);
          colors.push(tint.r,tint.g,tint.b);
        }
      }
      indices.push(first,first+1,first+2,first+1,first+3,first+2);
    }
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geo.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));
  geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  geo.setIndex(indices);
  const mat=new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,side:THREE.DoubleSide,forceSinglePass:true,
    blending:THREE.AdditiveBlending,vertexColors:true,
    vertexShader:`varying vec2 beam;
      varying vec3 tint;
      void main(){beam=uv;tint=color;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 beam;
      varying vec3 tint;
      void main(){
        float edge=pow(1.-abs(beam.x),2.);
        float lengthFade=smoothstep(0.,.10,beam.y)*(1.-smoothstep(.30,1.,beam.y));
        gl_FragColor=vec4(tint,.12*edge*lengthFade);
        #include <colorspace_fragment>
      }`,
  });
  const haze=new THREE.Mesh(geo,mat);
  haze.name='Floodlight haze over the ski slope';haze.userData.noBatch=true;root.add(haze);
}

export function buildWindowSpill(track,root,lodges) {
  const colors=[],positions=[],indices=[];
  const amber=new THREE.Color('#f6ad66'), gold=new THREE.Color('#ffcd88'), steps=20, rings=6;
  for (const [x,z,yaw,{w,d,h,deck=true}] of lodges) {
    const sin=Math.sin(yaw),cos=Math.cos(yaw), front=d*.5;
    for (const side of [-1,1]) {
      const start=positions.length/3;
      const offset=side*w*.30, tint=side===1?gold:amber;
      for(let row=0;row<=rings;row++) for(let i=0;i<steps;i++) {
        const radius=row/rings,theta=i/steps*Math.PI*2;
        const u=offset+Math.cos(theta)*radius*(w*.18+1.1);
        const v=front+(deck?3.5:2.1)+Math.sin(theta)*radius*(2.0+h*.42);
        const px=x+u*cos+v*sin,pz=z-u*sin+v*cos;
        positions.push(px,track.heightAt(px,pz)+.06,pz);
        colors.push(tint.r,tint.g,tint.b,.34*(1-radius*radius)**2);
        if(row<rings){
          const a=start+row*steps+i,b=start+row*steps+(i+1)%steps;
          indices.push(a,a+steps,b,b,a+steps,b+steps);
        }
      }
    }
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,4));
  geometry.setIndex(indices);
  const material=new THREE.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false,side:THREE.DoubleSide,forceSinglePass:true});
  const spill=new THREE.Mesh(geometry,material);
  spill.name='Amber window light on the snow';spill.userData.noBatch=true;root.add(spill);
}

export function buildSkiers(track,root,center,half) {
  const pieces=[];
  const part=(geometry,color)=>{
    const rgb=new THREE.Color(color).toArray();
    geometry.setAttribute('color',new THREE.Float32BufferAttribute(Array.from({length:geometry.attributes.position.count},()=>rgb).flat(),3));
    pieces.push(geometry);
  };
  const box=(color,x,y,z,w,h,d,lean=0)=>part(new THREE.BoxGeometry(w,h,d).rotateX(lean).translate(x,y,z),color);
  box('#e4eaf1',0,1.1,.035,.49,.54,.33,.25);
  part(new THREE.SphereGeometry(.172,8,6).translate(0,1.51,.112),'#e0edf5');
  box('#1b344f',0,1.46,.254,.235,.105,.068,.13);
  for(const side of [-1,1]) {
    box('#1a2a44',side*.143,.54,-.055,.18,.65,.19,-.25);
    box('#273a4b',side*.152,.185,.024,.18,.18,.32);
    box('#a6dbf5',side*.15,.058,.09,.112,.048,1.83);
    box('#e4eaf1',side*.30,.99,.13,.163,.38,.16,-.52);
    box('#253650',side*.37,.81,.269,.13,.13,.17);
    box('#637484',side*.39,.55,.095,.026,1.08,.026,.48);
  }
  const geometry=mergeGeometries(pieces);
  for(const piece of pieces)piece.dispose();
  const material=new THREE.MeshLambertMaterial({vertexColors:true});
  const jackets=['#ff5c37','#fab342','#49cfef','#e07680','#82ddae','#f58a3a','#76a9f2'];
  const people=new THREE.InstancedMesh(geometry,material,jackets.length);
  people.name='Downhill skiers';people.frustumCulled=false;people.userData.noBatch=true;
  root.add(people);
  jackets.forEach((tint,i)=>people.setColorAt(i,new THREE.Color(tint)));
  const pose=new THREE.Object3D();
  return function animateSkiers(seconds) {
    for(let i=0;i<jackets.length;i++) {
      const phase=(i*.139+seconds*(.028+i%3*.006))%1;
      const z=lerp(-302,-48,phase);
      const across=(i%3-1)*.42, weave=phase*19+i*1.7;
      const x=center(z)+half(z)*(across+Math.sin(weave)*.19);
      const nextX=center(z+1)+half(z+1)*(across+Math.sin(weave+19/254)*.19);
      const y=track.heightAt(x,z),nextY=track.heightAt(nextX,z+1);
      pose.position.set(x,y+.105,z);
      pose.rotation.set(-Math.atan2(nextY-y,Math.hypot(nextX-x,1)),Math.atan2(nextX-x,1),.21*Math.sin(weave),'YXZ');
      pose.scale.setScalar(smoothstep(phase,0,.025)*(1-smoothstep(phase,.970,1)));
      pose.updateMatrix();people.setMatrixAt(i,pose.matrix);
    }
    people.instanceMatrix.needsUpdate=true;
  };
}
