import * as THREE from 'three';

const { clamp, lerp, smoothstep } = THREE.MathUtils;

export function buildAutumnWalls(track, group) {
  const positions = [], uvs = [], colors = [], indices = [];
  const face = new THREE.Color('#8b8175'), coping = new THREE.Color('#aa9d8b');
  const details = [
    [0, -17, 42, 1, 9.0, 1.5], [1, 2, 25, -1, 9.7, 3.3],
    [2, 1, 4, 1, 9.0, 2.7], [3, 3, 27, 1, 9.2, 3.4],
    [6, -36, 11, 1, 9.3, 2.75], [7, -22, -8, -1, 8.5, 1.35],
  ];
  function quad(a, b, c, d, u, v, h0, h1, color) {
    const n = positions.length / 3;
    for (const p of [a, b, c, d]) {
      positions.push(p.x, p.y, p.z);
      colors.push(color.r, color.g, color.b);
    }
    uvs.push(u, h0[0], u, h0[1], v, h1[0], v, h1[1]);
    indices.push(n, n + 1, n + 2, n + 2, n + 1, n + 3);
  }
  for (const [i, from, to, side, offset, height] of details) {
    const turn = track.data.corners[i];
    const start = track.indexAt(turn.t0 + from / track.length);
    const end = track.indexAt(turn.t1 + to / track.length);
    let previous = null;
    for (let j = start; j <= end; j++) {
      const s = track.S(j), length = s.dist - track.S(start).dist;
      const taper = smoothstep(j, start, start + 8) * (1 - smoothstep(j, end - 8, end));
      const p = track.surf(s, side * (s.hw + offset + .35 * Math.sin(length * .08)));
      const frontY = track.heightAt(p.x, p.z);
      const behind = p.clone().addScaledVector(s.right, side * 3);
      const backY = track.heightAt(behind.x, behind.z);
      const topY = frontY + lerp(.22, clamp(Math.max(height * .67, backY - frontY + .47), 1, height), taper);
      const make = (lateral, y) => p.clone().addScaledVector(s.right, side * lateral).setY(y);
      const row = {
        bottom: make(-.08, frontY - .40), top: make(.22, topY - .16),
        lip: make(-.03, topY + .08), rear: make(1.14, topY + .04),
        buried: make(1.34, Math.min(frontY - .28, backY - .30)), length,
      };
      if (previous) {
        const a = previous, b = row, u = a.length, v = b.length;
        quad(a.bottom, a.top, b.bottom, b.top, u, v, [a.bottom.y, a.top.y], [b.bottom.y, b.top.y], face);
        quad(a.top, a.lip, b.top, b.lip, u, v, [a.top.y, a.lip.y], [b.top.y, b.lip.y], coping);
        quad(a.lip, a.rear, b.lip, b.rear, u, v, [0, 1], [0, 1], coping);
        quad(a.rear, a.buried, b.rear, b.buried, u, v, [a.rear.y, a.buried.y], [b.rear.y, b.buried.y], face);
      }
      previous = row;
    }
  }
  const material = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, vertexColors: true, roughness: .98 });
  material.onBeforeCompile = shader => {
    shader.vertexShader = 'varying vec2 masonryUV;\n' + shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nmasonryUV = uv;');
    shader.fragmentShader = 'varying vec2 masonryUV;\n' + shader.fragmentShader.replace('#include <color_fragment>', `
      #include <color_fragment>
      vec2 p = masonryUV;
      float row = p.y/.39 + .055*sin(p.x*8.7+p.y*3.1);
      float shift = mod(floor(row), 2.)*.51 + .14*sin(floor(row)*3.68);
      float col = p.x/.99 + shift + .041*sin(p.y*19.5+p.x*7.7);
      vec2 q = fract(vec2(col,row));
      float seam = min(min(q.x,1.-q.x),min(q.y,1.-q.y));
      float joint = smoothstep(.016,.067,seam);
      float random = fract(sin(dot(floor(vec2(col,row)),vec2(127.1,311.7)))*43758.5453);
      float rock = .90 + .35*random + .09*sin(p.x*43.1+p.y*41.3)*sin(p.y*27.4);
      diffuseColor.rgb *= mix(.37,rock,joint);
      diffuseColor.rgb *= .92 + .11*sin(p.y*1.39+p.x*.105);
    `);
  };
  material.customProgramCacheKey = () => 'autumn-retaining-stone';
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const wall = new THREE.Mesh(geo, material);
  wall.receiveShadow = true;
  wall.userData.noBatch = true;
  group.add(wall);
}
