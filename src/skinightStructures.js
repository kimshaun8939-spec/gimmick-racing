import * as THREE from 'three';
import { canvasTexture } from './glacierTrack.js';

const P = (x, y, z) => new THREE.Vector3(x, y, z);
const up = P(0, 1, 0);
const cube = new THREE.BoxGeometry(1, 1, 1);
const cylinder = new THREE.CylinderGeometry(.5, .5, 1, 9);
const roof = new THREE.BufferGeometry();
roof.setAttribute('position', new THREE.Float32BufferAttribute([
  -.5,0,-.5, .5,0,-.5, 0,1,-.5, -.5,0,.5, .5,0,.5, 0,1,.5,
], 3));
roof.setIndex([0,3,5,0,5,2,1,2,5,1,5,4,0,1,4,0,4,3]);
roof.computeVertexNormals();
const gable = new THREE.BufferGeometry();
gable.setAttribute('position',new THREE.Float32BufferAttribute([-.5,0,0,.5,0,0,0,1,0],3));
gable.setIndex([0,1,2]);gable.computeVertexNormals();

const standard = (color, roughness = .86, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
const light = color => new THREE.MeshBasicMaterial({ color, toneMapped: false });
export const palette = {
  stone: standard('#414b5c'), mortar: standard('#586877'), wood: standard('#724832'), beam: standard('#382923'),
  plank: standard('#8b5c3d'), end: standard('#a47d53'), roof: standard('#263743'), snow: standard('#9eb7d3'),
  steel: standard('#476075', .64, .25), black: standard('#1b2736'), cable: standard('#263345'),
  gold: light('#ffbc70'), softGold: light('#c58954'), white: light('#deeaff'), ice: light('#9cc8ec'),
  windowGold: light('#ffd092'), windowAmber: light('#dc9359'),
  red: standard('#a03b32'), redLight: light('#f75946'), rubber: standard('#222734'), glass: standard('#344f66', .39, .28),
};

function put(parent, geometry, material, x,y,z, sx,sy,sz) {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(x,y,z);
  m.scale.set(sx,sy,sz);
  parent.add(m);
  return m;
}
export const box = (g,m,x,y,z,w,h,d) => put(g,cube,m,x,y,z,w,h,d);
export function strut(parent, mat, a, b, d, shape = cube, depth = d) {
  const v = b.clone().sub(a), c = a.clone().lerp(b,.5);
  const m = put(parent,shape,mat,c.x,c.y,c.z,d,v.length(),depth);
  m.quaternion.setFromUnitVectors(up,v.normalize());
  return m;
}
export const pole = (g,m,a,b,d) => strut(g,m,a,b,d,cylinder);
export function site(root, x, y, z, yaw = 0) {
  const group = new THREE.Group();
  group.position.set(x,y,z);
  group.rotation.y = yaw;
  root.add(group);
  return group;
}

const signs = new Map();
export function sign(group, title, sub, x,y,z, width,height, accent = '#ffbf77') {
  const key = [title,sub,accent].join('/');
  if (!signs.has(key)) {
    const texture = canvasTexture(768, 224, (g,w,h) => {
      g.fillStyle = '#152935'; g.fillRect(0,0,w,h);
      g.fillStyle = accent; g.fillRect(0,0,12,h); g.fillRect(w-12,0,12,h);
      g.fillStyle = '#496175'; g.fillRect(30,19,w-60,2); g.fillRect(30,h-21,w-60,2);
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.font = `800 ${sub ? 83 : 137}px system-ui, "Malgun Gothic", sans-serif`;
      g.fillStyle = '#f3e9d8'; g.fillText(title,w/2,sub?88:113,w-61);
      if (sub) {
        g.font = '700 42px system-ui, "Malgun Gothic", sans-serif';
        g.fillStyle = accent; g.fillText(sub,w/2,165,w-70);
      }
    });
    signs.set(key,new THREE.MeshBasicMaterial({ map:texture, toneMapped:false }));
  }
  box(group,palette.black,x,y,z-.075,width+.2,height+.17,.17);
  return put(group,new THREE.PlaneGeometry(1,1),signs.get(key),x,y,z+.024,width,height,1);
}

function window(g,x,y,z,w,h,warm) {
  const m = palette;
  box(g,m.beam,x,y,z,w+.24,h+.25,.19);
  box(g,warm ? m.windowGold : m.windowAmber,x,y,z+.105,w,h,.032);
  box(g,m.beam,x,y,z+.136,w,.075,.038);
  box(g,m.beam,x,y,z+.136,.095,h,.04);
  box(g,m.snow,x,y-h/2-.13,z+.19,w+.35,.11,.39);
  box(g,warm?m.softGold:m.windowAmber,x,y-h*.5-.072,z+.216,w*.84,.014,.21);
  if (w > 1.7) box(g,m.plank,x+w*.29,y+h*.23,z+.134,.14,h*.48,.04);
}
function snowRoof(g,w,h,d,y,z = 0) {
  put(g,roof,palette.roof,0,y,z,w,h,d);
  put(g,roof,palette.snow,0,y+.21,z,w*.984,h*.99,d*.977);
  for (const side of [-1,1]) {
    box(g,palette.beam,side*w*.503,y-.05,z,.19,.25,d+.14);
    box(g,palette.snow,side*w*.491,y+.24,z,.42,.13,d*.979);
  }
}

export function chalet(parent,x,y,z,yaw,{ w=11,d=8,h=4,deck=true,station=false,label='',rng=() => .5 }={}) {
  const g = site(parent,x,y,z,yaw), m = palette, floor = .58;
  box(g,m.stone,0,-1.7,0,w,4.54,d);
  box(g,m.mortar,0,floor-.05,0,w+.44,.31,d+.34);
  box(g,m.wood,0,floor+h/2,0,w,h,d);
  const eave = floor+h, rise = w*(station?.24:.37);
  snowRoof(g,w+1.7,rise,d+1.7,eave);
  for (const side of [-1,1]) {
    const end = site(g,0,0,side*d*.5,side>0?0:Math.PI);
    put(end,gable,m.wood,0,eave,.005,w,rise*.89,1);
    for(const k of [-1,1])strut(end,m.beam,P(0,eave+rise*.83,.067),P(k*w*.45,eave+.06,.067),.16);
    box(end,m.plank,0,eave+.07,.061,w,.17,.21);
    for (let k=0;k<h/.37;k++) {
      box(end,k%3===0?m.plank:m.beam,0,floor+.23+k*.37,.03,w+.22,.055,.13);
      for (const at of [-1,1]) box(end,m.end,at*w*.488,floor+.23+k*.37,.075,.15,.15,.13);
    }
    const wing = site(g,side*w*.5,0,0,side*Math.PI/2);
    for (let k=0;k<h/.43;k++) box(wing,m.beam,0,floor+.27+k*.43,.025,d+.2,.053,.105);
    window(wing,.18*d,floor+h*.57,.07,d*.29,h*.39,rng()>.24);
    if (w>12) window(wing,-.25*d,floor+h*.57,.07,d*.22,h*.39,rng()>.24);
    for (const u of [-1,1]) box(end,m.beam,u*w*.47,eave*.52,.145,.22,eave, .24);
    window(end,0,eave+rise*.38,.095,Math.min(w*.21,3.1),rise*.31,side===1);
  }
  if (deck) {
    box(g,m.beam,0,.38,d*.5+1.05,w+1.3,.55,2.55);
    for (const side of [-1,1]) {
      for (let q=0;q<3;q++) box(g,m.end,side*(w*.25+q*w*.1),.68,d*.5+1.38,.12,.12,1.7);
      box(g,m.plank,side*(w*.36),.95,d*.5+2.2,w*.25,.10,.13);
      box(g,m.beam,side*(w*.38),2.46,d*.5+1.52,.23,4.17,.24);
      box(g,m.snow,side*w*.35,4.36,d*.5+1.17,w*.35,.24,2.76).rotation.x=.16;
    }
    for (let k=0;k<4;k++) box(g,m.mortar,0,.07+k*.11,d*.5+3.03-k*.19,w*.29,.17,.83);
  }
  box(g,m.beam,0,floor+h*.33,d*.5+.08,w*.18,h*.66,.28);
  box(g,m.windowAmber,.03,floor+h*.46,d*.5+.24,w*.117,h*.28,.03);
  for (const side of [-1,1]) window(g,side*w*.30,floor+h*.55,d*.5+.08,w*.21,h*.39,rng()>.22);
  if (!station) {
    box(g,m.stone,-w*.29,eave+rise*.45,-d*.23,.81,rise*.85,.89);
    box(g,m.snow,-w*.29,eave+rise*.88,-d*.23,1.04,.13,1.09);
  }
  if (label) sign(g,label,'',0,eave+.3,d*.5+.13,w*.47,1.1);
  return g;
}

export function floodlight(group,x,y,z,yaw, { high=11, warm=true, triple=false }={}) {
  const m = palette, g = site(group,x,y,z,yaw);
  pole(g,m.steel,P(0,0,0),P(0,high,0),.31);
  box(g,m.stone,0,.27,0,.89,.62,.89);
  box(g,m.steel,0,high-.17,.18,triple?2.8:1.55,.18,.22);
  for (const k of (triple?[-1,0,1]:[-.5,.5])) {
    const visor = site(g,k*.92,high-.15,.48);
    visor.rotation.x = .44;
    box(visor,m.black,0,0,0,.88,.42,.48);
    box(visor,warm?m.gold:m.white,0,-.014,.245,.73,.25,.024);
  }
  return g;
}

export function groomer(parent,x,y,z,yaw) {
  const m=palette, g=site(parent,x,y,z,yaw);
  const wheel=new THREE.CylinderGeometry(.5,.5,.6,10);
  for (const s of [-1,1]) {
    box(g,m.rubber,s*1.21,.44,-.16,1.02,.64,3.85);
    for (let q=0;q<13;q++) box(g,m.steel,s*1.21,.79,-2.01+q*.3,1.09,.087,.082);
    for (let q=0;q<5;q++) put(g,wheel,m.steel,s*1.77,.47,-1.58+q*.69,.71,.26,.71).rotation.z=Math.PI/2;
  }
  box(g,m.red,0,1.13,-.26,2.63,.74,4.12);
  box(g,m.red,0,2.02,-.05,2.38,1.28,1.97);
  box(g,m.glass,0,2.13,1.02,2.14,.91,.067).rotation.x=.11;
  for (const s of [-1,1]) {
    box(g,m.glass,s*1.21,2.13,-.04,.075,.86,1.57);
    box(g,m.gold,s*.75,1.43,1.84,.38,.19,.08);
    strut(g,m.steel,P(s*.63,.69,1.02),P(s*1.33,.69,2.34),.2);
  }
  box(g,m.snow,0,2.73,-.06,2.55,.14,2.11);
  box(g,m.gold,-.72,2.88,-.24,.28,.24,.25);
  box(g,m.red,0,.43,2.55,3.8,.8,.33).rotation.x=-.17;
  box(g,m.steel,0,.15,2.6,3.92,.16,.45);
  box(g,m.red,0,.34,-2.72,4.14,.39,1.06);
}

export function cableLink(parent,a,b,sag,material=palette.cable) {
  const curve = new THREE.QuadraticBezierCurve3(a,a.clone().lerp(b,.5).add(P(0,-sag,0)),b);
  const mesh = new THREE.Mesh(new THREE.TubeGeometry(curve,12,.066,4,false),material);
  parent.add(mesh);
  return curve;
}
