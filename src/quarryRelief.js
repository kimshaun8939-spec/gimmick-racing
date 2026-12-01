import * as THREE from 'three';
import { seededRandom } from './glacierTrack.js';

const { sin, cos, PI } = Math;
const { lerp, smoothstep } = THREE.MathUtils;

// Footlines follow the excavation. Each cross section runs from that foot
// through the working benches, then down the unworked back of the hill.
const cuts = [
  { points: [[-176,-48],[-92,-55],[36,-51],[133,-54],[235,-39]],
    heights: [6,10,5,9], side: 1, base: 2.7, depth: .91, phase: 8, equipment: [.32,.68] },
  { points: [[302,-37],[343,-6],[355,61],[346,132],[312,186]],
    heights: [8,5,10,7,11], side: 1, base: 4.5, depth: 1, phase: 2,
    equipment: [.31,.68], haul: true },
  { points: [[198,224],[211,270],[195,327],[149,377],[82,408]],
    heights: [7,11,6,9], side: 1, base: 7, depth: 1.03, phase: 5, equipment: [.59] },
  { points: [[-164,412],[-104,421],[-22,416],[57,403]],
    heights: [6,8,10,5,11], side: -1, base: 5.6, depth: 1.03, phase: 11,
    equipment: [.34,.67], haul: true },
  { points: [[-241,335],[-277,282],[-294,216],[-276,138],[-273,53],[-236,11]],
    heights: [9,6,8,5], side: 1, base: 4, depth: 1.05, phase: 14, equipment: [.47] },
  { points: [[56,66],[89,60],[125,65],[165,69],[208,84]],
    heights: [5,8,4], side: 1, base: 5, depth: .67, phase: 20, straightSetback: 24 },
  { points: [[-142,307],[-77,303],[-13,301],[50,284],[80,259]],
    heights: [5,7,9], side: 1, base: 4.3, depth: .7, phase: 17, equipment: [.45] },
  { points: [[72,184],[94,188],[121,189],[145,187],[162,180]],
    heights: [4,4], side: -1, base: 5.1, depth: .32, phase: 13, shore: true },
];

const colors = {
  marble: new THREE.Color('#fff8e9'),
  broken: new THREE.Color('#bdc0b7'),
  ledge: new THREE.Color('#e4dcca'),
  dust: new THREE.Color('#9b9585'),
  back: new THREE.Color('#a29e8a'),
  ramp: new THREE.Color('#a99d83'),
};

function meshData() {
  const positions = [], uv = [], color = [];
  function face(a, b, c, tint, vertical) {
    for (const p of [a, b, c]) {
      positions.push(p.x, p.y, p.z);
      uv.push(p.cutU ?? 0, vertical ? p.cutV : -1);
      const shade = tint ?? p.tint;
      color.push(shade.r, shade.g, shade.b);
    }
  }
  function quad(a, b, c, d, tint, vertical = false, reverse = false) {
    if (reverse) {
      face(a, c, b, tint, vertical);
      face(b, c, d, tint, vertical);
    } else {
      face(a, b, c, tint, vertical);
      face(b, d, c, tint, vertical);
    }
  }
  function mesh(material, name) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
    geo.computeVertexNormals();
    const object = new THREE.Mesh(geo, material);
    object.name = name;
    return object;
  }
  return { face, quad, mesh };
}

