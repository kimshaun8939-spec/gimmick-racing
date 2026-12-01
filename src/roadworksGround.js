import * as THREE from 'three';

const { lerp, smoothstep } = THREE.MathUtils;
export function earthHeight(x, z, near) {
  const low = -0.57 + .47 * Math.sin(x * .011 + z * .015) + .38 * Math.cos(z * .017 - x * .024);
  const berm = 4.2 * Math.exp(-(((x - 190) / 170) ** 2 + ((z + 140) / 115) ** 2)) +
    5.6 * Math.exp(-(((x + 570) / 154) ** 2 + ((z + 15) / 265) ** 2)) +
    7 * Math.exp(-(((x - 650) / 210) ** 2 + ((z + 176) / 330) ** 2));
  if (!near) return low + berm;
  const roadFill = near.sample.viaduct ? -.51 : Math.max(-.51, near.sample.pos.y - 1.04);
  return lerp(roadFill, low + berm, smoothstep(near.dist - near.sample.hw, 3.4, 31));
}

const noise = `
  float hash(vec2 p) { vec3 h=fract(vec3(p.xyx)*.1031); h+=dot(h,h.yzx+33.33); return fract((h.x+h.y)*h.z); }
  float field(vec2 p) {
    vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
    return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
  }
`;
const finishes = {
  asphalt: `
    vec2 rotated=mat2(.8,.6,-.6,.8)*p;
    float footprint=max(length(dFdx(p)),length(dFdy(p)));
    float stones=(field(rotated*85.)-.5)*(1.-smoothstep(.004,.024,footprint));
    float aggregate=(field(p*33.)-.5)*(1.-smoothstep(.012,.057,footprint));
    float screed=field(vec2(workUV.x*47.,workUV.y*.28))-.5;
    float tint=field(rotated*.43)-.5;
    vec3 tar=vec3(.035,.040,.045)*(1.+stones*.27+aggregate*.16+screed*.06+tint*.085);
    float temporary=step(paving.x,workUV.y)*step(workUV.y,paving.y);
    float tire=abs(workUV.x-.5)-.145;
    tar*=1.-.12*exp(-420.*tire*tire)*broad;
    float lineX=mix(.5,.46,temporary);
    float u=abs(workUV.x-lineX);
    float v=abs(fract(workUV.y/mix(15.,11.,temporary))-.5);
    float au=max(.0001,fwidth(u)),av=max(.0001,fwidth(v));
    float line=(1.-smoothstep(.005-au,.005+au,u))*
      (1.-smoothstep(.25-av,.25+av,v));
    vec3 paint=mix(vec3(.58,.60,.55),vec3(.72,.49,.078),temporary);
    diffuseColor.rgb=mix(tar,paint*(.94+aggregate*.08),line);`,
  deck: `
    float s=fract(workUV.y/25.);
    float joint=(1.-smoothstep(.006,.024,min(s,1.-s)));
    vec2 rut=(vec2(workUV.x)-vec2(.275,.73))*14.;
    float laneDirt=exp(-rut.x*rut.x)+exp(-rut.y*rut.y);
    float seam=1.-smoothstep(.002,.005,abs(workUV.x-.5));
    float dash=step(.54,fract(workUV.y/15.));
    vec3 layer=mix(vec3(.114,.120,.112),vec3(.180,.168,.147),broad);
    layer*=(.92+.19*fine)*(1.-laneDirt*.30-joint*.72-seam*.18);
    diffuseColor.rgb=mix(layer,vec3(.60,.60,.54),seam*dash);
  `,
  shoulder: `
    vec3 stone=mix(vec3(.16,.158,.141),vec3(.30,.258,.192),broad);
    float seam=smoothstep(.93,.99,fract(workUV.y/8.));
    diffuseColor.rgb=stone*(.66+.40*fine)*(1.-seam*.31);`,
  concrete: `
    float bolt=step(.91,field(p*.22));
    float panel=smoothstep(.91,.996,fract(workUV.y/4.+.01));
    vec3 stone=mix(vec3(.33,.326,.302),vec3(.46,.432,.381),broad);
    diffuseColor.rgb=stone*(.84+.26*fine)*(1.-.32*panel-.18*bolt);`,
  earth: `
    float cover=field(p*.015+17.4)*.66+field(p*.074)*.34;
    vec3 dry=mix(vec3(.211,.151,.091),vec3(.38,.287,.184),broad);
    float salt=smoothstep(.57,.71,field(p*.043+82.5))*smoothstep(.43,.62,field(p*.23));
    dry=mix(dry,vec3(.39,.36,.30),salt*.74);
    vec3 weeds=mix(vec3(.102,.151,.068),vec3(.223,.261,.125),field(p*.19));
    float foliage=smoothstep(.41,.76,cover);
    float bare=smoothstep(.57,.67,field(p*.004+31.));
    diffuseColor.rgb=mix(dry,weeds,foliage*(1.-bare*.74))*(.77+.47*fine);`,
};
export function workMaterial(kind, underMeters = -1000, paving = new THREE.Vector2(-1, -1)) {
  if (kind === 'edge') return new THREE.MeshBasicMaterial({ color: '#d7d2b9' });
  if (kind === 'hatch') {
    const material = new THREE.MeshBasicMaterial({ color: '#d4ab66', alphaTest: .5 });
    material.onBeforeCompile = shader => {
      shader.vertexShader = 'varying vec2 roadHatch;\n' + shader.vertexShader.replace(
        '#include <begin_vertex>', '#include <begin_vertex>\nroadHatch=uv;');
      shader.fragmentShader = 'varying vec2 roadHatch;\n' + shader.fragmentShader.replace(
        '#include <alphatest_fragment>', `
          float stripe=fract(roadHatch.y/4.8+roadHatch.x*.38);
          if (stripe > .18 && roadHatch.x > .10 && roadHatch.x < .90) discard;
          #include <alphatest_fragment>
        `);
    };
    material.customProgramCacheKey = () => 'roadworks:hatch';
    return material;
  }
  if (kind === 'workEdge') return new THREE.MeshBasicMaterial({ color: '#efb637' });
  if (kind === 'checkered') {
    const canvas = document.createElement('canvas');
    canvas.width = 256; canvas.height = 32;
    const ctx = canvas.getContext('2d');
    for (let x = 0; x < 16; x++) for (let y = 0; y < 2; y++) {
      ctx.fillStyle = (x + y) % 2 ? '#252a2a' : '#e7e4d6';
      ctx.fillRect(x * 16, y * 16, 16, 16);
    }
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    return new THREE.MeshBasicMaterial({ map });
  }
  const material = new THREE.MeshStandardMaterial({ roughness: .97 });
  material.onBeforeCompile = shader => {
    shader.uniforms.underMeters = { value: underMeters };
    shader.uniforms.paving = { value: paving };
    shader.vertexShader = 'varying vec3 workP; varying vec2 workUV;\n' +
      shader.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\nworkP=(modelMatrix*vec4(position,1.)).xyz; workUV=uv;');
    shader.fragmentShader = 'varying vec3 workP; varying vec2 workUV; uniform float underMeters; uniform vec2 paving;\n' + noise +
      shader.fragmentShader.replace('#include <color_fragment>', `
        #include <color_fragment>
        vec2 p=workP.xz;
        float broad=.71*field(p*.031)+.29*field(p*.145);
        float fine=mix(field(p*15.),.5,smoothstep(.014,.09,length(fwidth(p))));
        ${finishes[kind]}
        float beneath=workUV.y-underMeters;
        float bridgeShade=smoothstep(-20.,-15.,beneath)*(1.-smoothstep(10.,15.,beneath));
        diffuseColor.rgb*=mix(vec3(1.),vec3(.48,.53,.59),bridgeShade);
      `);
  };
  material.customProgramCacheKey = () => 'roadworks:' + kind;
  return material;
}

