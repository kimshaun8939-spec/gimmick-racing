import * as THREE from 'three';
import { canvasTexture } from './glacierTrack.js';
import { drawStartingGrid } from './raceSystem.js';
import { computeRacingLine, edgeFraction } from './racingLine.js';
import { roadMaterial, drainMaterial, earthMaterial } from './castleMaterials.js';

const { clamp, lerp, smoothstep } = THREE.MathUtils;
const V = (x,y,z) => new THREE.Vector3(x,y,z);
const vertical = V(0,1,0);
const kerb = .72;
const wrapT = t => t-Math.floor(t);
const gauss = (x,z,a,b,w,h) => Math.exp(-(((x-a)/w)**2+((z-b)/h)**2));

export function moatZ(x) { return 149 + 16*Math.sin((x-460)/102) + 8*Math.sin((x-460)/59); }
function natural(x,z) {
  const town = 9*smoothstep(246-z,0,280);
  const hill = 25*smoothstep(-x-45,0,310)*smoothstep(195-z,0,440);
  const knolls = 20*gauss(x,z,-234,-191,85,79)+14*gauss(x,z,420,-340,145,127)
    + 14*gauss(x,z,-560,95,145,155)+7*gauss(x,z,35,431,330,138)+9*gauss(x,z,34,104,115,86);
  const folds = 2.1*Math.sin(x/121-z/171)+.8*Math.sin(z/74)+1.2*Math.cos(x/44+z/63);
  const channel = (1-smoothstep(Math.abs(z-moatZ(x)),13,38))*smoothstep(x,258,340)*(1-smoothstep(x,531,640));
  return lerp(4.5+town+hill+knolls+folds, -2.65+.45*Math.sin(x/29),channel);
}

// Index by horizontal cell. Sampling an expanded neighborhood also works beside curved edges.
function sampleIndex(samples, cell = 24) {
  const bins = new Map(), key = (x,z) => x*1000003+z;
  for (const s of samples) {
    const id = key(Math.floor(s.pos.x/cell),Math.floor(s.pos.z/cell));
    if (!bins.has(id)) bins.set(id,[]);
    bins.get(id).push(s);
  }
  return (x,z,r) => {
    let best=r*r, site=null;
    for(let i=Math.floor((x-r)/cell);i<=Math.floor((x+r)/cell);i++) {
      for(let j=Math.floor((z-r)/cell);j<=Math.floor((z+r)/cell);j++) {
        for(const s of bins.get(key(i,j)) || []) {
          const d=(x-s.pos.x)**2+(z-s.pos.z)**2;
          if(d<best){best=d;site=s;}
        }
      }
    }
    return site;
  };
}

