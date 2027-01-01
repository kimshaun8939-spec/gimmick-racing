// 이펙트 공통 도구: 차체에 빛 입히기(patch), 차 겉면 재기(skin), 겉면에서 나오는 띠(ribbons), 자국(Trails), 알갱이(Motes)
import * as THREE from 'three';

export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const ease = (r, dt) => 1 - Math.exp(-r * dt);
export const uniforms = () => ({ uPx: { value: 500 }, uLen: { value: 1 }, uRun: { value: 0 }, uFire: { value: 9 }, uLv: { value: 0 }, uE: { value: 0 }, uBurn: { value: 0 }, uLeft: { value: 1 }, uFull: { value: 0 }, uHold: { value: 0 }, uFlash: { value: 0 }, uT: { value: 0 }, uFlow: { value: 0 }, uHit: { value: Array.from({ length: 6 }, () => new THREE.Vector4()) }, uPath: { value: new THREE.Vector2() }, uCarInv: { value: new THREE.Matrix4() } });
export const NOISE = `
uniform float uLv,uE,uBurn,uLeft,uFull,uHold,uFlash,uT,uFlow,uRun,uFire;
float eh(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float en(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(eh(i),eh(i+vec3(1,0,0)),f.x),mix(eh(i+vec3(0,1,0)),eh(i+vec3(1,1,0)),f.x),f.y),mix(mix(eh(i+vec3(0,0,1)),eh(i+vec3(1,0,1)),f.x),mix(eh(i+vec3(0,1,1)),eh(i+vec3(1,1,1)),f.x),f.y),f.z);}
`;
/** 더하기 빛 + 뒤를 조금 가림 → 밝은 노을 앞에서도 색이 남음 (색은 미리 곱해서, a = 가리는 정도) */
export const BLEND = { transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };

/** 그리기 직전에 '거리 1에서 1 m가 몇 점인지'를 넣음 → 가는 띠가 화면에서 한 점보다 얇아져 점선처럼 끊기지 않게 */
export const sizer = (m, U) => { m.onBeforeRender = (r, sc, cam) => { U.uPx.value = (r.getRenderTarget()?.height || r.domElement.height) * cam.projectionMatrix.elements[5] / 2; }; return m; };