export function addQuarryRelief(track, root, openGround, material) {
  const stone = meshData();
  const road = meshData();
  const rand = seededRandom(37405);
  const tint = new THREE.Color();
  const crowns = [], chips = [];

  for (const cut of cuts) {
    const { base, depth, phase, shore, side, heights, straightSetback } = cut;
    const axis = new THREE.CatmullRomCurve3(cut.points.map(([x,z]) => new THREE.Vector3(x,0,z)));
    const length = axis.getLength();
    const count = Math.ceil(length / 3.4);
    const bays = Math.max(3, Math.round(length / 47));
    const bayEnds = Array.from({ length: bays + 1 }, (_, i) => axis.getPointAt(i / bays));

    function workingFront(s) {
      const bay = Math.min(bays - 1, Math.floor(s * bays));
      return new THREE.Vector3().lerpVectors(bayEnds[bay], bayEnds[bay + 1], s * bays - bay);
    }

    function profile(s) {
      const u = s * length;
      const p = axis.getPointAt(s), tangent = axis.getTangentAt(s);
      const out = new THREE.Vector3(tangent.z * side, 0, -tangent.x * side);
      const end = smoothstep(s, 0, .125) * (1 - smoothstep(s, .875, 1));
      const recess = cut.haul ? 0 :
        10 * Math.exp(-(((s - .36 - .115 * sin(phase)) / .044) ** 2)) +
        7 * Math.exp(-(((s - .72) / .037) ** 2));
      const face = 4.9 * sin(u * .042 + phase) + 1.45 * cos(u * .123 - phase) + recess;
      const uncut = smoothstep(sin(u * .039 + phase) + .36 * cos(u * .14), .34, .94);
      const front = workingFront(s);
      const square = smoothstep(s, .09, .19) * (1 - smoothstep(s, .81, .91));
      const at = (offset, y, work = 0, cutV = 0) => {
        const q = p.clone().lerp(front, work).addScaledVector(out, offset).setY(y);
        // Shorten the back slope near the pit straight while keeping it continuous.
        if (straightSetback) {
          const shoulder = straightSetback + 8;
          const excess = shoulder - q.z;
          if (excess > 0) q.z = shoulder - 8 * excess / (8 + excess);
        }
        q.cutU = u;
        q.cutV = cutV;
        return q;
      };
      const buried = offset => {
        const q = at(offset, 0);
        q.y = track.heightAt(q.x, q.z) - (shore ? .8 : 1.25);
        return q;
      };
      const foot = buried(face - (shore ? 6 : 13));
      const floor = lerp(foot.y, base, end);
      let offset = lerp(face, .7 * sin(u * .026 + phase), square), y = floor;
      const rows = [foot, at(offset, y, square)];
      const levels = [];
      for (let i = 0; i < heights.length; i++) {
        const crest = i === heights.length - 1;
        const work = crest ? 0 : square;
        const broken = Math.min(1, uncut * (crest ? 1.25 : .78));
        const lip = crest ? 2.26 * sin(u * .16 + i) + .97 * sin(u*.49+i*.8) :
          .33 * sin(u*.047+i*1.3) + .19 * cos(u*.118 + i) + (s-.5) * .78;
        const pitch = lerp(1.3 + .88 * (1 + cos(u*.069 + i)) + broken * (crest ? 9 : 5.5), .15, work) * depth;
        const height = Math.max(4.2, Math.min(11.8, heights[i] + lip * (1 - work)));
        const shelf = (cut.haul ? 11.8 : 8.5) * depth + lerp(1.7, .38, work) * sin(u * .062 + i * 1.9);
        levels.push({ offset, y, pitch });
        rows.push(at(offset + pitch * .37, y + height * end * .48, work, .48));
        offset += pitch;
        y += height * end;
        const bench = .38 * end * (1 - work);
        rows.push(at(offset, y, work, 1), at(offset + shelf * .28, y - bench, work));
        offset += shelf;
        const nextWork = i + 1 === heights.length - 1 ? 0 : work;
        rows.push(at(offset, y - bench * .63, nextWork));
      }
      levels.push({ offset, y });
      rows.push(at(offset + depth * 7, lerp(floor, y, .90)),
        at(offset + depth * 21, lerp(floor, y, .52)), buried(offset + depth * 36));
      // The tapered ends close into the same ground as the foot and back.
      for (const q of rows) q.y = lerp(track.heightAt(q.x, q.z) - 1.12, q.y, end);
      return { at, rows, levels, uncut, square };
    }

    let previous = profile(0);
    for (let i = 1; i <= count; i++) {
      const s = i / count;
      const here = profile(s);
      const r = here.rows;
      const prior = previous.rows;
      for (let j = 0; j < r.length - 1; j++) {
        const band = (j - 1) % 4;
        const wall = j > 0 && j < r.length - 4 && band < 2;
        const work = j > 0 && j < 1 + (heights.length - 1) * 4 ? here.square : 0;
        if (wall) {
          tint.copy(colors.marble).lerp(colors.broken, lerp(.43 + here.uncut * .33, .08, work))
            .multiplyScalar(lerp((band === 0 ? .93 : 1.0) + .037 * cos(i * .55 + j * .72), .99, work));
        } else {
          const palette = j >= r.length - 4 ? colors.back : j === 0 ? colors.dust : colors.ledge;
          tint.copy(palette).multiplyScalar(.95 + .055 * sin(i * .57 + j + phase));
        }
        stone.quad(prior[j], r[j], prior[j+1], r[j+1], tint, wall && work > .42, side < 0);
      }
      if (!shore && i % 2 === 0) {
        for (let j = 0; j < 4; j++) {
          const q = here.at(here.levels[0].offset - 3 - rand() ** 1.6 * 12, 0);
          if (openGround(q.x, q.z, 6)) {
            q.y = track.heightAt(q.x, q.z);
            chips.push({ q, size: .13 + rand() ** 2 * 1.24 });
          }
        }
      }
      previous = here;
    }

    if (cut.equipment) for (const [i,s] of cut.equipment.entries()) {
      const { rows, at, levels } = profile(s);
      const top = levels.at(-1);
      crowns.push({ p: at(top.offset - 2.5, rows.at(-4).y + .32), crane: i === 0, yaw: phase + s * 7 });
    }

    if (cut.haul) {
      let exit;
      const rail = (section, level, fraction) => {
        const lower = section.levels[level], upper = section.levels[level+1];
        const y = lerp(lower.y, upper.y, fraction) + .16;
        // Sink the inside edge into the rising face. The outer bank rests
        // on the lower bench all the way to the next switchback.
        const inner = lower.offset + lower.pitch * fraction + 1.0;
        const outer = inner-7.15;
        const toe = Math.min(outer-2.4-fraction*lower.pitch,lower.offset-2.2);
        const foot = section.at(toe, lower.y-.71);
        if (level === 0) foot.y = Math.min(foot.y, track.heightAt(foot.x,foot.z) - .37);
        return [foot,
          section.at(outer,y), section.at(inner,y)];
      };
      for (let level = 0; level < 3; level++) {
        const start = level % 2 === 0 ? .17 : .83;
        const end = level % 2 === 0 ? .83 : .17;
        const reverse = (side < 0) === (start < end);
        let last = rail(profile(start), level, 0);
        if (exit) {
          // Join the two ramps at the upper bench. The outside edge swings
          // past their ends to form a wide turning pad.
          const corner = profile(start + (start < end ? -.034 : .034));
          const y = (exit[1].y + last[1].y) / 2;
          const halfway = lerp(corner.levels[level-1].offset, corner.levels[level].offset, .5);
          const outside = corner.at(halfway - 4.5, y);
          const inside = exit[2].clone().lerp(last[2], .49);
          inside.y = y;
          for (const tri of [[exit[2], exit[1], outside], [exit[2], outside, inside],
            [inside, outside, last[1]], [inside, last[1], last[2]]]) {
            const [a,b,c] = tri;
            const upward = (b.z-a.z) * (c.x-a.x) > (b.x-a.x) * (c.z-a.z);
            road.face(a, upward ? b : c, upward ? c : b, colors.ramp, false);
          }
          const bottom = outside.clone().setY(corner.levels[level-1].y - .82);
          const turnReverse = (side > 0) === (start > end);
          road.quad(exit[0], bottom, exit[1], outside, colors.ledge, false, turnReverse);
          road.quad(bottom, last[0], outside, last[1], colors.ledge, false, turnReverse);
        }
        const segments = Math.ceil(length * Math.abs(end - start) / 3.4);
        for (let i = 1; i <= segments; i++) {
          const fraction = i / segments;
          const next = rail(profile(lerp(start, end, fraction)), level, fraction);
          tint.copy(colors.ledge).lerp(colors.broken,.16+.10*sin(i*.44+level));
          road.quad(last[0], next[0], last[1], next[1], tint, false, reverse);
          tint.copy(colors.ramp).multiplyScalar(.97 + .035 * cos(i * .67 + level));
          road.quad(last[1], next[1], last[2], next[2], tint, false, reverse);
          for (const k of [.25,.65]) {
            const stripe = (edge, offset) => edge[1].clone().lerp(edge[2], offset).addScaledVector(THREE.Object3D.DEFAULT_UP, .037);
            tint.copy(colors.ramp).multiplyScalar(.76 + .06 * sin(i*.73+k));
            road.quad(stripe(last,k), stripe(next,k), stripe(last,k+.055), stripe(next,k+.055), tint, false, reverse);
          }
          last = next;
        }
        exit = last;
      }
      // The last ramp opens back onto a working bench at its upper end.
      const top = profile(.83);
      const next = rail(top, 3, 0);
      const middle = profile(.862);
      const y = exit[1].y;
      const landing = middle.at(top.levels[3].offset - 6, y);
      const back = middle.at(top.levels[3].offset - 1.6, y);
      for (const [a,b,c] of [[exit[1],landing,exit[2]], [exit[2],landing,back],
        [landing,next[2],back]]) {
        const upward = (b.z-a.z) * (c.x-a.x) > (b.x-a.x) * (c.z-a.z);
        road.face(a, upward ? b : c, upward ? c : b, colors.ramp, false);
      }
    }
  }

  const cliffs = stone.mesh(material, 'quarryContinuousCliffs');
  cliffs.castShadow = cliffs.receiveShadow = true;
  const bankMaterial = material.clone();
  bankMaterial.onBeforeCompile = material.onBeforeCompile;
  bankMaterial.customProgramCacheKey = material.customProgramCacheKey;
  bankMaterial.side = THREE.DoubleSide;
  const ramps = road.mesh(bankMaterial, 'quarrySwitchbacks');
  ramps.receiveShadow = true;
  root.add(cliffs, ramps);

  const lump = new THREE.Object3D();
  const scree = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1,0),
    new THREE.MeshStandardMaterial({ roughness: 1, flatShading: true }), chips.length);
  for (const [i,{q,size}] of chips.entries()) {
    lump.position.copy(q).y += size*.18;
    lump.rotation.set(rand()*PI,rand()*PI,rand()*PI);
    lump.scale.set(size*(1.2+rand()*.7),size*.58,size*(.7+rand()*.5));
    lump.updateMatrix();
    scree.setMatrixAt(i,lump.matrix);
    scree.setColorAt(i,tint.copy(colors.marble).lerp(colors.broken, rand()));
  }
  scree.receiveShadow = true;
  root.add(scree);
  addCrownEquipment(root, crowns);
}

