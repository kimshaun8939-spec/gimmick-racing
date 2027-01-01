// 차에 에너지가 차오르는 모습. 게이지 없이 차만 보고 얼마나 찼는지 알 수 있게:
//   차체: 빛 혈관이 뒷바퀴 쪽에서 앞코까지 차오름 / 번개: 차 겉면을 타고 튐 / 불꽃 줄기: 겉면에서 일어나 뒤로 휘날림 / 바닥: 바퀴 자국과 불빛
// 쓰는 모습은 반대: 번개와 불꽃이 꺼지고, 에너지가 앞코부터 뜯겨 나가 뒤로 길게 날아감 (차는 heroCar.js에서 어두워지고 추진구가 열림)
import * as THREE from 'three';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** 에너지 단계: 0 아직 못 씀, 1 파랑, 2 보라, 3 금빛 */
export const stage = (e) => e >= 0.8 ? 3 : e >= 0.5 ? 2 : e >= 0.2 ? 1 : 0;
const U = { uLeft: { value: 1 }, uPath: { value: new THREE.Vector2() }, uLv: { value: 0 }, uE: { value: 0 }, uBurn: { value: 0 }, uFlash: { value: 0 }, uT: { value: 0 }, uFlow: { value: 0 }, uCarInv: { value: new THREE.Matrix4() } };
const PAL = [['#1560ff', '#12e4ff'], ['#1560ff', '#12e4ff'], ['#8a2cff', '#ff2c95', '#b04bff'], ['#ffb21f', '#ff6a1a', '#ffd45a']].map((l) => l.map((c) => new THREE.Color(c)));
const NOISE = `
uniform float uLv,uE,uBurn,uLeft,uFlash,uT,uFlow;
float eh(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float en(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(eh(i),eh(i+vec3(1,0,0)),f.x),mix(eh(i+vec3(0,1,0)),eh(i+vec3(1,1,0)),f.x),f.y),mix(mix(eh(i+vec3(0,0,1)),eh(i+vec3(1,0,1)),f.x),mix(eh(i+vec3(0,1,1)),eh(i+vec3(1,1,1)),f.x),f.y),f.z);}
float vein(vec3 p){float a=en(p+vec3(0.,0.,-uFlow*2.2));float b=en(p*2.1+vec3(4.,uT*.9,-uFlow*3.));return pow(1.-abs(a*1.3+b*.7-1.),11.);}
// 단계마다 색이 확 바뀜: 1 파랑·하늘 → 2 보라·분홍 → 3 금빛·주황 (uLv 0~3, 사이는 아주 짧게만 섞임)
vec3 ecol(float k,vec3 p){
  float a=smoothstep(.34,.64,en(p*1.25+vec3(uT*.35,0.,-uFlow*.9))),b=smoothstep(.55,.7,en(p*1.6+vec3(7.,uT*.5,-uFlow*1.3)));
  vec3 c1=mix(vec3(.02,.24,1.),vec3(.03,.9,1.),a),c2=mix(mix(vec3(.46,.06,1.),vec3(1.,.08,.62),a),vec3(.15,.45,1.),b*.7),c3=mix(mix(vec3(1.,.28,.03),vec3(1.,.72,.1),a),vec3(1.,.12,.4),b*.6);
  vec3 c=mix(mix(c1,c2,smoothstep(1.,2.,uLv)),c3,smoothstep(2.,3.,uLv));
  return c;}
`;
function patch(m) {
  if (m.userData.energy || !(m.isMeshStandardMaterial)) return;
  m.userData.energy = true;
  const prev = m.onBeforeCompile, key = m.customProgramCacheKey.bind(m);
  m.onBeforeCompile = function (sh, r) {
    prev.call(this, sh, r); Object.assign(sh.uniforms, U);
    sh.vertexShader = 'varying vec3 vEn;uniform mat4 uCarInv;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n vEn=(uCarInv*modelMatrix*vec4(transformed,1.)).xyz;');
    sh.fragmentShader = 'varying vec3 vEn;\n' + NOISE + sh.fragmentShader.replace('#include <opaque_fragment>', `
      if(uE+uBurn+uFlash>.005){
        float front=mix(-3.1,3.3,uE), fill=smoothstep(front+.35,front-.35,vEn.z)*smoothstep(0.,.06,uE)*(1.-smoothstep(0.,.25,uBurn));
        float rim=pow(1.-clamp(abs(dot(normalize(normal),normalize(vViewPosition))),0.,1.),2.2);
        float line=exp(-pow((vEn.z-front)*5.,2.))*.6*smoothstep(0.,.05,uE)*(1.-smoothstep(.97,1.,uE));
        outgoingLight+=ecol(max(uE,uBurn),vEn)*(1.-.55*smoothstep(.55,1.,uE))*(fill*(rim*.1*uE+vein(vEn*1.5)*(.75+.5*uE)+.01)+line*.9*(1.-smoothstep(0.,.25,uBurn)));
        float core=pow(vein(vEn*1.5),3.)*fill*(.25+.75*uE); outgoingLight+=vec3(.75,.95,1.)*core*.9;
        outgoingLight+=ecol(1.,vEn)*uFlash*.9;
        // 쓰는 중: 앞뒤로 길게 늘어난 빛줄기가 뒤로 흐르고, 에너지가 뜯겨 나가는 밝은 띠가 앞코에서 뒤로 지나감
        float cut=mix(-2.9,2.9,uLeft), rest=smoothstep(cut+.25,cut-.25,vEn.z), run=pow(en(vec3(vEn.xy*7.,vEn.z*.8+uT*13.)),5.)*2.6, edge=exp(-pow((vEn.z-cut)*3.2,2.));
        outgoingLight+=(ecol(1.,vEn)*(run*.75*rest+edge*.55+rim*.12)+vec3(1.,.97,.9)*edge*edge*.25)*uBurn;
      }
      #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => key() + '|energy'; m.needsUpdate = true;
}

/** 차 겉면을 따라가는 얇은 껍질: 앞뒤 칸 × 둘레 각도마다 가장 바깥 점을 찾아 잇고 살짝 매끈하게 */
function skin(root, gap) {
  const NZ = 84, NA = 72, CY = 0.55; root.updateMatrixWorld(true); const inv = root.matrixWorld.clone().invert(), M = new THREE.Matrix4(), P = [];
  const a = V(), b = V(), c = V();
  const visit = (o) => {
    if (!o.visible) return;
    const mats = [].concat(o.material || []);
    if (o.isMesh && !o.isInstancedMesh && mats[0]?.isMeshStandardMaterial && !(mats[0].transparent && mats[0].opacity < 0.2)) {
      const g = o.geometry, p = g.attributes.position, I = g.index, n = I ? I.count : p.count; M.multiplyMatrices(inv, o.matrixWorld);
      for (let t = 0; t + 2 < n; t += 3) {
        [a, b, c].forEach((v, k) => v.fromBufferAttribute(p, I ? I.getX(t + k) : t + k).applyMatrix4(M));
        const m = Math.min(24, Math.ceil(Math.max(a.distanceTo(b), b.distanceTo(c), c.distanceTo(a)) / 0.07));
        for (let u = 0; u <= m; u++) for (let w = 0; w <= m - u; w++) { const x = u / m, y = w / m, z = 1 - x - y; P.push(a.x * x + b.x * y + c.x * z, a.y * x + b.y * y + c.y * z, a.z * x + b.z * y + c.z * z); }
      }
    }
    o.children.forEach(visit);
  };
  visit(root);
  let z0 = 9, z1 = -9; for (let i = 2; i < P.length; i += 3) { z0 = Math.min(z0, P[i]); z1 = Math.max(z1, P[i]); }
  let R = new Float32Array(NZ * NA); const at = (q, i, j) => i < 0 || i >= NZ ? 0 : q[i * NA + (j + NA) % NA];
  for (let i = 0; i < P.length; i += 3) { const k = Math.min(NZ - 1, Math.floor((P[i + 2] - z0) / (z1 - z0) * NZ)), dy = P[i + 1] - CY, l = (Math.round(Math.atan2(dy, P[i]) / (2 * Math.PI) * NA) + NA) % NA, r = Math.hypot(P[i], dy); if (r > R[k * NA + l]) R[k * NA + l] = r; }
  const pass = (fn) => { const q = new Float32Array(R.length); for (let i = 0; i < NZ; i++) for (let j = 0; j < NA; j++) q[i * NA + j] = fn(i, j); R = q; };
  pass((i, j) => { let m = 0; for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) m = Math.max(m, at(R, i + x, j + y)); return m; }); // 빈칸 메우기
  for (let n = 0; n < 2; n++) pass((i, j) => { let t = 0, w = 0; for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) { const k = i + x; if (k < 0 || k >= NZ) continue; const q = (x ? 1 : 2) * (y ? 1 : 2); t += q * at(R, k, j + y); w += q; } return t / w; });
  const pos = [], idx = [];
  for (let i = -3; i < NZ + 3; i++) { // 양 끝은 둥글게 오므림
    const e = i < 0 ? -i : i >= NZ ? i - NZ + 1 : 0, k = Math.min(NZ - 1, Math.max(0, i)), f = e ? [0, 0.82, 0.5, 0][e] : 1, z = z0 + (k + 0.5) / NZ * (z1 - z0) + (i < 0 ? -1 : 1) * (e ? gap * [0, 0.55, 0.9, 1][e] : 0);
    for (let j = 0; j < NA; j++) { const r = (R[k * NA + j] + gap) * f, q = j / NA * 2 * Math.PI; pos.push(Math.cos(q) * r, Math.max(0.03, CY + Math.sin(q) * r), z); }
  }
  for (let i = 0; i < NZ + 5; i++) for (let j = 0; j < NA; j++) { const p = i * NA + j, q = i * NA + (j + 1) % NA; idx.push(p, q, p + NA, q, q + NA, p + NA); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}

/** 뒤로 남는 빛 띠 */
export class Trail {
  constructor(scene, n, life) {
    this.n = n; this.life = life; this.q = Array.from({ length: n }, () => ({ a: V(), b: V(), t: 0, k: 0, c: new THREE.Color() })); this.head = 0; this.last = V(1e9);
    const g = this.g = new THREE.BufferGeometry(); this.pos = new Float32Array(n * 9); this.col = new Float32Array(n * 9); const I = [];
    for (let i = 0; i < n - 1; i++) { for (const a of [i * 3, i * 3 + 1]) I.push(a, a + 1, a + 3, a + 3, a + 1, a + 4); }
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(this.col, 3)); g.setIndex(I);
    this.m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false, toneMapped: false })); this.m.frustumCulled = false; this.m.renderOrder = 3; scene.add(this.m);
  }
  push(c, side, w, k, color) { const fresh = c.distanceToSquared(this.last) > 0.6; if (fresh) { this.last.copy(c); this.q.unshift(this.q.pop()); } const q = this.q[0]; q.a.copy(c).addScaledVector(side, -w); q.b.copy(c).addScaledVector(side, w); q.t = this.life; q.k = k; if (fresh) q.c.copy(color); }
  update(dt) {
    this.q.forEach((q, i) => { const color = q.c; q.t -= dt; const o = i * 9, u = q.t > 0 ? q.t / this.life : 0, f = q.k * u ** 1.5, w = 0.3 + 0.7 * u; for (let j = 0; j < 3; j++) { const c = this.col, p = this.pos; p[o + j] = (q.a.getComponent(j) + q.b.getComponent(j)) / 2; p[o + 3 + j] = p[o + j]; const d = (q.b.getComponent(j) - q.a.getComponent(j)) / 2 * w; p[o + j] -= d; p[o + 6 + j] = p[o + 3 + j] + d; c[o + j] = c[o + 6 + j] = 0; } this.col[o + 3] = color.r * f * 1.7; this.col[o + 4] = color.g * f * 1.7; this.col[o + 5] = color.b * f * 1.7; });
    this.g.attributes.position.needsUpdate = this.g.attributes.color.needsUpdate = true;
  }
}

/** 겉면에서 일어나 뒤로 휘날리는 불꽃 줄기. 모양은 모두 셰이더에서: aB 뿌리, aN 바깥 방향, aS 난수, aU (길이 방향 0~1, 좌우 ±1) */
function flames(g, n) {
  const P = g.attributes.position, N = g.attributes.normal, SEG = 12, B = [], M = [], S = [], W = [], I = []; let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let k = 0; k < n;) {
    const i = Math.floor(rnd() * P.count), x = P.getX(i), y = P.getY(i), z = P.getZ(i), nz = N.getZ(i); if (y < 0.22 || nz > 0.45 || rnd() > 0.3 + 0.7 * (2.4 - z) / 4.6) continue; // 아래와 앞코는 비우고 뒤로 갈수록 많이
    const o = B.length / 3, a = rnd(), b = rnd(), c = rnd(); for (let j = 0; j <= SEG; j++) for (const sd of [-1, 1]) { B.push(x, y, z); M.push(N.getX(i), N.getY(i), nz); S.push(a, b, c); W.push(j / SEG, sd); }
    for (let j = 0; j < SEG; j++) { const q = o + j * 2; I.push(q, q + 1, q + 2, q + 2, q + 1, q + 3); } k++;
  }
  const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(B, 3)); q.setAttribute('aN', new THREE.Float32BufferAttribute(M, 3)); q.setAttribute('aS', new THREE.Float32BufferAttribute(S, 3)); q.setAttribute('aU', new THREE.Float32BufferAttribute(W, 2)); q.setIndex(I);
  const m = new THREE.Mesh(q, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: U,
    vertexShader: `attribute vec3 aN,aS;attribute vec2 aU;varying vec2 vU;varying float vK,vL;varying vec3 vP;uniform float uT,uBurn,uLv,uFlash;
      vec3 path(float u,float len){vec3 p=position+aN*(.03+(.15+.25*max(0.,uLv-1.)*.5+(.3+.55*max(0.,uLv-1.)*.5)*aS.y)*u*(1.3-.55*u));p.z-=len*u;p.y+=.42*u*u*(.4+.6*aS.x);p.x+=sin(u*6.+aS.x*40.-uT*(9.+6.*aS.z))*.1*u;p.y+=sin(u*5.+aS.z*40.-uT*(8.+7.*aS.x))*.09*u;return p;}
      void main(){float life=fract(uT*(1.1+1.3*aS.x)+aS.y*7.);float big=max(0.,uLv-1.)*.5,on=step(aS.z,big*.85*(1.-smoothstep(0.,.2,uBurn))-.001);vL=sin(life*3.14159)*on;
        float len=(.45+1.05*aS.x)*(.25+1.35*big)*(.5+.7*life);
        vec4 a=modelViewMatrix*vec4(path(aU.x,len),1.),b=modelViewMatrix*vec4(path(aU.x+.04,len),1.);vec3 d=normalize(b.xyz-a.xyz),s=normalize(cross(d,a.xyz));
        float w=(.05+.075*aS.y)*(.7+.6*big)*pow(1.-aU.x,.7)*smoothstep(-.05,.18,aU.x);a.xyz+=s*w*aU.y;vU=aU;vK=aS.x;vP=position;gl_Position=projectionMatrix*a;}`,
    fragmentShader: `varying vec2 vU;varying float vK,vL;varying vec3 vP;${NOISE}
      void main(){float n=en(vec3(vU.y*1.6+vK*30.,vU.x*4.5-uT*8.,vK*9.));float r=abs(vU.y)+ (n-.5)*.9*vU.x;float b=smoothstep(1.,.1,r)*smoothstep(1.,.35,vU.x+n*.35);
      float c=smoothstep(.42,0.,r)*smoothstep(.75,0.,vU.x);vec3 col=ecol(max(uE,uBurn),vP+vec3(0.,vK*3.,-vU.x*1.2));gl_FragColor=vec4((col*b*.8+vec3(1.,.96,.9)*c*.3)*vL*(.75+uFlash*.6),1.);}`,
  })); m.frustumCulled = false; m.renderOrder = 6; return m;
}

/** 쓰는 동안 겉면에서 뜯겨 뒤로 날아가는 에너지 가닥. 아직 에너지가 남은 곳(uLeft)에서만 떨어져 나오고, 달려온 길(uPath)을 따라 휨 */
function shreds(g, n) {
  const P = g.attributes.position, N = g.attributes.normal, SEG = 14, B = [], M = [], S = [], W = [], I = []; let seed = 99; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let k = 0; k < n;) {
    const i = Math.floor(rnd() * P.count), y = P.getY(i); if (y < 0.25) continue; const o = B.length / 3, r = [rnd(), rnd(), rnd()];
    for (let j = 0; j <= SEG; j++) for (const sd of [-1, 1]) { B.push(P.getX(i), y, P.getZ(i)); M.push(N.getX(i), N.getY(i), N.getZ(i)); S.push(...r); W.push(j / SEG, sd); }
    for (let j = 0; j < SEG; j++) { const q = o + j * 2; I.push(q, q + 1, q + 2, q + 2, q + 1, q + 3); } k++;
  }
  const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(B, 3)); q.setAttribute('aN', new THREE.Float32BufferAttribute(M, 3)); q.setAttribute('aS', new THREE.Float32BufferAttribute(S, 3)); q.setAttribute('aU', new THREE.Float32BufferAttribute(W, 2)); q.setIndex(I);
  const m = new THREE.Mesh(q, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: U,
    vertexShader: `attribute vec3 aN,aS;attribute vec2 aU;varying vec2 vU;varying float vK,vL;varying vec3 vP;uniform float uT,uBurn,uLeft;uniform vec2 uPath;
      vec3 path(float s){float o=.05+.1*pow(s,.85)*(.4+aS.y);vec3 p=position+vec3(aN.xy*o*vec2(1.25,.8),-s);float w=min(1.,s*.25);p.x+=sin(s*(.7+aS.x)+aS.z*40.-uT*9.)*.2*w-uPath.x*s+uPath.y*s*s*.5;p.y+=sin(s*(.6+aS.z)+aS.x*40.-uT*8.)*.13*w;p.y=max(p.y,.1);return p;}
      void main(){float q=fract(uT*(1.5+.9*aS.x)+aS.z*9.);float X=17.*pow(q,1.5),L=1.2+4.2*aS.y*(.3+q);float s=max(0.,X-L*aU.x);
        vL=step(position.z,mix(-2.3,2.9,uLeft))*smoothstep(0.,.05,uBurn)*step(aS.x,.35+.75*uBurn)*pow(1.-q,.8)*smoothstep(0.,.06,q);
        vec4 a=modelViewMatrix*vec4(path(s),1.),b=modelViewMatrix*vec4(path(s+.15),1.);vec3 d=normalize(b.xyz-a.xyz),n=normalize(cross(d,a.xyz));
        a.xyz+=n*aU.y*(.045+.1*aS.y*aS.y)*(1.+.9*q)*pow(sin(3.14159*min(1.,aU.x*.93+.05)),.7);vU=aU;vK=aS.x;vP=position;vL*=smoothstep(1.2,3.5,-a.z);gl_Position=projectionMatrix*a;}`,
    fragmentShader: `varying vec2 vU;varying float vK,vL;varying vec3 vP;${NOISE}
      void main(){if(vL<.004)discard;float n=en(vec3(vU.y*1.4+vK*30.,vU.x*6.-uT*6.,vK*9.)),r=abs(vU.y)+(n-.5)*.7*vU.x,b=smoothstep(1.,.15,r),c=smoothstep(.4,0.,r)*(1.-vU.x);
      gl_FragColor=vec4((ecol(1.,vP+vec3(0.,vK*4.,-vU.x))*b*1.15+vec3(1.,.97,.9)*c*.55)*vL,1.);}`,
  })); m.frustumCulled = false; m.renderOrder = 6; m.visible = false; return m;
}

/** 차 겉면을 타고 튀는 번개: 가닥마다 겉면 칸을 더듬어 꺾인 길을 만들고 0.05초마다 다시 그림 */
class Arcs {
  constructor(g, n, len) {
    this.P = g.attributes.position; this.N = g.attributes.normal; this.n = n; this.len = len; this.a = Array.from({ length: n }, () => ({ t: 0, life: 0, k: 0 }));
    const c = n * len * 2, q = this.g = new THREE.BufferGeometry(), I = []; for (const [k, w] of [['position', 3], ['aT', 3], ['aQ', 3], ['color', 3]]) q.setAttribute(k, new THREE.BufferAttribute(new Float32Array(c * w), w));
    for (let i = 0; i < n; i++) for (let j = 0; j < len - 1; j++) { const o = (i * len + j) * 2; I.push(o, o + 1, o + 2, o + 2, o + 1, o + 3); } q.setIndex(I);
    this.m = new THREE.Mesh(q, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, vertexColors: true,
      vertexShader: 'attribute vec3 aT,aQ;varying vec3 vC;varying vec2 vQ;void main(){vC=color;vQ=aQ.xz;vec4 a=modelViewMatrix*vec4(position,1.);vec3 d=(modelViewMatrix*vec4(aT,0.)).xyz;a.xyz+=normalize(cross(d,a.xyz)+1e-5)*aQ.x*aQ.y;a.z+=.03;gl_Position=projectionMatrix*a;}',
      fragmentShader: 'varying vec3 vC;varying vec2 vQ;void main(){float r=abs(vQ.x);float core=smoothstep(.3,.12,r),halo=pow(1.-r,2.6);gl_FragColor=vec4((vC*halo*1.1+vec3(1.)*core*.95)*vQ.y,1.);}' }));
    this.m.frustumCulled = false; this.m.renderOrder = 7;
  }
  strike(i, tint, k, ground) {
    const A = this.a[i], NA = 72, NZ = this.P.count / NA, g = this.g.attributes, R = Math.random, p = [], up = ground ? 0 : 1;
    A.life = A.t = 0.05 + R() * 0.07; A.k = 0.55 + 0.45 * R();
    let u = ground ? NZ * (0.12 + 0.16 * R()) : NZ * (0.1 + 0.6 * R()), v = (ground ? (R() < 0.5 ? -4 : 40) : 2 + R() * 32), du = (R() < 0.5 ? -1 : 1) * (1.2 + 2 * R()), dv = (R() - 0.5) * 3.4;
    for (let j = 0; j < this.len; j++) { const o = Math.round(Math.min(NZ - 4, Math.max(3, u))) * NA + ((Math.round(v) % NA) + NA) % NA, h = 0.03 + 0.09 * R(); p.push([this.P.getX(o) + this.N.getX(o) * h, this.P.getY(o) + this.N.getY(o) * h, this.P.getZ(o) + this.N.getZ(o) * h]); u += du + (R() - 0.5) * 3.2; v += dv + (R() - 0.5) * 3.4; }
    p.forEach((q, j) => { const a = p[Math.max(0, j - 1)], b = p[Math.min(p.length - 1, j + 1)], w = (0.05 + 0.055 * k) * Math.sin(Math.PI * (j + 0.6) / (this.len + 0.2)) ** 0.5; for (let e = 0; e < 2; e++) { const o = (i * this.len + j) * 2 + e; g.position.setXYZ(o, ...q); g.aT.setXYZ(o, b[0] - a[0], b[1] - a[1], b[2] - a[2]); g.aQ.setXYZ(o, e ? 1 : -1, w, 1); g.color.setXYZ(o, tint.r, tint.g, tint.b); } });
  }
  /** k 세기 0~1 (가닥 수와 굵기), tint(i) 색 */
  update(k, drift, dt, tint) {
    const g = this.g.attributes; this.m.visible = k > 0.02;
    this.a.forEach((A, i) => { A.t -= dt; if (A.t <= 0 && Math.random() < dt * (2 + 26 * k)) this.strike(i, tint(i), k, i < 2 && drift > 0.1); const f = A.t > 0 && i < 1 + this.n * k ? A.k * (0.55 + 0.45 * Math.random()) : 0; for (let o = i * this.len * 2; o < (i + 1) * this.len * 2; o++) g.aQ.setZ(o, f); });
    for (const n of ['position', 'aT', 'aQ', 'color']) g[n].needsUpdate = true;
  }
}

export class Energy {
  constructor(scene, player) {
    this.p = player; this.root = player.model.root; this.flash = 0; this.burn = 0; this.e = 0; this.lv = 0; this.lvs = 0; this.up = null;
    this.root.traverse((o) => { for (const m of [].concat(o.material || [])) patch(m); });
    // 차 겉면을 재서 그 위에 불꽃 줄기와 번개를 붙임
    player.model.sync(player.view, 1, 0); const g = skin(this.root, 0.05);
    this.flame = flames(g, 150); this.root.add(this.flame); this.shred = shreds(g, 170); this.root.add(this.shred); this.fwd = V(0, 0, 1); this.arcs = new Arcs(g, 9, 13); this.root.add(this.arcs.m);
    // 터뜨리는 순간 퍼지는 고리
    const glowMat = (frag) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { ...U, k: { value: 0 } }, vertexShader: 'varying vec3 vP;varying vec2 vUv;void main(){vP=position;vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec3 vP;varying vec2 vUv;uniform float k;' + NOISE + 'void main(){' + frag + '}' });
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.72, 1, 64, 1), glowMat('float r=(length(vP.xy)-.72)/.28;float a=pow(r,2.)*(1.-smoothstep(.9,1.,r))*(.5+en(vec3(vP.xy*5.,uT*4.)));gl_FragColor=vec4(ecol(1.,vP*2.5)*a*k,1.);')); this.ring.visible = false; this.ring.frustumCulled = false; this.ring.t = 9; this.ring.v = V(); scene.add(this.ring);
    // 차 뒤로 뿜어 나가는 에너지
    const jg = new THREE.CylinderGeometry(0.95, 0.25, 1, 28, 12, true).rotateX(Math.PI / 2).translate(0, 0, -0.5);
    this.jet = new THREE.Mesh(jg, glowMat('float z=-vP.z;float n=en(vec3(normalize(vP.xy)*2.2,z*4.-uT*9.));float s=pow(en(vec3(normalize(vP.xy)*9.,z*.9-uT*12.)),2.);float a=s*.8*smoothstep(0.,.08,z)*pow(1.-z,1.4);gl_FragColor=vec4(ecol(1.,vec3(vP.xy*1.5,vP.z*4.))*a*k,1.);')); this.jet.position.set(0, 0.62, -2.05); this.jet.visible = false; this.jet.frustumCulled = false; this.jet.renderOrder = 4; this.root.add(this.jet);
    this.light = new THREE.PointLight('#5fe6ff', 0, 26, 1.6); this.light.position.set(0, 1.6, -0.4); this.root.add(this.light);
    // 바닥 불빛
    const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), r = x.createRadialGradient(64, 64, 4, 64, 64, 63); r.addColorStop(0, '#fff'); r.addColorStop(0.4, '#777'); r.addColorStop(1, '#000'); x.fillStyle = r; x.fillRect(0, 0, 128, 128);
    this.pool = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 9.5).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), color: '#000', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })); this.pool.position.y = 0.07; this.root.add(this.pool);
    // 바퀴에서 차로 빨려 드는 빛
    this.n = 130; this.bits = Array.from({ length: this.n }, () => ({ t: 9, d: 1 })); const bg = this.bg = new THREE.BufferGeometry(); this.bp = new Float32Array(this.n * 6); this.bc = new Float32Array(this.n * 6);
    bg.setAttribute('position', new THREE.BufferAttribute(this.bp, 3)); bg.setAttribute('color', new THREE.BufferAttribute(this.bc, 3));
    const bm = new THREE.LineSegments(bg, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })); bm.frustumCulled = false; this.root.add(bm); this.acc = 0;
    this.skid = [new Trail(scene, 70, 1.3), new Trail(scene, 70, 1.3)]; this.tail = [new Trail(scene, 46, 0.42), new Trail(scene, 46, 0.42)];
    this.col = new THREE.Color(); this.tc = new THREE.Color(); this.side = V(); this.tmp = V();
  }
  /** 지금 단계의 색 가운데 하나 */
  tint(k, x) { const P = PAL[this.lv], n = P.length, q = ((x % n) + n) % n, i = Math.floor(q); return this.tc.copy(P[i]).lerp(P[(i + 1) % n], q - i); }
  /** 터뜨리는 순간 */
  fire(e) { this.fired = stage(e); this.flash = 0.15 + 0.2 * e; this.wave(0.5 + 0.8 * e); }
  /** 둥글게 퍼지는 빛 */
  wave(k) { const v = this.p.view, R = this.ring; R.t = 0; R.k0 = k; R.position.copy(v.pos).addScaledVector(v.up, 0.7).addScaledVector(v.fwd, -1); R.quaternion.copy(this.root.quaternion); R.v.copy(v.vel).multiplyScalar(0.94); }
  /** e 모인 양 0~1, drift 모으는 세기 0~1, burn 쓰는 세기 0~1, left 쓰고 남은 비율 1→0 */
  update(e, drift, burn, dt, t, left = 1) {
    this.e += (e - this.e) * (1 - Math.exp(-(burn > 0 ? 12 : 9) * dt)); this.burn += (burn - this.burn) * (1 - Math.exp(-10 * dt)); this.flash = Math.max(0, this.flash - dt * 3.2);
    const E = this.e, lv = burn > 0 ? this.fired || 1 : stage(e); if (burn <= 0 && lv > this.lv && lv > 1 && !this.wasBurn) { this.flash = Math.max(this.flash, 0.4); this.lv = lv; this.wave(0.35 + 0.15 * lv); this.up?.(lv); } this.wasBurn = burn > 0; this.lv = lv; this.lvs += (lv - this.lvs) * (1 - Math.exp(-14 * dt)); U.uLv.value = this.lvs; const pw = [0.1, 0.3, 0.62, 1][lv], beat = E > 0.97 ? 0.85 + 0.15 * Math.sin(t * 13) : 1;
    U.uLeft.value = burn > 0 ? left : 0; const w = this.p.view; if (dt > 0) { this.side.crossVectors(w.up, w.fwd).normalize(); const k = this.tmp.subVectors(w.fwd, this.fwd).dot(this.side) / Math.max(0.2, w.vel.length() * dt), m = 1 - Math.exp(-6 * dt), p = U.uPath.value; this.fwd.copy(w.fwd); p.x += (Math.max(-0.7, Math.min(0.7, w.vel.dot(this.side) / Math.max(20, w.vel.dot(w.fwd)))) - p.x) * m; p.y += (Math.max(-0.02, Math.min(0.02, k)) - p.y) * m; } this.shred.visible = this.burn > 0.02;
    U.uE.value = E; U.uBurn.value = this.burn; U.uFlash.value = this.flash; this.flow = (this.flow || 0) + dt * (burn > 0 ? -3.2 : 1); U.uFlow.value = this.flow % 1000; U.uT.value = t % 1000; // 쓸 때는 빛이 앞에서 뒤로 빠져나감
    this.root.updateMatrixWorld(); U.uCarInv.value.copy(this.root.matrixWorld).invert();
    this.flame.visible = this.lvs > 1.02 && this.burn < 0.25; this.arcs.update(burn > 0 || E < 0.03 ? 0 : Math.min(1, pw + this.flash * 0.6), drift, dt, (i) => this.tint(Math.max(E, this.burn), i * 0.7 + t * 2));
    this.col.copy(this.tint(Math.max(E, this.burn), t * 0.6));
    this.light.color.copy(this.col); this.p.model.fire?.(this.tint(1, 0.3)); this.light.position.z = burn > 0 ? -3.4 : -0.4; this.light.intensity = ((E > 0.03 && burn <= 0 ? pw : 0) * 20 * beat + this.burn * 2.5 + this.flash * 80);
    this.pool.material.color.copy(this.col).multiplyScalar(((E > 0.03 && burn <= 0 ? pw * pw : 0) * 0.3 * beat + drift * 0.05 + this.burn * 0.08 + this.flash * 0.25));
    // 쓰는 동안: 분사 + 처음에 고리
    this.jet.visible = this.burn > 0.03; if (this.jet.visible) { this.jet.material.uniforms.k.value = this.burn * 0.8; this.jet.scale.set(1.15, 0.75, 2.6 + 3.4 * this.burn + 0.35 * Math.sin(t * 31)); }
    const R = this.ring; R.t += dt; R.visible = R.t < 0.45; if (R.visible) { const q = R.t / 0.45; R.position.addScaledVector(R.v, dt); R.scale.setScalar(1.2 + 6.5 * (1 - (1 - q) ** 2)); R.material.uniforms.k.value = R.k0 * (1 - q) ** 1.5; }
    // 빨려 드는 빛 / 빠져나가는 빛
    this.acc += dt * (burn > 0 ? 260 * burn : drift > 0.02 ? 50 + 110 * drift : 0);
    this.bits.forEach((b, i) => {
      b.t += dt; if (b.t >= b.d) { if (this.acc >= 1) { this.acc--; b.t = 0; b.d = 0.28 + Math.random() * 0.3; b.s = Math.random() < 0.5 ? -1 : 1; b.out = 0.8 + Math.random() * 1.5; b.z = -1.7 - Math.random() * 1.2; b.to = -1.4 + Math.random() * 3.4 * Math.max(0.25, E); b.h = 0.5 + Math.random() * 1.2; b.c = this.tint(Math.max(E, burn), Math.random() * 4).clone(); b.away = burn > 0; if (b.away) { b.d = 0.3 + Math.random() * 0.25; b.z = -1.5 + Math.random() * 3.6; b.y = 0.35 + Math.random() * 0.9; } } else { this.bc.fill(0, i * 6, i * 6 + 6); return; } }
      for (let j = 0; j < 2; j++) { const k = Math.max(0, b.t / b.d - j * 0.16), u = 1 - k, o = i * 6 + j * 3; if (b.away) { this.bp[o] = b.s * (0.95 + 0.35 * b.out * k); this.bp[o + 1] = b.y + 0.25 * k; this.bp[o + 2] = b.z - 13 * k * (0.3 + 0.7 * k); } else { this.bp[o] = b.s * (0.95 + b.out * Math.sin(k * Math.PI) * 0.9) * (1 - 0.55 * k * k); this.bp[o + 1] = 0.12 + b.h * Math.sin(k * Math.PI * 0.75); this.bp[o + 2] = b.z * u + b.to * k; } const f = Math.sin(Math.min(1, b.t / b.d) * Math.PI) * (j ? 0.1 : 1); this.bc[o] = b.c.r * f; this.bc[o + 1] = b.c.g * f; this.bc[o + 2] = b.c.b * f; }
    });
    this.bg.attributes.position.needsUpdate = this.bg.attributes.color.needsUpdate = true;
    // 바퀴 자국과 쓸 때 남는 꼬리
    const v = this.p.view; this.side.crossVectors(v.fwd, v.up).normalize();
    [-1, 1].forEach((s, i) => {
      if (drift > 0.02) this.skid[i].push(this.tmp.copy(v.pos).addScaledVector(v.up, 0.06).addScaledVector(v.fwd, -1.6).addScaledVector(this.side, s * 0.9), this.side, 0.07 + 0.05 * lv, 0.2 + 0.3 * pw, this.tint(E, i * 0.37 + t * 1.7));
      if (this.burn > 0.05) this.tail[i].push(this.tmp.copy(v.pos).addScaledVector(v.up, 0.55).addScaledVector(v.fwd, -2.3).addScaledVector(this.side, s * 0.75), s > 0 ? v.up : this.side, 0.2, this.burn * 0.42, this.tint(1, i * 0.5 + t * 2.3));
      this.skid[i].update(dt); this.tail[i].update(dt);
    });
  }
}
