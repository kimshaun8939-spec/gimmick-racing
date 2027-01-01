// 오로라 댐 풍경: 지형은 길에서부터 계산 (길마다 정한 바닥 깊이·너비에서 비탈이 올라감) → 산이 길을 가릴 수 없음
import * as THREE from 'three';
import { clamp, lerp, rng, ribbon, rail, spot, mergeBoxes, canvasTex, roadTexture, finishGate } from './core.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), C = (c) => new THREE.Color(c);
const FOG = '#1a2d4c', LAKE = -14;
const U = { uT: { value: 0 }, uS: { value: 0 }, uPow: { value: 0 }, uE: { value: 0 }, uFog: { value: C(FOG) } };
const NOISE = `uniform float uT,uS,uPow,uE;uniform vec3 uFog;
float h2(vec2 p){p=fract(p*vec2(.1031,.11369));p+=dot(p,p.yx+19.19);return fract((p.x+p.y)*p.x);}
float n2(vec2 x){vec2 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+1.),f.x),f.y);}
vec3 pal(float x){x=fract(x)*4.;vec3 a=vec3(.06,.38,1.),b=vec3(.05,.95,.85),c=vec3(.55,.16,1.),d=vec3(1.,.17,.55);return x<1.?mix(a,b,x):x<2.?mix(b,c,x-1.):x<3.?mix(c,d,x-2.):mix(d,a,x-3.);}
`;
const TAIL = '\n#include <colorspace_fragment>\n';
const shader = (frag, o = {}) => new THREE.ShaderMaterial({ uniforms: { ...U, ...o.uniforms }, side: THREE.DoubleSide, transparent: !!o.add || !!o.alpha, depthWrite: !o.add && !o.alpha, blending: o.add ? THREE.AdditiveBlending : THREE.NormalBlending,
  vertexShader: 'varying vec2 vUv;varying vec3 vW;varying float vD;void main(){vUv=uv;vec4 w=vec4(position,1.);\n#ifdef USE_INSTANCING\nw=instanceMatrix*w;\n#endif\nw=modelMatrix*w;vW=w.xyz;vec4 m=viewMatrix*w;vD=-m.z;gl_Position=projectionMatrix*m;}',
  fragmentShader: 'varying vec2 vUv;varying vec3 vW;varying float vD;' + NOISE + 'void main(){' + frag + TAIL + '}' });
const noise2 = (() => { const h = (x, y) => { let t = Math.imul(x, 374761393) ^ Math.imul(y, 668265263); t = Math.imul(t ^ (t >>> 13), 1274126177); return ((t ^ (t >>> 16)) >>> 0) / 4294967296; }; return (x, y) => { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v); return lerp(lerp(h(i, j), h(i + 1, j), a), lerp(h(i, j + 1), h(i + 1, j + 1), a), b); }; })();

