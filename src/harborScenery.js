import * as THREE from 'three';
import { reducedGraphics } from './gfxConfig.js';
import { harborShore } from './harborTrack.js';
import { amber, beam, board, box, container, dark, frame, ice, ivory, signTexture, steel, texture, zinc } from './harborKit.js';
import { buildHarborAprons, buildHarborQuayWork } from './harborYard.js';
import { buildHarborSkyline, buildHarborCrossing, moorHarborShip } from './harborHorizon.js';
import { batchHarborScenery } from './harborBatch.js';
import { buildHarborTerminals, quayCrane, terminals } from './harborTerminal.js';

function night(scene, root) {
  scene.background = new THREE.Color('#172536');
  scene.fog = new THREE.Fog('#29384a', 290, 1900);
  scene.traverse(light => {
    if (light.isHemisphereLight) {
      light.color.set('#d4e6ff'); light.groundColor.set('#767574'); light.intensity = 1.62;
    } else if (light.isDirectionalLight) {
      light.color.set('#a6c5eb'); light.intensity = 1.62;
    }
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1900, 32, 18), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: `varying vec3 d; void main() { d=position; gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position,1.); }`,
    fragmentShader: `varying vec3 d;
      float hash(vec2 p) { return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
      float noise(vec2 p) {
        vec2 k=floor(p), u=fract(p);
        u=u*u*(3.-2.*u);
        return mix(mix(hash(k),hash(k+vec2(1.,0.)),u.x),mix(hash(k+vec2(0.,1.)),hash(k+1.),u.x),u.y);
      }
      void main() {
        vec3 v=normalize(d);
        float y=max(v.y,0.);
        vec3 c=mix(vec3(.098,.148,.207),vec3(.011,.022,.051),1.-exp(-y*6.));
        vec3 lamp=normalize(vec3(-.64,.05,.73));
        c+=vec3(.17,.105,.055)*pow(max(0.,dot(v,lamp)),7.)*exp(-y*9.);
        float cloud=0.;
        if(y>.018 && y<.48) {
          vec2 q=v.xz/(y+.12)*vec2(2.3,5.8)+vec2(7.,11.);
          float deck=.57*noise(q)+.27*noise(q*2.13)+.12*noise(q*4.38)+.04*noise(q*9.1);
          cloud=smoothstep(.44,.74,deck)*smoothstep(.018,.115,y)*(1.-smoothstep(.29,.48,y));
          float lit=pow(max(0.,dot(v,lamp)),2.);
          c=mix(c,mix(vec3(.042,.062,.096),vec3(.103,.099,.106),lit*exp(-y*3.5)),cloud*.73);
        }
        vec3 moon=normalize(vec3(-.45,.43,-.74));
        float m=max(0.,dot(moon,v));
        c+=(vec3(.18,.25,.33)*pow(m,145.)+.66*vec3(.82,.90,1.)*smoothstep(.99989,.99995,m))*(1.-cloud*.85);
        vec2 grid=vec2(atan(v.z,v.x),v.y)*158.;
        float star=1.-smoothstep(.04,.14,length(fract(grid)-.5));
        c+=vec3(.45,.57,.7)*star*step(.985,hash(floor(grid)))*smoothstep(.16,.40,y)*(1.-cloud);
        gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  sky.frustumCulled = false;
  sky.renderOrder = -100;
  sky.userData.noBatch = true;
  root.add(sky);
}

function water(root, source, compact) {
  const limit = compact ? Math.min(source.length, 12) : source.length;
  const initial = source.slice(0, limit);
  const uniforms = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { time: { value: 0 } }]);
  uniforms.reflections = { value: initial.map(([x, z, w, cool]) => new THREE.Vector4(x, z, w, cool)) };
  uniforms.reach = { value: initial.map(([, , , , range]) => range ?? 75) };
  const material = new THREE.ShaderMaterial({
    uniforms, fog: true,
    vertexShader: `varying vec3 sea;
      #include <fog_pars_vertex>
      void main(){ sea=(modelMatrix*vec4(position,1.)).xyz; vec4 mvPosition=modelViewMatrix*vec4(position,1.);
      gl_Position=projectionMatrix*mvPosition;
      #include <fog_vertex>
      }`,
    fragmentShader: `varying vec3 sea; uniform float time; uniform vec4 reflections[${limit}]; uniform float reach[${limit}];
      #include <fog_pars_fragment>
      void main(){
        vec2 p=sea.xz;
        float ripple=sin(p.y*.62+p.x*.29+time*1.48+sin(p.x*.093-p.y*.04)*.85)+.52*sin(p.y*1.38-p.x*.32-time*1.13);
        float chop=${compact ? '0.' : 'sin(p.x*.48-p.y*.35+time*.72)*sin(p.y*1.65-time*.89)'};
        vec3 view=normalize(cameraPosition-sea);
        vec3 c=mix(vec3(.011,.026,.043),vec3(.039,.081,.115),pow(1.-max(0.,view.y),2.));
        float filterW=1.-smoothstep(.35,3.1,length(fwidth(p)));
        c+=vec3(.011,.024,.038)*(ripple*.21+chop*.16)*filterW;
        for(int i=0;i<${limit};i++) {
          vec4 lamp=reflections[i];
          vec2 cameraRay=cameraPosition.xz-lamp.xy;
          float len=max(1.,length(cameraRay));
          vec2 toward=cameraRay/len;
          vec2 shadow=p-lamp.xy;
          float d=dot(shadow,toward);
          float side=abs(dot(shadow,vec2(-toward.y,toward.x)) + ripple*1.48*filterW);
          float spread=lamp.z+max(d,0.)*.044;
          if(d < -1.5 || d > reach[i]*2.4 || side > spread*6.) continue;
          float belt=exp(-side/spread)*smoothstep(-1.5,4.5,d)*exp(-max(d,0.)/reach[i]*1.85);
          float glints=max(0.,.27+(ripple*.56+chop*.44)*(.30+.70*filterW));
          c+=belt*glints*mix(vec3(.71,.382,.115),vec3(.147,.50,.76),lamp.w)*.62;
        }
        gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(4400, 4400), material);
  mesh.position.y = harborShore.water;
  mesh.rotation.x = -Math.PI / 2;
  mesh.userData.noBatch = true;
  root.add(mesh);
  const nearest = compact ? source.map(lamp => ({ lamp, distance: 0 })) : null;
  let lastX = Infinity, lastZ = Infinity;
  return (seconds, position) => {
    uniforms.time.value = seconds % 300;
    if (!nearest || !position || (position.x - lastX) ** 2 + (position.z - lastZ) ** 2 < 18 ** 2) return;
    lastX = position.x;
    lastZ = position.z;
    for (const choice of nearest) choice.distance = (choice.lamp[0] - lastX) ** 2 + (choice.lamp[1] - lastZ) ** 2;
    nearest.sort((a, b) => a.distance - b.distance);
    for (let i = 0; i < limit; i++) {
      const [x, z, width, colour, range] = nearest[i].lamp;
      uniforms.reflections.value[i].set(x, z, width, colour);
      uniforms.reach.value[i] = range ?? 75;
    }
  };
}

function cargoShip(root, x, z, direction, hullColor, pattern) {
  const wreck = frame(root, x, harborShore.water - .4, z, direction);
  const hull = new THREE.MeshStandardMaterial({ color: hullColor, roughness: .86 });
  const lining = new THREE.MeshStandardMaterial({ color: '#3e4a56', roughness: .91 });
  const soundings = [[-87, .8], [-76, 10.3], [58, 11.7], [80, 7.8], [93, .45]];
  const top = [...soundings, ...soundings.slice().reverse().map(([a, b]) => [a, -b])];
  const positions = [];
  for (const [a, b] of top) positions.push(a, 5.3 + Math.max(0, Math.abs(a) - 72) * .045, b);
  for (const [a, b] of top) positions.push(a * .95, -1.85, b * .78);
  const indices = [];
  for (let i = 0; i < top.length; i++) {
    const j = (i + 1) % top.length;
    indices.push(i, j, i + top.length, j, j + top.length, i + top.length);
  }
  for (let i = 1; i < top.length - 1; i++) indices.push(0, i, i + 1);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices); geo.computeVertexNormals();
  hull.side = THREE.DoubleSide;
  wreck.add(new THREE.Mesh(geo, hull));
  box(wreck, lining, -3, 5.63, 0, 142, .49, 18.5);
  for (let i = 0; i < 9; i++) for (let j = 0; j < 6; j++) {
    const tier = 1 + (i * 13 + j * 7 + pattern) % 3;
    for (let k = 0; k < tier; k++) container(wreck, -56 + i * 13.1, 5.9 + k * 2.79, (j - 2.5) * 2.71, (i * 2 + j + k + pattern) % 7);
  }
  box(wreck, zinc, -69.5, 9.7, 0, 11, 8.1, 15);
  box(wreck, steel, -70.7, 14.2, 0, 13, 1, 17);
  box(wreck, zinc, -73.9, 15.42, 0, 4.4, 2.32, 4.3);
  beam(wreck, zinc, [-67, 14, 0], [-67, 20.5, 0], .16);
  beam(wreck, zinc, [-67, 19.5, -2], [-67, 19.5, 2.5], .12);
  const port = new THREE.MeshBasicMaterial({ color: '#ff655e', toneMapped: false });
  const starboard = new THREE.MeshBasicMaterial({ color: '#74f7b0', toneMapped: false });
  for (const zSide of [-1, 1]) {
    for (let k = 0; k < 6; k++) box(wreck, k % 3 ? ice : ivory, -74 + k * 1.67, 12.7, zSide * 7.52, 1.19, .66, .08);
    for (let k = 0; k < 8; k++) box(wreck, k === 0 ? (zSide < 0 ? port : starboard) : ivory,
      -66 + k * 17.8, 6.35, zSide * (k === 0 ? 8.4 : 10.5), .85, .38, .21);
    box(wreck, lining, -9, 4.79, zSide * 10.64, 108, .35, .16);
  }
  for (const k of [-67, -12, 42]) {
    beam(wreck, steel, [k, 5.5, 8.9], [k, 10.3, 8.9], .18);
    beam(wreck, steel, [k, 5.5, -8.9], [k, 10.3, -8.9], .18);
    for (const s of [-1, 1]) box(wreck, ivory, k, 10.3, s * 8.99, .69, .34, .28);
  }
}

