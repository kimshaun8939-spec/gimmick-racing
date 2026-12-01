// 운전석에만 보이는 조종 장치와 실내. 차 겉모양이나 충돌에는 포함하지 않는다.
import * as THREE from 'three';
import { at, bx, kit } from './carBody_hyper.js';
import { createCockpitInstruments } from './cockpitInstruments.js';

const haloOff = typeof location !== 'undefined' && new URLSearchParams(location.search).get('halo') === 'off';
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);
const { clamp, lerp } = THREE.MathUtils;
const FIT = {
  longtail: { kind: 'canopy', eye: [.13, .14], fov: -6, half: .66, cowl: [-.44, 1.19], roof: [.235, .40], noseRoom: .22, dash: '#31282c' },
  trident: { kind: 'canopy', eye: [.12, .13], fov: -5, half: .54, cowl: [-.47, 1.05], roof: [.21, .36], noseRoom: .27, dash: '#26393a', electric: true },
  crossback: { kind: 'cabin', eye: [.15, .13], fov: -4, half: .75, cowl: [-.52, 1.15], roof: [.24, .59], noseRoom: .27, dash: '#252f3d', cutFloor: true },
  targa: { kind: 'cabin', eye: [.115, .14], fov: -5, half: .69, cowl: [-.46, .96], roof: [.19, .38], noseRoom: .24, dash: '#3b3145', analog: true },
  trail: { kind: 'cabin', eye: [.135, .10], fov: -2, half: .69, cowl: [-.54, .82], roof: [.245, .56], noseRoom: .33, dash: '#3b3b31', analog: true, cutFloor: true },
  notch: { kind: 'cabin', eye: [.125, .11], fov: -3, half: .69, cowl: [-.51, 1.02], roof: [.24, .44], noseRoom: .29, dash: '#49382d', analog: true },
  f1:       { kind: 'formula', eye: [.10, .20], fov: -7, rim: .335, dash: '#20252b', halo: { width: 1, length: 1, nose: .94, stalk: .83, stalkOffset: .008 } },
  proto:    { kind: 'formula', eye: [.12, .23], fov: -6, rim: .355, dash: '#262a30', halo: { width: 1.08, length: 1.04, nose: 1.02, stalk: .72 } },
  rocket:   { kind: 'formula', eye: [.10, .19], fov: -6, rim: .350, dash: '#25252e', halo: { width: .92, length: 1.08, nose: 1.08, stalk: .55 } },
  // 카울은 눈 기준 높이와 앞 거리, 지붕은 앞유리 위쪽 모서리의 높이와 앞 거리.
  gt:       { kind: 'cabin', eye: [.15, .11], fov: -5, half: .85, cowl: [-.305, 1.21], roof: [.43, .93], noseRoom: .20, dash: '#262932' },
  rally:    { kind: 'cabin', eye: [.18, .09], fov: -4, half: .81, cowl: [-.34, 1.27], roof: [.46, .93], noseRoom: .27, dash: '#34393c', cutFloor: true },
  muscle:   { kind: 'cabin', eye: [.18, .11], fov: -4, half: .87, cowl: [-.34, 1.17], roof: [.44, .96], noseRoom: .23, dash: '#38312b', analog: true, cutFloor: true },
  hatch:    { kind: 'cabin', eye: [.19, .08], fov: -3, half: .77, cowl: [-.35, 1.22], roof: [.46, .92], noseRoom: .27, dash: '#303138', cutFloor: true },
  truck:    { kind: 'cabin', eye: [.21, .05], fov: -2, half: .88, cowl: [-.455, .99], roof: [.46, .99], noseRoom: .34, dash: '#393733', analog: true },
  van:      { kind: 'cabin', eye: [.22, .02], fov: -2, half: .74, cowl: [-.509, .91], roof: [.43, .91], noseRoom: .39, dash: '#3e3730', analog: true },
  wedge:    { kind: 'cabin', eye: [.16, .17], fov: -7, half: .82, cowl: [-.37, 1.23], roof: [.43, .93], noseRoom: .22, dash: '#302831' },
  hyper:    { kind: 'canopy', eye: [.22, .18], fov: -7, half: .72, cowl: [-.408, 1.33], roof: [.41, .85], noseRoom: .22, dash: '#28263a' },
  ev:       { kind: 'canopy', eye: [.20, .17], fov: -6, half: .75, cowl: [-.418, 1.35], roof: [.42, .88], noseRoom: .24, dash: '#26363d' },
  roadster: { kind: 'roadster', eye: [.16, .16], fov: -4, half: .72, cowl: [-.389, 1.11], noseRoom: .33, dash: '#58382a', analog: true },
  buggy:    { kind: 'frame', eye: [.13, .20], fov: -3, rim: .326, dash: '#292e33' },
  kart:     { kind: 'frame', eye: [.07, .22], fov: -5, rim: .282, dash: '#2b3036' },
};

