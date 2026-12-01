import * as THREE from 'three';

const hash = `
float castleHash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * .1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
float castleNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3. - 2. * f);
  return mix(mix(castleHash(i), castleHash(i+vec2(1,0)), f.x),
    mix(castleHash(i+vec2(0,1)), castleHash(i+1.), f.x), f.y);
}`;

function surface(name, color, fragment, world = false, vertexColors = false, ribbonUV = false) {
  const mat = new THREE.MeshStandardMaterial({ color, roughness:.94, vertexColors });
  mat.customProgramCacheKey = () => `castle-${name}`;
  mat.onBeforeCompile = shader => {
    const varyings=`varying vec3 castleP; varying vec3 castleN; ${ribbonUV?'varying vec2 castleUV;':''}\n`;
    shader.vertexShader = varyings + shader.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      vec4 cp = vec4(position,1.);
      vec3 cn = normal;
      #ifdef USE_INSTANCING
      cp = instanceMatrix * cp;
      cn = mat3(instanceMatrix) * cn;
      #endif
      castleP = ${world ? '(modelMatrix * cp).xyz' : 'position'};
      castleN = normalize(${world ? 'mat3(modelMatrix) * cn' : 'normal'});
      ${ribbonUV?'castleUV = uv;':''}
    `);
    shader.fragmentShader = `${varyings}${hash}\n` + shader.fragmentShader.replace('#include <color_fragment>', `
      #include <color_fragment>
      { ${fragment} }
    `);
  };
  return mat;
}

const masonry = `
  vec2 q = p + (castleNoise(p*3.1)-.5)*.047;
  float row = floor(q.y);
  q.x = q.x*mix(.86,1.12,castleHash(vec2(row,6.))) + mod(row,2.)*.5 + .28 * castleHash(vec2(row,16.));
  vec2 cell = floor(q), f = fract(q);
  float random = castleHash(cell);
  float d = min(min(f.x, 1.-f.x), min(f.y,1.-f.y));
  float aa = max(.007,length(fwidth(q))*.61);
  float joint = 1.-smoothstep(.022-aa,.030+aa,d);
  float detail = 1.-smoothstep(.2,.67,aa);
  float bevel = smoothstep(.022,.087,d);
  float chips = castleNoise(q*14.)-.5;
  float grit = castleNoise(q*41.)-.5;
  float face = .91 + .32*(random-.5) + .19*(castleNoise(p*.24)-.5)
    + detail*(.20*chips + .12*grit + .07*bevel);
  diffuseColor.rgb *= mix(face,.66,joint * detail);
`;
export const roadMaterial = () => surface('worn-setts','#77736b',`
  vec2 road = castleP.xz;
  float repairs = castleNoise(road*.16), dust = castleNoise(road*1.3);
  vec2 wobble = vec2(castleNoise(road*1.36),castleNoise(road*1.49+73.))-.5;
  vec2 p = mat2(.947,.321,-.321,.947) * road * vec2(2.33,2.72) + wobble*.53;
  float px = max(.014,length(fwidth(p))*.55);
  float detail = 1.-smoothstep(.10,.38,px);
  vec2 base = floor(p), f = fract(p);
  float first=9., second=9., tone=.5;
  if(detail>.005){
    for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
      vec2 o=vec2(float(x),float(y)), cell=base+o;
      vec2 seed=vec2(castleHash(cell),castleHash(cell+97.));
      vec2 d=o+.5+(seed-.5)*.86-f;
      float r=dot(d,d);
      if(r<first){second=first;first=r;tone=castleHash(cell+149.);}
      else second=min(second,r);
    }
  }
  float joint = 1.-smoothstep(max(0.,.012-px*.33),.052+px*.46,second-first);
  float lip = smoothstep(.05,.12,second-first);
  float grain = castleNoise(road*23.)-.5;
  float stone = 1. + detail*((tone-.5)*.36 + grain*.32 + lip*.062);
  float polished = 1.-smoothstep(.38,1.28,abs(abs(castleUV.x+1.12*sin(castleUV.y*.023))-
    (2.04+.55*sin(castleUV.y*.051))));
  polished*=.38+.62*castleNoise(road*.38);
  diffuseColor.rgb *= mix(vec3(.91,.97,1.035),vec3(1.10,1.025,.90),repairs);
  diffuseColor.rgb *= mix(stone,.73,joint*detail*(1.-.68*polished));
  diffuseColor.rgb *= .86+.20*dust+.12*polished;
`,false,false,true);

export const drainMaterial = () => surface('edge-drain','#bdb095',`
  float x = castleUV.x, along = castleUV.y;
  float detail=1.-smoothstep(.06,.40,length(fwidth(castleP.xz)));
  float s = (castleNoise(castleP.xz*13.)-.5)*detail;
  float cut = abs(fract(along*.86+.16*castleNoise(castleP.xz*2.7))-.5);
  float seam = (1. - smoothstep(.018,.055+fwidth(along)*.38,cut))*detail;
  float trough = smoothstep(.29,.43,x)*(1.-smoothstep(.73,.87,x));
  float lip = smoothstep(.86,.94,x);
  float dirt = castleNoise(castleP.xz*1.4);
  diffuseColor.rgb *= .99+.19*s-.77*trough+.10*lip-.24*seam;
  diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.14,.12,.085),trough*dirt*.23);
