import * as THREE from 'three';

const noise = `
float hashT(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * .1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
float noiseT(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f*f*(3.-2.*f);
  return mix(mix(hashT(i),hashT(i+vec2(1,0)),f.x),
             mix(hashT(i+vec2(0,1)),hashT(i+vec2(1,1)),f.x),f.y);
}
`;

export function groundMaterial(road = false, beachShadow) {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .94 });
  material.userData.noBatch = true;
  material.onBeforeCompile = s => {
    if (road) Object.assign(s.uniforms, beachShadow);
    s.vertexShader = 'varying vec3 tropicPos, tropicNormal; varying vec2 tropicUV;\n' +
      s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\ntropicPos=position; tropicNormal=normal; tropicUV=uv;');
    const shadows = road ? 'uniform sampler2D palmShade; uniform vec4 palmRegion;\n' : '';
    s.fragmentShader = 'varying vec3 tropicPos, tropicNormal; varying vec2 tropicUV;\n' + shadows + noise +
      s.fragmentShader.replace('#include <color_fragment>', `
        #include <color_fragment>
        vec2 p = tropicPos.xz;
        float footprint = length(fwidth(p));
        float broad = noiseT(p*.065);
        float grain = (noiseT(p*12.)-.5)*(1.-smoothstep(.038,.28,footprint));
        float detail = noiseT(p*.86 + broad);
        ${road ? `
          float u=tropicUV.x, m=tropicUV.y;
          float drift=.008*sin(m*.047)+.014*noiseT(vec2(m*.021,8.));
          float tires=1.-smoothstep(.014,.064,min(abs(u-.32-drift),abs(u-.64-drift)));
          float worn=smoothstep(.39,.88,noiseT(vec2(u*22.,m*.11)));
          float joint=(1.-smoothstep(.025,.09,abs(fract((m+.32*sin(u*4.))*.017)-.5)))*(.4+.6*detail);
          diffuseColor.rgb*=.86+.16*broad+.17*detail+.33*grain-.12*tires*worn-.08*joint;
          float beach=smoothstep(209.,229.,p.y)*(1.-smoothstep(357.,395.,p.x));
          float streak=noiseT(vec2(p.x*.17,p.y*1.34));
          float edgeDistance=min(u,1.-u);
          float driftWidth=.014+.045*broad+.023*streak;
          float salt=(1.-smoothstep(driftWidth*.35,driftWidth+.013,edgeDistance));
          salt*=beach*smoothstep(.24,.77,.56*streak+.44*detail);
          vec3 beachSand=vec3(.69,.53,.33)*(.76+.23*detail+.24*grain);
          diffuseColor.rgb=mix(diffuseColor.rgb,beachSand,salt*.63);
          vec2 shadowUV=(p-palmRegion.xy)/palmRegion.zw;
          float shadow=texture2D(palmShade,shadowUV).a*beach;
          diffuseColor.rgb*=1.-.32*shadow;
        ` : `
          float slope = 1.-abs(normalize(tropicNormal).y);
          float bed = noiseT(vec2(p.x*.065 + p.y*.031, tropicPos.y*.62+.7*broad));
          float strata = sin(tropicPos.y*2.8 + .028*p.x + 3.*broad);
          float ripple = sin(p.y*2.9 + .8*sin(p.x*.87)+5.*broad) *
            (1.-smoothstep(.18,.85,footprint))*(1.-smoothstep(.75,4.,tropicPos.y));
          diffuseColor.rgb*=.80+.24*broad+.18*detail+.29*grain+.035*ripple+
            smoothstep(.10,.55,slope)*(.31*(bed-.5)+.09*strata);
        `}
      `);
  };
  material.customProgramCacheKey = () => road ? 'tropic-asphalt' : 'tropic-earth';
  return material;
}