/** 차 재질에 에너지 빛을 끼움. st: {id, ecol(GLSL), body(GLSL: e 에 더함)} */
export function patch(m, U, st) {
  if (m.userData.energy || !m.isMeshStandardMaterial) return; m.userData.energy = true;
  const prev = m.onBeforeCompile, key = m.customProgramCacheKey.bind(m);
  m.onBeforeCompile = function (sh, r) {
    prev.call(this, sh, r); Object.assign(sh.uniforms, U);
    sh.vertexShader = 'varying vec3 vEn;uniform mat4 uCarInv;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n vEn=(uCarInv*modelMatrix*vec4(transformed,1.)).xyz;');
    sh.fragmentShader = 'varying vec3 vEn;uniform vec4 uHit[6];\n' + NOISE + st.ecol + (st.fns || '') + '\n' + sh.fragmentShader.replace('#include <opaque_fragment>', `
      { float mx=max(outgoingLight.r,max(outgoingLight.g,outgoingLight.b)),dm=max(diffuseColor.r,max(diffuseColor.g,diffuseColor.b)),pn=smoothstep(.04,.2,dm),hi=smoothstep(.15,.5,mx)*pn; /* 도장: 하늘·해가 비쳐도 제 색으로 밝아지고, 아주 센 반짝임만 조금 하얗게 */
        float mz=mx<.22?mx:.22+.3*(1.-exp(-(mx-.22)*1.3));outgoingLight=mix(min(outgoingLight,vec3(1.2)),diffuseColor.rgb/max(dm,.01)*mz+vec3(.03)*smoothstep(1.6,5.,mx),hi*.96);
        float dk=(1.-pn)*(1.-smoothstep(.15,.5,dot(totalEmissiveRadiance,vec3(1.))));outgoingLight*=mix(1.,(.1+.1*(1.-exp(-max(mx-.1,0.)*2.)))/max(mx,.1),dk); /* 검은 부품·창은 반사가 세도 어둡게 */ }
      if(uE+uBurn+uFlash>.005){ float front=mix(-3.1,3.3,uE),fill=smoothstep(front+.4,front-.4,vEn.z)*smoothstep(0.,.06,uE)*(1.-smoothstep(0.,.25,uBurn)),rim=pow(1.-clamp(abs(dot(normalize(normal),normalize(vViewPosition))),0.,1.),2.4); vec3 e=vec3(0.);
        ${st.body} float ht=0.,wb=(en(vEn*5.+uT)-.5)*.2;for(int i=0;i<6;i++){float w=uHit[i].w;if(w<.02)continue;float d=length(vEn-uHit[i].xyz)+wb,g=-log(w)*.2;ht+=w*exp(-d*d*12.)+sqrt(w)*.75*exp(-pow((d-g*2.1)/.085,2.));} e+=ecol(uLv,vEn)*min(ht,1.5)*.9*(1.-uBurn); outgoingLight+=e; }
      #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => key() + '|energy-' + st.id; m.needsUpdate = true;
}

/** 차 겉면을 따라가는 얇은 껍질 (그리지 않고 자리 재는 데만 씀): 앞뒤 칸 × 둘레 각도마다 가장 바깥 점 */
export function skin(root, gap) {
  const NZ = 84, NA = 72, CY = 0.5; root.updateMatrixWorld(true); const inv = root.matrixWorld.clone().invert(), M = new THREE.Matrix4(), R0 = new Float32Array(NZ * NA), a = V(), b = V(), c = V(), P = [];
  const visit = (o) => {
    if (!o.visible) return; const mat = [].concat(o.material || [])[0];
    if (o.isMesh && mat?.isMeshStandardMaterial) {
      const p = o.geometry.attributes.position, I = o.geometry.index, n = I ? I.count : p.count; M.multiplyMatrices(inv, o.matrixWorld);
      for (let t = 0; t + 2 < n; t += 3) {
        [a, b, c].forEach((v, k) => v.fromBufferAttribute(p, I ? I.getX(t + k) : t + k).applyMatrix4(M)); const m = Math.min(24, Math.ceil(0.001 + Math.max(a.distanceTo(b), b.distanceTo(c), c.distanceTo(a)) / 0.07));
        for (let u = 0; u <= m; u++) for (let w = 0; w <= m - u; w++) { const x = u / m, y = w / m, z = 1 - x - y; P.push(a.x * x + b.x * y + c.x * z, a.y * x + b.y * y + c.y * z, a.z * x + b.z * y + c.z * z); }
      }
    }
    o.children.forEach(visit);
  };
  visit(root); let z0 = 9, z1 = -9; for (let i = 2; i < P.length; i += 3) { z0 = Math.min(z0, P[i]); z1 = Math.max(z1, P[i]); }
  let R = R0; const at = (q, i, j) => i < 0 || i >= NZ ? 0 : q[i * NA + (j + NA) % NA];
  for (let i = 0; i < P.length; i += 3) { const k = Math.min(NZ - 1, Math.floor((P[i + 2] - z0) / (z1 - z0) * NZ)), dy = P[i + 1] - CY, l = (Math.round(Math.atan2(dy, P[i]) / (2 * Math.PI) * NA) + NA) % NA, r = Math.hypot(P[i], dy); if (r > R[k * NA + l]) R[k * NA + l] = r; }
  const pass = (fn) => { const q = new Float32Array(R.length); for (let i = 0; i < NZ; i++) for (let j = 0; j < NA; j++) q[i * NA + j] = fn(i, j); R = q; };
  pass((i, j) => { let m = 0; for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) m = Math.max(m, at(R, i + x, j + y)); return m; });
  for (let n = 0; n < 2; n++) pass((i, j) => { let t = 0, w = 0; for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) { const k = i + x; if (k < 0 || k >= NZ) continue; const q = (x ? 1 : 2) * (y ? 1 : 2); t += q * at(R, k, j + y); w += q; } return t / w; });
  const pos = [], idx = [];
  for (let i = 0; i < NZ; i++) for (let j = 0; j < NA; j++) { const r = R[i * NA + j] + gap, q = j / NA * 2 * Math.PI; pos.push(Math.cos(q) * r, Math.max(0.03, CY + Math.sin(q) * r), z0 + (i + 0.5) / NZ * (z1 - z0)); }
  for (let i = 0; i < NZ - 1; i++) for (let j = 0; j < NA; j++) { const p = i * NA + j, q = i * NA + (j + 1) % NA; idx.push(p, q, p + NA, q, q + NA, p + NA); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); g.NA = NA; g.NZ = NZ; return g;
}

/** 겉면 여기저기에서 나오는 띠 n개. pick(x,y,z,nx,ny,nz,rnd) → 쓸지. 속성: position 뿌리, aN 바깥 방향, aS 난수 셋, aU (길이 0~1, 좌우 ±1) */
export function ribbons(g, n, SEG, seed, pick, U, vertexShader, fragmentShader) {
  const P = g.attributes.position, N = g.attributes.normal, B = [], M = [], S = [], W = [], I = [], rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let k = 0, guard = 0; k < n && guard++ < 60000;) {
    const i = Math.floor(rnd() * P.count), x = P.getX(i), y = P.getY(i), z = P.getZ(i), nx = N.getX(i), ny = N.getY(i), nz = N.getZ(i); if (!pick(x, y, z, nx, ny, nz, rnd)) continue;
    const o = B.length / 3, r = [rnd(), rnd(), rnd()]; for (let j = 0; j <= SEG; j++) for (const sd of [-1, 1]) { B.push(x, y, z); M.push(nx, ny, nz); S.push(...r); W.push(j / SEG, sd); }
    for (let j = 0; j < SEG; j++) { const q = o + j * 2; I.push(q, q + 1, q + 2, q + 2, q + 1, q + 3); } k++;
  }
  const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(B, 3)); q.setAttribute('aN', new THREE.Float32BufferAttribute(M, 3)); q.setAttribute('aS', new THREE.Float32BufferAttribute(S, 3)); q.setAttribute('aU', new THREE.Float32BufferAttribute(W, 2)); q.setIndex(I);
  const m = new THREE.Mesh(q, new THREE.ShaderMaterial({ ...BLEND, uniforms: U, vertexShader, fragmentShader })); m.frustumCulled = false; m.renderOrder = 6; return m;
}

/** 길에 남는 띠 여러 줄을 한 번에 그림. frag: vQ(좌우 -1~1, 남은 시간 1→0), vC 색, vS 번호 */
export class Trails {
  constructor(scene, lanes, n, life, U, frag) {
    this.n = n; this.life = life; this.L = Array.from({ length: lanes }, () => ({ q: Array.from({ length: n }, () => ({ a: V(), b: V(), t: 0, k: 0, s: 0, c: new THREE.Color() })), last: V(1e9), d: 0 }));
    const g = this.g = new THREE.BufferGeometry(), N = lanes * n * 2, I = []; this.pos = new Float32Array(N * 3); this.col = new Float32Array(N * 3); this.aq = new Float32Array(N * 3);
    for (let l = 0; l < lanes; l++) for (let i = 0; i < n - 1; i++) { const a = (l * n + i) * 2; I.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); }
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(this.col, 3)); g.setAttribute('aQ', new THREE.BufferAttribute(this.aq, 3)); g.setIndex(I);
    this.m = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...BLEND, vertexColors: true, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, uniforms: U, vertexShader: 'attribute vec3 aQ;varying vec3 vC,vQ;void main(){vC=color;vQ=aQ;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec3 vC,vQ;' + NOISE + frag })); this.m.frustumCulled = false; this.m.renderOrder = 3; scene.add(this.m);
  }
  push(l, c, side, w, k, color, gap = 0.5) { const L = this.L[l], d = c.distanceTo(L.last), fresh = d > gap; if (fresh) { if (d > 8 || L.cut) for (const p of [L.last, c]) { L.q.unshift(L.q.pop()); const z = L.q[0]; z.a.copy(p.x > 1e8 ? c : p); z.b.copy(z.a); z.t = z.k = 0; } // 끊긴 자리는 폭 0인 점 둘로 막음
    L.cut = false; L.d += Math.min(d, 8); L.last.copy(c); L.q.unshift(L.q.pop()); } const q = L.q[0]; q.a.copy(c).addScaledVector(side, -w); q.b.copy(c).addScaledVector(side, w); q.t = this.life; q.k = k; q.s = L.d; if (fresh) q.c.copy(color); }
  cut() { for (const L of this.L) L.cut = true; }
  update(dt) {
    let any = false; this.L.forEach((L, l) => L.q.forEach((q, i) => { q.t -= dt; const o = (l * this.n + i) * 2, u = q.t > 0 ? q.t / this.life : 0; if (u > 0) any = true; for (let j = 0; j < 2; j++) { const e = o + j, p = j ? q.b : q.a; this.pos[e * 3] = p.x; this.pos[e * 3 + 1] = p.y; this.pos[e * 3 + 2] = p.z; this.col[e * 3] = q.c.r * q.k; this.col[e * 3 + 1] = q.c.g * q.k; this.col[e * 3 + 2] = q.c.b * q.k; this.aq[e * 3] = j * 2 - 1; this.aq[e * 3 + 1] = u + (L.wide ? 2 : 0); this.aq[e * 3 + 2] = (q.s + l * 37) % 1000; } }));
    this.m.visible = any; if (any) for (const k of ['position', 'color', 'aQ']) this.g.attributes[k].needsUpdate = true;
  }
}

/** 알갱이 (점 하나하나가 번개 조각이나 불씨). 움직임은 부르는 쪽에서 each로 */
export class Motes {
  constructor(scene, n, frag) {
    this.n = n; this.acc = 0; this.q = Array.from({ length: n }, () => ({ t: 9, d: 1, p: V(), v: V(), c: new THREE.Color(), r: 0, z: 0 })); const g = this.g = new THREE.BufferGeometry(); this.pos = new Float32Array(n * 3); this.col = new Float32Array(n * 3); this.a = new Float32Array(n * 3);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(this.col, 3)); g.setAttribute('aA', new THREE.BufferAttribute(this.a, 3));
    this.m = new THREE.Points(g, new THREE.ShaderMaterial({ ...BLEND, vertexColors: true, uniforms: { uPx: { value: 500 } }, vertexShader: 'attribute vec3 aA;varying vec3 vC,vA;uniform float uPx;void main(){vC=color;vA=aA;vec4 p=modelViewMatrix*vec4(position,1.);gl_PointSize=clamp(aA.x*uPx/max(.5,-p.z),1.,42.)*step(.001,aA.y);gl_Position=projectionMatrix*p;}', fragmentShader: 'varying vec3 vC,vA;void main(){vec2 q=gl_PointCoord*2.-1.;float s=sin(vA.z),c=cos(vA.z);q=mat2(c,-s,s,c)*q;' + frag + '}' }));
    this.m.onBeforeRender = (r, sc, cam) => { this.m.material.uniforms.uPx.value = r.getRenderTarget()?.height * cam.projectionMatrix.elements[5] / 2 || r.domElement.height * cam.projectionMatrix.elements[5] / 2; }; this.m.frustumCulled = false; this.m.renderOrder = 8; scene.add(this.m);
  }
  /** rate 1초에 몇 개, born(q) 처음 상태, move(q, dt) */
  update(rate, dt, born, move) {
    this.acc = Math.min(60, this.acc + rate * dt); let any = false;
    this.q.forEach((q, i) => { q.t += dt; if (q.t >= q.d) { if (this.acc < 1) { this.a[i * 3 + 1] = 0; return; } this.acc--; q.t = 0; born(q); } any = true; move(q, dt); const k = q.t / q.d, f = Math.sin(Math.min(1, k * 1.15 + 0.12) * Math.PI); this.pos[i * 3] = q.p.x; this.pos[i * 3 + 1] = q.p.y; this.pos[i * 3 + 2] = q.p.z; this.col[i * 3] = q.c.r; this.col[i * 3 + 1] = q.c.g; this.col[i * 3 + 2] = q.c.b; this.a[i * 3] = q.z; this.a[i * 3 + 1] = Math.max(0, f); this.a[i * 3 + 2] = q.r; });
    this.m.visible = any; for (const k of ['position', 'color', 'aA']) this.g.attributes[k].needsUpdate = true;
  }
}