// 보닛 위치를 계산할 때 쓰던 기준점. 새 좌석과 별개로 그 시점의 구도를 유지한다.
export function legacyCockpitEye(A, style) {
  const [x, y, z] = A.helmet;
  const closed = FIT[style]?.kind === 'cabin';
  return V(x, y + (closed ? .17 : style === 'hyper' ? .22 : .16), z + .2);
}

// 차고에서 쓰는 프레이밍 상자는 이전에 레이어 9까지 재었다.
// 그때의 바깥 경계만 빈 메시로 전달해 사진 구도를 맞춘다.
export function addLegacyCockpitBounds(body, A, style) {
  const closed = FIT[style]?.kind === 'cabin';
  const wide = ['hyper', 'proto', 'ev'].includes(style);
  const f = Math.fround;
  const half = closed ? .82 + f(.0225)*Math.cos(.14) + f(.56)*Math.sin(.14) : wide ? .54 + f(.22) : f(.44);
  const top = closed ? .67 + f(.035) : -.38 + f(.212)*.83;
  const front = closed ? .96 + f(.04) : wide ? 1.04 + f(.435) : .77 + f(.17);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(0), 3));
  geo.boundingBox = new THREE.Box3(V(-half, closed ? -.38 - f(.222)*.83 : -.47 - f(.09), .401), V(half, top, front));
  const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ visible: false }));
  mesh.name = 'thumbnail-framing-bounds';
  mesh.layers.disableAll();
  mesh.userData.fpBoundsOnly = true;
  mesh.position.copy(legacyCockpitEye(A, style));
  body.add(mesh);
}

const surface = (color, roughness = .87, metalness = 0, glow = .16) =>
  new THREE.MeshStandardMaterial({ color, roughness, metalness, emissive: color, emissiveIntensity: glow });
const capsule = (radius, h, x, y, z, rz = 0) =>
  new THREE.CapsuleGeometry(radius, h, 3, 8).rotateZ(rz).translate(x, y, z);
const tube = (points, r, segments = 14) =>
  new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(p => V(...p))), segments, r, 7, false);

function panel(top, bottom) {
  const p = top.concat(bottom).map(v => V(...v));
  // 아래와 뒤쪽도 닫아 둬서 좌석이 좌우로 조금 움직여도 빈틈이 보이지 않는다.
  const triangles = [0,2,1,0,3,2, 4,5,6,4,6,7, 0,1,5,0,5,4, 1,2,6,1,6,5,
    2,3,7,2,7,6, 3,0,4,3,4,7];
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(triangles.flatMap(i => p[i].toArray()), 3));
  geo.computeVertexNormals();
  return geo;
}

function laidDash(bin, dash, x, w, near, far, y, depth) {
  const top = [[x-w,y-.08,near],[x+w,y-.08,near],[x+w*.88,y,far],[x-w*.88,y,far]];
  bin.put(dash, panel(top, top.map(([x,y,z]) => [x,y-depth,z])));
}

function drawMirror(bin, m, x, y, z, width, height, angle = 0) {
  bin.put(m.rubber, rounded(width + .014, height + .014, .025, .012, x, y, z, angle));
  bin.put(m.mirror, rounded(width, height, .003, .009, x, y, z-.016, angle));
  bin.put(m.glint, bx(width*.76, .003, .002, x, y+height*.35, z-.019, 0, angle));
}

