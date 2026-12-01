import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { canvasTexture, seededRandom } from './glacierTrack.js';
import { reefTime } from './reefTrack.js';

const TAU = 2 * Math.PI;
const box = new THREE.BoxGeometry(1, 1, 1);
const make = (color, extra) => new THREE.MeshStandardMaterial({ color, roughness: .8, ...extra });

function district(root, track, t, offset, height, turn = 0) {
  const sample = track.sampleAt(t);
  const group = new THREE.Group();
  group.position.copy(track.surf(sample, offset, height));
  group.rotation.y = Math.atan2(sample.tan.x, sample.tan.z) + turn;
  root.add(group);
  return group;
}

function pieces(group, material) {
  const parts = [];
  return {
    add(shape, x, y, z, w, h, d, rx = 0, ry = 0, rz = 0) {
      const geo = shape.clone().scale(w, h, d).rotateX(rx).rotateY(ry).rotateZ(rz).translate(x, y, z);
      parts.push(geo);
    },
    finish() {
      group.add(new THREE.Mesh(mergeGeometries(parts), material));
      parts.forEach(part => part.dispose());
    },
  };
}

function freighter(root, track, floor) {
  const wreck = district(root, track, .258, -34, 3.1, -.50);
  wreck.name = 'Survey vessel wreck';
  wreck.rotation.z = -.23;
  wreck.rotation.x = .11;
  const steel = make('#536667',{side:THREE.DoubleSide, vertexColors:true, metalness:.38});
  steel.onBeforeCompile = shader => {
    shader.vertexShader = 'varying vec3 hullPos;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\nhullPos=position;');
    shader.fragmentShader = 'varying vec3 hullPos;\n' + shader.fragmentShader.replace(
      '#include <color_fragment>', `#include <color_fragment>
      float pattern = sin(hullPos.x*1.47+sin(hullPos.z*.34)*2.9) *
        cos(hullPos.z*.43+sin(hullPos.y*3.2)*1.2);
      float rust = smoothstep(.24,.7,pattern + .21*sin(hullPos.y*4.7+hullPos.z*2.1));
      float plates = smoothstep(.032,.087,fract((hullPos.z+1.7)/4.));
      diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.22,.096,.046),rust*.74) * (.66+.34*plates);`);
  };
  const sections = [[-29,3.7],[-26,5.7],[-19,6.5],[-9,6.65],[1,6.4],[8,6.15],
    [12,5.95],[18,4.95],[23,3.66],[27,2.12],[31,.09]];
  const cross = [[-1,.5],[-.93,-2],[-.66,-3.6],[-.33,-4.3],[.33,-4.3],
    [.66,-3.6],[.93,-2],[1,.5]];
  const jagged = [-2.6,1.5,2.1,-1.1,.9,2.6,-1.7,1.6];
  const shape = (row, i) => {
    const [z,w] = sections[row], [x,y] = cross[i];
    const disconnected = row===5 ? jagged[i] : row===6 ? jagged[7-i]*.8 : 0;
    return [x*w,y+(row>7?(row-7)*.4:0),z+disconnected];
  };
  const coords = [], colors = [];
  const gray = new THREE.Color('#b4bcc0'), red = new THREE.Color('#b27b62');
  for (let r=0;r<sections.length-1;r++) {
    if (r===5) continue;
    for (let i=0;i<cross.length-1;i++) {
      const col = i===0||i===cross.length-2 ? gray : red;
      const a=shape(r,i), b=shape(r,i+1), c=shape(r+1,i), d=shape(r+1,i+1);
      for (const point of [a,b,c,b,d,c]) { coords.push(...point); colors.push(col.r,col.g,col.b); }
    }
  }
  const hull = new THREE.BufferGeometry();
  hull.setAttribute('position', new THREE.Float32BufferAttribute(coords,3));
  hull.setAttribute('color', new THREE.Float32BufferAttribute(colors,3));
  hull.computeVertexNormals();
  wreck.add(new THREE.Mesh(hull,steel));

  const weathered = pieces(wreck,make('#607275',{metalness:.32,emissive:'#304248',emissiveIntensity:.37}));
  const dark = pieces(wreck,make('#293e41',{metalness:.48}));
  const glass = pieces(wreck,new THREE.MeshBasicMaterial({color:'#132c36'}));
  const pipe = new THREE.CylinderGeometry(1,1,1,7);
  const rib = new THREE.TorusGeometry(1,.036,5,15,Math.PI).rotateZ(Math.PI);
  for (const z of [-25,-20,-15,-10,-5,0,4,15,18,21,25]) {
    const w = z>15 ? 6-(z-15)*.35 : 6.2;
    weathered.add(rib,0,0,z,w,3.8,.8);
    dark.add(box,0,-.18,z,w*1.75,.38,.89);
  }
  weathered.add(box,0,.39,-14,11.9,.7,19.3);
  weathered.add(box,0,.53,20,7.4,.7,12.8,0,.10);
  dark.add(box,0,2.15,-16,8.5,2.8,8.9);
  weathered.add(box,0,4.03,-16.8,9.1,1.18,6.7,.06);
  weathered.add(box,0,5.16,-17.1,9.7,.24,7.4,.06);
  for (let i=0;i<6;i++) glass.add(box,(i-2.5)*1.44,4.21,-13.42,1.12,.59,.12);
  for (const side of [-1,1]) {
    for (const z of [-18.5,-16.7,-14.9]) glass.add(box,side*4.58,4.25,z,.10,.61,1.32);
    for (let i=0;i<8;i++) weathered.add(pipe,side*5.72,1.14,-26+i*3.9,.11,1.35,.11,0,0,side*.07);
    weathered.add(box,side*5.7,1.76,-12,.17,.16,28.1,0,0,side*.024);
  }
  dark.add(pipe,2.94,4.01,-21,.75,4.4,.75,0,0,-.10);
  weathered.add(pipe,-1,6.96,-17,.19,3.9,.19,0,0,.32);
  weathered.add(box,-1,7.36,-17.1,3.8,.12,.23,0,.33,.15);
  weathered.add(box,-2.7,4.4,-5,.45,7.4,.57,.19,0,-.20);
  weathered.add(box,-3.1,7.31,-.65,.29,.42,8.6,.58,-.06,.02);
  dark.add(pipe,-3.5,3.3,2.24,.076,4.5,.076,0,0,.14);
  weathered.add(box,-4.45,.14,3.8,.43,1.15,6.4,.15,-.06,-.33);
  weathered.add(box,3.96,-.03,9,.65,.43,4.9,-.32,.50,.15);
  weathered.finish(); dark.finish(); glass.finish();
  // The keel is resting on a rock shelf. Keep its supports outside the pressure glass.
  const shelf = district(root,track,.258,-34,0,-.50);
  shelf.updateMatrixWorld(true);
  const rock = new THREE.IcosahedronGeometry(1,1);
  const points = rock.attributes.position;
  for(let i=0;i<points.count;i++) {
    const x=points.getX(i), y=points.getY(i), z=points.getZ(i);
    const edge=1+.15*Math.sin(13*x+7*z)*Math.cos(19*y-z);
    points.setXYZ(i,x*edge,y*edge,z*edge);
  }
  rock.computeVertexNormals();
  const slope=pieces(shelf,make('#465b58'));
  const random=seededRandom(7602);
  for(const [x,z,w,h,d] of [[1,-21,12,13,12],[2,-3,10,12,15],[5,15,11,13,15],[-1,23,8,10,10]]) {
    const loc=shelf.localToWorld(new THREE.Vector3(x,0,z));
    const y=floor(loc.x,loc.z)-shelf.position.y;
    slope.add(rock,x,y+3,z,w,h,d,random()*.3,random()*TAU,random()*.4);
  }
  slope.finish(); rock.dispose();
  pipe.dispose(); rib.dispose();
}

