import * as THREE from 'three';
import { seededRandom } from './glacierTrack.js';

export function rallyDust(track, group) {
  const total=96, points=new Float32Array(total*3), alpha=new Float32Array(total), size=new Float32Array(total);
  const geometry=new THREE.BufferGeometry();
  const pos=new THREE.BufferAttribute(points,3).setUsage(THREE.DynamicDrawUsage);
  const opacity=new THREE.BufferAttribute(alpha,1).setUsage(THREE.DynamicDrawUsage);
  const radius=new THREE.BufferAttribute(size,1).setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('position',pos);
  geometry.setAttribute('dustOpacity',opacity);
  geometry.setAttribute('dustSize',radius);
  const material=new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,
    uniforms:{ tint:{value:new THREE.Color('#eac39b')}, fogTint:{value:new THREE.Color('#d7bc9e')} },
    vertexShader:`attribute float dustOpacity, dustSize; varying float vFade,vDepth,vSeed;
      void main(){
        vec4 p=modelViewMatrix*vec4(position,1.);
        vFade=dustOpacity;vDepth=max(1.,-p.z);
        vSeed=fract(sin(dot(position.xz,vec2(.81,.44)))*38.4);
        gl_Position=projectionMatrix*p;
        gl_PointSize=clamp(dustSize*650./vDepth,1.,240.);
      }`,
    fragmentShader:`uniform vec3 tint,fogTint; varying float vFade,vDepth,vSeed;
      void main(){
        vec2 p=gl_PointCoord*2.-1.;
        float soft=max(0.,1.-dot(p,p));
        float billow=.77+.17*sin(p.x*4.8+vSeed*7.)*cos(p.y*5.+p.x*.9)+.06*sin(p.y*9.1+vSeed*4.);
        gl_FragColor=vec4(mix(tint,fogTint,min(.78,vDepth*.002)),vFade*soft*sqrt(soft)*billow);
        #include <colorspace_fragment>
      }`,
  });
  const dust=new THREE.Points(geometry,material);
  dust.renderOrder=2;
  dust.frustumCulled=false;
  dust.visible=false;
  group.add(dust);
  const rng=seededRandom(317), life=new Float32Array(total), span=new Float32Array(total), drift=new Float32Array(total);
  const previous=new THREE.Vector3(), origin=new THREE.Vector3();
  let next=0, budget=0, hasPrevious=false;
  return (dt,car) => {
    if(dt<=0 || !car?.pos || !car.fwd) return;
    const speed=Math.abs(car.speed)||0;
    const info=car.trackInfo||track.nearest(car.pos);
    const gravel=Math.max(info.sample?.dirt ?? 0, Number(track.onAltPath(car.pos,0)));
    if (!hasPrevious || previous.distanceToSquared(car.pos)>22**2) {
      previous.copy(car.pos);
      hasPrevious=true;
      life.fill(0);
      alpha.fill(0);
      budget=0;
    }
    if(gravel>.17&&speed>9&&car.grounded) {
      const rate=(13+speed*.63)*gravel;
      budget+=dt*rate;
      while(budget>=1) {
        budget--;
        origin.copy(car.pos).lerp(previous,Math.min(1,budget/(dt*rate)));
        const i=next++%total,k=i*3, side=(next%2?1:-1)*(.69+rng()*.31);
        const tail=1.56+rng()*.68;
        life[i]=span[i]=.68+rng()*.83;
        drift[i]=.46+rng()*.54;
        points[k]=origin.x-car.fwd.x*tail-car.fwd.z*side;
        points[k+1]=origin.y-car.fwd.y*tail+.46+rng()*.29;
        points[k+2]=origin.z-car.fwd.z*tail+car.fwd.x*side;
      }
    }
    previous.copy(car.pos);
    let visible=false;
    for(let i=0;i<total;i++) {
      if(life[i]<=0) continue;
      life[i]=Math.max(0,life[i]-dt);
      const f=life[i]/span[i];
      points[i*3]+=dt*(1.14+drift[i]);
      points[i*3+1]+=dt*(.62+drift[i]*.94);
      points[i*3+2]+=dt*.70;
      size[i]=1.23+(1-f)*6.20*drift[i];
      alpha[i]=.78*f*Math.min(1,(1-f)*9);
      visible ||= life[i]>0;
    }
    dust.visible=visible;
    if(visible) pos.needsUpdate=opacity.needsUpdate=radius.needsUpdate=true;
  };
}
