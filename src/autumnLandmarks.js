import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { canvasTexture, seededRandom } from './glacierTrack.js';
import { buildAutumnWalls } from './autumnWalls.js';

export function buildAutumnLandmarks(track, group, fog) {
  const random = seededRandom(4821);
  const std = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: .89, ...extra });
  const wood = std('#63412e'), endWood = std('#a25537'), beam = std('#47352e');
  const plaster = std('#e2cfaa'), paper = std('#ead9a9'), jade = std('#326758');
  const roof = std('#3e4b52', { side: THREE.DoubleSide }), tile = std('#4c5556');
  const dark = std('#3b3230'), frieze = std('#ae7950'), ochre = std('#b8884e');
  const stone = std('#82796b'), cap = std('#b1a592');
  const amber = std('#e2a056', { emissive: '#bd681f', emissiveIntensity: .52 });
  const boxGeo = new THREE.BoxGeometry();
  function box(parent, material, w, h, d, x, y, z, cast = false) {
    const m = new THREE.Mesh(boxGeo, material);
    m.scale.set(w, h, d);
    m.position.set(x, y, z);
    m.castShadow = cast;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  }
  function signMaterial(paint) {
    const tex = canvasTexture(384, 192, paint);
    tex.anisotropy = 6;
    return new THREE.MeshBasicMaterial({ map: tex });
  }
  function sign(parent, x, y, z, w, h, paint) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), paint.isMaterial ? paint : signMaterial(paint));
    m.position.set(x, y, z);
    parent.add(m);
  }
  function lettering(ctx, line, size, x, y, color) {
    ctx.fillStyle = color;
    ctx.font = `bold ${size}px 'Malgun Gothic', sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(line, x, y);
  }
  function place(t, lat, towardsRoad = false) {
    const s = track.sampleAt(t), g = new THREE.Group();
    track.surf(s, lat, 0, g.position);
    g.position.y = track.heightAt(g.position.x, g.position.z);
    const aim = towardsRoad ? s.right.clone().multiplyScalar(-Math.sign(lat)) : s.tan.clone().negate();
    g.rotation.y = Math.atan2(aim.x, aim.z);
    group.add(g);
    return g;
  }

  // Curved front and rear roof panels with raised corners and continuous ridge caps.
  function hanokRoof(parent, w, d, eavesY, rise) {
    const p = [], index = [];
    const n = 24, m = 7;
    function point(u, v, side) {
      const x = u * w / 2 * (1 - .24 * v);
      const y = eavesY + rise * (v ** 1.52 + .22 * u ** 4 * (1 - v));
      return [x, y, side * d / 2 * (1 - v)];
    }
    for (const side of [-1, 1]) {
      const off = p.length / 3;
      for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) {
        p.push(...point(2 * i / n - 1, j / m, side));
        if (i < n && j < m) {
          const k = off + j * (n + 1) + i, q = k + n + 1;
          if (side < 0) index.push(k, k + 1, q, k + 1, q + 1, q);
          else index.push(k, q, k + 1, k + 1, q, q + 1);
        }
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    geo.setIndex(index);
    geo.computeVertexNormals();
    const shell = new THREE.Mesh(geo, roof);
    shell.castShadow = shell.receiveShadow = true;
    parent.add(shell);
    const tiles = [], edges = [];
    for (const side of [-1, 1]) {
      for (let i = 0; i <= n; i++) {
        const u = 2 * i / n - 1;
        const path = new THREE.CatmullRomCurve3([0, .24, .51, .77, 1].map(v => new THREE.Vector3(...point(u, v, side)).add(new THREE.Vector3(0, .043, 0))));
        tiles.push(new THREE.TubeGeometry(path, 7, i % n === 0 ? .135 : .048, 4, false));
      }
      const path = new THREE.CatmullRomCurve3([-1, -.78, -.5, 0, .5, .78, 1].map(u => new THREE.Vector3(...point(u, 0, side))));
      edges.push(new THREE.TubeGeometry(path, 15, .14, 5, false));
    }
    const ridge = new THREE.CatmullRomCurve3([-1, -.85, 0, .85, 1].map(u => new THREE.Vector3(u * w * .40, eavesY + rise + .13 + .27 * u ** 8, 0)));
    tiles.push(new THREE.TubeGeometry(ridge, 18, .19, 6, false));
    parent.add(new THREE.Mesh(mergeGeometries(tiles), tile), new THREE.Mesh(mergeGeometries(edges), beam));
    for (const geometry of [...tiles, ...edges]) geometry.dispose();
  }

  function hall(where, lat, pavilion) {
    const building = place(where, lat, true);
    const w = pavilion ? 10 : 15, d = pavilion ? 8.5 : 10;
    const bottom = -.9, deck = 1.1, ceiling = pavilion ? 4.8 : 5.8;
    building.rotation.y += pavilion ? .38 : .66;
    // The foundation reaches the lowest corner of the cut platform.
    building.updateMatrixWorld(true);
    let low = bottom;
    for (const x of [-w / 2, w / 2]) for (const z of [-d / 2, d / 2]) {
      const p = building.localToWorld(new THREE.Vector3(x, 0, z));
      low = Math.min(low, track.heightAt(p.x, p.z) - building.position.y - .35);
    }
    box(building, stone, w + 1.5, deck - .2 - low, d + 1.5, 0, (deck - .2 + low) / 2, 0, true);
    box(building, cap, w + 1.75, .23, d + 1.75, 0, deck - .08, 0);
    box(building, wood, w, .13, d, 0, deck + .07, 0);
    for (let i = 0; i < 4; i++) box(building, cap, pavilion ? 4.8 : 6.8, .32, .64, 0, deck - .14 - .24 * i, d / 2 + 1.02 + .53 * i);
    const posts = pavilion ? [-w / 2, 0, w / 2] : [-w / 2, -w / 6, w / 6, w / 2];
    for (const x of posts) for (const z of [-d / 2 + .35, d / 2 - .35]) {
      box(building, stone, .75, .34, .75, x, deck + .16, z);
      box(building, endWood, .47, ceiling - deck - .22, .51, x, (ceiling + deck + .25) / 2, z, true);
      box(building, jade, .82, .3, .83, x, ceiling - .24, z);
      box(building, frieze, 1.1, .22, .94, x, ceiling - .08, z);
      if (z < 0) continue;
      box(building, jade, .86, .32, 1.3, x, ceiling + .12, z);
      if (x === posts[0] || x === posts.at(-1)) {
        box(building, beam, .07, .58, .07, x * .84, ceiling - .73, z + .16);
        box(building, amber, .52, .61, .52, x * .84, ceiling - 1.15, z + .16);
      }
    }
    box(building, jade, w + .7, .47, d + .5, 0, ceiling + .22, 0);
    box(building, frieze, w + 1.1, .13, d + .8, 0, ceiling + .46, 0);
    if (!pavilion) {
      box(building, plaster, w - .5, ceiling - deck - .4, d - 1.8, 0, (ceiling + deck) / 2, -.28, true);
      for (const x of [-4.65, 0, 4.65]) {
        box(building, wood, 2.92, 3.1, .15, x, deck + 1.59, d / 2 - 1.1);
        box(building, paper, 2.66, 2.72, .12, x, deck + 1.69, d / 2 - .99);
        for (let i = -3; i <= 3; i++) box(building, wood, .045, 2.75, .075, x + .37 * i, deck + 1.7, d / 2 - .91);
        for (let i = -2; i <= 2; i++) box(building, wood, 2.66, .055, .075, x, deck + 1.7 + .47 * i, d / 2 - .91);
      }
    } else {
      for (const side of [-1, 1]) {
        box(building, wood, .18, .24, d - .4, side * w / 2, deck + .96, 0);
        for (let i = -3; i <= 3; i++) box(building, endWood, .13, .86, .18, side * w / 2, deck + .5, i * 1.05);
      }
    }
    hanokRoof(building, w + 4.0, d + 3.2, ceiling + .6, pavilion ? 2 : 2.65);
    box(building, beam, 3.53, .95, .18, 0, ceiling - .31, d / 2 + .32);
    sign(building, 0, ceiling - .31, d / 2 + .43, 3.27, .8, (g, width, height) => {
      g.fillStyle = '#3f3429'; g.fillRect(0, 0, width, height);
      g.strokeStyle = '#c99652'; g.lineWidth = 10; g.strokeRect(8, 8, width - 16, height - 16);
      lettering(g, pavilion ? '계곡정' : '단풍암', 82, width / 2, height / 2, '#f4d194');
    });
    return building.position.clone();
  }
  const temple = hall(track.data.landmarks.temple + 5 / track.length, 25.2, false);
  const pavilion = hall(track.data.landmarks.pavilion, -20, true);
  const overlook = hall(track.data.landmarks.overlook, -19, true);

  // The wooden gantry straddles the line. Its five red lamps follow the race start.
  const start = place(0, 0);
  start.position.y = track.sampleAt(0).pos.y;
  for (const side of [-1, 1]) {
    const x = side * 11.9;
    box(start, stone, 1.78, 1.04, 2.42, x, .18, 0, true);
    box(start, endWood, 1.06, 7.8, 1.24, x, 4, 0, true);
    box(start, jade, 1.53, .42, 1.64, x, 7.59, 0);
    box(start, amber, .54, .75, .35, x * .96, 3.6, .77);
  }
  box(start, wood, 26.4, .73, 1.47, 0, 7.65, 0, true);
  hanokRoof(start, 29, 4.5, 8.2, 1.38);
  box(start, beam, 10.4, 1.42, .55, 0, 6.58, .1);
  sign(start, 0, 6.59, .39, 9.85, 1.28, (g, w, h) => {
    g.fillStyle = '#50392d'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#c58b4e'; g.lineWidth = 6; g.strokeRect(7, 7, w - 14, h - 14);
    lettering(g, '단풍 고갯길', 76, w / 2, h * .44, '#f2d49d');
    lettering(g, 'A U T U M N   P A S S', 23, w / 2, h * .77, '#e3ab69');
  });
  const lights = [];
  const off = new THREE.MeshBasicMaterial({ color: '#533c36' }), red = new THREE.MeshBasicMaterial({ color: '#ff4936', toneMapped: false });
  for (let i = 0; i < 5; i++) {
    const x = (i - 2) * 1.22;
    box(start, dark, 1.02, .61, .62, x, 5.59, .11);
    const lamp = box(start, off, .64, .25, .13, x, 5.62, .47);
    lamp.userData.noBatch = true;
    lights.push(lamp);
  }

  const brace = track.data.bridge;
  const bridgeCenter = place((brace.t0 + brace.t1) / 2, 0);
  const bridgeSpan = 55, bridgeWidth = 23;
  bridgeCenter.position.y = track.sampleAt((brace.t0 + brace.t1) / 2).pos.y;
  const shape = new THREE.Shape();
  shape.moveTo(-bridgeSpan / 2, .24);
  shape.lineTo(bridgeSpan / 2, .24);
  shape.lineTo(bridgeSpan / 2, -16);
  shape.lineTo(bridgeSpan / 2 - 8, -16);
  shape.lineTo(bridgeSpan / 2 - 8, -9);
  shape.bezierCurveTo(bridgeSpan / 2 - 8, .25, -bridgeSpan / 2 + 8, .25, -bridgeSpan / 2 + 8, -9);
  shape.lineTo(-bridgeSpan / 2 + 8, -16);
  shape.lineTo(-bridgeSpan / 2, -16);
  shape.closePath();
  // Local z follows the road. The arch opening follows the creek across it.
  const archGeo = new THREE.ExtrudeGeometry(shape, { depth: bridgeWidth, bevelEnabled: false, curveSegments: 18 });
  archGeo.translate(0, -.72, -bridgeWidth / 2);
  archGeo.rotateY(Math.PI / 2);
  const masonry = stone.clone();
  masonry.onBeforeCompile = shader => {
    shader.vertexShader = 'varying vec3 archPos;\n' + shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\narchPos = position;');
    shader.fragmentShader = 'varying vec3 archPos;\n' + shader.fragmentShader.replace('#include <color_fragment>', `
      #include <color_fragment>
      float row = (archPos.y+15.)/.73;
      vec2 masonry = vec2(archPos.z/1.72 + mod(floor(row),2.)*.5,row);
      vec2 cell = fract(masonry);
      float grout = smoothstep(.025,.072,min(min(cell.x,1.-cell.x),min(cell.y,1.-cell.y)));
      float variance = fract(sin(dot(floor(masonry),vec2(127.1,311.7)))*43758.5453);
      float edge = length(vec2(archPos.z/19.5,(archPos.y+9.72)/7.13));
      float rim = smoothstep(.95,1.0,edge)*(1.-smoothstep(1.077,1.12,edge));
      diffuseColor.rgb *= mix(.63,.88+.23*variance,grout) + .33*rim;
    `);
  };
  masonry.customProgramCacheKey = () => 'autumn-arch-stone';
  const arch = new THREE.Mesh(archGeo, masonry);
  arch.userData.noBatch = true;
  arch.castShadow = arch.receiveShadow = true;
  bridgeCenter.add(arch);
  const edge = track.sampleAt((brace.t0 + brace.t1) / 2).hw + 2.3;
  for (const side of [-1, 1]) {
    const x = side * edge;
    box(bridgeCenter, stone, .67, .56, bridgeSpan, x, .23, 0, true);
    box(bridgeCenter, cap, .81, .19, bridgeSpan, x, .56, 0);
    box(bridgeCenter, endWood, .2, .16, bridgeSpan, x, .98, 0);
    for (let i = -6; i <= 6; i++) {
      const z = i * 4.37;
      box(bridgeCenter, stone, .58, 1.25, .71, x, .6, z);
      box(bridgeCenter, cap, .73, .19, .83, x, 1.22, z);
      if (Math.abs(i) === 6) {
        box(bridgeCenter, stone, 1.16, .51, 1.27, x, 1.35, z);
        box(bridgeCenter, cap, 1.32, .15, 1.38, x, 1.67, z);
        box(bridgeCenter, amber, .53, .38, .52, x, 1.93, z);
        box(bridgeCenter, roof, .83, .12, .84, x, 2.17, z);
      }
    }
  }

  const water = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: { clock: { value: 0 }, fogCol: { value: fog.color }, fogDensity: { value: fog.density } },
    vertexShader: `varying vec2 creek; varying float depth;
      void main(){ creek=uv; vec4 mv=modelViewMatrix*vec4(position,1.); depth=-mv.z; gl_Position=projectionMatrix*mv; }`,
    fragmentShader: `varying vec2 creek; varying float depth; uniform float clock, fogDensity; uniform vec3 fogCol;
      void main(){
        float x=creek.x, z=creek.y;
        float drift=sin(z*.27+x*15.+sin(x*7.+clock*.34));
        float a=sin(z*1.68+sin(x*11.+z*.33)*2.05-clock*1.42);
        float b=sin(z*4.3+sin(x*33.+z*.32)*2.62-clock*2.25+x*9.);
        float c=sin(z*11.5+sin(x*54.+z*.63)*2.9-clock*4.5);
        float silver=smoothstep(.8,1.26,a*.33+b*.54+c*.36+drift*.25);
        float bank=smoothstep(.25,.50,abs(x-.5)+.024*sin(z*.55));
        vec3 col=mix(vec3(.069,.163,.169),vec3(.177,.259,.207),bank);
        col += .016*(a+b)+vec3(.37,.36,.28)*silver;
        float mist = fogDensity*depth;
        gl_FragColor=vec4(mix(col,fogCol,1.-exp(-mist*mist)),1.);
        #include <colorspace_fragment>
      }`,
  });
  const wp = [], wu = [], wi = [];
  const streamRows = 101;
  for (let i = 0; i <= streamRows; i++) {
    const z = -151 + i * 2.95;
    const width = 22 * THREE.MathUtils.smoothstep(Math.min(i, streamRows - i), 0, 8);
    for (const side of [-1, 1]) {
      wp.push(track.creekCentre(z) + side * width, track.courseY(-1.22 + .004 * z), z);
      wu.push((side + 1) * .5, z);
    }
    if (i < streamRows) wi.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3);
  }
  const waterGeo = new THREE.BufferGeometry();
  waterGeo.setAttribute('position', new THREE.Float32BufferAttribute(wp, 3));
  waterGeo.setAttribute('uv', new THREE.Float32BufferAttribute(wu, 2));
  waterGeo.setIndex(wi);
  const creek = new THREE.Mesh(waterGeo, water);
  creek.userData.noBatch = true;
  creek.onBeforeRender = () => { water.uniforms.fogDensity.value = fog.density; };
  group.add(creek);

  const rocks = [];
  const rock = (x, y, z, w, h, d, angle) => rocks.push({ x, y, z, w, h, d, angle });
  for (let i = 0; i < 130; i++) {
    const z = -172 + random() * 355;
    const x = track.creekCentre(z) + (random() < .5 ? -1 : 1) * (8 + random() * 18);
    const y = track.heightAt(x, z);
    rock(x, y + .04, z, .45 + random() * 2.75, .26 + random() * .92, .7 + random() * 2.44, random() * 6.28);
  }
  for (let i = 0; i < track.sampleCount; i += 8) {
    const s = track.S(i);
    if (track.onBridge(s)) continue;
    for (const side of [-1, 1]) {
      if (random() < .35) continue;
      const p = track.surf(s, side * (s.hw + 10 + random() * 21));
      if (track.nearestXZ(p.x, p.z, 18) < 17.2) continue;
      const y = track.heightAt(p.x, p.z);
      if (Math.abs(y - s.pos.y) > 39) continue;
      const size = .37 + 1.56 * random() ** 2;
      rock(p.x, y - .09, p.z, size * 1.3, size * .77, size, random() * 6.28);
    }
  }
  const stoneGeo = new THREE.IcosahedronGeometry(1, 0);
  const blocks = new THREE.InstancedMesh(stoneGeo, std('#b4a48e'), rocks.length);
  const matrix = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Quaternion(), scl = new THREE.Vector3();
  const axis = new THREE.Vector3(0, 1, 0), tint = new THREE.Color();
  for (const [i, r] of rocks.entries()) {
    p.set(r.x, r.y, r.z); q.setFromAxisAngle(axis, r.angle); scl.set(r.w, r.h, r.d);
    blocks.setMatrixAt(i, matrix.compose(p, q, scl));
    blocks.setColorAt(i, tint.setHSL(.085 + random() * .045, .05 + random() * .13, .55 + random() * .28));
  }
  blocks.receiveShadow = true;
  blocks.computeBoundingSphere();
  group.add(blocks);
  buildAutumnWalls(track, group);

  function postSign(t, side, w, label, title = '', hazardSide = 0) {
    const s = track.sampleAt(t);
    const board = place(t, side * (s.hw + 4.5));
    const y = Math.max(.4, s.pos.y - board.position.y + .12);
    const h = hazardSide ? 2.12 : 1.69, centre = y + (hazardSide ? 2.7 : 2.42);
    box(board, beam, .18, centre + h / 2, .24, 0, (centre + h / 2) / 2, 0);
    box(board, beam, w + .16, h + .14, .21, 0, centre, .18);
    sign(board, 0, centre, .30, w, h, (g, width, height) => {
      g.fillStyle = hazardSide ? '#f2ca82' : title ? '#663721' : '#303329'; g.fillRect(0, 0, width, height);
      g.strokeStyle = hazardSide ? '#47291c' : '#f2d6a2';
      g.lineWidth = 8; g.strokeRect(8, 8, width - 16, height - 16);
      const textX = hazardSide ? width * .40 : width / 2;
      lettering(g, label, hazardSide ? 57 : title ? 64 : 110, textX, title ? height * .40 : height * .52, hazardSide ? '#442619' : '#fff0cc');
      if (title) lettering(g, title, hazardSide ? 36 : 33, textX, height * .77, hazardSide ? '#4e291b' : '#fff0cb');
      if (hazardSide) {
        g.fillStyle = '#9c4327';
        g.beginPath(); g.moveTo(316, 27); g.lineTo(360, 104); g.lineTo(272, 104); g.closePath(); g.fill();
        lettering(g, '!', 55, 316, 76, '#fff2ce');
        lettering(g, hazardSide > 0 ? '→' : '←', 54, 316, 144, '#562d20');
      }
    });
  }
  for (const { t, m, side } of track.data.braking) postSign(t, side, 2.2, `${m}`);
  postSign(brace.t0 - 14 / track.length, -1, 4.8, '계곡 돌다리', '옛 고갯길');
  for (const area of track.data.leaves) {
    postSign(area.t0 - 70 / track.length, -area.side, 5.2, '낙엽 주의', area.side > 0 ? '오른쪽 미끄럼' : '왼쪽 미끄럼', area.side);
  }
  const arrowMaterials = new Map([-1, 1].map(direction => [direction, signMaterial((g, w, h) => {
    g.fillStyle = '#302e25'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#f6d69d'; g.lineWidth = 11; g.strokeRect(9, 9, w - 18, h - 18);
    g.lineWidth = 23;
    for (const x of [w * .33, w * .66]) {
      g.beginPath(); g.moveTo(x - 34 * direction, h * .26); g.lineTo(x + 30 * direction, h * .50);
      g.lineTo(x - 34 * direction, h * .74); g.stroke();
    }
  })]));
  for (const [i, offsets] of [[0, [-12, 0, 10, 20]], [1, [-27, -9, 7, 23, 39]], [2, [-31, -12, 7, 26, 43]],
    [3, [-12, 12, 32]], [6, [-39, -21, -4, 10, 24]], [7, [-22, -2, 17, 32]]]) {
    const c = track.data.corners[i];
    for (const metres of offsets) {
      const t = c.t0 + metres / track.length, s = track.sampleAt(t);
      const approach = track.sampleAt(t - 24 / track.length);
      const board = place(t, -c.turn * (s.hw + 4.35));
      const aim = approach.pos.clone().sub(board.position);
      board.rotation.y = Math.atan2(aim.x, aim.z);
      const y = Math.max(.34, s.pos.y - board.position.y + .08);
      const centre = y + (metres < 0 ? 2.32 : 1.83);
      box(board, beam, .16, centre + .13, .18, 0, (centre + .13) / 2, 0);
      sign(board, 0, centre, .13, 2.45, 1.24, arrowMaterials.get(c.turn));
    }
  }
  const milestoneT = .145, milestoneSample = track.sampleAt(milestoneT);
  const milestone = place(milestoneT, milestoneSample.hw + 8.1);
  for (const x of [-2.45, 2.45]) {
    for (let row = 0; row < 6; row++) box(milestone, row % 2 ? cap : stone, 1.02, .43, 1.06, x, .33 + row * .46, 0);
    box(milestone, cap, 1.28, .21, 1.25, x, 2.97, 0);
  }
  box(milestone, beam, 4.65, 1.66, .24, 0, 2.25, .11);
  sign(milestone, 0, 2.25, .25, 4.54, 1.63, (g, w, h) => {
    g.fillStyle = '#61422f'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#dec292'; g.lineWidth = 7; g.strokeRect(8, 8, w - 16, h - 16);
    lettering(g, '단풍 고개', 68, w / 2, h * .38, '#f3d7a0');
    lettering(g, '산길 시작', 37, w / 2, h * .75, '#f9e6bf');
  });
  const clearings = [[temple, 19], [pavilion, 16], [overlook, 16], [start.position, 18], [milestone.position, 11]];
  return {
    clearings,
    animate(time) {
      water.uniforms.clock.value = time;
      const race = globalThis.game?.race;
      const count = race?.phase === 'countdown' ? race.lights : 0;
      lights.forEach((lamp, i) => { lamp.material = i < count ? red : off; });
    },
  };
}