function vents(root, track, floor) {
  const field = district(root, track, .641, -23, 0);
  field.name = 'Hydrothermal chimneys';
  field.updateMatrixWorld(true);
  const rand = seededRandom(7190);
  const mineral = make('#b7a898',{vertexColors:true,emissive:'#352e2b',emissiveIntensity:.30});
  const rock = pieces(field,mineral);
  const lips = pieces(field,make('#685748',{metalness:.12}));
  const rim = new THREE.TorusGeometry(1,.14,5,13).rotateX(Math.PI/2);
  const positions = [], seeds = [];
  function stack(x,z,r,h) {
    const world = field.localToWorld(new THREE.Vector3(x,0,z));
    const bottom = floor(world.x,world.z)-field.position.y-.3;
    const geo = new THREE.CylinderGeometry(.65,1,1,9,7,true);
    const pos = geo.attributes.position, colors = [];
    const shade = new THREE.Color(), charcoal = new THREE.Color('#3b4c50'), sulphur = new THREE.Color('#977b4d');
    for (let i=0;i<pos.count;i++) {
      const u=pos.getY(i)+.5, a=Math.atan2(pos.getX(i),pos.getZ(i));
      const swell=1.02+.14*Math.cos(a*5+u*20)+.13*Math.sin(u*29+Math.cos(a*3));
      pos.setXYZ(i,pos.getX(i)*swell+.29*u*u,u-.5+.012*Math.cos(a*3),pos.getZ(i)*swell-.21*u);
      shade.copy(charcoal).lerp(sulphur,.43*Math.pow(.5+.5*Math.sin(a*6+u*20),3)+.21*u);
      colors.push(shade.r,shade.g,shade.b);
    }
    geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
    geo.computeVertexNormals();
    rock.add(geo,x,bottom+h/2,z,r,h,r);
    lips.add(rim,x+.29*r,bottom+h-.16,z-.21*r,.67*r,.83,.67*r,.05,0,-.09);
    geo.dispose();
    for (let i=0;i<49;i++) {
      positions.push(x+.29*r,bottom+h,z-.21*r);
      seeds.push(rand(),rand(),.55+rand()*.70);
    }
  }
  stack(-2.3,-9,2.5,18.9); stack(4.6,1,3.1,16.7);
  stack(-2.1,9,2.9,21.1); stack(10,14,4.5,17.3); stack(2.1,-21,2.4,16.6);
  rock.finish(); lips.finish(); rim.dispose();
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geo.setAttribute('seed',new THREE.Float32BufferAttribute(seeds,3));
  const water = new THREE.ShaderMaterial({ uniforms:{reefTime}, transparent:true, depthWrite:false,
    vertexShader:`uniform float reefTime; attribute vec3 seed; varying float opacity; varying float twist;
      void main() {
        float s = fract(seed.x + reefTime*.105/seed.z);
        float theta = seed.y*6.283 + s*3.;
        vec3 p = position + vec3(7.*s*s+cos(theta)*s*3., s*26., sin(theta)*s*3.);
        vec4 view = modelViewMatrix * vec4(p,1.);
        opacity = .21*(1.-s)*(1.-s)*smoothstep(0.,.12,s)*exp(max(-4.,view.z*.003));
        twist = seed.y*17. + s*5.;
        gl_PointSize = clamp((1.35+5.*s)*470./max(1.,-view.z), 1., 150.);
        gl_Position = projectionMatrix * view;
      }`,
    fragmentShader:`varying float opacity; varying float twist;
      void main() {
        vec2 p=gl_PointCoord*2.-1.;
        float r=length(p);
        float drift=.83+.17*sin(atan(p.y,p.x)*4.+twist)*r;
        float alpha = opacity*(1.-smoothstep(.06,drift,r));
        gl_FragColor=vec4(mix(vec3(.095,.129,.14),vec3(.38,.44,.43),smoothstep(.28,.84,r)*.52),alpha);
      }`,
  });
  const cloud = new THREE.Points(geo,water);
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0,12,0),52);
  field.add(cloud);
}

