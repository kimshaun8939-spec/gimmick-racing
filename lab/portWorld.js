// 네온 항구 풍경: 바다 위 도시. 건물 높이는 그 자리를 지나는 길보다 낮게 계산 → 길이 아무리 겹쳐도 가리지 않음
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { clamp, lerp, rng, ribbon, rail, mergeBoxes, canvasTex, roadTexture, finishGate } from './core.js';
import { rampH } from './portCourse.js';

export const SEA = 0;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), C = (c) => new THREE.Color(c), FOG = '#2b1d4a', QUAY = 4;
export const TONE = { main: '#4d6dff', roof: '#ff4fa3', dock: '#2fe6c4', lift: '#b77bff', sign: '#ffc23d', canal: '#38a6ff', barge: '#6ff3ff', crane: '#ff8a3c', box: '#8dff7a', ship: '#ff5d6c' };
const U = { uT: { value: 0 }, uS: { value: 0 }, uPow: { value: 0 }, uE: { value: 0 }, uFog: { value: C(FOG) } };
const HEAD = `uniform float uT,uS,uPow,uE;uniform vec3 uFog;varying vec2 vUv;varying vec3 vW,vC,vL,vS,vN;varying float vD;
float h2(vec2 p){p=fract(p*vec2(.1031,.11369));p+=dot(p,p.yx+19.19);return fract((p.x+p.y)*p.x);}
float n2(vec2 x){vec2 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+1.),f.x),f.y);}
vec3 pal(float x){x=fract(x)*4.;vec3 a=vec3(.1,.35,1.),b=vec3(.05,.9,.85),c=vec3(1.,.2,.6),d=vec3(1.,.62,.12);return x<1.?mix(a,b,x):x<2.?mix(b,c,x-1.):x<3.?mix(c,d,x-2.):mix(d,a,x-3.);}
`;
const shader = (frag, o = {}) => new THREE.ShaderMaterial({ uniforms: U, vertexColors: !!o.colors, side: o.side ?? THREE.DoubleSide, transparent: !!o.add, depthWrite: !o.add, blending: o.add ? THREE.AdditiveBlending : THREE.NormalBlending,
  vertexShader: `varying vec2 vUv;varying vec3 vW,vC,vL,vS,vN;varying float vD;void main(){vUv=uv;vC=vec3(1.);vL=position;vS=vec3(1.);vN=normal;vec4 w=vec4(position,1.);
#ifdef USE_COLOR
vC=color;
#endif
#ifdef USE_INSTANCING
vS=vec3(length(instanceMatrix[0]),length(instanceMatrix[1]),length(instanceMatrix[2]));w=instanceMatrix*w;
#ifdef USE_INSTANCING_COLOR
vC=instanceColor;
#endif
#endif
w=modelMatrix*w;vW=w.xyz;vec4 m=viewMatrix*w;vD=-m.z;gl_Position=projectionMatrix*m;}`,
  fragmentShader: HEAD + 'void main(){' + frag + '\n#include <colorspace_fragment>\n}' });
const FOGGED = 'gl_FragColor=vec4(mix(c,uFog,smoothstep(220.,1900.,vD)),1.);';

