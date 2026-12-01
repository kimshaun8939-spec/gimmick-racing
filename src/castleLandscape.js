import * as THREE from 'three';
import { seededRandom } from './glacierTrack.js';
import { V, tree } from './castleKit.js';
import { moatZ } from './castleTrack.js';

const tau=Math.PI*2;
const { smoothstep }=THREE.MathUtils;

export function skyAndLight(scene){
  const sun=V(-.48,.57,.69).normalize();
  scene.background=new THREE.Color('#aac8d0');
  scene.fog=new THREE.FogExp2('#b8c4b4',.00066);
  for(const light of scene.children){
    if(light.isHemisphereLight){light.color.set('#e9f0fe');light.groundColor.set('#9d8c67');light.intensity=1.65;}
    else if(light.isDirectionalLight){light.color.set('#ffedce');light.intensity=2.12;light.position.copy(sun).multiplyScalar(245);}
  }
  const mesh=new THREE.Mesh(new THREE.SphereGeometry(1810,36,20),new THREE.ShaderMaterial({
    side:THREE.BackSide,depthWrite:false,
    uniforms:{sun:{value:sun},top:{value:new THREE.Color('#597fae')},horizon:{value:new THREE.Color('#cfd6c2')},
      white:{value:new THREE.Color('#f1ebd8')},blue:{value:new THREE.Color('#93b8cf')}},
    vertexShader:`varying vec3 skyPoint;
      void main(){skyPoint=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec3 skyPoint; uniform vec3 sun, top, horizon, white, blue;
      float hash(vec2 q){return fract(sin(dot(q,vec2(124.1,273.7)))*43758.553);}
      float n(vec2 q){vec2 i=floor(q),f=fract(q);f=f*f*(3.-2.*f);
      return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
      void main(){vec3 d=normalize(skyPoint);float h=max(d.y,0.);float s=max(dot(sun,d),0.);
      vec3 c=mix(mix(horizon,blue,smoothstep(0.,.26,h)),top,smoothstep(.08,.82,h));
      c=mix(c,white,.27*pow(s,9.)+.35*pow(s,40.));
      vec2 p=(d.xz/max(.075,h+.055))*vec2(1.23,2.2)+vec2(6.1,9.3);
      float clouds=.54*n(p)+.24*n(p*2.2+3.1)+.15*n(p*4.9+8.)+.07*n(p*10.2-4.);
      float mask=smoothstep(.53,.76,clouds)*smoothstep(.03,.17,h)*(1.-smoothstep(.64,1.,h));
      c=mix(c,mix(horizon,white,.49+.24*s),mask*.83);
      gl_FragColor=vec4(mix(c,white,smoothstep(.99962,.99983,s)),1.);
      #include <colorspace_fragment>
      }`,
  }));
  mesh.renderOrder=-5;mesh.userData.noBatch=true;scene.add(mesh);
}

export function ridges(parent){
  const basin=new THREE.Mesh(new THREE.CircleGeometry(1800,96),new THREE.MeshStandardMaterial({color:'#8d9c75',roughness:1}));
  basin.rotation.x=-Math.PI/2;basin.position.y=-28;parent.add(basin);
  for(let layer=0;layer<3;layer++){
    const p=[],c=[],indices=[], steps=8,count=152;
    const radius=[690,1010,1310][layer], width=[321,388,453][layer], height=[91,143,204][layer];
    const grass=new THREE.Color(['#778754','#849478','#8f9d90'][layer]);
    const forest=new THREE.Color(['#4c6b50','#697f6f','#859486'][layer]);
    const color=new THREE.Color();
    for(let row=0;row<=steps;row++)for(let i=0;i<=count;i++){
      const t=row/steps,a=i/count*tau,phase=layer*1.98+.9;
      const fold=.64+.17*Math.sin(a*4+phase)+.12*Math.cos(a*9-phase)+.10*Math.sin(a*16+phase)+.07*Math.sin(a*27);
      const r=(radius+width*t)*(1+.05*Math.sin(a*7+phase));
      const crest=Math.max(0,1-Math.abs(t-.59)/.59);
      p.push(r*Math.cos(a),-12+height*fold*crest**1.85,r*Math.sin(a));
      color.copy(grass).lerp(forest,smoothstep(crest,.06,1)*(.53+.47*Math.sin(a*15-phase)**2));
      c.push(color.r,color.g,color.b);
      if(row<steps&&i<count){const k=row*(count+1)+i,n=k+count+1;indices.push(k,k+1,n,k+1,n+1,n);}
    }
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
    g.setAttribute('color',new THREE.Float32BufferAttribute(c,3));g.setIndex(indices);g.computeVertexNormals();
    parent.add(new THREE.Mesh(g,new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,roughness:1})));
  }
}