function jellyfish(root, track) {
  const group = district(root,track,.938,-21.5,9);
  group.name = 'Moon jelly drift';
  const random = seededRandom(1804);
  const cap = new THREE.SphereGeometry(1,14,8,0,TAU,0,Math.PI*.58);
  const chamber = new THREE.SphereGeometry(1,8,5);
  const bellMaterial = new THREE.MeshBasicMaterial({color:'#a1b4d1',side:THREE.DoubleSide,
    transparent:true,opacity:.22,depthWrite:false});
  bellMaterial.onBeforeCompile = shader => {
    shader.vertexShader = 'varying vec3 bell;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\nbell=position;');
    shader.fragmentShader = 'varying vec3 bell;\n' + shader.fragmentShader.replace(
      '#include <color_fragment>', `#include <color_fragment>
      float spokes = pow(.5+.5*cos(atan(bell.z,bell.x)*18.),4.);
      float rim = 1.-smoothstep(-.20,.17,bell.y);
      diffuseColor.a *= .46 + .24*spokes + .48*rim;
      diffuseColor.rgb *= .74 + .24*rim;`);
  };
  const bells = new THREE.InstancedMesh(cap,bellMaterial,21);
  const organs = new THREE.InstancedMesh(chamber,new THREE.MeshBasicMaterial({color:'#c5a1aa',
    transparent:true,opacity:.48,depthWrite:false}),bells.count);
  const cells = Array.from({length:bells.count},(_,i)=>[i===0?3:(random()-.53)*22, random()*11-1,
    (random()-.53)*46, .36+random()*1.32, random()*TAU]);
  const segments = 7, filaments = 6;
  const lines = new THREE.BufferGeometry();
  const positions = new THREE.BufferAttribute(new Float32Array(cells.length*filaments*segments*6),3);
  positions.setUsage(THREE.DynamicDrawUsage);
  lines.setAttribute('position',positions);
  const tentacles = new THREE.LineSegments(lines,new THREE.LineBasicMaterial({color:'#a9a5c0',
    transparent:true,opacity:.31,depthWrite:false}));
  const bounds = new THREE.Sphere(new THREE.Vector3(0,5,0),36);
  bells.boundingSphere = organs.boundingSphere = lines.boundingSphere = bounds;
  group.add(bells,organs,tentacles);
  const item = new THREE.Object3D();
  function swim(time) {
    let vertex = 0;
    cells.forEach(([x,y,z,r,phase],i)=>{
      const beat = time*.77+phase;
      const spread = r*(.88+.15*Math.sin(beat));
      item.position.set(x+2.1*Math.cos(phase+time*.23), y+.65*Math.cos(beat)+1.9*Math.sin(time*.16+phase),
        z+2.65*Math.sin(phase+time*.14));
      item.scale.set(spread,r*(.57-.09*Math.sin(beat)),spread);
      item.updateMatrix(); bells.setMatrixAt(i,item.matrix);
      item.scale.set(r*.32,r*.20,r*.39);
      item.updateMatrix(); organs.setMatrixAt(i,item.matrix);
      for(let j=0;j<filaments;j++) {
        const a=j*TAU/filaments+phase;
        let px=item.position.x+spread*.60*Math.cos(a), py=item.position.y;
        let pz=item.position.z+spread*.60*Math.sin(a);
        for(let k=1;k<=segments;k++) {
          const f=k/segments;
          const nx=item.position.x+spread*(.60+.28*f)*Math.cos(a)+r*f*.45*Math.sin(beat-4*f+a);
          const ny=item.position.y-f*r*(1.74+.32*Math.sin(a));
          const nz=item.position.z+spread*(.60+.28*f)*Math.sin(a)+r*f*.38*Math.cos(beat-3*f);
          positions.setXYZ(vertex++,px,py,pz);
          positions.setXYZ(vertex++,nx,ny,nz);
          px=nx; py=ny; pz=nz;
        }
      }
    });
    bells.instanceMatrix.needsUpdate = organs.instanceMatrix.needsUpdate = positions.needsUpdate = true;
  }
  swim(0);
  return swim;
}