`,false,false,true);
export const stoneMaterial = () => surface('limestone','#ffffff',`
  vec3 normal = abs(castleN);
  vec2 p = (normal.y > .55 ? castleP.xz : vec2(normal.x > normal.z ? castleP.z : castleP.x, castleP.y));
  p *= vec2(1.06,1.85);
  ${masonry}
  float damp = smoothstep(.36,.72,castleNoise(castleP.xz*.091 + castleP.y*.13));
  diffuseColor.rgb *= mix(vec3(1.06,1.02,.95),vec3(.77,.81,.73),damp*.65);
`,true);
export const earthMaterial = () => surface('meadow','#ffffff',`
  vec2 p = castleP.xz;
  float broad = castleNoise(p*.029), small = castleNoise(p*.53), detail = 1.-smoothstep(.08,.37,length(fwidth(p)));
  float coarse = castleNoise(p*6.1) - .5;
  float fleck = castleHash(floor(p*22.)) - .5;
  diffuseColor.rgb *= .74 + .29*broad + .17*small + detail*(.24*coarse+.20*fleck);
`,false,true);

export const waterMaterial = () => {
  const mat = surface('moat','#426964',`
    vec2 p=castleP.xz;
    float a=castleNoise(vec2(p.x*.22,p.y*.6));
    float ripple=sin(p.y*2.7+p.x*.34+castleNoise(p*.52)*4.2);
    float ripple2=sin(p.x*2.4-p.y*.91+a*9.);
    diffuseColor.rgb = mix(vec3(.044,.106,.104),vec3(.24,.34,.285),a*.56);
        float sheen = sin(p.y*7.4 + 1.9*p.x + 7.0*castleNoise(p*.71));
    float glint = smoothstep(.79,1.,sheen)*smoothstep(.43,.68,castleNoise(p*vec2(.7,1.9)));
    diffuseColor.rgb = diffuseColor.rgb*(1. + .080*ripple + .045*ripple2) + vec3(.029,.041,.036)*glint;
  `,true);
  mat.roughness=.33;
  return mat;
};


export const roofMaterial = () => surface('shingles','#ffffff',`
  vec2 p=castleP.xz*vec2(2.2,2.8)+castleP.y*vec2(1.11,.24);
  ${masonry}
  diffuseColor.rgb *= .87 + .25*castleNoise(castleP.xz*.364);
`,true);

export function foliageMaterial() {
  const mat=surface('leaves','#ffffff',`
    vec2 p = castleP.xz + vec2(castleP.y*.38,castleP.y*.61);
    float fine = 1. - smoothstep(.08,.36,length(fwidth(p)));
    float mottling = castleNoise(p*2.68);
    float leaf = castleNoise(p*15.1);
    diffuseColor.rgb *= .82 + .38*mottling + fine*.20*(leaf-.5);
  `,true);
  mat.flatShading=true;
  return mat;
}

