import * as THREE from 'three';
import { reducedGraphics } from './gfxConfig.js';
import { placeInstancedLods } from './lodScenery.js';
import { canvasTexture, seededRandom } from './glacierTrack.js';
import { batch, row, standard } from './blossomWorld.js';

const TAU = Math.PI * 2;
const { lerp } = THREE.MathUtils;
const up = new THREE.Vector3(0,1,0);
const v = (x,y,z) => new THREE.Vector3(x,y,z);
const colors = list => list.map(c => new THREE.Color(c));
const leaves = colors(['#607c4b','#677e53','#778e56','#839c62','#a3ad72']);
const bark = colors(['#57453f','#6a564d','#786154','#8d7664']);
const flowerGeometry = new THREE.IcosahedronGeometry(1,1);
const distantGeometry = new THREE.IcosahedronGeometry(1,0);
const trunkGeometry = new THREE.CylinderGeometry(.38,1,1,5,1,true).toNonIndexed();

function blossomTexture() {
  const tones=['#f8e4e6','#f7d4df','#efbdcf','#e5a2b9','#f6ced6','#f1bcd0'];
  const texture=canvasTexture(512,512,ctx=>{
    const rand=seededRandom(23603);
    for(let tile=0;tile<4;tile++){
      const cx=128+(tile%2)*256, cy=128+Math.floor(tile/2)*256;
      for(let branch=0;branch<6;branch++){
        const a=branch*2.399+rand(), d=40+rand()*55;
        const x=cx+Math.cos(a)*d, y=cy+Math.sin(a)*d*.71;
        for(let i=0;i<12;i++){
          const b=rand()*TAU, r=Math.sqrt(rand())*(24+branch*2);
          const px=x+Math.cos(b)*r, py=y+Math.sin(b)*r*.88;
          const size=3.6+rand()*6.5;
          ctx.save(); ctx.translate(px,py); ctx.rotate(rand()*TAU);
          ctx.fillStyle=tones[Math.floor(rand()*tones.length)];
          ctx.beginPath();
          for(let j=0;j<5;j++){
            ctx.moveTo(size*.40,-size*.53);
            ctx.ellipse(0,-size*.53,size*.40,size*.59,0,0,TAU);
            ctx.closePath();ctx.rotate(TAU/5);
          }
          ctx.fill();
          ctx.fillStyle=rand()<.65?'#c5799a':'#f5bbad';
          ctx.beginPath();ctx.arc(0,0,size*.24,0,TAU);ctx.fill();
          ctx.restore();
        }
      }
    }
    // A solid texel lets the bark use the same mesh and material.
    ctx.fillStyle='#fff'; ctx.fillRect(246,246,20,20);
  });
  texture.anisotropy=4;
  return texture;
}

