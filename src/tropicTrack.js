import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { drawStartingGrid } from './raceSystem.js';
import { computeRacingLine, edgeFraction } from './racingLine.js';
import { groundMaterial, buildWater } from './tropicSurfaces.js';

const { clamp, lerp, smoothstep } = THREE.MathUtils;
const vertical = new THREE.Vector3(0, 1, 0);
const coastBounds = { x: -555, z: -370, step: 5, nx: 211, nz: 151 };
const hills = [
  [56,89,161,93,15], [-204,153,132,53,6], [108,-110,143,108,12], [-333,-118,56,81,10],
  [261,55,97,130,8], [-57,-208,202,66,21],
  [-190,-308,112,29,18], [342,-100,43,53,7],
];
const gauss = (x,z,cx,cz,rx,rz) => Math.exp(-(((x-cx)/rx)**2+((z-cz)/rz)**2));

function bedrock(x,z) {
  const rim = ((x+18)/479)**6 + ((z+2)/299)**6;
  const coast = clamp((1-rim)*7 + 1.9*Math.sin(x*.017+z*.021) + 1.1*Math.cos(z*.043-x*.023),-11,5.5);
  const relief = hills.reduce((h,[cx,cz,rx,rz,rise]) => h+rise*gauss(x,z,cx,cz,rx,rz),0);
  const lagoon = 1-smoothstep(Math.hypot((x+242)/154,(z-12)/55),.68,1.23);
  const cove = gauss(x,z,412,162,64,110) * 5;
  const bluff = smoothstep(-z,223,290)*smoothstep(x,-445,-342)*(1-smoothstep(x,139,310));
  const fractures = Math.sin(x*.109-z*.033)*.9 + Math.cos(z*.206+x*.082)*.49;
  return lerp(coast + relief*smoothstep(coast,-3,3) + bluff*8 + fractures*smoothstep(coast,-2,4) - cove,
    -3.3+fractures*.35, lagoon);
}