function addCrownEquipment(root, crowns) {
  const steel = new THREE.MeshStandardMaterial({color: '#444a47', roughness: .82});
  const lamp = new THREE.MeshBasicMaterial({color: '#ebbd83'});
  const up = new THREE.Vector3(0,1,0);
  const beam = new THREE.BoxGeometry(1,1,1);
  const supports = [], lights = [];
  for (const {p,crane,yaw} of crowns) {
    const holder = new THREE.Object3D();
    holder.position.copy(p);
    holder.rotation.y = yaw;
    holder.updateMatrixWorld();
    function member(a,b,width,list=supports) {
      a = holder.localToWorld(new THREE.Vector3(...a));
      b = holder.localToWorld(new THREE.Vector3(...b));
      const part = new THREE.Object3D();
      part.position.copy(a).lerp(b, .5);
      part.scale.set(width, a.distanceTo(b), width);
      part.quaternion.setFromUnitVectors(up, b.sub(a).normalize());
      part.updateMatrix();
      list.push(part.matrix);
    }
    if (crane) {
      member([0,-.3,0],[0,9.3,0],.52);
      member([0,1,0],[12.4,7.5,0],.36);
      member([0,9.3,0],[12.4,7.5,0],.12);
      member([12.4,7.5,0],[12.4,3.4,0],.087);
      for (const z of [-3,3]) member([-4,-.45,z],[0,8.7,0],.28);
      member([12.4,3.4,0],[12.4,3,0],.25);
    } else {
      member([0,-.4,0],[0,6.4,0],.29);
      member([-1.33,6.25,0],[1.33,6.25,0],.22);
      for (const x of [-.9,.9]) {
        member([x,5.94,0],[x,6.29,0],.62);
        member([x,6.02,.30],[x,6.24,.30],.46,lights);
      }
    }
  }
  for (const [parts,mat] of [[supports,steel],[lights,lamp]]) {
    const mesh = new THREE.InstancedMesh(beam,mat,parts.length);
    parts.forEach((matrix,i) => mesh.setMatrixAt(i,matrix));
    root.add(mesh);
  }
}