function rounded(w, h, d, r, x, y, z, angle = 0) {
  const a = w/2, b = h/2;
  const s = new THREE.Shape();
  s.moveTo(-a+r,-b);
  s.lineTo(a-r,-b);
  s.quadraticCurveTo(a,-b,a,-b+r);
  s.lineTo(a,b-r);
  s.quadraticCurveTo(a,b,a-r,b);
  s.lineTo(-a+r,b);
  s.quadraticCurveTo(-a,b,-a,b-r);
  s.lineTo(-a,-b+r);
  s.quadraticCurveTo(-a,-b,-a+r,-b);
  return new THREE.ExtrudeGeometry(s, { depth:d, bevelEnabled:false, curveSegments:3 })
    .translate(0,0,-d/2).rotateY(angle).translate(x,y,z);
}

function buildCabin(bin, m, fit, look, eye) {
  const { half: h, kind } = fit;
  const center = -eye.x;
  const canopy = kind === 'canopy';
  const roadster = kind === 'roadster';
  const tall = ['truck', 'van'].includes(look.style);
  const rally = look.style === 'rally';
  const electric = look.style === 'ev' || fit.electric;
  const [dashY, dashZ] = fit.cowl;
  const lipY = tall ? -.405 : -.371;
  const dashTop = [[center-h,lipY,.65],[center+h,lipY,.65],
    [center+h*.90,dashY,dashZ],[center-h*.90,dashY,dashZ]];
  bin.put(m.dash, panel(dashTop, dashTop.map(([x,y,z]) => [x,y-.26,z])));
  bin.put(m.rubber, bx(h*1.81,.020,.040,center,dashY-.009,dashZ-.015));
  bin.put(m.rubber, rounded(h*1.91,.030,.038,.012,center,lipY-.012,.655));
  bin.put(m.trim, bx(h*1.73,.005,.010,center,lipY-.012,.633));

  const [topY, topZ] = fit.roof ?? [-.105, .93];
  const roofHalf = h * (tall ? .69 : canopy ? .71 : .72);
  const stockMirrors = ['rally', 'hatch', 'muscle', 'ev'].includes(look.style);
  for (const side of [-1, 1]) {
    const x = center + side*h*(tall ? .81 : .90);
    const topX = center + side*roofHalf;
    const footZ = dashZ-.047;
    const footY = lerp(lipY,dashY,(footZ-.65)/(dashZ-.65));
    const foot = [x,footY-.016,footZ];
    if (!roadster) {
      const pillar = [foot, [lerp(x,topX,.49),lerp(footY,topY,.5),lerp(footZ,topZ,.48)], [topX,topY,topZ]];
      const pillarRadius = canopy ? .025 : side < 0 ? .023 : .027;
      bin.put(m.rubber, tube(pillar,pillarRadius,8));
      bin.put(m.dash, tube([[topX,topY,topZ], [center+side*roofHalf*1.12,topY+.027,.46],
        [center+side*h*.91,topY+.06,-.22]], electric?.026:.035, 9));
      if (rally) bin.put(m.cage, tube([
        [x-side*.027,footY-.017,footZ-.025],
        [lerp(x,topX,.49)-side*.027,lerp(footY,topY,.5),lerp(footZ,topZ,.48)-.025],
        [topX-side*.027,topY-.014,topZ-.025],
        [center+side*roofHalf,topY+.02,-.25]], .015));
    } else {
      const mid = center+side*.30;
      bin.put(m.rubber, tube([[mid+side*.23,dashY,dashZ],[mid+side*.22,topY-.035,topZ+.035],
        [mid+side*.17,topY,topZ],[mid-side*.18,topY,topZ],[mid-side*.23,dashY,dashZ]], .010, 12));
    }
    bin.put(m.dash, tube([foot, [center+side*h,lipY+.008,.56], [center+side*h,lipY+.025,-.24]], .040, 10));
    bin.put(m.dash, bx(.085,.24,.83,center+side*h,lipY-.10,.22));
    bin.put(m.rubber, bx(.086,.024,.25,center+side*h,lipY-.03,.32));
    bin.put(m.trim, bx(.011,.008,.12,center+side*(h-.038),lipY-.036,.30));
    if (!stockMirrors) {
      const mx = x+side*.105, my = dashY+(roadster?.13:.095);
      drawMirror(bin, m, mx, my, dashZ+.055, roadster?.087:tall?.147:.116, roadster?.064:tall?.075:.050, side*.18);
      bin.put(m.rubber, tube([foot,[mx,my-.02,dashZ+.055]], .012, 3));
    } else if (electric) {
      // 볼트의 가는 카메라 미러 끝에 운전자 쪽 뒷면을 연결한다.
      drawMirror(bin,m,center+side*.895,-.285,.956,.067,.040,side*.16);
    }
  }
  if (!roadster) {
    bin.put(m.rubber, bx(roofHalf*2,.042,.069,center,topY,topZ));
    bin.put(m.dash, bx(roofHalf*1.99,.041,.24,center,topY+.034,topZ-.095,.08));
    bin.put(m.rubber, bx(.023,.072,.025,center,topY-.041,topZ));
    drawMirror(bin,m,center,topY-.070,topZ,tall?.239:.198,.043);
  }
  if (tall || look.style === 'gt') {
    for (const x of [-.29,.26]) {
      bin.put(m.rubber, tube([[center+x-.16,dashY+.014,dashZ-.091],
        [center+x+.001,dashY+.034,dashZ-.089],[center+x+.14,dashY+.044,dashZ-.086]], .007, 6));
    }
  }

  // 조수석 쪽에 차마다 다른 장치. 주 계기보다 낮게 배치한다.
  if (rally) {
    const x = center-.33, y = lipY+.063;
    bin.put(m.rubber, rounded(.244,.132,.058,.016,x,y,.77));
    bin.put(m.nav, bx(.209,.094,.007,x,y,.737));
    bin.put(m.trim, tube([[x-.076,y-.021,.73],[x-.02,y+.008,.73],[x+.025,y-.014,.73],[x+.077,y+.019,.73]], .005, 9));
  } else if (electric) {
    bin.put(m.rubber, rounded(.94,.024,.043,.011,center,lipY+.012,.70));
    bin.put(m.trim, bx(.85,.005,.008,center,lipY+.012,.675));
  } else {
    const vents = tall ? [-.47, -.22, .43] : [-.47, -.29];
    for (const x of vents) {
      bin.put(m.rubber, rounded(tall?.21:.13,.028,.036,.009,center+x,lipY+.012,.685));
      for (const y of [lipY+.007,lipY+.017]) bin.put(m.trim, bx(tall?.17:.102,.002,.004,center+x,y,.665));
    }
  }
}