export function buildEarth(group, heightAt) {
  const material = workMaterial('earth');
  const base = new THREE.Mesh(new THREE.PlaneGeometry(4400, 4400), material);
  base.rotation.x = -Math.PI / 2;
  base.position.y = -1.51;
  base.userData.noBatch = true;
  group.add(base);
  const meshes = [];
  const startX = -775, startZ = -595, step = 10, tile = 19, nx = 160, nz = 132;
  const stride = nx + 1;
  const heights = new Float32Array(stride * (nz + 1));
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
    const border = Math.min(j, i, nz - j, nx - i);
    heights[j * stride + i] = lerp(-1.48, heightAt(startX + i * step, startZ + j * step), smoothstep(border, 0, 8));
  }
  for (let a = 0; a < nx; a += tile) for (let b = 0; b < nz; b += tile) {
    const w = Math.min(tile, nx - a), h = Math.min(tile, nz - b);
    const positions = [], normals = [], uv = [], indices = [];
    for (let v = 0; v <= h; v++) for (let u = 0; u <= w; u++) {
      const i = a + u, j = b + v, at = j * stride + i;
      const sx = heights[i ? at - 1 : at] - heights[i < nx ? at + 1 : at];
      const sz = heights[j ? at - stride : at] - heights[j < nz ? at + stride : at];
      const l = Math.hypot(sx, 2 * step, sz);
      positions.push(startX + i * step, heights[at], startZ + j * step);
      normals.push(sx / l, 2 * step / l, sz / l);
      uv.push(i / nx, j / nz);
      if (v < h && u < w) {
        const k = v * (w + 1) + u, n = k + w + 1;
        indices.push(k, n, k + 1, k + 1, n, n + 1);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(indices);
    const mesh = new THREE.Mesh(geo, material);
    mesh.receiveShadow = true;
    mesh.userData.noBatch = true;
    if (a * step + startX < 522 && (a + w) * step + startX > -475 &&
        b * step + startZ < 351 && (b + h) * step + startZ > -301) {
      mesh.userData.surface = 'ground';
      meshes.push(mesh);
    }
    group.add(mesh);
  }
  return meshes;
}