export function buildTrack(data, scene) {
  const group = new THREE.Group();
  group.name='castle-track';
  scene.add(group);
  const path = new THREE.CatmullRomCurve3(data.points.map(p=>V(...p)),true);
  path.arcLengthDivisions=data.points.length*9;
  const length=path.getLength(), count=Math.round(length/2);
  const wrap = i => (i%count+count)%count;
  const indexAt = t => wrap(Math.round(t*count));
  const samples = Array.from({length:count},(_,i)=>{
    const t=i/count, pos=path.getPointAt(t), tan3=path.getTangentAt(t);
    const tan=tan3.clone().setY(0).normalize(), right=tan.clone().cross(vertical);
    const c=data.corners.find(c=>t>=c.t0&&t<=c.t1);
    const bank=c?-c.turn*THREE.MathUtils.degToRad(c.bank)*smoothstep((t-c.t0)*length,0,16)*smoothstep((c.t1-t)*length,0,16):0;
    const rightB=right.clone().multiplyScalar(Math.cos(bank)).addScaledVector(vertical,Math.sin(bank));
    const up=rightB.clone().cross(tan3).normalize();
    const x=t*data.widths.length,j=Math.floor(x);
    const hw=lerp(data.widths[j],data.widths[(j+1)%data.widths.length],x-j)/2;
    return {i,t,pos,tan,tan3,right,rightB,up,bank,hw,land:true,dist:t*length};
  });
  const S=i=>samples[wrap(i)], sampleAt=t=>S(indexAt(t));
  const loop=[...samples,{...S(0),t:1,dist:length}];
  const project=(s,x,z)=>(x-s.pos.x)*s.right.x+(z-s.pos.z)*s.right.z;
  const roadYAt=(s,lat)=>s.pos.y+lat*Math.tan(s.bank);
  const planeY=(s,x,z)=>s.pos.y-((x-s.pos.x)*s.up.x+(z-s.pos.z)*s.up.z)/s.up.y;
  const surf=(s,lat,lift=0,out=V(0,0,0))=>out.copy(s.pos).addScaledVector(s.rightB,lat).addScaledVector(s.up,lift);
  const localMain=sampleIndex(samples);
  function nearest(pos) {
    let s=localMain(pos.x,pos.z,42);
    if(!s) {
      let best=Infinity;
      for(const q of samples) {
        const d=(q.pos.x-pos.x)**2+(q.pos.z-pos.z)**2;
        if(d<best){s=q;best=d;}
      }
    }
    return {sample:s,index:s.i,t:s.t,lateral:project(s,pos.x,pos.z),dist:Math.hypot(s.pos.x-pos.x,s.pos.z-pos.z)};
  }
  const gate=data.gate, a=sampleAt(gate.t0), b=sampleAt(gate.t1);
  const cutCurve=new THREE.CubicBezierCurve3(a.pos,a.pos.clone().addScaledVector(a.tan3,80),
    b.pos.clone().addScaledVector(b.tan3,-91),b.pos);
  cutCurve.arcLengthDivisions=256;
  const cutLength=cutCurve.getLength(), cutCount=Math.ceil(cutLength/1.45);
  const cutSamples=Array.from({length:cutCount+1},(_,i)=>{
    const u=i/cutCount, pos=cutCurve.getPointAt(u), tan3=cutCurve.getTangentAt(u);
    const tan=tan3.clone().setY(0).normalize(), right=tan.clone().cross(vertical);
    const main=nearest(pos);
    return {i,t:main.t,u,pos,tan,tan3,right,rightB:right,up:right.clone().cross(tan3).normalize(),
      hw:gate.half, land:true, dist:u*cutLength, separation:main.dist};
  });
  const cutIndex=sampleIndex(cutSamples);
  const gateSite=cutSamples.reduce((p,q)=>q.separation>p.separation?q:p);
  const bridgeSpan=s=>s.t>=data.bridge.t0&&s.t<=data.bridge.t1;
  const bridgeBank=s=>bridgeSpan(s)?1.12:.85;
  function cutNear(x,z,r=8){return cutIndex(x,z,r);}

  function landscape(x,z) {
    const p=natural(x,z), s=localMain(x,z,51), q=cutNear(x,z,27);
    let y=p, roadside=100;
    if(s) {
      const lat=project(s,x,z);
      const d=Math.hypot(x-s.pos.x,z-s.pos.z)-s.hw;
      roadside=d;
      const water=bridgeSpan(s)?1-smoothstep(Math.abs(z-moatZ(x)),14,34):0;
      const foot=roadYAt(s,clamp(lat,-s.hw,s.hw));
      const bed=foot-.90+.55*smoothstep(d,1,7);
      y=lerp(bed,p,Math.max(water,smoothstep(d,4,32)));
    }
    if(q && roadside>0) {
      const d=Math.hypot(x-q.pos.x,z-q.pos.z)-gate.half;
      y=lerp(y,planeY(q,x,z)-.77,(1-smoothstep(d,2,18))*smoothstep(roadside,0,4));
      roadside=Math.min(d,roadside);
    }
    return [y,roadside];
  }

  const groundMeshes=[];
  const paving=roadMaterial(), lime=new THREE.MeshStandardMaterial({color:'#c3b79e',roughness:.84});
  const drain=drainMaterial();
  const cream=new THREE.MeshBasicMaterial({color:'#ede5d8'});
  const blue=new THREE.MeshStandardMaterial({color:'#627677',roughness:.78});
  const verdigris=new THREE.MeshStandardMaterial({color:'#98ece0',emissive:'#257b70',emissiveIntensity:.7});
  function mesh(p,ids,mat,{surface,normals,colors,uv,parent=group}={}) {
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
    if(colors) g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
    if(uv) g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
    g.setIndex(ids);
    if(normals) g.setAttribute('normal',new THREE.Float32BufferAttribute(normals,3));
    else g.computeVertexNormals();
    const m=new THREE.Mesh(g,mat);
    m.receiveShadow=true;
    m.userData.noBatch=true;
    if(surface){m.userData.surface=surface;groundMeshes.push(m);}
    parent.add(m);
    return m;
  }
  function ribbon(list,profile,mat,{surface,chunk=84,adjust,across}={}) {
    for(let from=0;from<list.length-1;from+=chunk) {
      const to=Math.min(list.length-1,from+chunk), p=[], ids=[];
      const xyz=V(0,0,0), rows=profile(list[from]).length;
      const uv=across?[]:null;
      for(let i=from;i<=to;i++) {
        const s=list[i];
        profile(s).forEach(([lat,lift],j)=>{
          surf(s,lat,lift,xyz);
          adjust?.(xyz,s);
          p.push(xyz.x,xyz.y,xyz.z);
          if(uv)uv.push(across(lat,s),s.dist);
          if(i===to||j===rows-1)return;
          const k=(i-from)*rows+j,n=k+rows;
          ids.push(k,k+1,n,k+1,n+1,n);
        });
      }
      mesh(p,ids,mat,{surface,uv});
    }
  }
  const markRows=[];
  const range=(from,to)=>loop.slice(indexAt(from),indexAt(to)+1);
  const roadAcross=lat=>lat;
  ribbon(loop,s=>[[-s.hw], [0], [s.hw]],paving,{surface:'ground',across:roadAcross});
  for(const side of [-1,1]) {
    const ordered=(a,b)=>side>0?[a,b]:[b,a];
    ribbon(loop,s=>ordered([side*s.hw,0],[side*(s.hw+bridgeBank(s)),-.055]),drain,{
      surface:'ground',across:(lat,s)=>(Math.abs(lat)-s.hw)/bridgeBank(s),
    });
    for(const [i,c] of data.corners.entries()) {
      if(-c.turn!==side)continue;
      for(let at=indexAt(c.t0);at<indexAt(c.t1);at+=3) {
        const sl=loop.slice(at,Math.min(at+4,indexAt(c.t1)+1));
        if(sl.length<2)continue;
        // Merged below with all other corner markings of the same tone.
        const mat=(Math.floor(at/3)+i)%2===0?blue:cream;
        markRows.push({sl,side,mat});
      }
    }
  }
  function stripeMesh(rows,mat){
    const p=[],ids=[];
    for(const {sl,side} of rows) for(let i=0;i<sl.length;i++) {
      const s=sl[i], lat=side*(s.hw-.22), k=p.length/3;
      p.push(...surf(s,lat-.34,.031).toArray(),...surf(s,lat+.34,.031).toArray());
      if(i<sl.length-1) ids.push(k,k+1,k+2,k+1,k+3,k+2);
    }
    if(p.length)mesh(p,ids,mat);
  }
  for(const tone of [blue,cream]) stripeMesh(markRows.filter(m=>m.mat===tone),tone);
  const cutWidth=s=>gate.half*smoothstep(s.separation,4,14);
  ribbon(cutSamples,s=>[-1,-.5,0,.5,1].map(x=>[x*cutWidth(s),.018]),paving,{
    surface:'ground', across:roadAcross, adjust(p){
      const q=localMain(p.x,p.z,20);
      if(!q)return;
      const d=Math.abs(project(q,p.x,p.z))-q.hw;
      p.y=lerp(planeY(q,p.x,p.z)-.032,p.y,smoothstep(d,.6,4.2));
    },
  });
  const gateBanks=cutSamples.filter(s=>s.separation>16);
  for(const side of [-1,1]){
    // The gutter is painted above the driving surface so the gate keeps its full clearance.
    const row=[[.69,.054],[.50,.086],[.39,.043],[.18,.043],[.04,.112]]
      .map(([shift,lift])=>[side*(gate.half-shift),lift]);
    if(side===-1)row.reverse();
    ribbon(gateBanks,()=>row,drain,{
      across:lat=>clamp((Math.abs(lat)-gate.half+.69)/.65,0,1),
    });
  }
  const guideRows=cutSamples.filter(s=>s.separation>4.5&&s.dist<gateSite.dist+21);
  const indicators=[], indicatorIndices=[];
  for(let i=0;i<guideRows.length-2;i+=6){
    const k=indicators.length/3;
    for(const row of [guideRows[i],guideRows[i+2]])for(const lat of [-.14,.14]){
      const p=surf(row,lat,.056), s=localMain(p.x,p.z,17);
      if(s)p.y=Math.max(p.y,planeY(s,p.x,p.z)+.065);
      indicators.push(...p.toArray());
    }
    indicatorIndices.push(k,k+1,k+2,k+1,k+3,k+2);
  }
  for(const at of [9,15]){
    if(at+2>=guideRows.length)continue;
    const k=indicators.length/3;
    const profile=[[-.78,0],[0,1.9],[.78,0],[.78,.6],[0,2.5],[-.78,.6]];
    const s=guideRows[at];
    for(const [lat,dist] of profile){
      const p=surf(s,lat,.068).addScaledVector(s.tan3,dist), q=localMain(p.x,p.z,17);
      if(q)p.y=Math.max(p.y,planeY(q,p.x,p.z)+.067);
      indicators.push(...p.toArray());
    }
    indicatorIndices.push(k,k+5,k+1,k+5,k+4,k+1,k+1,k+4,k+2,k+4,k+3,k+2);
  }
  mesh(indicators,indicatorIndices,verdigris);
  const span=range(data.bridge.t0,data.bridge.t1);
  for(const side of [-1,1]) {
    const wall=s=>[[side*(s.hw+1.06),-.15],[side*(s.hw+1.06),1.14]];
    ribbon(span,s=>side===-1?wall(s).reverse():wall(s),lime,{surface:'wall'});
  }
  const start=S(0);
  const checks=canvasTexture(160,20,(ctx,w,h)=>{
    for(let j=0;j<2;j++)for(let i=0;i<16;i++){
      ctx.fillStyle=(i+j)%2?'#eee5cd':'#373c3e';
      ctx.fillRect(i*w/16,j*h/2,w/16,h/2);
    }
  });
  const line=new THREE.Mesh(new THREE.PlaneGeometry(start.hw*2,1.5),new THREE.MeshStandardMaterial({map:checks,roughness:.84}));
  line.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(start.rightB,start.tan3,start.up));
  line.position.copy(surf(start,0,.045));
  group.add(line);
  drawStartingGrid(group,{length,width:data.width,samples:loop,sampleAt});

  const step=5,bx=-850,bz=-680,nx=338,nz=270,tile=32;
  const h=new Float32Array((nx+1)*(nz+1)), d=new Float32Array(h.length);
  const at=(i,j)=>j*(nx+1)+i;
  for(let j=0;j<=nz;j++)for(let i=0;i<=nx;i++){
    const k=at(i,j);
    [h[k],d[k]]=landscape(bx+i*step,bz+j*step);
  }
  function heightAt(x,z){
    const u=(x-bx)/step,v=(z-bz)/step,i=Math.floor(u),j=Math.floor(v);
    if(i<0||j<0||i>=nx||j>=nz)return natural(x,z);
    const a=u-i,b=v-j,H=h[at(i+1,j)],K=h[at(i,j+1)];
    return a+b<=1?h[at(i,j)]*(1-a-b)+a*H+b*K:h[at(i+1,j+1)]*(a+b-1)+(1-b)*H+(1-a)*K;
  }
  const earth=earthMaterial();
  const fern=new THREE.Color('#6e783d'), ochre=new THREE.Color('#9b8b4f'), pasture=new THREE.Color('#8d924f');
  const pale=new THREE.Color('#a79677'), shadow=new THREE.Color('#657147'), grass=new THREE.Color('#71824b'), color=new THREE.Color();
  for(let j=0;j<nz;j+=tile)for(let i=0;i<nx;i+=tile){
    const w=Math.min(tile,nx-i),n=Math.min(tile,nz-j),p=[],ids=[],colors=[],normals=[];
    let local=false;
    for(let v=0;v<=n;v++)for(let u=0;u<=w;u++){
      const a=i+u,b=j+v,k=at(a,b),x=bx+a*step,z=bz+b*step;
      const sx=(h[at(Math.min(nx,a+1),b)]-h[at(Math.max(0,a-1),b)])/(2*step);
      const sz=(h[at(a,Math.min(nz,b+1))]-h[at(a,Math.max(0,b-1))])/(2*step);
      const s=Math.hypot(sx,1,sz);
      p.push(x,h[k],z); normals.push(-sx/s,1/s,-sz/s);
      const mixture=.5+.20*Math.sin(x*.034+z*.027)+.19*Math.cos(x*.052-z*.048)+.10*Math.sin(x*.151+z*.12);
      const verge=(1-smoothstep(d[k],2,10))*.71;
      const green=Math.max(gauss(x,z,233,-3,135,116)*.76,gauss(x,z,-227,-198,133,122)*.60);
      color.copy(fern).lerp(ochre,mixture).lerp(pasture,smoothstep(z,85,420)*.37).lerp(grass,green)
        .lerp(shadow,smoothstep(h[k],16,42)*.42).lerp(pale,Math.max(verge,smoothstep(s,1.011,1.26)*(.68-green*.39)));
      colors.push(color.r,color.g,color.b);
      local ||= d[k]<39;
      if(u<w&&v<n){const q=v*(w+1)+u,r=q+w+1;ids.push(q,r,q+1,q+1,r,r+1);}
    }
    mesh(p,ids,earth,{normals,colors,surface:local?'ground':null});
  }

  const racingLine=computeRacingLine(samples,i=>S(i).hw-1.5,length,{bank:samples.map(s=>s.bank)});
  const ray=new THREE.Raycaster();
  function castRay(origin,dir,far) {
    ray.set(origin,dir); ray.far=far;
    const hit=ray.intersectObjects(groundMeshes,false).find(h=>h.distance>.0001);
    if(!hit)return null;
    const normal=hit.normal.clone().normalize();
    if(normal.dot(dir)>0)normal.negate();
    return {point:hit.point,normal,distance:hit.distance,surface:hit.object.userData.surface};
  }
  // Two invisible wall meshes match the gate jambs. Their vertical faces catch a glancing car.
  for(const side of [-1,1]) {
    const corners=[];
    for(const depth of [-3.3,3.3])for(const lift of [-.48,3.0]) {
      const p=surf(gateSite,side*gate.clear/2,lift).addScaledVector(gateSite.tan,depth);
      corners.push(...p.toArray());
    }
    const barrier=new THREE.MeshBasicMaterial({side:THREE.DoubleSide,visible:false});
    mesh(corners,[0,1,2,1,3,2],barrier,{surface:'wall'});
  }
  // The outer side of each jamb remains solid if a car takes a wide entry.
  for(const depth of [-3.3,3.3])for(const side of [-1,1]) {
    const corners=[];
    for(const lat of [gate.clear/2,gate.half+4.6])for(const lift of [-.48,3.0]) {
      const p=surf(gateSite,side*lat,lift).addScaledVector(gateSite.tan,depth);
      corners.push(...p.toArray());
    }
    const barrier=new THREE.MeshBasicMaterial({side:THREE.DoubleSide,visible:false});
    mesh(corners,[0,1,2,1,3,2],barrier,{surface:'wall'});
  }
  function onAltPath(pos,margin=.2){
    const n=nearest(pos);
    return Math.abs(n.lateral)>n.sample.hw && !!cutNear(pos.x,pos.z,gate.half+margin);
  }
  function edgeInfo(pos,n=nearest(pos)){
    if(Math.abs(n.lateral)>n.sample.hw-.3&&cutNear(pos.x,pos.z,gate.half+.2))return {kerb:0,off:0,runoff:false};
    return {...edgeFraction(Math.abs(n.lateral),n.sample.hw,n.sample.hw+kerb),runoff:false};
  }
  group.updateMatrixWorld(true);
  return {data,group,length,width:data.width,samples:loop,sampleCount:count,S,sampleAt,indexAt,surf,roadYAt,nearest,
    nearestRaw:p=>nearest(p).dist, heightAt, castRay, groundMeshes, racingLine,
    nearestXZ:(x,z,r=40)=>{const s=localMain(x,z,r);return s?Math.hypot(x-s.pos.x,z-s.pos.z):Infinity;},
    clearance:(x,z)=>landscape(x,z)[1],
    lineY:(i,d=0)=>roadYAt(S(i),racingLine.offset[wrap(i)]+d),
    halfWidthAt:i=>S(i).hw, kerbAt:()=>kerb, kerbWidth:kerb,
    isOnRoad:(p,n=nearest(p))=>Math.abs(n.lateral)<=n.sample.hw+kerb||onAltPath(p,0),edgeInfo,
    railLimit:n=>bridgeSpan(n.sample)?n.sample.hw+1.08:null,
    outline:samples.filter(s=>s.i%7===0).map(s=>[s.pos.x,s.pos.z]),
    cutoff:{samples:cutSamples,site:gateSite,curve:cutCurve,length:cutLength},
    altPaths:[{samples:cutSamples,half:gate.half}],onAltPath,onShortcut:onAltPath,
    shortcutDist:p=>{const s=cutNear(p.x,p.z,14);return s?Math.hypot(p.x-s.pos.x,p.z-s.pos.z):Infinity;},
    boostPadAt:()=>null,animate(){},isWaterT:()=>false,inSea:()=>false,inSkyCorridor:()=>false,
    rings:[],skyPath:[],waterRanges:[],buoys:[],offroadColors:['#b69a67','#958553','#c7ae81'],apexColor:'#e4c695',
  };
}