function canopy(variant, flowering, far, distant = false) {
  const rand=seededRandom(8241+variant*239+Number(flowering)*194);
  const xyz=[], rgb=[], nn=[], uv=[];
  const o=new THREE.Object3D(), pos=new THREE.Vector3(), normal=new THREE.Vector3();
  const normalMatrix=new THREE.Matrix3();
  function stamp(g,center,scale,rotation,palette,rotate = null) {
    o.position.copy(center); o.scale.copy(scale);
    if(rotate)o.quaternion.copy(rotate); else o.rotation.set(0,rotation,0);
    o.updateMatrix(); normalMatrix.getNormalMatrix(o.matrix);
    const a=g.attributes.position,n=g.attributes.normal;
    const base=palette[Math.floor(rand()*palette.length)];
    for(let i=0;i<a.count;i++){
      pos.fromBufferAttribute(a,i).applyMatrix4(o.matrix); xyz.push(...pos);
      normal.fromBufferAttribute(n,i).applyMatrix3(normalMatrix).normalize(); nn.push(...normal);
      const k=.93+.09*normal.y+.13*rand();
      rgb.push(base.r*k,base.g*k,base.b*k);
      if(flowering)uv.push(.5,.5);
    }
  }
  function limb(a,b,width) {
    stamp(trunkGeometry,a.clone().lerp(b,.5),v(width,a.distanceTo(b),width),0,bark,
      new THREE.Quaternion().setFromUnitVectors(up,b.clone().sub(a).normalize()));
  }
  function bouquet(at,angle,size,stretch,tile) {
    const c=Math.cos(angle), s=Math.sin(angle);
    const along=v(c,0,s), rise=v(-s*.33,.94,c*.33);
    const normal=along.clone().cross(rise).normalize();
    for(const [x,y] of [[0,0],[1,0],[1,1],[0,0],[1,1],[0,1]]){
      const p=at.clone().addScaledVector(along,(x-.5)*size).addScaledVector(rise,(y-.5)*size*stretch);
      xyz.push(...p);nn.push(...normal);
      const shade=.92+.08*y;
      rgb.push(shade,shade,shade);
      uv.push((tile%2)*.5+(14+228*x)/512,(Math.floor(tile/2))*.5+(14+228*y)/512);
    }
  }
  const center=v((rand()-.5)*.7,3.1+rand()*.85,(rand()-.5)*.85);
  limb(v(0,-.18,0), center,.29+rand()*.11);
  limb(center.clone().multiplyScalar(.76),center.clone().add(v(.1,2.65,.25)),.16);
  const bundles = far ? 5 : 8;
  const leavesPerBundle = distant ? 1 : far ? 3 : 6;
  const leafScale = distant ? 1.35 : 1;
  for (let i=0; i<bundles; i++) {
    const angle=i*2.399+rand()*.46, rise=rand()*2.2;
    const reach=1.5+rand()*1.83, base=center.clone().multiplyScalar(.65+rand()*.39);
    const mid=v(center.x+Math.cos(angle)*reach*.59,center.y+1+rise*.48,center.z+Math.sin(angle)*reach*.55);
    const tip=v(center.x+Math.cos(angle)*reach,center.y+1.80+rise,center.z+Math.sin(angle)*reach);
    limb(base,mid,.095+rand()*.105);
    limb(mid,tip,.065+rand()*.055);
    for (let j=0;j<leavesPerBundle;j++) {
      const a=angle+(rand()-.5)*1.85, l=.35+rand()*1.37;
      const start=mid.clone().lerp(tip,.36+(j%3)*.28);
      const elbow=tip.clone().add(v(Math.cos(a)*l*.53,.24+rand()*.79,Math.sin(a)*l*.53));
      const end=v(tip.x+Math.cos(a)*l,elbow.y-(.25+rand()*.89),tip.z+Math.sin(a)*l);
      if(flowering) {
        if(!far||j===0){
          limb(start,elbow,.041+rand()*.029);
          limb(elbow,end,.023+rand()*.014);
        }
        const span=(1.55+rand()*1.22)*leafScale, tilt=angle+rand()*2.7;
        bouquet(end,tilt,span,.72+rand()*.28,j%4);
        bouquet(elbow,tilt+Math.PI*.49,span*.93,.66+rand()*.23,(j+1)%4);
      } else {
        const size=(.48+rand()*.70)*leafScale;
        stamp(far?distantGeometry:flowerGeometry,end,v(size*1.32,size*.83,size*1.35),rand()*TAU,leaves);
      }
    }
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3));
  g.setAttribute('normal',new THREE.Float32BufferAttribute(nn,3));
  g.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3));
  if(flowering)g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  return g;
}

