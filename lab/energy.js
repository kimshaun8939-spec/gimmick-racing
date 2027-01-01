// 차에 에너지가 차오르는 모습. 게이지 없이 차만 보고 얼마나 찼는지 알 수 있게:
//   차체: 빛줄기가 뒷바퀴 쪽에서 앞코까지 차오름 / 막: 절반쯤부터 차를 뒤에서 앞으로 감쌈 / 바닥: 바퀴 자국과 불빛
import * as THREE from 'three';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const U = { uE: { value: 0 }, uBurn: { value: 0 }, uFlash: { value: 0 }, uT: { value: 0 }, uFlow: { value: 0 }, uCarInv: { value: new THREE.Matrix4() } };
const PAL = ['#1560ff', '#12e4ff', '#8a2cff', '#ff2c95', '#ffb21f'].map((c) => new THREE.Color(c));
const NOISE = `
uniform float uE,uBurn,uFlash,uT,uFlow;
float eh(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float en(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(eh(i),eh(i+vec3(1,0,0)),f.x),mix(eh(i+vec3(0,1,0)),eh(i+vec3(1,1,0)),f.x),f.y),mix(mix(eh(i+vec3(0,0,1)),eh(i+vec3(1,0,1)),f.x),mix(eh(i+vec3(0,1,1)),eh(i+vec3(1,1,1)),f.x),f.y),f.z);}
float vein(vec3 p){float a=en(p+vec3(0.,0.,-uFlow*2.2));float b=en(p*2.1+vec3(4.,uT*.9,-uFlow*3.));return pow(1.-abs(a*1.3+b*.7-1.),11.);}
// 파랑·하늘에서 시작해, 찰수록 보라 → 분홍 → 금빛이 섞여 들어와 얼룩덜룩 흐름
vec3 ecol(float k,vec3 p){
  float a=en(p*1.25+vec3(uT*.35,0.,-uFlow*.9)),b=en(p*1.6+vec3(7.,uT*.5,-uFlow*1.3));
  vec3 c=mix(vec3(.02,.28,1.),vec3(.03,.95,1.),smoothstep(.3,.65,a));
  c=mix(c,vec3(.5,.1,1.),smoothstep(.42,.6,b)*smoothstep(.12,.4,k));
  c=mix(c,vec3(1.,.1,.55),smoothstep(.5,.66,a)*smoothstep(.35,.65,k));
  c=mix(c,vec3(1.,.66,.08),smoothstep(.56,.7,1.-b)*smoothstep(.6,.9,k));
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
        float front=mix(-3.1,3.3,uE), fill=smoothstep(front+.35,front-.35,vEn.z)*smoothstep(0.,.06,uE);
        float rim=pow(1.-clamp(abs(dot(normalize(normal),normalize(vViewPosition))),0.,1.),2.2);
        float line=exp(-pow((vEn.z-front)*3.,2.))*smoothstep(0.,.05,uE)*(1.-smoothstep(.97,1.,uE));
        outgoingLight+=ecol(max(uE,uBurn),vEn)*(1.-.55*smoothstep(.55,1.,uE))*(fill*(rim*(.15+.3*uE*uE)+vein(vEn*1.5)*(.5+.35*uE)+.012)+line*.9);
        outgoingLight+=ecol(1.,vEn)*(uFlash*.9+uBurn*rim*.7);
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
    const g = this.g = new THREE.BufferGeometry(); this.pos = new Float32Array(n * 6); this.col = new Float32Array(n * 6); const I = [];
    for (let i = 0; i < n - 1; i++) { const a = i * 2; I.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); }
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(this.col, 3)); g.setIndex(I);
    this.m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false, toneMapped: false })); this.m.frustumCulled = false; this.m.renderOrder = 3; scene.add(this.m);
  }
  push(c, side, w, k, color) { const fresh = c.distanceToSquared(this.last) > 0.6; if (fresh) { this.last.copy(c); this.q.unshift(this.q.pop()); } const q = this.q[0]; q.a.copy(c).addScaledVector(side, -w); q.b.copy(c).addScaledVector(side, w); q.t = this.life; q.k = k; if (fresh) q.c.copy(color); }
  update(dt) {
    this.q.forEach((q, i) => { const color = q.c; q.t -= dt; const o = i * 6, f = q.t > 0 ? q.k * (q.t / this.life) ** 1.5 : 0; q.a.toArray(this.pos, o); q.b.toArray(this.pos, o + 3); for (let j = 0; j < 6; j += 3) { this.col[o + j] = color.r * f; this.col[o + j + 1] = color.g * f; this.col[o + j + 2] = color.b * f; } });
    this.g.attributes.position.needsUpdate = this.g.attributes.color.needsUpdate = true;
  }
}

export class Energy {
  constructor(scene, player) {
    this.p = player; this.root = player.model.root; this.flash = 0; this.burn = 0; this.e = 0; this.pop = 1;
    this.root.traverse((o) => { for (const m of [].concat(o.material || [])) patch(m); });
    // 에너지 막: 차 겉면을 재서 그 모양대로 조금 띄워 감쌈
    player.model.sync(player.view, 1, 0); const g = skin(this.root, 0.17);
    this.shell = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { ...U, uPop: { value: 1 }, uOn: { value: 0 } },
      vertexShader: `varying vec3 vP,vN,vW;uniform float uT,uE,uPop;void main(){vP=position;vN=normalize(normalMatrix*normal);vec3 q=position*uPop;q+=normal*.022*uE*sin(position.z*4.+uT*10.);vec4 w=modelViewMatrix*vec4(q,1.);vW=w.xyz;gl_Position=projectionMatrix*w;}`,
      fragmentShader: `varying vec3 vP,vN,vW;uniform float uOn;${NOISE}
        void main(){float front=mix(-3.6,3.6,uOn);float n=en(vP*2.+vec3(0.,0.,-uFlow*3.));float cover=smoothstep(front+.4,front-.4,vP.z+(n-.5)*.9);if(cover<.01)discard;
        float f=pow(1.-clamp(abs(dot(normalize(vN),normalize(vW))),0.,1.),2.4);
        float flow=pow(en(vec3(vP.xy*2.3,vP.z*.9-uFlow*5.)),3.);float edge=exp(-pow((vP.z+(n-.5)*.9-front)*2.2,2.))*(1.-smoothstep(.96,1.,uOn));
        float v=vein(vP*.9);float a=cover*(f*1.05+flow*.13+v*.28)+edge*.5;a*=.55+.45*uOn+uFlash*.8;
        gl_FragColor=vec4(ecol(max(uE,uBurn),vP)*a*.8,1.);}`,
    }));
    this.shell.renderOrder = 6; this.root.add(this.shell);
    // 쓸 때 차에서 벗겨져 뒤로 날아가는 막들
    this.peel = Array.from({ length: 5 }, () => { const m = new THREE.Mesh(g, this.shell.material.clone()); Object.assign(m.material.uniforms, U, { uOn: { value: 1 }, uPop: { value: 1 }, uFade: { value: 0 } }); m.material.fragmentShader = m.material.fragmentShader.replace('uniform float uOn;', 'uniform float uOn,uFade;').replace('a*=.55+.45*uOn+uFlash*.8;', 'a*=uFade;'); m.visible = false; m.frustumCulled = false; m.renderOrder = 5; m.v = V(); m.t = 9; scene.add(m); return m; });
    // 터뜨리는 순간 퍼지는 고리
    const glowMat = (frag) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { ...U, k: { value: 0 } }, vertexShader: 'varying vec3 vP;varying vec2 vUv;void main(){vP=position;vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec3 vP;varying vec2 vUv;uniform float k;' + NOISE + 'void main(){' + frag + '}' });
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.72, 1, 64, 1), glowMat('float r=(length(vP.xy)-.72)/.28;float a=pow(r,2.)*(1.-smoothstep(.9,1.,r))*(.5+en(vec3(vP.xy*5.,uT*4.)));gl_FragColor=vec4(ecol(1.,vP*2.5)*a*k,1.);')); this.ring.visible = false; this.ring.frustumCulled = false; this.ring.t = 9; this.ring.v = V(); scene.add(this.ring);
    // 차 뒤로 뿜어 나가는 에너지
    const jg = new THREE.CylinderGeometry(0.95, 0.25, 1, 28, 12, true).rotateX(Math.PI / 2).translate(0, 0, -0.5);
    this.jet = new THREE.Mesh(jg, glowMat('float z=-vP.z;float n=en(vec3(normalize(vP.xy)*2.2,z*4.-uT*9.));float s=pow(en(vec3(normalize(vP.xy)*5.,z*2.-uT*12.)),2.);float a=(n*.32+s*.8)*smoothstep(0.,.08,z)*pow(1.-z,1.4);gl_FragColor=vec4(ecol(1.,vec3(vP.xy*1.5,vP.z*4.))*a*k,1.);')); this.jet.position.set(0, 0.62, -2.05); this.jet.visible = false; this.jet.frustumCulled = false; this.jet.renderOrder = 4; this.root.add(this.jet);
    this.light = new THREE.PointLight('#5fe6ff', 0, 26, 1.6); this.light.position.set(0, 1.6, -0.4); this.root.add(this.light);
    // 바닥 불빛
    const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), r = x.createRadialGradient(64, 64, 4, 64, 64, 63); r.addColorStop(0, '#fff'); r.addColorStop(0.4, '#777'); r.addColorStop(1, '#000'); x.fillStyle = r; x.fillRect(0, 0, 128, 128);
    this.pool = new THREE.Mesh(new THREE.PlaneGeometry(8.5, 12).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), color: '#000', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })); this.pool.position.y = 0.07; this.root.add(this.pool);
    // 바퀴에서 차로 빨려 드는 빛
    this.n = 130; this.bits = Array.from({ length: this.n }, () => ({ t: 9, d: 1 })); const bg = this.bg = new THREE.BufferGeometry(); this.bp = new Float32Array(this.n * 6); this.bc = new Float32Array(this.n * 6);
    bg.setAttribute('position', new THREE.BufferAttribute(this.bp, 3)); bg.setAttribute('color', new THREE.BufferAttribute(this.bc, 3));
    const bm = new THREE.LineSegments(bg, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })); bm.frustumCulled = false; this.root.add(bm); this.acc = 0;
    this.skid = [new Trail(scene, 70, 1.3), new Trail(scene, 70, 1.3)]; this.tail = [new Trail(scene, 46, 0.42), new Trail(scene, 46, 0.42)];
    this.col = new THREE.Color(); this.tc = new THREE.Color(); this.side = V(); this.tmp = V();
  }
  /** 섞인 색 하나 고르기: 많이 찰수록 고를 수 있는 색이 늘어남 */
  tint(k, x) { const P = PAL, n = k > 0.8 ? 5 : k > 0.5 ? 4 : k > 0.25 ? 3 : 2, q = ((x % n) + n) % n, i = Math.floor(q); return this.tc.copy(P[i]).lerp(P[(i + 1) % n], q - i); }
  /** 터뜨리는 순간 */
  fire(e) { const v = this.p.view, R = this.ring; this.flash = 0.25 + 0.3 * e; this.peelT = 0; R.t = 0; R.k0 = 0.5 + 0.8 * e; R.position.copy(v.pos).addScaledVector(v.up, 0.7).addScaledVector(v.fwd, -1); R.quaternion.copy(this.root.quaternion); R.v.copy(v.vel).multiplyScalar(0.94); }
  /** e 모인 양 0~1, drift 모으는 세기 0~1, burn 쓰는 중 0~1 */
  update(e, drift, burn, dt, t) {
    this.e += (e - this.e) * (1 - Math.exp(-(burn > 0 ? 12 : 9) * dt)); this.burn += (burn - this.burn) * (1 - Math.exp(-10 * dt)); this.flash = Math.max(0, this.flash - dt * 3.2);
    const E = this.e, on = THREE.MathUtils.clamp((E - 0.38) / 0.57, 0, 1), beat = E > 0.97 ? 0.85 + 0.15 * Math.sin(t * 13) : 1;
    U.uE.value = E; U.uBurn.value = this.burn; U.uFlash.value = this.flash; this.flow = (this.flow || 0) + dt * (burn > 0 ? -3.2 : 1); U.uFlow.value = this.flow % 1000; U.uT.value = t % 1000; // 쓸 때는 빛이 앞에서 뒤로 빠져나감
    this.root.updateMatrixWorld(); U.uCarInv.value.copy(this.root.matrixWorld).invert();
    this.pop += (1 + this.flash * 0.22 - this.pop) * Math.min(1, dt * 16); const su = this.shell.material.uniforms; su.uOn.value = on; su.uPop.value = this.pop; this.shell.visible = on > 0.01;
    this.col.copy(this.tint(Math.max(E, this.burn), t * 0.6));
    this.light.color.copy(this.col); this.light.intensity = (E * 34 * beat + this.burn * 30 + this.flash * 160);
    this.pool.material.color.copy(this.col).multiplyScalar((E * 0.2 * beat + drift * 0.12 + this.burn * 0.2 + this.flash * 0.4));
    // 쓰는 동안: 분사 + 막이 한 겹씩 벗겨짐 + 처음에 고리
    const vw = this.p.view; this.jet.visible = this.burn > 0.03; if (this.jet.visible) { this.jet.material.uniforms.k.value = this.burn * 0.8; this.jet.scale.set(1.15, 0.75, 2.6 + 3.4 * this.burn + 0.35 * Math.sin(t * 31)); }
    this.peelT = (this.peelT || 0) - dt; if (burn > 0 && this.peelT <= 0) { this.peelT = 0.16; const m = this.peel.reduce((a, b) => a.t > b.t ? a : b); m.t = 0; m.k0 = 0.35 + 0.6 * burn; m.position.copy(this.root.position); m.quaternion.copy(this.root.quaternion); m.v.copy(vw.vel); }
    for (const m of this.peel) { m.t += dt; const q = m.t / 0.34; m.visible = q < 1; if (!m.visible) continue; m.position.addScaledVector(m.v, dt * (1 - 0.3 * q)); const S = 1 + 0.3 * q; m.scale.set(S, S, 1 + 0.55 * q); m.material.uniforms.uFade.value = m.k0 * Math.sin(Math.PI * Math.min(1, q * 1.15 + 0.12)) * (1 - q); }
    const R = this.ring; R.t += dt; R.visible = R.t < 0.45; if (R.visible) { const q = R.t / 0.45; R.position.addScaledVector(R.v, dt); R.scale.setScalar(1.2 + 6.5 * (1 - (1 - q) ** 2)); R.material.uniforms.k.value = R.k0 * (1 - q) ** 1.5; }
    // 빨려 드는 빛 / 빠져나가는 빛
    this.acc += dt * (burn > 0 ? 260 * burn : drift > 0.02 ? 50 + 110 * drift : 0);
    this.bits.forEach((b, i) => {
      b.t += dt; if (b.t >= b.d) { if (this.acc >= 1) { this.acc--; b.t = 0; b.d = 0.28 + Math.random() * 0.3; b.s = Math.random() < 0.5 ? -1 : 1; b.out = 0.8 + Math.random() * 1.5; b.z = -1.7 - Math.random() * 1.2; b.to = -1.4 + Math.random() * 3.4 * Math.max(0.25, E); b.h = 0.5 + Math.random() * 1.2; b.c = this.tint(Math.max(E, burn), Math.random() * 4).clone(); b.away = burn > 0; if (b.away) { b.d = 0.22 + Math.random() * 0.2; b.z = -1.5 + Math.random() * 3.6; b.y = 0.35 + Math.random() * 0.9; } } else { this.bc.fill(0, i * 6, i * 6 + 6); return; } }
      for (let j = 0; j < 2; j++) { const k = Math.max(0, b.t / b.d - j * 0.16), u = 1 - k, o = i * 6 + j * 3; if (b.away) { this.bp[o] = b.s * (0.95 + 0.35 * b.out * k); this.bp[o + 1] = b.y + 0.25 * k; this.bp[o + 2] = b.z - 7.5 * k * (0.4 + 0.6 * k); } else { this.bp[o] = b.s * (0.95 + b.out * Math.sin(k * Math.PI) * 0.9) * (1 - 0.55 * k * k); this.bp[o + 1] = 0.12 + b.h * Math.sin(k * Math.PI * 0.75); this.bp[o + 2] = b.z * u + b.to * k; } const f = Math.sin(Math.min(1, b.t / b.d) * Math.PI) * (j ? 0.1 : 1); this.bc[o] = b.c.r * f; this.bc[o + 1] = b.c.g * f; this.bc[o + 2] = b.c.b * f; }
    });
    this.bg.attributes.position.needsUpdate = this.bg.attributes.color.needsUpdate = true;
    // 바퀴 자국과 쓸 때 남는 꼬리
    const v = this.p.view; this.side.crossVectors(v.fwd, v.up).normalize();
    [-1, 1].forEach((s, i) => {
      if (drift > 0.02) this.skid[i].push(this.tmp.copy(v.pos).addScaledVector(v.up, 0.06).addScaledVector(v.fwd, -1.6).addScaledVector(this.side, s * 0.9), this.side, 0.1, 0.2 + 0.35 * E, this.tint(E, i * 0.37 + t * 1.7));
      if (this.burn > 0.05) this.tail[i].push(this.tmp.copy(v.pos).addScaledVector(v.up, 0.55).addScaledVector(v.fwd, -2.3).addScaledVector(this.side, s * 0.75), s > 0 ? v.up : this.side, 0.2, this.burn * 0.42, this.tint(1, i * 0.5 + t * 2.3));
      this.skid[i].update(dt); this.tail[i].update(dt);
    });
  }
}
