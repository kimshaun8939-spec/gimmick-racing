import * as THREE from 'three';

const walkers=[
  [-352,.65,1,'#a75d65'],[-96,.78,-1,'#6b7c9c'],[-92,.63,-1,'#d1ae81'],
  [215,.75,-1,'#b389a3'],[226,.70,-1,'#657d72'],[396,.72,1,'#b89970'],
  [262,.77,1,'#585a76',1],[247,.71,1,'#8a695e',1],[406,.74,1,'#a16e71',3],
];
const riders=[
  [-282,3.4,1,'#557986'],[184,3.25,1,'#ab6570'],[366,3.05,-1,'#9e845b'],
  [396,2.8,1,'#61898f',3],
];
const skin=new THREE.Color('#bd9278'), hair=new THREE.Color('#383535');
const pants=new THREE.Color('#414a51'), bike=new THREE.Color('#646f72'), tire=new THREE.Color('#353639');

export function visitors(root,terrain,bankAt,parkRoutes) {
  const material=new THREE.MeshStandardMaterial({roughness:.89});
  const bodies=new THREE.InstancedMesh(new THREE.BoxGeometry(),material,(walkers.length+riders.length)*10+riders.length*8);
  const heads=new THREE.InstancedMesh(new THREE.SphereGeometry(1,7,5),material,walkers.length+riders.length);
  const wheels=new THREE.InstancedMesh(new THREE.TorusGeometry(.287,.028,5,13),material,riders.length*2);
  bodies.name='Blossom park visitors';
  for(const mesh of [bodies,heads,wheels]){
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled=false;
    mesh.userData.noBatch=true;
    root.add(mesh);
  }
  const object=new THREE.Object3D(), a=new THREE.Vector3(), delta=new THREE.Vector3();
  const up=new THREE.Vector3(0,1,0);
  const routePoint=new THREE.Vector3(), tangent=new THREE.Vector3(), turn=new THREE.Quaternion();
  const shirts=new Map([...walkers,...riders].map(([, , ,c])=>[c,new THREE.Color(c)]));
  const parkLengths=parkRoutes.map(route=>route.getLength());
  let originX=0, originZ=0, cos=1, sin=0;
  let bodyIndex=0, headIndex=0, wheelIndex=0;
  function put(mesh,index,x,y,z,w,h,d,color) {
    const dx=x-originX, dz=z-originZ;
    object.position.set(originX+cos*dx+sin*dz,y,originZ-sin*dx+cos*dz);
    object.quaternion.premultiply(turn);
    object.scale.set(w,h,d);
    object.updateMatrix();
    mesh.setMatrixAt(index,object.matrix);
    mesh.setColorAt(index,color);
  }
  function segment(x,y,z,xx,yy,zz,width,depth,color) {
    a.set(x,y,z);
    delta.set(xx,yy,zz).sub(a);
    const length=delta.length();
    object.quaternion.setFromUnitVectors(up,delta.divideScalar(length));
    put(bodies,bodyIndex++,(x+xx)/2,(y+yy)/2,(z+zz)/2,width,length,depth,color);
  }
  const routeX=x=>((x+401)%803+803)%803-401;
  return t=>{
    bodyIndex=headIndex=wheelIndex=0;
    for(const specs of [walkers,riders])for(const [x0,speed,direction,shirt,parkRoute] of specs){
      const riding=specs===riders;
      let dir=direction, x, z, y, yaw;
      const path=parkRoutes[parkRoute];
      if (path) {
        const length=parkLengths[parkRoute];
        const distance=THREE.MathUtils.euclideanModulo(x0+t*speed,length*2);
        dir=distance>length?-1:1;
        const at=(dir===1?distance:length*2-distance)/length;
        path.getPointAt(at,routePoint);
        path.getTangentAt(at,tangent);
        const lane=riding?.78:-.56;
        x=routePoint.x+tangent.z*lane;
        z=routePoint.z-tangent.x*lane;
        y=terrain(x,z)+.116;
        yaw=Math.atan2(-tangent.z,tangent.x);
      } else {
        x=routeX(x0+dir*t*speed);
        z=bankAt(x,false)-(riding?8.5-dir*.46:4.8+dir*.38);
        y=Math.max(riding?.16:.08,terrain(x,z)+.105)+(riding?.087:.085);
        yaw=-Math.atan2(bankAt(x+1,false)-bankAt(x-1,false),2);
      }
      originX=x; originZ=z; cos=Math.cos(yaw); sin=Math.sin(yaw);
      turn.setFromAxisAngle(up,yaw);
      const wave=Math.sin(t*(riding?8:5)+x0), color=shirts.get(shirt);
      const hip=riding?.89:.82, shoulder=riding?1.22:1.34;
      const lean=riding?dir*.21:dir*.05, head=riding?1.43:1.50;
      segment(x,y+hip,z,x+lean,y+shoulder,z,riding?.22:.26,.31,color);
      object.quaternion.identity();
      put(heads,headIndex++,x+lean+dir*.033,y+head,z,.105,.12,.106,skin);
      put(bodies,bodyIndex++,x+lean,y+head+.086,z,.19,.073,.20,riding?color:hair);
      for(const sign of [-1,1]){
        const limbZ=z+sign*.096, armZ=z+sign*.185;
        const foot=riding?x+sign*wave*.133:x+sign*wave*.26;
        const footY=riding?.37+sign*wave*.11:.052+Math.max(0,sign*wave)*.095;
        const knee=riding?x+dir*.18+sign*wave*.068:(x+foot)/2;
        segment(x,y+hip+.035,limbZ,knee,y+(hip+footY)/2+.06,limbZ,.105,.109,pants);
        segment(knee,y+(hip+footY)/2+.06,limbZ,foot,y+footY,limbZ,.084,.087,pants);
        const handX=riding?x+dir*.48:x-sign*wave*.20;
        segment(x+lean,y+shoulder,armZ,handX,y+(riding?.94:.95),armZ,.075,.078,color);
        object.quaternion.identity();
        put(bodies,bodyIndex++,foot+dir*.025,y+footY,limbZ,.167,.074,.101,pants);
      }
      if(!riding)continue;
      for(const offset of [-.55,.55]){
        object.quaternion.identity();
        put(wheels,wheelIndex++,x+offset,y+.31,z,1,1,1,tire);
      }
      const rear=x-dir*.55, front=x+dir*.55, crank=x+dir*.07, fork=x+dir*.44;
      segment(rear,y+.31,z,x,y+.81,z,.037,.034,bike);
      segment(rear,y+.31,z,crank,y+.38,z,.038,.033,bike);
      segment(x,y+.81,z,crank,y+.38,z,.047,.036,bike);
      segment(crank,y+.38,z,fork,y+.73,z,.046,.041,bike);
      segment(x,y+.74,z,fork,y+.73,z,.043,.038,bike);
      segment(front,y+.31,z,fork,y+.94,z,.037,.036,bike);
      segment(fork,y+.94,z-.18,fork,y+.94,z+.18,.042,.042,tire);
      segment(x-dir*.09,y+.84,z,x+dir*.09,y+.84,z,.052,.071,tire);
    }
    for(const mesh of [bodies,heads,wheels]){
      mesh.instanceMatrix.needsUpdate=true;
      mesh.instanceColor.needsUpdate=true;
    }
  };
}
