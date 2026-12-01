import * as THREE from 'three';

const { lerp, smoothstep } = THREE.MathUtils;
export const terrainBounds = { x: -1020, z: -795, step: 5, nx: 406, nz: 317 };
const hill = (x, z, cx, cz, rx, rz) => Math.exp(-(((x - cx) / rx) ** 2 + ((z - cz) / rz) ** 2));

export function creekLine(x) {
  return 119 + 11 * Math.sin((x - 447) / 49) + 5 * Math.sin((x - 447) / 22);
}

export function creekDepth(x, z) {
  return (1 - smoothstep(Math.abs(z - creekLine(x)), 13, 43)) * smoothstep(x, 208, 353);
}

export function naturalHeight(x, z) {
  const valley = 5 + 14 * smoothstep(187 - z, 0, 450);
  const buttes = 65 * hill(x, z, -548, -161, 115, 214) +
    43 * hill(x, z, -347, -426, 198, 100) + 64 * hill(x, z, 48, -465, 318, 151) +
    71 * hill(x, z, 575, -272, 132, 207) + 55 * hill(x, z, 655, 20, 126, 142) +
    24 * hill(x, z, 88, 29, 118, 91) + 13 * hill(x, z, -317, 136, 124, 113) +
    45 * hill(x, z, -718, 238, 147, 169) + 42 * hill(x, z, 34, 461, 302, 112);
  const folds = 3 * Math.sin(x * .020 + z * .018) + 1.8 * Math.cos(x * .051 - z * .025) +
    1.1 * Math.sin(x * .093 + Math.cos(z * .056) * 2.6);
  const escarpment = 44 * hill(x, z, 104, -356, 217, 43) +
    32 * hill(x, z, -498, -165, 36, 91) + 35 * hill(x, z, -529, 95, 45, 89);
  const stripe = Math.sin((z + 2.5 * Math.sin(x*.064)) * .19) + .33*Math.sin(x*.43+z*.13);
  return lerp(valley + buttes + folds + escarpment * (.95 + stripe * .095), -11 + .009 * (x - 447), creekDepth(x, z));
}

// Rotated pasture plots, set away from the rally lane and surrounded with native scrub.
export const fields = [
  { x: 10, z: 301, w: 153, d: 44, angle: -.069, kind: 'hay' },
  { x: 155, z: 169, w: 89, d: 37, angle: .075, kind: 'grain' },
  { x: 273, z: 98, w: 69, d: 43, angle: -.15, kind: 'pasture' },
  { x: 6, z: 134, w: 87, d: 50, angle: .17, kind: 'pasture' },
  { x: -173, z: 122, w: 63, d: 45, angle: -.26, kind: 'hay' },
  { x: -160, z: -178, w: 72, d: 25, angle: -.05, kind: 'grain' },
  { x: 60, z: -131, w: 95, d: 58, angle: .16, kind: 'hay' },
  { x: -327, z: -175, w: 46, d: 28, angle: .04, kind: 'pasture' },
];

export function fieldPoint(f, u, v) {
  const c = Math.cos(f.angle), s = Math.sin(f.angle);
  return [f.x + u * c - v * s, f.z + u * s + v * c];
}

export function fieldAt(x, z, margin = 0) {
  for (const f of fields) {
    const dx = x - f.x, dz = z - f.z, c = Math.cos(f.angle), s = Math.sin(f.angle);
    const u = dx * c + dz * s, v = -dx * s + dz * c;
    if (Math.abs(u) < f.w + margin && Math.abs(v) < f.d + margin) return { f, u, v };
  }
  return null;
}

const tones = Object.fromEntries(Object.entries({
  low: '#697047', olive: '#89914f', grass: '#697b40', dust: '#a77955', clay: '#a55a3d',
  stone: '#ab7561', shade: '#6f5149', bed: '#a68868', hay: '#aea15c', grain: '#b1a166', pasture: '#71874e',
  dirt: '#ac8060',
}).map(([key, value]) => [key, new THREE.Color(value)]));

