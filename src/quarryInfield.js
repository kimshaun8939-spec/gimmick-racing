import * as THREE from 'three';
import { seededRandom } from './glacierTrack.js';

// The processing yard and the dispatch yard lie on opposite sides of the inlet.
const haulRoutes = [
  [[-175,92],[-154,119],[-151,160],[-131,190],[-90,204],[-42,194],[-7,177],[22,174]],
  [[-128,189],[-123,216],[-92,229],[-52,222],[-21,230],[-7,255],[-29,271]],
  [[246,30],[245,52],[240,71],[235,91],[218,105],[193,105]],
  [[-153,122],[-139,112],[-116,104],[-95,86],[-79,73],[-69,76],[-66,90]],
];

export function addQuarryInfield(track, root, openGround) {
  const random = seededRandom(69413);
  const tint = new THREE.Color();
  const earth = { positions: [], colors: [], uv: [] };
  const sheets = { positions: [], uv: [] };
  const boxes = [], wheels = [];
  const part = new THREE.Object3D();
  const heights = new Map(), clearances = new Map();
  function ground(x, z) {
    const key = `${x},${z}`;
    if (!heights.has(key)) heights.set(key, track.heightAt(x, z));
    return heights.get(key);
  }
  function clear(x, z) {
    const key = `${x},${z}`;
    if (!clearances.has(key)) clearances.set(key, openGround(x,z,11));
    return clearances.get(key);
  }

  function earthPoint(x, z, lift, color, alpha) {
    earth.positions.push(x, ground(x, z) + lift, z);
    earth.colors.push(color.r, color.g, color.b, alpha);
    earth.uv.push(x / 7, z / 7);
  }

  function pad(x, z, w, d, yaw, color) {
    const cs = Math.cos(yaw), sn = Math.sin(yaw);
    const tones = Array.from({ length: 32 }, () => .73 + random() * .26);
    const at = (r, i) => {
      const angle = i * Math.PI / 16;
      const reach = (1 + .05 * Math.sin(angle * 3) + .06 * Math.cos(angle * 7)) * r;
      const u = Math.cos(angle) * w * reach, v = Math.sin(angle) * d * reach;
      return [x + u * cs - v * sn, z + u * sn + v * cs];
    };
    const rings = 9;
    for (let ring = 0; ring < rings; ring++) for (let j = 0; j < 32; j++) {
      const a = ring / rings, b = (ring + 1) / rings;
      const vertices = [[a,j],[a,j+1],[b,j],[b,j],[a,j+1],[b,j+1]];
      if (!vertices.every(([r,i]) => clear(...at(r,i)))) continue;
      for (const [r,i] of vertices) {
        tint.set(color).multiplyScalar(.90 + .16 * tones[i % 32]);
        earthPoint(...at(r,i), .13, tint, (1 - THREE.MathUtils.smoothstep(r, .51, 1)) * .84);
      }
    }
  }

  pad(-128,158,49,34,.22,'#b2a58c');
  pad(-45,200,64,38,-.14,'#b8aa94');
  pad(-65,252,57,29,.13,'#949080');
  pad(237,69,32,35,.16,'#bbb3a1');
  pad(-109,76,48,24,-.16,'#aaa091');
  pad(-21,139,21,13,.13,'#b8ad99');

  for (const [route, points] of haulRoutes.entries()) {
    const path = new THREE.CatmullRomCurve3(points.map(([x,z]) => new THREE.Vector3(x,0,z)));
    const count = Math.ceil(path.getLength() / 2.8);
    const profile = [-5.9,-4.4,-2.21,-1.71,-1.28,0,1.28,1.71,2.21,4.4,5.9];
    const row = i => {
      const t = i / count, p = path.getPointAt(t), tangent = path.getTangentAt(t);
      const spread = 1 + .1 * Math.sin(i * .23 + route * 2);
      const ends = Math.min(1, i / 5, (count - i) / 5);
      return profile.map((d,j) => {
        const edge = Math.abs(d) > 4;
        const wheel = j === 3 || j === 7;
        const fade = ends * (Math.abs(d) > 5 ? 0 : edge ? .39 : .90);
        const color = new THREE.Color(wheel ? '#887861' : edge ? '#a99a83' : '#c5b398');
        color.multiplyScalar(.95 + .09 * Math.sin(i * .72 + j));
        return [p.x - tangent.z * d * spread, p.z + tangent.x * d * spread, color, fade];
      });
    };
    let before = row(0);
    for (let i = 1; i <= count; i++) {
      const after = row(i);
      for (let j = 0; j < profile.length - 1; j++) {
        const a = before[j], b = before[j+1], c = after[j], d = after[j+1];
        if (![a,b,c,d].every(([x,z]) => clear(x,z))) continue;
        for (const [x,z,color,alpha] of [a,b,c,b,d,c]) earthPoint(x,z,.22,color,alpha);
      }
      before = after;
    }
  }

  function placement(x, z, yaw) {
    const c = Math.cos(yaw), s = Math.sin(yaw);
    const y = ground(x,z);
    return {
      x, z, y, yaw,
      at: (u,v) => [x + c*u + s*v, z - s*u + c*v],
    };
  }

  function piece(site, u, y, v, w, h, d, color, { tilt = 0, wheel = false } = {}) {
    const [x,z] = site.at(u,v);
    // Include the corners of the bounding footprint in the safety margin.
    if (!openGround(x,z, 5 + Math.hypot(w,d) / 2)) return;
    part.position.set(x,y,z);
    part.rotation.set(0,site.yaw,wheel ? Math.PI/2 : tilt,'YXZ');
    part.scale.set(w,h,d);
    part.updateMatrix();
    (wheel ? wheels : boxes).push({ matrix: part.matrix.clone(), color: new THREE.Color(color) });
  }

  function stockyard(x, z, yaw, rows, columns) {
    const site = placement(x,z,yaw);
    const shades = ['#f2e9d7','#dcd5c6','#e5dfd2','#c9c8ba'];
    for (let row = 0; row < rows; row++) for (let col = 0; col < columns; col++) {
      if (random() < .09) continue;
      const u = (col - (columns-1)/2) * 4.5 + (random()-.5)*.34;
      const v = (row - (rows-1)/2) * 6.8 + (random()-.5)*.38;
      const w = 2.65 + random() * .72, h = 1.14 + random() * .49, d = 1.57 + random() * .48;
      const y = ground(...site.at(u,v));
      const color = shades[Math.floor(random()*shades.length)];
      for (const offset of [-.81,.84]) piece(site,u+offset,y+.075,v,.18,.22,d+.23,'#595248');
      piece(site,u,y+h/2+.08,v,w,h,d,color);
      if (random() < .35) {
        for (const offset of [-.76,.76]) piece(site,u+offset,y+h+.13,v,.16,.10,d,'#625b4e');
        piece(site,u+.1,y+h*1.36+.15,v+.06,w*.91,h*.72,d*.89,shades[(row+col+2)%shades.length]);
      }
    }
  }

  stockyard(-124,154,-.22,4,10);
  stockyard(-55,249,.15,3,13);
  stockyard(239,81,-1.28,3,5);
  stockyard(-122,75,.11,2,8);

  function building(x, z, yaw, w, d, h, siding, shop) {
    const site = placement(x,z,yaw);
    const low = Math.min(...[-1,1].flatMap(a => [-1,1].map(b => ground(...site.at(a*w/2,b*d/2)))));
    const floor = .22 + site.y;
    const base = Math.min(low-.24,floor-.48);
    piece(site,0,(floor+base)/2,0,w+.28,floor-base,d+.28,'#8d867a');
    piece(site,0,floor+h/2,0,w,h,d,siding);
    const roof = '#555a58', steel = '#454d49';
    for (const side of [-1,1]) {
      piece(site,side*w*.257,floor+h+.32,0,w*.55,.18,d+1.06,roof,{tilt:-side*.113});
      piece(site,side*(w*.5-.10),floor+h-.08,0,.22,.17,d+1.14,steel);
      for (let u = -w/2+.49; u < w/2; u+=1.04) {
        piece(site,u,floor+h*.53,side*(d/2+.027),.036,h*.94,.055,shop?'#7f8072':'#a19d8b');
      }
    }
    const front = d/2;
    if (shop) {
      for (const u of [-w*.255,w*.255]) {
        piece(site,u,floor+1.83,front+.063,w*.34,3.66,.09,'#3d4542');
        for (let y = .26; y < 3.61; y += .29) piece(site,u,floor+y,front+.12,w*.327,.17,.10,'#565a50');
      }
    } else {
      piece(site,w*.29,floor+1.11,front+.067,1.10,2.22,.12,'#58635b');
      for (const u of [-w*.31,-w*.10,w*.09]) {
        piece(site,u,floor+1.84,front+.075,1.48,1.20,.12,'#5b6159');
        piece(site,u,floor+1.85,front+.15,1.29,.94,.056,'#536970');
        piece(site,u,floor+1.85,front+.184,.055,.94,.048,'#a2a197');
      }
      piece(site,-w*.33,floor+h+.65,-d*.29,1.0,.80,1.06,'#696e65');
      piece(site,-w*.33,floor+h+1.08,-d*.29,1.11,.13,1.16,steel);
    }
    piece(site,0,floor+.04,front+1.16,w+.19,.15,2.35,'#a7a293');
  }

  building(-52,177,3.12,16.8,10.7,4.95,'#919389',true);
  building(-21,137,2.57,9.5,5.25,3.05,'#c0bca9',false);
  building(235,53,-1.37,8.5,4.7,3.0,'#b8b3a2',false);

  const loadingBay = placement(-91,67,.11);
  const steel = '#66665b';
  for (const u of [-4.8,4.8]) for (const v of [-2.8,2.8]) {
    const base = ground(...loadingBay.at(u,v));
    const top = loadingBay.y + 4.65;
    piece(loadingBay,u,base+.12,v,.77,.38,.77,'#a59c8b');
    piece(loadingBay,u,(top+base)/2,v,.25,top-base,.28,steel);
  }
  for (const v of [-2.8,2.8]) piece(loadingBay,0,loadingBay.y+4.79,v,10.2,.28,.35,steel);
  piece(loadingBay,0,loadingBay.y+5.06,0,10.5,.16,6.15,'#6e7066');
  for (const u of [-3.6,-1.8,0,1.8,3.6]) {
    piece(loadingBay,u,loadingBay.y+5.16,0,.07,.05,6.19,'#868678');
  }

  function carrier(x, z, yaw, loaded) {
    const site = placement(x,z,yaw), y = site.y;
    const chassis = '#444642', cab = '#8c7250';
    piece(site,0,y+.88,0,2.50,.49,6.55,chassis);
    piece(site,0,y+1.44,-1.31,2.61,.20,4.12,'#635e50');
    piece(site,0,y+1.78,2.11,2.37,1.23,1.91,cab);
    piece(site,0,y+2.75,2.07,2.34,.73,1.81,'#9f8961');
    piece(site,0,y+2.73,2.99,1.97,.54,.082,'#405358');
    piece(site,0,y+1.45,3.09,2.17,.28,.18,'#524f45');
    if (loaded) piece(site,0,y+2.13,-1.24,2.15,1.23,2.87,'#ded6c3');
    for (const side of [-1,1]) {
      piece(site,side*1.18,y+2.73,2.33,.068,.51,.88,'#4a5d60');
      piece(site,side*1.12,y+1.72,-1.30,.16,.34,4.02,'#756950');
      for (const u of [-2.48,-1.22,2.13]) {
        piece(site,side*1.19,y+.58,u,.62,.40,.62,'#393a36',{wheel:true});
        piece(site,side*1.405,y+.58,u,.28,.08,.28,'#7a776a',{wheel:true});
      }
    }
  }

  carrier(-149,166,.47,true);
  carrier(-43,191,1.56,false);
  carrier(-84,229,1.53,true);
  carrier(238,65,2.98,true);
  carrier(-84,76,1.18,false);

  function pools(x, z, w, d, yaw) {
    const site = placement(x,z,yaw);
    const rim = Array.from({length:28}, (_,i) => .81 + .19 * Math.sin(i*.72)**2);
    const steps = 6;
    function point(r,i) {
      i %= rim.length;
      const angle = i * Math.PI * 2 / rim.length;
      const u = Math.cos(angle) * r, v = Math.sin(angle) * r;
      const [x,z] = site.at(u*w*rim[i],v*d*rim[i]);
      return [x,z,u,v];
    }
    for (let j = 0; j < steps; j++) for (let i = 0; i < rim.length; i++) {
      const a = point(j/steps,i), b = point(j/steps,i+1);
      const c = point((j+1)/steps,i), d = point((j+1)/steps,i+1);
      if (![a,b,c,d].every(([x,z]) => clear(x,z))) continue;
      for (const [x,z,u,v] of [a,b,c,b,d,c]) {
        sheets.positions.push(x,ground(x,z)+.25,z);
        sheets.uv.push(u,v);
      }
    }
  }
  pools(-112,241,13,6.1,.55);
  pools(-105,251,7.9,3.3,.52);
  pools(-98,239,3.9,1.9,.12);
  pools(216,101,6.2,2.9,-.21);

  function addMesh(data, material, name) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(data.positions,3));
    geometry.setAttribute('uv',new THREE.Float32BufferAttribute(data.uv,2));
    if (data.colors) geometry.setAttribute('color',new THREE.Float32BufferAttribute(data.colors,4));
    geometry.computeVertexNormals();
    const mesh = new THREE.Mesh(geometry,material);
    mesh.name = name;
    mesh.receiveShadow = true;
    root.add(mesh);
  }

  const gravel = track.groundMeshes.find(mesh => mesh.userData.surface === 'ground' && mesh.material.map)?.material.map;
  const dust = new THREE.MeshStandardMaterial({ map: gravel, vertexColors: true,
    roughness: 1, side: THREE.DoubleSide, transparent: true, depthWrite: false, forceSinglePass: true });
  dust.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `
      #ifdef USE_MAP
        vec3 stone = texture2D(map,vMapUv).rgb;
        diffuseColor.rgb *= .76 + stone*.82;
      #endif
    `);
  };
  addMesh(earth,dust,'quarryInfieldHaulRoads');

  const water = new THREE.ShaderMaterial({
    side: THREE.DoubleSide, fog: true, uniforms: THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
    vertexShader: `varying vec2 pool;
      #include <fog_pars_vertex>
      void main() {
        pool = uv;
        vec4 mvPosition = modelViewMatrix * vec4(position,1.);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `varying vec2 pool;
      #include <fog_pars_fragment>
      void main() {
        float bank = smoothstep(.70,.99,length(pool));
        float ripples = .5+.5*sin(pool.y*64.+pool.x*21.+sin(pool.x*16.));
        float glint = smoothstep(.44,.96,1.-length(pool+vec2(.27,-.36)))*.37;
        vec3 water = mix(vec3(.123,.162,.156),vec3(.294,.368,.364),.16+ripples*.15+glint);
        gl_FragColor = vec4(mix(water,vec3(.197,.165,.128),bank),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
  addMesh(sheets,water,'quarryInfieldSettlingPools');

  const equipment = new THREE.MeshStandardMaterial({roughness:.87});
  for (const [name,parts,geometry] of [
    ['quarryInfieldBuildingsAndStone',boxes,new THREE.BoxGeometry()],
    ['quarryInfieldTruckWheels',wheels,new THREE.CylinderGeometry(1,1,1,12)],
  ]) {
    const mesh = new THREE.InstancedMesh(geometry,equipment,parts.length);
    mesh.name = name;
    parts.forEach(({matrix,color},i) => { mesh.setMatrixAt(i,matrix); mesh.setColorAt(i,color); });
    mesh.castShadow = mesh.receiveShadow = true;
    root.add(mesh);
  }
}