// 단면 사이를 잇고, 같은 법선을 쓰면서 어두운 아랫면에만 다른 재질을 입힌다.
function skin(bin, sections, paint, underside = paint, darkFaces = []) {
  const sides = sections[0].length;
  const bright = [], dark = [];
  for (let i = 0; i < sections.length - 1; i++) {
    for (let j = 0; j < sides; j++) {
      const a = i * sides + j, b = i * sides + (j + 1) % sides;
      const faces = darkFaces.includes(j) ? dark : bright;
      faces.push(a, a + sides, b, b, a + sides, b + sides);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(sections.flat(2), 3));
  geometry.setIndex(bright.concat(dark));
  geometry.computeVertexNormals();
  geometry.setIndex(bright);
  bin.put(paint, geometry);
  if (dark.length) {
    const lining = new THREE.BufferGeometry();
    lining.setAttribute('position', geometry.attributes.position);
    lining.setAttribute('normal', geometry.attributes.normal);
    lining.setIndex(dark);
    bin.put(underside, lining);
  }
}

// 고리의 굵기를 유지하면서 좌우와 가운데 접합부를 둥글게 잇는다.
function smoothSections(sections, segments) {
  const edges = sections[0].map((_, i) =>
    new THREE.CatmullRomCurve3(sections.map(section => V(...section[i]))));
  return Array.from({ length: segments + 1 }, (_, i) =>
    edges.map(edge => edge.getPoint(i / segments).toArray()));
}

function buildFormula(bin, m, fit, eye, paint) {
  const center = -eye.x;
  const { width, length, nose, stalk, stalkOffset = 0 } = fit.halo;
  const mountZ = nose + .12;
  const cowl = [
    // 앞뒤 위치, 안쪽과 바깥쪽 너비, 두 가장자리의 높이
    [.24, .275, .53, -.31, -.32],
    [.56, .290, .58, -.252, -.277],
    [.74, .235, .55, -.237, -.265],
    [nose-.065, .075, .46, -.235, -.247],
    [nose+.005, 0, .41, -.230, -.240],
    [mountZ, 0, .33, -.227, -.239],
    [mountZ+.23, 0, .30, -.318, -.342],
    [mountZ+.48, 0, .26, -.457, -.47],
  ];
  for (const side of [-1, 1]) {
    const sections = cowl.map(([z, inner, outer, y, edgeY]) => {
      const section = [
        [inner, y-Math.min(.034, inner*.15)], [inner+Math.min(.012, inner*.16), y], [lerp(inner, outer, .40), lerp(y, edgeY, .35)],
        [outer-.022, edgeY], [outer, edgeY-.024], [outer-.015, edgeY-.15], [inner, y-.20],
      ];
      return (side < 0 ? section.reverse() : section).map(([x, y]) => [center+side*x*width, y, z]);
    });
    skin(bin, smoothSections(sections, 28), paint, m.dash, side < 0 ? [0, 6] : [5, 6]);
    const mx = center+side*.72*width, mz = .87*length;
    bin.put(m.rubber, tube([[center+side*.52*width,-.265,.67],[mx,-.128,mz]], .009, 6));
    drawMirror(bin, m, mx, -.105, mz, .133, .054, side*.14);
  }
  laidDash(bin, m.dash, center, .32*width, .35, mountZ, -.393, .13);

  if (haloOff) return;
  const isDark = Math.max(paint.color.r, paint.color.g, paint.color.b) < .025;
  const lining = surface(paint.color.clone().lerp(new THREE.Color(isDark ? '#454a52' : '#292d33'), isDark ? .84 : .52),
    .6, .04, isDark ? .42 : .30);
  const crown = isDark ? .376 : .370;
  // 같은 단면을 좌우로 이어 간다. 아래쪽 높이는 거리와 함께 낮아져 눈앞에서 한 곡선으로 보인다.
  const profile = [
    [-.061,.096], [-.061,.013], [-.049,0], [.043,0],
    [.055,.012], [.055,.096], [.043,.108], [-.049,.108],
  ];
  const ring = Array.from({ length: 61 }, (_, i) => {
    const u = i / 30 - 1;
    const x = .71*u;
    const z = .66-.27*u*u;
    const y = (z+.043)*length*(crown-.067*u*u);
    const angle = Math.atan(.54*u/.71);
    return profile.map(([depth,h]) => [
      center+(x+Math.sin(angle)*depth)*width, y+h, (z+Math.cos(angle)*depth)*length,
    ]);
  });
  skin(bin, ring, paint, lining, [1, 2, 3]);

  const ringY = (.66+.043)*length*crown;
  // 먼 쪽 폭을 거리에 맞춰 보정하고 고리 접합부만 조금 넓힌다.
  const pillar = [0, .87, .93, 1].map(t => {
    const y = lerp(-.258, ringY+.024, t);
    const z = lerp(mountZ, .699*length, t);
    const flare = THREE.MathUtils.smoothstep(t, .87, 1);
    const w = z*.013*stalk*width*(1+.54*flare);
    const d = .014*length;
    return [
      [-.73,-1], [.73,-1], [1,-.66], [1,.66], [.73,1], [-.73,1], [-1,.66], [-1,-.66],
    ].map(([x,k]) => [(center-stalkOffset)*z+x*w, y, z+k*d]);
  });
  skin(bin, pillar, paint, lining, [1, 2, 6, 7]);
}

function buildOpen(bin, m, look, eye, bodyMaterial) {
  const center = -eye.x;
  const kart = look.style === 'kart';
  const h = kart ? .32 : .51;
  if (kart) laidDash(bin, m.dash, center, h, .61, .84, -.37, .13);
  for (const side of [-1, 1]) {
    const x = center + side*h;
    const y = kart ? -.37 : -.31;
    bin.put(bodyMaterial, tube([[x*1.12,y-.115,.21],[x,y,.67],[x*.9,y-.015,1.17]], kart?.018:.023));
  }
  if (!kart) {
    const y = .36;
    bin.put(bodyMaterial, tube([[center-.66,-.28,.68],[center-.60,.19,.57],[center-.51,y,.64],[center+.51,y,.64],[center+.60,.19,.57],[center+.66,-.28,.68]], .026, 22));
  } else {
    bin.put(m.rubber, tube([[-.32,-.38,1.12],[-.24,-.32,.92],[0,-.31,.88],[.24,-.32,.92],[.32,-.38,1.12]], .018));
  }
}

export function buildCockpit({ body, A, look }) {
  const fit = FIT[look.style] || FIT.f1;
  const formula = fit.kind === 'formula';
  const bare = fit.kind === 'frame';
  const onWheel = formula || bare;
  const [x, y, z] = A.helmet;
  const eye = V(x + (formula ? .047 : 0), y + fit.eye[0], z + fit.eye[1]);
  const interior = new THREE.Group();
  interior.name = 'driver-cockpit';
  interior.userData.fpInterior = true;
  interior.position.copy(eye);
  body.add(interior);
  const add = (geo, mat, x, y, z, parent = interior) => {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    mesh.layers.set(9);
    mesh.userData.fpInterior = true;
    parent.add(mesh);
    return mesh;
  };
  const accent = new THREE.Color(look.trim).lerp(new THREE.Color('#c9e6ed'), .4);
  const m = {
    dash: surface(fit.dash,.87,0,fit.cowl ? .48 : .16),
    rubber: fit.cowl ? surface('#20252e',.94,0,.35) : surface('#161a20',.94),
    trim: surface(accent, .62, .18),
    mirror: surface('#607f91', .24, .41, .31), glint: surface('#94a5ad', .38, .22, .22),
    cage: surface('#a6aaa9', .59, .21), nav: surface('#1d3634', .7, 0, .26),
  };
  const cabin = kit(add, interior);
  if (formula) buildFormula(cabin, m, fit, eye, surface(look.body, .55, .17, .26));
  else if (bare) buildOpen(cabin, m, look, eye, surface(look.body, .53, .18));
  else buildCabin(cabin, m, fit, look, eye);

  const wheel = new THREE.Group();
  const rearward = look.style === 'van' ? .02 : 0;
  wheel.position.set(0, formula ? -.225 : bare ? -.283 : -.354, onWheel ? .56 : .61 - rearward);
  wheel.rotation.x = -.16;
  interior.add(wheel);
  const rimPivot = new THREE.Group();
  wheel.add(rimPivot);
  const wheelKit = kit(add, rimPivot);
  const width = fit.rim ?? (fit.kind === 'canopy' ? .355 : .375);
  const gripX = width / 2;
  const radius = gripX + .012;
  if (formula) {
    wheelKit.put(m.rubber, capsule(.026,.105,-gripX,0,0,.13), capsule(.026,.105,gripX,0,0,-.13));
    wheelKit.put(m.dash, bx(width*.95,.125,.066,0,.007,.003), bx(width*.9,.025,.057,0,.061,.006));
    for (const side of [-1,1]) wheelKit.put(m.trim, bx(.018,.046,.03,side*(gripX-.027),.036,.041));
  } else {
    const rimMat = fit.kind === 'roadster' ? surface('#81563e', .53, .08) : m.rubber;
    wheelKit.put(rimMat, new THREE.TorusGeometry(radius,.016,9,36).scale(1, .80, 1));
    wheelKit.put(m.dash, bx(width*.9,.033,.04,0,-.005,.002), bx(.038,.108,.043,0,-.052,0));
    wheelKit.put(m.trim, bx(.019,.022,.024,0,radius*.8,0));
  }
  const glove = surface('#2b323c',.98,0,fit.cowl ? .38 : .16);
  const piping = surface(new THREE.Color(look.accent).lerp(new THREE.Color('#30353c'), .80), .96);
  const grips = [];
  for (const side of [-1, 1]) {
    const px = side*(gripX+.007);
    wheelKit.put(glove, at(new THREE.SphereGeometry(1,10,8).scale(.040,.050,.031),px,-.012,-.029));
    wheelKit.put(glove, capsule(.013,.022,px-side*.024,.015,-.039,side*.43));
    for (let i=0;i<4;i++) {
      const fy = -.036+i*.017;
      wheelKit.put(glove, capsule(.011,.025,px+side*.012,fy,-.001,Math.PI/2));
      wheelKit.put(piping, bx(.027,.004,.005,px+side*.005,fy,-.055,0,0,side*.1));
    }
    wheelKit.put(piping, capsule(.023,.007,px+side*.009,-.046,-.038,side*.40));
    const sleeve = add(new THREE.CylinderGeometry(.032,.060,1,10), glove,0,0,0);
    sleeve.userData.dynamic = true;
    grips.push({ sleeve, wrist:V(px+side*.01,-.043,-.045), elbow:V(side*(onWheel?.24:.29),-.49,.02) });
  }
  cabin.flush(false);
  wheelKit.flush(false);

  const dial = createCockpitInstruments(fit.analog ? 'analog' : 'digital', '#' + accent.getHexString());
  const electric = look.style === 'ev' || fit.electric;
  const size = onWheel ? (formula ? .245 : .150) : electric ? .49 : fit.analog ? .37 : .35;
  const height = size * (electric ? .27 : formula ? .40 : .45);
  const screen = add(new THREE.PlaneGeometry(size,height), dial.material, 0, 0, 0, onWheel ? rimPivot : interior);
  screen.rotation.y = Math.PI;
  if (onWheel) {
    screen.position.set(0, formula ? .012 : .022, formula ? -.032 : -.023);
    if (!formula) add(bx(size+.014,height+.014,.030),m.dash,0,.022,.002,rimPivot);
  } else {
    const panelY = fit.analog ? -.195 : -.203, panelZ = electric ? .87 : .832;
    screen.position.set(0,panelY,panelZ-.033);
    add(rounded(size+.028,height+.027,.076,.019,0,panelY-.003,panelZ+.011),m.rubber,0,0,0);
    // 계기 뒤쪽이 대시보드에 닿는 덮개.
    const w = size*.53, z0 = panelZ+.028, z1 = Math.min(panelZ+.27,fit.cowl[1]), y0 = panelY+height*.53;
    const footY = Math.min(fit.cowl[0],-.39)-.014;
    add(panel([[-w,y0,z0],[w,y0,z0],[w*.78,footY,z1],[-w*.78,footY,z1]],
      [[-w,footY,z0],[w,footY,z0],[w*.78,footY-.03,z1],[-w*.78,footY-.03,z1]]),m.dash,0,0,0);
  }
  const wrist = V(), arm = V();
  let steering = 0;
  return {
    eye, interior, fov: fit.fov, headMotion: fit.cowl ? .78 : 1,
    noseRoom: fit.noseRoom, cowlZ: fit.cowl && eye.z + fit.cowl[1] - .025,
    keepSidePods: fit.kind === 'canopy' || look.style === 'wedge',
    lookDown: formula ? .102 : undefined, cutFloor: fit.cutFloor, lift: 0,
    drawInstruments: dial.update,
    dispose: dial.dispose,
    pose(car, dt, boat, flight) {
      const mix = dt >= 1 ? 1 : 1 - Math.exp(-dt * 14);
      const steer = clamp(car.steerVisual ?? car.steerIn ?? 0,-1,1);
      steering = lerp(steering, steer*(formula?.88:1.04), mix);
      rimPivot.rotation.z = steering;
      this.lift = boat*.045 + flight*.028;
      interior.position.y = eye.y + this.lift;
      rimPivot.updateMatrix();
      wheel.updateMatrix();
      for (const { sleeve, wrist: grip, elbow } of grips) {
        wrist.copy(grip).applyMatrix4(rimPivot.matrix).applyMatrix4(wheel.matrix);
        arm.subVectors(wrist, elbow);
        sleeve.position.copy(elbow).lerp(wrist,.5);
        sleeve.scale.y = arm.length();
        sleeve.quaternion.setFromUnitVectors(UP,arm.normalize());
      }
    },
  };
}
