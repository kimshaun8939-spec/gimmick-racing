// 차마다의 빛깔: 볼트 = 푸른 계열, 엠버 = 붉은 주황 계열. 어떤 이펙트 모양을 쓰든 색은 여기서
import * as THREE from 'three';
export const COLORS = {
  volt: { pal: [['#0c36d8', '#1a78ff'], ['#0f3fe6', '#1a78ff'], ['#1673ff', '#2fd2ff', '#3a8bff'], ['#4f9dff', '#dbe6ff', '#8a84ff']], hot: 'vec3(.82,.95,1.)',
    c: ['vec3(.07,.03,.85)', 'vec3(.03,.3,1.)', 'vec3(.09,.1,1.)', 'vec3(.03,.48,1.)', 'vec3(.17,.2,1.)', 'vec3(.2,.66,1.)'] },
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
/** 공통으로 쓰는 길 자국. 좁은 것(바퀴) = 서로 감기는 실 가닥 둘과 옅은 번짐, 넓은 것(쓰고 지나간 길, vQ.y+2) = 가장자리 없이 일렁이는 잔광 */
export const SKID = (car) => `${colorGLSL(car)}void main(){float wd=step(1.5,vQ.y),u=vQ.y-2.*wd,x=vQ.x,z=vQ.z,n=en(vec3(z*.55,uT*1.1,3.)),m=en(vec3(z*1.7+x*2.,x*3.+uT*1.3,8.)),br=smoothstep(1.,.9,u)*u*u,ed=1.-x*x;
  if(wd>.5){float y=x+1.1*(n-.5)+.35*(m-.5),k=en(vec3(y*4.5,z*.3+uT*.8,1.)),v=exp(-y*y*5.)*ed*ed*(.25+.9*k*m*1.6);v/=1.+1.3*v;gl_FragColor=vec4(vC*v*br,v*.6*br);return;}
  float er=smoothstep(1.-u*1.3,1.3-u*1.3,m*.6+n*.4),a=.34*sin(z*.9+uT*2.)+.5*(n-.5),fw=fwidth(x),w1=max(.13,fw),w2=max(.1,fw),c=.13/w1*exp(-pow((x-a)/w1,2.))+.075/w2*exp(-pow((x+a*.9-.2*(m-.5))/w2,2.)),h=exp(-x*x*4.)*ed*(.25+.5*m);gl_FragColor=vec4((vC*(h*.8+c*.9)+HOT*c*c*.1*length(vC)*u)*br*er*ed,(h*.3+c*.2)*br*er);}`;