function ribbonGeometry(rows) {
  const width = rows[0].length;
  const position = [], uv = [], color = [], index = [];
  rows.forEach((row,i) => row.forEach(({p,u,v,tint},j) => {
    position.push(p.x,p.y,p.z); uv.push(u,v);
    color.push(tint.r,tint.g,tint.b);
    if (!i || !j) return;
    const k=i*width+j, a=k-width-1, b=k-width;
    index.push(a,b,k-1,b,k,k-1);
  }));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position,3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv,2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(color,3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

export function buildTrack(data, scene) {
  const started = performance.now();
  const group = new THREE.Group();
  group.name = 'tropic-course';
  scene.add(group);
  const curve = new THREE.CatmullRomCurve3(data.points.map(p => new THREE.Vector3(...p)),true);
  curve.arcLengthDivisions = data.points.length*9;
  const length = curve.getLength(), count = Math.round(length/2), spacing = length/count;
  const wrap = i => ((i%count)+count)%count;
  const indexAt = t => wrap(Math.round(t*count));
  const samples = Array.from({ length: count }, (_,i) => {
    const t = i/count, pos = curve.getPointAt(t), tan3 = curve.getTangentAt(t);
    const tan = tan3.clone().setY(0).normalize(), right = tan.clone().cross(vertical);
    const c = data.corners.find(c => t>=c.t0 && t<=c.t1);
    const bank = c ? -c.turn * THREE.MathUtils.degToRad(c.bank) *
      smoothstep((t-c.t0)*length,0,18)*smoothstep((c.t1-t)*length,0,18) : 0;
    const rightB = right.clone().multiplyScalar(Math.cos(bank)).addScaledVector(vertical,Math.sin(bank));
    const up = rightB.clone().cross(tan3).normalize();
    const j = Math.floor(t*data.widths.length);
    const hw = lerp(data.widths[j],data.widths[(j+1)%data.widths.length],t*data.widths.length-j)/2;
    return { i,t,pos,tan,tan3,right,rightB,up,bank,hw,dist:i*spacing,land:true };
  });
  const S = i => samples[wrap(i)], sampleAt = t => S(indexAt(t));
  const loop = [...samples,{ ...S(0), t:1, dist:length }];
  const surf = (s,lat,lift=0,out=new THREE.Vector3()) => out.copy(s.pos).addScaledVector(s.rightB,lat).addScaledVector(s.up,lift);
  const roadYAt = (s,lat) => s.pos.y + lat*Math.tan(s.bank);

  function makeLookup(list) {
    const cell=24, bins=new Map(), key=(x,z)=>x*1000003+z;
    for (const s of list) {
      const k=key(Math.floor(s.pos.x/cell),Math.floor(s.pos.z/cell));
      if (!bins.has(k)) bins.set(k,[]);
      bins.get(k).push(s);
    }
    return (x,z,radius) => {
      let best=radius*radius, site;
      const x0=Math.floor((x-radius)/cell), x1=Math.floor((x+radius)/cell);
      const z0=Math.floor((z-radius)/cell), z1=Math.floor((z+radius)/cell);
      for(let a=x0;a<=x1;a++) for(let b=z0;b<=z1;b++) {
        const bucket=bins.get(key(a,b));
        if (bucket) for(const s of bucket) {
          const d=(x-s.pos.x)**2+(z-s.pos.z)**2;
          if(d<best) { best=d; site=s; }
        }
      }
      return site;
    };
  }
  const closest = makeLookup(samples);
  function nearest(pos) {
    let sample=closest(pos.x,pos.z,37);
    if (!sample) {
      let best=Infinity;
      for(const s of samples) {
        const d=(pos.x-s.pos.x)**2+(pos.z-s.pos.z)**2;
        if(d<best) { best=d; sample=s; }
      }
    }
    const dx=pos.x-sample.pos.x, dz=pos.z-sample.pos.z;
    return { sample,index:sample.i,t:sample.t,dist:Math.hypot(dx,dz),lateral:dx*sample.right.x+dz*sample.right.z };
  }
  const tide = data.tide, start = sampleAt(tide.t0), finish = sampleAt(tide.t1);
  const shortcutCurve = new THREE.CubicBezierCurve3(start.pos,
    start.pos.clone().addScaledVector(start.tan,tide.reach),
    finish.pos.clone().addScaledVector(finish.tan,-tide.reach),finish.pos);
  shortcutCurve.arcLengthDivisions = 420;
  const shortcutLength = shortcutCurve.getLength(), shortcutCount = Math.ceil(shortcutLength/1.6);
  const branch = Array.from({length:shortcutCount+1},(_,i)=>{
    const u=i/shortcutCount, pos=shortcutCurve.getPointAt(u), tan=shortcutCurve.getTangentAt(u).setY(0).normalize();
    const shoulder = Math.min(u,1-u)*shortcutLength;
    const join = smoothstep(shoulder,11,37);
    const s = closest(pos.x,pos.z,36);
    const d = s ? Math.hypot(pos.x-s.pos.x,pos.z-s.pos.z) : 36;
    const approach = s ? roadYAt(s,clamp((pos.x-s.pos.x)*s.right.x+(pos.z-s.pos.z)*s.right.z,-s.hw,s.hw)) : pos.y;
    pos.y = lerp(approach,tide.crest,join);
    return { i,t:lerp(tide.t0,tide.t1,u),u,pos,tan,right:tan.clone().cross(vertical),d };
  });
  const closestBranch = makeLookup(branch);
  let clock=0;
  const tideLevel = (time=clock) => .23+.98*(.5-.5*Math.cos(2*Math.PI*(time+tide.offset)/tide.period));
  const lowTide = (time=clock) => tideLevel(time) < tide.crest-.035;
  const setRaceClock = time => { clock=time; };

  const groundMeshes = [];
  function put(geo,material,surface) {
    const m = new THREE.Mesh(geo,material);
    m.receiveShadow=true;
    m.userData.noBatch=true;
    if(surface) { m.userData.surface=surface; groundMeshes.push(m); }
    group.add(m);
    return m;
  }
  function ribbon(list, material, profile, surface, chunk=95) {
    for(let a=0;a<list.length-1;a+=chunk) {
      const rows=list.slice(a,a+chunk+1).map(s=>profile(s));
      put(ribbonGeometry(rows),material,surface);
    }
  }
  const beachShadow = { palmShade:{value:null}, palmRegion:{value:new THREE.Vector4(0,0,1,1)} };
  const road = groundMaterial(true, beachShadow), earth = groundMaterial(), asphalt = new THREE.Color('#4e5457');
  const edge = new THREE.Color('#9a9c94'), sand = new THREE.Color('#e0cb9b');
  const row = (p,u,v,tint) => ({p,u,v,tint});
  ribbon(loop,road,s=>[-s.hw-1.7,-s.hw,0,s.hw,s.hw+1.7].map((lat,j)=>
    row(surf(s,lat,j===0||j===4?-.09:0),lat/(2*s.hw)+.5,s.dist,j===0||j===4?edge:asphalt)), 'ground');
  const paint = new THREE.MeshBasicMaterial({color:'#e7f8e9'});
  const stripe = (s,a,b,tint) => [a,b].map((lat,i)=>row(surf(s,lat,.032),i,s.dist,tint));
  const gap = s => s.t>tide.t0+.001 && s.t<tide.t0+.026 || s.t>tide.t1-.031 && s.t<tide.t1-.007;
  ribbon(loop,paint,s=>stripe(s,-s.hw+.25,-s.hw+.44,asphalt));
  ribbon(loop,paint,s=>stripe(s,s.hw-.44,s.hw-.25,asphalt).map(o=>{
    if(gap(s)) o.p.y-=.1;
    return o;
  }));
  const curb = new THREE.MeshStandardMaterial({vertexColors:true,roughness:.77});
  const blue = new THREE.Color('#208c88'), chalk = new THREE.Color('#f9eee0');
  for (const metres of [55, 151, 218, 315, 415, 520, 575]) {
    const begin = indexAt(metres/length);
    ribbon(loop.slice(begin,begin+13),curb,s=>
      stripe(s,s.hw+.02,s.hw+.68,Math.floor((s.i-begin)/2)%2?blue:chalk));
  }
  for(const c of data.corners) {
    const left=indexAt(c.t0)+4, right=indexAt(c.t1)-3;
    const lat=s=>c.turn*s.hw;
    ribbon(loop.slice(left,right+1),curb,s=>{
      const a=lat(s)-c.turn*.15,b=lat(s)+c.turn*.78;
      return stripe(s,Math.min(a,b),Math.max(a,b),Math.floor((s.i-left)/2)%2?blue:chalk);
    });
  }
  const checks = new THREE.MeshBasicMaterial({ vertexColors:true });
  const s0 = S(0);
  const checksGeometry=[];
  for(let a=0;a<2;a++) {
    const s={...s0,pos:s0.pos.clone().addScaledVector(s0.tan,.76*(a-.5))};
    const b={...s,pos:s.pos.clone().addScaledVector(s0.tan,.76)};
    for(let j=0;j<14;j++) {
      checksGeometry.push(ribbonGeometry([s,b].map(k=>stripe(k,lerp(-s.hw,s.hw,j/14),lerp(-s.hw,s.hw,(j+1)/14),
        (j+a)%2?chalk:new THREE.Color('#272c31')))));
    }
  }
  put(mergeGeometries(checksGeometry),checks);
  checksGeometry.forEach(g=>g.dispose());
  drawStartingGrid(group,{ length,width:data.width,samples:loop,sampleAt },'#f4f1dd');

  ribbon(branch,earth,s=>{
    const width=tide.half*smoothstep(Math.min(s.u,1-s.u)*shortcutLength,1,26);
    return [-1,-.67,0,.67,1].map((q,j)=>{
      const p = s.pos.clone().addScaledVector(s.right,q*width);
      const n = closest(p.x,p.z,23);
      // A smooth paved-to-sand seam. No second raised surface over the paved lane.
      if (n) {
        const d=(p.x-n.pos.x)*n.right.x+(p.z-n.pos.z)*n.right.z;
        const blend=smoothstep(Math.abs(d)-n.hw,.35,5.2);
        p.y=lerp(roadYAt(n,clamp(d,-n.hw,n.hw))-.12,p.y,blend);
      }
      p.y-=Math.abs(q)**3*.22*smoothstep(s.d,10,20);
      return row(p,j/4,s.u*shortcutLength,sand);
    });
  },'ground');

  function terrainLevel(x,z,mask,i) {
    let h=bedrock(x,z);
    const s=closest(x,z,67);
    if(s) {
      const dx=x-s.pos.x,dz=z-s.pos.z;
      const lat=dx*s.right.x+dz*s.right.z, beyond=Math.hypot(dx,dz)-s.hw;
      const lip=roadYAt(s,clamp(lat,-s.hw,s.hw))-.42;
      const cliff=x<119 && z<-265 && lat>0;
      h=lerp(lip,h,smoothstep(beyond,2,cliff?17:32));
    }
    const b = closestBranch(x,z,20);
    if (b) {
      const d=Math.hypot(x-b.pos.x,z-b.pos.z);
      const fromRoad=s?Math.hypot(x-s.pos.x,z-s.pos.z)-s.hw:99;
      mask[i]=lerp(1, Math.min(d/(tide.half+7),1), smoothstep(fromRoad,1,7));
      const carve=(1-smoothstep(d,tide.half+.4,tide.half+6.2))*smoothstep(fromRoad,2,7);
      h=lerp(h,Math.min(h,b.pos.y-.55),carve);
    }
    return h;
  }
  const bounds=coastBounds,{x,z,step,nx,nz}=bounds;
  const levels=new Float32Array((nx+1)*(nz+1));
  const shoalMask=new Float32Array(levels.length).fill(1);
  const at=(i,j)=>j*(nx+1)+i;
  for(let j=0;j<=nz;j++) for(let i=0;i<=nx;i++) {
    const k=at(i,j);
    levels[k]=terrainLevel(x+i*step,z+j*step,shoalMask,k);
  }
  function heightAt(p,q) {
    const u=(p-x)/step,v=(q-z)/step,i=Math.floor(u),j=Math.floor(v);
    if(i<0||j<0||i>=nx||j>=nz) return bedrock(p,q);
    const a=u-i,b=v-j;
    return a+b<=1 ? levels[at(i,j)]*(1-a-b)+levels[at(i+1,j)]*a+levels[at(i,j+1)]*b :
      levels[at(i+1,j+1)]*(a+b-1)+levels[at(i+1,j)]*(1-b)+levels[at(i,j+1)]*(1-a);
  }
  const rock=new THREE.Color('#8c8770'), pale=new THREE.Color('#eee0bb'), wet=new THREE.Color('#cbb992');
  const grass=new THREE.Color('#819758'), green=new THREE.Color('#537749'), shade=new THREE.Color('#607847');
  const color=new THREE.Color();
  const tile=32;
  for(let j=0;j<nz;j+=tile) for(let i=0;i<nx;i+=tile) {
    const width=Math.min(tile,nx-i), depth=Math.min(tile,nz-j);
    const xyz=[], rgba=[], normals=[], uv=[], index=[];
    for(let b=0;b<=depth;b++) for(let a=0;a<=width;a++) {
      const u=i+a,v=j+b,px=x+u*step,pz=z+v*step,h=levels[at(u,v)];
      const dx=(levels[at(Math.min(nx,u+1),v)]-levels[at(Math.max(0,u-1),v)])/(2*step);
      const dz=(levels[at(u,Math.min(nz,v+1))]-levels[at(u,Math.max(0,v-1))])/(2*step);
      const size=Math.hypot(dx,1,dz), blend=.5+.26*Math.sin(px*.043+pz*.026)+.18*Math.cos(px*.062-pz*.052);
      const inland=smoothstep(2.1+1.8*smoothstep(pz,150,230),0,4);
      const growth=smoothstep(h,2.8+inland,5.8+inland)*(.67+.33*blend);
      const dry=smoothstep(h,1.1,3);
      color.copy(wet).lerp(pale,dry).lerp(grass,growth).lerp(green,growth*blend*.7);
      color.lerp(rock,smoothstep(size,1.08,1.63)*smoothstep(h,2.7,9));
      color.lerp(shade,growth*.18*smoothstep(blend,.22,.73));
      xyz.push(px,h,pz); rgba.push(color.r,color.g,color.b); normals.push(-dx/size,1/size,-dz/size); uv.push(px,pz);
      if(a<width&&b<depth) {
        const k=b*(width+1)+a,n=k+width+1;
        index.push(k,n,k+1,k+1,n,n+1);
      }
    }
    const geo=new THREE.BufferGeometry();
    geo.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3));
    geo.setAttribute('color',new THREE.Float32BufferAttribute(rgba,3));
    geo.setAttribute('normal',new THREE.Float32BufferAttribute(normals,3));
    geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
    geo.setIndex(index);
    put(geo,earth,'ground');
  }
  const drawWater=buildWater(group,bounds,levels,shoalMask,tide.crest);
  drawWater(tideLevel(),0);

  function onAltPath(pos, margin=.25) {
    const b=closestBranch(pos.x,pos.z,tide.half+margin);
    if(!b || b.d<8.8) return false;
    const s=closest(pos.x,pos.z,22);
    return !s||Math.abs((pos.x-s.pos.x)*s.right.x+(pos.z-s.pos.z)*s.right.z)>s.hw+.15;
  }
  function edgeInfo(pos,n=nearest(pos)) {
    const base=edgeFraction(Math.abs(n.lateral),n.sample.hw,n.sample.hw+.78);
    const b=closestBranch(pos.x,pos.z,tide.half+1.2);
    if(!b || b.d<8.8 || base.off<.05) return { ...base,runoff:false };
    const d=Math.hypot(pos.x-b.pos.x,pos.z-b.pos.z);
    const weight=(1-smoothstep(d,tide.half-1.4,tide.half+.8))*smoothstep(Math.abs(n.lateral)-n.sample.hw,0,2.1);
    const wet=smoothstep(tideLevel()-b.pos.y,-.06,.15);
    return { kerb:base.kerb*(1-weight),off:lerp(base.off,lerp(.10,1,wet),weight),runoff:false };
  }
  const guard = s => (s.pos.z < -238 && s.pos.x < 130) || (s.pos.x>349 && s.pos.z>55);
  const ray=new THREE.Raycaster();
  function castRay(origin,dir,far) {
    ray.set(origin,dir); ray.far=far;
    const hit=ray.intersectObjects(groundMeshes,false).find(h=>h.distance>.0001);
    if(!hit) return null;
    const normal=(hit.normal||hit.face.normal).clone().normalize();
    if(normal.dot(dir)>0) normal.negate();
    return { point:hit.point,normal,distance:hit.distance,surface:hit.object.userData.surface };
  }
  const racingLine=computeRacingLine(samples,i=>S(i).hw-1.7,length,{bank:samples.map(s=>s.bank)});
  group.updateMatrixWorld(true);
  return {
    data,group,length,width:data.width,samples:loop,sampleCount:count,S,sampleAt,indexAt,surf,roadYAt,nearest,heightAt,
    nearestRaw: pos=>nearest(pos).dist, groundMeshes,castRay,racingLine,
    lineY:(i,offset=0)=>roadYAt(S(i),racingLine.offset[wrap(i)]+offset),
    outline:loop.filter((_,i)=>i%7===0).map(s=>[s.pos.x,s.pos.z]),
    nearestWithin:(x,z,radius)=>closest(x,z,radius),
    halfWidthAt:i=>S(i).hw,kerbAt:()=>.78,kerbWidth:.78,railLimit:n=>guard(n.sample)&&n.lateral>=0?n.sample.hw+1.55:null,guard,
    edgeInfo,isOnRoad:(pos,n=nearest(pos))=>Math.abs(n.lateral)<=n.sample.hw+.78||onAltPath(pos),
    onAltPath,onShortcut:onAltPath,shortcutDist:pos=>closestBranch(pos.x,pos.z,20)?.pos.distanceTo(pos)??Infinity,
    // The timed branch is signed for drivers. The shared bot planner keeps using the paved race line.
    branch,shortcutLength, tideLevel,lowTide,setRaceClock,
    setBeachShadows(map,region) {
      beachShadow.palmShade.value=map;
      beachShadow.palmRegion.value.copy(region);
    },
    inSea:()=>false,isWaterT:()=>false,inSkyCorridor:()=>false,boostPadAt:()=>null,
    animate(time){ drawWater(tideLevel(),time); },
    skyPath:[],rings:[],waterRanges:[],buoys:[],fieldAt:()=>9,
    offroadColors:['#e4c898','#d0b881','#afa468'],apexColor:'#65d5c0',
    buildMs:Math.round(performance.now()-started),
  };
}