const vineyards=[[-434,-238,288,421],[-216,-8,283,411],[17,201,286,434],[219,421,285,409],
  [-368,-212,145,242],[-193,-3,164,246],[31,207,153,247],[234,419,185,246],[-72,70,45,126]];
function inVineyard(x,z){return vineyards.some(([a,b,c,d])=>x>a-5&&x<b+5&&z>c-4&&z<d+4);}
const shrubs=['#655b3f','#606d40','#6d794b','#8c8753','#536646','#7c7751'];
const stones=['#9a8e6f','#b0a182','#b3a486','#8c8469','#b8a893'];

export function countryside(kit,parent,track){
  const {shape,link}=kit, h=track.heightAt, rng=seededRandom(517017);
  const vine=['#596c3c','#666b36','#6e7540','#7c7844','#546740','#7c7241'];
  const sections=[];
  for(const [id,[left,right,minZ,maxZ]] of vineyards.entries()){
    const rows=Math.round((maxZ-minZ)/7.6);
    const skew=(id%3-1)*.086;
    for(let j=0;j<rows;j++){
      const z0=minZ+j*7.65;
      const starts=left+8*rng(),ends=right-8*rng(), n=Math.ceil((ends-starts)/6.3);
      const a=[],b=[];
      for(let i=0;i<=n;i++){
        const x=starts+i/n*(ends-starts), z=z0+(x-starts)*skew+1.75*Math.sin(x/27+j*.16);
        if(track.clearance(x,z)<6)continue;
        const y=h(x,z);
        const tone=vine[(i+j+id)%vine.length];
        a.push(V(x,y+.041,z-.93));b.push(V(x,y+.041,z+.93));
        const tall=.61+rng()*.75;
        shape('twig',V(x,y+1.14,z),V(3.50+rng()*1.2,tall,.91+rng()*.51),tone,rng()*.72);
        if((i+j)%3===0)shape('twig',V(x+1.6,h(x+1.6,z)+1.51,z+.28),V(1.61,.51,.79),vine[(j+1)%6],.4);
        if(i%2===0||i===n) {
          const p=V(x,y,z+.37);
          link(p,p.clone().add(V(.09,2.02,0)),.12,'#72523c','box');
        }
      }
      if(a.length>1)sections.push([a,b,id]);
    }
  }
  const soil=new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,roughness:1});
  const pos=[],idx=[],colors=[],color=new THREE.Color();
  for(const [a,b,id] of sections)for(let i=0;i<a.length;i++){
    const k=pos.length/3;
    pos.push(...a[i].toArray(),...b[i].toArray());
    color.set(['#876c4e','#927758','#917454','#80694b'][id%4]).multiplyScalar(.83+rng()*.28);
    colors.push(color.r,color.g,color.b,color.r,color.g,color.b);
    if(i<a.length-1)idx.push(k,k+1,k+2,k+1,k+3,k+2);
  }
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));g.setIndex(idx);g.computeVertexNormals();
  parent.add(new THREE.Mesh(g,soil));

  function fieldWall(x0,x1,z){
    for(let x=x0;x<x1;x+=5.1){
      const q=z+1.26*Math.sin(x/23);
      if(track.clearance(x,q)<5)continue;
      const y=h(x,q), ht=.45+rng()*.35;
      shape('box',V(x,y+.22,q),V(5.13,ht,1.09),stones[Math.floor(rng()*stones.length)],-.05,null,'stone');
      shape('box',V(x,y+.26+ht*.5,q),V(5.17,.19,1.27),'#b4a282',-.05,null,'stone');
    }
  }
  fieldWall(-396,402,282);fieldWall(-359,391,245);fieldWall(5,402,431);fieldWall(-365,375,165);
  for(const [i,x] of [-398,-349,-232,-205,-91,-20,46,177,216,340,379].entries()){
    for(const z of [236,291]){
      const p=V(x,h(x,z)-.17,z);
      tree(kit,p,7.2+rng()*4,1300+i*12+z,z===291||i%3!==1?'cypress':'oak');
    }
  }
  for(const [i,[x,z,sz]] of [[102,284,8.4],[118,282,10.1],[133,283,7.6],[114,236,8.9],[128,236,7.3]].entries()){
    tree(kit,V(x,h(x,z)-.12,z),sz,4812+i,'cypress');
  }
  for(const [x,z,s] of [[423,213,9],[432,183,8],[427,121,9],[434,104,10],[483,190,11],[499,180,12],
    [488,112,10],[518,135,11],[391,83,9],[323,15,8],[263,-55,10],[195,-56,10],[121,-62,8],[-117,7,11],
    [-163,-110,13],[-201,-78,12],[-193,-149,11],[-337,-201,15],[-385,-127,11],[-461,-109,15],
    [-483,-28,13],[-436,-45,12],[-498,120,14],[-435,134,13],[-427,210,11],[-509,203,11]]){
    if(track.clearance(x,z)>7)tree(kit,V(x,h(x,z)-.11,z),s,700+Math.abs(x-z)*31);
  }
  const groves=[[-490,33,86,140,64],[-540,-179,110,132,62],[-331,-295,123,103,52],[-134,-280,99,90,48],
    [45,-225,165,125,80],[289,-184,159,115,72],[511,-25,111,143,48],[592,221,95,113,58],
    [8,485,385,90,65],[-102,70,115,63,45],[40,92,95,61,38],[-219,128,108,61,46]];
  for(const [id,[cx,cz,rx,rz,count]] of groves.entries())for(let i=0;i<count;i++){
    const a=rng()*tau,r=Math.sqrt(rng()), x=cx+rx*Math.cos(a)*r,z=cz+rz*Math.sin(a)*r;
    if(inVineyard(x,z)||track.clearance(x,z)<8|| (x>-322&&x<-193&&z>-216&&z<-104) ||
      (x>40&&x<317&&z>-158&&z<37) || (x>300&&x<624&&Math.abs(z-moatZ(x))<24))continue;
    const p=V(x,h(x,z)-.20,z);
    if(i%3===0||track.nearestXZ(x,z,69)<66)tree(kit,p,5.7+rng()*8.7,2609+id*105+i,i%6===0?'cypress':'oak');
    else{
      const s=2.7+rng()*3.6;
      shape('crown',p.clone().add(V(0,s,0)),V(s,s*(.76+rng()*.49),s),shrubs[i%6],rng()*tau);
    }
  }
  // Patchy verges are layered near the racing sightline and in the grove openings.
  for(let i=0;i<1850;i++){
    const s=track.S(Math.floor(rng()*track.sampleCount)), side=rng()<.5?-1:1;
    const d=2.2+Math.pow(rng(),1.47)*55;
    const p=track.surf(s,side*(s.hw+d));
    if(inVineyard(p.x,p.z)||(p.x>324&&p.x<620&&Math.abs(p.z-moatZ(p.x))<23))continue;
    if(track.clearance(p.x,p.z)<1.0)continue;
    p.y=h(p.x,p.z)-.04;
    const cluster=.52+.47*Math.sin(p.x*.074+p.z*.051)*Math.cos(p.z*.084);
    if(rng()>.38+cluster*.54)continue;
    const size=.17+rng()*(d>18?2.3:1.31);
    const color=shrubs[Math.floor(rng()*shrubs.length)];
    shape('twig',p.clone().add(V(0,size*.31,0)),V(size*1.38,size*.58,size*.78),color,rng()*tau);
    if(i%8===0){
      const s=.36+rng()*1.35;
      shape('twig',p.clone().add(V(size*.36,s*.28,0)),V(s*1.26,s*.53,s),stones[i%5],rng()*tau);
    }
  }
  for(let i=0;i<172;i++){
    const x=295+rng()*341,side=rng()<.5?-1:1,z=moatZ(x)+side*(19+rng()*13);
    const y=h(x,z),s=.32+rng()*1.12;
    if(track.clearance(x,z)<2)continue;
    shape('twig',V(x,y+.20,z),V(s,s*.53,s*.69),stones[i%5],rng()*tau);
    for(let j=0;j<3;j++){
      const p=V(x+j*.19,y,z+j*.17);
      link(p,p.clone().add(V(.10*(j-1),s*.63+.35,.13)),.058,shrubs[i%6]);
    }
  }
}

