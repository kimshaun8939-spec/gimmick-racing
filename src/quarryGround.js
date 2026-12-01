import * as THREE from 'three';
import { seededRandom } from './glacierTrack.js';

export function quarryGravelMaterial() {
  const loader = new THREE.TextureLoader();
  const load = name => {
    const texture = loader.load(new URL('./art/tex/gravel_floor_02/' + name + '.webp', import.meta.url).href);
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.anisotropy = 4;
    return texture;
  };
  const map = load('diff');
  map.colorSpace = THREE.SRGBColorSpace;
  const normalMap = load('nor_gl');
  normalMap.repeat.setScalar(1.9);
  const material = new THREE.MeshStandardMaterial({
    vertexColors: true, map, normalMap, normalScale: new THREE.Vector2(.27,.27), roughness: 1,
  });
  material.onBeforeCompile = shader => {
    shader.fragmentShader = `
      float groundDust(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3. - 2. * f);
        vec4 v = fract(sin(dot(i,vec2(19.7,73.1)) + vec4(0.,19.7,73.1,92.8)) * 29148.6);
        return mix(mix(v.x,v.y,f.x),mix(v.z,v.w,f.x),f.y);
      }
    ` + shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `
      vec2 p = vMapUv;
      vec2 skew = mat2(.84,-.54,.54,.84) * p;
      vec3 grit = texture2D(map, p * 1.9).rgb;
      vec3 gravel = texture2D(map, skew * .69 + .28).rgb;
      float dust = groundDust(p * .43) * .62 + groundDust(skew * .17 + 9.4) * .38;
      vec3 stones = mix(grit, gravel, .24 + .36 * dust);
      diffuseColor.rgb *= (.60 + stones * 1.28) * mix(.86, 1.10, dust);
    `);
  };
  material.customProgramCacheKey = () => 'quarry-ground-gravel';
  // Static batching clones the material when it combines ground tiles.
  material.clone = function () {
    const copy = THREE.MeshStandardMaterial.prototype.clone.call(this);
    copy.onBeforeCompile = this.onBeforeCompile;
    copy.customProgramCacheKey = this.customProgramCacheKey;
    copy.clone = this.clone;
    return copy;
  };
  return material;
}