export function trees(root, track, terrain, bankAt) {
  const rand=seededRandom(27185), placements=new Map(), shade=[], flowers=[], shrubs=[];
  const leafTints=colors(['#f3ddeb','#fff2f4','#fff5ec','#ffe7ee','#f9deeb','#fff4e5','#fff1f4']);
  const geranium=colors(['#b86f8c','#e6adc0','#f2c0c4','#e4d2c6','#af9bad','#8f9f65']);
  const stamps = [];
  function add(x,z,s,flowering=true,far=false) {
    if(z>bankAt(x,false)-2 && z<bankAt(x,true)+8)return;
    const y=terrain(x,z);
    const kind=flowering?0:1, variant=Math.floor(rand()*(far?(flowering?3:2):5));
    const key=[kind,+far,variant].join(':');
    if(!placements.has(key))placements.set(key,[]);
    const appearance=flowering?leafTints[Math.floor(rand()*leafTints.length)]:null;
    placements.get(key).push(row(x,y-.16,z,s*(.78+rand()*.33),s*(.83+rand()*.32),s*(.81+rand()*.37),rand()*TAU,appearance));
    if(!far)shade.push(row(x+s*.77,y+.06,z+s*.59,s*7.1,1,s*6.1,rand()*TAU));
    if(flowering&&!far)stamps.push({x,y,z,s});
  }
  for(let x=-477;x<556;x+=14+rand()*19) {
    const z=33+rand()*2.2, vista=(x>-160&&x<70)||(x>190&&x<367)||(x>433&&x<505);
    if(!vista||rand()<.19)add(x,z,.91+rand()*.52,true);
    if(rand()<.57&&bankAt(x,false)>73)add(x+1.5+rand()*10,57+rand()*9,.93+rand()*.53,true);
    if(rand()<.89 && x<508)add(x+8,7.3-rand()*6.5,.83+rand()*.65,true);
  }
  add(78,4.9,1.22);
  for(let x=-475;x<534;x+=16+rand()*14) {
    const z=bankAt(x,true)+31+rand()*14;
    add(x,z,.73+rand()*.65,rand()>.12);
    if(x<310&&rand()>.30)add(x+2+rand()*11,z+20+rand()*20,.8+rand()*.45,false);
  }
  const groves=[
    [-355,353,113,48,30,.67],[-204,337,73,54,34,.57],[-64,399,94,48,28,.35],
    [128,424,98,46,35,.76],[187,498,100,33,21,.53],[63,552,115,26,19,.21],
    [-252,483,132,39,30,.15],[-451,255,68,32,17,.47],[-470,73,63,23,17,.84],
    [-545,298,47,46,24,.56],[-560,67,45,28,17,.49],
    [-319,-36,131,41,29,.53],[28,-51,160,49,32,.30],[373,-46,145,42,27,.53],
    [645,116,63,49,16,.4],[479,265,107,23,16,.53], [590,446,102,37,20,.25],
  ];
  for(const [x,z,rx,rz,n,pink] of groves) for(let i=0;i<n;i++){
    const a=rand()*TAU, r=Math.sqrt(rand());
    const xx=x+rx*r*Math.cos(a), zz=z+rz*r*Math.sin(a);
    const main=track.nearbyMain(xx,zz), branch=track.nearestBranch(xx,zz);
    if(main.dist<15||(branch&&branch.dist<12))continue;
    const flowering=rand()<pink;
    add(xx,zz,.68+rand()*.69,flowering,main.dist>42);
  }
  for (let t=.475;t<.709;t+=(14+rand()*10)/track.length) {
    const s=track.sampleAt(t);
    const side=rand()>.37?1:-1, q=track.surf(s,side*(13+rand()*9));
    add(q.x,q.z,.9+rand()*.60,rand()>.19);
    if(rand()<.51) {
      const r=track.surf(s,-side*(19+rand()*8));
      add(r.x,r.z,.9+rand()*.52,rand()>.61);
    }
  }
  for (let i=0;i<780;i++) {
    const x=-1350+rand()*2750, z=rand()<.64? 580+rand()*495 : -145-rand()*470;
    if(z>610&&z<890&&Math.abs(x-580)<500&&rand()<.78)continue;
    const band=Math.sin(x*.019+z*.008)*Math.cos(z*.029-x*.007);
    if(band<-.51)continue;
    add(x,z,.76+rand()*1.76,false,true);
  }
  for(const [x,z,rx,rz] of [[-340,46,62,12],[-165,45,53,12],[57,48,84,12],[266,44,86,10],
    [440,51,63,15],[-247,392,95,21],[65,459,101,17],[216,463,57,18],[-446,293,35,14],
    [445,280,89,4],[-106,258,121,15],[-525,312,44,18],[-524,69,28,19]]) {
    for(let i=0;i<66;i++) {
      const a=rand()*TAU,k=Math.sqrt(rand()),xx=x+Math.cos(a)*rx*k,zz=z+Math.sin(a)*rz*k;
      if(zz>bankAt(xx,false)-9 && zz<bankAt(xx,true)+11)continue;
      if(track.nearbyMain(xx,zz).dist<12.4)continue;
      const y=terrain(xx,zz), s=.3+rand()*.71, g=rand()<.57;
      shrubs.push(row(xx,y+s*.24,zz,s*2.1,s*.61,s*1.78,rand()*TAU,leaves[Math.floor(rand()*leaves.length)]));
      if(g)flowers.push(row(xx+rand()*.45,y+s*.48,zz+rand()*.45,s*.94,s*.31,s*.85,rand()*TAU,
        geranium[Math.floor(rand()*geranium.length)]));
    }
  }
  const shaded=new THREE.ShaderMaterial({
    depthWrite:false, transparent:true, polygonOffset:true,polygonOffsetFactor:-1,
    vertexShader:`varying vec2 uvP;
      void main(){uvP=uv;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 uvP;void main(){float v=1.-smoothstep(.14,.5,length(uvP-.5));
      gl_FragColor=vec4(.17,.22,.17,v*.32);}`,
  });
  const ellipse=new THREE.PlaneGeometry(1,1).rotateX(-Math.PI/2);
  batch(root,shaded,shade,ellipse);
  const greenMaterial=standard('#ffffff',{vertexColors:true});
  const blossomMaterial=standard('#ffffff',{vertexColors:true,map:blossomTexture(),
    alphaTest:.29,side:THREE.DoubleSide,forceSinglePass:true});
  blossomMaterial.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>',`
      #include <emissivemap_fragment>
      float flower=step(.031,distance(vMapUv,vec2(.5)));
      totalEmissiveRadiance+=diffuseColor.rgb*flower*.58;
    `);
  };
  const compact = reducedGraphics();
  for(const [key,rows] of placements){
    const [kind,far,variant]=key.split(':').map(Number);
    const flowering = kind === 0;
    const trees = batch(root, flowering ? blossomMaterial : greenMaterial, rows, canopy(variant, flowering, !!far));
    if (compact && trees?.count >= 10) {
      const farGeometry = canopy(variant, flowering, true, !!far);
      placeInstancedLods(root, trees, { cellSize: 220, near: 180, farGeometry });
    }
  }
  batch(root,standard('#ffffff'),shrubs,distantGeometry);
  batch(root,standard('#ffffff'),flowers,flowerGeometry);
  return stamps;
}

export function fallenPetals(root, trees, terrain) {
  const rand=seededRandom(55617), positions=[], rgb=[];
  const shades=colors(['#b7738d','#d399aa','#e3afbc','#ecd0d2','#efdad3']);
  for(const {x,z,s} of trees) {
    for(let i=0;i<148;i++){
      const a=rand()*TAU, r=Math.sqrt(rand())*s*(i<116?3.9:6.2);
      const px=x+Math.cos(a)*r, pz=z+Math.sin(a)*r*.84;
      const y=terrain(px,pz)+.069+rand()*.04, size=.045+rand()*.12;
      const b=rand()*TAU, c=Math.cos(b)*size, d=Math.sin(b)*size;
      const color=shades[Math.floor(rand()*shades.length)];
      for(const [u,v,h] of [[-.52,0,0],[.14,.44,.10],[.48,.20,0],[-.52,0,0],[.48,.20,0],[.22,-.41,.25]]){
        positions.push(px+c*u-d*v,y+size*h,pz+d*u+c*v);
        rgb.push(...color);
      }
    }
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3));
  geometry.computeVertexNormals();
  const mesh=new THREE.Mesh(geometry,standard('#fff',{vertexColors:true,side:THREE.DoubleSide}));
  mesh.userData.noBatch=true;
  root.add(mesh);
}

export function petals(root, trees, clock) {
  const rand=seededRandom(431), geometry=new THREE.InstancedBufferGeometry();
  const shape = new THREE.Shape();
  shape.moveTo(0,-.5);
  shape.bezierCurveTo(-.35,-.21,-.45,.19,-.16,.46);
  shape.lineTo(0,.34); shape.lineTo(.16,.49);
  shape.bezierCurveTo(.46,.21,.35,-.19,0,-.5);
  const petal=new THREE.ShapeGeometry(shape,4);
  geometry.index=petal.index;
  geometry.attributes.position=petal.attributes.position;
  const seed=[], origins=[];
  for(const {x,y,z,s} of trees) for(let n=0;n<15;n++){
    origins.push(x+(rand()-.5)*9*s,y+.12,z+(rand()-.5)*8*s);
    seed.push(rand(),rand(),rand(),s);
  }
  geometry.setAttribute('origin',new THREE.InstancedBufferAttribute(new Float32Array(origins),3));
  geometry.setAttribute('seed',new THREE.InstancedBufferAttribute(new Float32Array(seed),4));
  geometry.instanceCount=seed.length/4;
  const material = new THREE.ShaderMaterial({
    uniforms:{clock}, side:THREE.DoubleSide, transparent:true, depthWrite:false,
    vertexShader:`
      uniform float clock; attribute vec3 origin; attribute vec4 seed;
      varying vec4 tint;
      void main(){
        float age=fract(seed.x-clock*(.047+.034*seed.y));
        float y=age*seed.w*8.;
        vec3 center=origin+vec3((1.-age)*7.+sin(clock*1.37+seed.y*19.)*.7,y,
          (1.-age)*1.84+cos(clock*1.12+seed.z*19.)*2.3);
        vec4 mv=modelViewMatrix*vec4(center,1.);
        float a=clock*(.7+seed.y*2.)+seed.z*38.;
        float c=cos(a),s=sin(a);
        mat2 rot=mat2(c,s,-s,c);
        vec2 pt=rot*vec2(position.x*(.17+.83*abs(cos(a*.63))), position.y);
        mv.xy+=pt*(.075+seed.y*.11);
        gl_Position=projectionMatrix*mv;
        float alpha=smoothstep(0.,.11,age)*(1.-smoothstep(.8,1.,age));
        alpha*=1.-smoothstep(31.,68.,-mv.z);
        tint=vec4(mix(vec3(.67,.18,.34),vec3(.99,.72,.76),seed.z*.9+.1),alpha);
      }`,
    fragmentShader:`varying vec4 tint;void main(){if(tint.a<.02)discard;gl_FragColor=tint;
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }`,
  });
  const mesh=new THREE.Mesh(geometry,material);
  mesh.frustumCulled=false;mesh.renderOrder=2; mesh.userData.noBatch=true;root.add(mesh);
}

export function boats(root, track) {
  const groups=[];
  const ivory=standard('#ece4d0'), navy=standard('#30555e'), glass=standard('#466c7a',{roughness:.36});
  for(const [i, z, radius, length] of [[0,84,20,31],[1,147,18,25]]) {
    const boat=new THREE.Group();
    boat.name=`Blossom tour boat ${i+1}`;
    boat.userData.dynamic=true;
    root.add(boat);
    const profile=new THREE.Shape();
    profile.moveTo(-length*.49,-3.2);profile.lineTo(length*.27,-3.2);
    profile.quadraticCurveTo(length*.44,-2.2,length*.54,0);
    profile.quadraticCurveTo(length*.44,2.2,length*.27,3.2);
    profile.lineTo(-length*.49,3.2); profile.lineTo(-length*.54,0);
    const hull=new THREE.Mesh(new THREE.ExtrudeGeometry(profile,{depth:1.2,bevelSize:.26,bevelThickness:.27,bevelSegments:2,steps:1}),navy);
    hull.rotation.x=-Math.PI/2; boat.add(hull);
    batch(boat,ivory,[row(-1.9,1.31,0,length*.83,.46,6.17),row(-2.6,3.31,0,length*.68,.34,5.67),
      row(-length*.04,4.49,0,4.3,.25,3.7),row(0,3.96,0,4.1,.92,3.55)]);
    batch(boat,standard(i?'#477a80':'#b95764'),[row(-1.8,1.43,0,length*.81,.18,6.22),
      row(-length*.23,3.51,0,2.15,.24,5.35)]);
    batch(boat,glass,[row(-2.6,2.37,0,length*.65,1.62,5.30),row(0,4.01,0,4.15,.49,3.57)]);
    const rail=[], seats=[];
    for(let j=0;j<9;j++){
      const x=lerp(-length*.36,length*.19,j/8);
      for(const side of [-1,1])rail.push(row(x,2.39,side*2.66,.085,1.75,.10));
    }
    for(const side of [-1,1]){
      rail.push(row(length*.338,1.69,side*2.61,length*.19,.065,.07));
      seats.push(row(length*.33,1.69,side*1.28,1.7,.22,.55));
    }
    batch(boat,ivory,rail);batch(boat,standard('#946d55'),seats);
    const wake=[], wakeMaterial=standard('#b4d7d5',{transparent:true,opacity:.25,depthWrite:false});
    for(const side of [-1,1])for(let j=0;j<10;j++) {
      wake.push(row(-length*.48-j*1.77,.045,side*(2.35+j*.43),3.1,.014,.16,side*.20));
    }
    batch(boat,wakeMaterial,wake);
    groups.push({boat,z,radius,i,wakeMaterial});
  }
  const west=-406, east=416, straight=east-west;
  return t => {
    for(const {boat,z,radius,i,wakeMaterial} of groups) {
      const turn=Math.PI*radius;
      const lap=(straight+turn)*2;
      const start=i ? straight+turn+86 : 712;
      let along=THREE.MathUtils.euclideanModulo(start+t*(i?2.42:2.15),lap);
      const returnLeg=along>=straight+turn;
      if (returnLeg) along-=straight+turn;
      const sign=returnLeg?-1:1;
      let x=(returnLeg?east:west)+sign*along, lane=z-sign*radius;
      let yaw=returnLeg?-Math.PI:0;
      if (along>straight) {
        const angle=(along-straight)/radius;
        x=(returnLeg?west:east)+sign*radius*Math.sin(angle);
        lane=z-sign*radius*Math.cos(angle);
        yaw-=angle;
      }
      boat.position.set(x,track.data.river.level-.10+.08*Math.sin(t*1.52+i),lane);
      boat.rotation.set(.015*Math.sin(t+.4*i),yaw,.017*Math.sin(t*.92+i),'YXZ');
      wakeMaterial.opacity=.23+.032*Math.sin(t*2.1+i);
    }
  };
}
