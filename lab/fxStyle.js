// 차마다의 빛깔: 볼트 = 푸른 계열, 엠버 = 붉은 주황 계열. 어떤 이펙트 모양을 쓰든 색은 여기서
import * as THREE from 'three';
export const COLORS = {
  volt: { pal: [['#0c36d8', '#1a78ff'], ['#0f3fe6', '#1a78ff'], ['#1673ff', '#2fd2ff', '#3a8bff'], ['#55d4ff', '#dff8ff', '#7cc4ff']], hot: 'vec3(.82,.95,1.)',
    c: ['vec3(.004,.07,.85)', 'vec3(.04,.42,1.)', 'vec3(.01,.22,1.)', 'vec3(.04,.7,1.)', 'vec3(.06,.42,1.)', 'vec3(.38,.86,1.)'] },
  ember: { pal: [['#6e0806', '#c81c0a'], ['#7c0a06', '#d8220c'], ['#d4200a', '#ff4a10', '#f0340c'], ['#ff4c0c', '#ff9440', '#ff6a18']], hot: 'vec3(1.,.78,.5)',
    c: ['vec3(.34,.006,.004)', 'vec3(.85,.05,.01)', 'vec3(.8,.04,.006)', 'vec3(1.,.17,.015)', 'vec3(1.,.11,.008)', 'vec3(1.,.4,.06)'] },
};
/** ecol(단계, 자리): 부드럽게 섞이는 차 색, HOT: 가장 밝은 심의 색 */
export const colorGLSL = (car) => { const { c, hot } = COLORS[car]; return `
const vec3 HOT=${hot};
vec3 ecol(float lv,vec3 p){float a=smoothstep(.25,.75,en(p*1.1+vec3(uT*.2,-uT*.5,-uFlow*.7)));return mix(mix(mix(${c[0]},${c[1]},a),mix(${c[2]},${c[3]},a),smoothstep(1.2,1.8,lv)),mix(${c[4]},${c[5]},a),smoothstep(2.2,2.8,lv));}
`; };
/** 겉면(skin)을 그림 한 장에 담음 → 셰이더에서 차 모양을 따라 아무 자리나 부드럽게 찾음. 가로 = 둘레, 세로 = 뒤→앞 */
export function skinTex(g) {
  const { NA, NZ } = g, P = g.attributes.position, d = new Uint16Array(NA * NZ * 4), H = THREE.DataUtils.toHalfFloat; for (let i = 0; i < NA * NZ; i++) { d[i * 4] = H(P.getX(i)); d[i * 4 + 1] = H(P.getY(i)); d[i * 4 + 2] = H(P.getZ(i)); d[i * 4 + 3] = H(1); }
  const t = new THREE.DataTexture(d, NA, NZ, THREE.RGBAFormat, THREE.HalfFloatType); t.wrapS = THREE.RepeatWrapping; t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}
/** 공통으로 쓰는 길 자국: 매끈한 빛의 띠 */
export const SKID = (car) => `${colorGLSL(car)}void main(){float u=vQ.y,r=abs(vQ.x),w=.75+.25*en(vec3(vQ.z*.5,uT*1.5,0.)),k=en(vec3(vQ.z*1.1,vQ.x*2.4+uT*.8,4.)),er=smoothstep(.95-u*1.3,1.25-u*1.3,k),b=smoothstep(w,w*.35,r)*er*(.55+.75*k),c=smoothstep(.26,.02,abs(vQ.x+.5*(k-.5)))*er;gl_FragColor=vec4((vC*b*1.1+HOT*c*.5*length(vC)*u)*u*u,b*.4*u*min(1.,length(vC)*2.));}`;
