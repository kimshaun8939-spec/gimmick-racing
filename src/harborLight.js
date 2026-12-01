import * as THREE from 'three';

export const yardTowers = [
  [309, -106, 16, true, -1.25], [249, -47, 19, false, 2.67],
  [304, -63, 17, false, -2.48],
  [278, -113, 19, true, 1.45], [351, -145, 19, false, .65],
  [202, -184, 22, false, .05], [114, -119, 22, true, 2.72],
  [35, -86, 24, false, .3], [-92, -78, 22, true, -.4],
  [-196, -174, 20, true, -1.2], [-199, 47, 17, false, -.65],
  [-358, 131, 17, true, 1.4], [174, 74, 23, true, .7], [274, 124, 20, false, -.04],
  [-127, 43, 22, true, 1.05], [26, 75, 25, false, 2.8], [269, 68, 26, true, -1.02],
  [-103, -129, 23, false, 1.57], [85, -142, 24, true, -1.44], [59, -283, 26, false, .2],
];

export function harborTowers(track, shore, spacing) {
  const towers = yardTowers.map(([x, z, height, warm, angle]) => ({ x, z, y: shore.floor, height, warm, angle }));
  for (let d = 0, i = 0; d < track.length; d += spacing, i++) {
    const s = track.sampleAt(d / track.length), side = i % 2 ? 1 : -1;
    const loc = track.surf(s, side * ((side > 0 ? s.hw : s.left) + 4.8));
    const bridge = s.t >= track.data.bridge.from && s.t <= track.data.bridge.to;
    if (!bridge && !track.isLand(loc.x, loc.z)) continue;
    towers.push({ x: loc.x, z: loc.z, y: bridge ? s.pos.y - .36 : shore.floor,
      height: (i % 6 === 0 ? 16.6 : 10.1) + i % 3, warm: Math.floor(i / 2) % 2 === 0,
      angle: Math.atan2(-s.right.x * side, -s.right.z * side) });
  }
  return towers;
}

// An overhead map of the floodlight footprints shared by the asphalt and concrete.
// Red and blue store the intensity of the warm and cool fixtures.
export function harborLightMap(towers) {
  const x = -415, z = -315, sizeX = 880, sizeZ = 520;
  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 384;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.scale(canvas.width / sizeX, canvas.height / sizeZ);
  ctx.globalCompositeOperation = 'lighter';
  for (const tower of towers) {
    const reach = tower.height * .76;
    ctx.save();
    ctx.translate(tower.x - x + Math.sin(tower.angle) * reach, tower.z - z + Math.cos(tower.angle) * reach);
    ctx.rotate(-tower.angle);
    ctx.scale(tower.height * .98, tower.height * 1.68);
    const pool = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    const color = tower.warm ? '255,0,0' : '0,0,255';
    for (const [radius, value] of [[0, .89], [.28, .70], [.58, .32], [.82, .07], [1, 0]]) {
      pool.addColorStop(radius, `rgba(${color},${value})`);
    }
    ctx.fillStyle = pool;
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
  }
  const map = new THREE.CanvasTexture(canvas);
  return { map, bounds: new THREE.Vector4(x, z, 1 / sizeX, 1 / sizeZ) };
}

export function applyHarborLight(shader, light) {
  shader.uniforms.harborFloodlights = { value: light.map };
  shader.uniforms.harborLightBounds = { value: light.bounds };
  shader.vertexShader = `varying vec3 harborWorld;\n${shader.vertexShader}`.replace(
    '#include <begin_vertex>', '#include <begin_vertex>\nharborWorld=(modelMatrix*vec4(position,1.)).xyz;');
  shader.fragmentShader = `varying vec3 harborWorld;
    uniform sampler2D harborFloodlights;
    uniform vec4 harborLightBounds;
    ${shader.fragmentShader}`.replace('#include <emissivemap_fragment>', `
      #include <emissivemap_fragment>
      vec2 p = harborWorld.xz;
      vec2 lightUV = (p-harborLightBounds.xy)*harborLightBounds.zw;
      vec2 pools = texture2D(harborFloodlights,vec2(lightUV.x,1.-lightUV.y)).rb;
      pools = pow(pools,vec2(1.28));
      vec3 lampGlow = pools.x*vec3(.38,.205,.084) + pools.y*vec3(.115,.25,.34);
      float wet = sin(p.x*.57+p.y*.19+sin(p.y*.37))*sin(p.y*.58-p.x*.23);
      float puddles = smoothstep(-.30,.64,wet);
      vec3 viewDir = normalize(cameraPosition-harborWorld);
      vec2 flow = normalize(viewDir.xz+vec2(.0001));
      float across = dot(p,vec2(-flow.y,flow.x));
      float along = dot(p,flow);
      float streaks = sin(across*3.5+sin(along*.72)+sin(across*.87)*1.7)*sin(along*1.27+across*.52);
      float detail = 1.-smoothstep(.09,.9,length(fwidth(p)));
      float glint = puddles*(.61+.24*streaks*detail)*pow(1.-max(0.,viewDir.y),3.);
      totalEmissiveRadiance += lampGlow*(.37 + glint*.95);
    `);
}