export function addLandmarks(root, track, floor) {
  freighter(root,track,floor);
  vents(root,track,floor);
  return jellyfish(root,track);
}

function stationTexture() {
  return canvasTexture(1024,256,(g,w,h)=>{
    const rand = seededRandom(298);
    g.fillStyle='#2d3939'; g.fillRect(0,0,w,h);
    for(let i=0;i<6;i++) {
      const x=13+i*169, top=20, width=157, height=213;
      const glow=g.createLinearGradient(x,top,x,top+height);
      glow.addColorStop(0,'#594537'); glow.addColorStop(.22,'#9b7957');
      glow.addColorStop(.72,'#564435'); glow.addColorStop(1,'#2d3939');
      g.fillStyle='#6f7b73'; g.fillRect(x-3,top-4,width+6,height+8);
      g.fillStyle='#141f26'; g.fillRect(x,top,width,height);
      g.fillStyle=glow; g.fillRect(x+6,top+8,width-12,height-16);
      g.fillStyle='#ddab71'; g.fillRect(x+24,top+21,95,4);
      g.fillStyle='#413d35'; g.fillRect(x+6,top+45,width-12,10);
      for(let k=0;k<5;k++) {
        const px=x+12+k*27, y=top+85+rand()*32;
        g.fillStyle=k%2?'#343a37':'#414240'; g.fillRect(px,y,23,height+top-y-14);
        g.fillStyle='#83725b'; g.fillRect(px+3,y+4,17,3);
        if (k===1 || k===3) {
          g.fillStyle='#263239'; g.fillRect(px+4,y+16,15,22);
          g.fillStyle=k===1?'#84adb0':'#bc8957'; g.fillRect(px+6,y+19,10,8);
        }
      }
      g.fillStyle='rgba(161,197,194,.12)';
      g.beginPath();g.moveTo(x+7,top+9);g.lineTo(x+74,top+9);g.lineTo(x+88,top+205);g.lineTo(x+56,top+205);g.fill();
      g.fillStyle='#283e43';g.fillRect(x+4,top+height-13,width-8,8);
      if(i%3===1) {g.fillStyle='rgba(17,41,47,.39)';g.fillRect(x+6,top+7,width-12,height-14);}
    }
  });
}

export function addStationWindows(root, track) {
  const windowWall = new THREE.Group();
  windowWall.name = 'Pressure station observation bays';
  root.add(windowWall);
  const material = new THREE.MeshBasicMaterial({map:stationTexture(),color:'#e7ded0'});
  for (const [t, distance, side] of [[.691,26,1],[.714,33,-1],[.745,41,1],[.790,40,1],[.818,45,-1],[.851,38,-1]]) {
    const middle = track.indexAt(t), span = Math.round(distance/track.length*track.sampleCount/2);
    const samples = track.spanList(middle-span,middle+span,2);
    const start = samples[0].dist, size = samples.at(-1).dist-start;
    const prev = windowWall.children.length;
    track.strip(samples,s=>[2.41,3.05,3.71,4.39,5.05].map(y=>[
      side*((s.hw+1.95)*Math.sqrt(1-((y-1.13)/8.65)**2)-.19), y,
    ]),material,{parent:windowWall,flip:side<0});
    for (const mesh of windowWall.children.slice(prev)) {
      const uv = mesh.geometry.attributes.uv;
      for(let i=0;i<uv.count;i++) uv.setXY(i,(uv.getY(i)-start)/size,uv.getX(i));
      uv.needsUpdate=true;
    }
  }
}