export function buildWater(parent, bounds, levels, shoalMask, crest) {
  const { x, z, nx, nz, step } = bounds;
  const depth = new Uint8Array(levels.length * 4);
  levels.forEach((h, i) => {
    depth[i*4] = Math.round(255 * THREE.MathUtils.clamp((h + 6) / 12, 0, 1));
    depth[i*4+1] = Math.round(255 * shoalMask[i]);
    depth[i*4+3] = 255;
  });
  const bed = new THREE.DataTexture(depth, nx+1, nz+1);
  bed.magFilter = bed.minFilter = THREE.LinearFilter;
  bed.needsUpdate = true;
  const uniforms = {
    bed: { value: bed }, time: { value: 0 }, level: { value: .3 }, crest: { value: crest },
    region: { value: new THREE.Vector4(x-step/2, z-step/2, (nx+1)*step, (nz+1)*step) },
    deep: { value: new THREE.Color('#116891') }, jade: { value: new THREE.Color('#19b4a6') },
    shallow: { value: new THREE.Color('#a5ebd2') }, horizon: { value: new THREE.Color('#a7dbe8') },
    reefStone: { value: new THREE.Color('#2e776c') }, reefCoral: { value: new THREE.Color('#aa9270') },
    white: { value: new THREE.Color('#f4ffed') },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: `
      varying vec3 wp;
      void main() {
        wp=(modelMatrix*vec4(position,1.)).xyz;
        gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);
      }
    `,
    fragmentShader: `
      uniform sampler2D bed;
      uniform float time,level,crest;
      uniform vec4 region;
      uniform vec3 deep,jade,shallow,horizon,white,reefStone,reefCoral;
      varying vec3 wp;
      ${noise}
      void main() {
        vec2 p=wp.xz, q=(p-region.xy)/region.zw;
        vec2 bottom=texture2D(bed,q).rg;
        float d=level+6.-12.*bottom.r, shoal=bottom.g;
        if(q.x<0.||q.x>1.||q.y<0.||q.y>1.) { d=6.; shoal=1.; }
        float cam=distance(wp,cameraPosition);
        float footprint=length(fwidth(p));
        float waveA=.16*p.x+.102*p.y+time*.88;
        float waveB=.24*p.y-.16*p.x+time*.94;
        float wind=.42*p.x+.23*p.y+time*1.13;
        float breeze=sin(wind)+sin(.32*p.y-.36*p.x+time*.77);
        float swell=sin(waveA)+.63*sin(waveB);
        float wet=smoothstep(.18,2.1,d);
        vec3 col=mix(shallow,jade,wet);
        col=mix(col,deep,smoothstep(1.6,5.4,d+noiseT(p*.085)*.66));
        float reef=noiseT(p*.071+noiseT(p*.018)*4.);
        float lagoon=1.-smoothstep(.81,1.17,length((p-vec2(-242.,12.))/vec2(155.,61.)));
        float cove=1.-smoothstep(.57,1.08,length((p-vec2(427.,156.))/vec2(59.,111.)));
        float cluster=smoothstep(.42,.72,reef*.71+.29*noiseT(p*.19));
        float patches=cluster*max(lagoon,cove)*smoothstep(.35,.92,d)*(1.-smoothstep(2.9,4.9,d));
        float speckle=noiseT(p*.73+1.1);
        vec3 reefTint=mix(reefStone,reefCoral,smoothstep(.43,.84,speckle)*.69);
        col=mix(col,reefTint,patches*smoothstep(.55,.91,shoal)*.70);
        float lace=pow(1.-abs(sin(.72*p.x + 3.5*sin(p.y*.44 + time*.62) + time*.7)),6.);
        lace*=pow(1.-abs(sin(.34*p.y + 1.9*sin(p.x*.34-time*.3))),2.);
        float calm=1.-smoothstep(.50,3.2,footprint);
        col*=1.+calm*(.034*breeze+.14*lace*(1.-smoothstep(1.1,3.6,d)));
        float openSea=smoothstep(1.0,4.8,d);
        float ripple=pow(max(0.,.53+.28*breeze+.13*swell),4.);
        col=mix(col,white,(.018+.032*openSea)*ripple*(1.-smoothstep(.9,6.,footprint)));
        float froth = noiseT(p*vec2(1.38,1.13)+vec2(time*.83,-time*.38));
        float crestPhase=fract(time*.27+reef*.57+.12*swell);
        float surfDepth=mix(1.26,.12,crestPhase);
        float fringe=mix(.08,.17,speckle);
        float foam=1.-smoothstep(fringe*.30,fringe,abs(d-surfDepth-.096*swell));
        foam*=smoothstep(.04,.26,crestPhase)*(1.-smoothstep(.82,1.,crestPhase));
        float wash=1.-smoothstep(.04,.21,abs(d-.21-.083*swell));
        col=mix(col,white,calm*(.77*foam+.48*wash)*smoothstep(.16,.77,.55*froth+.45*reef));
        float flooded = smoothstep(crest-.06,crest+.31,level);
        float breaker = .56+.095*sin(time*1.6+swell*.8);
        float bank = 1.-smoothstep(.025,.22,abs(shoal-breaker));
        float wavelets = .52+.48*sin(swell*1.7+time*2.3+.26*p.x);
        float whitecaps = smoothstep(.43,.79,froth*.68+wavelets*.32);
        float brokenBank=smoothstep(.22,.68,noiseT(p*.18+swell*.19+time*.047));
        col=mix(col,white,flooded*bank*mix(.61,whitecaps,calm)*(.34+.48*brokenBank));
        vec3 eye=normalize(cameraPosition-wp);
        float resolveWaves=1.-smoothstep(.72,4.8,footprint);
        vec2 waveSlope=vec2(.079,.051)*cos(waveA+1.7*reef)+vec2(-.058,.078)*cos(waveB-1.3*reef);
        waveSlope*=resolveWaves;
        waveSlope+=vec2(.068,.043)*cos(wind)*calm*(.55+.45*reef);
        vec3 normal=normalize(vec3(waveSlope.x,1.,waveSlope.y));
        float grazing=pow(1.-clamp(dot(normal,eye),0.,1.),4.);
        vec3 reflected=reflect(-eye,normal);
        float skyBlend=smoothstep(0.,.66,reflected.y);
        vec3 skyTint=mix(horizon,vec3(.12,.41,.64),skyBlend);
        col=mix(col,skyTint,grazing*mix(.15,.31,openSea));
        float sunlight=max(0.,dot(reflected,normalize(vec3(-.46,.69,.38))));
        float glints=pow(sunlight,64.)*(.58+.42*froth);
        col+=white*(.11*pow(sunlight,15.)+.37*glints);
        col=mix(col,horizon,smoothstep(200.,3600.,cam)*(.52+.38*(1.-eye.y)));
        gl_FragColor=vec4(col,1.);
        #include <colorspace_fragment>
      }
    `,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(16500,16500),mat);
  mesh.rotation.x = -Math.PI/2;
  mesh.userData.noBatch = true;
  parent.add(mesh);
  return (level,time) => {
    mesh.position.y = level;
    uniforms.level.value = level;
    uniforms.time.value = time;
  };
}
