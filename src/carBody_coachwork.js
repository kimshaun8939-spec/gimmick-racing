// 닫힌 차체의 판금, 유리와 램프. 좌표는 +z가 앞, +y가 위다.
import * as T from 'three';
import { loft, R, rodGeometry, archGeo } from './carModel.js';
import { bx, foil, kf, kit, pod } from './carBody_hyper.js';

export function coachwork({ add, body, M, look }, s) {
  const { paint, accent, trim, carbon, dark, glass, metal, lamp, tailMat } = M;
  const [front, rear] = [s.shell.at(-1)[0], s.shell[0][0]];
  const fWing = new T.Group(), spoiler = new T.Group(), helmet = new T.Group();
  body.add(fWing, spoiler, helmet);
  const box = (w, h, d, mat, x, y, z, parent = body) =>
    add(new T.BoxGeometry(w, h, d), mat, x, y, z, parent);
  const beam = (a, b, r, mat) =>
    add(rodGeometry(new T.Vector3(...a), new T.Vector3(...b), r), mat, 0, 0, 0);
  const skin = (sections, mat) =>
    add(loft(sections.toReversed().map(([z, w, bottom, top, square]) => R(z, w, bottom, top, square ?? s.square)), 12), mat, 0, 0, 0);
  const panel = (points, mat) => {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(points.flat(), 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    g.computeVertexNormals();
    return add(g, mat, 0, 0, 0);
  };
  skin(s.shell, paint);
  const [midZ, midWidth, , midTop] = s.shell[Math.floor(s.shell.length / 2)];
  skin(s.shell.map(([z, w, y]) => [z, w * .985, y - .064, y + .035, 6]), carbon);
  const [fz, fy, fw, ftz, fty, ftw] = s.windshield;
  const [rz, ry, rw, rtz, rty, rtw] = s.backlight;
  const [zFront, zRear, track, r, tire] = s.wheels;
  const windBase = sign => [sign * fw, fy, fz];
  const windTop = sign => [sign * ftw, fty, ftz];
  const rearBase = sign => [sign * rw, ry, rz];
  const rearTop = sign => [sign * rtw, rty, rtz];
  panel([windBase(-1), windBase(1), windTop(1), windTop(-1)], glass);
  panel([rearBase(1), rearBase(-1), rearTop(-1), rearTop(1)], glass);
  const roof = [[rtz - .035, rtw, rty - .026, rty + .018, 5],
    [(rtz + ftz) / 2, (rtw + ftw) / 2 + .015, (rty + fty) / 2 - .025, Math.max(rty, fty) + s.roofRise, 6],
    [ftz + .035, ftw, fty - .025, fty + .019, 5]];
  skin(roof, s.roof === 'paint' ? paint : s.roof === 'accent' ? accent : carbon);
  // 창 아랫선을 따라 실내 바닥과 좌석을 얇게 남긴다.
  box(fw * 1.63, .065, Math.max(.35, fz - rz - .18), dark, 0, s.helmet[1] - .34, (fz + rz) / 2);
  for (const side of [-1, 1]) {
    const glassPoints = [windBase(side), rearBase(side), rearTop(side), windTop(side)];
    panel(side > 0 ? glassPoints : glassPoints.reverse(), glass);
    for (const [a, b] of [[windBase(side), windTop(side)], [rearBase(side), rearTop(side)], [windTop(side), rearTop(side)], [windBase(side), rearBase(side)]]) {
      beam(a, b, s.pillar, a[2] === fz ? paint : carbon);
    }
    if (s.quarter) {
      const q = s.quarter;
      beam([side * (fw + rw) * .5, (fy + ry) * .5, q], [side * (ftw + rtw) * .5, (fty + rty) * .5, q - .065], s.pillar * .69, carbon);
    }
    const seatX = side * (s.single ? .18 : .29);
    const seat = box(.31, .29, .12, carbon, seatX, s.helmet[1] - .15, s.helmet[2] - .18);
    seat.rotation.x = -.18;
    box(.18, .10, .10, dark, seatX, s.helmet[1] + .026, s.helmet[2] - .208);
    const [mx, my, mz] = s.mirror;
    beam([side * (mx - .20), my - .065, mz - .09], [side * mx, my, mz], .022, carbon);
    const mirror = box(.173, .074, .16, paint, side * mx, my, mz);
    mirror.rotation.y = side * .16;
    box(.127, .051, .012, metal, side * mx, my, mz - .081);
    const [dx, dy, dz, depth] = s.door;
    beam([side * dx, dy + .055, dz + depth * .46], [side * dx, dy, dz + depth * .36], .008, dark);
    beam([side * dx, dy, dz + depth * .36], [side * dx, dy, dz - depth * .43], .008, dark);
    beam([side * dx, dy, dz - depth * .43], [side * (dx - .025), dy + .085, dz - depth * .51], .008, dark);
    box(.018, .033, .17, metal, side * dx, dy + .14, dz - depth * .29);
    const [hx, hy, hz, width, height, angle] = s.headlight;
    const cover = box(width + .044, height + .051, .09, carbon, side * hx, hy, hz);
    cover.rotation.y = side * angle;
    if (s.roundLamps) {
      add(new T.CylinderGeometry(height * .67, height * .67, .045, 12).rotateX(Math.PI / 2), metal, side * hx, hy, hz + .045);
      add(new T.CircleGeometry(height * .53, 12), lamp, side * hx, hy, hz + .069);
    } else {
      const lens = box(width, height, .035, lamp, side * hx, hy, hz + .044);
      lens.rotation.y = side * angle;
      box(width * .60, .019, .032, accent, side * hx, hy - height * .64, hz + .005).rotation.y = side * angle;
    }
    const [tx, ty, tw, th] = s.taillight;
    box(tw + .07, th + .061, .055, dark, side * tx, ty, rear + .018);
    box(tw, th, .039, tailMat, side * tx, ty, rear - .011);
    const [vx, vy, vz, vw, vd] = s.vent;
    for (let i = 0; i < 3; i++) {
      box(vw, .027, vd, dark, side * vx, vy + i * .035, vz - .035 * i);
      box(vw * .88, .011, vd * .63, metal, side * vx, vy + .013 + i * .035, vz - .035 * i);
    }
  }
  for (const z of [zFront, zRear]) for (const side of [-1, 1]) {
    const frontAxle = z === zFront;
    const radius = r + (frontAxle ? 0 : .01);
    const wheelX = track + (frontAxle ? 0 : s.rearTrack ?? 0);
    const outside = wheelX + tire*.43;
    const gap = radius + .153;
    const outerRadius = gap + (s.archTrim ? .085 : .050);
    const width = s.archTrim ? .39 : .44;
    add(archGeo(gap,outerRadius,width,-.16),s.archTrim?carbon:paint,side*(outside-width*.52),radius+.022,z);
  }
  const [gx, gy, gz, gw, gh] = s.grille;
  box(gw, gh, .072, dark, gx, gy, gz);
  const bars = s.grilleBars;
  for (let i = 1; i <= bars; i++) {
    if (s.verticalGrille) box(.026,gh*.77,.024,metal,gx+(i/(bars+1)-.5)*gw,gy,gz+.042);
    else box(gw*.87,.015,.024,metal,gx,gy+(i/(bars+1)-.5)*gh,gz+.042);
  }
  add(foil(s.splitter*.5,.28,.057,.014,8),carbon,0,s.sill,front-.075,fWing);
  const [wy, ww, wd] = s.wing;
  for (const side of [-1, 1]) {
    box(.057, Math.max(.08, wy - s.tailDeck + .07), .18, carbon, side * ww * .28, (wy + s.tailDeck) / 2 - .025, rear + .25, spoiler);
  }
  const drs = add(foil(ww*.5,wd,.048,.013,8),carbon,0,wy,rear+.20,spoiler);
  box(ww * .83, .015, .055, trim, 0, wy + .03, rear + .19 - wd * .44, spoiler);
  box(s.diffuser, .15, .48, carbon, 0, s.sill + .06, rear + .17);
  for (const x of [-.32, -.12, .12, .32]) {
    box(.044, .103, .31, dark, x * s.diffuser, s.sill + .025, rear + .045).rotation.x = -.13;
  }
  for (const [x, y, z, r] of s.exhaust) {
    add(new T.CylinderGeometry(r, r * .86, .19, 10, 1, true).rotateX(Math.PI / 2), metal, x, y, z + .078);
    add(new T.TorusGeometry(r * .87, .012, 3, 10), metal, x, y, z - .023);
    add(new T.CircleGeometry(r * .78, 10).rotateY(Math.PI), dark, x, y, z + .049);
  }
  if (s.roofRails) for (const side of [-1,1]) {
    const x=side*(rtw-.12);
    beam([x,rty+.065,rtz],[x,fty+.065,ftz],.019,carbon);
    for(const z of [rtz,ftz]) box(.076,.070,.17,carbon,x,rty+.036,z);
  }
  for (const [y, z, w, depth, count] of s.deckVents || []) {
    box(w,.028,depth,carbon,0,y,z);
    for (let i=0;i<count;i++) box(w*.87,.021,.026,metal,0,y+.021,z+((i+.5)/count-.5)*depth);
  }
  for (const side of [-1,1]) {
    if (s.sideBand) {
      const [x,y,z,d]=s.sideBand;
      box(.022,.043,d,accent,side*x,y,z);
    }
    if (s.fog) {
      const [x,y,z,r]=s.fog;
      add(new T.CylinderGeometry(r,r,.042,12).rotateX(Math.PI/2),carbon,side*x,y,z);
      add(new T.CircleGeometry(r*.78,12),M.lampYellow,side*x,y,z+.023);
    }
  }
  return { helmet, fWing, spoiler, drs, A: {
    wheels: [-1, 1].map(side => [side * track, zFront, true, r, tire, .28])
      .concat([-1, 1].map(side => [side * (track + (s.rearTrack ?? 0)), zRear, false, r + .01, tire + .025, .31])),
    helmet: s.helmet, hull: s.hull, motor: s.motor,
    tuck: { f: [track * .73, r + .16], r: [track * .77, r + .20] },
    wing: s.flightWing, tailFin: s.flightTail,
    stab: [ww * .42, wy + .07, rear + .07],
    lift: { y: wy - .22, z: rear + .24, h: .20 },
    armor: { x: midWidth * .86, y: midTop + .04 },
    visor: [s.helmet[1], s.helmet[2] - .35],
    seams: [midWidth * .94, Math.max(.16, s.sill), midZ], lean: s.lean, drsRest: .072,
  } };
}

// 벨로체와 아이온의 얇은 판금과 안으로 들어가는 덕트.
// 움직이는 스플리터와 날개는 차체와 따로 묶어 가속·비행 때 함께 움직인다.
export function legendCoach({ add, body, M }, A) {
  const helmet = new T.Group(), fWing = new T.Group(), spoiler = new T.Group();
  body.add(helmet, fWing, spoiler);
  const shell = kit(add, body), front = kit(add, fWing), wing = kit(add, spoiler);
  const skin = (mat, rows, sides = 16) => shell.put(mat, loft(rows.map(row => R(...row)), sides));
  const box = (mat, ...args) => shell.put(mat, bx(...args));
  const face = (mat, points) => {
    const positions = [];
    for (let i = 1; i < points.length - 1; i++) {
      positions.push(...points[0], ...points[i], ...points[i + 1]);
      positions.push(...points[0], ...points[i + 1], ...points[i]);
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
    g.computeVertexNormals();
    shell.put(mat, g);
  };
  const strip = (mat, points, offset) => {
    const edge = points.map(p => p.map((v, i) => v + offset[i]));
    for (let i = 1; i < points.length; i++) face(mat, [points[i - 1], points[i], edge[i], edge[i - 1]]);
  };
  const duct = (opening, recess) => {
    const back = opening.map((p, i) => p.map((v, j) => v + recess[i][j]));
    for (let i = 0; i < opening.length; i++) {
      const j = (i + 1) % opening.length;
      face(i === 0 ? M.carbon : M.darkMetal, [opening[i], opening[j], back[j], back[i]]);
    }
    face(M.dark, back);
  };
  const fender = (side, axle, rows, gap) => {
    const [, z, , r] = A.wheels[axle];
    const section = kf(rows.map(([z, width, top, center, bottom, edge]) =>
      [z, width, top, side * center, bottom, edge]));
    shell.put(M.paint, pod(z, r, section, rows[0][0], rows.at(-1)[0], {
      gap, seg: 16, arc: 12, nF: 4, nR: 4,
    }));
  };
  const canopy = (rows, color) => {
    const glass = M.glass.clone();
    glass.color.set(color);
    glass.opacity = .79;
    glass.roughness = .10;
    add(loft(rows.map(row => R(...row)), 24), glass, 0, 0, 0).castShadow = false;
  };
  const finish = ({ y, z, width, chord }) => {
    shell.flush();
    front.flush();
    wing.flush();
    const drs = add(foil(width, chord, .036, .02, 12), M.carbon, 0, y, z, spoiler);
    return { helmet, fWing, spoiler, drs, A };
  };
  return { skin, box, face, strip, duct, fender, canopy, finish, front, wing, flush: shell.flush };
}