function lightingTower(root, x, z, y, height, warm, angle = 0) {
  const tower = frame(root, x, y, z, angle);
  const light = warm ? ivory : ice;
  box(tower, zinc, 0, .19, 0, 1.18, .38, 1.08);
  box(tower, dark, 0, height * .5, 0, .26, height, .24);
  box(tower, steel, -.16, height * .5, -.19, .095, height, .14);
  beam(tower, steel, [0, height - 2.1, 0], [.98, height + .13, -.22], .14);
  box(tower, steel, 0, height + .15, 0, 3.03, .20, .33);
  for (const offset of [-1.08, -.36, .36, 1.08]) {
    box(tower, dark, offset, height - .11, .08, .59, .36, .55);
    box(tower, light, offset, height - .19, .38, .44, .18, .07);
  }
  return tower;
}

function cargoYard(track, root) {
  const { floor } = harborShore;
  let value = 1869;
  const random = () => { value = (1664525 * value + 1013904223) >>> 0; return value / 2 ** 32; };
  const slices = track.samples.filter((s, i) => i % 3 === 0);
  const facilities = terminals.map(t => [t.x, t.z, t.width / 2 + 4, t.depth / 2 + 7]);
  facilities.push([34, -48, 123, 20], [250, -90, 43, 14], [159, -154, 30, 27],
    [-44, -112, 28, 21], [-206, 57, 23, 18], [162, 133, 27, 9], [345, -163, 45, 12], [139, 112, 42, 8]);
  for (const x of [-256, -169]) facilities.push([x, -246, 9, 3]);
  function clear(x, z, radius) {
    if (![[-radius, 0], [radius, 0], [0, -radius], [0, radius]].every(([dx, dz]) => track.isLand(x + dx, z + dz))) return false;
    if (facilities.some(([u, v, w, h]) => Math.abs(x - u) < w + radius && Math.abs(z - v) < h + radius)) return false;
    if (track.towers.some(t => Math.hypot(t.x - x, t.z - z) < radius + 1.8)) return false;
    return slices.every(s => {
      const dx = x - s.pos.x, dz = z - s.pos.z;
      const lat = dx * s.right.x + dz * s.right.z;
      return dx * dx + dz * dz > ((lat < 0 ? s.left : s.hw) + radius + 5.1) ** 2;
    });
  }
  // Leave cross aisles between blocks and continuous maintenance access along the rails.
  const yards = [
    [-80, 111, 7, 7, 0, 4], [33, 111, 8, 7, 0, 5], [226, 109, 8, 8, 0, 5], [344, 109, 8, 8, 0, 4],
    [20, 44, 5, 9, 0, 4], [211, 52, 6, 8, 0, 4], [349, 7, 7, 8, 0, 4],
    [-76, -1, 8, 8, 0, 3], [56, -2, 10, 8, 0, 4], [192, 2, 10, 8, 0, 4], [337, -35, 8, 9, 0, 4],
    [-141, -105, 7, 8, 0, 3], [51, -106, 8, 7, 0, 4], [135, -106, 4, 7, 0, 4],
    [-103, -160, 8, 8, 0, 4], [32, -160, 9, 9, 0, 5], [226, -166, 4, 8, Math.PI / 2, 4], [331, -205, 9, 8, 0, 4],
    [-215, -258, 7, 6, 0, 3], [-109, -259, 7, 7, 0, 4], [14, -261, 8, 7, 0, 4], [130, -262, 7, 7, 0, 4], [274, -252, 9, 8, 0, 4],
    [-252, 26, 6, 8, 0, 3], [-329, 31, 4, 5, Math.PI / 2, 3], [-356, 103, 7, 7, Math.PI / 2, 3],
  ];
  let stacks = 0, loaded = 0;
  for (const [x, z, cols, rows, angle, max] of yards) {
    const group = frame(root, x, floor, z, angle);
    for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
      const px = (i - (cols - 1) / 2) * 12.95 + (i >= Math.ceil(cols / 2) ? 3.9 : -3.9);
      const pz = (j - (rows - 1) / 2) * 2.95 + (j >= Math.ceil(rows / 2) ? 3.7 : -3.7);
      const wx = x + px * Math.cos(angle) + pz * Math.sin(angle);
      const wz = z - px * Math.sin(angle) + pz * Math.cos(angle);
      if (!clear(wx, wz, 6.4) || random() < .065) continue;
      stacks++;
      const short = random() < .24;
      const high = Math.min(max, 1 + Math.floor(random() ** .74 * max) + (j > 1 && j < rows - 2 ? 1 : 0));
      const doorAngle = random() < .62 ? 0 : Math.PI;
      for (let k = 0; k < high; k++) {
        loaded++;
        const finish = Math.floor(random() * 10);
        const level = k * 2.79;
        if (short) {
          container(group, px - 3.06, level, pz, finish, 6.02).rotation.y = doorAngle;
          if (k < high - 1 || random() < .61) {
            loaded++;
            container(group, px + 3.06, level, pz, (finish + 3) % 10, 6.02).rotation.y = doorAngle + Math.PI;
          }
        } else {
          container(group, px, level, pz, finish).rotation.y = doorAngle;
        }
      }
    }
  }
  buildHarborTerminals(root, floor);
  const transfer = frame(root, 34, floor, -48, .03);
  const ballast = new THREE.MeshStandardMaterial({ color: '#303943', roughness: .98 });
  const freight = new THREE.MeshStandardMaterial({ color: '#795149', roughness: .9 });
  for (const lane of [-13, 0, 13]) {
    box(transfer, ballast, 0, .017, lane, 234, .034, 4.3);
    for (const side of [-.87, .87]) box(transfer, zinc, 0, .12, lane + side, 234, .15, .10);
    for (let x = -112; x < 114; x += 9.8) box(transfer, steel, x, .047, lane, .26, .084, 3.2);
    for (let i = 0; i < 6; i++) {
      if (lane === 0 && i > 2) continue;
      const x = (i - 2.5) * 15.1 + lane * .8;
      box(transfer, freight, x, .67, lane, 14.15, .53, 2.88);
      for (const axle of [-5, -3.6, 3.6, 5]) box(transfer, dark, x + axle, .33, lane, .43, .58, 2.15);
      container(transfer, x, .94, lane, (i + lane + 14) % 7);
    }
  }
  buildHarborAprons(root, track, floor);
  root.userData.yard = { stacks, loaded };
}

