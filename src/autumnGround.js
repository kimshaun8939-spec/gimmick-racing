import * as THREE from 'three';

const { lerp, smoothstep } = THREE.MathUtils;

function cell(x, z) {
  let bits = Math.imul(x, 0x1f123bb5) ^ Math.imul(z, 0x5f356495);
  bits = Math.imul(bits ^ (bits >>> 16), 0x45d9f3b);
  return ((bits ^ (bits >>> 16)) >>> 0) / 4294967295;
}

export function autumnField(x, z, size) {
  const u = x / size, v = z / size, i = Math.floor(u), j = Math.floor(v);
  const a = smoothstep(u - i, 0, 1), b = smoothstep(v - j, 0, 1);
  return lerp(lerp(cell(i, j), cell(i + 1, j), a), lerp(cell(i, j + 1), cell(i + 1, j + 1), a), b);
}

const surfaceNoise = `
  float autumnHash(vec2 p) {
    vec3 q = fract(vec3(p.xyx) * vec3(.1031, .11369, .13787));
    q += dot(q, q.yzx + 19.19);
    return fract((q.x + q.y) * q.z);
  }
  float autumnNoise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3. - 2. * f);
    return mix(mix(autumnHash(i), autumnHash(i + vec2(1, 0)), f.x),
      mix(autumnHash(i + vec2(0, 1)), autumnHash(i + 1.), f.x), f.y);
  }
`;

export function autumnGroundMaterial(shoulder = false) {
  const material = new THREE.MeshStandardMaterial({ vertexColors: !shoulder, roughness: 1,
    side: shoulder ? THREE.FrontSide : THREE.DoubleSide });
  material.onBeforeCompile = shader => {
    shader.vertexShader = 'varying vec3 autumnLocal;\n' + (shoulder ? 'varying float autumnCross;\n' : '') +
      shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        autumnLocal = position;
        ${shoulder ? 'autumnCross = uv.x;' : ''}`);
    shader.fragmentShader = 'varying vec3 autumnLocal;\n' + (shoulder ? 'varying float autumnCross;\n' : '') + surfaceNoise +
      shader.fragmentShader.replace('#include <color_fragment>', `
        #include <color_fragment>
        vec3 world = autumnLocal;
        vec2 q = world.xz;
        vec3 dx = dFdx(world), dy = dFdy(world);
        float pixelSize = max(length(dx), length(dy));
        float patches = autumnNoise(q * .51);
        float earth = mix(autumnNoise(q * 1.83 + 22.7), .5, smoothstep(.15, .95, pixelSize));
        ${shoulder ? '' : `
          vec3 face = abs(normalize(cross(dx, dy)));
          float cliff = 1. - smoothstep(.47, .86, face.y);
          vec2 faceUV = vec2(face.x > face.z ? world.z : world.x, world.y);
          float rock = autumnNoise(faceUV * .31 + vec2(15.7, 41.4));
          patches = mix(patches, rock, cliff * .86);
          earth = mix(earth, autumnNoise(faceUV * 1.42) * .6 + .2,
            cliff * (1. - smoothstep(.28, .8, pixelSize)));
        `}
        float sharp = 1. - smoothstep(.045, .23, pixelSize);
        vec2 litterUV = mat2(.92, .39, -.39, .92) * q * 8.7;
        vec2 chip = fract(litterUV) - .5;
        float flake = autumnHash(floor(litterUV));
        chip -= vec2(flake - .5, autumnHash(floor(litterUV) + 61.) - .5) * .55;
        float shape = (1. - smoothstep(.13, .23, abs(chip.x * .7) + abs(chip.y + chip.x * (flake - .5))));
        float leaf = sharp * shape * smoothstep(.42, .7, flake) * smoothstep(.24, .65, patches + .1 * earth);
        ${shoulder ? `
          float edge = smoothstep(.02, .32, autumnCross + (patches - .5) * .16);
          float gutter = smoothstep(.15, .31, autumnCross) * (1. - smoothstep(.48, .67, autumnCross));
          vec3 aggregate = mix(vec3(.18,.16,.125), vec3(.30,.271,.218), earth);
          vec3 ditch = mix(vec3(.093,.081,.064), vec3(.183,.177,.126), patches);
          vec3 understory = mix(vec3(.093,.116,.062), vec3(.212,.118,.055), patches);
          diffuseColor.rgb = mix(aggregate, understory, edge * .82);
          diffuseColor.rgb = mix(diffuseColor.rgb, ditch, gutter * .68);
        ` : `
          diffuseColor.rgb *= .72 + .38 * patches + .17 * earth;
          float moss = smoothstep(.40, .76, patches - .14 * earth);
          float exposed = smoothstep(.58, .82, earth + .19 * patches);
          diffuseColor.rgb *= mix(vec3(1.), vec3(.58, .88, .40), .45 * moss);
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.36, 1.28, 1.17), exposed * .55);
        `}
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(.42,.15,.033), vec3(.52,.23,.065), flake), leaf * .73);
        diffuseColor.rgb *= 1. + sharp * (autumnHash(floor(q * 32.)) - .5) * .17;
      `);
  };
  material.customProgramCacheKey = () => shoulder ? 'autumn-ditch' : 'autumn-forest-floor';
  return material;
}