export function buildPort(scene, main) {
  const { roads } = main.net, root = new THREE.Group(), rand = rng(41); scene.add(root); scene.fog = new THREE.Fog(FOG, 220, 1900);
  const add = (m) => { root.add(m); return m; }, M4 = new THREE.Matrix4(), Qt = new THREE.Quaternion(), Y = V(0, 1, 0), S3 = V();
  const inst = (geo, mat, arr) => { if (!arr.length) return; const m = new THREE.InstancedMesh(geo, mat, arr.length); arr.forEach((a, i) => { const s = Array.isArray(a.s) ? a.s : [a.s ?? 1, a.s ?? 1, a.s ?? 1]; m.setMatrixAt(i, M4.compose(a.p, a.q || Qt.setFromAxisAngle(Y, a.r || 0), S3.set(...s))); if (a.c) m.setColorAt(i, a.c); }); m.frustumCulled = false; return add(m); };
  const flat = (t, s, x, y, out = V()) => { const f = t.frame(s), l = Math.hypot(f.t.x, f.t.z); return out.set(f.p.x - f.t.z / l * x, y, f.p.z + f.t.x / l * x); }, yaw = (t, s) => { const f = t.frame(s).t; return Math.atan2(f.x, f.z); };
  const box = new THREE.BoxGeometry(1, 1, 1), tone = (t) => C(TONE[t.route?.id || 'main']);

  // ---------- 길이 지나는 자리 표: 어느 곳이든 위로 얼마까지 지을 수 있는지 ----------
  const CELL = 40, hash = new Map(), put = (x, y, z, w, id) => { const k = Math.floor(x / CELL) + ',' + Math.floor(z / CELL); (hash.get(k) || hash.set(k, []).get(k)).push([x, y, z, w, id]); };
  for (const t of roads) for (let s = 0; s <= t.length; s += 6) { const p = flat(t, s, 0, t.height(s)); put(p.x, p.y, p.z, t.W, t.id); }
  for (const t of roads) for (const [s, x, y0] of [...t.ramps.map((q) => [q.s + q.len, q.x, q.rise]), ...(t === main ? [] : [[t.length, 0, 0]])]) { const a = flat(t, s, x, t.height(s) + y0), r = yaw(t, s); for (let d = 0; d < 190; d += 8) put(a.x + Math.sin(r) * d, a.y - d * 0.06, a.z + Math.cos(r) * d, 14, 'air'); } // 점프해서 나는 자리
  /** (x,z)에서 반지름 r 안을 지나는 길: [가장 낮은 길 높이, 가장 가까운 길 끝까지 거리] */
  const over = (x, z, r, skip) => { let lo = 1e9, near = 1e9; const n = Math.ceil((r + 60) / CELL), i = Math.floor(x / CELL), j = Math.floor(z / CELL); for (let a = -n; a <= n; a++) for (let b = -n; b <= n; b++) for (const q of hash.get((i + a) + ',' + (j + b)) || []) { if (q[4] === skip) continue; const d = Math.hypot(q[0] - x, q[2] - z) - q[3]; if (d < near) near = d; if (d < r + 4 && q[1] < lo) lo = q[1]; } return [lo, near]; };
  const P = roads.flatMap((t) => t.P), X0 = Math.min(...P.map((p) => p.x)) - 520, X1 = Math.max(...P.map((p) => p.x)) + 520, Z0 = Math.min(...P.map((p) => p.z)) - 520, Z1 = Math.max(...P.map((p) => p.z)) + 520;
  const by = main.net.by, noise = (x, z) => Math.sin(x * 0.0071 + 1.3) * Math.sin(z * 0.0083 + 0.4) + 0.5 * Math.sin(x * 0.017 - z * 0.013), wet = ['canal', 'dock', 'ship'].flatMap((id) => { const t = by[id], o = []; for (let s = 0; s < t.length; s += 24) o.push(t.frame(s).p.clone()); return o; });
  const land = (x, z) => noise(x, z) > -0.55 && !wet.some((p) => (p.x - x) ** 2 + (p.z - z) ** 2 < 62 * 62);

  // ---------- 하늘·빛 ----------
  const sky = add(new THREE.Mesh(new THREE.SphereGeometry(3400, 40, 24), shader(`vec3 d=normalize(vW-cameraPosition);float y=d.y;float a=.5+.5*d.x;vec3 low=mix(vec3(.5,.13,.34),vec3(.2,.16,.5),a);vec3 c=mix(low,vec3(.045,.03,.13),smoothstep(.0,.42,y));c=mix(c,vec3(.01,.01,.045),smoothstep(.35,.9,y));c=mix(uFog,c,smoothstep(-.03,.1,y));
    vec2 q=d.xz/(y+.16);float n=n2(q*1.3+uT*.01)*.6+n2(q*3.1-uT*.014)*.3+n2(q*7.)*.12;c+=mix(vec3(.75,.24,.42),vec3(.2,.16,.5),a)*smoothstep(.5,.85,n)*smoothstep(.02,.14,y)*(1.-smoothstep(.2,.5,y))*.5;
    vec2 sp=d.xz/(abs(y)+.25)*90.;c+=step(.987,h2(floor(sp)))*smoothstep(.5,.1,length(fract(sp)-.5))*smoothstep(.2,.5,y)*.7;
    float mo=distance(d,normalize(vec3(.55,.36,.7)));c+=vec3(1.,.86,.78)*smoothstep(.062,.058,mo)*(.75+.25*n2(d.xy*40.))+vec3(.8,.4,.6)*exp(-mo*7.)*.3;gl_FragColor=vec4(c,1.);`))); sky.material.depthWrite = false; sky.frustumCulled = false; sky.renderOrder = -10;
  root.add(new THREE.HemisphereLight('#b3a5ff', '#4b3560', 1.9)); const moon = new THREE.DirectionalLight('#ffd6e4', 1.5); moon.position.set(55, 60, 70); root.add(moon); const lamp = new THREE.DirectionalLight('#ffffff', 1.4); root.add(lamp, lamp.target);

  // ---------- 바다 ----------
  { const m = add(new THREE.Mesh(new THREE.PlaneGeometry(X1 - X0 + 2600, Z1 - Z0 + 2600).rotateX(-Math.PI / 2), shader(`vec3 v=normalize(cameraPosition-vW);float a=n2(vW.xz*.05+vec2(uT*.3,uT*.12)),b=n2(vW.xz*.14-vec2(uT*.35,uT*.25));float f=pow(1.-clamp(v.y+(a-.5)*.2,0.,1.),2.);vec3 c=mix(vec3(.012,.018,.06),vec3(.17,.08,.24),f);
    float r=smoothstep(.45,.9,n2(vec2(vW.x*.02+a*1.6,vW.z*.02+b*1.1)));c+=pal(n2(vW.xz*.006)*2.4)*r*(.28+.3*f)*(.4+b);c+=vec3(.9,.75,.9)*smoothstep(.72,.95,a*.55+b*.5)*.2*(1.-smoothstep(80.,500.,vD));${FOGGED}`))); m.position.set((X0 + X1) / 2, SEA, (Z0 + Z1) / 2); }

  // ---------- 부두와 건물 ----------
  const quay = [], tall = [], cap = [], low = [], tank = [], B = 52, heads = [];
  for (let x = X0; x < X1; x += B) for (let z = Z0; z < Z1; z += B) {
    const cx = x + B / 2, cz = z + B / 2; if (!land(cx, cz)) continue; quay.push({ p: V(cx, QUAY - 6, cz), s: [B + 0.5, 12, B + 0.5] });
    for (const [ox, oz] of [[-13, -13], [13, -13], [-13, 13], [13, 13]]) {
      if (rand() < 0.16) continue; const px = cx + ox, pz = cz + oz, w = 15 + rand() * 6, d = 15 + rand() * 6, r = Math.max(w, d) * 0.6, [lo, near] = over(px, pz, r); if (near > 560) continue;
      let h = lo < 1e8 ? Math.min(lo - 7 - QUAY, 16 + rand() * 40) : near < 30 ? 22 + rand() * 46 : 26 + rand() ** 2.2 * 130; if (h < 7) continue;
      const k = rand(), c = pick(k), top = QUAY + h; tall.push({ p: V(px, QUAY + h / 2, pz), s: [w, h, d], c }); cap.push({ p: V(px, top + 0.5, pz), s: [w + 0.8, 1, d + 0.8], c });
      if (h > 60 && lo > 1e8 && rand() < 0.6) { const h2 = 10 + rand() * 24; tall.push({ p: V(px, top + h2 / 2, pz), s: [w * 0.6, h2, d * 0.6], c }); cap.push({ p: V(px, top + h2 + 0.4, pz), s: [w * 0.64, 0.8, d * 0.64], c }); if (rand() < 0.6) { low.push({ p: V(px, top + h2 + 9, pz), s: [0.6, 18, 0.6] }); heads.push(V(px, top + h2 + 18.5, pz)); } } else if (lo > 1e8 && rand() < 0.5) low.push({ p: V(px + 2, top + 2, pz - 2), s: [5, 3.4, 4] });
    }
  }
  function pick(k) { return C(k < 0.3 ? '#5f8dff' : k < 0.52 ? '#ff5fa8' : k < 0.74 ? '#38dfc9' : k < 0.9 ? '#ffae4a' : '#a77bff'); }
  inst(box, shader(`vec3 n=abs(vN);vec2 p=n.x>.5?vec2(vL.z*vS.z,vL.y*vS.y+vS.y*.5):vec2(vL.x*vS.x,vL.y*vS.y+vS.y*.5);vec3 c=mix(vec3(.045,.035,.1),vec3(.1,.065,.17),clamp(vW.y/90.,0.,1.))*(n.z>.5?1.25:1.);
    if(n.y<.5){vec2 g=p/vec2(1.55,2.5),i=floor(g),f=fract(g);float id=h2(i+floor(vS.xy*7.3)+vC.rg*31.),w=step(.18,f.x)*step(f.x,.86)*step(.3,f.y)*step(f.y,.8);float fl=h2(vec2(i.y,vS.x*3.1));float on=step(.6,id)+step(.86,fl)*.7;vec3 wc=mix(vec3(1.,.78,.5),vC,step(.72,fract(id*7.7)));float far=smoothstep(260.,700.,vD);c+=mix(w*min(on,1.)*wc*(.55+.5*fract(id*13.)),wc*.16,far);
      float e=step(.5-.45/max(vS.x,1.),n.x>.5?abs(vL.z):abs(vL.x));c+=vC*e*step(.45,fract(vS.y*.37))*(.35+.8*uPow);}
    else c=vec3(.05,.045,.1)+vC*.05;${FOGGED}`), tall);
  inst(box, shader(`float s=step(abs(vN.y),.5);vec3 c=mix(vec3(.07,.06,.13),vC*(.75+1.1*uPow),s);${FOGGED}`), cap); inst(box, new THREE.MeshLambertMaterial({ color: '#4a4268' }), low);
  inst(box, shader(`vec3 c=vec3(.05,.045,.095);if(vN.y>.5){vec2 g=abs(fract(vW.xz/26.)-.5);float l=smoothstep(.03,.0,min(g.x,g.y));vec2 q=vW.xz/26.;float m=g.x<g.y?vW.z*.12+uT*(h2(vec2(floor(q.x+.5),3.))-.5)*5.:vW.x*.12+uT*(h2(vec2(floor(q.y+.5),9.))-.5)*5.;float car=step(.86,fract(m))*l;c+=vec3(.16,.09,.1)*l+mix(vec3(1.,.25,.2),vec3(1.,.85,.6),step(.5,h2(floor(q+.5))))*car*.9;}else c+=vec3(.9,.5,.2)*smoothstep(1.2,.2,abs(vW.y-3.))*.35;${FOGGED}`), quay);
  const dot = canvasTex(32, 32, (g) => { const r = g.createRadialGradient(16, 16, 1, 16, 16, 15); r.addColorStop(0, '#fff'); r.addColorStop(0.3, '#ff6a5a'); r.addColorStop(1, '#ff6a5a00'); g.fillStyle = r; g.fillRect(0, 0, 32, 32); });
  add(new THREE.Points(new THREE.BufferGeometry().setFromPoints(heads), new THREE.PointsMaterial({ map: dot, size: 7, transparent: true, depthWrite: false })));

  // ---------- 길: 재질마다 하나로 합침 ----------
  const th = { road: '#151426', line: '#efe6ff' }, roadMat = new THREE.MeshStandardMaterial({ map: roadTexture(th), vertexColors: true, roughness: 0.55, metalness: 0.15, side: THREE.DoubleSide }), wallMat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  const edge = shader(`float d=vUv.x-uS;float w=exp(-pow((d-70.)/85.,2.))*uPow+exp(-pow(d/26.,2.))*uE*.6;vec3 c=mix(vC,pal(vUv.x*.006-uT*.5),clamp(w,0.,1.))*(.95+1.8*w);${FOGGED}`, { colors: true });
  const sets = new Map(), take = (mesh, mat, c) => { const g = mesh.geometry, n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) c.toArray(a, i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); (sets.get(mat) || sets.set(mat, []).get(mat)).push(g); };
  const arrow = shader(`float f=fract(vUv.x*.0+vUv.y);vec2 q=vec2(vUv.x,vUv.y);float v=fract(q.y*4.-abs(q.x-.5)*1.1-uT*1.6);float a=smoothstep(.0,.08,v)*smoothstep(.5,.42,v);vec3 c=mix(vC*.12,vC*1.25,a);${FOGGED}`, { colors: true }), strip = shader(`vec3 c=vC*(.95+uPow);${FOGGED}`, { colors: true });
  const sheet = (t, s0, s1, x0, x1, h, mat, c, n = 12) => { const pos = [], uv = [], idx = [], o = { pos: V(), up: V(), right: V(), fwd: V() }; for (let i = 0; i <= n; i++) for (const k of [0, 1]) { const u = i / n; t.place(lerp(s0, s1, u), k ? x1 : x0, typeof h === 'function' ? h(u, k) : h, o); pos.push(o.pos.x, o.pos.y, o.pos.z); uv.push(k, u); if (k && i) { const a = i * 2; idx.push(a - 2, a - 1, a, a, a - 1, a + 1); } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); take({ geometry: g }, mat, c); };
  const white = C('#ffffff'), grey = C('#6a6488');
  for (const t of roads) {
    const W = t.W, c = tone(t), xs = t === main ? [-W, -W * 0.66, -W * 0.33, 0, W * 0.33, W * 0.66, W] : [-W, 0, W], e = t.length, wc = grey.clone().lerp(c, t === main ? 0 : 0.22);
    take(ribbon(t, 0, e, xs, 0, roadMat), roadMat, white.clone().lerp(c, t === main ? 0 : 0.25)); take(ribbon(t, 0, e, [-W - 0.3, W + 0.3], -1.4, wallMat), wallMat, wc);
    for (const g of [-1, 1]) { take(rail(t, g * (W + 0.25), -1.4, 0.8, wallMat, 0, e), wallMat, wc); take(rail(t, g * (W + 0.22), 0.8, 1.1, edge, 0, e), edge, c); if (t !== main) take(rail(t, g * (W + 0.28), -1.4, -1.1, edge, 0, e), edge, c); }
    if (t !== main) { sheet(t, 0, Math.min(56, e / 2), -W * 0.5, W * 0.5, 0.05, arrow, c.clone().multiplyScalar(0.42)); for (const k of [-1, 1]) sheet(t, 0, e, k * W * 0.55 - 0.25, k * W * 0.55 + 0.25, -1.46, strip, c, Math.ceil(e / 10)); for (const s of [0, e]) sheet(t, s - (s ? 1.4 : 0), s + (s ? 0 : 1.4), -W, W, 0.07, strip, c, 2); for (const s of [0.2, e - 0.2]) { const g = new THREE.BufferGeometry(), a = [[-W, -0.5], [W, -0.5], [-W, 0], [W, 0]].map(([x, h]) => t.place(s, x, h, { pos: V(), up: V(), right: V(), fwd: V() }).pos); g.setFromPoints(a); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 1, 1], 2)); g.setIndex([0, 1, 2, 2, 1, 3]); g.computeVertexNormals(); take({ geometry: g }, strip, c); } }
    for (const q of t.ramps) { const rc = C(TONE[q.route.id]), h = (u) => rampH(q, u) + 0.04; sheet(t, q.s, q.s + q.len, q.x - q.half, q.x + q.half, h, arrow, rc.clone().multiplyScalar(0.55), 16); for (const g of [-1, 1]) { const x = q.x + g * q.half; sheet(t, q.s, q.s + q.len, x, x, (u, k) => k ? h(u) + 0.3 : 0, strip, rc, 16); } sheet(t, q.s + q.len, q.s + q.len + 0.01, q.x - q.half, q.x + q.half, (u) => u ? 0 : h(1), wallMat, grey, 1); }
  }
  for (const [mat, list] of sets) { const g = mergeGeometries(list.map((g) => { for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) g.deleteAttribute(k); return g; })); const m = add(new THREE.Mesh(g, mat)); m.frustumCulled = false; list.forEach((g) => g.dispose()); }
  finishGate(root, main, [-15, -10, -5, 0, 5, 10, 15]);

  // ---------- 갈림길 표지판 ----------
  const steel = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.3 });
  const board = (r, w) => new THREE.MeshBasicMaterial({ map: canvasTex(768, Math.round(768 * 3.2 / w), (g, a, b) => { const c = TONE[r.id]; g.fillStyle = '#14122a'; g.fillRect(0, 0, a, b); g.fillStyle = c; g.fillRect(0, 0, a, 12); g.fillRect(0, b - 12, a, 12); g.textBaseline = 'middle'; g.textAlign = 'center'; g.font = `800 ${Math.round(b * 0.44)}px Pretendard,"Malgun Gothic",sans-serif`; g.fillStyle = '#fff'; g.fillText(r.name, a / 2, b * (r.need ? 0.37 : 0.52)); if (r.need) { g.fillStyle = c; g.font = `700 ${Math.round(b * 0.24)}px Pretendard,"Malgun Gothic",sans-serif`; g.fillText('에너지로 점프', a / 2, b * 0.75); } }) });
  for (const t of roads) for (const q of t.ramps) { const s = Math.max(12, q.s - 64), W = t.W, g = new THREE.Group(), w = Math.min(12, W), sg = Math.sign(q.x); g.add(new THREE.Mesh(mergeBoxes([[0.7, 13, 0.7, -sg * (W + 1.2), 6, 0, '#5a5478'], [W - 1, 0.6, 0.6, -sg * (W / 2 + 1), 12, 0, '#5a5478'], [W - 1, 0.5, 0.5, -sg * (W / 2 + 1), 10, 0, '#5a5478']]), steel)); const b = new THREE.Mesh(new THREE.PlaneGeometry(w, 3.2), board(q.route, w)); b.position.set(-sg * W / 2, 10.6, -0.5); b.rotation.y = Math.PI; g.add(b); g.position.copy(flat(t, s, 0, t.height(s))); g.rotation.y = yaw(t, s); add(g); }

  // ---------- 받침 ----------
  const pier = [], beam = [], post = [], light = [];
  for (const t of roads) { const open = /^(box|barge|ship)/.test(t.id), W = t.W; for (let s = 18; s < t.length - 8; s += t === main ? 40 : 46) {
    const q = t.frame(s), y = t.height(s) - 1.5 - W * 0.5 * Math.abs(q.r.y), r = yaw(t, s), p = flat(t, s, 0, 0), g = land(p.x, p.z) ? QUAY : SEA - 2, [lo] = over(p.x, p.z, 1, t.id); if (!open && lo > y - 3) pier.push({ p: p.clone().setY((y + g) / 2), s: [W * 0.42, y - g, 2.4], r }); if (!open) beam.push({ p: p.clone().setY(y - 0.9), s: [W * 0.96, 1.8, 2.6], r });
    if (t === main) for (const k of [-1, 1]) { const a = flat(t, s, k * (W + 0.9), t.height(s) + k * W * q.r.y); if (over(a.x, a.z, 2, t.id)[0] < a.y + 12 && over(a.x, a.z, 2, t.id)[0] > a.y - 1) continue; post.push({ p: a.clone().setY(a.y + 4), s: [0.24, 8.6, 0.24], r }); light.push({ p: flat(t, s, k * (W - 0.8), a.y + 8.2), s: [3.6, 0.22, 0.5], r }); } } }
  const conc = new THREE.MeshLambertMaterial({ color: '#5b5478' }); inst(box, conc, pier); inst(box, conc, beam); inst(box, new THREE.MeshLambertMaterial({ color: '#7a7398' }), post); inst(box, new THREE.MeshBasicMaterial({ color: '#ffd9a8' }), light);

  // ---------- 컨테이너: 징검다리 기둥과 배, 부두 쌓기 ----------
  const cont = [], CC = ['#d8503f', '#2f79c9', '#2fa08a', '#e0a03a', '#8a5bd0', '#c9ccd8'].map(C), stack = (p, r, n, y0 = QUAY) => { for (let k = 0; k < n; k++) cont.push({ p: V(p.x, y0 + 1.5 + k * 3, p.z), s: [6, 2.9, 14.5], r: r + (rand() - 0.5) * 0.03, c: CC[Math.floor(rand() * 6)].clone().multiplyScalar(0.55 + rand() * 0.35) }); };
  for (const t of roads.filter((t) => t.route?.id === 'box')) for (let s = 12; s < t.length - 6; s += 15.5) for (const x of [-4.6, 1.6]) { const y = t.height(s) - 1.6, p = flat(t, s, x + 1.5, 0), n = Math.floor((y - QUAY) / 3); if (over(p.x, p.z, 4, t.id)[0] < y) { stack(p, yaw(t, s), 3, y - 9); continue; } stack(p, yaw(t, s), n, y - n * 3); }
  for (let i = 0; i < 900 && cont.length < 1500; i++) { const x = lerp(X0 + 300, X1 - 300, rand()), z = lerp(Z0 + 300, Z1 - 300, rand()); if (!land(x, z)) continue; const a = V(x, 0, z), g = Math.floor(x / B - X0 / B), [lo, near] = over(x, z, 10); if (near > 130 || lo < 24) continue; if (tall.some((b) => Math.abs(b.p.x - x) < b.s[0] / 2 + 6 && Math.abs(b.p.z - z) < b.s[2] / 2 + 9)) continue; stack(a, 0, 1 + Math.floor(rand() * 4)); }

  // ---------- 큰 배: 배 위 길 아래 ----------
  { const t = by.ship, c0 = 50, c1 = t.length - 40, m = (c0 + c1) / 2, r = Math.atan2(t.frame(c1).p.x - t.frame(c0).p.x, t.frame(c1).p.z - t.frame(c0).p.z), L = (c1 - c0) * 0.92, a = flat(t, m, 0, 0), g = new THREE.Group(); g.position.copy(a); g.rotation.y = r;
    const sh = new THREE.Shape(); sh.moveTo(-17, -L / 2); sh.lineTo(17, -L / 2); sh.lineTo(17, L / 2 - 50); sh.quadraticCurveTo(15, L / 2 - 14, 0, L / 2); sh.quadraticCurveTo(-15, L / 2 - 14, -17, L / 2 - 50); const hg = new THREE.ExtrudeGeometry(sh, { depth: 15, bevelEnabled: false }).rotateX(-Math.PI / 2).scale(1, 1, -1); hg.index || hg.computeVertexNormals();
    const hull = new THREE.Mesh(hg, shader(`vec3 c=vW.y<4.?vec3(.5,.1,.13):vec3(.09,.13,.3);c*=.75+.25*abs(vN.x);c+=vec3(1.,.5,.5)*smoothstep(.5,.1,abs(vW.y-13.5))*.7;${FOGGED}`)); hull.position.y = -1; g.add(hull); add(g);
    for (let z = -L / 2 + 16; z < L / 2 - 50; z += 15.6) for (let x = -12.6; x < 14; x += 6.3) { const p = V(x, 0, z).applyAxisAngle(Y, r).add(a), lo = over(p.x, p.z, 6)[0], n = Math.min(Math.floor((lo - 15.5) / 3), 7); if (n > 0) stack(p, r, n, 14); }
  }
  inst(box, shader(`vec3 n=abs(vN);float u=n.x>.5?vL.z*vS.z:vL.x*vS.x;vec3 c=vC*(.34+.16*step(.5,fract(u*1.1))+.16*n.y+.1*n.x);c*=.8+.5*smoothstep(0.,60.,vW.y);c+=vC*.35*smoothstep(.46,.49,abs(vL.y))*(1.-n.y);${FOGGED}`), cont);

  // ---------- 떠 있는 갑판: 아래에서 빛을 뿜음 ----------
  { const A = [], J = []; for (const t of roads.filter((t) => t.route?.id === 'barge')) for (let s = 24; s < t.length - 10; s += 44) { const y = t.height(s) - 1.4, r = yaw(t, s); A.push({ p: flat(t, s, 0, y - 1.5), s: [t.W * 1.7, 3, 26], r }); for (const k of [-1, 1]) { A.push({ p: flat(t, s, k * t.W * 0.72, y - 4), s: [4.4, 3.4, 4.4], r }); J.push({ p: flat(t, s, k * t.W * 0.72, y - 15), s: 1 }); } } inst(box, new THREE.MeshLambertMaterial({ color: '#4c5a80' }), A); inst(new THREE.CylinderGeometry(1.9, 0.5, 19, 14, 1, true), shader('float a=pow(vUv.y,1.6)*(.7+.3*sin(vW.y*1.3+uT*22.));gl_FragColor=vec4(vec3(.25,.85,1.)*a*.7,1.);', { add: true }), J); }

  // ---------- 부두 크레인: 크레인 길을 안고 서 있고, 물가에도 줄지어 ----------
  const cr = (W) => mergeBoxes([...[-1, 1].flatMap((x) => [-7, 7].map((z) => [1.5, 60, 1.5, x * W, -22, z, '#e2813a'])), ...[-1, 1].flatMap((x) => [[1.2, 1.2, 14, x * W, 8, 0, '#e2813a'], [1.2, 1.2, 14, x * W, -14, 0, '#e2813a']]), ...[-7, 7].map((z) => [W * 2 + 2, 1.8, 1.8, 0, 8.5, z, '#e2813a']), [3.2, 2.2, 74, 0, 11, 14, '#f0964a'], [1, 15, 1, 0, 18, -5, '#e2813a'], [0.5, 0.5, 46, 0, 18.5, 17, '#c9cbe0', 0.0], [5, 3.4, 5, 0, 8.6, 24, '#dfe3f2'], [6, 3, 7, 0, 14, -16, '#dfe3f2']]);
  { const t = by.crane, A = []; for (let s = 90; s < t.length - 180; s += 118) { const p = flat(t, s, 0, t.height(s)), r = yaw(t, s), ok = [-1, 1].every((x) => [-7, 7].every((z) => { const q = V(x * 12, 0, z).applyAxisAngle(Y, r).add(p); return over(q.x, q.z, 1.5, 'crane')[0] > p.y + 30; })); if (ok) A.push({ p, r }); } inst(cr(12), steel, A); }
  { const A = []; for (let i = 0; i < 500 && A.length < 16; i++) { const t = by[['canal', 'dock', 'main'][i % 3]], s = rand() * t.length, x = (rand() < 0.5 ? -1 : 1) * (48 + rand() * 40), p = flat(t, s, x, 0), r = yaw(t, s) + (x > 0 ? -1 : 1) * Math.PI / 2; if ([...Array(9)].some((_, k) => { const q = V(0, 0, -24 + k * 10).applyAxisAngle(Y, r).add(p); return over(q.x, q.z, 13)[0] < 1e8; }) || A.some((a) => a.p.distanceTo(p) < 70) || tall.some((b) => Math.hypot(b.p.x - p.x, b.p.z - p.z) < 26)) continue; A.push({ p: p.setY(50), r }); } inst(cr(11), steel, A); }

  // ---------- 송전탑 길: 탑과 전선 / 전광판 길: 길옆 큰 화면 ----------
  { const t = by.lift, A = [], w = []; let prev = null; for (let s = 60; s < t.length - 60; s += 92) { const y = t.height(s), r = yaw(t, s); for (const k of [-1, 1]) { const p = flat(t, s, k * (t.W + 2), y), lo = over(p.x, p.z, 1.5, 'lift')[0]; A.push({ p: p.clone().setY(y + 2), s: [1.2, lo < y ? 20 : y * 2 + 24, 1.2], r }); } A.push({ p: flat(t, s, 0, y + 12), s: [t.W * 2 + 14, 1, 1], r }, { p: flat(t, s, 0, y + 16), s: [t.W * 2 + 8, 0.8, 0.8], r }); const e = [-14, -9, 9, 14].map((x) => flat(t, s, x, y + 12)); if (prev) e.forEach((b, i) => { const a = prev[i]; for (let k = 0; k < 8; k++) for (const u of [k / 8, (k + 1) / 8]) w.push(V(lerp(a.x, b.x, u), lerp(a.y, b.y, u) - 18 * u * (1 - u), lerp(a.z, b.z, u))); }); prev = e; }
    inst(box, new THREE.MeshLambertMaterial({ color: '#8f7fc0' }), A); add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(w), new THREE.LineBasicMaterial({ color: '#c9a2ff' }))); }
  { const t = by.sign, A = [], F = []; for (let s = 60; s < t.length - 40; s += 66) for (const k of [-1, 1]) { const p = flat(t, s, k * (t.W + 7), t.height(s) + 9), r = yaw(t, s) - k * 0.95; if (over(p.x, p.z, 6, 'sign')[0] < p.y + 14) continue; A.push({ p, s: [16, 9, 1], r, c: pick(rand()) }); F.push({ p: p.clone().setY(p.y - 24), s: [1.2, 42, 1.2], r }); }
    inst(box, shader(`vec3 c=vec3(.04,.03,.09);if(abs(vN.z)>.5){vec2 p=vL.xy;float k=fract(vC.r*7.+vC.g*3.);float v=k<.33?smoothstep(.08,.0,abs(p.y-.22*sin(p.x*9.+uT*3.)))+smoothstep(.06,.0,abs(p.y-.22*sin(p.x*9.+uT*3.+1.6)))*.6:k<.66?step(.5,fract((p.x+abs(p.y))*3.-uT*.9)):smoothstep(.34,.3,length(p*vec2(1.7,1.)))*step(.5,fract(length(p*vec2(1.7,1.))*7.-uT));c=mix(vC*.22,vC*1.3+.1,v);c*=step(abs(p.x),.485)*step(abs(p.y),.47)*.9+.1;}${FOGGED}`), A); inst(box, conc, F); }

  // ---------- 물 위 작은 배와 탐조등 ----------
  const boats = []; for (let i = 0; i < 26; i++) { const p = wet[Math.floor(rand() * wet.length)]; boats.push({ x: p.x + (rand() - 0.5) * 60, z: p.z + (rand() - 0.5) * 60, r: rand() * 6.28, v: 0.02 + rand() * 0.05, R: 8 + rand() * 14 }); }
  const bm = add(new THREE.InstancedMesh(mergeBoxes([[3, 1.4, 9, 0, 0.6, 0, '#3a4a78'], [2.2, 1.6, 3, 0, 2, -1.4, '#f4efff'], [0.3, 3, 0.3, 0, 4, -1.4, '#ffc76a'], [0.6, 0.6, 0.6, 0, 5.6, -1.4, '#ffe9b0']]), steel, boats.length)); bm.frustumCulled = false;
  const ray = new THREE.Group(), rm = shader('float e=1.-abs(vUv.x*2.-1.);gl_FragColor=vec4(vC*(1.-vUv.y)*.1*(1.+uPow),1.);', { add: true }); for (let i = 0; i < 6; i++) { const s = (i + 0.5) / 6 * main.length, p = flat(main, s, (i % 2 ? -1 : 1) * 190, 20), m = new THREE.Mesh(new THREE.CylinderGeometry(20, 2, 520, 18, 1, true).translate(0, 260, 0), rm); m.position.copy(p); m.ph = i * 1.7; ray.add(m); } add(ray);

  let pow = 0;
  return { root, sky, lamp, th, groundY: SEA, over, tall, update(G, dt) {
    pow = lerp(pow, G.burn ? 0.4 + 0.6 * G.burn.e : 0, 1 - Math.exp(-(G.burn ? 9 : 2.2) * dt)); const t = U.uT.value = (U.uT.value + dt) % 1000; U.uS.value = G.st.s; U.uPow.value = pow; U.uE.value = G.e;
    boats.forEach((b, i) => { const a = b.r + t * b.v; bm.setMatrixAt(i, M4.compose(S3.set(b.x + Math.cos(a) * b.R, 0.2 + 0.15 * Math.sin(t + i), b.z + Math.sin(a) * b.R), Qt.setFromAxisAngle(Y, -a), V(1, 1, 1))); }); bm.instanceMatrix.needsUpdate = true;
    for (const m of ray.children) { m.rotation.x = 0.4 * Math.sin(t * 0.23 + m.ph); m.rotation.z = 0.45 * Math.cos(t * 0.19 + m.ph * 2); }
  } };
}