export function buildHarborScenery(track, scene) {
  const root = new THREE.Group();
  root.name = 'harborScenery';
  scene.add(root);
  const { floor, x0, x1, z0, z1 } = harborShore;
  night(scene, root);
  const coast = new THREE.MeshStandardMaterial({ color: '#585966', roughness: .93 });
  const reflections = [];
  box(root, coast, (x0 + x1) / 2, floor - 1.8, z1 + .04, x1 - x0, 3.6, .52);
  box(root, coast, (x0 + x1) / 2, floor - 1.8, z0, x1 - x0, 3.6, .49);
  box(root, coast, x1, floor - 1.8, (z0 + z1) / 2, .49, 3.6, z1 - z0);
  const channel = track.data.bridge.channel;
  for (const z of [channel.z0, channel.z1]) box(root, coast, (x0 + channel.x) / 2, floor - 1.8, z, channel.x - x0, 3.6, .62);
  for (let x = x0 + 8; x < x1; x += 12.5) {
    box(root, steel, x, floor - 1.3, z1 + .4, .64, 2.3, .65);
    box(root, amber, x, floor + .19, z1 - 1.44, .50, .38, .47);
  }
  const berthEdge = z1 + 41;
  for (const [start, end] of [[-126, 105], [154, 389]]) {
    const width = end - start, center = (start + end) / 2;
    box(root, coast, center, floor - 1.2, (z1 + berthEdge) / 2, width, 2.4, berthEdge - z1);
    for (const q of [berthEdge - 6, berthEdge - 45]) box(root, steel, center, floor + .019, q, width - 2, .04, .29);
    for (let x = start + 6; x < end - 5; x += 12.5) {
      box(root, steel, x, floor - .78, berthEdge + .21, 1.14, 1.54, .48);
      box(root, amber, x, floor + .23, berthEdge - .89, .59, .47, .56);
    }
    buildHarborQuayWork(root, start, end, floor, berthEdge);
  }
  const berths = [[-91, berthEdge - 6, 0, 38], [-22, berthEdge - 6, 0, 44], [58, berthEdge - 6, 0, 40],
    [188, berthEdge - 6, 0, 42], [269, berthEdge - 6, 0, 46], [351, berthEdge - 6, 0, 39],
    [-256, z0 + 5, Math.PI, 38], [-169, z0 + 5, Math.PI, 42]];
  berths.forEach(([x, z, rotation, height], i) => {
    quayCrane(root, x, z, floor, rotation, height, i);
    reflections.push([x - 3, z + (rotation ? -17 : 17), 1.85, i % 3 === 1 ? .73 : .09, 103]);
  });
  const ships = [[-9, berthEdge + 18, .002, '#384559', 2], [274, berthEdge + 19, -.004, '#544451', 7],
    [-213, -318, Math.PI + .006, '#364449', 5]];
  for (const ship of ships) {
    const [x, z, bearing] = ship;
    cargoShip(root, ...ship);
    const nearSide = -Math.sign(z) * Math.sign(Math.cos(bearing)) * 10.8;
    for (const [along, width, cool] of [[-68, 1.2, .84], [-12, .92, 0], [42, 1.1, .16]]) {
      reflections.push([x + along * Math.cos(bearing) + nearSide * Math.sin(bearing),
        z - along * Math.sin(bearing) + nearSide * Math.cos(bearing), width, cool, 96]);
    }
  }
  moorHarborShip(root, ships[0], berthEdge - 1.1, floor);
  moorHarborShip(root, ships[1], berthEdge - 1.1, floor);
  moorHarborShip(root, ships[2], z0 + 1.1, floor);
  buildHarborSkyline(root);
  reflections.push(...buildHarborCrossing(root));
  const animateWater = water(root, reflections, reducedGraphics());
  cargoYard(track, root);
  for (const { x, z, y, height, warm, angle } of track.towers) {
    lightingTower(root, x, z, y, height, warm, angle);
  }

  const bridge = track.data.bridge;
  const bridgeDeck = track.span(bridge.from, bridge.to);
  for (const side of [-1, 1]) {
    const rail = s => side * (s.hw + 3.05);
    track.strip(bridgeDeck, s => [[rail(s), -.25], [rail(s), -1.75]], steel);
    track.strip(bridgeDeck, s => [[rail(s) - .11, .79], [rail(s) + .11, .79]], ice);
    const x = -285 + side * 12.1;
    const points = [[-130, 7.5], [-119, 12.8], [-106, 15.0], [-89, 15.0], [-76, 12.8], [-64, 7.0]];
    for (const [i, [z, y]] of points.entries()) {
      const deck = track.sampleAt((bridge.from + bridge.to) / 2).pos.y;
      if (i) {
        const [oldZ, oldY] = points[i - 1];
        beam(root, zinc, [x, oldY, oldZ], [x, y, z], .47);
        beam(root, steel, [x, y, z], [x, Math.min(deck + .48, oldY), oldZ], .27);
      }
      if (i > 0 && i < points.length - 1) beam(root, zinc, [x, deck + .42, z], [x, y, z], .35);
      if (i === 2 || i === 3) box(root, ice, x - side * .24, y - .42, z, .20, .22, .65);
    }
  }
  for (const z of [-106, -89]) {
    box(root, steel, -285, 14.93, z, 24.8, .45, .48);
    box(root, ice, -285, 14.67, z, 9.5, .13, .16);
  }
  for (const z of [channel.z0 - 4, channel.z1 + 4]) {
    for (const side of [-1, 1]) {
      box(root, coast, -285 + side * 9, 1.9, z, 2.5, 11.4, 3.25);
      beam(root, steel, [-285 + side * 9, 4.3, z], [-285 + side, 6.7, z], .54);
    }
    box(root, steel, -285, 5.78, z, 23.9, .88, 2.38);
  }

  const facing = (t, lat) => {
    const s = track.sampleAt(t), p = track.surf(s, lat);
    return frame(root, p.x, p.y, p.z, Math.atan2(-s.tan.x, -s.tan.z));
  };
  const start = facing(0, 0);
  for (const x of [-13.8, 13.8]) box(start, amber, x, 3.6, 0, .75, 7.6, .9);
  box(start, steel, 0, 6.66, 0, 28.8, 1.04, 1.04);
  box(start, dark, 0, 8.86, 0, 17.5, 3.52, .45);
  board(start, signTexture('HARBOR', '야간 컨테이너 항구 · PORT CIRCUIT'), 0, 8.87, .248, 17.37, 3.40);
  const off = new THREE.MeshBasicMaterial({ color: '#463d48' });
  const red = new THREE.MeshBasicMaterial({ color: '#ff574c', toneMapped: false });
  const lamps = Array.from({ length: 5 }, (_, i) => {
    const x = (2 - i) * 1.3;
    box(start, dark, x, 5.92, .14, 1.13, .56, .76);
    const lamp = box(start, off, x, 5.9, .55, .68, .24, .09);
    lamp.userData.noBatch = true;
    return lamp;
  });

  const signs = new Map();
  function roadSign(t, side, key, map, width, height) {
    const s = track.sampleAt(t), sign = facing(t, side * ((side < 0 ? s.left : s.hw) + 3.85));
    if (!signs.has(key)) signs.set(key, new THREE.MeshBasicMaterial({ map: map(), toneMapped: false }));
    box(sign, steel, 0, height * .5, -.10, .16, height + .13, .18);
    box(sign, dark, 0, height, 0, width + .15, width * .36, .14);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(width, width * .34), signs.get(key));
    face.position.set(0, height, .085);
    sign.add(face);
  }
  const turnFace = side => texture(384, 128, (g, w, h) => {
    g.fillStyle = '#31291e'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#ffe099'; g.lineWidth = 6; g.strokeRect(3, 3, w - 6, h - 6);
    g.lineCap = 'square'; g.lineWidth = 19;
    for (const x of [85, 185, 285]) {
      g.beginPath();
      g.moveTo(x - side * 22, 32); g.lineTo(x + side * 24, 64); g.lineTo(x - side * 22, 96);
      g.stroke();
    }
  });
  const brakeFace = (m, corner) => texture(288, 112, (g, w, h) => {
    g.fillStyle = '#182531'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#ffda90'; g.lineWidth = 5; g.strokeRect(3, 3, w - 6, h - 6);
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#ffe7b4';
    g.font = '850 72px sans-serif'; g.fillText(corner === 'T6' ? `${m} ←` : String(m), w / 2, 46, w - 22);
    g.font = '700 24px sans-serif'; g.fillText(corner, w / 2, 89);
  });
  for (const { t, side, corner, m } of track.data.braking) {
    roadSign(t, side, `${corner} ${m}`, () => brakeFace(m, corner), corner === 'T6' ? 3.8 : 2.78, 2.52);
  }
  const earlyTurns = { T3: 46, T6: 96, T8: 29, T9: 36, T10: 12 };
  for (const c of track.data.corners) {
    const lead = earlyTurns[c.id];
    if (lead) {
      roadSign(c.t0 - lead / track.length, -c.turn, `${c.id} advance`,
        () => signTexture(c.turn > 0 ? '→' : '←', c.id === 'T6' ? 'T6 · 내리막 100 m' : c.id, '#ffe19a'), 4.36, 3.12);
    }
    for (let i = 0; i < 3; i++) {
      const near = c.t0 + (3 + i * 11) / track.length;
      roadSign(near, -c.turn, `turn ${c.turn}`, () => turnFace(c.turn), lead ? 3.9 : 3.35, lead ? 2.78 : 2.48);
    }
  }
  batchHarborScenery(root);

  return {
    colliders: [], collidersNear: () => [], addCollider() {},
    collideCar(car) { track.harborGate?.collide(car); },
    animate(seconds, dt, car) {
      animateWater(seconds, car?.pos);
      const race = globalThis.game?.race;
      for (let i = 0; i < lamps.length; i++) lamps[i].material = race?.phase === 'countdown' && i < race.lights ? red : off;
    },
  };
}