export function tintTerrain(color, x, y, z, slope, roadDistance) {
  const wave = Math.sin(x * .039 + Math.sin(z * .028)) * Math.cos(z * .024 - x * .013);
  const patch = Math.cos(x * .075 + z * .053) * Math.sin(z * .089 + x * .044);
  color.copy(tones.low).lerp(tones.olive, .49 + .36 * wave);
  color.lerp(tones.grass, .27 + .19 * patch);
  color.lerp(tones.dust, smoothstep(wave + patch * .35, .07, .93) * .78);
  color.lerp(tones.clay, smoothstep(y, 24, 49) * (.24 + .23 * wave));
  const rock = smoothstep(slope, .28, .94);
  color.lerp(tones.stone, rock * .91);
  color.lerp(tones.shade, rock * (.16 + .09 * patch));
  color.lerp(tones.bed, creekDepth(x, z) * (1 - smoothstep(slope, .25, 1)));
  const field = fieldAt(x, z);
  if (field) {
    const { f, u, v } = field;
    const row = .5 + .5 * Math.cos((f.kind === 'grain' ? v : u) * (f.kind === 'pasture' ? .53 : .83));
    const edge = smoothstep(Math.min(f.w - Math.abs(u), f.d - Math.abs(v)), 0, 6);
    color.lerp(tones[f.kind], edge * (.64 + row * .29));
    color.multiplyScalar(1 + edge * (row - .5) * .18);
  }
  color.lerp(tones.dirt, (1 - smoothstep(roadDistance, 1, 11)) * .76);
  return color.multiplyScalar(.956 + patch * .09);
}

// Smooth interpolation keeps the ground continuous across mesh chunks and noise cells.
export const groundNoise = `
  float rallyHash(vec2 p) {
    vec3 q = fract(vec3(p.xyx) * .1031);
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
  }
  float rallyNoise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3. - 2. * f);
    return mix(mix(rallyHash(i), rallyHash(i + vec2(1, 0)), f.x),
      mix(rallyHash(i + vec2(0, 1)), rallyHash(i + 1.), f.x), f.y);
  }
`;

export function terrainMaterial() {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 });
  material.onBeforeCompile = shader => {
    shader.vertexShader = 'varying vec3 rallyEarth;\n' + shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nrallyEarth = position;');
    shader.fragmentShader = 'varying vec3 rallyEarth;\n' + groundNoise +
      shader.fragmentShader.replace('#include <color_fragment>', `
      #include <color_fragment>
      vec3 p = rallyEarth;
      vec2 q = mat2(.83, .56, -.56, .83) * p.xz;
      float footprint = length(fwidth(q));
      vec2 warp = vec2(rallyNoise(q*.058), rallyNoise(q.yx*.071 + 19.));
      vec2 ground = q + 16. * warp;
      float coarse = rallyNoise(ground*.060);
      float middle = rallyNoise(ground*.28);
      float mottling = rallyNoise((q + p.y * vec2(.71,.42))*.79);
      float mixPatches = middle*.36 + coarse*.64;
      vec3 worldUp = (viewMatrix * vec4(0., 1., 0., 0.)).xyz;
      float slope = 1. - abs(dot(normalize(vNormal), worldUp));
      float scrub = smoothstep(.43,.67,mixPatches) * (1.-.68*smoothstep(.11,.41,slope));
      float rubble = smoothstep(.40,.74,rallyNoise(ground*.37)*.56 + middle*.24 + mottling*.20)
        * smoothstep(.026,.28,slope);
      float grain = (rallyNoise(q*4.7)-.5)*(1.-smoothstep(.055,.43,footprint));
      float grassGrain = (rallyNoise(q*vec2(4.3,2.))-.5)*(1.-smoothstep(.18,.73,footprint));
      diffuseColor.rgb *= .87 + .24*mixPatches + .21*grain + .20*scrub*grassGrain + .038*mottling;
      diffuseColor.rgb = mix(diffuseColor.rgb, mix(diffuseColor.rgb*.66, vec3(.105,.145,.058),.73), scrub*.78);
      diffuseColor.rgb = mix(diffuseColor.rgb, mix(diffuseColor.rgb*.64, vec3(.189,.140,.104),.85), rubble*.68);
    `);
  };
  material.customProgramCacheKey = () => 'rally-earth';
  return material;
}