export function addQuarryGroundDetail(track, root, openGround) {
  const rand = seededRandom(47319);
  const tint = new THREE.Color();
  const ruts = [], rutColors = [], water = [], waterUV = [];
  const piles = [], blocks = [];
  const PI = Math.PI;
  const turns = [
    [.327,1,14,37, .32], [.345,1,20,32,-.28], [.468,-1,17,39,-.42],
    [.483,-1,25,34,.19], [.160,-1,21,30,.14], [.605,-1,16,47,.26],
    [.708,-1,14,34,-.18], [.916,-1,16,30,.15],
  ];
  const mud = new THREE.Color('#716959'), pale = new THREE.Color('#b3a798');
  const vertex = (vertices, p, lift = .035) => vertices.push(p.x, track.heightAt(p.x,p.z) + lift, p.z);
  for (const [index,[t,side,setback,length,rotation]] of turns.entries()) {
    const sample = track.sampleAt(t);
    const center = track.surf(sample,side * (sample.hw + setback));
    const along = sample.tan.clone().applyAxisAngle(new THREE.Vector3(0,1,0), rotation);
    const across = new THREE.Vector3(-along.z,0,along.x);
    const at = (u,v) => center.clone().addScaledVector(along,u).addScaledVector(across,v);
    const rutCenter = u => 2.7 * Math.sin(u*.075 + index) + .003*u*u;

    const wheelbase = 1.02 + rand() * .47;
    const n = Math.ceil(length/1.5);
    for (const wheel of [-1,1]) for (let i = 0; i < n; i++) {
      const u = (i / n - .5)*length, v = u + length/n;
      const a = rutCenter(u) + wheel * wheelbase, b = rutCenter(v) + wheel * wheelbase;
      const width = .20 + rand()*.14;
      const path = [at(u,a-width),at(u,a+width),at(v,b-width),at(v,b+width)];
      if (!path.every(p => openGround(p.x,p.z,7))) continue;
      tint.copy(mud).lerp(pale, (i === 0 || i === n-1 ? .56 : .12) + rand()*.31);
      for (const q of [path[0],path[2],path[1],path[1],path[2],path[3]]) {
        vertex(ruts,q,.045);
        rutColors.push(tint.r,tint.g,tint.b);
      }
    }

    // Cut blocks sit ready for loading in occasional short, offset rows.
    if (index % 3 !== 1) {
      const row = wheelbase + 3.1 + rand()*2;
      for (let i = 0; i < 3 + index%3; i++) {
        const q = at(-8 + i * (2.4 + index*.15), row + (rand()-.5)*.82);
        if (!openGround(q.x,q.z,9)) continue;
        blocks.push({ q, yaw: Math.atan2(-along.z,along.x) + (rand()-.5)*.17,
          w: 1.9 + rand()*.69, h: .67 + rand()*.58, d: 1.25 + rand()*.71 });
      }
    }

    for (let group = 0; group < 2 + index%2; group++) {
      const mark = at((rand()-.5)*26, (group%2 ? -1 : 1)*(3.9 + rand()*4));
      for (let i = 0; i < 26; i++) {
        const a = rand() * 2 * PI, radius = rand() ** .73;
        const x = mark.x + Math.cos(a) * radius * (2.5 + index%3);
        const z = mark.z + Math.sin(a) * radius * (1.5 + index%2);
        if (!openGround(x,z,8)) continue;
        piles.push({ x, z, radius, size: .14 + rand()**1.9 * (.96 - radius*.45) });
      }
    }

    const q = at(index%2 ? 6.7 : -5.9, rutCenter(0) - 3.4);
    const r = 1.3 + rand() * 1.6, d = .63 + rand() * .72;
    const rim = Array.from({length: 15}, (_,j) => {
      const theta = j * 2 * PI / 15, k = .78 + rand() * .22;
      return q.clone().addScaledVector(along,Math.cos(theta)*r*k)
        .addScaledVector(across,Math.sin(theta)*d*k);
    });
    if (!rim.every(p => openGround(p.x,p.z,7.5))) continue;
    for (let j = 0; j < rim.length; j++) {
      vertex(water,q,.065); waterUV.push(0,0);
      for (const k of [(j+1)%rim.length,j]) {
        vertex(water,rim[k],.05);
        const theta = k * 2 * PI / rim.length;
        waterUV.push(Math.cos(theta),Math.sin(theta));
      }
    }
  }

  function groundMesh(positions, attribute, data, size, material, name) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
    geo.setAttribute(attribute,new THREE.Float32BufferAttribute(data,size));
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo,material);
    mesh.name = name;
    mesh.receiveShadow = true;
    root.add(mesh);
  }
  groundMesh(ruts,'color',rutColors,3,new THREE.MeshStandardMaterial({
    vertexColors: true, side: THREE.DoubleSide, roughness: 1,
  }), 'quarryHaulTyreMarks');
  groundMesh(water,'uv',waterUV,2,new THREE.ShaderMaterial({
    side: THREE.DoubleSide, fog: true, uniforms: THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
    vertexShader: `
      varying vec2 puddleUV;
      #include <fog_pars_vertex>
      void main() {
        puddleUV = uv;
        vec4 mvPosition = modelViewMatrix * vec4(position,1.);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `
      varying vec2 puddleUV;
      #include <fog_pars_fragment>
      void main() {
        float rim = smoothstep(.57,1.,length(puddleUV));
        float glint = .50 + .50*sin(puddleUV.y*5.1+puddleUV.x*1.17);
        vec3 wet = mix(vec3(.131,.176,.188),vec3(.254,.322,.336),glint);
        gl_FragColor = vec4(mix(wet, vec3(.177,.142,.105),rim*.92),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  }), 'quarryRainPuddles');

  const piece = new THREE.Object3D();
  const stone = new THREE.MeshStandardMaterial({roughness: .96, flatShading: true});
  const heaps = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1,0),stone,piles.length);
  for (const [i,{x,z,radius,size}] of piles.entries()) {
    piece.position.set(x,track.heightAt(x,z) + size*.23 + (1-radius)**2*.51,z);
    piece.rotation.set(rand()*PI,rand()*PI,rand()*PI);
    piece.scale.set(size*(1.12+rand()*.68),size*.64,size);
    piece.updateMatrix();
    heaps.setMatrixAt(i,piece.matrix);
    heaps.setColorAt(i,tint.set(i%4 === 0 ? '#a0a49b' : '#c3baaa').multiplyScalar(.88+rand()*.24));
  }
  const stock = new THREE.InstancedMesh(new THREE.BoxGeometry(),stone,blocks.length);
  for (const [i,{q,yaw,w,h,d}] of blocks.entries()) {
    piece.position.set(q.x,track.heightAt(q.x,q.z) + h*.39,q.z);
    piece.rotation.set((rand()-.5)*.05,yaw,(rand()-.5)*.055);
    piece.scale.set(w,h,d);
    piece.updateMatrix();
    stock.setMatrixAt(i,piece.matrix);
    stock.setColorAt(i,tint.set('#d5d0c0').multiplyScalar(.84+rand()*.19));
  }
  for (const mesh of [heaps,stock]) {
    mesh.receiveShadow = true;
    mesh.castShadow = true;
    root.add(mesh);
  }
}