export function addQuarryRidges(root) {
  const landscape = meshData();
  const ranges = [
    { radius: 483, height: 54, phase: 2.8, color: '#7c9099', foot: '#a1adaa', scars: [11,52,121,191,222] },
    { radius: 681, height: 89, phase: .6, color: '#94a5ae', foot: '#aeb9bb', scars: [92,172] },
    { radius: 901, height: 140, phase: 4.1, color: '#abbac3', foot: '#bbc5c8', scars: [] },
  ];
  for (const { radius,height,phase,color,foot,scars } of ranges) {
    const peak = new THREE.Color(color), base = new THREE.Color(foot);
    const chalk = new THREE.Color('#d2d1c5');
    const tint = new THREE.Color();
    const slices = 240;
    const shape = Array.from({length: slices}, (_,i) => {
      const a = i * 2 * PI / slices;
      const rr = radius * (1 + .052 * cos(a*5+phase) + .035 * sin(a*9-phase));
      const skyline = height + (cos(a * 4 + phase) * .26 + sin(a * 7 + phase) * .19 +
        cos(a * 13 - phase) * .105 + sin(a * 23 + phase) * .048) * height;
      const ridge = .033 * cos(a*11 + phase) + .024 * sin(a*17);
      return [[.75,-9], [.87,.26], [.95,.59], [1,1], [1.065,.67], [1.28,-12]].map(([r,h],j) => {
        const dip = ridge + .013 * sin(a*28 + phase + j*.87);
        const x = 41+cos(a)*rr*(r+dip), z = 168+sin(a)*rr*(r+dip);
        const y = h < 0 ? h : h * skyline + (j === 3 ? 0 : height * .054 * sin(a*16+j*.8));
        const p = new THREE.Vector3(x,y,z);
        const shade = .96 + .055 * sin(a*8+phase) + .034 * cos(a*17 + j*.27);
        p.tint = base.clone().lerp(peak,[0,.28,.67,1,.81,.25][j]).multiplyScalar(shade);
        return p;
      });
    });
    for (let i = 0; i < slices; i++) {
      const a = shape[i], b = shape[(i+1)%slices];
      for (let j = 0; j < a.length-1; j++) {
        landscape.quad(a[j], b[j], a[j+1], b[j+1]);
      }
      const cut = scars.findIndex(s => Math.abs(i+.5-s) < (s%2 ? 4 : 6));
      if (cut < 0) continue;
      const band = 1 + cut%2;
      const point = (row, n, crest) => {
        const distance = Math.abs(n-scars[cut]) / (scars[cut]%2 ? 4 : 6);
        const toe = .33 + .084 * cos(n*.72 + phase);
        const upper = crest * Math.max(.045,.41*(1.0-distance ** 1.7)) * (.83+.17*cos(n*1.09));
        const p = row[band].clone().lerp(row[band+1],toe+upper);
        return p.lerp(new THREE.Vector3(41,p.y,168), .0024);
      };
      tint.copy(a[band].tint).lerp(chalk,.47 + .1*cos(i*.66));
      landscape.quad(point(a,i,0),point(b,i+1,0),point(a,i,1),point(b,i+1,1),tint);
    }
  }
  const mesh = landscape.mesh(new THREE.MeshBasicMaterial({
    vertexColors: true, fog: false, side: THREE.DoubleSide, toneMapped: false,
  }), 'quarryDistantRidges');
  root.add(mesh);
}
