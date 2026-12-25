// 주행 효과용 알갱이 (feelFx): 연기 한 종류, 불꽃 한 종류가 각각 그림 호출 1번.
//   움직임은 그래픽카드가 태어난 시각만 보고 계산 → 매 프레임 알갱이마다 도는 CPU 일이 없음. 새로 뿌릴 때만 그 칸을 올림.
//   살아 있는 알갱이가 없으면 아예 안 그림 (visible = false).
import * as THREE from 'three';

// 효과 전용 무작위: 게임(봇·맵)이 쓰는 Math.random 순서를 건드리지 않게 따로 둠 (켜고 꺼도 레이스가 똑같음)
let seed = 0x9e3779b9 | 0;
export function rnd() {
  seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5;
  return (seed >>> 0) / 4294967296;
}

const STRIDE = 16; // 위치3 태어난 시각1 | 속도3 수명1 | 크기 씨앗 바닥높이 세기 | 색3 커짐1

const SMOKE_VERT = `
attribute vec4 aPos, aVel, aMisc, aTint; uniform float uTime;
varying vec2 vUv; varying float vA, vSeed, vDepth, vHigh; varying vec3 vTint;
void main(){
  float age=uTime-aPos.w, f=age/aVel.w;
  if(f<0.||f>=1.){gl_Position=vec4(2.,2.,2.,1.);return;}
  vec3 p=aPos.xyz+aVel.xyz*(1.-exp(-2.4*age))/2.4+vec3(.22*sin(aMisc.y*40.)*age,.55*age,.22*cos(aMisc.y*40.)*age);
  float size=aMisc.x*(.55+aTint.w*sqrt(f));
  vec4 mv=viewMatrix*vec4(p,1.);
  float a=aMisc.y*6.28+age*(aMisc.y-.5)*1.6, s=sin(a), c=cos(a);
  vec2 q=mat2(c,s,-s,c)*position.xy*size;
  // 바닥에 닿는 쪽을 흐리게: 길 면에서 칼로 자른 듯한 선이 안 생김
  vHigh=p.y+(viewMatrix[1].x*q.x+viewMatrix[1].y*q.y)-aMisc.z;
  mv.xy+=q;
  vDepth=-mv.z; vUv=position.xy; vSeed=aMisc.y; vTint=aTint.rgb;
  vA=aMisc.w*smoothstep(0.,.10,f)*pow(1.-f,1.4)*smoothstep(1.2,4.5,vDepth);
  gl_Position=projectionMatrix*mv;
}`;
const SMOKE_FRAG = `
varying vec2 vUv; varying float vA, vSeed, vDepth, vHigh; varying vec3 vTint;
uniform vec3 fogColor;
#ifdef FOG_EXP2
uniform float fogDensity;
float fogK(float d){return 1.-exp(-fogDensity*fogDensity*d*d);}
#else
uniform float fogNear, fogFar;
float fogK(float d){return smoothstep(fogNear,fogFar,d);}
#endif
void main(){
  float r=dot(vUv,vUv); if(r>1.)discard;
  float n=.74+.18*sin(vUv.x*4.6+vSeed*31.)*cos(vUv.y*5.1+vUv.x*1.3+vSeed*17.)+.08*sin(vUv.y*11.+vUv.x*7.+vSeed*9.);
  float a=vA*(1.-r)*sqrt(1.-r)*n*smoothstep(-.02,.5,vHigh);
  gl_FragColor=vec4(mix(vTint*(1.03-.12*vUv.y*-1.),fogColor,fogK(vDepth)),a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
// 불꽃: 날아가는 방향으로 늘어난 가는 띠. 바닥에 닿으면 낮게 한 번 튐.
const SPARK_VERT = `
attribute vec4 aPos, aVel, aMisc, aTint; uniform float uTime;
varying float vF, vHot, vAcross, vAlong; varying vec3 vTint;
vec3 at(float t){
  vec3 q=aPos.xyz+aVel.xyz*(1.-exp(-1.3*t))/1.3; q.y-=7.5*t*t;
  if(q.y<aMisc.z)q.y=aMisc.z+min(.5,(aMisc.z-q.y)*.22)*exp(-3.*t);
  return q;
}
void main(){
  float age=uTime-aPos.w, f=age/aVel.w;
  if(f<0.||f>=1.){gl_Position=vec4(2.,2.,2.,1.);return;}
  vec4 h=viewMatrix*vec4(at(age),1.), t=viewMatrix*vec4(at(max(0.,age-aTint.w)),1.);
  vec2 d=h.xy-t.xy; float l=length(d); d=l>1e-4?d/l:vec2(1.,0.);
  float w=max(aMisc.x,-h.z*.0011);
  vec4 mv=position.x>0.?h:t; mv.xy+=vec2(-d.y,d.x)*position.y*w+d*position.x*w;
  vF=f; vHot=aMisc.w; vAcross=position.y; vAlong=position.x*.5+.5; vTint=aTint.rgb;
  gl_Position=projectionMatrix*mv;
}`;
const SPARK_FRAG = `
varying float vF, vHot, vAcross, vAlong; varying vec3 vTint;
void main(){
  float a=(1.-vAcross*vAcross*vAcross*vAcross)*(.25+.75*vAlong)*(1.-vF)*vHot;
  vec3 c=mix(vec3(1.,.93,.72),mix(vec3(1.,.55,.14),vec3(.85,.16,.03),smoothstep(.35,1.,vF)),smoothstep(0.,.4,vF));
  gl_FragColor=vec4(c*vTint*a*3.2,1.);
  #include <colorspace_fragment>
}`;

export function createParticles(scene, kind, count) {
  const data = new Float32Array(count * STRIDE);
  for (let i = 0; i < count; i++) { data[i * STRIDE + 3] = -1e6; data[i * STRIDE + 7] = 1; }
  const buffer = new THREE.InstancedInterleavedBuffer(data, STRIDE, 1);
  buffer.setUsage(THREE.DynamicDrawUsage);
  const geo = new THREE.InstancedBufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], 3));
  geo.setIndex([0, 1, 2, 2, 1, 3]);
  ['aPos', 'aVel', 'aMisc', 'aTint'].forEach((n, i) => geo.setAttribute(n, new THREE.InterleavedBufferAttribute(buffer, 4, i * 4)));
  geo.instanceCount = count;
  const smoke = kind === 'smoke';
  const uniforms = { uTime: { value: 0 }, ...(smoke ? { fogColor: { value: new THREE.Color() }, fogNear: { value: 1 }, fogFar: { value: 1000 }, fogDensity: { value: 0 } } : {}) };
  const mat = new THREE.ShaderMaterial({
    uniforms, vertexShader: smoke ? SMOKE_VERT : SPARK_VERT, fragmentShader: smoke ? SMOKE_FRAG : SPARK_FRAG,
    transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: smoke, blending: smoke ? THREE.NormalBlending : THREE.AdditiveBlending, toneMapped: smoke,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'feel_' + kind; // 이름이 있으면 staticBatch가 안 건드림
  mesh.frustumCulled = false;
  mesh.renderOrder = smoke ? 3 : 4;
  mesh.visible = false;
  scene.add(mesh);
  let next = 0, time = 0, until = -1, dirty = false, hidden = false;
  return {
    mesh, count,
    get time() { return time; },
    /** 하나 뿌리기. p·v = 숫자 3개씩, tint = [r,g,b] (선형 색), grow = 연기: 커지는 배수 / 불꽃: 꼬리 길이(초) */
    add(px, py, pz, vx, vy, vz, life, size, floor, power, tint, grow) {
      const o = next * STRIDE;
      next = (next + 1) % count;
      data[o] = px; data[o + 1] = py; data[o + 2] = pz; data[o + 3] = time;
      data[o + 4] = vx; data[o + 5] = vy; data[o + 6] = vz; data[o + 7] = life;
      data[o + 8] = size; data[o + 9] = rnd(); data[o + 10] = floor; data[o + 11] = power;
      data[o + 12] = tint[0]; data[o + 13] = tint[1]; data[o + 14] = tint[2]; data[o + 15] = grow;
      if (time + life > until) until = time + life;
      dirty = true;
    },
    update(dt) {
      time += dt;
      uniforms.uTime.value = time;
      mesh.visible = !hidden && until > time;
      if (dirty) { buffer.needsUpdate = true; dirty = false; }
    },
    /** 리플레이처럼 시간이 멈춘 화면에서는 숨김 */
    hide(on) { hidden = on; if (on) mesh.visible = false; },
    clear() {
      for (let i = 0; i < count; i++) data[i * STRIDE + 3] = -1e6;
      until = -1; dirty = true; mesh.visible = false;
    },
  };
}