export function buildDam(scene, track) {
  const root = new THREE.Group(), rand = rng(77), T = track.tags, W = track.W, L = track.length, [, falls, gap2] = track.gaps;
  scene.add(root); scene.fog = new THREE.Fog(FOG, 160, 1500);
  const add = (m) => { root.add(m); return m; };
  const inTag = (s, k, m = 0) => T[k] && s > T[k].s0 - m && s < T[k].s1 + m, inGap = (s, m = 0) => track.gaps.some((g) => s > g.s0 - m && s < g.s1 + m);
  /** 기울지 않은 길 기준 위치: x 옆(+오른쪽), y 절대 높이 */
  const flat = (s, x, y, out = V()) => { const f = track.frame(s), l = Math.hypot(f.t.x, f.t.z); return out.set(f.p.x - f.t.z / l * x, y, f.p.z + f.t.x / l * x); };
  const yaw = (s) => { const t = track.frame(s).t; return Math.atan2(t.x, t.z); };
  /** 길을 따라 밀어 낸 면. prof(s) = [[옆, 절대 높이], …] */
  const sweep = (s0, s1, prof, mat, step = 6, uLen = 24) => {
    const n = Math.max(1, Math.round((s1 - s0) / step)), pos = [], uv = [], idx = [], p = V(); let m;
    for (let i = 0; i <= n; i++) { const s = lerp(s0, s1, i / n), q = prof(s); m = q.length; let d = 0; q.forEach(([x, y], j) => { flat(s, x, y, p); pos.push(p.x, p.y, p.z); if (j) d += Math.hypot(x - q[j - 1][0], y - q[j - 1][1]); uv.push((s - s0) / uLen, d / uLen); if (i < n && j < m - 1) { const a = i * m + j; idx.push(a, a + 1, a + m, a + m, a + 1, a + m + 1); } }); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return add(new THREE.Mesh(g, mat));
  };
  const M4 = new THREE.Matrix4(), Qt = new THREE.Quaternion(), Y = V(0, 1, 0), S3 = V();
  const inst = (geo, mat, arr) => { if (!arr.length) return; const m = new THREE.InstancedMesh(geo, mat, arr.length); arr.forEach((a, i) => { m.setMatrixAt(i, M4.compose(a.p, a.q || Qt.setFromAxisAngle(Y, a.r || 0), S3.set(...[].concat(a.s ?? 1, a.s ?? 1, a.s ?? 1).slice(0, 3)))); if (a.c) m.setColorAt(i, a.c); }); m.frustumCulled = false; return add(m); };

  // ---------- 하늘: 별과 오로라 ----------
  const sky = add(new THREE.Mesh(new THREE.SphereGeometry(3000, 40, 24), shader(`vec3 d=normalize(vW-cameraPosition);float y=d.y;vec3 c=mix(vec3(.028,.075,.17),vec3(.008,.016,.05),smoothstep(.05,.6,y));c=mix(uFog,c,smoothstep(-.02,.16,y));
    vec2 sp=d.xz/(abs(y)+.25)*90.;float st=step(.985,h2(floor(sp)))*smoothstep(.5,.1,length(fract(sp)-.5))*smoothstep(.1,.35,y);c+=st*.7;
    vec2 q=d.xz/(y+.22);for(int i=0;i<2;i++){float f=float(i);float w=q.y*1.1+f*1.7+.9*n2(vec2(q.x*.9+f*9.,uT*.03))+.35*n2(vec2(q.x*3.,uT*.07+f));float b=exp(-pow(fract(w*.55)-.28,2.)*34.);b*=.45+.9*n2(vec2(q.x*9.+f*4.,uT*.25));b*=smoothstep(.07,.3,y)*(1.-smoothstep(.55,.95,y));c+=b*mix(vec3(.05,.72,.5),vec3(.4,.14,.85),smoothstep(.2,.62,y+.15*n2(q*2.)))*(.62-.2*f);}
    gl_FragColor=vec4(c,1.);`))); sky.material.depthWrite = false; sky.frustumCulled = false; sky.renderOrder = -10;
  root.add(new THREE.HemisphereLight('#8fb6e8', '#2b3a4a', 1.7));
  const moon = new THREE.DirectionalLight('#bcd8ff', 1.5); moon.position.set(-60, 90, 50); root.add(moon);
  const lamp = new THREE.DirectionalLight('#ffffff', 1.4); root.add(lamp, lamp.target);

  // ---------- 지형 ----------
  const smp = []; // 길 표본마다 왼쪽·오른쪽 바닥 깊이와 너비
  const yEnd = track.height(T.spiral.s1), poolY = track.height(falls.s1 + 60) - 17, riverY = (s) => track.height(Math.min(s, falls.s0 - 44)) - 9;
  for (let s = 0; s < L; s += 8) {
    const y = track.height(s); let a = [8, W + 9], b = [8, W + 9], sl = 0.85;
    if (inTag(s, 'crest')) { a = [34, 600]; b = [104, 150]; }
    else if (inTag(s, 'slope') && inGap(s, 40)) a = b = [18, W + 22];
    else if (inTag(s, 'river')) a = b = [16, 62];
    else if (s > falls.s0 && s < T.spiral.s0) a = b = [y - poolY + 7, 84];
    else if (inTag(s, 'spiral')) a = b = [y - yEnd + 15, 120];
    else if (inTag(s, 'hall', 30)) { a = b = [3, W + 22]; sl = 1.1; }
    else if (s > gap2.s1 - 60) { const k = inTag(s, 'bridge', 200) ? 300 : 90; a = b = [y - LAKE + 10, k]; sl = 0.6; }
    else if (s > T.hall.s1) a = b = [12, W + 22];
    smp.push([a[0], a[1], b[0], b[1], sl, y]);
  }
  const Sm = smp.map((_, i) => { const o = [0, 0, 0, 0, 0, smp[i][5]]; let n = 0; for (let j = -3; j <= 3; j++) { const q = smp[clamp(i + j, 0, smp.length - 1)]; for (let k = 0; k < 5; k++) o[k] += q[k]; n++; } for (let k = 0; k < 5; k++) o[k] /= n; const f = track.frame(i * 8), l = Math.hypot(f.t.x, f.t.z); return [...o, f.p.x, f.p.z, f.t.x / l, f.t.z / l]; });
  const X0 = Math.min(...Sm.map((q) => q[6])) - 620, X1 = Math.max(...Sm.map((q) => q[6])) + 620, Z0 = Math.min(...Sm.map((q) => q[7])) - 620, Z1 = Math.max(...Sm.map((q) => q[7])) + 620;
  const CELL = 15, NX = Math.ceil((X1 - X0) / CELL), NZ = Math.ceil((Z1 - Z0) / CELL), H = new Float32Array((NX + 1) * (NZ + 1)), D = new Float32Array(H.length);
  const far = Sm.map((q) => q);
  for (let j = 0; j <= NZ; j++) for (let i = 0; i <= NX; i++) {
    const x = X0 + i * CELL, z = Z0 + j * CELL; let best = 1e9, fl = 0, d2 = 1e9;
    for (const q of far) { const dx = x - q[6], dz = z - q[7], al = Math.abs(dx * q[8] + dz * q[9]), lt = dz * q[8] - dx * q[9], R = lt > 0, dep = R ? q[2] : q[0], wd = R ? q[3] : q[1], e = Math.max(0, Math.abs(lt) - wd) + Math.max(0, al - 6) * 1.15, c = q[5] - dep + e * q[4]; if (c < best) { best = c; fl = e; } const dd = dx * dx + dz * dz; if (dd < d2) d2 = dd; }
    const rough = clamp(fl / 50, 0, 1), cap = 150 + 150 * noise2(x / 330 + 5, z / 330) + 40 * noise2(x / 90, z / 90);
    H[j * (NX + 1) + i] = Math.min(best + rough * (noise2(x / 62, z / 62) - 0.55) * 46 + Math.min(1, fl / 12) * (noise2(x / 23, z / 23) - 0.6) * 9, cap); D[j * (NX + 1) + i] = Math.sqrt(d2);
  }
  const at = (G, x, z) => { const u = clamp((x - X0) / CELL, 0, NX - 0.001), v = clamp((z - Z0) / CELL, 0, NZ - 0.001), i = Math.floor(u), j = Math.floor(v), a = j * (NX + 1) + i; return lerp(lerp(G[a], G[a + 1], u - i), lerp(G[a + NX + 1], G[a + NX + 2], u - i), v - j); };
  const gy = (x, z) => at(H, x, z);
  {
    const pos = [], col = [], idx = [], c = C('#000'), rock = C('#4a5870'), dark = C('#26324a'), snow = C('#cfe2f4'), moss = C('#27474a');
    for (let j = 0; j <= NZ; j++) for (let i = 0; i <= NX; i++) {
      const k = j * (NX + 1) + i, h = H[k], sl = Math.hypot(H[k + (i < NX ? 1 : -1)] - h, H[clamp(j + 1, 0, NZ) * (NX + 1) + i] - h) / CELL, n = noise2(i * 0.7, j * 0.7);
      c.copy(dark).lerp(rock, clamp(0.25 + n * 0.8, 0, 1)); if (sl < 0.5) c.lerp(moss, 0.75 * (1 - sl * 2)); c.lerp(snow, clamp((h - 105 + n * 50) / 70, 0, 1) * clamp(1.5 - sl, 0.15, 0.9));
      pos.push(X0 + i * CELL, h, Z0 + j * CELL); col.push(c.r, c.g, c.b); if (i < NX && j < NZ) { const a = k, b = k + 1, d = k + NX + 1; if ((i + j) % 2) idx.push(a, d, b, b, d, d + 1); else idx.push(a, d, d + 1, a, d + 1, b); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
    add(new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true })));
  }
  // 먼 산
  { const A = []; const cx = (X0 + X1) / 2, cz = (Z0 + Z1) / 2; for (let i = 0; i < 46; i++) { const a = i / 46 * 6.283, r = 1 + rand() * 0.25; A.push({ p: V(cx + Math.cos(a) * (X1 - X0) * 0.62 * r, 60, cz + Math.sin(a) * (Z1 - Z0) * 0.8 * r), s: [230 + rand() * 160, 330 + rand() * 260, 230 + rand() * 160], r: rand() * 6, c: C('#6d88b4').multiplyScalar(0.7 + rand() * 0.5) }); } inst(new THREE.ConeGeometry(1, 1, 6), shader('float k=smoothstep(40.,300.,vW.y);gl_FragColor=vec4(mix(uFog,vec3(.055,.105,.2),k*.8),1.);'), A); }

  // ---------- 물 ----------
  const water = shader(`vec3 v=normalize(cameraPosition-vW);vec2 q=vW.xz*.045;float a=n2(q+vec2(uT*.25,uT*.1)),b=n2(q*2.7-vec2(uT*.3,uT*.22));float f=pow(1.-clamp(v.y+(a-.5)*.16,0.,1.),3.);
    vec3 c=mix(vec3(.012,.07,.11),vec3(.07,.2,.3),f);float s=n2(vec2(vW.x*.012+a*.9,vW.z*.012+b*.6)+uT*.03);c+=f*mix(vec3(.03,.5,.38),vec3(.3,.14,.6),smoothstep(.35,.65,s))*smoothstep(.35,.75,a*.6+b*.5)*.55;float r=n2(vec2(vW.x*.5+a*3.,vW.z*.5-uT*.9))*n2(vec2(vW.x*.9-uT*.7,vW.z*.9+b*2.));c+=smoothstep(.5,.8,r)*.16*(1.-smoothstep(60.,420.,vD));
    gl_FragColor=vec4(mix(c,uFog,smoothstep(200.,1500.,vD)),1.);`);
  const foam = (dir) => shader(`float y=vUv.y*24.,x=vUv.x*24.;float n=n2(vec2(x*.55,y*.1-uT*${dir}))*.6+n2(vec2(x*1.7,y*.28-uT*${dir}*1.9))*.5;vec3 c=mix(vec3(.1,.34,.46),vec3(.72,.95,1.),smoothstep(.35,.85,n));gl_FragColor=vec4(mix(c,uFog,smoothstep(200.,1500.,vD)),.93);`, { alpha: true });
  const fallMat = foam('5.5');
  const cr = T.crest, crestY = track.height((cr.s0 + cr.s1) / 2);
  sweep(cr.s0 - 50, cr.s1 + 50, () => [[-W - 1, crestY - 7], [-180, crestY - 7], [-640, crestY - 7]], water, 10);
  sweep(T.river.s0 - 30, falls.s0 + 3, (s) => [-72, -30, 0, 30, 72].map((x) => [x, riverY(s)]), water, 6);
  sweep(cr.s0 + 10, cr.s1 - 10, () => [[W + 42, crestY - 97], [178, crestY - 97]], water, 8);
  const sheet = (s, w, y1, y0, bulge) => { const g = new THREE.PlaneGeometry(w, 1, 24, 14), p = g.attributes.position, o = V(); for (let i = 0; i < p.count; i++) { const k = 0.5 - p.getY(i); flat(s + bulge * Math.sqrt(k), p.getX(i), lerp(y1, y0, k * k * 0.6 + k * 0.4), o); p.setXYZ(i, o.x, o.y, o.z); g.attributes.uv.setXY(i, p.count ? (i % 25) / 24 * w / 24 : 0, k * (y1 - y0) / 24); } return add(new THREE.Mesh(g, fallMat)); };
  sheet(falls.s0 + 3, 132, riverY(falls.s0), poolY - 1, 13);
  sweep(falls.s0 + 4, T.spiral.s0 + 24, () => [-95, 0, 95].map((x) => [x, poolY]), water, 8);
  sheet(T.spiral.s0 + 24, 150, poolY, yEnd - 15, 12);
  { const m = add(new THREE.Mesh(new THREE.PlaneGeometry(X1 - X0 + 1200, Z1 - Z0 + 1200).rotateX(-Math.PI / 2), water)); m.position.set((X0 + X1) / 2, LAKE, (Z0 + Z1) / 2); }

  // ---------- 길 ----------
  const th = { road: '#202632', line: '#dff3ff' }, xs = [-W, -W * 0.66, -W * 0.33, 0, W * 0.33, W * 0.66, W];
  const roadMat = new THREE.MeshStandardMaterial({ map: roadTexture(th), roughness: 0.62, metalness: 0.1, side: THREE.DoubleSide });
  const wall = new THREE.MeshLambertMaterial({ color: '#5a6a80', side: THREE.DoubleSide });
  // 가장자리 불빛: 평소엔 은은하게, 에너지를 터뜨리면 차 앞쪽으로 밝게 달려 나감
  const edge = shader(`float d=vUv.x-uS;float w=exp(-pow((d-70.)/85.,2.))*uPow+exp(-pow(d/26.,2.))*uE*.7;vec3 c=mix(vec3(.16,.62,.62),pal(vUv.x*.006-uT*.5),clamp(w*1.3,0.,1.))*(.55+2.1*w);gl_FragColor=vec4(mix(c,uFog,smoothstep(200.,1500.,vD)*.8),1.);`);
  let a0 = 0; const runs = []; for (const g of track.gaps) { runs.push([a0, g.s0]); a0 = g.s1; } runs.push([a0, L]);
  for (const [s0, s1] of runs) { add(ribbon(track, s0, s1, xs, 0, roadMat)); add(ribbon(track, s0, s1, [-W - 0.3, W + 0.3], -1.5, wall)); for (const sg of [-1, 1]) { add(rail(track, sg * (W + 0.25), -1.5, 0.85, wall, s0, s1 + 2)); add(rail(track, sg * (W + 0.22), 0.85, 1.12, edge, s0, s1 + 2)); } }
  finishGate(root, track, xs);
  // 도약대 끝 줄무늬
  const hz = new THREE.MeshBasicMaterial({ map: canvasTex(256, 64, (g, w, h) => { g.fillStyle = '#1b222e'; g.fillRect(0, 0, w, h); g.fillStyle = '#ffd24a'; for (let i = -1; i < 9; i++) { g.beginPath(); g.moveTo(i * 32, h); g.lineTo(i * 32 + 16, h); g.lineTo(i * 32 + 48, 0); g.lineTo(i * 32 + 32, 0); g.fill(); } }), side: THREE.DoubleSide });
  for (const g of track.gaps) { add(ribbon(track, g.s0 - 5, g.s0, xs, 0.05, hz, 5)); }

  // ---------- 댐 ----------
  const conc = canvasTex(512, 512, (g, w, h) => { g.fillStyle = '#8b98aa'; g.fillRect(0, 0, w, h); const r = rng(4); for (let i = 0; i < 90; i++) { g.fillStyle = r() < 0.5 ? '#ffffff10' : '#1d2b3e16'; g.fillRect(r() * w, r() * h, 20 + r() * 50, 60 + r() * 200); } g.fillStyle = '#2b3a5055'; for (let i = 0; i < 4; i++) { g.fillRect(0, i * 128, w, 4); g.fillRect(i * 128, 0, 4, h); } }, true);
  const concM = new THREE.MeshLambertMaterial({ map: conc, side: THREE.DoubleSide });
  const face = (o = 0) => [[W + 0.3, 1], [W + 2.5 + o, 1], [W + 2.5 + o, -7], [W + 7 + o, -22], [W + 20 + o, -58], [W + 46 + o, -106]].map(([x, y]) => [x, crestY + y]);
  sweep(cr.s0 - 46, cr.s1 + 46, () => face(), concM, 6, 30);
  sweep(cr.s0 - 46, cr.s1 + 46, () => [[-W - 0.3, crestY + 1], [-W - 2.2, crestY + 1], [-W - 2.2, crestY - 30]], concM, 6, 30);
  const strip = shader('gl_FragColor=vec4(pal(vUv.x*.09-uT*.06)*(.5+uPow*1.3),1.);');
  for (const [x, y] of [[W + 2.9, -5], [W + 11.9, -35], [W + 27, -69]]) sweep(cr.s0 - 20, cr.s1 + 20, () => [[x, crestY + y], [x + 0.5, crestY + y - 1.5]], strip);
  // 수문에서 쏟아지는 물과 물보라
  const puff = canvasTex(64, 64, (g) => { const r = g.createRadialGradient(32, 32, 2, 32, 32, 31); r.addColorStop(0, 'rgba(210,240,255,.5)'); r.addColorStop(1, 'rgba(210,240,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); }), mist = [];
  const cm = (cr.s0 + cr.s1) / 2;
  for (let i = -2; i <= 2; i++) { const s = cm + i * 46; sweep(s - 8, s + 8, () => [[W + 3, -8], [W + 12, -20], [W + 27, -58], [W + 54, -105]].map(([x, y]) => [x, crestY + y]), fallMat, 4); for (let k = 0; k < 5; k++) mist.push(flat(s + rand() * 20 - 10, W + 50 + rand() * 14, crestY - 100 + rand() * 12)); }
  for (let k = 0; k < 26; k++) { mist.push(flat(falls.s0 + 14 + rand() * 14, rand() * 130 - 65, poolY + 2 + rand() * 9)); mist.push(flat(T.spiral.s0 + 38 + rand() * 8, rand() * 140 - 70, yEnd - 10 + rand() * 10)); }
  add(new THREE.Points(new THREE.BufferGeometry().setFromPoints(mist), new THREE.PointsMaterial({ map: puff, size: 34, transparent: true, depthWrite: false, opacity: 0.5, color: '#bfe6ff' })));
  // 길 위를 지나는 문틀 (댐 크레인)
  const sign = (text, w, h, col = '#8ff5e2') => new THREE.MeshBasicMaterial({ map: canvasTex(1024, Math.round(1024 * h / w), (g, W1, H1) => { g.fillStyle = '#121c2b'; g.fillRect(0, 0, W1, H1); g.fillStyle = col; g.font = `800 ${Math.round(H1 * 0.62)}px Pretendard,"Malgun Gothic",sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, W1 / 2, H1 * 0.53); }) });
  const steel = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.3 }), yl = '#d9a63a', gr = '#49566a';
  const gantry = (s, text) => { const g = new THREE.Group(), x = W + 3.2; g.add(new THREE.Mesh(mergeBoxes([...[-1, 1].flatMap((k) => [[1.3, 17, 1.3, k * x, 7.5, -3, yl], [1.3, 17, 1.3, k * x, 7.5, 3, yl], [1, 1, 7, k * x, 15, 0, gr], [0.7, 0.7, 7, k * x, 6, 0, gr]]), [x * 2 + 5, 2, 1.4, 0, 16.8, -3, yl], [x * 2 + 5, 2, 1.4, 0, 16.8, 3, yl], [6, 3.6, 7.5, 7, 19.4, 0, gr], [1, 1, 6, -6, 17.9, 0, gr]]), steel)); const b = new THREE.Mesh(new THREE.PlaneGeometry(20, 3), sign(text, 20, 3)); b.position.set(-3, 13.9, -3.1); b.rotation.y = Math.PI; g.add(b); g.position.copy(flat(s, 0, track.height(s))); g.rotation.y = yaw(s); add(g); };
  gantry(cr.s0 + 20, '오로라 댐'); gantry(cm + 40, '수문 3'); gantry(T.slope.s0 + 70, '물길 계곡');
  // 물 위 취수탑
  const winT = canvasTex(64, 128, (g, w, h) => { g.fillStyle = '#39465c'; g.fillRect(0, 0, w, h); const r = rng(9); for (let y = 8; y < h; y += 16) for (let x = 7; x < w; x += 14) { g.fillStyle = r() < 0.6 ? '#ffdf9c' : '#4e5d78'; g.fillRect(x, y, 8, 7); } }), winM = new THREE.MeshLambertMaterial({ map: winT, emissiveMap: winT, emissive: '#fff', emissiveIntensity: 0.7 });
  { const A = [], B = []; for (const [s, x, h] of [[cm - 120, -58, 26], [cm + 30, -64, 32], [cm + 150, -52, 24]]) { const p = flat(s, x, crestY - 7 + h / 2 - 4); A.push({ p, s: [13, h, 13], r: yaw(s) }); B.push({ p: p.clone().setY(p.y + h / 2 + 1), s: [16, 2, 16], r: yaw(s) }); } inst(new THREE.BoxGeometry(1, 1, 1), winM, A); inst(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial({ color: '#c3ccd8' }), B); }

  // ---------- 나선 길 가운데 탑 ----------
  const sp = T.spiral, sMid = (sp.s0 + sp.s1) / 2, kSp = track.curv(sMid), cen = flat(sMid, 1 / kSp, 0), yB = yEnd - 20, yT = track.height(sp.s0) + 62, RT = 30;
  { const g = new THREE.Group(); g.position.set(cen.x, 0, cen.z); add(g);
    const body = new THREE.Mesh(new THREE.CylinderGeometry(RT * 0.82, RT, yT - yB, 28, 1), new THREE.MeshLambertMaterial({ map: conc.clone() })); body.material.map.repeat.set(6, 5); body.position.y = (yT + yB) / 2; g.add(body);
    const coil = shader('float k=.5+.5*sin(vW.y*.09-uT*3.);gl_FragColor=vec4(pal(vW.y*.012-uT*.12)*(.45+.75*k+uPow*1.6),1.);'); for (let y = yEnd + 6; y < yT; y += 13) { const r = new THREE.Mesh(new THREE.TorusGeometry(lerp(RT, RT * 0.82, (y - yB) / (yT - yB)) + 0.9, 0.95, 8, 48).rotateX(Math.PI / 2), coil); r.position.y = y; g.add(r); }
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(RT * 1.25, RT * 0.85, 9, 28), winM); cap.position.y = yT + 4; g.add(cap); const ball = new THREE.Mesh(new THREE.IcosahedronGeometry(11, 3), coil); ball.position.y = yT + 20; g.add(ball);
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(26, 6, 620, 24, 1, true), shader('float e=pow(1.-abs(vUv.x*2.-1.)*0.,1.);gl_FragColor=vec4(pal(vUv.y*.7-uT*.1)*(1.-vUv.y)*(.1+.2*uPow)*e,1.);', { add: true })); beam.position.y = yT + 330; g.add(beam);
    const A = []; for (let s = sp.s0 + 30; s < sp.s1 - 10; s += 51) { const p = flat(s, Math.sign(kSp) * (W + 0.5), 0), d = Math.hypot(p.x - cen.x, p.z - cen.z), y = track.height(s) - 2.4, a = Math.atan2(cen.x - p.x, cen.z - p.z); A.push({ p: V((p.x + cen.x) / 2, y, (p.z + cen.z) / 2), s: [3, 1.8, d], r: a }); A.push({ p: flat(s, 0, y), s: [2.4, 1.4, W * 2], r: a }); } inst(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial({ color: '#6b7b93' }), A); }

  // ---------- 발전소 안 ----------
  const hl = T.hall, hy = track.height(hl.s0 + 20), wx = W + 9;
  const pan = canvasTex(512, 512, (g, w, h) => { g.fillStyle = '#55637a'; g.fillRect(0, 0, w, h); for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#5f6e86' : '#4d5a70'; g.fillRect(i * 64, 0, 62, h); } g.fillStyle = '#2d384a'; for (let i = 0; i < 4; i++) g.fillRect(0, i * 128, w, 6); }, true);
  sweep(hl.s0, hl.s1, () => [[-wx, -1.6], [-wx, 16], [-wx + 7, 22], [0, 24], [wx - 7, 22], [wx, 16], [wx, -1.6]].map(([x, y]) => [x, hy + y]), new THREE.MeshLambertMaterial({ map: pan, emissive: '#3d4a61', emissiveMap: pan, side: THREE.DoubleSide }), 5);
  sweep(hl.s0, hl.s1, () => [[-wx, hy - 1.3], [wx, hy - 1.3]], new THREE.MeshLambertMaterial({ color: '#3a4558', side: THREE.DoubleSide }), 5);
  const warm = shader(`vec3 c=mix(vec3(1.,.8,.5),pal(vW.x*.004+vW.z*.004-uT*.3),clamp(uPow*1.2,0.,.9));gl_FragColor=vec4(c*(1.15+uPow),1.);`);
  for (const sg of [-1, 1]) sweep(hl.s0 + 2, hl.s1 - 2, () => [[sg * (wx - 0.2), hy + 11.5], [sg * (wx - 0.2), hy + 13.2]], strip, 5);
  { const bar = [], rib = [], gen = [], ring = [], top = [], q0 = Y; for (let s = hl.s0 + 8; s < hl.s1 - 4; s += 17) { const r = yaw(s); bar.push({ p: flat(s, 0, hy + 22.2), s: [24, 0.4, 1.5], r }); for (const sg of [-1, 1]) rib.push({ p: flat(s, sg * (wx - 0.5), hy + 7.4), s: [1, 18, 1.4], r }); }
    for (let s = hl.s0 + 30; s < hl.s1 - 20; s += 34) for (const sg of [-1, 1]) { const p = flat(s, sg * (W + 4.9), hy + 1.4); gen.push({ p, s: 1 }); for (const dy of [-1.2, 1.5, 3.4]) ring.push({ p: p.clone().setY(hy + 1.4 + dy), s: 1 }); top.push({ p: p.clone().setY(hy + 5.1), s: 1 }); }
    const box = new THREE.BoxGeometry(1, 1, 1); inst(box, warm, bar); inst(box, new THREE.MeshLambertMaterial({ color: '#8492a8' }), rib); inst(new THREE.CylinderGeometry(3, 3.3, 5.6, 20), new THREE.MeshStandardMaterial({ color: '#6f8fb0', roughness: 0.4, metalness: 0.4 }), gen); inst(new THREE.TorusGeometry(3.15, 0.2, 6, 28).rotateX(Math.PI / 2), strip, ring); inst(new THREE.CylinderGeometry(1.1, 2, 2, 16), new THREE.MeshStandardMaterial({ color: '#d5a44a', roughness: 0.4, metalness: 0.4 }), top); }
  for (const [s, text] of [[hl.s0, '오로라 발전소'], [hl.s1, '']]) { const g = new THREE.Group(); g.add(new THREE.Mesh(mergeBoxes([[16, 36, 6, -(wx + 8), 15, 0, '#7f8da2'], [16, 36, 6, wx + 8, 15, 0, '#7f8da2'], [wx * 2 + 32, 13, 6, 0, 28.6, 0, '#8f9cb0'], [wx * 2 + 38, 2, 8, 0, 36, 0, '#4a586e']]), steel)); if (text) { const b = new THREE.Mesh(new THREE.PlaneGeometry(38, 6), sign(text, 38, 6)); b.position.set(0, 29, -3.1); b.rotation.y = Math.PI; g.add(b); } g.position.copy(flat(s, 0, hy)); g.rotation.y = yaw(s); add(g); }

  // ---------- 마지막 다리 ----------
  const br = T.bridge, cab = [], tower = [], tl = []; const qd = new THREE.Quaternion();
  for (const s of [br.s0 + 110, br.s0 + 350]) {
    const y = track.height(s), r = yaw(s); for (const sg of [-1, 1]) { tower.push({ p: flat(s, sg * (W + 3), y + 24), s: [3, 96, 4], r }); tl.push({ p: flat(s - 2.1, sg * (W + 3), y + 34), s: [0.7, 70, 0.3], r }); } tower.push({ p: flat(s, 0, y + 62), s: [W * 2 + 6, 3, 3], r }, { p: flat(s, 0, y - 5), s: [W * 2 + 8, 3, 5], r });
    for (const sg of [-1, 1]) for (let k = -8; k <= 8; k++) if (k) { const a = flat(s, sg * (W + 3), y + 70 - Math.abs(k) * 1.2), b = flat(s + k * 14, sg * (W + 0.6), y + 0.4), d = b.clone().sub(a), len = d.length(); cab.push({ p: a.add(b).multiplyScalar(0.5), s: [1, len, 1], q: qd.clone().setFromUnitVectors(Y, d.normalize()) }); }
  }
  const bx = new THREE.BoxGeometry(1, 1, 1); inst(bx, new THREE.MeshLambertMaterial({ color: '#a9b7ca' }), tower); inst(bx, strip, tl);
  inst(new THREE.CylinderGeometry(0.16, 0.16, 1, 5), shader('gl_FragColor=vec4(pal(vW.y*.012-uT*.25)*(.45+uPow*1.3),1.);'), cab);

  // ---------- 받침·가로등·송전탑·나무·바위 ----------
  const pier = [], post = [], head = [];
  for (let s = 24; s < L - 10; s += 32) {
    if (inTag(s, 'hall', 10) || inGap(s, 14)) continue; const y = track.height(s), f = flat(s, 0, 0), g = Math.max(gy(f.x, f.z), LAKE - 3), r = yaw(s), hh = y - 1.5 - g;
    if (hh > 5 && !inTag(s, 'crest', 50) && !inTag(s, 'spiral', 20) && !(s > br.s0 + 20)) pier.push({ p: V(f.x, g + hh / 2 - 1, f.z), s: [10, hh + 2, 2.6], r });
    for (const sg of inTag(s, 'spiral', -20) ? [-Math.sign(kSp)] : [-1, 1]) { const p = flat(s, sg * (W + 1), y); post.push({ p: p.clone().setY(y + 3.6), s: [0.22, 8.4, 0.22], r }); head.push({ p: flat(s, sg * (W - 0.6), y + 7.8), s: [3.4, 0.22, 0.5], r }); }
  }
  inst(bx, concM, pier); inst(bx, new THREE.MeshLambertMaterial({ color: '#7787a0' }), post); inst(bx, new THREE.MeshBasicMaterial({ color: '#ffe3b0' }), head);
  const py = [], wires = [];
  for (const [s0, s1, x] of [[T.slope.s0 + 50, T.river.s0 + 560, -(W + 50)], [hl.s1 + 60, gap2.s0 - 20, W + 48]]) { let prev = null; for (let s = s0; s < s1; s += 105) { const p = flat(s, x, 0); if (at(D, p.x, p.z) < W + 20) { prev = null; continue; } p.y = gy(p.x, p.z) - 2; const r = yaw(s), e = [[-9, 31], [9, 31], [-7, 40], [7, 40]].map(([a, h]) => V(p.x + Math.cos(r) * a, p.y + h, p.z - Math.sin(r) * a)); py.push({ p, r }); if (prev) e.forEach((b, i) => { const a = prev[i]; for (let k = 0; k < 10; k++) for (const u of [k / 10, (k + 1) / 10]) wires.push(V(lerp(a.x, b.x, u), lerp(a.y, b.y, u) - 36 * u * (1 - u), lerp(a.z, b.z, u))); }); prev = e; } }
  inst(mergeBoxes([[3.6, 47, 3.6, 0, 23, 0, '#8d9bb0', 0.3], [20, 1, 1, 0, 32, 0, '#8d9bb0'], [16, 1, 1, 0, 41, 0, '#8d9bb0'], [1.2, 1.2, 1.2, 0, 47, 0, '#ff5a4a']]), steel, py);
  add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(wires), new THREE.LineBasicMaterial({ color: '#7f92ad' })));
  const t1 = [], t2 = [], rocks = [];
  for (let i = 0; i < 9000 && t1.length < 1500; i++) {
    const s = rand() * L, x = (rand() < 0.5 ? -1 : 1) * (W + 16 + rand() ** 1.6 * 260), p = flat(s, x, 0), d = at(D, p.x, p.z), y = gy(p.x, p.z), sl = Math.hypot(gy(p.x + 8, p.z) - y, gy(p.x, p.z + 8) - y) / 8;
    if (d < W + 13 || y < LAKE + 2 || y > 170) continue; if (inTag(s, 'crest', 60) && (x < 0 ? y < crestY - 5 : y < crestY - 95)) continue; if (inTag(s, 'river', 30) && y < riverY(s) + 2) continue; if (s > falls.s0 && s < sp.s0 + 20 && y < poolY + 2) continue; if (Math.hypot(p.x - cen.x, p.z - cen.z) < RT + 12) continue;
    if (sl > 0.95) { if (rocks.length < 420 && rand() < 0.3) rocks.push({ p: p.setY(y), s: [3 + rand() * 6, 3 + rand() * 7, 3 + rand() * 6], r: rand() * 6, c: C('#566680').multiplyScalar(0.6 + rand() * 0.6) }); continue; }
    const k = 0.7 + rand() * 0.9, top = track.height(s); if (d < 75 && y + 19 * k > top + Math.max(5, (d - W) * 0.7)) continue; const c = C('#2f6560').lerp(C('#b9d3e0'), clamp((y - 90) / 120, 0, 0.6)).multiplyScalar(0.65 + rand() * 0.6);
    t1.push({ p: V(p.x, y + 6 * k, p.z), s: [4.6 * k, 12 * k, 4.6 * k], r: rand() * 6, c }); t2.push({ p: V(p.x, y + 13 * k, p.z), s: [3.2 * k, 11 * k, 3.2 * k], r: rand() * 6, c: c.clone().multiplyScalar(1.15) });
  }
  const cone = new THREE.ConeGeometry(1, 1, 7), leaf = new THREE.MeshLambertMaterial({ color: '#fff', flatShading: true }); inst(cone, leaf, t1); inst(cone, leaf, t2); inst(new THREE.DodecahedronGeometry(1, 0), leaf, rocks);
  // 물가 불빛 집
  { const A = [], B = []; for (let i = 0; i < 2600 && A.length < 46; i++) { const s = lerp(T.hall.s1, L, rand()), x = (rand() < 0.5 ? -1 : 1) * (60 + rand() * 260), p = flat(s, x, 0), y = gy(p.x, p.z), sl = Math.abs(gy(p.x + 10, p.z) - y) / 10; if (y < LAKE + 2 || sl > 0.45 || at(D, p.x, p.z) < 55) continue; const r = rand() * 3, h = 5 + rand() * 5; A.push({ p: V(p.x, y + h / 2 - 1, p.z), s: [9, h, 8], r }); B.push({ p: V(p.x, y + h + 1, p.z), s: [8, 4.5, 8], r: r + 0.785 }); } inst(bx, winM, A); inst(new THREE.ConeGeometry(1, 1, 4), new THREE.MeshLambertMaterial({ color: '#8f4f4a' }), B); }

  let pow = 0;
  return { root, sky, lamp, th, groundY: LAKE, gy, update(G, dt) { pow = lerp(pow, G.burn ? 0.4 + 0.6 * G.burn.e : 0, 1 - Math.exp(-(G.burn ? 9 : 2.2) * dt)); U.uT.value = (U.uT.value + dt) % 1000; U.uS.value = G.st.s; U.uPow.value = pow; U.uE.value = G.e; } };
}
